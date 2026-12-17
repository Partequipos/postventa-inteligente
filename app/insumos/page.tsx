'use client';

import { useMemo, useState } from 'react';
import { toast } from 'sonner';
import {
  Area,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Legend,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  Activity,
  Droplets,
  Download,
  Filter,
  Loader2,
  Play,
  RotateCcw,
  TrendingUp,
  Truck,
  Wrench,
} from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { SectionFrame } from '@/components/ui/section-frame';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useCalculadoraMarcas, useCalculadoraModelos } from '@/hooks/use-calculadora';
import { useCalculateInsumosProjection } from '@/hooks/use-insumos';
import {
  buildInsumosInsights,
  buildInsumosPareto,
  buildInsumosTrend,
  buildQtyByCliente,
  buildQtyByFrecuencia,
  buildQtyByMarca,
} from '@/lib/insumos/insumos-analytics';
import { downloadInsumosProjectionExcel } from '@/lib/insumos/insumos-excel';
import { formatMonthKey, monthsForPreset } from '@/lib/insumos/project-insumos-fleet';
import type {
  InsumosCategoriaFiltro,
  InsumosPeriodPreset,
  InsumosProjectionResult,
} from '@/types/database';
import { cn } from '@/lib/utils';

const PERIOD_OPTIONS: Array<{ value: InsumosPeriodPreset; label: string }> = [
  { value: 'mes', label: '1 mes' },
  { value: 'bimestre', label: 'Bimestre (2 meses)' },
  { value: 'semestre', label: 'Semestre (6 meses)' },
  { value: 'anio', label: 'Año (12 meses)' },
  { value: 'custom', label: 'Personalizado' },
];

const CATEGORIA_OPTIONS: Array<{ value: InsumosCategoriaFiltro; label: string }> = [
  { value: 'all', label: 'Fluidos y repuestos' },
  { value: 'fluidos', label: 'Solo fluidos' },
  { value: 'repuestos', label: 'Solo repuestos' },
];

const PARETO_BAR = '#cf1b22';
const PARETO_LINE = '#0f766e';
const MARCA_COLORS = ['#0f766e', '#1d4ed8', '#b45309', '#7c3aed', '#be123c', '#0369a1'];

type InsumoChartRow = {
  label: string;
  item: string;
  ref: string;
  qty: number;
  unidad: string;
};

function currentMonthValue(): string {
  const now = new Date();
  return formatMonthKey(now.getFullYear(), now.getMonth() + 1);
}

function formatQty(n: number): string {
  return new Intl.NumberFormat('es-CO', {
    maximumFractionDigits: 2,
  }).format(n);
}

function formatPct(n: number): string {
  return `${formatQty(n)}%`;
}

function trendLabelEs(label: 'alcista' | 'estable' | 'bajista'): string {
  if (label === 'alcista') return 'Alcista';
  if (label === 'bajista') return 'Bajista';
  return 'Estable';
}

function formatDateShort(value?: string | null): string {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleDateString('es-CO');
}

/** Clave estable por ítem (el eje Y usa tick personalizado de 2 líneas). */
function chartLabel(item: string, ref: string): string {
  const desc = (item || '').trim() || 'Sin descripción';
  const referencia = (ref || '').trim() || '—';
  return `${desc}|||${referencia}`;
}

function chartHeight(rows: number): number {
  return Math.max(220, Math.min(720, 28 * Math.max(rows, 1) + 48));
}

/** Más alto por fila: descripción y referencia en líneas separadas sin solaparse. */
function detalleChartHeight(rows: number): number {
  return Math.max(260, Math.min(960, 56 * Math.max(rows, 1) + 56));
}

function truncateAxisText(value: string, max: number): string {
  const t = value.trim();
  if (t.length <= max) return t;
  return `${t.slice(0, Math.max(1, max - 1))}…`;
}

