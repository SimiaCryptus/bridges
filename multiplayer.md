# Bridges — Multiplayer Design

> **Pattern:** 3. Turn-Based Shared Board  
> **Players:** 2 (Rhombus / Square) or 3 (Hexagon) — determined by `OUTLINES[outline].sides / 2`  
> **Server Primitives Used:** `turnMode: true`, monotonic `seq`, `?since=seq` ring-buffer replay, atomic `claimKey` (for rematch/timeout/forfeit resolution)  
> **Hosting / Origin:** `games.cognotik.com/games/bridges/` (same-origin `/api/mp/*` and `/ws/mp/*`, no CSP changes required)

---

## 1. Concept & Player Experience

Bridges is a deterministic, turn-based 3D strategy board game on 11 Euclidean and semi-regular tilings (`triangle`, `hex`, `square`, `truncSquare`, `triHex`, `rhombiTriHex`, `snubSquare`, `truncHex`, `truncTriHex`, `cairo`, `brick`). Online multiplayer turns the existing local pass-and-play match into a zero-friction friend invite:

1. **Host & Share:** The host picks a tiling, outline (2P or 3P), size, crossing rule (`strict` / `bridge` / `open`), goal (`opposite`, `fork`, or `go`), optional pie rule, and optional Fischer clock, then clicks **Host Room** in `<cognotik-game-bar>` and sends the `?room=<serverTag>-<roomCode>` link.
2. **Seated Play:** Each friend joins into an open seat (Seat 0, 1, or 2) with their assigned border-arc colour and pattern. On their turn, clicking a tile broadcasts one tiny `turn:move` event; every client animates the tile rise, neighbor ripple, chord links, and 3D overpass bridges locally via `renderer.applyMove(game, res)`.
3. **Explicitly NOT Synced:** Camera orbit/pan/zoom (`CameraRig`), hover/preview highlights, WebGL animations, ThemeCAD theme selection (`display.theme`), display toggles (`borders`, `links`, `animations`), and local pause dialog state stay 100% client-local.

---

## 2. Codebase Readiness Audit

| Area                       | Current State in `games/bridges/`                                                                                                                                                                                                                                                                            | Multiplayer Readiness                                                                                                                                      |
| :------------------------- | :----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | :--------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Core Engine**            | [`src/engine/Game.js`](src/engine/Game.js) is a pure event-sourced state machine (`state = board + config + moves[]`). Every action is an integer cell ID (`0..4093`), `SWAP = -1`, or `PASS = -2`, with `game.replay(moves)` rebuilding full `Connectivity`, `ChordState`, and `GoState` deterministically. | **Ready** — ideal fit for event-log replay.                                                                                                                |
| **Board Generation & RNG** | [`src/tilings/Tiling.js`](src/tilings/Tiling.js) (`generateBoard`) and all 11 tilings in [`src/tilings/registry.js`](src/tilings/registry.js) are 100% deterministic with zero `Math.random()` calls. `config.seed` already exists in [`src/config.js`](src/config.js) (`DEFAULTS.seed = 1`).                | **Ready** — only `src/ai/Bot.js:44` and `src/ai/go.js:83` use `Math.random()` (for local AI bots, not board generation).                                   |
| **Modes & Rules**          | [`src/config.js`](src/config.js) supports Classic 2D Hex (`classic: true`), Signature 3D (11 tilings), 2P (`rhombus`/`square`) & 3P (`hexagon`), goals (`opposite`, `fork`, `go`), crossing modes (`strict`, `bridge`, `open`), `variants: ['pie']`, and Fischer clocks (`CLOCKS`).                          | **Ready** — note that `OUTLINES` caps players at **2 or 3** (not 4).                                                                                       |
| **URL Settings**           | `src/config.js` encodes settings + moves in `location.hash` (`toHash`/`fromHash`), while `src/main.js` reads `?classic=`, `?size=`, `?autostart=`, and **already checks `searchParams.has('room')`** (line 514) to skip `WelcomeOverlay`. `syncUrl()` preserves `url.search`.                                | **Minor gap** — suppress local `m=` hash mutation & local Undo/New-Game buttons during online matches.                                                     |
| **Local 2P / AI Hooks**    | `src/main.js` already models seats via `config.bots[seat]`, `game.seatOf(colour)`, `game.colourOf(seat)`, and gates clicks with `!isBotTurn()`.                                                                                                                                                              | **Minor gap** — add an `isLocalTurn()` guard checking `mySeat === game.seatOf(game.turn)` and disable local `Undo` / `Pause` clock-freeze in online rooms. |
| **Clocks**                 | [`src/engine/Clock.js`](src/engine/Clock.js) tracks Fischer time per seat using injectable `now()`, ticking every 100 ms in `src/main.js`.                                                                                                                                                                   | **Gap** — in online mode, derive elapsed turn time from server event `ts` deltas so clocks cannot drift across clients.                                    |
| **CSP & Origin**           | [`index.html`](index.html) has no restrictive `<meta Content-Security-Policy>` (loads Three.js from `cdn.jsdelivr.net` importmap) and loads `/js/game-bar.js`. Same-origin `/api/mp/*` & `/ws/mp/*` work out of the box.                                                                                     | **Ready**.                                                                                                                                                 |

