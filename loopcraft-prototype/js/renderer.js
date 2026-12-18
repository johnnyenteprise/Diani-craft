// High-DPI HTML5 Canvas 2D renderer for crochet charts & crisp card thumbnails

import { drawStitchCanvas, STITCH_CODES } from './stitches.js';
import { contrastInk, contrastGrid } from './palette.js';
import { canvasYToRowNum, getRowMeta } from './instructions.js';

export const BASE_CELL = 28;
export const MIN_ZOOM = 0.25;
export const MAX_ZOOM = 3.5;

export class ChartRenderer {
  constructor(canvas, container) {
    this.canvas = canvas;
    this.container = container;
    this.ctx = canvas.getContext('2d');

    this.zoom = 1;
    this.panX = 0;
    this.panY = 0;
    this.cssWidth = 800;
    this.cssHeight = 600;
    this.dpr = Math.min(window.devicePixelRatio || 1, 2.5);

    this.options = {
      showGrid: true,
      showStitchSymbols: false,
      showColorSymbols: false,
      showNumbers: true,
      showDirections: true,
    };

    this.hoverCell = null;      // { x, y }
    this.previewCells = null;   // Array<{ x, y, colorIdx, stitchIdx }>
    this.activeRowNum = null;   // 1-based bottom-up crochet row to highlight
    this.completedRows = new Set();
    this.symmetry = { h: false, v: false };
    this.userTransformed = false;
    this._raf = 0;
    this._pattern = null;

    this.resize();
  }

  resize() {
    const rect = this.container.getBoundingClientRect();
    this.cssWidth = Math.max(200, Math.floor(rect.width));
    this.cssHeight = Math.max(200, Math.floor(rect.height));
    this.dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    this.canvas.width = Math.round(this.cssWidth * this.dpr);
    this.canvas.height = Math.round(this.cssHeight * this.dpr);
    this.canvas.style.width = `${this.cssWidth}px`;
    this.canvas.style.height = `${this.cssHeight}px`;
  }

  getMetrics(pattern, zoom = this.zoom) {
    const cw = BASE_CELL * zoom;
    const ch = BASE_CELL * (pattern.gaugeRatio || 1) * zoom;
    const gridW = pattern.width * cw;
    const gridH = pattern.height * ch;
    const marginX = this.options.showNumbers ? (this.options.showDirections ? 52 : 34) : 14;
    const marginY = this.options.showNumbers ? 30 : 14;
    return {
      cw, ch, gridW, gridH,
      marginX, marginY,
      sheetW: gridW + marginX * 2,
      sheetH: gridH + marginY * 2,
      originX: this.panX + marginX,
      originY: this.panY + marginY,
    };
  }

  fitToViewport(pattern, padding = 44) {
    this.resize();
    const baseCw = BASE_CELL;
    const baseCh = BASE_CELL * (pattern.gaugeRatio || 1);
    const marginX = this.options.showNumbers ? (this.options.showDirections ? 52 : 34) : 14;
    const marginY = this.options.showNumbers ? 30 : 14;
    const availW = Math.max(120, this.cssWidth - padding * 2 - marginX * 2);
    const availH = Math.max(120, this.cssHeight - padding * 2 - marginY * 2);
    const fitZ = Math.min(availW / (pattern.width * baseCw), availH / (pattern.height * baseCh));
    this.zoom = Math.max(MIN_ZOOM, Math.min(2.0, fitZ));
    const m = this.getMetrics(pattern, this.zoom);
    this.panX = Math.round((this.cssWidth - m.sheetW) / 2);
    this.panY = Math.round((this.cssHeight - m.sheetH) / 2);
    this.userTransformed = false;
    this.scheduleRender(pattern);
    return this.zoom;
  }

