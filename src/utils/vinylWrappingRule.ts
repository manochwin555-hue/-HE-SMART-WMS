import { InventoryItem, AgingStatus, WrappingCondition, AgingThresholdConfig } from '../types';

// ============================================================================
// Types & Interfaces
// ============================================================================

export interface VinylWrappingInput {
  startDate: string | Date; // วันที่เริ่มจัดเก็บ (ป้องกันการรีเซ็ตเมื่อห่อใหม่)
  currentCondition: string; // สถานะปัจจุบัน เช่น 'OK', 'NG', 'CONDITION_NG'
  location: string;         // พื้นที่จัดเก็บ เช่น 'CY3', 'A5 Tent', 'A2', 'A4 Rack'
}

export interface VinylWrappingOutput {
  agingDays: number;
  agingStatus: AgingStatus;
  requiresRubberCap: boolean; // คำแนะนำการใส่จุกยาง (Rubber Cap)
  recommendation: string;     // ข้อความแนะนำการจัดการ
}

export interface VinylStatusResult {
  agingStartDate?: string;
  dueDate?: string;
  ageDays: number;
  remainingDays: number;
  agingStatus: AgingStatus;
  holdStatus: boolean;
  holdReason?: string;
}

// ============================================================================
// Timezone Helpers (Asia/Bangkok)
// ============================================================================

/**
 * ฟังก์ชันดึงค่าวันที่ในเขตเวลา Asia/Bangkok
 * (ใช้ป้องกันปัญหา Timezone Mismatch ระหว่าง Client และ Server)
 */
export function getBangkokDate(date: string | Date = new Date()): Date {
  if (typeof date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(date.trim())) {
    return parseDateStringAsUTC(date.trim());
  }
  const parsed = date instanceof Date ? date : new Date(date);
  if (isNaN(parsed.getTime())) {
    return parseDateStringAsUTC(getBangkokDateString(new Date()));
  }
  return parseDateStringAsUTC(getBangkokDateString(parsed));
}

/**
 * Helper แปลงวันที่เป็น String (YYYY-MM-DD) ในโซน Asia/Bangkok
 */
export function getBangkokDateString(date: Date = new Date()): string {
  const safeDate = date instanceof Date && !isNaN(date.getTime()) ? date : new Date();
  const formatter = new Intl.DateTimeFormat('en-CA', { 
    timeZone: 'Asia/Bangkok',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  });
  return formatter.format(safeDate);
}

/**
 * Helper to parse a YYYY-MM-DD string as a UTC midnight date to calculate calendar days exactly.
 */
function parseDateStringAsUTC(dateStr: string): Date {
  // Append T00:00:00Z to ensure it parses as exact UTC midnight
  return new Date(`${dateStr}T00:00:00Z`);
}

// ============================================================================
// Core Logic: Vinyl Wrapping & Rubber Cap Rules
// ============================================================================

/**
 * ฟังก์ชันประเมินสถานะ Aging และคำแนะนำเรื่อง Rubber Cap ตามเงื่อนไขพื้นที่จัดเก็บ
 */