---

## 3. Multiplayer Modes & Rules

Bridges registers two online modes (both using `turnMode: true`, `minPlayers: 2`, `maxPlayers: 3`):

1. **Connection Match (`connect`, default)** — Supports `goal: 'opposite'` (connect your opposite border arcs) and `goal: 'fork'` (3-player Hexagon), across both **Classic 2D Hex** and **Signature 3D** tilings, with any crossing rule (`strict`, `bridge`, `open`).
   - **Start:** Match begins once all `config.players` seats are filled (or host clicks **Start with Bot** in a 3P room to fill the 3rd seat with a host-run bot).
   - **Pie Rule (`variants: ['pie']`, 2P only):** After Seat 0's opening placement (`plies === 1`), Seat 1 may emit `SWAP (-1)` instead of placing a tile. In `Game.js`, `_swap()` flips `swapped = true` without incrementing `plies`, which transfers control of colour 1 from Seat 1 to Seat 0. Therefore, the `SWAP` event **must** set `endTurn: true` so the server's `active_seat` advances from Seat 1 back to Seat 0, staying in lockstep with `game.seatOf(game.turn)`.
   - **Win / Draw:** First player whose `checkGoal()` returns true wins; full board is a draw.

2. **Go on Any Tiling (`go`)** — Territory-capture mode (`goal: 'go'`) on 2P or 3P boards.
   - **Rules:** Standard `GoState` liberties, captures, no suicide, simple ko, and `PASS (-2)` turns.
   - **Win / Draw:** Ends when `players` consecutive passes occur; `game.go.score().area` decides the winner (or tie).

**Rematch & Forfeit:** Undo is disabled in online matches (no take-backs). After `game.phase !== 'playing'`, any seated player may click **Rematch** (rotates starting seat by `(matchIndex) % players` and resets the board). Leaving/resigning emits `match:forfeit` awarding victory to the remaining player (or highest `connectionDistance` / `go.score().area` standing in 3P, matching `Game._applyTimeout()`).

---

## 4. Room Settings, Determinism & URL Format

`getSettings()` returns the normalized `config` fields that define the board and rules (explicitly excluding per-device `display` settings):

```json
{
  "classic": false,
  "tiling": "triangle",
  "outline": "rhombus",
  "size": 11,
  "players": 2,
  "edgeMode": "centroid",
  "crossingMode": "bridge",
  "goal": "opposite",
  "variants": ["pie"],
  "time": 300,
  "increment": 3
}
```

- **Determinism & `seed`:** `generateBoard(tilings[cfg.tiling], cfg)` is strictly deterministic across browsers for a given `config`. The room's server-generated `seed` (`u64`) is stored in `config.seed` (ready for any future stochastic/Voronoi tilings) and used via a tiny deterministic hash (`seed % players`) to randomize who takes Seat 0 on Match 1 so hosting gives no first-move advantage.
- **Example Share URL:**
  `https://games.cognotik.com/games/bridges/?room=k4x9m2-7p2q8r#t=triangle&o=rhombus&s=11&p=2&e=centroid&c=bridge&v=pie&k=300&ki=3`
  - Joiners opening this link skip `WelcomeOverlay` automatically (`searchParams.has('room')` in `src/main.js:514`), connect to `/ws/mp/rooms/k4x9m2-7p2q8r`, and receive the authoritative `{ settings, seed, mode }` in `applyRoomConfig(...)`.

---

## 5. Event Bus Protocol

All events flow through `/ws/mp/rooms/:roomId` with `turnMode: true` and `maxPlayers: config.players` (2 or 3).

