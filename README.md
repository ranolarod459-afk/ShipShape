# ShipShape

ShipShape is an offline-first daily-life dashboard for seafarers. Its app shell is cached as an installable Progressive Web App, and routines, food logs, goals, todos, rotation-aware planning, monthly stats, and settings are stored on the device in IndexedDB. The app makes no API calls and has no backend or account.

Set personal daily calorie and protein targets, plus optional carb and fat targets, from **Nutrition → Edit daily goals**. Changes apply from the current day while earlier goals and food logs are preserved.

## Run locally

```sh
npm install
npm run dev
```

Create a production build with `npm run build`; use `npm run preview` to serve that build locally. The first page load needs a connection to download the app. Once installed, the cached shell and local data work without connectivity. Connectivity is only needed again to receive a future app update.

## Install on an iPhone

1. Deploy ShipShape to an HTTPS URL and open it once in **Safari** while connected.
2. Tap **Share**, then **Add to Home Screen**, then **Add**.
3. The ShipShape icon appears on the home screen. Open it from there for a full-screen app experience.
4. After the first load/install, ShipShape works offline, including during extended trips at sea.

On Android and supported desktop browsers, open **More → Download** and tap **Install ShipShape**. The button opens the browser's native install prompt when available; otherwise use the browser's install or add-to-home-screen menu.

A PWA is installed by the browser, not downloaded as an APK or IPA. iOS does not provide websites with a programmatic install prompt, so on iPhone the button explains the required Safari **Share → Add to Home Screen** steps.

## Deploy to Vercel

1. Import this project into Vercel.
2. Keep the build command as `npm run build` and the output directory as `dist`.
3. Deploy and use the HTTPS deployment URL for the first load and iPhone installation.

`vercel.json` is included for static hosting. There is no server-side application or data service to configure. Export a JSON backup from **More → Settings** and keep it somewhere safe; restoring a backup replaces the data currently stored on the device.

## Offline storage and privacy

All app records are stored locally in the browser's IndexedDB database. Clearing browser/site data or uninstalling the browser can remove that data, so use the JSON export periodically. No analytics, remote fonts, external APIs, cloud sync, or account sign-in are used.
