// Draws the pixel-art crop icons shown in the seed picker.
// Run: node scripts/generate-crop-icons.mjs → src/assets/icons/crops/<cropId>.png (32×32, transparent).
import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { encodePng } from './lib/png.mjs';

const SIZE = 32;
const OUT = join(dirname(fileURLToPath(import.meta.url)), '../src/assets/icons/crops');
const OUTLINE = '#2a0f24';

// Ramps run from darkest to lightest.
const RED = ['#7a0f2b', '#a81a2e', '#d4262c', '#ee3b33', '#ff6f57'];
const TOMATO = ['#8f1d1a', '#bd2a1f', '#e23b26', '#f75c38', '#ff8d62'];
const PEAR = ['#6d7a1c', '#93a02a', '#b9c43a', '#d6dc55', '#eef08a'];
const ORANGE = ['#b04a08', '#d9660c', '#f58414', '#ffa02e', '#ffc25e'];
const PUMPKIN = ['#97390c', '#c4510f', '#e87018', '#f98d2b', '#ffb45a'];
const BANANA = ['#a8690f', '#d79a1a', '#f6c927', '#ffe04a', '#fff08f'];
const POTATO = ['#74482a', '#966238', '#b98049', '#d29d62', '#e8be86'];
const COCONUT = ['#4a2412', '#6b361a', '#8a4e26', '#a9683a', '#d09a70'];
const COCONUT_MEAT = ['#b9b6ae', '#d3d0c8', '#e6e4dd', '#f4f3ee', '#ffffff'];
const AVOCADO = ['#1c3410', '#2c4a18', '#3f6424', '#5a8432', '#7ea64c'];
const AVOCADO_FLESH = ['#a9b84a', '#c8d25e', '#dde27a', '#eeef9c', '#f9f8c8'];
const AVOCADO_PIT = ['#3a1c0e', '#552a14', '#70391c', '#8c4c26', '#a86434'];
const TAMARIND = ['#5a3416', '#7a4a22', '#8b5a2b', '#ab7a44', '#cfa066'];
const RAMBUTAN = ['#7a0f22', '#a8182e', '#d7263d', '#ee4a5a', '#ff8a8a'];
const RAMBUTAN_TIP = '#e6d27e';
const LONGAN = ['#6e4f24', '#9a7438', '#c9a060', '#dcbb82', '#efd9ac'];
const GUAVA = ['#4f7f22', '#78a82e', '#9ccb3a', '#b5d45a', '#d4ec7c'];
const MANGO = ['#a0581a', '#cf8a34', '#f5b82e', '#f8c856', '#fbdc8e'];
const MANGO_LEAF = ['#2f5a2a', '#4a7a3a', '#6a9a4e', '#86b062', '#a8c884'];
const DURIAN = ['#26361a', '#3e5a22', '#5f8a30', '#86b246', '#b4d86e'];
const DURIAN_FLESH = ['#a8620c', '#d68c12', '#f5bb24', '#ffd84a', '#fff3a6'];
const DURIAN_RIND = ['#b8a878', '#d4c694', '#e8dcb2', '#f6eed2', '#fffbea'];
const SUGARCANE = ['#2e1024', '#4a1c38', '#6a2f4f', '#8a4a6c', '#b0789a'];
const RICE = ['#7a4a12', '#a86c1c', '#cf9430', '#e8b850', '#f8dc8c'];
const DRAGON = ['#7a0f3c', '#b01a56', '#e0306e', '#f25c8e', '#ff9cba'];
const CUCUMBER = ['#14452a', '#1f6131', '#2f7d3a', '#4f9e4a', '#93cc72'];
const PASSION = ['#2c0f33', '#4a1c54', '#6a2c72', '#8c4a94', '#b87cc0'];
const WINTER_MELON = ['#4f7f5c', '#78a883', '#a0c8a6', '#c2dfc5', '#e6f5e4'];
const WINGED_BEAN = ['#4f6a1c', '#78922a', '#a3b83a', '#c4d45c', '#e4ee96'];
const YARDLONG = ['#1c4a20', '#2e6c2a', '#3f8a34', '#62ad4c', '#98d67c'];
const GOURD = ['#8a7a3c', '#b8a65c', '#dccb88', '#efe2ae', '#fbf5d8'];
const LUFFA = ['#23521f', '#3a7a2c', '#58a03c', '#82c25a', '#b8e28a'];
const GRAPE = ['#26103c', '#40205c', '#5a2a78', '#7e4aa0', '#b48ad0'];
const GREEN_GRAPE = ['#6a7a20', '#94a436', '#bccb50', '#d8e478', '#f2f8b4'];
const WATERMELON = ['#123c22', '#1f5a30', '#3a8a44', '#5cac58', '#98d67c'];
const MELON = ['#8a6a34', '#b88e4a', '#dcb868', '#ecd08c', '#f8e8b8'];
const TULIP = ['#7c1230', '#ac1a30', '#d8283c', '#ee4a50', '#ff8a80'];
const TULIP_LEAF = ['#1c4a38', '#2c6a4a', '#4f9a62', '#74b87c', '#a4d89c'];
const RADISH = ['#9a9888', '#c8c6b6', '#e6e4d8', '#f6f5ee', '#ffffff'];
const RADISH_SHOULDER = ['#6c8a3c', '#94b058', '#b9d080', '#d6e6a8', '#eef6d2'];
const LEAF = ['#1d5230', '#2c7436', '#429a3d', '#68bb48', '#9bda66'];
const CABBAGE = ['#4c8a3a', '#70ad48', '#98cb60', '#bfe283', '#e2f4b4'];
const WOOD = ['#3d1f1c', '#5c3222', '#7d482c', '#9c6238', '#b87d4c'];
const DRACAENA = ['#24402e', '#36603f', '#5a8f6c', '#7eae86', '#a9cfa6'];
const DRACAENA_BARK = ['#4a4236', '#6e6454', '#9a8f7a', '#b8ae98', '#d8d0bc'];
const CYPRESS = ['#12281a', '#1d3f24', '#2f5e36', '#467a45', '#6e9c5e'];
const OLIVE = ['#3e4a30', '#5c6a46', '#8a9a6b', '#a9b88a', '#ccd8b0'];
const OLIVE_BARK = ['#3a3128', '#584c3e', '#7a6e5e', '#9a8e7c', '#bcb2a0'];

