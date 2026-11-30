'use client';

import { useMemo, useState } from 'react';
import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { motion, AnimatePresence } from 'framer-motion';
import { toast } from 'sonner';
import {
  Wrench,
  RotateCcw,
  FileText,
  Clock,
  Gauge,
  MapPin,
  ExternalLink,
  Layers,
  AlertCircle,
} from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { Separator } from '@/components/ui/separator';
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
import { SectionFrame } from '@/components/ui/section-frame';
import { useCalculadoraMarcas, useCalculadoraModelos } from '@/hooks/use-calculadora';
import { useCalculateProjectMttos } from '@/hooks/use-proyecto-mttos';
import {
  countIntervalFrequenciesInRange,
  getHoraFinalOptions,
  getHoraInicioOptions,
  primerasInRange,
} from '@/lib/proyecto-mttos/project-frequency';
import { FRECUENCIA_LABELS, PRIMERAS_LABELS } from '@/lib/maintenance-frequency';
import { downloadProjectMttosQuotePdf } from '@/lib/calculadora/quote-pdf';
import type { ProjectMttosQuoteResult, PrimerasHoras } from '@/types/database';

const HORA_INICIO_OPTIONS = getHoraInicioOptions();
const HORA_FINAL_OPTIONS = getHoraFinalOptions();

const GOOGLE_MAPS_TRAVEL_URL =
  'https://www.google.com/maps/dir///@6.5870014,-77.8974512,7z?entry=ttu';

interface FilterFormValues {
  brand: string;
  model: string;
  horaInicio: number;
  horaFinal: number;
  cantidad: number;
  kilometers: number;
  travelTime: number;
}

const filterSchema = z
  .object({
    brand: z.string().min(1, 'Selecciona una marca'),
    model: z.string().min(1, 'Selecciona un modelo'),
    horaInicio: z.coerce.number().min(0).max(9000),
    horaFinal: z.coerce.number().min(250).max(9000),
    cantidad: z.coerce.number().int().min(1).max(999),
    kilometers: z.coerce.number().min(0).max(500000),
    travelTime: z.coerce.number().min(0).max(24),
  })
  .refine((v) => v.horaFinal > v.horaInicio, {
    message: 'La hora final debe ser mayor que la hora de inicio',
    path: ['horaFinal'],
  });

