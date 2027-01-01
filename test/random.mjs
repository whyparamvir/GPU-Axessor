export function random(rng, slots = 6) {
  const pick = (a, b) => a + Math.floor(rng() * (b - a + 1));
  const groups = ["A", "B", "C"].map(name => {
    const from = pick(1, slots - 1), to = pick(from + 1, slots);
    return { name, shortfalls: pick(0, 3), rule: { from, to, min: 1, full: 2, split: rng() < .5 } };
  });
  return { world: { slots, offline: [pick(2, slots)], used: { 1: pick(0, 2) }, now: 2, booked: {} }, groups };
}
export const seeded = s => () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };

