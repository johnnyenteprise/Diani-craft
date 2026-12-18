// Crochet stitch catalog (CYC-inspired symbols) for Canvas 2D and SVG export

export const STITCHES = [
  { code: 'SC',  name: 'Single Crochet',      short: 'sc',  yardsPerSt: 0.022, desc: 'Dense square-ish stitch ideal for tapestry & graphgans' },
  { code: 'HDC', name: 'Half Double Crochet', short: 'hdc', yardsPerSt: 0.032, desc: 'Soft mid-height stitch' },
  { code: 'DC',  name: 'Double Crochet',      short: 'dc',  yardsPerSt: 0.042, desc: 'Tall classic stitch for filet & blankets' },
  { code: 'TR',  name: 'Treble Crochet',      short: 'tr',  yardsPerSt: 0.056, desc: 'Extra-tall open stitch' },
  { code: 'CH',  name: 'Chain',               short: 'ch',  yardsPerSt: 0.012, desc: 'Open oval chain space' },
  { code: 'SL',  name: 'Slip Stitch',         short: 'sl st', yardsPerSt: 0.011, desc: 'Tight flat joining stitch' },
  { code: 'INC', name: 'Increase (2 sc)',     short: 'inc', yardsPerSt: 0.044, desc: 'Two stitches worked into one' },
  { code: 'DEC', name: 'Decrease (sc2tog)',   short: 'dec', yardsPerSt: 0.028, desc: 'Two stitches combined into one' },
];

export const STITCH_BY_CODE = Object.fromEntries(STITCHES.map((s, i) => [s.code, { ...s, index: i }]));
export const STITCH_CODES = STITCHES.map(s => s.code);

export const GAUGE_PRESETS = [
  { id: 'square', label: '1 : 1 Square (Graphgan)', ratio: 1.0 },
  { id: 'sc',     label: '1 : 0.90 SC (Standard)',  ratio: 0.9 },
  { id: 'hdc',    label: '1 : 1.25 HDC (Medium)',   ratio: 1.25 },
  { id: 'dc',     label: '1 : 1.65 DC (Tall)',      ratio: 1.65 },
];

export const CRAFT_TYPES = [
  { id: 'tapestry', label: 'Tapestry / Graphgan' },
  { id: 'standard', label: 'Standard Stitch Chart' },
  { id: 'filet',    label: 'Filet Crochet' },
  { id: 'mosaic',   label: 'Overlay Mosaic' },
  { id: 'c2c',      label: 'Corner-to-Corner (Visual)' },
];

/**
 * Draw a crisp CYC crochet symbol centered inside (x, y, w, h) on a CanvasRenderingContext2D.
 */
