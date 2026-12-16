import ExcelJS from 'exceljs';
import { AgingThresholdConfig, InventoryItem, MovementLog, MasterDataItem } from '../types';
import { getWarehouseZoneDisplayLabel, resolveWarehouseZoneKey } from './searchHighlight';
import {
  resolveMovementReference,
  formatEditedStatusLabel,
  resolveMainZoneName,
  formatDateDDMMYYYY,
} from './movementReference';

export interface GroupedExcelExportOptions {
  items: InventoryItem[];
  searchQuery?: string;
  zoneFilter?: string;
  isEn?: boolean;
  globalSafetyThreshold?: number;
  agingConfig?: AgingThresholdConfig;
}

function resolveAgingStatusLabel(
  item: InventoryItem,
  agingConfig?: AgingThresholdConfig,
  isEn = false
): string {
  const days = item.agingDays || 0;
  const status = item.agingStatus;
  const warnMin = agingConfig?.warningDaysMin ?? 22;
  const urgMin = agingConfig?.urgentDaysMin ?? 25;
  const dueD = agingConfig?.dueDay ?? 28;
  const critD = agingConfig?.criticalDays ?? 28;

  if (days > critD || status === 'EXPIRED' || status === 'OVERDUE' || status === 'CONDITION_NG') {
    return isEn ? `EXPIRED (${days}d)` : `EXPIRED (${days} วัน)`;
  }
  if (days === dueD || status === 'DUE_TODAY') {
    return isEn ? `DUE TODAY (${days}d)` : `DUE TODAY (${days} วัน)`;
  }
  if ((days >= urgMin && days < dueD) || status === 'URGENT') {
    return isEn ? `URGENT (${days}d)` : `URGENT (${days} วัน)`;
  }
  if ((days >= warnMin && days < urgMin) || status === 'WARNING') {
    return isEn ? `AGING (${days}d)` : `เฝ้าระวัง (${days} วัน)`;
  }
  return isEn ? `NORMAL (${days}d)` : `ปกติ (${days} วัน)`;
}

/**
 * Generates a single-sheet .xlsx workbook grouped & sorted by Part No. (modelHE) and Locator (locatorCode).
 * Separated into pure Buffer builder so it can also be unit-tested cleanly in Node/tsx.
 */
