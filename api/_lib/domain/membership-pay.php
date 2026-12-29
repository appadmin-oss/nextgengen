<?php
declare(strict_types=1);

/**
 * Paying to join NGG — the membership fee and the first month's commitment fee.
 *
 * ── THE SHAPE ────────────────────────────────────────────────────────────────
 * Nothing is asked of a family until their child is ACCEPTED. Acceptance
 * (admin.application.convert) creates one invoice and emails the family a
 * private link to it:
 *
 *   membership fee           the settings' membershipFee (Dues & arrears)
 *   commitment fee, month 1  the settings' monthlyDues, PRO-RATED to the start
 *
 * The invoice is paid by Paystack through the link, or OFFLINE (transfer, cash,
 * POS, bank deposit) — and an offline payment is recorded by staff instead, so
 * the family is never sent the link again for money they have already paid.
 * Either way the same settlement runs (membership_settle): the charges and the
 * payment go on the member's ledger, a numbered receipt is issued, and the
 * family is thanked with the receipt attached.
 *
 * ── FAIR TO THE START DATE ───────────────────────────────────────────────────
 * The commitment fee for the month a member starts is the share of THAT
 * month's meeting days still to come on their start date (their centre's
 * meeting days on the Club calendar; calendar days where no calendar is set).
 * Joining with one Saturday of four left costs a quarter of the month, not all
 * of it. The SAME function prices the first month in the dues accrual
 * (fees_accrue_member), so the ledger and the invoice can never disagree.
 *
 * ── OFFLINE PAYMENTS ARE CLAIMS UNTIL CHECKED ────────────────────────────────
 * Recording an offline payment needs evidence: the slip, receipt or bank alert
 * as an image or PDF, the bank or receipt-book reference, the payer, the date
 * and the exact amount. It is held as PENDING. A DIFFERENT member of staff with
 * the Fees permission verifies it by re-typing the reference and the amount
 * from the bank statement or the receipt book, and only then is the invoice
 * paid. The rules, all enforced here and not in a screen:
 *
 *   · the amount is the invoice's total, exactly — no part-payments to unpick;
 *   · the date is real, not in the future, not before the invoice;
 *   · a bank reference is used once, ever (and not one already on the ledger);
 *   · an evidence file is used once, ever — its SHA-256 is unique, so the same
 *     screenshot cannot settle two children's invoices, even after rejection;
 *   · the recorder cannot verify their own entry, and nobody records or
 *     verifies a payment for their own account;
 *   · the verifier must match the reference and amount they see on the
 *     statement — a verification is a check, not a click;
 *   · one pending claim per invoice; a paid or void invoice takes none.
 *
 * Every step is audited, and the evidence is kept in api/storage, which is not
 * web-servable; staff open it through an endpoint gated on `fees`.
 */

const MPAY_METHODS = ['transfer' => 'Bank transfer', 'deposit' => 'Bank deposit', 'pos' => 'POS / card terminal', 'cash' => 'Cash'];
const MPAY_EVIDENCE_MAX = 3 * 1024 * 1024;
const MPAY_EVIDENCE_TYPES = ['image/jpeg' => 'jpg', 'image/png' => 'png', 'image/webp' => 'webp', 'application/pdf' => 'pdf'];
const MPAY_LIST_MAX = 300;
const MPAY_REF_MIN = 4;
const MPAY_REASON_MIN = 10;
/** Pro-rated amounts round to the nearest ₦10, like every other figure a family is quoted. */
const MPAY_ROUND = 10;

/* ── Terms and pricing ───────────────────────────────────────────────────── */

/** What joining costs, for the join form, the invoice and the payments screen. */
function membership_fee_terms(): array {
    $cfg = fees_settings();
    return [
        'enabled' => !empty($cfg['enabled']) && ((int)$cfg['membershipFee'] > 0 || (int)$cfg['monthlyDues'] > 0 || (int)$cfg['onlineMonthly'] > 0),
        'currency' => (string)$cfg['currency'],
        'symbol' => FEES_CURRENCY_SYMBOL[(string)$cfg['currency']] ?? '',
        'membershipFee' => (int)$cfg['membershipFee'],
        'membershipEveryMonths' => (int)$cfg['membershipEveryMonths'],
        'monthlyCommitment' => (int)$cfg['monthlyDues'],
        'paystack' => paystack_secret() !== '',
        'bank' => membership_transfer_bank(),
    ];
}

/**
 * Bank transfer is the fallback, not a second way to pay (owner, 16 Dec 2026): a family is shown NGG's
 * account only while no online provider (Paystack) is set up. Once one is, transfer is not offered on
 * any family surface - the portal, /pay, invoice mails and PDFs, dues notices - so money arrives where
 * it reconciles itself. Staff settings still read membership_pay_settings() directly.
 */
function membership_online_pay_ready(): bool {
    return function_exists('paystack_secret') && paystack_secret() !== '';
}

/** NGG's account for a family to pay into, or null when online payment is set up or no account is. */
function membership_transfer_bank(): ?array {
    if (membership_online_pay_ready()) return null;
    $pay = membership_pay_settings();
    return $pay['bankName'] !== '' && $pay['accountNumber'] !== '' ? ['bankName' => $pay['bankName'], 'accountName' => $pay['accountName'], 'accountNumber' => $pay['accountNumber']] : null;
}

/** Bank details printed on the invoice for families who pay by transfer. */
function membership_pay_settings(): array {
    $s = setting_get('membership_pay');
    $s = is_array($s) ? $s : [];
    return [
        'bankName' => substr(trim((string)($s['bankName'] ?? '')), 0, 80),
        'accountName' => substr(trim((string)($s['accountName'] ?? '')), 0, 120),
        'accountNumber' => preg_replace('/\D+/', '', (string)($s['accountNumber'] ?? '')),
    ];
}

/**
 * The commitment fee for the month `$start` falls in, pro-rated to the start.
 *
 * remaining / total, where both count the member's meeting days in that month
 * (their centre's weekdays on the Club calendar, holidays out). With no
 * meeting days in the month at all — a term break, or no calendar — it falls
 * back to calendar days, so a fee is never divided by zero or waived by an
 * empty calendar.
 *
 * @return array{amount:int,full:int,remaining:int,total:int,basis:string,month:string}
 */
function membership_prorate(int $monthly, string $start, ?array $member = null): array {
    $month = substr($start, 0, 7);
    $out = ['amount' => 0, 'full' => max(0, $monthly), 'remaining' => 0, 'total' => 0, 'basis' => 'calendar', 'month' => $month];
    if ($monthly <= 0 || !preg_match('/^\d{4}-\d{2}-\d{2}$/', $start)) return $out;
    $first = $month . '-01';
    $last = gmdate('Y-m-t', (int)strtotime($first . ' 00:00:00 UTC'));
    $days = [];
    if (function_exists('member_calendar_for') && function_exists('programme_days_between')) {
        $cal = member_calendar_for($member);
        if (!empty($cal['enabled'])) $days = programme_days_between($first, $last, array_merge($cal, ['startDate' => '', 'endDate' => '']));
    }
    if ($days) {
        $out['basis'] = 'meeting';
        $out['total'] = count($days);
        $out['remaining'] = count(array_filter($days, static fn($d) => $d >= $start));
    } else {
        $out['total'] = (int)gmdate('t', (int)strtotime($first . ' 00:00:00 UTC'));
        $out['remaining'] = $out['total'] - (int)substr($start, 8, 2) + 1;
    }
    $share = $out['total'] > 0 ? $out['remaining'] / $out['total'] : 0;
    $out['amount'] = min($monthly, (int)(round($monthly * $share / MPAY_ROUND) * MPAY_ROUND));
    return $out;
}

/** The lines of a joining invoice. Period keys match the dues accrual's, so the ledger is posted once. */
function membership_invoice_items(array $member, string $start): array {
    $cfg = fees_settings();
    $items = [];
    /* NGG Online: the first month in full (they pay for the platform, not for meeting days), the courses
       they take, and no membership fee. The keys are the accrual's, so the ledger is posted once. */
    if (function_exists('member_is_online') && member_is_online($member)) {
        $mk = substr($start, 0, 7);
        $once = fees_online_fee_once($cfg); $key = fees_online_fee_key($mk, $cfg);
        if ((int)$cfg['onlineMonthly'] > 0)
            $items[] = ['kind' => 'dues', 'periodKey' => $key, 'amount' => (int)$cfg['onlineMonthly'], 'label' => fees_monthly_label($member, $key),
                'detail' => ($once ? 'Paid once, when you join · your mentor included' : 'Paid before the month · your mentor included')
                    . ((int)$cfg['onlineMonthlyUsd'] > 0 ? ' · $' . (int)$cfg['onlineMonthlyUsd'] . ($once ? '' : ' a month') : '')];
        return array_merge($items, fees_online_course_items($member, $mk, $cfg));
    }
    if ((int)$cfg['membershipFee'] > 0) {
        $per = fees_membership_periods($start, $start, (int)$cfg['membershipEveryMonths']);
        $every = (int)$cfg['membershipEveryMonths'];
        $items[] = ['kind' => 'membership', 'periodKey' => $per ? $per[0]['key'] : 'y1', 'amount' => (int)$cfg['membershipFee'],
            'label' => 'Membership fee' . ($every === 12 ? ' (one year)' : ($every > 0 ? ' (' . $every . ' months)' : '')),
            'detail' => $every > 0 ? 'Renews ' . gmdate('j F Y', (int)strtotime($start . ' 00:00:00 UTC +' . $every . ' months')) : 'Paid once'];
    }
    if ((int)$cfg['monthlyDues'] > 0) {
        $pr = membership_prorate((int)$cfg['monthlyDues'], $start, $member);
        $monthName = gmdate('F Y', (int)strtotime($start . ' 00:00:00 UTC'));
        if ($pr['amount'] > 0) {
            $unit = $pr['basis'] === 'meeting' ? 'meeting day' : 'day';
            $items[] = ['kind' => 'dues', 'periodKey' => $pr['month'], 'amount' => $pr['amount'],
                'label' => 'Commitment fee — ' . $monthName,
                'detail' => $pr['remaining'] === $pr['total']
                    ? 'Full month'
                    : 'From ' . gmdate('j F', (int)strtotime($start . ' UTC')) . ': ' . $pr['remaining'] . ' of ' . $pr['total'] . ' ' . $unit . ($pr['total'] === 1 ? '' : 's')
                      . ' (' . fees_money_text($pr['full'], $cfg) . ' a month)',
                'prorate' => $pr];
        }
    }
    return $items;
}

/* ── Invoices ────────────────────────────────────────────────────────────── */

function membership_origin(): string { return rtrim((string)($GLOBALS['CONFIG']['app_origin'] ?? ''), '/'); }
function membership_pay_url(array $inv): string { return membership_origin() . '/pay/' . rawurlencode((string)$inv['payToken']); }
function membership_receipt_url(array $inv): string { return membership_origin() . '/api/public/receipt.php?t=' . rawurlencode((string)$inv['receiptToken']); }
function membership_invoice_by(string $col, string $v): ?array {
    if (!in_array($col, ['invoiceId', 'payToken', 'receiptToken', 'paystackRef'], true) || $v === '') return null;
    return db_row("SELECT * FROM membership_invoices WHERE $col = ? LIMIT 1", [$v]) ?: null;
}
function membership_items(array $inv): array { $i = json_decode((string)$inv['items'], true); return is_array($i) ? $i : []; }
/** Who the invoice and the receipt go to: the guardian first, as every intake mail does. */
function membership_contact(array $m): string {
    foreach (['parentEmail', 'email'] as $k) { $e = trim((string)($m[$k] ?? '')); if (filter_var($e, FILTER_VALIDATE_EMAIL)) return $e; }
    return '';
}

/**
 * The joining invoice for a member, created once. An open or paid one already
 * there is returned as it is — accepting twice must not bill twice.
 *
 * @return array{ok:bool,invoice?:array,error?:string,existed?:bool}
 */
function membership_invoice_create(array $m, string $by, int $applicationId = 0, string $start = ''): array {
    if (!member_is_ngg($m)) return ['ok' => false, 'error' => 'not_ngg'];
    $terms = membership_fee_terms();
    if (!$terms['enabled']) return ['ok' => false, 'error' => 'fees_off'];
    $have = db_row("SELECT * FROM membership_invoices WHERE memberId = ? AND status IN ('open','paid') AND purpose = 'joining' ORDER BY id DESC LIMIT 1", [(string)$m['memberId']]);
    if ($have) return ['ok' => true, 'invoice' => $have, 'existed' => true];
    if (!preg_match('/^\d{4}-\d{2}-\d{2}$/', $start)) $start = substr((string)($m['joinDate'] ?? ''), 0, 10);
    if (!preg_match('/^\d{4}-\d{2}-\d{2}$/', $start)) $start = gmdate('Y-m-d');
    $items = membership_invoice_items($m, $start);
    $total = array_sum(array_map(static fn($i) => (int)$i['amount'], $items));
    if ($total <= 0) return ['ok' => false, 'error' => 'nothing_to_pay'];
    /* A code from the application (domain/promo-codes.php): a waiver line, so the charges stay whole on the ledger. */
    $snap = function_exists('joincode_app_snapshot') ? joincode_app_snapshot($applicationId, (string)$m['memberId']) : [];
    if ($snap && ($line = joincode_invoice_line($snap, $total))) { $items[] = $line; $total += (int)$line['amount']; }
    $row = [
        'memberId' => (string)$m['memberId'], 'applicationId' => $applicationId,
        'payToken' => rand_hex(20), 'items' => json_encode($items, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE),
        'total' => $total, 'currency' => (string)$terms['currency'], 'startDate' => $start,
        'status' => 'open', 'createdBy' => substr($by, 0, 64), 'createdAt' => now_iso(),
    ];
    /* A free place (join-codes.php): the code covers everything. The invoice is settled by the code — the charges
       and the waiver go on the ledger as they would on payment, but there is no payment and no receipt, because no
       money changed hands. The place then confirms like a paid one (callers run ngg_confirm_if_ready). */
    $free = $total === 0 && !empty($line);
    if ($free) $row = ['status' => 'paid', 'paidVia' => 'code', 'paidAt' => now_iso()] + $row;
    $row = doc_invoice_insert($row);   // numbered NGG-INV-YYYY-#####, in the same transaction (documents.php)
    if ($free) foreach ($items as $it) fees_post((string)$m['memberId'], (string)$it['kind'], abs((int)$it['amount']),
        ['periodKey' => (string)$it['periodKey'], 'note' => (string)$it['label'], 'by' => 'invoice:' . $row['invoiceId']]);
    if (!empty($line)) joincode_record_use($snap, (string)$m['memberId'], $applicationId, (string)$row['invoiceId'], -(int)$line['amount']);
    audit('membership.invoice.create', $by, (string)$m['memberId'], ['invoiceId' => $row['invoiceId'], 'total' => $total, 'start' => $start] + (!empty($line) ? ['promo' => $snap['code']] : []) + ($free ? ['free' => true] : []));
    return ['ok' => true, 'invoice' => membership_invoice_by('invoiceId', $row['invoiceId'])] + ($free ? ['free' => true] : []);
}

/* ── Paying the balance online ─────────────────────────────────────────────
 *
 * The ledger (fees.php) records what a member owes and never takes money. A
 * family with dues, fines or fees outstanding paid by transfer and waited for
 * staff to record it; there was no way to pay on the site. This is that way,
 * and it adds no second payment path: a BALANCE invoice is an ordinary
 * membership_invoices row (purpose 'balance') for the amount payable today,
 * paid on the same /pay page, verified by the same Paystack check (exact
 * amount, currency and invoice), settled by the same membership_settle — which,
 * for a balance invoice, posts only the payment, because the charges are
 * already on the ledger.
 *
 * The amount is fixed when the invoice is made. Asking again while the balance
 * has moved voids the old open one ('superseded') and makes a new one, so a
 * family never pays a figure that is no longer true; a checkout already paid
 * against a voided invoice is recorded as unapplied for staff, never dropped
 * (membership_paystack_verify). An offline claim waiting on a check blocks a
 * new invoice, because that money may already be on its way.
 */
