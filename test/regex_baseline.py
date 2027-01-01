"""A reasonable hand-written pattern reader, tuned on dev only. Answers: why use a model at all?"""
import json, re, sys
N = {w: i for i, w in enumerate("zero one two three four five six seven eight nine".split())}
N |= {w: i for i, w in enumerate("zeroth first second third fourth fifth sixth seventh eighth ninth".split())}
num = r"(?:the )?(?:slots?|hours?|period|s)? ?(?:number )?#?(\d|" + "|".join(N) + r")\b(?: slot| hour)?"
v = lambda s: int(s) if s.isdigit() else N[s]
def find(t, pats, off=0):
    for p, o in pats:
        if m := re.search(p.replace("@", num), t): return v(m[1]) + o
def read(t):
    t = t.lower(); a = b = None
    if m := re.search(rf"(?:window|open|available|from|between|slots?|s)[^.;]{{0,12}}?{num} ?(?:-|–|to|through|thru|and|until) ?{num}", t): a, b = v(m[1]), v(m[2])
    a = a or find(t, [(r"(?:before|earliest[^.;,]{0,20}?|starting at|no earlier than|from|not until) @", 0), (r"(?:free|available|only) after @", 1)])
    b = b or find(t, [(r"(?:out after|leave after|past|later than|latest[^.;,]{0,20}?|last[^.;,]{0,20}?|end of|once|nothing after|finish by) @", 0)])
    q = r"(\d|" + "|".join(list(N)[:10]) + r") (?:slots?|hours?|hrs?)"
    lo = r"(?:min(?:imum|imal)?|limited|partial|rough|at least|bare)"; hi = r"(?:full|complete|whole|entire|everything|finished)"
    def near(k):
        m = re.search(rf"{k}[^.;,]{{0,40}}?{q}|{q}[^.;,]{{0,30}}?{k}", t) or re.search(rf"{k} (?:is |needs |takes )?(\d)\b()", t); return v(m[1] or m[2]) if m else None
    no = re.search(r"consecutive|back.to.back|in a row|no (?:pausing|breaks|gaps|splitting)|can.?t (?:pause|split)|cannot (?:pause|split)|uninterrupted|continuous|one block|contiguous", t)
    yes = re.search(r"non.consecutive|(?:can|ok|okay|fine|allowed|possible)[^.;]{0,25}(?:split|pause|separate|apart|resume|gaps|break)|(?:split|paus|gaps|break|separate)[^.;]{0,30}(?:ok|okay|fine|allowed|no problem)|need not be|don.?t have to be|split yes", t)
    return "from {} to {} | min {} | full {} | split {}".format(*[x or "?" for x in (a, b, near(lo), near(hi))], "yes" if yes else "no" if no else "?")
for f in sys.argv[1:]:
    R = [json.loads(l) for l in open(f, encoding="utf8")]; print(f, sum(read(r["note"]) == r["label"] for r in R), "of", len(R))
