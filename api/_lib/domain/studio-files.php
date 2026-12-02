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

/** The same document envelope crosses drafts, assignment starters and immutable hand-ins. */
function studio_document_valid($doc, string $kind): bool {
    if (!is_array($doc) || ($doc['kind'] ?? '') !== $kind || ($doc['version'] ?? 0) !== 1 ||
        !is_string($doc['title'] ?? null) || trim($doc['title']) === '' || mb_strlen($doc['title']) > 120 ||
        !is_array($doc['data'] ?? null) || strlen(json_encode($doc)) > 2097152) return false;
    $d = $doc['data'];
    return match ($kind) {
        'design' => is_array($d['layers'] ?? null) && count($d['layers']) <= 100 &&
            is_numeric($d['w'] ?? null) && is_numeric($d['h'] ?? null) &&
            min($d['w'], $d['h']) >= 80 && max($d['w'], $d['h']) <= 2400,
        'code' => is_string($d['source'] ?? null) && in_array($d['language'] ?? '', ['web','python'], true),
        'music' => is_string($d['abc'] ?? null) && is_array($d['tracks'] ?? null),
        default => false,
    };
}
function studio_artifact_url(string $sub, string $key): string {
    return '/api/member/studio-artifact.php?s=' . rawurlencode($sub) . '&f=' . $key;
}
function studio_handin_prepare(string $sub, string $kind, $payload): array {
    $doc = $payload['doc'] ?? null;
    if (!studio_document_valid($doc, $kind)) return ['ok' => false, 'error' => 'studio_file_required'];
    $blobs = ['json' => json_encode($doc, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE)];
    $types = match ($kind) { 'design' => ['png'], 'code' => ['txt'], 'music' => ['wav','svg'] };
    foreach ($types as $ext) {
        $b64 = $payload['previews'][$ext] ?? null;
        if (!is_string($b64) || strlen($b64) > 7000000) return ['ok' => false, 'error' => 'studio_preview_required'];
        $bytes = base64_decode($b64, true);
        if ($bytes === false || $bytes === '' ||
            ($ext === 'png' && (@getimagesizefromstring($bytes)[2] ?? null) !== IMAGETYPE_PNG) ||
            ($ext === 'wav' && (substr($bytes,0,4) !== 'RIFF' || substr($bytes,8,4) !== 'WAVE')) ||
            ($ext === 'svg' && !str_contains(substr($bytes,0,2000), '<svg')) ||
            ($ext === 'txt' && !mb_check_encoding($bytes, 'UTF-8'))) return ['ok' => false, 'error' => 'invalid_studio_preview'];
        $blobs[$ext] = $bytes;
    }
    $files = []; $pending = [];
    foreach ($blobs as $ext => $bytes) {
        $key = hash('sha256',$bytes) . '.' . $ext;
        $files[] = ['url' => studio_artifact_url($sub,$key), 'name' => $doc['title'].'.'.$ext,
            'kind' => $ext === 'png' ? 'photo' : ($ext === 'wav' ? 'recording' : 'file')];
        $pending[$key] = $bytes;
    }
    return ['ok' => true, 'files' => $files, 'pending' => $pending];
}
function studio_handin_store(string $sub, array $blobs): bool {
    $dir = curriculum_file_dir() . '/studio-handins/' . hash('sha256',$sub);
    if (!is_dir($dir) && !@mkdir($dir,0700,true) && !is_dir($dir)) return false;
    foreach ($blobs as $key => $bytes) {
        if (is_file($dir.'/'.$key)) continue;
        $tmp = tempnam($dir,'.attachment-');
        if (!$tmp || file_put_contents($tmp,$bytes) !== strlen($bytes) || !rename($tmp,$dir.'/'.$key)) {
            if ($tmp && is_file($tmp)) unlink($tmp);
            return false;
        }
    }
    return true;
}
function studio_artifact(array $p): array {
    $sub = (string)($p['submissionId'] ?? ''); $file = (string)($p['file'] ?? '');
    if (!preg_match('/^[a-f0-9]{64}\.(json|png|svg|wav|txt)$/D',$file)) return ['ok'=>false,'error'=>'not_found'];
    $r = db_row('SELECT * FROM assignment_submissions WHERE submissionId = ?',[$sub]);
    if (!$r) return ['ok'=>false,'error'=>'not_found'];
    if ($r['memberId'] !== $p['memberId'] && empty(staff_assignment_submission_gate($p)['ok'])) return ['ok'=>false,'error'=>'forbidden'];
    $url = studio_artifact_url($sub,$file);
    if (!in_array($url,array_column(json_decode($r['filesJson'],true) ?: [],'url'),true)) return ['ok'=>false,'error'=>'not_found'];
    $path = curriculum_file_dir().'/studio-handins/'.hash('sha256',$sub).'/'.$file;
    return is_file($path) ? ['ok'=>true,'path'=>$path] : ['ok'=>false,'error'=>'not_found'];
}