| Event `type`    | Direction           | Server Enforcement                                   | Payload JSON                                                                               | Rate / Frequency             |
| :-------------- | :------------------ | :--------------------------------------------------- | :----------------------------------------------------------------------------------------- | :--------------------------- |
| `match:start`   | Host → Room         | `claimKey: "start:<matchNo>"`                        | `{ "matchNo": 1, "seats": ["u_a1", "u_b2"], "bots": ["human", "human"] }`                  | 1 per match                  |
| `turn:move`     | Active Seat → Room  | `turnMode` (`players[active_seat]`), `endTurn: true` | `{ "matchNo": 1, "ply": 0, "move": 42 }` (`move`: cell ID `0..4093`, `-1` swap, `-2` pass) | ~0.05–1 Hz (well under 10/s) |
| `match:timeout` | Any Seated → Room   | `claimKey: "end:<matchNo>"`                          | `{ "matchNo": 1, "flaggedSeat": 1, "remaining": [214.2, 0] }`                              | ≤1 per match                 |
| `match:forfeit` | Leaving Seat → Room | `claimKey: "end:<matchNo>"`                          | `{ "matchNo": 1, "seat": 0 }`                                                              | ≤1 per match                 |
| `match:rematch` | Any Seated → Room   | `claimKey: "rematch:<matchNo>:<uid>"`                | `{ "matchNo": 1, "ready": true }`                                                          | ≤1 per player per match      |

**Clock Synchronization:** When `config.time > 0`, the clock starts after ply 0 (`move 1`). On each subsequent `turn:move` with server timestamp `ev.ts`, every client deducts `(ev.ts - prevMoveTs) / 1000` from the moving seat's `clock.remaining[movedSeat]`, adds `config.increment`, and sets `clock.last = ev.ts / 1000`. If the active seat's local countdown reaches `0` (plus a 1.5 s network grace window for observers), `match:timeout` is emitted with `claimKey: "end:<matchNo>"` so only the first claim commits.

