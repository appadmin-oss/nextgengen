<?php
/**
 * NGG Online: the attendance standard, the missed-class ladder and the check after each live class
 * (owner, 25 Dec 2026: "3 of 4 classes"; "ladder, then review"; "recall check after class").
 *
 * Attendance standard. A live class an online member was due at counts as attended when they joined it
 * through the portal (online_class_joins — joining is the record), and as LATE when they joined more than
 * ONLINE_LATE_MINUTES after it began. Cancelled classes, and classes while live classes were paused for an
 * unpaid account, are not counted. The standard is ONLINE_STANDARD_PCT of the classes due in a calendar month.
 * An online member is never under the centre attendance policy (policy.php: centre_is_online) and never gets
 * an infraction, a fine or a suspension from this file.
 *
 * The ladder, on consecutive missed classes (across every class of theirs, newest first; an approved absence
 * does not break nor extend it):
 *   2  the family, the child and the mentor are told        (online_class notice)
 *   3  a call task for the mentor (mentor_tasks 'online_call'), or for staff when there is no mentor
 *   4  a written warning to the parent, recorded            (online_marks 'warning')
 *   5+ a review by a person                                  (online_marks 'review', staff alerted)
 * Each step happens once per run of misses; attending ends the run. Nothing removes a child.
 *
 * The class check. After a class ends, a member who joined it (or can watch its recording) answers up to
 * ONLINE_CHECK_MAX questions on the lesson the class taught — the lesson's own checks (curriculum_checks),
 * marked by the curriculum's own marker. With no checks on the lesson, two recall prompts stand in. An answer
 * AI cannot mark (AI off, busy, unsure) is marked by plain rules, never left as a hole. Scores reach the
 * mentor (a weak one is pushed) and the family (the monthly report).
 */

const ONLINE_LATE_MINUTES = 10;
const ONLINE_STANDARD_PCT = 75;          // 3 of 4
const ONLINE_LADDER = [2 => 'told', 3 => 'call', 4 => 'warning', 5 => 'review'];
const ONLINE_CHECK_MAX = 3;
const ONLINE_CHECK_HOURS = 72;           // the check stays open this long after the class ends
const ONLINE_CHECK_WEAK = 50;            // the mentor is told below this
const ONLINE_CHECK_PROMPTS = [
    ['id' => 'learned', 'prompt' => 'Write two things you learned in this class, in your own words.', 'min' => 40],
    ['id' => 'question', 'prompt' => 'What is one thing from this class you want to understand better, and why?', 'min' => 25],
];

/**
 * Every class occurrence an online member was due at between two times: [classId, title, date, start, end,
 * attended, late, joinedAt, cancelled, excused]. One query for joins, one for sessions.
 */
function online_member_occurrences(array $m, int $from, int $to): array {
    $mid = (string)$m['memberId'];
    $courses = function_exists('fees_online_courses') ? fees_online_courses($m) : [];
    $mine = array_values(array_filter(online_classes_active(), static fn($c) => online_class_for($c, $courses, $mid)));
    if (!$mine) return [];
    $ids = array_map(static fn($c) => (string)$c['classId'], $mine);
    $fromDate = online_lagos($from)->format('Y-m-d');
    $sess = online_class_session_rows($ids, $fromDate);
    $in = implode(',', array_fill(0, count($ids), '?'));
    $joins = [];
    foreach (db_all("SELECT classId, sessionDate, joinedAt FROM online_class_joins WHERE memberId = ? AND classId IN ($in) AND sessionDate >= ?",
                    array_merge([$mid], $ids, [$fromDate])) as $r) $joins[(string)$r['classId'] . '|' . (string)$r['sessionDate']] = (string)$r['joinedAt'];
    $joinedFirst = (string)($m['createdAt'] ?? '');
    $out = [];
    foreach ($mine as $c) {
        foreach (online_class_occurrences($c, $from, $to) as $o) {
            if ($o['end'] > $to) continue;
            if ($joinedFirst !== '' && $o['start'] < (int)strtotime($joinedFirst)) continue;   // before they were a member
            $k = (string)$c['classId'] . '|' . $o['date'];
            $s = $sess[$k] ?? null;
            $at = $joins[$k] ?? '';
            $late = $at !== '' && (int)strtotime($at) > $o['start'] + ONLINE_LATE_MINUTES * 60;
            $cover = $at === '' && function_exists('member_absence_cover') ? (string)member_absence_cover($mid, $o['date']) : '';
            $out[] = ['classId' => (string)$c['classId'], 'title' => (string)$c['title'], 'course' => (string)$c['course'], 'date' => $o['date'],
                'start' => $o['start'], 'end' => $o['end'], 'attended' => $at !== '', 'late' => $late, 'joinedAt' => $at,
                'cancelled' => !empty($s['cancelled']), 'excused' => in_array($cover, ['approved', 'academic'], true)];
        }
    }
    usort($out, static fn($a, $b) => $a['start'] <=> $b['start']);
    return $out;
}

