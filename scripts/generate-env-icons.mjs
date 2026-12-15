// Draws the 16×16 pixel-art icons of the env-control HUD, one character per pixel.
// Run: node scripts/generate-env-icons.mjs → src/assets/icons/env/<name>.png
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { encodePng } from './lib/png.mjs';

const SIZE = 16;
const OUT = join(dirname(fileURLToPath(import.meta.url)), '../src/assets/icons/env');

const PALETTE = {
  k: '#2a0f24', // outline
  y: '#ffd83d', Y: '#fff3a0', o: '#f58414', // sun
  w: '#ffffff', c: '#dfe9f2', C: '#b4c6d8', // light cloud
  g: '#93a3b8', G: '#6c7b93', h: '#c3cfdd', // dark cloud
  b: '#4da6ff', B: '#2f74c9', l: '#e8f6ff', // water
  m: '#f4ecc4', M: '#d3c48c', // moon
  e: '#68bb48', E: '#2c7436', // grass
};

/** The cloud body shared by the cloudy, rainy, stormy and snowy icons. */
const cloud = (hi, mid, low) =>
  ['......kkkk......', '.....kHHHHk.....', '..kkkHHHHHHk....', '.kHHHHMMMMMHkk..', 'kHHMMMMMMMMMMHk.', 'kHMMMMMMMMMMMMMk', 'kMMLLLLMMLLLLLMk', '.kkkkkkkkkkkkkk.'].map((row) =>
    row.replace(/[HML]/g, (c) => ({ H: hi, M: mid, L: low })[c]),
  );
const BLANK = '.'.repeat(SIZE);

const ICONS = {
  sunny: [
    '.......kk.......', '..k....oo....k..', '.kok...kk...kok.', '..k..kkkkkk..k..', '....kyyyyyyk....', '...kyYYyyyyok...', '...kyYyyyyyok...', 'kokkyyyyyyyokkok',
    'kokkyyyyyyyokkok', '...kyyyyyyyok...', '...kyyyyyyook...', '....kooooook....', '..k..kkkkkk..k..', '.kok...kk...kok.', '..k....oo....k..', '.......kk.......',
  ],
  clear: [
    BLANK, '....k...........', '...kyk......k...', '..kyYyk....kyk..', '.kyYwYyk..kyYyk.', '..kyYyk....kyk..', '...kyk......k...', '....k...........',
    '.........k......', '........kyk.....', '.......kyYyk....', '......kyYwYyk...', '.......kyYyk....', '........kyk.....', '.........k......', BLANK,
  ],
  cloudy: [BLANK, BLANK, BLANK, ...cloud('w', 'c', 'C'), BLANK, BLANK, BLANK, BLANK, BLANK],
  rainy: [BLANK, ...cloud('h', 'g', 'G'), '..kk...kk...kk..', '.kbbk.kbbk.kbbk.', '.kbBk.kbBk.kbBk.', '..kk...kk...kk..', '....kk...kk.....', '...kbbk.kbbk....', '....kk...kk.....'],
  stormy: [BLANK, ...cloud('g', 'G', 'G'), '.......kyyk.....', '..kk..kyyk..kk..', '.kbBkkyyykkkbBk.', '..kkkyyyyykkkk..', '....kkkyyk......', '......kyk.......', '......kk........'],
  snowy: [BLANK, ...cloud('w', 'c', 'C'), '..k....k....k...', '.kwk..kwk..kwk..', '..k....k....k...', '....k....k......', '...kwk..kwk.....', '....k....k......', BLANK],
  day: [
    BLANK, '.......kk.......', '.......oo.......', '..kk...kk...kk..', '..kok.kkkk.kok..', '...kkkyyyykkk...', '....kyYYyyyk....', '...kyYYyyyyok...',
    '.kkkyYyyyyyokkk.', 'kookyyyyyyyokook', '.kkkyyyyyyyokkk.', 'kkkkkkkkkkkkkkkk', 'keeeeeeeeeeeeeek', 'kEeeEEeeeEEeeEEk', 'kEEEEEEEEEEEEEEk', 'kkkkkkkkkkkkkkkk',
  ],
  night: [
    BLANK, '.....kkkk.......', '...kkmmk.....k..', '..kmmmk.....kYk.', '..kmmk.......k..', '.kmmmk..........', '.kmmMk....k.....', '.kmmmk...kYk....',
    '.kmmmmk...k.....', '.kmMmmmk.....kk.', '..kmmmmmkkkkkmk.', '..kmmmMmmmmmmMk.', '...kkmmmmmmMkk..', '.....kkMMMkk....', '.......kkk......', BLANK,
  ],
  water: [
    '.......kk.......', '.......kk.......', '......kbbk......', '......kbbk......', '.....kbbbbk.....', '.....kbbbbk.....', '....kblbbbbk....', '...kblbbbbbbk...',
    '...kblbbbbbBk...', '..kblbbbbbbbBk..', '..kblbbbbbbbBk..', '..kbbbbbbbbBBk..', '..kbbbbbbbbBBk..', '...kbbbbbBBBk...', '....kkBBBBkk....', '......kkkk......',
  ],
};

mkdirSync(OUT, { recursive: true });
for (const [name, rows] of Object.entries(ICONS)) {
  if (rows.length !== SIZE || rows.some((row) => row.length !== SIZE)) throw new Error(`${name}: expected ${SIZE}×${SIZE}`);
  const pixels = new Map();
  rows.forEach((row, y) => [...row].forEach((c, x) => c !== '.' && pixels.set(y * SIZE + x, PALETTE[c])));
  writeFileSync(join(OUT, `${name}.png`), encodePng(SIZE, pixels));
}
console.log(`${Object.keys(ICONS).length} icons → ${OUT}`);
