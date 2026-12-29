<?php
/**
 * The applicant's waiting room (owner, 29 Dec 2026: "members that applied and try to sign in should … get … a design
 * showing their application status with access to the lite labs so they do not seem stuck").
 *
 * An applicant has no account until they are accepted, so a sign-in only ever said "wrong details". Now the
 * reference from their acknowledgement email and the email they applied with open a PASS: a signed token (HMAC
 * with the cookie secret, application id and expiry, nothing stored) that can do exactly three things —
 * read that one application's progress, and fetch and mark Labs practice questions. It is not a session: it
 * grants no member, family or staff op, and it is never a cookie, so it cannot ride along on another request.
 *
 * Labs lite: the Maths, English and Physics Labs' own question generator (mlb_item), which is reproducible from
 * (topic, form, seed) and marks without AI — so a question needs no storage and costs nothing. The applicant
 * picks a Lab and a level; progress is kept on their device and nothing is recorded here.
 */

const APPLICANT_PASS_DAYS = 45;
const APPLICANT_LITE_ROUND = 5;

/** The acknowledgement email's button: their application, with the reference filled in. */
function applicant_room_cta(string $ref): array {
    $origin = rtrim((string)($GLOBALS['CONFIG']['app_origin'] ?? ''), '/');
    return $origin === '' ? [] : ['ctaLabel' => 'See your application', 'ctaUrl' => $origin . '/applied?ref=' . rawurlencode($ref)];
}

function applicant_secret(): string { return 'applicant-pass|' . (string)($GLOBALS['CONFIG']['cookie_secret'] ?? ''); }

function applicant_pass_make(int $appId): string {
    $exp = time() + APPLICANT_PASS_DAYS * 86400;
    $body = $appId . '.' . $exp;
    return $body . '.' . substr(hash_hmac('sha256', $body, applicant_secret()), 0, 32);
}

/** The application a pass opens, or null (malformed, forged, expired, or the application is gone). */
function applicant_pass_app(string $t): ?array {
    if (!preg_match('/^(\d{1,10})\.(\d{10})\.([a-f0-9]{32})$/', $t, $m)) return null;
    if (!hash_equals(substr(hash_hmac('sha256', $m[1] . '.' . $m[2], applicant_secret()), 0, 32), $m[3])) return null;
    if ((int)$m[2] < time()) return null;
    return db_row('SELECT * FROM applications WHERE id = ? LIMIT 1', [(int)$m[1]]) ?: null;
}

/** public.applicant.pass — reference + email → a pass. The same matching the public status lookup uses. */
function public_applicant_pass(array $p): array {
    $ref = strtoupper(trim((string)($p['ref'] ?? '')));
    $email = strtolower(trim((string)($p['email'] ?? '')));
    $no = ['ok' => false, 'error' => 'not_found', 'detail' => 'We couldn’t find an application with that reference and email. Check the email we sent when you applied.'];
    if (!filter_var($email, FILTER_VALIDATE_EMAIL)) return ['ok' => false, 'error' => 'bad_email', 'field' => 'email'];
    if (preg_match('/^NGG-[AMV]-[A-F0-9]{6,16}$/', $ref)) $a = db_row('SELECT * FROM applications WHERE ref = ? AND lower(email) = ? LIMIT 1', [$ref, $email]);
    elseif (preg_match('/^NGG-[AMV]-(\d{3,6})$/', $ref, $mm)) $a = db_row("SELECT * FROM applications WHERE id = ? AND lower(email) = ? AND (ref = '' OR ref IS NULL) LIMIT 1", [(int)$mm[1], $email]);
    else return ['ok' => false, 'error' => 'bad_ref', 'field' => 'ref', 'detail' => 'The reference looks like NGG-A-1F2E3D, from the email we sent when you applied.'];
    if (!$a) { audit('applicant.pass.fail', null, $email, ['ref' => $ref], (string)($p['ip'] ?? '')); return $no; }
    audit('applicant.pass', null, (string)$a['id'], [], (string)($p['ip'] ?? ''));
    return ['ok' => true, 't' => applicant_pass_make((int)$a['id'])] + applicant_view($a);
}

/** public.applicant.status — where the application is, as a line of steps. */
function public_applicant_status(array $p): array {
    $a = applicant_pass_app((string)($p['t'] ?? ''));
    if (!$a) return ['ok' => false, 'error' => 'pass_expired', 'detail' => 'Open your application again with your reference and email.'];
    return ['ok' => true] + applicant_view($a);
}

