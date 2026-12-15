// Twin Lanterns — Spot the Difference: entry point for the make.fun grader.
//
// The game itself is the plain static site in game/ (open game/index.html in
// any browser; no build step, no libraries, no network requests, every
// scene drawn procedurally on canvas and every sound synthesised). This
// program simply hands the entry in: it copies game/ and screenshots/ from
// beside this file into the output directory (/output in the grader's
// container, or $MAKEFUN_OUTPUT_DIR locally) and writes dossier.json there
// with the vendored make.fun library, so the judge can read the source
// outline and screenshots without running anything.
//
// Local check:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
// The copy is byte-for-byte deterministic: two runs produce identical trees.

import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// Hand over the playable game exactly as authored.
mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });

// Screenshots: four 1280x480 JPEGs, the first by name is the cover
// (1-harbor, 2-cabin, 3-garden with the magnifier up, 4-complete).
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  // The repository carries each JPEG as a base64 text file in shots-data/
  // (the push channel used is text-only); decode those back to the exact
  // screenshot bytes. A plain .jpg in screenshots/, when present, wins.
  for (const name of readdirSync(join(here, 'screenshots')).sort()) {
    if (name.endsWith('.jpg')) {
      cpSync(join(here, 'screenshots', name), join(out, 'screenshots', name));
    }
  }
}
if (existsSync(join(here, 'shots-data'))) {
  for (const name of readdirSync(join(here, 'shots-data')).sort()) {
    if (name.endsWith('.jpg.b64') && !existsSync(join(out, 'screenshots', name.slice(0, -4)))) {
      const b64 = readFileSync(join(here, 'shots-data', name), 'utf8').trim();
      writeFileSync(join(out, 'screenshots', name.slice(0, -4)), Buffer.from(b64, 'base64'));
    }
  }
}

// The scorer's caps, mirrored from the kit so a local run refuses exactly
// what the grader would refuse: at most 4 screenshots of 256 KiB each, a
// bounded game/ tree, and a capped dossier text payload.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

try {
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
  console.log(`Twin Lanterns: game, screenshots and dossier.json written to ${out}`);
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  // Name the refusal plainly and fail, rather than handing in a broken entry.
  console.error(`main.ts: no dossier.json written: ${err.message}`);
  process.exitCode = 1;
}
