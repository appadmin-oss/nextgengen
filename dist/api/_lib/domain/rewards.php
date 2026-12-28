<?php
declare(strict_types=1);

/**
 * NGG REWARDS — one XP for the whole portal, and what is built on it (docs/design/REWARDS.md).
 *
 * Before this, four systems counted XP and none knew about the others (portal missions, journal momentum, the
 * Labs, the Learn engine), so a child's "level" meant something different on every screen. Here every source
 * of real work feeds ONE ledger, and the streak, the rank, the leagues, the daily quests, the chests and the
 * session standings all read it.
 *
 *   xp_ledger      a member's XP per SOURCE per DAY, worked out again from the source's own records
 *                  (refKey "src:member:day"). No lesson, Lab or journal code has to remember to award XP, a
 *                  recount is always safe, and the first run is the backfill. Chests and quests write their own
 *                  rows (refKey "chest:<id>").
 *   streak         a day with any XP. Sundays never break it; a missed day is covered by a streak SHIELD (from
 *                  chests, at most two held) only when that saves a streak.
 *   rank           four kinds of proof, not an XP total: XP, active days in four weeks, areas worked in, and
 *                  proof of mastery (certificates, typing tests at 95%, Lab bosses). Kept once reached.
 *   leagues        weekly (Monday–Sunday, Lagos), groups of up to 30 of similar pace across NGG, eight tiers.
 *                  Shown by MEMBER ID only (owner, 28 Dec 2026), with the child's pet beside it.
 *   quests         three a day, chosen by rules from what the child can do today; all three open a chest.
 *   chests         give the pet an accessory, a streak shield, or bonus XP — never a currency.
 *   session        TONI, MEDI, DOMI, Summer (sessions table): the standings the end-of-session prizes go by.
 *
 * Kind by design: nothing is ever taken away. A rank is kept, a pet never suffers, a child who earned no XP is
 * not placed at the bottom of a league, and no message names another child.
 */

const RW_DAILY_GOAL = 40;
const RW_SHIELDS_MAX = 2;
const RW_LEAGUE_SIZE = 30;
const RW_SYNC_DAYS = 3;          // the routine recount: today and the two days before
const RW_BACKFILL_DAYS = 56;     // a member's first visit: eight weeks, so nobody starts at zero

/* Per source: the area it counts towards, and its daily cap (0 = the source's own). */
const RW_SOURCES = [
    'learn'   => ['area' => 'learn',   'cap' => 0],
    'labs'    => ['area' => 'labs',    'cap' => 60],
    'typing'  => ['area' => 'typing',  'cap' => 60],
    'tools'   => ['area' => 'learn',   'cap' => 20],
    'hour'    => ['area' => 'hour',    'cap' => 20],
    'journal' => ['area' => 'journal', 'cap' => 15],
    'club'    => ['area' => 'club',    'cap' => 20],
    'mission' => ['area' => 'club',    'cap' => 0],
    'chest'   => ['area' => '',        'cap' => 0],
];
const RW_AREAS = ['learn' => 'Learn', 'labs' => 'The Labs', 'typing' => 'Typing', 'hour' => 'Study hour', 'journal' => 'Journal', 'club' => 'The Club'];

const RW_TIERS = [1 => 'Spark', 2 => 'Ember', 3 => 'Flame', 4 => 'Blaze', 5 => 'Comet', 6 => 'Star', 7 => 'Nova', 8 => 'Zenith'];

/* name, XP, active days in the last 28, areas in the last 28, proofs of mastery */
const RW_RANKS = [
    ['Cadet',      0,     0,  0, 0],
    ['Explorer',   200,   4,  2, 0],
    ['Scholar',    800,   8,  3, 1],
    ['Achiever',   2000,  12, 3, 2],
    ['Pathfinder', 4000,  14, 4, 3],
    ['Luminary',   7000,  16, 4, 5],
    ['Vanguard',   12000, 18, 5, 8],
    ['Genius',     20000, 20, 5, 12],
];

/* The pet's reward accessories, drawn by the pet rig at its head (pet-motion.jsx). The crown is the rank of
   Genius's, never a chest's. */
const RW_ITEMS = ['cap' => 'Graduation cap', 'shades' => 'Sunglasses', 'headphones' => 'Headphones', 'flower' => 'Hibiscus flower',
                  'bowtie' => 'Bow tie', 'crown' => 'Crown'];
const RW_CHEST_ITEMS = ['cap', 'shades', 'headphones', 'flower', 'bowtie'];

const RW_STREAK_MILESTONES = [7, 30, 100, 365];

/* ══ Days ═══════════════════════════════════════════════════════════════ */

function rw_today(): string { return gmdate('Y-m-d', time() + 3600); }                                    // Lagos
function rw_day_of(string $iso): string { $t = strtotime($iso . (preg_match('/(Z|[+-]\d\d:?\d\d)$/', $iso) ? '' : ' UTC')); return $t ? gmdate('Y-m-d', $t + 3600) : ''; }
function rw_add_days(string $d, int $n): string { return gmdate('Y-m-d', (int)strtotime($d . 'T12:00:00Z') + $n * 86400); }
function rw_dow(string $d): int { return (int)gmdate('w', (int)strtotime($d . 'T12:00:00Z')); }           // 0 = Sunday
function rw_week_start(string $d): string { return rw_add_days($d, -((rw_dow($d) + 6) % 7)); }            // Monday

/* ══ The ledger ═════════════════════════════════════════════════════════ */

/**
 * Recount the ledger from the sources for the last $days days — for one member, or everyone. Each (member,
 * source, day) row is set to what the source's records say now, including back to 0 when they say nothing.
 */
