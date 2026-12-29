<?php
/** Admin: join-form codes and the referral switch (domain/promo-codes.php). `fees` only. */
require_once __DIR__ . '/../_lib/bootstrap.php';
$s = require_admin();
$mid = $s['mid'];
if (($_SERVER['REQUEST_METHOD'] ?? 'GET') === 'GET') {
    $res = gs_call('admin.joincode.list', ['requesterId' => $mid]);
} else {
    $b = read_json_body();
    $action = (string)($b['action'] ?? '');
    $op = ['save' => 'admin.joincode.save', 'settings' => 'admin.joincode.settings'][$action] ?? '';
    if ($op === '') json_error('unknown_action', 400);
    $res = gs_call($op, array_merge(is_array($b['data'] ?? null) ? $b['data'] : [], ['requesterId' => $mid, 'ip' => client_ip()]));
}
if (empty($res['ok'])) json_send(['ok' => false, 'error' => $res['error'] ?? 'failed', 'field' => $res['field'] ?? null, 'detail' => $res['detail'] ?? null], ($res['error'] ?? '') === 'forbidden' ? 403 : 400);
unset($res['ok']); json_ok($res);
