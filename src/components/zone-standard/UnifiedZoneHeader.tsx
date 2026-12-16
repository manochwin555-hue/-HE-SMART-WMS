import React from 'react';
import { 
  Package, 
  ShieldAlert, 
  ArrowDownRight, 
  ArrowUpRight, 
  Layers, 
  AlertTriangle,
  Search,
  X,
  QrCode,
  Filter,
  Maximize2,
  Minimize2,
  RefreshCw,
  Building2,
  ChevronRight
} from 'lucide-react';
import { getAgingLegendItems } from './agingColorSystem';
import { useTranslation } from '../../i18n/i18nContext';
import { LanguageToggle } from '../common/LanguageToggle';
import { ThemeToggle } from '../common/ThemeToggle';

export interface UnifiedZoneKpiStats {
  totalInventoryUnits: number;
  safetyStockAlertCount: number;
  todayScanInCount: number;
  todayScanOutCount: number;
  occupiedPallets: number;
  totalCapacityPallets: number;
  agingOverdueCount: number;
  agingWarningCount?: number;
  emptyPalletsCount?: number;
}

export type ZoneFilterStatus = 'ALL' | 'OCCUPIED' | 'EMPTY' | 'AGING';

export interface UnifiedZoneHeaderProps {
  zoneTitle: string;
  zoneSubtitle?: string;
  locatorSign?: string;
  facilityCode?: string;
  stats: UnifiedZoneKpiStats;
  searchQuery: string;
  onSearchChange: (query: string) => void;
  filterStatus: ZoneFilterStatus;
  onFilterStatusChange: (status: ZoneFilterStatus) => void;
  activeLevel?: number | 'ALL';
  onLevelChange?: (level: number | 'ALL') => void;
  onOpenQuickScanner?: () => void;
  onRefresh?: () => void;
  isFullscreen?: boolean;
  onToggleFullscreen?: () => void;
  onNavigateBack?: () => void;
  backButtonLabel?: string;
  isRackZone?: boolean;
}

