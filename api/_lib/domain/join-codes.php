<?php
/**
 * Codes on the join form (owner, 29 Dec 2026). Two kinds, one field:
 *
 *  - A DISCOUNT code staff make (Control Room → Dues → Codes, `fees`): a percentage or a naira amount off the
 *    family's FIRST payment (the joining invoice), for centre families, online families or both, with an end date
 *    and a limit on uses. Paused, ended or used up, it is refused on the form, never silently ignored.
 *  - A member's own REFERRAL code, derived from their printed ID (026-014 → NGG026014), so nothing has to be
 *    issued or stored. What it does is one setting with three positions:
 *      off       nobody's referral code is accepted (the field takes staff codes only);
 *      track     accepted and recorded (who brought whom), no money off;
 *      discount  accepted, recorded, and the newcomer gets the configured money off their first payment.
 *
 * A code the family typed is checked when they apply, and what it promised is copied onto the application
 * (details.promo). The discount is applied when the joining invoice is made, as a WAIVER line, which the
 * ledger already knows how to post: the charges stay whole, the waiver credits part of them, the payment the
 * rest. Uses are counted when the invoice takes the discount (promo_uses, one per code per member), so an
 * application that is never accepted uses nothing.
 */

const JOINCODE_SCOPES = ['all', 'centre', 'online'];
const JOINCODE_REFERRAL_MODES = ['off', 'track', 'discount'];
const JOINCODE_MAX_PERCENT = 90;   // referral codes, and any code WITHOUT a small usage limit: there is always a first payment
/* A free place (owner, 29 Dec 2026: "Why … not full discounts?"): a code may take off everything — 100%, or an amount
   that covers the invoice — only when it can be used at most JOINCODE_FREE_MAX_USES times a session, because a free code typed
   on a public form is worth real money and can be passed on. The joining invoice is then settled by the code itself
   (membership_invoice_create): the charges and the waiver go on the ledger, no payment and no receipt, and the place
   confirms like a paid one. */
const JOINCODE_FREE_MAX_USES = 20;
/** A code row that may give a free place: a usage limit between 1 and JOINCODE_FREE_MAX_USES. */
function joincode_free_ok(array $r): bool { $m = (int)($r['maxUses'] ?? 0); return $m >= 1 && $m <= JOINCODE_FREE_MAX_USES; }
const JOINCODE_LIST_MAX = 300;

function joincode_norm(string $code): string { return strtoupper(preg_replace('/[^A-Za-z0-9]/', '', $code) ?? ''); }

function joincode_settings(): array {
    $raw = setting_get('promo_codes');
    $s = is_array($raw) ? $raw : (is_string($raw) && $raw !== '' ? (json_decode($raw, true) ?: []) : []);
    $mode = (string)($s['referralMode'] ?? 'off');
    return [
        'referralMode' => in_array($mode, JOINCODE_REFERRAL_MODES, true) ? $mode : 'off',
        'referralPercent' => max(0, min(JOINCODE_MAX_PERCENT, (int)($s['referralPercent'] ?? 0))),
        'referralAmount' => max(0, (int)($s['referralAmount'] ?? 0)),
    ];
}

/** A member's referral code: their printed ID without the dash, behind NGG. '' when they have no printed ID yet. */
function joincode_referral_code(array $m): string {
    $d = preg_replace('/\D/', '', (string)($m['displayId'] ?? '')) ?? '';
    return strlen($d) >= 5 ? 'NGG' . $d : '';
}

function joincode_referrer(string $code): ?array {
    if (!preg_match('/^NGG(\d{5,9})$/', $code, $mm)) return null;
    return db_row("SELECT * FROM members WHERE REPLACE(displayId, '-', '') = ? AND type = 'NGG' AND COALESCE(status,'') IN ('active','') LIMIT 1", [$mm[1]]) ?: null;
}

function joincode_label(int $percent, int $amount): string {
    if ($percent >= 100) return 'A free place: nothing to pay to join';
    if ($percent > 0) return $percent . '% off your first payment';
    if ($amount > 0) return (function_exists('fees_money_text') ? fees_money_text($amount) : '₦' . number_format($amount)) . ' off your first payment';
    return '';
}

