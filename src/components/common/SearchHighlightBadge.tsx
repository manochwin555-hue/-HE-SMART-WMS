import React from 'react';
import { MapPin, Search } from 'lucide-react';
import { useTranslation } from '../../i18n/i18nContext';

/**
 * Floating corner pin badge for 2D / Elevation matched slots.
 */
export const SlotSearchPinBadge: React.FC<{ compact?: boolean }> = ({ compact = false }) => (
  <span
    aria-hidden="true"
    className={`pointer-events-none absolute -top-1.5 -right-1.5 z-30 flex items-center justify-center rounded-full bg-emerald-400 text-slate-950 shadow-[0_0_10px_rgba(52,211,153,0.95)] ring-2 ring-white animate-bounce ${
      compact ? 'w-3.5 h-3.5' : 'w-4 h-4 sm:w-4.5 sm:h-4.5'
    }`}
  >
    <MapPin className={compact ? 'w-2.5 h-2.5 stroke-[2.75]' : 'w-2.5 h-2.5 sm:w-3 sm:h-3 stroke-[2.75]'} />
  </span>
);

/**
 * Compact DOM HUD pill showing partial Part No. search match count in 3D / 2D zone views.
 */
export const SearchMatchCountBadge: React.FC<{
  query: string;
  slotCount: number;
  totalQty: number;
  className?: string;
}> = ({ query, slotCount, totalQty, className = '' }) => {
  const { language } = useTranslation();
  const isEn = language === 'en';
  if (!query || !query.trim()) return null;

  return (
    <div
      className={`pointer-events-none inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl border text-[11px] font-bold backdrop-blur-md shadow-sm dark:shadow-lg ${
        slotCount > 0
          ? 'bg-emerald-50 border-emerald-400 text-emerald-800 dark:bg-emerald-950/90 dark:border-emerald-400/80 dark:text-emerald-200 dark:shadow-[0_0_14px_rgba(16,185,129,0.35)]'
          : 'bg-white border-slate-300 text-slate-600 dark:bg-slate-900/90 dark:border-slate-700 dark:text-slate-400'
      } ${className}`}
    >
      <span
        className={`w-2 h-2 rounded-full shrink-0 ${
          slotCount > 0 ? 'bg-emerald-500 dark:bg-emerald-400 animate-ping' : 'bg-slate-400 dark:bg-slate-500'
        }`}
      />
      <Search className="w-3 h-3 shrink-0 text-emerald-600 dark:text-emerald-300" />
      <span className="font-mono text-slate-900 dark:text-white">&ldquo;{query.trim()}&rdquo;</span>
      <span className="text-slate-300 dark:text-white/30">|</span>
      {slotCount > 0 ? (
        <span className="font-mono tabular-nums text-emerald-700 dark:text-emerald-300 font-black">
          {isEn
            ? `${slotCount} slot${slotCount > 1 ? 's' : ''} · ${totalQty.toLocaleString()} pcs`
            : `พบ ${slotCount} ช่อง · ${totalQty.toLocaleString()} ชิ้น`}
        </span>
      ) : (
        <span className="text-slate-500 dark:text-slate-400 font-semibold">
          {isEn ? '0 matches in zone' : 'ไม่พบในโซนนี้'}
        </span>
      )}
    </div>
  );
};
