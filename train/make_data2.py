"""Independent synthetic scheduling messages. Run from the project root."""
import argparse
import json
import random

# Team, release event, cutoff event, limited deliverable, complete deliverable.
TEAMS = [
    ("telescope", "the target clears the ridge", "we lose the target", "a finder image", "the mosaic"),
    ("bakery", "the dough is ready", "the van takes our trays", "a sample tray", "the entire order"),
    ("rehearsal room", "the cast gets in", "the choir takes over", "a cue check", "the dress rehearsal"),
    ("microscope", "the stain is ready", "the sample dies", "a rough count", "the cell survey"),
    ("kiln", "the kiln is free", "the potters take over", "a glaze test", "the whole firing"),
    ("GPU queue", "our credits kick in", "our allocation expires", "a baseline", "the final model"),
    ("print shop", "the plates arrive", "the courier leaves", "a proof", "the entire run"),
    ("radio booth", "our guest arrives", "the news desk takes over", "a teaser", "the episode"),
    ("flight crew", "airspace opens", "the permit expires", "a test pass", "the aerial map"),
    ("pool", "the lanes open", "lessons start", "a time trial", "the whole meet"),
    ("woodshop", "the timber arrives", "the saw goes offline", "a mockup", "the cabinet set"),
    ("costumes", "the fabric arrives", "the machines go back", "a fitting", "the whole wardrobe"),
    ("motion capture", "the actor arrives", "the studio closes", "a walk cycle", "the whole scene"),
    ("robotics", "the arena opens", "the judges leave", "a steering test", "the course demo"),
    ("darkroom", "the negatives arrive", "the lab closes", "a contact sheet", "the exhibition prints"),
    ("wind tunnel", "the rig is ready", "the fan shuts down", "a drag estimate", "the complete sweep"),
    ("archive", "the vault opens", "the boxes go back", "an index", "the digital collection"),
    ("sound desk", "the band gets in", "the venue closes", "a line check", "the live recording"),
    ("weather team", "the sensors come online", "the link goes down", "a spot reading", "the forecast"),
    ("packing line", "the labels arrive", "the truck leaves", "a trial carton", "the shipment"),
]
WORDS = "zero one two three four five six seven eight nine".split()
ORD = "zeroth first second third fourth fifth sixth seventh eighth ninth".split()
GAPS = {
    "yes": ["gaps ok", "we can pause and come back", "no need for consecutive hours",
            "scattered slots work", "save works now so we can resume later",
            "doesnt have to be in a row", "split yes", "hours apart also fine",
            "breaks won't hurt us", "we don't mind interruptions"],
    "no": ["no gaps", "we can't pause", "must be back to back",
           "a break wipes our progress", "one continuous block please",
           "consecutive only", "split no", "cannot stop then restart",
           "if interrupted we start over", "pls dont split it"],
}


