import React, { useMemo, useState, useEffect } from 'react';
import { InventoryItem, MovementLog, WmsStats, AgingThresholdConfig } from '../types';
import {
  ZoneKey,
  ZoneKpiData,
  calculateZoneKpis,
} from '../utils/zoneKpiHelper';
import {
  Activity,
  ArrowDownRight,
  ArrowLeftRight,
  ArrowUpRight,
  Building2,
  ChevronDown,
  ChevronUp,
  Clock,
  Palette,
} from 'lucide-react';
import { useTranslation } from '../i18n/i18nContext';

export interface ZoneKpiFormalDashboardProps {
  zoneKey: ZoneKey;
  items: InventoryItem[];
  logs?: MovementLog[];
  stats?: WmsStats;
  agingConfig?: AgingThresholdConfig;
  className?: string;
  // Kept for backward-compatibility if passed
  onSelectItem?: (item: InventoryItem) => void;
  compact?: boolean;
}

/**
 * Universal 4-Section Dark Smoked Glass Bottom KPI Bar across all zone pages:
 * 1. ความจุ & อัตราจัดเก็บ (2-decimal %, thick luminous bar)
 * 2. รับเข้า - รับออก (IN/OUT + Net + Flow bar)
 * 3. อายุสต็อก (FIFO/Aging 3-bucket summary)
 * 4. สถานะสีพาเลท (Color Guide matching Master Overview 100%)
 */
