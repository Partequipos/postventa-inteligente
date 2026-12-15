/** Frecuencias de mantenimiento preventivo (horas). Las “Primeras” no se mezclan con la fórmula. */
export type MaintenanceFrequencyHours = 50 | 100 | 250 | 500 | 1000 | 2000 | 2500 | 4000 | 5000;

/** Primeras horas: paquete único, independiente de 250/1000/2000/4000/5000. */
export type PrimerasHoras = 50 | 100 | 250 | 500 | 2500;

/** Valores válidos de tipo_item (= Excel Modelo2) */
export type TemparioTipoItem =
  | 'Repuesto'
  | 'Consumible'
  | 'Fluido'
  | 'Actividad'
  | 'Servicio'
  | 'Observacion';

/** Alias: valor Excel Modelo2 */
export type Modelo2Clasificacion = TemparioTipoItem;

export interface TemparioMantenimiento {
  id: string;
  legacy_id?: number | null;
  marca: string;
  linea?: string | null;
  modelo: string;
  /** Valor Excel columna Modelo2 */
  tipo_item: TemparioTipoItem;
  item: string;
  unidad_medida: string;
  cantidad: number;
  frecuencia_horas: MaintenanceFrequencyHours;
  /** 'primeras' = Primeras N horas. 'intervalo' = fórmula 250/1000/2000/4000/5000. */
  frecuencia_grupo?: 'intervalo' | 'primeras' | null;
  aceite_homologado?: string | null;
  referencia_genuina?: string | null;
  ref_sap_dispel?: string | null;
  ref_sap_original?: string | null;
  referencia_stal?: string | null;
  referencia_fleetguard?: string | null;
  referencia_donaldson?: string | null;
  tiempo_horas: number;
  procedimiento?: string | null;
  avisos_claves?: string | null;
  /** Subtipo Excel columna TipoItem (ej. Filtro) */
  tipo_catalogo?: string | null;
  precio_unitario: number;
  tarifa_mano_obra_h: number;
  activo: boolean;
  created_at?: string | null;
  updated_at?: string | null;
  created_by?: string | null;
  updated_by?: string | null;
  /** UUID de importaciones.id de la carga masiva. */
  import_batch_id?: string | null;
}

export type TemparioWritable = Omit<
  TemparioMantenimiento,
  'id' | 'created_at' | 'updated_at'
>;

export type TemparioUpdatePatch = Partial<TemparioWritable>;

export interface TarifaDesplazamiento {
  costo_por_km: number;
  costo_por_hora_viaje: number;
  factor_ida_vuelta: number;
  iva_porcentaje: number;
}

export interface PreventiveQuoteInput {
  marca: string;
  modelo: string;
  horometro: number;
  kmTrayecto: number;
  horasTrayecto: number;
  /** Si viene informado, la cotización usa solo ese paquete y no la fórmula del horómetro. */
  frecuenciaPrimeras?: PrimerasHoras | null;
}

export interface PreventiveActivityLine {
  id: string;
  activity: string;
  description: string;
  laborHours: number;
  parts: number;
  consumables: number;
  subtotal: number;
  frecuenciaHoras?: MaintenanceFrequencyHours;
  marca?: string;
  modelo?: string;
  /** Código SAMM / referencia de catálogo */
  codigoSamm?: string;
  /** Excel Observaciones → avisos_claves */
  observaciones?: string;
}

export interface PreventiveConsumableLine {
  item: string;
  quantity: number;
  unit: string;
  /** Sin SAP: siempre 0 hasta integración de precios */
  unitPrice: number;
  total: number;
  tipoItem?: TemparioTipoItem | string;
  tipoCatalogo?: string | null;
  referencia?: string | null;
  frecuenciaHoras?: MaintenanceFrequencyHours;
  marca?: string;
  modelo?: string;
  referenciaGenuina?: string;
  refSapDispel?: string;
  refSapOriginal?: string;
  referenciaStal?: string;
  referenciaDonaldson?: string;
  referenciaFleetguard?: string;
  /** Aceite homologado (relevante en Fluidos) */
  aceiteHomologado?: string;
}

