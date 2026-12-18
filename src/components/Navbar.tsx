import React, { useEffect, useState } from 'react';
import {
  QrCode,
  Maximize,
  Minimize,
  Menu,
  X,
  PanelLeftClose,
  PanelLeftOpen,
} from 'lucide-react';
import {
  IsoCampusOverviewIcon,
  IsoA4FloorIcon,
  IsoA4RackIcon,
  IsoA2FlowRailIcon,
  IsoA5TentIcon,
  IsoCY3HighBayTentIcon,
  IsoInventoryIcon,
  IsoMovementLogIcon,
  IsoMasterSettingsIcon,
  IsoNavIconProps,
} from './icons/NavIsometricIcons';
import { WarehouseFacility } from '../types';
import { useTranslation } from '../i18n/i18nContext';
import { LanguageToggle } from './common/LanguageToggle';
import { ThemeToggle } from './common/ThemeToggle';
import { useTabletViewport } from '../hooks/useTabletViewport';

interface NavbarProps {
  activeTab: string;
  setActiveTab: (tab: string) => void;
  onOpenScanner: () => void;
  onOpenIntegration?: () => void;
  agingCount: number;
  lowStockCount?: number;
  facilities?: WarehouseFacility[];
  activeFacilityId?: string;
  setActiveFacilityId?: (facilityId: string) => void;
  activeStation?: string;
  setActiveStation?: (stationId: string) => void;
  isFullscreen?: boolean;
  toggleFullscreen?: () => void;
  language?: string;
  setLanguage?: (lang: string) => void;
  isDarkMode?: boolean;
  toggleDarkMode?: () => void;
  themeMode?: 'light' | 'dark';
  setThemeMode?: (mode: 'light' | 'dark') => void;
}

