import React from 'react';
import { useTranslation } from '../../i18n/i18nContext';
import { Language } from '../../i18n/types';

export interface LanguageToggleProps {
  variant?: 'segmented' | 'compact';
  size?: 'xs' | 'sm' | 'md';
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
  className = '',
}) => {
  const { language, setLanguage } = useTranslation();

  if (variant === 'compact') {
    const nextLang: Language = language === 'th' ? 'en' : 'th';
    return (
      <button
        type="button"
        onClick={() => setLanguage(nextLang)}
        title={language === 'th' ? 'Switch to English (EN)' : 'เปลี่ยนเป็นภาษาไทย (TH)'}
        aria-label={language === 'th' ? 'Switch to English' : 'เปลี่ยนเป็นภาษาไทย'}
        className={`w-11 h-10 flex items-center justify-center rounded-xl bg-slate-950/75 border border-white/15 hover:border-sky-400/65 hover:bg-sky-500/15 transition-all duration-150 cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/70 ${className}`}
      >
        <span className="text-[11px] font-bold tracking-wider uppercase tabular-nums">
          <span className={language === 'th' ? 'text-sky-300' : 'text-slate-500'}>TH</span>
          <span className="text-slate-600 mx-0.5">/</span>
          <span className={language === 'en' ? 'text-sky-300' : 'text-slate-500'}>EN</span>
        </span>
      </button>
    );
  }

  const options: Array<{ code: Language; label: string; title: string }> = [
    { code: 'th', label: 'TH', title: 'ภาษาไทย (TH)' },
    { code: 'en', label: 'EN', title: 'English (EN)' },
  ];

  return (
    <div
      role="group"
      aria-label={language === 'en' ? 'Language selector' : 'เลือกภาษา'}
      className={`inline-flex items-center p-0.5 rounded-xl bg-slate-950/80 border border-white/15 backdrop-blur-md shadow-inner shrink-0 ${className}`}
    >
      {options.map((opt) => {
        const isActive = language === opt.code;
        return (
          <button
            key={opt.code}
            type="button"
            onClick={() => setLanguage(opt.code)}
            aria-pressed={isActive}
            title={opt.title}
            className={`flex-1 text-center font-bold uppercase tracking-wider rounded-[10px] transition-all duration-150 cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400/70 ${
              SIZE_CLASSES[size]
            } ${
              isActive
                ? 'bg-sky-500/25 text-white border border-sky-400/75 shadow-[0_0_12px_rgba(56,189,248,0.2)]'
                : 'border border-transparent text-slate-400 hover:text-slate-100 hover:bg-white/[0.06]'
            }`}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
};
