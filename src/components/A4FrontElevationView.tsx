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
  Search,
  Sparkles,
  Info
} from 'lucide-react';
import { useTranslation } from '../i18n/i18nContext';
import { matchesInventorySearch, summarizeSearchMatches } from '../utils/searchHighlight';
import { SearchMatchCountBadge, SlotSearchPinBadge } from './common/SearchHighlightBadge';

interface A4FrontElevationViewProps {
  items: InventoryItem[];
  searchQuery?: string;
  floorFilter?: 'ALL' | 1 | 2 | 3 | 4;
  filterStatus?: 'ALL' | 'OCCUPIED' | 'EMPTY' | 'AGING';
  selectedZone?: StorageZone;
  multiSelectMode?: boolean;
  selectedLocatorSet?: Set<string>;
  onQuickSelectLevel?: (zone: StorageZone, level: ShelfLevel) => void;
  onSelectZone?: (zone: StorageZone) => void;
  onSlotClick: (zone: StorageZone, bayNum: number, locatorSign: string, targetLevel?: ShelfLevel, targetItem?: InventoryItem) => void;
  onSlotHover: (e: React.MouseEvent, zone: StorageZone, bayNum: number, locatorSign: string) => void;
  onSlotLeave: () => void;
  onOpenScanner?: (zone: StorageZone, bay: number, level: ShelfLevel, mode: MovementType, locatorCode?: string, palletPosition?: string, item?: InventoryItem | null) => void;
}

interface A4RowElevationConfig {
  rowCode: StorageZone;
  locatorPrefix: string;
  name: string;
  nameEn: string;
  description: string;
  descriptionEn: string;
  totalBays: number;
}

const A4_ELEVATION_ROWS: A4RowElevationConfig[] = [
  { rowCode: 'B', locatorPrefix: 'DA4D-2-B', name: 'แร็ค B (DA4D-2-B)', nameEn: 'Rack B (DA4D-2-B)', description: 'Selective Rack 12 ช่องเสา x 4 ชั้น (ทิศเหนือติดถนน Forklift Aisle 1)', descriptionEn: 'Selective Rack 12 Bays × 4 Levels (North side, Forklift Aisle 1)', totalBays: 12 },
  { rowCode: 'C', locatorPrefix: 'DA4D-2-C', name: 'แร็ค C (DA4D-2-C)', nameEn: 'Rack C (DA4D-2-C)', description: 'Selective Rack 12 ช่องเสา x 4 ชั้น (ประกบหลังแร็ค D)', descriptionEn: 'Selective Rack 12 Bays × 4 Levels (Back-to-back with Rack D)', totalBays: 12 },
  { rowCode: 'D', locatorPrefix: 'DA4D-2-D', name: 'แร็ค D (DA4D-2-D)', nameEn: 'Rack D (DA4D-2-D)', description: 'Selective Rack 12 ช่องเสา x 4 ชั้น (ประกบหลังแร็ค C หันหน้า Aisle 2)', descriptionEn: 'Selective Rack 12 Bays × 4 Levels (Facing Aisle 2)', totalBays: 12 },
  { rowCode: 'E', locatorPrefix: 'DA4D-2-E', name: 'แร็ค E (DA4D-2-E)', nameEn: 'Rack E (DA4D-2-E)', description: 'Selective Rack 12 ช่องเสา x 4 ชั้น (ประกบหลังแร็ค F)', descriptionEn: 'Selective Rack 12 Bays × 4 Levels (Back-to-back with Rack F)', totalBays: 12 },
  { rowCode: 'F', locatorPrefix: 'DA4D-2-F', name: 'แร็ค F (DA4D-2-F)', nameEn: 'Rack F (DA4D-2-F)', description: 'Selective Rack 12 ช่องเสา x 4 ชั้น (ทิศใต้ติดถนน Aisle 3)', descriptionEn: 'Selective Rack 12 Bays × 4 Levels (South side, Aisle 3)', totalBays: 12 },
  { rowCode: 'G', locatorPrefix: 'DA4D-3-G', name: 'แร็ค G (DA4D-3-G)', nameEn: 'Rack G (DA4D-3-G)', description: 'Selective Rack ปีกขวา 5 ช่องเสา x 4 ชั้น (DA4D-3)', descriptionEn: 'Right Wing Selective Rack 5 Bays × 4 Levels (DA4D-3)', totalBays: 5 },
  { rowCode: 'H', locatorPrefix: 'DA4D-3-H', name: 'แร็ค H (DA4D-3-H)', nameEn: 'Rack H (DA4D-3-H)', description: 'Selective Rack ปีกขวา 5 ช่องเสา x 4 ชั้น (DA4D-3)', descriptionEn: 'Right Wing Selective Rack 5 Bays × 4 Levels (DA4D-3)', totalBays: 5 },
  { rowCode: 'I', locatorPrefix: 'DA4D-3-I', name: 'แร็ค I (DA4D-3-I)', nameEn: 'Rack I (DA4D-3-I)', description: 'Selective Rack ปีกขวา 5 ช่องเสา x 4 ชั้น (DA4D-3)', descriptionEn: 'Right Wing Selective Rack 5 Bays × 4 Levels (DA4D-3)', totalBays: 5 },
  { rowCode: 'J', locatorPrefix: 'DA4D-3-J', name: 'แร็ค J (DA4D-3-J)', nameEn: 'Rack J (DA4D-3-J)', description: 'Selective Rack ปีกขวา 5 ช่องเสา x 4 ชั้น (DA4D-3)', descriptionEn: 'Right Wing Selective Rack 5 Bays × 4 Levels (DA4D-3)', totalBays: 5 },
  { rowCode: 'K', locatorPrefix: 'DA4D-3-K', name: 'แร็ค K (DA4D-3-K)', nameEn: 'Rack K (DA4D-3-K)', description: 'Selective Rack ปีกขวา 5 ช่องเสา x 4 ชั้น (DA4D-3)', descriptionEn: 'Right Wing Selective Rack 5 Bays × 4 Levels (DA4D-3)', totalBays: 5 },
];

