<?php
require_once __DIR__.'/../_lib/bootstrap.php';
$s=require_session();
if (($_SERVER['REQUEST_METHOD']??'')!=='POST') json_error('method_not_allowed',405);
$body=read_json_body();
$r=gs_call('studio.attempt',['memberId'=>$s['mid'],'action'=>$body['action']??'start','assignmentId'=>$body['assignmentId']??'',
    'studio'=>$body['studio']??null,'sequence'=>$body['sequence']??null,'steps'=>$body['steps']??[]]);
if(empty($r['ok']))json_error($r['error'],400);
unset($r['ok']);json_ok($r);
