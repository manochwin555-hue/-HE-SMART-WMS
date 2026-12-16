import { InventoryItem } from '../types';

export type WarehouseZoneColumnKey = 'A2' | 'A4_FLOOR' | 'A4_RACK' | 'A5' | 'CY3' | 'OTHER';

export interface ZoneColumnMeta {
  key: Exclude<WarehouseZoneColumnKey, 'OTHER'>;
  shortLabel: string;
  labelTh: string;
  labelEn: string;
  accentText: string;
  headerBg: string;
}

export const MATRIX_ZONE_COLUMNS: ZoneColumnMeta[] = [
  {
    key: 'A2',
    shortLabel: 'A2',
    labelTh: 'A2 รางเลื่อน',
    labelEn: 'A2 Flow Rail',
    accentText: 'text-purple-700 dark:text-purple-300',
    headerBg: 'bg-purple-50 dark:bg-purple-950/50',
  },
  {
    key: 'A4_FLOOR',
    shortLabel: 'A4 Floor',
    labelTh: 'A4 วางพื้น',
    labelEn: 'A4 Floor',
    accentText: 'text-amber-700 dark:text-amber-300',
    headerBg: 'bg-amber-50 dark:bg-amber-950/50',
  },
  {
    key: 'A4_RACK',
    shortLabel: 'A4 Rack',
    labelTh: 'A4 แร็ค',
    labelEn: 'A4 Rack',
    accentText: 'text-blue-700 dark:text-blue-300',
    headerBg: 'bg-blue-50 dark:bg-blue-950/50',
  },
  {
    key: 'A5',
    shortLabel: 'A5 Tent',
    labelTh: 'A5 เต็นท์',
    labelEn: 'A5 Tents',
    accentText: 'text-emerald-700 dark:text-emerald-300',
    headerBg: 'bg-emerald-50 dark:bg-emerald-950/50',
  },
  {
    key: 'CY3',
    shortLabel: 'CY3',
    labelTh: 'CY3 แร็คเต็นท์',
    labelEn: 'CY3 Rack',
    accentText: 'text-teal-700 dark:text-teal-300',
    headerBg: 'bg-teal-50 dark:bg-teal-950/50',
  },
];

/**
 * Normalizes and matches an inventory item against a partial search query.
 * Matches Part No. (modelHE / partNumber), Part Name, Locator, QR Code, Pallet ID, Zone+Bay, and Line.
 */
export function matchesInventorySearch(
  item: InventoryItem | null | undefined,
  rawQuery: string
): boolean {
  if (!item) return false;
  const q = (rawQuery || '').trim().toLowerCase();
  if (!q) return false;

  const zoneStr = String(item.zone || '').toLowerCase();
  const bayStr = item.bayNumber !== undefined && item.bayNumber !== null ? String(item.bayNumber) : '';
  const levelStr = item.level !== undefined && item.level !== null ? String(item.level) : '';

  return (
    (item.modelHE || '').toLowerCase().includes(q) ||
    (item.partName || '').toLowerCase().includes(q) ||
    (item.locatorCode || '').toLowerCase().includes(q) ||
    (item.qrCode || '').toLowerCase().includes(q) ||
    (item.palletBarcode || '').toLowerCase().includes(q) ||
    (item.lotNumber || '').toLowerCase().includes(q) ||
    (item.useLine || '').toLowerCase().includes(q) ||
    (zoneStr && `zone ${zoneStr}`.includes(q)) ||
    (zoneStr && bayStr && `${zoneStr}${bayStr}`.includes(q)) ||
    (zoneStr && bayStr && `rack ${zoneStr}${bayStr}`.includes(q)) ||
    (levelStr && (`level ${levelStr}`.includes(q) || `ชั้น ${levelStr}`.includes(q)))
  );
}

/**
 * Counts how many occupied items match a search query and sums their quantities.
 */
export function summarizeSearchMatches(
  items: InventoryItem[],
  rawQuery: string
): { slotCount: number; totalQty: number; partCount: number } {
  const q = (rawQuery || '').trim();
  if (!q) return { slotCount: 0, totalQty: 0, partCount: 0 };

  let slotCount = 0;
  let totalQty = 0;
  const parts = new Set<string>();

  for (const it of items) {
    if (!it || typeof it.quantity !== 'number' || it.quantity <= 0) continue;
    if (matchesInventorySearch(it, q)) {
      slotCount += 1;
      totalQty += it.quantity || 0;
      if (it.modelHE) parts.add(it.modelHE.trim().toUpperCase());
    }
  }

  return { slotCount, totalQty, partCount: parts.size };
}

/**
 * Classifies an InventoryItem into one of the 5 distinct plant zones:
 * A2 (Flow Rail), A4_FLOOR (Floor Staging X1-X8), A4_RACK (Selective Rack B-K),
 * A5 (Canopy Tents 1-4), CY3 (Outdoor 4-Tier Rack).
 */
