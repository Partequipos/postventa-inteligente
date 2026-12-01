import {
  mapEncuestaRealizadaFromRecord,
  type EncuestaRealizadaImportRow,
} from '@/lib/encuestas/encuesta-import';

function cellToString(value: unknown): string {
  if (value == null) return '';
  if (typeof value === 'boolean') return value ? 'Sí' : 'No';
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  if (value instanceof Date && !Number.isNaN(value.getTime())) return value.toISOString();
  if (Array.isArray(value)) {
    return value.map((v) => cellToString(v)).filter(Boolean).join('; ');
  }
  if (typeof value === 'object') {
    const obj = value as Record<string, unknown>;
    if ('answer' in obj) return cellToString(obj.answer);
    if ('value' in obj) return cellToString(obj.value);
    if ('text' in obj) return cellToString(obj.text);
    try {
      return JSON.stringify(value);
    } catch {
      return '';
    }
  }
  return String(value).trim();
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value) && !(value instanceof Date);
}

function flattenObject(
  source: Record<string, unknown>,
  target: Record<string, string> = {}
): Record<string, string> {
  for (const [key, raw] of Object.entries(source)) {
    if (raw == null) continue;

    if (isPlainObject(raw)) {
      if ('question' in raw && ('answer' in raw || 'response' in raw)) {
        const q = cellToString(raw.question);
        const a = cellToString(raw.answer ?? raw.response);
        if (q) target[q] = a;
        continue;
      }
      if ('answer' in raw || 'value' in raw || 'text' in raw) {
        target[key] = cellToString(raw);
        continue;
      }
      flattenObject(raw, target);
      continue;
    }

    target[key] = cellToString(raw);
  }
  return target;
}

/**
 * Normaliza el body que envía Power Automate / Forms a un mapa pregunta → respuesta.
 * Acepta:
 * - objeto plano con columnas del Forms
 * - { answers | respuestas | fields | data: {...} }
 * - { body: {...} }
 * - lista [{ question, answer }]
 */
export function normalizeFormsWebhookPayload(
  body: unknown
): { flat: Record<string, string>; responseId: string | null } {
  if (body == null || typeof body !== 'object') {
    return { flat: {}, responseId: null };
  }

  let root = body as Record<string, unknown>;
  if (root.body && typeof root.body === 'object' && !Array.isArray(root.body)) {
    root = { ...root, ...(root.body as Record<string, unknown>) };
  }

  const responseId = cellToString(
    root.responseId ??
      root.response_id ??
      root.idRespuesta ??
      root.IdRespuesta ??
      root.ID ??
      root.id ??
      ''
  );

  const candidates = [root.answers, root.respuestas, root.fields, root.data, root.response];
  let flat: Record<string, string> = {};

  for (const candidate of candidates) {
    if (Array.isArray(candidate)) {
      for (const item of candidate) {
        if (!item || typeof item !== 'object') continue;
        const row = item as Record<string, unknown>;
        const q = cellToString(row.question ?? row.pregunta ?? row.name ?? row.key);
        const a = cellToString(row.answer ?? row.respuesta ?? row.value ?? row.text);
        if (q) flat[q] = a;
      }
      if (Object.keys(flat).length > 0) break;
    }
    if (candidate && typeof candidate === 'object' && !Array.isArray(candidate)) {
      flat = flattenObject(candidate as Record<string, unknown>);
      if (Object.keys(flat).length > 0) break;
    }
  }

  if (Object.keys(flat).length === 0) {
    flat = flattenObject(root);
  }

  // Asegurar ID visible para el mapper
  if (responseId && !flat.ID && !flat.Id && !flat.forms_id) {
    flat.ID = responseId;
  }

  return { flat, responseId: responseId || null };
}

export function mapFormsWebhookToImportRow(
  body: unknown
): EncuestaRealizadaImportRow | null {
  const { flat, responseId } = normalizeFormsWebhookPayload(body);
  return mapEncuestaRealizadaFromRecord(flat, 0, responseId);
}

export function buildEncuestaRealizadaDbPayload(
  row: EncuestaRealizadaImportRow,
  updatedBy: string
): Record<string, unknown> {
  return {
    forms_id: row.forms_id,
    observaciones: row.observaciones,
    cliente: row.cliente,
    creado: row.creado ?? new Date().toISOString(),
    encuestado: row.encuestado ?? 'Sí',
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
    respuesta: row.respuesta ?? 'En seguimiento',
    respuesta_solicitud: row.respuesta_solicitud,
    conclusion: row.conclusion,
    plan_accion: row.plan_accion,
    modificado: row.modificado ?? new Date().toISOString(),
    tiempo_respuesta_cotizacion: row.tiempo_respuesta_cotizacion,
    sede: row.sede,
    creado_por: row.creado_por ?? updatedBy,
    clave: row.clave,
    activo: true,
    updated_by: updatedBy,
    updated_at: new Date().toISOString(),
    created_by: updatedBy,
  };
}
