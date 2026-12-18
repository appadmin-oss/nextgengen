<?php
/* ═══════════════════════════════════════════════════════════════════════════
   TEAM PROJECTS — working together on an assigned project (owner, 18 Dec 2026:
   "add collaborative projects … make them strong, not just want to pass").

   A project's groups (domain/projects.php) were only a list of names. This
   gives a group the three things real teamwork needs, all on the server so
   every teammate sees the same thing:

     · ROLES — each child takes one role in their group (Planner, Builder,
       Researcher, Tester, Presenter). A role is held by one person per group,
       so the work is shared out rather than done by whoever is fastest.
     · A BOARD — updates, questions and ideas posted to the group. Teammates
       and the staff on the project see it; nobody else does. Children's text
       goes through the community screen (community_screen): a crisis is
       answered and raised, an unsafe post is refused, a borderline one is
       held until an adult releases it. Contact details are refused outright.
     · PEER REVIEW — once their own part is done, each child rates each
       teammate on three things (did their part, helped others, explained
       their thinking) and names one specific thing they did well. A child
       sees what their team said only as a summary, and only once two or more
       have reviewed them, so no single review can be traced to its writer.
       Staff see the per-person summary, with a quiet-part signal when the
       team says someone did not do their part.

   Finishing a part asks for what you did AND what you learned
   (member_project_mark): saying it back in your own words is the exercise.

   Children are named to each other by first name only (mp_first), staff by
   title and surname (staff_public_names), as everywhere else in the portal.
   Tables: project_people.role / .learned, project_posts, project_reviews
   (migration 255).
   ═══════════════════════════════════════════════════════════════════════════ */

const PROJECT_ROLES = [
    'planner'    => ['Planner', 'Keeps the plan and the dates; makes sure every job has a name on it.'],
    'builder'    => ['Builder', 'Makes the thing: the model, the code, the poster, the garden bed.'],
    'researcher' => ['Researcher', 'Finds out what is known already and where the facts came from.'],
    'tester'     => ['Tester', 'Tries it, finds what breaks, and checks it against what was asked.'],
    'presenter'  => ['Presenter', 'Tells the story at the end: what you made, why, and what changed.'],
];
const PROJECT_POST_KINDS = ['update' => 'Update', 'ask' => 'Question', 'idea' => 'Idea'];
const PROJECT_POST_MAX = 600;
const PROJECT_POSTS_SHOWN = 40;
const PROJECT_POSTS_PER_DAY = 30;        // per person per project: a board, not a chat stream
const PROJECT_PRAISE_MIN = 15;
const PROJECT_LEARNED_MIN = 15;
const PROJECT_REVIEW_SHOW_MIN = 2;       // reviews needed before a child sees their summary

/** A child's own part on a project, with the project, or an error. */
function project_team_part(string $mid, string $pid): array {
    $pr = $pid === '' ? null : db_row('SELECT * FROM projects WHERE projectId = ? LIMIT 1', [$pid]);
    if (!$pr || $pr['status'] === 'cancelled') return ['ok' => false, 'error' => 'not_found'];
    $part = db_row("SELECT * FROM project_people WHERE projectId = ? AND kind = 'member' AND personId = ? LIMIT 1", [$pid, $mid]);
    if (!$part) return ['ok' => false, 'error' => 'not_on_project'];
    return ['ok' => true, 'project' => $pr, 'part' => $part];
}

/** Phone numbers, emails and street addresses do not go on a children's board. */
function project_has_contact(string $t): bool {
    return (bool)preg_match('/[\w.+-]+@[\w-]+\.[\w.]+|(\+?\d[\d\s().-]{8,}\d)|\b(whatsapp|snap(chat)?|instagram|tiktok)\b\s*[:@]/iu', $t);
}

/**
 * The team side of a child's projects, for member_projects: one query per
 * table across every project, never per project or per person.
 * Returns [projectId => [...]].
 */
