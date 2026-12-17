import type {
  InsumosLineProjection,
  InsumosMonthSummary,
  InsumosProjectionResult,
} from '@/types/database';

export interface InsumosTrendPoint {
  monthKey: string;
  monthLabel: string;
  fluidosQty: number;
  repuestosQty: number;
  totalQty: number;
  /** Media móvil 3 meses (parcial al inicio). */
  mediaMovil3: number;
  /** Demanda acumulada del horizonte. */
  acumulado: number;
  /** Media del horizonte (línea de referencia). */
  mediaHorizonte: number;
}

export interface InsumosParetoRow {
  rank: number;
  label: string;
  item: string;
  ref: string;
  categoria: string;
  qty: number;
  sharePct: number;
  cumulativePct: number;
  /** En el núcleo 80 % de la demanda. */
  isCritical: boolean;
}

export interface InsumosGroupQtyRow {
  name: string;
  qty: number;
  sharePct: number;
  lineas: number;
  maquinas: number;
}

export interface InsumosFreqRow {
  frecuencia: string;
  freqHours: number;
  fluidosQty: number;
  repuestosQty: number;
  totalQty: number;
  lineas: number;
}

export interface InsumosInferentialInsights {
  peakMonthLabel: string;
  peakMonthQty: number;
  avgMonthQty: number;
  /** Coeficiente de variación mensual (desv/media). */
  coefVariacion: number;
  /** % de demanda concentrada en el 20 % de referencias (Pareto). */
  topQuintileSharePct: number;
  /** Referencias que acumulan ~80 % de la demanda. */
  criticalRefCount: number;
  totalRefCount: number;
  /** Índice de concentración Herfindahl normalizado 0–1 (refs). */
  hhiNormalized: number;
  /** Meses por encima de la media (presión de pedido). */
  monthsAboveAverage: number;
  slopePerMonth: number;
  trendLabel: 'alcista' | 'estable' | 'bajista';
}

function round2(n: number): number {
  if (!Number.isFinite(n)) return 0;
  return Math.round(n * 100) / 100;
}

function safeShare(part: number, total: number): number {
  if (!total || !Number.isFinite(total) || total <= 0) return 0;
  return round2((part / total) * 100);
}

function refLabel(item: string, ref: string): string {
  const desc = (item || '').trim() || 'Sin descripción';
  const referencia = (ref || '').trim() || '—';
  const short = desc.length > 36 ? `${desc.slice(0, 34)}…` : desc;
  return `${short} · ${referencia}`;
}

function aggregateByRef(
  lines: InsumosLineProjection[]
): Array<{ key: string; item: string; ref: string; categoria: string; qty: number }> {
  const map = new Map<
    string,
    { key: string; item: string; ref: string; categoria: string; qty: number }
  >();
  for (const line of lines) {
    const key = `${line.categoria}|${line.item}|${line.referenciaGenuina}`;
    const prev = map.get(key);
    if (prev) {
      prev.qty += line.cantidad;
    } else {
      map.set(key, {
        key,
        item: line.item,
        ref: line.referenciaGenuina,
        categoria: line.categoria,
        qty: line.cantidad,
      });
    }
  }
  return Array.from(map.values()).sort((a, b) => b.qty - a.qty);
}

/** Serie temporal con media móvil, acumulado y media del horizonte. */
export function buildInsumosTrend(byMonth: InsumosMonthSummary[]): InsumosTrendPoint[] {
  if (byMonth.length === 0) return [];

  const totals = byMonth.map((m) => m.fluidosQty + m.repuestosQty);
  const mediaHorizonte =
    totals.reduce((s, v) => s + v, 0) / Math.max(1, totals.length);

  let acumulado = 0;
  return byMonth.map((m, i) => {
    const totalQty = totals[i];
    acumulado += totalQty;
    const window = totals.slice(Math.max(0, i - 2), i + 1);
    const mediaMovil3 = window.reduce((s, v) => s + v, 0) / window.length;
    return {
      monthKey: m.monthKey,
      monthLabel: m.monthLabel,
      fluidosQty: round2(m.fluidosQty),
      repuestosQty: round2(m.repuestosQty),
      totalQty: round2(totalQty),
      mediaMovil3: round2(mediaMovil3),
      acumulado: round2(acumulado),
      mediaHorizonte: round2(mediaHorizonte),
    };
  });
}

