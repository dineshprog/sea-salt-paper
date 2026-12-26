# Project Specification: Sea Salt & Paper (Browser + Mobile Controller)

## 1. Architecture Overview

Build a real-time, local-multiplayer (2–4 players) web implementation of the card game **Sea Salt & Paper** using a **Jackbox-style dual-screen architecture**:

* **Host View (`/host` — Desktop/TV Browser):** Displays the shared game board (draw deck, 2 discard piles, played duo cards per player, round/total scores, turn indicator, animations, and a **QR Code** for joining).
* **Player View (`/play/:roomCode` — Mobile Phone Browser):** Displays the player's private hand of colorful cards, live score calculator, and interactive turn controls (draw, play duo pairs, discard, call STOP / LAST CHANCE).

### Tech Stack

* **Backend:** Node.js, Express, TypeScript, Socket.IO (authoritative game state server).
* **Frontend:** React, Vite, TypeScript, Tailwind CSS, `socket.io-client`, `qrcode.react`, `framer-motion` (for smooth card animations).
* **Network Discovery:** Server must detect the host machine's local LAN IPv4 address (via Node's `os.networkInterfaces()`) so the QR code encodes `http://<LOCAL_IP>:<PORT>/play/<ROOM_CODE>` and phones on the same Wi-Fi can connect immediately.

---

## 2. Recommended Folder Structure

```text
sea-salt-paper/
├── server/
│   ├── src/
│   │   ├── index.ts              # Express + Socket.IO server & LAN IP helper
│   │   ├── types.ts              # Shared TypeScript interfaces (Card, GameState, Player)
│   │   ├── deck.ts               # Complete 58-card deck definition & shuffle logic
│   │   ├── scoring.ts            # Exact Sea Salt & Paper scoring engine
│   │   └── gameEngine.ts         # State machine (turns, duo effects, STOP/LAST CHANCE)
│   └── package.json
└── client/
    ├── src/
    │   ├── components/
    │   │   ├── Card.tsx          # Colorful origami-styled card component (SVG + Tailwind)
    │   │   ├── QRJoinModal.tsx   # Lobby QR code + room code display
    │   │   └── ScoreModal.tsx    # End-of-round & end-of-game scoring breakdown
    │   ├── pages/
    │   │   ├── Home.tsx          # Choose "Host a Game" or "Join with Code"
    │   │   ├── HostBoard.tsx     # Main shared table view (TV/Laptop)
    │   │   └── PlayerHand.tsx    # Mobile-first private hand & action controls
    │   ├── socket.ts             # Socket.IO client instance
    │   └── App.tsx
    └── package.json
```

---

## 3. Complete Game Rules & 58-Card Deck Data

### Target Winning Scores

* **2 Players:** 40 points
* **3 Players:** 35 points
* **4 Players:** 30 points

### Exact 58-Card Deck (`server/src/deck.ts`)

Every card has `{ id, type, category, color, hex }`.

| Category | Card Type | Count | Color Distribution | Effect / Scoring |
| --- | --- | --- | --- | --- |
| **Duo** (1 pt per played pair) | **Crab** | 9 | 2 Dark Blue, 2 Light Blue, 2 Yellow, 1 Black, 1 Light Grey, 1 Light Green | **Pair Effect:** Choose one discard pile, view all cards in it, take 1 into your hand. |
| **Duo** | **Boat** | 8 | 2 Dark Blue, 2 Light Blue, 2 Yellow, 2 Black | **Pair Effect:** Immediately take another turn. |
| **Duo** | **Fish** | 7 | 2 Dark Blue, 1 Light Blue, 1 Yellow, 2 Black, 1 Light Green | **Pair Effect:** Draw the top card of the deck directly into your hand. |
| **Duo** | **Swimmer** | 5 | 1 Dark Blue, 1 Light Blue, 1 Yellow, 1 Black, 1 Light Orange | **Pair with Shark:** Steal 1 random card from another player's hand. |
| **Duo** | **Shark** | 5 | 1 Dark Blue, 1 Light Blue, 1 Black, 1 Light Green, 1 Purple | **Pair with Swimmer:** Steal 1 random card from another player's hand. |
| **Collector** | **Shell** | 6 | 1 Dark Blue, 1 Light Blue, 1 Yellow, 1 Black, 1 Light Grey, 1 Light Green | 1/2/3/4/5/6 cards = **0 / 2 / 4 / 6 / 8 / 10 pts** |
| **Collector** | **Octopus** | 5 | 1 Light Blue, 1 Yellow, 1 Light Grey, 1 Light Green, 1 Purple | 1/2/3/4/5 cards = **0 / 3 / 6 / 9 / 12 pts** |
| **Collector** | **Penguin** | 3 | 1 Light Pink, 1 Light Orange, 1 Purple | 1/2/3 cards = **1 / 3 / 5 pts** |
| **Collector** | **Sailor** | 2 | 1 Pink, 1 Light Orange | 1/2 cards = **0 / 5 pts** |
| **Multiplier** | **Lighthouse** | 1 | 1 Purple | **+1 pt** per Boat (in hand + played) |
| **Multiplier** | **Fish Shoal** | 1 | 1 Light Grey | **+1 pt** per Fish (in hand + played) |
| **Multiplier** | **Penguin Colony** | 1 | 1 Light Green | **+2 pts** per Penguin (in hand + played) |
| **Multiplier** | **Captain** | 1 | 1 Light Orange | **+3 pts** per Sailor (in hand + played) |
| **Mermaid** | **Mermaid** | 4 | 4 White | 1st Mermaid = count of your most frequent color; 2nd = 2nd most frequent, etc. **4 Mermaids = Instant Game Win.** |

