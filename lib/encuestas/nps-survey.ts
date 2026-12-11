import type { SupabaseClient } from '@supabase/supabase-js';

export const NPS_SEDES = [
  'Barranquilla',
  'Medellín',
  'Bogotá',
  'Cali',
  'Montería',
] as const;

export type NpsSede = (typeof NPS_SEDES)[number];

export const NPS_SERVICIOS = [
  'Mantenimiento Correctivo',
  'Mantenimiento Preventivo',
  'Diagnóstico (TODO LO QUE DIGA DIAGNOSTICO Y CORTESIA COMERCIAL)',
  'Garantía (GARANTIA FABRICA MAQUINA, GARANTIA ALISTAMIENTO USADA, GARANTIA FABRICA MAQUINA)',
] as const;

export type NpsServicio = (typeof NPS_SERVICIOS)[number];

export const NPS_ENCARGADO_AREA =
  'DIRECTOR NACIONAL DE SERVICIO POSVENTA — jestrada@partequipos.com';

export const NPS_ENCARGADO_EMAIL = 'jestrada@partequipos.com';

export const LIKERT_OPCIONES = [
  'Totalmente en desacuerdo',
  'En desacuerdo',
  'Ni de acuerdo ni en desacuerdo',
  'De acuerdo',
  'Totalmente de acuerdo',
] as const;

export type LikertOpcion = (typeof LIKERT_OPCIONES)[number];

export const TIEMPO_COTIZACION_OPCIONES = [
  'Entre 1 a 8 horas',
  'Entre 8 a 16 horas',
  'Una semana',
  'Mas de una semana',
] as const;

export const ATENCION_FACTORES = [
  'Amabilidad',
  'Conocimiento',
  'Presentación',
  'Orden',
  'Puntualidad',
] as const;

export const PORQUE_NO_RESUELTO_OPCIONES = [
  'a) El equipo quedo con la misma falla',
  'b) El equipo quedo con otra falla',
  'c) El equipo operaba, y ya no opera',
  'd) Otra (Pregunta de campo abierto)',
] as const;

export type NpsTipoCliente = 'Promotor' | 'Pasivo' | 'Detractor';

/** Resultado del contacto telefónico al cerrar la gestión. */
export type NpsResultadoContacto =
  | 'encuestado'
  | 'no_contesta'
  | 'no_quiere_responder';

export const NPS_RESULTADO_OPTIONS: Array<{
  value: NpsResultadoContacto;
  label: string;
  hint: string;
}> = [
  {
    value: 'encuestado',
    label: '1. Encuestado',
    hint: 'El cliente atendió y respondió. Se guarda la encuesta completa y se envía el correo NPS.',
  },
  {
    value: 'no_contesta',
    label: '2. Cliente no contesta (no atiende el teléfono)',
    hint: 'No contestó / no atendió la llamada. Queda registrada; puede reintentarse después. Sin correo.',
  },
  {
    value: 'no_quiere_responder',
    label: '3. Cliente no quiere responder la encuesta',
    hint: 'Atendió pero rechazó diligenciar. Se registra como descartada. Sin correo.',
  },
];

export interface NpsSurveyFormValues {
  sede: NpsSede | '';
  cliente: string;
  personaEncuestada: string;
  ott: string;
  servicio: NpsServicio | '';
  encargadoArea: typeof NPS_ENCARGADO_AREA | '';
  servicioEnInstalaciones: 'Sí' | 'No' | '';
  califComportamientosEpp: LikertOpcion | '';
  usoEppAcorde: LikertOpcion | '';
  tiempoRespuestaCotizacion: (typeof TIEMPO_COTIZACION_OPCIONES)[number] | '';
  solicitudResuelta: 'Sí' | 'No' | '';
  tiempoSolucionOportuno: 'Sí' | 'No' | '';
  porqueNoResuelto: (typeof PORQUE_NO_RESUELTO_OPCIONES)[number] | '';
  otraAbierta: string;
  califAtencionTecnico: '1' | '2' | '3' | '4' | '5' | '';
  atencionFactores: string[];
  porqueAtencionMenor4: string;
  porqueAtencionTecnico: string;
  valorServicio: 'Bajo' | 'Justo' | 'Alto' | '';
  porqueValorAlto: string;
  nps: number | null;
  porqueNps: string;
  /** Observación de cierre: encuestado | no atiende | no quiere responder */
  resultadoContacto: NpsResultadoContacto | '';
  observacionCierre: string;
}

