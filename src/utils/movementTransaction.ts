import {
  InventoryItem,
  MasterDataItem,
  MovementLog,
  MovementType,
  ProductStorageType,
  ProductType,
  ProtectionMethod,
  ShelfLevel,
  StorageZone,
  WmsStats
} from '../types';
import { resolveCanonicalCoordinate } from './locatorUtils';
import {
  getModelStdCapacity,
  hasExplicitPalletIdentity,
  isMultiPalletRackLocation,
  recalculateInventoryConsistency,
  validateSlotPlacement
} from './inventoryConsistency';
import { calculateVinylWrappingStatus, getBangkokDate, getBangkokDateString } from './vinylWrappingRule';
import { resolveMainZoneName } from './movementReference';

export interface MovementInput {
  type: MovementType;
  scanInput: string;
  modelHE: string;
  zone: StorageZone;
  bayNumber: number;
  level: ShelfLevel;
  quantityCheck: number | null;
  actualQty: number;
  referenceSource?: 'QR' | 'MANUAL_REF' | 'NONE' | 'TRANSFER';
  useLine: string;
  remark: string;
  stdQtyPerPallet?: number;
  fullPallets?: number;
  looseQty?: number;
  protectionMethod?: ProtectionMethod;
  productType?: ProductType;
  productStorageType?: ProductStorageType;
  targetZone?: StorageZone;
  targetBayNumber?: number;
  targetLevel?: ShelfLevel;
  targetPalletPosition?: string;
  palletPosition?: string;
  locatorCode?: string;
  targetItemId?: string;
  targetLocatorCode?: string;
  inboundDate?: string;
  productionDate?: string;
  wrappingDate?: string;
  isEditMode?: boolean;
}

export interface MovementTransactionResult {
  ok: boolean;
  error?: string;
  items: InventoryItem[];
  logs: MovementLog[];
  stats: WmsStats;
}

export interface BatchMovementEntry {
  zone: StorageZone;
  bayNumber: number;
  level: ShelfLevel;
  palletPosition?: string;
  locatorCode: string;
  actualQty: number;
  targetItemId?: string;
  targetZone?: StorageZone;
  targetBayNumber?: number;
  targetLevel?: ShelfLevel;
  targetPalletPosition?: string;
  targetLocatorCode?: string;
}

export interface BatchMovementInput {
  type: MovementType;
  modelHE: string;
  useLine: string;
  remark: string;
  stdQtyPerPallet?: number;
  inboundDate?: string;
  productionDate?: string;
  entries: BatchMovementEntry[];
}

function resolveFacilityAndStorage(cleanZone: string): {
  storageType: 'RACK' | 'FLOW_RAIL' | 'FLOOR_STAGING';
  facilityId: string;
} {
  const zStr = String(cleanZone).toUpperCase();
  if (zStr.startsWith('CY3') || zStr.startsWith('DY3T')) {
    return { storageType: 'RACK', facilityId: 'FAC-CY3-TENT' };
  }
  if (zStr.startsWith('T') || zStr.startsWith('DA5T')) {
    return { storageType: 'FLOOR_STAGING', facilityId: 'FAC-A5-TENT' };
  }
  if (zStr.startsWith('X') || zStr.startsWith('DA4D-1')) {
    return { storageType: 'FLOOR_STAGING', facilityId: 'FAC-A4-FLOOR' };
  }
  if (zStr.startsWith('R') || zStr.startsWith('FR')) {
    return { storageType: 'FLOW_RAIL', facilityId: 'FAC-A2-RAIL' };
  }
  return { storageType: 'RACK', facilityId: 'FAC-A4-RACK' };
}

function resolveLocatorGroup(canonicalLocator: string): string {
  const loc = canonicalLocator.toUpperCase();
  if (loc.startsWith('DY3T')) return 'DY3T-1';
  if (loc.startsWith('DA2D-1')) return 'DA2D-1';
  if (loc.startsWith('DA5T')) return 'DA5T';
  if (loc.startsWith('DA4D-3')) return 'DA4D-3';
  if (loc.startsWith('DA4D-2')) return 'DA4D-2';
  return 'DA4D-1';
}

export interface OutboundQuarantineCheck {
  blocked: boolean;
  reason?: string;
}

const NG_WRAPPING_CONDITIONS = new Set(['TORN', 'LOOSE', 'WET', 'CONTAMINATED', 'OPEN']);
const BLOCKED_AGING_STATUSES = new Set(['EXPIRED', 'OVERDUE', 'CONDITION_NG', 'DATA_INCOMPLETE']);

/**
 * AUD-01 Quarantine OUT Guard:
 * Blocks OUT for EXPIRED, OVERDUE, CONDITION_NG, DATA_INCOMPLETE, NG wrapping conditions,
 * and holdStatus=true EXCEPT DUE_TODAY items without NG condition/reason (per Phase 1A decision).
 */
export function checkOutboundQuarantineBlock(
  item: InventoryItem,
  language: 'th' | 'en' = 'th'
): OutboundQuarantineCheck {
  const isEn = language === 'en';
  const condUpper = String(item.wrappingCondition || '').toUpperCase();
  const isNGCondition = NG_WRAPPING_CONDITIONS.has(condUpper);
  const statusUpper = String(item.agingStatus || '').toUpperCase();
  const isBlockedStatus = BLOCKED_AGING_STATUSES.has(statusUpper);
  const isNonDueHold =
    Boolean(item.holdStatus) &&
    (statusUpper !== 'DUE_TODAY' || isNGCondition || item.holdReason === 'Condition NG');

  if (!isBlockedStatus && !isNGCondition && !isNonDueHold) {
    return { blocked: false };
  }

  const detailReason =
    item.holdReason ||
    (isNGCondition
      ? (isEn ? `Damaged wrapping condition (${condUpper})` : `สภาพการห่อเสียหาย (${condUpper})`)
      : statusUpper);

  return {
    blocked: true,
    reason: isEn
      ? `OUT Blocked (Quarantine HOLD): ${item.modelHE} at ${item.locatorCode} [${statusUpper}] — ${detailReason}`
      : `ห้ามเบิกออก (Quarantine HOLD): ${item.modelHE} ที่ ${item.locatorCode} [${statusUpper}] — ${detailReason}`
  };
}

