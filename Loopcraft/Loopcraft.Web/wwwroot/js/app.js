// Loopcraft Studio — Main Interactive Controller
// Vanilla ES modules structured to drop directly into ASP.NET Core Razor Pages wwwroot/js/.

import {
  STITCHES,
  STITCH_CODES,
  STITCH_BY_CODE,
  GAUGE_PRESETS,
  CRAFT_TYPES,
  stitchIconSvg,
} from './stitches.js';
import {
  COLOR_SYMBOLS,
  YARN_PRESETS,
  normalizeHex,
  contrastInk,
  nextAvailableSymbol,
  guessYarnName,
} from './palette.js';
import { HistoryManager } from './history.js';
import {
  canvasYToRowNum,
  getRowMeta,
  generateInstructions,
  formatInstructionsPlainText,
  computePatternStats,
  toApiPayload,
  escapeHtml,
} from './instructions.js';
import { ChartRenderer, getSymmetricPoints, renderThumbnailDataUrl } from './renderer.js';
import { convertImageToChart } from './imageToChart.js';
import {
  buildExportPng,
  downloadPng,
  downloadSvg,
  downloadJson,
  buildPrintableSheetInner,
  downloadPrintableHtml,
} from './exporter.js';
import { PatternApi } from './api.js';
import { buildSampleImageCanvas } from './samples.js';

const $ = (id) => document.getElementById(id);

// App state
const state = {
  patterns: [],
  pattern: null,
  isDirty: false,
  activeView: 'designer',
  activeTool: 'pencil',
  paintMode: 'both', // 'both' | 'color' | 'stitch'
  activeColorIdx: 1,
  activeStitchIdx: 0,
  rectFilled: false,
  instrFormat: 'verbose',
  instrTopDown: false,
  inspectorTab: 'instructions',
  mktCategory: 'All',
  mktSearch: '',
  purchasedIds: new Set(),

  // Image converter temp state
  imgSource: null,
  imgSourceName: 'Desert Sunset',
  imgResult: null,

  // Color modal temp state
  editingColorIdx: -1, // -1 means adding new
  selectedSymbol: '●',
};

const history = new HistoryManager(80);
let renderer = null;
let toastTimer = null;

// Pointer interaction state
const ptr = {
  down: false,
  mode: null, // 'draw' | 'shape' | 'pan'
  startCell: null,
  lastCell: null,
  lastClientX: 0,
  lastClientY: 0,
  pendingSnap: null,
  mutated: false,
  spaceHeld: false,
};

// ---------------- UTILITIES ----------------

function showToast(msg, duration = 2400) {
  const el = $('toast');
  el.textContent = msg;
  el.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.add('hidden'), duration);
}

function formatUsd(val) {
  const n = Number(val) || 0;
  if (n <= 0) return 'Free';
  return `$${n.toFixed(2)}`;
}

function formatRelativeTime(iso) {
  if (!iso) return 'Just now';
  const diff = Math.max(0, Date.now() - new Date(iso).getTime());
  const mins = Math.floor(diff / 60000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days < 30) return `${days}d ago`;
  return new Date(iso).toLocaleDateString();
}

function isTypingTarget(el) {
  if (!el) return false;
  const tag = el.tagName;
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || el.isContentEditable;
}

function bresenham(x0, y0, x1, y1) {
  const pts = [];
  let dx = Math.abs(x1 - x0);
  let dy = Math.abs(y1 - y0);
  const sx = x0 < x1 ? 1 : -1;
  const sy = y0 < y1 ? 1 : -1;
  let err = dx - dy;
  let x = x0, y = y0;
  while (true) {
    pts.push({ x, y });
    if (x === x1 && y === y1) break;
    const e2 = 2 * err;
    if (e2 > -dy) { err -= dy; x += sx; }
    if (e2 < dx) { err += dx; y += sy; }
  }
  return pts;
}

function rectCells(x0, y0, x1, y1, filled) {
  const minX = Math.min(x0, x1), maxX = Math.max(x0, x1);
  const minY = Math.min(y0, y1), maxY = Math.max(y0, y1);
  const pts = [];
  for (let y = minY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      if (filled || x === minX || x === maxX || y === minY || y === maxY) {
        pts.push({ x, y });
      }
    }
  }
  return pts;
}

function expandWithSymmetry(points, width, height) {
  const out = [];
  const seen = new Set();
  for (const p of points) {
    for (const sp of getSymmetricPoints(p.x, p.y, width, height, renderer.symmetry)) {
      const k = `${sp.x},${sp.y}`;
      if (!seen.has(k)) {
        seen.add(k);
        out.push(sp);
      }
    }
  }
  return out;
}

function markDirty(dirty = true) {
  state.isDirty = dirty;
  const pill = $('saveStatusPill');
  pill.textContent = dirty ? 'Unsaved' : 'Saved';
  pill.classList.toggle('dirty', dirty);
  pill.classList.toggle('saved', !dirty);
}

function updateUndoRedoButtons() {
  $('btnUndo').disabled = !history.canUndo;
  $('btnRedo').disabled = !history.canRedo;
}

function updateCursor() {
  const c = $('chartCanvas');
  c.classList.remove('cursor-grab', 'cursor-grabbing', 'cursor-pointer');
  if (ptr.down && ptr.mode === 'pan') c.classList.add('cursor-grabbing');
  else if (state.activeTool === 'pan' || ptr.spaceHeld) c.classList.add('cursor-grab');
  else if (state.activeTool === 'eyedropper' || state.activeTool === 'fill') c.classList.add('cursor-pointer');
}

function updateZoomLabel() {
  $('zoomLabel').textContent = `${Math.round(renderer.zoom * 100)}%`;
}

// ---------------- RENDERING UI ----------------

function loadPatternIntoDesigner(pat, opts = {}) {
  state.pattern = PatternApi.clonePattern(pat);
  state.activeColorIdx = Math.min(state.pattern.palette.length - 1, 1);
  if (state.activeColorIdx < 0) state.activeColorIdx = 0;
  state.activeStitchIdx = STITCH_BY_CODE[STITCH_CODES[state.pattern.stitchGrid[0] ?? 0]]?.index ?? 0;

  history.clear();
  renderer.activeRowNum = null;
  renderer.completedRows.clear();
  renderer.hoverCell = null;
  renderer.previewCells = null;
  renderer.userTransformed = false;

  // Smart symbol display for standard mixed-stitch charts
  const showSt = state.pattern.craftType === 'standard';
  renderer.options.showStitchSymbols = showSt;
  $('optStitchSymbols').checked = showSt;

  markDirty(!!opts.dirty);
  syncHeader();
  syncSettingsControls();
  renderPalette();
  renderStitches();
  renderInspector();
  updateUndoRedoButtons();
  updateRowBanner();
  updateStatusMeta();

  if (state.activeView === 'designer') {
    requestAnimationFrame(() => {
      renderer.fitToViewport(state.pattern);
      updateZoomLabel();
    });
  }
}

function syncHeader() {
  const p = state.pattern;
  $('patternTitleInput').value = p.title;
  $('projectsCountBadge').textContent = String(state.patterns.length);
  const listed = p.marketplace && p.marketplace.listed;
  const pill = $('listedStatusPill');
  pill.classList.toggle('hidden', !listed);
  if (listed) {
    pill.textContent = `Listed · ${formatUsd(p.marketplace.priceUsd)}`;
    $('btnPublishLabel').textContent = 'Manage Listing';
  } else {
    $('btnPublishLabel').textContent = 'Sell Pattern';
  }
}

function updateStatusMeta() {
  const p = state.pattern;
  const total = p.width * p.height;
  $('statusGridSize').textContent = `${p.width} × ${p.height} · ${total.toLocaleString()} sts`;
  const ratioLabel = p.gaugeRatio === 1 ? '1:1' : `1:${p.gaugeRatio}`;
  const dir = p.workingDirection === 'round' ? 'Round' : 'RS/WS';
  $('statusGaugeBadge').textContent = `${ratioLabel} · ${dir}`;
}

function syncSettingsControls() {
  const p = state.pattern;
  $('selCraftType').value = p.craftType || 'tapestry';
  $('selWorkingDir').value = p.workingDirection || 'flat';
  // Match closest preset or exact
  const selG = $('selGaugeRatio');
  const exact = [...selG.options].find((o) => Math.abs(parseFloat(o.value) - (p.gaugeRatio || 1)) < 0.01);
  if (exact) selG.value = exact.value;
  $('inpResizeW').value = p.width;
  $('inpResizeH').value = p.height;
}

function renderPalette() {
  const p = state.pattern;
  const stats = computePatternStats(p);
  const container = $('paletteList');
  container.innerHTML = p.palette.map((c, i) => {
    const count = stats.colors[i]?.count ?? 0;
    const isActive = i === state.activeColorIdx;
    const ink = contrastInk(c.hex);
    return `
      <div class="swatch-row ${isActive ? 'active' : ''}" data-cidx="${i}" role="button" tabindex="0" aria-pressed="${isActive}">
        <span class="swatch-chip" style="background:${escapeHtml(c.hex)};color:${ink}">${escapeHtml(c.symbol || '')}</span>
        <div class="swatch-info">
          <span class="swatch-name">${escapeHtml(c.name)}${i === 0 ? '<span class="bg-badge">BG</span>' : ''}</span>
          <span class="swatch-meta">${count.toLocaleString()} sts · ${escapeHtml(c.hex)}</span>
        </div>
        <button type="button" class="swatch-edit-btn" data-edit-cidx="${i}" title="Edit yarn shade & name" aria-label="Edit ${escapeHtml(c.name)}">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 1 1 3 3L7 19l-4 1 1-4L16.5 3.5z"/></svg>
        </button>
      </div>
    `;
  }).join('');
}

function renderStitches() {
  const container = $('stitchGrid');
  container.innerHTML = STITCHES.map((s, i) => `
    <button type="button" class="stitch-btn ${i === state.activeStitchIdx ? 'active' : ''}" data-sidx="${i}" title="${escapeHtml(s.name)} — ${escapeHtml(s.desc)}">
      ${stitchIconSvg(s.code, 17)}
      <span>${s.code}</span>
    </button>
  `).join('');
  $('activeStitchLabel').textContent = STITCHES[state.activeStitchIdx]?.code || 'SC';
}

function renderInspector() {
  if (state.inspectorTab === 'instructions') renderInstructionsPane();
  else if (state.inspectorTab === 'settings') renderYarnSummary();
  else if (state.inspectorTab === 'dev') renderDevJson();
}

