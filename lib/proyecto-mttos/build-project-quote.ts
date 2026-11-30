import type {
  TemparioMantenimiento,
  ProjectMttosQuoteInput,
  ProjectMttosQuoteResult,
  PreventiveConsumableLine,
  MaintenanceFrequencyHours,
  PrimerasHoras,
} from '@/types/database';
import { esPaquetePrimeras } from '@/lib/maintenance-frequency';
import { calcularCostoDesplazamiento, calcularIva, DEFAULT_TARIFA } from '@/lib/travel-cost';
import {
  isActivityRow,
  isConsumableOnlyRow,
  isFluidoRow,
  isPartOnlyRow,
  resolveModelo2,
} from '@/lib/calculadora/tempario-classify';
import {
  matchesMarcaModelo,
  resolveCodigoSamm,
  TARIFA_MANO_OBRA_COP,
} from '@/lib/calculadora/build-quote';
import {
  countIntervalFrequenciesInRange,
  listMilestonesInRange,
  primerasInRange,
  toFrequencyList,
} from '@/lib/proyecto-mttos/project-frequency';

function rowEsPrimeras(t: TemparioMantenimiento): boolean {
  return esPaquetePrimeras(t.frecuencia_grupo, Number(t.frecuencia_horas));
}

function sortByTipoThenItem(a: TemparioMantenimiento, b: TemparioMantenimiento): number {
  const tipoCmp = String(a.tipo_item).localeCompare(String(b.tipo_item), 'es');
  if (tipoCmp !== 0) return tipoCmp;
  return a.item.localeCompare(b.item, 'es');
}

function textOrDash(value: string | null | undefined): string {
  const v = (value ?? '').trim();
  return v || '—';
}

function resolveQuantity(cantidad: number): number {
  const qty = Number(cantidad);
  if (!Number.isFinite(qty) || qty <= 0) return 1;
  return qty;
}

function resolveMachineQty(cantidad: number): number {
  const qty = Math.floor(Number(cantidad));
  if (!Number.isFinite(qty) || qty < 1) return 1;
  return Math.min(qty, 999);
}

function buildOccMap(
  ocurrencias: Array<{ frecuencia: number; ocurrencias: number }>
): Map<number, number> {
  const map = new Map<number, number>();
  for (const row of ocurrencias) {
    map.set(Number(row.frecuencia), row.ocurrencias);
  }
  return map;
}

function mapInsumoLine(
  t: TemparioMantenimiento,
  factor: number
): PreventiveConsumableLine {
  const baseQty = resolveQuantity(t.cantidad);
  return {
    item: t.item,
    quantity: baseQty * factor,
    unit: t.unidad_medida,
    unitPrice: 0,
    total: 0,
    tipoItem: resolveModelo2(String(t.tipo_item)),
    tipoCatalogo: t.tipo_catalogo ?? null,
    frecuenciaHoras: Number(t.frecuencia_horas) as MaintenanceFrequencyHours,
    marca: t.marca,
    modelo: t.modelo,
    referenciaGenuina: textOrDash(t.referencia_genuina),
    refSapDispel: textOrDash(t.ref_sap_dispel),
    refSapOriginal: textOrDash(t.ref_sap_original),
    referenciaStal: textOrDash(t.referencia_stal),
    referenciaDonaldson: textOrDash(t.referencia_donaldson),
    referenciaFleetguard: textOrDash(t.referencia_fleetguard),
    aceiteHomologado: textOrDash(t.aceite_homologado),
  };
}

/**
 * Cotización Proyector Mttos — rango de horas + N máquinas iguales.
 *
 * - Fórmula intervalo: suma ocurrencias en cada hito (inicio, fin].
 * - Primeras: paquetes cuyo hito cae en el rango (1 vez c/u).
 * - Cantidad de máquinas multiplica mano de obra e insumos.
 * - Desplazamiento: una vez (mismo sitio / trayecto).
 */
