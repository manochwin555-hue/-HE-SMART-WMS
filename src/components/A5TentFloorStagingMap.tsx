import React, { useState, useMemo } from 'react';
import { InventoryItem, MovementType, ShelfLevel, StorageZone, MovementLog } from '../types';
import { UnifiedSlotModal, UnifiedSlotData } from './UnifiedSlotModal';
import { SlotMiniStatsOverlay, MiniStatsSlotData } from './SlotMiniStatsOverlay';
import { A5CanopyTents3DView } from './zone-3d/A5CanopyTents3DView';
import { ZoneKpiFormalDashboard } from './ZoneKpiFormalDashboard';
import { useTranslation } from '../i18n/i18nContext';
import { LanguageToggle } from './common/LanguageToggle';
import { ThemeToggle } from './common/ThemeToggle';
import { useTabletViewport } from '../hooks/useTabletViewport';
import { parseA5TentLocator } from '../utils/a5TentLocatorParser';
import { matchesInventorySearch, summarizeSearchMatches } from '../utils/searchHighlight';
import { SearchMatchCountBadge, SlotSearchPinBadge } from './common/SearchHighlightBadge';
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
  Filter, 
  QrCode, 
  Layers, 
  ChevronRight, 
  Maximize2, 
  Minimize2, 
  Compass, 
  RefreshCw, 
  AlertTriangle, 
  CheckCircle2, 
  CheckSquare,
  Info, 
  Printer, 
  ArrowRightLeft, 
  Box, 
  Grid, 
  ZoomIn, 
  ZoomOut,
  Tent,
  ArrowUpRight,
  Flame,
  Clock,
  X,
  LayoutGrid,
  ArrowLeft
} from 'lucide-react';

interface A5TentFloorStagingMapProps {
  items: InventoryItem[];
  logs?: MovementLog[];
  searchQuery?: string;
  onUpdateSearchQuery?: (query: string) => void;
  onSelectSlot?: (tentId: string, groupNumber: number, rowCode: string, columnNumber: number) => void;
  onOpenScanner: (
    zone: StorageZone, 
    bay: number, 
    level: ShelfLevel, 
    mode: MovementType,
    locatorCode?: string,
    palletPosition?: string,
    item?: InventoryItem | null
  ) => void;
  onOpenBatchScanner?: (slots: SelectedLocatorSlot[], mode: MovementType, onBatchComplete?: () => void) => void;
  onRelocateItem?: (item: InventoryItem) => void;
  onEditItem?: (item: InventoryItem) => void;
  onNavigateToCampus?: () => void;
  initialTentNumber?: number; // 1, 2, 3, or 4
}

// 4 Tents configuration
interface TentConfig {
  number: number;
  name: string;
  codePrefix: string;
  signCode: string;
  description: string;
  hasRackA?: boolean;
}

const TENTS: TentConfig[] = [
  {
    number: 1,
    name: 'A5 Tent No. 1',
    codePrefix: 'DA5T-1',
    signCode: 'DA5T-1.01',
    description: 'เต็นท์ที่ 1 (ทิศตะวันตกเฉียงใต้) - โซนจัดเก็บวางพื้น 7 กลุ่ม (01-07) รวม 196 พาเลท'
  },
  {
    number: 2,
    name: 'A5 Tent No. 2',
    codePrefix: 'DA5T-2',
    signCode: 'DA5T-2.01',
    description: 'เต็นท์ที่ 2 (ทิศตะวันตกเฉียงเหนือ) - โซนจัดเก็บวางพื้น 7 กลุ่ม (01-07) รวม 196 พาเลท'
  },
  {
    number: 3,
    name: 'A5 Tent No. 3',
    codePrefix: 'DA5T-3',
    signCode: 'DA5T-3.01',
    description: 'เต็นท์ที่ 3 (ทิศตะวันออกเฉียงใต้) - โซนจัดเก็บวางพื้น 7 กลุ่ม (01-07) รวม 196 พาเลท'
  },
  {
    number: 4,
    name: 'A5 Tent No. 4',
    codePrefix: 'DA5T-4',
    signCode: 'DA5T-4.01',
    description: 'เต็นท์ที่ 4 (ทิศตะวันออกเฉียงเหนือ) - โซนจัดเก็บวางพื้น 7 กลุ่ม (01-07) + RACK A รวม 196 พาเลท',
    hasRackA: true
  }
];

const ROW_CODES = ['R1', 'R2', 'R3', 'R4']; // 4 rows per group
const COLUMN_NUMBERS = [7, 6, 5, 4, 3, 2, 1]; // 7 columns (depth 07 down to 01)
const GROUP_NUMBERS = [1, 2, 3, 4, 5, 6, 7]; // 7 groups per tent

