<?php
declare(strict_types=1);
/*
 * Try again tomorrow (docs/design/AD-GAPS-AND-TYPING-PLAN.md A2; the festive ad's slide 03).
 *
 * A question a child got wrong, or left blank, in a study hour is written down when the hour ends and comes back at
 * the start of their next study hour, asked a new way on the same point. Spacing a miss by a night beats re-asking it
 * a minute later; a new question on the same point is retrieval, the same words again is recognition.
 *
 *   - Only questions with an answer count: AI short answers, the Lab's exact items and the curriculum's evaluation
 *     guide. Flashcards already come back on their own schedule; recall and explanations are not "missed".
 *   - A miss answered right later in the same hour is not a miss. A read-ahead or preview question never is.
 *   - At most SH_AGAIN_MAX_OPEN wait at once. Past that the oldest are "aged" and go to the flashcards instead.
 *   - Next time: right → cleared, and the point joins the spaced flashcards; wrong again → mentor (the mentor's
 *     weekly digest, topics only). The word "failed" is never shown.
 *   - A new question comes from the Lab or the curriculum first (no AI credit), then the AI, then, only if neither
 *     can, the same question again.
 */

const SH_AGAIN_MAX_OPEN = 6;
const SH_AGAIN_PER_HOUR = 3;
const SH_AGAIN_KINDS = ['question', 'lab', 'guide'];

function sh_again_day_after(string $date): string { return gmdate('Y-m-d', strtotime($date . 'T12:00:00Z') + 86400); }
function sh_again_key(string $mid, array $it): string {
    return substr(sha1($mid . '|' . (string)($it['subject'] ?? '') . '|' . (string)($it['topic'] ?? '') . '|' . sh_norm((string)($it['prompt'] ?? ''))), 0, 40);
}
/** The item as it can be asked again: no answer, no clock, no marks. */
function sh_again_bare(array $it): array {
    foreach (['issuedTs', 'given', 'secs', 'earned', 'flag', 'counted', 'right', 'at', 'again', 'againId', 'againDone', 'againOf'] as $k) unset($it[$k]);
    return $it;
}
/** What the answer was, for a flashcard's back. */
function sh_again_back(array $it): string {
    if (($it['kind'] ?? '') === 'lab' && function_exists('mlb_answer_text')) $b = (string)mlb_answer_text((array)($it['lab'] ?? []));
    elseif (($it['kind'] ?? '') === 'guide' && ($nt = sh_nerdc($it))) $b = 'The curriculum covers: ' . implode('; ', array_slice((array)$nt['content'], 0, 3));
    else $b = (string)($it['key'] ?? '');
    $why = trim((string)($it['why'] ?? ''));
    return mb_substr(trim($b . ($why !== '' ? ' — ' . $why : '')), 0, 600);
}

/**
 * The misses of one hour, written down for its next study day. Idempotent: a question already waiting is not added
 * twice, and an hour already collected is not read again. Returns how many were added.
 */
function sh_again_collect(array $s): int {
    if ((string)($s['againAt'] ?? '') !== '') return 0;
    $mid = (string)$s['memberId'];
    $last = [];   // per question (by its words): the last honest outcome in the hour
    foreach (sh_items($s) as $it) {
        if (!isset($it['given']) || !in_array((string)($it['kind'] ?? ''), SH_AGAIN_KINDS, true)) continue;
        if (!empty($it['ahead']) || !empty($it['pre']) || isset($it['againId']) || isset($it['againDone'])) continue;
        if ((string)($it['flag'] ?? '') !== '') continue;   // pasted or rushed: not an attempt
        $k = sh_again_key($mid, $it);
        $last[$k] = ['item' => $it, 'missed' => ($it['right'] ?? null) !== true];
    }
    $made = 0; $due = sh_again_day_after((string)$s['slotDate']); $now = now_iso();
    foreach ($last as $k => $x) {
        if (!$x['missed']) continue;
        $it = $x['item'];
        $row = db_row('SELECT id, status FROM study_again WHERE refKey = ? LIMIT 1', [$k]);
        if ($row) {
            if (in_array((string)$row['status'], ['cleared', 'aged'], true)) {   // came back wrong after it had gone: open again
                db_update('study_again', ['status' => 'open', 'dueDate' => $due, 'tries' => 0, 'sessionId' => (string)$s['sessionId'], 'updatedAt' => $now], ['id' => (int)$row['id']]);
                $made++;
            }
            continue;
        }
        try {
            db_insert('study_again', ['refKey' => $k, 'memberId' => $mid, 'sessionId' => (string)$s['sessionId'],
                'subject' => mb_substr((string)($it['subject'] ?? ''), 0, 80), 'topic' => mb_substr((string)($it['topic'] ?? ''), 0, 200),
                'cls' => (string)($it['cls'] ?? ''), 'ref' => (int)($it['ref'] ?? -1), 'kind' => (string)$it['kind'],
                'itemJson' => json_encode(sh_again_bare($it), JSON_UNESCAPED_UNICODE), 'dueDate' => $due, 'tries' => 0, 'status' => 'open',
                'lastAsked' => '', 'createdAt' => $now, 'updatedAt' => $now]);
            $made++;
        } catch (Throwable $e) { /* written by a parallel close */ }
    }
    sh_again_cap($mid);
    db_update('study_hours_log', ['againAt' => $now], ['id' => (int)$s['id']]);
    return $made;
}

