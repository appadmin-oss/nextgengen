#!/usr/bin/env python3
"""
NERDC 2025 curriculum → api/_lib/seeds/nerdc/ (index.json + one file per class)  (Study Hours, docs/curriculum/STUDY-HOURS.md §10)

Run OFFLINE, by a maintainer, never on the server (the host has no Python and must never read a PDF):

    python3 -I tools/nerdc/extract.py <dir-of-pdfs> api/_lib/seeds/nerdc

<dir-of-pdfs> holds the files as the NERDC LMIS portal serves them, named <level>_<n>.pdf
(e.g. jss_1_2.pdf = https://lmis.nerdcportals.com.ng/jss_1/necurrdc/2.pdf). Fetch them with tools/nerdc/fetch.sh.

Every curriculum page is one ruled table: Theme / Learning outcome / Focal competency rows, then
TOPICS | PERFORMANCE OBJECTIVES | CONTENT | KEY COMPETENCIES | ACTIVITIES | RESOURCES | EVALUATION GUIDE.
We keep, per topic and in the document's order: the theme, the topic, the objectives, the content and the
evaluation guide (the teacher's own check questions). Activities and resources are not kept.

What is stored is an index of a public government curriculum, used to choose a child's topic and to write
recall prompts, with the official PDF linked from every topic. The documents are not republished.
"""
import json, re, sys, os
import pdfplumber

LEVELS = {'pry_1': 'Primary 1', 'pry_2': 'Primary 2', 'pry_3': 'Primary 3', 'pry_4': 'Primary 4', 'pry_5': 'Primary 5',
          'pry_6': 'Primary 6', 'jss_1': 'JSS 1', 'jss_2': 'JSS 2', 'jss_3': 'JSS 3', 'sss_1': 'SSS 1', 'sss_2': 'SSS 2', 'sss_3': 'SSS 3'}
# Subject names as they open the document → the name a child sees. Languages taught in their own script are
# skipped: their evaluation guides are not English prompts a child can be asked in this app.
SUBJECTS = [
    (r'ENGLISH (STUDIES|LANGUAGE)', 'English'), (r'\bMATHEMATICS\b', 'Mathematics'), (r'BASIC SCIENCE', 'Basic Science'),
    (r'INTERMEDIATE SCIENCE', 'Intermediate Science'), (r'SOCIAL AND CITIZENSHIP', 'Social and Citizenship Studies'),
    (r'CITIZENSHIP AND HERITAGE', 'Citizenship and Heritage Studies'), (r'NIGERIAN HISTORY', 'Nigerian History'),
    (r'DIGITAL TECHNOLOG', 'Digital Technologies'), (r'BUSINESS STUDIES', 'Business Studies'),
    (r'BASIC TECHNOLOGY', 'Basic Technology'), (r'PHYSICAL AND HEALTH', 'Physical and Health Education'),
    (r'CULTURAL AND CREATIVE', 'Cultural and Creative Arts'), (r'CHRISTIAN RELIGIOUS', 'Christian Religious Studies'),
    (r'ISLAMIC (RELIGIOUS )?STUDIES', 'Islamic Studies'), (r'PRE-?VOCATIONAL', 'Pre-vocational Studies'),
    (r'\bPHYSICS\b', 'Physics'), (r'\bCHEMISTRY\b', 'Chemistry'), (r'\bBIOLOGY\b', 'Biology'),
    (r'AGRICULTURAL SCIENCE|\bAGRICULTURE\b', 'Agriculture'), (r'\bECONOMICS\b', 'Economics'), (r'\bGEOGRAPHY\b', 'Geography'),
    (r'LITERATURE IN ENGLISH', 'Literature in English'), (r'FURTHER MATHEMATICS', 'Further Mathematics'),
    (r'FINANCIAL ACCOUNTING', 'Financial Accounting'), (r'\bGOVERNMENT\b', 'Government'), (r'\bCOMMERCE\b', 'Commerce'),
    (r'TECHNICAL DRAWING', 'Technical Drawing'), (r'HOME ECONOMICS|HOME MANAGEMENT', 'Home Economics'),
]
SKIP = re.compile(r'\b(HAUSA|IGBO|YORUBA|ARABIC|FRENCH)\b')

def clean(s):
    s = (s or '').replace('\u00ad', '').replace('ﬁ', 'fi').replace('ﬂ', 'fl').replace('ﬀ', 'ff').replace('–', '-')
    s = re.sub(r'-\n(?=[a-z])', '', s)                 # a word broken across lines
    s = re.sub(r'\s+', ' ', s).strip()
    s = re.sub(r'(?<![A-Za-z])([b-hj-z]) (?=[a-z]{2,})', r'\1', s)   # "c ount" → "count" (PDF spacing artefact); never "a", "i"
    s = re.sub(r'\b([A-Z]) (?=[A-Z]{2,}\b)', r'\1', s)
    return s

