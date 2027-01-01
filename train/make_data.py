#!/usr/bin/env python3
"""Synthetic TRAINING data for the BluffCheck note reader (standard library only).

python train/make_data.py --n 30000 --seed 1 --out data/train.jsonl [--check] [--sample 60]

Line: {"note": ..., "label": "from A to B | min M | full F | split yes|no"}; unstated = ?.
"""
import argparse
import json
import os
import random
import re

# ---------------------------------------------------------------- numbers
WORDS = "zero one two three four five six seven eight nine ten".split()
ORDS = "zeroth first second third fourth fifth sixth seventh eighth ninth".split()
ORDN = "0th 1st 2nd 3rd 4th 5th 6th 7th 8th 9th".split()
UNITS = ["slot"] * 7 + ["hour"] * 2 + ["period", "session"]

# ---------------------------------------------------------------- domains
# resource | activity | partial output | full output
DOMAINS = [tuple(x.split("|")) for x in """
the GPU|training job|a smoke-test model|the fully trained model
the A100 box|fine-tune|an early checkpoint worth reading|a converged adapter
the sequencer|library run|shallow coverage|full-depth reads
the confocal microscope|imaging|a few survey images|the complete z-stacks
the mass spec|sample batch|a screening readout|quantified results
the PCR machine|amplification|a yes/no gel|publishable curves
the teaching kitchen|bake|a test batch|the full menu prep
the commissary oven|roast|a tasting portion|the whole catering order
the recording studio|tracking session|a scratch demo|the finished take
the photo studio|shoot|proof shots|the final catalogue set
the edit suite|video edit|a rough cut|the real thing
the laser cutter|cutting job|a fit-check prototype|the finished parts
the 3D printer|print|a scale mock-up|the usable part
the CNC mill|milling job|a trial piece|the production piece
the woodshop|build|a dry-fit frame|the finished cabinet
the pottery kiln|firing|a bisque test|a proper glaze firing
the MRI scanner|phantom study|a pilot scan|the complete protocol
the ultrasound cart|training practice|a basic walkthrough|full competency practice
the autoclave|sterilising cycle|a partial load|the entire load
the wind tunnel|aero test|a single sweep|the full test matrix
the anechoic chamber|acoustic measurement|a coarse reading|a certified measurement
the electron microscope|grid screening|a quick look at one grid|the whole dataset
the screen-printing bench|print run|a few sample shirts|the complete order
the dance rehearsal room|rehearsal|a marked walk-through|a full dress run
the greenhouse light rig|light trial|an indicative result|the complete trial
the electronics bench|board bring-up|a power-on check|a fully validated board
the sewing studio|costume fitting|pinned drafts|finished costumes
the render farm|animation render|a low-res preview|the final frames
the spectrometer|scan series|a baseline spectrum|the full series
the metal shop welder|welding job|tacked joints|finished welds
""".strip().splitlines()]


def lines(block):
    return [x.strip() for x in block.strip().splitlines() if x.strip()]


# ---------------------------------------------------------------- phrasings
# {pa}/{pb} position ("the third slot"), {na}/{nb} bare number, {pa_prev} = slot A-1,
# {pb_next} = slot B+1, {M}/{F} count with unit ("two slots"), {m}/{f} bare count.

A_T = lines("""
nothing before {pa}
we can't start before {pa}
our earliest start is {pa}
earliest we can begin: {pa}
we're free from {pa} onwards
don't book us earlier than {pa}
available starting {pa}
we arrive for {pa}, not sooner
{pa} is the first one we can use
first usable: {pa}
count us in from {pa}
anything earlier than {pa} is no good
nobody is here before {pa}
not before {pa}, please
our window opens at {pa}
start us at {pa} or later
{pa} onward works
we're tied up before {pa}
busy until {pa} begins
we can begin no sooner than {pa}
lower bound is {pa}
{pa} at the earliest
earliest = {pa}
first possible slot for us is number {na}
we only get in at {pa}
lab access starts with {pa}
from {na} on we're good
we're only available once {pa_prev} is over
anything after {pa_prev} is fine to start
we can start after {pa_prev}
{pa_prev} and everything before it are out
we're blocked through the end of {pa_prev}
can't do {pa_prev} or anything earlier
only after {pa_prev} has finished
our people are in class through {pa_prev}
the first slot we could take is {pa}
we miss everything up to and including {pa_prev}
no earlier than {pa}
start time has to be {pa} or after
we're good to go from {pa}
think {pa} or later for us
skip anything before {pa} on our account
{pa} is as early as we can manage
the crew shows up at {pa}
we can't touch it until {pa}
samples won't be ready before {pa}
materials land in time for {pa}, no earlier
kick-off can be {pa} at the soonest
don't even think about us before {pa}
we only come online at {pa}
mornings are a wash; {pa} is where we pick up
please open our availability at {pa}
earliest acceptable position: {pa}
start >= {na}
we are out until {pa}, in from then
{pa} is the soonest anyone can be there
begin us whenever, as long as it isn't earlier than {pa}
we join the queue at {pa}
our shift kicks in at {pa}
the gate for us lifts at {pa}
we couldn't possibly be set up before {pa}
first slot on our side = {na}
""")

