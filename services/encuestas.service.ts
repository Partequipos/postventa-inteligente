import { getSupabaseClient, isSupabaseConfigured } from '@/lib/supabase/client';
import type { NpsSurveySubmitPayload } from '@/lib/encuestas/nps-survey';
import type {
  EncuestaOportunidad,
  EncuestaOportunidadEstado,
  EncuestaRealizada,
} from '@/types/database';

export interface SubmitEncuestaNpsResult {
  ok: boolean;
  encuestaId: string | null;
  formsId: string;
  nps: number | null;
  tipoCliente: string | null;
  resultadoContacto?: 'encuestado' | 'no_contesta' | 'no_quiere_responder';
  oportunidadActualizada: boolean;
  emailSent: boolean;
  emailSkipped: boolean;
  warning?: string;
  message?: string;
}

export interface EncuestaOportunidadesQuery {
  search?: string;
  sede?: string;
  estado?: string;
  /** Si viene, filtra por varios estados (p. ej. disponible + no_contesta para reintento). */
  estados?: string[];
  marca?: string;
  page?: number;
  pageSize?: number;
}

export interface EncuestasRealizadasQuery {
  search?: string;
  sede?: string;
  respuesta?: string;
  tipoCliente?: string;
  page?: number;
  pageSize?: number;
}

export interface PagedResult<T> {
  rows: T[];
  total: number;
}

function escapeIlike(value: string): string {
  return value.replace(/[%_,]/g, '').trim();
}

export async function fetchEncuestaOportunidades(
  query: EncuestaOportunidadesQuery = {}
): Promise<PagedResult<EncuestaOportunidad>> {
  const page = Math.max(1, query.page ?? 1);
  const pageSize = Math.min(200, Math.max(10, query.pageSize ?? 25));

  if (!isSupabaseConfigured()) {
    return { rows: [], total: 0 };
  }

  const supabase = getSupabaseClient();
  let q = supabase
    .from('encuesta_oportunidades')
    .select('*', { count: 'exact' })
    .eq('activo', true)
    .order('fecha_servicio', { ascending: false, nullsFirst: false });

  if (query.sede && query.sede !== 'all') q = q.eq('sede', query.sede);
  if (query.estados && query.estados.length > 0) {
    q = q.in('estado', query.estados);
  } else if (query.estado && query.estado !== 'all') {
    q = q.eq('estado', query.estado);
  }
  if (query.marca && query.marca !== 'all') q = q.eq('marca', query.marca);
  if (query.search?.trim()) {
    const s = escapeIlike(query.search);
    q = q.or(
      `ott.ilike.%${s}%,cliente.ilike.%${s}%,equipo.ilike.%${s}%,telefono_contacto.ilike.%${s}%`
    );
  }

  const from = (page - 1) * pageSize;
  const to = from + pageSize - 1;
  const { data, error, count } = await q.range(from, to);
  if (error) throw new Error(error.message || 'No se pudieron cargar oportunidades');
  return { rows: (data ?? []) as EncuestaOportunidad[], total: count ?? 0 };
}

export async function fetchEncuestasRealizadas(
  query: EncuestasRealizadasQuery = {}
): Promise<PagedResult<EncuestaRealizada>> {
  const page = Math.max(1, query.page ?? 1);
  const pageSize = Math.min(200, Math.max(10, query.pageSize ?? 25));

  if (!isSupabaseConfigured()) {
    return { rows: [], total: 0 };
  }

  const supabase = getSupabaseClient();
  let q = supabase
    .from('encuestas_realizadas')
    .select('*', { count: 'exact' })
    .eq('activo', true)
    .order('creado', { ascending: false, nullsFirst: false });

  if (query.sede && query.sede !== 'all') q = q.eq('sede', query.sede);
  if (query.respuesta && query.respuesta !== 'all') q = q.eq('respuesta', query.respuesta);
  if (query.tipoCliente && query.tipoCliente !== 'all') {
    q = q.eq('tipo_cliente', query.tipoCliente);
  }
  if (query.search?.trim()) {
    const s = escapeIlike(query.search);
    q = q.or(
      `forms_id.ilike.%${s}%,cliente.ilike.%${s}%,descripcion.ilike.%${s}%,observaciones.ilike.%${s}%,correo_diligencia.ilike.%${s}%`
    );
  }

  const from = (page - 1) * pageSize;
  const to = from + pageSize - 1;
  const { data, error, count } = await q.range(from, to);
  if (error) throw new Error(error.message || 'No se pudieron cargar encuestas');
  return { rows: (data ?? []) as EncuestaRealizada[], total: count ?? 0 };
}