export function evaluateVinylWrappingRule(
  input: VinylWrappingInput,
  config?: Partial<AgingThresholdConfig>,
  language: 'th' | 'en' = 'th',
  currentDate: Date | string = new Date()
): VinylWrappingOutput {
  const isEn = language === 'en';
  const { startDate, currentCondition, location } = input;

  const normalMax = config?.safeDaysMax ?? 21;
  const warningMin = config?.warningDaysMin ?? 22;
  const warningMax = config?.warningDaysMax ?? 24;
  const urgentMin = config?.urgentDaysMin ?? 25;
  const urgentMax = config?.urgentDaysMax ?? 27;
  const dueDay = config?.dueDay ?? 28;
  const criticalDays = config?.criticalDays ?? 28;
  const indoorCapDays = config?.indoorRubberCapDays ?? 28;

  // 1. คำนวณวันหมดอายุ (Calendar Days) ในเขตเวลา Asia/Bangkok เสมอ
  const bkkNow = getBangkokDate(currentDate);
  const bkkStart = getBangkokDate(startDate);
  
  const diffTime = bkkNow.getTime() - bkkStart.getTime();
  const agingDays = Math.max(0, Math.round(diffTime / (1000 * 60 * 60 * 24)));

  // 2. จัดการ Condition Override (หากพบว่าเสียหาย แจ้งเตือนทันที)
  if (currentCondition === 'NG' || currentCondition === 'CONDITION_NG' || ['TORN', 'LOOSE', 'WET', 'CONTAMINATED', 'OPEN'].includes(currentCondition)) {
    return {
      agingDays,
      agingStatus: 'CONDITION_NG',
      requiresRubberCap: false,
      recommendation: isEn
        ? 'Condition NG detected — inspect or re-wrap Vinyl immediately.'
        : 'สถานะสินค้าเสียหาย (CONDITION_NG) ต้องตรวจสอบหรือแก้ไขทันที!'
    };
  }

  // 3. ประเมิน Aging (รอบ 28 วัน)
  let status: AgingStatus = 'NORMAL';
  if (agingDays > criticalDays) {
    status = 'EXPIRED';
  } else if (agingDays === dueDay) {
    status = 'DUE_TODAY';
  } else if (agingDays >= urgentMin && agingDays <= urgentMax) {
    status = 'URGENT';
  } else if (agingDays >= warningMin && agingDays <= warningMax) {
    status = 'WARNING';
  } else {
    // 0-21 วัน (NORMAL)
    status = 'NORMAL';
  }

  // 4. กฎ Location & Rubber Cap Rules
  const locUpper = location.toUpperCase();
  // กลุ่ม 1: CY3 & A5 นอกอาคาร/เต็นท์
  const isGroup1 = locUpper.includes('CY3') || locUpper.includes('A5') || locUpper.includes('OUTDOOR') || locUpper.includes('CANOPY');
  // กลุ่ม 2: ในอาคาร (A2, A4)
  const isGroup2 = locUpper.includes('A2') || locUpper.includes('A4') || locUpper.includes('INDOOR');

  let requiresRubberCap = false;
  let recommendation = isEn ? 'Normal' : 'ปกติ';

  if (isGroup1) {
    // กลุ่มที่ 1: บังคับใส่ Rubber Cap เสมอตั้งแต่วันแรก (Day 0+)
    requiresRubberCap = true;
    recommendation = status === 'EXPIRED' 
      ? (isEn
          ? `Outdoor storage exceeds ${criticalDays}d — inspect condition immediately (Rubber Cap required).`
          : `เกิน ${criticalDays} วันนอกอาคาร ต้องตรวจสภาพด่วน (บังคับใส่จุกยาง)`)
      : (isEn
          ? 'Outdoor/Tent zone: Rubber Cap required from Day 0+.'
          : 'โซนเต็นท์/นอกอาคาร: บังคับใส่ Rubber Cap ตั้งแต่วันแรก (Day 0+)');
  } else if (isGroup2) {
    // กลุ่มที่ 2: อนุโลมในอาคาร ไม่ต้องใส่จุกยาง ยกเว้นเกิน indoorCapDays (> 28 วัน)
    if (status === 'EXPIRED' || agingDays > indoorCapDays) {
      requiresRubberCap = true;
      recommendation = isEn
        ? `Indoor storage exceeds ${indoorCapDays}d — inspect Vinyl Wrap or apply Rubber Cap immediately.`
        : `ในอาคารเกิน ${indoorCapDays} วัน ต้องตรวจ Wrapping หรือใส่ Rubber Cap ทันที!`;
    } else {
      requiresRubberCap = false;
      recommendation = isEn
        ? 'Indoor zone: Rubber Cap exempt within standard cycle.'
        : 'ในอาคาร: อนุโลมไม่ต้องใส่ Rubber Cap ตามรอบปกติ';
    }
  } else {
    // พื้นที่อื่นๆ ที่ไม่ระบุแน่ชัด (ใช้เกณฑ์ความปลอดภัย)
    if (agingDays > indoorCapDays) {
      requiresRubberCap = true;
      recommendation = isEn
        ? `Exceeds ${indoorCapDays}d — inspect Vinyl Wrap or apply Rubber Cap immediately.`
        : `อายุเกิน ${indoorCapDays} วัน ต้องตรวจ Wrapping หรือใส่จุกยางทันที!`;
    } else {
      requiresRubberCap = false;
      recommendation = isEn ? 'Normal storage (Rubber Cap optional)' : 'จัดเก็บปกติ (ไม่บังคับจุกยาง)';
    }
  }

  return {
    agingDays,
    agingStatus: status,
    requiresRubberCap,
    recommendation
  };
}