function project_team_for_member(string $mid, array $projectIds, array $peopleByProject, array $titled): array {
    if (!$projectIds) return [];
    $ph = implode(',', array_fill(0, count($projectIds), '?'));
    $parts = db_all("SELECT id, projectId, kind, personId, groupName, role, learned, status FROM project_people WHERE projectId IN ($ph)", $projectIds);
    $byP = [];
    foreach ($parts as $r) $byP[(string)$r['projectId']][] = $r;
    $posts = db_all("SELECT * FROM project_posts WHERE projectId IN ($ph) ORDER BY id DESC LIMIT 2000", $projectIds);
    $reviews = db_all("SELECT projectId, reviewerId, revieweeId, didPart, helped, explained, praise FROM project_reviews WHERE projectId IN ($ph) AND (reviewerId = ? OR revieweeId = ?)",
        array_merge($projectIds, [$mid, $mid]));
    $kidName = [];
    foreach ($peopleByProject as $list) foreach ($list as $x) if ($x['kind'] === 'member') $kidName[$x['id']] = mp_first($x['name']);
    $mentorMember = [];
    foreach ($peopleByProject as $list) foreach ($list as $x) if ($x['kind'] === 'mentor') $mentorMember[$x['id']] = $x['memberId'];

    $out = [];
    foreach ($projectIds as $pid) {
        $rows = $byP[$pid] ?? [];
        $me = null;
        foreach ($rows as $r) if ($r['kind'] === 'member' && $r['personId'] === $mid) $me = $r;
        if (!$me) continue;
        $grp = (string)$me['groupName'];
        $team = array_values(array_filter($rows, static fn($r) => (string)$r['groupName'] === $grp));
        $taken = [];
        foreach ($team as $r) if ((string)($r['role'] ?? '') !== '' && $r['kind'] === 'member') $taken[$r['role']] = $r['personId'] === $mid ? 'you' : ($kidName[$r['personId']] ?? 'A teammate');
        $mates = [];
        foreach ($team as $r) if ($r['kind'] === 'member' && $r['personId'] !== $mid && $r['status'] !== 'excused')
            $mates[] = ['ref' => (int)$r['id'], 'name' => $kidName[$r['personId']] ?? 'A teammate', 'role' => (string)($r['role'] ?? ''),
                        'roleL' => PROJECT_ROLES[$r['role'] ?? '__'][0] ?? ''];
        // The board: this group's posts. Hidden ones are gone; a held one is seen only by its writer.
        $board = [];
        foreach ($posts as $x) {
            if ($x['projectId'] !== $pid || (string)$x['groupName'] !== $grp) continue;
            $mine = $x['authorKind'] === 'member' && $x['authorId'] === $mid;
            if ((int)$x['hidden'] === 1 || ((int)$x['hidden'] === 2 && !$mine)) continue;
            $who = $mine ? 'You' : ($x['authorKind'] === 'member' ? ($kidName[$x['authorId']] ?? 'A teammate')
                : ($titled[$mentorMember[$x['authorId']] ?? $x['authorId']] ?? 'Your mentor'));
            $board[] = ['id' => (int)$x['id'], 'who' => $who, 'kind' => (string)$x['kind'], 'kindL' => PROJECT_POST_KINDS[$x['kind']] ?? 'Update',
                        'body' => (string)$x['body'], 'at' => (string)$x['createdAt'], 'held' => (int)$x['hidden'] === 2, 'mine' => $mine];
            if (count($board) >= PROJECT_POSTS_SHOWN) break;
        }
        // Reviews I have written, and a summary of the ones about me.
        $wrote = []; $about = [];
        foreach ($reviews as $rv) {
            if ($rv['projectId'] !== $pid) continue;
            if ($rv['reviewerId'] === $mid) $wrote[$rv['revieweeId']] = true;
            if ($rv['revieweeId'] === $mid) $about[] = $rv;
        }
        $refToId = [];
        foreach ($team as $r) $refToId[(int)$r['id']] = $r['personId'];
        $owed = [];
        foreach ($mates as $m) if (empty($wrote[$refToId[$m['ref']]])) $owed[] = $m;
        $summary = null;
        if (count($about) >= PROJECT_REVIEW_SHOW_MIN) {
            $avg = static fn($k) => round(array_sum(array_column($about, $k)) / count($about), 1);
            $praise = array_values(array_filter(array_map(static fn($r) => trim((string)$r['praise']), $about)));
            shuffle($praise);     // never in the order the reviews were written
            $summary = ['n' => count($about), 'didPart' => $avg('didPart'), 'helped' => $avg('helped'), 'explained' => $avg('explained'), 'praise' => $praise];
        }
        $out[$pid] = [
            'role' => (string)($me['role'] ?? ''), 'learned' => (string)($me['learned'] ?? ''),
            'roles' => array_map(static fn($k, $v) => ['id' => $k, 'label' => $v[0], 'what' => $v[1], 'takenBy' => $taken[$k] ?? ''], array_keys(PROJECT_ROLES), array_values(PROJECT_ROLES)),
            'teammates' => $mates, 'board' => $board,
            'canReview' => $me['status'] === 'done' && count($mates) > 0, 'reviewsOwed' => $owed,
            'reviewsAbout' => count($about), 'summary' => $summary, 'reviewShowMin' => PROJECT_REVIEW_SHOW_MIN,
        ];
    }
    return $out;
}