### Turn Flow & State Machine (`server/src/gameEngine.ts`)

1. **Round Setup:** Shuffle all 58 cards. Deal 0 cards to players. Flip 2 cards face-up to create **Discard Pile A** and **Discard Pile B**.
2. **Phase 1 — Draw (Mandatory):**
   * **Option A (Deck):** Draw 2 cards from the deck. Player sees both on their phone, keeps 1, and discards the other face-up onto either Discard Pile A or B. *(If a discard pile is empty, must discard onto the empty pile).*
   * **Option B (Discard):** Take the top card of Discard Pile A or Discard Pile B directly into hand.
3. **Phase 2 — Play Duo Cards (Optional, repeatable):**
   * Player may select any valid pair from their hand (Crab+Crab, Boat+Boat, Fish+Fish, or Shark+Swimmer) and place them face-up on the Host Board to trigger the pair's effect immediately.
   * **Interactive Sub-States:**
     * *Crab Pair:* Server sends the chosen discard pile's full card array to the active player's phone; player picks 1 card to take.
     * *Shark + Swimmer:* Active player picks a target opponent on their phone; server transfers 1 random card from target's hand to active player's hand.
     * *Boat Pair:* Sets `extraTurn = true` for the active player.
4. **Phase 3 — End Turn / End Round:**
   * If the active player's current score (hand + played duos) is **≥ 7 points**, they may choose:
     * **STOP:** Round ends immediately. Everyone scores their hand + played duos.
     * **LAST CHANCE:** Active player locks their hand. Every other player gets **1 final turn**. At the end of the round:
       * If the caller has the **highest (or tied highest)** score: Caller gets **Card Points + Color Bonus** (number of cards of their most frequent color). All other players get **only their Color Bonus**.
       * If the caller is **beaten**: Caller gets **only their Color Bonus**. All other players get **their Card Points**.
   * **Deck Empty:** If the draw deck runs out, the round ends immediately and **nobody scores any points**.

---

## 4. Socket.IO Event Contract (Security & Sync)

To prevent cheating, **never broadcast players' private hands to the Host or other players**.

### Server → Client Events

* `host:stateUpdate` → Sends full public board state: `{ roomCode, status, players (name, avatar, score, cardCount, playedDuos), deckCount, discardA, discardB, currentTurnPlayerId, lastChanceCallerId, roundSummary }`.
* `player:privateState` → Sent individually to each player's socket: `{ hand: Card[], pendingDrawChoices?: Card[], pendingDiscardPileChoices?: Card[], currentCalculatedScore: number, canEndRound: boolean }`.
* `game:notification` → Toast/banner events for the Host Board (e.g., *"Alice played Shark + Swimmer and stole a card from Bob!"*).

### Client → Server Events

* `host:createRoom` → Returns `{ roomCode, joinUrl }`.
* `player:joinRoom` → `{ roomCode, playerName }` (supports reconnection via `localStorage` `playerId` token if a phone screen locks/refreshes).
* `host:startGame` → Validates 2–4 players and initializes Round 1.
* `player:drawFromDeck` → Server draws 2 cards and sends them in `pendingDrawChoices`.
* `player:keepDrawnCard` → `{ keepCardId, discardPile: 'A' | 'B' }`.
* `player:drawFromDiscard` → `{ pile: 'A' | 'B' }`.
* `player:playDuo` → `{ cardIds: [string, string] }`.
* `player:resolveCrab` → `{ pile: 'A' | 'B', chosenCardId: string }`.
* `player:resolveSharkSwimmer` → `{ targetPlayerId: string }`.
* `player:endTurn` → `{ action: 'PASS' | 'STOP' | 'LAST_CHANCE' }`.
* `host:nextRound` → Starts the next round until a player hits the target score.

