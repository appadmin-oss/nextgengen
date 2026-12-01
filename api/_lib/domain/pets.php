<?php
declare(strict_types=1);

/**
 * PETS — the member's own animal, cared for through real NGG work (redesign handoff §6, owner-approved).
 *
 * Called "pet", never "companion": companion already means the weekly assessment (domain/companion.php).
 *
 *   choose    pangolin · tortoise · hornbill · lion — once
 *   name      ≤ 16 characters, changeable once a term; staff approve it before anybody else sees it
 *             (until then others see the species)
 *   care      Fed     ← finishing a lesson          (curriculum_progress.completedAt)
 *             Happy   ← a mission, or a courage dare (member_progress.submittedAt; member_state mp9.dare)
 *             Rested  ← the daily mood check-in      (journal, where mood is set)
 *             counted over the last three programme days, SUNDAYS NOT COUNTED — about two minutes a day
 *   kind      it never dies, gets ill or leaves. After three care-free days it is SLEEPY; one action wakes
 *             it and nothing is lost. No guilt messages.
 *   grows     Saturdays attended: Hatchling (1) → Young (4, coral beads) → Grown (12, Ankara head tie) →
 *             Elder (Anchor 12 finished, gold pin). Upgrades are earned, never bought.
 *   seasons   Independence · Christmas · Eid (staff set the dates; Eid moves) · Children's Day: an outfit
 *             the member can take off, and ONE greeting a day per member, not per device.
 *
 * Meters, mood and stage are computed on read from tables that already exist — never stored — so nothing
 * in the lesson, mission or journal code has to remember to feed a pet, and nothing can drift.
 */

const PET_SPECIES = ['pangolin', 'tortoise', 'hornbill', 'lion'];
const PET_SPECIES_SAY = ['pangolin' => 'Gentle outside, tough inside', 'tortoise' => 'Patient and clever, like Ìjàpá',
                         'hornbill' => 'Bold, loud, sees far', 'lion' => 'Brave and loyal'];
const PET_SPECIES_NAME = ['pangolin' => 'pangolin', 'tortoise' => 'tortoise', 'hornbill' => 'hornbill', 'lion' => 'lion cub'];
const PET_NAME_MAX = 16;
const PET_STAGES = [['key' => 'hatchling', 'name' => 'Hatchling', 'saturdays' => 1, 'unlock' => ''],
                    ['key' => 'young', 'name' => 'Young', 'saturdays' => 4, 'unlock' => 'beads'],
                    ['key' => 'grown', 'name' => 'Grown', 'saturdays' => 12, 'unlock' => 'headtie'],
                    ['key' => 'elder', 'name' => 'Elder', 'saturdays' => null, 'unlock' => 'pin']];
const PET_ITEMS = ['beads' => 'Coral beads', 'headtie' => 'Ankara head tie', 'pin' => 'Gold pin'];
const PET_SEASONS_KEY = 'pet.seasons';
const PET_TERM_DAYS = 84;      // "changeable once a term": twelve weeks

function pet_row(string $mid): ?array { return db_row('SELECT * FROM member_pets WHERE memberId = ?', [$mid]) ?: null; }

/** A name: trimmed, ≤ 16, no control characters, not empty. */
function pet_clean_name($raw): string {
    $n = trim((string)preg_replace('/[\x00-\x1F\x7F]+/u', '', (string)$raw));
    $n = (string)preg_replace('/\s+/u', ' ', $n);
    return mb_substr($n, 0, PET_NAME_MAX);
}

/** The last N programme days before and including today, Sundays left out (Lagos dates). */
function pet_programme_days(int $n = 3, ?string $today = null): array {
    $t = strtotime(($today ?? gmdate('Y-m-d', time() + 3600)) . 'T12:00:00Z'); $out = [];
    while (count($out) < $n) { if (gmdate('w', $t) !== '0') $out[] = gmdate('Y-m-d', $t); $t -= 86400; }
    return $out;
}