export async function fetchEncuestaFilterOptions(): Promise<{
  sedesOpp: string[];
  marcasOpp: string[];
  sedesReal: string[];
  respuestas: string[];
  tiposCliente: string[];
}> {
  if (!isSupabaseConfigured()) {
    return { sedesOpp: [], marcasOpp: [], sedesReal: [], respuestas: [], tiposCliente: [] };
  }

  const supabase = getSupabaseClient();
  const [opp, real] = await Promise.all([
    supabase
      .from('encuesta_oportunidades')
      .select('sede,marca')
      .eq('activo', true)
      .limit(5000),
    supabase
      .from('encuestas_realizadas')
      .select('sede,respuesta,tipo_cliente')
      .eq('activo', true)
      .limit(5000),
  ]);

  const uniq = (values: Array<string | null | undefined>) =>
    Array.from(new Set(values.map((v) => (v ?? '').trim()).filter(Boolean))).sort((a, b) =>
      a.localeCompare(b, 'es')
    );

  return {
    sedesOpp: uniq((opp.data ?? []).map((r) => r.sede as string | null)),
    marcasOpp: uniq((opp.data ?? []).map((r) => r.marca as string | null)),
    sedesReal: uniq((real.data ?? []).map((r) => r.sede as string | null)),
    respuestas: uniq((real.data ?? []).map((r) => r.respuesta as string | null)),
    tiposCliente: uniq((real.data ?? []).map((r) => r.tipo_cliente as string | null)),
  };
}

export async function updateOportunidadEstado(
  id: string,
  estado: EncuestaOportunidadEstado,
  updatedBy?: string
): Promise<void> {
  if (!isSupabaseConfigured()) throw new Error('Supabase no configurado');
  const supabase = getSupabaseClient();
  const { error } = await supabase
    .from('encuesta_oportunidades')
    .update({
      estado,
      updated_at: new Date().toISOString(),
      updated_by: updatedBy ?? null,
    })
    .eq('id', id);
  if (error) throw new Error(error.message || 'No se pudo actualizar el estado');
}

export async function submitEncuestaNps(
  payload: NpsSurveySubmitPayload
): Promise<SubmitEncuestaNpsResult> {
  if (!isSupabaseConfigured()) {
    throw new Error('Supabase no configurado');
  }

  const supabase = getSupabaseClient();
  const { data: sessionData } = await supabase.auth.getSession();
  const token = sessionData.session?.access_token;
  if (!token) {
    throw new Error('Debe iniciar sesión para enviar la encuesta.');
  }

  const response = await fetch('/api/encuestas/submit-nps', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(payload),
  });

  const json = (await response.json().catch(() => ({}))) as SubmitEncuestaNpsResult & {
    error?: string;
    errors?: string[];
  };

  if (!response.ok) {
    throw new Error(json.error ?? 'No se pudo enviar la encuesta.');
  }

  return json;
}

export async function fetchEncuestaKpis(): Promise<{
  oportunidadesDisponibles: number;
  realizadas: number;
  npsPromedio: number | null;
}> {
  if (!isSupabaseConfigured()) {
    return { oportunidadesDisponibles: 0, realizadas: 0, npsPromedio: null };
  }
  const supabase = getSupabaseClient();
  const [opp, real, nps] = await Promise.all([
    supabase
      .from('encuesta_oportunidades')
      .select('id', { count: 'exact', head: true })
      .eq('activo', true)
      .eq('estado', 'disponible'),
    supabase
      .from('encuestas_realizadas')
      .select('id', { count: 'exact', head: true })
      .eq('activo', true),
    supabase.from('encuestas_realizadas').select('nps').eq('activo', true).not('nps', 'is', null).limit(5000),
  ]);

  const npsValues = (nps.data ?? [])
    .map((r) => Number(r.nps))
    .filter((n) => Number.isFinite(n));
  const npsPromedio =
    npsValues.length > 0
      ? Math.round((npsValues.reduce((a, b) => a + b, 0) / npsValues.length) * 10) / 10
      : null;

  return {
    oportunidadesDisponibles: opp.count ?? 0,
    realizadas: real.count ?? 0,
    npsPromedio,
  };
}
