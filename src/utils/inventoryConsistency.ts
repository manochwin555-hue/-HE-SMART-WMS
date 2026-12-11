import { InventoryItem, MasterDataItem } from '../types';
import { resolveCanonicalCoordinate } from './locatorUtils';

/**
 * Retrieves standard pallet capacity for a given model from Master Data or default.
 * Defaults to 50 for Model 5006, 80 for Model 904/ADL74920904, or 80 fallback.
 */
export const getModelStdCapacity = (modelHE: string, masterData: MasterDataItem[] = []): number => {
  if (!modelHE) return 80;
  const clean = modelHE.trim().toUpperCase();

  // 1. Direct match in Master Data
  const master = masterData.find(m => m.modelHE.toUpperCase() === clean);
  if (master && master.stdQtyPerPallet && master.stdQtyPerPallet > 0) {
    return master.stdQtyPerPallet;
  }

  // 2. Known model rules (e.g., ACG74184707 = 88, ADL73081111 = 150, 5006 = 50, 904 = 80)
  if (clean.includes('ACG74184707') || clean.includes('4707')) {
    return 88;
  }
  if (clean.includes('ADL73081111') || clean.includes('81111')) {
    return 150;
  }
  if (clean.includes('5006')) {
    return 50;
  }
  if (clean.includes('904') || clean.includes('ADL74920904')) {
    return 80;
  }

  return 80;
};

export interface PalletCapacityEvaluation {
  isOvercapacity: boolean;
  capacityRatio: number; // e.g. 1.3 for 130%
  capacityPercent: number; // e.g. 130
  badgeColor: string;
  badgeTextColor: string;
  label: string;
  status: 'UNDER' | 'FULL' | 'OVER';
}

/**
 * Evaluates whether a pallet's quantity is within standard capacity, full, or overcapacity.
 */
export const evaluatePalletCapacity = (
  quantity: number,
  stdCapacity: number,
  language: 'th' | 'en' = 'th'
): PalletCapacityEvaluation => {
  const isEn = language === 'en';
  const cap = stdCapacity > 0 ? stdCapacity : 80;
  const qty = Math.max(0, quantity);
  const ratio = Number((qty / cap).toFixed(2));
  const percent = Math.round((qty / cap) * 100);

  if (qty > cap) {
    return {
      isOvercapacity: true,
      capacityRatio: ratio,
      capacityPercent: percent,
      badgeColor: 'bg-amber-500/20 border-amber-500/40 text-amber-300',
      badgeTextColor: 'text-amber-400',
      label: isEn ? `⚠️ Overcapacity (${percent}%) [Flexible Batch]` : `⚠️ เกินความจุพาเลท (${percent}%) [Flexible Batch]`,
      status: 'OVER'
    };
  }

  if (qty === cap) {
    return {
      isOvercapacity: false,
      capacityRatio: 1,
      capacityPercent: 100,
      badgeColor: 'bg-emerald-500/20 border-emerald-500/40 text-emerald-300',
      badgeTextColor: 'text-emerald-400',
      label: isEn ? '✅ Full Standard Pallet (100%)' : '✅ เต็มพาเลทมาตรฐาน (100%)',
      status: 'FULL'
    };
  }

  return {
    isOvercapacity: false,
    capacityRatio: ratio,
    capacityPercent: percent,
    badgeColor: 'bg-blue-500/20 border-blue-500/40 text-blue-300',
    badgeTextColor: 'text-blue-400',
    label: isEn ? `📦 Normal (${percent}%)` : `📦 ปกติ (${percent}%)`,
    status: 'UNDER'
  };
};

/**
 * Checks whether a zone/locator belongs to a multi-pallet rack (A4 Selective B-K or CY3)
 * where P1 vs P2 must be explicitly distinguished.
 */
export const isMultiPalletRackLocation = (zone?: string, locatorCode?: string): boolean => {
  const z = String(zone || '').trim().toUpperCase();
  const loc = String(locatorCode || '').trim().toUpperCase();
  if (['B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K'].includes(z)) return true;
  if (z.startsWith('CY3') || z.startsWith('DY3T')) return true;
  if (/^DA4D-[23]-/.test(loc) || /^DY3T-/.test(loc)) return true;
  return false;
};

/**
 * Checks whether pallet position (P1/P2) is explicitly specified on multi-pallet racks.
 */
export const hasExplicitPalletIdentity = (params: {
  zone?: string;
  locatorCode?: string;
  palletPosition?: string;
}): boolean => {
  if (!isMultiPalletRackLocation(params.zone, params.locatorCode)) {
    return Boolean((params.locatorCode && params.locatorCode.trim()) || (params.zone && String(params.zone).trim()));
  }
  const pos = String(params.palletPosition || '').trim().toUpperCase();
  if (pos === 'P1' || pos === 'P2') return true;
  const loc = String(params.locatorCode || '').trim().toUpperCase();
  return /-P[12](?:$|\b)/.test(loc);
};

