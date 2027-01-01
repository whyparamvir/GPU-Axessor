"""Split the independently written notes once: dev for iteration, test locked until the end."""
import json, random, re, collections
ok = re.compile(r"from [1-9?] to [1-9?] \| min [1-9?] \| full [1-9?] \| split (yes|no|\?)$")
rows = [json.loads(l) for l in open("data/heldout.jsonl", encoding="utf8") if l.strip()]
assert all(ok.match(r["label"]) for r in rows), [r for r in rows if not ok.match(r["label"])][:5]
assert len({r["note"] for r in rows}) == len(rows)
random.Random(5).shuffle(rows)
by = collections.defaultdict(list)
for r in rows: by[r["kind"]].append(r)
dev, test = [], []
for v in by.values(): dev += v[:len(v)*2//5]; test += v[len(v)*2//5:]
for n, x in (("dev", dev), ("test", test)):
    open(f"data/{n}.jsonl", "w", encoding="utf8").write("".join(json.dumps(r, ensure_ascii=False) + "\n" for r in x))
    print(n, collections.Counter(r["kind"] for r in x))