export function drawStitchCanvas(ctx, code, x, y, w, h, color) {
  const cx = x + w / 2;
  const cy = y + h / 2;
  const padX = w * 0.24;
  const padY = h * 0.2;
  const rx = Math.max(1.5, w / 2 - padX);
  const ry = Math.max(1.5, h / 2 - padY);
  const r = Math.min(rx, ry);
  const lw = Math.max(1, Math.min(w, h) * 0.095);

  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = lw;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  switch (code) {
    case 'SC': {
      // Cross (X) — universally recognized single crochet chart symbol
      const d = r * 0.88;
      ctx.beginPath();
      ctx.moveTo(cx - d, cy - d);
      ctx.lineTo(cx + d, cy + d);
      ctx.moveTo(cx + d, cy - d);
      ctx.lineTo(cx - d, cy + d);
      ctx.stroke();
      break;
    }
    case 'HDC': {
      // T shape
      const topY = cy - ry * 0.92;
      const botY = cy + ry * 0.92;
      const bar = rx * 0.85;
      ctx.beginPath();
      ctx.moveTo(cx - bar, topY);
      ctx.lineTo(cx + bar, topY);
      ctx.moveTo(cx, topY);
      ctx.lineTo(cx, botY);
      ctx.stroke();
      break;
    }
    case 'DC': {
      // T with one diagonal crossbar
      const topY = cy - ry * 0.95;
      const botY = cy + ry * 0.95;
      const bar = rx * 0.85;
      const slash = rx * 0.65;
      ctx.beginPath();
      ctx.moveTo(cx - bar, topY);
      ctx.lineTo(cx + bar, topY);
      ctx.moveTo(cx, topY);
      ctx.lineTo(cx, botY);
      ctx.moveTo(cx - slash, cy + ry * 0.14);
      ctx.lineTo(cx + slash, cy - ry * 0.18);
      ctx.stroke();
      break;
    }
    case 'TR': {
      // T with two diagonal crossbars
      const topY = cy - ry * 0.95;
      const botY = cy + ry * 0.95;
      const bar = rx * 0.85;
      const slash = rx * 0.65;
      ctx.beginPath();
      ctx.moveTo(cx - bar, topY);
      ctx.lineTo(cx + bar, topY);
      ctx.moveTo(cx, topY);
      ctx.lineTo(cx, botY);
      ctx.moveTo(cx - slash, cy - ry * 0.08);
      ctx.lineTo(cx + slash, cy - ry * 0.34);
      ctx.moveTo(cx - slash, cy + ry * 0.32);
      ctx.lineTo(cx + slash, cy + ry * 0.06);
      ctx.stroke();
      break;
    }
    case 'CH': {
      // Open oval
      ctx.beginPath();
      ctx.ellipse(cx, cy, Math.max(1.2, rx * 0.9), Math.max(1.0, r * 0.56), 0, 0, Math.PI * 2);
      ctx.stroke();
      break;
    }
    case 'SL': {
      // Solid dot
      ctx.beginPath();
      ctx.arc(cx, cy, Math.max(1.4, r * 0.42), 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'INC': {
      // V shape
      ctx.beginPath();
      ctx.moveTo(cx - rx * 0.85, cy - ry * 0.82);
      ctx.lineTo(cx, cy + ry * 0.82);
      ctx.lineTo(cx + rx * 0.85, cy - ry * 0.82);
      ctx.stroke();
      break;
    }
    case 'DEC': {
      // Inverted V shape
      ctx.beginPath();
      ctx.moveTo(cx - rx * 0.85, cy + ry * 0.82);
      ctx.lineTo(cx, cy - ry * 0.82);
      ctx.lineTo(cx + rx * 0.85, cy + ry * 0.82);
      ctx.stroke();
      break;
    }
    default:
      break;
  }

  ctx.restore();
}

/**
 * Return SVG markup for a CYC crochet symbol inside (x, y, w, h).
 */
export function stitchToSvg(code, x, y, w, h, color) {
  const f = (n) => Number(n.toFixed(2));
  const cx = x + w / 2;
  const cy = y + h / 2;
  const rx = Math.max(1.5, w * 0.26);
  const ry = Math.max(1.5, h * 0.3);
  const r = Math.min(rx, ry);
  const lw = f(Math.max(1, Math.min(w, h) * 0.095));
  const attrs = `fill="none" stroke="${color}" stroke-width="${lw}" stroke-linecap="round" stroke-linejoin="round"`;

  switch (code) {
    case 'SC': {
      const d = r * 0.88;
      return `<path d="M${f(cx - d)} ${f(cy - d)}L${f(cx + d)} ${f(cy + d)}M${f(cx + d)} ${f(cy - d)}L${f(cx - d)} ${f(cy + d)}" ${attrs}/>`;
    }
    case 'HDC': {
      const t = cy - ry * 0.92, b = cy + ry * 0.92, bar = rx * 0.85;
      return `<path d="M${f(cx - bar)} ${f(t)}H${f(cx + bar)}M${f(cx)} ${f(t)}V${f(b)}" ${attrs}/>`;
    }
    case 'DC': {
      const t = cy - ry * 0.95, b = cy + ry * 0.95, bar = rx * 0.85, s = rx * 0.65;
      return `<path d="M${f(cx - bar)} ${f(t)}H${f(cx + bar)}M${f(cx)} ${f(t)}V${f(b)}M${f(cx - s)} ${f(cy + ry * 0.14)}L${f(cx + s)} ${f(cy - ry * 0.18)}" ${attrs}/>`;
    }
    case 'TR': {
      const t = cy - ry * 0.95, b = cy + ry * 0.95, bar = rx * 0.85, s = rx * 0.65;
      return `<path d="M${f(cx - bar)} ${f(t)}H${f(cx + bar)}M${f(cx)} ${f(t)}V${f(b)}M${f(cx - s)} ${f(cy - ry * 0.08)}L${f(cx + s)} ${f(cy - ry * 0.34)}M${f(cx - s)} ${f(cy + ry * 0.32)}L${f(cx + s)} ${f(cy + ry * 0.06)}" ${attrs}/>`;
    }
    case 'CH':
      return `<ellipse cx="${f(cx)}" cy="${f(cy)}" rx="${f(rx * 0.9)}" ry="${f(r * 0.56)}" ${attrs}/>`;
    case 'SL':
      return `<circle cx="${f(cx)}" cy="${f(cy)}" r="${f(r * 0.42)}" fill="${color}"/>`;
    case 'INC':
      return `<path d="M${f(cx - rx * 0.85)} ${f(cy - ry * 0.82)}L${f(cx)} ${f(cy + ry * 0.82)}L${f(cx + rx * 0.85)} ${f(cy - ry * 0.82)}" ${attrs}/>`;
    case 'DEC':
      return `<path d="M${f(cx - rx * 0.85)} ${f(cy + ry * 0.82)}L${f(cx)} ${f(cy - ry * 0.82)}L${f(cx + rx * 0.85)} ${f(cy + ry * 0.82)}" ${attrs}/>`;
    default:
      return '';
  }
}

export function stitchIconSvg(code, size = 18) {
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" aria-hidden="true">${stitchToSvg(code, 1, 1, 22, 22, 'currentColor')}</svg>`;
}