export default function InsumosPage() {
  const { data: marcas = [] } = useCalculadoraMarcas();
  const calculate = useCalculateInsumosProjection();

  const [periodPreset, setPeriodPreset] = useState<InsumosPeriodPreset>('semestre');
  const [customMonths, setCustomMonths] = useState(3);
  const [startMonth, setStartMonth] = useState(currentMonthValue);
  const [marca, setMarca] = useState('');
  const [modelo, setModelo] = useState('');
  const [categoria, setCategoria] = useState<InsumosCategoriaFiltro>('all');
  const [referenciaGenuina, setReferenciaGenuina] = useState('');
  const [result, setResult] = useState<InsumosProjectionResult | null>(null);
  const [exporting, setExporting] = useState(false);

  const { data: modelos = [] } = useCalculadoraModelos(marca);

  const monthsHint = monthsForPreset(periodPreset, customMonths);

  const totals = useMemo(() => {
    if (!result) return null;
    const fluidos = result.byMonth.reduce((s, m) => s + m.fluidosQty, 0);
    const repuestos = result.byMonth.reduce((s, m) => s + m.repuestosQty, 0);
    return {
      fluidos,
      repuestos,
      lineas: result.lines.length,
      fluidosLineas: result.lines.filter((l) => l.categoria === 'Fluido').length,
      repuestosLineas: result.lines.filter((l) => l.categoria === 'Repuesto').length,
      maquinas: result.machinesImpacted.length,
    };
  }, [result]);

  const analytics = useMemo(() => {
    if (!result) return null;
    return {
      trend: buildInsumosTrend(result.byMonth),
      pareto: buildInsumosPareto(result.lines, 20),
      byMarca: buildQtyByMarca(result.lines),
      byCliente: buildQtyByCliente(result),
      byFreq: buildQtyByFrecuencia(result.lines),
      insights: buildInsumosInsights(result),
    };
  }, [result]);

  const { fluidosChart, repuestosChart } = useMemo(() => {
    if (!result) return { fluidosChart: [] as InsumoChartRow[], repuestosChart: [] as InsumoChartRow[] };

    const aggregate = (categoria: 'Fluido' | 'Repuesto'): InsumoChartRow[] => {
      const map = new Map<string, InsumoChartRow>();
      for (const line of result.lines) {
        if (line.categoria !== categoria) continue;
        const key = `${line.item}|${line.referenciaGenuina}|${line.unidad}`;
        const prev = map.get(key);
        if (prev) {
          prev.qty += line.cantidad;
        } else {
          map.set(key, {
            item: line.item,
            ref: line.referenciaGenuina,
            unidad: line.unidad,
            qty: line.cantidad,
            label: chartLabel(line.item, line.referenciaGenuina),
          });
        }
      }
      return Array.from(map.values()).sort((a, b) => b.qty - a.qty);
    };

    return {
      fluidosChart: aggregate('Fluido'),
      repuestosChart: aggregate('Repuesto'),
    };
  }, [result]);

  const resetFilters = () => {
    setPeriodPreset('semestre');
    setCustomMonths(3);
    setStartMonth(currentMonthValue());
    setMarca('');
    setModelo('');
    setCategoria('all');
    setReferenciaGenuina('');
    setResult(null);
  };

  const handleCalculate = async () => {
    try {
      const data = await calculate.mutateAsync({
        periodPreset,
        customMonths: periodPreset === 'custom' ? customMonths : undefined,
        startMonth,
        marca: marca || undefined,
        modelo: modelo || undefined,
        categoria,
        referenciaGenuina: referenciaGenuina.trim() || undefined,
      });
      setResult(data);
      if (data.lines.length === 0) {
        toast.message('Sin insumos en el horizonte', {
          description:
            'No hay coincidencias de tempario/frecuencia para la flota filtrada. Amplíe el periodo o revise marca/modelo.',
        });
      } else {
        toast.success(
          `Proyección lista: ${data.lines.length} líneas · ${data.machinesImpacted.length} máquinas`
        );
      }
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'No se pudo calcular la proyección');
    }
  };

  const handleExport = async () => {
    if (!result) return;
    setExporting(true);
    try {
      const { ok, count } = await downloadInsumosProjectionExcel(result);
      if (!ok) {
        toast.error('No hay datos para exportar');
        return;
      }
      toast.success(`Excel generado (${count} líneas de insumos)`);
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Error al exportar Excel');
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="space-y-6 pb-10">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">Insumos</h1>
        <p className="mt-1 max-w-3xl text-sm text-muted-foreground">
          Proyección de fluidos y repuestos para abastecimiento comercial (sin consumibles), con
          base en telemetría, temparios y las frecuencias de la Calculadora. Vista mes a mes
          según horómetro y promedio de horas/día.
        </p>
      </div>

      <SectionFrame variant="filters" chipLabel="Proyección" className="px-5 py-4 shadow-sm">
        <h2 className="text-sm font-semibold text-foreground">Parámetros de proyección</h2>
        <p className="mt-0.5 mb-4 text-xs text-muted-foreground">
          Horizonte y filtros. Usa la última telemetría por serie y cruza con temparios.
        </p>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          <div className="space-y-1.5">
            <Label>Periodo</Label>
            <Select
              value={periodPreset}
              onValueChange={(v) => setPeriodPreset(v as InsumosPeriodPreset)}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {PERIOD_OPTIONS.map((o) => (
                  <SelectItem key={o.value} value={o.value}>
                    {o.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {periodPreset === 'custom' ? (
            <div className="space-y-1.5">
              <Label>Meses (1–36)</Label>
              <Input
                type="number"
                min={1}
                max={36}
                value={customMonths}
                onChange={(e) => setCustomMonths(Number(e.target.value) || 1)}
              />
            </div>
          ) : (
            <div className="space-y-1.5">
              <Label>Meses a proyectar</Label>
              <Input value={`${monthsHint} mes(es)`} disabled />
            </div>
          )}

          <div className="space-y-1.5">
            <Label>Mes de inicio</Label>
            <Input
              type="month"
              value={startMonth}
              onChange={(e) => setStartMonth(e.target.value || currentMonthValue())}
            />
          </div>

          <div className="space-y-1.5">
            <Label>Categoría</Label>
            <Select
              value={categoria}
              onValueChange={(v) => setCategoria(v as InsumosCategoriaFiltro)}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {CATEGORIA_OPTIONS.map((o) => (
                  <SelectItem key={o.value} value={o.value}>
                    {o.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label>Marca</Label>
            <Select
              value={marca || '__all'}
              onValueChange={(v) => {
                setMarca(v === '__all' ? '' : v);
                setModelo('');
              }}
            >
              <SelectTrigger>
                <SelectValue placeholder="Todas" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="__all">Todas</SelectItem>
                {marcas.map((m: string) => (
                  <SelectItem key={m} value={m}>
                    {m}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5">
            <Label>Modelo</Label>
            <Select
              value={modelo || '__all'}
              onValueChange={(v) => setModelo(v === '__all' ? '' : v)}
              disabled={!marca}
            >
              <SelectTrigger>
                <SelectValue placeholder={marca ? 'Todos' : 'Elija marca'} />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="__all">Todos</SelectItem>
                {modelos.map((m: string) => (
                  <SelectItem key={m} value={m}>
                    {m}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-1.5 sm:col-span-2">
            <Label>Referencia genuina (opcional)</Label>
            <Input
              placeholder="Filtrar por referencia…"
              value={referenciaGenuina}
              onChange={(e) => setReferenciaGenuina(e.target.value)}
            />
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-2">
          <Button
            type="button"
            className="gap-1.5"
            disabled={calculate.isPending}
            onClick={() => void handleCalculate()}
          >
            {calculate.isPending ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Play className="h-4 w-4" />
            )}
            Calcular proyección
          </Button>
          <Button type="button" variant="outline" className="gap-1.5" onClick={resetFilters}>
            <RotateCcw className="h-4 w-4" />
            Limpiar
          </Button>
          <Button
            type="button"
            variant="secondary"
            className="gap-1.5"
            disabled={!result || exporting}
            onClick={() => void handleExport()}
          >
            {exporting ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Download className="h-4 w-4" />
            )}
            Exportar Excel
          </Button>
          <Badge variant="outline" className="gap-1 text-[11px]">
            <Filter className="h-3 w-3" />
            Frecuencias = Calculadora · Flota = Telemetría
          </Badge>
        </div>
      </SectionFrame>

      {result && totals && analytics ? (
        <>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-8">
            <KpiCard
              icon={Truck}
              label="Máquinas"
              value={String(totals.maquinas)}
              hint={`${result.machinesWithTempario} con tempario`}
            />
            <KpiCard
              icon={Droplets}
              label="Fluidos"
              value={formatQty(totals.fluidos)}
              hint={`${totals.fluidosLineas} líneas`}
              tone="teal"
            />
            <KpiCard
              icon={Wrench}
              label="Repuestos"
              value={formatQty(totals.repuestos)}
              hint={`${totals.repuestosLineas} líneas`}
              tone="blue"
            />
            <KpiCard
              icon={Activity}
              label="Pico mensual"
              value={formatQty(analytics.insights.peakMonthQty)}
              hint={analytics.insights.peakMonthLabel}
            />
            <KpiCard
              icon={TrendingUp}
              label="Tendencia"
              value={trendLabelEs(analytics.insights.trendLabel)}
              hint={`Pendiente ${formatQty(analytics.insights.slopePerMonth)}/mes`}
            />
            <KpiCard
              icon={Filter}
              label="CV mensual"
              value={formatPct(analytics.insights.coefVariacion * 100)}
              hint="Variabilidad de demanda"
            />
            <KpiCard
              icon={Filter}
              label="Pareto 20%"
              value={formatPct(analytics.insights.topQuintileSharePct)}
              hint="Demanda en top 20% refs"
            />
            <KpiCard
              icon={Filter}
              label="Refs críticas"
              value={`${analytics.insights.criticalRefCount}/${analytics.insights.totalRefCount}`}
              hint="Cubren ~80% de la demanda"
            />
          </div>

          <SectionFrame variant="equipment" chipLabel="Tendencia" className="px-5 py-4 shadow-sm">
            <h2 className="text-sm font-semibold">Demanda proyectada y señal de abastecimiento</h2>
            <p className="mt-0.5 mb-3 text-xs text-muted-foreground">
              Barras de fluidos/repuestos, media del horizonte, media móvil 3 meses y acumulado
              (plan de pedido).
            </p>
            <div className="h-80 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart
                  data={analytics.trend}
                  margin={{ top: 8, right: 12, left: 0, bottom: 0 }}
                >
                  <CartesianGrid strokeDasharray="3 3" className="stroke-border" />
                  <XAxis dataKey="monthLabel" tick={{ fontSize: 11 }} />
                  <YAxis yAxisId="qty" tick={{ fontSize: 11 }} />
                  <YAxis
                    yAxisId="acc"
                    orientation="right"
                    tick={{ fontSize: 10 }}
                    hide={analytics.trend.length < 2}
                  />
                  <Tooltip
                    formatter={(value: number | string, name: string) => [
                      formatQty(Number(value)),
                      name,
                    ]}
                    contentStyle={{ fontSize: 12 }}
                  />
                  <Legend wrapperStyle={{ fontSize: 12 }} />
                  <Bar
                    yAxisId="qty"
                    dataKey="fluidosQty"
                    name="Fluidos"
                    fill="#0f766e"
                    radius={[2, 2, 0, 0]}
                    stackId="cat"
                  />
                  <Bar
                    yAxisId="qty"
                    dataKey="repuestosQty"
                    name="Repuestos"
                    fill="#1d4ed8"
                    radius={[2, 2, 0, 0]}
                    stackId="cat"
                  />
                  <Line
                    yAxisId="qty"
                    type="monotone"
                    dataKey="mediaHorizonte"
                    name="Media horizonte"
                    stroke="#64748b"
                    strokeDasharray="4 4"
                    dot={false}
                    strokeWidth={2}
                  />
                  <Line
                    yAxisId="qty"
                    type="monotone"
                    dataKey="mediaMovil3"
                    name="Media móvil 3m"
                    stroke="#b45309"
                    dot={false}
                    strokeWidth={2}
                  />
                  <Area
                    yAxisId="acc"
                    type="monotone"
                    dataKey="acumulado"
                    name="Acumulado"
                    fill="#cf1b22"
                    fillOpacity={0.08}
                    stroke="#cf1b22"
                    strokeWidth={1.5}
                  />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
            <p className="mt-2 text-[11px] text-muted-foreground">
              Meses sobre la media: {analytics.insights.monthsAboveAverage} · Concentración HHI
              refs: {formatPct(analytics.insights.hhiNormalized * 100)} (0% disperso · 100%
              concentrado)
            </p>
          </SectionFrame>

          <div className="grid gap-4 lg:grid-cols-2">
            <SectionFrame variant="costs" chipLabel="Pareto" className="px-5 py-4 shadow-sm">
              <h2 className="text-sm font-semibold">Pareto de referencias (80/20)</h2>
              <p className="mt-0.5 mb-3 text-xs text-muted-foreground">
                Priorice pedidos: barras = cantidad; línea = % acumulado. Destaca el núcleo que
                concentra ~80% de la demanda.
              </p>
              <div className="w-full overflow-auto max-h-[28rem]">
                <div style={{ height: chartHeight(analytics.pareto.length), minWidth: 320 }}>
                  {analytics.pareto.length === 0 ? (
                    <p className="text-sm text-muted-foreground py-8 text-center">Sin datos</p>
                  ) : (
                    <ResponsiveContainer width="100%" height="100%">
                      <ComposedChart
                        data={analytics.pareto}
                        layout="vertical"
                        margin={{ top: 4, right: 24, left: 8, bottom: 4 }}
                      >
                        <CartesianGrid strokeDasharray="3 3" className="stroke-border" />
                        <XAxis type="number" xAxisId="qty" tick={{ fontSize: 10 }} />
                        <XAxis
                          type="number"
                          xAxisId="pct"
                          orientation="top"
                          domain={[0, 100]}
                          tick={{ fontSize: 10 }}
                          unit="%"
                        />
                        <YAxis
                          type="category"
                          dataKey="label"
                          width={168}
                          tick={{ fontSize: 9 }}
                          interval={0}
                        />
                        <Tooltip
                          formatter={(value: number | string, name: string) => {
                            if (name.includes('%')) return [`${formatQty(Number(value))}%`, name];
                            return [formatQty(Number(value)), name];
                          }}
                          labelFormatter={(_, payload) => {
                            const row = payload?.[0]?.payload as
                              | { item?: string; ref?: string; categoria?: string }
                              | undefined;
                            if (!row) return '';
                            return `${row.categoria}: ${row.item} · ${row.ref}`;
                          }}
                        />
                        <Legend wrapperStyle={{ fontSize: 11 }} />
                        <Bar
                          xAxisId="qty"
                          dataKey="qty"
                          name="Cantidad"
                          radius={[0, 2, 2, 0]}
                        >
                          {analytics.pareto.map((row) => (
                            <Cell
                              key={`${row.rank}-${row.ref}`}
                              fill={row.isCritical ? PARETO_BAR : '#94a3b8'}
                            />
                          ))}
                        </Bar>
                        <Line
                          xAxisId="pct"
                          type="monotone"
                          dataKey="cumulativePct"
                          name="% acumulado"
                          stroke={PARETO_LINE}
                          strokeWidth={2}
                          dot={{ r: 2 }}
                        />
                      </ComposedChart>
                    </ResponsiveContainer>
                  )}
                </div>
              </div>
            </SectionFrame>

            <SectionFrame variant="catalog" chipLabel="Clientes" className="px-5 py-4 shadow-sm">
              <h2 className="text-sm font-semibold">Demanda atribuida por cliente</h2>
              <p className="mt-0.5 mb-3 text-xs text-muted-foreground">
                A qué clientes conviene alinear el abastecimiento (cantidad proyectada / share).
              </p>
              <div className="w-full overflow-auto max-h-[28rem]">
                <div style={{ height: chartHeight(analytics.byCliente.length), minWidth: 280 }}>
                  {analytics.byCliente.length === 0 ? (
                    <p className="text-sm text-muted-foreground py-8 text-center">Sin clientes</p>
                  ) : (
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart
                        data={analytics.byCliente}
                        layout="vertical"
                        margin={{ top: 4, right: 16, left: 8, bottom: 4 }}
                      >
                        <CartesianGrid strokeDasharray="3 3" className="stroke-border" />
                        <XAxis type="number" tick={{ fontSize: 11 }} />
                        <YAxis
                          type="category"
                          dataKey="name"
                          width={120}
                          tick={{ fontSize: 10 }}
                          interval={0}
                        />
                        <Tooltip
                          formatter={(value: number | string, name: string) => {
                            if (name === 'sharePct') return [`${formatQty(Number(value))}%`, '% demanda'];
                            return [formatQty(Number(value)), 'Cantidad'];
                          }}
                          labelFormatter={(_, payload) => {
                            const row = payload?.[0]?.payload as
                              | { maquinas?: number; lineas?: number }
                              | undefined;
                            if (!row) return '';
                            return `${row.maquinas ?? 0} máquinas · ${row.lineas ?? 0} líneas`;
                          }}
                        />
                        <Bar dataKey="qty" name="Cantidad" fill="#7c3aed" radius={[0, 2, 2, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  )}
                </div>
              </div>
            </SectionFrame>
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <SectionFrame variant="muted" chipLabel="Marcas" className="px-5 py-4 shadow-sm">
              <h2 className="text-sm font-semibold">Concentración por marca</h2>
              <p className="mt-0.5 mb-3 text-xs text-muted-foreground">
                Dónde se concentra el volumen de insumos en la flota telemetría.
              </p>
              <div className="h-72 w-full">
                {analytics.byMarca.length === 0 ? (
                  <p className="text-sm text-muted-foreground py-8 text-center">Sin marcas</p>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={analytics.byMarca} margin={{ top: 8, right: 8, left: 0, bottom: 24 }}>
                      <CartesianGrid strokeDasharray="3 3" className="stroke-border" />
                      <XAxis dataKey="name" tick={{ fontSize: 10 }} interval={0} angle={-20} textAnchor="end" height={48} />
                      <YAxis tick={{ fontSize: 11 }} />
                      <Tooltip
                        formatter={(value: number | string, name: string) => {
                          if (name === 'sharePct') return [`${formatQty(Number(value))}%`, 'Share'];
                          return [formatQty(Number(value)), 'Cantidad'];
                        }}
                      />
                      <Bar dataKey="qty" name="Cantidad" radius={[2, 2, 0, 0]}>
                        {analytics.byMarca.map((row, i) => (
                          <Cell key={row.name} fill={MARCA_COLORS[i % MARCA_COLORS.length]} />
                        ))}
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </div>
            </SectionFrame>

            <SectionFrame variant="filters" chipLabel="Frecuencia" className="px-5 py-4 shadow-sm">
              <h2 className="text-sm font-semibold">Demanda por frecuencia de mtto</h2>
              <p className="mt-0.5 mb-3 text-xs text-muted-foreground">
                Qué intervalos (250h, 1000h, …) impulsan más fluidos vs repuestos.
              </p>
              <div className="h-72 w-full">
                {analytics.byFreq.length === 0 ? (
                  <p className="text-sm text-muted-foreground py-8 text-center">Sin frecuencias</p>
                ) : (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={analytics.byFreq} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" className="stroke-border" />
                      <XAxis dataKey="frecuencia" tick={{ fontSize: 11 }} />
                      <YAxis tick={{ fontSize: 11 }} />
                      <Tooltip formatter={(value: number | string) => formatQty(Number(value))} />
                      <Legend wrapperStyle={{ fontSize: 12 }} />
                      <Bar dataKey="fluidosQty" name="Fluidos" stackId="f" fill="#0f766e" />
                      <Bar dataKey="repuestosQty" name="Repuestos" stackId="f" fill="#1d4ed8" />
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </div>
            </SectionFrame>
          </div>

          <div className="grid gap-4">
            <SectionFrame variant="costs" chipLabel="Fluidos" className="px-5 py-4 shadow-sm">
              <h2 className="text-sm font-semibold">Fluidos — descripción y referencia</h2>
              <p className="mt-0.5 mb-3 text-xs text-muted-foreground">
                Cada barra: nombre del componente arriba y referencia genuina debajo, con
                separación amplia para distinguirlos.
              </p>
              <InsumoDetalleChart rows={fluidosChart} barColor="#0f766e" emptyLabel="Sin fluidos" />
            </SectionFrame>
            <SectionFrame variant="equipment" chipLabel="Repuestos" className="px-5 py-4 shadow-sm">
              <h2 className="text-sm font-semibold">Repuestos — descripción y referencia</h2>
              <p className="mt-0.5 mb-3 text-xs text-muted-foreground">
                Cada barra: nombre del componente arriba y referencia genuina debajo, con
                separación amplia para distinguirlos.
              </p>
              <InsumoDetalleChart
                rows={repuestosChart}
                barColor="#1d4ed8"
                emptyLabel="Sin repuestos"
              />
            </SectionFrame>
          </div>

          <Tabs defaultValue="insumos">
            <TabsList>
              <TabsTrigger value="insumos">Detalle de insumos</TabsTrigger>
              <TabsTrigger value="maquinas">Máquinas y clientes</TabsTrigger>
              <TabsTrigger value="mensual">Resumen mensual</TabsTrigger>
            </TabsList>

            <TabsContent value="insumos" className="mt-3">
              <SectionFrame variant="catalog" chipLabel="Detalle" className="px-5 py-4 shadow-sm">
                <h2 className="text-sm font-semibold mb-1">Insumos proyectados</h2>
                <p className="mb-3 text-xs text-muted-foreground">
                  Referencia genuina, componente, categoría y máquinas/clientes donde aplica.
                </p>
                <div className="overflow-auto max-h-[28rem] rounded-md border">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Mes</TableHead>
                        <TableHead>Cat.</TableHead>
                        <TableHead>Componente</TableHead>
                        <TableHead>Ref. genuina</TableHead>
                        <TableHead className="text-right">Cant.</TableHead>
                        <TableHead>Und.</TableHead>
                        <TableHead>Freq.</TableHead>
                        <TableHead>Marca / modelo</TableHead>
                        <TableHead>Aplicación</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {result.lines.length === 0 ? (
                        <TableRow>
                          <TableCell colSpan={9} className="text-center text-muted-foreground py-8">
                            Sin líneas en este horizonte.
                          </TableCell>
                        </TableRow>
                      ) : (
                        result.lines.map((line) => (
                          <TableRow
                            key={`${line.monthKey}-${line.categoria}-${line.referenciaGenuina}-${line.item}-${line.marca}-${line.modelo}-${line.frecuenciaHoras}`}
                          >
                            <TableCell className="text-xs whitespace-nowrap">
                              {line.monthLabel}
                            </TableCell>
                            <TableCell>
                              <CategoriaBadge cat={line.categoria} />
                            </TableCell>
                            <TableCell className="text-xs max-w-[180px]" title={line.item}>
                              <span className="line-clamp-2">{line.item}</span>
                            </TableCell>
                            <TableCell className="text-xs font-mono">
                              {line.referenciaGenuina}
                            </TableCell>
                            <TableCell className="text-xs text-right tabular-nums">
                              {formatQty(line.cantidad)}
                            </TableCell>
                            <TableCell className="text-xs">{line.unidad}</TableCell>
                            <TableCell className="text-xs tabular-nums">
                              {line.frecuenciaHoras}h
                            </TableCell>
                            <TableCell className="text-xs">
                              {line.marca} · {line.modelo}
                            </TableCell>
                            <TableCell className="text-xs max-w-[220px]">
                              <span className="line-clamp-2" title={formatAplicaciones(line)}>
                                {formatAplicaciones(line)}
                              </span>
                            </TableCell>
                          </TableRow>
                        ))
                      )}
                    </TableBody>
                  </Table>
                </div>
              </SectionFrame>
            </TabsContent>

            <TabsContent value="maquinas" className="mt-3">
              <SectionFrame variant="equipment" chipLabel="Flota" className="px-5 py-4 shadow-sm">
                <h2 className="text-sm font-semibold mb-1">Máquinas y clientes</h2>
                <p className="mb-3 text-xs text-muted-foreground">
                  Equipos de telemetría con insumos proyectados según horómetro y próximo primer
                  mtto.
                </p>
                <div className="overflow-auto max-h-[28rem] rounded-md border">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Cliente</TableHead>
                        <TableHead>Serie</TableHead>
                        <TableHead>Marca / modelo</TableHead>
                        <TableHead className="text-right">Horóm. actual</TableHead>
                        <TableHead className="text-right">Rango proy.</TableHead>
                        <TableHead className="text-right">h/día</TableHead>
                        <TableHead>Tipo mtto</TableHead>
                        <TableHead>1.er mtto</TableHead>
                        <TableHead>Sede</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {result.machinesImpacted.length === 0 ? (
                        <TableRow>
                          <TableCell colSpan={9} className="text-center text-muted-foreground py-8">
                            Ninguna máquina genera insumos en el horizonte.
                          </TableCell>
                        </TableRow>
                      ) : (
                        result.machinesImpacted.map((m) => (
                          <TableRow key={m.serie}>
                            <TableCell className="text-xs max-w-[160px] truncate" title={m.cliente}>
                              {m.cliente}
                            </TableCell>
                            <TableCell className="text-xs font-mono">{m.serie}</TableCell>
                            <TableCell className="text-xs">
                              {m.marca} · {m.modelo}
                            </TableCell>
                            <TableCell className="text-xs text-right tabular-nums">
                              {formatQty(m.horometroActual)}
                            </TableCell>
                            <TableCell className="text-xs text-right tabular-nums whitespace-nowrap">
                              {Math.round(m.horometroProyectadoInicio)} →{' '}
                              {Math.round(m.horometroProyectadoFin)}
                            </TableCell>
                            <TableCell className="text-xs text-right tabular-nums">
                              {formatQty(m.promedioHDia)}
                            </TableCell>
                            <TableCell className="text-xs tabular-nums">
                              {m.tipoMtto != null ? `${m.tipoMtto}h` : '—'}
                            </TableCell>
                            <TableCell className="text-xs whitespace-nowrap">
                              {formatDateShort(m.fechaPrimerMtto)}
                            </TableCell>
                            <TableCell className="text-xs">{m.sede}</TableCell>
                          </TableRow>
                        ))
                      )}
                    </TableBody>
                  </Table>
                </div>
              </SectionFrame>
            </TabsContent>

            <TabsContent value="mensual" className="mt-3">
              <SectionFrame variant="muted" chipLabel="Resumen" className="px-5 py-4 shadow-sm">
                <h2 className="text-sm font-semibold mb-3">Resumen por mes</h2>
                <div className="overflow-auto rounded-md border">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Mes</TableHead>
                        <TableHead className="text-right">Fluidos</TableHead>
                        <TableHead className="text-right">Repuestos</TableHead>
                        <TableHead className="text-right">Líneas</TableHead>
                        <TableHead className="text-right">Máquinas</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {result.byMonth.map((m) => (
                        <TableRow key={m.monthKey}>
                          <TableCell className="text-xs font-medium">{m.monthLabel}</TableCell>
                          <TableCell className="text-xs text-right tabular-nums">
                            {formatQty(m.fluidosQty)}
                          </TableCell>
                          <TableCell className="text-xs text-right tabular-nums">
                            {formatQty(m.repuestosQty)}
                          </TableCell>
                          <TableCell className="text-xs text-right tabular-nums">
                            {m.lineas}
                          </TableCell>
                          <TableCell className="text-xs text-right tabular-nums">
                            {m.maquinas}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              </SectionFrame>
            </TabsContent>
          </Tabs>
        </>
      ) : (
        <SectionFrame variant="muted" chipLabel="Pendiente" className="py-12 px-5 shadow-sm">
          <div className="flex flex-col items-center text-center">
            <Droplets className="h-10 w-10 text-muted-foreground/70 mb-3" />
            <h3 className="font-semibold text-foreground mb-1">Sin proyección aún</h3>
            <p className="text-sm text-muted-foreground max-w-md">
              Configure el horizonte y pulse <strong>Calcular proyección</strong> para ver gráficos,
              tablas y el detalle de insumos por máquina y cliente.
            </p>
          </div>
        </SectionFrame>
      )}
    </div>
  );
}

function formatAplicaciones(line: {
  aplicaciones: Array<{ cliente: string; serie: string }>;
}): string {
  return line.aplicaciones
    .slice(0, 4)
    .map((a) => `${a.cliente} (${a.serie})`)
    .join(' · ')
    .concat(line.aplicaciones.length > 4 ? ` · +${line.aplicaciones.length - 4}` : '');
}

function CategoriaBadge({ cat }: Readonly<{ cat: string }>) {
  const map: Record<string, string> = {
    Fluido: 'bg-teal-50 text-teal-800 border-teal-200',
    Repuesto: 'bg-blue-50 text-blue-800 border-blue-200',
  };
  return (
    <Badge variant="outline" className={cn('text-[10px]', map[cat] ?? '')}>
      {cat}
    </Badge>
  );
}

function InsumoDetalleAxisTick({
  x = 0,
  y = 0,
  payload,
  rows,
}: Readonly<{
  x?: number;
  y?: number;
  payload?: { value?: string };
  rows: InsumoChartRow[];
}>) {
  const row = rows.find((r) => r.label === payload?.value);
  const desc = truncateAxisText(row?.item || 'Sin descripción', 34);
  const ref = truncateAxisText(row?.ref || '—', 28);
  return (
    <g transform={`translate(${x},${y})`}>
      <text textAnchor="end" fill="#0f172a">
        <tspan x={-10} dy="-0.35em" fontSize={11} fontWeight={600}>
          {desc}
        </tspan>
        <tspan x={-10} dy="1.25em" fontSize={10} fill="#64748b" fontFamily="ui-monospace, monospace">
          Ref. {ref}
        </tspan>
      </text>
    </g>
  );
}

function InsumoDetalleChart({
  rows,
  barColor,
  emptyLabel,
}: Readonly<{
  rows: InsumoChartRow[];
  barColor: string;
  emptyLabel: string;
}>) {
  if (rows.length === 0) {
    return <p className="text-sm text-muted-foreground py-8 text-center">{emptyLabel}</p>;
  }
  return (
    <div className="w-full overflow-auto max-h-[32rem] rounded-md border border-border/60 bg-slate-50/40">
      <div style={{ height: detalleChartHeight(rows.length), minWidth: 420 }}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart
            data={rows}
            layout="vertical"
            margin={{ top: 12, right: 20, left: 12, bottom: 12 }}
            barCategoryGap="32%"
            barGap={10}
          >
            <CartesianGrid strokeDasharray="3 3" className="stroke-border" horizontal={false} />
            <XAxis type="number" tick={{ fontSize: 11 }} />
            <YAxis
              type="category"
              dataKey="label"
              width={248}
              interval={0}
              tick={<InsumoDetalleAxisTick rows={rows} />}
            />
            <Tooltip
              formatter={(value: number | string, _name, item) => {
                const row = item?.payload as InsumoChartRow | undefined;
                const und = row?.unidad ? ` ${row.unidad}` : '';
                return [`${formatQty(Number(value))}${und}`, 'Cantidad'];
              }}
              labelFormatter={(_, payload) => {
                const row = payload?.[0]?.payload as InsumoChartRow | undefined;
                if (!row) return '';
                return `${row.item}\nRef. ${row.ref}`;
              }}
              contentStyle={{ fontSize: 12, whiteSpace: 'pre-line' }}
            />
            <Bar
              dataKey="qty"
              name="Cantidad"
              fill={barColor}
              radius={[0, 4, 4, 0]}
              maxBarSize={22}
            />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

function KpiCard({
  icon: Icon,
  label,
  value,
  hint,
  tone,
}: Readonly<{
  icon: typeof Truck;
  label: string;
  value: string;
  hint?: string;
  tone?: 'teal' | 'blue';
}>) {
  const toneClassByKey: Record<string, string> = {
    teal: 'text-teal-700',
    blue: 'text-blue-700',
  };
  const toneClass = (tone && toneClassByKey[tone]) || 'text-foreground';
  return (
    <div className="rounded-lg border bg-card px-3 py-3">
      <div className="flex items-center gap-2 text-muted-foreground">
        <Icon className="h-3.5 w-3.5" />
        <span className="text-[11px] font-medium uppercase tracking-wide">{label}</span>
      </div>
      <p className={cn('mt-1 text-xl font-semibold tabular-nums', toneClass)}>{value}</p>
      {hint ? <p className="mt-0.5 text-[10px] text-muted-foreground">{hint}</p> : null}
    </div>
  );
}