/** At most SH_AGAIN_MAX_OPEN wait; the oldest beyond that go to the flashcards, where spacing still reaches them. */
function sh_again_cap(string $mid): int {
    $open = db_all("SELECT * FROM study_again WHERE memberId = ? AND status = 'open' ORDER BY dueDate DESC, id DESC", [$mid]);
    $aged = 0;
    foreach (array_slice($open, SH_AGAIN_MAX_OPEN) as $r) {
        db_update('study_again', ['status' => 'aged', 'updatedAt' => now_iso()], ['id' => (int)$r['id']]);
        sh_again_card($mid, $r, 0);
        $aged++;
    }
    return $aged;
}

/** One point onto the spaced flashcards, in the subject's school deck (the deck sh_card_items reads). */
function sh_again_card(string $mid, array $row, int $inDays = 3): bool {
    $it = json_decode((string)$row['itemJson'], true);
    if (!is_array($it)) return false;
    $front = mb_substr((string)($it['prompt'] ?? ''), 0, 600); $back = sh_again_back($it);
    if ($front === '' || $back === '') return false;
    $name = 'School · ' . ((string)$row['subject'] !== '' ? (string)$row['subject'] : 'Study hour');
    $deck = db_row('SELECT deckId FROM study_decks WHERE memberId = ? AND name = ? LIMIT 1', [$mid, $name]);
    $deckId = (string)($deck['deckId'] ?? '');
    try {
        if ($deckId === '') {
            $deckId = 'DCK-' . strtoupper(rand_hex(5));
            db_insert('study_decks', ['deckId' => $deckId, 'memberId' => $mid, 'name' => $name, 'source' => 'study-hour', 'createdAt' => now_iso(), 'updatedAt' => now_iso()]);
        }
        if (db_row('SELECT id FROM study_cards WHERE memberId = ? AND deckId = ? AND front = ? LIMIT 1', [$mid, $deckId, $front])) return true;
        db_insert('study_cards', ['cardId' => 'CRD-' . strtoupper(rand_hex(6)), 'deckId' => $deckId, 'memberId' => $mid, 'front' => $front, 'back' => $back,
            'ease' => 2.5, 'intervalDays' => 0, 'reps' => 0, 'lapses' => 0,
            'dueAt' => gmdate('c', time() + max(0, $inDays) * 86400), 'createdAt' => now_iso()]);   // got right: first look in three days; aged: due now
        return true;
    } catch (Throwable $e) { return false; }
}

/** What waits for today: open, due by today, not already asked today. */
function sh_again_due(string $mid, string $today, int $n = SH_AGAIN_PER_HOUR): array {
    return db_all("SELECT * FROM study_again WHERE memberId = ? AND status = 'open' AND dueDate <= ? AND lastAsked <> ? ORDER BY dueDate, id LIMIT " . max(1, min(10, $n)), [$mid, $today, $today]);
}

