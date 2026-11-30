import { getSupabaseClient, isSupabaseConfigured } from '@/lib/supabase/client';
import {
  parseEncuestaOportunidadesFile,
  parseEncuestasRealizadasFile,
  type EncuestaOportunidadImportRow,
  type EncuestaRealizadaImportRow,
} from '@/lib/encuestas/encuesta-import';
import type { ImportExcelResponse } from '@/services/import.service';

const BATCH_SIZE = 80;
const MAX_ERROR_SAMPLES = 30;

export interface EncuestaImportProgress {
  phase: 'parse' | 'upload' | 'done';
  processed: number;
  total: number;
  ok: number;
  updated: number;
  errors: number;
}

function chunkArray<T>(items: T[], size: number): T[][] {
  const chunks: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    chunks.push(items.slice(i, i + size));
  }
  return chunks;
}

function resolveImportEstado(recordsOk: number, recordsError: number): string {
  if (recordsError <= 0) return 'completado';
  return recordsOk > 0 ? 'parcial' : 'fallido';
}

async function refreshSessionIfNeeded(): Promise<void> {
  const supabase = getSupabaseClient();
  const { data } = await supabase.auth.getSession();
  if (!data.session) {
    throw new Error('Debe iniciar sesión para importar encuestas.');
  }
  const expiresAt = data.session.expires_at ?? 0;
  const nowSec = Math.floor(Date.now() / 1000);
  if (expiresAt - nowSec < 120) {
    await supabase.auth.refreshSession();
  }
}

async function createImportBatch(
  fileName: string,
  total: number
): Promise<string | null> {
  const supabase = getSupabaseClient();
  const { data, error } = await supabase
    .from('importaciones')
    .insert({
      modulo: 'encuestas',
      nombre_archivo: fileName,
      tipo_archivo: fileName.split('.').pop() ?? 'xlsx',
      registros_total: total,
      registros_ok: 0,
      registros_error: 0,
      estado: 'procesando',
    })
    .select('id')
    .single();
  if (error) return null;
  return data?.id ?? null;
}

async function finalizeImportBatch(
  batchId: string | null,
  ok: number,
  errors: number
): Promise<void> {
  if (!batchId) return;
  const supabase = getSupabaseClient();
  await supabase
    .from('importaciones')
    .update({
      registros_ok: ok,
      registros_error: errors,
      registros_total: ok + errors,
      estado: resolveImportEstado(ok, errors),
      completed_at: new Date().toISOString(),
    })
    .eq('id', batchId);
}

