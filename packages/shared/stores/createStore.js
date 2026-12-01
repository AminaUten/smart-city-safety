/**
 * Minimal observable store (no dependencies). React reads it through useStore()
 * (useSyncExternalStore), so the same state logic runs on web and React Native.
 */
export function createStore(initialState) {
  let state = initialState;
  const listeners = new Set();
  return {
    getState: () => state,
    setState(patch) {
      const next = typeof patch === 'function' ? patch(state) : patch;
      state = { ...state, ...next };
      listeners.forEach((l) => l());
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    reset() {
      state = initialState;
      listeners.forEach((l) => l());
    },
  };
}
