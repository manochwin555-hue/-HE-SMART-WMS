import React, { useState, useMemo } from 'react';
import { InventoryItem, MovementType, ShelfLevel, StorageZone, WarehouseFacility, AgingThresholdConfig } from '../types';
import { 
  Search, 
  ShieldAlert, 
  AlertTriangle, 
  CheckCircle2, 
  ArrowUpRight, 
  ArrowDownRight, 
  SlidersHorizontal,
  Package,
  X,
  Sparkles,
  Download,
  Building2,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  Clock,
  Flame,
  Filter,
  RefreshCw,
  Boxes,
  MapPin,
  ClockAlert,
  ShieldCheck,
  AlertOctagon,
  CalendarClock,
  Wrench,
  Check,
  AlertCircle,
  Loader2,
  Table2,
  Pencil,
  Trash2
} from 'lucide-react';
import { HighlightText } from './GlobalSearchZoneLookup';
import { useTranslation } from '../i18n/i18nContext';
import { detectSlotConflicts } from '../utils/inventoryConsistency';
import {
  buildPartZoneMatrix,
  getWarehouseZoneDisplayLabel,
  matchesInventorySearch,
  MATRIX_ZONE_COLUMNS,
  resolveWarehouseZoneKey,
  WarehouseZoneColumnKey,
} from '../utils/searchHighlight';
import { downloadGroupedInventoryExcel } from '../utils/excelExport';

interface InventoryListPanelProps {
  items: InventoryItem[];
  facilities?: WarehouseFacility[];
  activeFacilityId?: string;
  setActiveFacilityId?: (id: string) => void;
  globalSearchQuery?: string;
  onUpdateSearchQuery?: (q: string) => void;
  onOpen3DForLocator?: (zone: StorageZone, bayNumber: number) => void;
  onOpenScanForLevel: (
    zone: StorageZone,
    bayNumber: number,
    level: ShelfLevel,
    mode: MovementType,
    locatorCode?: string,
    palletPosition?: string,
    item?: InventoryItem
  ) => void;
  onOpenVinylAction?: (item: InventoryItem) => void;
  onEditItem?: (item: InventoryItem) => void;
  agingConfig?: AgingThresholdConfig;
  onQuickPickItem?: (item: InventoryItem) => void;
  onClearInventory?: () => void;
}

export type SortField = 
  | 'STATUS' 
  | 'MODEL' 
  | 'PART_NAME' 
  | 'LOCATOR' 
  | 'QTY' 
  | 'PALLETS' 
  | 'SAFETY_STOCK' 
  | 'DEFICIT' 
  | 'AGING_DAYS' 
  | 'LINE';

export type SortDirection = 'ASC' | 'DESC';

