import { useMemo } from 'react';
import { useWindowDimensions } from 'react-native';

export type ResponsiveBreakpoint = 'compact' | 'mobile' | 'tablet';

export interface ResponsiveLayout {
  width: number;
  breakpoint: ResponsiveBreakpoint;
  compact: boolean;
  mobile: boolean;
  tablet: boolean;
  isSplitPane: boolean;
  contentMaxWidth: number;
  horizontalPadding: number;
  cardPadding: number;
  statColumns: 2 | 3;
}

export const BREAKPOINT_COMPACT_MAX = 380;
export const BREAKPOINT_TABLET_MIN = 768;
export const CONTENT_MAX_WIDTH_TABLET = 1040;
export const CONTENT_MAX_WIDTH_MOBILE = 640;

/**
 * Computes responsive layout metrics for a given viewport width:
 * - compact: < 380px
 * - mobile: 380px - 767px
 * - tablet: >= 768px (enables split-pane and up to 1040px container width)
 */
export function getResponsiveLayout(width: number): ResponsiveLayout {
  const safeWidth = Number.isFinite(width) && width > 0 ? width : 390;
  const compact = safeWidth < BREAKPOINT_COMPACT_MAX;
  const tablet = safeWidth >= BREAKPOINT_TABLET_MIN;
  const mobile = !compact && !tablet;

  const breakpoint: ResponsiveBreakpoint = compact ? 'compact' : tablet ? 'tablet' : 'mobile';

  return {
    width: safeWidth,
    breakpoint,
    compact,
    mobile,
    tablet,
    isSplitPane: tablet,
    contentMaxWidth: tablet ? CONTENT_MAX_WIDTH_TABLET : CONTENT_MAX_WIDTH_MOBILE,
    horizontalPadding: compact ? 12 : tablet ? 24 : 16,
    cardPadding: compact ? 14 : tablet ? 22 : 18,
    statColumns: tablet ? 3 : 2,
  };
}

/**
 * React hook returning live responsive layout tokens derived from `useWindowDimensions`.
 */
export function useResponsiveLayout(): ResponsiveLayout {
  const { width } = useWindowDimensions();
  return useMemo(() => getResponsiveLayout(width), [width]);
}