function rw_sync(?string $mid = null, int $days = RW_SYNC_DAYS): int {
    $from = rw_add_days(rw_today(), -($days - 1));
    $fromIso = gmdate('Y-m-d\TH:i:s\Z', (int)strtotime($from . 'T00:00:00Z') - 3600);
    $mw = $mid !== null ? ' AND memberId = ?' : '';
    $mp = $mid !== null ? [$mid] : [];
    $got = [];   // source => [mid => [day => xp]]
    $add = static function (string $src, string $m, string $day, int $xp) use (&$got, $from) {
        if ($m === '' || $day === '' || $day < $from || $xp <= 0) return;
        $got[$src][$m][$day] = ($got[$src][$m][$day] ?? 0) + $xp;
    };
    $q = static function (string $sql, array $params) { try { return db_all($sql, $params); } catch (Throwable $e) { return []; } };

    foreach ($q("SELECT memberId, day, xp FROM learn_days WHERE day >= ?$mw", array_merge([$from], $mp)) as $r) $add('learn', (string)$r['memberId'], (string)$r['day'], (int)$r['xp']);
    foreach ($q("SELECT memberId, mode, finishedAt FROM mlab_sessions WHERE finishedAt >= ? AND mode <> 'chest'$mw", array_merge([$fromIso], $mp)) as $r)
        $add('labs', (string)$r['memberId'], rw_day_of((string)$r['finishedAt']), (string)$r['mode'] === 'exam' ? 30 : 10);
    foreach ($q("SELECT memberId, tool, label, accuracy, day FROM study_sessions WHERE day >= ?$mw", array_merge([$from], $mp)) as $r) {
        if ((string)$r['tool'] === 'typing') {
            $test = strpos((string)$r['label'], 'test:') === 0;
            $add('typing', (string)$r['memberId'], (string)$r['day'], $test ? 15 : ((int)$r['accuracy'] >= 90 ? 10 : 5));
        } else $add('tools', (string)$r['memberId'], (string)$r['day'], 5);
    }
    foreach ($q("SELECT memberId, slotDate, status FROM study_hours_log WHERE slotDate >= ? AND status IN ('done','partial')$mw", array_merge([$from], $mp)) as $r)
        $add('hour', (string)$r['memberId'], (string)$r['slotDate'], (string)$r['status'] === 'done' ? 20 : 10);
    foreach ($q("SELECT memberId, createdAt FROM journal WHERE createdAt >= ?$mw", array_merge([$fromIso], $mp)) as $r)
        $add('journal', (string)$r['memberId'], rw_day_of((string)$r['createdAt']), 15);
    foreach ($q('SELECT studentId AS memberId, date FROM attendance WHERE date >= ?' . ($mid !== null ? ' AND studentId = ?' : ''), array_merge([$from], $mp)) as $r)
        $add('club', (string)$r['memberId'], (string)$r['date'], 20);
    foreach ($q("SELECT memberId, verifiedAt, xpAwarded FROM member_progress WHERE verifiedAt >= ? AND xpAwarded > 0$mw", array_merge([$fromIso], $mp)) as $r)
        $add('mission', (string)$r['memberId'], rw_day_of((string)$r['verifiedAt']), (int)$r['xpAwarded']);

    // What the ledger holds now for the window, so a day the sources no longer show goes back to 0.
    $have = [];
    foreach (db_all("SELECT refKey, xp FROM xp_ledger WHERE day >= ? AND source <> 'chest'$mw", array_merge([$from], $mp)) as $r) $have[(string)$r['refKey']] = (int)$r['xp'];
    $n = 0; $now = now_iso();
    foreach ($got as $src => $byMember) {
        $cap = (int)RW_SOURCES[$src]['cap'];
        foreach ($byMember as $m => $byDay) foreach ($byDay as $day => $xp) {
            $xp = $cap > 0 ? min($cap, $xp) : $xp;
            $ref = $src . ':' . $m . ':' . $day;
            if (($have[$ref] ?? null) !== $xp) {
                db_upsert('xp_ledger', ['refKey' => $ref, 'memberId' => $m, 'source' => $src, 'day' => $day, 'xp' => $xp, 'updatedAt' => $now], ['refKey'], ['xp' => $xp, 'updatedAt' => $now]);
                $n++;
            }
            unset($have[$ref]);
        }
    }
    foreach ($have as $ref => $xp) if ($xp !== 0) { db_exec('UPDATE xp_ledger SET xp = 0, updatedAt = ? WHERE refKey = ?', [$now, $ref]); $n++; }
    return $n;
}

/** XP by day for a member from $from (inclusive). */
function rw_days(string $mid, string $from = '0000-00-00'): array {
    $out = [];
    foreach (db_all('SELECT day, SUM(xp) x FROM xp_ledger WHERE memberId = ? AND day >= ? GROUP BY day', [$mid, $from]) as $r) if ((int)$r['x'] > 0) $out[(string)$r['day']] = (int)$r['x'];
    return $out;
}

function rw_total(string $mid): int { return (int)(db_row('SELECT COALESCE(SUM(xp),0) x FROM xp_ledger WHERE memberId = ?', [$mid])['x'] ?? 0); }

/** Today's XP per source. */
function rw_today_by_source(string $mid): array {
    $out = [];
    foreach (db_all('SELECT source, SUM(xp) x FROM xp_ledger WHERE memberId = ? AND day = ? GROUP BY source', [$mid, rw_today()]) as $r) $out[(string)$r['source']] = (int)$r['x'];
    return $out;
}

/* ══ State ══════════════════════════════════════════════════════════════ */

function rw_state(string $mid): array {
    $r = db_row('SELECT * FROM reward_state WHERE memberId = ?', [$mid]);
    if ($r) return $r;
    try {
        db_insert('reward_state', ['memberId' => $mid, 'rankNo' => 0, 'rankAt' => '', 'shields' => 0, 'shieldDays' => '[]', 'tier' => 1, 'items' => '[]',
            'wear' => '', 'hidden' => 0, 'seen' => '{}', 'updatedAt' => now_iso()]);
    } catch (Throwable $e) { /* a parallel request made it */ }
    return db_row('SELECT * FROM reward_state WHERE memberId = ?', [$mid]) ?: [];
}

function rw_state_set(string $mid, array $data): void { db_update('reward_state', $data + ['updatedAt' => now_iso()], ['memberId' => $mid]); }
function rw_json(array $st, string $k, $default = []) { $v = json_decode((string)($st[$k] ?? ''), true); return is_array($v) ? $v : $default; }

/* ══ Streak ═════════════════════════════════════════════════════════════ */

/**
 * The streak. Walks the days: a day with XP adds one; a Sunday, or a day a shield covered, keeps it; any other
 * missed day breaks it. Today without XP yet does not break it. A shield is spent automatically, and only when
 * the gap it covers is all that stands between the child and their streak.
 */
function rw_streak(string $mid, ?array $st = null): array {
    $st = $st ?? rw_state($mid);
    $today = rw_today();
    $days = rw_days($mid, rw_add_days($today, -400));
    $covered = array_flip(rw_json($st, 'shieldDays'));
    $shields = (int)($st['shields'] ?? 0);
    // The most recent gap in the last week (missed days that are not Sundays or already covered), whether it ended
    // yesterday or the child has since come back: spend shields on it only if that joins it to an earlier active day.
    if ($shields > 0 && $days) {
        $gap = []; $d = rw_add_days($today, -1); $saw = false; $lim = rw_add_days($today, -8);
        for (; $d >= $lim; $d = rw_add_days($d, -1)) {
            $off = rw_dow($d) === 0 || isset($covered[$d]);
            if (isset($days[$d]) || $off) { if ($gap && isset($days[$d])) { $saw = true; break; } continue; }
            $gap[] = $d;
        }
        if ($saw && $gap && count($gap) <= $shields) {
            foreach ($gap as $g) $covered[$g] = true;
            $shields -= count($gap);
            rw_state_set($mid, ['shields' => $shields, 'shieldDays' => json_encode(array_slice(array_keys($covered), -60))]);
        }
    }
    $run = 0; $best = 0;
    if ($days) {
        ksort($days);
        $d = (string)array_key_first($days); $end = rw_add_days($today, -1);
        for (; $d <= $end; $d = rw_add_days($d, 1)) {
            if (isset($days[$d])) { $run++; $best = max($best, $run); }
            elseif (rw_dow($d) !== 0 && !isset($covered[$d])) $run = 0;
        }
    }
    $todayDone = isset($days[$today]);
    $cur = $run + ($todayDone ? 1 : 0);
    return ['current' => $cur, 'best' => max($best, $cur), 'todayDone' => $todayDone, 'shields' => $shields, 'shieldsMax' => RW_SHIELDS_MAX,
            'atRisk' => !$todayDone && $run > 0 && rw_dow($today) !== 0];
}

/* ══ Rank ═══════════════════════════════════════════════════════════════ */

