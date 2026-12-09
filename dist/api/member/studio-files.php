<?php
require_once __DIR__ . '/../_lib/bootstrap.php';
$s = require_session();
$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
if (!in_array($method, ['GET','POST'], true)) json_error('method_not_allowed', 405);
$data = $method === 'POST' ? read_json_body() : $_GET;
$action = $method === 'POST' ? 'save' : (isset($data['assignmentId']) ? 'starter' : (isset($data['id']) ? 'open' : 'list'));
$r = gs_call('studio.files', ['memberId' => $s['mid'], 'action' => $action] + $data);
if (empty($r['ok'])) json_error($r['error'], match ($r['error']) {
    'course_required' => 403, 'not_found' => 404, 'revision_conflict' => 409, 'file_missing' => 404, 'storage_unavailable' => 503, default => 400,
});
unset($r['ok']);
json_ok($r);
