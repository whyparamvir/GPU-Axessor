# GPU-Axessor

GPU-Axessor helps groups that share one GPU agree on a new schedule when a slot is lost. Groups answer offers with accept or veto, and a late claim needs proof only when it would benefit the group making it.

HackOrbit problem 05, "Who gets the last GPU?"

**[Try it live](https://whyparamvir.github.io/GPU-Axessor/)**. About 127 MB (the model and its runtime) starts downloading at step 2, once; everything else works straight away.

[<img src="web/film.jpg" alt="Watch the two-minute film" width="880">](https://whyparamvir.github.io/GPU-Axessor/#film)

**[Watch the two-minute film](https://whyparamvir.github.io/GPU-Axessor/#film)**. Music and on-screen text, no speech.

Three groups share a GPU. A slot goes offline and somebody must settle for less. Each group knows things the others don't, and the group that pleads best may have the weakest case.

GPU-Axessor never ranks the pleading. It asks one question about every late claim: **would believing it get the claimant a better result?**

- **No:** accepted, no proof asked. Boreal's corrupt checkpoint gains Boreal nothing, so its notes stay private. What it costs others is shown.
- **Yes:** proof is needed, only for the doubtful part. Until a steward confirms it, the schedule ignores that part.
- **Not yet:** a claim that is harmless today is tested again whenever anything changes, and comes due the moment it starts to pay.

## Why the AI runs in your browser

Each group writes its needs in its own words, and those notes must stay local. Sending them to a cloud model would be the disclosure the problem forbids. So a small open model (FLAN-T5-small, fine-tuned on one laptop GPU) reads the note in the page. It writes one rule line, puts `?` where the note is silent, and the page asks the owner instead of guessing. Nothing counts until the owner confirms it.

## How it works

```mermaid
flowchart LR
  subgraph device["On one group's own device"]
    N[Private note] --> M[Small AI model<br/>writes a rule, ? if silent]
    M --> C[Group confirms]
  end
  subgraph shared["Shared with everyone"]
    T{Would it help<br/>this group?} -->|no| A[Accept, no proof]
    T -->|yes| H[Hold the doubtful part<br/>until a steward confirms]
    A --> V[Offers, yes or no]
    H --> V
    V --> S[Schedule]
  end
  C --> T
  S -.->|anything changes| T
```

1. **The AI reads.** FLAN-T5-small turns free text into `from A to B | min M | full F | split yes or no`. It runs in the browser and decides nothing.
2. **Code tests the claim.** It plans with the claim and without it, and scores both by the rule the group agreed before the change. It tries each changed field on its own, so a false detail cannot hide behind a true one.
3. **Groups vote.** The coordinator offers plans from best to worst. The first plan everyone accepts is the best one possible.
4. **Nobody gains by claiming falsely.** A last check makes sure no group does better for having claimed than for staying quiet.

## Answers to the brief

| The brief asks | Answer |
|---|---|
| How can three agents share scarce compute without seeing each other's notes? | Offers and yes-or-no answers. Notes stay on each group's device |
| Who settles for less when slot 4 goes offline? | Cobalt. Serving three groups with two full results is possible, and Atlas and Boreal have lost out more often |
| How much must each group reveal? | The page counts it: about 3.1 of 5.4 bits per group on average. This is what our method reveals, not a proven minimum |
| Can they agree again when Boreal's checkpoint is corrupt? | Yes, on the seventh offer, without Boreal explaining and without touching slot 1 |
| What about the most convincing request with the weakest claim? | Wording never affects ranking. A claim is judged by what it would gain |
| Compare with a planner that sees everything | Same score in every lab tested |
| Look for double bookings, needless disclosure, a clear reason for the compromise | No double bookings. Bits are shown. The page says why a group settles for less |
| Does it work beyond this case? | Every slot, note and past loss can be edited, and the tests use random labs |

| Moment | Atlas | Boreal | Cobalt |
|---|---|---|---|
| Original booking | 1, 2 full | 3, 4 full | 5, 6 full |
| Slot 4 offline after slot 1 | 1, 2 full | 3, 5 full | 6 limited |
| Boreal's checkpoint corrupt | 1 limited | 2, 3 full | 5, 6 full |

The coordinator is told how many slots a limited and a full result need, and who lost out before. It never sees usable hours, pausing or notes.

## Results

Reading notes, scored in Chrome with the shipped model. Every field must be exactly right.

| Notes | This model | Hand-written patterns | Before fine-tuning |
|---|---|---|---|
| 100 blind notes, new author | **77** | 10 | not run |
| 120 held-out notes | 119 | 55 | not run |
| 80 development notes | | 45 | 0 |

The blind set was opened once, before a last short training round, and scored 81. That round fixed a common phrase the model misread, "one slot is no use to us", and the shipped model scores 77. The 120-note set was scored at several stages, so treat 77 as the fair figure. An earlier 100-note set scored 62 (patterns: 15) and led to the last training round. Typical misses: a missing minimum, an old value kept after a correction, and indirect exclusions. All test notes were written by AI models, separately from the training data, not by real lab users. About 0.4 s per note once loaded.

**The model knows when to ask.** For each detail it reports how sure it was. Below 99.9%, a level chosen on separate practice notes, the detail becomes a question. On the blind notes this cut wrong details shown as read from 24 to 4, out of 500, and added about 0.6 questions per note.

Random six-slot labs, from `test/`:

- Offers and vetoes reached the same score as a planner that sees every rule in every lab tested, while giving away about 3.1 of 5.4 bits per group.
- One group per lab tried every late lie. It would have paid in 160 of 400 labs. With the claim test, none of 28,400 lies did.
- In 1,000 pairs of simultaneous claims, nobody did better than by staying quiet (`docs/pairs.json`).
- Honest changes were questioned 17% of the time. Always demanding proof would be 100%.

Before and after a broken promise, averages over 400 random labs (`docs/compare.json`):

| | Groups served, of 3 | Full results | Served the group that lost out most | Private bits given away |
|---|---|---|---|---|
| All-seeing planner, before | 2.90 | 0.87 | 97% | 5.39 |
| GPU-Axessor, before | 2.90 | 0.87 | 98% | 3.13 |
| Loudest group picks first, before | 2.38 | 1.30 | 79% | not measured |
| All-seeing planner, after | 2.81 | 0.83 | 94% | 5.39 |
| GPU-Axessor, after | 2.81 | 0.83 | 94% | 3.22 |
| Loudest group picks first, after | 2.36 | 1.19 | 77% | not measured |

Letting the loudest group pick gives more full results, but leaves more groups with nothing. The lab's rule puts serving everyone first.

## What it does not stop

Collusion agreed in private, spite, and a lie sealed at the very start. Vetoes reveal a little, and the page counts how much. To check a claim, a steward sees that one group's sealed and claimed rules.

## Prior work

Questioning only reports that help the reporter comes from Ceppi, Kash and Frongillo, [Partial Verification as a Substitute for Money](https://arxiv.org/abs/1812.07312). What we add: applying it live to rescheduling with private notes, field by field, and retesting accepted claims as others change. We found no tool that does this, after a limited search.

## Run it

```
python -m http.server 8123 -d web     # then open http://127.0.0.1:8123
npm test                              # 14 engine tests
node test/simulate.mjs 200            # late lies
node test/pairs.mjs                   # two claims at once
```

No build step, no API key. Training: `train/make_data*.py`, `train/expand.py`, `train/train.py`, `train/export.py`.

## Credits

Our brainstorm, technical decisions and the mistakes we fixed are in [docs/DECISIONS.md](docs/DECISIONS.md).

**AI assistance.** Code, page, training text and tests were made for this project on 1 January 2027 with AI coding assistants (Anthropic Claude, OpenAI Codex and Google Gemini) under the team's direction. The page itself calls no cloud AI.

- Problem and the Atlas, Boreal and Cobalt figures: the HackOrbit 2027 problem 05 brief.
- Claim test idea: Ceppi, Kash and Frongillo, [arXiv:1812.07312](https://arxiv.org/abs/1812.07312).
- Model: [google/flan-t5-small](https://huggingface.co/google/flan-t5-small), Apache 2.0, fine-tuned by us.
- Runtime: [transformers.js](https://github.com/huggingface/transformers.js), Apache 2.0, and [ONNX Runtime Web](https://github.com/microsoft/onnxruntime), MIT.
- Typeface: [Geist](https://github.com/vercel/geist-font), SIL Open Font License, in `web/fonts/Geist-OFL.txt`.

All names and data are made up.
