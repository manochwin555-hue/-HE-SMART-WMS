import { InventoryItem, ShelfLevel, StorageZone } from '../types';
import { resolveCanonicalCoordinate } from './locatorUtils';

export interface SelectedLocatorSlot {
  locatorCode: string;
  zone: StorageZone;
  bayNumber: number;
  level: ShelfLevel;
  palletPosition?: string;
  item?: InventoryItem | null;
  shortLabel: string;
}

export type ZoneAreaKey = 'A2_RAIL' | 'A4_FLOOR' | 'A4_RACK' | 'CY3_RACK' | 'A5_TENT';

export interface ZoneAreaMeta {
  key: ZoneAreaKey;
  labelTh: string;
  labelEn: string;
  zones: { id: string; labelTh: string; labelEn: string }[];
}

export const BATCH_ZONE_AREAS: ZoneAreaMeta[] = [
  {
    key: 'A2_RAIL',
    labelTh: 'A2 รางเลื่อน (DA2D-1)',
    labelEn: 'A2 Flow Rail (DA2D-1)',
    zones: Array.from({ length: 13 }, (_, i) => {
      const r = i + 1;
      return { id: `R${r}`, labelTh: `ราง R${String(r).padStart(2, '0')}`, labelEn: `Rail R${String(r).padStart(2, '0')}` };
    }),
  },
  {
    key: 'A4_FLOOR',
    labelTh: 'A4 วางพื้น (DA4D-1)',
    labelEn: 'A4 Floor Staging (DA4D-1)',
    zones: ['X1', 'X2', 'X3', 'X4', 'X5', 'X6', 'X7', 'X8'].map((x) => ({
      id: x,
      labelTh: `ลาน ${x}`,
      labelEn: `Floor ${x}`,
    })),
  },
  {
    key: 'A4_RACK',
    labelTh: 'A4 แร็ค (DA4D-2/3)',
    labelEn: 'A4 Selective Rack (DA4D-2/3)',
    zones: ['B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K'].map((z) => ({
      id: z,
      labelTh: `แร็คแถว ${z}`,
      labelEn: `Rack Row ${z}`,
    })),
  },
  {
    key: 'CY3_RACK',
    labelTh: 'CY3 แร็คกลางแจ้ง (DY3T)',
    labelEn: 'CY3 Outdoor Rack (DY3T)',
    zones: ['CY3-A', 'CY3-B', 'CY3-C', 'CY3-D'].map((z) => ({
      id: z,
      labelTh: `CY3 แถว ${z.replace('CY3-', '')}`,
      labelEn: `CY3 Row ${z.replace('CY3-', '')}`,
    })),
  },
  {
    key: 'A5_TENT',
    labelTh: 'A5 เต็นท์ผ้าใบ (DA5T)',
    labelEn: 'A5 Canopy Tent (DA5T)',
    zones: ['T1', 'T2', 'T3', 'T4'].map((z) => ({
      id: z,
      labelTh: `เต็นท์ ${z.replace('T', '')}`,
      labelEn: `Tent ${z.replace('T', '')}`,
    })),
  },
];

export function buildShortLocatorLabel(locatorCode: string): string {
  const upper = locatorCode.toUpperCase();
  // DA2D-1-R10-01 -> R10-01
  const a2 = upper.match(/DA2D-1-(R\d+-\d+)/);
  if (a2) return a2[1];
  // DA4D-1.01-X2-R01-C07 -> X2-R01-C07
  const a4f = upper.match(/DA4D-1(?:\.01)?-(X\d+-R\d+-C\d+)/);
  if (a4f) return a4f[1];
  // DA4D-2-B01-L1-P1 -> B01-L1-P1
  const a4r = upper.match(/DA4D-[23]-([B-K]\d+-L\d+-P[12])/);
  if (a4r) return a4r[1];
  // DY3T-1.01-A01-L1-P1 -> CY3-A01-L1-P1
  const cy3 = upper.match(/DY3T-1\.0[1-4]-([A-D]\d+-L\d+-P[12])/);
  if (cy3) return `CY3-${cy3[1]}`;
  // DA5T-1-01-R1-C01 -> T1-G01-R1-C01
  const a5 = upper.match(/DA5T-(\d+)-(\d+)-(R\d+-C\d+)/);
  if (a5) return `T${a5[1]}-G${a5[2]}-${a5[3]}`;
  return upper;
}