/** Línea de Fluido (Modelo2 = Fluido) — mismo shape que consumible */
export type PreventiveFluidLine = PreventiveConsumableLine;

export interface PreventivePartLine {
  sapCode: string;
  description: string;
  quantity: number;
  /** Sin SAP: siempre 0 hasta integración de precios */
  unitPrice: number;
  total: number;
  unit?: string;
  frecuenciaHoras?: MaintenanceFrequencyHours;
  referenciaGenuina?: string;
  refSapDispel?: string;
  refSapOriginal?: string;
  referenciaStal?: string;
  referenciaDonaldson?: string;
  referenciaFleetguard?: string;
}

export interface PreventiveQuoteResult {
  brand: string;
  model: string;
  serialNumber: string;
  year: number;
  hours: number;
  kilometers: number;
  status: 'active' | 'maintenance';
  frecuenciasAplicadas: MaintenanceFrequencyHours[];
  /** Paquete “Primeras N horas” elegido en el horómetro. No se mezcla con la fórmula. */
  paquetePrimeras?: PrimerasHoras | null;
  /** Sum(Tiempo horas) de actividades — fórmula Power Apps */
  laborHoursTotal: number;
  /** Tarifa COP/h usada (110000) */
  laborRate: number;
  activities: PreventiveActivityLine[];
  /** Modelo2 = Fluido */
  fluids: PreventiveFluidLine[];
  /** Modelo2 = Consumible */
  consumables: PreventiveConsumableLine[];
  /** Modelo2 = Repuesto */
  parts: PreventivePartLine[];
  /** Diagnóstico de cruce tempario ↔ filtros (UI vacía) */
  matchMeta?: {
    tempariosEquipo: number;
    tempariosFrecuencia: number;
    tiposEnEquipo: string[];
  };
  costs: {
    labor: number;
    fluids: number;
    consumables: number;
    parts: number;
    travel: number;
    subtotal: number;
    vat: number;
    total: number;
  };
}

/** Entrada Proyector Mttos: rango de horas + cantidad de máquinas iguales. */
export interface ProjectMttosQuoteInput {
  marca: string;
  modelo: string;
  horaInicio: number;
  horaFinal: number;
  /** Cantidad de máquinas del mismo modelo (multiplica MO e insumos). */
  cantidadMaquinas: number;
  kmTrayecto: number;
  horasTrayecto: number;
}

export interface ProjectMttosFreqOcurrencia {
  frecuencia: MaintenanceFrequencyHours;
  ocurrencias: number;
}

/** Resultado Proyector Mttos — mismo detalle que calculadora + metadatos de rango. */
export interface ProjectMttosQuoteResult extends PreventiveQuoteResult {
  horaInicio: number;
  horaFinal: number;
  cantidadMaquinas: number;
  /** Conteos de la fórmula intervalo en el rango. */
  frecuenciaOcurrencias: ProjectMttosFreqOcurrencia[];
  /** Paquetes “Primeras” incluidos por caer en el rango. */
  primerasIncluidas: PrimerasHoras[];
  /** Cantidad de hitos de mtto (visitas de fórmula) en el rango. */
  visitasEstimadas: number;
}

export interface TelemetriaEquipo {
  id: string;
  titulo?: string | null;
  nit?: string | null;
  telefono?: string | null;
  serie: string;
  modelo: string;
  horometro: number;
  promedio_h?: number | null;
  ciudad?: string | null;
  latitud?: number | null;
  longitud?: number | null;
  /** Fecha de descarga desde el aplicativo de telemetría. */
  ultima_fecha_comunicacion?: string | null;
  fecha_primer_mtto?: string | null;
  fecha_segundo_mtto?: string | null;
  fecha_tercer_mtto?: string | null;
  sede?: string | null;
  asesor_email?: string | null;
  marca: string;
  tipo_mtto?: number | null;
  estado?: string | null;
  tipo_maquina?: string | null;
  /** Periodo de la proyección (Power Apps MesCreado). */
  mes_creado?: string | null;
  anio?: number | null;
  /** Columna Excel Creado. */
  created_at?: string | null;
}

