// Erzeugt icons/icon.svg und PNG-Symbole ohne Fremdpakete: node tools/make-icons.mjs
// Motiv: fünf Finger einer erhobenen Hand als Balken in den fünf Wertungsfarben.
import { writeFileSync, mkdirSync } from 'node:fs';
import { deflateSync } from 'node:zlib';

const BG = '#24433d';
const COLORS = ['#3f7fb5', '#8cbbdc', '#f2f6f4', '#e0973a', '#93365c'];
// x, y-oben, Breite, Höhe im 512er-Raster (Daumen rechts tiefer)
const W = 58, GAP = 14, X0 = (512 - (5 * W + 4 * GAP)) / 2, BASE = 404;
const HEIGHTS = [196, 256, 280, 244, 150];
const bars = HEIGHTS.map((hgt, i) => ({ x: X0 + i * (W + GAP), y: BASE - hgt, w: W, h: hgt, r: W / 2, c: COLORS[i] }));

function svg({ maskable = false } = {}) {
  const s = maskable ? 0.78 : 1;
  const off = (512 - 512 * s) / 2;
  const g = bars.map((b) => `<rect x="${b.x}" y="${b.y}" width="${b.w}" height="${b.h}" rx="${b.r}" fill="${b.c}"/>`).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">${maskable ? `<rect width="512" height="512" fill="${BG}"/>` : `<rect width="512" height="512" rx="116" fill="${BG}"/>`}<g transform="translate(${off} ${off}) scale(${s})">${g}</g></svg>`;
}

const hex = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
function inRRect(px, py, x, y, w, h, r) {
  if (px < x || px > x + w || py < y || py > y + h) return false;
  const cx = Math.min(Math.max(px, x + r), x + w - r);
  const cy = Math.min(Math.max(py, y + r), y + h - r);
  return (px - cx) ** 2 + (py - cy) ** 2 <= r * r;
}

function png(size, { maskable = false } = {}) {
  const ss = 4;
  const s = maskable ? 0.78 : 1;
  const off = (512 - 512 * s) / 2;
  const k = 512 / size;
  const raw = Buffer.alloc((size * 4 + 1) * size);
  const bg = hex(BG);
  for (let y = 0; y < size; y++) {
    raw[y * (size * 4 + 1)] = 0;
    for (let x = 0; x < size; x++) {
      let r = 0, g = 0, b = 0, a = 0;
      for (let sy = 0; sy < ss; sy++) for (let sx = 0; sx < ss; sx++) {
        const px = (x + (sx + 0.5) / ss) * k, py = (y + (sy + 0.5) / ss) * k;
        const inBg = maskable || inRRect(px, py, 0, 0, 512, 512, 116);
        if (!inBg) continue;
        let col = bg;
        const qx = (px - off) / s, qy = (py - off) / s;
        for (const bar of bars) if (inRRect(qx, qy, bar.x, bar.y, bar.w, bar.h, bar.r)) { col = hex(bar.c); break; }
        r += col[0]; g += col[1]; b += col[2]; a += 255;
      }
      const n = ss * ss, i = y * (size * 4 + 1) + 1 + x * 4;
      const cov = a / 255;
      raw[i] = cov ? Math.round(r / cov) : 0; raw[i + 1] = cov ? Math.round(g / cov) : 0; raw[i + 2] = cov ? Math.round(b / cov) : 0; raw[i + 3] = Math.round(a / n);
    }
  }
  const crcTable = Array.from({ length: 256 }, (_, n) => { let c = n; for (let j = 0; j < 8; j++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
  const crc = (buf) => { let c = 0xffffffff; for (const v of buf) c = crcTable[(c ^ v) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  const chunk = (type, data) => {
    const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
    const td = Buffer.concat([Buffer.from(type), data]);
    const c = Buffer.alloc(4); c.writeUInt32BE(crc(td));
    return Buffer.concat([len, td, c]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4); ihdr[8] = 8; ihdr[9] = 6;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}

const dir = new URL('../icons/', import.meta.url);
mkdirSync(dir, { recursive: true });
writeFileSync(new URL('icon.svg', dir), svg());
writeFileSync(new URL('icon-180.png', dir), png(180, { maskable: true }));
writeFileSync(new URL('icon-192.png', dir), png(192));
writeFileSync(new URL('icon-512.png', dir), png(512));
writeFileSync(new URL('icon-maskable-512.png', dir), png(512, { maskable: true }));
console.log('Symbole erzeugt');
