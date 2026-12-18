# BGEN — Blue-Green Ecological Network & Corridor Protection Platform

A beginner-friendly, mobile-first PWA for the IDEA LAB-1 classroom project. The app combines a demo map, short learning guide, community observations, corridor assessments, a simple connectivity graph, stewardship pledges, and a local dashboard.

## Install the Android APK

**[Download the latest BGEN APK](https://github.com/palv10865/bgen-app/releases/latest/download/bgen-app-debug.apk)** from GitHub Releases. This debug-signed APK is for testing and sideloading; Android may ask you to allow installs from your browser. A new APK is published automatically when a `v*` version tag is pushed. Since each CI run uses a temporary debug signing key, uninstall an older debug APK before installing a newer one.

> **DEMO DATA:** All included places, reports, and example scores are invented for demonstration around Mira Road, Thane. They are not verified field observations or survey data. Do not use the ranking or graph as an ecological decision tool.

## Project tree

```text
bgen-app/
  index.html                 App pages and strict Content Security Policy
  manifest.json              PWA install metadata
  service-worker.js          App-shell/offline and map-tile caching
  package.json               Optional Capacitor build tools
  css/style.css              Responsive green/blue theme and dark mode
  js/
    app.js                   Navigation and feature wiring
    map.js                   Leaflet maps and approximate location display
    storage.js               IndexedDB data-access layer
    report.js                Report display and coordinator review controls
    assess.js                Corridor scoring and score history
    graph.js                 Graph components and articulation-point analysis
    dashboard.js             Charts, priority ranking, CSV export
    security.js              Validation, photo metadata removal, IDs
  data/sample-data.json      Clearly labelled fictional demo records
  icons/icon.svg             App icon
  scripts/build.mjs          Copies static app files into Capacitor webDir
```

## Run locally

1. Open the `bgen-app` folder in VS Code.
2. Install the **Live Server** extension (free).
3. Right-click `index.html` and choose **Open with Live Server**.
4. Allow the initial network load so Leaflet, Chart.js, and map tiles can be cached. Map tiles require a connection the first time each tile is viewed.

The app must be served from `localhost` or HTTPS for service workers, install, and geolocation. IndexedDB stores reports, assessments, pledges, and demo assets on this device. The map and charts are loaded on demand; if their library was not cached before going offline, the other app features remain available.

## Install on Android

On Android Chrome, visit the HTTPS deployment and use **Install app** / **Add to Home screen** from the browser menu. To check offline behavior, first visit the demo map and dashboard while online, then enable airplane mode and reload. Previously visited OSM tiles are cached; unseen tiles cannot be loaded offline.

## Free static deployment

### GitHub Pages

1. Create a GitHub repository and upload the contents of `bgen-app/` to its root (or configure Pages to publish the `bgen-app` folder).
2. In **Settings → Pages**, choose the deployment branch and folder, then save.
3. Wait for the Pages URL. HTTPS is supplied by GitHub Pages.

### Netlify

1. Import the Git repository into Netlify, or drag and drop the `bgen-app` folder in Netlify's free manual deploy.
2. For the static PWA, leave the build command empty and set the publish directory to `.` when deploying this folder directly.
3. Confirm the site URL uses HTTPS.

Neither option requires a paid API or API key. OpenStreetMap tile availability and usage policy still apply.

## Build the Android APK with Capacitor

Install Node.js 24 LTS, Android Studio, and the Android SDK first. In a terminal opened in `bgen-app`:

```bash
npm ci
npm run build
npx cap sync android
npx cap open android
```

In Android Studio, select **Build → Build Bundle(s) / APK(s) → Build APK(s)**. The generated APK is for testing; review signing and privacy requirements before distribution. After changing web files, run `npm run build` and `npx cap sync` again.

The GitHub Actions workflow builds and attaches `bgen-app-debug.apk` to a GitHub Release whenever a version tag such as `v1.0.0` is pushed. Debug builds are installable for testing but are not production release-signing credentials.

## Data, privacy, and security notes

- The browser stores data locally using IndexedDB. `storage.js` is the single data-access boundary, intended to be replaced with a Node/Express + SQLite API later.
- Local collections map to the requested model: `users` (local anonymous role only), `assets` (including patches and corridors), `reports`, `assessments` (six scores plus total), and `pledges`. Records use a generic local `id` and camelCase fields; when adding a backend, map these to `user_id`, `asset_id`, `report_id`, `assess_id`, `total_score`, and the other snake_case column names in the project brief.
- This project has no account server. The Visitor / Volunteer / Coordinator selector is a **demo role switch**, not authentication. Coordinator-only review controls are enforced in the UI logic and are not secure against a user editing browser code.
- Reports start as `pending`. Coordinators can mark user-created reports verified or rejected. Demo examples cannot be reviewed.
- Coordinates are displayed rounded for non-coordinator roles and CSV export uses approximate coordinates. This is a classroom privacy demonstration, not a way to protect sensitive information from someone with device access.
- Photo uploads accept JPG/PNG up to 2 MB. The browser decodes and re-encodes the image before storing it, which removes embedded EXIF/GPS metadata.
- User text is length-checked and rendered with text nodes; it is never inserted as HTML. The page has a restrictive Content Security Policy.
- Never trespass, touch hazardous waste, disturb wildlife, or approach an unsafe site. Do not upload personal or sensitive information. For urgent hazards, contact local authorities.
- A production backend should add password hashing with bcrypt, secure sessions/JWT, rate limiting, Helmet/security headers, server-side role checks, validated parameterised queries, and a documented data-retention policy.

## Test checklist

- [ ] Home map shows layers for water, green patches, corridors, threats, barriers, and action sites. Toggle each layer.
- [ ] Learn and Privacy & Safety pages work from mobile bottom navigation and More.
- [ ] Submit a valid threat observation with a map pin; confirm it is pending and still present after refresh.
- [ ] Future dates, empty descriptions, unsupported photo formats, and photos over 2 MB are rejected.
- [ ] Try report review as Visitor/Volunteer (no review buttons); switch to Coordinator and verify or reject a user-created report.
- [ ] Score all six corridor criteria from 0–3; total stays within 0–18; history and trend update after save.
- [ ] Priority table reorders based on scores and segment importance.
- [ ] Remove a patch in Graph Analysis and observe connected groups and articulation points.
- [ ] Save one or more pledges; confirm no name/email is requested.
- [ ] Dashboard counts/charts update, and CSV downloads with approximate coordinates.
- [ ] Toggle dark mode and reload; try Clear saved local activity and confirm demo examples remain.
- [ ] While online, load map tiles and the dashboard; go offline and reload to verify the app shell and saved data still work.
- [ ] Use Lighthouse in Chrome DevTools for PWA, performance, and accessibility. Lighthouse results depend on network, browser, and host; no score is guaranteed.
