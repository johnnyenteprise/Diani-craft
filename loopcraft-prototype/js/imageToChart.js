// Client-side Image -> Crochet Chart converter
// Uses perceptual CIELAB K-Means++ quantization (deterministic) + optional Floyd-Steinberg dithering.

import { rgbToHex, rgbToLab, labDistSq, guessYarnName, COLOR_SYMBOLS } from './palette.js';

/**
 * Convert an HTMLImageElement / HTMLCanvasElement into a quantized crochet chart palette + colorGrid.
 */
export function convertImageToChart(source, opts = {}) {
  const {
    targetWidth = 32,
    targetHeight = 32,
    maxColors = 6,
    brightness = 0, // -40..40
    contrast = 0,   // -40..40
    dither = false,
  } = opts;

  const w = Math.max(4, Math.min(120, Math.round(targetWidth)));
  const h = Math.max(4, Math.min(120, Math.round(targetHeight)));
  const k = Math.max(2, Math.min(14, Math.round(maxColors)));

  // Downsample using smooth offscreen canvas
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.fillStyle = '#F6F0E6';
  ctx.fillRect(0, 0, w, h);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(source, 0, 0, w, h);

  const imgData = ctx.getImageData(0, 0, w, h);
  const data = imgData.data;
  const n = w * h;

  const pixelsRgb = new Float32Array(n * 3);
  const pixelsLab = new Array(n);
  const cFactor = (259 * (contrast * 2 + 255)) / (255 * (259 - contrast * 2));
  const bOffset = brightness * 1.6;
  const clamp = (v) => (v < 0 ? 0 : v > 255 ? 255 : v);

  for (let i = 0; i < n; i++) {
    const o = i * 4;
    const r = clamp(cFactor * (data[o] - 128) + 128 + bOffset);
    const g = clamp(cFactor * (data[o + 1] - 128) + 128 + bOffset);
    const b = clamp(cFactor * (data[o + 2] - 128) + 128 + bOffset);
    pixelsRgb[i * 3] = r;
    pixelsRgb[i * 3 + 1] = g;
    pixelsRgb[i * 3 + 2] = b;
    pixelsLab[i] = rgbToLab(r, g, b);
  }

  // Seeded D²-weighted K-Means++ initialization (deterministic; avoids 1px outlier traps)
  let seed = 0x5f3759df ^ (w * 31) ^ (h * 131) ^ k;
  const rand = () => {
    seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  const centroidsLab = [];
  centroidsLab.push(pixelsLab[Math.floor(rand() * n)].slice());

  const minDistSq = new Float64Array(n);
  minDistSq.fill(Infinity);

  for (let c = 1; c < k; c++) {
    const last = centroidsLab[c - 1];
    let totalW = 0;
    for (let i = 0; i < n; i++) {
      const d = labDistSq(pixelsLab[i], last);
      if (d < minDistSq[i]) minDistSq[i] = d;
      totalW += minDistSq[i];
    }
    if (totalW <= 1) break; // fewer unique colors than k
    let target = rand() * totalW;
    let chosen = n - 1;
    for (let i = 0; i < n; i++) {
      target -= minDistSq[i];
      if (target <= 0) { chosen = i; break; }
    }
    centroidsLab.push(pixelsLab[chosen].slice());
  }

  const numC = centroidsLab.length;
  const assign = new Int32Array(n);

  // Lloyd iterations (12 is plenty for crisp crochet palettes)
  for (let iter = 0; iter < 12; iter++) {
    let changed = 0;
    for (let i = 0; i < n; i++) {
      const pl = pixelsLab[i];
      let best = 0;
      let bd = labDistSq(pl, centroidsLab[0]);
      for (let c = 1; c < numC; c++) {
        const d = labDistSq(pl, centroidsLab[c]);
        if (d < bd) { bd = d; best = c; }
      }
      if (assign[i] !== best) {
        assign[i] = best;
        changed++;
      }
    }
    if (changed === 0 && iter > 0) break;

    const sums = Array.from({ length: numC }, () => [0, 0, 0, 0]);
    for (let i = 0; i < n; i++) {
      const c = assign[i];
      sums[c][0] += pixelsLab[i][0];
      sums[c][1] += pixelsLab[i][1];
      sums[c][2] += pixelsLab[i][2];
      sums[c][3]++;
    }
    for (let c = 0; c < numC; c++) {
      if (sums[c][3] > 0) {
        centroidsLab[c][0] = sums[c][0] / sums[c][3];
        centroidsLab[c][1] = sums[c][1] / sums[c][3];
        centroidsLab[c][2] = sums[c][2] / sums[c][3];
      }
    }
  }

  // Compute representative RGB for each cluster by averaging member sRGB pixels
  const rgbSums = Array.from({ length: numC }, () => [0, 0, 0, 0]);
  for (let i = 0; i < n; i++) {
    const c = assign[i];
    rgbSums[c][0] += pixelsRgb[i * 3];
    rgbSums[c][1] += pixelsRgb[i * 3 + 1];
    rgbSums[c][2] += pixelsRgb[i * 3 + 2];
    rgbSums[c][3]++;
  }

  const rawColors = rgbSums
    .map((s, idx) => ({
      oldIdx: idx,
      count: s[3],
      r: s[3] > 0 ? Math.round(s[0] / s[3]) : 200,
      g: s[3] > 0 ? Math.round(s[1] / s[3]) : 200,
      b: s[3] > 0 ? Math.round(s[2] / s[3]) : 200,
    }))
    .filter((c) => c.count > 0);

  // Deduplicate identical hex entries & sort by most frequent (background first)
  const merged = [];
  const oldToNew = new Array(numC).fill(0);
  rawColors.sort((a, b) => b.count - a.count);
  for (const rc of rawColors) {
    const hex = rgbToHex(rc.r, rc.g, rc.b);
    let existingIdx = merged.findIndex((m) => m.hex === hex);
    if (existingIdx === -1) {
      existingIdx = merged.length;
      merged.push({ ...rc, hex, lab: rgbToLab(rc.r, rc.g, rc.b) });
    } else {
      merged[existingIdx].count += rc.count;
    }
    oldToNew[rc.oldIdx] = existingIdx;
  }

  // Optional gentle Floyd-Steinberg dithering (strength 0.65 to avoid noisy yarn changes)
  const colorGrid = new Array(n);
  if (dither && merged.length > 1) {
    const buf = pixelsRgb.slice();
    const strength = 0.62;
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = y * w + x;
        const r = clamp(buf[i * 3]);
        const g = clamp(buf[i * 3 + 1]);
        const b = clamp(buf[i * 3 + 2]);
        const lab = rgbToLab(r, g, b);
        let best = 0, bd = labDistSq(lab, merged[0].lab);
        for (let c = 1; c < merged.length; c++) {
          const d = labDistSq(lab, merged[c].lab);
          if (d < bd) { bd = d; best = c; }
        }
        colorGrid[i] = best;
        const er = (r - merged[best].r) * strength;
        const eg = (g - merged[best].g) * strength;
        const eb = (b - merged[best].b) * strength;
        const spread = (nx, ny, wt) => {
          if (nx < 0 || nx >= w || ny < 0 || ny >= h) return;
          const j = (ny * w + nx) * 3;
          buf[j] += er * wt;
          buf[j + 1] += eg * wt;
          buf[j + 2] += eb * wt;
        };
        spread(x + 1, y, 7 / 16);
        spread(x - 1, y + 1, 3 / 16);
        spread(x, y + 1, 5 / 16);
        spread(x + 1, y + 1, 1 / 16);
      }
    }
  } else {
    for (let i = 0; i < n; i++) {
      colorGrid[i] = oldToNew[assign[i]];
    }
  }

  const usedNames = new Set();
  const palette = merged.map((m, i) => {
    const name = guessYarnName(m.hex, usedNames);
    usedNames.add(name);
    return {
      name,
      hex: m.hex,
      symbol: i === 0 ? ' ' : (COLOR_SYMBOLS[i] || String.fromCharCode(64 + i)),
    };
  });

  return { width: w, height: h, palette, colorGrid };
}