export interface NpsSurveySubmitPayload extends NpsSurveyFormValues {
  oportunidadId?: string | null;
}

export function emptyNpsSurveyForm(): NpsSurveyFormValues {
  return {
    sede: '',
    cliente: '',
    personaEncuestada: '',
    ott: '',
    servicio: '',
    encargadoArea: '',
    servicioEnInstalaciones: '',
    califComportamientosEpp: '',
    usoEppAcorde: '',
    tiempoRespuestaCotizacion: '',
    solicitudResuelta: '',
    tiempoSolucionOportuno: '',
    porqueNoResuelto: '',
    otraAbierta: '',
    califAtencionTecnico: '',
    atencionFactores: [],
    porqueAtencionMenor4: '',
    porqueAtencionTecnico: '',
    valorServicio: '',
    porqueValorAlto: '',
    nps: null,
    porqueNps: '',
    resultadoContacto: '',
    observacionCierre: '',
  };
}

/** @deprecated Prefer isSinCuestionarioNps — se mantiene por compatibilidad. */
export function isSinCuestionarioNps(
  values: Pick<NpsSurveyFormValues, 'resultadoContacto'>
): boolean {
  return (
    values.resultadoContacto === 'no_contesta' ||
    values.resultadoContacto === 'no_quiere_responder'
  );
}

/** Alias: sin cuestionario (no atiende o no quiere responder). */
export function isNoContesta(values: Pick<NpsSurveyFormValues, 'resultadoContacto'>): boolean {
  return isSinCuestionarioNps(values);
}

export function observacionDefaultPorResultado(
  resultado: NpsResultadoContacto | ''
): string {
  if (resultado === 'no_contesta') {
    return 'Cliente no contesta (no atiende el teléfono)';
  }
  if (resultado === 'no_quiere_responder') {
    return 'Cliente no quiere responder la encuesta';
  }
  if (resultado === 'encuestado') return 'Encuestado';
  return '';
}

export function oportunidadEstadoPorResultado(
  resultado: NpsResultadoContacto
): 'encuestada' | 'no_contesta' | 'descartada' {
  if (resultado === 'no_contesta') return 'no_contesta';
  if (resultado === 'no_quiere_responder') return 'descartada';
  return 'encuestada';
}

export function matchSedeFromText(raw: string | null | undefined): NpsSede | '' {
  const value = (raw ?? '').trim().toLowerCase();
  if (!value) return '';
  const found = NPS_SEDES.find((s) => s.toLowerCase() === value || value.includes(s.toLowerCase()));
  return found ?? '';
}

export function inferServicioFromOportunidad(tipo: string | null | undefined): NpsServicio | '' {
  const t = (tipo ?? '').toUpperCase();
  if (t.includes('CORRECTIV')) return 'Mantenimiento Correctivo';
  if (t.includes('PREVENTIV')) return 'Mantenimiento Preventivo';
  if (t.includes('DIAGNOST') || t.includes('CORTESIA')) {
    return 'Diagnóstico (TODO LO QUE DIGA DIAGNOSTICO Y CORTESIA COMERCIAL)';
  }
  if (t.includes('GARANT')) {
    return 'Garantía (GARANTIA FABRICA MAQUINA, GARANTIA ALISTAMIENTO USADA, GARANTIA FABRICA MAQUINA)';
  }
  return '';
}

export function npsToTipoCliente(nps: number): NpsTipoCliente {
  if (nps <= 6) return 'Detractor';
  if (nps <= 8) return 'Pasivo';
  return 'Promotor';
}

/** Validación mínima para cierre sin cuestionario NPS (no atiende / no quiere responder). */
export function validateNpsNoContesta(values: NpsSurveyFormValues): string[] {
  const errors: string[] = [];
  if (!values.cliente.trim()) errors.push('Indique el cliente (elige una encuesta disponible).');
  if (!values.ott.trim()) errors.push('Indique la OTT (elige una encuesta disponible).');
  if (!values.sede) errors.push('Indique la sede.');
  if (!isSinCuestionarioNps(values)) {
    errors.push(
      'Seleccione la observación: no atiende el teléfono o no quiere responder la encuesta.'
    );
  }
  return errors;
}

