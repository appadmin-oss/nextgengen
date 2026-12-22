<?php
/**
 * A ward's Study Hours, for their guardian (domain/study-hours.php). The link must be the signed-in
 * guardian's own and active; guardianId comes from the cookie, never from the body.
 *   GET ?link=ID                 the child's week and evidence
 *   POST action=slots | topics   the family enters the times and what school is teaching
 *   POST action=excuse {date, reason}  only a parent excuses a day
 */
require_once __DIR__ . '/../_lib/bootstrap.php';
$f = require_family();
if (($_SERVER['REQUEST_METHOD'] ?? 'GET') === 'GET') {
    $res = gs_call('family.studyhours.get', ['guardianId' => $f['gid'], 'linkId' => (string)($_GET['link'] ?? '')]);
} else {
    require_method('POST');
    rate_limit_check('family.write', $f['gid']);
    $b = read_json_body();
    $base = ['guardianId' => $f['gid'], 'linkId' => (string)($b['linkId'] ?? '')];
    switch ((string)($b['action'] ?? '')) {
        case 'slots':  $res = gs_call('family.studyhours.slots', $base + ['slots' => is_array($b['slots'] ?? null) ? $b['slots'] : null]); break;
        case 'topics': $res = gs_call('family.studyhours.topics', $base + ['topics' => is_array($b['topics'] ?? null) ? $b['topics'] : null]); break;
        case 'excuse': $res = gs_call('family.studyhours.excuse', $base + ['date' => (string)($b['date'] ?? ''), 'reason' => (string)($b['reason'] ?? '')]); break;
        default: $res = ['ok' => false, 'error' => 'unknown_action'];
    }
}
if (empty($res['ok'])) json_send($res + ['ok' => false], ($res['error'] ?? '') === 'not_found' ? 404 : 400);
unset($res['ok']); json_ok($res);
