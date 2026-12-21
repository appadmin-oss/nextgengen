<?php
declare(strict_types=1);

/**
 * Maths Lab — the engine (docs/MATH-LAB-PLAN.md §9).
 *
 * Members (free) climb from MC-001 to their real level on performance and
 * speed, then learn, practise, prove mastery, and keep it through spaced
 * reviews. Everything is marked here: the browser is sent questions, never
 * keys, and every question is regenerated from (competency, form, seed).
 * Non-members get Maths Lab Lite: practice with marking and worked solutions,
 * no record.
 */

/* The mastery check (9 Nov 2026): six questions, not ten, drawn from forms the learner did not just
   practise. It used to re-test, at length, exactly what practice had just shown — a learner who never
   erred answered 16 questions per topic, 3,200 for the Maths Lab. Practice past mastery adds almost
   nothing and is not retained (Cen, Koedinger & Junker 2007); 2–5 right in a row decide mastery equally
   well (Kelly et al. 2015). Five of six (83%) passes. */
const MLB_CHECK_ITEMS = 6;
const MLB_CHECK_PASS = 80;        // %: five of six
const MLB_READY_RUN = 3;          // unaided right answers in a row that open the check
const MLB_BOSS_PASS = 80;
const MLB_PRACTICE_ITEMS = 8;
const MLB_GATE_ITEMS = 6;
/* Owner, 4 Nov 2026: "Everyone must study. No cutting corners. No failing and failing and failing
   until you get the answer." So a topic's lesson must be studied before its practice opens, and a
   failed mastery check or boss is owed this many CORRECT practice answers before it is retaken. */
const MLB_RETAKE_OWED = 3;   // 8 Nov 2026: was 5 — five more of the same three templates taught the template, not the topic
const MLB_DAY_PRACTICE_XP = 60;   // practice XP cap a day: no grinding
const MLB_GOOD = ['known', 'mastered', 'secure', 'longterm'];
const MLB_STATE_ORDER = ['none' => 0, 'learning' => 1, 'review' => 1, 'practising' => 2, 'ready' => 3, 'known' => 4, 'mastered' => 5, 'secure' => 6, 'longterm' => 7];

/* ── Who may use the full Lab ── */
function mlb_member(array $p): ?array {
    $m = db_row('SELECT * FROM members WHERE memberId = ? LIMIT 1', [(string)($p['memberId'] ?? '')]);
    if (!$m || (string)$m['status'] !== 'active') return null;
    return function_exists('member_is_ngg') && !member_is_ngg($m) ? null : $m;
}
function mlb_today(): string { return function_exists('attendance_today') ? attendance_today() : gmdate('Y-m-d'); }

/* ── Profile and state ── */
function mlb_profile_row(string $mid): array {
    $p = db_row('SELECT * FROM mlab_profile WHERE memberId = ?', [$mid]);
    if ($p) return $p;
    $now = now_iso();
    db_insert('mlab_profile', ['memberId' => $mid, 'xp' => 0, 'streak' => 0, 'lastDay' => '', 'freezes' => 0, 'climbStage' => 1, 'climbDone' => 0,
        'momentum' => 0, 'xpDay' => '', 'xpToday' => 0, 'bosses' => '{}', 'createdAt' => $now, 'updatedAt' => $now]);
    return db_row('SELECT * FROM mlab_profile WHERE memberId = ?', [$mid]);
}
/**
 * The learner's profile in the CURRENT Lab. XP, the streak and its freezes are the learner's,
 * whichever Lab earned them (one streak — a child keeps it by studying any subject); where the climb
 * placed them, its momentum and the bosses beaten are per Lab (mlab_track), because Stage 3 of
 * Physics is not Stage 3 of Maths.
 */
function mlb_profile(string $mid): array { return mlb_track($mid) + mlb_profile_row($mid); }
function mlb_track(string $mid): array {
    $lab = lab_id();
    $t = db_row('SELECT climbStage, climbDone, momentum, bosses FROM mlab_track WHERE memberId = ? AND lab = ?', [$mid, $lab]);
    if ($t) return $t;
    $now = now_iso();
    try { db_insert('mlab_track', ['memberId' => $mid, 'lab' => $lab, 'climbStage' => 1, 'climbDone' => 0, 'momentum' => 0, 'bosses' => '{}', 'createdAt' => $now, 'updatedAt' => $now]); }
    catch (\Throwable $e) { /* a concurrent first visit made it */ }
    return db_row('SELECT climbStage, climbDone, momentum, bosses FROM mlab_track WHERE memberId = ? AND lab = ?', [$mid, $lab])
        ?: ['climbStage' => 1, 'climbDone' => 0, 'momentum' => 0, 'bosses' => '{}'];
}
function mlb_track_set(string $mid, array $patch): void {
    mlb_track($mid);
    db_update('mlab_track', $patch + ['updatedAt' => now_iso()], ['memberId' => $mid, 'lab' => lab_id()]);
}
function mlb_states(string $mid): array {
    $out = [];
    foreach (db_all('SELECT * FROM mlab_state WHERE memberId = ? AND comp LIKE ?', [$mid, mlb_prefix() . '-%']) as $r) $out[$r['comp']] = $r;
    return $out;
}
function mlb_set_state(string $mid, string $comp, array $patch): void {
    $patch['updatedAt'] = now_iso();
    if (db_row('SELECT id FROM mlab_state WHERE memberId = ? AND comp = ?', [$mid, $comp])) db_update('mlab_state', $patch, ['memberId' => $mid, 'comp' => $comp]);
    else db_insert('mlab_state', $patch + ['memberId' => $mid, 'comp' => $comp, 'state' => 'none', 'p' => 0.15, 'attempts' => 0, 'correct' => 0, 'fast' => 0, 'nextReview' => '', 'masteredAt' => '']);
}
function mlb_rank(string $state): int { return MLB_STATE_ORDER[$state] ?? 0; }
/**
 * A competency the learner may work on: every prerequisite is known or better, or not yet taught in the Lab.
 * A prerequisite from a LATER stage (the plan's sequencing problems: 055 needs 091/094, 058 needs 061) never
 * blocks — the topic introduces what it needs in place, and the full topic comes later. Blocking on it would
 * lock a Stage 6 topic behind Stage 10, and the climb could never finish Stage 6.
 */
function mlb_need_ahead(string $comp, string $need): bool { return (mlb_comp($need)['stage'] ?? 0) > (mlb_comp($comp)['stage'] ?? 0); }
function mlb_unlocked(string $comp, array $states): bool {
    // A band above the first opens through its promotion exam (mlb_promo_open); the member is the one whose states these are.
    $mid = (string)(reset($states)['memberId'] ?? '');
    if ($mid !== '' && !mlb_promo_band_open($mid, (int)(mlb_comp($comp)['stage'] ?? 1))) return false;
    foreach (mlb_comp($comp)['needs'] ?? [] as $need) {
        if (!mlb_available($need) || mlb_need_ahead($comp, $need)) continue;
        if (!in_array($states[$need]['state'] ?? 'none', MLB_GOOD, true)) return false;
    }
    return true;
}
function mlb_award_xp(string $mid, int $xp, bool $practice = false): int {
    $p = mlb_profile($mid); $day = mlb_today();
    $today = (string)$p['xpDay'] === $day ? (int)$p['xpToday'] : 0;
    if ($practice) $xp = max(0, min($xp, MLB_DAY_PRACTICE_XP - $today));
    db_update('mlab_profile', ['xp' => (int)$p['xp'] + $xp, 'xpDay' => $day, 'xpToday' => $today + ($practice ? $xp : 0), 'updatedAt' => now_iso()], ['memberId' => $mid]);
    return $xp;
}
/** A day counts once a session is finished. A missed day is covered by a freeze (earned every 7 days, at most 2). */
function mlb_touch_streak(string $mid): void {
    $p = mlb_profile($mid); $day = mlb_today();
    if ((string)$p['lastDay'] === $day) return;
    $gap = $p['lastDay'] ? (int)round((strtotime($day) - strtotime((string)$p['lastDay'])) / 86400) : 99;
    $streak = (int)$p['streak']; $fr = (int)$p['freezes'];
    if ($gap === 1) $streak++;
    elseif ($gap === 2 && $fr > 0) { $streak++; $fr--; }
    else $streak = 1;
    if ($streak % 7 === 0) $fr = min(2, $fr + 1);
    db_update('mlab_profile', ['streak' => $streak, 'freezes' => $fr, 'lastDay' => $day, 'updatedAt' => now_iso()], ['memberId' => $mid]);
}

/** A light knowledge-tracing step: how likely is it the learner knows this, after this answer? */
function mlb_bkt(float $p, bool $ok, bool $typed): float {
    $slip = 0.1; $guess = $typed ? 0.05 : 0.25; $learn = 0.15;
    $post = $ok ? $p * (1 - $slip) / ($p * (1 - $slip) + (1 - $p) * $guess) : $p * $slip / ($p * $slip + (1 - $p) * (1 - $guess));
    return round(min(0.995, $post + (1 - $post) * $learn), 4);
}

/* ── Building a session ── */
/**
 * Questions for a session. $skillOnly (the climb's placement gate, reviews and the boss) leaves
 * out the two "Why it works" forms a topic carries (mlb_why_forms; mlb_why_at() says where):
 * those teach the argument and belong in practice and the mastery check — a child placed by
 * "why is line 1 true?" about digit counts is being placed by the wrong question.
 */
function mlb_skill_forms(string $c): array {
    $all = array_keys(mlb_forms_of($c));
    $w = function_exists('mlb_why_at') ? mlb_why_at($c) : null;
    if ($w === null) return $all;
    $out = array_values(array_filter($all, static fn($i) => $i !== $w && $i !== $w + 1));
    return $out ?: $all;
}
/**
 * The questions for a session — picked so the learner has to THINK, not pattern-match (audit, 8 Nov 2026).
 *
 * The old picker drew a random form for each slot, independently. A topic has three forms, so eight slots
 * meant the same template two or three times, often back to back, and nothing stopped the SAME question
 * (same numbers, same sentence) coming round again: a sampled English session asked "They (finish) the
 * project yesterday" three times, a fractions session put the identical "why it works" argument up four
 * times with its lines reshuffled. A child's brain does the efficient thing with that — it learns the
 * template ("x + 7 = 25: subtract the number") and stops reading the question. Three rules now:
 *
 *  · NO REPEATS. A question is never asked twice in one session: a seed whose rendered question (stem,
 *    options as a set, lines) has already appeared is rerolled; a form that cannot produce anything new
 *    gives way to the next form.
 *  · ROTATE THE FORMS. Each topic deals its forms like cards — every form once, shuffled, before any
 *    comes round again, and never the same form twice in a row. Varied practice transfers; repeating one
 *    surface does not (Schmidt & Bjork 1992; Paas & Van Merriënboer 1994).
 *  · ONE "WHY" PER SESSION. The argument-ordering forms ask about the same proof every time; once is
 *    understanding, four times is memorising an order.
 */
function mlb_item_sig(?array $it): string {
    if (!$it) return '';
    $o = $it['options'] ?? null; if (is_array($o)) { $o = array_map('json_encode', $o); sort($o); }
    $l = $it['lines'] ?? null; if (is_array($l)) { $l = array_map('json_encode', $l); sort($l); }
    return md5(json_encode([$it['kind'] ?? '', $it['stem'] ?? '', $o, $l, $it['diagram'] ?? null]));
}
/**
 * A question's SKELETON (audit, 13 Nov 2026): its wording with the numbers, maths, quoted text and names
 * blanked. "Ebo has ₦389 and Ife has ₦163. How much more does Ebo have?" and "Ada has ₦696 and Funmi has
 * ₦310…" are different strings and the SAME question to a child — the old wording cap compared exact
 * stems, so a one-form topic served that skeleton seven times in a session. The caps now count skeletons.
 */
function mlb_item_skeleton(array $it): string {
    $s = is_string($it['stem'] ?? null) ? (string)$it['stem'] : (string)json_encode($it['stem'] ?? '');
    $s = preg_replace('/\$[^$]*\$/', '#', $s);                  // inline maths
    $s = preg_replace('/“[^”]*”|"[^"]*"|‘[^’]*’/u', 'Q', $s);       // quoted sentences
    $s = preg_replace('/[₦$]?\d[\d,]*(\.\d+)?/u', '#', $s);       // numbers and amounts
    $s = preg_replace('/\b[A-Z][a-z]+\b/', 'N', $s);             // names (and sentence starts, harmlessly)
    return md5(($it['kind'] ?? '') . '|' . trim((string)preg_replace('/\s+/', ' ', (string)$s)));
}
const MLB_WHY_FROM_STAGE = 5;   // proof questions in practice from here up (Stages 1–4 are primary-age foundations)
/* AT MOST HALF A SESSION IS MULTIPLE CHOICE where the topic has typed forms (owner, 13 Nov 2026:
   "English still feels guessable, mostly multiple choice"). Measured: English practice and checks were
   62% choice questions, and a guesser that never read the question — "pick the longest option" — was
   right 37% of the time against 25% chance. Recognising is not recalling; the cap fills the other half
   with questions the learner has to produce. A topic with no typed form is not cut short for it. */
function mlb_is_choice(?array $it): bool { return $it !== null && (in_array($it['kind'] ?? '', ['mcq', 'error'], true) || !empty($it['binary'])); }
function mlb_pick_items(array $comps, int $n, bool $preferTyped = false, bool $skillOnly = false, array $seen = [], array $avoidStems = [], bool $capChoice = true): array {
    $items = []; $deck = []; $last = []; $whyUsed = []; $stems = []; $i = 0; $guard = 0;
    $choiceCap = $capChoice && $n >= 4 ? intdiv($n, 2) : PHP_INT_MAX; $choiceN = 0; $hasTyped = [];
    for ($pass = 0; $pass < 2; $pass++) {
    // Pass 2 only when the typed questions ran out under the choice cap: the cap is lifted and the SAME
    // deck, rotation and repetition caps carry on, so a short bank gives a full session, never a repeat.
    if ($pass === 1) { if (count($items) >= $n || $choiceCap === PHP_INT_MAX) break; $choiceCap = PHP_INT_MAX; $guard = 0; }
    while (count($items) < $n && $guard++ < $n * 8 && $comps) {
        $c = $comps[$i % count($comps)]; $i++;
        $forms = mlb_forms_of($c); if (!$forms) continue;
        $w = function_exists('mlb_why_at') ? mlb_why_at($c) : null;
        $isWhy = static fn($f) => $w !== null && ($f === $w || $f === $w + 1);
        if (empty($deck[$c])) {
            $pool = $skillOnly ? mlb_skill_forms($c) : array_keys($forms);
            /* Proof questions, recalibrated (owner, 13 Nov 2026: "you may have taken the understanding how it
               works a little too far"). Measured: 116 of 200 Maths topics put a proof question in EVERY
               practice session and 112 in the mastery check, from primary subtraction up — so mastering
               "a - b" meant ordering an algebraic argument, and the ordering form is the most
               pattern-matchable question in the Lab (the "So…" line goes last). Now: the ordering form is
               never asked; "why is line N true?" only from Stage 5, at most once a session; checks never
               (they pass skillOnly). The argument itself stays in the lesson, where it teaches. */
            if ($w !== null) $pool = array_values(array_filter($pool, static fn($f) => $f !== $w + 1 && ($f !== $w || (int)(mlb_comp($c)['stage'] ?? 0) >= MLB_WHY_FROM_STAGE))) ?: $pool;
            if (!empty($whyUsed[$c])) $pool = array_values(array_filter($pool, static fn($f) => !$isWhy($f))) ?: $pool;
            shuffle($pool);
            /* Typed forms FIRST. This comparator was reversed until 13 Nov 2026 (b before a), so "prefer
               typed" put typed forms last: the quick check that can mark a topic known, and every review,
               asked the recognisable forms instead — recognition passing for recall. */
            if ($preferTyped) usort($pool, static function ($a, $b) use ($c) { return (int)empty(mlb_item($c, $a, 1)['typed']) <=> (int)empty(mlb_item($c, $b, 1)['typed']); });
            // never the same form twice in a row across a reshuffle
            if (count($pool) > 1 && isset($last[$c]) && $pool[0] === $last[$c]) { $pool[] = array_shift($pool); }
            $deck[$c] = $pool;
        }
        $picked = null; $tries = count($deck[$c]);
        while ($picked === null && $tries-- > 0) {
            $f = array_shift($deck[$c]);
            if ($isWhy($f) && !empty($whyUsed[$c])) continue;
            // not the form just asked, while another is waiting in the deck
            if ($f === ($last[$c] ?? null) && $deck[$c]) { $deck[$c][] = $f; continue; }
            if ($choiceN >= $choiceCap && mlb_is_choice(mlb_item($c, $f, 1))) {
                $hasTyped[$c] ??= (bool)array_filter(array_keys($forms), static fn($g) => !empty(mlb_item($c, $g, 1)['typed']));
                if ($hasTyped[$c]) { $deck[$c][] = $f; continue; }
            }
            for ($r = 0; $r < 8; $r++) {
                $seed = random_int(1, 2000000000); $it = mlb_item($c, $f, $seed);
                $sig = mlb_item_sig($it);
                /* The same WORDING more than twice is the same question to a child, whatever the options:
                   "Which of these REDUCES friction?" four times is one question asked four times. */
                $stemKey = mlb_item_skeleton($it);
                /* Twice per skeleton; three times for a picture question (the picture differs) and for a typed
                   SENTENCE (kind text: a different sentence to rewrite is different work every time). Not for a
                   typed NUMBER: "Ebo has ₦389 and Ife has ₦163 — how much more?" with new numbers is the very
                   repetition the owner reported, and it is held to two like any other shape (14 Nov 2026). */
                if ($sig === '' || isset($seen[$sig]) || ($stems[$stemKey] ?? 0) >= (empty($it['diagram']) && !(($it['kind'] ?? '') === 'text' && !empty($it['typed'])) ? 2 : 3)) continue;
                if (empty($it['diagram']) && isset($avoidStems[$stemKey])) continue;   // the same wording as a recent session
                $seen[$sig] = true; $stems[$stemKey] = ($stems[$stemKey] ?? 0) + 1;   // counted for picture questions too
                $picked = ['c' => $c, 'f' => $f, 's' => $seed]; break;
            }
        }
        if ($picked === null) continue;      // this topic has nothing new left: the session is shorter, never repetitive
        if (mlb_is_choice(mlb_item($picked['c'], $picked['f'], $picked['s']))) $choiceN++;
        if ($isWhy($picked['f'])) $whyUsed[$c] = true;
        $last[$c] = $picked['f'];
        $items[] = $picked;
    }
    }
    /* Last pass: where two neighbours are the same form of the same topic and a later question is not,
       swap it forward — the deck can only see one topic's history, the session sees all of it. */
    for ($k = 1; $k < count($items); $k++) {
        if ($items[$k]['c'] !== $items[$k - 1]['c'] || $items[$k]['f'] !== $items[$k - 1]['f']) continue;
        for ($j = $k + 1; $j < count($items); $j++) {
            if ($items[$j]['c'] !== $items[$k - 1]['c'] || $items[$j]['f'] !== $items[$k - 1]['f']) { [$items[$k], $items[$j]] = [$items[$j], $items[$k]]; break; }
        }
    }
    return $items;
}

/**
 * NO REPEATS ACROSS SESSIONS (owner, 13 Nov 2026: "Fix the repetition issue"). Inside a session nothing
 * repeated, but nothing remembered the session before: "Practise again" on a topic dealt back 61% of the
 * same English questions (63% the same wording), 21% in Physics and 11% in Maths, and on 35 English
 * topics 6 to 8 of the 8. The member's recent sessions in this Lab are read (no new table: the items are
 * on mlab_sessions) and the next session avoids what they asked, wording included. A thin topic is
 * never cut short to keep the rule: the avoided set narrows to the last two sessions, then to this
 * session alone, so what comes back is what was seen longest ago.
 */
const MLB_RECENT_SESSIONS = 8;
const MLB_RECENT_NEAR = 2;
function mlb_recent_seen(string $mid): array {
    $rows = db_all("SELECT items FROM mlab_sessions WHERE memberId = ? AND lab = ? AND mode NOT IN ('daily', 'chest') ORDER BY startedAt DESC LIMIT " . MLB_RECENT_SESSIONS, [$mid, lab_id()]);
    $out = ['sigs' => [], 'stems' => [], 'nearSigs' => [], 'nearStems' => []]; $age = 0;
    foreach ($rows as $r) {
        $age++;
        foreach ((array)json_decode((string)$r['items'], true) as $x) {
            if (!is_array($x) || !isset($x['c'], $x['f'], $x['s'])) continue;
            $it = mlb_available((string)$x['c']) ? mlb_x_item($x) : null;
            if (!$it) continue;
            $sg = mlb_item_sig($it); $out['sigs'][$sg] = true; if ($age <= MLB_RECENT_NEAR) $out['nearSigs'][$sg] = true;
            if (empty($it['diagram'])) { $k = mlb_item_skeleton($it); $out['stems'][$k] = true; if ($age <= MLB_RECENT_NEAR) $out['nearStems'][$k] = true; }
        }
    }
    return $out;
}
/** mlb_pick_items, avoiding what this member was asked lately; tiers widen only when the bank runs short. */
function mlb_pick_fresh(array $recent, array $comps, int $n, bool $preferTyped = false, bool $skillOnly = false): array {
    $items = mlb_pick_items($comps, $n, $preferTyped, $skillOnly, $recent['sigs'] ?? [], $recent['stems'] ?? []);
    /* Widen in steps, and never as far as asking an identical question again: the last step may reuse a
       recent SHAPE (a thin topic has no other), never a recent question. */
    foreach ([[$recent['nearSigs'] ?? [], $recent['nearStems'] ?? []], [$recent['sigs'] ?? [], []], [$recent['nearSigs'] ?? [], []]] as [$sigs, $stems]) {
        if (count($items) >= $n) break;
        $own = $sigs; foreach ($items as $x) { $it = mlb_x_item($x); if ($it) $own[mlb_item_sig($it)] = true; }
        $items = array_merge($items, mlb_pick_items($comps, $n - count($items), $preferTyped, $skillOnly, $own, $stems));
    }
    return $items;
}

