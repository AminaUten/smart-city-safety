# Lumière — safer city navigation for Astana

**Lumière** helps people move through Astana with more confidence, especially in the evening and at night.
It shows important places (EXPO, Mega Silk Way, Mangilik El Avenue, parks, malls), public transport (LRT stations,
1,100+ bus stops), police, hospitals, pharmacies and 24/7 safe spots; plans walking and walk + LRT trips ranked by
safety-oriented criteria; and includes a glowing AI "flame" guide. The whole UI is available in **Kazakh, Russian and English**.

This repository contains two apps that share one design system and one business-logic layer:

| App | Stack | Folder |
| --- | --- | --- |
| Web (desktop + mobile browsers) | React 19, Vite 8, React Router, Leaflet | `apps/web` |
| Native mobile (iOS + Android) | React Native 0.88, Expo SDK 58, Expo Router, react-native-maps | `apps/mobile` |

No backend is needed to run it. Every service has a demo/local implementation and a
`backend` implementation that is switched on with one environment variable.

---

## Quick start

Requirements: **Node.js 20.19+** (22 recommended) and npm 10+.

```bash
cd smart-city-safety
npm install            # installs every workspace

npm run dev            # web app → http://localhost:5173
npm run dev:mobile     # Expo dev server → scan the QR code with Expo Go (SDK 58)
npm test               # unit tests for the shared services
npm run build          # production build of the web app → apps/web/dist
```

Optional configuration: copy `.env.example` to `apps/web/.env.local` and/or `apps/mobile/.env.local`
and change what you need. Every variable is optional.

### All commands (run from the repo root)

| Command | What it does |
| --- | --- |
| `npm run dev` / `npm run dev:web` | Web dev server with hot reload |
| `npm run build:web` | Production web build (`apps/web/dist`) |
| `npm run build:demo` | Public demo build with no server (browser backend) — deployed on Vercel, see docs/DEPLOYMENT.md |
| `npm run dev:api` / `npm start` | Lumière API (accounts, trusted contacts, SOS) in development / production |
| `npm run preview:web` | Serve the production build locally |
| `npm run dev:mobile` | Start Expo (press `i` for iOS simulator, `a` for Android emulator) |
| `npm run mobile:ios` / `npm run mobile:android` | Start Expo and open a simulator/emulator |
| `npm run mobile:check` | Bundle the mobile app for iOS + Android to catch compile errors |
| `npm test` | Vitest tests for search, routing, auth, AI, storage and config |
| `npm run data:fetch` | Re-download the Astana place dataset from OpenStreetMap |
| `npm run data:transit` | Re-download bus stops and LRT lines from OpenStreetMap |

---

## What is real and what is demo

The app is honest about demo content: it labels it wherever it appears, and the **Demo mode** badge
(web) / **DEMO** pill (mobile) opens a summary of every data source.

