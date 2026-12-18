import React, { useState, useMemo } from 'react';
import { InventoryItem, MovementType, ShelfLevel, StorageZone, MovementLog } from '../types';
import { UnifiedSlotModal, UnifiedSlotData } from './UnifiedSlotModal';
import { SlotMiniStatsOverlay, MiniStatsSlotData } from './SlotMiniStatsOverlay';
import { CY3FrontElevationView } from './CY3FrontElevationView';
import { MiniatureRackIcon } from './MiniatureRackIcon';
import { CY3OutdoorRack3DView } from './zone-3d/CY3OutdoorRack3DView';
import { ZoneKpiFormalDashboard } from './ZoneKpiFormalDashboard';
import { useTranslation } from '../i18n/i18nContext';
import { LanguageToggle } from './common/LanguageToggle';
import { ThemeToggle } from './common/ThemeToggle';
import { useTabletViewport } from '../hooks/useTabletViewport';
import { resolveCanonicalCoordinate } from '../utils/locatorUtils';
import { matchesInventorySearch } from '../utils/searchHighlight';
import { SlotSearchPinBadge } from './common/SearchHighlightBadge';
import {
  buildCanonicalSlotMap,
  canAddSlotToSelection,
  resolveSlotEntry,
  SelectedLocatorSlot,
  toggleSlotInSelection,
} from '../utils/multiLocatorHelper';
import { MultiSelectActionDock } from './common/MultiSelectActionDock';
import { 
  Building2, 
  Search, 
  QrCode, 
  Layers, 
  ChevronRight, 
  AlertTriangle, 
  CheckCircle2, 
  CheckSquare,
  Box, 
  Grid, 
  Clock,
  X,
  Truck,
  LayoutGrid,
  Info,
  ArrowLeft
} from 'lucide-react';

interface CY3TentRackMapProps {
  items: InventoryItem[];
  logs?: MovementLog[];
  searchQuery?: string;
  onUpdateSearchQuery?: (query: string) => void;
  onOpenScanner: (zone: StorageZone, bay: number, level: ShelfLevel, mode: MovementType, locatorCode?: string, palletPosition?: string, item?: InventoryItem | null) => void;
  onOpenBatchScanner?: (slots: SelectedLocatorSlot[], mode: MovementType, onBatchComplete?: () => void) => void;
  onRelocateItem?: (item: InventoryItem) => void;
  onEditItem?: (item: InventoryItem) => void;
  onNavigateToCampus?: () => void;
}

// 4 Rows configuration matching user reference diagram
interface CY3RowConfig {
  rowCode: 'A' | 'B' | 'C' | 'D';
  zoneId: string;
  locatorSign: string;
  description: string;
  totalBays: number; // 25 bays
  maxLevels: number; // 4 floors
  hasBottomRoad?: boolean;
}

const CY3_ROWS: CY3RowConfig[] = [
  {
    rowCode: 'A',
    zoneId: 'CY3-A',
    locatorSign: 'DY3T-1.01',
    description: 'แร็คแถว A (ทิศเหนือ) - 25 ช่องเสา x 4 ชั้น = 100 พาเลท',
    totalBays: 25,
    maxLevels: 4,
    hasBottomRoad: true // Forklift road between A and B
  },
  {
    rowCode: 'B',
    zoneId: 'CY3-B',
    locatorSign: 'DY3T-1.02',
    description: 'แร็คแถว B (ประกบแถว C) - 23 ช่องเสา x 4 ชั้น = 92 พาเลท',
    totalBays: 23,
    maxLevels: 4,
    hasBottomRoad: false // Back-to-back with C
  },
  {
    rowCode: 'C',
    zoneId: 'CY3-C',
    locatorSign: 'DY3T-1.03',
    description: 'แร็คแถว C (ประกบแถว B) - 23 ช่องเสา x 4 ชั้น = 92 พาเลท',
    totalBays: 23,
    maxLevels: 4,
    hasBottomRoad: true // Forklift road between C and D
  },
  {
    rowCode: 'D',
    zoneId: 'CY3-D',
    locatorSign: 'DY3T-1.04',
    description: 'แร็คแถว D (ทิศใต้) - 25 ช่องเสา x 4 ชั้น = 100 พาเลท',
    totalBays: 25,
    maxLevels: 4,
    hasBottomRoad: false
  }
];