/** Each deadline is set on the host once. Reconnection may deliver the last checkpoint received before it. */
function studio_attempt(array $p): array {
    $mid=(string)($p['memberId']??''); $aid=(string)($p['assignmentId']??'');
    $a=db_row('SELECT * FROM assignments WHERE assignmentId=?',[$aid]);
    $m=db_row('SELECT * FROM members WHERE memberId=?',[$mid]);
    $spec=json_decode((string)($a['studioJson']??''),true);
    if (!$a || !$m || empty($spec['minutes']) || $a['status']!=='published' ||
        !assignment_matches_member($a,$m,assignment_session_id()) || !member_is_ngg($m) ||
        !array_intersect(STUDIO_COURSES[$spec['kind']],curriculum_member_courses($m))) return ['ok'=>false,'error'=>'exam_unavailable'];
    $action=$p['action']??'start';
    if (!in_array($action,['start','checkpoint','submit','finish'],true)) return ['ok'=>false,'error'=>'invalid_action'];
    $db=db_conn(); $db->beginTransaction();
    try {
        $now=time();
        if ($action==='start') {
            $sql=db_driver()==='mysql' ? 'INSERT IGNORE' : 'INSERT OR IGNORE';
            db_exec($sql.' INTO studio_attempts (assignmentId,memberId,startedAt,deadline,sequence) VALUES (?,?,?,?,0)',[$aid,$mid,$now,$now+60*$spec['minutes']]);
        }
        // Serialize checkpoints and the final assignment write, including simultaneous tabs.
        db_exec('UPDATE studio_attempts SET deadline=deadline WHERE assignmentId=? AND memberId=?',[$aid,$mid]);
        $row=db_row('SELECT * FROM studio_attempts WHERE assignmentId=? AND memberId=?',[$aid,$mid]);
        if (!$row) return ['ok'=>false,'error'=>'exam_not_started'];
        $now=time();$deadline=(int)$row['deadline'];$saved=json_decode((string)($row['checkpoint']??''),true);
        $state=['startedAt'=>(int)$row['startedAt'],'deadline'=>$deadline,'serverNow'=>$now,'submittedAt'=>(int)($row['submittedAt']??0),'sequence'=>(int)$row['sequence']];
        if ($action==='start') {$db->commit();return ['ok'=>true,'doc'=>$saved['doc']??null]+$state;}
        if ($row['submittedAt']) {$db->commit();return ['ok'=>true,'alreadySubmitted'=>true]+$state;}
        if ($action==='finish' && $now<$deadline) return ['ok'=>false,'error'=>'exam_still_open'];
        if ($action!=='finish' && $now>=$deadline) return ['ok'=>false,'error'=>'exam_late'];
        if ($action==='checkpoint') {
            if (($p['sequence']??null)!==(int)$row['sequence']) return ['ok'=>false,'error'=>'checkpoint_conflict'];
            $snapshot=$p['studio']??[];$verified=studio_handin_prepare('checkpoint',$spec['kind'],$snapshot);
            if (!$verified['ok']) return $verified;
            db_exec('UPDATE studio_attempts SET checkpoint=?,sequence=sequence+1 WHERE assignmentId=? AND memberId=?',[json_encode($snapshot),$aid,$mid]);
            $db->commit();return ['ok'=>true,'sequence'=>(int)$row['sequence']+1];
        }
        if ($action==='finish' && !$saved) return ['ok'=>false,'error'=>'exam_late_no_checkpoint'];
        $args=$p;
        if ($action==='finish') {$args['studio']=$saved;$args['steps']=[];$args['text']='';$args['files']=[];$args['linkUrl']='';}
        $r=assignment_submit_work($args,$action==='finish');
        if (!$r['ok']) return $r;
        db_exec('UPDATE studio_attempts SET submittedAt=?,checkpoint=NULL WHERE assignmentId=? AND memberId=?',[$now,$aid,$mid]);
        $db->commit();return $r+['submittedAt'=>$now];
    } finally { if($db->inTransaction())$db->rollBack(); }
}
