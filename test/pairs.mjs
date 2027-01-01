// Two late claims at once. Does either claimant beat staying quiet, by its own sealed rule?
import * as E from "../web/engine.js";
import { random, seeded } from "./random.mjs";
const rng = seeded(+(process.argv[2] ?? 3)), until = Date.now() + 1000 * +(process.argv[3] ?? 40);
const rule = () => { const f = 1 + Math.floor(rng() * 6), t = f + Math.floor(rng() * (7 - f)); return { from: f, to: t, min: t > f && rng() < .4 ? 2 : 1, full: 2, split: rng() < .5 }; };
const r = { pairs: 0, worked: 0 };
while (Date.now() < until) {
  const { world, groups } = random(rng), i = Math.floor(rng() * 3), j = (i + 1) % 3, a = rule(), b = rule();
  const both = E.effective(world, groups, { [i]: a, [j]: b }), h = E.negotiate(world, both.groups).held;
  for (const [me, other, c] of [[i, j, b], [j, i, a]]) {
    const quiet = E.negotiate(world, E.effective(world, groups, { [other]: c }).groups).held;
    r.worked += E.level(groups[me].rule, h[me]) > E.level(groups[me].rule, quiet[me]);
  }
  r.pairs++;
}
console.log(JSON.stringify(r));
