# Christmas Pop

A tapping game for a pre-reader four-year-old: Christmas objects float up a
night sky, and every touch pops something fun. No text, no menus, no scores,
no failure, no ads, no links, no tracking — nothing that can stop him
tapping.

Built with Vite + TypeScript + Canvas 2D. See `plan.md` for the full spec and
`docs/` for the phase briefs; `NOTES.md` records build decisions.

## Install

Requires Node 20+ (built and tested on Node 26).

```sh
npm install
npx playwright install chromium   # only needed for the e2e tests
```

## Run it

```sh
npm run dev
```

Open http://localhost:5173 in a browser. First tap or click unlocks audio
(browsers block sound before a user gesture).

## Test

```sh
npm run typecheck     # tsc --noEmit
npm test              # unit tests (vitest)
npm run test:e2e      # browser tests (playwright, chromium)
npm run test:all      # typecheck + unit + e2e + production build
```

The e2e tests start their own dev server (port 5173) and a preview server
(port 4174) for the offline/PWA tests — no servers need to be running by hand.
They run at three phone viewports: 390×844, 844×390 and 320×568.

`window.__game` (the test hook the specs use) exists only in dev and test
builds — it is not in the production bundle.

## Build

```sh
npm run build         # typecheck + vite build -> dist/
npm run preview       # serve dist/ locally
```

The production build registers a service worker, so it works offline after
the first load — but only from `localhost` or an HTTPS origin (browser rule
for service workers), not from a plain-HTTP LAN address.

## Play it on a phone over Wi-Fi

With the phone and this PC on the same Wi-Fi network:

1. Start the dev server bound to all interfaces:

   ```sh
   npm run dev -- --host
   ```

2. Find this PC's LAN IP (Windows: `ipconfig` → IPv4 Address, e.g.
   `192.168.1.23`).

3. On the phone, open `http://<that-IP>:5173` (e.g. `http://192.168.1.23:5173`)
   in the browser. If Windows Firewall prompts, allow Node on private
   networks.

Notes:

- Add it to the phone's home screen for a fullscreen experience. The PWA
  manifest and icons are in the build; true offline play on the phone needs
  the HTTPS/localhost rule above, so for Wi-Fi play just keep the dev server
  running.
- Sound starts after the first tap (browser autoplay rule).
- Rotate the phone freely — the game re-lays-out mid-party without losing
  progress.