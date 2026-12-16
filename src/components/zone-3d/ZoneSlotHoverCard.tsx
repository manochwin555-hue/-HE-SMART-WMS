import React from 'react';
import { InventoryItem } from '../../types';
import { useTranslation } from '../../i18n/i18nContext';

export interface ZoneSlotHoverData {
  zoneLabel: string;
  locator: string;
  positionLabel: string;
  statusMode: 'EMPTY' | 'OCCUPIED' | 'AGING' | 'OVERDUE';
  item?: InventoryItem;
}

interface ZoneSlotHoverCardProps {
  data: ZoneSlotHoverData;
}

const STATUS_STYLE_MAP: Record<
  ZoneSlotHoverData['statusMode'],
  {
    container: string;
    badge: string;
    labelTh: string;
    labelEn: string;
    dot: string;
  }
> = {
  EMPTY: {
    container: 'bg-white/95 border-emerald-300 shadow-slate-900/15 dark:bg-slate-900/95 dark:border-emerald-500/55 dark:shadow-emerald-950/40',
    badge: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-500/20 dark:text-emerald-300 dark:border-emerald-500/40',
    labelTh: 'ช่องว่าง (READY)',
    labelEn: 'EMPTY (READY)',
    dot: 'bg-emerald-500 dark:bg-emerald-400',
  },
  OCCUPIED: {
    container: 'bg-white/95 border-cyan-300 shadow-slate-900/15 dark:bg-slate-900/95 dark:border-cyan-500/55 dark:shadow-cyan-950/40',
    badge: 'bg-cyan-50 text-cyan-700 border-cyan-200 dark:bg-cyan-500/20 dark:text-cyan-300 dark:border-cyan-500/40',
    labelTh: 'มีสินค้า (STORED)',
    labelEn: 'OCCUPIED',
    dot: 'bg-cyan-500 dark:bg-cyan-400',
  },
  AGING: {
    container: 'bg-white/95 border-amber-300 shadow-slate-900/15 dark:bg-slate-900/95 dark:border-amber-500/60 dark:shadow-amber-950/40',
    badge: 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-500/20 dark:text-amber-300 dark:border-amber-500/40',
    labelTh: 'เฝ้าระวัง > 28 วัน',
    labelEn: 'AGING > 28 Days',
    dot: 'bg-amber-500 dark:bg-amber-400',
  },
  OVERDUE: {
    container: 'bg-white/95 border-rose-300 shadow-slate-900/15 dark:bg-slate-900/95 dark:border-rose-500/60 dark:shadow-rose-950/40',
    badge: 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-500/20 dark:text-rose-300 dark:border-rose-500/40',
    labelTh: 'เกินกำหนด > 45 วัน',
    labelEn: 'OVERDUE > 45 Days',
    dot: 'bg-rose-500 dark:bg-rose-400',
  },
};

export const ZoneSlotHoverCard: React.FC<ZoneSlotHoverCardProps> = ({ data }) => {
  const { language } = useTranslation();
  const isEn = language === 'en';
  const style = STATUS_STYLE_MAP[data.statusMode];
  const displayStatusLabel = isEn ? style.labelEn : style.labelTh;
  const item = data.item;

  // Suppress redundant partName such as "Part ADL74920904" when identical to modelHE
  const modelText = item ? (item.modelHE || item.partNumber || 'Unknown Model') : '';
  const rawPartName = item?.partName?.trim() || '';
  const isRedundantPartName =
    !rawPartName ||
    rawPartName.toLowerCase() === modelText.toLowerCase() ||
    rawPartName.toLowerCase() === `part ${modelText.toLowerCase()}`;

  return (
    <div
      className={`absolute bottom-4 left-4 z-30 w-80 max-w-[calc(100vw-2rem)] backdrop-blur-md border rounded-xl p-3.5 shadow-2xl text-xs pointer-events-none animate-fadeIn ${style.container}`}
    >
      {/* Row 1: Zone Name & Status Badge */}
      <div className="flex items-center justify-between gap-2 pb-2 mb-2 border-b border-slate-200 dark:border-slate-800">
        <div className="flex items-center gap-1.5 min-w-0">
          <span className={`w-2 h-2 rounded-full shrink-0 ${style.dot}`} />
          <span className="font-bold text-slate-800 dark:text-slate-200 truncate">{data.zoneLabel}</span>
        </div>
        <span
          className={`px-2 py-0.5 rounded-md text-[10px] font-mono font-bold border shrink-0 ${style.badge}`}
        >
          {displayStatusLabel}
        </span>
      </div>

      {/* Row 2: Canonical Locator & Concise Position */}
      <div className="mb-2">
        <div className="font-mono font-black text-sm text-amber-600 dark:text-amber-300 tracking-tight tabular-nums">
          {data.locator}
        </div>
        {data.positionLabel && (
          <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 mt-0.5 truncate">
            {data.positionLabel}
          </div>
        )}
      </div>

      {/* Row 3: Inventory Details or Empty Slot Notice */}
      {item ? (
        <div className="pt-2 border-t border-slate-200 dark:border-slate-800/80 space-y-1">
          <div className="font-mono font-bold text-slate-900 dark:text-white text-sm truncate">
            {modelText}
          </div>
          {!isRedundantPartName && (
            <div className="text-[11px] text-slate-600 dark:text-slate-300 truncate">{rawPartName}</div>
          )}
          <div className="flex items-center justify-between pt-1.5 text-[11px] font-mono tabular-nums text-slate-600 dark:text-slate-300">
            <span>
              {isEn ? 'Qty:' : 'จำนวน:'} <strong className="text-slate-900 dark:text-white font-bold">{item.quantity.toLocaleString()}</strong> EA
            </span>
            <span
              className={
                item.agingDays > 45
                  ? 'text-rose-600 dark:text-rose-400 font-bold'
                  : item.agingDays > 28
                  ? 'text-amber-600 dark:text-amber-400 font-bold'
                  : 'text-slate-600 dark:text-slate-300'
              }
            >
              {isEn ? 'Aging' : 'เฝ้าระวัง'}: {item.agingDays} {isEn ? 'd' : 'วัน'}
            </span>
          </div>
        </div>
      ) : (
        <div className="pt-2 border-t border-slate-200 dark:border-slate-800/80 text-[11px] text-emerald-700 dark:text-emerald-300/90 font-medium">
          {isEn ? 'Empty slot — ready to receive' : 'ตำแหน่งว่าง พร้อมรับเข้าสินค้า'}
        </div>
      )}

      {/* Row 4: Action Hint */}
      <div className="mt-2 pt-2 border-t border-slate-200 dark:border-slate-800/80 flex items-center justify-between text-[10px] text-slate-500 dark:text-slate-400">
        <span>{isEn ? 'Click once to manage' : 'คลิก 1 ครั้งเพื่อเปิดจัดการ'}</span>
        <span className="font-semibold text-slate-700 dark:text-slate-200">
          {item ? (isEn ? 'IN / OUT / Move' : 'รับเข้า / เบิกออก / ย้าย') : (isEn ? 'Receive (IN)' : 'บันทึกรับเข้า (IN)')}
        </span>
      </div>
    </div>
  );
};
