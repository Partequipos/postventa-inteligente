import * as XLSX from 'xlsx';

export const ENCUESTA_OPORTUNIDAD_COLUMNS = [
  'OTT',
  'Cliente',
  'TipodeServicio',
  'FechadeServicio',
  'Equipo',
  'Marca',
  'Sede',
  'Telefonodecontacto',
  'Email',
  'Nit',
  'Creado',
] as const;

/** Encabezados alineados al export Microsoft Forms / importador. */
export const ENCUESTA_REALIZADA_COLUMNS = [
  'Observaciones',
  'Cliente',
  'Creado',
  'Encuestado',
  'CorreoDiligencia',
  'ID',
  'Persona Encuestada',
  'Descripcion',
  'Correo Responsable',
  'Correo',
  '¿Se realizo el servicio en sus instalaciones?',
  'Por favor califique si los comportamientos y cumplimiento de procedimientos del personal fueron estándares y enfocados en la prevención de riesgos',
  '¿El uso de los elementos de protección personal fue acorde a los riesgos y usados de forma permanente?',
  'Tipo de Comunicación',
  'EncargadoDelArea',
  '¿El tiempo para la solución de su solicitud fue oportuno?',
  '¿Su solicitud fue resulta?',
  '¿Por qué El tiempo para la solución de su solicitud no fue oportuno?',
  '¿Por qué? solución de su solicitud no fue oportuno',
  '¿Por qué considera que no fue resuelto?',
  'd) Otra (Pregunta de campo abierto)',
  '¿Como califica la atención prestada por el personal técnico? De 1 a 5 donde 1 es muy mala y 5 excelente',
  'Si es menor de 4 explique porque:',
  '¿Por qué? Atención prestada por el personal Técnico',
  'Considera que el valor del servicio fue:',
  '¿Por qué Considera que el valor del servicio fue Alto?',
  'TipoCliente',
  'NPS ¿Qué tan probable es que recomiende el servicio técnico de Partequipos con un compañero conocido, familiar o amigo?',
  '¿Qué te hace elegir esta puntuación?',
  'Respuesta',
  'Respuesta a Solicitud',
  'Conclusión',
  'Plan de accion',
  'Modificado',
  'Indique el tiempo de respuesta de su solicitud de cotización',
  'Sede',
  'Creado por',
] as const;

export interface EncuestaOportunidadImportRow {
  ott: string;
  cliente: string;
  tipo_servicio: string | null;
  fecha_servicio: string | null;
  equipo: string | null;
  marca: string | null;
  sede: string | null;
  telefono_contacto: string | null;
  email: string | null;
  nit: string | null;
  creado_origen: string | null;
  clave: string;
  excelRow: number;
}

export interface EncuestaRealizadaImportRow {
  forms_id: string;
  observaciones: string | null;
  cliente: string | null;
  creado: string | null;
  encuestado: string | null;
  correo_diligencia: string | null;
  persona_encuestada: string | null;
  descripcion: string | null;
  correo_responsable: string | null;
  correo: string | null;
  servicio_en_instalaciones: string | null;
  calif_comportamientos_epp: string | null;
  uso_epp_acorde: string | null;
  tipo_comunicacion: string | null;
  encargado_area: string | null;
  tiempo_solucion_oportuno: string | null;
  solicitud_resuelta: string | null;
  porque_tiempo_no_oportuno: string | null;
  porque_solucion_no_oportuno: string | null;
  porque_no_resuelto: string | null;
  otra_abierta: string | null;
  calif_atencion_tecnico: string | null;
  porque_atencion_menor_4: string | null;
  porque_atencion_tecnico: string | null;
  valor_servicio: string | null;
  porque_valor_alto: string | null;
  tipo_cliente: string | null;
  nps: number | null;
  porque_nps: string | null;
  respuesta: string | null;
  respuesta_solicitud: string | null;
  conclusion: string | null;
  plan_accion: string | null;
  modificado: string | null;
  tiempo_respuesta_cotizacion: string | null;
  sede: string | null;
  creado_por: string | null;
  clave: string;
  excelRow: number;
}

function normalizeHeader(header: string): string {
  return header
    .replace(/^\uFEFF/, '')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '');
}

