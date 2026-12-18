import { useMemo } from 'react';
import { useWindowDimensions } from 'react-native';

export type Breakpoint = 'compact' | 'mobile' | 'tablet';

export interface ResponsiveLayout {
  width: number;
  height: number;
  breakpoint: Breakpoint;
  isCompact: boolean;
  isMobile: boolean;
  isTablet: boolean;
  isDesktop: boolean;
  columns: 2 | 3 | 4;
  contentMaxWidth: number;
  isSplitPane: boolean;
  horizontalPadding: number;
  cardPadding: number;
  gridGap: number;
}

export const COMPACT_MAX_WIDTH = 379;
export const TABLET_MIN_WIDTH = 768;
export const DESKTOP_MIN_WIDTH = 1024;
export const MAX_CONTENT_WIDTH = 1080;

/**
 * Computes responsive layout metrics for compact (<380px), mobile (380-767px), and tablet/desktop (>=768px).
 */
export function computeResponsiveLayout(width: number, height = 800): ResponsiveLayout {
  const safeWidth = Number.isFinite(width) && width > 0 ? width : 390;
  const safeHeight = Number.isFinite(height) && height > 0 ? height : 800;

  if (safeWidth < 380) {
    return {
      width: safeWidth,
      height: safeHeight,
      breakpoint: 'compact',
      isCompact: true,
      isMobile: false,
      isTablet: false,
      isDesktop: false,
      columns: 2,
      contentMaxWidth: 680,
      isSplitPane: false,
      horizontalPadding: 12,
      cardPadding: 14,
      gridGap: 8,
    };
  }

  if (safeWidth < TABLET_MIN_WIDTH) {
    const columns: 2 | 3 = safeWidth >= 560 ? 3 : 2;
    return {
      width: safeWidth,
      height: safeHeight,
      breakpoint: 'mobile',
      isCompact: false,
      isMobile: true,
      isTablet: false,
      isDesktop: false,
      columns,
      contentMaxWidth: 720,
      isSplitPane: false,
      horizontalPadding: 16,
      cardPadding: 18,
      gridGap: 10,
    };
  }

  const isDesktop = safeWidth >= DESKTOP_MIN_WIDTH;
  const columns: 3 | 4 = isDesktop ? 4 : 3;

  return {
    width: safeWidth,
    height: safeHeight,
    breakpoint: 'tablet',
    isCompact: false,
    isMobile: false,
    isTablet: true,
    isDesktop,
    columns,
    contentMaxWidth: MAX_CONTENT_WIDTH,
    isSplitPane: true,
    horizontalPadding: 24,
    cardPadding: 20,
    gridGap: 14,
  };
}

/**
 * Computes deterministic pixel width for an item inside a multi-column grid container.
 */
export function getGridItemWidth(containerWidth: number, columns: number, gap: number): number {
  const safeCols = Math.max(1, Math.floor(columns));
  const safeGap = Math.max(0, gap);
  const available = Math.max(120, containerWidth);
  return Math.floor((available - safeGap * (safeCols - 1)) / safeCols);
}

/**
 * Hook returning live multi-breakpoint layout dimensions and grid parameters.
 */
export function useResponsiveLayout(): ResponsiveLayout {
  const { width, height } = useWindowDimensions();
  return useMemo(() => computeResponsiveLayout(width, height), [width, height]);
}
