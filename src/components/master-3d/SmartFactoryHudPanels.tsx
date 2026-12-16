import React from 'react';
import {
  Activity,
  ArrowDownRight,
  ArrowUpRight,
  ChevronDown,
  ChevronUp,
  Clock,
  Grid,
  Palette,
  PieChart,
  ShieldCheck,
  Table2,
} from 'lucide-react';
import { AgingThresholdConfig } from '../../types';
import {
  AgingTier,
  BuildingKey,
  SmartFactoryTelemetry,
  resolveEffectiveAgingThresholds,
} from './smartFactoryTelemetry';
import { useTranslation } from '../../i18n/i18nContext';

export interface BuildingMetaInfo {
  key: BuildingKey;
  name: string;
  shortName: string;
  targetNavigation: 'A2_RAIL' | 'A4_FLOOR' | 'A4_RACK' | 'CY3_TENT' | 'A5_TENT';
  description: string;
  accentHex: string;
}

interface BottomHudPanelProps {
  open: boolean;
  onToggleOpen: () => void;
  telemetry: SmartFactoryTelemetry;
  agingConfig?: AgingThresholdConfig;
  activeAgingFilter: AgingTier | null;
  onToggleAgingFilter: (tier: AgingTier) => void;
  selectedBuilding: BuildingKey | null;
  hoveredBuilding: BuildingKey | null;
  buildingsMeta: Record<BuildingKey, BuildingMetaInfo>;
  onSelectBuilding: (bKey: BuildingKey) => void;
  onResetView: () => void;
}

