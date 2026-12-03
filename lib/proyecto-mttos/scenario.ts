import type { ProjectMttosQuoteInput, ProjectMttosQuoteResult } from '@/types/database';

export const PROYECTOR_MAX_SCENARIOS = 6;

export interface ProyectorScenarioDraft {
  id: string;
  brand: string;
  model: string;
  horaInicio: number;
  horaFinal: number;
  cantidad: number;
  kilometers: number;
  travelTime: number;
}

export interface ProyectorScenarioResult {
  scenarioId: string;
  index: number;
  label: string;
  quote: ProjectMttosQuoteResult;
  travelTimeHours: number;
}

export function createEmptyScenario(seed = 0): ProyectorScenarioDraft {
  return {
    id: `sc-${Date.now()}-${seed}-${Math.random().toString(36).slice(2, 7)}`,
    brand: '',
    model: '',
    horaInicio: 0,
    horaFinal: 1000,
    cantidad: 1,
    kilometers: 0,
    travelTime: 0,
  };
}

export function isScenarioReady(s: ProyectorScenarioDraft): boolean {
  return Boolean(s.brand.trim() && s.model.trim() && s.horaFinal > s.horaInicio && s.cantidad >= 1);
}

export function toProjectInput(s: ProyectorScenarioDraft): ProjectMttosQuoteInput {
  return {
    marca: s.brand.trim(),
    modelo: s.model.trim(),
    horaInicio: s.horaInicio,
    horaFinal: s.horaFinal,
    cantidadMaquinas: s.cantidad,
    kmTrayecto: s.kilometers,
    horasTrayecto: s.travelTime,
  };
}

export function scenarioLabel(index: number, brand: string, model: string): string {
  const n = index + 1;
  const equip = [brand, model].map((v) => v.trim()).filter(Boolean).join(' ');
  return equip ? `Cálculo ${n} · ${equip}` : `Cálculo ${n}`;
}
