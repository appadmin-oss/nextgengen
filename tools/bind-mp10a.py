#!/usr/bin/env python3
# Binds the Member Portal v10 (9–13) Today board to real data, writing the dc-compile subs file.
#   python3 tools/bind-mp10a.py docs/design/portals/member-portal-v10-913.dc.html src/modules/member10/mp10a-subs.json
# The board is a static mock (sample copy, no loops). This turns its lists into <sc-for> over the
# controller's values, its sample words into {{ m.* }} fields, its links into actions, drops the
# board's own sidebar and header (Today sits in the portal frame like every other screen), and
# drops the proverb card (no source exists). Every value comes from mp10Vals() in mp9-more.jsx.
import re, json, sys

SRC, OUT = sys.argv[1], sys.argv[2]
src = open(SRC, encoding='utf-8').read()
A, B = src.index('<x-dc>') + 6, src.index('</x-dc>')
t = src[A:B]

def close_of(t, j, tag):
    depth = 0
    for m in re.compile(r'<(/?)' + re.escape(tag) + r'(?=[\s>/])[^>]*?(/?)>').finditer(t, j):
        if m.group(2): continue
        depth += -1 if m.group(1) else 1
        if depth == 0: return m.end()
    raise ValueError('unclosed ' + tag)

def elem(t, text, tag=None, nth=0):
    i = -1
    for _ in range(nth + 1):
        i = t.index(text, i + 1)
    j = i
    while True:
        j = t.rfind('<', 0, j)
        m = re.match(r'<([a-zA-Z][\w-]*)', t[j:])
        if not m: continue
        if tag and m.group(1) != tag: continue
        e = close_of(t, j, m.group(1))
        if e > i: return j, e

def sub_in(t, a, b, old, new, count=1):
    seg = t[a:b]
    assert old in seg, (old, seg[:200])
    return t[:a] + seg.replace(old, new, count) + t[b:]

def text(t, old, new, scope=None):
    a, b = scope if scope else (0, len(t))
    seg = t[a:b]; k = seg.index('>' + old + '<') + 1
    return t[:a] + seg[:k] + new + seg[k + len(old):] + t[b:]

def act(t, label, handler, cond=None, nth=0):
    """A link or button labelled `label` gets onClick; optionally shown only when `cond`."""
    a, b = elem(t, '>' + label + '<', nth=nth)
    tag = re.match(r'<([a-zA-Z]+)', t[a:]).group(1)
    a, b = elem(t, '>' + label + '<', tag=('a' if tag != 'a' and '<a ' in t[max(0, a - 400):a] and False else None), nth=nth)
    st_end = t.index('>', a) + 1
    st = t[a:st_end]
    st2 = st.replace(' href="#"', ' href="#"') .rstrip('>') + ' onClick="{{ ' + handler + ' }}">'
    piece = st2 + t[st_end:b]
    if cond: piece = '<sc-if value="{{ ' + cond + ' }}" hint-placeholder-val="{{ true }}">' + piece + '</sc-if>'
    return t[:a] + piece + t[b:]

def drop(t, text_, tag):
    a, b = elem(t, text_, tag=tag)
    return t[:a] + t[b:]

def loop(t, first_text, tag, others, lst, var, binds, attrs=None):
    """Keep the first item as the template (bound), delete the other sample items, wrap in sc-for."""
    for o in others:
        a, b = elem(t, o, tag=tag); t = t[:a] + t[b:]
    a, b = elem(t, first_text, tag=tag)
    piece = t[a:b]
    for old, new in binds:
        k = piece.index(old); piece = piece[:k] + new + piece[k + len(old):]
    if attrs:
        st_end = piece.index('>'); piece = piece[:st_end] + attrs + piece[st_end:]
    return t[:a] + '<sc-for list="{{ ' + lst + ' }}" as="' + var + '" hint-placeholder-count="3">' + piece + '</sc-for>' + t[b:]

# ── the frame: the portal's own sidebar and top bar stay; the board's go ──
t = drop(t, 'aria-label="Main"', 'aside')
t = drop(t, 'placeholder="Search lessons, missions, people"', 'header')