B_T = lines("""
we're gone after {pb}
nothing after {pb}
our latest is {pb}
last usable: {pb}
{pb} is the last one we can use
don't book us later than {pb}
we must be done by the end of {pb}
finished by the close of {pb}, no later
free up to and including {pb}
available through {pb}
we leave once {pb} ends
we pack up after {pb}
{pb} at the latest
latest = {pb}
upper bound is {pb}
our window shuts after {pb}
anything later than {pb} is no good
we can stay through {pb}
we're here till the end of {pb}
nobody sticks around past {pb}
we can't go beyond {pb}
not past {pb}, please
the building locks us out after {pb}
{pb_next} onwards is impossible for us
we're gone before {pb_next}
we have to be out before {pb_next} starts
everything must wrap before {pb_next}
from {pb_next} on we're unavailable
can't do {pb_next} or anything later
we lose the room starting {pb_next}
{pb_next} is already too late for us
our cutoff is the end of {pb}
nothing beyond it, since {pb} is our final one
final slot we could take is {pb}
no later than {pb}
hard stop after {pb}
we need to clear out when {pb} finishes
usable only until {pb} is over
the last bus leaves as {pb} ends, so that's our limit
the supervisor signs off after {pb}
close our availability at {pb}
{pb} is as late as we can manage
think {pb} or earlier for us
results are due at the end of {pb}
we're useless to anyone after {pb}
skip anything after {pb} on our account
last slot on our side = {nb}
end <= {nb}
we bow out following {pb}
up to {pb} is fine, beyond that no
{pb} closes things for us
our shift ends with {pb}
the courier collects right after {pb}, so we stop there
latest acceptable position: {pb}
once {pb} wraps, we're out the door
count us out after {pb}
we're booked elsewhere from {pb_next}
work has to conclude within {pb} at the very latest
the door shuts on us when {pb} is done
don't schedule us into {pb_next} or beyond
we head home when {pb} is over
""")

AB_T = lines("""
from {pa} to {pb}
we're free {na} to {nb}
{na}-{nb} works for us
slots {na} through {nb}
between {pa} and {pb}, both included
anywhere in {na}..{nb}
our window is {pa} to {pb}
window: {na} to {nb}
we can do {na} thru {nb}
available {pa} through {pb}
start no earlier than {pa} and be done by the end of {pb}
not before {pa}, not after {pb}
first usable {na}, last usable {nb}
we arrive for {pa} and leave when {pb} ends
{pa} is our first and {pb} our last
we're around {na} to {nb} inclusive
anytime from {pa} up to and including {pb}
the range {na}-{nb}
only {na} to {nb}
earliest {na}, latest {nb}
we're in at {pa} and gone after {pb}
availability = [{na},{nb}]
somewhere from {na} to {nb} please
book us within {pa} to {pb}
between {na} and {nb} inclusive is ours to offer
we have {pa} through to {pb}
nothing before {pa} and nothing after {pb}
our day runs from {pa} to the end of {pb}
{pa} opens it, {pb} closes it
""")
AB_FIRST_T = lines("""
only the first {nb} slots work for us
we're limited to the first {nb} slots of the day
it has to fall within the opening {nb} slots
""")
AB_ALL_T = lines("""
we're free all nine slots
any of slots 1 to 9 works
the whole day, slot 1 through slot 9, is open to us
""")

