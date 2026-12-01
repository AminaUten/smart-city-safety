# Backend integration guide

The frontend is backend-ready. UI components never call `fetch`; they call **services** in
`packages/shared/services/`. Each service has a demo/local implementation and a `backend` implementation that calls
`{API_BASE_URL}` through `services/core/http.js` (`apiRequest`), which adds the `Authorization: Bearer <token>` header.

## Switching to production

```bash
# apps/web/.env.local
VITE_APP_MODE=production
VITE_API_BASE_URL=https://api.example.kz

# apps/mobile/.env.local
EXPO_PUBLIC_APP_MODE=production
EXPO_PUBLIC_API_BASE_URL=https://api.example.kz
```

In `production` mode, every provider you have **not** set explicitly becomes `backend`. You can also migrate one
service at a time, for example keep demo AI but use real auth:

```bash
VITE_AUTH_PROVIDER=backend
VITE_DATA_PROVIDER=backend
VITE_AI_PROVIDER=demo
```

| Variable | Values | Service file |
| --- | --- | --- |
| `*_GEOCODING_PROVIDER` | `demo` · `nominatim` · `hybrid` · `backend` | `geocodingService.js` |
| `*_ROUTING_PROVIDER` | `osrm` · `openrouteservice` · `backend` · `demo` | `routingService.js` |
| `*_AI_PROVIDER` | `demo` · `backend` | `aiService.js` |
| `*_AUTH_PROVIDER` | `demo` · `backend` | `authService.js` |
| `*_DATA_PROVIDER` | `local` · `backend` | `locationsService.js`, `favoritesService.js`, `notesService.js`, `reviewsService.js`, `profileService.js` |

Keep all secret keys (LLM, SMS, database) on the server. Anything in `VITE_*` / `EXPO_PUBLIC_*` ships to the client.

---

## API contract

All bodies are JSON. Data shapes are documented in `packages/shared/models/index.js`.

### Authentication (`authService.js`)
| Method | Path | Body | Response |
| --- | --- | --- | --- |
| POST | `/auth/sms/start` | `{ phone: "+77011234567", mode: "signin" \| "register", name? }` | `{ verificationId }` |
| POST | `/auth/sms/verify` | `{ verificationId, code }` | `{ user: User, token }` |
| POST | `/auth/logout` | – | `204` |

Good fits behind these endpoints: Firebase Phone Auth, Supabase OTP, or Twilio Verify. Errors should return
`{ message, code }`, and the UI shows `message`.

### Profile (`profileService.js`)
| Method | Path | Body | Response |
| --- | --- | --- | --- |
| PATCH | `/me` | `{ name?, homeAddress?, trustedContact? }` | `User` |
| GET | `/me/reviews` | – | `{ reviews: Review[] }` |

### Locations (`locationsService.js`)
| Method | Path | Response |
| --- | --- | --- |
| GET | `/locations` | `{ places: Location[] }` (loaded once at start-up) |

### Geocoding (`geocodingService.js`)
| Method | Path | Response |
| --- | --- | --- |
| GET | `/geocode?q=…` | `{ results: Location[] }`, which must be limited to Astana |

### Routing (`routingService.js`)
| Method | Path | Body | Response |
| --- | --- | --- | --- |
| POST | `/routes/walking` | `{ origin: {latitude, longitude}, destination: {…} }` | `{ routes: [{ id?, distanceMeters, durationSeconds, geometry: [[lat, lng], …] }] }` |

The frontend adds safe-spot analysis and badges itself (`annotateRoutes`). A backend can return its own
`safety` object to override it, for example with lighting data. Good engines: self-hosted OSRM/Valhalla/GraphHopper
with a foot profile, or openrouteservice (already supported client-side with `ROUTING_PROVIDER=openrouteservice`).

### Public transport (`transitService.js`, `routingService.planTrip`)
Today: LRT journeys come from OSM station order with estimated times; buses show the nearest real stops and an
external transit link, because Astana bus lines are not in open data. To enable real multimodal routing, run an
OpenTripPlanner (or similar) instance on a GTFS feed for Astana and expose:

| Method | Path | Body | Response |
| --- | --- | --- | --- |
| POST | `/routes/transit` | `{ origin, destination, departAt? }` | `{ routes: Route[] }` with `kind: 'transit'` and `legs: [{ type: 'walk' \| 'ride', mode, line, fromStop, toStop, stops, durationSeconds, waitSeconds, geometry }]` |