# ── greeting ──
t = text(t, 'Hi Ada!', 'Hi {{ m.first }}!')
t = text(t, 'Saturday 14 November · 1 mission left this week', '{{ m.dateLine }}')
# The board sits inside the portal's frame, which already has the one <main> and the sidebar:
# its own grid column for the sidebar would leave the board in a 248px strip, its own <main>
# would be a second landmark with a duplicate id, and its 1300px floor a blank tail. Fonts are
# the portal's own (self-hosted; index.html explains why Google Fonts were removed).
t = t.replace('<div class="shell" style="min-height: 1300px">', '<div>', 1)
t = t.replace('min-height: 1300px; box-sizing: border-box; background: #fafaf9; font-family: \'Source Sans 3\', system-ui, sans-serif;', 'box-sizing: border-box;', 1)
# …and the frame's column already has its side padding: the board's own would double it.
t = t.replace('justify-content: space-between; gap: 16px; flex-wrap: wrap; padding: 26px 32px 4px', 'justify-content: space-between; gap: 16px; flex-wrap: wrap; padding: 0 0 4px', 1)
t = t.replace('padding: 18px 32px 48px;', 'padding: 18px 0 0;', 1)
k = t.index('<main id="main"'); e = close_of(t, k, 'main')
t = t[:k] + '<div' + t[k + 5:e].replace(' id="main"', '', 1)[:-len('</main>')] + '</div>' + t[e:]
t = re.sub(r'\{\{ mainSlot(End)? \}\}', '', t)
t = act(t, 'Start mission', 'm.goMission', 'm.canStart', nth=0)

# The design's breakpoints measure the board WITH its sidebar (76px at these widths) and 32px gutters
# inside it; here the board has neither, so each query moves by what is no longer inside it, to give
# the same layout at the same content width: four tiles down to 900px of content, not 1040.
for old, new in [('@container (max-width:1240px)', '@container (max-width:1100px)'),
                 ('@container (max-width:1040px)', '@container (max-width:900px)'),
                 ('@container (max-width:760px)', '@container (max-width:648px)'),
                 ('.pad{padding-left:18px;padding-right:18px}', '')]:
    assert t.count(old) == 1, old
    t = t.replace(old, new)

# ── the four tiles ──
for old, new in [('6 days', '{{ m.streak }}'), ('Best: 9 days', '{{ m.best }}'), ('Points this week', 'XP'), ('240', '{{ m.xp }}'),
                 ('+60 since Monday', '{{ m.xpNext }}'), ('2 of 3', '{{ m.misDone }}'), ('One to go this week', '{{ m.misLeft }}'),
                 ('Next: Explorer', '{{ m.levelL }}')]:
    t = text(t, old, new)
a, b = elem(t, '>Badges<', tag='div', nth=0); a, b = elem(t, '>Badges<', tag='div')
t = text(t, '7', '{{ m.badges }}', scope=elem(t, '>Badges<', tag='div'))

# ── this week's mission ──
t = text(t, 'Due Fri', '{{ m.misState }}')
t = text(t, 'Ask a grown-up about their first job', '{{ m.misT }}')
t = text(t, 'Write three things you learnt. About 15 minutes.', '{{ m.misD }}')
# The pet slots stay: v.dcImports.PetMini renders the member's pet (src/modules/pets/pets-ui.jsx), or nothing before they have one.
t = drop(t, 'aria-label="2 of 3 done"', 'div')
t = act(t, 'Start mission', 'm.goMission', 'm.canStart', nth=1)
t = act(t, 'Ask the Helper', 'm.goHelp')

# ── keep learning ──
t = act(t, 'See all', 'm.goLearn', nth=0)
t = loop(t, 'Money basics: needs and wants', 'a', ['Speak up: telling a story', 'Proverbs from home'], 'm.lessons', 'l',
         [('Money basics: needs and wants', '{{ l.t }}'), ('Lesson 3 of 5 · 8 min', '{{ l.s }}'), ('60%', '{{ l.tag }}')], ' onClick="{{ l.open }}"')

# ── courage dare ──
t = text(t, 'Say “good morning” to someone new at the centre on Saturday.', '{{ m.dare }}')
t = act(t, 'I did it!', 'm.dareDid', 'm.dareOn')
t = text(t, 'Swap', '{{ m.dareSwapL }}')
t = act(t, '{{ m.dareSwapL }}', 'm.dareSwap')

# ── my promises ──
t = act(t, 'Edit', 'm.goPromises')
t = loop(t, 'Read for 10 minutes every day', 'label', ['Help at home without being asked', 'Practise my speech for Saturday'], 'm.promises', 'p',
         [(' checked', ' checked="{{ p.on }}" onChange="{{ p.toggle }}"'), ('Read for 10 minutes every day', '{{ p.t }}')])
a, b = elem(t, 'aria-label="My promises"', 'section')
t = t[:a] + '<sc-if value="{{ m.hasPromises }}" hint-placeholder-val="{{ true }}">' + t[a:b] + '</sc-if>' + t[b:]

