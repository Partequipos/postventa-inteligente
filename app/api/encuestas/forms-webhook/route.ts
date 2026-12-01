import { NextResponse } from 'next/server';
import { createClient } from '@supabase/supabase-js';
import {
  buildEncuestaRealizadaDbPayload,
  mapFormsWebhookToImportRow,
} from '@/lib/encuestas/forms-webhook';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers':
    'authorization, content-type, x-encuestas-webhook-secret',
};

function json(body: Record<string, unknown>, status = 200): NextResponse {
  return NextResponse.json(body, { status, headers: corsHeaders });
}

function readWebhookSecret(request: Request): string | null {
  const headerSecret = request.headers.get('x-encuestas-webhook-secret')?.trim();
  if (headerSecret) return headerSecret;

  const auth = request.headers.get('authorization') ?? request.headers.get('Authorization');
  if (auth?.startsWith('Bearer ')) {
    return auth.slice(7).trim() || null;
  }
  return null;
}

function isAuthorized(provided: string | null): boolean {
  const expected = (process.env.ENCUESTAS_FORMS_WEBHOOK_SECRET ?? '').trim();
  if (!expected || !provided) return false;
  return provided === expected;
}

export async function OPTIONS() {
  return new NextResponse(null, { status: 204, headers: corsHeaders });
}

/**
 * Webhook para Power Automate → Microsoft Forms.
 *
 * Flujo recomendado:
 * 1) Trigger: When a new response is submitted (Forms)
 * 2) Get response details
 * 3) HTTP POST a esta URL con Authorization: Bearer ENCUESTAS_FORMS_WEBHOOK_SECRET
 *    Body: JSON con responseId + respuestas (plano o answers{})
 */
export async function POST(request: Request) {
  const provided = readWebhookSecret(request);
  if (!isAuthorized(provided)) {
    return json({ error: 'No autorizado. Revise ENCUESTAS_FORMS_WEBHOOK_SECRET.' }, 401);
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/$/, '');
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!supabaseUrl || !serviceKey) {
    return json(
      { error: 'Faltan NEXT_PUBLIC_SUPABASE_URL o SUPABASE_SERVICE_ROLE_KEY.' },
      503
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return json({ error: 'Body JSON inválido.' }, 400);
  }

  const mapped = mapFormsWebhookToImportRow(body);
  if (!mapped) {
    return json(
      {
        error:
          'No se pudo mapear la respuesta. Incluya ID/responseId y campos del Forms (Cliente, etc.).',
      },
      422
    );
  }

  const admin = createClient(supabaseUrl, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const payload = buildEncuestaRealizadaDbPayload(mapped, 'microsoft-forms-webhook');
  const { data, error } = await admin
    .from('encuestas_realizadas')
    .upsert(payload, { onConflict: 'clave' })
    .select('id, forms_id, cliente, descripcion, nps')
    .maybeSingle();

  if (error) {
    return json({ error: error.message || 'No se pudo guardar la encuesta.' }, 500);
  }

  const ott = (mapped.descripcion ?? '').trim();
  let oportunidadActualizada = false;
  if (/^\d+$/.test(ott)) {
    const { error: oppError } = await admin
      .from('encuesta_oportunidades')
      .update({
        estado: 'encuestada',
        encuesta_realizada_id: data?.id ?? null,
        updated_at: new Date().toISOString(),
        updated_by: 'microsoft-forms-webhook',
      })
      .eq('ott', ott)
      .eq('activo', true)
      .in('estado', ['disponible', 'en_proceso']);

    oportunidadActualizada = !oppError;
  }

  return json({
    ok: true,
    formsId: data?.forms_id ?? mapped.forms_id,
    encuestaId: data?.id ?? null,
    cliente: data?.cliente ?? mapped.cliente,
    ott: mapped.descripcion,
    nps: data?.nps ?? mapped.nps,
    oportunidadActualizada,
    receivedAt: new Date().toISOString(),
  });
}
