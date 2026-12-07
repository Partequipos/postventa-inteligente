import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  fetchEncuestaFilterOptions,
  fetchEncuestaKpis,
  fetchEncuestaOportunidades,
  fetchEncuestasRealizadas,
  submitEncuestaNps,
  updateOportunidadEstado,
  type EncuestaOportunidadesQuery,
  type EncuestasRealizadasQuery,
} from '@/services/encuestas.service';
import type { NpsSurveySubmitPayload } from '@/lib/encuestas/nps-survey';
import {
  importEncuestaOportunidadesFromFile,
  importEncuestasRealizadasFromFile,
  type EncuestaImportProgress,
} from '@/services/encuestas-import.service';
import type { EncuestaOportunidadEstado } from '@/types/database';

export function useEncuestaKpis() {
  return useQuery({
    queryKey: ['encuestas', 'kpis'],
    queryFn: fetchEncuestaKpis,
    staleTime: 30 * 1000,
  });
}

export function useEncuestaFilterOptions() {
  return useQuery({
    queryKey: ['encuestas', 'filters'],
    queryFn: fetchEncuestaFilterOptions,
    staleTime: 60 * 1000,
  });
}

export function useEncuestaOportunidades(query: EncuestaOportunidadesQuery) {
  return useQuery({
    queryKey: ['encuestas', 'oportunidades', query],
    queryFn: () => fetchEncuestaOportunidades(query),
    staleTime: 20 * 1000,
  });
}

export function useEncuestasRealizadas(query: EncuestasRealizadasQuery) {
  return useQuery({
    queryKey: ['encuestas', 'realizadas', query],
    queryFn: () => fetchEncuestasRealizadas(query),
    staleTime: 20 * 1000,
  });
}

export function useUpdateOportunidadEstado() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      id,
      estado,
      updatedBy,
    }: {
      id: string;
      estado: EncuestaOportunidadEstado;
      updatedBy?: string;
    }) => updateOportunidadEstado(id, estado, updatedBy),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['encuestas'] });
    },
  });
}

export function useImportEncuestaOportunidades() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      file,
      updatedBy,
      onProgress,
    }: {
      file: File;
      updatedBy: string;
      onProgress?: (p: EncuestaImportProgress) => void;
    }) => importEncuestaOportunidadesFromFile(file, updatedBy, onProgress),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['encuestas'] });
    },
  });
}

export function useSubmitEncuestaNps() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: NpsSurveySubmitPayload) => submitEncuestaNps(payload),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['encuestas'] });
    },
  });
}

export function useImportEncuestasRealizadas() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({
      file,
      updatedBy,
      onProgress,
    }: {
      file: File;
      updatedBy: string;
      onProgress?: (p: EncuestaImportProgress) => void;
    }) => importEncuestasRealizadasFromFile(file, updatedBy, onProgress),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['encuestas'] });
    },
  });
}