# ── today: the line, the mood ──
a, b = elem(t, 'One mission to go, Ada!', 'p')
t = t[:a] + re.sub(r'>[\s\S]*</p>$', '>{{ m.nudge }}</p>', t[a:b]) + t[b:]
t = loop(t, '>Great<', 'button', ['>Okay<', '>Meh<', '>Not good<'], 'm.moods', 'o',
         [('aria-pressed="false"', 'aria-pressed="{{ o.on }}" onClick="{{ o.pick }}"'), ('😀', '{{ o.e }}'), ('>Great<', '>{{ o.l }}<')])
t = text(t, 'Only your mentor sees this.', '{{ m.moodNote }}')

# ── saturday at the centre ──
a, b = elem(t, 'aria-label="Saturday at the centre"', 'section')
sec = t[a:b]
rows = [m.start() for m in re.finditer(r'<div[^>]*><div[^>]*><span', sec)]
t = loop(t, 'Arrive and sign in', None, [], 'm.plan', 'r', [('Arrive and sign in', '{{ r.a }}'), ('9:00 am', '{{ r.t }}')]) if False else t
for o in ['Leadership circle', 'Lunch', 'Projects']:
    a2, b2 = elem(t, '>' + o + '<', 'div'); a2, b2 = elem(t, t[a2:a2 + 1] and '>' + o + '<', 'div')
    # the row is the parent of the text's div
    j = t.rfind('<div', 0, a2); a3 = j
    while True:
        e = close_of(t, a3, 'div')
        if e >= b2: break
        a3 = t.rfind('<div', 0, a3)
    t = t[:a3] + t[e:]
a2, b2 = elem(t, '>Arrive and sign in<', 'div'); a3 = t.rfind('<div', 0, a2)
while True:
    e = close_of(t, a3, 'div')
    if e >= b2: break
    a3 = t.rfind('<div', 0, a3)
row = t[a3:e].replace('>Arrive and sign in<', '>{{ r.a }}<').replace('>9:00 am<', '>{{ r.t }}<')
# The design draws three states: done (filled tick), now (gold dot), next (empty dot). The template
# row was the DONE one, so without this every block reads as finished before the day has started.
m_ = re.search(r'(<span style="width: 20px; height: 20px; border-radius: 50%; background: #0b0b0c;[^"]*">[\s\S]*?</svg></span>)(<span style="flex: 1; width: 2px; min-height: 18px; background: )#0b0b0c("></span>)', row)
assert m_, 'plan dot'
dot = ('<sc-if value="{{ r.done }}" hint-placeholder-val="{{ true }}">' + m_.group(1) + '</sc-if>'
       '<sc-if value="{{ r.now }}" hint-placeholder-val="{{ false }}"><span style="width: 20px; height: 20px; border-radius: 50%; border: 2px solid #0b0b0c; background: #f5b026; box-sizing: border-box"></span></sc-if>'
       '<sc-if value="{{ r.next }}" hint-placeholder-val="{{ false }}"><span style="width: 20px; height: 20px; border-radius: 50%; border: 2px solid #d4d4d0; background: #fff; box-sizing: border-box"></span></sc-if>'
       + m_.group(2) + '{{ r.line }}' + m_.group(3))
row = row[:m_.start()] + dot + row[m_.end():]
t = t[:a3] + '<sc-for list="{{ m.plan }}" as="r" hint-placeholder-count="4">' + row + '</sc-for>' + t[e:]

# ── my mentor ──
t = text(t, 'TO', '{{ m.mIni }}'); t = text(t, 'Aunty Tolu', '{{ m.mName }}'); t = text(t, 'Replies on weekdays', '{{ m.mSub }}')
t = act(t, 'Send a message', 'm.goMentor')

# ── proverb of the week: no source exists, so no card ──
t = drop(t, 'aria-label="Proverb of the week"', 'section')

# Every sample word must be gone: a child must never see somebody else's name.
for sample in ['Ada', 'Aunty Tolu', 'first job', 'Money basics', 'Igi kan', 'good morning', '240']:
    assert sample not in re.sub(r'<style[\s\S]*?</style>', '', t), 'sample copy left: ' + sample

json.dump({"// what": "Member portal v10 (9–13) Today, bound to real data by tools/bind-mp10a.py (regenerate; do not edit by hand).",
           src[A:B]: t}, open(OUT, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
print('bound:', len(t), 'chars;', t.count('{{'), 'bindings;', t.count('<sc-for'), 'loops')