function renderInstructionsPane() {
  const p = state.pattern;
  const { rows, onlyStitchCode } = generateInstructions(p, {
    format: state.instrFormat,
    topDown: state.instrTopDown,
  });

  // Foundation note
  const chCount = p.width + (onlyStitchCode === 'DC' ? 2 : 1);
  $('foundationNote').textContent = p.workingDirection === 'round'
    ? `Ch ${chCount}, join ring · Rnd 1 → ${p.height} (RS ←)`
    : `Ch ${chCount} · Odd RS ← · Even WS →`;

  // Progress bar
  const doneCount = [...renderer.completedRows].filter((r) => r >= 1 && r <= p.height).length;
  const pct = p.height > 0 ? Math.round((doneCount / p.height) * 100) : 0;
  $('progressText').textContent = `${doneCount} / ${p.height} rows`;
  $('progressFill').style.width = `${pct}%`;
  $('btnResetProgress').classList.toggle('hidden', doneCount === 0);

  // Build rows HTML
  const list = $('instructionsList');
  list.innerHTML = rows.map((r) => {
    const isActive = renderer.activeRowNum === r.rowNum;
    const isDone = renderer.completedRows.has(r.rowNum);
    const uniqueColors = [...new Set(r.runs.map((run) => run.cIdx))].slice(0, 6);
    const dots = uniqueColors.map((ci) => {
      const hex = p.palette[ci]?.hex || '#ccc';
      return `<span class="instr-dot" style="background:${escapeHtml(hex)}"></span>`;
    }).join('');
    return `
      <div class="instr-row ${isActive ? 'active' : ''} ${isDone ? 'done' : ''}" data-rownum="${r.rowNum}">
        <span class="instr-check" data-check-row="${r.rowNum}" title="Mark row complete">✓</span>
        <div class="instr-content">
          <div class="instr-head">
            <span class="instr-num">${r.meta.label} ${r.rowNum}</span>
            <span class="instr-side ${r.meta.side.toLowerCase()}">${r.meta.side} ${r.meta.arrow}</span>
            <span class="instr-dots">${dots}</span>
          </div>
          <div class="instr-text">${escapeHtml(r.text)}.</div>
        </div>
      </div>
    `;
  }).join('');
}

function updateRowBanner() {
  const banner = $('activeRowBanner');
  const rowNum = renderer.activeRowNum;
  if (!rowNum || rowNum < 1 || rowNum > state.pattern.height) {
    banner.classList.add('hidden');
    return;
  }
  const { rows } = generateInstructions(state.pattern, { format: state.instrFormat, topDown: false });
  const row = rows.find((r) => r.rowNum === rowNum);
  if (!row) { banner.classList.add('hidden'); return; }
  $('rbTag').textContent = `${row.meta.label} ${row.rowNum} · ${row.meta.side} ${row.meta.arrow}`;
  $('rbText').textContent = `${row.text}.`;
  const isDone = renderer.completedRows.has(rowNum);
  const doneBtn = $('rbDone');
  doneBtn.classList.toggle('done', isDone);
  doneBtn.textContent = isDone ? '✓ Completed' : '✓ Done';
  banner.classList.remove('hidden');
}

function renderYarnSummary() {
  const stats = computePatternStats(state.pattern);
  $('totalYardsBadge').textContent = `~${stats.totalYards} yd total`;
  const list = $('yarnSummaryList');
  list.innerHTML = stats.colors.map((c) => `
    <div class="ys-item">
      <div class="ys-top">
        <span class="ys-dot" style="background:${escapeHtml(c.hex)}"></span>
        <span class="ys-name">${escapeHtml(c.name)}</span>
        <span class="ys-val">${c.count} sts · ~${c.yards} yd</span>
      </div>
      <div class="ys-bar"><div style="width:${Math.max(c.count > 0 ? 3 : 0, c.pct).toFixed(1)}%;background:${escapeHtml(c.hex === '#FFFFFF' || c.hex === '#F6F0E6' ? '#B9AFA0' : c.hex)}"></div></div>
    </div>
  `).join('');
}

function renderDevJson() {
  const payload = toApiPayload(state.pattern);
  const compactStr = JSON.stringify(payload);
  const naiveBytes = state.pattern.width * state.pattern.height * 13; // ~"SC:#FFFFFF",
  const savedPct = Math.max(0, Math.round((1 - compactStr.length / Math.max(1, naiveBytes + 400)) * 100));

  const isPersisted = PatternApi.isPersistedId?.(payload.id);
  const verbEl = document.querySelector('.dev-endpoint .http-verb');
  if (verbEl) verbEl.textContent = isPersisted ? 'PUT' : 'POST';
  $('devPatternId').textContent = isPersisted ? payload.id : '';
  $('devMetrics').innerHTML = `
    <span class="dev-pill">${(compactStr.length / 1024).toFixed(1)} KB payload</span>
    <span class="dev-pill">~${savedPct}% leaner vs string grid</span>
    <span class="dev-pill">v${payload.schemaVersion}</span>
  `;

  // Pretty-print with compact grid rows for readability
  const preview = {
    ...payload,
    colorGrid: `[${payload.colorGrid.length} ints: ${payload.colorGrid.slice(0, 18).join(', ')}...]`,
    stitchGrid: `[${payload.stitchGrid.length} ints: ${payload.stitchGrid.slice(0, 18).join(', ')}...]`,
  };
  $('jsonPreview').textContent = JSON.stringify(preview, null, 2);
}

let inspectorTimer = null;
function afterGridMutated() {
  markDirty(true);
  updateUndoRedoButtons();
  renderer.scheduleRender(state.pattern);
  renderPalette();
  updateRowBanner();
  clearTimeout(inspectorTimer);
  inspectorTimer = setTimeout(() => renderInspector(), 35);
}

// ---------------- VIEWS (DESIGNER / PROJECTS / MARKETPLACE) ----------------

function switchView(viewName) {
  state.activeView = viewName;
  document.querySelectorAll('.view').forEach((v) => v.classList.remove('active'));
  $(`view-${viewName}`).classList.add('active');
  document.querySelectorAll('.view-tab').forEach((t) => t.classList.toggle('active', t.dataset.view === viewName));

  const isDesigner = viewName === 'designer';
  $('docMetaWrap').style.visibility = isDesigner ? 'visible' : 'hidden';
  $('designerActions').style.display = isDesigner ? 'flex' : 'none';

  if (isDesigner) {
    requestAnimationFrame(() => {
      if (!renderer.userTransformed) {
        renderer.fitToViewport(state.pattern);
        updateZoomLabel();
      } else {
        renderer.resize();
        renderer.scheduleRender(state.pattern);
      }
    });
  } else if (viewName === 'projects') {
    renderProjectsView();
  } else if (viewName === 'marketplace') {
    renderMarketplaceView();
  }
}

function renderProjectsView() {
  const list = state.patterns;
  const listedCount = list.filter((p) => p.marketplace?.listed).length;
  const totalStitches = list.reduce((s, p) => s + p.width * p.height, 0);
  const estSales = list.reduce((s, p) => s + (p.marketplace?.listed ? (p.marketplace.salesCount || 0) * (p.marketplace.priceUsd || 0) : 0), 0);

  $('projectsStatsStrip').innerHTML = `
    <div class="stat-card"><div class="stat-label">Saved Patterns</div><div class="stat-value">${list.length}</div></div>
    <div class="stat-card"><div class="stat-label">Listed for Sale</div><div class="stat-value">${listedCount}</div></div>
    <div class="stat-card"><div class="stat-label">Total Stitches</div><div class="stat-value">${totalStitches.toLocaleString()}</div></div>
    <div class="stat-card"><div class="stat-label">Demo Store Gross</div><div class="stat-value">${formatUsd(estSales)}</div></div>
  `;

  $('projectsGrid').innerHTML = list.map((p) => {
    const thumb = renderThumbnailDataUrl(p, 360, 248);
    const listed = p.marketplace && p.marketplace.listed;
    const isCurrent = state.pattern && p.id === state.pattern.id;
    const dots = p.palette.slice(0, 7).map((c) => `<span class="card-dot" style="background:${escapeHtml(c.hex)}" title="${escapeHtml(c.name)}"></span>`).join('');
    return `
      <article class="pattern-card">
        <div class="card-thumb-wrap" data-open-id="${escapeHtml(p.id)}">
          <img src="${thumb}" alt="${escapeHtml(p.title)}" />
          <span class="card-badge ${listed ? 'listed' : ''}">${listed ? 'Listed' : (isCurrent ? 'Open in Studio' : 'Draft')}</span>
          ${listed ? `<span class="card-price-tag">${formatUsd(p.marketplace.priceUsd)}</span>` : ''}
        </div>
        <div class="card-body">
          <h3 class="card-title">${escapeHtml(p.title)}</h3>
          <p class="card-sub">${p.width} × ${p.height} · ${p.workingDirection === 'round' ? 'Round' : 'Flat'} · Edited ${formatRelativeTime(p.updatedAt)}</p>
          <div class="card-palette-dots">${dots}</div>
          <div class="card-actions">
            <button type="button" class="btn btn-primary btn-sm" style="flex:1;" data-open-id="${escapeHtml(p.id)}">Open</button>
            <button type="button" class="btn btn-secondary btn-sm" data-dup-id="${escapeHtml(p.id)}">Duplicate</button>
            <button type="button" class="btn btn-ghost btn-sm danger-text" data-del-id="${escapeHtml(p.id)}" title="Delete pattern">Delete</button>
          </div>
        </div>
      </article>
    `;
  }).join('');
}

