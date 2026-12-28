<?php
declare(strict_types=1);

/**
 * Summer School domain — QR-driven attendance & enrollment (Phase 1).
 *
 * Lifecycle: admin mints a batch of blank QR tokens (printed on cards BEFORE
 * anyone enrolls) → a standardized website enrollment binds a token to a new
 * student + a public handle → the profile is reachable by token or handle →
 * attendance is captured by scanning the card. Everything is gated by the
 * 'summer' capability (Summer School coordinator / super_admin) and mirrored to
 * Google Sheets by the export cron.
 */

function summer_slug(string $s): string {
    $s = strtolower(trim($s));
    $s = preg_replace('/[^a-z0-9]+/', '-', $s) ?? '';
    return trim($s, '-');
}

/** The active cohort, or null. */
function summer_current_cohort(): ?array {
    return db_row("SELECT * FROM summer_cohorts WHERE status='active' ORDER BY id DESC LIMIT 1") ?: null;
}

/** Ensure there is an active cohort; auto-create one for the current year. */
function summer_ensure_cohort(): array {
    $c = summer_current_cohort();
    if ($c) return $c;
    $year = (int)gmdate('Y');
    $cohortId = 'SUM-' . $year;
    if (!db_row('SELECT id FROM summer_cohorts WHERE cohortId = ?', [$cohortId])) {
        db_insert('summer_cohorts', ['cohortId' => $cohortId, 'year' => $year, 'name' => 'Summer ' . $year, 'startDate' => '', 'endDate' => '', 'status' => 'active', 'createdAt' => now_iso()]);
    }
    return db_row('SELECT * FROM summer_cohorts WHERE cohortId = ?', [$cohortId]);
}

function summer_student_public(array $s, bool $withAttendance = false): array {
    $out = [
        'studentId' => $s['studentId'], 'handle' => $s['handle'], 'fullName' => $s['fullName'],
        'cohortId' => $s['cohortId'], 'centre' => $s['centre'], 'track' => $s['track'],
        'photoUrl' => normalize_image_url($s['photoUrl'] ?? ''), 'status' => $s['status'] ?? 'active',
    ];
    // Archival roll-up (present once a cohort has been archived/compressed).
    if (isset($s['archivedAt']) && $s['archivedAt'] !== null && $s['archivedAt'] !== '') {
        $out['daysPresent'] = (int)($s['daysPresent'] ?? 0);
        $out['attendanceRate'] = (int)($s['attendanceRate'] ?? 0);
        $out['firstSeen'] = $s['firstSeen'] ?? '';
        $out['lastSeen'] = $s['lastSeen'] ?? '';
        $out['archivedAt'] = $s['archivedAt'];
    }
    if ($withAttendance) {
        $rows = db_all('SELECT date, checkInAt, method FROM attendance WHERE studentId = ? ORDER BY date DESC LIMIT 60', [$s['studentId']]);
        $out['attendance'] = $rows;
        $out['attendanceCount'] = count($rows);
        // Curated projects + public mentor notes (real records, admin-managed).
        if (function_exists('profile_public_extras')) $out = array_merge($out, profile_public_extras('student', (string)$s['studentId']));
    }
    return $out;
}

// ── Overview ─────────────────────────────────────────────────────────────────
function admin_summer_overview(array $p): array {
    $g = admin_cap_gate($p, 'summer'); if (!$g['ok']) return $g;
    $c = summer_ensure_cohort();
    $one = fn($sql, $a = []) => (int)(db_row($sql, $a)['c'] ?? 0);
    $today = attendance_today();
    return ['ok' => true, 'overview' => [
        'cohort'       => $c,
        'programmeDay' => programme_is_day($today),
        'today'        => $today,
        'students'     => $one("SELECT COUNT(*) c FROM summer_students WHERE cohortId=? AND status='active'", [$c['cohortId']]),
        'qrBlank'      => $one("SELECT COUNT(*) c FROM qr_codes WHERE status='blank'"),
        'qrAssigned'   => $one("SELECT COUNT(*) c FROM qr_codes WHERE status='assigned' AND cohortId=?", [$c['cohortId']]),
        'presentToday' => $one("SELECT COUNT(*) c FROM attendance WHERE cohortId=? AND date=?", [$c['cohortId'], $today]),
        'cohorts'      => db_all("SELECT cohortId, name, year, status FROM summer_cohorts ORDER BY id DESC"),
    ]];
}

/* ── Editions ─────────────────────────────────────────────────────────────────
 *
 * `summer_cohorts` is the EDITION table — one row per season of Summer School,
 * and its id is the `cohortId` that summer_students, attendance and qr_codes
 * all carry. A "cohort" in the product's vocabulary is now a GROUP within an
 * edition, which has its own table; see _lib/domain/summer-editions.php for the
 * whole vocabulary and for the ops that own this concept.
 *
 * This is the pre-edition entry point, kept because an older cached client
 * bundle still posts `action: cohort`. It DELEGATES rather than keeping a
 * second, subtly different writer: the version that lived here validated
 * nothing, stored whatever status arrived, and demoted the outgoing edition to
 * 'archived' — a status that in this system means "attendance rolled up and
 * possibly purged" (see admin_summer_cohort_archive), which nothing had
 * actually done. Two writers for one row is how those two facts came to
 * disagree.
 */
function admin_summer_cohort_upsert(array $p): array {
    return admin_summer_edition_save($p);
}

// ── QR minting (batch of blank tokens, printed before enrollment) ────────────
function admin_summer_qr_mint(array $p): array {
    $g = admin_cap_gate($p, 'summer'); if (!$g['ok']) return $g;
    $count = max(1, min(500, (int)($p['count'] ?? 0)));
    $c = summer_ensure_cohort();
    $batch = 'B-' . strtoupper(rand_hex(3));
    $made = [];
    for ($i = 0; $i < $count; $i++) {
        $token = 'SUMQR-' . strtoupper(rand_hex(4));
        // Extremely unlikely collision; skip if it happens.
        if (db_row('SELECT id FROM qr_codes WHERE token = ?', [$token])) { $i--; continue; }
        db_insert('qr_codes', ['token' => $token, 'batch' => $batch, 'cohortId' => $c['cohortId'], 'status' => 'blank', 'studentId' => '', 'assignedName' => '', 'createdAt' => now_iso(), 'assignedAt' => '']);
        $made[] = $token;
    }
    audit('summer.qr.mint', $g['requester']['memberId'], $batch, ['count' => count($made)], (string)($p['ip'] ?? ''));
    return ['ok' => true, 'batch' => $batch, 'tokens' => $made, 'count' => count($made)];
}

function admin_summer_qr_list(array $p): array {
    $g = admin_cap_gate($p, 'summer'); if (!$g['ok']) return $g;
    $where = []; $params = [];
    if (!empty($p['status'])) { $where[] = 'status = ?'; $params[] = (string)$p['status']; }
    if (!empty($p['batch'])) { $where[] = 'batch = ?'; $params[] = (string)$p['batch']; }
    if (!empty($p['q'])) { $where[] = '(token LIKE ? OR assignedName LIKE ? OR studentId LIKE ?)'; $like = '%' . (string)$p['q'] . '%'; array_push($params, $like, $like, $like); }
    $sql = 'SELECT token, batch, cohortId, status, studentId, assignedName FROM qr_codes' . ($where ? ' WHERE ' . implode(' AND ', $where) : '') . ' ORDER BY id DESC LIMIT 1000';
    $codes = db_all($sql, $params);
    $counts = ['blank' => 0, 'assigned' => 0, 'void' => 0];
    foreach (db_all("SELECT status, COUNT(*) c FROM qr_codes GROUP BY status") as $r) $counts[$r['status']] = (int)$r['c'];
    return ['ok' => true, 'codes' => $codes, 'counts' => $counts];
}

/** Void a card — a lost/damaged QR is retired so it can't be scanned. If it
 *  was bound to a student, the student is detached (they get a fresh card). */
function admin_summer_qr_void(array $p): array {
    $g = admin_cap_gate($p, 'summer'); if (!$g['ok']) return $g;
    $token = trim((string)($p['token'] ?? ''));
    $qr = db_row('SELECT * FROM qr_codes WHERE token = ? LIMIT 1', [$token]);
    if (!$qr) return ['ok' => false, 'error' => 'not_found'];
    if (!empty($qr['studentId'])) db_update('summer_students', ['token' => '', 'updatedAt' => now_iso()], ['token' => $token]);
    db_update('qr_codes', ['status' => 'void', 'studentId' => '', 'assignedName' => '', 'assignedAt' => ''], ['token' => $token]);
    audit('summer.qr.void', $g['requester']['memberId'], $token, ['was' => $qr['status'], 'student' => (string)$qr['studentId']], (string)($p['ip'] ?? ''));
    return ['ok' => true];
}

/** Reassign: move a student's binding onto a different blank card (e.g. a
 *  reprint), or bind a specific blank card to a student by id. */
function admin_summer_qr_reassign(array $p): array {
    $g = admin_cap_gate($p, 'summer'); if (!$g['ok']) return $g;
    $token = trim((string)($p['token'] ?? ''));
    $studentId = trim((string)($p['studentId'] ?? ''));
    $qr = db_row('SELECT * FROM qr_codes WHERE token = ? LIMIT 1', [$token]);
    if (!$qr) return ['ok' => false, 'error' => 'not_found'];
    if ($qr['status'] === 'void') return ['ok' => false, 'error' => 'card_void'];
    $s = db_row('SELECT * FROM summer_students WHERE studentId = ? LIMIT 1', [$studentId]);
    if (!$s) return ['ok' => false, 'error' => 'student_not_found'];
    // Free the student's old card, free any student on the target card.
    if (!empty($s['token']) && $s['token'] !== $token) db_update('qr_codes', ['status' => 'blank', 'studentId' => '', 'assignedName' => '', 'assignedAt' => ''], ['token' => $s['token']]);
    if (!empty($qr['studentId']) && $qr['studentId'] !== $studentId) db_update('summer_students', ['token' => '', 'updatedAt' => now_iso()], ['studentId' => $qr['studentId']]);
    db_update('qr_codes', ['status' => 'assigned', 'studentId' => $studentId, 'assignedName' => (string)($s['handle'] ?? $s['fullName']), 'assignedAt' => now_iso(), 'expiresAt' => summer_edition_card_expiry((string)$s['cohortId']), 'cohortId' => (string)$s['cohortId']], ['token' => $token]);
    db_update('summer_students', ['token' => $token, 'updatedAt' => now_iso()], ['studentId' => $studentId]);
    audit('summer.qr.reassign', $g['requester']['memberId'], $token, ['student' => $studentId], (string)($p['ip'] ?? ''));
    return ['ok' => true];
}

// ── Standardized enrollment (binds a QR token to a new student) ──────────────
function admin_summer_enroll(array $p): array {
    $g = admin_cap_gate($p, 'summer'); if (!$g['ok']) return $g;
    $d = $p['data'] ?? [];
    $name = trim((string)($d['fullName'] ?? ''));
    if (strlen($name) < 2) return ['ok' => false, 'error' => 'bad_name'];
    /* Date of birth is what we ask for; age is what every band, report and
     * eligibility rule downstream reads, so it is DERIVED and stored alongside.
     *
     * This path took only a typed age and never wrote dob at all — so a child
     * enrolled by an admin, or through a CSV import, had a birthday of nothing
     * while a child who registered themselves had one. The date is optional here
     * because a desk sometimes genuinely only has an age (a parent on the phone,
     * a paper list from a school), and refusing the enrolment over it would be
     * worse than an empty column. When a date IS given it wins: an age typed
     * next to a birthday that disagrees with it is a typo, not a second opinion.
     */
    $dob = trim((string)($d['dob'] ?? ''));
    if ($dob !== '' && !preg_match('/^\d{4}-\d{2}-\d{2}$/', $dob)) return ['ok' => false, 'error' => 'bad_dob'];
    $age = $dob !== '' ? dob_age($dob) : (int)($d['age'] ?? 0);
    if ($age < REG_MIN_AGE || $age > REG_MAX_AGE) return ['ok' => false, 'error' => $dob !== '' ? 'bad_dob' : 'bad_age'];
    $c = summer_ensure_cohort();

    // Pick the QR token: an explicit one (must be blank) or the oldest blank.
    $token = trim((string)($d['token'] ?? ''));
    if ($token !== '') {
        $qr = db_row("SELECT * FROM qr_codes WHERE token = ? LIMIT 1", [$token]);
        if (!$qr) return ['ok' => false, 'error' => 'qr_not_found'];
        if ($qr['status'] !== 'blank') return ['ok' => false, 'error' => 'qr_already_used'];
    } else {
        $qr = db_row("SELECT * FROM qr_codes WHERE status='blank' ORDER BY id ASC LIMIT 1");
        if (!$qr) return ['ok' => false, 'error' => 'no_qr_available'];
        $token = $qr['token'];
    }

    // Sequential studentId within the cohort: SUM-<year>-####
    $n = (int)(db_row('SELECT COUNT(*) c FROM summer_students WHERE cohortId = ?', [$c['cohortId']])['c'] ?? 0) + 1;
    $studentId = $c['cohortId'] . '-' . str_pad((string)$n, 4, '0', STR_PAD_LEFT);
    // Never an id a member account or a volunteer already signs in with.
    while (id_taken_anywhere($studentId)) $studentId = $c['cohortId'] . '-' . str_pad((string)$n, 4, '0', STR_PAD_LEFT) . '-' . strtolower(rand_hex(2));

    // Public handle = "the name assigned to the QR" — slug + short suffix, unique.
    $base = summer_slug($name) ?: 'student';
    $handle = $base . '-' . strtolower(substr($token, -4));
    if (db_row('SELECT id FROM summer_students WHERE handle = ?', [$handle])) $handle .= '-' . $n;

    $centre = substr((string)($d['centre'] ?? ''), 0, 48);
    // Waitlist when the centre is at capacity (unless an admin forces it).
    $waitlisted = empty($p['force']) && function_exists('centre_is_full') && centre_is_full($centre, $c['cohortId']);
    db_insert('summer_students', [
        'studentId' => $studentId, 'cohortId' => $c['cohortId'], 'token' => $token, 'handle' => $handle,
        'fullName' => $name, 'dob' => $dob, 'age' => $age, 'centre' => $centre,
        // The desk-enrolment path. It wrote no sex at all, so a child enrolled
        // by a coordinator was invisible to every disaggregated report even
        // after the public form started asking.
        'sex' => sex_normalise($d['sex'] ?? ''),
        'gradeLevel' => grade_normalise($d['grade'] ?? $d['gradeLevel'] ?? ''),
        'gradeAsAt' => grade_normalise($d['grade'] ?? $d['gradeLevel'] ?? '') > 0 ? gmdate('Y-m-d') : '',
        'track' => substr((string)($d['track'] ?? ''), 0, 64), 'photoUrl' => (string)($d['photoUrl'] ?? ''),
        'guardianName' => substr((string)($d['guardianName'] ?? ''), 0, 255), 'guardianPhone' => substr((string)($d['guardianPhone'] ?? ''), 0, 48),
        'parentEmail' => substr(trim((string)($d['parentEmail'] ?? '')), 0, 160),
        'status' => $waitlisted ? 'waitlisted' : 'active', 'notes' => substr((string)($d['notes'] ?? ''), 0, 2000),
        'enrolledAt' => now_iso(), 'updatedAt' => now_iso(),
    ]);
    db_update('qr_codes', ['status' => 'assigned', 'studentId' => $studentId, 'assignedName' => $handle, 'assignedAt' => now_iso(), 'expiresAt' => summer_edition_card_expiry((string)$c['cohortId']), 'cohortId' => $c['cohortId']], ['token' => $token]);
    audit('summer.enroll', $g['requester']['memberId'], $studentId, ['token' => $token, 'handle' => $handle, 'waitlisted' => $waitlisted], (string)($p['ip'] ?? ''));
    return ['ok' => true, 'studentId' => $studentId, 'handle' => $handle, 'token' => $token, 'waitlisted' => $waitlisted];
}

