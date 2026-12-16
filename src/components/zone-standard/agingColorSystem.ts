import { InventoryItem } from '../../types';

export type AgingCategory = 'EMPTY' | 'NORMAL' | 'WARNING' | 'URGENT' | 'EXPIRED';

/**
 * Standard Aging Days Configuration:
 * - EMPTY: No item present (#1E293B)
 * - NORMAL: 0 - 21 days (Blue/Green)
 * - WARNING: 22 - 24 days (Yellow)
 * - URGENT: 25 - 27 days (Orange)
 * - EXPIRED: 28+ days / Due today (Red)
 */
export const getAgingCategory = (item?: InventoryItem | null): AgingCategory => {
  if (!item) return 'EMPTY';
  const days = item.agingDays ?? 0;
  if (days <= 21) return 'NORMAL';
  if (days <= 24) return 'WARNING';
  if (days <= 27) return 'URGENT';
  return 'EXPIRED';
};

export interface AgingStyleConfig {
  bgClass: string;
  textClass: string;
  borderClass: string;
  hoverClass: string;
  ringClass: string;
  hexColor: string;
  label: string;
  daysRange: string;
}

export const AGING_STYLES: Record<AgingCategory, AgingStyleConfig> = {
  EMPTY: {
    bgClass: 'bg-slate-100 dark:bg-[#0B1017]',
    textClass: 'text-slate-500 dark:text-[#667085]',
    borderClass: 'border-slate-300 dark:border-[#273244]',
    hoverClass: 'hover:bg-slate-200 dark:hover:bg-[#111823] hover:border-slate-400 dark:hover:border-[#384860]',
    ringClass: 'ring-slate-300 dark:ring-[#273244]',
    hexColor: '#0B1017',
    label: 'พื้นที่ว่าง (Empty)',
    daysRange: 'ไม่มีสินค้า'
  },
  NORMAL: {
    bgClass: 'bg-[#EAF4FF]',
    textClass: 'text-[#0F172A] font-bold',
    borderClass: 'border-[#60A5FA]',
    hoverClass: 'hover:bg-[#D4E8FF] hover:border-[#3B82F6]',
    ringClass: 'ring-[#60A5FA]',
    hexColor: '#EAF4FF',
    label: 'ปกติ (NORMAL)',
    daysRange: '0 - 21 วัน'
  },
  WARNING: {
    bgClass: 'bg-[#FFF4CC]',
    textClass: 'text-[#7C4A03] font-black',
    borderClass: 'border-[#F59E0B]',
    hoverClass: 'hover:bg-[#FFE999] hover:border-[#D97706]',
    ringClass: 'ring-[#F59E0B]',
    hexColor: '#FFF4CC',
    label: 'เฝ้าระวัง',
    daysRange: '22 - 24 วัน'
  },
  URGENT: {
    bgClass: 'bg-[#FFF4CC]',
    textClass: 'text-[#7C4A03] font-black',
    borderClass: 'border-[#F59E0B]',
    hoverClass: 'hover:bg-[#FFE999] hover:border-[#D97706]',
    ringClass: 'ring-[#F59E0B]',
    hexColor: '#FFF4CC',
    label: 'เร่งด่วน (URGENT)',
    daysRange: '25 - 27 วัน'
  },
  EXPIRED: {
    bgClass: 'bg-[#D9043E]',
    textClass: 'text-white font-black',
    borderClass: 'border-[#FF1744]',
    hoverClass: 'hover:bg-[#B50333] hover:border-[#FF5277]',
    ringClass: 'ring-[#FF1744]',
    hexColor: '#D9043E',
    label: 'เกินกำหนด (EXPIRED)',
    daysRange: '> 28 วัน'
  }
};

export const getAgingStyles = (isEn = false): Record<AgingCategory, AgingStyleConfig> =>
  isEn
    ? {
        ...AGING_STYLES,
        EMPTY: { ...AGING_STYLES.EMPTY, label: 'Empty', daysRange: 'No Item' },
        NORMAL: { ...AGING_STYLES.NORMAL, label: 'Normal', daysRange: '0 - 21 Days' },
        WARNING: { ...AGING_STYLES.WARNING, label: 'Aging', daysRange: '22 - 24 Days' },
        URGENT: { ...AGING_STYLES.URGENT, label: 'Urgent', daysRange: '25 - 27 Days' },
        EXPIRED: { ...AGING_STYLES.EXPIRED, label: 'Expired', daysRange: '> 28 Days' },
      }
    : AGING_STYLES;

export const AGING_LEGEND_ITEMS: Array<{
  category: AgingCategory;
  label: string;
  daysRange: string;
  hexColor: string;
  badgeClass: string;
}> = [
  {
    category: 'EMPTY',
    label: 'ว่าง',
    daysRange: 'ไม่มีสินค้า',
    hexColor: '#0B1017',
    badgeClass: 'bg-slate-100 dark:bg-[#0B1017] text-slate-600 dark:text-[#667085] border border-slate-300 dark:border-[#273244]'
  },
  {
    category: 'NORMAL',
    label: 'ปกติ',
    daysRange: '0 - 21 วัน',
    hexColor: '#EAF4FF',
    badgeClass: 'bg-[#EAF4FF] text-[#0F172A] font-bold border border-[#60A5FA]'
  },
  {
    category: 'WARNING',
    label: 'เฝ้าระวัง',
    daysRange: '22 - 24 วัน',
    hexColor: '#FFF4CC',
    badgeClass: 'bg-[#FFF4CC] text-[#7C4A03] font-bold border border-[#F59E0B]'
  },
  {
    category: 'URGENT',
    label: 'เร่งด่วน',
    daysRange: '25 - 27 วัน',
    hexColor: '#FFF4CC',
    badgeClass: 'bg-[#FFF4CC] text-[#7C4A03] font-bold border border-[#F59E0B]'
  },
  {
    category: 'EXPIRED',
    label: 'เกินกำหนด',
    daysRange: '> 28 วัน',
    hexColor: '#D9043E',
    badgeClass: 'bg-[#D9043E] text-white font-bold border border-[#FF1744]'
  }
];

export const getAgingLegendItems = (isEn = false) =>
  isEn
    ? [
        { ...AGING_LEGEND_ITEMS[0], label: 'Empty', daysRange: 'No Item' },
        { ...AGING_LEGEND_ITEMS[1], label: 'Normal', daysRange: '0 - 21d' },
        { ...AGING_LEGEND_ITEMS[2], label: 'Aging', daysRange: '22 - 24d' },
        { ...AGING_LEGEND_ITEMS[3], label: 'Urgent', daysRange: '25 - 27d' },
        { ...AGING_LEGEND_ITEMS[4], label: 'Overdue', daysRange: '> 28d' },
      ]
    : AGING_LEGEND_ITEMS;