function cellToString(value: unknown): string {
  if (value == null) return '';
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return value.toISOString();
  }
  if (typeof value === 'number' && Number.isFinite(value)) {
    // Excel serial date (~ days since 1899-12-30)
    if (value > 20000 && value < 60000) {
      const epoch = Date.UTC(1899, 11, 30) + value * 86400000;
      return new Date(epoch).toISOString();
    }
    return String(value);
  }
  return String(value).trim().replace(/^["']+|["']+$/g, '').trim();
}

function getField(row: Record<string, string>, ...keys: string[]): string {
  const entries = Object.entries(row).map(([k, v]) => [normalizeHeader(k), v] as const);
  for (const key of keys) {
    const target = normalizeHeader(key);
    const found = entries.find(([k]) => k === target || k.includes(target));
    if (found?.[1]) return found[1].trim();
  }
  return '';
}

function nullable(value: string): string | null {
  const v = value.trim();
  return v ? v : null;
}

function parseNps(raw: string): number | null {
  if (!raw.trim()) return null;
  const n = Number(String(raw).replace(/[^\d.-]/g, ''));
  return Number.isFinite(n) ? n : null;
}

/** DD/MM/YYYY or ISO → ISO date (YYYY-MM-DD) when possible. */
export function parseFlexibleDate(raw: string): string | null {
  const v = raw.trim();
  if (!v) return null;
  const iso = Date.parse(v);
  if (!Number.isNaN(iso)) return new Date(iso).toISOString();

  const m = v.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:\s+(\d{1,2}):(\d{2})(?::(\d{2}))?)?/);
  if (!m) return v;
  const day = Number(m[1]);
  const month = Number(m[2]);
  const year = Number(m[3]);
  const hour = Number(m[4] ?? 0);
  const min = Number(m[5] ?? 0);
  const sec = Number(m[6] ?? 0);
  const d = new Date(Date.UTC(year, month - 1, day, hour, min, sec));
  if (Number.isNaN(d.getTime())) return v;
  return d.toISOString();
}

function toDateOnly(isoOrRaw: string | null): string | null {
  if (!isoOrRaw) return null;
  const parsed = parseFlexibleDate(isoOrRaw);
  if (!parsed) return null;
  if (/^\d{4}-\d{2}-\d{2}/.test(parsed)) return parsed.slice(0, 10);
  return parsed;
}

function sheetToRecords(workbook: XLSX.WorkBook): Record<string, string>[] {
  const sheetName = workbook.SheetNames[0];
  if (!sheetName) return [];
  const sheet = workbook.Sheets[sheetName];
  const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, {
    defval: '',
    raw: false,
  });
  return rows.map((row) => {
    const out: Record<string, string> = {};
    for (const [k, v] of Object.entries(row)) {
      out[k] = cellToString(v);
    }
    return out;
  });
}

function mapOportunidadRow(
  row: Record<string, string>,
  excelRow: number
): EncuestaOportunidadImportRow | null {
  const ott = getField(row, 'OTT', 'Ott', 'ott');
  const cliente = getField(row, 'Cliente', 'cliente');
  if (!ott || !cliente) return null;

  const creadoRaw = getField(row, 'Creado', 'creado', 'Created');
  const fechaRaw = getField(row, 'FechadeServicio', 'Fecha de Servicio', 'FechaServicio');

  const clave = `ott:${ott}|cli:${cliente.toLowerCase()}|fs:${fechaRaw || ''}`;

  return {
    ott,
    cliente,
    tipo_servicio: nullable(
      getField(row, 'TipodeServicio', 'Tipo de Servicio', 'TipoServicio')
    ),
    fecha_servicio: toDateOnly(fechaRaw),
    equipo: nullable(getField(row, 'Equipo', 'equipo')),
    marca: nullable(getField(row, 'Marca', 'marca')),
    sede: nullable(getField(row, 'Sede', 'sede')),
    telefono_contacto: nullable(
      getField(row, 'Telefonodecontacto', 'Telefono de contacto', 'Telefono')
    ),
    email: nullable(getField(row, 'Email', 'Correo', 'E-mail')),
    nit: nullable(getField(row, 'Nit', 'NIT')),
    creado_origen: creadoRaw ? parseFlexibleDate(creadoRaw) : null,
    clave,
    excelRow,
  };
}

/**
 * Mapea un registro plano (Excel / Power Automate / Forms) a fila de encuesta.
 * `fallbackFormsId` permite webhook sin columna ID explícita.
 */
