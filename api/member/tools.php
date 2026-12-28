<?php
/** Study tools (/study): flashcards, focus and typing logs, a deck from a lesson (domain/study-tools.php). The member's own, always. */
require_once __DIR__ . '/../_lib/bootstrap.php';
$s = require_member_session();
$mid = (string)($s['mid'] ?? '');
$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
const TOOLS_READ = ['decks' => 'member.tools.decks', 'deck' => 'member.tools.deck', 'due' => 'member.tools.due', 'stats' => 'member.tools.stats', 'lessons' => 'member.tools.lessons', 'typing' => 'member.tools.typing'];
const TOOLS_WRITE = ['save' => 'member.tools.deck.save', 'delete' => 'member.tools.deck.delete', 'review' => 'member.tools.review', 'log' => 'member.tools.log', 'ai' => 'member.tools.cards.ai',
                     'quiz' => 'member.tools.quiz.ai', 'notes' => 'member.tools.notes.ai', 'typing' => 'member.tools.typing.run', 'typingText' => 'member.tools.typing.text', 'typingTest' => 'member.tools.typing.test'];
if ($method === 'GET') {
    $op = TOOLS_READ[(string)($_GET['view'] ?? '')] ?? null;
    if (!$op) json_error('unknown_view', 400);
    $res = gs_call($op, ['memberId' => $mid, 'deckId' => (string)($_GET['deckId'] ?? '')]);
} elseif ($method === 'POST') {
    $b = read_json_body();
    $op = TOOLS_WRITE[(string)($b['action'] ?? '')] ?? null;
    if (!$op) json_error('unknown_action', 400);
    if (in_array($op, ['member.tools.cards.ai', 'member.tools.quiz.ai', 'member.tools.notes.ai', 'member.tools.typing.text'], true)) rate_limit_check_actor('member.curriculum.ask', $mid);
    /* The typing course is computer only (owner, 28 Dec 2026): the device is the request's own, never the body's. */
    $dev = in_array($op, ['member.tools.typing.run', 'member.tools.typing.test'], true) ? ['device' => ['ua' => (string)($_SERVER['HTTP_USER_AGENT'] ?? ''), 'mobile' => (string)($_SERVER['HTTP_SEC_CH_UA_MOBILE'] ?? '')]] : [];
    $res = gs_call($op, ['memberId' => $mid] + $dev + array_diff_key($b, ['memberId' => 1, 'action' => 1, 'device' => 1]));
} else {
    json_error('method_not_allowed', 405);
}
if (empty($res['ok'])) json_send(['ok' => false, 'error' => (string)($res['error'] ?? 'failed')] + array_diff_key($res, ['ok' => 1]), ($res['error'] ?? '') === 'not_found' ? 404 : 400);
unset($res['ok']); json_ok($res);
