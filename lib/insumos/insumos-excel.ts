import type { InsumosProjectionResult } from '@/types/database';

function textOrDash(value: string | null | undefined): string {
  const v = (value ?? '').trim();
  return v || '—';
}

function buildColumnWidths(headers: readonly string[]): { wch: number }[] {
  return headers.map((h) => ({ wch: Math.min(36, Math.max(12, h.length + 2)) }));
}

const LINE_HEADERS = [
  'Mes',
  'Categoría',
  'Componente',
  'Referencia genuina',
  'Cantidad',
  'Unidad',
  'Frecuencia (h)',
  'Marca',
  'Modelo',
  'Máquinas (series)',
  'Clientes',
  'Sedes',
] as const;

const MONTH_HEADERS = [
  'Mes',
  'Fluidos (cant.)',
  'Consumibles (cant.)',
  'Repuestos (cant.)',
  'Líneas',
  'Máquinas',
] as const;

const MACHINE_HEADERS = [
  'Cliente',
  'Serie',
  'Marca',
  'Modelo',
  'Horómetro actual',
  'Horómetro proy. inicio',
  'Horómetro proy. fin',
  'Promedio h/día',
  'Tipo mtto',
  'Fecha primer mtto',
  'Sede',
  'Ciudad',
] as const;

/**
 * Exporta proyección de insumos a Excel (líneas, resumen mensual, máquinas).
 */
export async function downloadInsumosProjectionExcel(
  result: InsumosProjectionResult
): Promise<{ ok: boolean; count: number }> {
  if (!result.lines.length && !result.machinesImpacted.length) {
    return { ok: false, count: 0 };
  }

  const XLSX = await import('xlsx');
  const workbook = XLSX.utils.book_new();

  const lineSheetData: (string | number)[][] = [
    [...LINE_HEADERS],
    ...result.lines.map((line) => [
      line.monthLabel,
      line.categoria,
      line.item,
      line.referenciaGenuina,
      line.cantidad,
      line.unidad,
      line.frecuenciaHoras,
      line.marca,
      line.modelo,
      line.aplicaciones.map((a) => a.serie).join(', '),
      Array.from(new Set(line.aplicaciones.map((a) => a.cliente))).join(', '),
      Array.from(new Set(line.aplicaciones.map((a) => a.sede))).join(', '),
    ]),
  ];
  const lineSheet = XLSX.utils.aoa_to_sheet(lineSheetData);
  lineSheet['!cols'] = buildColumnWidths(LINE_HEADERS);
  XLSX.utils.book_append_sheet(workbook, lineSheet, 'Insumos');

  const monthSheetData: (string | number)[][] = [
    [...MONTH_HEADERS],
    ...result.byMonth.map((m) => [
      m.monthLabel,
      m.fluidosQty,
      m.consumiblesQty,
      m.repuestosQty,
      m.lineas,
      m.maquinas,
    ]),
  ];
  const monthSheet = XLSX.utils.aoa_to_sheet(monthSheetData);
  monthSheet['!cols'] = buildColumnWidths(MONTH_HEADERS);
  XLSX.utils.book_append_sheet(workbook, monthSheet, 'Resumen mensual');

  const machineSheetData: (string | number)[][] = [
    [...MACHINE_HEADERS],
    ...result.machinesImpacted.map((m) => [
      m.cliente,
      m.serie,
      m.marca,
      m.modelo,
      m.horometroActual,
      Math.round(m.horometroProyectadoInicio),
      Math.round(m.horometroProyectadoFin),
      m.promedioHDia,
      m.tipoMtto ?? '—',
      textOrDash(m.fechaPrimerMtto),
      m.sede,
      m.ciudad,
    ]),
  ];
  const machineSheet = XLSX.utils.aoa_to_sheet(machineSheetData);
  machineSheet['!cols'] = buildColumnWidths(MACHINE_HEADERS);
  XLSX.utils.book_append_sheet(workbook, machineSheet, 'Máquinas / clientes');

  const stamp = new Date().toISOString().slice(0, 10);
  XLSX.writeFile(
    workbook,
    `insumos-proyectados-${result.startMonth}-${result.monthsProjected}m-${stamp}.xlsx`
  );
  return { ok: true, count: result.lines.length };
}
