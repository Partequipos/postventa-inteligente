import { useMutation } from '@tanstack/react-query';
import { calculateInsumosProjection } from '@/services/insumos.service';
import type { InsumosProjectionInput, InsumosProjectionResult } from '@/types/database';

export function useCalculateInsumosProjection() {
  return useMutation({
    mutationFn: (input: InsumosProjectionInput) => calculateInsumosProjection(input),
  });
}

export type { InsumosProjectionInput, InsumosProjectionResult };