// Shapes are signed distance functions: negative inside, in pixels.
const { hypot, min, max, sin, cos, sqrt, floor, PI } = Math;
const ellipse = (cx, cy, rx, ry, rot = 0) => (x, y) => {
  const dx = x - cx, dy = y - cy;
  const u = dx * cos(rot) + dy * sin(rot), v = dy * cos(rot) - dx * sin(rot);
  return (hypot(u / rx, v / ry) - 1) * min(rx, ry);
};
/** Thick quadratic curve through control point `c`; `radius` is a function of t in 0..1. */
const stroke = (a, c, b, radius) => {
  const dots = Array.from({ length: 41 }, (_, i) => {
    const t = i / 40, s = 1 - t;
    return [s * s * a[0] + 2 * s * t * c[0] + t * t * b[0], s * s * a[1] + 2 * s * t * c[1] + t * t * b[1], radius(t)];
  });
  return (x, y) => dots.reduce((d, [px, py, r]) => min(d, hypot(x - px, y - py) - r), Infinity);
};
const leafShape = (a, c, b, width) => stroke(a, c, b, (t) => 0.4 + width * sin(PI * min(1, t * 0.9 + 0.08)));
const union = (...fs) => (x, y) => min(...fs.map((f) => f(x, y)));
const smooth = (k, ...fs) => (x, y) =>
  fs.map((f) => f(x, y)).reduce((a, b) => {
    const h = max(k - Math.abs(a - b), 0) / k;
    return min(a, b) - (h * h * k) / 4;
  });

class Icon {
  px = new Map();
  set(x, y, color) {
    if (x >= 0 && y >= 0 && x < SIZE && y < SIZE) this.px.set(y * SIZE + x, color);
    return this;
  }
  dots(color, ...points) {
    points.forEach(([x, y]) => this.set(x, y, color));
    return this;
  }
  /**
   * Fills `shape` lit from the top left and draws a one-pixel outline around it. `inside` keeps the pixels within
   * what is already drawn, so a detail never breaks the silhouette.
   */
  add(shape, ramp, { outline = OUTLINE, bias = 0, inside = false } = {}) {
    const at = (x, y) => shape(x + 0.5, y + 0.5);
    let deepest = 0;
    for (let i = 0; i < SIZE * SIZE; i++) deepest = min(deepest, at(i % SIZE, floor(i / SIZE)));
    const r = -deepest;
    for (let y = 0; y < SIZE; y++) {
      for (let x = 0; x < SIZE; x++) {
        const d = at(x, y);
        const under = this.px.get(y * SIZE + x);
        if (inside && (!under || under === OUTLINE)) continue;
        if (d >= 0) {
          const edge = min(at(x - 1, y), at(x + 1, y), at(x, y - 1), at(x, y + 1)) < 0;
          if (edge && outline) this.set(x, y, outline);
          continue;
        }
        const gx = at(x + 1, y) - at(x - 1, y), gy = at(x, y + 1) - at(x, y - 1), len = hypot(gx, gy) || 1;
        const tilt = max(0, 1 + d / r);
        const light = (-0.5 * gx * tilt - 0.62 * gy * tilt) / len + 0.6 * sqrt(max(0, 1 - tilt * tilt));
        this.set(x, y, ramp[max(0, min(4, floor((light + 0.62 + bias) * 3.1)))]);
      }
    }
    return this;
  }
  /** Paints a thin line only over pixels that are already filled. */
  line(color, a, c, b) {
    const f = stroke(a, c, b, () => 0.55);
    for (const i of [...this.px.keys()]) {
      if (this.px.get(i) !== OUTLINE && f((i % SIZE) + 0.5, floor(i / SIZE) + 0.5) < 0) this.px.set(i, color);
    }
    return this;
  }
  shine(x, y) {
    return this.dots('#ffffff', [x, y], [x + 1, y], [x, y + 1]).dots('#ffe3d6', [x + 2, y], [x, y + 2]);
  }
}

const calyx = (cx, cy, s = 1) =>
  union(
    ...[[-6, 0.5], [-3.6, 3.6], [0.6, 4.6], [4.4, 3], [6, 0]].map(([dx, dy]) =>
      stroke([cx, cy], [cx + dx * 0.5 * s, cy + (dy * 0.5 - 0.9) * s], [cx + dx * s, cy + dy * s], (t) => (1.5 - t) * s),
    ),
  );

/** Rows of berries narrowing downwards under a leaf. */
const grapes = (ramp) => {
  const icon = new Icon().add(stroke([16, 9], [16, 5], [18.5, 2], () => 1), WOOD);
  [5, 4, 3, 2, 1].forEach((count, row) => {
    for (let i = 0; i < count; i++) icon.add(ellipse(16 + (i - (count - 1) / 2) * 5, 11.5 + row * 4.1, 2.7, 2.7), ramp, { bias: 0.05 - row * 0.04 });
  });
  return icon.add(leafShape([17, 7], [22, 1.5], [29, 6], 2.6), LEAF).line(LEAF[1], [19, 6], [23, 4], [27, 6]);
};

