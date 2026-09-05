/**
 * Deterministic hashing + PRNG utilities.
 *
 * Nothing in the engine layer is allowed to call Math.random(). Every
 * "random" outcome (synthetic data generation, experiment assignment,
 * simulated intervention outcomes) is a pure function of stable string/number
 * keys, so the same inputs always produce the same outputs across runs,
 * reloads, and environments.
 */

/** djb2-style string hash -> unsigned 32-bit int. */
export function hashString(input: string): number {
  let hash = 5381;
  for (let i = 0; i < input.length; i++) {
    hash = (hash * 33) ^ input.charCodeAt(i);
  }
  return hash >>> 0;
}

/** mulberry32 PRNG: deterministic, fast, decent statistical quality for a demo. */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Combine arbitrary parts into one stable seed. */
export function seedFrom(...parts: (string | number)[]): number {
  return hashString(parts.join('::'));
}

/** A single deterministic float in [0, 1) derived from the given parts. */
export function seededFloat(...parts: (string | number)[]): number {
  const rng = mulberry32(seedFrom(...parts));
  return rng();
}

/** A deterministic integer in [min, max] inclusive. */
export function seededInt(min: number, max: number, ...parts: (string | number)[]): number {
  const f = seededFloat(...parts);
  return Math.floor(f * (max - min + 1)) + min;
}

/** Deterministic pick from an array. */
export function seededChoice<T>(arr: T[], ...parts: (string | number)[]): T {
  const idx = seededInt(0, arr.length - 1, ...parts);
  return arr[idx];
}

/** Reusable stream: call .next() repeatedly for successive deterministic floats from one seed. */
export function createStream(...parts: (string | number)[]) {
  const rng = mulberry32(seedFrom(...parts));
  return {
    next: () => rng(),
    int: (min: number, max: number) => Math.floor(rng() * (max - min + 1)) + min,
    choice: <T>(arr: T[]): T => arr[Math.floor(rng() * arr.length)],
  };
}