export const A4FrontElevationView: React.FC<A4FrontElevationViewProps> = ({
  items,
  searchQuery = '',
  floorFilter = 'ALL',
  filterStatus = 'ALL',
  selectedZone,
  multiSelectMode = false,
  selectedLocatorSet,
  onQuickSelectLevel,
  onSelectZone,
  onSlotClick,
  onSlotHover,
  onSlotLeave,
  onOpenScanner
}) => {
  const { language } = useTranslation();
  const isEn = language === 'en';
  const [internalActiveRow, setInternalActiveRow] = useState<StorageZone>('B');
  const [selectedFloor, setSelectedFloor] = useState<'ALL' | ShelfLevel>(floorFilter as any);

  const activeRow = useMemo(() => {
    if (selectedZone && ['B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K'].includes(selectedZone)) {
      return selectedZone;
    }
    return internalActiveRow;
  }, [selectedZone, internalActiveRow]);

  const handleRowSelect = (rowCode: StorageZone) => {
    setInternalActiveRow(rowCode);
    if (onSelectZone) {
      onSelectZone(rowCode);
    }
  };

  // Map key: `${zone}-${bayNum}-${level}-${palletPos}` and `${zone}-${bayNum}-${level}`
  const slotMap = useMemo(() => {
    const map = new Map<string, InventoryItem>();
    items.forEach(it => {
      const match = it.locatorCode ? it.locatorCode.match(/DA4D-[23]-([B-K])(?:0?(\d+))?-L(\d)(?:-P([12]))?/i) : null;
      let pos = it.palletPosition || 'P1';
      if (match?.[4]) pos = `P${match[4]}`;
      else if (it.locatorCode?.includes('-P2')) pos = 'P2';

      // Direct zone match
      if (['B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K'].includes(it.zone)) {
        map.set(`${it.zone}-${it.bayNumber}-${it.level}-${pos}`, it);
      }
      // Also match locatorCode e.g. DA4D-2-B03-L2 or DA4D-3-G01-L4
      if (match) {
        const z = match[1].toUpperCase() as StorageZone;
        const b = parseInt(match[2] || `${it.bayNumber}`, 10);
        const l = parseInt(match[3] || `${it.level}`, 10);
        map.set(`${z}-${b}-${l}-${pos}`, it);
      }
    });
    return map;
  }, [items]);

  const currentRowConfig = useMemo(() => {
    return A4_ELEVATION_ROWS.find(r => r.rowCode === activeRow) || A4_ELEVATION_ROWS[0];
  }, [activeRow]);

  const activeSearch = searchQuery.trim();

  const rackMatchSummary = useMemo(() => {
    const uniqueRackItems = Array.from(new Set<InventoryItem>(slotMap.values()));
    return summarizeSearchMatches(uniqueRackItems, activeSearch);
  }, [slotMap, activeSearch]);

  // Levels from top to bottom (L4 at top, L1 at bottom)
  const levels: ShelfLevel[] = [4, 3, 2, 1];

  const levelHeights: Record<number, string> = {
    4: 'L4 (+4.5m)',
    3: 'L3 (+3.0m)',
    2: 'L2 (+1.5m)',
    1: 'L1 (Floor 0.0m)'
  };

  return (
    <div className="space-y-3 font-sans p-3 sm:p-4">
      
      {/* 1. ROW SELECTOR TOOLBAR (B, C, D, E, F, G, H, I, J, K) */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-2.5 shadow-sm dark:shadow-md flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          <span className="text-xs font-bold text-slate-500 dark:text-slate-400 shrink-0 flex items-center gap-1">
            <Layers className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
            <span>{isEn ? 'Select Row:' : 'เลือกแถวแร็ค:'}</span>
          </span>

          {A4_ELEVATION_ROWS.map((r) => {
            const isSel = activeRow === r.rowCode;
            const rowEntries = Array.from(slotMap.entries()).filter(([k]) => k.startsWith(`${r.rowCode}-`));
            const count = rowEntries.length;
            const cap = r.totalBays * 4;
            const rowHasMatch = Boolean(activeSearch && rowEntries.some(([, it]) => matchesInventorySearch(it, activeSearch)));

            return (
              <button
                key={r.rowCode}
                onClick={() => handleRowSelect(r.rowCode)}
                className={`relative px-2.5 py-1 rounded-lg text-xs font-bold transition-all shrink-0 flex items-center gap-1.5 ${
                  rowHasMatch
                    ? isSel
                      ? 'bg-emerald-600 text-white ring-2 ring-emerald-300 shadow-[0_0_12px_rgba(52,211,153,0.6)]'
                      : 'bg-emerald-50 text-emerald-700 border border-emerald-400 dark:bg-emerald-950/80 dark:text-emerald-200 dark:border-emerald-400/80 ring-1 ring-emerald-400/60'
                    : isSel
                    ? 'bg-blue-600 text-white shadow-md'
                    : 'bg-slate-100 text-slate-600 hover:text-slate-900 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:text-white dark:hover:bg-slate-700'
                }`}
              >
                {rowHasMatch && <span className="w-2 h-2 rounded-full bg-emerald-500 dark:bg-emerald-300 animate-ping shrink-0" />}
                <span>{isEn ? `Row ${r.rowCode}` : `แถว ${r.rowCode}`}</span>
                <span className="text-[10px] font-mono opacity-80">
                  ({count}/{cap}P)
                </span>
              </button>
            );
          })}
        </div>

        {/* Row Info Badge */}
        <div className="text-right shrink-0">
          <span className="text-[10px] text-slate-500 dark:text-slate-400 block font-mono leading-none">
            {currentRowConfig.locatorPrefix}
          </span>
          <span className="text-xs font-bold text-blue-700 dark:text-blue-300">
            {currentRowConfig.totalBays} Bays &bull; 4 {isEn ? 'Levels' : 'Floors'} ({currentRowConfig.totalBays * 4} Pallets)
          </span>
        </div>
      </div>

      {/* 2. RACK ELEVATION SCHEMATIC (Front Elevation Elevation View) */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl p-3 sm:p-4 shadow-sm dark:shadow-xl overflow-x-auto">
        
        {/* Rack Header Banner */}
        <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3 mb-4">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#002060] border border-blue-400/50 flex items-center justify-center text-white font-black text-base shadow-md">
              {currentRowConfig.rowCode}
            </div>
            <div>
              <h3 className="text-sm sm:text-base font-black text-slate-900 dark:text-white flex items-center gap-2">
                <span>{isEn ? `Front Elevation View - Row ${currentRowConfig.rowCode}` : `มุมมองหน้าตรง (Front Elevation View) - แถว ${currentRowConfig.rowCode}`}</span>
                <span className="text-xs font-mono font-bold px-2 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200 dark:bg-blue-950 dark:text-blue-300 dark:border-blue-800">
                  L1 - L4
                </span>
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {isEn ? currentRowConfig.descriptionEn : currentRowConfig.description}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <SearchMatchCountBadge
              query={activeSearch}
              slotCount={rackMatchSummary.slotCount}
              totalQty={rackMatchSummary.totalQty}
            />
            <div className="text-[11px] text-slate-500 dark:text-slate-400 hidden md:block">
              {isEn ? 'Click any slot to inspect / IN / OUT / print label' : 'คลิกที่ช่องเพื่อดูประวัติ / รับเข้า / เบิกจ่าย / พิมพ์ป้าย'}
            </div>
          </div>
        </div>

        {/* Bay Grid with Blue Upright Columns, Diagonal Steel Bracing & Floor Elevation Lines */}
        <div className="min-w-[780px] space-y-3">
          {levels.map((level) => {
            // Check floor filter
            if (selectedFloor !== 'ALL' && selectedFloor !== level) return null;

            return (
              <div key={level} className="flex items-stretch gap-2.5">
                {/* Level Height Axis Label */}
                <div className="w-20 shrink-0 bg-slate-50 dark:bg-slate-950/90 border border-blue-200 dark:border-blue-900/50 rounded-lg p-1.5 flex flex-col justify-center items-end text-right pr-2 shadow-inner">
                  <span className="font-mono font-black text-xs text-blue-600 dark:text-blue-400 flex items-center justify-end gap-1">
                    <span className="w-1.5 h-1.5 rounded-full bg-blue-500 animate-pulse" />
                    {isEn ? `Level ${level}` : `ชั้น ${level}`}
                  </span>
                  <span className="font-mono text-[9.5px] text-slate-500 dark:text-slate-400">
                    {levelHeights[level]}
                  </span>
                  {multiSelectMode && onQuickSelectLevel && (
                    <button
                      type="button"
                      onClick={() => onQuickSelectLevel(currentRowConfig.rowCode, level)}
                      className="mt-1 px-1.5 py-0.5 rounded bg-emerald-600 hover:bg-emerald-500 text-white text-[9px] font-bold whitespace-nowrap shrink-0 transition-colors"
                      title={isEn ? `Select all L${level} slots in Row ${currentRowConfig.rowCode}` : `เลือกทั้งชั้น L${level}`}
                    >
                      {isEn ? `All L${level}` : `ทั้งชั้น L${level}`}
                    </button>
                  )}
                </div>

                {/* Bay Columns for this Level framed by Blue Upright Posts & Orange Beams */}
                <div className="flex-1 flex items-stretch">
                  {Array.from({ length: currentRowConfig.totalBays }, (_, i) => i + 1).map((bayNum) => {
                    const slotKey = `${currentRowConfig.rowCode}-${bayNum}-${level}`;
                    const item = slotMap.get(slotKey);
                    const locatorCode = `${currentRowConfig.locatorPrefix}-${String(bayNum).padStart(2, '0')}-L${level}`;

                    const isMatch = Boolean(
                      activeSearch && (
                        matchesInventorySearch(item, activeSearch) ||
                        locatorCode.toLowerCase().includes(activeSearch.toLowerCase())
                      )
                    );

                    const slotStatus = evaluateSlotStatus(item, isMatch, 14, 28, language);
                    const token = COLOR_TOKENS[slotStatus.status] || COLOR_TOKENS.OCCUPIED;

                    // Status filter check
                    if (filterStatus === 'OCCUPIED' && !item) return null;
                    if (filterStatus === 'EMPTY' && item) return null;
                    if (filterStatus === 'AGING' && (!item || item.agingDays <= 28)) return null;

                    return (
                      <div key={bayNum} className="flex-1 flex items-stretch relative group/bay">
                        {/* 1. Left Blue Support Column (เสาเหล็กสีน้ำเงิน) */}
                        <div className="w-2 bg-blue-700 border-x border-blue-500/80 flex flex-col justify-around items-center py-1 z-10 shrink-0 shadow-md">
                          <span className="w-0.5 h-1 bg-blue-950 rounded-full" />
                          <span className="w-0.5 h-1 bg-blue-950 rounded-full" />
                          <span className="w-0.5 h-1 bg-blue-950 rounded-full" />
                          <span className="w-0.5 h-1 bg-blue-950 rounded-full" />
                        </div>

                        {/* 2. Bay Slot Content with Diagonal Steel Bracing in Background */}
                        <div className="flex-1 flex flex-col relative px-0.5">
                          {/* Diagonal Steel Bracing SVG Background (โครงถักค้ำยัน) */}
                          <svg className="absolute inset-0 w-full h-full pointer-events-none opacity-20 text-blue-400 z-0">
                            <line x1="0" y1="0" x2="100%" y2="100%" stroke="currentColor" strokeWidth="1.5" strokeDasharray="3 3" />
                            <line x1="100%" y1="0" x2="0" y2="100%" stroke="currentColor" strokeWidth="1.5" strokeDasharray="3 3" />
                          </svg>

                          {/* Pallet 1 (P1) & Pallet 2 (P2) side-by-side */}
                          <div className="flex-1 flex gap-0.5 relative z-1">
                            {[1, 2].map(posNum => {
                              const pPos = `P${posNum}` as 'P1' | 'P2';
                              const palletLocator = `${locatorCode}-${pPos}`;
                              const palletItem = slotMap.get(`${currentRowConfig.rowCode}-${bayNum}-${level}-${pPos}`) || 
                                                 (posNum === 1 ? slotMap.get(`${currentRowConfig.rowCode}-${bayNum}-${level}`) : undefined);
                              const isPalletMatch = Boolean(activeSearch && matchesInventorySearch(palletItem, activeSearch));
                              const isLocatorMatch = Boolean(!palletItem && activeSearch && palletLocator.toLowerCase().includes(activeSearch.toLowerCase()));
                              const isMultiSelected = Boolean(selectedLocatorSet?.has(palletLocator.toUpperCase()));
                              const palletStatus = evaluateSlotStatus(palletItem, isPalletMatch, 14, 28, language);

                              return (
                                <div
                                  key={pPos}
                                  onClick={() => onSlotClick(currentRowConfig.rowCode, bayNum, palletLocator, level, palletItem)}
                                  onDoubleClick={(e) => {
                                    e.stopPropagation();
                                    if (multiSelectMode) return;
                                    if (onOpenScanner) {
                                      onOpenScanner(currentRowConfig.rowCode, bayNum, level, palletItem ? 'OUT' : 'IN', palletLocator, pPos, palletItem || null);
                                    }
                                  }}
                                  onMouseMove={(e) => onSlotHover(e, currentRowConfig.rowCode, bayNum, palletLocator)}
                                  onMouseLeave={onSlotLeave}
                                  style={{
                                    backgroundColor: isMultiSelected ? '#059669' : palletStatus.bgHex,
                                    borderColor: isMultiSelected ? '#34D399' : isPalletMatch ? '#34D399' : isLocatorMatch ? '#34D399' : palletStatus.borderHex,
                                    boxShadow: isMultiSelected
                                      ? '0 0 12px rgba(16, 185, 129, 0.75)'
                                      : isPalletMatch
                                      ? '0 0 14px rgba(52, 211, 153, 0.85)'
                                      : undefined,
                                  }}
                                  className={`relative overflow-visible flex-1 rounded-sm border p-1 transition-all cursor-pointer select-none min-h-[72px] flex flex-col justify-between hover:scale-[1.03] hover:z-30 hover:shadow-lg ${
                                    isMultiSelected
                                      ? 'ring-2 ring-emerald-300 z-20 scale-[1.03] text-white'
                                      : isPalletMatch
                                      ? 'ring-2 ring-[#6EE7B7] z-20 scale-[1.03]'
                                      : activeSearch && palletItem
                                      ? 'opacity-45'
                                      : ''
                                  }`}
                                  title={`${palletLocator}: ${palletItem ? `${palletItem.modelHE} (${palletItem.quantity} EA)` : (isEn ? 'Empty — Ready' : 'ว่าง พร้อมจัดเก็บ')}`}
                                >
                                  {isMultiSelected && (
                                    <span className="absolute -top-1.5 -right-1.5 w-4 h-4 rounded-full bg-emerald-500 text-white text-[9px] font-black flex items-center justify-center shadow ring-1 ring-white z-30">
                                      ✓
                                    </span>
                                  )}
                                  {!isMultiSelected && isPalletMatch && <SlotSearchPinBadge compact />}

                                  {/* Top: Bay Number + Pallet Position Indicator */}
                                  <div className="flex items-center justify-between text-[9px] leading-none">
                                    <span
                                      className="font-mono font-black"
                                      style={{ color: isMultiSelected ? '#FFFFFF' : isPalletMatch ? '#ECFDF5' : palletStatus.textColorHex }}
                                    >
                                      B{String(bayNum).padStart(2, '0')}
                                    </span>
                                    <span className={`font-mono text-[8px] font-bold ${isMultiSelected || isPalletMatch ? 'text-emerald-100' : 'text-slate-500 dark:text-slate-400'}`}>
                                      {pPos}
                                    </span>
                                  </div>

                                  {/* Center: Model or Empty state */}
                                  <div className="my-0.5 text-center">
                                    {palletItem ? (
                                      <div className="space-y-0.5">
                                        <span
                                          className="font-mono font-black text-[10px] block truncate leading-tight"
                                          style={{ color: isMultiSelected || isPalletMatch ? '#FFFFFF' : palletStatus.textColorHex }}
                                        >
                                          {palletItem.modelHE}
                                        </span>
                                        <span
                                          className="font-mono font-bold text-[9px] block leading-none"
                                          style={{ color: isMultiSelected || isPalletMatch ? '#D1FAE5' : palletStatus.textColorHex }}
                                        >
                                          {palletItem.quantity} EA
                                        </span>
                                      </div>
                                    ) : (
                                      <span className={`text-[9px] font-bold italic block ${isMultiSelected ? 'text-emerald-50' : 'text-slate-400 dark:text-slate-500'}`}>
                                        {isEn ? 'Free' : 'ว่าง'}
                                      </span>
                                    )}
                                  </div>

                                  {/* Bottom: Aging Days or Empty state */}
                                  <div className="flex items-center justify-between text-[8px] font-mono">
                                    {palletItem ? (
                                      <>
                                        <span className={`px-1 py-0.2 rounded font-bold ${
                                          palletItem.agingDays > 28
                                            ? 'bg-rose-100 text-rose-800 border border-rose-300 dark:bg-rose-950 dark:text-rose-300 dark:border-rose-800'
                                            : isMultiSelected || isPalletMatch
                                            ? 'bg-emerald-950 text-emerald-100 border border-emerald-400/50'
                                            : 'bg-slate-200/80 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                                        }`}>
                                          {palletItem.agingDays}d
                                        </span>
                                        <span className={`truncate max-w-[32px] ${isMultiSelected || isPalletMatch ? 'text-emerald-100' : 'text-slate-600 dark:text-slate-400'}`}>
                                          {palletItem.partName || 'Part'}
                                        </span>
                                      </>
                                    ) : (
                                      <span className={`block w-full text-center ${isMultiSelected ? 'text-emerald-100' : 'text-slate-400 dark:text-slate-600'}`}>
                                        L{level}
                                      </span>
                                    )}
                                  </div>
                                </div>
                              );
                            })}
                          </div>

                          {/* 3. Orange Horizontal Load Beam (คานรับน้ำหนักสีส้ม) below L2, L3, L4 (L1 is on floor) */}
                          {level > 1 ? (
                            <div className="h-1.5 bg-orange-600 border-t border-orange-400 rounded-xs flex items-center justify-between px-0.5 mt-0.5 shadow-xs">
                              <span className="w-1 h-1 rounded-full bg-orange-200" title="Beam Connector Lock" />
                              <span className="w-1 h-1 rounded-full bg-orange-200" title="Beam Connector Lock" />
                            </div>
                          ) : (
                            <div className="h-0.5 bg-slate-300 dark:bg-slate-700 mt-0.5" />
                          )}
                        </div>

                        {/* Rightmost column for the last bay */}
                        {bayNum === currentRowConfig.totalBays && (
                          <div className="w-2 bg-blue-700 border-x border-blue-500/80 flex flex-col justify-around items-center py-1 z-10 shrink-0 shadow-md">
                            <span className="w-0.5 h-1 bg-blue-950 rounded-full" />
                            <span className="w-0.5 h-1 bg-blue-950 rounded-full" />
                            <span className="w-0.5 h-1 bg-blue-950 rounded-full" />
                            <span className="w-0.5 h-1 bg-blue-950 rounded-full" />
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}

          {/* Concrete Floor Level Line with Yellow Post Base Protectors */}
          <div className="flex items-center gap-2.5 pt-1.5 border-t-2 border-slate-300 dark:border-slate-700">
            <div className="w-20 text-right pr-2.5 text-[10px] font-mono text-slate-500 dark:text-slate-400 font-bold">
              0.0m Concrete
            </div>
            <div className="flex-1 flex items-center">
              {Array.from({ length: currentRowConfig.totalBays + 1 }, (_, i) => i + 1).map((b) => (
                <div key={b} className="flex-1 flex justify-start items-center">
                  {/* Yellow Corner Base Protector Guard (การ์ดกันกระแทกสีเหลือง) */}
                  <div 
                    className="w-3.5 h-4 bg-yellow-400 border border-yellow-500 dark:border-yellow-200 rounded-t-xs shadow-md flex items-center justify-center -mt-1"
                    title={`Yellow Base Guard - Pillar ${b}`}
                  >
                    <span className="w-1 h-1 rounded-full bg-slate-900" />
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Architectural Rack Components Legend */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200 dark:border-slate-800 text-[11px] text-slate-500 dark:text-slate-400">
            <div className="flex items-center gap-4">
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-3 bg-blue-600 border border-blue-400 rounded-xs inline-block" />
                <span className="text-slate-700 dark:text-slate-300 font-bold">{isEn ? 'Blue Uprights' : 'เสาแร็คสีน้ำเงิน (Blue Uprights)'}</span>
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-4 h-1.5 bg-orange-600 border border-orange-400 rounded-xs inline-block" />
                <span className="text-slate-700 dark:text-slate-300 font-bold">{isEn ? 'Orange Load Beams' : 'คานรับน้ำหนักสีส้ม (Orange Beams)'}</span>
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-3 h-3 border border-dashed border-blue-500 dark:border-blue-400 rounded-xs inline-flex items-center justify-center text-[8px] text-blue-600 dark:text-blue-300">✕</span>
                <span className="text-slate-700 dark:text-slate-300 font-bold">{isEn ? 'Steel Bracing' : 'โครงถักค้ำยัน (Steel Bracing)'}</span>
              </span>
              <span className="flex items-center gap-1.5">
                <span className="w-2.5 h-3 bg-yellow-400 border border-yellow-500 dark:border-yellow-200 rounded-t-xs inline-block" />
                <span className="text-slate-700 dark:text-slate-300 font-bold">{isEn ? 'Yellow Base Guards' : 'การ์ดกันกระแทกสีเหลือง (Base Guards)'}</span>
              </span>
            </div>
            <div className="font-mono text-[10px] text-blue-600 dark:text-blue-400">
              Selective Pallet Rack Structural Standard
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
