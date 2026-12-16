import React, { useMemo } from 'react';
import { InventoryItem, MovementLog, WmsStats, AgingThresholdConfig } from '../types';
import { useTranslation } from '../i18n/i18nContext';
import { 
  Package, 
  ShieldAlert, 
  ArrowDownRight, 
  ArrowUpRight, 
  Grid, 
  AlertTriangle,
  MapPin
} from 'lucide-react';
import { 
  ZoneKey, 
  ZoneKpiData, 
  getZoneKeyFromTab, 
  calculateZoneKpis,
  ZONE_SPECS
} from '../utils/zoneKpiHelper';

export interface TopKpiSummaryBarProps {
  items: InventoryItem[];
  logs?: MovementLog[];
  stats?: WmsStats;
  activeTab: string;
  activeFacilityId?: string;
  selectedZone?: ZoneKey; // Optional explicit zone override
  agingConfig?: AgingThresholdConfig;
  onSelectFilter?: (filterTab: string) => void;
  onNavigateToLayout?: (target: string) => void;
  onZoneChange?: (zone: ZoneKey) => void;
}

export const TopKpiSummaryBar: React.FC<TopKpiSummaryBarProps> = ({
  items = [],
  logs = [],
  stats,
  activeTab,
  activeFacilityId = 'ALL',
  selectedZone,
  agingConfig = {
    safeDaysMax: 14,
    warningDaysMax: 30,
    criticalDays: 30,
    autoAlertEnabled: true,
    notifyOnFifoViolation: true,
    customRuleName: 'LGE Standard (14/30 Days)'
  },
  onSelectFilter,
  onNavigateToLayout,
  onZoneChange
}) => {
  const { t } = useTranslation();

  // Resolve effective ZoneKey
  const currentZoneKey = useMemo<ZoneKey>(() => {
    if (selectedZone) return selectedZone;
    return getZoneKeyFromTab(activeTab, activeFacilityId);
  }, [selectedZone, activeTab, activeFacilityId]);

  // Compute live KPI data specific to this zone
  const kpiData: ZoneKpiData = useMemo(() => {
    return calculateZoneKpis(items, logs, currentZoneKey, agingConfig, stats);
  }, [items, logs, currentZoneKey, agingConfig, stats]);

  const handleCardClick = (actionType: 'inventory' | 'safety' | 'in_logs' | 'out_logs' | 'layout' | 'aging') => {
    if (!onSelectFilter) return;
    switch (actionType) {
      case 'inventory':
      case 'safety':
        onSelectFilter('inventory');
        break;
      case 'in_logs':
      case 'out_logs':
        onSelectFilter('logs');
        break;
      case 'layout':
        if (onNavigateToLayout) {
          if (currentZoneKey === 'A2') onNavigateToLayout('A2_RAIL');
          else if (currentZoneKey === 'A4_FLOOR') onNavigateToLayout('A4_FLOOR');
          else if (currentZoneKey === 'A4_RACK' || currentZoneKey === 'A4') onNavigateToLayout('A4_RACK');
          else if (currentZoneKey === 'A5') onNavigateToLayout('A5_TENT');
          else if (currentZoneKey === 'CY3') onNavigateToLayout('CY3_TENT');
          else onNavigateToLayout('A4_RACK');
        } else {
          onSelectFilter('layout');
        }
        break;
      case 'aging':
        onSelectFilter('inventory');
        break;
    }
  };

  return (
    <div className="w-full shrink-0 animate-fadeIn space-y-1.5">
      {/* 6 Unified Dynamic KPI Summary Cards - Reacts instantly to Selected Zone */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 lg:gap-3.5">
        
        {/* Card 1: Balance */}
        <div 
          onClick={() => handleCardClick('inventory')}
          className="bg-white dark:bg-slate-900/95 border border-slate-200 dark:border-slate-800 hover:border-blue-500/80 rounded-xl p-3 sm:p-3.5 text-slate-900 dark:text-white flex flex-col justify-between shadow-xs dark:shadow-md relative overflow-hidden cursor-pointer transition-all group hover:bg-slate-50 dark:hover:bg-slate-850 active:scale-[0.99] min-h-[76px] sm:min-h-[82px]"
          title={`${t('kpi.totalBalance')} (${kpiData.zoneName})`}
        >
          <div className="flex items-center justify-between leading-none">
            <div className="flex items-center space-x-1.5 min-w-0">
              <span className="text-xs sm:text-[13px] font-black text-slate-800 dark:text-slate-100 tracking-tight truncate">
                {currentZoneKey === 'ALL' ? t('kpi.totalBalance') : `${t('kpi.totalBalanceZone')} ${kpiData.zoneShortName}`}
              </span>
            </div>
            <div className="w-5 h-5 sm:w-5.5 sm:h-5.5 rounded-md bg-blue-50 dark:bg-blue-500/20 text-blue-600 dark:text-blue-400 flex items-center justify-center border border-blue-200 dark:border-blue-500/40 shrink-0">
              <Package className="w-3.5 h-3.5" />
            </div>
          </div>
          <div className="flex items-baseline my-0.5 leading-none">
            <span className="text-2xl sm:text-3xl font-black font-mono tracking-tight text-slate-900 dark:text-white">
              {kpiData.totalUnits.toLocaleString()}
            </span>
            <span className="ml-1.5 text-xs text-slate-500 dark:text-slate-300 font-extrabold shrink-0">{t('common.units')}</span>
          </div>
          <div className="flex items-center justify-between text-[10.5px] font-black leading-tight">
            <div className="flex items-center space-x-1 text-emerald-600 dark:text-emerald-400 truncate">
              <span className="w-2 h-2 rounded-full bg-emerald-500 dark:bg-emerald-400 animate-pulse shrink-0 shadow-xs shadow-emerald-400/50"></span>
              <span className="truncate">{currentZoneKey === 'ALL' ? t('common.realTimeSync') : `${t('common.zone')} ${kpiData.badgeLabel}`}</span>
            </div>
            {currentZoneKey !== 'ALL' && (
              <span className="text-[10px] text-blue-700 dark:text-blue-400 font-bold bg-blue-50 dark:bg-blue-950/60 px-1.5 py-0.5 rounded border border-blue-200 dark:border-blue-800/60">
                {kpiData.occupiedPallets} {t('common.pallets')}
              </span>
            )}
          </div>
        </div>

        {/* Card 2: SAFETY STOCK */}
        <div 
          onClick={() => handleCardClick('safety')}
          className="bg-white dark:bg-slate-900/95 border border-slate-200 dark:border-slate-800 hover:border-rose-500/80 rounded-xl p-3 sm:p-3.5 text-slate-900 dark:text-white flex flex-col justify-between shadow-xs dark:shadow-md relative overflow-hidden cursor-pointer transition-all group hover:bg-slate-50 dark:hover:bg-slate-850 active:scale-[0.99] min-h-[76px] sm:min-h-[82px]"
          title={`${t('kpi.safetyStockAlert')} (${kpiData.zoneName})`}
        >
          <div className="flex items-center justify-between leading-none">
            <span className="text-xs sm:text-[13px] font-black text-slate-800 dark:text-slate-100 tracking-tight truncate">
              {t('kpi.safetyStockAlert')}
            </span>
            <div className="w-5 h-5 sm:w-5.5 sm:h-5.5 rounded-md bg-rose-50 dark:bg-rose-500/20 text-rose-600 dark:text-rose-400 flex items-center justify-center border border-rose-200 dark:border-rose-500/40 shrink-0">
              <ShieldAlert className="w-3.5 h-3.5" />
            </div>
          </div>
          <div className="flex items-baseline my-0.5 leading-none">
            <span className={`text-2xl sm:text-3xl font-black font-mono tracking-tight ${kpiData.safetyStockAlertCount > 0 ? 'text-rose-600 dark:text-rose-500' : 'text-slate-500 dark:text-slate-300'}`}>
              {kpiData.safetyStockAlertCount}
            </span>
            <span className="ml-1.5 text-xs text-slate-500 dark:text-slate-300 font-extrabold shrink-0">{t('common.items')}</span>
          </div>
          <div className="text-[10.5px] font-black text-rose-600 dark:text-rose-400 truncate leading-tight">
            {t('kpi.belowThreshold')} {currentZoneKey !== 'ALL' ? `(${kpiData.zoneShortName})` : ''}
          </div>
        </div>

        {/* Card 3: Scan In */}
        <div 
          onClick={() => handleCardClick('in_logs')}
          className="bg-white dark:bg-slate-900/95 border border-slate-200 dark:border-slate-800 hover:border-emerald-500/80 rounded-xl p-3 sm:p-3.5 text-slate-900 dark:text-white flex flex-col justify-between shadow-xs dark:shadow-md relative overflow-hidden cursor-pointer transition-all group hover:bg-slate-50 dark:hover:bg-slate-855 active:scale-[0.99] min-h-[76px] sm:min-h-[82px]"
          title={`${t('kpi.todayScanIn')} (${kpiData.zoneName})`}
        >
          <div className="flex items-center justify-between leading-none">
            <span className="text-xs sm:text-[13px] font-black text-slate-800 dark:text-slate-100 tracking-tight truncate">
              {t('kpi.todayScanIn')}
            </span>
            <div className="w-5 h-5 sm:w-5.5 sm:h-5.5 rounded-md bg-emerald-50 dark:bg-emerald-500/20 text-emerald-600 dark:text-emerald-400 flex items-center justify-center border border-emerald-200 dark:border-emerald-500/40 shrink-0">
              <ArrowDownRight className="w-3.5 h-3.5" />
            </div>
          </div>
          <div className="flex items-baseline my-0.5 leading-none">
            <span className="text-2xl sm:text-3xl font-black font-mono tracking-tight text-emerald-600 dark:text-emerald-400">
              +{kpiData.todayInScans}
            </span>
            <span className="ml-1.5 text-xs text-slate-500 dark:text-slate-300 font-extrabold shrink-0">{t('kpi.scansCount')}</span>
          </div>
          <div className="text-[10.5px] font-bold text-emerald-700 dark:text-emerald-300 truncate leading-tight">
            {kpiData.inSubtitle}
          </div>
        </div>

        {/* Card 4: Scan Out */}
        <div 
          onClick={() => handleCardClick('out_logs')}
          className="bg-white dark:bg-slate-900/95 border border-slate-200 dark:border-slate-800 hover:border-sky-500/80 rounded-xl p-3 sm:p-3.5 text-slate-900 dark:text-white flex flex-col justify-between shadow-xs dark:shadow-md relative overflow-hidden cursor-pointer transition-all group hover:bg-slate-50 dark:hover:bg-slate-855 active:scale-[0.99] min-h-[76px] sm:min-h-[82px]"
          title={`${t('kpi.todayScanOut')} (${kpiData.zoneName})`}
        >
          <div className="flex items-center justify-between leading-none">
            <span className="text-xs sm:text-[13px] font-black text-slate-800 dark:text-slate-100 tracking-tight truncate">
              {t('kpi.todayScanOut')}
            </span>
            <div className="w-5 h-5 sm:w-5.5 sm:h-5.5 rounded-md bg-sky-50 dark:bg-sky-500/20 text-sky-600 dark:text-sky-400 flex items-center justify-center border border-sky-200 dark:border-sky-500/40 shrink-0">
              <ArrowUpRight className="w-3.5 h-3.5" />
            </div>
          </div>
          <div className="flex items-baseline my-0.5 leading-none">
            <span className="text-2xl sm:text-3xl font-black font-mono tracking-tight text-sky-600 dark:text-sky-400">
              -{kpiData.todayOutScans}
            </span>
            <span className="ml-1.5 text-xs text-slate-500 dark:text-slate-300 font-extrabold shrink-0">{t('kpi.scansCount')}</span>
          </div>
          <div className="text-[10.5px] font-bold text-sky-700 dark:text-sky-300 truncate leading-tight">
            {kpiData.outSubtitle}
          </div>
        </div>

        {/* Card 5: Occupancy */}
        <div 
          onClick={() => handleCardClick('layout')}
          className="bg-white dark:bg-slate-900/95 border border-slate-200 dark:border-slate-800 hover:border-purple-500/80 rounded-xl p-3 sm:p-3.5 text-slate-900 dark:text-white flex flex-col justify-between shadow-xs dark:shadow-md relative overflow-hidden cursor-pointer transition-all group hover:bg-slate-50 dark:hover:bg-slate-855 active:scale-[0.99] min-h-[76px] sm:min-h-[82px]"
          title={`${t('kpi.storageOccupancy')} (${kpiData.zoneName})`}
        >
          <div className="flex items-center justify-between leading-none">
            <span className="text-xs sm:text-[13px] font-black text-slate-800 dark:text-slate-100 tracking-tight truncate">
              {t('kpi.storageOccupancy')}
            </span>
            <div className="w-5 h-5 sm:w-5.5 sm:h-5.5 rounded-md bg-purple-50 dark:bg-purple-500/20 text-purple-600 dark:text-purple-400 flex items-center justify-center border border-purple-200 dark:border-purple-500/40 shrink-0">
              <Grid className="w-3.5 h-3.5" />
            </div>
          </div>
          <div className="flex items-baseline my-0.5 leading-none">
            <span className="text-2xl sm:text-3xl font-black font-mono tracking-tight text-slate-900 dark:text-white">
              {kpiData.occupiedPallets}
            </span>
            <span className="ml-1.5 text-xs text-slate-500 dark:text-slate-300 font-extrabold shrink-0">
              / {kpiData.totalCapacityPallets.toLocaleString()} P
            </span>
          </div>
          <div className="flex items-center justify-between text-[10.5px] font-bold leading-tight truncate">
            <span className="text-slate-500 dark:text-slate-300 truncate">{t('warehouse.utilization')}:</span>
            <span className={`font-mono font-black ml-1 ${
              kpiData.occupancyRatePercent >= 90 
                ? 'text-rose-600 dark:text-rose-400' 
                : kpiData.occupancyRatePercent >= 75 
                ? 'text-amber-600 dark:text-amber-400' 
                : 'text-purple-600 dark:text-purple-400'
            }`}>
              {kpiData.occupancyRatePercent}%
            </span>
          </div>
        </div>

        {/* Card 6: AGING FIFO */}
        <div 
          onClick={() => handleCardClick('aging')}
          className="bg-white dark:bg-slate-900/95 border border-slate-200 dark:border-slate-800 hover:border-amber-500/80 rounded-xl p-3 sm:p-3.5 text-slate-900 dark:text-white flex flex-col justify-between shadow-xs dark:shadow-md relative overflow-hidden cursor-pointer transition-all group hover:bg-slate-50 dark:hover:bg-slate-855 active:scale-[0.99] min-h-[76px] sm:min-h-[82px]"
          title={`${t('kpi.fifoAgingAlert')} (${kpiData.zoneName})`}
        >
          <div className="flex items-center justify-between leading-none">
            <span className="text-xs sm:text-[13px] font-black text-slate-800 dark:text-slate-100 tracking-tight truncate">
              {t('kpi.fifoAgingAlert')}
            </span>
            <div className="w-5 h-5 sm:w-5.5 sm:h-5.5 rounded-md bg-amber-50 dark:bg-amber-500/20 text-amber-600 dark:text-amber-400 flex items-center justify-center border border-amber-200 dark:border-amber-500/40 shrink-0">
              <AlertTriangle className="w-3.5 h-3.5" />
            </div>
          </div>
          <div className="flex items-baseline my-0.5 leading-none">
            <span className={`text-2xl sm:text-3xl font-black font-mono tracking-tight ${kpiData.agingAlertCount > 0 ? 'text-amber-600 dark:text-amber-400' : 'text-slate-500 dark:text-slate-300'}`}>
              {kpiData.agingAlertCount}
            </span>
            <span className="ml-1.5 text-xs text-slate-500 dark:text-slate-300 font-extrabold shrink-0">{t('common.overdue')}</span>
          </div>
          <div className="text-[10.5px] font-bold text-amber-600 dark:text-amber-400 truncate leading-tight">
            &gt; {agingConfig?.criticalDays || 28} {t('warehouse.agingDays')}
          </div>
        </div>

      </div>
    </div>
  );
};