/**
 * What a typed code is worth for a family joining a centre ('centre') or online ('online'). Returns
 * {ok, code, kind discount|referral, percent, amount, label, referrerId} or {ok:false, error, detail}.
 */
function joincode_resolve(string $typed, string $mode): array {
    $code = joincode_norm($typed);
    if ($code === '') return ['ok' => true, 'code' => ''];
    $no = static fn(string $e, string $d) => ['ok' => false, 'error' => $e, 'field' => 'promoCode', 'detail' => $d];
    $row = db_row('SELECT * FROM promo_codes WHERE code = ? LIMIT 1', [$code]);
    if ($row) {
        if ((string)$row['status'] !== 'active') return $no('promo_paused', 'That code isn’t being used right now.');
        $today = gmdate('Y-m-d');
        if ((string)$row['startsOn'] !== '' && $today < (string)$row['startsOn']) return $no('promo_not_started', 'That code starts on ' . gmdate('j F', (int)strtotime($row['startsOn'] . ' UTC')) . '.');
        if ((string)$row['endsOn'] !== '' && $today > (string)$row['endsOn']) return $no('promo_ended', 'That code has ended.');
        $scope = (string)$row['scope'];
        if ($scope !== 'all' && $scope !== $mode) return $no('promo_wrong_programme', $scope === 'online' ? 'That code is for NGG Online.' : 'That code is for joining a centre.');
        if ((int)$row['maxUses'] > 0 && joincode_uses_count($code) >= (int)$row['maxUses']) return $no('promo_used_up', 'That code has been used up for this session.');
        return ['ok' => true, 'code' => $code, 'kind' => 'discount', 'percent' => (int)$row['percent'], 'amount' => (int)$row['amount'],
            'label' => joincode_label((int)$row['percent'], (int)$row['amount']), 'referrerId' => ''];
    }
    $cfg = joincode_settings();
    if ($cfg['referralMode'] !== 'off' && ($ref = joincode_referrer($code))) {
        $disc = $cfg['referralMode'] === 'discount';
        $p = $disc ? $cfg['referralPercent'] : 0; $a = $disc && $p === 0 ? $cfg['referralAmount'] : 0;
        $first = explode(' ', trim((string)$ref['fullName']))[0] ?: 'a member';
        return ['ok' => true, 'code' => $code, 'kind' => 'referral', 'percent' => $p, 'amount' => $a,
            'label' => ($p || $a ? joincode_label($p, $a) . ' · ' : '') . 'Invited by ' . $first, 'referrerId' => (string)$ref['memberId']];
    }
    return $no('promo_unknown', 'We don’t recognise that code. Check it, or leave the box empty.');
}

/**
 * The session a code's usage limit counts in (owner, 29 Dec 2026: "this is per session"): the current one of TONI,
 * MEDI, SUMMER, DOMI (`sessions`). Between two sessions the uses count towards the next, from the day the last one
 * ended. {from, to, name}, either bound '' when open; null when the calendar has no sessions (then: all time).
 */
function joincode_session_window(): ?array {
    $sc = function_exists('session_current') ? session_current() : [];
    if (!empty($sc['current'])) return ['from' => (string)$sc['current']['startDate'], 'to' => (string)$sc['current']['endDate'], 'name' => (string)$sc['current']['name']];
    $last = db_row("SELECT * FROM sessions WHERE endDate < ? ORDER BY endDate DESC LIMIT 1", [gmdate('Y-m-d')]);
    if ($last || !empty($sc['next'])) return ['from' => $last ? substr((string)$last['endDate'], 0, 10) : '', 'to' => '', 'name' => (string)($sc['next']['name'] ?? 'the next session')];
    return null;
}

/** How often a code has been used in this session (or ever, with no session calendar). */
function joincode_uses_count(string $code): int {
    $w = joincode_session_window();
    $sql = 'SELECT COUNT(*) c FROM promo_uses WHERE code = ?'; $args = [$code];
    if ($w && $w['from'] !== '') { $sql .= ' AND createdAt >= ?'; $args[] = $w['from']; }
    if ($w && $w['to'] !== '') { $sql .= ' AND createdAt < ?'; $args[] = gmdate('Y-m-d', (int)strtotime($w['to'] . ' UTC') + 86400); }
    return (int)(db_row($sql, $args)['c'] ?? 0);
}