# minimum phrasings that stay true even when min == full
M_FLOOR_T = lines("""
the minimum for anything usable is {M}
anything under {M} is worthless
anything less than {M} gives us nothing
{M} is the least that gets us something
we get nothing out of fewer than {M}
below {M} it's a total write-off
{M} minimum or don't bother
the floor is {M}
no result at all unless we get {M}
it takes {M} before we have anything to show
{M} is the smallest useful amount
useful output starts at {M}
nothing comes out until we've had {M}
under {M} we may as well stay home
fewer than {M} is pure waste
{M} is our bare minimum
we can salvage something from {M} but not less
the threshold for any result is {M}
{M} is the smallest allocation worth accepting
don't give us less than {M}, it'd be useless
less than {M} = zero output
min useful: {M}
we need {M} just to get anything
{M} is where it starts being worth it
our lowest workable amount is {M}
any grant below {M} should go to someone else
we only see a result once we reach {M}
{M} to get off the ground at all
giving us under {M} is throwing it away
the break-even point is {M}
we can't produce a thing with less than {M}
{M} is the entry price for any result
""")
# phrasings that name a limited result: used only when min < full or full unstated
M_PART_T = lines("""
{M} gets us {rough}
with {M} we'd have {rough}
{M} is enough for {rough}
even just {M} yields {rough}
give us {M} and we can at least manage {rough}
{rough} needs only {M}
we can squeeze {rough} out of {M}
for {rough}, {M} will do
a partial result is possible from {M}
{M} buys a limited result
we could live with {M} for a cut-down version
in a pinch {M} still produces {rough}
the reduced version fits in {M}
{M} = partial result
half measures: {M} gives {rough}
if all we get is {M}, we still walk away with {rough}
{M} would tide us over with {rough}
the limited outcome starts at {M}
{M} is the fewest for a limited result
{M} is the fewest that gets us even {rough}
we can make do with {M}, though only for {rough}
scraping by, {M} delivers {rough}
the quick-and-dirty version takes {M}
{M} for {rough}, nothing below that helps
should things get tight, {M} still salvages {rough}
anything from {M} up gives at least {rough}, less gives nothing
our fallback, {rough}, requires {M}
{M} keeps us alive with {rough}
{rough} is achievable from {M}, not from less
a bare-bones outcome needs {M}
we'd settle for {M} and accept {rough}
the consolation prize costs {M}
""")

F_T = lines("""
the full result takes {F}
{F} gives us {real}
to finish properly we need {F}
the complete job is {F}
{real} needs {F}
we need {F} for {real}
full result: {F}
our {job} takes {F} to complete
the whole thing runs {F}
{F} and we're completely done
doing it right takes {F}
with {F} we get everything we came for
budget {F} for the complete {job}
the {job} is {F} long
{F} will finish it off
{F} is what the full version requires
for a proper result, count on {F}
we're fully satisfied with {F}
{F} does the whole job
{F} = full result
to get {real} it's {F}
the entire {job} fits in {F}
nothing's left over once we've had {F}
we'd be finished after {F}
{F} covers it completely
the real deliverable requires {F}
our target is {F}, which completes the work
give us {F} and the {job} is wrapped
complete result at {F}
{job} duration: {F}
{F} is the ask for the finished product
it's a {f}-{unit} {job}
ideally {F}, that's the full thing
the proper version costs {F}
{F} gets it all done
we require {F} in total to complete
total work remaining is {F}
{F} would see it through to the end
to nail it completely: {F}
the {job} needs {F} of machine time to be complete
full completion sits at {F}
everything we planned amounts to {F}
{F} is enough for the whole {job}
the full deal is {F}
we can deliver {real} given {F}
{real} is a {f}-{unit} affair
reckon {F} for the finished article
{F} and we can call it complete
our estimate to completion is {F}
the complete run of work comes to {F}
hand us {F} and you get {real}
what we want, the full result, is {F} of work
no more than {F} needed to finish the lot
the job sheet says {F} for completion
{F} takes us to the finish line
we'd max out at {F}; that's the complete result
full marks need {F}
the end product takes {F}
{F} for the works
completing the {job} = {F}
""")

