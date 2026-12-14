// Kleiner PDF-Schreiber ohne Fremdbibliothek: Helvetica, Linien, Flächen, Text.
// Koordinaten in Punkt (1/72 Zoll), Ursprung oben links.

const W_REG = [278,278,355,556,556,889,667,191,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,278,278,584,584,584,556,1015,667,667,722,722,667,611,778,722,278,500,667,556,833,722,778,667,778,722,667,611,722,667,944,667,667,611,278,278,278,469,556,333,556,556,500,556,556,278,556,556,222,222,500,222,833,556,556,556,556,333,500,278,556,500,722,500,500,500,334,260,334,584];
const W_BOLD = [278,333,474,556,556,889,722,238,333,333,389,584,278,333,278,278,556,556,556,556,556,556,556,556,556,556,333,333,584,584,584,611,975,722,722,722,722,667,611,778,722,278,556,722,611,833,722,778,667,778,722,667,611,722,667,944,667,667,611,333,278,333,584,556,333,556,611,556,611,556,333,611,611,278,278,556,278,889,611,611,611,611,389,556,333,611,556,778,556,556,500,389,280,389,584];

// Zeichen außerhalb von ASCII → WinAnsi-Code und Breite wie Grundbuchstabe
const EXTRA = {
  'ä': [0xe4, 'a'], 'ö': [0xf6, 'o'], 'ü': [0xfc, 'u'], 'Ä': [0xc4, 'A'], 'Ö': [0xd6, 'O'], 'Ü': [0xdc, 'U'],
  'ß': [0xdf, 611], 'é': [0xe9, 'e'], 'è': [0xe8, 'e'], 'á': [0xe1, 'a'], 'à': [0xe0, 'a'], 'ç': [0xe7, 'c'],
  'ñ': [0xf1, 'n'], 'ó': [0xf3, 'o'], 'ú': [0xfa, 'u'], 'í': [0xed, 'i'], 'É': [0xc9, 'E'], 'Ø': [0xd8, 778],
  'ø': [0xf8, 611], '–': [0x96, 556], '—': [0x97, 1000], '„': [0x84, 333], '“': [0x93, 333], '”': [0x94, 333],
  '‚': [0x82, 222], '‘': [0x91, 222], '’': [0x92, 222], '•': [0x95, 350], '·': [0xb7, 278], '°': [0xb0, 400],
  '€': [0x80, 556], '×': [0xd7, 584], '…': [0x85, 1000], '½': [0xbd, 834], 'ë': [0xeb, 'e'], 'ï': [0xef, 'i'],
  'â': [0xe2, 'a'], 'ê': [0xea, 'e'], 'ô': [0xf4, 'o'], 'û': [0xfb, 'u'], 'å': [0xe5, 'a'], 'Å': [0xc5, 'A'],
};
const SUBST = { '−': '-', '○': 'o', '★': '*', '→': '->', '≥': '>=', '≤': '<=', 'ğ': 'g', 'ş': 's', 'ı': 'i', 'İ': 'I', 'ć': 'c', 'č': 'c', 'š': 's', 'ž': 'z', 'ł': 'l', 'Ł': 'L', 'ś': 's', 'Ş': 'S', 'Ç': 'C', 'ń': 'n', 'ę': 'e', 'ą': 'a', 'ő': 'o', 'ű': 'u', 'ř': 'r' };

function glyph(ch) {
  if (SUBST[ch]) return [...SUBST[ch]].map(glyph).flat();
  const c = ch.charCodeAt(0);
  if (c >= 32 && c <= 126) return [[c, c]];
  const x = EXTRA[ch];
  if (x) return [[x[0], typeof x[1] === 'number' ? -x[1] : x[1].charCodeAt(0)]];
  return [[63, 63]]; // ?
}

export function textWidth(str, size, bold = false) {
  const tbl = bold ? W_BOLD : W_REG;
  let w = 0;
  for (const ch of String(str)) {
    for (const [, wc] of glyph(ch)) w += wc < 0 ? -wc : (tbl[wc - 32] ?? 556);
  }
  return (w * size) / 1000;
}

function encode(str) {
  let out = '';
  for (const ch of String(str)) {
    for (const [code] of glyph(ch)) {
      const c = String.fromCharCode(code);
      out += c === '(' || c === ')' || c === '\\' ? '\\' + c : c;
    }
  }
  return out;
}

const rgb = (hex) => {
  const h = hex.replace('#', '');
  return [0, 2, 4].map((i) => (parseInt(h.slice(i, i + 2), 16) / 255).toFixed(3)).join(' ');
};
const n = (x) => (Math.round(x * 100) / 100).toString();

export class PdfDoc {
  constructor({ landscape = false, title = 'Bericht' } = {}) {
    this.w = landscape ? 841.89 : 595.28;
    this.h = landscape ? 595.28 : 841.89;
    this.title = title;
    this.pages = [];
    this.addPage();
  }

  addPage() {
    this.ops = [];
    this.pages.push(this.ops);
    return this;
  }

