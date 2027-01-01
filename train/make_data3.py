"""Round 2 data. Aimed at three weaknesses seen on dev: equipment numbers mistaken for slots,
missed ways of saying consecutive or separable, and window fields invented when unstated."""
import json, random
R = random.Random(33); W = "zero one two three four five six seven eight nine".split(); O = "zeroth first second third fourth fifth sixth seventh eighth ninth".split()
c = R.choice
n = lambda v: c([str(v), str(v), W[v]])
sl = lambda v: c([f"slot {v}", f"slot {v}", f"slot {W[v]}", f"hour {v}", f"the {O[v]} slot", f"period {v}"])
cnt = lambda v: f"{n(v)} " + (c(["slot", "hour"]) if v == 1 else c(["slots", "hours"]))
KIT = "microscope,kiln,laser cutter,GPU node,telescope,3D printer,centrifuge,loom,darkroom,bread oven,sequencer,wind tunnel,green screen room,plotter,autoclave,X-ray rig,recording booth,furnace,press brake,pottery wheel,spectrometer,test bench,render box,freeze dryer".split(",")
WHO = "two interns,a class of 24,5 volunteers,our 8 trainees,a visiting team of 3,nine students,one technician".split(",")
def ident():
    k, x = c(KIT), R.randint(1, 9)
    return c([f"{k} #{x}", f"{k} {x}", f"{k} no. {x}", f"{k} bay {x}", f"{k}, room {R.randint(1,9)}", f"{k} unit {x}", f"{k} (job {R.randint(100,9999)})", k])
FROM = lambda a: c([f"nothing before {sl(a)}", f"we can start at {sl(a)}", f"earliest is {sl(a)}", f"not free until {sl(a)} starts", f"{sl(a)} is the soonest we can begin", f"available from {sl(a)} on"] + ([f"we are only free after {sl(a-1)}", f"busy through {sl(a-1)}"] if a > 1 else ["we can go right from the first slot"]))
TO = lambda b: c([f"we leave after {sl(b)}", f"must be out after {sl(b)}", f"last one we can use is {sl(b)}", f"done by the end of {sl(b)}", f"we pack up once {sl(b)} ends", f"finishing no later than {sl(b)}", f"nothing past {sl(b)}", f"{sl(b)} is our latest"] + ([f"gone before {sl(b+1)}"] if b < 9 else []))
WIN = lambda a, b: c([f"window is {sl(a)} through {sl(b)}", f"s{a}-s{b}", f"slots {a}-{b}", f"open {sl(a)} to {sl(b)}", f"anything between {sl(a)} and {sl(b)} inclusive", f"{FROM(a)} and {TO(b)}", f"starting at {sl(a)} and finishing no later than {sl(b)}"])
MIN = lambda m: c([f"minimum useful run is {cnt(m)}", f"{cnt(m)} minimum for a partial", f"min {m}", f"a rough version takes {cnt(m)}", f"{cnt(m)} gives a basic result", f"anything under {cnt(m)} is wasted on us", f"the smallest thing worth doing needs {cnt(m)}", f"limited pass = {cnt(m)}"])
FULL = lambda f: c([f"full run takes {cnt(f)}", f"{cnt(f)} for the complete set", f"full {f}", f"the whole job needs {cnt(f)}", f"{cnt(f)} gets us everything", f"need {cnt(f)} for the finished piece", f"full result is {cnt(f)}"])
NO = ["back-to-back slots are required", "consecutive slots required", "consecutive only", "no pausing", "no breaks allowed", "must be uninterrupted", "continuous run only", "it has to be one block", "all in one go", "we cannot stop and restart", "gaps would ruin it", "slots must touch", "do not split our hours", "if it is interrupted we start over", "no gaps please", "needs an unbroken stretch", "pausing is not possible", "adjacent hours only", "it can't be paused", "must run straight through"]
YES = ["okay to split our hours", "okay to separate the slots", "fine to split", "gaps are fine", "pausing between slots is fine", "slots need not be adjacent", "we can stop and pick up later", "breaks in between are ok", "no need for back to back", "spread them out if you like", "they don't have to be consecutive", "we can pause and resume", "non-adjacent is fine", "splitting is no problem", "scattered slots work too", "doesn't have to be in one block", "interruptions do not matter"]
UP = {"from": lambda a: c([f"we now can't start before {sl(a)}", f"earliest start moves to {sl(a)}", f"now only free from {sl(a)}", f"we are not available before {sl(a)} any more"]),
 "to": lambda b: c([f"we now have to be out after {sl(b)}", f"our last usable slot is now {sl(b)}", f"we lose everything after {sl(b)}"]),
 "min": lambda m: c([f"minimum is now {cnt(m)}", f"the minimum is {c(['down','up','now down','now up'])} to {cnt(m)}", f"{cnt(m-1)} is no longer enough, we need {n(m)} for anything useful" if m > 1 else f"even {cnt(1)} is useful now", f"a limited result now takes {cnt(m)}"]),
 "full": lambda f: c([f"full run is down to {cnt(f)} now", f"the full job is now {cnt(f)}", f"we only need {cnt(f)} for everything now", f"full version went up to {cnt(f)}", f"finishing completely now takes {cnt(f)}"]),
 "no": lambda: c(["the checkpoint is corrupt so it must be one block now", "we can't pause any more", "gaps are no longer ok", "saving broke, so consecutive only from now on", "splitting is off"]),
 "yes": lambda: c(["we found a way to pause, so gaps are fine now", "it can be split now", "resume works again, slots may be apart", "no longer needs to be back to back"])}
