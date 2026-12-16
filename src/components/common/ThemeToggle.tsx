import React from 'react';
import { Sun, Moon } from 'lucide-react';
import { useTheme } from '../../contexts/ThemeContext';
import { useTranslation } from '../../i18n/i18nContext';

export interface ThemeToggleProps {
  variant?: 'segmented' | 'compact';
  size?: 'xs' | 'sm' | 'md';
  surface?: 'auto' | 'dark';
  className?: string;
}

const SIZE_CLASSES: Record<'xs' | 'sm' | 'md', string> = {
  xs: 'px-2 py-0.5 text-[10px] leading-4',
  sm: 'px-2.5 py-1 text-[11px] leading-4',
  md: 'px-3 py-1.5 text-xs leading-4',
};

const ICON_SIZE_CLASSES: Record<'xs' | 'sm' | 'md', string> = {
  xs: 'w-3 h-3',
  sm: 'w-3.5 h-3.5',
  md: 'w-3.5 h-3.5',
};

export const ThemeToggle: React.FC<ThemeToggleProps> = ({
  variant = 'compact',
  size = 'xs',
  surface = 'auto',
  className = '',
}) => {
  const { themeMode, setThemeMode, toggleTheme } = useTheme();
  const { language } = useTranslation();
  const isEn = language === 'en';
  const isDark = themeMode === 'dark';

  const switchToLightLabel = isEn ? 'Switch to Light Mode' : 'สลับเป็นโหมดสว่าง (Light Mode)';
  const switchToDarkLabel = isEn ? 'Switch to Dark Mode' : 'สลับเป็นโหมดมืด (Dark Mode)';

  if (variant === 'compact') {
    const surfaceClasses =
      surface === 'dark'
        ? 'bg-slate-950/75 border-white/15 text-slate-200 hover:border-sky-400/65 hover:bg-sky-500/15 hover:text-white'
        : 'bg-slate-100 hover:bg-slate-200/80 border-slate-300 text-slate-700 hover:text-slate-950 hover:border-sky-500/60 dark:bg-slate-950/75 dark:border-white/15 dark:text-slate-200 dark:hover:border-sky-400/65 dark:hover:bg-sky-500/15 dark:hover:text-white';

    return (
      <button
        type="button"
        onClick={toggleTheme}
        title={isDark ? switchToLightLabel : switchToDarkLabel}
        aria-label={isDark ? switchToLightLabel : switchToDarkLabel}
        aria-pressed={!isDark}
        className={`inline-flex items-center justify-center gap-1 rounded-xl border transition-all duration-150 cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/70 ${
          size === 'xs' ? 'h-7 px-2 text-[10px]' : size === 'sm' ? 'h-8 px-2.5 text-[11px]' : 'h-9 px-3 text-xs'
        } ${surfaceClasses} ${className}`}
      >
        {isDark ? (
          <Moon className={`${ICON_SIZE_CLASSES[size]} text-sky-400 shrink-0`} />
        ) : (
          <Sun className={`${ICON_SIZE_CLASSES[size]} text-amber-500 shrink-0`} />
        )}
        <span className="font-bold tracking-wide uppercase">
          {isDark ? 'Dark' : 'Light'}
        </span>
      </button>
    );
  }

  const containerClasses =
    surface === 'dark'
      ? 'bg-slate-950/80 border-white/15 shadow-inner'
      : 'bg-slate-100 border-slate-200 shadow-xs dark:bg-slate-950/80 dark:border-white/15 dark:shadow-inner';

  return (
    <div
      role="group"
      aria-label={isEn ? 'Theme selector' : 'เลือกโหมดธีม'}
      className={`inline-flex items-center p-0.5 rounded-xl border backdrop-blur-md shrink-0 ${containerClasses} ${className}`}
    >
      <button
        type="button"
        onClick={() => setThemeMode('light')}
        aria-pressed={!isDark}
        title={switchToLightLabel}
        className={`flex-1 inline-flex items-center justify-center gap-1 font-bold tracking-wide rounded-[10px] transition-all duration-150 cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/70 ${
          SIZE_CLASSES[size]
        } ${
          !isDark
            ? surface === 'dark'
              ? 'bg-amber-400/25 text-amber-200 border border-amber-300/60 shadow-[0_0_12px_rgba(251,191,36,0.2)]'
              : 'bg-white text-slate-900 border border-slate-300 shadow-xs'
            : surface === 'dark'
              ? 'border border-transparent text-slate-400 hover:text-slate-100 hover:bg-white/[0.06]'
              : 'border border-transparent text-slate-500 hover:text-slate-900 hover:bg-white/60 dark:text-slate-400 dark:hover:text-slate-100 dark:hover:bg-white/[0.06]'
        }`}
      >
        <Sun className={`${ICON_SIZE_CLASSES[size]} ${!isDark ? 'text-amber-500' : 'text-current'} shrink-0`} />
        <span>Light</span>
      </button>
      <button
        type="button"
        onClick={() => setThemeMode('dark')}
        aria-pressed={isDark}
        title={switchToDarkLabel}
        className={`flex-1 inline-flex items-center justify-center gap-1 font-bold tracking-wide rounded-[10px] transition-all duration-150 cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/70 ${
          SIZE_CLASSES[size]
        } ${
          isDark
            ? 'bg-sky-500/25 text-white border border-sky-400/75 shadow-[0_0_12px_rgba(56,189,248,0.2)]'
            : surface === 'dark'
              ? 'border border-transparent text-slate-400 hover:text-slate-100 hover:bg-white/[0.06]'
              : 'border border-transparent text-slate-500 hover:text-slate-900 hover:bg-white/60 dark:text-slate-400 dark:hover:text-slate-100 dark:hover:bg-white/[0.06]'
        }`}
      >
        <Moon className={`${ICON_SIZE_CLASSES[size]} ${isDark ? 'text-sky-300' : 'text-current'} shrink-0`} />
        <span>Dark</span>
      </button>
    </div>
  );
};
