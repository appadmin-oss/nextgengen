<?php
declare(strict_types=1);

/* ═══════════════════════════════════════════════════════════════════════════
   STUDY HOURS — the compulsory curriculum time (owner, 22 Dec 2026):
   "it is compulsory for one to go through the curriculum for 1 hour every
   Saturday and Sunday on the time table and during the week to stay ahead",
   and "they need to ACTUALLY use it".

   ── WHAT A MEMBER OWES ──────────────────────────────────────────────────────
   One hour on Saturday, one hour on Sunday, and a shorter block on each school
   day the policy names (Mon–Thu, 30 minutes, by default). The CHILD chooses
   WHEN (owner, 22 Dec 2026: "the kids do"); NGG decides HOW MUCH. A slot nobody has chosen falls back to the
   policy's default time, so nobody is ever without a study hour because a
   form was not filled in.

   ── WHY THE OTHER STUDY TOOLS WERE NOT ENOUGH ───────────────────────────────
   Drills are multiple choice: recognising an answer is not recalling it, and
   a guess is right one time in four. Flashcards are marked by the child. A
   weekly tick can be pressed without studying. So a study hour is built so
   that the evidence IS the session:

     · TYPED RECALL, NEVER A CHOICE. Every item is answered in the child's own
       words or numbers, cold, before any hint. Marked on the server; the
       answer never travels to the page.
     · THE SERVER KEEPS THE CLOCK. Each item is timed from when it was handed
       out. Time counts only while the child is answering (at most
       SH_ITEM_CAP_SECS an item), so an open tab earns nothing. A long answer
       that arrives faster than anybody types is refused as pasted.
     · AN HOUR COUNTS ONLY WHEN IT IS EVIDENCED: enough answered time, enough
       real attempts, a cold recall of the week's lesson and, from 30 minutes
       up, an explanation in their own words. Accuracy is reported and never
       required — honest struggle is the point of practice.
     · NO SELF-EXCUSE. A child can move a slot once, by an hour; only a parent
       can excuse a day. Parents read and excuse; they do not set times or topics.
     · THE FAMILY SEES EVIDENCE, NOT A TICK: minutes answered, questions
       tried, recall score, and the child's own words.

   ── WHERE THE QUESTIONS COME FROM: THE NATIONAL CURRICULUM ──────────────────
   The child's CLASS comes from their own data: the profile's class, confirmed
   and moved on by the termly report (school-results.php reads the class and
   any promotion line; the member confirms them). The child adds it only when
   it is missing. For that class, domain/nerdc.php has every subject's NERDC
   topics in order; the child picks what school is on this week from that list
   (suggested from last week and the point in the term), or types a topic that
   is not on it.

   WITH AI (api/_lib/ai.php, profile 'coach'): questions are written FROM the
   topic's curriculum objectives, content and evaluation guide, plus one
   read-ahead question on the next topic; recall is scored against the
   curriculum's content list; explanations and short answers are judged by
   meaning. Nothing about the child is sent: class, subject, topic and the
   answer only.

   WITHOUT AI (off, failing, or out of budget) the hour runs the same way:
     · the Maths, Physics and English Labs' own server-marked questions for the
       topics they teach (nerdc_lab_items), exact and instant;
     · the curriculum's evaluation guide as written tasks, marked by the
       topic's key terms (nerdc_coverage), and named as such to the child;
     · recall scored on the curriculum's key terms, with the content lines it
       never touched listed as "worth revising";
     · due flashcards as typed recall; "write a question, then answer it".

   Anything a child types is checked for a disclosure first (safeguard_check)
   and, if it is one, goes to people and never to a model.

   Tables: study_hours_slots, study_hours_topics, study_hours_log (migrations 257, 258).
   ═══════════════════════════════════════════════════════════════════════════ */

const SH_POLICY_KEY = 'study_hours';
const SH_ITEM_CAP_SECS = 240;        // one item earns at most four minutes of study time
const SH_MIN_SECS = 4;               // an answer faster than this was not thought about
const SH_BLANK_SECS = 20;            // an "I don't know" earns this much time, and is not an attempt
const SH_SECS_PER_WORD = 1.0;        // ~60 words a minute: faster than that for a long text is not typing
const SH_TYPED_MIN_WORDS = 15;       // the typing check applies from this length
const SH_RECALL_MIN_WORDS = 12;
const SH_EXPLAIN_MIN_WORDS = 30;
const SH_SHARE_FOR_DONE = 0.8;       // the share of the hour that must be answered time
const SH_ITEMS_PER_MIN = 1 / 3;      // one real attempt per three minutes, at least
const SH_MAX_ITEMS = 120;
const SH_QUEUE_BATCH = 6;
const SH_ANSWER_MAX = 2000;
const SH_TOPIC_MAX = 120;
const SH_SUBJECTS_MAX = 6;
const SH_LATER_MINUTES = 60;
const SH_SUBJECTS = ['Mathematics', 'English', 'Basic Science', 'Intermediate Science', 'Physics', 'Chemistry', 'Biology',
    'Social and Citizenship Studies', 'Basic Technology', 'Digital Technologies', 'Business Studies', 'Economics', 'Literature', 'Agriculture'];
const SH_BLANK_RE = '/^\s*(i\s*do\s*n[o\']?t\s*know|i\s*dont\s*know|idk|dunno|no\s*idea|not\s*sure|nil|none|nothing|pass|skip|\?+|\.+|-+|x+)\s*[.!?]*\s*$/i';
const SH_REASON_RE = '/\b(because|since|so that|so\b|which means|that means|this means|therefore|that is why|hence|as a result|in order to|if\b[^.]{0,80}\bthen)/i';

/* ── Policy ─────────────────────────────────────────────────────────────── */

function sh_policy_defaults(): array {
    return [
        'on' => true,
        'weekendMinutes' => 60,            // Saturday and Sunday: compulsory
        'weekdays' => [1, 2, 3, 4],        // ISO days: Mon–Thu
        'weekdayMinutes' => 30,
        'defaultWeekend' => '16:00',
        'defaultWeekday' => '17:00',
        'remindBefore' => 10,              // minutes before the slot: the child
        'nudgeAfter' => 15,                // minutes after, not started: the child again
        'parentAfter' => 40,               // minutes after, not started: the family
        'quietFrom' => '21:00',
        'quietTo' => '07:00',
        'weeklyReportDow' => 7,            // Sunday evening
        'weeklyReportAt' => '19:30',
    ];
}
function sh_hm_ok(string $hm): bool { return (bool)preg_match('/^([01]\d|2[0-3]):[0-5]\d$/', $hm); }
function sh_hm_min(string $hm): int { return (int)substr($hm, 0, 2) * 60 + (int)substr($hm, 3, 2); }
function sh_min_hm(int $m): string { $m = max(0, min(1439, $m)); return sprintf('%02d:%02d', intdiv($m, 60), $m % 60); }

/** The policy, every field checked: a bad stored value falls back to the default rather than breaking reminders. */
function sh_policy(): array {
    $d = sh_policy_defaults();
    $s = function_exists('setting_get') ? setting_get(SH_POLICY_KEY) : null;
    if (!is_array($s)) return $d;
    $out = $d;
    if (isset($s['on'])) $out['on'] = (bool)$s['on'];
    foreach (['weekendMinutes' => [30, 180], 'weekdayMinutes' => [0, 120], 'remindBefore' => [0, 60], 'nudgeAfter' => [5, 120], 'parentAfter' => [10, 240]] as $k => [$lo, $hi])
        if (isset($s[$k]) && is_numeric($s[$k])) $out[$k] = max($lo, min($hi, (int)$s[$k]));
    if (isset($s['weekdays']) && is_array($s['weekdays'])) {
        $w = array_values(array_unique(array_filter(array_map('intval', $s['weekdays']), static fn($x) => $x >= 1 && $x <= 5)));
        sort($w); $out['weekdays'] = $w;
    }
    foreach (['defaultWeekend', 'defaultWeekday', 'quietFrom', 'quietTo', 'weeklyReportAt'] as $k)
        if (isset($s[$k]) && sh_hm_ok((string)$s[$k])) $out[$k] = (string)$s[$k];
    if ($out['parentAfter'] <= $out['nudgeAfter']) $out['parentAfter'] = $out['nudgeAfter'] + 15;
    return $out;
}

/** The days a member owes, and how long: dow → minutes. */
function sh_owed(array $pol): array {
    $o = [6 => (int)$pol['weekendMinutes'], 7 => (int)$pol['weekendMinutes']];
    if ((int)$pol['weekdayMinutes'] > 0) foreach ($pol['weekdays'] as $d) $o[(int)$d] = (int)$pol['weekdayMinutes'];
    ksort($o);
    return $o;
}

/* ── Lagos time (UTC+1, no summer time) ─────────────────────────────────── */

function sh_now(): int { return isset($GLOBALS['__sh_now']) ? (int)$GLOBALS['__sh_now'] : time(); }
function sh_lagos_date(int $ts): string { return gmdate('Y-m-d', $ts + 3600); }
function sh_lagos_min(int $ts): int { return (int)gmdate('G', $ts + 3600) * 60 + (int)gmdate('i', $ts + 3600); }
function sh_lagos_dow(string $date): int { return (int)gmdate('N', strtotime($date . 'T12:00:00Z')); }
function sh_ts(string $date, string $hm): int { return (int)strtotime($date . 'T' . $hm . ':00Z') - 3600; }
function sh_week_start(string $date): string { $ts = strtotime($date . 'T12:00:00Z'); return gmdate('Y-m-d', $ts - ((int)gmdate('N', $ts) - 1) * 86400); }
function sh_quiet(array $pol, int $ts): bool {
    $m = sh_lagos_min($ts); $a = sh_hm_min($pol['quietFrom']); $b = sh_hm_min($pol['quietTo']);
    return $a > $b ? ($m >= $a || $m < $b) : ($m >= $a && $m < $b);
}

/* ── Who is in it ───────────────────────────────────────────────────────── */

function sh_member(string $mid): ?array {
    $m = db_row('SELECT * FROM members WHERE memberId = ? LIMIT 1', [$mid]);
    if (!$m || !member_is_ngg($m)) return null;
    $st = strtolower((string)($m['status'] ?? 'active'));
    if (in_array($st, ['deactivated', 'deleted', 'archived', 'left'], true)) return null;
    if (strtolower((string)($m['role'] ?? 'member')) !== 'member') return null;   // staff accounts do not owe study hours
    return $m;
}

/* ── Slots: the child chooses when ──────────────────────────────────────── */

/** The member's week: every owed day with its time (theirs, or the default) and whether they chose it. */
function sh_slots(string $mid, ?array $pol = null): array {
    $pol = $pol ?? sh_policy();
    $mine = [];
    foreach (db_all('SELECT dow, startHm, setByKind, updatedAt FROM study_hours_slots WHERE memberId = ?', [$mid]) as $r) $mine[(int)$r['dow']] = $r;
    $out = [];
    foreach (sh_owed($pol) as $dow => $minutes) {
        $weekend = $dow >= 6;
        $hm = isset($mine[$dow]) && sh_hm_ok((string)$mine[$dow]['startHm']) ? (string)$mine[$dow]['startHm'] : ($weekend ? $pol['defaultWeekend'] : $pol['defaultWeekday']);
        $out[] = ['dow' => $dow, 'start' => $hm, 'minutes' => $minutes, 'kind' => $weekend ? 'weekend' : 'weekday',
                  'chosen' => isset($mine[$dow]), 'setBy' => (string)($mine[$dow]['setByKind'] ?? '')];
    }
    return $out;
}

/**
 * Save the times. Only the TIME is the child's: the days and the minutes are the policy's, so a slot for a day
 * that is not owed is refused, not stored. A slot must end by the quiet hour, so a reminder can always reach it.
 */
