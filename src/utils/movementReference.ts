import { MovementLog } from '../types';

export type MovementReferenceSource = 'QR' | 'MANUAL_REF' | 'NONE' | 'TRANSFER';

export interface ParsedKanbanQR {
  isValid: boolean;
  raw: string;
  modelHE?: string;
  labelDate?: string;
  labelTime?: string;
  useLine?: string;
  qty?: number;
}

export interface ResolvedMovementReference {
  hasReference: boolean;
  quantityCheck: number | null;
  gapValue: number | null;
  isDiscrepancy: boolean;
  source: MovementReferenceSource;
  qtyCheckText: string;
  gapText: string;
}

export const NO_REFERENCE_LABEL = 'ไม่มีข้อมูลอ้างอิง';
export const NO_GAP_LABEL = '–';

/**
 * Strictly parses a Kanban QR formatted as [Model]_[YYYY-MM-DD]_[HH:MM]_[Line]_[Qty].
 * Accepts any valid production/target line token (e.g. HE1..HE5, Y1..Y5, Y4, REPAIR).
 */
export function parseStrictKanbanQR(rawInput: string): ParsedKanbanQR {
  const raw = (rawInput || '').trim();
  if (!raw) return { isValid: false, raw };

  const parts = raw.split('_');
  if (parts.length !== 5) {
    return { isValid: false, raw };
  }

  const [rawModel, rawDate, rawTime, rawLine, rawQty] = parts.map((p) => p.trim());
  const modelHE = rawModel.toUpperCase();
  const useLine = rawLine.toUpperCase();

  if (!modelHE || modelHE.length < 3 || modelHE === 'MODEL') {
    return { isValid: false, raw };
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(rawDate)) {
    return { isValid: false, raw };
  }
  if (!/^\d{1,2}:\d{2}$/.test(rawTime)) {
    return { isValid: false, raw };
  }
  if (!/^[A-Z0-9-]{1,20}$/.test(useLine)) {
    return { isValid: false, raw };
  }
  if (!/^\d+(?:\.\d+)?$/.test(rawQty)) {
    return { isValid: false, raw };
  }

  const qty = Number(rawQty);
  if (!Number.isFinite(qty) || qty <= 0) {
    return { isValid: false, raw };
  }

  return {
    isValid: true,
    raw,
    modelHE,
    labelDate: rawDate,
    labelTime: rawTime,
    useLine,
    qty,
  };
}

/**
 * Single Source of Truth for evaluating QTY CHECK, GAP, and Discrepancy across
 * History Table, Discrepancy KPI counter, Gap filter, and Excel Export.
 */
export function resolveMovementReference(log: Partial<MovementLog>): ResolvedMovementReference {
  const noRef = (source: MovementReferenceSource = 'NONE'): ResolvedMovementReference => ({
    hasReference: false,
    quantityCheck: null,
    gapValue: null,
    isDiscrepancy: false,
    source,
    qtyCheckText: NO_REFERENCE_LABEL,
    gapText: NO_GAP_LABEL,
  });

  if (log.type === 'TRANSFER' || log.referenceSource === 'TRANSFER') {
    return noRef('TRANSFER');
  }

  if (log.referenceSource === 'NONE') {
    return noRef('NONE');
  }

  const actualQty =
    typeof log.actualQty === 'number' && Number.isFinite(log.actualQty) ? log.actualQty : null;

  if (log.referenceSource === 'QR' || log.referenceSource === 'MANUAL_REF') {
    let refQty =
      typeof log.quantityCheck === 'number' && Number.isFinite(log.quantityCheck) && log.quantityCheck > 0
        ? log.quantityCheck
        : null;

    if (log.referenceSource === 'QR' && log.scanInput) {
      const qr = parseStrictKanbanQR(log.scanInput);
      if (qr.isValid && qr.qty && qr.qty > 0) {
        refQty = qr.qty;
      } else if (refQty === null) {
        return noRef('NONE');
      }
    }

    if (refQty === null) {
      return noRef('NONE');
    }

    const gap = actualQty !== null ? actualQty - refQty : null;
    return {
      hasReference: true,
      quantityCheck: refQty,
      gapValue: gap,
      isDiscrepancy: gap !== null && gap !== 0,
      source: log.referenceSource,
      qtyCheckText: String(refQty),
      gapText: gap !== null ? String(gap) : NO_GAP_LABEL,
    };
  }

  // Legacy IN log fallback: verify strictly against QR string only (never trust capacity fallback)
  if (log.type === 'IN') {
    const qr = parseStrictKanbanQR(log.scanInput || '');
    if (qr.isValid && qr.qty && qr.qty > 0) {
      const gap = actualQty !== null ? actualQty - qr.qty : null;
      return {
        hasReference: true,
        quantityCheck: qr.qty,
        gapValue: gap,
        isDiscrepancy: gap !== null && gap !== 0,
        source: 'QR',
        qtyCheckText: String(qr.qty),
        gapText: gap !== null ? String(gap) : NO_GAP_LABEL,
      };
    }
    return noRef('NONE');
  }

  // Legacy OUT logs without explicit referenceSource lacked requested qty separation
  return noRef('NONE');
}

export function formatEditedStatusLabel(
  editedAt?: string,
  createdOn?: string,
  isEn = false
): string {
  const raw = editedAt || createdOn;
  let formatted = '';
  if (raw) {
    const normalized = raw.includes(' ') && !raw.includes('T') ? raw.replace(' ', 'T') : raw;
    const d = new Date(normalized);
    if (!Number.isNaN(d.getTime())) {
      const parts = new Intl.DateTimeFormat('en-GB', {
        timeZone: 'Asia/Bangkok',
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false
      }).formatToParts(d);
      const get = (t: string) => parts.find(p => p.type === t)?.value || '';
      formatted = `${get('day')}/${get('month')}/${get('year')} ${get('hour')}:${get('minute')}`;
    } else {
      formatted = raw.slice(0, 16);
    }
  }
  if (!formatted) {
    return isEn ? 'Edited' : 'แก้ไขแล้ว';
  }
  return isEn ? `Edited on ${formatted}` : `แก้ไขเมื่อวันที่ ${formatted}`;
}

