import React from 'react';
import { useTranslation } from '../i18n/i18nContext';
import { 
  Sparkles, 
  CheckCircle2, 
  XCircle, 
  Layers, 
  AlertTriangle, 
  QrCode, 
  TrendingUp, 
  ShieldCheck, 
  Cpu, 
  Database, 
  Smartphone,
  Zap
} from 'lucide-react';

export const SystemAdvicePanel: React.FC = () => {
  const { language } = useTranslation();
  const isEn = language === 'en';
  const comparison = [
    {
      topic: isEn ? '1. Warehouse Layout Visualization' : '1. การแสดงผลพื้นที่คลัง (Warehouse Layout)',
      odooIssue: isEn ? 'Flat 2D boxes; cannot inspect vertical rack levels.' : 'แสดงผลแบบ 2D มองไม่เห็นชั้นวางแนวตั้ง (Vertical Levels)',
      solution: isEn ? '3D Rack Inspector with 4 vertical levels (L1-L4), 360° rotation, and per-slot inspection.' : '3D Rack Inspector แยกความสูง 4 ชั้น (L1-L4) หมุนดู 360° และคลิกดูสินค้าทีละชั้นได้',
      status: 'SOLVED'
    },
    {
      topic: isEn ? '2. Data Reliability & Calculations' : '2. เสถียรภาพข้อมูล & สูตรคำนวณ (Data Reliability)',
      odooIssue: isEn ? '#BAD_EXPR formula errors in spreadsheets causing wrong stock balances.' : 'พบข้อผิดพลาด #BAD_EXPR ใน Spreadsheet ทำให้คำนวณยอดคงเหลือผิดพลาด',
      solution: isEn ? 'Strict TypeScript state validation for accurate IN, OUT, and Qty Gap calculations.' : 'TypeScript Data Validation คำนวณ ยอดรับ/ยอดจ่าย/Gap อัตโนมัติ แม่นยำ',
      status: 'SOLVED'
    },
    {
      topic: isEn ? '3. Aging & FIFO Control' : '3. ระบบควบคุมการหมดอายุ & FIFO',
      odooIssue: isEn ? 'Manual aging checks with no priority pick alerts for older stock.' : 'ต้องดูวันค้างคลังเอง ไม่มีระบบเตือนให้เบิกของเก่าก่อน',
      solution: isEn ? 'Automated FIFO Priority List alerting >28-day stock with quick-pick actions.' : 'FIFO Priority List เตือนสินค้าค้างเกินเกณฑ์ พร้อมปุ่มเลือกเบิกก่อนทันที',
      status: 'SOLVED'
    },
    {
      topic: isEn ? '4. High-Speed QR Scanning Workflow' : '4. ความเร็วในการสแกน QR (Scanning Workflow)',
      odooIssue: isEn ? 'Slow multi-field Odoo forms on the shop floor.' : 'ต้องเปิด Form Odoo กรอกหลายช่อง เสียเวลาหน้างาน',
      solution: isEn ? 'Quick Scan Drawer auto-parses Model, Date, Qty, and Line in one scan.' : 'Quick Scan Drawer ยิง QR ครั้งเดียวแยก Model, Date, Qty, Line อัตโนมัติ',
      status: 'SOLVED'
    },
    {
      topic: isEn ? '5. Discrepancy Audit (Label vs Actual)' : '5. การตรวจนับจำนวนจริง vs ป้าย (Discrepancy Audit)',
      odooIssue: isEn ? 'No automated flag when physical counts differ from labels (Qty Gap).' : 'ไม่มีระบบเตือนเมื่อจำนวนนับจริงไม่ตรงป้าย (Qty Gap)',
      solution: isEn ? 'Auto-isolates Qty Gaps and alerts warehouse supervisors before stock adjustment.' : 'คัดแยก Qty Gap และแจ้งเตือนหัวหน้าคลังเพื่ออนุมัติก่อนปรับยอด',
      status: 'SOLVED'
    }
  ];

  const recommendations = [
    {
      icon: Smartphone,
      title: isEn ? '1. Handheld PDA Support (Zebra/Honeywell)' : '1. รองรับเครื่องสแกน PDA (Zebra/Honeywell)',
      desc: isEn ? 'Mobile-first PWA UI for operators scanning QR codes directly at racks.' : 'UI แบบ Mobile-First และ PWA สำหรับเจ้าหน้าที่สแกน QR บนชั้นวาง Rack ได้สะดวก'
    },
    {
      icon: Database,
      title: isEn ? '2. Bi-directional Odoo ERP API Sync' : '2. เชื่อมต่อ API Sync สองทางกับ Odoo ERP',
      desc: isEn ? 'Webhook & REST API sync so WMS scans automatically update Odoo Stock Moves.' : 'Webhook และ REST API อัปเดต Stock Move ใน Odoo อัตโนมัติเมื่อสแกนใน WMS'
    },
    {
      icon: ShieldCheck,
      title: isEn ? '3. Automated Barcode / Locator Label Printing' : '3. ระบบพิมพ์ป้าย Barcode / Location อัตโนมัติ',
      desc: isEn ? 'Direct thermal label printing (Zebra/TSC) for rack locators like DA4D-1.05-E6-L4.' : 'พิมพ์สติ๊กเกอร์ (Zebra/TSC) สำหรับ QR Code ประจำช่อง Rack เช่น DA4D-1.05-E6-L4'
    },
    {
      icon: Cpu,
      title: isEn ? '4. AI Smart Location Assignment' : '4. AI Smart Location Assignment (แนะนำพิกัดอัจฉริยะ)',
      desc: isEn ? 'Suggests optimal empty rack slots by weight (heavy L1-L2, light L3-L4).' : 'แนะนำช่อง Rack ว่างที่เหมาะสมตามน้ำหนัก (ของหนัก L1-L2, ของเบา L3-L4)'
    }
  ];

  return (
    <div className="bg-white border border-slate-200 rounded-xl p-3.5 sm:p-5 lg:p-6 shadow-sm text-slate-900 space-y-4 sm:space-y-6 w-full min-w-0 max-w-full">
      {/* Header */}
      <div className="flex items-center space-x-3 pb-3 sm:pb-4 border-b border-slate-200">
        <div className="p-3 rounded-xl bg-blue-600 text-white shadow-sm">
          <Sparkles className="w-6 h-6" />
        </div>
        <div>
          <h2 className="text-xl font-bold text-slate-800">
            {isEn ? 'WMS Improvement Analysis & Roadmap' : 'รายงานวิเคราะห์และข้อเสนอแนะปรับปรุงระบบ WMS'}
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            {isEn
              ? 'Key improvements over legacy Odoo workflows and Smart Warehouse roadmap'
              : 'สรุปการแก้ไขข้อจำกัดจากระบบ Odoo เดิม และแนวทางสู่ Smart Warehouse'}
          </p>
        </div>
      </div>

      {/* Comparison Grid */}
      <div className="space-y-4">
        <h3 className="text-sm font-bold text-slate-800 flex items-center space-x-2">
          <Zap className="w-4 h-4 text-blue-600" />
          <span>{isEn ? 'Legacy Odoo Custom vs HE Smart WMS' : 'เปรียบเทียบระบบเดิม (Odoo Custom) vs ระบบใหม่ (HE Smart WMS)'}</span>
        </h3>

        <div className="grid grid-cols-1 gap-3">
          {comparison.map((item, idx) => (
            <div key={idx} className="bg-slate-50 p-4 rounded-xl border border-slate-200 space-y-2">
              <h4 className="font-bold text-sm text-slate-900">{item.topic}</h4>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                {/* Odoo Issue */}
                <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-red-900 flex items-start space-x-2">
                  <XCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                  <div>
                    <span className="font-bold text-red-800 block mb-0.5">{isEn ? 'Legacy Odoo Limitation:' : 'ข้อจำกัดของ Odoo เดิม:'}</span>
                    <span>{item.odooIssue}</span>
                  </div>
                </div>

                {/* Solution */}
                <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-lg text-emerald-900 flex items-start space-x-2">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  <div>
                    <span className="font-bold text-emerald-800 block mb-0.5">{isEn ? 'Smart WMS Solution:' : 'การปรับปรุงแก้ไขใหม่:'}</span>
                    <span>{item.solution}</span>
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Future Roadmap & Features */}
      <div className="pt-4 border-t border-slate-200 space-y-4">
        <h3 className="text-sm font-bold text-slate-800 flex items-center space-x-2">
          <TrendingUp className="w-4 h-4 text-amber-600" />
          <span>{isEn ? 'Future Roadmap Recommendations' : 'คำแนะนำฟังก์ชันเพิ่มเติมในอนาคต (Roadmap)'}</span>
        </h3>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {recommendations.map((rec, idx) => {
            const Icon = rec.icon;
            return (
              <div key={idx} className="bg-white p-4 rounded-xl border border-slate-200 hover:border-blue-300 shadow-sm transition-all space-y-2">
                <div className="flex items-center space-x-3">
                  <div className="p-2 rounded-lg bg-blue-50 text-blue-600 border border-blue-200">
                    <Icon className="w-5 h-5" />
                  </div>
                  <h4 className="font-bold text-xs text-slate-900">{rec.title}</h4>
                </div>
                <p className="text-xs text-slate-500 leading-relaxed pl-11">
                  {rec.desc}
                </p>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
