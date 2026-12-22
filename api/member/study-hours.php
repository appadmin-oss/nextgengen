<?php
/**
 * Study Hours for the signed-in member (domain/study-hours.php).
 *   GET                 the week: policy, their times, this week's topics, today's hour, the last fortnight
 *   POST action=slots   {slots:[{dow, start}]}       their own times (the days and minutes are the policy's)
 *   POST action=topics  {topics:[{subject, topic}]}  what school is teaching this week
 *   POST action=start | later | finish {sessionId}
 *   POST action=answer  {sessionId, idx, answer, pasted}  marked and timed on the server
 */
require_once __DIR__ . '/../_lib/bootstrap.php';
$s = require_session();
$mid = $s['mid'];
if (($_SERVER['REQUEST_METHOD'] ?? 'GET') === 'GET') {
    $res = gs_call('member.studyhours.get', ['memberId' => $mid]);
} else {
    require_method('POST');
    $b = read_json_body();
    $action = (string)($b['action'] ?? '');
    $sid = (string)($b['sessionId'] ?? '');
    switch ($action) {
        case 'slots':  $res = gs_call('member.studyhours.slots', ['memberId' => $mid, 'slots' => is_array($b['slots'] ?? null) ? $b['slots'] : null]); break;
        case 'topics': $res = gs_call('member.studyhours.topics', ['memberId' => $mid, 'topics' => is_array($b['topics'] ?? null) ? $b['topics'] : null]); break;
        case 'class':  $res = gs_call('member.studyhours.class', ['memberId' => $mid, 'class' => (string)($b['class'] ?? '')]); break;
        case 'start':  $res = gs_call('member.studyhours.start', ['memberId' => $mid]); break;
        case 'later':  $res = gs_call('member.studyhours.later', ['memberId' => $mid]); break;
        case 'finish': $res = gs_call('member.studyhours.finish', ['memberId' => $mid, 'sessionId' => $sid]); break;
        case 'answer':
            rate_limit_check_actor('member.studyhours.answer', 'member:' . $mid);
            $res = gs_call('member.studyhours.answer', ['memberId' => $mid, 'sessionId' => $sid, 'idx' => (int)($b['idx'] ?? -1),
                'answer' => (string)($b['answer'] ?? ''), 'pasted' => (int)($b['pasted'] ?? 0)]);
            break;
        default: $res = ['ok' => false, 'error' => 'unknown_action'];
    }
}
if (empty($res['ok'])) json_send($res + ['ok' => false], ($res['error'] ?? '') === 'not_found' ? 404 : 400);
unset($res['ok']); json_ok($res);
