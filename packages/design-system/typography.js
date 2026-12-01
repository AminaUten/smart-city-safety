/**
 * Typography tokens shared by web and mobile.
 *
 * To change the font:
 *   1. web:    update `fontFamily.web` and `googleFontsUrl` (loaded in apps/web/index.html)
 *   2. mobile: install the matching @expo-google-fonts/<font> package and update
 *              `fontFamily.native` + the font map in apps/mobile/styles/fonts.js
 */
export const fontFamily = {
  web: "'Manrope', ui-sans-serif, system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif",
  native: {
    regular: 'Manrope_400Regular',
    medium: 'Manrope_500Medium',
    semibold: 'Manrope_600SemiBold',
    bold: 'Manrope_700Bold',
    extrabold: 'Manrope_800ExtraBold',
  },
};

export const googleFontsUrl =
  'https://fonts.googleapis.com/css2?family=Manrope:wght@400;500;600;700;800&display=swap';

export const fontWeights = {
  regular: '400',
  medium: '500',
  semibold: '600',
  bold: '700',
  extrabold: '800',
};

/** Font sizes in px (web) / dp (mobile). */
export const fontSizes = {
  xs: 11,
  sm: 13,
  md: 15,
  lg: 17,
  xl: 20,
  xxl: 26,
  display: 32,
};

export const lineHeights = {
  tight: 1.2,
  normal: 1.45,
  relaxed: 1.6,
};

/** Named text styles. `weight` refers to keys of fontWeights / fontFamily.native. */
export const textStyles = {
  display: { size: fontSizes.display, weight: 'extrabold', lineHeight: lineHeights.tight, letterSpacing: -0.6 },
  title: { size: fontSizes.xxl, weight: 'bold', lineHeight: lineHeights.tight, letterSpacing: -0.4 },
  heading: { size: fontSizes.xl, weight: 'bold', lineHeight: lineHeights.tight, letterSpacing: -0.2 },
  subheading: { size: fontSizes.lg, weight: 'semibold', lineHeight: lineHeights.tight, letterSpacing: 0 },
  body: { size: fontSizes.md, weight: 'regular', lineHeight: lineHeights.normal, letterSpacing: 0 },
  bodyStrong: { size: fontSizes.md, weight: 'semibold', lineHeight: lineHeights.normal, letterSpacing: 0 },
  caption: { size: fontSizes.sm, weight: 'medium', lineHeight: lineHeights.normal, letterSpacing: 0 },
  label: { size: fontSizes.xs, weight: 'bold', lineHeight: lineHeights.tight, letterSpacing: 0.6 },
};

export const typography = { fontFamily, googleFontsUrl, fontWeights, fontSizes, lineHeights, textStyles };
