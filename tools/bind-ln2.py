#!/usr/bin/env python3
# Binds the Learn v2 boards (docs/design/portals/learn-v2.dc.html and learn-v2-phone.dc.html, from the
# redesign handoff of 15 Nov 2026) to real data, writing the dc-compile subs files.
#
#   python3 tools/bind-ln2.py docs/design/portals/learn-v2.dc.html src/modules/learn/ln2-subs.json desktop
#   python3 tools/bind-ln2.py docs/design/portals/learn-v2-phone.dc.html src/modules/learn/ln2p-subs.json phone
#
# The boards are static mocks. This turns their sample words into {{ v.* }} fields filled by
# ln2Vals() in page-learn.jsx, their lists into <sc-for>, their links into actions, and gives the
# shell a <dc-import name="Main"> slot: the board's own sidebar, header and phone tab bar are the frame
# for EVERY Learn screen (courses, a lesson, the lesson player, review, portfolio), and "This week" is the
# board's own content. The notifications bell is dropped (Learn has no notification source — a control
# that cannot act is not shown, CLAUDE.md §11); the search box becomes a slot the controller fills.
import re, json, sys

SRC, OUT, KIND = sys.argv[1], sys.argv[2], sys.argv[3]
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

def elem(t, text, tag=None, nth=0, start=0):
    """The innermost element of `tag` (or any) that contains the nth occurrence of `text`."""
    i = start - 1
    for _ in range(nth + 1):
        i = t.index(text, i + 1)
    j = i + 1
    while True:
        j = t.rfind('<', 0, j)
        if j < 0: raise ValueError('no element for ' + text)
        m = re.match(r'<([a-zA-Z][\w-]*)', t[j:])
        if not m or (tag and m.group(1) != tag): continue
        e = close_of(t, j, m.group(1))
        if e > i: return j, e

def text(t, old, new, scope=None):
    a, b = scope if scope else (0, len(t))
    seg = t[a:b]; k = seg.index('>' + old + '<') + 1
    return t[:a] + seg[:k] + new + seg[k + len(old):] + t[b:]

def attrs(t, a, add, drop_href=True):
    """Add attributes to the start tag at a."""
    st_end = t.index('>', a)
    st = t[a:st_end]
    if drop_href: st = re.sub(r' href="[^"]*"', '', st)
    return t[:a] + st + add + t[st_end:]

def act(t, label, handler, cond=None, nth=0, href=None, tag=None):
    a, b = elem(t, '>' + label + '<', tag=tag, nth=nth)
    if not t[a:].startswith('<a') and not t[a:].startswith('<button'):
        a, b = elem(t, '>' + label + '<', tag='a', nth=nth)
    add = (' href="' + href + '"' if href else '') + ' onClick="{{ ' + handler + ' }}"'
    t = attrs(t, a, add)
    if cond:
        a, b = elem(t, 'onClick="{{ ' + handler + ' }}"', tag=t[a + 1:a + 7].split(' ')[0].split('>')[0])
        t = t[:a] + '<sc-if value="{{ ' + cond + ' }}" hint-placeholder-val="{{ true }}">' + t[a:b] + '</sc-if>' + t[b:]
    return t

def drop(t, text_, tag):
    a, b = elem(t, text_, tag=tag)
    return t[:a] + t[b:]

def wrap_if(t, a, b, cond):
    return t[:a] + '<sc-if value="{{ ' + cond + ' }}" hint-placeholder-val="{{ true }}">' + t[a:b] + '</sc-if>' + t[b:]

NAV = {  # board href / label → route key, real path
    'This week': ('week', '/learn'), 'My courses': ('courses', '/learn/courses'), 'Courses': ('courses', '/learn/courses'),
    'Timetable': ('timetable', '/learn/timetable'), 'School': ('plan', '/learn/plan'), 'Review': ('review', '/learn/review'),
    'Notes': ('notes', '/learn/notes'), 'Helper': ('helper', '/learn/helper'), 'Labs': ('labs', '/study/lab'),
    'Back to My NGG': ('portal', '/dashboard'), 'Portfolio': ('portfolio', '/learn/portfolio'), 'More': ('more', '/learn/more'),
}

