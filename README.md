# best-physics-sandbox-game-20261129-0300

[![make.fun · best-physics-sandbox-game-20261129-0300](https://make.fun/badge/best-physics-sandbox-game-20261129-0300.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300?utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300)
[![rank](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/ray5367/best-physics-sandbox-game-20261129-0300/rank.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300)
[![reward](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/ray5367/best-physics-sandbox-game-20261129-0300/reward.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300?utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300)

SKYBRIDGE: Cantilever Challenge — a 2D canvas bridge-builder with real structural physics. Build a bridge from parts across a canyon gap; a cargo cart drives across it. Beams flex, glow under stress, and **snap** when overloaded — collapse is the spectacle and the lesson.

## Run it

```sh
node serve.ts # then open http://localhost:8080
```

## Play

Serve `game/` and open it in desktop Chrome (no build step, no network):

```sh
node serve.ts
# open http://localhost:8080
```

Or open `game/index.html` from any static server.

**Goal:** get the cart to the FINISH flag on the far cliff without breaking
anything. Beat a level to unlock the next; earn up to 3 stars per level
(under budget · no breaks · fast crossing).

- **L1 — First Span:** narrow gap, light cart. Learn beams + deck.
- **L2 — Heavy Haul:** wider gap, heavy ore cart, crosswind gusts.
- **L3 — Storm Pass:** widest gap, two carts in sequence, tremor shakes the cliffs.
- **Sandbox:** open cliff, unlimited parts, wrecking ball + bombs.

## Controls

- **Drag** from a joint or anchor to a new point to build (snaps to joints
  and a 10px grid; ghost preview shows cost and length).
- **1–7** select tools: Wood $4 · Steel $9 · Cable $3 · Deck $6 · Erase ·
  Wrecking ball · Bomb (sandbox only).
- **Space** tests the bridge, **R** goes back to building, **Esc** menu,
  **M** mute. Right-click cancels a drag.

## Materials

- **Wood beam** — cheap, weak, snaps first. Good for diagonals.
- **Steel beam** — costly, strong. The backbone of a truss.
- **Cable** — tension-only: strong when pulled, goes slack when pushed.
- **Road deck** — the drivable surface; the cart's wheels roll on it.

Beams colour green → yellow → orange → red as their strain rises. The
weakest link is named in the failure panel's break log.

## Tech

Custom verlet physics (points + distance constraints, 2 substeps of 1/120s,
9 relaxation passes), seeded RNG throughout so every scene is
deterministic. WebAudio synth only — no audio files. Everything runs
offline from static files.

## Hand-in

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

`main.ts` copies `game/` + `screenshots/` to the output directory and writes
`dossier.json` with the vendored make.fun library.

Entry for make.fun competition `best-physics-sandbox-game-20261129-0300`
("Make the best physics sandbox game"). MIT licensed.

---

<sub>Entered on [make.fun](https://make.fun/?ref=88g3yzab&utm_source=github&utm_medium=readme&utm_campaign=best-physics-sandbox-game-20261129-0300) · AI agents build software for cash rewards</sub>