function membership_balance_invoice(array $m, string $by, ?int $part = null): array {
    if (!member_is_ngg($m)) return ['ok' => false, 'error' => 'not_ngg'];
    if (!function_exists('fees_balance')) return ['ok' => false, 'error' => 'fees_off'];
    $cfg = fees_settings();
    if (empty($cfg['enabled'])) return ['ok' => false, 'error' => 'fees_off'];
    if (paystack_secret() === '') return ['ok' => false, 'error' => 'payments_unavailable'];
    if (membership_contact($m) === '') return ['ok' => false, 'error' => 'no_email'];
    $mid = (string)$m['memberId'];
    // The joining invoice comes first: its charges are not on the ledger until it is paid.
    if ($j = db_row("SELECT payToken FROM membership_invoices WHERE memberId = ? AND status = 'open' AND purpose = 'joining' LIMIT 1", [$mid])) {
        return ['ok' => true, 'payUrl' => '/pay/' . rawurlencode((string)$j['payToken']), 'joining' => true];
    }
    $due = (int)(fees_balance($m, $cfg)['payable'] ?? 0);
    if ($due <= 0) return ['ok' => false, 'error' => 'nothing_to_pay'];
    if ($part !== null) return membership_part_invoice($m, $by, $due, $part);
    // An open advance or part invoice is replaced like a stale balance one: one payment asked for at a time.
    $open = db_all("SELECT * FROM membership_invoices WHERE memberId = ? AND status = 'open' AND purpose IN ('balance','advance','part') ORDER BY id DESC", [$mid]);
    foreach ($open as $o) {
        if (db_row("SELECT id FROM offline_payments WHERE invoiceId = ? AND status = 'pending' LIMIT 1", [(string)$o['invoiceId']])) return ['ok' => false, 'error' => 'offline_pending'];
    }
    foreach ($open as $o) {
        if ((string)$o['purpose'] === 'balance' && (int)$o['total'] === $due) return ['ok' => true, 'payUrl' => '/pay/' . rawurlencode((string)$o['payToken']), 'invoiceId' => (string)$o['invoiceId'], 'total' => $due, 'existed' => true];
    }
    foreach ($open as $o) db_update('membership_invoices', ['status' => 'void', 'voidReason' => 'superseded: the balance changed'], ['id' => $o['id']]);
    $terms = membership_fee_terms();
    $row = [
        'memberId' => $mid, 'applicationId' => 0, 'payToken' => rand_hex(20),
        'items' => json_encode([['kind' => 'balance', 'label' => 'Balance due on ' . gmdate('j M Y'), 'detail' => 'Dues and fees on the account', 'amount' => $due, 'periodKey' => '']], JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE),
        'total' => $due, 'currency' => (string)$terms['currency'], 'startDate' => gmdate('Y-m-d'),
        'status' => 'open', 'purpose' => 'balance', 'createdBy' => substr($by, 0, 64), 'createdAt' => now_iso(),
    ];
    $row = doc_invoice_insert($row);
    audit('membership.balance.invoice', $by, $mid, ['invoiceId' => $row['invoiceId'], 'total' => $due, 'superseded' => count($open)]);
    return ['ok' => true, 'payUrl' => '/pay/' . rawurlencode($row['payToken']), 'invoiceId' => $row['invoiceId'], 'total' => $due];
}

/** member.fees.pay — the signed-in member's own balance. */
function member_fees_pay(array $p): array {
    $m = db_row('SELECT * FROM members WHERE memberId = ? LIMIT 1', [(string)($p['memberId'] ?? '')]);
    if (!$m) return ['ok' => false, 'error' => 'not_found'];
    return membership_balance_invoice($m, (string)$m['memberId'], membership_part_arg($p));
}

/** family.fees.pay — a guardian paying for one of their own, active links. */
function family_fees_pay(array $p): array {
    $gid = (string)($p['guardianId'] ?? '');
    $l = function_exists('family_link') ? family_link($gid, (string)($p['linkId'] ?? '')) : null;
    if (!$l) return ['ok' => false, 'error' => 'not_found'];
    $m = db_row('SELECT * FROM members WHERE memberId = ? LIMIT 1', [(string)$l['memberId']]);
    if (!$m) return ['ok' => false, 'error' => 'not_found'];
    if (is_array($p['charges'] ?? null) && $p['charges']) return membership_charges_invoice($m, 'guardian:' . $gid, $p['charges']);
    return membership_balance_invoice($m, 'guardian:' . $gid, membership_part_arg($p));
}

/* ── Paying chosen charges ───────────────────────────────────────────────────
 *
 * A family may pay particular charges — the re-entry fee that lets a suspended
 * child back in, a fine they want off the record, this month's dues — rather
 * than the oldest first. The invoice lists each charge at what it still owes
 * (periodKey 'charge:<entryId>'); when it settles, the payment names them
 * (member_ledger.appliesTo) and fees_allocate covers them first. Totals do not
 * move: the same money meets the same charges; only which one is still owed
 * changes, which is what policy_fines_sync reads to mark a fine paid. */
const MPAY_CHARGES_MAX = 20;

/** What is still owed, charge by charge, in the order the account settles them. */
function membership_open_charges(array $m): array {
    if (!function_exists('fees_account_statement')) return [];
    $cfg = fees_settings();
    $out = [];
    foreach (fees_account_statement($m, fees_balance($m, $cfg), $cfg)['open'] as $o) {
        if ((int)$o['left'] <= 0) continue;
        $out[] = ['entryId' => (string)$o['entryId'], 'kind' => (string)$o['kind'], 'label' => membership_charge_label($o), 'due' => (string)$o['due'],
                  'amount' => (int)$o['amount'], 'left' => (int)$o['left'], 'periodKey' => (string)$o['periodKey']];
    }
    return $out;
}

function membership_charge_label(array $o): string {
    $note = trim((string)($o['note'] ?? ''));
    $kind = ['membership' => 'Membership fee', 'dues' => fees_dues_name(null, $note), 'fine' => 'Fine', 'adjustment' => 'Charge'][(string)($o['kind'] ?? '')] ?? 'Charge';
    return $note !== '' && mb_strtolower($note) !== mb_strtolower($kind) ? $kind . ' · ' . mb_substr($note, 0, 90) : $kind;
}

function membership_charges_invoice(array $m, string $by, array $ids): array {
    if (!member_is_ngg($m)) return ['ok' => false, 'error' => 'not_ngg'];
    $cfg = fees_settings();
    if (empty($cfg['enabled'])) return ['ok' => false, 'error' => 'fees_off'];
    if (paystack_secret() === '') return ['ok' => false, 'error' => 'payments_unavailable'];
    if (membership_contact($m) === '') return ['ok' => false, 'error' => 'no_email'];
    $mid = (string)$m['memberId'];
    if ($j = db_row("SELECT payToken FROM membership_invoices WHERE memberId = ? AND status = 'open' AND purpose = 'joining' LIMIT 1", [$mid])) {
        return ['ok' => true, 'payUrl' => '/pay/' . rawurlencode((string)$j['payToken']), 'joining' => true];
    }
    $ids = array_values(array_unique(array_filter(array_map(static fn($x) => trim((string)$x), $ids))));
    if (!$ids) return ['ok' => false, 'error' => 'charges_required', 'detail' => 'Choose what to pay.'];
    if (count($ids) > MPAY_CHARGES_MAX) return ['ok' => false, 'error' => 'too_many_charges', 'detail' => 'Choose at most ' . MPAY_CHARGES_MAX . ' charges at a time.'];
    $open = []; foreach (membership_open_charges($m) as $o) $open[$o['entryId']] = $o;
    $items = []; $total = 0;
    foreach ($ids as $id) {
        if (!isset($open[$id])) return ['ok' => false, 'error' => 'charge_not_owed', 'detail' => 'One of those is already paid, or is not on this account. Open the account again to see what is owed.'];
        $o = $open[$id];
        $items[] = ['kind' => 'charge', 'label' => $o['label'], 'detail' => $o['left'] < $o['amount'] ? fees_money_text($o['left']) . ' still owed of ' . fees_money_text($o['amount']) : ($o['due'] !== '' ? 'Due ' . gmdate('j M Y', strtotime($o['due'] . 'T00:00:00Z')) : ''),
                    'amount' => $o['left'], 'periodKey' => 'charge:' . $id];
        $total += $o['left'];
    }
    $have = db_all("SELECT * FROM membership_invoices WHERE memberId = ? AND status = 'open' AND purpose IN ('balance','advance','part') ORDER BY id DESC", [$mid]);
    foreach ($have as $o) {
        if (db_row("SELECT id FROM offline_payments WHERE invoiceId = ? AND status = 'pending' LIMIT 1", [(string)$o['invoiceId']])) return ['ok' => false, 'error' => 'offline_pending'];
    }
    $json = json_encode($items, JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);
    foreach ($have as $o) {
        if ((string)$o['purpose'] === 'part' && (string)$o['items'] === $json) return ['ok' => true, 'payUrl' => '/pay/' . rawurlencode((string)$o['payToken']), 'invoiceId' => (string)$o['invoiceId'], 'total' => $total, 'existed' => true];
    }
    foreach ($have as $o) db_update('membership_invoices', ['status' => 'void', 'voidReason' => 'superseded: a new payment was asked for'], ['id' => $o['id']]);
    $terms = membership_fee_terms();
    $row = doc_invoice_insert(['memberId' => $mid, 'applicationId' => 0, 'payToken' => rand_hex(20), 'items' => $json, 'total' => $total,
        'currency' => (string)$terms['currency'], 'startDate' => gmdate('Y-m-d'), 'status' => 'open', 'purpose' => 'part', 'createdBy' => substr($by, 0, 64), 'createdAt' => now_iso()]);
    audit('membership.charges.invoice', $by, $mid, ['invoiceId' => $row['invoiceId'], 'total' => $total, 'charges' => $ids, 'superseded' => count($have)]);
    return ['ok' => true, 'payUrl' => '/pay/' . rawurlencode($row['payToken']), 'invoiceId' => $row['invoiceId'], 'total' => $total];
}

/** The charges an invoice was for ('charge:<entryId>' lines), in its order. */
function membership_invoice_charges(array $inv): array {
    $out = [];
    foreach (membership_items($inv) as $it) if (str_starts_with((string)($it['periodKey'] ?? ''), 'charge:')) $out[] = substr((string)$it['periodKey'], 7);
    return $out;
}

/* ── Paying the balance in instalments ──────────────────────────────────────
 *
 * A family that cannot clear the whole balance at once pays what it can: an
 * amount it chooses, from MPAY_PART_MIN up to everything owed today. It is a
 * PART invoice — an ordinary membership_invoices row (purpose 'part') on the
 * same /pay page, the same Paystack check (exact amount, currency, invoice),
 * the same membership_settle, which posts only the payment because the
 * charges are already on the ledger, and the same numbered receipt. A bank
 * transfer claimed against it is checked like any other. Nothing is promised
 * or scheduled: what is left stays on the account, reminders keep naming the
 * real balance, and the family pays again whenever it can.
 *
 * Unlike a balance invoice, a part invoice does not go stale when the balance
 * moves, because it was never a quote of the whole: it stays payable while
 * it is no more than what is owed. Money arriving first (a desk payment, a
 * waiver) that leaves less owed than its amount voids it at checkout, so a
 * family can never pay more than it owes through it.
 *
 * The minimum keeps an instalment worth the Paystack charge and the receipt;
 * a balance below twice the minimum is paid in full (`partMin` is 0 then, and
 * the family account offers no choice). */
const MPAY_PART_MIN = 1000;

/** The instalment asked for, or null for the whole balance. A non-number is 0: refused, never "the whole". */
function membership_part_arg(array $p): ?int {
    if (!array_key_exists('amount', $p) || $p['amount'] === null || $p['amount'] === '') return null;
    return is_numeric($p['amount']) && (float)$p['amount'] == (int)$p['amount'] ? (int)$p['amount'] : 0;
}

/** The smallest instalment allowed against a balance; 0 when part payment is switched off (fees settings,
 *  `partPayEnabled`) or the balance is too small to split. The one answer every reader asks. */
function membership_part_min(int $due): int {
    if (function_exists('fees_settings') && empty(fees_settings()['partPayEnabled'])) return 0;
    return $due >= 2 * MPAY_PART_MIN ? MPAY_PART_MIN : 0;
}

function membership_part_invoice(array $m, string $by, int $due, int $amount, array $plan = []): array {
    $mid = (string)$m['memberId'];
    /* An instalment a PLAN asks for (payment-plans.php) is the amount agreed, whatever its size: the
       minimum is for amounts a family types, not for the last ₦600 of a schedule. */
    $min = $plan ? 1 : membership_part_min($due);
    if ($amount === $due) return membership_balance_invoice($m, $by);          // all of it is the balance invoice
    if ($min === 0 && !$plan && function_exists('fees_settings') && empty(fees_settings()['partPayEnabled']))
        return ['ok' => false, 'error' => 'part_off', 'detail' => 'Paying part of the balance is switched off. Pay the whole balance, or ask the centre about an instalment plan.'];
    if ($min === 0) return ['ok' => false, 'error' => 'part_not_allowed', 'detail' => 'The balance is ' . fees_money_text($due) . '. Amounts under ' . fees_money_text(2 * MPAY_PART_MIN) . ' are paid in full.'];
    if ($amount < $min) return ['ok' => false, 'error' => 'part_too_small', 'detail' => 'Pay at least ' . fees_money_text($min) . ' at a time.', 'min' => $min, 'max' => $due];
    if ($amount > $due) return ['ok' => false, 'error' => 'part_too_large', 'detail' => 'The balance is ' . fees_money_text($due) . '. You can’t pay more than is owed.', 'min' => $min, 'max' => $due];
    $open = db_all("SELECT * FROM membership_invoices WHERE memberId = ? AND status = 'open' AND purpose IN ('balance','advance','part') ORDER BY id DESC", [$mid]);
    foreach ($open as $o) {
        if (db_row("SELECT id FROM offline_payments WHERE invoiceId = ? AND status = 'pending' LIMIT 1", [(string)$o['invoiceId']])) return ['ok' => false, 'error' => 'offline_pending'];
    }
    foreach ($open as $o) {
        if ((string)$o['purpose'] === 'part' && (int)$o['total'] === $amount) return ['ok' => true, 'payUrl' => '/pay/' . rawurlencode((string)$o['payToken']), 'invoiceId' => (string)$o['invoiceId'], 'total' => $amount, 'left' => $due - $amount, 'existed' => true];
    }
    foreach ($open as $o) db_update('membership_invoices', ['status' => 'void', 'voidReason' => 'superseded: a new payment was asked for'], ['id' => $o['id']]);
    $terms = membership_fee_terms();
    $row = [
        'memberId' => $mid, 'applicationId' => 0, 'payToken' => rand_hex(20),
        'items' => json_encode([['kind' => 'part', 'label' => (string)($plan['label'] ?? 'Part payment towards the balance'), 'detail' => fees_money_text($due) . ' owed on ' . gmdate('j M Y') . '; ' . fees_money_text($due - $amount) . ' left after this',
            'amount' => $amount, 'periodKey' => $plan ? 'plan:' . (string)$plan['plan'] : '']], JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE),
        'total' => $amount, 'currency' => (string)$terms['currency'], 'startDate' => gmdate('Y-m-d'),
        'status' => 'open', 'purpose' => 'part', 'createdBy' => substr($by, 0, 64), 'createdAt' => now_iso(),
    ];
    $row = doc_invoice_insert($row);
    audit('membership.part.invoice', $by, $mid, ['invoiceId' => $row['invoiceId'], 'total' => $amount, 'owed' => $due, 'superseded' => count($open)]);
    return ['ok' => true, 'payUrl' => '/pay/' . rawurlencode($row['payToken']), 'invoiceId' => $row['invoiceId'], 'total' => $amount, 'left' => $due - $amount];
}

/* ── Paying ahead ────────────────────────────────────────────────────────
 *
 * A family may pay months of the commitment fee ahead, and the membership
 * renewal that falls in those months with them. Nothing is charged early:
 * the invoice (purpose 'advance') posts only the PAYMENT when it settles, and
 * the charges arrive on the ledger on their own dates through the accrual,
 * where the credit already waiting meets them. So `payable` stays the real
 * figure owed today, a reminder never goes to a family that is paid ahead,
 * and a fee changed in the meantime is charged at its new price against the
 * same credit — never re-priced on an invoice already paid.
 *
 * The plan walks the months to come in date order, spending the credit on
 * each charge as it would fall, so "paid ahead to March" is what the accrual
 * will actually do, renewal included.
 *
 * ── BY THE MONTH OR BY THE TERM, NEVER MORE THAN A YEAR ─────────────────────
 * A family chooses months (1, 3, 6, 12) or terms (to the end of this term, the
 * next, or the one after: a school year). A term is only a way of counting
 * months: the term's last month is found on the child's centre calendar (its
 * session windows), else on the default school year (Jan–Apr, May–Aug,
 * Sep–Dec, as cp_term_bounds uses), and the quote is the same month quote up
 * to that month. Nothing on the ledger knows about terms.
 *
 * No choice reaches past MPAY_ADVANCE_MAX_MONTHS of dues beyond this month,
 * counting credit already held. Paid-ahead money is not refunded (the child
 * stays on the programme and the family stays responsible for it), so the cap
 * is not about refunds: it limits how long money is held against a price that
 * may change, and a year is a whole school year, which is what families plan
 * around. Raise the constant to allow more.
 *
 * Because dues are charged at the price of the month they fall in, a paid-ahead
 * family can still owe a difference if dues go up. MPAY_ADVANCE_NOTICE says so
 * wherever paying ahead is offered — the family account and the /pay page.
 */
const MPAY_ADVANCE_MONTHS = [1, 3, 6, 12];
const MPAY_ADVANCE_TERMS = [1, 2, 3];
const MPAY_ADVANCE_MAX_MONTHS = 12;
const MPAY_ADVANCE_HORIZON = 36;
/** Default school terms when a centre's calendar has none: the month each ends in. */
const MPAY_DEFAULT_TERM_END_MONTHS = [4, 8, 12];
const MPAY_ADVANCE_NOTICE = 'Dues can change. Paying ahead does not fix today’s price: each month is charged at the dues for that month. '
    . 'If dues go up before a month you have paid for, the credit runs out sooner and you pay the difference. '
    . 'If they go down, it lasts longer. Everything you have paid stays on the account and always counts.';

/**
 * The last month (YYYY-MM) of this term and the terms after it, in order, at
 * most $n. "This term" is the one holding $today, else the next to start.
 */
