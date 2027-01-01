// Deterministic scheduling, negotiation and claim testing. No network, no model.
// Rule: {from,to,min,full,split}. Group: {name, shortfalls, rule}.
// World: {slots, offline:[...], used:{slot:groupIndex}, now, booked:{slot:groupIndex}}.

export const LEVEL = ["nothing", "limited", "full"];

export function level(rule, slots) {
  const inside = slots.filter(s => s >= rule.from && s <= rule.to).sort((a, b) => a - b);
  let best = 0, run = 0, prev = null;
  for (const s of inside) {
    run = prev !== null && s === prev + 1 ? run + 1 : 1;
    best = Math.max(best, run);
    prev = s;
  }
  const n = rule.split ? inside.length : best;
  return n >= rule.full ? 2 : n >= rule.min ? 1 : 0;
}

// The lab's public ranking. It needs only promised levels and public history.
export function rank(levels, groups) {
  return [
    levels.filter(l => l > 0).length,
    levels.filter(l => l === 2).length,
    levels.reduce((sum, l, i) => sum + (l === 2 ? groups[i].shortfalls : 0), 0),
  ];
}
const better = (a, b) => { for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i] - b[i]; return 0; };

const cache = new Map();
// Every way to hand out the slots still open, with used slots pinned.
export function assignments(world, n) {
  const key = JSON.stringify([world, n]);
  if (cache.has(key)) return cache.get(key);
  const open = [];
  for (let s = 1; s <= world.slots; s++)
    if (s >= world.now && !world.offline.includes(s) && !(s in world.used)) open.push(s);
  const out = [];
  const walk = (i, held) => {
    if (i === open.length) {
      let moved = 0;
      held.forEach((h, g) => h.forEach(s => { if (world.booked?.[s] !== g) moved++; }));
      out.push({ held: held.map(h => [...h].sort((a, b) => a - b)), moved });
      return;
    }
    for (let g = -1; g < n; g++) {
      if (g >= 0) held[g].push(open[i]);
      walk(i + 1, held);
      if (g >= 0) held[g].pop();
    }
  };
  const start = Array.from({ length: n }, () => []);
  for (const [s, g] of Object.entries(world.used)) start[g].push(+s);
  walk(0, start);
  out.sort((a, b) => a.moved - b.moved || JSON.stringify(a.held).localeCompare(JSON.stringify(b.held)));
  if (cache.size > 200) cache.clear();
  cache.set(key, out);
  return out;
}

// All-seeing planner: reads every rule. Used only as the benchmark.
export function plan(world, groups) {
  let best = null;
  for (const a of assignments(world, groups.length)) {
    const levels = a.held.map((h, i) => level(groups[i].rule, h));
    const score = rank(levels, groups);
    const size = a.held.flat().length;
    const d = best ? better(score, best.score) : 1;
    if (d > 0 || (d === 0 && (size < best.size || (size === best.size && a.moved < best.moved))))
      best = { held: a.held, levels, score, size, moved: a.moved };
  }
  return best;
}

// Coordinator that never sees a rule's window or whether it can split.
// It knows only the public sizes (min, full) and public history. Each group says accept or veto.
export function negotiate(world, groups, answer = (g, held, lvl) => level(groups[g].rule, held) >= lvl) {
  const n = groups.length, pub = groups.map(g => ({ min: g.rule.min, full: g.rule.full }));
  const vectors = [];
  const fill = v => v.length === n ? vectors.push(v) : [0, 1, 2].forEach(l => fill([...v, l]));
  fill([]);
  vectors.sort((a, b) => better(rank(b, groups), rank(a, groups)) || b.join("").localeCompare(a.join("")));
  const usedBy = groups.map((_, g) => Object.values(world.used).filter(x => x === g).length);
  const known = new Map(), log = [];
  // Vectors that tie in the lab's ranking are offered together, fewest changes first.
  for (let i = 0; i < vectors.length;) {
    let j = i;
    while (j < vectors.length && better(rank(vectors[i], groups), rank(vectors[j], groups)) === 0) j++;
    const offers = [];
    for (const v of vectors.slice(i, j)) for (const a of assignments(world, n)) {
      const fits = a.held.every((h, g) => {
        const need = v[g] === 2 ? pub[g].full : v[g] === 1 ? pub[g].min : 0;
        // No slot is handed out beyond the promise. Slots already used may be surplus.
        return h.length >= need && h.length - usedBy[g] <= need;
      });
      if (fits) offers.push({ held: a.held, levels: v, moved: a.moved, size: a.held.flat().length });
    }
    offers.sort((a, b) => a.size - b.size || a.moved - b.moved);
    for (const o of offers) {
      const k = o.held.map((h, g) => `${g}:${h}:${o.levels[g]}`);
      if (k.some(x => known.get(x) === false)) continue;
      const votes = o.held.map((h, g) => {
        if (o.levels[g] === 0) return true;
        if (!known.has(k[g])) known.set(k[g], !!answer(g, h, o.levels[g]));
        return known.get(k[g]);
      });
      log.push({ ...o, votes });
      if (votes.every(Boolean)) return { held: o.held, levels: o.levels, score: rank(o.levels, groups), log };
    }
    i = j;
  }
  return { held: groups.map(() => []), levels: groups.map(() => 0), score: [0, 0, 0], log };
}

