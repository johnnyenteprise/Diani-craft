// Exporters: High-res PNG, standalone vector SVG, printable PDF/HTML pattern sheet, JSON

import { drawStitchCanvas, stitchToSvg, STITCH_CODES } from './stitches.js';
import { contrastInk } from './palette.js';
import {
  canvasYToRowNum,
  getRowMeta,
  generateInstructions,
  computePatternStats,
  toApiPayload,
  escapeHtml,
} from './instructions.js';

export function slugify(str) {
  return (str || 'crochet-pattern')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60) || 'crochet-pattern';
}

export function triggerDownload(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }, 400);
}

/**
 * Render a publication-quality PNG data URL including header, row/col numbers, symbols, and legend.
 */
export function buildExportPng(pattern, opts = {}) {
  const {
    showGrid = true,
    showStitchSymbols = false,
    showColorSymbols = true,
    showDirections = true,
    includeLegend = true,
    includeHeader = true,
    scale = 2,
  } = opts;

  const cellW = Math.max(12, Math.min(28, Math.floor(900 / Math.max(pattern.width, pattern.height))));
  const cellH = Math.round(cellW * (pattern.gaugeRatio || 1));
  const gridW = pattern.width * cellW;
  const gridH = pattern.height * cellH;
  const padX = 56;
  const headerH = includeHeader ? 66 : 10;
  const marginTop = 28;
  const marginBot = includeLegend ? 32 : 28;

  const stats = computePatternStats(pattern);
  const usedColors = stats.colors.filter((c) => c.count > 0);
  const legendCols = Math.max(2, Math.min(4, Math.floor((gridW + padX) / 160)));
  const legendRows = includeLegend ? Math.ceil(usedColors.length / legendCols) : 0;
  const legendH = includeLegend ? 32 + legendRows * 26 + 16 : 0;

  const totalW = includeHeader ? Math.max(520, gridW + padX * 2) : gridW + padX * 2;
  const totalH = headerH + marginTop + gridH + marginBot + legendH + (includeHeader ? 20 : 8);
  const ox = Math.round((totalW - gridW) / 2);
  const oy = headerH + marginTop;

  const canvas = document.createElement('canvas');
  canvas.width = totalW * scale;
  canvas.height = totalH * scale;
  const ctx = canvas.getContext('2d');
  ctx.scale(scale, scale);

  // Paper background
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, totalW, totalH);

  if (includeHeader) {
    // Subtle top accent bar
    ctx.fillStyle = '#C2593F';
    ctx.fillRect(0, 0, totalW, 5);

    // Header
    ctx.fillStyle = '#231F1B';
    ctx.font = '700 20px Georgia, "Times New Roman", serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(pattern.title || 'Untitled Crochet Pattern', 28, 20);

    ctx.fillStyle = '#6B6258';
    ctx.font = '500 11.5px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    const dirLabel = pattern.workingDirection === 'round' ? 'In the round (RS ←)' : 'Flat (RS ← / WS →)';
    ctx.fillText(`${pattern.width} sts × ${pattern.height} rows  ·  ${stats.total.toLocaleString()} total stitches  ·  ${dirLabel}`, 28, 46);

    ctx.textAlign = 'right';
    ctx.fillStyle = '#968B7F';
    ctx.fillText('Created with Loopcraft Studio', totalW - 28, 24);
  }

  // Cells
  const inks = pattern.palette.map((c) => contrastInk(c.hex));
  for (let y = 0; y < pattern.height; y++) {
    for (let x = 0; x < pattern.width; x++) {
      const idx = y * pattern.width + x;
      const cIdx = pattern.colorGrid[idx] ?? 0;
      const sIdx = pattern.stitchGrid[idx] ?? 0;
      const col = pattern.palette[cIdx] || pattern.palette[0];
      const cx = ox + x * cellW;
      const cy = oy + y * cellH;
      ctx.fillStyle = col.hex;
      ctx.fillRect(cx, cy, cellW + 0.3, cellH + 0.3);

      const ink = inks[cIdx];
      if (showStitchSymbols && cellW >= 10) {
        drawStitchCanvas(ctx, STITCH_CODES[sIdx] || 'SC', cx, cy, cellW, cellH, ink);
      }
      if (showColorSymbols && col.symbol && col.symbol.trim() && cellW >= 10) {
        ctx.fillStyle = ink;
        ctx.font = `600 ${Math.max(7, Math.min(cellW, cellH) * (showStitchSymbols ? 0.28 : 0.48))}px sans-serif`;
        ctx.textAlign = showStitchSymbols ? 'right' : 'center';
        ctx.textBaseline = showStitchSymbols ? 'top' : 'middle';
        ctx.fillText(col.symbol, showStitchSymbols ? cx + cellW - 2 : cx + cellW / 2, showStitchSymbols ? cy + 1 : cy + cellH / 2 + 0.5);
      }
    }
  }

  // Gridlines
  if (showGrid) {
    for (let x = 1; x < pattern.width; x++) {
      const fr = pattern.width - x;
      ctx.strokeStyle = fr % 10 === 0 ? 'rgba(35,31,27,0.55)' : fr % 5 === 0 ? 'rgba(35,31,27,0.34)' : 'rgba(35,31,27,0.16)';
      ctx.lineWidth = fr % 10 === 0 ? 1.3 : 0.85;
      ctx.beginPath();
      ctx.moveTo(ox + x * cellW + 0.5, oy);
      ctx.lineTo(ox + x * cellW + 0.5, oy + gridH);
      ctx.stroke();
    }
    for (let y = 1; y < pattern.height; y++) {
      const fb = pattern.height - y;
      ctx.strokeStyle = fb % 10 === 0 ? 'rgba(35,31,27,0.55)' : fb % 5 === 0 ? 'rgba(35,31,27,0.34)' : 'rgba(35,31,27,0.16)';
      ctx.lineWidth = fb % 10 === 0 ? 1.3 : 0.85;
      ctx.beginPath();
      ctx.moveTo(ox, oy + y * cellH + 0.5);
      ctx.lineTo(ox + gridW, oy + y * cellH + 0.5);
      ctx.stroke();
    }
  }
  ctx.strokeStyle = '#231F1B';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(ox, oy, gridW, gridH);

  // Numbers
  const fs = Math.max(7.5, Math.min(10.5, cellW * 0.44));
  ctx.font = `500 ${fs}px ui-monospace, Menlo, Consolas, monospace`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (let x = 0; x < pattern.width; x++) {
    const colNum = pattern.width - x;
    if (cellW < 14 && colNum % 2 !== 0 && colNum !== 1 && colNum !== pattern.width) continue;
    ctx.fillStyle = colNum % 5 === 0 ? '#231F1B' : '#7D7369';
    ctx.fillText(String(colNum), ox + x * cellW + cellW / 2, oy - 11);
    ctx.fillText(String(colNum), ox + x * cellW + cellW / 2, oy + gridH + 12);
  }
  for (let y = 0; y < pattern.height; y++) {
    const rowNum = canvasYToRowNum(y, pattern.height);
    if (cellH < 13 && rowNum % 2 !== 0 && rowNum !== 1 && rowNum !== pattern.height) continue;
    const meta = getRowMeta(rowNum, pattern.workingDirection);
    const cy = oy + y * cellH + cellH / 2;
    const rightStart = meta.dir === 'rtl';
    ctx.textAlign = 'left';
    ctx.fillStyle = rightStart ? '#231F1B' : '#968B7F';
    ctx.fillText(showDirections && rightStart ? `← ${rowNum}` : String(rowNum), ox + gridW + 7, cy);
    ctx.textAlign = 'right';
    ctx.fillStyle = !rightStart ? '#231F1B' : '#968B7F';
    ctx.fillText(showDirections && !rightStart ? `${rowNum} →` : String(rowNum), ox - 7, cy);
  }

  // Legend
  if (includeLegend && usedColors.length > 0) {
    const ly = oy + gridH + marginBot;
    ctx.strokeStyle = '#E4DDD3';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(28, ly);
    ctx.lineTo(totalW - 28, ly);
    ctx.stroke();

    ctx.fillStyle = '#231F1B';
    ctx.font = '600 11px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText('YARN COLOR KEY', 28, ly + 10);

    const colW = (totalW - 56) / legendCols;
    usedColors.forEach((c, i) => {
      const col = i % legendCols;
      const row = Math.floor(i / legendCols);
      const lx = 28 + col * colW;
      const ry = ly + 30 + row * 24;
      ctx.fillStyle = c.hex;
      ctx.fillRect(lx, ry, 16, 16);
      ctx.strokeStyle = 'rgba(35,31,27,0.3)';
      ctx.lineWidth = 1;
      ctx.strokeRect(lx + 0.5, ry + 0.5, 15, 15);
      if (c.symbol && c.symbol.trim()) {
        ctx.fillStyle = contrastInk(c.hex);
        ctx.font = '600 10px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(c.symbol, lx + 8, ry + 8.5);
      }
      ctx.fillStyle = '#231F1B';
      ctx.font = '500 11px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(`${c.name} (${c.count} sts)`, lx + 23, ry + 8);
    });
  }

  return canvas.toDataURL('image/png');
}

