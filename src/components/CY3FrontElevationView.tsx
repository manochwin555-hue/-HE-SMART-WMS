import React, { useState, useMemo } from 'react';
import { InventoryItem, MovementType, ShelfLevel, StorageZone } from '../types';
import { evaluateSlotStatus, COLOR_TOKENS } from './common/WarehouseSlotToken';
import { 
  Building2, 
  Layers, 
  QrCode, 
  ChevronRight, 
  ArrowUpRight, 
  Clock, 
  AlertTriangle, 
  Box, 
  Filter,
  CheckCircle2,
  TrendingUp,
  Search
} from 'lucide-react';
import { useTranslation } from '../i18n/i18nContext';
import { matchesInventorySearch, summarizeSearchMatches } from '../utils/searchHighlight';
import { SearchMatchCountBadge, SlotSearchPinBadge } from './common/SearchHighlightBadge';

interface CY3FrontElevationViewProps {
  items: InventoryItem[];
  searchQuery?: string;
  floorFilter?: 'ALL' | 1 | 2 | 3 | 4;
  filterStatus?: 'ALL' | 'OCCUPIED' | 'EMPTY' | 'AGING';
  multiSelectMode?: boolean;
  selectedLocatorSet?: Set<string>;
  onQuickSelectRowLevel?: (rowCode: 'A' | 'B' | 'C' | 'D', level: ShelfLevel) => void;
  onSlotClick: (rowCode: 'A' | 'B' | 'C' | 'D', bayNum: number, locatorSign: string, targetLevel?: ShelfLevel, targetItem?: InventoryItem) => void;
  onSlotHover: (e: React.MouseEvent, rowCode: 'A' | 'B' | 'C' | 'D', bayNum: number, locatorSign: string) => void;
  onSlotLeave: () => void;
  onOpenScanner: (zone: StorageZone, bay: number, level: ShelfLevel, mode: MovementType, locatorCode?: string, palletPosition?: string, item?: InventoryItem | null) => void;
}

interface RowElevationConfig {
  rowCode: 'A' | 'B' | 'C' | 'D';
  locatorSign: string;
  name: string;
  nameEn: string;
  description: string;
  descriptionEn: string;
  totalBays: number;
  heightLevels: string[];
}

const ELEVATION_ROWS: RowElevationConfig[] = [
  {
    rowCode: 'A',
    locatorSign: 'DY3T-1.01',
    name: 'แถว A (DY3T-1.01) - ทิศเหนือติดทางเข้า (25 ช่อง)',
    nameEn: 'Row A (DY3T-1.01) - North Entrance (25 Bays)',
    description: 'แร็ค 4 ชั้นด้านเหนือติดถนน Forklift Aisle หลัก (Bay 1-25)',
    descriptionEn: '4-Level North Rack facing main Forklift Aisle (Bay 1-25)',
    totalBays: 25,
    heightLevels: ['L4 (+6.0m)', 'L3 (+4.2m)', 'L2 (+2.4m)', 'L1 (+0.6m)']
  },
  {
    rowCode: 'B',
    locatorSign: 'DY3T-1.02',
    name: 'แถว B (DY3T-1.02) - กลางแถวเหนือ (23 ช่อง)',
    nameEn: 'Row B (DY3T-1.02) - Center North (23 Bays)',
    description: 'แร็ค 4 ชั้นประกบหลังแถว C (Bay 1-23 ท้ายแถวเปิดโล่ง)',
    descriptionEn: '4-Level Rack back-to-back with Row C (Bay 1-23)',
    totalBays: 23,
    heightLevels: ['L4 (+6.0m)', 'L3 (+4.2m)', 'L2 (+2.4m)', 'L1 (+0.6m)']
  },
  {
    rowCode: 'C',
    locatorSign: 'DY3T-1.03',
    name: 'แถว C (DY3T-1.03) - กลางแถวใต้ (23 ช่อง)',
    nameEn: 'Row C (DY3T-1.03) - Center South (23 Bays)',
    description: 'แร็ค 4 ชั้นประกบหลังแถว B (Bay 1-23 ท้ายแถวเปิดโล่ง)',
    descriptionEn: '4-Level Rack back-to-back with Row B (Bay 1-23)',
    totalBays: 23,
    heightLevels: ['L4 (+6.0m)', 'L3 (+4.2m)', 'L2 (+2.4m)', 'L1 (+0.6m)']
  },
  {
    rowCode: 'D',
    locatorSign: 'DY3T-1.04',
    name: 'แถว D (DY3T-1.04) - ทิศใต้ริมเต็นท์ (25 ช่อง)',
    nameEn: 'Row D (DY3T-1.04) - South Canopy Edge (25 Bays)',
    description: 'แร็ค 4 ชั้นด้านใต้ติดผนังเต็นท์ CY3 (Bay 1-25)',
    descriptionEn: '4-Level South Rack along CY3 canopy wall (Bay 1-25)',
    totalBays: 25,
    heightLevels: ['L4 (+6.0m)', 'L3 (+4.2m)', 'L2 (+2.4m)', 'L1 (+0.6m)']
  }
];