/** The classes that count: not cancelled. Excused ones count as neither attended nor missed. */
function online_counted(array $occ): array { return array_values(array_filter($occ, static fn($o) => !$o['cancelled'])); }

/** A month's attendance against the standard. `$month` is YYYY-MM (Lagos). */
function online_attendance_month(array $m, string $month, ?int $now = null): array {
    $now = $now ?? time();
    $start = online_lagos_midnight($month . '-01');
    $end = min($now, online_lagos_midnight(gmdate('Y-m-d', strtotime($month . '-01 12:00:00 UTC +1 month'))));
    $due = 0; $present = 0; $late = 0; $excused = 0; $register = [];
    foreach (online_counted(online_member_occurrences($m, $start, $end)) as $o) {
        if ($o['excused']) { $excused++; $register[] = $o + ['mark' => 'excused']; continue; }
        $due++;
        if ($o['attended']) { $present++; if ($o['late']) $late++; }
        $register[] = $o + ['mark' => $o['attended'] ? ($o['late'] ? 'late' : 'present') : 'missed'];
    }
    $pct = $due > 0 ? (int)round(100 * $present / $due) : null;
    $need = (int)ceil($due * ONLINE_STANDARD_PCT / 100);
    return ['month' => $month, 'due' => $due, 'present' => $present, 'late' => $late, 'missed' => $due - $present, 'excused' => $excused,
        'pct' => $pct, 'need' => $need, 'meets' => $due === 0 || $present >= $need, 'register' => $register];
}

/** Consecutive missed classes, newest first, and the date the run began. Excused classes are skipped. */
function online_missed_run(array $m, int $now): array {
    $occ = online_counted(online_member_occurrences($m, $now - 16 * 7 * 86400, $now));
    $n = 0; $since = '';
    for ($i = count($occ) - 1; $i >= 0; $i--) {
        $o = $occ[$i];
        if ($o['excused']) continue;
        if ($o['attended']) break;
        $n++; $since = $o['date'];
    }
    return ['missed' => $n, 'since' => $since];
}

function online_mark_add(string $memberId, string $kind, string $refKey, string $date, int $streak, string $note): bool {
    try {
        db_insert('online_marks', ['memberId' => $memberId, 'kind' => $kind, 'refKey' => mb_substr($refKey, 0, 120), 'date' => $date, 'streak' => $streak,
            'note' => mb_substr($note, 0, 400), 'createdAt' => now_iso(), 'resolvedAt' => '', 'resolvedBy' => '']);
        return true;
    } catch (Throwable $e) { return false; }   // UNIQUE(refKey): this step was taken for this run already
}

