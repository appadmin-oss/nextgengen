<?php
/* ============================================================================
   The school clock: where the child's OWN school is — its term dates and its
   scheme of work — entered by the child (owner, 22 Dec 2026: "the kids do").

   Study Hours (study-hours.php) and the curriculum screen ask one question of
   this file: for this child, this class and this subject, which national-
   curriculum topic is school on this week? The answer, best first:

     1. a SCHEME OF WORK for this term: the child's own, else the one the
        children at their school entered — week of the term → NERDC topic;
     2. what CLASSMATES at the same school and class picked this week;
     3. the point in the term, from the school's TERM DATES (the child's own,
        else the most common among children at the school, else Lagos's
        typical dates).

   Each answer says where it came from, so the screen never presents a guess
   as a fact. A child's own entry always wins for themselves; nobody can edit
   another child's entry, and nothing here is shown with a name.

   A scheme of work is pasted or typed (one line per week). With the AI it is
   matched to the class's NERDC topics by meaning; without it, by key terms
   (nerdc.php). Either way the child sees the match, corrects any week, and
   saves — the match is a proposal, never stored unseen.

   Tables (migration 259): study_school_terms, study_school_scheme.
   ========================================================================== */

const SCL_TERM_MIN_DAYS = 35;     // a term shorter than five weeks is a typo
const SCL_TERM_MAX_DAYS = 120;    // and one longer than about seventeen weeks is too
const SCL_SCHEME_MAX_WEEKS = 16;
const SCL_SCHEME_TEXT_MAX = 6000;

/** The key the children at one school share: the directory's name key of the member's school. */
function scl_school_key(array $m): string {
    $s = trim((string)($m['school'] ?? ''));
    return $s === '' || !function_exists('school_key') ? '' : mb_substr(school_key($s), 0, 180);
}

/** The school year a date belongs to (the year it started in September). */
function scl_school_year(string $date): int {
    $y = (int)substr($date, 0, 4);
    return substr($date, 5, 5) >= NERDC_TERMS[1][0] ? $y : $y - 1;
}

/** Lagos's typical dates for a term of a school year. */
function scl_typical(int $sy, int $n): array {
    [$a, $b] = NERDC_TERMS[$n];
    $yr = $n === 1 ? $sy : $sy + 1;
    return ['startsOn' => "$yr-$a", 'endsOn' => "$yr-$b"];
}

/**
 * One term's dates for this child: {yearTerm, term, startsOn, endsOn, source 'mine'|'school'|'typical', agree}.
 * 'school' is the most common pair the OTHER children at the school entered (agree = how many).
 */