export async function buildGroupedInventoryWorkbookBuffer(
  options: GroupedExcelExportOptions
): Promise<Uint8Array> {
  const {
    items,
    searchQuery = '',
    zoneFilter = 'ALL',
    isEn = false,
    globalSafetyThreshold = 300,
    agingConfig,
  } = options;

  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'HEX WMS LGETH';
  workbook.created = new Date();

  const sheetName = isEn ? 'Stock By Part & Locator' : 'สรุปสต็อกแยกตาม Part & Locator';
  const sheet = workbook.addWorksheet(sheetName, {
    views: [{ state: 'frozen', ySplit: 4 }],
  });

  // Sort items strictly by Part No. (modelHE) then Locator Code
  const sorted = [...items].sort((a, b) => {
    const modelCmp = (a.modelHE || '').localeCompare(b.modelHE || '', undefined, { numeric: true });
    if (modelCmp !== 0) return modelCmp;
    const locCmp = (a.locatorCode || '').localeCompare(b.locatorCode || '', undefined, { numeric: true });
    if (locCmp !== 0) return locCmp;
    return (a.palletPosition || '').localeCompare(b.palletPosition || '');
  });

  // Group by canonical Part No.
  const groups = new Map<string, InventoryItem[]>();
  for (const item of sorted) {
    const key = (item.modelHE || 'UNKNOWN').trim().toUpperCase();
    const list = groups.get(key) || [];
    list.push(item);
    groups.set(key, list);
  }

  const totalQtyAll = sorted.reduce((sum, it) => sum + (it.quantity || 0), 0);
  const totalPalletsAll = sorted.reduce((sum, it) => {
    const std = it.stdQtyPerPallet || 80;
    return sum + (it.fullPallets ?? Math.ceil((it.quantity || 0) / std));
  }, 0);

  // Column definitions (11 clean columns)
  sheet.columns = [
    { key: 'partNo', width: 18 },
    { key: 'partName', width: 28 },
    { key: 'locator', width: 22 },
    { key: 'zone', width: 18 },
    { key: 'rackBay', width: 12 },
    { key: 'levelPos', width: 11 },
    { key: 'qty', width: 14 },
    { key: 'pallets', width: 12 },
    { key: 'safety', width: 14 },
    { key: 'aging', width: 18 },
    { key: 'useLine', width: 13 },
  ];

  // Row 1: Report Title
  sheet.mergeCells('A1:K1');
  const titleCell = sheet.getCell('A1');
  titleCell.value = isEn
    ? 'HE SMART WMS — INVENTORY SUMMARY BY PART NO. & LOCATOR'
    : 'HE SMART WMS — รายงานสรุปสต็อกสินค้าแยกตาม PART NO. และ LOCATOR';
  titleCell.font = { name: 'Calibri', size: 14, bold: true, color: { argb: 'FFFFFFFF' } };
  titleCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0F172A' } };
  titleCell.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
  sheet.getRow(1).height = 28;

  // Row 2: Metadata / Filter Summary
  sheet.mergeCells('A2:K2');
  const metaCell = sheet.getCell('A2');
  const dateStr = new Date().toLocaleString(isEn ? 'en-US' : 'th-TH');
  const filterInfo = [
    `${isEn ? 'Exported' : 'วันที่ส่งออก'}: ${dateStr}`,
    `${isEn ? 'Part Nos.' : 'จำนวน Part No.'}: ${groups.size}`,
    `${isEn ? 'Locators' : 'จำนวนพิกัด'}: ${sorted.length}`,
    `${isEn ? 'Total Qty' : 'จำนวนรวมทั้งหมด'}: ${totalQtyAll.toLocaleString()}`,
    searchQuery.trim() ? `${isEn ? 'Search' : 'คำค้น'}: "${searchQuery.trim()}"` : null,
    zoneFilter && zoneFilter !== 'ALL' ? `${isEn ? 'Zone' : 'โซน'}: ${zoneFilter}` : null,
  ]
    .filter(Boolean)
    .join('   |   ');
  metaCell.value = filterInfo;
  metaCell.font = { name: 'Calibri', size: 10, italic: true, color: { argb: 'FFCBD5E1' } };
  metaCell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E293B' } };
  metaCell.alignment = { vertical: 'middle', horizontal: 'left', indent: 1 };
  sheet.getRow(2).height = 20;

  // Row 3: Blank spacer
  sheet.getRow(3).height = 8;

  // Row 4: Table Headers
  const headers = isEn
    ? [
        'Part No. (Model HE)',
        'Part Name',
        'Locator Code',
        'Zone',
        'Sub-Zone / Bay',
        'Level / Pos',
        'Qty (Pcs)',
        'Pallets',
        'Safety Threshold',
        'Aging Status',
        'Use Line',
      ]
    : [
        'Part No. (Model HE)',
        'ชื่อชิ้นส่วน (Part Name)',
        'พิกัดจัดเก็บ (Locator Code)',
        'โซนจัดเก็บ (Zone)',
        'แถว / ช่อง',
        'ชั้น / ตำแหน่ง',
        'จำนวน (ชิ้น)',
        'พาเลท (P)',
        'เกณฑ์ Safety',
        'อายุสต็อก (FIFO)',
        'ไลน์ผลิต',
      ];

  const headerRow = sheet.getRow(4);
  headerRow.values = headers;
  headerRow.height = 24;
  headerRow.eachCell((cell, colNumber) => {
    cell.font = { name: 'Calibri', size: 10.5, bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1D4ED8' } };
    cell.border = {
      top: { style: 'thin', color: { argb: 'FF1E3A8A' } },
      bottom: { style: 'medium', color: { argb: 'FF1E3A8A' } },
      left: { style: 'thin', color: { argb: 'FF3B82F6' } },
      right: { style: 'thin', color: { argb: 'FF3B82F6' } },
    };
    cell.alignment = {
      vertical: 'middle',
      horizontal: [7, 8, 9].includes(colNumber) ? 'right' : [5, 6, 10, 11].includes(colNumber) ? 'center' : 'left',
    };
  });

  // Body: Grouped by Part No. -> Locator rows -> Part No. Subtotal
  for (const [partNo, partItems] of groups.entries()) {
    const partName = partItems[0]?.partName || partNo;
    let groupQty = 0;
    let groupPallets = 0;

    // Group Header Banner Row
    const grpHeaderRow = sheet.addRow([
      partNo,
      partName,
      `${partItems.length} ${isEn ? 'Locator(s)' : 'พิกัด'}`,
      '',
      '',
      '',
      '',
      '',
      '',
      '',
      '',
    ]);
    grpHeaderRow.height = 20;
    grpHeaderRow.eachCell((cell, colNum) => {
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFE2E8F0' } };
      cell.font = {
        name: 'Calibri',
        size: 10,
        bold: true,
        color: { argb: colNum === 1 ? 'FF0F172A' : 'FF334155' },
      };
      cell.border = {
        top: { style: 'thin', color: { argb: 'FFCBD5E1' } },
        bottom: { style: 'thin', color: { argb: 'FFCBD5E1' } },
      };
    });

    // Individual Locator Rows within this Part No.
    partItems.forEach((item, idx) => {
      const qty = item.quantity || 0;
      const std = item.stdQtyPerPallet || 80;
      const pallets = item.fullPallets ?? Math.ceil(qty / std);
      const safety = item.safetyStock ?? globalSafetyThreshold;
      const zoneKey = resolveWarehouseZoneKey(item);
      const zoneLabel = getWarehouseZoneDisplayLabel(zoneKey, isEn);

      groupQty += qty;
      groupPallets += pallets;

      const dataRow = sheet.addRow([
        item.modelHE,
        item.partName,
        item.locatorCode,
        zoneLabel,
        `${item.zone}${item.bayNumber ?? ''}`,
        `L${item.level || 1}${item.palletPosition ? `-${item.palletPosition}` : ''}`,
        qty,
        pallets,
        safety,
        resolveAgingStatusLabel(item, agingConfig, isEn),
        item.useLine || '-',
      ]);
      dataRow.height = 19;

      const zebraBg = idx % 2 === 1 ? 'FFF8FAFC' : 'FFFFFFFF';
      dataRow.eachCell((cell, colNum) => {
        cell.font = {
          name: 'Calibri',
          size: 10,
          bold: colNum === 3 || colNum === 7,
          color: { argb: 'FF0F172A' },
        };
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: zebraBg } };
        cell.border = {
          top: { style: 'hair', color: { argb: 'FFE2E8F0' } },
          bottom: { style: 'hair', color: { argb: 'FFE2E8F0' } },
          left: { style: 'hair', color: { argb: 'FFE2E8F0' } },
          right: { style: 'hair', color: { argb: 'FFE2E8F0' } },
        };
        if ([7, 8, 9].includes(colNum)) {
          cell.numFmt = '#,##0';
          cell.alignment = { vertical: 'middle', horizontal: 'right' };
        } else if ([5, 6, 10, 11].includes(colNum)) {
          cell.alignment = { vertical: 'middle', horizontal: 'center' };
        } else {
          cell.alignment = { vertical: 'middle', horizontal: 'left' };
        }
      });
    });

    // Part No. Subtotal Row
    const subRow = sheet.addRow([
      isEn ? `Subtotal: ${partNo}` : `รวมย่อย: ${partNo}`,
      '',
      `${partItems.length} ${isEn ? 'locators' : 'พิกัด'}`,
      '',
      '',
      '',
      groupQty,
      groupPallets,
      '',
      '',
      '',
    ]);
    subRow.height = 20;
    subRow.eachCell((cell, colNum) => {
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFECFDF5' } };
      cell.font = {
        name: 'Calibri',
        size: 10,
        bold: true,
        color: { argb: 'FF065F46' },
      };
      cell.border = {
        top: { style: 'thin', color: { argb: 'FF10B981' } },
        bottom: { style: 'medium', color: { argb: 'FF10B981' } },
      };
      if (colNum === 7 || colNum === 8) {
        cell.numFmt = '#,##0';
        cell.alignment = { vertical: 'middle', horizontal: 'right' };
      } else {
        cell.alignment = { vertical: 'middle', horizontal: colNum === 3 ? 'left' : 'left' };
      }
    });
  }

  // Grand Total Row at bottom
  const grandRow = sheet.addRow([
    isEn ? 'GRAND TOTAL' : 'รวมสุทธิทั้งหมด (GRAND TOTAL)',
    `${groups.size} ${isEn ? 'Part Nos.' : 'รหัสสินค้า'}`,
    `${sorted.length} ${isEn ? 'Locators' : 'พิกัด'}`,
    '',
    '',
    '',
    totalQtyAll,
    totalPalletsAll,
    '',
    '',
    '',
  ]);
  grandRow.height = 24;
  grandRow.eachCell((cell, colNum) => {
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF064E3B' } };
    cell.font = { name: 'Calibri', size: 11, bold: true, color: { argb: 'FFFFFFFF' } };
    cell.border = {
      top: { style: 'double', color: { argb: 'FF34D399' } },
      bottom: { style: 'medium', color: { argb: 'FF34D399' } },
    };
    if (colNum === 7 || colNum === 8) {
      cell.numFmt = '#,##0';
      cell.alignment = { vertical: 'middle', horizontal: 'right' };
    } else {
      cell.alignment = { vertical: 'middle', horizontal: 'left' };
    }
  });

  const arrayBuf = await workbook.xlsx.writeBuffer();
  return new Uint8Array(arrayBuf as ArrayBuffer);
}