/**
 * INTERLEAVING (audit, 8 Nov 2026). Eight questions on one topic is blocked practice: the learner always
 * knows which method the next question wants, so the one skill an exam tests first — telling WHICH method
 * a question needs — is never practised, and the session feels like a loop. Mixing earlier topics in is
 * the best-replicated fix in maths learning (Rohrer & Taylor 2007; Rohrer, Dedrick & Stershic 2015: a
 * large gain a month later). A practice session therefore carries up to two questions from topics the
 * learner already knows — this topic's prerequisites first, then other known topics from nearby stages —
 * placed among the new ones, never first, and never labelled.
 */
const MLB_MIX_ITEMS = 2;
function mlb_mix_comps(string $comp, array $states, int $k = MLB_MIX_ITEMS): array {
    $known = array_keys(array_filter($states, static fn($s) => in_array($s['state'] ?? 'none', MLB_GOOD, true)));
    $known = array_values(array_filter($known, static fn($c) => $c !== $comp && mlb_available($c)));
    if (!$known) return [];
    $needs = array_values(array_intersect(mlb_comp($comp)['needs'] ?? [], $known));
    $st = (int)(mlb_comp($comp)['stage'] ?? 0);
    $near = array_values(array_filter($known, static fn($c) => !in_array($c, $needs, true) && abs((int)(mlb_comp($c)['stage'] ?? 0) - $st) <= 1));
    shuffle($needs); shuffle($near);
    $out = array_slice(array_merge($needs, $near), 0, $k);
    if (count($out) < $k) { $rest = array_values(array_diff($known, $out)); shuffle($rest); $out = array_merge($out, array_slice($rest, 0, $k - count($out))); }
    return $out;
}
function mlb_interleave(array $main, array $mix): array {
    foreach ($mix as $x) { $pos = random_int(1, max(1, count($main))); array_splice($main, $pos, 0, [$x]); }
    return $main;
}

/**
 * PLACEMENT (8 Nov 2026) — finding what a learner already knows, the way the research does it.
 *
 * What was wrong. The climb started everyone at Stage 1 and walked up one gate at a time: a JSS3 learner
 * in Maths faced up to twenty gates, each a fresh "Question 1 of 6", so placement never seemed to end and
 * opened with counting. A gate passed only if EVERY answer was right AND fast, and anything less ended
 * placement for good — one careless slip, or a slow typist on a phone, fixed a strong learner's level
 * permanently. And a stage is the wrong unit: a child can be well ahead in Number and behind in Geometry,
 * and a single "stage" for both under-teaches one and over-teaches the other.
 *
 * What it does now — knowledge-space placement (Doignon & Falmagne; the method ALEKS is built on), with
 * an adaptive-testing ability estimate underneath it:
 *  · Every topic has a probability the learner knows it. It starts from an ABILITY per strand (Number,
 *    Algebra, Speech Work…), first set near where learners of that age usually are, and moved by every
 *    answer in that strand — big steps first, smaller as evidence builds (an Elo/IRT update).
 *  · The prerequisite graph does the rest: a right answer means everything that topic is built on is
 *    known; a wrong one means nothing built on it can be. One question settles many topics.
 *  · Each next question goes where it tells us most — the strand we know least about, at the topic
 *    closest to fifty-fifty for this learner. So the questions are neither trivial nor crushing.
 *  · It stops when little is still uncertain (usually 6–9 questions; never more than MLB_PLACE_MAX), with
 *    a ceiling on screen that only ever comes down. Nothing is timed, nothing marked while it runs.
 *  · Simulated against learners who know nothing, up to stage 3, up to the middle, everything, and
 *    uneven across strands — with and without careless slips — it classifies 92–100% of topics in most
 *    profiles, and its errors run the SAFE way: under 3% of topics are ever called known when they are
 *    not. A slip costs one topic, not the placement.
 * Topics it marks known come back in reviews within days, which catch what it stepped over; anything
 * answered wrong starts as learning; and a learner may redo it once a week.
 */
const MLB_PLACE_MAX = 15;
function mlb_place_start_stage(array $m): int {
    $n = count(mlb_stages());
    $age = null;
    if (function_exists('mp_age') && trim((string)($m['dob'] ?? '')) !== '') $age = mp_age(substr((string)$m['dob'], 0, 10), mlb_today());
    if ($age === null) return max(1, (int)round($n / 3));
    $frac = max(0.0, min(1.0, ($age - 8) / 9));
    return max(1, min($n, (int)round(1 + $frac * ($n - 1) * 0.75)));
}
function mlb_place_graph(): array {
    static $memo = [];
    $lab = lab_id(); if (isset($memo[$lab])) return $memo[$lab];
    $cs = []; foreach (mlb_competencies() as $c) if (mlb_available($c['id'])) $cs[$c['id']] = $c;
    $anc = [];
    $walk = function (string $id) use (&$walk, &$anc, $cs): array {
        if (isset($anc[$id])) return $anc[$id];
        $anc[$id] = []; $out = [];
        foreach ($cs[$id]['needs'] ?? [] as $n) if (isset($cs[$n])) { $out[$n] = true; foreach ($walk($n) as $a => $_) $out[$a] = true; }
        return $anc[$id] = $out;
    };
    foreach ($cs as $id => $_) $walk($id);
    $desc = array_fill_keys(array_keys($cs), []);
    foreach ($anc as $id => $as) foreach ($as as $a => $_) $desc[$a][$id] = true;
    return $memo[$lab] = ['cs' => $cs, 'anc' => $anc, 'desc' => $desc];
}
/** The model after these answers ([comp, right?, typed?] each), from a starting stage. */
function mlb_place_model(array $answers, int $s0): array {
    $g = mlb_place_graph(); $cs = $g['cs'];
    $strands = []; foreach ($cs as $c) $strands[(string)($c['strand'] ?? '')] = true;
    $th = array_fill_keys(array_keys($strands), (float)$s0); $thG = (float)$s0; $nS = array_fill_keys(array_keys($strands), 0);
    $sig = static fn(float $x): float => 1 / (1 + exp(-$x));
    $asked = []; $k = 0; $surprise = null;
    foreach ($answers as [$t, $ok]) {
        if (!isset($cs[$t])) continue; $s = (string)($cs[$t]['strand'] ?? ''); $st = (float)$cs[$t]['stage'];
        /* A SURPRISE — an answer the model gave under one chance in five (a wrong answer it expected right,
           or the reverse) — is as likely a slip or a lucky guess as news. It moves the estimate, and the
           next question checks it in the same strand, near the same stage, before anything is settled on it. */
        $e = $sig(($th[$s] - $st) / 1.2);
        $surprise = ($ok ? $e : 1 - $e) < 0.2 ? $t : null;
        /* The first answer in a strand moves it less on the way DOWN: one wrong answer is weak evidence
           (a slip, a misread), and the search that follows will find a real gap anyway. */
        $th[$s] += max(1.0, 6.0 / (1 + 0.5 * $nS[$s])) * ((int)$ok - $e) * (!$ok && !$nS[$s] ? 0.5 : 1.0);
        $thG += max(0.8, 5.0 / (1 + 0.3 * $k)) * ((int)$ok - $sig(($thG - $st) / 1.2));
        $nS[$s]++; $k++; $asked[$t] = (bool)$ok;
    }
    foreach ($th as $s => $v) if (!$nS[$s]) $th[$s] = $thG;
    $p = []; foreach ($cs as $id => $c) $p[$id] = $sig(($th[(string)($c['strand'] ?? '')] - (float)$c['stage']) / 1.2);
    /* A wrong answer on a topic the learner has ALREADY shown they can build on (something resting on it
       was answered right) is a slip, not a gap: it does not shut everything above it. */
    $slip = [];
    foreach ($asked as $t => $ok) if (!$ok) foreach ($g['desc'][$t] as $d => $_) if (!empty($asked[$d])) { $slip[$t] = true; break; }
    foreach ($asked as $t => $ok) {
        if ($ok) { foreach ($g['anc'][$t] as $a => $_) $p[$a] = max($p[$a], 0.9); }
        elseif (empty($slip[$t])) { foreach ($g['desc'][$t] as $d => $_) $p[$d] = min($p[$d], 0.15); }
    }
    foreach ($asked as $t => $ok) $p[$t] = $ok ? 0.95 : (empty($slip[$t]) ? 0.05 : 0.5);
    $unc = array_filter($p, static fn($v) => $v > 0.25 && $v < 0.75);
    $minQ = count(mlb_stages()) > 12 ? 8 : 6;
    $done = $k >= MLB_PLACE_MAX || ($k >= $minQ && count($unc) < 3 && $surprise === null);
    $next = null;
    if (!$done) {
        $best = [];
        foreach ($p as $id => $v) {
            if (isset($asked[$id])) continue; $s = (string)($cs[$id]['strand'] ?? '');
            if ($surprise !== null && ($s !== (string)($cs[$surprise]['strand'] ?? '') || abs((int)$cs[$id]['stage'] - (int)$cs[$surprise]['stage']) > 1)) continue;
            $w = 1.0; foreach ($g['desc'][$id] as $d => $_) if (isset($unc[$d])) $w += 0.2; foreach ($g['anc'][$id] as $a => $_) if (isset($unc[$a])) $w += 0.2;
            $best[$id] = $v * (1 - $v) / (1 + $nS[$s]) * $w;
        }
        // Among the three most informative, at random — so two children placed together don't see the same paper.
        // The test suite asks for the single best ($GLOBALS['__mlb_place_det']) so its outcomes are reproducible.
        arsort($best); $top = array_slice(array_keys($best), 0, empty($GLOBALS['__mlb_place_det']) ? 3 : 1);
        $next = $top ? $top[random_int(0, count($top) - 1)] : null;
        if ($next === null) $done = true;
    }
    return ['p' => $p, 'asked' => $asked, 'done' => $done, 'next' => $next, 'count' => $k,
            'atMost' => $done ? $k : min(MLB_PLACE_MAX, $k + max(1, min(count($unc), 2 * (int)ceil(log(count($unc) + 1, 2)))))];
}
function mlb_place_s0(array $s): int { return (int)substr((string)$s['ref'], 6) ?: 1; }   // ref = "place:<start stage>"
function mlb_place_answers(array $items, array $resp): array {
    $out = []; foreach ($items as $i => $x) if (isset($resp[$i])) $out[] = [$x['c'], !empty($resp[$i]['ok'])];
    return $out;
}
function mlb_place_item(string $comp): array { return mlb_pick_items([$comp], 1, true, true); }

/**
 * mathslab.replace — "I was placed wrong": the learner may redo placement, at most once a week per Lab.
 * Topics the placement marked known WITHOUT the learner ever answering a question on them go back to
 * untouched, so a placement that was too generous can come down as well as up; anything practised,
 * checked or mastered is the learner's and stays.
 */
const MLB_REPLACE_DAYS = 7;
function mlb_place_redo(array $p): array {
    $m = mlb_member($p); if (!$m) return ['ok' => false, 'error' => 'members_only'];
    $mid = (string)$m['memberId']; $prof = mlb_profile($mid);
    if (!(int)$prof['climbDone']) return ['ok' => true, 'already' => true];
    $key = 'mlab.placed.' . lab_id();
    $last = (string)(db_row('SELECT stateValue FROM member_state WHERE memberId = ? AND stateKey = ?', [$mid, $key])['stateValue'] ?? '');
    if ($last !== '' && strtotime($last) > time() - MLB_REPLACE_DAYS * 86400)
        return ['ok' => false, 'error' => 'too_soon', 'detail' => 'You can redo placement once a week. Your reviews will move you on meanwhile.'];
    foreach (mlb_states($mid) as $c => $st) {
        if ((string)$st['state'] === 'known' && (int)($st['attempts'] ?? 0) === 0) mlb_set_state($mid, $c, ['state' => 'none', 'nextReview' => '', 'masteredAt' => '']);
    }
    mlb_track_set($mid, ['climbDone' => 0, 'climbStage' => 1, 'momentum' => 0]);
    db_upsert('member_state', ['memberId' => $mid, 'stateKey' => $key, 'stateValue' => now_iso(), 'updatedAt' => now_iso()], ['memberId', 'stateKey'], ['stateValue' => now_iso(), 'updatedAt' => now_iso()]);
    return ['ok' => true];
}

/** The learner's current run of unaided right answers on a topic, across recent practice sessions (newest last). */
function mlb_run(string $mid, string $comp): array {
    $seq = [];
    foreach (db_all("SELECT items, resp FROM mlab_sessions WHERE memberId = ? AND lab = ? AND mode = 'practice' ORDER BY startedAt DESC LIMIT 4", [$mid, lab_id()]) as $r) {
        $its = json_decode((string)$r['items'], true) ?: []; $rs = json_decode((string)$r['resp'], true) ?: []; $mine = [];
        foreach ($its as $i => $x) if (($x['c'] ?? '') === $comp && isset($rs[$i])) $mine[] = [!empty($rs[$i]['ok']) && (int)($rs[$i]['hints'] ?? 0) === 0, $x];
        $seq = array_merge($mine, $seq);
    }
    $run = []; for ($k = count($seq) - 1; $k >= 0 && $seq[$k][0]; $k--) $run[] = $seq[$k][1];
    $typedForms = array_filter(array_keys(mlb_forms_of($comp)), static fn($f) => !empty(mlb_item($comp, $f, 7)['typed']));
    $typedInRun = (bool)array_filter($run, static fn($x) => !empty(mlb_x_item($x)['typed']));
    return ['n' => count($run), 'ok' => count($run) >= MLB_READY_RUN && (!$typedForms || $typedInRun)];
}

/**
 * STUCK (wheel-spinning; Beck & Gong 2013). A learner who cannot get three right in a row within ten
 * tries is not learning from more of the same, and a system that keeps serving them items teaches them
 * that they "can't do it". The commonest cause is a gap BELOW the topic — learners weakest in the
 * prerequisites spin five times as often (Gong & Beck) — so the remedy is to change approach, not to
 * insist: name the weakest prerequisite if there is one, offer the worked example again, or a different
 * topic for now. Read from the learner's last ten answers on this topic across sessions, so the signal
 * survives leaving and coming back.
 */
const MLB_STUCK_WINDOW = 10;
function mlb_stuck(string $mid, string $comp): ?array {
    $answers = [];
    foreach (db_all("SELECT items, resp FROM mlab_sessions WHERE memberId = ? AND lab = ? AND mode = 'practice' ORDER BY startedAt DESC LIMIT 6", [$mid, lab_id()]) as $r) {
        $its = json_decode((string)$r['items'], true) ?: []; $rs = json_decode((string)$r['resp'], true) ?: [];
        $mine = [];
        foreach ($its as $i => $x) if (($x['c'] ?? '') === $comp && isset($rs[$i])) $mine[] = !empty($rs[$i]['ok']);
        $answers = array_merge($mine, $answers);   // oldest session first
    }
    $last = array_slice($answers, -MLB_STUCK_WINDOW);
    if (count($last) < MLB_STUCK_WINDOW) return null;
    $run = 0; $best = 0; foreach ($last as $ok) { $run = $ok ? $run + 1 : 0; $best = max($best, $run); }
    if ($best >= 3) return null;
    $states = mlb_states($mid); $weak = null;
    foreach (mlb_comp($comp)['needs'] ?? [] as $n) {
        if (!mlb_available($n)) continue;
        $pn = (float)($states[$n]['p'] ?? 0); $good = in_array($states[$n]['state'] ?? 'none', MLB_GOOD, true);
        $score = $good ? $pn + 1 : $pn;            // a known prerequisite is the last suspect
        if ($weak === null || $score < $weak[1]) $weak = [$n, $score];
    }
    return ['right' => count(array_filter($last)), 'of' => count($last),
            'prereq' => $weak ? ['comp' => $weak[0], 'title' => mlb_comp($weak[0])['title'] ?? $weak[0]] : null,
            'message' => 'This one is not clicking yet, and more of the same won’t help. Let’s change tack.'];
}

/**
 * "SHOW ME YOU KNOW IT" — mathslab.start {mode: 'quick', comp}. The expertise-reversal effect (Kalyuga
 * 2007): step-by-step instruction that helps a beginner gets in the way of someone who already knows the
 * topic, and the recommended remedy is a RAPID check of what they know. Three questions, typed answers
 * where the topic has them, no hints; all three right opens Practise (the lesson counts as studied). It
 * proves, it does not skip — the owner's "everyone must study" (4 Nov 2026) is about not getting past a
 * topic without learning it, and this is proof of having learned it. Anything less and the lesson is the
 * way in, with nothing lost and nothing marked against the learner. Once a day per topic.
 */
const MLB_QUICK_ITEMS = 3;

