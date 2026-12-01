<?php
declare(strict_types=1);

/**
 * ACHIEVEMENTS THAT ARE ANNOUNCED (owner, 1 Dec 2026: "hidden informations and achievements on the learning page
 * that are never publicised, not announced to the admin, the concerned student or their parent").
 *
 * Everything below was already worked out somewhere — the achievement ladders (achievements.php), the mastery
 * tiers and certificates (learn-mastery.php), verified portfolio work (learn-engine.php), the pet's growth
 * (pets.php), the learning streak — and shown only to whoever happened to open the right screen. Fines, by
 * contrast, were emailed to parents the moment they were issued.
 *
 * la_check($memberId) works out what the member has reached, compares it with what has already been announced
 * (member_state 'ach.announced'), and tells people about what is NEW, once:
 *
 *   the member     always — their bell and their phone (push_notification)
 *   their family   anything a parent would be proud of — the family inbox and their phone (family_notice_add,
 *                  push 'g:'); never the content of work the member kept private
 *   their centre's staff   the big ones only (a mastery tier from Expert, God of a course, a certificate,
 *                  an award, a centre placing) — the bell of staff holding `club` whose scope covers the centre
 *
 * The FIRST check for a member records what they already have and announces nothing, so switching this on
 * does not flood anybody with old news. Runs after a lesson completes and, at most every 10 minutes, when
 * the member opens Learn.
 */

const LA_STATE_KEY = 'ach.announced';
const LA_SEEN_KEY  = 'ach.checkedAt';
const LA_THROTTLE  = 600;
const LA_STREAKS   = [7, 30, 100];

/** Everything reached, keyed so the same achievement is never announced twice. */
function la_reached(array $m): array {
    $mid = (string)$m['memberId']; $first = trim(explode(' ', trim((string)$m['fullName']))[0] ?? '') ?: 'Your child';
    $out = [];
    $add = static function (string $key, string $title, string $body, string $level, string $page, bool $family = true) use (&$out) {
        $out[$key] = ['title' => $title, 'body' => $body, 'level' => $level, 'page' => $page, 'family' => $family];
    };
    // The ladders: attendance, streaks, lessons, full marks, awards, centre placings.
    if (function_exists('member_achievements_for')) {
        try {
            $a = member_achievements_for($m);
            foreach ($a['items'] as $it) {
                $big = in_array($it['kind'], ['award', 'place'], true);
                $add('ach:' . $it['kind'] . ':' . ($it['awardId'] ?? $it['t']), (string)$it['t'], (string)($it['s'] ?? ''), $big ? 'big' : 'milestone', 'growth');
            }
        } catch (\Throwable $e) {}
    }
    // Mastery tiers per course, and certificates.
    if (function_exists('lx_mastery') && function_exists('curriculum_member_units')) {
        try {
            $units = curriculum_member_units($m); $courses = [];
            foreach ($units as $b) { $c = (string)$b['unit']['course']; if ($c !== '') $courses[mb_strtolower($c)] = $c; }
            foreach ($courses as $c) {
                $st = lx_mastery($m, $units, $c); if (!$st || $st['tier'] < 2) continue;
                for ($t = 2; $t <= $st['tier']; $t++) {
                    $name = LX_TIERS[$t] ?? '';
                    $add('tier:' . mb_strtolower($c) . ':' . $t, $name . ' of ' . $c, $t === 6 ? 'The highest distinction in ' . $c . ': every lesson, and the Trial passed with every follow-up holding up.'
                        : 'A new mastery tier in ' . $c . ', earned from lessons completed and exams passed from memory.', $t >= 4 ? 'big' : 'milestone', 'learn');
                }
            }
        } catch (\Throwable $e) {}
    }
    foreach (db_all("SELECT docNo, data FROM documents WHERE kind = 'certificate' AND memberId = ? ORDER BY id DESC LIMIT 60", [$mid]) as $d) {
        $x = json_decode((string)$d['data'], true) ?: [];
        $t = function_exists('doc_club_title') ? doc_club_title($x) : (string)($x['course'] ?? 'A certificate');
        $add('cert:' . $d['docNo'], 'Certificate: ' . $t, 'Certificate ' . $d['docNo'] . ', issued by NGG.', 'big', 'records');
    }
    // Verified portfolio work: the member always; the family hears THAT it happened, never what, unless shared.
    foreach (db_all('SELECT entryId, title, course, visibility FROM learn_portfolio WHERE memberId = ? ORDER BY id DESC LIMIT 100', [$mid]) as $r) {
        $shared = in_array((string)$r['visibility'], ['family', 'public'], true);
        $add('pf:' . $r['entryId'], 'Verified work: ' . $r['title'], 'In ' . $r['course'] . '. It passed every check, or an instructor confirmed it — it is in the portfolio.', 'milestone', 'learn', $shared);
    }
    // The learning streak.
    if (function_exists('le_streak')) {
        $s = le_streak($mid);
        foreach (LA_STREAKS as $n) if ($s['best'] >= $n) $add('lstreak:' . $n, $n . ' days of learning in a row', 'Sundays never break it.', $n >= 30 ? 'big' : 'milestone', 'learn');
    }
    // The pet growing up.
    if (function_exists('pet_row') && ($p = pet_row($mid))) {
        $st = pet_state($mid);
        $order = ['hatchling' => 0, 'young' => 1, 'grown' => 2, 'elder' => 3];
        foreach (PET_STAGES as $k => $sg) if ($k >= 1 && $k <= ($order[$st['stage']] ?? 0)) {
            $add('pet:' . $sg['key'], 'Your pet grew: ' . $sg['name'], 'It unlocked ' . (PET_ITEMS[$sg['unlock']] ?? 'something new') . ' — earned by showing up on Saturdays.', 'milestone', 'learn');
        }
    }
    return $out;
}