/**
 * Triggers browser download of the single-sheet grouped .xlsx Excel file.
 */
export async function downloadGroupedInventoryExcel(
  options: GroupedExcelExportOptions
): Promise<void> {
  const bytes = await buildGroupedInventoryWorkbookBuffer(options);
  const blob = new Blob([bytes], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `inventory_part_locator_${new Date().toISOString().slice(0, 10)}.xlsx`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export interface MovementLogsExcelExportOptions {
  logs: MovementLog[];
  isEn?: boolean;
}

export interface MasterPartsExcelExportOptions {
  items: MasterDataItem[];
  isEn?: boolean;
}

/**
 * Builds a text-only .xlsx workbook for Movement History (ประวัติรับ-เบิก)
 * matching the 10 data columns of the app table, with zero formulas and @ text formatting.
 */
export async function buildMovementLogsWorkbookBuffer(
  options: MovementLogsExcelExportOptions
): Promise<Uint8Array> {
  const { logs, isEn = false } = options;

  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'HEX WMS LGETH';
  workbook.created = new Date();

  const sheetName = isEn ? 'Movement History' : 'ประวัติรับ-เบิก';
  const sheet = workbook.addWorksheet(sheetName, {
    views: [{ state: 'frozen', ySplit: 1 }],
  });

  sheet.columns = [
    { key: 'type', width: 14 },
    { key: 'scanInput', width: 32 },
    { key: 'modelHE', width: 18 },
    { key: 'locator', width: 25 },
    { key: 'qtyCheck', width: 14 },
    { key: 'actualQty', width: 14 },
    { key: 'gap', width: 12 },
    { key: 'balanceQty', width: 14 },
    { key: 'line', width: 12 },
    { key: 'status', width: 22 },
    { key: 'mainZoneName', width: 18 },
    { key: 'stdQtyPerPallet', width: 16 },
    { key: 'productionDate', width: 14 },
    { key: 'inboundDate', width: 16 },
    { key: 'remark', width: 28 },
  ];

  const headers = isEn
    ? ['Type', 'Scan Input (QR String)', 'Part No. (Model)', 'Locator (Rack & Level)', 'Qty Check', 'Actual Qty', 'Gap', 'Balance Qty', 'Line', 'Status', 'Main Zone', 'Capacity', 'Prod Date', 'Inbound Date', 'Remark']
    : ['ประเภท', 'Scan Input (QR String)', 'Model HE', 'ตำแหน่ง (Rack & ชั้น)', 'Qty Check', 'Actual Qty', 'Gap', 'ยอดคงเหลือ', 'ไลน์', 'สถานะ', 'ชื่อโซนหลัก', 'จำนวนความจุ', 'วันที่ผลิต', 'วันที่รับเข้าจริง', 'หมายเหตุ'];

  const headerRow = sheet.getRow(1);
  headerRow.values = headers;
  headerRow.height = 24;
  headerRow.eachCell((cell) => {
    cell.font = { name: 'Calibri', size: 10.5, bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E293B' } };
    cell.alignment = { vertical: 'middle', horizontal: 'left' };
    cell.numFmt = '@';
  });

  logs.forEach((log) => {
    const typeLabel = log.type === 'IN' ? (isEn ? 'IN' : 'รับเข้า IN') : log.type === 'TRANSFER' ? (isEn ? 'TRANSFER' : 'ย้ายพิกัด TRANSFER') : (isEn ? 'OUT' : 'เบิกออก OUT');
    const statusLabel =
      log.scanStatus === 'EDITED'
        ? formatEditedStatusLabel(log.editedAt, log.createdOn, isEn)
        : log.scanStatus === 'DONE'
        ? (isEn ? 'DONE' : 'DONE | เสร็จสิ้น')
        : (isEn ? 'WAIT QR' : 'WAIT QR | รอสแกน');
    const locatorText = `${log.locatorCode}${log.locatorDetail ? ` | ${log.locatorDetail}` : ''}`;
    const ref = resolveMovementReference(log);
    const mainZoneLabel = resolveMainZoneName(log.locatorCode, log.locatorGroup, isEn);
    const capacityText =
      log.stdQtyPerPallet && log.stdQtyPerPallet > 0
        ? `${log.stdQtyPerPallet} ${isEn ? 'pcs/PL' : 'ชิ้น/PL'}`
        : '-';

    const row = sheet.addRow([
      typeLabel,
      String(log.scanInput || ''),
      String(log.modelHE || ''),
      locatorText,
      ref.qtyCheckText,
      String(log.actualQty ?? 0),
      ref.gapText,
      String(log.balanceQty ?? 0),
      String(log.useLine || ''),
      statusLabel,
      mainZoneLabel,
      capacityText,
      formatDateDDMMYYYY(log.productionDate),
      formatDateDDMMYYYY(log.inboundDate),
      String(log.remark?.trim() ? log.remark : '-'),
    ]);
    row.height = 20;
    row.eachCell((cell) => {
      cell.font = { name: 'Calibri', size: 10, color: { argb: 'FF0F172A' } };
      cell.alignment = { vertical: 'middle', horizontal: 'left' };
      cell.numFmt = '@';
    });
  });

  const arrayBuf = await workbook.xlsx.writeBuffer();
  return new Uint8Array(arrayBuf as ArrayBuffer);
}

export async function downloadMovementLogsExcel(options: MovementLogsExcelExportOptions): Promise<void> {
  const bytes = await buildMovementLogsWorkbookBuffer(options);
  const blob = new Blob([bytes], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `movement_history_${new Date().toISOString().slice(0, 10)}.xlsx`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

/**
 * Builds a text-only .xlsx workbook for Master Parts matching the 5 data columns of the app table,
 * with zero formulas and @ text formatting.
 */
export async function buildMasterPartsWorkbookBuffer(
  options: MasterPartsExcelExportOptions
): Promise<Uint8Array> {
  const { items, isEn = false } = options;

  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'HEX WMS LGETH';
  workbook.created = new Date();

  const sheetName = isEn ? 'Master Parts' : 'Master Parts';
  const sheet = workbook.addWorksheet(sheetName, {
    views: [{ state: 'frozen', ySplit: 1 }],
  });

  sheet.columns = [
    { key: 'modelHE', width: 22 },
    { key: 'line', width: 18 },
    { key: 'productType', width: 20 },
    { key: 'toolDetails', width: 32 },
    { key: 'stdQty', width: 18 },
  ];

  const headers = isEn
    ? ['Part NO (Model)', 'Line', 'Type', 'Tools / Details', 'Qty/Pallet (Std Qty)']
    : ['Part NO (Model)', 'ไลน์ผลิต (Line)', 'ประเภทงาน (Type)', 'Tools / รายละเอียด', 'จำนวน/พาเลท (Std Qty)'];

  const headerRow = sheet.getRow(1);
  headerRow.values = headers;
  headerRow.height = 24;
  headerRow.eachCell((cell) => {
    cell.font = { name: 'Calibri', size: 10.5, bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1E293B' } };
    cell.alignment = { vertical: 'middle', horizontal: 'left' };
    cell.numFmt = '@';
  });

  items.forEach((item) => {
    const linesList = item.useLines && item.useLines.length > 0 ? item.useLines : item.useLine ? item.useLine.split(/,\s*/) : ['HE1'];
    const lineStr = linesList.join(', ');
    const toolDetails = `${item.partName || ''}${item.pipeSize ? ` Ø${item.pipeSize}` : ''}`;
    const stdQtyStr = `${item.stdQtyPerPallet ?? 80} ${isEn ? 'pcs' : 'ชิ้น'}`;

    const row = sheet.addRow([
      String(item.modelHE || ''),
      lineStr,
      String(item.productType || 'Evaporator'),
      toolDetails,
      stdQtyStr,
    ]);
    row.height = 20;
    row.eachCell((cell) => {
      cell.font = { name: 'Calibri', size: 10, color: { argb: 'FF0F172A' } };
      cell.alignment = { vertical: 'middle', horizontal: 'left' };
      cell.numFmt = '@';
    });
  });

  const arrayBuf = await workbook.xlsx.writeBuffer();
  return new Uint8Array(arrayBuf as ArrayBuffer);
}

export async function downloadMasterPartsExcel(options: MasterPartsExcelExportOptions): Promise<void> {
  const bytes = await buildMasterPartsWorkbookBuffer(options);
  const blob = new Blob([bytes], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `master_parts_${new Date().toISOString().slice(0, 10)}.xlsx`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}