async function renderMarketplaceView() {
  const grid = $('marketplaceGrid');
  let filtered = [];
  try {
    filtered = await PatternApi.listMarketplace(state.patterns, state.mktCategory, state.mktSearch);
  } catch (err) {
    grid.innerHTML = `<p style="color:var(--danger);grid-column:1/-1;padding:24px 0;">${escapeHtml(err.message)}</p>`;
    return;
  }

  if (filtered.length === 0) {
    grid.innerHTML = `<p style="color:var(--ink-secondary);grid-column:1/-1;padding:24px 0;">No marketplace patterns match your filter yet.</p>`;
    return;
  }

  grid.innerHTML = filtered.map((item) => {
    const thumb = item.previewSvgDataUrl || renderThumbnailDataUrl(item, 360, 248);
    const mp = item.marketplace;
    const bought = item.isPurchased || state.purchasedIds.has(item.id);
    const badge = item.isMine ? 'Your Listing' : (bought ? 'Purchased' : mp.skillLevel);
    const badgeClass = item.isMine ? 'mine' : (bought ? 'listed' : '');
    return `
      <article class="pattern-card">
        <div class="card-thumb-wrap" data-mkt-id="${escapeHtml(item.id)}">
          <img src="${thumb}" alt="${escapeHtml(item.title)}" />
          <span class="card-badge ${badgeClass}">${escapeHtml(badge)}</span>
          <span class="card-price-tag">${formatUsd(mp.priceUsd)}</span>
        </div>
        <div class="card-body">
          <h3 class="card-title">${escapeHtml(item.title)}</h3>
          <div class="mkt-meta-row">
            <span>by <strong>${escapeHtml(item.author)}</strong></span>
            <span><span class="rating-star">★</span> ${(item.rating || 5).toFixed(1)} (${item.salesCount ?? 0})</span>
          </div>
          <p class="card-sub">${escapeHtml(mp.category)} · ${item.width}×${item.height} · ${item.palette.length} yarns · Instant PDF</p>
          <div class="card-actions">
            <button type="button" class="btn btn-secondary btn-sm" style="flex:1;" data-mkt-id="${escapeHtml(item.id)}">Preview Listing</button>
          </div>
        </div>
      </article>
    `;
  }).join('');
}

// ---------------- CANVAS DRAWING OPERATIONS ----------------

function applyCell(x, y, tool) {
  const p = state.pattern;
  if (x < 0 || y < 0 || x >= p.width || y >= p.height) return false;
  const idx = y * p.width + x;
  let changed = false;

  if (tool === 'eraser') {
    if (state.paintMode !== 'stitch' && p.colorGrid[idx] !== 0) {
      p.colorGrid[idx] = 0;
      changed = true;
    }
    if (state.paintMode !== 'color' && p.stitchGrid[idx] !== 0) {
      p.stitchGrid[idx] = 0;
      changed = true;
    }
    return changed;
  }

  // pencil / shape
  if (state.paintMode !== 'stitch' && p.colorGrid[idx] !== state.activeColorIdx) {
    p.colorGrid[idx] = state.activeColorIdx;
    changed = true;
  }
  if (state.paintMode !== 'color' && p.stitchGrid[idx] !== state.activeStitchIdx) {
    p.stitchGrid[idx] = state.activeStitchIdx;
    changed = true;
  }
  return changed;
}

function paintPoints(points, tool) {
  const expanded = expandWithSymmetry(points, state.pattern.width, state.pattern.height);
  let any = false;
  for (const pt of expanded) {
    if (applyCell(pt.x, pt.y, tool)) any = true;
  }
  return any;
}

function floodFill(startX, startY) {
  const p = state.pattern;
  const seeds = expandWithSymmetry([{ x: startX, y: startY }], p.width, p.height);
  const byStitch = state.paintMode === 'stitch';
  const snap = HistoryManager.snapshot(p);
  let changedAny = false;

  for (const seed of seeds) {
    const sIdx = seed.y * p.width + seed.x;
    const targetVal = byStitch ? p.stitchGrid[sIdx] : p.colorGrid[sIdx];
    const replaceColor = state.activeColorIdx;
    const replaceStitch = state.activeStitchIdx;
    if (byStitch && targetVal === replaceStitch) continue;
    if (!byStitch && targetVal === replaceColor && (state.paintMode === 'color' || p.stitchGrid[sIdx] === replaceStitch)) continue;

    const visited = new Uint8Array(p.width * p.height);
    const queue = [seed.x, seed.y];
    visited[sIdx] = 1;

    let head = 0;
    while (head < queue.length) {
      const cx = queue[head++];
      const cy = queue[head++];
      const i = cy * p.width + cx;
      if (state.paintMode !== 'stitch' && p.colorGrid[i] !== replaceColor) {
        p.colorGrid[i] = replaceColor;
        changedAny = true;
      }
      if (state.paintMode !== 'color' && p.stitchGrid[i] !== replaceStitch) {
        p.stitchGrid[i] = replaceStitch;
        changedAny = true;
      }

      const neighbors = [[cx + 1, cy], [cx - 1, cy], [cx, cy + 1], [cx, cy - 1]];
      for (const [nx, ny] of neighbors) {
        if (nx < 0 || ny < 0 || nx >= p.width || ny >= p.height) continue;
        const ni = ny * p.width + nx;
        if (visited[ni]) continue;
        const v = byStitch ? p.stitchGrid[ni] : p.colorGrid[ni];
        if (v === targetVal) {
          visited[ni] = 1;
          queue.push(nx, ny);
        }
      }
    }
  }

  if (changedAny) {
    history.undoStack.push(snap);
    if (history.undoStack.length > history.limit) history.undoStack.shift();
    history.redoStack = [];
    afterGridMutated();
  }
}

function pickFromCell(cell, switchBack = true) {
  const p = state.pattern;
  const idx = cell.y * p.width + cell.x;
  state.activeColorIdx = p.colorGrid[idx] ?? 0;
  state.activeStitchIdx = p.stitchGrid[idx] ?? 0;
  renderPalette();
  renderStitches();
  const cName = p.palette[state.activeColorIdx]?.name || 'Color';
  const sCode = STITCH_CODES[state.activeStitchIdx] || 'SC';
  showToast(`Picked ${cName} · ${sCode}`, 1400);
  if (switchBack) setTool('pencil');
}

function setTool(tool) {
  state.activeTool = tool;
  document.querySelectorAll('.tool-btn[data-tool]').forEach((b) => {
    b.classList.toggle('active', b.dataset.tool === tool);
  });
  $('rectOptions').style.display = tool === 'rect' ? 'flex' : 'none';
  renderer.previewCells = null;
  renderer.scheduleRender(state.pattern);
  updateCursor();
}

function syncSymmetryUi() {
  $('btnSymH').classList.toggle('active', renderer.symmetry.h || renderer.symmetry.v);
  $('segSymH').classList.toggle('active', renderer.symmetry.h);
  $('segSymV').classList.toggle('active', renderer.symmetry.v);
  renderer.scheduleRender(state.pattern);
}

// ---------------- MODALS ----------------

function openModal(id) {
  const backdrop = $('modalBackdrop');
  backdrop.querySelectorAll('.modal').forEach((m) => m.classList.add('hidden'));
  const target = $(id);
  if (!target) return;
  target.classList.remove('hidden');
  backdrop.classList.remove('hidden');
}

function closeModals() {
  $('modalBackdrop').classList.add('hidden');
  $('modalBackdrop').querySelectorAll('.modal').forEach((m) => m.classList.add('hidden'));
}

// Color Modal
function openColorModal(index = -1) {
  state.editingColorIdx = index;
  const isNew = index < 0;
  $('colorModalTitle').textContent = isNew ? 'Add Yarn Color' : (index === 0 ? 'Edit Background Yarn' : 'Edit Yarn Color');
  const existing = isNew ? null : state.pattern.palette[index];
  const hex = existing ? existing.hex : '#4B6B8A';
  const name = existing ? existing.name : guessYarnName(hex, new Set(state.pattern.palette.map((c) => c.name)));
  state.selectedSymbol = existing ? existing.symbol : nextAvailableSymbol(state.pattern.palette);

  $('inpColorHexPicker').value = hex.toLowerCase();
  $('inpColorHex').value = hex;
  $('inpColorName').value = name;
  $('btnDeleteColor').classList.toggle('hidden', isNew || index === 0 || state.pattern.palette.length <= 2);

  renderSymbolPicker();
  openModal('modal-color');
}

function renderSymbolPicker() {
  const syms = COLOR_SYMBOLS;
  $('symbolPicker').innerHTML = syms.map((s) => `
    <button type="button" class="sym-btn ${s === state.selectedSymbol ? 'active' : ''}" data-sym="${escapeHtml(s)}" title="${s === ' ' ? 'Blank' : s}">
      ${s === ' ' ? '·' : escapeHtml(s)}
    </button>
  `).join('');
}

// Export Modal
function getExportOpts() {
  return {
    showGrid: $('expGrid').checked,
    showStitchSymbols: $('expStitchSym').checked,
    showColorSymbols: $('expColorSym').checked,
    showDirections: $('expDirections').checked,
    includeLegend: $('expLegend').checked,
  };
}

function refreshExportPreview() {
  const opts = getExportOpts();
  $('exportPreviewImg').src = buildExportPng(state.pattern, { ...opts, scale: 1.5 });
  const vis = state.pattern.visibility || 'private';
  $('selVisibility').value = vis;
  const token = state.pattern.shareToken || '';
  const openLink = $('lnkOpenShareUrl');
  if (vis === 'private') {
    $('inpShareUrl').value = 'Private — switch visibility to Unlisted or Public';
    openLink?.classList.add('hidden');
  } else if (!token || !PatternApi.isPersistedId?.(state.pattern.id)) {
    $('inpShareUrl').value = 'Click Copy or Save to generate a live share URL';
    openLink?.classList.add('hidden');
  } else {
    const url = `${window.location.origin}/p/${encodeURIComponent(token)}`;
    $('inpShareUrl').value = url;
    if (openLink) {
      openLink.href = url;
      openLink.classList.remove('hidden');
    }
  }
}

// Image -> Chart Modal
let imgDebounce = null;
function setImageSource(canvasOrImg, name) {
  state.imgSource = canvasOrImg;
  state.imgSourceName = name || 'Imported Image';

  const oc = $('imgOrigCanvas');
  const octx = oc.getContext('2d');
  const sw = canvasOrImg.naturalWidth || canvasOrImg.width || 240;
  const sh = canvasOrImg.naturalHeight || canvasOrImg.height || 240;
  const scale = Math.min(240 / sw, 240 / sh);
  oc.width = Math.max(80, Math.round(sw * scale));
  oc.height = Math.max(80, Math.round(sh * scale));
  octx.fillStyle = '#FFFFFF';
  octx.fillRect(0, 0, oc.width, oc.height);
  octx.drawImage(canvasOrImg, 0, 0, oc.width, oc.height);

  runImageConversion();
}