/** The staff who should hear about this member's big moments: `club`, with the member's centre in scope. */
function la_staff_for(array $m): array {
    if (!function_exists('staff_with_cap')) return [];
    return staff_with_cap('club', [(string)$m['memberId']], static fn($r) => !function_exists('admin_centre_allowed') || admin_centre_allowed($r, (string)($m['centre'] ?? '')));
}

/**
 * Work out what is new and tell people. Returns the newly announced achievements (for the screen that caused
 * them). `$force` skips the throttle (a lesson just completed).
 */
function la_check(string $memberId, bool $force = false): array {
    $m = db_row('SELECT memberId, fullName, type, status, centre, cohort, displayId, track, courses, disciplines, division, joinDate, createdAt FROM members WHERE memberId = ? LIMIT 1', [$memberId]);
    if (!$m || !member_is_ngg($m)) return [];
    $now = time();
    $seen = db_row('SELECT stateValue FROM member_state WHERE memberId = ? AND stateKey = ?', [$memberId, LA_SEEN_KEY]);
    if (!$force && $seen && $now - (int)$seen['stateValue'] < LA_THROTTLE) return [];
    db_upsert('member_state', ['memberId' => $memberId, 'stateKey' => LA_SEEN_KEY, 'stateValue' => (string)$now, 'updatedAt' => now_iso()], ['memberId', 'stateKey'], ['stateValue' => (string)$now, 'updatedAt' => now_iso()]);
    $reached = la_reached($m);
    $row = db_row('SELECT stateValue FROM member_state WHERE memberId = ? AND stateKey = ?', [$memberId, LA_STATE_KEY]);
    $done = $row ? (json_decode((string)$row['stateValue'], true) ?: []) : null;
    $save = static fn(array $keys) => db_upsert('member_state', ['memberId' => $memberId, 'stateKey' => LA_STATE_KEY, 'stateValue' => json_encode(array_values(array_unique($keys))), 'updatedAt' => now_iso()],
        ['memberId', 'stateKey'], ['stateValue' => json_encode(array_values(array_unique($keys))), 'updatedAt' => now_iso()]);
    if ($done === null) { $save(array_keys($reached)); return []; }    // first look: the past is recorded, not announced
    $new = array_diff_key($reached, array_flip($done));
    if (!$new) return [];
    $first = trim(explode(' ', trim((string)$m['fullName']))[0] ?? '') ?: 'Your child';
    $guardians = db_all("SELECT g.guardianId FROM guardian_wards w JOIN guardians g ON g.guardianId = w.guardianId WHERE w.memberId = ? AND w.status = 'active' AND g.status = 'active'", [$memberId]);
    $staff = null; $out = [];
    foreach (array_slice($new, 0, 12, true) as $key => $a) {
        // The member.
        if (function_exists('push_notification')) {
            try { push_notification($memberId, ['kind' => 'achievement', 'title' => '🎉 ' . $a['title'], 'body' => $a['body'], 'linkPage' => $a['page'], 'groupKey' => 'ach:' . $key]); } catch (\Throwable $e) {}
        }
        // The family: in their inbox and on their phone.
        if ($a['family'] && function_exists('family_notice_add')) {
            foreach ($guardians as $g) {
                $t = $first . ': ' . $a['title'];
                if (family_notice_add((string)$g['guardianId'], 'achievement', $memberId . ':' . $key, $t, $a['body'], 'NGG') && function_exists('push_dispatch')) {
                    try { push_dispatch('g:' . $g['guardianId'], ['title' => $t, 'body' => $a['body'], 'url' => '/family', 'tag' => 'ach:' . $memberId . ':' . $key, 'kind' => 'certificate', 'surface' => 'family']); } catch (\Throwable $e) {}
                }
            }
        }
        // The centre's staff, for the big ones.
        if ($a['level'] === 'big' && function_exists('push_notification')) {
            $staff = $staff ?? la_staff_for($m);
            foreach ($staff as $s) {
                try { push_notification((string)$s['memberId'], ['kind' => 'progress', 'title' => (string)$m['fullName'] . ': ' . $a['title'], 'body' => $a['body'] . ' Worth a word on Saturday.',
                    'linkPage' => 'admin', 'url' => '/control/people/members/' . rawurlencode($memberId), 'groupKey' => 'ach-staff:' . $memberId . ':' . $key]); } catch (\Throwable $e) {}
            }
        }
        if (function_exists('event_emit')) event_emit('learn.achievement', ['memberId' => $memberId, 'key' => $key, 'title' => $a['title'], 'level' => $a['level']]);
        $out[] = ['key' => $key, 'title' => $a['title'], 'body' => $a['body'], 'level' => $a['level']];
    }
    $save(array_merge($done, array_keys($new)));
    return $out;
}
