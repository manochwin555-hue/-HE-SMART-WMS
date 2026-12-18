import React, { useState, useMemo } from 'react';
import { InventoryItem, MovementType, StorageZone, ShelfLevel, MovementLog } from '../types';

import { SlotMiniStatsOverlay, MiniStatsSlotData } from './SlotMiniStatsOverlay';
import { A4FloorStaging3DView } from './zone-3d/A4FloorStaging3DView';
import { ZoneKpiFormalDashboard } from './ZoneKpiFormalDashboard';
import { UnifiedSlotModal, UnifiedSlotData } from './UnifiedSlotModal';
import { useTranslation } from '../i18n/i18nContext';
import { LanguageToggle } from './common/LanguageToggle';
import { ThemeToggle } from './common/ThemeToggle';
import { useTabletViewport } from '../hooks/useTabletViewport';
import { resolveCanonicalCoordinate } from '../utils/locatorUtils';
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
  Box, 
  Search, 
  Layers, 
  MapPin, 
  QrCode, 
  ArrowLeftRight, 
  CheckCircle2, 
  CheckSquare,
  AlertTriangle, 
  Grid, 
  Filter, 
  ChevronRight, 
  Building2, 
  TrendingDown,
  Info,
  Maximize2,
  Minimize2,
  Clock,
  ChevronDown,
  X,
  ArrowLeft,
  ArrowRight,
  LayoutGrid
} from 'lucide-react';

interface DA4D1FloorStagingMapProps {
  items: InventoryItem[];
  logs?: MovementLog[];
  searchQuery?: string;
  onUpdateSearchQuery?: (query: string) => void;
  onOpenScanner?: (zone: StorageZone, bay: number, level: ShelfLevel, mode: MovementType, locatorCode?: string, palletPosition?: string, item?: InventoryItem) => void;
  onOpenBatchScanner?: (slots: SelectedLocatorSlot[], mode: MovementType, onBatchComplete?: () => void) => void;
  onRelocateItem?: (item: InventoryItem) => void;
  onEditItem?: (item: InventoryItem) => void;
  onNavigateToRack?: () => void;
  onNavigateToCampus?: () => void;
  onToggleFullscreen?: () => void;
  isDashboardFullscreen?: boolean;
}

// X Groups metadata definition according to Image 2 (MCS Heat Exchanger Inventory Layout)
// Bottom block: X1 to X4 (7 columns, 6 rows each = 42 slots x 4 = 168 Pallets)
// Top block: X5 to X8 (12 columns: X8 has 4 rows = 48P, X7-X5 have 6 rows = 72P each -> 48 + 72 + 72 + 72 = 264 Pallets)
// Total Capacity = 168 + 264 = 432 Pallets
export const DA4D1_GROUPS = [
  {
    id: 'X8',
    label: 'Group X8',
    rowCode: '1212',
    startRow: 43,
    endRow: 46,
    columns: 12,
    slotsPerGroup: 48,
    block: 'TOP',
    locatorPrefix: 'DA4D-1.01-X8'
  },
  {
    id: 'X7',
    label: 'Group X7',
    rowCode: '1211',
    startRow: 37,
    endRow: 42,
    columns: 12,
    slotsPerGroup: 72,
    block: 'TOP',
    locatorPrefix: 'DA4D-1.01-X7'
  },
  {
    id: 'X6',
    label: 'Group X6',
    rowCode: '1210',
    startRow: 31,
    endRow: 36,
    columns: 12,
    slotsPerGroup: 72,
    block: 'TOP',
    locatorPrefix: 'DA4D-1.01-X6'
  },
  {
    id: 'X5',
    label: 'Group X5',
    rowCode: '1209',
    startRow: 25,
    endRow: 30,
    columns: 12,
    slotsPerGroup: 72,
    block: 'TOP',
    locatorPrefix: 'DA4D-1.01-X5'
  },
  {
    id: 'X4',
    label: 'Group X4',
    rowCode: '1208',
    startRow: 19,
    endRow: 24,
    columns: 7,
    slotsPerGroup: 42,
    block: 'BOTTOM',
    locatorPrefix: 'DA4D-1.01-X4'
  },
  {
    id: 'X3',
    label: 'Group X3',
    rowCode: '1207',
    startRow: 13,
    endRow: 18,
    columns: 7,
    slotsPerGroup: 42,
    block: 'BOTTOM',
    locatorPrefix: 'DA4D-1.01-X3'
  },
  {
    id: 'X2',
    label: 'Group X2',
    rowCode: '1206',
    startRow: 7,
    endRow: 12,
    columns: 7,
    slotsPerGroup: 42,
    block: 'BOTTOM',
    locatorPrefix: 'DA4D-1.01-X2'
  },
  {
    id: 'X1',
    label: 'Group X1',
    rowCode: '1205',
    startRow: 1,
    endRow: 6,
    columns: 7,
    slotsPerGroup: 42,
    block: 'BOTTOM',
    locatorPrefix: 'DA4D-1.01-X1'
  }
];

