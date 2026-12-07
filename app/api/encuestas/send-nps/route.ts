import { NextResponse } from 'next/server';
import { sendNpsNotificationEmails } from '@/lib/encuestas/nps-email-send';
import {
  npsToTipoCliente,
  validateNpsSurveyForm,
  type NpsSurveyFormValues,
} from '@/lib/encuestas/nps-survey';
import { verifyRequestEncuestasRole } from '@/lib/supabase/server-admin';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function readBearer(request: Request): string | null {
  const auth = request.headers.get('authorization') ?? request.headers.get('Authorization');
  if (!auth?.startsWith('Bearer ')) return null;
  return auth.slice(7).trim() || null;
}

interface SendNpsBody {
  values: NpsSurveyFormValues;
  formsId: string;
}

function isSendBody(value: unknown): value is SendNpsBody {
  if (!value || typeof value !== 'object') return false;
  const b = value as SendNpsBody;
  return Boolean(b.values) && typeof b.formsId === 'string';
}

/**
 * Reenvío manual del correo NPS (p. ej. tras registrar por otro canal).
 * El flujo normal usa POST /api/encuestas/submit-nps.
 */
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

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Body JSON inválido.' }, { status: 400 });
  }

  if (!isSendBody(body)) {
    return NextResponse.json({ error: 'Payload inválido.' }, { status: 400 });
  }

  const validationErrors = validateNpsSurveyForm(body.values);
  if (validationErrors.length > 0) {
    return NextResponse.json({ error: validationErrors[0], errors: validationErrors }, { status: 422 });
  }

  const nps = body.values.nps ?? 0;
  const tipoCliente = npsToTipoCliente(nps);
  const emailResult = await sendNpsNotificationEmails({
    values: body.values,
    formsId: body.formsId,
    tipoCliente,
    surveyorEmail: perfil.email,
  });

  return NextResponse.json({
    ok: emailResult.sent,
    emailSent: emailResult.sent,
    emailSkipped: emailResult.skipped,
    warning: emailResult.skipped
      ? 'Correo omitido: configure RESEND_API_KEY y ALERT_FROM_EMAIL.'
      : emailResult.sent
        ? undefined
        : 'No se pudo enviar el correo.',
  });
}