function sh_slots_save(string $mid, $slots, string $byKind, string $byId): array {
    if (!is_array($slots) || !$slots || count($slots) > 7) return ['ok' => false, 'error' => 'bad_slots'];
    $pol = sh_policy(); $owed = sh_owed($pol); $clean = [];
    foreach ($slots as $s) {
        if (!is_array($s)) return ['ok' => false, 'error' => 'bad_slots'];
        $dow = (int)($s['dow'] ?? 0); $hm = (string)($s['start'] ?? '');
        if (!isset($owed[$dow])) return ['ok' => false, 'error' => 'not_a_study_day', 'dow' => $dow];
        if (!sh_hm_ok($hm)) return ['ok' => false, 'error' => 'bad_time', 'dow' => $dow];
        $start = sh_hm_min($hm); $end = $start + $owed[$dow];
        if ($start < sh_hm_min($pol['quietTo']) || $end > sh_hm_min($pol['quietFrom']))
            return ['ok' => false, 'error' => 'outside_hours', 'dow' => $dow, 'from' => $pol['quietTo'], 'until' => $pol['quietFrom']];
        $clean[$dow] = $hm;
    }
    $now = now_iso();
    foreach ($clean as $dow => $hm) {
        $have = db_row('SELECT id FROM study_hours_slots WHERE memberId = ? AND dow = ?', [$mid, $dow]);
        $row = ['startHm' => $hm, 'setByKind' => $byKind, 'setBy' => $byId, 'updatedAt' => $now];
        if ($have) db_update('study_hours_slots', $row, ['id' => (int)$have['id']]);
        else db_insert('study_hours_slots', $row + ['memberId' => $mid, 'dow' => $dow]);
    }
    // Today's session follows a new time if it has not begun and has not been moved.
    $today = sh_lagos_date(sh_now()); $dow = sh_lagos_dow($today);
    if (isset($clean[$dow])) db_exec("UPDATE study_hours_log SET startHm = ?, stage = 0 WHERE memberId = ? AND slotDate = ? AND status = 'due' AND movedTo = ''", [$clean[$dow], $mid, $today]);
    audit('studyhours.slots', $byId, $mid, ['by' => $byKind, 'days' => array_keys($clean)]);
    return ['ok' => true, 'slots' => sh_slots($mid, $pol)];
}

/* ── The child's class: their profile, confirmed by their report ─────────── */

/**
 * The class Study Hours works from: {class, source 'report'|'profile'|'', term, stale, study}. The profile holds
 * it; a confirmed report sets it (results_apply_class), including promotion after the third term. In the holiday
 * after the third term, a class no third-term report has confirmed is "stale": the child may have been promoted,
 * so the next class's first topics are what they read ahead (study), and they are asked for the report.
 */
function sh_class_info(array $m): array {
    $mid = (string)$m['memberId'];
    $cls = nerdc_class_norm(function_exists('profile_json') ? (string)(profile_json($m)['class'] ?? '') : '');
    $rep = db_row("SELECT term, classLevel, promotion FROM results_uploads WHERE memberId = ? AND classLevel != '' AND status IN ('checked', 'sent') ORDER BY term DESC LIMIT 1", [$mid]);
    $source = $cls === '' ? '' : 'profile'; $term = '';
    if ($rep && $cls !== '' && in_array($cls, [(string)$rep['classLevel'], nerdc_class_next((string)$rep['classLevel'])], true)) {
        $source = 'report'; $term = function_exists('results_term_parse') ? (string)(results_term_parse((string)$rep['term'])['label'] ?? $rep['term']) : (string)$rep['term'];
    }
    $today = sh_lagos_date(sh_now()); $pos = nerdc_term_on($today);
    $stale = false;
    if ($cls !== '' && $cls !== NERDC_LEFT_SCHOOL && !empty($pos['newYear'])) {
        $y = (int)substr($today, 0, 4);
        $want = function_exists('results_term_key') ? results_term_key($y - 1, 3) : '';
        $stale = !($rep && (string)$rep['term'] === $want);
    }
    $study = $stale ? nerdc_class_next($cls) : $cls;
    return ['class' => $cls, 'source' => $source, 'term' => $term, 'stale' => $stale,
            'study' => nerdc_has($study) ? $study : '', 'covered' => nerdc_has($study), 'options' => NERDC_CLASS_ORDER];
}

/**
 * member.studyhours.class — the child says their class, ONLY when their record has none: after that the report
 * moves it (and a mistake is corrected by confirming the next report, or by staff), never a picker.
 */
function member_studyhours_class(array $p): array {
    $m = sh_member((string)($p['memberId'] ?? '')); if (!$m) return ['ok' => false, 'error' => 'not_ngg_member'];
    if (sh_class_info($m)['class'] !== '') return ['ok' => false, 'error' => 'class_known',
        'detail' => 'Your class is already on your record. It moves on when you send your school report.'];
    $c = nerdc_class_norm((string)($p['class'] ?? ''));
    if ($c === '' || $c === NERDC_LEFT_SCHOOL) return ['ok' => false, 'error' => 'bad_class'];
    profile_write($m, ['class' => $c]);
    audit('member.class', (string)$m['memberId'], (string)$m['memberId'], ['from' => '', 'to' => $c, 'by' => 'member']);
    return ['ok' => true, 'class' => sh_class_info(sh_member((string)$m['memberId']) ?? $m)];
}

/**
 * The curriculum the setup screen offers: the study class's subjects, weakest first by the latest report, each
 * with its topics in order and the suggested one — last week's choice (if within three weeks) or where school
 * probably is (nerdc_topic_estimate). A suggestion: the child's choice wins.
 */
function sh_curriculum(array $m, array $ci): array {
    $cls = $ci['study'];
    if ($cls === '') return ['class' => '', 'subjects' => []];
    $mid = (string)$m['memberId']; $today = sh_lagos_date(sh_now());
    // The latest confirmed report's scores, by curriculum subject.
    $scores = [];
    $u = db_row("SELECT uploadId FROM results_uploads WHERE memberId = ? AND status IN ('checked', 'sent') ORDER BY term DESC LIMIT 1", [$mid]);
    if ($u) foreach (db_all('SELECT subject, score FROM results_subjects WHERE uploadId = ?', [(string)$u['uploadId']]) as $r) {
        $k = nerdc_subject_norm($cls, (string)$r['subject']);
        if ($k !== '' && $r['score'] !== null && (!isset($scores[$k]) || (int)$r['score'] < $scores[$k])) $scores[$k] = (int)$r['score'];
    }
    $last = [];
    foreach (db_all("SELECT subject, ref, weekOf FROM study_hours_topics WHERE memberId = ? AND cls = ? AND ref >= 0 AND weekOf >= ? ORDER BY weekOf",
        [$mid, $cls, gmdate('Y-m-d', strtotime($today . 'T12:00:00Z') - 21 * 86400)]) as $r) $last[(string)$r['subject']] = (int)$r['ref'];
    $core = ['Mathematics' => 0, 'English' => 1, 'Basic Science' => 2, 'Intermediate Science' => 2, 'Physics' => 3, 'Chemistry' => 3, 'Biology' => 3];
    $out = [];
    $pos = scl_position($m, $today);
    foreach (nerdc_subjects($cls) as $s) {
        $titles = array_map(static fn($tp) => (string)$tp['topic'], nerdc_topics($cls, $s));
        // Where school is: the scheme of work (theirs or their school's), classmates, then their term dates.
        $where = scl_where($m, $cls, $s, count($titles), $today, $pos);
        $schemeLed = in_array($where['source'], ['scheme', 'school-scheme'], true);
        $out[] = ['subject' => $s, 'topics' => $titles, 'estimate' => $where['ref'], 'where' => $where,
                  'suggest' => $schemeLed ? $where['ref'] : ($last[$s] ?? $where['ref']), 'last' => $last[$s] ?? null,
                  'report' => $scores[$s] ?? null, 'lab' => NERDC_SUBJECT_LAB[$s] ?? null, 'source' => nerdc_source($cls, $s)];
    }
    usort($out, static function ($a, $b) use ($core) {
        $ra = $a['report'] ?? 101; $rb = $b['report'] ?? 101;
        if ($ra !== $rb) return $ra <=> $rb;                               // weakest on the report first
        return ($core[$a['subject']] ?? 9) <=> ($core[$b['subject']] ?? 9) ?: strcmp($a['subject'], $b['subject']);
    });
    return ['class' => $cls, 'term' => $pos['term'], 'holiday' => (bool)$pos['holiday'], 'subjects' => $out, 'clock' => scl_view($m, $today),
            'note' => 'Topics from the national curriculum (NERDC 2025). Where school is comes from your scheme of work, your classmates or your term dates, and says which — pick what your teacher is actually on.'];
}

/**
 * member.studyhours.syllabus — the national curriculum for the child to READ: their class (or any class the
 * seed covers, to look ahead or back). Without a subject: every subject, how far they have studied it and where
 * school is. With one: every topic in order with what it teaches, what is covered and what the teacher checks;
 * where school is; the weeks they studied it; and the Lab topics that practise it, with their Lab progress.
 */
function member_studyhours_syllabus(array $p): array {
    $m = sh_member((string)($p['memberId'] ?? '')); if (!$m) return ['ok' => false, 'error' => 'not_ngg_member'];
    $ci = sh_class_info($m);
    $covered = array_values(array_filter(NERDC_CLASS_ORDER, 'nerdc_has'));
    $want = nerdc_class_norm((string)($p['class'] ?? ''));
    $cls = $want !== '' ? $want : $ci['study'];
    $base = ['class' => $cls, 'myClass' => $ci, 'classes' => $covered];
    if ($cls === '') return ['ok' => true] + $base + ['subjects' => [], 'missing' => 'class'];
    if (!nerdc_has($cls)) return ['ok' => true] + $base + ['subjects' => [], 'missing' => 'not_published'];
    $mid = (string)$m['memberId']; $today = sh_lagos_date(sh_now());
    $pos = scl_position($m, $today);
    $mine = $cls === $ci['study'];
    // The weeks the child studied each topic: one grouped read for the class.
    $studied = [];
    foreach (db_all('SELECT subject, ref, COUNT(*) n, MAX(weekOf) lastWeek FROM study_hours_topics WHERE memberId = ? AND cls = ? AND ref >= 0 GROUP BY subject, ref', [$mid, $cls]) as $r)
        $studied[(string)$r['subject']][(int)$r['ref']] = ['weeks' => (int)$r['n'], 'last' => (string)$r['lastWeek']];
    $subject = (string)($p['subject'] ?? '');
    if ($subject === '') {
        $subs = [];
        foreach (nerdc_subjects($cls) as $s) {
            $n = count(nerdc_topics($cls, $s));
            $subs[] = ['subject' => $s, 'topics' => $n, 'studied' => count($studied[$s] ?? []), 'lab' => NERDC_SUBJECT_LAB[$s] ?? null,
                       'where' => $mine ? scl_where($m, $cls, $s, $n, $today, $pos) : null, 'source' => nerdc_source($cls, $s)];
        }
        return ['ok' => true] + $base + ['subjects' => $subs, 'clock' => scl_view($m, $today), 'edition' => (string)(nerdc_index()['edition'] ?? '')];
    }
    $topics = nerdc_topics($cls, $subject);
    if (!$topics) return ['ok' => false, 'error' => 'bad_subject'];
    $lab = NERDC_SUBJECT_LAB[$subject] ?? null;
    // The Lab topics behind each curriculum topic, and the child's progress on them: one read of their Lab states.
    $comps = []; $all = [];
    if ($lab) foreach ($topics as $i => $_) { $comps[$i] = nerdc_lab_comps($cls, $subject, $i); $all = array_merge($all, $comps[$i]); }
    $states = [];
    if ($all) {
        $all = array_values(array_unique($all));
        foreach (db_all('SELECT comp, state FROM mlab_state WHERE memberId = ? AND comp IN (' . implode(',', array_fill(0, count($all), '?')) . ')', array_merge([$mid], $all)) as $r)
            $states[(string)$r['comp']] = (string)$r['state'];
    }
    $out = [];
    foreach ($topics as $i => $tp) {
        $labs = [];
        foreach ($comps[$i] ?? [] as $c) {
            $cm = mlb_comp($c); $L = lab_for_comp($c);
            if ($cm && $L) $labs[] = ['id' => $c, 'title' => (string)$cm['title'], 'href' => $L['path'] . '/learn/' . $c, 'state' => $states[$c] ?? 'none'];
        }
        $out[] = ['n' => $i, 'topic' => (string)$tp['topic'], 'theme' => (string)($tp['theme'] ?? ''),
                  'objectives' => array_values((array)($tp['objectives'] ?? [])), 'content' => array_values((array)($tp['content'] ?? [])),
                  'evaluate' => array_values((array)($tp['evaluate'] ?? [])), 'studied' => $studied[$subject][$i] ?? null, 'labs' => $labs];
    }
    $scheme = $mine ? scl_scheme($m, $cls, $subject, (string)$pos['yearTerm']) : ['source' => '', 'weeks' => []];
    return ['ok' => true] + $base + ['subject' => $subject, 'topics' => $out, 'lab' => $lab, 'source' => nerdc_source($cls, $subject),
            'where' => $mine ? scl_where($m, $cls, $subject, count($topics), $today, $pos) : null, 'mine' => $mine,
            'scheme' => $scheme, 'clock' => scl_view($m, $today)];
}

