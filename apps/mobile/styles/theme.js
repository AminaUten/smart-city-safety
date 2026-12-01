/**
 * Mobile theme access. Tokens come from packages/design-system — the same values
 * the web app turns into CSS variables.
 */
import { useMemo } from 'react';
import { createTheme } from '@jaryq/design-system';
import { useAppState } from '@jaryq/shared';

export function useTheme() {
  const mode = useAppState((s) => s.themeMode);
  return useMemo(() => createTheme(mode), [mode]);
}

/** Resolve a text style name (design-system textStyles) into RN style props. */
export function textStyle(theme, name = 'body') {
  const t = theme.typography.textStyles[name] || theme.typography.textStyles.body;
  return {
    fontFamily: theme.typography.fontFamily.native[t.weight],
    fontSize: t.size,
    lineHeight: Math.round(t.size * t.lineHeight),
    letterSpacing: t.letterSpacing,
    color: theme.colors.text,
  };
}

export function fontFor(theme, weight = 'regular') {
  return { fontFamily: theme.typography.fontFamily.native[weight] };
}

/** RN shadow props from an elevation level. */
export function shadow(theme, level = 'medium') {
  return { shadowColor: theme.colors.shadow, ...theme.elevation[level].native };
}

/** Rough zoom → region delta conversion for react-native-maps. */
export function deltaForZoom(zoom) {
  return 360 / 2 ** zoom;
}
