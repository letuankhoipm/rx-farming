import { CropRegistry, DEFAULT_CROPS } from '@farming/index';
import { RenderConfig } from '@render/config/render.config';
import { TreeTextureFactory } from '@render/assets/tree-texture-factory';
import { deflateSync } from 'node:zlib';
import { writeFileSync } from 'node:fs';

const [id = 'apple_tree', out = 'out', keysArg = ''] = process.argv.slice(2);
const scaleUp = 3;
type Img = { w: number; h: number; px: Int32Array };
const textures = new Map<string, Img>();
let last: Img | null = null;
const draw = (width: number, height: number, paint: (g: any) => void, res = 1): any => {
  const w = Math.ceil(width * res), h = Math.ceil(height * res);
  const img: Img = { w, h, px: new Int32Array(w * h).fill(-1) };
  const g: any = {
    rect(x: number, y: number, rw: number, rh: number) {
      return { fill(c: number) {
        for (let yy = Math.round(y * res); yy < Math.round((y + rh) * res); yy++) for (let xx = Math.round(x * res); xx < Math.round((x + rw) * res); xx++) if (xx >= 0 && yy >= 0 && xx < w && yy < h) img.px[yy * w + xx] = c;
        return g;
      } };
    },
    ellipse() { return { fill() { return g; } }; },
    circle() { return { fill() { return g; } }; },
  };
  paint(g);
  last = img;
  return img;
};
const registry = new CropRegistry([...DEFAULT_CROPS]);
const visual = registry.get(id)!.visual!;
new TreeTextureFactory(draw as any, RenderConfig as any).createTree(visual, (key: string, tex: any) => textures.set(key, tex));
const keys = keysArg ? keysArg.split(',') : [...textures.keys()];
console.log([...textures.keys()].join('\n'));
const picks = keys.map((k) => [k, textures.get(k)!] as const).filter(([, t]) => t);
const gap = 8;
const W = picks.reduce((s, [, t]) => s + t.w + gap, gap);
const H = Math.max(...picks.map(([, t]) => t.h)) + gap * 2;
const canvas = new Int32Array(W * H).fill(0xbfe3a0);
let ox = gap;
for (const [, t] of picks) {
  for (let y = 0; y < t.h; y++) for (let x = 0; x < t.w; x++) { const c = t.px[y * t.w + x]; if (c >= 0) canvas[(H - gap - t.h + y) * W + ox + x] = c; }
  ox += t.w + gap;
}
const SW = W * scaleUp, SH = H * scaleUp;
const raw = Buffer.alloc(SH * (SW * 4 + 1));
for (let y = 0; y < SH; y++) { raw[y * (SW * 4 + 1)] = 0; for (let x = 0; x < SW; x++) { const c = canvas[Math.floor(y / scaleUp) * W + Math.floor(x / scaleUp)]; raw.writeUInt32BE(((c & 0xffffff) * 256 + 255) >>> 0, y * (SW * 4 + 1) + 1 + x * 4); } }
const crcT = Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0; });
const chunk = (type: string, data: Buffer) => { const body = Buffer.concat([Buffer.from(type), data]); const o = Buffer.alloc(body.length + 8); o.writeUInt32BE(data.length, 0); body.copy(o, 4); let c = 0xffffffff; for (const b of body) c = crcT[(c ^ b) & 255] ^ (c >>> 8); o.writeUInt32BE((c ^ 0xffffffff) >>> 0, body.length + 4); return o; };
const head = Buffer.alloc(13); head.writeUInt32BE(SW, 0); head.writeUInt32BE(SH, 4); head.set([8, 6, 0, 0, 0], 8);
writeFileSync(out + '.png', Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), chunk('IHDR', head), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]));
