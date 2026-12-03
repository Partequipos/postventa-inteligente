'use client';

import { useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { toast } from 'sonner';
import {
  Wrench,
  RotateCcw,
  FileText,
  MapPin,
  ExternalLink,
  Layers,
  AlertCircle,
  Plus,
  ChevronDown,
} from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { Separator } from '@/components/ui/separator';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '@/components/ui/collapsible';
import { SectionFrame } from '@/components/ui/section-frame';
import { ProyectorMttosScenarioCard } from '@/components/modules/proyector-mttos-scenario-card';
import { ProyectorMttosResultPanel } from '@/components/modules/proyector-mttos-result-panel';
import { useCalculadoraMarcas } from '@/hooks/use-calculadora';
import { useCalculateProjectMttos } from '@/hooks/use-proyecto-mttos';
import { downloadProjectMttosMultiQuotePdf } from '@/lib/calculadora/quote-pdf';
import { cn } from '@/lib/utils';
import {
  PROYECTOR_MAX_SCENARIOS,
  createEmptyScenario,
  isScenarioReady,
  scenarioLabel,
  toProjectInput,
  type ProyectorScenarioDraft,
  type ProyectorScenarioResult,
} from '@/lib/proyecto-mttos/scenario';

const GOOGLE_MAPS_TRAVEL_URL =
  'https://www.google.com/maps/dir///@6.5870014,-77.8974512,7z?entry=ttu';

function formatCOP(value: number): string {
  return new Intl.NumberFormat('es-CO', {
    style: 'currency',
    currency: 'COP',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(value);
}

export default function ProyectoMttosPage() {
  const { data: marcas = [] } = useCalculadoraMarcas();
  const calculateMutation = useCalculateProjectMttos();

  const [scenarios, setScenarios] = useState<ProyectorScenarioDraft[]>(() => [
    createEmptyScenario(0),
  ]);
  const [openIds, setOpenIds] = useState<Set<string>>(() => new Set());
  const [scenariosPanelOpen, setScenariosPanelOpen] = useState(true);
  const [results, setResults] = useState<ProyectorScenarioResult[]>([]);
  const [activeResultId, setActiveResultId] = useState<string>('');
  const [isCalculating, setIsCalculating] = useState(false);
  const [isGeneratingPdf, setIsGeneratingPdf] = useState(false);

  const readyCount = useMemo(
    () => scenarios.filter(isScenarioReady).length,
    [scenarios]
  );

  const activeResult =
    results.find((r) => r.scenarioId === activeResultId) ?? results[0] ?? null;

  const totals = useMemo(() => {
    if (results.length === 0) return null;
    const labor = results.reduce((s, r) => s + r.quote.costs.labor, 0);
    const travel = results.reduce((s, r) => s + r.quote.costs.travel, 0);
    const subtotal = results.reduce((s, r) => s + r.quote.costs.subtotal, 0);
    const vat = results.reduce((s, r) => s + r.quote.costs.vat, 0);
    const total = results.reduce((s, r) => s + r.quote.costs.total, 0);
    const laborHours = results.reduce((s, r) => s + r.quote.laborHoursTotal, 0);
    return { labor, travel, subtotal, vat, total, laborHours };
  }, [results]);

  const updateScenario = (id: string, next: ProyectorScenarioDraft) => {
    setScenarios((prev) => prev.map((s) => (s.id === id ? next : s)));
  };

  const setScenarioOpen = (id: string, open: boolean) => {
    setOpenIds((prev) => {
      const copy = new Set(prev);
      if (open) copy.add(id);
      else copy.delete(id);
      return copy;
    });
  };

  const handleAddScenario = () => {
    if (scenarios.length >= PROYECTOR_MAX_SCENARIOS) {
      toast.error(`Máximo ${PROYECTOR_MAX_SCENARIOS} cálculos`);
      return;
    }
    const next = createEmptyScenario(scenarios.length);
    setScenarios((prev) => [...prev, next]);
    setOpenIds((prev) => new Set(prev).add(next.id));
    setScenariosPanelOpen(true);
  };

  const handleRemoveScenario = (id: string) => {
    setScenarios((prev) => {
      if (prev.length <= 1) return prev;
      return prev.filter((s) => s.id !== id);
    });
    setOpenIds((prev) => {
      const copy = new Set(prev);
      copy.delete(id);
      return copy;
    });
    setResults((prev) => prev.filter((r) => r.scenarioId !== id));
  };

  const handleReset = () => {
    const first = createEmptyScenario(0);
    setScenarios([first]);
    setOpenIds(new Set([first.id]));
    setResults([]);
    setActiveResultId('');
    setScenariosPanelOpen(true);
  };

  const handleCalculate = async () => {
    const ready = scenarios.filter(isScenarioReady);
    if (ready.length === 0) {
      toast.error('Complete al menos un cálculo (marca, modelo y rango de horas)');
      return;
    }

    setIsCalculating(true);
    setResults([]);
    try {
      const computed: ProyectorScenarioResult[] = [];
      for (let i = 0; i < ready.length; i += 1) {
        const draft = ready[i];
        const quote = await calculateMutation.mutateAsync(toProjectInput(draft));
        computed.push({
          scenarioId: draft.id,
          index: i,
          label: scenarioLabel(i, draft.brand, draft.model),
          quote,
          travelTimeHours: draft.travelTime,
        });
      }
      setResults(computed);
      setActiveResultId(computed[0]?.scenarioId ?? '');
      setScenariosPanelOpen(false);
      toast.success(
        computed.length === 1
          ? 'Cálculo listo'
          : `${computed.length} cálculos listos`
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'No se pudo calcular el proyecto');
    } finally {
      setIsCalculating(false);
    }
  };

  const handleGeneratePdf = async () => {
    if (results.length === 0 || isGeneratingPdf) return;
    setIsGeneratingPdf(true);
    try {
      await downloadProjectMttosMultiQuotePdf(
        results.map((r) => ({
          quote: r.quote,
          travelTimeHours: r.travelTimeHours,
          projectMeta: {
            horaInicio: r.quote.horaInicio,
            horaFinal: r.quote.horaFinal,
            cantidadMaquinas: r.quote.cantidadMaquinas,
            primerasIncluidas: r.quote.primerasIncluidas,
            scenarioLabel: r.label,
            scenarioIndex: r.index + 1,
            scenarioTotal: results.length,
          },
        }))
      );
      toast.success(
        results.length === 1
          ? 'PDF generado correctamente'
          : `PDF con ${results.length} cálculos generado`
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'No se pudo generar el PDF');
    } finally {
      setIsGeneratingPdf(false);
    }
  };

  return (
    <div className="flex flex-col gap-4 -mx-6 -mb-6 min-h-[calc(100vh-8rem)] p-4 md:p-5 pt-6">
      <Collapsible open={scenariosPanelOpen} onOpenChange={setScenariosPanelOpen}>
        <SectionFrame variant="filters" chipLabel="Cálculos" className="px-5 py-4 shadow-sm">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <CollapsibleTrigger asChild>
              <button
                type="button"
                className="flex items-center gap-2 text-left rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#cf1b22]/40"
                aria-expanded={scenariosPanelOpen}
                aria-label={
                  scenariosPanelOpen
                    ? 'Contraer configuración de cálculos'
                    : 'Expandir configuración de cálculos'
                }
              >
                <div className="w-8 h-8 rounded-lg bg-[#cf1b22] flex items-center justify-center shrink-0">
                  <Layers className="w-4 h-4 text-white" />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <h2 className="text-sm font-semibold text-foreground">Proyector Mttos</h2>
                    <ChevronDown
                      className={cn(
                        'h-4 w-4 text-muted-foreground transition-transform duration-200',
                        scenariosPanelOpen && 'rotate-180'
                      )}
                      aria-hidden
                    />
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {scenariosPanelOpen
                      ? `Hasta ${PROYECTOR_MAX_SCENARIOS} cálculos (marca/modelo distintos). Contraer para ver el detalle abajo.`
                      : `${readyCount}/${scenarios.length} listos · pulse para editar o agregar cálculos`}
                  </p>
                </div>
              </button>
            </CollapsibleTrigger>

            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-8 text-xs border-[#cf1b22]/30 text-[#cf1b22] hover:bg-[#cf1b22]/5"
                asChild
              >
                <a
                  href={GOOGLE_MAPS_TRAVEL_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="Abrir Google Maps"
                >
                  <MapPin className="w-3 h-3 mr-1" />
                  Google Maps
                  <ExternalLink className="w-3 h-3 ml-1 opacity-70" />
                </a>
              </Button>
              <Badge variant="secondary" className="text-[10px]">
                {readyCount}/{scenarios.length} listos · máx. {PROYECTOR_MAX_SCENARIOS}
              </Badge>
              {!scenariosPanelOpen ? (
                <>
                  <Button
                    type="button"
                    className="h-8 text-xs font-semibold bg-[#cf1b22] hover:bg-[#a51519] text-white"
                    disabled={isCalculating || readyCount === 0}
                    onClick={() => void handleCalculate()}
                  >
                    <Wrench className="w-3.5 h-3.5 mr-1" />
                    {isCalculating
                      ? 'Calculando…'
                      : readyCount <= 1
                        ? 'Calcular'
                        : `Calcular ${readyCount}`}
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-8 px-2.5"
                    onClick={handleReset}
                    disabled={isCalculating}
                    aria-label="Reiniciar"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                  </Button>
                </>
              ) : null}
            </div>
          </div>

          <CollapsibleContent className="space-y-3 pt-3 data-[state=closed]:animate-none">
            <div className="space-y-2 max-h-[min(42vh,22rem)] overflow-y-auto pr-1">
              {scenarios.map((scenario, index) => (
                <ProyectorMttosScenarioCard
                  key={scenario.id}
                  index={index}
                  scenario={scenario}
                  marcas={marcas}
                  open={openIds.size === 0 ? index === 0 : openIds.has(scenario.id)}
                  canRemove={scenarios.length > 1}
                  onOpenChange={(open) => setScenarioOpen(scenario.id, open)}
                  onChange={(next) => updateScenario(scenario.id, next)}
                  onRemove={() => handleRemoveScenario(scenario.id)}
                />
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-9 text-xs"
                disabled={scenarios.length >= PROYECTOR_MAX_SCENARIOS || isCalculating}
                onClick={handleAddScenario}
              >
                <Plus className="w-3.5 h-3.5 mr-1.5" />
                Agregar cálculo
              </Button>
              <Button
                type="button"
                className="h-9 text-sm font-semibold bg-[#cf1b22] hover:bg-[#a51519] text-white"
                disabled={isCalculating || readyCount === 0}
                onClick={() => void handleCalculate()}
              >
                <Wrench className="w-4 h-4 mr-1.5" />
                {isCalculating
                  ? 'Calculando…'
                  : readyCount <= 1
                    ? 'Calcular'
                    : `Calcular ${readyCount}`}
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
          </CollapsibleContent>
        </SectionFrame>
      </Collapsible>

      <div className="flex flex-1 gap-4 min-h-0">
        <main className="flex-1 overflow-y-auto space-y-4 min-w-0">
          <AnimatePresence mode="wait">
            {isCalculating ? (
              <SectionFrame variant="catalog" chipLabel="Detalle" className="p-5 space-y-3">
                <Skeleton className="h-8 w-48" />
                {['sk-1', 'sk-2', 'sk-3', 'sk-4'].map((id) => (
                  <Skeleton key={id} className="h-4 w-full" />
                ))}
              </SectionFrame>
            ) : null}

            {!isCalculating && results.length > 0 && activeResult ? (
              <motion.div
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                className="space-y-3"
              >
                {results.length > 1 ? (
                  <Tabs
                    value={activeResult.scenarioId}
                    onValueChange={setActiveResultId}
                  >
                    <TabsList className="h-auto flex-wrap gap-1 mb-1">
                      {results.map((r) => (
                        <TabsTrigger key={r.scenarioId} value={r.scenarioId} className="text-xs">
                          {r.label}
                          <Badge variant="secondary" className="ml-1.5 text-[10px]">
                            {r.quote.activities.length} act.
                          </Badge>
                        </TabsTrigger>
                      ))}
                    </TabsList>
                    {results.map((r) => (
                      <TabsContent key={r.scenarioId} value={r.scenarioId} className="mt-0">
                        <ProyectorMttosResultPanel quote={r.quote} label={r.label} />
                      </TabsContent>
                    ))}
                  </Tabs>
                ) : (
                  <ProyectorMttosResultPanel
                    quote={activeResult.quote}
                    label={activeResult.label}
                  />
                )}
              </motion.div>
            ) : null}

            {!isCalculating && results.length === 0 ? (
              <SectionFrame variant="muted" chipLabel="Pendiente" className="py-16 px-5">
                <div className="flex flex-col items-center justify-center text-center">
                  <Layers className="w-10 h-10 text-[#475569]/60 mb-3" />
                  <h3 className="font-semibold text-foreground mb-1">Sin cálculo aún</h3>
                  <p className="text-sm text-muted-foreground max-w-md">
                    Configure uno o varios cálculos (máx. {PROYECTOR_MAX_SCENARIOS}), cada uno
                    con su marca, modelo y rango. Expanda solo el panel que esté editando y
                    pulse Calcular. Tras calcular, el bloque de configuración se contrae para
                    ver actividades, consumibles y fluidos; puede expandirlo de nuevo cuando
                    quiera.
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
              {activeResult && totals ? (
                <div>
                  <div className="pb-3">
                    <h3 className="text-sm font-semibold flex items-center gap-2 text-foreground">
                      <FileText className="w-4 h-4 text-[#d97706]" />
                      Resumen de Costos
                    </h3>
                    <p className="text-[11px] text-muted-foreground mt-1">
                      {results.length > 1
                        ? `${results.length} cálculos · vista: ${activeResult.label}`
                        : `${activeResult.quote.horaInicio.toLocaleString('es-CO')} → ${activeResult.quote.horaFinal.toLocaleString('es-CO')} h · ${activeResult.quote.cantidadMaquinas} máq.`}
                    </p>
                  </div>

                  {results.length > 1 ? (
                    <div className="space-y-2 mb-3 rounded-md border bg-muted/20 p-2.5">
                      <p className="text-[11px] font-medium text-muted-foreground uppercase">
                        Por cálculo (MO)
                      </p>
                      {results.map((r) => (
                        <div key={r.scenarioId} className="flex justify-between gap-2 text-xs">
                          <span className="truncate text-muted-foreground">{r.label}</span>
                          <span className="tabular-nums font-medium shrink-0">
                            {formatCOP(r.quote.costs.labor)}
                          </span>
                        </div>
                      ))}
                    </div>
                  ) : null}

                  <div className="space-y-2.5 mb-4">
                    {[
                      {
                        label: results.length > 1 ? 'Mano de obra (suma)' : 'Mano de Obra',
                        value: results.length > 1 ? totals.labor : activeResult.quote.costs.labor,
                        hint:
                          results.length > 1
                            ? `${totals.laborHours.toFixed(2)} h total`
                            : `${activeResult.quote.laborHoursTotal.toFixed(2)} h × ${formatCOP(activeResult.quote.laborRate)}`,
                      },
                      {
                        label: results.length > 1 ? 'Viaje (suma)' : 'Viaje',
                        value:
                          results.length > 1 ? totals.travel : activeResult.quote.costs.travel,
                      },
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
                        {formatCOP(
                          results.length > 1 ? totals.subtotal : activeResult.quote.costs.subtotal
                        )}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-sm text-muted-foreground">IVA (19%)</span>
                      <span className="text-sm font-semibold tabular-nums">
                        {formatCOP(
                          results.length > 1 ? totals.vat : activeResult.quote.costs.vat
                        )}
                      </span>
                    </div>
                  </div>
                  <div className="flex justify-between py-2 px-3 rounded-lg bg-[#d97706]/10 border border-[#d97706]/30 mb-5">
                    <span className="text-sm font-bold text-[#b45309]">
                      {results.length > 1 ? 'TOTAL (suma)' : 'TOTAL'}
                    </span>
                    <span className="text-base font-extrabold text-[#b45309] tabular-nums">
                      {formatCOP(
                        results.length > 1 ? totals.total : activeResult.quote.costs.total
                      )}
                    </span>
                  </div>
                  <Button
                    type="button"
                    className="w-full h-9 bg-[#cf1b22] hover:bg-[#a51519] text-white"
                    disabled={isGeneratingPdf}
                    onClick={() => void handleGeneratePdf()}
                  >
                    <FileText className="w-4 h-4 mr-2" />
                    {isGeneratingPdf
                      ? 'Generando PDF…'
                      : results.length > 1
                        ? `PDF (${results.length} cálculos)`
                        : 'Generar PDF'}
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
