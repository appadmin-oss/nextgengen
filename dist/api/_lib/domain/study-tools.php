<?php
declare(strict_types=1);

/* ============================================================================
   Study tools (/study) — a member's own learning kit.

     Flashcards   decks of cards, reviewed by spaced repetition: a card you
                  know comes back after days, then weeks; a card you miss comes
                  back today. Made by hand, pasted in ("front — back" a line),
                  or written by the study helper from one of your lessons.
     Focus timer  a 25-minute (or 15 / 45 / 50) study block and its break; each
                  finished block is logged, so the week has a number on it.
     Typing       short passages, timed: speed (words a minute) and accuracy.
   The calculator, graph plotter and dictionary run in the browser and keep
   nothing here.

   Everything is the member's own: every op is scoped to the session's
   memberId, a card or deck of somebody else's is `not_found`, not "forbidden".
   Caps are named in the refusal (STUDY_*_MAX).
   ========================================================================== */

const STUDY_DECKS_MAX = 40;
const STUDY_CARDS_MAX = 500;          // per deck
const STUDY_SIDE_MAX = 600;           // characters a side
const STUDY_DUE_BATCH = 50;
const STUDY_AI_CARDS = 12;

function study_member(array $p): ?array {
    $mid = (string)($p['memberId'] ?? '');
    return $mid === '' ? null : db_row("SELECT memberId, fullName, status FROM members WHERE memberId = ? LIMIT 1", [$mid]);
}

function study_clean_side(string $s): string {
    $s = trim(preg_replace('/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/u', '', $s) ?? '');
    return mb_substr($s, 0, STUDY_SIDE_MAX);
}

/**
 * Spaced repetition (SM-2, the algorithm behind Anki and SuperMemo, simplified
 * to four buttons). grade: 0 again · 1 hard · 2 good · 3 easy.
 * Returns the card's new ease, interval (days) and due moment. Pure.
 */
function study_schedule(array $c, int $grade, int $now): array {
    $ease = (float)($c['ease'] ?? 2.5); $iv = (int)($c['intervalDays'] ?? 0); $reps = (int)($c['reps'] ?? 0); $lapses = (int)($c['lapses'] ?? 0);
    $grade = max(0, min(3, $grade));
    if ($grade === 0) {
        $lapses++; $reps = 0; $iv = 0; $ease = max(1.3, $ease - 0.2);
        $due = $now + 10 * 60;                                   // again: back in ten minutes, today
    } else {
        $q = [1 => 3, 2 => 4, 3 => 5][$grade];                  // SM-2 quality
        $ease = max(1.3, $ease + (0.1 - (5 - $q) * (0.08 + (5 - $q) * 0.02)));
        $reps++;
        if ($reps === 1) $iv = $grade === 3 ? 4 : 1;
        elseif ($reps === 2) $iv = $grade === 1 ? 3 : 6;
        else $iv = (int)max($iv + 1, round($iv * ($grade === 1 ? 1.2 : $ease) * ($grade === 3 ? 1.3 : 1.0)));
        $iv = min($iv, 365);
        $due = $now + $iv * 86400;
    }
    return ['ease' => round($ease, 3), 'intervalDays' => $iv, 'reps' => $reps, 'lapses' => $lapses, 'dueAt' => gmdate('c', $due)];
}

