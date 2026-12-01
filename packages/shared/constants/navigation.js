/**
 * Main navigation — the same five sections on web (tabs / bottom nav) and mobile (tab bar).
 * `webPath` is the web route; `mobileRoute` is the Expo Router tab name.
 */
export const NAV_ITEMS = [
  // label: i18n key nav.<id>
  { id: 'explore', icon: 'compass', webPath: '/', mobileRoute: 'index' },
  { id: 'route', icon: 'route', webPath: '/route', mobileRoute: 'route' },
  { id: 'saved', icon: 'heart', webPath: '/saved', mobileRoute: 'saved' },
  { id: 'profile', icon: 'user', webPath: '/profile', mobileRoute: 'profile' },
  { id: 'settings', icon: 'settings', webPath: '/settings', mobileRoute: 'settings' },
];
