<?php
/**
 * NGG Online: apply, checked in seconds, pay, in (docs/ONLINE-JOIN-V2.md; owner, 25 Dec 2026).
 *
 * An online place is bought, not given: nobody waits a week for a person to press Accept. The parent proves
 * their email with a code (that is also their signature on the online terms), the application is checked by
 * rules — and by AI when it is available, never relying on it — and a clear application is accepted at once
 * and shown the first month's invoice to pay there and then. Anything the check is unsure of is HELD for a
 * person, never refused; the family is told what is being checked, not "rejected".
 *
 *   oj_apply_gate()     the online terms and the parent's code, at submit (public_apply)
 *   oj_screen()         rules, then AI: clear | hold, with reasons
 *   oj_auto_accept()    clear → app_convert as the acting admin → the pay link
 *   oj_after_confirm()  paid → a mentor (ngg_confirm_if_ready)
 *   online_join_sweep() unpaid → reminders on day 2 and the last day; the place closes after unpaidCloseDays
 *
 * A centre (scholarship) application is untouched: a place at a centre is limited and a person gives it.
 */

const ONLINE_TERMS_VERSION = '2026.12-online';
const ONLINE_TERMS_REQUIRED = ['online_terms', 'online_video'];
const OJ_CODE_TTL = 1800;            // seconds a parent's code works
const OJ_CODE_TRIES = 5;             // wrong tries on a code before a new one is needed
const OJ_CODE_SENDS_PER_HOUR = 5;    // codes to one address in an hour
const OJ_SIBLING_LIMIT = 4;          // online applications from one parent email in 30 days before a person looks
const OJ_UNPAID_DAYS = 7;            // the owner's default: an unpaid place closes after a week
const OJ_AI_BUDGET = 12;             // seconds the AI check may take inside the request
const OJ_NAME_JUNK = ['test', 'testing', 'asdf', 'qwerty', 'admin', 'null', 'none', 'na', 'nil', 'xxx', 'abc', 'user',
    'child', 'student', 'name', 'firstname', 'surname', 'lastname', 'unknown', 'nobody', 'fake', 'demo', 'sample'];

/** What the family reads for a hold, and what staff read: plain, never "rejected". */
const OJ_REASONS = [
    'name_check'     => ['We’re checking the name as written.', 'The first name or surname does not look like a name (too short, a test word, or one letter repeated).'],
    'already_member' => ['We’re checking whether this child is already an NGG member.', 'A member, or an accepted application, has the same name and date of birth.'],
    'many_children'  => ['We’re confirming the family’s details.', 'More than ' . OJ_SIBLING_LIMIT . ' online applications from this parent email in 30 days.'],
    'ai_concern'     => ['A person is reading the answers before we confirm the place.', 'The AI check asked for a person to read the child’s answers.'],
    'auto_off'       => ['A person will confirm the place within a day.', 'Automatic acceptance is switched off (Members → Online).'],
    'no_actor'       => ['A person will confirm the place within a day.', 'No active admin holds the People capability for NGG Online, so nobody can act for the system.'],
    'convert_failed' => ['A person will confirm the place within a day.', 'Accepting could not finish by itself.'],
];

function oj_settings(): array {
    $s = function_exists('online_settings') ? online_settings() : [];
    return [
        'auto' => !array_key_exists('autoAccept', $s) || !empty($s['autoAccept']),
        'unpaidDays' => max(1, min(60, (int)($s['unpaidCloseDays'] ?? OJ_UNPAID_DAYS))),
        'actor' => trim((string)($s['autoActor'] ?? '')),
    ];
}

/* ── The parent's code ─────────────────────────────────────────────────────── */

function oj_code_hash(string $email, string $code): string {
    return hash_hmac('sha256', strtolower($email) . '|' . $code, (string)($GLOBALS['CONFIG']['cookie_secret'] ?? 'ngg-apply'));
}