export const DA4D1FloorStagingMap: React.FC<DA4D1FloorStagingMapProps> = ({
  items,
  logs,
  searchQuery = '',
  onUpdateSearchQuery,
  onOpenScanner,
  onOpenBatchScanner,
  onRelocateItem,
  onEditItem,
  onNavigateToRack,
  onNavigateToCampus,
  onToggleFullscreen,
  isDashboardFullscreen
}) => {
  const { t, language } = useTranslation();
  const isEn = language === 'en';
  const { sidebarMode } = useTabletViewport();
  const [viewMode, setViewMode] = useState<'3D' | '2D'>('3D');
  const [selectedGroupFilter, setSelectedGroupFilter] = useState<'ALL' | 'TOP' | 'BOTTOM' | string>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'OCCUPIED' | 'EMPTY' | 'AGING'>('ALL');
  const [isGroupDropdownOpen, setIsGroupDropdownOpen] = useState<boolean>(false);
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

  const handleMultiSelectLocator = (
    zone: StorageZone,
    bay: number,
    level: ShelfLevel,
    locatorCode: string,
    palletPosition?: string,
    item?: InventoryItem | null
  ) => {
    const entry = resolveSlotEntry(
      { zone, bayNumber: bay, level, palletPosition, locatorCode, item: item ?? undefined },
      canonicalSlotMap
    );
    const { next, error } = toggleSlotInSelection(selectedSlots, entry, isEn);
    setSelectedSlots(next);
    setMultiSelectError(error || null);
  };

  const handleQuickSelectFloorRow = (groupId: string, localRow: number, colsCount: number) => {
    const entries = Array.from({ length: colsCount }, (_, idx) => {
      const col = idx + 1;
      const loc = `DA4D-1.01-${groupId}-R${String(localRow).padStart(2, '0')}-C${String(col).padStart(2, '0')}`;
      return resolveSlotEntry(
        { zone: groupId as StorageZone, bayNumber: localRow, level: col as ShelfLevel, locatorCode: loc },
        canonicalSlotMap
      );
    });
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
  


  // Active single-click preview (2D matrix) and UnifiedSlotModal (3D single-click)
  const [selectedSlotModal, setSelectedSlotModal] = useState<UnifiedSlotData | null>(null);
  const [activeSlotPreview, setActiveSlotPreview] = useState<{
    groupId: string;
    rowNumber: number;
    colNumber: number;
    locatorCode: string;
    item: InventoryItem | null;
  } | null>(null);

  // Hover state for Mini-Stats Overlay
  const [hoveredSlot, setHoveredSlot] = useState<{
    groupId: string;
    rowNumber: number;
    colNumber: number;
    locatorCode: string;
    item: InventoryItem | null;
    x: number;
    y: number;
  } | null>(null);

  const activeSearch = localSearch;

  // Helper to find item at a specific row and column in DA4D-1
  const getItemAtSlot = (groupId: string, rowNum: number, colNum: number): InventoryItem | undefined => {
    const groupMeta = DA4D1_GROUPS.find(g => g.id === groupId);
    const localRow = groupMeta ? (rowNum - groupMeta.startRow + 1) : rowNum;

    const formattedCol = String(colNum).padStart(2, '0');
    const formattedGlobalRow = String(rowNum).padStart(2, '0');
    const formattedLocalRow = String(localRow).padStart(2, '0');

    const canonicalTarget = `DA4D-1.01-${groupId}-R${formattedLocalRow}-C${formattedCol}`;

    return items.find(it => {
      if (!it || typeof it.quantity !== 'number' || it.quantity <= 0) return false;

      // 1. Resolve item's canonical locator
      const res = resolveCanonicalCoordinate({
        locatorCode: it.locatorCode,
        zone: it.zone,
        bayNumber: it.bayNumber,
        level: it.level
      });

      if (res.canonicalLocator.toUpperCase() === canonicalTarget.toUpperCase()) {
        return true;
      }

      // 2. Direct locator code pattern matches
      const itLoc = (it.locatorCode || '').toUpperCase().trim();

      if (
        itLoc === `DA4D-1-R${rowNum}-${formattedCol}` ||
        itLoc === `DA4D-1-R${formattedGlobalRow}-${formattedCol}` ||
        itLoc === `DA4D-1.01-${groupId}-R${localRow}-C${formattedCol}` ||
        itLoc === `DA4D-1.01-${groupId}-R${formattedLocalRow}-C${formattedCol}` ||
        itLoc === `DA4D-1-${groupId}-${formattedCol}`
      ) {
        return true;
      }

      // 3. Match by zone (or group), bayNumber (localRow) and level (colNum)
      if ((it.zone === groupId || it.zone === `DA4D-1.${groupId}`) && it.bayNumber === localRow && (it.level === colNum || (!it.level && colNum === 1))) {
        return true;
      }

      return false;
    });
  };

  // Search filter helper
  const isMatchSearch = (item: InventoryItem | undefined, locator: string, groupId: string, rowNum: number) => {
    if (!activeSearch.trim()) return true;
    const q = activeSearch.toLowerCase().trim();
    if (matchesInventorySearch(item, activeSearch)) return true;
    if (locator.toLowerCase().includes(q)) return true;
    if (groupId.toLowerCase().includes(q)) return true;
    if (`r${rowNum}`.includes(q)) return true;
    if (!item) return false;
    return Boolean(item.remark && item.remark.toLowerCase().includes(q));
  };

  const floorMatchItems = useMemo(() => {
    return items.filter(it => {
      if (!it || typeof it.quantity !== 'number' || it.quantity <= 0) return false;
      const loc = (it.locatorCode || '').toUpperCase();
      return it.facilityId === 'FAC-A4-FLOOR' || loc.startsWith('DA4D-1') || /^X[1-8]$/.test(String(it.zone || '').toUpperCase());
    });
  }, [items]);

  const floorMatchSummary = useMemo(
    () => summarizeSearchMatches(floorMatchItems, activeSearch),
    [floorMatchItems, activeSearch]
  );

  // Calculate statistics for DA4D-1 (432 Pallet total capacity)
  const stats = useMemo(() => {
    const totalSlots = 432;
    let occupiedSlots = 0;
    let agingCount = 0;
    let totalQty = 0;

    DA4D1_GROUPS.forEach(g => {
      for (let r = g.startRow; r <= g.endRow; r++) {
        for (let c = 1; c <= g.columns; c++) {
          const it = getItemAtSlot(g.id, r, c);
          if (it) {
            occupiedSlots++;
            totalQty += it.quantity;
            if (it.agingDays > 30 || it.agingStatus === 'WARNING' || it.agingStatus === 'OVERDUE') {
              agingCount++;
            }
          }
        }
      }
    });

    return {
      totalSlots,
      occupiedSlots,
      emptySlots: totalSlots - occupiedSlots,
      utilizationRate: Math.round((occupiedSlots / totalSlots) * 100),
      agingCount,
      totalQty
    };
  }, [items]);

  // Filter groups
  const filteredGroups = DA4D1_GROUPS.filter(g => {
    if (selectedGroupFilter === 'ALL') return true;
    if (selectedGroupFilter === 'TOP') return g.block === 'TOP';
    if (selectedGroupFilter === 'BOTTOM') return g.block === 'BOTTOM';
    return g.id === selectedGroupFilter;
  });

  return (
    <div className="w-full h-full flex flex-col min-h-0 space-y-1.5 overflow-hidden font-sans">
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
              <ArrowLeft className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
              <span className="hidden sm:inline">{isEn ? 'Zone A4 Floor (DA4D-1)' : 'โซน A4 วางพื้น (DA4D-1)'}</span>
              <span className="sm:hidden">{isEn ? 'A4 Floor' : 'A4 วางพื้น'}</span>
              <span className="px-1.5 py-0.2 rounded-full bg-amber-100 text-amber-700 border-amber-200 dark:bg-amber-600/30 dark:text-amber-300 font-mono text-[10px] border dark:border-amber-500/30">
                432P
              </span>
            </button>
          ) : (
            <div className="flex items-center gap-1.5 px-3 py-1.5 bg-slate-100 text-slate-800 border-slate-200 dark:bg-slate-800/90 dark:text-slate-200 rounded-xl text-xs font-bold border dark:border-slate-700/80 shadow-sm shrink-0">
              <span className="hidden sm:inline">{isEn ? 'Zone A4 Floor (DA4D-1)' : 'โซน A4 วางพื้น (DA4D-1)'}</span>
              <span className="sm:hidden">{isEn ? 'A4 Floor' : 'A4 วางพื้น'}</span>
              <span className="px-1.5 py-0.2 rounded-full bg-amber-100 text-amber-700 border-amber-200 dark:bg-amber-600/30 dark:text-amber-300 font-mono text-[10px] border dark:border-amber-500/30">
                432P
              </span>
            </div>
          )}
        </div>

        {/* ตรงกลาง: View Switcher + Group Selector */}
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar py-0.5">
          {/* 1. View Switcher */}
          <div className="inline-flex items-center bg-slate-100 dark:bg-slate-950 p-0.5 rounded-xl border border-slate-200 dark:border-slate-800 text-xs font-bold shrink-0">
            <button
              onClick={() => setViewMode('3D')}
              className={`px-3 py-1.5 rounded-lg flex items-center gap-1.5 transition-all whitespace-nowrap ${
                viewMode === '3D'
                  ? 'bg-amber-600 text-white shadow-md ring-1 ring-amber-400/50'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-white dark:text-slate-400 dark:hover:text-slate-200 dark:hover:bg-slate-900'
              }`}
              title={isEn ? '3D Digital Twin View' : 'แสดงผัง 3 มิติ (3D Twin)'}
            >
              <Box className={`w-3.5 h-3.5 ${viewMode === '3D' ? 'text-amber-100' : 'text-amber-600 dark:text-amber-400'}`} />
              <span>{isEn ? '3D View' : 'ผัง 3 มิติ'}</span>
            </button>
            <button
              onClick={() => setViewMode('2D')}
              className={`px-3 py-1.5 rounded-lg flex items-center gap-1.5 transition-all whitespace-nowrap ${
                viewMode === '2D'
                  ? 'bg-amber-600 text-white shadow-md ring-1 ring-amber-400/50'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-white dark:text-slate-400 dark:hover:text-slate-200 dark:hover:bg-slate-900'
              }`}
              title={isEn ? '2D Top Floor Plan' : 'แสดงแปลนพื้น 2 มิติ (2D Matrix)'}
            >
              <Grid className={`w-3.5 h-3.5 ${viewMode === '2D' ? 'text-amber-100' : 'text-amber-600 dark:text-amber-400'}`} />
              <span>{isEn ? 'Top 2D Plan' : 'แปลนพื้น (Top 2D)'}</span>
            </button>
          </div>

          {/* 2. Sub-Zone Selector: X1-X8 */}
          <div className="inline-flex items-center bg-slate-100 dark:bg-slate-950 p-0.5 rounded-xl border border-slate-200 dark:border-slate-800 text-xs font-bold shrink-0">
            <button
              onClick={() => setSelectedGroupFilter('ALL')}
              className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-colors ${
                selectedGroupFilter === 'ALL'
                  ? 'bg-amber-500 text-slate-950 font-black shadow-xs'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-white dark:text-slate-300 dark:hover:text-white dark:hover:bg-slate-800'
              }`}
            >
              {t('common.all')} (X1-X8)
            </button>
            <button
              onClick={() => setSelectedGroupFilter('TOP')}
              className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-colors ${
                selectedGroupFilter === 'TOP'
                  ? 'bg-amber-500 text-slate-950 font-black shadow-xs'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-white dark:text-slate-300 dark:hover:text-white dark:hover:bg-slate-800'
              }`}
            >
              {isEn ? 'North (X5-X8)' : 'บน (X5-X8)'}
            </button>
            <button
              onClick={() => setSelectedGroupFilter('BOTTOM')}
              className={`px-2.5 py-1 rounded-lg text-xs font-bold transition-colors ${
                selectedGroupFilter === 'BOTTOM'
                  ? 'bg-amber-500 text-slate-950 font-black shadow-xs'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-white dark:text-slate-300 dark:hover:text-white dark:hover:bg-slate-800'
              }`}
            >
              {isEn ? 'South (X1-X4)' : 'ล่าง (X1-X4)'}
            </button>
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

        {/* ด้านขวา: Search + ThemeToggle + LanguageToggle + Fullscreen */}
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

          {/* ปุ่มขยายเต็มจอ */}
          {onToggleFullscreen && (
            <button
              onClick={onToggleFullscreen}
              className="h-8 w-8 rounded-xl bg-slate-100 hover:bg-slate-200 border border-slate-200 text-slate-600 hover:text-slate-900 dark:bg-slate-800 dark:hover:bg-slate-700 dark:border-slate-700 dark:text-slate-300 dark:hover:text-white flex items-center justify-center transition-all shadow-sm shrink-0"
              title={isDashboardFullscreen ? (isEn ? 'Exit Fullscreen' : 'ย่อหน้าจอ') : (isEn ? 'Fullscreen' : 'ขยายเต็มจอ')}
            >
              {isDashboardFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
            </button>
          )}
        </div>
      </header>

      {/* MAIN CONTAINER: Layout on Top (flex-1) + Ultra-compact KPI Cards at Bottom (shrink-0) */}
      <div className="flex-1 min-h-0 flex flex-col gap-1.5 overflow-hidden">
        {/* TOP: 3D Twin or 2D Matrix Floor Plan */}
        <div className="flex-1 min-h-0 overflow-hidden bg-white dark:bg-slate-950 rounded-xl border border-slate-200 dark:border-slate-800">
          {viewMode === '3D' && (
            <A4FloorStaging3DView
              items={items}
              searchQuery={activeSearch}
              selectedLocators={selectedLocatorList}
              multiSelectMode={multiSelectMode}
              onSelectSlot={(group, row, col, item) => {
                const rStr = String(row).padStart(2, '0');
                const cStr = String(col).padStart(2, '0');
                const loc = `DA4D-1.01-${group}-R${rStr}-C${cStr}`;
                if (multiSelectMode) {
                  handleMultiSelectLocator(group as StorageZone, row, col as ShelfLevel, loc, undefined, item);
                  return;
                }
                setSelectedSlotModal({
                  sectorType: 'FLOOR_STAGING',
                  buildingName: isEn ? 'Building A4 Floor (DA4D-1)' : 'อาคาร A4 วางพื้น (DA4D-1)',
                  facilityId: 'FAC-A4-FLOOR',
                  zoneName: isEn ? `Floor Staging ${group}` : `ลานวางพื้น ${group}`,
                  locatorCode: loc,
                  bayOrGroupNumber: group,
                  rowNumber: row,
                  columnOrRailNumber: col,
                  maxCapacityPallets: 1,
                  item: item || null
                });
              }}
              onSelectAnySlot={(type, locator, item) => {
                const resolved = resolveCanonicalCoordinate({ locatorCode: locator });
                if (multiSelectMode) {
                  handleMultiSelectLocator(
                    resolved.zone,
                    resolved.bayNumber,
                    resolved.level,
                    resolved.canonicalLocator,
                    resolved.palletPosition,
                    item
                  );
                  return;
                }
                if (type === 'RACK') {
                  const bayItems = items.filter(it => {
                    const r = resolveCanonicalCoordinate({
                      zone: it.zone,
                      bayNumber: it.bayNumber,
                      level: it.level,
                      palletPosition: it.palletPosition,
                      locatorCode: it.locatorCode
                    });
                    return r.zone === resolved.zone && r.bayNumber === resolved.bayNumber;
                  });
                  setSelectedSlotModal({
                    sectorType: 'RACK',
                    buildingName: isEn ? 'Building A4 Selective Rack' : 'อาคาร A4 Selective Rack',
                    facilityId: 'FAC-A4-RACK',
                    zoneName: isEn
                      ? `Row ${resolved.zone} · Bay ${String(resolved.bayNumber).padStart(2, '0')}`
                      : `แถว ${resolved.zone} · เสา ${String(resolved.bayNumber).padStart(2, '0')}`,
                    locatorCode: resolved.canonicalLocator,
                    bayOrGroupNumber: resolved.bayNumber,
                    level: resolved.level,
                    maxCapacityPallets: 8,
                    item: item || null,
                    bayItems
                  });
                } else {
                  setSelectedSlotModal({
                    sectorType: 'FLOOR_STAGING',
                    buildingName: isEn ? 'Building A4 Floor (DA4D-1)' : 'อาคาร A4 วางพื้น (DA4D-1)',
                    facilityId: 'FAC-A4-FLOOR',
                    zoneName: isEn ? `Floor Staging ${resolved.zone}` : `ลานวางพื้น ${resolved.zone}`,
                    locatorCode: resolved.canonicalLocator,
                    bayOrGroupNumber: resolved.zone,
                    rowNumber: resolved.bayNumber,
                    columnOrRailNumber: resolved.level,
                    maxCapacityPallets: 1,
                    item: item || null
                  });
                }
              }}
              onDoubleClickSlot={(group, row, col, item) => {
                if (multiSelectMode) return;
                const rStr = String(row).padStart(2, '0');
                const cStr = String(col).padStart(2, '0');
                const loc = `DA4D-1.01-${group}-R${rStr}-C${cStr}`;
                if (onOpenScanner) {
                  const zoneCode = `${group}` as StorageZone;
                  onOpenScanner(zoneCode, row, col, item ? 'OUT' : 'IN', loc, 'P1', item || null);
                }
              }}
              onOpenScanner={onOpenScanner}
              onNavigateToCampus={onNavigateToCampus}
            />
          )}

        {/* VIEW 3: 2D MATRIX (TOP TO BOTTOM: X8 down to X1) */}
        {viewMode === '2D' && (
          <div className="w-full h-full min-h-0 overflow-y-auto bg-slate-50 dark:bg-[#080B10] border border-slate-200 dark:border-slate-800 rounded-xl p-2.5 sm:p-3 shadow-xs space-y-3">
        
        {/* Top 12 Columns Indicator Header */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-1 pb-1.5 border-b border-slate-200 dark:border-slate-800">
          <div className="flex items-center space-x-2">
            <span className="w-2 h-2 rounded-full bg-blue-500" />
            <span className="text-[11px] font-black text-slate-800 dark:text-slate-200">
              DA4D-1 Staging Grid
            </span>
            <SearchMatchCountBadge
              query={activeSearch}
              slotCount={floorMatchSummary.slotCount}
              totalQty={floorMatchSummary.totalQty}
            />
          </div>
          <div className="flex items-center space-x-3 text-[10px] font-bold">
            <span className="flex items-center space-x-1 text-slate-600 dark:text-slate-400">
              <span className="w-2.5 h-2.5 bg-slate-100 dark:bg-[#0B1017] border border-slate-300 dark:border-[#273244] rounded-xs inline-block" />
              <span>{isEn ? 'Empty' : 'ว่าง'}</span>
            </span>
            <span className="flex items-center space-x-1 text-blue-700 dark:text-blue-300">
              <span className="w-2.5 h-2.5 bg-[#EAF4FF] border border-[#60A5FA] rounded-xs inline-block" />
              <span>{isEn ? 'Occupied' : 'จัดเก็บ'}</span>
            </span>
            <span className="flex items-center space-x-1 text-amber-700 dark:text-amber-300">
              <span className="w-2.5 h-2.5 bg-[#FFF4CC] border border-[#F59E0B] rounded-xs inline-block" />
              <span>{isEn ? 'Aging' : 'เฝ้าระวัง'}</span>
            </span>
            <span className="flex items-center space-x-1 text-rose-700 dark:text-rose-300">
              <span className="w-2.5 h-2.5 bg-[#D9043E] border border-[#FF1744] rounded-xs inline-block" />
              <span>{isEn ? 'Critical' : 'วิกฤต'}</span>
            </span>
          </div>
        </div>

        {/* Render Groups */}
        {filteredGroups.map(group => {
          const isTopBlock = group.block === 'TOP';
          const colsCount = group.columns; // 12 or 7
          const isSevenCols = colsCount === 7;

          return (
            <div 
              key={group.id}
              className="bg-white dark:bg-slate-900/90 p-2.5 sm:p-3 rounded-xl border border-slate-200 dark:border-slate-800 shadow-2xs space-y-2"
            >
              {/* Group Title Bar */}
              <div className="flex items-center justify-between">
                <div className="flex items-center space-x-2">
                  <span className="px-2 py-0.5 rounded text-[11px] font-black bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950 dark:text-blue-300 border dark:border-blue-800 font-mono">
                    {group.label} ({group.rowCode})
                  </span>
                  <span className="text-[10px] font-mono text-slate-500 dark:text-slate-400 font-bold">
                    Rows R{group.startRow} - R{group.endRow} • {colsCount} Cols ({group.slotsPerGroup} P)
                  </span>
                  {isSevenCols && (
                    <span className="text-[9px] font-mono font-bold text-amber-700 bg-amber-50 border-amber-200 dark:text-amber-400 dark:bg-amber-950/60 px-1.5 py-0.5 rounded border dark:border-amber-800/60 hidden sm:inline-block">
                      {isEn ? '7-Col Square Pallets (3D Aligned)' : '7 ช่องพาเลทจัตุรัส (ตรงตามผัง 3D)'}
                    </span>
                  )}
                </div>
                <span className="text-[9.5px] font-mono font-bold text-slate-500 dark:text-slate-400 bg-slate-100 dark:bg-slate-950 px-2 py-0.5 rounded border border-slate-200 dark:border-slate-800">
                  {group.locatorPrefix}
                </span>
              </div>

              {/* Column Numbers Header - Uniform 12-column alignment */}
              <div className="flex items-center pl-9.5 pr-0.5 text-center text-[9px] font-mono font-bold text-slate-500 dark:text-slate-400">
                <div className="flex-1 grid grid-cols-12 gap-1 sm:gap-1.5">
                  {Array.from({ length: colsCount }, (_, i) => {
                    const colNum = String(i + 1).padStart(2, '0');
                    return (
                      <div key={colNum} className="flex justify-center">
                        <span className="w-full py-0.5 bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-950 rounded dark:text-slate-300 border dark:border-slate-800/90 text-center">
                          {colNum}
                        </span>
                      </div>
                    );
                  })}
                  {/* For 7-column groups (X1-X4), fill the remaining 5 columns with open aisle indicator */}
                  {isSevenCols && (
                    <div className="col-span-5 flex items-center justify-center px-2 py-0.5 bg-slate-50 dark:bg-slate-950/60 border border-dashed border-slate-300 dark:border-slate-800 rounded text-[8.5px] font-mono text-slate-500">
                      <span>{isEn ? 'AGV / Forklift Aisle (5 Open Bays)' : 'ทางสัญจร AGV / Forklift (พื้นที่โล่ง 5 เสา)'}</span>
                    </div>
                  )}
                </div>
              </div>

              {/* Rows in this group (Ascending bottom-up: R1 at bottom, R6 at top) */}
              <div className="space-y-1 sm:space-y-1.5">
                {Array.from({ length: group.endRow - group.startRow + 1 }, (_, rowIdx) => {
                  const rowNum = group.endRow - rowIdx;
                  
                  return (
                    <div key={rowNum} className="flex items-center space-x-1.5">
                      {/* Row Label + Quick Select (Left) */}
                      <div className="flex items-center gap-1 shrink-0 self-stretch">
                        <div className="w-8 text-center font-mono font-black text-[10px] text-slate-700 bg-slate-100 border-slate-200 dark:text-slate-300 dark:bg-slate-950 py-1.5 rounded-md border dark:border-slate-800 flex items-center justify-center">
                          R{rowNum}
                        </div>
                        {multiSelectMode && (
                          <button
                            type="button"
                            onClick={() => handleQuickSelectFloorRow(group.id, rowNum - group.startRow + 1, colsCount)}
                            className="px-1.5 py-1 rounded bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/60 dark:hover:bg-emerald-900/70 border border-emerald-300 dark:border-emerald-600/50 text-emerald-700 dark:text-emerald-300 text-[8.5px] font-black whitespace-nowrap shrink-0"
                            title={isEn ? `Select whole row R${rowNum}` : `เลือกทั้งแถว R${rowNum}`}
                          >
                            {isEn ? 'Row' : 'แถว'}
                          </button>
                        )}
                      </div>

                      {/* Columns Grid - 12 Columns Master Track */}
                      <div className="flex-1 grid grid-cols-12 gap-1 sm:gap-1.5">
                        {Array.from({ length: colsCount }, (_, colIdx) => {
                          const colNum = colIdx + 1;
                          const localRow = rowNum - group.startRow + 1;
                          const formattedCol = String(colNum).padStart(2, '0');
                          const formattedLocalRow = String(localRow).padStart(2, '0');
                          const locatorCode = `DA4D-1.01-${group.id}-R${formattedLocalRow}-C${formattedCol}`;
                          const item = getItemAtSlot(group.id, rowNum, colNum);
                          const isMatch = isMatchSearch(item, locatorCode, group.id, rowNum);
                          const isStatusMatch = statusFilter === 'ALL' ||
                            (statusFilter === 'OCCUPIED' && !!item) ||
                            (statusFilter === 'EMPTY' && !item) ||
                            (statusFilter === 'AGING' && item && (item.agingDays > 30 || item.agingStatus === 'WARNING' || item.agingStatus === 'OVERDUE'));
                          const isSlotActive = isMatch && isStatusMatch;

                          const isExactItemMatch = Boolean(activeSearch.trim() && item && matchesInventorySearch(item, activeSearch));

                          // Highlight exact sample or critical/expired slots with pulse animation
                          const isDiagramRedSample = (rowNum === 8 && colNum === 6) || (item && (item.agingStatus === 'OVERDUE' || item.agingStatus === 'EXPIRED' || item.agingDays > 30 || item.remark?.includes('Red Sample')));

                          const isSelected = Boolean(
                            activeSlotPreview &&
                            activeSlotPreview.groupId === group.id &&
                            activeSlotPreview.rowNumber === rowNum &&
                            activeSlotPreview.colNumber === colNum
                          );
                          const isMultiSelected = selectedLocatorSet.has(locatorCode.toUpperCase());

                          return (
                            <div
                              key={colNum}
                              id={`slot-floor-r${rowNum}-c${colNum}`}
                              onClick={() => {
                                if (multiSelectMode) {
                                  handleMultiSelectLocator(group.id as StorageZone, localRow, colNum as ShelfLevel, locatorCode, undefined, item);
                                  return;
                                }
                                setActiveSlotPreview({
                                  groupId: group.id,
                                  rowNumber: rowNum,
                                  colNumber: colNum,
                                  locatorCode,
                                  item: item || null
                                });
                              }}
                              onDoubleClick={(e) => {
                                e.stopPropagation();
                                if (multiSelectMode) return;
                                if (onOpenScanner) {
                                  const zoneCode = `X${group.id}` as StorageZone;
                                  onOpenScanner(zoneCode, rowNum, colNum, item ? 'OUT' : 'IN', locatorCode, 'P1', item || null);
                                }
                              }}
                              onMouseEnter={(e) => {
                                setHoveredSlot({
                                  groupId: group.id,
                                  rowNumber: rowNum,
                                  colNumber: colNum,
                                  locatorCode,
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
                              title={`Locator: ${locatorCode}${item ? `\nModel: ${item.modelHE}\nQty: ${item.quantity} U\nLine: ${item.useLine}` : (isEn ? ' (Empty - Click to receive)' : ' (ว่าง - คลิกเพื่อรับเข้า)')}`}
                              className={`aspect-square min-h-[48px] sm:min-h-[58px] max-h-[76px] rounded-lg p-1 sm:p-1.5 flex flex-col justify-between text-left transition-all cursor-pointer relative overflow-visible border select-none ${
                                !isSlotActive
                                  ? 'opacity-20 grayscale'
                                  : isMultiSelected
                                  ? 'bg-emerald-600/95 text-white border-emerald-300 ring-2 ring-emerald-400 shadow-[0_0_12px_rgba(16,185,129,0.75)] z-20'
                                  : isExactItemMatch
                                  ? 'bg-[#065F46] text-[#ECFDF5] border-[#34D399] ring-2 ring-[#6EE7B7] shadow-[0_0_12px_rgba(52,211,153,0.85)] z-20 scale-[1.03]'
                                  : item
                                  ? isDiagramRedSample
                                    ? 'bg-[#D9043E] text-white border-[#FF1744] shadow-xs ring-1 ring-[#FF1744]/50'
                                    : item.agingDays > 30
                                    ? 'bg-[#FFF4CC] text-[#7C4A03] border-[#F59E0B] shadow-2xs'
                                    : 'bg-[#EAF4FF] text-[#0F172A] border-[#60A5FA] shadow-2xs'
                                  : 'bg-slate-50 border-dashed border-slate-300 text-slate-500 hover:border-blue-400 hover:bg-blue-50/40 dark:bg-[#0B1017] dark:border-[#273244] dark:text-[#667085] dark:hover:border-[#60A5FA] dark:hover:bg-[#111823]'
                              }`}
                            >
                              {isMultiSelected && (
                                <span className="absolute -top-1.5 -right-1.5 w-4 h-4 rounded-full bg-emerald-500 text-white border border-white text-[9px] font-black flex items-center justify-center shadow z-30">
                                  ✓
                                </span>
                              )}
                              {isExactItemMatch && <SlotSearchPinBadge compact />}
                              {item ? (
                                <>
                                  {/* Slot top info */}
                                  <div className="flex items-center justify-between leading-none">
                                    <span className={`text-[8px] sm:text-[9px] font-mono font-black ${
                                      isExactItemMatch ? 'text-emerald-100' : isDiagramRedSample ? 'text-rose-100' : 'text-slate-800'
                                    }`}>
                                      {formattedCol}
                                    </span>
                                    <span className={`text-[6.5px] sm:text-[7.5px] font-mono font-black px-1 py-0.2 rounded leading-none ${
                                      isExactItemMatch
                                        ? 'bg-emerald-950 text-emerald-200 border border-emerald-400/50'
                                        : isDiagramRedSample
                                        ? 'bg-rose-950 text-rose-100'
                                        : 'bg-blue-200 text-blue-950 border border-blue-300'
                                    }`}>
                                      {item.useLine}
                                    </span>
                                  </div>

                                  {/* Model HE - Square Center */}
                                  <div className="w-full text-center my-auto px-0.2 overflow-hidden">
                                    <span className={`text-[7.5px] sm:text-[8.5px] font-mono font-black tracking-tight break-all line-clamp-2 block leading-tight ${
                                      isExactItemMatch ? 'text-white drop-shadow-2xs' : isDiagramRedSample ? 'text-white drop-shadow-2xs' : 'text-blue-950'
                                    }`}>
                                      {item.modelHE}
                                    </span>
                                  </div>

                                  {/* Qty & Aging */}
                                  <div className={`flex items-center justify-between pt-0.5 border-t text-[7px] sm:text-[8px] font-mono font-black leading-none ${
                                    isExactItemMatch ? 'border-emerald-400/40' : 'border-black/10'
                                  }`}>
                                    <span className={isExactItemMatch ? 'text-emerald-100' : isDiagramRedSample ? 'text-rose-100' : 'text-slate-900'}>
                                      {item.quantity}U
                                    </span>
                                    {item.agingDays > 30 ? (
                                      <span className={`text-[6px] sm:text-[7px] font-bold px-1 rounded-full ${
                                        isDiagramRedSample ? 'bg-white text-rose-900' : 'bg-amber-300 text-amber-950'
                                      }`}>
                                        {item.agingDays}d
                                      </span>
                                    ) : (
                                      <span className={`text-[6.5px] font-bold ${isExactItemMatch ? 'text-emerald-300' : 'text-blue-600'}`}>PL</span>
                                    )}
                                  </div>
                                </>
                              ) : (
                                /* Empty Slot Placeholder (Square Pallet Outline) */
                                <div className="h-full flex flex-col justify-between text-slate-500 select-none">
                                  <div className="flex items-center justify-between">
                                    <span className="text-[8px] sm:text-[9px] font-mono font-bold text-slate-600 dark:text-slate-400">
                                      {formattedCol}
                                    </span>
                                      <span className="text-[6.5px] font-mono text-slate-400 dark:text-slate-600">{isEn ? 'Free' : 'ว่าง'}</span>
                                    </div>
                                    <div className="flex items-center justify-center my-auto">
                                      <span className="text-[8px] font-mono text-slate-400 dark:text-slate-600 opacity-60">⊞</span>
                                    </div>
                                    <div className="text-[6.5px] font-mono text-slate-400 dark:text-slate-600 text-right">
                                      -
                                    </div>
                                  </div>
                                )}
                              </div>
                            );
                          })}

                          {/* For 7-column groups (X1-X4), fill the remaining 5 columns with open floor driveway */}
                          {isSevenCols && (
                            <div className="col-span-5 h-full rounded-lg border border-dashed border-slate-300 dark:border-slate-800/40 bg-slate-100/70 dark:bg-slate-950/30 flex items-center justify-center text-[8px] font-mono text-slate-500 dark:text-slate-600/70 select-none">
                              <span>&larr; {isEn ? 'AGV / Forklift Driveway (5 Open Bays)' : 'ทางวิ่ง AGV / รถยก (5 ช่องว่าง)'} &rarr;</span>
                            </div>
                          )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
        </div>
        )}
        </div>

        {/* ACTIVE SLOT SELECTION PREVIEW (NO POPUP MODAL ON SINGLE CLICK) */}
        {activeSlotPreview && (
          <div className="shrink-0 bg-white/95 dark:bg-slate-900/95 border border-blue-300 dark:border-blue-500/50 rounded-xl px-3 py-1.5 flex items-center justify-between text-xs backdrop-blur-md shadow-md animate-fadeIn">
            <div className="flex items-center gap-2 min-w-0">
              <span className="w-2 h-2 rounded-full bg-blue-500 dark:bg-blue-400 animate-pulse shrink-0" />
              <span className="font-mono font-bold text-amber-700 dark:text-amber-300 shrink-0">{activeSlotPreview.locatorCode}</span>
              <span className="text-slate-600 dark:text-slate-400 text-[11px] truncate">
                {activeSlotPreview.item
                  ? `${activeSlotPreview.item.modelHE} (${activeSlotPreview.item.quantity}U)`
                  : (isEn ? 'Empty slot, ready to receive' : 'ตำแหน่งว่าง พร้อมรับเข้า')}
              </span>
              <span className="hidden sm:inline text-[10px] text-blue-700 dark:text-blue-300/80 bg-blue-50 dark:bg-blue-950/60 px-2 py-0.5 rounded-full border border-blue-200 dark:border-blue-500/30">
                {isEn ? 'Double-click to transact (IN / OUT / Move)' : 'ดับเบิ้ลคลิก เพื่อทำธุรกรรม (รับเข้า/เบิกออก/ย้าย)'}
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
                onClick={() => {
                  if (activeSlotPreview && onOpenScanner) {
                    const zoneCode = `X${activeSlotPreview.groupId}` as StorageZone;
                    onOpenScanner(zoneCode, activeSlotPreview.rowNumber, activeSlotPreview.colNumber, activeSlotPreview.item ? 'OUT' : 'IN', activeSlotPreview.locatorCode, 'P1', activeSlotPreview.item || null);
                  }
                }}
                className="px-2.5 py-1 bg-blue-600 hover:bg-blue-500 text-white font-bold rounded-lg text-[11px] shadow-sm transition-all"
              >
                {isEn ? 'Transact' : 'ทำธุรกรรม'} &rarr;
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
            zoneKey="A4_FLOOR"
            items={items}
            logs={logs}
          />
        </div>
      </div>

      <UnifiedSlotModal
        isOpen={!!selectedSlotModal}
        onClose={() => setSelectedSlotModal(null)}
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