  text(x, y, str, { size = 10, bold = false, color = '#18212e', align = 'left', maxWidth = null } = {}) {
    let s = String(str ?? '');
    if (maxWidth) s = this.fit(s, maxWidth, size, bold);
    let dx = 0;
    if (align !== 'left') {
      const tw = textWidth(s, size, bold);
      dx = align === 'right' ? -tw : -tw / 2;
    }
    this.ops.push(`BT /${bold ? 'F2' : 'F1'} ${n(size)} Tf ${rgb(color)} rg ${n(x + dx)} ${n(this.h - y)} Td (${encode(s)}) Tj ET`);
    return this;
  }

  /** Text mit Zeilenumbruch; gibt die neue y-Position zurück */
  para(x, y, str, width, { size = 10, bold = false, color = '#18212e', lead = 1.35 } = {}) {
    const lines = this.wrap(str, width, size, bold);
    for (const l of lines) { this.text(x, y, l, { size, bold, color }); y += size * lead; }
    return y;
  }

  wrap(str, width, size, bold = false) {
    const out = [];
    for (const parLine of String(str ?? '').split('\n')) {
      let line = '';
      for (const word of parLine.split(/\s+/)) {
        const t = line ? `${line} ${word}` : word;
        if (textWidth(t, size, bold) <= width || !line) line = t;
        else { out.push(line); line = word; }
      }
      out.push(line);
    }
    return out;
  }

  fit(s, maxWidth, size, bold) {
    if (textWidth(s, size, bold) <= maxWidth) return s;
    while (s.length > 1 && textWidth(s + '…', size, bold) > maxWidth) s = s.slice(0, -1);
    return s + '…';
  }

  rect(x, y, w, h, { fill = null, stroke = null, width = 0.5 } = {}) {
    const parts = [];
    if (fill) parts.push(`${rgb(fill)} rg`);
    if (stroke) parts.push(`${rgb(stroke)} RG ${n(width)} w`);
    parts.push(`${n(x)} ${n(this.h - y - h)} ${n(w)} ${n(h)} re ${fill && stroke ? 'B' : fill ? 'f' : 'S'}`);
    this.ops.push(parts.join(' '));
    return this;
  }

  line(x1, y1, x2, y2, { color = '#c9d0d9', width = 0.5, dash = null } = {}) {
    this.ops.push(`${rgb(color)} RG ${n(width)} w ${dash ? `[${dash.join(' ')}] 0 d` : '[] 0 d'} ${n(x1)} ${n(this.h - y1)} m ${n(x2)} ${n(this.h - y2)} l S [] 0 d`);
    return this;
  }

  polyline(points, { color = '#18212e', width = 1.2 } = {}) {
    if (points.length < 2) return this;
    const [first, ...rest] = points;
    this.ops.push(`${rgb(color)} RG ${n(width)} w 1 J 1 j ${n(first[0])} ${n(this.h - first[1])} m ${rest.map(([x, y]) => `${n(x)} ${n(this.h - y)} l`).join(' ')} S`);
    return this;
  }

  circle(cx, cy, r, { fill = '#18212e' } = {}) {
    const k = 0.5523 * r, y = this.h - cy;
    this.ops.push(`${rgb(fill)} rg ${n(cx + r)} ${n(y)} m ${n(cx + r)} ${n(y + k)} ${n(cx + k)} ${n(y + r)} ${n(cx)} ${n(y + r)} c ${n(cx - k)} ${n(y + r)} ${n(cx - r)} ${n(y + k)} ${n(cx - r)} ${n(y)} c ${n(cx - r)} ${n(y - k)} ${n(cx - k)} ${n(y - r)} ${n(cx)} ${n(y - r)} c ${n(cx + k)} ${n(y - r)} ${n(cx + r)} ${n(y - k)} ${n(cx + r)} ${n(y)} c f`);
    return this;
  }

  /** PDF als Bytes */
  bytes() {
    const objs = [];
    const add = (s) => { objs.push(s); return objs.length; };
    const catalog = add(null);
    const pagesId = add(null);
    const f1 = add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
    const f2 = add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>');
    const kids = [];
    for (const ops of this.pages) {
      const content = ops.join('\n');
      const cid = add(`<< /Length ${content.length} >>\nstream\n${content}\nendstream`);
      kids.push(add(`<< /Type /Page /Parent ${pagesId} 0 R /MediaBox [0 0 ${n(this.w)} ${n(this.h)}] /Resources << /Font << /F1 ${f1} 0 R /F2 ${f2} 0 R >> >> /Contents ${cid} 0 R >>`));
    }
    objs[catalog - 1] = `<< /Type /Catalog /Pages ${pagesId} 0 R >>`;
    objs[pagesId - 1] = `<< /Type /Pages /Kids [${kids.map((k) => `${k} 0 R`).join(' ')}] /Count ${kids.length} >>`;
    const info = add(`<< /Title (${encode(this.title)}) /Producer (Handzeichen) >>`);
    let out = '%PDF-1.4\n%\xe2\xe3\xcf\xd3\n';
    const offs = [];
    objs.forEach((o, i) => { offs.push(out.length); out += `${i + 1} 0 obj\n${o}\nendobj\n`; });
    const xref = out.length;
    out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n`;
    for (const o of offs) out += `${String(o).padStart(10, '0')} 00000 n \n`;
    out += `trailer\n<< /Size ${objs.length + 1} /Root ${catalog} 0 R /Info ${info} 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
    const bytes = new Uint8Array(out.length);
    for (let i = 0; i < out.length; i++) bytes[i] = out.charCodeAt(i) & 0xff;
    return bytes;
  }
}
