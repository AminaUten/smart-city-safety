# Deployment

Lumière has two public links from one deployment:

| Link | What the visitor gets |
| --- | --- |
| `https://<project>.vercel.app/` — **full demo** | Sign-up / sign-in screen → the whole app. Sign-up is name, email, phone and password, with no email-code step. |
| `https://<project>.vercel.app/guest` — **guest demo** | The app opens at once with a sample account and two fictional trusted contacts. No registration, nothing personal. Data lives only in that browser tab and is deleted when it is closed; no email or SMS is ever sent. The "Guest demo" badge and the profile page say so and lead to a real account. |

The two ways to run accounts:

| | Public demo (default on Vercel) | Full version |
| --- | --- | --- |
| What runs | Static web app only | Web app + Lumière API (`apps/api`) |
| Accounts, contacts, SOS | Built-in browser backend: same rules and validation, passwords hashed (PBKDF2), data stays in each visitor's browser | Server database (SQLite), shared across devices; passwords hashed (scrypt), sessions checked on the server |
| Email confirmation | None — sign-up signs in at once | `REQUIRE_EMAIL_VERIFICATION=true` (default, needs Resend) or `false` for a demo server |
| SOS SMS | **Not sent** — the app says so | Sent with Twilio |
| Build | `npm run build:demo` | `npm run build:web` + `npm start` |

---

## Vercel (primary)

`vercel.json` at the repository root sets everything: `npm ci`, `npm run build:demo`, output `apps/web/dist`,
the SPA rewrite (any path → `index.html`, so refreshing `/profile` or opening `/guest` never gives a 404; a missing
`/assets/…` file stays a real 404), long caching for hashed assets and basic security headers.

1. Push the repository to GitHub (in VS Code: **Source Control → Publish Branch / Publish to GitHub**).
2. On vercel.com: **Add New → Project → Import** the repository. Leave **Root Directory** as the repository root and
   every build setting as it is — `vercel.json` provides them. No environment variables are needed.
3. **Deploy**. Every push to `main` redeploys; pull requests get preview links.
4. **Settings → Deployment Protection**: keep **Vercel Authentication** off for Production (the default for the
   production domain), so visitors never see a Vercel login screen.
5. Check: open `/`, `/register`, `/guest`, then refresh on `/profile`.

### Why the API is not on Vercel
`apps/api` is a long-running Node server that keeps its data in an SQLite file. Vercel runs code as short-lived
serverless functions with a read-only, temporary filesystem, so the database would be lost between requests.
Host the API on a service with a persistent disk (below) and point the Vercel site at it with these
**Vercel → Settings → Environment Variables** (public values only, never secrets):

| Variable | Value |
| --- | --- |
| `VITE_BACKEND` | `server` |
| `VITE_API_BASE_URL` | `https://<your-api-host>/api` |

and on the API: `CORS_ORIGINS=https://<project>.vercel.app`. The guest link keeps running in the browser either way,
so guests can never read or change real accounts.

### Other static hosts
`netlify.toml` (Netlify) and `.github/workflows/demo-pages.yml` (GitHub Pages) build the same demo; both links work
there too (`/guest` included).

---

## Full version (real email and SMS)

The API serves the web app too (`SERVE_WEB`), so one Node service is enough. Any host with Node 22.13+
and a persistent disk works (Render, Railway, Fly.io, a VPS).

1. Copy `apps/api/.env.example` to the host's environment variables. Required in production:
   `NODE_ENV=production`, and either `RESEND_API_KEY` + `EMAIL_FROM` (an address on a domain verified in Resend) or
   `REQUIRE_EMAIL_VERIFICATION=false` for a demo server without email (password recovery is then unavailable),
   `DATABASE_FILE` on the persistent disk, `TRUST_PROXY=true` behind the host's proxy.
   For SOS SMS: `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_FROM_NUMBER` or `TWILIO_MESSAGING_SERVICE_SID`,
   and `PUBLIC_API_URL` for delivery receipts.
2. Build command: `npm ci && npm run build:web`. Start command: `npm start`.
3. Health check: `GET /api/health` shows which email and SMS providers are active.

The server refuses to start in production without an email provider unless `REQUIRE_EMAIL_VERIFICATION=false`, and it never shows codes on screen there.

### Checklist after deploying
- Open the URL on a laptop and a phone. Below 760 px the layout switches to a bottom sheet + bottom navigation.
- Create an account (enter the emailed code if verification is on), add a trusted contact in the setup window.
- Open `/guest` in a private window: the map opens at once with the sample account.
- Press **SOS**: a 5-second countdown with **CANCEL**; cancel once, then let it finish.
- Settings: switch theme (Auto / Day / Night) and language (Қазақша / Русский / English).
- Reload the page: you stay signed in. Sign out and sign in again.
- Open a place, then **Route here**: real walking routes with safe-spot counts.
- Geolocation needs HTTPS (all hosts above provide it). Outside Astana, a labelled demo location is used.

---

## Mobile: Expo

### Run on your phone (development)
```bash
npm run dev:mobile
```
Install **Expo Go** (SDK 58) on iOS or Android and scan the QR code. The phone and computer must be on the same
network, or use `npx expo start --tunnel` from `apps/mobile`.

Simulators: press `i` (Xcode required) or `a` (Android Studio emulator required) in the Expo terminal.

### Build installable apps with EAS
```bash
npm i -g eas-cli
cd apps/mobile
eas login
eas build:configure                 # creates eas.json
eas build --platform android --profile preview    # APK you can share
eas build --platform ios --profile preview        # needs an Apple Developer account
```
App identifiers are set in `apps/mobile/app.json` (`kz.lumiere.app`). Change them before publishing.

For store releases: `eas build --profile production`, then `eas submit`.

### Google Maps on Android release builds
Expo Go and debug builds show Google Maps without setup. For a **release** Android build, add a Google Maps API key:
```json
// apps/mobile/app.json → expo.android
"config": { "googleMaps": { "apiKey": "YOUR_ANDROID_MAPS_KEY" } }
```
iOS uses Apple Maps and needs no key. Alternatively set `EXPO_PUBLIC_MOBILE_MAP_RENDERER=tiles` with a MapTiler key
to use the same raster tiles as the web app.

### Environment variables for builds
`EXPO_PUBLIC_*` variables are inlined at bundle time. Put them in `apps/mobile/.env.local` for local runs, or in
EAS environment variables / `eas.json` → `build.<profile>.env` for cloud builds.
