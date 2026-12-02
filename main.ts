// Turbo Coast GP — entry for make.fun's "Make the best racing game" bounty.
// A three-lap seaside grand prix against five rival cars, drawn on canvas.
//
// The game is static files only: game/index.html opens a self-contained
// canvas racer (no libraries, no network) and screenshots/ holds four real
// JPEG renders of it, the first by name the cover.
//
// This program is what the grader runs. It stages game/ and screenshots/
// into the output directory and writes dossier.json there using the vendored
// make.fun library (vendor/makefun-game.ts is the kit's copy, unchanged).
//
//   MAKEFUN_OUTPUT_DIR=out node main.ts     # stage the entry like the grader
//   node serve.ts                           # play it at http://localhost:8080

import { cpSync, existsSync, mkdirSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, type DossierCaps } from './vendor/makefun-game.ts';

const HERE = fileURLToPath(new URL('.', import.meta.url));
const OUT = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// Caps for this bounty, from the kit's RULES.txt.
const CAPS: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function stage(): void {
  mkdirSync(OUT, { recursive: true });
  cpSync(join(HERE, 'game'), join(OUT, 'game'), { recursive: true });
  mkdirSync(join(OUT, 'screenshots'), { recursive: true });
  if (existsSync(join(HERE, 'screenshots'))) {
    cpSync(join(HERE, 'screenshots'), join(OUT, 'screenshots'), { recursive: true });
  }
}

// A quick self-audit so a broken entry fails loudly here, not at the gate.
function audit(): string[] {
  const problems: string[] = [];
  const index = join(OUT, 'game', 'index.html');
  if (!existsSync(index)) problems.push('game/index.html is missing');
  else if (statSync(index).size > 1048576) problems.push('game/index.html is over 1 MiB');

  const shotDir = join(OUT, 'screenshots');
  const names = existsSync(shotDir)
    ? readdirSync(shotDir).filter((n) => !n.startsWith('.')).sort()
    : [];
  if (names.length < 3 || names.length > 4) {
    problems.push(`screenshots/ holds ${names.length} images (want 3 or 4)`);
  }
  for (const name of names) {
    if (statSync(join(shotDir, name)).size > 262144) {
      problems.push(`screenshots/${name} is over 256 KiB`);
    }
  }
  return problems;
}

stage();
const problems = audit();
if (problems.length > 0) {
  console.error('dossier.json not written:');
  for (const p of problems) console.error('  ' + p);
  process.exitCode = 1;
} else {
  writeFileSync(join(OUT, 'dossier.json'), buildDossier(OUT, CAPS));
  console.log('dossier.json written to ' + OUT);
}
