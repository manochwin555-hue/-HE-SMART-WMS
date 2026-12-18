import React, { useState, useEffect } from 'react';
import { InventoryItem, MovementLog, MovementType, ShelfLevel, StorageZone, WmsStats, MasterDataItem, UseLineMaster, TargetUseLineMaster, ZoneCapacityMaster, WarehouseFacility, AgingThresholdConfig, CustomRackSlot, ProtectionMethod, ProductType, ProductStorageType } from './types';
import { 
  INITIAL_ITEMS, 
  INITIAL_LOGS, 
  INITIAL_STATS, 
  INITIAL_FACILITIES, 
  INITIAL_MASTER_DATA,
  SAMPLE_SIMULATION_ITEMS,
  SAMPLE_SIMULATION_LOGS,
  SAMPLE_SIMULATION_STATS
} from './data/mockData';
import { useTranslation } from './i18n/i18nContext';
import { Navbar } from './components/Navbar';
import { DashboardKPIs } from './components/DashboardKPIs';
import { RackLayout2D } from './components/RackLayout2D';
import { Rack3DViewer } from './components/Rack3DViewer';
import { QuickScannerModal } from './components/QuickScannerModal';
import { VinylWrappingActionModal } from './components/VinylWrappingActionModal';
import { MovementLogsTable } from './components/MovementLogsTable';
import { AgingFifoPanel } from './components/AgingFifoPanel';
import { InventoryListPanel } from './components/InventoryListPanel';
import { MasterListPanel } from './components/MasterListPanel';
import { FlowRailFloorMap } from './components/FlowRailFloorMap';
import { A5TentFloorStagingMap } from './components/A5TentFloorStagingMap';
import { CY3TentRackMap } from './components/CY3TentRackMap';
import { DA4D1FloorStagingMap } from './components/DA4D1FloorStagingMap';
import { Campus3DCockpitView } from './components/Campus3DCockpitView';
import { CampusMasterOverview } from './components/CampusMasterOverview';
import { GlobalSearchZoneLookup } from './components/GlobalSearchZoneLookup';
import { calculateVinylWrappingStatus, getBangkokDateString } from './utils/vinylWrappingRule';
import { recalculateInventoryConsistency, validateSlotPlacement, getModelStdCapacity } from './utils/inventoryConsistency';
import { executeBatchMovementTransaction, executeMovementTransaction, executeRelocateTransaction, BatchMovementInput, MovementInput } from './utils/movementTransaction';
import { SelectedLocatorSlot } from './utils/multiLocatorHelper';
import { resolveCanonicalCoordinate } from './utils/locatorUtils';
import { LanguageToggle } from './components/common/LanguageToggle';
import { ThemeToggle } from './components/common/ThemeToggle';
import { useTheme } from './contexts/ThemeContext';
import { useTabletViewport } from './hooks/useTabletViewport';
import { Search, X } from 'lucide-react';

const initialMasterData: MasterDataItem[] = INITIAL_MASTER_DATA;

const initialZoneCapacities: ZoneCapacityMaster[] = [
  { zone: 'B', standardPalletsPerBay: 8, defaultStdQtyPerPallet: 80, description: 'Rack Zone B (8 Pallets / Bay)' },
  { zone: 'C', standardPalletsPerBay: 8, defaultStdQtyPerPallet: 80, description: 'Rack Zone C (8 Pallets / Bay)' },
  { zone: 'D', standardPalletsPerBay: 8, defaultStdQtyPerPallet: 80, description: 'Rack Zone D (8 Pallets / Bay)' },
  { zone: 'E', standardPalletsPerBay: 8, defaultStdQtyPerPallet: 80, description: 'Rack Zone E (8 Pallets / Bay)' },
  { zone: 'F', standardPalletsPerBay: 8, defaultStdQtyPerPallet: 80, description: 'Rack Zone F (8 Pallets / Bay)' },
  { zone: 'G', standardPalletsPerBay: 8, defaultStdQtyPerPallet: 80, description: 'Rack Zone G (8 Pallets / Bay)' },
  { zone: 'H', standardPalletsPerBay: 8, defaultStdQtyPerPallet: 80, description: 'Rack Zone H (8 Pallets / Bay)' },
  { zone: 'I', standardPalletsPerBay: 8, defaultStdQtyPerPallet: 80, description: 'Rack Zone I (8 Pallets / Bay)' },
  { zone: 'J', standardPalletsPerBay: 8, defaultStdQtyPerPallet: 80, description: 'Rack Zone J (8 Pallets / Bay)' },
  { zone: 'K', standardPalletsPerBay: 8, defaultStdQtyPerPallet: 80, description: 'Rack Zone K (8 Pallets / Bay)' },
];