/** public.apply.parent_code — {email, first?}: email a 6-digit code to the parent. Works for 30 minutes. */
function public_apply_parent_code(array $p): array {
    $email = strtolower(trim((string)($p['email'] ?? '')));
    if (!filter_var($email, FILTER_VALIDATE_EMAIL)) return ['ok' => false, 'error' => 'bad_email'];
    $since = gmdate('Y-m-d\TH:i:s\Z', time() - 3600);
    $n = (int)(db_row('SELECT COUNT(*) c FROM apply_parent_codes WHERE email = ? AND createdAt > ?', [$email, $since])['c'] ?? 0);
    if ($n >= OJ_CODE_SENDS_PER_HOUR) return ['ok' => false, 'error' => 'too_many_codes', 'detail' => 'Several codes went to this email in the last hour. Use the newest one, or try again later.'];
    $code = str_pad((string)random_int(0, 999999), 6, '0', STR_PAD_LEFT);
    db_insert('apply_parent_codes', ['email' => $email, 'codeHash' => oj_code_hash($email, $code),
        'expiresAt' => gmdate('Y-m-d\TH:i:s\Z', time() + OJ_CODE_TTL), 'tries' => 0, 'createdAt' => now_iso(), 'ip' => (string)($p['ip'] ?? '')]);
    $child = trim((string)($p['first'] ?? ''));
    $child = $child !== '' ? esc_html(mb_substr($child, 0, 40)) : 'your child';
    $sent = send_mail_now($email, 'Your NGG code: ' . $code, email_template([
        'title' => 'Your code: ' . $code,
        'intro' => 'Someone is applying for ' . $child . ' to join NGG Online.',
        'bodyHtml' => '<p style="margin:0 0 12px">If that is you, or you agree to it, enter this code on the form:</p>'
            . '<p style="margin:0 0 16px;font-size:28px;font-weight:700;letter-spacing:6px">' . $code . '</p>'
            . '<p style="margin:0 0 12px">Entering it confirms this is your email and that you, as the parent or guardian, agree to the '
            . '<a href="' . esc_html(rtrim((string)($GLOBALS['CONFIG']['app_origin'] ?? ''), '/') . '/policies#online') . '">NGG Online terms</a>.</p>'
            . '<p style="margin:0">It works for 30 minutes. If you did not expect this, ignore it: nothing happens without the code.</p>',
        'footNote' => 'Sent because this address was given as a parent’s email on the NGG application form.',
    ]));
    /* Sent now, not queued (29 Dec 2026): a parent is waiting on the form for it, and a code that sits behind a
       backed-up queue looks to the family like a broken form. If it cannot go, the form says so now. */
    if (!$sent) return ['ok' => false, 'error' => 'code_not_sent', 'detail' => 'We couldn’t email the code just now. Check the address, wait a minute and send again.'];
    return ['ok' => true, 'sentTo' => mask_email($email), 'minutes' => (int)(OJ_CODE_TTL / 60)];
}

/** '' when the code is right for this email; otherwise the error. A right code is not used up (a resend may follow). */
function oj_code_check(string $email, string $code): string {
    $email = strtolower(trim($email)); $code = preg_replace('/\D/', '', $code);
    if (strlen($code) !== 6) return 'parent_code_required';
    $rows = db_all('SELECT id, codeHash, tries FROM apply_parent_codes WHERE email = ? AND expiresAt > ? ORDER BY id DESC LIMIT 5', [$email, now_iso()]);
    if (!$rows) return 'parent_code_expired';
    $want = oj_code_hash($email, $code);
    foreach ($rows as $r) if ((int)$r['tries'] < OJ_CODE_TRIES && hash_equals((string)$r['codeHash'], $want)) return '';
    db_exec('UPDATE apply_parent_codes SET tries = tries + 1 WHERE id = ?', [(int)$rows[0]['id']]);
    return (int)$rows[0]['tries'] + 1 >= OJ_CODE_TRIES ? 'parent_code_locked' : 'parent_code_wrong';
}

/**
 * At submit, for an online application: the parent's email, their code, and the two online agreements.
 * Returns {ok, consents (to add to the ledger), email} or the refusal the form shows.
 */
