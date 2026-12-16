import { InventoryItem } from '../../types';

/**
 * Standard Centralized Design Color Tokens for Warehouse Pallets & Slots
 * Follows the HEX WMS LGETH Global Status Design System
 */
export const COLOR_TOKENS = {
  EMPTY: {
    bg: 'var(--status-empty-bg, #0B1017)',
    border: 'var(--status-empty-border, #273244)',
    text: 'var(--status-empty-text, #667085)',
    subtext: 'var(--text-muted, #586274)',
    glow: 'rgba(100, 116, 139, 0.25)',
    label: 'พื้นที่ว่าง',
    labelEn: 'Empty / Available',
    description: 'ช่องว่างจัดเก็บได้ทันที',
    descriptionEn: 'Available slot for immediate storage',
    hex: 'var(--status-empty-bg, #0B1017)',
  },
  OCCUPIED: {
    bg: '#EAF4FF',
    border: '#60A5FA',
    text: '#0F172A',
    subtext: '#334155',
    glow: 'rgba(96, 165, 250, 0.4)',
    label: 'จัดเก็บปกติ',
    labelEn: 'Occupied / Normal',
    description: 'หมุนเวียนตามแผน FIFO',
    descriptionEn: 'Normal FIFO rotation',
    hex: '#EAF4FF',
  },
  VINYL_NORMAL: {
    bg: '#EAF4FF',
    border: '#60A5FA',
    text: '#0F172A',
    subtext: '#334155',
    glow: 'rgba(96, 165, 250, 0.4)',
    label: 'ปกติ',
    labelEn: 'Normal',
    description: 'หมุนเวียนตามแผน FIFO',
    descriptionEn: 'Normal FIFO rotation',
    hex: '#EAF4FF',
  },
  AGING_WARNING: {
    bg: '#FFF4CC',
    border: '#F59E0B',
    text: '#7C4A03',
    subtext: '#B45309',
    glow: 'rgba(245, 158, 11, 0.4)',
    label: 'เฝ้าระวัง',
    labelEn: 'Aging',
    description: 'เตรียมแผนเบิกจ่ายล่วงหน้า',
    descriptionEn: 'Prepare early outbound plan',
    hex: '#FFF4CC',
  },
  URGENT: {
    bg: '#FFF0D6',
    border: '#F97316',
    text: '#9A3412',
    subtext: '#C2410C',
    glow: 'rgba(249, 115, 22, 0.4)',
    label: 'เร่งด่วน',
    labelEn: 'Urgent',
    description: 'เร่งเคลียร์เข้าไลน์ผลิต',
    descriptionEn: 'Urgent clearance to production line',
    hex: '#FFF0D6',
  },
  OVERDUE_CRITICAL: {
    bg: '#D9043E',
    border: '#FF1744',
    text: '#FFFFFF',
    subtext: '#FFE4E6',
    glow: 'rgba(217, 4, 62, 0.5)',
    label: 'วิกฤต / หมดอายุ',
    labelEn: 'Critical / Expired',
    description: 'ตรวจ Wrap/บังคับจุกยาง',
    descriptionEn: 'Check wrap & rubber cap',
    hex: '#D9043E',
  },
  EXPIRED: {
    bg: '#D9043E',
    border: '#FF1744',
    text: '#FFFFFF',
    subtext: '#FFE4E6',
    glow: 'rgba(217, 4, 62, 0.5)',
    label: 'เกินกำหนด (Expired)',
    labelEn: 'Expired',
    description: 'หมดอายุเกินเกณฑ์',
    descriptionEn: 'Expired beyond limit',
    hex: '#D9043E',
  },
  CONDITION_NG: {
    bg: '#D9043E',
    border: '#FF1744',
    text: '#FFFFFF',
    subtext: '#FFE4E6',
    glow: 'rgba(217, 4, 62, 0.5)',
    label: 'สภาพ NG',
    labelEn: 'Condition NG',
    description: 'ตรวจสอบสภาพความเสียหาย',
    descriptionEn: 'Inspect physical damage',
    hex: '#D9043E',
  },
  DATA_INCOMPLETE: {
    bg: '#6E40C9',
    border: '#8957E5',
    text: '#FFFFFF',
    subtext: '#E9D5FF',
    glow: 'rgba(110, 64, 201, 0.4)',
    label: 'ข้อมูลไม่ครบ',
    labelEn: 'Data Incomplete',
    description: 'ข้อมูล Part No หรือ Lot ไม่สมบูรณ์',
    descriptionEn: 'Incomplete Part No or Lot data',
    hex: '#6E40C9',
  },
  SEARCH_MATCH: {
    bg: '#065F46',
    border: '#34D399',
    ring: '#6EE7B7',
    text: '#ECFDF5',
    glow: 'rgba(52, 211, 153, 0.78)',
    label: 'เลือก / ผลการค้นหา',
    labelEn: 'Search Match / Selected',
    description: 'ตรงกับคำค้นหา (แสดงสีเด่น + ไอคอนลอย)',
    descriptionEn: 'Matches search query (highlighted with pin & glow)',
  },
} as const;

