<?php
declare(strict_types=1);

/* ═══════════════════════════════════════════════════════════════════════════
 * The Member Handbook (owner, 29 Dec 2026: "the handbook should follow the money rules the site and agreement use
 * now, and it MUST be dynamic. Guardians should get notices when core changes are made, ones that concern them.")
 *
 * The printed handbook (Next Gen Gen 2, PDF) in plain words, in two editions: a centre one and an NGG Online one.
 * Nothing in it that is a number is written here. Every fee, fine, time and limit is read on each request from the
 * settings staff already change: fees (fees_settings), the member rulebook (policy_settings()['member']), the ID
 * card and reinstatement fines, the Membership Agreement's own clauses (mou_terms), and the Club's courses
 * (club_divisions). Where the PDF and the platform disagreed, the platform wins; the PDF's other figures (₦300,000 a
 * year to leave, ₦10,000 for a dishonest parent, 8:30 sent home) are not repeated, because nothing enforces them.
 *
 * handbook_facts($edition) is the short list of rules a family can be held to. It is what the page leads with, and
 * what the change notice compares: handbook_notice_tick() (hourly, webcron) emails the families of the members an
 * edition applies to when one of THEIR facts changes — a centre family never hears about the online fee. A change is
 * held for HANDBOOK_NOTICE_QUIET seconds so a desk adjusting three numbers in a row sends one email, and a change
 * reverted inside that time sends none. A change to the handbook's own words is announced by raising
 * HANDBOOK_TEXT_VERSION and saying what changed in HANDBOOK_TEXT_CHANGES.
 * ═══════════════════════════════════════════════════════════════════════════ */

const HANDBOOK_TEXT_VERSION = 1;
const HANDBOOK_TEXT_CHANGES = 'The Member Handbook is now online, with every fee and rule kept up to date.';
const HANDBOOK_NOTICE_QUIET = 7200;   // two hours with no further change before families are told
const HANDBOOK_EDITIONS = ['centre', 'online'];

function hb_money(int $n): string { return function_exists('fees_money_text') ? fees_money_text($n) : '₦' . number_format($n); }
function hb_time(string $hhmm): string {
    if (!preg_match('/^(\d{1,2}):(\d{2})$/', $hhmm, $m)) return $hhmm;
    $h = (int)$m[1]; $suffix = $h >= 12 ? 'pm' : 'am'; $h12 = $h % 12 ?: 12;
    return $h12 . ':' . $m[2] . ' ' . $suffix;
}
function hb_count(int $n, string $one, string $many = ''): string { return $n . ' ' . ($n === 1 ? $one : ($many !== '' ? $many : $one . 's')); }

/** The member rulebook, as it is today. */
function hb_rules(): array { return function_exists('policy_settings') ? policy_settings() : []; }

/**
 * The rules a family can be held to, for one edition: [{key, group, label, text}]. `key` is stable (the notice
 * compares by it), `text` is the whole rule in one sentence, read from the settings.
 */