function runImageConversion() {
  if (!state.imgSource) return;
  const sw = state.imgSource.naturalWidth || state.imgSource.width || 240;
  const sh = state.imgSource.naturalHeight || state.imgSource.height || 240;
  const targetW = parseInt($('imgTargetW').value, 10);
  const maxColors = parseInt($('imgMaxColors').value, 10);
  const contrast = parseInt($('imgContrast').value, 10);
  const brightness = parseInt($('imgBrightness').value, 10);
  const dither = $('imgDither').checked;
  const matchGauge = $('imgMatchGauge').checked;
  const ratio = matchGauge ? (state.pattern?.gaugeRatio || 1) : 1;

  // Height adjusted so tall stitches don't stretch the image vertically
  const targetH = Math.max(6, Math.min(120, Math.round((targetW * (sh / sw)) / ratio)));

  $('imgTargetWVal').textContent = `${targetW} sts`;
  $('imgMaxColorsVal').textContent = `${maxColors} colors`;
  $('imgContrastVal').textContent = String(contrast);
  $('imgBrightnessVal').textContent = String(brightness);
  $('imgResultDims').textContent = `${targetW} × ${targetH}`;

  const res = convertImageToChart(state.imgSource, {
    targetWidth: targetW,
    targetHeight: targetH,
    maxColors,
    brightness,
    contrast,
    dither,
  });
  state.imgResult = res;

  // Render preview canvas
  const pc = $('imgChartCanvas');
  const maxDim = 340;
  const cellW = Math.max(3, Math.floor(maxDim / Math.max(res.width, res.height * ratio)));
  const cellH = Math.max(3, Math.round(cellW * ratio));
  pc.width = res.width * cellW;
  pc.height = res.height * cellH;
  const ctx = pc.getContext('2d');
  for (let y = 0; y < res.height; y++) {
    for (let x = 0; x < res.width; x++) {
      const col = res.palette[res.colorGrid[y * res.width + x]];
      ctx.fillStyle = col.hex;
      ctx.fillRect(x * cellW, y * cellH, cellW, cellH);
    }
  }
  if (cellW >= 5) {
    ctx.strokeStyle = 'rgba(35,31,27,0.18)';
    ctx.lineWidth = 0.7;
    for (let x = 1; x < res.width; x++) {
      ctx.beginPath(); ctx.moveTo(x * cellW + 0.5, 0); ctx.lineTo(x * cellW + 0.5, pc.height); ctx.stroke();
    }
    for (let y = 1; y < res.height; y++) {
      ctx.beginPath(); ctx.moveTo(0, y * cellH + 0.5); ctx.lineTo(pc.width, y * cellH + 0.5); ctx.stroke();
    }
  }

  $('imgDetectedPalette').innerHTML = res.palette.map((c) => `
    <span class="det-chip"><span style="background:${escapeHtml(c.hex)}"></span>${escapeHtml(c.name)}</span>
  `).join('');
}

function scheduleImageConversion() {
  clearTimeout(imgDebounce);
  imgDebounce = setTimeout(runImageConversion, 40);
}

// Publish Modal
function openPublishModal() {
  const p = state.pattern;
  const mp = p.marketplace || {};
  $('publishModalTitle').textContent = mp.listed ? 'Manage Marketplace Listing' : 'Sell on Loopcraft Marketplace';
  $('publishThumb').src = renderThumbnailDataUrl(p, 300, 232);
  $('pubTitle').value = p.title;
  $('pubCategory').value = mp.category || 'Home Decor';
  $('pubSkill').value = mp.skillLevel || 'Beginner';
  $('pubDesc').value = mp.description || p.description || '';
  $('pubPrice').value = mp.priceUsd !== undefined ? mp.priceUsd.toFixed(2) : '6.50';
  $('pubPreviewRows').value = mp.previewRows || 3;
  $('btnUnpublish').classList.toggle('hidden', !mp.listed);
  $('btnConfirmPublish').textContent = mp.listed ? 'Update Listing' : 'Publish Listing';
  updatePayoutBreakdown();
  openModal('modal-publish');
}

function updatePayoutBreakdown() {
  const price = Math.max(0, parseFloat($('pubPrice').value) || 0);
  if (price === 0) {
    $('payoutBreakdown').innerHTML = `
      <div class="payout-line"><span>List Price</span><strong class="mono">Free ($0.00)</strong></div>
      <div class="payout-line"><span>Platform &amp; Processing Fees</span><span class="mono">$0.00</span></div>
      <div class="payout-line total"><span>Great for growing your designer following!</span></div>
    `;
    return;
  }
  const platformFee = price * 0.12;
  const stripeFee = price * 0.029 + 0.30;
  const net = Math.max(0, price - platformFee - stripeFee);
  $('payoutBreakdown').innerHTML = `
    <div class="payout-line"><span>List Price (USD)</span><span class="mono">$${price.toFixed(2)}</span></div>
    <div class="payout-line"><span>Loopcraft Platform Fee (12%)</span><span class="mono">−$${platformFee.toFixed(2)}</span></div>
    <div class="payout-line"><span>Est. Card Processing (2.9% + $0.30)</span><span class="mono">−$${stripeFee.toFixed(2)}</span></div>
    <div class="payout-line total"><span>Estimated Creator Payout</span><span class="mono">$${net.toFixed(2)}</span></div>
  `;
}

// Marketplace Listing Detail Modal (supports server-gated paid listings where full grids are omitted)
function openListingDetail(item) {
  const mp = item.marketplace;
  const hasFull = item.hasFullAccess !== false && Array.isArray(item.colorGrid) && item.colorGrid.length === item.width * item.height;
  const thumb = hasFull ? renderThumbnailDataUrl(item, 560, 420) : item.previewSvgDataUrl;
  const totalStitches = item.width * item.height;
  const totalYards = item.totalYards ?? (hasFull ? computePatternStats(item).totalYards : 0);
  const teaser = Array.isArray(item.previewTeaserRows) && item.previewTeaserRows.length > 0
    ? item.previewTeaserRows.map((r) => ({ rowNum: r.rowNum, meta: { label: r.label, side: r.side, arrow: r.arrow }, text: r.text }))
    : (hasFull ? generateInstructions(item, { format: 'verbose', topDown: false }).rows.slice(0, mp.previewRows || 3) : []);
  const previewCount = teaser.length;
  const remaining = Math.max(0, item.height - previewCount);
  const bought = item.isPurchased || state.purchasedIds.has(item.id) || item.isMine;
  const demoCheckoutEnabled = window.LOOPCRAFT_CONFIG?.demoCheckoutEnabled !== false;

  $('listingTitle').textContent = item.title;
  $('listingAuthorLine').textContent = `by ${item.author} (${item.authorHandle || '@designer'}) · ★ ${(item.rating || 5).toFixed(1)} · ${item.salesCount ?? 0} downloads`;

  const yarnList = Array.isArray(item.yarnSummary) && item.yarnSummary.length > 0
    ? item.yarnSummary
    : (hasFull ? computePatternStats(item).colors.filter((c) => c.count > 0) : item.palette.map((c) => ({ ...c, yards: '?' })));
  const swatches = yarnList.map((c) => `
    <span class="det-chip"><span style="background:${escapeHtml(c.hex)}"></span>${escapeHtml(c.name)} (~${c.yards} yd)</span>
  `).join('');

  $('listingDetailBody').innerHTML = `
    <div class="listing-grid">
      <div>
        <div class="listing-img-box"><img src="${thumb}" alt="${escapeHtml(item.title)}" /></div>
        ${!hasFull ? `<div class="locked-note"><strong>Server-protected listing:</strong> Full stitch arrays are withheld by <code>GET /api/marketplace</code> until purchased.</div>` : ''}
        <div class="teaser-box">
          <strong>Free Written Instruction Preview (Rows 1–${previewCount})</strong>
          ${teaser.map((r) => `<div style="margin-top:4px;"><span class="mono" style="color:var(--accent);font-weight:700;">${r.meta.label} ${r.rowNum} [${r.meta.side} ${r.meta.arrow}]:</span> ${escapeHtml(r.text)}.</div>`).join('')}
          ${remaining > 0 && !bought ? `<div class="teaser-locked">🔒 ${remaining} more rows + full chart grid unlock upon purchase.</div>` : ''}
        </div>
      </div>
      <div>
        <div class="listing-price-bar">
          <span class="listing-price">${formatUsd(mp.priceUsd)}</span>
          <span class="mini-badge">${escapeHtml(mp.skillLevel)} · ${escapeHtml(mp.category)}</span>
        </div>
        <p style="margin:0 0 12px;color:var(--ink-secondary);line-height:1.5;font-size:13px;">${escapeHtml(mp.description || '')}</p>
        <div class="listing-specs">
          <div><span>Dimensions</span><strong>${item.width} sts × ${item.height} rows</strong></div>
          <div><span>Total Stitches</span><strong>${totalStitches.toLocaleString()}</strong></div>
          <div><span>Est. Yarn</span><strong>~${totalYards} yd</strong></div>
          <div><span>Construction</span><strong>${item.workingDirection === 'round' ? 'In the round' : 'Flat (RS/WS)'}</strong></div>
        </div>
        <div class="field-group">
          <label>Yarn Palette</label>
          <div class="detected-palette">${swatches}</div>
        </div>
        <div style="display:flex;flex-direction:column;gap:8px;margin-top:16px;">
          ${item.isMine
            ? `<button type="button" class="btn btn-primary" id="btnListingOpenMine">Open &amp; Edit in Designer</button>`
            : (bought || mp.priceUsd <= 0
                ? `<button type="button" class="btn btn-primary" id="btnListingClone">✓ ${mp.priceUsd <= 0 ? 'Free' : 'Unlocked'} — Clone Copy to My Patterns</button>`
                : (demoCheckoutEnabled
                    ? `<button type="button" class="btn btn-primary" id="btnListingBuy">Buy Pattern — ${formatUsd(mp.priceUsd)} (Demo Checkout)</button>`
                    : `<button type="button" class="btn btn-secondary" disabled>Live payments not yet configured</button>`))
          }
        </div>
        <p class="hint-text" style="margin-top:8px;">Demo checkout records a real <code>PatternOrder</code> row via <code>POST /api/marketplace/{id}/demo-purchase</code> and unlocks the chart grid immediately. Wire Stripe Connect / Paystack before production.</p>
      </div>
    </div>
  `;

  $('btnListingOpenMine')?.addEventListener('click', () => {
    const found = state.patterns.find((p) => p.id === item.id);
    if (found) loadPatternIntoDesigner(found);
    closeModals();
    switchView('designer');
  });

  $('btnListingBuy')?.addEventListener('click', async (e) => {
    const btn = e.currentTarget;
    btn.disabled = true;
    btn.textContent = 'Processing demo order...';
    try {
      const res = await PatternApi.demoPurchase(item.id);
      state.purchasedIds.add(item.id);
      showToast(`Order recorded! "${item.title}" unlocked.`, 2800);
      await renderMarketplaceView();
      openListingDetail(res.listing);
    } catch (err) {
      btn.disabled = false;
      btn.textContent = `Buy Pattern — ${formatUsd(mp.priceUsd)} (Demo Checkout)`;
      showToast(err.message, 3200);
    }
  });

  $('btnListingClone')?.addEventListener('click', async () => {
    try {
      const saved = await PatternApi.duplicatePattern(item.id);
      state.patterns = await PatternApi.listPatterns();
      loadPatternIntoDesigner(saved);
      closeModals();
      switchView('designer');
      showToast('Cloned to My Patterns & opened in Designer.');
    } catch (err) {
      showToast(err.message, 3200);
    }
  });

  openModal('modal-listing');
}

