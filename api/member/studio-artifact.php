<?php
require_once __DIR__.'/../_lib/bootstrap.php';
$s = require_session();
$r = gs_call('studio.artifact', ['memberId'=>$s['mid'], 'requesterId'=>$s['mid'], 'viaAdmin'=>!empty($s['adminOk']),
    'submissionId'=>$_GET['s'] ?? '', 'file'=>$_GET['f'] ?? '']);
if (empty($r['ok'])) json_error($r['error'], $r['error']==='forbidden' ? 403 : 404);
$ext = pathinfo($r['path'],PATHINFO_EXTENSION);
header("Content-Security-Policy: default-src 'none'; sandbox");
header('X-Content-Type-Options: nosniff');
header('Cache-Control: private, no-store');
header('Content-Type: '.(['json'=>'application/json','png'=>'image/png','txt'=>'text/plain; charset=utf-8','svg'=>'image/svg+xml','wav'=>'audio/wav'][$ext]));
header('Content-Disposition: attachment; filename="studio-work.'.$ext.'"');
readfile($r['path']);
