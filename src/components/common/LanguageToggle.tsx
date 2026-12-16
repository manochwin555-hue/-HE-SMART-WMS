import React from 'react';
import { useTranslation } from '../../i18n/i18nContext';
import { Language } from '../../i18n/types';

export interface LanguageToggleProps {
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

export const LanguageToggle: React.FC<LanguageToggleProps> = ({
  variant = 'segmented',
  size = 'sm',
  surface = 'auto',
  className = '',
}) => {
  const { language, setLanguage } = useTranslation();

  if (variant === 'compact') {
    const nextLang: Language = language === 'th' ? 'en' : 'th';
    const compactClasses =
      surface === 'dark'
        ? 'bg-slate-950/75 border-white/15 hover:border-sky-400/65 hover:bg-sky-500/15'
        : 'bg-slate-100 border-slate-300 hover:border-sky-500/60 hover:bg-slate-200/80 dark:bg-slate-950/75 dark:border-white/15 dark:hover:border-sky-400/65 dark:hover:bg-sky-500/15';
    const activeText = surface === 'dark' ? 'text-sky-300' : 'text-sky-700 dark:text-sky-300';
    const inactiveText = surface === 'dark' ? 'text-slate-500' : 'text-slate-400 dark:text-slate-500';
    const slashText = surface === 'dark' ? 'text-slate-600' : 'text-slate-300 dark:text-slate-600';

    return (
      <button
        type="button"
        onClick={() => setLanguage(nextLang)}
        title={language === 'th' ? 'Switch to English (EN)' : 'เปลี่ยนเป็นภาษาไทย (TH)'}
        aria-label={language === 'th' ? 'Switch to English' : 'เปลี่ยนเป็นภาษาไทย'}
        className={`w-11 h-10 flex items-center justify-center rounded-xl border transition-all duration-150 cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/70 ${compactClasses} ${className}`}
      >
        <span className="text-[11px] font-bold tracking-wider uppercase tabular-nums">
          <span className={language === 'th' ? activeText : inactiveText}>TH</span>
          <span className={`${slashText} mx-0.5`}>/</span>
          <span className={language === 'en' ? activeText : inactiveText}>EN</span>
        </span>
      </button>
    );
  }

  const options: Array<{ code: Language; label: string; title: string }> = [
    { code: 'th', label: 'TH', title: 'ภาษาไทย (TH)' },
    { code: 'en', label: 'EN', title: 'English (EN)' },
  ];

  const containerClasses =
    surface === 'dark'
      ? 'bg-slate-950/80 border-white/15 shadow-inner'
      : 'bg-slate-100 border-slate-200 shadow-xs dark:bg-slate-950/80 dark:border-white/15 dark:shadow-inner';

  return (
    <div
      role="group"
      aria-label={language === 'en' ? 'Language selector' : 'เลือกภาษา'}
      className={`inline-flex items-center p-0.5 rounded-xl border backdrop-blur-md shrink-0 ${containerClasses} ${className}`}
    >
      {options.map((opt) => {
        const isActive = language === opt.code;
        const activeClasses =
          surface === 'dark'
            ? 'bg-sky-500/25 text-white border border-sky-400/75 shadow-[0_0_12px_rgba(56,189,248,0.2)]'
            : 'bg-white text-sky-700 border border-sky-300 shadow-xs dark:bg-sky-500/25 dark:text-white dark:border-sky-400/75 dark:shadow-[0_0_12px_rgba(56,189,248,0.2)]';
        const inactiveClasses =
          surface === 'dark'
            ? 'border border-transparent text-slate-400 hover:text-slate-100 hover:bg-white/[0.06]'
            : 'border border-transparent text-slate-600 hover:text-slate-900 hover:bg-white/70 dark:text-slate-400 dark:hover:text-slate-100 dark:hover:bg-white/[0.06]';

        return (
          <button
            key={opt.code}
            type="button"
            onClick={() => setLanguage(opt.code)}
            aria-pressed={isActive}
            title={opt.title}
            className={`flex-1 text-center font-bold uppercase tracking-wider rounded-[10px] transition-all duration-150 cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/70 ${
              SIZE_CLASSES[size]
            } ${isActive ? activeClasses : inactiveClasses}`}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
};