| Feature | Default behaviour | Real or demo? |
| --- | --- | --- |
| Map | OpenStreetMap tiles via Leaflet (web); Apple/Google Maps (mobile) | **Real** |
| Places on the map | Real Astana places from OpenStreetMap: police, hospitals, 24/7 pharmacies, staffed 24/7 safe spots, landmarks incl. EXPO, Mega Silk Way and Mangilik El Avenue (`packages/shared/data/places.json`). Small cafés and corner shops are left out on purpose | **Real data, offline snapshot** |
| Public transport | 18 Astana LRT stations with line geometry and 1,121 bus stops from OpenStreetMap (`data/transit.json`) | **Real data, no live schedules** |
| Map filters | Exactly five: Safe Spots, Police, Hospitals, Pharmacies, Public Transport. Landmarks are always shown | — |
| Search | Bundled dataset **plus** live OpenStreetMap Nominatim, limited to Astana. Each result is tagged **Demo** or **Live** | Both, labelled |
| Walking routes | Real pedestrian routes from the public OSRM foot server (`routing.openstreetmap.de`), up to 3 alternatives, ranked by safe spots nearby + share on main streets − detour | **Real** |
| Walk + LRT | Ordered LRT stations from OSM; walking legs are real OSRM routes; LRT ride and wait times are **estimates** (no timetable data) | Estimated, labelled |
| Buses | OSM has no Astana bus line data, so Lumière shows the real nearest stops and links to Google Maps transit directions instead of inventing connections | Labelled limitation |
| Street lighting | Not available yet; main streets and nearby safe spots are used as proxies, and the app says so | — |
| Routing fallback | If routing is off or unreachable: a **straight-line estimate**, dashed, labelled "Estimate only — not a walkable route" | Demo, labelled |
| AI assistant | Local prepared answers with real nearby-place lookups (English + Russian keywords) | Demo, labelled |
| Accounts (sign-up, email code, log in, password recovery) | Lumière API (`apps/api`): scrypt-hashed passwords, 6-digit codes that expire in 10 min, resend cooldown, rate limits. Codes are emailed with Resend when `RESEND_API_KEY` is set; without it (development only) the code is shown on screen, labelled | **Real** with Resend |
| Trusted contacts | 1 minimum (needed for SOS), 2 maximum, validated, stored on the account in the API database | **Real** |
| SOS | Big button on the home screen + SOS in the top-right corner; confirmation with a 5-second cancellable countdown; idempotent request (never sent twice); SMS via Twilio to the saved contacts with delivery receipts. Without Twilio the alert is recorded, nothing is claimed as sent, and a labelled "send from my own phone" fallback opens the Messages app | **Real** with Twilio |
| Public demo link (`npm run build:demo`) | No server: accounts, contacts and SOS run on the built-in browser backend with the same rules. Data stays in each visitor's browser, the email code is shown on screen and **no SMS is sent** — every screen says so | Demo, labelled |
| Favourites, notes, reviews, profile | Stored on the device (localStorage / AsyncStorage). They survive reloads and app restarts | Local |
| Reviews from others | A few sample reviews, each tagged "Demo review" | Demo, labelled |
| Current location | Device GPS. If permission is denied or you are outside Astana, a labelled demo location near Baiterek is used | Real, with fallback |

---

## Project structure

