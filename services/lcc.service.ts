import { getSupabaseClient, isSupabaseConfigured } from '@/lib/supabase/client';
import { pickLatestTelemetriaPerSerie } from '@/services/projected-maintenance.service';
import { buildLccAlertas, topCountBy } from '@/lib/lcc/lcc-match';
import type { LccAlertaComponente, LccComponente, TelemetriaEquipo } from '@/types/database';

const LCC_CATALOG_SELECT =
  'id,clave,tipo_maquina,modelo,modelos_equivalentes,componente,horometro_horas,n_parte,descripcion,cantidad,grupo,activo,import_batch_id,created_at,updated_at';

const LCC_TELEMETRIA_SELECT =
  'id,serie,modelo,marca,horometro,tipo_maquina,titulo,sede,ciudad,latitud,longitud,asesor_email,estado,anio,mes_creado,fecha_primer_mtto,created_at';

function mapLccRow(row: Record<string, unknown>): LccComponente {
  return {
    id: String(row.id),
    clave: String(row.clave ?? ''),
    tipo_maquina: String(row.tipo_maquina ?? ''),
    modelo: String(row.modelo ?? ''),
    modelos_equivalentes: (row.modelos_equivalentes as string | null) ?? null,
    componente: String(row.componente ?? ''),
    horometro_horas: Number(row.horometro_horas) || 0,
    n_parte: (row.n_parte as string | null) ?? null,
    descripcion: (row.descripcion as string | null) ?? null,
    cantidad: row.cantidad == null ? null : Number(row.cantidad),
    grupo: (row.grupo as string | null) ?? null,
    activo: row.activo !== false,
    import_batch_id: (row.import_batch_id as string | null) ?? null,
    created_at: (row.created_at as string | null) ?? null,
    updated_at: (row.updated_at as string | null) ?? null,
  };
}

function mapLeanTelemetria(row: Record<string, unknown>): TelemetriaEquipo {
  return {
    id: String(row.id ?? ''),
    serie: String(row.serie ?? '').trim(),
    modelo: String(row.modelo ?? '').trim(),
    marca: String(row.marca ?? '').trim(),
    horometro: Number(row.horometro) || 0,
    tipo_maquina: (row.tipo_maquina as string | null) ?? null,
    titulo: (row.titulo as string | null) ?? null,
    sede: (row.sede as string | null) ?? null,
    ciudad: (row.ciudad as string | null) ?? null,
    latitud: row.latitud == null || row.latitud === '' ? null : Number(row.latitud),
    longitud: row.longitud == null || row.longitud === '' ? null : Number(row.longitud),
    asesor_email: (row.asesor_email as string | null) ?? null,
    estado: (row.estado as string | null) ?? null,
    anio: row.anio == null ? null : Number(row.anio),
    mes_creado: (row.mes_creado as string | null) ?? null,
    fecha_primer_mtto: (row.fecha_primer_mtto as string | null) ?? null,
    created_at: (row.created_at as string | null) ?? null,
  };
}

export async function fetchLccCatalog(includeInactive = false): Promise<LccComponente[]> {
  if (!isSupabaseConfigured()) return [];

  const supabase = getSupabaseClient();
  const pageSize = 1000;
  const all: LccComponente[] = [];
  let from = 0;

  for (;;) {
    let query = supabase
      .from('lcc_componentes')
      .select(LCC_CATALOG_SELECT)
      .order('tipo_maquina', { ascending: true })
      .order('modelo', { ascending: true })
      .range(from, from + pageSize - 1);

    if (!includeInactive) {
      query = query.eq('activo', true);
    }

    const { data, error } = await query;
    if (error) {
      throw new Error(error.message || 'No se pudo cargar el catálogo LCC.');
    }
    if (!data?.length) break;
    all.push(...data.map((row) => mapLccRow(row as Record<string, unknown>)));
    if (data.length < pageSize) break;
    from += pageSize;
  }

  return all;
}