export function downloadPng(pattern, opts) {
  const dataUrl = buildExportPng(pattern, opts);
  const a = document.createElement('a');
  a.href = dataUrl;
  a.download = `${slugify(pattern.title)}.png`;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => document.body.removeChild(a), 300);
}

/**
 * Generate a clean, standalone, XML-escaped vector SVG string.
 */
export function buildExportSvg(pattern, opts = {}) {
  const {
    showGrid = true,
    showStitchSymbols = false,
    showColorSymbols = true,
    showDirections = true,
  } = opts;

  const cw = 22;
  const ch = Math.round(cw * (pattern.gaugeRatio || 1));
  const gw = pattern.width * cw;
  const gh = pattern.height * ch;
  const padX = 52;
  const ox = padX;
  const oy = 78;
  const stats = computePatternStats(pattern);
  const used = stats.colors.filter((c) => c.count > 0);
  const legCols = Math.max(2, Math.min(4, Math.floor(gw / 145)));
  const legRows = Math.ceil(used.length / legCols);
  const totalW = Math.max(480, gw + padX * 2);
  const centeredOx = Math.round((totalW - gw) / 2);
  const legY = oy + gh + 32;
  const totalH = legY + 28 + legRows * 24 + 20;

  const parts = [];
  parts.push(`<?xml version="1.0" encoding="UTF-8"?>`);
  parts.push(`<svg xmlns="http://www.w3.org/2000/svg" width="${totalW}" height="${totalH}" viewBox="0 0 ${totalW} ${totalH}">`);
  parts.push(`<rect width="100%" height="100%" fill="#FFFFFF"/>`);
  parts.push(`<rect width="100%" height="5" fill="#C2593F"/>`);
  parts.push(`<text x="24" y="34" font-family="Georgia, serif" font-size="19" font-weight="700" fill="#231F1B">${escapeHtml(pattern.title || 'Untitled Pattern')}</text>`);
  parts.push(`<text x="24" y="52" font-family="-apple-system, Segoe UI, sans-serif" font-size="11" fill="#6B6258">${pattern.width} sts × ${pattern.height} rows · ${stats.total} stitches · ${pattern.workingDirection === 'round' ? 'In the round' : 'Flat (RS/WS)'}</text>`);
  parts.push(`<text x="${totalW - 24}" y="32" text-anchor="end" font-family="-apple-system, Segoe UI, sans-serif" font-size="10.5" fill="#968B7F">Loopcraft Studio</text>`);

  const inks = pattern.palette.map((c) => contrastInk(c.hex));
  parts.push(`<g id="cells">`);
  for (let y = 0; y < pattern.height; y++) {
    for (let x = 0; x < pattern.width; x++) {
      const idx = y * pattern.width + x;
      const cIdx = pattern.colorGrid[idx] ?? 0;
      const sIdx = pattern.stitchGrid[idx] ?? 0;
      const col = pattern.palette[cIdx] || pattern.palette[0];
      const cx = centeredOx + x * cw;
      const cy = oy + y * ch;
      parts.push(`<rect x="${cx}" y="${cy}" width="${cw}" height="${ch}" fill="${escapeHtml(col.hex)}"/>`);
      if (showStitchSymbols) {
        parts.push(stitchToSvg(STITCH_CODES[sIdx] || 'SC', cx, cy, cw, ch, inks[cIdx]));
      }
      if (showColorSymbols && col.symbol && col.symbol.trim()) {
        const fs = showStitchSymbols ? 6.5 : 10.5;
        const tx = showStitchSymbols ? cx + cw - 2 : cx + cw / 2;
        const ty = showStitchSymbols ? cy + 7 : cy + ch / 2 + 3.5;
        const anchor = showStitchSymbols ? 'end' : 'middle';
        parts.push(`<text x="${tx}" y="${ty}" text-anchor="${anchor}" font-family="sans-serif" font-size="${fs}" font-weight="600" fill="${inks[cIdx]}">${escapeHtml(col.symbol)}</text>`);
      }
    }
  }
  parts.push(`</g>`);

  if (showGrid) {
    parts.push(`<g id="grid" fill="none">`);
    for (let x = 1; x < pattern.width; x++) {
      const fr = pattern.width - x;
      const stroke = fr % 10 === 0 ? 'rgba(35,31,27,0.55)' : fr % 5 === 0 ? 'rgba(35,31,27,0.34)' : 'rgba(35,31,27,0.16)';
      const sw = fr % 10 === 0 ? 1.3 : 0.8;
      parts.push(`<line x1="${centeredOx + x * cw}" y1="${oy}" x2="${centeredOx + x * cw}" y2="${oy + gh}" stroke="${stroke}" stroke-width="${sw}"/>`);
    }
    for (let y = 1; y < pattern.height; y++) {
      const fb = pattern.height - y;
      const stroke = fb % 10 === 0 ? 'rgba(35,31,27,0.55)' : fb % 5 === 0 ? 'rgba(35,31,27,0.34)' : 'rgba(35,31,27,0.16)';
      const sw = fb % 10 === 0 ? 1.3 : 0.8;
      parts.push(`<line x1="${centeredOx}" y1="${oy + y * ch}" x2="${centeredOx + gw}" y2="${oy + y * ch}" stroke="${stroke}" stroke-width="${sw}"/>`);
    }
    parts.push(`<rect x="${centeredOx}" y="${oy}" width="${gw}" height="${gh}" stroke="#231F1B" stroke-width="1.5"/>`);
    parts.push(`</g>`);
  }

  parts.push(`<g id="numbers" font-family="ui-monospace, Menlo, Consolas, monospace" font-size="9.5">`);
  for (let x = 0; x < pattern.width; x++) {
    const colNum = pattern.width - x;
    const fill = colNum % 5 === 0 ? '#231F1B' : '#7D7369';
    parts.push(`<text x="${centeredOx + x * cw + cw / 2}" y="${oy - 7}" text-anchor="middle" fill="${fill}">${colNum}</text>`);
    parts.push(`<text x="${centeredOx + x * cw + cw / 2}" y="${oy + gh + 14}" text-anchor="middle" fill="${fill}">${colNum}</text>`);
  }
  for (let y = 0; y < pattern.height; y++) {
    const rowNum = canvasYToRowNum(y, pattern.height);
    const meta = getRowMeta(rowNum, pattern.workingDirection);
    const cy = oy + y * ch + ch / 2 + 3;
    const rs = meta.dir === 'rtl';
    parts.push(`<text x="${centeredOx + gw + 7}" y="${cy}" fill="${rs ? '#231F1B' : '#968B7F'}">${escapeHtml(showDirections && rs ? `← ${rowNum}` : String(rowNum))}</text>`);
    parts.push(`<text x="${centeredOx - 7}" y="${cy}" text-anchor="end" fill="${!rs ? '#231F1B' : '#968B7F'}">${escapeHtml(showDirections && !rs ? `${rowNum} →` : String(rowNum))}</text>`);
  }
  parts.push(`</g>`);

  // Legend
  parts.push(`<g id="legend">`);
  parts.push(`<line x1="24" y1="${legY}" x2="${totalW - 24}" y2="${legY}" stroke="#E4DDD3"/>`);
  parts.push(`<text x="24" y="${legY + 18}" font-family="-apple-system, Segoe UI, sans-serif" font-size="10.5" font-weight="700" fill="#231F1B">YARN COLOR KEY</text>`);
  const colW = (totalW - 48) / legCols;
  used.forEach((c, i) => {
    const col = i % legCols;
    const row = Math.floor(i / legCols);
    const lx = 24 + col * colW;
    const ry = legY + 28 + row * 22;
    parts.push(`<rect x="${lx}" y="${ry}" width="15" height="15" fill="${escapeHtml(c.hex)}" stroke="rgba(35,31,27,0.35)"/>`);
    if (c.symbol && c.symbol.trim()) {
      parts.push(`<text x="${lx + 7.5}" y="${ry + 11}" text-anchor="middle" font-family="sans-serif" font-size="9.5" font-weight="600" fill="${contrastInk(c.hex)}">${escapeHtml(c.symbol)}</text>`);
    }
    parts.push(`<text x="${lx + 21}" y="${ry + 11}" font-family="-apple-system, Segoe UI, sans-serif" font-size="10.5" fill="#231F1B">${escapeHtml(c.name)} (${c.count} sts)</text>`);
  });
  parts.push(`</g>`);
  parts.push(`</svg>`);

  return parts.join('\n');
}

