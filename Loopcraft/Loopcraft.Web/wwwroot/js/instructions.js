// Written crochet instruction engine & pattern statistics
// Respects bottom-to-top crochet row numbering and RS (R->L) / WS (L->R) reading order.

import { STITCH_CODES, STITCHES } from './stitches.js';
import { makeShortCode } from './palette.js';

export function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Convert 0-based top-down internal canvas row y -> 1-based bottom-up crochet row number.
 */
export function canvasYToRowNum(y, height) {
  return height - y;
}

export function rowNumToCanvasY(rowNum, height) {
  return height - rowNum;
}

/**
 * Determine side ('RS' | 'WS') and direction ('rtl' | 'ltr') for a 1-based crochet row.
 */
export function getRowMeta(rowNum, workingDirection = 'flat') {
  if (workingDirection === 'round') {
    return { side: 'RS', dir: 'rtl', arrow: '←', label: 'Rnd' };
  }
  const isOdd = rowNum % 2 === 1;
  return isOdd
    ? { side: 'RS', dir: 'rtl', arrow: '←', label: 'Row' }
    : { side: 'WS', dir: 'ltr', arrow: '→', label: 'Row' };
}

/**
 * Generate short abbreviation codes for each palette entry (e.g. "OT", "TC").
 */
export function getPaletteCodes(palette) {
  const used = new Set();
  return palette.map((c, i) => {
    const code = makeShortCode(c.name, i, used);
    used.add(code);
    return code;
  });
}

/**
 * Generate structured row-by-row written instructions.
 * options: { format: 'verbose' | 'compact', topDown: boolean }
 */
export function generateInstructions(pattern, options = {}) {
  const { format = 'verbose', topDown = false } = options;
  const { width, height, palette, colorGrid, stitchGrid, workingDirection } = pattern;
  const codes = getPaletteCodes(palette);

  // Check if entire chart uses only a single stitch type (e.g. pure SC graphgan)
  const usedStitchSet = new Set(stitchGrid);
  const singleStitchOnly = usedStitchSet.size === 1;
  const onlyStitchCode = STITCH_CODES[stitchGrid[0] ?? 0] || 'SC';

  const rows = [];
  for (let rowNum = 1; rowNum <= height; rowNum++) {
    const y = rowNumToCanvasY(rowNum, height);
    const meta = getRowMeta(rowNum, workingDirection);
    const runs = [];

    for (let step = 0; step < width; step++) {
      const x = meta.dir === 'rtl' ? width - 1 - step : step;
      const idx = y * width + x;
      const cIdx = colorGrid[idx] ?? 0;
      const sIdx = stitchGrid[idx] ?? 0;
      const last = runs[runs.length - 1];
      if (last && last.cIdx === cIdx && last.sIdx === sIdx) {
        last.count++;
      } else {
        runs.push({ cIdx, sIdx, count: 1 });
      }
    }

    const rowUniqueColors = new Set(runs.map((r) => r.cIdx));
    const rowSingleColor = rowUniqueColors.size === 1;
    const rowColorName = (palette[runs[0]?.cIdx ?? 0] || { name: 'Color' }).name;

    let text = '';
    if (format === 'compact') {
      text = runs.map((run) => {
        const stCode = STITCH_CODES[run.sIdx] || 'SC';
        const stShort = stCode.toLowerCase() === 'sl' ? 'sl st' : stCode.toLowerCase();
        const shortColor = codes[run.cIdx] || `C${run.cIdx + 1}`;
        return singleStitchOnly
          ? `(${shortColor})×${run.count}`
          : `${run.count}${stShort}[${shortColor}]`;
      }).join(', ');
    } else if (runs.length === 1) {
      const stCode = STITCH_CODES[runs[0].sIdx] || 'SC';
      text = `${runs[0].count} ${stCode} across in ${rowColorName}`;
    } else if (rowSingleColor && !singleStitchOnly) {
      const stitchParts = runs.map((run) => `${run.count} ${STITCH_CODES[run.sIdx] || 'SC'}`);
      text = `In ${rowColorName}: ${stitchParts.join(', ')}`;
    } else {
      text = runs.map((run) => {
        const color = palette[run.cIdx] || { name: 'Color' };
        const stCode = STITCH_CODES[run.sIdx] || 'SC';
        return `${run.count} ${stCode} in ${color.name}`;
      }).join(', ');
    }

    rows.push({
      rowNum,
      y,
      meta,
      runs,
      text,
      isSolid: runs.length === 1,
    });
  }

  if (topDown) rows.reverse();
  return {
    rows,
    codes,
    singleStitchOnly,
    onlyStitchCode,
  };
}

