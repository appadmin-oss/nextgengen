<?php
declare(strict_types=1);

/* ═══════════════════════════════════════════════════════════════════════════
   EXPLAIN IT BACK — the Labs (owner, Dec 2026: "build effective people … strong,
   not just want to pass at all cost"; "explain it back" was the open item).

   Getting an answer right can be copied; explaining how you got it is much
   harder to fake, and saying it in your own words is how the idea sticks (the
   self-explanation and "protégé" effects: Chi et al. 1994; Fiorella & Mayer
   2013). So, once a topic is known or mastered, its page offers one more step:
   a FRESH question of that topic with its answer — and no working — and the
   learner teaches how to get there, as if to a friend who missed the lesson.

   It is checked by CODE, not by a model, so it is free, instant and the same
   for everyone, and every refusal says exactly what to add:
     · long enough to be an explanation (LABX_MIN_WORDS), not padded;
     · in their own words: not lifted from the topic's worked steps (five-word
       runs shared with them, LABX_COPY_MAX);
     · about THIS question: it uses its numbers (or, in a Lab without numbers,
       its words);
     · uses the topic's own vocabulary (LABX_KEY_HITS of the key terms);
     · gives a reason ("because", "so", "which means" …), not just a recipe;
     · written here: the server times it from the moment the question was
       handed out, and a long explanation that arrives faster than anyone can
       type it is refused as pasted or generated. Paste is off in the Labs
       already; blocked pastes are counted.
   Nothing about the child leaves the server. Accepted, it is kept with the
   topic (and earns XP once per topic); the learner sees their own words again
   on the topic page. Table: lab_explains (migration 256).
   ═══════════════════════════════════════════════════════════════════════════ */

const LABX_MIN_WORDS = 30;
const LABX_MAX_WORDS = 400;
const LABX_COPY_MAX = 0.35;          // share of the explanation's 5-word runs found in the worked steps
const LABX_KEY_HITS = 2;
const LABX_SECS_PER_WORD = 1.2;      // ~50 words a minute: quicker than that for a long text is not typing
const LABX_MIN_SECS = 30;
const LABX_XP = 30;
const LABX_OPEN_PER_DAY = 20;
const LABX_STOP = ['the','and','that','this','with','from','then','than','they','them','their','there','have','what','when','which','into',
    'each','also','your','you','are','for','not','but','can','will','would','should','could','its','it\'s','was','were','has','had','been','being',
    'answer','question','find','work','first','next','last','step','steps','give','gives','write','line','lines','using','used','same','both',
    'about','over','only','just','more','most','some','such','very','here','where','because','since','means','therefore','thus','hence'];
const LABX_REASON = '/\b(because|since|so that|so\b|which means|that means|this means|therefore|that is why|that\'s why|hence|as a result|in order to|otherwise|if\b[^.]{0,80}\bthen)/i';

function labx_words(string $s): array {
    preg_match_all("/[\\p{L}\\p{N}][\\p{L}\\p{N}'.\\-]*/u", mb_strtolower($s), $m);
    return array_values(array_filter(array_map(static fn($w) => rtrim($w, '.-'), $m[0]), static fn($w) => $w !== ''));
}
function labx_grams(array $w, int $n = 5): array {
    $g = [];
    for ($i = 0; $i + $n <= count($w); $i++) $g[implode(' ', array_slice($w, $i, $n))] = true;
    return $g;
}
/** Plain text from a stem or step that may carry TeX: keep the words and numbers. */
function labx_plain(string $s): string {
    $s = preg_replace('/\\\\(frac|dfrac)\{([^}]*)\}\{([^}]*)\}/', '$2/$3', $s);
    $s = preg_replace('/\\\\[a-zA-Z]+/', ' ', $s);
    return trim(preg_replace('/[{}$^_]+/', ' ', $s));
}
/** The numbers in a text, as written (so 3.5 and 1/2 count). */
function labx_numbers(string $s): array {
    preg_match_all('/-?\d+(?:[.,]\d+)?(?:\/\d+)?/', str_replace(',', '', labx_plain($s)), $m);
    return array_values(array_unique($m[0]));
}
/** The topic's key terms: content words of its title and worked steps. */
function labx_terms(array $comp, array $it): array {
    $src = labx_plain(($comp['title'] ?? '') . ' ' . implode(' ', array_map('strval', $it['steps'] ?? [])));
    $c = [];
    foreach (labx_words($src) as $w) if (mb_strlen($w) >= 4 && !preg_match('/^\d/', $w) && !in_array($w, LABX_STOP, true)) $c[$w] = ($c[$w] ?? 0) + 1;
    arsort($c);
    return array_slice(array_keys($c), 0, 14);
}
/** A loose match: "multiplying" meets "multiply", "fractions" meets "fraction". */
function labx_stem_eq(string $a, string $b): bool {
    $s = static fn($w) => preg_replace('/(ing|ed|es|s|ly)$/', '', $w);
    $x = $s($a); $y = $s($b);
    return $x === $y || (mb_strlen($x) >= 5 && mb_strlen($y) >= 5 && (str_starts_with($x, $y) || str_starts_with($y, $x)));
}