/** member.project.role — take a role in my group (one person per role per group), or give it up (''). */
function member_project_role(array $p): array {
    $mid = trim((string)($p['memberId'] ?? '')); $pid = trim((string)($p['projectId'] ?? ''));
    $role = strtolower(trim((string)($p['role'] ?? '')));
    if ($role !== '' && !isset(PROJECT_ROLES[$role])) return ['ok' => false, 'error' => 'bad_role'];
    $x = project_team_part($mid, $pid); if (empty($x['ok'])) return $x;
    if ($x['project']['status'] === 'closed') return ['ok' => false, 'error' => 'project_closed'];
    if ($role !== '' && db_row("SELECT 1 FROM project_people WHERE projectId = ? AND groupName = ? AND kind = 'member' AND role = ? AND personId <> ?",
        [$pid, (string)$x['part']['groupName'], $role, $mid])) return ['ok' => false, 'error' => 'role_taken'];
    db_update('project_people', ['role' => $role], ['projectId' => $pid, 'kind' => 'member', 'personId' => $mid]);
    return ['ok' => true, 'role' => $role];
}

/** member.project.post — post an update, a question or an idea to my group's board. */
function member_project_post(array $p): array {
    $mid = trim((string)($p['memberId'] ?? '')); $pid = trim((string)($p['projectId'] ?? ''));
    $kind = (string)($p['kind'] ?? 'update');
    if (!isset(PROJECT_POST_KINDS[$kind])) return ['ok' => false, 'error' => 'bad_kind'];
    $body = trim(preg_replace('/\s+/u', ' ', (string)($p['body'] ?? '')));
    if (mb_strlen($body) < 3) return ['ok' => false, 'error' => 'say_more'];
    if (mb_strlen($body) > PROJECT_POST_MAX) return ['ok' => false, 'error' => 'too_long'];
    $x = project_team_part($mid, $pid); if (empty($x['ok'])) return $x;
    if ($x['project']['status'] === 'closed') return ['ok' => false, 'error' => 'project_closed'];
    if (project_has_contact($body)) return ['ok' => false, 'error' => 'no_contact_details'];
    $since = gmdate('Y-m-d\TH:i:s', time() - 86400);
    if ((int)db_row("SELECT COUNT(*) c FROM project_posts WHERE projectId = ? AND authorKind = 'member' AND authorId = ? AND createdAt >= ?", [$pid, $mid, $since])['c'] >= PROJECT_POSTS_PER_DAY)
        return ['ok' => false, 'error' => 'slow_down'];
    $sc = function_exists('community_screen') ? community_screen($body) : ['verdict' => 'ok', 'crisis' => false];
    if (!empty($sc['crisis'])) {
        if (function_exists('community_raise_safeguarding')) community_raise_safeguarding($mid, 'post', $body, 'project:' . $pid, (string)($p['ip'] ?? ''));
        return ['ok' => false, 'error' => 'safeguarding'];
    }
    if (($sc['verdict'] ?? 'ok') === 'block') return ['ok' => false, 'error' => 'not_allowed'];
    $held = ($sc['verdict'] ?? 'ok') === 'review';
    db_insert('project_posts', ['projectId' => $pid, 'groupName' => (string)$x['part']['groupName'], 'authorKind' => 'member', 'authorId' => $mid,
        'kind' => $kind, 'body' => $body, 'hidden' => $held ? 2 : 0, 'createdAt' => now_iso()]);
    return ['ok' => true, 'held' => $held];
}