/** mathslab.start — {mode: climb|practice|check|review|boss, comp?, stage?} */
function mlb_start(array $p): array {
    $m = mlb_member($p); if (!$m) return ['ok' => false, 'error' => 'members_only'];
    $mid = (string)$m['memberId']; $prof = mlb_profile($mid); $states = mlb_states($mid);
    $mode = (string)($p['mode'] ?? ''); $comp = (string)($p['comp'] ?? ''); $ref = '';
    $recent = in_array($mode, ['climb', 'exam'], true) ? null : mlb_recent_seen($mid);
    // Back after a long absence: the welcome-back check comes first (mlb_back_due).
    if ($mode !== 'climb' && !($mode === 'mini' && !empty($p['back'])) && ($away = mlb_back_due($mid, $prof, $states)))
        return ['ok' => false, 'error' => 'welcome_back_first', 'detail' => 'You have been away ' . $away . ' days. Start with the short welcome-back check: it shows what held and what to refresh.'];
    if ($mode === 'climb') {
        if ((int)$prof['climbDone']) return ['ok' => false, 'error' => 'climb_done'];
        $s0 = mlb_place_start_stage($m); $ref = 'place:' . $s0;
        $first = mlb_place_model([], $s0)['next'];
        $items = $first ? mlb_place_item($first) : [];
        if (!$items) return ['ok' => false, 'error' => 'not_available'];
    } elseif ($mode === 'practice' || $mode === 'check') {
        if (!mlb_available($comp)) return ['ok' => false, 'error' => 'not_available'];
        if (!mlb_unlocked($comp, $states)) return ['ok' => false, 'error' => 'locked', 'needs' => array_values(array_filter(mlb_comp($comp)['needs'], fn($x) => !in_array($states[$x]['state'] ?? 'none', MLB_GOOD, true) && mlb_available($x)))];
        $cs = $states[$comp] ?? []; $good = in_array($cs['state'] ?? 'none', MLB_GOOD, true);
        // The lesson first, every time it is not already known: no practising a topic nobody has studied.
        if (!$good && (string)($cs['studiedAt'] ?? '') === '') return ['ok' => false, 'error' => 'not_studied'];
        // The check is earned by practice, never retried until it gives way.
        if ($mode === 'check' && (int)($cs['owed'] ?? 0) > 0) return ['ok' => false, 'error' => 'practice_owed', 'owed' => (int)$cs['owed']];
        if ($mode === 'check' && ($cs['state'] ?? 'none') !== 'ready') return ['ok' => false, 'error' => 'not_ready'];
        $ref = $comp;
        if ($mode === 'check') $items = mlb_pick_fresh($recent, [$comp], MLB_CHECK_ITEMS, true, true);   // the skill, never the proof; typed first
        else {
            $mixC = mlb_mix_comps($comp, $states);
            $main = mlb_pick_fresh($recent, [$comp], MLB_PRACTICE_ITEMS - count($mixC));
            $items = $mixC ? mlb_interleave($main, mlb_pick_fresh($recent, $mixC, count($mixC), false, true)) : $main;
        }
    } elseif ($mode === 'quick') {
        if (!mlb_available($comp)) return ['ok' => false, 'error' => 'not_available'];
        if (!mlb_unlocked($comp, $states)) return ['ok' => false, 'error' => 'locked'];
        if ((string)($states[$comp]['studiedAt'] ?? '') !== '' || in_array($states[$comp]['state'] ?? 'none', MLB_GOOD, true)) return ['ok' => false, 'error' => 'already_open'];
        if (db_row("SELECT 1 FROM mlab_sessions WHERE memberId = ? AND mode = 'quick' AND ref = ? AND startedAt >= ? LIMIT 1", [$mid, $comp, mlb_today()])) return ['ok' => false, 'error' => 'quick_today'];
        $ref = $comp;
        $items = mlb_pick_fresh($recent, [$comp], MLB_QUICK_ITEMS, true, true);
    } elseif ($mode === 'review') {
        $due = mlb_due($states); if (!$due) return ['ok' => false, 'error' => 'nothing_due'];
        /* One question per due topic, always: a review exists to check THAT topic, so freshness is a
           preference here, never a reason to drop a topic and ask another twice. */
        $items = [];
        foreach (array_slice($due, 0, 6) as $c) { $one = mlb_pick_fresh($recent, [$c], 1, true, true) ?: mlb_pick_items([$c], 1, true, true); if ($one) $items[] = $one[0]; }
    } elseif ($mode === 'boss') {
        $st = (int)($p['stage'] ?? 0); $ref = (string)$st;
        $comps = mlb_stages()[$st]['comps'] ?? [];
        if (!$comps || !mlb_stage_available($st)) return ['ok' => false, 'error' => 'not_available'];
        foreach ($comps as $c) if (!in_array($states[$c]['state'] ?? 'none', MLB_GOOD, true)) return ['ok' => false, 'error' => 'boss_locked'];
        $items = mlb_pick_fresh($recent, $comps, 12, false, true);
    } elseif ($mode === 'mini' && !empty($p['promo'])) {
        // The review a failed promotion exam asks for (mlb_promo_status 'review'): the topics it caught them on.
        $paper = (string)$p['promo']; $P = mlb_papers()[$paper] ?? null;
        if (!$P || empty($P['promo'])) return ['ok' => false, 'error' => 'bad_paper'];
        $comps = array_values(array_filter(mlb_promo_json($mid, (string)$P['promo'], 'promoMiss')['comps'] ?? [], 'mlb_available'));
        if (!$comps) return ['ok' => false, 'error' => 'nothing_to_review'];
        $ref = 'promo:' . $paper;
        $items = mlb_pick_fresh($recent, $comps, min(MLB_PROMO_REVIEW_MAX, max(count($comps), 4)), true, true);
    } elseif ($mode === 'mini' && !empty($p['back'])) {
        // Welcome back (mlb_back_due): what they knew, the oldest and the most missed first.
        if (!mlb_back_due($mid, $prof, $states)) return ['ok' => false, 'error' => 'not_away'];
        $comps = mlb_mini_pick($mid, array_filter($states, static fn($x) => in_array($x['state'] ?? '', MLB_GOOD, true)));
        if (!$comps) return ['ok' => false, 'error' => 'not_enough'];
        $ref = 'back'; $items = mlb_pick_fresh($recent, $comps, MLB_BACK_ITEMS, true, true);
    } elseif ($mode === 'mini') {
        // A short look back (owner, 5 Nov 2026: "a mini review feature after a long time of practice").
        $st = (int)($p['stage'] ?? 0); $ref = $st ? (string)$st : '';
        $comps = mlb_mini_pick($mid, $states, $st);
        if (count($comps) < 2) return ['ok' => false, 'error' => 'not_enough'];
        $items = mlb_pick_fresh($recent, $comps, min(MLB_MINI_ITEMS, max(count($comps), 3)), false, true);
    } elseif ($mode === 'exam') {
        // A practice paper is open to every member whatever their place on the map: it is exam practice, not a step on the path.
        if (!lab_has('exams')) return ['ok' => false, 'error' => 'not_offered'];
        $paper = (string)($p['paper'] ?? ''); if (!isset(mlb_papers()[$paper])) return ['ok' => false, 'error' => 'bad_paper'];
        if (!empty(mlb_papers()[$paper]['promo'])) {
            /* One promotion paper at a time (exam review, 18 Dec 2026). Sitting two at once let a learner hand one
               in blank to see every worked solution and then pass the other; walking away from one and starting
               another skipped both the review that follows a fail and the integrity record. So: a paper whose time has run out is
               marked as it stands (blank answers are wrong), and one still in time is RESUMED, never doubled. */
            mlb_promo_close_stale($mid); $states = mlb_states($mid);
            $open = db_row("SELECT * FROM mlab_sessions WHERE memberId = ? AND mode = 'exam' AND ref = ? AND finishedAt = '' ORDER BY startedAt DESC LIMIT 1", [$mid, $paper]);
            if ($open) {
                $resp = json_decode((string)$open['resp'], true) ?: [];
                return mlb_start_out((string)$open['sessionId'], 'exam', $paper, json_decode((string)$open['items'], true) ?: [])
                    + ['resumed' => true, 'elapsed' => max(0, time() - (int)strtotime((string)$open['startedAt'])), 'saved' => mlb_saved_answers($resp)];
            }
            $ps = array_column(mlb_promo_status($mid, $states), null, 'paper')[$paper] ?? null;
            if (!$ps || $ps['state'] !== 'due') return ['ok' => false, 'error' => 'promo_' . ($ps['state'] ?? 'ahead'),
                'detail' => ($ps['state'] ?? '') === 'review' ? 'First the short review of the topics the last exam caught you on. Pass it and the exam opens again.'
                    : (($ps['state'] ?? '') === 'relearn' ? 'First go back through ' . $ps['covers'] . ' at your own pace: ' . $ps['relearn']['left'] . ' topic' . ($ps['relearn']['left'] === 1 ? '' : 's') . ' still to go over again.'
                    : (in_array($ps['state'] ?? '', ['passed', 'open'], true) ? 'This band is already open to you.' : 'Know every topic of ' . ($ps['covers'] ?? 'the band below') . ' first.'))];
        }
        $ref = $paper; $items = !empty(mlb_papers()[$paper]['theory']) ? mlb_theory_pick($paper, mlb_recent_seen($mid)['sigs']) : mlb_exam_pick($paper, mlb_recent_seen($mid)['sigs']);
        if (count($items) < mlb_papers()[$paper]['n']) return ['ok' => false, 'error' => 'not_available'];
    } else return ['ok' => false, 'error' => 'bad_mode'];
    $sid = 'MLS-' . strtoupper(rand_hex(8));
    db_insert('mlab_sessions', ['sessionId' => $sid, 'memberId' => $mid, 'lab' => lab_id(), 'mode' => $mode, 'ref' => $ref, 'items' => json_encode($items), 'resp' => '{}', 'startedAt' => now_iso(), 'finishedAt' => '', 'integrity' => '{}']);
    return mlb_start_out($sid, $mode, $ref, $items);
}
/** What a started (or resumed) session sends the client: never a key, a why line or a step. */
function mlb_start_out(string $sid, string $mode, string $ref, array $items): array {
    return ['ok' => true, 'sessionId' => $sid, 'mode' => $mode, 'ref' => $ref,
        'title' => mlb_session_title($mode, $ref),
        'minutes' => $mode === 'exam' ? mlb_papers()[$ref]['minutes'] : 0,
        'atMost' => $mode === 'climb' ? MLB_PLACE_MAX : 0,
        'theory' => $mode === 'exam' && !empty(mlb_papers()[$ref]['theory']) ? ['chooseB' => (int)mlb_papers()[$ref]['chooseB']] : null,
        'promo' => $mode === 'exam' && !empty(mlb_papers()[$ref]['promo']) ? ['band' => mlb_papers()[$ref]['band'], 'pass' => MLB_PROMO_PASS, 'awayMax' => MLB_PROMO_AWAY_MAX] : null,
        'items' => array_map(static fn($x) => mlb_public(mlb_x_item($x)) + ['comp' => $x['c'], 'compTitle' => mlb_comp($x['c'])['title']], $items)];
}
/** The answers a resumed paper already holds, index => answer, as the exam hall shows them. */
function mlb_saved_answers(array $resp): array {
    $o = []; foreach ($resp as $k => $r) if (is_array($r) && array_key_exists('a', $r)) $o[(string)$k] = $r['a'];
    return $o;
}
/** Every promotion paper of this member whose time (and grace) ran out unhanded-in is handed in now, as it stands. */
function mlb_promo_close_stale(string $mid): void {
    foreach (db_all("SELECT sessionId, ref, startedAt FROM mlab_sessions WHERE memberId = ? AND mode = 'exam' AND finishedAt = '' AND ref LIKE 'promo-%'", [$mid]) as $r) {
        $P = mlb_papers()[(string)$r['ref']] ?? null; if (!$P) continue;
        if (time() > (int)strtotime((string)$r['startedAt']) + 60 * (int)$P['minutes'] + MLB_EXAM_GRACE) mlb_finish(['memberId' => $mid, 'sessionId' => (string)$r['sessionId']]);
    }
}
/**
 * Change a session's answers without losing one sent at the same moment (exam review, 18 Dec 2026: the hall saves
 * on every pick and again on moving on, so two saves overlap, and a plain read-change-write kept only the last).
 * Compare-and-swap on the stored JSON, retried: portable to SQLite and MySQL, no lock held. $fn gets the answers
 * as they are now and returns the new answers, or a string error. Refused once the session is handed in.
 */
function mlb_resp_cas(string $sid, callable $fn) {
    for ($try = 0; $try < 8; $try++) {
        $row = db_row('SELECT resp, finishedAt FROM mlab_sessions WHERE sessionId = ?', [$sid]);
        if (!$row) return 'not_found';
        if ((string)$row['finishedAt'] !== '') return 'finished';
        $old = (string)$row['resp']; $cur = json_decode($old, true) ?: [];
        $new = $fn($cur); if (is_string($new)) return $new;
        $enc = json_encode((object)$new);
        if ($enc === $old || db_exec("UPDATE mlab_sessions SET resp = ? WHERE sessionId = ? AND resp = ? AND finishedAt = ''", [$enc, $sid, $old]) > 0) return $new;
        usleep(random_int(2000, 15000));
    }
    return 'busy';
}
function mlb_session_title(string $mode, string $ref): string {
    if ($mode === 'exam') return mlb_papers()[$ref]['title'] ?? 'Practice paper';
    if ($mode === 'mini' && $ref === 'back') return 'Welcome back · what you knew';
    if ($mode === 'mini' && str_starts_with($ref, 'promo:')) return 'Review before the promotion exam · ' . (mlb_papers()[substr($ref, 6)]['band'] ?? '');
    if ($mode === 'mini') return 'Mini review' . ($ref !== '' ? ' · Stage ' . $ref . ': ' . (mlb_stages()[(int)$ref]['title'] ?? '') : ' · what you learned earlier');
    if ($mode === 'climb') return str_starts_with($ref, 'place') ? 'Finding your level' : 'Stage ' . $ref . ' gate · ' . mlb_stages()[(int)$ref]['title'];
    if ($mode === 'boss') return 'Stage ' . $ref . ' boss · ' . mlb_stages()[(int)$ref]['title'];
    if ($mode === 'review') return 'Review: keep what you know';
    if ($mode === 'quick') return 'Show me you know it · ' . (mlb_comp($ref)['title'] ?? '');
    $c = mlb_comp($ref); return ($mode === 'check' ? 'Mastery check · ' : 'Practice · ') . ($c['title'] ?? '');
}
function mlb_session(string $mid, string $sid): ?array {
    // The daily problem is answered only through mathslab.dailyAnswer (its own tries and reward), never as a session.
    $s = db_row("SELECT * FROM mlab_sessions WHERE sessionId = ? AND memberId = ? AND mode NOT IN ('daily', 'chest')", [$sid, $mid]);
    // A session is answered and scored in the Lab it was started in, whatever the request says.
    if ($s) lab_use((string)($s['lab'] ?? 'maths') ?: 'maths');
    return $s ?: null;
}

/* ── A paper's integrity (owner, 18 Dec 2026: "Tighten the AI defense") ──
 * Copy and paste are already off in every Lab (components.jsx, nggLearnGuardInstall). What is left is the
 * second screen: the candidate leaves the exam to ask a chatbot, or types its answer in from another device.
 * A paper therefore records, on the server, each time the exam screen was left and for how long, each
 * blocked copy or paste, and each block of text that arrived in one go (an insert, dictation or a paste a
 * phone keyboard did not report). The report shows it to the candidate; staff see it beside the score; and a
 * PROMOTION exam does not count when it was left more than MLB_PROMO_AWAY_MAX times or for more than
 * MLB_PROMO_AWAY_SECS in all — it must be sat in one go, as in a hall. */
const MLB_INTEGRITY_EVENTS = ['away', 'paste', 'copy', 'burst'];
function mlb_integrity_of(array $s): array {
    $j = json_decode((string)($s['integrity'] ?? ''), true);
    return (is_array($j) ? $j : []) + ['away' => 0, 'awaySecs' => 0, 'paste' => 0, 'copy' => 0, 'burst' => 0];
}
/** mathslab.integrity — one event from a paper in progress: {sessionId, event: away|paste|copy|burst, secs (for away)}. */
function mlb_integrity(array $p): array {
    $m = mlb_member($p); if (!$m) return ['ok' => false, 'error' => 'members_only'];
    $s = mlb_session((string)$m['memberId'], (string)($p['sessionId'] ?? '')); if (!$s) return ['ok' => false, 'error' => 'not_found'];
    if ((string)$s['mode'] !== 'exam') return ['ok' => false, 'error' => 'not_a_paper'];
    if ((string)$s['finishedAt'] !== '') return ['ok' => false, 'error' => 'finished'];
    $ev = (string)($p['event'] ?? ''); if (!in_array($ev, MLB_INTEGRITY_EVENTS, true)) return ['ok' => false, 'error' => 'bad_event'];
    $g = mlb_integrity_of($s);
    $g[$ev] = min(999, (int)$g[$ev] + 1);
    if ($ev === 'away') $g['awaySecs'] = min(99999, (int)$g['awaySecs'] + max(0, min(3600, (int)($p['secs'] ?? 0))));
    db_update('mlab_sessions', ['integrity' => json_encode($g)], ['sessionId' => $s['sessionId']]);
    return ['ok' => true, 'integrity' => $g];
}
/** What a paper's integrity record means, in words: clean, noted, or (on a promotion exam) void. */
function mlb_integrity_verdict(array $g, bool $promo): array {
    $away = (int)$g['away']; $secs = (int)$g['awaySecs']; $tries = (int)$g['paste'] + (int)$g['copy']; $burst = (int)$g['burst'];
    $void = $promo && ($away > MLB_PROMO_AWAY_MAX || $secs > MLB_PROMO_AWAY_SECS || $burst > MLB_PROMO_BURST_MAX);
    $bits = [];
    if ($away) $bits[] = 'left the exam screen ' . $away . ' time' . ($away === 1 ? '' : 's') . ' (' . ($secs >= 60 ? intdiv($secs, 60) . ' min ' . ($secs % 60) . ' s' : $secs . ' s') . ' away)';
    if ($tries) $bits[] = $tries . ' copy or paste attempt' . ($tries === 1 ? '' : 's') . ' (blocked)';
    if ($burst) $bits[] = $burst . ' block' . ($burst === 1 ? '' : 's') . ' of text that arrived all at once';
    return $g + ['clean' => !$bits, 'void' => $void, 'note' => $bits ? 'During this paper you ' . implode('; ', $bits) . '.' : 'Sat in one go: never left the exam screen.'];
}

/** mathslab.answer — one answer. Practice says at once whether it is right; a gate, check, review or boss says so at the end. */
function mlb_answer(array $p): array {
    $m = mlb_member($p); if (!$m) return ['ok' => false, 'error' => 'members_only'];
    $mid = (string)$m['memberId'];
    $s = mlb_session($mid, (string)($p['sessionId'] ?? '')); if (!$s) return ['ok' => false, 'error' => 'not_found'];
    if ((string)$s['finishedAt'] !== '') return ['ok' => false, 'error' => 'finished'];
    $items = json_decode((string)$s['items'], true); $i = (int)($p['index'] ?? -1);
    if (!isset($items[$i])) return ['ok' => false, 'error' => 'bad_index'];
    // A paper's clock is the server's: an answer after the time (and a short grace for the network) is refused, as the real exam would.
    if ((string)$s['mode'] === 'exam' && time() > strtotime((string)$s['startedAt']) + 60 * (int)(mlb_papers()[(string)$s['ref']]['minutes'] ?? 0) + MLB_EXAM_GRACE) return ['ok' => false, 'error' => 'time_up'];
    $resp = json_decode((string)$s['resp'], true) ?: [];   // as read; the write below re-reads (mlb_resp_cas)
    /* The exam hall (handoff TODO 2): in a paper, as in the real exam, an answer can be changed — or rubbed
       out — until the paper is handed in or the time is up. It is still marked here, never shown: nothing
       about right or wrong goes back until the paper is finished. Every other mode stays one-shot. */
    $isExam = (string)$s['mode'] === 'exam';
    if ($isExam && ($p['answer'] ?? '') === '') {
        $resp = mlb_resp_cas((string)$s['sessionId'], static function (array $r) use ($i) { unset($r[$i]); return $r; });
        if (is_string($resp)) return ['ok' => false, 'error' => $resp];
        return ['ok' => true, 'recorded' => true, 'cleared' => true, 'answered' => count($resp), 'total' => count($items)];
    }
    if (isset($resp[$i]) && !$isExam) return ['ok' => false, 'error' => 'already_answered'];
    $x = $items[$i]; $it = mlb_x_item($x);
    if (($it['kind'] ?? '') === 'theory') {
        // A theory answer: one short answer per part and the working, each held to a size.
        $raw = is_array($p['answer'] ?? null) ? $p['answer'] : [];
        $p['answer'] = ['p' => array_map(static fn($v) => is_array($v) ? array_map(static fn($w) => mb_substr((string)$w, 0, 40), array_slice(array_values($v), 0, 2)) : mb_substr((string)$v, 0, 120),
                        array_slice(array_values((array)($raw['p'] ?? [])), 0, count($it['parts']))), 'w' => mb_substr((string)($raw['w'] ?? ''), 0, 4000)];
    }
    $mk = mlb_mark($it, $p['answer'] ?? '');
    $one = (isset($mk['marks']) ? ['marks' => $mk['marks'], 'of' => $mk['of']] : []) + ['ok' => $mk['ok'], 'ms' => max(0, (int)($p['ms'] ?? 0)), 'hints' => min(2, max(0, (int)($p['hints'] ?? 0))), 'conf' => (string)($p['conf'] ?? ''),
        'a' => is_array($p['answer'] ?? null) ? $p['answer'] : mb_substr((string)($p['answer'] ?? ''), 0, 120)];
    $resp = mlb_resp_cas((string)$s['sessionId'], static function (array $r) use ($i, $one, $isExam) {
        if (isset($r[$i]) && !$isExam) return 'already_answered';
        $r[$i] = $one; return $r;
    });
    if (is_string($resp)) return ['ok' => false, 'error' => $resp];
    $out = ['ok' => true, 'recorded' => true, 'answered' => count($resp), 'total' => count($items)];
    if ((string)$s['mode'] === 'climb' && str_starts_with((string)$s['ref'], 'place:') && count($resp) === count($items)) {
        $pm = mlb_place_model(mlb_place_answers($items, $resp), mlb_place_s0($s)); $add = [];
        if (!$pm['done'] && $pm['next']) {
            $add = mlb_place_item($pm['next']);
            if ($add) { $items = array_merge($items, $add); db_update('mlab_sessions', ['items' => json_encode($items)], ['sessionId' => $s['sessionId']]); }
        }
        $out['total'] = count($items);
        /* The counter's ceiling is the true bound, MLB_PLACE_MAX, and never moves. An estimate ("about 9")
           can be overtaken when a surprising answer needs checking, and a total that grows is the exact
           fault being fixed here; the search simply ends early when it is sure. */
        $out += ['done' => $pm['done'] || !$add, 'atMost' => MLB_PLACE_MAX,
                 'items' => array_map(static fn($x) => mlb_public(mlb_x_item($x)) + ['comp' => $x['c'], 'compTitle' => mlb_comp($x['c'])['title']], $add)];
    }
    if ((string)$s['mode'] === 'practice') {
        $st = mlb_states($mid)[$x['c']] ?? null;
        $pk = mlb_bkt((float)($st['p'] ?? 0.15), $mk['ok'] && $resp[$i]['hints'] < 2, !empty($it['typed']));
        $att = (int)($st['attempts'] ?? 0) + 1; $cor = (int)($st['correct'] ?? 0) + ($mk['ok'] ? 1 : 0);
        $cur = (string)($st['state'] ?? 'none'); $new = $cur;
        $owed = max(0, (int)($st['owed'] ?? 0) - ($mk['ok'] && $resp[$i]['hints'] < 1 ? 1 : 0));   // only an unaided right answer pays it down
        /* Ready when the learner has SHOWN it: three unaided right answers in a row on this topic (one of
           them typed, when the topic has typed forms, so recognition alone cannot pass), or the model is
           very sure. Not "six attempts and five right" — that rule kept a learner who never erred on the
           same topic after it had stopped teaching them anything. */
        $run = mlb_run($mid, $x['c']);
        if (mlb_rank($cur) < mlb_rank('known')) $new = $owed === 0 && ($run['ok'] || ($pk >= 0.95 && $att >= MLB_READY_RUN)) ? 'ready' : ($pk >= 0.6 ? 'practising' : 'learning');
        mlb_set_state($mid, $x['c'], ['p' => $pk, 'attempts' => $att, 'correct' => $cor, 'state' => $new, 'owed' => $owed]);
        $out += ['correct' => $mk['ok'], 'why' => $mk['why'], 'formNote' => $mk['form'], 'answer' => mlb_answer_text($it), 'steps' => $it['steps'], 'state' => $new, 'p' => $pk,
            'xp' => $mk['ok'] ? mlb_award_xp($mid, $resp[$i]['hints'] ? 1 : 2, true) : 0];
        if (!$mk['ok'] && $x['c'] === (string)$s['ref']) { $stuck = mlb_stuck($mid, $x['c']); if ($stuck) $out['stuck'] = $stuck; }
        // Shown it: say so now, with the check one press away, rather than finishing eight questions first.
        if ($new === 'ready' && $cur !== 'ready' && $x['c'] === (string)$s['ref']) $out['readyNow'] = true;
    }
    return $out;
}