S_YES_T = lines("""
they don't have to be consecutive
gaps are fine
we can pause and resume
the work can be split up
it doesn't matter if they're apart
non-adjacent is ok
we can checkpoint and pick up later
scattered is fine
break it up however you like
the machine is resumable
no need to keep them together
we can stop halfway and carry on later
interruptions don't hurt us
split allowed
our progress saves, so breaks are harmless
they needn't be back to back
separate chunks work fine
someone else can jump in between, we'll just resume
it doesn't have to be one continuous stretch
we're happy with it in pieces
pausing costs us nothing
the {job} survives being interrupted
feel free to fragment our time
contiguity is not required
resumable: yes
we don't mind a gap in the middle
piecemeal is no problem
we can do it in installments
the state can be frozen and reloaded
it can be spread out
checkpointing works, so slice it how you want
we can leave it and come back
stop-start is perfectly ok
not necessarily in a row
there's no requirement to run straight through
we can't complain about gaps, they change nothing for us
it isn't a problem if another group sits in the middle
we never needed it unbroken
dividing it is acceptable
""")
S_NO_T = lines("""
they must be consecutive
it has to be back to back
no gaps
we can't pause
we cannot resume once stopped
it must run straight through
the work can't be split
one continuous stretch only
any interruption ruins it
we need them adjacent
no breaks in between
stopping halfway means starting over
it's not resumable
there is no checkpointing
contiguous time only
don't split us up
it has to be uninterrupted
all in one go
we can't stop midway
pausing destroys the batch
nothing can come in between
resumable: no
separate chunks are useless to us
we can't do it in pieces
it must stay in a single block
once started it can't be interrupted
a gap would spoil everything
fragmented time is no good
unbroken, please
the {job} won't survive a pause
no stop-and-restart
the slots need to touch each other
not in installments, in one sitting
we have no way to save progress
splitting is off the table
the sample degrades if we break off
keep our time together
it isn't ok to spread it out
we don't want anyone slotted in the middle, it kills the run
""")

# combined: (min, full) with min < full
MF_T = lines("""
{M} gets us {rough}, {F} {real}
{M} for {rough}, {F} for {real}
with {M} it's only {rough}; with {F} it's {real}
{rough} from {M}, {real} from {F}
partial at {M}, complete at {F}
min {m}, full {f}
{F} to finish, though {M} still gives {rough}
the full job is {F} but we could limp along on {M}
{M}: {rough}. {F}: {real}.
{real} takes {F}; under pressure {M} yields {rough}
we want {F} and can survive on {M}
anything from {M} helps, {F} completes it
ask = {F}, floor = {M}
we'd love {F}, we'd take {M}, below that nothing
full result needs {F}, a limited one needs {M}
{m} for something, {f} for everything ({unit}s)
""")
# min == full
MF_EQ_T = lines("""
it's {F} or nothing
we need exactly {F}; anything less gives nothing
all {F} or don't bother at all
there's no partial result: {F} delivers, fewer is worthless
{F} is both the minimum and the full requirement
min {f}, full {f}
either we get {F} and finish, or we get nothing out of it
the {job} is all-or-nothing at {F}
""")
# min < full plus split
MFS_NO_T = lines("""
{M} gets us {rough}, {F} unbroken {real}
{F} back to back for {real}, or {M} for {rough}
{M} for {rough}; {real} needs {F} in a row
min {m}, full {f}, and it all has to be contiguous
we can use {M} at a pinch, {F} to finish, never with gaps
""")
MFS_YES_T = lines("""
{M} gets us {rough}, {F} {real}, and they can be apart
{F} in total for {real} ({M} gives {rough}), gaps are fine
min {m}, full {f}, split however you like
{rough} at {M}, {real} at {F}, no need for them to be adjacent
""")
FS_NO_T = lines("""
any {f} back to back will finish it
we need {F} in a row to complete it
{F} consecutive for the full result
{f} straight {unit}s and it's done
{real} needs {F} without a break
{F} unbroken gets {real}
a {f}-{unit} continuous run completes the {job}
give us {F} side by side and we're done
""")
FS_YES_T = lines("""
any {F}, together or not, will finish it
{F} in total completes it, gaps allowed
{real} needs {F}, they can be anywhere relative to each other
{F} altogether does it, pauses are fine
a total of {F}, split or not, gets {real}
we just need {F} to add up, adjacency doesn't matter
""")
ABFS_NO_T = lines("""
any {f} back to back in {na} to {nb} finishes it
we need {F} in a row somewhere between {pa} and {pb}
{F} consecutive, inside {na}-{nb}, gets {real}
between {pa} and {pb} find us {F} unbroken and we're done
""")
ABFS_YES_T = lines("""
any {f} of {na} to {nb} will complete it, adjacent or not
{F} in total from within {na}-{nb} finishes the {job}, gaps fine
between {pa} and {pb}, any {F} at all gets {real}, together or apart
""")

