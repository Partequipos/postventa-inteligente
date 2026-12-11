'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';
import { ChevronLeft, ChevronRight, Loader2, Sparkles } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import { Textarea } from '@/components/ui/textarea';
import { useEncuestaOportunidades, useSubmitEncuestaNps } from '@/hooks/use-encuestas';
import { PARTEQUIPOS_LOGO_URL } from '@/lib/brand';
import {
  ATENCION_FACTORES,
  emptyNpsSurveyForm,
  inferServicioFromOportunidad,
  isSinCuestionarioNps,
  LIKERT_OPCIONES,
  matchSedeFromText,
  NPS_ENCARGADO_AREA,
  NPS_RESULTADO_OPTIONS,
  NPS_SEDES,
  NPS_SERVICIOS,
  observacionDefaultPorResultado,
  PORQUE_NO_RESUELTO_OPCIONES,
  TIEMPO_COTIZACION_OPCIONES,
  validateNpsNoContesta,
  validateNpsSurveyForm,
  type LikertOpcion,
  type NpsResultadoContacto,
  type NpsSurveyFormValues,
  type NpsSurveySubmitPayload,
} from '@/lib/encuestas/nps-survey';
import type { EncuestaOportunidad } from '@/types/database';
import { cn } from '@/lib/utils';

const WIZARD_STEPS = ['intro', 'datos', 'servicio', 'atencion', 'nps', 'cierre'] as const;
type WizardStep = (typeof WIZARD_STEPS)[number];

const STEP_LABELS: Record<WizardStep, string> = {
  intro: 'Inicio',
  datos: 'Datos',
  servicio: 'Servicio',
  atencion: 'Atención',
  nps: 'NPS',
  cierre: 'Cierre',
};

const ATENCION_LABELS: Record<string, string> = {
  '1': '1 — Mala',
  '2': '2 — Regular',
  '3': '3 — Aceptable',
  '4': '4 — Buena',
  '5': '5 — Sobresaliente',
};

export interface EncuestaNpsWizardProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  oportunidad?: EncuestaOportunidad | null;
  surveyorEmail?: string;
}