export function formatInstructionsPlainText(pattern, options = {}) {
  const { rows, codes, singleStitchOnly, onlyStitchCode } = generateInstructions(pattern, options);
  const lines = [];
  lines.push(`${pattern.title || 'Untitled Pattern'}`);
  lines.push(`${pattern.width} sts × ${pattern.height} rows · ${pattern.workingDirection === 'round' ? 'Worked in the round (RS, R→L)' : 'Worked flat (RS odd rows R→L, WS even rows L→R)'}`);
  lines.push(`Foundation: Ch ${pattern.width + (onlyStitchCode === 'DC' ? 2 : 1)}${pattern.workingDirection === 'round' ? ', join to form ring' : ''}.`);
  lines.push('');
  lines.push('Color Key:');
  pattern.palette.forEach((c, i) => {
    lines.push(`  [${codes[i]}] ${c.name} (${c.hex})`);
  });
  if (singleStitchOnly) {
    lines.push(`Note: All stitches are ${onlyStitchCode} unless noted otherwise.`);
  }
  lines.push('');
  lines.push('Written Instructions:');
  for (const r of rows) {
    lines.push(`${r.meta.label} ${r.rowNum} [${r.meta.side} ${r.meta.arrow}]: ${r.text}.`);
  }
  return lines.join('\n');
}

/**
 * Compute per-color stitch count, percentage, and estimated yarn usage (worsted #4).
 */
export function computePatternStats(pattern) {
  const total = pattern.width * pattern.height;
  const colorCounts = new Array(pattern.palette.length).fill(0);
  const colorYards = new Array(pattern.palette.length).fill(0);
  const stitchCounts = {};

  for (let i = 0; i < total; i++) {
    const cIdx = pattern.colorGrid[i] ?? 0;
    const sIdx = pattern.stitchGrid[i] ?? 0;
    if (cIdx < colorCounts.length) {
      colorCounts[cIdx]++;
      const st = STITCHES[sIdx] || STITCHES[0];
      colorYards[cIdx] += st.yardsPerSt;
    }
    const code = STITCH_CODES[sIdx] || 'SC';
    stitchCounts[code] = (stitchCounts[code] || 0) + 1;
  }

  const colors = pattern.palette.map((c, i) => {
    const count = colorCounts[i];
    // Add ~12% yarn allowance for tails & tapestry floats
    const yards = Math.round(colorYards[i] * 1.12 * 10) / 10;
    const meters = Math.round(yards * 0.9144 * 10) / 10;
    return {
      index: i,
      ...c,
      count,
      pct: total > 0 ? (count / total) * 100 : 0,
      yards,
      meters,
    };
  });

  const totalYards = Math.round(colors.reduce((s, c) => s + c.yards, 0) * 10) / 10;
  return { total, colors, stitchCounts, totalYards };
}

/**
 * Compute compact JSON DTO mirroring ASP.NET Core Patterns.PatternData column.
 */
export function toApiPayload(pattern) {
  return {
    schemaVersion: 1,
    id: pattern.id,
    title: pattern.title,
    description: pattern.description || '',
    craftType: pattern.craftType || 'tapestry',
    workingDirection: pattern.workingDirection || 'flat',
    width: pattern.width,
    height: pattern.height,
    gaugeRatio: pattern.gaugeRatio ?? 1.0,
    palette: pattern.palette.map((c, i) => ({
      index: i,
      name: c.name,
      hex: c.hex,
      symbol: c.symbol,
    })),
    stitches: STITCH_CODES,
    colorGrid: pattern.colorGrid,
    stitchGrid: pattern.stitchGrid,
    visibility: pattern.visibility || 'private',
    shareToken: pattern.shareToken || null,
    marketplace: pattern.marketplace ? { ...pattern.marketplace } : null,
    updatedAt: pattern.updatedAt,
  };
}