# ---------------------------------------------------------------- updates (state only what changed)
UPD = {
    "no": lines("""
        the checkpoint file is corrupt, so no more resuming
        our checkpoint got corrupted; from now on it has to run without a break
        we can't pause any more
        resume is broken as of today
        the save function just died, so it must be continuous
        turns out the {job} can no longer be split
        the new protocol forbids stopping midway
        we've lost the ability to pick up where we left off
        scratch the gaps idea, it must be back to back now
        the replacement unit has no checkpointing
        """),
    "yes": lines("""
        good news: the machine is resumable now
        we fixed checkpointing, so gaps are fine
        pause and resume works as of today
        after the firmware update we can split the work
        they no longer need to be consecutive
        we found a way to freeze the state and continue later
        scratch the back-to-back requirement
        the {job} can now be interrupted safely
        autosave is working again, split it as you like
        we can do it in pieces after all
        """),
    "B": lines("""
        the building now closes after {pb}
        we have to leave earlier: nothing after {pb}
        closing time moved up, {pb} is the last one now
        change of plan, we're gone after {pb}
        our end moved: {pb} at the latest
        the room gets locked before {pb_next} today
        the deadline was pulled in to the end of {pb}
        we can now only stay through {pb}
        """),
    "A": lines("""
        delivery is delayed, nothing before {pa} now
        we can't start until {pa} after all
        our start moved: {pa} at the earliest
        the opening got pushed back, first usable is now {pa}
        now free only from {pa} onwards
        we're stuck elsewhere through the end of {pa_prev}
        the earliest slot changed to {pa}
        """),
    "F": lines("""
        the full result now takes {F}
        scope changed, {real} now needs {F}
        revised estimate to completion: {F}
        we re-timed the {job}: {F} to finish it
        correction, the complete job is {F}
        """),
    "M": lines("""
        the minimum for anything usable is now {M}
        revised floor: {M}
        after recalibrating, anything under {M} is worthless
        the least that gives us something is now {M}
        """),
}
UPD_OPEN = ["", "", "update: ", "Update - ", "correction: ", "news: ", "heads up: ", "small change. ",
            "quick edit: ", "btw ", "since this morning ", "FYI, ", "amendment: ", "oh no. "]

# ---------------------------------------------------------------- noise
OPENERS = ["", "", "", "", "Hi all, ", "Note for {res}: ", "About {res}: ", "Booking request for {res}. ",
           "{res} request - ", "Hey, ", "Our {job}: ", "For the {job}, ", "ok so ", "Team note: ", "Re: {res}. ",
           "Morning! ", "scheduling stuff: ", "Quick one about the {job}. ", "To whoever runs {res}: ", "fyi "]
CLOSERS = ["", "", "", "", " Thanks!", " thx", " Cheers.", " Let us know.", " That's it from us.", " Appreciate it.",
           " ta", " -- the {job} group", " Over.", " Hope that's clear."]
DISTRACT = lines("""
there are {r} of us on the team
our budget line is {big} dollars
we're in room {room}
the grant report is due on the {d}th of March
we got short-changed {r} times last month
last round we ended up {r} short
{r} people will attend
this is ticket #{big}
the safety form was signed on {d} June
we've waited {r} weeks already
our lab is on floor {r}
the reagents cost {big} dollars
cohort {d} is depending on this
we filed {r} complaints last year
call extension {big} if unsure
this is version {r} of the request
{r} interns are shadowing
the sponsor visits on May {d}
we have {big} samples in the freezer
three other groups borrowed our kit on the {d}th
""")
PLEAS = lines("""
please, this really matters to us
honestly we deserve some priority
I'm begging you
it would mean the world
we've been very patient
you know how hard we've worked
this is super urgent, truly
don't let us down
my whole thesis rides on this
the director is personally watching
we never ask for much
pretty please
other teams always get the good treatment
this is critical, no exaggeration
we'd owe you coffee for a year
surely you can bend things for us
morale is in the gutter
""")
JOINS = [". ", ". ", ". ", "; ", ", and ", ", ", " - ", ". Also, ", ". Plus ", " / ", "! ", "... "]

PROTECT = set("""not no can't cannot won't don't before after until from through till past earlier later last first
least less fewer more than most only nothing anything zero one two three four five six seven eight nine slot slots hour
hours period periods session sessions together apart split gaps without never any full partial minimum maximum start
end ends begins isn't doesn't needn't unless under below beyond onward onwards""".split())


def count(rng, n, unit, bare=False):
    s = str(n) if rng.random() < 0.5 else WORDS[n]
    if bare:
        return s
    if n == 1 and rng.random() < 0.15:
        s = "a single"
    return f"{s} {unit}{'' if n == 1 else 's'}"


def pos(rng, p, unit):
    return rng.choice([f"{unit} {p}", f"{unit} {p}", f"{unit} {WORDS[p]}", f"the {ORDS[p]} {unit}",
                       f"the {ORDN[p]} {unit}", f"{unit} #{p}", f"{unit} number {WORDS[p]}"])


def usable(t, v):
    return not (("{pa_prev}" in t and v["A"] < 2) or ("{pb_next}" in t and v["B"] > 8))