function applicant_view(array $a): array {
    $d = json_decode((string)($a['details'] ?? ''), true) ?: [];
    $first = trim((string)($a['name'] ?? '')); $first = explode(' ', $first)[0] ?: 'there';
    $online = !empty($d['onlineTermsVersion']) || (function_exists('centre_is_online') && centre_is_online((string)($a['centre'] ?? '')));
    $st = (string)$a['status'];
    $mid = trim((string)($a['convertedMemberId'] ?? ''));
    $m = $mid !== '' ? db_row('SELECT * FROM members WHERE memberId = ? LIMIT 1', [$mid]) : null;
    $mou = $m && function_exists('mou_current') ? mou_current($mid) : null;
    $inv = $m ? db_row("SELECT status, total FROM membership_invoices WHERE memberId = ? AND purpose = 'joining' AND status IN ('open','paid') ORDER BY id DESC LIMIT 1", [$mid]) : null;
    $chk = $m ? db_row('SELECT confirmWait, confirmedAt FROM reg_checklists WHERE memberId = ? LIMIT 1', [$mid]) : null;
    $accepted = $m !== null || in_array($st, ['accepted', 'converted'], true);
    $reviewed = $accepted || in_array($st, ['read', 'reviewing', 'waitlist', 'rejected', 'declined'], true);
    $signed = $mou && in_array((string)$mou['status'], ['awaiting_ngg', 'signed'], true);
    $paid = $inv ? (string)$inv['status'] === 'paid' : ($m !== null);   // no joining invoice (fees off): nothing to pay
    $confirmed = $m && (!$chk || (int)$chk['confirmWait'] !== 1 || (string)$chk['confirmedAt'] !== '');
    $steps = [['key' => 'received', 'label' => 'Application received', 'done' => true, 'when' => (string)$a['createdAt']],
              ['key' => 'review', 'label' => 'Being reviewed', 'done' => $reviewed]];
    $steps[] = ['key' => 'accepted', 'label' => $online ? 'Accepted to NGG Online' : 'Offered a place', 'done' => $accepted];
    if (!$online) $steps[] = ['key' => 'agreement', 'label' => 'Membership Agreement signed by a parent', 'done' => (bool)$signed];
    $steps[] = ['key' => 'payment', 'label' => 'First payment made', 'done' => $paid && $accepted];
    $steps[] = ['key' => 'in', 'label' => 'You’re in', 'done' => (bool)$confirmed];
    $now = null; foreach ($steps as $i => $s) if (!$s['done']) { $now = $i; break; }
    foreach ($steps as $i => &$s) $s['state'] = $s['done'] ? 'done' : ($i === $now ? 'now' : 'next');
    unset($s);
    $closed = in_array($st, ['rejected', 'declined'], true);
    $wait = $st === 'waitlist';
    $next = $closed ? 'This time we couldn’t offer a place. Thank you for applying: you are welcome to apply again next intake.'
        : ($wait ? 'Your centre is full right now, so you are on the waiting list. We’ll email you the moment a place opens.'
        : ($now === null ? 'You’re a member now. Sign in with your member number.'
        : ['received' => '', 'review' => 'We read every application ourselves. Most get an answer within a week.',
           'accepted' => 'We read every application ourselves. Most get an answer within a week.',
           'agreement' => 'The Membership Agreement is in your parent’s email. It takes about ten minutes on a phone.',
           'payment' => 'The link to pay is in the acceptance email. Your place is confirmed once it’s paid.',
           'in' => 'Almost there. We’ll email you the moment your place is confirmed.'][$steps[$now]['key']]));
    return ['first' => $first, 'ref' => (string)($a['ref'] ?? ''), 'centre' => (string)($a['centre'] ?? ''), 'online' => $online,
        'status' => $closed ? 'closed' : ($wait ? 'waitlist' : ($now === null ? 'member' : 'open')), 'steps' => $steps, 'next' => $next,
        'class' => (string)($d['class'] ?? ''), 'memberNumber' => $confirmed && $m ? (string)($m['displayId'] ?: $m['memberId']) : '',
        /* An online family signs its own agreement, but the place does not wait on it (domain/mou.php): not a step on
           the line, a job for the family until it is signed. */
        'agreementDue' => $online && $m !== null && $mou !== null && (string)$mou['status'] === 'awaiting_family'];
}

/* ── Labs lite ────────────────────────────────────────────────────────────── */