export function buildCanonicalSlotMap(items: InventoryItem[]): Map<string, InventoryItem> {
  const map = new Map<string, InventoryItem>();
  items.forEach((it) => {
    if (!it || typeof it.quantity !== 'number' || it.quantity <= 0) return;
    const resolved = resolveCanonicalCoordinate({
      zone: it.zone,
      bayNumber: it.bayNumber,
      level: it.level,
      palletPosition: it.palletPosition,
      locatorCode: it.locatorCode,
    });
    map.set(resolved.canonicalLocator.toUpperCase(), it);
  });
  return map;
}

export function findItemAtCanonicalSlot(
  locatorCode: string,
  items: InventoryItem[]
): InventoryItem | null {
  const target = resolveCanonicalCoordinate({ locatorCode }).canonicalLocator.toUpperCase();
  const found = items.find((it) => {
    if (!it || typeof it.quantity !== 'number' || it.quantity <= 0) return false;
    const res = resolveCanonicalCoordinate({
      zone: it.zone,
      bayNumber: it.bayNumber,
      level: it.level,
      palletPosition: it.palletPosition,
      locatorCode: it.locatorCode,
    });
    return res.canonicalLocator.toUpperCase() === target;
  });
  return found || null;
}

export function resolveSlotEntry(
  params: {
    zone: StorageZone | string;
    bayNumber: number;
    level: ShelfLevel | number;
    palletPosition?: string;
    locatorCode?: string;
    item?: InventoryItem | null;
  },
  slotMap?: Map<string, InventoryItem>
): SelectedLocatorSlot {
  const resolved = resolveCanonicalCoordinate(params);
  const canonUpper = resolved.canonicalLocator.toUpperCase();
  const matchedItem = params.item !== undefined
    ? params.item
    : slotMap
    ? (slotMap.get(canonUpper) || null)
    : null;

  return {
    locatorCode: canonUpper,
    zone: resolved.zone,
    bayNumber: resolved.bayNumber,
    level: resolved.level,
    palletPosition: resolved.palletPosition,
    item: matchedItem,
    shortLabel: buildShortLocatorLabel(canonUpper),
  };
}

export interface SelectionCompatibilityResult {
  allowed: boolean;
  reason?: string;
}

export function canAddSlotToSelection(
  currentSelection: SelectedLocatorSlot[],
  candidate: SelectedLocatorSlot,
  isEn = false
): SelectionCompatibilityResult {
  if (currentSelection.length === 0) return { allowed: true };

  const first = currentSelection[0];
  const groupIsOccupied = Boolean(first.item);
  const candidateIsOccupied = Boolean(candidate.item);

  if (groupIsOccupied !== candidateIsOccupied) {
    return {
      allowed: false,
      reason: isEn
        ? (groupIsOccupied
            ? 'Cannot mix occupied pallets with empty slots in the same batch.'
            : 'Cannot mix empty slots with occupied pallets in the same batch.')
        : (groupIsOccupied
            ? 'ไม่สามารถเลือกช่องว่างปนกับพาเลทที่มีสินค้าอยู่ในกลุ่มเดียวกันได้'
            : 'ไม่สามารถเลือกพาเลทที่มีสินค้าปนกับช่องว่างในกลุ่มเดียวกันได้'),
    };
  }

  if (groupIsOccupied && first.item && candidate.item) {
    const baseModel = first.item.modelHE.trim().toUpperCase();
    const candModel = candidate.item.modelHE.trim().toUpperCase();
    if (baseModel !== candModel) {
      return {
        allowed: false,
        reason: isEn
          ? `Batch requires identical Part No. (${baseModel} ≠ ${candModel}).`
          : `เลือกแบบกลุ่มได้เฉพาะ Parts No. เดียวกันเท่านั้น (กลุ่มที่เลือกคือ ${baseModel} แต่ช่องนี้คือ ${candModel})`,
      };
    }
  }

  return { allowed: true };
}

export function toggleSlotInSelection(
  currentSelection: SelectedLocatorSlot[],
  candidate: SelectedLocatorSlot,
  isEn = false
): { next: SelectedLocatorSlot[]; error?: string } {
  const exists = currentSelection.some(
    (s) => s.locatorCode.toUpperCase() === candidate.locatorCode.toUpperCase()
  );
  if (exists) {
    return {
      next: currentSelection.filter(
        (s) => s.locatorCode.toUpperCase() !== candidate.locatorCode.toUpperCase()
      ),
    };
  }

  const check = canAddSlotToSelection(currentSelection, candidate, isEn);
  if (!check.allowed) {
    return { next: currentSelection, error: check.reason };
  }

  return { next: [...currentSelection, candidate] };
}

