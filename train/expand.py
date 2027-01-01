"""Fill the numbers into hand-written note templates. usage: expand.py copies out.jsonl notes_a.jsonl ..."""
import json, random, re, sys, collections
R = random.Random(9); W = "zero one two three four five six seven eight nine ten".split(); O = "zeroth first second third fourth fifth sixth seventh eighth ninth tenth".split()
SAFE = re.compile(r"(?:\s|[abmf0-9<>=!+\-*()]|\band\b|\bor\b|\bnot\b|\bin\b|,)*"); HOLE = re.compile(r"\[([abmfx][abmf0-9+\- ]*)(:ord)?\]")
def value(e, v):
    if not SAFE.fullmatch(e.replace("x", "1")): raise ValueError("unsafe expression " + e)
    return eval(e, {"__builtins__": {}}, dict(v))
def variant(t):
    for _ in range(400):
        f = R.choice([1, 2, 2, 3, 3, 4, 4, 5]); m = R.randint(1, f); a = R.randint(1, 10 - f); b = R.randint(a + f - 1, 9); v = dict(a=a, b=b, m=m, f=f, x=R.randint(1, 9))
        if t.get("when") and not value(t["when"], v): continue
        # A full run of one slot makes "apart" meaningless, and equal sizes read oddly unless the note allows it.
        if f == 1 and "s" in t["has"]: continue
        style = R.random()
        def put(h):
            n = value(h[1], {**v, "x": R.randint(1, 9)})
            if not 0 <= n <= 10: raise OverflowError
            return O[n] if h[2] else (str(n) if R.random() < (.85 if style < .5 else .25) else W[n])
        try: s = HOLE.sub(put, t["t"])
        except OverflowError: continue
        s = re.sub(r"\[X\]", lambda _: str(R.randint(11, 900)), s)
        s = re.sub(r"\b(1|one) (slot|hour|hr|period|block|session|run)s\b", r"\1 \2", s, flags=re.I)
        if "[" in s: raise ValueError("unknown placeholder in " + t["t"])
        if R.random() < .25: s = s.lower()
        lab = ["?" if k not in t["has"] else v[k] for k in "abmf"] + [t["s"] if "s" in t["has"] else "?"]
        return {"note": s, "label": "from {} to {} | min {} | full {} | split {}".format(*lab)}
n, out = int(sys.argv[1]), sys.argv[2]; rows, bad = {}, collections.Counter()
for file in sys.argv[3:]:
    T = [json.loads(l) for l in open(file, encoding="utf8") if l.strip()]; good = 0
    for t in T:
        try:
            if ("s" in t["has"]) != (t.get("s") in ("yes", "no")): raise ValueError("split flag and has disagree")
            used = set("".join(h[0] for h in HOLE.findall(t["t"]))) & set("abmf")
            k = 0
            for _ in range(n):
                r = variant(t)
                if r: rows[r["note"]] = r; k += 1
            if not k: raise ValueError("no numbers satisfy the condition")
            good += 1
        except Exception as e: bad[f"{file}: {str(e)[:70]}"] += 1
    print(file, len(T), "templates,", good, "usable")
for b, c in bad.most_common(12): print("  skipped", c, b)
rows = list(rows.values()); R.shuffle(rows); open(out, "w", encoding="utf8").write("".join(json.dumps(r, ensure_ascii=False) + "\n" for r in rows)); print(len(rows), "notes")