export function downloadSvg(pattern, opts) {
  const svg = buildExportSvg(pattern, opts);
  triggerDownload(new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }), `${slugify(pattern.title)}.svg`);
}

export function downloadJson(pattern) {
  const payload = JSON.stringify(toApiPayload(pattern), null, 2);
  triggerDownload(new Blob([payload], { type: 'application/json;charset=utf-8' }), `${slugify(pattern.title)}.loopcraft.json`);
}

/**
 * Build complete printable HTML inner markup for the in-app PDF/Print sheet.
 */
export function buildPrintableSheetInner(pattern, opts = {}) {
  const chartUrl = buildExportPng(pattern, { ...opts, includeLegend: false, includeHeader: false, scale: 2 });
  const stats = computePatternStats(pattern);
  const { rows, singleStitchOnly, onlyStitchCode } = generateInstructions(pattern, { format: 'verbose', topDown: false });
  const used = stats.colors.filter((c) => c.count > 0);
  const mp = pattern.marketplace;
  const skill = mp?.skillLevel || 'Beginner';
  const desc = pattern.description || mp?.description || 'Custom crochet chart designed in Loopcraft Studio.';
  const dirNote = pattern.workingDirection === 'round'
    ? 'Worked in the round. Read every round from right to left (RS ←), starting at Rnd 1 at the bottom.'
    : 'Worked flat in rows. Read odd rows (RS) right to left (←) and even rows (WS) left to right (→), starting at Row 1 at the bottom.';

  const colorRowsHtml = used.map((c) => `
    <tr>
      <td><span class="ps-swatch" style="background:${escapeHtml(c.hex)};color:${contrastInk(c.hex)}">${escapeHtml(c.symbol || '')}</span></td>
      <td><strong>${escapeHtml(c.name)}</strong> <span class="ps-mono">${escapeHtml(c.hex)}</span></td>
      <td class="ps-num">${c.count.toLocaleString()}</td>
      <td class="ps-num">${c.pct.toFixed(1)}%</td>
      <td class="ps-num">~${c.yards} yd (${c.meters} m)</td>
    </tr>
  `).join('');

  const instrHtml = rows.map((r) => `
    <div class="ps-row">
      <span class="ps-row-tag">${r.meta.label} ${r.rowNum} · ${r.meta.side} ${r.meta.arrow}</span>
      <span>${escapeHtml(r.text)}.</span>
    </div>
  `).join('');

  return `
    <div class="print-sheet-doc">
      <div class="ps-header">
        <div>
          <div class="ps-eyebrow">LOOPCRAFT STUDIO · CROCHET PATTERN</div>
          <h1>${escapeHtml(pattern.title || 'Untitled Crochet Pattern')}</h1>
          <p class="ps-desc">${escapeHtml(desc)}</p>
        </div>
        <div class="ps-meta-box">
          <div><span>Size</span><strong>${pattern.width} × ${pattern.height}</strong></div>
          <div><span>Stitches</span><strong>${stats.total.toLocaleString()}</strong></div>
          <div><span>Colors</span><strong>${used.length}</strong></div>
          <div><span>Skill</span><strong>${escapeHtml(skill)}</strong></div>
        </div>
      </div>

      <div class="ps-note">
        <strong>How to read this chart:</strong> ${escapeHtml(dirNote)}
        Foundation chain: <strong>Ch ${pattern.width + (onlyStitchCode === 'DC' ? 2 : 1)}</strong>.
        ${singleStitchOnly ? `All stitches are <strong>${onlyStitchCode}</strong>.` : 'Follow individual stitch symbols marked inside cells.'}
      </div>

      <div class="ps-chart-wrap">
        <img src="${chartUrl}" alt="${escapeHtml(pattern.title)} chart" />
      </div>

      <h2>Yarn &amp; Color Key <small>(est. worsted weight #4, incl. 12% allowance)</small></h2>
      <table class="ps-table">
        <thead>
          <tr><th>Key</th><th>Yarn Color</th><th class="ps-num">Stitches</th><th class="ps-num">Share</th><th class="ps-num">Est. Yarn</th></tr>
        </thead>
        <tbody>${colorRowsHtml}</tbody>
        <tfoot>
          <tr><td colspan="2"><strong>Total</strong></td><td class="ps-num"><strong>${stats.total.toLocaleString()}</strong></td><td class="ps-num">100%</td><td class="ps-num"><strong>~${stats.totalYards} yd</strong></td></tr>
        </tfoot>
      </table>

      <h2 class="ps-page-break">Row-by-Row Written Instructions</h2>
      <div class="ps-instructions">${instrHtml}</div>

      <div class="ps-footer">
        <span>© ${new Date().getFullYear()} ${escapeHtml(pattern.author || 'Your Studio')} · Personal use only</span>
        <span>Generated with Loopcraft Prototype (Production PDF via ASP.NET QuestPDF)</span>
      </div>
    </div>
  `;
}