/** public.promo.check — the form asks while the family types; the answer is the same check the submit runs. */
function public_joincode_check(array $p): array {
    $r = joincode_resolve((string)($p['code'] ?? ''), (string)($p['mode'] ?? '') === 'online' ? 'online' : 'centre');
    if (empty($r['ok'])) return $r;
    return ['ok' => true, 'code' => $r['code'], 'kind' => $r['kind'] ?? '', 'label' => $r['label'] ?? ''];
}

/** The snapshot kept on the application: what the code promised on the day they applied. */
function joincode_snapshot(array $r): array {
    if (($r['code'] ?? '') === '') return [];
    return ['code' => $r['code'], 'kind' => $r['kind'], 'percent' => (int)$r['percent'], 'amount' => (int)$r['amount'], 'referrerId' => (string)($r['referrerId'] ?? ''), 'at' => now_iso()];
}

/**
 * The waiver line for a joining invoice of $total, from the application's snapshot. Null when there is none.
 * Capped below the total (JOINCODE_MAX_PERCENT) so there is always a first payment to make — unless the code, as it
 * stands NOW, may give a free place (joincode_free_ok): then it may take off the whole total.
 */
function joincode_invoice_line(array $snap, int $total): ?array {
    if (empty($snap['code']) || $total <= 0) return null;
    $free = ($snap['kind'] ?? '') !== 'referral' && ($row = db_row('SELECT maxUses FROM promo_codes WHERE code = ? LIMIT 1', [(string)$snap['code']])) && joincode_free_ok($row);
    $cap = $free ? 100 : JOINCODE_MAX_PERCENT;
    $disc = (int)$snap['percent'] > 0 ? (int)round($total * min($cap, (int)$snap['percent']) / 100) : (int)$snap['amount'];
    $disc = $free ? min($disc, $total) : min($disc, (int)floor($total * JOINCODE_MAX_PERCENT / 100));
    if ($disc <= 0) return null;
    return ['kind' => 'waiver', 'periodKey' => 'promo:' . $snap['code'], 'amount' => -$disc,
        'label' => ($snap['kind'] === 'referral' ? 'Referral discount' : 'Discount') . ' (' . $snap['code'] . ')', 'detail' => joincode_label((int)$snap['percent'], (int)$snap['amount'])];
}

function joincode_app_snapshot(int $applicationId, string $memberId = ''): array {
    /* By the application when the caller has it; otherwise the application this member came from, so an invoice
       staff remake by hand keeps the family's code. */
    $a = $applicationId > 0 ? db_row('SELECT details FROM applications WHERE id = ? LIMIT 1', [$applicationId])
        : ($memberId !== '' ? db_row('SELECT details FROM applications WHERE convertedMemberId = ? ORDER BY id DESC LIMIT 1', [$memberId]) : null);
    $d = $a ? json_decode((string)$a['details'], true) : null;
    return is_array($d) && is_array($d['promo'] ?? null) ? $d['promo'] : [];
}

function joincode_record_use(array $snap, string $memberId, int $applicationId, string $invoiceId, int $discount): void {
    if (empty($snap['code'])) return;
    if (db_row('SELECT 1 x FROM promo_uses WHERE code = ? AND memberId = ? LIMIT 1', [$snap['code'], $memberId])) return;
    db_insert('promo_uses', ['code' => $snap['code'], 'kind' => (string)$snap['kind'], 'memberId' => $memberId, 'applicationId' => $applicationId,
        'invoiceId' => $invoiceId, 'discount' => $discount, 'referrerId' => (string)($snap['referrerId'] ?? ''), 'createdAt' => now_iso()]);
}

/* ── Staff (fees) ─────────────────────────────────────────────────────────── */