/** member.project.review — rate one teammate (by their part's ref) once my own part is done. */
function member_project_review(array $p): array {
    $mid = trim((string)($p['memberId'] ?? '')); $pid = trim((string)($p['projectId'] ?? ''));
    $x = project_team_part($mid, $pid); if (empty($x['ok'])) return $x;
    if ($x['part']['status'] !== 'done') return ['ok' => false, 'error' => 'finish_your_part_first'];
    $mate = db_row("SELECT personId, groupName, kind, status FROM project_people WHERE id = ? AND projectId = ? LIMIT 1", [(int)($p['ref'] ?? 0), $pid]);
    if (!$mate || $mate['kind'] !== 'member' || (string)$mate['groupName'] !== (string)$x['part']['groupName'] || $mate['status'] === 'excused') return ['ok' => false, 'error' => 'not_your_teammate'];
    if ($mate['personId'] === $mid) return ['ok' => false, 'error' => 'not_yourself'];
    $sc = [];
    foreach (['didPart', 'helped', 'explained'] as $k) { $v = (int)($p[$k] ?? 0); if ($v < 1 || $v > 3) return ['ok' => false, 'error' => 'rate_all_three']; $sc[$k] = $v; }
    $praise = trim(preg_replace('/\s+/u', ' ', (string)($p['praise'] ?? '')));
    if (mb_strlen($praise) < PROJECT_PRAISE_MIN) return ['ok' => false, 'error' => 'name_one_thing'];
    $praise = mb_substr($praise, 0, 300);
    if (project_has_contact($praise)) return ['ok' => false, 'error' => 'no_contact_details'];
    $scr = function_exists('community_screen') ? community_screen($praise) : ['verdict' => 'ok'];
    if (!empty($scr['crisis']) || ($scr['verdict'] ?? 'ok') === 'block') return ['ok' => false, 'error' => 'not_allowed'];
    if (db_row('SELECT 1 FROM project_reviews WHERE projectId = ? AND reviewerId = ? AND revieweeId = ?', [$pid, $mid, $mate['personId']])) return ['ok' => false, 'error' => 'already_reviewed'];
    db_insert('project_reviews', ['projectId' => $pid, 'reviewerId' => $mid, 'revieweeId' => (string)$mate['personId']] + $sc + ['praise' => $praise, 'createdAt' => now_iso()]);
    return ['ok' => true];
}

/**
 * For staff views of a project (mentor portal, Control Room): per person the
 * role, what they learned and the peer summary with a quiet-part signal; per
 * group the board, held posts included so an adult can release them.
 * One query per table. Returns ['people' => [projectId => [personId => …]], 'boards' => [projectId => [group => posts]]].
 */
function project_team_for_staff(array $projectIds): array {
    if (!$projectIds) return ['people' => [], 'boards' => []];
    $ph = implode(',', array_fill(0, count($projectIds), '?'));
    $people = [];
    foreach (db_all("SELECT projectId, kind, personId, role, learned FROM project_people WHERE projectId IN ($ph)", $projectIds) as $r)
        $people[$r['projectId']][$r['kind'] . ':' . $r['personId']] = ['role' => (string)($r['role'] ?? ''), 'roleL' => PROJECT_ROLES[$r['role'] ?? '__'][0] ?? '', 'learned' => (string)($r['learned'] ?? ''), 'peer' => null];
    $agg = [];
    foreach (db_all("SELECT projectId, revieweeId, COUNT(*) n, AVG(didPart) d, AVG(helped) h, AVG(explained) e FROM project_reviews WHERE projectId IN ($ph) GROUP BY projectId, revieweeId", $projectIds) as $r)
        $agg[$r['projectId']][$r['revieweeId']] = $r;
    foreach ($agg as $pid => $list) foreach ($list as $who => $r) if (isset($people[$pid]['member:' . $who])) {
        $d = round((float)$r['d'], 1);
        $people[$pid]['member:' . $who]['peer'] = ['n' => (int)$r['n'], 'didPart' => $d, 'helped' => round((float)$r['h'], 1), 'explained' => round((float)$r['e'], 1),
            // Two or more teammates saying, on average, that someone did not do their part is worth a quiet word.
            'quiet' => (int)$r['n'] >= PROJECT_REVIEW_SHOW_MIN && $d < 1.75];
    }
    $names = [];
    $boards = [];
    $rows = db_all("SELECT * FROM project_posts WHERE projectId IN ($ph) ORDER BY id DESC LIMIT 3000", $projectIds);
    $ids = array_values(array_unique(array_column(array_filter($rows, static fn($r) => $r['authorKind'] === 'member'), 'authorId')));
    if ($ids) $names = array_column(db_all('SELECT memberId, fullName FROM members WHERE memberId IN (' . implode(',', array_fill(0, count($ids), '?')) . ')', $ids), 'fullName', 'memberId');
    $mIds = array_values(array_unique(array_column(array_filter($rows, static fn($r) => $r['authorKind'] === 'mentor'), 'authorId')));
    $mNames = $mIds ? array_column(db_all('SELECT mentorId, fullName FROM mentors WHERE mentorId IN (' . implode(',', array_fill(0, count($mIds), '?')) . ')', $mIds), 'fullName', 'mentorId') : [];
    foreach ($rows as $x) {
        $k = (string)$x['groupName'];
        if (count($boards[$x['projectId']][$k] ?? []) >= PROJECT_POSTS_SHOWN) continue;
        $boards[$x['projectId']][$k][] = ['id' => (int)$x['id'], 'who' => $x['authorKind'] === 'member' ? (string)($names[$x['authorId']] ?? $x['authorId']) : (string)($mNames[$x['authorId']] ?? 'Mentor'),
            'kind' => (string)$x['kind'], 'kindL' => PROJECT_POST_KINDS[$x['kind']] ?? 'Update', 'body' => (string)$x['body'], 'at' => (string)$x['createdAt'],
            'state' => [0 => 'shown', 1 => 'hidden', 2 => 'held'][(int)$x['hidden']] ?? 'shown'];
    }
    return ['people' => $people, 'boards' => $boards];
}

