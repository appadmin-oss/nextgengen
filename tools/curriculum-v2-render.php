<?php
declare(strict_types=1);

/** Render the v2 authoring fields into the current importer format. */
function curriculum_v2_render(array $lesson): array {
    $sections = [
        "## Your routes\n\n**If this is new:** " . $lesson['routes']['new']
        . "\n\n**If you already can:** " . $lesson['routes']['already'],
    ];
    $fence = fn(string $code): string => "\n\n" . '```' . "\n" . $code . "\n" . '```';
    $resources = array_column($lesson['resources'], null, 'id');
    foreach ($lesson['steps'] as $step) {
        $heading = ($step['title'] ?? ucfirst($step['type'])) . ' · ' . $step['est'] . ' min';   // a step's own title, as the Learn player shows it
        $text = match ($step['type']) {
            'hook' => $step['prompt'],
            'teach' => $step['md'] . (isset($step['media'])
                ? "\n\n![" . $step['media']['alt'] . '](media:' . $step['media']['path'] . ')' : ''),
            // A check may carry the record it asks about (the Learn engine's check steps take any answer kind).
            'check' => curriculum_v2_item_text($step['item']) . (isset($step['code']) ? $fence($step['code']) : ''),
            'worked' => $step['goal'] . "\n\n" . implode("\n\n", array_map(
                fn($p) => '**' . $p['label'] . '** ' . $p['md'] . (isset($p['code']) ? $fence($p['code']) : ''),
                $step['parts']
            )),
            'predict' => curriculum_v2_item_text($step['item']) . $fence($step['code']),
            'trace' => ($lesson['course'] === 'Cybersecurity' ? 'Read each numbered record. Use its evidence to answer.' : 'Record the value at each line before you run it.') . $fence($step['code'])
                . "\n\n" . implode("\n", array_map(fn($r) => '- Line ' . $r['line'] . ' · ' . $r['var'], $step['table'])),
            'parsons' => 'Arrange these lines.' . $fence(implode("\n", $step['lines'])),
            'fix', 'modify' => $step['brief'] . $fence($step['code']) . "\n\n"
                . implode("\n", array_map(fn($t) => '- Check ' . $t['name'], $step['tests']))
                . (isset($step['hint']) ? "\n\nHint: " . $step['hint'] : ''),
            'resource' => '[' . $resources[$step['ref']]['title'] . '](' . $resources[$step['ref']]['url'] . ')'
                . ' · ' . $resources[$step['ref']]['anchor'] . ' · about ' . $resources[$step['ref']]['dataMB'] . " MB.\n\n"
                . $step['do'] . "\n\nOffline: " . $resources[$step['ref']]['offline'] . "\n\n"
                . implode("\n\n", array_map('curriculum_v2_item_text', $step['anchorItems']))
                . (isset($resources[$step['ref']]['offlineCheck']) ? "\n\nUsing the offline route? Answer this question about your work instead of the reading questions. " . $resources[$step['ref']]['offlineCheck']['prompt'] : ''),
            'reveal' => $step['md'],
            'ai' => $step['ask'] . "\n\n" . $step['verify'],
        };
        $sections[] = "## $heading\n\n$text";
    }
    $make = $lesson['make'];
    $sections[] = "## Make · " . $make['est'] . " min\n\n" . $make['brief']
        . (isset($make['starter']) ? $fence($make['starter']) : '')
        . "\n\nExplain your choice. " . $make['explain'];
    $sections[] = "## Exit ticket · " . $lesson['exitTicket']['est'] . " min\n\nAnswer the checks from memory.";
    foreach ($lesson['practice'] as $kind => $problems) {
        $sections[] = '## ' . ucfirst($kind) . " practice\n\n" . implode("\n", array_map(
            fn($p) => '- ' . $p['prompt'] . ' (' . $p['est'] . ' min)', $problems
        ));
    }
    $selected = [];
    foreach (array_keys($lesson['objectives']) as $objective) {
        foreach ($lesson['pool'] as $index => $item) {
            if ($item['objective'] === $objective) {
                $selected[$index] = $item;
                break;
            }
        }
    }
    foreach (array_reverse($lesson['pool'], true) as $index => $item) {
        if ($item['category'] !== 'retrieval') continue;
        $selected[$index] = $item;
        if (count(array_filter($selected, fn($q) => $q['category'] === 'retrieval')) >= $lesson['exitTicket']['fromEarlier']) break;
    }
    foreach ($lesson['pool'] as $index => $item) {
        if (count($selected) >= $lesson['exitTicket']['draw']) break;
        $selected[$index] = $item;
    }
    $checks = array_values(array_map('curriculum_v2_check', $selected));
    $checks[] = [
        'kind' => match ($make['kind']) {
            'sandbox' => 'code',
            default => isset($make['url']) ? 'evidence' : 'task',
        },
        'prompt' => $make['brief']
            . ($make['kind'] === 'observed' && isset($make['starter']) ? "\n\n" . $make['starter'] . "\n\n" : ' ')
            . $make['explain'],
        'rubric' => implode("\n", array_map(fn($r) => $r['criterion'] . ' (' . $r['points'] . ')', $make['rubric'])),
        'points' => array_sum(array_column($make['rubric'], 'points')),
    ];
    if (isset($make['url'])) $checks[array_key_last($checks)]['url'] = $make['url'];
    if (isset($lesson['showcase'])) {
        $checks[] = [
            'kind' => 'project', 'points' => 1,
            'prompt' => $lesson['showcase']['brief'],
            'rubric' => $lesson['showcase']['rubric'],
        ];
    }
    foreach ($lesson['steps'] as $step) {
        if ($step['type'] === 'resource' && $resources[$step['ref']]['required']) {
            $item = $step['anchorItems'][0];
            $offline = $resources[$step['ref']]['offlineCheck'] ?? null;
            if ($offline !== null) {
                // Both routes demonstrate the same objective. Accept evidence from either one.
                $item = [
                    'kind' => 'short',
                    'prompt' => "Answer for the route you used.\nReading: " . $item['prompt'] . "\nOffline: " . $offline['prompt'],
                    'answer' => "Accept either route. Reading: " . $item['answer'] . " Offline: " . $offline['answer'],
                ];
            }
            $checks[] = curriculum_v2_check($item);
        }
    }
    $materials = array_map(static fn(array $resource): array => [
        'title' => $resource['title'],
        'url' => $resource['url'],
        'kind' => 'link',
        'guide' => 'Open ' . $resource['anchor'] . ' and follow the resource task in the lesson.',
    ], $lesson['resources']);
    return ['body' => implode("\n\n", $sections), 'checks' => $checks, 'materials' => $materials];
}