/**
 * Canonical coordinate key helper to prevent phantom coordinate collisions.
 */
export const getPhysicalSlotKey = (item: {
  locatorCode?: string;
  zone: string;
  bayNumber: number;
  level: number;
  palletPosition?: string;
}): string => {
  const resolved = resolveCanonicalCoordinate({
    zone: item.zone,
    bayNumber: item.bayNumber,
    level: item.level,
    palletPosition: item.palletPosition,
    locatorCode: item.locatorCode
  });
  return resolved.canonicalLocator;
};

export interface SlotConflict {
  locatorKey: string;
  items: InventoryItem[];
  totalQty: number;
  models: string[];
  hasSameModelCollision: boolean;
  hasDifferentModelCollision: boolean;
  hasHoldItem: boolean;
}

/**
 * Detects all physical slots that currently contain more than 1 inventory item (same or different model).
 * Pure read-only analysis — never modifies items or generates synthetic IDs/lot numbers.
 */
export const detectSlotConflicts = (items: InventoryItem[]): SlotConflict[] => {
  if (!items || items.length === 0) return [];
  const slotMap = new Map<string, InventoryItem[]>();

  for (const item of items) {
    if (!item || typeof item.quantity !== 'number' || !Number.isFinite(item.quantity) || item.quantity <= 0) {
      continue;
    }
    if (!item.modelHE || !item.modelHE.trim()) {
      continue;
    }
    if ((!item.locatorCode || !item.locatorCode.trim()) && (!item.zone || !String(item.zone).trim())) {
      continue;
    }
    const key = getPhysicalSlotKey(item);
    const group = slotMap.get(key) || [];
    group.push(item);
    slotMap.set(key, group);
  }

  const conflicts: SlotConflict[] = [];
  slotMap.forEach((groupItems, locatorKey) => {
    if (groupItems.length <= 1) return;
    const uniqueModels = Array.from(new Set(groupItems.map(it => it.modelHE.trim().toUpperCase())));
    const hasDifferentModelCollision = uniqueModels.length > 1;
    const hasSameModelCollision = uniqueModels.length === 1 && groupItems.length > 1;
    const hasHoldItem = groupItems.some(it => Boolean(it.holdStatus) || it.agingStatus === 'EXPIRED' || it.agingStatus === 'CONDITION_NG');
    const totalQty = groupItems.reduce((sum, it) => sum + it.quantity, 0);
    conflicts.push({
      locatorKey,
      items: groupItems,
      totalQty,
      models: uniqueModels,
      hasSameModelCollision,
      hasDifferentModelCollision,
      hasHoldItem
    });
  });

  return conflicts;
};

export interface SlotValidationResult {
  allowed: boolean;
  reason?: string;
  existingItem?: InventoryItem;
  canMerge: boolean;
  projectedTotal?: number;
  stdCapacity?: number;
}

/**
 * Validates whether an incoming or transferred item can be placed into a slot.
 * Enforces rule:
 * - Reject unidentifiable/ambiguous multi-pallet rack coordinates (missing P1/P2).
 * - Reject placement if slot already contains one or more items (Strict Single-Item Occupancy Guard).
 */