export interface CppCatalogItem {
  id: string;
  legacy_no?: number | null;
  ref_sap: string;
  marca: string;
  nombre: string;
  cantidad: number;
  frecuencia?: string | null;
  medida?: string | null;
  comentario?: string | null;
  modelo: string;
  componente: string;
  subtipo_componente: string;
  imagen_url?: string | null;
  recomendacion?: string | null;
  adjuntos?: Array<{ title: string; url: string }>;
  equivalencia1?: string | null;
  equivalencia2?: string | null;
  equivalencia3?: string | null;
  referencia_catalogo_original?: string | null;
  precio_lista: number;
  stock_disponible: number;
  bodega?: string | null;
  precio_sap?: number | null;
  stock_sap?: number | null;
  bodega_sap?: string | null;
}

export interface CppFilters {
  marca?: string;
  modelo?: string;
  componente?: string;
  subtipo?: string;
  frecuencia?: string;
  search?: string;
}

export interface ImportacionRecord {
  id: string;
  modulo: 'calculadora' | 'proyectados' | 'cpp' | 'lcc';
  nombre_archivo: string;
  registros_total: number;
  registros_ok: number;
  registros_error: number;
  duplicados: number;
  estado: 'procesando' | 'completado' | 'fallido' | 'parcial';
  created_at: string;
}

/** Catálogo LCC (ciclo de vida de componentes). */
export interface LccComponente {
  id: string;
  clave: string;
  tipo_maquina: string;
  modelo: string;
  /** Modelos equivalentes (ej. ZX200-6 / ZX210LC-6 / ZX210K-6). */
  modelos_equivalentes?: string | null;
  componente: string;
  horometro_horas: number;
  n_parte?: string | null;
  descripcion?: string | null;
  cantidad?: number | null;
  grupo?: string | null;
  activo: boolean;
  import_batch_id?: string | null;
  created_at?: string | null;
  updated_at?: string | null;
}

export type LccAlertaEstado = 'vencido' | 'proximo';

/** Cruce telemetría activa × catálogo LCC. */
export interface LccAlertaComponente {
  serie: string;
  marca: string;
  modelo: string;
  /** Modelo canónico del catálogo LCC que generó la alerta. */
  modelo_catalogo: string;
  /** Equivalencias aplicadas (si las hay). */
  modelos_equivalentes?: string | null;
  tipo_maquina: string;
  titulo?: string | null;
  sede?: string | null;
  ciudad?: string | null;
  latitud?: number | null;
  longitud?: number | null;
  asesor_email?: string | null;
  horometro_maquina: number;
  componente: string;
  grupo: string;
  n_parte: string;
  descripcion: string;
  cantidad: number | null;
  intervalo_horas: number;
  proximo_en_horas: number;
  horas_restantes: number;
  estado: LccAlertaEstado;
}

export interface SapItemAvailability {
  refSap: string;
  price: number;
  stock: number;
  warehouse: string;
  currency: string;
  available: boolean;
}

export interface ProjectedMaintenanceKpis {
  totalMaquinas: number;
  totalClientes: number;
  oportunidadesMes: number;
  oportunidadesPorSede: Array<{ sede: string; total: number }>;
  oportunidadesPorMarca: Array<{ marca: string; total: number }>;
  oportunidadesPorCliente: Array<{ cliente: string; total: number }>;
  oportunidadesPorMes: Array<{ mes: string; total: number; enviadas: number; pendientes: number }>;
  insumosProyectadosTotal: number;
  insumosPorTipo: Array<{ tipo: string; total: number; cantidad: number }>;
}

export type EncuestaOportunidadEstado =
  | 'disponible'
  | 'en_proceso'
  | 'encuestada'
  | 'no_contesta'
  | 'descartada';

/** Cola mensual de servicios cerrados pendientes de encuesta. */
export interface EncuestaOportunidad {
  id: string;
  ott: string;
  cliente: string;
  tipo_servicio?: string | null;
  fecha_servicio?: string | null;
  equipo?: string | null;
  marca?: string | null;
  sede?: string | null;
  telefono_contacto?: string | null;
  email?: string | null;
  nit?: string | null;
  creado_origen?: string | null;
  periodo_carga?: string | null;
  estado: EncuestaOportunidadEstado;
  clave: string;
  import_batch_id?: string | null;
  encuesta_realizada_id?: string | null;
  activo: boolean;
  created_at?: string | null;
  updated_at?: string | null;
}

