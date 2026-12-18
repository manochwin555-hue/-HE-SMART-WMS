import React from 'react';
import { SelectedLocatorSlot } from '../../utils/multiLocatorHelper';
import {
  ArrowDownRight,
  ArrowRightLeft,
  ArrowUpRight,
  CheckSquare,
  Layers,
  Trash2,
  X,
} from 'lucide-react';
import { useTranslation } from '../../i18n/i18nContext';
import { MovementType } from '../../types';

interface MultiSelectActionDockProps {
  isActive: boolean;
  selectedSlots: SelectedLocatorSlot[];
  onRemoveSlot: (locatorCode: string) => void;
  onClearSelection: () => void;
  onExitMultiSelect: () => void;
  onTriggerBatchAction: (mode: MovementType) => void;
  errorMessage?: string | null;
}

export const MultiSelectActionDock: React.FC<MultiSelectActionDockProps> = ({
  isActive,
  selectedSlots,
  onRemoveSlot,
  onClearSelection,
  onExitMultiSelect,
  onTriggerBatchAction,
  errorMessage,
}) => {
  const { language } = useTranslation();
  const isEn = language === 'en';

  if (!isActive && selectedSlots.length === 0) return null;

  const hasOccupied = selectedSlots.some((s) => Boolean(s.item));
  const sharedModel = selectedSlots.find((s) => s.item)?.item?.modelHE || '';
  const totalSelectedQty = selectedSlots.reduce((sum, s) => sum + (s.item?.quantity || 0), 0);

  return (
    <div className="fixed bottom-2.5 sm:bottom-3 left-1/2 -translate-x-1/2 z-40 w-[calc(100vw-16px)] max-w-4xl px-1 sm:px-2 pointer-events-none">
      <div className="pointer-events-auto bg-white dark:bg-slate-900 border-2 border-emerald-500/80 dark:border-emerald-400/70 rounded-2xl shadow-2xl px-2.5 py-2 sm:px-3 sm:py-2.5 flex flex-col gap-1.5 sm:gap-2 max-h-[42dvh] overflow-y-auto">
        {errorMessage && (
          <div className="px-2.5 py-1.5 rounded-lg bg-rose-50 dark:bg-rose-950/70 border border-rose-300 dark:border-rose-500/50 text-rose-700 dark:text-rose-200 text-xs font-bold flex items-center justify-between gap-2">
            <span>⚠️ {errorMessage}</span>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2">
          {/* Left summary */}
          <div className="flex items-center gap-2 min-w-0 flex-wrap">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-emerald-600 text-white text-xs font-black shadow-xs whitespace-nowrap shrink-0">
              <CheckSquare className="w-3.5 h-3.5" />
              <span className="font-mono tabular-nums">
                {selectedSlots.length} {isEn ? 'Slots' : 'พิกัด'}
              </span>
            </span>

            {selectedSlots.length === 0 ? (
              <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                {isEn
                  ? 'Click slots on the 2D/3D map or use Row quick-select buttons'
                  : 'คลิกเลือกช่องบนผัง 2D/3D ต่อเนื่อง หรือกดปุ่มเลือกทั้งแถว/ทั้งเสา'}
              </span>
            ) : hasOccupied ? (
              <div className="flex items-center gap-1.5 flex-wrap text-xs">
                <span className="px-2 py-0.5 rounded-lg bg-blue-50 dark:bg-blue-950/70 border border-blue-200 dark:border-blue-500/40 font-mono font-black text-blue-700 dark:text-blue-200">
                  {sharedModel}
                </span>
                <span className="font-mono tabular-nums font-bold text-slate-700 dark:text-slate-200">
                  {isEn ? `Total ${totalSelectedQty.toLocaleString()} pcs` : `รวม ${totalSelectedQty.toLocaleString()} ชิ้น`}
                </span>
              </div>
            ) : (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-500/40 text-xs font-bold text-emerald-700 dark:text-emerald-300">
                <Layers className="w-3.5 h-3.5" />
                <span>{isEn ? 'Empty Slots Ready for Batch IN' : 'ช่องว่างพร้อมรับเข้าแบบกลุ่ม'}</span>
              </span>
            )}

            {/* Selected locator chips (max 5 visible) */}
            {selectedSlots.length > 0 && (
              <div className="hidden md:flex items-center gap-1 flex-wrap">
                {selectedSlots.slice(0, 4).map((slot) => (
                  <span
                    key={slot.locatorCode}
                    className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 font-mono text-[10px] font-bold text-slate-800 dark:text-slate-200"
                  >
                    <span>{slot.shortLabel}</span>
                    <button
                      type="button"
                      onClick={() => onRemoveSlot(slot.locatorCode)}
                      className="text-slate-400 hover:text-rose-500 transition-colors"
                      title={isEn ? 'Remove slot' : 'เอาพิกัดนี้ออก'}
                    >
                      <X className="w-2.5 h-2.5" />
                    </button>
                  </span>
                ))}
                {selectedSlots.length > 4 && (
                  <span className="px-1.5 py-0.5 rounded bg-slate-200 dark:bg-slate-800 font-mono text-[10px] font-black text-slate-600 dark:text-slate-300">
                    +{selectedSlots.length - 4}
                  </span>
                )}
              </div>
            )}
          </div>

          {/* Right action buttons */}
          <div className="flex items-center gap-1.5 shrink-0 flex-wrap">
            {selectedSlots.length > 0 && !hasOccupied && (
              <button
                type="button"
                onClick={() => onTriggerBatchAction('IN')}
                className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-black text-xs flex items-center gap-1 shadow-sm whitespace-nowrap shrink-0 active:scale-95 transition-all"
              >
                <ArrowDownRight className="w-3.5 h-3.5" />
                <span>{isEn ? `Batch IN (${selectedSlots.length})` : `รับเข้าแบบกลุ่ม (${selectedSlots.length})`}</span>
              </button>
            )}

            {selectedSlots.length > 0 && hasOccupied && (
              <>
                <button
                  type="button"
                  onClick={() => onTriggerBatchAction('OUT')}
                  className="px-3 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-black text-xs flex items-center gap-1 shadow-sm whitespace-nowrap shrink-0 active:scale-95 transition-all"
                >
                  <ArrowUpRight className="w-3.5 h-3.5" />
                  <span>{isEn ? `Batch OUT (${selectedSlots.length})` : `เบิกออกแบบกลุ่ม (${selectedSlots.length})`}</span>
                </button>
                <button
                  type="button"
                  onClick={() => onTriggerBatchAction('TRANSFER')}
                  className="px-3 py-1.5 rounded-xl bg-purple-600 hover:bg-purple-500 text-white font-black text-xs flex items-center gap-1 shadow-sm whitespace-nowrap shrink-0 active:scale-95 transition-all"
                >
                  <ArrowRightLeft className="w-3.5 h-3.5" />
                  <span>{isEn ? `Batch Transfer (${selectedSlots.length})` : `ย้ายแบบกลุ่ม (${selectedSlots.length})`}</span>
                </button>
              </>
            )}

            {selectedSlots.length > 0 && (
              <button
                type="button"
                onClick={onClearSelection}
                className="px-2.5 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 font-bold text-xs flex items-center gap-1 border border-slate-300 dark:border-slate-700 whitespace-nowrap shrink-0"
                title={isEn ? 'Clear selection' : 'ล้างที่เลือก'}
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>{isEn ? 'Clear' : 'ล้าง'}</span>
              </button>
            )}

            <button
              type="button"
              onClick={onExitMultiSelect}
              className="px-2.5 py-1.5 rounded-xl bg-slate-200 hover:bg-slate-300 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 font-bold text-xs flex items-center gap-1 whitespace-nowrap shrink-0"
            >
              <X className="w-3.5 h-3.5" />
              <span>{isEn ? 'Exit' : 'ออก'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