export const CY3TentRackMap: React.FC<CY3TentRackMapProps> = ({
  items,
  logs,
  searchQuery = '',
  onUpdateSearchQuery,
  onOpenScanner,
  onOpenBatchScanner,
  onRelocateItem,
  onEditItem,
  onNavigateToCampus
}) => {
  const { language } = useTranslation();
  const isEn = language === 'en';
  const { sidebarMode } = useTabletViewport();
  const [viewMode, setViewMode] = useState<'3D_RACK' | 'FRONT'>('3D_RACK');
  const [floorFilter, setFloorFilter] = useState<'ALL' | 1 | 2 | 3 | 4>('ALL');
  const [filterStatus, setFilterStatus] = useState<'ALL' | 'OCCUPIED' | 'EMPTY' | 'AGING'>('ALL');
  const [localSearch, setLocalSearch] = useState<string>(searchQuery);
  const [multiSelectMode, setMultiSelectMode] = useState<boolean>(false);
  const [selectedSlots, setSelectedSlots] = useState<SelectedLocatorSlot[]>([]);
  const [multiSelectError, setMultiSelectError] = useState<string | null>(null);

  React.useEffect(() => {
    setLocalSearch(searchQuery || '');
  }, [searchQuery]);

  const handleSearchChange = (val: string) => {
    setLocalSearch(val);
    onUpdateSearchQuery?.(val);
  };

  const canonicalSlotMap = useMemo(() => buildCanonicalSlotMap(items), [items]);
  const selectedLocatorSet = useMemo(
    () => new Set(selectedSlots.map((s) => s.locatorCode.toUpperCase())),
    [selectedSlots]
  );
  const selectedLocatorList = useMemo(
    () => selectedSlots.map((s) => s.locatorCode),
    [selectedSlots]
  );

  const toggleMultiSelectMode = () => {
    if (multiSelectMode) {
      setMultiSelectMode(false);
      setSelectedSlots([]);
      setMultiSelectError(null);
    } else {
      setMultiSelectMode(true);
      setMultiSelectError(null);
    }
  };

  const handleToggleCy3Entry = (entry: SelectedLocatorSlot) => {
    const { next, error } = toggleSlotInSelection(selectedSlots, entry, isEn);
    setSelectedSlots(next);
    setMultiSelectError(error || null);
  };

  const handleQuickSelectCy3RowLevel = (rowCode: 'A' | 'B' | 'C' | 'D', level: ShelfLevel) => {
    const maxBays = rowCode === 'B' || rowCode === 'C' ? 23 : 25;
    const entries: SelectedLocatorSlot[] = [];
    for (let bay = 1; bay <= maxBays; bay++) {
      for (const pPos of ['P1', 'P2'] as const) {
        entries.push(
          resolveSlotEntry(
            { zone: `CY3-${rowCode}` as StorageZone, bayNumber: bay, level, palletPosition: pPos },
            canonicalSlotMap
          )
        );
      }
    }
    const allSelected = entries.every((e) => selectedLocatorSet.has(e.locatorCode.toUpperCase()));
    if (allSelected) {
      const removeSet = new Set(entries.map((e) => e.locatorCode.toUpperCase()));
      setSelectedSlots((prev) => prev.filter((s) => !removeSet.has(s.locatorCode.toUpperCase())));
      setMultiSelectError(null);
      return;
    }
    let working = [...selectedSlots];
    let lastErr: string | null = null;
    for (const cand of entries) {
      if (working.some((s) => s.locatorCode.toUpperCase() === cand.locatorCode.toUpperCase())) continue;
      const check = canAddSlotToSelection(working, cand, isEn);
      if (check.allowed) {
        working.push(cand);
      } else if (check.reason) {
        lastErr = check.reason;
      }
    }
    if (!multiSelectMode) setMultiSelectMode(true);
    setSelectedSlots(working);
    setMultiSelectError(lastErr);
  };
  const [isSyncing, setIsSyncing] = useState<boolean>(false);
  const [lastSyncTime, setLastSyncTime] = useState<string>(isEn ? 'Synced' : 'ซิงค์แล้ว');
  
  // UnifiedSlotModal Data
  const [selectedSlotModal, setSelectedSlotModal] = useState<UnifiedSlotData | null>(null);
  const [isSlotModalOpen, setIsSlotModalOpen] = useState<boolean>(false);

  // Hover Tooltip Overlay Data
  const [hoveredSlot, setHoveredSlot] = useState<MiniStatsSlotData | null>(null);

  const activeSearch = localSearch.trim().toLowerCase();

  // Filter items that belong to CY3 facility or have DY3T locators
  const cy3Items = useMemo(() => {
    return items.filter(it => 
      it && 
      typeof it.quantity === 'number' && 
      it.quantity > 0 &&
      (
        it.facilityId === 'FAC-CY3-TENT' || 
        (it.locatorCode && it.locatorCode.toUpperCase().includes('DY3T')) ||
        (typeof it.zone === 'string' && (it.zone.toUpperCase().startsWith('CY3') || it.zone.toUpperCase().startsWith('DY3T')))
      )
    );
  }, [items]);

  // Lookup map: `ROW-BAY-LEVEL` -> InventoryItem
  const slotMap = useMemo(() => {
    const map = new Map<string, InventoryItem>();
    cy3Items.forEach(it => {
      let rCode: 'A' | 'B' | 'C' | 'D' = 'A';
      const locUpper = (it.locatorCode || '').toUpperCase();
      const zoneUpper = (String(it.zone || '')).toUpperCase();

      if (locUpper.includes('DY3T-1.01')) rCode = 'A';
      else if (locUpper.includes('DY3T-1.02')) rCode = 'B';
      else if (locUpper.includes('DY3T-1.03')) rCode = 'C';
      else if (locUpper.includes('DY3T-1.04')) rCode = 'D';
      else if (zoneUpper === 'CY3-A' || zoneUpper === 'A') rCode = 'A';
      else if (zoneUpper === 'CY3-B' || zoneUpper === 'B') rCode = 'B';
      else if (zoneUpper === 'CY3-C' || zoneUpper === 'C') rCode = 'C';
      else if (zoneUpper === 'CY3-D' || zoneUpper === 'D') rCode = 'D';

      let bNum = it.bayNumber || 1;
      let lvl = it.level || 1;
      let pos = it.palletPosition || 'P1';

      // Parse locator if bay/level not explicitly in item
      const locMatch = locUpper.match(/DY3T-1\.0[1-4]-(?:[A-D])?0*(\d+)-L(\d)(?:-P([12]))?/i);
      if (locMatch) {
        bNum = parseInt(locMatch[1], 10);
        lvl = parseInt(locMatch[2], 10) as ShelfLevel;
        if (locMatch[3]) pos = `P${locMatch[3]}`;
      }

      map.set(`${rCode}-${bNum}-${lvl}-${pos}`, it);
    });
    return map;
  }, [cy3Items]);

  // Capacity metrics
  const metrics = useMemo(() => {
    const totalCapacity = 384; // (25 + 23 + 23 + 25) bays * 4 levels
    const totalOccupied = cy3Items.length;
    const utilizationRate = Math.min(100, Math.round((totalOccupied / totalCapacity) * 1000) / 10);
    const agingCount = cy3Items.filter(it => it.agingDays > 14).length;
    const overdueCount = cy3Items.filter(it => it.agingDays > 30).length;

    // Row metrics
    const rowStats = {
      A: cy3Items.filter(it => it.zone === 'CY3-A' || it.locatorCode.includes('DY3T-1.01')).length,
      B: cy3Items.filter(it => it.zone === 'CY3-B' || it.locatorCode.includes('DY3T-1.02')).length,
      C: cy3Items.filter(it => it.zone === 'CY3-C' || it.locatorCode.includes('DY3T-1.03')).length,
      D: cy3Items.filter(it => it.zone === 'CY3-D' || it.locatorCode.includes('DY3T-1.04')).length,
    };

    return {
      totalCapacity,
      totalOccupied,
      utilizationRate,
      agingCount,
      overdueCount,
      rowStats
    };
  }, [cy3Items]);

  const handleManualSync = () => {
    setIsSyncing(true);
    setTimeout(() => {
      setIsSyncing(false);
      const now = new Date();
      const timeStr = now.toLocaleTimeString(isEn ? 'en-US' : 'th-TH', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
      setLastSyncTime(isEn ? `Synced at ${timeStr}` : `ซิงค์เมื่อ ${timeStr}`);
    }, 500);
  };

  const getBayItems = (rowCode: 'A' | 'B' | 'C' | 'D', bayNum: number): InventoryItem[] => {
    const list: InventoryItem[] = [];
    for (let l = 1; l <= 4; l++) {
      ['P1', 'P2'].forEach(p => {
        const item = slotMap.get(`${rowCode}-${bayNum}-${l}-${p}`);
        if (item) list.push(item);
      });
    }
    return list;
  };

  const handleSlotClick = (
    rowCode: 'A' | 'B' | 'C' | 'D', 
    bayNum: number, 
    locatorSign: string, 
    targetLevel?: ShelfLevel,
    targetItem?: InventoryItem
  ) => {
    const bayItems = getBayItems(rowCode, bayNum);
    const lvl = targetLevel || (floorFilter !== 'ALL' ? floorFilter : 1);
    const pPos = targetItem?.palletPosition || 'P1';

    const resolved = resolveCanonicalCoordinate({
      zone: `CY3-${rowCode}`,
      bayNumber: bayNum,
      level: lvl,
      palletPosition: pPos,
      locatorCode: locatorSign.includes('DY3T-') && locatorSign.includes('-L') ? locatorSign : undefined
    });

    const locator = resolved.canonicalLocator;
    const item = targetItem || slotMap.get(locator) || slotMap.get(`${rowCode}-${bayNum}-${lvl}-${pPos}`) || null;

    if (multiSelectMode) {
      const entry = resolveSlotEntry(
        {
          zone: `CY3-${rowCode}` as StorageZone,
          bayNumber: bayNum,
          level: lvl as ShelfLevel,
          palletPosition: resolved.palletPosition || pPos,
          locatorCode: locator,
          item: item ?? undefined,
        },
        canonicalSlotMap
      );
      handleToggleCy3Entry(entry);
      return;
    }

    setSelectedSlotModal({
      sectorType: 'RACK',
      buildingName: 'CY3 Tent',
      facilityId: 'FAC-CY3-TENT',
      zoneName: `Row ${rowCode} (${locatorSign})`,
      locatorCode: locator,
      bayOrGroupNumber: bayNum,
      level: lvl,
      maxCapacityPallets: 4, // 4-tier rack
      item,
      bayItems
    });
    setIsSlotModalOpen(true);
  };

  const handleSlotMouseEnter = (
    e: React.MouseEvent,
    rowCode: 'A' | 'B' | 'C' | 'D',
    bayNum: number,
    locatorSign: string
  ) => {
    const bayItems = getBayItems(rowCode, bayNum);
    const formattedBay = `${rowCode}${bayNum}`;
    const defaultItem = bayItems[0] || null;

    setHoveredSlot({
      title: `CY3 Tent Row ${rowCode} Bay ${formattedBay}`,
      locatorCode: `${locatorSign}-${formattedBay}`,
      zoneName: isEn ? `CY3 Row ${rowCode} (${locatorSign})` : `CY3 แถว ${rowCode} (${locatorSign})`,
      positionLabel: isEn
        ? `Bay ${bayNum} (4-Tier Rack: ${bayItems.length}/4 Pallets)`
        : `ช่องเสาที่ ${bayNum} (แร็ค 4 ชั้น: จัดเก็บ ${bayItems.length}/4 พาเลท)`,
      item: defaultItem,
      items: bayItems,
      x: e.clientX,
      y: e.clientY
    });
  };

  const handleSlotMouseLeave = () => {
    setHoveredSlot(null);
  };

  return (
    <div className="flex flex-col h-full bg-slate-100 dark:bg-slate-950 text-slate-900 dark:text-slate-100 overflow-hidden select-none font-sans">
      
      {/* ========================================================================= */}
      {/* UNIFIED ENTERPRISE TOOLBAR: STANDARD ORDER ACROSS ALL ZONES                */}
      {/* ========================================================================= */}
      <header className="h-10 sm:h-11 border-b border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 px-2 sm:px-3.5 flex items-center justify-between gap-1.5 sm:gap-2.5 shrink-0 backdrop-blur-md z-30 text-slate-900 dark:text-slate-100 overflow-x-auto no-scrollbar">
        
        {/* ด้านซ้าย: ปุ่มย้อนกลับผังรวมและชื่อโซน */}
        <div className="flex items-center gap-1.5 shrink-0">
          {onNavigateToCampus ? (
            <button
              onClick={onNavigateToCampus}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 hover:text-slate-900 dark:bg-slate-800/90 dark:hover:bg-slate-700 dark:text-slate-300 dark:hover:text-white rounded-xl text-xs font-bold border border-slate-200 dark:border-slate-700/80 transition-all shadow-sm shrink-0 active:scale-95"
              title={isEn ? 'Back to Master Blueprint' : 'กลับสู่ผังรวมแคมปัส'}
            >
              <ArrowLeft className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400" />
              <span className="hidden sm:inline">{isEn ? 'Zone CY3 Outdoor Rack (DY3T)' : 'โซน CY3 แร็คกลางแจ้ง (DY3T)'}</span>
              <span className="sm:hidden">{isEn ? 'CY3 Rack' : 'CY3 แร็ค'}</span>
              <span className="px-1.5 py-0.2 rounded-full bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-600/30 dark:text-rose-300 font-mono text-[10px] border dark:border-rose-500/30">
                384P
              </span>
            </button>
          ) : (
            <div className="flex items-center gap-1.5 px-3 py-1.5 bg-slate-100 text-slate-800 dark:bg-slate-800/90 dark:text-slate-200 rounded-xl text-xs font-bold border border-slate-200 dark:border-slate-700/80 shadow-sm shrink-0">
              <span className="hidden sm:inline">{isEn ? 'Zone CY3 Outdoor Rack (DY3T)' : 'โซน CY3 แร็คกลางแจ้ง (DY3T)'}</span>
              <span className="sm:hidden">{isEn ? 'CY3 Rack' : 'CY3 แร็ค'}</span>
              <span className="px-1.5 py-0.2 rounded-full bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-600/30 dark:text-rose-300 font-mono text-[10px] border dark:border-rose-500/30">
                384P
              </span>
            </div>
          )}
        </div>

        {/* ตรงกลาง: View Switcher + Floor Level Selector */}
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar py-0.5">
          {/* 1. View Switcher */}
          <div className="inline-flex items-center bg-slate-100 dark:bg-slate-950 p-0.5 rounded-xl border border-slate-200 dark:border-slate-800 text-xs font-bold shrink-0">
            <button
              onClick={() => setViewMode('3D_RACK')}
              className={`px-3 py-1.5 rounded-lg flex items-center gap-1.5 transition-all whitespace-nowrap ${
                viewMode === '3D_RACK'
                  ? 'bg-rose-600 text-white shadow-md ring-1 ring-rose-400/50'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/70 dark:text-slate-400 dark:hover:text-slate-200 dark:hover:bg-slate-900'
              }`}
              title={isEn ? '3D Digital Twin 4-Tier Outdoor Rack (384P)' : '3D Digital Twin แร็ค 4 ชั้นกลางแจ้ง (384P)'}
            >
              <Box className={`w-3.5 h-3.5 ${viewMode === '3D_RACK' ? 'text-rose-100' : 'text-rose-600 dark:text-rose-200'}`} />
              <span>{isEn ? '3D View' : '3D ผัง 3 มิติ'}</span>
            </button>

            <button
              onClick={() => setViewMode('FRONT')}
              className={`px-3 py-1.5 rounded-lg flex items-center gap-1.5 transition-all whitespace-nowrap ${
                viewMode === 'FRONT'
                  ? 'bg-rose-600 text-white shadow-md ring-1 ring-rose-400/50'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/70 dark:text-slate-400 dark:hover:text-slate-200 dark:hover:bg-slate-900'
              }`}
              title={isEn ? 'Front Elevation View (L1-L4)' : 'มุมมองหน้าตรง แร็ค 4 ชั้น (L1-L4)'}
            >
              <Layers className={`w-3.5 h-3.5 ${viewMode === 'FRONT' ? 'text-rose-100' : 'text-rose-600 dark:text-rose-200'}`} />
              <span>{isEn ? 'Front View (L1-L4)' : 'หน้าตรง (L1-L4)'}</span>
            </button>
          </div>

          {/* 2. Sub-Zone Selector: L1 - L4 */}
          <div className="inline-flex items-center bg-slate-100 dark:bg-slate-950 p-0.5 rounded-xl border border-slate-200 dark:border-slate-800 text-xs font-bold shrink-0">
            {(['ALL', 1, 2, 3, 4] as const).map((lvl) => (
              <button
                key={lvl}
                onClick={() => setFloorFilter(lvl)}
                className={`px-2 py-1 rounded-lg text-xs font-bold transition-all whitespace-nowrap shrink-0 ${
                  floorFilter === lvl
                    ? 'bg-rose-600 text-white font-black shadow-xs'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/70 dark:text-slate-300 dark:hover:text-white dark:hover:bg-slate-800'
                }`}
                title={lvl === 'ALL'
                  ? (isEn ? 'Show all levels L1-L4' : 'แสดงทุกชั้น L1-L4')
                  : (isEn ? `Filter level L${lvl}` : `กรองเฉพาะชั้น L${lvl}`)}
              >
                {lvl === 'ALL' ? (isEn ? 'All Levels' : 'ทุกชั้น') : `L${lvl}`}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={toggleMultiSelectMode}
            className={`px-2.5 py-1.5 rounded-xl border text-xs font-bold flex items-center gap-1.5 transition-all whitespace-nowrap shrink-0 ${
              multiSelectMode
                ? 'bg-emerald-600 border-emerald-500 text-white shadow-sm ring-2 ring-emerald-400/40'
                : 'bg-slate-100 hover:bg-slate-200 border-slate-200 text-slate-700 dark:bg-slate-800 dark:hover:bg-slate-700 dark:border-slate-700 dark:text-slate-200'
            }`}
            title={isEn ? 'Select multiple locators for Batch IN/OUT/Transfer' : 'เลือกหลายพิกัดพร้อมกันสำหรับ รับเข้า/เบิก/ย้ายแบบกลุ่ม'}
          >
            <CheckSquare className="w-3.5 h-3.5" />
            <span>{isEn ? 'Multi-Select' : 'เลือกหลายพิกัด'}</span>
            {selectedSlots.length > 0 && (
              <span className="px-1.5 py-0.2 rounded-full bg-white/25 text-white font-mono text-[10px] font-black">
                {selectedSlots.length}
              </span>
            )}
          </button>
        </div>
        {/* ด้านขวา: กลุ่มค้นหาด่วน + สลับภาษา */}
        <div className="flex items-center gap-1.5 shrink-0">
          <div className="relative w-28 sm:w-44 lg:w-52 h-8">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              placeholder={isEn ? 'Search Model, Locator...' : 'ค้นหา Model, Locator...'}
              value={localSearch}
              onChange={(e) => handleSearchChange(e.target.value)}
              className="w-full h-8 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-xl pl-8 pr-7 text-xs text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-slate-500 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500/50 transition-colors shadow-inner"
            />
            {localSearch && (
              <button
                onClick={() => handleSearchChange('')}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-white"
                title={isEn ? 'Clear search' : 'ล้างคำค้นหา'}
              >
                ×
              </button>
            )}
          </div>
          {sidebarMode !== 'drawer' && (
            <>
              <ThemeToggle variant="compact" size="xs" />
              <LanguageToggle size="xs" />
            </>
          )}
        </div>
      </header>

      {/* ========================================================================= */}
      {/* 2. MAIN WAREHOUSE BLUEPRINT VIEWPORT (FULL SIZE MATCHING OTHER ZONES)      */}
      {/* ========================================================================= */}
      <div className="flex-1 min-h-0 flex flex-col gap-1.5 overflow-hidden p-1 sm:p-1.5">
        
        {/* TOP: 3D Twin or 2D Front / Top Plan */}
        <div className="flex-1 min-h-0 overflow-hidden bg-white dark:bg-slate-950 rounded-xl border border-slate-200 dark:border-slate-800 flex flex-col">
          {/* VIEW 1: 3D OUTDOOR 4-TIER RACK DIGITAL TWIN (DY3T 1.01-1.04: 400 PALLETS) */}
          {viewMode === '3D_RACK' && (
            <div className="w-full h-full min-h-0 flex flex-col overflow-hidden bg-slate-950">
              <CY3OutdoorRack3DView
                items={items}
                searchQuery={activeSearch}
                selectedLocators={selectedLocatorList}
                multiSelectMode={multiSelectMode}
                onSelectSlot={(row, bay, locator, level, item) => {
                  const locatorSign = row === 'A' ? 'DY3T-1.01' : row === 'B' ? 'DY3T-1.02' : row === 'C' ? 'DY3T-1.03' : 'DY3T-1.04';
                  handleSlotClick(row as any, bay, locator || locatorSign, level as any, item);
                }}
                onOpenScanner={onOpenScanner}
              />
            </div>
          )}

          {/* ========================================================================= */}
          {/* VIEW 1: FRONT ELEVATION VIEW (DEFAULT)                                     */}
          {/* ========================================================================= */}
          {viewMode === 'FRONT' && (
            <CY3FrontElevationView
              items={cy3Items}
              searchQuery={activeSearch}
              floorFilter={floorFilter}
              filterStatus={filterStatus}
              multiSelectMode={multiSelectMode}
              selectedLocatorSet={selectedLocatorSet}
              onQuickSelectRowLevel={handleQuickSelectCy3RowLevel}
              onSlotClick={handleSlotClick}
              onSlotHover={handleSlotMouseEnter}
              onSlotLeave={handleSlotMouseLeave}
              onOpenScanner={onOpenScanner}
            />
          )}

          {/* ========================================================================= */}
          {/* VIEW 2: TOP VIEW WITH TRUE STACKED SEGMENTED BLOCKS */}
          {viewMode === 'TOP' && (
            <div className="w-full h-full min-h-0 overflow-auto p-2 sm:p-3 bg-slate-50 dark:bg-slate-900/90">
              <div className="relative border-2 border-red-600 rounded-xl bg-white dark:bg-slate-900/95 shadow-lg dark:shadow-2xl p-3 sm:p-4 min-w-[860px]">
              
              {/* Dashed line accent along top as depicted in the reference diagram */}
              <div className="absolute top-2 left-4 right-4 border-t-2 border-dashed border-red-500/80 pointer-events-none" />

              <div className="space-y-2.5 pt-2">
                
                {/* LOOP THROUGH ROWS A, B, C, D */}
                {CY3_ROWS.map((row) => {
                  return (
                    <React.Fragment key={row.rowCode}>
                      
                      {/* SINGLE RACK ROW (A, B, C, or D) */}
                      <div className="flex items-center gap-1.5 sm:gap-2.5 w-full bg-slate-50 dark:bg-slate-950/70 p-1.5 sm:p-2 rounded-lg border border-slate-200 dark:border-slate-800/90 hover:border-slate-300 dark:hover:border-slate-700 transition-colors">
                        
                        {/* 1. LEFT HEADER: [ROW CODE BADGE] + Miniature 4-Tier Rack Icon + "X 4 Floor" */}
                        <div className="flex items-center gap-1.5 shrink-0 w-28 sm:w-36">
                          {/* Navy Square Badge */}
                          <div className="w-7 h-7 sm:w-8 sm:h-8 rounded bg-[#002060] border border-blue-400/60 flex items-center justify-center text-white font-black text-sm sm:text-base shadow-md shrink-0">
                            {row.rowCode}
                          </div>

                          {/* Miniature 4-Tier Rack Icon (Visual Cue) */}
                          <MiniatureRackIcon 
                            size="md"
                            levelsOccupied={Math.min(4, Math.ceil(metrics.rowStats[row.rowCode] / 25))}
                            className="shrink-0 hidden sm:inline-flex"
                          />

                          {/* "X 4 Floor" text exactly as in diagram */}
                          <div className="flex flex-col leading-tight">
                            <span className="font-black text-xs sm:text-sm text-slate-900 dark:text-slate-100 whitespace-nowrap">
                              X 4 Floor
                            </span>
                            <span className="text-[9px] font-mono text-slate-500 dark:text-slate-400">
                              {metrics.rowStats[row.rowCode]}/{row.totalBays * row.maxLevels}P
                            </span>
                          </div>
                        </div>

                        {/* 2. CENTER: BAY 1..25 ALIGNED GRID (Bays 24-25 empty on B & C) */}
                        <div className="flex-1 grid grid-cols-25 gap-1 min-w-[720px] overflow-x-auto py-1">
                          {Array.from({ length: row.totalBays }, (_, idx) => {
                            const bayNum = idx + 1;
                            const bayItems = getBayItems(row.rowCode, bayNum);
                            const bayOccupiedCount = bayItems.length; // 0 to 4
                            const isFull = bayOccupiedCount === 4;
                            const isEmpty = bayOccupiedCount === 0;

                            // Aging warning check
                            const hasAgingAlert = bayItems.some(it => it.agingDays > 14);
                            const hasOverdue = bayItems.some(it => it.agingDays > 30);

                            // Search match check
                            const isSearchMatch = Boolean(
                              activeSearch && (
                                bayItems.some(it => matchesInventorySearch(it, localSearch)) ||
                                `${row.rowCode}${bayNum}`.toLowerCase().includes(activeSearch) ||
                                row.locatorSign.toLowerCase().includes(activeSearch)
                              )
                            );

                            // Filter status logic
                            if (filterStatus === 'OCCUPIED' && isEmpty) return <div key={bayNum} className="opacity-20" />;
                            if (filterStatus === 'EMPTY' && !isEmpty) return <div key={bayNum} className="opacity-20" />;
                            if (filterStatus === 'AGING' && !hasAgingAlert) return <div key={bayNum} className="opacity-20" />;

                            return (
                              <div
                                key={bayNum}
                                onMouseEnter={(e) => handleSlotMouseEnter(e, row.rowCode, bayNum, row.locatorSign)}
                                onMouseLeave={handleSlotMouseLeave}
                                className={`relative overflow-visible h-20 sm:h-22 rounded-md border flex flex-col justify-between p-0.5 transition-all bg-white dark:bg-slate-950/80 ${
                                  isSearchMatch
                                    ? 'ring-2 ring-[#6EE7B7] bg-[#065F46]/60 border-[#34D399] shadow-[0_0_12px_rgba(52,211,153,0.8)] scale-105 z-10'
                                    : 'border-slate-300 dark:border-slate-700/80 hover:border-blue-500 dark:hover:border-blue-400'
                                }`}
                              >
                                {isSearchMatch && <SlotSearchPinBadge compact />}
                                {/* Bay Header Bar (Number 1 to 25) */}
                                <button
                                  type="button"
                                  onClick={() => handleSlotClick(row.rowCode, bayNum, row.locatorSign)}
                                  className={`w-full py-0.5 rounded-t text-center font-mono font-black text-[9.5px] sm:text-[10.5px] leading-none transition-colors ${
                                    isFull
                                      ? 'bg-blue-600 text-white'
                                      : bayOccupiedCount > 0
                                      ? 'bg-blue-100 text-blue-800 dark:bg-blue-900/60 dark:text-blue-200'
                                      : 'bg-slate-100 text-slate-600 border-b border-slate-200 dark:bg-[#0B1017] dark:text-[#667085] dark:border-[#273244]'
                                  }`}
                                  title={isEn ? `Click to inspect all 4 levels of Bay ${row.rowCode}${bayNum}` : `คลิกเพื่อตรวจสอบทั้ง 4 ชั้นของ Bay ${row.rowCode}${bayNum}`}
                                >
                                  {bayNum}
                                </button>

                                {/* 4 STACKED SEGMENTED BLOCKS (L4 on top down to L1 at bottom) */}
                                <div className="w-full flex flex-col gap-[1.5px] my-auto">
                                  {([4, 3, 2, 1] as const).map((lvl) => {
                                    const lvlItem = slotMap.get(`${row.rowCode}-${bayNum}-${lvl}`);
                                    const hasLvlItem = !!lvlItem;
                                    const isLvlFiltered = floorFilter !== 'ALL' && floorFilter !== lvl;
                                    const isLvlAging = lvlItem && lvlItem.agingDays > 14;
                                    const isLvlOverdue = lvlItem && lvlItem.agingDays > 30;

                                    return (
                                      <button
                                        key={lvl}
                                        type="button"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          handleSlotClick(row.rowCode, bayNum, row.locatorSign, lvl);
                                        }}
                                        className={`w-full h-3.5 sm:h-4 rounded-xs border text-[7px] sm:text-[7.5px] font-mono font-bold flex items-center justify-between px-1 transition-all transform active:scale-95 ${
                                          isLvlFiltered
                                            ? 'opacity-25 grayscale'
                                            : hasLvlItem
                                            ? isLvlOverdue
                                              ? 'bg-[#D9043E] border-[#FF1744] text-white animate-pulse'
                                              : isLvlAging
                                              ? 'bg-[#FFF4CC] border-[#F59E0B] text-[#7C4A03]'
                                              : 'bg-[#EAF4FF] border-[#60A5FA] text-[#0F172A]'
                                            : 'bg-slate-50 hover:bg-blue-50 border-slate-300 text-slate-500 dark:bg-[#0B1017] dark:hover:bg-[#111823] dark:border-[#273244] dark:text-[#667085]'
                                        }`}
                                        title={`${row.locatorSign}-${row.rowCode}${bayNum}-L${lvl}: ${hasLvlItem ? `${lvlItem.modelHE} (${lvlItem.quantity} ${isEn ? 'pcs' : 'ชิ้น'})` : (isEn ? 'Empty' : 'ว่าง')}`}
                                      >
                                        <span className="leading-none opacity-90">L{lvl}</span>
                                        <span className="leading-none font-black">
                                          {hasLvlItem ? (lvlItem.fullPallets ? `${lvlItem.fullPallets}P` : '✓') : '—'}
                                        </span>
                                      </button>
                                    );
                                  })}
                                </div>

                                {/* Aging Alert Dot on Bay */}
                                {hasAgingAlert && (
                                  <span className="absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full bg-rose-500 ring-1 ring-white animate-pulse" />
                                )}
                              </div>
                            );
                          })}
                        </div>

                        {/* 3. RIGHT LOCATOR BADGE: [DY3T-1.01 to 1.04] */}
                        <div className="shrink-0 w-20 sm:w-24 text-right">
                          <div className="bg-[#002060] border border-blue-400/60 text-white rounded-md px-1.5 sm:px-2 py-1 text-center shadow-md">
                            <span className="font-mono font-black text-[10px] sm:text-xs tracking-tight block">
                              {row.locatorSign}
                            </span>
                          </div>
                        </div>
                      </div>

                      {/* FORKLIFT DRIVEWAY / ROAD MARKING (Between A and B, and between C and D) */}
                      {row.hasBottomRoad && (
                        <div className="py-1 px-3 bg-amber-50/80 dark:bg-slate-950/80 border-y border-dashed border-amber-400/70 dark:border-amber-500/40 rounded flex items-center justify-between text-[9px] sm:text-[10px] font-mono text-amber-700 dark:text-amber-400/90 select-none">
                          <div className="flex items-center gap-1.5">
                            <Truck className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                            <span className="font-bold">
                              {isEn ? '⇋ Forklift Aisle (Width 4.0m) ⇋' : '⇋ ทางวิ่งรถยก Forklift Aisle (กว้าง 4.0 เมตร) ⇋'}
                            </span>
                          </div>
                          <div className="hidden sm:flex items-center gap-3 text-slate-500 dark:text-slate-400">
                            <span>{isEn ? 'Max Speed ≤ 10 km/h' : 'ความเร็วสูงสุด ≤ 10 km/h'}</span>
                            <span className="text-emerald-600 dark:text-emerald-400">&bull; {isEn ? 'Connected to CY3 Entrance' : 'เชื่อมต่อทางเข้าเต็นท์ CY3'}</span>
                          </div>
                        </div>
                      )}

                    </React.Fragment>
                  );
                })}

              </div>

              {/* Bottom Status Legend inside Red Container (Upgraded with Miniature 4-Tier Rack Icons) */}
              <div className="mt-3 pt-2.5 border-t border-red-500/30 flex items-center justify-between flex-wrap gap-3 text-[10px] sm:text-[11px] text-slate-600 dark:text-slate-300">
                <div className="flex items-center gap-4 flex-wrap">
                  {/* Empty 4-Tier */}
                  <div className="flex items-center gap-1.5">
                    <MiniatureRackIcon size="sm" levelsOccupied={0} />
                    <span>{isEn ? 'Empty (4/4)' : 'ว่างทั้ง 4 ชั้น (Empty 4/4)'}</span>
                  </div>

                  {/* Partial 2/4 */}
                  <div className="flex items-center gap-1.5">
                    <MiniatureRackIcon size="sm" levelsOccupied={2} />
                    <span>{isEn ? 'Partial (1-3 Levels)' : 'เก็บบางชั้น (1-3 ชั้น)'}</span>
                  </div>

                  {/* Full 4/4 */}
                  <div className="flex items-center gap-1.5">
                    <MiniatureRackIcon size="sm" levelsOccupied={4} />
                    <span>{isEn ? 'Full (4/4)' : 'เต็มทุกชั้น (Full 4/4)'}</span>
                  </div>

                  {/* Aging Alert */}
                  <div className="flex items-center gap-1.5">
                    <MiniatureRackIcon size="sm" levelStates={['OCCUPIED', 'AGING', 'OVERDUE', 'EMPTY']} />
                    <span className="text-amber-700 dark:text-amber-300 font-bold">
                      {isEn ? 'FIFO Aging Alert (>14d)' : 'เตือนค้างนาน FIFO/เฝ้าระวัง (>14 วัน)'}
                    </span>
                  </div>
                </div>

                <div className="font-mono text-slate-500 dark:text-slate-400">
                  {isEn ? 'DY3T-1.01 to 1.04 • Total 384 Pallet Slots' : 'DY3T-1.01 ถึง 1.04 • รวม 384 ช่องจัดวางพาเลท'}
                </div>
              </div>

            </div>
          </div>
          )}

        </div>

        {/* BOTTOM: Ultra-compact KPI Cards (ความจุ, รับเข้า-รับออก, Aging) */}
        <div className="shrink-0">
          <ZoneKpiFormalDashboard
            zoneKey="CY3"
            items={items}
            logs={logs}
          />
        </div>

      </div>

      {/* ========================================================================= */}
      {/* 5. MODALS & HOVER OVERLAYS                                                */}
      {/* ========================================================================= */}
      
      {/* Hover Mini Stats Overlay Removed in 2D View per user request */}

      {/* Unified Slot Modal for 4-Floor Inspection & Movement */}
      <UnifiedSlotModal
        isOpen={isSlotModalOpen}
        onClose={() => setIsSlotModalOpen(false)}
        slotData={selectedSlotModal}
        onOpenScanner={onOpenScanner}
        onRelocateItem={onRelocateItem}
        onEditItem={onEditItem}
      />

      <MultiSelectActionDock
        isActive={multiSelectMode}
        selectedSlots={selectedSlots}
        errorMessage={multiSelectError}
        onRemoveSlot={(code) => {
          setSelectedSlots((prev) => prev.filter((s) => s.locatorCode.toUpperCase() !== code.toUpperCase()));
          setMultiSelectError(null);
        }}
        onClearSelection={() => {
          setSelectedSlots([]);
          setMultiSelectError(null);
        }}
        onExitMultiSelect={() => {
          setMultiSelectMode(false);
          setSelectedSlots([]);
          setMultiSelectError(null);
        }}
        onTriggerBatchAction={(mode) => {
          onOpenBatchScanner?.(selectedSlots, mode, () => {
            setSelectedSlots([]);
            setMultiSelectMode(false);
            setMultiSelectError(null);
          });
        }}
      />

    </div>
  );
};