def normalize_active(t):
    """The board draws "This week" as the current page with inline styles. The current page is the route's,
    so that link takes its neighbour's (inactive) style and the active look moves to CSS on
    [aria-current="page"] (styles-app.css, .ln2-host)."""
    m = re.search(r'<nav aria-label="Main"[\s\S]*?</nav>', t)
    nav = m.group(0)
    anchors = list(re.finditer(r'<a [^>]*>', nav))
    act_i = next(i for i, a in enumerate(anchors) if 'aria-current="page"' in a.group(0))
    other = anchors[act_i + 1].group(0)
    st_other = re.search(r' style="([^"]*)"', other).group(1)
    a0 = anchors[act_i]
    new_open = re.sub(r' style="[^"]*"', ' style="' + st_other + '"', a0.group(0))
    a_end = close_of(nav, a0.start(), 'a'); inner = nav[a0.end():a_end]
    o_end = close_of(nav, anchors[act_i + 1].start(), 'a'); o_inner = nav[anchors[act_i + 1].end():o_end]
    sp_other = re.match(r'<span style="([^"]*)"', o_inner)
    if sp_other:                                      # the phone's icon pill
        inner = re.sub(r'^<span style="[^"]*"', '<span style="' + sp_other.group(1) + '"', inner, count=1)
    nav2 = nav[:a0.start()] + new_open + inner + nav[a_end:]
    return t[:m.start()] + nav2 + t[m.end():]

def bind_nav(t, label_attr):
    """Every nav link: a real address, an action, and aria-current from the route."""
    t = normalize_active(t)
    out = []; pos = 0
    for m in re.finditer(r'<nav aria-label="(Main|More)"[\s\S]*?</nav>', t):
        nav = m.group(0)
        def one(mm):
            st = mm.group(0)
            lab = re.search(label_attr, st)
            return st
        segs = []; p = 0
        for am in re.finditer(r'<a [^>]*>', nav):
            a_end = close_of(nav, am.start(), 'a')
            inner = nav[am.start():a_end]
            label = re.sub(r'<[^>]+>', '', inner).strip()
            key, path = NAV[label]
            st = re.sub(r' href="[^"]*"', '', am.group(0))
            st = re.sub(r' aria-current="page"', '', st)
            st = st[:-1] + ' href="' + path + '" onClick="{{ v.nav.' + key + '.go }}" aria-current="{{ v.nav.' + key + '.cur }}">'
            segs.append(nav[p:am.start()] + st + nav[am.end():a_end]); p = a_end
        segs.append(nav[p:])
        out.append(t[pos:m.start()] + ''.join(segs)); pos = m.end()
    out.append(t[pos:])
    return ''.join(out)

# ── The week strip: one template cell, four states ──
def bind_days(t):
    cells = {}
    for d in ['Mon', 'Thu', 'Fri', 'Sun']:
        a, b = elem(t, '>' + d + '<', tag='div')
        # the cell is the div whose first child is the day label
        cells[d] = t[a:b]
    def inner_span(cell):
        k = cell.index('</span>') + len('</span>')
        return cell[:k], cell[k:-len('</div>')]
    head, done = inner_span(cells['Mon'])
    _, today = inner_span(cells['Thu']); _, todo = inner_span(cells['Fri']); _, off = inner_span(cells['Sun'])
    head = head.replace('>Mon<', '>{{ d.l }}<')
    tpl = (head + '<sc-if value="{{ d.done }}" hint-placeholder-val="{{ true }}">' + done + '</sc-if>'
           + '<sc-if value="{{ d.today }}" hint-placeholder-val="{{ false }}">' + today + '</sc-if>'
           + '<sc-if value="{{ d.todo }}" hint-placeholder-val="{{ false }}">' + todo + '</sc-if>'
           + '<sc-if value="{{ d.off }}" hint-placeholder-val="{{ false }}">' + off + '</sc-if></div>')
    a, _ = elem(t, '>Mon<', tag='div'); row_a = t.rfind('<div', 0, a)
    row_b = close_of(t, row_a, 'div')
    row = t[row_a:row_b]
    st_end = row.index('>') + 1
    return t[:row_a] + row[:st_end] + '<sc-for list="{{ v.days }}" as="d" hint-placeholder-count="7">' + tpl + '</sc-for></div>' + t[row_b:]

# ── My courses: the first row is the template ──
def bind_courses(t, unit_word, others):
    for o in others:
        a, b = elem(t, '>' + o + '<', tag='a'); t = t[:a] + t[b:]
    a, b = elem(t, '>Mathematics<', tag='a')
    row = t[a:b]
    row = row.replace('>Mathematics<', '>{{ c.name }}<').replace('>' + unit_word + '<', '>{{ c.sub }}<').replace('width: 44%;', 'width: {{ c.pct }}%;')
    row = re.sub(r' href="[^"]*"', '', row, count=1)
    row = row.replace('<a ', '<a href="{{ c.href }}" onClick="{{ c.go }}" ', 1)
    return t[:a] + '<sc-for list="{{ v.courses }}" as="c" hint-placeholder-count="3">' + row + '</sc-for>' + t[b:]

