<?php
/** Public: is this join-form code live, and what is it worth? The same check the submit runs (domain/promo-codes.php). */
require_once __DIR__ . '/../_lib/bootstrap.php';
require_method('POST');
rate_limit_check('promo.check');
$b = read_json_body();
$res = gs_call('public.joincode.check', ['code' => v_safe_text((string)($b['code'] ?? ''), 40), 'mode' => (string)($b['mode'] ?? '') === 'online' ? 'online' : 'centre']);
if (empty($res['ok'])) json_send(['ok' => false, 'error' => $res['error'] ?? 'failed', 'detail' => $res['detail'] ?? null], 400);
unset($res['ok']); json_ok($res);
