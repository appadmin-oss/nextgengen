<?php
/**
 * The outbound queue: what the site sends to other servers, sent by at most two processes at a time.
 *
 * WHY. On shared hosting PHP's time limit does not count time spent waiting on a socket, and the account has a
 * fixed number of processes. Every email and text used to be sent inside the request that asked for it, so a mail
 * relay that stopped answering held one process per message for minutes; a dozen applications and an accept or two
 * filled the account, and the host stopped answering anybody (Cloudflare 522, December 2026). Shorter timeouts
 * (net_timeout, util.php) bound the damage; this removes the cause.
 *
 * HOW.
 *   send_mail() and sms_send() in a web request write a row here and return at once (true / ['ok' => true,
 *   'queued' => true]). Nothing waits on the network inside the visitor's request.
 *   After the response, the same request tries to send what is due — but only if it can take one of
 *   OUTBOUND_SLOTS lock files. Busy slots mean it leaves the work and ends: however many visitors there are, no
 *   more than OUTBOUND_SLOTS processes ever wait on a mail relay or an SMS provider.
 *   The cron (api/public/cron.php from cPanel every minute, or the visitors' background tick) drains the rest,
 *   through the same slots.
 *   A failed send retries with growing gaps (OUTBOUND_BACKOFF) and, after OUTBOUND_MAX_TRIES, is marked failed
 *   and reported on the ops screen. A kind that fails OUTBOUND_BREAKER_FAILS times in a row is skipped for
 *   OUTBOUND_BREAKER_SECS (its rows wait), instead of every send waiting on a service that is down.
 *
 * Not queued: the browser suites' mail sink and the in-process test sink (send_mail handles those first), and the
 * CLI (the PHP suite runs one process and expects a send to have happened when the call returns) unless a test
 * sets $GLOBALS['__outbound_force']. A send whose result the caller must see now — the settings page's test email —
 * calls send_mail_now().
 */

const OUTBOUND_SLOTS = 2;
const OUTBOUND_MAX_TRIES = 8;
const OUTBOUND_BACKOFF = [60, 120, 300, 900, 1800, 3600, 10800, 21600];
const OUTBOUND_BREAKER_FAILS = 3;
const OUTBOUND_BREAKER_SECS = 300;
const OUTBOUND_STALE_SECS = 600;   // a row 'sending' this long belonged to a process that died: send it again

/** Is a send in this request to be queued rather than made now? */
function outbound_queue_on(): bool {
    if (!empty($GLOBALS['__outbound_draining'])) return false;          // the drain itself sends for real
    if (!empty($GLOBALS['__outbound_force'])) return true;              // tests
    if (PHP_SAPI === 'cli') return false;
    return ($GLOBALS['CONFIG']['outbound']['queue'] ?? true) !== false;
}

/** Queue one send. Returns the row id, or 0 when it could not be stored (the caller then sends it now). */
function outbound_enqueue(string $kind, array $payload): int {
    try {
        $id = db_insert('outbound_jobs', [
            'kind' => $kind, 'payload' => json_encode($payload, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE),
            'status' => 'queued', 'tries' => 0, 'nextAt' => now_iso(), 'createdAt' => now_iso(),
        ]);
    } catch (Throwable $e) {
        error_log('[outbound] could not queue a ' . $kind . ': ' . $e->getMessage());
        return 0;
    }
    outbound_drain_after_response();
    return $id;
}

/** Once per request: after the response, send what is due if a slot is free. */
function outbound_drain_after_response(): void {
    if (!empty($GLOBALS['__outbound_after'])) return;
    $GLOBALS['__outbound_after'] = true;
    if (!function_exists('after_response')) return;
    after_response('outbound', static function () {
        unset($GLOBALS['__outbound_after']);
        outbound_drain((float)($GLOBALS['CONFIG']['outbound']['after_budget'] ?? 15));
    });
}

