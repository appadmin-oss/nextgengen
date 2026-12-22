<?php
/**
 * The national curriculum, as Study Hours uses it (docs/curriculum/STUDY-HOURS.md §10).
 *
 * NERDC publishes the 2025 Basic and Senior Secondary curriculum as free PDFs (lmis.nerdcportals.com.ng). They
 * are read OFFLINE by tools/nerdc/extract.py into api/_lib/seeds/nerdc/: per class and subject, the topics in
 * the document's order, each with its objectives, content and evaluation guide (the teacher's own check
 * questions), and a link to the official PDF. This file reads that index; the server never reads a PDF.
 *
 * What it gives Study Hours:
 *   - the child's CLASS, from their profile and their termly report (promotion included) — school-results.php
 *     records what the report says, the member confirms it, and the profile follows;
 *   - the topics of that class's subjects, in order, and where school probably is in them on a date
 *     (NERDC sets no term or week: this is an estimate, and the child's own choice always wins);
 *   - the KEY TERMS of a topic, which mark a recall or an explanation when no AI is available;
 *   - questions that need no AI: the evaluation guide, and the Labs' own server-marked items for the topics the
 *     Maths, Physics and English Labs teach.
 * Copyright stays with the Federal Ministry of Education and NERDC: the seed is an index used to choose a topic
 * and to ask about it, each subject links its official PDF, and the documents are not republished.
 */

const NERDC_DIR = __DIR__ . '/../seeds/nerdc';
/* Classes, as CLUB_APPLY_CLASSES spells them (the profile's own words). */
const NERDC_CLASS_ORDER = ['Primary 1', 'Primary 2', 'Primary 3', 'Primary 4', 'Primary 5', 'Primary 6',
    'JSS 1', 'JSS 2', 'JSS 3', 'SSS 1', 'SSS 2', 'SSS 3'];
const NERDC_LEFT_SCHOOL = 'Finished secondary school';
/* The school year in Lagos, roughly: [start, end] of each term, as month-day. Ends match RESULTS_TERM_ENDS. */
const NERDC_TERMS = [1 => ['09-08', '12-15'], 2 => ['01-06', '04-10'], 3 => ['04-27', '07-25']];
/* Which Lab teaches which school subject (labs.php). */
const NERDC_SUBJECT_LAB = ['Mathematics' => 'maths', 'Further Mathematics' => 'maths', 'Physics' => 'physics', 'English' => 'english'];
const NERDC_STOP = ['able', 'about', 'after', 'also', 'among', 'apply', 'based', 'basic', 'being', 'between', 'concept', 'concepts',
    'define', 'demonstrate', 'describe', 'different', 'differentiate', 'discuss', 'each', 'everyday', 'example', 'examples',
    'explain', 'from', 'give', 'have', 'identify', 'importance', 'important', 'into', 'learn', 'learners', 'life', 'list',
    'meaning', 'mention', 'more', 'other', 'pupils', 'relate', 'situations', 'skills', 'solve', 'some', 'state', 'students',
    'such', 'their', 'them', 'these', 'they', 'this', 'those', 'through', 'types', 'understand', 'understanding', 'uses', 'using',
    'various', 'ways', 'what', 'when', 'where', 'which', 'while', 'will', 'with', 'within', 'write', 'your', 'knowledge',
    'activities', 'appreciate', 'appreciation', 'simple', 'real', 'relevant', 'show', 'tell', 'should', 'make', 'need', 'needs',
    'given', 'find', 'either', 'involving', 'quantitative', 'aptitude', 'vise-versa', 'vice-versa', 'versa', 'problems', 'problem',
    'correct', 'correctly', 'simple', 'basic', 'good', 'well', 'ability', 'environment', 'every', 'many', 'much', 'very', 'work'];

/* ── The index ──────────────────────────────────────────────────────────── */

function nerdc_index(): array {
    static $ix = null;
    if ($ix === null) $ix = json_decode((string)@file_get_contents(NERDC_DIR . '/index.json'), true) ?: ['classes' => []];
    return $ix;
}
function nerdc_class_data(string $cls): ?array {
    static $c = [];
    if (!array_key_exists($cls, $c)) {
        $f = nerdc_index()['classes'][$cls]['file'] ?? '';
        $c[$cls] = $f !== '' && preg_match('/^[a-z0-9-]+\.json$/', $f) ? (json_decode((string)@file_get_contents(NERDC_DIR . '/' . $f), true) ?: null) : null;
    }
    return $c[$cls];
}
function nerdc_has(string $cls): bool { return isset(nerdc_index()['classes'][$cls]); }
function nerdc_subjects(string $cls): array { return array_keys((array)(nerdc_class_data($cls)['subjects'] ?? [])); }
function nerdc_source(string $cls, string $subj): string { return (string)(nerdc_class_data($cls)['subjects'][$subj]['source'] ?? ''); }
function nerdc_topics(string $cls, string $subj): array { return (array)(nerdc_class_data($cls)['subjects'][$subj]['topics'] ?? []); }
function nerdc_topic(string $cls, string $subj, int $i): ?array { $t = nerdc_topics($cls, $subj); return $i >= 0 && isset($t[$i]) ? $t[$i] : null; }

