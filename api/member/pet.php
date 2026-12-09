<?php
/**
 * The signed-in member's pet (domain/pets.php).
 *   GET  ?greeted=1         their pet (and marks today's seasonal greeting given)
 *   POST action=adopt {species, name} | rename {name} | equip {item, on} | talk {message, history}
 */
require_once __DIR__ . '/../_lib/bootstrap.php';
$s = require_session();
$mid = $s['mid'];
$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
if ($method === 'GET') {
    $res = gs_call('pet.get', ['memberId' => $mid, 'greeted' => !empty($_GET['greeted'])]);
} elseif ($method === 'POST') {
    $b = read_json_body();
    $action = (string)($b['action'] ?? '');
    $res = match ($action) {
        'adopt'  => gs_call('pet.adopt', ['memberId' => $mid, 'species' => (string)($b['species'] ?? ''), 'name' => (string)($b['name'] ?? '')]),
        'rename' => gs_call('pet.rename', ['memberId' => $mid, 'name' => (string)($b['name'] ?? '')]),
        'equip'  => gs_call('pet.equip', ['memberId' => $mid, 'item' => (string)($b['item'] ?? ''), 'on' => !empty($b['on'])]),
        'talk'   => (function () use ($mid, $b) { rate_limit_check_actor('member.curriculum.ask', (string)$mid);
                      return gs_call('pet.talk', ['memberId' => $mid, 'message' => (string)($b['message'] ?? ''), 'history' => is_array($b['history'] ?? null) ? $b['history'] : []]); })(),
        default  => ['ok' => false, 'error' => 'unknown_action'],
    };
} else {
    json_error('method_not_allowed', 405);
}
if (empty($res['ok'])) json_send($res + ['ok' => false], 400);
unset($res['ok']); json_ok($res);