NOISE = ["please, we are desperate", "our advisor is furious", "budget code {x}", "this is for the director", "we were bumped twice last month", "{y} samples waiting", "thank you so much", "please prioritise us", "ticket {x}", "{y}kg of clay is ready", "a truck is waiting", "everyone else got theirs"]
KEEP = ["rest unchanged", "nothing else changes", "other details as before", "everything else stays", "leave the rest as is"]
def line(a, b, m, f, s): return "from {} to {} | min {} | full {} | split {}".format(*[("?" if x is None else x) for x in (a, b, m, f, s)])
def make():
    f = c([1, 2, 2, 2, 3, 3, 4, 5]); m = R.randint(1, f); a = R.randint(1, 10 - f); b = R.randint(a + f - 1, 9); s = c(["yes", "no"]); kind = R.random()
    if kind < .35:
        ks = R.sample(["from", "to", "min", "full", "split"], c([1, 1, 2])); v = dict.fromkeys(["from", "to", "min", "full", "split"]); parts = []
        for k in ks:
            if k == "split": v[k] = s; parts.append(UP[s]())
            else: v[k] = dict(**{"from": a, "to": b, "min": m, "full": f})[k]; parts.append(UP[k](v[k]))
        if R.random() < .5: parts.append(c(KEEP))
        head = c(["update for ", "quick fix on ", "change for ", "correction, ", "small update, ", "re "]) + ident(); lab = line(*v.values())
    else:
        keep = dict.fromkeys(["from", "to", "min", "full", "split"], True)
        if kind > .55:
            for k in R.sample(list(keep), c([1, 1, 2, 3])): keep[k] = False
        parts = []
        if keep["from"] and keep["to"]: parts.append(WIN(a, b))
        elif keep["from"]: parts.append(FROM(a))
        elif keep["to"]: parts.append(TO(b))
        if keep["min"]: parts.append(MIN(m))
        if keep["full"]: parts.append(FULL(f))
        if keep["split"]: parts.append(c(NO if s == "no" else YES))
        R.shuffle(parts); head = ident() + c(["", f" with {c(WHO)}", ""]); lab = line(*[x if keep[k] else None for k, x in zip(keep, (a, b, m, f, s))])
    if R.random() < .5: parts.insert(R.randint(0, len(parts)), c(NOISE).format(x=R.randint(100, 9999), y=R.randint(2, 90)))
    j = c([". ", ", ", "; ", " - ", ". ", " and "]); t = j.join(p if j not in (". ",) else p[0].upper() + p[1:] for p in parts)
    t = c([head + c([": ", ". ", " - ", ", "]) + t, t + c([" (", ". For "]) + head]) if R.random() < .85 else t
    if t.count("(") > t.count(")"): t += ")"
    if R.random() < .5: t = t[0].upper() + t[1:] + c([".", "!", ""])
    return {"note": t, "label": lab}
seen = {}
while len(seen) < 16000:
    r = make(); seen.setdefault(r["note"], r)
open("data/train3.jsonl", "w", encoding="utf8").write("".join(json.dumps(r, ensure_ascii=False) + "\n" for r in seen.values()))
