<?php
/**
 * Afrovanguard's verification hub asking about one NGG document
 * (domain/verify-hub.php → hub_verify). Signed with the shared secret under
 * the purpose "verify."; with no secret configured the endpoint does not exist.
 */
require_once __DIR__ . '/../_lib/bootstrap.php';
require_method('POST');
rate_limit_check('hook');

$secret = trim((string)($CONFIG['afrovanguard']['ngv_webhook_secret'] ?? ''));
if ($secret === '') json_error('hook_disabled', 404);

$raw = file_get_contents('php://input', false, null, 0, 4 * 1024) ?: '';
if (!hub_verify_signature_ok($secret, (string)($_SERVER['HTTP_X_NGG_TIMESTAMP'] ?? ''), $raw, (string)($_SERVER['HTTP_X_NGG_SIGNATURE'] ?? ''))) {
    audit('hook.verify.bad_sig', null, '', ['ip' => client_ip()], client_ip());
    json_error('bad_signature', 401);
}
$body = json_decode($raw, true);
if (!is_array($body) || (string)($body['op'] ?? '') !== 'verify') json_error('unknown_op', 400);
$res = hub_verify($body);
unset($res['ok']);
json_ok($res);
