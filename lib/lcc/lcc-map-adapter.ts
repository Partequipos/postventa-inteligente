import type { LccAlertaComponente } from '@/types/database';
import type { TelemetriaMapEntry } from '@/lib/proyectados/map-service-counts';
import {
  resolveSiteLabel,
  resolveZoneFromLocation,
} from '@/lib/proyectados/department-mapping';

/**
 * Una entrada de mapa por máquina (serie), no por componente.
 * isOpen = true si tiene al menos un componente vencido.
 */
export function buildLccMapEntries(
  alertas: ReadonlyArray<LccAlertaComponente>
): TelemetriaMapEntry[] {
  const bySerie = new Map<
    string,
    {
      alerta: LccAlertaComponente;
      vencido: boolean;
      componentes: number;
    }
  >();

  for (const alerta of alertas) {
    const key = alerta.serie.trim();
    if (!key) continue;
    const prev = bySerie.get(key);
    if (!prev) {
      bySerie.set(key, {
        alerta,
        vencido: alerta.estado === 'vencido',
        componentes: 1,
      });
      continue;
    }
    prev.componentes += 1;
    if (alerta.estado === 'vencido') prev.vencido = true;
  }

  return Array.from(bySerie.entries()).map(([serie, row]) => {
    const a = row.alerta;
    return {
      id: `lcc-${serie}`,
      zone: resolveZoneFromLocation(a.sede, a.ciudad),
      site: resolveSiteLabel(a.sede, a.ciudad),
      technician: a.asesor_email?.trim() || 'Sin asesor',
      isOpen: row.vencido,
      equipment: `${a.marca} ${a.modelo}`.trim(),
      serie,
      client: a.titulo?.trim() || 'Sin cliente',
      brand: a.marca,
      model: a.modelo,
      nextDue: `${row.componentes} comp. · ${a.horas_restantes} h`,
      status: row.vencido ? 'Overdue' : 'Scheduled',
      latitud: a.latitud ?? null,
      longitud: a.longitud ?? null,
      hours: a.horometro_maquina,
      tipoMtto: null,
    };
  });
}