/** Lay the staff team view onto project_shape() output. */
function project_team_attach(array $shaped, array $team): array {
    $pid = $shaped['projectId'];
    foreach ($shaped['groups'] as &$g) {
        foreach ($g['people'] as &$x) $x += ($team['people'][$pid][$x['kind'] . ':' . $x['id']] ?? ['role' => '', 'roleL' => '', 'learned' => '', 'peer' => null]);
        unset($x);
        $g['board'] = $team['boards'][$pid][$g['name']] ?? [];
    }
    unset($g);
    if (isset($shaped['people'])) foreach ($shaped['people'] as &$x) $x += ($team['people'][$pid][$x['kind'] . ':' . $x['id']] ?? ['role' => '', 'roleL' => '', 'learned' => '', 'peer' => null]);
    unset($x);
    return $shaped;
}

/**
 * projectPost / projectPostSet — staff on the mentor portal post to a group's
 * board on a project they set or are on, and the project's creator shows,
 * hides or releases a post.
 */
function member_mp_project_post(array $p): array {
    $g = mp_gate($p); if (empty($g['ok'])) return $g;
    $pid = trim((string)($p['projectId'] ?? ''));
    $pr = db_row('SELECT * FROM projects WHERE projectId = ? LIMIT 1', [$pid]);
    if (!$pr || $pr['status'] === 'cancelled') return ['ok' => false, 'error' => 'not_found'];
    $mine = (string)($g['mentorId'] ?? '');
    $creator = (string)$pr['createdBy'] === $g['me'];
    $part = $mine === '' ? null : db_row("SELECT groupName FROM project_people WHERE projectId = ? AND kind = 'mentor' AND personId = ?", [$pid, $mine]);
    if (!$creator && !$part) return ['ok' => false, 'error' => 'forbidden'];
    $grp = $creator ? trim((string)($p['group'] ?? '')) : (string)$part['groupName'];
    $body = trim(preg_replace('/\s+/u', ' ', (string)($p['body'] ?? '')));
    if (mb_strlen($body) < 3 || mb_strlen($body) > PROJECT_POST_MAX) return ['ok' => false, 'error' => 'say_more'];
    $kind = isset(PROJECT_POST_KINDS[(string)($p['kind'] ?? '')]) ? (string)$p['kind'] : 'update';
    db_insert('project_posts', ['projectId' => $pid, 'groupName' => $grp, 'authorKind' => 'mentor', 'authorId' => $mine !== '' ? $mine : $g['me'],
        'kind' => $kind, 'body' => $body, 'hidden' => 0, 'createdAt' => now_iso()]);
    return ['ok' => true];
}

function member_mp_project_post_set(array $p): array {
    $g = mp_gate($p); if (empty($g['ok'])) return $g;
    $post = db_row('SELECT pp.*, pr.createdBy FROM project_posts pp JOIN projects pr ON pr.projectId = pp.projectId WHERE pp.id = ? LIMIT 1', [(int)($p['postId'] ?? 0)]);
    if (!$post) return ['ok' => false, 'error' => 'not_found'];
    if ((string)$post['createdBy'] !== $g['me']) return ['ok' => false, 'error' => 'forbidden'];
    $state = (string)($p['state'] ?? '');
    if (!in_array($state, ['shown', 'hidden'], true)) return ['ok' => false, 'error' => 'bad_state'];
    db_update('project_posts', ['hidden' => $state === 'hidden' ? 1 : 0, 'hiddenBy' => $g['me']], ['id' => (int)$post['id']]);
    audit('project.post.' . $state, $g['me'], (string)$post['projectId'], ['postId' => (int)$post['id']], (string)($p['ip'] ?? ''));
    return ['ok' => true];
}
