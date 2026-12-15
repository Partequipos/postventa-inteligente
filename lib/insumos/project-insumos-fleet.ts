import type {
  InsumosCategoriaFiltro,
  InsumosCategoriaLinea,
  InsumosLineProjection,
  InsumosMachineAplicacion,
  InsumosMonthSummary,
  InsumosPeriodPreset,
  InsumosProjectionInput,
  InsumosProjectionResult,
  MaintenanceFrequencyHours,
  PrimerasHoras,
  TelemetriaEquipo,
  TemparioMantenimiento,
} from '@/types/database';
import { esPaquetePrimeras } from '@/lib/maintenance-frequency';
import {
  isConsumableOnlyRow,
  isFluidoRow,
  isPartOnlyRow,
} from '@/lib/calculadora/tempario-classify';
import { matchesMarcaModelo } from '@/lib/calculadora/build-quote';
import {
  countIntervalFrequenciesInRange,
  primerasInRange,
} from '@/lib/proyecto-mttos/project-frequency';

/** h/día por defecto si telemetría no trae promedio_h (uso comercial conservador). */
export const INSUMOS_DEFAULT_PROMEDIO_H_DIA = 5;

const MONTH_LABELS_ES = [
  'Ene',
  'Feb',
  'Mar',
  'Abr',
  'May',
  'Jun',
  'Jul',
  'Ago',
  'Sep',
  'Oct',
  'Nov',
  'Dic',
] as const;

export function monthsForPreset(preset: InsumosPeriodPreset, customMonths?: number): number {
  switch (preset) {
    case 'mes':
      return 1;
    case 'bimestre':
      return 2;
    case 'semestre':
      return 6;
    case 'anio':
      return 12;
    case 'custom': {
      const n = Math.floor(Number(customMonths) || 1);
      return Math.min(36, Math.max(1, n));
    }
    default:
      return 1;
  }
}

export function parseStartMonth(raw?: string): { year: number; month: number } {
  const now = new Date();
  const fallback = { year: now.getFullYear(), month: now.getMonth() + 1 };
  if (!raw?.trim()) return fallback;
  const m = /^(\d{4})-(\d{2})$/.exec(raw.trim());
  if (!m) return fallback;
  const year = Number(m[1]);
  const month = Number(m[2]);
  if (!Number.isFinite(year) || month < 1 || month > 12) return fallback;
  return { year, month };
}

export function formatMonthKey(year: number, month: number): string {
  return `${year}-${String(month).padStart(2, '0')}`;
}

export function formatMonthLabel(year: number, month: number): string {
  return `${MONTH_LABELS_ES[month - 1]} ${year}`;
}