export default function App() {
  const { t, language, setLanguage } = useTranslation();
  const { sidebarMode } = useTabletViewport();
  const isEn = language === 'en';
  const [activeTab, setActiveTab] = useState<string>('campus_overview');
  const [showZoneTopSearch, setShowZoneTopSearch] = useState<boolean>(false);
  const isZoneTab = ['blueprint', 'dashboard', 'campus_overview', 'a4_floor', 'a4_rack', 'layout', 'flow_floor', 'tent_layout', 'cy3_layout'].includes(activeTab);

  // Auto-close zone top search dropdown when switching tabs
  useEffect(() => {
    setShowZoneTopSearch(false);
  }, [activeTab]);
  const [activeStation, setActiveStation] = useState<string>('ALL');
  const { themeMode, setThemeMode, toggleTheme } = useTheme();

  const DEFAULT_LINES: UseLineMaster[] = [
    { id: 'HE1', name: 'Line HE1', description: 'สายการผลิตเครื่องทำความร้อน HE1 (โรง A2)' },
    { id: 'HE2', name: 'Line HE2', description: 'สายการผลิตเครื่องทำความร้อน HE2 (โรง A2)' },
    { id: 'HE3', name: 'Line HE3', description: 'สายการผลิตเครื่องทำความร้อน HE3 (โรง A2)' },
    { id: 'HE4', name: 'Line HE4', description: 'สายการผลิตเครื่องทำความร้อน HE4 (โรง A4)' },
    { id: 'HE5', name: 'Line HE5', description: 'สายการผลิตเครื่องทำความร้อน HE5 (โรง A4)' },
    { id: 'Y1', name: 'Line Y1', description: 'สายการผลิตคอยล์/ท่อ Y1' },
    { id: 'Y2', name: 'Line Y2', description: 'สายการผลิตคอยล์/ท่อ Y2' },
    { id: 'Y3', name: 'Line Y3', description: 'สายการผลิตคอยล์/ท่อ Y3' },
    { id: 'Y4', name: 'Line Y4', description: 'สายการผลิตคอยล์/ท่อ Y4' },
    { id: 'Y5', name: 'Line Y5', description: 'สายการผลิตคอยล์/ท่อ Y5' },
  ];

  const [masterData, setMasterData] = useState<MasterDataItem[]>(() => {
    const saved = localStorage.getItem('lge_wms_master_data');
    const seen = new Set<string>();
    const merged: MasterDataItem[] = [];

    // Prioritize clean INITIAL_MASTER_DATA with 100% accurate parts, tools and capacities
    for (const item of INITIAL_MASTER_DATA) {
      const key = item.modelHE.trim().toUpperCase();
      if (!seen.has(key)) {
        seen.add(key);
        merged.push(item);
      }
    }

    // Preserve any custom user-added parts from localStorage
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          for (const it of parsed) {
            if (!it || !it.modelHE) continue;
            const key = it.modelHE.trim().toUpperCase();
            if (!seen.has(key)) {
              seen.add(key);
              merged.push(it);
            }
          }
        }
      } catch (e) {
        // ignore
      }
    }
    return merged;
  });

  useEffect(() => {
    localStorage.setItem('lge_wms_master_data', JSON.stringify(masterData));
  }, [masterData]);

  const [useLines, setUseLines] = useState<UseLineMaster[]>(() => {
    const saved = localStorage.getItem('lge_wms_use_lines');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          const lineMap = new Map<string, UseLineMaster>();
          DEFAULT_LINES.forEach(l => lineMap.set(l.id, l));
          parsed.forEach((l: UseLineMaster) => {
            if (l && l.id && l.id.toUpperCase() !== 'REPAIR') lineMap.set(l.id, l);
          });
          lineMap.delete('REPAIR');
          return Array.from(lineMap.values());
        }
      } catch (e) {
        // ignore
      }
    }
    return DEFAULT_LINES;
  });

  useEffect(() => {
    localStorage.setItem('lge_wms_use_lines', JSON.stringify(useLines));
  }, [useLines]);

  const [targetUseLines, setTargetUseLines] = useState<TargetUseLineMaster[]>(() => {
    const saved = localStorage.getItem('lge_wms_target_use_lines');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          const map = new Map<string, TargetUseLineMaster>();
          parsed.forEach((l: TargetUseLineMaster) => {
            if (l && l.id && l.id.trim().toUpperCase() !== 'OTHER') {
              map.set(l.id.trim().toUpperCase(), { ...l, id: l.id.trim().toUpperCase() });
            }
          });
          map.delete('OTHER');
          return Array.from(map.values());
        }
      } catch (e) {
        // ignore
      }
    }
    return [
      { id: 'A2', name: 'Line A2', description: 'สายการประกอบหลัก A2 (Main Assembly Plant A2)' },
      { id: 'A4', name: 'Line A4', description: 'สายการประกอบหลัก A4 (Main Assembly Plant A4)' },
      { id: 'A6', name: 'Line A6', description: 'สายการประกอบ A6 (Assembly Line A6)' },
      { id: 'A7', name: 'Line A7', description: 'สายการประกอบ A7 (Assembly Line A7)' },
      { id: 'A8', name: 'Line A8', description: 'สายการประกอบ A8 (Assembly Line A8)' },
      { id: 'A9', name: 'Line A9', description: 'สายการประกอบ A9 (Assembly Line A9)' },
      { id: 'SUB_LINE', name: 'Sub Line', description: 'สายงานย่อยเตรียมชิ้นส่วน (Sub-Assembly Staging Line)' }
    ];
  });

  useEffect(() => {
    localStorage.setItem('lge_wms_target_use_lines', JSON.stringify(targetUseLines));
  }, [targetUseLines]);
  const [zoneCapacities, setZoneCapacities] = useState<ZoneCapacityMaster[]>(initialZoneCapacities);
  const [facilities, setFacilities] = useState<WarehouseFacility[]>(INITIAL_FACILITIES);
  const [activeFacilityId, setActiveFacilityId] = useState<string>('ALL');
  
  const [items, setItems] = useState<InventoryItem[]>(() => {
    const saved = localStorage.getItem('lge_wms_items');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) {
          return recalculateInventoryConsistency(parsed, initialMasterData);
        }
      } catch (e) {
        // ignore
      }
    }
    return recalculateInventoryConsistency(INITIAL_ITEMS, initialMasterData);
  });

  const [logs, setLogs] = useState<MovementLog[]>(() => {
    const cleanupFlagKey = 'lge_wms_logs_cleanup_v1';
    if (localStorage.getItem(cleanupFlagKey) !== 'done') {
      // Clear ONLY old/invalid movement history logs once per user request while keeping stock items, CY3 coordinates, and Master Parts 100% untouched
      localStorage.setItem('lge_wms_logs', JSON.stringify([]));
      localStorage.setItem(cleanupFlagKey, 'done');
      return [];
    }
    const saved = localStorage.getItem('lge_wms_logs');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      } catch (e) {
        // ignore
      }
    }
    return INITIAL_LOGS;
  });

  const [stats, setStats] = useState<WmsStats>(INITIAL_STATS);

  // Sync items and logs to localStorage
  useEffect(() => {
    localStorage.setItem('lge_wms_items', JSON.stringify(items));
  }, [items]);

  useEffect(() => {
    localStorage.setItem('lge_wms_logs', JSON.stringify(logs));
  }, [logs]);

  // Handler to clear all simulated stock and movement logs
  const handleClearAllData = () => {
    if (window.confirm(isEn
      ? 'Clear all stock and movement logs to prepare for live data entry?'
      : 'ต้องการล้างข้อมูลสต็อกและประวัติเคลื่อนย้ายทั้งหมดเพื่อเตรียมกรอกข้อมูลจริงหรือไม่?'
    )) {
      setItems([]);
      setLogs([]);
      setStats({
        totalBalanceUnits: 0,
        todayInScanCount: 0,
        todayOutScanCount: 0,
        occupiedRacksCount: 0,
        totalRackCapacity: 680,
        agingAlertCount: 0,
        rackBFOccupied: 0,
        rackBFCapacity: 480,
        rackJGOccupied: 0,
        rackJGCapacity: 200
      });
      localStorage.setItem('lge_wms_items', JSON.stringify([]));
      localStorage.setItem('lge_wms_logs', JSON.stringify([]));
      alert(isEn ? 'All stock and log data cleared. Ready for live input.' : 'ล้างข้อมูลเรียบร้อยแล้ว ระบบพร้อมสำหรับข้อมูลจริง');
    }
  };

  // Handler to load sample simulation data
  const handleLoadSampleData = () => {
    if (window.confirm(isEn
      ? 'Load sample simulation data for testing?'
      : 'ต้องการโหลดข้อมูลจำลองตัวอย่างสำหรับทดสอบระบบหรือไม่?'
    )) {
      setItems(SAMPLE_SIMULATION_ITEMS);
      setLogs(SAMPLE_SIMULATION_LOGS);
      setStats(SAMPLE_SIMULATION_STATS);
      localStorage.setItem('lge_wms_items', JSON.stringify(SAMPLE_SIMULATION_ITEMS));
      localStorage.setItem('lge_wms_logs', JSON.stringify(SAMPLE_SIMULATION_LOGS));
      alert(isEn ? 'Sample simulation data loaded.' : 'โหลดข้อมูลจำลองเรียบร้อยแล้ว');
    }
  };

  const [globalSearchQuery, setGlobalSearchQuery] = useState<string>('');
  const [a4InitialTab, setA4InitialTab] = useState<'FLOOR_DA4D1' | 'RACK_ZONES' | 'FULL3D'>('FULL3D');
  const [a5InitialTent, setA5InitialTent] = useState<number | undefined>(undefined);

  // Dynamic Aging Threshold Config State (New 5-Level 28-day standard)
  const [agingConfig, setAgingConfig] = useState<AgingThresholdConfig>(() => {
    const defaultVal: AgingThresholdConfig = {
      safeDaysMin: 0,
      safeDaysMax: 21,
      warningDaysMin: 22,
      warningDaysMax: 24,
      urgentDaysMin: 25,
      urgentDaysMax: 27,
      dueDay: 28,
      criticalDays: 28,
      indoorRubberCapDays: 28,
      autoAlertEnabled: true,
      notifyOnFifoViolation: true,
      customRuleName: 'มาตรฐาน Vinyl Wrapping 5 ระดับ (รอบ 28 วัน)'
    };

    const saved = localStorage.getItem('lge_wms_aging_config');
    if (saved) {
      try {
        const parsed = JSON.parse(saved);
        // If legacy preset (14/30 or 29/42) was cached, upgrade to new 28-day standard
        if (parsed.safeDaysMax === 29 || parsed.safeDaysMax === 14 || parsed.criticalDays === 42 || parsed.criticalDays === 30 || !parsed.warningDaysMin) {
          return {
            ...defaultVal,
            ...parsed,
            safeDaysMin: 0,
            safeDaysMax: parsed.safeDaysMax === 29 || parsed.safeDaysMax === 14 ? 21 : parsed.safeDaysMax,
            warningDaysMin: parsed.warningDaysMin ?? 22,
            warningDaysMax: parsed.warningDaysMax === 42 || parsed.warningDaysMax === 30 ? 24 : (parsed.warningDaysMax ?? 24),
            urgentDaysMin: parsed.urgentDaysMin ?? 25,
            urgentDaysMax: parsed.urgentDaysMax ?? 27,
            dueDay: parsed.dueDay ?? 28,
            criticalDays: parsed.criticalDays === 42 || parsed.criticalDays === 30 ? 28 : (parsed.criticalDays ?? 28),
            indoorRubberCapDays: parsed.indoorRubberCapDays ?? 28,
            customRuleName: parsed.customRuleName && !parsed.customRuleName.includes('14/30') ? parsed.customRuleName : 'มาตรฐาน Vinyl Wrapping 5 ระดับ (รอบ 28 วัน)'
          };
        }
        return {
          ...defaultVal,
          ...parsed
        };
      } catch {
        // ignore
      }
    }
    return defaultVal;
  });

  useEffect(() => {
    localStorage.setItem('lge_wms_aging_config', JSON.stringify(agingConfig));
  }, [agingConfig]);

  // Dynamic Custom Rack & Storage Slots
  const [customSlots, setCustomSlots] = useState<CustomRackSlot[]>([
    { id: 'RACK-B', stationId: 'STATION_1', zone: 'B', bayNumber: 12, maxLevels: 4, storageType: 'RACK', capacityPerLevel: 2, status: 'ACTIVE', description: 'Selective Rack Zone B' },
    { id: 'RACK-C', stationId: 'STATION_1', zone: 'C', bayNumber: 12, maxLevels: 4, storageType: 'RACK', capacityPerLevel: 2, status: 'ACTIVE', description: 'Selective Rack Zone C' },
    { id: 'RACK-D', stationId: 'STATION_1', zone: 'D', bayNumber: 12, maxLevels: 4, storageType: 'RACK', capacityPerLevel: 2, status: 'ACTIVE', description: 'Selective Rack Zone D' },
    { id: 'RACK-E', stationId: 'STATION_1', zone: 'E', bayNumber: 12, maxLevels: 4, storageType: 'RACK', capacityPerLevel: 2, status: 'ACTIVE', description: 'Selective Rack Zone E' },
    { id: 'RACK-F', stationId: 'STATION_1', zone: 'F', bayNumber: 12, maxLevels: 4, storageType: 'RACK', capacityPerLevel: 2, status: 'ACTIVE', description: 'Selective Rack Zone F' },
    { id: 'RACK-G', stationId: 'STATION_1', zone: 'G', bayNumber: 5, maxLevels: 4, storageType: 'RACK', capacityPerLevel: 1, status: 'ACTIVE', description: 'Rack Zone G (Top Area)' },
    { id: 'RACK-H', stationId: 'STATION_1', zone: 'H', bayNumber: 5, maxLevels: 4, storageType: 'RACK', capacityPerLevel: 1, status: 'ACTIVE', description: 'Rack Zone H (Top Area)' },
    { id: 'RACK-I', stationId: 'STATION_1', zone: 'I', bayNumber: 5, maxLevels: 4, storageType: 'RACK', capacityPerLevel: 1, status: 'ACTIVE', description: 'Rack Zone I (Top Area)' },
    { id: 'RACK-J', stationId: 'STATION_1', zone: 'J', bayNumber: 5, maxLevels: 4, storageType: 'RACK', capacityPerLevel: 1, status: 'ACTIVE', description: 'Rack Zone J (Top Area)' },
    { id: 'RACK-K', stationId: 'STATION_1', zone: 'K', bayNumber: 5, maxLevels: 4, storageType: 'RACK', capacityPerLevel: 1, status: 'ACTIVE', description: 'Rack Zone K (Top Area)' },
    { id: 'FLOW-01', stationId: 'STATION_2', zone: 'FR1', bayNumber: 1, maxLevels: 1, storageType: 'FLOW_RAIL', capacityPerLevel: 5, status: 'ACTIVE', description: 'Flow Roller Lane 1' },
    { id: 'FLOW-02', stationId: 'STATION_2', zone: 'FR2', bayNumber: 1, maxLevels: 1, storageType: 'FLOW_RAIL', capacityPerLevel: 5, status: 'ACTIVE', description: 'Flow Roller Lane 2' },
    { id: 'FLOOR-A', stationId: 'STATION_2', zone: 'FL-A', bayNumber: 4, maxLevels: 1, storageType: 'FLOOR_STAGING', capacityPerLevel: 4, status: 'ACTIVE', description: 'Floor Staging Zone A' },
    { id: 'FLOOR-B', stationId: 'STATION_2', zone: 'FL-B', bayNumber: 4, maxLevels: 1, storageType: 'FLOOR_STAGING', capacityPerLevel: 4, status: 'ACTIVE', description: 'Floor Staging Zone B' },
  ]);

  // Handle drill-down navigation from Master Campus overview to specific building/zone
  const handleCampusZoneNavigation = (target: 'A4_MACRO' | 'A4_RACK' | 'A4_FLOOR' | 'A4_3D' | 'A2_RAIL' | 'A2_MACRO' | 'A2_SPLIT' | 'A5_TENT' | 'A5_MACRO' | 'CY3_TENT', tentNum?: number) => {
    if (target === 'A4_RACK' || target === 'A4_3D') {
      setA4InitialTab('FULL3D');
      setActiveTab('a4_rack');
    } else if (target === 'A4_FLOOR' || target === 'A4_MACRO') {
      setA4InitialTab('FLOOR_DA4D1');
      setActiveTab('a4_floor');
    } else if (target === 'A2_RAIL' || target === 'A2_MACRO' || target === 'A2_SPLIT') {
      setActiveTab('flow_floor');
    } else if (target === 'A5_TENT' || target === 'A5_MACRO') {
      setA5InitialTent(tentNum);
      setActiveTab('tent_layout');
    } else if (target === 'CY3_TENT') {
      setActiveTab('cy3_layout');
    }
  };

  // Filtered items based on activeFacilityId
  const displayedItems = activeFacilityId === 'ALL'
    ? items
    : items.filter(it => it.facilityId === activeFacilityId || (!it.facilityId && activeFacilityId === 'FAC-A4'));

  // Count items below safety stock
  const lowStockCount = displayedItems.filter((it) => it.quantity <= (it.safetyStock ?? 300)).length;

  // 3D Inspector active state
  const [selected3DZone, setSelected3DZone] = useState<StorageZone>('E');
  const [selected3DBay, setSelected3DBay] = useState<number>(6);

  // Scanner Modal state
  const [isScannerOpen, setIsScannerOpen] = useState<boolean>(false);
  const [scannerZone, setScannerZone] = useState<StorageZone>('E');
  const [scannerBay, setScannerBay] = useState<number>(6);
  const [scannerLevel, setScannerLevel] = useState<ShelfLevel>(1);
  const [scannerMode, setScannerMode] = useState<MovementType>('IN');
  const [scannerLocatorCode, setScannerLocatorCode] = useState<string | undefined>(undefined);
  const [scannerPalletPosition, setScannerPalletPosition] = useState<string | undefined>(undefined);
  const [scannerTargetItem, setScannerTargetItem] = useState<InventoryItem | null>(null);
  const [isScannerEditMode, setIsScannerEditMode] = useState<boolean>(false);
  const [scannerBatchSlots, setScannerBatchSlots] = useState<SelectedLocatorSlot[]>([]);
  const [isScannerBatchMode, setIsScannerBatchMode] = useState<boolean>(false);
  const batchSuccessCallbackRef = React.useRef<(() => void) | undefined>(undefined);

  // Vinyl Action Modal state
  const [activeVinylItem, setActiveVinylItem] = useState<InventoryItem | null>(null);
  const [auditLogs, setAuditLogs] = useState<any[]>([]);

  const handleVinylActionSave = (updatedItem: InventoryItem, log: any) => {
     // Re-calculate the actual logic status for the updated item
     let finalAgingStatus = updatedItem.agingStatus;
     let finalHoldStatus = updatedItem.holdStatus;
     let finalHoldReason = updatedItem.holdReason;
     
     if (updatedItem.protectionMethod === 'VINYL_WRAPPING' && updatedItem.wrappingDate) {
        const todayStr = getBangkokDateString(new Date());
        const vinylRes = calculateVinylWrappingStatus(updatedItem.wrappingDate, todayStr, updatedItem.wrappingCondition, new Date(), language as 'th' | 'en');
        finalAgingStatus = vinylRes.agingStatus;
        finalHoldStatus = vinylRes.holdStatus;
        finalHoldReason = vinylRes.holdReason;
     }

     const newItems = items.map(it => 
       it.id === updatedItem.id 
         ? { ...updatedItem, agingStatus: finalAgingStatus, holdStatus: finalHoldStatus, holdReason: finalHoldReason } 
         : it
     );
     setItems(newItems);
     setAuditLogs(prev => [log, ...prev]);
     setActiveVinylItem(null);
  };

  // Trigger Scanner Modal with target location
  
  // Recalculate stats dynamically when items change
  useEffect(() => {
    const threshold = agingConfig?.criticalDays || 30;
    const newAgingAlertCount = items.filter(it => 
      ['WARNING', 'URGENT', 'DUE_TODAY', 'EXPIRED', 'CONDITION_NG', 'DATA_INCOMPLETE'].includes(it.agingStatus) || 
      it.agingDays > threshold
    ).length;
    
    setStats(prev => {
      if (prev.agingAlertCount !== newAgingAlertCount) {
        return { ...prev, agingAlertCount: newAgingAlertCount };
      }
      return prev;
    });
  }, [items, agingConfig]);

  const handleOpenScanner = (
    targetZone: StorageZone = selected3DZone,
    targetBay: number = selected3DBay,
    targetLevel: ShelfLevel = 1,
    mode: MovementType = 'IN',
    locatorCode?: string,
    palletPosition?: string,
    targetItem?: InventoryItem | null
  ) => {
    setScannerZone(targetZone);
    setScannerBay(targetBay);
    setScannerLevel(targetLevel);
    setScannerMode(mode);
    setScannerLocatorCode(locatorCode);
    setScannerPalletPosition(palletPosition);
    setScannerTargetItem(targetItem || null);
    setIsScannerEditMode(false);
    setScannerBatchSlots([]);
    setIsScannerBatchMode(false);
    batchSuccessCallbackRef.current = undefined;
    setIsScannerOpen(true);
  };

  const handleOpenBatchScanner = (
    slots: SelectedLocatorSlot[],
    mode: MovementType = 'IN',
    onBatchDone?: () => void
  ) => {
    const first = slots[0];
    setScannerZone(first ? first.zone : selected3DZone);
    setScannerBay(first ? first.bayNumber : selected3DBay);
    setScannerLevel(first ? first.level : (1 as ShelfLevel));
    setScannerMode(mode);
    setScannerLocatorCode(first?.locatorCode);
    setScannerPalletPosition(first?.palletPosition);
    setScannerTargetItem(first?.item || null);
    setIsScannerEditMode(false);
    setScannerBatchSlots(slots);
    setIsScannerBatchMode(true);
    batchSuccessCallbackRef.current = onBatchDone;
    setIsScannerOpen(true);
  };

  const handleOpenEditItem = (item: InventoryItem) => {
    setScannerZone(item.zone);
    setScannerBay(item.bayNumber);
    setScannerLevel(item.level);
    setScannerMode('IN');
    setScannerLocatorCode(item.locatorCode);
    setScannerPalletPosition(item.palletPosition);
    setScannerTargetItem(item);
    setIsScannerEditMode(true);
    setScannerBatchSlots([]);
    setIsScannerBatchMode(false);
    batchSuccessCallbackRef.current = undefined;
    setIsScannerOpen(true);
  };

  // Open layout view for specific zone & bay
  const handleOpen3DForBay = (zone: StorageZone, bayNumber: number) => {
    setSelected3DZone(zone);
    setSelected3DBay(bayNumber);
    if (typeof zone === 'string' && (zone.startsWith('CY3') || zone.startsWith('DY3T'))) {
      setActiveTab('cy3_layout');
    } else if (typeof zone === 'string' && (zone.startsWith('FL-') || zone.startsWith('X') || zone === 'A' || zone.includes('FLOOR') || zone.includes('DA4D-1'))) {
      setActiveTab('a4_floor');
    } else {
      setA4InitialTab('RACK_ZONES');
      setActiveTab('a4_rack');
    }
  };

  // Handle Save from Scanner Modal (AUD-06 & AUD-08 atomic handler)
  const handleSaveMovement = (data: MovementInput): { ok: boolean; error?: string } => {
    const result = executeMovementTransaction({
      data,
      items,
      logs,
      stats,
      masterData,
      language: language as 'th' | 'en'
    });

    if (!result.ok) {
      return { ok: false, error: result.error };
    }

    setItems(result.items);
    setLogs(result.logs);
    setStats(result.stats);
    return { ok: true };
  };

  const handleSaveBatchMovement = (batch: BatchMovementInput): { ok: boolean; error?: string } => {
    const result = executeBatchMovementTransaction({
      batch,
      items,
      logs,
      stats,
      masterData,
      language: language as 'th' | 'en',
    });

    if (!result.ok) {
      return { ok: false, error: result.error };
    }

    setItems(result.items);
    setLogs(result.logs);
    setStats(result.stats);
    return { ok: true };
  };

  // Quick pick aging item (AUD-08: always pass exact locatorCode, palletPosition, and item so P2 never falls back to P1)
  const handleQuickPickAgingItem = (item: InventoryItem) => {
    handleOpenScanner(
      item.zone,
      item.bayNumber,
      item.level,
      'OUT',
      item.locatorCode,
      item.palletPosition,
      item
    );
  };

  // Stock Relocation Handler (AUD-02: preserve all metadata, use canonical target locator, log TRANSFER)
  const handleRelocateItem = (
    itemId: string,
    newZone: string,
    newBay: number,
    newLevel: number,
    _newStorageType?: any,
    newPalletPosition?: string,
    newLocatorCode?: string
  ) => {
    const result = executeRelocateTransaction({
      itemId,
      newZone,
      newBay,
      newLevel,
      newPalletPosition,
      newLocatorCode,
      items,
      logs,
      stats,
      masterData,
      language: language as 'th' | 'en'
    });

    if (!result.ok) {
      return { ok: false, error: result.error };
    }

    setItems(result.items);
    setLogs(result.logs);
    setStats(result.stats);
    return { ok: true };
  };

  const appContainerRef = React.useRef<HTMLDivElement>(null);
  const [isFullscreen, setIsFullscreen] = useState(false);

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      appContainerRef.current?.requestFullscreen().catch(err => {
        console.error(`Error attempting to enable fullscreen: ${err.message}`);
      });
    } else {
      document.exitFullscreen();
    }
  };

  React.useEffect(() => {
    const handleFullscreenChange = () => {
      setIsFullscreen(!!document.fullscreenElement);
    };
    document.addEventListener('fullscreenchange', handleFullscreenChange);
    return () => document.removeEventListener('fullscreenchange', handleFullscreenChange);
  }, []);

  return (
    <div
      ref={appContainerRef}
      className={`h-dvh w-full bg-slate-100 dark:bg-[#07090D] text-slate-900 dark:text-[#F4F7FB] font-sans antialiased selection:bg-blue-600 selection:text-white flex ${
        sidebarMode === 'drawer' ? 'flex-col' : 'flex-row'
      } min-w-0 max-w-full overflow-hidden`}
    >
      {/* Collapsible Left Navigation Sidebar */}
      <Navbar
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        facilities={facilities}
        activeFacilityId={activeFacilityId}
        setActiveFacilityId={setActiveFacilityId}
        activeStation={activeStation}
        setActiveStation={setActiveStation}
        onOpenScanner={() => handleOpenScanner()}
        agingCount={stats.agingAlertCount}
        lowStockCount={lowStockCount}
        isFullscreen={isFullscreen}
        toggleFullscreen={toggleFullscreen}
        language={language}
        setLanguage={setLanguage}
        isDarkMode={themeMode !== 'light'}
        toggleDarkMode={toggleTheme}
        themeMode={themeMode}
        setThemeMode={setThemeMode}
      />

      {/* Flexible Right Main Content Wrapper */}
      <div className="flex-1 flex flex-col min-w-0 min-h-0 h-full overflow-hidden w-full relative">


        {/* Sticky Top Bar: Hidden on Zone Pages by Default (matching Full Screen), Shown on Data Tables (Inventory, Logs, Master, Printer) or when toggled */}
        {!isFullscreen && (!isZoneTab || showZoneTopSearch) && (
          <div className="shrink-0 sticky top-0 z-30 bg-white/95 dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 shadow-xs dark:shadow-md animate-fadeIn">
            <header className="px-2 sm:px-3.5 py-1 flex items-center justify-between gap-2 w-full">
              <div className="hidden lg:flex items-center space-x-2 min-w-0 shrink-0">
                <span className="text-xs sm:text-[13px] font-black text-slate-800 dark:text-slate-200 tracking-tight truncate">
                  {t('common.systemSubtitle')}
                </span>
                <span className="px-1.5 py-0.5 rounded bg-blue-50 dark:bg-blue-500/20 text-blue-700 dark:text-blue-300 text-[10px] font-mono font-black border border-blue-200 dark:border-blue-500/40 shrink-0">
                  A2 &bull; A4 &bull; A5 &bull; CY3
                </span>
              </div>
              
              {/* Global Search Bar with Real-time Zone Breakdown Lookup */}
              <div className="flex-1 max-w-xl min-w-[150px]">
                <GlobalSearchZoneLookup
                  items={items}
                  searchQuery={globalSearchQuery}
                  onSearchChange={setGlobalSearchQuery}
                  onNavigateToZone={handleCampusZoneNavigation}
                  onSelectTab={setActiveTab}
                  onOpen3DForLocator={(z, b) => handleOpen3DForBay(z, b)}
                  onOpenScanForLevel={(z, b, l, m) => handleOpenScanner(z, b, l, m)}
                  placeholder={t('common.searchPlaceholder')}
                />
              </div>

              <div className="flex items-center space-x-1.5 shrink-0">
                {sidebarMode !== 'drawer' && (
                  <>
                    <ThemeToggle variant="compact" size="xs" />
                    <LanguageToggle size="xs" />
                  </>
                )}
                {/* Close Search Bar Button when opened on Zone Views */}
                {isZoneTab && showZoneTopSearch && (
                  <button
                    onClick={() => setShowZoneTopSearch(false)}
                    className="p-1 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white border border-slate-300 dark:border-slate-700 transition-colors cursor-pointer"
                    title={isEn ? 'Hide search bar' : 'ซ่อนแถบค้นหา'}
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>
            </header>
          </div>
        )}

        {/* Main Content Container (No window scroll on Zone Views, fits screen perfectly) */}
        <main className={`w-full flex-1 ${isZoneTab ? 'overflow-hidden p-0' : 'overflow-hidden px-1 sm:px-2 min-h-0'} transition-all flex flex-col`}>

          {/* Dynamic Tab Views: Unified Master Map ("ผังรวม") - Pure 3D Digital Twin Layout */}
          {(activeTab === 'campus_overview' || activeTab === 'blueprint') && (
            <div className="w-full h-full flex-1 min-h-0 flex flex-col overflow-hidden animate-fadeIn">
              <CampusMasterOverview
                items={displayedItems}
                facilities={facilities}
                stats={stats}
                lowStockCount={lowStockCount}
                logs={logs}
                agingConfig={agingConfig}
                searchQuery={globalSearchQuery}
                onUpdateSearchQuery={setGlobalSearchQuery}
                onNavigateToZone={handleCampusZoneNavigation}
                onOpenScanner={(z, b, l, m, loc, pos, item) => handleOpenScanner(z as any, b, l as any, m || 'IN', loc, pos, item)}
                onOpen3D={(z, b) => handleOpen3DForBay(z as any, b)}
              />
            </div>
          )}


          {/* 🟨 SEPARATE VIEW 1: A4 FLOOR STAGING (DA4D-1 432 Pallets) */}
          {activeTab === 'a4_floor' && (
            <div className="w-full h-full flex-1 min-h-0 flex flex-col overflow-hidden animate-fadeIn">
              <DA4D1FloorStagingMap
                items={displayedItems}
                logs={logs}
                searchQuery={globalSearchQuery}
                onUpdateSearchQuery={setGlobalSearchQuery}
                onOpenScanner={(z, b, l, m, loc, pos, item) => handleOpenScanner(z, b, l, m, loc, pos, item)}
                onOpenBatchScanner={handleOpenBatchScanner}
                onRelocateItem={(item) => {
                  handleOpenScanner(item.zone, item.bayNumber, item.level, 'TRANSFER', item.locatorCode, item.palletPosition, item);
                }}
                onEditItem={handleOpenEditItem}
                onNavigateToRack={() => setActiveTab('a4_rack')}
                onNavigateToCampus={() => setActiveTab('campus_overview')}
                onToggleFullscreen={toggleFullscreen}
                isDashboardFullscreen={isFullscreen}
              />
            </div>
          )}

          {/* 🏗️ SEPARATE VIEW 2: A4 SELECTIVE RACKS (DA4D-2 & DA4D-3 680 Pallets) */}
          {(activeTab === 'a4_rack' || activeTab === 'layout') && (
            <div className="w-full h-full flex-1 min-h-0 flex flex-col overflow-hidden animate-fadeIn">
              <RackLayout2D
                items={displayedItems}
                logs={logs}
                searchQuery={globalSearchQuery}
                onUpdateSearchQuery={setGlobalSearchQuery}
                initialSectionTab={a4InitialTab}
                onSelectBay={(z, b) => handleOpen3DForBay(z, b)}
                onOpen3D={(z, b) => handleOpen3DForBay(z, b)}
                onOpenScanner={(z, b, l, m, loc, pos, item) => handleOpenScanner(z, b, l, m, loc, pos, item)}
                onOpenBatchScanner={handleOpenBatchScanner}
                onRelocateItem={(item) => {
                  handleOpenScanner(item.zone, item.bayNumber, item.level, 'TRANSFER', item.locatorCode, item.palletPosition, item);
                }}
                onEditItem={handleOpenEditItem}
                onNavigateToFloor={() => setActiveTab('a4_floor')}
                onNavigateToCampus={() => setActiveTab('campus_overview')}
                isDashboardFullscreen={isFullscreen}
              />
            </div>
          )}

          {activeTab === 'flow_floor' && (
            <div className="w-full h-full flex-1 min-h-0 flex flex-col overflow-hidden animate-fadeIn">
              <FlowRailFloorMap
                items={displayedItems}
                logs={logs}
                searchQuery={globalSearchQuery}
                onUpdateSearchQuery={setGlobalSearchQuery}
                onSelectSlot={(st, z, b, l) => {
                  setScannerZone(z as StorageZone);
                  setScannerBay(b);
                  setScannerLevel(l as ShelfLevel);
                }}
                onOpenScanner={(z, b, l, m, loc, pos, item) => handleOpenScanner(z, b, l, m, loc, pos, item)}
                onOpenBatchScanner={handleOpenBatchScanner}
                onRelocateItem={(item) => {
                  handleOpenScanner(item.zone, item.bayNumber, item.level, 'TRANSFER', item.locatorCode, item.palletPosition, item);
                }}
                onEditItem={handleOpenEditItem}
                onNavigateToCampus={() => setActiveTab('campus_overview')}
              />
            </div>
          )}

          {activeTab === 'tent_layout' && (
            <div className="w-full h-full flex-1 min-h-0 flex flex-col overflow-hidden animate-fadeIn">
              <A5TentFloorStagingMap
                items={displayedItems}
                logs={logs}
                searchQuery={globalSearchQuery}
                onUpdateSearchQuery={setGlobalSearchQuery}
                initialTentNumber={a5InitialTent}
                onSelectSlot={(tentId, groupNumber, rowCode, columnNumber) => {
                  // Pre-set scanner target with appropriate zone/bay if scanned
                  setScannerZone('A' as StorageZone);
                  setScannerBay(groupNumber);
                  setScannerLevel(1 as ShelfLevel);
                }}
                onOpenScanner={(z, b, l, m, loc, pos, item) => handleOpenScanner(z, b, l, m, loc, pos, item)}
                onOpenBatchScanner={handleOpenBatchScanner}
                onRelocateItem={(item) => {
                  handleOpenScanner(item.zone, item.bayNumber, item.level, 'TRANSFER', item.locatorCode, item.palletPosition, item);
                }}
                onEditItem={handleOpenEditItem}
                onNavigateToCampus={() => setActiveTab('campus_overview')}
              />
            </div>
          )}

          {activeTab === 'cy3_layout' && (
            <div className="w-full h-full flex-1 min-h-0 flex flex-col overflow-hidden animate-fadeIn">
              <CY3TentRackMap
                items={displayedItems}
                logs={logs}
                searchQuery={globalSearchQuery}
                onUpdateSearchQuery={setGlobalSearchQuery}
                onOpenScanner={(z, b, l, m, loc, pos, item) => handleOpenScanner(z, b, l, m, loc, pos, item)}
                onOpenBatchScanner={handleOpenBatchScanner}
                onRelocateItem={(item) => {
                  handleOpenScanner(item.zone, item.bayNumber, item.level, 'TRANSFER', item.locatorCode, item.palletPosition, item);
                }}
                onEditItem={handleOpenEditItem}
                onNavigateToCampus={() => setActiveTab('campus_overview')}
              />
            </div>
          )}

          {activeTab === 'inventory' && (
            <div className="animate-fadeIn flex-1 flex flex-col min-h-0">
              <InventoryListPanel
                items={displayedItems}
                facilities={facilities}
                activeFacilityId={activeFacilityId}
                setActiveFacilityId={setActiveFacilityId}
                globalSearchQuery={globalSearchQuery}
                onUpdateSearchQuery={setGlobalSearchQuery}
                onOpen3DForLocator={(z, b) => handleOpen3DForBay(z, b)}
                onOpenScanForLevel={(z, b, l, m, loc, pos, item) => handleOpenScanner(z, b, l, m, loc, pos, item)}
                onOpenVinylAction={item => setActiveVinylItem(item)}
                onEditItem={handleOpenEditItem}
                agingConfig={agingConfig}
                onQuickPickItem={handleQuickPickAgingItem}
                onClearInventory={() => {
                  setItems([]);
                  setStats(prev => ({
                    ...prev,
                    totalBalanceUnits: 0,
                    occupiedRacksCount: 0,
                    agingAlertCount: 0,
                    rackBFOccupied: 0,
                    rackJGOccupied: 0,
                  }));
                  localStorage.setItem('lge_wms_items', JSON.stringify([]));
                }}
              />
            </div>
          )}

          {activeTab === 'rack3d' && (
            <div className="animate-fadeIn">
              <Rack3DViewer
                selectedZone={selected3DZone}
                selectedBayNumber={selected3DBay}
                items={displayedItems}
                zoneCapacities={zoneCapacities}
                onSelectBayAndZone={(z, b) => {
                  setSelected3DZone(z);
                  setSelected3DBay(b);
                }}
                onOpenScanForLevel={(z, b, l, m, loc, pos, item) => handleOpenScanner(z, b, l, m, loc, pos, item)}
                onBackToDashboard={() => setActiveTab('layout')}
              />
            </div>
          )}

          {activeTab === 'logs' && (
            <div className="animate-fadeIn flex-1 flex flex-col min-h-0 overflow-hidden">
              <MovementLogsTable
                logs={logs}
                auditLogs={auditLogs}
                onOpen3DForLocator={(z, b) => handleOpen3DForBay(z, b)}
                onClearLogs={() => {
                  setLogs([]);
                  localStorage.setItem('lge_wms_logs', JSON.stringify([]));
                }}
              />
            </div>
          )}

          {activeTab === 'master' && (
            <div className="animate-fadeIn flex-1 flex flex-col min-h-0">
              <MasterListPanel
                masterData={masterData}
                setMasterData={setMasterData}
                useLines={useLines}
                setUseLines={setUseLines}
                targetUseLines={targetUseLines}
                setTargetUseLines={setTargetUseLines}
                zoneCapacities={zoneCapacities}
                setZoneCapacities={setZoneCapacities}
                items={items}
                setItems={setItems}
                facilities={facilities}
                setFacilities={setFacilities}
                activeFacilityId={activeFacilityId}
                setActiveFacilityId={setActiveFacilityId}
                agingConfig={agingConfig}
                setAgingConfig={setAgingConfig}
                customSlots={customSlots}
                setCustomSlots={setCustomSlots}
                onClearAllData={handleClearAllData}
                onLoadSampleData={handleLoadSampleData}
              />
            </div>
          )}
        </main>
      </div>

      {/* Quick QR Scanner Modal */}
      <QuickScannerModal
        isOpen={isScannerOpen}
        onClose={() => {
          setIsScannerOpen(false);
          setIsScannerEditMode(false);
          setIsScannerBatchMode(false);
          setScannerBatchSlots([]);
        }}
        onSaveMovement={handleSaveMovement}
        onSaveBatchMovement={handleSaveBatchMovement}
        initialBatchSlots={scannerBatchSlots}
        initialBatchMode={isScannerBatchMode}
        onBatchSuccess={() => batchSuccessCallbackRef.current?.()}
        initialZone={scannerZone}
        initialBayNumber={scannerBay}
        initialLevel={scannerLevel}
        initialMode={scannerMode}
        initialLocatorCode={scannerLocatorCode}
        initialPalletPosition={scannerPalletPosition}
        initialItem={scannerTargetItem}
        isEditMode={isScannerEditMode}
        existingItems={items}
        useLines={useLines}
        targetUseLines={targetUseLines}
        masterData={masterData}
      />
      
      {/* Vinyl Action Modal */}
      <VinylWrappingActionModal
        isOpen={!!activeVinylItem}
        item={activeVinylItem}
        onClose={() => setActiveVinylItem(null)}
        onSave={handleVinylActionSave}
      />
    </div>
  );
}