/* ── Classes ────────────────────────────────────────────────────────────── */

/**
 * A class as people write it → the profile's spelling, or '' when it is not a school class.
 * "JSS1", "JS 1", "Basic 7", "Year 7", "SS2", "S.S.S 2", "Pry 4", "Primary Four", "Class 3", "JSS 1B" (an arm).
 */
function nerdc_class_norm(string $s): string {
    $t = mb_strtolower(trim($s));
    if ($t === '') return '';
    if (str_contains($t, 'finish') || str_contains($t, 'graduat') || str_contains($t, 'left school')) return NERDC_LEFT_SCHOOL;
    $words = ['one' => 1, 'two' => 2, 'three' => 3, 'four' => 4, 'five' => 5, 'six' => 6, 'first' => 1, 'second' => 2, 'third' => 3,
              'i' => 1, 'ii' => 2, 'iii' => 3, 'iv' => 4, 'v' => 5, 'vi' => 6];
    $t = preg_replace_callback('/\b(one|two|three|four|five|six|first|second|third|iii|ii|iv|vi|v|i)\b/', static fn($m) => (string)$words[$m[1]], $t);
    $t = str_replace(['.', '-', '_'], ' ', $t);
    if (!preg_match('/(\d{1,2})/', $t, $m)) return '';
    $n = (int)$m[1];
    if (preg_match('/\b(s\s*s\s*s?|senior|sec\w* school \d)/', $t) && !preg_match('/\bj/', $t)) return $n >= 1 && $n <= 3 ? 'SSS ' . $n : '';
    if (preg_match('/\b(j\s*s\s*s?|junior|js)\b|\bjss|\bjs\d/', $t)) return $n >= 1 && $n <= 3 ? 'JSS ' . $n : '';
    if (preg_match('/\bbasic\b|\byear\b|\bgrade\b/', $t)) {
        if ($n >= 1 && $n <= 6) return 'Primary ' . $n;
        if ($n >= 7 && $n <= 9) return 'JSS ' . ($n - 6);
        if ($n >= 10 && $n <= 12) return 'SSS ' . ($n - 9);
        return '';
    }
    if (preg_match('/\b(pry|pri|primary|class|p)\s*\d|\bprimary\b|\bpry\b/', $t)) return $n >= 1 && $n <= 6 ? 'Primary ' . $n : '';
    return '';
}
/** The class after $cls: JSS 3 → SSS 1, SSS 3 → finished. */
function nerdc_class_next(string $cls): string {
    $i = array_search($cls, NERDC_CLASS_ORDER, true);
    if ($i === false) return '';
    return NERDC_CLASS_ORDER[$i + 1] ?? NERDC_LEFT_SCHOOL;
}

/* ── Subjects ───────────────────────────────────────────────────────────── */