/** mathslab.finish — score the session and move the map. Answers and solutions for every question are shown now. */
function mlb_finish(array $p): array {
    $m = mlb_member($p); if (!$m) return ['ok' => false, 'error' => 'members_only'];
    $mid = (string)$m['memberId'];
    $s = mlb_session($mid, (string)($p['sessionId'] ?? '')); if (!$s) return ['ok' => false, 'error' => 'not_found'];
    if ((string)$s['finishedAt'] !== '') return ['ok' => false, 'error' => 'finished'];
    /* Handed in exactly once (exam review, 18 Dec 2026: two hand-ins at the same moment both marked the paper and paid
       its XP twice). Claim it with a conditional write; whoever loses is told it is finished. Then read the answers
       as they stand, so one saved a moment before the hand-in is counted. */
    if (db_exec("UPDATE mlab_sessions SET finishedAt = ? WHERE sessionId = ? AND finishedAt = ''", [now_iso(), (string)$s['sessionId']]) < 1) return ['ok' => false, 'error' => 'finished'];
    $s = db_row('SELECT * FROM mlab_sessions WHERE sessionId = ?', [(string)$s['sessionId']]) ?: $s;
    $items = json_decode((string)$s['items'], true); $resp = json_decode((string)$s['resp'], true) ?: [];
    $review = []; $right = 0; $fast = 0; $missed = [];
    foreach ($items as $i => $x) {
        $it = mlb_x_item($x); $r = $resp[$i] ?? null; $ok = $r && $r['ok'];
        if ($ok) { $right++; if ($r['ms'] > 0 && $r['ms'] <= (int)$it['secs'] * 1000) $fast++; } else $missed[$x['c']] = true;
        $rv = ['comp' => $x['c'], 'stem' => $it['stem'], 'lines' => $it['lines'] ?? null, 'diagram' => $it['diagram'] ?? null, 'your' => $r['a'] ?? '', 'options' => $it['options'] ?? null,
            'correct' => (bool)$ok, 'answer' => mlb_answer_text($it), 'steps' => $it['steps']];
        if (($it['kind'] ?? '') === 'theory') {
            // Part by part: what was asked, what was written, the answer and its marks, and the candidate's own working beside the model.
            $your = (array)(($r['a'] ?? [])['p'] ?? []); $mk = mlb_mark($it, $r['a'] ?? []);
            $rv['theory'] = ['section' => $it['section'], 'marks' => (int)($r['marks'] ?? 0), 'of' => (int)$it['marks'], 'work' => (string)(($r['a'] ?? [])['w'] ?? ''),
                'parts' => array_map(static fn($pt, $k) => ['label' => $pt['label'], 'q' => $pt['q'], 'your' => $your[$k] ?? '', 'answer' => mlb_answer_text($pt), 'ok' => (bool)($mk['parts'][$k] ?? false),
                    'marks' => (int)$pt['marks'], 'steps' => $pt['steps']], $it['parts'], array_keys($it['parts']))];
        }
        $review[] = $rv;
    }
    $n = count($items); $pct = $n ? (int)round($right * 100 / $n) : 0;
    $mode = (string)$s['mode']; $ref = (string)$s['ref'];
    $isTheory = $mode === 'exam' && !empty(mlb_papers()[$ref]['theory']);
    if ($isTheory) {
        $ts = mlb_theory_score(mlb_papers()[$ref], $items, $resp); $pct = $ts['pct'];
        foreach ($review as $k => $rv) if (isset($rv['theory'])) $review[$k]['theory']['counted'] = isset($ts['counted'][$k]);
    } $xp = 0; $msg = ''; $changes = [];
    $states = mlb_states($mid); $now = time();
    $setGood = function (string $c, string $state, int $days) use ($mid, $now, &$changes, $states) {
        if (mlb_rank($states[$c]['state'] ?? 'none') >= mlb_rank($state)) return;
        mlb_set_state($mid, $c, ['state' => $state, 'p' => max((float)($states[$c]['p'] ?? 0), 0.9), 'fast' => $state === 'known' ? 1 : 0,
            'nextReview' => $days ? gmdate('Y-m-d', $now + $days * 86400) : '', 'masteredAt' => in_array($state, ['mastered', 'known'], true) ? now_iso() : (string)($states[$c]['masteredAt'] ?? '')]);
        $changes[] = ['comp' => $c, 'to' => $state];
    };
    if ($mode === 'climb' && str_starts_with($ref, 'place:')) {
        $pm = mlb_place_model(mlb_place_answers($items, $resp), mlb_place_s0($s));
        $known = 0;
        foreach ($pm['p'] as $c => $pk) if ($pk >= 0.7 && !isset($missed[$c])) { $setGood($c, 'known', 5); $known++; }
        foreach (array_keys($missed) as $c) if (mlb_rank($states[$c]['state'] ?? 'none') < mlb_rank('known')) { mlb_set_state($mid, $c, ['state' => 'learning']); $changes[] = ['comp' => $c, 'to' => 'learning']; }
        // Where the map opens: the first stage with a topic still to learn.
        $nSt = count(mlb_stages()); $at = $nSt; $after = mlb_states($mid);
        foreach (mlb_stages() as $n => $stg) { foreach ($stg['comps'] as $c) if (mlb_available($c) && !in_array($after[$c]['state'] ?? 'none', MLB_GOOD, true)) { $at = $n; break 2; } }
        mlb_track_set($mid, ['climbStage' => $at, 'climbDone' => 1, 'momentum' => 0]);
        db_upsert('member_state', ['memberId' => $mid, 'stateKey' => 'mlab.placed.' . lab_id(), 'stateValue' => now_iso(), 'updatedAt' => now_iso()], ['memberId', 'stateKey'], ['stateValue' => now_iso(), 'updatedAt' => now_iso()]);
        $xp = mlb_award_xp($mid, 30);
        $msg = 'Placed in ' . $pm['count'] . ' questions. ' . ($known ? $known . ' topic' . ($known === 1 ? '' : 's') . ' already count as known — your reviews will check them in a few days. ' : '')
             . 'Your learning starts in Stage ' . $at . ' · ' . (mlb_stages()[$at]['title'] ?? '') . ', and anywhere else the map shows a gap.';
    } elseif ($mode === 'climb') {
        $st = (int)$ref; $prof = mlb_profile($mid); $comps = mlb_stages()[$st]['comps'];
        if ($right === $n && $fast >= $n - 1) {
            foreach ($comps as $c) $setGood($c, 'known', 5);
            $next = $st + 1; $done = !mlb_stage_available($next) ? 1 : 0;
            mlb_track_set($mid, ['climbStage' => $next, 'climbDone' => $done, 'momentum' => (int)$prof['momentum'] + 1]);
            $xp = mlb_award_xp($mid, 50);
            $msg = $done ? 'Stage ' . $st . ' cleared — you have climbed as far as the Lab teaches so far.' : 'Stage ' . $st . ' cleared. On to Stage ' . $next . '.';
        } elseif ($right >= $n - 2) {
            foreach ($comps as $c) { if (isset($missed[$c])) { mlb_set_state($mid, $c, ['state' => 'learning']); $changes[] = ['comp' => $c, 'to' => 'learning']; } else $setGood($c, 'known', 5); }
            mlb_track_set($mid, ['climbDone' => 1, 'momentum' => 0]);
            $xp = mlb_award_xp($mid, 30);
            $msg = 'You know most of Stage ' . $st . '. Your learning starts with the topics you missed.';
        } else {
            mlb_track_set($mid, ['climbDone' => 1, 'momentum' => 0]);
            $msg = 'This is your level: your learning starts in Stage ' . $st . '.';
        }
    } elseif ($mode === 'check') {
        if ($pct >= MLB_CHECK_PASS) { $setGood($ref, 'mastered', 10); $xp = mlb_award_xp($mid, 100); $msg = 'Mastered! A quick review in about 10 days will make it stick.'; }
        else { mlb_set_state($mid, $ref, ['state' => 'practising', 'p' => min((float)($states[$ref]['p'] ?? 0.5), 0.7), 'owed' => MLB_RETAKE_OWED]);
               $msg = 'Not yet — ' . $pct . '%. The bar is ' . MLB_CHECK_PASS . '%. Go back over the worked solutions below, then get ' . MLB_RETAKE_OWED . ' practice questions right without hints before you try the check again.'; }
    } elseif ($mode === 'quick') {
        $clean = $n > 0 && $right === $n && !array_filter($resp, static fn($r) => (int)($r['hints'] ?? 0) > 0);
        if ($clean) {
            mlb_set_state($mid, $ref, ['studiedAt' => now_iso(), 'state' => 'practising', 'p' => max((float)($states[$ref]['p'] ?? 0.15), 0.7)]);
            $changes[] = ['comp' => $ref, 'to' => 'practising']; $xp = mlb_award_xp($mid, 20);
            $msg = 'You know it. Practise is open — a few questions, then the mastery check makes it yours.';
        } else $msg = $right . ' of ' . $n . '. The lesson is the quickest way in — nothing is lost, and nothing counts against you.';
    } elseif ($mode === 'review') {
        foreach ($items as $i => $x) {
            $c = $x['c']; $cur = (string)($states[$c]['state'] ?? 'none'); $ok = !empty($resp[$i]['ok']);
            if ($ok) { $to = $cur === 'mastered' || $cur === 'known' ? 'secure' : 'longterm'; mlb_set_state($mid, $c, ['state' => $to, 'nextReview' => $to === 'secure' ? gmdate('Y-m-d', $now + 45 * 86400) : '']); $changes[] = ['comp' => $c, 'to' => $to]; $xp += mlb_award_xp($mid, 50); }
            else { mlb_set_state($mid, $c, ['state' => 'review', 'p' => 0.5, 'nextReview' => '']); $changes[] = ['comp' => $c, 'to' => 'review']; }
        }
        $msg = $right === $n ? 'Everything held. Brilliant memory.' : 'Some topics slipped — they are marked for a quick refresh.';
    } elseif ($mode === 'boss') {
        if ($pct >= MLB_BOSS_PASS) {
            $prof = mlb_profile($mid); $b = json_decode((string)$prof['bosses'], true) ?: []; $b[$ref] = mlb_today();
            mlb_track_set($mid, ['bosses' => json_encode($b)]);
            $xp = mlb_award_xp($mid, 300); $msg = 'Boss defeated — Stage ' . $ref . ' is complete.';
        } else {
            /* A lost boss is not retried at once: every topic it caught you out on goes back to
               practice, owes MLB_RETAKE_OWED unaided right answers and a fresh mastery check, and the
               boss stays locked until they are mastered again. */
            foreach (array_keys($missed) as $c) { mlb_set_state($mid, $c, ['state' => 'practising', 'p' => min((float)($states[$c]['p'] ?? 0.6), 0.6), 'owed' => MLB_RETAKE_OWED]); $changes[] = ['comp' => $c, 'to' => 'practising']; }
            $msg = 'The boss wins this time (' . $pct . '%, need ' . MLB_BOSS_PASS . '%). The ' . count($missed) . ' topic' . (count($missed) === 1 ? '' : 's') . ' it caught you on ' . (count($missed) === 1 ? 'is' : 'are') . ' back in practice: master ' . (count($missed) === 1 ? 'it' : 'them') . ' again, then face the boss.';
        }
    } elseif ($mode === 'mini' && (str_starts_with($ref, 'promo:') || $ref === 'back')) {
        [$xp, $msg, $more] = mlb_mini_gate_finish($mid, $ref, $items, $resp, $pct, $states, $now);
        $changes = array_merge($changes, $more);
    } elseif ($mode === 'mini') {
        /* Light, unlike the full review: a right answer pushes a known topic's next review further
           off; a wrong one sends a known topic back to "review" so it comes back soon. */
        foreach ($items as $i => $x) {
            $c = $x['c']; $cur = (string)($states[$c]['state'] ?? 'none'); $ok = !empty($resp[$i]['ok']);
            if ($ok && in_array($cur, MLB_GOOD, true)) mlb_set_state($mid, $c, ['nextReview' => gmdate('Y-m-d', $now + 21 * 86400)]);
            elseif (!$ok && in_array($cur, MLB_GOOD, true)) { mlb_set_state($mid, $c, ['state' => 'review', 'nextReview' => '']); $changes[] = ['comp' => $c, 'to' => 'review']; }
        }
        $xp = mlb_award_xp($mid, 5 * $right);
        $msg = $right === $n ? 'Everything you looked back at held. That is what makes it stick.' : ($n - $right) . ' slipped a little — ' . (($n - $right) === 1 ? 'it is' : 'they are') . ' marked for a quick refresh, so ' . (($n - $right) === 1 ? 'it comes' : 'they come') . ' back soon.';
    } elseif ($mode === 'exam') {
        $exam = mlb_exam_report($ref, $items, $resp, (string)$s['startedAt'], $s);
        $exam += mlb_exam_insights($mid, $ref, $items, $resp, $exam, (string)$s['sessionId']);
        $xp = mlb_award_xp($mid, $isTheory ? intdiv($pct, 2) : 2 * $right);
        $weak = array_slice(array_keys(array_filter($exam['areas'], static fn($a) => $a['total'] > 0 && $a['right'] / $a['total'] < 0.6)), 0, 3);
        if (isset($exam['promo'])) {
            $P = mlb_papers()[$ref]; $band = (string)$P['promo'];
            if ($exam['promo']['passed']) {
                db_upsert('member_state', ['memberId' => $mid, 'stateKey' => mlb_promo_key($band), 'stateValue' => now_iso(), 'updatedAt' => now_iso()], ['memberId', 'stateKey'], ['stateValue' => now_iso(), 'updatedAt' => now_iso()]);
                mlb_promo_open($mid, true); $xp += mlb_award_xp($mid, 200);
                $msg = 'Promoted! ' . $exam['scaled'] . '% on ' . $P['covers'] . ' — ' . $P['band'] . ' is open to you.';
            } else {
                mlb_ms_set($mid, mlb_promo_key($band, 'promoFail'), now_iso());
                $after = mlb_promo_after_fail($mid, $P, array_keys($missed) ?: array_column($items, 'c'));
                $exam['promo'] += $after;
                $msg = ($exam['promo']['void'] ? 'This promotion exam does not count: ' . lcfirst(rtrim($exam['integrity']['note'], '.')) . '. A promotion is sat in one go, on this screen.'
                    : 'Not yet — ' . $exam['scaled'] . '%, and promotion needs ' . MLB_PROMO_PASS . '%.') . ' ' . $after['next'];
            }
        } else $msg = $exam['scoreText'] . '. ' . ($weak ? 'Work on ' . implode(', ', $weak) . ' next — the questions you missed are below, with full working.' : 'Strong across every area. Try another paper: every one is new.');
    } else {
        /* Practice says what to DO next, not the score twice: the screen already shows the score. */
        $msg = $pct >= 85 ? 'Strong work. Keep practising until the mastery check opens.'
             : ($pct >= 50 ? 'Getting there. Read the worked solutions for the ones you missed, then practise again.'
             : 'Go back over the lesson’s worked example, read the solutions below, then try again.');
    }
    mlb_touch_streak($mid);
    // A session can be the one that completes a course: its certificate is issued now, not when somebody thinks to press a button.
    $certs = mlb_issue_certificates($mid, $mode === 'boss' && $pct >= MLB_BOSS_PASS ? [(int)$ref => $pct] : []);
    return ['ok' => true, 'mode' => $mode, 'right' => $right, 'total' => $n, 'pct' => $pct, 'fast' => $fast, 'xp' => $xp, 'message' => $msg, 'changes' => $changes, 'review' => $review,
            'certificates' => $certs] + ($mode === 'exam' ? ['exam' => $exam] : []) + ($mode === 'practice' ? ['mini' => mlb_mini_status($mid)] : []);
}

/* ── Reading the map ── */
function mlb_due(array $states): array {
    $today = mlb_today(); $out = [];
    foreach ($states as $c => $s) if ((string)$s['nextReview'] !== '' && (string)$s['nextReview'] <= $today && in_array($s['state'], ['known', 'mastered', 'secure'], true)) $out[] = $c;
    return $out;
}
function mlb_next(array $prof, array $states): array {
    /* kind (what sort of step), title (the topic or gate, on its own) and what (one sentence a child
       understands) let Home lay the next step out as a card rather than one long button label. */
    $pmid0 = (string)(reset($states)['memberId'] ?? '');
    if ($pmid0 !== '' && ($away = mlb_back_due($pmid0, $prof, $states))) return ['mode' => 'mini', 'back' => 1, 'label' => 'Welcome back', 'kind' => 'Welcome back', 'title' => 'Welcome back',
        'what' => 'You have been away ' . $away . ' days. ' . MLB_BACK_ITEMS . ' quick questions on what you knew: anything that slipped goes into a review, so nothing is lost.'];
    if ($due = mlb_due($states)) return ['mode' => 'review', 'label' => 'Review ' . count($due) . ' topic' . (count($due) === 1 ? '' : 's') . ' before they fade', 'count' => count($due),
        'kind' => 'Review', 'title' => count($due) . ' topic' . (count($due) === 1 ? '' : 's') . ' to refresh', 'what' => 'A few quick questions on things you learned before, so you don’t forget them.'];
    if (!(int)$prof['climbDone']) { $cs = (int)$prof['climbStage'];
        return ['mode' => 'climb', 'stage' => $cs, 'label' => 'Find your level',
            'kind' => 'Placement', 'title' => 'Find your level', 'what' => 'One short test, at most ' . MLB_PLACE_MAX . ' questions. It starts near your age and moves up or down with your answers, so you start where you really are.']; }
    foreach (mlb_competencies() as $c) if (($states[$c['id']]['state'] ?? '') === 'ready') return ['mode' => 'check', 'comp' => $c['id'], 'label' => 'Prove it: mastery check on ' . $c['title'],
        'kind' => 'Mastery check', 'title' => $c['title'], 'stage' => $c['stage'], 'what' => MLB_CHECK_ITEMS . ' questions, no hints. Pass at ' . MLB_CHECK_PASS . '% and the topic is yours.'];
    // A promotion exam that is due comes before new topics: the next band is behind it.
    if (lab_id() === 'maths' && ($pmid = (string)(reset($states)['memberId'] ?? '')) !== '') foreach (mlb_promo_status($pmid, $states, $prof) as $ps) {
        if ($ps['state'] === 'review') return ['mode' => 'mini', 'promo' => $ps['paper'], 'label' => 'Review before the promotion exam', 'kind' => 'Promotion review', 'title' => 'Review: ' . $ps['review']['n'] . ' topic' . ($ps['review']['n'] === 1 ? '' : 's') . ' the exam caught you on',
            'what' => 'Pass this short review at ' . MLB_PROMO_REVIEW_PASS . '% and the promotion exam into ' . $ps['band'] . ' opens again.'];
        if ($ps['state'] === 'relearn' && ($nx0 = $ps['relearn']['next'][0] ?? null)) return ['mode' => 'practice', 'comp' => $nx0['id'], 'label' => 'Refresher: ' . $nx0['title'], 'kind' => 'Refresher course', 'title' => $nx0['title'],
            'what' => 'Going back through ' . $ps['covers'] . ' at your own pace: ' . $ps['relearn']['done'] . ' of ' . $ps['relearn']['total'] . ' done. Take the topics in any order.'];
        if ($ps['state'] !== 'due') continue;
        return ['mode' => 'exam', 'paper' => $ps['paper'], 'label' => 'Promotion exam: ' . $ps['band'], 'kind' => 'Promotion exam', 'title' => 'Promotion to ' . $ps['band'],
            'what' => $ps['n'] . ' questions in ' . $ps['minutes'] . ' minutes on ' . $ps['covers'] . '. Pass with ' . $ps['pass'] . '% and ' . $ps['band'] . ' opens. Sit it in one go.'];
    }
    foreach (mlb_competencies() as $c) if (in_array($states[$c['id']]['state'] ?? '', ['learning', 'practising', 'review'], true)) return ['mode' => 'practice', 'comp' => $c['id'], 'label' => 'Keep going: ' . $c['title'],
        'kind' => 'Keep going', 'title' => $c['title'], 'stage' => $c['stage'], 'what' => 'Practise until the mastery check opens.'];
    foreach (mlb_competencies() as $c) if (mlb_available($c['id']) && ($states[$c['id']]['state'] ?? 'none') === 'none' && mlb_unlocked($c['id'], $states)) return ['mode' => 'practice', 'comp' => $c['id'], 'label' => 'Start something new: ' . $c['title'],
        'kind' => 'New topic', 'title' => $c['title'], 'stage' => $c['stage'], 'what' => 'Study the lesson step by step, then practise.'];
    return ['mode' => 'none', 'label' => 'You have finished everything the Lab teaches so far.', 'kind' => 'All done', 'title' => 'Every topic is lit', 'what' => 'Your reviews will come back when they are due.'];
}

function mlb_view_state(string $id, array $states): string {
    if (!mlb_available($id)) return 'soon';
    $s = (string)($states[$id]['state'] ?? 'none');
    if ($s === 'none') return mlb_unlocked($id, $states) ? 'open' : 'locked';
    return $s;
}

/** mathslab.home — the learner's dashboard. */
function mlb_home(array $p): array {
    $m = mlb_member($p); if (!$m) return ['ok' => false, 'error' => 'members_only'];
    $mid = (string)$m['memberId']; $prof = mlb_profile($mid); $states = mlb_states($mid);
    $count = ['mastered' => 0, 'learning' => 0, 'due' => count(mlb_due($states))];
    foreach ($states as $s) { if (in_array($s['state'], MLB_GOOD, true)) $count['mastered']++; elseif (in_array($s['state'], ['learning', 'practising', 'ready', 'review'], true)) $count['learning']++; }
    $avail = count(array_filter(array_keys(mlb_competencies()), 'mlb_available'));
    $enrol = array_column(db_all('SELECT courseId FROM mlab_enrol WHERE memberId = ?', [$mid]), 'courseId');
    /* A course completed before certificates were NGG documents (or by a
       session that ended oddly) is certified here, idempotently; then every
       course carries its certificate's link, in one query. */
    mlb_issue_certificates($mid);
    $certs = mlb_course_certs($mid);
    return ['ok' => true, 'name' => explode(' ', trim((string)$m['fullName']))[0], 'xp' => (int)$prof['xp'], 'level' => mlb_level((int)$prof['xp']),
        'streak' => (int)$prof['streak'], 'freezes' => (int)$prof['freezes'], 'climb' => ['stage' => (int)$prof['climbStage'], 'done' => (bool)$prof['climbDone'], 'momentum' => (int)$prof['momentum']],
        'next' => ($nx = mlb_next($prof, $states)), 'counts' => $count + ['available' => $avail, 'total' => count(mlb_competencies())], 'badges' => mlb_badges($prof, $states), 'roots' => mlb_root_gaps($states, 2),
        /* Where the learner is: the stage the next step is in (the climb's stage while climbing), with its progress. */
        'focus' => (function () use ($nx, $prof, $states) {
            $n = (int)($nx['stage'] ?? ((int)$prof['climbDone'] ? 1 : (int)$prof['climbStage'])); $st = mlb_stages()[$n] ?? mlb_stages()[1];
            return ['stage' => (int)$st['n'], 'title' => (string)$st['title'], 'band' => mlb_band((int)$st['n'])['name'], 'total' => count($st['comps']),
                    'known' => count(array_filter($st['comps'], static fn($id) => in_array($states[$id]['state'] ?? '', MLB_GOOD, true)))];
        })(),
        'certificates' => mlb_cert_list((string)$m['memberId']),
        'daily' => mlb_daily_summary((string)$m['memberId']),
        'mini' => mlb_mini_status((string)$m['memberId']),
        'courses' => array_map(static fn($c) => mlb_course_view($c, $states, $enrol, $prof) + ['certificate' => $certs[$c['id']] ?? null,
            'stageCertificates' => array_values(array_filter(array_map(static fn($n) => isset($certs['stage:' . $n]) ? ['stage' => (int)$n] + $certs['stage:' . $n] : null, $c['stages'])))], array_values(mlb_courses()))];
}
/**
 * Every Maths Lab certificate a member holds, NEWEST FIRST — one list for the
 * Lab's Certificates tab, its Home banner and Progress. Children could not
 * find a certificate after passing a stage: it was a link inside the result,
 * a badge on the map and a line at the foot of Progress, and none of them was
 * a place called "certificates". {no, title, at, url, scope: stage|course}.
 */
function mlb_cert_list(string $mid): array {
    if (!function_exists('doc_view_url')) return [];
    $out = []; [$ck, $sk] = mlb_cert_keys();
    foreach (db_all("SELECT * FROM documents WHERE kind = 'certificate' AND (sourceKey LIKE ? OR sourceKey LIKE ?) ORDER BY id DESC", [$ck . ':' . $mid . ':%', $sk . ':' . $mid . ':%']) as $d)
        $out[] = ['no' => (string)$d['docNo'], 'title' => doc_cert_title($d), 'at' => (string)$d['issuedAt'], 'url' => doc_view_url($d),
                  'scope' => str_starts_with((string)$d['sourceKey'], $sk . ':') ? 'stage' : 'course'];
    return $out;
}
/**
 * The two sourceKey prefixes of a Lab's certificates: [course, stage]. Maths keeps the keys it has
 * always issued under ("mlb", "mlbs") so every certificate already printed still resolves; every
 * later Lab carries its prefix ("mlb-PH", "mlbs-PH"), so Physics Stage 1 is never Maths Stage 1.
 */