/**
 * member.studyhours.study — "study this in my next hour": put one curriculum topic into this week's topics for its
 * subject, keeping the week's other subjects. The same save (and the same checks) as the setup screen.
 */
function member_studyhours_study(array $p): array {
    $m = sh_member((string)($p['memberId'] ?? '')); if (!$m) return ['ok' => false, 'error' => 'not_ngg_member'];
    $subject = (string)($p['subject'] ?? ''); $ref = (int)($p['ref'] ?? -1);
    $cur = sh_topics_current((string)$m['memberId'], sh_lagos_date(sh_now()));
    $keep = array_values(array_filter($cur['topics'], static fn($t) => mb_strtolower((string)$t['subject']) !== mb_strtolower($subject)));
    $items = array_map(static fn($t) => $t['ref'] >= 0 && $t['cls'] !== '' ? ['subject' => $t['subject'], 'ref' => $t['ref']] : ['subject' => $t['subject'], 'topic' => $t['topic']], $keep);
    $items = array_slice($items, 0, SH_SUBJECTS_MAX - 1);
    $items[] = ['subject' => $subject, 'ref' => $ref];
    return sh_topics_save($m, $items);
}

/* ── This week's topics: what school is teaching, chosen by the child ───── */

function sh_topics(string $mid, string $weekOf): array {
    return array_map(static fn($r) => ['subject' => (string)$r['subject'], 'topic' => (string)$r['topic'], 'cls' => (string)$r['cls'], 'ref' => (int)$r['ref'], 'setBy' => (string)$r['setByKind']],
        db_all('SELECT subject, topic, cls, ref, setByKind FROM study_hours_topics WHERE memberId = ? AND weekOf = ? ORDER BY id', [$mid, $weekOf]));
}
/** The latest week with topics, so last week's carry on until this week's are entered. */
function sh_topics_current(string $mid, string $today): array {
    $w = sh_week_start($today);
    $t = sh_topics($mid, $w);
    if ($t) return ['weekOf' => $w, 'topics' => $t, 'carried' => false];
    $prev = db_row('SELECT weekOf FROM study_hours_topics WHERE memberId = ? AND weekOf < ? ORDER BY weekOf DESC LIMIT 1', [$mid, $w]);
    if ($prev && (strtotime($w) - strtotime((string)$prev['weekOf'])) <= 14 * 86400) return ['weekOf' => (string)$prev['weekOf'], 'topics' => sh_topics($mid, (string)$prev['weekOf']), 'carried' => true];
    return ['weekOf' => $w, 'topics' => [], 'carried' => false];
}
function sh_clean_line(string $s, int $max): string {
    $s = trim(preg_replace('/\s+/u', ' ', strip_tags($s)));
    return mb_substr($s, 0, $max);
}
/**
 * Save the week's topics. Each is {subject, ref} — a place in the NERDC list for the child's class — or
 * {subject, topic} typed, for a topic school teaches that the list does not have.
 */
function sh_topics_save(array $m, $items): array {
    if (!is_array($items) || !$items || count($items) > SH_SUBJECTS_MAX) return ['ok' => false, 'error' => 'bad_topics', 'max' => SH_SUBJECTS_MAX];
    $mid = (string)$m['memberId']; $clean = [];
    $cls = sh_class_info($m)['study'];
    foreach ($items as $it) {
        if (!is_array($it)) return ['ok' => false, 'error' => 'bad_topics'];
        $sub = sh_clean_line((string)($it['subject'] ?? ''), 40);
        $ref = isset($it['ref']) && is_numeric($it['ref']) ? (int)$it['ref'] : -1;
        if ($ref >= 0) {
            $tp = $cls !== '' ? nerdc_topic($cls, $sub, $ref) : null;
            if (!$tp) return ['ok' => false, 'error' => 'bad_topic_ref', 'subject' => $sub];
            $clean[mb_strtolower($sub)] = ['subject' => $sub, 'topic' => mb_substr((string)$tp['topic'], 0, 160), 'cls' => $cls, 'ref' => $ref];
            continue;
        }
        $top = sh_clean_line((string)($it['topic'] ?? ''), SH_TOPIC_MAX);
        if ($sub === '' || mb_strlen($top) < 3) return ['ok' => false, 'error' => 'topic_needed', 'subject' => $sub];
        // A typed "topic" can be a disclosure. It goes to people and is never stored as a topic or sent to a model.
        if (function_exists('safeguard_check') && ($sg = safeguard_check($top, $m, 'Study Hours')))
            return ['ok' => true, 'safeguarding' => true, 'told' => $sg['told'], 'message' => $sg['reply']];
        $clean[mb_strtolower($sub)] = ['subject' => $sub, 'topic' => $top, 'cls' => $cls, 'ref' => -1];
    }
    $w = sh_week_start(sh_lagos_date(sh_now())); $now = now_iso();
    db_exec('DELETE FROM study_hours_topics WHERE memberId = ? AND weekOf = ?', [$mid, $w]);
    foreach ($clean as $c) db_insert('study_hours_topics', $c + ['memberId' => $mid, 'weekOf' => $w, 'setByKind' => 'member', 'setBy' => $mid, 'createdAt' => $now]);
    return ['ok' => true, 'weekOf' => $w, 'topics' => sh_topics($mid, $w)];
}
/** The NERDC topic behind a chosen topic, or null for a typed one. */
function sh_nerdc(array $tp): ?array {
    return ($tp['ref'] ?? -1) >= 0 && ($tp['cls'] ?? '') !== '' ? nerdc_topic((string)$tp['cls'], (string)$tp['subject'], (int)$tp['ref']) : null;
}
/** The topic after a chosen one in the same subject, as a topic row: what school teaches next. */
function sh_next_tp(array $tp): ?array {
    if (!sh_nerdc($tp)) return null;
    $n = nerdc_topic((string)$tp['cls'], (string)$tp['subject'], (int)$tp['ref'] + 1);
    return $n ? ['subject' => $tp['subject'], 'topic' => (string)$n['topic'], 'cls' => $tp['cls'], 'ref' => (int)$tp['ref'] + 1] : null;
}
function sh_ai_on(): bool { return function_exists('ai_classify') && function_exists('ai_enabled') && ai_enabled('coach'); }

/* ── Sessions ───────────────────────────────────────────────────────────── */

/** The session for a member's date, made the first time anybody asks. Null when that day is not owed. */
function sh_session_for(array $m, string $date, ?array $pol = null): ?array {
    $pol = $pol ?? sh_policy();
    $mid = (string)$m['memberId'];
    $row = db_row('SELECT * FROM study_hours_log WHERE memberId = ? AND slotDate = ? LIMIT 1', [$mid, $date]);
    if ($row) return $row;
    $dow = sh_lagos_dow($date);
    $slot = null; foreach (sh_slots($mid, $pol) as $s) if ($s['dow'] === $dow) $slot = $s;
    if (!$slot) return null;
    try {
        db_insert('study_hours_log', sh_new_row($mid, $date, $dow, $slot['start'], $slot['minutes']));
    } catch (Throwable $e) { /* made alongside by another request: read it */ }
    return db_row('SELECT * FROM study_hours_log WHERE memberId = ? AND slotDate = ? LIMIT 1', [$mid, $date]);
}
function sh_new_row(string $mid, string $date, int $dow, string $hm, int $minutes): array {
    return ['sessionId' => 'SH-' . strtoupper(rand_hex(6)), 'memberId' => $mid, 'slotDate' => $date, 'dow' => $dow,
        'startHm' => $hm, 'minutes' => $minutes, 'status' => 'due', 'stage' => 0, 'movedTo' => '',
        'startedAt' => '', 'finishedAt' => '', 'activeSecs' => 0, 'attempts' => 0, 'correct' => 0, 'recallScore' => -1, 'explained' => 0,
        'flags' => 0, 'itemsJson' => '[]', 'cur' => -1, 'issuedTs' => 0, 'excusedBy' => '', 'note' => '', 'createdAt' => now_iso(), 'updatedAt' => now_iso()];
}
function sh_items(array $s): array { $j = json_decode((string)$s['itemsJson'], true); return is_array($j) ? $j : []; }
function sh_start_hm(array $s): string { return (string)($s['movedTo'] !== '' ? $s['movedTo'] : $s['startHm']); }

/** The bar a session must clear to count. One place, so the screen, the report and the test agree. */
function sh_targets(array $s): array {
    $min = (int)$s['minutes'];
    return ['secs' => (int)ceil($min * 60 * SH_SHARE_FOR_DONE), 'attempts' => max(3, (int)ceil($min * SH_ITEMS_PER_MIN)),
            'recall' => true, 'explain' => $min >= 30];
}
/** What is still missing before the hour counts, in words a child can act on. Empty = it counts. */
function sh_missing(array $s): array {
    $t = sh_targets($s); $out = [];
    if ((int)$s['activeSecs'] < $t['secs']) $out[] = ['key' => 'time', 'left' => $t['secs'] - (int)$s['activeSecs'], 'text' => 'About ' . max(1, (int)ceil(($t['secs'] - (int)$s['activeSecs']) / 60)) . ' more minutes of answering'];
    if ((int)$s['attempts'] < $t['attempts']) $out[] = ['key' => 'attempts', 'left' => $t['attempts'] - (int)$s['attempts'], 'text' => ($t['attempts'] - (int)$s['attempts']) . ' more answers'];
    if ((int)$s['recallScore'] < 0) $out[] = ['key' => 'recall', 'text' => 'The cold recall of this week\'s lesson'];
    if ($t['explain'] && !(int)$s['explained']) $out[] = ['key' => 'explain', 'text' => 'One explanation in your own words'];
    return $out;
}

/** A session as its owner and their family see it: never the answers waiting to be given. */
function sh_session_public(array $s): array {
    $items = sh_items($s); $t = sh_targets($s);
    $done = array_values(array_filter($items, static fn($i) => isset($i['given'])));
    $sample = '';
    foreach ($done as $i) if (in_array($i['kind'], ['recall', 'explain'], true) && !empty($i['counted'])) { $sample = mb_substr((string)$i['given'], 0, 400); if ($i['kind'] === 'explain') break; }
    return ['sessionId' => (string)$s['sessionId'], 'date' => (string)$s['slotDate'], 'dow' => (int)$s['dow'], 'start' => sh_start_hm($s),
        'moved' => (string)$s['movedTo'] !== '', 'minutes' => (int)$s['minutes'], 'status' => (string)$s['status'],
        'activeMinutes' => (int)floor((int)$s['activeSecs'] / 60), 'attempts' => (int)$s['attempts'], 'correct' => (int)$s['correct'],
        'recallScore' => (int)$s['recallScore'], 'explained' => (bool)(int)$s['explained'], 'flags' => (int)$s['flags'],
        'target' => ['minutes' => (int)ceil($t['secs'] / 60), 'attempts' => $t['attempts'], 'explain' => $t['explain']],
        'missing' => in_array((string)$s['status'], ['done', 'excused'], true) ? [] : sh_missing($s),
        'sample' => $sample, 'excuse' => (string)$s['status'] === 'excused' ? (string)$s['note'] : ''];
}

/* ── Building the hour: what to ask next ───────────────────────────────── */

function sh_topic_pick(array $topics, int $n): array { return $topics ? $topics[$n % count($topics)] : ['subject' => '', 'topic' => '', 'cls' => '', 'ref' => -1]; }
/** What an item carries of its topic, so marking can find the curriculum again. */
function sh_tp_ref(array $tp): array { return ['subject' => (string)$tp['subject'], 'topic' => (string)$tp['topic'], 'cls' => (string)($tp['cls'] ?? ''), 'ref' => (int)($tp['ref'] ?? -1)]; }