export function executeMovementTransaction(params: {
  data: MovementInput;
  items: InventoryItem[];
  logs: MovementLog[];
  stats: WmsStats;
  masterData: MasterDataItem[];
  language?: 'th' | 'en';
  now?: Date;
  uniqueSuffix?: string;
}): MovementTransactionResult {
  const { data, items, logs, stats, masterData, language = 'th', now = new Date(), uniqueSuffix } = params;
  const isEn = language === 'en';
  const idSuffix = uniqueSuffix ? `-${uniqueSuffix}` : '';

  const reject = (error: string): MovementTransactionResult => ({
    ok: false,
    error,
    items,
    logs,
    stats
  });

  const {
    type,
    scanInput,
    modelHE,
    zone,
    bayNumber,
    level,
    quantityCheck,
    actualQty,
    referenceSource,
    useLine,
    remark,
    stdQtyPerPallet = 80,
    fullPallets,
    looseQty,
    protectionMethod = 'NOT_APPLICABLE',
    productType,
    productStorageType,
    targetZone,
    targetBayNumber,
    targetLevel,
    targetPalletPosition,
    palletPosition,
    locatorCode: incomingLocatorCode,
    targetItemId,
    targetLocatorCode: incomingTargetLocatorCode,
    inboundDate,
    productionDate,
    wrappingDate,
    isEditMode
  } = data;

  const cleanModel = (modelHE || '').trim().toUpperCase();
  if (!cleanModel) {
    return reject(isEn ? 'Part No. (Model HE) is required.' : 'กรุณาระบุรหัสสินค้า (Parts No)');
  }

  if (typeof actualQty !== 'number' || !Number.isFinite(actualQty) || actualQty <= 0) {
    return reject(isEn ? 'Quantity must be a valid number greater than 0.' : 'จำนวนสินค้าต้องเป็นตัวเลขที่ถูกต้องและมากกว่า 0');
  }

  if (isMultiPalletRackLocation(String(zone), incomingLocatorCode) && !hasExplicitPalletIdentity({
    zone: String(zone),
    locatorCode: incomingLocatorCode,
    palletPosition
  }) && !targetItemId) {
    return reject(
      isEn
        ? 'Ambiguous rack pallet position: please specify P1 or P2 explicitly.'
        : 'ไม่สามารถระบุตำแหน่งพาเลทบนแร็คได้ชัดเจน (กรุณาระบุ P1 หรือ P2)'
    );
  }

  const resolved = resolveCanonicalCoordinate({
    zone,
    bayNumber,
    level,
    palletPosition,
    locatorCode: incomingLocatorCode
  });

  const locatorCode = resolved.canonicalLocator;
  const cleanZone = resolved.zone;
  const cleanPalletPos = resolved.palletPosition || palletPosition;
  const { storageType, facilityId } = resolveFacilityAndStorage(String(cleanZone));
  const hasValidReference =
    type !== 'TRANSFER' &&
    referenceSource !== 'NONE' &&
    typeof quantityCheck === 'number' &&
    Number.isFinite(quantityCheck) &&
    quantityCheck > 0;
  const resolvedReferenceSource: 'QR' | 'MANUAL_REF' | 'NONE' | 'TRANSFER' =
    type === 'TRANSFER'
      ? 'TRANSFER'
      : hasValidReference
      ? referenceSource === 'QR'
        ? 'QR'
        : 'MANUAL_REF'
      : 'NONE';
  const storedQuantityCheck: number | null = hasValidReference ? quantityCheck : null;
  const qtyGap: number | null =
    storedQuantityCheck !== null ? actualQty - storedQuantityCheck : null;

  const updatedItems = items.map(it => ({ ...it }));

  // Strictly match source item (never fallback P2 -> P1)
  let existingIndex = -1;
  if (targetItemId) {
    existingIndex = updatedItems.findIndex(it => it.id === targetItemId);
  } else {
    const candidateIndices: number[] = [];
    updatedItems.forEach((it, idx) => {
      const itResolved = resolveCanonicalCoordinate({
        zone: it.zone,
        bayNumber: it.bayNumber,
        level: it.level,
        palletPosition: it.palletPosition,
        locatorCode: it.locatorCode
      });
      if (itResolved.canonicalLocator.toUpperCase() === locatorCode.toUpperCase()) {
        // When explicitly targeting P2, never match an item marked P1
        if (cleanPalletPos && it.palletPosition && it.palletPosition.toUpperCase() !== cleanPalletPos.toUpperCase()) {
          return;
        }
        candidateIndices.push(idx);
      }
    });

    if (candidateIndices.length > 1 && (type === 'OUT' || type === 'TRANSFER')) {
      return reject(
        isEn
          ? `Slot conflict at ${locatorCode}: multiple items found without an exact pallet ID selection.`
          : `พบรายการซ้ำซ้อนที่พิกัด ${locatorCode} กรุณาเลือกรายการพาเลทที่ต้องการทำรายการโดยตรง`
      );
    }
    if (candidateIndices.length === 1) {
      existingIndex = candidateIndices[0];
    }
  }

  const effectiveStdCapacity = stdQtyPerPallet > 0 ? stdQtyPerPallet : getModelStdCapacity(cleanModel, masterData);
  let targetLocText = locatorCode;
  let logHoldStatus: boolean | undefined = undefined;
  let logHoldReason: string | undefined = undefined;
  let sourceLocForLog = locatorCode;

  let logScanStatus: MovementLog['scanStatus'] = 'DONE';
  let logEditedAt: string | undefined = undefined;
  let logEditSummary: string | undefined = undefined;
  let logRemarkText = remark?.trim() || '';
  let logDetailText: string | undefined = undefined;
  let logStdCapacity: number | undefined = undefined;
  let logProdDate: string | undefined = undefined;
  let logInboundDate: string | undefined = undefined;

  if (type === 'IN' && isEditMode) {
    if (existingIndex < 0) {
      return reject(
        isEn
          ? `Original stock item not found at ${locatorCode}. Cannot edit.`
          : `ไม่พบรายการสต็อกเดิมที่พิกัด ${locatorCode} — ไม่สามารถแก้ไขข้อมูลได้`
      );
    }

    const existingItem = updatedItems[existingIndex];
    sourceLocForLog = existingItem.locatorCode || locatorCode;
    targetLocText = sourceLocForLog;
    logHoldStatus = existingItem.holdStatus;
    logHoldReason = existingItem.holdReason;

    const cleanProdDate = productionDate && /^\d{4}-\d{2}-\d{2}$/.test(productionDate.trim())
      ? productionDate.trim()
      : existingItem.productionDate;
    const cleanWrapDate = wrappingDate && /^\d{4}-\d{2}-\d{2}$/.test(wrappingDate.trim())
      ? wrappingDate.trim()
      : undefined;

    const todayBkkStr = getBangkokDateString(now);
    const originalInboundStr = existingItem.storageInDate
      ? existingItem.storageInDate.slice(0, 10)
      : todayBkkStr;
    const inboundBkkMidnight = getBangkokDate(
      /^\d{4}-\d{2}-\d{2}$/.test(originalInboundStr) ? originalInboundStr : todayBkkStr
    );
    const nowBkkMidnight = getBangkokDate(todayBkkStr);
    const inboundAgingDays = Math.max(
      0,
      Math.round((nowBkkMidnight.getTime() - inboundBkkMidnight.getTime()) / (1000 * 60 * 60 * 24))
    );

    let agingStatusVal: InventoryItem['agingStatus'] = existingItem.agingStatus || 'SAFE';
    let holdStatusVal = Boolean(existingItem.holdStatus);
    let holdReasonVal = existingItem.holdReason;
    let agingStartDateStr = existingItem.agingStartDate;
    let dueDateStr = existingItem.dueDate;
    let computedAgingDays = existingItem.storageInDate ? inboundAgingDays : (existingItem.agingDays || 0);

    if (existingItem.protectionMethod === 'VINYL_WRAPPING') {
      const vinylRes = calculateVinylWrappingStatus(
        cleanProdDate,
        cleanWrapDate,
        existingItem.wrappingCondition || 'OK',
        now,
        language
      );
      agingStatusVal = vinylRes.agingStatus;
      holdStatusVal = vinylRes.holdStatus;
      holdReasonVal = vinylRes.holdReason;
      agingStartDateStr = vinylRes.agingStartDate;
      dueDateStr = vinylRes.dueDate;
      computedAgingDays = vinylRes.ageDays;
    }

    const masterMatch = masterData.find(
      m => m.modelHE.trim().toUpperCase() === cleanModel
    );
    const nextPartName =
      masterMatch?.partName ||
      (cleanModel === existingItem.modelHE.trim().toUpperCase()
        ? existingItem.partName
        : `Part ${cleanModel}`);

    const diffs: string[] = [];
    if (existingItem.modelHE.trim().toUpperCase() !== cleanModel) {
      diffs.push(`Model: ${existingItem.modelHE} -> ${cleanModel}`);
    }
    if (existingItem.quantity !== actualQty) {
      diffs.push(`${isEn ? 'Qty' : 'จำนวน'}: ${existingItem.quantity} -> ${actualQty}`);
    }
    if ((existingItem.stdQtyPerPallet || 0) !== effectiveStdCapacity) {
      diffs.push(`${isEn ? 'Cap' : 'ความจุ'}: ${existingItem.stdQtyPerPallet || '-'} -> ${effectiveStdCapacity}`);
    }
    if ((existingItem.useLine || '') !== (useLine || '')) {
      diffs.push(`${isEn ? 'Line' : 'ไลน์'}: ${existingItem.useLine || '-'} -> ${useLine}`);
    }
    if ((existingItem.productionDate || '') !== (cleanProdDate || '')) {
      diffs.push(`${isEn ? 'ProdDate' : 'วันผลิต'}: ${existingItem.productionDate || '-'} -> ${cleanProdDate || '-'}`);
    }
    if ((existingItem.wrappingDate || '') !== (cleanWrapDate || '')) {
      diffs.push(`${isEn ? 'WrapDate' : 'วันห่อ'}: ${existingItem.wrappingDate || '-'} -> ${cleanWrapDate || '-'}`);
    }

    updatedItems[existingIndex] = {
      ...existingItem,
      // Keep original identity, locator coordinates, and inbound date locked
      id: existingItem.id,
      locatorCode: existingItem.locatorCode,
      zone: existingItem.zone,
      bayNumber: existingItem.bayNumber,
      level: existingItem.level,
      palletPosition: existingItem.palletPosition,
      storageType: existingItem.storageType,
      facilityId: existingItem.facilityId,
      storageInDate: existingItem.storageInDate,
      // Apply edited values
      modelHE: cleanModel,
      partName: nextPartName,
      quantity: actualQty,
      stdQtyPerPallet: effectiveStdCapacity,
      fullPallets: Math.floor(actualQty / effectiveStdCapacity),
      looseQty: actualQty % effectiveStdCapacity,
      useLine: useLine || existingItem.useLine,
      productionDate: cleanProdDate,
      wrappingDate: cleanWrapDate,
      remark,
      qrCode: scanInput || existingItem.qrCode,
      agingDays: computedAgingDays,
      agingStatus: agingStatusVal,
      holdStatus: holdStatusVal,
      holdReason: holdReasonVal,
      agingStartDate: agingStartDateStr,
      dueDate: dueDateStr
    };

    logScanStatus = 'EDITED';
    logEditedAt = now.toISOString();
    logEditSummary = diffs.length > 0
      ? diffs.join(' · ')
      : (isEn ? 'Updated existing inbound details' : 'อัปเดตข้อมูลรับเข้าเดิม');
    logDetailText = isEn ? 'Edited Stock IN Record' : 'แก้ไขข้อมูลรับเข้าเดิม';
    logRemarkText = remark?.trim() || '';
    logStdCapacity = effectiveStdCapacity;
    logProdDate = cleanProdDate;
    logInboundDate = originalInboundStr;
  } else if (type === 'IN') {
    const placementVal = validateSlotPlacement(
      locatorCode,
      cleanPalletPos,
      cleanModel,
      updatedItems,
      actualQty,
      masterData,
      language,
      String(cleanZone)
    );
    if (!placementVal.allowed) {
      return reject(placementVal.reason || (isEn ? 'Placement rejected for this slot.' : 'ไม่อนุญาตให้วางสินค้าในพิกัดนี้'));
    }

    const todayBkkStr = getBangkokDateString(now);
    const effectiveInboundDate = inboundDate && /^\d{4}-\d{2}-\d{2}$/.test(inboundDate.trim())
      ? inboundDate.trim()
      : todayBkkStr;
    const cleanProdDate = productionDate && /^\d{4}-\d{2}-\d{2}$/.test(productionDate.trim())
      ? productionDate.trim()
      : undefined;
    const cleanWrapDate = wrappingDate && /^\d{4}-\d{2}-\d{2}$/.test(wrappingDate.trim())
      ? wrappingDate.trim()
      : undefined;

    const inboundBkkMidnight = getBangkokDate(effectiveInboundDate);
    const nowBkkMidnight = getBangkokDate(todayBkkStr);
    const inboundAgingDays = Math.max(0, Math.round((nowBkkMidnight.getTime() - inboundBkkMidnight.getTime()) / (1000 * 60 * 60 * 24)));
    const storedInboundTimestamp = effectiveInboundDate === todayBkkStr
      ? now.toISOString()
      : `${effectiveInboundDate}T00:00:00+07:00`;

    let agingStatusVal: InventoryItem['agingStatus'] = 'SAFE';
    let holdStatusVal = false;
    let holdReasonVal: string | undefined = undefined;
    let agingStartDateStr: string | undefined = undefined;
    let dueDateStr: string | undefined = undefined;
    let computedAgingDays = inboundAgingDays;

    if (protectionMethod === 'VINYL_WRAPPING') {
      const vinylRes = calculateVinylWrappingStatus(cleanProdDate, cleanWrapDate, 'OK', now, language);
      agingStatusVal = vinylRes.agingStatus;
      holdStatusVal = vinylRes.holdStatus;
      holdReasonVal = vinylRes.holdReason;
      agingStartDateStr = vinylRes.agingStartDate;
      dueDateStr = vinylRes.dueDate;
      computedAgingDays = vinylRes.ageDays;
    }

    const newItem: InventoryItem = {
      id: `item-${cleanZone}${bayNumber}-${level}-${cleanPalletPos || 'P1'}-${now.getTime()}${idSuffix}`,
      modelHE: cleanModel,
      partName: `Part ${cleanModel}`,
      quantity: actualQty,
      stdQtyPerPallet: effectiveStdCapacity,
      fullPallets: fullPallets ?? Math.floor(actualQty / effectiveStdCapacity),
      looseQty: looseQty ?? (actualQty % effectiveStdCapacity),
      qrCode: scanInput,
      locatorCode,
      zone: cleanZone,
      bayNumber,
      level,
      palletPosition: cleanPalletPos as 'P1' | 'P2' | undefined,
      storageType,
      facilityId,
      useLine,
      storageInDate: storedInboundTimestamp,
      agingDays: computedAgingDays,
      agingStatus: agingStatusVal,
      priorityUse: false,
      remark,
      protectionMethod,
      productType,
      productStorageType,
      wrappingCondition: protectionMethod === 'VINYL_WRAPPING' ? 'OK' : 'NOT_INSPECTED',
      holdStatus: holdStatusVal,
      holdReason: holdReasonVal,
      agingStartDate: agingStartDateStr,
      dueDate: dueDateStr,
      productionDate: cleanProdDate,
      wrappingDate: cleanWrapDate
    };
    updatedItems.push(newItem);
    logStdCapacity = effectiveStdCapacity;
    logProdDate = cleanProdDate;
    logInboundDate = effectiveInboundDate;
  } else if (type === 'TRANSFER') {
    if (!targetZone || !targetBayNumber || !targetLevel) {
      return reject(isEn ? 'Target location is incomplete.' : 'กรุณาระบุพิกัดปลายทางให้ครบถ้วน');
    }
    if (existingIndex < 0) {
      return reject(
        isEn
          ? `Source pallet not found at ${locatorCode}. Cannot transfer.`
          : `ไม่พบพาเลทต้นทางที่พิกัด ${locatorCode} — ปฏิเสธการย้ายพิกัด`
      );
    }

    const sourceItem = updatedItems[existingIndex];
    sourceLocForLog = sourceItem.locatorCode || locatorCode;
    logHoldStatus = sourceItem.holdStatus;
    logHoldReason = sourceItem.holdReason;

    if (actualQty > sourceItem.quantity) {
      return reject(
        isEn
          ? `Transfer quantity (${actualQty}) exceeds available quantity (${sourceItem.quantity}) at ${sourceLocForLog}.`
          : `จำนวนที่ต้องการย้าย (${actualQty.toLocaleString()}) เกินยอดคงเหลือ (${sourceItem.quantity.toLocaleString()} ชิ้น) ที่ ${sourceLocForLog}`
      );
    }

    const targetIsRack = isMultiPalletRackLocation(String(targetZone), incomingTargetLocatorCode);
    const resolvedTarget = resolveCanonicalCoordinate({
      zone: targetZone,
      bayNumber: targetBayNumber,
      level: targetLevel,
      palletPosition: targetIsRack ? (targetPalletPosition || 'P1') : undefined,
      locatorCode: incomingTargetLocatorCode
    });
    const targetLocatorCode = resolvedTarget.canonicalLocator;

    if (sourceLocForLog.toUpperCase() === targetLocatorCode.toUpperCase()) {
      return reject(
        isEn
          ? `Destination ${targetLocatorCode} must be different from source ${sourceLocForLog}.`
          : `พิกัดปลายทาง (${targetLocatorCode}) ต้องไม่ซ้ำกับพิกัดต้นทาง (${sourceLocForLog})`
      );
    }

    const { storageType: targetStorageType, facilityId: targetFacilityId } = resolveFacilityAndStorage(String(resolvedTarget.zone));

    const transferPlacementVal = validateSlotPlacement(
      targetLocatorCode,
      resolvedTarget.palletPosition,
      cleanModel,
      updatedItems,
      actualQty,
      masterData,
      language,
      String(resolvedTarget.zone)
    );
    if (!transferPlacementVal.allowed) {
      return reject(transferPlacementVal.reason || (isEn ? 'Target slot is already occupied.' : 'พิกัดปลายทางมีสินค้าอยู่แล้ว'));
    }

    const remaining = sourceItem.quantity - actualQty;
    if (remaining <= 0) {
      updatedItems.splice(existingIndex, 1);
    } else {
      updatedItems[existingIndex].quantity = remaining;
      const srcCap = sourceItem.stdQtyPerPallet || effectiveStdCapacity;
      updatedItems[existingIndex].fullPallets = Math.floor(remaining / srcCap);
      updatedItems[existingIndex].looseQty = remaining % srcCap;
    }

    const transferStdCap = sourceItem.stdQtyPerPallet || getModelStdCapacity(cleanModel, masterData) || effectiveStdCapacity;
    const transferRemark = remark?.trim()
      ? `${remark.trim()} (${sourceLocForLog} -> ${targetLocatorCode})`
      : (isEn ? `Moved ${sourceLocForLog} -> ${targetLocatorCode}` : `ย้ายจาก ${sourceLocForLog} -> ${targetLocatorCode}`);

    const transferredItem: InventoryItem = {
      ...sourceItem,
      id: `item-${resolvedTarget.zone}${resolvedTarget.bayNumber}-${resolvedTarget.level}-${resolvedTarget.palletPosition || 'P1'}-${now.getTime()}${idSuffix}`,
      modelHE: cleanModel,
      partName: sourceItem.partName || `Part ${cleanModel}`,
      quantity: actualQty,
      stdQtyPerPallet: transferStdCap,
      fullPallets: Math.floor(actualQty / transferStdCap),
      looseQty: actualQty % transferStdCap,
      qrCode: sourceItem.qrCode || scanInput,
      locatorCode: targetLocatorCode,
      zone: resolvedTarget.zone,
      bayNumber: resolvedTarget.bayNumber,
      level: resolvedTarget.level,
      palletPosition: resolvedTarget.palletPosition as 'P1' | 'P2' | undefined,
      storageType: targetStorageType,
      facilityId: targetFacilityId,
      useLine: sourceItem.useLine || useLine,
      remark: transferRemark
    };
    updatedItems.push(transferredItem);
    targetLocText = targetLocatorCode;
    logStdCapacity = transferStdCap;
    logProdDate = sourceItem.productionDate;
    logInboundDate = sourceItem.storageInDate ? sourceItem.storageInDate.slice(0, 10) : undefined;
  } else {
    // OUT (Atomic check: source pallet must exist and actualQty <= balance)
    if (existingIndex < 0) {
      return reject(
        isEn
          ? `Source pallet not found at ${locatorCode}. Cannot issue OUT.`
          : `ไม่พบพาเลทต้นทางที่พิกัด ${locatorCode} — ปฏิเสธการเบิกออก`
      );
    }

    const sourceItem = updatedItems[existingIndex];
    sourceLocForLog = sourceItem.locatorCode || locatorCode;
    logHoldStatus = sourceItem.holdStatus;
    logHoldReason = sourceItem.holdReason;

    const quarantineCheck = checkOutboundQuarantineBlock(sourceItem, language);
    if (quarantineCheck.blocked) {
      return reject(quarantineCheck.reason || (isEn ? 'Quarantine HOLD item cannot be issued OUT.' : 'สินค้าติดสถานะ HOLD ห้ามเบิกออก'));
    }

    if (actualQty > sourceItem.quantity) {
      return reject(
        isEn
          ? `Issue quantity (${actualQty.toLocaleString()}) exceeds available stock (${sourceItem.quantity.toLocaleString()} pcs) at ${sourceLocForLog}.`
          : `จำนวนที่ต้องการเบิก (${actualQty.toLocaleString()}) เกินยอดคงเหลือ (${sourceItem.quantity.toLocaleString()} ชิ้น) ที่ ${sourceLocForLog}`
      );
    }

    const remaining = sourceItem.quantity - actualQty;
    if (remaining <= 0) {
      updatedItems.splice(existingIndex, 1);
    } else {
      updatedItems[existingIndex].quantity = remaining;
      const stdCap = sourceItem.stdQtyPerPallet || effectiveStdCapacity;
      updatedItems[existingIndex].fullPallets = Math.floor(remaining / stdCap);
      updatedItems[existingIndex].looseQty = remaining % stdCap;
    }
    targetLocText = sourceLocForLog;
    logStdCapacity = sourceItem.stdQtyPerPallet || getModelStdCapacity(cleanModel, masterData) || effectiveStdCapacity;
    logProdDate = sourceItem.productionDate;
    logInboundDate = sourceItem.storageInDate ? sourceItem.storageInDate.slice(0, 10) : undefined;
  }

  const sanitizedItems = recalculateInventoryConsistency(updatedItems, masterData);
  const calculatedTotalBalance = sanitizedItems.reduce((acc, it) => acc + it.quantity, 0);
  const calculatedModelBalance = sanitizedItems
    .filter(it => it.modelHE.trim().toUpperCase() === cleanModel)
    .reduce((acc, it) => acc + it.quantity, 0);

  const resolvedGroup = resolveLocatorGroup(targetLocText);
  const newLog: MovementLog = {
    id: isEditMode ? `log-edit-${now.getTime()}${idSuffix}` : `log-${now.getTime()}${idSuffix}`,
    scanInput,
    type,
    modelHE: cleanModel,
    locatorCode: targetLocText,
    locatorGroup: resolvedGroup,
    mainZoneName: resolveMainZoneName(targetLocText, resolvedGroup, false),
    locatorDetail:
      logDetailText ||
      (type === 'TRANSFER'
        ? (isEn ? `Moved from ${sourceLocForLog} to ${targetLocText}` : `ย้ายพิกัดจาก ${sourceLocForLog} ไปยัง ${targetLocText}`)
        : (isEn ? `Floor/Rack Level ${level}` : `วางพื้น/Rack ชั้น ${level}`)),
    quantityCheck: storedQuantityCheck,
    actualQty,
    qtyGap,
    referenceSource: resolvedReferenceSource,
    balanceQty: calculatedModelBalance,
    useLine,
    scanStatus: logScanStatus,
    editedAt: logEditedAt,
    editSummary: logEditSummary,
    stdQtyPerPallet: logStdCapacity,
    productionDate: logProdDate,
    inboundDate: logInboundDate,
    issueDate: now.toISOString().slice(0, 10),
    createdOn: now.toISOString().replace('T', ' ').slice(0, 19),
    remark: logRemarkText,
    holdStatus: logHoldStatus,
    holdReason: logHoldReason
  };

  const nextStats: WmsStats = {
    ...stats,
    totalBalanceUnits: calculatedTotalBalance,
    todayInScanCount: type === 'IN' && !isEditMode ? stats.todayInScanCount + 1 : stats.todayInScanCount,
    todayOutScanCount: type === 'OUT' ? stats.todayOutScanCount + 1 : stats.todayOutScanCount,
    occupiedRacksCount: sanitizedItems.length
  };

  return {
    ok: true,
    items: sanitizedItems,
    logs: [newLog, ...logs],
    stats: nextStats
  };
}

