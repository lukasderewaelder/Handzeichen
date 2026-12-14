// Erzeugt icons/icon.svg und PNG-Symbole ohne Fremdpakete: node tools/make-icons.mjs
import { writeFileSync, mkdirSync } from 'node:fs';
import { deflateSync } from 'node:zlib';
// Motiv: der Bewertungsring der App. Fünf Sektoren in den Wertungsfarben (oben ++ bis unten −−),
// drei graue für fehlt, Marker und Joker, in der Mitte das helle Pult.
const BG = '#1f2c38';
const SECTORS = ['#1f3fa6', '#5a82e0', '#8b9089', '#e39b25', '#b42318', '#3c4c5a', '#3c4c5a', '#3c4c5a'];
const CX = 256, CY = 256, R0 = 92, R1 = 196, GAP = 9, CENTER = '#f4f1e6';

const toXY = (deg, r) => [CX + Math.sin((deg * Math.PI) / 180) * r, CY - Math.cos((deg * Math.PI) / 180) * r];
function sectorPath(i) {
  const a0 = i * 45 - 22.5, a1 = a0 + 45;
  const d0 = (GAP / 2 / R0) * (180 / Math.PI), d1 = (GAP / 2 / R1) * (180 / Math.PI);
  const [x1, y1] = toXY(a0 + d1, R1), [x2, y2] = toXY(a1 - d1, R1);
  const [x3, y3] = toXY(a1 - d0, R0 + GAP / 2), [x4, y4] = toXY(a0 + d0, R0 + GAP / 2);
  const f = (n) => n.toFixed(2);
  return `M${f(x1)} ${f(y1)}A${R1} ${R1} 0 0 1 ${f(x2)} ${f(y2)}L${f(x3)} ${f(y3)}A${R0 + GAP / 2} ${R0 + GAP / 2} 0 0 0 ${f(x4)} ${f(y4)}Z`;
}

// Farbe an einem Punkt im 512er-Raster oder null (Hintergrund)
function paint(x, y) {
  const dx = x - CX, dy = y - CY, r = Math.hypot(dx, dy);
  if (r <= R0 - GAP / 2) return CENTER;
  if (r < R0 + GAP / 2 || r > R1) return null;
  const ang = ((Math.atan2(dx, -dy) * 180) / Math.PI + 360 + 22.5) % 360;
  const i = Math.floor(ang / 45);
  const edge = Math.min(ang - i * 45, (i + 1) * 45 - ang);
  if ((edge * Math.PI / 180) * r < GAP / 2) return null;
  return SECTORS[i];
}

function svg({ maskable = false } = {}) {
  const s = maskable ? 0.8 : 1;
  const off = (512 - 512 * s) / 2;
  const g = SECTORS.map((c, i) => `<path d="${sectorPath(i)}" fill="${c}"/>`).join('') + `<circle cx="${CX}" cy="${CY}" r="${R0 - GAP / 2}" fill="${CENTER}"/>`;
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
  const s = maskable ? 0.8 : 1;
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
        const qx = (px - off) / s, qy = (py - off) / s;
        const hit = paint(qx, qy);
        const col = hit ? hex(hit) : bg;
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