/** Take one of the sender slots without waiting; null when all are busy. */
function outbound_slot_take(string $name = 'outbound', int $slots = OUTBOUND_SLOTS) {
    $dir = function_exists('web_cron_dir') ? web_cron_dir() : sys_get_temp_dir();
    for ($i = 0; $i < $slots; $i++) {
        $h = @fopen($dir . '/.' . $name . '-' . $i, 'c');
        if ($h && @flock($h, LOCK_EX | LOCK_NB)) return $h;
        if ($h) @fclose($h);
    }
    return null;
}

function outbound_slot_release($h): void {
    if ($h) { @flock($h, LOCK_UN); @fclose($h); }
}

/* ── The breaker: a kind failing again and again is left alone for a while ── */

function outbound_breaker_file(string $kind): string {
    return (function_exists('web_cron_dir') ? web_cron_dir() : sys_get_temp_dir()) . '/.breaker-' . preg_replace('/[^a-z]/', '', $kind);
}
/** [consecutive failures, open until (unix time)] */
function outbound_breaker(string $kind): array {
    $v = @file_get_contents(outbound_breaker_file($kind));
    $p = $v === false ? [] : explode('|', $v);
    return [(int)($p[0] ?? 0), (int)($p[1] ?? 0)];
}
function outbound_breaker_open(string $kind): bool { return outbound_breaker($kind)[1] > time(); }
function outbound_breaker_note(string $kind, bool $ok): void {
    if ($ok) { @unlink(outbound_breaker_file($kind)); return; }
    [$n] = outbound_breaker($kind);
    $n++;
    $until = $n >= OUTBOUND_BREAKER_FAILS ? time() + OUTBOUND_BREAKER_SECS : 0;
    @file_put_contents(outbound_breaker_file($kind), $n . '|' . $until, LOCK_EX);
    if ($until && function_exists('ops_record')) ops_record('warn', 'outbound:' . $kind, ucfirst($kind) . ' sending paused for 5 minutes', $n . ' failures in a row; queued messages wait and are sent when it answers again');
}

/**
 * Send what is due, for at most $budget seconds, through one slot. Returns counts, or ['busy' => true] when both
 * slots are taken (another process is already sending).
 */
function outbound_drain(float $budget, int $max = 200): array {
    $slot = outbound_slot_take();
    if (!$slot) return ['busy' => true];
    $GLOBALS['__outbound_draining'] = true;
    $t0 = microtime(true);
    $out = ['sent' => 0, 'retry' => 0, 'failed' => 0];
    if (function_exists('net_deadline_reset') && PHP_SAPI !== 'cli') net_deadline_reset($budget + 2);
    try {
        db_exec("UPDATE outbound_jobs SET status = 'queued' WHERE status = 'sending' AND sendingAt < ?", [gmdate('Y-m-d\TH:i:s\Z', time() - OUTBOUND_STALE_SECS)]);
        $skipped = [];
        while ($max-- > 0 && microtime(true) - $t0 < $budget) {
            foreach (['mail', 'sms'] as $k) if (outbound_breaker_open($k)) $skipped[$k] = true;
            $not = $skipped ? " AND kind NOT IN ('" . implode("','", array_keys($skipped)) . "')" : '';
            $row = db_row("SELECT * FROM outbound_jobs WHERE status = 'queued' AND nextAt <= ?" . $not . " ORDER BY id LIMIT 1", [now_iso()]);
            if (!$row) break;
            // Claim it: two senders may read the same row; only one changes it.
            if (db_exec("UPDATE outbound_jobs SET status = 'sending', sendingAt = ? WHERE id = ? AND status = 'queued'", [now_iso(), (int)$row['id']]) !== 1) continue;
            $r = outbound_run($row);
            $tries = (int)$row['tries'] + 1;
            outbound_breaker_note((string)$row['kind'], !empty($r['ok']) || !empty($r['final']));
            if (!empty($r['ok'])) {
                db_update('outbound_jobs', ['status' => 'sent', 'tries' => $tries, 'sentAt' => now_iso(), 'lastError' => ''], ['id' => (int)$row['id']]);
                $out['sent']++;
            } elseif (!empty($r['final']) || $tries >= OUTBOUND_MAX_TRIES) {
                db_update('outbound_jobs', ['status' => 'failed', 'tries' => $tries, 'lastError' => mb_substr((string)($r['error'] ?? ''), 0, 500)], ['id' => (int)$row['id']]);
                $out['failed']++;
                if (function_exists('ops_record')) ops_record('warn', 'outbound:' . $row['kind'], 'A ' . $row['kind'] . ' could not be sent', mb_substr((string)($r['error'] ?? '') . ' (after ' . $tries . ' tries)', 0, 255));
            } else {
                $wait = OUTBOUND_BACKOFF[min($tries - 1, count(OUTBOUND_BACKOFF) - 1)];
                db_update('outbound_jobs', ['status' => 'queued', 'tries' => $tries, 'nextAt' => gmdate('Y-m-d\TH:i:s\Z', time() + $wait), 'lastError' => mb_substr((string)($r['error'] ?? ''), 0, 500)], ['id' => (int)$row['id']]);
                $out['retry']++;
            }
        }
    } catch (Throwable $e) {
        error_log('[outbound] drain: ' . $e->getMessage());
    } finally {
        unset($GLOBALS['__outbound_draining']);
        outbound_slot_release($slot);
    }
    return $out;
}