  setZoom(pattern, nextZoom, anchorClientX = null, anchorClientY = null) {
    const clamped = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, nextZoom));
    const rect = this.canvas.getBoundingClientRect();
    const ax = anchorClientX !== null ? anchorClientX - rect.left : this.cssWidth / 2;
    const ay = anchorClientY !== null ? anchorClientY - rect.top : this.cssHeight / 2;

    const oldM = this.getMetrics(pattern, this.zoom);
    const gridRelX = (ax - oldM.originX) / oldM.gridW;
    const gridRelY = (ay - oldM.originY) / oldM.gridH;

    this.zoom = clamped;
    const newM = this.getMetrics(pattern, this.zoom);
    this.panX = Math.round(ax - newM.marginX - gridRelX * newM.gridW);
    this.panY = Math.round(ay - newM.marginY - gridRelY * newM.gridH);
    this.userTransformed = true;
    this.scheduleRender(pattern);
    return this.zoom;
  }

  clientToCell(pattern, clientX, clientY) {
    const rect = this.canvas.getBoundingClientRect();
    const lx = clientX - rect.left;
    const ly = clientY - rect.top;
    const m = this.getMetrics(pattern);
    const x = Math.floor((lx - m.originX) / m.cw);
    const y = Math.floor((ly - m.originY) / m.ch);
    if (x < 0 || y < 0 || x >= pattern.width || y >= pattern.height) return null;
    return { x, y };
  }

  scheduleRender(pattern) {
    this._pattern = pattern;
    if (this._raf) return;
    this._raf = requestAnimationFrame(() => {
      this._raf = 0;
      if (this._pattern) this.render(this._pattern);
    });
  }

  render(pattern) {
    const ctx = this.ctx;
    ctx.save();
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, this.cssWidth, this.cssHeight);

    const m = this.getMetrics(pattern);
    const sheetX = Math.round(this.panX);
    const sheetY = Math.round(this.panY);

    // 1. Crisp paper sheet card shadow
    ctx.save();
    ctx.shadowColor = 'rgba(35, 31, 27, 0.10)';
    ctx.shadowBlur = 28;
    ctx.shadowOffsetY = 8;
    ctx.fillStyle = '#FFFFFF';
    roundRect(ctx, sheetX, sheetY, m.sheetW, m.sheetH, 10);
    ctx.fill();
    ctx.restore();

    ctx.strokeStyle = 'rgba(35, 31, 27, 0.09)';
    ctx.lineWidth = 1;
    roundRect(ctx, sheetX + 0.5, sheetY + 0.5, m.sheetW - 1, m.sheetH - 1, 10);
    ctx.stroke();

    // Determine visible cell bounds for fast rendering on large grids (e.g. 120x120)
    const ox = sheetX + m.marginX;
    const oy = sheetY + m.marginY;
    const startX = Math.max(0, Math.floor((-ox) / m.cw));
    const endX = Math.min(pattern.width - 1, Math.ceil((this.cssWidth - ox) / m.cw));
    const startY = Math.max(0, Math.floor((-oy) / m.ch));
    const endY = Math.min(pattern.height - 1, Math.ceil((this.cssHeight - oy) / m.ch));

    // Precompute palette contrast ink
    const inks = pattern.palette.map((c) => contrastInk(c.hex));
    const canDrawSymbols = m.cw >= 11 && m.ch >= 11;
    const showSt = this.options.showStitchSymbols && canDrawSymbols;
    const showCs = this.options.showColorSymbols && canDrawSymbols;

    // 2. Fill cells & optional symbols
    for (let y = startY; y <= endY; y++) {
      const cy = oy + y * m.ch;
      for (let x = startX; x <= endX; x++) {
        const cx = ox + x * m.cw;
        const idx = y * pattern.width + x;
        const cIdx = pattern.colorGrid[idx] ?? 0;
        const sIdx = pattern.stitchGrid[idx] ?? 0;
        const color = pattern.palette[cIdx] || pattern.palette[0];
        ctx.fillStyle = color.hex;
        ctx.fillRect(cx, cy, m.cw + 0.35, m.ch + 0.35);

        const ink = inks[cIdx] || '#1E1A17';
        if (showSt) {
          const code = STITCH_CODES[sIdx] || 'SC';
          drawStitchCanvas(ctx, code, cx, cy, m.cw, m.ch, ink);
        }
        if (showCs && color.symbol && color.symbol.trim()) {
          ctx.save();
          ctx.fillStyle = ink;
          ctx.globalAlpha = showSt ? 0.55 : 0.85;
          const fs = showSt ? Math.max(6, Math.min(m.cw, m.ch) * 0.28) : Math.max(7, Math.min(m.cw, m.ch) * 0.46);
          ctx.font = `600 ${fs}px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
          ctx.textAlign = showSt ? 'right' : 'center';
          ctx.textBaseline = showSt ? 'top' : 'middle';
          ctx.fillText(
            color.symbol,
            showSt ? cx + m.cw - 2 : cx + m.cw / 2,
            showSt ? cy + 2 : cy + m.ch / 2 + 0.5
          );
          ctx.restore();
        }
      }
    }

    // 3. Tool preview ghost cells (line / rectangle / symmetry cursor)
    if (this.previewCells && this.previewCells.length > 0) {
      ctx.save();
      for (const cell of this.previewCells) {
        if (cell.x < 0 || cell.y < 0 || cell.x >= pattern.width || cell.y >= pattern.height) continue;
        const cx = ox + cell.x * m.cw;
        const cy = oy + cell.y * m.ch;
        const col = pattern.palette[cell.colorIdx] || pattern.palette[0];
        ctx.fillStyle = col.hex;
        ctx.globalAlpha = 0.72;
        ctx.fillRect(cx, cy, m.cw, m.ch);
        ctx.globalAlpha = 0.9;
        ctx.strokeStyle = '#C2593F';
        ctx.lineWidth = Math.max(1, Math.min(2, m.cw * 0.08));
        ctx.strokeRect(cx + 0.5, cy + 0.5, m.cw - 1, m.ch - 1);
      }
      ctx.restore();
    }

    // 4. Gridlines (minor + major every 5 & 10 matching crochet bottom-right origin)
    if (this.options.showGrid && (m.cw >= 5 || m.ch >= 5)) {
      ctx.save();
      // Minor lines
      ctx.beginPath();
      ctx.strokeStyle = 'rgba(35, 31, 27, 0.14)';
      ctx.lineWidth = 1;
      for (let x = 1; x < pattern.width; x++) {
        const fromRight = pattern.width - x;
        if (fromRight % 5 === 0) continue;
        const px = Math.round(ox + x * m.cw) + 0.5;
        ctx.moveTo(px, oy);
        ctx.lineTo(px, oy + m.gridH);
      }
      for (let y = 1; y < pattern.height; y++) {
        const fromBottom = pattern.height - y;
        if (fromBottom % 5 === 0) continue;
        const py = Math.round(oy + y * m.ch) + 0.5;
        ctx.moveTo(ox, py);
        ctx.lineTo(ox + m.gridW, py);
      }
      ctx.stroke();

      // Major 5-cell lines
      ctx.beginPath();
      ctx.strokeStyle = 'rgba(35, 31, 27, 0.34)';
      ctx.lineWidth = 1;
      for (let x = 1; x < pattern.width; x++) {
        const fromRight = pattern.width - x;
        if (fromRight % 5 !== 0) continue;
        const px = Math.round(ox + x * m.cw) + 0.5;
        ctx.moveTo(px, oy);
        ctx.lineTo(px, oy + m.gridH);
      }
      for (let y = 1; y < pattern.height; y++) {
        const fromBottom = pattern.height - y;
        if (fromBottom % 5 !== 0) continue;
        const py = Math.round(oy + y * m.ch) + 0.5;
        ctx.moveTo(ox, py);
        ctx.lineTo(ox + m.gridW, py);
      }
      ctx.stroke();

      // Extra-crisp 10-cell accent lines
      if (pattern.width >= 15 || pattern.height >= 15) {
        ctx.beginPath();
        ctx.strokeStyle = 'rgba(35, 31, 27, 0.52)';
        ctx.lineWidth = 1.25;
        for (let x = 1; x < pattern.width; x++) {
          if ((pattern.width - x) % 10 !== 0) continue;
          const px = Math.round(ox + x * m.cw) + 0.5;
          ctx.moveTo(px, oy);
          ctx.lineTo(px, oy + m.gridH);
        }
        for (let y = 1; y < pattern.height; y++) {
          if ((pattern.height - y) % 10 !== 0) continue;
          const py = Math.round(oy + y * m.ch) + 0.5;
          ctx.moveTo(ox, py);
          ctx.lineTo(ox + m.gridW, py);
        }
        ctx.stroke();
      }
      ctx.restore();
    }

    // 5. Outer border around grid
    ctx.strokeStyle = '#3B332C';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(Math.round(ox) + 0.5, Math.round(oy) + 0.5, Math.round(m.gridW) - 1, Math.round(m.gridH) - 1);

    // 6. Symmetry axis guide lines
    if (this.symmetry.h || this.symmetry.v) {
      ctx.save();
      ctx.strokeStyle = 'rgba(194, 89, 63, 0.72)';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([5, 4]);
      if (this.symmetry.h) {
        const mx = ox + m.gridW / 2;
        ctx.beginPath();
        ctx.moveTo(mx, oy - 6);
        ctx.lineTo(mx, oy + m.gridH + 6);
        ctx.stroke();
      }
      if (this.symmetry.v) {
        const my = oy + m.gridH / 2;
        ctx.beginPath();
        ctx.moveTo(ox - 6, my);
        ctx.lineTo(ox + m.gridW + 6, my);
        ctx.stroke();
      }
      ctx.restore();
    }

    // 7. Row tracker highlight overlay (dim non-active rows, frame active row)
    if (this.activeRowNum !== null && this.activeRowNum >= 1 && this.activeRowNum <= pattern.height) {
      const ay = oy + (pattern.height - this.activeRowNum) * m.ch;
      ctx.save();
      ctx.fillStyle = 'rgba(243, 239, 233, 0.56)';
      if (ay > oy) ctx.fillRect(ox, oy, m.gridW, ay - oy);
      if (ay + m.ch < oy + m.gridH) {
        ctx.fillRect(ox, ay + m.ch, m.gridW, oy + m.gridH - (ay + m.ch));
      }
      ctx.strokeStyle = '#C2593F';
      ctx.lineWidth = 2.2;
      ctx.strokeRect(ox - 1, ay - 0.5, m.gridW + 2, m.ch + 1);
      ctx.restore();
    }

    // 8. Row & Column numbers + RS/WS reading direction arrows
    if (this.options.showNumbers) {
      ctx.save();
      const rowStep = m.ch >= 14 ? 1 : m.ch >= 8 ? 2 : 5;
      const colStep = m.cw >= 16 ? 1 : m.cw >= 10 ? 2 : 5;
      const fontSize = Math.max(8, Math.min(11, Math.min(m.cw, m.ch) * 0.5));
      ctx.font = `500 ${fontSize}px ui-monospace, "SF Mono", Menlo, Consolas, monospace`;
      ctx.textBaseline = 'middle';

      // Column numbers (right-to-left: Col 1 on the right)
      ctx.textAlign = 'center';
      for (let x = 0; x < pattern.width; x++) {
        const colNum = pattern.width - x;
        const isHovered = this.hoverCell && this.hoverCell.x === x;
        if (!isHovered && colStep > 1 && colNum % colStep !== 0 && colNum !== 1 && colNum !== pattern.width) continue;
        const cx = ox + x * m.cw + m.cw / 2;
        ctx.fillStyle = isHovered ? '#C2593F' : (colNum % 5 === 0 ? '#3B332C' : '#8A7F74');
        ctx.fillText(String(colNum), cx, oy - 13);
        ctx.fillText(String(colNum), cx, oy + m.gridH + 14);
      }

      // Row numbers (bottom-to-top: Row 1 at the bottom)
      for (let y = 0; y < pattern.height; y++) {
        const rowNum = canvasYToRowNum(y, pattern.height);
        const meta = getRowMeta(rowNum, pattern.workingDirection);
        const isActive = this.activeRowNum === rowNum;
        const isHovered = this.hoverCell && this.hoverCell.y === y;
        const isDone = this.completedRows.has(rowNum);
        if (!isActive && !isHovered && rowStep > 1 && rowNum % rowStep !== 0 && rowNum !== 1 && rowNum !== pattern.height) continue;

        const cy = oy + y * m.ch + m.ch / 2;
        const startIsRight = meta.dir === 'rtl';

        // Highlight pill for active tracked row
        if (isActive) {
          ctx.fillStyle = '#C2593F';
          const pillW = this.options.showDirections ? 38 : 24;
          const pillH = Math.max(15, Math.min(20, m.ch + 2));
          roundRect(ctx, ox + m.gridW + 6, cy - pillH / 2, pillW, pillH, 4);
          ctx.fill();
          roundRect(ctx, ox - 6 - pillW, cy - pillH / 2, pillW, pillH, 4);
          ctx.fill();
        }

        const rightLabel = this.options.showDirections && startIsRight
          ? `${meta.arrow} ${rowNum}`
          : String(rowNum);
        const leftLabel = this.options.showDirections && !startIsRight
          ? `${rowNum} ${meta.arrow}`
          : String(rowNum);

        // Right margin
        ctx.textAlign = 'left';
        if (isActive) ctx.fillStyle = '#FFFFFF';
        else if (isHovered) ctx.fillStyle = '#C2593F';
        else if (isDone) ctx.fillStyle = '#4F7A65';
        else ctx.fillStyle = startIsRight ? '#2E2822' : '#A69B90';
        ctx.fillText(rightLabel, ox + m.gridW + 9, cy + 0.5);

        // Left margin
        ctx.textAlign = 'right';
        if (isActive) ctx.fillStyle = '#FFFFFF';
        else if (isHovered) ctx.fillStyle = '#C2593F';
        else if (isDone) ctx.fillStyle = '#4F7A65';
        else ctx.fillStyle = !startIsRight ? '#2E2822' : '#A69B90';
        ctx.fillText(leftLabel, ox - 9, cy + 0.5);
      }
      ctx.restore();
    }

    // 9. Hovered cell indicator (plus mirrored ghost outlines)
    if (this.hoverCell && (!this.previewCells || this.previewCells.length === 0)) {
      const pts = getSymmetricPoints(this.hoverCell.x, this.hoverCell.y, pattern.width, pattern.height, this.symmetry);
      ctx.save();
      pts.forEach((pt, i) => {
        const cx = ox + pt.x * m.cw;
        const cy = oy + pt.y * m.ch;
        const idx = pt.y * pattern.width + pt.x;
        const col = pattern.palette[pattern.colorGrid[idx] ?? 0];
        ctx.strokeStyle = i === 0 ? '#C2593F' : 'rgba(194, 89, 63, 0.55)';
        ctx.lineWidth = i === 0 ? 2 : 1.5;
        ctx.strokeRect(cx + 0.5, cy + 0.5, m.cw - 1, m.ch - 1);
        if (i === 0 && m.cw >= 12) {
          ctx.strokeStyle = contrastGrid(col ? col.hex : '#FFFFFF');
          ctx.lineWidth = 1;
          ctx.strokeRect(cx + 2, cy + 2, m.cw - 4, m.ch - 4);
        }
      });
      ctx.restore();
    }

    ctx.restore();
  }
}

export function getSymmetricPoints(x, y, width, height, symmetry) {
  const pts = [{ x, y }];
  const seen = new Set([`${x},${y}`]);
  const add = (px, py) => {
    const k = `${px},${py}`;
    if (!seen.has(k)) {
      seen.add(k);
      pts.push({ x: px, y: py });
    }
  };
  const mx = width - 1 - x;
  const my = height - 1 - y;
  if (symmetry.h) add(mx, y);
  if (symmetry.v) add(x, my);
  if (symmetry.h && symmetry.v) add(mx, my);
  return pts;
}

export function roundRect(ctx, x, y, w, h, r) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

/**
 * Render a crisp thumbnail data URL for project cards & marketplace previews.
 */
export function renderThumbnailDataUrl(pattern, widthPx = 360, heightPx = 260, opts = {}) {
  const canvas = document.createElement('canvas');
  canvas.width = widthPx;
  canvas.height = heightPx;
  const ctx = canvas.getContext('2d');

  // Subtle warm studio backdrop
  ctx.fillStyle = opts.bg || '#EFEAE1';
  ctx.fillRect(0, 0, widthPx, heightPx);

  const pad = opts.pad ?? 20;
  const ratio = pattern.gaugeRatio || 1;
  const naturalW = pattern.width;
  const naturalH = pattern.height * ratio;
  const scale = Math.min((widthPx - pad * 2) / naturalW, (heightPx - pad * 2) / naturalH);
  const cw = scale;
  const ch = scale * ratio;
  const gw = pattern.width * cw;
  const gh = pattern.height * ch;
  const ox = (widthPx - gw) / 2;
  const oy = (heightPx - gh) / 2;

  // Soft sheet frame
  ctx.save();
  ctx.shadowColor = 'rgba(35, 31, 27, 0.14)';
  ctx.shadowBlur = 14;
  ctx.shadowOffsetY = 4;
  ctx.fillStyle = '#FFFFFF';
  roundRect(ctx, ox - 6, oy - 6, gw + 12, gh + 12, 6);
  ctx.fill();
  ctx.restore();

  const inks = pattern.palette.map((c) => contrastInk(c.hex));
  const showSymbols = opts.showSymbols ?? (pattern.craftType === 'standard' && cw >= 9);

  for (let y = 0; y < pattern.height; y++) {
    for (let x = 0; x < pattern.width; x++) {
      const idx = y * pattern.width + x;
      const cIdx = pattern.colorGrid[idx] ?? 0;
      const col = pattern.palette[cIdx] || pattern.palette[0];
      ctx.fillStyle = col.hex;
      ctx.fillRect(ox + x * cw, oy + y * ch, cw + 0.35, ch + 0.35);
      if (showSymbols) {
        const sIdx = pattern.stitchGrid[idx] ?? 0;
        drawStitchCanvas(ctx, STITCH_CODES[sIdx] || 'SC', ox + x * cw, oy + y * ch, cw, ch, inks[cIdx]);
      }
    }
  }

  if (cw >= 5) {
    ctx.strokeStyle = 'rgba(35, 31, 27, 0.16)';
    ctx.lineWidth = 0.75;
    ctx.beginPath();
    for (let x = 1; x < pattern.width; x++) {
      const px = ox + x * cw;
      ctx.moveTo(px, oy);
      ctx.lineTo(px, oy + gh);
    }
    for (let y = 1; y < pattern.height; y++) {
      const py = oy + y * ch;
      ctx.moveTo(ox, py);
      ctx.lineTo(ox + gw, py);
    }
    ctx.stroke();
  }

  ctx.strokeStyle = 'rgba(35, 31, 27, 0.35)';
  ctx.lineWidth = 1;
  ctx.strokeRect(ox, oy, gw, gh);

  return canvas.toDataURL('image/png');
}
