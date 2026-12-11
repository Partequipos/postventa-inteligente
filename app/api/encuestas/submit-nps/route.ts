import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import { sendNpsNotificationEmails } from '@/lib/encuestas/nps-email-send';
import {
  allocateNextFormsId,
  isSinCuestionarioNps,
  mapNpsFormToDbPayload,
  npsToTipoCliente,
  oportunidadEstadoPorResultado,
  validateNpsSurveyForm,
  type NpsResultadoContacto,
  type NpsSurveySubmitPayload,
} from '@/lib/encuestas/nps-survey';
import { verifyRequestEncuestasRole } from '@/lib/supabase/server-admin';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function readBearer(request: Request): string | null {
  const auth = request.headers.get('authorization') ?? request.headers.get('Authorization');
  if (!auth?.startsWith('Bearer ')) return null;
  return auth.slice(7).trim() || null;
}

function isPayload(value: unknown): value is NpsSurveySubmitPayload {
  return Boolean(value) && typeof value === 'object';
}

export async function POST(request: Request) {
  const token = readBearer(request);
  if (!token) {
    return NextResponse.json({ error: 'No autorizado.' }, { status: 401 });
  }

  let perfil;
  try {
    perfil = await verifyRequestEncuestasRole(token);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'No autorizado.' },
      { status: 403 }
    );
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/$/, '');
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!supabaseUrl || !serviceKey) {
    return NextResponse.json(
      { error: 'Faltan NEXT_PUBLIC_SUPABASE_URL o SUPABASE_SERVICE_ROLE_KEY.' },
      { status: 503 }
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Body JSON inválido.' }, { status: 400 });
  }

  if (!isPayload(body)) {
    return NextResponse.json({ error: 'Payload inválido.' }, { status: 400 });
  }

  const validationErrors = validateNpsSurveyForm(body);
  if (validationErrors.length > 0) {
    return NextResponse.json(
      { error: validationErrors[0], errors: validationErrors },
      { status: 422 }
    );
  }

  const admin = createClient(supabaseUrl, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const formsId = await allocateNextFormsId(admin);
  const surveyorEmail = perfil.email || 'encuestador@app';
  const sinCuestionario = isSinCuestionarioNps(body);
  const resultado = body.resultadoContacto as NpsResultadoContacto;
  const dbPayload = mapNpsFormToDbPayload({
    values: body,
    formsId,
    surveyorEmail,
    surveyorName: perfil.nombre,
    oportunidadId: body.oportunidadId ?? null,
  });

  const { data: inserted, error: insertError } = await admin
    .from('encuestas_realizadas')
    .insert(dbPayload)
    .select('id, forms_id, nps')
    .maybeSingle();

  if (insertError) {
    return NextResponse.json(
      { error: insertError.message || 'No se pudo guardar la encuesta.' },
      { status: 500 }
    );
  }

  const encuestaId = inserted?.id ?? null;
  let oportunidadActualizada = false;
  const oppEstado = oportunidadEstadoPorResultado(resultado);

  if (body.oportunidadId) {
    const { error: oppError } = await admin
      .from('encuesta_oportunidades')
      .update({
        estado: oppEstado,
        encuesta_realizada_id: encuestaId,
        updated_at: new Date().toISOString(),
        updated_by: surveyorEmail,
      })
      .eq('id', body.oportunidadId)
      .eq('activo', true);

    oportunidadActualizada = !oppError;
  } else {
    const ott = body.ott.trim();
    if (/^\d+$/.test(ott)) {
      const { error: oppError } = await admin
        .from('encuesta_oportunidades')
        .update({
          estado: oppEstado,
          encuesta_realizada_id: encuestaId,
          updated_at: new Date().toISOString(),
          updated_by: surveyorEmail,
        })
        .eq('ott', ott)
        .eq('activo', true)
        .in('estado', ['disponible', 'en_proceso', 'no_contesta']);

      oportunidadActualizada = !oppError;
    }
  }

  if (sinCuestionario) {
    const message =
      resultado === 'no_quiere_responder'
        ? 'Registrado: cliente no quiere responder. Sin correo.'
        : 'Registrado: cliente no atiende el teléfono. Sin correo.';
    return NextResponse.json({
      ok: true,
      encuestaId,
      formsId,
      nps: null,
      tipoCliente: null,
      resultadoContacto: resultado,
      oportunidadActualizada,
      emailSent: false,
      emailSkipped: true,
      warning: undefined,
      message,
    });
  }

  const nps = body.nps ?? 0;
  const tipoCliente = npsToTipoCliente(nps);
  const emailResult = await sendNpsNotificationEmails({
    values: body,
    formsId,
    tipoCliente,
    surveyorEmail,
  });

  return NextResponse.json({
    ok: true,
    encuestaId,
    formsId,
    nps,
    tipoCliente,
    resultadoContacto: 'encuestado',
    oportunidadActualizada,
    emailSent: emailResult.sent,
    emailSkipped: emailResult.skipped,
    warning: emailResult.skipped
      ? 'Encuesta guardada. El correo no se envió: configure RESEND_API_KEY y ALERT_FROM_EMAIL.'
      : emailResult.sent
        ? undefined
        : 'Encuesta guardada. No se pudo enviar el correo (revise Resend).',
  });
}