export const CY3FrontElevationView: React.FC<CY3FrontElevationViewProps> = ({
  items,
  searchQuery = '',
  floorFilter = 'ALL',
  filterStatus = 'ALL',
  multiSelectMode = false,
  selectedLocatorSet,
  onQuickSelectRowLevel,
  onSlotClick,
  onSlotHover,
  onSlotLeave,
  onOpenScanner
}) => {
  const { language } = useTranslation();
  const isEn = language === 'en';
  const [activeRow, setActiveRow] = useState<'ALL' | 'A' | 'B' | 'C' | 'D'>('A');

  // Map key: `${rowCode}-${bayNum}-${level}`
  const slotMap = useMemo(() => {
    const map = new Map<string, InventoryItem>();
    items.forEach(it => {
      if (!it || typeof it.quantity !== 'number' || it.quantity <= 0) return;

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

      const m = locUpper.match(/DY3T-1\.0[1-4]-(?:[A-D])?0*(\d+)-L(\d)(?:-P([12]))?/i);
      if (m) {
        bNum = parseInt(m[1], 10);
        lvl = parseInt(m[2], 10) as ShelfLevel;
        if (m[3]) pos = `P${m[3]}`;
      } else if (locUpper.includes('-P2')) {
        pos = 'P2';
      }

      map.set(`${rCode}-${bNum}-${lvl}-${pos}`, it);
    });
    return map;
  }, [items]);

  const activeSearch = searchQuery.trim();

  const cy3MatchSummary = useMemo(() => {
    const uniqueItems = Array.from(new Set<InventoryItem>(slotMap.values()));
    return summarizeSearchMatches(uniqueItems, activeSearch);
  }, [slotMap, activeSearch]);

  const rowsToRender = useMemo(() => {
    if (activeRow === 'ALL') return ELEVATION_ROWS;
    return ELEVATION_ROWS.filter(r => r.rowCode === activeRow);
  }, [activeRow]);

  return (
    <div className="w-full h-full min-h-0 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden flex flex-col shadow-sm dark:shadow-2xl animate-fadeIn">
      {/* 1. Top Controls & Row Selectors */}
      <div className="px-3 sm:px-4 py-2 bg-white/95 dark:bg-slate-950/90 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2">
          <div className="p-1.5 rounded-lg bg-blue-50 dark:bg-blue-600/20 text-blue-600 dark:text-blue-400 border border-blue-200 dark:border-blue-500/30">
            <Building2 className="w-4 h-4" />
          </div>
          <div>
            <h3 className="font-black text-xs sm:text-sm text-slate-900 dark:text-white flex items-center gap-2">
              <span>{isEn ? 'Front Elevation View L1-L4' : 'มุมมองหน้าตรง L1-L4 (Front Elevation)'}</span>
              <span className="text-[10px] font-mono px-1.5 py-0.5 rounded-full bg-blue-50 dark:bg-blue-500/20 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-500/30 font-bold">
                {isEn ? 'A/D 25 · B/C 23 Bays × 4 Levels' : 'A/D 25 • B/C 23 เสา x 4 ชั้น'}
              </span>
            </h3>
          </div>
          <SearchMatchCountBadge
            query={activeSearch}
            slotCount={cy3MatchSummary.slotCount}
            totalQty={cy3MatchSummary.totalQty}
          />
        </div>

        {/* Row Switcher Tabs */}
        <div className="flex items-center bg-slate-100 dark:bg-slate-900 p-0.5 rounded-lg border border-slate-200 dark:border-slate-800 gap-1">
          {(['A', 'B', 'C', 'D', 'ALL'] as const).map((r) => {
            const rowHasMatch = Boolean(
              activeSearch &&
              r !== 'ALL' &&
              Array.from(slotMap.entries()).some(
                ([k, it]) => k.startsWith(`${r}-`) && matchesInventorySearch(it, activeSearch)
              )
            );
            return (
              <button
                key={r}
                onClick={() => setActiveRow(r)}
                className={`px-2 py-1 rounded text-xs font-bold transition-all flex items-center gap-1 ${
                  rowHasMatch
                    ? activeRow === r
                      ? 'bg-emerald-600 text-white ring-2 ring-emerald-300 shadow-[0_0_12px_rgba(52,211,153,0.6)]'
                      : 'bg-emerald-50 text-emerald-800 border border-emerald-400 dark:bg-emerald-950/80 dark:text-emerald-200 dark:border-emerald-400/80 ring-1 ring-emerald-400/60'
                    : activeRow === r
                    ? 'bg-blue-600 text-white shadow-md'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-200/70 dark:text-slate-400 dark:hover:text-white dark:hover:bg-slate-800'
                }`}
              >
                {rowHasMatch && <span className="w-2 h-2 rounded-full bg-emerald-300 animate-ping shrink-0" />}
                {r === 'ALL' ? (
                  <span>{isEn ? 'All 4 Rows' : 'ดูครบ 4 แถว'}</span>
                ) : (
                  <>
                    <span className="w-3.5 h-3.5 rounded bg-[#002060] text-white font-mono text-[9px] flex items-center justify-center font-black">
                      {r}
                    </span>
                    <span>{isEn ? `Row ${r}` : `แถว ${r}`}</span>
                  </>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* 2. Elevation Diagrams Canvas */}
      <div className="flex-1 min-h-0 overflow-y-auto overflow-x-auto p-2 sm:p-3 bg-slate-100/70 dark:bg-slate-950/70 space-y-3">
        {rowsToRender.map((row) => {
          // Count occupied in this row
          const rowMaxCapacity = row.totalBays * 4;
          let rowOccupied = 0;
          for (let b = 1; b <= row.totalBays; b++) {
            for (let l = 1; l <= 4; l++) {
              if (slotMap.has(`${row.rowCode}-${b}-${l}-P1`)) rowOccupied++;
              if (slotMap.has(`${row.rowCode}-${b}-${l}-P2`)) rowOccupied++;
            }
          }

          return (
            <div key={row.rowCode} className="space-y-3 bg-white dark:bg-slate-900/90 border border-slate-200 dark:border-slate-800 rounded-xl p-4 shadow-sm dark:shadow-xl">
              
              {/* Row Header Banner */}
              <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800/80 pb-2.5">
                <div className="flex items-center gap-2.5">
                  <div className="w-8 h-8 rounded-lg bg-[#002060] border border-blue-400/80 flex items-center justify-center text-white font-black text-sm shadow-md">
                    {row.rowCode}
                  </div>
                  <div>
                    <div className="font-black text-xs sm:text-sm text-slate-900 dark:text-white flex items-center gap-2">
                      <span>{isEn ? row.nameEn : row.name}</span>
                      <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-blue-50 dark:bg-blue-900/60 text-blue-700 dark:text-blue-200 border border-blue-200 dark:border-blue-700/50">
                        {row.locatorSign}
                      </span>
                    </div>
                    <div className="text-[10.5px] text-slate-500 dark:text-slate-400">{isEn ? row.descriptionEn : row.description}</div>
                  </div>
                </div>

                <div className="flex items-center gap-3 text-xs font-mono">
                  <span className="text-slate-500 dark:text-slate-400">
                    {isEn ? 'Stored: ' : 'จัดเก็บจริง: '}
                    <strong className="text-emerald-600 dark:text-emerald-400">{rowOccupied}</strong> / {rowMaxCapacity} {isEn ? 'Pallets' : 'พาเลท'}
                  </span>
                  <span className="px-2 py-0.5 rounded bg-blue-50 dark:bg-blue-500/20 text-blue-700 dark:text-blue-300 font-bold border border-blue-200 dark:border-blue-500/30">
                    {Math.round((rowOccupied / rowMaxCapacity) * 100)}% Occupancy
                  </span>
                </div>
              </div>

              {/* Front Elevation Grid (Aligned 25-column canvas; B & C render Bays 1-23 leaving tail open) */}
              <div className="overflow-x-auto py-2">
                <div className="min-w-[1000px] flex flex-col space-y-1">
                  
                  {/* Top Column (Bay) Numbers Bar */}
                  <div className="flex items-center pl-16 pr-2 mb-1 gap-1">
                    <div className="flex-1 grid grid-cols-25 gap-1">
                      {Array.from({ length: 25 }, (_, i) => {
                        const bayNum = i + 1;
                        if (bayNum > row.totalBays) {
                          return (
                            <div
                              key={bayNum}
                              className="text-center font-mono text-[9px] text-slate-400 dark:text-slate-600/60 py-0.5 rounded border border-dashed border-slate-300 dark:border-slate-800/60"
                              title={isEn ? 'Open tail clearance' : 'พื้นที่โล่งท้ายแถว'}
                            >
                              —
                            </div>
                          );
                        }
                        return (
                          <div
                            key={bayNum}
                            className="text-center font-mono text-[10px] font-bold text-slate-600 dark:text-slate-400 bg-slate-100 dark:bg-slate-950 py-0.5 rounded border border-slate-200 dark:border-slate-800"
                          >
                            Bay {bayNum}
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* 4 Levels (L4 down to L1) */}
                  {([4, 3, 2, 1] as const).map((lvl) => {
                    const isLvlFiltered = typeof floorFilter === 'number' && floorFilter !== lvl;
                    return (
                      <div key={lvl} className={`flex items-center gap-1 ${isLvlFiltered ? 'opacity-25 grayscale' : ''}`}>
                        
                        {/* Left Level Indicator & Height Marker */}
                        <div className="w-16 shrink-0 flex flex-col items-end pr-2 text-right">
                          <span className="text-xs font-mono font-black text-blue-600 dark:text-blue-400">
                            L{lvl}
                          </span>
                          <span className="text-[9px] font-mono text-slate-500 leading-tight">
                            {lvl === 4 ? '+6.0m' : lvl === 3 ? '+4.2m' : lvl === 2 ? '+2.4m' : '+0.6m'}
                          </span>
                          {multiSelectMode && onQuickSelectRowLevel && (
                            <button
                              type="button"
                              onClick={() => onQuickSelectRowLevel(row.rowCode, lvl as ShelfLevel)}
                              className="mt-1 px-1.5 py-0.5 rounded bg-emerald-600 hover:bg-emerald-500 text-white text-[8.5px] font-bold whitespace-nowrap shrink-0 transition-colors"
                              title={isEn ? `Select all L${lvl} slots in Row ${row.rowCode}` : `เลือกทั้งชั้น L${lvl}`}
                            >
                              {isEn ? `All L${lvl}` : `ทั้งชั้น L${lvl}`}
                            </button>
                          )}
                        </div>

                        <div className="flex-1 grid grid-cols-25 gap-1">
                          {Array.from({ length: 25 }, (_, idx) => {
                            const bayNum = idx + 1;
                            if (bayNum > row.totalBays) {
                              return (
                                <div
                                  key={bayNum}
                                  className="flex-1 rounded-sm border border-dashed border-slate-300 dark:border-slate-800/40 bg-slate-100/60 dark:bg-slate-950/20"
                                />
                              );
                            }
                            const locatorPrefix = `${row.locatorSign}-${row.rowCode}${String(bayNum).padStart(2, '0')}-L${lvl}`;

                            return (
                              <div key={bayNum} className="flex-1 flex gap-0.5 relative group/bay">
                                {[1, 2].map(posNum => {
                                  const pPos = `P${posNum}` as 'P1' | 'P2';
                                  const palletLocator = `${locatorPrefix}-${pPos}`;
                                  const item = slotMap.get(`${row.rowCode}-${bayNum}-${lvl}-${pPos}`);
                                  const hasItem = !!item;

                                  const isItemMatch = Boolean(activeSearch && matchesInventorySearch(item, activeSearch));
                                  const isLocatorMatch = Boolean(
                                    !item && activeSearch && (
                                      `${row.rowCode}${bayNum}`.toLowerCase().includes(activeSearch.toLowerCase()) ||
                                      palletLocator.toLowerCase().includes(activeSearch.toLowerCase())
                                    )
                                  );
                                  const isMultiSelected = Boolean(selectedLocatorSet?.has(palletLocator.toUpperCase()));

                                  const statusInfo = evaluateSlotStatus(item, isItemMatch, 14, 28, language);

                                  return (
                                    <button
                                      key={pPos}
                                      type="button"
                                      onClick={() => onSlotClick(row.rowCode, bayNum, palletLocator, lvl as ShelfLevel, item)}
                                      onDoubleClick={(e) => {
                                        e.stopPropagation();
                                        if (multiSelectMode) return;
                                        if (onOpenScanner) {
                                          const cy3Zone = `CY3-${row.rowCode}` as StorageZone;
                                          onOpenScanner(cy3Zone, bayNum, lvl as ShelfLevel, hasItem ? 'OUT' : 'IN', palletLocator, pPos, item || null);
                                        }
                                      }}
                                      onMouseEnter={(e) => onSlotHover(e, row.rowCode, bayNum, palletLocator)}
                                      onMouseLeave={onSlotLeave}
                                      style={{
                                        backgroundColor: isMultiSelected ? '#059669' : statusInfo.bgHex,
                                        borderColor: isMultiSelected ? '#34D399' : statusInfo.ringHex || (isLocatorMatch ? '#34D399' : statusInfo.borderHex),
                                        color: isMultiSelected ? '#FFFFFF' : statusInfo.textColorHex,
                                        boxShadow: isMultiSelected
                                          ? '0 0 12px rgba(16, 185, 129, 0.75)'
                                          : isItemMatch
                                          ? '0 0 14px rgba(52, 211, 153, 0.85)'
                                          : undefined,
                                      }}
                                      className={`relative overflow-visible h-14 flex-1 rounded-sm border flex flex-col justify-between p-0.5 transition-all active:scale-95 group focus:outline-none ${
                                        isMultiSelected
                                          ? 'ring-2 ring-emerald-300 z-20 scale-[1.04]'
                                          : isItemMatch
                                          ? 'ring-2 ring-[#6EE7B7] z-20 scale-[1.05]'
                                          : isLocatorMatch
                                          ? 'ring-2 ring-emerald-400 z-10'
                                          : `shadow-sm hover:ring-2 hover:ring-cyan-400 hover:border-cyan-400 hover:z-20 hover:scale-[1.02] ${activeSearch && hasItem ? 'opacity-45' : ''}`
                                      }`}
                                      title={`${palletLocator}: ${
                                        hasItem ? `${item.modelHE} - ${item.partName} (${item.quantity} ${isEn ? 'pcs' : 'ชิ้น'})` : (isEn ? 'Empty' : 'ว่าง')
                                      }`}
                                    >
                                      {isMultiSelected && (
                                        <span className="absolute -top-1.5 -right-1.5 w-3.5 h-3.5 rounded-full bg-emerald-500 text-white text-[8px] font-black flex items-center justify-center shadow ring-1 ring-white z-30">
                                          ✓
                                        </span>
                                      )}
                                      {!isMultiSelected && isItemMatch && <SlotSearchPinBadge compact />}
                                      {hasItem ? (
                                        <>
                                          <div className="flex items-center justify-between w-full leading-none">
                                            <span className="text-[7px] font-mono font-bold truncate">
                                              {item.modelHE.substring(0, 4)}
                                            </span>
                                            {statusInfo.isAging && (
                                              <span className="w-1 h-1 rounded-full bg-rose-300 animate-ping" />
                                            )}
                                          </div>
                                          
                                          <div className="text-[8px] font-mono font-black text-center truncate w-full">
                                            {item.fullPallets ? `${item.fullPallets}P` : `${item.quantity}u`}
                                          </div>

                                          <div className="flex items-center justify-between w-full text-[6px] font-mono opacity-80 leading-none">
                                            <span>{pPos}</span>
                                            <span>{item.agingDays}d</span>
                                          </div>
                                        </>
                                      ) : (
                                        <div className={`h-full flex flex-col items-center justify-center ${isMultiSelected ? 'text-emerald-50' : 'text-slate-500 group-hover:text-blue-400'}`}>
                                          <span className="text-[8px] font-mono font-bold">{pPos}</span>
                                        </div>
                                      )}
                                    </button>
                                  );
                                })}

                                {/* Rack Beam Bottom Support Bar (L2, L3, L4 only - L1 is ground floor) */}
                                {lvl > 1 ? (
                                  <div className="absolute -bottom-[2px] left-0 right-0 h-[3px] bg-orange-500 rounded-full shadow-xs z-10" />
                                ) : (
                                  <div className="absolute -bottom-[2px] left-0 right-0 h-[1px] bg-slate-400 dark:bg-slate-700 rounded-full z-10" />
                                )}
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}

                  {/* Floor Level Foundation Concrete Slab */}
                  <div className="flex items-center pl-16 pr-2 pt-1 gap-1">
                    <div className="w-full h-2 bg-slate-200 dark:bg-slate-800 border-t border-slate-300 dark:border-slate-700 rounded-b flex items-center justify-center">
                      <span className="text-[7.5px] font-mono text-slate-500 uppercase tracking-widest">
                        Concrete Floor Level &bull; CY3 Tent Slab
                      </span>
                    </div>
                  </div>

                </div>
              </div>

            </div>
          );
        })}
      </div>

      {/* 3. Footer Legend */}
      <div className="px-4 py-2.5 bg-white dark:bg-slate-950 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-700 dark:text-slate-300">
        <div className="flex items-center gap-4 flex-wrap text-[11px]">
          <div className="flex items-center gap-1.5">
            <div className="w-3.5 h-3.5 rounded border" style={{ backgroundColor: COLOR_TOKENS.EMPTY.bg, borderColor: COLOR_TOKENS.EMPTY.border }} />
            <span className="text-slate-600 dark:text-slate-400">{isEn ? COLOR_TOKENS.EMPTY.labelEn : COLOR_TOKENS.EMPTY.label}</span>
          </div>
          <div className="flex items-center gap-1.5">
            <div className="w-3.5 h-3.5 rounded border" style={{ backgroundColor: COLOR_TOKENS.OCCUPIED.bg, borderColor: COLOR_TOKENS.OCCUPIED.border }} />
            <span className="text-slate-800 dark:text-slate-200">{isEn ? COLOR_TOKENS.OCCUPIED.labelEn : COLOR_TOKENS.OCCUPIED.label}</span>
          </div>
          <div className="flex items-center gap-1.5">
            <div className="w-3.5 h-3.5 rounded border" style={{ backgroundColor: COLOR_TOKENS.AGING_WARNING.bg, borderColor: COLOR_TOKENS.AGING_WARNING.border }} />
            <span className="text-amber-700 dark:text-amber-300">{isEn ? COLOR_TOKENS.AGING_WARNING.labelEn : COLOR_TOKENS.AGING_WARNING.label}</span>
          </div>
          <div className="flex items-center gap-1.5">
            <div className="w-3.5 h-3.5 rounded border" style={{ backgroundColor: COLOR_TOKENS.URGENT.bg, borderColor: COLOR_TOKENS.URGENT.border }} />
            <span className="text-orange-700 dark:text-orange-300">{isEn ? COLOR_TOKENS.URGENT.labelEn : COLOR_TOKENS.URGENT.label}</span>
          </div>
          <div className="flex items-center gap-1.5">
            <div className="w-3.5 h-3.5 rounded border" style={{ backgroundColor: COLOR_TOKENS.OVERDUE_CRITICAL.bg, borderColor: COLOR_TOKENS.OVERDUE_CRITICAL.border }} />
            <span className="text-rose-700 dark:text-rose-300">{isEn ? COLOR_TOKENS.OVERDUE_CRITICAL.labelEn : COLOR_TOKENS.OVERDUE_CRITICAL.label}</span>
          </div>
          <div className="flex items-center gap-1.5">
            <div className="w-3.5 h-3.5 rounded border-2" style={{ backgroundColor: COLOR_TOKENS.OCCUPIED.bg, borderColor: COLOR_TOKENS.SEARCH_MATCH.border }} />
            <span className="text-emerald-700 dark:text-emerald-300">{isEn ? COLOR_TOKENS.SEARCH_MATCH.labelEn : COLOR_TOKENS.SEARCH_MATCH.label}</span>
          </div>
        </div>

        <div className="font-mono text-slate-500 dark:text-slate-400 text-[10.5px]">
          {isEn ? 'Click any slot to open 4-level inspector (Unified Modal)' : 'คลิกช่องใดก็ได้เพื่อเปิดหน้าต่างตรวจสอบ 4 ชั้น (Unified Modal)'}
        </div>
      </div>
    </div>
  );
};