def fill(rng, t, v, ctx):
    unit = ctx["unit"]
    r = dict(ctx)
    if v.get("A"):
        r.update(pa=pos(rng, v["A"], unit), na=count(rng, v["A"], unit, True))
        if v["A"] > 1:
            r["pa_prev"] = pos(rng, v["A"] - 1, unit)
    if v.get("B"):
        r.update(pb=pos(rng, v["B"], unit), nb=count(rng, v["B"], unit, True))
        if v["B"] < 9:
            r["pb_next"] = pos(rng, v["B"] + 1, unit)
    for k in ("M", "F"):
        if v.get(k):
            r[k] = count(rng, v[k], unit)
            r[k.lower()] = count(rng, v[k], unit, True)
    return t.format(**r)


def pick(rng, pool, v, ctx):
    return fill(rng, rng.choice([t for t in pool if usable(t, v)]), v, ctx)


def values(rng):
    f = rng.choices([1, 2, 3, 4], [10, 58, 20, 12])[0]
    m = f if rng.random() < 0.18 else rng.randint(1, max(1, f - 1))
    a = rng.choices(range(1, 10 - f + 1), [2 if i < 5 else 1 for i in range(1, 10 - f + 1)])[0]
    b = rng.randint(a + f - 1, 9)
    return {"A": a, "B": b, "M": m, "F": f, "S": rng.choice(["yes", "no"])}


def label(st):
    g = lambda k: st.get(k) or "?"
    return f"from {g('A')} to {g('B')} | min {g('M')} | full {g('F')} | split {g('S')}"


def clauses(rng, st, v, ctx):
    """Render the stated fields (dict st) as a shuffled list of clauses."""
    left = set(st)
    out = []

    def use(keys, pool):
        out.append(pick(rng, pool, v, ctx))
        left.difference_update(keys)

    f1 = st.get("F") == 1
    s = st.get("S")
    if {"A", "B", "F", "S"} <= left and not f1 and rng.random() < 0.08:
        use("ABFS", ABFS_NO_T if s == "no" else ABFS_YES_T)
    if {"M", "F", "S"} <= left and st["M"] < st["F"] and rng.random() < 0.15:
        use("MFS", MFS_NO_T if s == "no" else MFS_YES_T)
    if {"M", "F"} <= left and rng.random() < 0.35:
        use("MF", MF_T if st["M"] < st["F"] else MF_EQ_T)
    if {"F", "S"} <= left and not f1 and rng.random() < 0.2:
        use("FS", FS_NO_T if s == "no" else FS_YES_T)
    if {"A", "B"} <= left and rng.random() < 0.55:
        pool = AB_T
        if st["A"] == 1 and st["B"] == 9 and rng.random() < 0.5:
            pool = AB_ALL_T
        elif st["A"] == 1 and rng.random() < 0.3:
            pool = AB_FIRST_T
        use("AB", pool)
    for k in sorted(left):
        if k == "A":
            use(k, A_T)
        elif k == "B":
            use(k, B_T)
        elif k == "F":
            use(k, F_T)
        elif k == "S":
            use(k, S_YES_T if s == "yes" else S_NO_T)
        else:
            part = "F" not in st or st["M"] < st["F"]
            use(k, M_PART_T + M_FLOOR_T if part else M_FLOOR_T)
    rng.shuffle(out)
    return out


def noise_items(rng):
    out = []
    for pool, p in ((DISTRACT, 0.3), (PLEAS, 0.2), (DISTRACT, 0.08)):
        if rng.random() < p:
            out.append(rng.choice(pool).format(r=rng.randint(2, 9), d=rng.randint(4, 28),
                                                room=rng.randint(101, 480), big=rng.randint(12, 9000)))
    return out


def cap(s):
    return s[:1].upper() + s[1:]


def join(rng, parts):
    text = cap(parts[0])
    for p in parts[1:]:
        j = rng.choice(JOINS)
        if text.endswith((".", "!", "?")):
            text = text.rstrip(".")
        if j[0] in ".!" or j == "... ":
            p = cap(p)
        text += j + p
    if not text.endswith((".", "!", "?")):
        text += rng.choice([".", ".", ".", "", "!"])
    return text


def typo(rng, text):
    words = text.split(" ")
    for i, w in enumerate(words):
        core = w.strip(".,;:!?()").lower()
        if len(core) < 5 or not core.isalpha() or core in PROTECT or rng.random() > 0.025:
            continue
        j = rng.randint(1, len(w) - 3)
        if not w[j:j + 2].isalpha():
            continue
        words[i] = rng.choice([w[:j] + w[j + 1] + w[j] + w[j + 2:], w[:j] + w[j + 1:], w[:j] + w[j] + w[j:]])
    return " ".join(words)