export const validateSlotPlacement = (
  targetLocator: string | undefined,
  targetPalletPos: string | undefined,
  incomingModel: string,
  existingItems: InventoryItem[],
  incomingQty: number = 0,
  masterData: MasterDataItem[] = [],
  language: 'th' | 'en' = 'th',
  targetZone?: string
): SlotValidationResult => {
  const isEn = language === 'en';
  if (!targetLocator || !targetLocator.trim()) {
    return {
      allowed: false,
      canMerge: false,
      reason: isEn
        ? '⛔ Cannot determine target storage locator clearly — operation rejected.'
        : '⛔ ไม่สามารถระบุพิกัดจัดเก็บปลายทางได้แน่ชัด — ปฏิเสธการทำรายการ'
    };
  }

  if (isMultiPalletRackLocation(targetZone, targetLocator) && !hasExplicitPalletIdentity({ zone: targetZone, locatorCode: targetLocator, palletPosition: targetPalletPos })) {
    return {
      allowed: false,
      canMerge: false,
      reason: isEn
        ? `⛔ Ambiguous pallet position on rack ${targetLocator}: please specify P1 or P2 explicitly.`
        : `⛔ พิกัดบนแร็ค ${targetLocator} ระบุตำแหน่งพาเลทไม่ชัดเจน (กรุณาระบุ P1 หรือ P2)`
    };
  }

  if (!incomingModel) {
    return { allowed: true, canMerge: false };
  }

  const cleanTargetLoc = targetLocator.trim().toUpperCase();
  const cleanPos = (targetPalletPos || (cleanTargetLoc.includes('-P2') ? 'P2' : 'P1')).toUpperCase();

  const targetCanonical = resolveCanonicalCoordinate({
    locatorCode: cleanTargetLoc,
    palletPosition: cleanPos
  }).canonicalLocator.toUpperCase();

  const matchingItems = existingItems.filter(it => {
    if (!it || typeof it.quantity !== 'number' || it.quantity <= 0) return false;

    const itCanonical = resolveCanonicalCoordinate({
      locatorCode: it.locatorCode,
      zone: it.zone,
      bayNumber: it.bayNumber,
      level: it.level,
      palletPosition: it.palletPosition
    }).canonicalLocator.toUpperCase();

    if (itCanonical === targetCanonical) return true;
    if (it.locatorCode && it.locatorCode.trim().toUpperCase() === targetCanonical) return true;
    return false;
  });

  if (matchingItems.length === 0) {
    return {
      allowed: true,
      canMerge: false,
      projectedTotal: incomingQty,
      stdCapacity: getModelStdCapacity(incomingModel, masterData)
    };
  }

  const existing = matchingItems[0];
  const dateStr = existing.storageInDate ? new Date(existing.storageInDate).toLocaleDateString(isEn ? 'en-US' : 'th-TH') : '';
  const conflictNote = matchingItems.length > 1
    ? (isEn ? ` [CONFLICT: ${matchingItems.length} records in this slot]` : ` [CONFLICT: พบ ${matchingItems.length} รายการชนกันในช่องนี้]`)
    : '';

  return {
    allowed: false,
    reason: isEn
      ? `⛔ Locator ${cleanTargetLoc} is already occupied (Model: ${existing.modelHE}, Qty: ${existing.quantity.toLocaleString()} pcs${dateStr ? `, Inbound Date: ${dateStr}` : ''})${conflictNote} — cannot place stock here`
      : `⛔ พิกัด ${cleanTargetLoc} มีสินค้าจัดเก็บอยู่แล้ว (Model: ${existing.modelHE}, จำนวน: ${existing.quantity.toLocaleString()} ชิ้น${dateStr ? `, วันที่รับเข้า: ${dateStr}` : ''})${conflictNote} — ไม่สามารถวางสินค้าทับในตำแหน่งนี้ได้`,
    existingItem: existing,
    canMerge: false
  };
};

/**
 * Recalculates inventory consistency across all items in WMS WITHOUT losing or merging colliding items.
 * 1. Rejects items with non-positive/invalid quantity, empty model, or completely missing location identity.
 * 2. Preserves ALL colliding records (both same-model and different-model) with exact quantity & HOLD status.
 * 3. Never auto-merges or generates synthetic lot numbers.
 * 4. Updates computed capacity metrics (stdQtyPerPallet, fullPallets, looseQty, isOvercapacity, capacityRatio).
 */
export const recalculateInventoryConsistency = (
  items: InventoryItem[],
  masterData: MasterDataItem[] = []
): InventoryItem[] => {
  if (!items || items.length === 0) return [];

  const sanitizedList: InventoryItem[] = [];

  for (const rawItem of items) {
    if (!rawItem || typeof rawItem.quantity !== 'number' || !Number.isFinite(rawItem.quantity) || rawItem.quantity <= 0) {
      continue;
    }
    if (!rawItem.modelHE || !rawItem.modelHE.trim()) {
      continue;
    }
    const hasLoc = Boolean(rawItem.locatorCode && rawItem.locatorCode.trim());
    const hasZoneCoords = Boolean(rawItem.zone && String(rawItem.zone).trim() && Number.isFinite(Number(rawItem.bayNumber)) && Number(rawItem.bayNumber) >= 1);
    if (!hasLoc && !hasZoneCoords) {
      continue;
    }

    const stdCap = rawItem.stdQtyPerPallet && rawItem.stdQtyPerPallet > 0
      ? rawItem.stdQtyPerPallet
      : getModelStdCapacity(rawItem.modelHE, masterData);
    const capEval = evaluatePalletCapacity(rawItem.quantity, stdCap);

    sanitizedList.push({
      ...rawItem,
      stdQtyPerPallet: stdCap,
      fullPallets: Math.floor(rawItem.quantity / stdCap),
      looseQty: rawItem.quantity % stdCap,
      isOvercapacity: capEval.isOvercapacity,
      capacityRatio: capEval.capacityRatio
    });
  }

  return sanitizedList;
};
