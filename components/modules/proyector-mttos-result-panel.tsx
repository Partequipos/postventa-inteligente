'use client';

import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { SectionFrame } from '@/components/ui/section-frame';
import { FRECUENCIA_LABELS } from '@/lib/maintenance-frequency';
import type { ProjectMttosQuoteResult } from '@/types/database';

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

interface ProyectorMttosResultPanelProps {
  readonly quote: ProjectMttosQuoteResult;
  readonly label: string;
}

export function ProyectorMttosResultPanel({
  quote,
  label,
}: ProyectorMttosResultPanelProps) {
  return (
    <div className="space-y-4">
      <SectionFrame variant="equipment" chipLabel="Alcance" className="p-4 pr-24">
        <div className="flex flex-wrap gap-4 text-sm">
          <div>
            <p className="text-[11px] uppercase text-muted-foreground tracking-wide">Cálculo</p>
            <p className="font-semibold">{label}</p>
          </div>
          <div>
            <p className="text-[11px] uppercase text-muted-foreground tracking-wide">Equipo</p>
            <p className="font-semibold">
              {quote.brand} {quote.model}
            </p>
          </div>
          <div>
            <p className="text-[11px] uppercase text-muted-foreground tracking-wide">Rango</p>
            <p className="font-semibold tabular-nums">
              {quote.horaInicio.toLocaleString('es-CO')} →{' '}
              {quote.horaFinal.toLocaleString('es-CO')} h
            </p>
          </div>
          <div>
            <p className="text-[11px] uppercase text-muted-foreground tracking-wide">Máquinas</p>
            <p className="font-semibold tabular-nums">{quote.cantidadMaquinas}</p>
          </div>
          <div className="flex-1 min-w-[12rem]">
            <p className="text-[11px] uppercase text-muted-foreground tracking-wide mb-1">
              Frecuencias intervalo
            </p>
            <div className="flex flex-wrap gap-1">
              {quote.frecuenciaOcurrencias.length === 0 ? (
                <span className="text-xs text-muted-foreground">Sin hitos en el rango</span>
              ) : (
                quote.frecuenciaOcurrencias.map((o) => (
                  <Badge key={o.frecuencia} variant="secondary" className="text-[10px]">
                    {FRECUENCIA_LABELS[o.frecuencia as 250 | 1000 | 2000 | 4000 | 5000] ??
                      `${o.frecuencia} h`}{' '}
                    × {o.ocurrencias}
                  </Badge>
                ))
              )}
            </div>
          </div>
        </div>
      </SectionFrame>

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
                {quote.activities.length}
              </Badge>
            </TabsTrigger>
            <TabsTrigger
              value="fluids"
              className="text-sm data-[state=active]:bg-[#16a34a] data-[state=active]:text-white"
            >
              Fluidos
              <Badge variant="secondary" className="ml-1.5 text-xs font-normal">
                {quote.fluids.length}
              </Badge>
            </TabsTrigger>
            <TabsTrigger
              value="consumables"
              className="text-sm data-[state=active]:bg-[#16a34a] data-[state=active]:text-white"
            >
              Consumibles
              <Badge variant="secondary" className="ml-1.5 text-xs font-normal">
                {quote.consumables.length}
              </Badge>
            </TabsTrigger>
            <TabsTrigger
              value="parts"
              className="text-sm data-[state=active]:bg-[#16a34a] data-[state=active]:text-white"
            >
              Repuestos
              <Badge variant="secondary" className="ml-1.5 text-xs font-normal">
                {quote.parts.length}
              </Badge>
            </TabsTrigger>
          </TabsList>

          <TabsContent value="activities" className="mt-0">
            <div className="overflow-x-auto">
              {quote.activities.length === 0 ? (
                <p className="text-sm text-muted-foreground py-6 text-center">
                  No hay actividades de mano de obra para este rango.
                </p>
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
                    {quote.activities.map((act) => (
                      <TableRow key={act.id}>
                        <TableCell className="text-sm text-right tabular-nums">
                          {act.frecuenciaHoras ?? '—'}
                        </TableCell>
                        <TableCell className="font-medium text-sm">{act.activity}</TableCell>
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
                          ({quote.cantidadMaquinas} máq. · Sum tiempo ×{' '}
                          {formatCOP(quote.laborRate)}/h)
                        </span>
                      </TableCell>
                      <TableCell className="text-right font-semibold tabular-nums">
                        {quote.laborHoursTotal.toFixed(2)}
                      </TableCell>
                      <TableCell className="text-right font-bold tabular-nums">
                        {formatCOP(quote.costs.labor)}
                      </TableCell>
                    </TableRow>
                  </TableBody>
                </Table>
              )}
            </div>
          </TabsContent>

          <TabsContent value="fluids" className="mt-0">
            <InsumoTable emptyLabel="Fluido" rows={quote.fluids} showAceite />
          </TabsContent>
          <TabsContent value="consumables" className="mt-0">
            <InsumoTable emptyLabel="Consumible" rows={quote.consumables} />
          </TabsContent>
          <TabsContent value="parts" className="mt-0">
            <div className="overflow-x-auto">
              {quote.parts.length === 0 ? (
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
                    {quote.parts.map((p, i) => (
                      <TableRow key={`${p.sapCode}-${i}`}>
                        <TableCell className="text-right tabular-nums text-sm">
                          {p.frecuenciaHoras ?? '—'}
                        </TableCell>
                        <TableCell>
                          <code className="text-xs bg-muted px-1.5 py-0.5 rounded font-mono">
                            {p.sapCode}
                          </code>
                        </TableCell>
                        <TableCell className="font-medium text-sm">{p.description}</TableCell>
                        <TableCell className="text-right tabular-nums">{p.quantity}</TableCell>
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