/** Bulk enrol students from parsed CSV rows. Each row reuses admin_summer_enroll
 *  (QR binding, capacity/waitlist, parentEmail). Returns per-row results. */
function admin_summer_import(array $p): array {
    $g = admin_cap_gate($p, 'summer'); if (!$g['ok']) return $g;
    $rows = is_array($p['rows'] ?? null) ? $p['rows'] : [];
    if (!$rows) return ['ok' => false, 'error' => 'no_rows'];
    if (count($rows) > 500) return ['ok' => false, 'error' => 'too_many_rows'];
    $ok = 0; $failed = 0; $waitlisted = 0; $results = [];
    foreach ($rows as $i => $r) {
        if (!is_array($r)) { $failed++; $results[] = ['row' => $i + 1, 'ok' => false, 'error' => 'bad_row']; continue; }
        $res = admin_summer_enroll(['requesterId' => $p['requesterId'] ?? '', 'ip' => $p['ip'] ?? '', 'data' => [
            'fullName' => (string)($r['fullName'] ?? ''), 'age' => (int)($r['age'] ?? 0),
            // Carried through so an import can supply a real birthday rather
            // than only an age that is right for one season.
            'dob' => (string)($r['dob'] ?? ''),
            'centre' => (string)($r['centre'] ?? ''), 'track' => (string)($r['track'] ?? ''),
            'guardianName' => (string)($r['guardianName'] ?? ''), 'guardianPhone' => (string)($r['guardianPhone'] ?? ''),
            'parentEmail' => (string)($r['parentEmail'] ?? ''),
        ]]);
        if (!empty($res['ok'])) { $ok++; if (!empty($res['waitlisted'])) $waitlisted++; $results[] = ['row' => $i + 1, 'ok' => true, 'studentId' => $res['studentId'], 'waitlisted' => !empty($res['waitlisted'])]; }
        else { $failed++; $results[] = ['row' => $i + 1, 'ok' => false, 'error' => $res['error'] ?? 'failed', 'name' => (string)($r['fullName'] ?? '')]; }
    }
    audit('summer.import', $g['requester']['memberId'], '', ['ok' => $ok, 'failed' => $failed], (string)($p['ip'] ?? ''));
    return ['ok' => true, 'enrolled' => $ok, 'failed' => $failed, 'waitlisted' => $waitlisted, 'results' => $results];
}

/**
 * The ADMIN shape of a student — everything the roster manages, including the
 * guardian contact details and registration state that `summer_student_public`
 * deliberately withholds.
 *
 * These are two different serializers on purpose. summer_student_public also
 * feeds /s/<handle> and the community, so a guardian's phone number must never
 * be in it. But the roster editor binds to exactly these fields, and because
 * the list endpoint was serving the public shape the editor opened blank and
 * then wrote those blanks back: a save wiped the guardian's name, phone, email
 * and notes, and `age` came through undefined so the save failed outright with
 * "Age must be 5-19". That is why nothing could be done with a child.
 */
function summer_student_admin(array $s, ?string $idExpiry = null): array {
    $out = summer_student_public($s, true);
    $out += [
        'age' => $s['age'] === null || $s['age'] === '' ? null : (int)$s['age'],
        'dob' => (string)($s['dob'] ?? ''),
        'firstName' => (string)($s['firstName'] ?? ''),
        'lastName' => (string)($s['lastName'] ?? ''),
        'guardianName' => (string)($s['guardianName'] ?? ''),
        'guardianPhone' => (string)($s['guardianPhone'] ?? ''),
        'parentEmail' => (string)($s['parentEmail'] ?? ''),
        'sex' => person_sex($s),
        'grade' => person_grade($s),
        'notes' => (string)($s['notes'] ?? ''),
        'displayId' => (string)($s['displayId'] ?? ''),
        'token' => (string)($s['token'] ?? ''),
        'regStatus' => (string)($s['regStatus'] ?? 'verified'),
        'formVersion' => (int)($s['formVersion'] ?? 0),
        'enrolledAt' => (string)($s['enrolledAt'] ?? ''),
        /* The card's expiry, so the roster shows who needs reissuing before
         * they are turned away at a gate rather than after.
         *
         * Passed in, not looked up here: this serializer is array_map'd over
         * a thousand-row roster, so a query per student would be a thousand
         * round trips on the most-used admin screen. Callers with one student
         * can omit it and pay for a single read. */
        'idExpiresAt' => $idExpiry !== null ? $idExpiry : (string)(db_row("SELECT expiresAt FROM qr_codes WHERE studentId = ? AND status = 'assigned' LIMIT 1", [(string)$s['studentId']])['expiresAt'] ?? ''),
    ];
    // Consent state at a glance: which P0 grants are on file, so the roster can
    // show who is cleared to attend without a second round trip per child.
    $granted = [];
    foreach (db_all("SELECT type, status FROM consents WHERE studentId = ? ORDER BY id", [(string)$s['studentId']]) as $c) {
        $granted[(string)$c['type']] = (string)$c['status'];
    }
    $required = array_keys(array_filter(CONSENT_TYPES, fn($m) => $m['p'] === 0));
    $out['consents'] = $granted;
    $out['consentComplete'] = count(array_filter($required, fn($t) => ($granted[$t] ?? '') === 'granted')) === count($required);
    // Everything else the family answered lives in formData — school, faculty
    // and any custom question an admin added to the builder. There are no
    // columns for those, so the roster reads them from the stored submission.
    $answers = json_decode((string)($s['formData'] ?? ''), true);
    $out['answers'] = is_array($answers) ? $answers : [];
    $out['faculty'] = (string)($out['answers']['faculty'] ?? '');
    $out['school'] = (string)($out['answers']['school'] ?? '');
    $out['schoolType'] = (string)($out['answers']['schoolType'] ?? '');
    /* The normalised form alongside the stored one. The raw value is what the
       family answered and is what the CSV export must carry; this is what the
       roster filters and counts on, so a row reading "govt" is not a third
       category on a screen that only offers two. */
    $out['schoolTypeKey'] = school_type_key($out['schoolType']);
    return $out;
}

/** How many roster rows are read before the school-type filter is applied. The
 *  filter has to happen ABOVE the serialiser's cap (see below), so this bounds
 *  what a single request will scan on a very large cohort. */
const ROSTER_SCAN_MAX = 6000;
/** How many students are serialised and returned by default, and the ceiling a
 *  caller may ask for. Serialising a row costs a consents read, so this is the
 *  expensive bound — which is exactly why the school-type filter has to be
 *  applied above it and not below. Caller-settable and clamped, the same shape
 *  as the attendance register's own `limit`. */
const ROSTER_PAGE_MAX = 1000;
const ROSTER_PAGE_MIN = 1;

/**
 * Public / private / not recorded, from whatever the family actually typed.
 *
 * The form asks this as a dropdown for a reason (see the field in
 * registration.php), but rows predating that dropdown — and rows migrated in
 * from a spreadsheet — hold free text: "public", "Public school", "govt",
 * "LGEA", "state". A filter that compared strings exactly would quietly report
 * a public/private split that omitted all of them, which is worse than not
 * offering the filter at all, because the number looks answered.
 *
 * '' means NOT RECORDED, and that is a real answer worth filtering for rather
 * than a gap to hide: the split a funder asks for is meaningless without its
 * denominator, so "how many did we never ask?" has to be askable.
 */
function school_type_key(string $raw): string {
    $v = strtolower(trim($raw));
    if ($v === '') return '';
    // Government schools, under every name a Lagos family or an old import uses.
    if (preg_match('/\b(public|govt|government|state|federal|lgea|community)\b/', $v)) return 'public';
    if (preg_match('/\b(private|priv|independent|mission|faith)\b/', $v)) return 'private';
    return 'other';   // recorded, but not one of the two — never silently a zero
}

/** The school type of a RAW roster row, without paying for the full serialiser.
 *  Reads `formData` directly, because that is where the answer lives — there is
 *  no column for it. */
function summer_row_school_type(array $r): string {
    $a = json_decode((string)($r['formData'] ?? ''), true);
    return school_type_key(is_array($a) ? (string)($a['schoolType'] ?? '') : '');
}

/**
 * The roster's facets. Every one of them is applied SERVER-side and ABOVE the
 * page cap, and they compose with AND.
 *
 * Both of those are the point. Before this the search and the school type were
 * server-side while the situation filter ran on the drawn page, so combining
 * them narrowed different populations at two different moments — "private
 * school children with no ID" filtered the private-school children the server
 * happened to return first, then hid the rest. And a filter applied below the
 * cap filters the PAGE, which the attendance register already got wrong once.
 *
 * `sql` marks the ones that are plain columns and could be pushed into the
 * query. They are NOT pushed, deliberately: every facet's count has to be
 * computed against the OTHER facets, so they all have to be evaluated in the
 * same pass over the same rows. Pushing half of them into SQL would make half
 * the counts describe a different population from the other half.
 */
const ROSTER_FACETS = ['centre', 'track', 'schoolType', 'status', 'consent', 'id', 'sex'];

/** The value of one facet for one raw roster row. '' always means "not
 *  recorded" and is a real, filterable answer rather than a gap. */
function roster_facet_value(string $facet, array $r, array $extra): string {
    switch ($facet) {
        case 'centre': return trim((string)($r['centre'] ?? ''));
        case 'track':  return trim((string)($r['track'] ?? ''));
        case 'schoolType': return summer_row_school_type($r);
        /* Two states, not five. A coordinator asks "who is still with us"; the
           exact standing (withdrawn / graduated / promoted) is on the row. */
        case 'status': return (string)($r['status'] ?? 'active') === 'active' ? 'active' : 'inactive';
        case 'consent': return $extra['consent'] ?? 'incomplete';
        /* An ID is issued or it is not. This was the reported complaint the
           roster could not answer at all. */
        case 'id': return trim((string)($r['token'] ?? '')) !== '' ? 'yes' : 'no';
        case 'sex': return strtolower(substr(trim((string)(person_sex($r) ?: '')), 0, 1));
    }
    return '';
}

/** The requested value for a facet, normalised, or null for "no filter". */
/** Facets whose values are a fixed vocabulary, and are therefore safe to
 *  lower-case. Centre and track are NOT among them: those are free text typed by
 *  an admin, "Egbeda" is the value the row holds, and lower-casing the request
 *  but not the row is a filter that silently matches nothing. */
const ROSTER_ENUM_FACETS = ['schoolType', 'status', 'consent', 'id', 'sex'];

function roster_facet_want(string $facet, $raw): ?string {
    $v = trim((string)$raw);
    if ($v === '' || strtolower($v) === 'all' || strtolower($v) === 'any') return null;
    /* 'unknown' spells the not-recorded state on the wire for the same reason it
       does on the school type: an empty string already means "no filter" in
       every other facet, so a picker where the two share a value cannot express
       the difference. Checked before the vocabulary split, because "no centre
       recorded" is as askable as "no school type recorded". */
    $low = strtolower($v);
    if ($low === 'unknown' || $low === 'none' || $low === 'blank') return '';
    if (!in_array($facet, ROSTER_ENUM_FACETS, true)) return $v;    // free text, verbatim
    if ($facet === 'schoolType') return school_type_filter_key($low);
    if ($facet === 'sex') return substr($low, 0, 1);
    return $low;
}

/** Consent completeness for a batch of students, in one query rather than one
 *  per child — the filter runs over every scanned row, not just the page. */
function roster_consent_states(array $studentIds): array {
    $ids = array_values(array_unique(array_filter(array_map('strval', $studentIds), fn($x) => $x !== '')));
    if (!$ids) return [];
    $required = array_keys(array_filter(CONSENT_TYPES, fn($m) => $m['p'] === 0));
    $granted = [];
    foreach (array_chunk($ids, 400) as $chunk) {
        $ph = implode(',', array_fill(0, count($chunk), '?'));
        foreach (db_all("SELECT studentId, type, status FROM consents WHERE studentId IN ($ph) ORDER BY id", $chunk) as $c) {
            // Append-only: the LAST row for a type is the current decision.
            $granted[(string)$c['studentId']][(string)$c['type']] = (string)$c['status'];
        }
    }
    $out = [];
    foreach ($ids as $id) {
        $g = $granted[$id] ?? [];
        $have = count(array_filter($required, fn($t) => ($g[$t] ?? '') === 'granted'));
        $out[$id] = $have === count($required) ? 'complete' : 'incomplete';
    }
    return $out;
}

