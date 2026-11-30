import {
  getFrecuenciasPorHorometro,
  HOROMETRO_MAX,
  HOROMETRO_MIN,
  HOROMETRO_STEP,
  PRIMERAS_FRECUENCIAS,
} from '@/lib/maintenance-frequency';
import type { MaintenanceFrequencyHours, PrimerasHoras } from '@/types/database';

type IntervaloHoras = 250 | 1000 | 2000 | 4000 | 5000;

export interface FrecuenciaOcurrencia {
  frecuencia: IntervaloHoras;
  ocurrencias: number;
}

/**
 * Hitos de mantenimiento (múltiplos de 250) estrictamente posteriores a
 * `horaInicio` y hasta `horaFinal` inclusive.
 *
 * Ej.: 0→1000 → 250,500,750,1000 · 1000→5000 → 1250…5000
 */
export function listMilestonesInRange(horaInicio: number, horaFinal: number): number[] {
  const start = Math.max(0, Number(horaInicio) || 0);
  const end = Math.max(start, Number(horaFinal) || 0);
  const milestones: number[] = [];

  let h = Math.floor(start / HOROMETRO_STEP) * HOROMETRO_STEP + HOROMETRO_STEP;
  if (h <= start) h += HOROMETRO_STEP;

  for (; h <= end && h <= HOROMETRO_MAX; h += HOROMETRO_STEP) {
    if (h < HOROMETRO_MIN) continue;
    milestones.push(h);
  }

  return milestones;
}

/**
 * Cuenta cuántas veces aplica cada frecuencia de la fórmula en el rango.
 * En cada hito se usan las mismas reglas que la calculadora.
 */
export function countIntervalFrequenciesInRange(
  horaInicio: number,
  horaFinal: number
): FrecuenciaOcurrencia[] {
  const counts = new Map<IntervaloHoras, number>();

  for (const h of listMilestonesInRange(horaInicio, horaFinal)) {
    const freqs = getFrecuenciasPorHorometro(h);
    for (const f of freqs) {
      counts.set(f, (counts.get(f) ?? 0) + 1);
    }
  }

  const order: IntervaloHoras[] = [250, 1000, 2000, 4000, 5000];
  return order
    .filter((f) => (counts.get(f) ?? 0) > 0)
    .map((frecuencia) => ({
      frecuencia,
      ocurrencias: counts.get(frecuencia) ?? 0,
    }));
}

/**
 * Paquetes “Primeras N horas” cuyo hito cae dentro de (horaInicio, horaFinal].
 * Solo se cotizan una vez (no se mezclan con la fórmula intervalo).
 */
export function primerasInRange(horaInicio: number, horaFinal: number): PrimerasHoras[] {
  const start = Math.max(0, Number(horaInicio) || 0);
  const end = Math.max(start, Number(horaFinal) || 0);

  return PRIMERAS_FRECUENCIAS.filter((h) => h > start && h <= end);
}

/** Opciones de hora inicio: 0 + matriz 250…9000. */
export function getHoraInicioOptions(): number[] {
  const options: number[] = [0];
  for (let h = HOROMETRO_MIN; h <= HOROMETRO_MAX; h += HOROMETRO_STEP) {
    options.push(h);
  }
  return options;
}

/** Opciones de hora final: 250…9000. */
export function getHoraFinalOptions(): number[] {
  const options: number[] = [];
  for (let h = HOROMETRO_MIN; h <= HOROMETRO_MAX; h += HOROMETRO_STEP) {
    options.push(h);
  }
  return options;
}

export function toFrequencyList(
  ocurrencias: FrecuenciaOcurrencia[]
): MaintenanceFrequencyHours[] {
  return ocurrencias.map((o) => o.frecuencia);
}
