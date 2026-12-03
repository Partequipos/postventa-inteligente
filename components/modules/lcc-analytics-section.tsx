'use client';

import { useMemo, useState, type ReactNode } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  Layers,
  MapPin,
  Tractor,
  Users,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ColombiaMap } from '@/components/maps/colombia-map';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '@/components/ui/collapsible';
import { KPICard } from '@/components/ui/kpi-card';
import { MultiSelect } from '@/components/ui/multi-select';
import { Skeleton } from '@/components/ui/skeleton';
import { buildLccMapEntries } from '@/lib/lcc/lcc-map-adapter';
import { toCanonicalDepartment } from '@/lib/proyectados/department-mapping';
import {
  buildGpsMarkersFromEntries,
  buildServicesByDepartment,
  buildServicesByDepartmentMunicipality,
  buildSiteLocationAggregates,
  filterVistaDetalleEntries,
  type TelemetriaMapEntry,
} from '@/lib/proyectados/map-service-counts';
import { sedeChartHeight } from '@/lib/proyectados/map-telemetria-ui';
import { cn } from '@/lib/utils';
import type { LccAlertaComponente } from '@/types/database';
import type { LccDashboardData } from '@/services/lcc.service';

function uniqueSorted(values: string[]): string[] {
  return Array.from(new Set(values.map((v) => v.trim()).filter(Boolean))).sort((a, b) =>
    a.localeCompare(b, 'es')
  );
}

function CollapsibleChartCard({
  title,
  children,
  className,
  contentClassName,
  defaultOpen = false,
}: Readonly<{
  title: string;
  children: ReactNode;
  className?: string;
  contentClassName?: string;
  defaultOpen?: boolean;
}>) {
  const [open, setOpen] = useState(defaultOpen);

  return (
    <Collapsible open={open} onOpenChange={setOpen}>
      <Card className={cn('border-border shadow-sm', className)}>
        <CardHeader className="pb-2">
          <CollapsibleTrigger asChild>
            <button
              type="button"
              className="flex w-full items-center justify-between gap-2 rounded-md text-left transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              aria-expanded={open}
              aria-label={open ? `Contraer ${title}` : `Expandir ${title}`}
            >
              <CardTitle className="text-sm font-semibold">{title}</CardTitle>
              <ChevronDown
                className={cn(
                  'h-4 w-4 shrink-0 text-muted-foreground transition-transform duration-200',
                  open && 'rotate-180'
                )}
                aria-hidden
              />
            </button>
          </CollapsibleTrigger>
        </CardHeader>
        <CollapsibleContent>
          {open ? (
            <CardContent className={cn('pt-0', contentClassName)}>{children}</CardContent>
          ) : null}
        </CollapsibleContent>
      </Card>
    </Collapsible>
  );
}

function HorizontalBars({
  data,
  height,
}: Readonly<{ data: Array<{ name: string; total: number }>; height: number }>) {
  const chartData = data.map((item) => ({
    ...item,
    label: item.name.length > 28 ? `${item.name.slice(0, 28)}…` : item.name,
  }));

  if (chartData.length === 0) {
    return (
      <div className="h-40 flex items-center justify-center text-sm text-muted-foreground">
        Sin datos para graficar
      </div>
    );
  }

  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart
        data={chartData}
        layout="vertical"
        margin={{ left: 8, right: 16, top: 8, bottom: 8 }}
      >
        <CartesianGrid strokeDasharray="3 3" horizontal={false} />
        <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11 }} />
        <YAxis
          type="category"
          dataKey="label"
          width={140}
          tick={{ fontSize: 10 }}
          interval={0}
        />
        <Tooltip formatter={(value: number) => [value, 'Total']} />
        <Bar dataKey="total" fill="#cf1b22" radius={[0, 4, 4, 0]} />
      </BarChart>
    </ResponsiveContainer>
  );
}

interface LccAnalyticsSectionProps {
  readonly data: LccDashboardData | undefined;
  readonly alertasVista: LccAlertaComponente[];
  readonly isLoading: boolean;
}

