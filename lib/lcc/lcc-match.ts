import type { LccAlertaComponente, LccAlertaEstado, LccComponente, TelemetriaEquipo } from '@/types/database';
import { normalizeLccKeyPart } from '@/lib/lcc/lcc-import';
import {
  expandModeloEquivalents,
  normalizeLccModelo,
} from '@/lib/lcc/lcc-model-equivalents';

/** Ventana (h) para considerar un componente próximo a verificar/cambiar. */
export const LCC_NEAR_THRESHOLD_HOURS = 500;

export function hoursUntilNextInterval(currentHours: number, intervalHours: number): number {
  if (!(intervalHours > 0)) return Number.POSITIVE_INFINITY;
  if (!(currentHours > 0)) return intervalHours;
  const rem = currentHours % intervalHours;
  if (rem < 1e-9) return 0;
  return intervalHours - rem;
}

export function resolveLccAlertaEstado(hoursRemaining: number): LccAlertaEstado | null {
  if (hoursRemaining <= 0) return 'vencido';
  if (hoursRemaining <= LCC_NEAR_THRESHOLD_HOURS) return 'proximo';
  return null;
}

function tipoCompatible(teleTipo: string | null | undefined, lccTipo: string): boolean {
  const a = normalizeLccKeyPart(teleTipo ?? '');
  const b = normalizeLccKeyPart(lccTipo);
  if (!b) return true;
  if (!a) return true;
  return a === b || a.includes(b) || b.includes(a);
}

/**
 * Índice modelo-normalizado → filas LCC.
 * Evita el barrido O(máquinas × catálogo) al resolver equivalencias una sola vez.
 */
function buildCatalogByModeloIndex(
  catalogo: LccComponente[]
): Map<string, LccComponente[]> {
  const index = new Map<string, LccComponente[]>();
  for (const item of catalogo) {
    if (item.activo === false) continue;
    const keys = Array.from(
      expandModeloEquivalents(item.modelo, item.modelos_equivalentes)
    );
    for (const key of keys) {
      const list = index.get(key);
      if (list) list.push(item);
      else index.set(key, [item]);
    }
  }
  return index;
}

function candidatesForMachine(
  index: Map<string, LccComponente[]>,
  teleModelo: string
): LccComponente[] {
  const keys = expandModeloEquivalents(teleModelo);
  const teleKey = normalizeLccModelo(teleModelo);
  if (teleKey) keys.add(teleKey);

  const byId = new Map<string, LccComponente>();
  for (const key of Array.from(keys)) {
    const list = index.get(key);
    if (!list) continue;
    for (const item of list) {
      byId.set(item.id, item);
    }
  }
  return Array.from(byId.values());
}

/**
 * Cruza flota activa (última telemetría por serie) con el catálogo LCC.
 * Respeta equivalencias de modelo (familia conocida o lista "A / B / C").
 */
export function buildLccAlertas(
  maquinas: TelemetriaEquipo[],
  catalogo: LccComponente[],
  nearThreshold = LCC_NEAR_THRESHOLD_HOURS
): LccAlertaComponente[] {
  const index = buildCatalogByModeloIndex(catalogo);
  const alertas: LccAlertaComponente[] = [];

  for (const maquina of maquinas) {
    const horas = Number(maquina.horometro) || 0;
    if (horas <= 0) continue;

    const candidates = candidatesForMachine(index, maquina.modelo);
    for (const item of candidates) {
      if (!tipoCompatible(maquina.tipo_maquina, item.tipo_maquina)) continue;

      const intervalo = Number(item.horometro_horas) || 0;
      if (intervalo <= 0) continue;

      const horasRestantes = hoursUntilNextInterval(horas, intervalo);
      if (horasRestantes > nearThreshold) continue;

      const estado = resolveLccAlertaEstado(horasRestantes);
      if (!estado) continue;

      const proximoEn = horas + horasRestantes;

      alertas.push({
        serie: maquina.serie,
        marca: maquina.marca,
        modelo: maquina.modelo,
        modelo_catalogo: item.modelo,
        modelos_equivalentes: item.modelos_equivalentes ?? null,
        tipo_maquina: maquina.tipo_maquina?.trim() || item.tipo_maquina,
        titulo: maquina.titulo,
        sede: maquina.sede,
        ciudad: maquina.ciudad ?? null,
        latitud: maquina.latitud ?? null,
        longitud: maquina.longitud ?? null,
        asesor_email: maquina.asesor_email ?? null,
        horometro_maquina: horas,
        componente: item.componente,
        grupo: item.grupo?.trim() || 'Sin grupo',
        n_parte: item.n_parte?.trim() || '—',
        descripcion: item.descripcion?.trim() || item.componente,
        cantidad: item.cantidad ?? null,
        intervalo_horas: intervalo,
        proximo_en_horas: Math.round(proximoEn),
        horas_restantes: Math.round(horasRestantes),
        estado,
      });
    }
  }

  return alertas.sort((a, b) => {
    if (a.estado !== b.estado) return a.estado === 'vencido' ? -1 : 1;
    if (a.horas_restantes !== b.horas_restantes) return a.horas_restantes - b.horas_restantes;
    return a.serie.localeCompare(b.serie, 'es');
  });
}

export function topCountBy<T>(
  items: T[],
  keyFn: (item: T) => string,
  limit = 8
): Array<{ name: string; total: number }> {
  const map = new Map<string, number>();
  for (const item of items) {
    const key = keyFn(item).trim() || 'Sin dato';
    map.set(key, (map.get(key) ?? 0) + 1);
  }
  return Array.from(map.entries())
    .map(([name, total]) => ({ name, total }))
    .sort((a, b) => b.total - a.total)
    .slice(0, limit);
}