function mlb_cert_keys(?string $lab = null): array {
    $l = $lab !== null ? LABS[$lab] : lab_cur();
    return $l['id'] === 'maths' ? ['mlb', 'mlbs'] : ['mlb-' . $l['prefix'], 'mlbs-' . $l['prefix']];
}

function mlb_level(int $xp): array {
    $names = ['Apprentice', 'Analyst', 'Strategist', 'Architect', 'Grandmaster']; $bands = [0, 500, 1500, 3500, 7000];
    $i = 0; foreach ($bands as $k => $b) if ($xp >= $b) $i = $k;
    return ['n' => $i + 1, 'name' => $names[$i], 'next' => $bands[$i + 1] ?? null, 'from' => $bands[$i]];
}
function mlb_badges(array $prof, array $states): array {
    $good = count(array_filter($states, static fn($s) => in_array($s['state'], MLB_GOOD, true)));
    $long = count(array_filter($states, static fn($s) => $s['state'] === 'longterm'));
    $bosses = count(json_decode((string)$prof['bosses'], true) ?: []);
    $defs = [['first-star', 'First star', 'Your first topic known or mastered', $good >= 1], ['ten-stars', 'Ten stars', '10 topics known or mastered', $good >= 10],
        ['climber', 'Climber', 'Finished the climb to your level', (bool)$prof['climbDone']], ['boss', 'Boss slayer', 'Defeated a stage boss', $bosses >= 1],
        ['week', 'Seven-day streak', '7 days in a row', (int)$prof['streak'] >= 7], ['memory', 'Iron memory', 'A topic held after two reviews', $long >= 1]];
    return array_map(static fn($d) => ['id' => $d[0], 'name' => $d[1], 'what' => $d[2], 'earned' => (bool)$d[3]], $defs);
}

/** mathslab.map — every stage, every star. */
function mlb_map(array $p): array {
    $m = mlb_member($p); $states = $m ? mlb_states((string)$m['memberId']) : [];
    $prof = $m ? mlb_profile((string)$m['memberId']) : null; $bosses = $prof ? (json_decode((string)$prof['bosses'], true) ?: []) : [];
    $stages = []; $certs = $m ? mlb_course_certs((string)$m['memberId']) : []; $chests = $m ? mlb_chests((string)$m['memberId']) : [];
    foreach (mlb_stages() as $n => $st) {
        $comps = array_map(static fn($id) => ['id' => $id, 'title' => mlb_comp($id)['title'], 'state' => $m ? mlb_view_state($id, $states) : (mlb_available($id) ? 'open' : 'soon')], $st['comps']);
        $stages[] = ['n' => $n, 'title' => $st['title'], 'strand' => $st['strand'], 'band' => mlb_band((int)$n)['name'], 'bandId' => mlb_band((int)$n)['id'], 'level' => mlb_band((int)$n)['level'], 'available' => mlb_stage_available($n), 'comps' => $comps,
            'boss' => isset($bosses[(string)$n]), 'bossReady' => $m && mlb_stage_available($n) && !array_filter($comps, static fn($c) => !in_array($c['state'], MLB_GOOD, true)),
            'certificate' => $certs['stage:' . $n] ?? null,
            'chest' => ['opened' => isset($chests[(int)$n]), 'ready' => $m && count(array_filter($comps, static fn($c) => in_array($c['state'], MLB_GOOD, true))) >= MLB_CHEST_AT],
            'miniReady' => $m && count(array_filter($comps, static fn($c) => !in_array($c['state'], ['none', 'open', 'locked', 'soon'], true))) >= 2,
            // A band shut by its promotion exam says so, rather than looking like stages not yet reached.
            'promoLock' => $m && !mlb_promo_band_open((string)$m['memberId'], (int)$n) ? 'Opens when you pass the promotion exam into ' . mlb_band((int)$n)['name'] : ''];
    }
    $bands = array_map(static fn($b) => ['id' => $b['id'], 'name' => $b['name'], 'level' => $b['level'], 'stages' => $b['from'] === $b['to'] ? 'Stage ' . $b['from'] : 'Stages ' . $b['from'] . '–' . $b['to'],
        'what' => $b['what'], 'topics' => ($b['to'] - $b['from'] + 1) * 10, 'summit' => !empty($b['summit'])], mlb_bands());
    return ['ok' => true, 'member' => (bool)$m, 'stages' => $stages, 'bands' => $bands];
}

/** mathslab.studied — the member worked through the topic's lesson, step by step (the client
 *  calls it on reaching Practise). Recorded once; it is what lets practice and the check open. */
function mlb_mark_studied(array $p): array {
    $m = mlb_member($p); if (!$m) return ['ok' => false, 'error' => 'members_only'];
    $mid = (string)$m['memberId']; $comp = (string)($p['comp'] ?? '');
    if (!mlb_comp($comp) || !mlb_available($comp)) return ['ok' => false, 'error' => 'not_available'];
    $states = mlb_states($mid);
    if (!mlb_unlocked($comp, $states)) return ['ok' => false, 'error' => 'locked'];
    if ((string)($states[$comp]['studiedAt'] ?? '') === '') mlb_set_state($mid, $comp, ['studiedAt' => now_iso()]);
    return ['ok' => true, 'studied' => true];
}

/** mathslab.comp — one competency: what it is, a worked example, where the learner stands. */
function mlb_comp_view(array $p): array {
    $id = (string)($p['comp'] ?? ''); $c = mlb_comp($id); if (!$c) return ['ok' => false, 'error' => 'not_found'];
    $m = mlb_member($p); $states = $m ? mlb_states((string)$m['memberId']) : []; $s = $states[$id] ?? null;
    $ex = mlb_available($id) ? mlb_item($id, 0, random_int(1, 2000000000)) : null;
    return ['ok' => true, 'comp' => ['id' => $id, 'title' => $c['title'], 'stage' => $c['stage'], 'stageTitle' => mlb_stages()[$c['stage']]['title'], 'strand' => $c['strand'], 'band' => mlb_band((int)$c['stage'])['id'], 'bandName' => mlb_band((int)$c['stage'])['name'],
        'needs' => array_map(static fn($n) => ['id' => $n, 'title' => mlb_comp($n)['title'], 'state' => mlb_view_state($n, $states), 'ahead' => mlb_need_ahead($id, $n) ? mlb_comp($n)['stage'] : 0], $c['needs'])],
        'state' => $m ? mlb_view_state($id, $states) : (mlb_available($id) ? 'open' : 'soon'), 'p' => $s ? (float)$s['p'] : 0, 'attempts' => $s ? (int)$s['attempts'] : 0,
        'nextReview' => $s ? (string)$s['nextReview'] : '',
        'studied' => $s ? (string)($s['studiedAt'] ?? '') !== '' : false, 'owed' => $s ? (int)($s['owed'] ?? 0) : 0,
        /* Worked-example FADING (Renkl & Atkinson 2003): the line-by-line walk suits a learner's first topics;
           after five studied in this Lab, the lesson trusts them with the whole worked example at once. */
        'experienced' => count(array_filter($states, static fn($x) => (string)($x['studiedAt'] ?? '') !== '' || in_array($x['state'] ?? 'none', MLB_GOOD, true))) >= 5,
        'why' => function_exists('mlb_why_of') ? mlb_why_of($id) : null,
        // A Lab's speaking material for this topic (lab content 'speak'): the lesson's "Hear and say" step.
        'speak' => (($l = lab_for_comp($id)) && ($sp = lab_call('speak', $l['id'])[$id] ?? null)) ? $sp + (function_exists('eng_audio_urls') ? ['audio' => eng_audio_urls($sp)] : []) : null,
        'example' => $ex ? ['stem' => $ex['stem'], 'diagram' => $ex['diagram'] ?? null, 'lines' => $ex['lines'] ?? null, 'answer' => mlb_answer_text($ex), 'steps' => $ex['steps']] : null,
        // Explain it back (labs-explain.php): their own accepted explanation of this topic, if they have taught it.
        'explained' => ($m && function_exists('labx_accepted') && ($xb = labx_accepted((string)$m['memberId'], $id))) ? ['body' => (string)$xb['body'], 'at' => (string)$xb['acceptedAt']] : null];
}

/* ── Courses ── */
/**
 * The furthest stage a learner has REACHED: where the climb placed them, or one past the last
 * stage whose every topic is known. A course opens when its first stage is reached — a child
 * in Stage 2 cannot enrol in Further Mathematics and be told nothing (owner, 5 Nov 2026: "the
 * courses should display a proper lock instead of me clicking enrol and nothing happens").
 */
function mlb_reached_stage(?array $prof, array $states): int {
    $r = max(1, (int)($prof['climbStage'] ?? 1));
    foreach (mlb_stages() as $n => $st) {
        if ($st['comps'] && !array_filter($st['comps'], static fn($id) => !in_array($states[$id]['state'] ?? '', MLB_GOOD, true))) $r = max($r, (int)$n + 1);
    }
    return min($r, count(mlb_stages()));
}
function mlb_course_view(array $c, array $states, array $enrol, ?array $prof): array {
    $ids = []; foreach ($c['stages'] as $st) $ids = array_merge($ids, mlb_stages()[$st]['comps']);
    $avail = array_values(array_filter($ids, 'mlb_available'));
    $done = count(array_filter($ids, static fn($id) => in_array($states[$id]['state'] ?? '', MLB_GOOD, true)));
    $bosses = $prof ? (json_decode((string)$prof['bosses'], true) ?: []) : [];
    $allBoss = !array_filter($c['stages'], static fn($st) => !isset($bosses[(string)$st]));
    return ['id' => $c['id'], 'title' => $c['title'], 'promise' => $c['promise'], 'for' => $c['for'], 'hours' => $c['hours'], 'stages' => $c['stages'],
        'available' => count($avail) === count($ids), 'total' => count($ids), 'done' => $done, 'pct' => count($ids) ? (int)floor($done * 100 / count($ids)) : 0,
        'enrolled' => in_array($c['id'], $enrol, true), 'complete' => $done === count($ids) && $allBoss && count($avail) === count($ids),
        /* The path inside the course, so a child can see what it holds and where they are in it:
           each stage by name, how many of its topics they know, and whether its boss is beaten. */
        'stageRows' => array_map(static function ($n) use ($states, $bosses) {
            $st = mlb_stages()[$n];
            return ['stage' => (int)$n, 'title' => $st['title'], 'total' => count($st['comps']), 'boss' => isset($bosses[(string)$n]),
                'known' => count(array_filter($st['comps'], static fn($id) => in_array($states[$id]['state'] ?? '', MLB_GOOD, true)))];
        }, $c['stages'])]
        + mlb_course_lock($c, $states, $prof) + ['next' => (function () use ($ids, $states) {
            // Where "Continue" takes you: the course's first topic not yet known that is open to you.
            foreach ($ids as $id) if (mlb_available($id) && !in_array($states[$id]['state'] ?? '', MLB_GOOD, true) && mlb_unlocked($id, $states)) return ['comp' => $id, 'title' => mlb_comp($id)['title']];
            return null;
        })()];
}
/** {locked, lockReason} — the reason names the stage to finish and how far along it is. */
function mlb_course_lock(array $c, array $states, ?array $prof): array {
    $first = (int)$c['stages'][0];
    if ($first <= mlb_reached_stage($prof, $states)) return ['locked' => false, 'lockReason' => ''];
    $prev = mlb_stages()[$first - 1];
    $known = count(array_filter($prev['comps'], static fn($id) => in_array($states[$id]['state'] ?? '', MLB_GOOD, true)));
    return ['locked' => true, 'lockReason' => 'Opens at Stage ' . $first . '. Know all of Stage ' . ($first - 1) . ' (' . $prev['title'] . ') first — ' . $known . ' of ' . count($prev['comps']) . ' so far.'];
}
function mlb_enrol(array $p): array {
    $m = mlb_member($p); if (!$m) return ['ok' => false, 'error' => 'members_only'];
    $cid = (string)($p['courseId'] ?? ''); if (!isset(mlb_courses()[$cid])) return ['ok' => false, 'error' => 'not_found'];
    $lock = mlb_course_lock(mlb_courses()[$cid], mlb_states((string)$m['memberId']), mlb_profile((string)$m['memberId']));
    if ($lock['locked']) return ['ok' => false, 'error' => 'course_locked', 'detail' => $lock['lockReason']];
    if (!db_row('SELECT 1 FROM mlab_enrol WHERE memberId = ? AND courseId = ?', [$m['memberId'], $cid])) db_insert('mlab_enrol', ['memberId' => $m['memberId'], 'courseId' => $cid, 'enrolledAt' => now_iso()]);
    return ['ok' => true];
}
/**
 * Every course this member has just completed gets its certificate — an NGG
 * document (documents.php: numbered, verifiable at /verify, under the
 * family's Documents). Idempotent: a course already certified is skipped.
 * Returns the ones issued NOW, so the session result can say so.
 */
function mlb_issue_certificates(string $mid, array $bossPct = []): array {
    if (!function_exists('doc_mlb_issue')) return [];
    $states = mlb_states($mid); $prof = mlb_profile($mid); $out = [];
    /* Every ten topics first: a stage certificate when all ten are mastered and
       the boss is beaten (the "semi" certificate); the course certificate,
       the full one, only after every stage of the course. */
    $bosses = json_decode((string)$prof['bosses'], true) ?: [];
    foreach (mlb_stages() as $n => $st) {
        if (!isset($bosses[(string)$n]) || !mlb_stage_available((int)$n)) continue;
        if (array_filter($st['comps'], static fn($id) => !in_array($states[$id]['state'] ?? '', MLB_GOOD, true))) continue;
        $r = doc_mlb_stage_issue($mid, (int)$n, $bossPct[(int)$n] ?? null);
        if ($r && $r[1]) {
            // What the celebration says next: the stage that opens now, by name.
            $nx = mlb_stages()[(int)$n + 1] ?? null;
            $out[] = ['scope' => 'stage', 'stage' => (int)$n, 'title' => 'Stage ' . $n . ': ' . $st['title'], 'stageTitle' => $st['title'], 'topics' => count($st['comps']),
                'next' => $nx && mlb_stage_available((int)$n + 1) ? ['stage' => (int)$n + 1, 'title' => $nx['title']] : null,
                'no' => (string)$r[0]['docNo'], 'url' => doc_view_url($r[0])];
        }
    }
    foreach (mlb_courses() as $cid => $c) {
        if (!mlb_course_view($c, $states, [], $prof)['complete']) continue;
        $r = doc_mlb_issue($mid, (string)$cid);
        if ($r && $r[1]) $out[] = ['scope' => 'course', 'course' => $c['title'], 'title' => $c['title'], 'no' => (string)$r[0]['docNo'], 'url' => doc_view_url($r[0])];
    }
    return $out;
}

/**
 * mathslab.progress — where a learner stands, and what to do about it.
 *
 * Progress used to be four numbers and the badges: nothing a child or a
 * parent could act on. This reads what the Lab already records:
 *   · each open stage: topics mastered of ten, the boss, its certificate;
 *   · every certificate earned (stage and course), each a link to the document;
 *   · the mistakes that keep coming back: wrong answers over the last 40
 *     sessions, grouped by topic, with the misconception the wrong option
 *     names (or the item's hint for a typed answer), so "practise this" has a
 *     reason attached;
 *   · the last fourteen days: questions answered, right, and "sure but wrong"
 *     — the confidence check's reason for existing.
 * Nothing new is stored: sessions keep the seed of every item, so each one is
 * re-generated exactly as it was asked and re-marked against the same answer.
 */
function mlb_progress(array $p): array {
    $m = mlb_member($p); if (!$m) return ['ok' => false, 'error' => 'members_only'];
    $mid = (string)$m['memberId']; $states = mlb_states($mid); $prof = mlb_profile($mid);
    $bosses = json_decode((string)$prof['bosses'], true) ?: []; $certs = mlb_course_certs($mid);
    $stages = [];
    foreach (mlb_stages() as $n => $st) {
        if (!mlb_stage_available((int)$n)) continue;
        $done = count(array_filter($st['comps'], static fn($id) => in_array($states[$id]['state'] ?? '', MLB_GOOD, true)));
        $touched = count(array_filter($st['comps'], static fn($id) => ($states[$id]['state'] ?? 'none') !== 'none'));
        $stages[] = ['n' => (int)$n, 'title' => (string)$st['title'], 'strand' => (string)$st['strand'], 'mastered' => $done, 'total' => count($st['comps']),
                     'started' => $touched > 0, 'boss' => isset($bosses[(string)$n]), 'certificate' => $certs['stage:' . $n] ?? null];
    }
    $certList = mlb_cert_list($mid);

    $since = gmdate('Y-m-d\TH:i:s\Z', time() - 14 * 86400);
    $miss = []; $recent = ['answered' => 0, 'right' => 0, 'sureWrong' => 0];
    foreach (db_all('SELECT items, resp, startedAt FROM mlab_sessions WHERE memberId = ? AND lab = ? ORDER BY startedAt DESC LIMIT 40', [$mid, lab_id()]) as $se) {
        $items = json_decode((string)$se['items'], true) ?: []; $resp = json_decode((string)$se['resp'], true) ?: [];
        foreach ($resp as $i => $r) {
            if (!isset($items[$i])) continue;
            $inWindow = (string)$se['startedAt'] >= $since;
            if ($inWindow) { $recent['answered']++; if (!empty($r['ok'])) $recent['right']++; elseif (($r['conf'] ?? '') === 'sure') $recent['sureWrong']++; }
            if (!empty($r['ok'])) continue;
            $x = $items[$i]; $c = (string)$x['c'];
            $why = '';
            if ($it = mlb_item($c, (int)$x['f'], (int)$x['s'])) {
                $mk = mlb_mark($it, $r['a'] ?? '');
                $why = (string)($mk['why'] ?? '') ?: ($it['kind'] === 'error' ? (string)($it['steps'][0] ?? '') : (string)$it['hint']);
            }
            $miss[$c] ??= ['comp' => $c, 'title' => (string)(mlb_comp($c)['title'] ?? $c), 'wrong' => 0, 'why' => $why, 'last' => (string)$se['startedAt']];
            $miss[$c]['wrong']++;
        }
    }
    // A topic since mastered is not a mistake to chase any more.
    $miss = array_values(array_filter($miss, static fn($x) => !in_array($states[$x['comp']]['state'] ?? '', MLB_GOOD, true)));
    usort($miss, static fn($a, $b) => [$b['wrong'], $b['last']] <=> [$a['wrong'], $a['last']]);
    return ['ok' => true, 'stages' => $stages, 'certificates' => $certList, 'mistakes' => array_slice($miss, 0, 6), 'recent' => $recent,
            'level' => mlb_level((int)$prof['xp']), 'xp' => (int)$prof['xp'], 'streak' => (int)$prof['streak'], 'due' => count(mlb_due($states)),
            'badges' => mlb_badges($prof, $states), 'roots' => mlb_root_gaps($states),
            'bands' => array_map(static function ($b) use ($states) {
                $ids = array_merge(...array_map(static fn($n) => mlb_stages()[$n]['comps'], range($b['from'], $b['to'])));
                return ['name' => $b['name'], 'level' => $b['level'], 'total' => count($ids), 'mastered' => count(array_filter($ids, static fn($id) => in_array($states[$id]['state'] ?? '', MLB_GOOD, true)))];
            }, mlb_bands())];
}

/**
 * “No neglected foundations”: for each topic the learner is struggling with, walk its prerequisites
 * back to the EARLIEST ones that are not yet known — the real gap. A child failing quadratics is
 * often failing factorisation, which is often failing multiplication tables; practising quadratics
 * harder fixes nothing. A prerequisite from a later stage (mlb_need_ahead) is not a gap.
 * Returns up to $max roots: {comp, title, stage, behind: [titles of the struggling topics]}.
 */
function mlb_root_gaps(array $states, int $max = 4): array {
    $good = static fn($id) => in_array($states[$id]['state'] ?? '', MLB_GOOD, true);
    $struggling = [];
    foreach ($states as $id => $st) {
        if ($good($id) || !mlb_comp((string)$id)) continue;
        $att = (int)($st['attempts'] ?? 0); $p = (float)($st['p'] ?? 0);
        if ($att >= 4 && $p < 0.6) $struggling[] = (string)$id;
    }
    $roots = [];
    foreach ($struggling as $id) {
        $seen = []; $stack = [$id]; $found = [];
        while ($stack) {
            $c = array_pop($stack);
            foreach (mlb_comp($c)['needs'] ?? [] as $need) {
                if (isset($seen[$need]) || !mlb_available($need) || mlb_need_ahead($c, $need) || $good($need)) continue;
                $seen[$need] = true; $stack[] = $need;
                $open = array_filter(mlb_comp($need)['needs'], static fn($n) => mlb_available($n) && !mlb_need_ahead($need, $n) && !$good($n));
                if (!$open) $found[] = $need;   // everything under it is known: this is where to start
            }
        }
        foreach ($found as $r) { $roots[$r] ??= ['comp' => $r, 'title' => mlb_comp($r)['title'], 'stage' => mlb_comp($r)['stage'], 'behind' => []]; $roots[$r]['behind'][] = mlb_comp($id)['title']; }
    }
    $roots = array_values($roots);
    usort($roots, static fn($a, $b) => [count($b['behind']), mlb_num($a['comp'])] <=> [count($a['behind']), mlb_num($b['comp'])]);
    return array_slice($roots, 0, $max);
}

/** courseId (and "stage:N") => {no, url} for every Maths Lab certificate this member holds (one query). */
function mlb_course_certs(string $mid): array {
    if (!function_exists('doc_view_url')) return [];
    $out = [];
    [$ck, $sk] = mlb_cert_keys();
    foreach (db_all("SELECT * FROM documents WHERE kind = 'certificate' AND (sourceKey LIKE ? OR sourceKey LIKE ?)", [$ck . ':' . $mid . ':%', $sk . ':' . $mid . ':%']) as $d) {
        $k = (string)$d['sourceKey'];
        $key = str_starts_with($k, $sk . ':') ? 'stage:' . substr($k, strlen($sk . ':' . $mid . ':')) : substr($k, strlen($ck . ':' . $mid . ':'));
        $out[$key] = ['no' => (string)$d['docNo'], 'url' => doc_view_url($d)];
    }
    return $out;
}

