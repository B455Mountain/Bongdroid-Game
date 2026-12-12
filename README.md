# 🤖 Bongdroid

A 2D neon-noir platformer. You are **Bongdroid** — a beloved factory robot who is,
let's say, *maximally relaxed*. Giggling your way through **3 stages** of neon city,
stomping shop-bots, blasting the ones that are too far away, dodging lasers,
riding the lifts, and taking down the giant scary boss robot **CORE-9000** —
then reaching your partner **Bluntborg** for the party of the century, where a
crowd of curvy party-bots are waiting with chili dogs. 💚

No build step. No dependencies. No assets — everything is drawn and synthesized
in code.

## ▶️ Run it

### Option A — just open it
Double-click **`index.html`**. That's it. The game works fully offline;
scores are saved in your browser (local leaderboard).

### Option B — shared leaderboard with friends
If you have Node.js (16+), run:

```powershell
node leaderboard/server.js
```

Then open **http://localhost:8080**. You get:
- the game, plus
- a **global top-10 leaderboard** shared by everyone who plays on that machine/network
  (persisted in `leaderboard/scores.json`).

Set a different port with `PORT=3000 node leaderboard/server.js`.
To put it on the internet, drop the folder on any Node host (Render, Railway,
a VPS…) — it's a single dependency-free file.

## 🎮 Controls

| Action | Keyboard | Mouse | Gamepad |
|---|---|---|---|
| Move | `A` / `D` or `←` / `→` | — | Left stick / D-pad |
| Jump | `W`, `↑`, or `Space` (hold = float higher) | Click / Left button | `A` |
| **Energy blaster** | `F` or `J` | Right click | `X` |
| Fast fall | `S` / `↓` | — | D-pad down |
| Pause | `P` or `Esc` | — | `Start` |
| Restart run | `R` | — | `B` |
| Mute | `M` | — | — |

Gamepads are detected automatically (standard mapping) — a controller icon
appears on the title screen when one is connected.

> ⚠️ Bongdroid giggles. Every few seconds he lets out an involuntary little
> hop-and-hee-hee all by himself. It's not a bug. It's a feature. It's the *life*.

The forearm blaster costs energy (15 per shot, recharges on its own — watch the
green bar under your hearts). Bots that are too far to stomp are for blastering.

## 🗺️ The stages

1. **CHILL FACTORY** — the classic wobble. Walkers, drones, a taste of everything.
2. **TOXIC PIPEWORKS** — hoppers that ambush you, turrets that shoot back,
   vertical lifts, and a gauntlet of lasers.
3. **CRIMSON CORE** — the gauntlet ends at **CORE-9000**, a 16-HP murder bot.
   Blaster it, or stomp its head for double damage. The exit wall stays powered
   until it's scrap. Defeat it to unlock the finale.

## 🧮 Scoring

| Event | Points |
|---|---|
| Chill cell collected | +10 |
| Shop-bot stomped | +100 |
| Bot blasted | +75 |
| Checkpoint reached | +250 |
| Stage cleared | +500 |
| Boss hit (stomp ×2 dmg / blast ×1) | +50 |
| **CORE-9000 defeated** | +5000 |
| Reaching Bluntborg | +2500 |
| Time bonus (finish under 6:00) | +10 / sec remaining |

3 hearts (they carry across all 3 stages). Lasers, saws, drones, turrets,
hoppers, spikes and bottomless pits all hurt.

## 🗂️ Project layout

```
index.html            the game shell
css/style.css         neon-red & matte-silver UI theme
js/engine.js          input (KB/mouse/gamepad), synth SFX + music, math helpers
js/level.js           3 stages of level data: platforms, lifts, hazards, parallax city
js/entities.js        Bongdroid, Bluntborg, bots, boss, party-bots, saws, lasers...
js/game.js            state machine, stages, physics, boss fight, cutscene, HUD, scores
leaderboard/server.js dependency-free Node server (game + shared top-10 API)
```

## 🔌 Leaderboard API (when server.js is running)

- `GET /api/scores` → top-10 JSON array `[{name, score, ts}]`
- `POST /api/scores` with `{"name":"MAX 14 CHARS","score":1234}` → `{ok:true, ...}`

The game tries the API first and falls back to `localStorage` automatically,
so everything works whether or not the server is up.