/** The four kinds of proof a rank asks for. */
function rw_rank_facts(string $mid): array {
    $today = rw_today(); $from = rw_add_days($today, -27);
    $active = (int)(db_row('SELECT COUNT(DISTINCT day) n FROM xp_ledger WHERE memberId = ? AND day >= ? AND xp > 0', [$mid, $from])['n'] ?? 0);
    $areas = [];
    foreach (db_all('SELECT DISTINCT source FROM xp_ledger WHERE memberId = ? AND day >= ? AND xp > 0', [$mid, $from]) as $r) {
        $a = RW_SOURCES[(string)$r['source']]['area'] ?? '';
        if ($a !== '') $areas[$a] = true;
    }
    return ['xp' => rw_total($mid), 'days' => $active, 'areas' => count($areas), 'areaKeys' => array_keys($areas), 'proofs' => rw_proofs($mid)];
}

/** Proofs of mastery: certificates issued, typing tests at 95% or better (one a day), Lab bosses beaten. */
function rw_proofs(string $mid): int {
    $n = 0;
    try { $n += (int)(db_row("SELECT COUNT(*) n FROM documents WHERE memberId = ? AND kind = 'certificate' AND status = 'issued'", [$mid])['n'] ?? 0); } catch (Throwable $e) {}
    try { $n += (int)(db_row("SELECT COUNT(DISTINCT day) n FROM study_sessions WHERE memberId = ? AND tool = 'typing' AND label LIKE 'test:%' AND accuracy >= 95", [$mid])['n'] ?? 0); } catch (Throwable $e) {}
    try {
        foreach (db_all('SELECT bosses FROM mlab_track WHERE memberId = ?', [$mid]) as $r) {
            $b = json_decode((string)$r['bosses'], true);
            if (is_array($b)) $n += count(array_filter($b));
        }
    } catch (Throwable $e) {}
    return $n;
}

function rw_rank_meets(array $f, int $i): bool {
    [, $xp, $days, $areas, $proofs] = RW_RANKS[$i];
    return $f['xp'] >= $xp && $f['days'] >= $days && $f['areas'] >= $areas && $f['proofs'] >= $proofs;
}

/** The rank reached (kept once reached) and what the next one still needs. Reaching a rank opens a chest. */
function rw_rank(string $mid, ?array $st = null): array {
    $st = $st ?? rw_state($mid);
    $f = rw_rank_facts($mid);
    $held = (int)($st['rankNo'] ?? 0);
    $now = $held;
    for ($i = count(RW_RANKS) - 1; $i > $held; $i--) if (rw_rank_meets($f, $i)) { $now = $i; break; }
    if ($now > $held) {
        rw_state_set($mid, ['rankNo' => $now, 'rankAt' => now_iso()]);
        for ($i = $held + 1; $i <= $now; $i++) rw_chest_give($mid, 'rank:' . $mid . ':' . $i, 'rank', 'You became ' . RW_RANKS[$i][0]);
        if ($now === count(RW_RANKS) - 1) rw_item_give($mid, 'crown');
    }
    $next = null;
    if ($now < count(RW_RANKS) - 1) {
        [$nm, $xp, $days, $areas, $proofs] = RW_RANKS[$now + 1];
        $need = [['key' => 'xp', 'label' => 'XP', 'have' => $f['xp'], 'need' => $xp],
                 ['key' => 'days', 'label' => 'active days in the last four weeks', 'have' => $f['days'], 'need' => $days],
                 ['key' => 'areas', 'label' => 'areas worked in (four weeks)', 'have' => $f['areas'], 'need' => $areas]];
        if ($proofs > 0) $need[] = ['key' => 'proofs', 'label' => 'proofs of mastery', 'have' => $f['proofs'], 'need' => $proofs];
        foreach ($need as &$q) { $q['ok'] = $q['have'] >= $q['need']; $q['left'] = max(0, $q['need'] - $q['have']); } unset($q);
        $done = count(array_filter($need, static fn($q) => $q['ok']));
        $next = ['no' => $now + 1, 'name' => $nm, 'needs' => $need, 'done' => $done, 'of' => count($need)];
    }
    return ['no' => $now, 'name' => RW_RANKS[$now][0], 'of' => count(RW_RANKS), 'next' => $next, 'facts' => $f,
            'areaNames' => array_values(array_map(static fn($k) => RW_AREAS[$k], $f['areaKeys']))];
}

/* ══ Chests and items ═══════════════════════════════════════════════════ */

function rw_chest_give(string $mid, string $refKey, string $kind, string $label): void {
    if (db_row('SELECT id FROM reward_chests WHERE refKey = ?', [$refKey])) return;
    try { db_insert('reward_chests', ['refKey' => $refKey, 'memberId' => $mid, 'kind' => $kind, 'label' => mb_substr($label, 0, 120), 'prize' => '', 'openedAt' => '', 'createdAt' => now_iso()]); }
    catch (Throwable $e) { /* given by a parallel request */ }
}

function rw_item_give(string $mid, string $item): bool {
    $st = rw_state($mid);
    $items = rw_json($st, 'items');
    if (!isset(RW_ITEMS[$item]) || in_array($item, $items, true)) return false;
    $items[] = $item;
    rw_state_set($mid, ['items' => json_encode(array_values($items))]);
    return true;
}

function rw_chests_waiting(string $mid): array {
    return array_map(static fn($r) => ['id' => (int)$r['id'], 'kind' => (string)$r['kind'], 'label' => (string)$r['label']],
        db_all("SELECT id, kind, label FROM reward_chests WHERE memberId = ? AND openedAt = '' ORDER BY id", [$mid]));
}

/**
 * What a chest holds is decided by its own key, not by when it is opened, so opening it twice, or on two
 * devices, gives the same thing once: an accessory the pet does not have (about half the time), a streak shield
 * when the child holds fewer than two, otherwise 15–30 XP.
 */
function rw_chest_prize(string $mid, array $chest, array $st): array {
    $seed = (int)sprintf('%u', crc32((string)$chest['refKey']));
    $r = $seed % 100;
    $left = array_values(array_diff(RW_CHEST_ITEMS, rw_json($st, 'items')));
    if ($left && $r < 50) { $k = $left[$seed % count($left)]; return ['type' => 'item', 'item' => $k, 'name' => RW_ITEMS[$k]]; }
    if ((int)$st['shields'] < RW_SHIELDS_MAX && $r < 75) return ['type' => 'shield', 'name' => 'Streak shield'];
    $xp = 15 + ($seed % 4) * 5;
    return ['type' => 'xp', 'xp' => $xp, 'name' => $xp . ' XP'];
}

/* ══ Leagues ════════════════════════════════════════════════════════════ */

function rw_week_xp(string $mid, string $week): int {
    return (int)(db_row('SELECT COALESCE(SUM(xp),0) x FROM xp_ledger WHERE memberId = ? AND day >= ? AND day <= ?', [$mid, $week, rw_add_days($week, 6)])['x'] ?? 0);
}

