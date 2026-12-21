<?php
/**
 * Admin: pet names waiting for approval (domain/pets.php). Needs `people`; centre-scoped.
 *   GET                         the queue
 *   POST {memberId, approve}    approve (true) or reject (false) one name
 */
require_once __DIR__ . '/../_lib/bootstrap.php';
$s = require_admin();
$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
if ($method === 'GET') {
    $res = gs_call('admin.pets.names', ['requesterId' => $s['mid']]);
} elseif ($method === 'POST') {
    $b = read_json_body();
    $res = gs_call('admin.pets.names.decide', ['requesterId' => $s['mid'], 'memberId' => (string)($b['memberId'] ?? ''), 'approve' => !empty($b['approve']), 'ip' => client_ip()]);
} else {
    json_error('method_not_allowed', 405);
}
if (empty($res['ok'])) json_send($res + ['ok' => false], ($res['error'] ?? '') === 'forbidden' || ($res['error'] ?? '') === 'out_of_scope' ? 403 : 400);
unset($res['ok']); json_ok($res);