def main_slot(t, first_text, last_close_text):
    """Wrap This week's own content in sc-if; anything else renders in the Main slot."""
    a = t.index(first_text)
    a = t.rfind('<', 0, a + 1)
    return a

if KIND == 'desktop':
    t = bind_nav(t, None)
    # brand → Learn home
    a, b = elem(t, '>Learn</span></a>', tag='a') if '>Learn</span></a>' in t else elem(t, 'class="lbl">Learn<', tag='a')
    t = attrs(t, a, ' href="/learn" onClick="{{ v.nav.week.go }}"')
    # Portfolio: a place of its own in the second nav, beside Labs
    a, b = elem(t, '>Labs<', tag='a')
    labs = t[a:b]
    pf = labs.replace('onClick="{{ v.nav.labs.go }}" aria-current="{{ v.nav.labs.cur }}"', 'onClick="{{ v.nav.portfolio.go }}" aria-current="{{ v.nav.portfolio.cur }}"') \
             .replace('href="/study/lab"', 'href="/learn/portfolio"').replace('title="Labs"', 'title="Portfolio"').replace('>Labs<', '>Portfolio<')
    pf = re.sub(r'<svg[\s\S]*?</svg>', '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><path d="m12 10.5 1 2 2.2.3-1.6 1.5.4 2.2-2-1.1-2 1.1.4-2.2-1.6-1.5 2.2-.3z"/></svg>', pf, count=1)
    pet = pf.replace('onClick="{{ v.nav.portfolio.go }}" aria-current="{{ v.nav.portfolio.cur }}"', 'onClick="{{ v.nav.pet.go }}" aria-current="{{ v.nav.pet.cur }}"') \
            .replace('href="/learn/portfolio"', 'href="/learn/pet"').replace('title="Portfolio"', 'title="My pet"').replace('>Portfolio<', '>My pet<')
    pet = re.sub(r'<svg[\s\S]*?</svg>', '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="5.5" cy="10" r="2"/><circle cx="9.5" cy="5.5" r="2"/><circle cx="14.5" cy="5.5" r="2"/><circle cx="18.5" cy="10" r="2"/><path d="M12 12c-3 0-6 3.5-6 6.2C6 20 7.5 21 9 21c1.2 0 2-.6 3-.6s1.8.6 3 .6c1.5 0 3-1 3-2.8C18 15.5 15 12 12 12z"/></svg>', pet, count=1)
    t = t[:b] + pf + pet + t[b:]
    # who is learning
    a, b = elem(t, '>Tobi Adeyemi<', tag='a')
    t = attrs(t, a, ' href="/dashboard" onClick="{{ v.nav.portal.go }}"')
    t = text(t, 'TA', '{{ v.me.ini }}'); t = text(t, 'Tobi Adeyemi', '{{ v.me.name }}'); t = text(t, 'JSS 2 · Builder', '{{ v.me.sub }}')
    # header: search becomes a slot; the bell goes
    a, b = elem(t, 'placeholder="Search lessons and notes"', tag='label')
    cls = re.search(r'class="([^"]*)"', t[a:t.index('>', a)]).group(1)
    t = t[:a] + '<div class="' + cls + '"><dc-import name="Search"></dc-import></div>' + t[b:]
    t = drop(t, 'aria-label="Notifications, 2 new"', 'button')
    # title row
    t = text(t, 'This week', '{{ v.title }}', scope=elem(t, '>This week</h1>', tag='h1'))
    t = text(t, 'Thursday 19 November · 2 lessons before Saturday', '{{ v.sub }}')
    t = act(t, 'Continue lesson', 'v.goCont', cond='v.cont', nth=0, href='#')
    # main: this week's content, or the slot
    k = t.index('<main id="main"'); mk = t.index('>', k) + 1; me_ = close_of(t, k, 'main') - len('</main>')
    t = t[:mk] + '<sc-if value="{{ v.isWeek }}" hint-placeholder-val="{{ true }}">' + t[mk:me_] + '</sc-if>' \
        + '<sc-if value="{{ v.notWeek }}" hint-placeholder-val="{{ false }}"><dc-import name="Main"></dc-import></sc-if>' + t[me_:]
    # KPIs
    for old, new in [('Study streak', 'Study streak'), ('6 days', '{{ v.k.streak }}'), ('Best: 9', '{{ v.k.best }}'),
                     ('Lessons this week', '{{ v.k.lessonsL }}'), ('4 of 6', '{{ v.k.lessons }}'), ('2 to go', '{{ v.k.toGo }}'), ('12 cards', '{{ v.k.review }}'), ('About 10 min', '{{ v.k.reviewMin }}'),
                     ('Time this week', 'XP today'), ('2 h 40 m', '{{ v.k.xp }}'), ('Goal 3 h', '{{ v.k.goal }}')]:
        if old != new: t = text(t, old, new)
    # Up next
    t = text(t, '15 min', '{{ v.next.mins }}'); t = text(t, 'Mathematics · Unit 4', '{{ v.next.where }}')
    t = text(t, 'Simultaneous equations: elimination', '{{ v.next.title }}')
    t = text(t, 'Picks up from Tuesday, where you stopped at example 3.', '{{ v.next.why }}')
    # The second "Continue lesson" is Up next's own button (the first is the header's).
    t = act(t, 'Continue lesson', 'v.next.go', nth=1, href='#')
    t = text(t, 'Continue lesson', '{{ v.next.cta }}', scope=elem(t, 'aria-label="Up next"', 'section'))
    # This week
    t = bind_days(t)
    t = text(t, '4 of 6 lessons done. Two left before Saturday.', '{{ v.weekLine }}')
    t = act(t, 'Timetable', 'v.nav.timetable.go', href='/learn/timetable', tag='a', nth=1)
    # My courses
    t = bind_courses(t, 'Unit 4 of 9', ['English', 'Basic Science', 'Social Studies'])
    t = act(t, 'All courses', 'v.nav.courses.go', href='/learn/courses')
    # This term
    t = t.replace('aria-label="52% Term progress"', 'aria-label="{{ v.term.label }}"', 1)
    t = t.replace('stroke-dashoffset="144.8"', 'stroke-dashoffset="{{ v.term.off }}"', 1)
    t = text(t, '52%', '{{ v.term.pct }}'); t = text(t, 'Week 7 of 13', '{{ v.term.week }}')
    t = text(t, 'Term progress', '{{ v.term.l }}')
    t = text(t, 'This term', '{{ v.term.h }}', scope=elem(t, 'aria-label="This term"', 'section'))
    # Next class
    t = text(t, 'SAT', '{{ v.cls.day }}'); t = text(t, '21', '{{ v.cls.date }}'); t = text(t, 'Coding, Lab 1', '{{ v.cls.title }}')
    t = text(t, 'Egbeda centre · 10:00', '{{ v.cls.where }}')
    # Review
    t = text(t, '12 due', '{{ v.k.reviewDue }}')
    t = text(t, 'Flashcards from lessons you’ve finished. Ten minutes keeps them for good.', '{{ v.rev.text }}')
    t = act(t, 'Start review', 'v.nav.review.go', href='/learn/review')
    t = text(t, 'Start review', '{{ v.rev.cta }}')
    t = act(t, 'Ask the Helper', 'v.nav.helper.go', href='/learn/helper')
    # School
    t = act(t, 'Edit', 'v.nav.plan.go', href='/learn/plan')
    # School: what the member's study plan really holds (no class or exam is recorded on a member).
    sc = elem(t, 'aria-label="School"', 'section')
    t = text(t, 'Class', 'Term', scope=sc); sc = elem(t, 'aria-label="School"', 'section')
    t = text(t, 'Exam', 'This week', scope=sc); sc = elem(t, 'aria-label="School"', 'section')
    t = text(t, 'Focus', 'Focus', scope=sc) if False else t
    t = text(t, 'JSS 2', '{{ v.school.term }}'); t = text(t, 'Common Entrance', '{{ v.school.week }}'); t = text(t, 'Maths, English', '{{ v.school.focus }}')
    t = text(t, 'Edit', 'Open', scope=elem(t, 'aria-label="School"', 'section')) if '>Edit<' in t else t
    # No plan yet: say what a plan is and how to get one, instead of three dashes.
    a, b = elem(t, 'aria-label="School"', 'section'); sec = t[a:b]
    h_end = close_of(sec, sec.index('<div'), 'div')               # the heading row
    rows = sec[h_end:sec.rindex('</section>')]
    note = ('<p style="margin: 0; font-size: 15px; color: #5d5d63; line-height: 1.45">{{ v.school.none }}</p>')
    sec2 = sec[:h_end] + '<sc-if value="{{ v.school.has }}" hint-placeholder-val="{{ true }}">' + rows + '</sc-if>' \
           + '<sc-if value="{{ v.school.empty }}" hint-placeholder-val="{{ false }}">' + note + '</sc-if></section>'
    t = t[:a] + sec2 + t[b:]
    # The left column: the member's pet and their latest verified work, so it is never a short column of nothing.
    a, b = elem(t, 'aria-label="My courses"', 'section')
    t = t[:b] + '<dc-import name="Extra"></dc-import>' + t[b:]
    samples = ['Tobi', 'Simultaneous', 'Egbeda', 'Common Entrance', 'Social Studies', 'Mathematics']