/** member.tools.decks — my decks, each with its size and what is due now. */
function study_decks(array $p): array {
    $m = study_member($p); if (!$m) return ['ok' => false, 'error' => 'not_found'];
    $now = gmdate('c');
    $rows = db_all("SELECT d.deckId, d.name, d.source, d.updatedAt, COUNT(c.id) AS cards,
                           SUM(CASE WHEN c.id IS NOT NULL AND (c.dueAt = '' OR c.dueAt <= ?) THEN 1 ELSE 0 END) AS due,
                           SUM(CASE WHEN c.reps = 0 AND c.id IS NOT NULL THEN 1 ELSE 0 END) AS fresh
                    FROM study_decks d LEFT JOIN study_cards c ON c.deckId = d.deckId
                    WHERE d.memberId = ? GROUP BY d.deckId, d.name, d.source, d.updatedAt ORDER BY d.updatedAt DESC", [$now, (string)$m['memberId']]);
    return ['ok' => true, 'decks' => array_map(static fn($r) => ['deckId' => (string)$r['deckId'], 'name' => (string)$r['name'], 'source' => (string)$r['source'],
        'cards' => (int)$r['cards'], 'due' => (int)$r['due'], 'fresh' => (int)$r['fresh'], 'updatedAt' => (string)$r['updatedAt']], $rows),
        'limits' => ['decks' => STUDY_DECKS_MAX, 'cards' => STUDY_CARDS_MAX]];
}

/** member.tools.deck — one deck with all its cards. */
function study_deck(array $p): array {
    $m = study_member($p); if (!$m) return ['ok' => false, 'error' => 'not_found'];
    $d = db_row('SELECT * FROM study_decks WHERE deckId = ? AND memberId = ? LIMIT 1', [(string)($p['deckId'] ?? ''), (string)$m['memberId']]);
    if (!$d) return ['ok' => false, 'error' => 'not_found'];
    $cards = db_all('SELECT cardId, front, back, reps, intervalDays, dueAt FROM study_cards WHERE deckId = ? ORDER BY id', [(string)$d['deckId']]);
    return ['ok' => true, 'deck' => ['deckId' => (string)$d['deckId'], 'name' => (string)$d['name'], 'source' => (string)$d['source']],
            'cards' => array_map(static fn($c) => ['cardId' => (string)$c['cardId'], 'front' => (string)$c['front'], 'back' => (string)$c['back'],
                'reps' => (int)$c['reps'], 'intervalDays' => (int)$c['intervalDays'], 'dueAt' => (string)$c['dueAt']], $cards)];
}

/**
 * member.tools.deck.save — {deckId?, name, cards: [{cardId?, front, back}]}.
 * The whole list is the deck: a card left out is removed, a card kept keeps its
 * schedule, a new card is due now. Validated whole before any write.
 */
function study_deck_save(array $p): array {
    $m = study_member($p); if (!$m) return ['ok' => false, 'error' => 'not_found'];
    $mid = (string)$m['memberId'];
    $name = mb_substr(trim((string)($p['name'] ?? '')), 0, 80);
    if ($name === '') return ['ok' => false, 'error' => 'name_required', 'fieldErrors' => ['name' => 'Give the deck a name.']];
    $in = is_array($p['cards'] ?? null) ? array_values($p['cards']) : [];
    if (count($in) > STUDY_CARDS_MAX) return ['ok' => false, 'error' => 'too_many_cards', 'max' => STUDY_CARDS_MAX, 'detail' => 'A deck holds at most ' . STUDY_CARDS_MAX . ' cards.'];
    $cards = [];
    foreach ($in as $i => $c) {
        $f = study_clean_side((string)($c['front'] ?? '')); $b = study_clean_side((string)($c['back'] ?? ''));
        if ($f === '' && $b === '') continue;
        if ($f === '' || $b === '') return ['ok' => false, 'error' => 'card_incomplete', 'row' => $i, 'detail' => 'Card ' . ($i + 1) . ' needs both a front and a back.'];
        $cards[] = ['cardId' => preg_match('/^SC-[0-9a-f]{16}$/', (string)($c['cardId'] ?? '')) ? (string)$c['cardId'] : '', 'front' => $f, 'back' => $b];
    }
    $deckId = (string)($p['deckId'] ?? '');
    $now = now_iso();
    if ($deckId !== '') {
        $d = db_row('SELECT * FROM study_decks WHERE deckId = ? AND memberId = ? LIMIT 1', [$deckId, $mid]);
        if (!$d) return ['ok' => false, 'error' => 'not_found'];
    } else {
        $n = (int)(db_row('SELECT COUNT(*) n FROM study_decks WHERE memberId = ?', [$mid])['n'] ?? 0);
        if ($n >= STUDY_DECKS_MAX) return ['ok' => false, 'error' => 'too_many_decks', 'max' => STUDY_DECKS_MAX, 'detail' => 'You can keep ' . STUDY_DECKS_MAX . ' decks. Delete one you have finished with.'];
        $deckId = 'SD-' . rand_hex(8);
        db_insert('study_decks', ['deckId' => $deckId, 'memberId' => $mid, 'name' => $name, 'source' => mb_substr((string)($p['source'] ?? ''), 0, 120), 'createdAt' => $now, 'updatedAt' => $now]);
    }
    $have = [];
    foreach (db_all('SELECT cardId FROM study_cards WHERE deckId = ?', [$deckId]) as $r) $have[(string)$r['cardId']] = true;
    $keep = [];
    foreach ($cards as $c) {
        if ($c['cardId'] !== '' && isset($have[$c['cardId']])) {
            db_exec('UPDATE study_cards SET front = ?, back = ? WHERE cardId = ? AND deckId = ?', [$c['front'], $c['back'], $c['cardId'], $deckId]);
            $keep[$c['cardId']] = true;
        } else {
            $cid = 'SC-' . rand_hex(8);
            db_insert('study_cards', ['cardId' => $cid, 'deckId' => $deckId, 'memberId' => $mid, 'front' => $c['front'], 'back' => $c['back'], 'ease' => 2.5,
                'intervalDays' => 0, 'reps' => 0, 'lapses' => 0, 'dueAt' => '', 'reviewedAt' => '', 'createdAt' => $now]);
            $keep[$cid] = true;
        }
    }
    foreach (array_keys($have) as $cid) if (!isset($keep[$cid])) db_exec('DELETE FROM study_cards WHERE cardId = ? AND deckId = ?', [$cid, $deckId]);
    db_exec('UPDATE study_decks SET name = ?, updatedAt = ? WHERE deckId = ?', [$name, $now, $deckId]);
    return ['ok' => true, 'deckId' => $deckId, 'cards' => count($keep)];
}

/** member.tools.deck.delete */
function study_deck_delete(array $p): array {
    $m = study_member($p); if (!$m) return ['ok' => false, 'error' => 'not_found'];
    $d = db_row('SELECT deckId FROM study_decks WHERE deckId = ? AND memberId = ? LIMIT 1', [(string)($p['deckId'] ?? ''), (string)$m['memberId']]);
    if (!$d) return ['ok' => false, 'error' => 'not_found'];
    db_exec('DELETE FROM study_cards WHERE deckId = ?', [(string)$d['deckId']]);
    db_exec('DELETE FROM study_decks WHERE deckId = ?', [(string)$d['deckId']]);
    return ['ok' => true];
}

/** member.tools.due — the cards to review now in one deck: due ones first, then new ones, at most a batch. */
function study_due(array $p): array {
    $m = study_member($p); if (!$m) return ['ok' => false, 'error' => 'not_found'];
    $d = db_row('SELECT deckId, name FROM study_decks WHERE deckId = ? AND memberId = ? LIMIT 1', [(string)($p['deckId'] ?? ''), (string)$m['memberId']]);
    if (!$d) return ['ok' => false, 'error' => 'not_found'];
    $rows = db_all("SELECT cardId, front, back, reps, intervalDays FROM study_cards WHERE deckId = ? AND (dueAt = '' OR dueAt <= ?)
                    ORDER BY CASE WHEN reps = 0 THEN 1 ELSE 0 END, dueAt, id LIMIT " . STUDY_DUE_BATCH, [(string)$d['deckId'], gmdate('c')]);
    $next = db_row("SELECT MIN(dueAt) t FROM study_cards WHERE deckId = ? AND dueAt > ?", [(string)$d['deckId'], gmdate('c')]);
    return ['ok' => true, 'deck' => ['deckId' => (string)$d['deckId'], 'name' => (string)$d['name']], 'next' => (string)($next['t'] ?? ''),
            'cards' => array_map(static fn($c) => ['cardId' => (string)$c['cardId'], 'front' => (string)$c['front'], 'back' => (string)$c['back'], 'isNew' => (int)$c['reps'] === 0], $rows)];
}

/** member.tools.review — {cardId, grade 0–3}: reschedule one card. */
function study_review(array $p): array {
    $m = study_member($p); if (!$m) return ['ok' => false, 'error' => 'not_found'];
    $c = db_row('SELECT * FROM study_cards WHERE cardId = ? AND memberId = ? LIMIT 1', [(string)($p['cardId'] ?? ''), (string)$m['memberId']]);
    if (!$c) return ['ok' => false, 'error' => 'not_found'];
    if (!isset($p['grade']) || !in_array((int)$p['grade'], [0, 1, 2, 3], true)) return ['ok' => false, 'error' => 'bad_grade'];
    $s = study_schedule($c, (int)$p['grade'], time());
    db_update('study_cards', $s + ['reviewedAt' => now_iso()], ['id' => (int)$c['id']]);
    return ['ok' => true, 'intervalDays' => $s['intervalDays'], 'dueAt' => $s['dueAt']];
}

/** member.tools.log — a finished focus block, typing run or review session. */
function study_log(array $p): array {
    $m = study_member($p); if (!$m) return ['ok' => false, 'error' => 'not_found'];
    $tool = (string)($p['tool'] ?? '');
    if (!in_array($tool, ['focus', 'typing', 'cards', 'quiz'], true)) return ['ok' => false, 'error' => 'bad_tool'];
    $num = static fn($k, $max) => max(0, min($max, (int)($p[$k] ?? 0)));
    $row = ['memberId' => (string)$m['memberId'], 'tool' => $tool, 'label' => mb_substr(trim((string)($p['label'] ?? '')), 0, 120),
            'minutes' => $num('minutes', 180), 'wpm' => $num('wpm', 250), 'accuracy' => $num('accuracy', 100), 'cards' => $num('cards', 500), 'at' => now_iso(), 'day' => gmdate('Y-m-d', time() + 3600)];
    if ($tool === 'focus' && $row['minutes'] < 1) return ['ok' => false, 'error' => 'too_short'];
    if ($tool === 'typing' && $row['wpm'] < 1) return ['ok' => false, 'error' => 'too_short'];
    // A flood of fake sessions is not a study streak: at most 60 a day.
    if ((int)(db_row('SELECT COUNT(*) n FROM study_sessions WHERE memberId = ? AND day = ?', [$row['memberId'], $row['day']])['n'] ?? 0) >= 60) return ['ok' => false, 'error' => 'daily_limit'];
    db_insert('study_sessions', $row);
    return ['ok' => true];
}

/** member.tools.stats — this week's focus minutes by day, the study streak, typing bests, cards reviewed. Lagos days (UTC+1). */
function study_stats(array $p): array {
    $m = study_member($p); if (!$m) return ['ok' => false, 'error' => 'not_found'];
    $mid = (string)$m['memberId'];
    $today = gmdate('Y-m-d', time() + 3600);
    $from = gmdate('Y-m-d', strtotime($today . ' -6 days'));
    $week = [];
    for ($i = 6; $i >= 0; $i--) { $d = gmdate('Y-m-d', strtotime($today . " -$i days")); $week[$d] = 0; }
    foreach (db_all("SELECT day, SUM(minutes) m FROM study_sessions WHERE memberId = ? AND tool = 'focus' AND day >= ? GROUP BY day", [$mid, $from]) as $r) $week[(string)$r['day']] = (int)$r['m'];
    // Streak: consecutive days, ending today or yesterday, with any study session.
    $days = array_flip(array_map(static fn($r) => (string)$r['day'], db_all("SELECT DISTINCT day FROM study_sessions WHERE memberId = ? AND day >= ?", [$mid, gmdate('Y-m-d', strtotime($today . ' -400 days'))])));
    $streak = 0; $d = isset($days[$today]) ? $today : gmdate('Y-m-d', strtotime($today . ' -1 day'));
    while (isset($days[$d])) { $streak++; $d = gmdate('Y-m-d', strtotime($d . ' -1 day')); }
    $typing = db_row("SELECT MAX(wpm) best, COUNT(*) runs FROM study_sessions WHERE memberId = ? AND tool = 'typing' AND wpm <= ?", [$mid, TYPING_WPM_MAX]);
    $lastT = db_all("SELECT wpm, accuracy, at FROM study_sessions WHERE memberId = ? AND tool = 'typing' AND wpm <= ? ORDER BY id DESC LIMIT 10", [$mid, TYPING_WPM_MAX]);
    $cards = (int)(db_row("SELECT COALESCE(SUM(cards), 0) n FROM study_sessions WHERE memberId = ? AND tool = 'cards' AND day >= ?", [$mid, $from])['n'] ?? 0);
    return ['ok' => true, 'week' => array_map(static fn($k, $v) => ['day' => $k, 'minutes' => $v], array_keys($week), $week), 'focusWeek' => array_sum($week),
            'streak' => $streak, 'typing' => ['best' => (int)($typing['best'] ?? 0), 'runs' => (int)($typing['runs'] ?? 0),
            'recent' => array_map(static fn($r) => ['wpm' => (int)$r['wpm'], 'accuracy' => (int)$r['accuracy'], 'at' => (string)$r['at']], $lastT)], 'cardsWeek' => $cards];
}

/* ── Typing course (tools-typing.jsx; docs/TYPING.md) ─────────────────────────────────────────────────────────────
   What the course knows about one child's typing, kept in member_state so no table is needed:
     typing.keys          per character: n (pressed), m (missed), ms (average wait before it). Each run is weighed in
                          with what came before fading (×0.85 a run), so a key practised well stops being called weak.
     typing.text.<day>    today's practice text, written once: asking again that day costs no AI credit.
     typing.tries.<day>   AI attempts today (at most TYPING_AI_TRIES), so a failing provider is not called in a loop.
   The weak-key rule is the course page's (typWeak), here so the AI is asked for the same keys the page shows. */
const TYPING_DECAY = 0.85;
const TYPING_KEYS_MAX = 64;
const TYPING_AI_TRIES = 2;
/** The fastest a run may be and still count; the page holds the same line (TYP_WPM_MAX). Above it is a stuck key, a paste
 *  or a script, and it must never become a member's best speed. */
const TYPING_WPM_MAX = 200;
/* Tests and certificates (docs/TYPING.md): 1, 3 and 5 minutes; a certificate for a 3- or 5-minute test at 95% or
   better, at the highest band reached, once per band, never for a lower result than one already held. */
const TYPING_TEST_SECONDS = [60, 180, 300];
const TYPING_CERT_MIN_SECONDS = 180;
const TYPING_CERT_ACC = 95;
const TYPING_CERT_BANDS = [20, 30, 40, 50];
const TYPING_COURSE = 'Touch typing';
/* The words the certificate's background is woven from: the course's own drills. */
const TYPING_CERT_PATTERN = ['asdf', 'jkl;', 'fjfj', 'the home row', 'qwerty', 'eyes up', 'dkdk', 'slsl', 'touch typing', 'ghgh'];
const TYPING_LESSON_RE = '/^((home|top|bottom|caps|num|real)-[1-6]|practice|placement)$/';

function study_typing_model(string $mid): array {
    $v = json_decode((string)(db_row("SELECT stateValue FROM member_state WHERE memberId = ? AND stateKey = 'typing.keys'", [$mid])['stateValue'] ?? ''), true);
    return is_array($v) ? $v : [];
}
function study_typing_state(string $mid, string $key, string $val): void {
    db_upsert('member_state', ['memberId' => $mid, 'stateKey' => $key, 'stateValue' => $val, 'updatedAt' => now_iso()],
              ['memberId', 'stateKey'], ['stateValue' => $val, 'updatedAt' => now_iso()]);
}
/** Age in whole years from a stored date of birth (YYYY-MM-DD), 0 when unknown. The course sets goals by it. */
function study_typing_age(?string $dob): int {
    if (!preg_match('/^(\d{4})-(\d{2})-(\d{2})/', (string)$dob, $d)) return 0;
    $now = new DateTimeImmutable('now', new DateTimeZone('Africa/Lagos'));
    $age = (int)$now->format('Y') - (int)$d[1] - ((int)$now->format('md') < (int)($d[2] . $d[3]) ? 1 : 0);
    return $age > 3 && $age < 30 ? $age : 0;
}
/** Up to four weak keys: pressed 12+ times, and missed 8%+ of the time or 1.5× slower than the child's middle key. */
function study_typing_weak(array $model): array {
    $ms = []; foreach ($model as $k => $v) if ($k !== ' ' && ($v['n'] ?? 0) >= 12) $ms[] = (float)($v['ms'] ?? 0);
    if (!$ms) return [];
    sort($ms); $mid = $ms[intdiv(count($ms), 2)] ?: 1.0;
    $score = [];
    foreach ($model as $k => $v) {
        $n = (float)($v['n'] ?? 0); if ($k === ' ' || $n < 12) continue;
        $miss = (float)($v['m'] ?? 0) / $n; $slow = (float)($v['ms'] ?? 0) / $mid;
        if ($miss >= 0.08 || $slow >= 1.5) $score[(string)$k] = $miss + max(0, $slow - 1) * 0.1;
    }
    arsort($score);
    return array_slice(array_map('strval', array_keys($score)), 0, 4);
}

/** member.tools.typing — the member's course runs (newest first), their key model, weak keys and age. */
function study_typing_runs(array $p): array {
    $m = study_member($p); if (!$m) return ['ok' => false, 'error' => 'not_found'];
    $mid = (string)$m['memberId'];
    $rows = db_all("SELECT label, wpm, accuracy, minutes, at FROM study_sessions WHERE memberId = ? AND tool = 'typing' AND label LIKE 'course:%' AND wpm <= ? ORDER BY id DESC LIMIT 2000", [$mid, TYPING_WPM_MAX]);
    $model = study_typing_model($mid);
    $dob = (string)(db_row('SELECT dob FROM members WHERE memberId = ?', [$mid])['dob'] ?? '');
    return ['ok' => true, 'runs' => array_map(static fn($r) => ['lesson' => substr((string)$r['label'], 7), 'wpm' => (int)$r['wpm'],
            'accuracy' => (int)$r['accuracy'], 'minutes' => (int)$r['minutes'], 'at' => (string)$r['at']], $rows),
            'keys' => (object)$model, 'weak' => study_typing_weak($model), 'age' => study_typing_age($dob),
            'tests' => (object)study_typing_tests($mid), 'certs' => study_typing_certs($mid), 'badges' => typing_badges($mid)];
}

/** member.tools.typing.run — {lesson, wpm, accuracy, minutes, keys: {char: [right, missed, ms]}}: one finished go.
 *  Logged like every study session (study_log: its daily cap holds), and weighed into the key model. */
/** Phone, tablet or computer, by what the device says it is, never by its screen (owner, 28 Dec 2026): the user agent
 *  (iPad, Kindle/Silk, an Android without "Mobile" is a tablet; iPhone, iPod, Android "Mobile" is a phone) and the
 *  client hint `Sec-CH-UA-Mobile: ?1` (a phone). An iPad asking for desktop pages says Macintosh and is taken as a
 *  computer here; the page treats it as a tablet (typDeviceKind). */
function typing_device_kind(array $d): string {
    $ua = (string)($d['ua'] ?? '');
    if (preg_match('/iPad|Tablet|Silk|Kindle/i', $ua) || (preg_match('/Android/i', $ua) && !preg_match('/Mobile/i', $ua))) return 'tablet';
    if (trim((string)($d['mobile'] ?? '')) === '?1' || preg_match('/iPhone|iPod|Android|Mobile|Opera Mini|IEMobile|BlackBerry/i', $ua)) return 'phone';
    return 'computer';
}
/** A phone never saves a lesson; a tablet does once its page has seen a real keyboard (owner: "allow iPads with a
 *  keyboard"). The flag is the page's word for it, the same trust as the run's own numbers. */
function typing_device_refused(array $d, bool $keyboard): bool {
    $k = typing_device_kind($d);
    return $k === 'phone' || ($k === 'tablet' && !$keyboard);
}

function study_typing_run(array $p): array {
    $m = study_member($p); if (!$m) return ['ok' => false, 'error' => 'not_found'];
    if (is_array($p['device'] ?? null) && typing_device_refused($p['device'], !empty($p['keyboard']))) return ['ok' => false, 'error' => 'computer_only'];
    $mid = (string)$m['memberId'];
    $lesson = (string)($p['lesson'] ?? '');
    if (!preg_match(TYPING_LESSON_RE, $lesson)) return ['ok' => false, 'error' => 'bad_lesson'];
    $keys = is_array($p['keys'] ?? null) ? $p['keys'] : [];
    if (count($keys) > 96) return ['ok' => false, 'error' => 'bad_keys'];
    if ((int)($p['wpm'] ?? 0) > TYPING_WPM_MAX) return ['ok' => false, 'error' => 'too_fast'];
    $badgesBefore = typing_badges($mid);
    $r = study_log(['memberId' => $mid, 'tool' => 'typing', 'label' => 'course:' . $lesson, 'wpm' => $p['wpm'] ?? 0,
                    'accuracy' => $p['accuracy'] ?? 0, 'minutes' => max(1, (int)($p['minutes'] ?? 1))]);
    if (empty($r['ok'])) return $r;
    $model = study_typing_model($mid);
    foreach ($model as $k => $v) $model[$k] = ['n' => round($v['n'] * TYPING_DECAY, 2), 'm' => round($v['m'] * TYPING_DECAY, 2), 'ms' => $v['ms']];
    foreach ($keys as $ch => $v) {
        $ch = (string)$ch;
        if (!preg_match('/^[ -~]$/', $ch) || !is_array($v) || count($v) < 3) continue;
        $ok = max(0, min(500, (int)$v[0])); $miss = max(0, min(500, (int)$v[1])); $ms = max(0, min(5000, (int)$v[2]));
        if (!$ok && !$miss) continue;
        $old = $model[$ch] ?? ['n' => 0, 'm' => 0, 'ms' => $ms];
        $n = $old['n'] + $ok + $miss;
        $model[$ch] = ['n' => round($n, 2), 'm' => round($old['m'] + $miss, 2),
                       'ms' => $ok ? (int)round(($old['ms'] * $old['n'] + $ms * $ok) / max(1, $old['n'] + $ok)) : (int)$old['ms']];
    }
    uasort($model, static fn($a, $b) => $b['n'] <=> $a['n']);
    $model = array_slice($model, 0, TYPING_KEYS_MAX, true);
    study_typing_state($mid, 'typing.keys', json_encode((object)$model));
    $badges = typing_badges($mid);
    return ['ok' => true, 'keys' => (object)$model, 'weak' => study_typing_weak($model), 'badges' => $badges, 'newBadges' => typing_badges_new($badgesBefore, $badges)];
}

/** member.tools.typing.text — today's practice paragraph, written for this child's weak keys and age. One AI call a
 *  day at most, cached for the day; never the child's name or anything about them but an age band and keys. When AI
 *  is off, busy, out of allowance or writes something unusable: {source: 'rules'} and the page makes its own. */
function study_typing_text(array $p): array {
    $m = study_member($p); if (!$m) return ['ok' => false, 'error' => 'not_found'];
    $mid = (string)$m['memberId']; $day = gmdate('Y-m-d', time() + 3600);
    $model = study_typing_model($mid); $weak = study_typing_weak($model);
    $cached = json_decode((string)(db_row('SELECT stateValue FROM member_state WHERE memberId = ? AND stateKey = ?', [$mid, 'typing.text.' . $day])['stateValue'] ?? ''), true);
    if (is_array($cached) && !empty($cached['text'])) return ['ok' => true, 'source' => 'ai', 'text' => (string)$cached['text'], 'weak' => $cached['weak'] ?? $weak, 'cached' => true];
    $rules = ['ok' => true, 'source' => 'rules', 'text' => '', 'weak' => $weak];
    if (!$weak) return $rules + ['why' => 'no_weak_keys'];
    $tryKey = 'typing.tries.' . $day;
    $tries = (int)(db_row('SELECT stateValue FROM member_state WHERE memberId = ? AND stateKey = ?', [$mid, $tryKey])['stateValue'] ?? 0);
    if ($tries >= TYPING_AI_TRIES) return $rules + ['why' => 'tried_today'];
    $t = study_ai_take($mid); if (empty($t['ok'])) return $rules + ['why' => (string)($t['error'] ?? 'ai_off')];
    study_typing_state($mid, $tryKey, (string)($tries + 1));
    $dob = (string)(db_row('SELECT dob FROM members WHERE memberId = ?', [$mid])['dob'] ?? '');
    $age = study_typing_age($dob); $band = !$age ? '10 to 17' : ($age <= 11 ? '9 to 11' : ($age <= 14 ? '12 to 14' : '15 to 17'));
    $keys = implode(', ', array_map(static fn($k) => '"' . $k . '"', $weak));
    $r = ai_chat('You write one practice paragraph for a touch-typing lesson. The reader is aged ' . $band . ' and lives in Nigeria. '
        . 'Write 45 to 70 words of plain, everyday English about school, home, sport, food, nature or the market. Never address the reader, never use names of real people, nothing sad or frightening. '
        . 'Use the keys ' . $keys . ' as often as natural words allow. Use only letters, digits, spaces and these marks: . , ? ! \' - '
        . 'Reply with the paragraph alone: no title, no quotation marks, no line breaks.',
        [['role' => 'me', 'text' => 'Write today\'s paragraph.']], 160, 'coach');
    $text = trim(preg_replace('/\s+/', ' ', (string)($r['text'] ?? '')) ?? '');
    $text = trim($text, " \"'");
    if (empty($r['ok']) || !preg_match('/^[A-Za-z0-9 .,?!\'\-]{150,520}$/', $text) || preg_match(STUDY_DISTRESS, $text)) {
        study_ai_refund($mid, $t);
        return $rules + ['why' => empty($r['ok']) ? 'ai_failed' : 'ai_unusable'];
    }
    study_typing_state($mid, 'typing.text.' . $day, json_encode(['text' => $text, 'weak' => $weak]));
    return ['ok' => true, 'source' => 'ai', 'text' => $text, 'weak' => $weak, 'cached' => false];
}

/** Parse pasted cards: one a line, "front — back" (also " - ", " : ", tab, " = "). */
function study_parse_lines(string $text): array {
    $out = [];
    foreach (preg_split('/\R/', $text) as $line) {
        $line = trim($line);
        if ($line === '') continue;
        $parts = preg_split('/\t|\s+[—–=]\s+|\s+-\s+|\s*::\s*|:\s+/u', $line, 2);
        if (count($parts) === 2 && trim($parts[0]) !== '' && trim($parts[1]) !== '') $out[] = ['front' => study_clean_side($parts[0]), 'back' => study_clean_side($parts[1])];
    }
    return $out;
}

/**
 * member.tools.cards.ai — {unitId}: the study helper writes a deck from one of
 * MY lessons (the curriculum the member is placed in), on the study helper's
 * daily allowance, taken before the call and given back if it fails. Returns
 * the cards to look over — it saves nothing until the member does.
 */
function study_cards_ai(array $p): array {
    $m = function_exists('curriculum_member_row') ? curriculum_member_row((string)($p['memberId'] ?? '')) : null;
    if (!$m) return ['ok' => false, 'error' => 'not_ngg_member'];
    $units = curriculum_member_units($m);
    $id = (string)($p['unitId'] ?? '');
    if (!isset($units[$id])) return ['ok' => false, 'error' => 'not_found'];
    if (!function_exists('ai_enabled') || !ai_enabled('coach')) return ['ok' => false, 'error' => 'ai_disabled'];
    $key = 'ai.tutor.' . gmdate('Y-m-d');
    $used = (int)(db_row('SELECT stateValue FROM member_state WHERE memberId = ? AND stateKey = ?', [(string)$m['memberId'], $key])['stateValue'] ?? 0);
    if ($used >= CURR_TUTOR_PER_DAY) return ['ok' => false, 'error' => 'daily_limit', 'limit' => CURR_TUTOR_PER_DAY, 'left' => 0];
    db_upsert('member_state', ['memberId' => (string)$m['memberId'], 'stateKey' => $key, 'stateValue' => (string)($used + 1), 'updatedAt' => now_iso()],
              ['memberId', 'stateKey'], ['stateValue' => (string)($used + 1), 'updatedAt' => now_iso()]);
    $u = $units[$id]['unit'];
    $lesson = "Course: {$u['course']}\nLesson: {$u['title']}\nObjectives: " . implode('; ', json_decode((string)$u['objectives'], true) ?: []) . "\n\n"
            . mb_substr(preg_replace('/##\s*This week.s assignment.*$/su', '', (string)$u['body']), 0, 6000);
    $system = 'You write revision flashcards for a 10–17 year old member of Next Generation Genius in Nigeria, from ONE lesson. '
        . 'Write exactly ' . STUDY_AI_CARDS . ' cards that test the key ideas, words and steps of the lesson below — nothing outside it. '
        . 'Each card: a short question or term on the front (under 15 words), and a clear answer on the back (under 30 words), in plain British English. '
        . 'Reply with ONLY the cards, one a line, as: front :: back' . "\n\nTHE LESSON:\n" . $lesson;
    $r = ai_chat($system, [['role' => 'me', 'text' => 'Write the cards.']], 900, 'coach');
    $cards = !empty($r['ok']) ? array_slice(study_parse_lines((string)$r['text']), 0, STUDY_AI_CARDS + 4) : [];
    if (!$cards) {
        db_exec('UPDATE member_state SET stateValue = ? WHERE memberId = ? AND stateKey = ?', [(string)$used, (string)$m['memberId'], $key]);
        return ['ok' => false, 'error' => !empty($r['ok']) ? 'ai_no_cards' : (string)($r['error'] ?? 'ai_failed')];
    }
    return ['ok' => true, 'name' => mb_substr((string)$u['title'], 0, 80), 'source' => mb_substr((string)$u['course'] . ' · ' . (string)$u['title'], 0, 120), 'cards' => $cards,
            'left' => CURR_TUTOR_PER_DAY - $used - 1];
}

/** member.tools.lessons — the member's lessons (id and title only), their course and its division, so the course labs can lead with theirs. */
function study_lessons(array $p): array {
    $m = function_exists('curriculum_member_row') ? curriculum_member_row((string)($p['memberId'] ?? '')) : null;
    if (!$m) return ['ok' => true, 'lessons' => [], 'track' => '', 'division' => '', 'ai' => false];
    $out = [];
    foreach (curriculum_member_units($m) as $id => $x) $out[] = ['unitId' => (string)$id, 'title' => (string)$x['unit']['title'], 'course' => (string)$x['unit']['course']];
    $track = (string)($m['track'] ?? '');
    $div = (string)($m['division'] ?? '') ?: (function_exists('club_division_of') && $track !== '' ? club_division_of($track) : '');
    return ['ok' => true, 'lessons' => array_slice($out, 0, 200), 'track' => $track, 'division' => $div, 'ai' => function_exists('ai_enabled') && ai_enabled('coach')];
}

/* ── The study helper, two more ways ─────────────────────────────────────
 * Both spend the same daily allowance as the helper on a lesson page
 * (ai.tutor.<day>, CURR_TUTOR_PER_DAY), taken before the model is called and
 * given back when it fails, so parallel presses cannot slip under it. */

/** Spend one of today's study-helper questions. ['ok'=>true,'used'=>n] or a refusal. */
function study_ai_take(string $mid): array {
    if (!function_exists('ai_enabled') || !ai_enabled('coach')) return ['ok' => false, 'error' => 'ai_disabled'];
    $key = 'ai.tutor.' . gmdate('Y-m-d');
    $used = (int)(db_row('SELECT stateValue FROM member_state WHERE memberId = ? AND stateKey = ?', [$mid, $key])['stateValue'] ?? 0);
    if ($used >= CURR_TUTOR_PER_DAY) return ['ok' => false, 'error' => 'daily_limit', 'limit' => CURR_TUTOR_PER_DAY, 'left' => 0];
    db_upsert('member_state', ['memberId' => $mid, 'stateKey' => $key, 'stateValue' => (string)($used + 1), 'updatedAt' => now_iso()],
              ['memberId', 'stateKey'], ['stateValue' => (string)($used + 1), 'updatedAt' => now_iso()]);
    return ['ok' => true, 'used' => $used, 'key' => $key];
}
function study_ai_refund(string $mid, array $t): void {
    db_exec('UPDATE member_state SET stateValue = ? WHERE memberId = ? AND stateKey = ?', [(string)$t['used'], $mid, $t['key']]);
}
const STUDY_DISTRESS = '/\b(kill myself|suicide|hurt myself|self[- ]harm|abuse[ds]?|touch(ed|es) me|want to die)\b/i';
const STUDY_QUIZ_N = 5;
const STUDY_NOTES_MAX = 6000;

/**
 * member.tools.quiz.ai — {unitId}: five multiple-choice questions on one of MY
 * lessons (never its assignment), each with the right option and why. Checked
 * here for shape — four options, one right answer — before it reaches the
 * member; a malformed question is dropped, not shown.
 */
function study_quiz_ai(array $p): array {
    $m = function_exists('curriculum_member_row') ? curriculum_member_row((string)($p['memberId'] ?? '')) : null;
    if (!$m) return ['ok' => false, 'error' => 'not_ngg_member'];
    $units = curriculum_member_units($m);
    $id = (string)($p['unitId'] ?? '');
    if (!isset($units[$id])) return ['ok' => false, 'error' => 'not_found'];
    $mid = (string)$m['memberId'];
    $t = study_ai_take($mid); if (empty($t['ok'])) return $t;
    $u = $units[$id]['unit'];
    $lesson = "Course: {$u['course']}\nLesson: {$u['title']}\n\n" . mb_substr(preg_replace('/##\s*This week.s assignment.*$/su', '', (string)$u['body']), 0, 6000);
    $r = ai_classify('Write ' . STUDY_QUIZ_N . ' multiple-choice questions for a 10–17 year old member of Next Generation Genius in Nigeria, testing understanding of ONE lesson (below) — not memory of exact wording, and nothing outside the lesson. '
        . 'Each question has exactly 4 short options, one of them right. Plain British English. '
        . 'JSON: {"questions":[{"q":"…","options":["…","…","…","…"],"answer":0,"why":"one sentence on why that is right"}]}', $lesson, 1400, 'coach');
    $qs = [];
    foreach ((array)($r['data']['questions'] ?? []) as $q) {
        $opts = array_values(array_filter(array_map(static fn($o) => mb_substr(trim((string)$o), 0, 160), (array)($q['options'] ?? [])), 'strlen'));
        $ans = $q['answer'] ?? null; $text = mb_substr(trim((string)($q['q'] ?? '')), 0, 300);
        if ($text === '' || count($opts) !== 4 || !is_numeric($ans) || (int)$ans < 0 || (int)$ans > 3 || count(array_unique($opts)) !== 4) continue;
        $qs[] = ['q' => $text, 'options' => $opts, 'answer' => (int)$ans, 'why' => mb_substr(trim((string)($q['why'] ?? '')), 0, 300)];
        if (count($qs) === STUDY_QUIZ_N) break;
    }
    if (count($qs) < 3) { study_ai_refund($mid, $t); return ['ok' => false, 'error' => !empty($r['ok']) ? 'ai_no_quiz' : (string)($r['error'] ?? 'ai_failed')]; }
    return ['ok' => true, 'title' => (string)$u['title'], 'course' => (string)$u['course'], 'questions' => $qs, 'left' => CURR_TUTOR_PER_DAY - $t['used'] - 1];
}

/**
 * member.tools.notes.ai — {text}: the member's own notes, summarised in a few
 * sentences, with the key terms and what each means (ready to become a
 * deck). Notes that talk about being hurt are not summarised: they are
 * answered with people to talk to, and nothing is spent.
 */
function study_notes_ai(array $p): array {
    $m = study_member($p); if (!$m) return ['ok' => false, 'error' => 'not_found'];
    $text = trim(mb_substr((string)($p['text'] ?? ''), 0, STUDY_NOTES_MAX));
    if (mb_strlen($text) < 80) return ['ok' => false, 'error' => 'notes_too_short', 'detail' => 'Paste a little more — at least a few sentences.'];
    if ($sg = safeguard_check($text, $m, 'Summarise my notes')) return ['ok' => true, 'safeguarding' => true, 'told' => $sg['told'], 'summary' => 'Some of what you wrote sounds really important, and it is not something to work out alone. Please talk to your mentor, your instructor or a parent today — or use "Report a concern" in your portal, which goes straight to the safeguarding team.', 'terms' => []];
    $mid = (string)$m['memberId'];
    $t = study_ai_take($mid); if (empty($t['ok'])) return $t;
    $r = ai_classify('You help a 10–17 year old member of Next Generation Genius in Nigeria revise from their OWN study notes (below). '
        . 'Write a summary of the notes in 3 to 5 plain sentences, using only what the notes say, and pick up to 10 key terms with a one-line meaning each, taken from the notes. '
        . 'If the notes are not study notes, say so in the summary and give no terms. Never ask for personal details. '
        . 'JSON: {"summary":"…","terms":[{"term":"…","meaning":"…"}]}', $text, 900, 'coach');
    $summary = mb_substr(trim((string)($r['data']['summary'] ?? '')), 0, 1200);
    if ($summary === '') { study_ai_refund($mid, $t); return ['ok' => false, 'error' => (string)($r['error'] ?? 'ai_failed')]; }
    $terms = [];
    foreach ((array)($r['data']['terms'] ?? []) as $x) {
        $tm = study_clean_side((string)($x['term'] ?? '')); $mn = study_clean_side((string)($x['meaning'] ?? ''));
        if ($tm !== '' && $mn !== '') $terms[] = ['front' => $tm, 'back' => $mn];
        if (count($terms) === 10) break;
    }
    return ['ok' => true, 'summary' => $summary, 'terms' => $terms, 'left' => CURR_TUTOR_PER_DAY - $t['used'] - 1];
}

/** The certificate band a result reaches, or 0. */
function typing_cert_band(int $seconds, int $wpm, int $acc): int {
    if ($seconds < TYPING_CERT_MIN_SECONDS || $acc < TYPING_CERT_ACC) return 0;
    $band = 0; foreach (TYPING_CERT_BANDS as $b) if ($wpm >= $b) $band = $b;
    return $band;
}

/** member.tools.typing.test — {seconds, wpm, accuracy, chars}: one timed test. Logged like a run; a 3- or 5-minute
 *  test at 95% issues the certificate for the band reached if it is above every band already held. The numbers must
 *  agree with each other (wpm is chars / 5 per minute of the test), and the device rule of the lessons applies. */
function study_typing_test(array $p): array {
    $m = study_member($p); if (!$m) return ['ok' => false, 'error' => 'not_found'];
    if (is_array($p['device'] ?? null) && typing_device_refused($p['device'], !empty($p['keyboard']))) return ['ok' => false, 'error' => 'computer_only'];
    $mid = (string)$m['memberId'];
    $sec = (int)($p['seconds'] ?? 0); $wpm = (int)($p['wpm'] ?? 0); $acc = (int)($p['accuracy'] ?? 0); $chars = (int)($p['chars'] ?? -1);
    if (!in_array($sec, TYPING_TEST_SECONDS, true)) return ['ok' => false, 'error' => 'bad_length'];
    if ($wpm > TYPING_WPM_MAX) return ['ok' => false, 'error' => 'too_fast'];
    if ($wpm < 0 || $acc < 0 || $acc > 100 || $chars < 0) return ['ok' => false, 'error' => 'bad_result'];
    if (abs((int)round($chars / 5 / ($sec / 60)) - $wpm) > 1) return ['ok' => false, 'error' => 'bad_result'];
    $badgesBefore = typing_badges($mid);
    $r = study_log(['memberId' => $mid, 'tool' => 'typing', 'label' => 'test:' . $sec, 'wpm' => $wpm, 'accuracy' => $acc, 'minutes' => max(1, (int)round($sec / 60))]);
    if (empty($r['ok'])) return $r;
    $band = typing_cert_band($sec, $wpm, $acc);
    $held = (int)(db_row("SELECT MAX(band) AS b FROM typing_certs WHERE memberId = ? AND revokedAt = ''", [$mid])['b'] ?? 0);
    $cert = null;
    if ($band > $held && function_exists('doc_club_issue')) {
        /* The certificate is an NGG document (documents.php): the Club's designed sheet, numbered NGG-CLT-, frozen at
           issue, verified on /verify like every other. typing_certs keeps the band, so a lower result never issues. */
        $issued = doc_club_issue($mid, 'typing', TYPING_COURSE, $band . ' words a minute',
            ['speed' => $band, 'wpm' => $wpm, 'accuracy' => $acc, 'seconds' => $sec, 'pattern' => TYPING_CERT_PATTERN]);
        if (!$issued) return ['ok' => false, 'error' => 'cert_failed'];
        $doc = $issued[0];
        if (!db_row('SELECT 1 FROM typing_certs WHERE certId = ?', [(string)$doc['docNo']])) {
            db_exec("DELETE FROM typing_certs WHERE memberId = ? AND band = ?", [$mid, $band]);   // a revoked one of this band
            db_insert('typing_certs', ['certId' => (string)$doc['docNo'], 'memberId' => $mid, 'band' => $band, 'wpm' => $wpm, 'accuracy' => $acc, 'seconds' => $sec, 'issuedAt' => now_iso()]);
        }
        audit('typing.cert', $mid, (string)$doc['docNo'], ['band' => $band, 'wpm' => $wpm, 'accuracy' => $acc, 'seconds' => $sec], (string)($p['ip'] ?? ''));
        $cert = ['certId' => (string)$doc['docNo'], 'band' => $band, 'url' => doc_view_url($doc)];
    }
    $badges = typing_badges($mid);
    return ['ok' => true, 'cert' => $cert, 'band' => $band, 'held' => max($held, $band), 'tests' => study_typing_tests($mid), 'certs' => study_typing_certs($mid),
        'badges' => $badges, 'newBadges' => typing_badges_new($badgesBefore, $badges)];
}

/** Best result per test length: { "60": {wpm, accuracy, at}, ... }. */
function study_typing_tests(string $mid): array {
    $out = [];
    foreach (db_all("SELECT label, wpm, accuracy, at FROM study_sessions WHERE memberId = ? AND tool = 'typing' AND label LIKE 'test:%' AND wpm <= ? ORDER BY wpm DESC, accuracy DESC LIMIT 300", [$mid, TYPING_WPM_MAX]) as $r) {
        $k = substr((string)$r['label'], 5);
        if (!isset($out[$k])) $out[$k] = ['wpm' => (int)$r['wpm'], 'accuracy' => (int)$r['accuracy'], 'at' => (string)$r['at']];
    }
    return $out;
}
function study_typing_certs(string $mid): array {
    return array_map(static function ($r) { $doc = function_exists('doc_by') ? doc_by('docNo', (string)$r['certId']) : null;
        return ['certId' => (string)$r['certId'], 'band' => (int)$r['band'], 'wpm' => (int)$r['wpm'], 'accuracy' => (int)$r['accuracy'],
        'seconds' => (int)$r['seconds'], 'issuedAt' => (string)$r['issuedAt'], 'url' => $doc ? doc_view_url($doc) : '']; },
        db_all("SELECT * FROM typing_certs WHERE memberId = ? AND revokedAt = '' ORDER BY band DESC", [$mid]));
}

/* ── Typing badges (docs/TYPING.md "Badges") ─────────────────────────────────────────────────────────────────────
   Worked out from the typing record, never stored (the rule of domain/achievements.php): course runs and tests are
   study_sessions rows, certificates are typing_certs. A unit badge is a run on the unit's last lesson at its accuracy
   bar. Each badge: id, name, what it is for, the Phosphor icon, its colour family, earned. */
const TYPING_UNIT_BADGES = [   // [id, name, last lesson, accuracy bar, icon]
    ['home', 'Home row', 'home-6', 90, 'house-line'], ['top', 'Top row', 'top-6', 90, 'arrow-fat-up'], ['bottom', 'Bottom row', 'bottom-6', 90, 'arrow-fat-down'],
    ['caps', 'Capitals', 'caps-3', 92, 'text-aa'], ['num', 'Numbers', 'num-3', 92, 'hash'], ['real', 'Real writer', 'real-3', 94, 'pen-nib']];
function typing_badges(string $mid): array {
    $runs = db_all("SELECT label, wpm, accuracy, minutes, day FROM study_sessions WHERE memberId = ? AND tool = 'typing' AND wpm <= ? ORDER BY id DESC LIMIT 2000", [$mid, TYPING_WPM_MAX]);
    $course = array_values(array_filter($runs, static fn($r) => str_starts_with((string)$r['label'], 'course:')));
    /* Speed counts only where it means speed: timed tests on unseen text and the Real writing lessons, never the short
       drills of a few letters (fjfj is fast for anyone). */
    $bestAt = static function (int $acc) use ($runs) { $b = 0; foreach ($runs as $r) { $l = (string)$r['label'];
        if ((int)$r['accuracy'] >= $acc && (str_starts_with($l, 'test:') || str_starts_with($l, 'course:real-'))) $b = max($b, (int)$r['wpm']); } return $b; };
    $unit = static function (string $lesson, int $acc) use ($course) { foreach ($course as $r) if ($r['label'] === 'course:' . $lesson && (int)$r['accuracy'] >= $acc) return true; return false; };
    $perfect = count(array_filter($course, static fn($r) => (int)$r['accuracy'] >= 100));
    // Days typed, and the longest run of days in a row; days with ten minutes or more.
    $mins = []; foreach ($runs as $r) { $d = (string)$r['day']; if ($d !== '') $mins[$d] = ($mins[$d] ?? 0) + (int)$r['minutes']; }
    $days = array_keys($mins); sort($days); $streak = 0; $cur = 0; $prev = null;
    foreach ($days as $d) { $cur = $prev !== null && (strtotime($d . ' 00:00:00 UTC') - strtotime($prev . ' 00:00:00 UTC')) === 86400 ? $cur + 1 : 1; $streak = max($streak, $cur); $prev = $d; }
    $tenDays = count(array_filter($mins, static fn($m) => $m >= 10));
    $certs = (int)(db_row("SELECT COUNT(*) n FROM typing_certs WHERE memberId = ? AND revokedAt = ''", [$mid])['n'] ?? 0);
    $tests = count(array_filter($runs, static fn($r) => str_starts_with((string)$r['label'], 'test:')));
    $speed = $bestAt(95);
    // [id, name, what it is for (once earned), how to earn it, icon, family, earned]
    $out = [['first', 'First keys', 'Typed your first lesson', 'Type your first lesson', 'keyboard', 'start', count($course) > 0]];
    foreach (TYPING_UNIT_BADGES as [$id, $name, $last, $acc, $icon]) {
        $unitName = ['home' => 'the home row', 'top' => 'the top row', 'bottom' => 'the bottom row', 'caps' => 'capitals and punctuation', 'num' => 'numbers', 'real' => 'real writing'][$id];
        $out[] = [$id, $name, 'Finished ' . $unitName . ' at ' . $acc . '% accuracy', 'Finish ' . $unitName . ' at ' . $acc . '% accuracy', $icon, 'unit', $unit($last, $acc)];
    }
    $out[] = ['sharp', 'Sharp shooter', 'A lesson with no slips at all', 'Type a whole lesson with no slips', 'target', 'skill', $perfect >= 1];
    $out[] = ['flawless', 'Flawless ten', 'Ten lessons with no slips', 'Type ten lessons with no slips', 'diamond', 'skill', $perfect >= 10];
    $out[] = ['streak7', 'Seven days', 'Typed seven days in a row', 'Type on seven days in a row', 'fire', 'habit', $streak >= 7];
    $out[] = ['ten10', 'Ten-minute habit', 'Ten minutes of typing on ten days', 'Type for ten minutes on ten different days', 'calendar-check', 'habit', $tenDays >= 10];
    $out[] = ['tested', 'Under the clock', 'Took a timed test', 'Take a timed test', 'timer', 'test', $tests > 0];
    foreach (TYPING_CERT_BANDS as $b) $out[] = ['wpm' . $b, $b . ' words a minute', $b . ' words a minute at 95% accuracy', 'Reach ' . $b . ' words a minute at 95% in a test or Real writing', 'lightning', 'speed', $speed >= $b];
    $out[] = ['certified', 'Certified', 'Earned a typing certificate', 'Earn a certificate in a 3- or 5-minute test', 'seal-check', 'test', $certs > 0];
    return array_map(static fn($x) => ['id' => $x[0], 'name' => $x[1], 'what' => $x[2], 'how' => $x[3], 'icon' => $x[4], 'family' => $x[5], 'earned' => (bool)$x[6]], $out);
}
/** The badges earned between two readings (for the "New badge" line on a result). */
function typing_badges_new(array $before, array $after): array {
    $had = array_column(array_filter($before, static fn($b) => $b['earned']), 'id', 'id');
    return array_values(array_filter($after, static fn($b) => $b['earned'] && !isset($had[$b['id']])));
}