**Reconnect & Replay (`?since=seq`):** Because `Game` is fully event-sourced and a typical 11×11 Bridges match takes 25–90 moves (well within the server's 500-event ring buffer), a reconnecting tab simply fetches missed events via `?since=<lastSeq>` and feeds each `turn:move` into `game.play(m)` / `game.swap()` / `game.pass()` (or batches them into `game.replay(moves)` on cold join). If a 31×31 Go game ever exceeds 500 events, the host emits a single `state:snapshot` (`{ matchNo, movesB64: encodeMoves(game.moves), remaining }`, well under the 16 KB cap) when a new socket joins with a gap.

---

## 6. Client Integration Plan

### Files to Add / Modify

- **Add `games/bridges/src/net/multiplayer.js`:** Thin adapter (~120 lines) wrapping `window.CognotikMultiplayer`, tracking `roomState` (`idle | lobby | playing`), `mySeat`, `seatUsers`, `matchNo`, and `lastMoveTs`.
- **Modify `games/bridges/src/main.js`:**
  - Export or pass callbacks (`start`, `game`, `config`, `hud`, `renderer`) into `initMultiplayer(...)`.
  - Gate `renderer.onPick`, `hud.onSwap`, `hud.onPass`, and keyboard `P` on `mp.canActLocal()` (always `true` offline; in online rooms, requires `mp.mySeat === game.seatOf(game.turn)` and `mp.phase === 'playing'`).
  - Route local move actions through `mp.submitMove(move)` when connected instead of mutating `game` directly (optimistic lock until server echoes `turn:move`).
  - Disable `undoMove()`, `N` (new game), and `visibilitychange` auto-pause while in an online room; keep `syncUrl()` from stripping `?room=` or writing `m=` during live matches.
- **Modify `games/bridges/src/ui/HUD.js` & `games/bridges/styles/main.css`:**
  - Display signed-in player names (`seatUsers[seat].name`) and an online/offline dot next to each `.seat` row, plus a `(You)` tag on `mySeat`.
  - Hide `Undo` and `Pause` buttons during online matches; replace `New game` with **Forfeit** (in-game) or **Rematch** (post-game).
  - All UI lives inside the existing `#hud` panel, which already clears `<cognotik-game-bar>` via `--hud-top: max(calc(var(--cognotik-bar-height, 0px) + 12px + env(safe-area-inset-top, 0px)), var(--cognotik-safe-top, 0px))` and uses ThemeCAD tokens (`--panel`, `--fg`, `--muted`, `--color-player-0..2`, `--color-danger`).

### Registration Sketch (`src/net/multiplayer.js`)

```js
export function initMultiplayer(app) {
  if (!window.CognotikMultiplayer) return createOfflineStub();

  const mp = { active: false, mySeat: -1, seats: [], matchNo: 0, lastMoveTs: 0, pending: false };

  window.CognotikMultiplayer.registerGame({
    gameId: 'bridges',
    modes: [
      { id: 'connect', label: 'Connection (2–3P)', minPlayers: 2, maxPlayers: 3, turnMode: true },
      { id: 'go', label: 'Go on Any Tiling (2–3P)', minPlayers: 2, maxPlayers: 3, turnMode: true },
    ],
    getSettings: () => {
      const { bots, seed, version, ...settings } = app.getConfig();
      return settings;
    },
    applyRoomConfig: ({ settings, seed, mode }) => {
      mp.active = true;
      const cfg = app.normalizeConfig({
        ...settings,
        goal: mode === 'go' ? 'go' : settings.goal,
        seed,
        bots: [],
      });
      app.startOnlineBoard(cfg); // hides welcome overlay, builds board, waits for match:start
    },
    onPresence: ({ selfId, players, hostId }) => {
      mp.seats = players.map((p) => p.uid);
      mp.mySeat = mp.seats.indexOf(selfId);
      app.hud.setOnlineSeats(players, mp.mySeat);
      if (selfId === hostId && players.length === app.getConfig().players && mp.matchNo === 0) {
        window.CognotikMultiplayer.send(
          'match:start',
          { matchNo: 1, seats: mp.seats },
          { claimKey: 'start:1' }
        );
      }
    },
    onEvent: (ev) => {
      if (ev.type === 'match:start') {
        mp.matchNo = ev.payload.matchNo;
        mp.seats = ev.payload.seats;
        mp.mySeat = mp.seats.indexOf(window.CognotikMultiplayer.selfId);
        mp.lastMoveTs = ev.ts;
        app.resetForMatch(mp.matchNo);
      } else if (ev.type === 'turn:move' && ev.payload.matchNo === mp.matchNo) {
        mp.pending = false;
        app.applyRemoteMove(ev.payload.move, ev.ts, mp.lastMoveTs);
        mp.lastMoveTs = ev.ts;
      } else if (ev.type === 'match:timeout' || ev.type === 'match:forfeit') {
        app.applyRemoteEnd(ev);
      }
    },
  });

  return {
    isActive: () => mp.active,
    canActLocal: () =>
      !mp.active || (!mp.pending && mp.mySeat === app.getGame().seatOf(app.getGame().turn)),
    submitMove: (move) => {
      mp.pending = true;
      window.CognotikMultiplayer.send(
        'turn:move',
        { matchNo: mp.matchNo, ply: app.getGame().plies, move },
        { endTurn: true }
      );
    },
  };
}
```

---

## 7. Edge Cases & Verification

### Edge Cases

- **Out-of-turn / Double-Click Races:** `mp.pending` blocks duplicate local clicks until the server broadcasts `turn:move`; the Rust server's `turnMode: true` independently rejects any non-`active_seat` event.
- **Disconnects & Page Reload:** Socket reconnects with `?since=<lastSeq>` and replays missed `turn:move` events through `Game`. If the tab closed completely, reopening the same `?room=` URL replays from `since=0` and restores the exact board + clock state.
- **Host Leaving Mid-Match:** Because rooms live on the server and all move validation is deterministic on every client, the match continues uninterrupted when the host disconnects (only host-driven 3P bot fill pauses unless another client promotes via presence order).
- **Single-Player Offline Isolation:** If `window.CognotikMultiplayer` is absent or no `?room=` is active, `mp.isActive()` is `false`, `mp.canActLocal()` is always `true`, and `index.html` runs 100% offline with zero network calls to `/api/mp/*` or `/ws/mp/*`.

### 2-Player Playwright E2E Test Plan

Add `games/bridges/e2e/multiplayer.spec.ts` (using two isolated Playwright `BrowserContext`s against local `cargo run` + static server, reusing `webgl: true` from `e2e/playwright.config.ts`):

1. **Room Creation & Join:** Context A (Host) opens `/games/bridges/?autostart=1#t=hex&o=rhombus&s=5&v=pie`, signs in with test cookie, clicks **Host Room**, and copies the `?room=` URL. Context B opens the invite URL and verifies `WelcomeOverlay` stays hidden and both HUDs show Seat 0 & Seat 1 connected.
2. **Turn Lock Enforcement:** Context B clicks a tile on ply 0 → verify `window.__bridges.game.moves.length === 0` on both clients.
3. **Move Sync & Pie Swap:** Context A claims cell `12` → verify both clients show `owner[12] === 0` and `plies === 1`. Context B clicks **Swap sides (pie rule)** → verify `game.swapped === true`, `game.seatOf(game.turn) === 0`, and Context A can now place cell `13`.
4. **Reconnect Replay:** Close Context B's page, have Context A play one move (or reload Context B on the same `?room=` URL), and verify `?since=` replay restores identical `window.__bridges.game.moves` arrays on both clients.
5. **Win Convergence:** Play a short 5×5 winning path to completion and assert both clients emit `phase === 'won'` with identical `winner` and `winningCells`.
