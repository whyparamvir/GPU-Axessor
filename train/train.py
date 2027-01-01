"""Fine-tune a tiny open model to read a private scheduling note into one rule line."""
import argparse, json, math, random, time, torch
from transformers import AutoTokenizer, AutoModelForSeq2SeqLM, get_linear_schedule_with_warmup
p = argparse.ArgumentParser()
p.add_argument("--model", default="google/flan-t5-small")
p.add_argument("--data", nargs="+", default=["data/train.jsonl"]); p.add_argument("--out", default="train/out")
p.add_argument("--steps", type=int, default=900); p.add_argument("--bs", type=int, default=32); p.add_argument("--lr", type=float, default=5e-4)
p.add_argument("--dev", default="data/dev.jsonl"); p.add_argument("--eval-only", action="store_true"); p.add_argument("--show", type=int, default=0)
a = p.parse_args(); torch.manual_seed(0); random.seed(0)
tok = AutoTokenizer.from_pretrained(a.model); model = AutoModelForSeq2SeqLM.from_pretrained(a.model).cuda()
PROMPT = "Read the scheduling note into a rule: "
load = lambda f: [json.loads(l) for l in open(f, encoding="utf8") if l.strip()]
def evaluate(show=0):
    model.eval(); rows = load(a.dev); out = []
    with torch.no_grad():
        for i in range(0, len(rows), 40):
            b = tok([PROMPT + r["note"] for r in rows[i:i+40]], return_tensors="pt", padding=True, truncation=True, max_length=256).to("cuda")
            out += tok.batch_decode(model.generate(**b, max_new_tokens=48), skip_special_tokens=True)
    f = lambda s: [x.strip().split(" ", 1)[1] if " " in x.strip() else x for x in s.replace(" to ", " | to ").split("|")]
    ex = sum(o == r["label"] for o, r in zip(out, rows)); fields = [0]*5; kinds = {}
    for o, r in zip(out, rows):
        g, w = f(o), f(r["label"])
        for k in range(5): fields[k] += len(g) == 5 and g[k] == w[k]
        c = kinds.setdefault(r.get("kind", "all"), [0, 0]); c[0] += o == r["label"]; c[1] += 1
    print(f"exact {ex}/{len(rows)} from/to/min/full/split {[round(x/len(rows), 3) for x in fields]} {kinds}", flush=True)
    bad = [(r["note"], r["label"], o) for o, r in zip(out, rows) if o != r["label"]]
    for b in bad[:show]: print("\n".join(("NOTE " + b[0], "WANT " + b[1], "GOT  " + b[2], "")))
    model.train(); return ex
if a.eval_only: evaluate(a.show); raise SystemExit
rows = [r for f in a.data for r in load(f)]; random.shuffle(rows)
# Group notes of similar length so little work goes on padding, then shuffle the batches.
pools = [sorted(rows[i:i+a.bs*50], key=lambda r: len(r["note"])) for i in range(0, len(rows), a.bs*50)]
batches = [q[i:i+a.bs] for q in pools for i in range(0, len(q), a.bs)]; random.shuffle(batches)
opt = torch.optim.AdamW(model.parameters(), lr=a.lr, weight_decay=.01); sch = get_linear_schedule_with_warmup(opt, a.steps//20, a.steps)
model.train(); t = time.time(); best = -1
for s in range(a.steps):
    b = batches[s % len(batches)]
    x = tok([PROMPT + r["note"] for r in b], return_tensors="pt", padding=True, truncation=True, max_length=256).to("cuda")
    y = tok([r["label"] for r in b], return_tensors="pt", padding=True).input_ids.cuda(); y[y == tok.pad_token_id] = -100
    loss = model(**x, labels=y).loss; loss.backward(); torch.nn.utils.clip_grad_norm_(model.parameters(), 1.); opt.step(); sch.step(); opt.zero_grad()
    if s % 50 == 0: print(s, round(loss.item(), 4), round(time.time()-t), "s", flush=True)
    if (s+1) % 300 == 0 or s+1 == a.steps:
        e = evaluate()
        if e > best: best = e; model.save_pretrained(a.out); tok.save_pretrained(a.out)
evaluate(a.show)