/** mathslab.certificate — a completed course's certificate: the NGG document, issued on first ask if the finish did not. */
function mlb_certificate(array $p): array {
    $m = mlb_member($p); if (!$m) return ['ok' => false, 'error' => 'members_only'];
    $cid = (string)($p['courseId'] ?? ''); $c = mlb_courses()[$cid] ?? null; if (!$c) return ['ok' => false, 'error' => 'not_found'];
    $v = mlb_course_view($c, mlb_states((string)$m['memberId']), [$cid], mlb_profile((string)$m['memberId']));
    // An issued certificate stands even if a topic has since slipped; only a course never completed is refused.
    $have = function_exists('doc_by') ? doc_by('sourceKey', mlb_cert_keys()[0] . ':' . $m['memberId'] . ':' . $cid) : null;
    if (!$v['complete'] && !$have) return ['ok' => false, 'error' => 'not_complete'];
    $r = $have ? [$have, false] : doc_mlb_issue((string)$m['memberId'], $cid);
    if (!$r) return ['ok' => false, 'error' => 'not_found'];
    $doc = $r[0];
    return ['ok' => true, 'name' => (string)$m['fullName'], 'course' => $c['title'], 'stages' => $c['stages'], 'no' => (string)$doc['docNo'],
            'code' => doc_check_code((string)$doc['docNo']), 'url' => doc_view_url($doc), 'verifyUrl' => doc_verify_url((string)$doc['docNo']),
            'date' => substr((string)$doc['issuedAt'], 0, 10)];
}

/* ── Maths Lab Lite (non-members): practice and marking, no record ── */
function mlb_lite_token(array $x): string {
    $body = b64url(json_encode(['c' => $x['c'], 'f' => $x['f'], 's' => $x['s'], 'e' => time() + 3600]));
    return $body . '.' . b64url(hash_hmac('sha256', 'lite|' . $body, (string)($GLOBALS['CONFIG']['cookie_secret'] ?? ''), true));
}
function mlb_lite_item(array $p): array {
    $c = (string)($p['comp'] ?? '');
    if (!mlb_available($c)) return ['ok' => false, 'error' => 'not_available'];
    $x = ['c' => $c, 'f' => random_int(0, count(mlb_forms_of($c)) - 1), 's' => random_int(1, 2000000000)];
    return ['ok' => true, 'token' => mlb_lite_token($x), 'item' => mlb_public(mlb_item($c, $x['f'], $x['s'])) + ['comp' => $c, 'compTitle' => mlb_comp($c)['title']]];
}
function mlb_lite_check(array $p): array {
    $t = (string)($p['token'] ?? ''); $dot = strpos($t, '.');
    if ($dot === false) return ['ok' => false, 'error' => 'bad_token'];
    $body = substr($t, 0, $dot);
    if (!hash_equals(b64url(hash_hmac('sha256', 'lite|' . $body, (string)($GLOBALS['CONFIG']['cookie_secret'] ?? ''), true)), substr($t, $dot + 1))) return ['ok' => false, 'error' => 'bad_token'];
    $x = json_decode(b64url_decode($body), true);
    if (!is_array($x) || (int)($x['e'] ?? 0) < time()) return ['ok' => false, 'error' => 'expired'];
    $it = mlb_x_item($x); if (!$it) return ['ok' => false, 'error' => 'bad_token'];
    $mk = mlb_mark($it, $p['answer'] ?? '');
    return ['ok' => true, 'correct' => $mk['ok'], 'why' => $mk['why'], 'formNote' => $mk['form'], 'answer' => mlb_answer_text($it), 'steps' => $it['steps']];
}

/* ── The Daily Olympiad Problem ──
 * Owner, 5 Nov 2026: "Add more features" and "Make things tough, but easy". One problem a day
 * from the Gods of Maths stages — the SAME problem for every member that day, so it is something
 * a centre can talk about — with the hint free to open, three tries, and the full worked
 * solution once it is solved or the tries are spent. It is open to everybody, whatever stage they
 * are in: it is a taste of the summit, not a step on the path, so it never moves the map.
 *
 * Stored as an ordinary session (mode 'daily', ref = the day): no new table, the record of the
 * answer is the same shape every other session uses, and Progress's "mistakes that come back"
 * reads it like any other. The problem is chosen from the date alone, never from the request. */
const MLB_DAILY_TRIES = 3;
function mlb_daily_pick(string $day): ?array {
    if (!lab_has('daily')) return null;
    /* From the Lab's summit band (Maths: Gods of Maths), or its highest band where it has none. */
    $bands = mlb_bands(); $top = null;
    foreach ($bands as $b) if (!empty($b['summit'])) $top = $b;
    $top ??= end($bands) ?: null; if (!$top) return null;
    $pool = [];
    foreach (mlb_competencies() as $id => $c) if ((int)$c['stage'] >= (int)$top['from'] && (int)$c['stage'] <= (int)$top['to'] && mlb_available($id)) foreach (mlb_skill_forms($id) as $f) $pool[] = [$id, $f];
    if (!$pool) return null;
    // Maths keeps the seeds it has always used, so today's problem is the same one it was before the Labs split.
    $salt = lab_id() === 'maths' ? '' : lab_id() . '|';
    $k = (crc32('mlb-daily|' . $salt . $day) & 0x7FFFFFFF) % count($pool);
    return ['c' => $pool[$k][0], 'f' => (int)$pool[$k][1], 's' => (crc32('mlb-daily-seed|' . $salt . $day) & 0x7FFFFFFF) ?: 1];
}
function mlb_daily_row(string $mid, string $day): ?array {
    return db_row("SELECT * FROM mlab_sessions WHERE memberId = ? AND lab = ? AND mode = 'daily' AND ref = ?", [$mid, lab_id(), $day]);
}
/** Days solved in a row (today, or up to yesterday while today is still open), and in all. */
function mlb_daily_streak(string $mid): array {
    $solved = [];
    foreach (db_all("SELECT ref, resp FROM mlab_sessions WHERE memberId = ? AND lab = ? AND mode = 'daily' ORDER BY ref DESC LIMIT 500", [$mid, lab_id()]) as $r) {
        $x = (json_decode((string)$r['resp'], true) ?: [])[0] ?? null; if ($x && !empty($x['ok'])) $solved[(string)$r['ref']] = true;
    }
    $day = mlb_today(); $t = strtotime($day . 'T12:00:00Z'); $run = 0;
    if (!isset($solved[$day])) $t -= 86400;
    while (isset($solved[gmdate('Y-m-d', $t)])) { $run++; $t -= 86400; }
    return ['dailyStreak' => $run, 'dailySolved' => count($solved)];
}
function mlb_daily_state(?array $row): array {
    $r = $row ? ((json_decode((string)$row['resp'], true) ?: [])[0] ?? null) : null;
    $tries = (int)($r['tries'] ?? 0); $ok = !empty($r['ok']);
    return ['tries' => $tries, 'solved' => $ok, 'done' => $ok || $tries >= MLB_DAILY_TRIES, 'hints' => (int)($r['hints'] ?? 0)];
}
/** What Home says about today's problem: is it waiting, solved, or spent — and the run. */
function mlb_daily_summary(string $mid): ?array {
    $day = mlb_today(); $x = mlb_daily_pick($day); if (!$x) return null;
    $c = mlb_comp($x['c']); $st = mlb_daily_state(mlb_daily_row($mid, $day));
    return ['day' => $day, 'name' => (string)(lab_cur()['dailyName'] ?? 'Daily problem'), 'compTitle' => $c['title'], 'stage' => (int)$c['stage'], 'solved' => $st['solved'], 'done' => $st['done'], 'tries' => $st['tries']] + mlb_daily_streak($mid);
}
/** mathslab.daily — today's problem, and once it is over, its answer and worked solution. */
function mlb_daily(array $p): array {
    $m = mlb_member($p); if (!$m) return ['ok' => false, 'error' => 'members_only'];
    $mid = (string)$m['memberId']; $day = mlb_today(); $x = mlb_daily_pick($day);
    if (!$x) return ['ok' => false, 'error' => 'not_available'];
    $it = mlb_x_item($x); $c = mlb_comp($x['c']); $st = mlb_daily_state(mlb_daily_row($mid, $day));
    $out = ['ok' => true, 'day' => $day, 'name' => (string)(lab_cur()['dailyName'] ?? 'Daily problem'), 'maxTries' => MLB_DAILY_TRIES, 'item' => mlb_public($it) + ['comp' => $x['c'], 'compTitle' => $c['title'], 'stage' => (int)$c['stage'], 'stageTitle' => mlb_stages()[(int)$c['stage']]['title']]]
        + $st + mlb_daily_streak($mid);
    if ($st['done']) $out += ['answer' => mlb_answer_text($it), 'steps' => $it['steps']];
    return $out;
}
/** mathslab.dailyAnswer — one try at today's problem. Marked on the server against the item rebuilt from the date. */
function mlb_daily_answer(array $p): array {
    $m = mlb_member($p); if (!$m) return ['ok' => false, 'error' => 'members_only'];
    $mid = (string)$m['memberId']; $day = mlb_today(); $x = mlb_daily_pick($day);
    if (!$x) return ['ok' => false, 'error' => 'not_available'];
    $row = mlb_daily_row($mid, $day);
    if (!$row) {
        // One row per member per day: the id is derived, so a double press cannot make two.
        $sid = 'MLD-' . strtoupper(substr(sha1($mid . '|' . $day . (lab_id() === 'maths' ? '' : '|' . lab_id())), 0, 16));
        try { db_insert('mlab_sessions', ['sessionId' => $sid, 'memberId' => $mid, 'lab' => lab_id(), 'mode' => 'daily', 'ref' => $day, 'items' => json_encode([$x]), 'resp' => '{}', 'startedAt' => now_iso(), 'finishedAt' => '']); } catch (\Throwable $e) {}
        $row = mlb_daily_row($mid, $day); if (!$row) return ['ok' => false, 'error' => 'failed'];
    }
    $st = mlb_daily_state($row);
    if ($st['done']) return ['ok' => false, 'error' => 'already_done'];
    $it = mlb_x_item($x); $mk = mlb_mark($it, $p['answer'] ?? '');
    $tries = $st['tries'] + 1; $hints = max($st['hints'], min(2, max(0, (int)($p['hints'] ?? 0))));
    $resp = [0 => ['ok' => $mk['ok'], 'tries' => $tries, 'hints' => $hints, 'ms' => max(0, (int)($p['ms'] ?? 0)), 'conf' => '',
        'a' => is_array($p['answer'] ?? null) ? $p['answer'] : mb_substr((string)($p['answer'] ?? ''), 0, 120)]];
    $done = $mk['ok'] || $tries >= MLB_DAILY_TRIES;
    db_update('mlab_sessions', ['resp' => json_encode($resp), 'finishedAt' => $done ? now_iso() : ''], ['sessionId' => $row['sessionId']]);
    // Solved alone at the first try is the summit's full reward; solved with help or a second try still pays.
    $xp = $mk['ok'] ? mlb_award_xp($mid, $tries === 1 && $hints === 0 ? 50 : 25) : 0;
    if ($mk['ok']) mlb_touch_streak($mid);
    $out = ['ok' => true, 'correct' => $mk['ok'], 'why' => $mk['why'], 'formNote' => $mk['form'], 'tries' => $tries, 'left' => MLB_DAILY_TRIES - $tries, 'done' => $done, 'solved' => $mk['ok'], 'xp' => $xp]
        + mlb_daily_streak($mid);
    if ($done) $out += ['answer' => mlb_answer_text($it), 'steps' => $it['steps']];
    return $out;
}

/* ── Exam practice papers (JAMB-style and SAT-style) ──
 * Owner, 5 Nov 2026: "Proceed. Adapt them all over", after sending JAMB Mathematics past
 * papers and a digital SAT practice test with its scoring guides. A paper is drawn fresh every
 * time from the Lab's own forms — the exam-style ones written for it (mathslab-gen-exam.php)
 * first, then other forms of the same shape from the topics that exam examines — so it is never
 * a copy of a past paper and never the same twice.
 *
 *   · JAMB (UTME): 40 five-option questions, 40 minutes, number to calculus (Stages 3–16).
 *     The UTME reports each subject out of 100, so the score is the percentage right.
 *   · SAT: one Math module as in the practice test supplied: 27 questions, 43 minutes; about a
 *     quarter are typed "student-produced responses", the rest four-option choice. The section
 *     score (200–800) is only an ESTIMATE from the percentage, said so on screen — the College
 *     Board's own conversion varies with each test form and is not ours to reproduce.
 *
 * The clock is the server's (mlb_answer refuses an answer after the time), a paper never moves
 * the map, and the report breaks the score down by area so the next step is named. */
const MLB_EXAM_GRACE = 30;
/* ── The standard exam: the WAEC format at half the time (owner, 15 Nov 2026, voice note) ──
 * "Let it create the real WAEC [exam] to end with … in half the minutes of WAEC: if WAEC takes two hours,
 * it should do the same in one hour. Anybody who scores 70% is already a genius, 85% a super genius, 100%
 * a grandmaster." Every Lab offers one, declared in its papers with board 'waec': the WASSCE objective
 * paper's shape — its number of questions, four options A–D, the whole syllabus — at half its time.
 *   Mathematics  Paper 1: 50 questions in 1½ h  → 45 min
 *   Physics      Paper 1: 50 questions in 1¼ h  → 38 min
 *   English      Paper 1: 80 questions in 1 h   → 30 min
 * (WASSCE schemes of examination; researched 16 Nov 2026 — docs/MATH-LAB-PLAN.md §8.3 for Maths.)
 * The questions are the Lab's own, written in the format, never WAEC's text (MATH-LAB-PLAN §8.2), and the
 * screen says it is not set or endorsed by WAEC. Only the objective paper: the written papers need a
 * marker, and a score this Lab cannot mark honestly is not offered. */
const MLB_WAEC_TIERS = [[100, 'grandmaster', 'Grandmaster'], [85, 'super-genius', 'Super Genius'], [70, 'genius', 'Genius']];
/** WASSCE grade bands, percentage → grade (MATH-LAB-PLAN §8.3). */
const MLB_WAEC_GRADES = [[75, 'A1', 'Excellent'], [70, 'B2', 'Very good'], [65, 'B3', 'Good'], [60, 'C4', 'Credit'], [55, 'C5', 'Credit'], [50, 'C6', 'Credit'],
    [45, 'D7', 'Pass'], [40, 'E8', 'Pass'], [0, 'F9', 'Fail']];
function mlb_waec_tier(int $pct): ?array {
    foreach (MLB_WAEC_TIERS as [$at, $id, $name]) if ($pct >= $at) return ['id' => $id, 'name' => $name, 'at' => $at];
    return null;
}
function mlb_waec_grade(int $pct): array {
    foreach (MLB_WAEC_GRADES as [$at, $g, $w]) if ($pct >= $at) return ['grade' => $g, 'word' => $w];
    return ['grade' => 'F9', 'word' => 'Fail'];
}
const MLB_PAPERS = [
    'jamb' => ['id' => 'jamb', 'title' => 'Timed practice paper', 'exam' => 'jamb', 'n' => 40, 'minutes' => 40, 'stages' => [3, 16], 'floor' => 5, 'typed' => 0,
        'what' => '40 questions, A–E, in 40 minutes: number and numeration, algebra, geometry and trigonometry, statistics and calculus — the senior school syllabus.'],
    'waec' => ['id' => 'waec', 'title' => 'Standard exam · Paper 1 (objective)', 'exam' => 'waec', 'board' => 'waec', 'n' => 50, 'minutes' => 45, 'boardMinutes' => 90, 'options' => 4,
        'stages' => [3, 12], 'floor' => 5, 'typed' => 0,
        /* The syllabus's sections mapped onto the Lab's strands: number and numeration; algebraic processes;
           mensuration with plane geometry; coordinate geometry and graphs; statistics, probability and
           trigonometry. No body publishes question counts per topic, so these are the sections' weight in the
           syllabus, not a statistic — and they stop the strand with most topics (algebra, 38) taking half the paper. */
        'blueprint' => ['Number' => 20, 'Algebra' => 26, 'Geometry & Measure' => 24, 'Graphs & Functions' => 10, 'Statistics & Trigonometry' => 20],
        'what' => 'The senior school certificate Mathematics objective paper: 50 questions, A–D, across the whole syllabus, in half the real time — 45 minutes instead of 1½ hours.'],
    /* Paper 2, theory (owner, 18 Dec 2026: "Theory and OBJ"): structured questions in parts, as the real paper
       is — Section A, five short questions, all compulsory (8 marks each); Section B, eight longer ones, of
       which five count (12 marks each): Section A's 40 and the best five of Section B's 60 make 100. The real
       paper has 13 questions in 2½ hours; this is half the time, as Paper 1 is. */
    'waec2' => ['id' => 'waec2', 'title' => 'Standard exam · Paper 2 (theory)', 'exam' => 'waec', 'board' => 'waec', 'theory' => true,
        'n' => 13, 'sectionA' => 5, 'sectionB' => 8, 'chooseB' => 5, 'minutes' => 75, 'boardMinutes' => 150, 'stages' => [3, 12], 'typed' => 0,
        'what' => 'The theory paper: 13 structured questions in parts. Section A, five short questions, all compulsory; Section B, eight longer ones — answer five. Show your working; every part is marked. 75 minutes, half the real 2½ hours.'],
    'sat'  => ['id' => 'sat', 'title' => 'Timed maths module', 'exam' => 'sat', 'n' => 27, 'minutes' => 43, 'stages' => [3, 12], 'floor' => 5, 'extra' => [94, 98, 104, 111, 147, 166, 167], 'typed' => 7,
        'what' => '27 questions in 43 minutes: algebra, advanced maths, problem-solving and data, geometry and trigonometry. About a quarter need a typed answer.'],
];
/** The timed papers of the current Lab (LABS content 'papers'): Maths' are MLB_PAPERS, Physics' its own. */
function mlb_papers(): array { return lab_has('exams') ? lab_call('papers') : []; }
/** A theory paper's draw: Section A's compulsory questions, then Section B's, each topic at most once and
 *  spread over the strands (Section A one per strand where it can; Section B at most two per strand). */
function mlb_theory_pick(string $paper, array $recentSigs = []): array {
    $P = mlb_papers()[$paper]; $pool = ['A' => [], 'B' => []];
    foreach (mlb_theory_forms() as $c => $forms) {
        $st = (int)(mlb_comp($c)['stage'] ?? 0);
        if ($st < $P['stages'][0] || $st > $P['stages'][1]) continue;
        foreach (array_keys($forms) as $f) { $sec = (string)(mlb_theory_item($c, $f, 1)['section'] ?? ''); if (isset($pool[$sec])) $pool[$sec][] = [$c, $f]; }
    }
    $out = []; $used = [];
    foreach (['A' => [(int)$P['sectionA'], 1], 'B' => [(int)$P['sectionB'], 2]] as $sec => [$want, $perStrand]) {
        $cand = $pool[$sec]; shuffle($cand); $got = []; $byStrand = [];
        for ($cap = $perStrand; count($got) < $want && $cap <= $want; $cap++) {   // widen the per-strand cap only if the pool is short
            foreach ($cand as [$c, $f]) {
                if (count($got) >= $want) break;
                $s = mlb_exam_strand($c);
                if (isset($used[$c]) || ($byStrand[$s] ?? 0) >= $cap) continue;
                $x = null;
                for ($t = 0; $t < 4; $t++) { $x = ['c' => $c, 't' => $f, 's' => random_int(1, 2000000000), 'sec' => $sec]; if (!isset($recentSigs[mlb_item_sig(mlb_x_item($x))])) break; }
                $got[] = $x; $used[$c] = true; $byStrand[$s] = ($byStrand[$s] ?? 0) + 1;
            }
        }
        usort($got, static fn($a, $b) => mlb_num($a['c']) <=> mlb_num($b['c']));
        $out = array_merge($out, $got);
    }
    return $out;
}
/** A theory paper's score: Section A's marks and the best Section B answers that count, out of the paper's total. */
function mlb_theory_score(array $P, array $items, array $resp): array {
    $a = 0; $aOf = 0; $b = []; $bOf = []; $counted = [];
    foreach ($items as $i => $x) {
        $mk = (int)($resp[$i]['marks'] ?? 0); $of = (int)($resp[$i]['of'] ?? (($x['sec'] ?? 'A') === 'A' ? 8 : 12));
        if (($x['sec'] ?? 'A') === 'A') { $a += $mk; $aOf += $of; $counted[$i] = true; } else { $b[$i] = $mk; $bOf[$i] = $of; }
    }
    arsort($b); $top = array_slice($b, 0, (int)($P['chooseB'] ?? 5), true);
    foreach (array_keys($top) as $i) $counted[$i] = true;
    $of = $aOf + 12 * (int)($P['chooseB'] ?? 5); $marks = $a + array_sum($top);
    return ['marks' => $marks, 'of' => $of, 'pct' => (int)round(100 * $marks / max(1, $of)), 'counted' => $counted];
}
/** A finished paper's percentage, one rule for the result, the history and the comparison with the last paper. */
function mlb_paper_pct(array $P, array $items, array $resp): int {
    if (!empty($P['theory'])) return mlb_theory_score($P, $items, $resp)['pct'];
    return (int)round(100 * count(array_filter($resp, static fn($x) => !empty($x['ok']))) / max(1, count($items)));
}
function mlb_maths_papers(): array { return MLB_PAPERS + mlb_promo_papers(); }

/* ── Promotion exams (owner, 18 Dec 2026: "Add exams for major promotion in maths lab, do not just move them") ──
 * The map moves a learner a topic at a time, and before this a learner slid from one band into the next
 * (Foundations → Algebra and number → Senior core → Further Mathematics → Beyond → Gods of Maths) without
 * ever being examined on the band they were leaving. Now each band above the first opens only through its
 * PROMOTION EXAM: a timed paper on the band below — every strand of it, a quarter typed so guessing does not
 * pay, working questions only (the standard's filter, mlb_exam_standard) — passed at MLB_PROMO_PASS%, sat in
 * one go (mlb_integrity_verdict). The placement climb does not skip it: a learner placed high is placed, then
 * promoted. A fail is followed by a short review of the topics missed (tries 1–2) or a refresher course through the band below (try 3); see MLB_PROMO_TRIES.
 * A learner who was already working in a band before the rule existed (MLB_PROMO_SINCE) keeps it open. */