export function executeRelocateTransaction(params: {
  itemId: string;
  newZone: string;
  newBay: number;
  newLevel: number;
  newPalletPosition?: string;
  newLocatorCode?: string;
  items: InventoryItem[];
  logs: MovementLog[];
  stats: WmsStats;
  masterData: MasterDataItem[];
  language?: 'th' | 'en';
  now?: Date;
}): MovementTransactionResult {
  const {
    itemId,
    newZone,
    newBay,
    newLevel,
    newPalletPosition,
    newLocatorCode: incomingTargetLocatorCode,
    items,
    logs,
    stats,
    masterData,
    language = 'th',
    now = new Date()
  } = params;
  const isEn = language === 'en';

  const reject = (error: string): MovementTransactionResult => ({
    ok: false,
    error,
    items,
    logs,
    stats
  });

  const targetItem = items.find(i => i.id === itemId);
  if (!targetItem) {
    return reject(isEn ? 'Source item not found for relocation.' : 'ไม่พบรายการต้นทางสำหรับการย้ายพิกัด');
  }

  const targetIsRack = isMultiPalletRackLocation(String(newZone), incomingTargetLocatorCode);
  if (targetIsRack && !hasExplicitPalletIdentity({
    zone: String(newZone),
    locatorCode: incomingTargetLocatorCode,
    palletPosition: newPalletPosition
  }) && !targetItem.palletPosition && !incomingTargetLocatorCode) {
    return reject(
      isEn
        ? 'Ambiguous rack pallet position: please specify P1 or P2 explicitly.'
        : 'ไม่สามารถระบุตำแหน่งพาเลทปลายทางบนแร็คได้ชัดเจน (กรุณาระบุ P1 หรือ P2)'
    );
  }

  const oldLocator = targetItem.locatorCode;
  const resolvedTarget = resolveCanonicalCoordinate({
    zone: newZone,
    bayNumber: newBay,
    level: newLevel,
    palletPosition: targetIsRack ? (newPalletPosition || targetItem.palletPosition || 'P1') : undefined,
    locatorCode: incomingTargetLocatorCode
  });
  const targetLocatorCode = resolvedTarget.canonicalLocator;

  if (oldLocator.toUpperCase() === targetLocatorCode.toUpperCase()) {
    return reject(
      isEn
        ? `Destination ${targetLocatorCode} must be different from source ${oldLocator}.`
        : `พิกัดปลายทาง (${targetLocatorCode}) ต้องไม่ซ้ำกับพิกัดต้นทาง (${oldLocator})`
    );
  }

  const placementVal = validateSlotPlacement(
    targetLocatorCode,
    resolvedTarget.palletPosition,
    targetItem.modelHE,
    items,
    targetItem.quantity,
    masterData,
    language,
    String(resolvedTarget.zone)
  );
  if (!placementVal.allowed) {
    return reject(placementVal.reason || (isEn ? 'Target slot is already occupied.' : 'พิกัดปลายทางมีสินค้าอยู่แล้ว'));
  }

  const { storageType: targetStorageType, facilityId: targetFacilityId } = resolveFacilityAndStorage(String(resolvedTarget.zone));

  const updatedItems = items.map(it => {
    if (it.id !== itemId) return { ...it };
    return {
      ...it,
      zone: resolvedTarget.zone,
      bayNumber: resolvedTarget.bayNumber,
      level: resolvedTarget.level,
      palletPosition: resolvedTarget.palletPosition as 'P1' | 'P2' | undefined,
      storageType: targetStorageType,
      facilityId: targetFacilityId,
      locatorCode: targetLocatorCode,
      remark: isEn ? `Moved ${oldLocator} -> ${targetLocatorCode}` : `ย้ายจาก ${oldLocator} -> ${targetLocatorCode}`
    };
  });

  const sanitizedItems = recalculateInventoryConsistency(updatedItems, masterData);
  const calculatedTotalBalance = sanitizedItems.reduce((acc, it) => acc + it.quantity, 0);
  const cleanRelocModel = targetItem.modelHE.trim().toUpperCase();
  const calculatedModelBalance = sanitizedItems
    .filter(it => it.modelHE.trim().toUpperCase() === cleanRelocModel)
    .reduce((acc, it) => acc + it.quantity, 0);

  const relocGroup = resolveLocatorGroup(targetLocatorCode);
  const newLog: MovementLog = {
    id: `log-reloc-${now.getTime()}`,
    scanInput: `${targetItem.modelHE}_RELOC_${targetLocatorCode}`,
    type: 'TRANSFER',
    modelHE: targetItem.modelHE,
    locatorCode: targetLocatorCode,
    locatorGroup: relocGroup,
    mainZoneName: resolveMainZoneName(targetLocatorCode, relocGroup, false),
    locatorDetail: isEn
      ? `Relocated ${oldLocator} -> ${targetLocatorCode}`
      : `ย้ายตำแหน่งจาก ${oldLocator} ไปยัง ${targetLocatorCode}`,
    quantityCheck: null,
    actualQty: targetItem.quantity,
    qtyGap: null,
    referenceSource: 'TRANSFER',
    balanceQty: calculatedModelBalance,
    useLine: targetItem.useLine,
    scanStatus: 'DONE',
    stdQtyPerPallet: targetItem.stdQtyPerPallet || getModelStdCapacity(cleanRelocModel, masterData),
    productionDate: targetItem.productionDate,
    inboundDate: targetItem.storageInDate ? targetItem.storageInDate.slice(0, 10) : undefined,
    issueDate: now.toISOString().slice(0, 10),
    createdOn: now.toISOString().replace('T', ' ').slice(0, 19),
    remark: targetItem.remark || '',
    holdStatus: targetItem.holdStatus,
    holdReason: targetItem.holdReason
  };

  const nextStats: WmsStats = {
    ...stats,
    totalBalanceUnits: calculatedTotalBalance,
    occupiedRacksCount: sanitizedItems.length
  };

  return {
    ok: true,
    items: sanitizedItems,
    logs: [newLog, ...logs],
    stats: nextStats
  };
}

