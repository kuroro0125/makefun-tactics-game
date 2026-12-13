// rng.js — deterministic seeded random number generation (mulberry32).

/**
 * Hash an arbitrary string into a 32-bit unsigned integer seed.
 * FNV-1a style mixing; stable across runs and platforms.
 */
export function hashSeed(str) {
  const s = String(str == null ? '' : str);
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
    // Extra avalanche so similar strings diverge quickly.
    h ^= h >>> 13;
    h = Math.imul(h, 0x5bd1e995);
    h ^= h >>> 15;
  }
  return h >>> 0;
}

/**
 * Create a mulberry32 RNG from a string or numeric seed.
 * Returns {next, int, pick, shuffle, chance, weighted}.
 *  - next()          -> float in [0, 1)
 *  - int(lo, hi)     -> integer in [lo, hi] inclusive
 *  - pick(arr)       -> random element (undefined for empty)
 *  - shuffle(arr)    -> NEW shuffled array (input untouched)
 *  - chance(p)       -> true with probability p (0..1)
 *  - weighted(items, weightFn) -> item chosen proportional to weight
 */
export function makeRng(seed) {
  let state = (typeof seed === 'number' && Number.isFinite(seed))
    ? (Math.floor(seed) >>> 0)
    : hashSeed(seed == null ? 'cinderbanner' : seed);
  if (state === 0) state = 0x9e3779b9;

  function next() {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  function int(lo, hi) {
    const a = Math.ceil(Math.min(lo, hi));
    const b = Math.floor(Math.max(lo, hi));
    return a + Math.floor(next() * (b - a + 1));
  }

  function pick(arr) {
    if (!arr || arr.length === 0) return undefined;
    return arr[Math.floor(next() * arr.length)];
  }

  function shuffle(arr) {
    const out = arr ? arr.slice() : [];
    for (let i = out.length - 1; i > 0; i--) {
      const j = Math.floor(next() * (i + 1));
      const tmp = out[i];
      out[i] = out[j];
      out[j] = tmp;
    }
    return out;
  }

  function chance(p) {
    if (p <= 0) return false;
    if (p >= 1) return true;
    return next() < p;
  }

  function weighted(items, weightFn) {
    if (!items || items.length === 0) return undefined;
    let total = 0;
    const weights = items.map((item) => {
      const w = Math.max(0, Number(weightFn(item)) || 0);
      total += w;
      return w;
    });
    if (total <= 0) return pick(items);
    let roll = next() * total;
    for (let i = 0; i < items.length; i++) {
      roll -= weights[i];
      if (roll < 0) return items[i];
    }
    return items[items.length - 1];
  }

  return { next, int, pick, shuffle, chance, weighted };
}