/** Telemetría lean solo con campos necesarios para LCC (menos payload). */
async function fetchTelemetriaLeanForLcc(): Promise<TelemetriaEquipo[]> {
  if (!isSupabaseConfigured()) return [];

  const supabase = getSupabaseClient();
  const pageSize = 1000;
  const all: TelemetriaEquipo[] = [];
  let from = 0;

  for (;;) {
    const { data, error } = await supabase
      .from('telemetria_equipos')
      .select(LCC_TELEMETRIA_SELECT)
      .order('anio', { ascending: false })
      .order('fecha_primer_mtto', { ascending: true })
      .range(from, from + pageSize - 1);

    if (error) {
      if (all.length > 0) break;
      throw new Error(error.message || 'No se pudo cargar telemetría para LCC.');
    }
    if (!data?.length) break;
    for (const row of data) {
      const mapped = mapLeanTelemetria(row as Record<string, unknown>);
      if (mapped.serie) all.push(mapped);
    }
    if (data.length < pageSize) break;
    from += pageSize;
  }

  return all;
}

export interface LccDashboardData {
  alertas: LccAlertaComponente[];
  catalogo: LccComponente[];
  maquinasActivas: number;
  maquinasConAlerta: number;
  clientesAfectados: number;
  topMaquinas: Array<{ name: string; total: number }>;
  topGrupos: Array<{ name: string; total: number }>;
  topComponentes: Array<{ name: string; total: number }>;
  topSedes: Array<{ name: string; total: number }>;
  topMarcas: Array<{ name: string; total: number }>;
  topClientes: Array<{ name: string; total: number }>;
  porEstado: Array<{ name: string; total: number }>;
}

function isTelemetriaActiva(estado: string | null | undefined): boolean {
  const value = (estado ?? '').trim().toLowerCase();
  if (!value) return true;
  return !['inactivo', 'inactive', 'cancelado', 'anulado', 'baja'].includes(value);
}

export async function fetchLccDashboard(): Promise<LccDashboardData> {
  const [catalogo, telemetria] = await Promise.all([
    fetchLccCatalog(false),
    fetchTelemetriaLeanForLcc(),
  ]);

  const maquinas = pickLatestTelemetriaPerSerie(telemetria).filter((m) =>
    isTelemetriaActiva(m.estado)
  );
  const alertas = buildLccAlertas(maquinas, catalogo);
  const seriesConAlerta = new Set(alertas.map((a) => a.serie));
  const clientes = new Set(
    alertas.map((a) => (a.titulo ?? '').trim()).filter(Boolean)
  );

  return {
    alertas,
    catalogo,
    maquinasActivas: maquinas.length,
    maquinasConAlerta: seriesConAlerta.size,
    clientesAfectados: clientes.size,
    topMaquinas: topCountBy(alertas, (a) => `${a.serie} · ${a.modelo}`),
    topGrupos: topCountBy(alertas, (a) => a.grupo),
    topComponentes: topCountBy(alertas, (a) => a.componente),
    topSedes: topCountBy(alertas, (a) => a.sede || a.ciudad || 'Sin sede'),
    topMarcas: topCountBy(alertas, (a) => a.marca || 'Sin marca'),
    topClientes: topCountBy(alertas, (a) => a.titulo || 'Sin cliente'),
    porEstado: topCountBy(alertas, (a) => a.estado, 4),
  };
}

export async function countLccByImportBatch(batchId: string): Promise<number> {
  if (!isSupabaseConfigured() || !batchId) return 0;
  const supabase = getSupabaseClient();
  const { count, error } = await supabase
    .from('lcc_componentes')
    .select('id', { count: 'exact', head: true })
    .eq('import_batch_id', batchId);
  if (error) throw new Error(error.message);
  return count ?? 0;
}

export async function deleteLccImportBatch(batchId: string): Promise<{ deleted: number }> {
  if (!isSupabaseConfigured()) throw new Error('Supabase no configurado');
  const supabase = getSupabaseClient();
  const { data, error } = await supabase
    .from('lcc_componentes')
    .delete()
    .eq('import_batch_id', batchId)
    .select('id');
  if (error) throw new Error(error.message);

  await supabase
    .from('importaciones')
    .update({ estado: 'revertido' })
    .eq('id', batchId);

  return { deleted: data?.length ?? 0 };
}
