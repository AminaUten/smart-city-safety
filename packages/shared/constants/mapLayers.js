/**
 * Map filters — the five main categories the user can toggle.
 * Landmarks (EXPO, Mega Silk Way, parks, malls, major avenues) are always visible and not filterable.
 * Labels are translated with the i18n keys filters.<id> / filters.<id>Desc.
 */
export const MAP_FILTERS = [
  { id: 'safeSpots', icon: 'shieldCheck', colorKey: 'safeSpot', categories: ['open24'], defaultVisible: true },
  { id: 'police', icon: 'shield', colorKey: 'police', categories: ['police'], defaultVisible: true },
  { id: 'hospitals', icon: 'hospital', colorKey: 'medical', categories: ['medical'], defaultVisible: true },
  { id: 'pharmacies', icon: 'pill', colorKey: 'pharmacy', categories: ['pharmacy'], defaultVisible: true },
  { id: 'transport', icon: 'tram', colorKey: 'lrt', categories: ['lrt', 'bus', 'transport'], defaultVisible: true },
];

export const DEFAULT_VISIBLE_FILTERS = MAP_FILTERS.filter((f) => f.defaultVisible).map((f) => f.id);

export function categoriesForFilters(filterIds) {
  const set = new Set();
  for (const f of MAP_FILTERS) if (filterIds.includes(f.id)) f.categories.forEach((c) => set.add(c));
  return set;
}

export const getFilter = (id) => MAP_FILTERS.find((f) => f.id === id);