export const InventoryListPanel: React.FC<InventoryListPanelProps> = ({
  items,
  facilities = [],
  activeFacilityId = 'ALL',
  setActiveFacilityId,
  globalSearchQuery = '',
  onUpdateSearchQuery,
  onOpenScanForLevel,
  onOpenVinylAction,
  onEditItem,
  agingConfig,
  onQuickPickItem,
  onClearInventory,
}) => {
  const { language } = useTranslation();
  const isEn = language === 'en';
  const [searchTerm, setSearchTerm] = useState<string>(globalSearchQuery);
  const [filterMode, setFilterMode] = useState<'ALL' | 'LOW_STOCK' | 'SAFE_STOCK'>('ALL');
  const [globalSafetyThreshold, setGlobalSafetyThreshold] = useState<number>(300);
  const [zoneFilter, setZoneFilter] = useState<string>('ALL');
  const [lineFilter, setLineFilter] = useState<string>('ALL');
  const [levelFilter, setLevelFilter] = useState<string>('ALL');
  const [agingFilter, setAgingFilter] = useState<string>('ALL');
  const [facilityFilter, setFacilityFilter] = useState<string>(activeFacilityId);
  const [selectedMatrixModel, setSelectedMatrixModel] = useState<string | null>(null);
  const [isExporting, setIsExporting] = useState<boolean>(false);
  const [confirmClearInventory, setConfirmClearInventory] = useState<boolean>(false);
  
  // Dynamic Sorting States
  const [sortField, setSortField] = useState<SortField>('STATUS');
  const [sortDirection, setSortDirection] = useState<SortDirection>('ASC');

  // Keep local search term synchronized if global search query changes from parent
  React.useEffect(() => {
    if (globalSearchQuery !== undefined) {
      setSearchTerm(globalSearchQuery);
      setSelectedMatrixModel(null);
    }
  }, [globalSearchQuery]);

  // Keep facility filter synchronized
  React.useEffect(() => {
    if (activeFacilityId !== undefined) {
      setFacilityFilter(activeFacilityId);
    }
  }, [activeFacilityId]);

  const handleSearchChange = (val: string) => {
    setSearchTerm(val);
    setSelectedMatrixModel(null);
    if (onUpdateSearchQuery) {
      onUpdateSearchQuery(val);
    }
  };

  // Helper to get effective safety stock
  const getSafetyStock = (item: InventoryItem) => {
    return item.safetyStock ?? globalSafetyThreshold;
  };

  // Helper to get deficit gap (positive means low stock / shortage)
  const getDeficit = (item: InventoryItem) => {
    const safety = getSafetyStock(item);
    return Math.max(0, safety - item.quantity);
  };

  // Calculate low stock items count
  const lowStockItems = useMemo(() => {
    return items.filter((item) => item.quantity <= getSafetyStock(item));
  }, [items, globalSafetyThreshold]);

  // Helper function to resolve aging 5-level classification & presentation
  const getAgingInfo = (days: number = 0, status?: string) => {
    const safeMax = agingConfig?.safeDaysMax ?? 21;
    const warnMin = agingConfig?.warningDaysMin ?? 22;
    const warnMax = agingConfig?.warningDaysMax ?? 24;
    const urgMin = agingConfig?.urgentDaysMin ?? 25;
    const urgMax = agingConfig?.urgentDaysMax ?? 27;
    const dueD = agingConfig?.dueDay ?? 28;
    const critD = agingConfig?.criticalDays ?? 28;

    if (days > critD || status === 'EXPIRED' || status === 'OVERDUE' || status === 'CONDITION_NG') {
      return {
        level: 'EXPIRED' as const,
        label: 'EXPIRED',
        thaiLabel: isEn ? `Critical (>${critD}d)` : `เกินเกณฑ์วิกฤต (>${critD} วัน)`,
        daysText: isEn ? `${days}d (Overdue)` : `${days} วัน (เกินเกณฑ์)`,
        badgeBg: 'bg-rose-100 text-rose-800 border-rose-300',
        badgePill: 'bg-rose-600 text-white',
        borderCard: 'border-rose-400 bg-rose-50/50',
        activeRing: 'ring-2 ring-rose-500 bg-rose-100/70 border-rose-500',
        dotColor: 'bg-rose-500',
        actionNeeded: isEn ? 'Re-wrap / Inspect' : 'Re-wrap / ตรวจสภาพด่วน',
        icon: Flame
      };
    }
    if (days === dueD || status === 'DUE_TODAY') {
      return {
        level: 'DUE_TODAY' as const,
        label: 'DUE TODAY',
        thaiLabel: isEn ? `Due Today (${dueD}d)` : `ครบกำหนดวันนี้ (${dueD} วัน)`,
        daysText: isEn ? `${dueD}d (Final Day)` : `${dueD} วัน (วันสุดท้าย)`,
        badgeBg: 'bg-red-50 text-red-700 border-red-300 font-bold',
        badgePill: 'bg-red-600 text-white',
        borderCard: 'border-red-400 bg-red-50/50',
        activeRing: 'ring-2 ring-red-500 bg-red-100/70 border-red-500',
        dotColor: 'bg-red-500',
        actionNeeded: isEn ? 'Dispatch to line today' : 'เบิกจ่ายเข้าไลน์วันนี้',
        icon: CalendarClock
      };
    }
    if ((days >= urgMin && days <= urgMax) || status === 'URGENT') {
      return {
        level: 'URGENT' as const,
        label: 'URGENT',
        thaiLabel: isEn ? `Urgent (${urgMin}-${urgMax}d)` : `เร่งด่วน (${urgMin}-${urgMax} วัน)`,
        daysText: isEn ? `${days}d (Urgent)` : `${days} วัน (เร่งด่วน)`,
        badgeBg: 'bg-amber-100 text-amber-900 border-amber-300',
        badgePill: 'bg-amber-600 text-white',
        borderCard: 'border-amber-400 bg-amber-50/40',
        activeRing: 'ring-2 ring-amber-500 bg-amber-100/70 border-amber-500',
        dotColor: 'bg-amber-500',
        actionNeeded: isEn ? 'Expedite dispatch' : 'เร่งระบายสินค้าเข้าไลน์',
        icon: AlertTriangle
      };
    }
    if ((days >= warnMin && days <= warnMax) || status === 'WARNING') {
      return {
        level: 'WARNING' as const,
        label: isEn ? 'AGING' : 'เฝ้าระวัง',
        thaiLabel: isEn ? `Aging (${warnMin}-${warnMax}d)` : `เฝ้าระวัง (${warnMin}-${warnMax} วัน)`,
        daysText: isEn ? `${days}d (Aging)` : `${days} วัน (เฝ้าระวัง)`,
        badgeBg: 'bg-yellow-100 text-yellow-900 border-yellow-300',
        badgePill: 'bg-yellow-600 text-white',
        borderCard: 'border-yellow-400 bg-yellow-50/30',
        activeRing: 'ring-2 ring-yellow-500 bg-yellow-100/70 border-yellow-500',
        dotColor: 'bg-yellow-500',
        actionNeeded: isEn ? 'Plan FIFO dispatch' : 'จัดเตรียมแผนเบิกจ่าย',
        icon: Clock
      };
    }
    return {
      level: 'NORMAL' as const,
      label: 'NORMAL',
      thaiLabel: isEn ? `Normal (0-${safeMax}d)` : `ปกติ (0-${safeMax} วัน)`,
      daysText: isEn ? `${days}d` : `${days} วัน`,
      badgeBg: 'bg-emerald-50 text-emerald-700 border-emerald-300',
      badgePill: 'bg-emerald-600 text-white',
      borderCard: 'border-emerald-300 bg-emerald-50/20',
      activeRing: 'ring-2 ring-emerald-500 bg-emerald-100/70 border-emerald-500',
      dotColor: 'bg-emerald-500',
      actionNeeded: isEn ? 'Normal FIFO flow' : 'หมุนเวียนสต็อกปกติ',
      icon: CheckCircle2
    };
  };

  // Helper check if rubber cap is required
  const checkRubberCap = (item: InventoryItem) => {
    const loc = `${item.facilityId || ''} ${item.zone} ${item.locatorCode}`.toUpperCase();
    const isOutdoor = loc.includes('CY3') || loc.includes('A5') || loc.includes('OUTDOOR') || loc.includes('CANOPY');
    const days = item.agingDays || 0;
    const indoorThreshold = agingConfig?.indoorRubberCapDays ?? 28;

    if (isOutdoor) {
      return {
        required: true,
        reason: isEn ? 'Outdoor (CY3/A5 Day 0+ mandatory)' : 'Outdoor (CY3/A5 บังคับใส่วันแรก Day 0+)',
        label: 'Outdoor Cap'
      };
    }
    if (days > indoorThreshold) {
      return {
        required: true,
        reason: isEn ? `Indoor > ${indoorThreshold}d (Rubber Cap / Re-wrap required)` : `Indoor > ${indoorThreshold} วัน (บังคับใส่จุกยาง/Re-wrapping)`,
        label: 'Overdue Cap'
      };
    }
    return {
      required: false,
      reason: isEn ? `Indoor ≤ ${indoorThreshold}d (Exempt)` : `Indoor ≤ ${indoorThreshold} วัน (อนุโลม)`,
      label: 'Cap OK'
    };
  };

  // Dynamic Aging 5-Level Summary Statistics
  const agingSummaryStats = useMemo(() => {
    let normal = 0;
    let warning = 0;
    let urgent = 0;
    let dueToday = 0;
    let expired = 0;
    let rubberCapCount = 0;

    const safeMax = agingConfig?.safeDaysMax ?? 21;
    const warnMin = agingConfig?.warningDaysMin ?? 22;
    const warnMax = agingConfig?.warningDaysMax ?? 24;
    const urgMin = agingConfig?.urgentDaysMin ?? 25;
    const urgMax = agingConfig?.urgentDaysMax ?? 27;
    const dueD = agingConfig?.dueDay ?? 28;
    const critD = agingConfig?.criticalDays ?? 28;

    items.forEach((it) => {
      const days = it.agingDays || 0;
      const status = it.agingStatus;

      if (days > critD || status === 'EXPIRED' || status === 'OVERDUE' || status === 'CONDITION_NG') {
        expired++;
      } else if (days === dueD || status === 'DUE_TODAY') {
        dueToday++;
      } else if ((days >= urgMin && days <= urgMax) || status === 'URGENT') {
        urgent++;
      } else if ((days >= warnMin && days <= warnMax) || status === 'WARNING') {
        warning++;
      } else {
        normal++;
      }

      if (checkRubberCap(it).required) {
        rubberCapCount++;
      }
    });

    const total = items.length || 1;
    return {
      normal,
      normalPct: Math.round((normal / total) * 100),
      warning,
      warningPct: Math.round((warning / total) * 100),
      urgent,
      urgentPct: Math.round((urgent / total) * 100),
      dueToday,
      dueTodayPct: Math.round((dueToday / total) * 100),
      expired,
      expiredPct: Math.round((expired / total) * 100),
      rubberCapCount,
      rubberCapPct: Math.round((rubberCapCount / total) * 100),
      overdueGroup: warning + urgent + dueToday + expired,
      totalItems: items.length
    };
  }, [items, agingConfig]);

  // Handle header click to toggle sort or switch direction
  const handleSortClick = (field: SortField) => {
    if (sortField === field) {
      // Toggle direction
      setSortDirection(prev => (prev === 'ASC' ? 'DESC' : 'ASC'));
    } else {
      setSortField(field);
      // Default to ascending for text/names/locators, descending for aging/deficit/qty priorities
      if (field === 'AGING_DAYS' || field === 'DEFICIT') {
        setSortDirection('DESC');
      } else if (field === 'QTY') {
        setSortDirection('ASC'); // Default show lowest first to spot stockouts
      } else {
        setSortDirection('ASC');
      }
    }
  };

  // Preset Sort Handlers for Rapid Action Toolbar
  const applyPresetSort = (field: SortField, direction: SortDirection) => {
    setSortField(field);
    setSortDirection(direction);
  };

  // Shared base filter predicate (applies search, safety mode, line, level, aging, and facility — BEFORE matrix zone/model cross-filter)
  const matchesBaseFilters = React.useCallback(
    (item: InventoryItem) => {
      const query = searchTerm.toLowerCase().trim();
      const matchSearch =
        !query ||
        matchesInventorySearch(item, searchTerm) ||
        `ชั้น${item.level}`.toLowerCase().includes(query) ||
        `l${item.level}`.toLowerCase().includes(query);

      const isLowStock = item.quantity <= getSafetyStock(item);
      const matchFilterMode =
        filterMode === 'ALL' ||
        (filterMode === 'LOW_STOCK' && isLowStock) ||
        (filterMode === 'SAFE_STOCK' && !isLowStock);

      const matchLine = lineFilter === 'ALL' || item.useLine === lineFilter;
      const matchLevel = levelFilter === 'ALL' || String(item.level) === levelFilter;

      // Comprehensive 5-level Aging & Rubber Cap Filter
      const days = item.agingDays || 0;
      const status = item.agingStatus;
      const safeMax = agingConfig?.safeDaysMax ?? 21;
      const warnMin = agingConfig?.warningDaysMin ?? 22;
      const warnMax = agingConfig?.warningDaysMax ?? 24;
      const urgMin = agingConfig?.urgentDaysMin ?? 25;
      const urgMax = agingConfig?.urgentDaysMax ?? 27;
      const dueD = agingConfig?.dueDay ?? 28;
      const critD = agingConfig?.criticalDays ?? 28;

      let matchAging = true;
      if (agingFilter === 'NORMAL') {
        matchAging = (days <= safeMax && status !== 'EXPIRED' && status !== 'DUE_TODAY' && status !== 'URGENT' && status !== 'WARNING') || status === 'NORMAL' || status === 'SAFE';
      } else if (agingFilter === 'WARNING') {
        matchAging = status === 'WARNING' || (days >= warnMin && days <= warnMax);
      } else if (agingFilter === 'URGENT') {
        matchAging = status === 'URGENT' || (days >= urgMin && days <= urgMax);
      } else if (agingFilter === 'DUE_TODAY') {
        matchAging = status === 'DUE_TODAY' || days === dueD;
      } else if (agingFilter === 'EXPIRED') {
        matchAging = status === 'EXPIRED' || status === 'OVERDUE' || status === 'CONDITION_NG' || days > critD;
      } else if (agingFilter === 'OVERDUE_GROUP') {
        matchAging = days >= warnMin || ['WARNING', 'URGENT', 'DUE_TODAY', 'EXPIRED', 'OVERDUE', 'CONDITION_NG'].includes(status || '');
      } else if (agingFilter === 'RUBBER_CAP') {
        matchAging = checkRubberCap(item).required;
      }

      const matchFacility = facilityFilter === 'ALL' || item.facilityId === facilityFilter || (!item.facilityId && facilityFilter === 'FAC-A4');

      return matchSearch && matchFilterMode && matchLine && matchLevel && matchAging && matchFacility;
    },
    [searchTerm, filterMode, lineFilter, levelFilter, agingFilter, facilityFilter, globalSafetyThreshold, agingConfig]
  );

  // Items matching search + non-matrix filters (used to keep the Matrix visible when clicking cells)
  const matrixBaseItems = useMemo(() => {
    return items.filter(matchesBaseFilters);
  }, [items, matchesBaseFilters]);

  // Filter and sort items according to criteria (including Zone filter & Matrix Part selection)
  const filteredAndSortedItems = useMemo(() => {
    const list = matrixBaseItems.filter((item) => {
      let matchZone = true;
      if (zoneFilter !== 'ALL') {
        if (['A2', 'A4_FLOOR', 'A4_RACK', 'A5', 'CY3'].includes(zoneFilter)) {
          matchZone = resolveWarehouseZoneKey(item) === zoneFilter;
        } else {
          const loc = (item.locatorCode || '').toUpperCase();
          matchZone = item.zone === zoneFilter || loc.includes(`-${zoneFilter}`);
        }
      }

      const matchMatrixModel =
        !selectedMatrixModel || (item.modelHE || '').trim().toUpperCase() === selectedMatrixModel;

      return matchZone && matchMatrixModel;
    });

    // Dynamic Multi-field Sorting
    return [...list].sort((a, b) => {
      let comparison = 0;

      switch (sortField) {
        case 'STATUS': {
          const aLow = a.quantity <= getSafetyStock(a);
          const bLow = b.quantity <= getSafetyStock(b);
          if (aLow && !bLow) comparison = -1;
          else if (!aLow && bLow) comparison = 1;
          else comparison = getDeficit(b) - getDeficit(a); // Higher deficit first within low
          break;
        }
        case 'MODEL':
          comparison = a.modelHE.localeCompare(b.modelHE);
          break;
        case 'PART_NAME':
          comparison = a.partName.localeCompare(b.partName);
          break;
        case 'LOCATOR':
          comparison = a.locatorCode.localeCompare(b.locatorCode);
          break;
        case 'QTY':
          comparison = a.quantity - b.quantity;
          break;
        case 'PALLETS': {
          const stdA = a.stdQtyPerPallet || 80;
          const palletsA = a.fullPallets ?? (a.quantity / stdA);
          const stdB = b.stdQtyPerPallet || 80;
          const palletsB = b.fullPallets ?? (b.quantity / stdB);
          comparison = palletsA - palletsB;
          break;
        }
        case 'SAFETY_STOCK':
          comparison = getSafetyStock(a) - getSafetyStock(b);
          break;
        case 'DEFICIT':
          comparison = getDeficit(a) - getDeficit(b);
          break;
        case 'AGING_DAYS':
          comparison = (a.agingDays || 0) - (b.agingDays || 0);
          if (comparison === 0 && a.storageInDate && b.storageInDate) {
            comparison = a.storageInDate.localeCompare(b.storageInDate);
          }
          break;
        case 'LINE':
          comparison = a.useLine.localeCompare(b.useLine);
          break;
        default:
          comparison = 0;
      }

      return sortDirection === 'ASC' ? comparison : -comparison;
    });
  }, [
    matrixBaseItems,
    zoneFilter,
    selectedMatrixModel,
    sortField,
    sortDirection,
    globalSafetyThreshold,
  ]);

  // Real-time Part No. × Zone Matrix summary when searching
  const partZoneMatrix = useMemo(() => {
    if (!searchTerm.trim()) return null;
    return buildPartZoneMatrix(matrixBaseItems);
  }, [matrixBaseItems, searchTerm]);

  // Export filtered inventory list as a single-sheet grouped .xlsx Excel file
  const handleExportExcel = async () => {
    if (isExporting || filteredAndSortedItems.length === 0) return;
    setIsExporting(true);
    try {
      await downloadGroupedInventoryExcel({
        items: filteredAndSortedItems,
        searchQuery: searchTerm,
        zoneFilter,
        isEn,
        globalSafetyThreshold,
        agingConfig,
      });
    } finally {
      setIsExporting(false);
    }
  };

  // Helper render sort header icon
  const renderSortIndicator = (field: SortField) => {
    if (sortField !== field) {
      return <ArrowUpDown className="w-3 h-3 text-slate-300 opacity-0 group-hover:opacity-100 transition-opacity ml-1 inline-block" />;
    }
    return sortDirection === 'ASC' ? (
      <ArrowUp className="w-3.5 h-3.5 text-blue-600 ml-1 inline-block font-bold" />
    ) : (
      <ArrowDown className="w-3.5 h-3.5 text-blue-600 ml-1 inline-block font-bold" />
    );
  };

  return (
    <div className="bg-white border border-slate-200 rounded-xl p-2.5 sm:p-4 shadow-sm text-slate-900 space-y-2.5 sm:space-y-3 w-full min-w-0 max-w-full flex-1 flex flex-col h-full min-h-0 overflow-y-auto xl:overflow-hidden">
      {/* Header & Title */}
      <div className="flex flex-col md:flex-row md:items-center justify-between pb-2.5 sm:pb-3 border-b border-slate-200 gap-2.5 sm:gap-4 shrink-0">
        <div>
          <div className="flex items-center space-x-2">
            <Package className="w-5 h-5 text-blue-600" />
            <h2 className="text-lg font-bold text-slate-800">
              {isEn ? 'Inventory & Safety Stock Control (Master List)' : 'รายการสต็อก & ควบคุม Safety Stock (Inventory Master List)'}
            </h2>
          </div>
        </div>

        {/* Clear Inventory & Export */}
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {onClearInventory && items.length > 0 && (
            confirmClearInventory ? (
              <div className="flex items-center gap-1.5 bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-500/40 rounded-lg px-2 py-1">
                <span className="text-[11px] font-bold text-rose-700 dark:text-rose-200 whitespace-nowrap">
                  {isEn ? 'Delete all stock?' : 'ยืนยันลบสต็อกทั้งหมด?'}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    onClearInventory();
                    setSelectedMatrixModel(null);
                    setConfirmClearInventory(false);
                  }}
                  className="px-2 py-1 bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-bold rounded whitespace-nowrap shrink-0 transition-colors"
                >
                  {isEn ? 'Confirm' : 'ยืนยันลบ'}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClearInventory(false)}
                  className="px-2 py-1 bg-slate-200 hover:bg-slate-300 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-[11px] font-bold rounded whitespace-nowrap shrink-0 transition-colors"
                >
                  {isEn ? 'Cancel' : 'ยกเลิก'}
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmClearInventory(true)}
                className="px-3 py-2 bg-slate-100 hover:bg-rose-50 dark:bg-slate-800 dark:hover:bg-rose-950/50 text-slate-700 hover:text-rose-700 dark:text-slate-200 dark:hover:text-rose-300 border border-slate-200 hover:border-rose-200 dark:border-slate-700 dark:hover:border-rose-500/40 text-xs font-bold rounded-lg flex items-center space-x-1.5 transition-all whitespace-nowrap shrink-0"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>{isEn ? 'Clear Stock' : 'ล้างข้อมูล'}</span>
              </button>
            )
          )}

          <button
            type="button"
            onClick={handleExportExcel}
            disabled={isExporting || filteredAndSortedItems.length === 0}
            className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-400 disabled:cursor-not-allowed text-white text-xs font-bold rounded-lg shadow-sm flex items-center space-x-1.5 transition-all whitespace-nowrap shrink-0"
            title={
              isEn
                ? 'Export filtered stock as a single-sheet Excel (.xlsx) grouped by Part No. and Locator'
                : 'ส่งออกไฟล์ Excel (.xlsx) ชีตเดียว จัดกลุ่มเรียงตาม Part No. และ Locator'
            }
          >
            {isExporting ? (
              <Loader2 className="w-4 h-4 text-white animate-spin" />
            ) : (
              <Download className="w-4 h-4 text-white" />
            )}
            <span>
              {isExporting
                ? isEn
                  ? 'Exporting...'
                  : 'กำลังสร้าง Excel...'
                : isEn
                ? 'Export Excel (.xlsx)'
                : 'ส่งออก Excel (.xlsx)'}
            </span>
          </button>
        </div>
      </div>

      {/* AUD-05: Locator Conflict Banner (Read-only detection, preserves all colliding records & HOLD statuses) */}
      {(() => {
        const slotConflicts = detectSlotConflicts(items);
        if (slotConflicts.length === 0) return null;
        return (
          <div
            data-testid="slot-conflict-banner"
            className="bg-rose-50 dark:bg-rose-950 border-2 border-rose-300 dark:border-rose-500 rounded-xl p-3 text-rose-900 dark:text-rose-100 shadow-md space-y-1.5"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs sm:text-sm font-black text-rose-800 dark:text-rose-200">
                <AlertOctagon className="w-4 h-4 text-rose-600 dark:text-rose-400 shrink-0" />
                <span>
                  {isEn
                    ? `Locator Conflict Detected (${slotConflicts.length} slot${slotConflicts.length > 1 ? 's' : ''}) — Original records & HOLD statuses preserved`
                    : `ตรวจพบพิกัดจัดเก็บซ้ำซ้อน (Conflict ${slotConflicts.length} ช่อง) — ระบบเก็บยอดและสถานะ HOLD เดิมไว้ครบทุกก้อน`}
                </span>
              </div>
              <span className="text-[10px] font-mono bg-rose-100 dark:bg-rose-900/90 border border-rose-300 dark:border-rose-400/50 px-2 py-0.5 rounded font-bold text-rose-700 dark:text-rose-200 shrink-0">
                AUD-05 CONFLICT
              </span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-1.5 text-[11px]">
              {slotConflicts.map((c) => (
                <div
                  key={c.locatorKey}
                  className="bg-white dark:bg-slate-950/70 border border-rose-200 dark:border-rose-500/40 rounded-lg px-2.5 py-1.5 flex flex-wrap items-center justify-between gap-1.5"
                >
                  <div>
                    <span className="font-mono font-black text-amber-700 dark:text-amber-300">{c.locatorKey}</span>
                    <span className="text-rose-700 dark:text-rose-200 ml-1.5">
                      ({c.items.length} {isEn ? 'records' : 'รายการ'} · {c.models.join(' / ')})
                    </span>
                  </div>
                  <div className="font-mono font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                    <span>{c.totalQty.toLocaleString()} {isEn ? 'pcs' : 'ชิ้น'}</span>
                    {c.hasHoldItem && (
                      <span className="px-1.5 py-0.2 rounded bg-rose-600 text-white text-[9.5px] font-black">HOLD</span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        );
      })()}

      {/* 📊 UNIFIED COMPACT STATUS TABS BAR (Stock & Aging Status Tabs) */}
      <div className="shrink-0 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-2 sm:p-2.5 shadow-sm space-y-2">
        <div className="flex items-center justify-between px-1">
          <div className="flex items-center space-x-2 text-xs font-bold text-slate-700 dark:text-slate-300">
            <ClockAlert className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
            <span>{isEn ? 'Stock Status & Storage Age (5-Level Aging + Safety Stock)' : 'สถานะสต็อก & อายุจัดเก็บ (เฝ้าระวัง 5 ระดับ + Safety Stock)'}</span>
            <span className="text-[10px] text-slate-500 dark:text-slate-400 hidden sm:inline">{isEn ? '(Click tab to filter)' : '(คลิกแท็บเพื่อกรองทันที)'}</span>
          </div>
          {(agingFilter !== 'ALL' || filterMode !== 'ALL') && (
            <button
              onClick={() => {
                setAgingFilter('ALL');
                setFilterMode('ALL');
              }}
              className="text-[11px] font-bold text-blue-600 dark:text-blue-400 hover:text-blue-700 dark:hover:text-blue-300 inline-flex items-center space-x-1"
            >
              <span>{isEn ? 'Reset Status Filter' : 'รีเซ็ตตัวกรองสถานะ'}</span>
              <X className="w-3 h-3 ml-0.5" />
            </button>
          )}
        </div>

        {/* Compact Horizontal Status Pill Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-1.5">
          {/* 1. All Items */}
          <button
            type="button"
            onClick={() => {
              setFilterMode('ALL');
              setAgingFilter('ALL');
            }}
            className={`p-1.5 sm:p-2 rounded-lg border text-left transition-all relative overflow-hidden flex flex-col justify-between ${
              filterMode === 'ALL' && agingFilter === 'ALL'
                ? 'bg-blue-50 dark:bg-blue-600/20 border-blue-500 text-blue-900 dark:text-white ring-1 ring-blue-500'
                : 'bg-slate-50 dark:bg-slate-800/80 border-slate-200 dark:border-slate-700/80 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 hover:border-slate-300 dark:hover:border-slate-600'
            }`}
          >
            <div className="flex items-center justify-between text-[10px] font-bold text-slate-500 dark:text-slate-400">
              <span className="truncate">{isEn ? 'ALL' : 'ทั้งหมด (ALL)'}</span>
              <Boxes className="w-3 h-3 text-slate-500 dark:text-slate-400" />
            </div>
            <div className="mt-1 flex items-baseline justify-between">
              <span className="text-base sm:text-lg font-black font-mono text-slate-900 dark:text-white leading-none">
                {items.length}
              </span>
              <span className="text-[10px] text-slate-500 dark:text-slate-400 font-mono">100%</span>
            </div>
          </button>

          {/* 2. Normal (0-21 Days) */}
          <button
            type="button"
            onClick={() => {
              setFilterMode('ALL');
              setAgingFilter(prev => prev === 'NORMAL' ? 'ALL' : 'NORMAL');
            }}
            className={`p-1.5 sm:p-2 rounded-lg border text-left transition-all relative overflow-hidden flex flex-col justify-between ${
              agingFilter === 'NORMAL'
                ? 'bg-emerald-50 dark:bg-emerald-500/20 border-emerald-500 text-emerald-800 dark:text-emerald-300 ring-1 ring-emerald-500'
                : 'bg-slate-50 dark:bg-slate-800/80 border-slate-200 dark:border-slate-700/80 text-slate-700 dark:text-slate-300 hover:bg-emerald-50/70 dark:hover:bg-emerald-950/30 hover:border-emerald-300 dark:hover:border-emerald-700/60'
            }`}
          >
            <div className="flex items-center justify-between text-[10px] font-bold">
              <span className="flex items-center gap-1 text-emerald-700 dark:text-emerald-400 truncate">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 dark:bg-emerald-400 shrink-0"></span>
                1. NORMAL
              </span>
              <span className="text-[9px] text-slate-500 dark:text-slate-400 font-mono">0-{agingConfig?.safeDaysMax ?? 21}d</span>
            </div>
            <div className="mt-1 flex items-baseline justify-between">
              <span className="text-base sm:text-lg font-black font-mono text-emerald-700 dark:text-emerald-400 leading-none">
                {agingSummaryStats.normal}
              </span>
              <span className="text-[10px] text-emerald-600 dark:text-emerald-400/80 font-mono">{agingSummaryStats.normalPct}%</span>
            </div>
          </button>

          {/* 3. Warning (22-24 Days) */}
          <button
            type="button"
            onClick={() => {
              setFilterMode('ALL');
              setAgingFilter(prev => prev === 'WARNING' ? 'ALL' : 'WARNING');
            }}
            className={`p-1.5 sm:p-2 rounded-lg border text-left transition-all relative overflow-hidden flex flex-col justify-between ${
              agingFilter === 'WARNING'
                ? 'bg-yellow-50 dark:bg-yellow-500/20 border-yellow-500 text-yellow-800 dark:text-yellow-300 ring-1 ring-yellow-500'
                : 'bg-slate-50 dark:bg-slate-800/80 border-slate-200 dark:border-slate-700/80 text-slate-700 dark:text-slate-300 hover:bg-yellow-50/70 dark:hover:bg-yellow-950/30 hover:border-yellow-300 dark:hover:border-yellow-700/60'
            }`}
          >
            <div className="flex items-center justify-between text-[10px] font-bold">
              <span className="flex items-center gap-1 text-yellow-700 dark:text-yellow-400 truncate">
                <span className="w-1.5 h-1.5 rounded-full bg-yellow-500 dark:bg-yellow-400 shrink-0"></span>
                {isEn ? '2. AGING' : '2. เฝ้าระวัง'}
              </span>
              <span className="text-[9px] text-slate-500 dark:text-slate-400 font-mono">{agingConfig?.warningDaysMin ?? 22}-{agingConfig?.warningDaysMax ?? 24}d</span>
            </div>
            <div className="mt-1 flex items-baseline justify-between">
              <span className="text-base sm:text-lg font-black font-mono text-yellow-700 dark:text-yellow-400 leading-none">
                {agingSummaryStats.warning}
              </span>
              <span className="text-[10px] text-yellow-700/80 dark:text-yellow-400/80 font-mono">{agingSummaryStats.warningPct}%</span>
            </div>
          </button>

          {/* 4. Urgent (25-27 Days) */}
          <button
            type="button"
            onClick={() => {
              setFilterMode('ALL');
              setAgingFilter(prev => prev === 'URGENT' ? 'ALL' : 'URGENT');
            }}
            className={`p-1.5 sm:p-2 rounded-lg border text-left transition-all relative overflow-hidden flex flex-col justify-between ${
              agingFilter === 'URGENT'
                ? 'bg-amber-50 dark:bg-amber-500/20 border-amber-500 text-amber-800 dark:text-amber-300 ring-1 ring-amber-500'
                : 'bg-slate-50 dark:bg-slate-800/80 border-slate-200 dark:border-slate-700/80 text-slate-700 dark:text-slate-300 hover:bg-amber-50/70 dark:hover:bg-amber-950/30 hover:border-amber-300 dark:hover:border-amber-700/60'
            }`}
          >
            <div className="flex items-center justify-between text-[10px] font-bold">
              <span className="flex items-center gap-1 text-amber-700 dark:text-amber-400 truncate">
                <span className="w-1.5 h-1.5 rounded-full bg-amber-500 dark:bg-amber-400 shrink-0"></span>
                3. URGENT
              </span>
              <span className="text-[9px] text-slate-500 dark:text-slate-400 font-mono">{agingConfig?.urgentDaysMin ?? 25}-{agingConfig?.urgentDaysMax ?? 27}d</span>
            </div>
            <div className="mt-1 flex items-baseline justify-between">
              <span className="text-base sm:text-lg font-black font-mono text-amber-700 dark:text-amber-400 leading-none">
                {agingSummaryStats.urgent}
              </span>
              <span className="text-[10px] text-amber-600 dark:text-amber-400/80 font-mono">{agingSummaryStats.urgentPct}%</span>
            </div>
          </button>

          {/* 5. Due Today (28 Days) */}
          <button
            type="button"
            onClick={() => {
              setFilterMode('ALL');
              setAgingFilter(prev => prev === 'DUE_TODAY' ? 'ALL' : 'DUE_TODAY');
            }}
            className={`p-1.5 sm:p-2 rounded-lg border text-left transition-all relative overflow-hidden flex flex-col justify-between ${
              agingFilter === 'DUE_TODAY'
                ? 'bg-red-50 dark:bg-red-500/20 border-red-500 text-red-800 dark:text-red-300 ring-1 ring-red-500'
                : 'bg-slate-50 dark:bg-slate-800/80 border-slate-200 dark:border-slate-700/80 text-slate-700 dark:text-slate-300 hover:bg-red-50/70 dark:hover:bg-red-950/30 hover:border-red-300 dark:hover:border-red-700/60'
            }`}
          >
            <div className="flex items-center justify-between text-[10px] font-bold">
              <span className="flex items-center gap-1 text-red-600 dark:text-red-400 truncate">
                <span className="w-1.5 h-1.5 rounded-full bg-red-500 dark:bg-red-400 shrink-0"></span>
                4. DUE TODAY
              </span>
              <span className="text-[9px] text-slate-500 dark:text-slate-400 font-mono">{agingConfig?.dueDay ?? 28}d</span>
            </div>
            <div className="mt-1 flex items-baseline justify-between">
              <span className="text-base sm:text-lg font-black font-mono text-red-600 dark:text-red-400 leading-none">
                {agingSummaryStats.dueToday}
              </span>
              <span className="text-[10px] text-red-600/80 dark:text-red-400/80 font-mono">{agingSummaryStats.dueTodayPct}%</span>
            </div>
          </button>

          {/* 6. Expired (>28 Days) */}
          <button
            type="button"
            onClick={() => {
              setFilterMode('ALL');
              setAgingFilter(prev => prev === 'EXPIRED' ? 'ALL' : 'EXPIRED');
            }}
            className={`p-1.5 sm:p-2 rounded-lg border text-left transition-all relative overflow-hidden flex flex-col justify-between ${
              agingFilter === 'EXPIRED'
                ? 'bg-rose-50 dark:bg-rose-500/20 border-rose-500 text-rose-800 dark:text-rose-300 ring-1 ring-rose-500'
                : 'bg-slate-50 dark:bg-slate-800/80 border-slate-200 dark:border-slate-700/80 text-slate-700 dark:text-slate-300 hover:bg-rose-50/70 dark:hover:bg-rose-950/30 hover:border-rose-300 dark:hover:border-rose-700/60'
            }`}
          >
            <div className="flex items-center justify-between text-[10px] font-bold">
              <span className="flex items-center gap-1 text-rose-600 dark:text-rose-400 truncate">
                <span className="w-1.5 h-1.5 rounded-full bg-rose-500 dark:bg-rose-400 shrink-0 animate-pulse"></span>
                5. EXPIRED
              </span>
              <span className="text-[9px] text-slate-500 dark:text-slate-400 font-mono">&gt;{agingConfig?.criticalDays ?? 28}d</span>
            </div>
            <div className="mt-1 flex items-baseline justify-between">
              <span className="text-base sm:text-lg font-black font-mono text-rose-600 dark:text-rose-400 leading-none flex items-center gap-1">
                {agingSummaryStats.expired}
                {agingSummaryStats.expired > 0 && <Flame className="w-3 h-3 text-rose-500 dark:text-rose-400 animate-pulse" />}
              </span>
              <span className="text-[10px] text-rose-600/80 dark:text-rose-400/80 font-mono">{agingSummaryStats.expiredPct}%</span>
            </div>
          </button>

          {/* 7. Low Stock / Deficit Alert */}
          <button
            type="button"
            onClick={() => {
              setAgingFilter('ALL');
              setFilterMode(prev => prev === 'LOW_STOCK' ? 'ALL' : 'LOW_STOCK');
            }}
            className={`p-1.5 sm:p-2 rounded-lg border text-left transition-all relative overflow-hidden flex flex-col justify-between ${
              filterMode === 'LOW_STOCK'
                ? 'bg-red-50 dark:bg-red-500/20 border-red-500 text-red-800 dark:text-red-300 ring-1 ring-red-500'
                : 'bg-slate-50 dark:bg-slate-800/80 border-slate-200 dark:border-slate-700/80 text-slate-700 dark:text-slate-300 hover:bg-red-50/70 dark:hover:bg-red-950/30 hover:border-red-300 dark:hover:border-red-700/60'
            }`}
          >
            <div className="flex items-center justify-between text-[10px] font-bold">
              <span className="flex items-center gap-1 text-red-600 dark:text-red-400 truncate">
                <AlertTriangle className="w-3 h-3 text-red-600 dark:text-red-400 shrink-0" />
                {isEn ? 'Low Safety' : 'ขาด Safety'}
              </span>
              <span className="text-[9px] text-slate-500 dark:text-slate-400 font-mono">&lt;Deficit</span>
            </div>
            <div className="mt-1 flex items-baseline justify-between">
              <span className="text-base sm:text-lg font-black font-mono text-red-600 dark:text-red-400 leading-none">
                {lowStockItems.length}
              </span>
              <span className="text-[10px] text-red-600/80 dark:text-red-400/80 font-mono">
                {Math.round((lowStockItems.length / (items.length || 1)) * 100)}%
              </span>
            </div>
          </button>

          {/* 8. Rubber Cap */}
          <button
            type="button"
            onClick={() => {
              setFilterMode('ALL');
              setAgingFilter(prev => prev === 'RUBBER_CAP' ? 'ALL' : 'RUBBER_CAP');
            }}
            className={`p-1.5 sm:p-2 rounded-lg border text-left transition-all relative overflow-hidden flex flex-col justify-between ${
              agingFilter === 'RUBBER_CAP'
                ? 'bg-indigo-50 dark:bg-indigo-500/20 border-indigo-500 text-indigo-800 dark:text-indigo-300 ring-1 ring-indigo-500'
                : 'bg-slate-50 dark:bg-slate-800/80 border-slate-200 dark:border-slate-700/80 text-slate-700 dark:text-slate-300 hover:bg-indigo-50/70 dark:hover:bg-indigo-950/30 hover:border-indigo-300 dark:hover:border-indigo-700/60'
            }`}
          >
            <div className="flex items-center justify-between text-[10px] font-bold">
              <span className="flex items-center gap-1 text-indigo-600 dark:text-indigo-400 truncate">
                <Wrench className="w-2.5 h-2.5 text-indigo-600 dark:text-indigo-400 shrink-0" />
                {isEn ? 'Rubber Cap' : 'จุกยาง'}
              </span>
              <span className="text-[9px] text-slate-500 dark:text-slate-400 font-mono">&gt;{agingConfig?.indoorRubberCapDays ?? 28}d</span>
            </div>
            <div className="mt-1 flex items-baseline justify-between">
              <span className="text-base sm:text-lg font-black font-mono text-indigo-600 dark:text-indigo-400 leading-none">
                {agingSummaryStats.rubberCapCount}
              </span>
              <span className="text-[10px] text-indigo-600/80 dark:text-indigo-400/80 font-mono">{agingSummaryStats.rubberCapPct}%</span>
            </div>
          </button>
        </div>
      </div>

      {/* Compact Main Search Bar & Filter Toolbar */}
      <div className="shrink-0 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-2 sm:p-2.5 text-slate-800 dark:text-white shadow-xs space-y-2">
        {/* Row 1: Global Search + Safety Threshold + Multi Dropdowns */}
        <div className="flex flex-wrap items-center gap-2">
          {/* Global Input Search */}
          <div className="relative flex-1 min-w-[160px]">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => handleSearchChange(e.target.value)}
              placeholder={isEn ? 'Search P/No, Model, Locator, Zone, Line, QR...' : 'ค้นหา P/No, Model, Locator, Zone, Line, QR...'}
              className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 focus:border-blue-500 rounded-lg pl-8 pr-7 py-1 text-xs text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none"
            />
            {searchTerm && (
              <button
                onClick={() => handleSearchChange('')}
                className="absolute right-2 top-1/2 -translate-y-1/2 p-0.5 text-slate-400 hover:text-slate-700 dark:hover:text-white"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Safety Stock Threshold Input */}
          <div className="flex items-center space-x-1.5 bg-slate-50 dark:bg-slate-800 px-2.5 py-1 rounded-lg border border-slate-300 dark:border-slate-700 text-xs shrink-0">
            <SlidersHorizontal className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
            <span className="text-slate-700 dark:text-slate-300 font-semibold text-[11px]">Safety:</span>
            <input
              type="number"
              value={globalSafetyThreshold}
              onChange={(e) => setGlobalSafetyThreshold(Math.max(10, Number(e.target.value)))}
              className="w-14 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-600 rounded px-1.5 py-0.5 text-xs font-bold text-amber-700 dark:text-amber-300 text-center focus:outline-none focus:border-amber-500 dark:focus:border-amber-400"
            />
          </div>

          {/* Facility Filter */}
          {facilities.length > 0 && (
            <select
              value={facilityFilter}
              onChange={(e) => {
                setFacilityFilter(e.target.value);
                if (setActiveFacilityId) {
                  setActiveFacilityId(e.target.value);
                }
              }}
              className="bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-blue-700 dark:text-blue-300 font-bold px-2 py-1 rounded-lg text-xs focus:outline-none focus:border-blue-500"
            >
              <option value="ALL">{isEn ? '🌐 All Warehouses' : '🌐 ทุกคลัง'}</option>
              {facilities.map((fac) => (
                <option key={fac.id} value={fac.id}>
                  {fac.name}
                </option>
              ))}
            </select>
          )}

          {/* Zone Filter */}
          <select
            value={zoneFilter}
            onChange={(e) => setZoneFilter(e.target.value)}
            className="bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 font-bold px-2 py-1 rounded-lg text-xs focus:outline-none focus:border-blue-500"
          >
            <option value="ALL">{isEn ? '🌐 All Zones' : '🌐 ทุกโซน/ทุกคลัง'}</option>
            <optgroup label={isEn ? '📍 Main Campus Zones' : '📍 โซนหลัก (Main Campus Zones)'}>
              <option value="A2">{isEn ? 'Plant 2: A2 (Flow Rail DA2D-1)' : 'โรง 2: A2 (รางเลื่อน DA2D-1)'}</option>
              <option value="A4_FLOOR">{isEn ? 'Plant 4: A4 Floor (DA4D-1 Staging)' : 'โรง 4: A4 วางพื้น (DA4D-1 Staging)'}</option>
              <option value="A4_RACK">{isEn ? 'Plant 4: A4 Rack (Selective B-K)' : 'โรง 4: A4 แร็ค (Selective B-K)'}</option>
              <option value="A5">{isEn ? 'A5 Tent Yard (Tents 1-4)' : 'ลานเต็นท์ A5 (Tents 1-4)'}</option>
              <option value="CY3">{isEn ? 'CY3 Warehouse Tent (4-Tier Racks)' : 'เต็นท์คลัง CY3 (4-Tier Racks)'}</option>
            </optgroup>
            <optgroup label="📦 Selective Racks (A4)">
              {(['B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K'] as StorageZone[]).map((z) => (
                <option key={z} value={z}>
                  Rack {z}
                </option>
              ))}
            </optgroup>
            <optgroup label="⛺ Tent / Rail Sub-zones">
              {(['FR1', 'FR2', 'FR3', 'FR4', 'FL-A', 'FL-B', 'FL-C', 'FL-D', 'T1', 'T2', 'T3', 'T4'] as StorageZone[]).map((z) => (
                <option key={z} value={z}>
                  Zone {z}
                </option>
              ))}
            </optgroup>
          </select>

          {/* Line Filter */}
          <select
            value={lineFilter}
            onChange={(e) => setLineFilter(e.target.value)}
            className="bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 font-bold px-2 py-1 rounded-lg text-xs focus:outline-none focus:border-blue-500"
          >
            <option value="ALL">{isEn ? 'All Lines' : 'ทุก Line'}</option>
            {['HE1', 'HE2', 'HE3', 'REPAIR'].map((line) => (
              <option key={line} value={line}>
                Line {line}
              </option>
            ))}
          </select>

          {/* Level Filter */}
          <select
            value={levelFilter}
            onChange={(e) => setLevelFilter(e.target.value)}
            className="bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 font-bold px-2 py-1 rounded-lg text-xs focus:outline-none focus:border-blue-500"
          >
            <option value="ALL">{isEn ? 'All Levels' : 'ทุกชั้น'}</option>
            <option value="1">{isEn ? 'Level 1' : 'ชั้น 1'}</option>
            <option value="2">{isEn ? 'Level 2' : 'ชั้น 2'}</option>
            <option value="3">{isEn ? 'Level 3' : 'ชั้น 3'}</option>
            <option value="4">{isEn ? 'Level 4' : 'ชั้น 4'}</option>
          </select>

          {/* Comprehensive 5-Level Aging Status Filter Dropdown */}
          <select
            value={agingFilter}
            onChange={(e) => setAgingFilter(e.target.value)}
            className={`border font-bold px-2.5 py-1 rounded-lg text-xs focus:outline-none ${
              agingFilter !== 'ALL'
                ? 'bg-amber-50 dark:bg-amber-950 border-amber-400 dark:border-amber-500 text-amber-800 dark:text-amber-300'
                : 'bg-slate-50 dark:bg-slate-800 border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 focus:border-blue-500'
            }`}
          >
            <option value="ALL">{isEn ? 'All Aging Statuses' : 'ทุกสถานะเฝ้าระวัง (ทั้งหมด)'}</option>
            <option value="NORMAL">{isEn ? '🟢 1. NORMAL (0-21d)' : '🟢 1. NORMAL (0-21 วัน)'}</option>
            <option value="WARNING">{isEn ? '🟡 2. AGING (22-24d)' : '🟡 2. เฝ้าระวัง (22-24 วัน)'}</option>
            <option value="URGENT">{isEn ? '🟠 3. URGENT (25-27d)' : '🟠 3. URGENT (25-27 วัน)'}</option>
            <option value="DUE_TODAY">{isEn ? '🔴 4. DUE TODAY (28d)' : '🔴 4. DUE TODAY (28 วัน)'}</option>
            <option value="EXPIRED">{isEn ? '🚨 5. EXPIRED (> 28d)' : '🚨 5. EXPIRED (> 28 วัน)'}</option>
            <option value="OVERDUE_GROUP">{isEn ? '⚠️ All Warning/Overdue (≥ 22d)' : '⚠️ กลุ่มเตือน/ค้างทั้งหมด (≥ 22 วัน)'}</option>
            <option value="RUBBER_CAP">{isEn ? '🪛 Rubber Cap Required' : '🪛 ต้องใส่ Rubber Cap (จุกยาง)'}</option>
          </select>

          {/* Sort By Dropdown Selector */}
          <div className="flex items-center space-x-1 shrink-0 bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-lg px-2 py-0.5">
            <ArrowUpDown className="w-3 h-3 text-slate-500 dark:text-slate-400" />
            <select
              value={`${sortField}_${sortDirection}`}
              onChange={(e) => {
                const [f, d] = e.target.value.split('_');
                if (f === 'AGING' && d === 'DAYS') {
                  // handle AGING_DAYS_DESC vs AGING_DAYS_ASC
                  const parts = e.target.value.split('_');
                  setSortField('AGING_DAYS');
                  setSortDirection(parts[2] as SortDirection);
                } else {
                  const val = e.target.value;
                  if (val.startsWith('AGING_DAYS_')) {
                    setSortField('AGING_DAYS');
                    setSortDirection(val.endsWith('DESC') ? 'DESC' : 'ASC');
                  } else {
                    const lastUnderscore = val.lastIndexOf('_');
                    const field = val.substring(0, lastUnderscore) as SortField;
                    const dir = val.substring(lastUnderscore + 1) as SortDirection;
                    setSortField(field);
                    setSortDirection(dir);
                  }
                }
              }}
              className="bg-transparent text-slate-700 dark:text-slate-200 font-bold text-xs focus:outline-none cursor-pointer"
            >
              <option value="AGING_DAYS_DESC">{isEn ? '⏰ FIFO (Oldest First)' : '⏰ FIFO (เก่าสุดไปใหม่สุด)'}</option>
              <option value="AGING_DAYS_ASC">{isEn ? '🆕 LIFO (Newest First)' : '🆕 LIFO (ใหม่สุดไปเก่าสุด)'}</option>
              <option value="STATUS_ASC">{isEn ? '⚠️ Most Safety Deficit' : '⚠️ ขาด Safety Stock มากสุด'}</option>
              <option value="QTY_ASC">{isEn ? '📉 Qty: Low → High' : '📉 ยอดเหลือน้อยสุด → มากสุด'}</option>
              <option value="QTY_DESC">{isEn ? '📈 Qty: High → Low' : '📈 ยอดเหลือมากสุด → น้อยสุด'}</option>
              <option value="MODEL_ASC">{isEn ? '🔤 Model HE (A - Z)' : '🔤 รหัส Model HE (A - Z)'}</option>
              <option value="LOCATOR_ASC">{isEn ? '📍 Locator' : '📍 พิกัดจัดเก็บ (Locator)'}</option>
              <option value="LINE_ASC">{isEn ? '🏭 Production Line' : '🏭 ไลน์ผลิต (Line)'}</option>
            </select>
          </div>
        </div>

        {/* Row 2: Quick Priority Sorters & Result Count */}
        <div className="pt-2 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs">
          {/* Quick Sorters */}
          <div className="flex items-center flex-wrap gap-1.5 font-bold">
            <span className="text-slate-500 dark:text-slate-400 text-[11px] font-semibold flex items-center gap-1 mr-0.5">
              <ArrowUpDown className="w-3 h-3 text-slate-500 dark:text-slate-400" />
              {isEn ? 'Quick Sort:' : 'เรียงด่วน:'}
            </span>

            {/* Quick Sorters: Featured FIFO Button */}
            <button
              onClick={() => applyPresetSort('AGING_DAYS', 'DESC')}
              className={`px-2.5 py-1 rounded-lg border text-[11px] font-bold transition-all flex items-center space-x-1 ${
                sortField === 'AGING_DAYS' && sortDirection === 'DESC'
                  ? 'bg-amber-400 text-slate-950 border-amber-300 font-black shadow-xs ring-1 ring-amber-300'
                  : 'bg-amber-50 dark:bg-slate-800/90 text-amber-800 dark:text-amber-300 border-amber-300 dark:border-amber-600/40 hover:bg-amber-100 dark:hover:bg-amber-950/40'
              }`}
              title={isEn ? 'Sort by FIFO (oldest pallets first for priority picking)' : 'จัดเรียงสินค้าตามหลัก FIFO (ค้างนานสุด/เข้าก่อน อยู่บนสุดเพื่อเบิกจ่ายก่อน)'}
            >
              <Clock className="w-3.5 h-3.5" />
              <span>{isEn ? '⏰ FIFO (Oldest)' : '⏰ FIFO (เก่าสุดก่อน)'}</span>
            </button>

            <button
              onClick={() => applyPresetSort('AGING_DAYS', 'ASC')}
              className={`px-2 py-1 rounded-lg border text-[11px] font-bold transition-all ${
                sortField === 'AGING_DAYS' && sortDirection === 'ASC'
                  ? 'bg-slate-800 dark:bg-slate-100 text-white dark:text-slate-900 border-slate-900 dark:border-white font-black shadow-xs'
                  : 'bg-slate-100 dark:bg-slate-800/90 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-200 dark:hover:bg-slate-700'
              }`}
              title={isEn ? 'Sort newest pallets first' : 'จัดเรียงสินค้าใหม่สุดก่อน'}
            >
              {isEn ? '🆕 Newest First' : '🆕 ใหม่สุดก่อน'}
            </button>

            <button
              onClick={() => applyPresetSort('STATUS', 'ASC')}
              className={`px-2 py-1 rounded-lg border text-[11px] font-bold transition-all ${
                sortField === 'STATUS'
                  ? 'bg-rose-600 text-white border-rose-500 font-black shadow-xs'
                  : 'bg-slate-100 dark:bg-slate-800/90 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-200 dark:hover:bg-slate-700'
              }`}
              title={isEn ? 'Most Safety Stock deficit' : 'ขาด Safety Stock มากสุด'}
            >
              {isEn ? '⚠️ Most Deficit' : '⚠️ ขาด Safety มากสุด'}
            </button>

            <button
              onClick={() => applyPresetSort('QTY', 'ASC')}
              className={`px-2 py-1 rounded-lg border text-[11px] font-bold transition-all ${
                sortField === 'QTY' && sortDirection === 'ASC'
                  ? 'bg-rose-600 text-white border-rose-500 font-black shadow-xs'
                  : 'bg-slate-100 dark:bg-slate-800/90 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-200 dark:hover:bg-slate-700'
              }`}
            >
              {isEn ? '📉 Lowest Qty' : '📉 ยอดน้อยสุด'}
            </button>

            <button
              onClick={() => applyPresetSort('LOCATOR', 'ASC')}
              className={`px-2 py-1 rounded-lg border text-[11px] font-bold transition-all ${
                sortField === 'LOCATOR'
                  ? 'bg-blue-600 text-white border-blue-500 font-black shadow-xs'
                  : 'bg-slate-100 dark:bg-slate-800/90 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-200 dark:hover:bg-slate-700'
              }`}
            >
              {isEn ? '🏢 Locator' : '🏢 พิกัดจัดเก็บ'}
            </button>
          </div>

          {/* Reset Filters / Showing stats */}
          <div className="flex items-center gap-2 ml-auto">
            <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
              {isEn ? (
                <>Showing <strong className="text-slate-900 dark:text-white font-bold">{filteredAndSortedItems.length}</strong> of {items.length}</>
              ) : (
                <>แสดง <strong className="text-slate-900 dark:text-white font-bold">{filteredAndSortedItems.length}</strong> จาก {items.length} รายการ</>
              )}
            </span>

            {(zoneFilter !== 'ALL' || selectedMatrixModel || lineFilter !== 'ALL' || levelFilter !== 'ALL' || agingFilter !== 'ALL' || filterMode !== 'ALL' || facilityFilter !== 'ALL' || searchTerm) && (
              <button
                onClick={() => {
                  setZoneFilter('ALL');
                  setSelectedMatrixModel(null);
                  setLineFilter('ALL');
                  setLevelFilter('ALL');
                  setAgingFilter('ALL');
                  setFilterMode('ALL');
                  setFacilityFilter('ALL');
                  if (setActiveFacilityId) setActiveFacilityId('ALL');
                  handleSearchChange('');
                }}
                className="px-2 py-1 bg-red-50 dark:bg-red-900/40 hover:bg-red-100 dark:hover:bg-red-900/60 text-red-700 dark:text-red-300 rounded-lg text-[11px] font-bold transition-all border border-red-200 dark:border-red-800 flex items-center gap-1"
              >
                <X className="w-3 h-3" />
                <span>{isEn ? 'Clear All Filters' : 'ล้างตัวกรองทั้งหมด'}</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Real-time Part No. × Zone Matrix when Searching */}
      {searchTerm.trim() && partZoneMatrix && (
        <div
          data-testid="part-zone-matrix"
          className="shrink-0 bg-gradient-to-br from-white via-slate-50 to-emerald-50/70 dark:from-slate-900 dark:via-slate-900 dark:to-emerald-950/60 border-2 border-emerald-400/60 dark:border-emerald-500/40 rounded-xl p-3 sm:p-4 text-slate-900 dark:text-white shadow-md space-y-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800/90 pb-2.5">
            <div className="flex items-center space-x-2.5">
              <div className="p-1.5 rounded-lg bg-emerald-100 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-500/40">
                <Table2 className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-xs sm:text-sm font-black text-slate-900 dark:text-white flex flex-wrap items-center gap-1.5">
                  <span>
                    {isEn
                      ? 'Part No. × Zone Stock Matrix'
                      : 'ตารางสรุปยอด Part No. แยกตามโซนจัดเก็บ (Stock Matrix)'}
                  </span>
                  <span className="text-[11px] font-normal text-slate-600 dark:text-slate-300">
                    — {isEn ? 'Query:' : 'คำค้น:'}{' '}
                    <span className="font-mono font-bold text-emerald-700 dark:text-emerald-300">"{searchTerm.trim()}"</span>
                  </span>
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  {isEn
                    ? 'Click any zone cell or Part No. row to cross-filter the detail table below'
                    : 'คลิกที่ช่องตัวเลขในแต่ละโซน หรือชื่อ Part No. เพื่อกรองดูพิกัดในตารางด้านล่างได้ทันที'}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <span className="px-2 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-[11px] font-mono text-slate-700 dark:text-slate-200 tabular-nums">
                <strong className="text-emerald-700 dark:text-emerald-300">{partZoneMatrix.rows.length}</strong>{' '}
                {isEn ? 'Parts' : 'Part'} ·{' '}
                <strong className="text-slate-900 dark:text-white">{partZoneMatrix.grandTotalQty.toLocaleString()}</strong>{' '}
                {isEn ? 'pcs' : 'ชิ้น'} ({partZoneMatrix.grandTotalPallets}P / {partZoneMatrix.grandTotalSlots}{' '}
                {isEn ? 'slots' : 'ช่อง'})
              </span>

              {(zoneFilter !== 'ALL' || selectedMatrixModel) && (
                <button
                  type="button"
                  onClick={() => {
                    setZoneFilter('ALL');
                    setSelectedMatrixModel(null);
                  }}
                  className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs inline-flex items-center gap-1 transition-all"
                >
                  <span>
                    {selectedMatrixModel ? `${selectedMatrixModel} ` : ''}
                    {zoneFilter !== 'ALL'
                      ? getWarehouseZoneDisplayLabel(zoneFilter as WarehouseZoneColumnKey, isEn)
                      : ''}
                    {' · '}
                    {isEn ? 'Show All' : 'ดูทุกโซน'}
                  </span>
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          {partZoneMatrix.rows.length > 0 ? (
            <div className="overflow-x-auto max-h-72 rounded-lg border border-slate-200 dark:border-slate-700/80 bg-white dark:bg-slate-950/90">
              <table className="w-full text-xs text-left border-collapse">
                <thead className="sticky top-0 z-10 bg-slate-50 dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-b border-slate-200 dark:border-slate-700 select-none">
                  <tr>
                    <th className="px-3 py-2 font-bold min-w-[180px] border-r border-slate-200 dark:border-slate-800">
                      {isEn ? 'Part No. / Part Name' : 'Part No. / ชื่อชิ้นส่วน'}
                    </th>
                    {MATRIX_ZONE_COLUMNS.map((col) => {
                      const isColActive = zoneFilter === col.key && !selectedMatrixModel;
                      return (
                        <th
                          key={col.key}
                          onClick={() => {
                            setSelectedMatrixModel(null);
                            setZoneFilter((prev) => (prev === col.key ? 'ALL' : col.key));
                          }}
                          className={`px-2.5 py-2 text-right font-bold min-w-[108px] cursor-pointer transition-colors border-r border-slate-200 dark:border-slate-800/80 ${
                            isColActive ? 'bg-emerald-100 dark:bg-emerald-900/50 text-emerald-800 dark:text-emerald-200' : `${col.headerBg} hover:bg-slate-100 dark:hover:bg-slate-800`
                          }`}
                          title={isEn ? `Click to filter all parts in ${col.labelEn}` : `คลิกเพื่อกรองเฉพาะโซน ${col.labelTh}`}
                        >
                          <div className={`text-[11px] font-black ${col.accentText}`}>
                            {isEn ? col.labelEn : col.labelTh}
                          </div>
                          <div className="text-[9.5px] font-normal text-slate-500 dark:text-slate-400">
                            {isEn ? 'Qty (P / Slots)' : 'จำนวน (P / ช่อง)'}
                          </div>
                        </th>
                      );
                    })}
                    <th className="px-3 py-2 text-right font-black min-w-[118px] bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300">
                      <div>{isEn ? 'Total' : 'รวมทั้งหมด'}</div>
                      <div className="text-[9.5px] font-normal text-emerald-600/80 dark:text-emerald-200/70">
                        {isEn ? 'Qty (P / Slots)' : 'จำนวน (P / ช่อง)'}
                      </div>
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800/80">
                  {partZoneMatrix.rows.map((row) => {
                    const isRowSelected = selectedMatrixModel === row.modelHE;
                    return (
                      <tr
                        key={row.modelHE}
                        className={`transition-colors ${
                          isRowSelected ? 'bg-emerald-50 dark:bg-emerald-950/35' : 'hover:bg-slate-50 dark:hover:bg-slate-900/80'
                        }`}
                      >
                        {/* Part No. + Name */}
                        <td className="px-3 py-2 border-r border-slate-200 dark:border-slate-800/80">
                          <button
                            type="button"
                            onClick={() => {
                              if (isRowSelected && zoneFilter === 'ALL') {
                                setSelectedMatrixModel(null);
                              } else {
                                setSelectedMatrixModel(row.modelHE);
                                setZoneFilter('ALL');
                              }
                            }}
                            className="text-left w-full group"
                            title={isEn ? `Filter table for ${row.modelHE}` : `คลิกเพื่อกรองเฉพาะ ${row.modelHE}`}
                          >
                            <div className="font-mono font-black text-xs text-emerald-700 dark:text-emerald-300 group-hover:text-emerald-600 dark:group-hover:text-emerald-200 flex items-center gap-1.5">
                              <HighlightText text={row.modelHE} search={searchTerm} />
                              {isRowSelected && zoneFilter === 'ALL' && (
                                <span className="text-[9px] px-1 py-0.2 rounded bg-emerald-600 text-white font-bold">
                                  ACTIVE
                                </span>
                              )}
                            </div>
                            <div className="text-[10.5px] text-slate-500 dark:text-slate-400 truncate max-w-[220px]">
                              <HighlightText text={row.partName} search={searchTerm} />
                            </div>
                            {row.other.qty > 0 && (
                              <div className="text-[9.5px] text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                                {isEn ? 'Other:' : 'อื่นๆ:'} {row.other.qty.toLocaleString()} ({row.other.slots})
                              </div>
                            )}
                          </button>
                        </td>

                        {/* 5 Zone Columns */}
                        {MATRIX_ZONE_COLUMNS.map((col) => {
                          const cell = row.zones[col.key];
                          const isCellActive =
                            selectedMatrixModel === row.modelHE && zoneFilter === col.key;

                          return (
                            <td
                              key={col.key}
                              className="px-2 py-1.5 text-right border-r border-slate-200 dark:border-slate-800/60 tabular-nums"
                            >
                              {cell.qty > 0 ? (
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (isCellActive) {
                                      setSelectedMatrixModel(null);
                                      setZoneFilter('ALL');
                                    } else {
                                      setSelectedMatrixModel(row.modelHE);
                                      setZoneFilter(col.key);
                                    }
                                  }}
                                  className={`w-full text-right px-2 py-1 rounded-md border transition-all ${
                                    isCellActive
                                      ? 'bg-emerald-100 dark:bg-emerald-500/25 border-emerald-500 dark:border-emerald-400 ring-2 ring-emerald-400/50 text-emerald-950 dark:text-white'
                                      : 'bg-slate-50 dark:bg-slate-900/90 border-slate-200 dark:border-slate-700/70 hover:border-emerald-500 dark:hover:border-emerald-400/70 hover:bg-emerald-50/70 dark:hover:bg-slate-800 text-slate-900 dark:text-slate-100'
                                  }`}
                                  title={
                                    isEn
                                      ? `Filter ${row.modelHE} in ${col.labelEn}`
                                      : `คลิกเพื่อดูพิกัด ${row.modelHE} ในโซน ${col.labelTh}`
                                  }
                                >
                                  <div className="font-mono font-black text-xs text-slate-900 dark:text-white leading-tight">
                                    {cell.qty.toLocaleString()}
                                  </div>
                                  <div className="text-[9.5px] text-slate-500 dark:text-slate-400 leading-tight mt-0.5">
                                    {cell.pallets}P · {cell.slots} {isEn ? 'sl' : 'ช่อง'}
                                  </div>
                                </button>
                              ) : (
                                <span className="text-slate-400 dark:text-slate-600 font-mono select-none">—</span>
                              )}
                            </td>
                          );
                        })}

                        {/* Row Total */}
                        <td className="px-2.5 py-1.5 text-right bg-emerald-50/60 dark:bg-emerald-950/20 tabular-nums">
                          <button
                            type="button"
                            onClick={() => {
                              if (isRowSelected && zoneFilter === 'ALL') {
                                setSelectedMatrixModel(null);
                              } else {
                                setSelectedMatrixModel(row.modelHE);
                                setZoneFilter('ALL');
                              }
                            }}
                            className={`w-full text-right px-2 py-1 rounded-md border transition-all ${
                              isRowSelected && zoneFilter === 'ALL'
                                ? 'bg-emerald-100 dark:bg-emerald-600/40 border-emerald-500 dark:border-emerald-400 text-emerald-950 dark:text-white'
                                : 'border-transparent hover:border-emerald-400 dark:hover:border-emerald-500/40 hover:bg-emerald-100/70 dark:hover:bg-emerald-950/40'
                            }`}
                          >
                            <div className="font-mono font-black text-xs text-emerald-700 dark:text-emerald-300 leading-tight">
                              {row.totalQty.toLocaleString()}
                            </div>
                            <div className="text-[9.5px] text-emerald-600 dark:text-emerald-200/70 leading-tight mt-0.5">
                              {row.totalPallets}P · {row.totalSlots} {isEn ? 'sl' : 'ช่อง'}
                            </div>
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>

                {/* Column Totals Footer */}
                <tfoot className="bg-slate-50 dark:bg-slate-900 border-t-2 border-emerald-400/60 dark:border-emerald-500/40 font-bold text-slate-900 dark:text-slate-100">
                  <tr>
                    <td className="px-3 py-2 border-r border-slate-200 dark:border-slate-800 text-[11px] text-emerald-700 dark:text-emerald-300">
                      {isEn
                        ? `Total (${partZoneMatrix.rows.length} Part Nos.)`
                        : `รวมทุก Part No. (${partZoneMatrix.rows.length} รายการ)`}
                    </td>
                    {MATRIX_ZONE_COLUMNS.map((col) => {
                      const colSum = partZoneMatrix.columnTotals[col.key];
                      const isColActive = zoneFilter === col.key && !selectedMatrixModel;
                      return (
                        <td
                          key={col.key}
                          onClick={() => {
                            if (colSum.qty <= 0) return;
                            setSelectedMatrixModel(null);
                            setZoneFilter((prev) => (prev === col.key ? 'ALL' : col.key));
                          }}
                          className={`px-2.5 py-2 text-right border-r border-slate-200 dark:border-slate-800/80 tabular-nums ${
                            colSum.qty > 0 ? 'cursor-pointer hover:bg-slate-100 dark:hover:bg-slate-800' : ''
                          } ${isColActive ? 'bg-emerald-100 dark:bg-emerald-900/40' : ''}`}
                        >
                          {colSum.qty > 0 ? (
                            <>
                              <div className="font-mono font-black text-xs text-slate-900 dark:text-white leading-tight">
                                {colSum.qty.toLocaleString()}
                              </div>
                              <div className="text-[9.5px] text-slate-500 dark:text-slate-400 leading-tight">
                                {colSum.pallets}P · {colSum.slots} {isEn ? 'sl' : 'ช่อง'}
                              </div>
                            </>
                          ) : (
                            <span className="text-slate-400 dark:text-slate-600 font-mono">—</span>
                          )}
                        </td>
                      );
                    })}
                    <td className="px-3 py-2 text-right bg-emerald-50 dark:bg-emerald-950/60 tabular-nums">
                      <div className="font-mono font-black text-xs sm:text-sm text-emerald-700 dark:text-emerald-300 leading-tight">
                        {partZoneMatrix.grandTotalQty.toLocaleString()}
                      </div>
                      <div className="text-[9.5px] text-emerald-600 dark:text-emerald-200/80 leading-tight">
                        {partZoneMatrix.grandTotalPallets}P · {partZoneMatrix.grandTotalSlots}{' '}
                        {isEn ? 'slots' : 'ช่อง'}
                      </div>
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          ) : (
            <div className="py-4 text-center text-xs text-slate-500 dark:text-slate-400 bg-white dark:bg-slate-950/60 rounded-lg border border-slate-200 dark:border-slate-800">
              {isEn
                ? `No stocked items match "${searchTerm.trim()}" under the active filters.`
                : `ไม่พบสินค้าที่ตรงกับคำค้น "${searchTerm.trim()}" ภายใต้ตัวกรองปัจจุบัน`}
            </div>
          )}
        </div>
      )}

      {/* Inventory Table List with Interactive Sortable Columns */}
      <div className="overflow-auto flex-1 min-h-[260px] rounded-lg border border-slate-200 bg-white">
        <table className="w-full text-left text-xs text-slate-700">
          <thead className="sticky top-0 z-10 bg-slate-50 text-slate-600 font-bold uppercase text-[11px] border-b border-slate-200 shadow-xs select-none">
            <tr>
              {/* Column 1: Safety Stock Status */}
              <th 
                onClick={() => handleSortClick('STATUS')}
                className="px-3.5 py-3 cursor-pointer hover:bg-slate-100 transition-colors group"
                title={isEn ? 'Click to sort by safety status' : 'คลิกเพื่อสลับการเรียงลำดับสถานะความปลอดภัย'}
              >
                <div className="flex items-center space-x-1">
                  <span>{isEn ? 'Safety Status' : 'สถานะ Safety Stock'}</span>
                  {renderSortIndicator('STATUS')}
                </div>
              </th>

              {/* Column 2: Model HE */}
              <th 
                onClick={() => handleSortClick('MODEL')}
                className="px-3.5 py-3 cursor-pointer hover:bg-slate-100 transition-colors group"
                title={isEn ? 'Click to sort Model HE (A-Z / Z-A)' : 'คลิกเพื่อเรียงรหัส Model HE (A-Z / Z-A)'}
              >
                <div className="flex items-center space-x-1">
                  <span>{isEn ? 'Part No. (Model HE)' : 'รหัสวัตถุดิบ (Model HE)'}</span>
                  {renderSortIndicator('MODEL')}
                </div>
              </th>

              {/* Column 3: Tool Name */}
              <th 
                onClick={() => handleSortClick('PART_NAME')}
                className="px-3.5 py-3 cursor-pointer hover:bg-slate-100 transition-colors group"
                title={isEn ? 'Click to sort Tool Name' : 'คลิกเพื่อเรียงชื่อ Tool Name'}
              >
                <div className="flex items-center space-x-1">
                  <span>{isEn ? 'Tool Name' : 'ชื่อ Tool (Tool Name)'}</span>
                  {renderSortIndicator('PART_NAME')}
                </div>
              </th>

              {/* Column 4: Locator & Zone */}
              <th 
                onClick={() => handleSortClick('LOCATOR')}
                className="px-3.5 py-3 cursor-pointer hover:bg-slate-100 transition-colors group"
                title={isEn ? 'Click to sort by Rack / Bay / Level' : 'คลิกเพื่อเรียงตำแหน่งจัดเก็บตามพิกัด Rack / Bay / ชั้น'}
              >
                <div className="flex items-center space-x-1">
                  <span>{isEn ? 'Locator (Rack & Lvl)' : 'ตำแหน่ง (Rack & ชั้น)'}</span>
                  {renderSortIndicator('LOCATOR')}
                </div>
              </th>

              {/* Column 5: Actual Quantity */}
              <th 
                onClick={() => handleSortClick('QTY')}
                className="px-3.5 py-3 text-right cursor-pointer hover:bg-slate-100 transition-colors group"
                title={isEn ? 'Click to sort by remaining quantity' : 'คลิกเพื่อเรียงยอดคงเหลือ (น้อยไปมาก หรือ มากไปน้อย)'}
              >
                <div className="flex items-center justify-end space-x-1">
                  <span>{isEn ? 'Qty' : 'ยอดคงเหลือ (Qty)'}</span>
                  {renderSortIndicator('QTY')}
                </div>
              </th>

              {/* Column 6: Pallet Breakdown */}
              <th 
                onClick={() => handleSortClick('PALLETS')}
                className="px-3.5 py-3 text-center cursor-pointer hover:bg-slate-100 transition-colors group"
                title={isEn ? 'Click to sort by pallet count' : 'คลิกเพื่อเรียงตามจำนวนพาเลท'}
              >
                <div className="flex items-center justify-center space-x-1">
                  <span>{isEn ? 'Pallets' : 'จำนวนพาเลท'}</span>
                  {renderSortIndicator('PALLETS')}
                </div>
              </th>

              {/* Column 7: Safety Stock Threshold */}
              <th 
                onClick={() => handleSortClick('SAFETY_STOCK')}
                className="px-3.5 py-3 text-right cursor-pointer hover:bg-slate-100 transition-colors group"
                title={isEn ? 'Click to sort by Safety Stock threshold' : 'คลิกเพื่อเรียงตามเกณฑ์ Safety Stock'}
              >
                <div className="flex items-center justify-end space-x-1">
                  <span>{isEn ? 'Safety Threshold' : 'เกณฑ์ Safety'}</span>
                  {renderSortIndicator('SAFETY_STOCK')}
                </div>
              </th>

              {/* Column 8: Aging Days & FIFO Status */}
              <th 
                onClick={() => handleSortClick('AGING_DAYS')}
                className="px-3.5 py-3 text-center cursor-pointer hover:bg-slate-100 transition-colors group"
                title={isEn ? 'Click to sort by FIFO age' : 'คลิกเพื่อสลับเรียงตามหลัก FIFO (ค้างนานสุดก่อน หรือ ใหม่สุดก่อน)'}
              >
                <div className="flex items-center justify-center space-x-1">
                  <span>{isEn ? 'Stock Age (FIFO/Aging)' : 'อายุสต็อก (FIFO/เฝ้าระวัง)'}</span>
                  {renderSortIndicator('AGING_DAYS')}
                </div>
              </th>

              {/* Column 9: Line */}
              <th 
                onClick={() => handleSortClick('LINE')}
                className="px-3.5 py-3 text-center cursor-pointer hover:bg-slate-100 transition-colors group"
                title={isEn ? 'Click to sort by production line' : 'คลิกเพื่อเรียงตามไลน์ผลิต'}
              >
                <div className="flex items-center justify-center space-x-1">
                  <span>{isEn ? 'Line' : 'ไลน์ผลิต'}</span>
                  {renderSortIndicator('LINE')}
                </div>
              </th>

              {/* Column 10: Action buttons */}
              <th className="px-3.5 py-3 text-center">{isEn ? 'Actions' : 'จัดการ'}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {filteredAndSortedItems.length > 0 ? (
              filteredAndSortedItems.map((item) => {
                const safetyThreshold = getSafetyStock(item);
                const isLowStock = item.quantity <= safetyThreshold;
                const gapToSafety = safetyThreshold - item.quantity;

                const std = item.stdQtyPerPallet || 80;
                const fullP = item.fullPallets ?? Math.floor(item.quantity / std);
                const loose = item.looseQty ?? (item.quantity % std);
                const agingDays = item.agingDays || 0;
                const agingInfo = getAgingInfo(agingDays, item.agingStatus);
                const rubberCap = checkRubberCap(item);

                return (
                  <tr
                    key={item.id}
                    className="hover:bg-slate-50 transition-colors"
                  >
                    {/* Safety Stock Badge */}
                    <td className="px-3.5 py-2.5">
                      {isLowStock ? (
                        <span className="inline-flex items-center space-x-1 px-2 py-0.5 rounded bg-rose-50 text-rose-700 font-extrabold border border-rose-200 text-[10px]">
                          <AlertTriangle className="w-3 h-3 text-rose-600 shrink-0" />
                          <span>{isEn ? `Low (-${gapToSafety})` : `ต่ำกว่าเกณฑ์ (ขาด ${gapToSafety})`}</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center space-x-1 px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 font-extrabold border border-emerald-200 text-[10px]">
                          <CheckCircle2 className="w-3 h-3 text-emerald-600 shrink-0" />
                          <span>{isEn ? 'Safe' : 'ปกติ (Safe)'}</span>
                        </span>
                      )}
                    </td>

                    {/* Model HE */}
                    <td className="px-3.5 py-2.5 font-mono font-bold text-slate-900">
                      <HighlightText text={item.modelHE} search={searchTerm} />
                    </td>

                    {/* Tool Name */}
                    <td className="px-3.5 py-2.5 font-medium text-slate-800">
                      <div>
                        <HighlightText text={item.partName} search={searchTerm} />
                      </div>
                      <div className="text-[10px] font-mono text-slate-400 truncate max-w-xs mt-0.5">
                        QR: <HighlightText text={item.qrCode} search={searchTerm} />
                      </div>
                    </td>

                    {/* Locator Code - Separated Rack & Level */}
                    <td className="px-3.5 py-2.5">
                      <div className="flex items-center space-x-1.5 flex-wrap gap-y-1">
                        <span className="px-2 py-0.5 rounded bg-blue-100 text-blue-900 font-extrabold text-[10px] border border-blue-200">
                          Rack <HighlightText text={`${item.zone}${item.bayNumber}`} search={searchTerm} />
                        </span>
                        <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-900 font-extrabold text-[10px] border border-amber-200">
                          {isEn ? 'Lvl' : 'ชั้น'} <HighlightText text={item.level} search={searchTerm} />
                        </span>
                      </div>
                      <div className="text-[10px] text-slate-400 font-mono mt-0.5">
                        <HighlightText text={item.locatorCode} search={searchTerm} />
                      </div>
                    </td>

                    {/* Actual Qty */}
                    <td className="px-3.5 py-2.5 text-right font-mono font-bold text-emerald-600">
                      {item.quantity.toLocaleString()} U
                    </td>

                    {/* Pallet Breakdown */}
                    <td className="px-3.5 py-2.5 text-center">
                      <span className="font-mono text-[11px] font-extrabold text-blue-900 px-2 py-0.5 bg-blue-50 border border-blue-200 rounded">
                        {fullP} P {loose > 0 ? `+ ${loose}` : ''}
                      </span>
                    </td>

                    {/* Safety Stock Threshold */}
                    <td className="px-3.5 py-2.5 text-right font-mono font-bold text-slate-600">
                      {safetyThreshold.toLocaleString()} U
                    </td>

                    {/* Aging Days Badge & Rubber Cap Requirement */}
                    <td className="px-3.5 py-2.5 text-center">
                      <div className="flex flex-col items-center justify-center gap-1">
                        {/* 5-Level Badge */}
                        <span
                          className={`inline-flex items-center space-x-1 px-2 py-0.5 rounded font-black text-[10px] border shadow-2xs ${agingInfo.badgeBg}`}
                        >
                          {agingInfo.level === 'EXPIRED' ? (
                            <Flame className="w-3 h-3 text-rose-600 animate-pulse" />
                          ) : agingInfo.level === 'DUE_TODAY' ? (
                            <AlertCircle className="w-3 h-3 text-red-600 animate-bounce" />
                          ) : agingInfo.level === 'URGENT' || agingInfo.level === 'WARNING' ? (
                            <Clock className="w-3 h-3 text-amber-600" />
                          ) : (
                            <Check className="w-3 h-3 text-emerald-600" />
                          )}
                          <span>{agingDays} {isEn ? 'd' : 'วัน'} ({agingInfo.label})</span>
                        </span>

                        {/* Rubber Cap Alert Badge if required */}
                        {rubberCap.required && (
                          <span
                            className="inline-flex items-center space-x-0.5 px-1.5 py-0.5 rounded text-[9px] font-bold bg-indigo-100 text-indigo-800 border border-indigo-200"
                            title={rubberCap.reason}
                          >
                            <Wrench className="w-2.5 h-2.5 text-indigo-600 mr-0.5" />
                            <span>{isEn ? 'Rubber Cap' : 'ใส่จุกยาง'}</span>
                          </span>
                        )}
                      </div>
                    </td>

                    {/* Line */}
                    <td className="px-3.5 py-2.5 text-center">
                      <span className="px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 font-bold text-[10px] border border-indigo-200">
                        Line <HighlightText text={item.useLine} search={searchTerm} />
                      </span>
                    </td>

                    {/* Actions */}
                    <td className="px-3.5 py-2.5 text-center">
                      <div className="flex items-center justify-center space-x-1.5">
                        <button
                          onClick={() => onOpenScanForLevel(item.zone, item.bayNumber, item.level, 'IN', item.locatorCode, item.palletPosition, item)}
                          className="px-2 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs inline-flex items-center space-x-1 shadow-sm transition-all active:scale-95"
                          title={isEn ? 'Restock / Receive IN' : 'เติมสินค้าเพิ่ม'}
                        >
                          <ArrowDownRight className="w-3.5 h-3.5" />
                          <span>{isEn ? 'IN' : 'เติม'}</span>
                        </button>

                        {onEditItem && (
                          <button
                            type="button"
                            onClick={() => onEditItem(item)}
                            className="px-2 py-1 rounded-lg bg-amber-500 hover:bg-amber-600 text-white font-bold text-xs inline-flex items-center space-x-1 shadow-sm transition-all active:scale-95"
                            title={isEn ? 'Edit received stock details' : 'แก้ไขข้อมูลเดิม'}
                          >
                            <Pencil className="w-3.5 h-3.5" />
                            <span>{isEn ? 'Edit' : 'แก้ไข'}</span>
                          </button>
                        )}
                        
                        {item.protectionMethod === 'VINYL_WRAPPING' && onOpenVinylAction && (
                           <button
                             onClick={() => onOpenVinylAction(item)}
                             className="px-2 py-1 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-bold text-xs inline-flex items-center space-x-1 shadow-sm transition-all active:scale-95"
                             title={isEn ? 'Manage Vinyl Wrapping (Renew / Report NG)' : 'จัดการ Vinyl Wrapping (ต่ออายุ / อัปเดตสถานะ NG)'}
                           >
                             <Flame className="w-3.5 h-3.5" />
                           </button>
                        )}



                        <button
                          onClick={() => {
                            if (onQuickPickItem) {
                              onQuickPickItem(item);
                            } else {
                              onOpenScanForLevel(item.zone, item.bayNumber, item.level, 'OUT', item.locatorCode, item.palletPosition, item);
                            }
                          }}
                          className="px-2 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 font-bold text-xs border border-slate-300 inline-flex items-center space-x-1 shadow-sm transition-all active:scale-95"
                          title={onQuickPickItem ? (isEn ? 'Quick FIFO Pick' : 'เบิกจ่ายด่วน (FIFO Pick)') : (isEn ? 'Pick OUT' : 'เบิกออก')}
                        >
                          <ArrowUpRight className="w-3.5 h-3.5 text-blue-600" />
                          <span>{isEn ? 'OUT' : 'เบิก'}</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })
            ) : (
              <tr>
                <td colSpan={10} className="py-8 text-center text-slate-500 font-medium">
                  {isEn ? 'No inventory items match your search criteria' : 'ไม่พบวัตถุดิบตรงกับเงื่อนไขการค้นหา'}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {/* Footer Tip */}
      <div className="pt-2 text-[11px] text-slate-500 flex items-center space-x-2">
        <Sparkles className="w-4 h-4 text-blue-600 shrink-0" />
        <span>
          {isEn
            ? '💡 Click any column header (such as Aging Days, Qty, or Model HE) to toggle ascending or descending sort.'
            : '💡 คุณสามารถคลิกที่หัวตารางทุกคอลัมน์ (เช่น วันเฝ้าระวัง, ยอดคงเหลือ, หรือ รหัส Model) เพื่อสลับการเรียงลำดับจากน้อยไปมาก หรือมากไปน้อยได้อย่างอิสระ'}
        </span>
      </div>
    </div>
  );
};

