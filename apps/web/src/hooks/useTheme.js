import { useLayoutEffect, useMemo } from 'react';
import { createTheme, themeToCssVariables } from '@jaryq/design-system';
import { useAppState } from '@jaryq/shared';

/** Builds the active theme and writes it to :root as CSS variables. */
export function useApplyTheme() {
  const mode = useAppState((s) => s.themeMode);
  const theme = useMemo(() => createTheme(mode), [mode]);
  useLayoutEffect(() => {
    const root = document.documentElement;
    for (const [k, v] of Object.entries(themeToCssVariables(theme))) root.style.setProperty(k, v);
    root.dataset.theme = theme.mode;
    root.style.colorScheme = theme.isNight ? 'dark' : 'light';
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', theme.colors.background);
  }, [theme]);
  return theme;
}

export function useTheme() {
  const mode = useAppState((s) => s.themeMode);
  return useMemo(() => createTheme(mode), [mode]);
}
