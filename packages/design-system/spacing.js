/**
 * Spacing, radius, elevation and layout tokens shared by web and mobile.
 */
export const spacing = {
  none: 0,
  xxs: 2,
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
  xxxl: 32,
  huge: 48,
};

export const radii = {
  xs: 6,
  sm: 10,
  md: 14,
  lg: 18,
  xl: 24,
  pill: 999,
};

/**
 * Elevation levels. `web` is a CSS box-shadow, `native` maps to React Native shadow props.
 * Colours come from the active palette's `shadow` token.
 */
export const elevation = {
  none: { web: 'none', native: { shadowOpacity: 0, shadowRadius: 0, shadowOffset: { width: 0, height: 0 }, elevation: 0 } },
  low: {
    web: '0 1px 2px rgba(59, 31, 110, 0.06), 0 1px 3px rgba(59, 31, 110, 0.06)',
    native: { shadowOpacity: 0.07, shadowRadius: 4, shadowOffset: { width: 0, height: 1 }, elevation: 2 },
  },
  medium: {
    web: '0 4px 14px rgba(59, 31, 110, 0.08), 0 1px 3px rgba(59, 31, 110, 0.06)',
    native: { shadowOpacity: 0.1, shadowRadius: 12, shadowOffset: { width: 0, height: 4 }, elevation: 6 },
  },
  high: {
    web: '0 18px 40px rgba(59, 31, 110, 0.14), 0 3px 10px rgba(59, 31, 110, 0.08)',
    native: { shadowOpacity: 0.16, shadowRadius: 24, shadowOffset: { width: 0, height: 10 }, elevation: 12 },
  },
};

/** Layout sizes. Breakpoints are used by the web app only. */
export const layout = {
  breakpoints: { tablet: 760, desktop: 1100 },
  panelWidth: 392,
  searchWidth: 392,
  chatWidth: 380,
  chatHeight: 560,
  bottomNavHeight: 64,
  headerHeight: 56,
  touchTarget: 44,
  maxContentWidth: 560,
};

/** Motion tokens (ms). */
export const motion = {
  fast: 140,
  normal: 220,
  slow: 360,
  flamePulse: 2400,
};
