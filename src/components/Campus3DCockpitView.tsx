import React, { useState } from 'react';
import { 
  InventoryItem, 
  StorageZone, 
  ShelfLevel, 
  MovementType, 
  WarehouseFacility, 
  MovementLog, 
  WmsStats, 
  AgingThresholdConfig 
} from '../types';
import { ZoneKpiFormalDashboard } from './ZoneKpiFormalDashboard';
import { CampusMasterOverview } from './CampusMasterOverview';
import { FlowRailFloorMap } from './FlowRailFloorMap';
import { DA4D1FloorStagingMap } from './DA4D1FloorStagingMap';
import { CY3TentRackMap } from './CY3TentRackMap';
import { A5TentFloorStagingMap } from './A5TentFloorStagingMap';
import { 
  Building2, 
  ExternalLink, 
  Grid
} from 'lucide-react';
import { useTranslation } from '../i18n/i18nContext';

interface Campus3DCockpitViewProps {
  items: InventoryItem[];
  facilities?: WarehouseFacility[];
  stats?: WmsStats;
  lowStockCount?: number;
  logs?: MovementLog[];
  agingConfig?: AgingThresholdConfig;
  onNavigateToZone: (target: 'A4_FLOOR' | 'A4_RACK' | 'A2_RAIL' | 'A5_TENT' | 'CY3_TENT', tentNum?: number) => void;
  onOpenScanner?: (
    zone: StorageZone, 
    bay: number, 
    level: ShelfLevel, 
    mode: MovementType,
    locatorCode?: string,
    palletPosition?: string,
    item?: InventoryItem | null
  ) => void;
  onBackToOverview?: () => void;
}