export function mapEncuestaRealizadaFromRecord(
  row: Record<string, string>,
  excelRow = 0,
  fallbackFormsId?: string | null
): EncuestaRealizadaImportRow | null {
  const forms_id =
    getField(row, 'ID', 'Id', 'forms_id', 'Id respuesta', 'responseId', 'Response Id') ||
    (fallbackFormsId ?? '').trim();
  if (!forms_id) return null;

  const creadoRaw = getField(row, 'Creado', 'Start time', 'Completion time');
  const modificadoRaw = getField(row, 'Modificado', 'Last modified time');

  return {
    forms_id,
    observaciones: nullable(getField(row, 'Observaciones', 'observaciones')),
    cliente: nullable(getField(row, 'Cliente', 'cliente')),
    creado: creadoRaw ? parseFlexibleDate(creadoRaw) : null,
    encuestado: nullable(getField(row, 'Encuestado', 'encuestado')),
    correo_diligencia: nullable(
      getField(row, 'CorreoDiligencia', 'Correo Diligencia', 'Email')
    ),
    persona_encuestada: nullable(
      getField(row, 'Persona Encuestada', 'PersonaEncuestada')
    ),
    descripcion: nullable(getField(row, 'Descripcion', 'Descripción', 'OTT')),
    correo_responsable: nullable(
      getField(row, 'Correo Responsable', 'CorreoResponsable')
    ),
    correo: nullable(getField(row, 'Correo', 'correo')),
    servicio_en_instalaciones: nullable(
      getField(
        row,
        '¿Se realizo el servicio en sus instalaciones?',
        'Se realizo el servicio en sus instalaciones'
      )
    ),
    calif_comportamientos_epp: nullable(
      getField(
        row,
        'Por favor califique si los comportamientos y cumplimiento de procedimientos del personal fueron estándares y enfocados en la prevención de riesgos',
        'calif_comportamientos_epp'
      )
    ),
    uso_epp_acorde: nullable(
      getField(
        row,
        '¿El uso de los elementos de protección personal fue acorde a los riesgos y usados de forma permanente?',
        'uso_epp'
      )
    ),
    tipo_comunicacion: nullable(
      getField(row, 'Tipo de Comunicación', 'TipoComunicacion')
    ),
    encargado_area: nullable(getField(row, 'EncargadoDelArea', 'Encargado del Area')),
    tiempo_solucion_oportuno: nullable(
      getField(row, '¿El tiempo para la solución de su solicitud fue oportuno?')
    ),
    solicitud_resuelta: nullable(getField(row, '¿Su solicitud fue resulta?', '¿Su solicitud fue resuelta?')),
    porque_tiempo_no_oportuno: nullable(
      getField(row, '¿Por qué El tiempo para la solución de su solicitud no fue oportuno?')
    ),
    porque_solucion_no_oportuno: nullable(
      getField(row, '¿Por qué? solución de su solicitud no fue oportuno')
    ),
    porque_no_resuelto: nullable(getField(row, '¿Por qué considera que no fue resuelto?')),
    otra_abierta: nullable(getField(row, 'd) Otra (Pregunta de campo abierto)', 'Otra')),
    calif_atencion_tecnico: nullable(
      getField(
        row,
        '¿Como califica la atención prestada por el personal técnico? De 1 a 5 donde 1 es muy mala y 5 excelente',
        'calificacion atencion'
      )
    ),
    porque_atencion_menor_4: nullable(
      getField(row, 'Si es menor de 4 explique porque:', 'Si es menor de 4 explique porque')
    ),
    porque_atencion_tecnico: nullable(
      getField(row, '¿Por qué? Atención prestada por el personal Técnico')
    ),
    valor_servicio: nullable(getField(row, 'Considera que el valor del servicio fue:')),
    porque_valor_alto: nullable(
      getField(row, '¿Por qué Considera que el valor del servicio fue Alto?')
    ),
    tipo_cliente: nullable(getField(row, 'TipoCliente', 'Tipo Cliente')),
    nps: parseNps(
      getField(
        row,
        'NPS ¿Qué tan probable es que recomiende el servicio técnico de Partequipos con un compañero conocido, familiar o amigo?',
        'NPS'
      )
    ),
    porque_nps: nullable(getField(row, '¿Qué te hace elegir esta puntuación?')),
    respuesta: nullable(getField(row, 'Respuesta', 'respuesta')),
    respuesta_solicitud: nullable(
      getField(row, 'Respuesta a Solicitud', 'RespuestaSolicitud')
    ),
    conclusion: nullable(getField(row, 'Conclusión', 'Conclusion', 'concluye')),
    plan_accion: nullable(getField(row, 'Plan de accion', 'Plan de acción')),
    modificado: modificadoRaw ? parseFlexibleDate(modificadoRaw) : null,
    tiempo_respuesta_cotizacion: nullable(
      getField(row, 'Indique el tiempo de respuesta de su solicitud de cotización')
    ),
    sede: nullable(getField(row, 'Sede', 'sede')),
    creado_por: nullable(getField(row, 'Creado por', 'CreadoPor')),
    clave: `forms:${forms_id}`,
    excelRow,
  };
}

function mapRealizadaRow(
  row: Record<string, string>,
  excelRow: number
): EncuestaRealizadaImportRow | null {
  return mapEncuestaRealizadaFromRecord(row, excelRow);
}

export function parseEncuestaOportunidadesFile(file: ArrayBuffer): {
  rows: EncuestaOportunidadImportRow[];
  skipped: number;
} {
  const workbook = XLSX.read(file, { type: 'array', cellDates: true });
  const records = sheetToRecords(workbook);
  const rows: EncuestaOportunidadImportRow[] = [];
  let skipped = 0;
  records.forEach((rec, idx) => {
    const mapped = mapOportunidadRow(rec, idx + 2);
    if (mapped) rows.push(mapped);
    else skipped += 1;
  });
  return { rows, skipped };
}

export function parseEncuestasRealizadasFile(file: ArrayBuffer): {
  rows: EncuestaRealizadaImportRow[];
  skipped: number;
} {
  const workbook = XLSX.read(file, { type: 'array', cellDates: true });
  const records = sheetToRecords(workbook);
  const rows: EncuestaRealizadaImportRow[] = [];
  let skipped = 0;
  records.forEach((rec, idx) => {
    const mapped = mapRealizadaRow(rec, idx + 2);
    if (mapped) rows.push(mapped);
    else skipped += 1;
  });
  return { rows, skipped };
}
