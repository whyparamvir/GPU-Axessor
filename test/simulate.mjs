// How often does a late lie pay, and how often is an honest change questioned?
// Every rule a group could claim is tried in each random lab. Prints JSON.
import * as E from "../web/engine.js";
import { random, seeded } from "./random.mjs";
const N = +(process.argv[2] ?? 150), rng = seeded(+(process.argv[3] ?? 11)), S = 6;
const rules = [];
for (let f = 1; f <= S; f++) for (let t = f; t <= S; t++) for (const min of [1, 2]) for (const split of [true, false])
  if (t - f + 1 >= min) rules.push({ from: f, to: t, min, full: 2, split });
const r = { labs: 0, labsWhereLyingPays: 0, labsWhereLyingPaysGuarded: 0, lies: 0, payingLies: 0, payingLiesMissed: 0,
  honest: 0, honestQuestioned: 0, bitsNegotiation: 0, bitsPlanner: 0, offers: 0, mismatch: 0 };
for (let k = 0; k < N; k++) {
  const { world, groups } = random(rng), i = k % 3, me = groups[i].rule;
  const fair = E.level(me, E.negotiate(world, groups).held[i]);
  let open = false, guarded = false;
  r.labs++;
  for (const lie of rules) {
    if (!E.changed(me, lie).length) continue;
    r.lies++;
    const naive = E.level(me, E.negotiate(world, groups.map((g, j) => j === i ? { ...g, rule: lie } : g)).held[i]);
    const e = E.effective(world, groups, { [i]: lie });
    const safe = E.level(me, E.negotiate(world, e.groups).held[i]);
    if (naive > fair) { r.payingLies++; open = true; }
    if (safe > fair) { r.payingLiesMissed++; guarded = true; }
  }
  r.labsWhereLyingPays += open; r.labsWhereLyingPaysGuarded += guarded;
  // An honest change: the truth really moves to another rule.
  const truth = rules[Math.floor(rng() * rules.length)];
  if (E.changed(me, truth).length) { r.honest++; r.honestQuestioned += E.test(world, groups, { [i]: truth }).due.length > 0; }
  const n = E.negotiate(world, groups), l = E.leak(world, groups, n.log);
  r.offers += n.log.length / N; l.forEach(x => { r.bitsNegotiation += x.bits / (3 * N); r.bitsPlanner += x.total / (3 * N); });
  r.mismatch += JSON.stringify(n.score) !== JSON.stringify(E.plan(world, groups).score);
}
console.log(JSON.stringify(r, null, 1));