else:
    # header: back to the portal, Learn, streak
    a, b = elem(t, 'aria-label="Back to My NGG"', tag='a')
    t = attrs(t, a, ' href="/dashboard" onClick="{{ v.nav.portal.go }}"')
    hdr_a, hdr_b = elem(t, '>Learn<', tag='header')
    seg = t[hdr_a:hdr_b]
    k = seg.rindex('</svg>') + len('</svg>'); seg2 = seg[:k] + seg[k:].replace('6</span>', '{{ v.k.streakN }}</span>', 1)
    t = t[:hdr_a] + seg2 + t[hdr_b:]
    t = t.replace('<a href="#" aria-label="Back to My NGG"', '<a aria-label="Back to My NGG"', 1)
    # title
    t = text(t, 'This week', '{{ v.title }}', scope=elem(t, '>This week</h1>', tag='h1'))
    t = text(t, '2 lessons before Saturday', '{{ v.sub }}')
    # main: week, or the slot
    k = t.index('<main id="main"'); mk = t.index('>', k) + 1; me_ = close_of(t, k, 'main') - len('</main>')
    body = t[mk:me_]
    h_a, h_b = elem(body, '>{{ v.title }}<', tag='div')
    t = t[:mk] + body[:h_b] + '<sc-if value="{{ v.isWeek }}" hint-placeholder-val="{{ true }}">' + body[h_b:] + '</sc-if>' \
        + '<sc-if value="{{ v.notWeek }}" hint-placeholder-val="{{ false }}"><dc-import name="Main"></dc-import></sc-if>' + t[me_:]
    t = text(t, 'Up next · 15 min', 'Up next · {{ v.next.mins }}')
    t = text(t, 'Simultaneous equations: elimination', '{{ v.next.title }}')
    t = text(t, 'Mathematics · picks up at example 3', '{{ v.next.where }}')
    t = act(t, 'Continue lesson', 'v.next.go', href='#')
    t = text(t, 'Continue lesson', '{{ v.next.cta }}', scope=elem(t, 'aria-label="Up next"', 'section'))
    t = text(t, '4 of 6', '{{ v.k.lessons }}')
    t = bind_days(t)
    # shortcuts
    t = t.replace('</svg></span>Review 12</a>', '</svg></span>Review {{ v.k.reviewN }}</a>', 1)
    for lab, key in [('Review {{ v.k.reviewN }}', 'review'), ('Notes', 'notes'), ('Helper', 'helper'), ('Labs', 'labs')]:
        a, b = elem(t, '</span>' + lab + '</a>', tag='a', start=t.index('aria-label="Shortcuts"'))
        t = attrs(t, a, ' href="' + NAV[{'review': 'Review', 'notes': 'Notes', 'helper': 'Helper', 'labs': 'Labs'}[key]][1] + '" onClick="{{ v.nav.' + key + '.go }}"')
    t = bind_courses(t, '4 of 9', ['English', 'Basic Science'])
    t = act(t, 'All', 'v.nav.courses.go', href='/learn/courses')
    a, b = elem(t, 'aria-label="My courses"', 'section')
    t = t[:b] + '<dc-import name="Extra"></dc-import>' + t[b:]
    # the tab bar
    t = bind_nav(t, None)
    samples = ['Simultaneous', 'Mathematics', 'Basic Science']

bare = re.sub(r'<style[\s\S]*?</style>', '', t)
for s in samples:
    assert s not in bare, 'sample copy left: ' + s
json.dump({"// what": "Learn v2 (" + KIND + "), bound to real data by tools/bind-ln2.py (regenerate; do not edit by hand).",
           src[A:B]: t}, open(OUT, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
print('bound', KIND + ':', len(t), 'chars;', t.count('{{'), 'bindings;', t.count('<sc-for'), 'loops;', t.count('<dc-import'), 'slots')
