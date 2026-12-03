'use client';

import { useMemo } from 'react';
import { ChevronDown, Trash2 } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '@/components/ui/collapsible';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useCalculadoraModelos } from '@/hooks/use-calculadora';
import {
  countIntervalFrequenciesInRange,
  getHoraFinalOptions,
  getHoraInicioOptions,
} from '@/lib/proyecto-mttos/project-frequency';
import { FRECUENCIA_LABELS } from '@/lib/maintenance-frequency';
import {
  isScenarioReady,
  scenarioLabel,
  type ProyectorScenarioDraft,
} from '@/lib/proyecto-mttos/scenario';
import { cn } from '@/lib/utils';

const HORA_INICIO_OPTIONS = getHoraInicioOptions();
const HORA_FINAL_OPTIONS = getHoraFinalOptions();

interface ProyectorMttosScenarioCardProps {
  readonly index: number;
  readonly scenario: ProyectorScenarioDraft;
  readonly marcas: string[];
  readonly open: boolean;
  readonly canRemove: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly onChange: (next: ProyectorScenarioDraft) => void;
  readonly onRemove: () => void;
}

export function ProyectorMttosScenarioCard({
  index,
  scenario,
  marcas,
  open,
  canRemove,
  onOpenChange,
  onChange,
  onRemove,
}: ProyectorMttosScenarioCardProps) {
  const { data: modelos = [] } = useCalculadoraModelos(scenario.brand);
  const previewOcc = useMemo(
    () => countIntervalFrequenciesInRange(scenario.horaInicio, scenario.horaFinal),
    [scenario.horaInicio, scenario.horaFinal]
  );
  const ready = isScenarioReady(scenario);
  const title = scenarioLabel(index, scenario.brand, scenario.model);

  const patch = (partial: Partial<ProyectorScenarioDraft>) => {
    onChange({ ...scenario, ...partial });
  };

  return (
    <Collapsible open={open} onOpenChange={onOpenChange}>
      <div
        className={cn(
          'rounded-lg border bg-white overflow-hidden',
          ready ? 'border-border' : 'border-dashed border-muted-foreground/30'
        )}
      >
        <div className="flex items-center gap-2 px-3 py-2 bg-muted/30">
          <CollapsibleTrigger asChild>
            <button
              type="button"
              className="flex flex-1 items-center gap-2 text-left min-w-0"
              aria-label={`Expandir o contraer ${title}`}
            >
              <ChevronDown
                className={cn(
                  'h-4 w-4 shrink-0 text-muted-foreground transition-transform',
                  open ? 'rotate-0' : '-rotate-90'
                )}
              />
              <div className="min-w-0">
                <p className="text-sm font-semibold truncate">{title}</p>
                <p className="text-[11px] text-muted-foreground truncate">
                  {scenario.horaInicio.toLocaleString('es-CO')} →{' '}
                  {scenario.horaFinal.toLocaleString('es-CO')} h · {scenario.cantidad} máq.
                  {previewOcc.length > 0
                    ? ` · ${previewOcc.map((o) => `${o.frecuencia}×${o.ocurrencias}`).join(' · ')}`
                    : ''}
                </p>
              </div>
              <Badge
                variant="outline"
                className={cn(
                  'ml-auto shrink-0 text-[10px]',
                  ready
                    ? 'border-emerald-200 text-emerald-700 bg-emerald-50'
                    : 'border-amber-200 text-amber-800 bg-amber-50'
                )}
              >
                {ready ? 'Listo' : 'Incompleto'}
              </Badge>
            </button>
          </CollapsibleTrigger>
          {canRemove ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="h-8 w-8 p-0 text-muted-foreground hover:text-destructive"
              onClick={onRemove}
              aria-label={`Eliminar ${title}`}
            >
              <Trash2 className="h-3.5 w-3.5" />
            </Button>
          ) : null}
        </div>

        <CollapsibleContent>
          <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-7 gap-3 p-3 border-t">
            <div className="space-y-1.5">
              <Label className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
                Marca
              </Label>
              <Select
                value={scenario.brand || undefined}
                onValueChange={(v) => patch({ brand: v, model: '' })}
              >
                <SelectTrigger className="h-9 text-sm">
                  <SelectValue placeholder="Marca…" />
                </SelectTrigger>
                <SelectContent>
                  {marcas.map((b) => (
                    <SelectItem key={b} value={b}>
                      {b}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
                Modelo
              </Label>
              <Select
                value={scenario.model || undefined}
                onValueChange={(v) => patch({ model: v })}
                disabled={!scenario.brand}
              >
                <SelectTrigger className="h-9 text-sm">
                  <SelectValue
                    placeholder={scenario.brand ? 'Modelo…' : 'Marca primero'}
                  />
                </SelectTrigger>
                <SelectContent>
                  {modelos.map((m: string) => (
                    <SelectItem key={m} value={m}>
                      {m}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
                Hora inicio
              </Label>
              <Select
                value={String(scenario.horaInicio)}
                onValueChange={(v) => patch({ horaInicio: Number(v) })}
              >
                <SelectTrigger className="h-9 text-sm">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="max-h-64">
                  {HORA_INICIO_OPTIONS.map((h) => (
                    <SelectItem key={`ini-${scenario.id}-${h}`} value={String(h)}>
                      {h.toLocaleString('es-CO')} h
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center gap-1 min-h-4 flex-wrap">
                <Label className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
                  Hora final
                </Label>
                {previewOcc.slice(0, 2).map((o) => (
                  <Badge
                    key={o.frecuencia}
                    variant="outline"
                    title={`${FRECUENCIA_LABELS[o.frecuencia]} × ${o.ocurrencias}`}
                    className="h-4 px-1.5 text-[9px] border-[#cf1b22]/30 text-[#cf1b22]"
                  >
                    {o.frecuencia}×{o.ocurrencias}
                  </Badge>
                ))}
              </div>
              <Select
                value={String(scenario.horaFinal)}
                onValueChange={(v) => patch({ horaFinal: Number(v) })}
              >
                <SelectTrigger className="h-9 text-sm">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="max-h-64">
                  {HORA_FINAL_OPTIONS.filter((h) => h > scenario.horaInicio).map((h) => (
                    <SelectItem key={`fin-${scenario.id}-${h}`} value={String(h)}>
                      {h.toLocaleString('es-CO')} h
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
                Cantidad
              </Label>
              <Input
                type="number"
                min={1}
                max={999}
                className="h-9 text-sm"
                value={scenario.cantidad}
                onChange={(e) => patch({ cantidad: Math.max(1, Number(e.target.value) || 1) })}
              />
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
                Km trayecto
              </Label>
              <Input
                type="number"
                min={0}
                className="h-9 text-sm"
                value={scenario.kilometers}
                onChange={(e) =>
                  patch({ kilometers: Math.max(0, Number(e.target.value) || 0) })
                }
              />
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
                Tiempo viaje (h)
              </Label>
              <Input
                type="number"
                min={0}
                step={0.5}
                className="h-9 text-sm"
                value={scenario.travelTime}
                onChange={(e) =>
                  patch({ travelTime: Math.max(0, Number(e.target.value) || 0) })
                }
              />
            </div>
          </div>
        </CollapsibleContent>
      </div>
    </Collapsible>
  );
}
