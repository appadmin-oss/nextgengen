<?php
declare(strict_types=1);

/**
 * Tiny validator — sane runtime checks before we round-trip Apps Script.
 *
 * Usage:
 *   v_require($body, ['identifier', 'token']);
 *   v_email($body['email']);
 *   v_in($body['type'], ['Summer', 'NGG']);
 *   v_max($body['title'], 200);
 *   v_id($body['memberId'], 'NGG');   // matches NGG-2025-0042
 */

function v_require(array $body, array $keys): void {
    foreach ($keys as $k) {
        if (!isset($body[$k]) || $body[$k] === '' || $body[$k] === null) {
            json_error('missing_field:' . $k, 422);
        }
    }
}

function v_email($v): string {
    $v = trim((string)$v);
    if (!filter_var($v, FILTER_VALIDATE_EMAIL)) {
        json_error('bad_email', 422);
    }
    if (strlen($v) > 200) json_error('email_too_long', 422);
    return $v;
}

function v_in($v, array $allowed): string {
    $v = (string)$v;
    if (!in_array($v, $allowed, true)) json_error('bad_value', 422);
    return $v;
}

function v_max($v, int $max): string {
    $v = (string)$v;
    if (mb_strlen($v) > $max) json_error('too_long', 422);
    return $v;
}

function v_min($v, int $min): string {
    $v = (string)$v;
    if (mb_strlen($v) < $min) json_error('too_short', 422);
    return $v;
}

function v_safe_text($v, int $max = 5000): string {
    $v = (string)$v;
    if (mb_strlen($v) > $max) json_error('too_long', 422);
    // Strip control characters except \n \r \t.
    $v = preg_replace('/[\x00-\x08\x0B\x0C\x0E-\x1F]/u', '', $v);
    return $v;
}

/** Validate an ISO date of birth: a real calendar date, not in the future, and
 *  within [minAge, maxAge] years. Returns the normalized YYYY-MM-DD string. */
function v_dob($v, int $minAge = 0, int $maxAge = 120): string {
    $v = trim((string)$v);
    if (!preg_match('/^(\d{4})-(\d{2})-(\d{2})$/', $v, $m) || !checkdate((int)$m[2], (int)$m[3], (int)$m[1])) {
        json_error('bad_dob', 422);
    }
    $age = dob_age($v);
    if ($age < 0) json_error('dob_in_future', 422);
    if ($age < $minAge) json_error('dob_too_young', 422);
    if ($age > $maxAge) json_error('dob_too_old', 422);
    return $v;
}