const ICONS = {
  apple_tree: () =>
    new Icon()
      .add(smooth(3, ellipse(12, 17.6, 6.8, 7.2), ellipse(20, 17.6, 6.8, 7.2), ellipse(12.9, 23, 4.8, 5.6), ellipse(19.1, 23, 4.8, 5.6)), RED)
      .add(stroke([16, 12], [15.5, 8], [17, 4.5], () => 0.9), WOOD)
      .add(leafShape([17.5, 9], [20, 4], [26.5, 4.5], 2.2), LEAF)
      .line(LEAF[1], [19, 8], [21, 5.5], [25, 5])
      .shine(8, 14),
  pear_tree: () =>
    new Icon()
      .add(smooth(7, ellipse(15.5, 12, 4.4, 5), ellipse(15.5, 21.5, 8.6, 7.6)), PEAR)
      .dots(PEAR[1], [14, 24], [18, 21], [20, 24], [16, 27], [11, 22], [17, 17])
      .add(stroke([15.5, 8], [15.5, 5], [17.5, 3], () => 0.9), WOOD)
      .add(leafShape([17.5, 7.5], [20, 2.5], [26.5, 4.5], 2.1), LEAF)
      .line(LEAF[1], [19, 6.5], [21, 4.5], [25, 5])
      .shine(10, 17),
  // A whole pear-shaped fruit standing behind a half cut lengthwise: dark skin rim, pale flesh, a big brown stone.
  avocado_tree: () => {
    const half = (inset) => smooth(5, ellipse(18.5 + inset * 0.35, 22.4 - inset * 0.45, 9.6 - inset, 6.6 - inset, -0.12), ellipse(7.2 + inset * 0.5, 20.6 - inset * 0.3, 4.4 - inset, 3.8 - inset, -0.3));
    return new Icon()
      .add(smooth(6, ellipse(21.5, 10.5, 3.4, 4.2, 0.2), ellipse(21, 16.8, 6.8, 6.4)), AVOCADO, { bias: -0.4 })
      .add(leafShape([21.8, 3.6], [16.5, 0.8], [10.5, 3.2], 1.8), LEAF)
      .line(LEAF[1], [20, 3], [16.5, 2], [13, 2.8])
      .add(stroke([22, 7.5], [21.6, 4.5], [23.5, 1.8], () => 0.75), WOOD)
      .add(half(0), AVOCADO, { bias: -0.45 })
      .add(half(1.2), AVOCADO_FLESH, { outline: null, bias: 0.45, inside: true })
      .add(ellipse(19.6, 21.4, 4.4, 4), AVOCADO_PIT, { outline: AVOCADO_PIT[0], bias: 0.05, inside: true })
      .dots(AVOCADO_PIT[4], [18, 19], [19, 19], [18, 20]);
  },
  // A round lime-green guava, a little fuller at the bottom and speckled, with a big dark leaf behind on the right.
  guava_tree: () =>
    new Icon()
      .add(leafShape([17, 9], [28, 10], [28.5, 25], 3), LEAF, { bias: -0.35 })
      .line(LEAF[0], [19, 10], [26, 13], [27.5, 22])
      .add(smooth(5, ellipse(14.5, 17.5, 10, 9.4), ellipse(14.5, 22.5, 9.2, 6.6)), GUAVA, { bias: -0.3 })
      .dots(GUAVA[1], [10, 21], [14, 24], [18, 20], [20, 25], [8, 17], [16, 16], [12, 27], [21, 15], [6, 23])
      .dots(GUAVA[4], [11, 12], [15, 13], [7, 20])
      .add(stroke([15.5, 9.5], [15.5, 6], [18, 3.5], () => 0.85), WOOD)
      .add(leafShape([17, 6.5], [20, 1.5], [26.5, 3.5], 2), LEAF, { bias: 0.15 })
      .line(LEAF[1], [18.5, 5.5], [21, 3.5], [25, 3.8])
      .shine(8, 13),
  // A tamarind pod lying aslant: four round beads pinched into a chain, each with a pale middle, the stem and a sprig
  // of small paired leaflets at the top right.
  tamarind_tree: () => {
    const beads = [[6.5, 25.2, 3.6], [11.6, 21.6, 3.9], [16.9, 17.8, 4.1], [22.2, 13.6, 4.3]];
    const icon = new Icon()
      .add(stroke([24.5, 10.5], [26, 7.5], [27.5, 5], () => 0.9), WOOD)
      .add(stroke([27, 5.5], [21, 2.5], [14, 3.5], () => 0.6), WOOD, { outline: null });
    [[24, 3.9], [19.8, 2.9], [15.6, 3.3]].forEach(([x, y]) => {
      icon.add(ellipse(x - 0.6, y - 1.6, 1.5, 0.9, -1.1), LEAF).add(ellipse(x + 0.4, y + 1.5, 1.5, 0.9, 1.1), LEAF, { bias: -0.2 });
    });
    beads.forEach(([x, y, r], i) => icon.add(ellipse(x, y, r, r * 0.94), TAMARIND, { bias: -0.4 - i * 0.03 }));
    beads.forEach(([x, y, r]) => icon.add(ellipse(x - 0.5, y - 0.5, r * 0.45, r * 0.42), TAMARIND, { outline: null, bias: 0.35, inside: true }));
    return icon.dots(TAMARIND[4], [4, 23], [9, 19], [14, 15], [19, 11]);
  },
  // A round red rambutan bristling with curled red spines tipped pale, short dark and light curls across its skin, a
  // short stem and a dark leaf behind at the top right.
  rambutan_tree: () => {
    const [cx, cy, r] = [15.5, 18.5, 7.6];
    const icon = new Icon()
      .add(leafShape([17, 10], [22, 3.5], [29, 6], 2.4), LEAF, { bias: -0.2 })
      .line(LEAF[1], [19, 8.5], [22.5, 5.5], [27, 6])
      .add(ellipse(cx, cy, r, r), RAMBUTAN, { bias: -0.1 });
    for (let i = 0; i < 30; i++) {
      const a = (i / 30) * 2 * PI + 0.15;
      if (sin(a) < -0.88) continue;
      const lit = -(cos(a) * 0.6 + sin(a) * 0.8) > 0;
      const length = 3.6 + (i % 3) * 0.6;
      for (let t = 0; t <= length; t += 0.25) {
        const curl = (0.7 * t * t) / length;
        const x = cx + cos(a) * (r + 0.4 + t) - sin(a) * curl;
        const y = cy + sin(a) * (r + 0.4 + t) + cos(a) * curl;
        icon.set(floor(x), floor(y), t > length * 0.75 ? RAMBUTAN_TIP : lit ? RAMBUTAN[2] : RAMBUTAN[1]);
      }
    }
    const curls = [[12, 16], [16, 14], [19, 17], [11, 20], [15, 19], [18, 21], [13, 23], [17, 24], [21, 22]];
    curls.forEach(([x, y]) => icon.dots(RAMBUTAN[4], [x, y], [x + 1, y - 1]).dots(RAMBUTAN[0], [x + 1, y], [x + 2, y + 1]));
    return icon.add(stroke([15.5, 11], [15.5, 7], [17.5, 4.5], () => 0.85), WOOD).shine(10, 13);
  },
  // A bunch of three round tan longans (two behind, one in front and lower), speckled, on short stalks from a stem
  // with a pair of leaves at the top.
  longan_tree: () => {
    const fruit = [[9.5, 15.5, 6.2, -0.25], [22.5, 15.5, 6.2, -0.3], [16, 22.5, 7, -0.05]];
    const icon = new Icon()
      .add(leafShape([15.5, 7], [10, 2], [3.5, 4.5], 2.2), LEAF, { bias: -0.1 })
      .line(LEAF[1], [13.5, 5.5], [10, 3.5], [6, 4.5])
      .add(leafShape([16.5, 7], [22, 2], [28.5, 4.5], 2.2), LEAF)
      .line(LEAF[1], [18.5, 5.5], [22, 3.5], [26, 4.5])
      .add(stroke([16, 3], [16, 7], [16, 11], () => 0.8), WOOD)
      .add(stroke([16, 10], [12, 9.5], [10, 10.5], () => 0.6), WOOD, { outline: null })
      .add(stroke([16, 10], [20, 9.5], [22, 10.5], () => 0.6), WOOD, { outline: null });
    fruit.forEach(([x, y, r, bias]) => icon.add(ellipse(x, y, r, r * 0.95), LONGAN, { bias }));
    return icon
      .dots(LONGAN[1], [7, 17], [11, 19], [24, 18], [20, 17], [13, 24], [18, 26], [20, 22], [14, 21])
      .dots(LONGAN[4], [7, 12], [8, 12], [20, 12], [21, 12], [12, 19], [13, 19], [12, 20]);
  },
  // A golden kidney-shaped mango lying aslant: stem and a drooping leaf at the top right, its rounded tip at the bottom left.
  mango_tree: () =>
    new Icon()
      .add(leafShape([20.5, 7], [27.5, 8], [27.5, 18], 2.4), MANGO_LEAF, { bias: -0.2 })
      .line(MANGO_LEAF[0], [21.5, 8], [25.5, 10], [26.5, 16])
      .add(stroke([15.5, 11.5], [18.5, 20.5], [8.5, 23.5], (t) => 6.2 + 1.1 * sin(PI * t)), MANGO, { bias: -0.3 })
      .add(stroke([19.5, 8], [20, 5], [21.5, 2.5], () => 0.85), WOOD)
      .dots(MANGO[4], [11, 11], [12, 11], [10, 12], [11, 12], [10, 13], [7, 17]),
  orange_tree: () =>
    new Icon()
      .add(ellipse(16, 18.5, 10.2, 9.8), ORANGE)
      .dots(ORANGE[1], [13, 22], [17, 24], [21, 20], [19, 16], [14, 18], [22, 24], [10, 20], [17, 20])
      .add(leafShape([16, 9.5], [12, 4], [6.5, 6.5], 1.9), LEAF)
      .add(leafShape([16, 9.5], [19, 3], [26, 5], 2.2), LEAF)
      .line(LEAF[1], [18, 8], [20, 5.5], [24, 5])
      .add(ellipse(16, 10, 1.2, 1), WOOD)
      .shine(10, 14),
  banana_tree: () => {
    const fruit = (a, c, b) => stroke(a, c, b, (t) => 0.9 + 2.9 * sin(PI * min(1, t * 0.86 + 0.1)) ** 0.7);
    return new Icon()
      .add(fruit([22, 5], [26, 18], [17.5, 27]), BANANA, { bias: -0.25 })
      .dots(WOOD[0], [16, 27], [17, 27], [16, 28])
      .add(fruit([21, 5], [21, 19], [9, 24]), BANANA, { bias: -0.08 })
      .dots(WOOD[0], [8, 23], [8, 24], [9, 24])
      .add(fruit([20, 5], [16, 16], [4.5, 17]), BANANA)
      .dots(WOOD[0], [4, 16], [4, 17], [3, 17])
      .add(stroke([20.5, 6.5], [21, 5], [21.5, 3.5], () => 1.7), WOOD);
  },
  // A whole nut behind an open half: rim of white meat round the shaded hollow.
  coconut_tree: () =>
    new Icon()
      .add(ellipse(19.5, 14.5, 10.4, 9, -0.25), COCONUT, { bias: -0.22 })
      .line(COCONUT[1], [17, 10], [19, 10], [21, 9.5])
      .line(COCONUT[1], [23, 13], [25, 12.5], [27, 12.5])
      .line(COCONUT[1], [18, 14], [20, 14], [22, 13.5])
      .line(COCONUT[4], [21, 11.5], [22.5, 11], [24, 11])
      .line(COCONUT[1], [14, 11.5], [15, 11.2], [16, 11])
      .line(COCONUT[3], [19, 16.5], [20, 16.5], [21.5, 16])
      .line(COCONUT[0], [21, 18], [23, 17.5], [25, 17])
      .line(COCONUT[3], [23, 15.5], [24, 15.5], [25.5, 15])
      .add(ellipse(10.5, 19.5, 8, 7.6, 0.15), COCONUT)
      .line(COCONUT[1], [6, 25], [8, 25.8], [10, 25.5])
      .line(COCONUT[3], [12, 25], [13, 24.8], [14.5, 24])
      .add(ellipse(10.5, 17.2, 6.4, 4.9, 0.1), COCONUT_MEAT, { outline: COCONUT[0], bias: 0.9, inside: true })
      .add(ellipse(10.7, 17.6, 4.1, 2.8, 0.1), COCONUT_MEAT, { outline: null, bias: -0.35, inside: true }),
  // A tall oval husk bristling with pointed spikes, split open at the front to show cream rind and golden lobes.
  durian_tree: () => {
    const [cx, cy, rx, ry] = [16, 16.8, 7.8, 10];
    const spikes = Array.from({ length: 22 }, (_, i) => {
      const a = (i / 22) * 2 * PI + 0.1;
      const base = [cx + cos(a) * (rx - 1.2), cy + sin(a) * (ry - 1.2)];
      const tip = [cx + cos(a) * (rx + 2.4), cy + sin(a) * (ry + 2.4)];
      return stroke(base, [(base[0] + tip[0]) / 2, (base[1] + tip[1]) / 2], tip, (t) => 1.7 * (1 - t) + 0.1);
    });
    return new Icon()
      .add(stroke([16, 8], [16, 4.5], [19, 2.5], () => 1), WOOD)
      .add(union(ellipse(cx, cy, rx, ry), ...spikes), DURIAN, { bias: -0.05 })
      .add(ellipse(18.2, 18, 5.4, 8.2, 0.1), DURIAN_RIND, { outline: DURIAN[0], bias: 0.9, inside: true })
      .add(ellipse(16.6, 15, 2.4, 4.6, 0.2), DURIAN_FLESH, { outline: DURIAN_FLESH[0], inside: true })
      .add(ellipse(20.4, 17.5, 2.3, 4.6, -0.15), DURIAN_FLESH, { outline: DURIAN_FLESH[0], inside: true })
      .add(ellipse(18.3, 22, 3.3, 2.2), DURIAN_FLESH, { outline: DURIAN_FLESH[0], inside: true });
  },
  // One golden ear nodding over its thin stalk, grains in slantwise rows with dark creases between them, and a long leaf
  // curling up beside it.
  rice_plant: () => {
    const brown = { outline: RICE[0] };
    const a = [11, 31.5], c = [11, -3], b = [27, 21];
    const at = (t) => {
      const s = 1 - t;
      return [s * s * a[0] + 2 * s * t * c[0] + t * t * b[0], s * s * a[1] + 2 * s * t * c[1] + t * t * b[1]];
    };
    const tangent = (t) => {
      const s = 1 - t, dx = 2 * s * (c[0] - a[0]) + 2 * t * (b[0] - c[0]), dy = 2 * s * (c[1] - a[1]) + 2 * t * (b[1] - c[1]), len = hypot(dx, dy);
      return [dx / len, dy / len];
    };
    const icon = new Icon()
      .add(leafShape([11, 31.5], [1, 24], [3, 6.5], 2.4), LEAF, { bias: -0.1 })
      .line(LEAF[1], [10.5, 30], [3.5, 23], [4, 9])
      .add(stroke(a, c, at(0.92), (t) => 0.9 - 0.25 * t), RICE, { ...brown, bias: -0.3 });
    // Grains in two rows along the nodding part, from the tip back so each lies over the one before it, each a plump
    // outlined ellipse leaning toward the tip, the outer row lit.
    const grain = (t, side) => {
      const [x, y] = at(t), [tx, ty] = tangent(t), reach = 1.9 + 0.5 * sin(PI * min(1, (t - 0.3) / 0.7));
      const cx = x - ty * side * reach + tx * 1.4, cy = y + tx * side * reach + ty * 1.4;
      icon.add(ellipse(cx, cy, 3.2, 1.75, Math.atan2(ty, tx) - side * 0.5), RICE, { ...brown, bias: side < 0 ? 0.25 : -0.1 });
    };
    for (let i = 9; i >= 0; i--) grain(0.36 + i * 0.07, i % 2 ? 1 : -1);
    const [ex, ey] = at(1), [etx, ety] = tangent(1);
    icon.add(ellipse(ex + etx * 1.3, ey + ety * 1.3, 3, 1.6, Math.atan2(ety, etx)), RICE, { ...brown, bias: 0.1 });
    return icon;
  },
  // Two jointed purple canes leaning on each other: a dark ring and a pale waxy band at every node, leaves on top.
  sugarcane_plant: () => {
    const icon = new Icon();
    const canes = [
      { a: [6, 30], c: [9, 18], b: [12, 4], nodes: [25, 18, 11] },
      { a: [14, 30], c: [17, 18], b: [21, 5], nodes: [27, 20, 13] },
    ];
    canes.forEach(({ a, c, b, nodes }, i) => {
      icon.add(stroke(a, c, b, () => 2.3), SUGARCANE, { bias: i === 0 ? 0 : -0.15 });
      nodes.forEach((y) => {
        const x = a[0] + ((b[0] - a[0]) * (a[1] - y)) / (a[1] - b[1]);
        icon.line(SUGARCANE[0], [x - 3, y + 0.6], [x, y], [x + 3, y - 0.6]).line(SUGARCANE[4], [x - 3, y + 1.6], [x, y + 1], [x + 3, y + 0.4]);
      });
    });
    return icon
      .add(leafShape([13, 6], [20, 1.5], [29, 4.5], 1.7), LEAF)
      .add(leafShape([12, 6], [6, 2.5], [2, 7], 1.5), LEAF, { bias: -0.2 })
      .add(leafShape([21, 6], [26, 8], [29, 14], 1.4), LEAF, { bias: -0.3 })
      .line(LEAF[4], [15, 5], [20, 3], [26, 4]);
  },
  // Oval pink fruit, tip up, with flame-like scales running from pink roots to green points.
  dragon_fruit_plant: () => {
    const icon = new Icon();
    icon.add(leafShape([16, 11], [14, 6], [16, 1.5], 1.8), LEAF).add(leafShape([12.5, 12], [9, 8], [9.5, 3.5], 1.7), LEAF).add(leafShape([19.5, 12], [23, 8], [22.5, 3.5], 1.7), LEAF, { bias: -0.2 });
    icon.add(ellipse(16, 19.5, 8.6, 10), DRAGON);
    icon.add(leafShape([9.5, 18], [5.5, 16], [4, 10.5], 1.7), LEAF).add(leafShape([22.5, 18], [26.5, 16], [28, 10.5], 1.7), LEAF, { bias: -0.2 });
    icon.add(leafShape([9.5, 25], [5.5, 23.5], [3.5, 19], 1.6), LEAF).add(leafShape([22.5, 25], [26.5, 23.5], [28.5, 19], 1.6), LEAF, { bias: -0.2 });
    return icon
      .add(leafShape([15.5, 20], [13.5, 17], [14.5, 12.5], 1.5), LEAF, { outline: DRAGON[0], inside: true })
      .add(leafShape([19, 26], [17.5, 23.5], [19.5, 19], 1.4), LEAF, { outline: DRAGON[0], inside: true })
      .shine(11, 15);
  },
  // One long warty fruit lying across the icon, its dry flower still on, under a leaf and a yellow flower.
  cucumber_vine: () =>
    new Icon()
      .add(leafShape([22, 9], [17, 3], [8, 5.5], 2.8), LEAF)
      .line(LEAF[1], [20, 7], [16, 5], [11, 5.5])
      .add(stroke([23, 10], [17, 21], [7, 26], (t) => 4.5 - 0.8 * (2 * t - 1) ** 2), CUCUMBER)
      .line(CUCUMBER[4], [19.5, 10.5], [14, 18.5], [6.5, 23.5])
      .dots(CUCUMBER[4], [22, 14], [19, 17], [20, 20], [15, 20], [16, 23], [11, 23], [12, 26], [8, 27])
      .dots(WOOD[2], [3, 27], [4, 28], [4, 27])
      .add(stroke([24, 8], [25, 5], [28, 3.5], () => 1), LEAF)
      .add(union(...[0, 1, 2, 3, 4].map((i) => ellipse(25.5 + 2.4 * sin((i * 2 * PI) / 5), 23 - 2.4 * cos((i * 2 * PI) / 5), 1.7, 1.7))), BANANA)
      .dots(BANANA[0], [25, 22], [25, 23]),
  // A whole purple fruit behind an open half: white rind, yellow pulp, dark seeds.
  passion_fruit_vine: () =>
    new Icon()
      .add(ellipse(19.5, 13.5, 8.8, 8.6), PASSION)
      .dots(PASSION[4], [17, 11], [21, 9], [23, 14], [25, 11])
      .add(leafShape([19, 6], [23, 1.5], [29.5, 4], 2), LEAF)
      .line(LEAF[1], [21, 5], [24, 3.5], [28, 4])
      .add(ellipse(11.5, 20.5, 8.6, 8.4), PASSION)
      .add(ellipse(11.5, 20.5, 6.8, 6.6), COCONUT_MEAT, { outline: null, bias: 0.6, inside: true })
      .add(ellipse(11.5, 20.5, 5.2, 5), BANANA, { outline: ORANGE[1], inside: true })
      .dots(PASSION[0], [9, 18], [12, 17], [15, 19], [8, 21], [11, 21], [14, 22], [10, 24], [13, 24], [9, 19], [12, 18], [11, 22], [14, 23]),
  winter_melon_vine: () =>
    new Icon()
      .add(stroke([21, 11], [16, 18], [10.5, 23], () => 5.8), WINTER_MELON)
      .dots(WINTER_MELON[4], [14, 15], [17, 12], [12, 19], [9, 21], [19, 15], [15, 20], [12, 24])
      .add(stroke([23.5, 7.5], [25, 5.5], [24.5, 3], () => 1), LEAF)
      .add(leafShape([22.5, 6.5], [16, 1.5], [9, 5.5], 2.4), LEAF)
      .line(LEAF[1], [20, 5], [16, 4], [11, 5.5])
      .shine(17, 10),
  // Two pods with frilled wings down both edges.
  winged_bean_vine: () => {
    const icon = new Icon();
    [{ a: [21, 6], c: [24, 16], b: [21.5, 28], bias: -0.2 }, { a: [14, 6], c: [12, 16], b: [7.5, 26], bias: 0 }].forEach(({ a, c, b, bias }) => {
      icon.add(stroke(a, c, b, (t) => (2.9 + 0.9 * sin(t * PI * 13)) * min(1, (1 - t) * 6 + 0.15)), WINGED_BEAN, { bias });
      icon.line(WINGED_BEAN[0], [a[0] + 0.8, a[1] + 1], [c[0] + 0.8, c[1]], [b[0] + 0.3, b[1] - 2]);
    });
    return icon
      .add(stroke([14, 6], [17, 2.5], [21, 6], () => 0.9), LEAF)
      .add(leafShape([17, 4.5], [23, 0.5], [29, 4.5], 2), LEAF)
      .add(leafShape([16, 4.5], [9, 1], [4, 6], 2), LEAF);
  },
  // A bundle of very long, thin pods falling from one stalk.
  yardlong_bean_vine: () =>
    new Icon()
      .add(stroke([17, 6], [27, 14], [25, 29], (t) => 1.6 * min(1, (1 - t) * 8 + 0.3)), YARDLONG, { bias: -0.25 })
      .add(stroke([16, 6], [19, 16], [17.5, 30], (t) => 1.6 * min(1, (1 - t) * 8 + 0.3)), YARDLONG)
      .add(stroke([15, 6], [8, 14], [9.5, 29], (t) => 1.6 * min(1, (1 - t) * 8 + 0.3)), YARDLONG, { bias: 0.1 })
      .add(stroke([16, 7], [16, 4.5], [17, 2], () => 1), LEAF)
      .add(leafShape([17, 5], [23, 1], [29, 5], 2), LEAF)
      .add(leafShape([15.5, 5], [9, 1], [3.5, 6], 2), LEAF),
  bottle_gourd_vine: () =>
    new Icon()
      .add(smooth(2.5, ellipse(16, 12, 4.8, 4.8), ellipse(16, 22.5, 8, 7.4)), GOURD)
      .add(stroke([16, 8], [16, 5], [18, 2.5], () => 1), LEAF)
      .add(leafShape([17, 6], [22, 1], [29, 5], 2.4), LEAF)
      .line(LEAF[1], [19, 5], [22.5, 3.5], [27, 5])
      .shine(11, 19),
  luffa_vine: () =>
    new Icon()
      .add(stroke([21.5, 8], [19, 18], [9, 26], (t) => 3.6 + 1.2 * t), LUFFA)
      .line(LUFFA[0], [20, 7.5], [17.5, 17], [7, 24.5])
      .line(LUFFA[0], [21.8, 8], [19.4, 18.4], [9.4, 27])
      .line(LUFFA[0], [23.6, 9], [21.6, 19.4], [12, 28.6])
      .add(stroke([22, 6], [23, 4], [22, 2], () => 1), LEAF)
      .add(leafShape([21, 5], [14, 0.5], [7, 6], 2.6), LEAF)
      .line(LEAF[1], [18.5, 4.5], [14, 3.4], [9, 5.5]),
  purple_grape_vine: () => grapes(GRAPE),
  green_grape_vine: () => grapes(GREEN_GRAPE),
  watermelon: () =>
    new Icon()
      .add(ellipse(16, 18.5, 11, 11), WATERMELON, { bias: 0.15 })
      .line(WATERMELON[0], [12, 8.8], [4.8, 18.5], [12, 28.2])
      .line(WATERMELON[0], [14.5, 9], [11, 18], [14.5, 28])
      .line(WATERMELON[0], [17.5, 9], [21, 18], [17.5, 28])
      .line(WATERMELON[0], [20, 8.8], [27.2, 18.5], [20, 28.2])
      .add(stroke([16, 9], [15.5, 6], [18.5, 3.5], () => 1), LEAF)
      .add(leafShape([17, 7], [22, 2.5], [28, 5.5], 1.9), LEAF)
      .shine(8, 14),
  cantaloupe_vine: () => {
    const icon = new Icon().add(ellipse(16, 18.5, 10.6, 10.2), MELON);
    for (let i = -3; i <= 4; i++) icon.line(MELON[4], [i * 6 + 2, 30], [i * 6 + 9, 19], [i * 6 + 16, 7]).line(MELON[4], [i * 6 + 16, 30], [i * 6 + 9, 19], [i * 6 + 2, 7]);
    return icon.add(stroke([12.5, 6], [16, 7], [19.5, 5.5], () => 0.9), WOOD).add(stroke([16, 10], [16, 8], [16, 6.5], () => 1), WOOD).add(leafShape([18, 6], [23, 1.5], [29, 5], 2), LEAF);
  },
  tomato_plant: () =>
    new Icon()
      .add(stroke([4, 5], [17, 3], [17, 19], () => 0.9), LEAF)
      .add(leafShape([14, 6], [19, 2.5], [27, 5], 2.1), LEAF)
      .line(LEAF[1], [17, 5.5], [20, 4], [25, 5])
      .add(leafShape([9, 5], [4, 7], [3.5, 13], 2), LEAF)
      .add(ellipse(22.5, 15, 5.2, 4.8), TOMATO)
      .add(calyx(22, 11, 0.5), LEAF)
      .add(ellipse(10, 18.5, 5.4, 5), TOMATO)
      .add(calyx(10.5, 14.2, 0.5), LEAF)
      .add(ellipse(19, 24.5, 5.4, 5), TOMATO)
      .add(calyx(19, 20.2, 0.5), LEAF)
      .dots('#ffffff', [7, 17], [16, 23], [20, 14]),
  carrot: () =>
    new Icon()
      .add(leafShape([20, 12], [17, 7], [17.5, 2.5], 1.5), LEAF)
      .add(leafShape([20.5, 12], [26, 14], [29.5, 13.5], 1.5), LEAF)
      .add(leafShape([20, 12], [22, 7], [27.5, 4], 2), LEAF)
      .add(stroke([19, 13.5], [13, 20], [4.5, 28], (t) => 5 * (1 - t) ** 0.75 + 0.5), ORANGE)
      .line(ORANGE[0], [14, 12], [15.5, 13], [16.5, 14.5])
      .line(ORANGE[0], [20, 20], [18.5, 19.5], [17.5, 18])
      .line(ORANGE[0], [10, 18], [11.5, 18.5], [12.5, 20])
      .line(ORANGE[0], [13, 25], [12, 24.5], [11, 23.5])
      .dots('#ffffff', [15, 11], [16, 11]),
  // A long white root (daikon) with a pale green shoulder, under a tuft of lobed leaves.
  white_radish: () =>
    new Icon()
      .add(leafShape([16, 12], [10, 7], [6.5, 2.5], 2.4), LEAF)
      .add(leafShape([16.5, 12], [23, 7.5], [27, 4], 2.4), LEAF, { bias: -0.2 })
      .add(leafShape([16, 12], [16.5, 6], [16, 1.5], 2.2), LEAF)
      .line(LEAF[4], [15, 11], [10, 7], [7.5, 4])
      .line(LEAF[4], [16, 10], [16.2, 6], [16, 3])
      .add(stroke([16, 12.5], [16.5, 21], [15, 30.5], (t) => 4.6 * (1 - t) ** 0.6 + 0.4), RADISH)
      .add(stroke([12, 12.5], [16, 12], [20, 12.5], () => 2.4), RADISH_SHOULDER, { outline: null, inside: true })
      .line(RADISH[1], [17, 19], [18.5, 19.5], [19.5, 19.5])
      .line(RADISH[1], [13, 23], [14, 23.3], [15, 23.3])
      .line(RADISH[1], [16.5, 26], [17.3, 26.2], [18, 26]),
  potato_plant: () =>
    new Icon()
      .add(smooth(6, ellipse(12, 19, 8, 7.4, 0.3), ellipse(20, 14.5, 8, 7, -0.5)), POTATO)
      .dots(POTATO[0], [11, 18], [12, 18], [18, 13], [19, 13], [16, 21], [17, 21], [23, 17], [8, 22], [13, 24])
      .dots(POTATO[4], [11, 19], [12, 19], [18, 14], [19, 14], [16, 22], [17, 22])
      .dots(POTATO[1], [15, 16], [21, 19], [9, 15], [24, 12]),
  pumpkin_vine: () => {
    const rib = { outline: PUMPKIN[0], inside: true };
    return new Icon()
      .add(union(ellipse(7.8, 19, 5.2, 7.2), ellipse(24.2, 19, 5.2, 7.2), ellipse(12, 19, 5.4, 8.4), ellipse(20, 19, 5.4, 8.4), ellipse(16, 19.4, 4.4, 8.8)), PUMPKIN)
      .add(ellipse(7.8, 19, 5.1, 7.1), PUMPKIN, { outline: null })
      .add(ellipse(24.2, 19, 5.1, 7.1), PUMPKIN, { outline: null, bias: -0.3 })
      .add(ellipse(11.6, 19, 4.6, 8.1), PUMPKIN, { outline: null, bias: 0.05 })
      .add(ellipse(20.4, 19, 4.6, 8.1), PUMPKIN, { outline: null, bias: -0.15 })
      .line(PUMPKIN[0], [8.5, 12.5], [5.8, 19], [8.5, 25.5])
      .line(PUMPKIN[0], [23.5, 12.5], [26.2, 19], [23.5, 25.5])
      .add(ellipse(16, 19.4, 3.8, 8.2), PUMPKIN, rib)
      .add(leafShape([17, 10], [22, 5], [27, 8], 2), LEAF)
      .add(stroke([16, 11], [16, 7], [13, 4.5], (t) => 1.9 - 0.5 * t), LEAF)
      .dots('#ffffff', [6, 15], [14, 14], [14, 15]);
  },
  // One open cup on its stem: inner petals behind, three outer ones in front, broad waxy leaves from the foot.
  tulip: () => {
    const petal = (foot, belly, tip, width) => stroke(foot, belly, tip, (t) => 0.3 + width * sin(PI * min(1, 0.3 + 0.7 * t)));
    return new Icon()
      .add(stroke([16, 16], [16, 24], [15.5, 28.5], () => 1.3), TULIP_LEAF)
      .add(leafShape([15.5, 28.5], [6.5, 26.5], [4.5, 16], 2.5), TULIP_LEAF)
      .add(leafShape([16, 28.5], [25, 27.5], [27.5, 18], 2.3), TULIP_LEAF, { bias: -0.2 })
      .line(TULIP_LEAF[4], [14, 27], [7.5, 25], [5.5, 18.5])
      .line(TULIP_LEAF[3], [18, 27.5], [24.5, 26], [26.5, 20.5])
      .add(union(petal([14, 14], [12.5, 9], [13, 2.5], 2.6), petal([18, 14], [19.5, 9], [19, 2.5], 2.6)), TULIP, { bias: 0.35 })
      .add(petal([13, 15], [8.5, 11], [8.5, 2], 4), TULIP, { bias: 0.1 })
      .add(petal([19, 15], [23.5, 11], [23.5, 2], 4), TULIP, { bias: -0.35 })
      .add(petal([16, 15], [16, 10], [16, 3], 4.4), TULIP)
      .dots(TULIP[0], [14, 18], [15, 18], [16, 18], [17, 18], [15, 17], [16, 17])
      .dots('#ffffff', [14, 10], [14, 11]);
  },
  // Ornamental trees show the whole tree, as they bear no fruit.
  // A stout pale trunk fanning out into many limbs, like the ribs of an umbrella, under a wide flat crown of rosettes.
  dracaena_tree: () => {
    const rosettes = [[4.5, 11, 3.6, 3.2], [9.5, 8.5, 4.6, 4], [16, 7.5, 5, 4.2], [22.5, 8.5, 4.6, 4], [27.5, 11, 3.6, 3.2]];
    const crown = (x, y) => max(union(ellipse(16, 11, 14.5, 3.2), ...rosettes.map(([cx, cy, rx, ry]) => ellipse(cx, cy, rx, ry)))(x, y), y - 12.8);
    const icon = new Icon().add(union(stroke([16, 29.5], [15.6, 25], [16, 20.5], () => 2.5), ellipse(16, 29.2, 4.8, 1.7)), DRACAENA_BARK);
    [[5, 12], [10, 12], [16, 11.5], [22, 12], [27, 12]].forEach(([x, y], i) =>
      icon.add(stroke([16 + (x - 16) * 0.08, 21.5], [16 + (x - 16) * 0.45, 16.5], [x, y], (t) => 1.5 - 0.5 * t), DRACAENA_BARK, { bias: x > 16 ? -0.25 : 0 }),
    );
    icon
      .line(DRACAENA_BARK[1], [17.5, 29], [18, 25], [17.5, 21.5])
      .add(crown, DRACAENA, { bias: 0.05 })
      .line(DRACAENA[0], [2, 12], [16, 12.5], [30, 12]);
    rosettes.forEach(([x, y]) => icon.line(DRACAENA[1], [x - 2.4, y + 1.6], [x, y - 0.4], [x + 2.4, y + 1.6]));
    return icon.dots(DRACAENA[4], [8, 6], [9, 6], [15, 4], [16, 4], [21, 6], [4, 9]);
  },
  // A slim dark-green column tapering to a flame-like point on a short trunk, its sprays slanting up.
  cypress_tree: () => {
    const icon = new Icon()
      .add(union(stroke([16, 31], [16, 28], [16, 25], () => 1.3), ellipse(16, 30.5, 3, 1.2)), WOOD)
      .add(stroke([16, 27.5], [16, 14], [16.3, 1], (t) => 0.4 + 4.6 * sin(PI * min(1, t * 0.82 + 0.14)) ** 0.85), CYPRESS);
    [[14, 24], [18, 21.5], [13.5, 18.5], [17.5, 15.5], [14.5, 12], [18, 9], [15.5, 5.5], [19, 25], [13, 14.5]].forEach(([x, y]) =>
      icon.line(CYPRESS[1], [x - 1.6, y + 1.2], [x, y], [x + 1.4, y - 1.2]),
    );
    return icon.dots(CYPRESS[4], [13, 14], [13, 18], [14, 10], [13, 22], [15, 6]);
  },
  // A gnarled trunk twisting in an S under an open, silvery crown of separate clumps.
  olive_tree: () =>
    new Icon()
      .add(union(stroke([15, 29], [22, 21.5], [14.5, 15], (t) => 2.6 - 0.9 * t), ellipse(15.5, 28.8, 5, 1.8)), OLIVE_BARK)
      .line(OLIVE_BARK[0], [13, 27], [17, 24.5], [19, 21])
      .line(OLIVE_BARK[0], [16, 23], [17.5, 20], [16, 16.5])
      .line(OLIVE_BARK[4], [14, 25.5], [16.5, 23], [17.5, 20.5])
      .add(stroke([14.5, 16], [10, 14], [6.5, 11], () => 1), OLIVE_BARK)
      .add(stroke([15, 16], [19, 13], [23, 9], () => 1), OLIVE_BARK, { bias: -0.2 })
      .add(stroke([14.5, 16], [14, 11], [14, 7], () => 0.9), OLIVE_BARK)
      .add(ellipse(5, 14, 3.8, 3), OLIVE, { bias: -0.15 })
      .add(ellipse(27, 13, 3.8, 3.2), OLIVE, { bias: -0.3 })
      .add(ellipse(8, 9, 5, 3.8), OLIVE)
      .add(ellipse(23.5, 7.5, 5.6, 4.2), OLIVE, { bias: -0.1 })
      .add(ellipse(15, 5.5, 5.6, 4), OLIVE, { bias: 0.1 })
      .add(ellipse(19.5, 13.5, 3.4, 2.6), OLIVE, { bias: -0.2 })
      .dots(OLIVE[4], [6, 7], [13, 3], [21, 5], [4, 12], [26, 11])
      .dots(OLIVE[1], [9, 11], [10, 10], [16, 8], [17, 7], [24, 10], [25, 9], [28, 15], [6, 16], [20, 15], [12, 6], [21, 8]),
  cabbage: () =>
    new Icon()
      .add(ellipse(8.5, 19.5, 6.2, 8, -0.35), CABBAGE, { bias: -0.35 })
      .add(ellipse(23.5, 19.5, 6.2, 8, 0.35), CABBAGE, { bias: -0.5 })
      .line(CABBAGE[3], [10, 27], [5, 22], [6, 14])
      .line(CABBAGE[3], [22, 27], [27, 22], [26, 14])
      .add(ellipse(16, 17, 9.4, 10), CABBAGE, { bias: 0.1 })
      .add(ellipse(12.5, 19.5, 7.2, 8.6, -0.35), CABBAGE, { outline: CABBAGE[0], bias: 0.1, inside: true })
      .line('#f3fbd8', [15, 27], [12, 21], [9, 14])
      .line('#f3fbd8', [12.5, 22], [9, 21], [7, 19])
      .line('#f3fbd8', [12, 20], [14, 18], [14, 15])
      .line(CABBAGE[1], [13, 8], [20, 10], [22, 19])
      .line(CABBAGE[1], [17, 13], [20, 17], [19, 25]),
};

mkdirSync(OUT, { recursive: true });
for (const [cropId, draw] of Object.entries(ICONS)) writeFileSync(join(OUT, `${cropId}.png`), encodePng(SIZE, draw().px));
console.log(`${Object.keys(ICONS).length} icons → ${OUT}`);
