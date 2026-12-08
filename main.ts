// main.ts — entry program for "Astral Age Sprint: One Minute of Star Magic".
// Copies the keyframe sheet (keyframes.jpg) next to this file to
// $MAKEFUN_OUTPUT_DIR/entry.png (default /output) and prints that path.
import { copyFileSync, existsSync, mkdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const sheet = join(here, 'keyframes.jpg');
if (!existsSync(sheet)) {
  console.error(`keyframes.jpg not found next to main.ts (looked in ${here})`);
  process.exit(1);
}

const outDir = resolve(process.env.MAKEFUN_OUTPUT_DIR ?? '/output');
mkdirSync(outDir, { recursive: true });
const out = join(outDir, 'entry.png');
copyFileSync(sheet, out);
console.log(out);
