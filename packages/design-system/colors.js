/**
 * Colour tokens — the single source of truth for every colour in the web and mobile apps.
 *
 * Lumière identity: soft purple brand, bright pink accents for active/selected states,
 * clean white surfaces on a soft pink background.
 *
 *   web:    tokens become CSS variables (--color-*) at startup
 *   mobile: tokens are read with useTheme().colors
 *
 * `light` is the default day theme, `night` the dark evening theme. Keep the same keys in both.
 */

const light = {
  background: '#FDF2F8', // soft pink
  surface: '#FFFFFF',
  surfaceAlt: '#FCF9FF',
  surfaceSunken: '#F4EEFB',

  primary: '#8B5CF6', // brand purple — fills, brand surfaces, selected route
  primaryDeep: '#6D28D9', // deep purple — primary buttons (white text passes AA)
  primaryText: '#6D28D9', // purple used for text and icons on light surfaces
  primarySoft: '#EFE9FE',
  onPrimary: '#FFFFFF',

  accent: '#EC4899', // bright pink — highlights, active and selected states
  accentStrong: '#DB2777', // pink for text on white
  accentSoft: '#FCE7F3',
  onAccent: '#FFFFFF',

  text: '#25213A',
  textSecondary: '#77738A',
  muted: '#9C98AE',
  border: '#EDE6F5',
  borderStrong: '#D8CCEA',

  success: '#16A34A',
  warning: '#C2710C',
  warningSoft: '#FEF3E2',
  danger: '#DC2626',
  dangerSoft: '#FDE8E8',
  // SOS — the app's danger red, kept strong in both themes so white text stays readable
  sos: '#DC2626',
  sosDeep: '#B91C1C',
  onSos: '#FFFFFF',
  sosSoft: '#FDE8E8',
  sosGlow: 'rgba(220, 38, 38, 0.32)',
  info: '#6D28D9',
  overlay: 'rgba(37, 33, 58, 0.42)',
  shadow: '#3B1F6E',
  scrim: 'rgba(255, 255, 255, 0.88)',

  // Logo flame & AI button: pink core fading into purple
  flameCore: '#FFE4F1',
  flameMid: '#F472B6',
  flameOuter: '#8B5CF6',
  flameGlow: 'rgba(236, 72, 153, 0.38)',

  // Map
  routeSelected: '#8B5CF6',
  routeSelectedCasing: '#FFFFFF',
  routeAlternative: '#A59CC0',
  routeDemo: '#C2710C',
  routeWalk: '#8B5CF6',
  routeBus: '#EA580C',
  routeLrt: '#0284C7',
  userLocation: '#EC4899',
  userLocationHalo: 'rgba(236, 72, 153, 0.22)',
};

const night = {
  background: '#130E21',
  surface: '#1C1530',
  surfaceAlt: '#231B3B',
  surfaceSunken: '#0E0A19',

  primary: '#8B5CF6',
  primaryDeep: '#7C3AED',
  primaryText: '#C4B5FD',
  primarySoft: '#2C2250',
  onPrimary: '#FFFFFF',

  accent: '#F472B6',
  accentStrong: '#F9A8D4',
  accentSoft: '#3A1B34',
  onAccent: '#1F0A18',

  text: '#F4F1FB',
  textSecondary: '#BBB4CF',
  muted: '#8E87A6',
  border: '#2D2547',
  borderStrong: '#40355F',

  success: '#4ADE80',
  warning: '#F5B451',
  warningSoft: '#3A2A14',
  danger: '#F87171',
  dangerSoft: '#3D1A22',
  sos: '#DC2626',
  sosDeep: '#B91C1C',
  onSos: '#FFFFFF',
  sosSoft: '#3D1A22',
  sosGlow: 'rgba(248, 113, 113, 0.38)',
  info: '#C4B5FD',
  overlay: 'rgba(5, 3, 10, 0.6)',
  shadow: '#000000',
  scrim: 'rgba(28, 21, 48, 0.88)',

  flameCore: '#FFE9F4',
  flameMid: '#F472B6',
  flameOuter: '#A78BFA',
  flameGlow: 'rgba(244, 114, 182, 0.45)',

  routeSelected: '#A78BFA',
  routeSelectedCasing: '#130E21',
  routeAlternative: '#5F557C',
  routeDemo: '#F5B451',
  routeWalk: '#A78BFA',
  routeBus: '#FB923C',
  routeLrt: '#38BDF8',
  userLocation: '#F472B6',
  userLocationHalo: 'rgba(244, 114, 182, 0.25)',
};

export const palettes = { light, night };

/** Default palette (light). */
export const colors = light;

/**
 * Category colours — identical in both themes so markers stay recognisable.
 * Categories are defined in packages/shared/constants/categories.js.
 */
export const categoryColors = {
  safeSpot: '#8B5CF6',
  police: '#2563EB',
  medical: '#DC2626',
  pharmacy: '#059669',
  bus: '#EA580C',
  lrt: '#0284C7',
  transport: '#4F46E5',
  landmark: '#6D28D9',
  park: '#16A34A',
  shopping: '#DB2777',
  education: '#7C3AED',
  street: '#6B6585',
  default: '#6B6585',
};