export type SlotStatusType = 
  | 'EMPTY' 
  | 'OCCUPIED' 
  | 'VINYL_NORMAL' 
  | 'AGING_WARNING' 
  | 'URGENT' 
  | 'OVERDUE_CRITICAL' 
  | 'EXPIRED' 
  | 'CONDITION_NG' 
  | 'DATA_INCOMPLETE' 
  | 'SEARCH_MATCH';

export interface SlotStatusResult {
  status: SlotStatusType;
  bgHex: string;
  borderHex: string;
  textColorHex: string;
  ringHex?: string;
  glowHex: string;
  label: string;
  isOccupied: boolean;
  isAging: boolean;
  isUrgent: boolean;
  isOverdue: boolean;
  isMatch: boolean;
}

/**
 * Universal evaluator for slot status and colors
 * Preserves underlying business status and overlays vibrant emerald standout highlight + glowing border when matched
 */
export function evaluateSlotStatus(
  item: InventoryItem | null | undefined,
  isSearchMatch = false,
  warningDaysThreshold = 14,
  criticalDaysThreshold = 28,
  language: 'th' | 'en' = 'th'
): SlotStatusResult {
  const isEn = language === 'en';
  let wMin = 22;
  let wMax = 24;
  let uMin = 25;
  let uMax = 27;
  let dueDay = 28;
  let cThresh = criticalDaysThreshold;

  try {
    const saved = localStorage.getItem('lge_wms_aging_config');
    if (saved) {
      const cfg = JSON.parse(saved);
      if (cfg.warningDaysMin !== undefined) wMin = cfg.warningDaysMin;
      if (cfg.warningDaysMax !== undefined) wMax = cfg.warningDaysMax;
      if (cfg.urgentDaysMin !== undefined) uMin = cfg.urgentDaysMin;
      if (cfg.urgentDaysMax !== undefined) uMax = cfg.urgentDaysMax;
      if (cfg.dueDay !== undefined) dueDay = cfg.dueDay;
      if (cfg.criticalDays !== undefined) cThresh = cfg.criticalDays;
    }
  } catch {
    // fallback
  }

  // 1. Determine underlying status
  let baseStatus: SlotStatusType = 'EMPTY';
  let bgHex: string = COLOR_TOKENS.EMPTY.bg;
  let borderHex: string = COLOR_TOKENS.EMPTY.border;
  let textColorHex: string = COLOR_TOKENS.EMPTY.text;
  let glowHex: string = COLOR_TOKENS.EMPTY.glow;
  let label: string = isEn ? COLOR_TOKENS.EMPTY.labelEn : COLOR_TOKENS.EMPTY.label;
  let isOccupied = false;
  let isAging = false;
  let isUrgent = false;
  let isOverdue = false;

  if (item) {
    isOccupied = true;
    const days = item.agingDays ?? 0;

    if (
      item.agingStatus === 'EXPIRED' ||
      item.agingStatus === 'CONDITION_NG' ||
      (item.wrappingCondition && ['TORN', 'LOOSE', 'WET', 'CONTAMINATED', 'OPEN'].includes(item.wrappingCondition)) ||
      item.agingStatus === 'OVERDUE' ||
      days > cThresh
    ) {
      baseStatus = item.agingStatus === 'EXPIRED' ? 'EXPIRED' : 'OVERDUE_CRITICAL';
      bgHex = COLOR_TOKENS.OVERDUE_CRITICAL.bg;
      borderHex = COLOR_TOKENS.OVERDUE_CRITICAL.border;
      textColorHex = COLOR_TOKENS.OVERDUE_CRITICAL.text;
      glowHex = COLOR_TOKENS.OVERDUE_CRITICAL.glow;
      label = isEn ? COLOR_TOKENS.OVERDUE_CRITICAL.labelEn : COLOR_TOKENS.OVERDUE_CRITICAL.label;
      isAging = true;
      isOverdue = true;
    } else if (item.agingStatus === 'DUE_TODAY' || days === dueDay) {
      baseStatus = 'OVERDUE_CRITICAL';
      bgHex = COLOR_TOKENS.OVERDUE_CRITICAL.bg;
      borderHex = COLOR_TOKENS.OVERDUE_CRITICAL.border;
      textColorHex = COLOR_TOKENS.OVERDUE_CRITICAL.text;
      glowHex = COLOR_TOKENS.OVERDUE_CRITICAL.glow;
      label = isEn ? `Due Today (Day ${dueDay})` : `ครบกำหนดวันนี้ (Day ${dueDay})`;
      isAging = true;
      isOverdue = true;
    } else if (item.agingStatus === 'URGENT' || (days >= uMin && days <= uMax)) {
      baseStatus = 'URGENT';
      bgHex = COLOR_TOKENS.URGENT.bg;
      borderHex = COLOR_TOKENS.URGENT.border;
      textColorHex = COLOR_TOKENS.URGENT.text;
      glowHex = COLOR_TOKENS.URGENT.glow;
      label = isEn ? COLOR_TOKENS.URGENT.labelEn : COLOR_TOKENS.URGENT.label;
      isAging = true;
      isUrgent = true;
    } else if (item.agingStatus === 'WARNING' || (days >= wMin && days <= wMax) || days > warningDaysThreshold) {
      baseStatus = 'AGING_WARNING';
      bgHex = COLOR_TOKENS.AGING_WARNING.bg;
      borderHex = COLOR_TOKENS.AGING_WARNING.border;
      textColorHex = COLOR_TOKENS.AGING_WARNING.text;
      glowHex = COLOR_TOKENS.AGING_WARNING.glow;
      label = isEn ? COLOR_TOKENS.AGING_WARNING.labelEn : COLOR_TOKENS.AGING_WARNING.label;
      isAging = true;
    } else if (item.agingStatus === 'DATA_INCOMPLETE') {
      baseStatus = 'DATA_INCOMPLETE';
      bgHex = COLOR_TOKENS.DATA_INCOMPLETE.bg;
      borderHex = COLOR_TOKENS.DATA_INCOMPLETE.border;
      textColorHex = COLOR_TOKENS.DATA_INCOMPLETE.text;
      glowHex = COLOR_TOKENS.DATA_INCOMPLETE.glow;
      label = isEn ? COLOR_TOKENS.DATA_INCOMPLETE.labelEn : COLOR_TOKENS.DATA_INCOMPLETE.label;
    } else {
      baseStatus = 'OCCUPIED';
      bgHex = COLOR_TOKENS.OCCUPIED.bg;
      borderHex = COLOR_TOKENS.OCCUPIED.border;
      textColorHex = COLOR_TOKENS.OCCUPIED.text;
      glowHex = COLOR_TOKENS.OCCUPIED.glow;
      label = isEn ? COLOR_TOKENS.OCCUPIED.labelEn : COLOR_TOKENS.OCCUPIED.label;
    }
  }

  // 2. Interaction state (Search Match / Selected): standout emerald fill on occupied slots + glowing border
  if (isSearchMatch) {
    return {
      status: baseStatus,
      bgHex: isOccupied ? COLOR_TOKENS.SEARCH_MATCH.bg : bgHex,
      borderHex: COLOR_TOKENS.SEARCH_MATCH.border,
      textColorHex: isOccupied ? COLOR_TOKENS.SEARCH_MATCH.text : textColorHex,
      ringHex: COLOR_TOKENS.SEARCH_MATCH.ring,
      glowHex: COLOR_TOKENS.SEARCH_MATCH.glow,
      label,
      isOccupied,
      isAging,
      isUrgent,
      isOverdue,
      isMatch: true,
    };
  }

  return {
    status: baseStatus,
    bgHex,
    borderHex,
    textColorHex,
    glowHex,
    label,
    isOccupied,
    isAging,
    isUrgent,
    isOverdue,
    isMatch: false,
  };
}