def items(cell):
    """A cell's numbered list as a list of strings; an unnumbered cell is one item. Lead-ins are dropped."""
    t = clean(cell)
    if not t: return []
    t = re.sub(r'^(Students|Pupils|Learners)( should be able)?( to)?\s*:?\s*', '', t, flags=re.I)
    t = re.sub(r'^(Knowledge|Skills)\s*:?\s*', '', t)
    parts = re.split(r'(?:^|\s)(?:\d{1,2})\s*\.\s+|\s*•\s*', t)
    out = []
    for p in parts:
        p = re.sub(r'\b(Skills|Knowledge)\s*:?\s*$', '', p).strip(' ;,.:')
        p = re.sub(r'^(Skills|Knowledge)\s+', '', p)
        if len(p) >= 3 and not re.fullmatch(r'(Students|Pupils|Learners)( to)?', p, re.I): out.append(p[:240])
    return out

def subject_of(path):
    with pdfplumber.open(path) as pdf:
        head = ' '.join((pg.extract_text() or '') for pg in pdf.pages[:3]).upper()
    if SKIP.search(head[:600]): return None
    best = None
    for rx, name in SUBJECTS:
        m = re.search(rx, head)
        if m and (best is None or m.start() < best[0]): best = (m.start(), name)
    return best[1] if best else None

def col_map(header):
    m = {}
    for i, c in enumerate(header):
        u = re.sub(r'\s+', '', (c or '').upper())
        if 'TOPIC' in u and 'topic' not in m: m['topic'] = i
        elif 'PERFORMANCE' in u or u.startswith('OBJECTIVE'): m['obj'] = i
        elif u.startswith('CONTENT'): m['content'] = i
        elif 'EVALUATION' in u: m['eval'] = i
    return m if {'topic', 'eval'} <= m.keys() else None

def extract(path):
    topics, cur, theme = [], None, ''
    with pdfplumber.open(path) as pdf:
        for pg in pdf.pages:
            for tb in pg.extract_tables():
                cols = None
                for row in tb:
                    first = clean(row[0] if row else '')
                    if first.lower().startswith('theme'):
                        theme = re.sub(r'^theme\s*:?\s*', '', first, flags=re.I)
                        theme = re.sub(r'\s*(PRIMARY|JUNIOR SECONDARY|SENIOR SECONDARY|JSS|SSS|BASIC)\s*\d.*$', '', theme, flags=re.I).strip()
                        continue
                    if cols is None:
                        cols = col_map(row)
                        continue
                    get = lambda k: row[cols[k]] if k in cols and cols[k] < len(row) else ''
                    name = clean(get('topic'))
                    name = re.sub(r'\(\s*cont[a-z.]*\s*\)', '', name, flags=re.I).strip(' .')
                    if name and (cur is None or name.lower() != cur['topic'].lower()) and len(name) <= 120:
                        same = next((t for t in topics if t['topic'].lower() == name.lower()), None)
                        cur = same or {'theme': theme.title() if theme.isupper() else theme, 'topic': name, 'objectives': [], 'content': [], 'evaluate': []}
                        if not same: topics.append(cur)
                    if cur is None: continue
                    cur['objectives'] += items(get('obj'))
                    cur['content'] += items(get('content'))
                    cur['evaluate'] += items(get('eval'))
    out = []
    for t in topics:
        for k in ('objectives', 'content', 'evaluate'):
            seen, keep = set(), []
            for x in t[k]:
                if x.lower() not in seen: seen.add(x.lower()); keep.append(x)
            t[k] = keep[:12]
        if t['evaluate'] or t['objectives']: out.append(t)
    return out

def main(src, dst):
    data = {'edition': 'NERDC 2025 Basic and Senior Secondary Education Curriculum', 'portal': 'https://lmis.nerdcportals.com.ng',
            'note': 'An index of the public curriculum: topics in order, objectives, content and the evaluation guide. Each subject links its official PDF.',
            'classes': {}}
    files = sorted(f for f in os.listdir(src) if re.fullmatch(r'[a-z]+_\d_\d+\.pdf', f))
    for f in files:
        lv, n = re.fullmatch(r'([a-z]+_\d)_(\d+)\.pdf', f).groups()
        if lv not in LEVELS: continue
        path = os.path.join(src, f)
        subj = subject_of(path)
        if not subj: print('skip', f); continue
        tps = extract(path)
        if len(tps) < 3: print('too few topics', f, subj, len(tps)); continue
        cls = data['classes'].setdefault(LEVELS[lv], {})
        if subj in cls: print('duplicate', f, subj); continue
        cls[subj] = {'source': f'https://lmis.nerdcportals.com.ng/{lv}/necurrdc/{n}.pdf', 'topics': tps}
        print(f'{f}: {LEVELS[lv]} · {subj} · {len(tps)} topics')
    write(data, dst)

