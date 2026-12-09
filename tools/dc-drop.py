#!/usr/bin/env python3
"""Remove one <sc-if> block from a design, through its subs file (the design file stays as the designer sent it).

    python3 tools/dc-drop.py <design.dc.html> <subs.json> '<sc-if value="{{ toastOn }}"' "why"

The block is found by its opening text, closed by counting nested <sc-if>, and recorded as a substitution to
nothing — so tools/dc-compile.js drops it, and refuses loudly if the design ever stops containing it. Used to take
out a portal's own toast once every toast is the one in safety.jsx (Sonner).
"""
import json, re, sys

design, subs_path, opening, why = sys.argv[1], sys.argv[2], sys.argv[3], sys.argv[4]
t = open(design, encoding='utf-8').read()
subs = json.load(open(subs_path, encoding='utf-8'))
# Apply the existing substitutions first: the block must be found in the text dc-compile will see.
for k, v in subs.items():
    if not k.startswith('//') and k in t:
        t = t.replace(k, v, 1)
i = t.index(opening)
i = t.rfind('\n', 0, i) + 1                      # from the start of its line
depth = 0
for m in re.finditer(r'<(/?)sc-if\b[^>]*>', t[i:]):
    depth += -1 if m.group(1) else 1
    if depth == 0:
        j = i + m.end()
        break
if j < len(t) and t[j] == '\n':
    j += 1
block = t[i:j]
assert t.count(block) == 1, 'block is not unique'
subs['// dropped: ' + opening[:60]] = why
subs[block] = ''
json.dump(subs, open(subs_path, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
print('dropped', len(block), 'chars')