function curriculum_v2_item_text(array $item): string {
    return $item['prompt'] . "\n\n" . implode("\n", array_map(fn($o) => '- ' . $o['text'], $item['options'] ?? []));
}

function curriculum_v2_check(array $item): array {
    $check = ['kind' => $item['kind'], 'prompt' => $item['prompt'], 'answer' => (string)$item['answer'], 'points' => 1];
    if ($item['kind'] === 'mcq') {
        $check['options'] = array_column($item['options'], 'text');
        $check['whys'] = array_map(fn($o) => $o['why'] ?? '', $item['options']);
        $check['answerIndex'] = (int)$item['answer'];   // by number, never by text: options can themselves be numbers
    }
    return $check;
}

if (realpath($_SERVER['SCRIPT_FILENAME'] ?? '') === __FILE__) {
    $files = array_slice($argv, 1) ?: glob(__DIR__ . '/../api/_lib/seeds/curriculum-*.json');
    foreach ($files as $file) {
        $original = file_get_contents($file);
        $seed = json_decode($original, true, 512, JSON_THROW_ON_ERROR);
        $changed = false;
        foreach ($seed['lessons'] ?? [] as $index => $lesson) {
            if (($lesson['schema'] ?? null) !== 2) continue;
            $updated = array_replace($lesson, curriculum_v2_render($lesson));
            if ($updated === $lesson) continue;
            $seed['lessons'][$index] = $updated;
            $changed = true;
        }
        if ($changed) {
            $json = json_encode($seed, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT | JSON_THROW_ON_ERROR);
            if (file_put_contents($file, preg_replace_callback('/^ +/m', fn($m) => str_repeat(' ', intdiv(strlen($m[0]), 2)), $json) . "\n") === false) exit(1);
        }
    }
}