const MLB_PROMO_PASS = 70;
const MLB_PROMO_N = 30;
const MLB_PROMO_MINUTES = 45;
const MLB_PROMO_TYPED = 8;
/* After a fail (owner, 18 Dec 2026: "If they fail, they have to do a mini review, then back again like coursera
   does. After that, if they fail 3, they have to take the course again but at their pace. They can move back and
   forth as they like."): tries 1 and 2 are followed by a short review of the topics the exam caught (pass at
   MLB_PROMO_REVIEW_PASS%), and the exam opens again when it is passed. The third fail sends the learner back
   through the whole band below, as a refresher course: every topic needs MLB_RELEARN_RIGHT right answers again
   (no hints), taken in any order, and the count of tries starts again. */
const MLB_PROMO_TRIES = 3;
const MLB_PROMO_REVIEW_PASS = 80;
const MLB_PROMO_REVIEW_MAX = 8;
const MLB_RELEARN_RIGHT = 2;
/* Back after a long absence (owner: "After a long time of inactivity they must do a mini test like duolingo
   does, then review if they fail"): MLB_AWAY_DAYS without a finished session and some topics known, and the
   welcome-back check comes before anything else. What slipped is due for review at once. */
const MLB_AWAY_DAYS = 14;
const MLB_BACK_ITEMS = 8;
const MLB_BACK_PASS = 80;
function mlb_ms_get(string $mid, string $key): string { return (string)(db_row('SELECT stateValue FROM member_state WHERE memberId = ? AND stateKey = ?', [$mid, $key])['stateValue'] ?? ''); }
function mlb_ms_set(string $mid, string $key, string $val): void {
    db_upsert('member_state', ['memberId' => $mid, 'stateKey' => $key, 'stateValue' => $val, 'updatedAt' => now_iso()], ['memberId', 'stateKey'], ['stateValue' => $val, 'updatedAt' => now_iso()]);
}
function mlb_promo_json(string $mid, string $band, string $what): array { $j = json_decode(mlb_ms_get($mid, mlb_promo_key($band, $what)), true); return is_array($j) ? $j : []; }
/** The topics a promotion paper covers (every available topic of its stages). */
function mlb_promo_below(array $P): array {
    $out = []; foreach (mlb_stages() as $st => $row) if ($st >= $P['stages'][0] && $st <= $P['stages'][1]) foreach ($row['comps'] as $c) if (mlb_available($c)) $out[] = $c;
    return $out;
}
/** What follows a failed promotion paper: the review (tries 1–2) or the refresher course (try 3). Returns what to tell them. */
function mlb_promo_after_fail(string $mid, array $P, array $missed): array {
    $band = (string)$P['promo']; $tries = (int)mlb_ms_get($mid, mlb_promo_key($band, 'promoFails')) + 1;
    if ($tries >= MLB_PROMO_TRIES) {
        $below = mlb_promo_below($P);
        mlb_ms_set($mid, mlb_promo_key($band, 'promoFails'), '0');
        mlb_ms_set($mid, mlb_promo_key($band, 'promoMiss'), '');
        mlb_ms_set($mid, mlb_promo_key($band, 'promoRelearn'), json_encode(['comps' => $below, 'at' => now_iso()]));
        return ['try' => $tries, 'after' => 'relearn', 'next' => 'That was try ' . $tries . ' of ' . MLB_PROMO_TRIES . ', so first go back through ' . $P['covers'] . ' at your own pace: '
            . count($below) . ' topics, in any order, ' . MLB_RELEARN_RIGHT . ' right answers on each. Move back and forth as you like. The exam opens again when you have been through them all.'];
    }
    $comps = array_slice(array_values(array_unique($missed)), 0, MLB_PROMO_REVIEW_MAX);
    mlb_ms_set($mid, mlb_promo_key($band, 'promoFails'), (string)$tries);
    mlb_ms_set($mid, mlb_promo_key($band, 'promoMiss'), json_encode(['comps' => $comps, 'at' => now_iso()]));
    return ['try' => $tries, 'after' => 'review', 'next' => 'Next: a short review of the ' . count($comps) . ' topic' . (count($comps) === 1 ? '' : 's') . ' it caught you on. Pass it at ' . MLB_PROMO_REVIEW_PASS
        . '% and the exam opens again. That was try ' . $tries . ' of ' . MLB_PROMO_TRIES . ': after the ' . MLB_PROMO_TRIES . 'rd, you go back through ' . $P['covers'] . ' first.'];
}
/** The refresher course: right unaided answers per topic since it began (one query), done when each has MLB_RELEARN_RIGHT. */
function mlb_relearn_view(string $mid, array $rl): array {
    $want = array_flip($rl['comps'] ?? []); $n = [];
    foreach (db_all("SELECT items, resp FROM mlab_sessions WHERE memberId = ? AND lab = ? AND startedAt >= ? AND mode NOT IN ('exam', 'daily', 'chest')", [$mid, lab_id(), (string)($rl['at'] ?? '')]) as $r) {
        $items = json_decode((string)$r['items'], true) ?: []; $resp = json_decode((string)$r['resp'], true) ?: [];
        foreach ($items as $i => $x) if (isset($want[$x['c'] ?? '']) && !empty($resp[$i]['ok']) && (int)($resp[$i]['hints'] ?? 0) === 0) $n[$x['c']] = ($n[$x['c']] ?? 0) + 1;
    }
    $left = array_values(array_filter(array_keys($want), static fn($c) => ($n[$c] ?? 0) < MLB_RELEARN_RIGHT));
    return ['total' => count($want), 'done' => count($want) - count($left), 'left' => count($left), 'right' => MLB_RELEARN_RIGHT, 'since' => (string)($rl['at'] ?? ''),
        'next' => array_map(static fn($c) => ['id' => $c, 'title' => mlb_comp($c)['title'] ?? $c, 'stage' => (int)(mlb_comp($c)['stage'] ?? 0)], array_slice($left, 0, 12))];
}
/** Days away, when the welcome-back check is due: a learner with topics known, no finished session for MLB_AWAY_DAYS. */
function mlb_back_due(string $mid, ?array $prof, array $states): int {
    $last = (string)($prof['lastDay'] ?? ''); if ($last === '') return 0;
    $days = (int)floor((strtotime(mlb_today()) - strtotime($last)) / 86400);
    if ($days < MLB_AWAY_DAYS) return 0;
    return count(array_filter($states, static fn($x) => in_array($x['state'] ?? '', MLB_GOOD, true))) >= 3 ? $days : 0;
}
/** Finishing the promotion review or the welcome-back check. Returns [xp, message, changes]. */
function mlb_mini_gate_finish(string $mid, string $ref, array $items, array $resp, int $pct, array $states, int $now): array {
    $changes = []; $right = []; $wrong = [];
    foreach ($items as $i => $x) { if (!empty($resp[$i]['ok'])) $right[$x['c']] = true; else $wrong[$x['c']] = true; }
    if ($ref === 'back') {
        // What held is pushed off; what slipped stays known but is due today, so "what next" is its review.
        foreach (array_keys($right) as $c) if (!isset($wrong[$c]) && in_array($states[$c]['state'] ?? '', MLB_GOOD, true)) mlb_set_state($mid, $c, ['nextReview' => gmdate('Y-m-d', $now + 14 * 86400)]);
        $slip = 0;
        foreach (array_keys($wrong) as $c) if (in_array($states[$c]['state'] ?? '', MLB_GOOD, true)) {
            mlb_set_state($mid, $c, ['state' => ($states[$c]['state'] === 'longterm' ? 'secure' : $states[$c]['state']), 'nextReview' => mlb_today()]); $changes[] = ['comp' => $c, 'to' => 'due']; $slip++; }
        $xp = mlb_award_xp($mid, 5 * count($right));
        return [$xp, $pct >= MLB_BACK_PASS ? 'Welcome back — ' . $pct . '%. It held while you were away.' . ($slip ? ' ' . $slip . ' topic' . ($slip === 1 ? '' : 's') . ' wobbled: a quick review is next.' : '')
            : 'Welcome back. ' . $pct . '%: some of it slipped while you were away, which is normal. ' . $slip . ' topic' . ($slip === 1 ? ' is' : 's are') . ' in a review now — do it next, and it comes back quickly.', $changes];
    }
    $paper = substr($ref, 6); $P = mlb_papers()[$paper] ?? null; $band = (string)($P['promo'] ?? '');
    if ($pct >= MLB_PROMO_REVIEW_PASS && $band !== '') {
        mlb_ms_set($mid, mlb_promo_key($band, 'promoMiss'), '');
        // The topics it got right count as known again (a fail no longer drops them, the review is what checks them).
        foreach (array_keys($right) as $c) if (!isset($wrong[$c]) && !in_array($states[$c]['state'] ?? '', MLB_GOOD, true) && ($states[$c]['state'] ?? '') === 'review') {
            mlb_set_state($mid, $c, ['state' => 'known', 'nextReview' => gmdate('Y-m-d', $now + 5 * 86400)]); $changes[] = ['comp' => $c, 'to' => 'known']; }
        return [mlb_award_xp($mid, 20), 'Review passed — ' . $pct . '%. The promotion exam into ' . ($P['band'] ?? 'the next band') . ' is open again.', $changes];
    }
    return [0, $pct . '%: the review needs ' . MLB_PROMO_REVIEW_PASS . '%. Read the worked solutions below, then take the review again — it is new questions each time. The exam opens once you pass it.', $changes];
}
const MLB_PROMO_AWAY_MAX = 2;       // leaving the exam screen more than twice…
const MLB_PROMO_AWAY_SECS = 60;     // …or for more than a minute in all…
const MLB_PROMO_BURST_MAX = 1;      // …or more than one block of text arriving at once, and it does not count
const MLB_PROMO_SINCE = '2026-12-19';
/** When the rule began (the suite moves it to test both sides of it). */
function mlb_promo_since(): string { return (string)($GLOBALS['__mlb_promo_since'] ?? MLB_PROMO_SINCE); }
/** The promotion papers: one into each band above the first, on the band below (and the one below that if it is too small to fill a paper). */
function mlb_promo_papers(): array {
    static $out = null; if ($out !== null) return $out;
    $out = []; $bands = array_values(MLB_BANDS);
    foreach ($bands as $k => $b) {
        if ($k === 0) continue;
        $j = $k - 1; $from = $bands[$j]['from'];
        $count = static function (int $a, int $z): int { $n = 0; foreach (mlb_stages() as $st => $row) if ($st >= $a && $st <= $z) $n += count(array_filter($row['comps'], 'mlb_available')); return $n; };
        while ($j > 0 && $count($from, $bands[$k - 1]['to']) < MLB_PROMO_N) { $j--; $from = $bands[$j]['from']; }
        $to = $bands[$k - 1]['to']; $n = min(MLB_PROMO_N, $count($from, $to));
        // When a small band is joined by the one below it, the paper says both: it covers both.
        $covers = implode(' and ', array_map(static fn($b) => $b['name'], array_slice($bands, $j, $k - $j)));
        $out['promo-' . $b['id']] = ['id' => 'promo-' . $b['id'], 'title' => 'Promotion exam · ' . $b['name'], 'exam' => 'promo', 'promo' => $b['id'], 'band' => $b['name'],
            'covers' => $covers, 'n' => $n, 'minutes' => (int)round(MLB_PROMO_MINUTES * $n / MLB_PROMO_N), 'stages' => [$from, $to], 'floor' => $from,
            'minSecs' => $from < 5 ? 30 : MLB_EXAM_MIN_SECS, 'typed' => (int)round(MLB_PROMO_TYPED * $n / MLB_PROMO_N),
            'what' => $n . ' questions in ' . (int)round(MLB_PROMO_MINUTES * $n / MLB_PROMO_N) . ' minutes on ' . $covers . ' (Stages ' . $from . '–' . $to . '), about a quarter typed. Pass with ' . MLB_PROMO_PASS . '% to open ' . $b['name'] . '. Sit it in one go: leaving the exam screen more than ' . MLB_PROMO_AWAY_MAX . ' times or for more than a minute means it does not count.'];
    }
    return $out;
}
function mlb_promo_key(string $band, string $what = 'promo'): string { return 'mlab.' . $what . '.' . lab_id() . '.' . $band; }
/** Bands this member may work in: the first, every band whose promotion is passed (or below one that is), and any band they were working in before the rule. */
function mlb_promo_open(string $mid, bool $fresh = false): array {
    static $cache = [];
    if (lab_id() !== 'maths') return ['*' => true];
    if (!$fresh && isset($cache[$mid])) return $cache[$mid];
    $bands = array_values(MLB_BANDS); $open = [$bands[0]['id'] => true]; $passedTop = -1;
    $kv = []; foreach (db_all("SELECT stateKey, stateValue FROM member_state WHERE memberId = ? AND stateKey LIKE ?", [$mid, 'mlab.promo.' . lab_id() . '.%']) as $r) $kv[(string)$r['stateKey']] = (string)$r['stateValue'];
    foreach ($bands as $k => $b) if (isset($kv[mlb_promo_key($b['id'])])) $passedTop = max($passedTop, $k);
    foreach ($bands as $k => $b) if ($k <= $passedTop) $open[$b['id']] = true;
    // Grandfathered: a band the learner was already working in (a session on one of its topics or stages) before the rule.
    foreach (db_all("SELECT DISTINCT mode, ref FROM mlab_sessions WHERE memberId = ? AND lab = ? AND startedAt < ? AND mode IN ('practice', 'check', 'quick', 'boss')", [$mid, lab_id(), mlb_promo_since()]) as $r) {
        $st = (string)$r['mode'] === 'boss' ? (int)$r['ref'] : (int)(mlb_comp((string)$r['ref'])['stage'] ?? 0);
        if ($st > 0) $open[mlb_band($st)['id']] = true;
    }
    return $cache[$mid] = $open;
}
function mlb_promo_band_open(string $mid, int $stage): bool { $o = mlb_promo_open($mid); return isset($o['*']) || isset($o[mlb_band($stage)['id']]); }
/** Every promotion exam's state for this member: passed | open (already working there) | due | review (after a fail, tries 1–2) | relearn (after the 3rd) | ahead. */
function mlb_promo_status(string $mid, array $states, ?array $prof = null): array {
    if (lab_id() !== 'maths') return [];
    $prof = $prof ?? mlb_profile($mid); $open = mlb_promo_open($mid); $out = [];
    $reached = mlb_reached_stage($prof, $states);
    foreach (mlb_promo_papers() as $id => $P) {
        $passed = (string)(db_row('SELECT stateValue FROM member_state WHERE memberId = ? AND stateKey = ?', [$mid, mlb_promo_key($P['promo'])])['stateValue'] ?? '');
        $fail = (string)(db_row('SELECT stateValue FROM member_state WHERE memberId = ? AND stateKey = ?', [$mid, mlb_promo_key($P['promo'], 'promoFail')])['stateValue'] ?? '');
        $below = []; foreach (mlb_stages() as $st => $row) if ($st >= $P['stages'][0] && $st <= $P['stages'][1]) foreach ($row['comps'] as $c) if (mlb_available($c)) $below[] = $c;
        $known = count(array_filter($below, static fn($c) => in_array($states[$c]['state'] ?? '', MLB_GOOD, true)));
        $prevBand = mlb_band($P['stages'][1]);
        $ready = $known >= count($below) || $reached > $P['stages'][1];
        $miss = mlb_promo_json($mid, (string)$P['promo'], 'promoMiss'); $rl = mlb_promo_json($mid, (string)$P['promo'], 'promoRelearn');
        $rlv = $rl ? mlb_relearn_view($mid, $rl) : null;
        $state = $passed !== '' ? 'passed' : (isset($open[$P['promo']]) || isset($open['*']) ? 'open'
            : ($rlv && $rlv['left'] > 0 ? 'relearn' : (!$ready || !isset($open[$prevBand['id']]) ? 'ahead' : (!empty($miss['comps']) ? 'review' : 'due'))));
        $out[] = ['paper' => $id, 'band' => $P['band'], 'covers' => $P['covers'], 'stages' => $P['stages'], 'n' => $P['n'], 'minutes' => $P['minutes'], 'pass' => MLB_PROMO_PASS,
            'state' => $state, 'passedAt' => $passed, 'known' => $known, 'total' => count($below), 'lastFail' => $fail, 'what' => $P['what'],
            'tries' => (int)mlb_ms_get($mid, mlb_promo_key((string)$P['promo'], 'promoFails')), 'triesMax' => MLB_PROMO_TRIES,
            'review' => !empty($miss['comps']) ? ['n' => count($miss['comps']), 'pass' => MLB_PROMO_REVIEW_PASS, 'topics' => array_map(static fn($c) => ['id' => $c, 'title' => mlb_comp($c)['title'] ?? $c], array_slice($miss['comps'], 0, MLB_PROMO_REVIEW_MAX))] : null,
            'relearn' => $rlv];
    }
    return $out;
}
/* ── The standard a paper's question must meet (owner, 18 Dec 2026: "Strengthen the math lab exams … make them standard") ──
 * Measured over 200 drawn standard exams before this: 20% of the "WASSCE" paper was primary-school arithmetic
 * (stages 3–4), 48% one-step recall ("What is 6^4?", "Work out 3 × 0.5", "Which length is the longest?"),
 * 6% application, and none of the Lab's exam-style questions, because those are five-option and the paper is
 * four. A real objective paper asks short multi-step senior-school questions. So a paper draws:
 *   · the exam-style forms of its board — and, for the four-option standard exam, the JAMB-style ones cut to
 *     four options (mlb_x_item, 'o'), the right answer and three of its slips;
 *   · any other form only when it is working, not recall: not a 'concept' question, at least
 *     MLB_EXAM_MIN_SECS of expected work, and from a senior topic (a paper's 'floor' stage) — a primary topic
 *     reaches the paper only through an exam-style form, which asks it at senior level. */
const MLB_EXAM_MIN_SECS = 40;
function mlb_exam_standard(array $P, array $it, string $c, bool $tagged): bool {
    if ($tagged || !isset($P['floor'])) return true;   // a paper with no floor (Physics, English) keeps its own bank as it was
    if (($it['dim'] ?? '') === 'concept' || (int)($it['secs'] ?? 0) < (int)($P['minSecs'] ?? MLB_EXAM_MIN_SECS)) return false;
    return (int)(mlb_comp($c)['stage'] ?? 0) >= (int)($P['floor'] ?? 0);
}
/** The forms a paper may draw: [comp, form, tagged?, typed?, options to cut to (0 = as written), expected secs] — exam-style forms and every other form that meets the standard. */
function mlb_exam_pool(string $paper): array {
    static $cache = [];
    $ck = lab_id() . '|' . $paper;
    if (isset($cache[$ck])) return $cache[$ck];
    $P = mlb_papers()[$paper]; $out = [];
    foreach (mlb_competencies() as $id => $c) {
        $in = ((int)$c['stage'] >= $P['stages'][0] && (int)$c['stage'] <= $P['stages'][1]) || in_array((int)$c['n'], $P['extra'] ?? [], true);
        if (!$in || !mlb_available($id)) continue;
        foreach (mlb_skill_forms($id) as $f) {
            $it = mlb_item($id, $f, 1); $tag = (string)($it['exam'] ?? ''); $cut = 0;
            // The standard exam (four options) takes the JAMB-style questions too, cut to four.
            if ($tag === 'jamb' && $P['exam'] === 'waec' && (int)($P['options'] ?? 0) === 4 && isset($P['floor'])) { $tag = 'waec'; $cut = 4; }
            if ($P['exam'] === 'promo') $tag = '';   // a promotion exam draws every exam-style question as an ordinary one, through the standard
            if ($tag !== '' && $tag !== $P['exam']) continue;
            $typed = in_array($it['kind'], ['num', 'frac'], true);
            // A paper with a fixed number of options (WAEC: four, A–D) draws only questions of that shape.
            if (!$cut && !empty($P['options']) && $it['kind'] === 'mcq' && count($it['options'] ?? []) !== (int)$P['options']) continue;
            // And no paper asks a two- or three-option question: a Yes/No on a paper is a coin toss (exam review, 18 Dec 2026).
            if ($it['kind'] === 'mcq' && count($it['options'] ?? []) < 4) continue;
            if (!mlb_exam_standard($P, $it, $id, $tag === $P['exam'])) continue;
            if ($it['kind'] === 'mcq' || ($P['typed'] > 0 && $typed)) $out[] = [$id, (int)$f, $tag === $P['exam'], $typed, $cut, (int)$it['secs']];
        }
    }
    return $cache[$ck] = $out;
}
/* ── The standard exam's blueprint and difficulty (owner, 15 Nov 2026: "make the exam feel real and tough") ──
 * A real paper covers its syllabus in fixed proportions and is not a run of easy questions. Each strand
 * gets its share of the paper ('blueprint' on the paper; an even share per strand where a Lab names none),
 * and inside a strand the questions follow MLB_EXAM_MIX, a topic's difficulty being its rank among that
 * strand's topics in syllabus order: the first third easy, the last third hard. (By stage alone, a Lab whose
 * strands ARE stages — Physics, English — would have every question of a strand in one tier.) */