export const A5TentFloorStagingMap: React.FC<A5TentFloorStagingMapProps> = ({
  items,
  logs,
  searchQuery = '',
  onUpdateSearchQuery,
  onSelectSlot,
  onOpenScanner,
  onOpenBatchScanner,
  onRelocateItem,
  onEditItem,
  onNavigateToCampus,
  initialTentNumber
}) => {
  const { t, language } = useTranslation();
  const isEn = language === 'en';
  const { sidebarMode } = useTabletViewport();
  const [selectedTent, setSelectedTent] = useState<number>(initialTentNumber || 1);

  React.useEffect(() => {
    if (initialTentNumber) {
      setSelectedTent(initialTentNumber);
      setViewMode('TENT_DETAIL');
    }
  }, [initialTentNumber]);
  const [viewMode, setViewMode] = useState<'3D_CANOPY_TENTS' | 'TENT_DETAIL'>('3D_CANOPY_TENTS');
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
  const [selectedSlotData, setSelectedSlotData] = useState<{
    tentNum: number;
    groupNum: number;
    rowCode: string;
    colNum: number;
    locator: string;
    item?: InventoryItem;
  } | null>(null);

  // Active single-click preview (inspect only, does NOT open transaction modal)
  const [activeSlotPreview, setActiveSlotPreview] = useState<{
    tentNum: number;
    groupNum: number;
    rowCode: string;
    colNum: number;
    locator: string;
    item?: InventoryItem;
  } | null>(null);

  // Hover state for SlotMiniStatsOverlay
  const [hoveredSlot, setHoveredSlot] = useState<{
    title: string;
    locatorCode: string;
    zoneName: string;
    positionLabel: string;
    item: InventoryItem | null;
    x: number;
    y: number;
  } | null>(null);

  // Sync external search query
  const activeSearch = localSearch;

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

  const handleToggleA5Slot = (tentNum: number, groupNum: number, rowCode: string, colNum: number, explicitItem?: InventoryItem | null) => {
    const rowNum = parseInt(rowCode.replace(/\D/g, ''), 10) || 1;
    const canonCandidate = `DA5T-${tentNum}-${String(groupNum).padStart(2, '0')}-R${rowNum}-C${String(colNum).padStart(2, '0')}`;
    const entry = resolveSlotEntry(
      {
        zone: `T${tentNum}` as StorageZone,
        bayNumber: colNum,
        level: rowNum as ShelfLevel,
        locatorCode: canonCandidate,
        item: explicitItem !== undefined ? explicitItem : undefined,
      },
      canonicalSlotMap
    );
    const { next, error } = toggleSlotInSelection(selectedSlots, entry, isEn);
    setSelectedSlots(next);
    setMultiSelectError(error || null);
  };

  const handleQuickSelectA5Group = (tentNum: number, groupNum: number) => {
    const entries: SelectedLocatorSlot[] = [];
    for (let row = 1; row <= 4; row++) {
      for (let col = 1; col <= 7; col++) {
        const canonCandidate = `DA5T-${tentNum}-${String(groupNum).padStart(2, '0')}-R${row}-C${String(col).padStart(2, '0')}`;
        entries.push(
          resolveSlotEntry(
            {
              zone: `T${tentNum}` as StorageZone,
              bayNumber: col,
              level: row as ShelfLevel,
              locatorCode: canonCandidate,
            },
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

  // Filter items in A5 Tent facility or matching DA5T locator
  const a5Items = useMemo(() => {
    return items.filter(it => 
      it.facilityId === 'FAC-A5-TENT' || 
      it.locatorCode.includes('DA5T') ||
      (it.zone && it.zone.startsWith('T'))
    );
  }, [items]);

  // Quick lookup map: "TENT-GROUP-ROW-COL" -> InventoryItem
  const slotMap = useMemo(() => {
    const map = new Map<string, InventoryItem>();
    
    a5Items.forEach(item => {
      const parsed = parseA5TentLocator(item.locatorCode, item);
      const key = `${parsed.tentNum}-${parsed.groupNum}-${parsed.rowCode}-${parsed.colNum}`;
      map.set(key, item);
    });

    return map;
  }, [a5Items]);

  const a5MatchSummary = useMemo(
    () => summarizeSearchMatches(a5Items, activeSearch),
    [a5Items, activeSearch]
  );

  const tentMatchCounts = useMemo(() => {
    const counts: Record<number, number> = { 1: 0, 2: 0, 3: 0, 4: 0 };
    if (!activeSearch.trim()) return counts;
    slotMap.forEach((item, key) => {
      if (matchesInventorySearch(item, activeSearch)) {
        const tentNum = parseInt(key.split('-')[0], 10);
        if (counts[tentNum] !== undefined) counts[tentNum] += 1;
      }
    });
    return counts;
  }, [slotMap, activeSearch]);

  // Calculate statistics
  const stats = useMemo(() => {
    const totalSlots = 4 * 7 * 4 * 7; // 784
    let occupied = 0;
    let agingCount = 0;
    const perTent = {
      1: { total: 196, occupied: 0, aging: 0 },
      2: { total: 196, occupied: 0, aging: 0 },
      3: { total: 196, occupied: 0, aging: 0 },
      4: { total: 196, occupied: 0, aging: 0 },
    };

    slotMap.forEach((item, key) => {
      occupied++;
      const [tStr] = key.split('-');
      const t = parseInt(tStr, 10) as 1 | 2 | 3 | 4;
      if (perTent[t]) {
        perTent[t].occupied++;
        if (item.agingDays > 30 || item.agingStatus === 'WARNING' || item.agingStatus === 'OVERDUE') {
          perTent[t].aging++;
          agingCount++;
        }
      }
    });

    return {
      totalCapacity: totalSlots,
      occupied,
      empty: totalSlots - occupied,
      occupancyRate: ((occupied / totalSlots) * 100).toFixed(1),
      agingCount,
      perTent
    };
  }, [slotMap]);

  // Check if slot matches search or filter
  const checkSlotMatch = (tentNum: number, groupNum: number, rowCode: string, colNum: number) => {
    const key = `${tentNum}-${groupNum}-${rowCode}-${colNum}`;
    const item = slotMap.get(key);
    const locator = `DA5T-${tentNum}-${String(groupNum).padStart(2, '0')}-${rowCode}-${String(colNum).padStart(2, '0')}`;

    // Filter check
    if (filterStatus === 'OCCUPIED' && !item) return { isVisible: false, isSearchHit: false, item };
    if (filterStatus === 'EMPTY' && item) return { isVisible: false, isSearchHit: false, item };
    if (filterStatus === 'AGING' && (!item || item.agingDays <= 30)) return { isVisible: false, isSearchHit: false, item };

    // Search check
    let isSearchHit = false;
    if (activeSearch.trim()) {
      const q = activeSearch.toLowerCase().trim();
      const matchesLoc = locator.toLowerCase().includes(q);
      isSearchHit = !!(matchesInventorySearch(item, activeSearch) || matchesLoc);
    }

    return { isVisible: true, isSearchHit, item, locator };
  };

  // Single click: update highlight / preview only (strictly DOES NOT open popup modal)
  const handleCellSingleClick = (tentNum: number, groupNum: number, rowCode: string, colNum: number) => {
    const key = `${tentNum}-${groupNum}-${rowCode}-${colNum}`;
    const item = slotMap.get(key);
    if (multiSelectMode) {
      handleToggleA5Slot(tentNum, groupNum, rowCode, colNum, item ?? null);
      return;
    }
    const locator = `DA5T-${tentNum}-${String(groupNum).padStart(2, '0')}-${rowCode}-C${String(colNum).padStart(2, '0')}`;

    setActiveSlotPreview({
      tentNum,
      groupNum,
      rowCode,
      colNum,
      locator,
      item
    });

    if (onSelectSlot) {
      onSelectSlot(`TENT_${tentNum}`, groupNum, rowCode, colNum);
    }
  };

  // Double click: explicitly confirms intention and opens transaction modal
  const handleCellDoubleClick = (tentNum: number, groupNum: number, rowCode: string, colNum: number) => {
    if (multiSelectMode) return;
    const key = `${tentNum}-${groupNum}-${rowCode}-${colNum}`;
    const item = slotMap.get(key);
    const locator = `DA5T-${tentNum}-${String(groupNum).padStart(2, '0')}-${rowCode}-C${String(colNum).padStart(2, '0')}`;

    setSelectedSlotData({
      tentNum,
      groupNum,
      rowCode,
      colNum,
      locator,
      item
    });
  };

  // Legacy fallback alias
  const handleCellClick = handleCellDoubleClick;

  const currentTentConfig = TENTS.find(t => t.number === selectedTent) || TENTS[0];

  return (
    <div className="w-full h-full flex flex-col min-h-0 space-y-1.5 overflow-hidden animate-fadeIn font-sans">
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
              <ArrowLeft className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
              <span className="hidden sm:inline">{isEn ? 'Zone A5 Tents (DA5T)' : 'โซน A5 เต็นท์ผ้าใบ (DA5T)'}</span>
              <span className="sm:hidden">{isEn ? 'A5 Tents' : 'A5 เต็นท์'}</span>
              <span className="px-1.5 py-0.2 rounded-full bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-600/30 dark:text-emerald-300 font-mono text-[10px] border dark:border-emerald-500/30">
                784P
              </span>
            </button>
          ) : (
            <div className="flex items-center gap-1.5 px-3 py-1.5 bg-slate-100 text-slate-800 dark:bg-slate-800/90 dark:text-slate-200 rounded-xl text-xs font-bold border border-slate-200 dark:border-slate-700/80 shadow-sm shrink-0">
              <span className="hidden sm:inline">{isEn ? 'Zone A5 Tents (DA5T)' : 'โซน A5 เต็นท์ผ้าใบ (DA5T)'}</span>
              <span className="sm:hidden">{isEn ? 'A5 Tents' : 'A5 เต็นท์'}</span>
              <span className="px-1.5 py-0.2 rounded-full bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-600/30 dark:text-emerald-300 font-mono text-[10px] border dark:border-emerald-500/30">
                784P
              </span>
            </div>
          )}
        </div>

        {/* ตรงกลาง: View Switcher + Tent Selector */}
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar py-0.5">
          {/* 1. View Switcher */}
          <div className="inline-flex items-center bg-slate-100 dark:bg-slate-950 p-0.5 rounded-xl border border-slate-200 dark:border-slate-800 text-xs font-bold shrink-0">
            <button
              onClick={() => setViewMode('3D_CANOPY_TENTS')}
              className={`px-3 py-1.5 rounded-lg flex items-center gap-1.5 transition-all whitespace-nowrap ${
                viewMode === '3D_CANOPY_TENTS'
                  ? 'bg-emerald-600 text-white shadow-md ring-1 ring-emerald-400/50'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/70 dark:text-slate-400 dark:hover:text-slate-200 dark:hover:bg-slate-900'
              }`}
              title={isEn ? 'Show 3D Canopy Tents (784P)' : 'แสดงโมเดล 3D เต็นท์ผ้าใบ (784P)'}
            >
              <Box className={`w-3.5 h-3.5 ${viewMode === '3D_CANOPY_TENTS' ? 'text-emerald-100' : 'text-emerald-600 dark:text-emerald-200'}`} />
              <span>{isEn ? '3D View' : '3D ผัง 3 มิติ'}</span>
            </button>
          </div>

          {/* 2. Sub-Zone Selector: Tent 1 - 4 */}
          <div className="inline-flex items-center bg-slate-100 dark:bg-slate-950 p-0.5 rounded-xl border border-slate-200 dark:border-slate-800 text-xs font-bold shrink-0">
            {TENTS.map((tent) => {
              const hitCount = tentMatchCounts[tent.number] || 0;
              const isActiveTent = viewMode === 'TENT_DETAIL' && selectedTent === tent.number;
              return (
                <button
                  key={tent.number}
                  onClick={() => {
                    setSelectedTent(tent.number);
                    setViewMode('TENT_DETAIL');
                  }}
                  className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
                    hitCount > 0
                      ? isActiveTent
                        ? 'bg-emerald-600 text-white font-black ring-2 ring-emerald-300 shadow-xs'
                        : 'bg-emerald-50 text-emerald-800 border border-emerald-400 dark:bg-emerald-950/80 dark:text-emerald-200 dark:border-emerald-500/60'
                      : isActiveTent
                      ? 'bg-emerald-600 text-white font-black shadow-xs'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/70 dark:text-slate-300 dark:hover:text-white dark:hover:bg-slate-800'
                  }`}
                >
                  <span>Tent {tent.number}</span>
                  {hitCount > 0 && (
                    <span className="px-1 py-0.2 rounded bg-emerald-400 text-slate-950 font-mono text-[9px] font-black leading-none">
                      {hitCount}
                    </span>
                  )}
                </button>
              );
            })}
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

      {/* MAIN CONTAINER: Layout on Top (flex-1) + Ultra-compact KPI Cards at Bottom (shrink-0) */}
      <div className="flex-1 min-h-0 flex flex-col gap-1.5 overflow-hidden">
        {/* TOP: 3D Twin or 2D Site / Tent Detail Plan */}
        <div className="flex-1 min-h-0 overflow-hidden bg-white dark:bg-slate-950 rounded-xl border border-slate-200 dark:border-slate-800">
          {/* VIEW 1: 3D CANOPY TENTS FULL VIEWPORT */}
          {viewMode === '3D_CANOPY_TENTS' && (
            <A5CanopyTents3DView
              items={items}
              searchQuery={activeSearch}
              selectedLocators={selectedLocatorList}
              multiSelectMode={multiSelectMode}
              onSelectSlot={(tent, grp, row, col) => {
                handleCellSingleClick(tent, grp, `R${row}`, col);
              }}
              onDoubleClickSlot={(tent, grp, row, col) => {
                handleCellDoubleClick(tent, grp, `R${row}`, col);
              }}
              onOpenScanner={onOpenScanner}
            />
          )}

      {/* ========================================================================= */}
      {/* VIEW 1: OVERVIEW OF ALL 4 TENTS (SITE LAYOUT MATCHING IMAGE 1)             */}
      {/* ========================================================================= */}
      {viewMode === 'OVERVIEW_4_TENTS' && (
        <div className="w-full h-full min-h-0 overflow-y-auto p-3 sm:p-4 bg-slate-50 dark:bg-transparent">
          {/* 4 Tents Grid Layout matching Image 1: Tent 2 (top-left), Tent 4 (top-right), Tent 1 (bottom-left), Tent 3 (bottom-right) */}
          <div className="relative p-6 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 max-w-5xl mx-auto shadow-sm dark:shadow-xl">
            {/* Forklift Way / Central Cross Aisle */}
            <div className="absolute inset-x-0 top-1/2 -translate-y-1/2 h-8 bg-slate-100/90 dark:bg-slate-800/80 flex items-center justify-center pointer-events-none border-y border-dashed border-slate-300 dark:border-slate-700">
              <span className="text-[10px] font-black tracking-widest text-slate-500 dark:text-slate-400 uppercase">
                {isEn ? '◂ FORKLIFT MAIN AISLE ▸' : '◂ ทางวิ่งโฟล์คลิฟต์หลัก / FORKLIFT MAIN AISLE ▸'}
              </span>
            </div>
            <div className="absolute inset-y-0 left-1/2 -translate-x-1/2 w-8 bg-slate-100/90 dark:bg-slate-800/80 flex items-center justify-center pointer-events-none border-x border-dashed border-slate-300 dark:border-slate-700">
              <span className="text-[10px] font-black tracking-widest text-slate-500 dark:text-slate-400 uppercase rotate-90 whitespace-nowrap">
                CROSS AISLE
              </span>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-8 relative z-10">
              {/* TOP LEFT: A5 Tent No. 2 */}
              <div
                onClick={() => {
                  setSelectedTent(2);
                  setViewMode('TENT_DETAIL');
                }}
                className="bg-amber-50/70 dark:bg-amber-50/10 hover:bg-amber-100/60 dark:hover:bg-amber-50/20 border-4 border-red-600 rounded-md p-4 transition-all cursor-pointer group shadow-md dark:shadow-lg hover:border-red-500 dark:hover:border-red-400 text-left relative overflow-hidden"
              >
                {/* 8 Structural Pillars on Top & 8 on Bottom (matching Blueprint Image 2) */}
                {[0, 14.3, 28.6, 42.9, 57.1, 71.4, 85.7, 100].map((pct, idx) => (
                  <React.Fragment key={`t2-pillar-${idx}`}>
                    <div 
                      className="absolute top-0 w-3 h-3 bg-slate-700 dark:bg-slate-800 border border-slate-400 -translate-x-1/2 z-20 shadow-xs" 
                      style={{ left: `${pct}%` }} 
                    />
                    <div 
                      className="absolute bottom-0 w-3 h-3 bg-slate-700 dark:bg-slate-800 border border-slate-400 -translate-x-1/2 z-20 shadow-xs" 
                      style={{ left: `${pct}%` }} 
                    />
                  </React.Fragment>
                ))}

                <div className="flex items-center justify-between mb-3 relative z-10">
                  <div className="px-4 py-1.5 bg-purple-200 text-purple-900 border-2 border-purple-400 rounded font-black text-sm shadow-sm group-hover:scale-105 transition-transform">
                    A5 Tent No. 2
                  </div>
                  <div className="px-3 py-1 bg-white dark:bg-slate-900 text-blue-700 dark:text-blue-400 border border-blue-500 font-mono text-xs font-black rounded shadow">
                    DA5T-2.01
                  </div>
                </div>

                {/* 7 Columns Miniature Representation */}
                <div className="relative grid grid-cols-7 gap-1.5 bg-amber-200/40 dark:bg-amber-200/30 p-2 rounded border border-amber-300/60 dark:border-amber-300/40 z-10">
                  {GROUP_NUMBERS.map(grp => (
                    <div key={grp} className="bg-amber-100/90 dark:bg-amber-100/80 hover:bg-amber-200 border border-amber-400/80 rounded py-3 text-center transition-colors">
                      <span className="text-[9px] font-black text-slate-800 block">0{grp}</span>
                      <span className="text-[8px] font-semibold text-slate-600">28P</span>
                    </div>
                  ))}
                  
                  {/* Center Blueprint Badge */}
                  <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                    <div className="px-3 py-0.5 bg-sky-50/95 border border-slate-700 text-slate-800 font-mono text-[10px] font-bold rounded shadow-sm">
                      (7 x 4) x 7 = 196 Pallet
                    </div>
                  </div>
                </div>

                <div className="mt-3 flex items-center justify-between text-xs text-slate-600 dark:text-slate-300 relative z-10">
                  <span>{t('legends.occupiedSlot')}: <strong className="text-slate-900 dark:text-white">{stats.perTent[2].occupied} / 196</strong> Pallets</span>
                  <span className="text-blue-600 dark:text-blue-400 group-hover:underline flex items-center space-x-1 font-bold">
                    <span>{t('common.details')}</span>
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  </span>
                </div>
              </div>

              {/* TOP RIGHT: A5 Tent No. 4 */}
              <div
                onClick={() => {
                  setSelectedTent(4);
                  setViewMode('TENT_DETAIL');
                }}
                className="bg-amber-50/70 dark:bg-amber-50/10 hover:bg-amber-100/60 dark:hover:bg-amber-50/20 border-4 border-red-600 rounded-md p-4 transition-all cursor-pointer group shadow-md dark:shadow-lg hover:border-red-500 dark:hover:border-red-400 text-left relative overflow-hidden"
              >
                {/* 8 Structural Pillars on Top & 8 on Bottom */}
                {[0, 14.3, 28.6, 42.9, 57.1, 71.4, 85.7, 100].map((pct, idx) => (
                  <React.Fragment key={`t4-pillar-${idx}`}>
                    <div 
                      className="absolute top-0 w-3 h-3 bg-slate-700 dark:bg-slate-800 border border-slate-400 -translate-x-1/2 z-20 shadow-xs" 
                      style={{ left: `${pct}%` }} 
                    />
                    <div 
                      className="absolute bottom-0 w-3 h-3 bg-slate-700 dark:bg-slate-800 border border-slate-400 -translate-x-1/2 z-20 shadow-xs" 
                      style={{ left: `${pct}%` }} 
                    />
                  </React.Fragment>
                ))}

                <div className="flex items-center justify-between mb-3 relative z-10">
                  <div className="px-3 py-1 bg-white dark:bg-slate-900 text-blue-700 dark:text-blue-400 border border-blue-500 font-mono text-xs font-black rounded shadow">
                    DA5T-4.01
                  </div>
                  <div className="px-4 py-1.5 bg-purple-200 text-purple-900 border-2 border-purple-400 rounded font-black text-sm shadow-sm group-hover:scale-105 transition-transform">
                    A5 Tent No. 4
                  </div>
                </div>

                {/* 7 Columns Miniature */}
                <div className="relative grid grid-cols-7 gap-1.5 bg-amber-200/40 dark:bg-amber-200/30 p-2 rounded border border-amber-300/60 dark:border-amber-300/40 z-10">
                  {GROUP_NUMBERS.map(grp => (
                    <div key={grp} className="bg-amber-100/90 dark:bg-amber-100/80 hover:bg-amber-200 border border-amber-400/80 rounded py-3 text-center transition-colors">
                      <span className="text-[9px] font-black text-slate-800 block">0{grp}</span>
                      <span className="text-[8px] font-semibold text-slate-600">28P</span>
                    </div>
                  ))}

                  {/* Center Blueprint Badge */}
                  <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                    <div className="px-3 py-0.5 bg-sky-50/95 border border-slate-700 text-slate-800 font-mono text-[10px] font-bold rounded shadow-sm">
                      (7 x 4) x 7 = 196 Pallet
                    </div>
                  </div>
                </div>

                <div className="mt-3 flex items-center justify-between text-xs text-slate-600 dark:text-slate-300 relative z-10">
                  <span>{t('legends.occupiedSlot')}: <strong className="text-slate-900 dark:text-white">{stats.perTent[4].occupied} / 196</strong> Pallets</span>
                  <span className="text-blue-600 dark:text-blue-400 group-hover:underline flex items-center space-x-1 font-bold">
                    <span>{t('common.details')}</span>
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  </span>
                </div>
              </div>

              {/* BOTTOM LEFT: A5 Tent No. 1 */}
              <div
                onClick={() => {
                  setSelectedTent(1);
                  setViewMode('TENT_DETAIL');
                }}
                className="bg-amber-50/70 dark:bg-amber-50/10 hover:bg-amber-100/60 dark:hover:bg-amber-50/20 border-4 border-red-600 rounded-md p-4 transition-all cursor-pointer group shadow-md dark:shadow-lg hover:border-red-500 dark:hover:border-red-400 text-left relative overflow-hidden"
              >
                {/* 8 Structural Pillars on Top & 8 on Bottom */}
                {[0, 14.3, 28.6, 42.9, 57.1, 71.4, 85.7, 100].map((pct, idx) => (
                  <React.Fragment key={`t1-pillar-${idx}`}>
                    <div 
                      className="absolute top-0 w-3 h-3 bg-slate-700 dark:bg-slate-800 border border-slate-400 -translate-x-1/2 z-20 shadow-xs" 
                      style={{ left: `${pct}%` }} 
                    />
                    <div 
                      className="absolute bottom-0 w-3 h-3 bg-slate-700 dark:bg-slate-800 border border-slate-400 -translate-x-1/2 z-20 shadow-xs" 
                      style={{ left: `${pct}%` }} 
                    />
                  </React.Fragment>
                ))}

                <div className="flex items-center justify-between mb-3 relative z-10">
                  <div className="px-4 py-1.5 bg-purple-200 text-purple-900 border-2 border-purple-400 rounded font-black text-sm shadow-sm group-hover:scale-105 transition-transform">
                    A5 Tent No. 1
                  </div>
                  <div className="px-3 py-1 bg-white dark:bg-slate-900 text-blue-700 dark:text-blue-400 border border-blue-500 font-mono text-xs font-black rounded shadow">
                    DA5T-1.01
                  </div>
                </div>

                {/* 7 Columns Miniature */}
                <div className="relative grid grid-cols-7 gap-1.5 bg-amber-200/40 dark:bg-amber-200/30 p-2 rounded border border-amber-300/60 dark:border-amber-300/40 z-10">
                  {GROUP_NUMBERS.map(grp => (
                    <div key={grp} className="bg-amber-100/90 dark:bg-amber-100/80 hover:bg-amber-200 border border-amber-400/80 rounded py-3 text-center transition-colors">
                      <span className="text-[9px] font-black text-slate-800 block">0{grp}</span>
                      <span className="text-[8px] font-semibold text-slate-600">28P</span>
                    </div>
                  ))}

                  {/* Center Blueprint Badge */}
                  <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                    <div className="px-3 py-0.5 bg-sky-50/95 border border-slate-700 text-slate-800 font-mono text-[10px] font-bold rounded shadow-sm">
                      (7 x 4) x 7 = 196 Pallet
                    </div>
                  </div>
                </div>

                <div className="mt-3 flex items-center justify-between text-xs text-slate-600 dark:text-slate-300 relative z-10">
                  <span>{t('legends.occupiedSlot')}: <strong className="text-slate-900 dark:text-white">{stats.perTent[1].occupied} / 196</strong> Pallets</span>
                  <span className="text-blue-600 dark:text-blue-400 group-hover:underline flex items-center space-x-1 font-bold">
                    <span>{t('common.details')}</span>
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  </span>
                </div>
              </div>

              {/* BOTTOM RIGHT: A5 Tent No. 3 */}
              <div
                onClick={() => {
                  setSelectedTent(3);
                  setViewMode('TENT_DETAIL');
                }}
                className="bg-amber-50/70 dark:bg-amber-50/10 hover:bg-amber-100/60 dark:hover:bg-amber-50/20 border-4 border-red-600 rounded-md p-4 transition-all cursor-pointer group shadow-md dark:shadow-lg hover:border-red-500 dark:hover:border-red-400 text-left relative overflow-hidden"
              >
                {/* 8 Structural Pillars on Top & 8 on Bottom */}
                {[0, 14.3, 28.6, 42.9, 57.1, 71.4, 85.7, 100].map((pct, idx) => (
                  <React.Fragment key={`t3-pillar-${idx}`}>
                    <div 
                      className="absolute top-0 w-3 h-3 bg-slate-700 dark:bg-slate-800 border border-slate-400 -translate-x-1/2 z-20 shadow-xs" 
                      style={{ left: `${pct}%` }} 
                    />
                    <div 
                      className="absolute bottom-0 w-3 h-3 bg-slate-700 dark:bg-slate-800 border border-slate-400 -translate-x-1/2 z-20 shadow-xs" 
                      style={{ left: `${pct}%` }} 
                    />
                  </React.Fragment>
                ))}

                <div className="flex items-center justify-between mb-3 relative z-10">
                  <div className="px-3 py-1 bg-white dark:bg-slate-900 text-blue-700 dark:text-blue-400 border border-blue-500 font-mono text-xs font-black rounded shadow">
                    DA5T-3.01
                  </div>
                  <div className="px-4 py-1.5 bg-purple-200 text-purple-900 border-2 border-purple-400 rounded font-black text-sm shadow-sm group-hover:scale-105 transition-transform">
                    A5 Tent No. 3
                  </div>
                </div>

                {/* 7 Columns Miniature */}
                <div className="relative grid grid-cols-7 gap-1.5 bg-amber-200/40 dark:bg-amber-200/30 p-2 rounded border border-amber-300/60 dark:border-amber-300/40 z-10">
                  {GROUP_NUMBERS.map(grp => (
                    <div key={grp} className="bg-amber-100/90 dark:bg-amber-100/80 hover:bg-amber-200 border border-amber-400/80 rounded py-3 text-center transition-colors">
                      <span className="text-[9px] font-black text-slate-800 block">0{grp}</span>
                      <span className="text-[8px] font-semibold text-slate-600">28P</span>
                    </div>
                  ))}

                  {/* Center Blueprint Badge */}
                  <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                    <div className="px-3 py-0.5 bg-sky-50/95 border border-slate-700 text-slate-800 font-mono text-[10px] font-bold rounded shadow-sm">
                      (7 x 4) x 7 = 196 Pallet
                    </div>
                  </div>
                </div>

                <div className="mt-3 flex items-center justify-between text-xs text-slate-600 dark:text-slate-300 relative z-10">
                  <span>{t('legends.occupiedSlot')}: <strong className="text-slate-900 dark:text-white">{stats.perTent[3].occupied} / 196</strong> Pallets</span>
                  <span className="text-blue-600 dark:text-blue-400 group-hover:underline flex items-center space-x-1 font-bold">
                    <span>{t('common.details')}</span>
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* VIEW 2: DETAILED TENT GRID VIEW (FULL HEIGHT RESPONSIVE 2D BLUEPRINT)      */}
      {/* ========================================================================= */}
      {viewMode === 'TENT_DETAIL' && (
        <div className="w-full h-full min-h-0 flex flex-col p-2 sm:p-2.5 overflow-hidden gap-1.5 bg-slate-50/60 dark:bg-transparent">
          {activeSearch.trim() && (
            <div className="flex items-center justify-between px-1 shrink-0">
              <span className="text-[11px] font-bold text-slate-700 dark:text-slate-300">
                {isEn ? `A5 Tent #${selectedTent} 2D Grid` : `ผัง 2D เต็นท์ A5 #${selectedTent}`}
              </span>
              <SearchMatchCountBadge
                query={activeSearch}
                slotCount={a5MatchSummary.slotCount}
                totalQty={a5MatchSummary.totalQty}
              />
            </div>
          )}
          {/* Interactive Blueprint Canvas - Flex to fill container */}
          <div className="bg-white dark:bg-[#080B10] rounded-xl p-2 sm:p-3 shadow-sm dark:shadow-md border border-slate-200 dark:border-slate-800 flex-1 flex flex-col min-h-0 overflow-auto text-left">
            <div className="min-w-[840px] flex-1 flex flex-col justify-between">
              {/* Group Headers */}
              <div className="flex items-center shrink-0 pb-1">
                {/* Column Y-Axis label placeholder */}
                <div className="w-14 sm:w-16 shrink-0 text-center">
                  <span className="text-[10px] sm:text-[11px] font-black text-slate-600 dark:text-slate-300 uppercase tracking-wider">Column</span>
                </div>

                {/* 7 Group Titles */}
                <div className="grid grid-cols-7 gap-1.5 sm:gap-2 flex-1">
                  {GROUP_NUMBERS.map((grp) => (
                    <div key={grp} className="text-center py-0.5 px-1 rounded bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800/80">
                      <span className="text-xs sm:text-sm font-black text-blue-700 dark:text-blue-400 tracking-tight block">
                        A5 Tent {selectedTent} -0{grp}
                      </span>
                      <span className="text-[9px] sm:text-[10px] font-mono text-slate-500 dark:text-slate-400 font-semibold block">
                        DA5T-{selectedTent}-0{grp}
                      </span>
                      {multiSelectMode && (
                        <button
                          type="button"
                          onClick={() => handleQuickSelectA5Group(selectedTent, grp)}
                          className="mt-1 px-1.5 py-0.5 rounded bg-emerald-600 hover:bg-emerald-500 text-white text-[9px] font-bold whitespace-nowrap shrink-0 transition-colors"
                          title={isEn ? `Select all 28 slots in Group 0${grp}` : `เลือกทั้งกลุ่ม 0${grp} (28 ช่อง)`}
                        >
                          {isEn ? `All G0${grp}` : `ทั้งกลุ่ม 0${grp}`}
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              {/* Main Grid: Rows 07 down to 01 (Flex-1 to utilize full vertical space) */}
              <div className="flex-1 flex flex-col justify-between py-1 border-t border-b border-slate-200 dark:border-slate-800 gap-1 min-h-0">
                {COLUMN_NUMBERS.map((colNum) => (
                  <div key={colNum} className="flex items-stretch flex-1 min-h-[38px] sm:min-h-[44px]">
                    {/* Y-Axis Label: 07, 06, 05 ... */}
                    <div className="w-14 sm:w-16 shrink-0 flex items-center justify-center">
                      <span className="font-mono text-xs sm:text-sm font-black text-slate-700 dark:text-slate-300 bg-slate-100 dark:bg-slate-900/80 px-2 py-1 rounded border border-slate-200 dark:border-slate-800">
                        {String(colNum).padStart(2, '0')}
                      </span>
                    </div>

                    {/* 7 Group Columns side-by-side */}
                    <div className="grid grid-cols-7 gap-1.5 sm:gap-2 flex-1 items-stretch">
                      {GROUP_NUMBERS.map((grpNum) => (
                        <div
                          key={grpNum}
                          className="grid grid-cols-4 gap-0.5 border border-slate-200 dark:border-slate-800/90 bg-slate-50 dark:bg-slate-950 p-0.5 shadow-xs rounded items-stretch"
                        >
                          {ROW_CODES.map((rowCode) => {
                            const { isVisible, isSearchHit, item, locator } = checkSlotMatch(
                              selectedTent,
                              grpNum,
                              rowCode,
                              colNum
                            );

                            const isSelected =
                              (activeSlotPreview &&
                               activeSlotPreview.tentNum === selectedTent &&
                               activeSlotPreview.groupNum === grpNum &&
                               activeSlotPreview.rowCode === rowCode &&
                               activeSlotPreview.colNum === colNum) ||
                              (selectedSlotData &&
                               selectedSlotData.tentNum === selectedTent &&
                               selectedSlotData.groupNum === grpNum &&
                               selectedSlotData.rowCode === rowCode &&
                               selectedSlotData.colNum === colNum);

                            const rowNum = parseInt(rowCode.replace(/\D/g, ''), 10) || 1;
                            const canonLocator = `DA5T-${selectedTent}-${String(grpNum).padStart(2, '0')}-R${rowNum}-C${String(colNum).padStart(2, '0')}`;
                            const isMultiSelected = selectedLocatorSet.has(canonLocator.toUpperCase());

                            // Standard Color Tokens
                            let cellBg = 'bg-white hover:bg-blue-50/50 border-slate-300 text-slate-600 hover:border-blue-400 dark:bg-[#0B1017] dark:hover:bg-[#151D2A] dark:border-[#273244] dark:text-slate-400 dark:hover:border-slate-500';

                            if (item) {
                              if (item.agingDays > 30 || item.agingStatus === 'OVERDUE') {
                                cellBg = 'bg-[#D9043E] border-[#FF1744] text-white shadow-xs font-bold';
                              } else if (item.agingDays > 14 || item.agingStatus === 'WARNING') {
                                cellBg = 'bg-[#FFF4CC] border-[#F59E0B] text-[#7C4A03] shadow-xs font-bold';
                              } else {
                                cellBg = 'bg-[#EAF4FF] border-[#60A5FA] text-[#0F172A] shadow-xs font-bold';
                              }
                            }

                            if (isMultiSelected) {
                              cellBg = 'bg-[#059669] border-[#34D399] text-white ring-2 ring-emerald-300 shadow-[0_0_10px_rgba(16,185,129,0.7)] z-20 scale-[1.03] font-bold';
                            } else if (isSelected) {
                              cellBg = 'bg-blue-600 ring-2 ring-blue-400 text-white animate-pulse';
                            } else if (isSearchHit) {
                              cellBg = 'bg-[#065F46] border-[#34D399] text-[#ECFDF5] ring-2 ring-[#6EE7B7] shadow-[0_0_12px_rgba(52,211,153,0.85)] z-20 scale-[1.03]';
                            } else if (activeSearch.trim() && item) {
                              cellBg += ' opacity-45';
                            }

                            return (
                              <button
                                key={rowCode}
                                id={`slot-tent${selectedTent}-g${grpNum}-${rowCode}-c${colNum}`}
                                onClick={() => handleCellSingleClick(selectedTent, grpNum, rowCode, colNum)}
                                onDoubleClick={(e) => {
                                  e.stopPropagation();
                                  handleCellDoubleClick(selectedTent, grpNum, rowCode, colNum);
                                }}
                                onMouseEnter={(e) => {
                                  setHoveredSlot({
                                    title: isEn
                                      ? `A5 Tent ${selectedTent} (Group ${String(grpNum).padStart(2, '0')}) - ${rowCode} Col ${String(colNum).padStart(2, '0')}`
                                      : `เต็นท์ A5 Tent ${selectedTent} (กลุ่ม ${String(grpNum).padStart(2, '0')}) - ${rowCode} เสา ${String(colNum).padStart(2, '0')}`,
                                    locatorCode: canonLocator,
                                    zoneName: isEn ? `A5 Tent Zone (DA5T-${selectedTent})` : `ลานเต็นท์ A5 (DA5T-${selectedTent})`,
                                    positionLabel: isEn
                                      ? `Group ${grpNum} • Row ${rowCode} • Slot ${colNum} of 7`
                                      : `กลุ่ม ${grpNum} • แถว ${rowCode} • ลำดับที่ ${colNum} จาก 7 ช่อง`,
                                    item: item || null,
                                    x: e.clientX,
                                    y: e.clientY
                                  });
                                }}
                                onMouseMove={(e) => {
                                  if (hoveredSlot) {
                                    setHoveredSlot(prev => prev ? { ...prev, x: e.clientX, y: e.clientY } : null);
                                  }
                                }}
                                onMouseLeave={() => setHoveredSlot(null)}
                                className={`w-full h-full min-h-[34px] sm:min-h-[40px] border rounded p-0.5 sm:p-1 flex flex-col justify-between items-center text-center transition-all cursor-pointer relative overflow-visible select-none active:scale-[0.98] ${cellBg} ${
                                  !isVisible ? 'opacity-20' : 'opacity-100'
                                }`}
                                title={`Locator: ${canonLocator}${item ? ` | ${item.modelHE} - ${item.partName}` : (isEn ? ' (Empty)' : ' (ว่าง)')}`}
                              >
                                {isMultiSelected && (
                                  <span className="absolute -top-1.5 -right-1.5 w-3.5 h-3.5 rounded-full bg-emerald-500 text-white text-[8px] font-black flex items-center justify-center shadow ring-1 ring-white z-30">
                                    ✓
                                  </span>
                                )}
                                {!isMultiSelected && isSearchHit && <SlotSearchPinBadge compact />}
                                <div className="w-full flex items-center justify-between text-[7px] sm:text-[8px] font-mono leading-none">
                                  <span className="font-black opacity-80">{rowCode}</span>
                                  {item && (
                                    <span className="text-[6.5px] sm:text-[7.5px] font-mono font-black bg-black/30 px-0.5 rounded leading-none">
                                      {item.useLine || '1P'}
                                    </span>
                                  )}
                                </div>

                                {item ? (
                                  <>
                                    <div className="w-full leading-tight truncate my-auto">
                                      <span className="text-[8px] sm:text-[9.5px] font-mono font-black tracking-tight truncate block drop-shadow-2xs">
                                        {item.modelHE}
                                      </span>
                                    </div>
                                    <div className="w-full text-center pt-0.5 border-t border-black/10 text-[7px] sm:text-[8px] font-mono font-black leading-none">
                                      {item.quantity}U
                                    </div>
                                  </>
                                ) : (
                                  <div className="my-auto flex items-center justify-center">
                                    <span className="text-[7.5px] sm:text-[8.5px] text-slate-400 font-sans font-medium">
                                      {isEn ? 'Free' : 'ว่าง'}
                                    </span>
                                  </div>
                                )}
                              </button>
                            );
                          })}
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>

              {/* Bottom Row Labels: R1, R2, R3, R4 underneath each group */}
              <div className="flex items-center shrink-0 pt-1">
                <div className="w-14 sm:w-16 shrink-0" />
                <div className="grid grid-cols-7 gap-1.5 sm:gap-2 flex-1">
                  {GROUP_NUMBERS.map((grpNum) => (
                    <div key={grpNum} className="grid grid-cols-4 text-center">
                      {ROW_CODES.map((rowCode) => (
                        <span key={rowCode} className="text-[9px] sm:text-[10px] font-bold text-slate-600 dark:text-slate-400">
                          {rowCode}
                        </span>
                      ))}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>

        {/* ACTIVE SLOT SELECTION PREVIEW (NO POPUP MODAL ON SINGLE CLICK) */}
        {activeSlotPreview && (
          <div className="shrink-0 bg-white/95 dark:bg-slate-900/95 border border-blue-300 dark:border-blue-500/50 rounded-xl px-3 py-1.5 flex items-center justify-between text-xs backdrop-blur-md shadow-md animate-fadeIn">
            <div className="flex items-center gap-2 min-w-0">
              <span className="w-2 h-2 rounded-full bg-blue-500 dark:bg-blue-400 animate-pulse shrink-0" />
              <span className="font-mono font-bold text-amber-700 dark:text-amber-300 shrink-0">{activeSlotPreview.locator}</span>
              <span className="text-slate-600 dark:text-slate-400 text-[11px] truncate">
                {activeSlotPreview.item
                  ? `${activeSlotPreview.item.modelHE} (${activeSlotPreview.item.quantity}U)`
                  : (isEn ? 'Empty slot, ready for IN' : 'ตำแหน่งว่าง พร้อมรับเข้า')}
              </span>
              <span className="hidden sm:inline text-[10px] text-blue-700 dark:text-blue-300/80 bg-blue-50 dark:bg-blue-950/60 px-2 py-0.5 rounded-full border border-blue-200 dark:border-blue-500/30">
                {isEn ? 'Double-click for IN/OUT/Move' : 'ดับเบิ้ลคลิก เพื่อทำรายการ (รับเข้า/เบิก/ย้าย)'}
              </span>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              {activeSlotPreview.item && onEditItem && (
                <button
                  type="button"
                  onClick={() => onEditItem(activeSlotPreview.item!)}
                  className="px-2.5 py-1 bg-amber-500 hover:bg-amber-600 text-white font-bold rounded-lg text-[11px] shadow-sm transition-all"
                >
                  {isEn ? 'Edit' : 'แก้ไข'}
                </button>
              )}
              <button
                type="button"
                onClick={() => handleCellDoubleClick(activeSlotPreview.tentNum, activeSlotPreview.groupNum, activeSlotPreview.rowCode, activeSlotPreview.colNum)}
                className="px-2.5 py-1 bg-blue-600 hover:bg-blue-500 text-white font-bold rounded-lg text-[11px] shadow-sm transition-all"
              >
                {isEn ? 'Open Action →' : 'ทำรายการ →'}
              </button>
              <button
                type="button"
                onClick={() => setActiveSlotPreview(null)}
                className="text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white text-xs px-1"
                title={isEn ? 'Close' : 'ปิด'}
              >
                ✕
              </button>
            </div>
          </div>
        )}

        {/* BOTTOM: Ultra-compact KPI Cards (ความจุ, รับเข้า-รับออก, Aging) */}
        <div className="shrink-0">
          <ZoneKpiFormalDashboard
            zoneKey="A5"
            items={items}
            logs={logs}
          />
        </div>
      </div>

      {/* FLOATING HOVER MINI-STATS OVERLAY REMOVED FOR CLEAN 2D VIEW */}

      {/* ========================================================================= */}
      {/* UNIFIED PALLET SLOT DETAILS MODAL                                         */}
      {/* ========================================================================= */}
      <UnifiedSlotModal
        isOpen={!!selectedSlotData}
        onClose={() => setSelectedSlotData(null)}
        slotData={selectedSlotData ? {
          sectorType: 'TENT',
          buildingName: isEn ? 'Zone A5 & Canopy Tents' : 'อาคาร A5 & ลานเต็นท์',
          facilityId: 'FAC-A5-OUTDOOR',
          zoneName: isEn
            ? `${TENTS.find(t => t.number === selectedSlotData.tentNum)?.name} - Group ${String(selectedSlotData.groupNum).padStart(2, '0')}`
            : `${TENTS.find(t => t.number === selectedSlotData.tentNum)?.name} - กลุ่ม ${String(selectedSlotData.groupNum).padStart(2, '0')}`,
          locatorCode: selectedSlotData.locator,
          bayOrGroupNumber: selectedSlotData.groupNum,
          rowNumber: parseInt(selectedSlotData.rowCode.replace('R', ''), 10) || 1,
          columnOrRailNumber: selectedSlotData.colNum,
          item: selectedSlotData.item || null,
          maxCapacityPallets: 1
        } : null}
        onOpenScanner={(zone, bay, level, mode, locatorCode, palletPos, item) => {
          if (selectedSlotData) {
            onOpenScanner(
              `T${selectedSlotData.tentNum}` as StorageZone, 
              selectedSlotData.groupNum, 
              parseInt(selectedSlotData.rowCode.replace('R', ''), 10) as ShelfLevel, 
              mode,
              locatorCode,
              palletPos,
              item
            );
          }
        }}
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
