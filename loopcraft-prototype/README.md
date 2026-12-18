# Loopcraft Studio — Crochet Pattern Designer & Marketplace Prototype

Interactive frontend prototype for a web-based crochet pattern design platform & marketplace (USD), built with **vanilla HTML5, CSS3, and ES-module JavaScript** — zero frameworks, zero external CDN dependencies — structured to drop straight into an **ASP.NET Core Razor Pages** `wwwroot/` folder.

## What's Included

| Path | Purpose |
| --- | --- |
| `index.html` | Studio shell (Designer, My Patterns, Marketplace preview, and modals) — mirrors `Pages/Designer/Index.cshtml` |
| `css/studio.css` | Warm craft-studio design system + dedicated `@media print` pattern-sheet styles |
| `js/stitches.js` | 8 CYC-style crochet stitch symbols (`SC`, `HDC`, `DC`, `TR`, `CH`, `SL`, `INC`, `DEC`) rendered on Canvas 2D & SVG |
| `js/palette.js` | Yarn presets, print symbols, WCAG contrast helper, perceptual CIELAB distance & yarn name matching |
| `js/renderer.js` | High-DPI Canvas 2D chart engine (bottom-to-top rows, R→L columns, RS/WS arrows, 5/10 accent lines, zoom/pan, row tracker, thumbnails) |
| `js/instructions.js` | Live run-length written pattern engine (flat RS/WS alternating & in-the-round), yarn yardage estimate, compact API DTO |
| `js/imageToChart.js` | Client-side Image → Chart converter (deterministic CIELAB K-Means++ quantization, gauge compensation, optional Floyd-Steinberg dithering) |
| `js/exporter.js` | High-res PNG (`@2×`), standalone XML-escaped vector SVG, printable PDF/HTML pattern sheet, and `.loopcraft.json` |
| `js/history.js` | Coalesced stroke-level Undo/Redo stack (up to 80 steps) |
| `js/api.js` | Persistence adapter currently backed by `localStorage`, mirroring `GET/PUT/DELETE /api/patterns` |
| `js/samples.js` | 4 starter patterns + 4 marketplace demo listings + 3 built-in procedural sample images |
| `js/app.js` | Main UI controller (tools, symmetry, shortcuts, views, modals) |
| `aspnet-reference/PatternDtos.cs` | C# EF Core entity & DTO records matching the exact JSON emitted by `js/instructions.js` |

A single self-contained build is also generated at `../loopcraft-standalone.html` so you can double-click it offline or share one file directly with your client.

## Key Architectural Upgrades Over the Initial Plan

1. **Canvas 2D Editor + Vector SVG Export (Hybrid):** Keeps 60fps rendering on large `100×100+` photo-converted blankets (avoiding 30,000+ DOM nodes), while still exporting crisp, editable vector SVG files from the same state.
2. **Real Crochet Chart Geometry:** Rows count bottom-to-top (`Row 1` at bottom), columns count right-to-left (`1` on right), flat rows alternate **RS (`←`)** and **WS (`→`)**, and cell aspect ratio scales for stitch gauge (`1:1`, `SC 1:0.9`, `HDC 1:1.25`, `DC 1:1.65`).
3. **Palette-Indexed Flat Arrays:** Uses integer `colorGrid` and `stitchGrid` arrays referencing a single `palette[]` instead of `["SC:#FF0000"]` strings — shrinking SQL Server JSON payloads dramatically and letting users recolor an entire chart in O(1) by editing one hex code.
4. **Scoped Phase 2 Marketplace Preview:** The **Marketplace** tab is tagged `V2` and supports publishing patterns with USD pricing, a live creator payout calculator, free teaser rows, and simulated checkout — showing your client the full product vision while keeping MVP scope cleanly bounded.

## Wiring to ASP.NET Core Razor Pages

1. Copy `css/` and `js/` into `CrochetApp/wwwroot/`.
2. Copy the `<div id="app">...</div>` markup from `index.html` into `Pages/Designer/Index.cshtml`.
3. Copy `aspnet-reference/PatternDtos.cs` into `CrochetApp/Models/` and add `DbSet<PatternEntity> Patterns` to your `ApplicationDbContext`.
4. Implement `GET /api/patterns`, `PUT /api/patterns/{id}`, and `DELETE /api/patterns/{id}` (authorized against ASP.NET Core Identity `UserId`).
5. Flip `USE_BACKEND_API = true` in `wwwroot/js/api.js` and add CSRF antiforgery headers as needed.
