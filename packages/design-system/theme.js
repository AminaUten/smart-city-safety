import { palettes, categoryColors } from './colors.js';
import { typography } from './typography.js';
import { spacing, radii, elevation, layout, motion } from './spacing.js';
import { components } from './components/index.js';

export const THEME_MODES = ['light', 'night'];

/**
 * Build the full theme object for a mode ("light" | "night").
 * Both apps consume this object: web turns it into CSS variables, mobile reads it from context.
 */
export function createTheme(mode = 'light') {
  const safeMode = THEME_MODES.includes(mode) ? mode : 'light';
  return {
    mode: safeMode,
    isNight: safeMode === 'night',
    colors: palettes[safeMode],
    categoryColors,
    typography,
    spacing,
    radii,
    elevation,
    layout,
    motion,
    components,
  };
}

const kebab = (s) => s.replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`);

/**
 * Flatten a theme into CSS custom properties for the web app.
 * e.g. colors.primary → --color-primary, spacing.lg → --space-lg, radii.md → --radius-md
 */
export function themeToCssVariables(theme) {
  const vars = {};
  for (const [k, v] of Object.entries(theme.colors)) vars[`--color-${kebab(k)}`] = v;
  for (const [k, v] of Object.entries(theme.categoryColors)) vars[`--category-${kebab(k)}`] = v;
  for (const [k, v] of Object.entries(theme.spacing)) vars[`--space-${k}`] = `${v}px`;
  for (const [k, v] of Object.entries(theme.radii)) vars[`--radius-${k}`] = `${v}px`;
  for (const [k, v] of Object.entries(theme.elevation)) {
    // Shadows need more opacity to read on a dark background.
    vars[`--shadow-${k}`] = theme.isNight ? v.web.replaceAll('rgba(59, 31, 110,', 'rgba(0, 0, 0,').replace(/0\.0(\d)\)/g, '0.3$1)') : v.web;
  }
  for (const [k, v] of Object.entries(theme.typography.fontSizes)) vars[`--font-size-${k}`] = `${v}px`;
  for (const [k, v] of Object.entries(theme.typography.fontWeights)) vars[`--font-weight-${k}`] = v;
  for (const [k, v] of Object.entries(theme.layout)) if (typeof v === 'number') vars[`--layout-${kebab(k)}`] = `${v}px`;
  for (const [k, v] of Object.entries(theme.motion)) vars[`--motion-${kebab(k)}`] = `${v}ms`;
  vars['--font-family'] = theme.typography.fontFamily.web;
  const c = theme.components;
  vars['--button-height-sm'] = `${c.button.sizes.sm.height}px`;
  vars['--button-height-md'] = `${c.button.sizes.md.height}px`;
  vars['--button-height-lg'] = `${c.button.sizes.lg.height}px`;
  vars['--input-height'] = `${c.input.height}px`;
  vars['--chip-height'] = `${c.chip.height}px`;
  vars['--marker-dot-size'] = `${c.marker.dotSize}px`;
  vars['--marker-size'] = `${c.marker.size}px`;
  vars['--marker-selected-size'] = `${c.marker.selectedSize}px`;
  vars['--flame-size'] = `${c.flame.size}px`;
  vars['--marker-border'] = c.marker.borderColor;
  vars['--marker-border-width'] = `${c.marker.borderWidth}px`;
  return vars;
}