def message(r, team, values, fields, update=False, forced=None):
    name, opens, closes, small, whole = team
    a, b, m, f, split = values
    pick = r.choice

    def num(i):
        return pick([str(i), str(i), WORDS[i]])

    def slot(i):
        return pick(["slot " + num(i), "hour " + num(i), "the " + ORD[i] + " hour"])

    def duration(i):
        return num(i) + " " + pick(["hr", "hour", "slot"] if i == 1 else ["hrs", "hours", "slots"])

    x, y, low, high = slot(a), slot(b), duration(m), duration(f)
    starts = [f"no use to us before {num(a)}", f"{opens} at the start of {x}",
              f"{x} onwards", f"earliest we can do is {x}", f"from {x}",
              f"cant start till {x}", f"first usable = {num(a)}"]
    if a > 1:
        starts += [f"only after {slot(a-1)}", f"slot {a-1}, sorry, {a} onwards"]
    ends = [f"{closes} at the end of {y}", f"{closes} right after {y}",
            f"finish by the end of {y}", f"last usable is {y}",
            f"until {y} inclusive", f"nothing past {num(b)}", f"thru {y}"]
    if b < 9:
        ends += [f"must finish before {slot(b+1)} starts", f"last slot {b+1} - sorry, {b}"]
    parts = {}
    if "a" in fields and "b" in fields and not forced and a < b and r.random() < .47:
        listing = ", ".join(num(i) for i in range(a, b)) + " or " + num(b)
        parts["ab"] = pick([f"can use {listing}, nothing else", f"window {a}-{b}",
                            f"from {x} through {y}", f"slots {num(a)} to {num(b)}",
                            f"only hours available: {listing}"])
    else:
        parts.update(a=pick(starts), b=pick(ends))
    parts["m"] = pick([f"{low} is the least we can use for {small}",
                       f"need at least {low} for {small}", f"min {low}",
                       f"{small} takes {low} minimum", f"{low} gets us {small}, less gets nothing",
                       f"bare min for anything useful is {low}", f"{low} minimum pls"])
    parts["f"] = pick([f"{whole} takes {high}", f"full job needs {high}",
                       f"the full thing takes {high}", f"takes {high} to get it all done",
                       f"for everything we need {high}", f"full = {high}",
                       f"need {high} to finish {whole}"])
    parts["s"] = pick(GAPS[split])
    if forced:
        parts.update(forced)
    clauses = [v for k, v in parts.items() if set(k) <= fields]
    if not update and r.random() < .46:
        i = r.randint(2, 9)
        clauses.append(pick([f"there are {i} of us", f"room {i} btw",
                             f"we were {i} hrs short last week", f"budget is down {i}%",
                             f"already sent {i} emails about this", f"we're on plan {i} now"]))
    r.shuffle(clauses)
    intro = pick(["correction", "update", "sorry just heard", "change", "edit", "FYI", ""]) if update else pick([
        "hey sorry for the mess, just got off the phone", "please please help",
        "really need this to go through", "quick one", "posting again as the sheet looks wrong",
        "hi we have problem with booking", "here's what we worked out", "", "", ""])
    prefix = pick([name + ": ", "[" + name + "] ", name + " / ", "re " + name + " - "])
    if update and r.random() < .35:
        prefix = ""
    note = prefix + (intro + ", " if intro else "") + pick([". ", ", ", " / ", "; ", " - ", " and "]).join(clauses)
    if not update and r.random() < .28:
        note += pick([". can you squeeze us in?", " pls!!", ". boss wants an answer now", ". thx", ". sorry for wall of text"])
    if r.random() < .13:
        note = note.replace(*pick([("hour", "huor"), ("please", "plese"), ("slot", "slt"), ("need", "nead")]), 1)
    visible = [v if k in fields else "?" for k, v in zip("abmfs", values)]
    return dict(note=note, label="from {} to {} | min {} | full {} | split {}".format(*visible))


def generate(n, seed):
    r = random.Random(seed)
    keys = "abmfs"
    seen = set()
    for block in range((n + 7) // 8):
        for kind in ("pair", "full", "full", "update", "update", "partial", "partial"):
            while True:
                team = r.choice(TEAMS)
                f = r.choice([1, 2, 2, 2, 2, 2, 2, 3, 3, 4])
                m = r.randint(1, f)
                a = r.randint(1, 10-f)
                b = r.randint(a+f-1, 9)
                s = r.choice(["yes", "no"])
                size = {"update": r.randint(1, 2), "partial": r.randint(3, 4)}.get(kind, 5)
                fields = set(r.sample(keys, size))
                forced = {}
                if kind == "pair":
                    mode = block % 5
                    if mode < 4 and b-a+1 <= f:
                        continue
                    if mode == 0:
                        forced["a"] = f"from slot {a}"
                        change = (f"after slot {a}", (a+1, b, m, f, s))
                    elif mode < 4:
                        forced["b"] = ["", f"until slot {b} inclusive", f"by the end of slot {b}", f"through slot {b}"][mode]
                        change = (r.choice([f"before slot {b}", f"until slot {b} exclusive", f"by the start of slot {b}"]), (a, b-1, m, f, s))
                    else:
                        forced["s"] = "we can resume later"
                        s = "yes"
                        change = ("we can't resume later", (a, b, m, f, "no"))
                row = message(r, team, (a,b,m,f,s), fields, kind == "update", forced)
                rows = [row]
                if forced:
                    original = next(iter(forced.values()))
                    if original not in row["note"]:
                        continue
                    replacement, vals = change
                    rows.append(dict(note=row["note"].replace(original, replacement),
                                     label="from {} to {} | min {} | full {} | split {}".format(*vals)))
                if all(item["note"] not in seen for item in rows):
                    break
            for item in rows:
                if len(seen) == n:
                    return
                seen.add(item["note"])
                yield item


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--n", type=int, default=20000)
    parser.add_argument("--seed", type=int, default=27182)
    parser.add_argument("--out", required=True)
    args = parser.parse_args()
    with open(args.out, "w", encoding="utf-8") as out:
        for record in generate(args.n, args.seed):
            print(json.dumps(record), file=out)

