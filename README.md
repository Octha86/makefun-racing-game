[![make.fun](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/Octha86/makefun-racing-game/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/Octha86/makefun-racing-game/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000)

# Turbo Coast GP

A top-down coastal grand prix built with an AI agent for the make.fun racing
game bounty. Three laps against five rival teams on a challenging circuit:
a sharp lighthouse hairpin, an S-chicane through the palms and a narrow
cliff section, with a paddock of six team garages, crowded grandstands and
a giant trackside monitor showing the live standings.

## Play

Run `node serve.ts` and open http://localhost:8080, or open
`game/index.html` in a desktop browser. Drive with the arrow keys or WASD;
hit the cyan boost pads for a burst of speed. Finish all 3 laps to reach
the podium.

## Layout

- `game/` - the static game (`index.html` plus `src/main.js`)
- `screenshots/` - renders of the game itself
- `main.ts` - hands the game in and writes the dossier
- `serve.ts` - local static server for play-testing
