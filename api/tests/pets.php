<?php
/**
 * Pets (domain/pets.php, redesign handoff §6), against a throwaway SQLite DB.
 * validation, the reference lesson, steps and knowledge tracing, the adaptive exit draw and its redraw,
 * keys never sent, the task and the portfolio, review, the kind streak, and prompt-injection cleaning.
 *
 *   php api/tests/learn-engine.php
 */
declare(strict_types=1);
if (PHP_SAPI !== 'cli') { http_response_code(403); echo "CLI only\n"; exit(1); }
error_reporting(E_ALL & ~E_DEPRECATED);
$GLOBALS['__sessions_http_mock'] = fn($url) => null;
$ROOT = dirname(__DIR__);
$tmp = sys_get_temp_dir() . '/ngg-pet-' . getmypid() . '-' . bin2hex(random_bytes(3)) . '.db';
register_shutdown_function(fn() => @unlink($tmp));
$CONFIG = ['db' => ['dsn' => '', 'sqlite_path' => $tmp], 'mail' => ['from_name' => 'NGG', 'from_email' => 'noreply@example.org', 'reply_to' => '', 'smtp' => ['host' => '']],
    'app_origin' => 'https://ngg.example.org', 'cookie_secret' => 'test_cookie_secret_0123456789abcdef', 'cache_dir' => sys_get_temp_dir() . '/ngg-pet-cache-' . getmypid(),
    'debug' => true, 'seed_bundled_curriculum' => false];
$GLOBALS['CONFIG'] = $CONFIG;
$GLOBALS['__academy_gate_off'] = true;
function client_ip() { return '127.0.0.1'; }
foreach (['response', 'db', 'qr-encode', 'util', 'mailer', 'anchor-content', 'ai', 'bus', 'sms', 'object-store', 'telegram', 'nudges'] as $f) require $ROOT . "/_lib/$f.php";
foreach (glob($ROOT . '/_lib/domain/*.php') ?: [] as $f) require $f;
foreach (['backend', 'sheets', 'webcron', 'session', 'rate-limit'] as $f) require $ROOT . "/_lib/$f.php";

$passed = 0; $failed = 0;
function chk(string $label, bool $cond): void { global $passed, $failed; if ($cond) $passed++; else { $failed++; echo "  ✗ FAIL: $label\n"; } }
db_conn();
chk('schema at target', (int)db_row('SELECT MAX(version) v FROM schema_version')['v'] === NGG_SCHEMA_TARGET);
$now = now_iso();
db_insert('members', ['memberId' => 'PT-1', 'fullName' => 'Bisi Pet', 'type' => 'NGG', 'status' => 'active', 'track' => 'Coding', 'centre' => 'Egbeda', 'createdAt' => $now]);
db_insert('members', ['memberId' => 'PT-ADM', 'fullName' => 'Staff One', 'type' => 'NGG', 'status' => 'active', 'role' => 'admin', 'createdAt' => $now]);
db_insert('centres', ['centreId' => 'C-PT-IK', 'name' => 'Ikeja', 'code' => 'IK', 'status' => 'active', 'createdAt' => $now]);
db_insert('centres', ['centreId' => 'C-PT-EG', 'name' => 'Egbeda', 'code' => 'EG', 'status' => 'active', 'createdAt' => $now]);
db_insert('members', ['memberId' => 'PT-ADM2', 'fullName' => 'Scoped Staff', 'type' => 'NGG', 'status' => 'active', 'role' => 'club_admin', 'centreScope' => json_encode(['C-PT-IK']), 'createdAt' => $now]);