function handbook_facts(string $edition = 'centre'): array {
    $fees = function_exists('fees_settings') ? fees_settings() : [];
    $f = [];
    $add = static function (string $key, string $group, string $label, string $text) use (&$f) { if ($text !== '') $f[] = compact('key', 'group', 'label', 'text'); };
    $feesOn = !empty($fees['enabled']);
    if ($edition === 'online') {
        $om = (int)($fees['onlineMonthly'] ?? 0); $oc = (int)($fees['onlineCourseFee'] ?? 0);
        $add('fee.online', 'Money', 'Monthly fee', $feesOn && $om > 0 ? 'NGG Online is ' . hb_money($om) . ' a month, mentor included, paid before each month starts.' : 'NGG Online has no monthly fee at the moment.');
        if ($feesOn && $oc > 0) $add('fee.course', 'Money', 'Courses', 'Each course chosen is ' . hb_money($oc) . ' a month on top.');
        $add('fee.joining', 'Money', 'Joining', 'There is no membership fee and no commitment fee for NGG Online.');
        $add('fee.refund', 'Money', 'Refunds', 'The first payment is refunded in full if you ask within 7 days and no live class was attended. Months already started are not refunded part-way.');
        $add('online.attend', 'Live classes', 'Attendance', 'Members are expected at 3 of every 4 live classes each month.');
        $add('online.missed', 'Live classes', 'Missed classes', 'After 2 missed classes in a month the family and mentor are told; after 3 the mentor calls; after 4 the parent gets a written warning; from 5 a staff review decides what happens next.');
        return $f;
    }
    // Centre edition: membership money, then the day, then the penalties — each from its setting.
    $mem = (int)($fees['membershipFee'] ?? 0); $every = (int)($fees['membershipEveryMonths'] ?? 12); $dues = (int)($fees['monthlyDues'] ?? 0);
    $add('fee.membership', 'Money', 'Membership fee', $feesOn && $mem > 0 ? 'The membership fee is ' . hb_money($mem) . ', paid on joining and every ' . ($every === 12 ? 'year' : $every . ' months') . ' after.' : 'There is no membership fee at the moment.');
    $add('fee.monthly', 'Money', 'Commitment fee', $feesOn && $dues > 0 ? 'The commitment fee is ' . hb_money($dues) . ' a month.' : 'There is no monthly commitment fee at the moment.');
    if (function_exists('mou_figures')) $add('fee.scholarship', 'Money', 'Training place', 'Each child’s training place is an NGG scholarship worth ' . mou_figures()['scholarshipValue'] . ' over the three years of the agreement.');
    if (function_exists('mou_terms') && function_exists('mou_figures')) {
        $end = array_values(array_filter(mou_terms(mou_figures()), static fn($t) => $t['id'] === 'ending'))[0] ?? null;
        if ($end) $add('agreement.ending', 'Money', 'Leaving early', (string)$end['short']);
    }
    $P = hb_rules(); $m = (array)($P['member'] ?? []);
    $on = !empty($m['enabled']);
    $jw = (string)($m['jumpWord'] ?? 'frog jumps');
    $pen = static function (int $fine, int $jumps) use ($jw): string {
        $p = [];
        if ($fine > 0) $p[] = 'a ' . hb_money($fine) . ' fine';
        if ($jumps > 0) $p[] = $jumps . ' ' . $jw;
        return $p ? implode(' and ', $p) : 'no penalty';
    };
    $add('day.start', 'The Club day', 'Start time', 'The Club day starts at ' . hb_time((string)($m['resumption'] ?? '09:00')) . '. Arrive early enough to put your bag away and be seated by then.');
    if (!$on) $add('rules.status', 'Penalties', 'Penalties', 'Lateness and absences are recorded, but fines and exercise are not being applied at the moment. You will be told before they start.');
    $bands = (array)($m['lateBands'] ?? []);
    foreach (array_values($bands) as $i => $b) {
        $until = isset($bands[$i + 1]) ? ' until ' . hb_time((string)$bands[$i + 1]['from']) : ((string)($m['reviewFrom'] ?? '') !== '' ? ' until ' . hb_time((string)$m['reviewFrom']) : '');
        $add('late.' . $i, 'Penalties', 'Arriving late', 'Arriving from ' . hb_time((string)$b['from']) . $until . ': ' . $pen((int)$b['fine'], (int)$b['jumps']) . '.');
    }
    if ((string)($m['reviewFrom'] ?? '') !== '') $add('late.review', 'Penalties', 'Very late', 'Arriving from ' . hb_time((string)$m['reviewFrom']) . ': the centre decides what happens, and you will be told the same day.');
    $add('absence.permitted', 'Penalties', 'Absence with permission', 'Up to ' . hb_count((int)($m['permittedAbsences'] ?? 5), 'absence') . ' a session with permission. Ask before the day; an absence longer than ' . (int)($m['formalAfterDays'] ?? 21) . ' days needs a written application.');
    $add('absence.unpermitted', 'Penalties', 'Absence without permission', 'Each absence without permission: ' . $pen((int)($m['absenceFine'] ?? 0), (int)($m['absenceJumps'] ?? 0)) . '. After ' . hb_count((int)($m['suspendAfterAbsences'] ?? 3), 'such absence') . ' in a session, the child is suspended for ' . hb_count((int)($m['suspendDays'] ?? 7), 'day') . ' and returns once the re-entry fee of ' . hb_money((int)($m['reentryFee'] ?? 0)) . ' is paid.');
    $nso = $pen((int)($m['noSignOutFine'] ?? 0), (int)($m['noSignOutJumps'] ?? 0)); $half = (int)($m['halfDaysPerAbsence'] ?? 2);
    $add('signout', 'Penalties', 'Signing out', 'Sign out at the end of every Club day. A day with no sign-out: ' . $nso . ($half > 0 ? ', and every ' . hb_count($half, 'such day') . ' counts as one absence without permission.' : '.'));
    if ((int)($m['evidenceFine'] ?? 0) > 0) $add('tasks', 'Penalties', 'Work handed in', 'Assignment evidence not uploaded by its due date: a ' . hb_money((int)$m['evidenceFine']) . ' fine.');
    $id = (array)($P['idCard'] ?? []);
    $add('idcard', 'Penalties', 'ID card', 'Carry your NGG ID card at every Club day. A first time without it is a warning; after that, ' . hb_money((int)($id['secondOffenceFine'] ?? 0)) . ' each time. A lost card is ' . hb_money((int)($id['lostFine'] ?? 0)) . ' to replace.');
    $r = (array)($P['reinstatement'] ?? []);
    if ((int)($r['coolOffDays'] ?? 0) > 0) $add('reinstatement', 'Penalties', 'Coming back after leaving', 'A member who leaves or is removed may apply to return after ' . hb_count((int)$r['coolOffDays'], 'day') . ((int)($r['fine'] ?? 0) > 0 ? ', with a ' . hb_money((int)$r['fine']) . ' reinstatement fee' : '') . ((string)($r['training'] ?? '') !== '' ? ' and the ' . (string)$r['training'] . ' training' : '') . '.');
    return $f;
}

