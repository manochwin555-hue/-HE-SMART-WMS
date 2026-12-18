import React, { useState, useEffect, useMemo } from 'react';
import { InventoryItem, MovementType, ShelfLevel, StorageZone } from '../types';
import { useTranslation } from '../i18n/i18nContext';
import { 
  X, 
  Box, 
  QrCode, 
  ArrowRightLeft, 
  ArrowUpRight,
  Layers, 
  MapPin, 
  Clock, 
  CheckCircle2, 
  AlertTriangle, 
  Copy, 
  Check, 
  Printer, 
  ExternalLink,
  Calendar,
  Building2,
  GitCommit,
  Tent,
  LayoutGrid,
  Pencil
} from 'lucide-react';
import { getModelStdCapacity, evaluatePalletCapacity } from '../utils/inventoryConsistency';
import { resolveCanonicalCoordinate } from '../utils/locatorUtils';

export interface UnifiedSlotData {
  sectorType: 'RACK' | 'FLOOR_STAGING' | 'FLOW_RAIL' | 'TENT';
  buildingName: string;
  facilityId?: string;
  zoneName: string;
  locatorCode: string;
  bayOrGroupNumber?: number | string;
  level?: ShelfLevel | number;
  columnOrRailNumber?: number | string;
  rowNumber?: number | string;
  maxCapacityPallets?: number;
  item?: InventoryItem | null;
  bayItems?: InventoryItem[]; // When viewing full bay with L1-L4
}

interface UnifiedSlotModalProps {
  isOpen: boolean;
  onClose: () => void;
  slotData: UnifiedSlotData | null;
  onOpenScanner?: (
    zone: StorageZone, 
    bay: number, 
    level: ShelfLevel, 
    mode: MovementType,
    locatorCode?: string,
    palletPosition?: string,
    item?: InventoryItem | null
  ) => void;
  onRelocateItem?: (item: InventoryItem) => void;
  onEditItem?: (item: InventoryItem) => void;
  onOpen3D?: (zone: StorageZone, bay: number) => void;
}