export function validateNpsSurveyForm(values: NpsSurveyFormValues): string[] {
  if (isSinCuestionarioNps(values)) {
    return validateNpsNoContesta(values);
  }

  const errors: string[] = [];

  if (!values.sede) errors.push('Seleccione la sede.');
  if (!values.cliente.trim()) errors.push('Indique el cliente.');
  if (!values.personaEncuestada.trim()) errors.push('Indique la persona encuestada.');
  if (!values.ott.trim()) errors.push('Indique la OTT.');
  if (!values.servicio) errors.push('Seleccione el tipo de servicio.');
  if (values.encargadoArea !== NPS_ENCARGADO_AREA) {
    errors.push('Seleccione el encargado de área para registrar la encuesta.');
  }
  if (values.resultadoContacto !== 'encuestado') {
    errors.push('Confirme la observación de cierre: Encuestado.');
  }
  if (!values.servicioEnInstalaciones) {
    errors.push('Indique si el servicio se realizó en instalaciones.');
  }

  if (values.servicioEnInstalaciones === 'Sí') {
    if (!values.califComportamientosEpp) errors.push('Califique comportamientos EPP.');
    if (!values.usoEppAcorde) errors.push('Califique el uso de EPP.');
  }

  if (values.servicioEnInstalaciones === 'No') {
    if (!values.tiempoRespuestaCotizacion) errors.push('Indique el tiempo de respuesta de cotización.');
    if (!values.solicitudResuelta) errors.push('Indique si la solicitud fue resuelta.');
    if (values.solicitudResuelta === 'Sí' && !values.tiempoSolucionOportuno) {
      errors.push('Indique si el tiempo de solución fue oportuno.');
    }
    if (values.solicitudResuelta === 'No') {
      if (!values.porqueNoResuelto) errors.push('Indique por qué no fue resuelta.');
      if (
        values.porqueNoResuelto.startsWith('d)') &&
        !values.otraAbierta.trim()
      ) {
        errors.push('Escriba el motivo en «Otra».');
      }
    }
  }

  if (!values.califAtencionTecnico) errors.push('Califique la atención del técnico.');
  const atencionNum = Number(values.califAtencionTecnico);
  if (values.califAtencionTecnico && atencionNum < 4) {
    if (values.atencionFactores.length === 0 && !values.porqueAtencionMenor4.trim()) {
      errors.push('Si la atención es menor a 4, seleccione factores o explique por qué.');
    }
  }
  if (!values.porqueAtencionTecnico.trim()) {
    errors.push('Escriba por qué califica la atención del técnico (texto del cliente).');
  }

  if (!values.valorServicio) errors.push('Indique el valor percibido del servicio.');
  if (values.valorServicio === 'Alto' && !values.porqueValorAlto.trim()) {
    errors.push('Explique por qué considera el valor alto.');
  }

  if (values.nps == null || values.nps < 0 || values.nps > 10) {
    errors.push('Seleccione la puntuación NPS (0 a 10).');
  }
  const nps = values.nps ?? -1;
  if (!values.porqueNps.trim()) {
    errors.push('El motivo de la puntuación NPS es obligatorio.');
  } else if (nps < 7 && values.porqueNps.trim().length < 8) {
    errors.push('Para NPS menor a 7, amplíe el motivo de la puntuación.');
  }

  return errors;
}

export async function allocateNextFormsId(admin: SupabaseClient): Promise<string> {
  const { data, error } = await admin
    .from('encuestas_realizadas')
    .select('forms_id')
    .order('created_at', { ascending: false })
    .limit(800);

  if (error) {
    console.warn('[nps] forms_id scan failed', error.message);
    return `APP-${Date.now()}`;
  }

  let maxNumeric = 0;
  for (const row of data ?? []) {
    const id = String(row.forms_id ?? '').trim();
    if (/^\d+$/.test(id)) {
      maxNumeric = Math.max(maxNumeric, Number(id));
    }
  }

  if (maxNumeric > 0) return String(maxNumeric + 1);
  return `APP-${Date.now()}`;
}

function joinFactores(factores: string[], texto: string): string | null {
  const parts = [...factores];
  const extra = texto.trim();
  if (extra) parts.push(extra);
  if (parts.length === 0) return null;
  return parts.join('; ');
}

