<?php
/**
 * The Learn engine for the signed-in member (domain/learn-engine.php): v2 lessons, adaptive review, portfolio.
 *   GET ?unit=ID            open a v2 lesson (resumes the attempt)
 *   GET ?view=home          streak, today's XP, review due, band
 *   GET ?view=portfolio     their verified work
 *   GET ?view=awaiting      (staff) tasks waiting for a person
 *   POST action=step | exit | exit_answer | make | feedback | review | review_answer | visibility | verify
 * A route does no work (CLAUDE.md §3): it reads input, calls one op, prints the result.
 */
require_once __DIR__ . '/../_lib/bootstrap.php';
$s = require_session();
$mid = $s['mid'];
$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';

if ($method === 'GET') {
    $view = (string)($_GET['view'] ?? '');
    if ($view === 'home') $res = gs_call('member.learn.v2.home', ['memberId' => $mid]);
    elseif ($view === 'portfolio') $res = gs_call('member.learn.portfolio', ['memberId' => $mid]);
    elseif ($view === 'awaiting') $res = gs_call('staff.learn.awaiting', ['requesterId' => $mid]);
    elseif (isset($_GET['unit'])) $res = gs_call('member.learn.v2.open', ['memberId' => $mid, 'unitId' => (string)$_GET['unit']]);
    else $res = ['ok' => false, 'error' => 'unknown_view'];
} elseif ($method === 'POST') {
    $b = read_json_body();
    $action = (string)($b['action'] ?? '');
    $base = ['memberId' => $mid, 'unitId' => (string)($b['unitId'] ?? ''), 'attemptId' => (int)($b['attemptId'] ?? 0)];
    switch ($action) {
        case 'step':
            $res = gs_call('member.learn.v2.step', $base + ['idx' => (int)($b['idx'] ?? -1), 'answer' => $b['answer'] ?? null, 'first' => $b['first'] ?? null,
                'tries' => (int)($b['tries'] ?? 1), 'answers' => is_array($b['answers'] ?? null) ? $b['answers'] : [],
                'results' => is_array($b['results'] ?? null) ? $b['results'] : [], 'skipTo' => !empty($b['skipTo']), 'stuck' => !empty($b['stuck']), 'selfJudge' => (string)($b['selfJudge'] ?? '')]);
            break;
        case 'exit':        $res = gs_call('member.learn.v2.exit', $base); break;
        case 'exit_answer': $res = gs_call('member.learn.v2.exit.answer', $base + ['answers' => is_array($b['answers'] ?? null) ? $b['answers'] : []]); break;
        case 'make':
            $res = gs_call('member.learn.v2.make', $base + ['code' => (string)($b['code'] ?? ''), 'reasoning' => (string)($b['reasoning'] ?? ''),
                'evidence' => (string)($b['evidence'] ?? ''), 'results' => is_array($b['results'] ?? null) ? $b['results'] : [],
                'stuck' => !empty($b['stuck']), 'runs' => (int)($b['runs'] ?? 0)]);
            break;
        case 'feedback':
            rate_limit_check_actor('member.curriculum.ask', (string)$mid);
            $res = gs_call('member.learn.v2.feedback', $base);
            break;
        case 'review':        $res = gs_call('member.learn.v2.review', ['memberId' => $mid]); break;
        case 'review_answer': $res = gs_call('member.learn.v2.review.answer', ['memberId' => $mid, 'reviewId' => (int)($b['reviewId'] ?? 0), 'n' => (int)($b['n'] ?? -1), 'answer' => $b['answer'] ?? null]); break;
        case 'visibility':    $res = gs_call('member.learn.portfolio.visibility', ['memberId' => $mid, 'entryId' => (string)($b['entryId'] ?? ''), 'visibility' => (string)($b['visibility'] ?? '')]); break;
        case 'verify':        $res = gs_call('staff.learn.verify', ['requesterId' => $mid, 'attemptId' => (int)($b['attemptId'] ?? 0), 'ok' => !empty($b['ok']), 'note' => (string)($b['note'] ?? ''), 'ip' => client_ip()]); break;
        default: $res = ['ok' => false, 'error' => 'unknown_action'];
    }
} else {
    json_error('method_not_allowed', 405);
}
if (empty($res['ok'])) json_send($res + ['ok' => false], in_array($res['error'] ?? '', ['forbidden', 'not_ngg_staff', 'out_of_scope'], true) ? 403 : 400);
unset($res['ok']); json_ok($res);