/** A new question on the same point: the Lab or the curriculum first, then the AI, else the same question. */
function sh_again_variant(array $row, int $seed): array {
    $orig = json_decode((string)$row['itemJson'], true); if (!is_array($orig)) $orig = [];
    $was = sh_norm((string)($orig['prompt'] ?? ''));
    $tp = ['subject' => (string)$row['subject'], 'topic' => (string)$row['topic'], 'cls' => (string)$row['cls'], 'ref' => (int)$row['ref']];
    $pick = null;
    if ((string)$row['cls'] !== '' && (int)$row['ref'] >= 0) {
        foreach (sh_offline_items($tp, 4, $seed) as $c) {
            if (in_array((string)$c['kind'], SH_AGAIN_KINDS, true) && sh_norm((string)$c['prompt']) !== $was) { $pick = $c; break; }
        }
    }
    if (!$pick && (string)$row['topic'] !== '') {
        foreach (sh_ai_questions($tp, 2) as $c) if (sh_norm((string)$c['prompt']) !== $was) { $pick = $c; break; }
    }
    $item = $pick ?: ($orig ?: sh_item_make_q($tp));
    return $item + ['againId' => (int)$row['id'], 'againOf' => (string)$row['topic'] !== '' ? (string)$row['topic'] : (string)$row['subject']];
}

/** The items that open an hour after its cold recall: what was missed last time, asked a new way. */
function sh_again_items(array $m, array $s): array {
    $mid = (string)$m['memberId']; $today = (string)$s['slotDate'];
    $out = []; $seed = (int)(crc32((string)$s['sessionId']) & 0x7FFFFFF);
    foreach (sh_again_due($mid, $today) as $i => $row) {
        $out[] = sh_again_variant($row, $seed + 31 * ($i + 1));
        db_update('study_again', ['lastAsked' => $today, 'updatedAt' => now_iso()], ['id' => (int)$row['id']]);
    }
    return $out;
}

/** How a try-again question went: right → cleared and onto the flashcards; wrong a second time → the mentor. */
function sh_again_outcome(string $mid, int $againId, ?bool $right, string $today): string {
    $row = db_row("SELECT * FROM study_again WHERE id = ? AND memberId = ? AND status = 'open' LIMIT 1", [$againId, $mid]);
    if (!$row) return '';
    if ($right === true) {
        db_update('study_again', ['status' => 'cleared', 'tries' => (int)$row['tries'] + 1, 'updatedAt' => now_iso()], ['id' => (int)$row['id']]);
        sh_again_card($mid, $row);
        return 'cleared';
    }
    $tries = (int)$row['tries'] + 1;
    $st = $tries >= 2 ? 'mentor' : 'open';
    db_update('study_again', ['status' => $st, 'tries' => $tries, 'dueDate' => sh_again_day_after($today), 'updatedAt' => now_iso()], ['id' => (int)$row['id']]);
    return $st;
}

/** For the child's screens: how many wait for today, and the topics an hour sent on to the next study day. */
function sh_again_view(string $mid, string $today, string $sessionId = ''): array {
    $due = (int)(db_row("SELECT COUNT(*) AS n FROM study_again WHERE memberId = ? AND status = 'open' AND dueDate <= ?", [$mid, $today])['n'] ?? 0);
    $next = [];
    if ($sessionId !== '') foreach (db_all("SELECT subject, topic FROM study_again WHERE memberId = ? AND sessionId = ? AND status = 'open' ORDER BY id", [$mid, $sessionId]) as $r)
        $next[] = (string)$r['topic'] !== '' ? (string)$r['topic'] : (string)$r['subject'];
    $next = array_values(array_unique($next));
    return ['due' => $due, 'next' => count($next) ? ['count' => count($next), 'topics' => array_slice($next, 0, 4)] : null];
}

/** The nightly close: collect the misses of every past hour not yet read (bounded, like the rest of sh_tick). */
function sh_again_tick(string $today, int $limit = 400): int {
    $n = 0;
    foreach (db_all("SELECT * FROM study_hours_log WHERE slotDate < ? AND againAt = '' AND status IN ('partial','done') LIMIT " . max(1, $limit), [$today]) as $s) {
        try { $n += sh_again_collect($s); } catch (Throwable $e) { /* one hour failing is not the close failing */ }
    }
    return $n;
}