function admin_summer_students_list(array $p): array {
    $g = admin_cap_gate($p, 'summer'); if (!$g['ok']) return $g;
    $c = summer_ensure_cohort();
    $cohortId = trim((string)($p['cohortId'] ?? '')) ?: $c['cohortId'];
    $where = ['cohortId = ?']; $params = [$cohortId];
    /* The printed ID (EG-26-001) as well as the internal one: it is what the
       roster's ID column shows and what is on the lanyard. */
    [$qSql, $qArgs] = sql_text_search((string)($p['q'] ?? ''), ['fullName', 'displayId', 'handle', 'studentId']);
    if ($qSql !== '') { $where[] = $qSql; foreach ($qArgs as $a) $params[] = $a; }
    $rows = db_all('SELECT * FROM summer_students WHERE ' . implode(' AND ', $where) . ' ORDER BY id DESC LIMIT ' . ROSTER_SCAN_MAX, $params);
    $total = count($rows);

    /* ── Facets ───────────────────────────────────────────────────────────
     * Evaluated once per row, then filtered and counted in the same pass. All
     * of it happens here — above the serialiser, which costs a consents read
     * per student, and above the page cap, so the answer is about the roster
     * rather than about whichever thousand rows came back first. */
    $consentOf = roster_consent_states(array_column($rows, 'studentId'));
    $want = [];
    foreach (ROSTER_FACETS as $f) {
        $w = roster_facet_want($f, $p[$f] ?? '');
        if ($w !== null) $want[$f] = $w;
    }
    $vals = [];
    foreach ($rows as $i => $r) {
        $extra = ['consent' => $consentOf[(string)$r['studentId']] ?? 'incomplete'];
        foreach (ROSTER_FACETS as $f) $vals[$i][$f] = roster_facet_value($f, $r, $extra);
    }
    /** Does row $i pass every selected facet except $skip? */
    $passes = function (int $i, ?string $skip = null) use ($want, $vals): bool {
        foreach ($want as $f => $w) {
            if ($f === $skip) continue;
            if (($vals[$i][$f] ?? '') !== $w) return false;
        }
        return true;
    };

    /* Each facet's counts are computed with the OTHER facets applied — so
     * "Public (12)" means twelve GIVEN what else is selected. Counting over the
     * whole cohort instead is the classic faceted-search trap: the option reads
     * (42), you pick it, and the table comes back empty because the 42 were
     * counted against a population your other filters had already excluded. */
    $facets = [];
    foreach (ROSTER_FACETS as $f) {
        $c2 = [];
        foreach ($rows as $i => $_) {
            if (!$passes($i, $f)) continue;
            $v = $vals[$i][$f];
            $c2[$v] = ($c2[$v] ?? 0) + 1;
        }
        // '' is a real answer (not recorded); name it on the wire.
        if (array_key_exists('', $c2)) { $c2['unknown'] = $c2['']; unset($c2['']); }
        arsort($c2);
        $facets[$f] = $c2;
    }

    $kept = [];
    foreach ($rows as $i => $r) if ($passes($i)) $kept[] = $r;
    $matched = count($kept);

    /* Blank is ABSENT, not zero. The HTTP route forwards `limit` on every
       request whether the caller set it or not, so `?? ROSTER_PAGE_MAX` never
       fires there — and `(int)''` is 0, which the clamp below would turn into a
       roster of ONE row on every unfiltered load. An op must not depend on its
       route choosing to omit a key. */
    $limRaw = $p['limit'] ?? '';
    $limit = ($limRaw === '' || $limRaw === null) ? ROSTER_PAGE_MAX
           : max(ROSTER_PAGE_MIN, min(ROSTER_PAGE_MAX, (int)$limRaw));
    $truncated = $matched > $limit;
    $page = array_slice($kept, 0, $limit);

    // One read for every card in the roster, not one per student.
    $expiryOf = [];
    if ($page) {
        $ids = array_column($page, 'studentId');
        $in = '(' . implode(',', array_fill(0, count($ids), '?')) . ')';
        foreach (db_all("SELECT studentId, expiresAt FROM qr_codes WHERE status = 'assigned' AND studentId IN $in", $ids) as $qr) {
            $expiryOf[(string)$qr['studentId']] = (string)($qr['expiresAt'] ?? '');
        }
    }
    $out = [];
    foreach ($page as $r) $out[] = summer_student_admin($r, $expiryOf[(string)$r['studentId']] ?? '');

    /* Echoed back so the screen can show what is actually in force. A filter the
       server normalised or dropped, still lit up in the UI, is how somebody
       comes to trust a number that answers a different question. */
    $applied = [];
    foreach ($want as $f => $w) $applied[$f] = $w === '' ? 'unknown' : $w;

    return ['ok' => true, 'students' => $out, 'cohortId' => $cohortId,
            'total' => $total, 'matched' => $matched, 'truncated' => $truncated,
            'applied' => $applied, 'facets' => $facets,
            /* Kept for the callers that read them before facets existed. Same
               numbers, same meaning — the school-type split, named. */
            'schoolType' => $applied['schoolType'] ?? '',
            'schoolTypes' => ['public' => $facets['schoolType']['public'] ?? 0,
                              'private' => $facets['schoolType']['private'] ?? 0,
                              'other' => $facets['schoolType']['other'] ?? 0,
                              'unknown' => $facets['schoolType']['unknown'] ?? 0]];
}

/**
 * The requested filter, or null for "no filter".
 *
 * 'unknown' is spelled out in the wire protocol rather than sent as an empty
 * string, because an empty string already means "everyone" in every other
 * filter on this screen — and a picker where "not recorded" and "no filter"
 * are the same value cannot express the difference at all.
 */
function school_type_filter_key($raw): ?string {
    $v = strtolower(trim((string)$raw));
    if ($v === '' || $v === 'all') return null;
    if ($v === 'unknown' || $v === 'none' || $v === 'blank') return '';
    $k = school_type_key($v);
    return $k === '' ? null : $k;
}

function admin_summer_student_status(array $p): array {
    $g = admin_cap_gate($p, 'summer'); if (!$g['ok']) return $g;
    $studentId = (string)($p['studentId'] ?? '');
    $status = (string)($p['status'] ?? '');
    if (!in_array($status, ['active', 'withdrawn', 'graduated', 'promoted', 'waitlisted'], true)) return ['ok' => false, 'error' => 'bad_status'];
    $n = db_update('summer_students', ['status' => $status, 'updatedAt' => now_iso()], ['studentId' => $studentId]);
    if (!$n) return ['ok' => false, 'error' => 'not_found'];
    audit('summer.student.status', $g['requester']['memberId'], $studentId, ['status' => $status], (string)($p['ip'] ?? ''));
    // Graduating a student mints their verifiable completion certificate.
    $cert = null;
    if ($status === 'graduated') { $c = student_maybe_issue_completion_cert($studentId); if ($c) $cert = ['certId' => $c['certId']]; }
    return ['ok' => true, 'cert' => $cert];
}

/** Edit an enrolled student's actual data — name, age, centre, track, guardian
 *  contact, photo, public handle, status. Only supplied fields change; each is
 *  validated the same way enrolment validates them. */
function admin_summer_student_update(array $p): array {
    $g = admin_cap_gate($p, 'summer'); if (!$g['ok']) return $g;
    $studentId = (string)($p['studentId'] ?? '');
    $s = db_row('SELECT * FROM summer_students WHERE studentId = ? LIMIT 1', [$studentId]);
    if (!$s) return ['ok' => false, 'error' => 'not_found'];
    $d = is_array($p['data'] ?? null) ? $p['data'] : [];
    $row = ['updatedAt' => now_iso()];
    /* Name. Registration collects First and Last separately; `fullName` stays
     * the authoritative composed value because search, the duplicate guard and
     * every existing row are built on it. Editing either part recomposes it,
     * so the two can never drift — an admin fixing a surname must not leave a
     * card printing the old one. A direct fullName edit is still honoured for
     * rows that predate the split. */
    $editedParts = array_key_exists('firstName', $d) || array_key_exists('lastName', $d);
    if ($editedParts) {
        $first = trim((string)($d['firstName'] ?? $s['firstName'] ?? ''));
        $last  = trim((string)($d['lastName'] ?? $s['lastName'] ?? ''));
        $whole = trim($first . ' ' . $last);
        if (strlen($whole) < 2) return ['ok' => false, 'error' => 'bad_name'];
        $row['firstName'] = substr($first, 0, 120);
        $row['lastName']  = substr($last, 0, 120);
        $row['fullName']  = substr($whole, 0, 120);
    } elseif (array_key_exists('fullName', $d)) {
        $name = trim((string)$d['fullName']);
        if (strlen($name) < 2) return ['ok' => false, 'error' => 'bad_name'];
        $row['fullName'] = substr($name, 0, 120);
    }
    if (array_key_exists('age', $d)) { $age = (int)$d['age']; if ($age < 5 || $age > 19) return ['ok' => false, 'error' => 'bad_age']; $row['age'] = $age; }
    /* Date of birth, recorded by an admin. When it is given, the age follows
       from it rather than from the age box, so the two cannot disagree. */
    if (array_key_exists('dob', $d)) {
        $dob = dob_clean((string)$d['dob']);
        if ($dob === null) return ['ok' => false, 'error' => 'bad_dob'];
        $row['dob'] = $dob;
        if ($dob !== '') { $age = dob_age($dob); if ($age < 5 || $age > 19) return ['ok' => false, 'error' => 'bad_age']; $row['age'] = $age; }
    }
    foreach (['centre' => 48, 'track' => 64, 'guardianName' => 255, 'guardianPhone' => 48, 'photoUrl' => 512, 'notes' => 2000] as $f => $max) {
        if (array_key_exists($f, $d)) $row[$f] = substr(trim((string)$d[$f]), 0, $max);
    }
    if (array_key_exists('parentEmail', $d)) {
        $em = trim((string)$d['parentEmail']);
        if ($em !== '' && !filter_var($em, FILTER_VALIDATE_EMAIL)) return ['ok' => false, 'error' => 'bad_email'];
        $row['parentEmail'] = substr($em, 0, 160);
    }
    /* Editable, and normalised on the way in. This is how a cohort registered
       before the form asked gets filled in — from the roster, one child at a
       time, rather than by asking two hundred families again. An unrecognised
       value clears the field rather than storing a fourth spelling. */
    if (array_key_exists('sex', $d)) $row['sex'] = sex_normalise($d['sex']);
    /* Editable, and re-stamped when it changes — a coordinator correcting a
       class in October is telling us what is true in October, and that is a
       different fact from what was true at registration. */
    if (array_key_exists('grade', $d) || array_key_exists('gradeLevel', $d)) {
        $n = grade_normalise($d['grade'] ?? $d['gradeLevel'] ?? '');
        $row['gradeLevel'] = $n;
        $row['gradeAsAt'] = $n > 0 ? gmdate('Y-m-d') : '';
    }
    if (array_key_exists('status', $d)) {
        if (!in_array((string)$d['status'], ['active', 'withdrawn', 'graduated', 'promoted', 'waitlisted'], true)) return ['ok' => false, 'error' => 'bad_status'];
        $row['status'] = (string)$d['status'];
    }
    if (array_key_exists('handle', $d)) {   // public identity — keep it slug-safe + unique
        $h = summer_slug((string)$d['handle']);
        if ($h === '') return ['ok' => false, 'error' => 'bad_handle'];
        if (db_row('SELECT id FROM summer_students WHERE handle = ? AND studentId != ? LIMIT 1', [$h, $studentId])) return ['ok' => false, 'error' => 'handle_taken'];
        $row['handle'] = $h;
    }
    db_update('summer_students', $row, ['studentId' => $studentId]);
    audit('summer.student.update', $g['requester']['memberId'], $studentId, ['fields' => array_keys($row)], (string)($p['ip'] ?? ''));
    return ['ok' => true, 'studentId' => $studentId];
}

/** Delete an enrolled student. Frees their QR back to the blank pool so it can
 *  be reassigned, and clears their attendance rows. History for other students
 *  is untouched. */
function admin_summer_student_delete(array $p): array {
    $g = admin_cap_gate($p, 'summer'); if (!$g['ok']) return $g;
    $studentId = (string)($p['studentId'] ?? '');
    $s = db_row('SELECT * FROM summer_students WHERE studentId = ? LIMIT 1', [$studentId]);
    if (!$s) return ['ok' => false, 'error' => 'not_found'];
    if (!empty($s['token'])) db_update('qr_codes', ['status' => 'blank', 'studentId' => '', 'assignedName' => '', 'assignedAt' => null], ['token' => (string)$s['token']]);
    db_exec('DELETE FROM attendance WHERE studentId = ?', [$studentId]);
    db_exec('DELETE FROM summer_students WHERE studentId = ?', [$studentId]);
    audit('summer.student.delete', $g['requester']['memberId'], $studentId, ['name' => (string)$s['fullName']], (string)($p['ip'] ?? ''));
    return ['ok' => true];
}

// ── Check-in state emails ────────────────────────────────────────────────────
// On a NEW check-in we send the person a note about where they stand — a nudge
// when they're building the habit, an award-focused message when they're doing
// well and a milestone is close. Sent SYNCHRONOUSLY (the production host has no
// SSH/cron), best-effort, and gated by the `checkin_state_emails` setting so an
// admin can switch it off. Default: on.
function checkin_emails_enabled(): bool {
    $v = setting_raw('checkin_state_emails');
    if ($v === null || $v === '') return true; // default on
    return !in_array(strtolower(trim($v)), ['0', 'off', 'false', 'no'], true);
}

/** Volunteer just checked in → mail them their standing. When a milestone cert
 *  was minted this very check-in, that certificate email already IS the award
 *  message, so we don't double-send here. */
function checkin_volunteer_email(array $v, int $sessions, ?array $cert): void {
    if ($cert) return; // the cert email (award) was already sent this check-in
    if (!checkin_emails_enabled()) return;
    $to = trim((string)($v['email'] ?? ''));
    if ($to === '' || !filter_var($to, FILTER_VALIDATE_EMAIL)) return;
    $first = esc_html(explode(' ', trim((string)($v['fullName'] ?? '')))[0] ?: 'there');
    $game = function_exists('volunteer_game_state')
        ? volunteer_game_state((string)$v['volunteerId'])
        : ['streak' => 0, 'points' => 0];
    $origin = rtrim((string)($GLOBALS['CONFIG']['app_origin'] ?? ''), '/');
    $url = $origin . '/volunteer';
    // Next service certificate milestone.
    $next = null; foreach (VOL_MILESTONES as $m) { if ($m > $sessions) { $next = $m; break; } }

    if ($next !== null && ($next - $sessions) <= 2) {
        // Doing well and the award is within reach — make it about the award.
        $left = $next - $sessions;
        $subject = "You're almost at your {$next}-session award";
        $html = email_template([
            'title' => 'The award is close',
            'intro' => "Checked in, {$first} — that's {$sessions} sessions of service. Just " . ($left === 1 ? 'one more' : "{$left} more") . " to unlock your {$next}-session certificate.",
            'bodyHtml' => '<p style="margin:0 0 10px">Show up ' . ($left === 1 ? 'one more time' : "{$left} more times") . ' and the certificate mints automatically — verifiable, yours to share, and it lands right here in your inbox.</p>'
                . (((int)($game['streak'] ?? 0)) > 1 ? '<p style="margin:0;color:#8A93A6;font-size:13px">Current streak: ' . (int)$game['streak'] . ' days · ' . (int)($game['points'] ?? 0) . ' service points.</p>' : ''),
            'ctaLabel' => 'See my progress →', 'ctaUrl' => $url,
        ]);
    } elseif (((int)($game['streak'] ?? 0)) > 1) {
        // On a roll — motivate, keep the streak alive.
        $subject = "Checked in — {$game['streak']}-day streak";
        $html = email_template([
            'title' => 'You showed up',
            'intro' => "Good to see you, {$first}. That's {$sessions} sessions logged and a {$game['streak']}-day streak going.",
            'bodyHtml' => '<p style="margin:0 0 10px">You keep this place in order. Every day you take the roll builds toward your next service award — come back tomorrow and keep it alive.</p>',
            'ctaLabel' => 'See my progress →', 'ctaUrl' => $url,
        ]);
    } else {
        // Gentle nudge — build the habit.
        $subject = 'Checked in — thank you';
        $html = email_template([
            'title' => 'You showed up',
            'intro' => "Good to see you, {$first}. That's {$sessions} sessions of service logged.",
            'bodyHtml' => '<p style="margin:0 0 10px">Consistency is the whole game — come back tomorrow and start a streak. Your service adds up to a certificate you can show anywhere.</p>',
            'ctaLabel' => 'See my progress →', 'ctaUrl' => $url,
        ]);
    }
    @send_mail($to, $subject, $html);
}