export function buildProjectMttosQuote(
  input: ProjectMttosQuoteInput,
  temparios: TemparioMantenimiento[]
): ProjectMttosQuoteResult {
  const machineQty = resolveMachineQty(input.cantidadMaquinas);
  const horaInicio = Math.max(0, Number(input.horaInicio) || 0);
  const horaFinal = Math.max(horaInicio, Number(input.horaFinal) || 0);

  const frecuenciaOcurrencias = countIntervalFrequenciesInRange(horaInicio, horaFinal);
  const occMap = buildOccMap(frecuenciaOcurrencias);
  const primerasCandidatas = primerasInRange(horaInicio, horaFinal);
  const visitasEstimadas = listMilestonesInRange(horaInicio, horaFinal).length;

  const forEquip = temparios.filter(
    (t) => t.activo !== false && matchesMarcaModelo(t, input.marca, input.modelo)
  );

  const primerasEnTempario = new Set<number>();
  for (const t of forEquip) {
    const h = Number(t.frecuencia_horas);
    if (rowEsPrimeras(t) && primerasCandidatas.includes(h as PrimerasHoras)) {
      primerasEnTempario.add(h);
    }
  }
  const primerasIncluidas = primerasCandidatas.filter((h) => primerasEnTempario.has(h));

  const intervaloRows = forEquip.filter((t) => {
    if (rowEsPrimeras(t)) return false;
    const freq = Number(t.frecuencia_horas);
    return (occMap.get(freq) ?? 0) > 0;
  });

  const primerasRows = forEquip.filter((t) => {
    if (!rowEsPrimeras(t)) return false;
    return primerasIncluidas.includes(Number(t.frecuencia_horas) as PrimerasHoras);
  });

  const selected = [...intervaloRows, ...primerasRows];

  const activityRows = selected.filter((t) => isActivityRow(t));
  const activities = activityRows.map((t, i) => {
    const freq = Number(t.frecuencia_horas);
    const occ = rowEsPrimeras(t) ? 1 : (occMap.get(freq) ?? 1);
    const factor = occ * machineQty;
    const hours = (Number.isFinite(Number(t.tiempo_horas)) ? Number(t.tiempo_horas) : 0) * factor;
    return {
      id: t.id || `act-${i}`,
      activity: t.item,
      description: t.procedimiento ?? t.avisos_claves ?? '',
      laborHours: hours,
      parts: 0,
      consumables: 0,
      subtotal: Math.round(hours * TARIFA_MANO_OBRA_COP),
      frecuenciaHoras: freq as MaintenanceFrequencyHours,
      marca: t.marca,
      modelo: t.modelo,
      codigoSamm: resolveCodigoSamm(t),
      observaciones: (t.avisos_claves ?? '').trim(),
    };
  });

  const laborHoursTotal = activities.reduce((sum, a) => sum + a.laborHours, 0);
  const laborTotal = Math.round(laborHoursTotal * TARIFA_MANO_OBRA_COP);

  const scaleRow = (t: TemparioMantenimiento): number => {
    const freq = Number(t.frecuencia_horas);
    const occ = rowEsPrimeras(t) ? 1 : (occMap.get(freq) ?? 1);
    return occ * machineQty;
  };

  const fluids = selected
    .filter(isFluidoRow)
    .slice()
    .sort(sortByTipoThenItem)
    .map((t) => mapInsumoLine(t, scaleRow(t)));

  const consumables = selected
    .filter(isConsumableOnlyRow)
    .slice()
    .sort(sortByTipoThenItem)
    .map((t) => mapInsumoLine(t, scaleRow(t)));

  const parts = selected
    .filter(isPartOnlyRow)
    .slice()
    .sort(sortByTipoThenItem)
    .map((t) => {
      const factor = scaleRow(t);
      return {
        sapCode: resolveCodigoSamm(t),
        description: t.item,
        quantity: resolveQuantity(t.cantidad) * factor,
        unitPrice: 0,
        total: 0,
        unit: t.unidad_medida,
        frecuenciaHoras: Number(t.frecuencia_horas) as MaintenanceFrequencyHours,
        referenciaGenuina: textOrDash(t.referencia_genuina),
        refSapDispel: textOrDash(t.ref_sap_dispel),
        refSapOriginal: textOrDash(t.ref_sap_original),
        referenciaStal: textOrDash(t.referencia_stal),
        referenciaDonaldson: textOrDash(t.referencia_donaldson),
        referenciaFleetguard: textOrDash(t.referencia_fleetguard),
      };
    });

  const travelCost = calcularCostoDesplazamiento(input.kmTrayecto, input.horasTrayecto);
  const subtotal = laborTotal + travelCost;
  const vat = calcularIva(subtotal, DEFAULT_TARIFA.iva_porcentaje);

  const tiposEnEquipo = Array.from(
    new Set(forEquip.map((t) => String(t.tipo_item ?? '').trim()).filter(Boolean))
  ).sort((a, b) => a.localeCompare(b, 'es'));

  const frecuenciasAplicadas = [
    ...toFrequencyList(frecuenciaOcurrencias),
    ...primerasIncluidas,
  ] as MaintenanceFrequencyHours[];

  return {
    brand: input.marca,
    model: input.modelo,
    serialNumber: `PROY-${machineQty}X`,
    year: new Date().getFullYear(),
    hours: horaFinal,
    kilometers: input.kmTrayecto,
    status: 'maintenance',
    frecuenciasAplicadas,
    paquetePrimeras: null,
    laborHoursTotal,
    laborRate: TARIFA_MANO_OBRA_COP,
    activities,
    fluids,
    consumables,
    parts,
    matchMeta: {
      tempariosEquipo: forEquip.length,
      tempariosFrecuencia: selected.length,
      tiposEnEquipo,
    },
    costs: {
      labor: laborTotal,
      fluids: 0,
      consumables: 0,
      parts: 0,
      travel: travelCost,
      subtotal,
      vat,
      total: subtotal + vat,
    },
    horaInicio,
    horaFinal,
    cantidadMaquinas: machineQty,
    frecuenciaOcurrencias,
    primerasIncluidas,
    visitasEstimadas,
  };
}
