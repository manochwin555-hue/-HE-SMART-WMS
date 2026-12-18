import React, { useState, useEffect, useMemo } from 'react';
import { InventoryItem, MovementType, ShelfLevel, StorageZone, MovementLog } from '../types';
import { A4UnifiedFactory3DView } from './zone-3d/A4UnifiedFactory3DView';
import { A4FrontElevationView } from './A4FrontElevationView';
import { UnifiedSlotModal, UnifiedSlotData } from './UnifiedSlotModal';
import { resolveCanonicalCoordinate } from '../utils/locatorUtils';
import { ZoneKpiFormalDashboard } from './ZoneKpiFormalDashboard';
import {
  Search,
  Box,
  Layers,
  Columns,
  Maximize,
  Minimize,
  RotateCcw,
  ArrowLeft,
  CheckSquare
} from 'lucide-react';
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

interface RackLayout2DProps {
  items: InventoryItem[];
  logs?: MovementLog[];
  searchQuery?: string;
  onUpdateSearchQuery?: (query: string) => void;
  initialSectionTab?: 'FLOOR_DA4D1' | 'RACK_ZONES' | 'FULL3D' | 'FRONT_ELEVATION';
  onSelectBay: (zone: StorageZone, bayNumber: number) => void;
  onOpen3D: (zone: StorageZone, bayNumber: number) => void;
  onOpenScanner?: (zone: StorageZone, bay: number, level: ShelfLevel, mode: MovementType, locatorCode?: string, palletPosition?: string, item?: InventoryItem) => void;
  onOpenBatchScanner?: (slots: SelectedLocatorSlot[], mode: MovementType, onBatchComplete?: () => void) => void;
  onRelocateItem?: (item: InventoryItem) => void;
  onEditItem?: (item: InventoryItem) => void;
  onNavigateToFloor?: () => void;
  onNavigateToCampus?: () => void;
  isDashboardFullscreen?: boolean;
  onToggleFullscreen?: () => void;
}

export type SectionTabType = 'FULL3D' | 'RACK_ZONES' | 'FRONT_ELEVATION';

