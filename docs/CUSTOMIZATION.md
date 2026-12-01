# Customization guide

Everything visual or behavioural is set in a central file, and both apps read the same files.
Change something once and it changes on web **and** mobile.

| I want to change… | Edit this | Notes |
| --- | --- | --- |
| App name, tagline, city | `packages/shared/config/appConfig.js` → `branding` | Also `apps/mobile/app.json` → `expo.name` (home-screen label) and `<title>` in `apps/web/index.html` |
| Logo | `packages/design-system/logo.js` (two SVG paths, 64×64) | Then regenerate `apps/web/public/favicon.svg` and `apps/mobile/assets/*.png` |
| Colours | `packages/design-system/colors.js` | `light` and `night` palettes; category colours are below them |
| Font | `packages/design-system/typography.js` | Web: also update the Google Fonts `<link>` in `apps/web/index.html`. Mobile: install `@expo-google-fonts/<font>` and update `apps/mobile/styles/fonts.js` |
| Sizes, radius, shadows, layout widths | `packages/design-system/spacing.js` | e.g. `layout.panelWidth`, `radii.lg` |
| Buttons, chips, markers, route lines, flame | `packages/design-system/components/index.js` | Recipes are read by both apps' components |
| Icons | `packages/design-system/icons.js` | Copy the SVG child elements from lucide.dev into a new key |
| Map tile provider | `.env` → `VITE_MAP_PROVIDER` / `EXPO_PUBLIC_MAP_PROVIDER`, or `appConfig.map.provider` | Providers live in `packages/shared/constants/mapProviders.js` |
| Default map centre / zoom / city bounds | `appConfig.map.center`, `zoom`, `bounds` | `bounds` also limits search and "current location" |
| Locations | `packages/shared/data/places.json` | Hand-edit, or run `npm run data:fetch` |
| Categories | `packages/shared/constants/categories.js` | Give each category an icon and a colour key |
| Map filters | `packages/shared/constants/mapLayers.js` (`MAP_FILTERS`) | Five filters, each a group of categories. Landmarks are always visible |
| Translations (kk / ru / en) | `packages/shared/i18n/kk.js`, `ru.js`, `en.js` | Use `const t = useT(); t('key')` in components. A test checks that every English key exists in kk and ru |
| Default language | `appConfig.defaultLanguage` | `'auto'` uses the device/browser language |
| Which landmarks get labels when zoomed out | `MAJOR_LANDMARK_IDS` in `constants/categories.js` | |
| Marker zoom thresholds | `markerRecipe` in `packages/design-system/components/index.js` | dot → icon (`detailZoom`), bus stops (`busStopZoom`), labels |
| Transit estimates | `appConfig.transit` | LRT speed, assumed wait, max walk to a station |
| Hidden small businesses | `HIDDEN_KINDS` in `constants/categories.js` | |
| AI quick actions | `packages/shared/constants/assistant.js` | Buttons shown when the chat opens |
| AI demo answers | `packages/shared/data/assistantResponses.json` | Keywords and answer templates in kk/ru/en, plus action buttons |
| Navigation tabs | `packages/shared/constants/navigation.js` | Add the matching page (web) and tab screen (mobile) |
| Emergency numbers | `packages/shared/constants/emergency.js` | |
| Feature switches | `appConfig.features` | `authentication`, `ai`, `reviews`, `notes`, `nightTheme` |
| Demo SMS code | `appConfig.auth.demoCode` | Shown on screen in demo mode |
| Route "safe spot" radius | `appConfig.routing.safetyRadiusMeters` | Default 120 m |
| Which categories count as safe spots | `safeSpot: true` in `categories.js` | |
| Layout (web) | `apps/web/src/layouts/MapLayout.jsx`, `apps/web/src/styles/layout.css` | Breakpoint comes from `layout.breakpoints.tablet` |
| Layout (mobile) | `apps/mobile/app/(tabs)/*.jsx` | |

---

## Recipes

### Rename the app
```js
// packages/shared/config/appConfig.js
branding: { name: 'NurWalk', tagline: 'Safer evenings in Astana', city: 'Astana', country: 'Kazakhstan' }
```
Also set `"name"` in `apps/mobile/app.json`. Or set it without code changes: `VITE_APP_NAME=NurWalk`.

### Change the brand colour
```js
// packages/design-system/colors.js
const light = { ...primary: '#0F4C5C', accent: '#F2B134', ... }
```
The web app writes these to CSS variables (`--color-primary`), and the mobile app reads them via `useTheme()`.

### Add a location
Add an object to `packages/shared/data/places.json` → `places`:
```json
{
  "id": "landmark-my-place",
  "name": "My place",
  "aliases": ["Моё место"],
  "category": "landmark",
  "address": "Kabanbay Batyr Ave 1, Astana",
  "latitude": 51.1282,
  "longitude": 71.4306,
  "openingHours": "24/7",
  "open24h": true,
  "source": "demo"
}
```
Use real coordinates. You can copy them from openstreetmap.org (right-click → "Show address").

### Refresh the OpenStreetMap dataset
```bash
npm run data:fetch                        # everything
npm run data:fetch -- --only=streets      # landmarks | safety | streets
```
Edit `LANDMARKS`, `SAFETY_QUERIES` or `STREETS` in `packages/shared/scripts/fetch-osm-places.mjs`.
The script retries busy public servers and keeps previous data for any section that fails.

### Add a category
```js
// packages/shared/constants/categories.js
cafe: { id: 'cafe', label: 'Café', plural: 'Cafés', icon: 'coffee', colorKey: 'open24', safeSpot: false, description: '…' },
```
Then add it to a layer in `mapLayers.js` so it shows on the map.

### Add a translation key
```js
// packages/shared/i18n/en.js (then the same key in ru.js and kk.js)
place: { ..., openNow: 'Open now' }
// in a component
const t = useT();
<span>{t('place.openNow')}</span>
```

### Add a map filter
```js
// packages/shared/constants/mapLayers.js
{ id: 'education', icon: 'graduation', colorKey: 'education', categories: ['education'], defaultVisible: false }
// + i18n keys filters.education and filters.educationDesc in en/ru/kk
```

### Add an AI quick action and its answer
1. `packages/shared/constants/assistant.js`: `{ id: 'taxi', label: 'Book a taxi', icon: 'navigation', prompt: 'How do I get a safe taxi?' }`
2. `packages/shared/data/assistantResponses.json`: add an intent with matching `keywords`, a `text`, and optional
   `lookup` (find nearest places of some categories) and `actions` (`call:102`, `route-first`, `select-first`,
   `open-planner`, `layer:safety`).

### Use MapTiler (light + real dark map)
```
VITE_MAP_PROVIDER=maptiler
VITE_MAPTILER_KEY=your_key
EXPO_PUBLIC_MAP_PROVIDER=maptiler
EXPO_PUBLIC_MAPTILER_KEY=your_key
EXPO_PUBLIC_MOBILE_MAP_RENDERER=tiles   # mobile shows the same tiles as web
```