def write(data, dst):
    """dst is a directory: one file per class (the server reads one class at a time), plus index.json."""
    repair(data)
    os.makedirs(dst, exist_ok=True)
    index = {k: v for k, v in data.items() if k != 'classes'}
    index['classes'] = {}
    for cls, subjects in data['classes'].items():
        slug = re.sub(r'[^a-z0-9]+', '-', cls.lower()).strip('-')
        with open(os.path.join(dst, slug + '.json'), 'w', encoding='utf-8') as fh:
            json.dump({'class': cls, 'subjects': subjects}, fh, ensure_ascii=False, separators=(',', ':'))
        index['classes'][cls] = {'file': slug + '.json', 'subjects': {s: len(v['topics']) for s, v in subjects.items()}}
    with open(os.path.join(dst, 'index.json'), 'w', encoding='utf-8') as fh:
        json.dump(index, fh, ensure_ascii=False, indent=1)

def repair(data):
    """The PDFs' text layer splits words ("Simplificati on", "nu mbers"). Two fragments are joined when the joined
    word occurs whole somewhere in the curriculum and at least one fragment is not a word on its own there."""
    vocab = {}
    def walk(f):
        for cls in data['classes'].values():
            for subj in cls.values():
                for tp in subj['topics']:
                    for k in ('theme', 'topic'):
                        tp[k] = f(tp[k])
                    for k in ('objectives', 'content', 'evaluate'):
                        tp[k] = [f(x) for x in tp[k]]
    def count(s):
        for w in re.findall(r'[A-Za-z]+', s): vocab[w.lower()] = vocab.get(w.lower(), 0) + 1
        return s
    walk(count)
    SHORT = {'a', 'an', 'as', 'at', 'be', 'by', 'do', 'go', 'he', 'if', 'in', 'is', 'it', 'me', 'my', 'no', 'of', 'on',
             'or', 'so', 'to', 'up', 'us', 'we', 'the', 'and', 'for', 'its', 'are', 'can', 'not', 'one', 'two'}
    def real(x, n): return x.lower() in SHORT or (len(x) > 2 and n >= 20)
    def fix(s):
        # Token by token, so "Multiplication of nu mbers" is seen as the pair (nu, mbers), not (of, nu).
        toks = s.split(' ')
        out = []
        for w in toks:
            if out:
                prev = out[-1]
                a = re.sub(r'^\W+', '', prev).split('-')[-1]; b = re.sub(r'\W+$', '', w)
                if prev.endswith('-') and b[:1].isalpha():          # "Non- Renewable" → "Non-Renewable"
                    out[-1] = prev + w; continue
                if a and b and a.isalpha() and b.isalpha() and b[0].islower() and len(a) <= 12 and len(b) <= 12:
                    va, vb, vw = vocab.get(a.lower(), 0), vocab.get(b.lower(), 0), vocab.get((a + b).lower(), 0)
                    # Two real words stay apart ("in to", "some times"); a fragment ("nu", "ving", "al") joins a word
                    # the curriculum uses at least as often as the fragment appears on its own.
                    if vw >= 2 and vw >= min(va, vb) and not (real(a, va) and real(b, vb)):
                        out[-1] = prev + w
                        continue
            out.append(w)
        return ' '.join(out)
    walk(fix)
    # Undo a hyphen lost at a line break ("subjectverb" where the curriculum elsewhere prints "subject-verb").
    hyph = {}
    def count_h(s):
        for w in re.findall(r'[A-Za-z]+-[A-Za-z]+', s): hyph[w.lower().replace('-', '')] = w.lower()
        return s
    walk(count_h)
    def unglue(s):
        def one(m):
            w = m.group(0); lw = w.lower()
            if lw in hyph:
                h = hyph[lw]; i = h.index('-')
                return w[:i] + '-' + w[i:]
            return w
        return re.sub(r'[A-Za-z]+', one, s)
    walk(unglue)
    # Lead-ins that the numbered split left behind are not prompts.
    for cls in data['classes'].values():
        for subj in cls.values():
            for tp in subj['topics']:
                tp['evaluate'] = [x for x in tp['evaluate'] if not re.fullmatch(r'(students|pupils|learners)( should)?( be able)?( to)?', x.strip().lower())]

if __name__ == '__main__':
    # A .json first argument is an earlier full extraction: repair and split it again without re-reading PDFs.
    if sys.argv[1].endswith('.json'):
        write(json.load(open(sys.argv[1], encoding='utf-8')), sys.argv[2])
    else:
        main(sys.argv[1], sys.argv[2])
