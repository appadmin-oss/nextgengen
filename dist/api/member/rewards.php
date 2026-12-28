<?php
/**
 * The signed-in member's rewards (domain/rewards.php, docs/design/REWARDS.md).
 *   GET  ?view=home | league | session
 *   POST action=open {chestId} | wear {item} | seen {key, value} | hide {hidden} | pin {keys}
 */
require_once __DIR__ . '/../_lib/bootstrap.php';
$s = require_session();
$mid = $s['mid'];
$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
if ($method === 'GET') {
    $view = (string)($_GET['view'] ?? 'home');
    $res = match ($view) {
        'league'  => gs_call('member.rewards.league', ['memberId' => $mid]),
        'session' => gs_call('member.rewards.session', ['memberId' => $mid]),
        default   => gs_call('member.rewards.home', ['memberId' => $mid]),
    };
} elseif ($method === 'POST') {
    $b = read_json_body();
    $action = (string)($b['action'] ?? '');
    $res = match ($action) {
        'open' => gs_call('member.rewards.open', ['memberId' => $mid, 'chestId' => (int)($b['chestId'] ?? 0)]),
        'wear' => gs_call('member.rewards.wear', ['memberId' => $mid, 'item' => (string)($b['item'] ?? '')]),
        'seen' => gs_call('member.rewards.seen', ['memberId' => $mid, 'key' => (string)($b['key'] ?? ''), 'value' => $b['value'] ?? '']),
        'hide' => gs_call('member.rewards.hide', ['memberId' => $mid, 'hidden' => !empty($b['hidden'])]),
        'pin'  => gs_call('member.rewards.pin', ['memberId' => $mid, 'keys' => array_slice((array)($b['keys'] ?? []), 0, 10)]),
        default => ['ok' => false, 'error' => 'unknown_action'],
    };
} else {
    json_error('method_not_allowed', 405);
}
if (empty($res['ok'])) json_send($res + ['ok' => false], 400);
unset($res['ok']); json_ok($res);
