# Deployment

There are two ways to put Lumière online:

| | Public demo | Full version |
| --- | --- | --- |
| What runs | Static web app only | Web app + Lumière API (`apps/api`) |
| Accounts, contacts, SOS | Built-in browser backend: same rules, data stays in each visitor's browser | Server database, shared across devices |
| Email code | Shown on screen (labelled "Demo version") | Emailed with Resend |
| SOS SMS | **Not sent** — the app says so and offers "send from my own phone" | Sent with Twilio, with delivery receipts |
| Cost / setup | Free, no keys | Hosting with a persistent disk + Resend + Twilio |
| Build | `npm run build:demo` | `npm run build:web` + `npm start` |

Push the `smart-city-safety` folder to a GitHub repository first (it is the repo root).

---

## Public demo

### GitHub Pages (automatic)
`.github/workflows/demo-pages.yml` runs the tests, builds the demo and publishes it on every push to `main`.

1. Push the repository to GitHub.
2. Repository **Settings → Pages → Build and deployment → Source: GitHub Actions**.
3. Open the **Actions** tab and wait for "Demo on GitHub Pages" to finish (about 2 minutes).
4. The link is `https://<your-github-name>.github.io/<repository-name>/`.

GitHub Pages is free for **public** repositories. For a private repository use Netlify or Vercel below.

### Netlify (works with private repositories)
1. On app.netlify.com: **Add new site → Import an existing project → GitHub**, pick the repository.
2. Leave every field as it is: `netlify.toml` sets the demo build (`npm run build:demo`), `apps/web/dist`, Node 22 and the SPA redirect.
3. **Deploy**. You get `https://<name>.netlify.app`, redeployed on every push.

### Vercel (works with private repositories)
1. On vercel.com: **Add New → Project**, import the repository.
2. **Root Directory: `apps/web`**. `apps/web/vercel.json` sets the demo build and the SPA rewrite.
3. **Deploy**.

---

## Full version (real email and SMS)

The API serves the web app too (`SERVE_WEB`), so one Node service is enough. Any host with Node 22.13+
and a persistent disk works (Render, Railway, Fly.io, a VPS).

1. Copy `apps/api/.env.example` to the host's environment variables. Required in production:
   `NODE_ENV=production`, `RESEND_API_KEY`, `EMAIL_FROM` (an address on a domain verified in Resend),
   `DATABASE_FILE` on the persistent disk, `TRUST_PROXY=true` behind the host's proxy.
   For SOS SMS: `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_FROM_NUMBER` or `TWILIO_MESSAGING_SERVICE_SID`,
   and `PUBLIC_API_URL` for delivery receipts.
2. Build command: `npm ci && npm run build:web`. Start command: `npm start`.
3. Health check: `GET /api/health` shows which email and SMS providers are active.

The server refuses to start in production without an email provider, so it can never show codes on screen there.

### Checklist after deploying
- Open the URL on a laptop and a phone. Below 760 px the layout switches to a bottom sheet + bottom navigation.
- Create an account, enter the code, add a trusted contact in the setup window.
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
