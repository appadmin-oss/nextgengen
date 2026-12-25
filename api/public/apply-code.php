<?php
/**
 * Public: email a 6-digit code to a parent (NGG Online, docs/ONLINE-JOIN-V2.md). Entering it on the form proves
 * the address and is the parent's agreement to the online terms. Rate limited per minute and hour per address
 * (domain) and per IP (here), so it cannot be used to mail anyone repeatedly.
 */
require_once __DIR__ . '/../_lib/bootstrap.php';
require_method('POST');
rate_limit_check('apply.code');
rate_limit_check('apply.code.hour');
$b = read_json_body();
$res = gs_call('public.apply.parent_code', ['email' => v_safe_text((string)($b['email'] ?? ''), 190), 'first' => v_safe_text((string)($b['first'] ?? ''), 40), 'ip' => client_ip()]);
if (empty($res['ok'])) json_send(['ok' => false, 'error' => $res['error'] ?? 'failed', 'detail' => $res['detail'] ?? null], 400);
unset($res['ok']); json_ok($res);