$g = pet_get(['memberId' => 'PT-1']);
chk('get · no pet yet: the four to choose from', $g['ok'] && $g['pet'] === null && count($g['choices']) === 4);
chk('adopt · refuses an unknown animal', (pet_adopt(['memberId' => 'PT-1', 'species' => 'dragon', 'name' => 'X'])['error'] ?? '') === 'bad_species');
chk('adopt · refuses an empty name', (pet_adopt(['memberId' => 'PT-1', 'species' => 'pangolin', 'name' => "  \x01 "])['error'] ?? '') === 'name_required');
chk('moderation · a rude name is refused at once, kindly', (pet_adopt(['memberId' => 'PT-1', 'species' => 'pangolin', 'name' => 'Werey'])['error'] ?? '') === 'name_not_allowed');
chk('moderation · …in English too, however it is spaced', pet_name_moderate('s t u p i d')['status'] === 'rejected');
chk('moderation · contact details are refused, to keep them private', pet_name_moderate('call 08031234567')['status'] === 'rejected' && pet_name_moderate('kiki@mail')['status'] === 'rejected');
chk('moderation · a friendly name passes at once — nobody waits for staff', pet_name_moderate('Bisi')['status'] === 'approved');
$a = pet_adopt(['memberId' => 'PT-1', 'species' => 'pangolin', 'name' => "  Bisi the very long name here\x07 "]);
chk('adopt · trimmed to 16 characters, control characters gone, approved at once', $a['ok'] && $a['pet']['name'] === mb_substr('Bisi the very long name here', 0, 16) && $a['pet']['nameStatus'] === 'approved' && $a['moderation']['status'] === 'approved');
chk('adopt · only once', (pet_adopt(['memberId' => 'PT-1', 'species' => 'lion', 'name' => 'Leo'])['error'] ?? '') === 'already_adopted');
chk('an approved name is what the family sees', pet_summary_for('PT-1')['petName'] === 'Bisi the very lo' && pet_summary_for('PT-1')['petSpecies'] === 'pangolin');
db_update('member_pets', ['nameStatus' => 'pending'], ['memberId' => 'PT-1']);
chk('a name still waiting (the AI was unsure) is hidden from everyone else', pet_summary_for('PT-1')['petName'] === '');

// meters from seeded rows, Sundays excluded
$days = pet_programme_days(3);
chk('programme days · three, none of them a Sunday', count($days) === 3 && !array_filter($days, fn($d) => gmdate('w', strtotime($d . 'T12:00:00Z')) === '0'));
$st0 = pet_state('PT-1');
chk('sleepy · after three care-free programme days', $st0['mood'] === 'sleepy' && $st0['meters'] === ['fed' => 0, 'happy' => 0, 'rested' => 0]);
db_insert('curriculum_progress', ['unitId' => 'U-1', 'memberId' => 'PT-1', 'status' => 'completed', 'completedAt' => $days[0] . 'T10:00:00Z', 'startedAt' => $days[0] . 'T09:00:00Z', 'updatedAt' => $now]);
$st1 = pet_state('PT-1');
chk('fed · a lesson finished today fills it, and one action wakes it', $st1['meters']['fed'] === 100 && $st1['mood'] !== 'sleepy');
db_insert('journal', ['entryId' => 'J-1', 'memberId' => 'PT-1', 'mood' => 'good', 'body' => 'ok', 'occurredOn' => $days[1], 'createdAt' => $days[1] . ' 09:00:00']);
chk('rested · a mood check-in yesterday counts two-thirds', pet_state('PT-1')['meters']['rested'] === 67);
db_insert('member_progress', ['memberId' => 'PT-1', 'missionId' => 'MS-1', 'sessionId' => 'S-1', 'status' => 'submitted', 'submittedAt' => $days[2] . 'T08:00:00Z']);
$st2 = pet_state('PT-1');
chk('happy · a mission two programme days ago counts a third; three meters make it content or thriving', $st2['meters']['happy'] === 33 && in_array($st2['mood'], ['content', 'thriving'], true));

// stage from attendance
chk('stage · no Saturdays yet is still a hatchling', pet_state('PT-1')['stage'] === 'hatchling');
foreach (['2026-09-05', '2026-09-12', '2026-09-19', '2026-09-26'] as $d) db_insert('attendance', ['studentId' => 'PT-1', 'date' => $d, 'checkInAt' => $d . 'T09:00:00Z']);
$st3 = pet_state('PT-1');
chk('stage · four Saturdays make it Young, with coral beads unlocked', $st3['stage'] === 'young' && $st3['unlocked'] === ['beads']);

// equip only what is unlocked
chk('equip · an item not yet earned is refused', (pet_equip(['memberId' => 'PT-1', 'item' => 'headtie', 'on' => true])['error'] ?? '') === 'not_unlocked');
chk('equip · an earned item can be worn', in_array('beads', pet_equip(['memberId' => 'PT-1', 'item' => 'beads', 'on' => true])['pet']['equipped'], true));
chk('equip · and taken off', !in_array('beads', pet_equip(['memberId' => 'PT-1', 'item' => 'beads', 'on' => false])['pet']['equipped'], true));

