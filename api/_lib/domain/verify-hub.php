<?php
/**
 * Afrovanguard's verification hub asking NGG about one document
 * (verify.afrovanguard.org.ng; Afrovanguard lib/VerifyHub.php, its ADR 0038).
 *
 * Signed with the secret NGG already shares with Afrovanguard
 * (config.php → afrovanguard.ngv_webhook_secret), under its own purpose:
 *   X-NGG-Timestamp: unix seconds (±300 s)
 *   X-NGG-Signature: sha256=hex(HMAC_SHA256(secret, "verify." + ts + "." + body))
 * Body: {op: "verify", code: "NGG-…" | "NGGV-…" | "NGGS-…" | "MEMQR-…", extra: check code for NGG- documents}
 *
 * Answers only what the public pages already show to somebody holding the
 * document: what it is, whose (a first name and initial for anything a child
 * may hold), when, and whether it stands. A wrong check code is {found:false}.
 * A member card says only that it is a genuine card and whether it is active.
 */

/** The signature the hub sends. A purpose of its own, so a volunteers request cannot be replayed here. */
function hub_verify_signature_ok(string $secret, string $ts, string $raw, string $sig): bool {
    if ($secret === '' || !ctype_digit($ts) || abs(time() - (int)$ts) > 300) return false;
    return hash_equals('sha256=' . hash_hmac('sha256', 'verify.' . $ts . '.' . $raw, $secret), $sig);
}

function hub_verify_short(string $n): string {
    $p = preg_split('/\s+/u', trim($n)) ?: [];
    if (!$p || $p[0] === '') return '';
    return count($p) > 1 ? $p[0] . ' ' . mb_substr((string)end($p), 0, 1) . '.' : $p[0];
}

function hub_verify(array $p): array {
    $code = strtoupper(trim((string)($p['code'] ?? '')));
    $extra = trim((string)($p['extra'] ?? ''));
    $none = ['ok' => true, 'found' => false];
    $day = static fn($s) => ($t = strtotime((string)$s)) ? gmdate('Y-m-d', $t) : '';

    if (preg_match('/^NGG-[A-Z0-9-]{6,32}$/', $code)) {
        $v = public_document_verify(['no' => $code, 'code' => $extra]);
        if (empty($v['ok'])) return $none;
        $kind = ['certificate' => 'Certificate', 'receipt' => 'Receipt', 'invoice' => 'Invoice', 'ack' => 'Acknowledgement'][(string)$v['kind']] ?? 'Document';
        $facts = [['Number', $code]];
        if (isset($v['result']) && is_string($v['result'])) $facts[] = ['Result', $v['result']];
        if (isset($v['amount'])) $facts[] = ['Amount', '₦' . number_format(((int)$v['amount']) / 100)];
        if (!empty($v['supersededBy'])) $facts[] = ['Replaced by', (string)$v['supersededBy']];
        $status = ['issued' => 'valid', 'superseded' => 'superseded', 'void' => 'void'][(string)$v['status']] ?? 'void';
        return ['ok' => true, 'found' => true, 'status' => $status, 'kind' => $kind, 'holder' => (string)($v['holder'] ?? ''),
                'title' => (string)($v['what'] ?? ''), 'issued_on' => $day($v['issuedAt'] ?? ''), 'revoked_on' => '', 'facts' => $facts];
    }
    if (preg_match('/^NGG[VS]-[0-9A-F]{10}$/', $code)) {
        $r = public_cert(['id' => $code]);
        if (empty($r['ok'])) return $none;
        $c = $r['cert'];
        $service = $c['type'] === 'service';
        return ['ok' => true, 'found' => true, 'status' => $c['revoked'] ? 'revoked' : 'valid',
                'kind' => $service ? 'Volunteer service certificate' : 'Completion certificate',
                'holder' => $service ? (string)$c['fullName'] : hub_verify_short((string)$c['fullName']),
                'title' => $service ? ((int)$c['hours'] . ' hours of service' . ($c['role'] ? ' as ' . $c['role'] : '')) : ('Summer programme' . ($c['cohort'] ? ', ' . $c['cohort'] : '')),
                'issued_on' => $day($c['issuedAt']), 'revoked_on' => $day($c['revokedAt'] ?? ''), 'facts' => []];
    }
    if (preg_match('/^MEMQR-[0-9A-Z]{8,32}$/', $code)) {
        $c = member_card_lookup($code);
        if (!$c) return $none;
        return ['ok' => true, 'found' => true, 'status' => $c['void'] ? 'void' : 'valid', 'kind' => 'Member card', 'holder' => '',
                'title' => 'NextGen Genius membership', 'issued_on' => '', 'revoked_on' => '', 'facts' => []];
    }
    return $none;
}