// ---------------- GRID RESIZE & TRANSFORMS ----------------

function resizePatternCentered(newW, newH) {
  const p = state.pattern;
  const w = Math.max(4, Math.min(120, Math.round(newW)));
  const h = Math.max(4, Math.min(120, Math.round(newH)));
  if (w === p.width && h === p.height) return;

  history.push(p);
  const nextC = new Array(w * h).fill(0);
  const nextS = new Array(w * h).fill(0);
  const offX = Math.floor((w - p.width) / 2);
  const offY = Math.floor((h - p.height) / 2);

  for (let y = 0; y < p.height; y++) {
    const ny = y + offY;
    if (ny < 0 || ny >= h) continue;
    for (let x = 0; x < p.width; x++) {
      const nx = x + offX;
      if (nx < 0 || nx >= w) continue;
      nextC[ny * w + nx] = p.colorGrid[y * p.width + x];
      nextS[ny * w + nx] = p.stitchGrid[y * p.width + x];
    }
  }
  p.width = w;
  p.height = h;
  p.colorGrid = nextC;
  p.stitchGrid = nextS;
  renderer.activeRowNum = null;
  renderer.completedRows.clear();
  updateStatusMeta();
  syncSettingsControls();
  renderer.fitToViewport(p);
  updateZoomLabel();
  afterGridMutated();
  showToast(`Resized chart to ${w} × ${h}`);
}

function flipPattern(axis) {
  const p = state.pattern;
  history.push(p);
  const nextC = p.colorGrid.slice();
  const nextS = p.stitchGrid.slice();
  for (let y = 0; y < p.height; y++) {
    for (let x = 0; x < p.width; x++) {
      const sx = axis === 'h' ? p.width - 1 - x : x;
      const sy = axis === 'v' ? p.height - 1 - y : y;
      nextC[y * p.width + x] = p.colorGrid[sy * p.width + sx];
      nextS[y * p.width + x] = p.stitchGrid[sy * p.width + sx];
    }
  }
  p.colorGrid = nextC;
  p.stitchGrid = nextS;
  afterGridMutated();
  showToast(axis === 'h' ? 'Flipped horizontally' : 'Flipped vertically', 1400);
}

// ---------------- EVENT WIRING ----------------

function populateStaticSelects() {
  const craftOpts = CRAFT_TYPES.map((c) => `<option value="${c.id}">${escapeHtml(c.label)}</option>`).join('');
  $('selCraftType').innerHTML = craftOpts;
  $('newCraft').innerHTML = craftOpts;

  const gaugeOpts = GAUGE_PRESETS.map((g) => `<option value="${g.ratio}">${escapeHtml(g.label)}</option>`).join('');
  $('selGaugeRatio').innerHTML = gaugeOpts;
  $('newGauge').innerHTML = gaugeOpts;

  $('newStitch').innerHTML = STITCHES.map((s, i) => `<option value="${i}">${s.code} — ${escapeHtml(s.name)}</option>`).join('');

  $('yarnPresetSwatches').innerHTML = YARN_PRESETS.map((y) => `
    <button type="button" class="preset-dot" style="background:${y.hex}" data-phex="${y.hex}" data-pname="${escapeHtml(y.name)}" title="${escapeHtml(y.name)}"></button>
  `).join('');
}

async function saveCurrentPattern(silent = false) {
  const title = $('patternTitleInput').value.trim() || 'Untitled Pattern';
  state.pattern.title = title;
  const saveBtn = $('btnSavePattern');
  if (saveBtn) saveBtn.disabled = true;
  try {
    const saved = await PatternApi.savePattern(state.pattern);
    state.pattern.id = saved.id;
    state.pattern.updatedAt = saved.updatedAt;
    state.pattern.shareToken = saved.shareToken;
    state.pattern.concurrencyStamp = saved.concurrencyStamp;
    state.pattern.visibility = saved.visibility;
    state.pattern.marketplace = saved.marketplace;
    state.patterns = await PatternApi.listPatterns();
    markDirty(false);
    syncHeader();
    if (state.inspectorTab === 'dev') renderDevJson();
    if (!silent) showToast(`Saved "${title}"`);
    return true;
  } catch (err) {
    showToast(err.message || 'Save failed', 3600);
    return false;
  } finally {
    if (saveBtn) saveBtn.disabled = false;
  }
}