def finish(rng, body, ctx, opener, closer):
    head = opener.format(**ctx)
    if head and not head.rstrip().endswith((".", "!")):
        first = body.split(" ")[0]
        if first[1:].islower():
            body = body[0].lower() + body[1:]
    text = cap((head + body + closer.format(**ctx)).strip())
    text = typo(rng, text)
    r = rng.random()
    if r < 0.28:
        text = text.lower()
    elif r < 0.31:
        text = text.upper()
    if rng.random() < 0.07:
        text = text.replace("'", "")
        text = re.sub(r"\b(cant|Cant|CANT)\b", lambda m: m.group(1), text)
    return re.sub(r"\s+", " ", text)


def context(rng):
    res, job, rough, real = rng.choice(DOMAINS)
    return {"res": res, "job": job, "rough": rough, "real": real, "unit": rng.choice(UNITS)}


def compose(rng, body_parts, ctx, noisy=True):
    parts = list(body_parts)
    if noisy:
        for item in noise_items(rng):
            parts.insert(rng.randint(0, len(parts)), item)
    return finish(rng, join(rng, parts), ctx, rng.choice(OPENERS), rng.choice(CLOSERS))


def make_full(rng):
    v, ctx = values(rng), context(rng)
    st = dict(v)
    if v["F"] == 1 and rng.random() < 0.6:
        del st["S"]
    return compose(rng, clauses(rng, st, v, ctx), ctx), label(st)


def make_partial(rng):
    v, ctx = values(rng), context(rng)
    keys = rng.sample(["A", "B", "M", "F", "S"], rng.choices([1, 2, 3, 4], [24, 34, 27, 15])[0])
    if v["F"] == 1 and "S" in keys and len(keys) > 1 and rng.random() < 0.6:
        keys.remove("S")
    st = {k: v[k] for k in keys}
    return compose(rng, clauses(rng, st, v, ctx), ctx), label(st)


def make_update(rng):
    v, ctx = values(rng), context(rng)
    # a window that moved can't have moved to the edge of the day
    v["A"] = min(max(v["A"], 2), 8)
    v["B"] = min(max(v["B"], v["A"] + v["F"] - 1), 8)
    kinds = ["S", "B", "A", "F", "M"]
    first = rng.choices(kinds, [36, 30, 14, 12, 8])[0]
    chosen = [first]
    if rng.random() < 0.28:
        chosen.append(rng.choice([k for k in kinds if k != first]))
    st = {k: v[k] for k in chosen}
    parts = []
    for k in chosen:
        pool = UPD[v["S"] if k == "S" else k]
        if k == "M" and "F" in chosen and v["M"] == v["F"]:
            pool = [t for t in pool if "recalibrating" not in t]
        parts.append(pick(rng, pool, v, ctx))
    if rng.random() < 0.2:
        parts.append(rng.choice(["everything else stands", "rest unchanged", "the other details are as before",
                                 "nothing else changes"]))
    for item in noise_items(rng):
        parts.insert(rng.randint(0, len(parts)), item)
    body = join(rng, parts)
    return finish(rng, body, ctx, rng.choice(UPD_OPEN), rng.choice(CLOSERS)), label(st)