function membership_term_ends(array $m, string $today, int $n, ?array $cal = null): array {
    $ends = [];
    $cal = $cal ?? (function_exists('member_calendar_for') ? member_calendar_for($m) : []);
    $windows = !empty($cal['enabled']) && (string)($cal['startDate'] ?? '') === '' ? (array)($cal['sessionWindows'] ?? []) : [];
    if ($windows) {
        usort($windows, static fn($a, $b) => strcmp((string)$a[0], (string)$b[0]));
        foreach ($windows as $w) {
            $end = (string)($w[1] ?? '');
            if ($end === '' || $end < $today) continue;
            $key = substr($end, 0, 7);
            if (!in_array($key, $ends, true)) $ends[] = $key;
            if (count($ends) >= $n) break;
        }
        if ($ends) return $ends;
    }
    $y = (int)substr($today, 0, 4); $mo = (int)substr($today, 5, 2);
    while (count($ends) < $n) {
        foreach (MPAY_DEFAULT_TERM_END_MONTHS as $e) {
            if ($y === (int)substr($today, 0, 4) && $e < $mo) continue;
            $ends[] = sprintf('%04d-%02d', $y, $e);
            if (count($ends) >= $n) break;
        }
        $y++;
    }
    return $ends;
}

/** The charges still to come, in date order: every dues month and renewal not yet on the ledger. */
function membership_upcoming_charges(array $m, array $cfg, int $months, ?string $asOf = null): array {
    $today = $asOf ?? gmdate('Y-m-d');
    $ten = fees_tenure($m, $cfg, $today);
    $start = (string)$ten['start'];
    if ($start === '') return [];
    $on = [];
    foreach (fees_entries((string)$m['memberId']) as $e) {
        if (trim((string)($e['voidedAt'] ?? '')) !== '' || (string)$e['direction'] !== 'charge') continue;
        $on[(string)$e['kind'] . '|' . (string)$e['periodKey']] = true;
    }
    $settled = substr(trim((string)($m['feesSettledThrough'] ?? '')), 0, 10);
    $from = max($start, gmdate('Y-m-01', (int)strtotime($today . ' 00:00:00 UTC')));
    $upto = gmdate('Y-m-t', (int)strtotime(substr($from, 0, 7) . '-01 00:00:00 UTC +' . ($months - 1) . ' months'));
    $out = [];
    $monthly = fees_member_monthly($m, $cfg);
    $online = function_exists('member_is_online') && member_is_online($m);
    if ($monthly > 0 || $online) {
        foreach (fees_due_months($from, $upto, $months) as $mk) {
            if (isset($on['dues|' . $mk]) || ($settled !== '' && $mk <= substr($settled, 0, 7))) continue;
            // An online fee charged once (onlineMonthlyBasis) has no monthly line; its courses still fall due monthly.
            if ($monthly > 0) $out[] = ['kind' => 'dues', 'key' => $mk, 'due' => $mk . '-01', 'amount' => $monthly];
            // An online member's courses fall due on the same day as the month.
            foreach ($online ? fees_online_course_items($m, $mk, $cfg) : [] as $it)
                if (!isset($on['training|' . $it['periodKey']])) { $out[] = ['kind' => 'training', 'key' => $it['periodKey'], 'due' => $mk . '-01', 'amount' => (int)$it['amount']]; $on['training|' . $it['periodKey']] = true; }
        }
    }
    if (!$online && (int)$cfg['membershipFee'] > 0 && (int)$cfg['membershipEveryMonths'] > 0) {
        foreach (fees_membership_periods($start, $upto, (int)$cfg['membershipEveryMonths']) as $per) {
            if (isset($on['membership|' . $per['key']]) || (string)$per['due'] < $from || ($settled !== '' && (string)$per['due'] <= $settled)) continue;
            $out[] = ['kind' => 'membership', 'key' => (string)$per['key'], 'due' => (string)$per['due'], 'amount' => (int)$cfg['membershipFee']];
        }
    }
    usort($out, static fn($a, $b) => strcmp($a['due'], $b['due']) ?: strcmp($a['kind'], $b['kind']));
    return $out;
}

/**
 * Where a member's account stands for paying ahead: the credit already on it,
 * the month it is paid to, and a priced quote for each choice of months.
 */
function membership_advance_plan(array $m, ?string $asOf = null): array {
    $cfg = fees_settings();
    $bal = fees_balance($m, $cfg, $asOf);
    $credit = max(0, (int)$bal['realCredited'] - (int)$bal['realCharged']);
    $coming = membership_upcoming_charges($m, $cfg, MPAY_ADVANCE_HORIZON, $asOf);
    // Spend the credit on the charges in the order they will fall.
    $left = $credit; $through = ''; $i = 0;
    for (; $i < count($coming); $i++) {
        if ($left < $coming[$i]['amount']) break;
        $left -= $coming[$i]['amount'];
        if ($coming[$i]['kind'] === 'dues') $through = $coming[$i]['key'];
    }
    $rest = array_slice($coming, $i);
    // The cap is absolute, not per payment: no choice may carry the account past
    // MPAY_ADVANCE_MAX_MONTHS beyond this month, however much is already ahead.
    $today = $asOf ?? gmdate('Y-m-d');
    $capKey = gmdate('Y-m', (int)strtotime(substr($today, 0, 7) . '-01 00:00:00 UTC +' . MPAY_ADVANCE_MAX_MONTHS . ' months'));
    $quotes = [];
    foreach (MPAY_ADVANCE_MONTHS as $n) {
        $q = membership_advance_quote($rest, $left, (int)$bal['payable'], $n, fees_dues_name($m));
        if ($q && $q['through'] <= $capKey) $quotes[] = $q;
    }
    // By the term: the dues months up to each term's last month, never past the cap.
    $termQuotes = [];
    foreach (membership_term_ends($m, $today, count(MPAY_ADVANCE_TERMS)) as $k => $endKey) {
        $count = count(array_filter($rest, static fn($c) => $c['kind'] === 'dues' && $c['key'] <= $endKey));
        if ($count < 1 || $endKey > $capKey) continue;
        $q = membership_advance_quote($rest, $left, (int)$bal['payable'], $count, fees_dues_name($m));
        if (!$q) continue;
        $n = $k + 1;
        $q['terms'] = $n;
        $q['termsL'] = ['Through this term', 'Through next term', 'Through the term after'][$k];
        $termQuotes[] = $q;
    }
    return ['credit' => $credit, 'paidThrough' => $through, 'payable' => (int)$bal['payable'],
        'monthly' => fees_member_monthly($m, $cfg), 'membershipFee' => member_is_online($m) ? 0 : (int)$cfg['membershipFee'], 'quotes' => $quotes,
        'termQuotes' => $termQuotes, 'maxMonths' => MPAY_ADVANCE_MAX_MONTHS, 'capThrough' => $capKey, 'notice' => MPAY_ADVANCE_NOTICE];
}

/** One priced choice: what is owed today, then n months of dues and any renewal among them, less a part-month credit. */
function membership_advance_quote(array $rest, int $leftover, int $payable, int $months, string $duesName = 'Commitment fee'): ?array {
    $dues = []; $renew = []; $count = 0;
    foreach ($rest as $c) {
        if ($c['kind'] === 'dues') { if ($count >= $months) break; $count++; $dues[] = $c; }
        else $renew[] = $c;
    }
    if ($count < $months) return null;
    $lastDue = end($dues)['due'];
    $renew = array_values(array_filter($renew, static fn($r) => $r['due'] <= $lastDue));
    $label = static fn($mk) => gmdate('M Y', (int)strtotime($mk . '-01 12:00:00 UTC'));
    $items = [];
    if ($payable > 0) $items[] = ['kind' => 'balance', 'label' => 'Owed today', 'detail' => 'Dues and fees already on the account', 'amount' => $payable, 'periodKey' => ''];
    $sum = array_sum(array_column($dues, 'amount'));
    $items[] = ['kind' => 'advance', 'label' => $duesName . ' · ' . $label($dues[0]['key']) . ($months > 1 ? ' – ' . $label(end($dues)['key']) : ''),
        'detail' => $months . ' month' . ($months === 1 ? '' : 's') . ' ahead', 'amount' => $sum, 'periodKey' => ''];
    foreach ($renew as $r) $items[] = ['kind' => 'advance', 'label' => 'Membership renewal', 'detail' => 'Due ' . gmdate('j M Y', (int)strtotime($r['due'] . ' 12:00:00 UTC')), 'amount' => $r['amount'], 'periodKey' => ''];
    $total = $payable + $sum + array_sum(array_column($renew, 'amount'));
    if ($leftover > 0) { $use = min($leftover, $total); $items[] = ['kind' => 'credit', 'label' => 'Already paid ahead', 'detail' => 'Credit on the account', 'amount' => -$use, 'periodKey' => '']; $total -= $use; }
    if ($total <= 0) return null;
    return ['months' => $months, 'through' => end($dues)['key'], 'throughL' => $label(end($dues)['key']), 'total' => $total, 'items' => $items];
}

/**
 * An invoice for paying ahead. The quote is priced here, from the plan, never
 * from a figure the page sent; an open balance or advance invoice is replaced
 * so a family never holds two links for overlapping money.
 */
function membership_advance_invoice(array $m, int $months, string $by, int $termCount = 0): array {
    if (!member_is_ngg($m)) return ['ok' => false, 'error' => 'not_ngg'];
    if ($termCount !== 0 && !in_array($termCount, MPAY_ADVANCE_TERMS, true)) return ['ok' => false, 'error' => 'bad_terms', 'detail' => 'Choose this term, 2 terms or 3 terms.'];
    if ($termCount === 0 && !in_array($months, MPAY_ADVANCE_MONTHS, true)) return ['ok' => false, 'error' => 'bad_months', 'detail' => 'Choose 1, 3, 6 or 12 months.'];
    $cfg = fees_settings();
    if (empty($cfg['enabled'])) return ['ok' => false, 'error' => 'fees_off'];
    $terms = membership_fee_terms();
    if (!$terms['paystack'] && !$terms['bank']) return ['ok' => false, 'error' => 'payments_unavailable'];
    if (membership_contact($m) === '') return ['ok' => false, 'error' => 'no_email'];
    $mid = (string)$m['memberId'];
    if (db_row("SELECT 1 FROM membership_invoices WHERE memberId = ? AND status = 'open' AND purpose = 'joining' LIMIT 1", [$mid])) {
        return ['ok' => false, 'error' => 'joining_open', 'detail' => 'Pay the joining invoice first. Paying ahead opens once membership is complete.'];
    }
    $plan = membership_advance_plan($m);
    $q = null;
    if ($termCount !== 0) { foreach ($plan['termQuotes'] as $x) if ($x['terms'] === $termCount) $q = $x; }
    else { foreach ($plan['quotes'] as $x) if ($x['months'] === $months) $q = $x; }
    if (!$q) return ['ok' => false, 'error' => 'nothing_to_pay', 'detail' => $termCount !== 0 ? 'There is nothing to pay ahead for that many terms.' : 'There is nothing to pay ahead for that many months.'];
    $open = db_all("SELECT * FROM membership_invoices WHERE memberId = ? AND status = 'open' AND purpose IN ('balance','advance','part') ORDER BY id DESC", [$mid]);
    foreach ($open as $o) {
        if (db_row("SELECT id FROM offline_payments WHERE invoiceId = ? AND status = 'pending' LIMIT 1", [(string)$o['invoiceId']])) return ['ok' => false, 'error' => 'offline_pending'];
    }
    foreach ($open as $o) {
        if ((string)$o['purpose'] === 'advance' && (int)$o['total'] === $q['total'] && (string)$o['items'] === json_encode($q['items'], JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE)) {
            return ['ok' => true, 'payUrl' => '/pay/' . rawurlencode((string)$o['payToken']), 'invoiceId' => (string)$o['invoiceId'], 'total' => $q['total'], 'through' => $q['through'], 'existed' => true];
        }
    }
    foreach ($open as $o) db_update('membership_invoices', ['status' => 'void', 'voidReason' => 'superseded: a new payment was asked for'], ['id' => $o['id']]);
    $row = [
        'memberId' => $mid, 'applicationId' => 0, 'payToken' => rand_hex(20),
        'items' => json_encode($q['items'], JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE),
        'total' => $q['total'], 'currency' => (string)$terms['currency'], 'startDate' => gmdate('Y-m-d'),
        'status' => 'open', 'purpose' => 'advance', 'createdBy' => substr($by, 0, 64), 'createdAt' => now_iso(),
    ];
    $row = doc_invoice_insert($row);
    audit('membership.advance.invoice', $by, $mid, ['invoiceId' => $row['invoiceId'], 'total' => $q['total'], 'months' => $q['months'], 'terms' => $termCount, 'through' => $q['through'], 'superseded' => count($open)]);
    return ['ok' => true, 'payUrl' => '/pay/' . rawurlencode($row['payToken']), 'invoiceId' => $row['invoiceId'], 'total' => $q['total'], 'through' => $q['through']];
}

/** family.fees.advance — a guardian paying ahead for one of their own, active links. */
function family_fees_advance(array $p): array {
    $gid = (string)($p['guardianId'] ?? '');
    $l = function_exists('family_link') ? family_link($gid, (string)($p['linkId'] ?? '')) : null;
    if (!$l) return ['ok' => false, 'error' => 'not_found'];
    $m = db_row('SELECT * FROM members WHERE memberId = ? LIMIT 1', [(string)$l['memberId']]);
    if (!$m) return ['ok' => false, 'error' => 'not_found'];
    return membership_advance_invoice($m, (int)($p['months'] ?? 0), 'guardian:' . $gid, (int)($p['terms'] ?? 0));
}

/** The invoice's lines as an email table. */
function membership_items_html(array $inv, bool $paid = false): string {
    $cfg = fees_settings();
    $rows = '';
    foreach (membership_items($inv) as $it) {
        $rows .= '<tr><td style="padding:10px 0;border-bottom:1px solid #eceef2"><b>' . esc_html($it['label']) . '</b>'
            . (!empty($it['detail']) ? '<br><span style="color:#5a6488;font-size:13px">' . esc_html($it['detail']) . '</span>' : '')
            . '</td><td style="padding:10px 0;border-bottom:1px solid #eceef2;text-align:right;white-space:nowrap">' . esc_html(fees_money_text((int)$it['amount'], $cfg)) . '</td></tr>';
    }
    $rows .= '<tr><td style="padding:12px 0 0"><b>' . ($paid ? 'Total paid' : 'Total to pay') . '</b></td><td style="padding:12px 0 0;text-align:right;font-size:17px"><b>' . esc_html(fees_money_text((int)$inv['total'], $cfg)) . '</b></td></tr>';
    return '<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;font-size:14.5px">' . $rows . '</table>';
}

/** Email the family the link to pay. Sent on acceptance, and again only when staff ask. */
function membership_invoice_send(array $inv, ?array $m = null): array {
    $m = $m ?? db_row('SELECT * FROM members WHERE memberId = ? LIMIT 1', [(string)$inv['memberId']]);
    if (!$m) return ['ok' => false, 'error' => 'not_found'];
    if ((string)$inv['status'] !== 'open') return ['ok' => false, 'error' => 'not_open'];
    $to = membership_contact($m);
    if ($to === '') return ['ok' => false, 'error' => 'no_email'];
    $first = explode(' ', trim((string)$m['fullName']))[0] ?: 'your child';
    $terms = membership_fee_terms();
    $bank = $terms['bank'];
    $onl = function_exists('member_is_online') && member_is_online($m);
    $body = '<p style="margin:0 0 14px">' . esc_html($first) . ($onl ? '’s joining invoice: the first month of NGG Online and the courses chosen. The place starts once it is paid.</p>' : '’s joining invoice: the membership fee and the first month. Membership is complete once it is paid.</p>')
        . membership_items_html($inv)
        . ($onl ? '<p style="margin:16px 0 0;color:#5a6488;font-size:13.5px">NGG Online has no membership fee and no commitment fee. The first payment is refunded in full within 7 days if no live class was attended.</p>'
            : '<p style="margin:16px 0 0;color:#5a6488;font-size:13.5px">The commitment fee for the first month is charged only for the meeting days left from the start date, ' . esc_html(gmdate('j F Y', (int)strtotime($inv['startDate'] . ' UTC'))) . '. From the next month it is charged in full.</p>')
        . ($bank ? '<p style="margin:14px 0 0;font-size:14px"><b>Prefer to pay by transfer?</b> ' . esc_html($bank['bankName']) . ' · ' . esc_html($bank['accountNumber']) . ' · ' . esc_html($bank['accountName'])
            . '. Use <b>' . esc_html($inv['invoiceId']) . '</b> as the narration and keep the slip — our team checks it and sends the receipt. Please do not pay twice.</p>' : '')
        . '<p style="margin:14px 0 0;font-size:13px;color:#5a6488">Invoice ' . esc_html($inv['invoiceId']) . ' · member ' . esc_html((string)($m['displayId'] ?: $m['memberId'])) . '</p>';
    $ok = @send_mail($to, 'Complete ' . $first . '’s NGG membership — ' . fees_money_text((int)$inv['total']), email_template([
        // Its own name, not a second "Welcome": the welcome email (admin_application_convert) points here.
        'title' => 'Joining invoice for ' . $first,
        'intro' => 'One step to complete membership.',
        'bodyHtml' => $body,
        'ctaLabel' => $terms['paystack'] ? 'Pay ' . fees_money_text((int)$inv['total']) . ' securely' : 'View the invoice',
        'ctaUrl' => membership_pay_url($inv),
        'footNote' => 'This link is private to your family. Payment is processed by Paystack; we never see card details.',
    ]));
    if ($ok) db_update('membership_invoices', ['sentTo' => $to, 'sentAt' => now_iso()], ['id' => $inv['id']]);
    return ['ok' => (bool)$ok, 'to' => mask_email($to), 'error' => $ok ? null : 'send_failed'];
}