/** Close every week that has ended: places, who moves up or down, a chest for the top three. */
function rw_league_close(): int {
    $week = rw_week_start(rw_today()); $n = 0;
    $open = db_all("SELECT DISTINCT weekStart, tier, groupNo FROM league_members WHERE weekStart < ? AND closedAt = ''", [$week]);
    foreach ($open as $g) {
        $ws = (string)$g['weekStart']; $tier = (int)$g['tier']; $gno = (int)$g['groupNo'];
        $rows = db_all("SELECT lm.memberId, lm.joinedAt, COALESCE(SUM(l.xp),0) x FROM league_members lm
                        LEFT JOIN xp_ledger l ON l.memberId = lm.memberId AND l.day >= ? AND l.day <= ?
                        WHERE lm.weekStart = ? AND lm.tier = ? AND lm.groupNo = ? GROUP BY lm.memberId, lm.joinedAt",
                       [$ws, rw_add_days($ws, 6), $ws, $tier, $gno]);
        usort($rows, static fn($a, $b) => [(int)$b['x'], (string)$a['joinedAt']] <=> [(int)$a['x'], (string)$b['joinedAt']]);
        [$up, $down] = rw_league_moves(count($rows), $tier);
        $size = count($rows);
        foreach ($rows as $i => $r) {
            $place = $i + 1; $x = (int)$r['x'];
            $out = ($place <= $up && $x > 0) ? 'up' : (($place > $size - $down) ? 'down' : 'stay');
            if ($size < 3 && $tier < 8 && $x >= 150) $out = 'up';           // a small group: an active week moves up
            db_update('league_members', ['xp' => $x, 'place' => $place, 'outcome' => $out, 'closedAt' => now_iso()], ['weekStart' => $ws, 'memberId' => (string)$r['memberId']]);
            if ($out !== 'stay') { $st = rw_state((string)$r['memberId']); rw_state_set((string)$r['memberId'], ['tier' => max(1, min(8, (int)$st['tier'] + ($out === 'up' ? 1 : -1)))]); }
            if ($place <= 3 && $size >= 3 && $x > 0) rw_chest_give((string)$r['memberId'], 'league:' . $ws . ':' . $r['memberId'], 'league', 'Top three in ' . RW_TIERS[$tier]);
            $n++;
        }
    }
    return $n;
}

/** How many move up and down in a group of $n at $tier. The top league has nowhere up; the first, nowhere down. */
function rw_league_moves(int $n, int $tier): array {
    $up = ($tier < 8 && $n >= 3) ? min(7, max(1, intdiv($n, 4))) : 0;
    $down = ($tier > 1 && $n >= 8) ? min(5, intdiv($n, 6)) : 0;
    return [$up, $down];
}

/** Place a member in this week's league once they have earned XP this week — in a group of similar pace. */
function rw_league_join(string $mid, array $st): ?array {
    $week = rw_week_start(rw_today());
    $row = db_row('SELECT * FROM league_members WHERE weekStart = ? AND memberId = ?', [$week, $mid]);
    if ($row) return $row;
    if ((int)($st['hidden'] ?? 0) === 1 || rw_week_xp($mid, $week) <= 0) return null;
    $tier = max(1, min(8, (int)$st['tier']));
    $pace = rw_week_xp($mid, rw_add_days($week, -7));
    $best = null; $max = 0;
    foreach (db_all('SELECT groupNo, COUNT(*) n, AVG(pace) p FROM league_members WHERE weekStart = ? AND tier = ? GROUP BY groupNo', [$week, $tier]) as $g) {
        $max = max($max, (int)$g['groupNo']);
        if ((int)$g['n'] >= RW_LEAGUE_SIZE) continue;
        $d = abs((float)$g['p'] - $pace);
        if ($best === null || $d < $best[1]) $best = [(int)$g['groupNo'], $d];
    }
    $gno = $best ? $best[0] : $max + 1;
    try { db_insert('league_members', ['weekStart' => $week, 'memberId' => $mid, 'tier' => $tier, 'groupNo' => $gno, 'pace' => $pace, 'xp' => 0, 'place' => 0, 'outcome' => '', 'joinedAt' => now_iso(), 'closedAt' => '']); }
    catch (Throwable $e) { /* joined by a parallel request */ }
    return db_row('SELECT * FROM league_members WHERE weekStart = ? AND memberId = ?', [$week, $mid]) ?: null;
}

/** What other children see of a member: the printed ID, or a masked one before it is minted. Never a name. */
function rw_public_label(array $m): string {
    $d = trim((string)($m['displayId'] ?? ''));
    if ($d !== '') return $d;
    $id = preg_replace('/[^A-Za-z0-9]/', '', (string)$m['memberId']);
    return 'NGG-••' . strtoupper(substr($id, -2));
}

/** This week's board for the member's group. */
function rw_league_board(string $mid, ?array $row): ?array {
    if (!$row) return null;
    $ws = (string)$row['weekStart']; $tier = (int)$row['tier'];
    $rows = db_all("SELECT lm.memberId, lm.joinedAt, m.displayId, p.species, rs.wear, COALESCE(SUM(l.xp),0) x
                    FROM league_members lm
                    JOIN members m ON m.memberId = lm.memberId
                    LEFT JOIN member_pets p ON p.memberId = lm.memberId
                    LEFT JOIN reward_state rs ON rs.memberId = lm.memberId
                    LEFT JOIN xp_ledger l ON l.memberId = lm.memberId AND l.day >= ? AND l.day <= ?
                    WHERE lm.weekStart = ? AND lm.tier = ? AND lm.groupNo = ?
                    GROUP BY lm.memberId, lm.joinedAt, m.displayId, p.species, rs.wear",
                   [$ws, rw_add_days($ws, 6), $ws, $tier, (int)$row['groupNo']]);
    usort($rows, static fn($a, $b) => [(int)$b['x'], (string)$a['joinedAt']] <=> [(int)$a['x'], (string)$b['joinedAt']]);
    [$up, $down] = rw_league_moves(count($rows), $tier);
    $n = count($rows); $me = 0; $out = [];
    foreach ($rows as $i => $r) {
        $you = (string)$r['memberId'] === $mid;
        if ($you) $me = $i + 1;
        $out[] = ['place' => $i + 1, 'label' => $you ? 'You' : rw_public_label($r), 'you' => $you, 'xp' => (int)$r['x'],
                  'species' => (string)($r['species'] ?? ''), 'wear' => (string)($r['wear'] ?? ''),
                  'zone' => $i < $up ? 'up' : ($i >= $n - $down ? 'down' : '')];
    }
    $mine = (int)($out[$me - 1]['xp'] ?? 0);
    $ahead = $me > 1 ? (int)$out[$me - 2]['xp'] - $mine + 1 : 0;
    return ['tier' => $tier, 'tierName' => RW_TIERS[$tier], 'tiers' => array_values(RW_TIERS), 'weekStart' => $ws, 'weekEnds' => rw_add_days($ws, 6),
            'daysLeft' => (int)round(((int)strtotime(rw_add_days($ws, 7) . 'T00:00:00Z') - (int)strtotime(rw_today() . 'T00:00:00Z')) / 86400),
            'up' => $up, 'down' => $down, 'size' => $n, 'place' => $me, 'xp' => $mine, 'toPassNext' => max(0, $ahead), 'rows' => $out];
}

