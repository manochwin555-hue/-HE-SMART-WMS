import React, { useState, useMemo } from 'react';
import { InventoryItem, MovementType, StorageZone, ShelfLevel, MovementLog } from '../types';

import { SlotMiniStatsOverlay, MiniStatsSlotData } from './SlotMiniStatsOverlay';
import { A2FlowRail3DView } from './zone-3d/A2FlowRail3DView';
import { ZoneKpiFormalDashboard } from './ZoneKpiFormalDashboard';
import { UnifiedSlotModal } from './UnifiedSlotModal';
import { isA2InventoryItem } from '../utils/zoneKpiHelper';
import { useTranslation } from '../i18n/i18nContext';
import { LanguageToggle } from './common/LanguageToggle';
import { ThemeToggle } from './common/ThemeToggle';
import { useTabletViewport } from '../hooks/useTabletViewport';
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
  GitCommit, 
  Layers, 
  Box, 
  Search, 
  ArrowRight, 
  ArrowLeft,
  AlertTriangle, 
  Plus, 
  ArrowLeftRight, 
  Maximize2, 
  QrCode, 
  Clock, 
  CheckCircle2, 
  CheckSquare,
  Sparkles, 
  Filter,
  Grid,
  MapPin,
  TrendingDown,
  Building2,
  Eye,
  Columns,
  Maximize,
  Minimize2,
  Printer,
  ChevronRight,
  X,
  LayoutGrid,
  Info
} from 'lucide-react';

interface FlowRailFloorMapProps {
  items: InventoryItem[];
  logs?: MovementLog[];
  searchQuery?: string;
  onUpdateSearchQuery?: (query: string) => void;
  onSelectSlot?: (stationId: string, zone: string, bayNumber: number, level: number) => void;
  onOpenScanner: (zone: StorageZone, bay: number, level: ShelfLevel, mode: MovementType, locatorCode?: string, palletPosition?: string, item?: InventoryItem | null) => void;
  onOpenBatchScanner?: (slots: SelectedLocatorSlot[], mode: MovementType, onBatchComplete?: () => void) => void;
  onRelocateItem?: (item: InventoryItem) => void;
  onEditItem?: (item: InventoryItem) => void;
  onNavigateToCampus?: () => void;
}

// 13 Rails in DA2D-1 Flow Rail (Top to Bottom: R13 down to R1)
const ALL_RAILS = [13, 12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1];

export const FlowRailFloorMap: React.FC<FlowRailFloorMapProps> = ({
  items,
  logs,
  searchQuery = '',
  onUpdateSearchQuery,
  onSelectSlot,
  onOpenScanner,
  onOpenBatchScanner,
  onRelocateItem,
  onEditItem,
  onNavigateToCampus
}) => {
  const { t, language } = useTranslation();
  const isEn = language === 'en';
  const { sidebarMode } = useTabletViewport();
  const [viewMode, setViewMode] = useState<'3D' | '2D'>('3D');
  const [selectedRailFilter, setSelectedRailFilter] = useState<'ALL' | 'TOP' | 'BOTTOM'>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'OCCUPIED' | 'EMPTY' | 'AGING'>('ALL');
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
  
  // Selected slot detail modal
  const [selectedSlot, setSelectedSlot] = useState<{
    railNumber: number;
    positionNumber: number;
    locatorCode: string;
    item: InventoryItem | null;
  } | null>(null);

  // Hover state for Mini-Stats Overlay
  const [hoveredSlot, setHoveredSlot] = useState<{
    railNumber: number;
    positionNumber: number;
    locatorCode: string;
    item: InventoryItem | null;
    x: number;
    y: number;
  } | null>(null);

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

  const handleMultiSelectRailSlot = (railNum: number, posNum: number, item?: InventoryItem | null) => {
    const loc = `DA2D-1-R${String(railNum).padStart(2, '0')}-${String(posNum).padStart(2, '0')}`;
    const entry = resolveSlotEntry(
      { zone: `R${railNum}` as StorageZone, bayNumber: posNum, level: 1, locatorCode: loc, item: item ?? undefined },
      canonicalSlotMap
    );
    const { next, error } = toggleSlotInSelection(selectedSlots, entry, isEn);
    setSelectedSlots(next);
    setMultiSelectError(error || null);
  };

  const handleQuickSelectRail = (railNum: number) => {
    const entries = Array.from({ length: 8 }, (_, idx) => {
      const posNum = idx + 1;
      const loc = `DA2D-1-R${String(railNum).padStart(2, '0')}-${String(posNum).padStart(2, '0')}`;
      return resolveSlotEntry(
        { zone: `R${railNum}` as StorageZone, bayNumber: posNum, level: 1, locatorCode: loc },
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

  // Find item for a specific rail & position (1 Box = 1 Pallet)
  const getItemAtSlot = (railNum: number, posNum: number): InventoryItem | undefined => {
    const formattedPos = String(posNum).padStart(2, '0');
    const exactLocator = `DA2D-1-R${railNum}-${formattedPos}`;
    const altLocator1 = `DA2D-1-R${railNum}-${posNum}`;
    const altLocator2 = `DA2D-1-R${String(railNum).padStart(2, '0')}-${formattedPos}`;

    return items.find(it => {
      // Must strictly be an A2 inventory item
      if (!isA2InventoryItem(it)) return false;

      // 1. Check exact locator code match
      if (it.locatorCode === exactLocator || it.locatorCode === altLocator1 || it.locatorCode === altLocator2) {
        return true;
      }
      // 2. Check zone / bay match (zone = 'R3', bayNumber = 2)
      if ((it.zone === `R${railNum}` || it.zone === `FR${railNum}`) && it.bayNumber === posNum) {
        return true;
      }
      return false;
    });
  };

  // Search filter helper
  const isMatchSearch = (item: InventoryItem | undefined, locator: string) => {
    if (!activeSearch.trim()) return true;
    const q = activeSearch.toLowerCase().trim();
    if (matchesInventorySearch(item, activeSearch)) return true;
    if (locator.toLowerCase().includes(q)) return true;
    if (!item) return false;
    return Boolean(item.remark && item.remark.toLowerCase().includes(q));
  };

  const a2Items = useMemo(
    () => items.filter((it) => it && typeof it.quantity === 'number' && it.quantity > 0 && isA2InventoryItem(it)),
    [items]
  );

  const a2MatchSummary = useMemo(
    () => summarizeSearchMatches(a2Items, activeSearch),
    [a2Items, activeSearch]
  );

  // Filtered displayed rails
  const displayedRails = useMemo(() => {
    if (selectedRailFilter === 'TOP') return [13, 12, 11, 10, 9, 8];
    if (selectedRailFilter === 'BOTTOM') return [7, 6, 5, 4, 3, 2, 1];
    return ALL_RAILS;
  }, [selectedRailFilter]);

  // Calculate statistics for DA2D-1 (13 Rails x 8 Positions = 104 Pallets)
  const stats = useMemo(() => {
    let totalSlots = 13 * 8; // 104 Pallets
    let occupiedSlots = 0;
    let agingCount = 0;
    let totalQty = 0;

    for (let r = 1; r <= 13; r++) {
      for (let p = 1; p <= 8; p++) {
        const it = getItemAtSlot(r, p);
        if (it) {
          occupiedSlots++;
          totalQty += it.quantity;
          if (it.agingDays > 30 || it.agingStatus === 'WARNING' || it.agingStatus === 'OVERDUE') {
            agingCount++;
          }
        }
      }
    }

    return {
      totalSlots,
      occupiedSlots,
      emptySlots: totalSlots - occupiedSlots,
      utilizationRate: Math.round((occupiedSlots / totalSlots) * 100),
      agingCount,
      totalQty
    };
  }, [items]);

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
              <ArrowLeft className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
              <span className="hidden sm:inline">{isEn ? 'Zone A2 Flow Rail (DA2D-1)' : 'โซน A2 รางเลื่อน (DA2D-1)'}</span>
              <span className="sm:hidden">{isEn ? 'A2 Flow Rail' : 'A2 รางเลื่อน'}</span>
              <span className="px-1.5 py-0.2 rounded-full bg-blue-100 text-blue-700 border-blue-200 dark:bg-blue-600/30 dark:text-blue-300 font-mono text-[10px] border dark:border-blue-500/30">
                104P
              </span>
            </button>
          ) : (
            <div className="flex items-center gap-1.5 px-3 py-1.5 bg-slate-100 text-slate-800 border-slate-200 dark:bg-slate-800/90 dark:text-slate-200 rounded-xl text-xs font-bold border dark:border-slate-700/80 shadow-sm shrink-0">
              <span className="hidden sm:inline">{isEn ? 'Zone A2 Flow Rail (DA2D-1)' : 'โซน A2 รางเลื่อน (DA2D-1)'}</span>
              <span className="sm:hidden">{isEn ? 'A2 Flow Rail' : 'A2 รางเลื่อน'}</span>
              <span className="px-1.5 py-0.2 rounded-full bg-blue-100 text-blue-700 border-blue-200 dark:bg-blue-600/30 dark:text-blue-300 font-mono text-[10px] border dark:border-blue-500/30">
                104P
              </span>
            </div>
          )}
        </div>

        {/* ตรงกลาง: View Switcher (3D Twin vs 2D Matrix) */}
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar py-0.5">
          <div className="inline-flex items-center bg-slate-100 dark:bg-slate-950 p-0.5 rounded-xl border border-slate-200 dark:border-slate-800 text-xs font-bold shrink-0">
            <button
              onClick={() => setViewMode('3D')}
              className={`px-3 py-1.5 rounded-lg flex items-center gap-1.5 transition-all whitespace-nowrap ${
                viewMode === '3D'
                  ? 'bg-blue-600 text-white shadow-md ring-1 ring-blue-400/50'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-white dark:text-slate-400 dark:hover:text-slate-200 dark:hover:bg-slate-900'
              }`}
              title={isEn ? 'Show 3D Flow Rail Twin' : 'แสดงโมเดล 3D Twin รางเลื่อน'}
            >
              <Eye className={`w-3.5 h-3.5 ${viewMode === '3D' ? 'text-cyan-100' : 'text-cyan-600 dark:text-cyan-400'}`} />
              <span>3D Twin</span>
            </button>
            <button
              onClick={() => setViewMode('2D')}
              className={`px-3 py-1.5 rounded-lg flex items-center gap-1.5 transition-all whitespace-nowrap ${
                viewMode === '2D'
                  ? 'bg-blue-600 text-white shadow-md ring-1 ring-blue-400/50'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-white dark:text-slate-400 dark:hover:text-slate-200 dark:hover:bg-slate-900'
              }`}
              title={isEn ? 'Show 2D Rail Matrix' : 'แสดงแปลนราง 2 มิติ (2D Matrix)'}
            >
              <Grid className={`w-3.5 h-3.5 ${viewMode === '2D' ? 'text-amber-100' : 'text-amber-600 dark:text-amber-400'}`} />
              <span>2D Matrix</span>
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

        {/* ด้านขวา: ช่องค้นหาด่วน + สลับธีม + สลับภาษา */}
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
        {/* TOP: 3D Twin or 2D Flow Rail Plan */}
        <div className="flex-1 min-h-0 overflow-hidden bg-white dark:bg-slate-950 rounded-xl border border-slate-200 dark:border-slate-800">
          {viewMode === '3D' && (
            <A2FlowRail3DView
              items={items}
              searchQuery={activeSearch}
              selectedLocators={selectedLocatorList}
              multiSelectMode={multiSelectMode}
              onSelectSlot={(rail, pos, item) => {
                if (multiSelectMode) {
                  handleMultiSelectRailSlot(rail, pos, item);
                  return;
                }
                const loc = `DA2D-1-R${String(rail).padStart(2, '0')}-${String(pos).padStart(2, '0')}`;
                setSelectedSlot({
                  railNumber: rail,
                  positionNumber: pos,
                  locatorCode: loc,
                  item: item || null
                });
                if (onSelectSlot) {
                  onSelectSlot('DA2D-1', `R${rail}`, pos, 1);
                }
              }}
              onDoubleClickSlot={(rail, pos, item) => {
                if (multiSelectMode) return;
                const loc = `DA2D-1-R${String(rail).padStart(2, '0')}-${String(pos).padStart(2, '0')}`;
                if (onOpenScanner) {
                  onOpenScanner(`R${rail}` as StorageZone, pos, 1, item ? 'OUT' : 'IN', loc, 'P1', item || null);
                }
              }}
              onOpenScanner={onOpenScanner}
            />
          )}

        {/* VIEW 3: 2D DETAILED GRID (1 BOX = 1 PALLET) */}
        {viewMode === '2D' && (
          <div className="w-full h-full min-h-0 overflow-y-auto">
            <div className="w-full bg-slate-50 dark:bg-[#080B10] rounded-xl border border-slate-200 dark:border-slate-800 shadow-xs p-3 sm:p-4 space-y-3">
            
            {/* Detail Section Header */}
            <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-200 dark:border-slate-800">
              <div className="flex items-center space-x-2">
                <span className="w-2 h-2 rounded-full bg-blue-500" />
                <span className="text-xs font-black text-slate-800 dark:text-slate-200">
                  {isEn ? 'DA2D-1 Rail Matrix (13 Rails x 8 Slots = 104P)' : 'DA2D-1 Rail Matrix (13 ราง x 8 ช่อง = 104P)'}
                </span>
                <span className="text-[10px] text-slate-500 dark:text-slate-400 font-mono font-semibold hidden sm:inline">
                  (Single Continuous Flow Grid • FIFO Gravity Rollers)
                </span>
                <SearchMatchCountBadge
                  query={activeSearch}
                  slotCount={a2MatchSummary.slotCount}
                  totalQty={a2MatchSummary.totalQty}
                />
              </div>

              {/* Compact Infeed/Outfeed Direction Indicators */}
              <div className="flex items-center space-x-2 text-[10.5px] text-slate-700 dark:text-slate-300 font-bold bg-white dark:bg-slate-900 px-2.5 py-1 rounded-md border border-slate-200 dark:border-slate-800">
                <span className="flex items-center space-x-0.5 text-emerald-600 dark:text-emerald-400">
                  <ArrowLeft className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                  <span>Outfeed</span>
                </span>
                <span className="text-slate-300 dark:text-slate-600">┈┈</span>
                <span className="flex items-center space-x-0.5 text-blue-600 dark:text-blue-400">
                  <span>Infeed</span>
                  <ArrowRight className="w-3 h-3 text-blue-600 dark:text-blue-400" />
                </span>
              </div>
            </div>

            {/* Single Continuous Grid Container (Unified R1-R13) */}
            <div className="bg-white dark:bg-slate-900/90 p-3 sm:p-4 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xs space-y-2.5">
              {/* Card Header Bar with Interactive Filters */}
              <div className="flex flex-wrap items-center justify-between gap-2 px-1 pb-1 border-b border-slate-200 dark:border-slate-800/80">
                <div className="flex items-center space-x-2">
                  <span className="w-2.5 h-2.5 rounded bg-blue-600" />
                  <span className="text-xs font-black text-slate-800 dark:text-slate-200">
                    {selectedRailFilter === 'ALL'
                      ? (isEn ? 'All Flow Rails R1 - R13 (Continuous Single Grid)' : 'ผังรวมรางเลื่อน R1 - R13 (Continuous Single Grid)')
                      : selectedRailFilter === 'TOP'
                      ? (isEn ? 'Flow Rails R8 - R13' : 'รางเลื่อน R8 - R13')
                      : (isEn ? 'Flow Rails R1 - R7' : 'รางเลื่อน R1 - R7')}
                  </span>
                  <span className="text-[10px] text-slate-500 dark:text-slate-400 font-mono font-semibold hidden sm:inline">
                    ({displayedRails.length} {isEn ? 'Rails x 8 Slots' : 'ราง x 8 ช่อง'} = {displayedRails.length * 8} P)
                  </span>
                </div>

                {/* Filter Controls: Rail Group & Status */}
                <div className="flex items-center gap-2 flex-wrap">
                  {/* Rail Group Selector */}
                  <div className="bg-slate-100 dark:bg-slate-950 p-0.5 rounded-lg border border-slate-200 dark:border-slate-800 flex items-center text-[10px] font-bold font-mono">
                    <button
                      onClick={() => setSelectedRailFilter('ALL')}
                      className={`px-2 py-0.5 rounded transition-all ${
                        selectedRailFilter === 'ALL' ? 'bg-blue-600 text-white' : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                      }`}
                    >
                      R1-R13 (104P)
                    </button>
                    <button
                      onClick={() => setSelectedRailFilter('TOP')}
                      className={`px-2 py-0.5 rounded transition-all ${
                        selectedRailFilter === 'TOP' ? 'bg-blue-600 text-white' : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                      }`}
                    >
                      R8-R13 (48P)
                    </button>
                    <button
                      onClick={() => setSelectedRailFilter('BOTTOM')}
                      className={`px-2 py-0.5 rounded transition-all ${
                        selectedRailFilter === 'BOTTOM' ? 'bg-blue-600 text-white' : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                      }`}
                    >
                      R1-R7 (56P)
                    </button>
                  </div>

                  {/* Status Filter Selector */}
                  <div className="bg-slate-100 dark:bg-slate-950 p-0.5 rounded-lg border border-slate-200 dark:border-slate-800 flex items-center text-[10px] font-bold">
                    <button
                      onClick={() => setStatusFilter('ALL')}
                      className={`px-2 py-0.5 rounded transition-all ${
                        statusFilter === 'ALL' ? 'bg-slate-700 text-white' : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                      }`}
                    >
                      {isEn ? 'All' : 'ทั้งหมด'}
                    </button>
                    <button
                      onClick={() => setStatusFilter('OCCUPIED')}
                      className={`px-2 py-0.5 rounded transition-all ${
                        statusFilter === 'OCCUPIED' ? 'bg-blue-600 text-white' : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                      }`}
                    >
                      {isEn ? 'Occupied' : 'มีสินค้า'}
                    </button>
                    <button
                      onClick={() => setStatusFilter('EMPTY')}
                      className={`px-2 py-0.5 rounded transition-all ${
                        statusFilter === 'EMPTY' ? 'bg-slate-200 text-emerald-700 dark:bg-slate-800 dark:text-emerald-300' : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                      }`}
                    >
                      {isEn ? 'Empty' : 'ช่องว่าง'}
                    </button>
                    <button
                      onClick={() => setStatusFilter('AGING')}
                      className={`px-2 py-0.5 rounded transition-all ${
                        statusFilter === 'AGING' ? 'bg-amber-600 text-white' : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                      }`}
                    >
                      {isEn ? 'Aging' : 'เฝ้าระวัง'}
                    </button>
                  </div>
                </div>
              </div>

              {/* 8 Columns Header Indicator (Block 01 to Block 08 with Infeed/Outfeed markers) */}
              <div className="flex items-center pl-10 pr-12 text-center text-[10.5px] font-mono font-bold text-slate-500 dark:text-slate-400">
                {['01', '02', '03', '04', '05', '06', '07', '08'].map((col, idx) => (
                  <div key={col} className="flex-1 px-0.5">
                    <div className="py-0.5 bg-slate-100 dark:bg-slate-950 rounded border border-slate-200 dark:border-slate-800 flex items-center justify-center gap-1">
                      <span className="text-slate-400 dark:text-slate-500 text-[9px]">BLK</span>
                      <span className="text-slate-800 dark:text-slate-200 font-black">{col}</span>
                      {idx === 0 && <span className="text-[8px] text-emerald-600 dark:text-emerald-400 font-sans">{isEn ? '(Front Line)' : '(หน้าไลน์)'}</span>}
                      {idx === 7 && <span className="text-[8px] text-blue-600 dark:text-blue-400 font-sans">{isEn ? '(Infeed)' : '(รับเข้า)'}</span>}
                    </div>
                  </div>
                ))}
              </div>

              {/* Rails (Continuous, no divider line between R7 and R8) */}
              <div className="space-y-1.5">
                {displayedRails.map(railNum => {
                        const railZoneCode = `R${railNum}`;
                        
                        return (
                          <div 
                            key={railNum}
                            className="flex items-center space-x-2 bg-slate-50 dark:bg-slate-950 p-1.5 rounded-xl border border-slate-200 dark:border-slate-800/90 shadow-2xs hover:border-slate-300 dark:hover:border-slate-700 transition-all"
                          >
                            {/* Rail Number Label + Quick Select (Left) */}
                            <div className="flex items-center gap-1 shrink-0">
                              <div className="w-9 text-center font-mono font-black text-xs text-slate-800 dark:text-slate-200 bg-white dark:bg-slate-900 py-2 rounded-lg border border-slate-200 dark:border-slate-800">
                                R{railNum}
                              </div>
                              {multiSelectMode && (
                                <button
                                  type="button"
                                  onClick={() => handleQuickSelectRail(railNum)}
                                  className="px-1.5 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/60 dark:hover:bg-emerald-900/70 border border-emerald-300 dark:border-emerald-600/50 text-emerald-700 dark:text-emerald-300 text-[9px] font-black whitespace-nowrap shrink-0"
                                  title={isEn ? `Select whole rail R${railNum}` : `เลือกทั้งราง R${railNum}`}
                                >
                                  {isEn ? 'All' : 'ทั้งราง'}
                                </button>
                              )}
                            </div>

                            {/* 8 Pallet Slots (Boxes) along this Rail */}
                            <div className="flex-1 grid grid-cols-8 gap-1.5">
                              {Array.from({ length: 8 }, (_, slotIdx) => {
                                const posNum = slotIdx + 1;
                                const formattedPos = String(posNum).padStart(2, '0');
                                const locatorCode = `DA2D-1-R${String(railNum).padStart(2, '0')}-${formattedPos}`;
                                const item = getItemAtSlot(railNum, posNum);
                                const isMatch = isMatchSearch(item, locatorCode);
                                const isExactItemMatch = Boolean(activeSearch.trim() && item && matchesInventorySearch(item, activeSearch));
                                const isMultiSelected = selectedLocatorSet.has(locatorCode.toUpperCase());

                                // Check special solid red indicator like in the user's diagram for R3-02
                                const isDiagramRedSample = (railNum === 3 && posNum === 2) || (item && (item.agingStatus === 'OVERDUE' || item.remark?.includes('Red Mark')));

                                const isStatusMatch = statusFilter === 'ALL' ||
                                  (statusFilter === 'OCCUPIED' && !!item) ||
                                  (statusFilter === 'EMPTY' && !item) ||
                                  (statusFilter === 'AGING' && item && (item.agingDays > 30 || item.agingStatus === 'WARNING' || item.agingStatus === 'OVERDUE'));
                                const isSlotActive = isMatch && isStatusMatch;

                                return (
                                  <div
                                    key={posNum}
                                    id={`slot-box-${railNum}-${posNum}`}
                                    onClick={() => {
                                      if (multiSelectMode) {
                                        handleMultiSelectRailSlot(railNum, posNum, item);
                                        return;
                                      }
                                      setSelectedSlot({
                                        railNumber: railNum,
                                        positionNumber: posNum,
                                        locatorCode,
                                        item: item || null
                                      });
                                    }}
                                    onMouseEnter={(e) => {
                                      setHoveredSlot({
                                        railNumber: railNum,
                                        positionNumber: posNum,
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
                                    className={`h-7.5 sm:h-8 rounded p-0.5 flex flex-col justify-between text-left transition-all cursor-pointer relative overflow-visible border select-none ${
                                      !isSlotActive
                                        ? 'opacity-20 grayscale'
                                        : isMultiSelected
                                        ? 'bg-emerald-600/95 text-white border-emerald-300 ring-2 ring-emerald-400 shadow-[0_0_12px_rgba(16,185,129,0.75)] z-20'
                                        : isExactItemMatch
                                        ? 'bg-[#065F46] text-[#ECFDF5] border-[#34D399] ring-2 ring-[#6EE7B7] shadow-[0_0_12px_rgba(52,211,153,0.85)] z-20 scale-[1.03]'
                                        : item
                                        ? isDiagramRedSample
                                          ? 'bg-[#D9043E] text-white border-[#FF1744] shadow-xs'
                                          : item.agingDays > 30
                                          ? 'bg-[#FFF4CC] text-[#7C4A03] border-[#F59E0B] shadow-2xs'
                                          : 'bg-[#EAF4FF] text-[#0F172A] border-[#60A5FA] shadow-2xs'
                                        : 'bg-white border-dashed border-slate-300 text-slate-500 hover:border-blue-400 hover:bg-blue-50/40 dark:bg-[#0B1017] dark:border-[#273244] dark:text-[#667085] dark:hover:border-[#60A5FA] dark:hover:bg-[#111823]'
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
                                        {/* Top bar in box: Slot Position and Line */}
                                        <div className="flex items-center justify-between leading-none">
                                          <span className={`text-[7.5px] font-mono font-black truncate ${
                                            isExactItemMatch ? 'text-emerald-100' : isDiagramRedSample ? 'text-rose-100' : 'text-slate-800'
                                          }`}>
                                            {formattedPos}
                                          </span>
                                          <span className={`text-[6.5px] font-mono font-black px-0.5 rounded leading-none ${
                                            isExactItemMatch
                                              ? 'bg-emerald-950 text-emerald-200 border border-emerald-400/50'
                                              : isDiagramRedSample 
                                              ? 'bg-rose-950 text-rose-100 border border-rose-400/40' 
                                              : 'bg-blue-200 text-blue-950'
                                          }`}>
                                            {item.useLine}
                                          </span>
                                        </div>

                                        {/* Middle info: Model HE - Bold & Compact */}
                                        <div className="w-full leading-tight truncate my-auto">
                                          <span className={`text-[7.5px] sm:text-[8px] font-mono font-black tracking-tight truncate block ${
                                            isExactItemMatch ? 'text-white drop-shadow-2xs' : isDiagramRedSample ? 'text-white drop-shadow-2xs' : 'text-blue-950'
                                          }`}>
                                            {item.modelHE}
                                          </span>
                                        </div>

                                        {/* Bottom info: Quantity & Locator */}
                                        <div className={`flex items-center justify-between pt-0.2 border-t text-[7px] font-mono font-black leading-none ${
                                          isExactItemMatch ? 'border-emerald-400/40' : 'border-black/10'
                                        }`}>
                                          <span className={isExactItemMatch ? 'text-emerald-100' : isDiagramRedSample ? 'text-rose-100' : 'text-slate-900'}>
                                            {item.quantity}U
                                          </span>
                                          {item.agingDays > 30 && (
                                            <span className={`text-[6px] font-bold px-0.5 rounded-full ${
                                              isDiagramRedSample ? 'bg-white text-rose-900' : 'bg-amber-200 text-amber-900'
                                            }`}>
                                              {item.agingDays}d
                                            </span>
                                          )}
                                        </div>
                                      </>
                                    ) : (
                                      /* Empty Slot Placeholder */
                                      <div className="h-full flex flex-col items-center justify-between text-slate-500 dark:text-slate-400 select-none">
                                        <div className="w-full text-left">
                                          <span className="text-[7.5px] font-mono font-bold text-slate-600 dark:text-slate-400">
                                            {formattedPos}
                                          </span>
                                        </div>
                                        <span className="text-[7px] font-sans text-slate-400 dark:text-slate-500 leading-none">{isEn ? 'Free' : 'ว่าง'}</span>
                                        <div className="text-[6px] font-mono text-slate-400 dark:text-slate-600 text-right w-full">
                                          -
                                        </div>
                                      </div>
                                    )}
                                  </div>
                                );
                              })}
                            </div>

                            {/* Rail Number Label on Right (Matches Reference Diagram) */}
                            <div className="w-10 text-center font-mono font-black text-xs text-slate-800 dark:text-slate-200 bg-white dark:bg-slate-900 py-2 rounded-lg border border-slate-200 dark:border-slate-800">
                              R{railNum}
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    {/* Bottom Column Labels Footer */}
                    <div className="flex items-center pl-10 pr-12 text-center text-[10px] font-mono font-bold text-slate-500 pt-1">
                      {['01', '02', '03', '04', '05', '06', '07', '08'].map(col => (
                        <div key={col} className="flex-1">
                          <span className="text-slate-600 dark:text-slate-400 font-mono text-[9px]">{col}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            )}
        </div>

        {/* BOTTOM: Ultra-compact KPI Cards (ความจุ, รับเข้า-รับออก, Aging) */}
        <div className="shrink-0">
          <ZoneKpiFormalDashboard
            zoneKey="A2"
            items={items}
            logs={logs}
          />
        </div>
      </div>

      <UnifiedSlotModal
        isOpen={!!selectedSlot}
        onClose={() => setSelectedSlot(null)}
        slotData={selectedSlot ? {
          sectorType: 'FLOW_RAIL',
          buildingName: isEn ? 'Zone A2 Flow Rail (DA2D-1)' : 'อาคาร A2 รางเลื่อน (DA2D-1)',
          facilityId: 'FAC-A2-FLOW',
          zoneName: isEn
            ? `Rail ${selectedSlot.railNumber} · Slot ${String(selectedSlot.positionNumber).padStart(2, '0')}`
            : `รางที่ ${selectedSlot.railNumber} · ช่องที่ ${String(selectedSlot.positionNumber).padStart(2, '0')}`,
          locatorCode: selectedSlot.locatorCode,
          columnOrRailNumber: selectedSlot.railNumber,
          bayOrGroupNumber: selectedSlot.positionNumber,
          maxCapacityPallets: 1,
          item: selectedSlot.item
        } : null}
        onOpenScanner={(zone, bay, level, mode, locatorCode, palletPos, item) => {
          onOpenScanner(zone, bay, level, mode, locatorCode, palletPos, item);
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