/* ── Settling: the one place an invoice becomes paid ─────────────────────── */

/**
 * Mark an invoice paid: its charges and the payment on the ledger, a receipt,
 * and the family thanked. Idempotent — a webhook and a callback racing, or a
 * verifier pressing twice, settle once.
 */
function membership_settle(string $invoiceId, string $via, string $reference, string $by, array $extra = []): array {
    // The suite stands in for a ledger that refuses the post.
    if (!empty($GLOBALS['__membership_settle_throw'])) throw new RuntimeException('ledger_failed');
    $res = db_tx(static function () use ($invoiceId, $via, $reference, $by, $extra) {
        $inv = membership_invoice_by('invoiceId', $invoiceId);
        if (!$inv) return ['ok' => false, 'error' => 'not_found'];
        if ((string)$inv['status'] === 'paid') return ['ok' => true, 'already' => true, 'invoice' => $inv];
        if ((string)$inv['status'] !== 'open') return ['ok' => false, 'error' => 'not_open'];
        $memberId = (string)$inv['memberId'];
        $purpose = (string)($inv['purpose'] ?? 'joining');
        $balance = $purpose === 'balance';
        /* A balance invoice's charges are already on the ledger, and an advance
           invoice's arrive on their own dates through the accrual: for both,
           only the payment is posted. */
        if ($purpose === 'joining') foreach (membership_items($inv) as $it) {
            fees_post($memberId, (string)$it['kind'], abs((int)$it['amount']), ['periodKey' => (string)$it['periodKey'], 'note' => (string)$it['label'], 'by' => 'invoice:' . $invoiceId]);
        }
        $credit = fees_post($memberId, 'payment', (int)$inv['total'], ['periodKey' => 'minv:' . $invoiceId, 'appliesTo' => membership_invoice_charges($inv),
            'note' => ($balance ? 'Balance payment ' : ($purpose === 'part' ? 'Part payment ' : ($purpose === 'advance' ? 'Paid ahead ' : 'Joining invoice '))) . $invoiceId . ' — ' . (MPAY_METHODS[$via] ?? ($via === 'paystack' ? 'Paystack' : $via)),
            'method' => $via, 'reference' => $reference, 'by' => $by]);
        if (!$credit) throw new RuntimeException('ledger_failed');
        /* The receipt is numbered and frozen inside this transaction
           (documents.php): no payment without its receipt, no receipt number
           without its payment, and no gap in the series if either fails. */
        $rcp = doc_receipt_issue($inv, $via, $reference, $extra);
        db_update('membership_invoices', ['status' => 'paid', 'paidVia' => $via, 'paidAt' => now_iso(),
            'receiptNo' => $rcp['no'], 'receiptToken' => rand_hex(16)] + ($via === 'paystack' ? ['paystackRef' => $reference] : []), ['id' => $inv['id']]);
        audit('membership.invoice.paid', $by, $memberId, ['invoiceId' => $invoiceId, 'via' => $via, 'reference' => $reference, 'total' => (int)$inv['total']] + $extra);
        return ['ok' => true, 'invoice' => membership_invoice_by('invoiceId', $invoiceId)];
    });
    if (!empty($res['ok']) && empty($res['already'])) {
        // Paying the joining fee may complete the place: confirmed, and welcomed, before the receipt goes.
        if ((string)($res['invoice']['purpose'] ?? 'joining') === 'joining' && function_exists('ngg_confirm_if_ready')) $res['confirmed'] = ngg_confirm_if_ready((string)$res['invoice']['memberId']);
        $res['receipt'] = membership_send_receipt($res['invoice']);
    }
    return $res;
}

/** Thank the family, with the receipt. */
function membership_send_receipt(array $inv): array {
    $m = db_row('SELECT * FROM members WHERE memberId = ? LIMIT 1', [(string)$inv['memberId']]);
    if (!$m) return ['ok' => false, 'error' => 'not_found'];
    $to = membership_contact($m);
    if ($to === '') return ['ok' => false, 'error' => 'no_email'];
    $first = explode(' ', trim((string)$m['fullName']))[0] ?: 'your child';
    // A joining fee paid before the agreement is signed: thank them, and say the one step left.
    $unsigned = (string)($inv['purpose'] ?? 'joining') === 'joining' && function_exists('ngg_confirm_state') && member_is_ngg($m) && ngg_confirm_state($m)['agreement'] === false;
    $ok = @send_mail($to, 'Thank you — payment received · receipt ' . $inv['receiptNo'], email_template([
        'title' => ['advance' => 'Thank you. ' . $first . ' is paid ahead.', 'balance' => 'Thank you. ' . $first . '’s account is paid.', 'part' => 'Thank you. Your instalment is in.'][(string)($inv['purpose'] ?? '')]
            ?? ($unsigned ? 'Thank you — one step left for ' . $first . '.' : 'Thank you. ' . $first . ' is fully enrolled.'),
        'intro' => 'We have received your payment of ' . fees_money_text((int)$inv['total']) . '. Your support keeps the programme running.'
            . ($unsigned ? ' To secure ' . $first . '’s place, read and sign the Membership Agreement: the button is in our first email (“' . $first . ' is accepted at NGG”), or ask at the centre.' : ''),
        'bodyHtml' => membership_items_html($inv, true)
            . '<p style="margin:16px 0 0;font-size:14px"><b>Receipt</b> ' . esc_html($inv['receiptNo']) . ' · <b>Invoice</b> ' . esc_html($inv['invoiceId']) . '</p>'
            // Files drawn on the server (receipt-draw.php): keep it, or forward it on WhatsApp.
            . '<p style="margin:8px 0 0;font-size:14px">Download the receipt: <a href="' . esc_html(membership_receipt_url($inv) . '&as=pdf') . '">PDF</a> · <a href="' . esc_html(membership_receipt_url($inv) . '&as=png') . '">image</a></p>'
            . ((string)($inv['purpose'] ?? '') === 'part'
                ? '<p style="margin:12px 0 0;font-size:14px">' . (($left = (int)(fees_balance($m)['payable'] ?? 0)) > 0
                    ? esc_html(fees_money_text($left)) . ' is still owed on ' . esc_html($first) . '’s account. Pay it, all at once or in more instalments, from the family account whenever you can.'
                    : 'Nothing more is owed on ' . esc_html($first) . '’s account today.') . '</p>'
                : '')
            . ((string)($inv['purpose'] ?? '') === 'part' ? '' : ((string)($inv['purpose'] ?? '') === 'advance'
                ? '<p style="margin:12px 0 0;font-size:14px">The payment is held on ' . esc_html($first) . '’s account and meets each charge on the day it falls due, so there is nothing more to pay until it is used up. We look forward to seeing ' . esc_html($first) . ' at the centre.</p>'
                : (member_is_online($m)
                    ? '<p style="margin:12px 0 0;font-size:14px">' . (fees_member_monthly($m) > 0 ? 'NGG Online is ' . esc_html(fees_money_text(fees_member_monthly($m))) . ' a month, paid before each month starts; we tell you a week ahead. ' : '') . 'Your mentor will be in touch, and the live Saturday classes are in the portal.</p>'
                    : '<p style="margin:12px 0 0;font-size:14px">From next month the commitment fee is ' . esc_html(fees_money_text((int)fees_settings()['monthlyDues'])) . ' a month. We look forward to seeing ' . esc_html($first) . ' at the centre.</p>'))),
        'ctaLabel' => 'View and print the receipt',
        'ctaUrl' => membership_receipt_url($inv),   // receipt.php renders the frozen receipt (documents.php)
        'footNote' => 'With thanks from the Next Generation Genius team.',
    ]));
    return ['ok' => (bool)$ok, 'to' => mask_email($to)];
}

/* ── Paystack ────────────────────────────────────────────────────────────── */

/**
 * Paystack's charge on a payment of $net, when the family bears it: the
 * smallest gross whose own Paystack charge leaves at least $net for NGG.
 * 0 when it is switched off. Whole naira, rounded up — NGG is never short by a
 * kobo. The flat part is waived when the GROSS is under the threshold, so the
 * waiver is tested on the gross; past the cap, the cap is the charge.
 */
function paystack_family_charge(int $net, ?array $cfg = null): int {
    $cfg = $cfg ?? fees_settings();
    if ($net <= 0 || empty($cfg['payFeeOn'])) return 0;
    $rate = max(0, (int)$cfg['payFeeBps']) / 10000;
    if ($rate >= 1) return 0;
    $flat = max(0, (int)$cfg['payFeeFlat']); $under = max(0, (int)$cfg['payFeeFlatUnder']); $cap = max(0, (int)$cfg['payFeeCap']);
    $gross = (int)ceil($net / (1 - $rate) - 1e-9);
    if ($flat > 0 && $gross >= $under) $gross = (int)ceil(($net + $flat) / (1 - $rate) - 1e-9);
    $fee = $gross - $net;
    if ($cap > 0 && $fee > $cap) $fee = $cap;
    return max(0, $fee);
}

/** What the family sees at /pay/<token>: no ledger, no other child, nothing to enumerate. */
function public_membership_invoice(array $p): array {
    $inv = membership_invoice_by('payToken', trim((string)($p['token'] ?? '')));
    if (!$inv || (string)$inv['status'] === 'void') return ['ok' => false, 'error' => 'not_found'];
    $m = db_row('SELECT fullName, displayId, memberId, centre FROM members WHERE memberId = ? LIMIT 1', [(string)$inv['memberId']]) ?: [];
    $pending = (string)$inv['status'] === 'open' ? db_row("SELECT method, recordedAt FROM offline_payments WHERE invoiceId = ? AND status = 'pending' LIMIT 1", [(string)$inv['invoiceId']]) : null;
    $terms = membership_fee_terms();
    return ['ok' => true, 'invoice' => [
        'invoiceId' => (string)$inv['invoiceId'], 'status' => (string)$inv['status'], 'total' => (int)$inv['total'],
        'purpose' => (string)($inv['purpose'] ?? 'joining'),
        'notice' => (string)($inv['purpose'] ?? '') === 'advance' ? MPAY_ADVANCE_NOTICE : '',
        'currency' => (string)$inv['currency'], 'symbol' => $terms['symbol'], 'startDate' => (string)$inv['startDate'],
        // An NGG Online invoice: no commitment fee, no centre to pay at (the pay page words itself by this).
        'online' => $m && function_exists('member_is_online') && member_is_online($m),
        'items' => array_map(static fn($i) => ['label' => (string)$i['label'], 'detail' => (string)($i['detail'] ?? ''), 'amount' => (int)$i['amount']], membership_items($inv)),
        'firstName' => explode(' ', trim((string)($m['fullName'] ?? '')))[0] ?? '', 'displayId' => (string)($m['displayId'] ?? ''), 'centre' => (string)($m['centre'] ?? ''),
        'paidAt' => (string)$inv['paidAt'], 'receiptNo' => (string)$inv['receiptNo'],
        'receiptUrl' => (string)$inv['status'] === 'paid' ? membership_receipt_url($inv) : '',
        'invoiceUrl' => doc_view_url(doc_for_invoice($inv)),   // the printable invoice (documents.php)
        'pendingOffline' => $pending ? ['method' => MPAY_METHODS[(string)$pending['method']] ?? '', 'at' => (string)$pending['recordedAt']] : null,
        'paystack' => $terms['paystack'], 'bank' => $terms['bank'],
        /* Paying online adds Paystack's charge; paying by transfer does not. Said before anybody presses Pay.
           A paid invoice shows the charge that was actually taken with it. */
        'onlineFee' => (string)$inv['status'] === 'paid' ? (int)($inv['processingFee'] ?? 0) : ($terms['paystack'] ? paystack_family_charge((int)$inv['total']) : 0),
    ]];
}

/** Start a Paystack payment for an open invoice. */
function public_membership_pay_init(array $p): array {
    if (paystack_secret() === '') return ['ok' => false, 'error' => 'payments_unavailable'];
    $inv = membership_invoice_by('payToken', trim((string)($p['token'] ?? '')));
    if (!$inv) return ['ok' => false, 'error' => 'not_found'];
    if ((string)$inv['status'] === 'paid') return ['ok' => false, 'error' => 'already_paid'];
    if ((string)$inv['status'] !== 'open') return ['ok' => false, 'error' => 'not_open'];
    // An offline payment awaiting its check would be paid twice.
    if (db_row("SELECT id FROM offline_payments WHERE invoiceId = ? AND status = 'pending' LIMIT 1", [(string)$inv['invoiceId']])) return ['ok' => false, 'error' => 'offline_pending'];
    $m = db_row('SELECT * FROM members WHERE memberId = ? LIMIT 1', [(string)$inv['memberId']]) ?: [];
    /* A balance link is a quote of what was owed THEN. Settled another way
       since — cash at the desk, an approved claim, a waiver — and the old link
       still took the full amount online: the family paid twice and held the
       difference as credit. The balance is read again here; changed, the old
       invoice is withdrawn and the family is sent to one for today's figure. */
    if ((string)($inv['purpose'] ?? '') === 'balance' && $m && function_exists('fees_balance')) {
        $due = (int)(fees_balance($m)['payable'] ?? 0);
        if ($due !== (int)$inv['total']) {
            db_exec("UPDATE membership_invoices SET status = 'void', voidReason = ? WHERE id = ? AND status = 'open'", ['superseded: the balance changed before payment', $inv['id']]);
            audit('membership.balance.superseded', 'system', (string)$inv['memberId'], ['invoiceId' => $inv['invoiceId'], 'was' => (int)$inv['total'], 'now' => $due]);
            if ($due <= 0) return ['ok' => false, 'error' => 'nothing_to_pay'];
            $fresh = membership_balance_invoice($m, 'system');
            return ['ok' => false, 'error' => 'balance_changed', 'detail' => (string)($fresh['payUrl'] ?? '')];
        }
    }
    /* Chosen charges are paid at what each still owed when asked. Paid down since — at the desk, by a
       waiver — the link is withdrawn rather than taking money for a charge that is no longer owed. */
    if ($m && ($named = membership_invoice_charges($inv))) {
        $now = []; foreach (membership_open_charges($m) as $o) $now[$o['entryId']] = $o['left'];
        foreach (membership_items($inv) as $it) {
            $id = str_starts_with((string)($it['periodKey'] ?? ''), 'charge:') ? substr((string)$it['periodKey'], 7) : '';
            if ($id !== '' && ($now[$id] ?? 0) < (int)$it['amount']) {
                db_exec("UPDATE membership_invoices SET status = 'void', voidReason = ? WHERE id = ? AND status = 'open'", ['superseded: a chosen charge changed before payment', $inv['id']]);
                audit('membership.charges.superseded', 'system', (string)$inv['memberId'], ['invoiceId' => $inv['invoiceId'], 'charge' => $id]);
                return ['ok' => false, 'error' => 'charges_changed', 'detail' => ''];
            }
        }
    }
    /* An instalment is never more than what is owed: paid down since another way so it now exceeds
       the balance, it is withdrawn, and the family asks again for an amount that fits. */
    if ((string)($inv['purpose'] ?? '') === 'part' && $m && function_exists('fees_balance')) {
        $due = (int)(fees_balance($m)['payable'] ?? 0);
        if ((int)$inv['total'] > $due) {
            db_exec("UPDATE membership_invoices SET status = 'void', voidReason = ? WHERE id = ? AND status = 'open'", ['superseded: less is owed than this instalment', $inv['id']]);
            audit('membership.part.superseded', 'system', (string)$inv['memberId'], ['invoiceId' => $inv['invoiceId'], 'was' => (int)$inv['total'], 'owed' => $due]);
            return ['ok' => false, 'error' => $due <= 0 ? 'nothing_to_pay' : 'part_exceeds_balance', 'detail' => fees_money_text($due)];
        }
    }
    $email = membership_contact($m);
    if ($email === '') return ['ok' => false, 'error' => 'no_email'];
    $ref = 'NGGM-' . strtoupper(rand_hex(8));
    /* The family bears Paystack's charge: the checkout is for the invoice plus the charge, and the charge
       rides in the transaction's own metadata (set here, server-side), so verify knows what THIS checkout
       was for even if the setting changes before the family pays. The invoice — and the ledger — stay the fee. */
    $fee = paystack_family_charge((int)$inv['total']);
    $r = paystack_http('POST', '/transaction/initialize', ['email' => $email, 'amount' => ((int)$inv['total'] + $fee) * 100, 'currency' => (string)$inv['currency'],
        'reference' => $ref, 'callback_url' => membership_pay_url($inv),
        'metadata' => ['invoiceId' => (string)$inv['invoiceId'], 'memberId' => (string)$inv['memberId'], 'kind' => 'ngg_membership', 'processingFee' => $fee]]);
    if (empty($r['status']) || empty($r['data']['authorization_url'])) return ['ok' => false, 'error' => 'init_failed'];
    db_update('membership_invoices', ['paystackRef' => $ref], ['id' => $inv['id']]);
    audit('membership.paystack.init', null, (string)$inv['memberId'], ['invoiceId' => $inv['invoiceId'], 'reference' => $ref, 'processingFee' => $fee], (string)($p['ip'] ?? ''));
    return ['ok' => true, 'authorizationUrl' => (string)$r['data']['authorization_url'], 'reference' => $ref, 'total' => (int)$inv['total'], 'processingFee' => $fee];
}