export function resolveWarehouseZoneKey(item: InventoryItem): WarehouseZoneColumnKey {
  const facId = (item.facilityId || '').toUpperCase();
  const loc = (item.locatorCode || '').toUpperCase();
  const zoneStr = String(item.zone || '').toUpperCase();

  // 1. A2 Flow Rail
  if (
    facId === 'FAC-A2-RAIL' ||
    facId === 'FAC-A2-FLOW' ||
    loc.startsWith('DA2D') ||
    zoneStr.startsWith('FR') ||
    /^R\d+$/.test(zoneStr) ||
    zoneStr.startsWith('FL')
  ) {
    return 'A2';
  }

  // 2. CY3 Outdoor Rack
  if (
    facId === 'FAC-CY3-TENT' ||
    loc.startsWith('DY3T') ||
    zoneStr.startsWith('CY3')
  ) {
    return 'CY3';
  }

  // 3. A5 Tent Yard
  if (
    facId === 'FAC-A5-TENT' ||
    facId === 'FAC-A5-OUTDOOR' ||
    loc.startsWith('DA5T') ||
    loc.startsWith('DAST') ||
    /^T[1-4]$/.test(zoneStr) ||
    zoneStr.startsWith('DA5T')
  ) {
    return 'A5';
  }

  // 4. A4 Selective Rack (B-K / DA4D-2 / DA4D-3)
  if (
    facId === 'FAC-A4-RACK' ||
    loc.startsWith('DA4D-2') ||
    loc.startsWith('DA4D-3') ||
    ['B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K'].includes(zoneStr)
  ) {
    return 'A4_RACK';
  }

  // 5. A4 Floor Staging (X1-X8 / DA4D-1)
  if (
    facId === 'FAC-A4-FLOOR' ||
    loc.startsWith('DA4D-1') ||
    /^X[1-8]$/.test(zoneStr) ||
    zoneStr === 'A' ||
    zoneStr === 'FLOOR' ||
    zoneStr === 'STAGING'
  ) {
    return 'A4_FLOOR';
  }

  return 'OTHER';
}

export function getWarehouseZoneDisplayLabel(
  zoneKey: WarehouseZoneColumnKey,
  isEn = false
): string {
  const found = MATRIX_ZONE_COLUMNS.find((c) => c.key === zoneKey);
  if (found) return isEn ? found.labelEn : found.labelTh;
  return isEn ? 'Other' : 'อื่นๆ';
}

export interface ZoneMatrixCell {
  qty: number;
  pallets: number;
  slots: number;
}

export interface PartZoneMatrixRow {
  modelHE: string;
  partName: string;
  totalQty: number;
  totalPallets: number;
  totalSlots: number;
  zones: Record<Exclude<WarehouseZoneColumnKey, 'OTHER'>, ZoneMatrixCell>;
  other: ZoneMatrixCell;
}

export interface PartZoneMatrixSummary {
  rows: PartZoneMatrixRow[];
  columnTotals: Record<Exclude<WarehouseZoneColumnKey, 'OTHER'>, ZoneMatrixCell>;
  grandTotalQty: number;
  grandTotalPallets: number;
  grandTotalSlots: number;
}

const createEmptyCell = (): ZoneMatrixCell => ({ qty: 0, pallets: 0, slots: 0 });

/**
 * Builds the Part No. x Zone Matrix summary from inventory items.
 */
export function buildPartZoneMatrix(items: InventoryItem[]): PartZoneMatrixSummary {
  const byModel = new Map<string, PartZoneMatrixRow>();

  const columnTotals: Record<Exclude<WarehouseZoneColumnKey, 'OTHER'>, ZoneMatrixCell> = {
    A2: createEmptyCell(),
    A4_FLOOR: createEmptyCell(),
    A4_RACK: createEmptyCell(),
    A5: createEmptyCell(),
    CY3: createEmptyCell(),
  };

  let grandTotalQty = 0;
  let grandTotalPallets = 0;
  let grandTotalSlots = 0;

  for (const item of items) {
    if (!item || typeof item.quantity !== 'number') continue;
    const model = (item.modelHE || '').trim().toUpperCase();
    if (!model) continue;

    let row = byModel.get(model);
    if (!row) {
      row = {
        modelHE: model,
        partName: item.partName || model,
        totalQty: 0,
        totalPallets: 0,
        totalSlots: 0,
        zones: {
          A2: createEmptyCell(),
          A4_FLOOR: createEmptyCell(),
          A4_RACK: createEmptyCell(),
          A5: createEmptyCell(),
          CY3: createEmptyCell(),
        },
        other: createEmptyCell(),
      };
      byModel.set(model, row);
    }

    const qty = item.quantity || 0;
    const std = item.stdQtyPerPallet || 80;
    const pallets = item.fullPallets ?? Math.ceil(qty / std);
    const zKey = resolveWarehouseZoneKey(item);

    row.totalQty += qty;
    row.totalPallets += pallets;
    row.totalSlots += 1;

    grandTotalQty += qty;
    grandTotalPallets += pallets;
    grandTotalSlots += 1;

    if (zKey === 'OTHER') {
      row.other.qty += qty;
      row.other.pallets += pallets;
      row.other.slots += 1;
    } else {
      row.zones[zKey].qty += qty;
      row.zones[zKey].pallets += pallets;
      row.zones[zKey].slots += 1;

      columnTotals[zKey].qty += qty;
      columnTotals[zKey].pallets += pallets;
      columnTotals[zKey].slots += 1;
    }
  }

  const rows = Array.from(byModel.values()).sort((a, b) => {
    if (b.totalQty !== a.totalQty) return b.totalQty - a.totalQty;
    return a.modelHE.localeCompare(b.modelHE);
  });

  return {
    rows,
    columnTotals,
    grandTotalQty,
    grandTotalPallets,
    grandTotalSlots,
  };
}
