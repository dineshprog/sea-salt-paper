# Sea Salt & Paper (Browser + Mobile Controller)

A real-time local-multiplayer (2–4 players) web implementation of **Sea Salt & Paper** — including both the **Extra Salt** and **Extra Pepper** expansions plus human-like **AI players** — using a Jackbox-style dual-screen architecture:

- **Host View (`/host`):** Shared ocean game board for a laptop or TV with Draw Deck, Discard Piles A & B, player scores, played duo/trio sets, Extra Pepper event banner, live banter speech bubbles, mid-game **New Game** controls, sound toggle, and a scannable LAN QR code.
- **Player View (`/play/:roomCode`):** Mobile-first private hand controller with live score calculator, pair/trio highlighting, blind-pick Shark + Swimmer card stealing (with Web Audio sound effects), Crab pile viewer, Lobster top-5 picker, Water Rodeo swaps & duo steals, Coral Reef shield, Angelfish matches, and `STOP` / `LAST CHANCE` controls.

## Features

- **Full 58-Card Base Game** with custom geometric faceted origami SVG illustrations and exact color distribution.
- **Extra Salt Expansion (+8 Cards → 66-Card Deck):** Jellyfish (×2), Lobster (×1), Starfish (×3), Seahorse (×1), and Cast of Crabs (×1).
- **Extra Pepper Expansion (12 Event Cards):** Hermit Crab, Sunfish, Water Rodeo, Dance of the Shells, Kraken, Tornado, Dance of the Mermaids, Treasure Chest, Diodon Fish, Angelfish, Dolphins, and Coral Reef — with round-wide rules and persistent trophy (`+`/`−`) ownership.
- **Mix Humans & AI Players:** Play 2 humans + 1–2 AI, 3 humans + 1 AI, solo vs AI, or AI-only. Players (`Maya`, `Sam`, `Leo`, `Zoe`, `Ben`, `Tara`) play fairly without peeking, pace turns naturally, and react with table banter speech bubbles.
- **Synthesized Sound Effects:** Web Audio API sounds for Shark + Swimmer alerts, card steals, victim reactions, and Jellyfish stings (with mute toggle).
- **Mid-Game Restart & New Game:** Restart Round 1 immediately or return to the Lobby (keeping the same QR code) while toggling Extra Salt and Extra Pepper.

See [PLAN.md](./PLAN.md) for the original architecture specification.

## GitHub Pages Deployment (`github-pages` branch)

This branch runs **100% in the browser** — no backend server required!

- **Play Right Here (`/solo`):** Instant offline play against 1–3 smart tablemates (`Maya`, `Sam`, `Leo`, `Zoe`, etc.) with Extra Salt & Extra Pepper.
- **Host & Phone Multiplayer (`/#/host` & `/#/play/:roomCode`):** The Host browser tab runs the authoritative game engine in memory and phones connect directly via **PeerJS (WebRTC)**. Uses `HashRouter` and relative Vite asset paths (`base: './'`) so it works cleanly on any GitHub Pages subpath.
- **Auto-Deploy:** Included `.github/workflows/deploy-pages.yml` automatically builds `client/dist` and deploys on every push to `github-pages`. In your GitHub repo go to **Settings → Pages → Build and deployment → Source** and choose **GitHub Actions**.

## Quick Start

```bash
npm run install:all
npm run dev
```

This starts both:
- **Backend (Express + Socket.IO):** `http://localhost:3001`
- **Frontend (Vite + React):** `http://localhost:5173` (accessible on your Wi-Fi LAN via `http://<YOUR_LOCAL_IP>:5173`)

Open `http://localhost:5173/host` on your TV or laptop, toggle expansions or add AI seats if desired, scan the QR code with phones on the same Wi-Fi, and click **Start Game**.

## Scripts

- `npm run dev` — Launches server and client together with `concurrently` and prints the Host Local & LAN URLs.
- `npm run build` — Compiles TypeScript for both `server/` and `client/` into production bundles.
- `npm run test` — Runs unit & full-game AI simulation tests covering base, Extra Salt, Extra Pepper, stealing, restart, and scoring rules.
- `npm run start` — Starts the compiled production server (serving both API/WebSocket and built `client/dist/` on port `3001`).

## Troubleshooting

- If `node` or `npm` is not found in a new terminal on this machine, Node.js v22 LTS is installed locally at `~/.local/node/bin`:
  ```bash
  export PATH="$HOME/.local/node/bin:$PATH"
  ```
- If phones cannot reach the LAN URL, ensure they are on the same Wi-Fi network and macOS Firewall allows incoming connections for Node.