// How much of each private rule could be inferred from the accept/veto record, in bits.
export function leak(world, groups, log) {
  return groups.map((g, i) => {
    let all = 0, left = 0;
    for (let from = 1; from <= world.slots; from++) for (let to = from; to <= world.slots; to++)
      for (const split of [true, false]) {
        all++;
        const r = { ...g.rule, from, to, split };
        if (log.every(o => o.levels[i] === 0 || (level(r, o.held[i]) >= o.levels[i]) === o.votes[i])) left++;
      }
    return { bits: left ? Math.log2(all / left) : NaN, total: Math.log2(all), left, all };
  });
}

const swap = (groups, rules) => groups.map((g, i) => ({ ...g, rule: rules[i] }));
export const FIELDS = ["from", "to", "min", "full", "split"];
export const changed = (a, b) => FIELDS.filter(f => a[f] !== b[f]);
const subsets = xs => xs.reduce((acc, x) => acc.concat(acc.map(s => [...s, x])), [[]]);

// Every what-if is replayed through the same offer-and-veto process that makes the real schedule, so
// tie-breaks match and the other groups still answer only accept or veto.
// claims: {groupIndex: claimedRule}, all still unproven. groups carry sealed rules.
// For each claim we ask: is there a version of the truth, made of the sealed rule plus only part of
// this claim, under which the rest of the claim would have bought the claimant a better result?
// If so, only that doubtful part needs a reason. Claims are retested together every time, so a claim
// that is harmless today becomes due the moment it starts to pay.
// trace collects every offer replayed, so the page can count what the check itself gave away.
export function test(world, groups, claims, trace = []) {
  const sealed = groups.map(g => g.rule), ids = Object.keys(claims).map(Number);
  const memo = new Map();
  const run = rules => {
    const k = JSON.stringify(rules);
    if (!memo.has(k)) { const n = negotiate(world, swap(groups, rules)); trace.push(...n.log); memo.set(k, n); }
    return memo.get(k);
  };
  const world_ = (S, i, r) => sealed.map((s, j) => j === i ? r : S.includes(j) ? claims[j] : s);
  const now = run(sealed.map((s, j) => claims[j] ?? s));
  const due = [], harm = [];
  for (const i of ids) {
    const diff = changed(sealed[i], claims[i]), others = ids.filter(j => j !== i);
    // Try the most generous truth first, so the doubtful part is as small as possible.
    const truths = subsets(diff).filter(t => t.length < diff.length).sort((a, b) => b.length - a.length);
    for (const kept of truths) {
      const truth = { ...sealed[i] }; kept.forEach(f => truth[f] = claims[i][f]);
      if (truth.from > truth.to || truth.min > truth.full) continue;
      const worth = p => level(truth, p.held[i]);
      const gain = S => worth(run(world_(S, i, claims[i]))) - worth(run(world_(S, i, truth)));
      const alone = gain(others) > 0;
      const base = worth(run(world_([], i, truth)));
      if (alone || (worth(now) > base && subsets(others).some(S => gain(S) > 0))) {
        due.push({ group: i, fields: diff.filter(f => !kept.includes(f)), truth,
          from: alone ? worth(run(world_(others, i, truth))) : base, to: worth(now), bundle: !alone });
        break;
      }
    }
    const without = run(world_(others, i, sealed[i]));
    groups.forEach((_, j) => {
      const mine = claims[j] ?? sealed[j], b = level(mine, without.held[j]), a = level(mine, now.held[j]);
      if (j !== i && a < b) harm.push({ by: i, to: j, before: b, after: a });
    });
  }
  return { due, harm, plan: now };
}