/** The member's last finished week, for the results screen. */
function rw_league_last(string $mid): ?array {
    $r = db_row("SELECT weekStart, tier, place, outcome, xp FROM league_members WHERE memberId = ? AND closedAt <> '' ORDER BY weekStart DESC LIMIT 1", [$mid]);
    if (!$r) return null;
    $t = (int)$r['tier'];
    $to = $r['outcome'] === 'up' ? min(8, $t + 1) : ($r['outcome'] === 'down' ? max(1, $t - 1) : $t);
    return ['weekStart' => (string)$r['weekStart'], 'tierName' => RW_TIERS[$t], 'place' => (int)$r['place'], 'outcome' => (string)$r['outcome'], 'xp' => (int)$r['xp'], 'nowIn' => RW_TIERS[$to]];
}

/* ══ Daily quests ═══════════════════════════════════════════════════════ */

/** The pool, and which apply today. Each: key, what it asks, the target, and how progress is read. */
function rw_quest_pool(string $mid, string $day): array {
    $dow = rw_dow($day);
    $hourToday = false;
    try { $hourToday = (bool)db_row("SELECT id FROM study_hours_log WHERE memberId = ? AND slotDate = ? AND status <> 'excused'", [$mid, $day]); } catch (Throwable $e) {}
    $saturday = $dow === 6;
    $pool = [
        'learn'   => ['t' => 'Finish a Learn lesson', 'need' => 1, 'src' => ['learn']],
        'labs'    => ['t' => 'Practise in a Lab', 'need' => 1, 'src' => ['labs']],
        'typing'  => ['t' => 'Type a lesson at 90% or better', 'need' => 10, 'src' => ['typing'], 'unit' => 'xp'],
        'journal' => ['t' => 'Write in your journal', 'need' => 1, 'src' => ['journal']],
        'areas2'  => ['t' => 'Work in two different areas', 'need' => 2, 'src' => [], 'areas' => true],
    ];
    if ($hourToday) $pool['hour'] = ['t' => 'Keep today\'s study hour', 'need' => 1, 'src' => ['hour']];
    if ($saturday) $pool['club'] = ['t' => 'Check in at the Club', 'need' => 1, 'src' => ['club']];
    $xpq = ($dow === 0 || $dow === 6) ? ['k' => 'xp60', 't' => 'Earn 60 XP today', 'need' => 60] : ['k' => 'xp30', 't' => 'Earn 30 XP today', 'need' => 30];
    return [$xpq, $pool, $hourToday, $saturday];
}

/**
 * Today's three quests: an XP quest, then two chosen by rules — today's study hour and (on a Saturday) the Club
 * come first, because they are what the day is for; the rest by a shuffle seeded on the member and the day, so
 * the three do not change on a refresh. Finishing all three gives a chest.
 */
function rw_quests(string $mid): array {
    $day = rw_today();
    [$xpq, $pool, $hourToday, $saturday] = rw_quest_pool($mid, $day);
    $keys = array_keys($pool);
    $first = array_values(array_filter(['hour', 'club'], static fn($k) => isset($pool[$k])));
    $rest = array_values(array_diff($keys, $first));
    $seed = (int)sprintf('%u', crc32($mid . '|' . $day));
    usort($rest, static fn($a, $b) => crc32($seed . $a) <=> crc32($seed . $b));
    $pick = array_slice(array_merge($first, $rest), 0, 2);
    $by = rw_today_by_source($mid);
    $total = array_sum($by);
    $areas = [];
    foreach ($by as $src => $x) if ($x > 0 && (RW_SOURCES[$src]['area'] ?? '') !== '') $areas[RW_SOURCES[$src]['area']] = true;
    $out = [['key' => $xpq['k'], 'title' => $xpq['t'], 'have' => min($total, $xpq['need']), 'need' => $xpq['need']]];
    foreach ($pick as $k) {
        $q = $pool[$k];
        if (!empty($q['areas'])) $have = count($areas);
        else { $x = 0; foreach ($q['src'] as $s) $x += (int)($by[$s] ?? 0); $have = ($q['unit'] ?? '') === 'xp' ? $x : ($x > 0 ? 1 : 0); }
        $out[] = ['key' => $k, 'title' => $q['t'], 'have' => min($have, $q['need']), 'need' => $q['need']];
    }
    $done = 0;
    foreach ($out as &$q) {
        $q['done'] = $q['have'] >= $q['need'];
        if ($q['done']) {
            $done++;
            if (!db_row('SELECT id FROM reward_quests WHERE memberId = ? AND day = ? AND questKey = ?', [$mid, $day, $q['key']])) {
                try { db_insert('reward_quests', ['memberId' => $mid, 'day' => $day, 'questKey' => $q['key'], 'doneAt' => now_iso()]); } catch (Throwable $e) {}
            }
        }
    } unset($q);
    if ($done === count($out)) rw_chest_give($mid, 'quests:' . $mid . ':' . $day, 'quests', 'Today\'s three quests');
    return ['day' => $day, 'items' => $out, 'done' => $done, 'of' => count($out)];
}

/* ══ Achievements, with levels ══════════════════════════════════════════ */

/* key => [name, what one level means, icon, family, thresholds] */
const RW_ACHIEVEMENTS = [
    'streak'   => ['On fire',        'days in a row',                 'flame',          'habit', [3, 7, 14, 30, 50, 100, 200, 365]],
    'xp'       => ['Scholar',        'XP',                            'lightning',      'effort', [100, 500, 1000, 2500, 5000, 10000, 25000]],
    'club'     => ['Present',        'days at the Club',              'map-pin',        'club', [10, 25, 50, 100, 200]],
    'early'    => ['Early bird',     'Saturdays on time in a row',    'sun-horizon',    'club', [4, 8, 12, 24]],
    'lessons'  => ['Learner',        'lessons finished',              'book-open',      'learn', [5, 10, 25, 50, 100, 250]],
    'perfect'  => ['Sharpshooter',   'perfect lessons and drills',    'target',         'learn', [1, 5, 10, 25, 50]],
    'labs'     => ['Lab regular',    'days of Lab practice',          'flask',          'learn', [3, 10, 25, 50, 100]],
    'typist'   => ['Typist',         'words a minute at 95%',         'keyboard',       'skill', [20, 30, 40, 50, 60]],
    'ahead'    => ['Ahead of school', 'study hours kept',             'graduation-cap', 'skill', [5, 15, 30, 60, 100]],
    'reflect'  => ['Reflector',      'days in the journal',           'notebook',       'habit', [5, 15, 30, 60, 100]],
    'quests'   => ['Quester',        'daily quests done',             'flag-banner',    'effort', [10, 50, 100, 250, 500]],
    'champion' => ['Champion',       'weeks in a league\'s top three', 'trophy',        'league', [1, 3, 10, 25]],
    'climber'  => ['Climber',        'promotions to a higher league', 'trend-up',       'league', [1, 3, 5, 7]],
];

