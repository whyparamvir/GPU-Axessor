# Writing realistic training notes

Each line of your file: {"t": "note text with placeholders", "has": "abmfs", "s": "yes"|"no"|null, "when": "optional condition"}

A group needs one-hour slots on a shared machine, slots 1 to 9.
a = first usable slot, b = last usable slot, m = fewest slots for a limited result, f = slots for a full result,
s = "yes" if the slots may be apart, "no" if they must be consecutive.
`has` lists exactly the fields a careful reader can know from the note. Every other field is unstated. Use "s" in `has` only with s set.

Placeholders, filled by a program:
- [a] [b] [m] [f]: the number as a digit or a word. Arithmetic is allowed: [a-1] [b+1] [f-m] [b-1]
- [a:ord] [b+1:ord]: third, fourth
- [x] any irrelevant number 1-9, [X] any irrelevant larger number
- Write plurals so they read well for most values, e.g. "[f] hrs", "[f] of them". If the text needs f>m, a>1, b<9 or an exact value, say so in "when", a Python condition such as "a>1 and f>m" or "b-a==2".
Old values in a correction are irrelevant numbers: "used to be [x], now [f]".