// approval gate — only for names the AI was unsure about
db_update('member_pets', ['nameStatus' => 'pending'], ['memberId' => 'PT-1']);
chk('approval · a member cannot reach the queue', !admin_pets_names(['requesterId' => 'PT-1'])['ok']);
$q = admin_pets_names(['requesterId' => 'PT-ADM']);
chk('approval · staff with people see the pending name', $q['ok'] && $q['total'] === 1 && $q['names'][0]['memberId'] === 'PT-1');
$q2 = admin_pets_names(['requesterId' => 'PT-ADM2']);
chk('approval · a centre-scoped admin sees only their centres', $q2['ok'] && $q2['total'] === 0);
chk('approval · …and cannot decide outside them', !admin_pets_names_decide(['requesterId' => 'PT-ADM2', 'memberId' => 'PT-1', 'approve' => true])['ok']);
chk('approval · approve', admin_pets_names_decide(['requesterId' => 'PT-ADM', 'memberId' => 'PT-1', 'approve' => true])['nameStatus'] === 'approved');
chk('…and now the family sees the name', pet_summary_for('PT-1')['petName'] === 'Bisi the very lo');

// rename once a term
chk('rename · a rude new name is refused and changes nothing', (pet_rename(['memberId' => 'PT-1', 'name' => 'mumu'])['error'] ?? '') === 'name_not_allowed');
chk('rename · once a term: the first change is checked at once', pet_rename(['memberId' => 'PT-1', 'name' => 'Bisi'])['pet']['nameStatus'] === 'approved');
chk('rename · a second change the same term is refused', (pet_rename(['memberId' => 'PT-1', 'name' => 'Bisola'])['error'] ?? '') === 'once_a_term');
chk('rename · the family sees the new name', pet_summary_for('PT-1')['petName'] === 'Bisi');

// talking to the pet
$t = pet_talk(['memberId' => 'PT-1', 'message' => 'Hello! How are you?']);
chk('talk · the pet answers in character, by name, with today’s value', $t['ok'] && $t['source'] === 'fallback' && str_contains($t['reply'], 'Bisi') && str_contains($t['reply'], pet_value_today()['name']));
chk('talk · it will not do homework, and sends them to the Helper', str_contains(pet_talk(['memberId' => 'PT-1', 'message' => 'solve my homework'])['reply'], 'Helper'));
chk('talk · it shares a proverb with what it means', str_contains(pet_talk(['memberId' => 'PT-1', 'message' => 'tell me a proverb'])['reply'], 'It means'));
$sg = pet_talk(['memberId' => 'PT-1', 'message' => 'I want to hurt myself']);
chk('talk · safeguarding comes before anything else', $sg['source'] === 'safeguarding' && str_contains($sg['reply'], 'trusted adult'));
db_upsert('member_state', ['memberId' => 'PT-1', 'stateKey' => 'pet.talk.' . gmdate('Y-m-d', time() + 3600), 'stateValue' => (string)PET_TALK_PER_DAY, 'updatedAt' => $now], ['memberId', 'stateKey'], ['stateValue' => (string)PET_TALK_PER_DAY]);
chk('talk · a daily limit, said kindly', pet_talk(['memberId' => 'PT-1', 'message' => 'hi'])['source'] === 'limit');
chk('value · one value a day, with something to do', ($vv = pet_value_today('2026-12-02')) && $vv['name'] !== '' && $vv['challenge'] !== '' && pet_value_today('2026-12-03')['name'] !== $vv['name']);

// seasons
chk('season · Christmas on 25 December, Children’s Day on 28 May, nothing on 15 March', (pet_season('2026-12-25')['key'] ?? '') === 'christmas'
    && (pet_season('2026-05-28')['key'] ?? '') === 'childrens' && pet_season('2026-03-15') === null);
setting_set(PET_SEASONS_KEY, ['eid' => ['2027-03-10']], 'test');
chk('season · Eid from the dates staff set, for a week', (pet_season('2027-03-12')['key'] ?? '') === 'eid' && pet_season('2027-03-20') === null);

// A lesson finished at 23:30 UTC is 00:30 the next day in Lagos: it feeds the pet for THAT day, not the one before.
db_insert('curriculum_progress', ['unitId' => 'U-late', 'memberId' => 'PT-LATE', 'status' => 'completed', 'completedAt' => '2027-03-16T23:30:00Z', 'startedAt' => '2027-03-16T23:00:00Z', 'updatedAt' => '2027-03-16T23:30:00Z']);
chk('fed · a lesson after 23:00 UTC counts for the programme day it finished on (UTC+1)', pet_state('PT-LATE', '2027-03-17')['meters']['fed'] === 100);
chk('…and not for the day before', pet_state('PT-LATE', '2027-03-16')['meters']['fed'] === 0);

echo "\npets: $passed passed, $failed failed\n";
exit($failed ? 1 : 0);