// ============================================================================
// Legacy compatibility
// ============================================================================

/**
 * Calculates the aging status for a Vinyl Wrapping item based on its production and wrapping dates.
 */
export function calculateVinylWrappingStatus(
  productionDate?: string,
  wrappingDate?: string,
  condition?: WrappingCondition,
  currentDateObj: Date = new Date(),
  language: 'th' | 'en' = 'th'
): VinylStatusResult {
  
  // 1. Determine Aging Start Date (String comparison works well for YYYY-MM-DD)
  // การ Re-wrapping ต้องไม่รีเซ็ตวันที่เริ่มต้น
  const prodClean = productionDate?.trim() || '';
  const wrapClean = wrappingDate?.trim() || '';
  let agingStartDateStr = '';
  if (prodClean && wrapClean) {
    agingStartDateStr = prodClean < wrapClean ? prodClean : wrapClean;
  } else if (prodClean) {
    agingStartDateStr = prodClean;
  } else if (wrapClean) {
    agingStartDateStr = wrapClean;
  }
  
  if (!agingStartDateStr) {
    return {
      agingStartDate: undefined,
      dueDate: undefined,
      ageDays: 0,
      remainingDays: 0,
      agingStatus: 'DATA_INCOMPLETE',
      holdStatus: true,
      holdReason: language === 'en'
        ? 'Missing Production Date and Wrapping Date (Data Incomplete)'
        : 'ขาดข้อมูลวันผลิตและวันห่อ Vinyl (ข้อมูลไม่ครบถ้วน)'
    };
  }

  // 2. ใช้ Core Logic ในการคำนวณวันและสถานะ โดยส่ง currentDateObj จริงเข้าไปคำนวณ Calendar Days
  const evalResult = evaluateVinylWrappingRule({
    startDate: agingStartDateStr,
    currentCondition: condition || 'OK',
    location: 'UNKNOWN'
  }, undefined, language, currentDateObj);

  const startMidnight = parseDateStringAsUTC(agingStartDateStr);
  const dueMidnight = new Date(startMidnight.getTime());
  dueMidnight.setUTCDate(dueMidnight.getUTCDate() + 28);
  const dueDateStr = dueMidnight.toISOString().split('T')[0];

  const isHold = ['EXPIRED', 'DUE_TODAY', 'CONDITION_NG', 'DATA_INCOMPLETE'].includes(evalResult.agingStatus);

  return {
    agingStartDate: agingStartDateStr,
    dueDate: dueDateStr,
    ageDays: evalResult.agingDays,
    remainingDays: Math.max(0, 28 - evalResult.agingDays),
    agingStatus: evalResult.agingStatus,
    holdStatus: isHold,
    holdReason: isHold ? evalResult.recommendation : undefined
  };
}

/**
 * Validates if an item can use Vinyl Wrapping
 */
export function validateVinylWrappingAllowed(
  productType?: string,
  storageType?: string,
  language: 'th' | 'en' = 'th'
): { allowed: boolean; reason?: string } {
  const isEn = language === 'en';
  if (productType === 'CSKD' || productType === 'DO') {
    return {
      allowed: false,
      reason: isEn
        ? `Product Type '${productType}' is not allowed for Vinyl Wrapping`
        : `Product Type '${productType}' ไม่อนุญาตให้ใช้ Vinyl Wrapping`
    };
  }
  if (storageType === 'CANOPY' || storageType === 'OUTDOOR') {
    return {
      allowed: false,
      reason: isEn
        ? `Storage Type '${storageType}' is not allowed for Vinyl Wrapping`
        : `Storage Type '${storageType}' ไม่อนุญาตให้ใช้ Vinyl Wrapping`
    };
  }
  if (productType !== 'IN_HOUSE') {
     return { allowed: false, reason: isEn ? 'Allowed for In-House Product only' : 'อนุญาตเฉพาะ In-House Product' };
  }
  if (storageType !== 'INDOOR') {
     return { allowed: false, reason: isEn ? 'Allowed for Indoor Storage only' : 'อนุญาตเฉพาะ Indoor Storage' };
  }
  return { allowed: true };
}
