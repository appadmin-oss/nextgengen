<?php
declare(strict_types=1);

require_once __DIR__ . '/../../tools/curriculum-v2-render.php';
require_once __DIR__ . '/../_lib/domain/curriculum.php';

function curriculum_v2_faults(bool $checkImport = false): array {
    $root = dirname(__DIR__, 2);
    $seedDir = 'api/_lib/seeds';
    $readJson = fn(string $file) => json_decode(file_get_contents($file), true, 512, JSON_THROW_ON_ERROR);
    $modules = array_column($readJson("$root/$seedDir/curriculum-modules-2026.json")['modules'], null, 'id');
    $identity = fn(array $l) => json_encode([$l['course'], $l['level'], $l['week'], $l['position']]);
    $faults = [];
    $completedSlots = [];
    foreach (glob("$root/$seedDir/curriculum-*.json") as $file) {
        $lessons = $readJson($file)['lessons'] ?? [];
        $v2 = array_filter($lessons, fn($l) => ($l['schema'] ?? null) === 2);
        if (!$v2) continue;
        $path = $seedDir . '/' . basename($file);
        $previous = shell_exec('git -C ' . escapeshellarg($root) . ' show ' . escapeshellarg("6859b8c1:$path") . ' 2>/dev/null');
        $baseline = [];
        if (!is_string($previous) || $previous === '') {
            $faults[] = "$path: cannot read baseline 6859b8c1";
        } else {
            $baseline = array_count_values(array_map($identity, json_decode($previous, true, 512, JSON_THROW_ON_ERROR)['lessons']));
            $current = array_count_values(array_map($identity, $lessons));
            if (array_diff_assoc($baseline, $current) || max($current) !== 1) $faults[] = "$path: baseline lesson identity missing or duplicated";
        }
        foreach ($v2 as $lesson) {
            $label = $identity($lesson);
            $completedSlots[$label] = true;
            $check = static function (bool $condition, string $reason) use (&$faults, $label): void {
                if (!$condition) $faults[] = "$label: $reason";
            };
            $steps = $lesson['steps'];
            $types = array_column($steps, 'type');
            $check(reset($types) === 'hook' && end($types) === 'reveal', 'hook and reveal must frame the session');
            $worked = array_search('worked', $types, true);
            $check($worked !== false && in_array('check', array_slice($types, 1, (int)$worked), true)
                && (bool)array_intersect(['predict', 'trace', 'parsons', 'fix', 'modify'], array_slice($types, (int)$worked + 1)),
                'worked example must follow teaching and precede practice');
            $teachRun = 0;
            foreach ($steps as $step) {
                $check(isset($step['est']) && is_int($step['est']) && $step['est'] >= 0, 'step estimate missing');
                if ($step['type'] === 'teach') {
                    $teachRun++;
                    $check($teachRun <= 2, 'more than two teachings without a response');
                    $check(count(preg_split('/\s+/u', trim($step['md']))) <= 110, 'teaching exceeds 110 words');
                    if (isset($step['media'])) {
                        $path = $step['media']['path'];
                        $check((bool)preg_match('~^tech/[a-z0-9-]+\.svg$~', $path)
                            && is_file("$root/assets/learn-media/$path") && filesize("$root/assets/learn-media/$path") <= 15360
                            && !empty($step['media']['alt']), 'SVG needs a matching asset, alt text and a size of at most 15 KB');
                    }
                } elseif (in_array($step['type'], ['check', 'predict', 'trace', 'parsons', 'fix', 'modify', 'resource'], true)) {
                    $teachRun = 0;
                }
                $licences = implode(' ', array_column($step['credits'] ?? [], 'licence'));
                $check(!preg_match('/BY-SA/i', $licences) || !preg_match('/BY-NC-SA/i', $licences), 'incompatible step credits');
            }
            $check($lesson['licence'] === 'original' || !empty($lesson['credits']), 'adaptation without credit');
            $module = $modules[$lesson['module']] ?? null;
            $allowed = isset($baseline[$label]) ? ($module['existingLessons'] ?? []) : ($module['plannedNewLessons'] ?? []);
            $check($module !== null && in_array($label, array_map($identity, $allowed), true), 'lesson identity absent from referenced module');
            $minutes = array_sum(array_column($steps, 'est')) + $lesson['make']['est'] + $lesson['exitTicket']['est'];
            $check(abs($minutes - $lesson['durationMins']) <= 0.15 * $lesson['durationMins'], 'session time out of range');
            $practice = $lesson['practice'];
            $total = 0;
            foreach (['core' => [6, 10, 40, 60], 'stretch' => [2, 4, 20, 30], 'contest' => [1, 3, 1, 30]] as $kind => [$low, $high, $min, $max]) {
                $problems = $practice[$kind];
                $time = array_sum(array_column($problems, 'est'));
                $total += $time;
                $check(count($problems) >= $low && count($problems) <= $high && $time >= $min && $time <= $max, "$kind practice size or time");
            }
            $check($total >= 60 && $total <= 90, 'total practice minutes out of range');
            foreach ($practice['contest'] as $problem) $check(!empty($problem['benchmark']) && !empty($problem['difficulty']), 'contest tags missing');
            $pool = $lesson['pool'];
            $category = array_count_values(array_column($pool, 'category'));
            $check(count($pool) >= max(15, $lesson['exitTicket']['draw'] * 3), 'pool smaller than three draws');
            $check(($category['application'] ?? 0) >= count($pool) * 0.6 && ($category['retrieval'] ?? 0) + ($category['recall'] ?? 0) <= count($pool) * 0.2,
                'pool application or recall ratio');
            $check(($category['retrieval'] ?? 0) >= $lesson['exitTicket']['fromEarlier'], 'insufficient earlier retrieval');
            $coverage = array_count_values(array_column($pool, 'objective'));
            $check(count($lesson['objectives']) >= 2 && count($lesson['objectives']) <= 4, 'objective count');
            foreach ($lesson['objectives'] as $i => $_) $check(($coverage[$i] ?? 0) >= 3, "objective $i lacks three items");
            $check(count(array_unique(array_column($pool, 'prompt'))) === count($pool), 'duplicate pool prompt');
            $positions = [];
            foreach ($pool as $item) {
                $check(isset($lesson['objectives'][$item['objective']]), 'unknown item objective');
                if ($item['kind'] !== 'mcq') continue;
                $answer = $item['answer'];
                $check(count($item['options']) === 4 && isset($item['options'][$answer]), 'four options and a valid answer required');
                $positions[] = $answer;
                foreach ($item['options'] as $i => $option) {
                    $check($i === $answer || !empty($option['why']), 'wrong option needs feedback');
                    $check(!preg_match('/^all of the above$/i', $option['text']), 'all-of-the-above option');
                }
            }
            $check(count(array_unique($positions)) >= min(4, count($positions)), 'MCQ positions are clustered');
            $required = array_filter($lesson['resources'], fn($r) => $r['required']);
            $check(count($required) <= 2, 'too many required resources');
            foreach ($required as $resource) {
                $check(count(array_unique($resource['verification'])) >= 2 && in_array('anchored-questions', $resource['verification'], true)
                    && !empty($resource['anchor']) && !empty($resource['dataMB']) && !empty($resource['offline']), 'incomplete required resource record');
                $offline = $resource['offlineCheck'] ?? [];
                $check(!empty($offline['prompt']) && !empty($offline['answer']), 'required reading needs a gradeable offline alternative');
                $uses = array_values(array_filter($steps, fn($s) => $s['type'] === 'resource' && $s['ref'] === $resource['id']));
                $anchorItems = $uses[0]['anchorItems'] ?? [];
                $check(count($uses) === 1 && count($anchorItems) >= 3 && count($anchorItems) <= 5
                    && count(array_filter($anchorItems, fn($q) => $q['anchor'] === $resource['anchor'])) === count($anchorItems), 'missing or invalid anchored items');
                if (!empty($offline['prompt']) && !empty($offline['answer'])) {
                    $check(count(array_filter($lesson['checks'], fn($c) => $c['kind'] === 'short'
                        && str_contains($c['prompt'], $offline['prompt']) && str_contains($c['answer'], $offline['answer']))) === 1,
                        'offline alternative absent from imported grading key');
                }
            }
            $check(!empty($lesson['routes']['new']) && !empty($lesson['routes']['already']), 'both routes are required');
            $make = $lesson['make'];
            $check(!empty($make['explain']) && !empty($make['rubric']), 'make needs an explanation and rubric');
            if ($lesson['course'] === 'Coding') $check($make['kind'] === 'sandbox', 'Coding make must use the sandbox');
            foreach ($steps as $step) {
                if (!in_array($step['type'], ['fix', 'modify'], true)) continue;
                $check(!empty($step['code']) && !empty($step['solution']) && !empty($step['tests']), 'guided sandbox step is incomplete');
            }
            if ($make['kind'] === 'sandbox') $check(!empty($make['starter']) && !empty($make['solution']) && !empty($make['tests']), 'make needs starter, solution and tests');
            $rendered = curriculum_v2_render($lesson);
            $check($rendered['body'] === $lesson['body'] && $rendered['checks'] === $lesson['checks']
                && $rendered['materials'] === $lesson['materials'], 'rendered fields are stale');
            if ($checkImport) {
                $import = curriculum_validate(['status' => 'published'] + $lesson, true);
                $check($import['ok'], 'published import rejected');
                if ($import['ok']) {
                    $check($import['unit']['body'] === $lesson['body'], 'import changed the learner text');
                    $check(count($import['checks']) === count($lesson['checks']), 'import lost an assessment');
                    foreach ($lesson['checks'] as $i => $q) {
                        $stored = $import['checks'][$i] ?? [];
                        $check(($stored['prompt'] ?? null) === $q['prompt']
                            && ($stored['answer'] ?? null) === ($q['answer'] ?? '')
                            && ($stored['rubric'] ?? null) === ($q['rubric'] ?? ''), 'import altered a prompt, key or rubric');
                    }
                }
            }
            foreach ($lesson['checks'] as $item) $check(in_array($item['kind'], CURR_CHECK_KINDS, true), 'unsupported importer check');
        }
    }
    $completed = [
        // Both Year 1s are complete: every week 1–24 holds three v2 lessons, and none may slip back.
        ['Coding', 'Full Stack Web Developer 2026', array_fill(1, 24, 3)],
        ['Cybersecurity', 'Year 1 · Foundation', array_fill(1, 24, 3)],
    ];
    foreach ($completed as [$course, $level, $positionsByWeek]) {
        foreach ($positionsByWeek as $week => $lastPosition) {
            for ($position = 1; $position <= $lastPosition; $position++) {
                $slot = $identity(compact('course', 'level', 'week', 'position'));
                if (!isset($completedSlots[$slot])) $faults[] = "Missing completed v2 lesson $slot";
            }
        }
    }
    return $faults;
}

if (realpath($_SERVER['SCRIPT_FILENAME'] ?? '') === __FILE__) {
    $faults = curriculum_v2_faults();
    foreach ($faults as $fault) fwrite(STDERR, "$fault\n");
    echo $faults ? count($faults) . " v2 curriculum faults\n" : "v2 curriculum validated\n";
    exit((int)(bool)$faults);
}