```
smart-city-safety/
├── apps/
│   ├── web/                     React + Vite web app
│   │   ├── index.html
│   │   └── src/
│   │       ├── main.jsx         starts shared services, renders <App/>
│   │       ├── App.jsx          routes
│   │       ├── layouts/         MapLayout: map + floating panels / bottom sheet
│   │       ├── pages/           Explore, Place, Route, Saved, Profile, Login/Register/Verify
│   │       ├── components/      ui/ map/ search/ route/ place/ assistant/ layout/
│   │       ├── hooks/           theme → CSS variables, media queries, toasts
│   │       ├── services/        platform.js: localStorage, geolocation, tel: links
│   │       └── styles/          CSS using design-token variables only
│   │
│   └── mobile/                  Expo + React Native app
│       ├── app.json             Expo config (name, icons, permissions)
│       ├── app/                 Expo Router screens
│       │   ├── (tabs)/          index (map), route, saved, profile + custom tab bar
│       │   ├── place/[id].jsx   place details (native sheet on iOS)
│       │   ├── assistant.jsx    AI chat (modal)
│       │   └── auth/            login, register, verify
│       ├── components/          ui/ map/ search/ route/ place/ assistant/ auth/
│       ├── services/            platform.js: AsyncStorage, expo-location, haptics, env
│       └── styles/              theme access, fonts, native map styles
│
├── packages/
│   ├── design-system/           ONE source for both apps
│   │   ├── colors.js            light + night palettes, category colours
│   │   ├── typography.js        font family, sizes, text styles
│   │   ├── spacing.js           spacing, radii, elevation, layout, motion
│   │   ├── icons.js             shared icon set (Lucide paths)
│   │   ├── logo.js              flame logo paths
│   │   ├── theme.js             createTheme(mode), themeToCssVariables()
│   │   └── components/          recipes: button, chip, card, input, marker, route line, flame
│   │
│   └── shared/                  business logic for both apps
│       ├── config/appConfig.js  central runtime config + env overrides
│       ├── constants/           categories, the five map filters, tile providers, AI quick actions, nav, emergency numbers
│       ├── i18n/                kk.js, ru.js, en.js + t() — every UI string lives here
│       ├── data/                JSON: places, streets, transit (LRT + bus stops), demo reviews, assistant answers (kk/ru/en)
│       ├── models/              data model shapes (JSDoc) and factories
│       ├── services/            locations, geocoding, routing (walk + LRT), transit, AI, auth, profile, favourites, notes, reviews
│       │   ├── core/            service registry + HTTP helper
│       │   └── storage/         LocalDb (document DB over any key/value storage)
│       ├── stores/              shared observable state + actions
│       ├── hooks/               React hooks used by both apps
│       ├── components/          view models (what a route/place card shows)
│       ├── scripts/             fetch-osm-places.mjs, fetch-osm-transit.mjs (dataset generators)
│       └── tests/               Vitest tests
│
├── docs/
│   ├── CUSTOMIZATION.md         where to change name, logo, colours, fonts, map, data, AI…
│   ├── BACKEND_INTEGRATION.md   endpoints and data shapes for a future backend
│   └── DEPLOYMENT.md            Vercel, Netlify, Expo / EAS builds
├── assets/                      brand files (logo)
├── vercel.json                  Vercel config (primary host: build, SPA rewrites, headers)
├── netlify.toml                 Netlify config (alternative host)
├── .env.example
└── package.json                 npm workspaces
```

### How the two apps share code

```
             packages/design-system ──► tokens, icons, logo, component recipes
                       │
 apps/web  ◄───────────┼───────────►  apps/mobile
 (DOM, Leaflet, CSS)   │              (React Native, react-native-maps)
                       │
             packages/shared ──► config, services, stores, hooks, view models, data
```

- **Identical:** colours, fonts, spacing, icons, logo, marker and button recipes, categories, navigation items,
  search, routing, AI, auth, storage logic, and the text on every card (via view models).
- **Platform-specific:** only the rendering layer: `<div>` + CSS + Leaflet on web, `<View>` + StyleSheet + native maps on mobile.
  Native conventions are kept (tab bar, native sheets and modals, haptics, system alerts).

---

## Documentation

- **[docs/CUSTOMIZATION.md](docs/CUSTOMIZATION.md)**: change the app name, logo, colours, font, map provider,
  locations, categories, layers, AI quick actions and layout.
- **[docs/BACKEND_INTEGRATION.md](docs/BACKEND_INTEGRATION.md)**: switch from demo to production, with the API
  contract for each service.
- **[docs/DEPLOYMENT.md](docs/DEPLOYMENT.md)**: public URLs on Vercel (full demo at `/`, guest demo at `/guest`), the API host, and iOS/Android builds with EAS.

---

## Known limitations

- Public free services (OSRM demo server, Nominatim, OSM tiles) are for **light, fair use**. That is fine for a
  hackathon demo; production traffic needs your own or a commercial provider (see BACKEND_INTEGRATION.md).
- Lumière never claims a route is safe; it gives safety-oriented recommendations from available data and says so on every route.
- Bus line numbers and timetables for Astana are not in open data. Connect a GTFS/transit backend to enable real bus routing (see BACKEND_INTEGRATION.md).
- "Safe spots" reflect what is mapped in OpenStreetMap. Missing data means fewer spots, not less safety.
  The app says this next to every route.
- The mobile app was verified by bundling for iOS and Android and by `expo-doctor` (20/20). Run it on a device
  or simulator with Expo Go to try the native interactions.

Map data © OpenStreetMap contributors (ODbL). Icons: Lucide (ISC).