export const BottomFactoryHudPanel: React.FC<BottomHudPanelProps> = ({
  open,
  onToggleOpen,
  telemetry,
  agingConfig,
  activeAgingFilter,
  onToggleAgingFilter,
  selectedBuilding,
  hoveredBuilding,
  buildingsMeta,
  onSelectBuilding,
  onResetView,
}) => {
  const { language } = useTranslation();
  const isEn = language === 'en';
  const {
    safeDaysMin,
    safeDaysMax,
    warningDaysMin,
    warningDaysMax,
    urgentDaysMin,
    urgentDaysMax,
    dueDay,
    criticalDays,
    indoorRubberCapDays,
  } = resolveEffectiveAgingThresholds(agingConfig);

  // Always default to & show overall Campus Totals on Left Donut + Right Aging summary
  const totalOccupied = telemetry.occupiedPallets;
  const totalCapacity = telemetry.totalCapacity;
  const totalEmpty = telemetry.emptyPallets;
  const totalPct = telemetry.occupancyPct;
  const totalUnits = telemetry.totalUnits;

  const totalIn = telemetry.todayInScans;
  const totalOut = telemetry.todayOutScans;
  const netMovement = totalIn - totalOut;
  const inOutTotal = Math.max(1, totalIn + totalOut);
  const inPct = Math.round((totalIn / inOutTotal) * 100);
  const outPct = Math.round((totalOut / inOutTotal) * 100);

  // FIFO/Aging 3-bucket counts for total campus matching ZoneKpiFormalDashboard
  const agingSafeCount = telemetry.agingCounts.NORMAL;
  const agingWarningCount = telemetry.agingCounts.WARNING + telemetry.agingCounts.URGENT;
  const agingOverdueCount = telemetry.agingCounts.OVERDUE;

  // Enlarged SVG Donut Geometry (r = 58 in 148x148 viewBox -> C = 364.42)
  const radius = 58;
  const circumference = 2 * Math.PI * radius;
  const denom = Math.max(1, totalCapacity);
  const rawNormal = (agingSafeCount / denom) * circumference;
  const rawWarn = (agingWarningCount / denom) * circumference;
  const rawOver = (agingOverdueCount / denom) * circumference;

  const segNormal = agingSafeCount > 0 ? Math.max(8, rawNormal) : 0;
  const segWarn = agingWarningCount > 0 ? Math.max(8, rawWarn) : 0;
  const segOver = agingOverdueCount > 0 ? Math.max(8, rawOver) : 0;
  const totalSeg = segNormal + segWarn + segOver;
  const normScale = totalSeg > circumference ? circumference / totalSeg : 1;

  const arcNormal = segNormal * normScale;
  const arcWarn = segWarn * normScale;
  const arcOver = segOver * normScale;

  // Detailed 6-Status Color Guide synced with system aging thresholds
  const colorGuideItems: Array<{
    key: string;
    label: string;
    rangeLabel: string;
    actionDesc: string;
    dotClass: string;
    tier?: AgingTier;
  }> = [
    {
      key: 'EMPTY',
      label: isEn ? 'Empty' : 'ว่าง',
      rangeLabel: isEn ? 'Ready' : 'พร้อมใช้',
      actionDesc: isEn ? 'Available slot for storage' : 'ช่องว่างพร้อมจัดเก็บ',
      dotClass: 'bg-slate-400',
    },
    {
      key: 'NORMAL',
      label: isEn ? 'Normal' : 'ปกติ',
      rangeLabel: isEn ? `${safeDaysMin}-${safeDaysMax}d` : `${safeDaysMin}-${safeDaysMax} วัน`,
      actionDesc: isEn ? 'Rotate per FIFO plan' : 'หมุนเวียนตามแผน FIFO',
      dotClass: 'bg-sky-400 shadow-[0_0_8px_#38bdf8]',
      tier: 'NORMAL',
    },
    {
      key: 'AGING',
      label: isEn ? 'Aging' : 'เฝ้าระวัง',
      rangeLabel: isEn ? `${warningDaysMin}-${warningDaysMax}d` : `${warningDaysMin}-${warningDaysMax} วัน`,
      actionDesc: isEn ? 'Prepare advance pick plan' : 'เตรียมแผนเบิกล่วงหน้า',
      dotClass: 'bg-amber-400 shadow-[0_0_8px_#fbbf24]',
      tier: 'WARNING',
    },
    {
      key: 'URGENT',
      label: isEn ? 'Urgent' : 'เร่งด่วน',
      rangeLabel: isEn ? `${urgentDaysMin}-${urgentDaysMax}d` : `${urgentDaysMin}-${urgentDaysMax} วัน`,
      actionDesc: isEn ? 'Prioritize issue to line' : 'เร่งเคลียร์เข้าไลน์ผลิต',
      dotClass: 'bg-orange-400 shadow-[0_0_8px_#fb923c]',
      tier: 'URGENT',
    },
    {
      key: 'CRIT',
      label: isEn ? 'Critical' : 'วิกฤต',
      rangeLabel: isEn ? `>=${dueDay}d/NG` : `>=${dueDay} ว./NG`,
      actionDesc: isEn ? 'Check Wrap / Rubber Cap' : 'ตรวจ Wrap / บังคับจุกยาง',
      dotClass: 'bg-rose-500 shadow-[0_0_8px_#f43f5e]',
      tier: 'OVERDUE',
    },
    {
      key: 'SELECT',
      label: isEn ? 'Selected' : 'เลือก',
      rangeLabel: isEn ? '3D Focus' : 'โฟกัส 3D',
      actionDesc: isEn ? 'Focused in 3D view' : 'กำลังเลือกดูในผัง 3D',
      dotClass: 'bg-emerald-400 shadow-[0_0_8px_#34d399]',
    },
  ];

  return (
    <section
      aria-label={isEn ? '3D Master Plan Control & KPI Summary' : 'แถบควบคุมและสรุป KPI ผังรวม 3D'}
      className="w-full hud-smoked-glass shrink-0 z-20 flex flex-col text-slate-900 dark:text-white"
    >
      {/* Top Strip: Quick-Zone Switcher + Summary + Collapse/Expand */}
      <div className="px-3.5 sm:px-5 py-2 hud-glass-strip flex items-center justify-between gap-2.5 flex-wrap lg:flex-nowrap shrink-0">
        <div className="flex items-center gap-2 overflow-x-auto custom-scrollbar min-w-0 py-0.5">
          <button
            type="button"
            onClick={onResetView}
            className={`px-3 py-1.5 rounded-xl text-xs sm:text-sm font-bold transition-all flex items-center gap-2 cursor-pointer whitespace-nowrap shrink-0 border ${
              !selectedBuilding
                ? 'bg-sky-600 text-white border-sky-500 shadow-xs dark:bg-sky-500/25 dark:text-white dark:border-sky-400/75 dark:shadow-[0_0_16px_rgba(56,189,248,0.2)]'
                : 'hud-glass-pill text-slate-700 hover:text-slate-950 dark:text-slate-200 dark:hover:text-white'
            }`}
          >
            <Grid className={`w-4 h-4 shrink-0 ${!selectedBuilding ? 'text-white dark:text-sky-300' : 'text-sky-600 dark:text-sky-300'}`} />
            <span>{isEn ? `All (${totalCapacity.toLocaleString()} P)` : `ทั้งหมด (${totalCapacity.toLocaleString()} P)`}</span>
          </button>

          {(Object.keys(buildingsMeta) as BuildingKey[]).map(bKey => {
            const spec = buildingsMeta[bKey];
            const m = telemetry.buildings[bKey];
            const isSel = selectedBuilding === bKey;

            return (
              <button
                key={bKey}
                type="button"
                onClick={() => onSelectBuilding(bKey)}
                className={`px-3 py-1.5 rounded-xl text-xs sm:text-sm font-bold transition-all flex items-center gap-2 cursor-pointer border font-mono tabular-nums whitespace-nowrap shrink-0 ${
                  isSel
                    ? 'bg-sky-600 text-white border-sky-500 shadow-xs dark:bg-sky-500/20 dark:text-white dark:border-sky-400/75 dark:shadow-[0_0_14px_rgba(56,189,248,0.18)]'
                    : 'hud-glass-pill text-slate-700 hover:text-slate-950 dark:text-slate-200 dark:hover:text-white'
                }`}
              >
                <span className="w-2.5 h-2.5 rounded-xs shrink-0" style={{ backgroundColor: spec.accentHex }} />
                <span className="font-sans">{spec.shortName}</span>
                <span className={`font-bold ${isSel ? 'text-sky-100 dark:text-sky-300' : 'text-sky-700 dark:text-sky-300'}`}>{m.percent.toFixed(2)}%</span>
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2.5 shrink-0 ml-auto">
          {!open && (
            <div className="hidden md:flex items-center gap-3 px-3.5 py-1.5 rounded-xl hud-glass-card text-xs sm:text-sm font-mono tabular-nums text-slate-700 dark:text-slate-200 whitespace-nowrap">
              <span>
                <strong className="text-sky-700 dark:text-sky-300">{totalOccupied}</strong> / {totalCapacity.toLocaleString()} P ({totalPct.toFixed(2)}%)
              </span>
              <span className="text-slate-300 dark:text-white/25">·</span>
              <span className="text-emerald-700 dark:text-emerald-300 font-bold">+{totalIn} IN</span>
              <span className="text-orange-600 dark:text-orange-300 font-bold">-{totalOut} OUT</span>
            </div>
          )}

          <button
            type="button"
            onClick={onToggleOpen}
            className="px-3.5 py-1.5 rounded-xl hud-glass-pill text-xs sm:text-sm font-bold text-slate-800 hover:text-slate-950 dark:text-white flex items-center gap-2 cursor-pointer whitespace-nowrap shrink-0"
            title={open ? (isEn ? 'Collapse bottom KPI bar' : 'พับแถบ KPI ด้านล่างเพื่อดู 3D เต็มจอ') : (isEn ? 'Expand bottom KPI bar' : 'ขยายแถบ KPI ด้านล่าง')}
          >
            <Activity className="w-4 h-4 text-sky-600 dark:text-sky-300 shrink-0" />
            <span>{open ? (isEn ? 'Collapse HUD' : 'พับ HUD') : (isEn ? 'Show KPI HUD' : 'แสดง KPI HUD')}</span>
            {open ? (
              <ChevronDown className="w-4 h-4 text-slate-500 dark:text-slate-300 shrink-0" />
            ) : (
              <ChevronUp className="w-4 h-4 text-slate-500 dark:text-slate-300 shrink-0" />
            )}
          </button>
        </div>
      </div>

      {/* Expanded Body (~44% of app viewport on xl+): Responsive Grid (2-col+full table at lg, 3:6:3 at xl+) */}
      {open && (
        <div className="grid grid-cols-1 lg:grid-cols-2 xl:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-slate-200 dark:divide-white/10 lg:max-h-[48vh] lg:overflow-y-auto xl:overflow-visible xl:h-[44vh] xl:min-h-[385px] xl:max-h-[500px]">
          {/* SECTION 1: Oversized Full-Frame Campus Total Donut & KPI Stack */}
          <div className="lg:col-span-1 xl:col-span-3 xl:order-1 p-3.5 2xl:p-5 flex flex-col justify-between gap-2.5 2xl:gap-3 min-h-0 min-w-0">
            <div className="flex items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-2 min-w-0">
                <PieChart className="w-4 h-4 2xl:w-5 2xl:h-5 text-sky-600 dark:text-sky-300 shrink-0" />
                <span className="text-sm 2xl:text-lg font-extrabold text-slate-900 dark:text-white truncate tracking-tight">
                  {isEn ? 'Total Capacity Overview' : 'ภาพรวมความจุคลัง'}
                </span>
              </div>
              <span className="text-[11px] 2xl:text-sm font-semibold text-sky-700 dark:text-sky-300 shrink-0 whitespace-nowrap">
                {isEn ? 'All Zones' : 'ทุกโซน'}
              </span>
            </div>

            {/* Full-Height Responsive Donut + Stretched KPI Stack */}
            <div className="flex items-stretch gap-3 2xl:gap-4 flex-1 min-h-0">
              <div className="flex items-center justify-center shrink-0">
                <div className="relative w-[104px] h-[104px] lg:w-[132px] lg:h-[132px] xl:w-[106px] xl:h-[106px] 2xl:w-[168px] 2xl:h-[168px] flex items-center justify-center">
                  <svg viewBox="0 0 148 148" className="w-full h-full -rotate-90 drop-shadow-[0_0_16px_rgba(56,189,248,0.12)]">
                    <circle
                      cx="74"
                      cy="74"
                      r={radius}
                      fill="none"
                      stroke="currentColor"
                      className="text-slate-200 dark:text-white/[0.08]"
                      strokeWidth="16"
                    />
                    {arcNormal > 0 && (
                      <circle
                        cx="74"
                        cy="74"
                        r={radius}
                        fill="none"
                        stroke="#38bdf8"
                        strokeWidth="16"
                        strokeDasharray={`${arcNormal} ${circumference}`}
                        strokeDashoffset={0}
                        strokeLinecap="butt"
                      />
                    )}
                    {arcWarn > 0 && (
                      <circle
                        cx="74"
                        cy="74"
                        r={radius}
                        fill="none"
                        stroke="#fbbf24"
                        strokeWidth="16"
                        strokeDasharray={`${arcWarn} ${circumference}`}
                        strokeDashoffset={-arcNormal}
                        strokeLinecap="butt"
                      />
                    )}
                    {arcOver > 0 && (
                      <circle
                        cx="74"
                        cy="74"
                        r={radius}
                        fill="none"
                        stroke="#f43f5e"
                        strokeWidth="16"
                        strokeDasharray={`${arcOver} ${circumference}`}
                        strokeDashoffset={-(arcNormal + arcWarn)}
                        strokeLinecap="butt"
                      />
                    )}
                  </svg>
                  <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none">
                    <span className="text-xl lg:text-2xl xl:text-xl 2xl:text-[32px] font-black font-mono tabular-nums text-slate-900 dark:text-white leading-none tracking-tight">
                      {totalPct.toFixed(2)}%
                    </span>
                    <span className="text-[11px] 2xl:text-sm font-bold text-sky-700 dark:text-sky-200 mt-1">{isEn ? 'Occupied' : 'ใช้งานรวม'}</span>
                  </div>
                </div>
              </div>

              <div className="flex-1 min-w-0 flex flex-col justify-between gap-1.5 2xl:gap-2">
                <div className="flex-1 hud-glass-card rounded-xl px-3 2xl:px-4 py-2 2xl:py-2.5 flex flex-col justify-center min-w-0 border border-sky-200 dark:border-sky-400/25">
                  <div className="text-xs 2xl:text-sm font-extrabold text-slate-600 dark:text-slate-200 whitespace-nowrap truncate">{isEn ? 'Used Pallets' : 'พาเลทใช้งาน'}</div>
                  <div className="text-base lg:text-lg xl:text-base 2xl:text-2xl font-black font-mono tabular-nums text-sky-700 dark:text-sky-300 mt-0.5 whitespace-nowrap">
                    {totalOccupied.toLocaleString()}{' '}
                    <span className="text-xs 2xl:text-base font-bold text-slate-500 dark:text-slate-300">/ {totalCapacity.toLocaleString()} P</span>
                  </div>
                </div>
                <div className="flex-1 hud-glass-card rounded-xl px-3 2xl:px-4 py-2 2xl:py-2.5 flex flex-col justify-center min-w-0 border border-emerald-200 dark:border-emerald-400/25">
                  <div className="text-xs 2xl:text-sm font-extrabold text-slate-600 dark:text-slate-200 whitespace-nowrap truncate">{isEn ? 'Available Slots' : 'ว่างพร้อมใช้'}</div>
                  <div className="text-base lg:text-lg xl:text-base 2xl:text-2xl font-black font-mono tabular-nums text-emerald-700 dark:text-emerald-300 mt-0.5 whitespace-nowrap">
                    {totalEmpty.toLocaleString()} P
                  </div>
                </div>
                <div className="flex-1 hud-glass-card rounded-xl px-3 2xl:px-4 py-2 2xl:py-2.5 flex flex-col justify-center min-w-0 border border-slate-200 dark:border-white/20">
                  <div className="text-xs 2xl:text-sm font-extrabold text-slate-600 dark:text-slate-200 whitespace-nowrap truncate">{isEn ? 'Total Units' : 'จำนวนชิ้นรวม'}</div>
                  <div className="text-base lg:text-lg xl:text-base 2xl:text-2xl font-black font-mono tabular-nums text-slate-900 dark:text-white mt-0.5 whitespace-nowrap">
                    {totalUnits.toLocaleString()} {isEn ? 'pcs' : 'ชิ้น'}
                  </div>
                </div>
              </div>
            </div>

            {/* Enlarged IN vs OUT Comparison Bar (Always Campus Total) */}
            <div className="hud-glass-card rounded-xl px-3 2xl:px-3.5 py-2 2xl:py-2.5 shrink-0 space-y-1.5 2xl:space-y-2">
              <div className="flex items-center justify-between gap-1 text-[11px] 2xl:text-sm font-mono tabular-nums font-bold whitespace-nowrap">
                <span className="text-emerald-700 dark:text-emerald-300 flex items-center gap-0.5">
                  <ArrowDownRight className="w-3.5 h-3.5 2xl:w-4 2xl:h-4 shrink-0" /> +IN {totalIn}
                </span>
                <span className="text-slate-600 dark:text-slate-200 font-sans text-[11px] 2xl:text-sm font-semibold">
                  {isEn ? 'Net' : 'สุทธิ'}{' '}
                  <strong className="font-mono text-slate-900 dark:text-white text-xs 2xl:text-base">
                    {netMovement >= 0 ? `+${netMovement}` : netMovement} P
                  </strong>
                </span>
                <span className="text-orange-600 dark:text-orange-300 flex items-center gap-0.5">
                  -OUT {totalOut} <ArrowUpRight className="w-3.5 h-3.5 2xl:w-4 2xl:h-4 shrink-0" />
                </span>
              </div>
              <div className="w-full h-2.5 2xl:h-3 bg-slate-200 dark:bg-white/[0.06] rounded-full overflow-hidden flex border border-slate-300 dark:border-white/15">
                <div className="h-full bg-emerald-500 dark:bg-emerald-400 transition-all duration-300" style={{ width: `${inPct}%` }} />
                <div className="h-full bg-orange-500 dark:bg-orange-400 transition-all duration-300" style={{ width: `${outPct}%` }} />
              </div>
            </div>
          </div>

          {/* SECTION 2: Large 6-Row Zone Summary Table + 24px Capacity Bars */}
          <div className="lg:col-span-2 lg:order-3 xl:col-span-6 xl:order-2 p-3.5 2xl:p-5 flex flex-col gap-2.5 min-h-0 min-w-0 lg:border-t lg:border-slate-200 dark:lg:border-white/10 xl:border-t-0">
            <div className="flex items-center justify-between shrink-0 gap-2">
              <span className="text-sm sm:text-base 2xl:text-lg font-extrabold text-slate-900 dark:text-white flex items-center gap-2 tracking-tight whitespace-nowrap">
                <Table2 className="w-4 h-4 2xl:w-5 2xl:h-5 text-sky-600 dark:text-sky-300 shrink-0" />
                <span>{isEn ? 'Zone Summary (5 Areas + Total)' : 'สรุปข้อมูลรายโซน (5 พื้นที่ + ยอดรวม)'}</span>
              </span>
              {selectedBuilding ? (
                <button
                  type="button"
                  onClick={onResetView}
                  className="text-xs 2xl:text-sm font-bold text-sky-700 hover:text-sky-900 dark:text-sky-300 dark:hover:text-white cursor-pointer whitespace-nowrap transition-colors"
                >
                  {isEn ? 'View All Zones' : 'ดูภาพรวมทั้งหมด'}
                </button>
              ) : (
                <span className="text-xs 2xl:text-sm font-medium text-slate-500 dark:text-slate-300 whitespace-nowrap">
                  {isEn ? 'Click row to zoom' : 'คลิกแถวเพื่อซูม'}
                </span>
              )}
            </div>

            <div className="flex-1 overflow-auto rounded-2xl hud-glass-card custom-scrollbar min-h-0 flex flex-col">
              <table className="w-full h-full text-left border-collapse hud-glass-table">
                <thead className="sticky top-0 z-10 backdrop-blur-md">
                  <tr>
                    <th className="py-2 px-2.5 2xl:px-4">{isEn ? 'Zone / Area' : 'โซน / พื้นที่'}</th>
                    <th className="py-2 px-2 2xl:px-3 text-right">{isEn ? 'Pallets' : 'พาเลท'}</th>
                    <th className="py-2 px-2.5 2xl:px-4 w-[32%] 2xl:w-[41%]">{isEn ? 'Capacity Utilization' : 'อัตราความจุ'}</th>
                    <th className="py-2 px-2 2xl:px-3 text-right">{isEn ? 'Units' : 'จำนวนชิ้น'}</th>
                    <th className="py-2 px-2.5 2xl:px-4 text-center">{isEn ? 'Status' : 'สถานะ'}</th>
                  </tr>
                </thead>
                <tbody>
                  {telemetry.subZones.map(z => {
                    const isSelected = selectedBuilding === z.buildingKey;
                    const isHovered = hoveredBuilding === z.buildingKey;
                    const accentHex = buildingsMeta[z.buildingKey]?.accentHex || '#38bdf8';

                    return (
                      <tr
                        key={z.zoneKey}
                        onClick={() => onSelectBuilding(z.buildingKey)}
                        className={`cursor-pointer ${
                          isSelected
                            ? 'bg-sky-500/12 dark:bg-sky-500/18'
                            : isHovered
                            ? 'bg-sky-400/10 dark:bg-sky-400/12'
                            : ''
                        }`}
                      >
                        <td className="py-1 px-2 2xl:px-3">
                          <div className="flex items-center gap-2 2xl:gap-3 min-w-0">
                            <span
                              className="w-2.5 h-2.5 rounded-xs shrink-0"
                              style={{ backgroundColor: accentHex }}
                            />
                            <div className="flex flex-col leading-tight min-w-0">
                              <span className="text-xs 2xl:text-sm font-extrabold text-slate-900 dark:text-white truncate">
                                {z.shortLabel}
                              </span>
                              <span className="text-[10px] font-mono font-semibold text-sky-700/80 dark:text-sky-200/75 truncate">
                                {z.code}
                              </span>
                            </div>
                          </div>
                        </td>
                        <td className="py-1 px-2 text-right font-mono tabular-nums whitespace-nowrap text-xs 2xl:text-sm font-bold text-slate-900 dark:text-white">
                          {z.occupied} / {z.capacity} P
                        </td>
                        <td className="py-1 px-2 2xl:px-3">
                          <div className="flex items-center gap-2">
                            <div className="flex-1 h-3.5 2xl:h-4 bg-slate-200/90 dark:bg-[#040811]/90 border border-slate-300 dark:border-white/15 rounded-full overflow-hidden p-[2px] min-w-[50px]">
                              <div
                                className={`h-full rounded-full transition-all duration-300 ${
                                  z.status === 'ALERT'
                                    ? 'bg-gradient-to-r from-amber-500 to-orange-400 dark:to-orange-300'
                                    : 'bg-gradient-to-r from-sky-600 to-cyan-400 dark:from-sky-500 dark:to-cyan-300'
                                }`}
                                style={{ width: `${Math.max(z.occupied > 0 ? 4 : 0, z.occupancyPct)}%` }}
                              />
                            </div>
                            <span className="font-mono tabular-nums font-bold text-sky-700 dark:text-sky-300 w-[48px] text-right shrink-0 text-xs 2xl:text-sm">
                              {z.occupancyPct.toFixed(2)}%
                            </span>
                          </div>
                        </td>
                        <td className="py-1 px-2 text-right font-mono tabular-nums text-slate-900 dark:text-white font-bold text-xs 2xl:text-sm whitespace-nowrap">
                          {z.totalUnits.toLocaleString()}
                        </td>
                        <td className="py-1 px-2 text-center whitespace-nowrap">
                          {z.status === 'ALERT' ? (
                            <span className="text-[11px] 2xl:text-xs font-bold text-amber-700 dark:text-amber-300">{isEn ? 'Alert' : 'แจ้งเตือน'}</span>
                          ) : z.status === 'ACTIVE' ? (
                            <span className="text-[11px] 2xl:text-xs font-bold text-sky-700 dark:text-sky-300">{isEn ? 'Active' : 'ใช้งาน'}</span>
                          ) : (
                            <span className="text-[11px] 2xl:text-xs font-bold text-slate-600 dark:text-slate-300">{isEn ? 'Ready' : 'พร้อมใช้'}</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
                {/* Row 6: Grand Total Summary */}
                <tfoot>
                  <tr onClick={onResetView} className="cursor-pointer border-t border-slate-200 dark:border-white/10" title={isEn ? 'Click to reset overview' : 'คลิกเพื่อกลับภาพรวม'}>
                    <td className="py-1 px-2 2xl:px-3">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="w-2.5 h-2.5 rounded-xs shrink-0 bg-sky-600 dark:bg-white" />
                        <div className="flex flex-col leading-tight min-w-0">
                          <span className="text-xs 2xl:text-sm font-black text-sky-900 dark:text-sky-200 truncate">
                            {isEn ? 'Grand Total' : 'ยอดรวม'}
                          </span>
                          <span className="text-[10px] font-mono font-semibold text-slate-600 dark:text-slate-300 truncate">
                            {isEn ? '5 Zones' : '5 พื้นที่'}
                          </span>
                        </div>
                      </div>
                    </td>
                    <td className="py-1 px-2 text-right font-mono tabular-nums whitespace-nowrap text-xs 2xl:text-sm font-bold text-sky-800 dark:text-sky-300">
                      {totalOccupied.toLocaleString()} / {totalCapacity.toLocaleString()} P
                    </td>
                    <td className="py-1 px-2 2xl:px-3">
                      <div className="flex items-center gap-2">
                        <div className="flex-1 h-3.5 2xl:h-4 bg-slate-200/90 dark:bg-[#040811]/90 border border-sky-300 dark:border-sky-400/35 rounded-full overflow-hidden p-[2px] min-w-[50px]">
                          <div
                            className="h-full rounded-full transition-all duration-300 bg-gradient-to-r from-sky-600 to-cyan-400 dark:from-sky-400 dark:to-white"
                            style={{ width: `${Math.max(totalOccupied > 0 ? 4 : 0, totalPct)}%` }}
                          />
                        </div>
                        <span className="font-mono tabular-nums font-bold text-slate-900 dark:text-white w-[48px] text-right shrink-0 text-xs 2xl:text-sm">
                          {totalPct.toFixed(2)}%
                        </span>
                      </div>
                    </td>
                    <td className="py-1 px-2 text-right font-mono tabular-nums text-sky-900 dark:text-sky-200 font-bold text-xs 2xl:text-sm whitespace-nowrap">
                      {totalUnits.toLocaleString()}
                    </td>
                    <td className="py-1 px-2 text-center whitespace-nowrap">
                      <span className="text-[11px] 2xl:text-xs font-bold text-emerald-700 dark:text-emerald-300 font-mono tabular-nums">
                        {isEn ? `Free ${totalEmpty.toLocaleString()} P` : `ว่าง ${totalEmpty.toLocaleString()} P`}
                      </span>
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </div>

          {/* SECTION 3: Compact FIFO/Aging + Detailed 6-Status Color Guide + Location Rubber Cap Rules */}
          <div className="lg:col-span-1 lg:order-2 xl:col-span-3 xl:order-3 p-3 2xl:p-4 flex flex-col justify-between gap-2 2xl:gap-2.5 min-h-0 min-w-0 xl:overflow-y-auto custom-scrollbar">
            {/* 1. อายุสต็อก (FIFO / Aging) - แถวกะทัดรัด */}
            <div className="shrink-0 space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 min-w-0">
                  <Clock className="w-3.5 h-3.5 2xl:w-4 2xl:h-4 text-amber-600 dark:text-amber-300 shrink-0" />
                  <span className="text-xs sm:text-sm 2xl:text-base font-extrabold text-slate-900 dark:text-white truncate tracking-tight">
                    {isEn ? 'Stock Age (FIFO/Aging)' : 'อายุสต็อก (FIFO/เฝ้าระวัง)'}
                  </span>
                </div>
                <span className="text-[11px] 2xl:text-xs font-mono font-bold text-rose-600 dark:text-rose-300 tabular-nums whitespace-nowrap shrink-0">
                  {isEn ? `>${criticalDays}d: ${agingOverdueCount} P` : `เกิน ${criticalDays} วัน: ${agingOverdueCount} P`}
                </span>
              </div>

              <div className="grid grid-cols-3 gap-1.5 font-mono tabular-nums">
                <div className="hud-glass-card rounded-lg px-2 py-1 2xl:py-1.5 border-emerald-300 dark:border-emerald-400/35 flex items-center justify-between gap-1">
                  <span className="text-[10px] 2xl:text-xs font-semibold text-slate-700 dark:text-slate-200 font-sans whitespace-nowrap">
                    &le;{safeDaysMax}{isEn ? 'd' : 'ว.'}
                  </span>
                  <span className="text-sm 2xl:text-lg font-black text-emerald-700 dark:text-emerald-300 leading-none">{agingSafeCount}</span>
                </div>
                <div className="hud-glass-card rounded-lg px-2 py-1 2xl:py-1.5 border-amber-300 dark:border-amber-400/35 flex items-center justify-between gap-1">
                  <span className="text-[10px] 2xl:text-xs font-semibold text-slate-700 dark:text-slate-200 font-sans whitespace-nowrap">
                    {warningDaysMin}-{criticalDays}{isEn ? 'd' : 'ว.'}
                  </span>
                  <span className="text-sm 2xl:text-lg font-black text-amber-600 dark:text-amber-300 leading-none">{agingWarningCount}</span>
                </div>
                <div className="hud-glass-card rounded-lg px-2 py-1 2xl:py-1.5 border-rose-300 dark:border-rose-400/40 flex items-center justify-between gap-1">
                  <span className="text-[10px] 2xl:text-xs font-semibold text-slate-700 dark:text-slate-200 font-sans whitespace-nowrap">
                    &gt;{criticalDays}{isEn ? 'd' : 'ว.'}
                  </span>
                  <span className="text-sm 2xl:text-lg font-black text-rose-600 dark:text-rose-300 leading-none">{agingOverdueCount}</span>
                </div>
              </div>
            </div>

            {/* 2. สถานะสีพาเลท 6 ช่องพร้อมช่วงวันและคำแนะนำจัดการ */}
            <div className="flex-1 flex flex-col justify-center gap-1.5 min-h-0">
              <div className="flex items-center justify-between gap-2 shrink-0">
                <div className="flex items-center gap-1.5 min-w-0">
                  <Palette className="w-3.5 h-3.5 2xl:w-4 2xl:h-4 text-sky-600 dark:text-sky-300 shrink-0" />
                  <span className="text-xs sm:text-sm 2xl:text-base font-extrabold text-slate-900 dark:text-white truncate tracking-tight">
                    {isEn ? 'Pallet Color Guide' : 'สถานะสีพาเลท & คำแนะนำ'}
                  </span>
                </div>
                {activeAgingFilter && (
                  <button
                    type="button"
                    onClick={() => onToggleAgingFilter(activeAgingFilter)}
                    className="text-[11px] 2xl:text-xs font-bold text-sky-700 hover:text-sky-900 dark:text-sky-300 dark:hover:text-white cursor-pointer whitespace-nowrap shrink-0 transition-colors"
                  >
                    {isEn ? 'Clear Filter' : 'ล้างตัวกรอง'}
                  </button>
                )}
              </div>

              <div className="grid grid-cols-2 gap-1.5 2xl:gap-2 min-h-0">
                {colorGuideItems.map(item => {
                  const isActive = item.tier && activeAgingFilter === item.tier;
                  const innerContent = (
                    <>
                      <div className="flex items-center justify-between gap-1 w-full min-w-0">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span className={`w-2.5 h-2.5 2xl:w-3 2xl:h-3 rounded-full shrink-0 ${item.dotClass}`} />
                          <span className={`text-xs 2xl:text-sm font-extrabold truncate ${isActive ? 'text-white' : 'text-slate-900 dark:text-white'}`}>
                            {item.label}
                          </span>
                        </div>
                        <span className={`text-[10px] 2xl:text-[11px] font-mono tabular-nums font-bold shrink-0 whitespace-nowrap ${isActive ? 'text-sky-100 dark:text-sky-300' : 'text-sky-700 dark:text-sky-300'}`}>
                          {item.rangeLabel}
                        </span>
                      </div>
                      <span className={`text-[10px] 2xl:text-[11px] font-medium truncate w-full text-left leading-tight ${isActive ? 'text-sky-50 dark:text-slate-300' : 'text-slate-600 dark:text-slate-300'}`}>
                        {item.actionDesc}
                      </span>
                    </>
                  );

                  if (item.tier) {
                    const tier = item.tier;
                    return (
                      <button
                        key={item.key}
                        type="button"
                        onClick={() => onToggleAgingFilter(tier)}
                        className={`flex flex-col items-start justify-center gap-0.5 px-2.5 py-1.5 2xl:py-2 rounded-xl border transition-all cursor-pointer min-w-0 ${
                          isActive
                            ? 'bg-sky-600 border-sky-500 text-white shadow-xs dark:bg-sky-500/25 dark:border-sky-400 dark:shadow-[0_0_14px_rgba(56,189,248,0.22)]'
                            : 'hud-glass-card text-slate-900 dark:text-white hover:border-sky-400/50'
                        }`}
                        title={isEn
                          ? `Highlight ${item.label} (${item.rangeLabel}) · ${item.actionDesc}`
                          : `คลิกเพื่อไฮไลต์สถานะ ${item.label} (${item.rangeLabel}) · ${item.actionDesc}`
                        }
                      >
                        {innerContent}
                      </button>
                    );
                  }
                  return (
                    <div
                      key={item.key}
                      className="flex flex-col items-start justify-center gap-0.5 hud-glass-card px-2.5 py-1.5 2xl:py-2 rounded-xl text-slate-900 dark:text-white min-w-0"
                    >
                      {innerContent}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* 3. กฎการใส่จุกยางตามพื้นที่จัดเก็บ (Location-based Rubber Cap Rules) */}
            <div className="shrink-0 hud-glass-card rounded-xl overflow-hidden">
              <div className="px-2.5 py-1 border-b border-slate-200 dark:border-white/10 flex items-center justify-between gap-2 bg-slate-50 dark:bg-white/[0.02]">
                <div className="flex items-center gap-1.5 min-w-0">
                  <ShieldCheck className="w-3.5 h-3.5 text-amber-600 dark:text-amber-300 shrink-0" />
                  <span className="text-[11px] 2xl:text-xs font-extrabold text-slate-900 dark:text-white truncate">
                    {isEn ? 'Rubber Cap Rules' : 'กฎใส่จุกยาง (Rubber Cap)'}
                  </span>
                </div>
                <span className="text-[10px] 2xl:text-[11px] font-mono tabular-nums font-bold text-sky-700 dark:text-sky-300 whitespace-nowrap shrink-0">
                  {isEn ? `${dueDay}-Day Cycle` : `รอบ ${dueDay} วัน`}
                </span>
              </div>
              <div className="grid grid-cols-2 divide-x divide-slate-200 dark:divide-white/10">
                <div className="px-2.5 py-1.5 flex flex-col justify-center min-w-0">
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-[10px] 2xl:text-xs font-extrabold text-amber-700 dark:text-amber-300 truncate">
                      {isEn ? 'Mandatory' : 'บังคับทันที'}
                    </span>
                    <span className="text-[10px] 2xl:text-[11px] font-mono font-black text-amber-800 dark:text-amber-200 shrink-0">
                      Day 0+
                    </span>
                  </div>
                  <div className="text-[11px] 2xl:text-xs font-bold text-slate-900 dark:text-white truncate mt-0.5">
                    {isEn ? 'CY3 · A5 Tent 1-4' : 'CY3 · A5 เต็นท์ 1-4'}
                  </div>
                  <div className="text-[10px] text-slate-600 dark:text-slate-300 truncate leading-tight">
                    {isEn ? 'Outdoor: cap from Day 0' : 'นอกอาคาร ใส่ตั้งแต่วันแรก'}
                  </div>
                </div>
                <div className="px-2.5 py-1.5 flex flex-col justify-center min-w-0">
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-[10px] 2xl:text-xs font-extrabold text-sky-700 dark:text-sky-300 truncate">
                      {isEn ? 'Indoor Grace' : 'อนุโลมในอาคาร'}
                    </span>
                    <span className="text-[10px] 2xl:text-[11px] font-mono font-black text-emerald-700 dark:text-emerald-300 shrink-0">
                      &gt;{indoorRubberCapDays}{isEn ? 'd' : ' วัน'}
                    </span>
                  </div>
                  <div className="text-[11px] 2xl:text-xs font-bold text-slate-900 dark:text-white truncate mt-0.5">
                    {isEn ? 'A2 · A4 Floor/Rack' : 'A2 · A4 พื้น/แร็ค'}
                  </div>
                  <div className="text-[10px] text-slate-600 dark:text-slate-300 truncate leading-tight">
                    {isEn ? `Cap if >${indoorRubberCapDays}d` : `ไม่ใส่ เว้นเกิน ${indoorRubberCapDays} วัน`}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