export function mapNpsFormToDbPayload(params: {
  values: NpsSurveyFormValues;
  formsId: string;
  surveyorEmail: string;
  surveyorName?: string | null;
  oportunidadId?: string | null;
}): Record<string, unknown> {
  const { values, formsId, surveyorEmail, surveyorName, oportunidadId } = params;
  const sinCuestionario = isSinCuestionarioNps(values);
  const nps = sinCuestionario ? null : values.nps ?? null;
  const tipoCliente = nps == null ? null : npsToTipoCliente(nps);
  const now = new Date().toISOString();
  const encuestadoNombre = surveyorName?.trim() || surveyorEmail;
  const observacionCierre =
    values.observacionCierre.trim() ||
    observacionDefaultPorResultado(values.resultadoContacto);
  const obsParts = [
    observacionCierre,
    values.servicio ? `Servicio: ${values.servicio}` : null,
  ].filter(Boolean);
  const respuestaSinCuestionario =
    values.resultadoContacto === 'no_quiere_responder'
      ? 'No quiere responder'
      : 'No contesta (no atiende teléfono)';

  return {
    forms_id: formsId,
    observaciones: obsParts.join(' · '),
    cliente: values.cliente.trim(),
    creado: now,
    encuestado: sinCuestionario ? 'No' : 'Sí',
    correo_diligencia: values.sede || surveyorEmail,
    persona_encuestada: values.personaEncuestada.trim() || null,
    descripcion: values.ott.trim(),
    correo_responsable: NPS_ENCARGADO_EMAIL,
    correo: surveyorEmail,
    servicio_en_instalaciones: sinCuestionario ? null : values.servicioEnInstalaciones,
    calif_comportamientos_epp:
      !sinCuestionario && values.servicioEnInstalaciones === 'Sí'
        ? values.califComportamientosEpp || null
        : null,
    uso_epp_acorde:
      !sinCuestionario && values.servicioEnInstalaciones === 'Sí'
        ? values.usoEppAcorde || null
        : null,
    tipo_comunicacion: values.servicio || null,
    encargado_area: sinCuestionario ? NPS_ENCARGADO_AREA : values.encargadoArea,
    tiempo_solucion_oportuno:
      !sinCuestionario &&
      values.servicioEnInstalaciones === 'No' &&
      values.solicitudResuelta === 'Sí'
        ? values.tiempoSolucionOportuno || null
        : null,
    solicitud_resuelta:
      !sinCuestionario && values.servicioEnInstalaciones === 'No'
        ? values.solicitudResuelta || null
        : null,
    porque_no_resuelto:
      !sinCuestionario &&
      values.servicioEnInstalaciones === 'No' &&
      values.solicitudResuelta === 'No'
        ? (values.porqueNoResuelto ?? '').startsWith('d)')
          ? values.otraAbierta.trim() || values.porqueNoResuelto
          : values.porqueNoResuelto
        : null,
    otra_abierta:
      !sinCuestionario && (values.porqueNoResuelto ?? '').startsWith('d)')
        ? values.otraAbierta.trim() || null
        : null,
    calif_atencion_tecnico: sinCuestionario ? null : values.califAtencionTecnico || null,
    porque_atencion_menor_4:
      !sinCuestionario && Number(values.califAtencionTecnico) < 4
        ? joinFactores(values.atencionFactores, values.porqueAtencionMenor4)
        : null,
    porque_atencion_tecnico: sinCuestionario
      ? null
      : values.porqueAtencionTecnico.trim() || null,
    valor_servicio: sinCuestionario ? null : values.valorServicio || null,
    porque_valor_alto:
      !sinCuestionario && values.valorServicio === 'Alto'
        ? values.porqueValorAlto.trim() || null
        : null,
    tipo_cliente: sinCuestionario ? respuestaSinCuestionario : tipoCliente,
    nps,
    porque_nps: sinCuestionario ? null : values.porqueNps.trim() || null,
    respuesta: sinCuestionario ? respuestaSinCuestionario : tipoCliente,
    modificado: now,
    tiempo_respuesta_cotizacion:
      !sinCuestionario && values.servicioEnInstalaciones === 'No'
        ? values.tiempoRespuestaCotizacion || null
        : null,
    sede: values.sede,
    creado_por: encuestadoNombre,
    oportunidad_id: oportunidadId ?? null,
    clave: `forms:${formsId}`,
    activo: true,
    created_by: surveyorEmail,
    updated_by: surveyorEmail,
    updated_at: now,
  };
}