/** Courses, from the Club's own catalogue (the PDF's list is the seed; staff change it in the Control Room). */
function handbook_courses(): array {
    if (!function_exists('club_divisions')) return [];
    return array_values(array_filter(array_map(static fn($d) => ['name' => (string)$d['name'], 'courses' => array_values(array_map('strval', (array)($d['courses'] ?? [])))], club_divisions()), static fn($d) => $d['courses']));
}

/** The handbook's words: sections of {id, title, lead?, paras?, items?, facts?}. `facts` names a group in handbook_facts. */
function handbook_sections(string $edition): array {
    $online = $edition === 'online';
    $s = [];
    $s[] = ['id' => 'welcome', 'title' => 'Welcome', 'paras' => [
        'Welcome to Next Generation Genius. NGG is a community that shapes young minds and character, and you are now part of it.',
        'This handbook says who we are, what we believe, how a member grows here, and the rules we all keep. Every fee and rule in it is the one in force today: when one changes, this page changes too, and we email you about anything that concerns your family.',
        '— Ujagbe Onofua, Chief Operating Officer, Afrovanguard']];
    $s[] = ['id' => 'about', 'title' => 'About NGG', 'paras' => [
        'Too many children and teenagers face life’s challenges without the guidance they need. NGG exists to change that. It is part of a 20-year plan by Afrovanguard, run with the Community Advancement Centre, to rebuild how a community raises and supports its young people.',
        'Our members are called Ambassadors. We see them as the people who will change their communities and their country, and we train them that way: with courage, discipline and care.']];
    $s[] = ['id' => 'believe', 'title' => 'What we believe', 'items' => [
        ['h' => 'The whole person', 't' => 'Training covers character and values, schoolwork, practical skills and money, with recognised certificates along the way.'],
        ['h' => 'Courage', 't' => 'A structured, disciplined training builds the confidence to face hard things.'],
        ['h' => 'Growing, then giving back', 't' => 'Members rise through the levels and in time become mentors to the children who come after them.'],
        ['h' => 'Parents as partners', 't' => 'A child grows fastest when home and NGG pull in the same direction. Parents are part of the journey, not spectators.']]];
    $s[] = ['id' => 'values', 'title' => 'Vision, mission and values',
        'paras' => ['Our vision: to inspire and raise the next generation of leaders, innovators and change-makers who make their communities and the world better.',
                    'Our mission: to give young people a place to grow, learn real skills and be mentored, so they become well-rounded people who live our values.'],
        'items' => [
        ['h' => 'Individuation', 't' => 'Make the most of what you have to reach your goals, whatever the obstacles.'],
        ['h' => 'Communal spirit', 't' => 'Work together and share for the good of everyone.'],
        ['h' => 'Diligence', 't' => 'Keep going and work hard until the job is done.'],
        ['h' => 'Faith', 't' => 'Hold on to the goal when things get difficult.'],
        ['h' => 'Culture appreciation', 't' => 'Know, respect and celebrate your culture and other people’s.'],
        ['h' => 'Accountability', 't' => 'Be open and honest with what is entrusted to you, and stand up to corruption wherever you find it.'],
        ['h' => 'Responsibility', 't' => 'Step up to solve problems instead of waiting for someone else.']]];
    $s[] = ['id' => 'journey', 'title' => 'The journey', 'lead' => 'From the day a child joins to the day they become a Vanguard:', 'steps' => [
        'Apply and be accepted.', $online ? 'A parent signs the NGG Online agreement.' : 'A parent signs the Membership Agreement.', 'Choose a division that fits your interests.',
        'Meet your mentor, who guides you all the way.', 'Choose a course to specialise in.', 'Train in it.', 'Listen to your mentor and your parents.',
        'Master your course.', 'Enter competitions and apply for scholarships.', 'Use your skills to serve NGG and the community.',
        'Mentor the members who come after you.', 'Graduate.', 'Become a Vanguard.']];
    $s[] = ['id' => 'benefits', 'title' => 'What membership gives', 'items' => [
        ['h' => 'Leadership', 't' => 'Leadership skills in policy, governance, art, media and technology.'],
        ['h' => 'Values and talent', 't' => 'Good values, real talent and the ability to lead.'],
        ['h' => 'Scholarships and competitions', 't' => 'Preparation for local and international scholarships and competitions.'],
        ['h' => 'Support for parents', 't' => 'Values, motivation, skills and resources for raising exceptional children.'],
        ['h' => 'Community', 't' => 'Children who give back through art, technology, media and culture.'],
        ['h' => 'Money skills', 't' => 'Enterprise and managing money.'],
        ['h' => 'Advanced skills', 't' => 'Access to advanced training through our partners abroad.'],
        ['h' => 'Close mentorship', 't' => 'Mentors who know each child well.']]];
    $s[] = ['id' => 'levels', 'title' => 'The levels', 'lead' => 'Every member climbs the same ladder. Each step is earned by living the values, building skill and, higher up, mentoring others.', 'items' => [
        ['h' => 'O · Ordinary', 't' => 'You have joined. Take part, keep the values and show you want to grow.'],
        ['h' => 'A · Active', 't' => 'On probation: take part actively, start building skills and show you are committed.'],
        ['h' => 'B · Becoming', 't' => 'Finishing probation: real progress, a clear commitment to the values, skills under way.'],
        ['h' => 'C · Committed', 't' => 'You live the values, build your skills and set an example to younger members.'],
        ['h' => 'D · Dedicated', 't' => 'You carry the mission and have begun to mentor others.'],
        ['h' => 'E · Excellent', 't' => 'A role model inside and outside NGG, highly skilled, mentoring many.'],
        ['h' => 'F · Regional mentor', 't' => 'Recognised across a region for your mentoring and your impact on NGG’s growth.'],
        ['h' => 'G · Grand Member', 't' => 'The highest recognition: a leader with a lasting legacy of commitment, mentorship and impact.']]];
    if ($online) {
        $s[] = ['id' => 'money', 'title' => 'Money', 'facts' => 'Money', 'paras' => ['Pay from the family account. We email before each month starts. To stop, cancel before the next month begins; nothing more is charged after that.']];
        $s[] = ['id' => 'classes', 'title' => 'Live classes', 'facts' => 'Live classes', 'paras' => [
            'Join on time, under your own name, from a quiet place. Only NGG records a class; members do not record or screenshot other people.',
            'Treat everyone in the room as you would in person. An instructor may remove a child for the rest of a class; it is recorded and the parent is told.']];
    } else {
        $s[] = ['id' => 'money', 'title' => 'Money', 'facts' => 'Money', 'paras' => ['Pay from the family account or at the centre. Every payment has a receipt.']];
        $s[] = ['id' => 'day', 'title' => 'The Club day', 'facts' => 'The Club day', 'paras' => [
            'On arrival: take out your writing materials, put your bag in the storage area, and record at reception any money, food or snacks you brought.',
            'Stay on the premises during Club hours unless staff have said otherwise for an event.']];
        $s[] = ['id' => 'penalties', 'title' => 'Time, attendance and penalties', 'facts' => 'Penalties',
            'paras' => ['These are the rules the check-in desk applies. Every fine is added to the family account, with the day and the reason.']];
    }
    $s[] = ['id' => 'conduct', 'title' => 'How members behave', 'items' => [
        ['h' => 'Respect', 't' => 'Respect instructors, mentors and staff. Disrespect is a warning the first time and can lead to suspension.'],
        ['h' => 'No aggression', 't' => 'Hitting, threats or verbal abuse towards anyone lead to suspension, and a second time to removal from NGG.'],
        ['h' => 'Finishing work', 't' => 'Hand in assignments on time.'],
        ['h' => 'Serving the community', 't' => 'Take part in community service when it is your turn.'],
        ['h' => 'Looking after yourself', 't' => 'Come clean and tidy, in clean clothes and footwear.'],
        ['h' => 'Being an example', 't' => 'Behave well at home and at school too. A report of behaviour against our values can cost weekly privileges.']],
        'paras' => ['A child who misbehaves goes through steps: a corrective task, a warning, a written query and, if needed, suspension. Suspension is a pause, not the end of membership: only the NGG Senate can end a membership.']];
    $s[] = ['id' => 'parents', 'title' => 'For parents', 'items' => [
        ['h' => 'Share the values', 't' => 'Take on the seven values at home, so your child hears one message.'],
        ['h' => 'Grow as a parent', 't' => 'Work through our four levels of parenting with the Chief Counsellor’s help.'],
        ['h' => 'Be honest with us', 't' => 'Tell us the truth about your child’s behaviour, progress and difficulties. We can only help with what we know.'],
        ['h' => 'Check in weekly', 't' => 'Look at your child’s weekly report and talk it through with them.'],
        ['h' => 'Take part', 't' => $online ? 'Come to the online parents’ meetings and our events when you can.' : 'Come to parents’ meetings and events, and help when you can. Repeatedly staying away from parents’ meetings can put the agreement at risk.'],
        ['h' => 'Support our 2040 plan', 't' => 'Back the long-term Community Advancement plan your child is part of.']]];
    if (!$online && function_exists('mou_terms') && function_exists('mou_figures')) {
        $end = array_values(array_filter(mou_terms(mou_figures()), static fn($t) => $t['id'] === 'ending'))[0] ?? null;
        if ($end) $s[] = ['id' => 'ending', 'title' => 'Leaving before the three years', 'paras' => $end['body']];
    }
    $courses = handbook_courses();
    if ($courses) $s[] = ['id' => 'courses', 'title' => 'Courses', 'lead' => 'Each course is led by mentors who prepare members for competitions, scholarships and careers.', 'divisions' => $courses];
    $s[] = ['id' => 'anthem', 'title' => 'Our anthem', 'verse' => [
        'With love and joyful heart, we sing of the glory we’ve heard, of mothers and fathers and gods; of land of festival, home of treasures, league of legends, hub of all arts, citadel of culture, courts of we kings.',
        'Africa, arise! Take your place now! (twice)',
        'Let’s come together as one, with one language of heart, to seek of the glory afar, and make this land haven.']];
    return $s;
}

