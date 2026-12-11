'use client';

import { useMemo, useRef, useState } from 'react';
import { toast } from 'sonner';
import {
  ClipboardList,
  Download,
  FilterX,
  Loader2,
  PenLine,
  Phone,
  Search,
  Upload,
  Users,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  useEncuestaFilterOptions,
  useEncuestaKpis,
  useEncuestaOportunidades,
  useEncuestasRealizadas,
  useImportEncuestaOportunidades,
  useImportEncuestasRealizadas,
  useUpdateOportunidadEstado,
} from '@/hooks/use-encuestas';
import { EncuestaNpsWizard } from '@/components/modules/encuesta-nps-wizard';
import {
  downloadEncuestaOportunidadesTemplate,
  downloadEncuestasRealizadasTemplate,
} from '@/lib/encuestas/encuesta-template';
import { useUserStore } from '@/store';
import type {
  EncuestaOportunidad,
  EncuestaOportunidadEstado,
  EncuestaRealizada,
} from '@/types/database';

const PAGE_SIZE = 25;

const ESTADO_OPTIONS: EncuestaOportunidadEstado[] = [
  'disponible',
  'en_proceso',
  'encuestada',
  'no_contesta',
  'descartada',
];

function formatDate(value?: string | null): string {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleString('es-CO', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatDateShort(value?: string | null): string {
  if (!value) return '—';
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return value;
  return d.toLocaleDateString('es-CO');
}

function EstadoBadge({ estado }: Readonly<{ estado: string }>) {
  const map: Record<string, string> = {
    disponible: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    en_proceso: 'bg-amber-50 text-amber-800 border-amber-200',
    encuestada: 'bg-blue-50 text-blue-700 border-blue-200',
    no_contesta: 'bg-slate-100 text-slate-600 border-slate-200',
    descartada: 'bg-red-50 text-red-700 border-red-200',
  };
  const labels: Record<string, string> = {
    disponible: 'Disponible',
    en_proceso: 'En proceso',
    encuestada: 'Encuestada',
    no_contesta: 'No atiende teléfono',
    descartada: 'No quiere responder',
  };
  return (
    <Badge variant="outline" className={map[estado] ?? ''}>
      {labels[estado] ?? estado}
    </Badge>
  );
}

export default function EncuestasPage() {
  const { currentUser, role } = useUserStore();
  const canManage = role === 'Administrator' || role === 'Surveyor';
  const canImportExcel = role === 'Administrator';
  const updatedBy = currentUser?.email ?? currentUser?.name ?? 'encuestador';

  const [tab, setTab] = useState<'realizadas' | 'oportunidades'>('oportunidades');

  const [oppSearch, setOppSearch] = useState('');
  const [oppSede, setOppSede] = useState('all');
  const [oppEstado, setOppEstado] = useState('all');
  const [oppMarca, setOppMarca] = useState('all');
  const [oppPage, setOppPage] = useState(1);

  const [realSearch, setRealSearch] = useState('');
  const [realSede, setRealSede] = useState('all');
  const [realRespuesta, setRealRespuesta] = useState('all');
  const [realTipo, setRealTipo] = useState('all');
  const [realPage, setRealPage] = useState(1);

  const oppFileRef = useRef<HTMLInputElement>(null);
  const realFileRef = useRef<HTMLInputElement>(null);
  const [downloadingOppTpl, setDownloadingOppTpl] = useState(false);
  const [downloadingRealTpl, setDownloadingRealTpl] = useState(false);
  const [wizardOpen, setWizardOpen] = useState(false);
  const [wizardOportunidad, setWizardOportunidad] = useState<EncuestaOportunidad | null>(null);

  const { data: kpis } = useEncuestaKpis();
  const { data: filterOptions } = useEncuestaFilterOptions();

  const oppQuery = useMemo(
    () => ({
      search: oppSearch,
      sede: oppSede,
      estado: oppEstado,
      marca: oppMarca,
      page: oppPage,
      pageSize: PAGE_SIZE,
    }),
    [oppSearch, oppSede, oppEstado, oppMarca, oppPage]
  );

  const realQuery = useMemo(
    () => ({
      search: realSearch,
      sede: realSede,
      respuesta: realRespuesta,
      tipoCliente: realTipo,
      page: realPage,
      pageSize: PAGE_SIZE,
    }),
    [realSearch, realSede, realRespuesta, realTipo, realPage]
  );

  const { data: oppData, isLoading: oppLoading } = useEncuestaOportunidades(oppQuery);
  const { data: realData, isLoading: realLoading } = useEncuestasRealizadas(realQuery);
  const updateEstado = useUpdateOportunidadEstado();
  const importOpp = useImportEncuestaOportunidades();
  const importReal = useImportEncuestasRealizadas();

  const oppFiltersActive =
    oppSearch.trim().length > 0 ||
    oppSede !== 'all' ||
    oppEstado !== 'all' ||
    oppMarca !== 'all';
  const realFiltersActive =
    realSearch.trim().length > 0 ||
    realSede !== 'all' ||
    realRespuesta !== 'all' ||
    realTipo !== 'all';

  const clearOppFilters = () => {
    setOppSearch('');
    setOppSede('all');
    setOppEstado('all');
    setOppMarca('all');
    setOppPage(1);
  };

  const clearRealFilters = () => {
    setRealSearch('');
    setRealSede('all');
    setRealRespuesta('all');
    setRealTipo('all');
    setRealPage(1);
  };

  const handleDownloadOppTemplate = async () => {
    if (downloadingOppTpl) return;
    setDownloadingOppTpl(true);
    try {
      await downloadEncuestaOportunidadesTemplate();
      toast.success('Plantilla de oportunidades descargada');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'No se pudo descargar la plantilla');
    } finally {
      setDownloadingOppTpl(false);
    }
  };

  const handleDownloadRealTemplate = async () => {
    if (downloadingRealTpl) return;
    setDownloadingRealTpl(true);
    try {
      await downloadEncuestasRealizadasTemplate();
      toast.success('Plantilla de encuestas realizadas descargada');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'No se pudo descargar la plantilla');
    } finally {
      setDownloadingRealTpl(false);
    }
  };

  const handleImportOpp = async (file: File | null) => {
    if (!file || !canManage) return;
    try {
      const result = await importOpp.mutateAsync({ file, updatedBy });
      toast.success(
        `Oportunidades: ${result.recordsOk.toLocaleString('es-CO')} cargadas` +
          (result.recordsError ? ` · ${result.recordsError} con error` : '')
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'No se pudo importar');
    } finally {
      if (oppFileRef.current) oppFileRef.current.value = '';
    }
  };

  const handleImportReal = async (file: File | null) => {
    if (!file || !canManage) return;
    try {
      const result = await importReal.mutateAsync({ file, updatedBy });
      toast.success(
        `Encuestas: ${result.recordsOk.toLocaleString('es-CO')} cargadas` +
          (result.recordsError ? ` · ${result.recordsError} con error` : '')
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'No se pudo importar');
    } finally {
      if (realFileRef.current) realFileRef.current.value = '';
    }
  };

  if (!canManage) {
    return (
      <div className="p-8 text-center text-sm text-muted-foreground">
        No tiene permiso para ver el módulo de Encuestas. Solo Administrador y Encuestador.
      </div>
    );
  }

  const oppTotalPages = Math.max(1, Math.ceil((oppData?.total ?? 0) / PAGE_SIZE));
  const realTotalPages = Math.max(1, Math.ceil((realData?.total ?? 0) / PAGE_SIZE));

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-[#7c3aed] flex items-center justify-center">
            <ClipboardList className="w-5 h-5 text-white" />
          </div>
          <div>
            <h1 className="text-lg font-semibold">Encuestas de satisfacción</h1>
            <p className="text-xs text-muted-foreground">
              Oportunidades mensuales, diligenciamiento en la app e importación Excel
            </p>
          </div>
        </div>
        <Button
          type="button"
          size="sm"
          className="h-9 bg-[#cf1b22] hover:bg-[#b0161d] gap-1.5"
          onClick={() => {
            setWizardOportunidad(null);
            setWizardOpen(true);
          }}
        >
          <PenLine className="h-4 w-4" />
          Diligenciar encuesta
        </Button>
      </div>

      <EncuestaNpsWizard
        open={wizardOpen}
        onOpenChange={setWizardOpen}
        oportunidad={wizardOportunidad}
        surveyorEmail={currentUser?.email ?? undefined}
      />

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <Card className="shadow-sm">
          <CardContent className="p-4 flex items-center gap-3">
            <Phone className="h-5 w-5 text-[#7c3aed]" />
            <div>
              <p className="text-[11px] uppercase text-muted-foreground">Disponibles</p>
              <p className="text-xl font-bold tabular-nums">
                {(kpis?.oportunidadesDisponibles ?? 0).toLocaleString('es-CO')}
              </p>
            </div>
          </CardContent>
        </Card>
        <Card className="shadow-sm">
          <CardContent className="p-4 flex items-center gap-3">
            <Users className="h-5 w-5 text-[#16a34a]" />
            <div>
              <p className="text-[11px] uppercase text-muted-foreground">Realizadas</p>
              <p className="text-xl font-bold tabular-nums">
                {(kpis?.realizadas ?? 0).toLocaleString('es-CO')}
              </p>
            </div>
          </CardContent>
        </Card>
        <Card className="shadow-sm">
          <CardContent className="p-4 flex items-center gap-3">
            <ClipboardList className="h-5 w-5 text-[#d97706]" />
            <div>
              <p className="text-[11px] uppercase text-muted-foreground">NPS promedio</p>
              <p className="text-xl font-bold tabular-nums">
                {kpis?.npsPromedio == null ? '—' : kpis.npsPromedio}
              </p>
            </div>
          </CardContent>
        </Card>
      </div>

      <Tabs value={tab} onValueChange={(v) => setTab(v as 'realizadas' | 'oportunidades')}>
        <TabsList className="h-auto flex-wrap gap-1">
          <TabsTrigger value="oportunidades">Encuestas disponibles</TabsTrigger>
          <TabsTrigger value="realizadas">Encuestas realizadas</TabsTrigger>
        </TabsList>

        <TabsContent value="oportunidades" className="mt-3 space-y-3">
          <Card className="shadow-sm">
            <CardHeader className="py-3 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <CardTitle className="text-sm">Oportunidades de encuesta</CardTitle>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    ref={oppFileRef}
                    type="file"
                    accept=".xlsx,.xls,.csv"
                    className="hidden"
                    onChange={(e) => void handleImportOpp(e.target.files?.[0] ?? null)}
                  />
                  {canImportExcel ? (
                    <>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        className="h-8 text-xs"
                        disabled={downloadingOppTpl}
                        onClick={() => void handleDownloadOppTemplate()}
                      >
                        {downloadingOppTpl ? (
                          <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />
                        ) : (
                          <Download className="h-3.5 w-3.5 mr-1.5" />
                        )}
                        Descargar plantilla
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        className="h-8 bg-[#7c3aed] hover:bg-[#6d28d9]"
                        disabled={importOpp.isPending}
                        onClick={() => oppFileRef.current?.click()}
                      >
                        {importOpp.isPending ? (
                          <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />
                        ) : (
                          <Upload className="h-3.5 w-3.5 mr-1.5" />
                        )}
                        Cargar Excel mensuales
                      </Button>
                    </>
                  ) : null}
                </div>
              </div>
              <div className="flex flex-wrap gap-2">
                <div className="relative">
                  <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
                  <Input
                    value={oppSearch}
                    onChange={(e) => {
                      setOppSearch(e.target.value);
                      setOppPage(1);
                    }}
                    placeholder="OTT, cliente, equipo…"
                    className="h-8 w-52 pl-8 text-xs"
                  />
                </div>
                <Select
                  value={oppSede}
                  onValueChange={(v) => {
                    setOppSede(v);
                    setOppPage(1);
                  }}
                >
                  <SelectTrigger className="h-8 w-40 text-xs">
                    <SelectValue placeholder="Sede" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">Todas las sedes</SelectItem>
                    {(filterOptions?.sedesOpp ?? []).map((s: string) => (
                      <SelectItem key={s} value={s}>
                        {s}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Select
                  value={oppMarca}
                  onValueChange={(v) => {
                    setOppMarca(v);
                    setOppPage(1);
                  }}
                >
                  <SelectTrigger className="h-8 w-36 text-xs">
                    <SelectValue placeholder="Marca" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">Todas las marcas</SelectItem>
                    {(filterOptions?.marcasOpp ?? []).map((m: string) => (
                      <SelectItem key={m} value={m}>
                        {m}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Select
                  value={oppEstado}
                  onValueChange={(v) => {
                    setOppEstado(v);
                    setOppPage(1);
                  }}
                >
                  <SelectTrigger className="h-8 w-40 text-xs">
                    <SelectValue placeholder="Estado" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">Todos los estados</SelectItem>
                    {ESTADO_OPTIONS.map((e) => (
                      <SelectItem key={e} value={e}>
                        {e.replace('_', ' ')}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-8 gap-1.5 text-xs"
                  disabled={!oppFiltersActive}
                  onClick={clearOppFilters}
                >
                  <FilterX className="h-3.5 w-3.5" />
                  Borrar filtros
                </Button>
              </div>
            </CardHeader>
            <CardContent className="p-0">
              <div className="max-h-[min(56vh,32rem)] overflow-auto">
                <Table className="min-w-[1100px]">
                  <TableHeader>
                    <TableRow className="hover:bg-muted">
                      <TableHead className="sticky top-0 z-10 bg-muted text-xs">OTT</TableHead>
                      <TableHead className="sticky top-0 z-10 bg-muted text-xs">Cliente</TableHead>
                      <TableHead className="sticky top-0 z-10 bg-muted text-xs">Tipo servicio</TableHead>
                      <TableHead className="sticky top-0 z-10 bg-muted text-xs">Fecha servicio</TableHead>
                      <TableHead className="sticky top-0 z-10 bg-muted text-xs">Equipo</TableHead>
                      <TableHead className="sticky top-0 z-10 bg-muted text-xs">Marca</TableHead>
                      <TableHead className="sticky top-0 z-10 bg-muted text-xs">Sede</TableHead>
                      <TableHead className="sticky top-0 z-10 bg-muted text-xs">Teléfono</TableHead>
                      <TableHead className="sticky top-0 z-10 bg-muted text-xs">Email</TableHead>
                      <TableHead className="sticky top-0 z-10 bg-muted text-xs">Estado</TableHead>
                      <TableHead className="sticky top-0 z-10 bg-muted text-xs">Creado</TableHead>
                      <TableHead className="sticky top-0 z-10 bg-muted text-xs text-right">
                        Acción
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {oppLoading ? (
                      Array.from({ length: 6 }).map((_, i) => (
                        <TableRow key={`opp-sk-${i}`}>
                          <TableCell colSpan={12}>
                            <Skeleton className="h-6 w-full" />
                          </TableCell>
                        </TableRow>
                      ))
                    ) : (oppData?.rows.length ?? 0) === 0 ? (
                      <TableRow>
                        <TableCell
                          colSpan={12}
                          className="text-center text-sm text-muted-foreground py-10"
                        >
                          Sin oportunidades. Cargue el Excel de servicios cerrados del mes anterior.
                        </TableCell>
                      </TableRow>
                    ) : (
                      oppData?.rows.map((row: EncuestaOportunidad) => (
                        <TableRow key={row.id}>
                          <TableCell className="text-xs font-mono">{row.ott}</TableCell>
                          <TableCell className="text-xs max-w-[180px] truncate" title={row.cliente}>
                            {row.cliente}
                          </TableCell>
                          <TableCell className="text-xs">{row.tipo_servicio || '—'}</TableCell>
                          <TableCell className="text-xs tabular-nums">
                            {formatDateShort(row.fecha_servicio)}
                          </TableCell>
                          <TableCell
                            className="text-xs max-w-[160px] truncate"
                            title={row.equipo ?? undefined}
                          >
                            {row.equipo || '—'}
                          </TableCell>
                          <TableCell className="text-xs">{row.marca || '—'}</TableCell>
                          <TableCell className="text-xs">{row.sede || '—'}</TableCell>
                          <TableCell className="text-xs font-mono">
                            {row.telefono_contacto || '—'}
                          </TableCell>
                          <TableCell
                            className="text-xs max-w-[140px] truncate"
                            title={row.email ?? undefined}
                          >
                            {row.email || '—'}
                          </TableCell>
                          <TableCell className="text-xs">
                            <Select
                              value={row.estado}
                              onValueChange={(v) => {
                                void updateEstado
                                  .mutateAsync({
                                    id: row.id,
                                    estado: v as EncuestaOportunidadEstado,
                                    updatedBy,
                                  })
                                  .then(() => toast.success('Estado actualizado'))
                                  .catch((err: unknown) =>
                                    toast.error(
                                      err instanceof Error ? err.message : 'No se pudo actualizar'
                                    )
                                  );
                              }}
                            >
                              <SelectTrigger className="h-7 w-[8.5rem] text-[11px]">
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                {ESTADO_OPTIONS.map((e) => (
                                  <SelectItem key={e} value={e}>
                                    <EstadoBadge estado={e} />
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          </TableCell>
                          <TableCell className="text-xs tabular-nums whitespace-nowrap">
                            {formatDate(row.creado_origen)}
                          </TableCell>
                          <TableCell className="text-xs text-right">
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              className="h-7 text-[11px] gap-1"
                              onClick={() => {
                                setWizardOportunidad(row);
                                setWizardOpen(true);
                              }}
                            >
                              <PenLine className="h-3 w-3" />
                              Diligenciar
                            </Button>
                          </TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </div>
              <div className="flex items-center justify-between gap-2 border-t px-4 py-2.5">
                <p className="text-[11px] text-muted-foreground tabular-nums">
                  {(oppData?.total ?? 0).toLocaleString('es-CO')} registros
                </p>
                <div className="flex items-center gap-1">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-7"
                    disabled={oppPage <= 1}
                    onClick={() => setOppPage((p) => Math.max(1, p - 1))}
                  >
                    Anterior
                  </Button>
                  <span className="text-[11px] tabular-nums px-2">
                    {oppPage} / {oppTotalPages}
                  </span>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-7"
                    disabled={oppPage >= oppTotalPages}
                    onClick={() => setOppPage((p) => p + 1)}
                  >
                    Siguiente
                  </Button>
                </div>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="realizadas" className="mt-3 space-y-3">
          {canImportExcel ? (
          <Card className="shadow-sm">
            <CardHeader className="py-3 pb-2">
              <CardTitle className="text-sm">Importar encuestas desde Excel</CardTitle>
              <p className="text-xs text-muted-foreground pt-1">
                Solo administradores: descargue la plantilla o cargue un export histórico en formato
                Excel.
              </p>
            </CardHeader>
            <CardContent className="pt-0 pb-4 flex flex-wrap items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-8 text-xs"
                disabled={downloadingRealTpl}
                onClick={() => void handleDownloadRealTemplate()}
              >
                {downloadingRealTpl ? (
                  <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />
                ) : (
                  <Download className="h-3.5 w-3.5 mr-1.5" />
                )}
                Descargar plantilla
              </Button>
              <Button
                type="button"
                size="sm"
                className="h-8 bg-[#7c3aed] hover:bg-[#6d28d9]"
                disabled={importReal.isPending}
                onClick={() => realFileRef.current?.click()}
              >
                {importReal.isPending ? (
                  <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />
                ) : (
                  <Upload className="h-3.5 w-3.5 mr-1.5" />
                )}
                Importar Excel
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-8 text-xs gap-1.5"
                onClick={() => {
                  setWizardOportunidad(null);
                  setWizardOpen(true);
                }}
              >
                <PenLine className="h-3.5 w-3.5" />
                Diligenciar en la app
              </Button>
            </CardContent>
          </Card>
          ) : (
            <Card className="shadow-sm border-dashed">
              <CardContent className="py-4 flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs text-muted-foreground">
                  Registre nuevas respuestas con el asistente en la aplicación.
                </p>
                <Button
                  type="button"
                  size="sm"
                  className="h-8 bg-[#cf1b22] hover:bg-[#b0161d] gap-1.5"
                  onClick={() => {
                    setWizardOportunidad(null);
                    setWizardOpen(true);
                  }}
                >
                  <PenLine className="h-3.5 w-3.5" />
                  Diligenciar encuesta
                </Button>
              </CardContent>
            </Card>
          )}

          <Card className="shadow-sm">
            <CardHeader className="py-3 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <CardTitle className="text-sm">Encuestas realizadas</CardTitle>
                <input
                  ref={realFileRef}
                  type="file"
                  accept=".xlsx,.xls,.csv"
                  className="hidden"
                  onChange={(e) => void handleImportReal(e.target.files?.[0] ?? null)}
                />
              </div>
              <div className="flex flex-wrap gap-2">
                <div className="relative">
                  <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
                  <Input
                    value={realSearch}
                    onChange={(e) => {
                      setRealSearch(e.target.value);
                      setRealPage(1);
                    }}
                    placeholder="ID, cliente, OTT, obs…"
                    className="h-8 w-52 pl-8 text-xs"
                  />
                </div>
                <Select
                  value={realSede}
                  onValueChange={(v) => {
                    setRealSede(v);
                    setRealPage(1);
                  }}
                >
                  <SelectTrigger className="h-8 w-40 text-xs">
                    <SelectValue placeholder="Sede" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">Todas las sedes</SelectItem>
                    {(filterOptions?.sedesReal ?? []).map((s: string) => (
                      <SelectItem key={s} value={s}>
                        {s}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Select
                  value={realTipo}
                  onValueChange={(v) => {
                    setRealTipo(v);
                    setRealPage(1);
                  }}
                >
                  <SelectTrigger className="h-8 w-40 text-xs">
                    <SelectValue placeholder="Tipo cliente" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">Todos los tipos</SelectItem>
                    {(filterOptions?.tiposCliente ?? []).map((t: string) => (
                      <SelectItem key={t} value={t}>
                        {t}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Select
                  value={realRespuesta}
                  onValueChange={(v) => {
                    setRealRespuesta(v);
                    setRealPage(1);
                  }}
                >
                  <SelectTrigger className="h-8 w-44 text-xs">
                    <SelectValue placeholder="Respuesta" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">Todas las respuestas</SelectItem>
                    {(filterOptions?.respuestas ?? []).map((r: string) => (
                      <SelectItem key={r} value={r}>
                        {r}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-8 gap-1.5 text-xs"
                  disabled={!realFiltersActive}
                  onClick={clearRealFilters}
                >
                  <FilterX className="h-3.5 w-3.5" />
                  Borrar filtros
                </Button>
              </div>
            </CardHeader>
            <CardContent className="p-0">
              <div className="max-h-[min(56vh,32rem)] overflow-auto">
                <Table className="min-w-[1200px]">
                  <TableHeader>
                    <TableRow className="hover:bg-muted">
                      <TableHead className="sticky top-0 z-10 bg-muted text-xs">ID</TableHead>
                      <TableHead className="sticky top-0 z-10 bg-muted text-xs">Tipo</TableHead>
                      <TableHead className="sticky top-0 z-10 bg-muted text-xs">Fecha</TableHead>
                      <TableHead className="sticky top-0 z-10 bg-muted text-xs">Cliente</TableHead>
                      <TableHead className="sticky top-0 z-10 bg-muted text-xs">OTT</TableHead>
                      <TableHead className="sticky top-0 z-10 bg-muted text-xs">Realiza encuesta</TableHead>
                      <TableHead className="sticky top-0 z-10 bg-muted text-xs">Estado</TableHead>
                      <TableHead className="sticky top-0 z-10 bg-muted text-xs">Respuesta</TableHead>
                      <TableHead className="sticky top-0 z-10 bg-muted text-xs">Concluye</TableHead>
                      <TableHead className="sticky top-0 z-10 bg-muted text-xs text-right">NPS</TableHead>
                      <TableHead className="sticky top-0 z-10 bg-muted text-xs">Observaciones</TableHead>
                      <TableHead className="sticky top-0 z-10 bg-muted text-xs">Sede</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {realLoading ? (
                      Array.from({ length: 6 }).map((_, i) => (
                        <TableRow key={`real-sk-${i}`}>
                          <TableCell colSpan={12}>
                            <Skeleton className="h-6 w-full" />
                          </TableCell>
                        </TableRow>
                      ))
                    ) : (realData?.rows.length ?? 0) === 0 ? (
                      <TableRow>
                        <TableCell
                          colSpan={12}
                          className="text-center text-sm text-muted-foreground py-10"
                        >
                          Sin encuestas realizadas. Use «Diligenciar encuesta» o importe Excel.
                        </TableCell>
                      </TableRow>
                    ) : (
                      realData?.rows.map((row: EncuestaRealizada) => (
                        <TableRow key={row.id}>
                          <TableCell className="text-xs font-mono">{row.forms_id}</TableCell>
                          <TableCell className="text-xs">{row.tipo_cliente || '—'}</TableCell>
                          <TableCell className="text-xs tabular-nums whitespace-nowrap">
                            {formatDate(row.creado)}
                          </TableCell>
                          <TableCell
                            className="text-xs max-w-[160px] truncate"
                            title={row.cliente ?? undefined}
                          >
                            {row.cliente || '—'}
                          </TableCell>
                          <TableCell className="text-xs font-mono">
                            {row.descripcion || '—'}
                          </TableCell>
                          <TableCell className="text-xs">
                            <div>{row.encuestado || '—'}</div>
                            <div className="text-[10px] text-muted-foreground truncate max-w-[140px]">
                              {row.correo_diligencia || ''}
                            </div>
                          </TableCell>
                          <TableCell
                            className="text-xs max-w-[120px] truncate"
                            title={row.respuesta ?? undefined}
                          >
                            {row.respuesta || '—'}
                          </TableCell>
                          <TableCell
                            className="text-xs max-w-[120px] truncate"
                            title={row.respuesta_solicitud ?? undefined}
                          >
                            {row.respuesta_solicitud || '—'}
                          </TableCell>
                          <TableCell
                            className="text-xs max-w-[120px] truncate"
                            title={row.conclusion ?? undefined}
                          >
                            {row.conclusion || '—'}
                          </TableCell>
                          <TableCell className="text-xs text-right tabular-nums">
                            {row.nps == null ? '—' : row.nps}
                          </TableCell>
                          <TableCell
                            className="text-xs max-w-[160px] truncate"
                            title={row.observaciones ?? undefined}
                          >
                            {row.observaciones || '—'}
                          </TableCell>
                          <TableCell className="text-xs">{row.sede || '—'}</TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </div>
              <div className="flex items-center justify-between gap-2 border-t px-4 py-2.5">
                <p className="text-[11px] text-muted-foreground tabular-nums">
                  {(realData?.total ?? 0).toLocaleString('es-CO')} registros
                </p>
                <div className="flex items-center gap-1">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-7"
                    disabled={realPage <= 1}
                    onClick={() => setRealPage((p) => Math.max(1, p - 1))}
                  >
                    Anterior
                  </Button>
                  <span className="text-[11px] tabular-nums px-2">
                    {realPage} / {realTotalPages}
                  </span>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-7"
                    disabled={realPage >= realTotalPages}
                    onClick={() => setRealPage((p) => p + 1)}
                  >
                    Siguiente
                  </Button>
                </div>
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