function todayEsCo(): string {
  return new Date().toLocaleDateString('es-CO', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

function stepIndex(step: WizardStep): number {
  return WIZARD_STEPS.indexOf(step);
}

function applyOportunidadToForm(
  base: NpsSurveyFormValues,
  opp: EncuestaOportunidad
): NpsSurveyFormValues {
  return {
    ...base,
    cliente: opp.cliente ?? '',
    ott: opp.ott ?? '',
    sede: matchSedeFromText(opp.sede) || base.sede,
    servicio: inferServicioFromOportunidad(opp.tipo_servicio) || base.servicio,
    encargadoArea: NPS_ENCARGADO_AREA,
  };
}

function validateStep(
  step: WizardStep,
  values: NpsSurveyFormValues,
  oportunidadId: string | null
): string[] {
  if (step === 'intro') {
    if (!oportunidadId && !values.ott.trim()) {
      return ['Seleccione una encuesta disponible para continuar.'];
    }
    return [];
  }
  if (step === 'cierre') {
    if (!values.resultadoContacto) {
      return [
        'Seleccione la observación: Encuestado, no atiende el teléfono o no quiere responder.',
      ];
    }
    if (values.resultadoContacto === 'encuestado') {
      return validateNpsSurveyForm({
        ...values,
        resultadoContacto: 'encuestado',
        observacionCierre: values.observacionCierre || 'Encuestado',
      });
    }
    return validateNpsNoContesta(values);
  }
  if (step === 'datos') {
    const errs: string[] = [];
    if (!values.sede) errs.push('Seleccione la sede.');
    if (!values.cliente.trim()) errs.push('Indique el cliente.');
    if (!values.personaEncuestada.trim()) errs.push('Indique la persona encuestada.');
    if (!values.ott.trim()) errs.push('Indique la OTT.');
    if (!values.servicio) errs.push('Seleccione el servicio.');
    if (values.encargadoArea !== NPS_ENCARGADO_AREA) {
      errs.push('Confirme el encargado de área.');
    }
    return errs;
  }
  if (step === 'servicio') {
    if (!values.servicioEnInstalaciones) {
      return ['Indique si el servicio fue en instalaciones.'];
    }
    if (values.servicioEnInstalaciones === 'Sí') {
      const e: string[] = [];
      if (!values.califComportamientosEpp) e.push('Califique comportamientos EPP.');
      if (!values.usoEppAcorde) e.push('Califique el uso de EPP.');
      return e;
    }
    const e: string[] = [];
    if (!values.tiempoRespuestaCotizacion) e.push('Tiempo de cotización requerido.');
    if (!values.solicitudResuelta) e.push('Indique si la solicitud fue resuelta.');
    if (values.solicitudResuelta === 'Sí' && !values.tiempoSolucionOportuno) {
      e.push('Indique si el tiempo fue oportuno.');
    }
    if (values.solicitudResuelta === 'No') {
      if (!values.porqueNoResuelto) e.push('Indique por qué no fue resuelta.');
      if (values.porqueNoResuelto.startsWith('d)') && !values.otraAbierta.trim()) {
        e.push('Complete el campo abierto.');
      }
    }
    return e;
  }
  if (step === 'atencion') {
    const e: string[] = [];
    if (!values.califAtencionTecnico) e.push('Califique la atención.');
    const n = Number(values.califAtencionTecnico);
    if (values.califAtencionTecnico && n < 4) {
      if (values.atencionFactores.length === 0 && !values.porqueAtencionMenor4.trim()) {
        e.push('Seleccione factores o explique (nota menor a 4).');
      }
    }
    if (!values.porqueAtencionTecnico.trim()) {
      e.push('Transcriba el comentario del cliente.');
    }
    return e;
  }
  if (step === 'nps') {
    const errs: string[] = [];
    if (values.nps == null || values.nps < 0 || values.nps > 10) {
      errs.push('Seleccione la puntuación NPS (0 a 10).');
    }
    if (!values.porqueNps.trim()) {
      errs.push('El motivo de la puntuación NPS es obligatorio.');
    } else if ((values.nps ?? -1) < 7 && values.porqueNps.trim().length < 8) {
      errs.push('Para NPS menor a 7, amplíe el motivo de la puntuación.');
    }
    return errs;
  }
  return [];
}

function FieldBlock({
  label,
  children,
}: Readonly<{ label: string; children: React.ReactNode }>) {
  return (
    <div className="space-y-2">
      <Label className="text-sm font-medium leading-snug">{label}</Label>
      {children}
    </div>
  );
}

function LikertField({
  label,
  value,
  onChange,
}: Readonly<{
  label: string;
  value: LikertOpcion | '';
  onChange: (v: LikertOpcion) => void;
}>) {
  return (
    <FieldBlock label={label}>
      <RadioGroup
        value={value}
        onValueChange={(v) => onChange(v as LikertOpcion)}
        className="space-y-2"
      >
        {LIKERT_OPCIONES.map((opt) => (
          <label
            key={opt}
            className="flex items-start gap-2 rounded-md border border-transparent px-2 py-1.5 hover:bg-muted/50 cursor-pointer"
          >
            <RadioGroupItem value={opt} className="mt-0.5" />
            <span className="text-sm leading-snug">{opt}</span>
          </label>
        ))}
      </RadioGroup>
    </FieldBlock>
  );
}

function StepProgress({ step }: Readonly<{ step: WizardStep }>) {
  const current = stepIndex(step);
  return (
    <p className="text-[11px] text-muted-foreground mb-1">
      Paso {current + 1} de {WIZARD_STEPS.length} · {STEP_LABELS[step]}
    </p>
  );
}

export function EncuestaNpsWizard({
  open,
  onOpenChange,
  oportunidad,
  surveyorEmail = '',
}: EncuestaNpsWizardProps) {
  const submit = useSubmitEncuestaNps();
  const { data: disponiblesData, isLoading: loadingDisponibles } = useEncuestaOportunidades({
    estados: ['disponible', 'no_contesta'],
    page: 1,
    pageSize: 150,
  });
  const disponibles = useMemo(() => {
    const rows = disponiblesData?.rows ?? [];
    return [...rows].sort((a, b) => {
      if (a.estado === b.estado) {
        return a.cliente.localeCompare(b.cliente, 'es');
      }
      if (a.estado === 'disponible') return -1;
      if (b.estado === 'disponible') return 1;
      return a.estado.localeCompare(b.estado, 'es');
    });
  }, [disponiblesData?.rows]);

  const [step, setStep] = useState<WizardStep>('intro');
  const [values, setValues] = useState<NpsSurveyFormValues>(emptyNpsSurveyForm());
  const [oportunidadId, setOportunidadId] = useState<string | null>(null);
  const [selectedOpp, setSelectedOpp] = useState<EncuestaOportunidad | null>(null);

  const reset = useCallback(() => {
    setStep('intro');
    setValues(emptyNpsSurveyForm());
    setOportunidadId(null);
    setSelectedOpp(null);
  }, []);

  useEffect(() => {
    if (!open) return;
    const base = emptyNpsSurveyForm();
    if (oportunidad) {
      const filled = applyOportunidadToForm(base, oportunidad);
      setValues(filled);
      setOportunidadId(oportunidad.id);
      setSelectedOpp(oportunidad);
    } else {
      setValues(base);
      setOportunidadId(null);
      setSelectedOpp(null);
    }
    setStep('intro');
  }, [open, oportunidad]);

  const patch = useCallback((partial: Partial<NpsSurveyFormValues>) => {
    setValues((prev) => ({ ...prev, ...partial }));
  }, []);

  const selectDisponible = (oppId: string) => {
    const opp = disponibles.find((r: EncuestaOportunidad) => r.id === oppId) ?? null;
    if (!opp) return;
    setSelectedOpp(opp);
    setOportunidadId(opp.id);
    setValues((prev) => applyOportunidadToForm(prev, opp));
  };

  const toggleFactor = (factor: string) => {
    setValues((prev) => {
      const has = prev.atencionFactores.includes(factor);
      return {
        ...prev,
        atencionFactores: has
          ? prev.atencionFactores.filter((f) => f !== factor)
          : [...prev.atencionFactores, factor],
      };
    });
  };

  const goNext = () => {
    const errs = validateStep(step, values, oportunidadId);
    if (errs.length > 0) {
      toast.error(errs[0]);
      return;
    }
    if (step === 'intro') {
      setValues((prev) => ({
        ...prev,
        resultadoContacto: 'encuestado',
        observacionCierre: 'Encuestado',
        encargadoArea: NPS_ENCARGADO_AREA,
      }));
    }
    const idx = stepIndex(step);
    if (idx < WIZARD_STEPS.length - 1) {
      setStep(WIZARD_STEPS[idx + 1]);
    }
  };

  const goBack = () => {
    const idx = stepIndex(step);
    if (idx > 0) setStep(WIZARD_STEPS[idx - 1]);
  };

  const handleSubmit = async (forced?: NpsResultadoContacto) => {
    const resultado = forced ?? values.resultadoContacto;
    const nextValues: NpsSurveyFormValues = {
      ...values,
      resultadoContacto: resultado,
      observacionCierre:
        values.observacionCierre.trim() || observacionDefaultPorResultado(resultado),
      encargadoArea: values.encargadoArea || NPS_ENCARGADO_AREA,
    };

    const errs = validateNpsSurveyForm(nextValues);
    if (errs.length > 0) {
      toast.error(errs[0]);
      return;
    }
    if (!oportunidadId && !nextValues.ott.trim()) {
      toast.error('Seleccione una encuesta disponible.');
      return;
    }

    const payload: NpsSurveySubmitPayload = {
      ...nextValues,
      oportunidadId,
    };

    try {
      const result = await submit.mutateAsync(payload);
      if (isSinCuestionarioNps(nextValues)) {
        toast.success(
          result.message ??
            `Registrado · ID ${result.formsId} · ${observacionDefaultPorResultado(resultado)} (sin correo)`
        );
      } else {
        toast.success(
          `Encuesta registrada · ID ${result.formsId} · NPS ${result.nps ?? '—'} · Encuestado`
        );
      }
      if (result.warning) {
        toast.warning(result.warning);
      }
      onOpenChange(false);
      reset();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'No se pudo enviar la encuesta');
    }
  };

  const npsHint = useMemo(() => {
    if (values.nps == null) return null;
    if (values.nps < 7) return 'Para puntuaciones menores a 7, el motivo debe ser detallado.';
    return null;
  }, [values.nps]);

  const isLast = step === 'cierre';
  const isIntro = step === 'intro';
  const guideOpp = selectedOpp ?? oportunidad ?? null;

  return (
    <Sheet
      open={open}
      onOpenChange={(next) => {
        if (!next) reset();
        onOpenChange(next);
      }}
    >
      <SheetContent side="right" className="w-full sm:max-w-lg flex flex-col p-0 gap-0">
        <SheetHeader className="px-6 pt-5 pb-3 border-b bg-gradient-to-r from-[#cf1b22]/10 to-[#7c3aed]/10 space-y-3">
          <div className="flex items-center gap-3 pr-8">
            {/* eslint-disable-next-line @next/next/no-img-element -- logo CDN externo Partequipos */}
            <img
              src={PARTEQUIPOS_LOGO_URL}
              alt="Partequipos Maquinaria"
              className="h-10 w-auto max-w-[160px] object-contain object-left shrink-0"
            />
            <div className="min-w-0 flex-1">
              <SheetTitle className="text-base font-semibold tracking-wide text-[#cf1b22]">
                ENCUESTA DE SATISFACCIÓN
              </SheetTitle>
              <SheetDescription className="text-xs capitalize">{todayEsCo()}</SheetDescription>
            </div>
          </div>
          {surveyorEmail ? (
            <p className="text-[11px] text-muted-foreground">Encuestador: {surveyorEmail}</p>
          ) : null}
          <GuiaContactoHeader
            oportunidad={guideOpp}
            cliente={values.cliente}
            ott={values.ott}
            sede={values.sede}
            servicio={values.servicio}
          />
        </SheetHeader>

        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
          <StepProgress step={step} />

          {step === 'intro' && (
            <IntroStep
              disponibles={disponibles}
              loadingDisponibles={loadingDisponibles}
              selectedId={oportunidadId}
              onSelect={selectDisponible}
              onStartEncuestado={goNext}
              onRegisterSinCuestionario={(resultado) => {
                if (!oportunidadId) {
                  toast.error('Seleccione primero una encuesta disponible.');
                  return;
                }
                void handleSubmit(resultado);
              }}
              submitting={submit.isPending}
            />
          )}

          {step === 'datos' && (
            <DatosStep values={values} patch={patch} oportunidad={guideOpp} />
          )}

          {step === 'servicio' && <ServicioStep values={values} patch={patch} />}

          {step === 'atencion' && (
            <AtencionStep values={values} patch={patch} toggleFactor={toggleFactor} />
          )}

          {step === 'nps' && <NpsStep values={values} patch={patch} npsHint={npsHint} />}

          {step === 'cierre' && (
            <CierreStep
              values={values}
              patch={patch}
              onSubmit={() => void handleSubmit()}
              submitting={submit.isPending}
            />
          )}
        </div>

        <div className="border-t px-6 py-4 flex items-center justify-between gap-2 bg-background">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={isIntro || submit.isPending}
            onClick={goBack}
            className="gap-1"
          >
            <ChevronLeft className="h-4 w-4" />
            Atrás
          </Button>
          {isLast ? (
            <Button
              type="button"
              size="sm"
              className="bg-[#cf1b22] hover:bg-[#b0161d] gap-1"
              disabled={submit.isPending}
              onClick={() => void handleSubmit()}
            >
              {submit.isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              {isSinCuestionarioNps(values)
                ? 'Guardar sin correo'
                : 'Enviar encuesta'}
            </Button>
          ) : isIntro ? null : (
            <Button
              type="button"
              size="sm"
              className="bg-[#7c3aed] hover:bg-[#6d28d9] gap-1"
              disabled={submit.isPending}
              onClick={goNext}
            >
              Siguiente
              <ChevronRight className="h-4 w-4" />
            </Button>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}

function GuiaContactoHeader({
  oportunidad,
  cliente,
  ott,
  sede,
  servicio,
}: Readonly<{
  oportunidad: EncuestaOportunidad | null;
  cliente: string;
  ott: string;
  sede: string;
  servicio: string;
}>) {
  const items = [
    { label: 'OTT', value: ott || oportunidad?.ott },
    { label: 'Cliente', value: cliente || oportunidad?.cliente },
    { label: 'Sede', value: sede || oportunidad?.sede },
    { label: 'Teléfono', value: oportunidad?.telefono_contacto },
    { label: 'Servicio', value: servicio || oportunidad?.tipo_servicio },
    { label: 'Equipo', value: [oportunidad?.marca, oportunidad?.equipo].filter(Boolean).join(' ') },
  ].filter((i) => (i.value ?? '').toString().trim());

  if (items.length === 0) {
    return (
      <p className="text-[11px] text-muted-foreground rounded-md border border-dashed px-2.5 py-2">
        Seleccione una encuesta disponible para ver aquí la guía de contacto.
      </p>
    );
  }

  return (
    <div className="rounded-md border border-[#cf1b22]/20 bg-white/70 px-2.5 py-2">
      <p className="text-[10px] font-semibold uppercase tracking-wide text-[#cf1b22] mb-1.5">
        Guía para el encuestador
      </p>
      <div className="grid grid-cols-2 gap-x-3 gap-y-1">
        {items.map((item) => (
          <div key={item.label} className="min-w-0">
            <p className="text-[9px] uppercase text-muted-foreground">{item.label}</p>
            <p className="text-[11px] font-medium truncate" title={String(item.value)}>
              {item.value}
            </p>
          </div>
        ))}
      </div>
    </div>
  );
}

function formatOportunidadSelectLabel(opp: EncuestaOportunidad): string {
  const sede = opp.sede ? ` · ${opp.sede}` : '';
  if (opp.estado === 'no_contesta') {
    return `Cliente no contesta · ${opp.ott} · ${opp.cliente}${sede}`;
  }
  return `Disponible · ${opp.ott} · ${opp.cliente}${sede}`;
}

function IntroStep({
  disponibles,
  loadingDisponibles,
  selectedId,
  onSelect,
  onStartEncuestado,
  onRegisterSinCuestionario,
  submitting,
}: Readonly<{
  disponibles: EncuestaOportunidad[];
  loadingDisponibles: boolean;
  selectedId: string | null;
  onSelect: (id: string) => void;
  onStartEncuestado: () => void;
  onRegisterSinCuestionario: (resultado: NpsResultadoContacto) => void;
  submitting: boolean;
}>) {
  const { sinLlamar, yaLlamadasNoContesta } = useMemo(() => {
    const sinLlamarRows: EncuestaOportunidad[] = [];
    const reintentoRows: EncuestaOportunidad[] = [];
    for (const opp of disponibles) {
      if (opp.estado === 'no_contesta') {
        reintentoRows.push(opp);
      } else {
        sinLlamarRows.push(opp);
      }
    }
    return { sinLlamar: sinLlamarRows, yaLlamadasNoContesta: reintentoRows };
  }, [disponibles]);

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground leading-relaxed">
        Elija una encuesta <strong>disponible</strong> (aún no llamada) o una marcada como{' '}
        <strong>Cliente no contesta</strong> (ya llamada; puede reintentar). Confirme los datos
        en el encabezado y registre el resultado del llamado.
      </p>

      <FieldBlock label="Encuesta disponible *">
        <Select
          value={selectedId ?? undefined}
          onValueChange={onSelect}
          disabled={loadingDisponibles || submitting}
        >
          <SelectTrigger>
            <SelectValue
              placeholder={
                loadingDisponibles
                  ? 'Cargando…'
                  : 'Seleccione OTT / cliente'
              }
            />
          </SelectTrigger>
          <SelectContent className="max-h-72">
            {disponibles.length === 0 ? (
              <SelectItem value="__empty" disabled>
                No hay oportunidades disponibles ni pendientes de reintento
              </SelectItem>
            ) : (
              <>
                {sinLlamar.length > 0 ? (
                  <SelectGroup>
                    <SelectLabel className="text-[11px] font-semibold text-emerald-700">
                      Disponibles — aún no llamadas ({sinLlamar.length})
                    </SelectLabel>
                    {sinLlamar.map((opp) => (
                      <SelectItem key={opp.id} value={opp.id}>
                        {formatOportunidadSelectLabel(opp)}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                ) : null}
                {yaLlamadasNoContesta.length > 0 ? (
                  <SelectGroup>
                    <SelectLabel className="text-[11px] font-semibold text-amber-800">
                      Cliente no contesta — ya llamadas · reintento (
                      {yaLlamadasNoContesta.length})
                    </SelectLabel>
                    {yaLlamadasNoContesta.map((opp) => (
                      <SelectItem key={opp.id} value={opp.id}>
                        {formatOportunidadSelectLabel(opp)}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                ) : null}
              </>
            )}
          </SelectContent>
        </Select>
        <p className="text-[11px] text-muted-foreground">
          El listado separa las que aún no se han llamado de las ya registradas como «Cliente
          no contesta» para reintentar.
        </p>
      </FieldBlock>

      <div className="rounded-lg border border-[#7c3aed]/20 bg-[#7c3aed]/5 p-3 text-xs text-muted-foreground">
        <p className="font-medium text-[#7c3aed] mb-1 flex items-center gap-1.5">
          <Sparkles className="h-3.5 w-3.5" />
          ¿Qué es el Net Promoter Score?
        </p>
        <p>
          El Net Promoter Score (NPS) mide la probabilidad de que el cliente recomiende
          Partequipos (0–10). Solo aplica cuando el cliente sí contestó la encuesta.
        </p>
      </div>

      <div className="grid gap-2">
        <Button
          type="button"
          className="w-full bg-[#cf1b22] hover:bg-[#b0161d]"
          disabled={!selectedId || submitting}
          onClick={onStartEncuestado}
        >
          1. Cliente contestó · Empezar encuesta
        </Button>
        <Button
          type="button"
          variant="outline"
          className="w-full border-amber-300 text-amber-800 hover:bg-amber-50"
          disabled={!selectedId || submitting}
          onClick={() => onRegisterSinCuestionario('no_contesta')}
        >
          {submitting ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : null}
          2. Cliente no contesta (no atiende el teléfono)
        </Button>
        <Button
          type="button"
          variant="outline"
          className="w-full border-slate-300 text-slate-700 hover:bg-slate-50"
          disabled={!selectedId || submitting}
          onClick={() => onRegisterSinCuestionario('no_quiere_responder')}
        >
          {submitting ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : null}
          3. Cliente no quiere responder la encuesta
        </Button>
      </div>
    </div>
  );
}

function CierreStep({
  values,
  patch,
  onSubmit,
  submitting,
}: Readonly<{
  values: NpsSurveyFormValues;
  patch: (p: Partial<NpsSurveyFormValues>) => void;
  onSubmit: () => void;
  submitting: boolean;
}>) {
  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">
        Confirme la observación de cierre. Esto define si se envía el correo NPS y cómo queda
        registrada la gestión.
      </p>
      <FieldBlock label="Observación *">
        <RadioGroup
          value={values.resultadoContacto}
          onValueChange={(v) => {
            const resultado = v as NpsResultadoContacto;
            patch({
              resultadoContacto: resultado,
              observacionCierre: observacionDefaultPorResultado(resultado),
            });
          }}
          className="space-y-2"
        >
          {NPS_RESULTADO_OPTIONS.map((opt) => (
            <label
              key={opt.value}
              className={cn(
                'flex flex-col gap-1 rounded-md border px-3 py-2.5 cursor-pointer',
                values.resultadoContacto === opt.value
                  ? 'border-[#cf1b22] bg-[#cf1b22]/5'
                  : 'border-border hover:bg-muted/40'
              )}
            >
              <span className="flex items-center gap-2">
                <RadioGroupItem value={opt.value} />
                <span className="text-sm font-medium">{opt.label}</span>
              </span>
              <span className="text-[11px] text-muted-foreground pl-6">{opt.hint}</span>
            </label>
          ))}
        </RadioGroup>
      </FieldBlock>
      <FieldBlock label="Nota adicional (opcional)">
        <Textarea
          rows={2}
          value={values.observacionCierre}
          onChange={(e) => patch({ observacionCierre: e.target.value })}
          placeholder={observacionDefaultPorResultado(values.resultadoContacto) || 'Observación'}
        />
      </FieldBlock>
      <Button
        type="button"
        className="w-full bg-[#cf1b22] hover:bg-[#b0161d]"
        disabled={submitting || !values.resultadoContacto}
        onClick={onSubmit}
      >
        {submitting ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : null}
        {isSinCuestionarioNps(values) ? 'Guardar sin correo' : 'Enviar encuesta y correo'}
      </Button>
    </div>
  );
}

function DatosStep({
  values,
  patch,
  oportunidad,
}: Readonly<{
  values: NpsSurveyFormValues;
  patch: (p: Partial<NpsSurveyFormValues>) => void;
  oportunidad?: EncuestaOportunidad | null;
}>) {
  return (
    <div className="space-y-4">
      {oportunidad ? (
        <p className="text-xs text-muted-foreground rounded-md bg-muted/40 px-3 py-2">
          Oportunidad <span className="font-mono">{oportunidad.ott}</span> — datos prellenados.
        </p>
      ) : null}

      <FieldBlock label="Sede">
        <Select
          value={values.sede || undefined}
          onValueChange={(v) => patch({ sede: v as typeof values.sede })}
        >
          <SelectTrigger>
            <SelectValue placeholder="Seleccione sede" />
          </SelectTrigger>
          <SelectContent>
            {NPS_SEDES.map((s) => (
              <SelectItem key={s} value={s}>
                {s}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </FieldBlock>

      <FieldBlock label="Cliente">
        <Input value={values.cliente} onChange={(e) => patch({ cliente: e.target.value })} />
      </FieldBlock>

      <FieldBlock label="Persona encuestada">
        <Input
          value={values.personaEncuestada}
          onChange={(e) => patch({ personaEncuestada: e.target.value })}
        />
      </FieldBlock>

      <FieldBlock label="OTT">
        <Input
          value={values.ott}
          onChange={(e) => patch({ ott: e.target.value })}
          className="font-mono"
        />
      </FieldBlock>

      <FieldBlock label="Servicio">
        <Select
          value={values.servicio || undefined}
          onValueChange={(v) => patch({ servicio: v as typeof values.servicio })}
        >
          <SelectTrigger>
            <SelectValue placeholder="Tipo de servicio" />
          </SelectTrigger>
          <SelectContent>
            {NPS_SERVICIOS.map((s) => (
              <SelectItem key={s} value={s}>
                {s}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <p className="text-[11px] text-muted-foreground">
          Diagnóstico incluye cortesía comercial. Garantía: fábrica, alistamiento usada, etc.
        </p>
      </FieldBlock>

      <FieldBlock label="Encargado de área">
        <Select
          value={values.encargadoArea || undefined}
          onValueChange={(v) => patch({ encargadoArea: v as typeof values.encargadoArea })}
        >
          <SelectTrigger>
            <SelectValue placeholder="Seleccione encargado" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={NPS_ENCARGADO_AREA}>{NPS_ENCARGADO_AREA}</SelectItem>
          </SelectContent>
        </Select>
      </FieldBlock>
    </div>
  );
}

function ServicioStep({
  values,
  patch,
}: Readonly<{
  values: NpsSurveyFormValues;
  patch: (p: Partial<NpsSurveyFormValues>) => void;
}>) {
  return (
    <div className="space-y-5">
      <FieldBlock label="¿Se realizó el servicio en sus instalaciones?">
        <RadioGroup
          value={values.servicioEnInstalaciones}
          onValueChange={(v) =>
            patch({
              servicioEnInstalaciones: v as 'Sí' | 'No',
              califComportamientosEpp: '',
              usoEppAcorde: '',
              tiempoRespuestaCotizacion: '',
              solicitudResuelta: '',
              tiempoSolucionOportuno: '',
              porqueNoResuelto: '',
              otraAbierta: '',
            })
          }
          className="flex gap-4"
        >
          {(['Sí', 'No'] as const).map((opt) => (
            <label key={opt} className="flex items-center gap-2 cursor-pointer">
              <RadioGroupItem value={opt} />
              <span className="text-sm">{opt}</span>
            </label>
          ))}
        </RadioGroup>
      </FieldBlock>

      {values.servicioEnInstalaciones === 'Sí' && (
        <>
          <LikertField
            label="Califique comportamientos y procedimientos EPP del personal"
            value={values.califComportamientosEpp}
            onChange={(v) => patch({ califComportamientosEpp: v })}
          />
          <LikertField
            label="¿El uso de EPP fue acorde a los riesgos y de forma permanente?"
            value={values.usoEppAcorde}
            onChange={(v) => patch({ usoEppAcorde: v })}
          />
        </>
      )}

      {values.servicioEnInstalaciones === 'No' && (
        <ServicioNoInstalaciones values={values} patch={patch} />
      )}
    </div>
  );
}

function ServicioNoInstalaciones({
  values,
  patch,
}: Readonly<{
  values: NpsSurveyFormValues;
  patch: (p: Partial<NpsSurveyFormValues>) => void;
}>) {
  return (
    <div className="space-y-4 border-l-2 border-[#7c3aed]/30 pl-4">
      <FieldBlock label="Tiempo de respuesta cotización / servicio">
        <Select
          value={values.tiempoRespuestaCotizacion || undefined}
          onValueChange={(v) =>
            patch({ tiempoRespuestaCotizacion: v as typeof values.tiempoRespuestaCotizacion })
          }
        >
          <SelectTrigger>
            <SelectValue placeholder="Seleccione rango" />
          </SelectTrigger>
          <SelectContent>
            {TIEMPO_COTIZACION_OPCIONES.map((o) => (
              <SelectItem key={o} value={o}>
                {o}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </FieldBlock>

      <FieldBlock label="¿Su solicitud fue resuelta?">
        <RadioGroup
          value={values.solicitudResuelta}
          onValueChange={(v) =>
            patch({
              solicitudResuelta: v as 'Sí' | 'No',
              tiempoSolucionOportuno: '',
              porqueNoResuelto: '',
              otraAbierta: '',
            })
          }
          className="flex gap-4"
        >
          {(['Sí', 'No'] as const).map((opt) => (
            <label key={opt} className="flex items-center gap-2 cursor-pointer">
              <RadioGroupItem value={opt} />
              <span className="text-sm">{opt}</span>
            </label>
          ))}
        </RadioGroup>
      </FieldBlock>

      {values.solicitudResuelta === 'Sí' && (
        <FieldBlock label="¿El tiempo para la solución fue oportuno?">
          <RadioGroup
            value={values.tiempoSolucionOportuno}
            onValueChange={(v) => patch({ tiempoSolucionOportuno: v as 'Sí' | 'No' })}
            className="flex gap-4"
          >
            {(['Sí', 'No'] as const).map((opt) => (
              <label key={opt} className="flex items-center gap-2 cursor-pointer">
                <RadioGroupItem value={opt} />
                <span className="text-sm">{opt}</span>
              </label>
            ))}
          </RadioGroup>
        </FieldBlock>
      )}

      {values.solicitudResuelta === 'No' && (
        <>
          <FieldBlock label="¿Por qué considera que no fue resuelta?">
            <RadioGroup
              value={values.porqueNoResuelto}
              onValueChange={(v) =>
                patch({
                  porqueNoResuelto: v as typeof values.porqueNoResuelto,
                  otraAbierta: v.startsWith('d)') ? values.otraAbierta : '',
                })
              }
              className="space-y-2"
            >
              {PORQUE_NO_RESUELTO_OPCIONES.map((opt) => (
                <label key={opt} className="flex items-start gap-2 cursor-pointer">
                  <RadioGroupItem value={opt} className="mt-0.5" />
                  <span className="text-sm leading-snug">{opt}</span>
                </label>
              ))}
            </RadioGroup>
          </FieldBlock>
          {values.porqueNoResuelto.startsWith('d)') && (
            <FieldBlock label="Otra — escriba la respuesta del cliente">
              <Textarea
                value={values.otraAbierta}
                onChange={(e) => patch({ otraAbierta: e.target.value })}
                rows={3}
              />
            </FieldBlock>
          )}
        </>
      )}
    </div>
  );
}

function AtencionStep({
  values,
  patch,
  toggleFactor,
}: Readonly<{
  values: NpsSurveyFormValues;
  patch: (p: Partial<NpsSurveyFormValues>) => void;
  toggleFactor: (f: string) => void;
}>) {
  const nota = Number(values.califAtencionTecnico);
  return (
    <div className="space-y-4">
      <FieldBlock label="Calificación atención del personal técnico (1 a 5)">
        <RadioGroup
          value={values.califAtencionTecnico}
          onValueChange={(v) =>
            patch({
              califAtencionTecnico: v as typeof values.califAtencionTecnico,
              atencionFactores: Number(v) >= 4 ? [] : values.atencionFactores,
            })
          }
          className="space-y-1"
        >
          {(['1', '2', '3', '4', '5'] as const).map((n) => (
            <label key={n} className="flex items-center gap-2 cursor-pointer py-0.5">
              <RadioGroupItem value={n} />
              <span className="text-sm">{ATENCION_LABELS[n]}</span>
            </label>
          ))}
        </RadioGroup>
      </FieldBlock>

      {values.califAtencionTecnico && nota < 4 && (
        <FieldBlock label="Si es menor a 4, factores principales">
          <div className="flex flex-wrap gap-2">
            {ATENCION_FACTORES.map((f) => (
              <label
                key={f}
                className={cn(
                  'flex items-center gap-2 rounded-full border px-3 py-1 text-xs cursor-pointer',
                  values.atencionFactores.includes(f)
                    ? 'border-[#7c3aed] bg-[#7c3aed]/10'
                    : 'border-muted'
                )}
              >
                <Checkbox
                  checked={values.atencionFactores.includes(f)}
                  onCheckedChange={() => toggleFactor(f)}
                />
                {f}
              </label>
            ))}
          </div>
          <Textarea
            placeholder="Detalle adicional (opcional)"
            value={values.porqueAtencionMenor4}
            onChange={(e) => patch({ porqueAtencionMenor4: e.target.value })}
            rows={2}
            className="mt-2"
          />
        </FieldBlock>
      )}

      <FieldBlock label="¿Por qué califica la atención? (lo que dice el cliente)">
        <Textarea
          value={values.porqueAtencionTecnico}
          onChange={(e) => patch({ porqueAtencionTecnico: e.target.value })}
          rows={4}
        />
      </FieldBlock>
    </div>
  );
}

function NpsStep({
  values,
  patch,
  npsHint,
}: Readonly<{
  values: NpsSurveyFormValues;
  patch: (p: Partial<NpsSurveyFormValues>) => void;
  npsHint: string | null;
}>) {
  return (
    <div className="space-y-4">
      <FieldBlock label="Valor del servicio">
        <RadioGroup
          value={values.valorServicio}
          onValueChange={(v) =>
            patch({
              valorServicio: v as typeof values.valorServicio,
              porqueValorAlto: v === 'Alto' ? values.porqueValorAlto : '',
            })
          }
          className="flex flex-wrap gap-4"
        >
          {(['Bajo', 'Justo', 'Alto'] as const).map((opt) => (
            <label key={opt} className="flex items-center gap-2 cursor-pointer">
              <RadioGroupItem value={opt} />
              <span className="text-sm">{opt}</span>
            </label>
          ))}
        </RadioGroup>
      </FieldBlock>

      {values.valorServicio === 'Alto' && (
        <FieldBlock label="¿Por qué considera el valor alto?">
          <Textarea
            value={values.porqueValorAlto}
            onChange={(e) => patch({ porqueValorAlto: e.target.value })}
            rows={3}
          />
        </FieldBlock>
      )}

      <FieldBlock label="NPS — ¿Qué tan probable es que recomiende Partequipos? (0 a 10)">
        <div className="grid grid-cols-6 sm:grid-cols-11 gap-1.5">
          {Array.from({ length: 11 }, (_, i) => i).map((n) => (
            <button
              key={n}
              type="button"
              className={cn(
                'h-9 rounded-md border text-sm font-medium tabular-nums transition-colors',
                values.nps === n
                  ? 'border-[#cf1b22] bg-[#cf1b22] text-white'
                  : 'border-muted hover:border-[#7c3aed]/50'
              )}
              onClick={() => patch({ nps: n })}
            >
              {n}
            </button>
          ))}
        </div>
      </FieldBlock>

      <FieldBlock label="¿Qué le hace elegir esta puntuación?">
        <Textarea
          value={values.porqueNps}
          onChange={(e) => patch({ porqueNps: e.target.value })}
          rows={4}
          required
        />
        {npsHint ? <p className="text-[11px] text-amber-700">{npsHint}</p> : null}
      </FieldBlock>
    </div>
  );
}