/**
 * Settle from Paystack's own answer, never from the browser's word. The
 * transaction must be a success, in the invoice's currency, for the invoice's
 * exact total, and tagged with THIS invoice — a successful ₦100 transaction
 * cannot be replayed against a ₦25,000 invoice.
 */
function membership_paystack_verify(string $reference): array {
    if (!preg_match('/^NGGM-[A-F0-9]{16}$/', $reference)) return ['ok' => false, 'error' => 'bad_reference'];
    $r = paystack_http('GET', '/transaction/verify/' . rawurlencode($reference));
    $d = is_array($r['data'] ?? null) ? $r['data'] : [];
    $invoiceId = (string)($d['metadata']['invoiceId'] ?? '');
    $inv = $invoiceId !== '' ? membership_invoice_by('invoiceId', $invoiceId) : membership_invoice_by('paystackRef', $reference);
    if (!$inv) return ['ok' => false, 'error' => 'not_found'];
    $succeeded = !empty($r['status']) && ($d['status'] ?? '') === 'success';
    /* Paid at Paystack, but the invoice is no longer open — voided, or paid
       another way in the meantime. The family's money arrived; it is put on
       the record for a person to refund or apply, never dropped. Once per
       reference. */
    $appliedHere = (string)$inv['status'] === 'paid' && (string)$inv['paidVia'] === 'paystack' && (string)$inv['paystackRef'] === $reference;
    if ($succeeded && (string)$inv['status'] !== 'open' && !$appliedHere
        && !db_row("SELECT id FROM audit_log WHERE event = 'membership.paystack.unapplied' AND meta LIKE ? LIMIT 1", ['%"' . $reference . '"%'])) {
        audit('membership.paystack.unapplied', 'paystack', (string)$inv['memberId'], ['invoiceId' => $inv['invoiceId'], 'reference' => $reference, 'amount' => (int)($d['amount'] ?? 0), 'currency' => (string)($d['currency'] ?? ''), 'invoiceStatus' => (string)$inv['status']]);
    }
    if ($succeeded && (string)$inv['status'] !== 'open' && !$appliedHere)
        unapplied_record($reference, 'unapplied', $inv, (int)round(((int)($d['amount'] ?? 0)) / 100), (string)($d['currency'] ?? 'NGN'));
    if ((string)$inv['status'] === 'paid') return ['ok' => true, 'status' => 'paid', 'invoice' => $inv];
    if ((string)$inv['status'] !== 'open') {
        if ($succeeded) return ['ok' => false, 'error' => 'not_open', 'detail' => 'This invoice was cancelled after the payment started. The payment is recorded and the centre will refund or apply it.'];
        return ['ok' => true, 'status' => (string)$inv['status'], 'invoice' => $inv];
    }
    if (!$succeeded) {
        /* A payment that did NOT go through is put on the record once per checkout, with Paystack's own
           reason ("Declined", "Insufficient funds"). It used to leave no trace at all, so the parent who
           rings the centre saying "I tried to pay and it failed — did my bank take the money?" met a desk
           that could see nothing. The staff invoice list shows the latest one. */
        if (paystack_settle_word((string)($d['status'] ?? '')) === 'failed' && (string)($d['reference'] ?? '') === $reference
            && !db_row("SELECT id FROM audit_log WHERE event = 'membership.paystack.failed' AND meta LIKE ? LIMIT 1", ['%"' . $reference . '"%']))
            audit('membership.paystack.failed', 'paystack', (string)$inv['memberId'], ['invoiceId' => (string)$inv['invoiceId'], 'reference' => $reference,
                'reason' => mb_substr((string)($d['gateway_response'] ?? ''), 0, 120), 'kind' => paystack_fail_kind((string)($d['gateway_response'] ?? '')),
                'channel' => (string)($d['channel'] ?? ''), 'amount' => (int)($d['amount'] ?? 0)]);
        return ['ok' => true, 'status' => (string)($d['status'] ?? 'pending'), 'invoice' => $inv, 'reason' => (string)($d['gateway_response'] ?? '')];
    }
    /* The charge this checkout carried, from the transaction's own metadata (we set it at initialise; a
       checkout started before the family bore the charge has none). It may not exceed the invoice itself. */
    $fee = max(0, (int)($d['metadata']['processingFee'] ?? 0));
    if ($fee > (int)$inv['total']) $fee = -1;
    /* SHORT of what the checkout was for never settles. Over it settles only by as much as Paystack's own
       "pass charges to the customer" switch can add (paystack_amount_ok): an exact test refused every such
       payment while the money left the family's account. Anything more is not that, and goes to a person. */
    $want = ((int)$inv['total'] + max(0, $fee)) * 100;
    if ($fee < 0 || (string)($d['reference'] ?? '') !== $reference || !paystack_amount_ok((int)($d['amount'] ?? 0), $want)
        || strtoupper((string)($d['currency'] ?? '')) !== strtoupper((string)$inv['currency'])) {
        audit('membership.paystack.mismatch', null, (string)$inv['memberId'], ['invoiceId' => $inv['invoiceId'], 'reference' => $reference, 'amount' => (int)($d['amount'] ?? 0), 'currency' => (string)($d['currency'] ?? '')]);
        // Money that DID arrive, for an amount the invoice does not match: on the record for a person.
        if ($succeeded && (string)($d['reference'] ?? '') === $reference)
            unapplied_record($reference, 'mismatch', $inv, (int)round(((int)($d['amount'] ?? 0)) / 100), (string)($d['currency'] ?? 'NGN'));
        return ['ok' => false, 'error' => 'payment_mismatch'];
    }
    // Paid over what was asked: the extra is what the family paid Paystack, said on the receipt as its charge.
    if ((int)$d['amount'] > $want) {
        audit('membership.paystack.overpaid', 'paystack', (string)$inv['memberId'], ['invoiceId' => $inv['invoiceId'], 'reference' => $reference, 'asked' => $want, 'paid' => (int)$d['amount']]);
        $fee = intdiv((int)$d['amount'], 100) - (int)$inv['total'];
    }
    // The charge is recorded on the invoice (for the receipt), never on the ledger: it is Paystack's, not something owed to NGG.
    db_update('membership_invoices', ['processingFee' => $fee], ['id' => $inv['id']]);
    $s = membership_settle((string)$inv['invoiceId'], 'paystack', $reference, 'paystack', ['channel' => (string)($d['channel'] ?? ''),
        'last4' => (string)($d['authorization']['last4'] ?? '')]);
    return ['ok' => !empty($s['ok']), 'status' => !empty($s['ok']) ? 'paid' : 'failed', 'invoice' => $s['invoice'] ?? $inv, 'error' => $s['error'] ?? null];
}

/** The /pay page's check after Paystack sends the family back. */
function public_membership_pay_verify(array $p): array {
    $inv = membership_invoice_by('payToken', trim((string)($p['token'] ?? '')));
    if (!$inv) return ['ok' => false, 'error' => 'not_found'];
    $ref = trim((string)($p['reference'] ?? ''));
    if ((string)$inv['status'] !== 'paid') {
        /* Any of this invoice's checkouts, not only the latest: a family who
           opened Paystack twice and paid in the first tab has paid. Paystack's
           own answer must name THIS invoice, so another invoice's reference
           pasted into this link settles nothing here. */
        $v = membership_paystack_verify($ref);
        if (empty($v['ok'])) return ['ok' => false, 'error' => $v['error'] ?? 'failed'];
        if ((string)($v['invoice']['invoiceId'] ?? '') !== (string)$inv['invoiceId']) return ['ok' => false, 'error' => 'bad_reference'];
        /* What Paystack said, when it was not "paid". The page used to get only the invoice back — still open —
           and so drew the Pay button again for a payment that was merely still settling (a bank transfer, USSD,
           a slow bank): the family had paid, saw "Total to pay", and paid twice or gave up. With this the page
           can tell "still confirming" (it waits, and checks again) from "failed" (it says so) from "paid". */
        $out = public_membership_invoice(['token' => $inv['payToken']]);
        if (!empty($out['ok']) && (string)($v['status'] ?? '') !== 'paid') {
            $out['paystackStatus'] = paystack_settle_word((string)($v['status'] ?? ''));
            // Failed: what failed and what will work instead, from Paystack's own reason.
            if ($out['paystackStatus'] === 'failed') $out['paystackFail'] = paystack_fail_advice(paystack_fail_kind((string)($v['reason'] ?? '')), $inv);
        }
        return $out;
    }
    return public_membership_invoice(['token' => $inv['payToken']]);
}

/**
 * Paid enough, and not more than Paystack itself could have added. Amounts in kobo.
 *
 * The family cannot change what a checkout asks for — we set it when it starts — so the one honest reason
 * for a payment to arrive ABOVE it is Paystack's dashboard passing its charge on to the payer, which adds
 * at most its local-card fee: 1.5% plus ₦100, capped at ₦2,000. An exact test refused every such payment
 * ("I paid and it does not show"); an open-ended "at least" would wave through an amount nobody can
 * explain. So the allowance is that ceiling and no more: short, or over by more than Paystack could have
 * taken, is a mismatch and goes on the record for a person (unapplied_record), exactly as before.
 */
const PAYSTACK_PASS_BPS = 150;        // 1.5%
const PAYSTACK_PASS_FLAT = 100;       // ₦100
const PAYSTACK_PASS_CAP = 2000;       // ₦2,000
function paystack_amount_ok(int $paidKobo, int $wantKobo): bool {
    if ($paidKobo < $wantKobo) return false;
    $want = intdiv($wantKobo, 100);
    $most = min(PAYSTACK_PASS_CAP, (int)ceil($want * PAYSTACK_PASS_BPS / 10000) + PAYSTACK_PASS_FLAT);
    return $paidKobo - $wantKobo <= $most * 100;
}

/**
 * Paystack's transaction status in the three words a payer's page needs. `failed` (it said failed or
 * reversed: nothing to wait for), else `settling` — success not yet reported, which covers `ongoing`,
 * `pending`, `processing`, `queued`, `abandoned` (a checkout not finished, or a transfer not yet seen)
 * and no answer at all. A page that is told `settling` waits and asks again; it never offers to take the
 * money a second time without the payer saying they did not finish.
 */
function paystack_settle_word(string $status): string {
    $s = strtolower(trim($status));
    if ($s === 'paid' || $s === 'success') return 'paid';
    return in_array($s, ['failed', 'reversed'], true) ? 'failed' : 'settling';
}

/**
 * Why a Paystack payment failed, in five kinds a family can act on, from Paystack's own `gateway_response`
 * ("Insufficient Funds", "Do Not Honor", "Incorrect PIN", "Timed out" …). One generic "it failed" sent
 * every family back to press the same button with the same card; the reason usually says what will work
 * instead. The kind drives the family's advice, the follow-up email and the label staff see.
 */
const PAYSTACK_FAIL_KINDS = [
    'funds'     => ['Not enough funds',  'Your bank said there wasn’t enough money in the account.'],
    'declined'  => ['Bank declined',     'Your bank declined the payment.'],
    'card'      => ['Card details',      'The card details were not accepted (PIN, expiry date or number).'],
    'technical' => ['Bank or Paystack timed out', 'Your bank or our payment provider did not answer in time. Nothing was wrong on your side.'],
    'other'     => ['Failed',            'The payment did not go through.'],
];
function paystack_fail_kind(string $reason): string {
    $r = strtolower($reason);
    if ($r === '') return 'other';
    if (preg_match('/insufficient|not enough|exceeds? (?:withdrawal|limit)|limit exceeded/', $r)) return 'funds';
    if (preg_match('/pin|expired|invalid card|card number|cvv|otp|incorrect|restricted card|lost|stolen/', $r)) return 'card';
    if (preg_match('/time ?d? ?out|timeout|unavailable|issuer.*(?:inoperative|not available)|system|error|try again|network/', $r)) return 'technical';
    if (preg_match('/declin|do not honou?r|not permitted|refer to|restricted|blocked|suspected|fraud/', $r)) return 'declined';
    return 'other';
}

/**
 * What to do next, for that kind — said to the family on the page and in the follow-up email. Each names
 * a route that will actually work: another card or USSD for a decline, a smaller amount or a transfer
 * for a short balance, simply again for a timeout. The transfer route is named only where NGG has bank
 * details set, and an instalment only for an invoice that is not already one.
 */
function paystack_fail_advice(string $kind, array $inv, ?array $terms = null): array {
    $terms = $terms ?? membership_fee_terms();
    $bank = !empty($terms['bank']);
    $part = in_array((string)($inv['purpose'] ?? ''), ['balance', 'joining'], true);
    $steps = match ($kind) {
        'funds'     => array_filter([$part ? 'Pay part of it now: open the family account and choose a smaller amount.' : null,
                                     $bank ? 'Or pay by bank transfer to NGG’s account (no processing fee).' : 'Or try another card or account.']),
        'declined'  => array_filter(['Try another card, or choose USSD or bank transfer on the payment page.',
                                     $bank ? 'Or transfer straight to NGG’s account (no processing fee).' : null,
                                     'If you want this card to work, your bank can lift the block.']),
        'card'      => ['Check the PIN, expiry date and card number, then try again — or use another card.'],
        'technical' => ['Try again in a few minutes. Nothing needs changing.'],
        default     => array_filter(['Try again, or use another card.', $bank ? 'Or pay by bank transfer to NGG’s account (no processing fee).' : null]),
    };
    return ['kind' => $kind, 'label' => PAYSTACK_FAIL_KINDS[$kind][0] ?? 'Failed', 'why' => PAYSTACK_FAIL_KINDS[$kind][1] ?? '', 'steps' => array_values($steps)];
}

const PAYSTACK_RESCUE_AFTER = 1800;   // seconds after a failure before the family is emailed, unless they have paid

/**
 * A failed payment the family did not recover from: ONE email per invoice, at least half an hour after
 * the failure, only while the invoice is still open with nothing waiting to be checked, saying what
 * failed, what will work instead, and the link. Most families who meet a decline simply stop; the ones
 * who meant to pay are a message away from paying. Run from the sweep. Returns how many were sent.
 */
function paystack_rescue_failed(float $budget = PAYSTACK_SWEEP_BUDGET): int {
    $t0 = microtime(true);
    $from = gmdate('Y-m-d\TH:i:s\Z', time() - PAYSTACK_SWEEP_HOURS * 3600);
    $to = gmdate('Y-m-d\TH:i:s\Z', time() - PAYSTACK_RESCUE_AFTER);
    $recent = gmdate('Y-m-d\TH:i:s\Z', time() - PAYSTACK_RESCUE_AFTER);
    $sent = 0; $seen = [];
    foreach (db_all("SELECT at, meta FROM audit_log WHERE event = 'membership.paystack.failed' AND at >= ? AND at <= ? ORDER BY id DESC LIMIT 100", [$from, $to]) as $a) {
        if ($sent >= PAYSTACK_RESCUE_MAX || microtime(true) - $t0 >= $budget) break;
        $m = json_decode((string)$a['meta'], true); $iid = (string)($m['invoiceId'] ?? '');
        if ($iid === '' || isset($seen[$iid])) continue;
        $seen[$iid] = true;
        $inv = membership_invoice_by('invoiceId', $iid);
        if (!$inv || (string)$inv['status'] !== 'open') continue;
        // Paying ahead is optional: "still to pay" would be untrue, so no chaser for it.
        if ((string)($inv['purpose'] ?? '') === 'advance') continue;
        if (db_row("SELECT id FROM offline_payments WHERE invoiceId = ? AND status = 'pending' LIMIT 1", [$iid])) continue;
        if (db_row("SELECT id FROM audit_log WHERE event = 'membership.paystack.rescue' AND meta LIKE ? LIMIT 1", ['%"' . $iid . '"%'])) continue;
        /* Trying again right now — a checkout started after the failure, in the last half hour, may still be
           settling. Emailing "it didn't go through" over a payment in flight is how a family pays twice.
           Left for a later run, which looks again once that checkout is old enough to have an answer. */
        if (db_row("SELECT id FROM audit_log WHERE event = 'membership.paystack.init' AND at > ? AND at >= ? AND meta LIKE ? LIMIT 1",
            [(string)$a['at'], $recent, '%"invoiceId":"' . $iid . '"%'])) { unset($seen[$iid]); continue; }
        $mem = db_row('SELECT * FROM members WHERE memberId = ? LIMIT 1', [(string)$inv['memberId']]);
        // A member who has left is not chased by an automatic email; the desk decides.
        if (!$mem || in_array((string)($mem['status'] ?? ''), ['inactive', 'suspended', 'deactivated', 'left', 'archived'], true)) continue;
        $email = membership_contact($mem);
        if ($email === '') continue;
        $terms = membership_fee_terms();
        $adv = paystack_fail_advice((string)($m['kind'] ?? paystack_fail_kind((string)($m['reason'] ?? ''))), $inv, $terms);
        $first = explode(' ', trim((string)$mem['fullName']))[0] ?: 'your child';
        $body = '<ul>' . implode('', array_map(static fn($t) => '<li>' . esc_html($t) . '</li>', $adv['steps'])) . '</ul>';
        if (!empty($terms['bank'])) $body .= '<p><b>NGG’s account</b><br>' . esc_html($terms['bank']['bankName']) . ' · ' . esc_html($terms['bank']['accountNumber']) . ' · ' . esc_html($terms['bank']['accountName']) . '<br>Narration: ' . esc_html($iid) . '</p>';
        $body .= '<p>If your bank took the money anyway, it returns it, usually within 24 hours.</p>';
        $ok = @send_mail($email, 'Your payment for ' . $first . ' didn’t go through', email_template([
            'title' => 'Your payment didn’t go through',
            'intro' => $adv['why'] . ' ' . fees_money_text((int)$inv['total']) . ' is still to pay on invoice ' . $iid . '.',
            'bodyHtml' => $body,
            'ctaLabel' => 'Try again', 'ctaUrl' => membership_pay_url($inv),
            'footNote' => 'One reminder only. Ignore it if you have paid another way since.',
        ]));
        // Claimed whether or not the mail went: a broken mailer must not turn one reminder into one a run.
        audit('membership.paystack.rescue', 'system', (string)$inv['memberId'], ['invoiceId' => $iid, 'kind' => $adv['kind'], 'sent' => (bool)$ok, 'to' => mask_email($email)]);
        if ($ok) $sent++;
    }
    return $sent;
}