/** Student just checked in → mail the guardian a warm note about where their
 *  child stands: a milestone celebration, or a gentle "they made it today". */
function checkin_student_email(array $s, int $days): void {
    if (!checkin_emails_enabled()) return;
    $to = trim((string)($s['parentEmail'] ?? ''));
    if ($to === '' || !filter_var($to, FILTER_VALIDATE_EMAIL)) return;
    $first = esc_html(explode(' ', trim((string)($s['fullName'] ?? '')))[0] ?: 'your child');
    $origin = rtrim((string)($GLOBALS['CONFIG']['app_origin'] ?? ''), '/');
    $url = $origin . '/q/' . rawurlencode((string)($s['token'] ?? ''));
    $milestones = [1, 5, 10, 15, 20];

    if ($days === 1) {
        $subject = "{$first} checked in — day one";
        $intro = "{$first} just checked in for their first day at NGG Summer School.";
        $body = "<p style=\"margin:0 0 10px\">We're glad they're here. You'll get a note as they reach each milestone — the goal is a certificate of completion at the end of the programme.</p>";
    } elseif (in_array($days, $milestones, true)) {
        $subject = "{$first} has attended {$days} days";
        $intro = "{$first} just checked in — that's {$days} days at NGG Summer School.";
        $body = "<p style=\"margin:0 0 10px\">Steady attendance is how the growth compounds. {$first} is building the habit that earns the certificate of completion.</p>";
    } else {
        $subject = "{$first} checked in today";
        $intro = "{$first} arrived and checked in at NGG Summer School today.";
        $body = "<p style=\"margin:0 0 10px\">Thank you for getting them here. Every day counts toward the certificate of completion — see the days so far on their page.</p>";
    }
    $html = email_template([
        'title' => 'Checked in', 'intro' => $intro, 'bodyHtml' => $body,
        'ctaLabel' => "Open {$first}'s page →", 'ctaUrl' => $url,
        'footNote' => "You are receiving this because you are {$first}'s guardian at Next Generation Genius.",
    ]);
    @send_mail($to, $subject, $html);
}

// ── Completion certificates (verifiable, guardian-facing) ───────────────────
/** Mint a student's completion certificate once, from their attendance record,
 *  and email the guardian the verifiable link. Returns the cert row or null. */
function student_maybe_issue_completion_cert(string $studentId): ?array {
    $s = db_row('SELECT * FROM summer_students WHERE studentId = ? LIMIT 1', [$studentId]);
    if (!$s) return null;
    $existing = db_row('SELECT * FROM student_certs WHERE studentId = ? LIMIT 1', [$studentId]);
    if ($existing) return $existing; // once per student

    $days = (int)(db_row('SELECT COUNT(*) c FROM attendance WHERE studentId = ?', [$studentId])['c'] ?? 0);
    $sessionDays = (int)(db_row('SELECT COUNT(DISTINCT date) c FROM attendance WHERE cohortId = ?', [(string)$s['cohortId']])['c'] ?? 0);
    $rate = $sessionDays ? (int)round($days / $sessionDays * 100) : 0;
    $certId = 'NGGS-' . strtoupper(rand_hex(5));
    while (db_row('SELECT id FROM student_certs WHERE certId = ?', [$certId])) $certId = 'NGGS-' . strtoupper(rand_hex(5));
    db_insert('student_certs', ['certId' => $certId, 'studentId' => $studentId, 'cohortId' => (string)$s['cohortId'], 'daysPresent' => $days, 'attendanceRate' => $rate, 'issuedAt' => now_iso()]);

    $url = rtrim((string)($GLOBALS['CONFIG']['app_origin'] ?? ''), '/') . '/cert/' . $certId;
    $first = esc_html(explode(' ', trim((string)$s['fullName']))[0] ?: 'your child');
    if (!empty($s['parentEmail']) && filter_var((string)$s['parentEmail'], FILTER_VALIDATE_EMAIL)) {
        @send_mail((string)$s['parentEmail'], "{$s['fullName']}'s NGG certificate of completion", email_template([
            'title' => 'Certificate of completion',
            'intro' => "Congratulations — {$first} has completed NGG Summer School with {$days} days of attendance.",
            'bodyHtml' => '<p style="margin:0 0 10px">Their certificate is live, verifiable and yours to share — print it or link it anywhere.</p>',
            'ctaLabel' => 'Open the certificate →', 'ctaUrl' => $url,
        ]));
    }
    event_emit('student.completion', ['ref' => $studentId, 'name' => (string)$s['fullName'], 'days' => $days, 'cert' => $certId]);
    return db_row('SELECT * FROM student_certs WHERE certId = ? LIMIT 1', [$certId]);
}

/** Admin: issue completion certs in bulk for a cohort (graduated students, or
 *  all active when none are marked graduated). Returns how many were minted. */
function admin_summer_certs_issue(array $p): array {
    $g = admin_cap_gate($p, 'summer'); if (!$g['ok']) return $g;
    $c = summer_ensure_cohort();
    $cohortId = trim((string)($p['cohortId'] ?? '')) ?: $c['cohortId'];
    $status = in_array((string)($p['status'] ?? 'graduated'), ['graduated', 'active', 'promoted'], true) ? (string)($p['status'] ?? 'graduated') : 'graduated';
    $rows = db_all('SELECT studentId FROM summer_students WHERE cohortId = ? AND status = ?', [$cohortId, $status]);
    $issued = 0;
    foreach ($rows as $r) {
        if (db_row('SELECT id FROM student_certs WHERE studentId = ?', [$r['studentId']])) continue;
        if (student_maybe_issue_completion_cert((string)$r['studentId'])) $issued++;
    }
    audit('summer.certs.issue', $g['requester']['memberId'], $cohortId, ['status' => $status, 'issued' => $issued], (string)($p['ip'] ?? ''));
    return ['ok' => true, 'issued' => $issued, 'considered' => count($rows)];
}

/** Admin: revoke a certificate (student NGGS- or volunteer NGGV-). */
function admin_cert_revoke(array $p): array {
    $certId = strtoupper(trim((string)($p['certId'] ?? '')));
    /* A typing certificate is the Club's record (curriculum), not Summer School's. */
    $typing = strpos($certId, 'NGG-CLT-') === 0;
    $g = admin_cap_gate($p, $typing ? 'curriculum' : 'summer'); if (!$g['ok']) return $g;
    $on = empty($p['restore']);
    $val = $on ? now_iso() : '';
    $table = $typing ? 'typing_certs' : (strpos($certId, 'NGGV-') === 0 ? 'volunteer_certs' : 'student_certs');
    $n = db_update($table, ['revokedAt' => $val], ['certId' => $certId]);
    /* A typing certificate is also an NGG document: its verify page and its sheet say it is revoked. */
    if ($typing && $n) db_update('documents', ['status' => $on ? 'void' : 'issued', 'updatedAt' => now_iso()], ['docNo' => $certId]);
    if (!$n) return ['ok' => false, 'error' => 'not_found'];
    audit($on ? 'cert.revoke' : 'cert.restore', $g['requester']['memberId'], $certId, [], (string)($p['ip'] ?? ''));
    return ['ok' => true, 'revoked' => $on];
}

// ── Attendance punctuality settings (per member type) ───────────────────────
/** Resumption time per member type + grace, stored as one JSON blob. When
 *  disabled every check-in is simply 'present'. tzOffset is minutes east of UTC
 *  so a shared host on UTC still flags lateness against local wall-clock. */
function attendance_settings(): array {
    $cfg = setting_get('attendance');
    $p = is_array($cfg) ? $cfg : [];
    $p += ['enabled' => true, 'tzOffset' => 60, 'graceMinutes' => 10, 'resumptionByType' => [], 'closeByType' => []];
    $p['closeByType'] = is_array($p['closeByType']) ? $p['closeByType'] : [];
    /* The shipped resumption times (09:00 students, 08:30 volunteers) are the
     * inverse of the blueprint's Part VI redlines (08:30 / 09:00), so a student
     * would be flagged LATE half an hour before they were ever TARDY. Where the
     * blueprint is being enforced, fall back instead to its 1-Hour Advance
     * Resumption Protocol — 07:00 for everyone — which is the threshold those
     * redlines are the backstop for. An admin's saved values always win; this
     * only changes what an install that never set one inherits. */
    $blueprint = function_exists('policy_settings') && !empty(policy_settings()['enabled']);
    $fallback = $blueprint
        ? ['default' => '07:00', 'student' => '07:00', 'volunteer' => '07:00']
        : ['default' => '09:00', 'student' => '09:00', 'volunteer' => '08:30'];
    $p['resumptionByType'] = (array)$p['resumptionByType'] + $fallback;
    return $p;
}

function attendance_settings_save(array $in, string $by): void {
    $clean = [
        'enabled'      => !empty($in['enabled']),
        'tzOffset'     => max(-720, min(840, (int)($in['tzOffset'] ?? 60))),
        'graceMinutes' => max(0, min(180, (int)($in['graceMinutes'] ?? 10))),
    ];
    $byType = [];
    if (isset($in['resumptionByType']) && is_array($in['resumptionByType'])) {
        foreach ($in['resumptionByType'] as $type => $hhmm) {
            $type = preg_replace('/[^a-z0-9_-]/', '', strtolower((string)$type));
            $hhmm = trim((string)$hhmm);
            if ($type !== '' && preg_match('/^([01]?\d|2[0-3]):[0-5]\d$/', $hhmm)) $byType[$type] = $hhmm;
        }
    }
    $clean['resumptionByType'] = $byType;
    // Closing time per type; a blank one means sign-out is not held back.
    $close = [];
    if (isset($in['closeByType']) && is_array($in['closeByType'])) {
        foreach ($in['closeByType'] as $type => $hhmm) {
            $type = preg_replace('/[^a-z0-9_-]/', '', strtolower((string)$type));
            $hhmm = trim((string)$hhmm);
            if ($type !== '' && preg_match('/^([01]?\d|2[0-3]):[0-5]\d$/', $hhmm)) $close[$type] = $hhmm;
        }
    }
    $clean['closeByType'] = $close;
    setting_set('attendance', $clean, $by);
}

/** {status,lateMinutes} for a check-in of the given member type. `$at` is the
 *  epoch the scan actually happened — not necessarily now: a kiosk that lost
 *  its connection queues scans and flushes them later, and grading those
 *  against flush time made an 07:55 arrival late because the network came back
 *  at 09:30. Defaults to now for every live scan. */
function attendance_punctuality(string $type, ?int $at = null): array {
    $cfg = attendance_settings();
    if (empty($cfg['enabled'])) return ['status' => 'present', 'lateMinutes' => 0];
    $byType = $cfg['resumptionByType'];
    $hhmm = (string)($byType[$type] ?? $byType['default'] ?? '09:00');
    [$rh, $rm] = array_pad(array_map('intval', explode(':', $hhmm)), 2, 0);
    $resMin = $rh * 60 + $rm + (int)$cfg['graceMinutes'];
    $nowMin = attendance_minutes_at($at);
    $late = max(0, $nowMin - $resMin);
    return ['status' => $late > 0 ? 'late' : 'present', 'lateMinutes' => $late];
}

/**
 * The closing time for a type of person — 'member' for the NGG Club,
 * 'student' and 'volunteer' for Summer School — or '' when none is set.
 *
 * Signing out before it is refused. That is the rule the admin set: a
 * sign-out is the record that somebody stayed to the end, so it cannot be
 * taken at the door at eleven by a child leaving early. Somebody who does
 * leave early simply has no sign-out, and the nightly sweep treats that as
 * the policy says (no_checkout) — which is the point.
 */
function attendance_close_time(string $type): string {
    $byType = attendance_settings()['closeByType'];
    $hhmm = (string)($byType[$type] ?? $byType['default'] ?? '');
    return preg_match('/^([01]?\d|2[0-3]):[0-5]\d$/', $hhmm) ? $hhmm : '';
}

/** A refusal for a sign-out taken before closing time, or null when it may go
 *  through. `$p['earlyReason']` lets a signed-in ADMIN let somebody go early
 *  (a sick child) — never a check-in desk, which cannot override the rule. */
function attendance_checkout_refusal(string $type, int $at, array $p): ?array {
    $close = attendance_close_time($type);
    if ($close === '') return null;
    [$h, $m] = array_map('intval', explode(':', $close));
    if (attendance_minutes_at($at) >= $h * 60 + $m) return null;
    if (empty($p['gateAuthorized']) && trim((string)($p['earlyReason'] ?? '')) !== '') return null;
    return ['ok' => false, 'error' => 'too_early', 'closesAt' => $close,
            'message' => 'Sign-out opens at ' . $close . '.'];
}

/** Local wall-clock HH:MM of an epoch, on the attendance timezone. */
function attendance_clock(int $at): string {
    $min = attendance_minutes_at($at);
    return sprintf('%02d:%02d', intdiv($min, 60), $min % 60);
}

/**
 * A stored attendance time (ISO, UTC — every writer uses gmdate(...Z)) as the local wall-clock HH:MM people read.
 * Slicing characters 11–15 out of the stored string showed the UTC hour: in Lagos a child signed in at 10:12 was
 * shown to their parent as "In since 09:12" beside a correct "12 min late". '' when there is no time.
 */
function attendance_hm(?string $iso): string {
    $iso = trim((string)$iso);
    if ($iso === '') return '';
    $t = strtotime($iso);
    return $t === false ? '' : attendance_clock($t);
}

/** Minutes past local midnight at `$at` (default now). */
function attendance_minutes_at(?int $at = null): int {
    $cfg = attendance_settings();
    $local = ($at ?? time()) + (int)$cfg['tzOffset'] * 60;
    return (int)gmdate('G', $local) * 60 + (int)gmdate('i', $local);
}

/**
 * The epoch a scan happened, from a client-supplied `scannedAt`. Only the
 * kiosk sends one, and only for a scan it took while offline. Clamped to the
 * last 24 hours and never to the future, so a wrong clock or a replayed
 * payload cannot backdate attendance into an arbitrary day. Anything
 * unparseable or out of range falls back to now.
 */
function attendance_scan_time($raw): int {
    $now = time();
    if ($raw === null || $raw === '' || !is_string($raw)) return $now;
    $t = strtotime($raw);
    if ($t === false) return $now;
    if ($t > $now || $t < $now - 86400) return $now;
    return $t;
}

/** True when a DB exception is a unique/PK violation (duplicate row) rather than
 *  some other failure — lets a concurrent double-scan resolve to "already" instead
 *  of surfacing a generic error. Covers SQLite and MySQL. */
function attendance_is_dup(\Throwable $e): bool {
    if ((string)$e->getCode() === '23000') return true;
    $m = strtolower($e->getMessage());
    return strpos($m, 'unique') !== false || strpos($m, 'duplicate') !== false;
}