export function downloadPrintableHtml(pattern, opts = {}) {
  const inner = buildPrintableSheetInner(pattern, opts);
  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8"/>
<title>${escapeHtml(pattern.title || 'Crochet Pattern')} — Printable Sheet</title>
<style>
  body { margin: 0; padding: 24px; background: #f3efe9; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; color: #231f1b; }
  .print-sheet-doc { max-width: 820px; margin: 0 auto; background: #fff; padding: 36px 40px; border-top: 6px solid #c2593f; box-shadow: 0 8px 30px rgba(0,0,0,.08); }
  .ps-header { display: flex; justify-content: space-between; gap: 24px; border-bottom: 1px solid #e4ddd3; padding-bottom: 18px; }
  .ps-eyebrow { font-size: 10px; letter-spacing: .12em; color: #c2593f; font-weight: 700; margin-bottom: 6px; }
  h1 { font-family: Georgia, serif; font-size: 26px; margin: 0 0 6px; }
  h2 { font-family: Georgia, serif; font-size: 16px; margin: 24px 0 10px; border-bottom: 1px solid #e4ddd3; padding-bottom: 4px; }
  h2 small { font-family: sans-serif; font-weight: 400; font-size: 11px; color: #6b6258; }
  .ps-desc { margin: 0; color: #6b6258; font-size: 13px; max-width: 480px; line-height: 1.45; }
  .ps-meta-box { display: grid; grid-template-columns: 1fr 1fr; gap: 8px 18px; background: #faf8f4; border: 1px solid #e4ddd3; padding: 12px 16px; border-radius: 8px; height: fit-content; font-size: 12px; }
  .ps-meta-box span { display: block; font-size: 10px; color: #8a7f74; text-transform: uppercase; }
  .ps-note { background: #fbece8; border-left: 3px solid #c2593f; padding: 10px 14px; font-size: 12px; margin: 16px 0; line-height: 1.45; }
  .ps-chart-wrap { text-align: center; margin: 16px 0; }
  .ps-chart-wrap img { max-width: 100%; height: auto; border: 1px solid #e4ddd3; border-radius: 6px; }
  .ps-table { width: 100%; border-collapse: collapse; font-size: 12px; }
  .ps-table th, .ps-table td { padding: 7px 8px; border-bottom: 1px solid #ece6dd; text-align: left; }
  .ps-table th { font-size: 10.5px; text-transform: uppercase; color: #6b6258; }
  .ps-num { text-align: right !important; font-variant-numeric: tabular-nums; }
  .ps-swatch { display: inline-flex; width: 20px; height: 20px; align-items: center; justify-content: center; border: 1px solid rgba(0,0,0,.25); border-radius: 4px; font-size: 11px; font-weight: 700; }
  .ps-mono { font-family: ui-monospace, monospace; font-size: 10.5px; color: #8a7f74; margin-left: 4px; }
  .ps-instructions { columns: 2; column-gap: 24px; font-size: 11.5px; line-height: 1.5; }
  .ps-row { break-inside: avoid; margin-bottom: 6px; padding-bottom: 4px; border-bottom: 1px dashed #ece6dd; }
  .ps-row-tag { font-family: ui-monospace, monospace; font-weight: 700; font-size: 10.5px; color: #c2593f; margin-right: 6px; }
  .ps-footer { margin-top: 28px; padding-top: 12px; border-top: 1px solid #e4ddd3; display: flex; justify-content: space-between; font-size: 10.5px; color: #8a7f74; }
  @media print { body { background: #fff; padding: 0; } .print-sheet-doc { box-shadow: none; padding: 0; max-width: none; } .ps-page-break { break-before: page; } }
</style>
</head>
<body>${inner}</body>
</html>`;
  triggerDownload(new Blob([html], { type: 'text/html;charset=utf-8' }), `${slugify(pattern.title)}-printable.html`);
}
