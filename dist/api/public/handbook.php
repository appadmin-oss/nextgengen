<?php
/** Public: the Member Handbook, one edition, with every fee and rule as it stands today (domain/handbook.php). */
require_once __DIR__ . '/../_lib/bootstrap.php';
require_method('GET');
$res = gs_call('public.handbook', ['edition' => (string)($_GET['edition'] ?? '') === 'online' ? 'online' : 'centre']);
if (empty($res['ok'])) json_send(['ok' => false, 'error' => $res['error'] ?? 'failed'], 400);
unset($res['ok']); json_ok($res);