// ── Attendance check-in (scan a card) — used by the kiosk in Phase 2 ─────────
function summer_checkin(array $p): array {
    /* Not a Summer or volunteer card? It may be an NGG member's — a MEMQR-
       card, an older printed one, or a typed member ID (domain/checkin.php).
       Resolved before the `summer` gate because a member's roll is the
       Club's, and checkin_member() gates on that. */
    $token0 = trim((string)($p['token'] ?? ''));
    $qr0 = $token0 !== '' ? db_row("SELECT studentId FROM qr_codes WHERE token = ? AND studentId != '' LIMIT 1", [$token0]) : null;
    if (!$qr0 && ($hit = checkin_member_resolve((string)(($p['raw'] ?? '') ?: $token0)))) return checkin_member($p, $hit);
    // A desk-password KIOSK session has no staff member/cap — but the caller
    // (public gate route) has already verified the gate token + kiosk session
    // bound to it, so it passes gateAuthorized. Everyone else must hold the
    // 'summer' cap. byId records who/what took the roll for the audit trail.
    if (!empty($p['gateAuthorized'])) {
        $byId = substr((string)($p['byId'] ?? 'kiosk'), 0, 64) ?: 'kiosk';
    } else {
        $g = admin_cap_gate($p, 'summer'); if (!$g['ok']) return $g;
        $byId = (string)$g['requester']['memberId'];
    }
    $token = trim((string)($p['token'] ?? ''));
    $qr = db_row('SELECT * FROM qr_codes WHERE token = ? LIMIT 1', [$token]);
    if (!$qr || empty($qr['studentId'])) return ['ok' => false, 'error' => 'qr_unassigned'];

    /* An expired card does not open a gate.
     *
     * Enforced here rather than only shown on the card, because the printed
     * date is a courtesy and this is the control. Without it a child who
     * finished in August still scans in the following March, and a volunteer
     * who left still reads as active staff at the door — the card outliving
     * the relationship it represents is the whole risk of issuing one.
     *
     * Refused before anything is written, and the reply carries the date so
     * the desk can tell a parent "this expired on the 3rd" rather than
     * "computer says no". Reissuing is an admin action, not a desk one. */
    if (idcard_expired($qr['expiresAt'] ?? '')) {
        return ['ok' => false, 'error' => 'id_expired', 'expiredOn' => substr((string)$qr['expiresAt'], 0, 10),
                'name' => (string)($qr['assignedName'] ?? '')];
    }
    $s = db_row('SELECT * FROM summer_students WHERE studentId = ? LIMIT 1', [$qr['studentId']]);
    // gmdate() filed every scan between local midnight and the UTC offset under
    // yesterday — a real hour of every day in Lagos. attendance_today() is the
    // programme's local date, at the moment the scan was actually taken (which
    // for a queued offline scan is not the moment it reaches us).
    $at = attendance_scan_time($p['scannedAt'] ?? null);
    $today = attendance_today($at);
    $scanIso = gmdate('Y-m-d\\TH:i:s\\Z', $at);
    if (!$s) {
        // Volunteer badges check in through the same scanner.
        $v = db_row("SELECT * FROM volunteers WHERE volunteerId = ? AND status = 'active' LIMIT 1", [$qr['studentId']]);
        if (!$v) return ['ok' => false, 'error' => 'student_not_found'];
        $existing = db_row('SELECT status, lateMinutes FROM attendance WHERE studentId = ? AND date = ?', [$v['volunteerId'], $today]);
        $already = (bool)$existing;
        // A suspended or evicted person is refused before anything is written,
        // so a blocked scan leaves no record of presence.
        if (!$already) {
            $gate = policy_gate_checkin((string)$v['volunteerId'], 'volunteer');
            if (!$gate['ok']) return $gate + ['student' => volunteer_public($v)];
        }
        $cert = null;
        // On re-scan, report what was actually stored at check-in — not a fresh
        // punctuality reading against the current (later) time.
        $punc = $already
            ? ['status' => (string)($existing['status'] ?: 'present'), 'lateMinutes' => (int)($existing['lateMinutes'] ?? 0), 'redline' => 0, 'halfDay' => 0]
            : policy_punctuality('volunteer', $at);
        if (!$already) {
            try {
                db_insert('attendance', ['cohortId' => (string)($qr['cohortId'] ?? ''), 'studentId' => $v['volunteerId'], 'token' => $token, 'date' => $today, 'checkInAt' => $scanIso, 'method' => (string)($p['method'] ?? 'qr'), 'byId' => $byId, 'device' => substr((string)($p['device'] ?? ''), 0, 64), 'status' => $punc['status'], 'lateMinutes' => $punc['lateMinutes'], 'redline' => (int)$punc['redline'], 'halfDay' => (int)$punc['halfDay'], 'createdAt' => now_iso()]);
            } catch (\Throwable $e) {
                if (!attendance_is_dup($e)) throw $e;      // concurrent duplicate scan → treat as already
                $row = db_row('SELECT status, lateMinutes FROM attendance WHERE studentId = ? AND date = ?', [$v['volunteerId'], $today]);
                return ['ok' => true, 'already' => true, 'student' => volunteer_public($v), 'certIssued' => null, 'status' => (string)($row['status'] ?? 'present'), 'lateMinutes' => (int)($row['lateMinutes'] ?? 0)];
            }
            audit('volunteer.checkin', $byId, $v['volunteerId'], ['date' => $today, 'status' => $punc['status']], (string)($p['ip'] ?? ''));
            policy_on_checkin((string)$v['volunteerId'], 'volunteer', $today, $punc);
            // Service ledger: a milestone day mints the certificate right here.
            $sessions = (int)(db_row('SELECT COUNT(*) c FROM attendance WHERE studentId = ?', [$v['volunteerId']])['c'] ?? 0);
            $cert = volunteer_maybe_issue_cert($v, $sessions);
            checkin_volunteer_email($v, $sessions, $cert);
        }
        return ['ok' => true, 'already' => $already, 'student' => volunteer_public($v), 'certIssued' => $cert,
                'status' => $punc['status'], 'lateMinutes' => $punc['lateMinutes'], 'halfDay' => (int)($punc['halfDay'] ?? 0),
                'programmeDay' => programme_is_day($today), 'compliance' => policy_state((string)$v['volunteerId'], 'volunteer')];
    }
    $existing = db_row('SELECT status, lateMinutes FROM attendance WHERE studentId = ? AND date = ?', [$s['studentId'], $today]);
    $already = (bool)$existing;
    /* The season is the participant's whole relationship with the programme:
       outside their edition's dates the desk does not take them in. */
    if (!$already && ($season = summer_edition_season_refusal((string)$s['cohortId'], $today))) {
        return $season + ['student' => summer_student_public($s)];
    }
    if (!$already) {
        $gate = policy_gate_checkin((string)$s['studentId'], 'student');
        if (!$gate['ok']) return $gate + ['student' => summer_student_public($s)];
    }
    $punc = $already
        ? ['status' => (string)($existing['status'] ?: 'present'), 'lateMinutes' => (int)($existing['lateMinutes'] ?? 0), 'redline' => 0, 'halfDay' => 0]
        : policy_punctuality('student', $at);
    if (!$already) {
        try {
            db_insert('attendance', ['cohortId' => $s['cohortId'], 'studentId' => $s['studentId'], 'token' => $token, 'date' => $today, 'checkInAt' => $scanIso, 'method' => (string)($p['method'] ?? 'qr'), 'byId' => $byId, 'device' => substr((string)($p['device'] ?? ''), 0, 64), 'status' => $punc['status'], 'lateMinutes' => $punc['lateMinutes'], 'redline' => (int)$punc['redline'], 'halfDay' => (int)$punc['halfDay'], 'createdAt' => now_iso()]);
        } catch (\Throwable $e) {
            if (!attendance_is_dup($e)) throw $e;          // concurrent duplicate scan → treat as already
            $row = db_row('SELECT status, lateMinutes FROM attendance WHERE studentId = ? AND date = ?', [$s['studentId'], $today]);
            return ['ok' => true, 'already' => true, 'student' => summer_student_public($s), 'status' => (string)($row['status'] ?? 'present'), 'lateMinutes' => (int)($row['lateMinutes'] ?? 0)];
        }
        audit('summer.checkin', $byId, $s['studentId'], ['date' => $today, 'status' => $punc['status']], (string)($p['ip'] ?? ''));
        policy_on_checkin((string)$s['studentId'], 'student', $today, $punc);
        $days = (int)(db_row('SELECT COUNT(*) c FROM attendance WHERE studentId = ?', [$s['studentId']])['c'] ?? 0);
        checkin_student_email($s, $days);
    }
    return ['ok' => true, 'already' => $already, 'student' => summer_student_public($s),
            'status' => $punc['status'], 'lateMinutes' => $punc['lateMinutes'], 'halfDay' => (int)($punc['halfDay'] ?? 0),
            'programmeDay' => programme_is_day($today), 'compliance' => policy_state((string)$s['studentId'], 'student')];
}

/** Stamp a departure time on today's attendance row (optional dwell tracking).
 *  Same auth model as check-in (gate token or 'summer' cap). */
function summer_checkout(array $p): array {
    $token0 = trim((string)($p['token'] ?? ''));
    $qr0 = $token0 !== '' ? db_row("SELECT studentId FROM qr_codes WHERE token = ? AND studentId != '' LIMIT 1", [$token0]) : null;
    if (!$qr0 && ($hit = checkin_member_resolve((string)(($p['raw'] ?? '') ?: $token0)))) return checkin_member_checkout($p, $hit);
    if (!empty($p['gateAuthorized'])) {
        $byId = substr((string)($p['byId'] ?? 'kiosk'), 0, 64) ?: 'kiosk';
    } else {
        $g = admin_cap_gate($p, 'summer'); if (!$g['ok']) return $g;
        $byId = (string)$g['requester']['memberId'];
    }
    $token = trim((string)($p['token'] ?? ''));
    $qr = db_row('SELECT * FROM qr_codes WHERE token = ? LIMIT 1', [$token]);
    if (!$qr || empty($qr['studentId'])) return ['ok' => false, 'error' => 'qr_unassigned'];
    /* Deliberately NOT expiry-gated. Somebody who checked in this morning on a
     * card that expires today must still be able to check out — refusing here
     * would leave them recorded as on-site overnight, which is worse for
     * safeguarding than honouring a card for the last hour of its life. The
     * gate that matters is check-IN. */
    $sid = (string)$qr['studentId'];
    $at = attendance_scan_time($p['scannedAt'] ?? null);
    $today = attendance_today($at);
    $row = db_row('SELECT * FROM attendance WHERE studentId = ? AND date = ?', [$sid, $today]);
    if (!$row) return ['ok' => false, 'error' => 'not_checked_in'];
    if (!empty($row['checkOutAt'])) return ['ok' => true, 'already' => true, 'checkOutAt' => $row['checkOutAt']];
    $type = policy_person_type($sid) === 'volunteer' ? 'volunteer' : 'student';
    if ($no = attendance_checkout_refusal($type, $at, $p)) return $no;
    $outIso = gmdate('Y-m-d\\TH:i:s\\Z', $at);
    db_update('attendance', ['checkOutAt' => $outIso], ['id' => $row['id']]);
    policy_checkout_landed($sid, $type, $today, $byId);
    $early = trim((string)($p['earlyReason'] ?? ''));
    audit($early !== '' && attendance_close_time($type) !== '' ? 'attendance.early_checkout' : 'summer.checkout', $byId, $sid,
          ['date' => $today] + ($early !== '' ? ['reason' => mb_substr($early, 0, 200)] : []), (string)($p['ip'] ?? ''));
    $s = db_row('SELECT * FROM summer_students WHERE studentId = ? LIMIT 1', [$sid]);
    return ['ok' => true, 'already' => false, 'checkOutAt' => $outIso, 'student' => $s ? summer_student_public($s) : null];
}

/** Email guardians of students absent today (or one named student) a gentle
 *  "we missed them" nudge — the manual follow-up the at-risk list points to. */
