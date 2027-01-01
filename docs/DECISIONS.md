# How GPU-Axessor was made, and why

Built on 1 January 2027 for HackOrbit problem 05. The git history shows when each part landed. Training logs are in `train/`, results in `docs/`.

## Brainstorm

We compared four of the five problems and chose 05. Its notes must stay with each group, so a model that runs on the group's own device answers the problem instead of decorating it.

| Idea for problem 05 | Why we dropped or kept it |
|---|---|
| Secure computation between the groups | Already exists for scheduling, and hard to explain to the people affected |
| Language model agents that debate | Rewards the best writer. The brief warns about exactly that |
| Ask everyone to prove every change | Exposes private notes for changes that help nobody |
| Trust every change | In our simulation one group could profit by lying in 160 of 400 labs |
| **Offer and veto, and ask for proof only when a claim helps its maker** | Kept. It is fair, private by default and simple to say |

## Decisions we can defend

| Decision | Reason | What we gave up |
|---|---|---|
| The model reads, code decides | Reading free text needs a model. A schedule must be exact and repeatable | The model cannot suggest creative compromises |
| Accept or veto, no explanations | The lab's ranking needs only promised results and public shortfalls, so the best schedule can be found without seeing windows | More offers, and each answer reveals a little. The page counts it in bits |
| Judge a claim by the rule sealed before it | Otherwise a claim could move its own goalposts | A lie sealed at the start goes unnoticed |
| Test a claim field by field | A true change can hide a false one. Only the doubtful part needs proof | More what-if schedules to compute |
| Retest accepted claims when anything changes | A harmless claim can start to pay later | A group may be asked about something already accepted |
| `?` when a note is silent, then ask | A guess would become a false claim in the group's name | One more click |
| Ask when the model is unsure | It is usually sure when right. At 99.9%, wrong details shown as read fell from 11 to 1 on practice notes and 24 to 4 on blind ones | A question about every second note |
| FLAN-T5-small, fine-tuned | Small enough for a browser, openly licensed, good at turning text into text | Unusual phrasing is still misread |
| 8-bit storage, 32-bit arithmetic | Ordinary 8-bit conversion cut the locked test from 114 to 101 of 120 | Slightly longer start-up |
| No framework, no build step | The page is a folder of files that anyone can open and read | We wrote our own small drawing helper |

## Mistakes we found and fixed

1. **Our first "no lie gets through" result was wrong.** The claim check used an all-seeing planner while the real schedule came from offers and vetoes. They broke ties differently, and 98 of 27,180 lies slipped through. The check now replays the same negotiation, and a test covers it.
2. **A group could gain by getting another group's claim blocked.** A review found it. Now nobody may end up better off for having claimed than for staying quiet.
3. **The model wrote nonsense on some processors** after standard compression. We changed how weights are stored.
4. **The model misread "one slot is no use to us"**, the most natural bluff. A short extra training round fixed it and cost four points on the blind notes (81 to 77). We kept the fix and report the lower figure.

## How the model was tested

- Training notes came from rule-based generators and 900 note templates written by three different AI models, then filled with varied numbers.
- Test notes were written separately, by agents told not to open the training data.
- The 120-note set was scored more than once. The 100-note blind set was opened once before the last training round, then rescored for the model we ship.
- All test notes are synthetic. We have not tested with real lab users.

## Questions we expect

**Is the AI doing enough?** It does the one job code cannot: turning people's own words into a rule, and knowing when to ask. Deciding who owes proof must be exact, so that part is code on purpose.

**Does it scale?** It tries every way to share the open slots, which is instant for three groups and six slots and grows quickly beyond that. A larger lab would need a constraint solver behind the same offers.

**Who wrote the test notes?** AI models, in sessions told not to open the training data. We checked that no 9-word phrase is shared with the locked set. The same model families wrote some training notes, so real users may be harder.

**Why not a large cloud model?** Sending a private note to one is the disclosure the problem is trying to avoid.

**Why not simple pattern matching?** We wrote one. It read 10 of the 100 blind notes correctly. The model read 77.

**Is the idea new?** Questioning only reports that help the reporter is from [Ceppi, Kash and Frongillo](https://arxiv.org/abs/1812.07312). Our part is using it live for rescheduling with private notes, field by field, with accepted claims retested as others change.

**What can still go wrong?** Groups can collude, act out of spite, or lie from the start. A steward who checks a claim sees that one group's rules.
