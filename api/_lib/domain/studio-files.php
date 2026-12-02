<?php
/** Private, editable studio documents in the curriculum media store. A revision is the digest of its exact bytes. */
const STUDIO_COURSES = [
    'design' => ['Graphic Design', 'Tech Product Design', 'Branding', 'Digital Content Creation'],
    'code' => ['Coding', 'Software Development', 'Robotics', 'Automation', 'Artificial Intelligence', 'Data Analysis'],
    'music' => ['Music', 'Music Production', 'Piano', 'Guitar', 'Violin', 'Saxophone', 'Vocal Training', 'Drums'],
];
function studio_files(array $p): array {
    $mid = (string)($p['memberId'] ?? '');
    $member = db_row('SELECT * FROM members WHERE memberId = ?', [$mid]);
    $kind = $p['kind'] ?? '';
    if (!is_string($kind) || !isset(STUDIO_COURSES[$kind]) || !$member) return ['ok' => false, 'error' => 'studio_unavailable'];
    if (!member_is_ngg($member) || strtolower((string)$member['status']) !== 'active' ||
        !array_intersect(STUDIO_COURSES[$kind], curriculum_member_courses($member))) return ['ok' => false, 'error' => 'course_required'];
    $dir = curriculum_file_dir() . '/studios/' . hash('sha256', $mid) . '/' . $kind;
    $action = $p['action'] ?? 'list';
    if ($action === 'list') {
        $files = [];
        foreach (glob($dir . '/*.json') ?: [] as $path) {
            $doc = json_decode((string)file_get_contents($path), true);
            if ($doc) $files[] = ['id' => basename($path, '.json'), 'title' => $doc['title'], 'changed' => filemtime($path)];
        }
        usort($files, static fn($a, $b) => $b['changed'] <=> $a['changed']);
        return ['ok' => true, 'files' => $files];
    }
    $id = $p['id'] ?? '';
    if (!is_string($id) || !preg_match('/^[a-f0-9-]{36}$/D', $id)) return ['ok' => false, 'error' => 'invalid_file'];
    $path = "$dir/$id.json";
    if ($action === 'open') {
        if (!is_file($path)) return ['ok' => false, 'error' => 'file_missing'];
        $bytes = file_get_contents($path);
        if ($bytes === false) return ['ok' => false, 'error' => 'storage_unavailable'];
        return ['ok' => true, 'doc' => json_decode($bytes, true), 'revision' => hash('sha256', $bytes)];
    }
    if ($action !== 'save') return ['ok' => false, 'error' => 'invalid_action'];
    $doc = $p['doc'] ?? null;
    if (!is_array($doc) || ($doc['kind'] ?? '') !== $kind || ($doc['version'] ?? null) !== 1 ||
        !is_string($doc['title'] ?? null) || !trim($doc['title']) || mb_strlen($doc['title']) > 120 ||
        !is_array($doc['data'] ?? null)) return ['ok' => false, 'error' => 'invalid_file'];
    $bytes = json_encode(array_intersect_key($doc, array_flip(['kind','version','title','data'])), JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
    if (!$bytes || strlen($bytes) > 2 * 1024 * 1024) return ['ok' => false, 'error' => 'file_too_large'];
    if (!is_dir($dir) && !mkdir($dir, 0700, true) && !is_dir($dir)) return ['ok' => false, 'error' => 'storage_unavailable'];
    $lock = fopen($dir . '/.lock', 'c');
    if (!$lock) return ['ok' => false, 'error' => 'storage_unavailable'];
    try {
        if (!flock($lock, LOCK_EX)) return ['ok' => false, 'error' => 'storage_unavailable'];
        $old = is_file($path) ? hash_file('sha256', $path) : '';
        $revision = hash('sha256', $bytes);
        if ($old === $revision) return ['ok' => true, 'revision' => $revision];
        if ($old !== ($p['base'] ?? '')) return ['ok' => false, 'error' => 'revision_conflict'];
        if ($old === '' && count(glob($dir . '/*.json') ?: []) >= 100) return ['ok' => false, 'error' => 'file_limit'];
        $tmp = tempnam($dir, '.draft-');
        if (!$tmp || file_put_contents($tmp, $bytes) !== strlen($bytes) || !rename($tmp, $path)) {
            if ($tmp && is_file($tmp)) unlink($tmp);
            return ['ok' => false, 'error' => 'storage_unavailable'];
        }
        return ['ok' => true, 'revision' => $revision];
    } finally { fclose($lock); }
}
