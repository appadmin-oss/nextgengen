<?php
declare(strict_types=1);

/**
 * SMS layer — Telegram first when the number is connected (free; telegram.php),
 * then SMS Gateway for Android (sms-gate.app: free, open source, your
 * own phone's SIM), textbee (the same idea, paid past 300 a month), Termii
 * (Nigeria-first) and Twilio (everything else / fallback).
 * Entirely opt-in; with no provider configured sms_enabled() is false and
 * callers fall back to email-only. Never throws into a request path.
 *
 * config.php:
 *   'sms' => [
 *     'default_country' => 'NG',   // for numbers written as 080…
 *     'termii' => ['api_key' => '', 'sender' => 'NGG'],
 *     'twilio' => ['sid' => '', 'token' => '', 'from' => '+1…'],
 *   ]
 */

function sms_config(): array {
    $c = $GLOBALS['CONFIG']['sms'] ?? null;
    return is_array($c) ? $c : [];
}

/** SMS Gateway for Android is set: the app's Cloud Server username and password. */
function sms_smsgate_on(): bool {
    $g = sms_config()['smsgate'] ?? [];
    return trim((string)($g['username'] ?? '')) !== '' && trim((string)($g['password'] ?? '')) !== '';
}

function sms_enabled(): bool {
    $c = sms_config();
    return (function_exists('telegram_on') && telegram_on()) || (function_exists('kapso_on') && kapso_on()) || sms_smsgate_on() || !empty($c['textbee']['api_key']) || !empty($c['termii']['api_key']) || (!empty($c['twilio']['sid']) && !empty($c['twilio']['token']));
}

/**
 * Can a code actually reach a phone? Used before any screen offers "we send
 * you a code by WhatsApp or text" (owner, 18 Dec 2026: "This should never be
 * active when nothing is set or the test fail"). True only when at least one
 * text channel is set up AND its last test in Settings → Keys did not fail,
 * AND the most recent sends are not all failing.
 */
function sms_codes_ready(): bool {
    if (isset($GLOBALS['__sms_codes_ready'])) return (bool)$GLOBALS['__sms_codes_ready'];   // test seam
    $c = sms_config();
    $last = static fn(string $svc) => function_exists('service_key_last_test') ? service_key_last_test($svc) : null;
    $on = [
        'telegram' => function_exists('telegram_on') && telegram_on(),
        'kapso'    => function_exists('kapso_on') && kapso_on(),
        'smsgate'  => sms_smsgate_on(),
        'textbee'  => !empty($c['textbee']['api_key']),
        'termii'   => !empty($c['termii']['api_key']),
        'twilio'   => !empty($c['twilio']['sid']) && !empty($c['twilio']['token']),
    ];
    $usable = array_filter($on, static fn($v, $svc) => $v && $last($svc) !== false, ARRAY_FILTER_USE_BOTH);
    if (!$usable) return false;
    // Three failures in a row, and no success since, means texts are not getting out, whatever the settings say.
    try {
        $recent = db_all("SELECT event FROM audit_log WHERE event IN ('sms.sent','sms.failed') ORDER BY id DESC LIMIT 3");
        if (count($recent) === 3 && !array_filter($recent, static fn($r) => $r['event'] === 'sms.sent')) return false;
    } catch (Throwable $e) { /* no audit table yet: trust the settings */ }
    return true;
}

/**
 * Normalise to E.164-ish. '08031234567' (NG default) → '+2348031234567';
 * '234803…' → '+234803…'; already-+ numbers pass through. Returns '' when
 * it can't be made into a plausible number.
 */
function sms_normalize(string $raw, string $defaultCountry = ''): string {
    $c = sms_config();
    $cc = strtoupper($defaultCountry ?: (string)($c['default_country'] ?? 'NG'));
    $n = preg_replace('/[^\d+]/', '', trim($raw));
    if ($n === '' || $n === '+') return '';
    if ($n[0] === '+') { $d = substr($n, 1); return (strlen($d) >= 8 && strlen($d) <= 15 && ctype_digit($d)) ? $n : ''; }
    if (!ctype_digit($n)) return '';
    if ($cc === 'NG') {
        if (strlen($n) === 11 && $n[0] === '0') return '+234' . substr($n, 1);
        if (strlen($n) === 13 && strpos($n, '234') === 0) return '+' . $n;
        if (strlen($n) === 10 && in_array($n[0], ['7', '8', '9'], true)) return '+234' . $n;
    }
    // Other countries: only accept full international digits (8–15).
    return (strlen($n) >= 8 && strlen($n) <= 15) ? '+' . $n : '';
}