export function LccAnalyticsSection({
  data,
  alertasVista,
  isLoading,
}: LccAnalyticsSectionProps) {
  const vencidos = alertasVista.filter((a) => a.estado === 'vencido').length;
  const proximos = alertasVista.filter((a) => a.estado === 'proximo').length;
  const maquinasVista = new Set(alertasVista.map((a) => a.serie)).size;
  const clientesVista = new Set(
    alertasVista.map((a) => (a.titulo ?? '').trim()).filter(Boolean)
  ).size;

  const mapEntries = useMemo(() => buildLccMapEntries(alertasVista), [alertasVista]);

  const [detailFilterZones, setDetailFilterZones] = useState<string[]>([]);
  const [detailFilterSites, setDetailFilterSites] = useState<string[]>([]);
  const [detailFilterTechnicians, setDetailFilterTechnicians] = useState<string[]>([]);

  const zoneOptions = useMemo(
    () =>
      uniqueSorted(
        mapEntries
          .map((e) => toCanonicalDepartment(e.zone))
          .filter((z) => z !== 'Sin zona')
      ),
    [mapEntries]
  );

  const siteOptions = useMemo(() => {
    const source =
      detailFilterZones.length === 0
        ? mapEntries
        : mapEntries.filter((e) =>
            detailFilterZones.includes(toCanonicalDepartment(e.zone))
          );
    return uniqueSorted(source.map((e) => e.site || 'Sin sitio'));
  }, [mapEntries, detailFilterZones]);

  const technicianOptions = useMemo(
    () => uniqueSorted(mapEntries.map((e) => e.technician)),
    [mapEntries]
  );

  const mapFilterEntries = useMemo(
    () =>
      filterVistaDetalleEntries(
        mapEntries,
        detailFilterZones,
        [],
        detailFilterTechnicians
      ),
    [mapEntries, detailFilterZones, detailFilterTechnicians]
  );

  const displayedEntries = useMemo(
    () =>
      filterVistaDetalleEntries(
        mapEntries,
        detailFilterZones,
        detailFilterSites,
        detailFilterTechnicians
      ),
    [mapEntries, detailFilterZones, detailFilterSites, detailFilterTechnicians]
  );

  const servicesByDepartment = useMemo(
    () => buildServicesByDepartment(mapFilterEntries),
    [mapFilterEntries]
  );
  const servicesByDepartmentMunicipality = useMemo(
    () => buildServicesByDepartmentMunicipality(mapFilterEntries),
    [mapFilterEntries]
  );
  const siteLocations = useMemo(
    () => buildSiteLocationAggregates(mapFilterEntries),
    [mapFilterEntries]
  );
  const gpsMarkers = useMemo(
    () => buildGpsMarkersFromEntries(mapFilterEntries),
    [mapFilterEntries]
  );

  const estadoPie = useMemo(
    () => [
      { name: 'Vencidos', total: vencidos },
      { name: 'Próximos', total: proximos },
    ].filter((x) => x.total > 0),
    [vencidos, proximos]
  );

  const clearDetailFilters = () => {
    setDetailFilterZones([]);
    setDetailFilterSites([]);
    setDetailFilterTechnicians([]);
  };

  const hasDetailFilters =
    detailFilterZones.length > 0 ||
    detailFilterSites.length > 0 ||
    detailFilterTechnicians.length > 0;

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {isLoading ? (
          Array.from({ length: 4 }).map((_, i) => (
            <Card key={`kpi-sk-${i}`}>
              <CardContent className="p-4">
                <Skeleton className="h-16 w-full" />
              </CardContent>
            </Card>
          ))
        ) : (
          <>
            <KPICard
              title="Máquinas activas"
              value={data?.maquinasActivas ?? 0}
              icon={Tractor}
              variant="default"
              description={`${data?.maquinasConAlerta ?? maquinasVista} con alerta LCC`}
            />
            <KPICard
              title="Clientes afectados"
              value={data?.clientesAfectados ?? clientesVista}
              icon={Users}
              variant="default"
              description="Con componentes a verificar"
            />
            <KPICard
              title="Componentes próximos"
              value={proximos}
              icon={AlertTriangle}
              variant="warning"
              description="Dentro de la ventana ±500 h"
            />
            <KPICard
              title="Componentes vencidos"
              value={vencidos}
              icon={CheckCircle2}
              variant="danger"
              description="Intervalo LCC cumplido"
            />
          </>
        )}
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
        <CollapsibleChartCard title="Alertas por estado" defaultOpen>
          {estadoPie.length === 0 ? (
            <div className="h-48 flex items-center justify-center text-sm text-muted-foreground">
              Sin alertas en la vista actual
            </div>
          ) : (
            <ResponsiveContainer width="100%" height={220}>
              <PieChart>
                <Pie
                  data={estadoPie}
                  dataKey="total"
                  nameKey="name"
                  cx="50%"
                  cy="50%"
                  innerRadius={48}
                  outerRadius={78}
                  paddingAngle={2}
                >
                  {estadoPie.map((entry) => (
                    <Cell
                      key={entry.name}
                      fill={entry.name === 'Vencidos' ? '#cf1b22' : '#d97706'}
                    />
                  ))}
                </Pie>
                <Tooltip />
                <Legend />
              </PieChart>
            </ResponsiveContainer>
          )}
        </CollapsibleChartCard>

        <CollapsibleChartCard title="Alertas por marca" defaultOpen>
          <HorizontalBars data={data?.topMarcas ?? []} height={220} />
        </CollapsibleChartCard>

        <CollapsibleChartCard title="Máquinas con más componentes por verificar" defaultOpen>
          <HorizontalBars data={data?.topMaquinas ?? []} height={240} />
        </CollapsibleChartCard>

        <CollapsibleChartCard title="Alertas por sede" defaultOpen>
          <HorizontalBars
            data={data?.topSedes ?? []}
            height={sedeChartHeight((data?.topSedes ?? []).length)}
          />
        </CollapsibleChartCard>

        <CollapsibleChartCard title="Grupos / tipos de componente más frecuentes">
          <HorizontalBars
            data={
              (data?.topGrupos?.length ? data.topGrupos : data?.topComponentes) ?? []
            }
            height={240}
          />
        </CollapsibleChartCard>

        <CollapsibleChartCard title="Clientes con más alertas LCC">
          <HorizontalBars data={data?.topClientes ?? []} height={240} />
        </CollapsibleChartCard>
      </div>

      <Card className="border-border shadow-sm">
        <CardHeader className="pb-3 space-y-3">
          <CardTitle className="text-base font-semibold flex items-center gap-2">
            <MapPin className="h-4 w-4 text-[#cf1b22]" />
            Distribución de máquinas con alerta LCC
            <Badge variant="outline" className="text-[10px] font-normal">
              {mapEntries.length} máquinas
            </Badge>
          </CardTitle>
          <p className="text-xs text-muted-foreground">
            Mismo mapa de proyectados: ámbar = máquina con componente vencido · verde = solo
            próximos. Un marcador por serie.
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <MultiSelect
              label="Zona"
              options={zoneOptions}
              value={detailFilterZones}
              onChange={setDetailFilterZones}
            />
            <MultiSelect
              label="Sitio"
              options={siteOptions}
              value={detailFilterSites}
              onChange={setDetailFilterSites}
            />
            <MultiSelect
              label="Asesor"
              options={technicianOptions}
              value={detailFilterTechnicians}
              onChange={setDetailFilterTechnicians}
            />
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-9"
              onClick={clearDetailFilters}
              disabled={!hasDetailFilters}
            >
              Limpiar
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <Skeleton className="h-[360px] w-full" />
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <ColombiaMap
                servicesByDepartment={servicesByDepartment}
                servicesByDepartmentMunicipality={servicesByDepartmentMunicipality}
                siteLocations={siteLocations}
                gpsMarkers={gpsMarkers}
                selectedDepartments={detailFilterZones}
                onDepartmentsChange={(deps) =>
                  setDetailFilterZones(deps.map((d) => toCanonicalDepartment(d)))
                }
                selectedSites={detailFilterSites}
                onMunicipalityClick={(siteName, department) => {
                  const zona = toCanonicalDepartment(department);
                  setDetailFilterZones((prev) =>
                    prev.includes(zona) ? prev : [...prev, zona]
                  );
                  setDetailFilterSites((prev) =>
                    prev.includes(siteName)
                      ? prev.filter((s) => s !== siteName)
                      : [...prev, siteName]
                  );
                }}
                showZoomControls
              />
              <div className="rounded-md border border-border overflow-hidden flex flex-col min-h-[360px]">
                <div className="px-3 py-2 border-b border-border bg-muted/40 text-xs font-semibold flex items-center gap-2">
                  <Layers className="h-3.5 w-3.5" />
                  Máquinas en mapa ({displayedEntries.length})
                </div>
                <ul className="flex-1 overflow-y-auto max-h-[480px] divide-y divide-border">
                  {displayedEntries.length === 0 ? (
                    <li className="px-3 py-8 text-sm text-muted-foreground text-center">
                      Sin máquinas con alerta para los filtros del mapa.
                    </li>
                  ) : (
                    displayedEntries.slice(0, 80).map((e: TelemetriaMapEntry) => (
                      <li key={e.id}>
                        <button
                          type="button"
                          className="w-full text-left px-3 py-2 hover:bg-muted/40 transition-colors"
                          onClick={() => {
                            const zona = toCanonicalDepartment(e.zone);
                            setDetailFilterZones((prev) =>
                              prev.includes(zona) ? prev : [...prev, zona]
                            );
                          }}
                        >
                          <p className="text-sm font-medium truncate">{e.equipment}</p>
                          <p className="text-[11px] text-muted-foreground font-mono">
                            {e.serie}
                          </p>
                          <p className="text-[11px] text-muted-foreground truncate">
                            {e.client} · {e.site} · {e.nextDue}
                          </p>
                          <Badge
                            variant="outline"
                            className={cn(
                              'mt-1 text-[10px]',
                              e.isOpen
                                ? 'border-red-200 text-red-700 bg-red-50'
                                : 'border-amber-200 text-amber-800 bg-amber-50'
                            )}
                          >
                            {e.isOpen ? 'Con vencido' : 'Próximo'}
                          </Badge>
                        </button>
                      </li>
                    ))
                  )}
                </ul>
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