function currentPeriodo(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

function oportunidadPayload(
  row: EncuestaOportunidadImportRow,
  updatedBy: string,
  importBatchId: string | null
): Record<string, unknown> {
  return {
    ott: row.ott,
    cliente: row.cliente,
    tipo_servicio: row.tipo_servicio,
    fecha_servicio: row.fecha_servicio,
    equipo: row.equipo,
    marca: row.marca,
    sede: row.sede,
    telefono_contacto: row.telefono_contacto,
    email: row.email,
    nit: row.nit,
    creado_origen: row.creado_origen,
    periodo_carga: currentPeriodo(),
    estado: 'disponible',
    clave: row.clave,
    import_batch_id: importBatchId,
    activo: true,
    updated_by: updatedBy,
    updated_at: new Date().toISOString(),
    created_by: updatedBy,
  };
}

function realizadaPayload(
  row: EncuestaRealizadaImportRow,
  updatedBy: string,
  importBatchId: string | null
): Record<string, unknown> {
  return {
    forms_id: row.forms_id,
    observaciones: row.observaciones,
    cliente: row.cliente,
    creado: row.creado,
    encuestado: row.encuestado,
    correo_diligencia: row.correo_diligencia,
    persona_encuestada: row.persona_encuestada,
    descripcion: row.descripcion,
    correo_responsable: row.correo_responsable,
    correo: row.correo,
    servicio_en_instalaciones: row.servicio_en_instalaciones,
    calif_comportamientos_epp: row.calif_comportamientos_epp,
    uso_epp_acorde: row.uso_epp_acorde,
    tipo_comunicacion: row.tipo_comunicacion,
    encargado_area: row.encargado_area,
    tiempo_solucion_oportuno: row.tiempo_solucion_oportuno,
    solicitud_resuelta: row.solicitud_resuelta,
    porque_tiempo_no_oportuno: row.porque_tiempo_no_oportuno,
    porque_solucion_no_oportuno: row.porque_solucion_no_oportuno,
    porque_no_resuelto: row.porque_no_resuelto,
    otra_abierta: row.otra_abierta,
    calif_atencion_tecnico: row.calif_atencion_tecnico,
    porque_atencion_menor_4: row.porque_atencion_menor_4,
    porque_atencion_tecnico: row.porque_atencion_tecnico,
    valor_servicio: row.valor_servicio,
    porque_valor_alto: row.porque_valor_alto,
    tipo_cliente: row.tipo_cliente,
    nps: row.nps,
    porque_nps: row.porque_nps,
    respuesta: row.respuesta,
    respuesta_solicitud: row.respuesta_solicitud,
    conclusion: row.conclusion,
    plan_accion: row.plan_accion,
    modificado: row.modificado,
    tiempo_respuesta_cotizacion: row.tiempo_respuesta_cotizacion,
    sede: row.sede,
    creado_por: row.creado_por,
    clave: row.clave,
    import_batch_id: importBatchId,
    activo: true,
    updated_by: updatedBy,
    updated_at: new Date().toISOString(),
    created_by: updatedBy,
  };
}

async function upsertBatches<T extends { excelRow: number }>(
  rows: T[],
  table: string,
  conflict: string,
  toPayload: (row: T) => Record<string, unknown>,
  onProgress?: (p: EncuestaImportProgress) => void
): Promise<{ ok: number; updated: number; errors: Array<{ row: number; message: string }> }> {
  const supabase = getSupabaseClient();
  let ok = 0;
  let updated = 0;
  let processed = 0;
  const errors: Array<{ row: number; message: string }> = [];
  const total = rows.length;

  const report = () => {
    onProgress?.({
      phase: 'upload',
      processed,
      total,
      ok,
      updated,
      errors: errors.length,
    });
  };

  for (const batch of chunkArray(rows, BATCH_SIZE)) {
    const payload = batch.map(toPayload);
    const { data, error } = await supabase
      .from(table)
      .upsert(payload, { onConflict: conflict })
      .select('id');

    processed += batch.length;
    if (error) {
      for (const row of batch) {
        if (errors.length >= MAX_ERROR_SAMPLES) break;
        errors.push({ row: row.excelRow, message: error.message });
      }
    } else {
      ok += data?.length ?? batch.length;
      updated += batch.length;
    }
    report();
  }

  return { ok, updated, errors };
}

/** Tras importar respuestas Forms, marca oportunidades emparejadas por OTT. */
async function linkOportunidadesByOtt(
  realizadas: EncuestaRealizadaImportRow[],
  updatedBy: string
): Promise<void> {
  const otts = Array.from(
    new Set(
      realizadas
        .map((r) => (r.descripcion ?? '').trim())
        .filter((v) => /^\d+$/.test(v))
    )
  );
  if (otts.length === 0) return;

  const supabase = getSupabaseClient();
  for (const chunk of chunkArray(otts, 50)) {
    await supabase
      .from('encuesta_oportunidades')
      .update({
        estado: 'encuestada',
        updated_at: new Date().toISOString(),
        updated_by: updatedBy,
      })
      .in('ott', chunk)
      .eq('activo', true)
      .in('estado', ['disponible', 'en_proceso']);
  }
}

export async function importEncuestaOportunidadesFromFile(
  file: File,
  updatedBy: string,
  onProgress?: (p: EncuestaImportProgress) => void
): Promise<ImportExcelResponse> {
  if (!isSupabaseConfigured()) throw new Error('Supabase no está configurado.');
  await refreshSessionIfNeeded();

  onProgress?.({ phase: 'parse', processed: 0, total: 0, ok: 0, updated: 0, errors: 0 });
  const buffer = await file.arrayBuffer();
  const { rows, skipped } = parseEncuestaOportunidadesFile(buffer);
  const batchId = await createImportBatch(file.name, rows.length);

  const result = await upsertBatches(
    rows,
    'encuesta_oportunidades',
    'clave',
    (row) => oportunidadPayload(row, updatedBy, batchId),
    onProgress
  );

  await finalizeImportBatch(batchId, result.ok, result.errors.length + skipped);
  onProgress?.({
    phase: 'done',
    processed: rows.length,
    total: rows.length,
    ok: result.ok,
    updated: result.updated,
    errors: result.errors.length,
  });

  return {
    recordsOk: result.ok,
    recordsError: result.errors.length,
    duplicates: 0,
    total: rows.length + skipped,
    skipped,
    errors: result.errors,
  };
}

export async function importEncuestasRealizadasFromFile(
  file: File,
  updatedBy: string,
  onProgress?: (p: EncuestaImportProgress) => void
): Promise<ImportExcelResponse> {
  if (!isSupabaseConfigured()) throw new Error('Supabase no está configurado.');
  await refreshSessionIfNeeded();

  onProgress?.({ phase: 'parse', processed: 0, total: 0, ok: 0, updated: 0, errors: 0 });
  const buffer = await file.arrayBuffer();
  const { rows, skipped } = parseEncuestasRealizadasFile(buffer);
  const batchId = await createImportBatch(file.name, rows.length);

  const result = await upsertBatches(
    rows,
    'encuestas_realizadas',
    'clave',
    (row) => realizadaPayload(row, updatedBy, batchId),
    onProgress
  );

  try {
    await linkOportunidadesByOtt(rows, updatedBy);
  } catch {
    // No bloquear la importación si el emparejamiento falla
  }

  await finalizeImportBatch(batchId, result.ok, result.errors.length + skipped);
  onProgress?.({
    phase: 'done',
    processed: rows.length,
    total: rows.length,
    ok: result.ok,
    updated: result.updated,
    errors: result.errors.length,
  });

  return {
    recordsOk: result.ok,
    recordsError: result.errors.length,
    duplicates: 0,
    total: rows.length + skipped,
    skipped,
    errors: result.errors,
  };
}
