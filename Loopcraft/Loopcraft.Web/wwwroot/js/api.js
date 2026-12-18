// Real ASP.NET Core backend repository adapter.
// Connects the Loopcraft studio UI directly to /api/patterns and /api/marketplace with CSRF protection.

import { toApiPayload } from './instructions.js';

const API_BASE = '/api';
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function getCsrfToken() {
  return document.querySelector('meta[name="csrf-token"]')?.getAttribute('content') || '';
}

function isPersistedId(id) {
  return typeof id === 'string' && UUID_RE.test(id);
}

function generateId(prefix = 'new') {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

function generateShareToken() {
  return ''; // Generated server-side via RandomNumberGenerator when saved
}

function clonePattern(p) {
  return {
    ...p,
    palette: (p.palette || []).map((c) => ({ ...c })),
    colorGrid: (p.colorGrid || []).slice(),
    stitchGrid: (p.stitchGrid || []).slice(),
    marketplace: p.marketplace ? { ...p.marketplace } : null,
  };
}

async function apiFetch(url, options = {}) {
  const method = (options.method || 'GET').toUpperCase();
  const headers = {
    'X-Requested-With': 'XMLHttpRequest',
    ...(options.headers || {}),
  };

  if (options.body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }
  if (method !== 'GET' && method !== 'HEAD') {
    headers['X-CSRF-TOKEN'] = getCsrfToken();
  }

  const res = await fetch(url, {
    credentials: 'same-origin',
    ...options,
    method,
    headers,
  });

  if (res.status === 401) {
    const ret = encodeURIComponent(window.location.pathname + window.location.search);
    window.location.href = `/Account/Login?ReturnUrl=${ret}`;
    throw new Error('Session expired — redirecting to sign in.');
  }

  if (res.status === 204) return null;

  let data = null;
  const ct = res.headers.get('content-type') || '';
  if (ct.includes('application/json')) {
    data = await res.json();
  }

  if (!res.ok) {
    const msg = data?.error || data?.title || `Request failed (HTTP ${res.status})`;
    const err = new Error(msg);
    err.status = res.status;
    throw err;
  }

  return data;
}

export const PatternApi = {
  isBackend: true,
  isPersistedId,
  generateId,
  generateShareToken,
  clonePattern,

  async listPatterns() {
    const list = await apiFetch(`${API_BASE}/patterns`);
    return (list || []).map(clonePattern);
  },

  async savePattern(pattern) {
    const payload = {
      ...toApiPayload(pattern),
      concurrencyStamp: pattern.concurrencyStamp || null,
    };

    const existing = isPersistedId(pattern.id);
    const saved = existing
      ? await apiFetch(`${API_BASE}/patterns/${encodeURIComponent(pattern.id)}`, {
          method: 'PUT',
          body: JSON.stringify(payload),
        })
      : await apiFetch(`${API_BASE}/patterns`, {
          method: 'POST',
          body: JSON.stringify(payload),
        });

    return clonePattern(saved);
  },

  async duplicatePattern(id) {
    const copy = await apiFetch(`${API_BASE}/patterns/${encodeURIComponent(id)}/duplicate`, {
      method: 'POST',
    });
    return clonePattern(copy);
  },

  async deletePattern(id) {
    await apiFetch(`${API_BASE}/patterns/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    });
    return true;
  },

  async listMarketplace(_userPatterns, category = 'All', search = '') {
    const qs = new URLSearchParams();
    if (category && category !== 'All') qs.set('category', category);
    if (search && search.trim()) qs.set('search', search.trim());
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return apiFetch(`${API_BASE}/marketplace${suffix}`);
  },

  async getMarketplaceItem(patternId) {
    return apiFetch(`${API_BASE}/marketplace/${encodeURIComponent(patternId)}`);
  },

  async demoPurchase(patternId) {
    return apiFetch(`${API_BASE}/marketplace/${encodeURIComponent(patternId)}/demo-purchase`, {
      method: 'POST',
    });
  },
};