export function buildNpsEmailSubject(input: {
  formsId: string;
  servicio: string;
  cliente: string;
  nps: number;
  tipoCliente: NpsTipoCliente;
}): string {
  return `Respuesta a ENCUESTA NPS con ID: ${input.formsId} con Tipo: ${input.servicio} Cliente: ${input.cliente} con NPS: ${input.nps} Tipo: ${input.tipoCliente}`;
}

function row(label: string, value: string | number | null | undefined): string {
  const v = value == null || String(value).trim() === '' ? '—' : String(value);
  return `<tr><td style="padding:6px 12px;border:1px solid #e5e7eb;font-weight:600;width:38%;background:#fafafa;">${label}</td><td style="padding:6px 12px;border:1px solid #e5e7eb;">${v}</td></tr>`;
}

function dash(value: string | number | null | undefined): string {
  const v = value == null ? '' : String(value).trim();
  return v || '';
}

function atencionLabel(score: string): string {
  const map: Record<string, string> = {
    '1': '1 Mala',
    '2': '2 Regular',
    '3': '3 Aceptable',
    '4': '4 Buena',
    '5': '5 Sobresaliente',
  };
  return map[score] ?? score;
}

export function buildNpsEmailHtml(params: {
  values: NpsSurveyFormValues;
  formsId: string;
  tipoCliente: NpsTipoCliente;
  surveyorEmail: string;
}): string {
  const { values, formsId, tipoCliente, surveyorEmail } = params;
  const nps = values.nps ?? '—';
  const creado = new Date().toISOString();
  const porqueMenor4 = [
    values.atencionFactores.join(', '),
    values.porqueAtencionMenor4.trim(),
  ]
    .filter(Boolean)
    .join(' — ');

  return `<!DOCTYPE html>
<html lang="es">
<body style="margin:0;font-family:Segoe UI,Arial,sans-serif;background:#f3f4f6;color:#111827;line-height:1.45;">
  <div style="max-width:680px;margin:24px auto;background:#ffffff;border-radius:8px;overflow:hidden;box-shadow:0 1px 3px rgba(0,0,0,.08);">
    <div style="background:#cf1b22;color:#fff;padding:20px 24px;">
      <h1 style="margin:0;font-size:24px;">¡NPS!</h1>
      <p style="margin:6px 0 0;font-size:14px;">SE GENERA NPS</p>
    </div>
    <div style="padding:24px;font-size:14px;">
      <p style="margin:0 0 4px;"><strong>ID:</strong> ${formsId}</p>
      <p style="margin:0 0 4px;"><strong>DIRECTOR RESPONSABLE:</strong> ${NPS_ENCARGADO_EMAIL}</p>
      <p style="margin:0 0 4px;"><strong>CLIENTE:</strong> ${dash(values.cliente)}</p>
      <p style="margin:0 0 4px;"><strong>OTT:</strong> ${dash(values.ott)}</p>
      <p style="margin:0 0 4px;"><strong>SEDE:</strong> ${dash(values.sede)}</p>
      <p style="margin:0 0 16px;"><strong>TIPO:</strong> ${tipoCliente}</p>

      <h2 style="margin:20px 0 8px;font-size:15px;color:#7c3aed;">Detalles NPS</h2>
      <table style="width:100%;border-collapse:collapse;font-size:13px;">
        ${row('ID', formsId)}
        ${row('TIPO', values.servicio)}
        ${row('DIRECTAMENTE IMPLICADO', '')}
        ${row('CORREO DILIGENCIA', values.sede || surveyorEmail)}
        ${row('CLIENTE', values.cliente)}
        ${row('OTT', values.ott)}
        ${row('SEDE', values.sede)}
        ${row('Encuestador', surveyorEmail)}
      </table>

      <h2 style="margin:20px 0 8px;font-size:15px;color:#7c3aed;">Tiempo de Respuesta</h2>
      <table style="width:100%;border-collapse:collapse;font-size:13px;">
        ${row('Indique el tiempo de respuesta de su solicitud de cotización', values.tiempoRespuestaCotizacion)}
        ${row('¿El tiempo para la solución de su solicitud fue oportuno?', values.tiempoSolucionOportuno)}
        ${row('¿Por qué El tiempo para la solución de su solicitud fue no oportuno?', '')}
      </table>

      <h2 style="margin:20px 0 8px;font-size:15px;color:#7c3aed;">Solucionado</h2>
      <table style="width:100%;border-collapse:collapse;font-size:13px;">
        ${row('¿Su solicitud fue resuelta?', values.solicitudResuelta)}
        ${row('¿Por qué considera que no fue resuelta?', values.porqueNoResuelto)}
        ${row('Otra (Pregunta de campo abierto) según pregunta: ¿Por qué considera que no fue resuelto?', values.otraAbierta)}
      </table>

      <h2 style="margin:20px 0 8px;font-size:15px;color:#7c3aed;">Atención Técnica</h2>
      <table style="width:100%;border-collapse:collapse;font-size:13px;">
        ${row('¿Se realizó el servicio en sus instalaciones?', values.servicioEnInstalaciones)}
        ${row('Por favor califique si los comportamientos y cumplimiento de procedimientos del personal fueron estándares y enfocados en la prevención de riesgos', values.califComportamientosEpp)}
        ${row('¿El uso de los elementos de protección personal fue acorde a los riesgos y usados de forma permanente?', values.usoEppAcorde)}
        ${row('¿Como califica la atención prestada por el personal técnico? De 1 a 5 donde 1 es Regular y 5 excelente', atencionLabel(values.califAtencionTecnico))}
        ${row('Si es menor de 4 explique porque', porqueMenor4)}
        ${row('¿Por qué califica la atención prestada por el personal técnico? Digitar', values.porqueAtencionTecnico)}
      </table>

      <h2 style="margin:20px 0 8px;font-size:15px;color:#7c3aed;">Valor del Servicio</h2>
      <table style="width:100%;border-collapse:collapse;font-size:13px;">
        ${row('Considera que el valor del servicio fue', values.valorServicio)}
        ${row('¿Por qué Considera que el valor del servicio fue Alto?', values.porqueValorAlto)}
      </table>

      <h2 style="margin:20px 0 8px;font-size:15px;color:#7c3aed;">NPS</h2>
      <table style="width:100%;border-collapse:collapse;font-size:13px;">
        ${row('NPS', nps)}
        ${row('TIPO', tipoCliente)}
        ${row('¿Qué te hace elegir esta puntuación?', values.porqueNps)}
        ${row('CREADO', creado)}
      </table>
    </div>
    <div style="padding:16px 24px;background:#f9fafb;border-top:1px solid #e5e7eb;font-size:11px;color:#6b7280;text-align:center;">
      (+57) 317 670 7071 | info@partequipos.com | Visita nuestra página<br/>
      © COPYRIGHT | 2024 PARTEQUIPOS
    </div>
  </div>
</body>
</html>`;
}