/** A fingerprint of an edition as it reads today: words and facts. */
function handbook_hash(string $edition): string {
    return substr(sha1(json_encode([HANDBOOK_TEXT_VERSION, handbook_facts($edition), handbook_sections($edition)])), 0, 10);
}

/** public.handbook — one edition, as it is today, with when it last changed. */
function public_handbook(array $p): array {
    $ed = (string)($p['edition'] ?? '') === 'online' ? 'online' : 'centre';
    $hash = handbook_hash($ed);
    $st = setting_get('handbook_versions'); $st = is_array($st) ? $st : [];
    if (($st[$ed]['hash'] ?? '') !== $hash) {   // first read since a change: that is when this edition changed
        $st[$ed] = ['hash' => $hash, 'since' => now_iso()];
        setting_set('handbook_versions', $st, 'system');
    }
    return ['ok' => true, 'edition' => $ed, 'version' => $hash, 'updatedAt' => (string)$st[$ed]['since'],
            'facts' => handbook_facts($ed), 'sections' => handbook_sections($ed)];
}

/* ── Telling families what changed ─────────────────────────────────────────── */

/** The members an edition applies to: active NGG members (not staff accounts), online or at a centre. */
function handbook_members(string $edition): array {
    $out = [];
    foreach (db_all("SELECT * FROM members WHERE COALESCE(type,'NGG') = 'NGG' AND COALESCE(status,'active') = 'active' AND COALESCE(NULLIF(role,''),'member') = 'member'") as $m) {
        $isOnline = function_exists('member_is_online') && member_is_online($m);
        if (($edition === 'online') === $isOnline) $out[] = $m;
    }
    return $out;
}