The UI already renders these legs (mode strip, step-by-step segments, map lines per mode).

### Reverse geocoding (`geocodingService.reverseGeocode`)
| Method | Path | Response |
| --- | --- | --- |
| GET | `/geocode/reverse?lat=&lon=` | `{ address }` |

### AI chat (`aiService.js`)
| Method | Path | Body | Response |
| --- | --- | --- | --- |
| POST | `/ai/chat` | `{ message, history: [{ role, content }], context: { language, location, selectedPlace } }` | `{ text, actions?, quickReplies? }` — answer in `context.language` (kk/ru/en) |

`actions` the UI already renders as buttons:
```json
{ "type": "select-place", "placeId": "landmark-baiterek", "label": "Show on map" }
{ "type": "route-to", "placeId": "osm-node-123", "label": "Walk there" }
{ "type": "open-planner", "label": "Open route planner" }
{ "type": "call", "number": "102", "label": "Call 102" }
{ "type": "show-filter", "filterId": "safeSpots", "label": "Show safe spots" }
```
Server sketch with Claude (`claude-opus-5-5` or a faster model): pass the user's location and the nearest places
from your database as context, and ask the model to answer in the JSON shape above (tool use or structured output).

### Favourites (`favoritesService.js`)
| Method | Path | Body | Response |
| --- | --- | --- | --- |
| GET | `/favorites` | – | `{ favorites: Favorite[] }` |
| POST | `/favorites` | `{ placeId, place }` | `Favorite` |
| DELETE | `/favorites/:placeId` | – | `204` |

### Notes (`notesService.js`)
| Method | Path | Body | Response |
| --- | --- | --- | --- |
| GET | `/notes?placeId=` | – | `{ notes: Note[] }` |
| POST | `/notes` | `{ placeId, placeName, text }` | `Note` |
| PATCH | `/notes/:id` | `{ text }` | `Note` |
| DELETE | `/notes/:id` | – | `204` |

### Reviews (`reviewsService.js`)
| Method | Path | Body | Response |
| --- | --- | --- | --- |
| GET | `/places/:id/reviews` | – | `{ reviews: Review[] }` |
| POST | `/places/:id/reviews` | `{ rating, text, tags, placeName }` | `Review` |
| DELETE | `/reviews/:id` | – | `204` |

---

## Suggested database tables (PostgreSQL / Supabase)

```sql
create table users      (id uuid primary key, phone text unique not null, name text, trusted_contact text, created_at timestamptz default now());
create table places     (id text primary key, name text, aliases text[], category text, address text, street text,
                         latitude double precision, longitude double precision, opening_hours text, open24h boolean,
                         phone text, website text, source text);
create table favorites  (user_id uuid references users, place_id text, place jsonb, created_at timestamptz default now(),
                         primary key (user_id, place_id));
create table notes      (id uuid primary key, user_id uuid references users, place_id text, place_name text, text text,
                         created_at timestamptz default now(), updated_at timestamptz default now());
create table reviews    (id uuid primary key, user_id uuid references users, place_id text, rating int check (rating between 1 and 5),
                         text text, tags text[], created_at timestamptz default now());
```
With Supabase you can skip the REST layer: write a small adapter that implements the same service functions with
`supabase.from('favorites')…` and switch to it in each service's `backend` branch.

## Replacing local storage only

`LocalDb` (`services/storage/localDb.js`) runs on any adapter with async `getItem` / `setItem` / `removeItem`.
To move to IndexedDB on web (larger quota), write an adapter and pass it to `initializeApp({ storage })`
in `apps/web/src/main.jsx`. Nothing else changes.

## Moving off the free public services

| Service | Free default | Production option |
| --- | --- | --- |
| Map tiles | tile.openstreetmap.org (fair use) | MapTiler / Stadia / self-hosted tiles (`MAP_PROVIDER=maptiler`) |
| Geocoding | nominatim.openstreetmap.org (max 1 req/s) | Self-hosted Nominatim/Photon, or your `/geocode` endpoint |
| Routing | routing.openstreetmap.de (fair use) | Self-hosted OSRM/Valhalla, openrouteservice key, or `/routes/walking` |
| Place data | Overpass API (build-time script) | Your `places` table, synced from OSM extracts |
