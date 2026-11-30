import type { ProjectMttosQuoteInput, ProjectMttosQuoteResult } from '@/types/database';
import { fetchTemparios } from '@/services/calculadora.service';
import { buildProjectMttosQuote } from '@/lib/proyecto-mttos/build-project-quote';

/** Calcula proyecto de mttos preventivos sobre el mismo tempario de calculadora. */
export async function calculateProjectMttos(
  input: ProjectMttosQuoteInput
): Promise<ProjectMttosQuoteResult> {
  if (!input.marca?.trim() || !input.modelo?.trim()) {
    throw new Error('Seleccione marca y modelo');
  }
  if (Number(input.horaFinal) <= Number(input.horaInicio)) {
    throw new Error('La hora final debe ser mayor que la hora de inicio');
  }
  const temparios = await fetchTemparios(input.marca, input.modelo);
  return buildProjectMttosQuote(input, temparios);
}
