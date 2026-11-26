# YouTube Select (Android-installable PWA)

A small installable web app that shows videos sourced from channels you explicitly approve. It supports uploaded videos, live streams, and a **short-video** tab.

## Important limitations
- This is a channel-filtered viewer, not a device-wide lock. It cannot block the separate YouTube app, browser tabs, or other video apps. For stronger controls, use Android Family Link / device app controls with a parent or guardian.
- YouTube Data API does not expose a definitive Shorts classification field. The Shorts tab uses a duration heuristic (180 seconds or less), so it can include ordinary short videos and miss some Shorts.
- Playback uses YouTube's embedded player. Some videos or live streams may disallow embedding.
- YouTube API quotas and YouTube's Terms of Service apply. Do not use this app to bypass ads, access controls, or platform restrictions.

## Setup
1. Create a Google Cloud project and enable **YouTube Data API v3**.
2. Create an API key. Restrict it to YouTube Data API v3 and, after deployment, to your website's HTTP referrers. Do not publish an unrestricted key.
3. Host this folder on an HTTPS static host (GitHub Pages works).
4. Open the hosted URL in Chrome on Android. Open Settings (⚙), paste your API key, and save.
5. Open Channels and add channels using their YouTube `@handle` or channel ID (usually begins `UC`).
6. Use the Videos, Shorts, and Live tabs. In Chrome, use **⋮ → Add to Home screen / Install app**.

## GitHub Pages from a phone
- Create a GitHub repository and upload all files from this folder to its root.
- In repository **Settings → Pages**, choose deploy from branch, select `main` and `/ (root)`, then save.
- Wait for the Pages URL, open it in Chrome, and configure the API key.

## Privacy
The allowlist and API key are stored in this browser's local storage. Anyone with access to the browser profile can inspect them. The app sends API requests to Google YouTube Data API and loads the YouTube embedded player. No app-specific server is used.

## Files
- `index.html` — app layout
- `style.css` — mobile UI
- `app.js` — allowlist, YouTube API, filtering and playback
- `manifest.json`, `sw.js` — installability and basic offline shell