/**
 * Provider order for a number. A Nigerian number goes out on the programme's
 * own phone first — SMS Gateway (free) before textbee (paid past its free
 * 300 a month) —
 * the programme's own phone and SIM, at local rates and from a number parents
 * recognise — then Termii, then Twilio. Anything else goes Twilio first; the
 * phone's SIM (international rates) and Termii are the fallbacks.
 */
function sms_provider_order(string $e164): array {
    $c = sms_config();
    $textbee = !empty($c['textbee']['api_key']);
    $termii = !empty($c['termii']['api_key']);
    $twilio = !empty($c['twilio']['sid']) && !empty($c['twilio']['token']);
    $gate = sms_smsgate_on();
    $order = [];
    if (strpos($e164, '+234') === 0) { if ($gate) $order[] = 'smsgate'; if ($textbee) $order[] = 'textbee'; if ($termii) $order[] = 'termii'; if ($twilio) $order[] = 'twilio'; }
    else { if ($twilio) $order[] = 'twilio'; if ($gate) $order[] = 'smsgate'; if ($textbee) $order[] = 'textbee'; if ($termii) $order[] = 'termii'; }
    return $order;
}

function sms_http(string $url, array $opts): array {
    if (isset($GLOBALS['__sms_http_mock']) && is_callable($GLOBALS['__sms_http_mock'])) {
        return ($GLOBALS['__sms_http_mock'])($url, $opts);
    }
    if (!function_exists('curl_init')) return ['ok' => false, 'error' => 'no_curl'];
    $ch = curl_init($url);
    curl_setopt_array($ch, $opts + [
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_TIMEOUT => net_timeout(15),
        CURLOPT_CONNECTTIMEOUT => net_timeout(6),
        CURLOPT_FOLLOWLOCATION => false,
        CURLOPT_PROTOCOLS => defined('CURLPROTO_HTTPS') ? CURLPROTO_HTTPS : 2,
    ]);
    $out = curl_exec($ch);
    $code = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
    curl_close($ch);
    if ($out === false) return ['ok' => false, 'error' => 'network'];
    if ($code < 200 || $code >= 300) return ['ok' => false, 'error' => 'http_' . $code, 'detail' => substr((string)$out, 0, 200)];
    return ['ok' => true, 'body' => (string)$out];
}

function sms_send_termii(string $to, string $text): array {
    $c = sms_config()['termii'] ?? [];
    $body = json_encode([
        'to' => ltrim($to, '+'),
        'from' => (string)($c['sender'] ?? 'NGG'),
        'sms' => $text, 'type' => 'plain', 'channel' => 'generic',
        'api_key' => (string)($c['api_key'] ?? ''),
    ], JSON_UNESCAPED_SLASHES);
    return sms_http('https://api.ng.termii.com/api/sms/send', [
        CURLOPT_POST => true, CURLOPT_POSTFIELDS => $body,
        CURLOPT_HTTPHEADER => ['Content-Type: application/json'],
    ]);
}

/**
 * textbee.dev — POST https://api.textbee.dev/api/v1/gateway/send-sms with the
 * `x-api-key` header and {recipients: [E.164], message, deviceId?,
 * simSubscriptionId?}. A 200 means QUEUED on the phone, not delivered
 * (`data.success`, `data.smsBatchId`); 400 is no enabled device, 401 a bad
 * key, 429 a plan limit — each falls through to the next provider.
 */
