# Deployment

## Web: public URL

The web app is a static single-page app (`apps/web/dist`). SPA rewrites are already configured, so deep links
such as `/place/landmark-baiterek` work after a reload.

Push the `smart-city-safety` folder to a GitHub repository first (it can be the repo root).

### Vercel
1. On vercel.com, choose **Add New → Project** and import the repository.
2. Set **Root Directory** to `apps/web`. Vercel detects the npm workspace and installs from the monorepo root.
3. Framework preset: **Vite**. Build command `npm run build`, output directory `dist` (the defaults).
4. Optional: add environment variables (`VITE_…`) from `.env.example`.
5. Click **Deploy**. You get a public URL such as `https://lumiere.vercel.app`.

`apps/web/vercel.json` holds the SPA rewrite.

CLI alternative:
```bash
npm i -g vercel
cd apps/web && vercel          # preview
vercel --prod                  # production
```

### Netlify
1. On app.netlify.com, choose **Add new site → Import an existing project** and pick the repository.
2. Leave **Base directory** empty (the repo root). `netlify.toml` already sets:
   - build command `npm run build:web`
   - publish directory `apps/web/dist`
   - Node 22 and the SPA redirect
3. Optional: add `VITE_…` environment variables under **Site configuration → Environment variables**.
4. Click **Deploy**.

CLI alternative:
```bash
npm i -g netlify-cli
npm run build:web
netlify deploy --dir=apps/web/dist          # preview
netlify deploy --dir=apps/web/dist --prod   # production
```

### Checklist after deploying
- Open the URL on desktop and phone. The layout switches to a bottom sheet + bottom nav below 760 px.
- Search "EXPO" and "Kabanbay": results show **Demo** and **Live** tags.
- Switch the language in Profile → Settings (Қазақша / Русский / English).
- Open a place, then tap **Route here**: real walking routes with safe-spot counts.
- Tap the flame, then **Nearest police**.
- Geolocation needs HTTPS. Vercel and Netlify provide it. Outside Astana, the labelled demo location is used.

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
