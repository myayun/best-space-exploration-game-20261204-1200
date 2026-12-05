// A tiny seeded random generator (mulberry32). One seed gives one Silent Reach: the same
// starfield, the same asteroid drift, the same storm path, so a screenshot scene repeats exactly.

export function createRandom(seed) {
  let state = seed | 0;
  return function random() {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A float in [min, max) from a seeded generator. */
export function range(random, min, max) {
  return min + random() * (max - min);
}