/** What changed between two fact maps (key => text): [{label, was, now}]. */
function handbook_diff(array $was, array $now, array $labels): array {
    $d = [];
    foreach ($now as $k => $t) if (($was[$k] ?? null) !== $t) $d[] = ['label' => $labels[$k] ?? $k, 'was' => $was[$k] ?? '', 'now' => $t];
    foreach ($was as $k => $t) if (!array_key_exists($k, $now)) $d[] = ['label' => $labels[$k] ?? $k, 'was' => $t, 'now' => ''];
    return $d;
}

/**
 * Hourly (webcron 'handbook_notice'). Per edition: the facts are compared with the ones families were last told.
 * A difference waits HANDBOOK_NOTICE_QUIET seconds with no further change, then ONE email goes to each family the
 * edition applies to, saying what was and what is now. The first run only records where things stand.
 */
function handbook_notice_tick(?int $now = null): array {
    $now = $now ?? time();
    $st = setting_get('handbook_notice'); $st = is_array($st) ? $st : [];
    $out = [];
    foreach (HANDBOOK_EDITIONS as $ed) {
        $facts = handbook_facts($ed);
        $map = []; $labels = [];
        foreach ($facts as $x) { $map[$x['key']] = $x['text']; $labels[$x['key']] = $x['label']; }
        $cur = $st[$ed] ?? null;
        if (!is_array($cur) || !isset($cur['facts'])) { $st[$ed] = ['facts' => $map, 'text' => HANDBOOK_TEXT_VERSION, 'pending' => null]; $out[$ed] = 'baseline'; continue; }
        $textNew = (int)($cur['text'] ?? 0) < HANDBOOK_TEXT_VERSION;
        $diff = handbook_diff((array)$cur['facts'], $map, $labels);
        if (!$diff && !$textNew) { $st[$ed]['pending'] = null; $out[$ed] = 'same'; continue; }
        $pend = $cur['pending'] ?? null;
        $sig = sha1(json_encode($map));
        if (!is_array($pend) || ($pend['sig'] ?? '') !== $sig) { $st[$ed]['pending'] = ['sig' => $sig, 'since' => $now]; $out[$ed] = 'held'; continue; }
        if ($now - (int)$pend['since'] < HANDBOOK_NOTICE_QUIET) { $out[$ed] = 'held'; continue; }
        $sent = handbook_notice_send($ed, $diff, $textNew);
        $st[$ed] = ['facts' => $map, 'text' => HANDBOOK_TEXT_VERSION, 'pending' => null, 'lastSent' => gmdate('c', $now), 'lastCount' => $sent];
        audit('handbook.notice', 'system', $ed, ['changes' => count($diff), 'text' => $textNew, 'families' => $sent]);
        $out[$ed] = 'sent:' . $sent;
    }
    setting_set('handbook_notice', $st, 'system');
    return $out;
}