/** Send one queued row now. ['ok' => bool, 'error' => string, 'final' => bool (do not retry)] */
function outbound_run(array $row): array {
    if (isset($GLOBALS['__outbound_send_mock']) && is_callable($GLOBALS['__outbound_send_mock'])) return ($GLOBALS['__outbound_send_mock'])($row);
    $p = json_decode((string)$row['payload'], true);
    if (!is_array($p)) return ['ok' => false, 'error' => 'bad_payload', 'final' => true];
    switch ((string)$row['kind']) {
        case 'mail':
            $GLOBALS['__mail_spent'] = 0.0;                       // each message its own share of the time
            $GLOBALS['__mail_last_error'] = '';
            $ok = send_mail_now((string)($p['to'] ?? ''), (string)($p['subject'] ?? ''), (string)($p['html'] ?? ''), isset($p['text']) ? (string)$p['text'] : null);
            return ['ok' => $ok, 'error' => $ok ? '' : (string)($GLOBALS['__mail_last_error'] ?? 'mail_failed')];
        case 'sms':
            unset($GLOBALS['__sms_t0']);
            $r = sms_send_now((string)($p['to'] ?? ''), (string)($p['text'] ?? ''), (array)($p['opt'] ?? []));
            $err = (string)($r['error'] ?? '');
            return ['ok' => !empty($r['ok']), 'error' => $err, 'final' => in_array($err, ['bad_number', 'sms_disabled'], true)];
    }
    return ['ok' => false, 'error' => 'unknown_kind', 'final' => true];
}

/** For the ops screen and the health check: what is waiting and what gave up. */
function outbound_summary(): array {
    $r = db_row("SELECT SUM(CASE WHEN status = 'queued' THEN 1 ELSE 0 END) q, SUM(CASE WHEN status = 'failed' THEN 1 ELSE 0 END) f,
        MIN(CASE WHEN status = 'queued' THEN createdAt END) oldest FROM outbound_jobs") ?: [];
    return ['queued' => (int)($r['q'] ?? 0), 'failed' => (int)($r['f'] ?? 0), 'oldestQueued' => (string)($r['oldest'] ?? ''),
        'paused' => array_values(array_filter(['mail', 'sms'], 'outbound_breaker_open'))];
}

/** Sent rows are kept a week for "did it go?", then removed. Failed rows stay until someone looks. */
function outbound_gc(): int {
    return db_exec("DELETE FROM outbound_jobs WHERE status = 'sent' AND sentAt < ?", [gmdate('Y-m-d\TH:i:s\Z', time() - 7 * 86400)]);
}