/**
 * The three meters, the mood and the stage — one grouped query per source (companion_metrics' pattern).
 * A meter is how recently its kind of work was done, over the last three programme days: today 100,
 * yesterday 67, the day before 33, otherwise 0.
 */
function pet_state(string $mid, ?string $today = null): array {
    $days = pet_programme_days(3, $today);
    $from = end($days); $to = $days[0];
    $last = static function (array $dates) use ($days): int {
        foreach ($days as $i => $d) if (in_array($d, $dates, true)) return [100, 67, 33][$i];
        return 0;
    };
    $fed = array_column(db_all("SELECT DISTINCT substr(completedAt, 1, 10) d FROM curriculum_progress WHERE memberId = ? AND status = 'completed' AND completedAt >= ? AND completedAt < ?",
        [$mid, $from, gmdate('Y-m-d', strtotime($to . ' UTC') + 86400)]), 'd');
    $happy = array_column(db_all("SELECT DISTINCT substr(submittedAt, 1, 10) d FROM member_progress WHERE memberId = ? AND submittedAt >= ? AND submittedAt < ?",
        [$mid, $from, gmdate('Y-m-d', strtotime($to . ' UTC') + 86400)]), 'd');
    $dare = db_row("SELECT stateValue, updatedAt FROM member_state WHERE memberId = ? AND stateKey = 'mp9.dare'", [$mid]);
    if ($dare && str_contains((string)$dare['stateValue'], 'reflect')) $happy[] = substr((string)$dare['updatedAt'], 0, 10);
    $rested = array_column(db_all("SELECT DISTINCT COALESCE(NULLIF(occurredOn, ''), substr(createdAt, 1, 10)) d FROM journal WHERE memberId = ? AND COALESCE(mood, '') <> ''
        AND COALESCE(NULLIF(occurredOn, ''), substr(createdAt, 1, 10)) >= ?", [$mid, $from]), 'd');
    $m = ['fed' => $last($fed), 'happy' => $last($happy), 'rested' => $last($rested)];
    $sum = array_sum($m);
    $mood = $sum === 0 ? 'sleepy' : ($sum >= 200 ? 'thriving' : ($sum >= 100 ? 'content' : 'peckish'));
    // Growth: Saturdays attended; Elder when Anchor 12 is finished.
    $sats = (int)(db_row("SELECT COUNT(DISTINCT date) n FROM attendance WHERE studentId = ?", [$mid])['n'] ?? 0);
    return ['meters' => $m, 'mood' => $mood, 'sleepy' => $mood === 'sleepy'] + pet_stage_for($mid, $sats);
}

function pet_stage_for(string $mid, int $saturdays): array {
    $elder = function_exists('pet_anchor_done') ? pet_anchor_done($mid) : false;
    $i = 0;
    foreach (PET_STAGES as $k => $s) if ($s['saturdays'] !== null && $saturdays >= $s['saturdays']) $i = $k;
    if ($elder) $i = 3;
    $next = PET_STAGES[$i + 1] ?? null;
    $unlocked = array_values(array_filter(array_map(static fn($s) => $s['unlock'], array_slice(PET_STAGES, 0, $i + 1))));
    return ['stage' => PET_STAGES[$i]['key'], 'stageName' => PET_STAGES[$i]['name'], 'saturdays' => $saturdays, 'unlocked' => $unlocked,
            'next' => $next ? ['name' => $next['name'], 'needs' => $next['saturdays'] !== null ? max(0, $next['saturdays'] - $saturdays) . ' more Saturday(s)' : 'Finish Anchor 12'] : null];
}

/** Anchor 12 finished: the anchor record says so (domain/anchor.php), if this deployment keeps one. */
function pet_anchor_done(string $mid): bool {
    try { return (bool)db_row("SELECT 1 FROM documents WHERE memberId = ? AND kind = 'certificate' AND data LIKE '%anchor%' LIMIT 1", [$mid]); }
    catch (\Throwable $e) { return false; }
}

/** The season on today, from the pet player's own table of dates; Eid's dates are a staff setting. */
function pet_season(?string $today = null): ?array {
    $d = $today ?? gmdate('Y-m-d', time() + 3600); $md = substr($d, 5);
    $fixed = ['independence' => ['10-01', 7, 'Happy Independence Day, Naija!', 'en'], 'childrens' => ['05-27', 7, 'Happy Children’s Day!', 'en']];
    foreach ($fixed as $k => [$from, $n, $text, $lang]) {
        $s = strtotime(substr($d, 0, 4) . '-' . $from . 'T00:00:00Z');
        if (strtotime($d . 'T00:00:00Z') >= $s && strtotime($d . 'T00:00:00Z') < $s + $n * 86400) return ['key' => $k, 'text' => $text, 'lang' => $lang];
    }
    if ($md >= '12-20' || $md <= '01-01') return ['key' => 'christmas', 'text' => 'Ẹ kú ọdún! Merry Christmas!', 'lang' => 'yo'];
    $cfg = function_exists('setting_get') ? (array)(setting_get(PET_SEASONS_KEY) ?: []) : [];
    foreach ((array)($cfg['eid'] ?? []) as $start) {
        if (!preg_match('/^\d{4}-\d{2}-\d{2}$/', (string)$start)) continue;
        $s = strtotime($start . 'T00:00:00Z');
        if (strtotime($d . 'T00:00:00Z') >= $s && strtotime($d . 'T00:00:00Z') < $s + 7 * 86400) return ['key' => 'eid', 'text' => 'Barka da Sallah! Eid Mubarak!', 'lang' => 'ha'];
    }
    return null;
}

/** The pet as its OWNER sees it (their own pending name included). */
function pet_public(array $r, bool $owner): array {
    $st = pet_state((string)$r['memberId']);
    $season = pet_season();
    $off = json_decode((string)$r['outfitsOff'], true) ?: [];
    $approved = (string)$r['nameStatus'] === 'approved';
    $o = ['species' => (string)$r['species'], 'speciesName' => PET_SPECIES_NAME[(string)$r['species']] ?? (string)$r['species'],
          'name' => $owner || $approved ? (string)$r['name'] : '', 'nameStatus' => $owner ? (string)$r['nameStatus'] : ($approved ? 'approved' : 'hidden'),
          'equipped' => array_values(array_intersect(json_decode((string)$r['equipped'], true) ?: [], $st['unlocked'])),
          'season' => $season && !in_array($season['key'], $off, true) ? $season : null] + $st;
    if ($owner) {
        $today = gmdate('Y-m-d', time() + 3600);
        $o['greetToday'] = $o['season'] && (string)$r['greetedOn'] !== $today;
        $o['canRename'] = (string)$r['nameChangedAt'] === '' || strtotime((string)$r['nameChangedAt']) < time() - PET_TERM_DAYS * 86400;
        $o['items'] = array_map(static fn($k) => ['key' => $k, 'name' => PET_ITEMS[$k], 'unlocked' => in_array($k, $st['unlocked'], true), 'on' => in_array($k, $o['equipped'], true)], array_keys(PET_ITEMS));
    }
    return $o;
}

/* ══ Ops ═══════════════════════════════════════════════════════════════ */

function pet_member(array $p): ?array {
    $m = db_row('SELECT memberId, fullName, type, status, centre FROM members WHERE memberId = ? LIMIT 1', [(string)($p['memberId'] ?? '')]);
    return $m && member_is_ngg($m) ? $m : null;
}

/** pet.get — their pet (or none yet, with the four to choose from). Marks the season's greeting as given today. */
function pet_get(array $p): array {
    $m = pet_member($p); if (!$m) return ['ok' => false, 'error' => 'not_ngg_member'];
    $r = pet_row((string)$m['memberId']);
    if (!$r) return ['ok' => true, 'pet' => null, 'choices' => array_map(static fn($s) => ['species' => $s, 'name' => PET_SPECIES_NAME[$s], 'say' => PET_SPECIES_SAY[$s]], PET_SPECIES)];
    $pub = pet_public($r, true);
    if (!empty($p['greeted']) && $pub['greetToday']) db_update('member_pets', ['greetedOn' => gmdate('Y-m-d', time() + 3600)], ['memberId' => (string)$m['memberId']]);
    return ['ok' => true, 'pet' => $pub];
}

/** pet.adopt — once. The name starts pending: nobody else sees it until staff approve it. */
function pet_adopt(array $p): array {
    $m = pet_member($p); if (!$m) return ['ok' => false, 'error' => 'not_ngg_member'];
    if (pet_row((string)$m['memberId'])) return ['ok' => false, 'error' => 'already_adopted'];
    $sp = (string)($p['species'] ?? '');
    if (!in_array($sp, PET_SPECIES, true)) return ['ok' => false, 'error' => 'bad_species'];
    $name = pet_clean_name($p['name'] ?? '');
    if ($name === '') return ['ok' => false, 'error' => 'name_required'];
    $now = now_iso();
    db_insert('member_pets', ['memberId' => (string)$m['memberId'], 'species' => $sp, 'name' => $name, 'nameStatus' => 'pending', 'nameChangedAt' => '',
        'equipped' => '[]', 'outfitsOff' => '[]', 'greetedOn' => '', 'nameDecidedBy' => '', 'nameDecidedAt' => '', 'createdAt' => $now, 'updatedAt' => $now]);
    audit('pet.adopt', (string)$m['memberId'], (string)$m['memberId'], ['species' => $sp]);
    return ['ok' => true, 'pet' => pet_public(pet_row((string)$m['memberId']), true)];
}

/** pet.rename — once a term; back to pending. */
function pet_rename(array $p): array {
    $m = pet_member($p); if (!$m) return ['ok' => false, 'error' => 'not_ngg_member'];
    $r = pet_row((string)$m['memberId']); if (!$r) return ['ok' => false, 'error' => 'no_pet'];
    if ((string)$r['nameChangedAt'] !== '' && strtotime((string)$r['nameChangedAt']) >= time() - PET_TERM_DAYS * 86400) return ['ok' => false, 'error' => 'once_a_term'];
    $name = pet_clean_name($p['name'] ?? '');
    if ($name === '') return ['ok' => false, 'error' => 'name_required'];
    if ($name === (string)$r['name']) return ['ok' => true, 'unchanged' => true, 'pet' => pet_public($r, true)];
    db_update('member_pets', ['name' => $name, 'nameStatus' => 'pending', 'nameChangedAt' => now_iso(), 'nameDecidedBy' => '', 'nameDecidedAt' => '', 'updatedAt' => now_iso()], ['memberId' => (string)$m['memberId']]);
    return ['ok' => true, 'pet' => pet_public(pet_row((string)$m['memberId']), true)];
}

/** pet.equip — wear or take off an unlocked item; take off (or put back) a seasonal outfit. Only what is earned. */
function pet_equip(array $p): array {
    $m = pet_member($p); if (!$m) return ['ok' => false, 'error' => 'not_ngg_member'];
    $r = pet_row((string)$m['memberId']); if (!$r) return ['ok' => false, 'error' => 'no_pet'];
    $item = (string)($p['item'] ?? ''); $on = !empty($p['on']);
    if (in_array($item, ['independence', 'christmas', 'eid', 'childrens'], true)) {
        $off = json_decode((string)$r['outfitsOff'], true) ?: [];
        $off = $on ? array_values(array_diff($off, [$item])) : array_values(array_unique(array_merge($off, [$item])));
        db_update('member_pets', ['outfitsOff' => json_encode($off), 'updatedAt' => now_iso()], ['memberId' => (string)$m['memberId']]);
        return ['ok' => true, 'pet' => pet_public(pet_row((string)$m['memberId']), true)];
    }
    if (!isset(PET_ITEMS[$item])) return ['ok' => false, 'error' => 'bad_item'];
    $st = pet_state((string)$m['memberId']);
    if ($on && !in_array($item, $st['unlocked'], true)) return ['ok' => false, 'error' => 'not_unlocked'];
    $eq = json_decode((string)$r['equipped'], true) ?: [];
    $eq = $on ? array_values(array_unique(array_merge($eq, [$item]))) : array_values(array_diff($eq, [$item]));
    db_update('member_pets', ['equipped' => json_encode($eq), 'updatedAt' => now_iso()], ['memberId' => (string)$m['memberId']]);
    return ['ok' => true, 'pet' => pet_public(pet_row((string)$m['memberId']), true)];
}

/** What a family or anybody else sees: the species, the APPROVED name only, the mood. */
function pet_summary_for(string $mid): ?array {
    $r = pet_row($mid); if (!$r) return null;
    $st = pet_state($mid);
    return ['petSpecies' => (string)$r['species'], 'petName' => (string)$r['nameStatus'] === 'approved' ? (string)$r['name'] : '', 'petMood' => $st['mood']];
}

/** admin.pets.names — the name approval queue, for staff with `people`, scoped to their centres. */
function admin_pets_names(array $p): array {
    $g = admin_cap_gate($p, 'people'); if (!$g['ok']) return $g;
    $scope = admin_centre_names_in_scope($g['requester'] ?? $g['member'] ?? []);
    $rows = db_all("SELECT p.*, m.fullName, m.centre FROM member_pets p JOIN members m ON m.memberId = p.memberId WHERE p.nameStatus = 'pending' ORDER BY p.updatedAt LIMIT 500");
    $out = [];
    foreach ($rows as $r) {
        if ($scope !== null && !in_array((string)$r['centre'], $scope, true)) continue;
        $out[] = ['memberId' => (string)$r['memberId'], 'member' => (string)$r['fullName'], 'centre' => (string)$r['centre'], 'species' => (string)$r['species'],
                  'name' => (string)$r['name'], 'since' => (string)$r['updatedAt']];
    }
    return ['ok' => true, 'names' => $out, 'total' => count($out)];
}

/** admin.pets.names.decide — approve or reject one pending name. A rejected name is the species until they choose another. */
function admin_pets_names_decide(array $p): array {
    $g = admin_cap_gate($p, 'people'); if (!$g['ok']) return $g;
    $mid = (string)($p['memberId'] ?? '');
    $r = db_row("SELECT p.*, m.centre FROM member_pets p JOIN members m ON m.memberId = p.memberId WHERE p.memberId = ?", [$mid]);
    if (!$r) return ['ok' => false, 'error' => 'not_found'];
    if (!admin_centre_allowed($g['requester'] ?? $g['member'] ?? [], (string)$r['centre'])) return ['ok' => false, 'error' => 'out_of_scope'];
    if ((string)$r['nameStatus'] !== 'pending') return ['ok' => true, 'unchanged' => true, 'nameStatus' => (string)$r['nameStatus']];
    $ok = !empty($p['approve']);
    $by = (string)(($g['requester'] ?? $g['member'] ?? [])['memberId'] ?? '');
    db_update('member_pets', ['nameStatus' => $ok ? 'approved' : 'rejected', 'nameDecidedBy' => $by, 'nameDecidedAt' => now_iso(), 'nameChangedAt' => $ok ? (string)$r['nameChangedAt'] : '', 'updatedAt' => now_iso()],
              ['memberId' => $mid]);
    audit('pet.name.' . ($ok ? 'approved' : 'rejected'), $by, $mid, []);
    return ['ok' => true, 'nameStatus' => $ok ? 'approved' : 'rejected'];
}