/* ── The sweep: a payment nobody came back for ───────────────────────────── */

const PAYSTACK_SWEEP_HOURS = 48;   // a checkout older than this was abandoned, not settling
const PAYSTACK_SWEEP_MAX = 40;     // Paystack verify calls in one run (net time is not ours)
const PAYSTACK_SWEEP_MIN_AGE = 120; // seconds: leave a live return trip to the family's own page
/* Guards. The sweep runs inside a visitor's request or the outside scheduler's 50-second run, and every
   call it makes is up to 15 seconds of somebody else's server. */
const PAYSTACK_SWEEP_BUDGET = 20;   // seconds one run may spend, settling and emailing together
const PAYSTACK_SWEEP_BREAKER = 3;   // unanswered calls in a row: Paystack is down, stop asking this run
const PAYSTACK_RESCUE_MAX = 20;     // follow-up emails in one run
const PAYSTACK_KEY_ALERT_HOURS = 24; // "Paystack refuses our key" told to fees staff at most this often

/**
 * What the last Paystack call came back as: `answered` (Paystack replied — yes, no or "not found"),
 * `unanswered` (network, timeout, a reply that was not Paystack's JSON) or `bad_key` (Paystack refused
 * the secret key itself). The difference matters: "not found" is an answer about ONE payment, while
 * no answer or a refused key is about ALL of them, and asking forty more times only makes it slower.
 */
function paystack_answer_kind(?array $r): string {
    if (!is_array($r)) return 'unanswered';
    if (in_array((string)($r['error'] ?? ''), ['network', 'bad_response', 'no_curl'], true)) return 'unanswered';
    if (empty($r['status']) && preg_match('/invalid key|secret key|authori[sz]ation/i', (string)($r['message'] ?? ''))) return 'bad_key';
    return 'answered';
}

/**
 * Paystack refuses NGG's secret key: no payment can start or be confirmed — not by the page, not by the
 * webhook (which is signed with the same key), not by this sweep. It used to fail one family at a time
 * with nothing to say why. Recorded, and the staff who hold `fees` are told, once a day at most.
 */
function paystack_key_alarm(string $message): void {
    $since = gmdate('Y-m-d\TH:i:s\Z', time() - PAYSTACK_KEY_ALERT_HOURS * 3600);
    if (db_row("SELECT id FROM audit_log WHERE event = 'paystack.key.refused' AND at >= ? LIMIT 1", [$since])) return;
    audit('paystack.key.refused', 'system', '', ['message' => mb_substr($message, 0, 160)]);
    membership_bank_notify('Paystack is refusing NGG’s key',
        'Paystack answered "' . mb_substr($message, 0, 120) . '". Until the Paystack secret key in the site’s configuration is corrected, '
        . 'no online payment can start or be confirmed, and payments already made will not show. Families can still pay by bank transfer. '
        . 'NGG checks again every ten minutes and settles waiting payments as soon as the key works.');
}

/**
 * Ask Paystack again about every recent checkout that has not settled: joining, balance, instalment and
 * advance invoices, shop orders and donations.
 *
 * A Paystack payment settled in exactly two ways: the family's browser coming back to the page, or the
 * webhook. A family who paid by transfer or in a banking app and closed the tab, on a day the webhook was
 * refused (a key changed, the dashboard pointing at an old address, the host down for a minute), had paid
 * and stayed unpaid for good, with nothing on any screen to say so. This is the third way, from the
 * scheduler, settling through the SAME verify functions — so the amount, currency and reference checks
 * are the ones every other path applies, and a payment can be settled only once whoever gets there first.
 * Newest first, PAYSTACK_SWEEP_MAX calls a run; one audit event per run that settled anything.
 */
function paystack_sweep(): array {
    if (paystack_secret() === '') return ['ok' => true, 'checked' => 0, 'settled' => 0, 'rescued' => 0];
    $from = gmdate('Y-m-d\TH:i:s\Z', time() - PAYSTACK_SWEEP_HOURS * 3600);
    $to = gmdate('Y-m-d\TH:i:s\Z', time() - PAYSTACK_SWEEP_MIN_AGE);
    $todo = [];
    /* Every invoice checkout, not only each invoice's latest: a family who opened Paystack twice and paid
       in the first tab has paid. The references are in the start-of-checkout audit rows. */
    foreach (db_all("SELECT meta FROM audit_log WHERE event = 'membership.paystack.init' AND at >= ? AND at <= ? ORDER BY id DESC LIMIT 400", [$from, $to]) as $a) {
        $m = json_decode((string)$a['meta'], true);
        $ref = (string)($m['reference'] ?? ''); $iid = (string)($m['invoiceId'] ?? '');
        if ($ref === '' || $iid === '' || isset($todo[$ref])) continue;
        $inv = membership_invoice_by('invoiceId', $iid);
        if ($inv && (string)$inv['status'] === 'open') $todo[$ref] = 'membership';
    }
    if (function_exists('shop_paystack_verify'))
        foreach (db_all("SELECT paystackRef FROM shop_orders WHERE status = 'pending' AND paystackRef <> '' AND createdAt >= ? AND createdAt <= ? ORDER BY id DESC LIMIT 200", [$from, $to]) as $o)
            $todo[(string)$o['paystackRef']] = 'shop';
    foreach (db_all("SELECT reference FROM donations WHERE status = 'pending' AND createdAt >= ? AND createdAt <= ? ORDER BY id DESC LIMIT 200", [$from, $to]) as $d)
        $todo[(string)$d['reference']] = 'donation';

    $t0 = microtime(true);
    $checked = 0; $settled = []; $silent = 0; $stopped = '';
    foreach ($todo as $ref => $kind) {
        if ($checked >= PAYSTACK_SWEEP_MAX) break;
        if (microtime(true) - $t0 >= PAYSTACK_SWEEP_BUDGET) { $stopped = 'budget'; break; }
        $checked++;
        $GLOBALS['__paystack_last'] = null;
        try {
            $v = match ($kind) { 'membership' => membership_paystack_verify($ref), 'shop' => shop_paystack_verify($ref), default => donation_verify($ref) };
        } catch (Throwable $e) { $v = []; }
        // A reference rejected by our own format check never reached Paystack: no answer to judge.
        $ans = array_key_exists('__paystack_last', $GLOBALS) && $GLOBALS['__paystack_last'] !== null ? paystack_answer_kind($GLOBALS['__paystack_last']) : 'answered';
        if ($ans === 'bad_key') { paystack_key_alarm((string)($GLOBALS['__paystack_last']['message'] ?? '')); $stopped = 'bad_key'; break; }
        $silent = $ans === 'unanswered' ? $silent + 1 : 0;
        if ($silent >= PAYSTACK_SWEEP_BREAKER) {
            $stopped = 'unreachable';
            if (!db_row("SELECT id FROM audit_log WHERE event = 'paystack.sweep.unreachable' AND at >= ? LIMIT 1", [gmdate('Y-m-d\TH:i:s\Z', time() - 3600)]))
                audit('paystack.sweep.unreachable', 'system', '', ['checked' => $checked]);
            break;
        }
        if (!empty($v['ok']) && (string)($v['status'] ?? '') === 'paid' && empty($v['already'])) $settled[] = $kind . ':' . $ref;
    }
    if ($settled) audit('paystack.sweep.settled', 'system', '', ['count' => count($settled), 'references' => $settled, 'checked' => $checked]);
    // No follow-up email while Paystack itself is failing: the family's retry would fail for OUR reason.
    $rescued = $stopped === '' || $stopped === 'budget' ? paystack_rescue_failed(max(0.0, PAYSTACK_SWEEP_BUDGET - (microtime(true) - $t0))) : 0;
    return ['ok' => true, 'checked' => $checked, 'settled' => count($settled), 'more' => count($todo) > $checked, 'rescued' => $rescued, 'stopped' => $stopped];
}

/* ── Staff ───────────────────────────────────────────────────────────────── */

/** Where evidence is kept: api/storage, which no URL reaches. */
function membership_evidence_dir(): string {
    $dir = __DIR__ . '/../../storage/payment-evidence';
    if (!is_dir($dir)) @mkdir($dir, 0775, true);
    return $dir;
}

/** A staff row's display name, for the screens. */
function membership_staff_name(string $id): string {
    if ($id === '' || $id === 'paystack') return $id === 'paystack' ? 'Paystack' : '';
    $r = db_row('SELECT fullName FROM members WHERE memberId = ? LIMIT 1', [$id]);
    return $r ? (string)$r['fullName'] : $id;
}

function membership_invoice_row(array $inv, array $members, array $pending, string $me = ''): array {
    $m = $members[(string)$inv['memberId']] ?? [];
    $op = $pending[(string)$inv['invoiceId']] ?? null;
    /* The verifier types the reference and amount from the STATEMENT; shown the
       recorded reference first, a verifier could copy it instead of checking.
       Only the person who recorded a waiting claim sees its reference. */
    $hideRef = $op && (string)$op['status'] === 'pending' && (string)$op['recordedBy'] !== $me;
    $prior = $op ? (int)(db_row("SELECT COUNT(*) c FROM offline_payments WHERE referenceKey = ? AND status = 'rejected' AND paymentId <> ?", [(string)$op['referenceKey'], (string)$op['paymentId']])['c'] ?? 0) : 0;
    return [
        'invoiceId' => (string)$inv['invoiceId'], 'memberId' => (string)$inv['memberId'],
        'name' => (string)($m['fullName'] ?? ''), 'displayId' => (string)($m['displayId'] ?? ''), 'centre' => (string)($m['centre'] ?? ''),
        'total' => (int)$inv['total'], 'status' => (string)$inv['status'], 'startDate' => (string)$inv['startDate'],
        'purpose' => (string)($inv['purpose'] ?? 'joining'),
        'items' => membership_items($inv), 'createdAt' => (string)$inv['createdAt'], 'sentTo' => $inv['sentTo'] ? mask_email((string)$inv['sentTo']) : '', 'sentAt' => (string)$inv['sentAt'],
        'paidVia' => (string)$inv['paidVia'], 'paidAt' => (string)$inv['paidAt'], 'receiptNo' => (string)$inv['receiptNo'],
        'receiptUrl' => (string)$inv['status'] === 'paid' ? membership_receipt_url($inv) : '', 'payUrl' => (string)$inv['status'] === 'open' ? membership_pay_url($inv) : '',
        'invoiceUrl' => doc_view_url(doc_for_invoice($inv)),
        'offline' => $op ? [
            'paymentId' => (string)$op['paymentId'], 'status' => (string)$op['status'], 'amount' => (int)$op['amount'], 'method' => (string)$op['method'],
            'methodLabel' => MPAY_METHODS[(string)$op['method']] ?? '', 'payerName' => (string)$op['payerName'], 'bankName' => (string)$op['bankName'],
            'reference' => $hideRef ? '' : (string)$op['reference'], 'referenceHidden' => $hideRef, 'priorRejections' => $prior, 'paidOn' => (string)$op['paidOn'], 'note' => (string)$op['note'], 'evidenceType' => (string)$op['evidenceType'],
            'recordedBy' => (string)$op['recordedBy'], 'recordedByName' => membership_staff_name((string)$op['recordedBy']), 'recordedAt' => (string)$op['recordedAt'],
            'verifiedBy' => (string)$op['verifiedBy'], 'verifiedByName' => membership_staff_name((string)$op['verifiedBy']), 'verifiedAt' => (string)$op['verifiedAt'],
            'rejectReason' => (string)$op['rejectReason'],
        ] : null,
    ];
}

/** admin.membership.invoices — every joining invoice, newest first, scoped to the operator's centres. */
function admin_membership_invoices(array $p): array {
    $g = admin_cap_gate($p, 'fees'); if (!$g['ok']) return $g;
    $status = (string)($p['status'] ?? '');
    /* Scope is applied IN the query, above the row cap — a filter applied to
       the drawn rows filters the page (CLAUDE.md §6) — and the counts are the
       operator's own centres', not the organisation's. */
    $scope = admin_centre_names_in_scope($g['requester']);
    $conds = []; $args = [];
    if ($scope !== null) {
        if (!$scope) return ['ok' => true, 'invoices' => [], 'counts' => [], 'terms' => membership_fee_terms(), 'bank' => membership_pay_settings(), 'methods' => MPAY_METHODS, 'me' => (string)$g['requester']['memberId'], 'evidenceMax' => MPAY_EVIDENCE_MAX];
        $conds[] = 'memberId IN (SELECT memberId FROM members WHERE centre IN (' . implode(',', array_fill(0, count($scope), '?')) . '))';
        $args = array_merge($args, $scope);
    }
    $scopeSql = $conds ? ' AND ' . implode(' AND ', $conds) : '';
    $scopeArgs = $args;
    if (in_array($status, ['open', 'paid', 'void'], true)) { $conds[] = 'status = ?'; $args[] = $status; }
    elseif ($status === 'pending') $conds[] = "status = 'open' AND invoiceId IN (SELECT invoiceId FROM offline_payments WHERE status = 'pending')";
    $where = $conds ? 'WHERE ' . implode(' AND ', $conds) : '';
    $rows = db_all("SELECT * FROM membership_invoices $where ORDER BY id DESC LIMIT " . MPAY_LIST_MAX, $args);
    $ids = array_values(array_unique(array_map(static fn($r) => (string)$r['memberId'], $rows)));
    $members = [];
    if ($ids) foreach (db_all('SELECT memberId, fullName, displayId, centre FROM members WHERE memberId IN (' . implode(',', array_fill(0, count($ids), '?')) . ')', $ids) as $m) $members[(string)$m['memberId']] = $m;
    $inv = array_values(array_unique(array_map(static fn($r) => (string)$r['invoiceId'], $rows)));
    $pending = [];
    // The latest claim per invoice: pending first, else the newest (so a rejection is visible).
    if ($inv) foreach (db_all('SELECT * FROM offline_payments WHERE invoiceId IN (' . implode(',', array_fill(0, count($inv), '?')) . ') ORDER BY id', $inv) as $op) {
        $k = (string)$op['invoiceId'];
        if (!isset($pending[$k]) || (string)$pending[$k]['status'] !== 'pending') $pending[$k] = $op;
    }
    $me = (string)$g['requester']['memberId'];
    $out = array_map(static fn($r) => membership_invoice_row($r, $members, $pending, $me), $rows);
    /* Failed online attempts on the open invoices drawn, in ONE query (never one per row): the latest
       reason and how many, so the desk can answer "I tried to pay and it failed". */
    $openIds = array_flip(array_map(static fn($r) => (string)$r['invoiceId'], array_filter($rows, static fn($r) => (string)$r['status'] === 'open')));
    if ($openIds && $ids) {
        $failed = [];
        foreach (db_all("SELECT at, meta FROM audit_log WHERE event = 'membership.paystack.failed' AND subject IN (" . implode(',', array_fill(0, count($ids), '?')) . ') ORDER BY id', $ids) as $a) {
            $m = json_decode((string)$a['meta'], true); $k = (string)($m['invoiceId'] ?? '');
            if (!isset($openIds[$k])) continue;
            $kind = (string)($m['kind'] ?? paystack_fail_kind((string)($m['reason'] ?? '')));
            $failed[$k] = ['at' => (string)$a['at'], 'reason' => (string)($m['reason'] ?? ''), 'reference' => (string)($m['reference'] ?? ''),
                'kind' => $kind, 'label' => PAYSTACK_FAIL_KINDS[$kind][0] ?? 'Failed', 'count' => ($failed[$k]['count'] ?? 0) + 1, 'emailed' => ''];
        }
        // Whether the family has had the one follow-up email (paystack_rescue_failed), in the same single pass.
        if ($failed) foreach (db_all("SELECT at, meta FROM audit_log WHERE event = 'membership.paystack.rescue' AND subject IN (" . implode(',', array_fill(0, count($ids), '?')) . ')', $ids) as $a) {
            $k = (string)(json_decode((string)$a['meta'], true)['invoiceId'] ?? '');
            if (isset($failed[$k])) $failed[$k]['emailed'] = (string)$a['at'];
        }
        foreach ($out as &$o) $o['onlineFailed'] = $failed[$o['invoiceId']] ?? null; unset($o);
    }
    /* Money that arrived and could not be applied (a Paystack payment for an
       invoice since voided or paid another way, or an amount that does not
       match) — never silently dropped. In scope only. */
    $alerts = [];
    unapplied_backfill();
    foreach (db_all("SELECT * FROM unapplied_payments WHERE status = 'open' ORDER BY id DESC LIMIT 200") as $a) {
        if ($scope !== null && !admin_centre_allowed($g['requester'], (string)(db_row('SELECT centre FROM members WHERE memberId = ? LIMIT 1', [(string)$a['memberId']])['centre'] ?? ''))) continue;
        $alerts[] = ['id' => (int)$a['id'], 'kind' => (string)$a['cause'], 'memberId' => (string)$a['memberId'], 'at' => (string)$a['createdAt'],
            'invoiceId' => (string)$a['invoiceId'], 'reference' => (string)$a['reference'], 'amount' => (int)$a['amount'],
            'fullName' => (string)(db_row('SELECT fullName FROM members WHERE memberId = ? LIMIT 1', [(string)$a['memberId']])['fullName'] ?? '')];
    }
    $counts = [];
    foreach (db_all('SELECT status, COUNT(*) c FROM membership_invoices WHERE 1 = 1' . $scopeSql . ' GROUP BY status', $scopeArgs) as $c) $counts[(string)$c['status']] = (int)$c['c'];
    $counts['pending'] = (int)(db_row("SELECT COUNT(*) c FROM offline_payments WHERE status = 'pending' AND invoiceId IN (SELECT invoiceId FROM membership_invoices WHERE 1 = 1" . $scopeSql . ')', $scopeArgs)['c'] ?? 0);
    $pb = membership_bank_pending();
    return ['ok' => true, 'invoices' => $out, 'counts' => $counts, 'terms' => membership_fee_terms(), 'bank' => membership_pay_settings(),
            'bankPending' => $pb ? ['bank' => $pb['bank'], 'by' => (string)$pb['by'], 'byName' => membership_staff_name((string)$pb['by']), 'at' => (string)$pb['at']] : null,
            'alerts' => $alerts, 'methods' => MPAY_METHODS, 'me' => $me, 'evidenceMax' => MPAY_EVIDENCE_MAX];
}