function admin_summer_absence_alert(array $p): array {
    $g = admin_cap_gate($p, 'summer'); if (!$g['ok']) return $g;
    $c = summer_ensure_cohort();
    $cid = trim((string)($p['cohortId'] ?? '')) ?: $c['cohortId'];
    $today = attendance_today();
    $one = trim((string)($p['studentId'] ?? ''));
    // Emailing every guardian "we missed them" on a Sunday is the single
    // loudest way to lose their trust in the system. Named students still go
    // through — that is a deliberate, individual follow-up.
    if ($one === '' && !programme_is_day($today)) {
        return ['ok' => false, 'error' => 'not_a_programme_day', 'date' => $today,
                'nextDay' => programme_next_day($today), 'sent' => 0, 'skipped' => 0, 'absent' => 0];
    }
    if ($one !== '') {
        $rows = db_all("SELECT * FROM summer_students WHERE studentId = ? LIMIT 1", [$one]);
        if ($rows && !admin_centre_allowed($g['requester'], (string)($rows[0]['centre'] ?? ''))) return ['ok' => false, 'error' => 'out_of_scope'];
    } else {
        /* Active, confirmed participants with no attendance row today — in the
           requester's centres. The same set the portal counts as "not in", so
           the number on the button is the number of guardians emailed. */
        $args = [$cid, $today];
        $scope = ss3_scope_sql(admin_centre_names_in_scope($g['requester']), 'centre', $args);
        $rows = db_all("SELECT * FROM summer_students WHERE cohortId = ? AND status = 'active' AND COALESCE(NULLIF(regStatus, ''), 'verified') = 'verified'
                        AND studentId NOT IN (SELECT studentId FROM attendance WHERE date = ?)$scope ORDER BY fullName LIMIT 300", $args);
    }
    /* A bulk alert waits out its undo window (pending.php); a named child's
       follow-up is one deliberate email and goes now. */
    if ($one === '' && ($d = pending_defer('admin.summer.absence.alert', $p + ['cohortId' => $cid], 'Alert ' . count($rows) . ' guardians', count($rows)))) return $d + ['absent' => count($rows)];
    $sent = 0; $skipped = 0;
    foreach ($rows as $s) {
        $to = trim((string)($s['parentEmail'] ?? ''));
        if ($to === '' || !filter_var($to, FILTER_VALIDATE_EMAIL)) { $skipped++; continue; }
        $first = esc_html(explode(' ', trim((string)$s['fullName']))[0] ?: 'your child');
        $url = rtrim((string)($GLOBALS['CONFIG']['app_origin'] ?? ''), '/') . '/q/' . rawurlencode((string)$s['token']);
        $ok = @send_mail($to, "We missed {$first} today", email_template([
            'title' => 'We missed them today',
            'intro' => "{$first} wasn't checked in at NGG Summer School today.",
            'bodyHtml' => '<p style="margin:0 0 10px">If everything\'s okay, no need to reply — but consistent attendance is how the growth compounds, and we\'d love to see them next session.</p>',
            'ctaLabel' => "See {$first}'s attendance →", 'ctaUrl' => $url,
            'footNote' => "You are receiving this because you are {$first}'s guardian at Next Generation Genius.",
        ]));
        if ($ok) $sent++; else $skipped++;
    }
    audit('summer.absence.alert', $g['requester']['memberId'], $one ?: $cid, ['sent' => $sent, 'skipped' => $skipped], (string)($p['ip'] ?? ''));
    return ['ok' => true, 'sent' => $sent, 'skipped' => $skipped, 'absent' => count($rows)];
}

// ── Attendance analytics (Phase 2 dashboard) ────────────────────────────────
/** How many of the most recent open days each child's pattern strip shows. */
const ATT_PATTERN_DAYS = 20;
/** Consecutive open days missed before "attends badly" becomes "has stopped". */
const ATT_STOPPED_RUN = 3;

/**
 * How many children came and then stopped, per centre, over the open days the
 * register measures.
 *
 * This lives HERE, beside `ATT_STOPPED_RUN` and the register that coined it,
 * because three separate screens now report it: the admin register, the public
 * status board and the analyst's evidence. A coordinator reading "9 have
 * stopped" on the dashboard, a parent reading the same figure on the public
 * board, and a board paper quoting nine must be talking about the same nine
 * children. Two figures for one idea is how a report ends up contradicting the
 * screen it was written from, so there is one function and one threshold.
 *
 * Counts only, per centre — never a child, no name, no id, no contact. That is
 * what lets the public board call it without a second, redacted variant.
 *
 * `$onlyCentres` limits the population to those centres (empty = every centre).
 * The public board passes its own centre allow-list so the retention figure
 * describes the same centres as the rows beside it.
 *
 * Returns [] rather than zeroes when it cannot honestly be computed — no
 * programme calendar, or fewer open days so far than the run it needs. A
 * caller must treat the empty array as "not yet", not as "nobody left".
 */
function attendance_retention(array $onlyCentres = []): array {
    if (!function_exists('programme_days_elapsed')) return [];
    $days = programme_days_elapsed();
    if (!$days) return [];
    $run = ATT_STOPPED_RUN;
    $tail = array_slice($days, -$run);
    if (count($tail) < $run) return [];                 // too early in the term to say
    /* Scoped to ACTIVE STUDENTS, with no cohort filter — because that is how
     * every other figure that sits beside this is scoped (see analytics_depth,
     * which reads `summer_students WHERE status = 'active'`). Filtering by the
     * current cohort here would have made this one block describe a different
     * population from the rates next to it, and returned nothing at all
     * whenever no cohort was marked active. */
    $from = $days[0]; $to = $days[count($days) - 1];

    $only = array_values(array_filter(array_map('strval', $onlyCentres), fn($n) => $n !== ''));
    $cIn = $only ? ' AND s.centre IN (' . implode(',', array_fill(0, count($only), '?')) . ')' : '';

    // Ever present in the window, and present in the closing run. Two grouped
    // queries for the whole programme, not one per centre — the public board
    // that calls this is polled by a screen at every centre.
    $ever = []; $recent = [];
    foreach (db_all("SELECT DISTINCT a.studentId sid FROM attendance a JOIN summer_students s ON s.studentId = a.studentId
                     WHERE s.status = 'active' AND a.date >= ? AND a.date <= ?" . $cIn,
                    array_merge([$from, $to], $only)) as $r) {
        $ever[(string)$r['sid']] = true;
    }
    foreach (db_all("SELECT DISTINCT a.studentId sid FROM attendance a JOIN summer_students s ON s.studentId = a.studentId
                     WHERE s.status = 'active' AND a.date >= ?" . $cIn,
                    array_merge([$tail[0]], $only)) as $r) {
        $recent[(string)$r['sid']] = true;
    }
    $byCentre = []; $stopped = 0; $never = 0; $active = 0;
    $rosterIn = $only ? ' AND centre IN (' . implode(',', array_fill(0, count($only), '?')) . ')' : '';
    foreach (db_all("SELECT studentId, centre FROM summer_students WHERE status = 'active'" . $rosterIn, $only) as $s) {
        $id = (string)$s['studentId']; $cn = (string)($s['centre'] ?? '') ?: '(no centre)';
        $byCentre[$cn] = $byCentre[$cn] ?? ['centre' => $cn, 'children' => 0, 'stopped' => 0, 'neverCame' => 0];
        $byCentre[$cn]['children']++; $active++;
        if (!isset($ever[$id])) { $byCentre[$cn]['neverCame']++; $never++; continue; }
        if (!isset($recent[$id])) { $byCentre[$cn]['stopped']++; $stopped++; }
    }
    foreach ($byCentre as &$row) {
        $row['stoppedPct'] = $row['children'] > 0 ? round($row['stopped'] / $row['children'] * 100, 1) : 0.0;
        $row['stillComing'] = max(0, $row['children'] - $row['stopped'] - $row['neverCame']);
    }
    unset($row);
    usort($byCentre, fn($x, $y) => $y['stoppedPct'] <=> $x['stoppedPct']);
    return [
        'stoppedRun' => $run, 'openDays' => count($days), 'from' => $from, 'to' => $to,
        'children' => $active, 'stopped' => $stopped, 'neverCame' => $never,
        'stillComing' => max(0, $active - $stopped - $never),
        'stoppedPct' => $active > 0 ? round($stopped / $active * 100, 1) : 0.0,
        'byCentre' => array_values($byCentre),
    ];
}

function admin_summer_attendance(array $p): array {
    $g = admin_cap_gate($p, 'summer'); if (!$g['ok']) return $g;
    $c = summer_ensure_cohort();
    $cid = trim((string)($p['cohortId'] ?? '')) ?: $c['cohortId'];
    $today = attendance_today();
    $one = fn($sql, $a = []) => (int)(db_row($sql, $a)['c'] ?? 0);
    $prog = programme_settings();
    $isProgrammeDay = programme_is_day($today, $prog);

    /* The denominator for a rate is the number of days the programme RAN, not
     * the number of days somebody happened to scan. With no calendar set those
     * are the same thing and this falls back to the old count; with one set,
     * a closed day two people wandered into stops dragging everyone's rate
     * down, and a scheduled day nobody attended stops being invisible.
     * All cohort counts JOIN summer_students so volunteer check-ins (which
     * share the attendance table, keyed by volunteerId) never skew student
     * figures. */
    $scannedDays = $one("SELECT COUNT(DISTINCT a.date) c FROM attendance a JOIN summer_students s ON s.studentId = a.studentId WHERE a.cohortId = ?", [$cid]);
    $programmeDays = !empty($prog['enabled']) ? programme_days_elapsed($today, $prog) : [];

    /* An explicit date range, for the questions a term-to-date figure cannot
     * answer: how was last week, what happened on that one bad Tuesday, is the
     * dip since half term real. Clamped INSIDE the term — a range reaching back
     * before the programme opened would count days it was shut as days a child
     * missed, which is the same mistake the calendar exists to prevent.
     *
     * Absent both, the window is the term as configured on the programme page.
     * That is where the dates already live, and it does not move underfoot. */
    $ymd = fn($v) => preg_match('/^\d{4}-\d{2}-\d{2}$/', (string)$v) === 1 ? (string)$v : '';
    $from = $ymd($p['from'] ?? ''); $to = $ymd($p['to'] ?? '');
    if ($from !== '' && $to !== '' && $from > $to) [$from, $to] = [$to, $from];
    $ranged = $from !== '' || $to !== '';
    $windowDays = $programmeDays;
    if ($ranged && $windowDays) {
        if ($from !== '') $windowDays = array_values(array_filter($windowDays, fn($d) => $d >= $from));
        if ($to !== '')   $windowDays = array_values(array_filter($windowDays, fn($d) => $d <= $to));
    }
    $winFrom = $windowDays ? $windowDays[0] : $from;
    $winTo   = $windowDays ? $windowDays[count($windowDays) - 1] : ($to !== '' ? $to : $today);
    $sessionDays = !empty($prog['enabled']) ? count($windowDays) : $scannedDays;
    $activeStudents = $one("SELECT COUNT(*) c FROM summer_students WHERE cohortId = ? AND status = 'active'", [$cid]);
    $presentToday = $one("SELECT COUNT(DISTINCT a.studentId) c FROM attendance a JOIN summer_students s ON s.studentId = a.studentId WHERE a.cohortId = ? AND a.date = ?", [$cid, $today]);

    /* The bar series. Unranged it is the last 14 calendar days including the
     * closed ones, each tagged — a flat Sunday has to read as "closed", not as
     * a collapse. Ranged it is the days the range actually covers.
     *
     * One grouped query instead of one per day: fourteen round trips to draw
     * fourteen bars, and up to thirty once a range could widen it. */
    $seriesFrom = $ranged && $winFrom !== '' ? $winFrom : gmdate('Y-m-d', (int)strtotime($today . ' 00:00:00 UTC') - 13 * 86400);
    $seriesTo   = $ranged && $winTo !== '' ? $winTo : $today;
    $presentPerDay = [];
    foreach (db_all("SELECT a.date d, COUNT(DISTINCT a.studentId) c
                     FROM attendance a JOIN summer_students s ON s.studentId = a.studentId
                     WHERE a.cohortId = ? AND a.date >= ? AND a.date <= ? GROUP BY a.date", [$cid, $seriesFrom, $seriesTo]) as $r) {
        $presentPerDay[(string)$r['d']] = (int)$r['c'];
    }
    $days = [];
    $t = (int)strtotime($seriesFrom . ' 00:00:00 UTC');
    $tEnd = (int)strtotime($seriesTo . ' 00:00:00 UTC');
    // Bounded: a mistyped year must not walk a thousand bars into the page.
    $span = (int)floor(($tEnd - $t) / 86400) + 1;
    if ($span > 45) { $t = $tEnd - 44 * 86400; }
    for (; $t <= $tEnd; $t += 86400) {
        $d = gmdate('Y-m-d', $t);
        $days[] = ['date' => $d, 'present' => $presentPerDay[$d] ?? 0, 'programmeDay' => programme_is_day($d, $prog)];
    }

    /* Per-student rollup: total present, last seen, attendance rate.
     *
     * Scoped and capped. This returned every active student in the cohort —
     * fine at 600, about 900ms and several megabytes at 20,000, on a screen a
     * coordinator refreshes all morning. The rate is computed in PHP, so the
     * sort cannot move into SQL; what CAN move is how many rows leave the
     * building. The list is ordered lowest-attendance-first and the useful end
     * is the front of it, so a cap loses the children nobody needed to look at.
     * `centre` narrows it properly for anyone working one site. */
    $wantCentre = trim((string)($p['centre'] ?? ''));
    $cap = max(20, min(1000, (int)($p['limit'] ?? 300)));
    $sql = "SELECT studentId, fullName, handle, track, centre FROM summer_students WHERE cohortId = ? AND status = 'active'";
    $args = [$cid];
    if ($wantCentre !== '') { $sql .= ' AND centre = ?'; $args[] = $wantCentre; }
    $students = db_all($sql . ' ORDER BY fullName', $args);
    $roster = [];
    // One query per rollup instead of four per student — a 600-student cohort
    // was 2,400 round trips to draw one table.
    $presentBy = []; $lastBy = []; $halfBy = []; $lateBy = [];
    /* Bounded to the SAME days the rate is out of.
     *
     * This counted every scan ever filed against the cohort, against a
     * denominator of programme days — so a scan on a closed day, or one from
     * outside a chosen range, pushed the numerator past the denominator and the
     * rate came out over 100%. The min() below capped it, which turned a
     * counting error into a silent, confident "100%". Numerator and denominator
     * now cover the same dates and the cap is only a backstop. */
    $rollSql = "SELECT studentId, COUNT(DISTINCT date) c, MAX(date) last, SUM(halfDay) half, SUM(redline) late FROM attendance WHERE cohortId = ?";
    $rollArgs = [$cid];
    if ($winFrom !== '' && $winTo !== '') { $rollSql .= ' AND date >= ? AND date <= ?'; $rollArgs[] = $winFrom; $rollArgs[] = $winTo; }
    foreach (db_all($rollSql . ' GROUP BY studentId', $rollArgs) as $r) {
        $presentBy[(string)$r['studentId']] = (int)$r['c'];
        $lastBy[(string)$r['studentId']] = (string)($r['last'] ?? '');
        $halfBy[(string)$r['studentId']] = (int)($r['half'] ?? 0);
        $lateBy[(string)$r['studentId']] = (int)($r['late'] ?? 0);
    }
    $todayBy = [];
    foreach (db_all("SELECT studentId FROM attendance WHERE date = ?", [$today]) as $r) $todayBy[(string)$r['studentId']] = true;
    $stateBy = policy_states_for(array_map(fn($s) => (string)$s['studentId'], $students), 'student');

    /* THE SHAPE OF THE ABSENCE, NOT JUST HOW MUCH OF IT.
     *
     * A rate hides the difference between the two children a coordinator most
     * needs to tell apart: one who comes three days a week, every week, and one
     * who came every day for a fortnight and then stopped. Both land on 60%,
     * one needs a timetable conversation and the other has left the programme
     * — and the register showed the same number for each, with a "last seen"
     * date the reader had to do arithmetic on to notice.
     *
     * So each child carries the last few open days as a pattern, and the run of
     * open days they have missed at the end of it. `missedRun` is the number a
     * coordinator can act on directly: "missed the last six days" needs no
     * subtraction and no calendar. */
    $patternDays = array_slice($windowDays ?: [], -ATT_PATTERN_DAYS);
    $marks = [];
    if ($patternDays) {
        $pFrom = $patternDays[0]; $pTo = $patternDays[count($patternDays) - 1];
        foreach (db_all("SELECT a.studentId sid, a.date d, a.status st, a.halfDay hd
                         FROM attendance a JOIN summer_students s ON s.studentId = a.studentId
                         WHERE s.cohortId = ? AND a.date >= ? AND a.date <= ?", [$cid, $pFrom, $pTo]) as $r) {
            $marks[(string)$r['sid']][(string)$r['d']] =
                ((int)($r['hd'] ?? 0) === 1) ? 'half' : (((string)$r['st'] === 'late') ? 'late' : 'in');
        }
    }
    $patternOf = function (string $id) use ($patternDays, $marks) {
        $mine = $marks[$id] ?? [];
        $out = []; $run = 0; $ended = false;
        foreach ($patternDays as $d) $out[] = $mine[$d] ?? 'out';
        // Counted from the most recent day backwards: the run that is still open.
        for ($i = count($out) - 1; $i >= 0; $i--) {
            if ($out[$i] === 'out') { if (!$ended) $run++; }
            else { $ended = true; break; }
        }
        return ['pattern' => $out, 'missedRun' => $run];
    };
    foreach ($students as $s) {
        $id = (string)$s['studentId'];
        $cnt = $presentBy[$id] ?? 0;
        // A half-day is half an attendance (§ Musing Period), so it must not
        // score the same as a full day in the rate the coordinator reads.
        $credited = max(0, $cnt - ($halfBy[$id] ?? 0) * 0.5);
        $pat = $patternOf($id);
        $roster[] = [
            'studentId' => $id, 'fullName' => $s['fullName'], 'handle' => $s['handle'],
            'track' => $s['track'], 'centre' => $s['centre'], 'present' => $cnt,
            'halfDays' => $halfBy[$id] ?? 0, 'lates' => $lateBy[$id] ?? 0,
            'pattern' => $pat['pattern'], 'missedRun' => $pat['missedRun'],
            /* Came at some point and has since stopped. Distinct from "never
               appeared" (never started) and from a low rate (may still be
               coming). This is the one a coordinator phones home about. */
            'stopped' => $cnt > 0 && $pat['missedRun'] >= ATT_STOPPED_RUN,
            'lastSeen' => $lastBy[$id] ?? '', 'presentToday' => isset($todayBy[$id]),
            'rate' => $sessionDays ? (int)round(min($credited, $sessionDays) / $sessionDays * 100) : 0,
            'state' => $stateBy[$id]['state'] ?? 'clear',
            'absences' => $stateBy[$id]['absences'] ?? 0,
        ];
    }
    // Lowest attendance first, so at-risk students surface immediately.
    usort($roster, fn($a, $b) => $a['rate'] <=> $b['rate']);
    // At-risk: only meaningful once a few sessions have run. Computed BEFORE
    // the cap and capped separately — it is the actionable list, and silently
    // truncating it with the roster would hide exactly the children it exists
    // to surface.
    $atRiskAll = $sessionDays >= 3 ? array_values(array_filter($roster, fn($r) => $r['rate'] < 50)) : [];
    $atRisk = array_slice($atRiskAll, 0, $cap);
    $rosterTotal = count($roster);

    /* How many children each filter would show, counted over the WHOLE roster
     * before the cap. The filters were an unlabelled dropdown, so choosing one
     * was the only way to find out whether it had anything in it — and on a
     * capped list the answer could be "none" for a reason that was not true.
     * `never` is its own scenario because a child who has not appeared once is
     * a different problem from one attending badly, and 0% hid inside "under
     * 50%" with everybody else. */
    $scenarios = [
        'all'     => $rosterTotal,
        'present' => count(array_filter($roster, fn($r) => $r['presentToday'])),
        'absent'  => count(array_filter($roster, fn($r) => !$r['presentToday'])),
        'atrisk'  => count($atRiskAll),
        'never'   => count(array_filter($roster, fn($r) => ($r['present'] ?? 0) === 0)),
        /* Came, then stopped. It hid inside "under 50%" alongside every child
           who merely attends three days a week — and those two need opposite
           responses, so one count for both was one count too few. */
        'stopped' => count(array_filter($roster, fn($r) => !empty($r['stopped']))),
        'stopped' => count(array_filter($roster, fn($r) => !empty($r['stopped']))),
        'late'    => count(array_filter($roster, fn($r) => ($r['lates'] ?? 0) > 0)),
        'half'    => count(array_filter($roster, fn($r) => ($r['halfDays'] ?? 0) > 0)),
        'flagged' => count(array_filter($roster, fn($r) => ($r['state'] ?? 'clear') !== 'clear')),
        'perfect' => count(array_filter($roster, fn($r) => ($r['rate'] ?? 0) >= 100)),
    ];

    /* THE SEARCH AND THE SITUATION FILTER RUN HERE, BEFORE THE CAP.
     *
     * They used to run in the browser, on rows this function had already sorted
     * lowest-rate-first and cut to 300 — so the filters were only as good as
     * that slice. On a real cohort the chip read "47 attending every day" beside
     * an empty table, because the three hundred worst rates contain nobody on
     * 100%; and typing a child's name found nothing whenever that child was not
     * among the worst three hundred. The controls looked live and answered a
     * different question from the one on screen.
     *
     * The counts above are still taken over the WHOLE roster, so a chip always
     * says how many exist rather than how many happen to be in the page. */
    $q = mb_strtolower(trim((string)($p['q'] ?? '')));
    $scenario = (string)($p['scenario'] ?? 'all');
    $match = function (array $r) use ($scenario) {
        switch ($scenario) {
            case 'present': return !empty($r['presentToday']);
            case 'absent':  return empty($r['presentToday']);
            case 'never':   return ($r['present'] ?? 0) === 0;
            case 'stopped': return !empty($r['stopped']);
            case 'stopped': return !empty($r['stopped']);
            case 'atrisk':  return ($r['rate'] ?? 0) < 50;
            case 'late':    return ($r['lates'] ?? 0) > 0;
            case 'half':    return ($r['halfDays'] ?? 0) > 0;
            case 'flagged': return ($r['state'] ?? 'clear') !== 'clear';
            case 'perfect': return ($r['rate'] ?? 0) >= 100;
            default:        return true;
        }
    };
    $filtered = [];
    foreach ($roster as $r) {
        if (!$match($r)) continue;
        if ($q !== '') {
            $hay = mb_strtolower(($r['fullName'] ?? '') . ' ' . ($r['studentId'] ?? '') . ' '
                . ($r['handle'] ?? '') . ' ' . ($r['track'] ?? '') . ' ' . ($r['centre'] ?? ''));
            if (mb_strpos($hay, $q) === false) continue;
        }
        $filtered[] = $r;
    }
    /* Sorted the way the reader asked. Lowest-rate-first is the right default —
     * the useful end of an attendance register is the bottom — but it makes the
     * table useless for "did Adaeze come yesterday", which is the other half of
     * what this screen is for. */
    $sort = (string)($p['sort'] ?? 'rate');
    if ($sort === 'name')      usort($filtered, fn($x, $y) => strcasecmp((string)$x['fullName'], (string)$y['fullName']));
    elseif ($sort === 'seen')  usort($filtered, fn($x, $y) => strcmp((string)$y['lastSeen'], (string)$x['lastSeen']));
    elseif ($sort === 'best')  usort($filtered, fn($x, $y) => $y['rate'] <=> $x['rate']);
    $rosterMatched = count($filtered);
    $roster = array_slice($filtered, 0, $cap);

    /* Recent check-ins, with volunteers NAMED.
     *
     * A volunteer's badge QR carries the cohort id, so their scans have always
     * matched this query — and the join was to summer_students only, so every
     * one of them rendered as a bare VOL-MEN-26-001 with no name and nothing
     * saying it was a member of staff rather than a child whose record had gone
     * missing. Both are resolved now, and each row says which it is. */
    $recent = db_all("SELECT a.studentId, a.date, a.checkInAt, a.method, a.status, s.fullName
                      FROM attendance a LEFT JOIN summer_students s ON s.studentId = a.studentId
                      WHERE a.cohortId = ? ORDER BY a.checkInAt DESC LIMIT 25", [$cid]);
    $unnamed = [];
    foreach ($recent as $r) if (($r['fullName'] ?? null) === null) $unnamed[] = (string)$r['studentId'];
    $volNames = [];
    if ($unnamed) {
        $in = '(' . implode(',', array_fill(0, count($unnamed), '?')) . ')';
        foreach (db_all("SELECT volunteerId, fullName, role FROM volunteers WHERE volunteerId IN $in", $unnamed) as $v) {
            $volNames[(string)$v['volunteerId']] = ['name' => (string)$v['fullName'], 'role' => (string)$v['role']];
        }
    }
    foreach ($recent as &$r) {
        $id = (string)$r['studentId'];
        if (($r['fullName'] ?? null) !== null) { $r['kind'] = 'student'; $r['role'] = ''; continue; }
        $v = $volNames[$id] ?? null;
        $r['kind'] = $v ? 'volunteer' : 'unknown';
        $r['fullName'] = $v ? $v['name'] : '';
        $r['role'] = $v ? $v['role'] : '';
    }
    unset($r);

    return ['ok' => true, 'attendance' => [
        'cohort' => $c, 'today' => $presentToday, 'sessionDays' => $sessionDays,
        'activeStudents' => $activeStudents,
        // Nobody is absent on a day the programme does not run. This is the
        // whole point of the calendar: a Sunday used to report the entire
        // cohort absent and email every guardian about it.
        'absentToday' => $isProgrammeDay ? max(0, $activeStudents - $presentToday) : 0,
        'days' => $days, 'roster' => $roster, 'atRisk' => $atRisk, 'recent' => $recent,
        'scenarios' => $scenarios,
        /* The window, named. A bare "Rate" column against an unstated span is
         * the main reason this screen was hard to read: the reader could not
         * tell whether 62% meant the term or the last fortnight. */
        'window' => ['from' => $winFrom, 'to' => $winTo, 'days' => $sessionDays,
                     'ranged' => $ranged, 'scope' => $ranged ? 'range' : (!empty($prog['enabled']) ? 'term' : 'observed')],
        // Say what was left out. A truncated list that does not admit it reads
        // as "this is everyone", which is the wrong thing to believe about an
        // attendance register.
        'rosterTotal' => $rosterTotal, 'rosterMatched' => $rosterMatched,
        'rosterCap' => $cap, 'rosterCentre' => $wantCentre,
        'q' => $q, 'scenario' => $scenario, 'sort' => $sort,
        /* The centre list comes from the CATALOGUE, not from the rows.
         * It was derived in the browser from the roster — which this function
         * has already narrowed to the chosen centre — so picking Egbeda left
         * Egbeda as the only option and there was no way to move to another
         * centre without clearing the filter first. */
        'centres' => centre_names_for_programme('summer'),
        'atRiskTotal' => count($atRiskAll),
        'programme' => [
            'enabled' => !empty($prog['enabled']),
            'isProgrammeDay' => $isProgrammeDay,
            'today' => $today,
            'nextDay' => programme_next_day($today, $prog),
            'scannedDays' => $scannedDays,
            'termStart' => (string)$prog['startDate'], 'termEnd' => (string)$prog['endDate'],
            'remaining' => !empty($prog['enabled']) ? max(0, count(programme_days_between((string)$prog['startDate'], (string)$prog['endDate'], $prog)) - $sessionDays) : 0,
        ],
    ]];
}

/**
 * One day, named: who was in, who was not, and who was late.
 *
 * The fourteen-bar chart could tell a coordinator that Tuesday was thin and
 * nothing else. The follow-up question is always the same one — WHICH children
 * — and answering it meant exporting the register and reading dates by eye.
 *
 * Volunteers are here too, in their own list, because "the centre was half
 * empty on Tuesday" and "two instructors did not come on Tuesday" are the same
 * morning and usually the same story.
 */
function admin_summer_attendance_day(array $p): array {
    $g = admin_cap_gate($p, 'summer'); if (!$g['ok']) return $g;
    $date = trim((string)($p['date'] ?? ''));
    if (!preg_match('/^\d{4}-\d{2}-\d{2}$/', $date)) return ['ok' => false, 'error' => 'bad_date'];
    $c = summer_ensure_cohort();
    $cid = trim((string)($p['cohortId'] ?? '')) ?: (string)$c['cohortId'];
    $centre = trim((string)($p['centre'] ?? ''));
    $prog = programme_settings();
    $isDay = programme_is_day($date, $prog);

    // Everyone marked on the day, with how they were marked.
    $marks = [];
    foreach (db_all('SELECT studentId, status, lateMinutes, halfDay, checkInAt, method FROM attendance WHERE date = ?', [$date]) as $r) {
        $marks[(string)$r['studentId']] = $r;
    }

    $mk = function (array $row, string $id, string $name, string $extra) use ($marks) {
        $m = $marks[$id] ?? null;
        return $row + [
            'name' => $name, 'meta' => $extra,
            'in' => $m !== null,
            'status' => $m ? ((string)$m['status'] ?: 'present') : 'absent',
            'lateMinutes' => $m ? (int)($m['lateMinutes'] ?? 0) : 0,
            'halfDay' => $m ? ((int)($m['halfDay'] ?? 0) === 1) : false,
            'at' => $m ? attendance_hm((string)($m['checkInAt'] ?? '')) : '',
            'method' => $m ? (string)($m['method'] ?? '') : '',
        ];
    };

    $sSql = "SELECT studentId, fullName, track, centre FROM summer_students WHERE cohortId = ? AND status = 'active'";
    $sArgs = [$cid];
    if ($centre !== '') { $sSql .= ' AND centre = ?'; $sArgs[] = $centre; }
    $students = [];
    foreach (db_all($sSql . ' ORDER BY fullName', $sArgs) as $s) {
        $students[] = $mk(['id' => (string)$s['studentId'], 'centre' => (string)$s['centre']],
            (string)$s['studentId'], (string)$s['fullName'], (string)($s['track'] ?? ''));
    }

    /* A volunteer who joined AFTER this date was not absent from it. Same rule
     * as the rate: nobody is marked missing from a day they had not started. */
    $volunteers = [];
    $vSql = "SELECT volunteerId, fullName, role, centre, createdAt FROM volunteers WHERE status = 'active'";
    $vArgs = [];
    if ($centre !== '') { $vSql .= ' AND centre = ?'; $vArgs[] = $centre; }
    foreach (db_all($vSql . ' ORDER BY fullName', $vArgs) as $v) {
        $joined = substr((string)($v['createdAt'] ?? ''), 0, 10);
        if ($joined !== '' && $joined > $date) continue;
        $volunteers[] = $mk(['id' => (string)$v['volunteerId'], 'centre' => (string)$v['centre'], 'joined' => $joined],
            (string)$v['volunteerId'], (string)$v['fullName'], (string)($v['role'] ?? ''));
    }

    $count = function (array $rows) {
        $in = 0; $late = 0; $half = 0;
        foreach ($rows as $r) { if ($r['in']) { $in++; if ($r['status'] === 'late') $late++; if ($r['halfDay']) $half++; } }
        return ['total' => count($rows), 'in' => $in, 'out' => max(0, count($rows) - $in),
                'late' => $late, 'onTime' => max(0, $in - $late), 'halfDays' => $half];
    };

    return ['ok' => true, 'day' => [
        'date' => $date, 'programmeDay' => $isDay, 'centre' => $centre,
        /* Nobody is absent from a day the programme did not run. The lists are
         * still returned — a scan on a closed day is worth seeing — but the
         * screen must not call the rest of the cohort missing. */
        'students' => $students, 'volunteers' => $volunteers,
        'studentCounts' => $count($students), 'volunteerCounts' => $count($volunteers),
    ]];
}

// ── Archival + compression (end of summer) ──────────────────────────────────
/**
 * Roll each student's attendance up onto their row, mark the cohort archived,
 * and (optionally) compress by deleting the now-summarized granular check-ins.
 * The summary keeps the cohort's data reusable for NGG Club enrollment without
 * retaining every scan.
 */
function admin_summer_cohort_archive(array $p): array {
    $g = admin_cap_gate($p, 'summer'); if (!$g['ok']) return $g;
    $cohortId = trim((string)($p['cohortId'] ?? '')) ?: summer_ensure_cohort()['cohortId'];
    $compress = !empty($p['compress']);
    $c = db_row('SELECT * FROM summer_cohorts WHERE cohortId = ?', [$cohortId]);
    if (!$c) return ['ok' => false, 'error' => 'not_found'];

    $students = db_all("SELECT studentId FROM summer_students WHERE cohortId = ?", [$cohortId]);
    // How many student check-ins remain (the source the rollup reads). If a prior
    // compress already purged them, re-running the rollup would overwrite the
    // preserved per-student summary with zeros — so refuse when nothing's left.
    $studentRows = (int)(db_row("SELECT COUNT(*) c FROM attendance a JOIN summer_students s ON s.studentId = a.studentId WHERE a.cohortId = ?", [$cohortId])['c'] ?? 0);
    $archivedAlready = ((string)($c['status'] ?? '') === 'archived');
    if ($archivedAlready && $studentRows === 0) {
        return ['ok' => true, 'cohortId' => $cohortId, 'students' => count($students), 'alreadyArchived' => true, 'compressed' => false, 'purged' => 0,
                'note' => 'Cohort already archived — the stored summary was left untouched.'];
    }

    // Student-only session days (volunteers share the table but must not skew rates).
    $sessionDays = (int)(db_row("SELECT COUNT(DISTINCT a.date) c FROM attendance a JOIN summer_students s ON s.studentId = a.studentId WHERE a.cohortId = ?", [$cohortId])['c'] ?? 0);
    $now = now_iso();
    foreach ($students as $s) {
        $r = db_row("SELECT COUNT(DISTINCT date) c, MIN(date) f, MAX(date) l FROM attendance WHERE studentId = ? AND cohortId = ?", [$s['studentId'], $cohortId]);
        $cnt = (int)($r['c'] ?? 0);
        db_update('summer_students', [
            'daysPresent' => $cnt,
            'attendanceRate' => $sessionDays ? (int)round($cnt / $sessionDays * 100) : 0,
            'firstSeen' => (string)($r['f'] ?? ''), 'lastSeen' => (string)($r['l'] ?? ''),
            'archivedAt' => $now, 'updatedAt' => $now,
        ], ['studentId' => $s['studentId']]);
    }
    db_update('summer_cohorts', ['status' => 'archived'], ['cohortId' => $cohortId]);

    $purged = 0;
    if ($compress) {
        // Purge only STUDENT check-ins. Volunteer rows stay: their service ledger
        // (sessions/hours/milestone certs) is computed live from this table.
        $purged = $studentRows;
        db_exec("DELETE FROM attendance WHERE cohortId = ? AND studentId IN (SELECT studentId FROM summer_students WHERE cohortId = ?)", [$cohortId, $cohortId]);
    }
    audit('summer.cohort.archive', $g['requester']['memberId'], $cohortId, ['students' => count($students), 'sessionDays' => $sessionDays, 'compress' => $compress, 'purged' => $purged], (string)($p['ip'] ?? ''));
    return ['ok' => true, 'cohortId' => $cohortId, 'students' => count($students), 'sessionDays' => $sessionDays, 'compressed' => $compress, 'purged' => $purged];
}

// ── AI insights (optional; deterministic rule-based fallback) ────────────────
/** A deterministic, always-available summary from the analytics payload. */
function summer_rule_insights(array $a): string {
    $lines = [];
    $lines[] = "· {$a['today']} present today, {$a['absentToday']} absent (of {$a['activeStudents']} active).";
    if ($a['sessionDays'] > 0) {
        $avg = 0; $n = count($a['roster']);
        foreach ($a['roster'] as $r) $avg += (int)$r['rate'];
        $avg = $n ? (int)round($avg / $n) : 0;
        $lines[] = "· Average attendance across {$a['sessionDays']} session day(s): {$avg}%.";
    }
    $risk = count($a['atRisk']);
    if ($risk > 0) {
        $names = array_slice(array_map(fn($r) => $r['fullName'], $a['atRisk']), 0, 3);
        $lines[] = "· {$risk} student(s) at risk (under 50%) — e.g. " . implode(', ', $names) . ". Consider a check-in call.";
    } else {
        $lines[] = "· No students are currently under 50% attendance.";
    }
    // Trend across the last available days.
    $days = $a['days'];
    if (count($days) >= 4) {
        $recent = array_slice($days, -3); $prev = array_slice($days, -6, 3);
        $rs = array_sum(array_column($recent, 'present')); $ps = array_sum(array_column($prev, 'present'));
        if ($rs > $ps) $lines[] = "· Attendance is trending up over the last few days.";
        elseif ($rs < $ps) $lines[] = "· Attendance is dipping over the last few days — worth a nudge.";
    }
    return implode("\n", $lines);
}

function summer_insight_prompt(array $a): string {
    $top = array_slice($a['atRisk'], 0, 8);
    $riskLines = array_map(fn($r) => "{$r['fullName']} ({$r['rate']}%)", $top);
    $series = implode(', ', array_map(fn($d) => $d['date'] . '=' . $d['present'], array_slice($a['days'], -10)));
    return "Cohort {$a['cohort']['cohortId']}. Active students: {$a['activeStudents']}. "
        . "Present today: {$a['today']}, absent: {$a['absentToday']}. Session days so far: {$a['sessionDays']}. "
        . "Recent daily present counts: {$series}. "
        . "At-risk (under 50%): " . (count($riskLines) ? implode('; ', $riskLines) : 'none') . ". "
        . "Give the coordinator 3-5 short, practical bullet points: what's going well, who to follow up with, and one concrete suggestion.";
}

function admin_summer_insights(array $p): array {
    $g = admin_cap_gate($p, 'summer'); if (!$g['ok']) return $g;
    $res = admin_summer_attendance($p);
    if (empty($res['ok'])) return $res;
    $a = $res['attendance'];
    $out = ['ok' => true, 'aiConfigured' => ai_enabled('analysis'), 'provider' => '', 'source' => 'rules', 'insight' => summer_rule_insights($a)];
    if (ai_enabled('analysis')) {
        $r = ai_complete(
            "You are an attendance analyst for a youth summer program. Be concise, warm and practical. Reply as 3-5 short bullet points starting with '· '. No preamble.",
            summer_insight_prompt($a), 400, 'analysis'
        );
        if (!empty($r['ok'])) { $out['insight'] = $r['text']; $out['provider'] = $r['provider']; $out['source'] = 'ai'; }
        else { $out['aiError'] = $r['error'] ?? 'ai_failed'; }
    }
    return $out;
}

// ── Public profile (by QR token or handle) ──────────────────────────────────
function public_summer_profile(array $p): array {
    $token = trim((string)($p['token'] ?? ''));
    $handle = trim((string)($p['handle'] ?? ''));
    $s = null;
    /* An NGG member's card. Like a participant's, the code is a bearer
       credential — holding the card is what opens the page — so it is not
       consent-gated; it shows only what the card itself carries. */
    if ($token !== '' && stripos($token, 'MEMQR-') === 0 && function_exists('member_card_lookup')) {
        $hit = member_card_lookup($token);
        /* A replaced card opens nothing: it may be a lost card in a stranger's
           hand, and the page would give them a child's name and face. */
        if (!$hit || $hit['void']) return ['ok' => false, 'error' => 'not_found'];
        return ['ok' => true, 'profile' => member_card_public($hit['member'], true)];
    }
    /* A member card printed before secure codes: its QR carried the member id
       (/?m=…, /q/<id>) or the printed number. It still opens the member's
       page, but a member number is guessable, so this page names nobody and
       shows no face — initials, the number, the centre and whether the
       membership is active. */
    if ($token !== '' && !db_row('SELECT 1 FROM qr_codes WHERE token = ? LIMIT 1', [$token]) && preg_match('/^[A-Za-z0-9-]{3,40}$/', $token) && function_exists('member_card_public')) {
        $mm = db_row("SELECT * FROM members WHERE (UPPER(memberId) = ? OR UPPER(displayId) = ?) AND COALESCE(type,'NGG') = 'NGG' LIMIT 1", [strtoupper($token), strtoupper($token)]);
        if ($mm && function_exists('member_follow_merge')) $mm = member_follow_merge($mm);
        if ($mm) return ['ok' => true, 'profile' => member_card_public($mm, false)];
    }
    if ($token !== '') {
        $qr = db_row('SELECT studentId FROM qr_codes WHERE token = ? LIMIT 1', [$token]);
        if ($qr && !empty($qr['studentId'])) {
            $s = db_row('SELECT * FROM summer_students WHERE studentId = ? LIMIT 1', [$qr['studentId']]);
            if (!$s) {
                // Volunteer tokens serve the volunteer's digital ID here. Resolve
                // any volunteer that isn't explicitly declined/removed (a bound
                // token means they were approved) so a non-'active' status value
                // doesn't wrongly 404 the ID link.
                $v = db_row("SELECT * FROM volunteers WHERE volunteerId = ? AND (status IS NULL OR status NOT IN ('declined','removed','deleted')) LIMIT 1", [$qr['studentId']]);
                if ($v) return ['ok' => true, 'profile' => volunteer_public($v, true)];
            }
        }
    } elseif ($handle !== '') {
        $s = db_row('SELECT * FROM summer_students WHERE handle = ? LIMIT 1', [$handle]);
    }
    if (!$s) return ['ok' => false, 'error' => 'not_found'];

    /* Consent gate — the same rule the public board uses.
     *
     * This endpoint returned a child's full name and photograph to anyone who
     * knew their handle. Handles are printed on the public board, so a handle
     * is not a secret: read one off /s-status, call this, and you have the
     * name and face of a minor. Rate limiting (applied at the endpoint) stops
     * a stranger ENUMERATING handles; it does nothing about looking up one
     * that was published. That made the board's consent gate decorative,
     * because the data it withholds was one request away.
     *
     * A `token` is different in kind: it is the code printed on the child's
     * own ID card, and resolving it is how a family opens their own digital
     * ID. It is a bearer credential — holding the card is the authorisation —
     * so that path is left intact.
     *
     * Without consent the profile still resolves; it is simply anonymous, so
     * an existing link degrades to a handle-only page instead of 404ing. */
    $profile = summer_student_public($s, true);
    if ($handle !== '' && $token === '') {
        // Same policy as the board and every other public surface. Written out
        // here once too often: this file, admin2.php and members.php each had
        // their own copy, and the one surface that never got a copy — the
        // community showcase — shipped with no gate at all.
        $g = consent_may_publish((string)$s['studentId']);
        $mayName = $g['mayName']; $mayPhoto = $g['mayPhoto'];
        if (!$mayName)  $profile['fullName'] = '';
        if (!$mayPhoto) $profile['photoUrl'] = '';
        $profile['named'] = $mayName;
    }
    return ['ok' => true, 'profile' => $profile];
}

/**
 * A child's full consent record, for the file.
 *
 * The `consents` ledger is append-only — one row per grant or decline, never
 * overwritten — so a child re-verified after a change has several rows per
 * type. This returns the LATEST decision per type plus the full history, so
 * the printed form states what is true now and the audit trail behind it
 * survives.
 *
 * Guardian contact details are in here. It is behind the 'summer' capability
 * and must stay there.
 */
/** Save the editable parts of the consent document (see consent_doc_settings). */
function admin_consent_doc_save(array $p): array {
    $g = admin_cap_gate($p, 'summer'); if (!$g['ok']) return $g;
    $doc = consent_doc_save(is_array($p['doc'] ?? null) ? $p['doc'] : [], (string)$g['requester']['memberId']);
    audit('consent.doc.set', (string)$g['requester']['memberId'], '', ['keys' => array_keys($doc)], (string)($p['ip'] ?? ''));
    return ['ok' => true, 'doc' => $doc];
}

function admin_summer_consent(array $p): array {
    $g = admin_cap_gate($p, 'summer'); if (!$g['ok']) return $g;
    $studentId = trim((string)($p['studentId'] ?? ''));
    $s = db_row('SELECT * FROM summer_students WHERE studentId = ? LIMIT 1', [$studentId]);
    if (!$s) return ['ok' => false, 'error' => 'not_found'];

    $rows = db_all('SELECT type, status, method, actorName, createdAt FROM consents WHERE studentId = ? ORDER BY id', [$studentId]);
    $latest = [];
    foreach ($rows as $r) $latest[(string)$r['type']] = $r;   // later rows win

    $items = [];
    foreach (CONSENT_TYPES as $type => $meta) {
        $r = $latest[$type] ?? null;
        $items[] = [
            'type' => $type,
            'label' => $meta['label'],
            'priority' => $meta['p'],
            'required' => $meta['p'] === 0,
            'status' => $r ? (string)$r['status'] : 'not_recorded',
            'method' => $r ? (string)$r['method'] : '',
            'actorName' => $r ? (string)$r['actorName'] : '',
            'recordedAt' => $r ? (string)$r['createdAt'] : '',
        ];
    }
    $required = array_values(array_filter($items, fn($i) => $i['required']));
    $complete = count(array_filter($required, fn($i) => $i['status'] === 'granted')) === count($required);

    $prog = function_exists('idcard_program') ? idcard_program() : [];
    // Admin-editable document settings — legal name, retention, an extra
    // clause, the logo — so the form is theirs without a deploy.
    $doc = function_exists('consent_doc_settings') ? consent_doc_settings() : [];
    return ['ok' => true, 'consent' => [
        'student' => [
            'studentId' => (string)$s['studentId'],
            'displayId' => (string)($s['displayId'] ?? ''),
            'fullName' => (string)$s['fullName'],
            'age' => $s['age'] === null || $s['age'] === '' ? null : (int)$s['age'],
            'sex' => person_sex($s),
            'grade' => person_grade($s),
        'grade' => person_grade($s),
            'centre' => (string)($s['centre'] ?? ''),
            'track' => (string)($s['track'] ?? ''),
            'handle' => (string)($s['handle'] ?? ''),
            'photoUrl' => normalize_image_url($s['photoUrl'] ?? ''),
            'enrolledAt' => (string)($s['enrolledAt'] ?? ''),
        ],
        'guardian' => [
            'name' => (string)($s['guardianName'] ?? ''),
            'phone' => (string)($s['guardianPhone'] ?? ''),
            'email' => (string)($s['parentEmail'] ?? ''),
        ],
        // The drawn signature, so the printed record shows what was actually
        // signed rather than asserting that something was.
        'doc' => $doc,
        'signature' => [
            'image' => (string)($s['consentSignatureUrl'] ?? ''),
            'name'  => (string)($s['consentSignedName'] ?? ''),
            'at'    => (string)($s['consentSignedAt'] ?? ''),
        ],
        'registration' => [
            'status' => (string)($s['regStatus'] ?? 'verified'),
            'verifiedAt' => (string)($s['verifiedAt'] ?? ''),
            'formVersion' => (int)($s['formVersion'] ?? 0),
            'answers' => json_decode((string)($s['formData'] ?? ''), true) ?: [],
        ],
        'items' => $items,
        'history' => $rows,
        'complete' => $complete,
        'programme' => [
            'name' => trim((string)(($prog['program'] ?? '') . ' ' . ($prog['year'] ?? ''))),
            'website' => (string)($prog['website'] ?? ''),
            'phone' => (string)($prog['phone'] ?? ''),
        ],
        'generatedAt' => now_iso(),
        'generatedBy' => (string)($g['requester']['fullName'] ?? $g['requester']['memberId'] ?? ''),
    ]];
}
