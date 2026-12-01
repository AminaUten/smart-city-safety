import { useSyncExternalStore } from 'react';
import { layout } from '@jaryq/design-system';

export function useMediaQuery(query) {
  return useSyncExternalStore(
    (cb) => {
      const mql = window.matchMedia(query);
      mql.addEventListener('change', cb);
      return () => mql.removeEventListener('change', cb);
    },
    () => window.matchMedia(query).matches,
    () => false,
  );
}

/** true below the tablet breakpoint — the layout switches to bottom sheet + bottom nav. */
export const useIsCompact = () => useMediaQuery(`(max-width: ${layout.breakpoints.tablet - 1}px)`);