function oj_apply_gate(array $p, array $details): array {
    $email = strtolower(trim((string)($details['parent1Email'] ?? '')));
    if ($email === '') return ['ok' => false, 'error' => 'parent_email_required', 'field' => 'parent1Email', 'detail' => 'Online members need a parent’s email: we send the code there.'];
    if (!filter_var($email, FILTER_VALIDATE_EMAIL)) return ['ok' => false, 'error' => 'bad_email', 'field' => 'parent1Email'];
    $c = is_array($p['consents'] ?? null) ? $p['consents'] : [];
    $miss = array_values(array_filter(ONLINE_TERMS_REQUIRED, static fn($k) => ($c[$k] ?? null) !== true));
    if ($miss) return ['ok' => false, 'error' => 'consent_required', 'missing' => $miss];
    $err = oj_code_check($email, (string)($p['parentCode'] ?? ''));
    if ($err !== '') return ['ok' => false, 'error' => $err, 'field' => 'parentCode', 'detail' => [
        'parent_code_required' => 'Enter the 6-digit code we emailed to the parent.',
        'parent_code_expired' => 'That code has expired. Send a new one.',
        'parent_code_wrong' => 'That code is not right. Check the newest email from NGG.',
        'parent_code_locked' => 'Too many wrong tries. Send a new code.'][$err] ?? 'Enter the code we emailed to the parent.'];
    return ['ok' => true, 'email' => $email, 'consents' => array_fill_keys(ONLINE_TERMS_REQUIRED, 'granted')];
}

/* ── The check ─────────────────────────────────────────────────────────────── */

function oj_name_ok(string $n): bool {
    $n = trim($n);
    if (mb_strlen($n) < 2) return false;
    if (!preg_match('/^\p{L}[\p{L}\'’\- .]*$/u', $n)) return false;
    $low = mb_strtolower($n);
    if (in_array($low, OJ_NAME_JUNK, true)) return false;
    if (preg_match('/^(.)\1+$/u', str_replace([' ', '-', '.'], '', $low))) return false;
    return true;
}

function oj_reason(string $code): array {
    [$family, $staff] = OJ_REASONS[$code] ?? ['A person will confirm the place within a day.', $code];
    return ['code' => $code, 'family' => $family, 'staff' => $staff];
}

/**
 * Rules first (always), then AI over the child's own words when the rules are clear and AI is available.
 * The AI sees the answers with the names scrubbed and no email, phone or photo, and can only HOLD.
 */
function oj_screen(array $a): array {
    $d = safe_json((string)($a['details'] ?? '')); $d = is_array($d) ? $d : [];
    $reasons = [];
    if (!oj_name_ok((string)($a['firstName'] ?? '')) || !oj_name_ok((string)($a['lastName'] ?? ''))) $reasons[] = oj_reason('name_check');

    $name = mb_strtolower(trim((string)($a['name'] ?? '')));
    $dob = (string)($a['dob'] ?? '');
    if ($dob !== '') {
        $twin = db_row("SELECT 1 x FROM members WHERE dob = ? AND lower(fullName) = ? AND COALESCE(status,'') NOT IN ('deactivated','left','archived') LIMIT 1", [$dob, $name])
            ?: db_row("SELECT 1 x FROM applications WHERE id <> ? AND kind = 'teen' AND dob = ? AND lower(firstName) = ? AND lower(lastName) = ? AND status = 'accepted' LIMIT 1",
                [(int)$a['id'], $dob, mb_strtolower((string)$a['firstName']), mb_strtolower((string)$a['lastName'])]);
        if ($twin) $reasons[] = oj_reason('already_member');
    }
    $parent = strtolower(trim((string)($d['parent1Email'] ?? '')));
    if ($parent !== '') {
        $since = gmdate('Y-m-d\TH:i:s\Z', time() - 30 * 86400);
        $n = 0;
        foreach (db_all("SELECT details FROM applications WHERE kind = 'teen' AND centre = ? AND createdAt > ? AND details LIKE ? LIMIT 50",
            [(string)$a['centre'], $since, '%' . str_replace(['%', '_'], '', $parent) . '%']) as $r) {
            $x = safe_json((string)$r['details']);
            if (is_array($x) && strtolower((string)($x['parent1Email'] ?? '')) === $parent) $n++;
        }
        if ($n > OJ_SIBLING_LIMIT) $reasons[] = oj_reason('many_children');
    }

    $ai = 'skipped';
    if (!$reasons) {
        $flat = static fn($v) => is_array($v) ? implode(', ', array_map('strval', array_filter($v, 'is_scalar'))) : (string)$v;
        $words = trim(implode("\n", array_filter(array_map($flat, [$a['why'] ?? '', $d['vision'] ?? '', $d['hobbiesOther'] ?? '', $d['strengths'] ?? '', $d['anythingElse'] ?? '']))));
        if ($words === '') $ai = 'nothing_to_read';
        elseif (!function_exists('ai_enabled') || (!ai_enabled('behaviour') && !isset($GLOBALS['__ai_mock']))) $ai = 'off';   // the mock is the suite's provider
        else {
            $text = function_exists('ai_scrub_text') ? ai_scrub_text($words, array_filter([(string)$a['firstName'], (string)$a['lastName'], (string)($a['otherName'] ?? '')])) : $words;
            $r = ai_classify(
                "You help a youth programme check online applications from children aged 10 to 17. Read the child's own words. "
                . "Answer {\"verdict\":\"clear\"|\"hold\",\"reason\":\"one short sentence\"}. "
                . "HOLD only if the words: describe harm to the child or others, abuse or a safeguarding worry; read as an adult pretending to be a child; "
                . "give contact details or links for strangers; or are sexual or abusive. "
                . "Short answers, spelling mistakes, broken English, unusual dreams and jokes are CLEAR.",
                mb_substr($text, 0, 2000), 160, 'behaviour', '', OJ_AI_BUDGET);
            if (!empty($r['ok'])) {
                $v = strtolower((string)($r['data']['verdict'] ?? ''));
                $ai = $v === 'hold' ? 'hold' : 'clear';
                if ($ai === 'hold') { $x = oj_reason('ai_concern'); $x['staff'] .= ' ' . mb_substr((string)($r['data']['reason'] ?? ''), 0, 200); $reasons[] = $x; }
            } else $ai = (string)($r['error'] ?? 'error') === 'ai_busy' ? 'busy' : 'error';
        }
    }
    return ['decision' => $reasons ? 'hold' : 'clear', 'reasons' => $reasons, 'ai' => $ai, 'at' => now_iso(), 'rules' => 1];
}