/** admin.promo.list — every code with its uses, the referral setting, and the latest referrals. */
function admin_joincode_list(array $p): array {
    $g = admin_cap_gate($p, 'fees'); if (!$g['ok']) return $g;
    $uses = [];
    foreach (db_all('SELECT code, COUNT(*) n, COALESCE(SUM(discount),0) d FROM promo_uses GROUP BY code') as $r) $uses[(string)$r['code']] = ['n' => (int)$r['n'], 'd' => (int)$r['d']];
    $rows = array_map(static fn($r) => [
        'code' => (string)$r['code'], 'percent' => (int)$r['percent'], 'amount' => (int)$r['amount'], 'scope' => (string)$r['scope'],
        'startsOn' => (string)$r['startsOn'], 'endsOn' => (string)$r['endsOn'], 'maxUses' => (int)$r['maxUses'], 'status' => (string)$r['status'],
        'note' => (string)$r['note'], 'label' => joincode_label((int)$r['percent'], (int)$r['amount']),
        'uses' => $uses[(string)$r['code']]['n'] ?? 0, 'usesSession' => joincode_uses_count((string)$r['code']), 'given' => $uses[(string)$r['code']]['d'] ?? 0, 'updatedAt' => (string)$r['updatedAt'],
    ], db_all('SELECT * FROM promo_codes ORDER BY id DESC LIMIT ' . JOINCODE_LIST_MAX));
    $refs = db_all("SELECT u.code, u.memberId, u.referrerId, u.discount, u.createdAt, m.fullName, r.fullName referrerName
                    FROM promo_uses u LEFT JOIN members m ON m.memberId = u.memberId LEFT JOIN members r ON r.memberId = u.referrerId
                    WHERE u.kind = 'referral' ORDER BY u.id DESC LIMIT 100");
    return ['ok' => true, 'codes' => $rows, 'settings' => joincode_settings(), 'referrals' => $refs, 'maxPercent' => JOINCODE_MAX_PERCENT, 'freeMaxUses' => JOINCODE_FREE_MAX_USES, 'session' => joincode_session_window()];
}

/** admin.promo.save — create a code, or change one (its name is fixed once made: families may already hold it). */
function admin_joincode_save(array $p): array {
    $g = admin_cap_gate($p, 'fees'); if (!$g['ok']) return $g;
    $by = (string)$g['requester']['memberId'];
    $code = joincode_norm((string)($p['code'] ?? ''));
    $bad = static fn(string $f, string $e, string $d) => ['ok' => false, 'error' => $e, 'field' => $f, 'detail' => $d];
    if (!preg_match('/^[A-Z0-9]{4,20}$/', $code)) return $bad('code', 'bad_code', 'Use 4 to 20 letters and numbers, such as NEWYEAR27.');
    if (preg_match('/^NGG\d{5,9}$/', $code)) return $bad('code', 'reserved_code', 'Codes like NGG026014 are members’ referral codes. Choose another.');
    $percent = (int)($p['percent'] ?? 0); $amount = (int)($p['amount'] ?? 0);
    if ($percent > 0 && $amount > 0) return $bad('percent', 'one_discount', 'Give a percentage or an amount, not both.');
    if ($percent < 0 || $percent > 100) return $bad('percent', 'bad_percent', 'Between 1% and 100%.');
    if ($amount < 0 || $amount > 10000000) return $bad('amount', 'bad_amount', 'Enter an amount in naira.');
    if ($percent === 0 && $amount === 0) return $bad('percent', 'no_discount', 'Give a percentage or an amount off.');
    $scope = (string)($p['scope'] ?? 'all'); if (!in_array($scope, JOINCODE_SCOPES, true)) $scope = 'all';
    $starts = (string)($p['startsOn'] ?? ''); $ends = (string)($p['endsOn'] ?? '');
    foreach (['startsOn' => $starts, 'endsOn' => $ends] as $f => $v) if ($v !== '' && !preg_match('/^\d{4}-\d{2}-\d{2}$/', $v)) return $bad($f, 'bad_date', 'Pick a date.');
    if ($starts !== '' && $ends !== '' && $ends < $starts) return $bad('endsOn', 'ends_before_start', 'The end is before the start.');
    $max = max(0, min(100000, (int)($p['maxUses'] ?? 0)));
    if ($percent > JOINCODE_MAX_PERCENT && !joincode_free_ok(['maxUses' => $max]))
        return $bad('maxUses', 'free_needs_limit', 'A free or near-free place needs a limit of 1 to ' . JOINCODE_FREE_MAX_USES . ' uses a session: a free code can be passed on.');
    $status = (string)($p['status'] ?? 'active') === 'paused' ? 'paused' : 'active';
    $row = ['percent' => $percent, 'amount' => $amount, 'scope' => $scope, 'startsOn' => $starts, 'endsOn' => $ends, 'maxUses' => $max,
            'status' => $status, 'note' => mb_substr(trim((string)($p['note'] ?? '')), 0, 240), 'updatedAt' => now_iso(), 'updatedBy' => $by];
    $have = db_row('SELECT id FROM promo_codes WHERE code = ? LIMIT 1', [$code]);
    if (!empty($p['create']) && $have) return $bad('code', 'code_exists', 'That code already exists. Open it from the list to change it.');
    if ($have) db_update('promo_codes', $row, ['id' => (int)$have['id']]);
    else db_insert('promo_codes', $row + ['code' => $code, 'createdBy' => $by, 'createdAt' => now_iso()]);
    audit('admin.joincode.save', $by, $code, ['created' => !$have] + $row, (string)($p['ip'] ?? ''));
    return ['ok' => true, 'code' => $code, 'created' => !$have];
}

/** admin.promo.settings — the referral switch, and what a referral is worth in discount mode. */
function admin_joincode_settings(array $p): array {
    $g = admin_cap_gate($p, 'fees'); if (!$g['ok']) return $g;
    $mode = (string)($p['referralMode'] ?? 'off');
    if (!in_array($mode, JOINCODE_REFERRAL_MODES, true)) return ['ok' => false, 'error' => 'bad_mode', 'field' => 'referralMode'];
    $pc = (int)($p['referralPercent'] ?? 0); $am = (int)($p['referralAmount'] ?? 0);
    if ($pc < 0 || $pc > JOINCODE_MAX_PERCENT) return ['ok' => false, 'error' => 'bad_percent', 'field' => 'referralPercent', 'detail' => 'Between 0% and ' . JOINCODE_MAX_PERCENT . '%.'];
    if ($pc > 0 && $am > 0) return ['ok' => false, 'error' => 'one_discount', 'field' => 'referralPercent', 'detail' => 'Give a percentage or an amount, not both.'];
    if ($mode === 'discount' && $pc === 0 && $am <= 0) return ['ok' => false, 'error' => 'no_discount', 'field' => 'referralPercent', 'detail' => 'Say what a referral is worth, or choose “Referral only”.'];
    $s = ['referralMode' => $mode, 'referralPercent' => $pc, 'referralAmount' => max(0, $am)];
    setting_set('promo_codes', $s, (string)$g['requester']['memberId']);
    audit('admin.joincode.settings', (string)$g['requester']['memberId'], '', $s, (string)($p['ip'] ?? ''));
    return ['ok' => true, 'settings' => joincode_settings()];
}

/** member.referral — the member's own code, and whether sharing it does anything right now. */
function member_referral(array $p): array {
    $m = db_row('SELECT * FROM members WHERE memberId = ? LIMIT 1', [(string)($p['memberId'] ?? '')]);
    if (!$m) return ['ok' => false, 'error' => 'not_found'];
    $cfg = joincode_settings();
    $code = member_is_ngg($m) ? joincode_referral_code($m) : '';
    $n = $code !== '' ? (int)(db_row("SELECT COUNT(*) c FROM promo_uses WHERE kind = 'referral' AND referrerId = ?", [(string)$m['memberId']])['c'] ?? 0) : 0;
    return ['ok' => true, 'mode' => $cfg['referralMode'], 'code' => $cfg['referralMode'] === 'off' ? '' : $code, 'joined' => $n,
        'offer' => $cfg['referralMode'] === 'discount' ? joincode_label($cfg['referralPercent'], $cfg['referralAmount']) : ''];
}