# near-miss contrast pairs: (template, fields) x2, identical wrapper
def contrast(rng):
    v, ctx = values(rng), context(rng)
    v["A"] = rng.randint(2, 3)  # room for both boundary variants to still hold the full result
    v["B"] = rng.randint(max(v["A"] + v["F"] + 1, 5), 8)
    kind = rng.choice(["resume", "after", "before", "until", "by", "consec"])
    A, B, S = v["A"], v["B"], "S"
    if kind == "resume":
        x, y = rng.choice([("we can resume after a stop", "we can't resume after a stop"),
                           ("our {job} can be paused", "our {job} cannot be paused"),
                           ("checkpointing works on {res}", "checkpointing does not work on {res}"),
                           ("it is resumable", "it is not resumable")])
        pair = [(x, {S: "yes"}), (y, {S: "no"})]
    elif kind == "consec":
        x, y = rng.choice([("the slots need not be consecutive", "the slots need to be consecutive"),
                           ("gaps are ok", "gaps are not ok"),
                           ("it can be split", "it can't be split")])
        pair = [(x, {S: "yes"}), (y, {S: "no"})]
    elif kind == "after":
        x, y = rng.choice([("we can start after {pa}", "we can start from {pa}"),
                           ("free after {pa}", "free starting with {pa}")])
        pair = [(x, {"A": A + 1}), (y, {"A": A})]
    elif kind == "before":
        x, y = rng.choice([("we must finish before {pb}", "we must finish by the end of {pb}"),
                           ("we leave before {pb}", "we leave after {pb}"),
                           ("done before {pb} starts", "done before {pb} is over")])
        pair = [(x, {"B": B - 1}), (y, {"B": B})]
    elif kind == "until":
        x, y = rng.choice([("we're busy until {pa} starts", "we're busy until {pa} ends"),
                           ("occupied before {pa}", "occupied through {pa}")])
        pair = [(x, {"A": A}), (y, {"A": A + 1})]
    else:
        pair = [("wrap us up by the end of {pb}", {"B": B}), ("wrap us up by the start of {pb}", {"B": B - 1})]
    keep = {}
    extra = []
    if rng.random() < 0.6:
        taken = set(pair[0][1])
        k = rng.choice([k for k in ("F", "M") if k not in taken])
        keep[k] = v[k]
        extra = [pick(rng, F_T if k == "F" else M_FLOOR_T, v, ctx)]
    state = rng.getstate()
    out = []
    for tmpl, st in pair:
        rng.setstate(state)
        clause = fill(rng, tmpl, v, ctx)
        out.append((compose(rng, [clause] + extra, ctx), label({**keep, **st})))
    return out


LABEL_RE = re.compile(r"^from ([1-9?]) to ([1-9?]) \| min ([1-9?]) \| full ([1-4?]) \| split (yes|no|\?)$")


def check(rows):
    seen = set()
    for row in rows:
        assert set(row) == {"note", "label"}, row
        note, lab = row["note"], row["label"]
        assert note.strip() and "{" not in note and "}" not in note and note not in seen, row
        seen.add(note)
        m = LABEL_RE.match(lab)
        assert m, row
        a, b, mn, f = (None if x == "?" else int(x) for x in m.groups()[:4])
        assert (a, b, mn, f, m.group(5)) != (None, None, None, None, "?"), row
        if mn and f:
            assert mn <= f, row
        if mn:
            assert mn <= 4, row
        if a and b:
            assert a <= b, row
        if f:
            assert (b or 9) - (a or 1) + 1 >= f, row
    for name, pool in (("A", A_T), ("B", B_T), ("min", M_FLOOR_T + M_PART_T), ("full", F_T),
                       ("split", S_YES_T + S_NO_T)):
        assert len(set(pool)) >= 60, (name, len(set(pool)))
    return len(seen)


def generate(n, seed):
    rng = random.Random(seed)
    rows, seen = [], set()

    def add(note, lab):
        if note in seen or len(rows) >= n:
            return False
        seen.add(note)
        rows.append({"note": note, "label": lab})
        return True

    # exact quotas: contrast pairs count toward the partial quarter
    for maker, quota in ((make_full, n // 2), (make_update, n // 4)):
        got = 0
        while got < quota:
            got += add(*maker(rng))
    pairs_end = len(rows) + int(n * 0.08)
    while len(rows) < pairs_end:
        two = contrast(rng)
        if two[0][0] not in seen and two[1][0] not in seen and len(rows) + 2 <= n:
            for item in two:
                add(*item)
    while len(rows) < n:
        add(*make_partial(rng))
    rng.shuffle(rows)
    return rows


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--n", type=int, default=30000)
    ap.add_argument("--seed", type=int, default=1)
    ap.add_argument("--out", default="data/train.jsonl")
    ap.add_argument("--check", action="store_true", help="assert format and label constraints")
    ap.add_argument("--sample", type=int, default=0, help="print this many random rows")
    args = ap.parse_args()
    if "heldout" in os.path.basename(args.out).lower():
        ap.error("refusing to touch the held-out set")
    rows = generate(args.n, args.seed)
    os.makedirs(os.path.dirname(os.path.abspath(args.out)), exist_ok=True)
    with open(args.out, "w", encoding="utf-8", newline="\n") as fh:
        for row in rows:
            fh.write(json.dumps(row) + "\n")
    print(f"wrote {len(rows)} rows to {args.out}")
    if args.check:
        with open(args.out, encoding="utf-8") as fh:
            unique = check([json.loads(x) for x in fh])
        print(f"check ok: {unique} unique notes")
    for row in random.Random(args.seed + 99).sample(rows, min(args.sample, len(rows))):
        print(f"{row['label']}  <=  {row['note']}")


if __name__ == "__main__":
    main()
