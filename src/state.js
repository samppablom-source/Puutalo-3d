// Tila, rajat ja URL-parametrit.

import { SPECIES, ROOFS, WALLS } from './presets.js';

export const DEFAULTS = Object.freeze({
  length: 10,
  width: 7,
  wallHeight: 2.8,
  roofType: 'gable',
  pitch: 30,
  wallType: 'log',
  species: 'pine',
  windows: 5,
  door: true,
  deck: true,
  hour: 15,
});

// min / max / step kaikille numeerisille säädöille
export const LIMITS = Object.freeze({
  length: { min: 4, max: 16, step: 0.5 },
  width: { min: 3, max: 10, step: 0.5 },
  wallHeight: { min: 2.4, max: 4, step: 0.1 },
  pitch: { min: 10, max: 45, step: 1 },
  windows: { min: 0, max: 12, step: 1 },
  hour: { min: 6, max: 21, step: 0.25 },
});

// URL-avain <-> tilan kenttä
const PARAMS = {
  length: 'pituus',
  width: 'leveys',
  wallHeight: 'korkeus',
  roofType: 'katto',
  pitch: 'kaltevuus',
  wallType: 'seina',
  species: 'puulaji',
  windows: 'ikkunat',
  door: 'ovi',
  deck: 'terassi',
  hour: 'aika',
};

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const snap = (v, step, lo) => Math.round((v - lo) / step) * step + lo;

function num(raw, key) {
  const lim = LIMITS[key];
  const v = parseFloat(raw);
  if (!Number.isFinite(v)) return DEFAULTS[key];
  const s = snap(clamp(v, lim.min, lim.max), lim.step, lim.min);
  return Math.round(s * 100) / 100;
}

export function sanitize(partial) {
  const s = { ...DEFAULTS, ...partial };
  for (const k of Object.keys(LIMITS)) s[k] = num(s[k], k);
  if (!ROOFS[s.roofType]) s.roofType = DEFAULTS.roofType;
  if (!WALLS[s.wallType]) s.wallType = DEFAULTS.wallType;
  if (!SPECIES[s.species]) s.species = DEFAULTS.species;
  s.door = !!s.door;
  s.deck = !!s.deck;
  return s;
}

export function parseState(search) {
  const q = new URLSearchParams(search);
  const out = {};
  for (const [key, name] of Object.entries(PARAMS)) {
    if (!q.has(name)) continue;
    const raw = q.get(name);
    if (typeof DEFAULTS[key] === 'boolean') out[key] = raw === '1' || raw === 'true';
    else out[key] = raw;
  }
  return sanitize(out);
}

export function serializeState(state) {
  const q = new URLSearchParams();
  for (const [key, name] of Object.entries(PARAMS)) {
    const v = state[key];
    q.set(name, typeof v === 'boolean' ? (v ? '1' : '0') : String(v));
  }
  return q.toString();
}

export function shareUrl(state) {
  const u = new URL(location.href);
  u.search = serializeState(state);
  u.hash = '';
  return u.toString();
}

/** Pieni tilasäiliö: get / set(patch) / subscribe. Kuuntelija saa (state, changedKeys). */
export function createStore(initial) {
  let state = sanitize(initial);
  const subs = new Set();
  return {
    get: () => state,
    set(patch) {
      const next = sanitize({ ...state, ...patch });
      const changed = Object.keys(next).filter((k) => next[k] !== state[k]);
      if (!changed.length) return;
      state = next;
      subs.forEach((fn) => fn(state, changed));
    },
    reset() {
      this.set({ ...DEFAULTS });
    },
    subscribe(fn) {
      subs.add(fn);
      return () => subs.delete(fn);
    },
  };
}

/** Debouncattu history.replaceState. */
export function createUrlSync(store, delay = 250) {
  let timer = 0;
  const write = () => {
    timer = 0;
    try {
      history.replaceState(null, '', `${location.pathname}?${serializeState(store.get())}`);
    } catch {
      /* esim. file:// – ei kriittinen */
    }
  };
  return () => {
    clearTimeout(timer);
    timer = setTimeout(write, delay);
  };
}