/** A subject as a report card or a child writes it → the curriculum's name for it in that class, or ''. */
function nerdc_subject_norm(string $cls, string $name): string {
    $n = mb_strtolower(trim(preg_replace('/\s+/', ' ', $name)));
    if ($n === '') return '';
    $subs = nerdc_subjects($cls);
    foreach ($subs as $s) if (mb_strtolower($s) === $n) return $s;
    $alias = [
        '/\bfurther (math|maths|mathematics)\b/' => 'Further Mathematics',
        '/\b(math|maths|mathematics|numeracy|arithmetic)\b/' => 'Mathematics',
        '/\benglish|\bliteracy|\bcomprehension|\bgrammar/' => 'English',
        '/\b(basic science|science and technology|basic sci)\b/' => 'Basic Science',
        '/\b(intermediate|integrated) science\b/' => 'Intermediate Science',
        '/\b(social studies|civic|citizenship)\b/' => 'Social and Citizenship Studies',
        '/\bhistory\b/' => 'Nigerian History',
        '/\b(computer|ict|digital|coding|information technology)\b/' => 'Digital Technologies',
        '/\b(business|commerce|book ?keeping)\b/' => 'Business Studies',
        '/\b(phe|physical (and|&) health|physical education|p\.?h\.?e)\b/' => 'Physical and Health Education',
        '/\b(cca|creative arts|cultural|fine art|music)\b/' => 'Cultural and Creative Arts',
        '/\b(crs|crk|christian)\b/' => 'Christian Religious Studies',
        '/\b(irs|irk|islamic)\b/' => 'Islamic Studies',
        '/\b(pvs|pre-?vocational|home economics|agric)\b/' => 'Pre-vocational Studies',
        '/\bphysics\b/' => 'Physics', '/\bchemistry\b/' => 'Chemistry', '/\bbiology\b/' => 'Biology',
        '/\bagricultur/' => 'Agriculture', '/\bgeograph/' => 'Geography', '/\bgovernment\b/' => 'Government',
        '/\b(technical drawing|tech drawing)\b/' => 'Technical Drawing',
    ];
    foreach ($alias as $rx => $to) if (preg_match($rx, $n)) {
        if (in_array($to, $subs, true)) return $to;
        // The same idea under its name in this class: Citizenship and Heritage in SSS, Agriculture in SSS, …
        if ($to === 'Social and Citizenship Studies' && in_array('Citizenship and Heritage Studies', $subs, true)) return 'Citizenship and Heritage Studies';
        if ($to === 'Pre-vocational Studies' && in_array('Agriculture', $subs, true) && str_contains($n, 'agric')) return 'Agriculture';
        if ($to === 'Basic Science' && in_array('Intermediate Science', $subs, true)) return 'Intermediate Science';
        if ($to === 'Intermediate Science' && in_array('Basic Science', $subs, true)) return 'Basic Science';
        return '';
    }
    return '';
}

/* ── Where school is ────────────────────────────────────────────────────── */

/**
 * The term on a date: {term 1–3, frac 0–1 through it, holiday bool}. In a holiday the NEXT term is returned
 * at frac 0, because a holiday is for reading ahead.
 */
function nerdc_term_on(string $date): array {
    $y = (int)substr($date, 0, 4); $md = substr($date, 5, 5);
    $span = static function (int $term, int $yr) {
        [$a, $b] = NERDC_TERMS[$term];
        $sy = $term === 1 ? $yr : $yr + 1;           // term 1 starts in the autumn of the school year $yr
        return [strtotime("$sy-$a"), strtotime(($term === 1 ? $yr : $yr + 1) . "-$b")];
    };
    $schoolYear = $md >= NERDC_TERMS[1][0] ? $y : $y - 1;
    $ts = strtotime($date);
    foreach ([1, 2, 3] as $t) {
        [$a, $b] = $span($t, $schoolYear);
        if ($ts < $a) return ['term' => $t, 'frac' => 0.0, 'holiday' => true];
        if ($ts <= $b) return ['term' => $t, 'frac' => max(0.0, min(1.0, ($ts - $a) / max(1, $b - $a))), 'holiday' => false];
    }
    return ['term' => 1, 'frac' => 0.0, 'holiday' => true, 'newYear' => true];   // after the third term: next school year
}
/** Which topic school is probably on, of $n in the year: the topics are spread evenly over the three terms. */
function nerdc_topic_estimate(int $n, string $date): int {
    if ($n <= 0) return -1;
    $p = nerdc_term_on($date);
    return max(0, min($n - 1, (int)floor($n * (($p['term'] - 1) + $p['frac']) / 3)));
}

/* ── Key terms: the marker when there is no AI ──────────────────────────── */

