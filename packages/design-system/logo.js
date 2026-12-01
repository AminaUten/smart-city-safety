/**
 * Application logo — the Lumière flame ("lumière" means "light").
 *
 * The same path data is rendered by <Logo /> on web (svg) and mobile (react-native-svg),
 * so both apps show an identical mark. Replace these paths (64×64 viewBox) to change the logo.
 * The app name itself lives in packages/shared/config/appConfig.js (branding.name).
 */
export const LOGO_VIEWBOX = 64;

export const logoPaths = {
  /** Outer flame silhouette, filled with the outer → mid gradient. */
  outer:
    'M32 3c2.6 9.2 9.4 14.6 13.3 21.7C49 31.4 50 36.6 50 40.6 50 51.4 41.9 60 32 60S14 51.4 14 40.6c0-6.7 3-12.5 7.6-17.1.6 4.9 2.6 8.3 6 10.1C26.4 23.4 28 12.1 32 3z',
  /** Inner core, filled with the core colour. */
  inner:
    'M32.6 29.5c1.3 5.3 5.9 8 7.8 12.3 2.5 5.6-1.1 12.7-8.4 12.7-6.3 0-10.2-5.3-8.8-11 .6-2.5 2-4.5 3.8-6 .2 2.2 1.1 3.8 2.8 4.6-.4-4.8.8-9.3 2.8-12.6z',
};

/** Gradient stops for the outer flame, as palette token names. */
export const logoGradient = ['flameMid', 'flameOuter'];