export const UnifiedSlotModal: React.FC<UnifiedSlotModalProps> = ({
  isOpen,
  onClose,
  slotData,
  onOpenScanner,
  onRelocateItem,
  onEditItem,
  onOpen3D
}) => {
  const { t, language } = useTranslation();
  const isEn = language === 'en';
  const [copied, setCopied] = useState(false);
  const [selectedLevel, setSelectedLevel] = useState<ShelfLevel>(1);
  const [selectedPalletPos, setSelectedPalletPos] = useState<'P1' | 'P2'>('P1');

  // Sync selectedLevel and selectedPalletPos when slotData changes
  useEffect(() => {
    if (slotData?.level) {
      setSelectedLevel(slotData.level as ShelfLevel);
    } else {
      setSelectedLevel(1);
    }
    if (slotData?.locatorCode) {
      const upper = slotData.locatorCode.toUpperCase();
      if (upper.includes('-P2')) setSelectedPalletPos('P2');
      else setSelectedPalletPos('P1');
    } else if (slotData?.item?.palletPosition) {
      setSelectedPalletPos(slotData.item.palletPosition === 'P2' ? 'P2' : 'P1');
    } else {
      setSelectedPalletPos('P1');
    }
  }, [slotData?.level, slotData?.locatorCode, slotData?.item]);

  // Determine active item strictly matching selectedLevel AND selectedPalletPos
  const currentItem = useMemo(() => {
    if (!slotData) return null;
    const { sectorType, item, bayItems = [] } = slotData;
    if (sectorType === 'RACK' && bayItems && bayItems.length > 0) {
      const match = bayItems.find(it => {
        const res = resolveCanonicalCoordinate({
          zone: it.zone,
          bayNumber: it.bayNumber,
          level: it.level,
          palletPosition: it.palletPosition,
          locatorCode: it.locatorCode
        });
        return res.level === selectedLevel && (res.palletPosition || 'P1') === selectedPalletPos;
      });
      if (match) return match;
    }
    if (slotData.item) {
      const res = resolveCanonicalCoordinate({
        zone: slotData.item.zone,
        bayNumber: slotData.item.bayNumber,
        level: slotData.item.level,
        palletPosition: slotData.item.palletPosition,
        locatorCode: slotData.item.locatorCode
      });
      if (res.level === selectedLevel && (res.palletPosition || 'P1') === selectedPalletPos) {
        return slotData.item;
      }
    }
    return null;
  }, [slotData, selectedLevel, selectedPalletPos]);

  if (!isOpen || !slotData) return null;

  const {
    sectorType,
    buildingName,
    facilityId,
    zoneName,
    locatorCode,
    bayOrGroupNumber,
    level,
    columnOrRailNumber,
    rowNumber,
    item,
    bayItems = []
  } = slotData;

  const handleCopyLocator = () => {
    navigator.clipboard.writeText(locatorCode);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  // Sector Theme Configuration
  const getSectorTheme = () => {
    switch (sectorType) {
      case 'RACK':
        return {
          icon: Layers,
          badgeBg: 'bg-blue-100 text-blue-800 border-blue-300',
          titleColor: 'text-blue-900',
          accentBg: 'bg-blue-600',
          sectorLabel: 'Selective Rack (แร็คสูง 4 ชั้น)'
        };
      case 'FLOOR_STAGING':
        return {
          icon: LayoutGrid,
          badgeBg: 'bg-amber-100 text-amber-900 border-amber-300',
          titleColor: 'text-amber-950',
          accentBg: 'bg-amber-500',
          sectorLabel: 'Floor Staging (ลานวางพื้น 1:1)'
        };
      case 'FLOW_RAIL':
        return {
          icon: GitCommit,
          badgeBg: 'bg-rose-100 text-rose-800 border-rose-300',
          titleColor: 'text-rose-950',
          accentBg: 'bg-rose-600',
          sectorLabel: 'Flow Rail (รางเลื่อนลูกกลิ้ง FIFO)'
        };
      case 'TENT':
        return {
          icon: Tent,
          badgeBg: 'bg-emerald-100 text-emerald-800 border-emerald-300',
          titleColor: 'text-emerald-950',
          accentBg: 'bg-emerald-600',
          sectorLabel: 'Outdoor Tent (เต็นท์จัดเก็บภายนอก)'
        };
      default:
        return {
          icon: Box,
          badgeBg: 'bg-slate-100 text-slate-800 border-slate-300',
          titleColor: 'text-slate-900',
          accentBg: 'bg-slate-800',
          sectorLabel: 'Storage Location'
        };
    }
  };

  const theme = getSectorTheme();
  const IconComponent = theme.icon;

  let activeLocatorCode = (locatorCode || '').trim();
  if (activeLocatorCode && sectorType === 'RACK') {
    const levelPattern = /-L\d+(?:-P[12])?$/i;
    const levelMatch = activeLocatorCode.match(levelPattern);
    
    if (levelMatch) {
      activeLocatorCode = activeLocatorCode.replace(levelPattern, `-L${selectedLevel}-${selectedPalletPos}`);
    } else {
      activeLocatorCode = `${activeLocatorCode}-L${selectedLevel}-${selectedPalletPos}`;
    }
  }

  // Extract numeric zone and bay for scanner callback
  const parseZoneAndBay = () => {
    let z: StorageZone = 'B';
    let b = 1;
    let l: ShelfLevel = (selectedLevel as ShelfLevel) || (level as ShelfLevel) || 1;
    let pPos: string = selectedPalletPos;

    if (activeLocatorCode.includes('-P2')) pPos = 'P2';
    else if (activeLocatorCode.includes('-P1')) pPos = 'P1';

    if (sectorType === 'RACK') {
      if (activeLocatorCode.includes('DY3T') || (facilityId && facilityId.includes('CY3')) || zoneName.includes('CY3')) {
        const cy3Match = activeLocatorCode.match(/DY3T-1\.0([1-4])-(?:([A-D]))?(\d+)(?:-L(\d))?(?:-P([12]))?/i);
        if (cy3Match) {
          const numCode = cy3Match[1];
          const letter = cy3Match[2] || (numCode === '1' ? 'A' : numCode === '2' ? 'B' : numCode === '3' ? 'C' : 'D');
          z = `CY3-${letter}` as StorageZone;
          b = parseInt(cy3Match[3], 10);
          if (cy3Match[4]) l = parseInt(cy3Match[4], 10) as ShelfLevel;
          if (cy3Match[5]) pPos = `P${cy3Match[5]}`;
        } else if (zoneName.includes('Row A') || zoneName.includes('1.01')) {
          z = 'CY3-A';
          b = typeof bayOrGroupNumber === 'number' ? bayOrGroupNumber : 1;
        } else if (zoneName.includes('Row B') || zoneName.includes('1.02')) {
          z = 'CY3-B';
          b = typeof bayOrGroupNumber === 'number' ? bayOrGroupNumber : 1;
        } else if (zoneName.includes('Row C') || zoneName.includes('1.03')) {
          z = 'CY3-C';
          b = typeof bayOrGroupNumber === 'number' ? bayOrGroupNumber : 1;
        } else if (zoneName.includes('Row D') || zoneName.includes('1.04')) {
          z = 'CY3-D';
          b = typeof bayOrGroupNumber === 'number' ? bayOrGroupNumber : 1;
        }
      } else {
        const match = activeLocatorCode.match(/([B-K])(\d+)(?:-L(\d))?(?:-P([12]))?/i);
        if (match) {
          z = match[1].toUpperCase() as StorageZone;
          b = parseInt(match[2], 10);
          if (match[3]) l = parseInt(match[3], 10) as ShelfLevel;
          if (match[4]) pPos = `P${match[4]}`;
        }
      }
    } else if (sectorType === 'FLOW_RAIL') {
      const match = activeLocatorCode.match(/R(\d+)-(\d+)/i);
      if (match) {
        z = `R${parseInt(match[1], 10)}` as StorageZone;
        b = parseInt(match[2], 10);
      }
    } else if (sectorType === 'TENT' || activeLocatorCode.includes('DA5T')) {
      const match = activeLocatorCode.match(/DA5T-([1-4])[-.]?(?:0?([1-7]))?[-_]?(?:R([1-4]))?[-_]?(?:C?0?([1-7]))?/i);
      if (match) {
        z = `T${match[1]}` as StorageZone;
        b = match[4] ? parseInt(match[4], 10) : parseInt(match[2] || '1', 10);
        if (match[3]) l = parseInt(match[3], 10) as ShelfLevel;
      }
    } else if (sectorType === 'FLOOR_STAGING' || activeLocatorCode.includes('DA4D-1')) {
      const match = activeLocatorCode.match(/X([1-8])[-_]?(?:R([1-6]))?[-_]?(?:C0?([1-9]|1[0-2]))?/i);
      if (match) {
        z = `X${match[1]}` as StorageZone;
        b = match[2] ? parseInt(match[2], 10) : (typeof bayOrGroupNumber === 'number' ? bayOrGroupNumber : 1);
        if (match[3]) l = parseInt(match[3], 10) as ShelfLevel;
      }
    }

    return { zone: z, bay: b, level: l, palletPosition: pPos };
  };

  const parsed = parseZoneAndBay();

  const handleCopyActiveLocator = () => {
    navigator.clipboard.writeText(activeLocatorCode);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-2.5 sm:p-4 bg-slate-900/60 dark:bg-slate-950/85 backdrop-blur-xs animate-fadeIn">
      {/* POPUP CONTAINER - Visible Frame, Compact Max-Height, No Overflow Spilling */}
      <div className="bg-white dark:bg-slate-900 border-2 border-slate-200 dark:border-slate-700 rounded-2xl max-w-md w-full shadow-2xl overflow-hidden flex flex-col max-h-[92dvh] text-slate-900 dark:text-slate-100 animate-scaleUp">
        
        {/* MODAL HEADER */}
        <div className="bg-slate-50 dark:bg-slate-950 px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <div className={`p-1.5 rounded-lg shrink-0 ${
              currentItem ? 'bg-blue-50 dark:bg-blue-500/20 text-blue-600 dark:text-blue-400 border border-blue-200 dark:border-blue-500/30' : 'bg-emerald-50 dark:bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-500/30'
            }`}>
              <IconComponent className="w-4 h-4" />
            </div>
            <div>
              <div className="flex items-center gap-1.5">
                <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400">
                  {zoneName}
                </span>
                <span className="text-[10px] text-slate-400 dark:text-slate-500">•</span>
                <span className="text-[10px] font-bold text-slate-600 dark:text-slate-300">
                  {theme.sectorLabel}
                </span>
              </div>
              <div className="flex items-center gap-1.5 pt-0.5">
                <h3 className="text-base font-black font-mono tracking-tight text-slate-900 dark:text-white">
                  {activeLocatorCode}
                </h3>
                <button
                  onClick={handleCopyActiveLocator}
                  className="p-1 rounded bg-slate-200 hover:bg-slate-300 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors"
                  title="คัดลอกรหัสตำแหน่ง"
                >
                  {copied ? <Check className="w-3 h-3 text-emerald-600 dark:text-emerald-400" /> : <Copy className="w-3 h-3" />}
                </button>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {currentItem && onEditItem && (
              <button
                type="button"
                onClick={() => {
                  onEditItem(currentItem);
                  onClose();
                }}
                className="h-7 px-2.5 rounded-lg bg-amber-500 hover:bg-amber-600 text-white font-bold text-[11px] flex items-center gap-1 shadow-xs transition-colors shrink-0"
                title={isEn ? 'Edit received stock details' : 'แก้ไขข้อมูลรับเข้าเดิม'}
              >
                <Pencil className="w-3 h-3" />
                <span>{isEn ? 'Edit' : 'แก้ไข'}</span>
              </button>
            )}

            <button
              onClick={onClose}
              className="w-7 h-7 rounded-lg bg-slate-200 hover:bg-slate-300 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white flex items-center justify-center transition-colors shrink-0"
              title="ปิดหน้าต่าง"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* MULTI-LEVEL RACK & PALLET POSITION SELECTOR */}
        {sectorType === 'RACK' && (
          <div className="bg-slate-50/80 dark:bg-slate-950/80 px-3 py-2 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs shrink-0">
            {/* Level Selector */}
            <div className="flex items-center gap-1.5">
              <span className="text-slate-500 dark:text-slate-400 font-bold text-[11px] flex items-center gap-1">
                <Layers className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
                <span>ระดับชั้น:</span>
              </span>
              <div className="flex items-center gap-1">
                {([4, 3, 2, 1] as ShelfLevel[]).map((lvl) => {
                  const isSelected = selectedLevel === lvl;
                  const hasItemAtLvl = bayItems.some(it => {
                    const res = resolveCanonicalCoordinate({
                      zone: it.zone,
                      bayNumber: it.bayNumber,
                      level: it.level,
                      palletPosition: it.palletPosition,
                      locatorCode: it.locatorCode
                    });
                    return res.level === lvl && (res.palletPosition || 'P1') === selectedPalletPos;
                  });

                  return (
                    <button
                      key={lvl}
                      onClick={() => setSelectedLevel(lvl)}
                      className={`h-6 px-2 rounded font-mono font-bold text-[11px] transition-all flex items-center gap-1 ${
                        isSelected
                          ? 'bg-blue-600 text-white shadow-xs ring-1 ring-blue-400'
                          : hasItemAtLvl
                          ? 'bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-200 border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700'
                          : 'bg-slate-100 dark:bg-slate-900 text-slate-500 border border-slate-200 dark:border-slate-800 hover:text-slate-800 dark:hover:text-slate-300'
                      }`}
                    >
                      <span>L{lvl}</span>
                      <span className={`w-1.5 h-1.5 rounded-full ${hasItemAtLvl ? 'bg-amber-500 dark:bg-amber-400' : 'bg-slate-400 dark:bg-slate-600'}`} />
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Pallet Position Selector (P1 / P2) */}
            <div className="flex items-center gap-1.5">
              <span className="text-slate-500 dark:text-slate-400 font-bold text-[11px] flex items-center gap-1">
                <Box className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-400" />
                <span>ตำแหน่ง:</span>
              </span>
              <div className="flex items-center gap-1">
                {(['P1', 'P2'] as const).map((pos) => {
                  const isSelected = selectedPalletPos === pos;
                  const hasItemAtPos = bayItems.some(it => {
                    const res = resolveCanonicalCoordinate({
                      zone: it.zone,
                      bayNumber: it.bayNumber,
                      level: it.level,
                      palletPosition: it.palletPosition,
                      locatorCode: it.locatorCode
                    });
                    return res.level === selectedLevel && (res.palletPosition || 'P1') === pos;
                  });

                  return (
                    <button
                      key={pos}
                      onClick={() => setSelectedPalletPos(pos)}
                      className={`h-6 px-2.5 rounded font-mono font-bold text-[11px] transition-all flex items-center gap-1 ${
                        isSelected
                          ? 'bg-cyan-600 text-white shadow-xs ring-1 ring-cyan-400'
                          : hasItemAtPos
                          ? 'bg-white dark:bg-slate-800 text-cyan-700 dark:text-cyan-300 border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700'
                          : 'bg-slate-100 dark:bg-slate-900 text-slate-500 dark:text-slate-400 border border-slate-200 dark:border-slate-800 hover:text-slate-800 dark:hover:text-slate-200'
                      }`}
                      title={pos === 'P1' ? 'ตำแหน่งที่ 1 (ซ้าย)' : 'ตำแหน่งที่ 2 (ขวา)'}
                    >
                      <span>{pos}</span>
                      <span className={`w-1.5 h-1.5 rounded-full ${hasItemAtPos ? 'bg-cyan-500 dark:bg-cyan-400' : 'bg-slate-400 dark:bg-slate-600'}`} />
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* MODAL BODY (COMPACT & CLEAN DETAILS) */}
        <div className="p-3.5 overflow-y-auto space-y-3 text-xs flex-1">
          
          {/* OCCUPIED ITEM DETAILS */}
          {currentItem ? (() => {
            const itemStdCapacity = currentItem.stdQtyPerPallet || getModelStdCapacity(currentItem.modelHE);
            const itemCapEval = evaluatePalletCapacity(currentItem.quantity, itemStdCapacity);

            return (
              <div className="space-y-2.5">
                
                {/* Product Header Card */}
                <div className="p-3 bg-slate-50 dark:bg-slate-950/80 rounded-xl border border-blue-200 dark:border-blue-500/40 space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <span className="text-[10px] font-bold text-blue-600 dark:text-blue-400 block tracking-wider uppercase">MODEL / PART NO</span>
                      <h4 className="text-base font-black text-slate-900 dark:text-white font-mono truncate">
                        {currentItem.modelHE}
                      </h4>
                      <p className="text-[11px] text-slate-600 dark:text-slate-300 font-medium truncate mt-0.5">{currentItem.partName}</p>
                    </div>
                    <span className="text-xs font-black bg-blue-600 text-white px-2 py-0.5 rounded-lg shrink-0">
                      Line {currentItem.useLine || 'HE1'}
                    </span>
                  </div>

                  {/* PALLET CAPACITY CONTROL GAUGE */}
                  <div className="bg-white dark:bg-slate-900/90 p-2.5 rounded-lg border border-slate-200 dark:border-slate-800 space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-bold text-slate-600 dark:text-slate-300 flex items-center gap-1">
                        <Box className="w-3 h-3 text-cyan-600 dark:text-cyan-400" />
                        <span>ความจุพาเลท (Pallet Capacity):</span>
                      </span>
                      <span className={`px-2 py-0.5 rounded-full text-[10px] font-black border ${itemCapEval.badgeColor}`}>
                        {itemCapEval.label}
                      </span>
                    </div>

                    <div className="flex items-center justify-between text-[11px] font-mono">
                      <span className="text-slate-900 dark:text-white font-bold">
                        {currentItem.quantity.toLocaleString()} <span className="text-slate-500 dark:text-slate-400 font-normal">/ {itemStdCapacity} ชิ้น</span>
                      </span>
                      <span className="text-cyan-700 dark:text-cyan-300 font-bold">
                        {itemCapEval.capacityPercent}%
                      </span>
                    </div>

                    {/* Progress Bar */}
                    <div className="w-full bg-slate-200 dark:bg-slate-950 h-2 rounded-full overflow-hidden border border-slate-300 dark:border-slate-700/60">
                      <div
                        className={`h-full transition-all duration-300 ${
                          itemCapEval.status === 'OVER'
                            ? 'bg-amber-400'
                            : itemCapEval.status === 'FULL'
                            ? 'bg-emerald-400'
                            : 'bg-blue-400'
                        }`}
                        style={{ width: `${Math.min(100, itemCapEval.capacityPercent)}%` }}
                      />
                    </div>
                  </div>

                  {/* Grid Metrics */}
                  <div className="grid grid-cols-2 gap-2 pt-1 border-t border-slate-200 dark:border-slate-800">
                    <div className="bg-white dark:bg-slate-900 p-2 rounded-lg border border-slate-200 dark:border-slate-800">
                      <span className="text-[10px] text-slate-500 dark:text-slate-400 block">จำนวนจัดเก็บจริง:</span>
                      <span className="text-base font-black text-emerald-600 dark:text-emerald-400 font-mono">
                        {currentItem.quantity.toLocaleString()} <span className="text-xs font-normal text-slate-500 dark:text-slate-400">ชิ้น</span>
                      </span>
                    </div>

                    <div className="bg-white dark:bg-slate-900 p-2 rounded-lg border border-slate-200 dark:border-slate-800">
                      <span className="text-[10px] text-slate-500 dark:text-slate-400 block">{isEn ? 'Storage Aging:' : 'อายุจัดเก็บ (เฝ้าระวัง):'}</span>
                      <span className={`text-xs font-black flex items-center gap-1 mt-0.5 ${
                        currentItem.agingDays > 30 ? 'text-rose-600 dark:text-rose-400' : 'text-emerald-600 dark:text-emerald-400'
                      }`}>
                        <Clock className="w-3.5 h-3.5 shrink-0" />
                        <span>{currentItem.agingDays} วัน ({currentItem.agingStatus})</span>
                      </span>
                    </div>
                  </div>

                  {/* Storage Date */}
                  <div className="flex items-center justify-between text-[10.5px] text-slate-500 dark:text-slate-400 pt-0.5">
                    <span>วันที่รับเข้า:</span>
                    <span className="font-mono text-slate-800 dark:text-slate-200 font-bold">
                      {currentItem.storageInDate ? new Date(currentItem.storageInDate).toLocaleDateString('th-TH') : '-'}
                    </span>
                  </div>

                  {/* Remark note if any */}
                  {currentItem.remark && (
                    <div className="bg-amber-50 dark:bg-amber-950/40 p-2 rounded-lg border border-amber-200 dark:border-amber-500/30 text-amber-800 dark:text-amber-300 text-[11px]">
                      <strong>💡 หมายเหตุ:</strong> {currentItem.remark}
                    </div>
                  )}
                </div>
              </div>
            );
          })() : (
            /* EMPTY SLOT DETAILS */
            <div className="py-6 px-4 text-center bg-slate-50 dark:bg-slate-950/60 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2.5">
              <div className="w-10 h-10 mx-auto rounded-full bg-emerald-50 dark:bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
                <CheckCircle2 className="w-5 h-5" />
              </div>
              <div>
                <h4 className="text-xs font-black text-slate-900 dark:text-white">ตำแหน่งว่าง (พร้อมรับเข้าสินค้า)</h4>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  พิกัด <span className="font-mono font-bold text-amber-600 dark:text-amber-300">{activeLocatorCode}</span> พร้อมสำหรับจัดเก็บพาเลท
                </p>
              </div>

              <div className="pt-1">
                <button
                  type="button"
                  onClick={() => {
                    if (onOpenScanner) {
                      onOpenScanner(parsed.zone, parsed.bay, parsed.level, 'IN', activeLocatorCode, parsed.palletPosition, null);
                    }
                    onClose();
                  }}
                  className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white font-bold rounded-xl text-xs shadow-md inline-flex items-center gap-1.5 transition-all active:scale-95"
                >
                  <QrCode className="w-3.5 h-3.5" />
                  <span>สแกนรับสินค้าเข้าตำแหน่งนี้ (IN)</span>
                </button>
              </div>
            </div>
          )}
        </div>

        {/* MODAL FOOTER ACTIONS (CLEAN, COMPACT, NEVER HIDDEN) */}
        <div className="bg-slate-50 dark:bg-slate-950 p-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 text-xs shrink-0">
          {currentItem ? (
            <>
              <div className="flex items-center gap-1.5 flex-1">
                {onOpenScanner && (
                  <button
                    type="button"
                    onClick={() => {
                      onOpenScanner(parsed.zone, parsed.bay, parsed.level, 'OUT', activeLocatorCode, parsed.palletPosition, currentItem);
                      onClose();
                    }}
                    className="flex-1 h-9 bg-blue-600 hover:bg-blue-500 text-white font-bold rounded-lg shadow-xs flex items-center justify-center gap-1 transition-all"
                  >
                    <ArrowUpRight className="w-3.5 h-3.5" />
                    <span>เบิกออกพาเลทนี้ (OUT)</span>
                  </button>
                )}

                {onRelocateItem && (
                  <button
                    type="button"
                    onClick={() => {
                      onRelocateItem(currentItem);
                      onClose();
                    }}
                    className="flex-1 h-9 bg-purple-600 hover:bg-purple-500 text-white font-bold rounded-lg shadow-xs flex items-center justify-center gap-1 transition-all"
                  >
                    <ArrowRightLeft className="w-3.5 h-3.5" />
                    <span>ย้ายพิกัด</span>
                  </button>
                )}


              </div>

              <button
                type="button"
                onClick={onClose}
                className="h-9 px-3 bg-slate-200 hover:bg-slate-300 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white font-bold rounded-lg transition-colors shrink-0"
              >
                ปิด
              </button>
            </>
          ) : (
            <div className="w-full flex justify-end">
              <button
                type="button"
                onClick={onClose}
                className="h-9 px-4 bg-slate-200 hover:bg-slate-300 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 font-bold rounded-lg transition-colors"
              >
                ปิดหน้าต่าง
              </button>
            </div>
          )}
        </div>

      </div>
    </div>
  );
};