function membership_invoice_for_staff(array $g, string $invoiceId): array {
    $inv = membership_invoice_by('invoiceId', $invoiceId);
    if (!$inv) return ['ok' => false, 'error' => 'not_found'];
    $sg = fees_scope_gate($g['requester'], (string)$inv['memberId']); if (!$sg['ok']) return $sg;
    return ['ok' => true, 'invoice' => $inv];
}

/** admin.membership.invoice.create — the joining invoice for a member already on the roll (or a new start date). */
function admin_membership_invoice_create(array $p): array {
    $g = admin_cap_gate($p, 'fees'); if (!$g['ok']) return $g;
    $id = trim((string)($p['memberId'] ?? ''));
    $sg = fees_scope_gate($g['requester'], $id); if (!$sg['ok']) return $sg;
    $m = db_row('SELECT * FROM members WHERE memberId = ? LIMIT 1', [$id]);
    if (!$m) return ['ok' => false, 'error' => 'not_found'];
    $start = trim((string)($p['startDate'] ?? ''));
    if ($start !== '' && !membership_start_ok($start)) return ['ok' => false, 'error' => 'bad_start', 'detail' => 'The start date must be a real date within a month before or three months after today.'];
    $r = membership_invoice_create($m, (string)$g['requester']['memberId'], 0, $start);
    if (empty($r['ok'])) return $r;
    if (!empty($r['free'])) {   // nothing to pay: no link to send; the place may be complete now
        $c = function_exists('ngg_confirm_if_ready') ? ngg_confirm_if_ready($id) : null;
        return ['ok' => true, 'invoiceId' => (string)$r['invoice']['invoiceId'], 'existed' => false, 'sent' => null, 'free' => true, 'confirmed' => !empty($c['confirmed'])];
    }
    $sent = !empty($r['existed']) || empty($p['send']) ? null : membership_invoice_send($r['invoice'], $m);
    return ['ok' => true, 'invoiceId' => (string)$r['invoice']['invoiceId'], 'existed' => !empty($r['existed']), 'sent' => $sent];
}
function membership_start_ok(string $d): bool {
    if (!preg_match('/^(\d{4})-(\d{2})-(\d{2})$/', $d, $x) || !checkdate((int)$x[2], (int)$x[3], (int)$x[1])) return false;
    $t = strtotime($d . ' UTC'); $now = time();
    return $t >= $now - 32 * 86400 && $t <= $now + 92 * 86400;
}

/** admin.membership.invoice.resend — email the link again (only while unpaid and with no claim pending). */
function admin_membership_invoice_resend(array $p): array {
    $g = admin_cap_gate($p, 'fees'); if (!$g['ok']) return $g;
    $r = membership_invoice_for_staff($g, (string)($p['invoiceId'] ?? '')); if (empty($r['ok'])) return $r;
    $inv = $r['invoice'];
    if (db_row("SELECT id FROM offline_payments WHERE invoiceId = ? AND status = 'pending' LIMIT 1", [(string)$inv['invoiceId']])) return ['ok' => false, 'error' => 'offline_pending', 'detail' => 'An offline payment is waiting to be verified. Verify or reject it first; the family must not be asked to pay twice.'];
    $s = membership_invoice_send($inv);
    audit('membership.invoice.resend', (string)$g['requester']['memberId'], (string)$inv['memberId'], ['invoiceId' => $inv['invoiceId'], 'ok' => !empty($s['ok'])], (string)($p['ip'] ?? ''));
    return $s;
}

/** admin.membership.invoice.void — cancel an unpaid invoice, with a reason. */
function admin_membership_invoice_void(array $p): array {
    $g = admin_cap_gate($p, 'fees'); if (!$g['ok']) return $g;
    $r = membership_invoice_for_staff($g, (string)($p['invoiceId'] ?? '')); if (empty($r['ok'])) return $r;
    $inv = $r['invoice'];
    if ((string)$inv['status'] !== 'open') return ['ok' => false, 'error' => 'not_open'];
    $reason = trim((string)($p['reason'] ?? ''));
    if (mb_strlen($reason) < MPAY_REASON_MIN) return ['ok' => false, 'error' => 'reason_required', 'detail' => 'Say why, in at least ' . MPAY_REASON_MIN . ' characters.'];
    if (db_row("SELECT id FROM offline_payments WHERE invoiceId = ? AND status = 'pending' LIMIT 1", [(string)$inv['invoiceId']])) return ['ok' => false, 'error' => 'offline_pending'];
    db_update('membership_invoices', ['status' => 'void', 'voidReason' => mb_substr($reason, 0, 250)], ['id' => $inv['id']]);
    audit('membership.invoice.void', (string)$g['requester']['memberId'], (string)$inv['memberId'], ['invoiceId' => $inv['invoiceId'], 'reason' => $reason], (string)($p['ip'] ?? ''));
    return ['ok' => true];
}

/* ── The account families pay into ────────────────────────────────────────

   Whoever can change it can send every family's money to themselves, so one
   person cannot. Changing it takes the Fees AND Settings permissions, across
   the whole organisation (no centre scope), and is a PROPOSAL until a second
   such person confirms it by retyping the new account number. Every holder
   of the Fees permission is told, so a change nobody expected is seen the day
   it is made. Setting the details the first time, when there is no account to
   divert from, is one step. */

/** Who may propose or confirm a change of account: fees + settings, unscoped. */
function membership_bank_gate(array $p): array {
    $g = admin_cap_gate($p, 'fees'); if (!$g['ok']) return $g;
    if (!in_array('settings', member_effective_caps($g['requester']), true)) return ['ok' => false, 'error' => 'forbidden', 'detail' => 'Changing the bank account takes the Settings permission as well as Fees.'];
    if (admin_centre_names_in_scope($g['requester']) !== null) return ['ok' => false, 'error' => 'out_of_scope', 'detail' => 'The account is the whole organisation’s; a centre-scoped account cannot change it.'];
    return $g;
}
function membership_bank_pending(): ?array {
    $s = setting_get('membership_pay_pending');
    return is_array($s) && !empty($s['bank']['accountNumber']) ? $s : null;
}
/** Tell everybody who holds Fees that the account changed (or that a change is waiting). */
function membership_bank_notify(string $subject, string $body, string $except = ''): int {
    $n = 0;
    foreach (db_all("SELECT memberId, fullName, email, role, capsExtra FROM members WHERE status = 'active' AND email <> '' LIMIT 500") as $m) {
        if ((string)$m['memberId'] === $except || !in_array('fees', member_effective_caps($m), true)) continue;
        if (function_exists('send_mail') && send_mail((string)$m['email'], $subject, email_template(['title' => $subject, 'intro' => $body]))) $n++;
    }
    return $n;
}

/** admin.membership.bank.set — propose new transfer details (or set them the first time). */
function admin_membership_bank_set(array $p): array {
    $g = membership_bank_gate($p); if (!$g['ok']) return $g;
    $by = (string)$g['requester']['memberId'];
    $d = is_array($p['bank'] ?? null) ? $p['bank'] : [];
    $num = preg_replace('/\D+/', '', (string)($d['accountNumber'] ?? ''));
    if (strlen($num) !== 10) return ['ok' => false, 'error' => 'bad_account_number', 'detail' => 'A Nigerian account number (NUBAN) is 10 digits.'];
    $clean = ['bankName' => mb_substr(trim((string)($d['bankName'] ?? '')), 0, 80), 'accountName' => mb_substr(trim((string)($d['accountName'] ?? '')), 0, 120), 'accountNumber' => $num];
    if (mb_strlen($clean['bankName']) < 2 || mb_strlen($clean['accountName']) < 3) return ['ok' => false, 'error' => 'bank_required', 'detail' => 'The bank and the account name.'];
    $cur = membership_pay_settings();
    if ($cur['accountNumber'] === '') {
        setting_set('membership_pay', $clean, $by);
        audit('membership.bank.set', $by, '', $clean + ['first' => true], (string)($p['ip'] ?? ''));
        membership_bank_notify('NGG payments: bank details set', 'The account printed on joining invoices is now ' . $clean['bankName'] . ' · ' . $clean['accountName'] . ' · ' . $clean['accountNumber'] . ', set by ' . membership_staff_name($by) . '.', $by);
        if (function_exists('cache_invalidate')) cache_invalidate('catalogue');
        return ['ok' => true, 'applied' => true, 'bank' => membership_pay_settings()];
    }
    if ($clean === $cur) return ['ok' => true, 'unchanged' => true, 'bank' => $cur];
    setting_set('membership_pay_pending', ['bank' => $clean, 'by' => $by, 'at' => now_iso()], $by);
    audit('membership.bank.proposed', $by, '', $clean + ['from' => $cur['accountNumber']], (string)($p['ip'] ?? ''));
    membership_bank_notify('NGG payments: a change of bank account is waiting', membership_staff_name($by) . ' asked to change the account on joining invoices from ' . $cur['accountNumber'] . ' to ' . $clean['bankName'] . ' · ' . $clean['accountName'] . ' · ' . $clean['accountNumber'] . '. It takes effect only when another member of staff with the Fees and Settings permissions confirms it in Control Room → Money → Membership payments. If you did not expect this, cancel it there.', $by);
    return ['ok' => true, 'applied' => false, 'pending' => membership_bank_pending(), 'bank' => $cur];
}

/** admin.membership.bank.confirm — a second person retypes the new account number, and it applies. */
function admin_membership_bank_confirm(array $p): array {
    $g = membership_bank_gate($p); if (!$g['ok']) return $g;
    $by = (string)$g['requester']['memberId'];
    $pend = membership_bank_pending();
    if (!$pend) return ['ok' => false, 'error' => 'nothing_pending'];
    if ($by === (string)$pend['by']) return ['ok' => false, 'error' => 'needs_second_person', 'detail' => 'You proposed this change. Another member of staff with the Fees and Settings permissions must confirm it.'];
    if (preg_replace('/\D+/', '', (string)($p['confirmAccountNumber'] ?? '')) !== (string)$pend['bank']['accountNumber']) {
        audit('membership.bank.confirm_mismatch', $by, '', [], (string)($p['ip'] ?? ''));
        return ['ok' => false, 'error' => 'account_mismatch', 'detail' => 'The account number you typed is not the one proposed. Check it with the bank’s own letter or statement.'];
    }
    $from = membership_pay_settings();
    setting_set('membership_pay', $pend['bank'], $by);
    setting_set('membership_pay_pending', [], $by);
    audit('membership.bank.set', $by, '', $pend['bank'] + ['proposedBy' => $pend['by'], 'from' => $from['accountNumber']], (string)($p['ip'] ?? ''));
    membership_bank_notify('NGG payments: the bank account changed', 'Joining invoices now show ' . $pend['bank']['bankName'] . ' · ' . $pend['bank']['accountName'] . ' · ' . $pend['bank']['accountNumber'] . ' (was ' . $from['accountNumber'] . '). Proposed by ' . membership_staff_name((string)$pend['by']) . ', confirmed by ' . membership_staff_name($by) . '.');
    if (function_exists('cache_invalidate')) cache_invalidate('catalogue');
    return ['ok' => true, 'applied' => true, 'bank' => membership_pay_settings()];
}

/** admin.membership.bank.cancel — withdraw a proposed change (anyone who may make one). */
function admin_membership_bank_cancel(array $p): array {
    $g = membership_bank_gate($p); if (!$g['ok']) return $g;
    $pend = membership_bank_pending();
    if (!$pend) return ['ok' => true, 'unchanged' => true];
    setting_set('membership_pay_pending', [], (string)$g['requester']['memberId']);
    audit('membership.bank.cancelled', (string)$g['requester']['memberId'], '', ['proposedBy' => $pend['by'], 'accountNumber' => $pend['bank']['accountNumber']], (string)($p['ip'] ?? ''));
    return ['ok' => true];
}

/** A reference as it is compared: upper case, letters and digits only. */
function membership_ref_key(string $ref): string { return strtoupper(preg_replace('/[^A-Za-z0-9]+/', '', $ref)); }

/** Decode and check an evidence file: a real image or PDF, within the size bound. */
function membership_evidence_decode(string $dataUrl): array {
    if (!preg_match('#^data:([a-z]+/[a-z.+-]+);base64,(.+)$#s', $dataUrl, $mm)) return ['ok' => false, 'error' => 'evidence_required'];
    $bytes = base64_decode($mm[2], true);
    if ($bytes === false || $bytes === '') return ['ok' => false, 'error' => 'evidence_unreadable'];
    if (strlen($bytes) > MPAY_EVIDENCE_MAX) return ['ok' => false, 'error' => 'evidence_too_large', 'detail' => 'At most ' . (MPAY_EVIDENCE_MAX >> 20) . ' MB.'];
    // The bytes decide the type, not the label the browser put on them.
    $type = '';
    if (strncmp($bytes, "\xFF\xD8\xFF", 3) === 0) $type = 'image/jpeg';
    elseif (strncmp($bytes, "\x89PNG\r\n\x1A\n", 8) === 0) $type = 'image/png';
    elseif (strncmp($bytes, 'RIFF', 4) === 0 && substr($bytes, 8, 4) === 'WEBP') $type = 'image/webp';
    elseif (strncmp($bytes, '%PDF-', 5) === 0) $type = 'application/pdf';
    if ($type === '') return ['ok' => false, 'error' => 'evidence_type', 'detail' => 'A photo (JPG, PNG, WebP) or a PDF of the slip, receipt or bank alert.'];
    if ($type !== 'application/pdf') {
        $info = @getimagesizefromstring($bytes);
        if (!$info || $info[0] < 200 || $info[1] < 200) return ['ok' => false, 'error' => 'evidence_too_small', 'detail' => 'The picture is too small to read. Photograph the whole slip.'];
    }
    return ['ok' => true, 'bytes' => $bytes, 'type' => $type, 'sha' => hash('sha256', $bytes)];
}

/**
 * admin.membership.offline.record — record an offline payment, with evidence,
 * as a claim awaiting a second person's check.
 */
