import React, { useState, useEffect, useMemo, useRef } from 'react';
import { 
  InventoryItem, 
  MasterDataItem, 
  MovementType, 
  ShelfLevel, 
  StorageZone, 
  UseLineMaster,
  TargetUseLineMaster,
  ProtectionMethod,
  ProductType,
  ProductStorageType
} from '../types';
import { 
  X, 
  QrCode, 
  CheckCircle2, 
  AlertCircle,
  ArrowDownRight, 
  ArrowUpRight, 
  ArrowRightLeft,
  Camera, 
  Search, 
  Zap, 
  Box, 
  MapPin,
  ChevronDown,
  ChevronUp,
  Calendar,
  Clock,
  Keyboard,
  Building2,
  Copy,
  Plus,
  Trash2,
  Sparkles,
  Bookmark,
  Check,
  ArrowRight,
  Flame,
  Pencil,
  Lock,
  Layers
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { QRScanner } from './QRScanner';
import { getModelStdCapacity, evaluatePalletCapacity, validateSlotPlacement } from '../utils/inventoryConsistency';
import { BatchMovementEntry, BatchMovementInput, checkOutboundQuarantineBlock } from '../utils/movementTransaction';
import { resolveCanonicalCoordinate } from '../utils/locatorUtils';
import { parseA5TentLocator } from '../utils/a5TentLocatorParser';
import { getBangkokDateString } from '../utils/vinylWrappingRule';
import {
  BATCH_ZONE_AREAS,
  buildCanonicalSlotMap,
  inferAreaFromZone,
  resolveSlotEntry,
  SelectedLocatorSlot,
  ZoneAreaKey,
} from '../utils/multiLocatorHelper';
import { BatchScannerSection, BatchSlotRow } from './BatchScannerSection';
import {
  MovementReferenceSource,
  NO_GAP_LABEL,
  NO_REFERENCE_LABEL,
  parseStrictKanbanQR,
} from '../utils/movementReference';
import { useTranslation } from '../i18n/i18nContext';
import { openDatePickerOnClick } from '../utils/datePickerHelper';

interface QuickScannerModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSaveMovement: (data: {
    type: MovementType;
    scanInput: string;
    modelHE: string;
    zone: StorageZone;
    bayNumber: number;
    level: ShelfLevel;
    quantityCheck: number | null;
    actualQty: number;
    referenceSource?: MovementReferenceSource;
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
  }) => { ok: boolean; error?: string } | void;
  onSaveBatchMovement?: (batch: BatchMovementInput) => { ok: boolean; error?: string } | void;
  initialBatchSlots?: SelectedLocatorSlot[];
  initialBatchMode?: boolean;
  onBatchSuccess?: () => void;
  initialZone?: StorageZone;
  initialBayNumber?: number;
  initialLevel?: ShelfLevel;
  initialMode?: MovementType;
  initialLocatorCode?: string;
  initialPalletPosition?: string;
  initialItem?: InventoryItem | null;
  isEditMode?: boolean;
  existingItems: InventoryItem[];
  useLines?: UseLineMaster[];
  targetUseLines?: TargetUseLineMaster[];
  masterData?: MasterDataItem[];
}

const EMPTY_BATCH_SLOTS: SelectedLocatorSlot[] = [];

export interface LearnedPart {
  modelHE: string;
  partName: string;
  stdQty: number;
  addedAt: string;
}

const LEARNED_PARTS_STORAGE_KEY = 'wms_learned_parts_v2';

// Helper to retrieve custom learned parts from localStorage
const getSavedLearnedParts = (): LearnedPart[] => {
  try {
    const raw = localStorage.getItem(LEARNED_PARTS_STORAGE_KEY);
    if (!raw) return [];
    return JSON.parse(raw);
  } catch {
    return [];
  }
};

export const isA5TentZone = (z: StorageZone | string): boolean => {
  const s = String(z || '').trim().toUpperCase();
  return /^T[1-4]$/.test(s) || s.startsWith('DA5T');
};

export const formatA5TentLocator = (
  z: StorageZone | string,
  group: number,
  row: number,
  col: number
): string => {
  const tentNum = String(z || 'T1').replace(/\D/g, '') || '1';
  const g = Math.max(1, Math.min(7, Number(group) || 1));
  const r = Math.max(1, Math.min(4, Number(row) || 1));
  const c = Math.max(1, Math.min(7, Number(col) || 1));
  return `DA5T-${tentNum}-${String(g).padStart(2, '0')}-R${r}-C${String(c).padStart(2, '0')}`;
};

// Helper to format proper locator code across campus zones
export const formatLocatorCode = (
  z: StorageZone | string,
  bay: number,
  lvl: ShelfLevel | number,
  palletPos?: string,
  a5Group?: number
): string => {
  if (isA5TentZone(z) && a5Group) {
    return formatA5TentLocator(z, a5Group, Number(lvl) || 1, Number(bay) || 1);
  }
  return resolveCanonicalCoordinate({
    zone: z as StorageZone,
    bayNumber: bay,
    level: lvl as ShelfLevel,
    palletPosition: palletPos
  }).canonicalLocator;
};

