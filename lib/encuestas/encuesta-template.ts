import * as XLSX from 'xlsx';
import {
  ENCUESTA_OPORTUNIDAD_COLUMNS,
  ENCUESTA_REALIZADA_COLUMNS,
} from '@/lib/encuestas/encuesta-import';

export const ENCUESTA_OPORTUNIDAD_TEMPLATE_FILENAME =
  'plantilla_encuesta_oportunidades.xlsx';
export const ENCUESTA_REALIZADA_TEMPLATE_FILENAME =
  'plantilla_encuestas_realizadas.xlsx';

const OPORTUNIDAD_SAMPLE = [
  {
    OTT: '18109',
    Cliente: 'CUADRO ESCOBAR CLEMENTE ANDRES',
    TipodeServicio: 'MANTENIMIENTO PREVENTIVO',
    FechadeServicio: '19/10/2024',
    Equipo: '[38510][CASE][575SV]',
    Marca: 'CASE',
    Sede: 'Barranquilla',
    Telefonodecontacto: '3182655412',
    Email: '',
    Nit: '',
    Creado: '9/05/2025 15:37',
  },
  {
    OTT: '18088',
    Cliente: 'TECNOGAS LTDA INGENIERIA Y SERVICIO',
    TipodeServicio: 'MANTENIMIENTO PREVENTIVO',
    FechadeServicio: '29/10/2024',
    Equipo: '[29075][CASE][SR175B]',
    Marca: 'CASE',
    Sede: 'Bogotá',
    Telefonodecontacto: '3124813385',
    Email: '',
    Nit: '',
    Creado: '9/05/2025 15:39',
  },
];

function emptyRealizadaRow(): Record<string, string | number> {
  const row: Record<string, string | number> = {};
  for (const col of ENCUESTA_REALIZADA_COLUMNS) {
    row[col] = '';
  }
  return row;
}

const REALIZADA_SAMPLE: Record<string, string | number>[] = [
  {
    ...emptyRealizadaRow(),
    Observaciones: 'NO CONTESTA',
    Cliente: 'OLC INGENIEROS S.A.S.',
    Creado: '25/11/2026 16:53',
    Encuestado: 'Sí',
    CorreoDiligencia: 'drave@partequipos.com',
    ID: '1197',
    Descripcion: '23230',
    'Correo Responsable': 'Barranquilla',
    Correo: 'Garantía (GARANTIA FABRICA MAQUINA)',
    'Tipo de Comunicación': 'Entre 1 a 8 horas',
    '¿El tiempo para la solución de su solicitud fue oportuno?': 'Si',
    '¿Su solicitud fue resulta?': 'Si',
    '¿Como califica la atención prestada por el personal técnico? De 1 a 5 donde 1 es muy mala y 5 excelente':
      '4 Buena',
    'Considera que el valor del servicio fue:': 'Justo',
    TipoCliente: 'Detractor',
    'NPS ¿Qué tan probable es que recomiende el servicio técnico de Partequipos con un compañero conocido, familiar o amigo?': 0,
    '¿Qué te hace elegir esta puntuación?': 'BUENA',
    Respuesta: 'En seguimiento',
    Modificado: '26/11/2026 10:36',
    'Indique el tiempo de respuesta de su solicitud de cotización': 'Entre 1 a 8 horas',
    Sede: 'Barranquilla',
    'Creado por': 'SOPORTE AL PRODUCTO PARTEQUIPOS',
  },
];

function setColumnWidths(
  sheet: XLSX.WorkSheet,
  headers: readonly string[],
  min = 12,
  max = 36
): void {
  sheet['!cols'] = headers.map((h) => ({
    wch: Math.min(max, Math.max(min, h.length + 2)),
  }));
}

/** Plantilla Excel de oportunidades (carga mensual). */
export async function downloadEncuestaOportunidadesTemplate(): Promise<void> {
  const sheet = XLSX.utils.json_to_sheet(OPORTUNIDAD_SAMPLE, {
    header: [...ENCUESTA_OPORTUNIDAD_COLUMNS],
  });
  setColumnWidths(sheet, ENCUESTA_OPORTUNIDAD_COLUMNS);
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, sheet, 'Oportunidades');
  XLSX.writeFile(book, ENCUESTA_OPORTUNIDAD_TEMPLATE_FILENAME);
}

/** Plantilla Excel de encuestas realizadas (export Forms). */
export async function downloadEncuestasRealizadasTemplate(): Promise<void> {
  const sheet = XLSX.utils.json_to_sheet(REALIZADA_SAMPLE, {
    header: [...ENCUESTA_REALIZADA_COLUMNS],
  });
  setColumnWidths(sheet, ENCUESTA_REALIZADA_COLUMNS, 10, 28);
  const book = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(book, sheet, 'Realizadas');
  XLSX.writeFile(book, ENCUESTA_REALIZADA_TEMPLATE_FILENAME);
}
