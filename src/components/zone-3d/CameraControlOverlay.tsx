import React from 'react';
import { 
  ArrowUp, 
  ArrowDown, 
  ArrowLeft, 
  ArrowRight, 
  Plus, 
  Minus, 
  RotateCcw,
  Compass
} from 'lucide-react';
import { useTranslation } from '../../i18n/i18nContext';

interface CameraControlOverlayProps {
  onPan: (dx: number, dz: number) => void;
  onZoom: (zoomIn: boolean) => void;
  onReset: () => void;
  onPreset?: (preset: string) => void;
  activePreset?: string;
  presets?: { key: string; label: string }[];
}

export const CameraControlOverlay: React.FC<CameraControlOverlayProps> = ({
  onPan,
  onZoom,
  onReset,
  onPreset,
  activePreset = 'ALL',
  presets
}) => {
  const { language } = useTranslation();
  const isEn = language === 'en';
  const resolvedPresets = presets ?? [
    { key: 'ALL', label: isEn ? 'Overview 45°' : 'ภาพรวม 45°' },
    { key: 'TOP_DOWN', label: isEn ? 'Top 85°' : 'แปลนบน 85°' },
    { key: 'FRONT', label: isEn ? 'Front 0°' : 'หน้าตรง 0°' },
    { key: 'SIDE', label: isEn ? 'Side View' : 'ด้านข้าง' }
  ];
  const panStep = 4.5;

  return (
    <>
      {/* Top-Right Camera Presets Bar */}
      {onPreset && resolvedPresets.length > 0 && (
        <div className="absolute top-3 right-3 pointer-events-auto z-20 flex items-center gap-1 bg-white/92 dark:bg-slate-900/90 backdrop-blur-md border border-slate-200/90 dark:border-slate-700/80 p-1 rounded-xl shadow-lg dark:shadow-2xl">
          <div className="flex items-center gap-1.5 px-2 py-0.5 text-[10.5px] font-bold text-slate-600 dark:text-slate-300 border-r border-slate-200 dark:border-slate-700">
            <Compass className="w-3.5 h-3.5 text-cyan-600 dark:text-cyan-400" />
            <span className="hidden sm:inline">{isEn ? '3D View' : 'มุมมองผัง 3D'}</span>
          </div>
          {resolvedPresets.map(p => (
            <button
              key={p.key}
              onClick={() => onPreset(p.key)}
              className={`px-3 py-1 text-[11px] font-bold rounded-lg transition-all shrink-0 ${
                activePreset === p.key 
                  ? 'bg-blue-600 text-white shadow-md ring-1 ring-blue-400/50' 
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100 dark:text-slate-300 dark:hover:text-white dark:hover:bg-slate-800'
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>
      )}

      {/* EDGE-ANCHORED PAN BUTTONS (No Central D-Pad blocking viewport) */}
      
      {/* 1. Top Edge Pan Up Button */}
      <div className="absolute top-16 left-1/2 -translate-x-1/2 pointer-events-auto z-20">
        <button
          onClick={() => onPan(0, -panStep)}
          className="px-3 py-1.5 bg-white/92 hover:bg-cyan-50 dark:bg-slate-900/90 dark:hover:bg-cyan-600/50 backdrop-blur-md border border-slate-200/90 hover:border-cyan-400 dark:border-slate-700/80 dark:hover:border-cyan-500 rounded-xl shadow-lg dark:shadow-xl text-slate-700 hover:text-cyan-700 dark:text-slate-200 dark:hover:text-white flex items-center gap-1.5 text-xs font-bold transition-all active:scale-95 group"
          title={isEn ? 'Pan Up' : 'เลื่อนมุมมองขึ้นด้านบน'}
          type="button"
        >
          <ArrowUp className="w-4 h-4 group-hover:-translate-y-0.5 transition-transform text-cyan-600 dark:text-cyan-400" />
          <span className="hidden sm:inline text-[11px]">{isEn ? 'Pan Up' : 'เลื่อนขึ้น'}</span>
        </button>
      </div>

      {/* 2. Bottom Edge Pan Down Button */}
      <div className="absolute bottom-16 left-1/2 -translate-x-1/2 pointer-events-auto z-20">
        <button
          onClick={() => onPan(0, panStep)}
          className="px-3 py-1.5 bg-white/92 hover:bg-cyan-50 dark:bg-slate-900/90 dark:hover:bg-cyan-600/50 backdrop-blur-md border border-slate-200/90 hover:border-cyan-400 dark:border-slate-700/80 dark:hover:border-cyan-500 rounded-xl shadow-lg dark:shadow-xl text-slate-700 hover:text-cyan-700 dark:text-slate-200 dark:hover:text-white flex items-center gap-1.5 text-xs font-bold transition-all active:scale-95 group"
          title={isEn ? 'Pan Down' : 'เลื่อนมุมมองลงด้านล่าง'}
          type="button"
        >
          <ArrowDown className="w-4 h-4 group-hover:translate-y-0.5 transition-transform text-cyan-600 dark:text-cyan-400" />
          <span className="hidden sm:inline text-[11px]">{isEn ? 'Pan Down' : 'เลื่อนลง'}</span>
        </button>
      </div>

      {/* 3. Left Edge Pan Left Button */}
      <div className="absolute left-3 top-1/2 -translate-y-1/2 pointer-events-auto z-20">
        <button
          onClick={() => onPan(-panStep, 0)}
          className="p-2.5 bg-white/92 hover:bg-cyan-50 dark:bg-slate-900/90 dark:hover:bg-cyan-600/50 backdrop-blur-md border border-slate-200/90 hover:border-cyan-400 dark:border-slate-700/80 dark:hover:border-cyan-500 rounded-xl shadow-lg dark:shadow-xl text-slate-700 hover:text-cyan-700 dark:text-slate-200 dark:hover:text-white flex items-center justify-center transition-all active:scale-95 group"
          title={isEn ? 'Pan Left' : 'เลื่อนมุมมองไปทางซ้าย'}
          type="button"
        >
          <ArrowLeft className="w-5 h-5 group-hover:-translate-x-0.5 transition-transform text-cyan-600 dark:text-cyan-400" />
        </button>
      </div>

      {/* 4. Right Edge Pan Right Button */}
      <div className="absolute right-3 top-1/2 -translate-y-1/2 pointer-events-auto z-20">
        <button
          onClick={() => onPan(panStep, 0)}
          className="p-2.5 bg-white/92 hover:bg-cyan-50 dark:bg-slate-900/90 dark:hover:bg-cyan-600/50 backdrop-blur-md border border-slate-200/90 hover:border-cyan-400 dark:border-slate-700/80 dark:hover:border-cyan-500 rounded-xl shadow-lg dark:shadow-xl text-slate-700 hover:text-cyan-700 dark:text-slate-200 dark:hover:text-white flex items-center justify-center transition-all active:scale-95 group"
          title={isEn ? 'Pan Right' : 'เลื่อนมุมมองไปทางขวา'}
          type="button"
        >
          <ArrowRight className="w-5 h-5 group-hover:translate-x-0.5 transition-transform text-cyan-600 dark:text-cyan-400" />
        </button>
      </div>

      {/* Bottom-Right Compact Zoom & Reset Dock */}
      <div className="absolute bottom-3 right-3 pointer-events-auto z-20 bg-white/92 dark:bg-slate-900/90 backdrop-blur-md border border-slate-200/90 dark:border-slate-700/80 p-1.5 rounded-xl shadow-lg dark:shadow-2xl flex items-center gap-1.5 text-slate-700 dark:text-slate-200">
        <button
          onClick={onReset}
          className="px-2.5 h-7 rounded-lg bg-blue-50 hover:bg-blue-600 border border-blue-200 hover:border-blue-600 text-blue-700 hover:text-white dark:bg-blue-600/30 dark:hover:bg-blue-600/60 dark:border-blue-500/60 dark:text-blue-300 dark:hover:text-white flex items-center justify-center transition-all active:scale-95 text-[11px] font-bold gap-1"
          title={isEn ? 'Reset camera view' : 'รีเซ็ตตำแหน่งกล้องเริ่มต้น'}
          type="button"
        >
          <RotateCcw className="w-3 h-3" />
          <span>{isEn ? 'Reset' : 'รีเซ็ต'}</span>
        </button>

        <div className="w-[1px] h-5 bg-slate-200 dark:bg-slate-700 mx-0.5" />

        <button
          onClick={() => onZoom(true)}
          className="w-7 h-7 rounded-lg bg-slate-100 hover:bg-slate-200 border border-slate-200 text-slate-700 hover:text-slate-900 dark:bg-slate-800 dark:hover:bg-slate-700 dark:border-slate-700 dark:text-slate-200 dark:hover:text-white flex items-center justify-center transition-all active:scale-95"
          title={isEn ? 'Zoom In' : 'ซูมเข้า (Zoom In)'}
          type="button"
        >
          <Plus className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
        </button>
        <button
          onClick={() => onZoom(false)}
          className="w-7 h-7 rounded-lg bg-slate-100 hover:bg-slate-200 border border-slate-200 text-slate-700 hover:text-slate-900 dark:bg-slate-800 dark:hover:bg-slate-700 dark:border-slate-700 dark:text-slate-200 dark:hover:text-white flex items-center justify-center transition-all active:scale-95"
          title={isEn ? 'Zoom Out' : 'ซูมออก (Zoom Out)'}
          type="button"
        >
          <Minus className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400" />
        </button>
      </div>
    </>
  );
};