/** The checks on one explanation. Returns [pass, tips[], facts]. */
function labx_check(string $body, array $comp, array $it, int $secs): array {
    $w = labx_words($body); $n = count($w);
    $tips = [];
    if ($n < LABX_MIN_WORDS) $tips[] = ['short', 'Say more: ' . LABX_MIN_WORDS . ' words at least (you have ' . $n . '). Walk through it step by step.'];
    if ($n > LABX_MAX_WORDS) $tips[] = ['long', 'Keep it under ' . LABX_MAX_WORDS . ' words: the clearest explanations are short.'];
    $uniq = $n ? count(array_unique($w)) / $n : 0;
    if ($n >= LABX_MIN_WORDS && $uniq < 0.4) $tips[] = ['padded', 'Some words repeat a lot. Say each step once, clearly.'];
    $steps = labx_words(labx_plain(implode(' ', array_map('strval', $it['steps'] ?? []))));
    $mine = labx_grams($w); $theirs = labx_grams($steps);
    $copy = $mine ? count(array_intersect_key($mine, $theirs)) / count($mine) : 0.0;
    if ($copy > LABX_COPY_MAX) $tips[] = ['copied', 'Put it in your own words. Explain it the way you would to a friend, not the way the book says it.'];
    $nums = labx_numbers((string)($it['stem'] ?? ''));
    if ($nums) {
        $bodyNums = labx_numbers($body);
        if (!array_intersect($nums, $bodyNums)) $tips[] = ['specific', 'Use this question’s own numbers (' . implode(', ', array_slice($nums, 0, 4)) . ') so a friend can follow you on it.'];
    } else {
        $q = array_filter(labx_words(labx_plain((string)($it['stem'] ?? ''))), static fn($x) => mb_strlen($x) >= 5 && !in_array($x, LABX_STOP, true));
        if ($q && !array_intersect(array_unique($q), $w)) $tips[] = ['specific', 'Talk about this question itself: name what it gives you and what it asks for.'];
    }
    $terms = labx_terms($comp, $it); $hits = [];
    foreach ($terms as $t) foreach ($w as $x) if (labx_stem_eq($t, $x)) { $hits[$t] = true; break; }
    if (count($terms) >= LABX_KEY_HITS && count($hits) < LABX_KEY_HITS)
        $tips[] = ['terms', 'Use the topic’s own words, for example: ' . implode(', ', array_slice(array_diff($terms, array_keys($hits)), 0, 4)) . '.'];
    if (!preg_match(LABX_REASON, $body)) $tips[] = ['reason', 'Say WHY at least once: “… because …”, or “… so …”. A recipe without a reason is easy to forget.'];
    $need = max(LABX_MIN_SECS, (int)ceil($n * LABX_SECS_PER_WORD));
    if ($secs < $need) $tips[] = ['fast', 'That arrived faster than anyone can type it. Write it here yourself, in your own words.'];
    return [!$tips, $tips, ['words' => $n, 'copy' => round($copy, 2), 'keyHits' => count($hits), 'secs' => $secs]];
}

/** The learner's accepted explanation of a topic, or null. */
function labx_accepted(string $mid, string $comp): ?array {
    $r = db_row("SELECT * FROM lab_explains WHERE memberId = ? AND comp = ? AND status = 'accepted' ORDER BY id DESC LIMIT 1", [$mid, $comp]);
    return $r ?: null;
}