/** The first item of every session: the week's lesson, cold, before anything else is shown. */
function sh_item_recall(array $tp): array {
    $what = $tp['topic'] !== '' ? '“' . $tp['topic'] . '” in ' . $tp['subject'] : 'your lessons this week';
    return ['kind' => 'recall'] + sh_tp_ref($tp) + [
        'prompt' => 'Before you look at anything: write down everything you remember about ' . $what . '. Facts, rules, examples, how to do it — as if telling a friend who missed the class.',
        'hint' => 'No books, no notes. What you can pull out of your own head is what you really know.', 'min' => SH_RECALL_MIN_WORDS];
}
function sh_item_explain(array $tp): array {
    return ['kind' => 'explain'] + sh_tp_ref($tp) + [
        'prompt' => 'Teach it: explain “' . $tp['topic'] . '” to a friend who missed the lesson. Say what it is, how to do it, and WHY each step works. Use an example of your own.',
        'hint' => 'At least ' . SH_EXPLAIN_MIN_WORDS . ' words, in your own words. Say "because" or "so" where you give a reason.', 'min' => SH_EXPLAIN_MIN_WORDS];
}
/** Generative recall: needs no model, and writing a good question is itself retrieval. */
function sh_item_make_q(array $tp): array {
    return ['kind' => 'makeq'] + sh_tp_ref($tp) + [
        'prompt' => 'Write a question your teacher could set on “' . $tp['topic'] . '”, then answer it fully underneath, with the working.',
        'hint' => 'A question and its answer. The harder the question you can answer, the better.', 'min' => 15];
}

/** The curriculum lines for a topic, for a prompt: objectives, content and the teacher's evaluation guide. */
function sh_curriculum_brief(array $nt): string {
    $l = static fn(array $xs, int $n) => implode('; ', array_slice(array_map('strval', $xs), 0, $n));
    return "Curriculum objectives: " . $l((array)$nt['objectives'], 6) . "\nCurriculum content: " . $l((array)$nt['content'], 8)
         . "\nTeacher's evaluation guide: " . $l((array)$nt['evaluate'], 6);
}

/**
 * Short-answer questions from the AI on one topic — written FROM the national curriculum when the topic came from
 * it — and, when $next is given, one read-ahead question on what school teaches next. Answers stay on the server.
 */
function sh_ai_questions(array $tp, int $n, ?array $next = null): array {
    if ($tp['topic'] === '' || !sh_ai_on()) return [];
    $nt = sh_nerdc($tp);
    $in = 'Class: ' . ($tp['cls'] !== '' ? $tp['cls'] : 'not given') . "\nSubject: " . $tp['subject'] . "\nTopic: " . $tp['topic']
        . ($nt ? "\n" . sh_curriculum_brief($nt) : '')
        . ($next ? "\nNEXT topic (read-ahead, one question only): " . $next['topic'] : '');
    $r = ai_classify(
        'You write retrieval-practice questions for a Nigerian school student, at the level of the class given. '
        . 'Write exactly ' . $n . ' SHORT-ANSWER questions on the subject and topic given — never multiple choice. '
        . ($nt ? 'Ask ONLY about what the curriculum lines list: they are the national curriculum (NERDC) for this class and topic. ' : '')
        . 'Each must be answerable from memory in a word, a number or one sentence, and test the core of the topic, simplest first. '
        . 'Prefer questions whose answer is a number where the subject allows it. Use Nigerian contexts and naira. Plain British English. '
        . ($next ? 'Then add ONE more question on the NEXT topic, easy, that a student could answer after reading ahead; give it "ahead": true. ' : '')
        . 'For each give "answer" (the expected answer, short), "accept" (up to 3 other acceptable phrasings), "type" ("number" or "text") '
        . 'and "why" (one or two sentences on HOW to get it). Never ask about anything unsafe, political or personal. '
        . 'Return JSON {"questions":[{"q":string,"answer":string,"accept":[string],"type":"number"|"text","why":string,"ahead":boolean}]}.',
        $in, 1700, 'coach');
    if (empty($r['ok']) || !is_array($r['data']['questions'] ?? null)) return [];
    $out = []; $ahead = 0;
    foreach ($r['data']['questions'] as $q) {
        if (!is_array($q)) continue;
        $text = sh_clean_line((string)($q['q'] ?? ''), 500); $ans = sh_clean_line((string)($q['answer'] ?? ''), 200);
        if ($text === '' || $ans === '') continue;
        $isAhead = $next && !empty($q['ahead']);
        if ($isAhead && $ahead++ > 0) continue;
        $type = (string)($q['type'] ?? '') === 'number' && sh_number($ans) !== null ? 'number' : 'text';
        $acc = array_values(array_filter(array_map(static fn($a) => sh_clean_line((string)$a, 200), array_slice((array)($q['accept'] ?? []), 0, 3)), static fn($a) => $a !== ''));
        $out[] = ['kind' => 'question'] + sh_tp_ref($isAhead ? $next : $tp) + ['prompt' => $text, 'ahead' => $isAhead,
                  'key' => $ans, 'accept' => $acc, 'type' => $type, 'why' => sh_clean_line((string)($q['why'] ?? ''), 400), 'by' => 'ai'];
        if (count($out) >= $n + ($next ? 1 : 0)) break;
    }
    return $out;
}

/** Questions that need no AI: the Lab's own (exact), else the curriculum's evaluation guide (key terms). */
function sh_offline_items(array $tp, int $n, int $seed): array {
    $nt = sh_nerdc($tp);
    if (!$nt) return [];
    $out = array_map(static fn($i) => $i + ['cls' => $tp['cls'], 'ref' => (int)$tp['ref']], nerdc_lab_items((string)$tp['cls'], (string)$tp['subject'], (int)$tp['ref'], $n, $seed));
    if (count($out) < $n) foreach (nerdc_guide_items($nt, (string)$tp['subject'], $n - count($out), $seed) as $g) $out[] = $g + ['cls' => $tp['cls'], 'ref' => (int)$tp['ref']];
    return $out;
}

