import { useMutation } from '@tanstack/react-query';
import { calculateProjectMttos } from '@/services/proyecto-mttos.service';
import type { ProjectMttosQuoteInput, ProjectMttosQuoteResult } from '@/types/database';

export function useCalculateProjectMttos() {
  return useMutation({
    mutationFn: (input: ProjectMttosQuoteInput) => calculateProjectMttos(input),
  });
}

export type { ProjectMttosQuoteInput, ProjectMttosQuoteResult };