function scl_term_dates(array $m, int $sy, int $n): array {
    $key = results_term_key($sy, $n);
    $mine = db_row('SELECT startsOn, endsOn FROM study_school_terms WHERE memberId = ? AND yearTerm = ? LIMIT 1', [(string)$m['memberId'], $key]);
    if ($mine) return ['yearTerm' => $key, 'term' => $n, 'startsOn' => (string)$mine['startsOn'], 'endsOn' => (string)$mine['endsOn'], 'source' => 'mine', 'agree' => 1];
    $sk = scl_school_key($m);
    if ($sk !== '') {
        $r = db_row('SELECT startsOn, endsOn, COUNT(*) c FROM study_school_terms WHERE schoolKey = ? AND yearTerm = ? AND memberId != ?
                     GROUP BY startsOn, endsOn ORDER BY c DESC, startsOn LIMIT 1', [$sk, $key, (string)$m['memberId']]);
        if ($r) return ['yearTerm' => $key, 'term' => $n, 'startsOn' => (string)$r['startsOn'], 'endsOn' => (string)$r['endsOn'], 'source' => 'school', 'agree' => (int)$r['c']];
    }
    return ['yearTerm' => $key, 'term' => $n, 'source' => 'typical', 'agree' => 0] + scl_typical($sy, $n);
}

/**
 * Where the child's school is on $date: {yearTerm, term, week (1-based), weeks, frac, holiday, source, startsOn,
 * endsOn}. In a holiday it points at the NEXT term, week 1, frac 0 — what the child reads ahead for.
 */
function scl_position(array $m, string $date): array {
    $sy = scl_school_year($date);
    $ts = strtotime($date . 'T12:00:00Z');
    foreach ([[$sy, 1], [$sy, 2], [$sy, 3], [$sy + 1, 1]] as [$y, $n]) {
        $d = scl_term_dates($m, $y, $n);
        $a = strtotime($d['startsOn'] . 'T00:00:00Z'); $b = strtotime($d['endsOn'] . 'T23:59:59Z');
        $weeks = max(1, (int)ceil(($b - $a) / (7 * 86400)));
        if ($ts < $a) return $d + ['week' => 1, 'weeks' => $weeks, 'frac' => 0.0, 'holiday' => true];
        if ($ts <= $b) return $d + ['week' => min($weeks, 1 + intdiv($ts - $a, 7 * 86400)), 'weeks' => $weeks,
            'frac' => max(0.0, min(1.0, ($ts - $a) / max(1, $b - $a))), 'holiday' => false];
    }
    $d = scl_term_dates($m, $sy + 1, 1);
    return $d + ['week' => 1, 'weeks' => 13, 'frac' => 0.0, 'holiday' => true];
}

/** A subject's scheme for a term: [week => ['ref', 'line']], the child's own or else their school's. */
function scl_scheme(array $m, string $cls, string $subject, string $yearTerm): array {
    $rows = db_all('SELECT week, ref, line FROM study_school_scheme WHERE memberId = ? AND cls = ? AND subject = ? AND yearTerm = ? ORDER BY week',
        [(string)$m['memberId'], $cls, $subject, $yearTerm]);
    $source = 'mine';
    if (!$rows && ($sk = scl_school_key($m)) !== '') {
        // The school's: for each week, the topic most children entered (ties: the earliest entered).
        $all = db_all('SELECT week, ref, line, COUNT(*) c, MIN(id) first FROM study_school_scheme WHERE schoolKey = ? AND cls = ? AND subject = ? AND yearTerm = ? AND memberId != ?
                       GROUP BY week, ref ORDER BY week, c DESC, first', [$sk, $cls, $subject, $yearTerm, (string)$m['memberId']]);
        $seen = [];
        foreach ($all as $r) if (!isset($seen[(int)$r['week']])) { $seen[(int)$r['week']] = true; $rows[] = $r; }
        $source = 'school';
    }
    $out = [];
    foreach ($rows as $r) $out[(int)$r['week']] = ['ref' => (int)$r['ref'], 'line' => (string)$r['line']];
    return $out ? ['source' => $source, 'weeks' => $out] : ['source' => '', 'weeks' => []];
}

/** What the other children at the same school and class picked for a subject this week (or last): the most common. */
function scl_classmates(array $m, string $cls, string $subject, string $weekOf): ?array {
    $sk = scl_school_key($m);
    if ($sk === '') return null;
    $prev = gmdate('Y-m-d', strtotime($weekOf . 'T12:00:00Z') - 7 * 86400);
    // The school KEY is computed, not stored on members, so it is compared here, over one bounded read.
    $ids = db_all("SELECT t.ref, t.weekOf, mm.school FROM study_hours_topics t JOIN members mm ON mm.memberId = t.memberId
                   WHERE t.cls = ? AND t.subject = ? AND t.ref >= 0 AND t.weekOf IN (?, ?) AND t.memberId != ? LIMIT 500",
        [$cls, $subject, $weekOf, $prev, (string)$m['memberId']]);
    $count = [];
    foreach ($ids as $r) {
        if (school_key((string)$r['school']) !== $sk) continue;
        $k = (string)$r['weekOf'] . '|' . (int)$r['ref'];
        $count[$k] = ($count[$k] ?? 0) + 1;
    }
    if (!$count) return null;
    uksort($count, static function ($a, $b) use ($count) { return strcmp(explode('|', $b)[0], explode('|', $a)[0]) ?: $count[$b] <=> $count[$a]; });
    $k = array_key_first($count);
    [$w, $ref] = explode('|', $k);
    return ['ref' => (int)$ref + ($w === $weekOf ? 0 : 1), 'n' => $count[$k], 'lastWeek' => $w !== $weekOf];
}

/**
 * Which topic school is on for this child, class and subject on $date: {ref, source, label}. Source is 'scheme'
 * (the child's own), 'school-scheme', 'classmates' or 'term' (the point in the term, from their dates).
 */
function scl_where(array $m, string $cls, string $subject, int $n, string $date, ?array $pos = null): array {
    if ($n <= 0) return ['ref' => -1, 'source' => '', 'label' => ''];
    $pos ??= scl_position($m, $date);
    $sc = scl_scheme($m, $cls, $subject, (string)$pos['yearTerm']);
    if ($sc['weeks']) {
        $at = null;
        foreach ($sc['weeks'] as $w => $e) if ($w <= (int)$pos['week']) $at = $e;
        $at ??= reset($sc['weeks']);
        return ['ref' => max(0, min($n - 1, (int)$at['ref'])), 'source' => $sc['source'] === 'mine' ? 'scheme' : 'school-scheme',
                'label' => ($sc['source'] === 'mine' ? 'Your scheme of work' : 'Your school\'s scheme of work') . ', week ' . (int)$pos['week']];
    }
    if (function_exists('sh_week_start') && ($cm = scl_classmates($m, $cls, $subject, sh_week_start($date))))
        return ['ref' => max(0, min($n - 1, $cm['ref'])), 'source' => 'classmates',
                'label' => $cm['n'] . ($cm['n'] === 1 ? ' classmate' : ' classmates') . ' at your school ' . ($cm['lastWeek'] ? 'were here last week' : 'picked this')];
    $ref = max(0, min($n - 1, (int)floor($n * (((int)$pos['term'] - 1) + (float)$pos['frac']) / 3)));
    $how = $pos['source'] === 'mine' ? 'your term dates' : ($pos['source'] === 'school' ? 'your school\'s term dates' : 'typical Lagos term dates');
    return ['ref' => $ref, 'source' => 'term', 'label' => 'A guess from ' . $how . ($pos['holiday'] ? ' (holiday: the start of next term)' : ', week ' . (int)$pos['week'])];
}

/* ── Ops (member) ─────────────────────────────────────────────────────── */

function scl_member(string $mid): ?array { return function_exists('sh_member') ? sh_member($mid) : null; }

/** The clock as the child sees it: their school, this school year's three terms, where school is now. */
function scl_view(array $m, string $today): array {
    $sy = scl_school_year($today);
    $terms = [];
    foreach ([1, 2, 3] as $n) $terms[] = scl_term_dates($m, $sy, $n);
    $pos = scl_position($m, $today);
    return ['school' => (string)($m['school'] ?? ''), 'hasSchool' => scl_school_key($m) !== '', 'year' => $sy . '/' . substr((string)($sy + 1), 2),
            'terms' => $terms, 'now' => $pos, 'labels' => [1 => 'First term', 2 => 'Second term', 3 => 'Third term']];
}

/** member.school.get */
function member_school_get(array $p): array {
    $m = scl_member((string)($p['memberId'] ?? '')); if (!$m) return ['ok' => false, 'error' => 'not_ngg_member'];
    return ['ok' => true] + scl_view($m, sh_lagos_date(sh_now()));
}

/** member.school.set — the child names their school, ONLY when the record has none (their profile edits it after). */
function member_school_set(array $p): array {
    $m = scl_member((string)($p['memberId'] ?? '')); if (!$m) return ['ok' => false, 'error' => 'not_ngg_member'];
    if (trim((string)($m['school'] ?? '')) !== '') return ['ok' => false, 'error' => 'school_known', 'detail' => 'Your school is already on your record. Change it in your profile if you have moved.'];
    $name = trim(preg_replace('/\s+/u', ' ', strip_tags((string)($p['school'] ?? ''))));
    if (mb_strlen($name) < 3 || mb_strlen($name) > 120) return ['ok' => false, 'error' => 'bad_school'];
    if (function_exists('club_title')) $name = club_title($name);
    db_update('members', ['school' => $name, 'updatedAt' => now_iso()], ['memberId' => (string)$m['memberId']]);
    audit('member.school', (string)$m['memberId'], (string)$m['memberId'], ['to' => $name, 'by' => 'member']);
    return ['ok' => true] + scl_view(scl_member((string)$m['memberId']) ?? $m, sh_lagos_date(sh_now()));
}

/**
 * member.school.terms — the child's dates for one term of this or next school year {yearTerm, startsOn, endsOn},
 * or {yearTerm, clear: true} to go back to the school's. A term is 5–17 weeks, inside its school year, and does
 * not overlap the child's other terms.
 */
function member_school_terms(array $p): array {
    $m = scl_member((string)($p['memberId'] ?? '')); if (!$m) return ['ok' => false, 'error' => 'not_ngg_member'];
    $key = (string)($p['yearTerm'] ?? ''); $t = results_term_parse($key);
    $today = sh_lagos_date(sh_now()); $sy = scl_school_year($today);
    if (!$t || $t['year'] < $sy - 1 || $t['year'] > $sy + 1) return ['ok' => false, 'error' => 'bad_term'];
    if (!empty($p['clear'])) {
        db_exec('DELETE FROM study_school_terms WHERE memberId = ? AND yearTerm = ?', [(string)$m['memberId'], $key]);
        return ['ok' => true] + scl_view($m, $today);
    }
    $a = (string)($p['startsOn'] ?? ''); $b = (string)($p['endsOn'] ?? '');
    $okDate = static fn($d) => preg_match('/^\d{4}-\d{2}-\d{2}$/', $d) && strtotime($d . 'T00:00:00Z') !== false && gmdate('Y-m-d', strtotime($d . 'T00:00:00Z')) === $d;
    if (!$okDate($a) || !$okDate($b)) return ['ok' => false, 'error' => 'bad_date'];
    $days = (strtotime($b) - strtotime($a)) / 86400;
    if ($days < SCL_TERM_MIN_DAYS || $days > SCL_TERM_MAX_DAYS) return ['ok' => false, 'error' => 'term_length', 'detail' => 'A term is between 5 and 17 weeks.'];
    if (scl_school_year($a) !== (int)$t['year'] || $a < $t['year'] . '-08-15' || $b > ($t['year'] + 1) . '-08-31') return ['ok' => false, 'error' => 'wrong_year'];
    foreach ([1, 2, 3] as $n) {
        if ($n === (int)$t['n']) continue;
        $o = db_row('SELECT startsOn, endsOn FROM study_school_terms WHERE memberId = ? AND yearTerm = ?', [(string)$m['memberId'], results_term_key((int)$t['year'], $n)]);
        if ($o && $a <= (string)$o['endsOn'] && $b >= (string)$o['startsOn']) return ['ok' => false, 'error' => 'terms_overlap'];
        if ($o && (($n < $t['n'] && $a <= (string)$o['endsOn']) || ($n > $t['n'] && $b >= (string)$o['startsOn']))) return ['ok' => false, 'error' => 'terms_order'];
    }
    $now = now_iso();
    $row = ['memberId' => (string)$m['memberId'], 'schoolKey' => scl_school_key($m), 'yearTerm' => $key, 'startsOn' => $a, 'endsOn' => $b, 'updatedAt' => $now];
    $had = db_row('SELECT id FROM study_school_terms WHERE memberId = ? AND yearTerm = ?', [(string)$m['memberId'], $key]);
    if ($had) db_update('study_school_terms', $row, ['id' => (int)$had['id']]); else db_insert('study_school_terms', $row + ['createdAt' => $now]);
    return ['ok' => true] + scl_view($m, $today);
}

/**
 * Match a pasted scheme of work to the class's NERDC topics, one line per week. Lines like "Week 3: Fractions"
 * keep their week number. With the AI: by meaning, grounded in the topic list; without: by key terms. Returns a
 * proposal [{week, line, ref, how}] — ref -1 where nothing matched — for the child to check. Nothing is stored.
 */
function scl_scheme_match(string $cls, string $subject, string $text): array {
    $topics = nerdc_topics($cls, $subject);
    $lines = [];
    $auto = 0;
    foreach (preg_split('/\r?\n/', mb_substr($text, 0, SCL_SCHEME_TEXT_MAX)) as $raw) {
        $l = trim(preg_replace('/\s+/u', ' ', strip_tags($raw)));
        if (mb_strlen($l) < 3) continue;
        $w = null;
        if (preg_match('/^(?:wk|week)\s*(\d{1,2})\s*[:.\-–)]*\s*(.*)$/iu', $l, $mm)) { $w = (int)$mm[1]; $l = trim($mm[2]); }
        elseif (preg_match('/^(\d{1,2})\s*[:.\-–)]\s*(.+)$/u', $l, $mm)) { $w = (int)$mm[1]; $l = trim($mm[2]); }
        if ($l === '' || preg_match('/^(revision|examination|exam|mid.?term|holiday|break|test)s?\b/i', $l)) {
            if ($w !== null) $auto = max($auto, $w);
            continue;
        }
        $w ??= $auto + 1;
        $auto = max($auto, $w);
        if ($w < 1 || $w > SCL_SCHEME_MAX_WEEKS) continue;
        $lines[] = ['week' => $w, 'line' => mb_substr($l, 0, 200)];
        if (count($lines) >= SCL_SCHEME_MAX_WEEKS) break;
    }
    if (!$lines || !$topics) return ['lines' => $lines, 'by' => 'none'];
    // AI first: by meaning, choosing only from the numbered list.
    if (function_exists('sh_ai_on') && sh_ai_on()) {
        $list = implode("\n", array_map(static fn($i, $tp) => $i . '. ' . $tp['topic'], array_keys($topics), $topics));
        $ask = implode("\n", array_map(static fn($i, $l) => $i . '. ' . $l['line'], array_keys($lines), $lines));
        $r = ai_classify('You match a Nigerian school\'s scheme of work to the national curriculum (NERDC) topic list for the same class and subject. '
            . 'For each scheme line, give the number of the ONE list topic it teaches, or -1 if none fits. Never invent a topic. '
            . 'Return JSON {"matches":[{"line":integer,"topic":integer}]}.',
            "Class: $cls\nSubject: $subject\nCurriculum topics:\n$list\n\nScheme lines:\n$ask", 900, 'coach');
        if (!empty($r['ok']) && is_array($r['data']['matches'] ?? null)) {
            $got = [];
            foreach ($r['data']['matches'] as $x) if (is_array($x) && isset($x['line'], $x['topic'])) $got[(int)$x['line']] = (int)$x['topic'];
            if ($got) {
                foreach ($lines as $i => &$l) { $ref = $got[$i] ?? -1; $l['ref'] = isset($topics[$ref]) ? $ref : -1; $l['how'] = 'ai'; }
                unset($l);
                return ['lines' => $lines, 'by' => 'ai'];
            }
        }
    }
    // Without the AI: the topic whose title and content share the most key terms with the line.
    $terms = [];
    foreach ($topics as $i => $tp) $terms[$i] = nerdc_key_terms($tp, 16);
    $titleTerms = [];
    foreach ($topics as $i => $tp) $titleTerms[$i] = nerdc_key_terms(['topic' => (string)$tp['topic']], 8);
    foreach ($lines as &$l) {
        $words = array_map('nerdc_stem', preg_split('/[^\p{L}\p{N}]+/u', mb_strtolower($l['line']), -1, PREG_SPLIT_NO_EMPTY));
        $best = -1; $bs = 0;
        foreach ($terms as $i => $ts) {
            $s = count(array_intersect($ts, $words)) + 2 * count(array_intersect($titleTerms[$i], $words));
            if ($s > $bs) { $bs = $s; $best = $i; }
        }
        $l['ref'] = $bs >= 2 ? $best : -1; $l['how'] = 'words';
    }
    unset($l);
    return ['lines' => $lines, 'by' => 'words'];
}

/** member.school.scheme.read {subject, text} — the proposal, for the class the child studies. */
function member_school_scheme_read(array $p): array {
    $m = scl_member((string)($p['memberId'] ?? '')); if (!$m) return ['ok' => false, 'error' => 'not_ngg_member'];
    $cls = sh_class_info($m)['study'];
    $subject = (string)($p['subject'] ?? '');
    if ($cls === '' || !nerdc_topics($cls, $subject)) return ['ok' => false, 'error' => 'bad_subject'];
    $text = (string)($p['text'] ?? '');
    if (mb_strlen(trim($text)) < 3) return ['ok' => false, 'error' => 'scheme_empty'];
    if (function_exists('safeguard_check') && ($sg = safeguard_check($text, $m, 'Scheme of work')))
        return ['ok' => true, 'safeguarding' => true, 'told' => $sg['told'], 'message' => $sg['reply']];
    $r = scl_scheme_match($cls, $subject, $text);
    if (!$r['lines']) return ['ok' => false, 'error' => 'scheme_empty', 'detail' => 'Put one week on each line, for example "Week 1: Whole numbers".'];
    return ['ok' => true, 'class' => $cls, 'subject' => $subject, 'by' => $r['by'], 'lines' => $r['lines']];
}

/**
 * member.school.scheme.save {subject, yearTerm, weeks:[{week, ref, line}]} — the child's checked scheme for one
 * term of one subject, replacing their earlier one. Weeks 1–16, each a real topic of their class.
 */
function member_school_scheme_save(array $p): array {
    $m = scl_member((string)($p['memberId'] ?? '')); if (!$m) return ['ok' => false, 'error' => 'not_ngg_member'];
    $cls = sh_class_info($m)['study'];
    $subject = (string)($p['subject'] ?? '');
    $n = count(nerdc_topics($cls, $subject));
    if ($cls === '' || !$n) return ['ok' => false, 'error' => 'bad_subject'];
    $key = (string)($p['yearTerm'] ?? ''); $t = results_term_parse($key);
    $sy = scl_school_year(sh_lagos_date(sh_now()));
    if (!$t || $t['year'] < $sy - 1 || $t['year'] > $sy + 1) return ['ok' => false, 'error' => 'bad_term'];
    $weeks = is_array($p['weeks'] ?? null) ? $p['weeks'] : [];
    if (count($weeks) > SCL_SCHEME_MAX_WEEKS) return ['ok' => false, 'error' => 'too_many_weeks', 'max' => SCL_SCHEME_MAX_WEEKS];
    $clean = [];
    foreach ($weeks as $w) {
        if (!is_array($w)) return ['ok' => false, 'error' => 'bad_week'];
        $wk = (int)($w['week'] ?? 0); $ref = (int)($w['ref'] ?? -1);
        if ($wk < 1 || $wk > SCL_SCHEME_MAX_WEEKS) return ['ok' => false, 'error' => 'bad_week', 'week' => $wk];
        if ($ref < 0) continue;                                     // a week left blank (exams, revision)
        if ($ref >= $n) return ['ok' => false, 'error' => 'bad_topic_ref', 'week' => $wk];
        $clean[$wk] = ['week' => $wk, 'ref' => $ref, 'line' => mb_substr(trim(strip_tags((string)($w['line'] ?? ''))), 0, 200)];
    }
    $mid = (string)$m['memberId']; $now = now_iso(); $sk = scl_school_key($m);
    db_tx(function () use ($mid, $cls, $subject, $key, $clean, $now, $sk) {
        db_exec('DELETE FROM study_school_scheme WHERE memberId = ? AND cls = ? AND subject = ? AND yearTerm = ?', [$mid, $cls, $subject, $key]);
        foreach ($clean as $c) db_insert('study_school_scheme', $c + ['memberId' => $mid, 'schoolKey' => $sk, 'cls' => $cls, 'subject' => $subject, 'yearTerm' => $key, 'createdAt' => $now]);
    });
    return ['ok' => true, 'saved' => count($clean), 'scheme' => scl_scheme($m, $cls, $subject, $key)];
}