function nerdc_stem(string $w): string {
    $w = mb_strtolower($w);
    foreach (['ies' => 'y', 'ing' => '', 'ed' => '', 'es' => '', 's' => ''] as $suf => $rep)
        if (mb_strlen($w) > mb_strlen($suf) + 3 && str_ends_with($w, $suf)) return mb_substr($w, 0, -mb_strlen($suf)) . $rep;
    return $w;
}
/** The words that carry a topic, weighted: its title counts three times, objectives and content once. */
function nerdc_key_terms(array $tp, int $max = 16): array {
    $stop = array_flip(NERDC_STOP); $w = [];
    $add = static function (string $s, int $weight) use (&$w, $stop) {
        preg_match_all('/[\p{L}][\p{L}\-]{3,}/u', mb_strtolower($s), $m);
        foreach ($m[0] as $x) { if (isset($stop[$x])) continue; $k = nerdc_stem($x); $w[$k] = ($w[$k] ?? 0) + $weight; }
    };
    $add((string)($tp['topic'] ?? ''), 3);
    foreach (array_merge((array)($tp['objectives'] ?? []), (array)($tp['content'] ?? [])) as $s) $add((string)$s, 1);
    arsort($w);
    return array_slice(array_keys($w), 0, $max);
}
/** How many of $terms a piece of writing uses, and which content lines it never touched. */
function nerdc_coverage(array $tp, string $text, ?array $terms = null): array {
    $terms = $terms ?? nerdc_key_terms($tp);
    preg_match_all('/[\p{L}][\p{L}\-]{2,}/u', mb_strtolower($text), $m);
    $have = []; foreach ($m[0] as $x) $have[nerdc_stem($x)] = true;
    $hit = array_values(array_filter($terms, static fn($t) => isset($have[$t])));
    // A content line is missed when none of ITS own words (not the title's, which every line repeats) came up.
    $title = nerdc_key_terms(['topic' => (string)($tp['topic'] ?? '')], 8);
    $missed = [];
    foreach ((array)($tp['content'] ?? []) as $line) {
        $lt = array_diff(nerdc_key_terms(['topic' => '', 'content' => [$line]], 6), $title);
        if ($lt && !array_intersect($lt, array_keys($have))) $missed[] = (string)$line;
    }
    return ['hit' => $hit, 'of' => count($terms), 'missed' => array_slice($missed, 0, 4)];
}

/* ── Questions without AI ──────────────────────────────────────────────── */

/**
 * The evaluation guide as questions: each line is what a teacher checks ("count, read and write large numbers"),
 * turned into a task the child answers in writing. Marked by key terms (sh_mark_guide) or, with AI, by meaning.
 */
function nerdc_guide_items(array $tp, string $subject, int $n, int $seed): array {
    $lines = array_values(array_filter((array)($tp['evaluate'] ?? []), static fn($l) => mb_strlen((string)$l) >= 8));
    // A classroom activity ("create a campaign with posters", "visit a farm") is not something to answer by typing.
    $askable = static fn($l) => mb_strlen((string)$l) >= 8
        && !preg_match('/^(students\s+to\s+)?(create|design|produce|organi[sz]e|draw|construct|build|visit|dramati[sz]e|role.?play|carry out|prepare|make|collect|conduct|sing|perform|demonstrate|participate|plant|model|record|sketch|paint|mould|weave|dance|play|act|observe|watch|listen)\b/i', trim((string)$l));
    $lines = array_values(array_filter($lines, $askable));
    if (!$lines) $lines = array_values(array_filter((array)($tp['objectives'] ?? []), $askable));
    if (!$lines) return [];
    $out = [];
    for ($k = 0; $k < min($n, count($lines)); $k++) {
        $line = (string)$lines[($seed + $k) % count($lines)];
        $task = rtrim(preg_replace('/^(students|pupils|learners)\s+to\s+/i', '', $line), ' ;.,');
        $task = mb_strtoupper(mb_substr($task, 0, 1)) . mb_substr($task, 1);
        $out[] = ['kind' => 'guide', 'subject' => $subject, 'topic' => (string)$tp['topic'], 'guide' => $line,
            'prompt' => $task . '. Answer from memory, in full sentences, with an example of your own.',
            'hint' => 'This is one of the things your teacher checks on this topic.', 'min' => 10];
    }
    return $out;
}

/* Hand-checked matches (NGG-AHEAD-OF-SCHOOL.md §5), where shared words mislead: the topic title, as a pattern. */
const NERDC_LAB_FIX = [
    'maths' => [
        '/^fractions$|of fractions/i' => ['MC-025', 'MC-026', 'MC-027'],
        '/^addition and subtraction$/i' => ['MC-011', 'MC-012'],
        '/^approximation$/i' => ['MC-035', 'MC-036'],
        '/counting in twos/i' => ['MC-110'],
        '/use of symbols/i' => ['MC-041', 'MC-042'],
        '/^plane (shapes|figures)/i' => ['MC-075', 'MC-081'],
        '/three.dimensional/i' => ['MC-090', 'MC-085'],
        '/^construction/i' => ['MC-080'],
        '/^angles$/i' => ['MC-072', 'MC-073'],
        '/^(needs? for )?statistics|data (representation|presentation)/i' => ['MC-117', 'MC-092'],
        '/highest common factor|\bhcf\b/i' => ['MC-019', 'MC-020'],
        '/lowest common multiple|\blcm\b/i' => ['MC-019', 'MC-020'],
    ],
    'physics' => [
        '/fluids/i' => ['PH-015', 'PH-039'],
        '/particulate nature/i' => ['PH-007'],
    ],
];
/** The highest Maths Lab topic number that suits a class: the Lab climbs from counting (1) to proof (200). */
function nerdc_lab_cap(string $lab, string $cls): int {
    $r = array_search($cls, NERDC_CLASS_ORDER, true);
    if ($lab !== 'maths' || $r === false) return PHP_INT_MAX;
    return 20 + (int)$r * 16;          // Primary 1 → 20, JSS 1 → 116 (binary is MC-110), SSS 1 → 164
}

