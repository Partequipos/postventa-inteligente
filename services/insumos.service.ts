import type {
  InsumosProjectionInput,
  InsumosProjectionResult,
  TemparioMantenimiento,
} from '@/types/database';
import { fetchTemparios } from '@/services/calculadora.service';
import {
  fetchTelemetriaEquipos,
  pickLatestTelemetriaPerSerie,
} from '@/services/projected-maintenance.service';
import { projectInsumosFleet, uniqueEquipPairs } from '@/lib/insumos/project-insumos-fleet';

const TEMPARIO_FETCH_CONCURRENCY = 4;

async function mapPool<T, R>(
  items: T[],
  concurrency: number,
  worker: (item: T) => Promise<R>
): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let next = 0;

  async function run(): Promise<void> {
    for (;;) {
      const idx = next;
      next += 1;
      if (idx >= items.length) return;
      results[idx] = await worker(items[idx]);
    }
  }

  const runners = Array.from({ length: Math.min(concurrency, items.length) }, () => run());
  await Promise.all(runners);
  return results;
}

/**
 * Proyección de insumos para abastecimiento:
 * flota telemetría (última por serie) × temparios × frecuencias Calculadora.
 */
export async function calculateInsumosProjection(
  input: InsumosProjectionInput
): Promise<InsumosProjectionResult> {
  const allEquipos = await fetchTelemetriaEquipos();
  const latest = pickLatestTelemetriaPerSerie(allEquipos);

  const marcaFilter = (input.marca ?? '').trim().toLowerCase();
  const modeloFilter = (input.modelo ?? '').trim().toLowerCase();
  const filteredFleet = latest.filter((e) => {
    if (marcaFilter && e.marca.trim().toLowerCase() !== marcaFilter) return false;
    if (modeloFilter && e.modelo.trim().toLowerCase() !== modeloFilter) return false;
    return true;
  });

  const pairs = uniqueEquipPairs(filteredFleet);
  const tempariosByEquipKey = new Map<string, TemparioMantenimiento[]>();

  await mapPool(pairs, TEMPARIO_FETCH_CONCURRENCY, async (pair) => {
    const rows = await fetchTemparios(pair.marca, pair.modelo);
    tempariosByEquipKey.set(pair.key, rows);
    return rows;
  });

  return projectInsumosFleet(input, filteredFleet, tempariosByEquipKey);
}