export function buildNpsEmailPlain(params: {
  values: NpsSurveyFormValues;
  formsId: string;
  tipoCliente: NpsTipoCliente;
  surveyorEmail?: string;
}): string {
  const { values, formsId, tipoCliente, surveyorEmail } = params;
  return [
    '¡NPS!',
    'SE GENERA NPS',
    `ID: ${formsId}`,
    `DIRECTOR RESPONSABLE: ${NPS_ENCARGADO_EMAIL}`,
    `CLIENTE: ${values.cliente}`,
    `OTT: ${values.ott}`,
    `SEDE: ${values.sede}`,
    `TIPO: ${tipoCliente}`,
    '',
    'Detalles NPS',
    `ID:${formsId}`,
    `TIPO: ${values.servicio}`,
    `CORREO DILIGENCIA: ${values.sede || surveyorEmail || ''}`,
    `CLIENTE: ${values.cliente}`,
    `OTT: ${values.ott}`,
    `SEDE: ${values.sede}`,
    '',
    'Atención Técnica',
    `¿Se realizó el servicio en sus instalaciones?: ${values.servicioEnInstalaciones}`,
    `Calif. comportamientos EPP: ${values.califComportamientosEpp}`,
    `Uso EPP: ${values.usoEppAcorde}`,
    `Atención técnico: ${atencionLabel(values.califAtencionTecnico)}`,
    '',
    'Valor del Servicio',
    `Considera que el valor del servicio fue: ${values.valorServicio}`,
    `¿Por qué valor alto?: ${values.porqueValorAlto}`,
    '',
    'NPS',
    `NPS:${values.nps}`,
    `TIPO: ${tipoCliente}`,
    `¿Qué te hace elegir esta puntuación?: ${values.porqueNps}`,
    `CREADO: ${new Date().toISOString()}`,
    '',
    '(+57) 317 670 7071 | info@partequipos.com | Visita nuestra página',
    '© COPYRIGHT | 2024 PARTEQUIPOS',
  ].join('\n');
}