export const UnifiedZoneHeader: React.FC<UnifiedZoneHeaderProps> = ({
  zoneTitle,
  zoneSubtitle,
  locatorSign,
  facilityCode,
  stats,
  searchQuery,
  onSearchChange,
  filterStatus,
  onFilterStatusChange,
  activeLevel = 'ALL',
  onLevelChange,
  onOpenQuickScanner,
  onRefresh,
  isFullscreen,
  onToggleFullscreen,
  onNavigateBack,
  backButtonLabel,
  isRackZone = false
}) => {
  const { language } = useTranslation();
  const isEn = language === 'en';
  const resolvedBackLabel = backButtonLabel || (isEn ? 'Campus Overview' : 'กลับหน้าภาพรวมแคมปัส');
  const legendItems = getAgingLegendItems(isEn);
  const occupancyPercent = stats.totalCapacityPallets > 0
    ? Math.round((stats.occupiedPallets / stats.totalCapacityPallets) * 100)
    : 0;

  return (
    <div className="w-full space-y-2.5">
      {/* ========================================================================= */}
      {/* 1. TOP KPI BAR (6 Standard KPI Cards)                                    */}
      {/* ========================================================================= */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
        {/* KPI 1: ยอดคงเหลือ */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-2.5 shadow-xs dark:shadow-sm hover:border-slate-300 dark:hover:border-slate-700 transition-colors">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 mb-1">
            <span className="text-[11px] font-semibold">{isEn ? 'Stock Balance' : 'ยอดคงเหลือ'}</span>
            <Package className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
          </div>
          <div className="text-lg sm:text-xl font-black text-slate-900 dark:text-white font-mono tracking-tight leading-none">
            {stats.totalInventoryUnits.toLocaleString()}
          </div>
          <div className="text-[10px] text-slate-500 dark:text-slate-400 mt-1 truncate">
            {zoneSubtitle || (isEn ? 'Units in stock' : 'ชิ้นในระบบ')}
          </div>
        </div>

        {/* KPI 2: เตือน SAFETY STOCK */}
        <div className={`border rounded-lg p-2.5 shadow-xs dark:shadow-sm transition-colors ${
          stats.safetyStockAlertCount > 0 
            ? 'bg-amber-50 border-amber-300 text-amber-900 dark:bg-amber-950/40 dark:border-amber-500/40 dark:text-amber-200'
            : 'bg-white border-slate-200 text-slate-700 dark:bg-slate-900 dark:border-slate-800 dark:text-slate-300'
        }`}>
          <div className="flex items-center justify-between mb-1">
            <span className="text-[11px] font-semibold">{isEn ? 'Safety Stock Alert' : 'เตือน Safety Stock'}</span>
            <ShieldAlert className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
          </div>
          <div className="text-lg sm:text-xl font-black font-mono tracking-tight leading-none text-amber-600 dark:text-amber-400">
            {stats.safetyStockAlertCount}
          </div>
          <div className="text-[10px] text-slate-500 dark:text-slate-400 mt-1 truncate">
            {stats.safetyStockAlertCount > 0
              ? (isEn ? 'Below threshold' : 'รายการต่ำกว่าเกณฑ์')
              : (isEn ? 'Within threshold' : 'สต็อกอยู่ในเกณฑ์')}
          </div>
        </div>

        {/* KPI 3: สแกนรับวันนี้ */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-2.5 shadow-xs dark:shadow-sm hover:border-slate-300 dark:hover:border-slate-700 transition-colors">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 mb-1">
            <span className="text-[11px] font-semibold">{isEn ? 'Today IN Scans' : 'สแกนรับวันนี้'}</span>
            <ArrowDownRight className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
          </div>
          <div className="text-lg sm:text-xl font-black text-emerald-600 dark:text-emerald-400 font-mono tracking-tight leading-none">
            +{stats.todayScanInCount}
          </div>
          <div className="text-[10px] text-slate-500 dark:text-slate-400 mt-1 truncate">
            {isEn ? 'Received into stock today' : 'สแกนเข้าคลังวันนี้'}
          </div>
        </div>

        {/* KPI 4: สแกนเบิกวันนี้ */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-2.5 shadow-xs dark:shadow-sm hover:border-slate-300 dark:hover:border-slate-700 transition-colors">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 mb-1">
            <span className="text-[11px] font-semibold">{isEn ? 'Today OUT Scans' : 'สแกนเบิกวันนี้'}</span>
            <ArrowUpRight className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400" />
          </div>
          <div className="text-lg sm:text-xl font-black text-rose-600 dark:text-rose-400 font-mono tracking-tight leading-none">
            -{stats.todayScanOutCount}
          </div>
          <div className="text-[10px] text-slate-500 dark:text-slate-400 mt-1 truncate">
            {isEn ? 'Issued to production' : 'เบิกจ่ายสู่สายการผลิต'}
          </div>
        </div>

        {/* KPI 5: อัตราจัดเก็บ (%) */}
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg p-2.5 shadow-xs dark:shadow-sm hover:border-slate-300 dark:hover:border-slate-700 transition-colors">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 mb-1">
            <span className="text-[11px] font-semibold">{isEn ? 'Occupancy Rate' : 'อัตราจัดเก็บ'}</span>
            <Layers className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
          </div>
          <div className="flex items-baseline gap-1.5 leading-none">
            <span className="text-lg sm:text-xl font-black text-slate-900 dark:text-white font-mono tracking-tight">
              {stats.occupiedPallets}
            </span>
            <span className="text-[11px] text-slate-500 dark:text-slate-400 font-mono">
              / {stats.totalCapacityPallets} P
            </span>
            <span className={`ml-auto text-xs font-black font-mono ${
              occupancyPercent >= 90 ? 'text-rose-600 dark:text-rose-400' : occupancyPercent >= 75 ? 'text-amber-600 dark:text-amber-400' : 'text-blue-600 dark:text-blue-400'
            }`}>
              {occupancyPercent}%
            </span>
          </div>
          <div className="w-full bg-slate-200 dark:bg-slate-800 h-1.5 rounded-full mt-2 overflow-hidden">
            <div 
              className={`h-full rounded-full transition-all duration-500 ${
                occupancyPercent >= 90 ? 'bg-rose-500' : occupancyPercent >= 75 ? 'bg-amber-400' : 'bg-blue-500'
              }`}
              style={{ width: `${Math.min(100, occupancyPercent)}%` }}
            />
          </div>
        </div>

        {/* KPI 6: เตือน AGING FIFO */}
        <div className={`border rounded-lg p-2.5 shadow-xs dark:shadow-sm transition-colors ${
          stats.agingOverdueCount > 0
            ? 'bg-rose-50 border-rose-300 text-rose-900 dark:bg-rose-950/40 dark:border-rose-500/40 dark:text-rose-200'
            : 'bg-white border-slate-200 text-slate-700 dark:bg-slate-900 dark:border-slate-800 dark:text-slate-300'
        }`}>
          <div className="flex items-center justify-between mb-1">
            <span className="text-[11px] font-semibold">{isEn ? 'FIFO Aging Alert' : 'เตือน FIFO/เฝ้าระวัง'}</span>
            <AlertTriangle className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400" />
          </div>
          <div className="text-lg sm:text-xl font-black font-mono tracking-tight leading-none text-rose-600 dark:text-rose-400">
            {stats.agingOverdueCount}
          </div>
          <div className="text-[10px] text-slate-500 dark:text-slate-400 mt-1 truncate">
            {stats.agingOverdueCount > 0
              ? (isEn ? 'Overdue (>28 days)' : 'รายการเกินกำหนด (>28 วัน)')
              : (isEn ? 'No overdue stock' : 'ไม่มีสินค้าค้างเกินกำหนด')}
          </div>
        </div>
      </div>

      {/* ========================================================================= */}
      {/* 2. FILTER & SEARCH CONTROL BAR                                           */}
      {/* ========================================================================= */}
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-2.5 shadow-xs dark:shadow-md flex flex-wrap items-center justify-between gap-2.5">
        
        {/* Left: Zone Title & Breadcrumb */}
        <div className="flex items-center gap-2">
          {onNavigateBack && (
            <button
              onClick={onNavigateBack}
              className="h-8 px-2.5 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 hover:text-slate-950 dark:text-slate-300 dark:hover:text-white border border-slate-300 dark:border-slate-700 text-xs font-semibold flex items-center gap-1 transition-colors cursor-pointer"
              title={resolvedBackLabel}
            >
              <span>←</span>
              <span className="hidden md:inline">{resolvedBackLabel}</span>
            </button>
          )}

          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-blue-50 dark:bg-blue-600/20 border border-blue-200 dark:border-blue-500/40 flex items-center justify-center text-blue-600 dark:text-blue-400">
              <Building2 className="w-4 h-4" />
            </div>
            <div>
              <div className="flex items-center gap-1.5">
                <h2 className="text-sm sm:text-base font-black text-slate-900 dark:text-white leading-tight">
                  {zoneTitle}
                </h2>
                {locatorSign && (
                  <span className="text-[10px] font-mono font-bold bg-blue-50 dark:bg-blue-900/60 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-500/30 px-1.5 py-0.5 rounded">
                    {locatorSign}
                  </span>
                )}
                {facilityCode && (
                  <span className="text-[10px] font-mono text-slate-500 dark:text-slate-400 hidden sm:inline">
                    [{facilityCode}]
                  </span>
                )}
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {isRackZone
                  ? (isEn ? 'Selective Rack 4-Level Stack' : 'โครงสร้างแร็คจัดเก็บ 4 ชั้น (Selective Rack)')
                  : (isEn ? 'Single-Level Floor Staging (1:1 Pallet)' : 'ลานวางพื้น 1:1 พาเลท (Single Level)')}
              </p>
            </div>
          </div>
        </div>

        {/* Center & Right Controls */}
        <div className="flex flex-wrap items-center gap-1.5 ml-auto">
          
          {/* Search Input */}
          <div className="relative w-44 sm:w-56">
            <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder={isEn ? 'Search Model / Locator...' : 'ค้นหา Model / Locator...'}
              className="w-full h-8 pl-8 pr-7 bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-lg text-xs text-slate-900 dark:text-white placeholder-slate-400 dark:placeholder-slate-500 focus:outline-hidden focus:border-blue-500 focus:ring-1 focus:ring-blue-500 font-mono transition-colors"
            />
            {searchQuery && (
              <button
                onClick={() => onSearchChange('')}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
                title={isEn ? 'Clear search' : 'ล้างคำค้นหา'}
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Status Filter Segmented Buttons */}
          <div className="inline-flex bg-slate-100 dark:bg-slate-950 p-0.5 rounded-lg border border-slate-200 dark:border-slate-800">
            <button
              onClick={() => onFilterStatusChange('ALL')}
              className={`h-7 px-2.5 rounded-md text-[11px] font-bold transition-all cursor-pointer ${
                filterStatus === 'ALL'
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-white dark:text-slate-400 dark:hover:text-white dark:hover:bg-slate-800'
              }`}
            >
              {isEn ? 'All' : 'ทั้งหมด'}
            </button>
            <button
              onClick={() => onFilterStatusChange('OCCUPIED')}
              className={`h-7 px-2.5 rounded-md text-[11px] font-bold transition-all cursor-pointer ${
                filterStatus === 'OCCUPIED'
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-white dark:text-slate-400 dark:hover:text-white dark:hover:bg-slate-800'
              }`}
            >
              {isEn ? 'Occupied' : 'มีของ'} ({stats.occupiedPallets})
            </button>
            <button
              onClick={() => onFilterStatusChange('EMPTY')}
              className={`h-7 px-2.5 rounded-md text-[11px] font-bold transition-all cursor-pointer ${
                filterStatus === 'EMPTY'
                  ? 'bg-blue-600 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-white dark:text-slate-400 dark:hover:text-white dark:hover:bg-slate-800'
              }`}
            >
              {isEn ? 'Empty' : 'ว่าง'} ({stats.emptyPalletsCount ?? (stats.totalCapacityPallets - stats.occupiedPallets)})
            </button>
            <button
              onClick={() => onFilterStatusChange('AGING')}
              className={`h-7 px-2.5 rounded-md text-[11px] font-bold transition-all cursor-pointer ${
                filterStatus === 'AGING'
                  ? 'bg-amber-400 text-slate-950 font-black shadow-xs'
                  : 'text-amber-600 hover:text-amber-700 hover:bg-white dark:text-amber-400/80 dark:hover:text-amber-300 dark:hover:bg-slate-800'
              }`}
            >
              {isEn ? 'Aging' : 'เฝ้าระวัง'}
            </button>
          </div>

          {/* Rack Level Filter (L4, L3, L2, L1) when in Rack Zone */}
          {isRackZone && onLevelChange && (
            <div className="inline-flex bg-slate-100 dark:bg-slate-950 p-0.5 rounded-lg border border-slate-200 dark:border-slate-800">
              <button
                onClick={() => onLevelChange('ALL')}
                className={`h-7 px-2 rounded-md text-[10px] font-bold transition-all cursor-pointer ${
                  activeLevel === 'ALL'
                    ? 'bg-indigo-600 text-white shadow-xs'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-white dark:text-slate-400 dark:hover:text-white dark:hover:bg-slate-800'
                }`}
              >
                {isEn ? 'All Levels' : 'ทุกชั้น'}
              </button>
              {([4, 3, 2, 1] as const).map((lvl) => (
                <button
                  key={lvl}
                  onClick={() => onLevelChange(lvl)}
                  className={`h-7 px-2 rounded-md text-[10px] font-mono font-bold transition-all cursor-pointer ${
                    Number(activeLevel) === lvl
                      ? 'bg-indigo-600 text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-900 hover:bg-white dark:text-slate-400 dark:hover:text-white dark:hover:bg-slate-800'
                  }`}
                >
                  L{lvl}
                </button>
              ))}
            </div>
          )}

          {/* Quick Scanner Action Button */}
          {onOpenQuickScanner && (
            <button
              onClick={onOpenQuickScanner}
              className="h-8 px-3 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-bold shadow-md inline-flex items-center gap-1.5 transition-all active:scale-95 shrink-0 cursor-pointer"
              title={isEn ? 'Scan QR / Kanban for IN-OUT' : 'สแกน QR / Kanban รับเข้า-เบิกออก'}
            >
              <QrCode className="w-3.5 h-3.5" />
              <span>{isEn ? 'Scan QR / Kanban' : 'สแกน QR / Kanban'}</span>
            </button>
          )}

          {/* Refresh button */}
          {onRefresh && (
            <button
              onClick={onRefresh}
              className="h-8 w-8 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 hover:text-slate-950 dark:text-slate-300 dark:hover:text-white border border-slate-300 dark:border-slate-700 flex items-center justify-center transition-colors shrink-0 cursor-pointer"
              title={isEn ? 'Refresh' : 'รีเฟรชข้อมูล'}
            >
              <RefreshCw className="w-3.5 h-3.5" />
            </button>
          )}

          {/* Fullscreen button */}
          {onToggleFullscreen && (
            <button
              onClick={onToggleFullscreen}
              className="h-8 w-8 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 hover:text-slate-950 dark:text-slate-300 dark:hover:text-white border border-slate-300 dark:border-slate-700 flex items-center justify-center transition-colors shrink-0 cursor-pointer"
              title={isFullscreen ? (isEn ? 'Exit Fullscreen' : 'ย่อหน้าจอ') : (isEn ? 'Fullscreen' : 'ขยายเต็มจอ')}
            >
              {isFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
            </button>
          )}

          <ThemeToggle variant="compact" size="xs" />
          <LanguageToggle size="xs" />
        </div>
      </div>

      {/* ========================================================================= */}
      {/* 3. AGING COLOR SCHEME LEGEND (ระบบสีสถานะ Aging)                         */}
      {/* ========================================================================= */}
      <div className="bg-white/95 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-800/90 rounded-lg px-3 py-1.5 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-1 text-[11px] font-bold text-slate-600 dark:text-slate-400">
          <span>{isEn ? 'Aging Color System:' : 'ระบบสีเฝ้าระวัง:'}</span>
        </div>
        
        <div className="flex flex-wrap items-center gap-2 sm:gap-3 text-[11px]">
          {legendItems.map((item) => (
            <div key={item.category} className="flex items-center gap-1.5">
              <span 
                className={`w-3 h-3 rounded-xs shrink-0 ${item.badgeClass}`}
                style={{ backgroundColor: item.hexColor }}
              />
              <span className="text-slate-700 dark:text-slate-300 font-medium">
                {item.label}
              </span>
              <span className="text-[10px] text-slate-500 font-mono">
                ({item.daysRange})
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
