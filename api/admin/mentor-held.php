<?php
/**
 * Admin: mentor messages the conduct check held (domain/mentor-portal.php). Needs `safeguarding`; centre-scoped.
 *   GET                               the queue
 *   POST {id, decision, note}         send | return (note required) | keep (note required)
 */
require_once __DIR__ . '/../_lib/bootstrap.php';
$s = require_admin();
$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
if ($method === 'GET') {
    $res = gs_call('admin.mentor.held', ['requesterId' => $s['mid']]);
} elseif ($method === 'POST') {
    $b = read_json_body();
    $res = gs_call('admin.mentor.held.decide', ['requesterId' => $s['mid'], 'id' => (int)($b['id'] ?? 0), 'decision' => (string)($b['decision'] ?? ''), 'note' => (string)($b['note'] ?? ''), 'ip' => client_ip()]);
} else {
    json_error('method_not_allowed', 405);
}
if (empty($res['ok'])) json_send($res + ['ok' => false], ($res['error'] ?? '') === 'forbidden' || ($res['error'] ?? '') === 'out_of_scope' ? 403 : 400);
unset($res['ok']); json_ok($res);
