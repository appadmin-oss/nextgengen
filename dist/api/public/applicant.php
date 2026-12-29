<?php
/**
 * Public: the applicant's waiting room (domain/applicant.php). POST {action: pass|status|lite|mark}. A pass comes
 * from the reference and email; everything else needs it. Not a session: no cookie, no member op.
 */
require_once __DIR__ . '/../_lib/bootstrap.php';
require_method('POST');
$b = read_json_body();
$action = (string)($b['action'] ?? '');
rate_limit_check($action === 'pass' ? 'applicant.pass' : 'applicant.read');
$t = substr((string)($b['t'] ?? ''), 0, 80);
if ($action === 'pass') $res = gs_call('public.applicant.pass', ['ref' => v_safe_text((string)($b['ref'] ?? ''), 40), 'email' => v_safe_text((string)($b['email'] ?? ''), 190), 'ip' => client_ip()]);
elseif ($action === 'status') $res = gs_call('public.applicant.status', ['t' => $t]);
elseif ($action === 'lite') $res = gs_call('public.labs.lite', ['t' => $t, 'lab' => substr((string)($b['lab'] ?? ''), 0, 20), 'band' => substr((string)($b['band'] ?? ''), 0, 40)]);
elseif ($action === 'mark') $res = gs_call('public.labs.lite.mark', ['t' => $t, 'id' => is_array($b['id'] ?? null) ? $b['id'] : [], 'answer' => $b['answer'] ?? '']);
else json_error('unknown_action', 400);
if (empty($res['ok'])) json_send(['ok' => false, 'error' => $res['error'] ?? 'failed', 'field' => $res['field'] ?? null, 'detail' => $res['detail'] ?? null], ($res['error'] ?? '') === 'pass_expired' ? 401 : 400);
unset($res['ok']); json_ok($res);
