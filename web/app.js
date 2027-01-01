import { die } from "./die.js";
import * as E from "./engine.js";
import * as reader from "./reader.js";

/* ---------- small helpers ---------- */
const $ = id => document.getElementById(id);
function h(tag, props, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props ?? {})) {
    if (v === false || v == null) continue;
    if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
    else if (k === "value") el.value = v;
    else el.setAttribute(k, v === true ? "" : v);
  }
  el.append(...kids.flat(9).filter(x => x != null && x !== false));
  return el;
}
const clone = x => structuredClone(x);
const cap = s => s[0].toUpperCase() + s.slice(1);
const list = xs => xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs.at(-1)}`;
const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;
const mark = i => h("span", { class: `mark g${i}`, "aria-hidden": "true" }, "ABC"[i]);

/* ---------- words ---------- */
const FIELD = {
  from: "the first slot it can use", to: "the last slot it can use",
  min: "how many slots a limited result needs", full: "how many slots a full result needs",
  split: "whether its slots can be apart",
};
const ASK = {
  from: "What is the first slot you can use?", to: "What is the last slot you can use?",
  min: "How many slots give a limited result?", full: "How many slots give a full result?",
  split: "Can those slots be apart?",
};
const words = r => `${r.from === r.to ? `Useful only in slot ${r.from}` : `Useful from slot ${r.from} to slot ${r.to}`}. `
  + `Limited result: ${plural(r.min, "slot")}. Full result: ${plural(r.full, "slot")}`
  + (r.full > 1 ? (r.split ? ", and they can be apart." : ", in a row.") : ".");
const say = (f, v) => f === "split" ? (v ? "yes" : "no") : String(v);

const NOTES = [
  "We can only run early, any time from slot 1 to slot 3. One slot gets us a small demo. Two back to back gets us the whole thing.",
  "Anything between slots 2 and 5 works. One slot is useful, two gives the full demo. We save a checkpoint, so the two can be apart.",
  "We are free from slot 4 to slot 6. A single slot still shows something. The full run is two in a row, because we can't resume once stopped.",
];
const CORRUPT_NOTE = "Our checkpoint is corrupt, so we can't pause any more. A full run now has to be two slots in a row.";

/* ---------- state ---------- */
const STEPS = ["The booking", "A slot breaks", "An honest change", "A false claim", "Try it yourself"];
const BLUFF = "One slot is no use to us any more. It is two in a row or nothing.";
// In steps 3 and 4 one group sends a note. Nothing is filled in until the model has read it.
const SENDER = { 3: 1, 4: 2 };
let S;
function fresh() {
  const b = E.brief();
  S = {
    step: 1, tab: 0, scene: null, epoch: (S?.epoch ?? 0) + 1,
    first: { rules: b.groups.map(g => clone(g.rule)), notes: [...NOTES] }, // what was sealed at the start
    world: b.world, groups: b.groups, notes: [...NOTES], confirmed: [...NOTES],
    claims: {}, edit: b.groups.map(g => clone(g.rule)), draft: {}, said: {}, seen: {}, flips: {}, cells: null,
  };
}
const corrupted = () => ({ ...S.groups[1].rule, split: false });

// The moment after the outage, with the rules sealed in step 1 and no late claims.
function outage() {
  S.groups.forEach((g, i) => { g.rule = clone(S.first.rules[i]); });
  // History is whatever was really booked in step 1, not the brief's example.
  const start = E.brief().world, booked = {};
  E.negotiate(start, S.groups).held.forEach((h, g) => h.forEach(s => { booked[s] = g; }));
  S.world = Object.assign(start, { offline: [4], used: 1 in booked ? { 1: booked[1] } : {}, now: 2, booked });
  clearClaims();
}
// Load a story step. Rules and notes return to what was sealed in step 1. Shortfalls are kept.
function go(step) {
    S.step = step; S.scene = null; // first, because setRule seals in step 1 and claims afterwards
  outage();
  if (step === 1) S.world = E.brief().world;
  if (step === 3) S.notes[1] = CORRUPT_NOTE;
  if (step === 4) S.notes[2] = BLUFF;
  if (step > 1) reader.load().catch(() => {}); // have the model ready before it is needed
  S.tab = SENDER[step] ?? S.tab;
}
function clearClaims() {
  S.epoch++;
  S.claims = {}; S.draft = {}; S.said = {}; S.seen = {}; S.flips = {};
  S.notes = [...S.first.notes]; S.confirmed = [...S.notes];
  S.edit = S.groups.map(g => clone(g.rule)); S.raw = {};
}
function borealNews() {
  S.notes[1] = S.confirmed[1] = CORRUPT_NOTE;
  setRule(1, corrupted());
}
// In step 1 a change edits the sealed rule. Later, any change is a claim and gets tested.
function setRule(i, rule) {
  S.edit[i] = { ...rule };
  if (E.problem(rule, S.world.slots)) return;
  if (S.step === 1 && !S.world.used[1]) {
    S.groups[i].rule = { ...rule }; S.first.rules[i] = { ...rule };
  } else if (E.changed(S.groups[i].rule, rule).length) S.claims[i] = { ...rule };
  else delete S.claims[i];
}
function confirmFields(i, fields) {
  const next = { ...S.groups[i].rule };
  fields.forEach(f => { next[f] = S.claims[i][f]; });
  // If those fields make no sense without the rest, the steward has to confirm the whole claim.
  return E.problem(next, S.world.slots) ? E.changed(S.groups[i].rule, S.claims[i]) : fields;
}
function stewardConfirms(i, fields) {
  const rule = { ...S.groups[i].rule };
  confirmFields(i, fields).forEach(f => { rule[f] = S.claims[i][f]; });
  S.groups[i].rule = rule;
  setRule(i, S.claims[i]);
}

/* ---------- everything shown is worked out here, by the engine ---------- */
function compute() {
  const { world, groups, claims } = S;
  const eff = E.effective(world, groups, claims);
  const asked = E.test(world, groups, claims); // all claims as made, before anything is held back
  const deal = E.negotiate(world, eff.groups);
  const best = E.plan(world, eff.groups);
  const cases = Object.keys(claims).map(Number).map(i => {
    const held = eff.blocked.filter(d => d.group === i);
    const fields = [...new Set(held.flatMap(d => d.fields))];
    const sealedRule = groups[i].rule, standing = eff.standing[i];
    const without = E.negotiate(world, eff.groups.map((g, j) => j === i ? { ...g, rule: sealedRule } : g));
    return {
      i, due: held.length > 0, fields,
      accepted: standing ? E.changed(sealedRule, standing) : [],
      // Measured by the sealed rule, so a claim cannot move its own goalposts.
      before: held.length ? held[0].from : E.level(sealedRule, without.held[i]),
      after: held.length ? held[0].to : E.level(sealedRule, deal.held[i]),
      bundle: held[0]?.bundle,
      harm: (held.length ? asked : eff.test).harm.filter(x => x.by === i),
      standing,
    };
  });
  // A claim that was fine and now pays has flipped. Remember which change did it.
  for (const c of cases) {
    const key = JSON.stringify(claims[c.i]), was = S.seen[c.i];
    const others = Object.fromEntries(Object.entries(claims).filter(([j]) => +j !== c.i).map(([j, r]) => [j, JSON.stringify(r)]));
    if (!c.due || was?.key !== key) delete S.flips[c.i];
    if (c.due && was?.key === key && !was.due) {
      const cause = Object.keys(others).filter(j => was.others[j] !== others[j]).map(j => groups[j].name);
      S.flips[c.i] = cause.length ? `${list(cause)} then changed a claim` : "The calendar or the history then changed";
    }
    c.flip = S.flips[c.i];
    S.seen[c.i] = { key, due: c.due, others };
  }
  for (const i of Object.keys(S.seen)) if (!(i in claims)) { delete S.seen[i]; delete S.flips[i]; }
  // Groups with no claim of their own answered extra offers while claims were checked.
  const quiet = groups.map((_, i) => i).filter(i => !claims[i]);
  const all = E.leak(world, groups, [...deal.log, ...eff.trace]), leak = E.leak(world, eff.groups, deal.log);
  const extra = { offers: eff.trace.length, bits: quiet.reduce((a, i) => a + all[i].bits - leak[i].bits, 0) };
  return { eff, deal, best, cases, leak, extra };
}

const summary = levels => E.LEVEL.toReversed().map((name, k) => {
  const who = levels.flatMap((l, i) => l === 2 - k ? [S.groups[i].name] : []);
  return who.length ? `${list(who)}: ${name}` : null;
}).filter(Boolean).join(". ") + ".";

// Why a group settles for less: the best schedule that gives it a full run, judged by the lab's ranking.
function whyLess(R, i) {
  const groups = R.eff.groups;
  let best = null;
  for (const a of E.assignments(S.world, groups.length)) {
    const lv = a.held.map((x, j) => E.level(groups[j].rule, x));
    if (lv[i] !== 2) continue;
    const sc = E.rank(lv, groups);
    const k = best ? sc.findIndex((x, n) => x !== best[n]) : 0;
    if (!best || (k >= 0 && sc[k] > best[k])) best = sc;
  }
  const name = groups[i].name;
  if (!best) return `${name} settles for less. The slots that are left cannot give it a full run.`;
  const k = R.deal.score.findIndex((x, n) => x > best[n]);
  const now = R.deal.score[k], then = best[k];
  return [
    `${name} settles for less. A full run for it would leave only ${plural(then, "group")} with any result, not ${now}.`,
    `${name} settles for less. A full run for it would mean ${plural(then, "full result")} in all, not ${now}.`,
    `${name} settles for less. Giving it a full run would favour groups that lost out less often before (${then} past losses repaid, not ${now}).`,
  ][k] ?? `${name} settles for less. Another schedule ranks the same. This one uses fewer slots or changes fewer bookings.`;
}

/* ---------- drawing ---------- */
function drawRail() {
  $("rail").replaceChildren(...STEPS.map((name, k) => h("li", { class: k + 1 < S.step ? "past" : null },
    h("button", { type: "button", id: `step-${k + 1}`, "aria-current": S.step === k + 1 ? "step" : null, onclick: () => act(() => go(k + 1)) },
      h("span", { class: "stop" }, String(k + 1)), h("span", null, name)))));
}

const unread = () => { const i = SENDER[S.step]; return i !== undefined && !S.claims[i] && S.confirmed[i] !== S.notes[i]; };
const name = i => S.groups[i].name;
function drawStory(R) {
  const i = SENDER[S.step], c = R.cases.find(x => x.i === i), wait = unread(), draft = S.draft[i];
  const less = S.groups.map((_, k) => k).filter(k => R.deal.levels[k] < 2), hurt = c ? list([...new Set(c.harm.map(x => name(x.to)))]) : "";
  const [title, text] = {
    1: ["Three groups share one GPU", "There are six one-hour slots. Two slots give a group its full result. One slot gives a limited one. Today everyone fits."],
    2: ["Slot 4 breaks. Someone must settle for less.", `Slot 1 is already used, so only the rest can move. The groups vote on new plans. ${less.length ? `${list(less.map(name))} ${less.length > 1 ? "get" : "gets"} a limited result this time.` : "Everyone still fits."}`],
    3: draft ? ["The AI has read Boreal’s note", "Boreal checks the reading. Nothing counts until Boreal confirms it."]
      : wait ? ["Boreal’s plan falls apart", "Its saved progress is corrupt, so its two slots must now be back to back. It writes that in a private note. Read it with the AI on Boreal’s device."]
      : c?.due ? ["This change helps Boreal, so it needs proof", "With the numbers as you set them, Boreal would gain."]
      : ["No proof needed", `The change does not help Boreal, so nobody asks why.${hurt ? ` It does cost ${hurt}, and everyone can see that.` : ""}`],
    4: draft ? ["The AI has read Cobalt’s note", "Cobalt checks the reading. Nothing counts until Cobalt confirms it."]
      : wait ? ["Now Cobalt tries its luck", "Back to the moment slot 4 broke. Cobalt got one slot and wants two, so it claims one slot is useless. Read its note."]
      : c?.due ? ["Caught: this claim needs proof", `If everyone believed it, Cobalt would get more${hurt ? ` and ${hurt} would pay for it` : ""}. So the plan stays as it was until someone trusted checks.`]
      : ["This claim is accepted", "With the numbers as they stand, it does not help Cobalt."],
    5: ["Your turn", "Pick an example, or choose a group and write your own note. Switch slots off. Change who lost out before. Everything recalculates."],
  }[S.step];
  $("story").replaceChildren(h("div", null, h("h3", { id: "story-h" }, title), h("p", null, text)),
    h("div", { class: "row" },
      wait && !draft && h("button", { type: "button", id: "read-story", class: "main", "aria-disabled": S.busy ? "true" : null, onclick: () => S.busy || readNote(i) }, S.busy ? "Reading…" : `Read ${name(i)}’s note`),
      draft && h("button", { type: "button", id: "same", class: "main", disabled: draft.unsure.some(f => draft.rule[f] === null), onclick: () => act(() => acceptDraft(i)) }, `${name(i)} confirms`),
      S.step < 5 && !wait && h("button", { type: "button", id: "next", class: "main", onclick: () => act(() => go(S.step + 1)) }, `Next: ${STEPS[S.step].toLowerCase()}`),
      wait && !draft && !S.busy && h("button", { type: "button", id: "skip-read", onclick: () => act(() => skipRead(i)) }, "Skip the AI")));
}
function skipRead(i) { S.confirmed[i] = S.notes[i]; S.said[i] = ""; setRule(i, i === 1 ? corrupted() : needsAll(2)); }
// A late note reports a change, so anything it does not mention stays as it was.
function acceptDraft(i) {
  const d = S.draft[i].rule, rule = E.merge(S.edit[i], d);
  if (S.draft[i].unsure.some(f => d[f] === null)) return;
  if (E.problem(rule, S.world.slots)) return;
  delete S.draft[i]; S.confirmed[i] = S.notes[i]; S.said[i] = ""; S.scene = null; setRule(i, rule);
}

function askUnsure(i, f) {
  const d = S.draft[i], sel = h("select", { id: `u-${f}`, onchange: e => act(() => { d.rule[f] = e.target.value === "" ? null : parse(f, e.target.value); }) }, h("option", { value: "" }, "Choose"), options(f, S.world.slots).map(([v, t]) => h("option", { value: v }, t)));
  sel.value = d.rule[f] === null ? "" : say(f, d.rule[f]); return sel;
}

// What the system is doing, in order, with the real values. The divider shows what leaves a device.
function drawFlow(R) {
  const el = $("flow"), i = SENDER[S.step]; el.hidden = S.step === 5;
  if (el.hidden) return;
  const card = (state, n, title, ...body) => h("li", { class: state }, h("span", { class: "no" }, String(n)), h("h4", null, title), h("div", null, body));
  const votes = R.deal.log.at(-1)?.votes ?? [], offers = R.deal.log.length, vetoed = offers - 1;
  const yes = h("p", { class: "votes" }, S.groups.map((g, k) => h("span", null, mark(k), votes[k] ? "Yes" : "No")));
  if (i === undefined) {
    el.replaceChildren(h("h4", { class: "flow-h" }, "What happens behind the scenes"), h("div", { class: "lanes-2 all" }, h("section", { class: "shared" }, h("h5", null, "Shared with everyone"), h("ol", null,
      card("done", 1, "The coordinator offers a plan", h("p", null, "Best first: most groups served, then most full results, then whoever lost out before.")),
      card("done", 2, "Each group answers yes or no", yes, h("p", null, "No reasons given. Their notes stay private.")),
      card("done", 3, "The first plan all accept wins", h("p", null, h("b", null, vetoed ? `Agreed on offer ${offers}.` : "Agreed on the first offer."), " It matches a planner that can see everything."))))));
    return;
  }
  const d = S.draft[i], c = R.cases.find(x => x.i === i), claimed = S.claims[i], got = claimed ?? d?.rule, at = claimed || c ? 4 : d ? 3 : S.busy ? 2 : 1;
  const state = n => n < at || (at === 4) ? "done" : n === at ? "now" : "later", fields = claimed ? E.changed(S.groups[i].rule, claimed) : d?.heard ?? [];
  const plain = f => ({ from: `First slot: ${got.from}`, to: `Last slot: ${got.to}`, min: `Limited result needs ${plural(got.min, "slot")}`, full: `Full result needs ${plural(got.full, "slot")}`, split: got.split ? "Slots can be apart" : "Slots must be in a row" })[f];
  el.replaceChildren(h("h4", { class: "flow-h" }, "What happens behind the scenes"), h("div", { class: "lanes-2" },
    h("section", { class: "own" }, h("h5", null, `On ${name(i)}’s own device`), h("ol", null,
      card(state(1), 1, "A private note", h("blockquote", null, S.notes[i])),
      card(state(2), 2, "A small AI reads it", S.busy ? h("p", { id: "said-flow" }, S.said[i]) : S.raw?.[i] && at > 1 ? [h("code", null, S.raw[i].line), h("p", null, `Read in ${S.raw[i].took}, in this browser. “?” means the note does not say. Anything the AI is unsure of becomes a question.`)] : at > 1 ? h("p", null, "Skipped. The rule was set by hand.") : h("p", null, S.said[i] || "It turns free text into a short rule. It never decides anything.")),
      card(state(3), 3, `${name(i)} confirms`, got ? h("ul", null, fields.map(f => h("li", null, plain(f))), (claimed ? [] : d.unsure).map(f => h("li", { class: "doubt" }, h("label", { for: `u-${f}` }, `Not sure. ${ASK[f]}`), askUnsure(i, f)))) : h("p", null, "The group checks the reading before it counts.")))),
    h("section", { class: "shared" }, h("h5", null, "Shared with everyone"), h("ol", null,
      card(c ? (c.due ? "done stop" : "done pass") : "later", 4, `Would it help ${name(i)}?`, c ? [h("p", { class: "gain" }, shift(c.before, c.after)), h("p", null, h("b", null, c.due ? "Yes, so proof is due." : "No, so no proof is needed."))] : h("p", null, "Plan the day with and without the change, then compare the group’s own result.")),
      card(c ? "done" : "later", 5, "The groups vote again", c ? [yes, h("p", null, c.due ? "The doubtful claim is left out, so the plan does not move." : vetoed ? `${plural(vetoed, "offer")} vetoed, then all agreed.` : "All agreed on the first offer.")] : h("p", null, "Only yes or no is shared, never the note."))))));
}

function drawSheet(R) {
  const { world, groups } = S, slots = Array.from({ length: world.slots }, (_, k) => k + 1);
  const owner = s => R.deal.held.findIndex(x => x.includes(s));
  const cells = slots.map(s => world.offline.includes(s) ? "offline" : owner(s));
  const late = S.step > 1;
  const cell = (s, g) => {
    const off = world.offline.includes(s), used = s in world.used;
    const moved = late && !off && g !== (world.booked[s] ?? -1);
    const turned = S.cells && S.cells[s - 1] !== cells[s - 1];
    return h("td", { class: ["slot", off ? "off" : g < 0 ? "free" : `g${g}`, moved && "moved", turned && "turned"].filter(Boolean).join(" ") },
      h("b", null, off ? "Offline" : g < 0 ? "Free" : groups[g].name),
      used && h("small", null, "used"), !used && moved && h("small", null, "changed"));
  };
  const table = h("table", { class: "times" },
    h("caption", { class: "sr" }, "Who has the GPU in each one-hour slot"),
    h("thead", null, h("tr", null, h("th", { scope: "col" }, "Slot"), slots.map(s => h("th", { scope: "col" }, String(s))))),
    h("tbody", null,
      late && h("tr", { class: "was" }, h("th", { scope: "row" }, "Was"), slots.map(s => h("td", null, groups[world.booked[s]]?.name ?? "Free"))),
      h("tr", { class: "now" }, h("th", { scope: "row" }, "Now"), slots.map(s => cell(s, owner(s)))),
      h("tr", { class: "switch" }, h("th", { scope: "row" }, "Online"), slots.map(s => {
        const past = s < world.now, on = !world.offline.includes(s);
        return h("td", null, h("button", { type: "button", role: "switch", id: `on-${s}`, "aria-checked": String(on), "aria-label": `Slot ${s} online`, disabled: past,
          onclick: () => act(() => { world.offline = on ? [...world.offline, s].sort() : world.offline.filter(x => x !== s); }) }, past ? "Past" : on ? "On" : "Off"));
      }))));
  S.cells = cells;
  const people = h("ul", { class: "people" }, groups.map((g, i) => {
    const l = R.deal.levels[i];
    const step = (d, label) => h("button", { type: "button", id: `sf-${i}-${d}`, "aria-label": `${label} past shortfall for ${g.name}`, disabled: g.shortfalls + d < 0 || g.shortfalls + d > 9, onclick: () => act(() => { g.shortfalls += d; }) }, d > 0 ? "+" : "−");
    return h("li", null, mark(i),
      h("div", null, h("b", null, g.name), h("span", { class: `lvl l${l}` }, cap(E.LEVEL[l]))),
      h("div", { class: "short" }, h("span", null, "Lost out before"), step(-1, "Remove a"), h("output", null, String(g.shortfalls)), step(1, "Add a")));
  }));
  const less = groups.map((_, i) => i).filter(i => R.deal.levels[i] < 2);
  $("sheet").replaceChildren(
    h("h2", { id: "sheet-h" }, S.step === 5 ? "3. Watch the schedule" : "The schedule", h("span", null, late ? "changed after slot 1" : "as booked")),
    table, people,
    h("div", { class: "why" }, less.length ? less.map(i => h("p", null, whyLess(R, i))) : h("p", null, "Everyone gets a full run."),
      h("p", { class: "fine" }, "How plans are ranked: serve the most groups, then give the most full results, then favour groups that lost out before.")));
}

const shift = (a, b) => h("span", { class: "shift" }, h("b", null, cap(E.LEVEL[a])), h("span", { "aria-hidden": "true" }, " → "), h("span", { class: "sr" }, " to "), h("b", null, cap(E.LEVEL[b])));
const verdictWord = c => c.due ? "Proof needed" : "No proof needed";

function drawNotice(R) {
  const name = i => S.groups[i].name;
  const cards = [...R.cases].sort((a, b) => b.due - a.due).map(c => {
    const harm = c.harm.map(x => h("li", null, `${name(x.to)}: `, shift(x.before, x.after)));
    const fields = c.due && confirmFields(c.i, c.fields);
    return h("article", { class: c.due ? "card due" : "card ok" },
      h("h3", null, mark(c.i), h("span", null, `${name(c.i)}: `, h("strong", null, verdictWord(c)))),
      c.flip && h("p", { class: "flip" }, `This claim was accepted at first. ${c.flip}, and now it helps ${name(c.i)}.`),
      c.due ? [
        h("p", null, "In doubt: ", h("b", null, list(c.fields.map(f => FIELD[f]))), "."),
        h("p", null, `If believed, ${name(c.i)} goes from `, shift(c.before, c.after), c.bundle ? ". That compares all open claims together with none of them." : "."),
        harm.length > 0 && h("div", null, "It would cost:", h("ul", null, harm)),
        h("p", null, h("b", null, "The schedule ignores this part"), " until a steward, someone the whole lab trusts, confirms it."),
        c.accepted.length > 0 && h("p", null, `Accepted without proof: ${list(c.accepted.map(f => FIELD[f]))}.`),
        h("div", { class: "row" },
          h("button", { type: "button", id: `ok-${c.i}`, class: "main", onclick: () => act(() => stewardConfirms(c.i, c.fields)) }, fields.length > c.fields.length ? "Steward confirms the whole claim" : "Steward confirms this part"),
          h("button", { type: "button", id: `drop-${c.i}`, onclick: () => act(() => { setRule(c.i, c.standing ?? S.groups[c.i].rule); }) }, "Withdraw this part")),
      ] : [
        h("p", null, `Accepted. The change does not help ${name(c.i)}: `, shift(c.before, c.after), ", judged by the rule it agreed before slot 1."),
        harm.length > 0 ? h("div", { class: "harm" }, h("b", null, "Cost to others, shown to everyone"), h("ul", null, harm)) : h("p", null, "It costs no other group a result."),
      ]);
  });
  $("notice").className = cards.length ? "first" : "";
  $("notice").replaceChildren(h("h2", { id: "notice-h" }, "The verdict"),
    ...(cards.length ? cards : [h("p", { class: "quiet" }, S.step === 1 ? "None yet. Rules are still being sealed, so changes here are free." : "No open claims.")]));
}

/* Ready-made bluffs. They only fill in claims. The engine decides what happens. */
function needsAll(i, extra) { const r = { ...S.groups[i].rule, ...extra }; return { ...r, min: r.full }; }
function scene(id, i, note, extra) {
  outage(); S.scene = id; S.tab = i;
  S.notes[i] = S.confirmed[i] = note;
  setRule(i, needsAll(i, extra));
}
function drawBench() {
  const el = $("bench"); el.hidden = S.step !== 5;
  if (el.hidden) return;
  const pick = (id, title, sub, fn) => h("button", { type: "button", id: `cheat-${id}`, "aria-pressed": String(S.scene === id), onclick: () => act(fn) }, h("b", null, title), h("span", null, sub));
  const waiting = S.scene === "wait" && !S.claims[1];
  el.replaceChildren(h("h2", { id: "bench-h" }, "1. Pick an example"),
    h("div", { class: "cheats" },
      pick("plain", "Cobalt overstates its need", "“One slot is useless to us now.”", () => scene("plain", 2, BLUFF)),
      pick("wait", "Atlas claims early", "Harmless at first. Then Boreal speaks.", () => scene("wait", 0, "One slot is no use to us any more. It is two in a row or nothing.")),
      pick("mix", "Cobalt mixes true and false", "Mixed in with a harmless change.", () => scene("mix", 2, "We can't start before slot 5, and one slot is no use to us any more.", { from: Math.min(5, S.first.rules[2].to) }))),
    waiting && h("button", { type: "button", id: "then-boreal", class: "main", onclick: () => act(borealNews) }, "Now Boreal reports its corrupt checkpoint") || "",
    h("p", { class: "fine" }, S.scene ? "This starts again from the outage, with other claims cleared, so you can see one claim at a time." : "Or skip this and write your own note below."),
    Object.keys(S.claims).length ? h("button", { type: "button", id: "clear", onclick: () => act(() => { clearClaims(); S.scene = null; }) }, "Clear all claims") : "");
}

const options = (field, slots) => field === "split" ? [["yes", "can be apart"], ["no", "must be in a row"]] : Array.from({ length: slots }, (_, k) => [String(k + 1), String(k + 1)]);
const parse = (field, v) => field === "split" ? v === "yes" : +v;

function drawDevice(R) {
  const i = S.tab, g = S.groups[i], slots = S.world.slots, rule = S.edit[i], late = S.step > 1;
  const tabs = h("div", { class: "tabs", role: "tablist", "aria-label": "Pick a group" }, S.groups.map((x, j) =>
    h("button", { type: "button", role: "tab", id: `tab-${j}`, "aria-selected": String(j === i), "aria-controls": "panel", tabindex: j === i ? "0" : "-1",
      onclick: () => act(() => { S.tab = j; }),
      onkeydown: e => {
        const d = { ArrowRight: 1, ArrowLeft: 2 }[e.key];
        if (d) { e.preventDefault(); act(() => { S.tab = (j + d) % 3; }); $(`tab-${S.tab}`).focus(); }
      } }, mark(j), x.name)));

  const edited = h("p", { class: "fine", id: "edited", hidden: S.notes[i] === S.confirmed[i] || !!S.draft[i] }, "The note has changed since this rule was confirmed. Read it, or set the rule by hand.");
  const note = h("textarea", { id: `note-${i}`, rows: "4", maxlength: "600", spellcheck: "true",
    oninput: e => { S.notes[i] = e.target.value; if (!late) S.first.notes[i] = e.target.value; edited.hidden = S.notes[i] === S.confirmed[i]; } });
  note.value = S.notes[i];

  const pick = (f, k = f) => {
    const sel = h("select", { id: `${k}-${i}`, "aria-label": ASK[f], onchange: e => act(() => { S.scene = null; setRule(i, { ...S.edit[i], [f]: parse(f, e.target.value) }); }) },
      options(f, slots).map(([v, t]) => h("option", { value: v }, t)));
    sel.value = say(f, rule[f]);
    return sel;
  };
  const wrong = E.problem(rule, slots);
  const c = R.cases.find(x => x.i === i);
  const diff = E.changed(g.rule, rule);

  $("device").className = `device edge${i}`;
  $("device").replaceChildren(tabs,
    h("div", { id: "panel", role: "tabpanel", "aria-labelledby": `tab-${i}` },
      h("p", { class: "lock" }, h("b", null, `On ${g.name}’s own device.`), " A small AI model here reads the note. The note is never sent."),
      h("label", { for: `note-${i}` }, "Private note"), note,
      h("div", { class: "row" }, h("button", { type: "button", id: "read", "aria-disabled": S.busy ? "true" : null, onclick: () => S.busy || readNote(i) }, S.busy ? "Reading…" : "Read with local AI")),
      edited,
      h("p", { class: "said", id: "said", role: "status" }, S.said[i] ?? ""),
      S.draft[i] ? drawDraft(i) : [
        h("h3", null, late ? `What ${g.name} says now` : `${g.name}’s rule`),
        h("p", { class: "sentence" }, "Useful from slot ", pick("from"), " to slot ", pick("to"), ". A limited result needs ", pick("min"), rule.min === 1 ? " slot" : " slots", ". A full result needs ", pick("full"), rule.full === 1 ? " slot." : [" slots, which ", pick("split"), "."]),
        wrong && h("p", { class: "wrong", role: "alert" }, `${wrong} The last valid rule is still in use.`),
        late && h("p", { class: "fine" }, diff.length ? [h("b", null, "Sealed before slot 1, or confirmed since: "), words(g.rule)] : "This matches the sealed rule. Any change now counts as a late claim."),
        c && !wrong && h("p", { class: c.due ? "here due" : "here" }, h("strong", null, verdictWord(c)), c.due ? `: ${list(c.fields.map(f => FIELD[f]))}. Claimed ${list(c.fields.map(f => say(f, S.claims[i][f])))}, sealed ${list(c.fields.map(f => say(f, g.rule[f])))}.${c.flip ? ` It was accepted at first. ${c.flip}.` : ""}` : ". This claim is accepted."),
      ]));
}

// A reading is only a draft. Gaps become questions, and the owner confirms every line.
function drawDraft(i) {
  const d = S.draft[i], late = S.step > 1, earlier = S.edit[i];
  const shown = E.FIELDS.filter(f => f !== "split" || d.rule.full !== 1);
  const row = f => {
    const heard = d.heard.includes(f), v = d.rule[f];
    const sel = h("select", { id: `d-${f}-${i}`, onchange: e => act(() => { d.rule[f] = e.target.value === "" ? null : parse(f, e.target.value); }) },
      h("option", { value: "" }, "Choose"),
      options(f, S.world.slots).map(([x, t]) => h("option", { value: x }, (f === "split" ? cap(x) : t) + (late && x === say(f, earlier[f]) ? " (same as before)" : ""))));
    sel.value = v === null ? "" : say(f, v);
    return h("li", { class: v === null ? "ask" : null }, h("label", { for: `d-${f}-${i}` }, ASK[f]), sel, h("small", null, heard ? "Read from your note" : d.unsure.includes(f) ? "The AI was not sure. Please answer." : "Your note does not say"));
  };
  const full = () => ({ ...d.rule, split: d.rule.full === 1 ? d.rule.split ?? earlier.split : d.rule.split });
  const accept = () => { const r = full(); delete S.draft[i]; S.confirmed[i] = S.notes[i]; S.said[i] = ""; S.scene = null; setRule(i, r);
    if (late) requestAnimationFrame(() => $("story").scrollIntoView({ block: "start" })); };
  const gaps = E.missing(full()), bad = E.problem(full(), S.world.slots);
  return [
    h("h3", null, "Check this reading"),
    // A late note usually reports one change, so what was heard comes first and the gaps fold away.
    late && d.heard.length + d.unsure.length ? [
      h("ul", { class: "draft" }, shown.filter(f => d.heard.includes(f) || d.unsure.includes(f)).map(row)),
      h("details", { open: d.open ? "" : null, ontoggle: e => { d.open = e.target.open; } }, h("summary", null, "Did anything else change?"), h("ul", { class: "draft" }, shown.filter(f => !d.heard.includes(f) && !d.unsure.includes(f)).map(row))),
    ] : h("ul", { class: "draft" }, shown.map(row)),
    bad && !(late && gaps.length) && h("p", { class: gaps.length ? "fine" : "wrong" }, gaps.length ? `${plural(gaps.length, "question")} left. We do not guess.` : bad),
    h("div", { class: "row" },
      !(late && gaps.length) && h("button", { type: "button", id: "confirm", class: "main", disabled: !!bad, onclick: () => act(accept) }, "Confirm this rule"),
      late && gaps.length > 0 && h("button", { type: "button", id: "same", class: "main", onclick: () => act(() => {
        gaps.filter(f => !d.unsure.includes(f)).forEach(f => { d.rule[f] = earlier[f]; });
        if (!E.problem(full(), S.world.slots)) accept();
      }) }, "Nothing else changed. Make this claim"),
      h("button", { type: "button", id: "discard", onclick: () => act(() => { delete S.draft[i]; S.said[i] = ""; }) }, "Discard")),
  ];
}

async function readNote(i) {
  const note = S.notes[i], epoch = S.epoch;
  if (!note.trim()) { act(() => { S.said[i] = "Write a note first."; }); return; }
  act(() => { S.busy = true; S.said[i] = "Starting the AI on this device."; });
  let message = "", draft = null;
  try {
    await reader.load(p => {
      if (S.epoch === epoch && S.tab === i && p?.status === "progress") for (const id of ["said", "said-flow"]) if ($(id)) $(id).textContent = `Downloading the AI, first time only: ${Math.round(p.progress ?? 0)}%`;
    });
    const t = performance.now(), { line: raw, sure } = await reader.read(note), rule = E.parseLine(raw);
    const took = `${((performance.now() - t) / 1000).toFixed(1)} s`;
    if (!rule) message = "The model did not return a clear rule. Nothing was changed. Set the rule by hand below.";
    else {
      // A slot number outside the calendar cannot be right, so it becomes a question too.
      for (const f of ["from", "to", "min", "full"]) if (rule[f] < 1 || rule[f] > S.world.slots) rule[f] = null;
      // If first and last, or limited and full, contradict each other, neither can be trusted.
      const odd = [...(rule.from > rule.to && rule.to !== null ? ["from", "to"] : []), ...(rule.min > rule.full && rule.full !== null ? ["min", "full"] : [])];
      const unsure = E.FIELDS.filter(f => rule[f] !== null && (sure[f] < reader.SURE || odd.includes(f)));
      unsure.forEach(f => { rule[f] = null; });
      const heard = E.FIELDS.filter(f => rule[f] !== null);
      if (heard.length + unsure.length) { draft = { rule, heard, unsure }; message = `Read on this device in ${took}. The model wrote: ${raw}`; (S.raw ??= {})[i] = { line: raw, took }; }
      else message = "The note gave no scheduling terms the model could read. Set the rule by hand below.";
    }
  } catch (err) { message = reader.status().state === "ready" ? "Reading failed, so nothing was changed. Set the rule by hand below." : err.message; }
  act(() => {
    S.busy = false;
    if (S.epoch !== epoch) return;
    if (S.notes[i] !== note) { S.said[i] = "The note changed while it was being read. Read it again."; return; }
    S.said[i] = message;
    if (draft) S.draft[i] = draft;
  });
}

function drawBack(R) {
  const { groups, world } = S, { deal, best } = R, slots = Array.from({ length: world.slots }, (_, k) => k + 1);
  const offers = deal.log;
  const settled = offers.length > 0 && offers.at(-1).votes.every(Boolean);
  const scrolled = $("record").querySelector(".scroll")?.scrollTop ?? 0;
  $("record").replaceChildren(h("h2", { id: "record-h" }, "What the coordinator saw"),
    h("p", null, `${plural(offers.length, "offer")}, and a plain “accept” or “veto” to each. No notes, no windows, no reasons. `
      + `It was told how many slots a limited and a full result need, and past shortfalls.`),
    h("div", { class: "scroll", tabindex: "0", role: "region", "aria-label": "Offers and answers" }, h("table", { class: "offers" },
      h("thead", null, h("tr", null, h("th", { scope: "col" }, "Offer"), h("th", { scope: "col" }, "Slots 1 to ", String(world.slots)), groups.map(g => h("th", { scope: "col" }, g.name)))),
      h("tbody", null, offers.map((o, k) => h("tr", { class: settled && k === offers.length - 1 ? "agreed" : null },
        h("th", { scope: "row" }, String(k + 1), settled && k === offers.length - 1 && h("span", null, " agreed")),
        h("td", null, h("span", { class: "strip", role: "img", "aria-label": slots.map(s => { const g = o.held.findIndex(x => x.includes(s)); return `${s} ${g < 0 ? "empty" : groups[g].name}`; }).join(", ") },
          slots.map(s => { const g = o.held.findIndex(x => x.includes(s)); return h("i", { class: g < 0 ? "none" : `g${g}` }, g < 0 ? "–" : "ABC"[g]); }))),
        o.votes.map((v, g) => h("td", { class: o.levels[g] === 0 ? "na" : v ? "yes" : "no" }, o.levels[g] === 0 ? "No slot offered" : `${v ? "✓ Accept" : "✕ Veto"} ${E.LEVEL[o.levels[g]]}`)))))))); 
  $("record").querySelector(".scroll").scrollTop = scrolled;

  const fmt = x => x.toFixed(1);
  const ok = R.leak.every(x => Number.isFinite(x.bits) && x.all > 0);
  $("leak").replaceChildren(h("h2", { id: "leak-h" }, "What that gave away"),
    h("p", null, ok ? [h("b", { class: "big" }, fmt(R.leak.reduce((a, x) => a + x.bits, 0))), ` bits in this round. Handing over the rules would give away ${fmt(R.leak.reduce((a, x) => a + x.total, 0))}.`] : "Some rule on the calendar can never be met, so part of this cannot be measured."),
    h("ul", { class: "bars" }, R.leak.map((x, i) => {
      if (!Number.isFinite(x.bits)) return h("li", null, h("b", null, groups[i].name), " Not measurable: this rule can never be met.");
      const bar = h("span", { class: `g${i}` }); bar.style.width = `${x.total ? 100 * x.bits / x.total : 0}%`;
      return h("li", null, h("b", null, groups[i].name), ` ${fmt(x.bits)} of ${fmt(x.total)} bits`, h("span", { class: "bar", "aria-hidden": "true" }, bar), h("small", null, `${x.left} of ${x.all} possible rules still fit its answers.`));
    })),
    ...(Object.keys(S.claims).length ? [h("p", null, `Checking the claims replayed ${plural(R.extra.offers, "offer")}. That gave away ${fmt(Math.max(0, R.extra.bits))} more bits about the groups that claimed nothing.`)] : []),
    h("p", { class: "fine" }, "Counts the hidden window and whether slots can be apart. Each new round of offers can give away more."));

  const all = deal.held.flat(), same = JSON.stringify(deal.score) === JSON.stringify(best.score);
  const usedOk = Object.entries(world.used).every(([s, g]) => deal.held[g].includes(+s));
  const check = (good, yes, no) => h("li", { class: good ? "yes" : "no" }, h("span", { "aria-hidden": "true" }, good ? "✓ " : "✕ "), good ? yes : no);
  $("checks").replaceChildren(h("h2", { id: "checks-h" }, "Checks on this result"), h("ul", { class: "ticks" },
    check(same, "Equals a planner that sees every rule.", `Falls short of a planner that sees every rule: ${deal.score.join(", ")} against ${best.score.join(", ")}.`),
    check(new Set(all).size === all.length, `Nothing is double booked: ${plural(all.length, "slot")} handed out, ${new Set(all).size} different.`, "A slot is double booked."),
    check(!all.some(s => world.offline.includes(s)), "No offline slot is used.", "An offline slot is used."),
    check(usedOk, S.step > 1 ? "Slot 1 stays as it happened." : "No slot has been used yet.", "A used slot was rewritten.")));

  const start = E.brief().world;
  const rows = [["Original booking", E.negotiate(start, groups.map((g, i) => ({ ...g, rule: S.first.rules[i] })))]];
  if (S.step > 1) rows.push(["After the outage, no late claims", E.negotiate(world, groups.map((g, i) => ({ ...g, rule: S.first.rules[i] })))]);
  rows.push(["Now", { levels: deal.levels, score: deal.score }]);
  $("compare").replaceChildren(h("h2", { id: "compare-h" }, "Before and after"), h("table", { class: "cmp" },
    h("thead", null, h("tr", null, ["", "Any result", "Full", "Shortfalls repaid", "Less than full"].map(t => t ? h("th", { scope: "col" }, t) : h("td", null)))),
    h("tbody", null, rows.map(([t, p]) => h("tr", null, h("th", { scope: "row" }, t), p.score.map(x => h("td", null, String(x))), h("td", null, list(groups.filter((_, i) => p.levels[i] < 2).map(g => g.name)) || "Nobody"))))),
    h("p", { class: "fine" }, "Shortfalls repaid adds up the past shortfalls of groups that now get a full result."));
}

let spoken = "";
function announce(R) {
  const text = [...R.cases.map(c => `${S.groups[c.i].name}: ${verdictWord(c).toLowerCase()}${c.due ? `, about ${list(c.fields.map(f => FIELD[f]))}` : ""}.`
    + (c.flip ? " This claim was accepted until now." : "")
    + (c.due ? "" : c.harm.map(x => ` ${S.groups[x.to].name} drops from ${E.LEVEL[x.before]} to ${E.LEVEL[x.after]}.`).join(""))), summary(R.deal.levels)].join(" ");
  if (text !== spoken) $("live").textContent = spoken = text;
}

// The die at the top mirrors the schedule: one block of silicon per slot.
const light = die($("die"));
function drawLive(R) {
  const { world, groups } = S, slots = Array.from({ length: world.slots }, (_, k) => k + 1);
  const who = slots.map(s => R.deal.held.findIndex(x => x.includes(s)));
  light(who.map(g => g < 0 ? null : g));
  $("live-plan").replaceChildren(...slots.map((s, k) => h("div", { class: who[k] < 0 ? "none" : `t${who[k]}` },
    h("span", null, `Slot ${s}`), h("b", null, world.offline.includes(s) ? "Offline" : who[k] < 0 ? "Free" : groups[who[k]].name))));
}

function draw() {
  const at = document.activeElement?.id;
  const R = compute();
  drawLive(R); drawRail(); document.querySelector("main").dataset.step = S.step; drawStory(R); drawFlow(R); drawSheet(R); drawNotice(R); drawBench(); drawDevice(R); drawBack(R); announce(R);
  if (at && document.activeElement?.id !== at) {
    // Keep the keyboard where it was. If that control is gone, go to the nearest sensible place.
    const to = $(at) && !$(at).disabled && !$(at).closest("[hidden]") ? $(at)
      : at === "next" ? $(`step-${S.step}`) : /^(ok|drop)-/.test(at) ? $("sheet") : at === "then-boreal" ? $("cheat-wait") : $(`tab-${S.tab}`);
    to?.focus({ preventScroll: true });
  }
}
function act(change) { change(); draw(); }

$("reset").addEventListener("click", () => { const busy = S.busy; fresh(); S.busy = busy; draw(); });
fresh();
draw();