function rw_achievement_facts(string $mid, array $streak): array {
    $one = static function (string $sql, array $p): int { try { return (int)(db_row($sql, $p)['n'] ?? 0); } catch (Throwable $e) { return 0; } };
    $early = 0;
    if (function_exists('ach_attendance')) {
        $m = db_row('SELECT * FROM members WHERE memberId = ?', [$mid]);
        if ($m) { try { $early = (int)(ach_attendance($m)['bestOnTimeStreak'] ?? 0); } catch (Throwable $e) {} }
    }
    $lessons = $one("SELECT COUNT(*) n FROM curriculum_progress WHERE memberId = ? AND status = 'completed'", [$mid])
             + $one("SELECT COUNT(DISTINCT unitId) n FROM learn_attempts WHERE memberId = ? AND finishedAt <> ''", [$mid]);
    $perfect = $one('SELECT COUNT(*) n FROM curriculum_progress WHERE memberId = ? AND bestPct >= 100 AND attempts > 0', [$mid])
             + $one("SELECT COUNT(*) n FROM study_sessions WHERE memberId = ? AND tool = 'typing' AND accuracy >= 100", [$mid])
             + $one("SELECT COUNT(*) n FROM learn_attempts WHERE memberId = ? AND finishedAt <> '' AND exitPct >= 100", [$mid]);
    $typist = $one("SELECT MAX(wpm) n FROM study_sessions WHERE memberId = ? AND tool = 'typing' AND accuracy >= 95 AND (label LIKE 'test:%' OR label LIKE 'course:real-%')", [$mid]);
    return [
        'streak' => (int)$streak['best'], 'xp' => rw_total($mid),
        'club' => $one('SELECT COUNT(DISTINCT date) n FROM attendance WHERE studentId = ?', [$mid]),
        'early' => $early, 'lessons' => $lessons, 'perfect' => $perfect,
        'labs' => $one("SELECT COUNT(*) n FROM xp_ledger WHERE memberId = ? AND source = 'labs' AND xp > 0", [$mid]),
        'typist' => $typist,
        'ahead' => $one("SELECT COUNT(*) n FROM xp_ledger WHERE memberId = ? AND source = 'hour' AND xp > 0", [$mid]),
        'reflect' => $one("SELECT COUNT(*) n FROM xp_ledger WHERE memberId = ? AND source = 'journal' AND xp > 0", [$mid]),
        'quests' => $one('SELECT COUNT(*) n FROM reward_quests WHERE memberId = ?', [$mid]),
        'champion' => $one("SELECT COUNT(*) n FROM league_members WHERE memberId = ? AND closedAt <> '' AND place BETWEEN 1 AND 3 AND xp > 0", [$mid]),
        'climber' => $one("SELECT COUNT(*) n FROM league_members WHERE memberId = ? AND outcome = 'up'", [$mid]),
    ];
}

/** Every achievement with its level (0 = not yet), the next step, and progress towards it. */
function rw_achievements(string $mid, array $streak): array {
    $f = rw_achievement_facts($mid, $streak);
    $out = [];
    foreach (RW_ACHIEVEMENTS as $k => [$name, $what, $icon, $family, $steps]) {
        $v = (int)($f[$k] ?? 0); $lvl = 0;
        foreach ($steps as $i => $t) if ($v >= $t) $lvl = $i + 1;
        $next = $steps[$lvl] ?? null; $prev = $lvl > 0 ? $steps[$lvl - 1] : 0;
        $out[] = ['key' => $k, 'name' => $name, 'what' => $what, 'icon' => $icon, 'family' => $family, 'level' => $lvl, 'levels' => count($steps),
                  'value' => $v, 'next' => $next, 'steps' => $steps, 'pct' => $next ? (int)floor(100 * max(0, $v - $prev) / max(1, $next - $prev)) : 100,
                  'max' => $next === null];
    }
    return $out;
}

/* ══ Session standings ══════════════════════════════════════════════════ */

/** The session the standings are for: the one running, or else the last one that ended. */
function rw_session_pick(): ?array {
    if (!function_exists('session_current')) return null;
    $c = session_current();
    if (!empty($c['current'])) return $c['current'];
    $today = rw_today(); $last = null;
    foreach ($c['all'] ?? [] as $s) if ((string)$s['endDate'] < $today && ($last === null || (string)$s['endDate'] > (string)$last['endDate'])) $last = $s;
    return $last;
}

/**
 * The standings for a session: XP earned in it, ties broken by active days. The top ten across NGG and the top
 * three per centre. Members see IDs; staff see names, because staff give the prizes.
 */
