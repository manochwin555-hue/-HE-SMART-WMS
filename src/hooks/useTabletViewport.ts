import { useEffect, useState } from 'react';

export type SidebarViewportMode = 'drawer' | 'rail' | 'full';

export interface TabletViewportState {
  width: number;
  height: number;
  isPortrait: boolean;
  isCompactHeight: boolean;
  isTablet: boolean;
  sidebarMode: SidebarViewportMode;
}

function readViewportState(): TabletViewportState {
  if (typeof window === 'undefined') {
    return {
      width: 1440,
      height: 900,
      isPortrait: false,
      isCompactHeight: false,
      isTablet: false,
      sidebarMode: 'full',
    };
  }

  const width = window.innerWidth;
  const height = window.innerHeight;
  const isPortrait = height > width;
  const isCompactHeight = height <= 820;
  const isTablet = width >= 600 && width < 1280;

  let sidebarMode: SidebarViewportMode = 'full';
  if (width < 900 || (isPortrait && width < 1050)) {
    // Portrait phones and tablets (e.g., Galaxy Tab S Lite 712-800px, iPad 768-834px):
    // hide sidebar into a slide-out drawer to preserve horizontal canvas width.
    sidebarMode = 'drawer';
  } else if (width < 1280) {
    // Landscape tablets (e.g., 1024-1279px wide):
    // auto-collapse sidebar into a compact icon rail.
    sidebarMode = 'rail';
  }

  return {
    width,
    height,
    isPortrait,
    isCompactHeight,
    isTablet,
    sidebarMode,
  };
}

export function useTabletViewport(): TabletViewportState {
  const [viewport, setViewport] = useState<TabletViewportState>(() => readViewportState());

  useEffect(() => {
    let rafId = 0;
    const handleResize = () => {
      cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(() => {
        setViewport((prev) => {
          const next = readViewportState();
          if (
            prev.width === next.width &&
            prev.height === next.height &&
            prev.sidebarMode === next.sidebarMode
          ) {
            return prev;
          }
          return next;
        });
      });
    };

    window.addEventListener('resize', handleResize);
    window.addEventListener('orientationchange', handleResize);
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', handleResize);
      window.removeEventListener('orientationchange', handleResize);
    };
  }, []);

  return viewport;
}