function bindEvents() {
  // View navigation
  document.querySelectorAll('.view-tab').forEach((btn) => {
    btn.addEventListener('click', () => switchView(btn.dataset.view));
  });
  $('brandHome').addEventListener('click', (e) => {
    e.preventDefault();
    switchView('designer');
  });

  // Title input
  $('patternTitleInput').addEventListener('input', (e) => {
    state.pattern.title = e.target.value;
    markDirty(true);
    if (state.inspectorTab === 'dev') renderDevJson();
  });

  // Top bar actions
  $('btnUndo').addEventListener('click', () => {
    if (history.undo(state.pattern)) {
      syncSettingsControls();
      updateStatusMeta();
      afterGridMutated();
      showToast('Undone', 900);
    }
  });
  $('btnRedo').addEventListener('click', () => {
    if (history.redo(state.pattern)) {
      syncSettingsControls();
      updateStatusMeta();
      afterGridMutated();
      showToast('Redone', 900);
    }
  });
  $('btnSavePattern').addEventListener('click', () => saveCurrentPattern(false));
  $('btnToggleInspector').addEventListener('click', () => {
    const rail = $('rightInspector');
    if (window.innerWidth <= 900) rail.classList.toggle('force-open');
    else rail.classList.toggle('collapsed');
    setTimeout(() => { renderer.resize(); renderer.scheduleRender(state.pattern); }, 40);
  });

  // Tools
  document.querySelectorAll('.tool-btn[data-tool]').forEach((btn) => {
    btn.addEventListener('click', () => setTool(btn.dataset.tool));
  });
  $('chkRectFilled').addEventListener('change', (e) => { state.rectFilled = e.target.checked; });

  $('btnSymH').addEventListener('click', () => {
    const on = !(renderer.symmetry.h || renderer.symmetry.v);
    renderer.symmetry.h = on;
    if (!on) renderer.symmetry.v = false;
    syncSymmetryUi();
    showToast(on ? 'Horizontal mirror ON' : 'Symmetry OFF', 1200);
  });
  $('segSymH').addEventListener('click', () => {
    renderer.symmetry.h = !renderer.symmetry.h;
    syncSymmetryUi();
  });
  $('segSymV').addEventListener('click', () => {
    renderer.symmetry.v = !renderer.symmetry.v;
    syncSymmetryUi();
  });

  $('paintModeSeg').addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-mode]');
    if (!btn) return;
    state.paintMode = btn.dataset.mode;
    $('paintModeSeg').querySelectorAll('button').forEach((b) => b.classList.toggle('active', b === btn));
  });

  // Palette click & edit
  $('paletteList').addEventListener('click', (e) => {
    const editBtn = e.target.closest('[data-edit-cidx]');
    if (editBtn) {
      e.stopPropagation();
      openColorModal(parseInt(editBtn.dataset.editCidx, 10));
      return;
    }
    const row = e.target.closest('.swatch-row[data-cidx]');
    if (row) {
      state.activeColorIdx = parseInt(row.dataset.cidx, 10);
      if (state.activeTool === 'eraser') setTool('pencil');
      renderPalette();
    }
  });
  $('btnAddColor').addEventListener('click', () => openColorModal(-1));

  // Color modal events
  $('inpColorHexPicker').addEventListener('input', (e) => {
    $('inpColorHex').value = e.target.value.toUpperCase();
  });
  $('inpColorHex').addEventListener('input', (e) => {
    const v = e.target.value.trim();
    if (/^#?[0-9a-fA-F]{6}$/.test(v)) {
      $('inpColorHexPicker').value = normalizeHex(v).toLowerCase();
    }
  });
  $('symbolPicker').addEventListener('click', (e) => {
    const btn = e.target.closest('.sym-btn');
    if (!btn) return;
    state.selectedSymbol = btn.dataset.sym;
    renderSymbolPicker();
  });
  $('yarnPresetSwatches').addEventListener('click', (e) => {
    const dot = e.target.closest('.preset-dot');
    if (!dot) return;
    const hex = dot.dataset.phex;
    $('inpColorHex').value = hex;
    $('inpColorHexPicker').value = hex.toLowerCase();
    $('inpColorName').value = dot.dataset.pname;
  });
  $('btnSaveColor').addEventListener('click', () => {
    const hex = normalizeHex($('inpColorHex').value);
    const name = $('inpColorName').value.trim() || guessYarnName(hex);
    const symbol = state.selectedSymbol;
    history.push(state.pattern);
    if (state.editingColorIdx < 0) {
      state.pattern.palette.push({ name, hex, symbol });
      state.activeColorIdx = state.pattern.palette.length - 1;
      showToast(`Added "${name}" to yarn palette`);
    } else {
      state.pattern.palette[state.editingColorIdx] = { name, hex, symbol };
      showToast(`Updated "${name}" across chart`);
    }
    closeModals();
    afterGridMutated();
  });
  $('btnDeleteColor').addEventListener('click', () => {
    const idx = state.editingColorIdx;
    if (idx <= 0 || state.pattern.palette.length <= 2) return;
    history.push(state.pattern);
    state.pattern.palette.splice(idx, 1);
    for (let i = 0; i < state.pattern.colorGrid.length; i++) {
      const c = state.pattern.colorGrid[i];
      if (c === idx) state.pattern.colorGrid[i] = 0;
      else if (c > idx) state.pattern.colorGrid[i] = c - 1;
    }
    if (state.activeColorIdx >= state.pattern.palette.length) state.activeColorIdx = 0;
    closeModals();
    afterGridMutated();
    showToast('Color removed (cells remapped to background)');
  });

  // Stitches
  $('stitchGrid').addEventListener('click', (e) => {
    const btn = e.target.closest('.stitch-btn[data-sidx]');
    if (!btn) return;
    state.activeStitchIdx = parseInt(btn.dataset.sidx, 10);
    renderStitches();
    // Auto-show stitch symbols if picking a non-SC stitch in stitch/both mode
    if (state.activeStitchIdx > 0 && !renderer.options.showStitchSymbols) {
      renderer.options.showStitchSymbols = true;
      $('optStitchSymbols').checked = true;
      renderer.scheduleRender(state.pattern);
      showToast('Enabled stitch symbols overlay', 1500);
    }
  });

  // Display options
  const bindOpt = (id, key) => {
    $(id).addEventListener('change', (e) => {
      renderer.options[key] = e.target.checked;
      renderer.scheduleRender(state.pattern);
    });
  };
  bindOpt('optStitchSymbols', 'showStitchSymbols');
  bindOpt('optColorSymbols', 'showColorSymbols');
  bindOpt('optGrid', 'showGrid');
  bindOpt('optNumbers', 'showNumbers');
  bindOpt('optDirections', 'showDirections');

  // Canvas pointer events
  const canvas = $('chartCanvas');
  canvas.addEventListener('contextmenu', (e) => e.preventDefault());

  canvas.addEventListener('pointerdown', (e) => {
    canvas.setPointerCapture(e.pointerId);
    ptr.down = true;
    ptr.lastClientX = e.clientX;
    ptr.lastClientY = e.clientY;

    // Middle click, Space+drag, or Pan tool
    if (e.button === 1 || ptr.spaceHeld || state.activeTool === 'pan') {
      ptr.mode = 'pan';
      updateCursor();
      return;
    }

    const cell = renderer.clientToCell(state.pattern, e.clientX, e.clientY);
    if (!cell) {
      ptr.mode = null;
      return;
    }

    // Right click -> quick eyedropper
    if (e.button === 2) {
      pickFromCell(cell, false);
      ptr.down = false;
      return;
    }

    if (state.activeTool === 'eyedropper') {
      pickFromCell(cell, true);
      ptr.down = false;
      return;
    }

    if (state.activeTool === 'fill') {
      floodFill(cell.x, cell.y);
      ptr.down = false;
      return;
    }

    if (state.activeTool === 'line' || state.activeTool === 'rect') {
      ptr.mode = 'shape';
      ptr.startCell = cell;
      ptr.lastCell = cell;
      const pts = expandWithSymmetry([cell], state.pattern.width, state.pattern.height);
      renderer.previewCells = pts.map((pt) => ({ ...pt, colorIdx: state.activeColorIdx, stitchIdx: state.activeStitchIdx }));
      renderer.scheduleRender(state.pattern);
      return;
    }

    // Pencil or Eraser
    ptr.mode = 'draw';
    ptr.lastCell = cell;
    ptr.pendingSnap = HistoryManager.snapshot(state.pattern);
    ptr.mutated = paintPoints([cell], state.activeTool);
    if (ptr.mutated) renderer.scheduleRender(state.pattern);
  });

  canvas.addEventListener('pointermove', (e) => {
    if (ptr.down && ptr.mode === 'pan') {
      renderer.panX += e.clientX - ptr.lastClientX;
      renderer.panY += e.clientY - ptr.lastClientY;
      renderer.userTransformed = true;
      ptr.lastClientX = e.clientX;
      ptr.lastClientY = e.clientY;
      renderer.scheduleRender(state.pattern);
      return;
    }

    const cell = renderer.clientToCell(state.pattern, e.clientX, e.clientY);
    const prevHover = renderer.hoverCell;
    renderer.hoverCell = cell;

    if (cell) {
      const p = state.pattern;
      const rowNum = canvasYToRowNum(cell.y, p.height);
      const colNum = p.width - cell.x;
      const meta = getRowMeta(rowNum, p.workingDirection);
      const idx = cell.y * p.width + cell.x;
      const col = p.palette[p.colorGrid[idx] ?? 0];
      const st = STITCH_CODES[p.stitchGrid[idx] ?? 0];
      $('statusHover').textContent = `${meta.label} ${rowNum} (${meta.side} ${meta.arrow}) · Col ${colNum} · ${col?.name || ''} · ${st}`;
    } else {
      $('statusHover').textContent = 'Hover chart to inspect · Right-click to pick color';
    }

    if (ptr.down && ptr.mode === 'draw' && cell) {
      const line = ptr.lastCell ? bresenham(ptr.lastCell.x, ptr.lastCell.y, cell.x, cell.y) : [cell];
      ptr.lastCell = cell;
      if (paintPoints(line, state.activeTool)) ptr.mutated = true;
      renderer.scheduleRender(state.pattern);
      return;
    }

    if (ptr.down && ptr.mode === 'shape' && cell && ptr.startCell) {
      ptr.lastCell = cell;
      const raw = state.activeTool === 'line'
        ? bresenham(ptr.startCell.x, ptr.startCell.y, cell.x, cell.y)
        : rectCells(ptr.startCell.x, ptr.startCell.y, cell.x, cell.y, state.rectFilled);
      const expanded = expandWithSymmetry(raw, state.pattern.width, state.pattern.height);
      renderer.previewCells = expanded.map((pt) => ({ ...pt, colorIdx: state.activeColorIdx, stitchIdx: state.activeStitchIdx }));
      renderer.scheduleRender(state.pattern);
      return;
    }

    if ((prevHover?.x !== cell?.x) || (prevHover?.y !== cell?.y)) {
      renderer.scheduleRender(state.pattern);
    }
  });

  const finishPointer = () => {
    if (!ptr.down) return;
    if (ptr.mode === 'draw' && ptr.mutated && ptr.pendingSnap) {
      history.undoStack.push(ptr.pendingSnap);
      if (history.undoStack.length > history.limit) history.undoStack.shift();
      history.redoStack = [];
      afterGridMutated();
    } else if (ptr.mode === 'shape' && ptr.startCell && ptr.lastCell) {
      const raw = state.activeTool === 'line'
        ? bresenham(ptr.startCell.x, ptr.startCell.y, ptr.lastCell.x, ptr.lastCell.y)
        : rectCells(ptr.startCell.x, ptr.startCell.y, ptr.lastCell.x, ptr.lastCell.y, state.rectFilled);
      const snap = HistoryManager.snapshot(state.pattern);
      renderer.previewCells = null;
      if (paintPoints(raw, 'pencil')) {
        history.undoStack.push(snap);
        if (history.undoStack.length > history.limit) history.undoStack.shift();
        history.redoStack = [];
        afterGridMutated();
      } else {
        renderer.scheduleRender(state.pattern);
      }
    }
    ptr.down = false;
    ptr.mode = null;
    ptr.startCell = null;
    ptr.lastCell = null;
    ptr.pendingSnap = null;
    ptr.mutated = false;
    updateCursor();
  };

  canvas.addEventListener('pointerup', finishPointer);
  canvas.addEventListener('pointercancel', finishPointer);
  canvas.addEventListener('pointerleave', () => {
    if (!ptr.down) {
      renderer.hoverCell = null;
      $('statusHover').textContent = 'Hover chart to inspect · Right-click to pick color';
      renderer.scheduleRender(state.pattern);
    }
  });

  canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    const factor = e.deltaY < 0 ? 1.12 : 0.89;
    renderer.setZoom(state.pattern, renderer.zoom * factor, e.clientX, e.clientY);
    updateZoomLabel();
  }, { passive: false });

  // Zoom bar
  $('btnZoomIn').addEventListener('click', () => {
    renderer.setZoom(state.pattern, renderer.zoom * 1.2);
    updateZoomLabel();
  });
  $('btnZoomOut').addEventListener('click', () => {
    renderer.setZoom(state.pattern, renderer.zoom * 0.83);
    updateZoomLabel();
  });
  $('btnZoomFit').addEventListener('click', () => {
    renderer.fitToViewport(state.pattern);
    updateZoomLabel();
  });

  // Inspector tabs
  document.querySelectorAll('.insp-tab').forEach((tab) => {
    tab.addEventListener('click', () => {
      state.inspectorTab = tab.dataset.tab;
      document.querySelectorAll('.insp-tab').forEach((t) => {
        t.classList.toggle('active', t === tab);
        t.setAttribute('aria-selected', String(t === tab));
      });
      document.querySelectorAll('.insp-pane').forEach((p) => p.classList.remove('active'));
      $(`pane-${state.inspectorTab}`).classList.add('active');
      renderInspector();
    });
  });

  // Instructions controls
  document.querySelectorAll('[data-iformat]').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.instrFormat = btn.dataset.iformat;
      document.querySelectorAll('[data-iformat]').forEach((b) => b.classList.toggle('active', b === btn));
      renderInstructionsPane();
      updateRowBanner();
    });
  });
  $('btnInstrOrder').addEventListener('click', () => {
    state.instrTopDown = !state.instrTopDown;
    $('btnInstrOrder').textContent = state.instrTopDown ? 'N → 1' : '1 → N';
    renderInstructionsPane();
  });
  $('btnCopyInstr').addEventListener('click', async () => {
    const txt = formatInstructionsPlainText(state.pattern, { format: state.instrFormat, topDown: state.instrTopDown });
    try { await navigator.clipboard.writeText(txt); showToast('Copied written instructions'); }
    catch { showToast('Clipboard blocked — use Export → Printable PDF'); }
  });
  $('btnResetProgress').addEventListener('click', () => {
    renderer.completedRows.clear();
    renderer.scheduleRender(state.pattern);
    renderInstructionsPane();
    updateRowBanner();
  });

  $('instructionsList').addEventListener('click', (e) => {
    const check = e.target.closest('[data-check-row]');
    if (check) {
      e.stopPropagation();
      const rn = parseInt(check.dataset.checkRow, 10);
      if (renderer.completedRows.has(rn)) renderer.completedRows.delete(rn);
      else renderer.completedRows.add(rn);
      renderer.scheduleRender(state.pattern);
      renderInstructionsPane();
      updateRowBanner();
      return;
    }
    const row = e.target.closest('.instr-row[data-rownum]');
    if (row) {
      const rn = parseInt(row.dataset.rownum, 10);
      renderer.activeRowNum = renderer.activeRowNum === rn ? null : rn;
      renderer.scheduleRender(state.pattern);
      renderInstructionsPane();
      updateRowBanner();
    }
  });

  // Floating row banner buttons
  const stepRow = (delta) => {
    if (!renderer.activeRowNum) return;
    const next = Math.max(1, Math.min(state.pattern.height, renderer.activeRowNum + delta));
    renderer.activeRowNum = next;
    renderer.scheduleRender(state.pattern);
    renderInstructionsPane();
    updateRowBanner();
  };
  $('rbPrev').addEventListener('click', () => stepRow(-1));
  $('rbNext').addEventListener('click', () => stepRow(1));
  $('rbDone').addEventListener('click', () => {
    const rn = renderer.activeRowNum;
    if (!rn) return;
    if (renderer.completedRows.has(rn)) {
      renderer.completedRows.delete(rn);
    } else {
      renderer.completedRows.add(rn);
      if (rn < state.pattern.height) renderer.activeRowNum = rn + 1;
    }
    renderer.scheduleRender(state.pattern);
    renderInstructionsPane();
    updateRowBanner();
  });
  $('rbClose').addEventListener('click', () => {
    renderer.activeRowNum = null;
    renderer.scheduleRender(state.pattern);
    renderInstructionsPane();
    updateRowBanner();
  });

  // Settings tab
  $('selCraftType').addEventListener('change', (e) => {
    state.pattern.craftType = e.target.value;
    markDirty(true);
    if (state.inspectorTab === 'dev') renderDevJson();
  });
  $('selWorkingDir').addEventListener('change', (e) => {
    state.pattern.workingDirection = e.target.value;
    updateStatusMeta();
    markDirty(true);
    renderer.scheduleRender(state.pattern);
    updateRowBanner();
  });
  $('selGaugeRatio').addEventListener('change', (e) => {
    history.push(state.pattern);
    state.pattern.gaugeRatio = parseFloat(e.target.value) || 1;
    updateStatusMeta();
    renderer.fitToViewport(state.pattern);
    updateZoomLabel();
    afterGridMutated();
  });
  $('btnApplyResize').addEventListener('click', () => {
    resizePatternCentered(parseInt($('inpResizeW').value, 10), parseInt($('inpResizeH').value, 10));
  });
  $('btnFlipH').addEventListener('click', () => flipPattern('h'));
  $('btnFlipV').addEventListener('click', () => flipPattern('v'));
  $('btnClearGrid').addEventListener('click', () => {
    history.push(state.pattern);
    state.pattern.colorGrid.fill(0);
    state.pattern.stitchGrid.fill(0);
    afterGridMutated();
    showToast('Chart cleared (Ctrl+Z to undo)');
  });

  // Dev JSON tab
  $('btnCopyJson').addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(JSON.stringify(toApiPayload(state.pattern), null, 2));
      showToast('Copied ASP.NET JSON payload');
    } catch { showToast('Clipboard blocked — use Download'); }
  });
  $('btnDownloadJson').addEventListener('click', () => downloadJson(state.pattern));
  $('inpImportJson').addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const parsed = JSON.parse(await file.text());
      if (!parsed.width || !parsed.height || !Array.isArray(parsed.colorGrid) || !Array.isArray(parsed.palette)) {
        throw new Error('Missing required fields');
      }
      const imported = {
        id: PatternApi.generateId(),
        title: parsed.title || file.name.replace(/\.json$/i, ''),
        description: parsed.description || '',
        craftType: parsed.craftType || 'tapestry',
        workingDirection: parsed.workingDirection || 'flat',
        width: parsed.width,
        height: parsed.height,
        gaugeRatio: parsed.gaugeRatio || 1,
        palette: parsed.palette.map((c) => ({ name: c.name || 'Yarn', hex: normalizeHex(c.hex), symbol: c.symbol ?? ' ' })),
        colorGrid: parsed.colorGrid.slice(0, parsed.width * parsed.height),
        stitchGrid: Array.isArray(parsed.stitchGrid) ? parsed.stitchGrid.slice(0, parsed.width * parsed.height) : new Array(parsed.width * parsed.height).fill(0),
        visibility: 'private',
        shareToken: PatternApi.generateShareToken(),
        author: 'Your Studio',
        marketplace: null,
        updatedAt: new Date().toISOString(),
      };
      loadPatternIntoDesigner(imported, { dirty: true });
      showToast(`Imported "${imported.title}"`);
    } catch (err) {
      showToast(`Invalid JSON file: ${err.message}`, 3200);
    }
    e.target.value = '';
  });

  // New Pattern modal
  const openNew = () => {
    $('newTitle').value = 'Untitled Tapestry Square';
    openModal('modal-new');
  };
  $('btnNewPattern').addEventListener('click', openNew);
  $('btnProjectsNew').addEventListener('click', openNew);
  $('newSizePresets').addEventListener('click', (e) => {
    const chip = e.target.closest('.chip');
    if (!chip) return;
    $('newWidth').value = chip.dataset.w;
    $('newHeight').value = chip.dataset.h;
    $('newSizePresets').querySelectorAll('.chip').forEach((c) => c.classList.toggle('active', c === chip));
  });
  $('btnConfirmNew').addEventListener('click', () => {
    const w = Math.max(4, Math.min(120, parseInt($('newWidth').value, 10) || 24));
    const h = Math.max(4, Math.min(120, parseInt($('newHeight').value, 10) || 24));
    const stIdx = parseInt($('newStitch').value, 10) || 0;
    const fresh = {
      id: PatternApi.generateId(),
      title: $('newTitle').value.trim() || 'Untitled Pattern',
      description: '',
      craftType: $('newCraft').value,
      workingDirection: $('newDir').value,
      width: w,
      height: h,
      gaugeRatio: parseFloat($('newGauge').value) || 1,
      palette: [
        { name: 'Oatmeal',    hex: '#F6F0E6', symbol: ' ' },
        { name: 'Terracotta', hex: '#C65B3F', symbol: '●' },
        { name: 'Sage Leaf',  hex: '#6E8F76', symbol: '▲' },
        { name: 'Midnight',   hex: '#22314A', symbol: '■' },
        { name: 'Mustard',    hex: '#D59B38', symbol: '◆' },
      ],
      colorGrid: new Array(w * h).fill(0),
      stitchGrid: new Array(w * h).fill(stIdx),
      visibility: 'private',
      shareToken: PatternApi.generateShareToken(),
      author: 'Your Studio',
      marketplace: null,
      updatedAt: new Date().toISOString(),
    };
    closeModals();
    loadPatternIntoDesigner(fresh, { dirty: true });
    switchView('designer');
    showToast(`Created ${w} × ${h} chart`);
  });

  // Image -> Chart modal
  const openImgModal = () => {
    openModal('modal-image');
    if (!state.imgSource) {
      setImageSource(buildSampleImageCanvas('sunset'), 'Desert Sunset');
    } else {
      runImageConversion();
    }
  };
  $('btnOpenImgImport').addEventListener('click', openImgModal);
  $('btnProjectsImportImg').addEventListener('click', openImgModal);

  document.querySelectorAll('.sample-art-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.sample-art-btn').forEach((b) => b.classList.toggle('active', b === btn));
      setImageSource(buildSampleImageCanvas(btn.dataset.sample), btn.textContent.trim());
    });
  });

  const handleImageFile = (file) => {
    if (!file || !file.type.startsWith('image/')) {
      showToast('Please select a PNG, JPG, or WEBP image.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        document.querySelectorAll('.sample-art-btn').forEach((b) => b.classList.remove('active'));
        setImageSource(img, file.name.replace(/\.[^.]+$/, ''));
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  };
  $('inpImageFile').addEventListener('change', (e) => {
    handleImageFile(e.target.files?.[0]);
    e.target.value = '';
  });
  const dz = $('imgDropzone');
  dz.addEventListener('dragover', (e) => { e.preventDefault(); dz.classList.add('dragover'); });
  dz.addEventListener('dragleave', () => dz.classList.remove('dragover'));
  dz.addEventListener('drop', (e) => {
    e.preventDefault();
    dz.classList.remove('dragover');
    handleImageFile(e.dataTransfer.files?.[0]);
  });

  ['imgTargetW', 'imgMaxColors', 'imgContrast', 'imgBrightness', 'imgMatchGauge', 'imgDither'].forEach((id) => {
    $(id).addEventListener('input', scheduleImageConversion);
    $(id).addEventListener('change', scheduleImageConversion);
  });

  const applyConverted = (asNew) => {
    const res = state.imgResult;
    if (!res) return;
    if (asNew) {
      const fresh = {
        id: PatternApi.generateId(),
        title: `${state.imgSourceName} Chart`,
        description: `Converted from "${state.imgSourceName}" into a ${res.width}×${res.height} crochet color chart (${res.palette.length} yarn colors).`,
        craftType: 'tapestry',
        workingDirection: 'flat',
        width: res.width,
        height: res.height,
        gaugeRatio: state.pattern?.gaugeRatio || 1,
        palette: res.palette.map((c) => ({ ...c })),
        colorGrid: res.colorGrid.slice(),
        stitchGrid: new Array(res.width * res.height).fill(0),
        visibility: 'private',
        shareToken: PatternApi.generateShareToken(),
        author: 'Your Studio',
        marketplace: null,
        updatedAt: new Date().toISOString(),
      };
      closeModals();
      loadPatternIntoDesigner(fresh, { dirty: true });
      switchView('designer');
    } else {
      history.push(state.pattern);
      state.pattern.width = res.width;
      state.pattern.height = res.height;
      state.pattern.palette = res.palette.map((c) => ({ ...c }));
      state.pattern.colorGrid = res.colorGrid.slice();
      state.pattern.stitchGrid = new Array(res.width * res.height).fill(0);
      state.activeColorIdx = Math.min(1, res.palette.length - 1);
      renderer.activeRowNum = null;
      renderer.completedRows.clear();
      syncSettingsControls();
      updateStatusMeta();
      closeModals();
      switchView('designer');
      afterGridMutated();
      requestAnimationFrame(() => {
        renderer.fitToViewport(state.pattern);
        updateZoomLabel();
      });
    }
    showToast(`Converted to ${res.width} × ${res.height} chart (${res.palette.length} colors)`);
  };
  $('btnImgApply').addEventListener('click', () => applyConverted(false));
  $('btnImgApplyNew').addEventListener('click', () => applyConverted(true));

  // Export modal
  $('btnOpenExport').addEventListener('click', () => {
    $('expStitchSym').checked = renderer.options.showStitchSymbols;
    refreshExportPreview();
    openModal('modal-export');
  });
  ['expGrid', 'expStitchSym', 'expColorSym', 'expDirections', 'expLegend'].forEach((id) => {
    $(id).addEventListener('change', refreshExportPreview);
  });
  $('selVisibility').addEventListener('change', async (e) => {
    state.pattern.visibility = e.target.value;
    markDirty(true);
    refreshExportPreview();
    if (PatternApi.isPersistedId?.(state.pattern.id) || state.pattern.visibility !== 'private') {
      const ok = await saveCurrentPattern(true);
      if (ok) {
        refreshExportPreview();
        showToast(`Visibility set to ${state.pattern.visibility}`);
      }
    }
  });
  $('btnCopyShareUrl').addEventListener('click', async () => {
    if (state.pattern.visibility === 'private') {
      state.pattern.visibility = 'unlisted';
    }
    if (!state.pattern.shareToken || !PatternApi.isPersistedId?.(state.pattern.id) || state.isDirty) {
      const ok = await saveCurrentPattern(true);
      if (!ok) return;
    }
    refreshExportPreview();
    try { await navigator.clipboard.writeText($('inpShareUrl').value); showToast('Live share link copied!'); }
    catch { showToast('Share link ready in text box'); }
  });
  $('btnDoExportPng').addEventListener('click', () => {
    downloadPng(state.pattern, getExportOpts());
    showToast('Downloaded high-res PNG');
  });
  $('btnDoExportSvg').addEventListener('click', () => {
    downloadSvg(state.pattern, getExportOpts());
    showToast('Downloaded standalone vector SVG');
  });
  $('btnDoExportJson').addEventListener('click', () => {
    downloadJson(state.pattern);
    showToast('Downloaded .loopcraft.json');
  });
  $('btnDoExportPdf').addEventListener('click', () => {
    const inner = buildPrintableSheetInner(state.pattern, getExportOpts());
    $('printSheetContainer').innerHTML = inner;
    $('printOnlyRoot').innerHTML = inner;
    openModal('modal-print');
  });
  $('btnTriggerPrint').addEventListener('click', () => {
    window.print();
  });
  $('btnDownloadPrintHtml').addEventListener('click', () => {
    downloadPrintableHtml(state.pattern, getExportOpts());
    showToast('Downloaded printable HTML pattern sheet');
  });

  // Publish modal
  $('btnOpenPublish').addEventListener('click', openPublishModal);
  $('btnMktPublishCurrent').addEventListener('click', openPublishModal);
  $('pubPrice').addEventListener('input', updatePayoutBreakdown);
  $('btnConfirmPublish').addEventListener('click', async () => {
    const price = Math.max(0, Math.round((parseFloat($('pubPrice').value) || 0) * 100) / 100);
    const title = $('pubTitle').value.trim() || state.pattern.title || 'Untitled Pattern';
    const desc = $('pubDesc').value.trim() || 'Original crochet chart with written row-by-row instructions.';
    state.pattern.title = title;
    state.pattern.description = desc;
    state.pattern.visibility = 'public';
    state.pattern.marketplace = {
      listed: true,
      priceUsd: price,
      category: $('pubCategory').value,
      skillLevel: $('pubSkill').value,
      previewRows: Math.max(1, Math.min(10, parseInt($('pubPreviewRows').value, 10) || 3)),
      description: desc,
      rating: state.pattern.marketplace?.rating || 5.0,
      salesCount: state.pattern.marketplace?.salesCount ?? 0,
    };
    const ok = await saveCurrentPattern(true);
    if (!ok) return;
    closeModals();
    showToast(`Published "${title}" for ${formatUsd(price)}!`);
    switchView('marketplace');
  });
  $('btnUnpublish').addEventListener('click', async () => {
    if (state.pattern.marketplace) state.pattern.marketplace.listed = false;
    const ok = await saveCurrentPattern(true);
    if (!ok) return;
    closeModals();
    if (state.activeView === 'marketplace') renderMarketplaceView();
    showToast('Listing removed from Marketplace (pattern stays in My Patterns)');
  });

  // Projects grid actions
  $('projectsGrid').addEventListener('click', async (e) => {
    const openEl = e.target.closest('[data-open-id]');
    if (openEl) {
      const found = state.patterns.find((p) => p.id === openEl.dataset.openId);
      if (found) { loadPatternIntoDesigner(found); switchView('designer'); }
      return;
    }
    const dupEl = e.target.closest('[data-dup-id]');
    if (dupEl) {
      try {
        const copy = await PatternApi.duplicatePattern(dupEl.dataset.dupId);
        state.patterns = await PatternApi.listPatterns();
        syncHeader();
        renderProjectsView();
        showToast(`Duplicated "${copy.title}"`);
      } catch (err) {
        showToast(err.message, 3200);
      }
      return;
    }
    const delEl = e.target.closest('[data-del-id]');
    if (delEl) {
      const id = delEl.dataset.delId;
      try {
        await PatternApi.deletePattern(id);
        state.patterns = await PatternApi.listPatterns();
        if (state.pattern.id === id) {
          if (state.patterns.length > 0) loadPatternIntoDesigner(state.patterns[0]);
          else loadPatternIntoDesigner(createBlankPattern(), { dirty: true });
        }
        syncHeader();
        renderProjectsView();
        showToast('Pattern deleted');
      } catch (err) {
        showToast(err.message, 3200);
      }
    }
  });
  $('btnResetDemo')?.addEventListener('click', () => {
    if (typeof PatternApi.resetDemoData === 'function') {
      state.patterns = PatternApi.resetDemoData();
      loadPatternIntoDesigner(state.patterns[0]);
      renderProjectsView();
      showToast('Restored default starter patterns');
    }
  });

  // Marketplace filters & card click
  $('mktCategoryPills').addEventListener('click', (e) => {
    const pill = e.target.closest('.pill');
    if (!pill) return;
    state.mktCategory = pill.dataset.cat;
    $('mktCategoryPills').querySelectorAll('.pill').forEach((p) => p.classList.toggle('active', p === pill));
    renderMarketplaceView();
  });
  let mktSearchTimer = null;
  $('mktSearchInput').addEventListener('input', (e) => {
    state.mktSearch = e.target.value;
    clearTimeout(mktSearchTimer);
    mktSearchTimer = setTimeout(() => renderMarketplaceView(), 180);
  });
  $('marketplaceGrid').addEventListener('click', async (e) => {
    const trigger = e.target.closest('[data-mkt-id]');
    if (!trigger) return;
    try {
      const item = await PatternApi.getMarketplaceItem(trigger.dataset.mktId);
      if (item) openListingDetail(item);
    } catch (err) {
      showToast(err.message, 3000);
    }
  });

  // Shortcuts modal
  $('btnShowShortcuts').addEventListener('click', () => openModal('modal-shortcuts'));

  // Modal close handlers
  $('modalBackdrop').addEventListener('click', (e) => {
    if (e.target === $('modalBackdrop') || e.target.closest('[data-close]')) {
      closeModals();
    }
  });

  // Global keyboard shortcuts
  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      closeModals();
      return;
    }
    const mod = e.ctrlKey || e.metaKey;
    if (mod && e.key.toLowerCase() === 's') {
      e.preventDefault();
      saveCurrentPattern(false);
      return;
    }
    if (isTypingTarget(e.target)) return;
    if (!$('modalBackdrop').classList.contains('hidden')) return;
    if (state.activeView !== 'designer') return;

    if (mod && e.key.toLowerCase() === 'z') {
      e.preventDefault();
      if (e.shiftKey) $('btnRedo').click();
      else $('btnUndo').click();
      return;
    }
    if (mod && e.key.toLowerCase() === 'y') {
      e.preventDefault();
      $('btnRedo').click();
      return;
    }

    if (e.code === 'Space' && !ptr.spaceHeld) {
      e.preventDefault();
      ptr.spaceHeld = true;
      updateCursor();
      return;
    }

    switch (e.key.toLowerCase()) {
      case 'b': setTool('pencil'); break;
      case 'e': setTool('eraser'); break;
      case 'g': setTool('fill'); break;
      case 'i': setTool('eyedropper'); break;
      case 'l': setTool('line'); break;
      case 'r': setTool('rect'); break;
      case 'h': setTool('pan'); break;
      case 'm':
        renderer.symmetry.h = !renderer.symmetry.h;
        syncSymmetryUi();
        break;
      case '=':
      case '+':
        renderer.setZoom(state.pattern, renderer.zoom * 1.18);
        updateZoomLabel();
        break;
      case '-':
        renderer.setZoom(state.pattern, renderer.zoom * 0.85);
        updateZoomLabel();
        break;
      case '0':
        renderer.fitToViewport(state.pattern);
        updateZoomLabel();
        break;
      case 'arrowup':
        if (renderer.activeRowNum) { e.preventDefault(); stepRow(1); }
        break;
      case 'arrowdown':
        if (renderer.activeRowNum) { e.preventDefault(); stepRow(-1); }
        break;
      default: break;
    }
  });

  window.addEventListener('keyup', (e) => {
    if (e.code === 'Space') {
      ptr.spaceHeld = false;
      updateCursor();
    }
  });

  // Responsive canvas resize
  const ro = new ResizeObserver(() => {
    if (state.activeView === 'designer' && state.pattern) {
      if (!renderer.userTransformed) {
        renderer.fitToViewport(state.pattern);
        updateZoomLabel();
      } else {
        renderer.resize();
        renderer.scheduleRender(state.pattern);
      }
    }
  });
  ro.observe($('canvasContainer'));
}