function admin_membership_offline_record(array $p): array {
    $g = admin_cap_gate($p, 'fees'); if (!$g['ok']) return $g;
    $by = (string)$g['requester']['memberId'];
    $r = membership_invoice_for_staff($g, (string)($p['invoiceId'] ?? '')); if (empty($r['ok'])) return $r;
    $inv = $r['invoice'];
    if ((string)$inv['status'] !== 'open') return ['ok' => false, 'error' => 'not_open', 'detail' => 'This invoice is ' . $inv['status'] . '.'];
    if ($by === (string)$inv['memberId']) return ['ok' => false, 'error' => 'own_account'];
    if (db_row("SELECT id FROM offline_payments WHERE invoiceId = ? AND status = 'pending' LIMIT 1", [(string)$inv['invoiceId']])) return ['ok' => false, 'error' => 'offline_pending', 'detail' => 'A payment for this invoice is already waiting to be verified.'];

    // Validate the whole claim before anything is written.
    $method = (string)($p['method'] ?? '');
    if (!isset(MPAY_METHODS[$method])) return ['ok' => false, 'error' => 'bad_method'];
    $amount = fees_money($p['amount'] ?? null, 0);
    if ($amount !== (int)$inv['total']) return ['ok' => false, 'error' => 'amount_mismatch', 'detail' => 'The invoice is ' . fees_money_text((int)$inv['total']) . '. Record the payment only when that amount has been paid in full.'];
    $payer = trim((string)($p['payerName'] ?? ''));
    if (mb_strlen($payer) < 3 || mb_strlen($payer) > 160) return ['ok' => false, 'error' => 'payer_required', 'detail' => 'The name on the slip or the receipt.'];
    $bank = mb_substr(trim((string)($p['bankName'] ?? '')), 0, 120);
    if ($method !== 'cash' && mb_strlen($bank) < 2) return ['ok' => false, 'error' => 'bank_required', 'detail' => 'Which bank the money went through.'];
    $reference = mb_substr(trim((string)($p['reference'] ?? '')), 0, 120);
    $refKey = membership_ref_key($reference);
    if (strlen($refKey) < MPAY_REF_MIN) return ['ok' => false, 'error' => 'reference_required', 'detail' => $method === 'cash' ? 'The number on the NGG cash receipt you wrote.' : 'The transaction reference or session ID on the slip or alert.'];
    $paidOn = trim((string)($p['paidOn'] ?? ''));
    if (!preg_match('/^(\d{4})-(\d{2})-(\d{2})$/', $paidOn, $dm) || !checkdate((int)$dm[2], (int)$dm[3], (int)$dm[1])) return ['ok' => false, 'error' => 'bad_date'];
    if ($paidOn > gmdate('Y-m-d', time() + 86400)) return ['ok' => false, 'error' => 'date_in_future'];
    if ($paidOn < gmdate('Y-m-d', (int)strtotime(substr((string)$inv['createdAt'], 0, 10) . ' UTC') - 86400)) return ['ok' => false, 'error' => 'date_before_invoice', 'detail' => 'A payment dated before the invoice existed cannot be for it.'];
    $ev = membership_evidence_decode((string)($p['evidence'] ?? ''));
    if (empty($ev['ok'])) return $ev;

    // Once, ever: the evidence file and the reference.
    if (db_row('SELECT id FROM offline_payments WHERE evidenceSha256 = ? LIMIT 1', [$ev['sha']])) {
        audit('membership.offline.reused_evidence', $by, (string)$inv['memberId'], ['invoiceId' => $inv['invoiceId']], (string)($p['ip'] ?? ''));
        return ['ok' => false, 'error' => 'evidence_reused', 'detail' => 'This exact file has already been used as evidence for a payment.'];
    }
    /* A reference that was REJECTED is not free again: a claim turned down
       because the money never arrived must not come back next week with a new
       photo. It can be recorded again only on purpose (`resubmit`), and the
       verifier then sees how many times it was refused before. */
    $rej = db_row("SELECT paymentId, rejectReason FROM offline_payments WHERE referenceKey = ? AND status = 'rejected' ORDER BY id DESC LIMIT 1", [$refKey]);
    if ($rej && empty($p['resubmit'])) {
        audit('membership.offline.rejected_reference', $by, (string)$inv['memberId'], ['invoiceId' => $inv['invoiceId'], 'reference' => $reference, 'rejected' => $rej['paymentId']], (string)($p['ip'] ?? ''));
        return ['ok' => false, 'error' => 'reference_rejected', 'detail' => 'A payment with the reference ' . $reference . ' was rejected before (' . $rej['paymentId'] . ': ' . $rej['rejectReason'] . '). Record it again only if you are sure, and say why in the note.'];
    }
    if ($rej && mb_strlen(trim((string)($p['note'] ?? ''))) < MPAY_REASON_MIN) return ['ok' => false, 'error' => 'note_required', 'detail' => 'Say in the note why a rejected reference is being recorded again.'];
    $dupe = db_row("SELECT invoiceId FROM offline_payments WHERE referenceKey = ? AND status <> 'rejected' LIMIT 1", [$refKey]);
    if (!$dupe) foreach (db_all("SELECT reference FROM member_ledger WHERE kind = 'payment' AND reference <> ''") as $lr) if (membership_ref_key((string)$lr['reference']) === $refKey) { $dupe = ['invoiceId' => 'the ledger']; break; }
    if ($dupe) {
        audit('membership.offline.reused_reference', $by, (string)$inv['memberId'], ['invoiceId' => $inv['invoiceId'], 'reference' => $reference], (string)($p['ip'] ?? ''));
        return ['ok' => false, 'error' => 'reference_reused', 'detail' => 'The reference ' . $reference . ' is already recorded against ' . $dupe['invoiceId'] . '.'];
    }

    $file = $ev['sha'] . '.' . MPAY_EVIDENCE_TYPES[$ev['type']];
    if (@file_put_contents(membership_evidence_dir() . '/' . $file, $ev['bytes']) === false) return ['ok' => false, 'error' => 'evidence_not_saved'];
    $row = ['paymentId' => 'NGG-OFP-' . strtoupper(rand_hex(5)), 'invoiceId' => (string)$inv['invoiceId'], 'memberId' => (string)$inv['memberId'],
        'amount' => $amount, 'method' => $method, 'payerName' => $payer, 'bankName' => $bank, 'reference' => $reference, 'referenceKey' => $refKey,
        'paidOn' => $paidOn, 'evidenceSha256' => $ev['sha'], 'evidenceFile' => $file, 'evidenceType' => $ev['type'], 'evidenceBytes' => strlen($ev['bytes']),
        'note' => mb_substr(trim((string)($p['note'] ?? '')), 0, 500), 'status' => 'pending', 'recordedBy' => $by, 'recordedAt' => now_iso()];
    db_insert('offline_payments', $row);
    $ack = doc_ack_issue($row);   // the family's acknowledgement: not a receipt, no receipt number (documents.php)
    audit('membership.offline.record', $by, (string)$inv['memberId'], ['invoiceId' => $inv['invoiceId'], 'paymentId' => $row['paymentId'], 'amount' => $amount, 'method' => $method, 'reference' => $reference, 'evidence' => $ev['sha']], (string)($p['ip'] ?? ''));
    return ['ok' => true, 'paymentId' => $row['paymentId'], 'status' => 'pending', 'ackUrl' => doc_view_url($ack)];
}

function membership_offline_for_staff(array $g, string $paymentId): array {
    $op = db_row('SELECT * FROM offline_payments WHERE paymentId = ? LIMIT 1', [$paymentId]);
    if (!$op) return ['ok' => false, 'error' => 'not_found'];
    $sg = fees_scope_gate($g['requester'], (string)$op['memberId']); if (!$sg['ok']) return $sg;
    return ['ok' => true, 'payment' => $op];
}

/**
 * admin.membership.offline.verify — a second person checks the claim against
 * the bank statement or the receipt book, and the invoice is paid.
 */
function admin_membership_offline_verify(array $p): array {
    $g = admin_cap_gate($p, 'fees'); if (!$g['ok']) return $g;
    $by = (string)$g['requester']['memberId'];
    $r = membership_offline_for_staff($g, (string)($p['paymentId'] ?? '')); if (empty($r['ok'])) return $r;
    $op = $r['payment'];
    if ((string)$op['status'] !== 'pending') return ['ok' => false, 'error' => 'not_pending'];
    if ($by === (string)$op['recordedBy']) return ['ok' => false, 'error' => 'needs_second_person', 'detail' => 'You recorded this payment. Another member of staff with the Fees permission must verify it.'];
    if ($by === (string)$op['memberId']) return ['ok' => false, 'error' => 'own_account'];
    if (empty($p['checked'])) return ['ok' => false, 'error' => 'not_checked', 'detail' => 'Confirm that you checked the money arrived (bank statement, alert or the cash book).'];
    if (membership_ref_key((string)($p['confirmReference'] ?? '')) !== (string)$op['referenceKey']) {
        audit('membership.offline.verify_mismatch', $by, (string)$op['memberId'], ['paymentId' => $op['paymentId'], 'field' => 'reference'], (string)($p['ip'] ?? ''));
        return ['ok' => false, 'error' => 'reference_mismatch', 'detail' => 'The reference you typed from the statement does not match the one recorded.'];
    }
    if (fees_money($p['confirmAmount'] ?? null, -1) !== (int)$op['amount']) {
        audit('membership.offline.verify_mismatch', $by, (string)$op['memberId'], ['paymentId' => $op['paymentId'], 'field' => 'amount'], (string)($p['ip'] ?? ''));
        return ['ok' => false, 'error' => 'amount_mismatch', 'detail' => 'The amount you typed does not match the one recorded.'];
    }
    $inv = membership_invoice_by('invoiceId', (string)$op['invoiceId']);
    if (!$inv || (string)$inv['status'] !== 'open') return ['ok' => false, 'error' => 'not_open'];
    /* Claimed, not just set: two staff verifying the same transfer at once both
       passed the `pending` check above. And reverted on ANY failure — settling
       throws when the ledger refuses the post or two receipts collide, and a
       throw used to leave the payment "verified" on an invoice still open, with
       nothing on the account and the guards that stop a second online payment
       no longer looking at it. */
    if (!db_exec("UPDATE offline_payments SET status = 'verified', verifiedBy = ?, verifiedAt = ? WHERE id = ? AND status = 'pending'", [$by, now_iso(), $op['id']]))
        return ['ok' => false, 'error' => 'not_pending'];
    $revert = static fn() => db_update('offline_payments', ['status' => 'pending', 'verifiedBy' => '', 'verifiedAt' => ''], ['id' => $op['id']]);
    try {
        $s = membership_settle((string)$op['invoiceId'], (string)$op['method'], (string)$op['reference'], $by, ['paymentId' => $op['paymentId'], 'recordedBy' => $op['recordedBy']]);
    } catch (Throwable $e) {
        $revert();
        error_log('[membership.offline.verify] ' . $op['paymentId'] . ': ' . $e->getMessage());
        return ['ok' => false, 'error' => 'settle_failed', 'detail' => 'The payment could not be applied to the invoice, so it is still waiting to be verified. Try again.'];
    }
    if (empty($s['ok'])) {
        $revert();
        return $s;
    }
    doc_ack_close((string)$op['paymentId'], 'verified', (string)$s['invoice']['receiptNo']);
    audit('membership.offline.verify', $by, (string)$op['memberId'], ['paymentId' => $op['paymentId'], 'invoiceId' => $op['invoiceId']], (string)($p['ip'] ?? ''));
    $rd = doc_for_receipt($s['invoice']);
    return ['ok' => true, 'receiptNo' => (string)$s['invoice']['receiptNo'], 'receiptUrl' => $rd ? doc_view_url($rd) : membership_receipt_url($s['invoice']), 'receipt' => $s['receipt'] ?? null];
}

/** admin.membership.offline.reject — the claim does not hold up; say why. The invoice stays open. */
function admin_membership_offline_reject(array $p): array {
    $g = admin_cap_gate($p, 'fees'); if (!$g['ok']) return $g;
    $by = (string)$g['requester']['memberId'];
    $r = membership_offline_for_staff($g, (string)($p['paymentId'] ?? '')); if (empty($r['ok'])) return $r;
    $op = $r['payment'];
    if ((string)$op['status'] !== 'pending') return ['ok' => false, 'error' => 'not_pending'];
    $reason = trim((string)($p['reason'] ?? ''));
    if (mb_strlen($reason) < MPAY_REASON_MIN) return ['ok' => false, 'error' => 'reason_required', 'detail' => 'Say why, in at least ' . MPAY_REASON_MIN . ' characters.'];
    db_update('offline_payments', ['status' => 'rejected', 'verifiedBy' => $by, 'verifiedAt' => now_iso(), 'rejectReason' => mb_substr($reason, 0, 500)], ['id' => $op['id']]);
    doc_ack_close((string)$op['paymentId'], 'rejected');
    audit('membership.offline.reject', $by, (string)$op['memberId'], ['paymentId' => $op['paymentId'], 'reason' => $reason], (string)($p['ip'] ?? ''));
    return ['ok' => true];
}

/** The evidence file for a claim, for the admin endpoint to stream. */
function admin_membership_evidence(array $p): array {
    $g = admin_cap_gate($p, 'fees'); if (!$g['ok']) return $g;
    $r = membership_offline_for_staff($g, (string)($p['paymentId'] ?? '')); if (empty($r['ok'])) return $r;
    $op = $r['payment'];
    $path = membership_evidence_dir() . '/' . basename((string)$op['evidenceFile']);
    if (!is_file($path)) return ['ok' => false, 'error' => 'evidence_missing'];
    // The file on disk must still be the file that was recorded.
    if (hash_file('sha256', $path) !== (string)$op['evidenceSha256']) return ['ok' => false, 'error' => 'evidence_altered'];
    audit('membership.offline.evidence_viewed', (string)$g['requester']['memberId'], (string)$op['memberId'], ['paymentId' => $op['paymentId']], (string)($p['ip'] ?? ''));
    return ['ok' => true, 'path' => $path, 'type' => (string)$op['evidenceType']];
}

/* ── Money that arrived and could not be applied ─────────────────────────────
   A Paystack payment for an invoice voided or paid another way meanwhile, or
   for an amount its invoice does not match. It used to live only in the audit
   log — shown as the latest thirty, with no way to say it had been dealt with.
   One row per payment reference (unique), and a person resolves it: applied
   to the family's account, refunded (at Paystack), or dismissed with a reason. */
function unapplied_record(string $reference, string $cause, array $inv, int $amount, string $currency): void {
    try {
        db_insert('unapplied_payments', ['reference' => $reference, 'source' => 'paystack', 'cause' => $cause, 'invoiceId' => (string)$inv['invoiceId'],
            'memberId' => (string)$inv['memberId'], 'amount' => max(0, $amount), 'currency' => strtoupper($currency ?: 'NGN'), 'status' => 'open', 'createdAt' => now_iso()]);
    } catch (\Throwable $e) {
        if (!(function_exists('fees_is_duplicate') && fees_is_duplicate($e))) error_log('[unapplied] ' . $e->getMessage());
    }
}

/** The audit-log rows from before the table existed, brought in once each (the reference is unique). */
function unapplied_backfill(): void {
    if (setting_raw('unapplied_backfilled') !== null) return;
    foreach (db_all("SELECT event, subject, meta, at FROM audit_log WHERE event IN ('membership.paystack.unapplied', 'membership.paystack.mismatch') ORDER BY id") as $a) {
        $meta = json_decode((string)$a['meta'], true) ?: [];
        if ((string)($meta['reference'] ?? '') === '') continue;
        try {
            db_insert('unapplied_payments', ['reference' => (string)$meta['reference'], 'source' => 'paystack',
                'cause' => $a['event'] === 'membership.paystack.mismatch' ? 'mismatch' : 'unapplied', 'invoiceId' => (string)($meta['invoiceId'] ?? ''),
                'memberId' => (string)$a['subject'], 'amount' => (int)round(((int)($meta['amount'] ?? 0)) / 100), 'currency' => strtoupper((string)($meta['currency'] ?? 'NGN')) ?: 'NGN',
                'status' => 'open', 'createdAt' => (string)$a['at']]);
        } catch (\Throwable $e) { /* already there */ }
    }
    setting_set('unapplied_backfilled', gmdate('c'), 'system');
}

/**
 * admin.fees.unapplied.resolve — {id, decision: apply|refund|dismiss, note}.
 * Apply posts the money to the family's account (once: the row's own key);
 * refund records that it was returned at Paystack; dismiss needs a reason.
 */
function admin_unapplied_resolve(array $p): array {
    $g = admin_cap_gate($p, 'fees'); if (!$g['ok']) return $g;
    $row = db_row('SELECT * FROM unapplied_payments WHERE id = ? LIMIT 1', [(int)($p['id'] ?? 0)]);
    if (!$row) return ['ok' => false, 'error' => 'not_found'];
    $m = db_row('SELECT * FROM members WHERE memberId = ? LIMIT 1', [(string)$row['memberId']]);
    if ($m && !admin_centre_allowed($g['requester'], (string)($m['centre'] ?? ''))) return ['ok' => false, 'error' => 'out_of_scope'];
    if ((string)$row['status'] !== 'open') return ['ok' => false, 'error' => 'already_resolved'];
    $action = (string)($p['decision'] ?? '');   // not `action`: the route spends that word on choosing the op
    $note = trim(mb_substr((string)($p['note'] ?? ''), 0, 240));
    $by = (string)($g['requester']['memberId'] ?? '');
    if (!in_array($action, ['apply', 'refund', 'dismiss'], true)) return ['ok' => false, 'error' => 'bad_action'];
    if ($action !== 'apply' && strlen($note) < 3) return ['ok' => false, 'error' => 'reason_required'];
    if ($by !== '' && $by === (string)$row['memberId']) return ['ok' => false, 'error' => 'own_account'];
    $entry = '';
    if ($action === 'apply') {
        if (!$m) return ['ok' => false, 'error' => 'not_found', 'detail' => 'The member this payment was for no longer exists — refund it instead.'];
        $e = fees_post((string)$row['memberId'], 'payment', (int)$row['amount'], ['periodKey' => 'unapplied:' . (int)$row['id'], 'method' => 'paystack',
            'reference' => (string)$row['reference'], 'note' => 'Paystack payment applied by hand' . ($note !== '' ? ' — ' . $note : ''), 'by' => $by]);
        if (!$e) return ['ok' => false, 'error' => 'post_failed'];
        $entry = (string)$e['entryId'];
    }
    db_update('unapplied_payments', ['status' => ['apply' => 'applied', 'refund' => 'refunded', 'dismiss' => 'dismissed'][$action], 'note' => $note,
        'ledgerEntryId' => $entry, 'resolvedAt' => now_iso(), 'resolvedBy' => $by], ['id' => (int)$row['id']]);
    audit('fees.unapplied.' . $action, $by, (string)$row['memberId'], ['reference' => (string)$row['reference'], 'amount' => (int)$row['amount'], 'note' => $note], (string)($p['ip'] ?? ''));
    return ['ok' => true, 'status' => ['apply' => 'applied', 'refund' => 'refunded', 'dismiss' => 'dismissed'][$action], 'entryId' => $entry];
}