function rw_session_standings(?string $viewer, bool $staff): array {
    $s = rw_session_pick();
    if (!$s) return ['session' => null, 'top' => [], 'centres' => [], 'me' => null];
    $from = iso_date($s['startDate'] ?? ''); $to = iso_date($s['endDate'] ?? '');
    $rows = db_all("SELECT l.memberId, m.fullName, m.displayId, m.centre, m.type, SUM(l.xp) x, COUNT(DISTINCT l.day) d
                    FROM xp_ledger l JOIN members m ON m.memberId = l.memberId
                    WHERE l.day >= ? AND l.day <= ? AND l.xp > 0
                    GROUP BY l.memberId, m.fullName, m.displayId, m.centre, m.type", [$from, $to]);
    $rows = array_values(array_filter($rows, static fn($r) => member_is_ngg($r)));
    usort($rows, static fn($a, $b) => [(int)$b['x'], (int)$b['d']] <=> [(int)$a['x'], (int)$a['d']]);
    $show = static function (array $r, int $place) use ($viewer, $staff) {
        $o = ['place' => $place, 'xp' => (int)$r['x'], 'days' => (int)$r['d'], 'you' => (string)$r['memberId'] === $viewer,
              'label' => (string)$r['memberId'] === $viewer ? 'You' : rw_public_label($r)];
        if ($staff) $o += ['memberId' => (string)$r['memberId'], 'name' => (string)$r['fullName'], 'centre' => (string)$r['centre'], 'displayId' => (string)$r['displayId']];
        return $o;
    };
    $top = []; $me = null; $byCentre = [];
    foreach ($rows as $i => $r) {
        if ($i < 10) $top[] = $show($r, $i + 1);
        if ((string)$r['memberId'] === $viewer) $me = $show($r, $i + 1) + ['of' => count($rows)];
        $c = trim((string)$r['centre']) ?: 'Online';
        if (count($byCentre[$c] ?? []) < 3) $byCentre[$c][] = $show($r, count($byCentre[$c] ?? []) + 1);
    }
    ksort($byCentre);
    $centres = [];
    foreach ($byCentre as $c => $list) $centres[] = ['centre' => $c, 'rows' => $list];
    return ['session' => ['id' => (string)($s['sessionId'] ?? ''), 'code' => (string)($s['code'] ?? ''), 'name' => (string)($s['name'] ?? ''), 'start' => $from, 'end' => $to,
            'running' => $from <= rw_today() && rw_today() <= $to, 'daysLeft' => max(0, (int)round(((int)strtotime($to . 'T00:00:00Z') - (int)strtotime(rw_today() . 'T00:00:00Z')) / 86400))],
            'top' => $top, 'centres' => $centres, 'me' => $me, 'count' => count($rows)];
}

/* ══ Ops ═══════════════════════════════════════════════════════════════ */

function rw_member(array $p): ?array {
    $m = db_row('SELECT memberId, fullName, displayId, type, status, centre FROM members WHERE memberId = ? LIMIT 1', [(string)($p['memberId'] ?? '')]);
    return $m && member_is_ngg($m) ? $m : null;
}

/** Bring a member's ledger up to date: the full eight weeks on their first visit, the last few days after. */
function rw_refresh(string $mid): array {
    $fresh = !db_row('SELECT memberId FROM reward_state WHERE memberId = ?', [$mid]);
    rw_sync($mid, $fresh ? RW_BACKFILL_DAYS : RW_SYNC_DAYS);
    $st = rw_state($mid);
    if (db_row("SELECT 1 x FROM league_members WHERE weekStart < ? AND closedAt = '' LIMIT 1", [rw_week_start(rw_today())])) rw_league_close();
    return rw_state($mid);
}

/** Things to celebrate once: a new rank, a streak milestone, last week's league result. */
function rw_celebrations(string $mid, array $st, array $rank, array $streak, ?array $last): array {
    $seen = rw_json($st, 'seen');
    $out = [];
    if ($rank['no'] > (int)($seen['rank'] ?? 0)) $out[] = ['key' => 'rank', 'value' => $rank['no'], 'title' => 'You are now ' . $rank['name'], 'body' => 'A new rank, and a chest to open.'];
    $ms = 0; foreach (RW_STREAK_MILESTONES as $x) if ($streak['current'] >= $x) $ms = $x;
    if ($ms > (int)($seen['streak'] ?? 0)) $out[] = ['key' => 'streak', 'value' => $ms, 'title' => $ms . ' days in a row', 'body' => 'Keep it going. A Sunday never breaks it.'];
    if ($last && (string)($seen['league'] ?? '') < $last['weekStart']) {
        $t = $last['outcome'] === 'up' ? 'Up to ' . $last['nowIn'] . '!' : ($last['outcome'] === 'down' ? 'Back to ' . $last['nowIn'] : 'You stay in ' . $last['nowIn']);
        $out[] = ['key' => 'league', 'value' => $last['weekStart'], 'title' => $t, 'body' => 'Last week you finished ' . rw_ordinal($last['place']) . ' in ' . $last['tierName'] . ' with ' . $last['xp'] . ' XP.', 'outcome' => $last['outcome']];
    }
    return $out;
}

function rw_ordinal(int $n): string { $s = ['th', 'st', 'nd', 'rd']; $v = $n % 100; return $n . ($s[($v - 20) % 10] ?? $s[$v] ?? $s[0]); }

/** rewards.home — everything the member's Today and Me need, in one read. */
/**
 * The showcase (owner, 28 Dec 2026: "yes, up to three"): the achievements a member pinned to their Me profile, in
 * their order. Kept in reward_state.seen under "pins" so it needed no migration. Only earned ones are returned: an
 * achievement cannot be un-earned, but a stored key from an older table is dropped rather than drawn.
 */
const RW_PINS_MAX = 3;
function rw_pins(array $st, array $achievements): array {
    $earned = [];
    foreach ($achievements as $a) if ((int)$a['level'] > 0) $earned[$a['key']] = true;
    $out = [];
    foreach ((array)(rw_json($st, 'seen')['pins'] ?? []) as $k) if (is_string($k) && isset($earned[$k]) && !in_array($k, $out, true)) $out[] = $k;
    return array_slice($out, 0, RW_PINS_MAX);
}

/**
 * How many members the child passed this week (owner, 28 Dec 2026: the league leads with the child's own progress).
 * The first place the child was seen at this week is kept in reward_state.seen under "wk"; passed = that place minus
 * today's, never below nought. A child seen first at the top has passed nobody, which is true.
 */
function rw_passed(string $mid, ?array $board): int {
    if (!$board || !(int)$board['place']) return 0;
    $st = rw_state($mid); $seen = rw_json($st, 'seen');
    $wk = (array)($seen['wk'] ?? []);
    if (($wk['w'] ?? '') !== $board['weekStart']) {
        $seen['wk'] = ['w' => $board['weekStart'], 'p' => (int)$board['place']];
        rw_state_set($mid, ['seen' => json_encode($seen)]);
        return 0;
    }
    return max(0, (int)($wk['p'] ?? 0) - (int)$board['place']);
}

function rw_home(array $p): array {
    $m = rw_member($p); if (!$m) return ['ok' => false, 'error' => 'not_ngg_member'];
    $mid = (string)$m['memberId'];
    $st = rw_refresh($mid);
    $streak = rw_streak($mid, $st);
    $st = rw_state($mid);
    $rank = rw_rank($mid, $st);
    $quests = rw_quests($mid);
    $st = rw_state($mid);
    $lrow = rw_league_join($mid, $st);
    $board = rw_league_board($mid, $lrow);
    $last = rw_league_last($mid);
    $today = array_sum(rw_today_by_source($mid));
    $items = rw_json($st, 'items');
    $achievements = rw_achievements($mid, $streak);
    $passed = rw_passed($mid, $board);
    return ['ok' => true,
        'today' => ['xp' => $today, 'goal' => RW_DAILY_GOAL],
        'total' => rw_total($mid),
        'streak' => $streak,
        'rank' => $rank,
        'ranks' => array_map(static fn($r) => $r[0], RW_RANKS),
        'quests' => $quests,
        'chests' => rw_chests_waiting($mid),
        'league' => $board ? array_diff_key($board, ['rows' => 1]) + ['rows' => array_slice($board['rows'], max(0, $board['place'] - 3), 5), 'passed' => $passed] : null,
        'leagueTier' => ['tier' => (int)$st['tier'], 'name' => RW_TIERS[(int)$st['tier']] ?? 'Spark'],
        'lastLeague' => $last,
        'week' => rw_week_days($mid),
        'pet' => ['animal' => function_exists('pet_row') && ($pr = pet_row($mid)) ? pet_public($pr, true) : null,
                  'items' => array_map(static fn($k) => ['key' => $k, 'name' => RW_ITEMS[$k], 'owned' => in_array($k, $items, true), 'on' => (string)$st['wear'] === $k], array_keys(RW_ITEMS)),
                  'wear' => (string)$st['wear']],
        'achievements' => $achievements,
        'pins' => rw_pins(rw_state($mid), $achievements),
        'celebrate' => rw_celebrations($mid, $st, $rank, $streak, $last),
        'hidden' => (int)$st['hidden'] === 1,
    ];
}

/** This week, Monday to Sunday: each day's XP, and whether a shield covered it. */
function rw_week_days(string $mid): array {
    $ws = rw_week_start(rw_today());
    $days = rw_days($mid, $ws);
    $cov = array_flip(rw_json(rw_state($mid), 'shieldDays'));
    $out = [];
    for ($i = 0; $i < 7; $i++) { $d = rw_add_days($ws, $i); $out[] = ['day' => $d, 'xp' => (int)($days[$d] ?? 0), 'shield' => isset($cov[$d]), 'today' => $d === rw_today(), 'future' => $d > rw_today(), 'sunday' => $i === 6]; }
    return $out;
}

/** rewards.league — this week's whole board. */
function rw_league(array $p): array {
    $m = rw_member($p); if (!$m) return ['ok' => false, 'error' => 'not_ngg_member'];
    $mid = (string)$m['memberId'];
    $st = rw_refresh($mid);
    $board = rw_league_board($mid, rw_league_join($mid, $st));
    if ($board) $board['passed'] = rw_passed($mid, $board);
    return ['ok' => true, 'board' => $board, 'tier' => ['tier' => (int)$st['tier'], 'name' => RW_TIERS[(int)$st['tier']]], 'tiers' => array_values(RW_TIERS),
            'last' => rw_league_last($mid), 'hidden' => (int)$st['hidden'] === 1, 'weekXp' => rw_week_xp($mid, rw_week_start(rw_today()))];
}

/** rewards.open — open a chest. Same chest, same prize, once. */
function rw_open(array $p): array {
    $m = rw_member($p); if (!$m) return ['ok' => false, 'error' => 'not_ngg_member'];
    $mid = (string)$m['memberId'];
    $c = db_row('SELECT * FROM reward_chests WHERE id = ? AND memberId = ?', [(int)($p['chestId'] ?? 0), $mid]);
    if (!$c) return ['ok' => false, 'error' => 'no_chest'];
    if ((string)$c['openedAt'] !== '') return ['ok' => true, 'already' => true, 'prize' => json_decode((string)$c['prize'], true) ?: null];
    $st = rw_state($mid);
    $prize = rw_chest_prize($mid, $c, $st);
    $claimed = db_exec("UPDATE reward_chests SET openedAt = ?, prize = ? WHERE id = ? AND openedAt = ''", [now_iso(), json_encode($prize), (int)$c['id']]);
    if ($claimed < 1) { $c = db_row('SELECT prize FROM reward_chests WHERE id = ?', [(int)$c['id']]); return ['ok' => true, 'already' => true, 'prize' => json_decode((string)($c['prize'] ?? ''), true) ?: null]; }
    if ($prize['type'] === 'item') rw_item_give($mid, $prize['item']);
    elseif ($prize['type'] === 'shield') rw_state_set($mid, ['shields' => min(RW_SHIELDS_MAX, (int)$st['shields'] + 1)]);
    else db_upsert('xp_ledger', ['refKey' => 'chest:' . (int)$c['id'], 'memberId' => $mid, 'source' => 'chest', 'day' => rw_today(), 'xp' => (int)$prize['xp'], 'updatedAt' => now_iso()], ['refKey'], ['xp' => (int)$prize['xp']]);
    return ['ok' => true, 'prize' => $prize, 'chests' => rw_chests_waiting($mid)];
}

/** rewards.wear — put an owned accessory on the pet, or take it off (item ''). */
function rw_wear(array $p): array {
    $m = rw_member($p); if (!$m) return ['ok' => false, 'error' => 'not_ngg_member'];
    $mid = (string)$m['memberId'];
    $item = (string)($p['item'] ?? '');
    $st = rw_state($mid);
    if ($item !== '' && !in_array($item, rw_json($st, 'items'), true)) return ['ok' => false, 'error' => 'not_owned'];
    rw_state_set($mid, ['wear' => $item]);
    return ['ok' => true, 'wear' => $item];
}

/** rewards.seen — a celebration shown; it is not shown again. */
function rw_seen(array $p): array {
    $m = rw_member($p); if (!$m) return ['ok' => false, 'error' => 'not_ngg_member'];
    $mid = (string)$m['memberId'];
    $key = (string)($p['key'] ?? '');
    if (!in_array($key, ['rank', 'streak', 'league'], true)) return ['ok' => false, 'error' => 'bad_key'];
    $st = rw_state($mid);
    $seen = rw_json($st, 'seen');
    $seen[$key] = $key === 'league' ? mb_substr((string)($p['value'] ?? ''), 0, 10) : (int)($p['value'] ?? 0);
    rw_state_set($mid, ['seen' => json_encode($seen)]);
    return ['ok' => true];
}

/** rewards.pin — the showcase: up to three earned achievements, in the order given. [] clears it. */
function rw_pin(array $p): array {
    $m = rw_member($p); if (!$m) return ['ok' => false, 'error' => 'not_ngg_member'];
    $mid = (string)$m['memberId'];
    $keys = array_values(array_unique(array_filter(array_map('strval', (array)($p['keys'] ?? [])), 'strlen')));
    if (count($keys) > RW_PINS_MAX) return ['ok' => false, 'error' => 'too_many', 'max' => RW_PINS_MAX];
    foreach ($keys as $k) if (!isset(RW_ACHIEVEMENTS[$k])) return ['ok' => false, 'error' => 'unknown_achievement', 'key' => $k];
    $st = rw_state($mid);
    $earned = [];
    foreach (rw_achievements($mid, rw_streak($mid, $st)) as $a) if ((int)$a['level'] > 0) $earned[$a['key']] = true;
    foreach ($keys as $k) if (!isset($earned[$k])) return ['ok' => false, 'error' => 'not_earned', 'key' => $k];
    $st = rw_state($mid); $seen = rw_json($st, 'seen');
    $seen['pins'] = $keys;
    rw_state_set($mid, ['seen' => json_encode($seen)]);
    return ['ok' => true, 'pins' => $keys];
}

/** rewards.hide — leave the leagues (still earning XP and seeing their own place), or come back. */
function rw_hide(array $p): array {
    $m = rw_member($p); if (!$m) return ['ok' => false, 'error' => 'not_ngg_member'];
    $mid = (string)$m['memberId'];
    rw_state($mid);
    $on = !empty($p['hidden']);
    rw_state_set($mid, ['hidden' => $on ? 1 : 0]);
    if ($on) db_exec("DELETE FROM league_members WHERE memberId = ? AND weekStart = ? AND closedAt = ''", [$mid, rw_week_start(rw_today())]);
    return ['ok' => true, 'hidden' => $on];
}

/** rewards.session — the session standings, as a member sees them (IDs). */
function rw_session(array $p): array {
    $m = rw_member($p); if (!$m) return ['ok' => false, 'error' => 'not_ngg_member'];
    rw_refresh((string)$m['memberId']);
    return ['ok' => true] + rw_session_standings((string)$m['memberId'], false);
}

/** admin.rewards.session — the same standings with names, for the prize-giving. Club staff. */
function admin_rewards_session(array $p): array {
    $g = admin_cap_gate_any($p, ['club', 'people']); if (!$g['ok']) return $g;   // a read
    return ['ok' => true] + rw_session_standings(null, true);
}

/** The background job: recount the last few days for everyone, then close any finished league week. */
function rw_tick(): array {
    $backfill = (string)(setting_raw('rewards.backfill') ?? '') === '';
    $n = rw_sync(null, $backfill ? RW_BACKFILL_DAYS : RW_SYNC_DAYS);
    if ($backfill) setting_set('rewards.backfill', now_iso(), 'system');
    $closed = rw_league_close();
    return ['rows' => $n, 'closed' => $closed, 'joined' => rw_league_sweep()];
}

/** Puts every NGG member with XP this week into a group, so a child who opens the League finds the others who learnt
 *  this week, not a board of one. Members who left the leagues stay out. At most $cap a run; the next run takes the rest. */
function rw_league_sweep(int $cap = 1000): int {
    $week = rw_week_start(rw_today());
    $rows = db_all("SELECT x.memberId FROM xp_ledger x JOIN members m ON m.memberId = x.memberId
        LEFT JOIN league_members l ON l.memberId = x.memberId AND l.weekStart = ?
        LEFT JOIN reward_state r ON r.memberId = x.memberId
        WHERE x.day >= ? AND x.xp > 0 AND l.memberId IS NULL AND m.type = 'NGG' AND m.status = 'active' AND COALESCE(r.hidden, 0) = 0
        GROUP BY x.memberId ORDER BY SUM(x.xp) DESC LIMIT " . max(1, min(5000, $cap)), [$week, $week]);
    $n = 0;
    foreach ($rows as $r) { if (rw_league_join((string)$r['memberId'], rw_state((string)$r['memberId']))) $n++; }
    return $n;
}