function online_mentor_row(string $memberId): ?array {
    return db_row("SELECT t.mentorId, t.memberId, t.fullName FROM mentor_assignments a JOIN mentors t ON t.mentorId = a.mentorId
                   WHERE a.memberId = ? AND a.status = 'active' LIMIT 1", [$memberId]) ?: null;
}

/** One member through the ladder. Returns the steps taken this time. */
function online_ladder_member(array $m, int $now): array {
    $mid = (string)$m['memberId'];
    if (online_access_state($m, $now)['state'] === 'paused') return [];   // they cannot join; the money side is talking to the family
    $run = online_missed_run($m, $now);
    if ($run['missed'] < 2) return [];
    $first = mp_first((string)$m['fullName']) ?: 'Your child';
    $today = online_lagos_today($now);
    $mentor = online_mentor_row($mid);
    $taken = [];
    foreach (ONLINE_LADDER as $at => $step) {
        if ($run['missed'] < $at) break;
        $ref = 'ladder:' . $step . ':' . $mid . ':' . $run['since'];
        if ($step === 'told') {
            $r = dues_notice_send($m, 'online_class', $ref, ['title' => 'We missed ' . $first . ' in class',
                'text' => $first . ' has missed the last ' . $run['missed'] . ' live classes. Is everything all right? The recordings are in their portal, and their mentor will check in. NGG Online asks for 3 of every 4 classes.',
                'member' => ['title' => 'We missed you in class', 'text' => 'You have missed your last ' . $run['missed'] . ' live classes. Catch up with the recordings, and see you at the next one.']]);
            if (!empty($r['sent']) || !empty($r['already'])) {
                if (!empty($r['sent']) && $mentor && (string)$mentor['memberId'] !== '' && function_exists('push_notification')) {
                    try { push_notification((string)$mentor['memberId'], ['kind' => 'mentor', 'title' => (string)$m['fullName'] . ' has missed ' . $run['missed'] . ' live classes',
                        'body' => 'A quick check-in this week?', 'linkPage' => 'mentees']); } catch (Throwable $e) {}
                }
                if (!empty($r['sent'])) $taken[] = $step;
            }
        } elseif ($step === 'call') {
            if (!online_mark_add($mid, 'call', $ref, $today, $run['missed'], 'Missed ' . $run['missed'] . ' live classes in a row since ' . $run['since'] . '.')) continue;
            db_insert('mentor_tasks', ['matchId' => '', 'memberId' => $mid, 'mentorId' => (string)($mentor['mentorId'] ?? ''), 'centre' => (string)$m['centre'],
                'kind' => 'online_call', 'owner' => $mentor ? 'mentor' : 'lead', 'dueOn' => gmdate('Y-m-d', strtotime($today . ' 12:00:00 UTC +3 days')),
                'status' => 'open', 'doneAt' => '', 'doneBy' => '', 'note' => 'Call the family: ' . $run['missed'] . ' live classes missed in a row.', 'createdAt' => now_iso()]);
            if ($mentor && (string)$mentor['memberId'] !== '' && function_exists('push_notification')) {
                try { push_notification((string)$mentor['memberId'], ['kind' => 'mentor', 'title' => 'Please call ' . $first . '’s family',
                    'body' => $first . ' has missed ' . $run['missed'] . ' live classes in a row. A call in the next three days, please.', 'linkPage' => 'mentees']); } catch (Throwable $e) {}
            } elseif (function_exists('ops_record')) {
                ops_record('warn', 'online_ladder', 'An online member who has missed ' . $run['missed'] . ' classes has no mentor to call the family', ['memberId' => $mid]);
            }
            $taken[] = $step;
        } elseif ($step === 'warning') {
            if (!online_mark_add($mid, 'warning', $ref, $today, $run['missed'], 'Written warning: ' . $run['missed'] . ' live classes missed in a row since ' . $run['since'] . '.')) continue;
            dues_notice_send($m, 'online_class', $ref, ['title' => 'A written warning about ' . $first . '’s attendance',
                'subject' => 'NGG Online: a written warning about ' . $first . '’s attendance',
                'text' => $first . ' has now missed ' . $run['missed'] . ' live classes in a row, since ' . preport_day($run['since']) . '. NGG Online asks every member to attend at least 3 of every 4 classes. '
                    . 'This is a written warning and it is on ' . $first . '’s record. If the classes are missed again, a member of staff will review ' . $first . '’s place with you. '
                    . 'If something is making the classes hard, reply to this message or tell the mentor: we would rather help than warn.',
                'member' => ['title' => 'A warning about your classes', 'text' => 'You have missed ' . $run['missed'] . ' live classes in a row. Your parent has been sent a written warning. Join the next class, and tell your mentor if something is in the way.']]);
            if (function_exists('audit')) audit('online.warning', 'system', $mid, ['missed' => $run['missed'], 'since' => $run['since']]);
            $taken[] = $step;
        } elseif ($step === 'review') {
            if (!online_mark_add($mid, 'review', $ref, $today, $run['missed'], 'For review: ' . $run['missed'] . ' live classes missed in a row since ' . $run['since'] . ', after a written warning.')) continue;
            if (function_exists('staff_inbox_alert')) {
                try { staff_inbox_alert('requests', ['who' => (string)$m['fullName'], 'what' => 'NGG Online: ' . $run['missed'] . ' live classes missed in a row, after a written warning. A review is needed.',
                    'centre' => (string)$m['centre']]); } catch (Throwable $e) {}
            }
            if (function_exists('audit')) audit('online.review', 'system', $mid, ['missed' => $run['missed'], 'since' => $run['since']]);
            $taken[] = $step;
        }
    }
    return $taken;
}

/** The ladder for every active online member (web-cron `online_ladder`, every few hours). */
function online_ladder_tick(?int $now = null, int $limit = 600): array {
    $now = $now ?? time();
    $name = online_centre_name();
    if ($name === '') return ['ok' => true, 'members' => 0];
    $n = 0; $steps = [];
    foreach (db_all("SELECT * FROM members WHERE centre = ? AND status = 'active' AND COALESCE(role,'member') = 'member' ORDER BY id LIMIT " . max(1, $limit), [$name]) as $m) {
        $n++;
        try { foreach (online_ladder_member($m, $now) as $s) $steps[$s] = ($steps[$s] ?? 0) + 1; }
        catch (Throwable $e) { error_log('[online_ladder] ' . $m['memberId'] . ': ' . $e->getMessage()); }
    }
    return ['ok' => true, 'members' => $n, 'steps' => $steps];
}

/** admin.online.marks — warnings and reviews, open first; {resolve: id, note} closes one (people cap). */
function admin_online_marks(array $p): array {
    $g = admin_cap_gate($p, 'people'); if (empty($g['ok'])) return $g;
    if (!empty($p['resolve'])) {
        $row = db_row('SELECT * FROM online_marks WHERE id = ?', [(int)$p['resolve']]);
        if (!$row) return ['ok' => false, 'error' => 'not_found'];
        if ((string)$row['resolvedAt'] !== '') return ['ok' => true, 'unchanged' => true];
        $note = trim((string)($p['note'] ?? ''));
        db_exec('UPDATE online_marks SET resolvedAt = ?, resolvedBy = ?, note = ? WHERE id = ?',
            [now_iso(), (string)$p['requesterId'], mb_substr((string)$row['note'] . ($note !== '' ? ' — ' . $note : ''), 0, 400), (int)$row['id']]);
        audit('online.mark.resolved', (string)$p['requesterId'], (string)$row['memberId'], ['kind' => (string)$row['kind']]);
        return ['ok' => true];
    }
    $rows = db_all("SELECT k.*, m.fullName FROM online_marks k LEFT JOIN members m ON m.memberId = k.memberId
                    ORDER BY CASE WHEN k.resolvedAt = '' THEN 0 ELSE 1 END, k.id DESC LIMIT 300");
    if (function_exists('admin_centre_allowed') && !admin_centre_allowed($g['requester'], online_centre_name())) $rows = [];
    return ['ok' => true, 'marks' => $rows, 'open' => count(array_filter($rows, static fn($r) => (string)$r['resolvedAt'] === '' && in_array((string)$r['kind'], ['warning', 'review'], true)))];
}

/* ── The check after a class ─────────────────────────────────────────────── */

/** The lesson a class occurrence taught: pinned on its session row the first time anyone asks. */
function online_session_lesson(array $c, string $date): string {
    $cid = (string)$c['classId'];
    $s = db_row('SELECT lessonUnitId FROM online_class_sessions WHERE classId = ? AND sessionDate = ?', [$cid, $date]);
    if ($s && (string)$s['lessonUnitId'] !== '') return (string)$s['lessonUnitId'];
    $l = online_class_lesson($c);
    $uid = (string)($l['unitId'] ?? '');
    if ($uid === '') return '';
    if ($s) db_exec("UPDATE online_class_sessions SET lessonUnitId = ? WHERE classId = ? AND sessionDate = ? AND lessonUnitId = ''", [$uid, $cid, $date]);
    else { try { db_insert('online_class_sessions', ['classId' => $cid, 'sessionDate' => $date, 'lessonUnitId' => $uid, 'updatedAt' => now_iso()]); } catch (Throwable $e) {} }
    return $uid;
}

/** The questions for one occurrence: the lesson's own checks (up to the cap), else the recall prompts. */
function online_check_questions(string $unitId): array {
    $qs = [];
    if ($unitId !== '') {
        foreach (db_all("SELECT * FROM curriculum_checks WHERE unitId = ? AND kind IN ('mcq','short','long','text') ORDER BY position LIMIT " . ONLINE_CHECK_MAX, [$unitId]) as $c) {
            $q = ['id' => (string)$c['checkId'], 'kind' => (string)$c['kind'] === 'mcq' ? 'mcq' : 'text', 'prompt' => (string)$c['prompt'], 'points' => max(1, (int)$c['points'])];
            if ($q['kind'] === 'mcq') $q['options'] = array_values(array_map('strval', json_decode((string)$c['options'], true) ?: []));
            $qs[] = $q;
        }
    }
    if (!$qs) foreach (ONLINE_CHECK_PROMPTS as $p) $qs[] = ['id' => $p['id'], 'kind' => 'text', 'prompt' => $p['prompt'], 'points' => 2, 'min' => $p['min']];
    return $qs;
}

/** The class row and occurrence a check is for, if this member may answer it now. */
function online_check_target(array $m, string $cid, string $date, int $now): array {
    $c = $cid !== '' ? db_row('SELECT * FROM online_classes WHERE classId = ? LIMIT 1', [$cid]) : null;
    if (!$c || !online_class_for($c, fees_online_courses($m), (string)$m['memberId'])) return ['ok' => false, 'error' => 'not_your_class'];
    $occ = null;
    foreach (online_class_occurrences($c, $now - (ONLINE_CHECK_HOURS + 12) * 3600, $now) as $o) if ($o['date'] === $date) $occ = $o;
    if (!$occ) return ['ok' => false, 'error' => 'not_found'];
    if ($occ['end'] > $now) return ['ok' => false, 'error' => 'not_yet', 'detail' => 'The check opens when the class ends.'];
    if ($occ['end'] + ONLINE_CHECK_HOURS * 3600 < $now) return ['ok' => false, 'error' => 'closed', 'detail' => 'This check has closed.'];
    $s = db_row('SELECT * FROM online_class_sessions WHERE classId = ? AND sessionDate = ?', [$cid, $date]);
    if ($s && !empty($s['cancelled'])) return ['ok' => false, 'error' => 'cancelled'];
    $joined = (bool)db_row('SELECT 1 FROM online_class_joins WHERE classId = ? AND memberId = ? AND sessionDate = ?', [$cid, (string)$m['memberId'], $date]);
    if (!$joined && trim((string)($s['recordingUrl'] ?? '')) === '') return ['ok' => false, 'error' => 'not_attended', 'detail' => 'Watch the recording when it is up, then answer the check.'];
    return ['ok' => true, 'class' => $c, 'occ' => $occ, 'joined' => $joined];
}

/** member.online.class.check {classId, date} — the questions, or the result if already answered. */
function member_online_class_check(array $p): array {
    $m = online_member_from($p); if (!$m) return ['ok' => false, 'error' => 'not_online'];
    $now = isset($p['now']) ? (int)$p['now'] : time();
    $cid = (string)($p['classId'] ?? ''); $date = (string)($p['date'] ?? '');
    $done = db_row('SELECT * FROM online_class_checks WHERE classId = ? AND sessionDate = ? AND memberId = ?', [$cid, $date, (string)$m['memberId']]);
    if ($done) return ['ok' => true, 'done' => true, 'pct' => (int)$done['pct'], 'feedback' => (string)$done['feedback']];
    $t = online_check_target($m, $cid, $date, $now); if (empty($t['ok'])) return $t;
    $uid = online_session_lesson($t['class'], $date);
    $qs = array_map(static function ($q) { unset($q['min']); return $q; }, online_check_questions($uid));
    return ['ok' => true, 'done' => false, 'title' => (string)$t['class']['title'], 'date' => $date, 'questions' => $qs];
}

/** The plain-rules mark for a written answer: enough words of their own, not the question copied back. */
function online_rule_mark(string $text, string $prompt, int $points, int $min): array {
    $t = trim(preg_replace('/\s+/u', ' ', $text));
    $words = preg_split('/\s+/u', $t, -1, PREG_SPLIT_NO_EMPTY) ?: [];
    $own = array_diff(array_map('mb_strtolower', $words), array_map('mb_strtolower', preg_split('/\s+/u', $prompt, -1, PREG_SPLIT_NO_EMPTY) ?: []));
    $distinct = count(array_unique(array_map('mb_strtolower', $words)));
    if (mb_strlen($t) >= $min && count($own) >= 6 && $distinct >= 6) return ['points' => $points, 'by' => 'rule'];
    if (mb_strlen($t) >= (int)($min / 2) && count($own) >= 3) return ['points' => (int)floor($points / 2), 'by' => 'rule', 'feedback' => 'Say a little more, in your own words.'];
    return ['points' => 0, 'by' => 'rule', 'feedback' => 'Too short to show what you learned.'];
}

/** member.online.class.check.submit {classId, date, answers: {id: value}} — marked at once. */
function member_online_class_check_submit(array $p): array {
    $m = online_member_from($p); if (!$m) return ['ok' => false, 'error' => 'not_online'];
    $now = isset($p['now']) ? (int)$p['now'] : time();
    $mid = (string)$m['memberId']; $cid = (string)($p['classId'] ?? ''); $date = (string)($p['date'] ?? '');
    if (db_row('SELECT 1 FROM online_class_checks WHERE classId = ? AND sessionDate = ? AND memberId = ?', [$cid, $date, $mid])) return ['ok' => false, 'error' => 'already_done'];
    $t = online_check_target($m, $cid, $date, $now); if (empty($t['ok'])) return $t;
    $uid = online_session_lesson($t['class'], $date);
    $qs = online_check_questions($uid);
    $answers = is_array($p['answers'] ?? null) ? $p['answers'] : [];
    $checks = [];
    if ($uid !== '') foreach (db_all('SELECT * FROM curriculum_checks WHERE unitId = ?', [$uid]) as $c) $checks[(string)$c['checkId']] = $c;
    $score = 0; $max = 0; $marks = []; $clean = []; $notes = []; $flag = false;
    foreach ($qs as $q) {
        $max += $q['points']; $a = $answers[$q['id']] ?? null;
        if (isset($checks[$q['id']])) {
            [$clean[$q['id']], $mk] = curriculum_mark_answer($checks[$q['id']], $a);
            if (isset($mk['flag'])) { $flag = true; $mk = ['points' => 0, 'by' => 'held']; }
            elseif (!isset($mk['points'])) $mk = online_rule_mark((string)$clean[$q['id']], $q['prompt'], $q['points'], 30);   // AI could not mark it
        } else {
            $clean[$q['id']] = curriculum_clean_text(is_string($a) ? $a : '', 2000);
            $mk = online_rule_mark($clean[$q['id']], $q['prompt'], $q['points'], (int)($q['min'] ?? 30));
        }
        $marks[$q['id']] = $mk; $score += (int)$mk['points'];
        if ((string)($mk['feedback'] ?? '') !== '') $notes[] = (string)$mk['feedback'];
    }
    $pct = $max > 0 ? (int)round(100 * $score / $max) : 0;
    $feedback = $pct >= 80 ? 'Well done: you clearly took this class in.' : ($pct >= ONLINE_CHECK_WEAK ? 'Good. Look over the lesson once more this week.' : 'Watch the recording again and go over the lesson in Learn; your mentor will help.');
    try {
        db_insert('online_class_checks', ['classId' => $cid, 'sessionDate' => $date, 'memberId' => $mid, 'unitId' => $uid,
            'answers' => json_encode($clean, JSON_UNESCAPED_UNICODE), 'marks' => json_encode($marks, JSON_UNESCAPED_UNICODE), 'score' => $score, 'maxScore' => $max, 'pct' => $pct,
            'attended' => $t['joined'] ? 1 : 0, 'feedback' => $feedback, 'createdAt' => now_iso()]);
    } catch (Throwable $e) { return ['ok' => false, 'error' => 'already_done']; }
    if ($flag && function_exists('audit')) audit('curriculum.safeguarding', $mid, $uid, ['from' => 'online_check', 'classId' => $cid]);
    if ($pct < ONLINE_CHECK_WEAK && ($mt = online_mentor_row($mid)) && (string)$mt['memberId'] !== '' && function_exists('push_notification')) {
        try { push_notification((string)$mt['memberId'], ['kind' => 'mentor', 'title' => (string)$m['fullName'] . ' scored ' . $pct . '% on a class check',
            'body' => '“' . (string)$t['class']['title'] . '”, ' . $date . '. Worth going over it together.', 'linkPage' => 'mentees']); } catch (Throwable $e) {}
    }
    return ['ok' => true, 'pct' => $pct, 'score' => $score, 'max' => $max, 'feedback' => $feedback, 'notes' => array_values(array_unique($notes))];
}

/** The checks due to a member now: classes ended in the window they may answer and have not. For the portal. */
function online_checks_due(array $m, int $now): array {
    $mid = (string)$m['memberId'];
    $done = [];
    foreach (db_all('SELECT classId, sessionDate FROM online_class_checks WHERE memberId = ? AND createdAt >= ?', [$mid, gmdate('Y-m-d\TH:i:s\Z', $now - 7 * 86400)]) as $r)
        $done[(string)$r['classId'] . '|' . (string)$r['sessionDate']] = true;
    $out = [];
    $occ = online_member_occurrences($m, $now - ONLINE_CHECK_HOURS * 3600, $now);
    $rec = online_class_session_rows(array_values(array_unique(array_column($occ, 'classId'))), online_lagos($now - ONLINE_CHECK_HOURS * 3600)->format('Y-m-d'));
    foreach ($occ as $o) {
        if ($o['cancelled'] || isset($done[$o['classId'] . '|' . $o['date']]) || $o['end'] + ONLINE_CHECK_HOURS * 3600 < $now) continue;
        $hasRec = trim((string)($rec[$o['classId'] . '|' . $o['date']]['recordingUrl'] ?? '')) !== '';
        if (!$o['attended'] && !$hasRec) continue;   // a missed class's check opens once its recording is up
        $out[] = ['classId' => $o['classId'], 'title' => $o['title'], 'date' => $o['date'], 'attended' => $o['attended'],
            'closes' => gmdate('Y-m-d\TH:i:s\Z', $o['end'] + ONLINE_CHECK_HOURS * 3600)];
    }
    return $out;
}

/** A month of class checks for the report: count and average. */
function online_checks_month(string $memberId, string $from, string $to): array {
    $rows = db_all('SELECT pct FROM online_class_checks WHERE memberId = ? AND sessionDate BETWEEN ? AND ?', [$memberId, $from, $to]);
    $n = count($rows);
    return ['count' => $n, 'avg' => $n ? (int)round(array_sum(array_map(static fn($r) => (int)$r['pct'], $rows)) / $n) : null];
}

/** The report's attendance block for an online member: their live classes, in the same shape as a centre's. */
function online_report_attendance(array $m, string $from, string $to, string $asOf): array {
    $month = substr($from, 0, 7);
    $a = online_attendance_month($m, $month, min(online_lagos_midnight($to) + 86400, online_lagos_midnight($asOf) + 86400));
    $register = [];
    foreach ($a['register'] as $o) {
        $register[] = $o['mark'] === 'excused' ? ['date' => $o['date'], 'mark' => 'Absent (excused)', 'tag' => 'neutral', 'detail' => $o['title']]
            : ($o['mark'] === 'missed' ? ['date' => $o['date'], 'mark' => 'Missed', 'tag' => 'bad', 'detail' => $o['title']]
            : ['date' => $o['date'], 'mark' => $o['mark'] === 'late' ? 'Late' : 'Present', 'tag' => $o['mark'] === 'late' ? 'warn' : 'ok',
               'detail' => $o['title'] . ($o['mark'] === 'late' ? ' · joined after ' . ONLINE_LATE_MINUTES . ' minutes' : '')]);
    }
    $ck = online_checks_month((string)$m['memberId'], $from, $to);
    $marks = db_all("SELECT kind, date, note FROM online_marks WHERE memberId = ? AND kind IN ('warning','review') AND date BETWEEN ? AND ? ORDER BY date", [(string)$m['memberId'], $from, $to]);
    return ['days' => $a['due'], 'present' => $a['present'], 'late' => $a['late'], 'absent' => $a['missed'], 'unexcused' => $a['missed'], 'noSignOut' => 0,
        'rate' => $a['pct'], 'register' => $register, 'online' => true, 'standard' => ONLINE_STANDARD_PCT, 'meets' => $a['meets'], 'need' => $a['need'],
        'checks' => $ck, 'marks' => array_map(static fn($k) => ['kind' => (string)$k['kind'], 'date' => (string)$k['date'], 'note' => (string)$k['note']], $marks)];
}
