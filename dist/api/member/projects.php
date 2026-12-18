<?php
/**
 * A member's projects (domain/projects.php): GET the ones they are on — their
 * group, who set it and the countdown; POST to mark their own part done, or
 * not done yet.
 *
 * The memberId comes from the SESSION, never the request: a child marks only
 * their own part.
 */
require_once __DIR__ . '/../_lib/bootstrap.php';
$s = require_member_session();
$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';

if ($method === 'GET') {
    $res = gs_call('member.projects', ['memberId' => $s['mid']]);
} elseif ($method === 'POST') {
    $b = read_json_body();
    rate_limit_check_actor('member.project', (string)$s['mid']);
    $base = ['memberId' => $s['mid'], 'projectId' => (string)($b['projectId'] ?? ''), 'ip' => client_ip()];
    // One route, one op per action (domain/project-team.php): mark my part, take a role, post to the board, review a teammate.
    $res = match ((string)($b['action'] ?? 'mark')) {
        'role'   => gs_call('member.project.role', $base + ['role' => (string)($b['role'] ?? '')]),
        'post'   => gs_call('member.project.post', $base + ['kind' => (string)($b['kind'] ?? 'update'), 'body' => (string)($b['body'] ?? '')]),
        'review' => gs_call('member.project.review', $base + ['ref' => (int)($b['ref'] ?? 0), 'didPart' => (int)($b['didPart'] ?? 0),
                        'helped' => (int)($b['helped'] ?? 0), 'explained' => (int)($b['explained'] ?? 0), 'praise' => (string)($b['praise'] ?? '')]),
        default  => gs_call('member.project.mark', $base + ['status' => (string)($b['status'] ?? ''), 'note' => (string)($b['note'] ?? ''), 'learned' => (string)($b['learned'] ?? '')]),
    };
} else {
    json_error('method_not_allowed', 405);
}
if (empty($res['ok'])) json_error($res['error'] ?? 'failed', 400);
unset($res['ok']); json_ok($res);