/** One email per family address, however many children they have in the edition. Returns how many addresses. */
function handbook_notice_send(string $edition, array $diff, bool $textNew): int {
    $origin = rtrim((string)($GLOBALS['CONFIG']['app_origin'] ?? ''), '/');
    $url = $origin . '/handbook' . ($edition === 'online' ? '?edition=online' : '');
    $rows = '';
    foreach ($diff as $d) {
        $rows .= '<li style="margin:0 0 12px"><b>' . esc_html($d['label']) . '</b><br>'
            . ($d['now'] !== '' ? esc_html($d['now']) : 'This rule no longer applies.')
            . ($d['was'] !== '' && $d['now'] !== '' ? '<br><span style="color:#5b6475;font-size:13px">Before: ' . esc_html($d['was']) . '</span>' : '') . '</li>';
    }
    $html = ($rows !== '' ? '<p style="margin:0 0 12px">What changed:</p><ul style="margin:0 0 12px;padding-left:20px">' . $rows . '</ul>' : '')
        . ($textNew ? '<p style="margin:0 0 12px">' . esc_html(HANDBOOK_TEXT_CHANGES) . '</p>' : '')
        . '<p style="margin:0">Every rule is in the Member Handbook, always as it stands today. Questions? Reply to this email.</p>';
    $seen = [];
    foreach (handbook_members($edition) as $m) {
        foreach (function_exists('mou_family_emails') ? mou_family_emails($m) : [] as $to) {
            if (isset($seen[$to])) continue;
            $seen[$to] = true;
            @send_mail($to, $rows !== '' ? 'A change to NGG’s rules that affects your family' : 'NGG’s Member Handbook has been updated', email_template([
                'eyebrow' => $edition === 'online' ? 'NGG Online' : 'Next Generation Genius',
                'title' => $rows !== '' ? 'A change to the rules' : 'The handbook has been updated',
                'intro' => $rows !== '' ? 'We have changed ' . (count($diff) === 1 ? 'one rule' : count($diff) . ' rules') . ' that apply to your family. Here is what is different.' : 'We have updated the Member Handbook.',
                'bodyHtml' => $html, 'ctaLabel' => 'Read the handbook', 'ctaUrl' => $url,
                'footNote' => 'You get this because your child is an NGG member. We only write about changes that concern you.',
            ]));
        }
    }
    return count($seen);
}