/** Respuesta de encuesta (Microsoft Forms / Excel). */
export interface EncuestaRealizada {
  id: string;
  forms_id: string;
  observaciones?: string | null;
  cliente?: string | null;
  creado?: string | null;
  encuestado?: string | null;
  correo_diligencia?: string | null;
  persona_encuestada?: string | null;
  /** En el export Forms suele traer la OTT. */
  descripcion?: string | null;
  correo_responsable?: string | null;
  correo?: string | null;
  servicio_en_instalaciones?: string | null;
  calif_comportamientos_epp?: string | null;
  uso_epp_acorde?: string | null;
  tipo_comunicacion?: string | null;
  encargado_area?: string | null;
  tiempo_solucion_oportuno?: string | null;
  solicitud_resuelta?: string | null;
  porque_tiempo_no_oportuno?: string | null;
  porque_solucion_no_oportuno?: string | null;
  porque_no_resuelto?: string | null;
  otra_abierta?: string | null;
  calif_atencion_tecnico?: string | null;
  porque_atencion_menor_4?: string | null;
  porque_atencion_tecnico?: string | null;
  valor_servicio?: string | null;
  porque_valor_alto?: string | null;
  tipo_cliente?: string | null;
  nps?: number | null;
  porque_nps?: string | null;
  respuesta?: string | null;
  respuesta_solicitud?: string | null;
  conclusion?: string | null;
  plan_accion?: string | null;
  modificado?: string | null;
  tiempo_respuesta_cotizacion?: string | null;
  sede?: string | null;
  creado_por?: string | null;
  oportunidad_id?: string | null;
  clave: string;
  import_batch_id?: string | null;
  activo: boolean;
  created_at?: string | null;
  updated_at?: string | null;
}

/** Horizonte de proyección del módulo Insumos (abastecimiento). */
export type InsumosPeriodPreset = 'mes' | 'bimestre' | 'semestre' | 'anio' | 'custom';

export type InsumosCategoriaFiltro = 'all' | 'fluidos' | 'repuestos' | 'consumibles';

export type InsumosCategoriaLinea = 'Fluido' | 'Consumible' | 'Repuesto';

export interface InsumosProjectionInput {
  periodPreset: InsumosPeriodPreset;
  /** Meses a proyectar cuando periodPreset = custom (1–36). */
  customMonths?: number;
  /** YYYY-MM; por defecto mes calendario actual. */
  startMonth?: string;
  marca?: string;
  modelo?: string;
  categoria?: InsumosCategoriaFiltro;
  referenciaGenuina?: string;
}

export interface InsumosMachineAplicacion {
  serie: string;
  cliente: string;
  sede: string;
  ciudad: string;
  horometroActual: number;
  horometroProyectadoInicio: number;
  horometroProyectadoFin: number;
  promedioHDia: number;
  fechaPrimerMtto: string | null;
  tipoMtto: number | null;
  marca: string;
  modelo: string;
}

export interface InsumosLineProjection {
  monthKey: string;
  monthLabel: string;
  categoria: InsumosCategoriaLinea;
  item: string;
  referenciaGenuina: string;
  unidad: string;
  cantidad: number;
  frecuenciaHoras: number;
  marca: string;
  modelo: string;
  aplicaciones: InsumosMachineAplicacion[];
}

export interface InsumosMonthSummary {
  monthKey: string;
  monthLabel: string;
  fluidosQty: number;
  consumiblesQty: number;
  repuestosQty: number;
  lineas: number;
  maquinas: number;
}

export interface InsumosProjectionResult {
  generatedAt: string;
  startMonth: string;
  monthsProjected: number;
  machinesConsidered: number;
  machinesWithTempario: number;
  lines: InsumosLineProjection[];
  byMonth: InsumosMonthSummary[];
  /** Máquinas de telemetría que disparan al menos un insumo en el horizonte. */
  machinesImpacted: InsumosMachineAplicacion[];
}