function createBlankPattern() {
  return {
    id: PatternApi.generateId(),
    title: 'Untitled Tapestry Square',
    description: '',
    craftType: 'tapestry',
    workingDirection: 'flat',
    width: 24,
    height: 24,
    gaugeRatio: 1.0,
    palette: [
      { name: 'Oatmeal',    hex: '#F6F0E6', symbol: ' ' },
      { name: 'Terracotta', hex: '#C65B3F', symbol: '●' },
      { name: 'Sage Leaf',  hex: '#6E8F76', symbol: '▲' },
      { name: 'Midnight',   hex: '#22314A', symbol: '■' },
    ],
    colorGrid: new Array(24 * 24).fill(0),
    stitchGrid: new Array(24 * 24).fill(0),
    visibility: 'private',
    shareToken: '',
    author: window.LOOPCRAFT_CONFIG?.displayName || 'Your Studio',
    marketplace: null,
    updatedAt: new Date().toISOString(),
  };
}

// ---------------- INIT ----------------

async function init() {
  populateStaticSelects();
  renderer = new ChartRenderer($('chartCanvas'), $('canvasContainer'));
  bindEvents();

  state.patterns = await PatternApi.listPatterns();
  if (state.patterns.length > 0) {
    loadPatternIntoDesigner(state.patterns[0]);
  } else {
    loadPatternIntoDesigner(createBlankPattern(), { dirty: true });
  }
}

init().catch((err) => {
  console.error('Failed to initialize Loopcraft Studio:', err);
  showToast('Initialization error — check console');
});
