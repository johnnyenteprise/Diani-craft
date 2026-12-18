// Read-only viewer for /p/{token} shared pattern pages (reuses exporter.js & instructions.js)
import { buildExportPng } from './exporter.js';
import {
  generateInstructions,
  formatInstructionsPlainText,
  computePatternStats,
  escapeHtml,
} from './instructions.js';
import { contrastInk } from './palette.js';

const el = document.getElementById('sharedPatternData');
if (el) {
  const pattern = JSON.parse(el.textContent || '{}');
  const img = document.getElementById('shareChartImg');
  const shGrid = document.getElementById('shGrid');
  const shColorSym = document.getElementById('shColorSym');
  const shStitchSym = document.getElementById('shStitchSym');
  const shDirs = document.getElementById('shDirs');

  const renderChart = () => {
    img.src = buildExportPng(pattern, {
      showGrid: shGrid.checked,
      showColorSymbols: shColorSym.checked,
      showStitchSymbols: shStitchSym.checked,
      showDirections: shDirs.checked,
      includeLegend: false,
      includeHeader: false,
      scale: 2,
    });
  };

  [shGrid, shColorSym, shStitchSym, shDirs].forEach((cb) => cb.addEventListener('change', renderChart));
  renderChart();

  const stats = computePatternStats(pattern);
  document.getElementById('shareYarnRow').innerHTML = stats.colors
    .filter((c) => c.count > 0)
    .map((c) => `<span class="yarn-pill"><i style="background:${escapeHtml(c.hex)};color:${contrastInk(c.hex)}">${escapeHtml(c.symbol || '')}</i><strong>${escapeHtml(c.name)}</strong> · ${c.count} sts (~${c.yards} yd)</span>`)
    .join('');

  const { rows } = generateInstructions(pattern, { format: 'verbose', topDown: false });
  document.getElementById('shareRows').innerHTML = rows
    .map((r) => `<div class="share-row"><b>${r.meta.label} ${r.rowNum} [${r.meta.side} ${r.meta.arrow}]</b>${escapeHtml(r.text)}.</div>`)
    .join('');

  document.getElementById('btnSharePrint').addEventListener('click', () => window.print());
  document.getElementById('btnShareCopy').addEventListener('click', async (e) => {
    const btn = e.currentTarget;
    try {
      await navigator.clipboard.writeText(formatInstructionsPlainText(pattern, { format: 'verbose' }));
      btn.textContent = 'Copied!';
      setTimeout(() => { btn.textContent = 'Copy Instructions'; }, 1600);
    } catch {
      btn.textContent = 'Use Print / Save PDF';
    }
  });
}
