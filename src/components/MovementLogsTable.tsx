import React, { useState, useMemo } from 'react';
import { MovementLog, StorageZone, AuditLog } from '../types';
import { useTranslation } from '../i18n/i18nContext';
import { 
  Search, 
  CheckCircle2, 
  Clock, 
  AlertTriangle, 
  Layers, 
  ArrowDownRight, 
  ArrowUpRight,
  ArrowRightLeft,
  Filter,
  ShieldAlert,
  Boxes,
  X,
  RefreshCw,
  Download,
  Loader2,
  Trash2,
  Pencil
} from 'lucide-react';
import { downloadMovementLogsExcel } from '../utils/excelExport';
import {
  NO_GAP_LABEL,
  resolveMovementReference,
  formatEditedStatusLabel,
  resolveMainZoneName,
  formatDateDDMMYYYY,
} from '../utils/movementReference';

interface MovementLogsTableProps {
  logs: MovementLog[];
  auditLogs?: AuditLog[];
  onOpen3DForLocator: (zone: StorageZone, bayNumber: number) => void;
  onClearLogs?: () => void;
}

export const MovementLogsTable: React.FC<MovementLogsTableProps> = ({
  logs,
  auditLogs = [],
  onOpen3DForLocator,
  onClearLogs,
}) => {
  const { language } = useTranslation();
  const isEn = language === 'en';
  const [activeView, setActiveView] = useState<'MOVEMENT' | 'AUDIT'>('MOVEMENT');
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('ALL');
  const [typeFilter, setTypeFilter] = useState<string>('ALL');
  const [zoneFilter, setZoneFilter] = useState<string>('ALL');
  const [lineFilter, setLineFilter] = useState<string>('ALL');
  const [gapFilter, setGapFilter] = useState<string>('ALL');
  const [isExporting, setIsExporting] = useState<boolean>(false);
  const [confirmClearLogs, setConfirmClearLogs] = useState<boolean>(false);

  // Compute status & movement metrics using unified reference/discrepancy evaluator
  const logStats = useMemo(() => {
    let inCount = 0;
    let inQty = 0;
    let outCount = 0;
    let outQty = 0;
    let transferCount = 0;
    let transferQty = 0;
    let doneCount = 0;
    let editedCount = 0;
    let waitQrCount = 0;
    let discrepancyCount = 0;

    logs.forEach((l) => {
      const q = Number.isFinite(l.actualQty) ? l.actualQty : 0;
      if (l.type === 'IN') {
        inCount++;
        inQty += q;
      } else if (l.type === 'OUT') {
        outCount++;
        outQty += q;
      } else if (l.type === 'TRANSFER') {
        transferCount++;
        transferQty += q;
      }

      if (l.scanStatus === 'DONE') doneCount++;
      else if (l.scanStatus === 'EDITED') editedCount++;
      else if (l.scanStatus === 'WAIT_QR') waitQrCount++;

      const ref = resolveMovementReference(l);
      if (ref.isDiscrepancy) discrepancyCount++;
    });

    const total = logs.length || 1;
    return {
      total: logs.length,
      inCount,
      inQty,
      inPct: Math.round((inCount / total) * 100),
      outCount,
      outQty,
      outPct: Math.round((outCount / total) * 100),
      transferCount,
      transferQty,
      transferPct: Math.round((transferCount / total) * 100),
      doneCount,
      donePct: Math.round((doneCount / total) * 100),
      editedCount,
      editedPct: Math.round((editedCount / total) * 100),
      waitQrCount,
      waitQrPct: Math.round((waitQrCount / total) * 100),
      discrepancyCount,
      discrepancyPct: Math.round((discrepancyCount / total) * 100),
    };
  }, [logs]);

  const activeStatusKey = useMemo(() => {
    if (typeFilter === 'IN' && statusFilter === 'ALL' && gapFilter === 'ALL') return 'IN';
    if (typeFilter === 'OUT' && statusFilter === 'ALL' && gapFilter === 'ALL') return 'OUT';
    if (typeFilter === 'TRANSFER' && statusFilter === 'ALL' && gapFilter === 'ALL') return 'TRANSFER';
    if (statusFilter === 'DONE' && typeFilter === 'ALL' && gapFilter === 'ALL') return 'DONE';
    if (statusFilter === 'EDITED' && typeFilter === 'ALL' && gapFilter === 'ALL') return 'EDITED';
    if (statusFilter === 'WAIT_QR' && typeFilter === 'ALL' && gapFilter === 'ALL') return 'WAIT_QR';
    if (gapFilter === 'DISCREPANCY' && typeFilter === 'ALL' && statusFilter === 'ALL') return 'DISCREPANCY';
    if (typeFilter === 'ALL' && statusFilter === 'ALL' && gapFilter === 'ALL') return 'ALL';
    return 'CUSTOM';
  }, [typeFilter, statusFilter, gapFilter]);

  const handleSelectStatusTab = (key: 'ALL' | 'IN' | 'OUT' | 'TRANSFER' | 'DONE' | 'EDITED' | 'WAIT_QR' | 'DISCREPANCY') => {
    if (key === 'ALL') {
      setTypeFilter('ALL');
      setStatusFilter('ALL');
      setGapFilter('ALL');
    } else if (key === 'IN') {
      setTypeFilter(prev => prev === 'IN' ? 'ALL' : 'IN');
      setStatusFilter('ALL');
      setGapFilter('ALL');
    } else if (key === 'OUT') {
      setTypeFilter(prev => prev === 'OUT' ? 'ALL' : 'OUT');
      setStatusFilter('ALL');
      setGapFilter('ALL');
    } else if (key === 'TRANSFER') {
      setTypeFilter(prev => prev === 'TRANSFER' ? 'ALL' : 'TRANSFER');
      setStatusFilter('ALL');
      setGapFilter('ALL');
    } else if (key === 'DONE') {
      setStatusFilter(prev => prev === 'DONE' ? 'ALL' : 'DONE');
      setTypeFilter('ALL');
      setGapFilter('ALL');
    } else if (key === 'EDITED') {
      setStatusFilter(prev => prev === 'EDITED' ? 'ALL' : 'EDITED');
      setTypeFilter('ALL');
      setGapFilter('ALL');
    } else if (key === 'WAIT_QR') {
      setStatusFilter(prev => prev === 'WAIT_QR' ? 'ALL' : 'WAIT_QR');
      setTypeFilter('ALL');
      setGapFilter('ALL');
    } else if (key === 'DISCREPANCY') {
      setGapFilter(prev => prev === 'DISCREPANCY' ? 'ALL' : 'DISCREPANCY');
      setTypeFilter('ALL');
      setStatusFilter('ALL');
    }
  };

  // Filter logs logic
  const filteredLogs = logs.filter((log) => {
    const q = searchTerm.toLowerCase();
    const mainZoneStr = resolveMainZoneName(log.locatorCode, log.locatorGroup, isEn).toLowerCase();
    const matchesSearch =
      !q ||
      log.scanInput.toLowerCase().includes(q) ||
      log.modelHE.toLowerCase().includes(q) ||
      log.locatorCode.toLowerCase().includes(q) ||
      mainZoneStr.includes(q) ||
      (log.locatorDetail || '').toLowerCase().includes(q) ||
      (log.remark || '').toLowerCase().includes(q) ||
      log.useLine.toLowerCase().includes(q);

    const matchesStatus = statusFilter === 'ALL' || log.scanStatus === statusFilter;
    const matchesType = typeFilter === 'ALL' || log.type === typeFilter;
    const matchesLine = lineFilter === 'ALL' || log.useLine === lineFilter;

    // Check Zone matching from locator code or string
    let matchesZone = true;
    if (zoneFilter !== 'ALL') {
      const loc = log.locatorCode.toUpperCase();
      const grp = (log.locatorGroup || '').toUpperCase();
      if (zoneFilter === 'A2') {
        matchesZone = loc.startsWith('DA2D') || grp.includes('A2');
      } else if (zoneFilter === 'A4_FLOOR') {
        matchesZone = (loc.startsWith('DA4D-1') && !loc.includes('RACK')) || grp.includes('A4 FLOOR') || grp.includes('DA4D-1');
      } else if (zoneFilter === 'A4_RACK') {
        matchesZone = loc.startsWith('DA4D-2') || loc.startsWith('DA4D-3') || grp.includes('A4 RACK') || grp.includes('SELECTIVE') || ['-B', '-C', '-D', '-E', '-F', '-G', '-H', '-I', '-J', '-K'].some(k => loc.includes(k));
      } else if (zoneFilter === 'A5') {
        matchesZone = loc.startsWith('DA5T') || loc.startsWith('DAST') || grp.includes('A5');
      } else if (zoneFilter === 'CY3') {
        matchesZone = loc.startsWith('DY3T') || grp.includes('CY3');
      } else {
        matchesZone = log.locatorCode.includes(`-${zoneFilter}`) || log.locatorCode.startsWith(zoneFilter);
      }
    }

    // Check Gap Discrepancy (only count/match rows with a verifiable numeric reference)
    const ref = resolveMovementReference(log);
    const matchesGap =
      gapFilter === 'ALL' ||
      (gapFilter === 'MATCH' && ref.hasReference && ref.gapValue === 0) ||
      (gapFilter === 'DISCREPANCY' && ref.isDiscrepancy);

    return matchesSearch && matchesStatus && matchesType && matchesLine && matchesZone && matchesGap;
  });

  const availableLogLines = useMemo(() => {
    const set = new Set<string>(['HE1', 'HE2', 'HE3']);
    logs.forEach((l) => {
      if (l.useLine && l.useLine.trim()) set.add(l.useLine.trim().toUpperCase());
    });
    return Array.from(set);
  }, [logs]);

  const handleExportExcel = async () => {
    if (isExporting || filteredLogs.length === 0) return;
    setIsExporting(true);
    try {
      await downloadMovementLogsExcel({ logs: filteredLogs, isEn });
    } finally {
      setIsExporting(false);
    }
  };

  // Helper to parse zone, bay & level from locator string across all zones
  const parseLocator = (loc: string): { label: string; levelLabel: string; zone: StorageZone; bay: number } | null => {
    const clean = (loc || '').trim().toUpperCase();
    const rackMatch = clean.match(/DA4D-[23]-([B-K])0*(\d+)-L([1-4])/);
    if (rackMatch) {
      return {
        label: `Rack ${rackMatch[1]}${parseInt(rackMatch[2], 10)}`,
        levelLabel: isEn ? `L${rackMatch[3]}` : `ชั้น ${rackMatch[3]}`,
        zone: rackMatch[1] as StorageZone,
        bay: parseInt(rackMatch[2], 10)
      };
    }
    const cy3Match = clean.match(/DY3T-1\.0([1-4])-([A-D])?0*(\d+)-L([1-4])/);
    if (cy3Match) {
      const rowLetter = cy3Match[2] || (cy3Match[1] === '1' ? 'A' : cy3Match[1] === '2' ? 'B' : cy3Match[1] === '3' ? 'C' : 'D');
      return {
        label: `CY3-${rowLetter}${parseInt(cy3Match[3], 10)}`,
        levelLabel: isEn ? `L${cy3Match[4]}` : `ชั้น ${cy3Match[4]}`,
        zone: `CY3-${rowLetter}` as StorageZone,
        bay: parseInt(cy3Match[3], 10)
      };
    }
    const a2Match = clean.match(/DA2D-1-R0*(\d+)-0*(\d+)/);
    if (a2Match) {
      return {
        label: `A2 R${parseInt(a2Match[1], 10)}-${parseInt(a2Match[2], 10)}`,
        levelLabel: 'L1',
        zone: `R${parseInt(a2Match[1], 10)}` as StorageZone,
        bay: parseInt(a2Match[2], 10)
      };
    }
    const a4FloorMatch = clean.match(/DA4D-1(?:\.01)?-(X[1-8])-R0*(\d+)-C0*(\d+)/);
    if (a4FloorMatch) {
      return {
        label: `Floor ${a4FloorMatch[1]} R${parseInt(a4FloorMatch[2], 10)}`,
        levelLabel: `Col ${parseInt(a4FloorMatch[3], 10)}`,
        zone: a4FloorMatch[1] as StorageZone,
        bay: parseInt(a4FloorMatch[2], 10)
      };
    }
    const a5Match = clean.match(/DA5T-([1-4])-(?:0*(\d+)-)?R([1-4])-C?0*(\d+)/);
    if (a5Match) {
      return {
        label: `A5 T${a5Match[1]} C${parseInt(a5Match[4], 10)}`,
        levelLabel: `R${a5Match[3]}`,
        zone: `T${a5Match[1]}` as StorageZone,
        bay: parseInt(a5Match[4], 10)
      };
    }
    const legacyParts = clean.split('-');
    if (legacyParts.length >= 3) {
      const code = legacyParts[2];
      const zoneMatch = code.charAt(0) as StorageZone;
      const bayMatch = parseInt(code.substring(1), 10);
      const levelMatch = legacyParts[3] ? legacyParts[3].replace(/^L/i, '') : '1';
      if (zoneMatch && !isNaN(bayMatch)) {
        return {
          label: `Rack ${zoneMatch}${bayMatch}`,
          levelLabel: isEn ? `L${levelMatch}` : `ชั้น ${levelMatch}`,
          zone: zoneMatch,
          bay: bayMatch
        };
      }
    }
    return null;
  };

  return (
    <div className="bg-white border border-slate-200 rounded-xl p-2.5 sm:p-4 lg:p-5 shadow-sm text-slate-900 flex-1 min-h-0 flex flex-col overflow-y-auto xl:overflow-hidden gap-2.5 sm:gap-3 w-full min-w-0 max-w-full">
      {/* Top Header Row with Title and Export Button */}
      <div className="flex flex-col md:flex-row md:items-center justify-between pb-2 border-b border-slate-200 gap-2.5 shrink-0">
        <div className="flex items-center space-x-2">
          <Clock className="w-5 h-5 text-blue-600" />
          <h2 className="text-lg font-bold text-slate-800">
            {isEn ? 'Movement History & Scan Logs' : 'ประวัติรับ-เบิกสินค้าและรายการสแกน'}
          </h2>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          {onClearLogs && logs.length > 0 && (
            confirmClearLogs ? (
              <div className="flex items-center gap-1.5 bg-rose-50 border border-rose-200 rounded-lg px-2 py-1">
                <span className="text-[11px] font-bold text-rose-700 whitespace-nowrap">
                  {isEn ? 'Delete all history?' : 'ยืนยันลบประวัติทั้งหมด?'}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    onClearLogs();
                    setConfirmClearLogs(false);
                  }}
                  className="px-2 py-1 bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-bold rounded whitespace-nowrap"
                >
                  {isEn ? 'Confirm' : 'ยืนยันลบ'}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmClearLogs(false)}
                  className="px-2 py-1 bg-slate-200 hover:bg-slate-300 text-slate-700 text-[11px] font-bold rounded whitespace-nowrap"
                >
                  {isEn ? 'Cancel' : 'ยกเลิก'}
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmClearLogs(true)}
                className="px-3 py-2 bg-slate-100 hover:bg-rose-50 text-slate-700 hover:text-rose-700 border border-slate-200 hover:border-rose-200 text-xs font-bold rounded-lg flex items-center space-x-1.5 transition-all whitespace-nowrap shrink-0"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>{isEn ? 'Clear History' : 'ล้างประวัติ'}</span>
              </button>
            )
          )}

          <button
            type="button"
            onClick={handleExportExcel}
            disabled={isExporting || filteredLogs.length === 0}
            className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 disabled:bg-slate-400 disabled:cursor-not-allowed text-white text-xs font-bold rounded-lg shadow-sm flex items-center space-x-1.5 transition-all whitespace-nowrap shrink-0"
            title={
              isEn
                ? 'Export filtered movement logs as a text-only Excel (.xlsx) file'
                : 'ส่งออกประวัติการสแกนที่กรองเป็นไฟล์ Excel (.xlsx) แบบ Text ล้วน'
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

      {/* 📊 UNIFIED COMPACT STATUS TABS BAR (Movement Status & Summary Tabs) */}
      <div className="shrink-0 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-2 sm:p-2.5 shadow-sm space-y-2">
        <div className="flex items-center justify-between px-1">
          <div className="flex items-center space-x-2 text-xs font-bold text-slate-700 dark:text-slate-300">
            <Clock className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
            <span>{isEn ? 'Movement Status Summary (IN/OUT & Scan)' : 'สรุปสถานะรับ-เบิก & ยอดสแกน'}</span>
            <span className="text-[10px] text-slate-500 dark:text-slate-400 hidden sm:inline">
              {isEn ? '(Click tab to filter)' : '(คลิกแท็บเพื่อกรองทันที)'}
            </span>
          </div>
          {activeStatusKey !== 'ALL' && (
            <button
              onClick={() => handleSelectStatusTab('ALL')}
              className="text-[11px] font-bold text-blue-600 dark:text-blue-400 hover:text-blue-700 dark:hover:text-blue-300 inline-flex items-center space-x-1"
            >
              <span>{isEn ? 'Reset Filter' : 'รีเซ็ตตัวกรองสถานะ'}</span>
              <X className="w-3 h-3 ml-0.5" />
            </button>
          )}
        </div>

        {/* Compact Horizontal Status Pill Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-1.5">
          {/* 1. All Logs */}
          <button
            type="button"
            onClick={() => handleSelectStatusTab('ALL')}
            className={`p-1.5 sm:p-2 rounded-lg border text-left transition-all relative overflow-hidden flex flex-col justify-between ${
              activeStatusKey === 'ALL'
                ? 'bg-blue-50 dark:bg-blue-600/20 border-blue-500 text-blue-900 dark:text-white ring-1 ring-blue-500'
                : 'bg-slate-50 dark:bg-slate-800/80 border-slate-200 dark:border-slate-700/80 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 hover:border-slate-300 dark:hover:border-slate-600'
            }`}
          >
            <div className="flex items-center justify-between text-[10px] font-bold text-slate-500 dark:text-slate-400">
              <span className="truncate">{isEn ? 'All Logs' : 'ทั้งหมด (ALL)'}</span>
              <Boxes className="w-3 h-3 text-slate-500 dark:text-slate-400" />
            </div>
            <div className="mt-1 flex items-baseline justify-between">
              <span className="text-base sm:text-lg font-black font-mono text-slate-900 dark:text-white leading-none">
                {logStats.total}
              </span>
              <span className="text-[10px] text-slate-500 dark:text-slate-400 font-mono">100%</span>
            </div>
          </button>

          {/* 2. IN */}
          <button
            type="button"
            onClick={() => handleSelectStatusTab('IN')}
            className={`p-1.5 sm:p-2 rounded-lg border text-left transition-all relative overflow-hidden flex flex-col justify-between ${
              activeStatusKey === 'IN'
                ? 'bg-emerald-50 dark:bg-emerald-500/20 border-emerald-500 text-emerald-800 dark:text-emerald-300 ring-1 ring-emerald-500'
                : 'bg-slate-50 dark:bg-slate-800/80 border-slate-200 dark:border-slate-700/80 text-slate-700 dark:text-slate-300 hover:bg-emerald-50/70 dark:hover:bg-emerald-950/30 hover:border-emerald-300 dark:hover:border-emerald-700/60'
            }`}
          >
            <div className="flex items-center justify-between text-[10px] font-bold">
              <span className="flex items-center gap-1 text-emerald-700 dark:text-emerald-400 truncate">
                <ArrowDownRight className="w-3 h-3 text-emerald-700 dark:text-emerald-400 shrink-0" />
                {isEn ? 'Inbound (IN)' : 'รับเข้า (IN)'}
              </span>
              <span className="text-[9px] text-slate-500 dark:text-slate-400 font-mono">{logStats.inQty.toLocaleString()} {isEn ? 'pcs' : 'ชิ้น'}</span>
            </div>
            <div className="mt-1 flex items-baseline justify-between">
              <span className="text-base sm:text-lg font-black font-mono text-emerald-700 dark:text-emerald-400 leading-none">
                {logStats.inCount}
              </span>
              <span className="text-[10px] text-emerald-600 dark:text-emerald-400/80 font-mono">{logStats.inPct}%</span>
            </div>
          </button>

          {/* 3. OUT */}
          <button
            type="button"
            onClick={() => handleSelectStatusTab('OUT')}
            className={`p-1.5 sm:p-2 rounded-lg border text-left transition-all relative overflow-hidden flex flex-col justify-between ${
              activeStatusKey === 'OUT'
                ? 'bg-sky-50 dark:bg-sky-500/20 border-sky-500 text-sky-800 dark:text-sky-300 ring-1 ring-sky-500'
                : 'bg-slate-50 dark:bg-slate-800/80 border-slate-200 dark:border-slate-700/80 text-slate-700 dark:text-slate-300 hover:bg-sky-50/70 dark:hover:bg-sky-950/30 hover:border-sky-300 dark:hover:border-sky-700/60'
            }`}
          >
            <div className="flex items-center justify-between text-[10px] font-bold">
              <span className="flex items-center gap-1 text-sky-700 dark:text-sky-400 truncate">
                <ArrowUpRight className="w-3 h-3 text-sky-700 dark:text-sky-400 shrink-0" />
                {isEn ? 'Outbound (OUT)' : 'เบิกออก (OUT)'}
              </span>
              <span className="text-[9px] text-slate-500 dark:text-slate-400 font-mono">{logStats.outQty.toLocaleString()} {isEn ? 'pcs' : 'ชิ้น'}</span>
            </div>
            <div className="mt-1 flex items-baseline justify-between">
              <span className="text-base sm:text-lg font-black font-mono text-sky-700 dark:text-sky-400 leading-none">
                {logStats.outCount}
              </span>
              <span className="text-[10px] text-sky-600 dark:text-sky-400/80 font-mono">{logStats.outPct}%</span>
            </div>
          </button>

          {/* 3B. TRANSFER */}
          <button
            type="button"
            onClick={() => handleSelectStatusTab('TRANSFER')}
            className={`p-1.5 sm:p-2 rounded-lg border text-left transition-all relative overflow-hidden flex flex-col justify-between ${
              activeStatusKey === 'TRANSFER'
                ? 'bg-purple-50 dark:bg-purple-500/20 border-purple-500 text-purple-800 dark:text-purple-300 ring-1 ring-purple-500'
                : 'bg-slate-50 dark:bg-slate-800/80 border-slate-200 dark:border-slate-700/80 text-slate-700 dark:text-slate-300 hover:bg-purple-50/70 dark:hover:bg-purple-950/30 hover:border-purple-300 dark:hover:border-purple-700/60'
            }`}
          >
            <div className="flex items-center justify-between text-[10px] font-bold">
              <span className="flex items-center gap-1 text-purple-700 dark:text-purple-400 truncate">
                <ArrowRightLeft className="w-3 h-3 text-purple-700 dark:text-purple-400 shrink-0" />
                {isEn ? 'Transfer' : 'ย้ายพิกัด (TRANSFER)'}
              </span>
              <span className="text-[9px] text-slate-500 dark:text-slate-400 font-mono">{logStats.transferQty.toLocaleString()} {isEn ? 'pcs' : 'ชิ้น'}</span>
            </div>
            <div className="mt-1 flex items-baseline justify-between">
              <span className="text-base sm:text-lg font-black font-mono text-purple-700 dark:text-purple-400 leading-none">
                {logStats.transferCount}
              </span>
              <span className="text-[10px] text-purple-600 dark:text-purple-400/80 font-mono">{logStats.transferPct}%</span>
            </div>
          </button>

          {/* 4. DONE */}
          <button
            type="button"
            onClick={() => handleSelectStatusTab('DONE')}
            className={`p-1.5 sm:p-2 rounded-lg border text-left transition-all relative overflow-hidden flex flex-col justify-between ${
              activeStatusKey === 'DONE'
                ? 'bg-green-50 dark:bg-green-500/20 border-green-500 text-green-800 dark:text-green-300 ring-1 ring-green-500'
                : 'bg-slate-50 dark:bg-slate-800/80 border-slate-200 dark:border-slate-700/80 text-slate-700 dark:text-slate-300 hover:bg-green-50/70 dark:hover:bg-green-950/30 hover:border-green-300 dark:hover:border-green-700/60'
            }`}
          >
            <div className="flex items-center justify-between text-[10px] font-bold">
              <span className="flex items-center gap-1 text-green-700 dark:text-green-400 truncate">
                <CheckCircle2 className="w-3 h-3 text-green-700 dark:text-green-400 shrink-0" />
                {isEn ? 'Done' : 'เสร็จสิ้น (DONE)'}
              </span>
              <span className="text-[9px] text-slate-500 dark:text-slate-400 font-mono">{logStats.donePct}%</span>
            </div>
            <div className="mt-1 flex items-baseline justify-between">
              <span className="text-base sm:text-lg font-black font-mono text-green-700 dark:text-green-400 leading-none">
                {logStats.doneCount}
              </span>
              <span className="text-[10px] text-green-600 dark:text-green-400/80 font-mono">{isEn ? 'Done' : 'สำเร็จ'}</span>
            </div>
          </button>

          {/* 5. DISCREPANCY */}
          <button
            type="button"
            onClick={() => handleSelectStatusTab('DISCREPANCY')}
            className={`p-1.5 sm:p-2 rounded-lg border text-left transition-all relative overflow-hidden flex flex-col justify-between ${
              activeStatusKey === 'DISCREPANCY'
                ? 'bg-amber-50 dark:bg-amber-500/20 border-amber-500 text-amber-800 dark:text-amber-300 ring-1 ring-amber-500'
                : 'bg-slate-50 dark:bg-slate-800/80 border-slate-200 dark:border-slate-700/80 text-slate-700 dark:text-slate-300 hover:bg-amber-50/70 dark:hover:bg-amber-950/30 hover:border-amber-300 dark:hover:border-amber-700/60'
            }`}
          >
            <div className="flex items-center justify-between text-[10px] font-bold">
              <span className="flex items-center gap-1 text-amber-700 dark:text-amber-400 truncate">
                <AlertTriangle className="w-3 h-3 text-amber-700 dark:text-amber-400 shrink-0" />
                {isEn ? 'Gap ≠ 0' : 'ยอดต่าง (Gap ≠ 0)'}
              </span>
              <span className="text-[9px] text-slate-500 dark:text-slate-400 font-mono">Discrepancy</span>
            </div>
            <div className="mt-1 flex items-baseline justify-between">
              <span className="text-base sm:text-lg font-black font-mono text-amber-700 dark:text-amber-400 leading-none">
                {logStats.discrepancyCount}
              </span>
              <span className="text-[10px] text-amber-600 dark:text-amber-400/80 font-mono">
                {logStats.discrepancyCount > 0 ? (isEn ? 'Variance' : 'พบยอดต่าง') : (isEn ? 'OK' : 'ปกติ')}
              </span>
            </div>
          </button>

          {/* 5B. EDITED */}
          <button
            type="button"
            onClick={() => handleSelectStatusTab('EDITED')}
            className={`p-1.5 sm:p-2 rounded-lg border text-left transition-all relative overflow-hidden flex flex-col justify-between ${
              activeStatusKey === 'EDITED'
                ? 'bg-orange-50 dark:bg-orange-500/20 border-orange-500 text-orange-800 dark:text-orange-300 ring-1 ring-orange-500'
                : 'bg-slate-50 dark:bg-slate-800/80 border-slate-200 dark:border-slate-700/80 text-slate-700 dark:text-slate-300 hover:bg-orange-50/70 dark:hover:bg-orange-950/30 hover:border-orange-300 dark:hover:border-orange-700/60'
            }`}
          >
            <div className="flex items-center justify-between text-[10px] font-bold">
              <span className="flex items-center gap-1 text-orange-700 dark:text-orange-400 truncate">
                <Pencil className="w-3 h-3 text-orange-700 dark:text-orange-400 shrink-0" />
                {isEn ? 'Edited' : 'แก้ไขข้อมูล'}
              </span>
              <span className="text-[9px] text-slate-500 dark:text-slate-400 font-mono">{logStats.editedPct}%</span>
            </div>
            <div className="mt-1 flex items-baseline justify-between">
              <span className="text-base sm:text-lg font-black font-mono text-orange-700 dark:text-orange-400 leading-none">
                {logStats.editedCount}
              </span>
              <span className="text-[10px] text-orange-600 dark:text-orange-400/80 font-mono">{isEn ? 'Edited' : 'แก้ไขแล้ว'}</span>
            </div>
          </button>

          {/* 6. WAIT_QR */}
          <button
            type="button"
            onClick={() => handleSelectStatusTab('WAIT_QR')}
            className={`p-1.5 sm:p-2 rounded-lg border text-left transition-all relative overflow-hidden flex flex-col justify-between ${
              activeStatusKey === 'WAIT_QR'
                ? 'bg-yellow-50 dark:bg-yellow-500/20 border-yellow-500 text-yellow-800 dark:text-yellow-300 ring-1 ring-yellow-500'
                : 'bg-slate-50 dark:bg-slate-800/80 border-slate-200 dark:border-slate-700/80 text-slate-700 dark:text-slate-300 hover:bg-yellow-50/70 dark:hover:bg-yellow-950/30 hover:border-yellow-300 dark:hover:border-yellow-700/60'
            }`}
          >
            <div className="flex items-center justify-between text-[10px] font-bold">
              <span className="flex items-center gap-1 text-yellow-700 dark:text-yellow-400 truncate">
                <Clock className="w-3 h-3 text-yellow-700 dark:text-yellow-400 shrink-0" />
                {isEn ? 'Wait QR' : 'รอ QR (WAIT)'}
              </span>
              <span className="text-[9px] text-slate-500 dark:text-slate-400 font-mono">{logStats.waitQrPct}%</span>
            </div>
            <div className="mt-1 flex items-baseline justify-between">
              <span className="text-base sm:text-lg font-black font-mono text-yellow-700 dark:text-yellow-400 leading-none">
                {logStats.waitQrCount}
              </span>
              <span className="text-[10px] text-yellow-700/80 dark:text-yellow-400/80 font-mono">{isEn ? 'Pending' : 'รอดำเนินการ'}</span>
            </div>
          </button>
        </div>
      </div>

      {/* 🔍 Compact Search & Filter Toolbar */}
      <div className="shrink-0 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-2.5 sm:p-3 text-slate-800 dark:text-white shadow-xs space-y-2.5">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          {/* Search Bar */}
          <div className="relative flex-1 min-w-[160px]">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder={isEn ? 'Search Part No., Locator, QR...' : 'ค้นหา Part No., Locator, QR...'}
              className="w-full bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 focus:border-blue-500 rounded-lg pl-8 pr-7 py-1 text-xs text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none"
            />
            {searchTerm && (
              <button
                onClick={() => setSearchTerm('')}
                className="absolute right-2 top-1/2 -translate-y-1/2 p-0.5 text-slate-400 hover:text-slate-700 dark:hover:text-white"
              >
                ✕
              </button>
            )}
          </div>

          {/* Type Filter */}
          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className="bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 font-bold px-2 py-1 rounded-lg text-xs focus:outline-none focus:border-blue-500"
          >
            <option value="ALL">{isEn ? 'All Types' : 'ทุกประเภท (IN/OUT/TRANSFER)'}</option>
            <option value="IN">{isEn ? 'Inbound (IN)' : 'รับเข้า (IN)'}</option>
            <option value="OUT">{isEn ? 'Outbound (OUT)' : 'เบิกออก (OUT)'}</option>
            <option value="TRANSFER">{isEn ? 'Transfer (TRANSFER)' : 'ย้ายพิกัด (TRANSFER)'}</option>
          </select>

          {/* Zone Filter */}
          <select
            value={zoneFilter}
            onChange={(e) => setZoneFilter(e.target.value)}
            className="bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 font-bold px-2 py-1 rounded-lg text-xs focus:outline-none focus:border-blue-500"
          >
            <option value="ALL">{isEn ? 'All Zones' : 'ทุกโซน/ทุกคลัง'}</option>
            <optgroup label={isEn ? 'Main Campus Zones' : 'โซนหลัก (Main Campus Zones)'}>
              <option value="A2">{isEn ? 'Plant A2 (Flow Rail DA2D-1)' : 'โรง 2: A2 (รางเลื่อน DA2D-1)'}</option>
              <option value="A4_FLOOR">{isEn ? 'Plant A4 Floor (DA4D-1)' : 'โรง 4: A4 วางพื้น (DA4D-1)'}</option>
              <option value="A4_RACK">{isEn ? 'Plant A4 Rack (B-K)' : 'โรง 4: A4 แร็ค (Selective B-K)'}</option>
              <option value="A5">{isEn ? 'A5 Canopy (Tents 1-4)' : 'ลานเต็นท์ A5 (Tents 1-4)'}</option>
              <option value="CY3">{isEn ? 'CY3 Rack Yard (4-Tier)' : 'เต็นท์คลัง CY3 (4-Tier Racks)'}</option>
            </optgroup>
            <optgroup label="Selective Racks (A4)">
              {(['B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K'] as StorageZone[]).map((z) => (
                <option key={z} value={z}>Rack {z}</option>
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
            {availableLogLines.map((ln) => (
              <option key={ln} value={ln}>Line {ln}</option>
            ))}
          </select>

          {/* Gap Filter */}
          <select
            value={gapFilter}
            onChange={(e) => setGapFilter(e.target.value)}
            className="bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 font-bold px-2 py-1 rounded-lg text-xs focus:outline-none focus:border-blue-500"
          >
            <option value="ALL">{isEn ? 'All Gaps' : 'Gap ทั้งหมด'}</option>
            <option value="MATCH">{isEn ? 'Match (Gap = 0)' : 'ยอดตรง (Gap = 0)'}</option>
            <option value="DISCREPANCY">{isEn ? 'Variance (Gap ≠ 0)' : 'ยอดต่าง (Gap ≠ 0)'}</option>
          </select>
        </div>

        {/* Row 2: Status Summary Counter & Reset */}
        <div className="pt-2 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2">
            <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">
              {isEn
                ? <>Showing <strong className="text-slate-900 dark:text-white font-bold">{filteredLogs.length}</strong> of {logs.length} logs</>
                : <>แสดง <strong className="text-slate-900 dark:text-white font-bold">{filteredLogs.length}</strong> จาก {logs.length} รายการ</>}
            </span>
          </div>

          <div className="flex items-center gap-1.5 ml-auto">
            {(searchTerm || statusFilter !== 'ALL' || typeFilter !== 'ALL' || zoneFilter !== 'ALL' || lineFilter !== 'ALL' || gapFilter !== 'ALL') && (
              <button
                onClick={() => {
                  setSearchTerm('');
                  setStatusFilter('ALL');
                  setTypeFilter('ALL');
                  setZoneFilter('ALL');
                  setLineFilter('ALL');
                  setGapFilter('ALL');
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

      {activeView === 'MOVEMENT' ? (
        <>
          {/* Logs Data Table */}
          <div className="flex-1 min-h-[260px] overflow-auto rounded-lg border border-slate-200 bg-white">
            <table className="w-full text-left text-xs text-slate-700">

          <thead className="sticky top-0 z-10 bg-slate-50 text-slate-600 font-bold uppercase text-[11px] border-b border-slate-200 shadow-xs">
            <tr>
              <th className="px-3.5 py-3 whitespace-nowrap">{isEn ? 'Type' : 'ประเภท'}</th>
              <th className="px-3.5 py-3 whitespace-nowrap">Scan Input (QR String)</th>
              <th className="px-3.5 py-3 whitespace-nowrap">{isEn ? 'Part No. (Model)' : 'Model HE'}</th>
              <th className="px-3.5 py-3 whitespace-nowrap">{isEn ? 'Locator (Rack & Level)' : 'ตำแหน่ง (Rack & ชั้น)'}</th>
              <th className="px-3.5 py-3 text-right whitespace-nowrap">Qty Check</th>
              <th className="px-3.5 py-3 text-right whitespace-nowrap">Actual Qty</th>
              <th className="px-3.5 py-3 text-right whitespace-nowrap">Gap</th>
              <th className="px-3.5 py-3 text-right whitespace-nowrap">{isEn ? 'Balance Qty' : 'ยอดคงเหลือ'}</th>
              <th className="px-3.5 py-3 whitespace-nowrap">Line</th>
              <th className="px-3.5 py-3 whitespace-nowrap">{isEn ? 'Status' : 'สถานะ (Status)'}</th>
              <th className="px-3.5 py-3 whitespace-nowrap">{isEn ? 'Main Zone' : 'ชื่อโซนหลัก'}</th>
              <th className="px-3.5 py-3 text-right whitespace-nowrap">{isEn ? 'Capacity' : 'จำนวนความจุ'}</th>
              <th className="px-3.5 py-3 whitespace-nowrap">{isEn ? 'Prod Date' : 'วันที่ผลิต'}</th>
              <th className="px-3.5 py-3 whitespace-nowrap">{isEn ? 'Inbound Date' : 'วันที่รับเข้าจริง'}</th>
              <th className="px-3.5 py-3 whitespace-nowrap">{isEn ? 'Remark' : 'หมายเหตุ'}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {filteredLogs.length > 0 ? (
              filteredLogs.map((log) => {
                const locInfo = parseLocator(log.locatorCode);
                const ref = resolveMovementReference(log);
                const mainZoneLabel = resolveMainZoneName(log.locatorCode, log.locatorGroup, isEn);

                return (
                  <tr key={log.id} className="hover:bg-slate-50 transition-colors">
                    {/* Type IN / OUT / TRANSFER */}
                    <td className="px-3.5 py-2.5">
                      {log.type === 'IN' ? (
                        <span className="inline-flex items-center space-x-1 px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 font-extrabold border border-emerald-200 text-[10px]">
                          <ArrowDownRight className="w-3 h-3 text-emerald-600" />
                          <span>{isEn ? 'IN' : 'รับเข้า IN'}</span>
                        </span>
                      ) : log.type === 'TRANSFER' ? (
                        <span className="inline-flex items-center space-x-1 px-2 py-0.5 rounded bg-purple-50 text-purple-700 font-extrabold border border-purple-200 text-[10px]">
                          <ArrowRightLeft className="w-3 h-3 text-purple-600" />
                          <span>{isEn ? 'TRANSFER' : 'ย้ายพิกัด TRANSFER'}</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center space-x-1 px-2 py-0.5 rounded bg-sky-50 text-sky-700 font-extrabold border border-sky-200 text-[10px]">
                          <ArrowUpRight className="w-3 h-3 text-sky-600" />
                          <span>{isEn ? 'OUT' : 'เบิกออก OUT'}</span>
                        </span>
                      )}
                    </td>

                    {/* Scan Input */}
                    <td className="px-3.5 py-2.5 font-mono text-[11px] text-blue-700 font-semibold max-w-xs truncate">
                      {log.scanInput}
                    </td>

                    {/* Model HE */}
                    <td className="px-3.5 py-2.5 font-mono font-bold text-slate-900">
                      {log.modelHE}
                    </td>

                    {/* Locator - Separated Rack & Level + Transfer Origin -> Destination */}
                    <td className="px-3.5 py-2.5">
                      <div className="flex items-center space-x-1.5 flex-wrap gap-y-1">
                        <span className="px-2 py-0.5 rounded bg-blue-100 text-blue-900 font-extrabold text-[10px] border border-blue-200">
                          {locInfo ? locInfo.label : log.locatorCode}
                        </span>
                        {locInfo && (
                          <span className="px-2 py-0.5 rounded bg-amber-100 text-amber-900 font-extrabold text-[10px] border border-amber-200">
                            {locInfo.levelLabel}
                          </span>
                        )}
                      </div>
                      <div className="text-[10px] text-slate-500 font-mono mt-0.5">
                        {log.locatorCode}
                      </div>
                      {log.type === 'TRANSFER' && log.locatorDetail && (
                        <div className="text-[10px] text-purple-700 font-semibold mt-0.5">
                          {log.locatorDetail}
                        </div>
                      )}
                    </td>

                    {/* Quantities */}
                    <td className={`px-3.5 py-2.5 text-right ${ref.hasReference ? 'font-mono tabular-nums font-bold text-slate-800' : 'text-[11px] font-medium text-slate-400'}`}>
                      {ref.qtyCheckText}
                    </td>

                    <td className="px-3.5 py-2.5 text-right font-mono tabular-nums font-bold text-emerald-600">
                      {log.actualQty}
                    </td>

                    <td className={`px-3.5 py-2.5 text-right font-mono tabular-nums font-bold ${ref.isDiscrepancy ? 'text-amber-600' : 'text-slate-400'}`}>
                      {ref.hasReference ? ref.gapText : NO_GAP_LABEL}
                    </td>

                    <td className="px-3.5 py-2.5 text-right font-mono tabular-nums font-extrabold text-slate-900">
                      {log.balanceQty}
                    </td>

                    {/* Line */}
                    <td className="px-3.5 py-2.5">
                      <span className="px-2 py-0.5 rounded bg-indigo-50 text-indigo-700 font-bold text-[10px] border border-indigo-200">
                        {log.useLine}
                      </span>
                    </td>

                    {/* Status */}
                    <td className="px-3.5 py-2.5">
                      {log.scanStatus === 'EDITED' ? (
                        <div className="space-y-0.5">
                          <span className="inline-flex items-center space-x-1 px-2 py-0.5 rounded bg-amber-50 dark:bg-amber-500/15 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-500/40 text-[11px] font-bold whitespace-nowrap">
                            <Pencil className="w-3 h-3 text-amber-600 dark:text-amber-400 shrink-0" />
                            <span className="font-mono tabular-nums">{formatEditedStatusLabel(log.editedAt, log.createdOn, isEn)}</span>
                          </span>
                          {log.editSummary && (
                            <div className="text-[10px] text-slate-500 dark:text-slate-400 font-medium max-w-[240px] truncate" title={log.editSummary}>
                              {log.editSummary}
                            </div>
                          )}
                        </div>
                      ) : log.scanStatus === 'DONE' ? (
                        <span className="inline-flex items-center space-x-1 text-emerald-600 text-[11px] font-bold whitespace-nowrap">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>{isEn ? 'DONE' : 'DONE | เสร็จสิ้น'}</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center space-x-1 text-amber-600 text-[11px] font-bold whitespace-nowrap">
                          <Clock className="w-3.5 h-3.5" />
                          <span>{isEn ? 'WAIT QR' : 'WAIT QR | รอสแกน'}</span>
                        </span>
                      )}
                    </td>

                    {/* Main Zone Name */}
                    <td className="px-3.5 py-2.5 whitespace-nowrap">
                      <span className="inline-flex items-center px-2 py-0.5 rounded bg-slate-100 text-slate-800 font-bold text-[10.5px] border border-slate-200">
                        {mainZoneLabel}
                      </span>
                    </td>

                    {/* Pallet Std Capacity */}
                    <td className="px-3.5 py-2.5 text-right font-mono tabular-nums font-bold text-slate-700 whitespace-nowrap">
                      {log.stdQtyPerPallet && log.stdQtyPerPallet > 0
                        ? `${log.stdQtyPerPallet.toLocaleString()} ${isEn ? 'pcs/PL' : 'ชิ้น/PL'}`
                        : '-'}
                    </td>

                    {/* Production Date */}
                    <td className="px-3.5 py-2.5 font-mono tabular-nums text-[11px] text-slate-700 whitespace-nowrap">
                      {formatDateDDMMYYYY(log.productionDate)}
                    </td>

                    {/* Actual Inbound Date */}
                    <td className="px-3.5 py-2.5 font-mono tabular-nums text-[11px] text-slate-700 whitespace-nowrap">
                      {formatDateDDMMYYYY(log.inboundDate)}
                    </td>

                    {/* Remark */}
                    <td className="px-3.5 py-2.5 text-[11px] text-slate-600 max-w-[220px] truncate" title={log.remark || ''}>
                      {log.remark?.trim() ? log.remark : '-'}
                    </td>
                  </tr>
                );
              })
            ) : (
              <tr>
                <td colSpan={15} className="py-8 text-center text-slate-500 font-medium">
                  {isEn ? 'No movement logs match your filter criteria.' : 'ไม่พบรายการสแกนตรงกับเงื่อนไขการค้นหา'}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
        </>
      ) : (
        <div className="flex-1 min-h-0 overflow-auto rounded-lg border border-slate-200 bg-white">
          <table className="w-full text-left text-xs text-slate-700">
            <thead className="sticky top-0 z-10 bg-slate-50 text-slate-600 font-bold uppercase text-[11px] border-b border-slate-200 shadow-xs">
              <tr>
                <th className="px-3.5 py-3">Timestamp</th>
                <th className="px-3.5 py-3">Action</th>
                <th className="px-3.5 py-3">Model HE</th>
                <th className="px-3.5 py-3">Locator</th>
                <th className="px-3.5 py-3">Old Value</th>
                <th className="px-3.5 py-3">New Value</th>
                <th className="px-3.5 py-3">User</th>
                <th className="px-3.5 py-3">Reason</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {auditLogs.length > 0 ? (
                auditLogs.map((log) => (
                  <tr key={log.id} className="hover:bg-blue-50/50 transition-colors">
                    <td className="px-3.5 py-2.5 font-mono text-[10px] whitespace-nowrap text-slate-500">
                      {new Date(log.timestamp).toLocaleString()}
                    </td>
                    <td className="px-3.5 py-2.5">
                      <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-100 text-amber-700">
                        {log.action}
                      </span>
                    </td>
                    <td className="px-3.5 py-2.5 font-bold text-blue-700">{log.modelHE}</td>
                    <td className="px-3.5 py-2.5 font-mono">{log.locatorCode}</td>
                    <td className="px-3.5 py-2.5 text-rose-600 font-mono text-[10px]">{log.oldValue}</td>
                    <td className="px-3.5 py-2.5 text-emerald-600 font-mono text-[10px]">{log.newValue}</td>
                    <td className="px-3.5 py-2.5 font-bold text-slate-500">{log.user || 'System'}</td>
                    <td className="px-3.5 py-2.5 text-slate-500 italic">{log.reason || '-'}</td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-slate-500 font-medium">
                    {isEn ? 'No Audit Logs found.' : 'ไม่พบรายการ Audit Log'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