/** mathslab.explainBack {comp} — a fresh question of a topic the learner knows, with its answer and no working. */
function mlb_explain_back_start(array $p): array {
    $m = mlb_member($p); if (!$m) return ['ok' => false, 'error' => 'members_only'];
    $mid = (string)$m['memberId'];
    $id = (string)($p['comp'] ?? ''); $c = mlb_comp($id);
    if (!$c || !mlb_available($id)) return ['ok' => false, 'error' => 'not_found'];
    $st = mlb_states($mid)[$id] ?? null;
    if (!$st || !in_array((string)$st['state'], MLB_GOOD, true)) return ['ok' => false, 'error' => 'know_it_first', 'detail' => 'Explaining comes once you know the topic. Practise and pass its check first.'];
    if ((int)db_row('SELECT COUNT(*) c FROM lab_explains WHERE memberId = ? AND createdAt >= ?', [$mid, gmdate('Y-m-d\TH:i:s', time() - 86400)])['c'] >= LABX_OPEN_PER_DAY)
        return ['ok' => false, 'error' => 'rate_limited'];
    $seed = random_int(1, 2000000000); $it = null;
    for ($form = 0; $form < 6 && !$it; $form++) { $x = mlb_item($id, $form, $seed); if ($x && !empty($x['steps']) && ($x['kind'] ?? 'num') !== 'mcq') $it = $x + ['_form' => $form]; }
    if (!$it) { $it = mlb_item($id, 0, $seed); if ($it) $it['_form'] = 0; }
    if (!$it) return ['ok' => false, 'error' => 'not_found'];
    $xid = 'LX-' . strtoupper(rand_hex(8));
    db_insert('lab_explains', ['explainId' => $xid, 'memberId' => $mid, 'lab' => (string)(lab_for_comp($id)['id'] ?? 'maths'), 'comp' => $id,
        'form' => (int)$it['_form'], 'seed' => $seed, 'status' => 'open', 'attempts' => 0, 'body' => '', 'facts' => '{}', 'pasted' => 0,
        'createdAt' => now_iso(), 'startedTs' => time(), 'acceptedAt' => '']);
    $prev = labx_accepted($mid, $id);
    return ['ok' => true, 'explainId' => $xid, 'title' => (string)$c['title'], 'stem' => (string)$it['stem'], 'diagram' => $it['diagram'] ?? null, 'lines' => $it['lines'] ?? null,
        'answer' => mlb_answer_text($it), 'minWords' => LABX_MIN_WORDS, 'maxWords' => LABX_MAX_WORDS,
        'before' => $prev ? ['body' => (string)$prev['body'], 'at' => (string)$prev['acceptedAt']] : null];
}

/** mathslab.explainBackSend {explainId, body, pasted} — check it; accepted, keep it. */
function mlb_explain_back_send(array $p): array {
    $m = mlb_member($p); if (!$m) return ['ok' => false, 'error' => 'members_only'];
    $mid = (string)$m['memberId'];
    $row = db_row('SELECT * FROM lab_explains WHERE explainId = ? AND memberId = ? LIMIT 1', [(string)($p['explainId'] ?? ''), $mid]);
    if (!$row) return ['ok' => false, 'error' => 'not_found'];
    if ($row['status'] === 'accepted') return ['ok' => false, 'error' => 'already_done'];
    $it = mlb_item((string)$row['comp'], (int)$row['form'], (int)$row['seed']);   // the question as it was handed out, never the client's copy
    if (!$it) return ['ok' => false, 'error' => 'not_found'];
    $body = trim(preg_replace('/[ \t]+/u', ' ', (string)($p['body'] ?? '')));
    $body = mb_substr($body, 0, 4000);
    $secs = max(0, time() - (int)$row['startedTs']);
    [$pass, $tips, $facts] = labx_check($body, mlb_comp((string)$row['comp']) ?: [], $it, $secs);
    $pasted = (int)$row['pasted'] + max(0, min(50, (int)($p['pasted'] ?? 0)));
    $patch = ['attempts' => (int)$row['attempts'] + 1, 'body' => $body, 'facts' => json_encode($facts + ['tips' => array_column($tips, 0)]), 'pasted' => $pasted];
    $xp = 0;
    if ($pass) {
        $first = !labx_accepted($mid, (string)$row['comp']);
        $patch += ['status' => 'accepted', 'acceptedAt' => now_iso()];
        if ($first && function_exists('mlb_award_xp')) $xp = mlb_award_xp($mid, LABX_XP);
    }
    db_update('lab_explains', $patch, ['explainId' => (string)$row['explainId']]);
    return ['ok' => true, 'accepted' => $pass, 'tips' => array_map(static fn($t) => ['k' => $t[0], 't' => $t[1]], $tips), 'words' => $facts['words'], 'xp' => $xp];
}
