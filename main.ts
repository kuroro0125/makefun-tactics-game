// CINDERBANNER hand-in program: copies game/ and screenshots/ to the output
// directory and writes dossier.json with the kit's buildDossier, byte for
// byte the way the grader rebuilds it. Deterministic: sorted traversal,
// fixed caps, no timestamps.
import { buildDossier } from './vendor/makefun-game.ts';
import {
  copyFileSync, existsSync, mkdirSync, readdirSync, rmSync, statSync,
  writeFileSync,
} from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = dirname(fileURLToPath(import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR || '/output';

// Clear the entries inside the output directory (never the directory itself:
// the grader mounts it and removing it is not ours to do).
mkdirSync(out, { recursive: true });
for (const name of readdirSync(out)) {
  rmSync(join(out, name), { recursive: true, force: true });
}

// Copy one tree, depth-first in sorted order so both runs agree.
function copyTree(from: string, to: string): number {
  mkdirSync(to, { recursive: true });
  let files = 0;
  for (const name of readdirSync(from).sort()) {
    const src = join(from, name);
    const dst = join(to, name);
    if (statSync(src).isDirectory()) {
      files += copyTree(src, dst);
    } else {
      copyFileSync(src, dst);
      files += 1;
    }
  }
  return files;
}

const gameFiles = copyTree(join(root, 'game'), join(out, 'game'));
const shotFiles = existsSync(join(root, 'screenshots'))
  ? copyTree(join(root, 'screenshots'), join(out, 'screenshots'))
  : 0;

// Caps match this bounty's kit: 160 KiB dossier text, 4 screenshots of
// at most 256 KiB each. The grader rebuilds with the same caps and
// compares byte for byte, so these numbers are part of the entry.
const dossier = buildDossier(out, {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
});
writeFileSync(join(out, 'dossier.json'), dossier);
console.log(`CINDERBANNER: ${gameFiles} game files, ${shotFiles} screenshots, dossier ${dossier.length} bytes`);