export function inferAreaFromZone(zone: string): ZoneAreaKey {
  const z = String(zone || '').trim().toUpperCase();
  if (z.startsWith('CY3') || z.startsWith('DY3T')) return 'CY3_RACK';
  if (z.startsWith('T') || z.startsWith('DA5T')) return 'A5_TENT';
  if (z.startsWith('X') || z.startsWith('DA4D-1')) return 'A4_FLOOR';
  if (/^R\d+$/.test(z) || z.startsWith('FR') || z.startsWith('DA2D')) return 'A2_RAIL';
  return 'A4_RACK';
}

export function enumerateSlotsForZone(
  areaKey: ZoneAreaKey,
  zoneId: string,
  items: InventoryItem[],
  options?: { a5Group?: number; rackBay?: number }
): SelectedLocatorSlot[] {
  const slotMap = buildCanonicalSlotMap(items);
  const results: SelectedLocatorSlot[] = [];

  if (areaKey === 'A2_RAIL') {
    for (let pos = 1; pos <= 8; pos++) {
      results.push(
        resolveSlotEntry(
          { zone: zoneId as StorageZone, bayNumber: pos, level: 1 },
          slotMap
        )
      );
    }
    return results;
  }

  if (areaKey === 'A4_FLOOR') {
    const z = zoneId.toUpperCase();
    const maxRows = z === 'X8' ? 4 : 6;
    const maxCols = ['X1', 'X2', 'X3', 'X4'].includes(z) ? 7 : 12;
    for (let row = 1; row <= maxRows; row++) {
      for (let col = 1; col <= maxCols; col++) {
        results.push(
          resolveSlotEntry(
            { zone: z as StorageZone, bayNumber: row, level: col as ShelfLevel },
            slotMap
          )
        );
      }
    }
    return results;
  }

  if (areaKey === 'A4_RACK') {
    const z = zoneId.toUpperCase();
    const maxBays = ['B', 'C', 'D', 'E', 'F'].includes(z) ? 12 : 5;
    const bayList = options?.rackBay ? [options.rackBay] : Array.from({ length: maxBays }, (_, i) => i + 1);
    for (const bay of bayList) {
      for (let lvl = 1; lvl <= 4; lvl++) {
        for (const pPos of ['P1', 'P2'] as const) {
          results.push(
            resolveSlotEntry(
              { zone: z as StorageZone, bayNumber: bay, level: lvl as ShelfLevel, palletPosition: pPos },
              slotMap
            )
          );
        }
      }
    }
    return results;
  }

  if (areaKey === 'CY3_RACK') {
    const z = zoneId.toUpperCase();
    const maxBays = z === 'CY3-B' || z === 'CY3-C' ? 23 : 25;
    const bayList = options?.rackBay ? [options.rackBay] : Array.from({ length: maxBays }, (_, i) => i + 1);
    for (const bay of bayList) {
      for (let lvl = 1; lvl <= 4; lvl++) {
        for (const pPos of ['P1', 'P2'] as const) {
          results.push(
            resolveSlotEntry(
              { zone: z as StorageZone, bayNumber: bay, level: lvl as ShelfLevel, palletPosition: pPos },
              slotMap
            )
          );
        }
      }
    }
    return results;
  }

  // A5_TENT
  const tentNum = String(zoneId).replace(/\D/g, '') || '1';
  const grpList = options?.a5Group ? [options.a5Group] : [1, 2, 3, 4, 5, 6, 7];
  for (const grp of grpList) {
    for (let row = 1; row <= 4; row++) {
      for (let col = 1; col <= 7; col++) {
        const locatorCode = `DA5T-${tentNum}-${String(grp).padStart(2, '0')}-R${row}-C${String(col).padStart(2, '0')}`;
        results.push(
          resolveSlotEntry(
            { zone: `T${tentNum}` as StorageZone, bayNumber: col, level: row as ShelfLevel, locatorCode },
            slotMap
          )
        );
      }
    }
  }
  return results;
}

export function autoPairEmptyDestinations(
  sourceSlots: SelectedLocatorSlot[],
  targetAreaKey: ZoneAreaKey,
  targetZoneId: string,
  items: InventoryItem[],
  options?: { a5Group?: number; rackBay?: number }
): {
  pairedTargets: (SelectedLocatorSlot | null)[];
  emptyPool: SelectedLocatorSlot[];
} {
  const sourceCodes = new Set(sourceSlots.map((s) => s.locatorCode.toUpperCase()));
  const allCandidates = enumerateSlotsForZone(targetAreaKey, targetZoneId, items, options);
  const emptyPool = allCandidates.filter(
    (slot) => !slot.item && !sourceCodes.has(slot.locatorCode.toUpperCase())
  );

  const pairedTargets = sourceSlots.map((_, idx) => emptyPool[idx] || null);
  return { pairedTargets, emptyPool };
}