const MLB_EXAM_MIX = ['easy' => 20, 'medium' => 45, 'hard' => 35];
function mlb_exam_strand(string $c): string { return (string)(mlb_comp($c)['strand'] ?? ''); }
function mlb_exam_tier(array $P, string $c): string {
    static $rank = [];
    $key = lab_id() . '|' . $P['id'];
    if (!isset($rank[$key])) {
        $by = []; foreach (mlb_exam_pool($P['id']) as [$t]) $by[mlb_exam_strand($t)][$t] = mlb_num($t);
        $rank[$key] = [];
        foreach ($by as $ts) { asort($ts); $k = array_keys($ts); $m = count($k); foreach ($k as $i => $t) $rank[$key][$t] = ($i + 0.5) / max(1, $m); }
    }
    $pos = $rank[$key][$c] ?? 0.5;
    return $pos < 1 / 3 ? 'easy' : ($pos < 2 / 3 ? 'medium' : 'hard');
}
/** Split n into whole parts by weight, largest remainder first, so the parts always add to n. */
function mlb_exam_split(int $n, array $weights): array {
    $tot = array_sum($weights); if ($tot <= 0) return array_map(static fn() => 0, $weights);
    $out = []; $rem = [];
    foreach ($weights as $k => $w) { $x = $n * $w / $tot; $out[$k] = (int)floor($x); $rem[$k] = $x - $out[$k]; }
    arsort($rem); foreach (array_slice(array_keys($rem), 0, $n - array_sum($out)) as $k) $out[$k]++;
    return $out;
}
/** strand => tier => how many questions: the blueprint over the strands the pool really has, then the mix inside each. */
function mlb_exam_quota(array $P, array $pool): array {
    $strands = []; foreach ($pool as [$c]) $strands[mlb_exam_strand($c)] = true;
    $bp = $P['blueprint'] ?? []; $w = [];
    foreach (array_keys($strands) as $s) $w[$s] = $bp ? (float)($bp[$s] ?? 0) : 1.0;
    $out = [];
    foreach (mlb_exam_split((int)$P['n'], $w) as $s => $k) $out[$s] = mlb_exam_split($k, MLB_EXAM_MIX);
    return $out;
}
/** Draw a paper: its own exam-style forms first (about two thirds), each topic at most once, in syllabus order. */
function mlb_exam_pick(string $paper, array $recentSigs = []): array {
    $P = mlb_papers()[$paper]; $pool = mlb_exam_pool($paper); shuffle($pool);
    // Never ask for more typed questions than the pool has topics to type: the paper would come up short.
    $n = $P['n']; $wantTyped = min((int)$P['typed'], count(array_unique(array_column(array_filter($pool, static fn($x) => $x[3]), 0)))); $own = (int)round($n * 2 / 3);
    $picked = []; $used = []; $typed = 0;
    $take = static function (array $cand, int $limit) use (&$picked, &$used, &$typed, $n, &$wantTyped, $P, $recentSigs) {
        foreach ($cand as [$c, $f, $tag, $isTyped, $cut]) {
            if (count($picked) >= $limit || count($picked) >= $n) return;
            if (isset($used[$c])) continue;
            if ($isTyped && $typed >= $wantTyped) continue;
            if (!$isTyped && $wantTyped > 0 && ($n - count($picked)) <= ($wantTyped - $typed)) continue;   // keep room for the typed ones
            // A form can branch by seed: the item actually drawn must have the paper's shape.
            for ($t = 0; $t < 4; $t++) {
                $seed = random_int(1, 2000000000); $x = ['c' => $c, 'f' => $f, 's' => $seed] + ($cut ? ['o' => $cut] : []); $it = mlb_x_item($x);
                $okShape = $it['kind'] === 'mcq' ? (!$isTyped && (empty($P['options']) || count($it['options'] ?? []) === (int)$P['options']))
                                                 : ($isTyped && in_array($it['kind'], ['num', 'frac'], true));
                if (!$okShape) continue;
                // "New every time": a question from a recent paper is rerolled, except on the last try.
                if ($t < 3 && isset($recentSigs[mlb_item_sig($it)])) continue;
                // A seed can draw an item below the standard (a form whose variants differ): reroll it.
                if ($t < 3 && !mlb_exam_standard($P, $it, $c, $tag)) continue;
                $picked[] = $x; $used[$c] = true; if ($isTyped) $typed++;
                break;
            }
        }
    };
    if (($P['board'] ?? '') === 'waec' || !empty($P['promo'])) {
        // The standard exam: each strand its share, and inside it the difficulty mix leaning hard.
        // Exam-style questions first, then the longest working: within a cell the paper leans to the harder question.
        $ownFirst = static function (array $c): array {
            $rest = array_values(array_filter($c, static fn($x) => !$x[2]));
            foreach ($rest as &$r) $r[6] = $r[5] + random_int(0, 10); unset($r);   // jitter once, so the sort is consistent
            usort($rest, static fn($a, $b) => $b[6] <=> $a[6]);
            return array_merge(array_values(array_filter($c, static fn($x) => $x[2])), $rest);
        };
        foreach (mlb_exam_quota($P, $pool) as $strand => $tiers) {
            foreach ($tiers as $tier => $q) if ($q > 0)
                $take($ownFirst(array_values(array_filter($pool, static fn($x) => mlb_exam_strand($x[0]) === $strand && mlb_exam_tier($P, $x[0]) === $tier))), count($picked) + $q);
        }
        // A cell short of topics gives its places back to its strand, then to the paper.
        foreach (mlb_exam_quota($P, $pool) as $strand => $tiers) {
            $want = array_sum($tiers); $have = count(array_filter($picked, static fn($x) => mlb_exam_strand($x['c']) === $strand));
            if ($have >= $want) continue;
            $rest = $ownFirst(array_values(array_filter($pool, static fn($x) => mlb_exam_strand($x[0]) === $strand)));
            $order = ['hard' => 0, 'medium' => 1, 'easy' => 2];   // "tough": a short cell is made up from the harder side
            usort($rest, static fn($a, $b) => $order[mlb_exam_tier($P, $a[0])] <=> $order[mlb_exam_tier($P, $b[0])]);
            $take($rest, count($picked) + $want - $have);
        }
    } else {
        $take(array_values(array_filter($pool, static fn($x) => $x[2])), $own);
    }
    $take(array_values(array_filter($pool, static fn($x) => !$x[2])), $n);
    if (count($picked) < $n) { $used = []; foreach ($picked as $x) $used[$x['c']] = true; $take($pool, $n); }
    // Still short: the topics left are asked only as typed questions. A full paper beats the typed share.
    if (count($picked) < $n) { $wantTyped = $n; $take($pool, $n); }
    // Syllabus order, number first and calculus last, as a paper reads.
    usort($picked, static fn($a, $b) => mlb_num($a['c']) <=> mlb_num($b['c']));
    return $picked;
}
/** The score, the time used and the right answers by area (the strand of each topic). */
function mlb_exam_report(string $paper, array $items, array $resp, string $startedAt, ?array $sessionRow = null): array {
    $P = mlb_papers()[$paper] ?? array_values(mlb_papers())[0]; $areas = []; $right = 0;
    foreach ($items as $i => $x) {
        $a = mlb_comp($x['c'])['strand'] ?? 'Mathematics'; $areas[$a] = $areas[$a] ?? ['right' => 0, 'total' => 0];
        $areas[$a]['total']++; if (!empty($resp[$i]['ok'])) { $areas[$a]['right']++; $right++; }
    }
    $n = max(1, count($items)); $pct = (int)round($right * 100 / $n); $theory = null;
    if (!empty($P['theory'])) {
        // A theory paper is marked in marks, by area too, and only the answers that count are counted.
        $theory = mlb_theory_score($P, $items, $resp); $pct = $theory['pct']; $areas = [];
        foreach ($items as $i => $x) if (isset($theory['counted'][$i])) {
            $a = mlb_comp($x['c'])['strand'] ?? 'Mathematics'; $areas[$a] = $areas[$a] ?? ['right' => 0, 'total' => 0];
            $areas[$a]['right'] += (int)($resp[$i]['marks'] ?? 0); $areas[$a]['total'] += (int)($resp[$i]['of'] ?? (($x['sec'] ?? 'A') === 'A' ? 8 : 12));
        }
    }
    $used = max(0, time() - (int)strtotime($startedAt)); $limit = 60 * (int)$P['minutes'];
    $answered = count(array_filter($resp, static fn($r) => ($r['a'] ?? '') !== '' && ($r['a'] ?? null) !== []));
    if ($P['exam'] === 'sat') { $scaled = 200 + (int)(round(600 * $right / $n / 10) * 10); $scoreText = 'About ' . $scaled . ' on a 200–800 scale (an estimate)'; }
    else { $scaled = $pct; $scoreText = $theory ? $theory['marks'] . ' marks out of ' . $theory['of'] : $scaled . ' out of 100'; }
    $std = [];
    if ($sessionRow !== null) $std['integrity'] = mlb_integrity_verdict(mlb_integrity_of($sessionRow), !empty($P['promo']));
    if (!empty($P['promo'])) {
        $void = !empty($std['integrity']['void']);
        /* Started before the last result on this exam (a second paper opened alongside the first): it cannot count. */
        if ($sessionRow !== null) {
            $mid0 = (string)($sessionRow['memberId'] ?? ''); $band0 = (string)$P['promo'];
            foreach (['promoFail', 'promo'] as $k0) { $at0 = (string)(db_row('SELECT stateValue FROM member_state WHERE memberId = ? AND stateKey = ?', [$mid0, mlb_promo_key($band0, $k0)])['stateValue'] ?? '');
                if ($at0 !== '' && strtotime($at0) > strtotime((string)$sessionRow['startedAt'])) { $void = true; $std['integrity']['void'] = true; $std['integrity']['note'] = 'This paper was opened before your last result on this exam, so it cannot count.'; } }
        }
        $passed = !$void && $pct >= MLB_PROMO_PASS;
        $std['promo'] = ['band' => $P['band'], 'covers' => $P['covers'], 'pass' => MLB_PROMO_PASS, 'passed' => $passed, 'void' => $void, 'tries' => MLB_PROMO_TRIES];
        $scoreText .= $void ? ' · does not count (not sat in one go)' : ($passed ? ' · promoted to ' . $P['band'] : ' · ' . MLB_PROMO_PASS . '% needed');
    }
    if (($P['board'] ?? '') === 'waec') {
        $tier = mlb_waec_tier($pct); $g = mlb_waec_grade($pct);
        $std = ['board' => 'waec', 'tier' => $tier, 'grade' => $g['grade'], 'gradeWord' => $g['word'], 'boardMinutes' => (int)$P['boardMinutes'],
                'tiers' => array_map(static fn($t) => ['at' => $t[0], 'id' => $t[1], 'name' => $t[2]], array_reverse(MLB_WAEC_TIERS))] + $std;   // never drop the integrity record
        $scoreText .= ' · grade ' . $g['grade'] . ($tier ? ' · ' . $tier['name'] : '');
    }
    return ['paper' => $P['id'], 'title' => $P['title'], 'scaled' => $scaled, 'scale' => $P['exam'] === 'sat' ? '200–800 (estimate)' : 'out of 100', 'scoreText' => $scoreText,
        'minutes' => (int)$P['minutes'], 'usedSecs' => min($used, $limit + MLB_EXAM_GRACE), 'overTime' => $used > $limit + MLB_EXAM_GRACE, 'answered' => $answered, 'areas' => $areas]
        + ($theory ? ['theory' => ['marks' => $theory['marks'], 'of' => $theory['of'], 'chooseB' => (int)$P['chooseB']], 'areaUnit' => 'marks'] : []) + $std;
}
/* ── The paper's report, made useful (handoff TODO 3, owner: "effective") ──
 * A score alone tells a candidate nothing to do. Beside it: the areas under 60% with the very topics
 * missed there (each a link to its lesson), the pace against the real paper's, this paper against the
 * last one of the same kind, and — for the standard exam — a predicted grade from the last three papers
 * (one paper is one sitting; three are a trend), always called an estimate. */
const MLB_EXAM_WEAK = 0.6;
function mlb_exam_insights(string $mid, string $ref, array $items, array $resp, array $exam, string $sessionId): array {
    $P = mlb_papers()[$ref] ?? null; if (!$P) return [];
    $study = [];
    foreach ($items as $i => $x) {
        $a = mlb_comp($x['c'])['strand'] ?? ''; $ar = $exam['areas'][$a] ?? null;
        if (!$ar || $ar['total'] === 0 || $ar['right'] / $ar['total'] >= MLB_EXAM_WEAK || !empty($resp[$i]['ok'])) continue;
        $study[$a] = $study[$a] ?? ['area' => $a, 'right' => $ar['right'], 'total' => $ar['total'], 'topics' => []];
        if (count($study[$a]['topics']) < 4 && !in_array($x['c'], array_column($study[$a]['topics'], 'comp'), true))
            $study[$a]['topics'][] = ['comp' => $x['c'], 'title' => (string)(mlb_comp($x['c'])['title'] ?? $x['c'])];
    }
    uasort($study, static fn($p, $q) => $p['right'] / max(1, $p['total']) <=> $q['right'] / max(1, $q['total']));
    $n = max(1, count($items)); $ans = max(1, (int)$exam['answered']);
    $pace = ['secsPerQ' => (int)round($exam['usedSecs'] / $ans), 'allowedPerQ' => (int)round(60 * (int)$P['minutes'] / $n)]
        + (!empty($P['boardMinutes']) ? ['boardPerQ' => (int)round(60 * (int)$P['boardMinutes'] / $n)] : []);
    $prev = []; foreach (db_all("SELECT items, resp, finishedAt FROM mlab_sessions WHERE memberId = ? AND lab = ? AND mode = 'exam' AND ref = ? AND finishedAt <> '' AND sessionId <> ? ORDER BY startedAt DESC LIMIT 2",
        [$mid, lab_id(), $ref, $sessionId]) as $r) {
        $it = json_decode((string)$r['items'], true) ?: []; $rs = json_decode((string)$r['resp'], true) ?: [];
        $prev[] = ['pct' => mlb_paper_pct($P, $it, $rs), 'at' => (string)$r['finishedAt']];
    }
    $pct = mlb_paper_pct($P, $items, $resp);
    $out = ['study' => array_values($study), 'pace' => $pace,
        'previous' => $prev ? ['pct' => $prev[0]['pct'], 'at' => $prev[0]['at'], 'change' => $pct - $prev[0]['pct']] : null];
    if (($P['board'] ?? '') === 'waec') {
        $all = array_merge([$pct], array_column($prev, 'pct')); $avg = (int)round(array_sum($all) / count($all));
        $g = mlb_waec_grade($avg);
        $out['predicted'] = ['grade' => $g['grade'], 'word' => $g['word'], 'pct' => $avg, 'basedOn' => count($all)];
    }
    return $out;
}
/** mathslab.exams — the papers on offer and this member's last papers, newest first. */
function mlb_exams(array $p): array {
    $m = mlb_member($p); if (!$m) return ['ok' => false, 'error' => 'members_only'];
    if (!lab_has('exams')) return ['ok' => true, 'papers' => [], 'history' => []];
    $hist = [];
    foreach (db_all("SELECT ref, items, resp, startedAt, finishedAt FROM mlab_sessions WHERE memberId = ? AND lab = ? AND mode = 'exam' AND finishedAt <> '' ORDER BY startedAt DESC LIMIT 20", [(string)$m['memberId'], lab_id()]) as $r) {
        $items = json_decode((string)$r['items'], true) ?: []; $resp = json_decode((string)$r['resp'], true) ?: [];
        $right = count(array_filter($resp, static fn($x) => !empty($x['ok']))); $n = max(1, count($items)); $P = mlb_papers()[(string)$r['ref']] ?? null; if (!$P) continue;
        $pctH = mlb_paper_pct($P, $items, $resp);
        $hist[] = ['paper' => $P['id'], 'title' => $P['title'], 'at' => (string)$r['finishedAt'], 'right' => $right, 'total' => count($items), 'pct' => $pctH,
            'scaled' => $P['exam'] === 'sat' ? 200 + (int)(round(600 * $right / $n / 10) * 10) : $pctH]
            + (($P['board'] ?? '') === 'waec' ? ['grade' => mlb_waec_grade($pctH)['grade'], 'tier' => mlb_waec_tier($pctH)] : []);
    }
    return ['ok' => true, 'papers' => array_values(array_map(static function ($P) use ($hist) {
        $best = array_reduce($hist, static fn($b, $h) => $h['paper'] === $P['id'] ? max($b, $h['scaled']) : $b, null);
        $out = ['id' => $P['id'], 'title' => $P['title'], 'n' => $P['n'], 'minutes' => $P['minutes'], 'what' => $P['what'], 'best' => $best];
        if (($P['board'] ?? '') === 'waec') $out += ['board' => 'waec', 'boardMinutes' => (int)$P['boardMinutes'], 'options' => (int)$P['options'],
            'bestTier' => $best !== null ? mlb_waec_tier((int)$best) : null,
            'tiers' => array_map(static fn($t) => ['at' => $t[0], 'id' => $t[1], 'name' => $t[2]], array_reverse(MLB_WAEC_TIERS))];
        return $out;
    }, array_filter(mlb_papers(), static fn($P) => empty($P['promo'])))), 'history' => $hist,
        'promotions' => mlb_promo_status((string)$m['memberId'], mlb_states((string)$m['memberId']))];
}

/* ── The path, Duolingo's way (owner, 5 Nov 2026: "Improve the map feature. Please research.") ──
 * Duolingo's path mixes three things into the run of lessons: a Guidebook for each unit (its key
 * phrases and tips), personalised practice placed along the path and chosen from what is due and
 * from the learner's own mistakes, and chests that reward reaching the middle. The Lab now has
 * all three: a Guidebook per stage, a mini review per stage (and after a long stretch of practice),
 * and a chest once half a stage is known. */
const MLB_MINI_ITEMS = 5;
const MLB_MINI_AFTER = 20;     // answers in a day before a mini review is offered
const MLB_CHEST_AT = 5;        // topics known in a stage to open its chest
const MLB_CHEST_XP = 25;

/** Topics worth looking back at: recent mistakes first, then what was practised longest ago. */
function mlb_mini_pick(string $mid, array $states, int $stage = 0): array {
    $seen = array_filter($states, static fn($s) => (int)($s['attempts'] ?? 0) > 0 || in_array($s['state'] ?? '', MLB_GOOD, true));
    if ($stage) $seen = array_filter($seen, static fn($s, $c) => (int)(mlb_comp($c)['stage'] ?? 0) === $stage, ARRAY_FILTER_USE_BOTH);
    $miss = [];
    foreach (db_all("SELECT items, resp FROM mlab_sessions WHERE memberId = ? AND lab = ? AND mode NOT IN ('daily', 'chest') ORDER BY startedAt DESC LIMIT 30", [$mid, lab_id()]) as $r) {
        $items = json_decode((string)$r['items'], true) ?: []; $resp = json_decode((string)$r['resp'], true) ?: [];
        foreach ($items as $i => $x) if (isset($resp[$i]) && empty($resp[$i]['ok']) && isset($seen[$x['c']])) $miss[$x['c']] = ($miss[$x['c']] ?? 0) + 1;
    }
    arsort($miss);
    $old = $seen; uasort($old, static fn($a, $b) => strcmp((string)($a['updatedAt'] ?? ''), (string)($b['updatedAt'] ?? '')));
    $out = array_slice(array_keys($miss), 0, 2);
    foreach (array_keys($old) as $c) { if (count($out) >= MLB_MINI_ITEMS) break; if (!in_array($c, $out, true) && mlb_available($c)) $out[] = $c; }
    return array_values(array_filter($out, 'mlb_available'));
}
/** After a long stretch of practice today, offer a mini review: answers since the last one. */
function mlb_mini_status(string $mid): array {
    $day = mlb_today(); $since = 0; $lastMini = '';
    $rows = db_all("SELECT mode, resp, startedAt FROM mlab_sessions WHERE memberId = ? AND lab = ? AND startedAt >= ? ORDER BY startedAt ASC", [$mid, lab_id(), $day]);
    foreach ($rows as $r) {
        if ((string)$r['mode'] === 'mini') { $since = 0; $lastMini = (string)$r['startedAt']; continue; }
        if (in_array((string)$r['mode'], ['daily', 'chest', 'exam'], true)) continue;
        $since += count(json_decode((string)$r['resp'], true) ?: []);
    }
    $topics = count(mlb_mini_pick($mid, mlb_states($mid)));
    return ['ready' => $since >= MLB_MINI_AFTER && $topics >= 2, 'answered' => $since, 'after' => MLB_MINI_AFTER, 'topics' => min($topics, MLB_MINI_ITEMS)];
}

/** Chests opened: stage => day. Recorded as a session row (mode 'chest'), so no new table. */
function mlb_chests(string $mid): array {
    $out = []; foreach (db_all("SELECT ref, startedAt FROM mlab_sessions WHERE memberId = ? AND lab = ? AND mode = 'chest'", [$mid, lab_id()]) as $r) $out[(int)$r['ref']] = (string)$r['startedAt'];
    return $out;
}
/** mathslab.chest — open a stage's chest: once, and only when half the stage is known. */
function mlb_chest_open(array $p): array {
    $m = mlb_member($p); if (!$m) return ['ok' => false, 'error' => 'members_only'];
    $mid = (string)$m['memberId']; $st = (int)($p['stage'] ?? 0); $stage = mlb_stages()[$st] ?? null;
    if (!$stage) return ['ok' => false, 'error' => 'not_found'];
    $states = mlb_states($mid);
    if (count(array_filter($stage['comps'], static fn($c) => in_array($states[$c]['state'] ?? '', MLB_GOOD, true))) < MLB_CHEST_AT) return ['ok' => false, 'error' => 'chest_locked'];
    $sid = 'MLC-' . strtoupper(substr(sha1($mid . '|chest|' . $st . (lab_id() === 'maths' ? '' : '|' . lab_id())), 0, 16));   // derived: a double press cannot open it twice
    try { db_insert('mlab_sessions', ['sessionId' => $sid, 'memberId' => $mid, 'lab' => lab_id(), 'mode' => 'chest', 'ref' => (string)$st, 'items' => '[]', 'resp' => '{}', 'startedAt' => now_iso(), 'finishedAt' => now_iso()]); }
    catch (\Throwable $e) { return ['ok' => false, 'error' => 'already_open']; }
    if (!db_row('SELECT sessionId FROM mlab_sessions WHERE sessionId = ?', [$sid])) return ['ok' => false, 'error' => 'failed'];
    return ['ok' => true, 'xp' => mlb_award_xp($mid, MLB_CHEST_XP), 'stage' => $st];
}

/** mathslab.guide — a stage's Guidebook: each topic's key idea and a worked example (Duolingo's "key phrases"). */
function mlb_guide(array $p): array {
    $st = (int)($p['stage'] ?? 0); $stage = mlb_stages()[$st] ?? null;
    if (!$stage) return ['ok' => false, 'error' => 'not_found'];
    $m = mlb_member($p); $states = $m ? mlb_states((string)$m['memberId']) : [];
    $topics = [];
    foreach ($stage['comps'] as $id) {
        $c = mlb_comp($id); $why = function_exists('mlb_why_of') ? mlb_why_of($id) : null;
        $ex = mlb_available($id) ? mlb_item($id, 0, crc32('guide|' . $id) & 0x7FFFFFFF) : null;
        $topics[] = ['id' => $id, 'title' => $c['title'], 'state' => $m ? mlb_view_state($id, $states) : (mlb_available($id) ? 'open' : 'soon'),
            'idea' => $why['idea'] ?? null, 'claim' => $why['claim'] ?? null, 'tip' => $ex ? (string)$ex['hint'] : null,
            'example' => $ex ? ['stem' => $ex['stem'], 'diagram' => $ex['diagram'] ?? null, 'lines' => $ex['lines'] ?? null, 'answer' => mlb_answer_text($ex), 'steps' => $ex['steps']] : null];
    }
    return ['ok' => true, 'stage' => $st, 'title' => $stage['title'], 'strand' => $stage['strand'], 'band' => mlb_band($st)['name'], 'level' => mlb_band($st)['level'], 'topics' => $topics];
}