export const ZoneKpiFormalDashboard: React.FC<ZoneKpiFormalDashboardProps> = ({
  zoneKey,
  items = [],
  logs = [],
  stats,
  agingConfig,
  className = '',
}) => {
  const { language } = useTranslation();
  const isEn = language === 'en';
  const [activeAgingConfig, setActiveAgingConfig] = useState<AgingThresholdConfig | undefined>(() => {
    if (agingConfig) return agingConfig;
    try {
      const saved = localStorage.getItem('lge_wms_aging_config');
      if (saved) return JSON.parse(saved);
    } catch {}
    return undefined;
  });

  useEffect(() => {
    if (agingConfig) {
      setActiveAgingConfig(agingConfig);
      return;
    }
    const updateFromStorage = () => {
      try {
        const saved = localStorage.getItem('lge_wms_aging_config');
        if (saved) {
          setActiveAgingConfig(JSON.parse(saved));
        }
      } catch {}
    };
    window.addEventListener('lge_aging_config_updated', updateFromStorage as EventListener);
    window.addEventListener('storage', updateFromStorage);
    return () => {
      window.removeEventListener('lge_aging_config_updated', updateFromStorage as EventListener);
      window.removeEventListener('storage', updateFromStorage);
    };
  }, [agingConfig]);

  const kpiData: ZoneKpiData = useMemo(() => {
    return calculateZoneKpis(items, logs, zoneKey, activeAgingConfig, stats, language);
  }, [items, logs, zoneKey, activeAgingConfig, stats, language]);

  const netMovement = kpiData.todayInScans - kpiData.todayOutScans;
  const inOutTotal = Math.max(1, kpiData.todayInScans + kpiData.todayOutScans);
  const inPct = Math.round((kpiData.todayInScans / inOutTotal) * 100);
  const outPct = Math.round((kpiData.todayOutScans / inOutTotal) * 100);

  const [isCollapsed, setIsCollapsed] = useState<boolean>(() => {
    try {
      localStorage.removeItem('lge_wms_kpi_footer_collapsed');
      const savedSession = sessionStorage.getItem('lge_wms_kpi_footer_collapsed');
      if (savedSession !== null) return savedSession === 'true';
    } catch {}
    return false;
  });

  const toggleCollapse = () => {
    setIsCollapsed(prev => {
      const next = !prev;
      try {
        sessionStorage.setItem('lge_wms_kpi_footer_collapsed', String(next));
      } catch {}
      if (typeof window !== 'undefined') {
        requestAnimationFrame(() => window.dispatchEvent(new Event('resize')));
        setTimeout(() => window.dispatchEvent(new Event('resize')), 180);
      }
      return next;
    });
  };

  const safeDaysMax = activeAgingConfig?.safeDaysMax ?? 14;
  const criticalDays = activeAgingConfig?.criticalDays ?? 30;
  const formattedPct = kpiData.occupancyRatePercent.toFixed(2);

  return (
    <section
      aria-label={isEn ? 'Zone KPI & Capacity Summary' : 'แถบสรุป KPI และสถานะความจุประจำโซน'}
      className={`hud-smoked-glass shrink-0 z-30 sticky bottom-0 w-full text-slate-900 dark:text-white transition-all duration-300 ${className}`}
    >
      {/* Collapsible Adaptive Frosted Header Strip */}
      <div
        onClick={toggleCollapse}
        className="w-full px-2.5 sm:px-4 py-1 hud-glass-strip flex items-center justify-between gap-2 cursor-pointer select-none transition-colors hover:bg-slate-200/50 dark:hover:bg-white/[0.04]"
      >
        <div className="flex items-center gap-1.5 sm:gap-2 text-xs font-bold text-slate-900 dark:text-white min-w-0">
          <Activity className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-sky-600 dark:text-sky-300 shrink-0" />
          <span className="truncate">
            {isEn ? 'Zone KPI & Capacity' : 'สรุป KPI & ความจุคลัง'}{' '}
            <span className="font-mono tabular-nums text-sky-700 dark:text-sky-300">
              ({kpiData.occupiedPallets.toLocaleString()}/{kpiData.totalCapacityPallets.toLocaleString()} P &bull; {formattedPct}%)
            </span>
          </span>
        </div>
        <button
          type="button"
          onClick={e => {
            e.stopPropagation();
            toggleCollapse();
          }}
          className="flex items-center gap-1 px-2.5 py-0.5 rounded-lg hud-glass-pill text-slate-800 dark:text-white text-[11px] sm:text-xs font-bold cursor-pointer whitespace-nowrap shrink-0"
        >
          {isCollapsed ? (
            <>
              <span>{isEn ? 'Show KPI Bar' : 'ขยายดูข้อมูล'}</span>
              <ChevronUp className="w-3.5 h-3.5 text-sky-600 dark:text-sky-300 shrink-0" />
            </>
          ) : (
            <>
              <span>{isEn ? 'Collapse 3D' : 'พับเพื่อดู 3D เต็มจอ'}</span>
              <ChevronDown className="w-3.5 h-3.5 text-sky-600 dark:text-sky-300 shrink-0" />
            </>
          )}
        </button>
      </div>

      {/* Expanded 4-Section Single-Row Compact Horizontal Strip */}
      {!isCollapsed && (
        <div className="flex overflow-x-auto no-scrollbar lg:grid lg:grid-cols-[1.1fr_0.95fr_1.05fr_1.3fr] xl:grid-cols-[1.15fr_0.95fr_1.1fr_1.35fr] divide-x divide-slate-200 dark:divide-white/10 animate-fadeIn">
          {/* 1. Capacity & Utilization */}
          <div className="shrink-0 w-[235px] sm:w-[255px] lg:w-auto px-3 py-2 xl:px-4 xl:py-2.5 flex flex-col justify-between gap-1.5 min-w-0">
            <div className="flex items-center justify-between gap-1.5">
              <span className="flex items-center gap-1.5 text-xs xl:text-sm font-extrabold text-slate-900 dark:text-white whitespace-nowrap truncate">
                <Building2 className="w-3.5 h-3.5 xl:w-4 xl:h-4 text-sky-600 dark:text-sky-300 shrink-0" />
                <span className="truncate">{isEn ? 'Capacity' : 'ความจุ & อัตราเก็บ'}</span>
              </span>
              <div className="flex items-center gap-1.5 font-mono tabular-nums whitespace-nowrap shrink-0">
                <span className="text-slate-900 dark:text-white text-xs xl:text-sm font-black">
                  {kpiData.occupiedPallets.toLocaleString()}/{kpiData.totalCapacityPallets.toLocaleString()} P
                </span>
                <span className="px-1.5 py-0.5 rounded-md bg-sky-100 dark:bg-sky-500/20 border border-sky-300 dark:border-sky-400/60 text-sky-700 dark:text-sky-300 text-[11px] xl:text-xs font-black">
                  {formattedPct}%
                </span>
              </div>
            </div>

            <div className="w-full h-3.5 xl:h-4 bg-slate-200/90 dark:bg-[#040811]/90 border border-slate-300 dark:border-white/15 rounded-full overflow-hidden p-[2px] shadow-inner">
              <div
                className="h-full rounded-full transition-all duration-500 bg-gradient-to-r from-sky-600 to-cyan-400 dark:from-sky-500 dark:to-cyan-300 shadow-[0_0_12px_rgba(56,189,248,0.45)]"
                style={{ width: `${Math.max(kpiData.occupiedPallets > 0 ? 4 : 0, kpiData.occupancyRatePercent)}%` }}
              />
            </div>

            <div className="flex justify-between items-center text-[11px] xl:text-xs font-mono font-bold tabular-nums whitespace-nowrap">
              <span className="text-emerald-700 dark:text-emerald-300">
                {isEn ? `${kpiData.emptyPallets.toLocaleString()} Free` : `ว่าง ${kpiData.emptyPallets.toLocaleString()} ช่อง`}
              </span>
              <span className="text-sky-700 dark:text-sky-300">
                {isEn ? `Used ${formattedPct}%` : `ใช้งาน ${formattedPct}%`}
              </span>
            </div>
          </div>

          {/* 2. IN / OUT Today */}
          <div className="shrink-0 w-[210px] sm:w-[230px] lg:w-auto px-3 py-2 xl:px-4 xl:py-2.5 flex flex-col justify-between gap-1.5 min-w-0">
            <div className="flex items-center justify-between gap-1.5">
              <span className="flex items-center gap-1.5 text-xs xl:text-sm font-extrabold text-slate-900 dark:text-white whitespace-nowrap truncate">
                <ArrowLeftRight className="w-3.5 h-3.5 xl:w-4 xl:h-4 text-emerald-600 dark:text-emerald-300 shrink-0" />
                <span className="truncate">{isEn ? 'IN / OUT' : 'รับ-เบิก (IN/OUT)'}</span>
              </span>
              <span className="text-[11px] xl:text-xs font-mono font-bold text-slate-600 dark:text-slate-200 whitespace-nowrap tabular-nums">
                {isEn ? 'Net' : 'สุทธิ'} <strong className="text-slate-900 dark:text-white font-black">{netMovement >= 0 ? `+${netMovement}` : netMovement} P</strong>
              </span>
            </div>

            <div className="hud-glass-card rounded-xl px-2.5 py-1.5 flex-1 flex flex-col justify-center gap-1">
              <div className="flex items-center justify-between font-mono font-bold tabular-nums text-[11px] xl:text-xs whitespace-nowrap">
                <span className="text-emerald-700 dark:text-emerald-300 flex items-center gap-0.5">
                  <ArrowDownRight className="w-3.5 h-3.5 shrink-0" /> +IN {kpiData.todayInScans}
                </span>
                <span className="text-orange-600 dark:text-orange-300 flex items-center gap-0.5">
                  -OUT {kpiData.todayOutScans} <ArrowUpRight className="w-3.5 h-3.5 shrink-0" />
                </span>
              </div>
              <div className="w-full h-2 bg-slate-200 dark:bg-white/[0.06] rounded-full overflow-hidden flex border border-slate-300 dark:border-white/15">
                <div className="h-full bg-emerald-500 dark:bg-emerald-400 transition-all duration-300" style={{ width: `${inPct}%` }} />
                <div className="h-full bg-orange-500 dark:bg-orange-400 transition-all duration-300" style={{ width: `${outPct}%` }} />
              </div>
            </div>
          </div>

          {/* 3. Stock Age (FIFO / Aging) */}
          <div className="shrink-0 w-[235px] sm:w-[250px] lg:w-auto px-3 py-2 xl:px-4 xl:py-2.5 flex flex-col justify-between gap-1.5 min-w-0">
            <div className="flex items-center justify-between gap-1.5">
              <span className="flex items-center gap-1.5 text-xs xl:text-sm font-extrabold text-slate-900 dark:text-white whitespace-nowrap truncate">
                <Clock className="w-3.5 h-3.5 xl:w-4 xl:h-4 text-amber-600 dark:text-amber-300 shrink-0" />
                <span className="truncate">{isEn ? 'Stock Age' : 'อายุสต็อก (FIFO)'}</span>
              </span>
              <span className="text-rose-600 dark:text-rose-300 text-[11px] xl:text-xs font-mono font-bold tabular-nums whitespace-nowrap">
                {isEn ? `>${criticalDays}d: ${kpiData.agingOverdueCount} P` : `>${criticalDays}ว: ${kpiData.agingOverdueCount} P`}
              </span>
            </div>

            <div className="grid grid-cols-3 gap-1.5 flex-1 font-mono tabular-nums">
              <div className="hud-glass-card rounded-lg px-1.5 py-1 border-emerald-300 dark:border-emerald-400/35 flex flex-col items-center justify-center text-center">
                <span className="text-[10px] xl:text-xs text-slate-700 dark:text-slate-200 font-sans font-semibold whitespace-nowrap">
                  &le;{safeDaysMax}{isEn ? 'd' : ' ว.'}
                </span>
                <span className="text-sm xl:text-base font-black text-emerald-700 dark:text-emerald-300 leading-tight">
                  {kpiData.agingSafeCount}
                </span>
              </div>
              <div className="hud-glass-card rounded-lg px-1.5 py-1 border-amber-300 dark:border-amber-400/35 flex flex-col items-center justify-center text-center">
                <span className="text-[10px] xl:text-xs text-slate-700 dark:text-slate-200 font-sans font-semibold whitespace-nowrap">
                  {safeDaysMax + 1}-{criticalDays}{isEn ? 'd' : ' ว.'}
                </span>
                <span className="text-sm xl:text-base font-black text-amber-600 dark:text-amber-300 leading-tight">
                  {kpiData.agingWarningCount}
                </span>
              </div>
              <div className="hud-glass-card rounded-lg px-1.5 py-1 border-rose-300 dark:border-rose-400/40 flex flex-col items-center justify-center text-center">
                <span className="text-[10px] xl:text-xs text-slate-700 dark:text-slate-200 font-sans font-semibold whitespace-nowrap">
                  &gt;{criticalDays}{isEn ? 'd' : ' ว.'}
                </span>
                <span className="text-sm xl:text-base font-black text-rose-600 dark:text-rose-300 leading-tight">
                  {kpiData.agingOverdueCount}
                </span>
              </div>
            </div>
          </div>

          {/* 4. Color Guide */}
          <div className="shrink-0 w-[265px] sm:w-[280px] lg:w-auto px-3 py-2 xl:px-4 xl:py-2.5 flex flex-col justify-between gap-1.5 min-w-0">
            <div className="flex items-center gap-1.5 text-xs xl:text-sm font-extrabold text-slate-900 dark:text-white whitespace-nowrap">
              <Palette className="w-3.5 h-3.5 xl:w-4 xl:h-4 text-sky-600 dark:text-sky-300 shrink-0" />
              <span>{isEn ? 'Pallet Color Guide' : 'สถานะสีพาเลท'}</span>
            </div>

            <div className="grid grid-cols-3 gap-1 flex-1 text-[11px] xl:text-xs font-bold text-slate-800 dark:text-white">
              <div className="flex items-center justify-center xl:justify-start gap-1 hud-glass-card px-1.5 xl:px-2 py-1 rounded-lg whitespace-nowrap">
                <span className="w-2.5 h-2.5 rounded-full bg-slate-400 shrink-0" />
                <span>{isEn ? 'Empty' : 'ว่าง'}</span>
              </div>
              <div className="flex items-center justify-center xl:justify-start gap-1 hud-glass-card px-1.5 xl:px-2 py-1 rounded-lg whitespace-nowrap">
                <span className="w-2.5 h-2.5 rounded-full bg-sky-400 shadow-[0_0_6px_#38bdf8] shrink-0" />
                <span>{isEn ? 'Normal' : 'ปกติ'}</span>
              </div>
              <div className="flex items-center justify-center xl:justify-start gap-1 hud-glass-card px-1.5 xl:px-2 py-1 rounded-lg whitespace-nowrap">
                <span className="w-2.5 h-2.5 rounded-full bg-amber-400 shadow-[0_0_6px_#fbbf24] shrink-0" />
                <span>{isEn ? 'Aging' : 'เฝ้าระวัง'}</span>
              </div>
              <div className="flex items-center justify-center xl:justify-start gap-1 hud-glass-card px-1.5 xl:px-2 py-1 rounded-lg whitespace-nowrap">
                <span className="w-2.5 h-2.5 rounded-full bg-orange-400 shadow-[0_0_6px_#fb923c] shrink-0" />
                <span>{isEn ? 'Urgent' : 'เร่งด่วน'}</span>
              </div>
              <div className="flex items-center justify-center xl:justify-start gap-1 hud-glass-card px-1.5 xl:px-2 py-1 rounded-lg whitespace-nowrap">
                <span className="w-2.5 h-2.5 rounded-full bg-rose-500 shadow-[0_0_6px_#f43f5e] shrink-0" />
                <span>{isEn ? 'Critical' : 'วิกฤต'}</span>
              </div>
              <div className="flex items-center justify-center xl:justify-start gap-1 hud-glass-card px-1.5 xl:px-2 py-1 rounded-lg whitespace-nowrap">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-400 shadow-[0_0_6px_#34d399] shrink-0" />
                <span>{isEn ? 'Selected' : 'เลือก'}</span>
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