/* ── Accepting by itself ───────────────────────────────────────────────────── */

/** The admin the system acts as (the setting autoActor, else the first super admin, then admin), checked live. */
function oj_actor(): ?array {
    $centre = function_exists('online_centre_name') ? online_centre_name() : '';
    $ids = []; $want = oj_settings()['actor']; if ($want !== '') $ids[] = $want;
    foreach (db_all("SELECT memberId FROM members WHERE status = 'active' AND lower(COALESCE(role,'')) IN ('super_admin','admin')
                     ORDER BY CASE lower(role) WHEN 'super_admin' THEN 0 ELSE 1 END, id LIMIT 10") as $r) $ids[] = (string)$r['memberId'];
    foreach (array_unique($ids) as $id) {
        $g = admin_cap_gate(['requesterId' => $id], 'people');
        if (!empty($g['ok']) && admin_centre_allowed($g['requester'], $centre)) return $g;
    }
    return null;
}

/** The open joining invoice's pay link, for the form's "Pay now". */
function oj_pay_for(string $memberId): ?array {
    $inv = db_row("SELECT * FROM membership_invoices WHERE memberId = ? AND status = 'open' AND purpose = 'joining' ORDER BY id DESC LIMIT 1", [$memberId]);
    if (!$inv) return null;
    return ['url' => membership_pay_url($inv), 'token' => (string)$inv['payToken'], 'total' => (int)$inv['total'],
            'text' => function_exists('fees_money_text') ? fees_money_text((int)$inv['total']) : ('₦' . number_format((int)$inv['total']))];
}

/**
 * Check one online application and, when clear, accept it there and then. Returns what the form shows:
 *   {auto, accepted, memberId, pay {url,total,text}, days}   or   {auto, accepted:false, hold:[family reasons]}
 * Anything else (a centre application, already decided) → {auto:false}.
 */
function oj_auto_accept(int $appId, string $ip = ''): array {
    $a = db_row('SELECT * FROM applications WHERE id = ? LIMIT 1', [$appId]);
    if (!$a || (string)$a['kind'] !== 'teen' || !function_exists('centre_is_online') || !centre_is_online((string)$a['centre'])) return ['auto' => false];
    if (in_array((string)$a['status'], ['accepted', 'rejected'], true)) return ['auto' => false];
    $cfg = oj_settings();
    $rev = oj_screen($a);
    if ($rev['decision'] === 'clear' && !$cfg['auto']) { $rev['decision'] = 'hold'; $rev['reasons'][] = oj_reason('auto_off'); }
    $hold = static function (array $rev) use ($appId, $a): array {
        db_update('applications', ['review' => json_encode($rev, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE), 'autoAt' => now_iso(), 'status' => 'reviewing', 'updatedAt' => now_iso()], ['id' => $appId]);
        if (function_exists('staff_inbox_alert')) {
            $alert = ['who' => (string)$a['name'], 'centre' => (string)$a['centre'], 'what' => 'Online application held for a person',
                'body' => implode(' ', array_map(static fn($r) => $r['staff'], $rev['reasons']))];
            if (function_exists('after_response')) after_response('online.held', static function () use ($alert) { staff_inbox_alert('applications', $alert); });
        }
        audit('online.auto_hold', 'system', 'APP:' . $appId, ['reasons' => array_column($rev['reasons'], 'code'), 'ai' => $rev['ai']]);
        return ['auto' => true, 'accepted' => false, 'hold' => array_values(array_unique(array_map(static fn($r) => $r['family'], $rev['reasons'])))];
    };
    if ($rev['decision'] !== 'clear') return $hold($rev);
    $g = oj_actor();
    if (!$g) { $rev['decision'] = 'hold'; $rev['reasons'][] = oj_reason('no_actor'); if (function_exists('ops_record')) ops_record('warning', 'online.auto_accept', 'No admin to act for automatic acceptance', 'Set Members → Online → acting admin.'); return $hold($rev); }
    db_update('applications', ['review' => json_encode($rev, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE), 'autoAt' => now_iso()], ['id' => $appId]);
    $res = app_convert($g, ['id' => $appId, 'ip' => $ip]);
    if (empty($res['ok'])) {
        $x = oj_reason('convert_failed'); $x['staff'] .= ' (' . (string)($res['error'] ?? 'failed') . ')';
        $rev['decision'] = 'hold'; $rev['reasons'][] = $x;
        return $hold($rev);
    }
    $mid = (string)$res['memberId'];
    audit('online.auto_accept', 'system', 'APP:' . $appId, ['memberId' => $mid, 'actingAs' => (string)$g['requester']['memberId'], 'ai' => $rev['ai']]);
    return ['auto' => true, 'accepted' => true, 'memberId' => $mid, 'confirmed' => !empty($res['confirmed']),
            'pay' => oj_pay_for($mid), 'days' => $cfg['unpaidDays']];
}

/* ── After payment: a mentor ───────────────────────────────────────────────── */

/** Called by ngg_confirm_if_ready once an online member's place is confirmed: the least-loaded online mentor. */
function oj_after_confirm(array $m): void {
    try {
        if (!function_exists('member_is_online') || !member_is_online($m)) return;
        $mid = (string)$m['memberId'];
        if (db_row("SELECT 1 x FROM mentor_assignments WHERE memberId = ? AND status = 'active' LIMIT 1", [$mid])) return;
        $pool = online_mentor_pool();
        $room = array_values(array_filter($pool['mentors'], static fn($mt) => (int)($mt['max'] ?? 0) <= 0 || (int)$mt['load'] < (int)$mt['max']));
        $g = $room ? oj_actor() : null;
        if (!$room || !$g) {
            if (function_exists('ops_record')) ops_record('warning', 'online.mentor', 'An online member has no mentor', $mid . ': ' . (!$room ? 'every online mentor is full or none exists' : 'no admin to act'));
            return;
        }
        usort($room, static fn($x, $y) => (int)$x['load'] <=> (int)$y['load']);
        $r = admin_assign_mentor(['requesterId' => (string)$g['requester']['memberId'], 'memberId' => $mid, 'mentorId' => (string)$room[0]['mentorId']]);
        if (empty($r['ok']) && function_exists('ops_record')) ops_record('warning', 'online.mentor', 'Pairing an online member failed', $mid . ': ' . (string)($r['error'] ?? 'failed'));
        else audit('online.mentor.auto', 'system', $mid, ['mentorId' => (string)$room[0]['mentorId']]);
    } catch (Throwable $e) { error_log('[oj_after_confirm] ' . $e->getMessage()); }
}

/* ── Unpaid places ─────────────────────────────────────────────────────────── */

/**
 * Daily (web_cron 'online_join'). An automatically accepted place with its first invoice still open: a reminder
 * on day 2 and on the last day; after unpaidCloseDays the invoice is voided, the member closed (inactive) and the
 * application marked lapsed. Nothing is owed. The family may apply again.
 */
function online_join_sweep(): array {
    $name = function_exists('online_centre_name') ? online_centre_name() : '';
    if ($name === '') return ['ok' => true, 'skipped' => 'no_online_centre'];
    $days = oj_settings()['unpaidDays'];
    $out = ['reminded' => 0, 'closed' => 0];
    $rows = db_all("SELECT id, ref, name, firstName, email, details, convertedMemberId, payNudges FROM applications
                    WHERE kind = 'teen' AND centre = ? AND status = 'accepted' AND COALESCE(autoAt,'') <> '' AND COALESCE(convertedMemberId,'') <> '' LIMIT 500", [$name]);
    foreach ($rows as $a) {
        $mid = (string)$a['convertedMemberId'];
        $inv = db_row("SELECT * FROM membership_invoices WHERE memberId = ? AND status = 'open' AND purpose = 'joining' ORDER BY id DESC LIMIT 1", [$mid]);
        if (!$inv) continue;
        $age = (time() - (int)strtotime((string)$inv['createdAt'])) / 86400;
        $d = safe_json((string)$a['details']); $to = strtolower((string)((is_array($d) ? ($d['parent1Email'] ?? '') : '') ?: $a['email']));
        $first = (string)($a['firstName'] ?: explode(' ', (string)$a['name'])[0]);
        if ($age >= $days) {
            db_update('membership_invoices', ['status' => 'void', 'voidReason' => 'unpaid: the online place closed after ' . $days . ' days'], ['id' => (int)$inv['id']]);
            db_exec("UPDATE members SET status = 'inactive' WHERE memberId = ? AND status = 'active'", [$mid]);
            db_update('applications', ['status' => 'lapsed', 'updatedAt' => now_iso()], ['id' => (int)$a['id']]);
            send_mail($to, 'The online place for ' . $first . ' has closed — NGG', email_template([
                'title' => 'The place has closed', 'intro' => 'We held ' . esc_html($first) . '’s online place for ' . $days . ' days.',
                'bodyHtml' => '<p style="margin:0 0 12px">The first month was not paid, so the place has closed. Nothing is owed.</p>'
                    . '<p style="margin:0">You can apply again at any time: it takes a few minutes and is checked straight away.</p>',
                'footNote' => 'Reference ' . (string)$a['ref'] . '.']));
            audit('online.unpaid_closed', 'system', $mid, ['applicationId' => (int)$a['id'], 'days' => $days]);
            $out['closed']++;
            continue;
        }
        $stage = ($age >= $days - 1) ? 2 : (($age >= 2) ? 1 : 0);
        if ($stage > (int)$a['payNudges']) {
            $left = max(1, (int)ceil($days - $age));
            send_mail($to, 'Pay to start ' . $first . '’s NGG Online membership', email_template([
                'title' => $stage === 2 ? 'Last day to start' : 'One step left',
                'intro' => esc_html($first) . ' is accepted to NGG Online.',
                'bodyHtml' => '<p style="margin:0 0 12px">The place starts when the first month is paid (' . esc_html(oj_pay_for($mid)['text'] ?? '') . '). '
                    . 'We hold it for ' . $left . ' more day' . ($left === 1 ? '' : 's') . '.</p>',
                'ctaLabel' => 'Pay now', 'ctaUrl' => membership_pay_url($inv),
                'footNote' => 'Reference ' . (string)$a['ref'] . '. The first payment is refunded in full within 7 days if no live class was attended.']));
            db_update('applications', ['payNudges' => $stage], ['id' => (int)$a['id']]);
            $out['reminded']++;
        }
    }
    // The online Membership Agreement: reminders on day 3 and day 10 (domain/mou.php).
    $out['agreementReminders'] = function_exists('mou_online_remind_sweep') ? mou_online_remind_sweep() : 0;
    return ['ok' => true] + $out;
}