function formatCOP(value: number): string {
  return new Intl.NumberFormat('es-CO', {
    style: 'currency',
    currency: 'COP',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(value);
}

function refCell(value?: string): string {
  const v = (value ?? '').trim();
  return !v || v === '—' ? '—' : v;
}

export default function ProyectoMttosPage() {
  const { data: marcas = [] } = useCalculadoraMarcas();
  const calculateMutation = useCalculateProjectMttos();

  const [result, setResult] = useState<ProjectMttosQuoteResult | null>(null);
  const [isCalculating, setIsCalculating] = useState(false);
  const [isGeneratingPdf, setIsGeneratingPdf] = useState(false);

  const {
    register,
    handleSubmit,
    control,
    watch,
    reset,
    setValue,
    formState: { errors },
  } = useForm<FilterFormValues>({
    resolver: zodResolver(filterSchema),
    defaultValues: {
      brand: '',
      model: '',
      horaInicio: 0,
      horaFinal: 1000,
      cantidad: 1,
      kilometers: 0,
      travelTime: 0,
    },
  });

  const selectedBrand = watch('brand');
  const selectedModel = watch('model');
  const horaInicio = watch('horaInicio');
  const horaFinal = watch('horaFinal');
  const cantidad = watch('cantidad');
  const travelTime = watch('travelTime');
  const { data: modelos = [] } = useCalculadoraModelos(selectedBrand);

  const previewOcc = useMemo(
    () => countIntervalFrequenciesInRange(horaInicio, horaFinal),
    [horaInicio, horaFinal]
  );
  const previewPrimeras = useMemo(
    () => primerasInRange(horaInicio, horaFinal),
    [horaInicio, horaFinal]
  );

  const onSubmit = async (values: FilterFormValues) => {
    setIsCalculating(true);
    setResult(null);
    try {
      const quote = await calculateMutation.mutateAsync({
        marca: values.brand,
        modelo: values.model,
        horaInicio: values.horaInicio,
        horaFinal: values.horaFinal,
        cantidadMaquinas: values.cantidad,
        kmTrayecto: values.kilometers,
        horasTrayecto: values.travelTime,
      });
      setResult(quote);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'No se pudo calcular el proyecto');
    } finally {
      setIsCalculating(false);
    }
  };

  const handleReset = () => {
    reset();
    setResult(null);
  };

  const handleGeneratePdf = async () => {
    if (!result || isGeneratingPdf) return;
    setIsGeneratingPdf(true);
    try {
      await downloadProjectMttosQuotePdf({
        quote: result,
        travelTimeHours: travelTime,
        projectMeta: {
          horaInicio: result.horaInicio,
          horaFinal: result.horaFinal,
          cantidadMaquinas: result.cantidadMaquinas,
          primerasIncluidas: result.primerasIncluidas,
        },
      });
      toast.success('PDF generado correctamente');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'No se pudo generar el PDF');
    } finally {
      setIsGeneratingPdf(false);
    }
  };

  return (
    <div className="flex flex-col gap-4 -mx-6 -mb-6 min-h-[calc(100vh-8rem)] p-4 md:p-5 pt-6">
      <div className="sticky top-0 z-30 -mx-1 px-1 pb-1 bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/80">
        <SectionFrame
          as="form"
          variant="filters"
          chipLabel="Filtros"
          onSubmit={handleSubmit(onSubmit)}
          className="px-5 py-4 space-y-4 shadow-sm"
        >
          <div className="flex items-center gap-2 mb-1 pr-24">
            <div className="w-8 h-8 rounded-lg bg-[#cf1b22] flex items-center justify-center">
              <Layers className="w-4 h-4 text-white" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-foreground">Proyector Mttos</h2>
              <p className="text-xs text-muted-foreground">
                Cotice mantenimientos preventivos por rango de horas y cantidad de máquinas
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-8 gap-3 items-end">
            <div className="space-y-1.5">
              <Label className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
                Marca
              </Label>
              <Controller
                name="brand"
                control={control}
                render={({ field }) => (
                  <Select
                    value={field.value}
                    onValueChange={(v) => {
                      field.onChange(v);
                      setValue('model', '');
                    }}
                  >
                    <SelectTrigger className="h-9 text-sm">
                      <SelectValue placeholder="Marca…" />
                    </SelectTrigger>
                    <SelectContent>
                      {marcas.map((b: string) => (
                        <SelectItem key={b} value={b}>
                          {b}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
              {errors.brand ? (
                <p className="text-xs text-destructive">{errors.brand.message}</p>
              ) : null}
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
                Modelo
              </Label>
              <Controller
                name="model"
                control={control}
                render={({ field }) => (
                  <Select
                    value={field.value}
                    onValueChange={field.onChange}
                    disabled={!selectedBrand}
                  >
                    <SelectTrigger className="h-9 text-sm">
                      <SelectValue placeholder={selectedBrand ? 'Modelo…' : 'Marca primero'} />
                    </SelectTrigger>
                    <SelectContent>
                      {modelos.map((m: string) => (
                        <SelectItem key={m} value={m}>
                          {m}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
              {errors.model ? (
                <p className="text-xs text-destructive">{errors.model.message}</p>
              ) : null}
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
                Hora inicio
              </Label>
              <Controller
                name="horaInicio"
                control={control}
                render={({ field }) => (
                  <Select
                    value={String(field.value)}
                    onValueChange={(v) => field.onChange(Number(v))}
                  >
                    <SelectTrigger className="h-9 text-sm">
                      <SelectValue placeholder="Inicio…" />
                    </SelectTrigger>
                    <SelectContent className="max-h-64">
                      {HORA_INICIO_OPTIONS.map((h) => (
                        <SelectItem key={`ini-${h}`} value={String(h)}>
                          {h.toLocaleString('es-CO')} h
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center gap-1.5 min-h-4 flex-wrap">
                <Label className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
                  Hora final
                </Label>
                {previewOcc.slice(0, 3).map((o) => (
                  <Badge
                    key={o.frecuencia}
                    variant="outline"
                    title={`${FRECUENCIA_LABELS[o.frecuencia]} × ${o.ocurrencias}`}
                    className="h-4 px-1.5 text-[9px] font-medium leading-none border-[#cf1b22]/30 text-[#cf1b22]"
                  >
                    {o.frecuencia}×{o.ocurrencias}
                  </Badge>
                ))}
              </div>
              <Controller
                name="horaFinal"
                control={control}
                render={({ field }) => (
                  <Select
                    value={String(field.value)}
                    onValueChange={(v) => field.onChange(Number(v))}
                  >
                    <SelectTrigger className="h-9 text-sm">
                      <SelectValue placeholder="Final…" />
                    </SelectTrigger>
                    <SelectContent className="max-h-64">
                      {HORA_FINAL_OPTIONS.filter((h) => h > horaInicio).map((h) => (
                        <SelectItem key={`fin-${h}`} value={String(h)}>
                          {h.toLocaleString('es-CO')} h
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
              {errors.horaFinal ? (
                <p className="text-xs text-destructive">{errors.horaFinal.message}</p>
              ) : null}
            </div>

            <div className="space-y-1.5">
              <Label
                htmlFor="cantidad-maquinas"
                className="text-xs font-medium text-muted-foreground uppercase tracking-wide"
              >
                Cantidad
              </Label>
              <Input
                id="cantidad-maquinas"
                type="number"
                min={1}
                max={999}
                className="h-9 text-sm"
                {...register('cantidad')}
              />
              {errors.cantidad ? (
                <p className="text-xs text-destructive">{errors.cantidad.message}</p>
              ) : null}
            </div>

            <div className="space-y-1.5">
              <Label
                htmlFor="km-proyecto"
                className="text-xs font-medium text-muted-foreground uppercase tracking-wide"
              >
                Km trayecto
              </Label>
              <div className="relative">
                <Gauge className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground" />
                <Input
                  id="km-proyecto"
                  type="number"
                  min={0}
                  className="h-9 text-sm pl-8"
                  {...register('kilometers')}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label
                htmlFor="tiempo-proyecto"
                className="text-xs font-medium text-muted-foreground uppercase tracking-wide"
              >
                Tiempo viaje (h)
              </Label>
              <div className="relative">
                <Clock className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground" />
                <Input
                  id="tiempo-proyecto"
                  type="number"
                  min={0}
                  step={0.5}
                  className="h-9 text-sm pl-8"
                  {...register('travelTime')}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
                Acción
              </Label>
              <div className="flex gap-2">
                <Button
                  type="submit"
                  className="flex-1 h-9 text-sm font-semibold bg-[#cf1b22] hover:bg-[#a51519] text-white"
                  disabled={isCalculating}
                >
                  <Wrench className="w-4 h-4 mr-1.5" />
                  {isCalculating ? 'Calculando…' : 'Calcular'}
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  className="h-9 px-3"
                  onClick={handleReset}
                  disabled={isCalculating}
                  aria-label="Reiniciar"
                >
                  <RotateCcw className="w-4 h-4" />
                </Button>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-[11px] text-muted-foreground">
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-7 text-xs border-[#cf1b22]/30 text-[#cf1b22] hover:bg-[#cf1b22]/5"
              asChild
            >
              <a
                href={GOOGLE_MAPS_TRAVEL_URL}
                target="_blank"
                rel="noopener noreferrer"
                aria-label="Abrir Google Maps para calcular kilómetros y tiempo"
              >
                <MapPin className="w-3 h-3 mr-1" />
                Google Maps
                <ExternalLink className="w-3 h-3 ml-1 opacity-70" />
              </a>
            </Button>
            <span>
              Rango {horaInicio.toLocaleString('es-CO')} → {horaFinal.toLocaleString('es-CO')} h ·{' '}
              {cantidad} máquina{cantidad === 1 ? '' : 's'}
            </span>
            {previewPrimeras.length > 0 ? (
              <span>
                · Primeras:{' '}
                {previewPrimeras
                  .map((h) => PRIMERAS_LABELS[h as PrimerasHoras] ?? `${h} h`)
                  .join(', ')}
              </span>
            ) : null}
          </div>
        </SectionFrame>
      </div>

      <div className="flex flex-1 gap-4 min-h-0">
        <main className="flex-1 overflow-y-auto space-y-4 min-w-0">
          <SectionFrame variant="equipment" chipLabel="Alcance" className="p-4 pr-24">
            <div className="flex flex-wrap gap-4 text-sm">
              <div>
                <p className="text-[11px] uppercase text-muted-foreground tracking-wide">Equipo</p>
                <p className="font-semibold">
                  {selectedBrand && selectedModel
                    ? `${selectedBrand} ${selectedModel}`
                    : 'Seleccione marca y modelo'}
                </p>
              </div>
              <div>
                <p className="text-[11px] uppercase text-muted-foreground tracking-wide">Rango</p>
                <p className="font-semibold tabular-nums">
                  {horaInicio.toLocaleString('es-CO')} → {horaFinal.toLocaleString('es-CO')} h
                </p>
              </div>
              <div>
                <p className="text-[11px] uppercase text-muted-foreground tracking-wide">Máquinas</p>
                <p className="font-semibold tabular-nums">{cantidad}</p>
              </div>
              <div className="flex-1 min-w-[12rem]">
                <p className="text-[11px] uppercase text-muted-foreground tracking-wide mb-1">
                  Frecuencias intervalo
                </p>
                <div className="flex flex-wrap gap-1">
                  {previewOcc.length === 0 ? (
                    <span className="text-xs text-muted-foreground">Sin hitos en el rango</span>
                  ) : (
                    previewOcc.map((o) => (
                      <Badge key={o.frecuencia} variant="secondary" className="text-[10px]">
                        {FRECUENCIA_LABELS[o.frecuencia]} × {o.ocurrencias}
                      </Badge>
                    ))
                  )}
                </div>
              </div>
            </div>
          </SectionFrame>

          <AnimatePresence mode="wait">
            {isCalculating ? (
              <SectionFrame variant="catalog" chipLabel="Detalle" className="p-5 space-y-3">
                <Skeleton className="h-8 w-48" />
                {['sk-1', 'sk-2', 'sk-3', 'sk-4'].map((id) => (
                  <Skeleton key={id} className="h-4 w-full" />
                ))}
              </SectionFrame>
            ) : null}

            {!isCalculating && result ? (
              <motion.div
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                className="space-y-4"
              >
                <SectionFrame
                  variant="catalog"
                  chipLabel="Actividades · Fluidos · Consumibles · Repuestos"
                  className="p-4 pt-5"
                >
                  <Tabs defaultValue="activities">
                    <TabsList className="mb-4 h-auto flex-wrap gap-1 bg-[#16a34a]/10 border border-[#16a34a]/20">
                      <TabsTrigger
                        value="activities"
                        className="text-sm data-[state=active]:bg-[#16a34a] data-[state=active]:text-white"
                      >
                        Actividades
                        <Badge variant="secondary" className="ml-1.5 text-xs font-normal">
                          {result.activities.length}
                        </Badge>
                      </TabsTrigger>
                      <TabsTrigger
                        value="fluids"
                        className="text-sm data-[state=active]:bg-[#16a34a] data-[state=active]:text-white"
                      >
                        Fluidos
                        <Badge variant="secondary" className="ml-1.5 text-xs font-normal">
                          {result.fluids.length}
                        </Badge>
                      </TabsTrigger>
                      <TabsTrigger
                        value="consumables"
                        className="text-sm data-[state=active]:bg-[#16a34a] data-[state=active]:text-white"
                      >
                        Consumibles
                        <Badge variant="secondary" className="ml-1.5 text-xs font-normal">
                          {result.consumables.length}
                        </Badge>
                      </TabsTrigger>
                      <TabsTrigger
                        value="parts"
                        className="text-sm data-[state=active]:bg-[#16a34a] data-[state=active]:text-white"
                      >
                        Repuestos
                        <Badge variant="secondary" className="ml-1.5 text-xs font-normal">
                          {result.parts.length}
                        </Badge>
                      </TabsTrigger>
                    </TabsList>

                    <TabsContent value="activities" className="mt-0">
                      <div className="overflow-x-auto">
                        {result.activities.length === 0 ? (
                          <div className="py-6 text-center space-y-1">
                            <p className="text-sm text-muted-foreground">
                              No hay actividades de mano de obra para este rango.
                            </p>
                            {result.matchMeta ? (
                              <p className="text-xs text-muted-foreground">
                                Temparios equipo: {result.matchMeta.tempariosEquipo} · En rango:{' '}
                                {result.matchMeta.tempariosFrecuencia}
                              </p>
                            ) : null}
                          </div>
                        ) : (
                          <Table>
                            <TableHeader>
                              <TableRow className="bg-muted/30 hover:bg-muted/30">
                                <TableHead className="text-right">Frecuencia</TableHead>
                                <TableHead>Actividad</TableHead>
                                <TableHead>Observaciones</TableHead>
                                <TableHead>Código SAMM</TableHead>
                                <TableHead className="text-right">Tiempo (h)</TableHead>
                                <TableHead className="text-right">Mano de obra</TableHead>
                              </TableRow>
                            </TableHeader>
                            <TableBody>
                              {result.activities.map((act) => (
                                <TableRow key={act.id}>
                                  <TableCell className="text-sm text-right tabular-nums">
                                    {act.frecuenciaHoras ?? '—'}
                                  </TableCell>
                                  <TableCell className="font-medium text-sm">
                                    {act.activity}
                                  </TableCell>
                                  <TableCell className="text-sm max-w-[16rem] whitespace-normal">
                                    {act.observaciones?.trim() || '—'}
                                  </TableCell>
                                  <TableCell>
                                    <code className="text-xs bg-muted px-1.5 py-0.5 rounded font-mono">
                                      {act.codigoSamm || '—'}
                                    </code>
                                  </TableCell>
                                  <TableCell className="text-sm text-right tabular-nums">
                                    {act.laborHours.toFixed(2)}
                                  </TableCell>
                                  <TableCell className="text-sm text-right font-semibold tabular-nums">
                                    {formatCOP(act.subtotal)}
                                  </TableCell>
                                </TableRow>
                              ))}
                              <TableRow className="bg-muted/30">
                                <TableCell colSpan={4} className="font-semibold text-sm">
                                  Total mano de obra
                                  <span className="ml-2 font-normal text-muted-foreground">
                                    ({result.cantidadMaquinas} máq. · Sum tiempo ×{' '}
                                    {formatCOP(result.laborRate)}/h)
                                  </span>
                                </TableCell>
                                <TableCell className="text-right font-semibold tabular-nums">
                                  {result.laborHoursTotal.toFixed(2)}
                                </TableCell>
                                <TableCell className="text-right font-bold tabular-nums">
                                  {formatCOP(result.costs.labor)}
                                </TableCell>
                              </TableRow>
                            </TableBody>
                          </Table>
                        )}
                      </div>
                    </TabsContent>

                    <TabsContent value="fluids" className="mt-0">
                      <InsumoTable
                        emptyLabel="Fluido"
                        rows={result.fluids}
                        showAceite
                      />
                    </TabsContent>

                    <TabsContent value="consumables" className="mt-0">
                      <InsumoTable emptyLabel="Consumible" rows={result.consumables} />
                    </TabsContent>

                    <TabsContent value="parts" className="mt-0">
                      <div className="overflow-x-auto">
                        {result.parts.length === 0 ? (
                          <p className="text-sm text-muted-foreground py-6 text-center">
                            No hay repuestos en temparios para este rango.
                          </p>
                        ) : (
                          <Table>
                            <TableHeader>
                              <TableRow className="bg-muted/30 hover:bg-muted/30">
                                <TableHead className="text-right">Freq. (h)</TableHead>
                                <TableHead>Código / Ref.</TableHead>
                                <TableHead>Descripción</TableHead>
                                <TableHead className="text-right">Cant.</TableHead>
                                <TableHead>Unidad</TableHead>
                              </TableRow>
                            </TableHeader>
                            <TableBody>
                              {result.parts.map((p, i) => (
                                <TableRow key={`${p.sapCode}-${i}`}>
                                  <TableCell className="text-right tabular-nums text-sm">
                                    {p.frecuenciaHoras ?? '—'}
                                  </TableCell>
                                  <TableCell>
                                    <code className="text-xs bg-muted px-1.5 py-0.5 rounded font-mono">
                                      {p.sapCode}
                                    </code>
                                  </TableCell>
                                  <TableCell className="font-medium text-sm">
                                    {p.description}
                                  </TableCell>
                                  <TableCell className="text-right tabular-nums">
                                    {p.quantity}
                                  </TableCell>
                                  <TableCell className="text-muted-foreground">
                                    {p.unit || 'Unidad'}
                                  </TableCell>
                                </TableRow>
                              ))}
                            </TableBody>
                          </Table>
                        )}
                      </div>
                    </TabsContent>
                  </Tabs>
                </SectionFrame>
              </motion.div>
            ) : null}

            {!isCalculating && !result ? (
              <SectionFrame variant="muted" chipLabel="Pendiente" className="py-16 px-5">
                <div className="flex flex-col items-center justify-center text-center">
                  <Layers className="w-10 h-10 text-[#475569]/60 mb-3" />
                  <h3 className="font-semibold text-foreground mb-1">Sin cálculo aún</h3>
                  <p className="text-sm text-muted-foreground max-w-md">
                    Defina marca, modelo, hora inicio, hora final y cantidad de máquinas. El
                    sistema acumula las frecuencias 250/1000/2000/4000/5000 en el rango e incluye
                    paquetes de primeras horas cuando aplican.
                  </p>
                </div>
              </SectionFrame>
            ) : null}
          </AnimatePresence>
        </main>

        <aside className="w-[300px] flex-shrink-0 hidden lg:block">
          <SectionFrame
            as="aside"
            variant="costs"
            chipLabel="Resumen"
            className="sticky top-0 overflow-y-auto max-h-[calc(100vh-10rem)]"
          >
            <div className="p-5 pt-10">
              {result ? (
                <div>
                  <div className="pb-3">
                    <h3 className="text-sm font-semibold flex items-center gap-2 text-foreground">
                      <FileText className="w-4 h-4 text-[#d97706]" />
                      Resumen de Costos
                    </h3>
                    <p className="text-[11px] text-muted-foreground mt-1">
                      {result.horaInicio.toLocaleString('es-CO')} →{' '}
                      {result.horaFinal.toLocaleString('es-CO')} h · {result.cantidadMaquinas}{' '}
                      máq. · {result.visitasEstimadas} visitas fórmula
                    </p>
                  </div>
                  <div className="space-y-2.5 mb-4">
                    {[
                      {
                        label: 'Mano de Obra',
                        value: result.costs.labor,
                        hint: `${result.laborHoursTotal.toFixed(2)} h × ${formatCOP(result.laborRate)}`,
                      },
                      { label: 'Viaje', value: result.costs.travel },
                    ].map(({ label, value, hint }) => (
                      <div key={label} className="space-y-0.5">
                        <div className="flex justify-between">
                          <span className="text-sm text-muted-foreground">{label}</span>
                          <span className="text-sm tabular-nums font-medium">
                            {formatCOP(value)}
                          </span>
                        </div>
                        {hint ? (
                          <p className="text-[11px] text-muted-foreground text-right">{hint}</p>
                        ) : null}
                      </div>
                    ))}
                    <p className="text-[11px] text-muted-foreground pt-1 flex items-start gap-1">
                      <AlertCircle className="w-3 h-3 mt-0.5 shrink-0" />
                      Fluidos, consumibles y repuestos: listado (sin precio SAP).
                    </p>
                  </div>
                  <Separator className="my-3" />
                  <div className="space-y-2 mb-4">
                    <div className="flex justify-between">
                      <span className="text-sm font-medium">Subtotal</span>
                      <span className="text-sm font-semibold tabular-nums">
                        {formatCOP(result.costs.subtotal)}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-sm text-muted-foreground">IVA (19%)</span>
                      <span className="text-sm font-semibold tabular-nums">
                        {formatCOP(result.costs.vat)}
                      </span>
                    </div>
                  </div>
                  <div className="flex justify-between py-2 px-3 rounded-lg bg-[#d97706]/10 border border-[#d97706]/30 mb-5">
                    <span className="text-sm font-bold text-[#b45309]">TOTAL</span>
                    <span className="text-base font-extrabold text-[#b45309] tabular-nums">
                      {formatCOP(result.costs.total)}
                    </span>
                  </div>
                  <Button
                    type="button"
                    className="w-full h-9 bg-[#cf1b22] hover:bg-[#a51519] text-white"
                    disabled={isGeneratingPdf}
                    onClick={handleGeneratePdf}
                  >
                    <FileText className="w-4 h-4 mr-2" />
                    {isGeneratingPdf ? 'Generando PDF…' : 'Generar PDF'}
                  </Button>
                </div>
              ) : (
                <div className="flex flex-col items-center justify-center min-h-[240px] text-center px-4">
                  <FileText className="w-8 h-8 text-[#d97706]/70 mb-2" />
                  <p className="text-sm font-medium text-foreground">Resumen de Costos</p>
                  <p className="text-xs text-muted-foreground mt-1">Aparecerá después del cálculo</p>
                </div>
              )}
            </div>
          </SectionFrame>
        </aside>
      </div>
    </div>
  );
}

function InsumoTable({
  emptyLabel,
  rows,
  showAceite = false,
}: Readonly<{
  emptyLabel: string;
  rows: ProjectMttosQuoteResult['fluids'];
  showAceite?: boolean;
}>) {
  if (rows.length === 0) {
    return (
      <p className="text-sm text-muted-foreground py-6 text-center">
        No hay filas tipo {emptyLabel} para este rango.
      </p>
    );
  }

  return (
    <div className="overflow-x-auto">
      <Table>
        <TableHeader>
          <TableRow className="bg-muted/30 hover:bg-muted/30">
            <TableHead className="text-right">Freq. (h)</TableHead>
            <TableHead>{emptyLabel}</TableHead>
            <TableHead className="text-right">Cant.</TableHead>
            <TableHead>Unidad</TableHead>
            {showAceite ? <TableHead>Aceite homologado</TableHead> : null}
            <TableHead>Ref. genuina</TableHead>
            <TableHead>REF SAP DISPEL</TableHead>
            <TableHead>REF SAP original</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((f, i) => (
            <TableRow key={`${emptyLabel}-${f.item}-${i}`}>
              <TableCell className="text-right tabular-nums text-sm">
                {f.frecuenciaHoras ?? '—'}
              </TableCell>
              <TableCell className="font-medium text-sm min-w-[12rem]">{f.item}</TableCell>
              <TableCell className="text-right tabular-nums">{f.quantity}</TableCell>
              <TableCell className="text-muted-foreground text-sm">{f.unit}</TableCell>
              {showAceite ? (
                <TableCell className="text-xs whitespace-nowrap">
                  {refCell(f.aceiteHomologado)}
                </TableCell>
              ) : null}
              <TableCell className="text-xs font-mono whitespace-nowrap">
                {refCell(f.referenciaGenuina)}
              </TableCell>
              <TableCell className="text-xs font-mono whitespace-nowrap">
                {refCell(f.refSapDispel)}
              </TableCell>
              <TableCell className="text-xs font-mono whitespace-nowrap">
                {refCell(f.refSapOriginal)}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