/** Pareto de referencias (cantidad + % acumulado). */
export function buildInsumosPareto(
  lines: InsumosLineProjection[],
  limit = 25
): InsumosParetoRow[] {
  const rows = aggregateByRef(lines);
  const total = rows.reduce((s, r) => s + r.qty, 0);
  let cumulative = 0;
  return rows.slice(0, limit).map((row, index) => {
    cumulative += row.qty;
    const cumulativePct = safeShare(cumulative, total);
    return {
      rank: index + 1,
      label: refLabel(row.item, row.ref),
      item: row.item,
      ref: row.ref,
      categoria: row.categoria,
      qty: round2(row.qty),
      sharePct: safeShare(row.qty, total),
      cumulativePct,
      isCritical: cumulativePct <= 80 || index === 0,
    };
  });
}

export function buildQtyByMarca(lines: InsumosLineProjection[]): InsumosGroupQtyRow[] {
  return buildGroupRows(lines, (l) => l.marca || 'Sin marca');
}

export function buildQtyByCliente(result: InsumosProjectionResult): InsumosGroupQtyRow[] {
  const map = new Map<string, { qty: number; lineas: number; series: Set<string> }>();
  for (const line of result.lines) {
    for (const app of line.aplicaciones) {
      const name = (app.cliente || '').trim() || 'Sin cliente';
      const prev = map.get(name) ?? { qty: 0, lineas: 0, series: new Set<string>() };
      prev.qty += line.cantidad / Math.max(1, line.aplicaciones.length);
      prev.lineas += 1;
      prev.series.add(app.serie);
      map.set(name, prev);
    }
  }
  const total = Array.from(map.values()).reduce((s, v) => s + v.qty, 0);
  return Array.from(map.entries())
    .map(([name, v]) => ({
      name,
      qty: round2(v.qty),
      sharePct: safeShare(v.qty, total),
      lineas: v.lineas,
      maquinas: v.series.size,
    }))
    .sort((a, b) => b.qty - a.qty)
    .slice(0, 15);
}

export function buildQtyByFrecuencia(lines: InsumosLineProjection[]): InsumosFreqRow[] {
  const map = new Map<number, InsumosFreqRow>();
  for (const line of lines) {
    const h = Number(line.frecuenciaHoras) || 0;
    const prev = map.get(h) ?? {
      frecuencia: `${h}h`,
      freqHours: h,
      fluidosQty: 0,
      repuestosQty: 0,
      totalQty: 0,
      lineas: 0,
    };
    if (line.categoria === 'Fluido') prev.fluidosQty += line.cantidad;
    else prev.repuestosQty += line.cantidad;
    prev.totalQty += line.cantidad;
    prev.lineas += 1;
    map.set(h, prev);
  }
  return Array.from(map.values())
    .map((r) => ({
      ...r,
      fluidosQty: round2(r.fluidosQty),
      repuestosQty: round2(r.repuestosQty),
      totalQty: round2(r.totalQty),
    }))
    .sort((a, b) => a.freqHours - b.freqHours);
}

