// Repository / API adapter.
// Currently persists to browser localStorage so the prototype works standalone with zero backend.
// Replace the fetch stubs below to connect directly to ASP.NET Core (see aspnet-reference/PatternDtos.cs).

import { createStarterPatterns, createCommunityListings } from './samples.js';
import { toApiPayload } from './instructions.js';

const STORAGE_KEY = 'loopcraft_studio_patterns_v1';
const USE_BACKEND_API = false; // Flip to true when wired to ASP.NET Core Razor Pages / Minimal API
const API_BASE = '/api';

function generateId(prefix = 'pat') {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

function generateShareToken() {
  const chars = 'abcdefghjkmnpqrstuvwxyz23456789';
  let out = '';
  for (let i = 0; i < 10; i++) out += chars[Math.floor(Math.random() * chars.length)];
  return out;
}

function clonePattern(p) {
  return {
    ...p,
    palette: p.palette.map((c) => ({ ...c })),
    colorGrid: p.colorGrid.slice(),
    stitchGrid: p.stitchGrid.slice(),
    marketplace: p.marketplace ? { ...p.marketplace } : null,
  };
}

let memoryStore = null;

function readStore() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return memoryStore;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0) return memoryStore;
    return parsed;
  } catch {
    return memoryStore;
  }
}

function writeStore(list) {
  memoryStore = list.map(clonePattern);
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
  } catch (err) {
    console.warn('localStorage unavailable; using in-memory session store:', err);
  }
}

export const PatternApi = {
  generateId,
  generateShareToken,
  clonePattern,

  /**
   * GET /api/patterns
   */
  async listPatterns() {
    if (USE_BACKEND_API) {
      const res = await fetch(`${API_BASE}/patterns`, { credentials: 'include' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return res.json();
    }
    let stored = readStore();
    if (!stored) {
      stored = createStarterPatterns();
      writeStore(stored);
    }
    return stored.map(clonePattern).sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt));
  },

  /**
   * PUT /api/patterns/{id}  (or POST /api/patterns for new)
   */
  async savePattern(pattern) {
    const copy = clonePattern(pattern);
    copy.updatedAt = new Date().toISOString();
    if (!copy.id) copy.id = generateId();
    if (!copy.shareToken) copy.shareToken = generateShareToken();

    if (USE_BACKEND_API) {
      const res = await fetch(`${API_BASE}/patterns/${encodeURIComponent(copy.id)}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify(toApiPayload(copy)),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return res.json();
    }

    const list = readStore() || createStarterPatterns();
    const idx = list.findIndex((p) => p.id === copy.id);
    if (idx >= 0) list[idx] = copy;
    else list.unshift(copy);
    writeStore(list);
    return clonePattern(copy);
  },

  /**
   * DELETE /api/patterns/{id}
   */
  async deletePattern(id) {
    if (USE_BACKEND_API) {
      const res = await fetch(`${API_BASE}/patterns/${encodeURIComponent(id)}`, {
        method: 'DELETE',
        credentials: 'include',
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return true;
    }
    const list = (readStore() || []).filter((p) => p.id !== id);
    writeStore(list);
    return true;
  },

  /**
   * GET /api/marketplace — combines user's published patterns + sample community listings.
   */
  async listMarketplace(userPatterns) {
    const publishedMine = userPatterns
      .filter((p) => p.marketplace && p.marketplace.listed)
      .map((p) => ({
        ...clonePattern(p),
        isMine: true,
        author: p.author || 'You (Studio Creator)',
        authorHandle: '@yourstudio',
        rating: p.marketplace.rating || 5.0,
        salesCount: p.marketplace.salesCount ?? 0,
      }));
    const community = createCommunityListings().map((p) => ({ ...clonePattern(p), isMine: false }));
    return [...publishedMine, ...community];
  },

  resetDemoData() {
    const starters = createStarterPatterns();
    writeStore(starters);
    return starters.map(clonePattern);
  },
};