function sms_send_textbee(string $to, string $text): array {
    $c = sms_config()['textbee'] ?? [];
    $body = ['recipients' => [$to], 'message' => $text];
    if (trim((string)($c['device_id'] ?? '')) !== '') $body['deviceId'] = trim((string)$c['device_id']);
    if (trim((string)($c['sim'] ?? '')) !== '' && ctype_digit(trim((string)$c['sim']))) $body['simSubscriptionId'] = (int)$c['sim'];
    $r = sms_http('https://api.textbee.dev/api/v1/gateway/send-sms', [
        CURLOPT_POST => true, CURLOPT_POSTFIELDS => json_encode($body, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE),
        CURLOPT_HTTPHEADER => ['Content-Type: application/json', 'x-api-key: ' . (string)($c['api_key'] ?? '')],
    ]);
    if (empty($r['ok'])) return $r;
    $j = json_decode((string)($r['body'] ?? ''), true);
    if (!is_array($j) || empty($j['data']['success'])) return ['ok' => false, 'error' => 'textbee_not_queued', 'detail' => substr((string)($r['body'] ?? ''), 0, 200)];
    return ['ok' => true, 'body' => (string)$r['body'], 'ref' => (string)($j['data']['smsBatchId'] ?? '')];
}

/**
 * SMS Gateway for Android (sms-gate.app, Apache-2.0) — the app on the
 * programme's phone sends through its own SIM; the public Cloud Server that
 * relays to it is free with no fixed monthly cap. POST {base}/messages, HTTP
 * basic auth with the username and password the app shows under Cloud Server,
 * {textMessage: {text}, phoneNumbers: [E.164], deviceId?, simNumber?}. The
 * answer (202) is the message QUEUED for the phone with an id; a state of
 * Failed, a 401 (wrong credentials) or no phone online falls through to the
 * next provider. `url` points at a private or local server instead.
 */
function sms_send_smsgate(string $to, string $text): array {
    $c = sms_config()['smsgate'] ?? [];
    $base = rtrim(trim((string)($c['url'] ?? '')), '/');
    if ($base === '' || !preg_match('#^https://#i', $base)) $base = 'https://api.sms-gate.app/3rdparty/v1';
    $body = ['textMessage' => ['text' => $text], 'phoneNumbers' => [$to]];
    if (trim((string)($c['device_id'] ?? '')) !== '') $body['deviceId'] = trim((string)$c['device_id']);
    $sim = trim((string)($c['sim'] ?? ''));
    if ($sim !== '' && ctype_digit($sim) && (int)$sim >= 1 && (int)$sim <= 3) $body['simNumber'] = (int)$sim;
    $r = sms_http($base . '/messages', [
        CURLOPT_POST => true, CURLOPT_POSTFIELDS => json_encode($body, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE),
        CURLOPT_HTTPHEADER => ['Content-Type: application/json'],
        CURLOPT_USERPWD => trim((string)($c['username'] ?? '')) . ':' . trim((string)($c['password'] ?? '')),
    ]);
    if (empty($r['ok'])) return $r;
    $j = json_decode((string)($r['body'] ?? ''), true);
    if (!is_array($j) || (string)($j['id'] ?? '') === '' || strcasecmp((string)($j['state'] ?? ''), 'Failed') === 0)
        return ['ok' => false, 'error' => 'smsgate_not_queued', 'detail' => substr((string)($r['body'] ?? ''), 0, 200)];
    return ['ok' => true, 'body' => (string)$r['body'], 'ref' => (string)$j['id']];
}

function sms_send_twilio(string $to, string $text): array {
    $c = sms_config()['twilio'] ?? [];
    $sid = (string)($c['sid'] ?? '');
    return sms_http('https://api.twilio.com/2010-04-01/Accounts/' . rawurlencode($sid) . '/Messages.json', [
        CURLOPT_POST => true,
        CURLOPT_POSTFIELDS => http_build_query(['To' => $to, 'From' => (string)($c['from'] ?? ''), 'Body' => $text]),
        CURLOPT_HTTPHEADER => ['Content-Type: application/x-www-form-urlencoded'],
        CURLOPT_USERPWD => $sid . ':' . (string)($c['token'] ?? ''),
    ]);
}

/**
 * Send one SMS. Routes Termii-first for Nigerian numbers, Twilio-first
 * otherwise, and falls through to the other provider on failure.
 * Returns ['ok'=>bool, 'provider'=>…, 'to'=>…] — audited either way.
 */
