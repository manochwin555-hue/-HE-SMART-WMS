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
  Flame
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { QRScanner } from './QRScanner';
import { getModelStdCapacity, evaluatePalletCapacity, validateSlotPlacement } from '../utils/inventoryConsistency';
import { checkOutboundQuarantineBlock } from '../utils/movementTransaction';
import { resolveCanonicalCoordinate } from '../utils/locatorUtils';
import { getBangkokDateString } from '../utils/vinylWrappingRule';
import { useTranslation } from '../i18n/i18nContext';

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
    quantityCheck: number;
    actualQty: number;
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
  }) => { ok: boolean; error?: string } | void;
  initialZone?: StorageZone;
  initialBayNumber?: number;
  initialLevel?: ShelfLevel;
  initialMode?: MovementType;
  initialLocatorCode?: string;
  initialPalletPosition?: string;
  initialItem?: InventoryItem | null;
  existingItems: InventoryItem[];
  useLines?: UseLineMaster[];
  targetUseLines?: TargetUseLineMaster[];
  masterData?: MasterDataItem[];
}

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

// Helper to format proper locator code across campus zones
export const formatLocatorCode = (z: StorageZone | string, bay: number, lvl: ShelfLevel | number, palletPos?: string): string => {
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
  initialZone = 'E',
  initialBayNumber = 6,
  initialLevel = 1,
  initialMode = 'IN',
  initialLocatorCode,
  initialPalletPosition,
  initialItem,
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
  const [palletPosition, setPalletPosition] = useState<string | undefined>(initialPalletPosition);
  const [activeCustomLocator, setActiveCustomLocator] = useState<string | undefined>(initialLocatorCode);
  const [targetItemObj, setTargetItemObj] = useState<InventoryItem | null>(initialItem || null);

  // Target Locator (For Transfer / Relocate mode)
  const [targetZone, setTargetZone] = useState<StorageZone>('F');
  const [targetBayNumber, setTargetBayNumber] = useState<number>(1);
  const [targetLevel, setTargetLevel] = useState<ShelfLevel>(1);
  const [targetPalletPosition, setTargetPalletPosition] = useState<'P1' | 'P2'>('P1');

  const [useLine, setUseLine] = useState<string>('HE2');
  
  // Date & Time (AUD-03: Separate Inbound Date, Production Date, Wrapping Date, and QR Date)
  const [manualDate, setManualDate] = useState<string>(() => getBangkokDateString(new Date()));
  const [qrLabelDate, setQrLabelDate] = useState<string>(() => getBangkokDateString(new Date()));
  const [productionDate, setProductionDate] = useState<string>('');
  const [wrappingDate, setWrappingDate] = useState<string>('');
  const [manualTime, setManualTime] = useState<string>(() => {
    const d = new Date();
    return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  });

  // Quantity States (Default to 0 / BLANK for Stock IN)
  const [actualQty, setActualQty] = useState<number>(0);
  const [labelQty, setLabelQty] = useState<number>(0);
  const [stdQtyPerPallet, setStdQtyPerPallet] = useState<number>(0);

  // Feedback & Validation
  const [validationError, setValidationError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [copiedQR, setCopiedQR] = useState<boolean>(false);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const submittingRef = useRef<boolean>(false);

  // Optional Remarks (Pallet details completely removed per user request)
  const [showAdvancedSettings, setShowAdvancedSettings] = useState<boolean>(false);
  const [remark, setRemark] = useState<string>('');
  const [batchMode, setBatchMode] = useState<boolean>(false);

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

  // Current matched part info
  const matchedPart = useMemo(() => {
    const target = modelHE.trim().toUpperCase();
    return availableModels.find(m => m.modelHE.toUpperCase() === target);
  }, [availableModels, modelHE]);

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
      : formatLocatorCode(zone, bayNumber, level, palletPosition).toUpperCase();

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
  }, [existingItems, targetItemObj, activeCustomLocator, zone, bayNumber, level, palletPosition]);

  const isMultiPalletTarget = useMemo(() => {
    const z = String(targetZone);
    return ['B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K'].includes(z) || z.startsWith('CY3');
  }, [targetZone]);

  // Target locator for transfer
  const effectiveTargetLocator = useMemo(() => {
    return formatLocatorCode(targetZone, targetBayNumber, targetLevel, isMultiPalletTarget ? targetPalletPosition : undefined);
  }, [targetZone, targetBayNumber, targetLevel, isMultiPalletTarget, targetPalletPosition]);

  // Target item in the target slot (for transfer)
  const targetSlotItem = useMemo(() => {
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

  // Standard capacity for current model
  const currentModelStdCapacity = useMemo(() => {
    return getModelStdCapacity(modelHE, masterData);
  }, [modelHE, masterData]);

  // Current slot locator
  const effectiveCurrentLocator = useMemo(() => {
    return activeCustomLocator || formatLocatorCode(zone, bayNumber, level, palletPosition);
  }, [activeCustomLocator, zone, bayNumber, level, palletPosition]);

  // Real-time slot placement & model mixing validation
  const placementValidation = useMemo(() => {
    if (type === 'IN') {
      return validateSlotPlacement(effectiveCurrentLocator, palletPosition, modelHE, existingItems, actualQty, masterData, language as 'th' | 'en', String(zone));
    }
    if (type === 'TRANSFER') {
      return validateSlotPlacement(
        effectiveTargetLocator,
        isMultiPalletTarget ? targetPalletPosition : undefined,
        modelHE,
        existingItems,
        actualQty,
        masterData,
        language as 'th' | 'en',
        String(targetZone)
      );
    }
    return { allowed: true, canMerge: false };
  }, [type, effectiveCurrentLocator, palletPosition, effectiveTargetLocator, isMultiPalletTarget, targetPalletPosition, modelHE, existingItems, actualQty, masterData, language, zone, targetZone]);

  // AUD-01 Quarantine OUT Guard check for current slot item
  const outboundQuarantineCheck = useMemo(() => {
    if (type !== 'OUT' || !currentSlotItem) return { blocked: false };
    return checkOutboundQuarantineBlock(currentSlotItem, language as 'th' | 'en');
  }, [type, currentSlotItem, language]);

  // Active standard capacity for current model
  const activeStdCapacity = stdQtyPerPallet > 0 ? stdQtyPerPallet : currentModelStdCapacity;

  // Evaluate Pallet Capacity
  const capacityEval = useMemo(() => {
    if (type === 'IN') {
      const existingInSlot = placementValidation.existingItem?.quantity || 0;
      const totalQty = existingInSlot + (actualQty || 0);
      return evaluatePalletCapacity(totalQty, activeStdCapacity);
    }
    return evaluatePalletCapacity(actualQty || 0, activeStdCapacity);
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

  // Auto-sync scanInput when in MANUAL mode
  useEffect(() => {
    if (inputMode === 'MANUAL') {
      setScanInput(composedQRString);
    }
  }, [inputMode, composedQRString]);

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
      const resolvedPos = initialItem?.palletPosition || initialPalletPosition || (initialLocatorCode?.toUpperCase().includes('-P2') ? 'P2' : initialLocatorCode?.toUpperCase().includes('-P1') ? 'P1' : canonical?.palletPosition);

      setZone(effZone);
      setBayNumber(effBay);
      setLevel(effLevel);
      setType(initialMode);
      setPalletPosition(resolvedPos);
      setActiveCustomLocator(initialLocatorCode);
      setTargetItemObj(initialItem || null);
      setSuccessMessage(null);
      setValidationError(null);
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

      if (found) {
        // Slot has item: Pre-fill with the exact item in the slot
        setTargetItemObj(found);
        setModelHE(found.modelHE);
        setModelSearchQuery(found.modelHE);
        setUseLine(found.useLine);
        setLabelQty(found.quantity);
        const itemStd = found.stdQtyPerPallet || getModelStdCapacity(found.modelHE, masterData);
        setStdQtyPerPallet(itemStd);
        setActualQty(initialMode === 'OUT' || initialMode === 'TRANSFER' ? found.quantity : itemStd);
        setScanInput(found.qrCode || `${found.modelHE}_2026-07-01_${found.useLine}_${found.quantity}`);
        if (found.locatorCode) {
          setActiveCustomLocator(found.locatorCode);
        }
        if (found.palletPosition) {
          setPalletPosition(found.palletPosition);
        }
      } else {
        // Slot is empty: Start with BLANK / 0 values for Stock IN per requirement
        setTargetItemObj(null);
        setModelHE('');
        setModelSearchQuery('');
        setStdQtyPerPallet(0);
        setLabelQty(0);
        setActualQty(0);
        setUseLine(useLines[0]?.id || 'HE2');
        setScanInput('');
      }

      // Reset dates on open (Asia/Bangkok today for inboundDate; blank optional prod/wrap dates)
      const todayBkk = getBangkokDateString(new Date());
      setManualDate(todayBkk);
      setQrLabelDate(todayBkk);
      setProductionDate('');
      setWrappingDate('');

      // Set target zone for transfer (default to next zone)
      setTargetZone(effZone === 'E' ? 'F' : 'E');
      setTargetBayNumber(1);
      setTargetLevel(1);
      setTargetPalletPosition('P1');
    }
  }, [isOpen, initialZone, initialBayNumber, initialLevel, initialMode, initialLocatorCode, initialPalletPosition, initialItem, existingItems]);

  // Max Bays / Rows Calculation
  const getMaxBaysForZone = (z: string): number => {
    if (['B', 'C', 'D', 'E', 'F'].includes(z)) return 12;
    if (['G', 'H', 'I', 'J', 'K'].includes(z)) return 5;
    if (z === 'CY3-B' || z === 'CY3-C' || z.startsWith('DY3T-1.02') || z.startsWith('DY3T-1.03')) return 23;
    if (z.startsWith('CY3') || z.startsWith('DY3T')) return 25;
    if (z.startsWith('X')) return z === 'X8' ? 4 : 6;
    if (z.startsWith('R') || z.startsWith('FR')) return 8;
    if (z.startsWith('T') || z.startsWith('DA5T')) return 20;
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

  // Select Model from Dropdown or Chip
  const handleSelectModel = (selectedModel: string, defaultStdQty?: number) => {
    setModelHE(selectedModel);
    setModelSearchQuery(selectedModel);
    setIsModelDropdownOpen(false);

    const match = masterData.find(m => m.modelHE.toUpperCase() === selectedModel.toUpperCase());
    const std = match?.stdQtyPerPallet || defaultStdQty || 80;
    const line = match?.useLine || 'HE2';
    
    setStdQtyPerPallet(std);
    setLabelQty(std);
    // Keep actualQty = 0 (blank input) so user manually enters received quantity
    setActualQty(0);
    setUseLine(line);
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

    handleSelectModel(clean, newLearned.stdQty);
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

  // Parse Scanned or Typed String
  const handleRawScanInput = (raw: string) => {
    setScanInput(raw);
    if (!raw.trim()) return;

    const clean = raw.trim().toUpperCase();

    // Check if user scanned a Locator Tag
    const rackMatch = clean.match(/(?:DA4D-[23](?:\.01)?[-_]|LOC[-_]|ZONE[-_]|RACK[-_])?([B-K])[-_\s]*(?:BAY[-_\s]*)?0?([1-9]|1[0-2])(?:[-_\s]*(?:LEVEL|LVL|L)?[-_\s]*([1-4]))?/i);
    const cy3Match = clean.match(/(?:DY3T[-_]1\.0([1-4])|CY3[-_]([A-D]))[-_\s]*(?:([A-D])?0?([1-9]|1[0-9]|2[0-5]))(?:[-_\s]*(?:LEVEL|LVL|L)?[-_\s]*([1-4]))?/i);
    const floorMatch = clean.match(/(?:DA4D-1(?:\.01)?[-_])?(?:(X[1-8]))[-_\s]*0?([1-9]|1[0-2])?/i);
    const railMatch = clean.match(/(?:DA2D-1(?:\.01)?[-_])?(?:FR|R)(1[0-3]|[1-9])[-_\s]*0?([1-8])?/i);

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
      const rowLetter = (rowNum === '1' ? 'A' : rowNum === '2' ? 'B' : rowNum === '3' ? 'C' : 'D') as StorageZone;
      const cy3Zone = `CY3-${rowLetter}` as StorageZone;
      const bNum = cy3Match[3] ? parseInt(cy3Match[3], 10) : 1;
      const lNum = cy3Match[4] ? (parseInt(cy3Match[4], 10) as ShelfLevel) : 1;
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

    // Parse as KANBAN QR string: [Model]_[Date]_[Time]_[Line]_[Qty]
    const parts = raw.split('_');
    if (parts.length >= 1 && parts[0].length >= 3) {
      const parsedModel = parts[0].toUpperCase();
      setModelHE(parsedModel);
      setModelSearchQuery(parsedModel);
    }
    if (parts.length >= 2 && /^\d{4}-\d{2}-\d{2}$/.test(parts[1])) {
      // AUD-03: Never overwrite inboundDate/productionDate/wrappingDate by guessing QR date meaning
      setQrLabelDate(parts[1]);
    }
    if (parts.length >= 3 && /^\d{1,2}:\d{2}$/.test(parts[2])) {
      setManualTime(parts[2]);
    }
    if (parts.length >= 4) {
      const linePart = parts[3].toUpperCase();
      if (linePart.startsWith('HE') || linePart === 'REPAIR') {
        setUseLine(linePart);
      }
    }
    const lastPart = parts[parts.length - 1];
    if (lastPart && !isNaN(Number(lastPart))) {
      const parsedQty = Number(lastPart);
      setLabelQty(parsedQty);
      setActualQty(parsedQty);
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

  // Form Submit Handler (AUD-06: atomic validation & synchronous submit lock)
  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (submittingRef.current || isSubmitting) return;
    setValidationError(null);

    const cleanModel = modelHE.trim().toUpperCase();

    // Mandatory validation check
    if (type === 'IN') {
      const isMissingModel = !cleanModel;
      const isMissingQty = !Number.isFinite(actualQty) || actualQty <= 0;
      const isMissingCap = !Number.isFinite(stdQtyPerPallet) || stdQtyPerPallet <= 0;

      if (isMissingModel || isMissingQty || isMissingCap) {
        const missing: string[] = [];
        if (isMissingModel) missing.push('1. รหัสสินค้า (Parts No)');
        if (isMissingQty) missing.push('2. จำนวนชิ้นงาน (Quantity)');
        if (isMissingCap) missing.push('3. ความจุพาเลท (Pallet Std Capacity)');

        setValidationError(`⚠️ บังคับกรอกข้อมูลให้ครบทั้ง 3 ช่อง: ${missing.join(', ')} ก่อนกดรับเข้างาน`);
        return;
      }
    } else {
      if (!cleanModel) {
        setValidationError('⚠️ กรุณาระบุรหัสสินค้า (Parts No)');
        return;
      }

      if (!Number.isFinite(actualQty) || actualQty <= 0) {
        setValidationError('⚠️ กรุณาระบุจำนวนสินค้าที่ถูกต้องและมากกว่า 0');
        return;
      }

      if (!currentSlotItem) {
        setValidationError('⚠️ ไม่พบสต็อกพาเลทต้นทางในพิกัดที่ระบุ ไม่สามารถทำรายการได้');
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

    // Lock immediately to prevent duplicate submit clicks/taps on PC or iPad
    submittingRef.current = true;
    setIsSubmitting(true);

    const finalScanInput = inputMode === 'MANUAL'
      ? composedQRString
      : (scanInput.trim() || composedQRString);

    const effectiveLocator = activeCustomLocator || formatLocatorCode(zone, bayNumber, level, palletPosition);

    const result = onSaveMovement({
      type,
      scanInput: finalScanInput,
      modelHE: cleanModel,
      zone,
      bayNumber,
      level,
      quantityCheck: labelQty,
      actualQty,
      useLine,
      remark,
      stdQtyPerPallet: activeStdCapacity,
      protectionMethod: 'NOT_APPLICABLE',
      targetZone: type === 'TRANSFER' ? targetZone : undefined,
      targetBayNumber: type === 'TRANSFER' ? targetBayNumber : undefined,
      targetLevel: type === 'TRANSFER' ? targetLevel : undefined,
      targetPalletPosition: type === 'TRANSFER' && isMultiPalletTarget ? targetPalletPosition : undefined,
      palletPosition: palletPosition || currentSlotItem?.palletPosition,
      locatorCode: effectiveLocator,
      targetLocatorCode: type === 'TRANSFER' ? effectiveTargetLocator : undefined,
      targetItemId: targetItemObj?.id || (type === 'OUT' || type === 'TRANSFER' ? currentSlotItem?.id : undefined),
      inboundDate: type === 'IN' ? manualDate : undefined,
      productionDate: type === 'IN' && productionDate ? productionDate : undefined,
      wrappingDate: type === 'IN' && wrappingDate ? wrappingDate : undefined,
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

    const actionText = type === 'IN' ? 'รับเข้า' : type === 'OUT' ? 'เบิกจ่าย' : 'ย้ายพิกัด';
    const locText = effectiveLocator;
    const targetLocText = type === 'TRANSFER' ? ` -> ${effectiveTargetLocator}` : '';
    setSuccessMessage(`✅ บันทึก${actionText} ${cleanModel} ที่ ${locText}${targetLocText} (${actualQty.toLocaleString()} ชิ้น) สำเร็จ!`);

    if (batchMode) {
      setScanInput('');
      setRemark('');
      setTimeout(() => {
        setSuccessMessage(null);
        submittingRef.current = false;
        setIsSubmitting(false);
      }, 1500);
    } else {
      setTimeout(() => onClose(), 1000);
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

  // ALL HOOKS EXECUTED ABOVE. Early return placed cleanly after all hooks:
  if (!isOpen) return null;

  const isRackZone = !String(zone).startsWith('X') && !String(zone).startsWith('R') && !String(zone).startsWith('FR') && !String(zone).startsWith('T');

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-slate-950/85 backdrop-blur-xs animate-fadeIn">
      {/* POPUP CONTAINER - Visible Frame, Expands Cleanly for Mobile/iPad Camera */}
      <div
        className={`bg-slate-900 border-2 border-slate-700 rounded-2xl w-full text-slate-100 shadow-2xl relative flex flex-col overflow-hidden transition-[max-width,max-height] duration-150 ${
          cameraActive ? 'max-w-xl max-h-[92dvh]' : 'max-w-lg max-h-[85vh]'
        }`}
      >
        
        {/* ========================================================================= */}
        {/* 1. HEADER (CLEAN & MODERN)                                                */}
        {/* ========================================================================= */}
        <div className="px-4 py-2.5 border-b border-slate-800 bg-slate-950/80 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2">
            <div className={`p-1.5 rounded-lg shrink-0 ${
              type === 'IN' 
                ? 'bg-emerald-500/20 text-emerald-400 border border-emerald-500/30' 
                : type === 'OUT'
                ? 'bg-blue-500/20 text-blue-400 border border-blue-500/30'
                : 'bg-purple-500/20 text-purple-400 border border-purple-500/30'
            }`}>
              {type === 'IN' && <ArrowDownRight className="w-4 h-4" />}
              {type === 'OUT' && <ArrowUpRight className="w-4 h-4" />}
              {type === 'TRANSFER' && <ArrowRightLeft className="w-4 h-4" />}
            </div>
            <div>
              <h3 className="font-black text-sm tracking-tight text-white flex items-center gap-1.5">
                <span>
                  {type === 'IN' ? '📥 รับเข้าสินค้า (Stock IN)' : type === 'OUT' ? '📤 เบิกออกสินค้า (Stock OUT)' : '🔄 ย้ายพิกัดสินค้า (Transfer)'}
                </span>
                <span className="text-[9.5px] font-mono px-1 py-0.2 bg-slate-800 text-slate-400 rounded">
                  {activeCustomLocator || formatLocatorCode(zone, bayNumber, level, palletPosition)}
                </span>
              </h3>
            </div>
          </div>

          <button
            onClick={onClose}
            className="w-7 h-7 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 flex items-center justify-center transition-colors shrink-0"
            title="ปิดหน้าต่าง"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* ========================================================================= */}
        {/* 2. TRANSACTION TYPE SWITCHER (IN / OUT / TRANSFER)                        */}
        {/* ========================================================================= */}
        <div className="px-3 pt-2 pb-1 bg-slate-950/40 shrink-0">
          <div className="grid grid-cols-3 gap-1 p-0.5 bg-slate-950 rounded-xl border border-slate-800">
            <button
              type="button"
              onClick={() => {
                setType('IN');
                if (!targetItemObj) {
                  setModelHE('');
                  setModelSearchQuery('');
                  setActualQty(0);
                  setLabelQty(0);
                  setStdQtyPerPallet(0);
                  setScanInput('');
                }
              }}
              className={`h-8 rounded-lg font-black text-xs flex items-center justify-center gap-1 transition-all ${
                type === 'IN'
                  ? 'bg-emerald-600 text-white shadow-sm ring-1 ring-emerald-400'
                  : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/60'
              }`}
            >
              <ArrowDownRight className="w-3.5 h-3.5" />
              <span>รับเข้า (IN)</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setType('OUT');
                if (currentSlotItem) {
                  setActualQty(currentSlotItem.quantity);
                }
              }}
              className={`h-8 rounded-lg font-black text-xs flex items-center justify-center gap-1 transition-all ${
                type === 'OUT'
                  ? 'bg-blue-600 text-white shadow-sm ring-1 ring-blue-400'
                  : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/60'
              }`}
            >
              <ArrowUpRight className="w-3.5 h-3.5" />
              <span>เบิกออก (OUT)</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setType('TRANSFER');
                if (currentSlotItem) {
                  setActualQty(currentSlotItem.quantity);
                }
              }}
              className={`h-8 rounded-lg font-black text-xs flex items-center justify-center gap-1 transition-all ${
                type === 'TRANSFER'
                  ? 'bg-purple-600 text-white shadow-sm ring-1 ring-purple-400'
                  : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/60'
              }`}
            >
              <ArrowRightLeft className="w-3.5 h-3.5" />
              <span>ย้ายพิกัด</span>
            </button>
          </div>
        </div>

        {/* Success Alert Banner */}
        {successMessage && (
          <div className="mx-3 mt-1.5 p-2 bg-emerald-950/90 border border-emerald-500 rounded-lg text-emerald-300 text-xs font-bold flex items-center gap-2 animate-fadeIn shrink-0">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            <span className="truncate">{successMessage}</span>
          </div>
        )}

        {/* Validation Error Banner */}
        {validationError && (
          <div className="mx-3 mt-1.5 p-2 bg-rose-950/90 border border-rose-500 rounded-lg text-rose-300 text-xs font-bold flex items-center gap-2 animate-fadeIn shrink-0">
            <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
            <span className="truncate">{validationError}</span>
          </div>
        )}

        {/* ========================================================================= */}
        {/* 3. SCROLLABLE FORM BODY (CONCISE & UNCLUTTERED)                            */}
        {/* ========================================================================= */}
        <form onSubmit={handleSubmit} className="px-3 sm:px-4 py-2 space-y-2.5 overflow-y-auto flex-1 text-xs">

          {/* Quick Scan / Barcode One-Liner */}
          <div className="bg-slate-950/60 p-2 rounded-xl border border-slate-800 flex items-center gap-1.5">
            <div className="relative flex-1 flex items-center">
              <QrCode className="w-3.5 h-3.5 text-blue-400 absolute left-2.5 pointer-events-none" />
              <input
                type="text"
                value={scanInput}
                onChange={(e) => handleRawScanInput(e.target.value)}
                placeholder={isEn ? 'Scan barcode or type KANBAN...' : 'ยิงบาร์โค้ด หรือ พิมพ์ KANBAN...'}
                className="w-full h-9 bg-slate-900 border border-slate-700 focus:border-blue-500 rounded-lg pl-8 pr-20 text-xs font-mono text-blue-300 placeholder-slate-500 focus:outline-none"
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

            <button
              type="button"
              onClick={() => setShowItemSearchDrawer(!showItemSearchDrawer)}
              className="h-9 px-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-[11px] font-bold border border-slate-700 flex items-center gap-1 shrink-0 whitespace-nowrap"
              title={isEn ? 'Search inventory items' : 'ค้นหารายการชิ้นงานในคลัง'}
            >
              <Search className="w-3.5 h-3.5 text-cyan-400" />
              <span className="hidden sm:inline">{isEn ? 'Search' : 'ค้นหา'}</span>
            </button>
          </div>

          {/* Camera Scanner Viewport if active */}
          {cameraActive && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between px-1 text-xs">
                <span className="font-bold flex items-center gap-1.5 text-sky-400">
                  <Camera className="w-3.5 h-3.5" />
                  <span>{isEn ? 'Camera Scanner (1x Standard)' : 'กำลังสแกนผ่านกล้อง (เลนส์ปกติ 1x)'}</span>
                </span>
                <button
                  type="button"
                  onClick={() => setCameraActive(false)}
                  className="min-h-[32px] min-w-[32px] rounded-lg flex items-center justify-center text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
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
            <div className="bg-slate-950 border border-blue-500/40 rounded-xl p-2 space-y-1.5 animate-fadeIn">
              <input
                type="text"
                value={itemFilterQuery}
                onChange={(e) => setItemFilterQuery(e.target.value)}
                placeholder="ค้นหา Model, Zone หรือ Line..."
                className="w-full bg-slate-900 border border-slate-700 rounded-lg px-2.5 py-1 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-blue-500"
                autoFocus
              />
              <div className="max-h-28 overflow-y-auto space-y-1 pr-1">
                {filteredExistingItems.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      handleSelectModel(item.modelHE, item.quantity);
                      setZone(item.zone);
                      setBayNumber(item.bayNumber);
                      setLevel(item.level);
                      setUseLine(item.useLine);
                      setShowItemSearchDrawer(false);
                    }}
                    className="w-full text-left p-1.5 rounded bg-slate-900 hover:bg-blue-950/60 border border-slate-800 flex items-center justify-between"
                  >
                    <div className="truncate mr-2">
                      <span className="font-mono font-bold text-blue-400">{item.modelHE}</span>
                      <span className="text-[10px] text-slate-400 ml-1.5">{item.partName} (Line {item.useLine})</span>
                    </div>
                    <span className="px-1.5 py-0.5 rounded bg-blue-500/20 text-blue-300 font-mono font-bold text-[10px]">
                      {item.locatorCode} ({item.quantity} ชิ้น)
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* FIELD 1: MODEL HE / PART NO */}
          <div className="bg-slate-950/70 p-2.5 rounded-xl border border-slate-800 relative" ref={modelDropdownRef}>
            <div className="flex items-center justify-between mb-1">
              <label className="font-bold text-slate-300 flex items-center gap-1 text-[11px]">
                <Box className="w-3.5 h-3.5 text-cyan-400" />
                <span>รหัสสินค้า (Parts No / Model HE):</span>
              </label>
              {matchedPart?.partName && (
                <span className="text-[10px] text-cyan-300 font-bold truncate max-w-[200px]">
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
                  const match = availableModels.find(m => m.modelHE.toUpperCase() === val);
                  if (match) {
                    setStdQtyPerPallet(match.stdQty);
                    setLabelQty(match.stdQty);
                    // Keep actualQty as 0 (blank) for manual user entry
                  }
                }}
                placeholder="-- เลือก/ระบุรหัสสินค้า (Parts No) --"
                className={`w-full h-8 bg-slate-900 border rounded-lg pl-2.5 pr-8 font-mono font-black text-xs text-cyan-300 placeholder-slate-500 focus:outline-none ${
                  type !== 'IN' 
                    ? 'opacity-80 cursor-not-allowed border-slate-800' 
                    : (validationError && !modelHE.trim())
                    ? 'border-rose-500 bg-rose-950/30 text-rose-200 focus:border-rose-400 ring-1 ring-rose-500'
                    : 'border-slate-700 focus:border-cyan-400'
                }`}
                required
              />
              {type === 'IN' && (
                <button
                  type="button"
                  onClick={() => setIsModelDropdownOpen(!isModelDropdownOpen)}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white p-0.5"
                >
                  <ChevronDown className={`w-3.5 h-3.5 transition-transform ${isModelDropdownOpen ? 'rotate-180' : ''}`} />
                </button>
              )}

              {/* Suggestions Dropdown */}
              {isModelDropdownOpen && (
                <div className="absolute left-0 right-0 top-full mt-1 bg-slate-900 border border-cyan-500/50 rounded-xl shadow-2xl z-40 max-h-40 overflow-y-auto p-1 space-y-1 animate-fadeIn">
                  {filteredModels.map((m, idx) => (
                    <div
                      key={`${m.modelHE}-${idx}`}
                      onClick={() => handleSelectModel(m.modelHE, m.stdQty)}
                      className="w-full text-left p-1.5 rounded-lg bg-slate-950/70 hover:bg-slate-800 border border-slate-800 text-xs flex items-center justify-between cursor-pointer"
                    >
                      <div className="truncate mr-2">
                        <span className="font-mono font-black text-white">{m.modelHE}</span>
                        {m.partName && (
                          <span className="text-[10px] text-slate-400 ml-1.5 truncate">
                            {m.partName} {m.useLine && <span className="text-blue-400 ml-1">({m.useLine})</span>}
                          </span>
                        )}
                      </div>
                      <span className="px-1.5 py-0.5 rounded bg-cyan-500/15 text-cyan-300 font-mono font-bold text-[10px]">
                        {m.stdQty} ชิ้น
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

          </div>

          {/* FIELD 2: LOCATOR (IN / OUT / TRANSFER) */}
          {type === 'IN' && (
            <div className="bg-slate-950/70 p-2.5 rounded-xl border border-slate-800 space-y-1.5">
              <div className="flex items-center justify-between text-[11px]">
                <label className="font-bold text-slate-300 flex items-center gap-1">
                  <MapPin className="w-3.5 h-3.5 text-amber-400" />
                  <span>พิกัดจัดเก็บ (Storage Locator):</span>
                </label>
                <span className="font-mono font-black text-amber-300 text-xs">
                  {activeCustomLocator || formatLocatorCode(zone, bayNumber, level, palletPosition)}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2 text-xs">
                <div>
                  <label className="block text-[10px] text-slate-400 mb-0.5">โซน:</label>
                  <select
                    value={zone}
                    onChange={(e) => {
                      const newZ = e.target.value as StorageZone;
                      setZone(newZ);
                      const maxB = getMaxBaysForZone(newZ);
                      setBayNumber(Math.min(bayNumber, maxB));
                      const newL = (newZ.startsWith('X') || newZ.startsWith('R') || newZ.startsWith('T') || newZ.startsWith('FR')) ? 1 : level;
                      setLevel(newL as ShelfLevel);
                      setActiveCustomLocator(undefined);
                    }}
                    className="w-full h-7 bg-slate-900 border border-slate-700 text-white rounded-lg px-1.5 text-xs font-bold focus:outline-none"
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

                <div>
                  <label className="block text-[10px] text-slate-400 mb-0.5">
                    {zone.startsWith('X') ? 'แถวย่อย (Row):' : 'ช่วงเสา / Bay:'}
                  </label>
                  <select
                    value={bayNumber}
                    onChange={(e) => {
                      setBayNumber(Number(e.target.value));
                      setActiveCustomLocator(undefined);
                    }}
                    className="w-full h-7 bg-slate-900 border border-slate-700 text-white rounded-lg px-1.5 text-xs font-mono font-bold focus:outline-none"
                  >
                    {Array.from({ length: getMaxBaysForZone(zone as string) }, (_, i) => i + 1).map((b) => (
                      <option key={b} value={b}>{zone.startsWith('X') ? `แถว R${b}` : `Bay ${b}`}</option>
                    ))}
                  </select>
                </div>
              </div>

              {zone.startsWith('X') && (
                <div className="pt-1">
                  <label className="block text-[10px] text-slate-400 mb-0.5">คอลัมน์ (Col 01-{getMaxColsForFloorGroup(zone as string)}):</label>
                  <select
                    value={level}
                    onChange={(e) => {
                      setLevel(Number(e.target.value) as ShelfLevel);
                      setActiveCustomLocator(undefined);
                    }}
                    className="w-full h-7 bg-slate-900 border border-slate-700 text-amber-300 rounded-lg px-1.5 text-xs font-mono font-bold focus:outline-none"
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
                          onClick={() => {
                            setLevel(lvl);
                            setActiveCustomLocator(undefined);
                          }}
                          className={`py-1 rounded-md text-center transition-all text-xs font-bold border ${
                            isSelected
                              ? 'bg-emerald-600 text-white border-emerald-400 shadow-xs'
                              : item
                              ? 'bg-slate-900 border-slate-700 text-amber-300'
                              : 'bg-slate-950 border-slate-800 text-slate-400 hover:border-slate-700'
                          }`}
                        >
                          L{lvl} {item ? `(${item.quantity})` : '• ว่าง'}
                        </button>
                      );
                    })}
                  </div>
                  <div className="flex items-center justify-between gap-2 text-[10.5px]">
                    <span className="text-slate-400 font-bold">ตำแหน่งพาเลท (Pallet Pos):</span>
                    <div className="grid grid-cols-2 gap-1 w-32">
                      {(['P1', 'P2'] as const).map((pos) => (
                        <button
                          key={pos}
                          type="button"
                          onClick={() => {
                            setPalletPosition(pos);
                            setActiveCustomLocator(undefined);
                          }}
                          className={`py-0.5 rounded font-mono font-black border transition-all ${
                            palletPosition === pos
                              ? 'bg-amber-500 text-slate-950 border-amber-300'
                              : 'bg-slate-900 text-slate-300 border-slate-700 hover:border-slate-500'
                          }`}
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
              <div className="bg-slate-950/70 p-2.5 rounded-xl border border-blue-500/40 flex items-center justify-between text-xs">
                <div>
                  <span className="text-[10px] text-slate-400 block">พิกัดเบิกออก (ต้นทาง):</span>
                  <span className="font-mono font-black text-amber-300 text-sm">
                    {activeCustomLocator || formatLocatorCode(zone, bayNumber, level, palletPosition)}
                  </span>
                  <span className="text-[10.5px] text-slate-400 ml-1.5">
                    (Zone {zone} &bull; Bay {bayNumber} &bull; ชั้น {level}{palletPosition ? ` • ${palletPosition}` : ''})
                  </span>
                </div>
                <div className="text-right">
                  <span className="text-[10px] text-slate-400 block">สต็อกในช่อง:</span>
                  <span className="font-mono font-black text-emerald-400 text-sm">
                    {currentSlotItem ? `${currentSlotItem.quantity.toLocaleString()} ชิ้น` : 'ว่าง (0)'}
                  </span>
                </div>
              </div>

              {outboundQuarantineCheck.blocked && (
                <div className="bg-rose-950/90 border-2 border-rose-500 p-2.5 rounded-xl text-xs text-rose-200 space-y-1">
                  <div className="flex items-center gap-1.5 font-black text-rose-300">
                    <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
                    <span>{isEn ? 'Quarantine HOLD — OUT Disabled' : 'สินค้าติดสถานะกักกัน / หมดอายุ (HOLD) ห้ามเบิกออก'}</span>
                  </div>
                  <p className="text-[11px] text-rose-100">{outboundQuarantineCheck.reason}</p>
                </div>
              )}
            </div>
          )}

          {type === 'TRANSFER' && (
            <div className="bg-slate-950/70 p-3 rounded-xl border border-purple-500/40 space-y-2.5 text-xs">
              <div className="flex items-center justify-between pb-1 border-b border-purple-900/40">
                <div>
                  <span className="text-[10px] text-slate-400 block">พิกัดต้นทาง (Origin):</span>
                  <span className="font-mono font-bold text-amber-300">
                    {activeCustomLocator || formatLocatorCode(zone, bayNumber, level, palletPosition)}
                  </span>
                  <span className="text-[10px] text-slate-400 ml-1">
                    ({currentSlotItem?.quantity || 0} ชิ้น)
                  </span>
                </div>
                <div className="flex items-center gap-1 text-purple-300 font-bold">
                  <span>➔ ย้ายไป</span>
                </div>
                <div className="text-right">
                  <span className="text-[10px] text-purple-300 block font-bold">พิกัดปลายทางใหม่ (Destination):</span>
                  <span className="font-mono font-black text-emerald-300 text-sm">
                    {effectiveTargetLocator}
                  </span>
                </div>
              </div>

              {/* Quick Zone Selector Dropdown (All Zones 100%) */}
              <div>
                <label className="block text-[10px] font-bold text-slate-300 mb-1">1. เลือกโซนปลายทาง (Destination Zone):</label>
                <select
                  value={targetZone}
                  onChange={(e) => {
                    const z = e.target.value as StorageZone;
                    setTargetZone(z);
                    const maxB = getMaxBaysForZone(z);
                    if (targetBayNumber > maxB) setTargetBayNumber(1);
                    if (z.startsWith('X') || z.startsWith('R') || z.startsWith('T') || z.startsWith('FR')) {
                      setTargetLevel(1);
                    }
                  }}
                  className="w-full h-8 bg-slate-900 border border-purple-500/50 text-purple-200 rounded-lg px-2.5 text-xs font-bold focus:outline-none focus:ring-1 focus:ring-purple-400 font-mono"
                >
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
              </div>

              {/* Bay & Level Selection in a clean row */}
              <div className="grid grid-cols-2 gap-2 pt-1">
                {/* Bay Number Selection */}
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-[10px] font-bold text-slate-300">2. เลือก Bay / ช่วงเสา:</label>
                    <span className="text-[10px] font-mono text-purple-300 font-bold">Bay {targetBayNumber}</span>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setTargetBayNumber(prev => Math.max(1, prev - 1))}
                      className="w-7 h-7 bg-slate-900 border border-slate-700 hover:bg-slate-800 text-white font-bold rounded-lg flex items-center justify-center shrink-0"
                    >
                      -
                    </button>
                    <select
                      value={targetBayNumber}
                      onChange={(e) => setTargetBayNumber(Number(e.target.value))}
                      className="flex-1 h-7 bg-slate-900 border border-slate-700 text-white rounded-lg px-2 text-xs font-mono font-bold focus:outline-none"
                    >
                      {Array.from({ length: getMaxBaysForZone(targetZone as string) }, (_, i) => i + 1).map((b) => (
                        <option key={b} value={b}>Bay {b}</option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={() => {
                        const maxB = getMaxBaysForZone(targetZone as string);
                        setTargetBayNumber(prev => Math.min(maxB, prev + 1));
                      }}
                      className="w-7 h-7 bg-slate-900 border border-slate-700 hover:bg-slate-800 text-white font-bold rounded-lg flex items-center justify-center shrink-0"
                    >
                      +
                    </button>
                  </div>
                </div>

                {/* Level Selection (Conditional: Racks/CY3 show L1-L4; Floor/Rail/Tent show Single-Tier Ground L1) */}
                <div>
                  {['B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K'].includes(String(targetZone)) || String(targetZone).startsWith('CY3') ? (
                    <>
                      <div className="flex items-center justify-between mb-1">
                        <label className="text-[10px] font-bold text-slate-300">3. เลือกระดับชั้น:</label>
                        <span className="text-[10px] font-mono text-purple-300 font-bold">L{targetLevel}</span>
                      </div>
                      <div className="grid grid-cols-4 gap-1">
                        {([1, 2, 3, 4] as ShelfLevel[]).map((lvl) => {
                          const isSel = targetLevel === lvl;
                          return (
                            <button
                              key={lvl}
                              type="button"
                              onClick={() => setTargetLevel(lvl)}
                              className={`h-7 rounded-lg text-xs font-mono font-black border transition-all ${
                                isSel
                                  ? 'bg-purple-600 text-white border-purple-400 shadow-sm'
                                  : 'bg-slate-900 text-slate-300 border-slate-700 hover:bg-slate-800'
                              }`}
                            >
                              L{lvl}
                            </button>
                          );
                        })}
                      </div>
                    </>
                  ) : (
                    <>
                      <div className="flex items-center justify-between mb-1">
                        <label className="text-[10px] font-bold text-slate-300">3. ระดับชั้น:</label>
                        <span className="text-[10px] font-mono text-emerald-300 font-bold">ชั้นเดียว (L1)</span>
                      </div>
                      <div className="h-7 bg-slate-900/80 border border-slate-800 rounded-lg flex items-center justify-center text-[11px] text-slate-400 font-mono">
                        <span>พื้นที่ชั้นเดียว (L1)</span>
                      </div>
                    </>
                  )}
                </div>
              </div>

              {isMultiPalletTarget && (
                <div className="flex items-center justify-between gap-2 pt-1 border-t border-purple-900/30">
                  <span className="text-[10px] font-bold text-slate-300">4. ตำแหน่งพาเลทปลายทาง (Target Pallet Pos):</span>
                  <div className="grid grid-cols-2 gap-1 w-32">
                    {(['P1', 'P2'] as const).map((pos) => (
                      <button
                        key={pos}
                        type="button"
                        onClick={() => setTargetPalletPosition(pos)}
                        className={`py-1 rounded-lg text-xs font-mono font-black border transition-all ${
                          targetPalletPosition === pos
                            ? 'bg-purple-600 text-white border-purple-400 shadow-sm'
                            : 'bg-slate-900 text-slate-300 border-slate-700 hover:bg-slate-800'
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
          <div className="bg-slate-950/70 p-2.5 rounded-xl border border-slate-800 space-y-2">
            <div className="flex items-center justify-between text-[11px]">
              <label className="font-bold text-slate-300 flex items-center gap-1">
                <CheckCircle2 className={`w-3.5 h-3.5 ${type === 'IN' ? 'text-emerald-400' : type === 'OUT' ? 'text-blue-400' : 'text-purple-400'}`} />
                <span>จำนวนชิ้นงาน (Quantity):</span>
              </label>

              {(type === 'OUT' || type === 'TRANSFER') && currentSlotItem && (
                <button
                  type="button"
                  onClick={() => setActualQty(currentSlotItem.quantity)}
                  className="text-[10.5px] font-bold text-amber-300 hover:text-white bg-amber-500/20 hover:bg-amber-600 px-2 py-0.5 rounded border border-amber-500/40 transition-colors flex items-center gap-1"
                >
                  <Zap className="w-3 h-3 text-amber-400" />
                  <span>{type === 'OUT' ? 'เบิกทั้งหมด' : 'ย้ายทั้งหมด'} ({currentSlotItem.quantity.toLocaleString()} ชิ้น)</span>
                </button>
              )}
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setActualQty(prev => Math.max(0, prev - 10))}
                className="w-8 h-8 rounded-lg bg-slate-900 hover:bg-slate-800 text-slate-200 font-black text-base border border-slate-700 flex items-center justify-center shrink-0 active:scale-95"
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
                  placeholder="กรอกจำนวนชิ้นงาน..."
                  className={`w-full h-8 bg-slate-900 border rounded-lg text-center text-base font-mono font-black text-white focus:outline-none ${
                    type === 'IN' 
                      ? (validationError && (!actualQty || actualQty <= 0))
                        ? 'border-rose-500 bg-rose-950/30 text-rose-200 focus:border-rose-400 ring-1 ring-rose-500'
                        : 'border-slate-700 focus:border-emerald-400' 
                      : type === 'OUT' 
                      ? 'border-slate-700 focus:border-blue-400' 
                      : 'border-slate-700 focus:border-purple-400'
                  }`}
                  required
                />
                <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[10px] font-bold text-slate-400 pointer-events-none">
                  ชิ้น
                </span>
              </div>

              <button
                type="button"
                onClick={() => setActualQty(prev => prev + 10)}
                className="w-8 h-8 rounded-lg bg-slate-900 hover:bg-slate-800 text-slate-200 font-black text-base border border-slate-700 flex items-center justify-center shrink-0 active:scale-95"
              >
                +
              </button>

            </div>
          </div>

          {/* CAPACITY CONTROL & MODEL MIXING WARNING CARD */}
          {!placementValidation.allowed ? (
            <div className="bg-rose-950/85 border-2 border-rose-500/80 p-3 rounded-xl text-xs space-y-1.5 animate-fadeIn">
              <div className="flex items-center gap-1.5 text-rose-300 font-black">
                <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
                <span>คำเตือน: ห้ามจัดเก็บปน Model ในพาเลทเดียวกัน (WMS Rule)</span>
              </div>
              <p className="text-slate-200 text-[11px] leading-relaxed">
                {placementValidation.reason}
              </p>
            </div>
          ) : (
            type === 'IN' && (
              <div className="bg-slate-950/80 border border-slate-800 p-2.5 rounded-xl space-y-2 text-xs">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5">
                    <Box className="w-3.5 h-3.5 text-cyan-400" />
                    <span className="font-bold text-slate-300">ควบคุมความจุพาเลท (Pallet Capacity Control):</span>
                  </div>
                  <span className={`px-2 py-0.5 rounded-full text-[10.5px] font-black border ${capacityEval.badgeColor}`}>
                    {capacityEval.label}
                  </span>
                </div>

                <div className="flex items-center justify-between text-[11px] font-mono">
                  <span className="text-slate-300">
                    {placementValidation.canMerge && placementValidation.existingItem ? (
                      <>
                        เดิม: <strong className="text-amber-400">{placementValidation.existingItem.quantity}</strong> + เติม: <strong className="text-emerald-400">{actualQty}</strong> = รวม <strong className="text-white">{placementValidation.existingItem.quantity + actualQty}</strong> ชิ้น
                      </>
                    ) : (
                      <>
                        ยอดจัดเก็บพาเลทนี้: <strong className="text-white">{actualQty}</strong> ชิ้น
                      </>
                    )}
                  </span>
                  <span className="text-slate-400">
                    ความจุมาตรฐาน: <strong className="text-cyan-300 font-bold">{currentModelStdCapacity}</strong> ชิ้น/พาเลท
                  </span>
                </div>

                {/* Visual Gauge Bar */}
                <div className="w-full bg-slate-900 h-2 rounded-full overflow-hidden border border-slate-800">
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

                {/* Editable Standard Pallet Capacity Input Field (Only in IN Mode) - Large & Symmetrical to Quantity */}
                <div className="pt-2 border-t border-slate-800/80 space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="text-[11px] font-bold text-slate-300 flex items-center gap-1">
                      <Box className="w-3.5 h-3.5 text-cyan-400" />
                      <span>ความจุมาตรฐานต่อพาเลท (Pallet Std Capacity):</span>
                    </label>
                    {currentModelStdCapacity > 0 && (
                      <span className="text-[10px] text-cyan-300 font-mono font-bold">
                        มาตราฐาน: {currentModelStdCapacity} ชิ้น/PL
                      </span>
                    )}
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
                      placeholder="กรอกความจุมาตรฐานพาเลท..."
                      className={`w-full h-8 bg-slate-900 border rounded-lg text-center text-base font-mono font-black text-cyan-300 focus:outline-none ${
                        (validationError && (!stdQtyPerPallet || stdQtyPerPallet <= 0))
                          ? 'border-rose-500 bg-rose-950/30 text-rose-200 focus:border-rose-400 ring-1 ring-rose-500'
                          : 'border-cyan-500/50 focus:border-cyan-400'
                      }`}
                      required
                    />
                    <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[10px] font-bold text-slate-400 pointer-events-none">
                      ชิ้น/PL
                    </span>
                  </div>
                </div>
              </div>
            )
          )}

          {/* FIELD 4: LINE SELECTION & TRANSACTION TIMESTAMP */}
          {type !== 'TRANSFER' ? (
            <div className="bg-slate-950/70 p-2.5 rounded-xl border border-slate-800 space-y-2">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="block text-[10px] text-slate-300 font-bold flex items-center gap-1">
                      <span>{type === 'IN' ? 'ไลน์ผลิต (Production Line):' : 'ไลน์ที่นำไปใช้ (Target Use Line):'}</span>
                    </label>
                    <span className="text-[10px] font-mono font-bold text-amber-300 bg-amber-500/20 px-1.5 py-0.2 rounded border border-amber-500/40">
                      เลือก: {useLine}
                    </span>
                  </div>

                  {/* IN Mode: Production Lines Dropdown */}
                  {type === 'IN' && (
                    <div>
                      <select
                        value={useLine}
                        onChange={(e) => setUseLine(e.target.value)}
                        className="w-full h-8 bg-slate-900 border border-emerald-500/50 text-emerald-300 rounded-lg px-2.5 text-xs font-bold focus:outline-none focus:ring-1 focus:ring-emerald-400 font-mono"
                      >
                        {useLines.map((line) => (
                          <option key={line.id} value={line.id}>
                            {line.name} ({line.id})
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  {/* OUT Mode: Target Use Lines Dropdown */}
                  {type === 'OUT' && targetUseLines && targetUseLines.length > 0 && (
                    <div>
                      <select
                        value={useLine}
                        onChange={(e) => setUseLine(e.target.value)}
                        className="w-full h-8 bg-slate-900 border border-orange-500/50 text-orange-300 rounded-lg px-2.5 text-xs font-bold focus:outline-none focus:ring-1 focus:ring-orange-400 font-mono"
                      >
                        {targetUseLines.map((line) => (
                          <option key={line.id} value={line.id}>
                            {line.name} ({line.id})
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                </div>

                <div>
                  <div className="flex items-center justify-between text-[10px] text-slate-400 mb-0.5">
                    <span className="font-bold">
                      {type === 'IN' ? 'วันที่รับเข้าจริง (Inbound Date):' : 'วันที่เบิกออก (OUT Date):'}
                    </span>
                    <button
                      type="button"
                      onClick={setDateToToday}
                      className="text-[9px] text-amber-400 hover:underline"
                    >
                      วันนี้
                    </button>
                  </div>
                  <input
                    type="date"
                    value={manualDate}
                    onChange={(e) => setManualDate(e.target.value)}
                    className="w-full h-7 bg-slate-900 border border-slate-700 focus:border-amber-400 rounded px-2 font-mono text-xs text-white focus:outline-none"
                    required
                  />
                  {type === 'IN' && qrLabelDate && qrLabelDate !== manualDate && (
                    <span className="text-[9.5px] text-cyan-400 font-mono block mt-0.5">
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
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2 border-t border-slate-800/80">
                  <div>
                    <label className="block text-[10px] text-slate-400 font-bold mb-0.5">
                      วันผลิต (Production Date — แยกจากวันรับเข้า):
                    </label>
                    <input
                      type="date"
                      value={productionDate}
                      onChange={(e) => setProductionDate(e.target.value)}
                      className="w-full h-7 bg-slate-900 border border-slate-700 focus:border-emerald-400 rounded px-2 font-mono text-xs text-white focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] text-slate-400 font-bold mb-0.5">
                      วันห่อ Vinyl (Wrapping Date — แยกจากวันรับเข้า):
                    </label>
                    <input
                      type="date"
                      value={wrappingDate}
                      onChange={(e) => setWrappingDate(e.target.value)}
                      className="w-full h-7 bg-slate-900 border border-slate-700 focus:border-amber-400 rounded px-2 font-mono text-xs text-white focus:outline-none"
                    />
                  </div>
                </div>
              )}
            </div>
          ) : (
            /* TRANSFER Mode: Date Only, No Lines */
            <div className="bg-slate-950/70 p-2.5 rounded-xl border border-slate-800 space-y-1.5">
              <div className="flex items-center justify-between text-[10px] text-slate-400 mb-0.5">
                <span className="font-bold">วันที่ย้ายพิกัด (Transfer Date):</span>
                <button
                  type="button"
                  onClick={setDateToToday}
                  className="text-[9px] text-amber-400 hover:underline"
                >
                  วันนี้
                </button>
              </div>
              <input
                type="date"
                value={manualDate}
                onChange={(e) => setManualDate(e.target.value)}
                className="w-full h-7 bg-slate-900 border border-slate-700 focus:border-amber-400 rounded px-2 font-mono text-xs text-white focus:outline-none"
                required
              />
              {currentSlotItem?.storageInDate && (
                <span className="text-[9.5px] text-slate-500 font-mono block mt-0.5">
                  📥 รับเข้าเดิม: {currentSlotItem.storageInDate.slice(0, 10)}
                </span>
              )}
            </div>
          )}

            {/* Optional Remark Input */}
            <div className="pt-1">
              <input
                type="text"
                value={remark}
                onChange={(e) => setRemark(e.target.value)}
                placeholder="หมายเหตุเพิ่มเติม (ถ้ามี เช่น Lot พิเศษ, งานด่วน)..."
                className="w-full h-7 bg-slate-900 border border-slate-800 focus:border-slate-600 rounded px-2 text-[11px] text-white placeholder-slate-500 focus:outline-none"
              />
            </div>
        </form>

        {/* ========================================================================= */}
        {/* 4. FIXED FOOTER (VISIBLE FRAME, CLEAR CANCEL & CONFIRM BUTTONS)            */}
        {/* ========================================================================= */}
        <div className="p-3 bg-slate-950 border-t border-slate-800 flex items-center justify-between gap-2 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="h-10 px-4 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white font-bold text-xs transition-colors shrink-0"
          >
            ยกเลิก
          </button>

          <button
            type="button"
            onClick={handleSubmit}
            disabled={isSubmitting || (type === 'IN' && (!modelHE.trim() || !actualQty || actualQty <= 0 || !stdQtyPerPallet || stdQtyPerPallet <= 0)) || !placementValidation.allowed || ((type === 'OUT' || type === 'TRANSFER') && !currentSlotItem) || (type === 'OUT' && outboundQuarantineCheck.blocked)}
            className={`flex-1 h-10 rounded-xl font-black text-xs sm:text-sm text-white shadow-md flex items-center justify-center gap-1.5 transition-all active:scale-[0.99] ${
              isSubmitting || (type === 'IN' && (!modelHE.trim() || !actualQty || actualQty <= 0 || !stdQtyPerPallet || stdQtyPerPallet <= 0)) || !placementValidation.allowed || ((type === 'OUT' || type === 'TRANSFER') && !currentSlotItem) || (type === 'OUT' && outboundQuarantineCheck.blocked)
                ? 'bg-slate-800 cursor-not-allowed text-slate-500 border border-slate-700'
                : type === 'IN'
                ? 'bg-emerald-600 hover:bg-emerald-500 ring-1 ring-emerald-400'
                : type === 'OUT'
                ? 'bg-blue-600 hover:bg-blue-500 ring-1 ring-blue-400'
                : 'bg-purple-600 hover:bg-purple-500 ring-1 ring-purple-400'
            }`}
          >
            <Zap className="w-3.5 h-3.5" />
            <span>
              {isSubmitting
                ? 'กำลังบันทึก...'
                : (type === 'OUT' && outboundQuarantineCheck.blocked)
                ? '⛔ ติดสถานะกักกัน / หมดอายุ (HOLD) ห้ามเบิกออก'
                : !placementValidation.allowed
                ? '⛔ ไม่สามารถบันทึกได้ (ห้ามจัดเก็บปน/พิกัดไม่ชัดเจน)'
                : (type === 'OUT' || type === 'TRANSFER') && !currentSlotItem
                ? '⛔ ไม่พบสต็อกพาเลทต้นทาง'
                : type === 'IN' && (!modelHE.trim() || !actualQty || actualQty <= 0 || !stdQtyPerPallet || stdQtyPerPallet <= 0)
                ? '⚠️ ต้องกรอก (Parts No, จำนวน, ความจุ) ให้ครบ 3 ช่อง'
                : actualQty > 0
                ? type === 'IN'
                  ? `ยืนยันรับเข้า (${actualQty.toLocaleString()} ชิ้น)`
                  : type === 'OUT'
                  ? `ยืนยันเบิกออก (${actualQty.toLocaleString()} ชิ้น)`
                  : `ยืนยันย้าย (${actualQty.toLocaleString()} ชิ้น) ➔ ${effectiveTargetLocator}`
                : 'กรุณาระบุจำนวน'}
            </span>
          </button>
        </div>

      </div>
    </div>
  );
};