/** Lab topics that teach a NERDC topic: by shared key words, the title weighted; at most $k. */
function nerdc_lab_comps(string $cls, string $subj, int $i, int $k = 3): array {
    $lab = NERDC_SUBJECT_LAB[$subj] ?? null;
    $tp = nerdc_topic($cls, $subj, $i);
    if (!$lab || !$tp || !function_exists('mlb_competencies')) return [];
    static $memo = [];
    $key = "$cls|$subj|$i";
    if (isset($memo[$key])) return $memo[$key];
    foreach (NERDC_LAB_FIX[$lab] ?? [] as $rx => $ids) if (preg_match($rx, trim((string)$tp['topic'])))
        return $memo[$key] = array_values(array_filter($ids, static fn($id) => mlb_comp($id) !== null));
    $cap = nerdc_lab_cap($lab, $cls);
    static $idx = [];
    if (!isset($idx[$lab])) {
        $docs = []; $df = [];
        foreach (mlb_competencies($lab) as $id => $c) {
            $terms = array_unique(nerdc_key_terms(['topic' => (string)$c['title']], 12));
            $docs[$id] = $terms; foreach ($terms as $t) $df[$t] = ($df[$t] ?? 0) + 1;
        }
        $idx[$lab] = [$docs, $df, max(1, count($docs))];
    }
    [$docs, $df, $N] = $idx[$lab];
    $want = []; $titleTerms = nerdc_key_terms(['topic' => (string)$tp['topic']], 8);
    foreach ($titleTerms as $t) $want[$t] = 3;
    foreach (nerdc_key_terms(['topic' => '', 'content' => (array)$tp['content']], 10) as $t) $want[$t] = ($want[$t] ?? 0) + 1;
    $score = [];
    foreach ($docs as $id => $terms) {
        if ((int)substr($id, 3) > $cap || !array_intersect($terms, $titleTerms)) continue;   // too advanced, or no title word shared
        $s = 0.0;
        foreach ($terms as $t) if (isset($want[$t])) $s += $want[$t] * log(1 + $N / $df[$t]);
        if ($s > 0) $score[$id] = $s;
    }
    arsort($score);
    $top = array_slice($score, 0, $k, true);
    $best = $top ? reset($top) : 0;
    // A topic is a match when it shares a title word, not just one content word with everything else.
    $out = array_keys(array_filter($top, static fn($s) => $s >= max(3.0, $best * 0.5)));
    return $memo[$key] = $out;
}
/** Server-marked Lab questions for a NERDC topic: typed kinds and multiple choice, never one needing a picture. */
function nerdc_lab_items(string $cls, string $subj, int $i, int $n, int $seed): array {
    $comps = nerdc_lab_comps($cls, $subj, $i);
    if (!$comps || !function_exists('mlb_item')) return [];
    $tp = nerdc_topic($cls, $subj, $i);
    $out = [];
    for ($k = 0; $k < $n * 4 && count($out) < $n; $k++) {
        $comp = $comps[$k % count($comps)];
        $it = mlb_item($comp, $seed + $k, $seed * 31 + $k);
        if (!$it || !empty($it['diagram']) || !empty($it['image']) || !in_array($it['kind'] ?? '', ['num', 'frac', 'text', 'mcq'], true)) continue;
        if (preg_match('/\b(picture|diagram|graph below|figure|shown)\b/i', (string)($it['stem'] ?? ''))) continue;
        $out[] = ['kind' => 'lab', 'subject' => $subj, 'topic' => (string)$tp['topic'], 'comp' => $comp, 'lab' => $it,
            'prompt' => (string)$it['stem'], 'options' => $it['kind'] === 'mcq' ? array_values((array)$it['options']) : [],
            'type' => in_array($it['kind'], ['num', 'frac'], true) ? 'number' : 'text', 'why' => ''];
    }
    return $out;
}