// Holds back doubtful parts one claim set at a time until nothing in it is due.
function settle(world, groups, claims, trace) {
  const standing = { ...claims }, blocked = [];
  for (;;) {
    const t = test(world, groups, standing, trace);
    if (!t.due.length) return { groups: swap(groups, groups.map((g, i) => standing[i] ?? g.rule)), standing, blocked, test: t };
    for (const d of t.due) {
      blocked.push(d);
      if (changed(groups[d.group].rule, d.truth).length) standing[d.group] = d.truth; else delete standing[d.group];
    }
  }
}

// What scheduling uses. After the field test, one last promise is checked on the final schedule:
// no group does better, by its own sealed rule, for having claimed than if it had stayed quiet.
// This catches a claim whose only use is to get somebody else's claim held back.
export function effective(world, groups, claims, memo = new Map()) {
  const ids = Object.keys(claims).map(Number), key = ids.join(), trace = memo.trace ??= [];
  if (memo.has(key)) return memo.get(key);
  const quiet = i => { const c = { ...claims }; delete c[i]; return effective(world, groups, c, memo); };
  const worth = (e, i) => level(groups[i].rule, e.test.plan.held[i]);
  const gains = e => ids.filter(i => worth(e, i) > worth(quiet(i), i));
  let out = { ...settle(world, groups, claims, trace), trace };
  const first = gains(out);
  if (first.length) {
    const hold = (e, drop) => ({ ...e, blocked: [...e.blocked, ...drop.map(i => ({ group: i, truth: groups[i].rule,
      fields: changed(groups[i].rule, claims[i]), from: worth(quiet(i), i), to: worth(out, i), bundle: true }))] });
    const options = [...first.map(i => hold(quiet(i), [i])), ...ids.filter(i => !first.includes(i)).map(i => hold(quiet(i), [i])),
      hold({ ...settle(world, groups, {}, trace), trace }, ids)];
    out = options.find(e => !gains(e).length) ?? options.reduce((a, e) => gains(e).length < gains(a).length ? e : a);
  }
  memo.set(key, out);
  return out;
}

export function parseLine(text) {
  const m = /from\s+(\d|\?)\s+to\s+(\d|\?)\s*\|\s*min\s+(\d|\?)\s*\|\s*full\s+(\d|\?)\s*\|\s*split\s+(yes|no|\?)/.exec(text);
  if (!m) return null;
  const d = x => x === "?" ? null : +x;
  return { from: d(m[1]), to: d(m[2]), min: d(m[3]), full: d(m[4]), split: m[5] === "?" ? null : m[5] === "yes" };
}
export const missing = r => Object.keys(r).filter(k => r[k] === null);
export const merge = (base, patch) => Object.fromEntries(Object.keys(base).map(k => [k, patch[k] ?? base[k]]));
export function problem(r, slots) {
  if (missing(r).length) return "Something is still unanswered.";
  if (r.from < 1 || r.to > slots || r.from > r.to) return `The window must sit inside slots 1 to ${slots}.`;
  if (r.min < 1 || r.min > r.full) return "A limited result cannot need more slots than a full one.";
  if (r.to - r.from + 1 < r.min) return "The window is too short for even a limited result.";
  return null;
}

export const brief = () => ({
  world: { slots: 6, offline: [], used: {}, now: 1, booked: { 1: 0, 2: 0, 3: 1, 4: 1, 5: 2, 6: 2 } },
  groups: [
    { name: "Atlas", shortfalls: 1, rule: { from: 1, to: 3, min: 1, full: 2, split: false } },
    { name: "Boreal", shortfalls: 2, rule: { from: 2, to: 5, min: 1, full: 2, split: true } },
    { name: "Cobalt", shortfalls: 0, rule: { from: 4, to: 6, min: 1, full: 2, split: false } },
  ],
});
