// Yarn color presets, chart symbols, WCAG contrast, and perceptual CIELAB helpers

export const COLOR_SYMBOLS = [
  ' ', '●', '▲', '■', '◆', '★', '✦', '✚', '◈', '⬟', '◎', '▽', '▤', '◩', '⬡', '✛',
];

export const YARN_PRESETS = [
  { name: 'Oatmeal',    hex: '#F6F0E6' },
  { name: 'Warm Cream', hex: '#EFE5D1' },
  { name: 'Sandstone',  hex: '#D7C4A8' },
  { name: 'Terracotta', hex: '#C65B3F' },
  { name: 'Rust Clay',  hex: '#9E3E28' },
  { name: 'Blush Rose', hex: '#E6A89B' },
  { name: 'Dusty Plum', hex: '#7D4B63' },
  { name: 'Mustard',    hex: '#D59B38' },
  { name: 'Honey Gold', hex: '#E7C168' },
  { name: 'Sage Leaf',  hex: '#6E8F76' },
  { name: 'Forest Pine',hex: '#345443' },
  { name: 'Eucalyptus', hex: '#9EB8A8' },
  { name: 'Denim Blue', hex: '#4B6B8A' },
  { name: 'Sky Mist',   hex: '#9FBAD1' },
  { name: 'Midnight',   hex: '#22314A' },
  { name: 'Espresso',   hex: '#3A2B24' },
  { name: 'Charcoal',   hex: '#2D2C2B' },
  { name: 'Soft White', hex: '#FFFFFF' },
];

export function normalizeHex(hex) {
  if (typeof hex !== 'string') return '#CCCCCC';
  let h = hex.trim().replace(/^#/, '');
  if (h.length === 3) h = h.split('').map(c => c + c).join('');
  if (!/^[0-9a-fA-F]{6}$/.test(h)) return '#CCCCCC';
  return '#' + h.toUpperCase();
}

export function hexToRgb(hex) {
  const h = normalizeHex(hex).slice(1);
  return [
    parseInt(h.slice(0, 2), 16),
    parseInt(h.slice(2, 4), 16),
    parseInt(h.slice(4, 6), 16),
  ];
}

export function rgbToHex(r, g, b) {
  const clamp = (v) => Math.max(0, Math.min(255, Math.round(v)));
  return (
    '#' +
    clamp(r).toString(16).padStart(2, '0') +
    clamp(g).toString(16).padStart(2, '0') +
    clamp(b).toString(16).padStart(2, '0')
  ).toUpperCase();
}

export function relativeLuminance(hex) {
  const [r, g, b] = hexToRgb(hex).map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrastInk(hex) {
  return relativeLuminance(hex) > 0.34 ? '#1E1A17' : '#FAF8F5';
}

export function contrastGrid(hex) {
  return relativeLuminance(hex) > 0.34 ? 'rgba(30,26,23,0.16)' : 'rgba(255,255,255,0.22)';
}

// Convert sRGB [0..255] to CIE L*a*b* (D65) for perceptually uniform quantization
export function rgbToLab(r, g, b) {
  let sr = r / 255, sg = g / 255, sb = b / 255;
  sr = sr > 0.04045 ? Math.pow((sr + 0.055) / 1.055, 2.4) : sr / 12.92;
  sg = sg > 0.04045 ? Math.pow((sg + 0.055) / 1.055, 2.4) : sg / 12.92;
  sb = sb > 0.04045 ? Math.pow((sb + 0.055) / 1.055, 2.4) : sb / 12.92;

  const x = (sr * 0.4124564 + sg * 0.3575761 + sb * 0.1804375) / 0.95047;
  const y = (sr * 0.2126729 + sg * 0.7151522 + sb * 0.0721750) / 1.0;
  const z = (sr * 0.0193339 + sg * 0.1191920 + sb * 0.9503041) / 1.08883;

  const f = (t) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  const fx = f(x), fy = f(y), fz = f(z);
  return [116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)];
}

export function labDistSq(a, b) {
  const dl = a[0] - b[0];
  const da = a[1] - b[1];
  const db = a[2] - b[2];
  return dl * dl + da * da + db * db;
}

const PRESET_LABS = YARN_PRESETS.map((p) => {
  const [r, g, b] = hexToRgb(p.hex);
  return { ...p, lab: rgbToLab(r, g, b) };
});

export function guessYarnName(hex, usedNames = new Set()) {
  const [r, g, b] = hexToRgb(hex);
  const lab = rgbToLab(r, g, b);
  let best = PRESET_LABS[0];
  let bestD = Infinity;
  for (const p of PRESET_LABS) {
    const d = labDistSq(lab, p.lab);
    if (d < bestD) {
      bestD = d;
      best = p;
    }
  }
  let name = best.name;
  if (usedNames.has(name)) {
    let n = 2;
    while (usedNames.has(`${name} ${n}`)) n++;
    name = `${name} ${n}`;
  }
  return name;
}

export function nextAvailableSymbol(palette) {
  const used = new Set(palette.map((c) => c.symbol));
  for (let i = 1; i < COLOR_SYMBOLS.length; i++) {
    if (!used.has(COLOR_SYMBOLS[i])) return COLOR_SYMBOLS[i];
  }
  const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  for (const ch of letters) {
    if (!used.has(ch)) return ch;
  }
  return String(palette.length);
}

export function makeShortCode(name, index, existing = new Set()) {
  const words = (name || 'C').trim().toUpperCase().replace(/[^A-Z0-9 ]/g, '').split(/\s+/).filter(Boolean);
  let code = words.length >= 2
    ? (words[0][0] + words[1][0])
    : (words[0] || 'C').slice(0, 2);
  if (!code) code = `C${index + 1}`;
  if (existing.has(code)) {
    let n = 2;
    while (existing.has(`${code[0]}${n}`)) n++;
    code = `${code[0]}${n}`;
  }
  return code;
}
