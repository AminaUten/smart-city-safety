/**
 * Component recipes — platform-neutral specs for the shared UI building blocks.
 *
 * The web components (apps/web/src/components/ui) and the mobile components
 * (apps/mobile/components/ui) both read these recipes, so a button, card, chip,
 * map marker or the AI flame looks the same on every platform.
 *
 * Every recipe is a function of the active theme. Colour values are palette token
 * names resolved with `theme.colors[token]`.
 */
import { radii, spacing } from '../spacing.js';
import { fontSizes } from '../typography.js';

export const buttonRecipe = {
  sizes: {
    sm: { height: 34, paddingX: spacing.md, fontSize: fontSizes.sm, iconSize: 16, radius: radii.sm },
    md: { height: 44, paddingX: spacing.lg, fontSize: fontSizes.md, iconSize: 18, radius: radii.md },
    lg: { height: 52, paddingX: spacing.xl, fontSize: fontSizes.lg, iconSize: 20, radius: radii.md },
  },
  variants: {
    primary: { background: 'primaryDeep', foreground: 'onPrimary', border: 'primaryDeep' },
    accent: { background: 'accent', foreground: 'onAccent', border: 'accent' },
    secondary: { background: 'surface', foreground: 'text', border: 'border' },
    ghost: { background: 'transparent', foreground: 'text', border: 'transparent' },
    danger: { background: 'dangerSoft', foreground: 'danger', border: 'dangerSoft' },
  },
  fontWeight: 'bold',
};

export const iconButtonRecipe = {
  sizes: { sm: 34, md: 44, lg: 52 },
  radius: radii.pill,
};

export const cardRecipe = {
  radius: radii.lg,
  padding: spacing.lg,
  background: 'surface',
  border: 'border',
  elevation: 'medium',
};

export const inputRecipe = {
  height: 48,
  radius: radii.md,
  paddingX: spacing.md,
  background: 'surfaceAlt',
  border: 'border',
  focusBorder: 'accent',
  fontSize: fontSizes.md,
};

export const chipRecipe = {
  height: 34,
  radius: radii.pill,
  paddingX: spacing.md,
  fontSize: fontSizes.sm,
  iconSize: 15,
  background: 'surface',
  // Active / selected chips use the pink accent
  activeBackground: 'accentSoft',
  activeForeground: 'accentStrong',
  activeBorder: 'accent',
  border: 'border',
};

export const badgeRecipe = {
  radius: radii.pill,
  paddingX: spacing.sm,
  height: 22,
  fontSize: fontSizes.xs,
  tones: {
    neutral: { background: 'surfaceSunken', foreground: 'textSecondary' },
    accent: { background: 'accentSoft', foreground: 'accentStrong' },
    demo: { background: 'warningSoft', foreground: 'warning' },
    danger: { background: 'dangerSoft', foreground: 'danger' },
    info: { background: 'primarySoft', foreground: 'primaryText' },
    pink: { background: 'accentSoft', foreground: 'accentStrong' },
  },
};

/** Map marker: a round badge with the category icon, ringed in white. */
export const markerRecipe = {
  /** Zoomed out (below detailZoom): small coloured dots without icons. */
  dotSize: 11,
  detailZoom: 14,
  /** Bus stops appear from this zoom; they get icons from busIconZoom. */
  busStopZoom: 15,
  busIconZoom: 16,
  /** Labels: major landmarks from landmarkLabelZoom, all landmarks from allLabelsZoom. */
  landmarkLabelZoom: 13,
  allLabelsZoom: 15,
  size: 30,
  selectedSize: 42,
  iconSize: 16,
  selectedIconSize: 22,
  borderWidth: 2.5,
  borderColor: '#FFFFFF',
};

/** Route polylines on the map. */
export const routeLineRecipe = {
  selected: { color: 'routeSelected', casing: 'routeSelectedCasing', weight: 6, casingWeight: 10, opacity: 1 },
  alternative: { color: 'routeAlternative', weight: 5, opacity: 0.75, dash: [1, 9] },
  demo: { color: 'routeDemo', weight: 4, opacity: 0.95, dash: [10, 10] },
  walk: { color: 'routeWalk', weight: 5, opacity: 1, dash: [2, 9] },
  bus: { color: 'routeBus', weight: 6, opacity: 0.95, dash: [12, 8] },
  lrt: { color: 'routeLrt', weight: 7, opacity: 1, dash: null },
};

/** The glowing AI flame button. */
export const flameRecipe = {
  size: 64,
  glowRadius: 28,
  iconScale: 0.62,
  background: 'surface',
  pulseScale: 1.08,
};

export const components = {
  button: buttonRecipe,
  iconButton: iconButtonRecipe,
  card: cardRecipe,
  input: inputRecipe,
  chip: chipRecipe,
  badge: badgeRecipe,
  marker: markerRecipe,
  routeLine: routeLineRecipe,
  flame: flameRecipe,
};