---

## 5. UI/UX & Colorful Card Design

### Card Visuals (`client/src/components/Card.tsx`)

* **Color Palette:** Map each card color to rich, distinct, high-contrast backgrounds with crisp white borders:
  * Dark Blue (`#1E3A8A`), Light Blue (`#38BDF8`), Yellow (`#FACC15`), Black (`#1F2937`), Light Grey (`#CBD5E1`), Light Green (`#4ADE80`), Purple (`#A855F7`), Light Orange (`#FB923C`), Pink (`#F472B6`), White (`#F8FAFC` with iridescent/gold border for Mermaids).
* **Origami Art:** Render clean, geometric, faceted SVG icons for each sea creature/object (Crab, Boat, Fish, Shark, Swimmer, Shell, Octopus, Penguin, Sailor, Lighthouse, Mermaid) so no external image assets are required and cards look sharp on all screens.
* **Card Layout:** Top-left icon + color badge, center large origami SVG illustration, bottom badge showing scoring rule (e.g., `1/3/5` for Penguin or `DUO: +1 TURN` for Boat).

### Host Board View (`/host`)

* **Lobby Screen:** Large room code, high-contrast QR code (`qrcode.react`), list of joined players with color-coded avatars, and a "Start Game" button (enabled when 2–4 players have joined).
* **Active Table:**
  * **Center:** Draw Deck (with remaining card count) flanked by **Discard Pile A** and **Discard Pile B** (showing top card).
  * **Perimeter:** Player zones around the table showing player name, total score / target score, card-back fan representing hand size, and face-up **Played Duo Pairs**.
  * **Turn Banner:** Clearly highlights whose turn it is and displays a pulsing alert when `LAST CHANCE` is active.

### Mobile Player View (`/play/:roomCode`)

* **Mobile-First Layout (Portrait):** Designed for one-handed play with zero horizontal page scroll.
* **Top Bar:** Player name, live hand score badge, and turn status banner ("YOUR TURN" in bright green / "Waiting for [Name]..." in muted slate).
* **Middle Area:** Contextual action prompts (e.g., "Tap Deck or Discard Pile to Draw", or modal overlay when choosing between 2 drawn cards / picking a Crab discard card / picking a Shark+Swimmer victim).
* **Bottom Area:** Scrollable/fanned colorful hand of cards. Tapping two valid duo cards highlights them and reveals a **"Play Duo Pair"** button.
* **End Turn Bar:** Fixed bottom buttons for **End Turn**, **STOP** (unlocked at ≥ 7 pts), and **LAST CHANCE** (unlocked at ≥ 7 pts).

---

## 6. Step-by-Step Build Plan for the Coding Agent

Execute these phases in order, verifying each phase compiles cleanly before moving to the next:

* **Phase 1: Project Scaffolding**
  * Initialize `/server` (Node + Express + Socket.IO + TypeScript) and `/client` (Vite + React + TypeScript + Tailwind CSS).
  * Configure Vite proxy or CORS so both localhost and LAN IP connections work seamlessly.
* **Phase 2: Core Game Engine & Scoring (`server/`)**
  * Implement `deck.ts` with all 58 cards and unit-test that the deck count equals 58.
  * Implement `scoring.ts` covering Duo pairs, Collectors, Multipliers, Mermaids (including 4-Mermaid instant win), and Color Bonus.
  * Implement `gameEngine.ts` with full turn validation, interactive duo sub-states, and `STOP` / `LAST_CHANCE` resolution.
* **Phase 3: Socket.IO Multiplayer & Reconnection (`server/src/index.ts`)**
  * Wire up all Socket.IO events, room management, LAN IP detection for the QR URL, and player reconnection via `playerId`.
* **Phase 4: Colorful Card Component & Host Board (`client/`)**
  * Build `Card.tsx` with distinct colors and geometric origami SVGs.
  * Build `Home.tsx` and `HostBoard.tsx` (Lobby with QR code + Active Table + `ScoreModal.tsx`).
* **Phase 5: Mobile Player Controller (`client/src/pages/PlayerHand.tsx`)**
  * Build the responsive mobile UI: join screen, fanned hand, draw modals, duo selection, Crab/Shark-Swimmer target pickers, and STOP/LAST CHANCE controls.
* **Phase 6: Polish & Verification**
  * Add `framer-motion` transitions for card draws/discards.
  * Add a single root `npm run dev` script (using `concurrently`) that launches both server and client and prints the Host URL in the terminal.
