// The brief's comparison, before and after a broken promise, over random labs.
// planner: sees every rule. ours: offers and vetoes plus the claim test. loudest: the group that
// pleads hardest picks first and takes what it wants, a stand-in for persuasion-driven allocation.
import * as E from "../web/engine.js";
import { random, seeded } from "./random.mjs";
const N = +(process.argv[2] ?? 400), rng = seeded(+(process.argv[3] ?? 21));
const zero = () => ({ served: 0, full: 0, worstGroupServed: 0, doubleBooked: 0, bits: 0 });
const out = {}; for (const w of ["before", "after"]) out[w] = { planner: zero(), ours: zero(), loudest: zero() };
const add = (o, held, groups, bits) => {
  const l = held.map((h, i) => E.level(groups[i].rule, h)), all = held.flat();
  o.served += l.filter(Boolean).length / N; o.full += l.filter(x => x === 2).length / N;
  const top = Math.max(...groups.map(g => g.shortfalls)), w = groups.findIndex(g => g.shortfalls === top);
  o.worstGroupServed += (l[w] > 0) / N; o.doubleBooked += new Set(all).size !== all.length; o.bits += bits / N;
};
const loudest = (world, groups, order) => {
  const held = groups.map((_, g) => Object.entries(world.used).filter(([, x]) => x === g).map(([s]) => +s));
  const taken = new Set([...world.offline, ...Object.keys(world.used).map(Number)]);
  for (const g of order) {
    const options = E.assignments(world, groups.length).map(a => a.held[g]).filter(h => h.every(s => held[g].includes(s) || !taken.has(s)));
    options.sort((a, b) => E.level(groups[g].rule, b) - E.level(groups[g].rule, a) || a.length - b.length);
    if (E.level(groups[g].rule, options[0]) > E.level(groups[g].rule, held[g])) { held[g] = options[0]; held[g].forEach(s => taken.add(s)); }
  }
  return held;
};
for (let k = 0; k < N; k++) {
  const { world, groups } = random(rng), order = [0, 1, 2].sort(() => rng() - .5);
  const changer = Math.floor(rng() * 3);
  // A true change for the worse: the checkpoint breaks, or the window shrinks by one slot.
  const r = groups[changer].rule, next = r.split ? { ...r, split: false } : r.to > r.from ? { ...r, to: r.to - 1 } : r;
  const later = groups.map((g, i) => i === changer ? { ...g, rule: next } : g);
  for (const [w, gs] of [["before", groups], ["after", later]]) {
    const n = E.negotiate(world, gs), lk = E.leak(world, gs, n.log);
    add(out[w].planner, E.plan(world, gs).held, gs, lk[0].total);
    add(out[w].ours, n.held, gs, lk.reduce((a, x) => a + x.bits, 0) / 3);
    add(out[w].loudest, loudest(world, gs, order), gs, 0);
  }
}
for (const w in out) for (const m in out[w]) for (const k in out[w][m]) out[w][m][k] = +out[w][m][k].toFixed(3);
console.log(JSON.stringify(out, null, 1));