export const RackLayout2D: React.FC<RackLayout2DProps> = ({
  items,
  logs = [],
  searchQuery = '',
  onUpdateSearchQuery,
  initialSectionTab = 'FULL3D',
  onSelectBay,
  onOpen3D,
  onOpenScanner,
  onOpenBatchScanner,
  onRelocateItem,
  onEditItem,
  onNavigateToFloor,
  onNavigateToCampus,
  isDashboardFullscreen,
  onToggleFullscreen
}) => {
  const { language } = useTranslation();
  const isEn = language === 'en';
  const { sidebarMode } = useTabletViewport();
  // Main view switcher tab: Default is FULL3D (แร็ค 3D ผัง 3 มิติ)
  const [activeSectionTab, setActiveSectionTab] = useState<SectionTabType>(
    initialSectionTab === 'FRONT_ELEVATION' ? 'FRONT_ELEVATION' :
    initialSectionTab === 'RACK_ZONES' ? 'RACK_ZONES' : 'FULL3D'
  );

  const [selectedZone, setSelectedZone] = useState<StorageZone>('B');
  const [localSearch, setLocalSearch] = useState<string>(searchQuery);
  const [selectedSlotModal, setSelectedSlotModal] = useState<UnifiedSlotData | null>(null);
  const [multiSelectMode, setMultiSelectMode] = useState<boolean>(false);
  const [selectedSlots, setSelectedSlots] = useState<SelectedLocatorSlot[]>([]);
  const [multiSelectError, setMultiSelectError] = useState<string | null>(null);

  useEffect(() => {
    if (searchQuery !== undefined) {
      setLocalSearch(searchQuery);
    }
  }, [searchQuery]);

  // Rack items (B-K)
  const purpleZones: StorageZone[] = ['B', 'C', 'D', 'E', 'F'];
  const orangeZones: StorageZone[] = ['G', 'H', 'I', 'J', 'K'];
  const allRackZones: StorageZone[] = [...purpleZones, ...orangeZones];

  const rackItems = useMemo(() => {
    return items.filter(it => allRackZones.includes(it.zone as StorageZone));
  }, [items]);

  const rackMatchSummary = useMemo(
    () => summarizeSearchMatches(rackItems, localSearch),
    [rackItems, localSearch]
  );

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

  const handleToggleRackEntry = (entry: SelectedLocatorSlot) => {
    const { next, error } = toggleSlotInSelection(selectedSlots, entry, isEn);
    setSelectedSlots(next);
    setMultiSelectError(error || null);
  };

  const handleMultiSelectBatchEntries = (entries: SelectedLocatorSlot[]) => {
    if (entries.length === 0) return;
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

  const handleQuickSelectRackRow = (zone: StorageZone) => {
    const maxBays = ['B', 'C', 'D', 'E', 'F'].includes(zone) ? 12 : 5;
    const entries: SelectedLocatorSlot[] = [];
    for (let bay = 1; bay <= maxBays; bay++) {
      for (let lvl = 1; lvl <= 4; lvl++) {
        for (const pPos of ['P1', 'P2'] as const) {
          entries.push(
            resolveSlotEntry(
              { zone, bayNumber: bay, level: lvl as ShelfLevel, palletPosition: pPos },
              canonicalSlotMap
            )
          );
        }
      }
    }
    handleMultiSelectBatchEntries(entries);
  };

  const handleQuickSelectRackBay = (zone: StorageZone, bayNumber: number) => {
    const entries: SelectedLocatorSlot[] = [];
    for (let lvl = 1; lvl <= 4; lvl++) {
      for (const pPos of ['P1', 'P2'] as const) {
        entries.push(
          resolveSlotEntry(
            { zone, bayNumber, level: lvl as ShelfLevel, palletPosition: pPos },
            canonicalSlotMap
          )
        );
      }
    }
    handleMultiSelectBatchEntries(entries);
  };

  const handleQuickSelectRackLevel = (zone: StorageZone, level: ShelfLevel) => {
    const maxBays = ['B', 'C', 'D', 'E', 'F'].includes(zone) ? 12 : 5;
    const entries: SelectedLocatorSlot[] = [];
    for (let bay = 1; bay <= maxBays; bay++) {
      for (const pPos of ['P1', 'P2'] as const) {
        entries.push(
          resolveSlotEntry(
            { zone, bayNumber: bay, level, palletPosition: pPos },
            canonicalSlotMap
          )
        );
      }
    }
    handleMultiSelectBatchEntries(entries);
  };

  return (
    <div className="flex flex-col h-full w-full bg-slate-100 dark:bg-[#07090D] text-slate-900 dark:text-slate-100 overflow-hidden select-none font-sans">
      
      {/* ===================================================================== */}
      {/* TOP HEADER & SECTION TAB SWITCHER (ตามภาพต้นฉบับของผู้ใช้)           */}
      {/* ===================================================================== */}
      <header className="h-10 sm:h-11 border-b border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 px-2 sm:px-3.5 flex items-center justify-between gap-1.5 sm:gap-2.5 shrink-0 backdrop-blur-md z-30 overflow-x-auto no-scrollbar">
        
        {/* ด้านซ้าย: ปุ่มย้อนกลับผังรวมและชื่อโซน */}
        <div className="flex items-center gap-1.5 shrink-0">
          {onNavigateToCampus ? (
            <button
              onClick={onNavigateToCampus}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 hover:text-slate-900 dark:bg-slate-800/90 dark:hover:bg-slate-700 dark:text-slate-300 dark:hover:text-white rounded-xl text-xs font-bold border border-slate-200 dark:border-slate-700/80 transition-all shadow-sm shrink-0 active:scale-95"
              title={isEn ? 'Back to Master Blueprint' : 'กลับสู่ผังรวมแคมปัส'}
            >
              <ArrowLeft className="w-3.5 h-3.5 text-purple-600 dark:text-purple-400" />
              <span className="hidden sm:inline">{isEn ? 'Zone A4 Rack (DA4D-2 & 3)' : 'โซน A4 แร็ค (DA4D-2 & 3)'}</span>
              <span className="sm:hidden">{isEn ? 'A4 Rack' : 'A4 แร็ค'}</span>
              <span className="px-1.5 py-0.2 rounded-full bg-blue-100 text-blue-700 border border-blue-200 dark:bg-blue-600/30 dark:text-blue-300 font-mono text-[10px] dark:border-blue-500/30">
                680P
              </span>
            </button>
          ) : (
            <div className="flex items-center gap-1.5 px-3 py-1.5 bg-slate-100 text-slate-800 border-slate-200 dark:bg-slate-800/90 dark:text-slate-200 rounded-xl text-xs font-bold border dark:border-slate-700/80 shadow-sm shrink-0">
              <span className="hidden sm:inline">{isEn ? 'Zone A4 Rack (DA4D-2 & 3)' : 'โซน A4 แร็ค (DA4D-2 & 3)'}</span>
              <span className="sm:hidden">{isEn ? 'A4 Rack' : 'A4 แร็ค'}</span>
              <span className="px-1.5 py-0.2 rounded-full bg-blue-100 text-blue-700 border border-blue-200 dark:bg-blue-600/30 dark:text-blue-300 font-mono text-[10px] dark:border-blue-500/30">
                680P
              </span>
            </div>
          )}
        </div>

        {/* ตรงกลาง: แท็บเลือกมุมมอง + ปุ่มเลือกหลายพิกัด */}
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar py-0.5">
          <div className="flex items-center p-0.5 rounded-xl bg-slate-100 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-xs font-bold shrink-0">
            
            {/* แท็บ 1: 3D */}
            <button
              onClick={() => setActiveSectionTab('FULL3D')}
              className={`px-3 py-1.5 rounded-lg flex items-center gap-1.5 transition-all whitespace-nowrap shrink-0 ${
                activeSectionTab === 'FULL3D'
                  ? 'bg-purple-600 text-white shadow-md ring-1 ring-purple-400/50'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-white dark:text-slate-400 dark:hover:text-slate-200 dark:hover:bg-slate-900'
              }`}
            >
              <Box className={`w-3.5 h-3.5 ${activeSectionTab === 'FULL3D' ? 'text-purple-100' : 'text-purple-600 dark:text-purple-400'}`} />
              <span>{isEn ? '3D Rack View' : 'แร็ค 3D ผัง 3 มิติ'}</span>
            </button>

            {/* แท็บ 2: Top 2D */}
            <button
              onClick={() => setActiveSectionTab('RACK_ZONES')}
              className={`px-3 py-1.5 rounded-lg flex items-center gap-1.5 transition-all whitespace-nowrap shrink-0 ${
                activeSectionTab === 'RACK_ZONES'
                  ? 'bg-blue-600 text-white shadow-md ring-1 ring-blue-400/50'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-white dark:text-slate-400 dark:hover:text-slate-200 dark:hover:bg-slate-900'
              }`}
            >
              <Layers className={`w-3.5 h-3.5 ${activeSectionTab === 'RACK_ZONES' ? 'text-blue-100' : 'text-blue-600 dark:text-blue-400'}`} />
              <span>{isEn ? 'Top 2D Plan' : 'แปลนบน (Top 2D)'}</span>
            </button>

            {/* แท็บ 3: Front Elevation */}
            <button
              onClick={() => setActiveSectionTab('FRONT_ELEVATION')}
              className={`px-3 py-1.5 rounded-lg flex items-center gap-1.5 transition-all whitespace-nowrap shrink-0 ${
                activeSectionTab === 'FRONT_ELEVATION'
                  ? 'bg-cyan-600 text-white shadow-md ring-1 ring-cyan-400/50'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-white dark:text-slate-400 dark:hover:text-slate-200 dark:hover:bg-slate-900'
              }`}
            >
              <Columns className={`w-3.5 h-3.5 ${activeSectionTab === 'FRONT_ELEVATION' ? 'text-cyan-100' : 'text-cyan-600 dark:text-cyan-400'}`} />
              <span>{isEn ? 'Front View (L1-L4)' : 'มุมมองหน้าตรง (L1-L4)'}</span>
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

        {/* ด้านขวา: กลุ่มค้นหาด่วน, สลับธีม, สลับภาษา, รีเซ็ตมุมมอง และขยายเต็มจอ */}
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

          {/* ปุ่มรีเซ็ตมุมมอง */}
          <button
            onClick={() => {
              setActiveSectionTab('FULL3D');
              setSelectedZone('B');
            }}
            className="h-8 w-8 rounded-xl bg-slate-100 hover:bg-slate-200 border border-slate-200 text-slate-600 hover:text-slate-900 dark:bg-slate-800 dark:hover:bg-slate-700 dark:border-slate-700 dark:text-slate-300 dark:hover:text-white flex items-center justify-center transition-all shadow-sm shrink-0"
            title={isEn ? 'Reset 3D Rack View' : 'รีเซ็ตมุมมองแร็ค 3D'}
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>

          {/* ปุ่มขยายเต็มจอ */}
          {onToggleFullscreen && (
            <button
              onClick={onToggleFullscreen}
              className="h-8 w-8 rounded-xl bg-slate-100 hover:bg-slate-200 border border-slate-200 text-slate-600 hover:text-slate-900 dark:bg-slate-800 dark:hover:bg-slate-700 dark:border-slate-700 dark:text-slate-300 dark:hover:text-white flex items-center justify-center transition-all shadow-sm shrink-0"
              title={isDashboardFullscreen ? (isEn ? 'Exit Fullscreen' : 'ย่อหน้าจอ') : (isEn ? 'Fullscreen' : 'ขยายเต็มจอ')}
            >
              {isDashboardFullscreen ? <Minimize className="w-3.5 h-3.5" /> : <Maximize className="w-3.5 h-3.5" />}
            </button>
          )}
        </div>

      </header>

      {/* ===================================================================== */}
      {/* MAIN VIEW CONTENT (สลับตามแท็บที่เลือก)                                 */}
      {/* ===================================================================== */}
      <div className="flex-1 min-h-0 relative overflow-hidden flex flex-col">
        
        {/* 1. แร็ค 3D ผัง 3 มิติ (A4UnifiedFactory3DView) คืนกลับมาสมบูรณ์แบบ 100% */}
        {activeSectionTab === 'FULL3D' && (
          <div className="w-full h-full flex-1 min-h-0 flex flex-col overflow-hidden animate-fadeIn">
            <A4UnifiedFactory3DView
              items={items}
              searchQuery={localSearch}
              selectedLocators={selectedLocatorList}
              multiSelectMode={multiSelectMode}
              initialFocus="RACKS"
              onSelectSlot={(type, locator, item) => {
                const resolved = resolveCanonicalCoordinate({ locatorCode: locator });
                if (multiSelectMode) {
                  const entry = resolveSlotEntry(
                    {
                      zone: resolved.zone,
                      bayNumber: resolved.bayNumber,
                      level: resolved.level,
                      palletPosition: resolved.palletPosition,
                      locatorCode: resolved.canonicalLocator,
                      item: item ?? undefined,
                    },
                    canonicalSlotMap
                  );
                  handleToggleRackEntry(entry);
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
                    buildingName: isEn ? 'Zone A4 Selective Rack' : 'อาคาร A4 Selective Rack',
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
                    buildingName: isEn ? 'Zone A4 Floor Staging (DA4D-1)' : 'อาคาร A4 วางพื้น (DA4D-1)',
                    facilityId: 'FAC-A4-FLOOR',
                    zoneName: isEn ? `Floor Group ${resolved.zone}` : `ลานวางพื้น ${resolved.zone}`,
                    locatorCode: resolved.canonicalLocator,
                    bayOrGroupNumber: resolved.zone,
                    rowNumber: resolved.bayNumber,
                    columnOrRailNumber: resolved.level,
                    maxCapacityPallets: 1,
                    item: item || null
                  });
                }
              }}
              onOpenScanner={onOpenScanner}
              onNavigateToCampus={onNavigateToCampus}
            />
          </div>
        )}

        {/* 2. แปลนบน (Top 2D) */}
        {activeSectionTab === 'RACK_ZONES' && (
          <div className="w-full h-full flex-1 min-h-0 overflow-auto p-4 flex flex-col items-center animate-fadeIn bg-slate-100 dark:bg-radial dark:from-slate-900 dark:via-[#0a0f18] dark:to-[#07090D]">
            <div className="w-full max-w-6xl space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs px-1">
                <h3 className="font-black text-slate-900 dark:text-white text-base flex items-center gap-2">
                  <span>{isEn ? 'Top 2D Plan View - Zone A4 Selective Racks' : 'แปลนบน (Top 2D Plan View) - อาคาร A4 Selective Racks'}</span>
                  <span className="text-[10px] px-2 py-0.5 bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-500/20 dark:text-blue-300 rounded border dark:border-blue-500/40">
                    DA4D-2 (B-F) &amp; DA4D-3 (G-K)
                  </span>
                </h3>
                <SearchMatchCountBadge
                  query={localSearch}
                  slotCount={rackMatchSummary.slotCount}
                  totalQty={rackMatchSummary.totalQty}
                />
              </div>

              <div className="bg-white dark:bg-slate-950 p-4 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-3 shadow-sm dark:shadow-2xl">
                {allRackZones.map((zone) => {
                  const isSelected = selectedZone === zone;
                  const zoneBays = ['B','C','D','E','F'].includes(zone) ? 12 : 5;
                  const currentZoneItems = rackItems.filter(it => it.zone === zone);
                  const occ = currentZoneItems.length;
                  const cap = zoneBays * 4;
                  const activeTrimmed = localSearch.trim();
                  const rowHasMatch = Boolean(activeTrimmed && currentZoneItems.some(it => matchesInventorySearch(it, activeTrimmed)));

                  return (
                    <div
                      key={zone}
                      onClick={() => {
                        if (multiSelectMode) {
                          handleQuickSelectRackRow(zone);
                          return;
                        }
                        setSelectedZone(zone);
                        setActiveSectionTab('FRONT_ELEVATION');
                      }}
                      className={`p-3 rounded-xl border transition-all cursor-pointer flex items-center gap-3.5 ${
                        rowHasMatch
                          ? 'bg-emerald-50 border-emerald-400 dark:bg-emerald-950/30 dark:border-emerald-500/80 ring-1 ring-emerald-400/50'
                          : isSelected
                          ? 'bg-blue-50/70 border-blue-400 dark:bg-blue-950/40 dark:border-blue-500 ring-1 ring-blue-500/40'
                          : 'bg-slate-50 border-slate-200 hover:border-slate-300 hover:bg-slate-100/70 dark:bg-slate-900/80 dark:border-slate-800 dark:hover:border-slate-700 dark:hover:bg-slate-900'
                      }`}
                    >
                      <span className={`w-9 h-9 rounded-lg text-white font-mono font-black flex items-center justify-center text-sm shrink-0 shadow-md ${
                        rowHasMatch ? 'bg-emerald-600 ring-2 ring-emerald-300' : 'bg-blue-600'
                      }`}>
                        {zone}
                      </span>

                      <div className="w-44 shrink-0">
                        <div className="font-bold text-sm text-slate-900 dark:text-white">{isEn ? `Row ${zone}` : `แถว ${zone}`}</div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 font-mono">
                          {occ}/{cap} {isEn ? 'slots' : 'สล็อต'} ({Math.round((occ/cap)*100)}%)
                        </div>
                      </div>

                      <div className="flex-1 grid grid-cols-12 gap-1.5">
                        {Array.from({ length: zoneBays }).map((_, idx) => {
                          const bayNum = idx + 1;
                          const bayItems = currentZoneItems.filter(it => it.bayNumber === bayNum);
                          const hasItems = bayItems.length > 0;
                          const hasMatch = Boolean(activeTrimmed && bayItems.some(it => matchesInventorySearch(it, activeTrimmed)));
                          const prefix = ['G', 'H', 'I', 'J', 'K'].includes(zone) ? 'DA4D-3' : 'DA4D-2';
                          let baySelectedCount = 0;
                          if (selectedLocatorSet.size > 0) {
                            for (let lvl = 1; lvl <= 4; lvl++) {
                              for (const pPos of ['P1', 'P2'] as const) {
                                const canon = `${prefix}-${zone}${String(bayNum).padStart(2, '0')}-L${lvl}-${pPos}`;
                                if (selectedLocatorSet.has(canon)) baySelectedCount++;
                              }
                            }
                          }
                          const isBaySelected = baySelectedCount > 0;
                          return (
                            <div
                              key={idx}
                              onClick={(e) => {
                                e.stopPropagation();
                                if (multiSelectMode) {
                                  handleQuickSelectRackBay(zone, bayNum);
                                  return;
                                }
                                onSelectBay(zone, bayNum);
                              }}
                              className={`relative h-7 rounded flex items-center justify-center font-mono text-[10px] font-bold border transition-all ${
                                isBaySelected
                                  ? 'bg-[#059669] border-[#34D399] text-white ring-2 ring-emerald-300 shadow-[0_0_10px_rgba(16,185,129,0.7)] z-10'
                                  : hasMatch
                                  ? 'bg-[#065F46] border-[#34D399] text-[#ECFDF5] ring-2 ring-[#6EE7B7] shadow-[0_0_12px_rgba(52,211,153,0.85)] z-10 scale-[1.04]'
                                  : hasItems 
                                  ? `bg-blue-600 border-blue-500 dark:border-blue-400 text-white shadow-xs ${activeTrimmed ? 'opacity-45' : ''}` 
                                  : `bg-white border-slate-200 text-slate-500 hover:border-slate-300 dark:bg-slate-950/80 dark:border-slate-800 dark:text-slate-500 dark:hover:border-slate-700 ${activeTrimmed ? 'opacity-45' : ''}`
                              }`}
                            >
                              {isBaySelected && (
                                <span className="absolute -top-1.5 -right-1.5 px-1 min-w-[14px] h-3.5 rounded-full bg-emerald-500 text-white text-[8px] font-black flex items-center justify-center shadow ring-1 ring-white z-20">
                                  {baySelectedCount === 8 ? '✓' : baySelectedCount}
                                </span>
                              )}
                              {!isBaySelected && hasMatch && <SlotSearchPinBadge compact />}
                              B{bayNum}
                            </div>
                          );
                        })}
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        {multiSelectMode && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleQuickSelectRackRow(zone);
                            }}
                            className="px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold whitespace-nowrap shrink-0 shadow-xs transition-colors"
                          >
                            {isEn ? 'All Row' : 'เลือกทั้งแถว'}
                          </button>
                        )}
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedZone(zone);
                            setActiveSectionTab('FRONT_ELEVATION');
                          }}
                          className="px-2.5 py-1.5 rounded-lg bg-white hover:bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 dark:text-slate-300 text-xs font-bold border dark:border-slate-700 shrink-0 whitespace-nowrap shadow-xs"
                        >
                          {isEn ? 'Front View L1-L4 →' : 'ดูหน้าตรง L1-L4 →'}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* 3. มุมมองหน้าตรง (L1-L4) (A4FrontElevationView) */}
        {activeSectionTab === 'FRONT_ELEVATION' && (
          <div className="w-full h-full flex-1 min-h-0 overflow-auto animate-fadeIn">
            <A4FrontElevationView
              items={items}
              searchQuery={localSearch}
              selectedZone={selectedZone}
              multiSelectMode={multiSelectMode}
              selectedLocatorSet={selectedLocatorSet}
              onQuickSelectLevel={handleQuickSelectRackLevel}
              onSelectZone={(z) => setSelectedZone(z)}
              onSlotClick={(z, b, loc, lvl, targetItem) => {
                if (multiSelectMode) {
                  const entry = resolveSlotEntry(
                    {
                      zone: z,
                      bayNumber: b,
                      level: (lvl || 1) as ShelfLevel,
                      locatorCode: loc,
                      item: targetItem ?? undefined,
                    },
                    canonicalSlotMap
                  );
                  handleToggleRackEntry(entry);
                  return;
                }
                onSelectBay(z, b);
              }}
              onSlotHover={() => {}}
              onSlotLeave={() => {}}
              onOpenScanner={onOpenScanner}
            />
          </div>
        )}

      </div>

      {/* Unified Dark Smoked Glass Bottom KPI Dashboard */}
      <div className="shrink-0">
        <ZoneKpiFormalDashboard
          zoneKey="A4_RACK"
          items={items}
          logs={logs}
        />
      </div>

      <UnifiedSlotModal
        isOpen={!!selectedSlotModal}
        onClose={() => setSelectedSlotModal(null)}
        slotData={selectedSlotModal}
        onOpenScanner={onOpenScanner}
        onRelocateItem={onRelocateItem}
        onEditItem={onEditItem}
        onOpen3D={onOpen3D}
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