/** Due flashcards, as typed recall: the child writes the back before seeing it. */
function sh_card_items(string $mid, int $n): array {
    try {
        $rows = db_all("SELECT c.cardId, c.front, c.back, d.name FROM study_cards c JOIN study_decks d ON d.deckId = c.deckId
                        WHERE c.memberId = ? AND (c.dueAt = '' OR c.dueAt <= ?) ORDER BY c.dueAt LIMIT " . max(1, min(20, $n)), [$mid, now_iso()]);
    } catch (Throwable $e) { return []; }
    return array_map(static fn($r) => ['kind' => 'card', 'subject' => preg_replace('/^School · /', '', (string)$r['name']), 'topic' => '',
        'cardId' => (string)$r['cardId'], 'prompt' => mb_substr((string)$r['front'], 0, 600), 'key' => mb_substr((string)$r['back'], 0, 600),
        'accept' => [], 'type' => 'text', 'why' => ''], $rows);
}

/**
 * Top the queue up, one topic at a time in turn: due flashcards; two of the Lab's exact questions when a Lab
 * teaches the topic; the AI's curriculum questions (with one read-ahead on the next topic) — or, with no AI, the
 * curriculum's evaluation guide and a read-ahead task on the next topic; generative recall as the floor.
 */
function sh_refill(array $m, array $s, array $items): array {
    $topics = sh_topics_current((string)$m['memberId'], (string)$s['slotDate'])['topics'];
    $asked = count($items);
    $haveCards = []; foreach ($items as $i) if (($i['kind'] ?? '') === 'card') $haveCards[(string)$i['cardId']] = true;
    $new = array_values(array_filter(sh_card_items((string)$m['memberId'], 3), static fn($c) => !isset($haveCards[$c['cardId']])));
    if (function_exists('sh_again_items')) $new = array_merge(sh_again_items($m, $s), $new);   // a miss that fell due after the hour began
    $tp = sh_topic_pick($topics, $asked);
    $seed = (int)(crc32((string)$s['sessionId']) & 0x7FFFFFF) + $asked;
    $next = sh_next_tp($tp);
    $lab = array_values(array_filter(sh_offline_items($tp, 2, $seed), static fn($i) => $i['kind'] === 'lab'));
    $new = array_merge($new, $lab);
    $qs = sh_ai_questions($tp, SH_QUEUE_BATCH - count($lab), $next);
    if (!$qs) {
        $qs = array_values(array_filter(sh_offline_items($tp, 3 + count($lab), $seed), static fn($i) => $i['kind'] === 'guide'));
        if ($next && ($ahead = sh_offline_items($next, 1, $seed + 7))) $qs[] = $ahead[0] + ['ahead' => true];
    }
    if ($qs) $new = array_merge($new, $qs);
    if (count($new) < 2) $new[] = sh_item_make_q($tp);
    return $new;
}

/** Hand out item $idx: stamp the server's clock on it. */
function sh_issue(array &$items, int $idx, int $now): array {
    $items[$idx]['issuedTs'] = $now;
    $i = $items[$idx];
    return ['idx' => $idx, 'kind' => $i['kind'], 'subject' => (string)$i['subject'], 'topic' => (string)$i['topic'],
            'prompt' => (string)$i['prompt'], 'hint' => (string)($i['hint'] ?? ''), 'min' => (int)($i['min'] ?? 0),
            'numeric' => ($i['type'] ?? '') === 'number', 'options' => array_values((array)($i['options'] ?? [])),
            'math' => $i['kind'] === 'lab', 'ahead' => !empty($i['ahead']), 'againOf' => (string)($i['againOf'] ?? ''), 'from' => $i['kind'] === 'lab' ? 'lab' : ($i['kind'] === 'guide' ? 'curriculum' : (($i['by'] ?? '') === 'ai' ? 'ai' : ''))];
}

/* ── Marking ────────────────────────────────────────────────────────────── */

function sh_words(string $s): array {
    preg_match_all("/[\\p{L}\\p{N}][\\p{L}\\p{N}'.\\-]*/u", mb_strtolower($s), $m);
    return $m[0];
}
/** A number from what a child typed: "1,200", "₦1200", "3/4", "75%", "-2.5", "x = 7". Null when there is none or more than one. */
function sh_number(string $s): ?float {
    $s = str_replace([',', '₦', 'N ', '%'], ['', '', '', ''], trim($s));
    $s = preg_replace('/^[a-z]\s*=\s*/i', '', $s);
    if (preg_match('/^(-?\d+)\s+(\d+)\/(\d+)$/', $s, $m) && (int)$m[3] !== 0) return (float)$m[1] + ((int)$m[1] < 0 ? -1 : 1) * (int)$m[2] / (int)$m[3];
    if (preg_match('/^(-?\d+(?:\.\d+)?)\s*\/\s*(\d+(?:\.\d+)?)$/', $s, $m) && (float)$m[2] != 0.0) return (float)$m[1] / (float)$m[2];
    if (preg_match_all('/-?\d+(?:\.\d+)?/', $s, $m) === 1) return (float)$m[0][0];
    return null;
}
function sh_norm(string $s): string { return trim(preg_replace('/[^\p{L}\p{N} ]+/u', ' ', mb_strtolower(preg_replace('/\s+/u', ' ', $s)))); }

/** Right or not, for a short answer: numbers exactly (to half a per cent), words by meaning when the AI is there. */
function sh_mark_short(array $item, string $given): array {
    if (($item['type'] ?? '') === 'number') {
        $want = sh_number((string)$item['key']); $got = sh_number($given);
        if ($want !== null && $got !== null) {
            $ok = abs($want - $got) <= max(1e-9, abs($want) * 0.005);
            return ['right' => $ok, 'how' => 'number'];
        }
    }
    $g = sh_norm($given);
    foreach (array_merge([(string)$item['key']], (array)($item['accept'] ?? [])) as $a) {
        $a = sh_norm((string)$a);
        if ($a !== '' && ($g === $a || ($a !== '' && mb_strlen($a) >= 4 && str_contains(' ' . $g . ' ', ' ' . $a . ' ')))) return ['right' => true, 'how' => 'match'];
    }
    // Overlap of content words: a long expected answer said in slightly different words.
    $want = array_values(array_filter(sh_words((string)$item['key']), static fn($w) => mb_strlen($w) > 3));
    if (count($want) >= 3) {
        $have = array_flip(sh_words($given));
        $hit = count(array_filter($want, static fn($w) => isset($have[$w])));
        if ($hit / count($want) >= 0.75) return ['right' => true, 'how' => 'overlap'];
    }
    if (sh_ai_on()) {
        $r = ai_classify('You mark a school student\'s short answer. Decide if it means the same as the expected answer: right if the idea is correct even with spelling mistakes or other words; wrong if it is incomplete, vague or a different idea. Return JSON {"right":true|false,"feedback":string (one short sentence to the student)}.',
            "Question: " . $item['prompt'] . "\nExpected: " . $item['key'] . "\nStudent: " . mb_substr($given, 0, 500), 160, 'coach');
        if (!empty($r['ok']) && isset($r['data']['right'])) return ['right' => (bool)$r['data']['right'], 'how' => 'ai', 'feedback' => sh_clean_line((string)($r['data']['feedback'] ?? ''), 240)];
    }
    return ['right' => false, 'how' => 'none'];
}

/**
 * A cold recall, scored 0–100 on correct ideas. With AI: counted against the curriculum's content for the topic.
 * Without: the curriculum's key terms the child used, and the content lines they never touched (worth revising).
 * A typed topic with no AI: relevance and substance, honestly labelled.
 */
function sh_mark_recall(array $item, string $given): array {
    $nt = sh_nerdc($item);
    if (sh_ai_on() && $item['topic'] !== '') {
        $r = ai_classify('A school student wrote down, from memory, what they remember about a topic. Count the distinct CORRECT ideas (facts, rules, methods, examples) and note important ideas missing'
            . ($nt ? ' — judged against the national curriculum lines given, which list what this class is taught' : '') . '. Wrong statements do not count. '
            . 'Return JSON {"relevant":true|false,"correct":integer,"wrong":[string],"missing":[string],"feedback":string (two short sentences to the student: what was good, what to revise)}.',
            'Class: ' . ($item['cls'] ?? '') . "\nSubject: " . $item['subject'] . "\nTopic: " . $item['topic'] . ($nt ? "\n" . sh_curriculum_brief($nt) : '') . "\nStudent wrote:\n" . mb_substr($given, 0, 1500), 400, 'coach');
        if (!empty($r['ok']) && isset($r['data']['correct'])) {
            $rel = !isset($r['data']['relevant']) || (bool)$r['data']['relevant'];
            $c = max(0, (int)$r['data']['correct']);
            return ['score' => $rel ? min(100, $c * 20) : 0, 'how' => 'ai', 'relevant' => $rel,
                'feedback' => sh_clean_line((string)($r['data']['feedback'] ?? ''), 400),
                'missing' => array_slice(array_map(static fn($x) => sh_clean_line((string)$x, 120), (array)($r['data']['missing'] ?? [])), 0, 4)];
        }
    }
    if ($nt) {
        $cov = nerdc_coverage($nt, $given);
        $need = max(3, min(6, (int)ceil($cov['of'] * 0.4)));
        $score = (int)min(100, round(100 * count($cov['hit']) / $need));
        return ['score' => $score, 'how' => 'curriculum', 'relevant' => count($cov['hit']) > 0,
            'feedback' => count($cov['hit']) ? 'You used ' . count($cov['hit']) . ' of the curriculum\'s key ideas for this topic. Checked against the national curriculum (no AI right now).'
                                             : 'None of the curriculum\'s key words for this topic came up. Check your notebook, then try again next time.',
            'missing' => $cov['missed']];
    }
    $w = sh_words($given); $distinct = count(array_unique(array_filter($w, static fn($x) => mb_strlen($x) > 3)));
    $topicWords = array_filter(sh_words($item['topic'] . ' ' . $item['subject']), static fn($x) => mb_strlen($x) > 3);
    $rel = !$topicWords || (bool)array_intersect($topicWords, $w);
    return ['score' => $rel ? min(100, $distinct * 4) : 0, 'how' => 'words', 'relevant' => $rel,
        'feedback' => 'Saved. Now check your notes: what did you leave out? That is what to practise next.', 'missing' => []];
}

/**
 * One line of the evaluation guide, answered in writing. With AI: right if it does what the guide asks, judged
 * against the curriculum's content. Without: right when it uses enough of the topic's key terms — and says so.
 */
function sh_mark_guide(array $item, string $given): array {
    $nt = sh_nerdc($item);
    if (sh_ai_on()) {
        $r = ai_classify('You mark a school student\'s written answer to one item of a teacher\'s evaluation guide. Right if it does what the item asks, correctly, at the level of the class '
            . '(spelling does not matter; a wrong fact or method does). Return JSON {"right":true|false,"feedback":string (one or two short sentences to the student),"model":string (a model answer in at most 40 words)}.',
            'Class: ' . ($item['cls'] ?? '') . "\nSubject: " . $item['subject'] . "\nTopic: " . $item['topic'] . "\nItem: " . ($item['guide'] ?? $item['prompt'])
            . ($nt ? "\n" . sh_curriculum_brief($nt) : '') . "\nStudent: " . mb_substr($given, 0, 1200), 300, 'coach');
        if (!empty($r['ok']) && isset($r['data']['right']))
            return ['right' => (bool)$r['data']['right'], 'how' => 'ai', 'feedback' => sh_clean_line((string)($r['data']['feedback'] ?? ''), 300),
                    'expected' => sh_clean_line((string)($r['data']['model'] ?? ''), 300)];
    }
    if (!$nt) return ['right' => null, 'how' => 'none', 'feedback' => 'Saved.', 'expected' => ''];
    $cov = nerdc_coverage($nt, $given);
    $ok = count($cov['hit']) >= min(2, max(1, $cov['of']));
    return ['right' => $ok, 'how' => 'curriculum',
        'feedback' => ($ok ? 'You used the topic\'s key ideas (' . implode(', ', array_slice($cov['hit'], 0, 4)) . ').' : 'Not enough of the topic\'s key ideas yet.') . ' Marked on the curriculum\'s key words — no AI right now.',
        'expected' => $ok ? '' : 'The curriculum covers: ' . implode('; ', array_slice((array)$nt['content'], 0, 3))];
}

/** A Lab question, marked by the Lab itself: exact, the same in every mode. */
function sh_mark_lab(array $item, string $given): array {
    $it = (array)$item['lab'];
    $resp = ($it['kind'] ?? '') === 'mcq' ? (preg_match('/^\d+$/', trim($given)) ? (int)trim($given) : -1) : $given;
    $r = function_exists('mlb_mark') ? mlb_mark($it, $resp) : ['ok' => false];
    return ['right' => (bool)$r['ok'], 'how' => 'lab', 'expected' => function_exists('mlb_answer_text') ? mlb_answer_text($it) : '',
            'why' => sh_clean_line((string)($r['why'] ?? ''), 400)];
}

/** An explanation: own words, long enough, reasoned, on the topic — and, when a model is there, correct. */
function sh_mark_explain(array $item, string $given): array {
    $w = sh_words($given);
    if (count($w) < SH_EXPLAIN_MIN_WORDS) return ['ok' => false, 'why' => 'Write at least ' . SH_EXPLAIN_MIN_WORDS . ' words — you have ' . count($w) . '.'];
    if (!preg_match(SH_REASON_RE, $given)) return ['ok' => false, 'why' => 'Give a reason for a step: use "because", "so" or "which means".'];
    $nt = sh_nerdc($item);
    if ($nt) {
        $cov = nerdc_coverage($nt, $given);
        if (count($cov['hit']) < min(2, $cov['of'])) return ['ok' => false, 'why' => 'Use the topic\'s own words — for example: ' . implode(', ', array_slice(nerdc_key_terms($nt, 6), 0, 4)) . '.'];
    } else {
        $tw = array_filter(sh_words($item['topic']), static fn($x) => mb_strlen($x) > 3);
        if ($tw && !array_intersect($tw, $w)) return ['ok' => false, 'why' => 'Talk about “' . $item['topic'] . '” itself — use its words.'];
    }
    if (sh_ai_on()) {
        $r = ai_classify('A school student explained a topic in their own words. Judge only whether the explanation is CORRECT and would help a classmate (minor slips are fine; a wrong method or a wrong rule is not). '
            . 'Return JSON {"accurate":true|false,"feedback":string (two short sentences to the student)}.',
            'Class: ' . ($item['cls'] ?? '') . "\nSubject: " . $item['subject'] . "\nTopic: " . $item['topic'] . ($nt ? "\n" . sh_curriculum_brief($nt) : '') . "\nExplanation:\n" . mb_substr($given, 0, 2000), 220, 'coach');
        if (!empty($r['ok']) && isset($r['data']['accurate']))
            return ['ok' => (bool)$r['data']['accurate'], 'why' => sh_clean_line((string)($r['data']['feedback'] ?? ''), 300), 'how' => 'ai'];
    }
    return ['ok' => true, 'why' => 'Accepted' . ($nt ? ' — it uses the topic\'s key ideas (marked without AI right now)' : '') . '. Read it back tomorrow: does it still make sense?', 'how' => 'checks'];
}

/* ── The member's ops ───────────────────────────────────────────────────── */

/** member.studyhours.get — the week: policy, times, topics, today, and the last fortnight's evidence. */
function member_studyhours_get(array $p): array {
    $m = sh_member((string)($p['memberId'] ?? ''));
    if (!$m) return ['ok' => false, 'error' => 'not_ngg_member'];
    return ['ok' => true] + sh_view($m);
}
/** What Today needs (the member shell's Today place): today's hour and the week's count, without the curriculum
 *  that the full view carries. Same builders as sh_view, so the two cannot disagree. */
function member_studyhours_today(array $p): array {
    $m = sh_member((string)($p['memberId'] ?? ''));
    if (!$m) return ['ok' => false, 'error' => 'not_ngg_member'];
    $pol = sh_policy(); $mid = (string)$m['memberId'];
    $today = sh_lagos_date(sh_now());
    $s = $pol['on'] ? sh_session_for($m, $today, $pol) : null;
    return ['ok' => true, 'on' => $pol['on'], 'today' => $today, 'session' => $s ? sh_session_public($s) : null,
        'topics' => sh_topics_current($mid, $today), 'week' => sh_week_summary($mid, sh_week_start($today)),
        'again' => function_exists('sh_again_view') ? sh_again_view($mid, $today, $s ? (string)$s['sessionId'] : '') : null];
}
function sh_view(array $m): array {
    $pol = sh_policy(); $mid = (string)$m['memberId'];
    $today = sh_lagos_date(sh_now());
    $s = $pol['on'] ? sh_session_for($m, $today, $pol) : null;
    $hist = array_map('sh_session_public', db_all('SELECT * FROM study_hours_log WHERE memberId = ? AND slotDate >= ? AND slotDate < ? ORDER BY slotDate DESC',
        [$mid, gmdate('Y-m-d', strtotime($today . 'T12:00:00Z') - 14 * 86400), $today]));
    $tp = sh_topics_current($mid, $today);
    $ci = sh_class_info($m);
    return ['on' => $pol['on'], 'today' => $today, 'class' => $ci, 'curriculum' => sh_curriculum($m, $ci), 'ai' => sh_ai_on(), 'policy' => ['weekendMinutes' => $pol['weekendMinutes'], 'weekdayMinutes' => $pol['weekdayMinutes'], 'weekdays' => $pol['weekdays'],
        'earliest' => $pol['quietTo'], 'latest' => $pol['quietFrom']],
        'slots' => sh_slots($mid, $pol), 'topics' => $tp, 'subjects' => SH_SUBJECTS,
        'session' => $s ? sh_session_public($s) : null, 'history' => $hist, 'week' => sh_week_summary($mid, sh_week_start($today)),
        'again' => function_exists('sh_again_view') ? sh_again_view($mid, $today, $s ? (string)$s['sessionId'] : '') : null];
}

/** One week in numbers: what was owed, done, partial, missed, excused, and the evidence. */
function sh_week_summary(string $mid, string $weekOf): array {
    $end = gmdate('Y-m-d', strtotime($weekOf . 'T12:00:00Z') + 7 * 86400);
    $rows = db_all('SELECT status, activeSecs, attempts, correct, recallScore FROM study_hours_log WHERE memberId = ? AND slotDate >= ? AND slotDate < ?', [$mid, $weekOf, $end]);
    $c = ['done' => 0, 'partial' => 0, 'missed' => 0, 'excused' => 0, 'due' => 0, 'started' => 0];
    $secs = 0; $att = 0; $cor = 0; $rec = [];
    foreach ($rows as $r) {
        $c[(string)$r['status']] = ($c[(string)$r['status']] ?? 0) + 1;
        $secs += (int)$r['activeSecs']; $att += (int)$r['attempts']; $cor += (int)$r['correct'];
        if ((int)$r['recallScore'] >= 0) $rec[] = (int)$r['recallScore'];
    }
    return ['weekOf' => $weekOf, 'owed' => count(sh_owed(sh_policy())), 'counts' => $c, 'minutes' => intdiv($secs, 60), 'attempts' => $att,
            'accuracy' => $att ? (int)round($cor * 100 / $att) : null, 'recall' => $rec ? (int)round(array_sum($rec) / count($rec)) : null];
}

function member_studyhours_slots(array $p): array {
    $m = sh_member((string)($p['memberId'] ?? '')); if (!$m) return ['ok' => false, 'error' => 'not_ngg_member'];
    return sh_slots_save((string)$m['memberId'], $p['slots'] ?? null, 'member', (string)$m['memberId']);
}
function member_studyhours_topics(array $p): array {
    $m = sh_member((string)($p['memberId'] ?? '')); if (!$m) return ['ok' => false, 'error' => 'not_ngg_member'];
    return sh_topics_save($m, $p['topics'] ?? null);
}

/** member.studyhours.later — move today's hour on by an hour, ONCE, before it starts. */
function member_studyhours_later(array $p): array {
    $m = sh_member((string)($p['memberId'] ?? '')); if (!$m) return ['ok' => false, 'error' => 'not_ngg_member'];
    $s = sh_session_for($m, sh_lagos_date(sh_now()));
    return $s ? sh_move_later($s, 'member') : ['ok' => false, 'error' => 'no_study_today'];
}
function sh_move_later(array $s, string $by): array {
    $pol = sh_policy();
    if ((string)$s['status'] !== 'due') return ['ok' => false, 'error' => 'already_started'];
    if ((string)$s['movedTo'] !== '') return ['ok' => false, 'error' => 'moved_once', 'detail' => 'Today\'s study hour has already been moved once.'];
    $to = sh_hm_min((string)$s['startHm']) + SH_LATER_MINUTES;
    if ($to + (int)$s['minutes'] > sh_hm_min($pol['quietFrom'])) return ['ok' => false, 'error' => 'too_late', 'detail' => 'An hour later would run past ' . $pol['quietFrom'] . '. Start now instead.'];
    db_update('study_hours_log', ['movedTo' => sh_min_hm($to), 'stage' => 0, 'updatedAt' => now_iso()], ['id' => (int)$s['id']]);
    audit('studyhours.later', null, (string)$s['memberId'], ['date' => (string)$s['slotDate'], 'by' => $by]);
    return ['ok' => true, 'start' => sh_min_hm($to)];
}

/**
 * member.studyhours.start — begin (or resume) today's hour. Needs this week's topics: the hour is about what
 * school is teaching, so it asks for them rather than guessing. The first item is always the cold recall.
 */
function member_studyhours_start(array $p): array {
    $m = sh_member((string)($p['memberId'] ?? '')); if (!$m) return ['ok' => false, 'error' => 'not_ngg_member'];
    $pol = sh_policy(); if (!$pol['on']) return ['ok' => false, 'error' => 'study_hours_off'];
    $now = sh_now(); $today = sh_lagos_date($now);
    $s = sh_session_for($m, $today, $pol);
    if (!$s) return ['ok' => false, 'error' => 'no_study_today', 'detail' => 'Today is not a study-hour day. Your Labs and flashcards are always open.'];
    if (in_array((string)$s['status'], ['done', 'excused'], true)) return ['ok' => true, 'session' => sh_session_public($s), 'item' => null];
    if (sh_quiet($pol, $now)) return ['ok' => false, 'error' => 'quiet_hours', 'detail' => 'Study hours run between ' . $pol['quietTo'] . ' and ' . $pol['quietFrom'] . '. Rest now.'];
    $tp = sh_topics_current((string)$m['memberId'], $today);
    if (!$tp['topics']) return ['ok' => false, 'error' => 'topics_needed', 'subjects' => SH_SUBJECTS];
    $items = sh_items($s);
    if (!$items) {
        $items[] = sh_item_recall($tp['topics'][0]);
        if (function_exists('sh_again_items')) foreach (sh_again_items($m, $s) as $it) $items[] = $it;   // last time's misses, asked a new way
        foreach (sh_refill($m, $s, $items) as $it) $items[] = $it;
    }
    $cur = (int)$s['cur'];
    if ($cur < 0 || isset($items[$cur]['given'])) $cur = sh_next_index($items);
    $item = sh_issue($items, $cur, $now);   // re-issuing restarts the item's clock: time away from the page is not study time
    db_update('study_hours_log', ['status' => 'started', 'startedAt' => (string)$s['startedAt'] !== '' ? (string)$s['startedAt'] : now_iso(),
        'itemsJson' => json_encode($items, JSON_UNESCAPED_UNICODE), 'cur' => $cur, 'issuedTs' => $now, 'updatedAt' => now_iso()], ['id' => (int)$s['id']]);
    $s = db_row('SELECT * FROM study_hours_log WHERE id = ?', [(int)$s['id']]);
    return ['ok' => true, 'session' => sh_session_public($s), 'item' => $item];
}
/** The same item, unanswered and with no clock on it, to be asked again. */
function sh_fresh(array $it): array { unset($it['issuedTs'], $it['given'], $it['secs'], $it['earned'], $it['flag'], $it['counted'], $it['right'], $it['at']); return $it + ['again' => true]; }
function sh_next_index(array $items): int { foreach ($items as $k => $i) if (!isset($i['given'])) return $k; return count($items); }

/**
 * member.studyhours.answer — {sessionId, idx, answer, pasted}. Marked here, timed here, counted here.
 * Returns the verdict on this item, the next item, and the session's evidence so far.
 */
function member_studyhours_answer(array $p): array {
    $m = sh_member((string)($p['memberId'] ?? '')); if (!$m) return ['ok' => false, 'error' => 'not_ngg_member'];
    $s = db_row('SELECT * FROM study_hours_log WHERE sessionId = ? LIMIT 1', [(string)($p['sessionId'] ?? '')]);
    if (!$s || (string)$s['memberId'] !== (string)$m['memberId']) return ['ok' => false, 'error' => 'not_found'];
    if (!in_array((string)$s['status'], ['started', 'partial'], true)) return ['ok' => false, 'error' => 'not_started'];
    if ((string)$s['slotDate'] !== sh_lagos_date(sh_now())) return ['ok' => false, 'error' => 'day_over'];
    $items = sh_items($s); $idx = (int)($p['idx'] ?? -1);
    if ($idx !== (int)$s['cur'] || !isset($items[$idx]) || isset($items[$idx]['given'])) return ['ok' => false, 'error' => 'stale_item'];
    $given = mb_substr(trim((string)($p['answer'] ?? '')), 0, SH_ANSWER_MAX);
    if ($given === '') return ['ok' => false, 'error' => 'answer_needed'];
    $it = $items[$idx]; $now = sh_now();
    $secs = max(0, $now - (int)($it['issuedTs'] ?? $now));
    $words = count(sh_words($given)); $pasted = max(0, (int)($p['pasted'] ?? 0));

    // Anything typed in a box can be a disclosure: people answer it, a model never sees it.
    if (in_array($it['kind'], ['recall', 'explain', 'makeq', 'guide'], true) && function_exists('safeguard_check') && ($sg = safeguard_check($given, $m, 'Study Hours')))
        return ['ok' => true, 'safeguarding' => true, 'told' => $sg['told'], 'message' => $sg['reply']];

    $flag = '';
    $blank = (bool)preg_match(SH_BLANK_RE, $given);
    if ($pasted > 0) $flag = 'pasted';
    elseif ($secs < SH_MIN_SECS) $flag = 'too_fast';
    elseif ($words >= SH_TYPED_MIN_WORDS && $secs < $words * SH_SECS_PER_WORD) $flag = 'too_fast';

    $res = ['right' => null, 'feedback' => '', 'expected' => '', 'counted' => false];
    if ($flag === '' && !$blank) {
        switch ($it['kind']) {
            case 'recall':
                $min = (int)($it['min'] ?? SH_RECALL_MIN_WORDS);
                if ($words < $min) return ['ok' => false, 'error' => 'too_short', 'detail' => 'Write at least ' . $min . ' words — everything you can remember counts.', 'words' => $words];
                $r = sh_mark_recall($it, $given);
                $res = ['right' => null, 'feedback' => $r['feedback'], 'expected' => $r['missing'] ? 'Worth revising: ' . implode('; ', $r['missing']) : '', 'counted' => true, 'score' => $r['score']];
                if ((int)$s['recallScore'] < 0 || $r['score'] > (int)$s['recallScore']) $s['recallScore'] = $r['score'];
                break;
            case 'explain':
                $r = sh_mark_explain($it, $given);
                if (!$r['ok'] && ($r['how'] ?? '') !== 'ai') return ['ok' => false, 'error' => 'not_yet', 'detail' => $r['why']];   // a fixable shortfall: keep writing
                $res = ['right' => $r['ok'], 'feedback' => $r['why'], 'expected' => '', 'counted' => true];
                if ($r['ok']) $s['explained'] = 1;
                break;
            case 'guide':
                if ($words < (int)($it['min'] ?? 10)) return ['ok' => false, 'error' => 'too_short', 'detail' => 'Write at least ' . (int)($it['min'] ?? 10) . ' words, with an example.', 'words' => $words];
                $r = sh_mark_guide($it, $given);
                $res = ['right' => $r['right'], 'feedback' => $r['feedback'], 'expected' => $r['expected'], 'counted' => true];
                break;
            case 'lab':
                $r = sh_mark_lab($it, $given);
                $res = ['right' => $r['right'], 'feedback' => $r['right'] ? 'Right.' : 'Not quite.', 'expected' => $r['expected'], 'why' => $r['why'], 'counted' => true, 'math' => true];
                break;
            case 'makeq':
                if ($words < (int)($it['min'] ?? 15)) return ['ok' => false, 'error' => 'too_short', 'detail' => 'Write the question AND its full answer.'];
                $res = ['right' => null, 'feedback' => 'Saved. Ask a friend or your mentor to try your question on Saturday.', 'expected' => '', 'counted' => true];
                break;
            default:   // question | card
                $r = sh_mark_short($it, $given);
                $res = ['right' => $r['right'], 'feedback' => (string)($r['feedback'] ?? ($r['right'] ? 'Right.' : 'Not quite.')),
                        'expected' => (string)$it['key'], 'why' => (string)($it['why'] ?? ''), 'counted' => true];
                if ($it['kind'] === 'card' && function_exists('study_schedule')) {
                    $c = db_row('SELECT * FROM study_cards WHERE cardId = ? AND memberId = ? LIMIT 1', [(string)$it['cardId'], (string)$m['memberId']]);
                    if ($c) db_update('study_cards', study_schedule($c, $r['right'] ? 2 : 0, time()) + ['reviewedAt' => now_iso()], ['id' => (int)$c['id']]);   // graded by the server, not the child
                }
        }
    } elseif ($blank) {
        $exp = $it['kind'] === 'lab' && function_exists('mlb_answer_text') ? mlb_answer_text((array)$it['lab'])
             : ($it['kind'] === 'guide' && ($nt = sh_nerdc($it)) ? 'The curriculum covers: ' . implode('; ', array_slice((array)$nt['content'], 0, 3)) : (string)($it['key'] ?? ''));
        $res = ['right' => false, 'feedback' => 'That is honest. Here is the answer — say it to yourself, it will come back later.',
                'expected' => $exp, 'why' => (string)($it['why'] ?? ''), 'counted' => false, 'math' => $it['kind'] === 'lab'];
        if (in_array($it['kind'], ['question', 'card', 'explain', 'guide', 'lab'], true)) $items[] = sh_fresh($it);   // asked again later in the hour
        // "I don't remember" on the cold recall is an honest answer: recorded as 0%, which is what the family sees.
        if ($it['kind'] === 'recall' && (int)$s['recallScore'] < 0) { $s['recallScore'] = 0; $res['feedback'] = 'Honest. Recall scored 0% — the questions next will show you what to learn.'; }
    }
    // A pasted or rushed recall or explanation is asked again: without it the hour could never count.
    if ($flag !== '' && in_array($it['kind'], ['recall', 'explain'], true)) $items[] = sh_fresh($it);

    $earn = $flag !== '' ? 0 : ($blank ? min($secs, SH_BLANK_SECS) : min($secs, SH_ITEM_CAP_SECS));
    if (isset($it['againId']) && $flag === '' && function_exists('sh_again_outcome')) {
        $st = sh_again_outcome((string)$m['memberId'], (int)$it['againId'], $blank ? false : $res['right'], (string)$s['slotDate']);
        if ($st !== '') $res['again'] = $st;
    }
    $items[$idx] = $it + ['given' => $given, 'secs' => $secs, 'earned' => $earn, 'flag' => $flag, 'counted' => $res['counted'] && $flag === '', 'right' => $res['right'], 'at' => now_iso()];
    if ($flag === '' && !$blank) {
        $s['attempts'] = (int)$s['attempts'] + 1;
        if ($res['right'] === true) $s['correct'] = (int)$s['correct'] + 1;
    }
    $s['activeSecs'] = (int)$s['activeSecs'] + $earn;
    if ($flag !== '') $s['flags'] = (int)$s['flags'] + 1;

    // What next: the explanation once a third of the time is in; more questions when the queue runs low.
    $t = sh_targets($s);
    $hasExplain = (bool)array_filter($items, static fn($i) => $i['kind'] === 'explain' && empty($i['flag']));
    if ($t['explain'] && !(int)$s['explained'] && !$hasExplain && (int)$s['activeSecs'] >= $t['secs'] / 3) {
        $topics = sh_topics_current((string)$m['memberId'], (string)$s['slotDate'])['topics'];
        array_splice($items, $idx + 1, 0, [sh_item_explain(sh_topic_pick($topics, 0))]);
    } elseif ($t['explain'] && !(int)$s['explained'] && $it['kind'] === 'explain' && $flag === '' && !$blank && $res['right'] === false) {
        $topics = sh_topics_current((string)$m['memberId'], (string)$s['slotDate'])['topics'];
        $items[] = sh_item_explain(sh_topic_pick($topics, 1));   // not accepted: another go later, on the next topic if there is one
    }
    $next = sh_next_index($items);
    if ($next >= count($items) && count($items) < SH_MAX_ITEMS) { foreach (sh_refill($m, $s, $items) as $n) $items[] = $n; }
    $nextItem = $next < count($items) ? sh_issue($items, $next, $now) : null;

    $status = sh_missing($s) ? 'started' : 'done';
    db_update('study_hours_log', ['itemsJson' => json_encode($items, JSON_UNESCAPED_UNICODE), 'cur' => $nextItem ? $next : -1, 'issuedTs' => $now,
        'attempts' => (int)$s['attempts'], 'correct' => (int)$s['correct'], 'activeSecs' => (int)$s['activeSecs'], 'recallScore' => (int)$s['recallScore'],
        'explained' => (int)$s['explained'], 'flags' => (int)$s['flags'], 'status' => $status,
        'finishedAt' => $status === 'done' && (string)$s['finishedAt'] === '' ? now_iso() : (string)$s['finishedAt'], 'updatedAt' => now_iso()], ['id' => (int)$s['id']]);
    if ($status === 'done' && (string)$s['status'] !== 'done') sh_on_done($m, $s);
    $s = db_row('SELECT * FROM study_hours_log WHERE id = ?', [(int)$s['id']]);
    if (!$nextItem && function_exists('sh_again_collect')) { sh_again_collect($s); $s = db_row('SELECT * FROM study_hours_log WHERE id = ?', [(int)$s['id']]); }
    $verdict = $flag === 'pasted' ? 'Pasted answers do not count. Type it yourself.'
             : ($flag === 'too_fast' ? 'That came in faster than anyone can read and type it, so it does not count.' : '');
    return ['ok' => true, 'result' => $res + ['flag' => $flag, 'note' => $verdict], 'item' => $nextItem, 'session' => sh_session_public($s)];
}

/** member.studyhours.finish — stop for today. Counts only if it is evidenced; otherwise it is partial and says why. */
function member_studyhours_finish(array $p): array {
    $m = sh_member((string)($p['memberId'] ?? '')); if (!$m) return ['ok' => false, 'error' => 'not_ngg_member'];
    $s = db_row('SELECT * FROM study_hours_log WHERE sessionId = ? LIMIT 1', [(string)($p['sessionId'] ?? '')]);
    if (!$s || (string)$s['memberId'] !== (string)$m['memberId']) return ['ok' => false, 'error' => 'not_found'];
    if ((string)$s['status'] === 'done') return ['ok' => true, 'session' => sh_session_public($s), 'again' => sh_again_for($s)];
    if ((string)$s['status'] !== 'started') return ['ok' => false, 'error' => 'not_started'];
    $status = sh_missing($s) ? 'partial' : 'done';
    db_update('study_hours_log', ['status' => $status, 'cur' => -1, 'finishedAt' => now_iso(), 'updatedAt' => now_iso()], ['id' => (int)$s['id']]);
    if ($status === 'done') sh_on_done($m, $s);
    $s = db_row('SELECT * FROM study_hours_log WHERE id = ?', [(int)$s['id']]);
    if (function_exists('sh_again_collect')) sh_again_collect($s);
    return ['ok' => true, 'session' => sh_session_public($s), 'again' => sh_again_for($s)];
}

/** What an hour sent on to the next study day, for its finish screen. */
function sh_again_for(array $s): ?array {
    return function_exists('sh_again_view') ? sh_again_view((string)$s['memberId'], (string)$s['slotDate'], (string)$s['sessionId'])['next'] : null;
}

/** A counted hour: the family hears it in the child's own words, and the plan's weekly counter moves. */
function sh_on_done(array $m, array $s): void {
    audit('studyhours.done', (string)$m['memberId'], (string)$m['memberId'], ['date' => (string)$s['slotDate'], 'mins' => intdiv((int)$s['activeSecs'], 60), 'attempts' => (int)$s['attempts']]);
    $first = trim(explode(' ', (string)$m['fullName'])[0] ?? '') ?: 'Your child';
    $ct = function_exists('dues_contacts') ? dues_contacts($m) : ['guardianIds' => []];
    $txt = $first . ' finished today\'s study hour: ' . intdiv((int)$s['activeSecs'], 60) . ' minutes answering, ' . (int)$s['attempts'] . ' answers'
         . ((int)$s['attempts'] ? ', ' . (int)round((int)$s['correct'] * 100 / max(1, (int)$s['attempts'])) . '% right' : '') . '.';
    foreach ($ct['guardianIds'] as $gid) if (function_exists('family_notice_add')) family_notice_add($gid, 'study-hour', 'done:' . (string)$s['sessionId'], 'Study hour done', $txt, 'NGG');
}

/* ── The family's ops ───────────────────────────────────────────────────── */

function family_studyhours_get(array $p): array {
    $m = function_exists('family_ward_member') ? family_ward_member($p) : null;
    if (!$m || !sh_member((string)$m['memberId'])) return ['ok' => false, 'error' => 'not_found'];
    return ['ok' => true, 'name' => (string)$m['fullName']] + sh_view($m);
}
/* A parent reads and excuses. Times and topics are the child's (owner, 22 Dec 2026: "the kids do"). */
/** family.studyhours.excuse — only a parent excuses a day, with a reason, and only one not yet done. */
function family_studyhours_excuse(array $p): array {
    $m = function_exists('family_ward_member') ? family_ward_member($p) : null;
    if (!$m || !sh_member((string)$m['memberId'])) return ['ok' => false, 'error' => 'not_found'];
    $date = (string)($p['date'] ?? sh_lagos_date(sh_now()));
    if (!preg_match('/^\d{4}-\d{2}-\d{2}$/', $date)) return ['ok' => false, 'error' => 'bad_date'];
    $reason = sh_clean_line((string)($p['reason'] ?? ''), 200);
    if (mb_strlen($reason) < 3) return ['ok' => false, 'error' => 'reason_needed'];
    $s = sh_session_for($m, $date);
    if (!$s) return ['ok' => false, 'error' => 'no_study_that_day'];
    return sh_excuse($s, (string)$p['guardianId'], $reason);
}
function sh_excuse(array $s, string $by, string $reason): array {
    if ((string)$s['status'] === 'done') return ['ok' => false, 'error' => 'already_done'];
    $today = sh_lagos_date(sh_now());
    if ((string)$s['slotDate'] < gmdate('Y-m-d', strtotime($today . 'T12:00:00Z') - 2 * 86400)) return ['ok' => false, 'error' => 'too_old'];
    db_update('study_hours_log', ['status' => 'excused', 'excusedBy' => $by, 'note' => $reason, 'cur' => -1, 'updatedAt' => now_iso()], ['id' => (int)$s['id']]);
    audit('studyhours.excused', $by, (string)$s['memberId'], ['date' => (string)$s['slotDate'], 'reason' => $reason]);
    return ['ok' => true];
}

/* ── Staff ──────────────────────────────────────────────────────────────── */

function admin_studyhours_policy(array $p): array {
    $g = admin_cap_gate_any($p, ['settings', 'curriculum']); if (!$g['ok']) return $g;
    return ['ok' => true, 'policy' => sh_policy(), 'defaults' => sh_policy_defaults()];
}
/** admin.studyhours.policy.save — the owner's rule, in numbers. `settings` only: it binds every family. */
function admin_studyhours_policy_save(array $p): array {
    $g = admin_cap_gate($p, 'settings'); if (!$g['ok']) return $g;
    $in = is_array($p['policy'] ?? null) ? $p['policy'] : [];
    if (isset($in['weekendMinutes']) && (int)$in['weekendMinutes'] < 30) return ['ok' => false, 'error' => 'weekend_minimum', 'detail' => 'The weekend hour is compulsory: at least 30 minutes.'];
    setting_set(SH_POLICY_KEY, array_intersect_key($in, sh_policy_defaults()), (string)$g['requester']['memberId']);
    audit('studyhours.policy', (string)$g['requester']['memberId'], '', ['policy' => sh_policy()]);
    return ['ok' => true, 'policy' => sh_policy()];
}
/**
 * admin.studyhours.overview {weekOf?, centre?} — per member for one week: owed, done, partial, missed, excused,
 * minutes, and the ones to call. Scoped per row to the admin's centres. One grouped query, never one per member.
 */
function admin_studyhours_overview(array $p): array {
    $g = admin_cap_gate_any($p, ['people', 'club', 'curriculum']); if (!$g['ok']) return $g;
    $w = sh_week_start(preg_match('/^\d{4}-\d{2}-\d{2}$/', (string)($p['weekOf'] ?? '')) ? (string)$p['weekOf'] : sh_lagos_date(sh_now()));
    $end = gmdate('Y-m-d', strtotime($w . 'T12:00:00Z') + 7 * 86400);
    $centre = trim((string)($p['centre'] ?? ''));
    $agg = [];
    foreach (db_all("SELECT memberId, SUM(status='done') done, SUM(status='partial') part, SUM(status='missed') missed, SUM(status='excused') excused,
                            SUM(activeSecs) secs, SUM(attempts) att, SUM(correct) cor FROM study_hours_log WHERE slotDate >= ? AND slotDate < ? GROUP BY memberId", [$w, $end]) as $r)
        $agg[(string)$r['memberId']] = $r;
    $rows = [];
    foreach (db_all("SELECT memberId, fullName, centre, displayId FROM members WHERE COALESCE(role,'member') = 'member' AND COALESCE(type,'NGG') <> 'Summer'
                     AND COALESCE(status,'active') IN ('active','') ORDER BY fullName LIMIT 3000") as $mm) {
        if ($centre !== '' && (string)$mm['centre'] !== $centre) continue;
        if (!admin_centre_allowed($g['requester'], (string)$mm['centre'])) continue;
        $a = $agg[(string)$mm['memberId']] ?? null;
        $rows[] = ['memberId' => (string)$mm['memberId'], 'name' => (string)$mm['fullName'], 'centre' => (string)$mm['centre'], 'displayId' => (string)$mm['displayId'],
            'done' => (int)($a['done'] ?? 0), 'partial' => (int)($a['part'] ?? 0), 'missed' => (int)($a['missed'] ?? 0), 'excused' => (int)($a['excused'] ?? 0),
            'minutes' => intdiv((int)($a['secs'] ?? 0), 60), 'attempts' => (int)($a['att'] ?? 0), 'correct' => (int)($a['cor'] ?? 0)];
    }
    $owed = count(sh_owed(sh_policy()));
    $call = array_values(array_filter($rows, static fn($r) => $r['missed'] >= 2));
    return ['ok' => true, 'weekOf' => $w, 'owed' => $owed, 'members' => $rows, 'toCall' => count($call),
            'totals' => ['members' => count($rows), 'onTrack' => count(array_filter($rows, static fn($r) => $r['done'] + $r['excused'] >= $owed)),
                         'minutes' => array_sum(array_column($rows, 'minutes'))]];
}

/* ── The reminder ladder (webcron, every five minutes) ─────────────────── */

/**
 * For today's owed sessions: T−remindBefore the child; T+nudgeAfter, still not started, the child again;
 * T+parentAfter, still not started, the family — with buttons. At most three messages a day about one hour,
 * none in quiet hours (a stage that falls in them is passed, never sent late at night). Yesterday's sessions
 * that never counted are closed as missed or partial. Each stage is claimed with a conditional UPDATE first,
 * so two ticks running together send once.
 */
function sh_tick(?int $now = null, int $limit = 400): array {
    $now = $now ?? sh_now(); $pol = sh_policy();
    $out = ['made' => 0, 'child' => 0, 'nudge' => 0, 'family' => 0, 'closed' => 0, 'reports' => 0];
    if (!$pol['on']) return $out;
    $today = sh_lagos_date($now); $dow = sh_lagos_dow($today);

    // Close what is past: a day that ended without the hour counting.
    $out['closed'] += db_exec("UPDATE study_hours_log SET status = 'missed', cur = -1, updatedAt = ? WHERE slotDate < ? AND status = 'due'", [now_iso(), $today]);
    $out['closed'] += db_exec("UPDATE study_hours_log SET status = 'partial', cur = -1, updatedAt = ? WHERE slotDate < ? AND status = 'started'", [now_iso(), $today]);
    $out['again'] = function_exists('sh_again_tick') ? sh_again_tick($today, $limit) : 0;   // yesterday's misses, for the next study day

    $owed = sh_owed($pol);
    if (isset($owed[$dow])) {
        // Make today's rows for members who have none yet: slots read once, not once per member.
        $have = []; foreach (db_all('SELECT memberId FROM study_hours_log WHERE slotDate = ?', [$today]) as $r) $have[(string)$r['memberId']] = true;
        $chosen = []; foreach (db_all('SELECT memberId, startHm FROM study_hours_slots WHERE dow = ?', [$dow]) as $r) if (sh_hm_ok((string)$r['startHm'])) $chosen[(string)$r['memberId']] = (string)$r['startHm'];
        $default = $dow >= 6 ? $pol['defaultWeekend'] : $pol['defaultWeekday'];
        foreach (db_all("SELECT memberId FROM members WHERE COALESCE(role,'member') = 'member' AND COALESCE(type,'NGG') <> 'Summer' AND COALESCE(status,'active') IN ('active','') LIMIT 5000") as $m) {
            $mid = (string)$m['memberId'];
            if (isset($have[$mid])) continue;
            if ($out['made'] >= $limit) break;
            try {
                db_insert('study_hours_log', sh_new_row($mid, $today, $dow, $chosen[$mid] ?? $default, $owed[$dow]));
                $out['made']++;
            } catch (Throwable $e) { /* made alongside */ }
        }
        $quiet = sh_quiet($pol, $now);
        foreach (db_all("SELECT * FROM study_hours_log WHERE slotDate = ? AND status = 'due' AND stage < 3 LIMIT " . (int)$limit, [$today]) as $s) {
            $start = sh_ts($today, sh_start_hm($s));
            $stage = (int)$s['stage'];
            $want = $now >= $start + $pol['parentAfter'] * 60 ? 3 : ($now >= $start + $pol['nudgeAfter'] * 60 ? 2 : ($now >= $start - $pol['remindBefore'] * 60 ? 1 : 0));
            if ($want <= $stage) continue;
            if (db_exec('UPDATE study_hours_log SET stage = ? WHERE id = ? AND stage = ?', [$want, (int)$s['id'], $stage]) < 1) continue;   // claimed by another tick
            if ($quiet) continue;
            $m = sh_member((string)$s['memberId']); if (!$m) continue;
            if ($want === 1) { sh_tell_child($m, $s, 'remind'); $out['child']++; }
            elseif ($want === 2) { sh_tell_child($m, $s, 'nudge'); $out['nudge']++; }
            else { sh_tell_family($m, $s); $out['family']++; }
        }
    }
    $out['reports'] = sh_weekly_reports($now, $pol);
    return $out;
}

function sh_topic_line(string $mid, string $date): string {
    $t = sh_topics_current($mid, $date)['topics'];
    return $t ? ' Today: ' . $t[0]['subject'] . ' — ' . $t[0]['topic'] . '.' : ' First, tell it what school taught this week.';
}
function sh_tell_child(array $m, array $s, string $which): void {
    $at = sh_start_hm($s); $mins = (int)$s['minutes'];
    $title = $which === 'remind' ? 'Study hour at ' . $at : 'Your study hour has not started';
    $body = ($which === 'remind' ? $mins . ' minutes, from ' . $at . '.' : 'It was due at ' . $at . '. Start now — it only counts when you do it.') . sh_topic_line((string)$m['memberId'], (string)$s['slotDate']);
    if (function_exists('push_notification')) {
        try { push_notification((string)$m['memberId'], ['kind' => 'study', 'title' => $title, 'body' => $body, 'linkPage' => 'learn', 'linkRef' => 'hour',
            'groupKey' => 'study-hour:' . (string)$s['slotDate'], 'actionLabel' => 'Start']); } catch (Throwable $e) {}
    }
    $phone = function_exists('sms_normalize') ? sms_normalize((string)($m['phone'] ?? '')) : '';
    $parent = function_exists('sms_normalize') ? sms_normalize((string)($m['parentPhone'] ?? '')) : '';
    // WhatsApp only to the child's OWN number: the parent's phone hears from us when something is wrong, not every day.
    if ($phone !== '' && $phone !== $parent && function_exists('kapso_on') && kapso_on() && !kapso_opted_out($phone)) {
        $sid = (string)$s['sessionId'];
        $btn = [['sh:start:' . $sid, 'Start now']];
        if ((string)$s['movedTo'] === '') $btn[] = ['sh:later:' . $sid, 'An hour later'];
        $btn[] = ['sh:cant:' . $sid, 'I can\'t today'];
        try { kapso_send_buttons($phone, $title . '. ' . $body, $btn, 'study-hour'); } catch (Throwable $e) {}
    }
}
function sh_tell_family(array $m, array $s, string $why = 'late'): void {
    $first = trim(explode(' ', (string)$m['fullName'])[0] ?? '') ?: 'Your child';
    $at = sh_start_hm($s); $sid = (string)$s['sessionId'];
    $title = $why === 'cant' ? $first . ' says they can\'t do today\'s study hour' : $first . ' has not started today\'s study hour';
    $text = $why === 'cant' ? 'Only you can excuse a study hour. If there is a good reason, tap Excuse; otherwise tap Remind them.'
          : 'It was due at ' . $at . ' (' . (int)$s['minutes'] . ' minutes). It counts only when they answer the questions themselves.';
    $ct = function_exists('dues_contacts') ? dues_contacts($m) : ['guardianIds' => [], 'phones' => []];
    foreach ($ct['guardianIds'] as $gid) if (function_exists('family_notice_add')) family_notice_add($gid, 'study-hour', $why . ':' . $sid, $title, $text, 'NGG');
    foreach ($ct['phones'] as $ph) {
        if (function_exists('kapso_on') && kapso_on() && !kapso_opted_out($ph)) {
            try { kapso_send_buttons($ph, $title . '. ' . $text, [['sh:nudge:' . $sid, 'Remind them'], ['sh:moved:' . $sid, 'Later today'], ['sh:excuse:' . $sid, 'Excuse today']], 'study-hour'); continue; } catch (Throwable $e) {}
        }
        if (function_exists('telegram_send_to_phone')) { try { telegram_send_to_phone($ph, $title . ' — ' . $text); } catch (Throwable $e) {} }
    }
}

/**
 * A WhatsApp tap on one of our buttons. Acts only when the phone that tapped belongs to the child of that
 * session (start, later, can't) or to their family (remind, later, excuse) — anybody else's tap is not handled
 * and goes to the inbox like any message. The child cannot excuse: "I can't" asks the parent.
 */
function sh_wa_inbound(string $e164, array $msg, string $text): array {
    [$id] = function_exists('kapso_button_of') ? kapso_button_of($msg) : ['', ''];
    if (!preg_match('/^sh:(start|later|cant|nudge|moved|excuse):(SH-[A-F0-9]{6,})$/', (string)$id, $mm)) return ['handled' => false];
    $s = db_row('SELECT * FROM study_hours_log WHERE sessionId = ? LIMIT 1', [$mm[2]]);
    $m = $s ? sh_member((string)$s['memberId']) : null;
    if (!$s || !$m) return ['handled' => false];
    $tail = static fn(string $p) => substr(preg_replace('/\D/', '', $p), -10);
    $isChild = $tail((string)($m['phone'] ?? '')) !== '' && $tail((string)$m['phone']) === $tail($e164) && $tail((string)$m['phone']) !== $tail((string)($m['parentPhone'] ?? ''));
    $isFamily = false;
    foreach ((function_exists('dues_contacts') ? dues_contacts($m)['phones'] : []) as $ph) if ($tail($ph) === $tail($e164)) $isFamily = true;
    $act = $mm[1]; $reply = '';
    if ($isChild && $act === 'start') $reply = 'Open your NGG app → Learn → Study hour. It counts when you answer the questions.';
    elseif ($isChild && $act === 'later') { $r = sh_move_later($s, 'member'); $reply = $r['ok'] ? 'Moved to ' . $r['start'] . '. That is the only move today.' : ($r['detail'] ?? 'It cannot be moved now.'); }
    elseif ($isChild && $act === 'cant') { sh_tell_family($m, $s, 'cant'); $reply = 'We have asked your parent. Only they can excuse a study hour.'; }
    elseif ($isFamily && $act === 'nudge') { sh_tell_child($m, $s, 'nudge'); $reply = 'Done — we have reminded them.'; }
    elseif ($isFamily && $act === 'moved') { $r = sh_move_later($s, 'guardian'); $reply = $r['ok'] ? 'Moved to ' . $r['start'] . ' today.' : ($r['detail'] ?? 'It cannot be moved now.'); }
    elseif ($isFamily && $act === 'excuse') { $r = sh_excuse($s, 'whatsapp:' . $e164, 'Excused by a parent on WhatsApp'); $reply = $r['ok'] ? 'Excused for today. Thank you for telling us.' : 'It is already done, or too old to excuse.'; }
    else return ['handled' => false];
    if ($reply !== '' && function_exists('kapso_send_text')) { try { kapso_send_text($e164, $reply); } catch (Throwable $e) {} }
    return ['handled' => true, 'action' => $act];
}

/** Sunday evening: each family gets the week in evidence, once (claimed in member_state). */
function sh_weekly_reports(int $now, array $pol, int $limit = 200): int {
    $today = sh_lagos_date($now);
    if (sh_lagos_dow($today) !== (int)$pol['weeklyReportDow'] || sh_lagos_min($now) < sh_hm_min($pol['weeklyReportAt']) || sh_quiet($pol, $now)) return 0;
    $w = sh_week_start($today); $key = 'sh.week.' . $w; $sent = 0;
    foreach (db_all("SELECT DISTINCT memberId FROM study_hours_log WHERE slotDate >= ? AND slotDate <= ?", [$w, $today]) as $r) {
        if ($sent >= $limit) break;
        $mid = (string)$r['memberId'];
        try { db_insert('member_state', ['memberId' => $mid, 'stateKey' => $key, 'stateValue' => now_iso(), 'updatedAt' => now_iso()]); }
        catch (Throwable $e) { continue; }   // already sent
        $m = sh_member($mid); if (!$m) continue;
        $sum = sh_week_summary($mid, $w); $c = $sum['counts'];
        $first = trim(explode(' ', (string)$m['fullName'])[0] ?? '') ?: 'Your child';
        $text = $first . '\'s study hours this week: ' . $c['done'] . ' of ' . $sum['owed'] . ' done'
            . ($c['partial'] ? ', ' . $c['partial'] . ' started but not finished' : '') . ($c['missed'] ? ', ' . $c['missed'] . ' missed' : '') . ($c['excused'] ? ', ' . $c['excused'] . ' excused' : '')
            . '. ' . $sum['minutes'] . ' minutes answering, ' . $sum['attempts'] . ' answers' . ($sum['accuracy'] !== null ? ' (' . $sum['accuracy'] . '% right)' : '')
            . ($sum['recall'] !== null ? '; remembered ' . $sum['recall'] . '% of the week\'s lessons cold.' : '.');
        $ct = function_exists('dues_contacts') ? dues_contacts($m) : ['guardianIds' => [], 'phones' => []];
        foreach ($ct['guardianIds'] as $gid) if (function_exists('family_notice_add')) family_notice_add($gid, 'study-hour', 'week:' . $w, 'Study hours this week', $text, 'NGG');
        foreach ($ct['phones'] as $ph) if (function_exists('telegram_send_to_phone')) { try { telegram_send_to_phone($ph, $text); } catch (Throwable $e) {} }
        if (function_exists('push_notification')) { try { push_notification($mid, ['kind' => 'study', 'title' => 'Your study week', 'body' => $c['done'] . ' of ' . $sum['owed'] . ' study hours done. ' . $sum['minutes'] . ' minutes, ' . $sum['attempts'] . ' answers.', 'linkPage' => 'learn', 'linkRef' => 'hour']); } catch (Throwable $e) {} }
        $sent++;
    }
    return $sent;
}
