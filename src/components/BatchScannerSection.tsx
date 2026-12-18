import React, { useMemo, useState } from 'react';
import {
  InventoryItem,
  MasterDataItem,
  MovementType,
  TargetUseLineMaster,
  UseLineMaster,
} from '../types';
import {
  autoPairEmptyDestinations,
  BATCH_ZONE_AREAS,
  canAddSlotToSelection,
  enumerateSlotsForZone,
  SelectedLocatorSlot,
  ZoneAreaKey,
} from '../utils/multiLocatorHelper';
import { checkOutboundQuarantineBlock } from '../utils/movementTransaction';
import { evaluatePalletCapacity } from '../utils/inventoryConsistency';
import {
  AlertCircle,
  ArrowRight,
  ArrowRightLeft,
  Box,
  Calendar,
  Check,
  CheckSquare,
  ChevronDown,
  ChevronUp,
  Grid,
  Layers,
  Lock,
  MapPin,
  Plus,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import { useTranslation } from '../i18n/i18nContext';
import { openDatePickerOnClick } from '../utils/datePickerHelper';

export interface BatchSlotRow {
  slot: SelectedLocatorSlot;
  qty: number;
  targetSlot: SelectedLocatorSlot | null;
}

interface BatchScannerSectionProps {
  type: MovementType;
  modelHE: string;
  matchedMasterPart?: MasterDataItem;
  hasMasterCapacity: boolean;
  stdQtyPerPallet: number;
  setStdQtyPerPallet: (v: number) => void;
  useLine: string;
  setUseLine: (v: string) => void;
  useLines: UseLineMaster[];
  outLineOptions: (UseLineMaster | TargetUseLineMaster)[];
  manualDate: string;
  setManualDate: (v: string) => void;
  onSetDateToToday: () => void;
  productionDate: string;
  setProductionDate: (v: string) => void;
  remark: string;
  setRemark: (v: string) => void;
  existingItems: InventoryItem[];
  batchRows: BatchSlotRow[];
  setBatchRows: React.Dispatch<React.SetStateAction<BatchSlotRow[]>>;
  batchDefaultQty: number;
  setBatchDefaultQty: (v: number) => void;
  pickerArea: ZoneAreaKey;
  setPickerArea: (a: ZoneAreaKey) => void;
  pickerZoneId: string;
  setPickerZoneId: (z: string) => void;
  pickerSubFilter: number;
  setPickerSubFilter: (n: number) => void;
  transferArea: ZoneAreaKey;
  setTransferArea: (a: ZoneAreaKey) => void;
  transferZoneId: string;
  setTransferZoneId: (z: string) => void;
  transferSubFilter: number;
  setTransferSubFilter: (n: number) => void;
  hasAttemptedSubmit: boolean;
  onSelectModelForBatch: (model: string) => void;
  availableModels: { modelHE: string; partName: string; stdQty: number; useLine?: string }[];
  onClearError: () => void;
}

export const BatchScannerSection: React.FC<BatchScannerSectionProps> = ({
  type,
  modelHE,
  matchedMasterPart,
  hasMasterCapacity,
  stdQtyPerPallet,
  setStdQtyPerPallet,
  useLine,
  setUseLine,
  useLines,
  outLineOptions,
  manualDate,
  setManualDate,
  onSetDateToToday,
  productionDate,
  setProductionDate,
  remark,
  setRemark,
  existingItems,
  batchRows,
  setBatchRows,
  batchDefaultQty,
  setBatchDefaultQty,
  pickerArea,
  setPickerArea,
  pickerZoneId,
  setPickerZoneId,
  pickerSubFilter,
  setPickerSubFilter,
  transferArea,
  setTransferArea,
  transferZoneId,
  setTransferZoneId,
  transferSubFilter,
  setTransferSubFilter,
  hasAttemptedSubmit,
  onSelectModelForBatch,
  availableModels,
  onClearError,
}) => {
  const { language } = useTranslation();
  const isEn = language === 'en';
  const [isPickerOpen, setIsPickerOpen] = useState<boolean>(batchRows.length === 0);
  const [pickerFeedback, setPickerFeedback] = useState<string | null>(null);
  const [modelInputOpen, setModelInputOpen] = useState<boolean>(false);

  const selectedLocatorSet = useMemo(
    () => new Set(batchRows.map((r) => r.slot.locatorCode.toUpperCase())),
    [batchRows]
  );

  // Enumerate slots in the picker view
  const pickerSlots = useMemo(() => {
    const opts =
      pickerArea === 'A5_TENT'
        ? { a5Group: pickerSubFilter || 1 }
        : pickerArea === 'A4_RACK' || pickerArea === 'CY3_RACK'
        ? { rackBay: pickerSubFilter || 1 }
        : undefined;
    return enumerateSlotsForZone(pickerArea, pickerZoneId, existingItems, opts);
  }, [pickerArea, pickerZoneId, pickerSubFilter, existingItems]);

  // Empty pool for Transfer destination zone
  const transferPoolInfo = useMemo(() => {
    const opts =
      transferArea === 'A5_TENT'
        ? { a5Group: transferSubFilter || 1 }
        : transferArea === 'A4_RACK' || transferArea === 'CY3_RACK'
        ? { rackBay: transferSubFilter || 1 }
        : undefined;
    return autoPairEmptyDestinations(
      batchRows.map((r) => r.slot),
      transferArea,
      transferZoneId,
      existingItems,
      opts
    );
  }, [batchRows, transferArea, transferZoneId, transferSubFilter, existingItems]);

  // Count duplicate targets in Transfer
  const targetCountMap = useMemo(() => {
    const map = new Map<string, number>();
    batchRows.forEach((r) => {
      if (r.targetSlot) {
        const code = r.targetSlot.locatorCode.toUpperCase();
        map.set(code, (map.get(code) || 0) + 1);
      }
    });
    return map;
  }, [batchRows]);

  const totalBatchQty = useMemo(
    () => batchRows.reduce((sum, r) => sum + (Number(r.qty) || 0), 0),
    [batchRows]
  );

  const subFilterOptions = useMemo(() => {
    if (pickerArea === 'A5_TENT') {
      return [1, 2, 3, 4, 5, 6, 7].map((g) => ({
        value: g,
        label: isEn ? `Group 0${g}` : `กลุ่ม 0${g}`,
      }));
    }
    if (pickerArea === 'A4_RACK') {
      const maxBays = ['B', 'C', 'D', 'E', 'F'].includes(pickerZoneId) ? 12 : 5;
      return Array.from({ length: maxBays }, (_, i) => ({
        value: i + 1,
        label: `Bay ${String(i + 1).padStart(2, '0')}`,
      }));
    }
    if (pickerArea === 'CY3_RACK') {
      const maxBays = pickerZoneId === 'CY3-B' || pickerZoneId === 'CY3-C' ? 23 : 25;
      return Array.from({ length: maxBays }, (_, i) => ({
        value: i + 1,
        label: `Bay ${String(i + 1).padStart(2, '0')}`,
      }));
    }
    return [];
  }, [pickerArea, pickerZoneId, isEn]);

  const transferSubFilterOptions = useMemo(() => {
    if (transferArea === 'A5_TENT') {
      return [1, 2, 3, 4, 5, 6, 7].map((g) => ({
        value: g,
        label: isEn ? `Group 0${g}` : `กลุ่ม 0${g}`,
      }));
    }
    if (transferArea === 'A4_RACK') {
      const maxBays = ['B', 'C', 'D', 'E', 'F'].includes(transferZoneId) ? 12 : 5;
      return Array.from({ length: maxBays }, (_, i) => ({
        value: i + 1,
        label: `Bay ${String(i + 1).padStart(2, '0')}`,
      }));
    }
    if (transferArea === 'CY3_RACK') {
      const maxBays = transferZoneId === 'CY3-B' || transferZoneId === 'CY3-C' ? 23 : 25;
      return Array.from({ length: maxBays }, (_, i) => ({
        value: i + 1,
        label: `Bay ${String(i + 1).padStart(2, '0')}`,
      }));
    }
    return [];
  }, [transferArea, transferZoneId, isEn]);

  const handleToggleSlotFromPicker = (slot: SelectedLocatorSlot) => {
    onClearError();
    setPickerFeedback(null);

    const code = slot.locatorCode.toUpperCase();
    if (selectedLocatorSet.has(code)) {
      setBatchRows((prev) => prev.filter((r) => r.slot.locatorCode.toUpperCase() !== code));
      return;
    }

    if (type === 'IN' && slot.item) {
      setPickerFeedback(
        isEn
          ? `${slot.shortLabel} already has stock. Batch IN selects empty slots.`
          : `ช่อง ${slot.shortLabel} มีสินค้าอยู่แล้ว (โหมดรับเข้าแบบกลุ่มเลือกได้เฉพาะช่องว่าง)`
      );
      return;
    }

    if ((type === 'OUT' || type === 'TRANSFER') && !slot.item) {
      setPickerFeedback(
        isEn
          ? `${slot.shortLabel} is empty.`
          : `ช่อง ${slot.shortLabel} เป็นช่องว่าง ไม่มีพาเลทให้ทำรายการ`
      );
      return;
    }

    const currentSlots = batchRows.map((r) => r.slot);
    const check = canAddSlotToSelection(currentSlots, slot, isEn);
    if (!check.allowed) {
      setPickerFeedback(check.reason || 'ไม่สามารถเลือกพิกัดนี้ร่วมกันได้');
      return;
    }

    // If modelHE is already locked/chosen in OUT/TRANSFER, enforce match
    if ((type === 'OUT' || type === 'TRANSFER') && modelHE.trim() && slot.item) {
      if (slot.item.modelHE.trim().toUpperCase() !== modelHE.trim().toUpperCase()) {
        setPickerFeedback(
          isEn
            ? `Slot ${slot.shortLabel} holds ${slot.item.modelHE}, not ${modelHE.trim().toUpperCase()}.`
            : `ช่อง ${slot.shortLabel} เป็นรหัส ${slot.item.modelHE} ไม่ตรงกับกลุ่ม (${modelHE.trim().toUpperCase()})`
        );
        return;
      }
    }

    // Auto-adopt model if this is the first occupied slot picked (keep Target Use Line blank in OUT mode)
    if ((type === 'OUT' || type === 'TRANSFER') && batchRows.length === 0 && slot.item) {
      onSelectModelForBatch(slot.item.modelHE);
    }

    const defaultRowQty =
      type === 'IN'
        ? batchDefaultQty > 0
          ? batchDefaultQty
          : stdQtyPerPallet > 0
          ? stdQtyPerPallet
          : 0
        : slot.item?.quantity || 0;

    setBatchRows((prev) => [...prev, { slot, qty: defaultRowQty, targetSlot: null }]);
  };

  const handleQuickFillGroup = () => {
    onClearError();
    setPickerFeedback(null);

    if (type === 'IN') {
      const emptySlots = pickerSlots.filter((s) => !s.item && !selectedLocatorSet.has(s.locatorCode.toUpperCase()));
      if (emptySlots.length === 0) {
        setPickerFeedback(isEn ? 'No unselected empty slots in this view.' : 'ไม่มีช่องว่างที่ยังไม่ได้เลือกในกลุ่มนี้');
        return;
      }
      const qtyVal = batchDefaultQty > 0 ? batchDefaultQty : stdQtyPerPallet > 0 ? stdQtyPerPallet : 0;
      setBatchRows((prev) => [
        ...prev,
        ...emptySlots.map((slot) => ({ slot, qty: qtyVal, targetSlot: null })),
      ]);
      return;
    }

    // OUT or TRANSFER: select all occupied slots matching active model (or first occupied model found)
    const activeModel =
      modelHE.trim().toUpperCase() ||
      batchRows[0]?.slot.item?.modelHE?.trim().toUpperCase() ||
      pickerSlots.find((s) => s.item)?.item?.modelHE?.trim().toUpperCase() ||
      '';

    if (!activeModel) {
      setPickerFeedback(isEn ? 'No pallets found in this group.' : 'ไม่พบพาเลทที่มีสินค้าในกลุ่มนี้');
      return;
    }

    const matchingSlots = pickerSlots.filter(
      (s) =>
        s.item &&
        s.item.modelHE.trim().toUpperCase() === activeModel &&
        !selectedLocatorSet.has(s.locatorCode.toUpperCase())
    );
    if (matchingSlots.length === 0) {
      setPickerFeedback(
        isEn
          ? `No more pallets of ${activeModel} in this view.`
          : `ไม่พบพาเลทของรหัส ${activeModel} เพิ่มเติมในกลุ่มนี้`
      );
      return;
    }
    if (!modelHE.trim()) {
      onSelectModelForBatch(activeModel);
    }
    setBatchRows((prev) => [
      ...prev,
      ...matchingSlots.map((slot) => ({ slot, qty: slot.item?.quantity || 0, targetSlot: null })),
    ]);
  };

  const handleApplyDefaultQtyToAll = (overrideVal?: number) => {
    const val = typeof overrideVal === 'number' ? overrideVal : batchDefaultQty;
    if (!Number.isFinite(val) || val <= 0) return;
    onClearError();
    setBatchRows((prev) => prev.map((row) => ({ ...row, qty: val })));
  };

  const handleAutoPairDestinations = (
    areaOverride?: ZoneAreaKey,
    zoneOverride?: string,
    subOverride?: number
  ) => {
    const effArea = areaOverride || transferArea;
    const effZone = zoneOverride || transferZoneId;
    const effSub = subOverride ?? transferSubFilter;
    const opts =
      effArea === 'A5_TENT'
        ? { a5Group: effSub || 1 }
        : effArea === 'A4_RACK' || effArea === 'CY3_RACK'
        ? { rackBay: effSub || 1 }
        : undefined;

    const { pairedTargets } = autoPairEmptyDestinations(
      batchRows.map((r) => r.slot),
      effArea,
      effZone,
      existingItems,
      opts
    );

    setBatchRows((prev) =>
      prev.map((row, idx) => ({
        ...row,
        targetSlot: pairedTargets[idx] || null,
      }))
    );
    onClearError();
  };

  const filteredModelSuggestions = useMemo(() => {
    const q = modelHE.trim().toUpperCase();
    if (!q) return availableModels.slice(0, 10);
    return availableModels
      .filter((m) => m.modelHE.toUpperCase().includes(q) || m.partName.toUpperCase().includes(q))
      .slice(0, 12);
  }, [availableModels, modelHE]);

  return (
    <div className="space-y-2.5">
      {/* 1. SHARED PART NO & MASTER AUTO-FILL */}
      <div
        className={`bg-slate-50 dark:bg-slate-950/70 p-2.5 rounded-xl border relative ${
          type === 'IN' && hasAttemptedSubmit && !modelHE.trim()
            ? 'border-rose-400 dark:border-rose-500/70'
            : 'border-slate-200 dark:border-slate-800'
        }`}
      >
        <div className="flex items-center justify-between mb-1">
          <label className="font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1 text-[11px]">
            <Box className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-400" />
            <span>
              {isEn
                ? 'Shared Part No. (Single Model for entire batch):'
                : 'รหัสสินค้าประจำกลุ่ม (Parts No. เดียวกันทั้งกลุ่ม):'}
            </span>
            {type === 'IN' && <span className="text-rose-500 font-black">*</span>}
          </label>
          {matchedMasterPart?.partName && (
            <span className="text-[10px] text-cyan-700 dark:text-cyan-300 font-bold truncate max-w-[210px]">
              {matchedMasterPart.partName}
            </span>
          )}
        </div>

        <div className="relative">
          <input
            type="text"
            value={modelHE}
            readOnly={type !== 'IN'}
            disabled={type !== 'IN'}
            onFocus={() => {
              if (type === 'IN') setModelInputOpen(true);
            }}
            onChange={(e) => {
              if (type !== 'IN') return;
              const val = e.target.value.toUpperCase();
              onSelectModelForBatch(val);
              setModelInputOpen(true);
            }}
            placeholder={
              type === 'IN'
                ? '-- เลือก/พิมพ์รหัสสินค้า (ดึงความจุ + ไลน์ผลิตอัตโนมัติ) --'
                : '-- ล็อกตามรหัสสินค้าของพาเลทที่เลือก --'
            }
            className={`w-full h-8 bg-white dark:bg-slate-900 border rounded-lg pl-2.5 pr-8 font-mono font-black text-xs text-cyan-700 dark:text-cyan-300 focus:outline-none ${
              type !== 'IN'
                ? 'opacity-80 cursor-not-allowed border-slate-200 dark:border-slate-800'
                : 'border-slate-300 dark:border-slate-700 focus:border-cyan-500'
            }`}
          />
          {type === 'IN' && (
            <button
              type="button"
              onClick={() => setModelInputOpen((v) => !v)}
              className="absolute right-2 top-1/2 -translate-y-1/2 text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
            >
              <ChevronDown className={`w-3.5 h-3.5 transition-transform ${modelInputOpen ? 'rotate-180' : ''}`} />
            </button>
          )}

          {modelInputOpen && type === 'IN' && (
            <div className="absolute left-0 right-0 top-full mt-1 bg-white dark:bg-slate-900 border border-cyan-300 dark:border-cyan-500/50 rounded-xl shadow-2xl z-40 max-h-40 overflow-y-auto p-1 space-y-1">
              {filteredModelSuggestions.map((m, idx) => (
                <button
                  key={`${m.modelHE}-${idx}`}
                  type="button"
                  onClick={() => {
                    onSelectModelForBatch(m.modelHE);
                    setModelInputOpen(false);
                  }}
                  className="w-full text-left p-1.5 rounded-lg bg-slate-50 dark:bg-slate-950/70 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-800 text-xs flex items-center justify-between"
                >
                  <div className="truncate mr-2">
                    <span className="font-mono font-black text-slate-900 dark:text-white">{m.modelHE}</span>
                    {m.partName && (
                      <span className="text-[10px] text-slate-500 dark:text-slate-400 ml-1.5">
                        {m.partName} {m.useLine ? `(${m.useLine})` : ''}
                      </span>
                    )}
                  </div>
                  <span className="px-1.5 py-0.5 rounded bg-cyan-50 dark:bg-cyan-500/15 text-cyan-700 dark:text-cyan-300 font-mono font-bold text-[10px] shrink-0">
                    {m.stdQty} ชิ้น/PL
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* 2. BUILT-IN MULTI-LOCATOR SLOT PICKER (COLLAPSIBLE) */}
      <div className="bg-slate-50 dark:bg-slate-950/70 rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
        <div className="px-2.5 py-2 flex flex-wrap items-center justify-between gap-2 bg-slate-100/70 dark:bg-slate-900/80 border-b border-slate-200 dark:border-slate-800">
          <button
            type="button"
            onClick={() => setIsPickerOpen((v) => !v)}
            className="flex items-center gap-1.5 text-[11px] font-black text-slate-800 dark:text-slate-100"
          >
            <Grid className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
            <span>
              {isEn
                ? `Selected Locators (${batchRows.length} slots)`
                : `เลือกพิกัดในกลุ่ม (เลือกแล้ว ${batchRows.length} พิกัด)`}
            </span>
            {isPickerOpen ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
          </button>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setIsPickerOpen((v) => !v)}
              className="px-2 py-0.5 rounded-lg bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-[10px] font-bold text-slate-700 dark:text-slate-200 hover:border-emerald-500"
            >
              {isPickerOpen ? (isEn ? 'Hide Grid' : 'ซ่อนแผงเลือกช่อง') : (isEn ? '+ Add / Edit Slots' : '+ เพิ่ม/แก้พิกัดในกลุ่ม')}
            </button>
            {batchRows.length > 0 && (
              <button
                type="button"
                onClick={() => setBatchRows([])}
                className="px-2 py-0.5 rounded-lg bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-500/40 text-[10px] font-bold text-rose-700 dark:text-rose-300"
              >
                {isEn ? 'Clear All' : 'ล้างทั้งหมด'}
              </button>
            )}
          </div>
        </div>

        {isPickerOpen && (
          <div className="p-2.5 space-y-2 border-b border-slate-200 dark:border-slate-800">
            {/* Area / Zone / Sub-filter controls */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5">
              <select
                value={pickerArea}
                onChange={(e) => {
                  const nextArea = e.target.value as ZoneAreaKey;
                  setPickerArea(nextArea);
                  const meta = BATCH_ZONE_AREAS.find((a) => a.key === nextArea);
                  if (meta && meta.zones.length > 0) setPickerZoneId(meta.zones[0].id);
                  setPickerSubFilter(1);
                }}
                className="h-7.5 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg px-2 text-[11px] font-bold text-slate-800 dark:text-slate-100"
              >
                {BATCH_ZONE_AREAS.map((a) => (
                  <option key={a.key} value={a.key}>
                    {isEn ? a.labelEn : a.labelTh}
                  </option>
                ))}
              </select>

              <select
                value={pickerZoneId}
                onChange={(e) => {
                  setPickerZoneId(e.target.value);
                  setPickerSubFilter(1);
                }}
                className="h-7.5 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg px-2 text-[11px] font-bold font-mono text-slate-800 dark:text-slate-100"
              >
                {(BATCH_ZONE_AREAS.find((a) => a.key === pickerArea)?.zones || []).map((z) => (
                  <option key={z.id} value={z.id}>
                    {isEn ? z.labelEn : z.labelTh}
                  </option>
                ))}
              </select>

              <div className="flex items-center gap-1">
                {subFilterOptions.length > 0 && (
                  <select
                    value={pickerSubFilter}
                    onChange={(e) => setPickerSubFilter(Number(e.target.value))}
                    className="flex-1 h-7.5 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg px-2 text-[11px] font-bold font-mono text-slate-800 dark:text-slate-100"
                  >
                    {subFilterOptions.map((o) => (
                      <option key={o.value} value={o.value}>
                        {o.label}
                      </option>
                    ))}
                  </select>
                )}

                <button
                  type="button"
                  onClick={handleQuickFillGroup}
                  className="h-7.5 px-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[10.5px] font-black whitespace-nowrap shrink-0 flex items-center gap-1 shadow-xs"
                >
                  <CheckSquare className="w-3 h-3" />
                  <span>
                    {type === 'IN'
                      ? (isEn ? 'Select All Empty' : 'เลือกว่างทั้งหมด')
                      : (isEn ? 'Select Same Model' : 'เลือก Model นี้ทั้งหมด')}
                  </span>
                </button>
              </div>
            </div>

            {pickerFeedback && (
              <div className="px-2 py-1 rounded bg-amber-50 dark:bg-amber-950/60 border border-amber-300 dark:border-amber-500/40 text-amber-800 dark:text-amber-200 text-[10.5px] font-bold">
                ⚠️ {pickerFeedback}
              </div>
            )}

            {/* Slot grid */}
            <div className="grid grid-cols-4 sm:grid-cols-8 gap-1 max-h-36 overflow-y-auto p-1 bg-white dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-800">
              {pickerSlots.map((slot) => {
                const isSelected = selectedLocatorSet.has(slot.locatorCode.toUpperCase());
                const isOccupied = Boolean(slot.item);
                const disabledByMode = (type === 'IN' && isOccupied) || (type !== 'IN' && !isOccupied);
                return (
                  <button
                    key={slot.locatorCode}
                    type="button"
                    onClick={() => handleToggleSlotFromPicker(slot)}
                    className={`px-1.5 py-1 rounded border text-left transition-all font-mono text-[9.5px] leading-tight flex flex-col justify-between min-h-[38px] ${
                      isSelected
                        ? 'bg-emerald-600 border-emerald-400 text-white ring-2 ring-emerald-300 font-black shadow-sm'
                        : disabledByMode
                        ? 'bg-slate-100 dark:bg-slate-950/60 border-slate-200 dark:border-slate-800/80 text-slate-400 dark:text-slate-600 opacity-60'
                        : isOccupied
                        ? 'bg-blue-50 dark:bg-blue-950/50 border-blue-300 dark:border-blue-500/50 text-blue-900 dark:text-blue-200 hover:border-emerald-400'
                        : 'bg-white dark:bg-slate-950 border-dashed border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:border-emerald-500 hover:bg-emerald-50/40'
                    }`}
                    title={`${slot.locatorCode}${slot.item ? ` | ${slot.item.modelHE} (${slot.item.quantity} pcs)` : ' (Empty)'}`}
                  >
                    <div className="flex items-center justify-between w-full">
                      <span className="font-black truncate">{slot.shortLabel.replace(/^[A-Z0-9]+-/, '')}</span>
                      {isSelected && <Check className="w-2.5 h-2.5 shrink-0" />}
                    </div>
                    <span className="truncate text-[8.5px] opacity-90">
                      {slot.item ? `${slot.item.modelHE.slice(0, 6)} · ${slot.item.quantity}` : (isEn ? 'Free' : 'ว่าง')}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* 3. INBOUND DEFAULT QTY & CAPACITY BAR (IN MODE) */}
        {type === 'IN' && (
          <div className="p-2.5 border-b border-slate-200 dark:border-slate-800 bg-emerald-50/40 dark:bg-emerald-950/15 space-y-2">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {/* Default Qty per Pallet + Apply All */}
              <div>
                <label className="block text-[10px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                  {isEn ? 'Default Qty per Pallet (Apply All):' : 'ยอดต่อพาเลทตั้งต้น (ใส่เท่ากันทุกช่อง):'}{' '}
                  <span className="text-rose-500">*</span>
                </label>
                <div className="flex items-center gap-1">
                  <input
                    type="number"
                    min="1"
                    value={batchDefaultQty > 0 ? batchDefaultQty : ''}
                    onChange={(e) => {
                      const val = e.target.value === '' ? 0 : Math.max(0, Number(e.target.value));
                      setBatchDefaultQty(val);
                      if (val > 0) {
                        setBatchRows((prev) => prev.map((r) => ({ ...r, qty: val })));
                      }
                      onClearError();
                    }}
                    placeholder={isEn ? 'e.g. 50 pcs/pallet' : 'เช่น 50 ชิ้น/พาเลท...'}
                    className="flex-1 h-8 bg-white dark:bg-slate-900 border border-emerald-400 dark:border-emerald-500/50 rounded-lg px-2 text-center font-mono tabular-nums font-black text-sm text-emerald-700 dark:text-emerald-300 focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => handleApplyDefaultQtyToAll()}
                    className="h-8 px-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-[10.5px] font-black whitespace-nowrap shrink-0"
                  >
                    {isEn ? 'Apply All' : 'ใส่ทุกช่อง'}
                  </button>
                </div>
              </div>

              {/* Pallet Std Capacity */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-[10px] font-bold text-slate-700 dark:text-slate-300">
                    {isEn ? 'Std Pallet Capacity:' : 'ความจุมาตรฐาน/พาเลท:'}{' '}
                    {!hasMasterCapacity && <span className="text-rose-500">*</span>}
                  </label>
                  {hasMasterCapacity && (
                    <span className="text-[9.5px] font-mono font-bold text-cyan-700 dark:text-cyan-300">
                      Master: {matchedMasterPart?.stdQtyPerPallet}
                    </span>
                  )}
                </div>
                <input
                  type="number"
                  min="1"
                  value={stdQtyPerPallet > 0 ? stdQtyPerPallet : ''}
                  onChange={(e) => {
                    const val = e.target.value === '' ? 0 : Math.max(0, Number(e.target.value));
                    setStdQtyPerPallet(val);
                    onClearError();
                  }}
                  placeholder={hasMasterCapacity ? 'ความจุมาตรฐาน...' : 'ไม่มีใน Master (บังคับกรอก)...'}
                  className={`w-full h-8 bg-white dark:bg-slate-900 border rounded-lg px-2 text-center font-mono tabular-nums font-black text-sm text-cyan-700 dark:text-cyan-300 focus:outline-none ${
                    hasAttemptedSubmit && (!Number.isFinite(stdQtyPerPallet) || stdQtyPerPallet <= 0)
                      ? 'border-rose-500 ring-1 ring-rose-500'
                      : 'border-cyan-400 dark:border-cyan-500/50'
                  }`}
                />
              </div>
            </div>
          </div>
        )}

        {/* 4. TRANSFER AUTO-MAPPER BAR (TRANSFER MODE) */}
        {type === 'TRANSFER' && (
          <div className="p-2.5 border-b border-slate-200 dark:border-slate-800 bg-purple-50/50 dark:bg-purple-950/20 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-black text-purple-800 dark:text-purple-200 flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5 text-purple-600 dark:text-purple-400" />
                <span>
                  {isEn
                    ? 'Batch Destination Zone (Auto 1:1 Empty Slot Pairing):'
                    : 'เลือกโซน/แถวปลายทาง (จับคู่ช่องว่าง 1:1 อัตโนมัติ):'}
                </span>
              </span>
              <span className="font-mono text-[10px] font-bold text-purple-700 dark:text-purple-300">
                {isEn
                  ? `Available Empty: ${transferPoolInfo.emptyPool.length}`
                  : `ช่องว่างที่พบ: ${transferPoolInfo.emptyPool.length} ช่อง`}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-4 gap-1.5">
              <select
                value={transferArea}
                onChange={(e) => {
                  const nextArea = e.target.value as ZoneAreaKey;
                  setTransferArea(nextArea);
                  const meta = BATCH_ZONE_AREAS.find((a) => a.key === nextArea);
                  const nextZone = meta?.zones[0]?.id || 'R1';
                  setTransferZoneId(nextZone);
                  setTransferSubFilter(1);
                  handleAutoPairDestinations(nextArea, nextZone, 1);
                }}
                className="h-7.5 bg-white dark:bg-slate-900 border border-purple-300 dark:border-purple-500/50 rounded-lg px-2 text-[11px] font-bold text-slate-800 dark:text-slate-100"
              >
                {BATCH_ZONE_AREAS.map((a) => (
                  <option key={a.key} value={a.key}>
                    {isEn ? a.labelEn : a.labelTh}
                  </option>
                ))}
              </select>

              <select
                value={transferZoneId}
                onChange={(e) => {
                  const nextZ = e.target.value;
                  setTransferZoneId(nextZ);
                  setTransferSubFilter(1);
                  handleAutoPairDestinations(transferArea, nextZ, 1);
                }}
                className="h-7.5 bg-white dark:bg-slate-900 border border-purple-300 dark:border-purple-500/50 rounded-lg px-2 text-[11px] font-bold font-mono text-slate-800 dark:text-slate-100"
              >
                {(BATCH_ZONE_AREAS.find((a) => a.key === transferArea)?.zones || []).map((z) => (
                  <option key={z.id} value={z.id}>
                    {isEn ? z.labelEn : z.labelTh}
                  </option>
                ))}
              </select>

              {transferSubFilterOptions.length > 0 && (
                <select
                  value={transferSubFilter}
                  onChange={(e) => {
                    const nextSub = Number(e.target.value);
                    setTransferSubFilter(nextSub);
                    handleAutoPairDestinations(transferArea, transferZoneId, nextSub);
                  }}
                  className="h-7.5 bg-white dark:bg-slate-900 border border-purple-300 dark:border-purple-500/50 rounded-lg px-2 text-[11px] font-bold font-mono text-slate-800 dark:text-slate-100"
                >
                  {transferSubFilterOptions.map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </select>
              )}

              <button
                type="button"
                onClick={() => handleAutoPairDestinations()}
                className="h-7.5 px-2.5 rounded-lg bg-purple-600 hover:bg-purple-500 text-white text-[10.5px] font-black flex items-center justify-center gap-1 whitespace-nowrap"
              >
                <RefreshCw className="w-3 h-3" />
                <span>{isEn ? 'Auto-Pair 1:1' : 'จับคู่ 1:1 อัตโนมัติ'}</span>
              </button>
            </div>
          </div>
        )}

        {/* 5. SELECTED SLOTS TABLE (PER-SLOT QTY + TRANSFER PAIR + LIVE TOTAL) */}
        <div className="p-2.5 space-y-1.5">
          {batchRows.length === 0 ? (
            <div className="py-5 text-center text-slate-500 dark:text-slate-400 text-xs font-semibold">
              {isEn
                ? 'No locators selected yet. Pick slots from the grid above.'
                : 'ยังไม่ได้เลือกพิกัดในกลุ่ม กรุณาเลือกพิกัดจากตารางด้านบนหรือกด "เลือกว่างทั้งหมด"'}
            </div>
          ) : (
            <div className="max-h-52 overflow-y-auto rounded-lg border border-slate-200 dark:border-slate-800 divide-y divide-slate-200 dark:divide-slate-800 bg-white dark:bg-slate-900">
              {batchRows.map((row, idx) => {
                const srcItem = row.slot.item;
                const qCheck =
                  type === 'OUT' && srcItem
                    ? checkOutboundQuarantineBlock(srcItem, language as 'th' | 'en')
                    : { blocked: false };
                const isOverMax =
                  (type === 'OUT' || type === 'TRANSFER') && srcItem && row.qty > srcItem.quantity;
                const isDupTarget =
                  type === 'TRANSFER' &&
                  row.targetSlot &&
                  (targetCountMap.get(row.targetSlot.locatorCode.toUpperCase()) || 0) > 1;
                const missingTarget = type === 'TRANSFER' && !row.targetSlot;
                const evalCap = stdQtyPerPallet > 0 ? stdQtyPerPallet : 80;
                const rowCap = type === 'IN' ? evaluatePalletCapacity(row.qty || 0, evalCap) : null;

                return (
                  <div
                    key={row.slot.locatorCode}
                    className={`px-2 py-1.5 flex flex-wrap items-center justify-between gap-2 text-xs ${
                      qCheck.blocked || isDupTarget || isOverMax || (hasAttemptedSubmit && (row.qty <= 0 || missingTarget))
                        ? 'bg-rose-50/80 dark:bg-rose-950/30'
                        : ''
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="w-5 h-5 rounded bg-slate-100 dark:bg-slate-800 text-[10px] font-mono font-black text-slate-600 dark:text-slate-300 flex items-center justify-center shrink-0">
                        {idx + 1}
                      </span>
                      <div className="min-w-0">
                        <div className="font-mono font-black text-xs text-slate-900 dark:text-white truncate">
                          {row.slot.locatorCode}
                        </div>
                        <div className="text-[10px] font-mono text-slate-500 dark:text-slate-400">
                          {srcItem
                            ? `${srcItem.modelHE} • คงเหลือ ${srcItem.quantity.toLocaleString()} ชิ้น`
                            : isEn
                            ? 'Empty slot (Ready)'
                            : 'ช่องว่างพร้อมรับเข้า'}
                          {qCheck.blocked && (
                            <span className="ml-1.5 text-rose-600 dark:text-rose-400 font-black">
                              ⛔ HOLD
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 ml-auto shrink-0 flex-wrap">
                      {/* Transfer target dropdown */}
                      {type === 'TRANSFER' && (
                        <div className="flex items-center gap-1">
                          <ArrowRight className="w-3.5 h-3.5 text-purple-500 shrink-0" />
                          <select
                            value={row.targetSlot?.locatorCode || ''}
                            onChange={(e) => {
                              const code = e.target.value;
                              const picked =
                                transferPoolInfo.emptyPool.find(
                                  (p) => p.locatorCode.toUpperCase() === code.toUpperCase()
                                ) || null;
                              setBatchRows((prev) =>
                                prev.map((r, rIdx) =>
                                  rIdx === idx ? { ...r, targetSlot: picked } : r
                                )
                              );
                              onClearError();
                            }}
                            className={`h-7 bg-white dark:bg-slate-950 border rounded px-1.5 font-mono text-[10.5px] font-bold max-w-[165px] ${
                              isDupTarget || (hasAttemptedSubmit && missingTarget)
                                ? 'border-rose-500 text-rose-700 dark:text-rose-300 ring-1 ring-rose-400'
                                : 'border-purple-300 dark:border-purple-500/50 text-purple-800 dark:text-purple-200'
                            }`}
                          >
                            <option value="">
                              {isEn ? '-- Select Empty Target --' : '-- เลือกพิกัดปลายทาง --'}
                            </option>
                            {row.targetSlot &&
                              !transferPoolInfo.emptyPool.some(
                                (p) => p.locatorCode.toUpperCase() === row.targetSlot!.locatorCode.toUpperCase()
                              ) && (
                                <option value={row.targetSlot.locatorCode}>
                                  {row.targetSlot.locatorCode}
                                </option>
                              )}
                            {transferPoolInfo.emptyPool.map((p) => (
                              <option key={p.locatorCode} value={p.locatorCode}>
                                {p.shortLabel} ({p.locatorCode})
                              </option>
                            ))}
                          </select>
                        </div>
                      )}

                      {/* Editable Qty Input */}
                      <div className="flex items-center gap-1">
                        <input
                          type="number"
                          min="1"
                          max={type !== 'IN' && srcItem ? srcItem.quantity : undefined}
                          value={row.qty > 0 ? row.qty : ''}
                          onChange={(e) => {
                            const val = e.target.value === '' ? 0 : Math.max(0, Number(e.target.value));
                            setBatchRows((prev) =>
                              prev.map((r, rIdx) => (rIdx === idx ? { ...r, qty: val } : r))
                            );
                            onClearError();
                          }}
                          placeholder="0"
                          className={`w-20 h-7 bg-white dark:bg-slate-950 border rounded text-center font-mono tabular-nums font-black text-xs focus:outline-none ${
                            isOverMax || (hasAttemptedSubmit && row.qty <= 0)
                              ? 'border-rose-500 text-rose-700 dark:text-rose-300 ring-1 ring-rose-400'
                              : 'border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white focus:border-emerald-500'
                          }`}
                        />
                        <span className="text-[10px] font-bold text-slate-500 dark:text-slate-400">
                          ชิ้น
                        </span>
                      </div>

                      {rowCap && (
                        <span
                          className={`hidden sm:inline-block px-1.5 py-0.5 rounded text-[9px] font-mono font-bold border ${rowCap.badgeColor}`}
                        >
                          {rowCap.capacityPercent}%
                        </span>
                      )}

                      <button
                        type="button"
                        onClick={() =>
                          setBatchRows((prev) => prev.filter((_, rIdx) => rIdx !== idx))
                        }
                        className="p-1 rounded text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/50 transition-colors"
                        title={isEn ? 'Remove slot' : 'ลบช่องนี้ออกจากกลุ่ม'}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Live Batch Summary Bar */}
          <div className="px-2.5 py-1.5 rounded-lg bg-slate-900 dark:bg-slate-950 text-white flex items-center justify-between text-xs font-mono tabular-nums">
            <span className="font-bold text-slate-300">
              {isEn ? 'Batch Total Summary:' : 'สรุปยอดรวมทั้งกลุ่ม:'}
            </span>
            <span className="font-black text-emerald-400">
              {batchRows.length} {isEn ? 'Pallets' : 'พาเลท'} &bull;{' '}
              {totalBatchQty.toLocaleString()} {isEn ? 'pcs' : 'ชิ้น'}
            </span>
          </div>
        </div>
      </div>

      {/* 6. SHARED LINE / DATES / REMARK */}
      {type !== 'TRANSFER' ? (
        <div className="bg-slate-50 dark:bg-slate-950/70 p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 space-y-2">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            <div>
              <div className="flex items-center justify-between gap-2 mb-1">
                <label className="block text-[10px] font-bold text-slate-700 dark:text-slate-300">
                  {type === 'IN' ? 'ไลน์ที่ผลิต (Production Line):' : 'ไลน์ที่นำไปใช้ (Target Use Line):'}{' '}
                  <span className="text-rose-500">*</span>
                </label>
                {useLine ? (
                  <span className="text-[10px] font-mono font-bold text-amber-700 dark:text-amber-300 bg-amber-100 dark:bg-amber-500/20 px-1.5 py-0.2 rounded border border-amber-300 dark:border-amber-500/40">
                    เลือก: {useLine}
                  </span>
                ) : (
                  <span className="text-[10px] font-bold text-rose-600 dark:text-rose-400">
                    ยังไม่เลือก
                  </span>
                )}
              </div>
              <select
                value={useLine}
                onChange={(e) => {
                  setUseLine(e.target.value);
                  onClearError();
                }}
                className={`w-full h-8 bg-white dark:bg-slate-900 border rounded-lg px-2.5 text-xs font-bold font-mono focus:outline-none ${
                  hasAttemptedSubmit && !useLine.trim()
                    ? 'border-rose-500 bg-rose-50 dark:bg-rose-950/30 ring-1 ring-rose-500 text-rose-700 dark:text-rose-200'
                    : type === 'OUT'
                    ? 'border-orange-400 dark:border-orange-500/50 text-orange-700 dark:text-orange-300'
                    : 'border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white'
                }`}
              >
                <option value="">
                  {type === 'IN' ? '-- เลือกไลน์ที่ผลิต --' : '-- เลือกไลน์ที่นำไปใช้ --'}
                </option>
                {(type === 'IN' ? useLines : outLineOptions).map((line) => (
                  <option key={line.id} value={line.id}>
                    {line.name} ({line.id})
                  </option>
                ))}
              </select>
              {hasAttemptedSubmit && !useLine.trim() && (
                <p className="text-[10px] font-bold text-rose-600 dark:text-rose-400 mt-1 flex items-center gap-1">
                  <AlertCircle className="w-3 h-3 shrink-0" />
                  <span>{type === 'OUT' ? 'กรุณาเลือกไลน์ที่นำไปใช้' : 'กรุณาเลือกไลน์ที่ผลิต'}</span>
                </p>
              )}
            </div>

            <div>
              <div className="flex items-center justify-between text-[10px] text-slate-600 dark:text-slate-400 mb-1">
                <span className="font-bold">
                  {type === 'IN'
                    ? 'วันที่รับเข้าจริง (Inbound Date):'
                    : 'วันที่เบิกออก (OUT Date — ล็อกอัตโนมัติ):'}
                </span>
                {type === 'IN' && (
                  <button
                    type="button"
                    onClick={onSetDateToToday}
                    className="text-[9.5px] text-amber-600 dark:text-amber-400 hover:underline font-bold"
                  >
                    วันนี้
                  </button>
                )}
              </div>
              <input
                type="date"
                value={manualDate}
                readOnly={type === 'OUT'}
                disabled={type === 'OUT'}
                onClick={openDatePickerOnClick}
                onChange={(e) => {
                  if (type === 'OUT') return;
                  setManualDate(e.target.value);
                }}
                className={`w-full h-8 rounded-lg px-2 font-mono text-xs border focus:outline-none ${
                  type === 'OUT'
                    ? 'bg-slate-100 dark:bg-slate-900/70 border-slate-200 dark:border-slate-800 text-slate-500 cursor-not-allowed'
                    : 'bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white cursor-pointer'
                }`}
              />
            </div>
          </div>

          {type === 'IN' && (
            <div className="pt-1.5 border-t border-slate-200 dark:border-slate-800">
              <label className="block text-[10px] text-slate-600 dark:text-slate-400 font-bold mb-1">
                วันที่ผลิต (Production Date): <span className="text-rose-500">*</span>
              </label>
              <input
                type="date"
                value={productionDate}
                onClick={openDatePickerOnClick}
                onChange={(e) => {
                  setProductionDate(e.target.value);
                  onClearError();
                }}
                className={`w-full h-7.5 bg-white dark:bg-slate-900 border rounded px-2 font-mono text-xs text-slate-900 dark:text-white focus:outline-none cursor-pointer ${
                  hasAttemptedSubmit && !productionDate.trim()
                    ? 'border-rose-500 ring-1 ring-rose-500'
                    : 'border-slate-300 dark:border-slate-700'
                }`}
              />
            </div>
          )}
        </div>
      ) : (
        <div className="bg-slate-50 dark:bg-slate-950/70 p-2.5 rounded-xl border border-slate-200 dark:border-slate-800 space-y-1">
          <div className="flex items-center justify-between text-[10px] text-slate-600 dark:text-slate-400">
            <span className="font-bold">วันที่ย้ายพิกัด (Transfer Date):</span>
            <button
              type="button"
              onClick={onSetDateToToday}
              className="text-[9.5px] text-amber-600 dark:text-amber-400 hover:underline font-bold"
            >
              วันนี้
            </button>
          </div>
          <input
            type="date"
            value={manualDate}
            onClick={openDatePickerOnClick}
            onChange={(e) => setManualDate(e.target.value)}
            className="w-full h-7.5 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded px-2 font-mono text-xs text-slate-900 dark:text-white cursor-pointer"
          />
        </div>
      )}

      {/* Shared Remark */}
      <input
        type="text"
        value={remark}
        onChange={(e) => setRemark(e.target.value)}
        placeholder="หมายเหตุสำหรับทั้งกลุ่ม (จะถูกบันทึกลงประวัติทุกพิกัดในกลุ่มนี้)..."
        className="w-full h-7.5 bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800 rounded px-2.5 text-[11px] text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none"
      />
    </div>
  );
};
