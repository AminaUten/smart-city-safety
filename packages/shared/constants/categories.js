/**
 * Location categories. Labels are translated (i18n keys category.<id> / categoryPlural.<id>).
 *
 *  icon      → key from packages/design-system/icons.js
 *  colorKey  → key from categoryColors in packages/design-system/colors.js
 *  safeSpot  → counts towards a route's "safe spots" figure
 *  tier      → 'poi' (filterable, dots when zoomed out) | 'landmark' (always shown, labelled) | 'transit'
 */
import { t } from '../i18n/index.js';

export const CATEGORIES = {
  open24: { id: 'open24', icon: 'shieldCheck', colorKey: 'safeSpot', safeSpot: true, tier: 'poi' },
  police: { id: 'police', icon: 'shield', colorKey: 'police', safeSpot: true, tier: 'poi' },
  medical: { id: 'medical', icon: 'hospital', colorKey: 'medical', safeSpot: true, tier: 'poi' },
  pharmacy: { id: 'pharmacy', icon: 'pill', colorKey: 'pharmacy', safeSpot: true, tier: 'poi' },
  lrt: { id: 'lrt', icon: 'tram', colorKey: 'lrt', safeSpot: false, tier: 'transit' },
  bus: { id: 'bus', icon: 'bus', colorKey: 'bus', safeSpot: false, tier: 'transit' },
  transport: { id: 'transport', icon: 'train', colorKey: 'transport', safeSpot: false, tier: 'transit' },
  landmark: { id: 'landmark', icon: 'landmark', colorKey: 'landmark', safeSpot: false, tier: 'landmark' },
  park: { id: 'park', icon: 'trees', colorKey: 'park', safeSpot: false, tier: 'landmark' },
  shopping: { id: 'shopping', icon: 'shoppingBag', colorKey: 'shopping', safeSpot: false, tier: 'landmark' },
  education: { id: 'education', icon: 'graduation', colorKey: 'education', safeSpot: false, tier: 'landmark' },
  street: { id: 'street', icon: 'route', colorKey: 'street', safeSpot: false, tier: 'landmark' },
  address: { id: 'address', icon: 'pin', colorKey: 'default', safeSpot: false, tier: 'poi' },
};

export const CATEGORY_LIST = Object.values(CATEGORIES);
export const SAFE_SPOT_CATEGORIES = CATEGORY_LIST.filter((c) => c.safeSpot).map((c) => c.id);
export const LANDMARK_CATEGORIES = CATEGORY_LIST.filter((c) => c.tier === 'landmark').map((c) => c.id);

export function getCategory(id) {
  return CATEGORIES[id] || CATEGORIES.address;
}

export const categoryLabel = (id) => t(`category.${CATEGORIES[id] ? id : 'address'}`);
export const categoryPlural = (id) => t(`categoryPlural.${CATEGORIES[id] ? id : 'address'}`);

/** Landmarks labelled from city zoom; other landmarks get labels when zoomed in further. */
export const MAJOR_LANDMARK_IDS = new Set([
  'landmark-expo', 'landmark-mega-silk-way', 'landmark-baiterek', 'landmark-khan-shatyr', 'landmark-mangilik-el-avenue',
  'landmark-palace-of-peace', 'landmark-hazrat-sultan', 'landmark-presidential-park', 'landmark-astana-arena',
  'landmark-airport', 'landmark-nurly-zhol', 'landmark-ak-orda', 'landmark-central-park',
]);

/**
 * Small businesses that should not clutter the map. They stay out of the catalogue;
 * "Safe Spots" keeps larger staffed 24/7 places (fuel stations, supermarkets, restaurants).
 */
export const HIDDEN_KINDS = { open24: ['cafe', 'convenience'] };
