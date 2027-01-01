import test from "node:test";
import assert from "node:assert/strict";
import * as E from "../web/engine.js";
import { random, seeded } from "./random.mjs";

const outage = () => { const b = E.brief(); b.world.offline = [4]; b.world.used = { 1: 0 }; b.world.now = 2; return b; };
const corrupt = { from: 2, to: 5, min: 1, full: 2, split: false };

test("original booking: everyone full", () => {
  const { world, groups } = E.brief();
  assert.deepEqual(E.plan(world, groups).held, [[1, 2], [3, 4], [5, 6]]);
});
test("slot 4 lost: Atlas and Boreal full, Cobalt limited", () => {
  const { world, groups } = outage(), p = E.plan(world, groups);
  assert.deepEqual([p.levels, p.score], [[2, 2, 1], [3, 2, 3]]);
  assert.deepEqual(p.held, [[1, 2], [3, 5], [6]]);
});
test("checkpoint corrupt: Boreal and Cobalt full, Atlas keeps slot 1", () => {
  const { world, groups } = outage(); groups[1].rule = corrupt;
  const p = E.plan(world, groups);
  assert.deepEqual([p.held, p.score], [[[1], [2, 3], [5, 6]], [3, 2, 2]]);
});
test("offer and veto reaches the planner's result at every stage", () => {
  for (const r of [null, corrupt]) {
    const { world, groups } = outage(); if (r) groups[1].rule = r;
    const n = E.negotiate(world, groups);
    assert.deepEqual(n.held, E.plan(world, groups).held);
  }
});
test("Boreal's claim pays Boreal nothing, so no reason is due, but harm to Atlas is shown", () => {
  const { world, groups } = outage(), t = E.test(world, groups, { 1: corrupt });
  assert.equal(t.due.length, 0);
  assert.deepEqual(t.harm, [{ by: 1, to: 0, before: 2, after: 1 }]);
});
test("Cobalt's lie pays Cobalt, so a reason is due and the sealed rule stands until then", () => {
  const { world, groups } = outage(), lie = { ...groups[2].rule, min: 2 };
  const t = E.test(world, groups, { 2: lie });
  assert.deepEqual(t.due.map(d => [d.group, d.fields, d.from, d.to]), [[2, ["min"], 1, 2]]);
  assert.deepEqual(E.plan(world, E.effective(world, groups, { 2: lie }).groups).levels, [2, 2, 1]);
});
test("a claim that was harmless becomes due when another claim makes it pay (sequential lie)", () => {
  const { world, groups } = outage(), lie = { ...groups[0].rule, min: 2 };
  assert.equal(E.test(world, groups, { 0: lie }).due.length, 0);
  const t = E.test(world, groups, { 0: lie, 1: corrupt });
  assert.deepEqual(t.due.map(d => [d.group, d.fields]), [[0, ["min"]]]);
  assert.deepEqual(E.plan(world, E.effective(world, groups, { 0: lie, 1: corrupt }).groups).held, [[1], [2, 3], [5, 6]]);
});
test("two claims that only look harmless one at a time are caught together", () => {
  const { world, groups } = outage();
  const t = E.test(world, groups, { 1: corrupt, 2: { ...groups[2].rule, min: 2 } });
  assert.deepEqual(t.due.map(d => d.group), [2]);
});
test("a lie hidden behind a true change is caught, and only the lie is questioned", () => {
  const { world, groups } = outage();
  const claim = { from: 3, to: 5, min: 2, full: 2, split: true };
  const t = E.test(world, groups, { 1: corrupt, 2: claim });
  assert.ok(t.due.some(d => d.group === 2 && d.fields.includes("min")));
  const e = E.effective(world, groups, { 1: corrupt, 2: claim });
  assert.equal(e.groups[2].rule.min, 1);
});
test("an honest narrowing made alongside someone else's claim is not questioned", () => {
  const { world, groups } = outage();
  const t = E.test(world, groups, { 1: corrupt, 2: { ...groups[2].rule, from: 5 } });
  assert.equal(t.due.length, 0);
});
test("rule lines parse, keep gaps, merge", () => {
  const u = E.parseLine("from ? to ? | min ? | full ? | split no");
  assert.deepEqual(E.missing(u), ["from", "to", "min", "full"]);
  assert.deepEqual(E.merge(E.brief().groups[1].rule, u), corrupt);
  assert.equal(E.parseLine("sure, here you go"), null);
});

// Independent planner: slot by slot dynamic recursion with its own scoring, no shared helpers.
function oracle(world, groups) {
  const ok = (r, s) => s >= r.from && s <= r.to;
  let best = [-1, -1, -1];
  const go = (s, own) => {
    if (s > world.slots) {
      const got = groups.map((g, i) => {
        const bits = own.map((o, k) => o === i && ok(g.rule, k + 1) ? "1" : "0").join("");
        const n = g.rule.split ? bits.replaceAll("0", "").length : Math.max(...bits.split("0").map(x => x.length));
        return n >= g.rule.full ? "F" : n >= g.rule.min ? "L" : "-";
      });
      const sc = [got.filter(x => x !== "-").length, got.filter(x => x === "F").length,
        got.reduce((a, x, i) => a + (x === "F" ? groups[i].shortfalls : 0), 0)];
      if (sc[0] * 1e4 + sc[1] * 1e2 + sc[2] > best[0] * 1e4 + best[1] * 1e2 + best[2]) best = sc;
      return;
    }
    if (s in world.used) return go(s + 1, [...own, world.used[s]]);
    if (s < world.now || world.offline.includes(s)) return go(s + 1, [...own, null]);
    for (const g of [null, ...groups.keys()]) go(s + 1, [...own, g]);
  };
  go(1, []);
  return best;
}
test("400 random labs: planner matches an independent oracle, negotiation matches both, no double booking", () => {
  const rng = seeded(7);
  for (let k = 0; k < 400; k++) {
    const { world, groups } = random(rng), want = oracle(world, groups);
    assert.deepEqual(E.plan(world, groups).score, want);
    const n = E.negotiate(world, groups);
    assert.deepEqual(n.score, want, JSON.stringify({ world, groups }));
    const all = n.held.flat();
    assert.equal(new Set(all).size, all.length);
    assert.ok(!all.some(s => world.offline.includes(s)));
  }
});

test("600 random labs: no late lie survives in the schedule groups actually get", () => {
  const rng = seeded(5);
  for (let k = 0; k < 600; k++) {
    const { world, groups } = random(rng), i = k % 3, me = groups[i].rule;
    const fair = E.level(me, E.negotiate(world, groups).held[i]);
    for (const lie of [{ ...me, min: 2 }, { ...me, split: !me.split }, { ...me, from: me.from + 1 }, { ...me, to: me.to - 1 }]) {
      if (lie.to - lie.from + 1 < lie.min) continue;
      const got = E.negotiate(world, E.effective(world, groups, { [i]: lie }).groups);
      assert.ok(E.level(me, got.held[i]) <= fair, JSON.stringify({ world, groups, i, lie }));
    }
  }
});

test("a claim that only pays by getting another claim held back is stopped (review finding)", () => {
  const { world, groups } = outage();
  const boreal = { ...groups[1].rule, to: 3 }, atlas = { ...groups[0].rule, from: 2, min: 2 };
  const quiet = E.negotiate(world, E.effective(world, groups, { 1: boreal }).groups);
  const got = E.negotiate(world, E.effective(world, groups, { 0: atlas, 1: boreal }).groups);
  assert.ok(E.level(groups[0].rule, got.held[0]) <= E.level(groups[0].rule, quiet.held[0]));
});