export function executeBatchMovementTransaction(params: {
  batch: BatchMovementInput;
  items: InventoryItem[];
  logs: MovementLog[];
  stats: WmsStats;
  masterData: MasterDataItem[];
  language?: 'th' | 'en';
  now?: Date;
}): MovementTransactionResult {
  const { batch, items, logs, stats, masterData, language = 'th', now = new Date() } = params;
  const isEn = language === 'en';

  const reject = (error: string): MovementTransactionResult => ({
    ok: false,
    error,
    items,
    logs,
    stats
  });

  const { type, modelHE, useLine, remark, stdQtyPerPallet = 0, inboundDate, productionDate, entries } = batch;
  const cleanModel = (modelHE || '').trim().toUpperCase();

  if (!entries || entries.length === 0) {
    return reject(isEn ? 'Please select at least 1 locator.' : 'กรุณาเลือกพิกัดอย่างน้อย 1 ตำแหน่ง');
  }
  if (!cleanModel) {
    return reject(isEn ? 'Part No. (Model HE) is required.' : 'กรุณาระบุรหัสสินค้า (Parts No)');
  }

  if (type === 'IN') {
    if (!(useLine || '').trim()) {
      return reject(isEn ? 'Production Line is required.' : 'กรุณาเลือกไลน์ที่ผลิต (Production Line)');
    }
    if (!Number.isFinite(stdQtyPerPallet) || stdQtyPerPallet <= 0) {
      return reject(isEn ? 'Standard Pallet Capacity must be greater than 0.' : 'กรุณากรอกความจุมาตรฐานต่อพาเลทให้มากกว่า 0');
    }
    if (!(productionDate || '').trim() || !/^\d{4}-\d{2}-\d{2}$/.test(productionDate!.trim())) {
      return reject(isEn ? 'Production Date is required.' : 'กรุณาระบุวันที่ผลิต (Production Date)');
    }
  } else if (type === 'OUT') {
    if (!(useLine || '').trim()) {
      return reject(isEn ? 'Target Use Line is required.' : 'กรุณาเลือกไลน์ที่นำไปใช้ (Target Use Line)');
    }
  }

  // Validate unique canonical source locators & destination locators before mutating
  const seenSources = new Set<string>();
  const seenTargets = new Set<string>();

  for (let i = 0; i < entries.length; i++) {
    const entry = entries[i];
    const resolvedSrc = resolveCanonicalCoordinate({
      zone: entry.zone,
      bayNumber: entry.bayNumber,
      level: entry.level,
      palletPosition: entry.palletPosition,
      locatorCode: entry.locatorCode
    });
    const canonSrc = resolvedSrc.canonicalLocator.toUpperCase();

    if (seenSources.has(canonSrc)) {
      return reject(
        isEn
          ? `Duplicate source locator in batch: ${canonSrc}`
          : `พบพิกัดต้นทางซ้ำกันในกลุ่ม: ${canonSrc}`
      );
    }
    seenSources.add(canonSrc);

    if (typeof entry.actualQty !== 'number' || !Number.isFinite(entry.actualQty) || entry.actualQty <= 0) {
      return reject(
        isEn
          ? `Quantity must be greater than 0 at ${canonSrc}.`
          : `กรุณากรอกจำนวนชิ้นงานมากกว่า 0 ที่พิกัด ${canonSrc}`
      );
    }

    if (type === 'OUT' || type === 'TRANSFER') {
      const matchedItem = entry.targetItemId
        ? items.find(it => it.id === entry.targetItemId)
        : items.find(it => {
            const itCanon = resolveCanonicalCoordinate({
              zone: it.zone,
              bayNumber: it.bayNumber,
              level: it.level,
              palletPosition: it.palletPosition,
              locatorCode: it.locatorCode
            }).canonicalLocator.toUpperCase();
            return itCanon === canonSrc;
          });

      if (!matchedItem) {
        return reject(
          isEn
            ? `Source pallet not found at ${canonSrc}.`
            : `ไม่พบสต็อกพาเลทต้นทางที่พิกัด ${canonSrc}`
        );
      }

      if (matchedItem.modelHE.trim().toUpperCase() !== cleanModel) {
        return reject(
          isEn
            ? `Batch model mismatch at ${canonSrc}: found ${matchedItem.modelHE}, expected ${cleanModel}.`
            : `พบสินค้าคนละ Model ที่พิกัด ${canonSrc} (${matchedItem.modelHE} ≠ ${cleanModel}) — ต้องเป็น Parts No. เดียวกันทั้งกลุ่ม`
        );
      }
    }

    if (type === 'TRANSFER') {
      if (!entry.targetZone || !entry.targetBayNumber || !entry.targetLevel || !(entry.targetLocatorCode || '').trim()) {
        return reject(
          isEn
            ? `Incomplete destination locator for ${canonSrc}.`
            : `กรุณาระบุพิกัดปลายทางให้ครบสำหรับต้นทาง ${canonSrc}`
        );
      }
      const resolvedDst = resolveCanonicalCoordinate({
        zone: entry.targetZone,
        bayNumber: entry.targetBayNumber,
        level: entry.targetLevel,
        palletPosition: entry.targetPalletPosition,
        locatorCode: entry.targetLocatorCode
      });
      const canonDst = resolvedDst.canonicalLocator.toUpperCase();

      if (canonDst === canonSrc) {
        return reject(
          isEn
            ? `Destination ${canonDst} cannot equal source ${canonSrc}.`
            : `พิกัดปลายทาง (${canonDst}) ต้องไม่ซ้ำกับพิกัดต้นทาง (${canonSrc})`
        );
      }

      if (seenTargets.has(canonDst)) {
        return reject(
          isEn
            ? `Duplicate destination locator ${canonDst} in batch.`
            : `พบพิกัดปลายทางซ้ำกันในกลุ่ม (${canonDst}) — 1 พาเลทต่อ 1 พิกัดปลายทางเท่านั้น`
        );
      }
      seenTargets.add(canonDst);
    }
  }

  let workingItems = items.map(it => ({ ...it }));
  let workingLogs = [...logs];
  let workingStats = { ...stats };

  const batchTimeTag = now.toISOString().slice(11, 16);
  const effectiveStdCap = stdQtyPerPallet > 0 ? stdQtyPerPallet : getModelStdCapacity(cleanModel, masterData);

  for (let idx = 0; idx < entries.length; idx++) {
    const entry = entries[idx];
    const stepNow = new Date(now.getTime() + idx);
    const resolvedSrc = resolveCanonicalCoordinate({
      zone: entry.zone,
      bayNumber: entry.bayNumber,
      level: entry.level,
      palletPosition: entry.palletPosition,
      locatorCode: entry.locatorCode
    });

    const scanInput =
      type === 'TRANSFER'
        ? `${cleanModel}_BATCH_XFER_${resolvedSrc.canonicalLocator}`
        : `${cleanModel}_${inboundDate || getBangkokDateString(now)}_${batchTimeTag}_${useLine || 'NA'}_${entry.actualQty}`;

    const stepResult = executeMovementTransaction({
      data: {
        type,
        scanInput,
        modelHE: cleanModel,
        zone: resolvedSrc.zone,
        bayNumber: resolvedSrc.bayNumber,
        level: resolvedSrc.level,
        quantityCheck: null,
        actualQty: entry.actualQty,
        referenceSource: type === 'TRANSFER' ? 'TRANSFER' : 'NONE',
        useLine: useLine || '',
        remark: remark || '',
        stdQtyPerPallet: type === 'IN' ? effectiveStdCap : undefined,
        protectionMethod: 'NOT_APPLICABLE',
        palletPosition: resolvedSrc.palletPosition,
        locatorCode: resolvedSrc.canonicalLocator,
        targetItemId: entry.targetItemId,
        targetZone: entry.targetZone,
        targetBayNumber: entry.targetBayNumber,
        targetLevel: entry.targetLevel,
        targetPalletPosition: entry.targetPalletPosition,
        targetLocatorCode: entry.targetLocatorCode,
        inboundDate: type === 'IN' ? inboundDate : undefined,
        productionDate: type === 'IN' ? productionDate : undefined,
        wrappingDate: undefined
      },
      items: workingItems,
      logs: workingLogs,
      stats: workingStats,
      masterData,
      language,
      now: stepNow,
      uniqueSuffix: `b${idx + 1}`
    });

    if (!stepResult.ok) {
      return reject(
        `[${resolvedSrc.canonicalLocator}] ${stepResult.error || (isEn ? 'Batch transaction failed.' : 'บันทึกรายการแบบกลุ่มไม่สำเร็จ')}`
      );
    }

    workingItems = stepResult.items;
    workingLogs = stepResult.logs;
    workingStats = stepResult.stats;
  }

  return {
    ok: true,
    items: workingItems,
    logs: workingLogs,
    stats: workingStats
  };
}

