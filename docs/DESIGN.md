# GPU-Axessor | HackOrbit PS05 "Who gets the last GPU?"

Pitch: agents reschedule by offer and veto. A late claim needs a reason only if believing it improves the claimant's own result.
Why a local model: private notes may not leave the group. A cloud call would be the disclosure the brief forbids.

## Approaches considered
- Secure computation scheduler: exists, hard to explain. Rejected.
- LLM agents debating: persuasive prose wins, which the brief warns about. Rejected.
- Offer/veto plus claim test, notes read by a tiny local model: chosen.

## Parts
1. Reader: fine-tuned tiny model, in the browser, turns a note in the group's own words into the rule line below. Owner confirms. Unstated fields are `?` and are asked locally, never guessed.
2. Engine: deterministic. Ranks schedules by (groups with any result, groups with full result, sum of past shortfalls of groups with full). Used slots are pinned. Offline slots unusable.
3. Negotiation: a coordinator that sees no rules offers schedules; each agent answers only accept or veto.
4. Claim test: solve with the sealed rule and with the claimed rule, scoring both by the claimant's sealed rule. Gain: proof to a steward or the sealed rule stands. No gain: accepted, no reason asked. Harm to others is always shown.

## Rule line (model output, the whole contract)
`from A to B | min M | full F | split yes|no`
A,B slot numbers 1-9. M = fewest slots giving a limited result. F = slots giving a full result. split yes = the slots may be apart.
Any field not stated is `?`, e.g. a later update "we can't pause any more" is `from ? to ? | min ? | full ? | split no`.
If F is 1 then split is `?` unless stated.

## Honest limits
Not fully strategy-proof: collusion, spite and lies sealed at the start escape. Vetoes leak some information, so the leak is measured.
Synthetic data only.
