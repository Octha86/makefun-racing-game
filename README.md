# Turbo Coast GP

[![make.fun](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/Octha86/makefun-racing-game/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/Octha86/makefun-racing-game/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)

Entry for make.fun's **"Make the best racing game"** bounty.

## The game

Turbo Coast GP is a top-down seaside grand prix. You start sixth on the
grid and race three laps of a demanding coastal circuit — a tight
hairpin, a flick-flack chicane and narrow sections where the road pinches
in — past a paddock with team garages and pit lane, packed grandstands
with flags, and giant trackside monitors showing the live standings.
Palm trees, beach umbrellas and the sea are never far away. Five rival
cars race with their own pace and racing lines. Blue boost pads give a
burst of speed, the grass and sand steal your grip, and the handbrake lets
you drift the hairpins. You start sixth; the rivals are beatable but they
will not wait for you. The HUD shows your lap, position, speedometer,
lap times and a live minimap; cross the chequered line after lap three for
the podium screen.

## How to play

- **↑ / W** — accelerate, **↓ / S** — brake and reverse
- **← → / A D** — steer
- **Space** — handbrake (drift)
- **Mouse** — hold to drive, move to steer
- **P** — pause, **R** — restart, **Enter** — start / race again

## Run it

```sh
node serve.ts
```

Then open http://localhost:8080. The game is one self-contained page:
`game/index.html` plus `game/src/main.js`, no libraries, no network
requests.

## Hand it in

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

`main.ts` stages `game/` and `screenshots/` into the output directory and
writes `dossier.json` there with the vendored make.fun library.

## Layout

- `game/index.html` — the page shell and canvas
- `game/src/main.js` — track, physics, rival AI, rendering, HUD, and the
  staged screenshot scenes (`?shot=start|play|boost|finish`)
- `screenshots/` — four real renders of the game
- `vendor/makefun-game.ts` — the kit's library, unchanged
- `main.ts` — the entry point the grader runs