export function buildMonthWindow(
  start: { year: number; month: number },
  count: number
): Array<{ year: number; month: number; key: string; label: string; days: number }> {
  const out: Array<{ year: number; month: number; key: string; label: string; days: number }> = [];
  let y = start.year;
  let m = start.month;
  for (let i = 0; i < count; i += 1) {
    const days = new Date(y, m, 0).getDate();
    out.push({
      year: y,
      month: m,
      key: formatMonthKey(y, m),
      label: formatMonthLabel(y, m),
      days,
    });
    m += 1;
    if (m > 12) {
      m = 1;
      y += 1;
    }
  }
  return out;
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

function resolvePromedioH(equipo: TelemetriaEquipo): number {
  const raw = Number(equipo.promedio_h);
  if (Number.isFinite(raw) && raw > 0) return raw;
  return INSUMOS_DEFAULT_PROMEDIO_H_DIA;
}

function rowEsPrimeras(t: TemparioMantenimiento): boolean {
  return esPaquetePrimeras(t.frecuencia_grupo, Number(t.frecuencia_horas));
}

function lineCategoria(t: TemparioMantenimiento): InsumosCategoriaLinea | null {
  if (isFluidoRow(t)) return 'Fluido';
  if (isConsumableOnlyRow(t)) return 'Consumible';
  if (isPartOnlyRow(t)) return 'Repuesto';
  return null;
}

function matchesCategoriaFiltro(
  categoria: InsumosCategoriaLinea,
  filtro: InsumosCategoriaFiltro
): boolean {
  if (filtro === 'all') return true;
  if (filtro === 'fluidos') return categoria === 'Fluido';
  if (filtro === 'consumibles') return categoria === 'Consumible';
  if (filtro === 'repuestos') return categoria === 'Repuesto';
  return true;
}

function lineKey(parts: {
  monthKey: string;
  categoria: string;
  item: string;
  referenciaGenuina: string;
  unidad: string;
  frecuenciaHoras: number;
  marca: string;
  modelo: string;
}): string {
  return [
    parts.monthKey,
    parts.categoria,
    parts.referenciaGenuina,
    parts.item,
    parts.unidad,
    parts.frecuenciaHoras,
    parts.marca,
    parts.modelo,
  ]
    .map((v) => String(v).trim().toLowerCase())
    .join('|');
}

function toAplicacion(
  equipo: TelemetriaEquipo,
  hStart: number,
  hEnd: number,
  promedio: number
): InsumosMachineAplicacion {
  return {
    serie: equipo.serie,
    cliente: textOrDash(equipo.titulo),
    sede: textOrDash(equipo.sede),
    ciudad: textOrDash(equipo.ciudad),
    horometroActual: Number(equipo.horometro) || 0,
    horometroProyectadoInicio: hStart,
    horometroProyectadoFin: hEnd,
    promedioHDia: promedio,
    fechaPrimerMtto: equipo.fecha_primer_mtto ?? null,
    tipoMtto: equipo.tipo_mtto ?? null,
    marca: equipo.marca,
    modelo: equipo.modelo,
  };
}

function mergeAplicacion(
  existing: InsumosMachineAplicacion[],
  next: InsumosMachineAplicacion
): InsumosMachineAplicacion[] {
  const idx = existing.findIndex((a) => a.serie === next.serie);
  if (idx < 0) return [...existing, next];
  const prev = existing[idx];
  const copy = [...existing];
  copy[idx] = {
    ...prev,
    horometroProyectadoInicio: Math.min(prev.horometroProyectadoInicio, next.horometroProyectadoInicio),
    horometroProyectadoFin: Math.max(prev.horometroProyectadoFin, next.horometroProyectadoFin),
  };
  return copy;
}

/**
 * Proyecta fluidos / consumibles / repuestos mes a mes a partir de la flota de
 * telemetría y temparios (mismas frecuencias que Calculadora / Proyector Mttos).
 */
export function projectInsumosFleet(
  input: InsumosProjectionInput,
  equipos: TelemetriaEquipo[],
  tempariosByEquipKey: Map<string, TemparioMantenimiento[]>
): InsumosProjectionResult {
  const monthsCount = monthsForPreset(input.periodPreset, input.customMonths);
  const start = parseStartMonth(input.startMonth);
  const months = buildMonthWindow(start, monthsCount);
  const categoriaFiltro = input.categoria ?? 'all';
  const marcaFilter = (input.marca ?? '').trim();
  const modeloFilter = (input.modelo ?? '').trim();
  const refFilter = (input.referenciaGenuina ?? '').trim().toLowerCase();

  const fleet = equipos.filter((e) => {
    if (!e.serie?.trim() || !e.marca?.trim() || !e.modelo?.trim()) return false;
    if (marcaFilter && e.marca.trim().toLowerCase() !== marcaFilter.toLowerCase()) return false;
    if (modeloFilter && e.modelo.trim().toLowerCase() !== modeloFilter.toLowerCase()) return false;
    return true;
  });

  type AccLine = InsumosLineProjection;
  const acc = new Map<string, AccLine>();
  let machinesWithTempario = 0;
  const machinesImpactedMap = new Map<string, InsumosMachineAplicacion>();

  for (const equipo of fleet) {
    const equipKey = `${equipo.marca.trim().toLowerCase()}|${equipo.modelo.trim().toLowerCase()}`;
    const temparios = tempariosByEquipKey.get(equipKey) ?? [];
    if (temparios.length === 0) continue;
    machinesWithTempario += 1;

    const forEquip = temparios.filter(
      (t) => t.activo !== false && matchesMarcaModelo(t, equipo.marca, equipo.modelo)
    );
    if (forEquip.length === 0) continue;

    const promedio = resolvePromedioH(equipo);
    let hCursor = Math.max(0, Number(equipo.horometro) || 0);

    for (const month of months) {
      const hoursGained = promedio * month.days;
      const hStart = hCursor;
      const hEnd = hCursor + hoursGained;
      hCursor = hEnd;

      const occList = countIntervalFrequenciesInRange(hStart, hEnd);
      const occMap = new Map<number, number>();
      for (const row of occList) {
        occMap.set(Number(row.frecuencia), row.ocurrencias);
      }
      const primerasCandidatas = primerasInRange(hStart, hEnd);

      const primerasEnTempario = new Set<number>();
      for (const t of forEquip) {
        const h = Number(t.frecuencia_horas);
        if (rowEsPrimeras(t) && primerasCandidatas.includes(h as PrimerasHoras)) {
          primerasEnTempario.add(h);
        }
      }
      const primerasIncluidas = primerasCandidatas.filter((h) => primerasEnTempario.has(h));

      const selected = forEquip.filter((t) => {
        const freq = Number(t.frecuencia_horas);
        if (rowEsPrimeras(t)) {
          return primerasIncluidas.includes(freq as PrimerasHoras);
        }
        return (occMap.get(freq) ?? 0) > 0;
      });

      if (selected.length === 0) continue;

      const aplicacion = toAplicacion(equipo, hStart, hEnd, promedio);

      for (const t of selected) {
        const categoria = lineCategoria(t);
        if (!categoria) continue;
        if (!matchesCategoriaFiltro(categoria, categoriaFiltro)) continue;

        const referenciaGenuina = textOrDash(t.referencia_genuina);
        if (refFilter && !referenciaGenuina.toLowerCase().includes(refFilter)) continue;

        const freq = Number(t.frecuencia_horas);
        const occ = rowEsPrimeras(t) ? 1 : (occMap.get(freq) ?? 1);
        const qty = resolveQuantity(t.cantidad) * occ;
        if (qty <= 0) continue;

        const key = lineKey({
          monthKey: month.key,
          categoria,
          item: t.item,
          referenciaGenuina,
          unidad: t.unidad_medida,
          frecuenciaHoras: freq,
          marca: equipo.marca,
          modelo: equipo.modelo,
        });

        const prev = acc.get(key);
        if (prev) {
          prev.cantidad += qty;
          prev.aplicaciones = mergeAplicacion(prev.aplicaciones, aplicacion);
        } else {
          acc.set(key, {
            monthKey: month.key,
            monthLabel: month.label,
            categoria,
            item: t.item,
            referenciaGenuina,
            unidad: t.unidad_medida || 'UND',
            cantidad: qty,
            frecuenciaHoras: freq as MaintenanceFrequencyHours,
            marca: equipo.marca,
            modelo: equipo.modelo,
            aplicaciones: [aplicacion],
          });
        }

        const impacted = machinesImpactedMap.get(equipo.serie);
        if (impacted) {
          machinesImpactedMap.set(
            equipo.serie,
            mergeAplicacion([impacted], aplicacion)[0]
          );
        } else {
          machinesImpactedMap.set(equipo.serie, aplicacion);
        }
      }
    }
  }

  const lines = Array.from(acc.values()).sort((a, b) => {
    const mk = a.monthKey.localeCompare(b.monthKey);
    if (mk !== 0) return mk;
    const cat = a.categoria.localeCompare(b.categoria, 'es');
    if (cat !== 0) return cat;
    return a.item.localeCompare(b.item, 'es');
  });

  const byMonth: InsumosMonthSummary[] = months.map((month) => {
    const monthLines = lines.filter((l) => l.monthKey === month.key);
    const series = new Set<string>();
    let fluidosQty = 0;
    let consumiblesQty = 0;
    let repuestosQty = 0;
    for (const line of monthLines) {
      if (line.categoria === 'Fluido') fluidosQty += line.cantidad;
      else if (line.categoria === 'Consumible') consumiblesQty += line.cantidad;
      else repuestosQty += line.cantidad;
      for (const app of line.aplicaciones) series.add(app.serie);
    }
    return {
      monthKey: month.key,
      monthLabel: month.label,
      fluidosQty: roundQty(fluidosQty),
      consumiblesQty: roundQty(consumiblesQty),
      repuestosQty: roundQty(repuestosQty),
      lineas: monthLines.length,
      maquinas: series.size,
    };
  });

  for (const line of lines) {
    line.cantidad = roundQty(line.cantidad);
  }

  return {
    generatedAt: new Date().toISOString(),
    startMonth: formatMonthKey(start.year, start.month),
    monthsProjected: monthsCount,
    machinesConsidered: fleet.length,
    machinesWithTempario,
    lines,
    byMonth,
    machinesImpacted: Array.from(machinesImpactedMap.values()).sort((a, b) =>
      a.cliente.localeCompare(b.cliente, 'es')
    ),
  };
}

function roundQty(n: number): number {
  if (!Number.isFinite(n)) return 0;
  return Math.round(n * 1000) / 1000;
}

export function equipKeyFromPair(marca: string, modelo: string): string {
  return `${marca.trim().toLowerCase()}|${modelo.trim().toLowerCase()}`;
}

export function uniqueEquipPairs(
  equipos: TelemetriaEquipo[]
): Array<{ marca: string; modelo: string; key: string }> {
  const map = new Map<string, { marca: string; modelo: string; key: string }>();
  for (const e of equipos) {
    if (!e.marca?.trim() || !e.modelo?.trim()) continue;
    const key = equipKeyFromPair(e.marca, e.modelo);
    if (!map.has(key)) {
      map.set(key, { marca: e.marca.trim(), modelo: e.modelo.trim(), key });
    }
  }
  return Array.from(map.values());
}