/** The Labs and levels an applicant can practise, the level nearest their class first. */
function applicant_lite_labs(string $class = ''): array {
    $out = [];
    $was = lab_id();
    foreach (LABS as $l) {
        if (($l['status'] ?? '') !== 'live') continue;
        lab_use($l['id']);
        $bands = array_values(array_map(static fn($b) => ['id' => $b['id'], 'name' => $b['name'], 'level' => $b['level']], mlb_bands($l['id'])));
        $out[] = ['id' => $l['id'], 'title' => $l['title'], 'icon' => $l['icon'], 'bands' => $bands, 'pick' => applicant_lite_band_for($bands, $class)];
    }
    lab_use($was);
    return $out;
}
function applicant_lite_band_for(array $bands, string $class): string {
    $want = preg_match('/^SS/i', $class) ? 'SS' : (preg_match('/^JSS/i', $class) ? 'JSS' : (preg_match('/^Primary/i', $class) ? 'Primary' : ''));
    if ($want !== '') foreach ($bands as $b) if (stripos($b['level'], $want) === 0 || stripos($b['level'], $want . ' ') !== false) return $b['id'];
    return $bands[0]['id'] ?? '';
}

/** public.labs.lite — a round of questions from one level of one Lab. */
function public_labs_lite(array $p): array {
    $a = applicant_pass_app((string)($p['t'] ?? ''));
    if (!$a) return ['ok' => false, 'error' => 'pass_expired'];
    $d = json_decode((string)($a['details'] ?? ''), true) ?: [];
    $labs = applicant_lite_labs((string)($d['class'] ?? ''));
    $labId = (string)($p['lab'] ?? '');
    $lab = array_values(array_filter($labs, static fn($l) => $l['id'] === $labId))[0] ?? null;
    if (!$lab) return ['ok' => true, 'labs' => $labs];
    $bandId = (string)($p['band'] ?? $lab['pick']);
    $was = lab_id(); lab_use($lab['id']);
    $band = array_values(array_filter(mlb_bands($lab['id']), static fn($b) => $b['id'] === $bandId))[0] ?? null;
    if (!$band) { lab_use($was); return ['ok' => false, 'error' => 'bad_band']; }
    $pool = array_values(array_filter(mlb_competencies($lab['id']), static fn($c) => $c['stage'] >= $band['from'] && $c['stage'] <= $band['to'] && mlb_available($c['id'])));
    $items = []; $seed = random_int(1, 2000000000);
    for ($k = 0; $k < 40 && count($items) < APPLICANT_LITE_ROUND && $pool; $k++) {
        $c = $pool[($seed + $k * 7919) % count($pool)];
        $it = mlb_item($c['id'], $k, $seed + $k);
        if (!$it || in_array($it['kind'] ?? '', ['theory', 'draw'], true) || !empty($it['diagram'])) continue;
        $items[] = ['id' => ['comp' => $c['id'], 'form' => (int)$it['form'], 'seed' => (int)$it['seed']], 'topic' => $c['title'], 'q' => mlb_public($it)];
    }
    lab_use($was);
    return ['ok' => true, 'labs' => $labs, 'lab' => $lab['id'], 'band' => $bandId, 'items' => $items];
}

/** public.labs.lite.mark — mark one answer by rebuilding the question from its id; the worked steps when wrong. */
function public_labs_lite_mark(array $p): array {
    if (!applicant_pass_app((string)($p['t'] ?? ''))) return ['ok' => false, 'error' => 'pass_expired'];
    $id = is_array($p['id'] ?? null) ? $p['id'] : [];
    $comp = (string)($id['comp'] ?? '');
    if (!preg_match(LAB_COMP_RE, $comp) || !mlb_available($comp)) return ['ok' => false, 'error' => 'bad_item'];
    $it = mlb_item($comp, (int)($id['form'] ?? 0), (int)($id['seed'] ?? 0));
    if (!$it) return ['ok' => false, 'error' => 'bad_item'];
    $r = mlb_mark($it, $p['answer'] ?? '');
    $choice = in_array($it['kind'] ?? '', ['mcq', 'error'], true);
    return ['ok' => true, 'right' => !empty($r['ok']), 'why' => (string)($r['why'] ?? ''), 'rule' => (string)($r['form'] ?? ''),
        'answerIndex' => $choice ? (int)($it['key'] ?? -1) : -1, 'answer' => !$choice && is_scalar($it['key'] ?? null) ? (string)$it['key'] : '',
        'steps' => empty($r['ok']) ? array_values(array_map('strval', (array)($it['steps'] ?? []))) : []];
}