/* $opt['noWhatsApp']: keep this one off WhatsApp — sign-in codes (their WhatsApp template is a different,
   "authentication" category) and the SMS fallback for a WhatsApp message that failed. */
function sms_send(string $rawTo, string $text, array $opt = []): array {
    $to = sms_normalize($rawTo);
    if ($to === '') return ['ok' => false, 'error' => 'bad_number'];
    if (!sms_enabled()) return ['ok' => false, 'error' => 'sms_disabled'];
    /* A web request queues the text and returns (outbound.php): Telegram, WhatsApp and four SMS providers in turn
       were a minute or more of waiting inside somebody's request. */
    if (function_exists('outbound_queue_on') && outbound_queue_on()
        && outbound_enqueue('sms', ['to' => $rawTo, 'text' => $text, 'opt' => $opt]) > 0) return ['ok' => true, 'queued' => true, 'provider' => 'queue', 'to' => $to];
    return sms_send_now($rawTo, $text, $opt);
}

/** Send one text now, in this process (the queue's sender). */
function sms_send_now(string $rawTo, string $text, array $opt = []): array {
    $to = sms_normalize($rawTo);
    if ($to === '') return ['ok' => false, 'error' => 'bad_number'];
    if (!sms_enabled()) return ['ok' => false, 'error' => 'sms_disabled'];
    $text = mb_substr($text, 0, 450);
    /* Telegram first, when this number is connected to the programme's bot:
       free for everybody (api/_lib/telegram.php). Any failure falls through
       to the SMS providers below, so a text is never lost to it. */
    if (function_exists('telegram_send_to_phone') && telegram_on()) {
        $tg = telegram_send_to_phone($to, $text);
        if (!empty($tg['ok'])) {
            try { audit('sms.sent', null, $to, ['provider' => 'telegram', 'chars' => mb_strlen($text)] + (!empty($tg['ref']) ? ['ref' => $tg['ref']] : []), ''); } catch (Throwable $e) {}
            return ['ok' => true, 'provider' => 'telegram', 'to' => $to];
        }
    }
    /* WhatsApp next, through Kapso (domain/kapso.php): the approved template carries the message. Refused,
       it falls through to SMS; accepted but later undelivered, Kapso's "failed" webhook sends it by SMS. */
    if (empty($opt['noWhatsApp']) && function_exists('kapso_on') && kapso_on()) {
        $wa = kapso_send_template($to, $text);
        if (!empty($wa['ok'])) {
            try { audit('sms.sent', null, $to, ['provider' => 'whatsapp', 'chars' => mb_strlen($text), 'ref' => (string)$wa['id']], ''); } catch (Throwable $e) {}
            return ['ok' => true, 'provider' => 'whatsapp', 'to' => $to];
        }
    }
    $last = ['ok' => false, 'error' => 'sms_disabled'];
    foreach (sms_provider_order($to) as $prov) {
        /* At most sms_budget seconds (default 20) on text messages per request, every provider counted: four
           providers at 15 s each held a server process past a minute, and enough of those fill the host. */
        if (PHP_SAPI !== 'cli' && microtime(true) - (float)($GLOBALS['__sms_t0'] ??= microtime(true)) > (float)(sms_config()['budget'] ?? 20)) { $last = ['error' => 'sms_budget_spent']; break; }
        $r = $prov === 'smsgate' ? sms_send_smsgate($to, $text) : ($prov === 'textbee' ? sms_send_textbee($to, $text) : ($prov === 'termii' ? sms_send_termii($to, $text) : sms_send_twilio($to, $text)));
        if (!empty($r['ok'])) {
            try { audit('sms.sent', null, $to, ['provider' => $prov, 'chars' => mb_strlen($text)] + (!empty($r['ref']) ? ['ref' => $r['ref']] : []), ''); } catch (Throwable $e) {}
            return ['ok' => true, 'provider' => $prov, 'to' => $to];
        }
        $last = $r;
    }
    try { audit('sms.failed', null, $to, ['error' => (string)($last['error'] ?? '')], ''); } catch (Throwable $e) {}
    return ['ok' => false, 'error' => (string)($last['error'] ?? 'sms_failed'), 'to' => $to];
}