export const QuickScannerModal: React.FC<QuickScannerModalProps> = ({
  isOpen,
  onClose,
  onSaveMovement,
  onSaveBatchMovement,
  initialBatchSlots = EMPTY_BATCH_SLOTS,
  initialBatchMode = false,
  onBatchSuccess,
  initialZone = 'E',
  initialBayNumber = 6,
  initialLevel = 1,
  initialMode = 'IN',
  initialLocatorCode,
  initialPalletPosition,
  initialItem,
  isEditMode = false,
  existingItems,
  useLines = [
    { id: 'HE1', name: 'Line HE1' },
    { id: 'HE2', name: 'Line HE2' },
    { id: 'HE3', name: 'Line HE3' },
    { id: 'HE4', name: 'Line HE4' },
    { id: 'REPAIR', name: 'Line Repair' },
  ],
  targetUseLines = [],
  masterData = [],
}) => {
  const { language } = useTranslation();
  const isEn = language === 'en';
  // 1. Transaction Type: IN (รับเข้า) / OUT (เบิกจ่าย) / TRANSFER (ย้ายพิกัด)
  const [type, setType] = useState<MovementType>(initialMode);

  // 2. Primary Mode: 'SCAN' or 'MANUAL'
  const [inputMode, setInputMode] = useState<'SCAN' | 'MANUAL'>('MANUAL');

  // Scanner States
  const [scanInput, setScanInput] = useState<string>('');
  const [cameraActive, setCameraActive] = useState<boolean>(false);
  const [showItemSearchDrawer, setShowItemSearchDrawer] = useState<boolean>(false);
  const [itemFilterQuery, setItemFilterQuery] = useState<string>('');

  // Core Fields
  const [modelHE, setModelHE] = useState<string>('');
  const [isModelDropdownOpen, setIsModelDropdownOpen] = useState<boolean>(false);
  const [modelSearchQuery, setModelSearchQuery] = useState<string>('');
  const [learnedParts, setLearnedParts] = useState<LearnedPart[]>(() => getSavedLearnedParts());
  const [justLearnedMessage, setJustLearnedMessage] = useState<string | null>(null);

  // Source Locator (Directly linked from Layout click)
  const [zone, setZone] = useState<StorageZone>(initialZone);
  const [bayNumber, setBayNumber] = useState<number>(initialBayNumber);
  const [level, setLevel] = useState<ShelfLevel>(initialLevel);
  const [a5Group, setA5Group] = useState<number>(1);
  const [a5Row, setA5Row] = useState<number>(1);
  const [a5Col, setA5Col] = useState<number>(1);
  const [palletPosition, setPalletPosition] = useState<string | undefined>(initialPalletPosition);
  const [activeCustomLocator, setActiveCustomLocator] = useState<string | undefined>(initialLocatorCode);
  const [targetItemObj, setTargetItemObj] = useState<InventoryItem | null>(initialItem || null);

  // Target Locator (For Transfer / Relocate mode — all default blank & required)
  const [targetZone, setTargetZone] = useState<StorageZone | ''>('');
  const [targetBayNumber, setTargetBayNumber] = useState<number>(0);
  const [targetLevel, setTargetLevel] = useState<ShelfLevel | 0>(0);
  const [targetA5Group, setTargetA5Group] = useState<number>(0);
  const [targetA5Row, setTargetA5Row] = useState<number>(0);
  const [targetA5Col, setTargetA5Col] = useState<number>(0);
  const [targetPalletPosition, setTargetPalletPosition] = useState<'P1' | 'P2' | ''>('');

  const [useLine, setUseLine] = useState<string>(initialMode === 'OUT' ? '' : 'HE2');
  
  // Date & Time (AUD-03: Separate Inbound Date, Production Date, and QR Date)
  const [manualDate, setManualDate] = useState<string>(() => getBangkokDateString(new Date()));
  const [qrLabelDate, setQrLabelDate] = useState<string>(() => getBangkokDateString(new Date()));
  const [productionDate, setProductionDate] = useState<string>('');
  const [wrappingDate, setWrappingDate] = useState<string>('');
  const [manualTime, setManualTime] = useState<string>(() => {
    const d = new Date();
    return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  });

  // Quantity & Verifiable Reference States (Strictly separated from stdQtyPerPallet & slot balance)
  const [actualQty, setActualQty] = useState<number>(0);
  const [scannedQrQty, setScannedQrQty] = useState<number | null>(null);
  const [manualReferenceQtyInput, setManualReferenceQtyInput] = useState<string>('');
  const [hasExternalScan, setHasExternalScan] = useState<boolean>(false);
  const [stdQtyPerPallet, setStdQtyPerPallet] = useState<number>(0);

  // Feedback & Validation
  const [validationError, setValidationError] = useState<string | null>(null);
  const [hasAttemptedSubmit, setHasAttemptedSubmit] = useState<boolean>(false);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [copiedQR, setCopiedQR] = useState<boolean>(false);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const submittingRef = useRef<boolean>(false);

  // Optional Remarks (Pallet details completely removed per user request)
  const [showAdvancedSettings, setShowAdvancedSettings] = useState<boolean>(false);
  const [remark, setRemark] = useState<string>('');
  const [batchMode, setBatchMode] = useState<boolean>(false);

  // Multi-Locator Batch Mode States
  const [multiLocatorMode, setMultiLocatorMode] = useState<boolean>(false);
  const [batchRows, setBatchRows] = useState<BatchSlotRow[]>([]);
  const [batchDefaultQty, setBatchDefaultQty] = useState<number>(0);
  const [pickerArea, setPickerArea] = useState<ZoneAreaKey>('A2_RAIL');
  const [pickerZoneId, setPickerZoneId] = useState<string>('R1');
  const [pickerSubFilter, setPickerSubFilter] = useState<number>(1);
  const [transferArea, setTransferArea] = useState<ZoneAreaKey>('A2_RAIL');
  const [transferZoneId, setTransferZoneId] = useState<string>('R1');
  const [transferSubFilter, setTransferSubFilter] = useState<number>(1);

  // Dropdown container ref
  const modelDropdownRef = useRef<HTMLDivElement>(null);

  // Master catalog of all available models
  const availableModels = useMemo(() => {
    const map = new Map<string, { modelHE: string; partName: string; stdQty: number; useLine?: string; isLearned?: boolean }>();
    
    // 1. Master Data
    masterData.forEach(m => {
      if (m.modelHE && !map.has(m.modelHE.toUpperCase())) {
        map.set(m.modelHE.toUpperCase(), { 
          modelHE: m.modelHE.toUpperCase(), 
          partName: m.partName || '', 
          stdQty: m.stdQtyPerPallet || 80,
          useLine: m.useLine,
          isLearned: false
        });
      }
    });

    // 2. Existing Items
    existingItems.forEach(it => {
      if (it.modelHE && !map.has(it.modelHE.toUpperCase())) {
        map.set(it.modelHE.toUpperCase(), { 
          modelHE: it.modelHE.toUpperCase(), 
          partName: it.partName || '', 
          stdQty: it.stdQtyPerPallet || 80,
          useLine: it.useLine,
          isLearned: false
        });
      }
    });

    // 3. Learned Parts
    learnedParts.forEach(lp => {
      const key = lp.modelHE.toUpperCase();
      if (!map.has(key)) {
        map.set(key, {
          modelHE: key,
          partName: lp.partName || 'Parts No จดจำใหม่',
          stdQty: lp.stdQty || 80,
          isLearned: true
        });
      } else {
        const item = map.get(key)!;
        map.set(key, { ...item, isLearned: true });
      }
    });

    if (!map.has('ADL74920904')) {
      const match = masterData.find(m => m.modelHE === 'ADL74920904');
      map.set('ADL74920904', { 
        modelHE: 'ADL74920904', 
        partName: match?.partName || 'Inverter Main Board Module', 
        stdQty: match?.stdQtyPerPallet || 80,
        useLine: match?.useLine || 'HE2',
        isLearned: false 
      });
    }

    return Array.from(map.values());
  }, [masterData, existingItems, learnedParts]);

  // Current matched part info (catalog + strict Master Parts lookup)
  const matchedPart = useMemo(() => {
    const target = modelHE.trim().toUpperCase();
    return availableModels.find(m => m.modelHE.toUpperCase() === target);
  }, [availableModels, modelHE]);

  const matchedMasterPart = useMemo(() => {
    const target = modelHE.trim().toUpperCase();
    if (!target) return undefined;
    return masterData.find(m => m.modelHE.trim().toUpperCase() === target);
  }, [masterData, modelHE]);

  const hasMasterCapacity = Boolean(matchedMasterPart && Number(matchedMasterPart.stdQtyPerPallet) > 0);

  const outLineOptions = useMemo(() => {
    return targetUseLines && targetUseLines.length > 0 ? targetUseLines : useLines;
  }, [targetUseLines, useLines]);

  // Dynamic filter when typing partial Parts No
  const filteredModels = useMemo(() => {
    const q = (modelSearchQuery || modelHE || '').trim().toUpperCase();
    if (!q) {
      return availableModels.slice(0, 10);
    }
    return availableModels
      .filter(m => 
        m.modelHE.toUpperCase().includes(q) || 
        m.partName.toUpperCase().includes(q)
      )
      .slice(0, 12);
  }, [availableModels, modelSearchQuery, modelHE]);

  // Check if current typed model is totally new
  const isCurrentModelNew = useMemo(() => {
    const clean = modelHE.trim().toUpperCase();
    if (!clean || clean.length < 3) return false;
    return !availableModels.some(m => m.modelHE.toUpperCase() === clean);
  }, [availableModels, modelHE]);

  // Current item in the clicked slot (AUD-08: strictly match targetItemObj or exact P1/P2 without falling back P2 -> P1)
  const currentSlotItem = useMemo(() => {
    if (targetItemObj) {
      const exactById = existingItems.find(it => it.id === targetItemObj.id);
      if (exactById) return exactById;
    }
    const targetLoc = activeCustomLocator
      ? resolveCanonicalCoordinate({ locatorCode: activeCustomLocator, palletPosition }).canonicalLocator.toUpperCase()
      : formatLocatorCode(zone, bayNumber, level, palletPosition, a5Group).toUpperCase();

    return existingItems.find(it => {
      const itCanonical = resolveCanonicalCoordinate({
        locatorCode: it.locatorCode,
        zone: it.zone,
        bayNumber: it.bayNumber,
        level: it.level,
        palletPosition: it.palletPosition
      }).canonicalLocator.toUpperCase();

      if (palletPosition && it.palletPosition && it.palletPosition.toUpperCase() !== palletPosition.toUpperCase()) {
        return false;
      }
      if (palletPosition === 'P2' && !it.palletPosition && !String(it.locatorCode || '').toUpperCase().includes('-P2')) {
        return false;
      }
      return itCanonical === targetLoc;
    });
  }, [existingItems, targetItemObj, activeCustomLocator, zone, bayNumber, level, palletPosition, a5Group]);

  const isMultiPalletTarget = useMemo(() => {
    if (!targetZone) return false;
    const z = String(targetZone);
    return ['B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K'].includes(z) || z.startsWith('CY3');
  }, [targetZone]);

  const transferValidationState = useMemo(() => {
    const missingTargetZone = !targetZone;
    const zStr = String(targetZone || '');
    const isA5 = Boolean(targetZone && isA5TentZone(targetZone));
    const isFloorX = Boolean(targetZone && zStr.startsWith('X'));
    const isRackOrCy3 = Boolean(targetZone && isMultiPalletTarget);

    const missingA5Group = isA5 && targetA5Group <= 0;
    const missingA5Row = isA5 && targetA5Row <= 0;
    const missingA5Col = isA5 && targetA5Col <= 0;
    const missingBay = Boolean(targetZone && !isA5 && targetBayNumber <= 0);
    const missingLevel = Boolean(targetZone && (isRackOrCy3 || isFloorX) && targetLevel <= 0);
    const missingPalletPos = Boolean(isRackOrCy3 && !targetPalletPosition);
    const missingQty = !Number.isFinite(actualQty) || actualQty <= 0;

    const missingLabels: string[] = [];
    if (missingTargetZone) {
      missingLabels.push(isEn ? 'Destination Zone' : 'โซนปลายทาง');
    } else if (isA5) {
      if (missingA5Group) missingLabels.push(isEn ? 'Group' : 'กลุ่ม (Group)');
      if (missingA5Row) missingLabels.push(isEn ? 'Row' : 'แถว (Row)');
      if (missingA5Col) missingLabels.push(isEn ? 'Col' : 'ช่อง (Col)');
    } else {
      if (missingBay) {
        missingLabels.push(isFloorX ? (isEn ? 'Row' : 'แถวย่อย (Row)') : (isEn ? 'Bay' : 'Bay / ช่วงเสา'));
      }
      if (missingLevel) {
        missingLabels.push(isFloorX ? (isEn ? 'Col' : 'คอลัมน์ (Col)') : (isEn ? 'Level' : 'ระดับชั้น (Level)'));
      }
      if (missingPalletPos) {
        missingLabels.push(isEn ? 'Pallet Position (P1/P2)' : 'ตำแหน่งพาเลท (P1/P2)');
      }
    }
    if (missingQty) {
      missingLabels.push(isEn ? 'Transfer Quantity' : 'จำนวนชิ้นงานที่จะย้าย');
    }

    const isDestinationComplete =
      !missingTargetZone &&
      !missingA5Group &&
      !missingA5Row &&
      !missingA5Col &&
      !missingBay &&
      !missingLevel &&
      !missingPalletPos;

    return {
      missingTargetZone,
      missingA5Group,
      missingA5Row,
      missingA5Col,
      missingBay,
      missingLevel,
      missingPalletPos,
      missingQty,
      missingLabels,
      isDestinationComplete,
      isValid: isDestinationComplete && !missingQty,
    };
  }, [
    targetZone,
    isMultiPalletTarget,
    targetA5Group,
    targetA5Row,
    targetA5Col,
    targetBayNumber,
    targetLevel,
    targetPalletPosition,
    actualQty,
    isEn,
  ]);

  // Target locator for transfer (empty string until all destination fields are selected)
  const effectiveTargetLocator = useMemo(() => {
    if (!transferValidationState.isDestinationComplete || !targetZone) return '';
    if (isA5TentZone(targetZone)) {
      return formatA5TentLocator(targetZone, targetA5Group, targetA5Row, targetA5Col);
    }
    if (String(targetZone).startsWith('X')) {
      return `DA4D-1.01-${String(targetZone).toUpperCase()}-R${String(targetBayNumber).padStart(2, '0')}-C${String(targetLevel).padStart(2, '0')}`;
    }
    const resolvedLvl = (targetLevel > 0 ? targetLevel : 1) as ShelfLevel;
    return formatLocatorCode(
      targetZone,
      targetBayNumber,
      resolvedLvl,
      isMultiPalletTarget ? (targetPalletPosition || undefined) : undefined
    );
  }, [
    transferValidationState.isDestinationComplete,
    targetZone,
    targetBayNumber,
    targetLevel,
    targetA5Group,
    targetA5Row,
    targetA5Col,
    isMultiPalletTarget,
    targetPalletPosition,
  ]);

  // Target item in the target slot (for transfer)
  const targetSlotItem = useMemo(() => {
    if (!effectiveTargetLocator) return undefined;
    const targetUpper = effectiveTargetLocator.toUpperCase();
    return existingItems.find(it => {
      const itLoc = resolveCanonicalCoordinate({
        locatorCode: it.locatorCode,
        zone: it.zone,
        bayNumber: it.bayNumber,
        level: it.level,
        palletPosition: it.palletPosition
      }).canonicalLocator.toUpperCase();
      return itLoc === targetUpper;
    });
  }, [existingItems, effectiveTargetLocator]);

  // Current items in this bay across all levels (for IN mode level selection)
  const currentBayItems = useMemo(() => {
    return existingItems.filter(it => it.zone === zone && it.bayNumber === bayNumber);
  }, [existingItems, zone, bayNumber]);

  // Standard capacity for current model (strictly from Master Parts if available, otherwise 0 until entered)
  const currentModelStdCapacity = useMemo(() => {
    if (matchedMasterPart && Number(matchedMasterPart.stdQtyPerPallet) > 0) {
      return matchedMasterPart.stdQtyPerPallet;
    }
    return 0;
  }, [matchedMasterPart]);

  // Current slot locator
  const effectiveCurrentLocator = useMemo(() => {
    if (activeCustomLocator) return activeCustomLocator;
    if (isA5TentZone(zone)) {
      return formatA5TentLocator(zone, a5Group, a5Row, a5Col);
    }
    if (String(zone).startsWith('X')) {
      return `DA4D-1.01-${String(zone).toUpperCase()}-R${String(bayNumber).padStart(2, '0')}-C${String(level).padStart(2, '0')}`;
    }
    return formatLocatorCode(zone, bayNumber, level, palletPosition);
  }, [activeCustomLocator, zone, bayNumber, level, palletPosition, a5Group, a5Row, a5Col]);

  // Real-time slot placement & model mixing validation
  const placementValidation = useMemo(() => {
    if (type === 'IN') {
      if (isEditMode) {
        return { allowed: true, canMerge: false };
      }
      return validateSlotPlacement(effectiveCurrentLocator, palletPosition, modelHE, existingItems, actualQty, masterData, language as 'th' | 'en', String(zone));
    }
    if (type === 'TRANSFER') {
      if (!transferValidationState.isDestinationComplete || !effectiveTargetLocator || !targetZone) {
        return { allowed: true, canMerge: false };
      }
      return validateSlotPlacement(
        effectiveTargetLocator,
        isMultiPalletTarget ? (targetPalletPosition || undefined) : undefined,
        modelHE,
        existingItems,
        actualQty,
        masterData,
        language as 'th' | 'en',
        String(targetZone)
      );
    }
    return { allowed: true, canMerge: false };
  }, [type, isEditMode, transferValidationState.isDestinationComplete, effectiveCurrentLocator, palletPosition, effectiveTargetLocator, isMultiPalletTarget, targetPalletPosition, modelHE, existingItems, actualQty, masterData, language, zone, targetZone]);

  // AUD-01 Quarantine OUT Guard check for current slot item
  const outboundQuarantineCheck = useMemo(() => {
    if (type !== 'OUT' || !currentSlotItem) return { blocked: false };
    return checkOutboundQuarantineBlock(currentSlotItem, language as 'th' | 'en');
  }, [type, currentSlotItem, language]);

  // Active standard capacity for current model
  const activeStdCapacity = stdQtyPerPallet > 0 ? stdQtyPerPallet : currentModelStdCapacity;

  // Mandatory field validation states for IN & OUT
  const inValidationState = useMemo(() => {
    const missingModel = !modelHE.trim();
    const missingQty = !Number.isFinite(actualQty) || actualQty <= 0;
    const missingCapacity = !Number.isFinite(stdQtyPerPallet) || stdQtyPerPallet <= 0;
    const missingLine = !useLine.trim();
    const missingProdDate = !productionDate.trim();

    const missingLabels: string[] = [];
    if (missingModel) missingLabels.push(isEn ? 'Parts No.' : 'Parts No.');
    if (missingQty) missingLabels.push(isEn ? 'Quantity' : 'จำนวนชิ้นงาน');
    if (missingCapacity) {
      missingLabels.push(
        !hasMasterCapacity
          ? (isEn ? 'Pallet Capacity (not in Master Parts)' : 'จำนวนความจุ (ไม่มีใน Master Parts)')
          : (isEn ? 'Pallet Capacity' : 'จำนวนความจุ')
      );
    }
    if (missingLine) missingLabels.push(isEn ? 'Production Line' : 'ไลน์ที่ผลิต');
    if (missingProdDate) missingLabels.push(isEn ? 'Production Date' : 'วันที่ผลิต');

    return {
      missingModel,
      missingQty,
      missingCapacity,
      missingLine,
      missingProdDate,
      missingLabels,
      isValid: missingLabels.length === 0,
    };
  }, [modelHE, actualQty, stdQtyPerPallet, hasMasterCapacity, useLine, productionDate, isEn]);

  const outValidationState = useMemo(() => {
    const missingQty = !Number.isFinite(actualQty) || actualQty <= 0;
    const missingLine = !useLine.trim();
    const missingLabels: string[] = [];
    if (missingQty) missingLabels.push(isEn ? 'Pick Quantity' : 'จำนวนที่เบิก');
    if (missingLine) missingLabels.push(isEn ? 'Target Use Line' : 'ไลน์ที่นำไปใช้');
    return {
      missingQty,
      missingLine,
      missingLabels,
      isValid: missingLabels.length === 0,
    };
  }, [actualQty, useLine, isEn]);

  // Evaluate Pallet Capacity
  const capacityEval = useMemo(() => {
    const evalCap = activeStdCapacity > 0 ? activeStdCapacity : 80;
    if (type === 'IN') {
      const existingInSlot = placementValidation.existingItem?.quantity || 0;
      const totalQty = existingInSlot + (actualQty || 0);
      return evaluatePalletCapacity(totalQty, evalCap);
    }
    return evaluatePalletCapacity(actualQty || 0, evalCap);
  }, [type, placementValidation.existingItem, actualQty, activeStdCapacity]);

  // Exact standard QR Code string formatted: [PartNo]_[Date]_[Time]_[Line]_[Qty]
  const composedQRString = useMemo(() => {
    const pModel = modelHE.trim().toUpperCase() || 'MODEL';
    const pDate = (qrLabelDate || manualDate).trim() || '2026-09-29';
    const pTime = manualTime.trim() || '09:00';
    const pLine = useLine.trim() || 'HE2';
    const pQty = actualQty || 0;
    return `${pModel}_${pDate}_${pTime}_${pLine}_${pQty}`;
  }, [modelHE, qrLabelDate, manualDate, manualTime, useLine, actualQty]);

  // Click outside to close dropdown
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (modelDropdownRef.current && !modelDropdownRef.current.contains(e.target as Node)) {
        setIsModelDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Sync initial props when modal opens (DIRECTLY CONNECTED FROM LAYOUT CLICK)
  useEffect(() => {
    if (isOpen) {
      const canonical = initialLocatorCode ? resolveCanonicalCoordinate({ locatorCode: initialLocatorCode, palletPosition: initialPalletPosition }) : null;
      const effZone = canonical ? canonical.zone : initialZone;
      const effBay = canonical ? canonical.bayNumber : initialBayNumber;
      const effLevel = canonical ? canonical.level : initialLevel;
      const resolvedPos = isA5TentZone(effZone)
        ? undefined
        : (initialItem?.palletPosition || initialPalletPosition || (initialLocatorCode?.toUpperCase().includes('-P2') ? 'P2' : initialLocatorCode?.toUpperCase().includes('-P1') ? 'P1' : canonical?.palletPosition));

      if (isA5TentZone(effZone) || initialLocatorCode?.toUpperCase().includes('DA5T')) {
        const parsedA5 = parseA5TentLocator(initialLocatorCode || initialItem?.locatorCode || `DA5T-${String(effZone).replace(/\D/g, '') || '1'}-01-R${effLevel}-C${String(effBay).padStart(2, '0')}`, initialItem || undefined);
        const rNum = parseInt(parsedA5.rowCode.replace('R', ''), 10) || 1;
        setA5Group(parsedA5.groupNum);
        setA5Row(rNum);
        setA5Col(parsedA5.colNum);
        setBayNumber(parsedA5.colNum);
        setLevel(rNum as ShelfLevel);
      } else {
        setA5Group(1);
        setA5Row(1);
        setA5Col(1);
        setBayNumber(effBay);
        setLevel(effLevel);
      }

      setZone(effZone);
      setType(isEditMode ? 'IN' : initialMode);
      setPalletPosition(resolvedPos);
      setActiveCustomLocator(initialLocatorCode);
      setTargetItemObj(initialItem || null);
      setSuccessMessage(null);
      setValidationError(null);
      setHasAttemptedSubmit(false);
      setIsSubmitting(false);
      submittingRef.current = false;
      setCameraActive(false);
      setShowItemSearchDrawer(false);
      setIsModelDropdownOpen(false);
      setModelSearchQuery('');

      // Determine item in clicked slot strictly (never fall back P2 -> P1)
      let found = initialItem || null;
      if (!found && initialLocatorCode) {
        const targetCanon = resolveCanonicalCoordinate({ locatorCode: initialLocatorCode, palletPosition: resolvedPos }).canonicalLocator.toUpperCase();
        found = existingItems.find(it => {
          if (resolvedPos && it.palletPosition && it.palletPosition.toUpperCase() !== resolvedPos.toUpperCase()) return false;
          if (resolvedPos === 'P2' && !it.palletPosition && !String(it.locatorCode || '').toUpperCase().includes('-P2')) return false;
          const res = resolveCanonicalCoordinate({ locatorCode: it.locatorCode, zone: it.zone, bayNumber: it.bayNumber, level: it.level, palletPosition: it.palletPosition });
          return res.canonicalLocator.toUpperCase() === targetCanon;
        }) || null;
      }
      if (!found) {
        found = existingItems.find((it) => {
          if (it.zone !== effZone || it.bayNumber !== effBay || it.level !== effLevel) return false;
          if (resolvedPos) {
            return it.palletPosition ? it.palletPosition.toUpperCase() === resolvedPos.toUpperCase() : resolvedPos === 'P1';
          }
          return true;
        }) || null;
      }

      // Always clear external scan / manual reference on modal open (never reuse slot balance or stdQtyPerPallet as QTY CHECK)
      setScannedQrQty(null);
      setManualReferenceQtyInput('');
      setHasExternalScan(false);
      setScanInput('');
      setInputMode('MANUAL');

      const todayBkk = getBangkokDateString(new Date());

      if (found) {
        // Slot has item: Pre-fill with the exact item in the slot
        setTargetItemObj(found);
        setModelHE(found.modelHE);
        setModelSearchQuery(found.modelHE);
        setUseLine(isEditMode ? (found.useLine || '') : initialMode === 'OUT' ? '' : (found.useLine || ''));
        const itemStd = found.stdQtyPerPallet || getModelStdCapacity(found.modelHE, masterData);
        setStdQtyPerPallet(itemStd);
        setActualQty(isEditMode || initialMode === 'OUT' ? found.quantity : (initialMode === 'TRANSFER' ? 0 : itemStd));
        if (found.locatorCode) {
          setActiveCustomLocator(found.locatorCode);
        }
        if (found.palletPosition) {
          setPalletPosition(found.palletPosition);
        }
        if (isEditMode) {
          const origInDate = found.storageInDate ? found.storageInDate.slice(0, 10) : todayBkk;
          setManualDate(/^\d{4}-\d{2}-\d{2}$/.test(origInDate) ? origInDate : todayBkk);
          setQrLabelDate(todayBkk);
          setProductionDate(found.productionDate || '');
          setWrappingDate(found.wrappingDate || '');
          setRemark(found.remark || '');
        } else {
          setManualDate(todayBkk);
          setQrLabelDate(todayBkk);
          setProductionDate('');
          setWrappingDate('');
          setRemark('');
        }
      } else {
        // Slot is empty: Start required fields BLANK / 0 for Stock IN so user explicitly fills or gets alerted
        setTargetItemObj(null);
        setModelHE('');
        setModelSearchQuery('');
        setStdQtyPerPallet(0);
        setActualQty(0);
        setUseLine('');
        setManualDate(todayBkk);
        setQrLabelDate(todayBkk);
        setProductionDate('');
        setWrappingDate('');
        setRemark('');
      }

      // Transfer destination fields ALWAYS start blank/unselected
      setTargetZone('');
      setTargetBayNumber(0);
      setTargetLevel(0);
      setTargetA5Group(0);
      setTargetA5Row(0);
      setTargetA5Col(0);
      setTargetPalletPosition('');

      // Multi-Locator Batch Mode initialization
      const shouldStartBatch = !isEditMode && Boolean(initialBatchMode || (initialBatchSlots && initialBatchSlots.length > 0));
      setMultiLocatorMode(shouldStartBatch);
      const areaSeedZone = initialBatchSlots?.[0]?.zone || effZone || 'R1';
      const inferredArea = inferAreaFromZone(String(areaSeedZone));
      const areaMeta = BATCH_ZONE_AREAS.find((a) => a.key === inferredArea) || BATCH_ZONE_AREAS[0];
      const seedZoneStr = String(areaSeedZone).toUpperCase();
      const matchedAreaZone =
        areaMeta.zones.find((z) => z.id.toUpperCase() === seedZoneStr)?.id || areaMeta.zones[0].id;
      setPickerArea(inferredArea);
      setPickerZoneId(matchedAreaZone);
      setPickerSubFilter(1);
      setTransferArea(inferredArea);
      setTransferZoneId(matchedAreaZone);
      setTransferSubFilter(1);
      setBatchDefaultQty(0);

      if (initialBatchSlots && initialBatchSlots.length > 0 && !isEditMode) {
        const slotMap = buildCanonicalSlotMap(existingItems);
        const hydratedRows: BatchSlotRow[] = initialBatchSlots.map((rawSlot) => {
          const freshItem = rawSlot.item ?? slotMap.get(rawSlot.locatorCode.toUpperCase()) ?? null;
          return {
            slot: { ...rawSlot, item: freshItem },
            qty: initialMode === 'IN' ? 0 : (freshItem?.quantity || 0),
            targetSlot: null,
          };
        });
        setBatchRows(hydratedRows);

        const firstOccupied = hydratedRows.find((r) => Boolean(r.slot.item))?.slot.item;
        if (firstOccupied && initialMode !== 'IN') {
          setModelHE(firstOccupied.modelHE);
          setModelSearchQuery(firstOccupied.modelHE);
          setStdQtyPerPallet(firstOccupied.stdQtyPerPallet || getModelStdCapacity(firstOccupied.modelHE, masterData));
          if (initialMode === 'OUT') {
            setUseLine('');
          }
        }
      } else {
        setBatchRows([]);
      }
    }
  }, [isOpen, isEditMode, initialBatchMode, initialBatchSlots, initialZone, initialBayNumber, initialLevel, initialMode, initialLocatorCode, initialPalletPosition, initialItem, existingItems]);

  // Max Bays / Rows Calculation
  const getMaxBaysForZone = (z: string): number => {
    if (['B', 'C', 'D', 'E', 'F'].includes(z)) return 12;
    if (['G', 'H', 'I', 'J', 'K'].includes(z)) return 5;
    if (z === 'CY3-B' || z === 'CY3-C' || z.startsWith('DY3T-1.02') || z.startsWith('DY3T-1.03')) return 23;
    if (z.startsWith('CY3') || z.startsWith('DY3T')) return 25;
    if (z.startsWith('X')) return z === 'X8' ? 4 : 6;
    if (z.startsWith('R') || z.startsWith('FR')) return 8;
    if (z.startsWith('T') || z.startsWith('DA5T')) return 7;
    return 12;
  };

  const getMaxColsForFloorGroup = (z: string): number => {
    if (['X1', 'X2', 'X3', 'X4'].includes(z)) return 7;
    return 12;
  };

  // Quick Date & Time Shortcuts
  const setDateToToday = () => {
    setManualDate(getBangkokDateString(new Date()));
  };

  const setTimeToNow = () => {
    const d = new Date();
    setManualTime(`${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`);
  };

  // Match Master Parts useLine against configured useLines (case-insensitive, supports "HE2" or "Line HE2")
  const resolveMasterUseLine = (rawLine?: string): string => {
    const clean = String(rawLine || '').trim();
    if (!clean) return '';
    const upper = clean.toUpperCase();
    const matched = useLines.find(
      (l) =>
        l.id.trim().toUpperCase() === upper ||
        l.name.trim().toUpperCase() === upper ||
        `LINE ${l.id.trim().toUpperCase()}` === upper
    );
    return matched ? matched.id : clean;
  };

  // Select Model from Dropdown or Chip (Auto-fills both stdQtyPerPallet and useLine from Master Parts)
  const handleSelectModel = (selectedModel: string) => {
    setModelHE(selectedModel);
    setModelSearchQuery(selectedModel);
    setIsModelDropdownOpen(false);
    setValidationError(null);

    const masterMatch = masterData.find(m => m.modelHE.trim().toUpperCase() === selectedModel.trim().toUpperCase());
    if (masterMatch && Number(masterMatch.stdQtyPerPallet) > 0) {
      setStdQtyPerPallet(masterMatch.stdQtyPerPallet);
    } else {
      setStdQtyPerPallet(0);
    }

    if (type === 'IN' && masterMatch?.useLine) {
      const resolvedLine = resolveMasterUseLine(masterMatch.useLine);
      if (resolvedLine) {
        setUseLine(resolvedLine);
      }
    }

    if (!hasExternalScan) {
      setActualQty(0);
    }
  };

  // Batch-mode Part No selection (auto-fills stdQtyPerPallet, production line, and suggests default pallet qty)
  const handleSelectModelForBatch = (selectedModel: string) => {
    setModelHE(selectedModel);
    setModelSearchQuery(selectedModel);
    setValidationError(null);

    const masterMatch = masterData.find(
      (m) => m.modelHE.trim().toUpperCase() === selectedModel.trim().toUpperCase()
    );
    const nextStd = masterMatch && Number(masterMatch.stdQtyPerPallet) > 0 ? masterMatch.stdQtyPerPallet : 0;
    setStdQtyPerPallet(nextStd);

    if (type === 'IN' && masterMatch?.useLine) {
      const resolvedLine = resolveMasterUseLine(masterMatch.useLine);
      if (resolvedLine) setUseLine(resolvedLine);
    }

    if (type === 'IN' && nextStd > 0 && batchDefaultQty === 0) {
      setBatchDefaultQty(nextStd);
      setBatchRows((prev) => prev.map((r) => (r.qty <= 0 ? { ...r, qty: nextStd } : r)));
    }
  };

  // Toggle between Single Locator and Multi-Locator Batch mode
  const handleToggleMultiLocatorMode = (nextMulti: boolean) => {
    if (isEditMode) return;
    setMultiLocatorMode(nextMulti);
    setValidationError(null);
    setHasAttemptedSubmit(false);

    if (nextMulti && batchRows.length === 0) {
      const slotMap = buildCanonicalSlotMap(existingItems);
      const currentEntry = resolveSlotEntry(
        {
          zone,
          bayNumber: isA5TentZone(zone) ? a5Col : bayNumber,
          level: isA5TentZone(zone) ? (a5Row as ShelfLevel) : level,
          palletPosition: isA5TentZone(zone) ? undefined : palletPosition,
          locatorCode: effectiveCurrentLocator,
          item: currentSlotItem || null,
        },
        slotMap
      );
      if (type === 'IN' && !currentEntry.item) {
        const seedQty = actualQty > 0 ? actualQty : batchDefaultQty > 0 ? batchDefaultQty : 0;
        setBatchRows([{ slot: currentEntry, qty: seedQty, targetSlot: null }]);
      } else if ((type === 'OUT' || type === 'TRANSFER') && currentEntry.item) {
        setBatchRows([{ slot: currentEntry, qty: actualQty > 0 ? actualQty : currentEntry.item.quantity, targetSlot: null }]);
        if (!modelHE.trim()) {
          setModelHE(currentEntry.item.modelHE);
        }
      }
    }
  };

  // Learn and remember a new Parts No
  const handleLearnNewPart = (newPartNo: string, customName?: string, defaultQty?: number) => {
    const clean = newPartNo.trim().toUpperCase();
    if (!clean) return;

    const newLearned: LearnedPart = {
      modelHE: clean,
      partName: customName || 'Custom New Model',
      stdQty: defaultQty || actualQty || 80,
      addedAt: new Date().toISOString()
    };

    const current = getSavedLearnedParts();
    const updated = [newLearned, ...current.filter(p => p.modelHE.toUpperCase() !== clean)].slice(0, 50);
    localStorage.setItem(LEARNED_PARTS_STORAGE_KEY, JSON.stringify(updated));
    setLearnedParts(updated);

    handleSelectModel(clean);
    setJustLearnedMessage(`✨ จดจำ "${clean}" เข้าระบบเรียบร้อยแล้ว`);
    setTimeout(() => setJustLearnedMessage(null), 3000);
  };

  // Delete a learned part
  const handleDeleteLearnedPart = (partToDelete: string, e: React.MouseEvent) => {
    e.stopPropagation();
    const clean = partToDelete.toUpperCase();
    const current = getSavedLearnedParts();
    const updated = current.filter(p => p.modelHE.toUpperCase() !== clean);
    localStorage.setItem(LEARNED_PARTS_STORAGE_KEY, JSON.stringify(updated));
    setLearnedParts(updated);
  };

  // Parse Scanned or Typed String (Strict Kanban QR checked FIRST before locator tags)
  const handleRawScanInput = (raw: string) => {
    setScanInput(raw);
    const trimmed = raw.trim();
    if (!trimmed) {
      setHasExternalScan(false);
      setScannedQrQty(null);
      setInputMode('MANUAL');
      return;
    }

    // 1. Check strict KANBAN QR format FIRST: [Model]_[YYYY-MM-DD]_[HH:MM]_[Line]_[Qty]
    const parsedQr = parseStrictKanbanQR(trimmed);
    if (parsedQr.isValid && parsedQr.modelHE && parsedQr.qty) {
      setHasExternalScan(true);
      setInputMode('SCAN');
      setScannedQrQty(parsedQr.qty);
      setManualReferenceQtyInput('');

      let resolvedLine = parsedQr.useLine ? resolveMasterUseLine(parsedQr.useLine) : '';
      if (type === 'IN') {
        setModelHE(parsedQr.modelHE);
        setModelSearchQuery(parsedQr.modelHE);
        const masterMatch = masterData.find(m => m.modelHE.trim().toUpperCase() === parsedQr.modelHE.toUpperCase());
        setStdQtyPerPallet(masterMatch && masterMatch.stdQtyPerPallet > 0 ? masterMatch.stdQtyPerPallet : 0);
        if (!resolvedLine && masterMatch?.useLine) {
          resolvedLine = resolveMasterUseLine(masterMatch.useLine);
        }
      }
      if (parsedQr.labelDate) setQrLabelDate(parsedQr.labelDate);
      if (parsedQr.labelTime) setManualTime(parsedQr.labelTime);
      if (type !== 'OUT' && resolvedLine) setUseLine(resolvedLine);
      setActualQty(parsedQr.qty);
      return;
    }

    // Not yet a complete valid Kanban QR
    setHasExternalScan(false);
    setScannedQrQty(null);
    setInputMode('MANUAL');

    const clean = trimmed.toUpperCase();
    const hasUnderscoreSegments = clean.includes('_');

    // 2. Locator tags (strictly anchored or explicitly prefixed so Part No substrings like ACG7... never match Rack G7)
    // Skip locator auto-mutation when editing an existing item (Locator is locked)
    if (!isEditMode && (!hasUnderscoreSegments || /^(?:DA4D|DY3T|DA2D|DA5T|CY3|LOC|ZONE|RACK)[-_]/.test(clean))) {
      const rackMatch = clean.match(/^(?:DA4D-[23](?:\.01)?[-_]|LOC[-_]|ZONE[-_]|RACK[-_])?([B-K])[-_\s]*(?:BAY[-_\s]*)?0?([1-9]|1[0-2])(?:[-_\s]*(?:LEVEL|LVL|L)?[-_\s]*([1-4]))?$/i);
      const cy3Match = clean.match(/^(?:DY3T[-_]1\.0([1-4])|CY3[-_]([A-D]))[-_\s]*(?:([A-D])?0?([1-9]|1[0-9]|2[0-5]))(?:[-_\s]*(?:LEVEL|LVL|L)?[-_\s]*([1-4]))?$/i);
      const floorMatch = clean.match(/^(?:DA4D-1(?:\.01)?[-_])?(X[1-8])[-_\s]*0?([1-9]|1[0-2])?$/i);
      const railMatch = clean.match(/^(?:DA2D-1(?:\.01)?[-_])?(?:FR|R)(1[0-3]|[1-9])[-_\s]*0?([1-8])?$/i);
      const a5TentMatch = clean.match(/^DA5T[-_.]?([1-4])[-_.]?0?([1-7])[-_.]?R([1-4])[-_.]?(?:C)?0?([1-7])$/i);

      if (a5TentMatch) {
        const tNum = a5TentMatch[1];
        const gNum = parseInt(a5TentMatch[2], 10) || 1;
        const rNum = parseInt(a5TentMatch[3], 10) || 1;
        const cNum = parseInt(a5TentMatch[4], 10) || 1;
        const tentZone = `T${tNum}` as StorageZone;
        setZone(tentZone);
        setA5Group(gNum);
        setA5Row(rNum);
        setA5Col(cNum);
        setBayNumber(cNum);
        setLevel(rNum as ShelfLevel);
        setPalletPosition(undefined);
        setActiveCustomLocator(formatA5TentLocator(tentZone, gNum, rNum, cNum));
        return;
      }

      if (rackMatch && rackMatch[1]) {
        const z = rackMatch[1] as StorageZone;
        const b = parseInt(rackMatch[2], 10) || 1;
        const l = rackMatch[3] ? (parseInt(rackMatch[3], 10) as ShelfLevel) : 1;
        setZone(z);
        setBayNumber(b);
        setLevel(l);
        return;
      }

      if (cy3Match) {
        const rowNum = cy3Match[1] || '1';
        const rowLetter = (cy3Match[2] || (rowNum === '1' ? 'A' : rowNum === '2' ? 'B' : rowNum === '3' ? 'C' : 'D')) as StorageZone;
        const cy3Zone = `CY3-${rowLetter}` as StorageZone;
        const bNum = cy3Match[4] ? parseInt(cy3Match[4], 10) : 1;
        const lNum = cy3Match[5] ? (parseInt(cy3Match[5], 10) as ShelfLevel) : 1;
        setZone(cy3Zone);
        setBayNumber(bNum);
        setLevel(lNum);
        return;
      }

      if (floorMatch) {
        const xGroup = (floorMatch[1] || 'X1').toUpperCase() as StorageZone;
        const colNum = floorMatch[2] ? parseInt(floorMatch[2], 10) : 1;
        setZone(xGroup);
        setBayNumber(colNum);
        setLevel(1);
        return;
      }

      if (railMatch) {
        const railNum = parseInt(railMatch[1], 10) || 1;
        const posNum = railMatch[2] ? parseInt(railMatch[2], 10) : 1;
        const railZone = `R${railNum}` as StorageZone;
        setZone(railZone);
        setBayNumber(posNum);
        setLevel(1);
        return;
      }
    }

    // 3. Partial Kanban typing or single Part No. scan assist (without setting scannedQrQty until all 5 fields are valid)
    const parts = trimmed.split('_');
    const hasExplicitLineSegment = parts.length >= 4 && /^[A-Z0-9-]{1,20}$/i.test(parts[3].trim());
    if (type === 'IN' && parts.length >= 1 && parts[0].length >= 3) {
      const parsedModel = parts[0].toUpperCase();
      setModelHE(parsedModel);
      setModelSearchQuery(parsedModel);
      const masterMatch = masterData.find(m => m.modelHE.trim().toUpperCase() === parsedModel);
      if (masterMatch) {
        if (Number(masterMatch.stdQtyPerPallet) > 0) {
          setStdQtyPerPallet(masterMatch.stdQtyPerPallet);
        }
        if (!hasExplicitLineSegment && masterMatch.useLine) {
          const resolvedLine = resolveMasterUseLine(masterMatch.useLine);
          if (resolvedLine) setUseLine(resolvedLine);
        }
      }
    }
    if (parts.length >= 2 && /^\d{4}-\d{2}-\d{2}$/.test(parts[1])) {
      setQrLabelDate(parts[1]);
    }
    if (parts.length >= 3 && /^\d{1,2}:\d{2}$/.test(parts[2])) {
      setManualTime(parts[2]);
    }
    if (type !== 'OUT' && hasExplicitLineSegment) {
      setUseLine(resolveMasterUseLine(parts[3].trim().toUpperCase()));
    }
  };

  // Camera QR Scan Callback
  const handleQRScanDecoded = (decodedText: string) => {
    handleRawScanInput(decodedText);
    setSuccessMessage(`✅ สแกนสำเร็จ: ${decodedText}`);
    setCameraActive(false);
  };

  // Copy Composed QR String
  const handleCopyQRString = () => {
    navigator.clipboard.writeText(composedQRString);
    setCopiedQR(true);
    setTimeout(() => setCopiedQR(false), 2000);
  };

  // Batch Submit Handler (Atomic Multi-Locator Execution)
  const handleBatchSubmit = () => {
    if (submittingRef.current || isSubmitting) return;
    setValidationError(null);
    setHasAttemptedSubmit(true);

    const cleanModel = modelHE.trim().toUpperCase();
    if (batchRows.length === 0) {
      setValidationError('⚠️ กรุณาเลือกพิกัดอย่างน้อย 1 ตำแหน่งในกลุ่ม');
      return;
    }
    if (!cleanModel) {
      setValidationError('⚠️ กรุณาระบุรหัสสินค้า (Parts No) สำหรับกลุ่มนี้');
      return;
    }

    if (type === 'IN') {
      if (!Number.isFinite(stdQtyPerPallet) || stdQtyPerPallet <= 0) {
        setValidationError('⚠️ กรุณากรอกความจุมาตรฐานต่อพาเลท (มากกว่า 0)');
        return;
      }
      if (!useLine.trim()) {
        setValidationError('⚠️ กรุณาเลือกไลน์ที่ผลิต (Production Line)');
        return;
      }
      if (!productionDate.trim()) {
        setValidationError('⚠️ กรุณาระบุวันที่ผลิต (Production Date)');
        return;
      }
    } else if (type === 'OUT') {
      if (!useLine.trim()) {
        setValidationError('⚠️ กรุณาเลือกไลน์ที่นำไปใช้ (Target Use Line)');
        return;
      }
    }

    const seenTargets = new Set<string>();
    const entries: BatchMovementEntry[] = [];

    for (let i = 0; i < batchRows.length; i++) {
      const row = batchRows[i];
      if (!Number.isFinite(row.qty) || row.qty <= 0) {
        setValidationError(`⚠️ กรุณากรอกจำนวนชิ้นงานมากกว่า 0 ที่พิกัด ${row.slot.locatorCode}`);
        return;
      }

      if (type === 'IN') {
        if (row.slot.item) {
          setValidationError(`⚠️ พิกัด ${row.slot.locatorCode} มีสินค้าอยู่แล้ว กรุณาลบออกก่อนรับเข้าแบบกลุ่ม`);
          return;
        }
      } else {
        if (!row.slot.item) {
          setValidationError(`⚠️ ไม่พบสต็อกพาเลทต้นทางที่พิกัด ${row.slot.locatorCode}`);
          return;
        }
        if (row.slot.item.modelHE.trim().toUpperCase() !== cleanModel) {
          setValidationError(`⚠️ พิกัด ${row.slot.locatorCode} มีรหัสสินค้า ${row.slot.item.modelHE} ไม่ตรงกับกลุ่ม (${cleanModel})`);
          return;
        }
        if (row.qty > row.slot.item.quantity) {
          setValidationError(
            `⚠️ จำนวนที่พิกัด ${row.slot.locatorCode} (${row.qty.toLocaleString()}) เกินยอดคงเหลือ (${row.slot.item.quantity.toLocaleString()} ชิ้น)`
          );
          return;
        }
        if (type === 'OUT') {
          const qBlock = checkOutboundQuarantineBlock(row.slot.item, language as 'th' | 'en');
          if (qBlock.blocked) {
            setValidationError(`⛔ [${row.slot.locatorCode}] ${qBlock.reason || 'สินค้าติดสถานะกักกัน (HOLD) ห้ามเบิกออก'}`);
            return;
          }
        }
      }

      if (type === 'TRANSFER') {
        if (!row.targetSlot) {
          setValidationError(`⚠️ กรุณาเลือกพิกัดปลายทางสำหรับต้นทาง ${row.slot.locatorCode}`);
          return;
        }
        const dstUpper = row.targetSlot.locatorCode.toUpperCase();
        if (dstUpper === row.slot.locatorCode.toUpperCase()) {
          setValidationError(`⚠️ พิกัดปลายทาง (${dstUpper}) ต้องไม่ซ้ำกับพิกัดต้นทาง`);
          return;
        }
        if (seenTargets.has(dstUpper)) {
          setValidationError(`⚠️ พบพิกัดปลายทางซ้ำกันในกลุ่ม: ${dstUpper}`);
          return;
        }
        if (row.targetSlot.item) {
          setValidationError(`⚠️ พิกัดปลายทาง ${dstUpper} มีสินค้าอยู่แล้ว`);
          return;
        }
        seenTargets.add(dstUpper);
      }

      entries.push({
        zone: row.slot.zone,
        bayNumber: row.slot.bayNumber,
        level: row.slot.level,
        palletPosition: row.slot.palletPosition,
        locatorCode: row.slot.locatorCode,
        actualQty: row.qty,
        targetItemId: row.slot.item?.id,
        targetZone: row.targetSlot?.zone,
        targetBayNumber: row.targetSlot?.bayNumber,
        targetLevel: row.targetSlot?.level,
        targetPalletPosition: row.targetSlot?.palletPosition,
        targetLocatorCode: row.targetSlot?.locatorCode,
      });
    }

    if (!onSaveBatchMovement) {
      setValidationError('⚠️ ไม่พบตัวจัดการบันทึกรายการแบบกลุ่ม');
      return;
    }

    submittingRef.current = true;
    setIsSubmitting(true);

    const res = onSaveBatchMovement({
      type,
      modelHE: cleanModel,
      useLine,
      remark,
      stdQtyPerPallet: type === 'IN' ? stdQtyPerPallet : undefined,
      inboundDate: type === 'IN' ? manualDate : undefined,
      productionDate: type === 'IN' ? productionDate : undefined,
      entries,
    });

    if (res && res.ok === false) {
      submittingRef.current = false;
      setIsSubmitting(false);
      setValidationError(res.error || '⚠️ ไม่สามารถบันทึกรายการแบบกลุ่มได้');
      return;
    }

    if (!availableModels.some((m) => m.modelHE.toUpperCase() === cleanModel)) {
      handleLearnNewPart(cleanModel, 'Custom Added Part', batchRows[0]?.qty || stdQtyPerPallet);
    }

    const totalSum = batchRows.reduce((s, r) => s + (Number(r.qty) || 0), 0);
    const actText = type === 'IN' ? 'รับเข้าแบบกลุ่ม' : type === 'OUT' ? 'เบิกออกแบบกลุ่ม' : 'ย้ายพิกัดแบบกลุ่ม';
    setSuccessMessage(`✅ บันทึก${actText} ${cleanModel} (${batchRows.length} พาเลท • รวม ${totalSum.toLocaleString()} ชิ้น) สำเร็จ!`);
    onBatchSuccess?.();
    setTimeout(() => onClose(), 900);
  };

  // Form Submit Handler (AUD-06: atomic validation & synchronous submit lock)
  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (multiLocatorMode && !isEditMode) {
      handleBatchSubmit();
      return;
    }
    if (submittingRef.current || isSubmitting) return;
    setValidationError(null);
    setHasAttemptedSubmit(true);

    const cleanModel = modelHE.trim().toUpperCase();

    // Mandatory validation check
    if (type === 'IN') {
      if (!inValidationState.isValid) {
        setValidationError(
          `⚠️ กรุณากรอกข้อมูลบังคับให้ครบ: ${inValidationState.missingLabels.join(', ')}`
        );
        return;
      }
    } else if (type === 'OUT') {
      if (!currentSlotItem) {
        setValidationError('⚠️ ไม่พบสต็อกพาเลทต้นทางในพิกัดที่ระบุ ไม่สามารถเบิกออกได้');
        return;
      }
      if (!outValidationState.isValid) {
        setValidationError(
          `⚠️ กรุณากรอกข้อมูลให้ครบ: ${outValidationState.missingLabels.join(', ')}`
        );
        return;
      }
    } else {
      if (!cleanModel) {
        setValidationError('⚠️ กรุณาระบุรหัสสินค้า (Parts No)');
        return;
      }

      if (!Number.isFinite(actualQty) || actualQty <= 0) {
        setValidationError('⚠️ กรุณาระบุจำนวนสินค้าที่ต้องการย้ายให้มากกว่า 0');
        return;
      }

      if (!currentSlotItem) {
        setValidationError('⚠️ ไม่พบสต็อกพาเลทต้นทางในพิกัดที่ระบุ ไม่สามารถทำรายการได้');
        return;
      }

      if (!transferValidationState.isValid) {
        setValidationError(
          `⚠️ กรุณากรอกข้อมูลย้ายพิกัดให้ครบ: ${transferValidationState.missingLabels.join(', ')}`
        );
        return;
      }
    }

    // Model Mixing & Placement Validation
    if (!placementValidation.allowed) {
      setValidationError(placementValidation.reason || '⚠️ ไม่อนุญาตให้จัดเก็บปน Model ในพาเลทเดียวกัน');
      return;
    }

    // AUD-01 Quarantine OUT validation: Block EXPIRED, CONDITION_NG, non-DUE_TODAY HOLD
    if (type === 'OUT' && outboundQuarantineCheck.blocked) {
      setValidationError(outboundQuarantineCheck.reason || '⛔ สินค้าติดสถานะกักกัน (HOLD) ห้ามเบิกออก');
      return;
    }

    // Stock OUT validation: Check against slot quantity
    if (type === 'OUT' && currentSlotItem && actualQty > currentSlotItem.quantity) {
      setValidationError(`⚠️ จำนวนที่ต้องการเบิก (${actualQty.toLocaleString()}) เกินกว่ายอดคงเหลือในช่อง (${currentSlotItem.quantity.toLocaleString()} ชิ้น)`);
      return;
    }

    // TRANSFER validation: Cannot transfer to identical canonical slot
    if (type === 'TRANSFER') {
      if (effectiveCurrentLocator.toUpperCase() === effectiveTargetLocator.toUpperCase()) {
        setValidationError('⚠️ พิกัดปลายทางต้องไม่ซ้ำกับพิกัดต้นทาง');
        return;
      }
      if (currentSlotItem && actualQty > currentSlotItem.quantity) {
        setValidationError(`⚠️ จำนวนที่ต้องการย้าย (${actualQty.toLocaleString()}) เกินกว่ายอดคงเหลือในช่อง (${currentSlotItem.quantity.toLocaleString()} ชิ้น)`);
        return;
      }
    }

    const trimmedManualRef = manualReferenceQtyInput.trim();
    const parsedManualRef = trimmedManualRef !== '' ? Number(trimmedManualRef) : NaN;
    if (type !== 'TRANSFER' && scannedQrQty === null && trimmedManualRef !== '' && (!Number.isFinite(parsedManualRef) || parsedManualRef <= 0)) {
      setValidationError(
        type === 'OUT'
          ? '⚠️ จำนวนที่ขอเบิกต้องเป็นตัวเลขมากกว่า 0 หรือเว้นว่างไว้'
          : '⚠️ ยอดอ้างอิงตามใบเบิก/ป้ายต้องเป็นตัวเลขมากกว่า 0 หรือเว้นว่างไว้'
      );
      return;
    }

    // Lock immediately to prevent duplicate submit clicks/taps on PC or iPad
    submittingRef.current = true;
    setIsSubmitting(true);

    const finalScanInput = hasExternalScan && scanInput.trim()
      ? scanInput.trim()
      : (scanInput.trim() || composedQRString);

    const effectiveLocator = activeCustomLocator || (isA5TentZone(zone) ? formatA5TentLocator(zone, a5Group, a5Row, a5Col) : formatLocatorCode(zone, bayNumber, level, palletPosition));

    const resolvedQuantityCheck: number | null =
      type === 'TRANSFER'
        ? null
        : scannedQrQty !== null && scannedQrQty > 0
        ? scannedQrQty
        : Number.isFinite(parsedManualRef) && parsedManualRef > 0
        ? parsedManualRef
        : null;

    const resolvedReferenceSource: MovementReferenceSource =
      type === 'TRANSFER'
        ? 'TRANSFER'
        : scannedQrQty !== null && scannedQrQty > 0
        ? 'QR'
        : Number.isFinite(parsedManualRef) && parsedManualRef > 0
        ? 'MANUAL_REF'
        : 'NONE';

    const result = onSaveMovement({
      type,
      scanInput: finalScanInput,
      modelHE: cleanModel,
      zone,
      bayNumber: isA5TentZone(zone) ? a5Col : bayNumber,
      level: isA5TentZone(zone) ? (a5Row as ShelfLevel) : level,
      quantityCheck: resolvedQuantityCheck,
      actualQty,
      referenceSource: resolvedReferenceSource,
      useLine,
      remark,
      stdQtyPerPallet: activeStdCapacity,
      protectionMethod: 'NOT_APPLICABLE',
      targetZone: type === 'TRANSFER' && targetZone ? (targetZone as StorageZone) : undefined,
      targetBayNumber: type === 'TRANSFER' && targetZone ? (isA5TentZone(targetZone) ? targetA5Col : targetBayNumber) : undefined,
      targetLevel: type === 'TRANSFER' && targetZone ? (isA5TentZone(targetZone) ? (targetA5Row as ShelfLevel) : ((targetLevel > 0 ? targetLevel : 1) as ShelfLevel)) : undefined,
      targetPalletPosition: type === 'TRANSFER' && isMultiPalletTarget && targetPalletPosition ? targetPalletPosition : undefined,
      palletPosition: isA5TentZone(zone) ? undefined : (palletPosition || currentSlotItem?.palletPosition),
      locatorCode: effectiveLocator,
      targetLocatorCode: type === 'TRANSFER' && effectiveTargetLocator ? effectiveTargetLocator : undefined,
      targetItemId: isEditMode ? (targetItemObj?.id || currentSlotItem?.id) : (targetItemObj?.id || (type === 'OUT' || type === 'TRANSFER' ? currentSlotItem?.id : undefined)),
      inboundDate: type === 'IN' ? manualDate : undefined,
      productionDate: type === 'IN' && productionDate ? productionDate : undefined,
      wrappingDate: undefined,
      isEditMode: isEditMode || undefined,
    });

    if (result && result.ok === false) {
      submittingRef.current = false;
      setIsSubmitting(false);
      setValidationError(result.error || '⚠️ ไม่สามารถบันทึกข้อมูลได้ กรุณาตรวจสอบพิกัดและจำนวนสินค้า');
      return;
    }

    // Automatically learn new Parts No only after transaction succeeds
    if (!availableModels.some(m => m.modelHE.toUpperCase() === cleanModel)) {
      handleLearnNewPart(cleanModel, 'Custom Added Part', actualQty);
    }

    const actionText = isEditMode ? 'การแก้ไขข้อมูล' : type === 'IN' ? 'รับเข้า' : type === 'OUT' ? 'เบิกจ่าย' : 'ย้ายพิกัด';
    const locText = effectiveLocator;
    const targetLocText = type === 'TRANSFER' ? ` -> ${effectiveTargetLocator}` : '';
    setSuccessMessage(`✅ บันทึก${actionText} ${cleanModel} ที่ ${locText}${targetLocText} (${actualQty.toLocaleString()} ชิ้น) สำเร็จ!`);

    if (batchMode && !isEditMode) {
      setScanInput('');
      setScannedQrQty(null);
      setManualReferenceQtyInput('');
      setHasExternalScan(false);
      setRemark('');
      setHasAttemptedSubmit(false);
      setTimeout(() => {
        setSuccessMessage(null);
        submittingRef.current = false;
        setIsSubmitting(false);
      }, 1500);
    } else {
      setTimeout(() => onClose(), 900);
    }
  };

  // Filtered Items for Search Drawer
  const filteredExistingItems = useMemo(() => {
    if (!itemFilterQuery.trim()) return existingItems.slice(0, 8);
    const q = itemFilterQuery.toLowerCase().trim();
    return existingItems.filter(item => 
      item.modelHE.toLowerCase().includes(q) ||
      item.partName.toLowerCase().includes(q) ||
      item.locatorCode.toLowerCase().includes(q) ||
      item.useLine.toLowerCase().includes(q)
    ).slice(0, 15);
  }, [existingItems, itemFilterQuery]);

  const batchTotalQty = useMemo(
    () => batchRows.reduce((s, r) => s + (Number(r.qty) || 0), 0),
    [batchRows]
  );

  const batchBlockedByQuarantine = useMemo(() => {
    if (!multiLocatorMode || type !== 'OUT') return false;
    return batchRows.some(
      (r) => r.slot.item && checkOutboundQuarantineBlock(r.slot.item, language as 'th' | 'en').blocked
    );
  }, [multiLocatorMode, type, batchRows, language]);

  // ALL HOOKS EXECUTED ABOVE. Early return placed cleanly after all hooks:
  if (!isOpen) return null;

  const isRackZone = !String(zone).startsWith('X') && !String(zone).startsWith('R') && !String(zone).startsWith('FR') && !String(zone).startsWith('T');

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-slate-900/60 dark:bg-slate-950/85 backdrop-blur-xs animate-fadeIn">
      {/* POPUP CONTAINER - Visible Frame, Expands Cleanly for Multi-Locator Batch or Camera */}
      <div
        className={`bg-white dark:bg-slate-900 border-2 border-slate-200 dark:border-slate-700 rounded-2xl w-full text-slate-900 dark:text-slate-100 shadow-2xl relative flex flex-col overflow-hidden transition-[max-width,max-height] duration-150 ${
          multiLocatorMode && !isEditMode
            ? 'max-w-3xl max-h-[92dvh]'
            : cameraActive
            ? 'max-w-xl max-h-[92dvh]'
            : 'max-w-lg max-h-[92dvh]'
        }`}
      >
        
        {/* ========================================================================= */}
        {/* 1. HEADER (CLEAN & MODERN)                                                */}
        {/* ========================================================================= */}
        <div className="px-4 py-2.5 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/80 flex items-center justify-between shrink-0 gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <div className={`p-1.5 rounded-lg shrink-0 ${
              isEditMode
                ? 'bg-amber-50 dark:bg-amber-500/20 text-amber-600 dark:text-amber-400 border border-amber-200 dark:border-amber-500/30'
                : type === 'IN' 
                ? 'bg-emerald-50 dark:bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-500/30' 
                : type === 'OUT'
                ? 'bg-blue-50 dark:bg-blue-500/20 text-blue-600 dark:text-blue-400 border border-blue-200 dark:border-blue-500/30'
                : 'bg-purple-50 dark:bg-purple-500/20 text-purple-600 dark:text-purple-400 border border-purple-200 dark:border-purple-500/30'
            }`}>
              {isEditMode ? <Pencil className="w-4 h-4" /> : multiLocatorMode ? <Layers className="w-4 h-4" /> : type === 'IN' ? <ArrowDownRight className="w-4 h-4" /> : type === 'OUT' ? <ArrowUpRight className="w-4 h-4" /> : <ArrowRightLeft className="w-4 h-4" />}
            </div>
            <div className="min-w-0">
              <h3 className="font-black text-sm tracking-tight text-slate-900 dark:text-white flex items-center gap-1.5 flex-wrap">
                <span>
                  {isEditMode
                    ? '✏️ แก้ไขข้อมูลรับเข้าเดิม (Edit Stock IN)'
                    : multiLocatorMode
                    ? type === 'IN'
                      ? '📥 รับเข้าสินค้าแบบกลุ่ม (Batch IN)'
                      : type === 'OUT'
                      ? '📤 เบิกออกสินค้าแบบกลุ่ม (Batch OUT)'
                      : '🔄 ย้ายพิกัดแบบกลุ่ม (Batch Transfer)'
                    : type === 'IN'
                    ? '📥 รับเข้าสินค้า (Stock IN)'
                    : type === 'OUT'
                    ? '📤 เบิกออกสินค้า (Stock OUT)'
                    : '🔄 ย้ายพิกัดสินค้า (Transfer)'}
                </span>
                <span className="text-[9.5px] font-mono px-1.5 py-0.5 bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 rounded">
                  {multiLocatorMode && !isEditMode
                    ? `${batchRows.length} พิกัด • ${batchTotalQty.toLocaleString()} ชิ้น`
                    : effectiveCurrentLocator}
                </span>
              </h3>
            </div>
          </div>

          <button
            onClick={onClose}
            className="w-7 h-7 rounded-lg text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200 dark:hover:bg-slate-800 flex items-center justify-center transition-colors shrink-0"
            title="ปิดหน้าต่าง"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* ========================================================================= */}
        {/* 2. TRANSACTION TYPE SWITCHER (IN / OUT / TRANSFER) OR EDIT LOCK BANNER    */}
        {/* ========================================================================= */}
        {isEditMode ? (
          <div className="px-3 pt-2 pb-1 bg-amber-50/70 dark:bg-amber-950/30 border-b border-amber-200 dark:border-amber-500/30 shrink-0">
            <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-amber-100/80 dark:bg-amber-500/15 border border-amber-300 dark:border-amber-500/40 text-[11px] font-bold text-amber-900 dark:text-amber-200">
              <span className="flex items-center gap-1.5">
                <Lock className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                <span>โหมดแก้ไขข้อมูลเดิม — ล็อกพิกัด ({effectiveCurrentLocator}) และวันที่รับเข้า ({manualDate})</span>
              </span>
              <span className="px-1.5 py-0.5 rounded bg-amber-500 text-white text-[9.5px] font-black shrink-0">
                EDIT IN
              </span>
            </div>
          </div>
        ) : (
          <div className="px-3 pt-2 pb-1 bg-slate-50/70 dark:bg-slate-950/40 shrink-0 space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="grid grid-cols-3 gap-1 p-0.5 bg-slate-100 dark:bg-slate-950 rounded-xl border border-slate-200 dark:border-slate-800 flex-1 min-w-[230px]">
                <button
                  type="button"
                  onClick={() => {
                    setType('IN');
                    setValidationError(null);
                    setHasAttemptedSubmit(false);
                    setManualReferenceQtyInput('');
                    if (multiLocatorMode) {
                      setBatchRows((prev) =>
                        prev
                          .filter((r) => !r.slot.item)
                          .map((r) => ({ ...r, targetSlot: null }))
                      );
                      setModelHE('');
                      setModelSearchQuery('');
                      setStdQtyPerPallet(0);
                      setUseLine('');
                    } else if (!targetItemObj) {
                      setModelHE('');
                      setModelSearchQuery('');
                      setActualQty(0);
                      setScannedQrQty(null);
                      setHasExternalScan(false);
                      setStdQtyPerPallet(0);
                      setUseLine('');
                      setProductionDate('');
                      setScanInput('');
                    }
                  }}
                  className={`h-8 rounded-lg font-black text-xs flex items-center justify-center gap-1 transition-all ${
                    type === 'IN'
                      ? 'bg-emerald-600 text-white shadow-sm ring-1 ring-emerald-400'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 hover:bg-white dark:hover:bg-slate-800/60'
                  }`}
                >
                  <ArrowDownRight className="w-3.5 h-3.5" />
                  <span>รับเข้า (IN)</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setType('OUT');
                    setValidationError(null);
                    setHasAttemptedSubmit(false);
                    setScannedQrQty(null);
                    setManualReferenceQtyInput('');
                    setHasExternalScan(false);
                    setScanInput('');
                    setCameraActive(false);
                    setManualDate(getBangkokDateString(new Date()));
                    if (multiLocatorMode) {
                      const occupiedOnly = batchRows
                        .filter((r) => Boolean(r.slot.item))
                        .map((r) => ({ ...r, qty: r.slot.item?.quantity || r.qty, targetSlot: null }));
                      setBatchRows(occupiedOnly);
                      const firstItem = occupiedOnly[0]?.slot.item;
                      if (firstItem) {
                        setModelHE(firstItem.modelHE);
                      } else {
                        setModelHE('');
                      }
                      setUseLine('');
                    } else if (currentSlotItem) {
                      setActualQty(currentSlotItem.quantity);
                      setUseLine('');
                    } else {
                      setUseLine('');
                    }
                  }}
                  className={`h-8 rounded-lg font-black text-xs flex items-center justify-center gap-1 transition-all ${
                    type === 'OUT'
                      ? 'bg-blue-600 text-white shadow-sm ring-1 ring-blue-400'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 hover:bg-white dark:hover:bg-slate-800/60'
                  }`}
                >
                  <ArrowUpRight className="w-3.5 h-3.5" />
                  <span>เบิกออก (OUT)</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setType('TRANSFER');
                    setValidationError(null);
                    setHasAttemptedSubmit(false);
                    setScannedQrQty(null);
                    setManualReferenceQtyInput('');
                    setHasExternalScan(false);
                    setScanInput('');
                    if (multiLocatorMode) {
                      const occupiedOnly = batchRows
                        .filter((r) => Boolean(r.slot.item))
                        .map((r) => ({ ...r, qty: r.slot.item?.quantity || r.qty, targetSlot: null }));
                      setBatchRows(occupiedOnly);
                      const firstItem = occupiedOnly[0]?.slot.item;
                      if (firstItem) {
                        setModelHE(firstItem.modelHE);
                      } else {
                        setModelHE('');
                      }
                    } else {
                      setActualQty(0);
                      setTargetZone('');
                      setTargetBayNumber(0);
                      setTargetLevel(0);
                      setTargetA5Group(0);
                      setTargetA5Row(0);
                      setTargetA5Col(0);
                      setTargetPalletPosition('');
                    }
                  }}
                  className={`h-8 rounded-lg font-black text-xs flex items-center justify-center gap-1 transition-all ${
                    type === 'TRANSFER'
                      ? 'bg-purple-600 text-white shadow-sm ring-1 ring-purple-400'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200 hover:bg-white dark:hover:bg-slate-800/60'
                  }`}
                >
                  <ArrowRightLeft className="w-3.5 h-3.5" />
                  <span>ย้ายพิกัด</span>
                </button>
              </div>

              {/* Single vs Multi-Locator Segmented Switcher */}
              <div className="flex items-center gap-0.5 p-0.5 bg-slate-100 dark:bg-slate-950 rounded-xl border border-slate-200 dark:border-slate-800 shrink-0">
                <button
                  type="button"
                  onClick={() => handleToggleMultiLocatorMode(false)}
                  className={`h-8 px-2.5 rounded-lg text-[11px] font-black transition-all whitespace-nowrap ${
                    !multiLocatorMode
                      ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 shadow-xs'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  ทีละพิกัด
                </button>
                <button
                  type="button"
                  onClick={() => handleToggleMultiLocatorMode(true)}
                  className={`h-8 px-2.5 rounded-lg text-[11px] font-black flex items-center gap-1 transition-all whitespace-nowrap ${
                    multiLocatorMode
                      ? 'bg-emerald-600 text-white shadow-xs ring-1 ring-emerald-400'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <Layers className="w-3 h-3" />
                  <span>หลายพิกัด</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Success Alert Banner */}
        {successMessage && (
          <div className="mx-3 mt-1.5 p-2 bg-emerald-50 dark:bg-emerald-950/90 border border-emerald-400 dark:border-emerald-500 rounded-lg text-emerald-800 dark:text-emerald-300 text-xs font-bold flex items-center gap-2 animate-fadeIn shrink-0">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
            <span className="whitespace-normal leading-snug">{successMessage}</span>
          </div>
        )}

        {/* Validation Error Banner */}
        {validationError && (
          <div className="mx-3 mt-1.5 p-2.5 bg-rose-50 dark:bg-rose-950/90 border border-rose-400 dark:border-rose-500 rounded-lg text-rose-800 dark:text-rose-200 text-xs font-bold flex items-start gap-2 animate-fadeIn shrink-0">
            <AlertCircle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
            <span className="whitespace-normal leading-snug">{validationError}</span>
          </div>
        )}

        {/* ========================================================================= */}
        {/* 3. SCROLLABLE FORM BODY (CONCISE & UNCLUTTERED)                            */}
        {/* ========================================================================= */}
        <form noValidate onSubmit={handleSubmit} className="px-3 sm:px-4 py-2 space-y-2.5 overflow-y-auto flex-1 text-xs">
          {multiLocatorMode && !isEditMode ? (
            <BatchScannerSection
              type={type}
              modelHE={modelHE}
              matchedMasterPart={matchedMasterPart}
              hasMasterCapacity={hasMasterCapacity}
              stdQtyPerPallet={stdQtyPerPallet}
              setStdQtyPerPallet={setStdQtyPerPallet}
              useLine={useLine}
              setUseLine={setUseLine}
              useLines={useLines}
              outLineOptions={outLineOptions}
              manualDate={manualDate}
              setManualDate={setManualDate}
              onSetDateToToday={setDateToToday}
              productionDate={productionDate}
              setProductionDate={setProductionDate}
              remark={remark}
              setRemark={setRemark}
              existingItems={existingItems}
              batchRows={batchRows}
              setBatchRows={setBatchRows}
              batchDefaultQty={batchDefaultQty}
              setBatchDefaultQty={setBatchDefaultQty}
              pickerArea={pickerArea}
              setPickerArea={setPickerArea}
              pickerZoneId={pickerZoneId}
              setPickerZoneId={setPickerZoneId}
              pickerSubFilter={pickerSubFilter}
              setPickerSubFilter={setPickerSubFilter}
              transferArea={transferArea}
              setTransferArea={setTransferArea}
              transferZoneId={transferZoneId}
              setTransferZoneId={setTransferZoneId}
              transferSubFilter={transferSubFilter}
              setTransferSubFilter={setTransferSubFilter}
              hasAttemptedSubmit={hasAttemptedSubmit}
              onSelectModelForBatch={handleSelectModelForBatch}
              availableModels={availableModels}
              onClearError={() => setValidationError(null)}
            />
          ) : (
            <>
          {/* Quick Scan / Barcode One-Liner (Hidden in OUT when slot item is loaded so only Qty & Target Line are editable) */}
          {!(type === 'OUT' && currentSlotItem) && (
            <div className="bg-slate-50 dark:bg-slate-950/60 p-2 rounded-xl border border-slate-200 dark:border-slate-800 flex items-center gap-1.5">
              <div className="relative flex-1 flex items-center">
                <QrCode className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 absolute left-2.5 pointer-events-none" />
                <input
                  type="text"
                  value={scanInput}
                  onChange={(e) => handleRawScanInput(e.target.value)}
                  placeholder={isEn ? 'Scan barcode or type KANBAN...' : 'ยิงบาร์โค้ด หรือ พิมพ์ KANBAN...'}
                  className="w-full h-9 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 focus:border-blue-500 rounded-lg pl-8 pr-20 text-xs font-mono text-blue-700 dark:text-blue-300 placeholder-slate-400 dark:placeholder-slate-500 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setCameraActive(!cameraActive)}
                  className={`absolute right-1 h-7 px-2.5 rounded-md text-[11px] font-bold flex items-center gap-1 whitespace-nowrap ${
                    cameraActive 
                      ? 'bg-rose-600 hover:bg-rose-500 text-white' 
                      : 'bg-blue-600 hover:bg-blue-500 text-white'
                  }`}
                >
                  <Camera className="w-3.5 h-3.5" />
                  <span>{cameraActive ? (isEn ? 'Close' : 'ปิด') : (isEn ? 'Camera' : 'กล้อง')}</span>
                </button>
              </div>

              {!isEditMode && (
                <button
                  type="button"
                  onClick={() => setShowItemSearchDrawer(!showItemSearchDrawer)}
                  className="h-9 px-2.5 rounded-lg bg-white hover:bg-slate-100 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 text-[11px] font-bold border border-slate-300 dark:border-slate-700 flex items-center gap-1 shrink-0 whitespace-nowrap"
                  title={isEn ? 'Search inventory items' : 'ค้นหารายการชิ้นงานในคลัง'}
                >
                  <Search className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-400" />
                  <span className="hidden sm:inline">{isEn ? 'Search' : 'ค้นหา'}</span>
                </button>
              )}
            </div>
          )}

          {/* Camera Scanner Viewport if active */}
          {cameraActive && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between px-1 text-xs">
                <span className="font-bold flex items-center gap-1.5 text-sky-600 dark:text-sky-400">
                  <Camera className="w-3.5 h-3.5" />
                  <span>{isEn ? 'Camera Scanner (1x Standard)' : 'กำลังสแกนผ่านกล้อง (เลนส์ปกติ 1x)'}</span>
                </span>
                <button
                  type="button"
                  onClick={() => setCameraActive(false)}
                  className="min-h-[32px] min-w-[32px] rounded-lg flex items-center justify-center text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                  aria-label={isEn ? 'Close camera' : 'ปิดกล้อง'}
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <QRScanner onScan={handleQRScanDecoded} onClose={() => setCameraActive(false)} />
            </div>
          )}

          {/* Search Drawer if active */}
          {showItemSearchDrawer && (
            <div className="bg-slate-50 dark:bg-slate-950 border border-blue-300 dark:border-blue-500/40 rounded-xl p-2 space-y-1.5 animate-fadeIn">
              <input
                type="text"
                value={itemFilterQuery}
                onChange={(e) => setItemFilterQuery(e.target.value)}
                placeholder="ค้นหา Model, Zone หรือ Line..."
                className="w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg px-2.5 py-1 text-xs text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-slate-500 focus:outline-none focus:border-blue-500"
                autoFocus
              />
              <div className="max-h-28 overflow-y-auto space-y-1 pr-1">
                {filteredExistingItems.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      handleSelectModel(item.modelHE);
                      setZone(item.zone);
                      setBayNumber(item.bayNumber);
                      setLevel(item.level);
                      setUseLine(type === 'OUT' ? '' : (item.useLine || ''));
                      setTargetItemObj(item);
                      if (type === 'OUT' || type === 'TRANSFER') {
                        setActualQty(item.quantity);
                      }
                      setShowItemSearchDrawer(false);
                    }}
                    className="w-full text-left p-1.5 rounded bg-white dark:bg-slate-900 hover:bg-blue-50 dark:hover:bg-blue-950/60 border border-slate-200 dark:border-slate-800 flex items-center justify-between"
                  >
                    <div className="truncate mr-2">
                      <span className="font-mono font-bold text-blue-700 dark:text-blue-400">{item.modelHE}</span>
                      <span className="text-[10px] text-slate-500 dark:text-slate-400 ml-1.5">{item.partName} (Line {item.useLine})</span>
                    </div>
                    <span className="px-1.5 py-0.5 rounded bg-blue-50 dark:bg-blue-500/20 text-blue-700 dark:text-blue-300 font-mono font-bold text-[10px]">
                      {item.locatorCode} ({item.quantity} ชิ้น)
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* FIELD 1: MODEL HE / PART NO */}
          <div className={`bg-slate-50 dark:bg-slate-950/70 p-2.5 rounded-xl border relative ${
            type === 'IN' && hasAttemptedSubmit && inValidationState.missingModel
              ? 'border-rose-400 dark:border-rose-500/70'
              : 'border-slate-200 dark:border-slate-800'
          }`} ref={modelDropdownRef}>
            <div className="flex items-center justify-between mb-1">
              <label className="font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1 text-[11px]">
                <Box className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-400" />
                <span>รหัสสินค้า (Parts No / Model HE):</span>
                {type === 'IN' && <span className="text-rose-500 font-black">*</span>}
              </label>
              {matchedPart?.partName && (
                <span className="text-[10px] text-cyan-700 dark:text-cyan-300 font-bold truncate max-w-[200px]">
                  {matchedPart.partName}
                </span>
              )}
            </div>

            <div className="relative">
              <input
                type="text"
                value={modelHE}
                readOnly={type !== 'IN'}
                disabled={type !== 'IN'}
                onFocus={() => {
                  if (type === 'IN') {
                    setModelSearchQuery(modelHE);
                    setIsModelDropdownOpen(true);
                  }
                }}
                onChange={(e) => {
                  if (type !== 'IN') return;
                  const val = e.target.value.toUpperCase();
                  setModelHE(val);
                  setModelSearchQuery(val);
                  setIsModelDropdownOpen(true);
                  setValidationError(null);
                  const masterMatch = masterData.find(m => m.modelHE.trim().toUpperCase() === val.trim());
                  if (masterMatch && Number(masterMatch.stdQtyPerPallet) > 0) {
                    setStdQtyPerPallet(masterMatch.stdQtyPerPallet);
                  } else {
                    setStdQtyPerPallet(0);
                  }
                  if (type === 'IN' && masterMatch?.useLine) {
                    const resolvedLine = resolveMasterUseLine(masterMatch.useLine);
                    if (resolvedLine) setUseLine(resolvedLine);
                  }
                }}
                placeholder="-- เลือก/ระบุรหัสสินค้า (Parts No) --"
                className={`w-full h-8 bg-white dark:bg-slate-900 border rounded-lg pl-2.5 pr-8 font-mono font-black text-xs text-cyan-700 dark:text-cyan-300 placeholder-slate-400 dark:placeholder-slate-500 focus:outline-none ${
                  type !== 'IN' 
                    ? 'opacity-80 cursor-not-allowed border-slate-200 dark:border-slate-800' 
                    : (hasAttemptedSubmit && inValidationState.missingModel)
                    ? 'border-rose-500 bg-rose-50 dark:bg-rose-950/30 text-rose-800 dark:text-rose-200 focus:border-rose-400 ring-1 ring-rose-500'
                    : 'border-slate-300 dark:border-slate-700 focus:border-cyan-500 dark:focus:border-cyan-400'
                }`}
              />
              {type === 'IN' && (
                <button
                  type="button"
                  onClick={() => setIsModelDropdownOpen(!isModelDropdownOpen)}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white p-0.5"
                >
                  <ChevronDown className={`w-3.5 h-3.5 transition-transform ${isModelDropdownOpen ? 'rotate-180' : ''}`} />
                </button>
              )}

              {/* Suggestions Dropdown */}
              {isModelDropdownOpen && (
                <div className="absolute left-0 right-0 top-full mt-1 bg-white dark:bg-slate-900 border border-cyan-300 dark:border-cyan-500/50 rounded-xl shadow-2xl z-40 max-h-40 overflow-y-auto p-1 space-y-1 animate-fadeIn">
                  {filteredModels.map((m, idx) => (
                    <div
                      key={`${m.modelHE}-${idx}`}
                      onClick={() => handleSelectModel(m.modelHE)}
                      className="w-full text-left p-1.5 rounded-lg bg-slate-50 dark:bg-slate-950/70 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-800 text-xs flex items-center justify-between cursor-pointer"
                    >
                      <div className="truncate mr-2">
                        <span className="font-mono font-black text-slate-900 dark:text-white">{m.modelHE}</span>
                        {m.partName && (
                          <span className="text-[10px] text-slate-500 dark:text-slate-400 ml-1.5 truncate">
                            {m.partName} {m.useLine && <span className="text-blue-600 dark:text-blue-400 ml-1">({m.useLine})</span>}
                          </span>
                        )}
                      </div>
                      <span className="px-1.5 py-0.5 rounded bg-cyan-50 dark:bg-cyan-500/15 text-cyan-700 dark:text-cyan-300 font-mono font-bold text-[10px]">
                        {m.stdQty} ชิ้น
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {type === 'IN' && hasAttemptedSubmit && inValidationState.missingModel && (
              <p className="text-[10px] font-bold text-rose-600 dark:text-rose-400 mt-1 flex items-center gap-1">
                <AlertCircle className="w-3 h-3 shrink-0" />
                <span>กรุณาระบุรหัสสินค้า (Parts No.)</span>
              </p>
            )}

          </div>

          {/* FIELD 2: LOCATOR (IN / OUT / TRANSFER) */}
          {type === 'IN' && (
            <div className={`p-2.5 rounded-xl border space-y-1.5 ${
              isEditMode
                ? 'bg-slate-100/80 dark:bg-slate-950/90 border-amber-300/70 dark:border-amber-500/30'
                : 'bg-slate-50 dark:bg-slate-950/70 border-slate-200 dark:border-slate-800'
            }`}>
              <div className="flex items-center justify-between text-[11px]">
                <label className="font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1">
                  <MapPin className="w-3.5 h-3.5 text-amber-500 dark:text-amber-400" />
                  <span>พิกัดจัดเก็บ (Storage Locator):</span>
                  {isEditMode && (
                    <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-500/20 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-500/40 text-[9.5px] font-bold">
                      <Lock className="w-2.5 h-2.5" />
                      <span>ล็อก (ห้ามแก้ไข)</span>
                    </span>
                  )}
                </label>
                <span className="font-mono font-black text-amber-700 dark:text-amber-300 text-xs">
                  {effectiveCurrentLocator}
                </span>
              </div>

              <div className={isA5TentZone(zone) ? 'space-y-2 text-xs' : 'grid grid-cols-2 gap-2 text-xs'}>
                <div>
                  <label className="block text-[10px] text-slate-500 dark:text-slate-400 mb-0.5">โซน:</label>
                  <select
                    value={zone}
                    disabled={isEditMode}
                    onChange={(e) => {
                      if (isEditMode) return;
                      const newZ = e.target.value as StorageZone;
                      setZone(newZ);
                      if (isA5TentZone(newZ)) {
                        const safeG = Math.max(1, Math.min(7, a5Group));
                        const safeR = Math.max(1, Math.min(4, a5Row));
                        const safeC = Math.max(1, Math.min(7, a5Col));
                        setA5Group(safeG);
                        setA5Row(safeR);
                        setA5Col(safeC);
                        setBayNumber(safeC);
                        setLevel(safeR as ShelfLevel);
                        setPalletPosition(undefined);
                      } else {
                        const maxB = getMaxBaysForZone(newZ);
                        setBayNumber(Math.min(bayNumber, maxB));
                        const newL = (newZ.startsWith('X') || newZ.startsWith('R') || newZ.startsWith('FR')) ? 1 : level;
                        setLevel(newL as ShelfLevel);
                      }
                      setActiveCustomLocator(undefined);
                    }}
                    className={`w-full h-7 border border-slate-300 dark:border-slate-700 rounded-lg px-1.5 text-xs font-bold focus:outline-none ${
                      isEditMode
                        ? 'bg-slate-100 dark:bg-slate-900/70 text-slate-500 dark:text-slate-400 cursor-not-allowed opacity-85'
                        : 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white'
                    }`}
                  >
                    <optgroup label="A4 แร็คมาตรฐาน (B-F)">
                      {['B', 'C', 'D', 'E', 'F'].map(z => <option key={z} value={z}>แร็ค Zone {z}</option>)}
                    </optgroup>
                    <optgroup label="A4 แร็คสูง (G-K)">
                      {['G', 'H', 'I', 'J', 'K'].map(z => <option key={z} value={z}>แร็คสูง Zone {z}</option>)}
                    </optgroup>
                    <optgroup label="CY3 เต็นท์">
                      {['CY3-A', 'CY3-B', 'CY3-C', 'CY3-D'].map(c => <option key={c} value={c}>{c}</option>)}
                    </optgroup>
                    <optgroup label="A4 ลานวางพื้น (X1-X8)">
                      {['X1','X2','X3','X4','X5','X6','X7','X8'].map(x => <option key={x} value={x}>{x} ลานกองพื้น</option>)}
                    </optgroup>
                    <optgroup label="A2 รางเลื่อน (R1-R13)">
                      {Array.from({ length: 13 }, (_, idx) => `R${idx + 1}`).map(r => <option key={r} value={r}>รางเลื่อน {r}</option>)}
                    </optgroup>
                    <optgroup label="A5 เต็นท์วางพื้น (T1-T4)">
                      {['T1', 'T2', 'T3', 'T4'].map(t => <option key={t} value={t}>เต็นท์ {t}</option>)}
                    </optgroup>
                  </select>
                </div>

                {isA5TentZone(zone) ? (
                  <div className="grid grid-cols-3 gap-2">
                    <div>
                      <label className="block text-[10px] text-slate-500 dark:text-slate-400 mb-0.5">กลุ่ม (Group):</label>
                      <select
                        value={a5Group}
                        disabled={isEditMode}
                        onChange={(e) => {
                          if (isEditMode) return;
                          setA5Group(Number(e.target.value));
                          setActiveCustomLocator(undefined);
                        }}
                        className={`w-full h-7 border border-slate-300 dark:border-slate-700 rounded-lg px-1.5 text-xs font-mono font-bold focus:outline-none ${
                          isEditMode
                            ? 'bg-slate-100 dark:bg-slate-900/70 text-slate-500 dark:text-slate-400 cursor-not-allowed opacity-85'
                            : 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white'
                        }`}
                      >
                        {[1, 2, 3, 4, 5, 6, 7].map((g) => (
                          <option key={g} value={g}>กลุ่ม 0{g}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[10px] text-slate-500 dark:text-slate-400 mb-0.5">แถว (Row):</label>
                      <select
                        value={a5Row}
                        disabled={isEditMode}
                        onChange={(e) => {
                          if (isEditMode) return;
                          const r = Number(e.target.value);
                          setA5Row(r);
                          setLevel(r as ShelfLevel);
                          setActiveCustomLocator(undefined);
                        }}
                        className={`w-full h-7 border border-slate-300 dark:border-slate-700 rounded-lg px-1.5 text-xs font-mono font-bold focus:outline-none ${
                          isEditMode
                            ? 'bg-slate-100 dark:bg-slate-900/70 text-slate-500 dark:text-slate-400 cursor-not-allowed opacity-85'
                            : 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white'
                        }`}
                      >
                        {[1, 2, 3, 4].map((r) => (
                          <option key={r} value={r}>แถว R{r}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[10px] text-slate-500 dark:text-slate-400 mb-0.5">ช่อง (Col):</label>
                      <select
                        value={a5Col}
                        disabled={isEditMode}
                        onChange={(e) => {
                          if (isEditMode) return;
                          const c = Number(e.target.value);
                          setA5Col(c);
                          setBayNumber(c);
                          setActiveCustomLocator(undefined);
                        }}
                        className={`w-full h-7 border border-slate-300 dark:border-slate-700 rounded-lg px-1.5 text-xs font-mono font-bold focus:outline-none ${
                          isEditMode
                            ? 'bg-slate-100 dark:bg-slate-900/70 text-slate-500 dark:text-slate-400 cursor-not-allowed opacity-85'
                            : 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white'
                        }`}
                      >
                        {[1, 2, 3, 4, 5, 6, 7].map((c) => (
                          <option key={c} value={c}>ช่อง C0{c}</option>
                        ))}
                      </select>
                    </div>
                  </div>
                ) : (
                  <div>
                    <label className="block text-[10px] text-slate-500 dark:text-slate-400 mb-0.5">
                      {zone.startsWith('X') ? 'แถวย่อย (Row):' : 'ช่วงเสา / Bay:'}
                    </label>
                    <select
                      value={bayNumber}
                      disabled={isEditMode}
                      onChange={(e) => {
                        if (isEditMode) return;
                        setBayNumber(Number(e.target.value));
                        setActiveCustomLocator(undefined);
                      }}
                      className={`w-full h-7 border border-slate-300 dark:border-slate-700 rounded-lg px-1.5 text-xs font-mono font-bold focus:outline-none ${
                        isEditMode
                          ? 'bg-slate-100 dark:bg-slate-900/70 text-slate-500 dark:text-slate-400 cursor-not-allowed opacity-85'
                          : 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white'
                      }`}
                    >
                      {Array.from({ length: getMaxBaysForZone(zone as string) }, (_, i) => i + 1).map((b) => (
                        <option key={b} value={b}>{zone.startsWith('X') ? `แถว R${b}` : `Bay ${b}`}</option>
                      ))}
                    </select>
                  </div>
                )}
              </div>

              {zone.startsWith('X') && (
                <div className="pt-1">
                  <label className="block text-[10px] text-slate-500 dark:text-slate-400 mb-0.5">คอลัมน์ (Col 01-{getMaxColsForFloorGroup(zone as string)}):</label>
                  <select
                    value={level}
                    disabled={isEditMode}
                    onChange={(e) => {
                      if (isEditMode) return;
                      setLevel(Number(e.target.value) as ShelfLevel);
                      setActiveCustomLocator(undefined);
                    }}
                    className={`w-full h-7 border border-slate-300 dark:border-slate-700 rounded-lg px-1.5 text-xs font-mono font-bold focus:outline-none ${
                      isEditMode
                        ? 'bg-slate-100 dark:bg-slate-900/70 text-slate-500 dark:text-slate-400 cursor-not-allowed opacity-85'
                        : 'bg-white dark:bg-slate-900 text-amber-700 dark:text-amber-300'
                    }`}
                  >
                    {Array.from({ length: getMaxColsForFloorGroup(zone as string) }, (_, i) => i + 1).map((c) => (
                      <option key={c} value={c}>Col {String(c).padStart(2, '0')}</option>
                    ))}
                  </select>
                </div>
              )}

              {/* Level Selector Buttons + P1/P2 Pallet Selector */}
              {isRackZone && (
                <div className="pt-1 space-y-1.5">
                  <div className="grid grid-cols-4 gap-1">
                    {([4, 3, 2, 1] as ShelfLevel[]).map((lvl) => {
                      const item = currentBayItems.find((it) => it.level === lvl);
                      const isSelected = level === lvl;
                      return (
                        <button
                          key={lvl}
                          type="button"
                          disabled={isEditMode}
                          onClick={() => {
                            if (isEditMode) return;
                            setLevel(lvl);
                            setActiveCustomLocator(undefined);
                          }}
                          className={`py-1 rounded-md text-center transition-all text-xs font-bold border ${
                            isSelected
                              ? 'bg-emerald-600 text-white border-emerald-500 dark:border-emerald-400 shadow-xs'
                              : item
                              ? 'bg-amber-50 dark:bg-slate-900 border-amber-300 dark:border-slate-700 text-amber-700 dark:text-amber-300'
                              : 'bg-white dark:bg-slate-950 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:border-slate-300 dark:hover:border-slate-700'
                          } ${isEditMode ? 'opacity-75 cursor-not-allowed' : ''}`}
                        >
                          L{lvl} {item ? `(${item.quantity})` : '• ว่าง'}
                        </button>
                      );
                    })}
                  </div>
                  <div className="flex items-center justify-between gap-2 text-[10.5px]">
                    <span className="text-slate-600 dark:text-slate-400 font-bold">ตำแหน่งพาเลท (Pallet Pos):</span>
                    <div className="grid grid-cols-2 gap-1 w-32">
                      {(['P1', 'P2'] as const).map((pos) => (
                        <button
                          key={pos}
                          type="button"
                          disabled={isEditMode}
                          onClick={() => {
                            if (isEditMode) return;
                            setPalletPosition(pos);
                            setActiveCustomLocator(undefined);
                          }}
                          className={`py-0.5 rounded font-mono font-black border transition-all ${
                            palletPosition === pos
                              ? 'bg-amber-500 text-slate-950 border-amber-400 dark:border-amber-300'
                              : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-300 dark:border-slate-700 hover:border-slate-400 dark:hover:border-slate-500'
                          } ${isEditMode ? 'opacity-75 cursor-not-allowed' : ''}`}
                        >
                          {pos}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {type === 'OUT' && (
            <div className="space-y-2">
              <div className="bg-slate-50 dark:bg-slate-950/70 p-2.5 rounded-xl border border-blue-200 dark:border-blue-500/40 flex items-center justify-between text-xs">
                <div>
                  <span className="text-[10px] text-slate-500 dark:text-slate-400 block">พิกัดเบิกออก (ต้นทาง):</span>
                  <span className="font-mono font-black text-amber-700 dark:text-amber-300 text-sm">
                    {effectiveCurrentLocator}
                  </span>
                  <span className="text-[10.5px] text-slate-500 dark:text-slate-400 ml-1.5">
                    {isA5TentZone(zone)
                      ? `(เต็นท์ ${zone} • กลุ่ม ${String(a5Group).padStart(2, '0')} • แถว R${a5Row} • ช่อง C${String(a5Col).padStart(2, '0')})`
                      : `(Zone ${zone} • Bay ${bayNumber} • ชั้น ${level}${palletPosition ? ` • ${palletPosition}` : ''})`}
                  </span>
                </div>
                <div className="text-right">
                  <span className="text-[10px] text-slate-500 dark:text-slate-400 block">สต็อกในช่อง:</span>
                  <span className="font-mono font-black text-emerald-700 dark:text-emerald-400 text-sm">
                    {currentSlotItem ? `${currentSlotItem.quantity.toLocaleString()} ชิ้น` : 'ว่าง (0)'}
                  </span>
                </div>
              </div>

              {outboundQuarantineCheck.blocked && (
                <div className="bg-rose-50 dark:bg-rose-950/90 border-2 border-rose-500 p-2.5 rounded-xl text-xs text-rose-800 dark:text-rose-200 space-y-1">
                  <div className="flex items-center gap-1.5 font-black text-rose-700 dark:text-rose-300">
                    <AlertCircle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
                    <span>{isEn ? 'Quarantine HOLD — OUT Disabled' : 'สินค้าติดสถานะกักกัน / หมดอายุ (HOLD) ห้ามเบิกออก'}</span>
                  </div>
                  <p className="text-[11px] text-rose-700 dark:text-rose-100">{outboundQuarantineCheck.reason}</p>
                </div>
              )}
            </div>
          )}

          {type === 'TRANSFER' && (
            <div className={`bg-slate-50 dark:bg-slate-950/70 p-3 rounded-xl border space-y-2.5 text-xs ${
              hasAttemptedSubmit && !transferValidationState.isDestinationComplete
                ? 'border-rose-400 dark:border-rose-500/70'
                : 'border-purple-200 dark:border-purple-500/40'
            }`}>
              <div className="flex items-center justify-between pb-1 border-b border-purple-200 dark:border-purple-900/40">
                <div>
                  <span className="text-[10px] text-slate-500 dark:text-slate-400 block">พิกัดต้นทาง (Origin):</span>
                  <span className="font-mono font-bold text-amber-700 dark:text-amber-300">
                    {effectiveCurrentLocator}
                  </span>
                  <span className="text-[10px] text-slate-500 dark:text-slate-400 ml-1">
                    ({currentSlotItem?.quantity || 0} ชิ้น)
                  </span>
                </div>
                <div className="flex items-center gap-1 text-purple-700 dark:text-purple-300 font-bold">
                  <span>➔ ย้ายไป</span>
                </div>
                <div className="text-right">
                  <span className="text-[10px] text-purple-700 dark:text-purple-300 block font-bold">พิกัดปลายทางใหม่ (Destination):</span>
                  {effectiveTargetLocator ? (
                    <span className="font-mono font-black text-emerald-700 dark:text-emerald-300 text-sm">
                      {effectiveTargetLocator}
                    </span>
                  ) : (
                    <span className="font-mono font-bold text-amber-600 dark:text-amber-400 text-xs">
                      -- รอเลือกพิกัดปลายทาง --
                    </span>
                  )}
                </div>
              </div>

              {/* Quick Zone Selector Dropdown (All Zones 100% — starts empty & required) */}
              <div>
                <label className="block text-[10px] font-bold text-slate-700 dark:text-slate-300 mb-1 flex items-center gap-1">
                  <span>1. เลือกโซนปลายทาง (Destination Zone):</span>
                  <span className="text-rose-500 font-black">*</span>
                </label>
                <select
                  value={targetZone}
                  onChange={(e) => {
                    const rawZ = e.target.value;
                    setValidationError(null);
                    if (!rawZ) {
                      setTargetZone('');
                      setTargetBayNumber(0);
                      setTargetLevel(0);
                      setTargetA5Group(0);
                      setTargetA5Row(0);
                      setTargetA5Col(0);
                      setTargetPalletPosition('');
                      return;
                    }
                    const z = rawZ as StorageZone;
                    setTargetZone(z);
                    setTargetBayNumber(0);
                    setTargetA5Group(0);
                    setTargetA5Row(0);
                    setTargetA5Col(0);
                    setTargetPalletPosition('');
                    if (z.startsWith('R') || z.startsWith('FR')) {
                      setTargetLevel(1);
                    } else {
                      setTargetLevel(0);
                    }
                  }}
                  className={`w-full h-8 bg-white dark:bg-slate-900 border rounded-lg px-2.5 text-xs font-bold focus:outline-none focus:ring-1 font-mono ${
                    hasAttemptedSubmit && transferValidationState.missingTargetZone
                      ? 'border-rose-500 bg-rose-50 dark:bg-rose-950/30 text-rose-700 dark:text-rose-200 ring-1 ring-rose-500'
                      : 'border-purple-300 dark:border-purple-500/50 text-purple-800 dark:text-purple-200 focus:ring-purple-400'
                  }`}
                >
                  <option value="">-- เลือกโซนปลายทาง --</option>
                  <optgroup label="A4 แร็คมาตรฐาน (B-F)">
                    {['B', 'C', 'D', 'E', 'F'].map(z => <option key={z} value={z}>แร็ค Zone {z}</option>)}
                  </optgroup>
                  <optgroup label="A4 แร็คสูง (G-K)">
                    {['G', 'H', 'I', 'J', 'K'].map(z => <option key={z} value={z}>แร็คสูง Zone {z}</option>)}
                  </optgroup>
                  <optgroup label="CY3 เต็นท์ (CY3-A to CY3-D)">
                    {['CY3-A', 'CY3-B', 'CY3-C', 'CY3-D'].map(z => <option key={z} value={z}>เต็นท์ {z}</option>)}
                  </optgroup>
                  <optgroup label="A4 ลานวางพื้น (X1-X8)">
                    {['X1','X2','X3','X4','X5','X6','X7','X8'].map(z => <option key={z} value={z}>ลานกองพื้น {z}</option>)}
                  </optgroup>
                  <optgroup label="A2 รางเลื่อน (R1-R13)">
                    {Array.from({ length: 13 }, (_, idx) => `R${idx + 1}`).map(z => <option key={z} value={z}>รางเลื่อน {z}</option>)}
                  </optgroup>
                  <optgroup label="A5 เต็นท์วางพื้น (T1-T4)">
                    {['T1', 'T2', 'T3', 'T4'].map(z => <option key={z} value={z}>เต็นท์ {z}</option>)}
                  </optgroup>
                </select>
                {hasAttemptedSubmit && transferValidationState.missingTargetZone && (
                  <p className="text-[10px] font-bold text-rose-600 dark:text-rose-400 mt-1 flex items-center gap-1">
                    <AlertCircle className="w-3 h-3 shrink-0" />
                    <span>กรุณาเลือกโซนปลายทาง</span>
                  </p>
                )}
              </div>

              {/* Destination Coordinates: Visible once zone is picked; all fields start empty & required */}
              {targetZone && (
                isA5TentZone(targetZone) ? (
                  <div className="space-y-2 pt-1">
                    <div className="flex items-center justify-between text-[10px]">
                      <span className="font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1">
                        <span>2. เลือกตำแหน่งในเต็นท์ (Group / Row / Col):</span>
                        <span className="text-rose-500 font-black">*</span>
                      </span>
                      <span className="font-mono text-emerald-700 dark:text-emerald-300 font-bold">พื้นที่ชั้นเดียว (DA5T)</span>
                    </div>
                    <div className="grid grid-cols-3 gap-2">
                      <div>
                        <label className="block text-[10px] text-slate-600 dark:text-slate-400 mb-0.5 font-bold">กลุ่ม (Group): *</label>
                        <select
                          value={targetA5Group}
                          onChange={(e) => {
                            setTargetA5Group(Number(e.target.value));
                            setValidationError(null);
                          }}
                          className={`w-full h-7 bg-white dark:bg-slate-900 border text-slate-900 dark:text-white rounded-lg px-2 text-xs font-mono font-bold focus:outline-none ${
                            hasAttemptedSubmit && transferValidationState.missingA5Group
                              ? 'border-rose-500 bg-rose-50 dark:bg-rose-950/30 ring-1 ring-rose-500'
                              : 'border-slate-300 dark:border-slate-700'
                          }`}
                        >
                          <option value={0}>-- กลุ่ม --</option>
                          {[1, 2, 3, 4, 5, 6, 7].map((g) => (
                            <option key={g} value={g}>กลุ่ม 0{g}</option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-[10px] text-slate-600 dark:text-slate-400 mb-0.5 font-bold">แถว (Row): *</label>
                        <select
                          value={targetA5Row}
                          onChange={(e) => {
                            const r = Number(e.target.value);
                            setTargetA5Row(r);
                            setTargetLevel(r as ShelfLevel);
                            setValidationError(null);
                          }}
                          className={`w-full h-7 bg-white dark:bg-slate-900 border text-slate-900 dark:text-white rounded-lg px-2 text-xs font-mono font-bold focus:outline-none ${
                            hasAttemptedSubmit && transferValidationState.missingA5Row
                              ? 'border-rose-500 bg-rose-50 dark:bg-rose-950/30 ring-1 ring-rose-500'
                              : 'border-slate-300 dark:border-slate-700'
                          }`}
                        >
                          <option value={0}>-- แถว --</option>
                          {[1, 2, 3, 4].map((r) => (
                            <option key={r} value={r}>แถว R{r}</option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-[10px] text-slate-600 dark:text-slate-400 mb-0.5 font-bold">ช่อง (Col): *</label>
                        <select
                          value={targetA5Col}
                          onChange={(e) => {
                            const c = Number(e.target.value);
                            setTargetA5Col(c);
                            setTargetBayNumber(c);
                            setValidationError(null);
                          }}
                          className={`w-full h-7 bg-white dark:bg-slate-900 border text-slate-900 dark:text-white rounded-lg px-2 text-xs font-mono font-bold focus:outline-none ${
                            hasAttemptedSubmit && transferValidationState.missingA5Col
                              ? 'border-rose-500 bg-rose-50 dark:bg-rose-950/30 ring-1 ring-rose-500'
                              : 'border-slate-300 dark:border-slate-700'
                          }`}
                        >
                          <option value={0}>-- ช่อง --</option>
                          {[1, 2, 3, 4, 5, 6, 7].map((c) => (
                            <option key={c} value={c}>ช่อง C0{c}</option>
                          ))}
                        </select>
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="grid grid-cols-2 gap-2 pt-1">
                    {/* Bay / Floor Row Selection */}
                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className="text-[10px] font-bold text-slate-700 dark:text-slate-300 flex items-center gap-0.5">
                          <span>{String(targetZone).startsWith('X') ? '2. เลือกแถวย่อย (Row):' : '2. เลือก Bay / ช่วงเสา:'}</span>
                          <span className="text-rose-500 font-black">*</span>
                        </label>
                        <span className="text-[10px] font-mono text-purple-700 dark:text-purple-300 font-bold">
                          {targetBayNumber > 0
                            ? (String(targetZone).startsWith('X') ? `R${targetBayNumber}` : `Bay ${targetBayNumber}`)
                            : '-'}
                        </span>
                      </div>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            setTargetBayNumber(prev => (prev <= 1 ? 1 : prev - 1));
                            setValidationError(null);
                          }}
                          className="w-7 h-7 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-800 dark:text-white font-bold rounded-lg flex items-center justify-center shrink-0"
                        >
                          -
                        </button>
                        <select
                          value={targetBayNumber}
                          onChange={(e) => {
                            setTargetBayNumber(Number(e.target.value));
                            setValidationError(null);
                          }}
                          className={`flex-1 h-7 bg-white dark:bg-slate-900 border text-slate-900 dark:text-white rounded-lg px-2 text-xs font-mono font-bold focus:outline-none ${
                            hasAttemptedSubmit && transferValidationState.missingBay
                              ? 'border-rose-500 bg-rose-50 dark:bg-rose-950/30 ring-1 ring-rose-500'
                              : 'border-slate-300 dark:border-slate-700'
                          }`}
                        >
                          <option value={0}>
                            {String(targetZone).startsWith('X') ? '-- เลือกแถว --' : '-- เลือก Bay --'}
                          </option>
                          {Array.from({ length: getMaxBaysForZone(targetZone as string) }, (_, i) => i + 1).map((b) => (
                            <option key={b} value={b}>
                              {String(targetZone).startsWith('X') ? `แถว R${b}` : `Bay ${b}`}
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          onClick={() => {
                            const maxB = getMaxBaysForZone(targetZone as string);
                            setTargetBayNumber(prev => Math.min(maxB, (prev || 0) + 1));
                            setValidationError(null);
                          }}
                          className="w-7 h-7 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-800 dark:text-white font-bold rounded-lg flex items-center justify-center shrink-0"
                        >
                          +
                        </button>
                      </div>
                    </div>

                    {/* Level / Column Selection (Racks/CY3: L1-L4; Floor X1-X8: Col 01-07/12; Rail: Single-Tier L1) */}
                    <div>
                      {['B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K'].includes(String(targetZone)) || String(targetZone).startsWith('CY3') ? (
                        <>
                          <div className="flex items-center justify-between mb-1">
                            <label className="text-[10px] font-bold text-slate-700 dark:text-slate-300 flex items-center gap-0.5">
                              <span>3. เลือกระดับชั้น:</span>
                              <span className="text-rose-500 font-black">*</span>
                            </label>
                            <span className="text-[10px] font-mono text-purple-700 dark:text-purple-300 font-bold">
                              {targetLevel > 0 ? `L${targetLevel}` : '-'}
                            </span>
                          </div>
                          <div className={`grid grid-cols-4 gap-1 rounded-lg ${
                            hasAttemptedSubmit && transferValidationState.missingLevel
                              ? 'p-0.5 ring-1 ring-rose-500 bg-rose-50/70 dark:bg-rose-950/30'
                              : ''
                          }`}>
                            {([1, 2, 3, 4] as ShelfLevel[]).map((lvl) => {
                              const isSel = targetLevel === lvl;
                              return (
                                <button
                                  key={lvl}
                                  type="button"
                                  onClick={() => {
                                    setTargetLevel(lvl);
                                    setValidationError(null);
                                  }}
                                  className={`h-7 rounded-lg text-xs font-mono font-black border transition-all ${
                                    isSel
                                      ? 'bg-purple-600 text-white border-purple-500 dark:border-purple-400 shadow-sm'
                                      : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800'
                                  }`}
                                >
                                  L{lvl}
                                </button>
                              );
                            })}
                          </div>
                        </>
                      ) : String(targetZone).startsWith('X') ? (
                        <>
                          <div className="flex items-center justify-between mb-1">
                            <label className="text-[10px] font-bold text-slate-700 dark:text-slate-300 flex items-center gap-0.5">
                              <span>3. เลือกคอลัมน์ (Col):</span>
                              <span className="text-rose-500 font-black">*</span>
                            </label>
                            <span className="text-[10px] font-mono text-purple-700 dark:text-purple-300 font-bold">
                              {targetLevel > 0 ? `C${String(targetLevel).padStart(2, '0')}` : '-'}
                            </span>
                          </div>
                          <select
                            value={targetLevel}
                            onChange={(e) => {
                              setTargetLevel(Number(e.target.value) as ShelfLevel);
                              setValidationError(null);
                            }}
                            className={`w-full h-7 bg-white dark:bg-slate-900 border text-purple-700 dark:text-purple-200 rounded-lg px-2 text-xs font-mono font-bold focus:outline-none ${
                              hasAttemptedSubmit && transferValidationState.missingLevel
                                ? 'border-rose-500 bg-rose-50 dark:bg-rose-950/30 ring-1 ring-rose-500'
                                : 'border-slate-300 dark:border-slate-700'
                            }`}
                          >
                            <option value={0}>-- เลือกคอลัมน์ --</option>
                            {Array.from({ length: getMaxColsForFloorGroup(targetZone as string) }, (_, i) => i + 1).map((c) => (
                              <option key={c} value={c}>Col {String(c).padStart(2, '0')}</option>
                            ))}
                          </select>
                        </>
                      ) : (
                        <>
                          <div className="flex items-center justify-between mb-1">
                            <label className="text-[10px] font-bold text-slate-700 dark:text-slate-300">3. ระดับชั้น:</label>
                            <span className="text-[10px] font-mono text-emerald-700 dark:text-emerald-300 font-bold">ชั้นเดียว (L1)</span>
                          </div>
                          <div className="h-7 bg-slate-100 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-800 rounded-lg flex items-center justify-center text-[11px] text-slate-600 dark:text-slate-400 font-mono">
                            <span>พื้นที่ชั้นเดียว (L1)</span>
                          </div>
                        </>
                      )}
                    </div>
                  </div>
                )
              )}

              {isMultiPalletTarget && (
                <div className="flex items-center justify-between gap-2 pt-1 border-t border-purple-200 dark:border-purple-900/30">
                  <span className="text-[10px] font-bold text-slate-700 dark:text-slate-300 flex items-center gap-0.5">
                    <span>4. ตำแหน่งพาเลทปลายทาง (Target Pallet Pos):</span>
                    <span className="text-rose-500 font-black">*</span>
                  </span>
                  <div className={`grid grid-cols-2 gap-1 w-32 rounded-lg ${
                    hasAttemptedSubmit && transferValidationState.missingPalletPos
                      ? 'p-0.5 ring-1 ring-rose-500 bg-rose-50/70 dark:bg-rose-950/30'
                      : ''
                  }`}>
                    {(['P1', 'P2'] as const).map((pos) => (
                      <button
                        key={pos}
                        type="button"
                        onClick={() => {
                          setTargetPalletPosition(pos);
                          setValidationError(null);
                        }}
                        className={`py-1 rounded-lg text-xs font-mono font-black border transition-all ${
                          targetPalletPosition === pos
                            ? 'bg-purple-600 text-white border-purple-500 dark:border-purple-400 shadow-sm'
                            : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800'
                        }`}
                      >
                        {pos}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* FIELD 3: QUANTITY (STEPPER + COMPACT PRESETS + ALL BUTTON) */}
          <div className={`bg-slate-50 dark:bg-slate-950/70 p-2.5 rounded-xl border space-y-2 ${
            ((type === 'IN' && hasAttemptedSubmit && inValidationState.missingQty) ||
             (type === 'OUT' && hasAttemptedSubmit && outValidationState.missingQty) ||
             (type === 'TRANSFER' && hasAttemptedSubmit && transferValidationState.missingQty))
              ? 'border-rose-400 dark:border-rose-500/70'
              : 'border-slate-200 dark:border-slate-800'
          }`}>
            <div className="flex items-center justify-between text-[11px]">
              <label className="font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1">
                <CheckCircle2 className={`w-3.5 h-3.5 ${type === 'IN' ? 'text-emerald-600 dark:text-emerald-400' : type === 'OUT' ? 'text-blue-600 dark:text-blue-400' : 'text-purple-600 dark:text-purple-400'}`} />
                <span>{type === 'OUT' ? 'จำนวนที่เบิก (Quantity):' : type === 'TRANSFER' ? 'จำนวนชิ้นงานที่จะย้าย (Quantity):' : 'จำนวนชิ้นงาน (Quantity):'}</span>
                <span className="text-rose-500 font-black">*</span>
              </label>

              {(type === 'OUT' || type === 'TRANSFER') && currentSlotItem && (
                <button
                  type="button"
                  onClick={() => {
                    setActualQty(currentSlotItem.quantity);
                    setValidationError(null);
                  }}
                  className="text-[10.5px] font-bold text-amber-700 dark:text-amber-300 hover:text-white bg-amber-100 dark:bg-amber-500/20 hover:bg-amber-600 px-2 py-0.5 rounded border border-amber-300 dark:border-amber-500/40 transition-colors flex items-center gap-1"
                >
                  <Zap className="w-3 h-3 text-amber-600 dark:text-amber-400" />
                  <span>{type === 'OUT' ? 'เบิกทั้งหมด' : 'ย้ายทั้งหมด'} ({currentSlotItem.quantity.toLocaleString()} ชิ้น)</span>
                </button>
              )}
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  setActualQty(prev => Math.max(0, prev - 10));
                  setValidationError(null);
                }}
                className="w-8 h-8 rounded-lg bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 font-black text-base border border-slate-300 dark:border-slate-700 flex items-center justify-center shrink-0 active:scale-95"
              >
                -
              </button>

              <div className="relative flex-1">
                <input
                  type="number"
                  min="1"
                  value={actualQty > 0 ? actualQty : ''}
                  onChange={(e) => {
                    const val = e.target.value === '' ? 0 : Math.max(0, Number(e.target.value));
                    setActualQty(val);
                    setValidationError(null);
                  }}
                  placeholder={type === 'OUT' ? 'กรอกจำนวนที่เบิก...' : type === 'TRANSFER' ? 'กรอกจำนวนชิ้นงานที่จะย้าย...' : 'กรอกจำนวนชิ้นงาน...'}
                  className={`w-full h-8 bg-white dark:bg-slate-900 border rounded-lg text-center text-base font-mono tabular-nums font-black text-slate-900 dark:text-white focus:outline-none ${
                    type === 'IN' 
                      ? (hasAttemptedSubmit && inValidationState.missingQty)
                        ? 'border-rose-500 bg-rose-50 dark:bg-rose-950/30 text-rose-700 dark:text-rose-200 focus:border-rose-400 ring-1 ring-rose-500'
                        : 'border-slate-300 dark:border-slate-700 focus:border-emerald-500 dark:focus:border-emerald-400' 
                      : type === 'OUT' 
                      ? (hasAttemptedSubmit && outValidationState.missingQty)
                        ? 'border-rose-500 bg-rose-50 dark:bg-rose-950/30 text-rose-700 dark:text-rose-200 focus:border-rose-400 ring-1 ring-rose-500'
                        : 'border-slate-300 dark:border-slate-700 focus:border-blue-500 dark:focus:border-blue-400' 
                      : (hasAttemptedSubmit && transferValidationState.missingQty)
                        ? 'border-rose-500 bg-rose-50 dark:bg-rose-950/30 text-rose-700 dark:text-rose-200 focus:border-rose-400 ring-1 ring-rose-500'
                        : 'border-slate-300 dark:border-slate-700 focus:border-purple-500 dark:focus:border-purple-400'
                  }`}
                />
                <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[10px] font-bold text-slate-500 dark:text-slate-400 pointer-events-none">
                  ชิ้น
                </span>
              </div>

              <button
                type="button"
                onClick={() => {
                  setActualQty(prev => prev + 10);
                  setValidationError(null);
                }}
                className="w-8 h-8 rounded-lg bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 font-black text-base border border-slate-300 dark:border-slate-700 flex items-center justify-center shrink-0 active:scale-95"
              >
                +
              </button>

            </div>

            {((type === 'IN' && hasAttemptedSubmit && inValidationState.missingQty) ||
              (type === 'OUT' && hasAttemptedSubmit && outValidationState.missingQty) ||
              (type === 'TRANSFER' && hasAttemptedSubmit && transferValidationState.missingQty)) && (
              <p className="text-[10px] font-bold text-rose-600 dark:text-rose-400 flex items-center gap-1">
                <AlertCircle className="w-3 h-3 shrink-0" />
                <span>
                  {type === 'OUT'
                    ? 'กรุณาระบุจำนวนที่ต้องการเบิก (มากกว่า 0)'
                    : type === 'TRANSFER'
                    ? 'กรุณาระบุจำนวนชิ้นงานที่จะย้าย (มากกว่า 0)'
                    : 'กรุณาระบุจำนวนชิ้นงาน (มากกว่า 0)'}
                </span>
              </p>
            )}
          </div>

          {/* CAPACITY CONTROL & MODEL MIXING WARNING CARD */}
          {!placementValidation.allowed ? (
            <div className="bg-rose-50 dark:bg-rose-950/85 border-2 border-rose-500/80 p-3 rounded-xl text-xs space-y-1.5 animate-fadeIn">
              <div className="flex items-center gap-1.5 text-rose-700 dark:text-rose-300 font-black">
                <AlertCircle className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
                <span>
                  {type === 'TRANSFER'
                    ? 'คำเตือน: พิกัดปลายทางมีสินค้าอยู่แล้ว ห้ามย้ายทับ (WMS Rule)'
                    : 'คำเตือน: ห้ามจัดเก็บปน Model ในพาเลทเดียวกัน (WMS Rule)'}
                </span>
              </div>
              <p className="text-rose-800 dark:text-slate-200 text-[11px] leading-relaxed">
                {placementValidation.reason}
              </p>
            </div>
          ) : (
            type === 'IN' && (
              <div className={`bg-slate-50 dark:bg-slate-950/80 border p-2.5 rounded-xl space-y-2 text-xs ${
                hasAttemptedSubmit && inValidationState.missingCapacity
                  ? 'border-rose-400 dark:border-rose-500/70'
                  : 'border-slate-200 dark:border-slate-800'
              }`}>
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5">
                    <Box className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-400" />
                    <span className="font-bold text-slate-700 dark:text-slate-300">ควบคุมความจุพาเลท (Pallet Capacity Control):</span>
                  </div>
                  <span className={`px-2 py-0.5 rounded-full text-[10.5px] font-black border ${capacityEval.badgeColor}`}>
                    {capacityEval.label}
                  </span>
                </div>

                <div className="flex items-center justify-between text-[11px] font-mono">
                  <span className="text-slate-700 dark:text-slate-300">
                    {placementValidation.canMerge && placementValidation.existingItem ? (
                      <>
                        เดิม: <strong className="text-amber-600 dark:text-amber-400">{placementValidation.existingItem.quantity}</strong> + เติม: <strong className="text-emerald-600 dark:text-emerald-400">{actualQty}</strong> = รวม <strong className="text-slate-900 dark:text-white">{placementValidation.existingItem.quantity + actualQty}</strong> ชิ้น
                      </>
                    ) : (
                      <>
                        ยอดจัดเก็บพาเลทนี้: <strong className="text-slate-900 dark:text-white">{actualQty}</strong> ชิ้น
                      </>
                    )}
                  </span>
                  <span className="text-slate-500 dark:text-slate-400">
                    ความจุมาตรฐาน: <strong className="text-cyan-700 dark:text-cyan-300 font-bold">{activeStdCapacity > 0 ? activeStdCapacity : '-'}</strong> ชิ้น/พาเลท
                  </span>
                </div>

                {/* Visual Gauge Bar */}
                <div className="w-full bg-slate-200 dark:bg-slate-900 h-2 rounded-full overflow-hidden border border-slate-300 dark:border-slate-800">
                  <div
                    className={`h-full transition-all duration-300 ${
                      capacityEval.status === 'OVER'
                        ? 'bg-amber-400'
                        : capacityEval.status === 'FULL'
                        ? 'bg-emerald-400'
                        : 'bg-blue-400'
                    }`}
                    style={{ width: `${Math.min(100, capacityEval.capacityPercent)}%` }}
                  />
                </div>

                {/* Editable Standard Pallet Capacity Input Field (Auto-filled from Master Parts when present, Mandatory when absent) */}
                <div className="pt-2 border-t border-slate-200 dark:border-slate-800/80 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <label className="text-[11px] font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1">
                      <Box className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-400" />
                      <span>ความจุมาตรฐานต่อพาเลท (Pallet Std Capacity):</span>
                      {!hasMasterCapacity && <span className="text-rose-500 font-black">*</span>}
                    </label>
                    {hasMasterCapacity ? (
                      <span className="text-[10px] text-cyan-700 dark:text-cyan-300 font-mono font-bold shrink-0">
                        Master: {matchedMasterPart?.stdQtyPerPallet} ชิ้น/PL (แก้ไขได้)
                      </span>
                    ) : modelHE.trim() ? (
                      <span className="text-[10px] text-amber-700 dark:text-amber-300 font-bold shrink-0">
                        ไม่มีใน Master Parts (บังคับกรอก)
                      </span>
                    ) : null}
                  </div>
                  <div className="relative w-full">
                    <input
                      type="number"
                      min="1"
                      value={stdQtyPerPallet > 0 ? stdQtyPerPallet : ''}
                      onChange={(e) => {
                        const val = e.target.value === '' ? 0 : Math.max(0, Number(e.target.value));
                        setStdQtyPerPallet(val);
                        setValidationError(null);
                      }}
                      placeholder={!hasMasterCapacity ? 'กรอกจำนวนความจุ (ไม่มีใน Master Parts)...' : 'กรอกความจุมาตรฐานพาเลท...'}
                      className={`w-full h-8 bg-white dark:bg-slate-900 border rounded-lg text-center text-base font-mono tabular-nums font-black text-cyan-700 dark:text-cyan-300 focus:outline-none ${
                        (hasAttemptedSubmit && inValidationState.missingCapacity)
                          ? 'border-rose-500 bg-rose-50 dark:bg-rose-950/30 text-rose-700 dark:text-rose-200 focus:border-rose-400 ring-1 ring-rose-500'
                          : 'border-cyan-400 dark:border-cyan-500/50 focus:border-cyan-500 dark:focus:border-cyan-400'
                      }`}
                    />
                    <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[10px] font-bold text-slate-500 dark:text-slate-400 pointer-events-none">
                      ชิ้น/PL
                    </span>
                  </div>
                  {hasAttemptedSubmit && inValidationState.missingCapacity && (
                    <p className="text-[10px] font-bold text-rose-600 dark:text-rose-400 flex items-center gap-1">
                      <AlertCircle className="w-3 h-3 shrink-0" />
                      <span>
                        {!hasMasterCapacity
                          ? 'ไม่พบสินค้านี้ใน Master Parts กรุณากรอกจำนวนความจุต่อพาเลท'
                          : 'กรุณากรอกจำนวนความจุต่อพาเลทมากกว่า 0'}
                      </span>
                    </p>
                  )}
                </div>
              </div>
            )
          )}

          {/* FIELD 4: LINE SELECTION & TRANSACTION TIMESTAMP */}
          {type !== 'TRANSFER' ? (
            <div className={`bg-slate-50 dark:bg-slate-950/70 p-2.5 rounded-xl border space-y-2 ${
              ((type === 'IN' && hasAttemptedSubmit && (inValidationState.missingLine || inValidationState.missingProdDate)) ||
               (type === 'OUT' && hasAttemptedSubmit && outValidationState.missingLine))
                ? 'border-rose-400 dark:border-rose-500/70'
                : 'border-slate-200 dark:border-slate-800'
            }`}>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="block text-[10px] text-slate-700 dark:text-slate-300 font-bold flex items-center gap-1">
                      <span>{type === 'IN' ? 'ไลน์ที่ผลิต (Production Line):' : 'ไลน์ที่นำไปใช้ (Target Use Line):'}</span>
                      <span className="text-rose-500 font-black">*</span>
                    </label>
                    {useLine ? (
                      <span className="text-[10px] font-mono font-bold text-amber-700 dark:text-amber-300 bg-amber-100 dark:bg-amber-500/20 px-1.5 py-0.2 rounded border border-amber-300 dark:border-amber-500/40">
                        เลือก: {useLine}
                      </span>
                    ) : (
                      <span className="text-[10px] font-bold text-rose-600 dark:text-rose-400">
                        ยังไม่เลือก
                      </span>
                    )}
                  </div>

                  {/* IN Mode: Production Lines Dropdown (Starts empty, required) */}
                  {type === 'IN' && (
                    <div>
                      <select
                        value={useLine}
                        onChange={(e) => {
                          setUseLine(e.target.value);
                          setValidationError(null);
                        }}
                        className={`w-full h-8 bg-white dark:bg-slate-900 border rounded-lg px-2.5 text-xs font-bold focus:outline-none focus:ring-1 font-mono ${
                          hasAttemptedSubmit && inValidationState.missingLine
                            ? 'border-rose-500 bg-rose-50 dark:bg-rose-950/30 text-rose-700 dark:text-rose-200 focus:ring-rose-500 ring-1 ring-rose-500'
                            : 'border-emerald-400 dark:border-emerald-500/50 text-emerald-700 dark:text-emerald-300 focus:ring-emerald-400'
                        }`}
                      >
                        <option value="">-- เลือกไลน์ที่ผลิต --</option>
                        {!useLines.some(l => l.id.toUpperCase() === useLine.toUpperCase()) && useLine && (
                          <option value={useLine}>Line {useLine} ({useLine})</option>
                        )}
                        {useLines.map((line) => (
                          <option key={line.id} value={line.id}>
                            {line.name} ({line.id})
                          </option>
                        ))}
                      </select>
                      {hasAttemptedSubmit && inValidationState.missingLine && (
                        <p className="text-[10px] font-bold text-rose-600 dark:text-rose-400 mt-1 flex items-center gap-1">
                          <AlertCircle className="w-3 h-3 shrink-0" />
                          <span>กรุณาเลือกไลน์ที่ผลิต</span>
                        </p>
                      )}
                    </div>
                  )}

                  {/* OUT Mode: Target Use Lines Dropdown (Editable) */}
                  {type === 'OUT' && (
                    <div>
                      <select
                        value={useLine}
                        onChange={(e) => {
                          setUseLine(e.target.value);
                          setValidationError(null);
                        }}
                        className={`w-full h-8 bg-white dark:bg-slate-900 border rounded-lg px-2.5 text-xs font-bold focus:outline-none focus:ring-1 font-mono ${
                          hasAttemptedSubmit && outValidationState.missingLine
                            ? 'border-rose-500 bg-rose-50 dark:bg-rose-950/30 text-rose-700 dark:text-rose-200 focus:ring-rose-500 ring-1 ring-rose-500'
                            : 'border-orange-400 dark:border-orange-500/50 text-orange-700 dark:text-orange-300 focus:ring-orange-400'
                        }`}
                      >
                        <option value="">-- เลือกไลน์ที่นำไปใช้ --</option>
                        {!outLineOptions.some(l => l.id.toUpperCase() === useLine.toUpperCase()) && useLine && (
                          <option value={useLine}>Line {useLine} ({useLine})</option>
                        )}
                        {outLineOptions.map((line) => (
                          <option key={line.id} value={line.id}>
                            {line.name} ({line.id})
                          </option>
                        ))}
                      </select>
                      {hasAttemptedSubmit && outValidationState.missingLine && (
                        <p className="text-[10px] font-bold text-rose-600 dark:text-rose-400 mt-1 flex items-center gap-1">
                          <AlertCircle className="w-3 h-3 shrink-0" />
                          <span>กรุณาเลือกไลน์ที่นำไปใช้</span>
                        </p>
                      )}
                    </div>
                  )}
                </div>

                <div>
                  <div className="flex items-center justify-between text-[10px] text-slate-600 dark:text-slate-400 mb-0.5">
                    <span className="font-bold">
                      {type === 'IN'
                        ? isEditMode
                          ? 'วันที่รับเข้าจริง (Inbound Date — ล็อกห้ามแก้ไข):'
                          : 'วันที่รับเข้าจริง (Inbound Date):'
                        : 'วันที่เบิกออก (OUT Date — ล็อกอัตโนมัติ):'}
                    </span>
                    {type === 'IN' && isEditMode ? (
                      <span className="inline-flex items-center gap-0.5 text-[9.5px] font-bold text-amber-700 dark:text-amber-300">
                        <Lock className="w-2.5 h-2.5" />
                        <span>ล็อก</span>
                      </span>
                    ) : type === 'IN' ? (
                      <button
                        type="button"
                        onClick={setDateToToday}
                        className="text-[9px] text-amber-600 dark:text-amber-400 hover:underline font-bold"
                      >
                        วันนี้
                      </button>
                    ) : null}
                  </div>
                  <input
                    type="date"
                    value={manualDate}
                    readOnly={type === 'OUT' || isEditMode}
                    disabled={type === 'OUT' || isEditMode}
                    onClick={openDatePickerOnClick}
                    onChange={(e) => {
                      if (type === 'OUT' || isEditMode) return;
                      setManualDate(e.target.value);
                    }}
                    className={`w-full h-8 rounded-lg px-2 font-mono text-xs border focus:outline-none ${
                      type === 'OUT' || isEditMode
                        ? 'bg-slate-100 dark:bg-slate-900/70 border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 cursor-not-allowed opacity-85'
                        : 'bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700 focus:border-amber-500 dark:focus:border-amber-400 text-slate-900 dark:text-white cursor-pointer'
                    }`}
                  />
                  {type === 'IN' && !isEditMode && qrLabelDate && qrLabelDate !== manualDate && (
                    <span className="text-[9.5px] text-cyan-700 dark:text-cyan-400 font-mono block mt-0.5">
                      🏷️ วันที่บน QR: {qrLabelDate} (ไม่ทับวันรับเข้า)
                    </span>
                  )}
                  {type === 'OUT' && currentSlotItem?.storageInDate && (
                    <span className="text-[9.5px] text-slate-500 font-mono block mt-0.5">
                      📥 รับเข้าเดิม: {currentSlotItem.storageInDate.slice(0, 10)}
                    </span>
                  )}
                </div>
              </div>

              {type === 'IN' && (
                <div className="pt-2 border-t border-slate-200 dark:border-slate-800/80">
                  <div>
                    <label className="block text-[10px] text-slate-600 dark:text-slate-400 font-bold mb-0.5 flex items-center gap-1">
                      <span>วันที่ผลิต (Production Date):</span>
                      <span className="text-rose-500 font-black">*</span>
                      <span className="text-[9px] text-rose-500 dark:text-rose-400">(บังคับ)</span>
                    </label>
                    <input
                      type="date"
                      value={productionDate}
                      onClick={openDatePickerOnClick}
                      onChange={(e) => {
                        setProductionDate(e.target.value);
                        setValidationError(null);
                      }}
                      className={`w-full h-7 bg-white dark:bg-slate-900 border rounded px-2 font-mono text-xs text-slate-900 dark:text-white focus:outline-none cursor-pointer ${
                        hasAttemptedSubmit && inValidationState.missingProdDate
                          ? 'border-rose-500 bg-rose-50 dark:bg-rose-950/30 ring-1 ring-rose-500 focus:border-rose-400'
                          : 'border-slate-300 dark:border-slate-700 focus:border-emerald-500 dark:focus:border-emerald-400'
                      }`}
                    />
                    {hasAttemptedSubmit && inValidationState.missingProdDate && (
                      <p className="text-[10px] font-bold text-rose-600 dark:text-rose-400 mt-0.5 flex items-center gap-1">
                        <AlertCircle className="w-3 h-3 shrink-0" />
                        <span>กรุณาระบุวันที่ผลิต</span>
                      </p>
                    )}
                  </div>
                </div>
              )}
            </div>
          ) : (
            /* TRANSFER Mode: Date Only, No Lines */
            <div className="bg-slate-50 dark:bg-slate-950/70 p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 space-y-1.5">
              <div className="flex items-center justify-between text-[10px] text-slate-600 dark:text-slate-400 mb-0.5">
                <span className="font-bold">วันที่ย้ายพิกัด (Transfer Date):</span>
                <button
                  type="button"
                  onClick={setDateToToday}
                  className="text-[9px] text-amber-600 dark:text-amber-400 hover:underline font-bold"
                >
                  วันนี้
                </button>
              </div>
              <input
                type="date"
                value={manualDate}
                onClick={openDatePickerOnClick}
                onChange={(e) => setManualDate(e.target.value)}
                className="w-full h-7 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 focus:border-amber-500 dark:focus:border-amber-400 rounded px-2 font-mono text-xs text-slate-900 dark:text-white focus:outline-none cursor-pointer"
              />
              {currentSlotItem?.storageInDate && (
                <span className="text-[9.5px] text-slate-500 font-mono block mt-0.5">
                  📥 รับเข้าเดิม: {currentSlotItem.storageInDate.slice(0, 10)}
                </span>
              )}
            </div>
          )}

          {/* Remark Input across all 3 transaction modes (IN / OUT / TRANSFER) */}
          <div className="pt-1">
            <input
              type="text"
              value={remark}
              onChange={(e) => setRemark(e.target.value)}
              placeholder="หมายเหตุเพิ่มเติม (ถ้ามี เช่น Lot พิเศษ, งานด่วน)..."
              className="w-full h-7 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800 focus:border-slate-400 dark:focus:border-slate-600 rounded px-2 text-[11px] text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-slate-500 focus:outline-none"
            />
          </div>
            </>
          )}
        </form>

        {/* ========================================================================= */}
        {/* 4. FIXED FOOTER (VISIBLE FRAME, CLEAR CANCEL & CONFIRM BUTTONS)            */}
        {/* ========================================================================= */}
        <div className="p-3 bg-slate-50 dark:bg-slate-950 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="h-10 px-4 rounded-xl bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white font-bold text-xs transition-colors shrink-0"
          >
            ยกเลิก
          </button>

          {multiLocatorMode && !isEditMode ? (
            <button
              type="button"
              onClick={handleSubmit}
              disabled={isSubmitting || batchRows.length === 0 || batchBlockedByQuarantine}
              className={`flex-1 h-10 rounded-xl font-black text-xs sm:text-sm shadow-md flex items-center justify-center gap-1.5 transition-all active:scale-[0.99] ${
                isSubmitting || batchRows.length === 0 || batchBlockedByQuarantine
                  ? 'bg-slate-200 dark:bg-slate-800 cursor-not-allowed text-slate-500 border border-slate-300 dark:border-slate-700'
                  : type === 'IN'
                  ? 'bg-emerald-600 hover:bg-emerald-500 text-white ring-1 ring-emerald-400'
                  : type === 'OUT'
                  ? 'bg-blue-600 hover:bg-blue-500 text-white ring-1 ring-blue-400'
                  : 'bg-purple-600 hover:bg-purple-500 text-white ring-1 ring-purple-400'
              }`}
            >
              <Layers className="w-4 h-4" />
              <span>
                {isSubmitting
                  ? 'กำลังบันทึกกลุ่ม...'
                  : batchBlockedByQuarantine
                  ? '⛔ มีพาเลทติดสถานะกักกัน (HOLD) ในกลุ่ม ห้ามเบิกออก'
                  : batchRows.length === 0
                  ? 'กรุณาเลือกพิกัดอย่างน้อย 1 ตำแหน่ง'
                  : type === 'IN'
                  ? `ยืนยันรับเข้าแบบกลุ่ม (${batchRows.length} พาเลท • ${batchTotalQty.toLocaleString()} ชิ้น)`
                  : type === 'OUT'
                  ? `ยืนยันเบิกออกแบบกลุ่ม (${batchRows.length} พาเลท • ${batchTotalQty.toLocaleString()} ชิ้น)`
                  : `ยืนยันย้ายพิกัดแบบกลุ่ม (${batchRows.length} พาเลท • ${batchTotalQty.toLocaleString()} ชิ้น)`}
              </span>
            </button>
          ) : (
            <button
              type="button"
              onClick={handleSubmit}
              disabled={isSubmitting || !placementValidation.allowed || ((type === 'OUT' || type === 'TRANSFER') && !currentSlotItem) || (type === 'OUT' && outboundQuarantineCheck.blocked)}
              className={`flex-1 h-10 rounded-xl font-black text-xs sm:text-sm shadow-md flex items-center justify-center gap-1.5 transition-all active:scale-[0.99] ${
                isSubmitting || !placementValidation.allowed || ((type === 'OUT' || type === 'TRANSFER') && !currentSlotItem) || (type === 'OUT' && outboundQuarantineCheck.blocked)
                  ? 'bg-slate-200 dark:bg-slate-800 cursor-not-allowed text-slate-500 dark:text-slate-500 border border-slate-300 dark:border-slate-700'
                  : isEditMode
                  ? 'bg-amber-500 hover:bg-amber-600 text-white ring-1 ring-amber-400'
                  : type === 'IN'
                  ? 'bg-emerald-600 hover:bg-emerald-500 text-white ring-1 ring-emerald-400'
                  : type === 'OUT'
                  ? 'bg-blue-600 hover:bg-blue-500 text-white ring-1 ring-blue-400'
                  : 'bg-purple-600 hover:bg-purple-500 text-white ring-1 ring-purple-400'
              }`}
            >
              {isEditMode ? <Pencil className="w-3.5 h-3.5" /> : <Zap className="w-3.5 h-3.5" />}
              <span>
                {isSubmitting
                  ? 'กำลังบันทึก...'
                  : (type === 'OUT' && outboundQuarantineCheck.blocked)
                  ? '⛔ ติดสถานะกักกัน / หมดอายุ (HOLD) ห้ามเบิกออก'
                  : !placementValidation.allowed
                  ? (type === 'TRANSFER' ? '⛔ พิกัดปลายทางไม่ว่าง (ห้ามย้ายทับ)' : '⛔ ไม่สามารถบันทึกได้ (ห้ามจัดเก็บปน/พิกัดไม่ชัดเจน)')
                  : (type === 'OUT' || type === 'TRANSFER') && !currentSlotItem
                  ? '⛔ ไม่พบสต็อกพาเลทต้นทาง'
                  : type === 'IN' && hasAttemptedSubmit && !inValidationState.isValid
                  ? `⚠️ กรุณากรอกข้อมูลบังคับที่ยังว่าง (${inValidationState.missingLabels.length} ช่อง)`
                  : type === 'OUT' && hasAttemptedSubmit && !outValidationState.isValid
                  ? `⚠️ กรุณากรอกข้อมูลบังคับที่ยังว่าง (${outValidationState.missingLabels.length} ช่อง)`
                  : type === 'TRANSFER' && hasAttemptedSubmit && !transferValidationState.isValid
                  ? `⚠️ กรุณากรอกข้อมูลย้ายพิกัดให้ครบ (${transferValidationState.missingLabels.length} รายการ)`
                  : isEditMode
                  ? actualQty > 0
                    ? `บันทึกการแก้ไข (${actualQty.toLocaleString()} ชิ้น)`
                    : 'บันทึกการแก้ไข'
                  : type === 'IN'
                  ? actualQty > 0
                    ? `ยืนยันรับเข้า (${actualQty.toLocaleString()} ชิ้น)`
                    : 'ยืนยันรับเข้า (Stock IN)'
                  : type === 'OUT'
                  ? actualQty > 0
                    ? `ยืนยันเบิกออก (${actualQty.toLocaleString()} ชิ้น)`
                    : 'ยืนยันเบิกออก (Stock OUT)'
                  : actualQty > 0 && effectiveTargetLocator
                  ? `ยืนยันย้าย (${actualQty.toLocaleString()} ชิ้น) ➔ ${effectiveTargetLocator}`
                  : 'ยืนยันย้ายพิกัด (Transfer)'}
              </span>
            </button>
          )}
        </div>

      </div>
    </div>
  );
};