function buildGroupRows(
  lines: InsumosLineProjection[],
  keyFn: (l: InsumosLineProjection) => string
): InsumosGroupQtyRow[] {
  const map = new Map<string, { qty: number; lineas: number; series: Set<string> }>();
  for (const line of lines) {
    const name = keyFn(line);
    const prev = map.get(name) ?? { qty: 0, lineas: 0, series: new Set<string>() };
    prev.qty += line.cantidad;
    prev.lineas += 1;
    for (const app of line.aplicaciones) prev.series.add(app.serie);
    map.set(name, prev);
  }
  const total = Array.from(map.values()).reduce((s, v) => s + v.qty, 0);
  return Array.from(map.entries())
    .map(([name, v]) => ({
      name,
      qty: round2(v.qty),
      sharePct: safeShare(v.qty, total),
      lineas: v.lineas,
      maquinas: v.series.size,
    }))
    .sort((a, b) => b.qty - a.qty)
    .slice(0, 12);
}

/** Insights inferenciales para decisión de pedidos. */
export function buildInsumosInsights(
  result: InsumosProjectionResult
): InsumosInferentialInsights {
  const trend = buildInsumosTrend(result.byMonth);
  const totals = trend.map((t) => t.totalQty);
  const avgMonthQty =
    totals.length === 0 ? 0 : totals.reduce((s, v) => s + v, 0) / totals.length;

  let peakMonthLabel = '—';
  let peakMonthQty = 0;
  for (const t of trend) {
    if (t.totalQty >= peakMonthQty) {
      peakMonthQty = t.totalQty;
      peakMonthLabel = t.monthLabel;
    }
  }

  let variance = 0;
  if (totals.length > 1 && avgMonthQty > 0) {
    variance =
      totals.reduce((s, v) => s + (v - avgMonthQty) ** 2, 0) / (totals.length - 1);
  }
  const std = Math.sqrt(variance);
  const coefVariacion = avgMonthQty > 0 ? round2(std / avgMonthQty) : 0;

  const refs = aggregateByRef(result.lines);
  const totalQty = refs.reduce((s, r) => s + r.qty, 0);
  const topN = Math.max(1, Math.ceil(refs.length * 0.2));
  const topQty = refs.slice(0, topN).reduce((s, r) => s + r.qty, 0);
  const topQuintileSharePct = safeShare(topQty, totalQty);

  let cumulative = 0;
  let criticalRefCount = 0;
  for (const row of refs) {
    cumulative += row.qty;
    criticalRefCount += 1;
    if (safeShare(cumulative, totalQty) >= 80) break;
  }

  let hhi = 0;
  if (totalQty > 0) {
    for (const row of refs) {
      const share = row.qty / totalQty;
      hhi += share * share;
    }
  }
  const hhiNormalized = refs.length > 1 ? round2((hhi - 1 / refs.length) / (1 - 1 / refs.length)) : hhi;

  const monthsAboveAverage = totals.filter((v) => v > avgMonthQty).length;

  let slopePerMonth = 0;
  if (totals.length >= 2) {
    const n = totals.length;
    const xs = totals.map((_, i) => i + 1);
    const sumX = xs.reduce((s, x) => s + x, 0);
    const sumY = totals.reduce((s, y) => s + y, 0);
    const sumXY = xs.reduce((s, x, i) => s + x * totals[i], 0);
    const sumXX = xs.reduce((s, x) => s + x * x, 0);
    const den = n * sumXX - sumX * sumX;
    slopePerMonth = den === 0 ? 0 : (n * sumXY - sumX * sumY) / den;
  }
  const slopeRounded = round2(slopePerMonth);
  let trendLabel: InsumosInferentialInsights['trendLabel'] = 'estable';
  if (slopeRounded > avgMonthQty * 0.05) trendLabel = 'alcista';
  else if (slopeRounded < -avgMonthQty * 0.05) trendLabel = 'bajista';

  return {
    peakMonthLabel,
    peakMonthQty: round2(peakMonthQty),
    avgMonthQty: round2(avgMonthQty),
    coefVariacion,
    topQuintileSharePct,
    criticalRefCount,
    totalRefCount: refs.length,
    hhiNormalized: round2(Math.max(0, Math.min(1, hhiNormalized))),
    monthsAboveAverage,
    slopePerMonth: slopeRounded,
    trendLabel,
  };
}
