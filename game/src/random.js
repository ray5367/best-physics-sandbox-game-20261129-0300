// SKYBRIDGE — random.js
// Seeded PRNG (mulberry32) plus small helpers. Every bit of randomness in the
// game comes from here so a staged ?shot= scene replays identically.

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function range(rng, lo, hi) {
  return lo + rng() * (hi - lo);
}

export function pick(rng, arr) {
  return arr[Math.floor(rng() * arr.length)];
}

// A deterministic 1-D value-noise gust curve: smooth, seeded, time based.
export function gustAt(rngSeed, t) {
  // Sum of two sines with seed-derived phases — smooth gusts, no RNG calls.
  const p1 = (rngSeed % 97) * 0.37;
  const p2 = (rngSeed % 53) * 0.91;
  return Math.sin(t * 0.9 + p1) * 0.65 + Math.sin(t * 0.37 + p2) * 0.35;
}