export const Navbar: React.FC<NavbarProps> = ({
  activeTab,
  setActiveTab,
  onOpenScanner,
  lowStockCount = 0,
  isFullscreen = false,
  toggleFullscreen,
}) => {
  const { t } = useTranslation();
  const { sidebarMode, isCompactHeight } = useTabletViewport();
  const isDrawerMode = sidebarMode === 'drawer';

  const [manualCollapsed, setManualCollapsed] = useState<boolean | null>(null);
  const [isMobileOpen, setIsMobileOpen] = useState<boolean>(false);

  // Reset manual sidebar override whenever viewport mode changes (e.g., tablet rotation)
  useEffect(() => {
    setManualCollapsed(null);
    if (!isDrawerMode) {
      setIsMobileOpen(false);
    }
  }, [sidebarMode, isDrawerMode]);

  const isCollapsed = !isDrawerMode && (manualCollapsed !== null ? manualCollapsed : sidebarMode === 'rail');

  const triggerCanvasResize = () => {
    window.dispatchEvent(new Event('resize'));
    setTimeout(() => window.dispatchEvent(new Event('resize')), 150);
    setTimeout(() => window.dispatchEvent(new Event('resize')), 320);
  };

  useEffect(() => {
    triggerCanvasResize();
  }, [sidebarMode, isCollapsed]);

  const handleToggleCollapse = (collapsed: boolean) => {
    setManualCollapsed(collapsed);
    triggerCanvasResize();
  };

  const navItems: Array<{
    id: string;
    label: string;
    icon: React.FC<IsoNavIconProps>;
    count?: number;
  }> = [
    { id: 'campus_overview', label: t('navigation.blueprint'), icon: IsoCampusOverviewIcon },
    { id: 'flow_floor', label: t('navigation.flow'), icon: IsoA2FlowRailIcon },
    { id: 'a4_floor', label: t('navigation.a4_floor'), icon: IsoA4FloorIcon },
    { id: 'a4_rack', label: t('navigation.a4_rack'), icon: IsoA4RackIcon },
    { id: 'tent_layout', label: t('navigation.tent'), icon: IsoA5TentIcon },
    { id: 'cy3_layout', label: t('navigation.cy3'), icon: IsoCY3HighBayTentIcon },
    { id: 'inventory', label: t('navigation.inventory'), icon: IsoInventoryIcon, count: lowStockCount },
    { id: 'logs', label: t('navigation.logs'), icon: IsoMovementLogIcon },
    { id: 'master', label: t('navigation.master'), icon: IsoMasterSettingsIcon },
  ];

  const compactRailItem = isCollapsed || isCompactHeight;

  return (
    <>
      {/* Slim Mobile & Portrait-Tablet Top Bar (Hidden in Landscape Tablet & Desktop) */}
      {isDrawerMode && (
        <div className="sticky top-0 z-40 hud-glass-topbar text-slate-900 dark:text-white px-2.5 sm:px-3.5 py-1.5 min-h-[42px] flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center space-x-2 min-w-0">
            <button
              type="button"
              onClick={() => setIsMobileOpen(!isMobileOpen)}
              className="p-1.5 rounded-lg hud-glass-pill text-slate-700 hover:text-slate-950 dark:text-slate-200 dark:hover:text-white cursor-pointer shrink-0"
              aria-label={isMobileOpen ? 'Close menu' : 'Open menu'}
            >
              {isMobileOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
            </button>
            <div
              className="flex items-center space-x-2 cursor-pointer min-w-0"
              onClick={() => setActiveTab('campus_overview')}
            >
              <div className="w-7 h-7 rounded-lg hud-glass-card border-sky-500/45 dark:border-sky-400/45 flex items-center justify-center bg-slate-900 dark:bg-transparent shrink-0">
                <IsoCampusOverviewIcon className="w-4 h-4" active />
              </div>
              <span className="font-extrabold text-xs sm:text-sm tracking-tight text-slate-900 dark:text-white whitespace-nowrap truncate">
                HEX WMS LGETH
              </span>
            </div>
          </div>

          <div className="flex items-center space-x-1.5 shrink-0">
            <ThemeToggle variant="compact" size="xs" />
            <LanguageToggle variant="compact" size="xs" />
            {toggleFullscreen && (
              <button
                type="button"
                onClick={toggleFullscreen}
                className="p-1.5 rounded-lg hud-glass-pill text-slate-700 hover:text-slate-950 dark:text-slate-200 dark:hover:text-white cursor-pointer shrink-0"
                title={isFullscreen ? t('navigation.exitFullScreen') : t('navigation.fullScreen')}
              >
                {isFullscreen ? <Minimize className="w-3.5 h-3.5" /> : <Maximize className="w-3.5 h-3.5" />}
              </button>
            )}
            <button
              type="button"
              onClick={onOpenScanner}
              className="flex items-center space-x-1 bg-sky-600 hover:bg-sky-500 dark:bg-sky-500/25 dark:hover:bg-sky-500/35 border border-sky-500 dark:border-sky-400/70 text-white text-xs px-2.5 py-1 rounded-lg font-bold cursor-pointer whitespace-nowrap"
            >
              <QrCode className="w-3.5 h-3.5 text-white dark:text-sky-300" />
              <span>{t('common.scan')}</span>
            </button>
          </div>
        </div>
      )}

      {/* Portrait Tablet / Mobile Drawer Backdrop */}
      {isDrawerMode && isMobileOpen && (
        <div
          onClick={() => setIsMobileOpen(false)}
          className="fixed inset-0 z-40 bg-black/70 backdrop-blur-xs transition-opacity"
        />
      )}

      {/* Main Left Sidebar (Drawer in Portrait Tablet/Mobile, Auto-Collapsed Icon Rail in Landscape Tablet, Expanded on Desktop) */}
      <aside
        className={`${
          isDrawerMode
            ? `fixed top-0 left-0 z-50 h-dvh w-64 ${isMobileOpen ? 'translate-x-0' : '-translate-x-full'}`
            : `sticky top-0 left-0 z-40 h-dvh translate-x-0 ${isCollapsed ? 'w-[60px]' : 'w-60 xl:w-64'}`
        } hud-sidebar-glass text-white flex flex-col justify-between transition-all duration-300 shrink-0`}
      >
        {/* Sidebar Header & Brand */}
        <div
          className={`border-b border-white/10 shrink-0 ${
            isCollapsed
              ? 'p-2 flex items-center justify-center'
              : 'px-3 py-2.5 flex items-center justify-between gap-2'
          }`}
        >
          {isCollapsed ? (
            <button
              type="button"
              onClick={() => handleToggleCollapse(false)}
              className="w-10 h-10 flex items-center justify-center rounded-xl hud-glass-pill text-sky-300 hover:text-white cursor-pointer"
              title={t('navigation.expandMenu')}
            >
              <PanelLeftOpen className="w-4 h-4" />
            </button>
          ) : (
            <>
              <div
                onClick={() => {
                  setActiveTab('campus_overview');
                  setIsMobileOpen(false);
                }}
                className="flex items-center gap-2.5 cursor-pointer overflow-hidden text-left min-w-0"
              >
                <div className="w-8 h-8 rounded-xl bg-sky-500/20 border border-sky-400/55 flex items-center justify-center shrink-0 shadow-[0_0_14px_rgba(56,189,248,0.18)]">
                  <IsoCampusOverviewIcon className="w-4 h-4" active />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center">
                    <span className="font-black text-sm tracking-tight text-white whitespace-nowrap">HEX WMS LGETH</span>
                  </div>
                  <p className="text-[10.5px] text-slate-300 font-medium truncate">{t('common.systemSubtitle')}</p>
                </div>
              </div>

              {/* Collapse / Close Drawer Button */}
              {isDrawerMode ? (
                <button
                  type="button"
                  onClick={() => setIsMobileOpen(false)}
                  className="p-1.5 rounded-xl hud-glass-pill text-slate-300 hover:text-white cursor-pointer shrink-0"
                  aria-label="Close menu"
                >
                  <X className="w-4 h-4" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => handleToggleCollapse(true)}
                  className="flex p-1.5 rounded-xl hud-glass-pill text-slate-300 hover:text-white cursor-pointer shrink-0"
                  title={t('navigation.hideMenu')}
                >
                  <PanelLeftClose className="w-4 h-4" />
                </button>
              )}
            </>
          )}
        </div>

        {/* Navigation Menu Items with 3D Isometric Miniature Icons */}
        <nav
          className={`flex-1 min-h-0 ${
            isCollapsed ? 'px-1.5' : 'px-2.5'
          } ${compactRailItem ? 'py-1.5 space-y-1' : 'py-2.5 space-y-1.5'} overflow-y-auto no-scrollbar text-left`}
        >
          {navItems.map(item => {
            const IsoIcon = item.icon;
            const isActive =
              activeTab === item.id ||
              (item.id === 'a4_rack' && (activeTab === 'layout' || activeTab === 'rack3d')) ||
              (item.id === 'campus_overview' && (activeTab === 'dashboard' || activeTab === 'blueprint'));

            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setActiveTab(item.id);
                  setIsMobileOpen(false);
                }}
                className={`w-full flex items-center ${
                  isCollapsed
                    ? `${isCompactHeight ? 'h-9 w-10' : 'h-10 w-10'} justify-center mx-auto px-0`
                    : `justify-between px-3 ${isCompactHeight ? 'py-2' : 'py-2.5'}`
                } rounded-xl text-[13px] transition-all group relative overflow-hidden cursor-pointer border ${
                  isActive
                    ? 'bg-sky-500/20 text-white border-sky-400/75 font-extrabold shadow-[0_0_16px_rgba(56,189,248,0.18)]'
                    : 'bg-transparent border-transparent text-slate-200 hover:text-white hover:bg-white/[0.05] hover:border-white/10 font-semibold'
                }`}
                title={isCollapsed ? item.label : undefined}
              >
                <div className={`flex items-center ${isCollapsed ? 'justify-center' : 'gap-2.5'} min-w-0`}>
                  <IsoIcon
                    active={isActive}
                    className={`${isCompactHeight ? 'w-5 h-5' : 'w-6 h-6'} shrink-0 transition-transform duration-150 ${
                      isActive ? 'scale-105 drop-shadow-[0_0_8px_rgba(56,189,248,0.4)]' : 'opacity-90 group-hover:opacity-100 group-hover:scale-105'
                    }`}
                  />
                  {!isCollapsed && <span className="truncate tracking-tight">{item.label}</span>}
                </div>

                {item.count !== undefined && item.count > 0 && (
                  isCollapsed ? (
                    <span className="absolute top-1 right-1 w-2 h-2 rounded-full bg-amber-400" />
                  ) : (
                    <span className="px-2 py-0.5 text-[11px] font-mono font-black rounded-md bg-amber-500/25 border border-amber-400/50 text-amber-200 shrink-0 ml-1 tabular-nums">
                      {item.count}
                    </span>
                  )
                )}
              </button>
            );
          })}
        </nav>

        {/* Footer Actions: Theme, Language & Fullscreen */}
        <div className={`${isCollapsed ? 'p-1.5' : 'p-2.5'} border-t border-white/10 shrink-0 text-left`}>
          {isCollapsed ? (
            <div className="flex flex-col items-center space-y-1.5 py-0.5">
              <ThemeToggle variant="compact" size="xs" surface="dark" className="w-10 h-8 px-0 justify-center [&>span]:hidden" />
              <LanguageToggle variant="compact" size="xs" surface="dark" />
              {toggleFullscreen && (
                <button
                  type="button"
                  onClick={toggleFullscreen}
                  className="w-10 h-9 flex items-center justify-center rounded-xl hud-glass-pill text-slate-200 hover:text-white cursor-pointer"
                  title={isFullscreen ? t('navigation.exitFullScreen') : t('navigation.fullScreen')}
                >
                  {isFullscreen ? <Minimize className="w-3.5 h-3.5" /> : <Maximize className="w-3.5 h-3.5" />}
                </button>
              )}
            </div>
          ) : (
            <div className="flex items-center justify-between gap-1.5">
              <ThemeToggle variant="compact" size="sm" surface="dark" />
              <LanguageToggle size="sm" surface="dark" className="flex-1" />

              {toggleFullscreen && (
                <button
                  type="button"
                  onClick={toggleFullscreen}
                  className="p-2 rounded-xl hud-glass-pill text-slate-200 hover:text-white cursor-pointer shrink-0"
                  title={isFullscreen ? t('navigation.exitFullScreen') : t('navigation.fullScreen')}
                >
                  {isFullscreen ? <Minimize className="w-4 h-4" /> : <Maximize className="w-4 h-4" />}
                </button>
              )}
            </div>
          )}
        </div>
      </aside>
    </>
  );
};