export const Campus3DCockpitView: React.FC<Campus3DCockpitViewProps> = ({
  items = [],
  stats,
  logs = [],
  agingConfig,
  onNavigateToZone,
  onOpenScanner
}) => {
  const { language } = useTranslation();
  const isEn = language === 'en';
  const [activeTab, setActiveTab] = useState<'ALL_COMPOSITE' | 'A2' | 'A4' | 'CY3' | 'A5'>('ALL_COMPOSITE');

  return (
    <div className="w-full h-full flex flex-col min-h-0 space-y-3 font-sans text-slate-900 dark:text-slate-100 animate-fadeIn">
      
      {/* Top Zone Switcher Bar */}
      <div className="bg-white dark:bg-slate-900/90 border border-slate-200 dark:border-slate-800 rounded-2xl p-3 flex flex-wrap items-center justify-between gap-3 shadow-sm dark:shadow-lg shrink-0">
        <div className="flex items-center space-x-2.5">
          <div className="w-8 h-8 rounded-xl bg-blue-50 dark:bg-blue-600/20 border border-blue-200 dark:border-blue-500/40 text-blue-600 dark:text-blue-400 flex items-center justify-center">
            <Building2 className="w-4 h-4" />
          </div>
          <div>
            <h2 className="text-sm sm:text-base font-black text-slate-900 dark:text-white">
              {isEn ? 'Master Campus 3D Twin · Unified All-Zone View' : 'Master Campus 3D Twin · ผังรวมทุกโซนในหน้าเดียว'}
            </h2>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              {isEn
                ? 'Combined 3D Twin layouts of A2, A4, CY3, and A5 Tent matching real facility blueprint'
                : 'รวม Layout 3D Twin ของอาคาร A2, A4, CY3 และ A5 Tent เข้าด้วยกันแบบ 100% ตามพิมพ์เขียวจริง'}
            </p>
          </div>
        </div>

        {/* View mode tabs */}
        <div className="flex items-center gap-1.5 bg-slate-100 dark:bg-slate-950 p-1 rounded-xl border border-slate-200 dark:border-slate-800 text-xs font-bold">
          <button
            onClick={() => setActiveTab('ALL_COMPOSITE')}
            className={`px-3 py-1.5 rounded-lg transition-all flex items-center gap-1.5 cursor-pointer ${
              activeTab === 'ALL_COMPOSITE' ? 'bg-blue-600 text-white shadow-md' : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-white dark:hover:bg-slate-900'
            }`}
          >
            <Grid className="w-3.5 h-3.5" />
            <span>{isEn ? 'All 4 Zones (Composite)' : 'ผังรวม 4 โซน (Master Composite)'}</span>
          </button>
          <button
            onClick={() => setActiveTab('A2')}
            className={`px-2.5 py-1.5 rounded-lg transition-all cursor-pointer ${activeTab === 'A2' ? 'bg-blue-600 text-white' : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'}`}
          >
            {isEn ? 'Bldg A2 (Flow Rail)' : 'อาคาร A2 (Flow Rail)'}
          </button>
          <button
            onClick={() => setActiveTab('A4')}
            className={`px-2.5 py-1.5 rounded-lg transition-all cursor-pointer ${activeTab === 'A4' ? 'bg-blue-600 text-white' : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'}`}
          >
            {isEn ? 'Bldg A4 (Rack & Floor)' : 'อาคาร A4 (Rack & Floor)'}
          </button>
          <button
            onClick={() => setActiveTab('CY3')}
            className={`px-2.5 py-1.5 rounded-lg transition-all cursor-pointer ${activeTab === 'CY3' ? 'bg-orange-600 text-white' : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'}`}
          >
            CY3 Heavy Rack (Canopy)
          </button>
          <button
            onClick={() => setActiveTab('A5')}
            className={`px-2.5 py-1.5 rounded-lg transition-all cursor-pointer ${activeTab === 'A5' ? 'bg-emerald-600 text-white' : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'}`}
          >
            A5 Tents (1-4)
          </button>
        </div>
      </div>

      {/* Main Composite Viewport Area */}
      <div className="flex-1 min-h-[600px] overflow-y-auto space-y-4 pr-1">
        {activeTab === 'ALL_COMPOSITE' && (
          <div className="w-full h-[680px] bg-white dark:bg-slate-900/90 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden shadow-lg dark:shadow-2xl">
            <CampusMasterOverview
              items={items}
              logs={logs}
              stats={stats}
              agingConfig={agingConfig}
              onNavigateToZone={onNavigateToZone as any}
              onOpenScanner={onOpenScanner}
            />
          </div>
        )}

        {activeTab === 'A2' && (
          <div className="h-[650px] bg-white dark:bg-slate-900/90 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-md dark:shadow-xl">
            <FlowRailFloorMap items={items} logs={logs} onOpenScanner={onOpenScanner || (() => {})} onNavigateToCampus={() => onNavigateToZone('A2_RAIL')} />
          </div>
        )}

        {activeTab === 'A4' && (
          <div className="h-[650px] bg-white dark:bg-slate-900/90 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-md dark:shadow-xl">
            <DA4D1FloorStagingMap items={items} logs={logs} onOpenScanner={onOpenScanner || (() => {})} onNavigateToCampus={() => onNavigateToZone('A4_FLOOR')} />
          </div>
        )}

        {activeTab === 'CY3' && (
          <div className="h-[650px] bg-white dark:bg-slate-900/90 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-md dark:shadow-xl">
            <CY3TentRackMap items={items} logs={logs} onOpenScanner={onOpenScanner || (() => {})} onNavigateToCampus={() => onNavigateToZone('CY3_TENT')} />
          </div>
        )}

        {activeTab === 'A5' && (
          <div className="h-[650px] bg-white dark:bg-slate-900/90 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 shadow-md dark:shadow-xl">
            <A5TentFloorStagingMap items={items} logs={logs} onOpenScanner={onOpenScanner || ((...args) => {})} onNavigateToCampus={() => onNavigateToZone('A5_TENT')} />
          </div>
        )}
      </div>

      {/* Universal Bottom Footer Bar */}
      <ZoneKpiFormalDashboard zoneKey="ALL" items={items} logs={logs} stats={stats} agingConfig={agingConfig} />

    </div>
  );
};
