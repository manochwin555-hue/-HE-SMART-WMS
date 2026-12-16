import React from 'react';
import { Activity, Box, Zap } from 'lucide-react';
import { LODLevel } from './RackLODManager';

interface LODPerformanceBadgeProps {
  fps: number;
  lodLevel: LODLevel;
  distance?: number;
  highCount?: number;
  proxyCount?: number;
  className?: string;
}

export const LODPerformanceBadge: React.FC<LODPerformanceBadgeProps> = ({
  fps,
  lodLevel,
  distance,
  highCount,
  proxyCount,
  className = '',
}) => {
  // Determine FPS status color
  const fpsColor =
    fps >= 55 ? 'text-emerald-600 dark:text-emerald-400' : fps >= 30 ? 'text-amber-600 dark:text-amber-400' : 'text-rose-600 dark:text-rose-400';
  const pulseColor =
    fps >= 55 ? 'bg-emerald-500 dark:bg-emerald-400' : fps >= 30 ? 'bg-amber-500 dark:bg-amber-400' : 'bg-rose-500 dark:bg-rose-400';

  // Determine LOD badge color & label
  const lodBadgeConfig = {
    HIGH: {
      label: 'HIGH DETAIL',
      badgeClass: 'bg-cyan-50 text-cyan-700 border-cyan-200 dark:bg-cyan-500/15 dark:text-cyan-300 dark:border-cyan-500/30',
      iconClass: 'text-cyan-600 dark:text-cyan-400',
    },
    PROXY: {
      label: 'PROXY BOX (LOD)',
      badgeClass: 'bg-orange-50 text-orange-700 border-orange-200 dark:bg-orange-500/15 dark:text-orange-300 dark:border-orange-500/30',
      iconClass: 'text-orange-600 dark:text-orange-400',
    },
    HYBRID: {
      label: 'HYBRID LOD',
      badgeClass: 'bg-purple-50 text-purple-700 border-purple-200 dark:bg-purple-500/15 dark:text-purple-300 dark:border-purple-500/30',
      iconClass: 'text-purple-600 dark:text-purple-400',
    },
  }[lodLevel];

  return (
    <div
      className={`pointer-events-auto z-20 flex items-center gap-2 bg-white/92 dark:bg-slate-900/85 backdrop-blur-md border border-slate-200/90 dark:border-slate-700/80 px-2.5 py-1 rounded-xl shadow-lg text-[11px] font-mono select-none transition-all ${className}`}
    >
      {/* FPS Readout */}
      <div className="flex items-center gap-1.5 pr-2 border-r border-slate-200 dark:border-slate-700/70">
        <span className="relative flex h-2 w-2">
          <span
            className={`animate-ping absolute inline-flex h-full w-full rounded-full opacity-75 ${pulseColor}`}
          />
          <span className={`relative inline-flex rounded-full h-2 w-2 ${pulseColor}`} />
        </span>
        <span className={`font-bold ${fpsColor}`}>{fps}</span>
        <span className="text-[10px] text-slate-500 dark:text-slate-400 font-sans">FPS</span>
      </div>

      {/* LOD Status */}
      <div className="flex items-center gap-1.5">
        <Box className={`w-3 h-3 ${lodBadgeConfig.iconClass}`} />
        <span
          className={`px-1.5 py-0.5 rounded text-[9.5px] font-bold border tracking-wider ${lodBadgeConfig.badgeClass}`}
        >
          {lodBadgeConfig.label}
        </span>
      </div>

      {/* Distance or Ratio Metric */}
      {distance !== undefined && distance > 0 && (
        <span className="hidden sm:inline text-[10px] text-slate-500 dark:text-slate-400 pl-1 border-l border-slate-200 dark:border-slate-700/70 font-sans">
          {distance}m
        </span>
      )}

      {/* Optional mesh count readout */}
      {highCount !== undefined && proxyCount !== undefined && (
        <span className="hidden md:inline text-[9.5px] text-slate-500 dark:text-slate-400 font-sans">
          ({highCount}H / {proxyCount}P)
        </span>
      )}
    </div>
  );
};
