<?php
declare(strict_types=1);

/**
 * Maths Lab — the standard exam's own questions (owner, 18 Dec 2026: "Theory and OBJ. OBJ must really
 * test your knowledge").
 *
 * The WASSCE-format standard exam is two papers, as the real one is:
 *   · Paper 1, objective: 50 questions, A–D. Measured before this file, the Lab's bank had too few
 *     senior-level working questions in geometry, statistics, graphs and number to fill one honestly.
 *     The forms here are 4-option (mlb_waec) multi-step questions written to the syllabus.
 *   · Paper 2, theory: structured questions in parts (mlb_theory), Section A compulsory, Section B chosen.
 *
 * Every question is ORIGINAL — modelled on the KINDS of question the paper asks, never copied from a past
 * paper — with its numbers drawn fresh each time. The Lab's rules hold: the answer and every wrong option
 * are DERIVED from the numbers, every wrong option names the slip that produces it, every question has a
 * worked solution and a hint. Appended after every other form (mlb_maths_forms), so no stored session
 * changes question.
 */
/* ── Small helpers for this file only (prefixed mlb_w_: every top-level PHP function is global) ── */
/** Degrees as LaTeX: $72^\circ$. */
function mlb_w_deg($v): string { return '$' . mlb_n($v) . '^\\circ$'; }
/** Naira, kobo only when there are any: ₦12,500 / ₦11,576.25. */
function mlb_w_naira(float $x): string { $x = round($x, 2); return '₦' . (abs($x - round($x)) < 1e-9 ? mlb_p((int)round($x)) : number_format($x, 2)); }
/** Naira rounded to the whole naira (for a slip whose value is not a round sum). */
/** Money in a working line: grouped, two decimals unless whole. */
function mlb_w_m(float $x): string { $x = round($x, 2); return abs($x - round($x)) < 1e-9 ? number_format($x, 0, '.', '{,}') : number_format($x, 2, '.', '{,}'); }
/** A coordinate in a working line: negatives bracketed. */
function mlb_w_c(int $v): string { return $v < 0 ? '(' . $v . ')' : (string)$v; }
/** Theory with every rounded answer written to its stated accuracy (16.0, not 16). */
function mlb_w_th(string $sec, string $stem, array $parts, string $hint): array {
    foreach ($parts as &$p) { $x = $p[5] ?? []; if ($p[1] === 'num' && ($x['dp'] ?? 0) > 0 && !isset($x['show'])) { $u = $x['unit'] ?? ''; $x['show'] = ($u === '₦' ? '₦' : '') . number_format((float)$p[2], $x['dp']) . ($u === '°' ? '°' : ($u !== '' && $u !== '₦' ? ' ' . $u : '')); $p[5] = $x; } }
    unset($p);
    return mlb_theory($sec, $stem, $parts, $hint);
}
function mlb_w_nr(float $x): string { return '₦' . mlb_p((int)round($x)); }
/** A fraction as an option: $\frac{3}{8}$. */
function mlb_w_fr(int $a, int $b): string { return '$' . mlb_ftex($a, $b) . '$'; }
/** √n simplified: [k, m] with n = k²·m, m square-free. */
function mlb_w_sqrt(int $n): array { $k = 1; for ($i = 2; $i * $i <= $n; $i++) while ($n % ($i * $i) === 0) { $n = intdiv($n, $i * $i); $k *= $i; } return [$k, $n]; }
/** q√r as LaTeX (r already square-free; r = 1 gives the integer). */
function mlb_w_qr(int $q, int $r): string { if ($r === 1) return (string)$q; return ($q === 1 ? '' : ($q === -1 ? '-' : (string)$q)) . '\\sqrt{' . $r . '}'; }
/** √n as LaTeX, simplified. */
function mlb_w_rt(int $n): string { [$k, $m] = mlb_w_sqrt($n); return mlb_w_qr($k, $m); }
/** p + q√r as LaTeX, the positive term first. */
function mlb_w_pq(int $p, int $q, int $r = 3): string {
    if ($q === 0) return (string)$p; if ($p === 0) return mlb_w_qr($q, $r);
    if ($q > 0 && $p < 0) return mlb_w_qr($q, $r) . ' - ' . (-$p);
    return $p . ($q < 0 ? ' - ' : ' + ') . mlb_w_qr(abs($q), $r);
}
/** ax + by = c in lowest terms, x-coefficient positive. */
function mlb_w_line(int $a, int $b, int $c): string {
    $g = mlb_gcd(mlb_gcd($a, $b), $c); $a = intdiv($a, $g); $b = intdiv($b, $g); $c = intdiv($c, $g);
    if ($a < 0 || ($a === 0 && $b < 0)) { $a = -$a; $b = -$b; $c = -$c; }
    $s = ($a !== 0 ? mlb_lterm($a, 'x') : '') . ($b !== 0 ? ($a !== 0 ? mlb_sterm($b, 'y') : mlb_lterm($b, 'y')) : '');
    return '$' . $s . ' = ' . $c . '$';
}
/** Exact sines for the special angles: [num, den, rad] with sin = (num/den)·√rad. */
function mlb_w_sin(int $d): array { return [30 => [1, 2, 1], 45 => [1, 2, 2], 60 => [1, 2, 3], 90 => [1, 1, 1], 120 => [1, 2, 3], 135 => [1, 2, 2], 150 => [1, 2, 1]][$d]; }
/** A bearing written as three figures: 045°. */
function mlb_w_brg(int $b): string { return str_pad((string)((($b % 360) + 360) % 360), 3, '0', STR_PAD_LEFT) . '°'; }

function mlb_forms_waec(): array {
    static $f = null;
    if ($f !== null) return $f;
    $f = [];

    /* ══ NUMBER — objective ══════════════════════════════════════════════════ */

    // Reverse: a rise then a fall, given the result. Trap: netting the percentages.
    $f['MC-030'][] = static function (MlbRng $r) {
        do { $p = $r->pick([10, 20, 25, 40, 50]); $q = $r->pick([10, 20, 25, 40]); $P = 1000 * $r->int(4, 60); $X = $P * (100 + $p) * (100 - $q) / 10000; } while ($p === $q || abs($X - round($X)) > 1e-9);
        $X = (int)round($X);
        return mlb_waec($r, 'The price of a bag of rice was raised by ' . $p . '% and later reduced by ' . $q . '%. It now costs ' . mlb_x_naira($X) . '. What was the price before both changes?', mlb_x_naira($P),
            [[mlb_w_nr($X * 100 / (100 + $p - $q)), 'The two changes are not one change of ' . ($p - $q) . '%: the ' . $q . '% is taken from the RAISED price.'],
             [mlb_w_nr($X * (100 - $p) * (100 + $q) / 10000), 'Undoing a rise of ' . $p . '% is dividing by ' . ((100 + $p) / 100) . ', not taking ' . $p . '% off.'],
             [mlb_w_nr($X * 100 / (100 - $q)), 'That undoes only the reduction; the price before it had already been raised.'],
             [mlb_w_nr($X * 100 / (100 + $p)), 'That undoes only the rise.']],
            ['Let the first price be $P$. Then $P \\times ' . mlb_dec((100 + $p) / 100) . ' \\times ' . mlb_dec((100 - $q) / 100) . ' = ' . mlb_n($X) . '$.', '$P = \\frac{' . mlb_n($X) . '}{' . mlb_dec((100 + $p) * (100 - $q) / 10000) . '} = ' . mlb_n($P) . '$.'],
            'Each change multiplies the price; undo both multipliers.', 100, 'reasoning');
    };
    // A percent of a percent (two groups).
    $f['MC-030'][] = static function (MlbRng $r) {
        do { $a = 5 * $r->int(6, 14); $b = 10 * $r->int(1, 8); $c = 10 * $r->int(1, 8); } while ($a === 50 || $b === $c);
        $v = ($a * $b + (100 - $a) * $c) / 100;
        return mlb_waec($r, 'In a school, ' . $a . '% of the students are girls. ' . $b . '% of the girls and ' . $c . '% of the boys take Further Mathematics. What percentage of all the students take Further Mathematics?', mlb_dec($v) . '%',
            [[mlb_dec(($b + $c) / 2) . '%', 'Averaging ' . $b . '% and ' . $c . '% treats the two groups as the same size; they are ' . $a . '% and ' . (100 - $a) . '% of the school.'],
             [mlb_dec(($a * $c + (100 - $a) * $b) / 100) . '%', 'The percentages are matched to the wrong groups: ' . $b . '% is of the GIRLS.'],
             [mlb_dec($a * $b / 100) . '%', 'That counts the girls only.'], [($b + $c) . '%', 'Percentages of different groups cannot simply be added.']],
            ['Girls: $' . $b . '\\%$ of $' . $a . '\\% = ' . mlb_dec($a * $b / 100) . '\\%$ of the school. Boys: $' . $c . '\\%$ of $' . (100 - $a) . '\\% = ' . mlb_dec((100 - $a) * $c / 100) . '\\%$.', 'Together: $' . mlb_dec($v) . '\\%$.'],
            'Work out each group as a percentage of the WHOLE school.', 90, 'reasoning');
    };
    // Ages: a ratio now and a ratio later.
    $f['MC-031'][] = static function (MlbRng $r) {
        do { [$a, $b] = $r->pick([[5, 2], [7, 3], [4, 1], [3, 1], [9, 4], [8, 3], [5, 1], [7, 2]]); $k = $r->int(3, 9); $n = $r->int(2, 12);
            $g = mlb_gcd($k * $a + $n, $k * $b + $n); $c = intdiv($k * $a + $n, $g); $d = intdiv($k * $b + $n, $g); } while ($c > 30 || $k * $a > 75);
        return mlb_waec($r, 'The ratio of a father\'s age to his son\'s age is ' . $a . ':' . $b . '. In ' . $n . ' years\' time the ratio will be ' . $c . ':' . $d . '. How old is the son now?', ($k * $b) . ' years',
            [[($k * $a) . ' years', 'That is the father\'s age.'], [($k * $b + $n) . ' years', 'That is the son\'s age in ' . $n . ' years, not now.'], [$k . ' years', 'That is one part of the ratio, $k$; the son is ' . ($b === 1 ? 'one part' : $b . ' parts') . '.'], [$k * $b - $n > 0 ? ($k * $b - $n) . ' years' : ($k * $b + 2 * $n) . ' years', $k * $b - $n > 0 ? 'The ' . $n . ' years are added, not taken away.' : 'The ' . $n . ' years are added once, to the son\'s age now.'], [($k * $a + $n) . ' years', 'That is the father\'s age in ' . $n . ' years.'],
             [($k * ($a - $b)) . ' years', 'That is the difference between their ages, not the son\'s age.'], [(2 * $k * $b) . ' years', 'That doubles the son\'s age; the ratio gives it directly.']],
            ['Let the ages be $' . $a . 'k$ and $' . mlb_lterm($b, 'k') . '$. Then $\\frac{' . $a . 'k + ' . $n . '}{' . mlb_lterm($b, 'k') . ' + ' . $n . '} = \\frac{' . $c . '}{' . $d . '}$.', '$' . $d . '(' . $a . 'k + ' . $n . ') = ' . $c . '(' . mlb_lterm($b, 'k') . ' + ' . $n . ')$, so $' . mlb_lterm($d * $a - $c * $b, 'k') . ' = ' . ($c * $n - $d * $n) . '$ and $k = ' . $k . '$.', 'The son is $' . ($b === 1 ? 'k = ' : $b . ' \\times ' . $k . ' = ') . ($k * $b) . '$ years old.'],
            'Write both ages with one unknown, $k$.', 110, 'reasoning');
    };
    // Two linked ratios, then a total.
    $f['MC-031'][] = static function (MlbRng $r) {
        do { $a = $r->int(1, 7); $b = $r->int(2, 7); $c = $r->int(2, 7); $d = $r->int(2, 9); } while (mlb_gcd($a, $b) !== 1 || mlb_gcd($c, $d) !== 1 || $b === $c || $a === $b || $c === $d || $a * $c === $b * $d);
        $x = $a * $c; $y = $b * $c; $z = $b * $d; $g = mlb_gcd(mlb_gcd($x, $y), $z); $x = intdiv($x, $g); $y = intdiv($y, $g); $z = intdiv($z, $g); $t = 1000 * $r->int(2, 12); $N = $t * ($x + $y + $z);
        $w = [[mlb_x_naira($t * $x), 'That is the first share, ' . mlb_p($t * $x) . '.'], [mlb_x_naira($t * $y), 'That is the second share.']];
        if (($N * $d) % ($a + $b + $d) === 0) $w[] = [mlb_x_naira(intdiv($N * $d, $a + $b + $d)), 'Joining ' . $a . ':' . $b . ' and ' . $c . ':' . $d . ' as ' . $a . ':' . $b . ':' . $d . ' ignores that the middle share has two different sizes; make it the same first.'];
        if (($N * $d) % ($c + $d) === 0) $w[] = [mlb_x_naira(intdiv($N * $d, $c + $d)), 'That shares the money between only two people.'];
        $w[] = [mlb_x_naira($t * ($y + $z)), 'That is Bola\'s and Chidi\'s shares together.'];
        $w[] = [mlb_x_naira($t * $z + $t), 'Recount: one part is ' . mlb_x_naira($N) . ' ÷ ' . ($x + $y + $z) . ' and Chidi has ' . $z . ' parts.'];
        return mlb_waec($r, 'Amina, Bola and Chidi share ' . mlb_x_naira($N) . '. Amina\'s share : Bola\'s share $= ' . $a . ':' . $b . '$ and Bola\'s share : Chidi\'s share $= ' . $c . ':' . $d . '$. How much does Chidi receive?', mlb_x_naira($t * $z), $w,
            ['Make Bola\'s part the same in both: $' . $a . ':' . $b . ' = ' . ($a * $c) . ':' . ($b * $c) . '$ and $' . $c . ':' . $d . ' = ' . ($b * $c) . ':' . ($b * $d) . '$.', 'So A : B : C $= ' . $x . ':' . $y . ':' . $z . '$, ' . ($x + $y + $z) . ' parts; one part is ' . mlb_x_naira($t) . '.', 'Chidi gets $' . $z . ' \\times ' . mlb_n($t) . ' = ' . mlb_n($t * $z) . '$.'],
            'The middle person links the two ratios.', 100, 'reasoning');
    };
    // Exchange: change, spend, change back at a different rate.
    $f['MC-032'][] = static function (MlbRng $r) {
        $R1 = 10 * $r->int(140, 165); $R2 = $R1 - 10 * $r->int(2, 8); $D = 50 * $r->int(6, 20); $s = 50 * $r->int(2, intdiv($D, 50) - 2); $N = $R1 * $D; $back = ($D - $s) * $R2;
        return mlb_waec($r, 'A traveller changed ' . mlb_x_naira($N) . ' into US dollars at ₦' . mlb_p($R1) . ' to one dollar. She spent ' . $s . ' dollars and changed the rest back into naira at ₦' . mlb_p($R2) . ' to one dollar. How many naira did she get back?', mlb_x_naira($back),
            [[mlb_x_naira(($D - $s) * $R1), 'The dollars were changed back at the SECOND rate, ₦' . mlb_p($R2) . '.'], [mlb_x_naira($N - $s * $R2), 'That values the whole sum at one rate and the spending at the other.'],
             [mlb_x_naira($s * $R2), 'That is the value of what she spent.'], [mlb_x_naira($D * $R2), 'She spent ' . $s . ' dollars first; only ' . ($D - $s) . ' were changed back.']],
            ['Dollars bought: $' . mlb_n($N) . ' \\div ' . mlb_n($R1) . ' = ' . $D . '$.', 'Left: $' . $D . ' - ' . $s . ' = ' . ($D - $s) . '$ dollars.', 'Back in naira: $' . ($D - $s) . ' \\times ' . mlb_n($R2) . ' = ' . mlb_n($back) . '$.'],
            'Follow the money in dollars, then use the selling-back rate.', 90);
    };
    // Workers leave part-way.
    $f['MC-033'][] = static function (MlbRng $r) {
        do { $m = $r->int(6, 24); $d = $r->int(8, 30); $k = $r->int(2, $d - 3); $w = $r->int(2, $m - 3); } while (($m * ($d - $k)) % ($m - $w) !== 0 || ($m * $d) % ($m - $w) !== 0 || intdiv($m * $d, $m - $w) - $k === intdiv($m * ($d - $k), $m - $w) + $k);
        $ans = intdiv($m * ($d - $k), $m - $w);
        $wr = [[($d - $k) . ' days', 'That ignores the ' . $w . ' who left: fewer workers take longer.'], [($ans + $k) . ' days', 'That is the time for the whole job, counted from the start.'],
               [(intdiv($m * $d, $m - $w) - $k) . ' days', 'That pretends the smaller team did the whole job from the start.']];
        if ((($d - $k) * ($m - $w)) % $m === 0) $wr[] = [intdiv(($d - $k) * ($m - $w), $m) . ' days', 'Fewer workers need MORE days: this is inverse, not direct, proportion.'];
        return mlb_waec($r, $m . ' workers can complete a job in ' . $d . ' days. They work together for ' . $k . ' days, and then ' . $w . ' of them leave. How many more days will the rest need to finish the job?', $ans . ' days', $wr,
            ['The job is $' . $m . ' \\times ' . $d . ' = ' . ($m * $d) . '$ worker-days. Done: $' . $m . ' \\times ' . $k . ' = ' . ($m * $k) . '$.', 'Left: ' . ($m * ($d - $k)) . ' worker-days, shared by $' . ($m - $w) . '$ workers: $' . ($m * ($d - $k)) . ' \\div ' . ($m - $w) . ' = ' . $ans . '$ days.'],
            'Measure the job in worker-days.', 100, 'reasoning');
    };
    // Tank in metres and centimetres, emptied in litres per minute.
    $f['MC-034'][] = static function (MlbRng $r) {
        do { $l = $r->int(2, 5); $b2 = $r->int(3, 6); $h = 10 * $r->int(4, 12); $L = 5 * $l * $b2 * $h; $q = $r->pick([20, 25, 40, 50, 60, 80, 100]); } while ($L % $q !== 0);
        $t = intdiv($L, $q); $bm = mlb_dec($b2 / 2);
        return mlb_waec($r, 'A rectangular tank, ' . $l . ' m long and ' . $bm . ' m wide, holds water to a depth of ' . $h . ' cm. The water is pumped out at ' . $q . ' litres per minute. How long does it take to empty the tank?', mlb_p($t) . ' minutes',
            [[mlb_p($t * 100) . ' minutes', 'The depth is in centimetres: ' . $h . ' cm is ' . mlb_dec($h / 100) . ' m.'], [mlb_dec($t / 10) . ' minutes', '$1\\text{ m}^3$ is 1000 litres, not 100.'], [mlb_p($t * 1000) . ' minutes', 'That counts cubic centimetres as if they were litres.'], [mlb_dec($t / 2) . ' minutes', 'Multiply all three measurements.']],
            ['Volume $= ' . $l . ' \\times ' . $bm . ' \\times ' . mlb_dec($h / 100) . ' = ' . mlb_dec($L / 1000) . '\\text{ m}^3 = ' . mlb_n($L) . '$ litres.', 'Time $= ' . mlb_n($L) . ' \\div ' . $q . ' = ' . $t . '$ minutes.'],
            'Put every length in metres first; $1\\text{ m}^3 = 1000$ litres.', 90);
    };
    // Estimate by rounding to 1 s.f.
    $f['MC-035'][] = static function (MlbRng $r) {
        do { $ra = 10 * $r->int(2, 9); $rb = $r->int(2, 9) / 10; $rc = $r->pick([2, 4, 5, 8]); $v = $ra * $rb / $rc; } while (abs($v * 100 - round($v * 100)) > 1e-9);
        $a = mlb_dec($ra + $r->pick([-1, 1]) * $r->int(11, 44) / 10); $b = mlb_dec($rb + $r->pick([-1, 1]) * $r->int(1, 4) / 100); $c = mlb_dec($rc + $r->pick([-1, 1]) * $r->int(1, 4) / 10);
        return mlb_waec($r, 'By rounding each number to one significant figure, estimate $\\frac{' . $a . ' \\times ' . $b . '}{' . $c . '}$.', mlb_dec($v),
            [[mlb_dec($ra * $rb * $rc), 'The bottom number divides; it does not multiply.'], [mlb_dec($v * 10), 'Check the decimal point: ' . $b . ' rounds to ' . mlb_dec($rb) . ', not ' . mlb_dec($rb * 10) . '.'],
             [mlb_rd($ra / ($rb * $rc), 2), 'Only ' . $c . ' is on the bottom.'], [mlb_dec($v / 10), 'Check the decimal point in ' . $a . ' rounded: it is ' . $ra . '.']],
            ['To 1 s.f.: $' . $a . ' \\approx ' . $ra . '$, $' . $b . ' \\approx ' . mlb_dec($rb) . '$, $' . $c . ' \\approx ' . $rc . '$.', '$\\frac{' . $ra . ' \\times ' . mlb_dec($rb) . '}{' . $rc . '} = ' . mlb_dec($v) . '$.'],
            'Round first, then calculate.', 75);
    };
    // Bounds: the gap between greatest and least area.
    $f['MC-036'][] = static function (MlbRng $r) {
        do { $L = $r->int(6, 25); $B = $r->int(3, 15); } while ($L <= $B);
        $hi = ($L + 0.5) * ($B + 0.5);
        return mlb_waec($r, 'The length and width of a rectangle, each measured to the nearest centimetre, are ' . $L . ' cm and ' . $B . ' cm. What is the difference between the greatest and the least possible areas?', ($L + $B) . ' cm²',
            [[(2 * ($L + $B)) . ' cm²', 'To the nearest centimetre means within 0.5 cm, not 1 cm.'], [mlb_dec($hi) . ' cm²', 'That is the greatest area itself.'], ['1 cm²', 'The half-centimetres do not cancel: work out both areas.'], [mlb_dec(($L + $B) / 2) . ' cm²', 'The bounds are 0.5 cm either side, not 0.25 cm.']],
            ['Greatest: $' . mlb_dec($L + 0.5) . ' \\times ' . mlb_dec($B + 0.5) . ' = ' . mlb_dec($hi) . '$. Least: $' . mlb_dec($L - 0.5) . ' \\times ' . mlb_dec($B - 0.5) . ' = ' . mlb_dec(($L - 0.5) * ($B - 0.5)) . '$.', 'Difference: $' . ($L + $B) . '\\text{ cm}^2$.'],
            'Find the upper and lower bounds of each length.', 90, 'reasoning');
    };
    // Percentage error.
    $f['MC-036'][] = static function (MlbRng $r) {
        do { $T = $r->pick([20, 25, 40, 50, 80, 125, 200]); $e = $r->int(1, 6); } while (($e * 100) % $T !== 0 || $e >= $T / 4);
        $M = $T + $r->pick([-1, 1]) * $e; $pe = intdiv($e * 100, $T);
        return mlb_waec($r, 'A trader\'s scale showed the mass of a bag of beans as ' . $M . ' kg. The true mass was ' . $T . ' kg. Find the percentage error.', $pe . '%',
            [[mlb_rd($e * 100 / $M, 2) . '%', 'Percentage error is the error as a part of the TRUE value, ' . $T . ' kg.'], [$e . '%', 'That is the error in kilograms, not as a percentage.'], [mlb_dec($e / $T) . '%', 'Multiply by 100.'], [($pe * 10) . '%', 'Check the division: $' . $e . ' \\div ' . $T . ' = ' . mlb_dec($e / $T) . '$.']],
            ['Error $= |' . $M . ' - ' . $T . '| = ' . $e . '$ kg.', 'Percentage error $= \\frac{' . $e . '}{' . $T . '} \\times 100 = ' . $pe . '\\%$.'],
            'Error over the true value, times 100.', 75);
    };
    // Reverse: two successive discounts, given what was paid. Trap: adding the discounts.
    $f['MC-037'][] = static function (MlbRng $r) {
        do { $p = $r->pick([10, 20, 25, 30]); $q = $r->pick([5, 10, 15, 20]); $M = 1000 * $r->int(5, 80); $X = $M * (100 - $p) * (100 - $q) / 10000; } while (abs($X - round($X)) > 1e-9);
        $X = (int)round($X);
        return mlb_waec($r, 'A shop gives a discount of ' . $p . '% on the marked price of a phone, and then a further ' . $q . '% off the reduced price. A customer pays ' . mlb_x_naira($X) . '. What was the marked price?', mlb_x_naira($M),
            [[mlb_w_nr($X * 100 / (100 - $p - $q)), 'The discounts do not add to ' . ($p + $q) . '%: the second is taken from the reduced price.'], [mlb_w_nr($X * (100 + $p) * (100 + $q) / 10000), 'Adding ' . $p . '% back is not the reverse of taking ' . $p . '% off.'],
             [mlb_w_nr($X * 100 / (100 - $p)), 'That undoes only the first discount.'], [mlb_w_nr($X * (100 + $p + $q) / 100), 'Adding the percentages back does not undo two discounts.']],
            ['The customer pays $' . mlb_dec((100 - $p) / 100) . ' \\times ' . mlb_dec((100 - $q) / 100) . ' = ' . mlb_dec((100 - $p) * (100 - $q) / 10000) . '$ of the marked price.', 'Marked price $= ' . mlb_n($X) . ' \\div ' . mlb_dec((100 - $p) * (100 - $q) / 10000) . ' = ' . mlb_n($M) . '$.'],
            'Write what is paid as a multiple of the marked price.', 100, 'reasoning');
    };
    // Discount and still a profit: find the cost price.
    $f['MC-037'][] = static function (MlbRng $r) {
        $d = $r->pick([10, 20, 25]); $pr = $r->pick([5, 8, 10, 12, 15, 20, 25]); $k = 20 * $r->int(3, 20); $CP = $k * (100 - $d); $M = $k * (100 + $pr); $SP = intdiv($M * (100 - $d), 100);   // k a multiple of 20, so the selling price is whole naira
        return mlb_waec($r, 'A trader marks a radio at ' . mlb_x_naira($M) . '. She sells it at a discount of ' . $d . '% and still makes a profit of ' . $pr . '% on her cost. What did the radio cost her?', mlb_x_naira($CP),
            [[mlb_x_naira($SP), 'That is the selling price; the profit is still inside it.'], [mlb_w_nr($M * (100 - $d - $pr) / 100), 'The profit is a percentage of the COST, so it cannot simply be subtracted from the marked price.'],
             [mlb_w_nr($SP * (100 - $pr) / 100), 'Taking ' . $pr . '% off the selling price is not the reverse of adding ' . $pr . '% to the cost.'], [mlb_w_nr($M * 100 / (100 + $pr)), 'The discount has to come off first.']],
            ['Selling price $= ' . mlb_dec((100 - $d) / 100) . ' \\times ' . mlb_n($M) . ' = ' . mlb_n($SP) . '$.', 'That is ' . (100 + $pr) . '% of the cost: cost $= ' . mlb_n($SP) . ' \\times \\frac{100}{' . (100 + $pr) . '} = ' . mlb_n($CP) . '$.'],
            'Selling price first; then it is ' . (100 + $pr) . '% of the cost.', 100, 'reasoning');
    };
    // Compound interest earned.
    $f['MC-038'][] = static function (MlbRng $r) {
        $P = 10000 * $r->int(2, 30); $rt = $r->pick([4, 5, 6, 8, 10, 12, 15]); $n = $r->pick([2, 2, 3]); $A = $P * ((100 + $rt) / 100) ** $n; $A = round($A, 2); $CI = round($A - $P, 2);
        return mlb_waec($r, 'Find the compound interest on ' . mlb_x_naira($P) . ' for ' . $n . ' years at ' . $rt . '% per annum, interest added yearly.', mlb_w_naira($CI),
            [[mlb_w_naira($P * $rt * $n / 100), 'That is SIMPLE interest: the interest itself earns interest each year.'], [mlb_w_naira($A), 'That is the amount, principal included.'],
             [mlb_w_naira(round($P * ((100 + $rt) / 100) ** ($n - 1) - $P, 2)), 'That is only ' . ($n - 1) . ' year' . ($n - 1 === 1 ? '' : 's') . ' of interest.'], [mlb_w_naira(round($A - $P * ((100 + $rt) / 100) ** ($n - 1), 2)), 'That is the interest of the last year only.']],
            ['Amount $= ' . mlb_n($P) . ' \\times ' . mlb_dec((100 + $rt) / 100) . '^{' . $n . '} = ' . mlb_n($A) . '$.', 'Interest $= ' . mlb_n($A) . ' - ' . mlb_n($P) . ' = ' . mlb_n($CI) . '$.'],
            'Find the amount, then take off the principal.', 90);
    };
    // Reverse compound interest: the principal from the amount.
    $f['MC-038'][] = static function (MlbRng $r) {
        $P = 10000 * $r->int(2, 40); $rt = $r->pick([5, 10, 20, 15, 8]); $A = $P * (100 + $rt) * (100 + $rt) / 10000; $A = (int)round($A);
        return mlb_waec($r, 'What sum of money, invested at ' . $rt . '% per annum compound interest, amounts to ' . mlb_x_naira($A) . ' in 2 years?', mlb_x_naira($P),
            [[mlb_w_nr($A * 100 / (100 + 2 * $rt)), 'That treats the interest as simple interest.'], [mlb_w_nr($A * (100 - $rt) * (100 - $rt) / 10000), 'Taking ' . $rt . '% off twice is not the reverse of adding ' . $rt . '% twice.'],
             [mlb_w_nr($A * 100 / (100 + $rt)), 'That undoes only one year.'], [mlb_w_nr($A * (100 - 2 * $rt) / 100), 'Undo each year by dividing.']],
            ['$P \\times ' . mlb_dec((100 + $rt) / 100) . '^2 = ' . mlb_n($A) . '$.', '$P = ' . mlb_n($A) . ' \\div ' . mlb_dec((100 + $rt) * (100 + $rt) / 10000) . ' = ' . mlb_n($P) . '$.'],
            'Each year multiplies by the same factor.', 90, 'reasoning');
    };
    // Average speed over two legs. Trap: averaging the speeds.
    $f['MC-039'][] = static function (MlbRng $r) {
        do { $v1 = 10 * $r->int(3, 12); $v2 = 10 * $r->int(3, 12); $t1 = $r->int(1, 4); $t2 = $r->int(1, 4); $avg = ($v1 * $t1 + $v2 * $t2) / ($t1 + $t2); } while ($v1 === $v2 || $t1 === $t2 || abs($avg - round($avg)) > 1e-9 || $avg == ($v1 + $v2) / 2);
        $d1 = $v1 * $t1; $d2 = $v2 * $t2;
        return mlb_waec($r, 'A bus travels ' . $d1 . ' km at ' . $v1 . ' km/h and then ' . $d2 . ' km at ' . $v2 . ' km/h. Find its average speed for the whole journey.', mlb_dec($avg) . ' km/h',
            [[mlb_dec(($v1 + $v2) / 2) . ' km/h', 'The bus spends different times at each speed, so the speeds cannot simply be averaged.'], [mlb_rd(($d1 + $d2) / $t1, 1) . ' km/h', 'Divide by the TOTAL time, ' . ($t1 + $t2) . ' h.'],
             [mlb_rd(($d1 + $d2) / ($t1 + $t2 + 1), 1) . ' km/h', 'The total time is ' . $t1 . ' + ' . $t2 . ' = ' . ($t1 + $t2) . ' h.'], [mlb_rd(($d1 + $d2) / $t2, 1) . ' km/h', 'Divide by the total time.']],
            ['Times: $' . $d1 . ' \\div ' . $v1 . ' = ' . $t1 . '$ h and $' . $d2 . ' \\div ' . $v2 . ' = ' . $t2 . '$ h.', 'Average speed $= \\frac{' . ($d1 + $d2) . '}{' . ($t1 + $t2) . '} = ' . mlb_dec($avg) . '$ km/h.'],
            'Total distance over total time.', 90, 'reasoning');
    };
    // Two vehicles towards each other.
    $f['MC-039'][] = static function (MlbRng $r) {
        do { $u = 10 * $r->int(4, 12); $v = 10 * $r->int(4, 12); } while ((($u + $v) / 10) % 2 !== 0 || $u === $v);
        $T = 15 * $r->int(4, 14); $D = intdiv(($u + $v) * $T, 60);
        $fmt = static function (float $min): string { $h = intdiv((int)round($min), 60); $m = (int)round($min) % 60; return $h . ' h' . ($m ? ' ' . $m . ' min' : ''); };
        return mlb_waec($r, 'Two towns are ' . $D . ' km apart. A car leaves each town at the same time, one at ' . $u . ' km/h and the other at ' . $v . ' km/h, driving towards each other. After how long do they meet?', $fmt($T),
            [[$fmt($D * 60 / abs($u - $v)), 'Moving TOWARDS each other, the gap closes at the SUM of the speeds, not the difference.'], [$fmt($D * 60 / $u), 'That is how long the first car alone takes to cover the whole distance.'], [$fmt($D * 60 / $v), 'That is how long the second car alone takes.'], [$fmt($T * 2), 'Both cars close the gap, so the time is shorter than either alone.']],
            ['The gap closes at $' . $u . ' + ' . $v . ' = ' . ($u + $v) . '$ km/h.', 'Time $= \\frac{' . $D . '}{' . ($u + $v) . '}$ h $=$ ' . $fmt($T) . '.'],
            'How fast is the distance between them shrinking?', 90, 'reasoning');
    };
    // Hire purchase versus cash.
    $f['MC-040'][] = static function (MlbRng $r) {
        do { $C = 5000 * $r->int(20, 80); $dp = $r->pick([10, 20, 25]); $n = $r->pick([6, 10, 12, 18]); $extra = $r->int(8, 30) * $C / 100; $dep = (int)($C * $dp / 100);
            $m = (int)(100 * ceil((($C - $dep + $extra) / $n) / 100)); $HP = $dep + $n * $m; $more = $HP - $C; } while ($n * $m - $C <= 0);
        return mlb_waec($r, 'The cash price of a motorcycle is ' . mlb_x_naira($C) . '. On hire purchase, a buyer pays a deposit of ' . $dp . '% of the cash price and then ' . $n . ' monthly instalments of ' . mlb_x_naira($m) . '. How much more than the cash price does the hire purchase cost?', mlb_x_naira($more),
            [[mlb_x_naira($n * $m - $C), 'The deposit is part of what the buyer pays.'], [mlb_x_naira($HP), 'That is the whole hire-purchase price; compare it with the cash price.'], [mlb_x_naira($n * $m), 'That is the instalments alone; add the deposit, then compare with the cash price.'], [mlb_x_naira($dep + ($n - 1) * $m - $C), 'There are ' . $n . ' instalments, not ' . ($n - 1) . '.']],
            ['Deposit $= ' . $dp . '\\% \\times ' . mlb_n($C) . ' = ' . mlb_n($dep) . '$.', 'Hire purchase $= ' . mlb_n($dep) . ' + ' . $n . ' \\times ' . mlb_n($m) . ' = ' . mlb_n($HP) . '$.', 'Extra $= ' . mlb_n($HP) . ' - ' . mlb_n($C) . ' = ' . mlb_n($more) . '$.'],
            'Total everything paid on hire purchase.', 100);
    };
    // Depreciation over three years. Trap: straight-line.
    $f['MC-040'][] = static function (MlbRng $r) {
        $rt = $r->pick([10, 20, 25]); $P = ($rt === 25 ? 64000 : ($rt === 20 ? 125000 : 100000)) * $r->int(1, 8);
        $V = $P * ((100 - $rt) / 100) ** 3;
        return mlb_waec($r, 'A machine bought for ' . mlb_x_naira($P) . ' loses ' . $rt . '% of its value every year. What is it worth after 3 years?', mlb_w_naira($V),
            [[mlb_w_naira($P * (100 - 3 * $rt) / 100), 'Each year\'s ' . $rt . '% is of the value at the start of THAT year, not of the price paid.'], [mlb_w_naira($P * ((100 - $rt) / 100) ** 2), 'That is the value after 2 years.'],
             [mlb_w_naira($P - $V), 'That is how much value it has lost, not what it is worth.'], [mlb_w_naira($P * $rt / 100 * 3), 'That is three years of loss at the first year\'s amount.']],
            ['Each year the value is multiplied by $' . mlb_dec((100 - $rt) / 100) . '$.', '$' . mlb_n($P) . ' \\times ' . mlb_dec((100 - $rt) / 100) . '^3 = ' . mlb_n($V) . '$.'],
            'Depreciation compounds, like interest in reverse.', 90, 'reasoning');
    };
    // VAT-inclusive price, reversed. Trap: taking 7.5% off.
    $f['MC-040'][] = static function (MlbRng $r) {
        $P = 400 * $r->int(5, 120); $X = (int)round($P * 1.075); $vat = $X - $P;
        return mlb_waec($r, 'A receipt shows ' . mlb_x_naira($X) . ' paid for a blender, including Value Added Tax at 7.5%. How much of the payment is VAT?', mlb_x_naira($vat),
            [[mlb_w_naira($X * 0.075), '7.5% is of the price BEFORE tax, not of the total.'], [mlb_w_naira($X * 0.925), 'That is the total less 7.5% of the total, which is not the price before tax.'], [mlb_x_naira($P), 'That is the price before tax.'], [mlb_w_naira($X / 7.5), 'Divide by 1.075 to find the price before tax.']],
            ['The total is $107.5\\%$ of the price before tax: $' . mlb_n($X) . ' \\div 1.075 = ' . mlb_n($P) . '$.', 'VAT $= ' . mlb_n($X) . ' - ' . mlb_n($P) . ' = ' . mlb_n($vat) . '$.'],
            'The total is 107.5% of something.', 90, 'reasoning');
    };

    /* ══ ALGEBRA — objective ════════════════════════════════════════════════ */

    // Structure: the value of k that leaves a system with no solution.
    $f['MC-054'][] = static function (MlbRng $r) {
        do { $a = $r->int(1, 6); $b = $r->int(2, 6); $d = $r->int(2, 9); $c1 = $r->int(1, 20); $c2 = $r->int(1, 30); } while (($a * $d) % $b !== 0 || $d === $b || $c2 * $b === $c1 * $d);
        $k = intdiv($a * $d, $b);
        $w = [[(string)(-$k), 'Check the sign: the lines must be PARALLEL, so the coefficients are in the same ratio.'], [(string)($a * $d), 'The ratio is $\\frac{k}{' . $a . '} = \\frac{' . $d . '}{' . $b . '}$: divide by ' . $b . '.'], [(string)$a, 'That makes the $x$-coefficients equal, but the $y$-coefficients are ' . $b . ' and ' . $d . '.']];
        if (($a * $b) % $d === 0) $w[] = [(string)intdiv($a * $b, $d), 'The ratio is the wrong way up.'];
        return mlb_waec($r, 'For what value of $k$ does the pair of equations $' . mlb_lterm($a, 'x') . ' + ' . $b . 'y = ' . $c1 . '$ and $kx + ' . $d . 'y = ' . $c2 . '$ have NO solution?', (string)$k, $w,
            ['No solution means the two lines are parallel but not the same line: the coefficients of $x$ and $y$ are in the same ratio, the constants are not.', '$\\frac{k}{' . $a . '} = \\frac{' . $d . '}{' . $b . '}$, so $k = ' . $k . '$. (The constants ' . $c1 . ' and ' . $c2 . ' are not in that ratio, so the lines do not coincide.)'],
            'When do two straight lines never meet?', 90, 'reasoning');
    };
    // Structure: how a variation changes.
    $f['MC-060'][] = static function (MlbRng $r) {
        [$pn, $pd, $pw] = $r->pick([[2, 1, 'doubled'], [3, 1, 'trebled'], [1, 2, 'halved'], [4, 1, 'multiplied by 4']]); [$fn, $fd, $zw] = $r->pick([[1, 2, 'halved'], [2, 1, 'doubled'], [3, 1, 'trebled'], [1, 3, 'divided by 3']]);
        $show = static fn(int $a, int $b) => mlb_w_fr($a, $b);
        $xs = $pd === 1 ? $pn . 'x' : '\\frac{x}{' . $pd . '}'; $zs = $fd === 1 ? $fn . 'z' : '\\frac{z}{' . $fd . '}';
        return mlb_waec($r, '$y$ varies directly as the square of $x$ and inversely as $z$. If $x$ is ' . $pw . ' and $z$ is ' . $zw . ', $y$ is multiplied by', $show($pn * $pn * $fd, $pd * $pd * $fn),
            [[$show($pn * $fd, $pd * $fn), '$y$ varies as the SQUARE of $x$: the change in $x$ must be squared.'], [$show($pn * $pn * $fn, $pd * $pd * $fd), '$y$ varies INVERSELY as $z$: divide by the change in $z$, do not multiply.'],
             [$show($pn * $pn, $pd * $pd), 'The change in $z$ also changes $y$.'], [$show($pd * $pd * $fn, $pn * $pn * $fd), 'That is the reciprocal of the factor.']],
            ['$y = \\frac{kx^2}{z}$.', 'New $y = \\frac{k(' . $xs . ')^2}{' . $zs . '} = ' . mlb_ftex($pn * $pn * $fd, $pd * $pd * $fn) . ' \\times \\frac{kx^2}{z}$.'],
            'Write the law with a constant, then replace $x$ and $z$.', 75, 'reasoning');
    };
    // Exponential equation by substitution.
    $f['MC-063'][] = static function (MlbRng $r) {
        do { $b = $r->pick([2, 3]); $x1 = $r->int(0, 2); $x2 = $r->int($x1 + 1, 4); } while ($b ** $x2 > 81); $y1 = $b ** $x1; $y2 = $b ** $x2; $S = $y1 + $y2; $P = $y1 * $y2;
        $neg = static fn(int $v) => $v === 0 ? '0' : (string)(-$v);
        return mlb_waec($r, 'Solve $' . $b . '^{2x} - ' . $S . '(' . $b . '^{x}) + ' . $P . ' = 0$.', '$x = ' . $x1 . '$ or $x = ' . $x2 . '$',
            [['$x = ' . $y1 . '$ or $x = ' . $y2 . '$', 'Those are the values of $' . $b . '^x$; one more step gives $x$.'], ['$x = ' . $x2 . '$ only', '$' . $b . '^x = ' . $y1 . '$ also has a solution, $x = ' . $x1 . '$.'],
             ['$x = ' . $neg($x1) . '$ or $x = ' . $neg($x2) . '$', '$' . $b . '^x = ' . $y2 . '$ gives $x = ' . $x2 . '$, not $-' . $x2 . '$.'], ['$x = ' . ($x1 + $x2) . '$ only', 'That is the index of the product of the roots, not a root.']],
            ['Let $y = ' . $b . '^x$; then $' . $b . '^{2x} = y^2$ and $y^2 - ' . $S . 'y + ' . $P . ' = 0$.', '$(y - ' . $y1 . ')(y - ' . $y2 . ') = 0$, so $' . $b . '^x = ' . $y1 . '$ or $' . $b . '^x = ' . $y2 . '$.', 'So $x = ' . $x1 . '$ or $x = ' . $x2 . '$.'],
            'Let $y = ' . $b . '^x$.', 100, 'reasoning');
    };
    // Structure: a power rewritten through a given power.
    $f['MC-064'][] = static function (MlbRng $r) {
        $b = $r->pick([2, 3, 5]); $e = $b === 5 ? 2 : $r->pick([2, 3]); $B = $b ** $e; $c = $r->pick([-1, 1, 2]);
        $ke = 'k^{' . $e . '}'; $coef = static fn(int $base, int $c) => $c === 1 ? (string)$base : (string)($base ** $c);
        $right = $c === -1 ? '$\\frac{' . $ke . '}{' . $B . '}$' : '$' . $coef($B, $c) . $ke . '$';
        $w1 = $c === -1 ? '$\\frac{k}{' . $B . '}$' : '$' . $coef($B, $c) . 'k$';
        $w2 = $c === -1 ? '$' . $ke . ' - ' . $B . '$' : '$' . $ke . ' + ' . $coef($B, $c) . '$';
        $w3 = $c === -1 ? '$\\frac{' . $ke . '}{' . $b . '}$' : '$' . $coef($b, $c) . $ke . '$';
        $xs = $c === -1 ? 'x - 1' : 'x + ' . $c;
        return mlb_waec($r, 'If $' . $b . '^x = k$, which of these is equal to $' . $B . '^{' . $xs . '}$?', $right,
            [[$w1, '$' . $B . '^x = (' . $b . '^{' . $e . '})^x = (' . $b . '^x)^{' . $e . '} = ' . $ke . '$, not $k$.'], [$w2, '$a^{m + n} = a^m \\times a^n$: the parts multiply, they do not add.'], [$w3, 'The constant part is $' . $B . '^{' . $c . '}$, not $' . $b . '^{' . $c . '}$.'], ['$' . $ke . '$', 'The $' . ($c === -1 ? '- 1' : '+ ' . $c) . '$ in the index changes the value too.']],
            ['$' . $B . '^{' . $xs . '} = ' . $B . '^x \\times ' . $B . '^{' . $c . '}$.', '$' . $B . '^x = (' . $b . '^x)^{' . $e . '} = ' . $ke . '$, so the expression is $' . str_replace('$', '', $right) . '$.'],
            'Write ' . $B . ' as a power of ' . $b . '.', 90, 'reasoning');
    };
    // Log equation with a root that must be rejected.
    $f['MC-069'][] = static function (MlbRng $r) {
        do { $b = $r->int(1, 5); $j = $r->int(0, 2); $x0 = $b + 2 ** $j; $i = $r->int(2, 5); $a = 2 ** $i - $x0; } while ($a < 1);
        $k = $i + $j; $x1 = $b - $a - $x0;
        $w = [['$x = ' . $x1 . '$', 'At $x = ' . $x1 . '$, $x - ' . $b . '$ is negative, and the log of a negative number is not defined: reject it.'], ['$x = ' . $x0 . '$ or $x = ' . $x1 . '$', 'Both solve the quadratic, but only one makes BOTH logs defined.']];
        if ((2 ** $k - $a + $b) % 2 === 0 && intdiv(2 ** $k - $a + $b, 2) !== $x0) $w[] = ['$x = ' . intdiv(2 ** $k - $a + $b, 2) . '$', '$\\log A + \\log B = \\log(AB)$, not $\\log(A + B)$.'];
        $w[] = ['$x = ' . ($x0 + $a) . '$', 'That is the value of $x + ' . $a . '$, not of $x$.'];
        return mlb_waec($r, 'Solve $\\log_2(x + ' . $a . ') + \\log_2(x - ' . $b . ') = ' . $k . '$.', '$x = ' . $x0 . '$', $w,
            ['$\\log_2[(x + ' . $a . ')(x - ' . $b . ')] = ' . $k . '$, so $(x + ' . $a . ')(x - ' . $b . ') = 2^{' . $k . '} = ' . (2 ** $k) . '$.', '$x^2' . mlb_sterm($a - $b, 'x') . mlb_sterm(-$a * $b - 2 ** $k) . ' = 0$ gives $x = ' . $x0 . '$ or $x = ' . $x1 . '$.', 'A log needs a positive number, so $x > ' . $b . '$: only $x = ' . $x0 . '$.'],
            'Combine the logs; then check each root.', 110, 'reasoning');
    };
    // AP from two terms to a sum.
    $f['MC-070'][] = static function (MlbRng $r) {
        do { $a = $r->int(-10, 15); $d = $r->nz(-4, 6); $i = $r->int(2, 5); $j = $r->int($i + 2, 9); $n = $r->int(10, 20); } while ($a === 0);
        $Ti = $a + ($i - 1) * $d; $Tj = $a + ($j - 1) * $d; $S = intdiv($n * (2 * $a + ($n - 1) * $d), 2); $ord = static fn($k) => mlb_ord($k);
        return mlb_waec($r, 'The ' . $ord($i) . ' term of an arithmetic progression is ' . $Ti . ' and the ' . $ord($j) . ' term is ' . $Tj . '. Find the sum of its first ' . $n . ' terms.', (string)$S,
            [[mlb_dec($n * (2 * $a + $n * $d) / 2), 'The $n$th term is $a + (n - 1)d$: the sum formula has $(n - 1)d$, not $nd$.'], [(string)($a + ($n - 1) * $d), 'That is the ' . $ord($n) . ' term, not the sum.'],
             [mlb_dec($n * ($Ti + $Tj) / 2), 'The sum uses the FIRST and LAST terms, not the two you were given.'], [(string)($n * (2 * $a + ($n - 1) * $d)), 'The formula halves: $\\frac{n}{2}[2a + (n - 1)d]$.'], [(string)intdiv(($n - 1) * (2 * $a + ($n - 2) * $d), 2), 'That is the sum of ' . ($n - 1) . ' terms.'], [(string)($n * ($a + ($n - 1) * $d)), 'That is $n$ times the LAST term; the sum is $n$ times the average of the first and last terms.'], [mlb_dec(($n + 1) * (2 * $a + $n * $d) / 2), 'That is the sum of ' . ($n + 1) . ' terms.']],
            ['$' . ($j - $i) . 'd = ' . $Tj . ' - ' . ($Ti < 0 ? '(' . $Ti . ')' : $Ti) . ' = ' . ($Tj - $Ti) . '$, so $d = ' . $d . '$ and $a = ' . $Ti . ' - ' . ($i - 1) . '(' . $d . ') = ' . $a . '$.', '$S_{' . $n . '} = \\frac{' . $n . '}{2}[2(' . $a . ') + ' . ($n - 1) . '(' . $d . ')] = ' . $S . '$.'],
            'Find $a$ and $d$ first.', 100);
    };
    // GP: sum to infinity from two terms.
    $f['MC-070'][] = static function (MlbRng $r) {
        [$rn, $rd] = $r->pick([[1, 2], [1, 3], [2, 3], [-1, 2], [-1, 3], [1, 4]]); $t = $r->int(1, 3); $a = $t * $rd ** 4;
        $T2 = intdiv($a * $rn, $rd); $T5 = intdiv($a * $rn ** 4, $rd ** 4);
        return mlb_waec($r, 'The second term of a geometric progression is ' . $T2 . ' and the fifth term is ' . $T5 . '. Find the sum to infinity of the progression.', mlb_w_fr($a * $rd, $rd - $rn),
            [[mlb_w_fr($T2 * $rd, $rd - $rn), 'That starts the sum at the second term; the first term is $\\frac{' . $T2 . '}{r}$.'], [mlb_w_fr($a * $rd, $rd + $rn), 'The formula is $\\frac{a}{1 - r}$, not $\\frac{a}{1 + r}$.'],
             [mlb_w_fr(-$a * $rd, $rd - $rn), 'The formula is $\\frac{a}{1 - r}$, not $\\frac{a}{r - 1}$.'], [mlb_w_fr($a * ($rd - $rn), $rd), 'Divide by $1 - r$; do not multiply.']],
            ['$r^3 = \\frac{' . $T5 . '}{' . $T2 . '}$, so $r = ' . mlb_ftex($rn, $rd) . '$ and $a = ' . $T2 . ' \\div ' . mlb_ftex($rn, $rd) . ' = ' . $a . '$.', '$S_\\infty = \\frac{' . $a . '}{1 - (' . mlb_ftex($rn, $rd) . ')} = ' . mlb_ftex($a * $rd, $rd - $rn) . '$.'],
            'From the 2nd to the 5th term you multiply by $r$ three times.', 100);
    };
    // Sum and product of roots: α² + β².
    $f['MC-104'][] = static function (MlbRng $r) {
        do { $a = $r->int(1, 3); $b = $r->nz(-7, 7); $c = $r->nz(-6, 6); } while ($b * $b - 4 * $a * $c < 0 || ((int)sqrt($b * $b - 4 * $a * $c)) ** 2 === $b * $b - 4 * $a * $c);
        return mlb_waec($r, 'If $\\alpha$ and $\\beta$ are the roots of $' . mlb_poly([$a, $b, $c]) . ' = 0$, find $\\alpha^2 + \\beta^2$.', mlb_w_fr($b * $b - 2 * $a * $c, $a * $a),
            [[mlb_w_fr($b * $b + 2 * $a * $c, $a * $a), '$\\alpha^2 + \\beta^2 = (\\alpha + \\beta)^2 - 2\\alpha\\beta$: the $2\\alpha\\beta$ is SUBTRACTED.'], [mlb_w_fr($b * $b - $a * $c, $a * $a), '$(\\alpha + \\beta)^2$ contains $2\\alpha\\beta$, not $\\alpha\\beta$.'],
             [mlb_w_fr($b * $b, $a * $a), 'That is $(\\alpha + \\beta)^2$, which still contains $2\\alpha\\beta$.'], [mlb_w_fr(-$b * $b - 2 * $a * $c, $a * $a), '$(\\alpha + \\beta)^2$ is positive whatever the sign of $\\alpha + \\beta$.']],
            ['$\\alpha + \\beta = ' . mlb_ftex(-$b, $a) . '$ and $\\alpha\\beta = ' . mlb_ftex($c, $a) . '$.', '$\\alpha^2 + \\beta^2 = (\\alpha + \\beta)^2 - 2\\alpha\\beta = ' . mlb_ftex($b * $b, $a * $a) . ' - (' . mlb_ftex(2 * $c, $a) . ') = ' . mlb_ftex($b * $b - 2 * $a * $c, $a * $a) . '$.'],
            'Write $\\alpha^2 + \\beta^2$ using $\\alpha + \\beta$ and $\\alpha\\beta$.', 90, 'reasoning');
    };
    // Quadratic inequality.
    $f['MC-106'][] = static function (MlbRng $r) {
        do { $p = $r->int(-8, 6); $q = $r->int($p + 1, 9); } while ($p === 0 || $q === 0 || $p === -$q);
        $lt = $r->int(0, 1) === 1; $in = '$' . $p . ' < x < ' . $q . '$'; $out = '$x < ' . $p . '$ or $x > ' . $q . '$';
        return mlb_waec($r, 'Find the set of values of $x$ for which $' . mlb_poly([1, -($p + $q), $p * $q]) . ($lt ? ' < ' : ' > ') . '0$.', $lt ? $in : $out,
            [[$lt ? $out : $in, $lt ? 'The parabola opens upwards, so it is BELOW the axis between its roots.' : 'The parabola opens upwards, so it is ABOVE the axis outside its roots.'], ['$' . (-$q) . ' < x < ' . (-$p) . '$', 'The roots are $x = ' . $p . '$ and $x = ' . $q . '$: check the signs in the brackets.'],
             ['$x' . ($lt ? ' < ' : ' > ') . $q . '$', 'There are two roots, so the answer has two ends.'], ['$x < ' . (-$q) . '$ or $x > ' . (-$p) . '$', 'The roots are $x = ' . $p . '$ and $x = ' . $q . '$: check the signs in the brackets.']],
            ['$(x' . mlb_sterm(-$p) . ')(x' . mlb_sterm(-$q) . ')' . ($lt ? ' < ' : ' > ') . '0$; the roots are $' . $p . '$ and $' . $q . '$.', 'The graph is a U-shape: negative between the roots, positive outside them. So ' . ($lt ? $in : $out) . '.'],
            'Sketch $y$ = the quadratic: where is it below or above the $x$-axis?', 90, 'reasoning');
    };
    // The units digit of a large power, by its cycle.
    $f['MC-110'][] = static function (MlbRng $r) {
        $a = $r->pick([2, 3, 7, 8, 12, 13, 17, 18, 22, 23, 27, 28]); $n = $r->int(30, 199); $u = $a % 10; $cyc = [];
        for ($k = 1; $k <= 4; $k++) $cyc[] = ($u ** $k) % 10;
        $ix = ($n - 1) % 4; $right = $cyc[$ix];
        return mlb_waec($r, 'What is the units digit of $' . $a . '^{' . $n . '}$?', (string)$right,
            [[(string)$cyc[($ix + 1) % 4], 'The cycle is off by one place: $' . $a . '^1$ is the FIRST in the cycle, so a remainder of ' . ($n % 4) . ' points to $' . $a . '^{' . (($n % 4) ?: 4) . '}$.'], [(string)$cyc[($ix + 3) % 4], 'The cycle is off by one place: count from $' . $a . '^1$.'],
             [(string)(($u * $n) % 10), 'That is the units digit of $' . $a . ' \\times ' . $n . '$, not of $' . $a . '^{' . $n . '}$.'], [(string)$cyc[($ix + 2) % 4], 'Divide ' . $n . ' by the cycle length, 4, and use the remainder.']],
            ['Units digits of $' . $u . '^1, ' . $u . '^2, ' . $u . '^3, ' . $u . '^4$: ' . implode(', ', $cyc) . ', and then they repeat every 4.', '$' . $n . ' = 4 \\times ' . intdiv($n - 1, 4) . ' + ' . ($ix + 1) . '$, so the units digit is the ' . mlb_ord($ix + 1) . ' in the cycle: ' . $right . '.'],
            'Only the last digit matters; find its cycle.', 90, 'reasoning');
    };
    // The remainder of a large power.
    $f['MC-110'][] = static function (MlbRng $r) {
        [$a, $m] = $r->pick([[2, 7], [3, 7], [2, 5], [3, 5], [2, 9], [4, 7], [5, 7], [2, 11]]); $n = $r->int(20, 99);
        $ord = 1; while (mlb_g_powmod($a, $ord, $m) !== 1) $ord++;
        $right = mlb_g_powmod($a, $n, $m); $list = []; for ($k = 1; $k <= $ord; $k++) $list[] = mlb_g_powmod($a, $k, $m);
        $w = [[(string)(($a * $n) % $m), 'That is the remainder of $' . $a . ' \\times ' . $n . '$, not of $' . $a . '^{' . $n . '}$.'], [(string)($n % $m), 'That is the remainder of ' . $n . ' itself.'],
              [(string)mlb_g_powmod($a, $n % $m, $m), 'The powers repeat every ' . $ord . ', not every ' . $m . '.'], [(string)mlb_g_powmod($a, $n + 1, $m), 'Recount where ' . $n . ' falls in the cycle.'], [(string)mlb_g_powmod($a, $n - 1, $m), 'Recount where ' . $n . ' falls in the cycle.'], ['0', 'A remainder of 0 would make ' . $m . ' a factor of $' . $a . '^{' . $n . '}$, and ' . $a . ' and ' . $m . ' have no common factor.']];
        return mlb_waec($r, 'What is the remainder when $' . $a . '^{' . $n . '}$ is divided by ' . $m . '?', (string)$right, $w,
            ['Remainders of $' . $a . '^1, ' . $a . '^2, \\ldots$ on division by ' . $m . ': ' . implode(', ', $list) . ' — then they repeat every ' . $ord . '.', '$' . $n . ' = ' . $ord . ' \\times ' . intdiv($n, $ord) . ' + ' . ($n % $ord) . '$, so the remainder is that of $' . $a . '^{' . (($n % $ord) ?: $ord) . '}$: ' . $right . '.'],
            'Find when the remainders start to repeat.', 100, 'reasoning');
    };
    // Find the base.
    $f['MC-110'][] = static function (MlbRng $r) {
        $n = $r->int(4, 9); $d2 = $r->int(1, min(4, $n - 1)); $d1 = $r->int(0, $n - 1); $d0 = $r->int(0, $n - 1); $N = $d2 * $n * $n + $d1 * $n + $d0; $num = $d2 . $d1 . $d0;
        $w = []; foreach ([$n + 1, $n - 1, $n + 2, $n + 3, 10] as $m) if ($m > max($d1, $d0, $d2) && $m !== $n && count($w) < 4) $w[] = [(string)$m, 'In base ' . $m . ', $' . $num . '_{' . $m . '} = ' . ($d2 * $m * $m + $d1 * $m + $d0) . '$, not ' . $N . '.'];
        return mlb_waec($r, 'If $' . $num . '_{n} = ' . $N . '_{10}$, find $n$.', (string)$n, $w,
            ['$' . mlb_poly([$d2, $d1, $d0], 'n') . ' = ' . $N . '$.', 'So $' . mlb_poly([$d2, $d1, $d0 - $N], 'n') . ' = 0$; the positive whole-number root is $n = ' . $n . '$ (and every digit is less than ' . $n . ').'],
            'Expand by place value: the digits stand for $n^2$, $n$ and units.', 90);
    };

    /* ══ GEOMETRY & MEASURE — objective ═════════════════════════════════════ */

    // Clock hands: the hour hand moves too.
    $f['MC-072'][] = static function (MlbRng $r) {
        $fold = static function (float $t): float { $t = fmod(abs($t), 360.0); return $t > 180 ? 360 - $t : $t; };
        do { $h = $r->int(1, 11); $m = 2 * $r->int(1, 29); $th = $fold(30 * $h - 5.5 * $m); } while ($th < 1 || $th > 179);
        $tm = str_pad((string)$m, 2, '0', STR_PAD_LEFT);
        return mlb_waec($r, 'Find the smaller angle between the hour hand and the minute hand of a clock at ' . $h . ':' . $tm . '.', mlb_w_deg(mlb_dec($th)),
            [[mlb_w_deg(mlb_dec($fold(30 * $h - 6 * $m))), 'In ' . $m . ' minutes the hour hand has also moved, $' . $m . ' \\times 0.5^\\circ = ' . mlb_dec($m / 2) . '^\\circ$.'], [mlb_w_deg(mlb_dec(360 - $th)), 'That is the reflex angle; the question asks for the smaller one.'],
             [mlb_w_deg(mlb_dec($fold(30 * $h - 6.5 * $m))), 'The hour hand moves FORWARD, towards the next number.'], [mlb_w_deg(mlb_dec($fold(6 * $m))), 'That is the minute hand\'s angle from 12, not from the hour hand.']],
            ['Minute hand: $' . $m . ' \\times 6^\\circ = ' . (6 * $m) . '^\\circ$ from 12. Hour hand: $' . $h . ' \\times 30^\\circ + ' . $m . ' \\times 0.5^\\circ = ' . mlb_dec(30 * $h + $m / 2) . '^\\circ$.', 'The difference is $' . mlb_dec(abs(30 * $h + $m / 2 - 6 * $m)) . '^\\circ$; the smaller angle is $' . mlb_dec($th) . '^\\circ$.'],
            'Where is each hand, measured from 12?', 100, 'reasoning');
    };
    // Co-interior angles.
    $f['MC-073'][] = static function (MlbRng $r) {
        do { $x = $r->int(8, 30); $a = $r->int(1, 4); $b = $r->int(-10, 30); $S = $a * $x + $b; $c = $r->int(1, 5); $d = 180 - $S - $c * $x; } while ($S >= 85 || $S <= $x + 5 || $a === $c || $d === 0);
        return mlb_waec($r, 'Two parallel lines are cut by a transversal. Two angles between the parallel lines, on the same side of the transversal, are $(' . mlb_lterm($a, 'x') . mlb_sterm($b) . ')^\\circ$ and $(' . mlb_lterm($c, 'x') . mlb_sterm($d) . ')^\\circ$. Find the smaller of the two angles.', mlb_w_deg($S),
            [[mlb_w_deg($x), 'That is the value of $x$; put it back into the angle.'], [mlb_w_deg(180 - $S), 'That is the larger angle.'], [mlb_w_deg(90), 'Co-interior angles add up to $180^\\circ$; they are not equal.']],
            ['Co-interior (allied) angles add up to $180^\\circ$: $' . ($a + $c) . 'x' . mlb_sterm($b + $d) . ' = 180$, so $x = ' . $x . '$.', 'The angles are $' . $S . '^\\circ$ and $' . (180 - $S) . '^\\circ$; the smaller is $' . $S . '^\\circ$.'],
            'Angles between parallels on the same side of the transversal add up to $180^\\circ$.', 90);
    };
    // Isosceles triangle, then an exterior angle.
    $f['MC-074'][] = static function (MlbRng $r) {
        do { $a = 2 * $r->int(10, 70); } while ($a === 60); $base = intdiv(180 - $a, 2); $ext = 180 - $base;
        return mlb_waec($r, 'In triangle $PQR$, $|PQ| = |PR|$ and $\\angle QPR = ' . $a . '^\\circ$. The side $QR$ is produced to $S$. Find $\\angle PRS$.', mlb_w_deg($ext),
            [[mlb_w_deg($base), 'That is $\\angle PRQ$, the angle inside the triangle.'], [mlb_w_deg(180 - $a), 'That is the sum of the two base angles, not the exterior angle at $R$.'], [mlb_w_deg($a), 'That is the angle at $P$ alone; the exterior angle at $R$ equals $\\angle P + \\angle Q$.'], [mlb_w_deg(180 + $base), 'That is the reflex angle at $R$.']],
            ['The base angles are equal: $\\angle PQR = \\angle PRQ = \\frac{180 - ' . $a . '}{2} = ' . $base . '^\\circ$.', '$\\angle PRS = 180^\\circ - ' . $base . '^\\circ = ' . $ext . '^\\circ$ (or $' . $a . '^\\circ + ' . $base . '^\\circ$).'],
            'Equal sides face equal angles.', 75);
    };
    // Interior angle as a multiple of the exterior.
    $f['MC-075'][] = static function (MlbRng $r) {
        $k = $r->int(2, 9); $n = 2 * ($k + 1); $ext = intdiv(360, $n);
        $q = $r->int(0, 1) ? 'Each interior angle of a regular polygon is ' . $k . ' times each exterior angle.' : 'In a regular polygon, the ratio of each interior angle to each exterior angle is ' . $k . ' : 1.';
        return mlb_waec($r, $q . ' How many sides has the polygon?', (string)$n,
            [[(string)($k + 1), 'That is $180^\\circ$ divided by the exterior angle; the exterior angles add up to $360^\\circ$.'], [(string)(2 * $k), 'Interior + exterior $= 180^\\circ$, so the exterior angle is $\\frac{180}{' . ($k + 1) . '}$, not $\\frac{180}{' . $k . '}$.'], [(string)(4 * ($k + 1)), 'The exterior angles add up to $360^\\circ$, not $720^\\circ$.'], [(string)($k + 2), 'Find the exterior angle first.']],
            ['Interior + exterior $= 180^\\circ$, and interior $= ' . $k . ' \\times$ exterior, so ' . ($k + 1) . ' exteriors make $180^\\circ$: exterior $= ' . $ext . '^\\circ$.', 'Number of sides $= 360 \\div ' . $ext . ' = ' . $n . '$.'],
            'An interior and an exterior angle make a straight line.', 90, 'reasoning');
    };
    // One unknown angle of a polygon.
    $f['MC-075'][] = static function (MlbRng $r) {
        do { $n = $r->int(5, 10); $a = $r->int(100, 170); $rem = ($n - 2) * 180 - ($n - 1) * $a; } while ($rem < 50 || $rem > 175 || $rem === 90);
        return mlb_waec($r, 'A polygon has ' . $n . ' sides. ' . ($n - 1) . ' of its interior angles are each ' . $a . '°. Find the remaining interior angle.', mlb_w_deg($rem),
            [[mlb_w_deg($n * 180 - ($n - 1) * $a), 'The angle sum is $(n - 2) \\times 180^\\circ$, not $n \\times 180^\\circ$.'], [mlb_w_deg(180 - $rem), 'That is the remaining EXTERIOR angle; the interior angle is $180^\\circ$ minus it.'], [mlb_w_deg(($n - 2) * 180 - ($n - 2) * $a), 'There are ' . ($n - 1) . ' equal angles, not ' . ($n - 2) . '.']],
            ['Angle sum $= (' . $n . ' - 2) \\times 180^\\circ = ' . (($n - 2) * 180) . '^\\circ$.', 'Remaining $= ' . (($n - 2) * 180) . ' - ' . ($n - 1) . ' \\times ' . $a . ' = ' . $rem . '^\\circ$.'],
            'Start from the angle sum of the polygon.', 90);
    };
    // Parallel line in a triangle: a length.
    $f['MC-076'][] = static function (MlbRng $r) {
        do { $p = $r->int(2, 8); $q = $r->int(1, 8); $s = $r->int(3, 20); } while (($s * ($p + $q)) % $p !== 0 || $p === $q);
        $BC = intdiv($s * ($p + $q), $p);
        return mlb_waec($r, 'In triangle $ABC$, $X$ is on $AB$ and $Y$ is on $AC$, with $XY$ parallel to $BC$. $|AX| = ' . $p . '$ cm, $|XB| = ' . $q . '$ cm and $|XY| = ' . $s . '$ cm. Find $|BC|$.', $BC . ' cm',
            [[mlb_rd($s * $q / $p, 1) . ' cm', 'Compare the whole side $AB = ' . ($p + $q) . '$ with $AX$, not $XB$ with $AX$.'], [mlb_rd($s * ($p + $q) / $q, 1) . ' cm', 'The ratio is $\\frac{AB}{AX}$; $' . $q . '$ is only part of $AB$.'], [($s + $q) . ' cm', 'Similar triangles scale by MULTIPLYING, not adding.'], [mlb_rd($s * $p / ($p + $q), 1) . ' cm', 'The ratio is upside down: $BC$ is the longer side.']],
            ['Triangles $AXY$ and $ABC$ are similar (corresponding angles).', '$\\frac{BC}{XY} = \\frac{AB}{AX} = \\frac{' . ($p + $q) . '}{' . $p . '}$, so $BC = ' . $s . ' \\times \\frac{' . ($p + $q) . '}{' . $p . '} = ' . $BC . '$ cm.'],
            'Which two triangles are similar?', 90);
    };
    // Similar triangles: a ratio of areas, then a subtraction.
    $f['MC-076'][] = static function (MlbRng $r) {
        do { $p = $r->int(1, 5); $q = $r->int(1, 5); } while ($p === $q || mlb_gcd($p, $q) !== 1);
        $A = $p * $p * $r->int(2, 12); $tri = intdiv($A * ($p + $q) ** 2, $p * $p); $trap = $tri - $A;
        return mlb_waec($r, 'In triangle $ABC$, $X$ is on $AB$ and $Y$ is on $AC$ with $XY$ parallel to $BC$, and $|AX| : |XB| = ' . $p . ':' . $q . '$. The area of triangle $AXY$ is ' . $A . ' cm². Find the area of the trapezium $XBCY$.', $trap . ' cm²',
            [[mlb_dec($A * $q / $p) . ' cm²', 'Areas scale by the SQUARE of the length ratio.'], [$tri . ' cm²', 'That is the whole triangle $ABC$; take away triangle $AXY$.'], [mlb_dec($A * $q * $q / ($p * $p)) . ' cm²', 'The length ratio of the triangles is $AB : AX = ' . ($p + $q) . ':' . $p . '$, not $XB : AX$.'], [mlb_rd($A * (($p + $q) ** 2 - $p * $p) / ($p + $q) ** 2, 1) . ' cm²', 'The ratio is upside down: the big triangle has the bigger area.']],
            ['$AB : AX = ' . ($p + $q) . ':' . $p . '$, so area $ABC$ : area $AXY = ' . (($p + $q) ** 2) . ':' . ($p * $p) . '$.', 'Area $ABC = ' . $A . ' \\times \\frac{' . (($p + $q) ** 2) . '}{' . ($p * $p) . '} = ' . $tri . '$; the trapezium is $' . $tri . ' - ' . $A . ' = ' . $trap . '$ cm².'],
            'Lengths in ratio $k$ give areas in ratio $k^2$.', 110, 'reasoning');
    };
    // Ladder slides out: how far does the top come down?
    $f['MC-077'][] = static function (MlbRng $r) {
        [$L, $a, $b] = $r->pick([[5, 3, 4], [10, 6, 8], [13, 5, 12], [17, 8, 15], [25, 7, 15], [25, 7, 20], [25, 15, 20], [25, 15, 24], [25, 7, 24], [15, 9, 12], [20, 12, 16], [26, 10, 24], [30, 18, 24], [34, 16, 30], [50, 14, 40], [50, 30, 40]]);
        $h1 = (int)round(sqrt($L * $L - $a * $a)); $h2 = (int)round(sqrt($L * $L - $b * $b)); $u = $r->pick(['m', 'dm']); if ($L > 13) $u = 'dm';
        return mlb_waec($r, 'A ladder ' . $L . ' ' . $u . ' long leans against a vertical wall with its foot ' . $a . ' ' . $u . ' from the wall. The foot slides out until it is ' . $b . ' ' . $u . ' from the wall. How far does the top of the ladder slide down the wall?', ($h1 - $h2) . ' ' . $u,
            [[($b - $a) . ' ' . $u, 'The top does not move as far as the foot: work out both heights.'], [$h2 . ' ' . $u, 'That is the new height of the top, not how far it moved.'], [$h1 . ' ' . $u, 'That is the first height of the top.'], [($h1 + $h2) . ' ' . $u, 'Subtract the heights.']],
            ['First height: $\\sqrt{' . $L . '^2 - ' . $a . '^2} = ' . $h1 . '$. Second: $\\sqrt{' . $L . '^2 - ' . $b . '^2} = ' . $h2 . '$.', 'The top slides down $' . $h1 . ' - ' . $h2 . ' = ' . ($h1 - $h2) . '$ ' . $u . '.'],
            'The ladder, the wall and the ground make a right-angled triangle — twice.', 100, 'reasoning');
    };
    // Perimeter of a sector, π = 22/7.
    $f['MC-078'][] = static function (MlbRng $r) {
        do { $k = $r->int(1, 4); $th = $r->pick([36, 45, 60, 72, 90, 120, 135, 144, 150, 180, 210, 240, 270]); } while (($th * 11 * $k) % 90 !== 0);
        $rr = 7 * $k; $arc = intdiv($th * 11 * $k, 90);
        return mlb_waec($r, 'A sector of a circle of radius ' . $rr . ' cm has an angle of ' . $th . '° at the centre. Find the perimeter of the sector. (Take $\\pi = \\frac{22}{7}$.)', ($arc + 2 * $rr) . ' cm',
            [[$arc . ' cm', 'That is the arc alone; the perimeter includes the two radii.'], [($arc + $rr) . ' cm', 'A sector has TWO straight edges, each a radius.'], [(2 * $arc + 2 * $rr) . ' cm', 'The arc uses $2\\pi r$, with the radius, not $2\\pi d$.'], [mlb_rd($th / 360 * 22 / 7 * $rr * $rr, 1) . ' cm', 'That is the AREA of the sector.']],
            ['Arc $= \\frac{' . $th . '}{360} \\times 2 \\times \\frac{22}{7} \\times ' . $rr . ' = ' . $arc . '$ cm.', 'Perimeter $= ' . $arc . ' + 2 \\times ' . $rr . ' = ' . ($arc + 2 * $rr) . '$ cm.'],
            'Arc plus two radii.', 90);
    };
    // A chord from the radius and its distance from the centre.
    $f['MC-078'][] = static function (MlbRng $r) {
        [$c, $d, $R] = $r->pick(array_merge(MLB_TRIPLES, [[4, 3, 5], [12, 5, 13], [15, 8, 17], [24, 7, 25], [6, 8, 10], [8, 6, 10], [12, 9, 15], [9, 12, 15]])); $c2 = 2 * $c;
        return mlb_waec($r, 'A chord of a circle of radius ' . $R . ' cm is ' . $d . ' cm from the centre. Find the length of the chord.', $c2 . ' cm',
            [[$c . ' cm', 'The perpendicular from the centre BISECTS the chord: that is half of it.'], ['$' . mlb_w_qr(...mlb_w_sqrt(4 * ($R * $R + $d * $d))) . '$ cm', 'The radius is the HYPOTENUSE: subtract the squares.'], ['$' . mlb_w_rt($R * $R + $d * $d) . '$ cm', 'The radius is the hypotenuse, so subtract the squares — and the chord is twice the half-chord.'], [($R + $d) . ' cm', 'Use Pythagoras on half the chord.']],
            ['The perpendicular from the centre bisects the chord: half the chord $= \\sqrt{' . $R . '^2 - ' . $d . '^2} = ' . $c . '$ cm.', 'The chord is $2 \\times ' . $c . ' = ' . $c2 . '$ cm.'],
            'Draw the radius to one end of the chord.', 90, 'reasoning');
    };
    // Two circle facts in a row: isosceles OAB, then angle at the centre.
    $f['MC-079'][] = static function (MlbRng $r) {
        do { $x = $r->int(12, 70); } while ($x === 30 || $x === 45);
        return mlb_waec($r, '$A$, $B$ and $C$ are points on a circle with centre $O$, and $C$ is on the major arc $AB$. If $\\angle OAB = ' . $x . '^\\circ$, find $\\angle ACB$.', mlb_w_deg(90 - $x),
            [[mlb_w_deg(180 - 2 * $x), 'That is $\\angle AOB$, at the centre; the angle at the circumference is half of it.'], [mlb_w_deg(2 * $x), 'Triangle $OAB$ is isosceles ($OA = OB$): find $\\angle AOB$ first.'], [mlb_w_deg($x), '$\\angle ACB$ is not equal to $\\angle OAB$.'], [mlb_w_deg(90 + $x), 'That would be the angle on the MINOR arc.']],
            ['$OA = OB$ (radii), so $\\angle OBA = ' . $x . '^\\circ$ and $\\angle AOB = 180 - 2 \\times ' . $x . ' = ' . (180 - 2 * $x) . '^\\circ$.', 'The angle at the centre is twice the angle at the circumference: $\\angle ACB = ' . (90 - $x) . '^\\circ$.'],
            'Join $OB$: what kind of triangle is $OAB$?', 100, 'reasoning');
    };
    // Tangent–chord angle, then the centre.
    $f['MC-079'][] = static function (MlbRng $r) {
        do { $t = $r->int(20, 80); } while ($t === 30 || $t === 45);
        return mlb_waec($r, '$TA$ is a tangent to a circle with centre $O$, touching it at $A$. $AB$ is a chord, and $\\angle TAB = ' . $t . '^\\circ$. Find $\\angle OBA$.', mlb_w_deg(90 - $t),
            [[mlb_w_deg($t), 'That is the angle in the alternate segment, at the circumference, not $\\angle OBA$.'], [mlb_w_deg(2 * $t), 'That is $\\angle AOB$.'], [mlb_w_deg(180 - 2 * $t), 'Triangle $OAB$ has $\\angle AOB = ' . (2 * $t) . '^\\circ$; the base angles share what is left.'], [mlb_w_deg(90 + $t), 'The radius $OA$ is perpendicular to the tangent: $\\angle OAB = 90^\\circ - ' . $t . '^\\circ$.']],
            ['The radius $OA$ is perpendicular to the tangent, so $\\angle OAB = 90^\\circ - ' . $t . '^\\circ = ' . (90 - $t) . '^\\circ$.', '$OA = OB$, so $\\angle OBA = \\angle OAB = ' . (90 - $t) . '^\\circ$.'],
            'Where does the radius meet the tangent, and at what angle?', 100, 'reasoning');
    };
    // Locus: the perpendicular bisector as an equation.
    $f['MC-080'][] = static function (MlbRng $r) {
        do { $x1 = $r->int(-5, 5); $y1 = $r->int(-5, 5); $dx = 2 * $r->int(-3, 3); $dy = 2 * $r->int(-3, 3); } while ($dx === 0 || $dy === 0 || abs($dx) === abs($dy) || (($x1 + $dx) ** 2 + ($y1 + $dy) ** 2 - $x1 * $x1 - $y1 * $y1) === 0);
        $x2 = $x1 + $dx; $y2 = $y1 + $dy; $c = $x2 * $x2 + $y2 * $y2 - $x1 * $x1 - $y1 * $y1; $mx = intdiv($x1 + $x2, 2); $my = intdiv($y1 + $y2, 2);
        return mlb_waec($r, 'A point $P$ moves so that it is always the same distance from $A(' . $x1 . ', ' . $y1 . ')$ as from $B(' . $x2 . ', ' . $y2 . ')$. Find the equation of the locus of $P$.', mlb_w_line(2 * $dx, 2 * $dy, $c),
            [[mlb_w_line($dy, -$dx, $dy * $x1 - $dx * $y1), 'That is the line $AB$ itself; the locus crosses $AB$ at right angles.'], [mlb_w_line(2 * $dx, 2 * $dy, 2 * ($dx * $x1 + $dy * $y1)), 'That is perpendicular to $AB$ through $A$; the locus passes through the MIDPOINT of $AB$.'],
             [mlb_w_line(2 * $dx, 2 * $dy, -$c), 'Check the sign of the constant: the midpoint $(' . $mx . ', ' . $my . ')$ must lie on the locus.'], [mlb_w_line($dx, $dy, 0), 'The locus passes through the midpoint of $AB$, not the origin.']],
            ['$PA^2 = PB^2$: $(x - ' . mlb_w_c($x1) . ')^2 + (y - ' . mlb_w_c($y1) . ')^2 = (x - ' . mlb_w_c($x2) . ')^2 + (y - ' . mlb_w_c($y2) . ')^2$.', 'The squares cancel, leaving ' . mlb_w_line(2 * $dx, 2 * $dy, $c) . ': the perpendicular bisector of $AB$, through $(' . $mx . ', ' . $my . ')$.'],
            'Equal distances: set $PA^2 = PB^2$.', 110, 'reasoning');
    };
    // A wire bent from a square into a circle.
    $f['MC-081'][] = static function (MlbRng $r) {
        $j = $r->int(1, 9); $s = 11 * $j; $rr = 7 * $j; $A = 154 * $j * $j; $thing = $r->pick(['wire', 'string', 'thin rod']);
        return mlb_waec($r, 'A piece of ' . $thing . ' in the shape of a square of side ' . $s . ' cm is straightened and bent into a circle. Find the area of the circle. (Take $\\pi = \\frac{22}{7}$.)', $A . ' cm²',
            [[($s * $s) . ' cm²', 'The LENGTH of wire stays the same, not the area.'], [(4 * $A) . ' cm²', 'The circumference $2\\pi r$ gives the RADIUS, $' . $rr . '$ cm; that used the diameter.'], [(4 * $s) . ' cm²', 'That is the length of the wire.'], [mlb_rd(22 / 7 * $s * $s / 4, 1) . ' cm²', 'Find the radius from the circumference first.']],
            ['Length of wire $= 4 \\times ' . $s . ' = ' . (4 * $s) . '$ cm $= 2\\pi r$, so $r = ' . (4 * $s) . ' \\times \\frac{7}{44} = ' . $rr . '$ cm.', 'Area $= \\frac{22}{7} \\times ' . $rr . '^2 = ' . $A . '$ cm².'],
            'What stays the same when the wire is bent?', 90, 'reasoning');
    };
    // Isosceles trapezium: height by Pythagoras, then the area.
    $f['MC-082'][] = static function (MlbRng $r) {
        [$e, $h, $sl] = $r->pick([[3, 4, 5], [4, 3, 5], [5, 12, 13], [6, 8, 10], [8, 6, 10], [8, 15, 17], [9, 12, 15], [12, 5, 13]]); $a = $r->int(4, 20); $b = $a + 2 * $e; $A = intdiv(($a + $b) * $h, 2);
        return mlb_waec($r, 'The parallel sides of an isosceles trapezium are ' . $a . ' cm and ' . $b . ' cm, and each of the slanting sides is ' . $sl . ' cm. Find its area.', $A . ' cm²',
            [[mlb_dec(($a + $b) * $sl / 2) . ' cm²', 'The slanting side is not the height: the height is perpendicular to the parallel sides.'], [(($a + $b) * $h) . ' cm²', 'The formula halves the sum of the parallel sides.'], [mlb_dec(($a + $b) * $e / 2) . ' cm²', 'The overhang on each side is ' . $e . ' cm; the height is the other side of that right-angled triangle.'], [($b * $h) . ' cm²', 'Use the MEAN of the parallel sides.']],
            ['Each end overhangs by $\\frac{' . $b . ' - ' . $a . '}{2} = ' . $e . '$ cm, so the height is $\\sqrt{' . $sl . '^2 - ' . $e . '^2} = ' . $h . '$ cm.', 'Area $= \\frac{1}{2}(' . $a . ' + ' . $b . ') \\times ' . $h . ' = ' . $A . '$ cm².'],
            'Drop a perpendicular from a top corner.', 100, 'reasoning');
    };
    // A path round a circular lawn.
    $f['MC-083'][] = static function (MlbRng $r) {
        do { $rr = $r->int(3, 30); $w = $r->int(1, 5); } while (($w * (2 * $rr + $w)) % 7 !== 0);
        $A = intdiv(22 * $w * (2 * $rr + $w), 7);
        return mlb_waec($r, 'A circular lawn of radius ' . $rr . ' m is surrounded by a path ' . $w . ' m wide. Find the area of the path. (Take $\\pi = \\frac{22}{7}$.)', $A . ' m²',
            [[mlb_rd(22 / 7 * ($rr + $w) ** 2, 1) . ' m²', 'That is the area of lawn AND path; take the lawn away.'], [mlb_rd(22 / 7 * $w * $w, 1) . ' m²', 'The path is a ring, not a circle of radius ' . $w . ' m.'], [mlb_rd(2 * 22 / 7 * $rr * $w, 1) . ' m²', 'Circumference × width misses the outer part of the ring.'], [mlb_rd(22 / 7 * (($rr + 2 * $w) ** 2 - $rr * $rr), 1) . ' m²', 'The path adds ' . $w . ' m to the radius, not ' . (2 * $w) . ' m.']],
            ['Outer radius $= ' . ($rr + $w) . '$ m.', 'Path $= \\frac{22}{7}(' . ($rr + $w) . '^2 - ' . $rr . '^2) = \\frac{22}{7} \\times ' . ($w * (2 * $rr + $w)) . ' = ' . $A . '$ m².'],
            'Big circle minus small circle.', 90);
    };
    // Shaded region: a square minus four quarter circles.
    $f['MC-083'][] = static function (MlbRng $r) {
        $k = $r->int(1, 8); $s = 14 * $k; $q = 154 * $k * $k; $sh = $s * $s - $q; $thing = $r->pick(['a square tile', 'a square garden plan', 'a square piece of cloth']);
        return mlb_waec($r, 'In ' . $thing . ' of side ' . $s . ' cm, a quarter circle of radius ' . intdiv($s, 2) . ' cm is drawn at each corner, centred on that corner. Find the area of the part of the square outside the four quarter circles. (Take $\\pi = \\frac{22}{7}$.)', $sh . ' cm²',
            [[$q . ' cm²', 'That is the area of the four quarter circles; the question asks for the rest.'], [($s * $s - intdiv($q, 4)) . ' cm²', 'There are FOUR quarter circles, together one whole circle.'], [mlb_rd($s * $s - 3.14 * ($s / 2) ** 2, 2) . ' cm²', 'The question says to take $\\pi = \\frac{22}{7}$, not 3.14.'], [($s * $s - 44 * $k) . ' cm²', 'That subtracts a circumference, not an area.']],
            ['Four quarter circles of radius ' . intdiv($s, 2) . ' cm make one circle: $\\frac{22}{7} \\times ' . intdiv($s, 2) . '^2 = ' . $q . '$ cm².', 'Outside them: $' . $s . '^2 - ' . $q . ' = ' . $sh . '$ cm².'],
            'Four quarters make a whole.', 90, 'reasoning');
    };
    // Sector rolled into a cone: then the height.
    $f['MC-084'][] = static function (MlbRng $r) {
        $k = $r->int(1, 6); [$rr, $h] = $r->pick([[3 * $k, 4 * $k], [4 * $k, 3 * $k]]); $l = 5 * $k; $th = intdiv(360 * $rr, $l);
        return mlb_waec($r, 'A sector of a circle of radius ' . $l . ' cm with an angle of ' . $th . '° is folded to form a cone. Find the height of the cone.', $h . ' cm',
            [[$rr . ' cm', 'That is the base radius of the cone; the height needs one more step.'], [($l - $rr) . ' cm', 'Use Pythagoras with the slant height ' . $l . ' cm as the hypotenuse.'], ['$' . mlb_w_rt($l * $l + $rr * $rr) . '$ cm', 'The slant height is the hypotenuse: subtract the squares.'], [mlb_dec(2 * $rr) . ' cm', 'The arc becomes the circumference $2\\pi r$, which gives the radius, not the diameter.']],
            ['The arc becomes the base circle: $\\frac{' . $th . '}{360} \\times 2\\pi \\times ' . $l . ' = 2\\pi r$, so $r = ' . $rr . '$ cm.', 'The radius of the sector is the slant height: $h = \\sqrt{' . $l . '^2 - ' . $rr . '^2} = ' . $h . '$ cm.'],
            'The arc of the sector becomes the base circumference.', 110, 'reasoning');
    };
    // Curved surface of a cone from its radius and height.
    $f['MC-084'][] = static function (MlbRng $r) {
        [$rr, $h, $l] = $r->pick([[7, 24, 25], [14, 48, 50], [21, 20, 29], [21, 28, 35], [21, 72, 75], [28, 45, 53], [35, 12, 37], [28, 21, 35], [42, 40, 58], [42, 56, 70], [56, 42, 70], [63, 16, 65], [63, 60, 87], [70, 24, 74], [35, 84, 91]]); $S = intdiv(22 * $rr * $l, 7);
        return mlb_waec($r, 'A cone has base radius ' . $rr . ' cm and vertical height ' . $h . ' cm. Find its curved surface area. (Take $\\pi = \\frac{22}{7}$.)', mlb_p($S) . ' cm²',
            [[mlb_p(intdiv(22 * $rr * $h, 7)) . ' cm²', 'The curved surface uses the SLANT height $l$, not the vertical height.'], [mlb_p($S + intdiv(22 * $rr * $rr, 7)) . ' cm²', 'That adds the base: the curved surface alone is $\\pi r l$.'], [mlb_p(2 * $S) . ' cm²', 'The curved surface is $\\pi r l$, not $2\\pi r l$.'], [mlb_p(intdiv(22 * $rr * $rr * $h, 21)) . ' cm³', 'That is the volume.']],
            ['Slant height $l = \\sqrt{' . $rr . '^2 + ' . $h . '^2} = ' . $l . '$ cm.', 'Curved surface $= \\pi r l = \\frac{22}{7} \\times ' . $rr . ' \\times ' . $l . ' = ' . mlb_n($S) . '$ cm².'],
            'Find the slant height first.', 90);
    };
    // Water poured from a cylinder into a rectangular tank.
    $f['MC-085'][] = static function (MlbRng $r) {
        do { $rr = $r->pick([7, 14]); $h = $r->int(5, 30); [$a, $b] = $r->pick([[11, 14], [22, 7], [14, 22], [28, 11], [22, 14], [44, 7], [11, 28]]); $V = intdiv(22 * $rr * $rr * $h, 7); } while ($V % ($a * $b) !== 0);
        $dd = intdiv($V, $a * $b);
        return mlb_waec($r, 'A cylindrical tin of radius ' . $rr . ' cm and height ' . $h . ' cm is full of water. All the water is poured into an empty rectangular tank whose base is ' . $a . ' cm by ' . $b . ' cm. How deep is the water in the tank? (Take $\\pi = \\frac{22}{7}$.)', $dd . ' cm',
            [[(4 * $dd) . ' cm', 'The radius is ' . $rr . ' cm; that used the diameter.'], [mlb_rd(22 * $rr * $h / 7 / ($a * $b), 2) . ' cm', 'The radius must be SQUARED in $\\pi r^2 h$.'], [$h . ' cm', 'The depth changes: the bases have different areas.'], [mlb_dec($dd * 2) . ' cm', 'Divide the volume by the base area once.']],
            ['Volume $= \\frac{22}{7} \\times ' . $rr . '^2 \\times ' . $h . ' = ' . mlb_n($V) . '$ cm³.', 'Depth $= ' . mlb_n($V) . ' \\div (' . $a . ' \\times ' . $b . ') = ' . $dd . '$ cm.'],
            'The volume of water stays the same.', 100, 'reasoning');
    };
    // A cone melted into spheres.
    $f['MC-086'][] = static function (MlbRng $r) {
        do { $rr = $r->int(2, 12); $h = $r->int(4, 30); $s = $r->int(1, 3); } while (($rr * $rr * $h) % (4 * $s ** 3) !== 0 || $rr * $rr * $h < 8 * $s ** 3);
        $N = intdiv($rr * $rr * $h, 4 * $s ** 3);
        $w = [[(string)(3 * $N), 'The cone is ONE THIRD of $\\pi r^2 h$.'], [(string)(4 * $N), 'Both formulas have a fraction in front: the cone $\\frac{1}{3}$, the sphere $\\frac{4}{3}$.'], [(string)(2 * $N), 'That uses $\\frac{2}{3}\\pi r^3$, the volume of a HEMISPHERE.']];
        if ($s > 1) $w[] = [(string)($N * $s), 'The sphere\'s volume uses $r^3$, not $r^2$.'];
        if ((4 * $N) % 3 === 0) $w[] = [(string)intdiv(4 * $N, 3), 'The sphere is $\\frac{4}{3}\\pi r^3$: the $\\frac{4}{3}$ was left out.'];
        return mlb_waec($r, 'A solid cone of base radius ' . $rr . ' cm and height ' . $h . ' cm is melted down and made into solid spheres of radius ' . $s . ' cm, with no metal wasted. How many spheres are made?', (string)$N, $w,
            ['Cone: $\\frac{1}{3}\\pi \\times ' . $rr . '^2 \\times ' . $h . ' = \\frac{' . ($rr * $rr * $h) . '}{3}\\pi$. Sphere: $\\frac{4}{3}\\pi \\times ' . $s . '^3 = \\frac{' . (4 * $s ** 3) . '}{3}\\pi$.', 'Number $= ' . ($rr * $rr * $h) . ' \\div ' . (4 * $s ** 3) . ' = ' . $N . '$.'],
            'The total volume is unchanged; $\\pi$ cancels.', 100);
    };
    // Bearings: the angle at the turning point needs the back-bearing.
    $f['MC-087'][] = static function (MlbRng $r) {
        do { $al = 5 * $r->int(4, 32); $be = 5 * $r->int(1, 70); $back = $al + 180; $ang = abs($be - $back); if ($ang > 180) $ang = 360 - $ang; $diff = abs($be - $al); if ($diff > 180) $diff = 360 - $diff; } while ($ang < 20 || $ang > 160 || $diff === 90);
        return mlb_waec($r, 'The bearing of $B$ from $A$ is ' . mlb_w_brg($al) . ', and the bearing of $C$ from $B$ is ' . mlb_w_brg($be) . '. Find $\\angle ABC$.', mlb_w_deg($ang),
            [[mlb_w_deg($diff), 'The first bearing is measured at $A$, not at $B$: from $B$, the direction back to $A$ is ' . mlb_w_brg($back) . '.'], [mlb_w_deg(360 - $ang), 'That is the reflex angle at $B$.'], [mlb_w_deg(360 - $diff), 'Use the back-bearing of $A$ from $B$, ' . mlb_w_brg($back) . ', and take the angle inside the triangle.']],
            ['At $B$, the bearing of $A$ is the back-bearing: $' . $al . '^\\circ + 180^\\circ = ' . $back . '^\\circ$.', 'Between the directions ' . mlb_w_brg($back) . ' (to $A$) and ' . mlb_w_brg($be) . ' (to $C$) the angle is $' . $ang . '^\\circ$.'],
            'Stand at $B$: on what bearing is $A$?', 110, 'reasoning');
    };
    // Map scale and area.
    $f['MC-088'][] = static function (MlbRng $r) {
        [$sc, $km] = $r->pick([[50000, 0.5], [20000, 0.2], [25000, 0.25], [10000, 0.1], [200000, 2], [40000, 0.4]]); $a = $r->int(2, 40);
        $A = $a * $km * $km;
        return mlb_waec($r, 'On a map drawn to a scale of 1 : ' . mlb_p($sc) . ', a farm has an area of ' . $a . ' cm². What is the actual area of the farm in km²?', mlb_dec($A) . ' km²',
            [[mlb_dec($a * $km) . ' km²', 'Areas scale by the SQUARE of the length scale: 1 cm² stands for $' . mlb_dec($km) . '^2$ km².'], [mlb_dec($A * 100) . ' km²', 'Check the conversion: 1 km = 100,000 cm.'], [mlb_dec($a * $km * $km / 100) . ' km²', 'Check the conversion: 1 km = 100,000 cm.']],
            ['1 cm on the map is ' . mlb_p($sc) . ' cm $= ' . mlb_dec($km) . '$ km.', 'So 1 cm² is $' . mlb_dec($km) . ' \\times ' . mlb_dec($km) . ' = ' . mlb_dec($km * $km) . '$ km², and ' . $a . ' cm² is $' . mlb_dec($A) . '$ km².'],
            'A square centimetre on the map is a square on the ground.', 90, 'reasoning');
    };
    // Two transformations in sequence.
    $f['MC-089'][] = static function (MlbRng $r) {
        do { $a = $r->nz(-7, 7); $b = $r->nz(-7, 7); } while (abs($a) === abs($b));
        $pt = static fn(int $x, int $y) => '$(' . $x . ', ' . $y . ')$';
        return mlb_waec($r, 'The point $P(' . $a . ', ' . $b . ')$ is reflected in the line $y = x$, and its image is then rotated through $90^\\circ$ anticlockwise about the origin. Find the final image.', $pt(-$a, $b),
            [[$pt($a, -$b), 'That rotates first and then reflects: the order matters.'], [$pt($b, $a), 'That is only the reflection.'], [$pt(-$b, $a), 'That is only the rotation, applied to $P$.'], [$pt($b, -$a), 'Anticlockwise $90^\\circ$ sends $(x, y)$ to $(-y, x)$; that went clockwise.']],
            ['Reflection in $y = x$: $(' . $a . ', ' . $b . ') \\to (' . $b . ', ' . $a . ')$.', 'Rotation $90^\\circ$ anticlockwise: $(x, y) \\to (-y, x)$, so $(' . $b . ', ' . $a . ') \\to (' . (-$a) . ', ' . $b . ')$.'],
            'Do the transformations in the order given.', 90, 'reasoning');
    };
    // The space diagonal of a cuboid.
    $f['MC-090'][] = static function (MlbRng $r) {
        [$a, $b, $c, $d] = $r->pick([[1, 2, 2, 3], [2, 3, 6, 7], [1, 4, 8, 9], [2, 6, 9, 11], [4, 4, 7, 9], [6, 6, 7, 11], [3, 4, 12, 13], [2, 10, 11, 15], [8, 9, 12, 17], [6, 13, 18, 23]]); $k = $r->int(1, 3); $a *= $k; $b *= $k; $c *= $k; $d *= $k;
        return mlb_waec($r, 'A box (cuboid) measures ' . $a . ' cm by ' . $b . ' cm by ' . $c . ' cm. What is the length of the longest straight rod that fits inside it?', $d . ' cm',
            [['$' . mlb_w_rt($b * $b + $c * $c) . '$ cm', 'That is the diagonal of the largest face; the rod can go corner to opposite corner through the box.'], [($a + $b + $c) . ' cm', 'Lengths at right angles combine by Pythagoras, not by adding.'], [$c . ' cm', 'The longest edge is not the longest line in the box.'], ['$' . mlb_w_rt($a * $a + $b * $b) . '$ cm', 'That is a face diagonal.']],
            ['Diagonal of the base: $\\sqrt{' . $a . '^2 + ' . $b . '^2}$. Then up the height: $\\sqrt{' . $a . '^2 + ' . $b . '^2 + ' . $c . '^2} = \\sqrt{' . ($d * $d) . '} = ' . $d . '$ cm.'],
            'Use Pythagoras twice.', 90, 'reasoning');
    };

    /* ══ GRAPHS & FUNCTIONS — objective ═════════════════════════════════════ */

    // Distance from a velocity–time graph.
    $f['MC-092'][] = static function (MlbRng $r) {
        do { $v = 2 * $r->int(5, 15); $t1 = $r->int(2, 12); $t2 = $r->int(5, 30); $t3 = $r->int(2, 12); } while (($v * ($t1 + $t3)) % 2 !== 0 || $t1 === $t3 || $v > 5 * $t1 || $v > 7 * $t3);   // a car, not a rocket: at most 5 m/s² up, 7 m/s² braking
        $D = intdiv($v * ($t1 + $t3), 2) + $v * $t2;
        return mlb_waec($r, 'A car starts from rest and accelerates uniformly to ' . $v . ' m/s in ' . $t1. ' s. It keeps that speed for ' . $t2 . ' s and then slows uniformly to rest in ' . $t3 . ' s. Using the velocity–time graph of the journey, find the total distance travelled.', mlb_p($D) . ' m',
            [[mlb_p($v * ($t1 + $t2 + $t3)) . ' m', 'That is the rectangle; the two sloping ends are triangles, half as much.'], [mlb_p($v * $t2) . ' m', 'The car also moves while it speeds up and slows down.'], [mlb_p(intdiv($v * ($t1 + $t3), 2)) . ' m', 'That is only the speeding-up and slowing-down parts.'], [mlb_dec($v * ($t1 + $t2 + $t3) / 2) . ' m', 'Only the two ends are triangles; the middle is a rectangle.']],
            ['The distance is the area under the graph, a trapezium.', '$\\frac{1}{2} \\times ' . $t1 . ' \\times ' . $v . ' + ' . $t2 . ' \\times ' . $v . ' + \\frac{1}{2} \\times ' . $t3 . ' \\times ' . $v . ' = ' . mlb_n($D) . '$ m.'],
            'Distance is the area under a velocity–time graph.', 100);
    };
    // A missing coordinate from a gradient.
    $f['MC-093'][] = static function (MlbRng $r) {
        do { $p = $r->int(-5, 5); $q = $r->int(-6, 6); $rx = $r->int(-5, 8); $m = $r->nz(-4, 4); } while ($rx === $p || abs($rx - $p) === 1 || $rx + $p === 0 || $p === 0 || $q === 0);
        $k = $q + $m * ($rx - $p);
        $w = [[(string)($q - $m * ($rx - $p)), 'Gradient is $\\frac{y_2 - y_1}{x_2 - x_1}$: the rise has the same sign as $m$ times the run.'], [(string)($m * ($rx - $p)), 'That is the rise only; add it to the starting $y$, ' . $q . '.'], [(string)($q + $m * ($rx + $p)), 'The run is $' . $rx . ' - (' . $p . ')$, a difference.']];
        if (($rx - $p) % $m === 0) $w[] = [(string)($q + intdiv($rx - $p, $m)), 'Gradient is rise ÷ run, so the rise is gradient × run.'];
        $w[] = [(string)($q + $m * $rx), 'The run is the CHANGE in $x$, $' . $rx . ' - (' . $p . ')$, not ' . $rx . '.'];
        $w[] = [(string)($m * ($rx - $p) - $q), 'The rise is $k - ' . ($q < 0 ? '(' . $q . ')' : $q) . '$: add ' . $q . ' to the rise, do not subtract.'];
        return mlb_waec($r, 'The line through $(' . $p . ', ' . $q . ')$ and $(' . $rx . ', k)$ has gradient ' . $m . '. Find $k$.', (string)$k, $w,
            ['$\\frac{k - ' . ($q < 0 ? '(' . $q . ')' : $q) . '}{' . $rx . ' - ' . ($p < 0 ? '(' . $p . ')' : $p) . '} = ' . $m . '$.', '$k = ' . $q . ' + ' . $m . ' \\times ' . ($rx - $p) . ' = ' . $k . '$.'],
            'Write the gradient formula with $k$ in it.', 75);
    };
    // A straight-line model: the fixed part from two readings.
    $f['MC-094'][] = static function (MlbRng $r) {
        do { $F = 500 * $r->int(2, 16); $rt = 250 * $r->int(2, 12); $h1 = $r->int(1, 5); $h2 = $h1 + $r->int(2, 6); } while ($F === $rt);
        $X1 = $F + $rt * $h1; $X2 = $F + $rt * $h2;
        return mlb_waec($r, 'A plumber charges a fixed call-out fee plus a fixed amount for each hour worked. A ' . $h1 . '-hour job costs ' . mlb_x_naira($X1) . ' and ' . (in_array($h2, [8, 11], true) ? 'an ' : 'a ') . $h2 . '-hour job costs ' . mlb_x_naira($X2) . '. What is the call-out fee?', mlb_x_naira($F),
            [[mlb_x_naira($rt), 'That is the charge per hour, the gradient of the line.'], [mlb_w_nr($X1 / $h1), 'That shares the whole charge over the hours, as if there were no fixed fee.'], [mlb_x_naira($X2 - $X1), 'That is the cost of the extra ' . ($h2 - $h1) . ' hours.'], [mlb_x_naira($F + $rt), 'That is the cost of a 1-hour job.'], [mlb_w_nr($X1 - ($X2 - $X1) / ($h2 + $h1) * $h1), 'The hourly charge is the extra cost divided by the EXTRA hours, ' . ($h2 - $h1) . '.']],
            ['The extra ' . ($h2 - $h1) . ' hours cost $' . mlb_n($X2) . ' - ' . mlb_n($X1) . ' = ' . mlb_n($X2 - $X1) . '$, so each hour costs ' . mlb_x_naira($rt) . '.', 'Fee $= ' . mlb_n($X1) . ' - ' . $h1 . ' \\times ' . mlb_n($rt) . ' = ' . mlb_n($F) . '$.'],
            'The difference between the two jobs is all hourly charge.', 90, 'reasoning');
    };
    // A line perpendicular to a given line through a given point.
    $f['MC-095'][] = static function (MlbRng $r) {
        do { $p = $r->nz(-5, 5); $q = $r->nz(-5, 5); $c = $r->int(-12, 12); $a = $r->int(-6, 6); $b = $r->int(-6, 6); } while (abs($p) === abs($q) || mlb_gcd($p, $q) !== 1 || $c === 0 || $q * $a - $p * $b === 0 || $c === $q * $a - $p * $b);
        return mlb_waec($r, 'Find the equation of the line through $(' . $a . ', ' . $b . ')$ that is perpendicular to $' . mlb_lterm($p, 'x') . mlb_sterm($q, 'y') . ' = ' . $c . '$.', mlb_w_line($q, -$p, $q * $a - $p * $b),
            [[mlb_w_line($p, $q, $p * $a + $q * $b), 'That line is PARALLEL to the given one.'], [mlb_w_line($q, $p, $q * $a + $p * $b), 'The perpendicular gradient is $-\\frac{1}{m}$: invert AND change the sign.'], [mlb_w_line($q, -$p, -($q * $a - $p * $b)), 'Check that $(' . $a . ', ' . $b . ')$ lies on it.'], [mlb_w_line($q, -$p, $c), 'The constant must come from the point $(' . $a . ', ' . $b . ')$, not from the old line.']],
            ['The given line has gradient $' . mlb_ftex(-$p, $q) . '$, so a perpendicular has gradient $' . mlb_ftex($q, $p) . '$.', 'Through $(' . $a . ', ' . $b . ')$: ' . mlb_w_line($q, -$p, $q * $a - $p * $b) . '.'],
            'Perpendicular gradients multiply to $-1$.', 100);
    };
    // Midpoint used backwards, then a length.
    $f['MC-096'][] = static function (MlbRng $r) {
        /* B's distance from the origin is a wrong option. When it is a whole number it is printed as one, like the
           others, and a point that makes it equal another option (or the answer) is drawn again (exam review, 18 Dec
           2026: "$10$ units" beside "10 units", both correct, one marked wrong). */
        do {
            [$u, $v, $h] = $r->pick([[3, 4, 5], [4, 3, 5], [5, 12, 13], [12, 5, 13], [6, 8, 10], [8, 6, 10], [8, 15, 17]]); $su = $r->pick([1, -1]); $sv = $r->pick([1, -1]);
            $a1 = $r->int(-6, 6); $a2 = $r->int(-6, 6); $m1 = $a1 + $su * $u; $m2 = $a2 + $sv * $v; $b1 = 2 * $m1 - $a1; $b2 = 2 * $m2 - $a2;
            $d2 = $b1 * $b1 + $b2 * $b2; $rt = (int)round(sqrt($d2)); $whole = $rt * $rt === $d2;
        } while ($d2 === 0 || ($whole && in_array($rt, [$h, 2 * $h, 4 * $h, 2 * ($u + $v)], true)));
        $oText = $whole ? $rt . ' units' : '$' . mlb_w_rt($d2) . '$ units';
        return mlb_waec($r, '$M(' . $m1 . ', ' . $m2 . ')$ is the midpoint of the line segment $AB$, and $A$ is the point $(' . $a1 . ', ' . $a2 . ')$. Find $|AB|$.', (2 * $h) . ' units',
            [[$h . ' units', 'That is $|AM|$, half of $AB$.'], [(4 * $h) . ' units', '$AB$ is twice $AM$, not four times.'], [$oText, 'That is the distance of $B$ from the origin.'], [($u + $v) * 2 . ' units', 'Combine the steps by Pythagoras, not by adding.']],
            ['$B = (2 \\times ' . $m1 . ' - ' . ($a1 < 0 ? '(' . $a1 . ')' : $a1) . ', 2 \\times ' . $m2 . ' - ' . ($a2 < 0 ? '(' . $a2 . ')' : $a2) . ') = (' . $b1 . ', ' . $b2 . ')$.', '$|AB| = \\sqrt{' . (2 * $u) . '^2 + ' . (2 * $v) . '^2} = ' . (2 * $h) . '$.'],
            'Find $B$ first — or double $|AM|$.', 90);
    };
    // Linear programming: the best corner.
    $f['MC-097'][] = static function (MlbRng $r) {
        do { $s = $r->int(6, 15); $t = $r->int(2, $s - 2); $a = $r->int(2, 9); $b = $r->int(1, 9); $vals = [$a * $t, $a * $t + $b * ($s - $t), $b * $s]; } while ($a === $b || count(array_unique($vals)) < 3);
        $mx = max($vals);
        $w = []; foreach ([['(' . $t . ', 0)', $a * $t], ['(' . $t . ', ' . ($s - $t) . ')', $a * $t + $b * ($s - $t)], ['(0, ' . $s . ')', $b * $s]] as [$pt, $v]) if ($v !== $mx) $w[] = [(string)$v, 'That is the value at the corner $' . $pt . '$, not the largest.'];
        $w[] = [(string)($a * $s + $b * $s), 'The point $(' . $s . ', ' . $s . ')$ is outside the region: $x + y \\le ' . $s . '$.'];
        $w[] = [(string)($a * $t + $b * $s), 'The point $(' . $t . ', ' . $s . ')$ is outside the region.'];
        return mlb_waec($r, 'Find the maximum value of $P = ' . $a . 'x + ' . mlb_lterm($b, 'y') . '$ subject to $x \\ge 0$, $y \\ge 0$, $x + y \\le ' . $s . '$ and $x \\le ' . $t . '$.', (string)$mx, $w,
            ['The region is a quadrilateral with corners $(0, 0)$, $(' . $t . ', 0)$, $(' . $t . ', ' . ($s - $t) . ')$ and $(0, ' . $s . ')$.', '$P$ there: 0, ' . $vals[0] . ', ' . $vals[1] . ', ' . $vals[2] . '. The maximum is ' . $mx . '.'],
            'The maximum of a linear expression is at a corner of the region.', 110, 'reasoning');
    };
    // Turning point from the roots.
    $f['MC-098'][] = static function (MlbRng $r) {
        do { $p = $r->int(-7, 5); $q = $p + 2 * $r->int(1, 5); } while ($p + $q === 0 || $p * $q === -((($q - $p) / 2) ** 2));
        $h = intdiv($p + $q, 2); $k = -((($q - $p) / 2) ** 2); $k = (int)$k; $pt = static fn($x, $y) => '$(' . $x . ', ' . $y . ')$';
        return mlb_waec($r, 'The curve $y = (x' . mlb_sterm(-$p) . ')(x' . mlb_sterm(-$q) . ')$ is a parabola. Find the coordinates of its turning point.', $pt($h, $k),
            [[$pt($h, -$k), 'The parabola opens upwards and crosses the $x$-axis, so its lowest point is BELOW the axis.'], [$pt(-$h, $k), 'The roots are $x = ' . $p . '$ and $x = ' . $q . '$: the turning point is halfway between them.'], [$pt($h, $p * $q), 'That is where the curve crosses the $y$-axis.'], [$pt(0, $p * $q), 'That is the $y$-intercept.']],
            ['The roots are $' . $p . '$ and $' . $q . '$; by symmetry the turning point is at $x = \\frac{' . $p . ' + ' . $q . '}{2} = ' . $h . '$.', '$y = (' . $h . mlb_sterm(-$p) . ')(' . $h . mlb_sterm(-$q) . ') = ' . $k . '$.'],
            'A parabola is symmetric about the line halfway between its roots.', 90, 'reasoning');
    };
    // Which line solves a second equation from the graph of the first?
    $f['MC-099'][] = static function (MlbRng $r) {
        do { $b1 = $r->int(-5, 5); $c1 = $r->int(-8, 8); $b2 = $r->int(-6, 6); $c2 = $r->int(-8, 8); } while ($b1 === $b2 || $c1 === $c2 || $b1 - $b2 === $b1 + $b2 || $b1 === -$b2 || $b2 * $b2 < 4 * $c2);
        $m = $b1 - $b2; $c = $c1 - $c2; $ln = static fn(int $m, int $c) => '$y = ' . ($m === 0 ? (string)$c : mlb_lterm($m, 'x') . mlb_sterm($c)) . '$';
        return mlb_waec($r, 'The graph of $y = ' . mlb_poly([1, $b1, $c1]) . '$ has been drawn. Which straight line must be drawn on the same axes to solve $' . mlb_poly([1, $b2, $c2]) . ' = 0$?', $ln($m, $c),
            [[$ln(-$m, -$c), 'Subtract the new equation FROM the curve: $y - 0 = (' . mlb_poly([1, $b1, $c1]) . ') - (' . mlb_poly([1, $b2, $c2]) . ')$.'], [$ln($m, -$c), 'Check the constant: $' . $c1 . ' - (' . $c2 . ') = ' . $c . '$.'], [$ln($b1 + $b2, $c1 + $c2), 'The two expressions are subtracted, not added.'], [$ln(-$m, $c), 'Check the $x$ term: $' . $b1 . 'x - (' . $b2 . 'x) = ' . $m . 'x$.']],
            ['$' . mlb_poly([1, $b2, $c2]) . ' = 0$ means $x^2 = ' . mlb_poly([-$b2, -$c2]) . '$; so $y = ' . mlb_poly([1, $b1, $c1]) . ' = ' . mlb_poly([-$b2, -$c2]) . mlb_sterm($b1, 'x') . mlb_sterm($c1) . '$.', 'The line is ' . $ln($m, $c) . ': the solutions are the $x$-values where it meets the curve.'],
            'Make the curve\'s expression appear in the new equation.', 110, 'reasoning');
    };
    // Composite function solved backwards.
    $f['MC-100'][] = static function (MlbRng $r) {
        do { $a = $r->pick([2, 3, -2]); $b = $r->nz(-6, 6); $x = $r->int(-6, 8); } while ($x === 0 || $a * $x + $b === $x);
        $fx = $a * $x + $b; $K = $a * $fx + $b;
        $w = [[(string)$fx, 'That solves $f(x) = ' . $K . '$ once; $f$ is applied twice.'], [(string)($a * $K + $b), 'That is $f(' . $K . ')$: the question gives the output and asks for the input.'], [(string)($K - $a * $b - $b), 'After collecting, divide by $' . ($a * $a) . '$.']];
        if (($K - $b) % ($a * $a) === 0) $w[] = [(string)intdiv($K - $b, $a * $a), '$f(f(x)) = ' . ($a * $a) . 'x' . mlb_sterm($a * $b + $b) . '$: the constant is ' . ($a * $b + $b) . ', not ' . $b . '.'];
        return mlb_waec($r, 'If $f(x) = ' . mlb_lterm($a, 'x') . mlb_sterm($b) . '$, find $x$ such that $f(f(x)) = ' . $K . '$.', (string)$x, $w,
            ['$f(f(x)) = ' . $a . '(' . mlb_lterm($a, 'x') . mlb_sterm($b) . ')' . mlb_sterm($b) . ' = ' . ($a * $a) . 'x' . mlb_sterm($a * $b + $b) . '$.', '$' . ($a * $a) . 'x' . mlb_sterm($a * $b + $b) . ' = ' . $K . '$, so $x = ' . $x . '$.'],
            'Find $f(f(x))$ as an expression first.', 90, 'reasoning');
    };

    /* ══ STATISTICS & TRIGONOMETRY — objective ══════════════════════════════ */

    // From tan to sin + cos.
    $f['MC-111'][] = static function (MlbRng $r) {
        [$a, $b, $c] = $r->pick([[3, 4, 5], [4, 3, 5], [5, 12, 13], [12, 5, 13], [8, 15, 17], [15, 8, 17], [7, 24, 25], [24, 7, 25], [20, 21, 29], [21, 20, 29], [9, 40, 41], [40, 9, 41], [12, 35, 37], [35, 12, 37], [11, 60, 61], [60, 11, 61], [28, 45, 53], [45, 28, 53]]);
        return mlb_waec($r, 'If $\\tan\\theta = \\frac{' . $a . '}{' . $b . '}$ and $\\theta$ is acute, find $\\sin\\theta + \\cos\\theta$.', mlb_w_fr($a + $b, $c),
            [[mlb_w_fr($a + $b, $b), 'Sine and cosine divide by the HYPOTENUSE, ' . $c . ', found by Pythagoras.'], [mlb_w_fr($a + $b, $c * $c), 'The hypotenuse is $\\sqrt{' . $a . '^2 + ' . $b . '^2} = ' . $c . '$, not ' . ($c * $c) . '.'], [mlb_w_fr(abs($a - $b), $c), 'That is the difference of the two ratios.'], [mlb_w_fr($a + $b, $a), 'Sine and cosine divide by the hypotenuse.']],
            ['Draw a right-angled triangle with opposite ' . $a . ' and adjacent ' . $b . '; the hypotenuse is $\\sqrt{' . ($a * $a + $b * $b) . '} = ' . $c . '$.', '$\\sin\\theta + \\cos\\theta = \\frac{' . $a . '}{' . $c . '} + \\frac{' . $b . '}{' . $c . '} = ' . mlb_ftex($a + $b, $c) . '$.'],
            'Sketch the triangle and find the third side.', 75);
    };
    // A trig equation on 0°–360°: the right quadrants.
    $f['MC-112'][] = static function (MlbRng $r) {
        [$eq, $fnn, $pos, $al] = $r->pick([['2\\sin\\theta = 1', 'sin', true, 30], ['2\\sin\\theta + 1 = 0', 'sin', false, 30], ['2\\sin\\theta = \\sqrt{3}', 'sin', true, 60], ['2\\sin\\theta + \\sqrt{3} = 0', 'sin', false, 60], ['\\sqrt{2}\\sin\\theta + 1 = 0', 'sin', false, 45],
            ['2\\cos\\theta = 1', 'cos', true, 60], ['2\\cos\\theta + 1 = 0', 'cos', false, 60], ['2\\cos\\theta = \\sqrt{3}', 'cos', true, 30], ['2\\cos\\theta + \\sqrt{3} = 0', 'cos', false, 30], ['\\sqrt{2}\\cos\\theta = 1', 'cos', true, 45],
            ['\\tan\\theta = \\sqrt{3}', 'tan', true, 60], ['\\sqrt{3}\\tan\\theta + 1 = 0', 'tan', false, 30], ['\\tan\\theta + 1 = 0', 'tan', false, 45], ['\\sqrt{3}\\tan\\theta = 1', 'tan', true, 30], ['\\tan\\theta + \\sqrt{3} = 0', 'tan', false, 60]]);
        $pairs = ['12' => [$al, 180 - $al, 'sine is positive'], '14' => [$al, 360 - $al, 'cosine is positive'], '13' => [$al, 180 + $al, 'tangent is positive'], '23' => [180 - $al, 180 + $al, 'cosine is negative'], '24' => [180 - $al, 360 - $al, 'tangent is negative'], '34' => [180 + $al, 360 - $al, 'sine is negative']];
        $key = ['sin' => $pos ? '12' : '34', 'cos' => $pos ? '14' : '23', 'tan' => $pos ? '13' : '24'][$fnn];
        $txt = static fn(array $pr) => '$' . $pr[0] . '^\\circ$ and $' . $pr[1] . '^\\circ$';
        $w = []; foreach ($r->shuffle(array_keys($pairs)) as $k2) if ($k2 !== $key) $w[] = [$txt($pairs[$k2]), 'Those are the angles where ' . $pairs[$k2][2] . '.'];
        return mlb_waec($r, 'Find the values of $\\theta$ between $0^\\circ$ and $360^\\circ$ for which $' . $eq . '$.', $txt($pairs[$key]), $w,
            ['The acute angle with that ratio is $' . $al . '^\\circ$.', 'The solutions are where ' . $pairs[$key][2] . ': ' . $txt($pairs[$key]) . '.'],
            'Find the acute angle, then the quadrants where the ratio has that sign.', 100, 'reasoning');
    };
    // Depression to two boats in line.
    $f['MC-113'][] = static function (MlbRng $r) {
        $m = $r->int(2, 20); $h = 3 * $m; [$x, $y] = $r->pick([[30, 60], [30, 45], [45, 60]]);
        $cot = [30 => [0, 3 * $m], 45 => [3 * $m, 0], 60 => [0, $m]];   // h·cot as p + q√3
        [$p1, $q1] = $cot[$x]; [$p2, $q2] = $cot[$y]; $fmt = static fn(int $p, int $q) => '$' . mlb_w_pq($p, $q) . '$ m';
        return mlb_waec($r, 'From the top of a cliff ' . $h . ' m high, the angles of depression of two boats, which are in a straight line with the foot of the cliff and on the same side of it, are $' . $x . '^\\circ$ and $' . $y . '^\\circ$. How far apart are the boats?', $fmt($p1 - $p2, $q1 - $q2),
            [[$fmt($p1 + $p2, $q1 + $q2), 'That adds the distances; both boats are on the SAME side of the cliff.'], [$fmt($p1, $q1), 'That is the distance of the farther boat from the foot of the cliff.'], [$fmt($p2, $q2), 'That is the distance of the nearer boat.']],
            ['Distance of a boat $= \\frac{\\text{height}}{\\tan(\\text{depression})}$: $\\frac{' . $h . '}{\\tan ' . $x . '^\\circ} = ' . mlb_w_pq($p1, $q1) . '$ and $\\frac{' . $h . '}{\\tan ' . $y . '^\\circ} = ' . mlb_w_pq($p2, $q2) . '$.', 'Apart: ' . str_replace(' m', '', $fmt($p1 - $p2, $q1 - $q2)) . ' m.'],
            'The angle of depression equals the angle of elevation from the boat.', 110, 'reasoning');
    };
    // Cosine rule with 60° or 120°.
    $f['MC-114'][] = static function (MlbRng $r) {
        [$a, $b, $c, $t] = $r->pick([[3, 5, 7, 120], [7, 8, 13, 120], [5, 16, 19, 120], [11, 24, 31, 120], [7, 33, 37, 120], [3, 8, 7, 60], [5, 8, 7, 60], [8, 15, 13, 60], [7, 15, 13, 60], [5, 21, 19, 60], [16, 21, 19, 60]]);
        $k = $r->int(1, 2); $a *= $k; $b *= $k; $c *= $k; $o = $t === 120 ? $a * $a + $b * $b - $a * $b : $a * $a + $b * $b + $a * $b;
        return mlb_waec($r, 'In triangle $PQR$, $|PQ| = ' . $a . '$ cm, $|PR| = ' . $b . '$ cm and $\\angle QPR = ' . $t . '^\\circ$. Find $|QR|$.', '$' . $c . '$ cm',
            [['$' . mlb_w_rt($o) . '$ cm', '$\\cos ' . $t . '^\\circ = ' . ($t === 120 ? '-' : '') . '\\frac{1}{2}$: check its sign.'], ['$' . mlb_w_rt($a * $a + $b * $b) . '$ cm', 'Pythagoras needs a right angle; use the cosine rule.'], ['$' . ($a + $b) . '$ cm', 'A side of a triangle is shorter than the other two together.']],
            ['$QR^2 = ' . $a . '^2 + ' . $b . '^2 - 2(' . $a . ')(' . $b . ')\\cos ' . $t . '^\\circ = ' . ($a * $a + $b * $b) . ($t === 120 ? ' + ' : ' - ') . ($a * $b) . ' = ' . ($c * $c) . '$.', '$QR = ' . $c . '$ cm.'],
            'Two sides and the angle between them: the cosine rule.', 90);
    };
    // Sine rule with exact values.
    $f['MC-114'][] = static function (MlbRng $r) {
        [$A, $B] = $r->pick([[30, 45], [45, 30], [30, 60], [60, 30], [45, 60], [60, 45], [30, 120], [120, 30], [30, 135], [135, 30], [45, 120], [120, 45]]);
        $val = static function (int $a, int $top, int $bot): array { [$n1, $d1, $s1] = mlb_w_sin($top); [$n2, $d2, $s2] = mlb_w_sin($bot); [$k, $m] = mlb_w_sqrt($s1 * $s2); return [$a * $n1 * $d2 * $k, $d1 * $n2 * $s2, $m]; };
        $tex = static function (array $v): string { [$num, $den, $m] = $v; $g = mlb_gcd($num, $den); $num = intdiv($num, $g); $den = intdiv($den, $g); $co = $den === 1 ? ($num === 1 && $m > 1 ? '' : (string)$num) : '\\frac{' . $num . '}{' . $den . '}'; return '$' . $co . ($m > 1 ? '\\sqrt{' . $m . '}' : '') . '$ cm'; };
        $a = 1; do { $a++; $v = $val($a, $B, $A); } while ($v[0] % $v[1] !== 0);
        $a *= $r->int(1, 4); $v = $val($a, $B, $A);
        return mlb_waec($r, 'In triangle $ABC$, $\\angle A = ' . $A . '^\\circ$, $\\angle B = ' . $B . '^\\circ$ and $|BC| = ' . $a . '$ cm. Find $|AC|$.', $tex($v),
            [[$tex($val($a, $A, $B)), 'The sine rule is $\\frac{b}{\\sin B} = \\frac{a}{\\sin A}$: the ratio was inverted.'], [$tex($val($a, $B, 90)), 'That is $a \\sin B$; divide by $\\sin A$ as well.'], [$tex($val($a, 90, $A)), 'That is $\\frac{a}{\\sin A}$; multiply by $\\sin B$ as well.'], [$tex([$a, 1, 1]), 'The sides are not equal: the angles opposite them are different.']],
            ['$AC$ is opposite $B$ and $BC$ is opposite $A$: $\\frac{AC}{\\sin ' . $B . '^\\circ} = \\frac{' . $a . '}{\\sin ' . $A . '^\\circ}$.', '$AC = \\frac{' . $a . ' \\sin ' . $B . '^\\circ}{\\sin ' . $A . '^\\circ} = ' . str_replace(['$', ' cm'], '', $tex($v)) . '$ cm.'],
            'Pair each side with the angle opposite it.', 100);
    };
    // Area of a parallelogram from two sides and an angle.
    $f['MC-115'][] = static function (MlbRng $r) {
        $t = $r->pick([30, 60, 120, 150]); $a = $r->int(3, 15); $b = 2 * $r->int(2, 8);
        [, , $s] = mlb_w_sin($t); $cs = $t < 90 ? 90 - $t : $t - 90; [, , $sc] = mlb_w_sin($cs);
        $q = static fn(int $num, int $den, int $rad) => '$' . ($den === 1 || $num % $den === 0 ? mlb_w_qr(intdiv($num, $den), $rad) : '\\frac{' . intdiv($num, mlb_gcd($num, $den)) . '}{' . intdiv($den, mlb_gcd($num, $den)) . '}' . ($rad > 1 ? '\\sqrt{' . $rad . '}' : '')) . '$ cm²';
        return mlb_waec($r, 'A parallelogram has adjacent sides of ' . $a . ' cm and ' . $b . ' cm, and one of its angles is $' . $t . '^\\circ$. Find its area.', $q($a * $b, 2, $s),
            [[$q($a * $b, 4, $s), 'That is the area of HALF the parallelogram — one of the two triangles a diagonal makes.'], [$q($a * $b, 2, $sc), 'The area uses the SINE of the angle, not the cosine.'], [$q($a * $b, 1, 1), 'The height is not the slanting side: multiply by $\\sin ' . $t . '^\\circ$.']],
            ['A diagonal splits it into two equal triangles, each $\\frac{1}{2}ab\\sin\\theta$.', 'Area $= ab\\sin ' . $t . '^\\circ = ' . $a . ' \\times ' . $b . ' \\times \\sin ' . $t . '^\\circ = ' . str_replace(['$', ' cm²'], '', $q($a * $b, 2, $s)) . '$ cm².'],
            'Area of a parallelogram $= ab\\sin\\theta$.', 90);
    };
    // A course change of 60°: the triangle's angle is 120°.
    $f['MC-116'][] = static function (MlbRng $r) {
        [$a, $b, $c] = $r->pick([[3, 5, 7], [5, 3, 7], [7, 8, 13], [8, 7, 13], [5, 16, 19], [16, 5, 19]]); $k = $r->int(1, 3); $a *= $k; $b *= $k; $c *= $k; $al = 10 * $r->int(1, 20);
        return mlb_waec($r, 'A boat sails ' . $a . ' km from a jetty on a bearing of ' . mlb_w_brg($al) . ', and then ' . $b . ' km on a bearing of ' . mlb_w_brg($al + 60) . '. How far is it from the jetty?', $c . ' km',
            [['$' . mlb_w_rt($a * $a + $b * $b - $a * $b) . '$ km', 'The boat turned through $60^\\circ$, so the angle INSIDE the triangle at the turn is $120^\\circ$, not $60^\\circ$.'], ['$' . mlb_w_rt($a * $a + $b * $b) . '$ km', 'The turn is not a right angle.'], [($a + $b) . ' km', 'That is the distance sailed, not the straight-line distance.']],
            ['At the turning point the angle between the two paths is $180^\\circ - 60^\\circ = 120^\\circ$.', 'Distance$^2 = ' . $a . '^2 + ' . $b . '^2 - 2(' . $a . ')(' . $b . ')\\cos 120^\\circ = ' . ($c * $c) . '$, so the distance is ' . $c . ' km.'],
            'Sketch both legs; find the angle at the turn.', 110, 'reasoning');
    };
    // Pie chart: from one sector to another.
    $f['MC-117'][] = static function (MlbRng $r) {
        do { $N = $r->pick([36, 40, 45, 60, 72, 90, 120, 180]); $u = intdiv(360, $N); $ca = $r->int(4, intdiv($N, 3)); $cb = $r->int(2, $ca - 1); } while ($ca * $u === $ca || ($ca - $cb) * $u === $cb);
        $a = $ca * $u; $b = $cb * $u;
        return mlb_waec($r, 'In a pie chart of the favourite subjects of a group of students, the sector for Mathematics has an angle of ' . $a . '° and represents ' . $ca . ' students. The sector for English has an angle of ' . $b . '°. How many more students chose Mathematics than English?', (string)($ca - $cb),
            [[(string)($a - $b), 'That is the difference in DEGREES; change it to students.'], [(string)$cb, 'That is how many chose English.'], [(string)$N, 'That is the number of students altogether.'], [(string)($ca + $cb), 'The question asks for the difference.'], [(string)($N - $ca), 'That is everyone who did NOT choose Mathematics.']],
            ['' . $ca . ' students take up ' . $a . '°, so each student is ' . $u . '°.', 'English: $' . $b . ' \\div ' . $u . ' = ' . $cb . '$ students; difference $= ' . $ca . ' - ' . $cb . ' = ' . ($ca - $cb) . '$.'],
            'How many degrees stand for one student?', 90, 'reasoning');
    };
    // A new value changes the mean.
    $f['MC-118'][] = static function (MlbRng $r) {
        do { $n = $r->int(4, 12); $m = $r->int(10, 60); $m2 = $m + $r->nz(-4, 6); $x = ($n + 1) * $m2 - $n * $m; } while ($x <= 0 || $x === $m2 || $n * ($m2 - $m) === $x);
        return mlb_waec($r, 'The mean of ' . $n . ' numbers is ' . $m . '. When one more number is added, the mean becomes ' . $m2 . '. Find the number added.', (string)$x,
            [[(string)($m2 - $m), 'That is the change in the mean, not the new number.'], [(string)(($n + 1) * $m2), 'That is the new TOTAL; take away the old total.'], [(string)($n * $m2 - $n * $m), 'The new mean is shared by ' . ($n + 1) . ' numbers, not ' . $n . '.'], [(string)$m2, 'Adding the new mean would not change the mean.']],
            ['Old total $= ' . $n . ' \\times ' . $m . ' = ' . ($n * $m) . '$. New total $= ' . ($n + 1) . ' \\times ' . $m2 . ' = ' . (($n + 1) * $m2) . '$.', 'The number added is $' . (($n + 1) * $m2) . ' - ' . ($n * $m) . ' = ' . $x . '$.'],
            'Work with totals, not means.', 80, 'reasoning');
    };
    // Combined mean, worked backwards.
    $f['MC-118'][] = static function (MlbRng $r) {
        do { $n1 = $r->int(10, 40); $n2 = $r->int(10, 40); $m1 = $r->int(40, 75); $m2 = $r->int(40, 80); $M = ($n1 * $m1 + $n2 * $m2) / ($n1 + $n2); } while ($n1 === $n2 || $m1 === $m2 || abs($M * 10 - round($M * 10)) > 1e-9);
        return mlb_waec($r, 'The mean mark of ' . $n1 . ' students in class A is ' . $m1 . '. When the marks of the ' . $n2 . ' students in class B are included, the mean of all ' . ($n1 + $n2) . ' students is ' . mlb_dec($M) . '. Find the mean mark of class B.', (string)$m2,
            [[mlb_rd(2 * $M - $m1, 1), 'That assumes the two classes are the same size.'], [mlb_p((int)round(($n1 + $n2) * $M - $n1 * $m1)), 'That is the TOTAL of class B; divide by ' . $n2 . '.'], [mlb_dec($M), 'That is the mean of everyone.'], [mlb_rd((($n1 + $n2) * $M - $n1 * $m1) / ($n1 + $n2), 1), 'Class B\'s total is shared by its own ' . $n2 . ' students.']],
            ['Total of everyone $= ' . ($n1 + $n2) . ' \\times ' . mlb_dec($M) . ' = ' . mlb_n((int)round(($n1 + $n2) * $M)) . '$. Class A $= ' . $n1 . ' \\times ' . $m1 . ' = ' . mlb_n($n1 * $m1) . '$.', 'Class B: $\\frac{' . mlb_n((int)round(($n1 + $n2) * $M)) . ' - ' . mlb_n($n1 * $m1) . '}{' . $n2 . '} = ' . $m2 . '$.'],
            'Turn every mean into a total.', 100, 'reasoning');
    };
    // Standard deviation.
    $f['MC-119'][] = static function (MlbRng $r) {
        [$pat, $sd] = $r->pick([[[-3, -1, 0, 1, 3], 2], [[-7, -1, 1, 7], 5], [[-5, -1, -1, 1, 1, 5], 3], [[-6, -2, 0, 2, 6], 4]]); $d = $r->int(1, 3); $m = $r->int(8 * $d, 30);
        $xs = array_map(static fn($e) => $m + $d * $e, $pat); sort($xs); $n = count($xs); $ss = array_sum(array_map(static fn($e) => ($d * $e) ** 2, $pat)); $md = array_sum(array_map(static fn($e) => abs($d * $e), $pat)) / $n;
        return mlb_waec($r, 'Find the standard deviation of ' . implode(', ', $xs) . '.', (string)($sd * $d),
            [[(string)($sd * $sd * $d * $d), 'That is the variance; take its square root.'], [mlb_rd(sqrt($ss / ($n - 1)), 2), 'Divide by the number of values, ' . $n . ', not ' . ($n - 1) . '.'], [mlb_rd($md, 2), 'That is the mean DEVIATION: the deviations must be squared.'], [mlb_rd(sqrt($ss) / $n, 2), 'Take the square root of the MEAN of the squares.']],
            ['Mean $= ' . $m . '$. Deviations: ' . implode(', ', array_map(static fn($e) => (string)($d * $e), $pat)) . '; squares sum to ' . $ss . '.', 'Variance $= ' . $ss . ' \\div ' . $n . ' = ' . ($sd * $sd * $d * $d) . '$; standard deviation $= ' . ($sd * $d) . '$.'],
            'Mean, deviations, squares, mean of squares, square root.', 100);
    };
    // Two at once without replacement: the same colour.
    $f['MC-120'][] = static function (MlbRng $r) {
        do { $rd = $r->int(2, 8); $bl = $r->int(2, 8); } while ($rd === $bl);
        $n = $rd + $bl; $N = $rd * ($rd - 1) + $bl * ($bl - 1); $D = $n * ($n - 1);
        return mlb_waec($r, 'A bag contains ' . $rd . ' red and ' . $bl . ' blue balls. Two balls are taken out at random, one after the other, without replacement. What is the probability that they are the same colour?', mlb_w_fr($N, $D),
            [[mlb_w_fr($rd * $rd + $bl * $bl, $n * $n), 'That is WITH replacement: after the first ball there are ' . ($n - 1) . ' left.'], [mlb_w_fr($rd * ($rd - 1), $D), 'That is both red only; both blue is also the same colour.'], [mlb_w_fr(2 * $rd * $bl, $D), 'That is the probability that they are DIFFERENT colours.'], [mlb_w_fr($N, $n * $n), 'The second draw is out of ' . ($n - 1) . ', not ' . $n . '.']],
            ['$P(\\text{both red}) = \\frac{' . $rd . '}{' . $n . '} \\times \\frac{' . ($rd - 1) . '}{' . ($n - 1) . '}$ and $P(\\text{both blue}) = \\frac{' . $bl . '}{' . $n . '} \\times \\frac{' . ($bl - 1) . '}{' . ($n - 1) . '}$.', 'Add: $\\frac{' . $N . '}{' . $D . '} = ' . mlb_ftex($N, $D) . '$.'],
            'Same colour = both red OR both blue.', 100);
    };
    // Conditional probability read from a two-way count.
    $f['MC-120'][] = static function (MlbRng $r) {
        do { $B = $r->int(12, 30); $G = $r->int(12, 30); $x = $r->int(2, $B - 3); $y = $r->int(2, $G - 3); } while ($x + $y === $G || $x === $y || $B === $G);
        $N = $B + $G;
        return mlb_waec($r, 'In a class of ' . $N . ' students, ' . $B . ' are boys and the rest are girls. ' . $x . ' of the boys and ' . $y . ' of the girls wear glasses. A student chosen at random wears glasses. What is the probability that the student is a girl?', mlb_w_fr($y, $x + $y),
            [[mlb_w_fr($y, $G), 'That is the probability that a GIRL wears glasses — the condition the wrong way round.'], [mlb_w_fr($y, $N), 'That is the probability that a student chosen from the whole class is a girl with glasses; we already know the student wears glasses.'], [mlb_w_fr($G, $N), 'That ignores the fact that the student wears glasses.'], [mlb_w_fr($x + $y, $N), 'That is the probability of wearing glasses.']],
            ['Only students with glasses count: there are $' . $x . ' + ' . $y . ' = ' . ($x + $y) . '$ of them.', '$' . $y . '$ of them are girls, so the probability is $' . mlb_ftex($y, $x + $y) . '$.'],
            'Given that the student wears glasses, who are the possible students?', 100, 'reasoning');
    };
    // Counting with a constraint: three-digit even numbers, digits not repeated, 0 allowed.
    $f['MC-120'][] = static function (MlbRng $r) {
        do { $ds = $r->shuffle(range(1, 9)); $k = $r->int(3, 5); $set = array_merge([0], array_slice($ds, 0, $k)); sort($set); $n = count($set); $e = count(array_filter($set, static fn($d) => $d % 2 === 0)); } while ($e < 2 || $e === $n);
        $T = ($n - 1) * ($n - 2) + ($e - 1) * ($n - 2) ** 2;
        return mlb_waec($r, 'How many three-digit EVEN numbers can be formed from the digits ' . implode(', ', $set) . ' if no digit may be used more than once?', (string)$T,
            [[(string)($e * ($n - 1) * ($n - 2)), 'A number cannot start with 0, so the case "ends in 0" and the other even endings must be counted separately.'], [(string)($n * ($n - 1) * ($n - 2)), 'That counts every arrangement, odd ones and those starting with 0 included.'],
             [(string)($e * $n * $n), 'Digits may not be repeated.'], [(string)(($n - 1) * ($n - 1) * ($n - 2)), 'That is every three-digit number with no repeats; only the even ones are wanted.']],
            ['Ending in 0: the first digit has ' . ($n - 1) . ' choices and the middle ' . ($n - 2) . ': $' . (($n - 1) * ($n - 2)) . '$.', 'Ending in another even digit (' . ($e - 1) . ' choices): the first digit cannot be 0 or the last digit, ' . ($n - 2) . ' choices; the middle ' . ($n - 2) . ': $' . (($e - 1) * ($n - 2) ** 2) . '$.', 'Total: $' . $T . '$.'],
            'Split by the last digit: is it 0 or not?', 120, 'challenge');
    };

    /* ══ THEORY — Paper 2. Section A: 8 marks, compulsory. Section B: 12 marks, chosen. Later parts use earlier ones. ══ */

    // A · Number · compound against simple interest, and a choice.
    $f['MC-038'][] = static function (MlbRng $r) {
        $P = 10000 * $r->int(5, 50); $rt = $r->pick([5, 6, 8, 10, 12, 15, 20]); $s = $rt + 1;
        $A = $P * ((100 + $rt) / 100) ** 3; $CI = $A - $P; $SI = $P * $s * 3 / 100; $better = $CI > $SI ? 'A' : 'B'; $diff = abs($CI - $SI);
        return mlb_w_th('A', 'Bank A pays ' . $rt . '% per annum compound interest, added yearly. Bank B pays ' . $s . '% per annum simple interest. Musa has ' . mlb_x_naira($P) . ' to save for 3 years.', [
            ['Find the amount Musa would have in Bank A after 3 years, correct to the nearest naira.', 'num', mlb_rd($A, 0), 3, ['$A = ' . mlb_n($P) . ' \\times ' . mlb_dec((100 + $rt) / 100) . '^3 = ' . mlb_w_m($A) . '$, so ₦' . mlb_p(round($A)) . ' to the nearest naira.'], ['dp' => 0, 'unit' => '₦']],
            ['Find the interest Bank A would pay, correct to the nearest naira.', 'num', mlb_rd($CI, 0), 2, ['Interest $= ' . mlb_w_m($A) . ' - ' . mlb_n($P) . ' = ' . mlb_w_m($CI) . '$.'], ['dp' => 0, 'unit' => '₦']],
            ['Which bank pays Musa more interest over the 3 years? Answer A or B.', 'text', 'Bank ' . $better, 1, ['Bank B: $\\frac{' . mlb_n($P) . ' \\times ' . $s . ' \\times 3}{100} = ' . mlb_n($SI) . '$.', 'Compare with $' . mlb_w_m($CI) . '$: Bank ' . $better . ' pays more.'], ['accept' => [$better, 'bank ' . strtolower($better)]]],
            ['By how much more, correct to the nearest naira?', 'num', mlb_rd($diff, 0), 2, ['$|' . mlb_w_m($CI) . ' - ' . mlb_n($SI) . '| = ' . mlb_w_m($diff) . '$, so ₦' . mlb_p(round($diff)) . '.'], ['dp' => 0, 'unit' => '₦']],
        ], 'Compound interest earns interest on interest; simple interest does not.');
    };
    // B · Number · income tax in naira.
    $f['MC-040'][] = static function (MlbRng $r) {
        do { $S = 60000 * $r->int(30, 80); $n = $r->int(0, 4); $T = (int)(0.8 * $S) - 200000 - 25000 * $n; } while ($T <= 300000);
        $tax = 21000 + intdiv(11 * ($T - 300000), 100); $net = ($S - $tax) / 12; $pc = 100 * $tax / $S;
        return mlb_w_th('B', 'Ngozi earns ' . mlb_x_naira($S) . ' a year and has ' . ($n === 0 ? 'no children' : $n . ' child' . ($n === 1 ? '' : 'ren')) . '. She is allowed, free of tax, ₦200,000 plus 20% of her salary, plus ₦25,000 for each child. On the rest (her taxable income) she pays 7% on the first ₦300,000 and 11% on the remainder.', [
            ['Find her taxable income.', 'num', (string)$T, 3, ['Allowances $= 200{,}000 + 0.2 \\times ' . mlb_n($S) . ' + ' . $n . ' \\times 25{,}000 = ' . mlb_n($S - $T) . '$.', 'Taxable income $= ' . mlb_n($S) . ' - ' . mlb_n($S - $T) . ' = ' . mlb_n($T) . '$.'], ['unit' => '₦']],
            ['Find the tax she pays in a year.', 'num', (string)$tax, 3, ['7% of 300,000 $= 21{,}000$; 11% of $' . mlb_n($T - 300000) . ' = ' . mlb_n($tax - 21000) . '$.', 'Tax $= ' . mlb_n($tax) . '$.'], ['unit' => '₦']],
            ['Find her monthly pay after tax, correct to the nearest naira.', 'num', mlb_rd($net, 0), 3, ['$\\frac{' . mlb_n($S) . ' - ' . mlb_n($tax) . '}{12} = ' . mlb_w_m($net) . '$, so ₦' . mlb_p(round($net)) . '.'], ['dp' => 0, 'unit' => '₦']],
            ['Her friend says she pays more than 10% of her salary in tax. Find the percentage of her salary she pays in tax, correct to one decimal place, and so decide.', 'num', mlb_rd($pc, 1), 3, ['$\\frac{' . mlb_n($tax) . '}{' . mlb_n($S) . '} \\times 100 = ' . mlb_rd($pc, 3) . '\\%$, so ' . mlb_rd($pc, 1) . '%.', 'So the friend is ' . ($pc > 10 ? 'right' : 'wrong') . '.'], ['dp' => 1]],
        ], 'Allowances first, then tax band by band.');
    };
    // B · Number · mark-up, discount and profit.
    $f['MC-037'][] = static function (MlbRng $r) {
        do { $c = 400 * $r->int(2, 15); $p = $r->pick([20, 25, 30, 40, 50]); $d = $r->pick([10, 15, 20, 25]); $n = 10 * $r->int(3, 12); $k = $r->int(intdiv($n, 3), $n - 5); $M = intdiv($c * (100 + $p), 100); $Dp = $M * (100 - $d) / 100; } while (abs($Dp - round($Dp)) > 1e-9);
        $Dp = (int)round($Dp); $rev = $k * $M + ($n - $k) * $Dp; $cost = $n * $c; $pf = $rev - $cost; $pc = 100 * $pf / $cost;
        return mlb_w_th('B', 'A trader buys ' . $n . ' pairs of shoes at ' . mlb_x_naira($c) . ' each. She marks each pair up by ' . $p . '%. She sells ' . $k . ' pairs at the marked price and the rest at a discount of ' . $d . '% on the marked price.', [
            ['Find the marked price of a pair.', 'num', (string)$M, 2, ['$' . mlb_n($c) . ' \\times ' . mlb_dec((100 + $p) / 100) . ' = ' . mlb_n($M) . '$.'], ['unit' => '₦']],
            ['Find the total amount she receives.', 'num', (string)$rev, 4, ['Discounted price $= ' . mlb_n($M) . ' \\times ' . mlb_dec((100 - $d) / 100) . ' = ' . mlb_n($Dp) . '$.', '$' . $k . ' \\times ' . mlb_n($M) . ' + ' . ($n - $k) . ' \\times ' . mlb_n($Dp) . ' = ' . mlb_n($rev) . '$.'], ['unit' => '₦']],
            ['Find her profit.', 'num', (string)$pf, 3, ['Cost $= ' . $n . ' \\times ' . mlb_n($c) . ' = ' . mlb_n($cost) . '$; profit $= ' . mlb_n($rev) . ' - ' . mlb_n($cost) . ' = ' . mlb_n($pf) . '$.'], ['unit' => '₦']],
            ['Express the profit as a percentage of the cost, correct to one decimal place. Is it more or less than the ' . $p . '% mark-up?', 'num', mlb_rd($pc, 1), 3, ['$\\frac{' . mlb_n($pf) . '}{' . mlb_n($cost) . '} \\times 100 = ' . mlb_rd($pc, 1) . '\\%$ — less than ' . $p . '%, because of the discounted pairs.'], ['dp' => 1]],
        ], 'Cost price, marked price, selling price — keep them apart.');
    };
    // A · Number · sharing, then a gift changes the ratio.
    $f['MC-031'][] = static function (MlbRng $r) {
        do { $a = $r->int(1, 5); $b = $r->int(1, 5); $c = $r->int(2, 6); $fz = $r->pick([2, 3, 4, 5]); $t = 1000 * $r->int(1, 9); } while (($c * $t) % $fz !== 0 || ($a === $b && $b === $c));
        $s = $a + $b + $c; $N = $s * $t; $A = $a * $t; $C = $c * $t; $g = intdiv($C, $fz); $A2 = $A + $g; $C2 = $C - $g; $G = mlb_gcd($A2, $C2);
        return mlb_w_th('A', 'Ada, Bola and Chidi share ' . mlb_x_naira($N) . ' in the ratio ' . $a . ':' . $b . ':' . $c . '. Chidi then gives $\\frac{1}{' . $fz . '}$ of his share to Ada.', [
            ['How much did Chidi receive at first?', 'num', (string)$C, 2, ['One part $= ' . mlb_n($N) . ' \\div ' . $s . ' = ' . mlb_n($t) . '$; Chidi has ' . $c . ' parts: ₦' . mlb_p($C) . '.'], ['unit' => '₦']],
            ['After the gift, find the ratio of Ada\'s money to Chidi\'s money in its lowest terms.', 'ratio', intdiv($A2, $G) . ':' . intdiv($C2, $G), 3, ['Chidi gives $' . mlb_n($C) . ' \\div ' . $fz . ' = ' . mlb_n($g) . '$.', 'Ada: $' . mlb_n($A) . ' + ' . mlb_n($g) . ' = ' . mlb_n($A2) . '$; Chidi: ₦' . mlb_p($C2) . '. Ratio $' . intdiv($A2, $G) . ':' . intdiv($C2, $G) . '$.'], ['show' => intdiv($A2, $G) . ':' . intdiv($C2, $G)]],
            ['What fraction of the whole sum does Ada now have? Give it in its lowest terms.', 'frac', mlb_frac($A2, $N), 3, ['$\\frac{' . mlb_n($A2) . '}{' . mlb_n($N) . '} = ' . mlb_ftex($A2, $N) . '$.'], ['form' => 'lowest']],
        ], 'Find one part first.');
    };
    // A · Number · bounds on a speed.
    $f['MC-036'][] = static function (MlbRng $r) {
        do { $d = $r->int(30, 150); $t = $r->int(8, 30); } while (10 * $d > 35 * $t || 10 * $d < 12 * $t);   // t tenths of an hour; a cyclist's 12-35 km/h
        $tl = $t / 10 - 0.05; $hi = ($d + 0.5) / $tl; $lo = ($d - 0.5) / ($t / 10 + 0.05);
        return mlb_w_th('A', 'A cyclist rode ' . $d . ' km, correct to the nearest kilometre, in ' . number_format($t / 10, 1) . ' hours, correct to the nearest tenth of an hour.', [
            ['Write down the least possible time, in hours.', 'num', mlb_dec($tl), 2, ['The time lies within 0.05 h of ' . mlb_dec($t / 10) . ': least $' . mlb_dec($tl) . '$ h.']],
            ['Find the greatest possible average speed, in km/h, correct to two decimal places.', 'num', mlb_rd($hi, 2), 3, ['Greatest speed = greatest distance ÷ least time $= \\frac{' . mlb_dec($d + 0.5) . '}{' . mlb_dec($tl) . '} = ' . mlb_rd($hi, 4) . '$.', 'Round only at the end: ' . mlb_rd($hi, 2) . ' km/h.'], ['dp' => 2]],
            ['Find the least possible average speed, in km/h, correct to two decimal places.', 'num', mlb_rd($lo, 2), 3, ['Least speed = least distance ÷ greatest time $= \\frac{' . mlb_dec($d - 0.5) . '}{' . mlb_dec($t / 10 + 0.05) . '} = ' . mlb_rd($lo, 4) . '$, so ' . mlb_rd($lo, 2) . ' km/h.'], ['dp' => 2]],
        ], 'A measurement to the nearest unit can be half a unit out either way.');
    };
    // B · Algebra · a word problem into simultaneous equations, then a choice.
    $f['MC-053'][] = static function (MlbRng $r) {
        do { $p = 50 * $r->int(2, 10); $q = 50 * $r->int(4, 20); $a1 = $r->int(2, 6); $b1 = $r->int(1, 5); $a2 = $r->int(1, 6); $b2 = $r->int(2, 6); } while ($a1 * $b2 === $a2 * $b1 || $p === $q);
        $X1 = $a1 * $p + $b1 * $q; $X2 = $a2 * $p + $b2 * $q; $n = $r->int(2, 9); $m = $r->int(2, 6); $k = $r->int(2, 6); $Z = 500 * $r->int(4, 20) + $k * $p; $nb = intdiv($Z - $k * $p, $q); $Y = 5 * $q - 50 * $r->int(1, 6);
        return mlb_w_th('B', 'At a bookshop, ' . $a1 . ' pens and ' . $b1 . ' exercise book' . ($b1 === 1 ? '' : 's') . ' cost ' . mlb_x_naira($X1) . ', while ' . $a2 . ' pen' . ($a2 === 1 ? '' : 's') . ' and ' . $b2 . ' exercise books cost ' . mlb_x_naira($X2) . '. Let a pen cost ₦$p$ and an exercise book ₦$b$.', [
            ['Find $p$ and $b$.', 'pair', [$p, $q], 6, ['$' . $a1 . 'p + ' . mlb_co($b1) . 'b = ' . mlb_n($X1) . '$ and $' . mlb_co($a2) . 'p + ' . $b2 . 'b = ' . mlb_n($X2) . '$.', 'Eliminate one letter: $p = ' . $p . '$, $b = ' . $q . '$.'], ['labels' => ['p', 'b']]],
            ['Find the cost of ' . $n . ' pens and ' . $m . ' exercise books.', 'num', (string)($n * $p + $m * $q), 2, ['$' . $n . ' \\times ' . $p . ' + ' . $m . ' \\times ' . $q . ' = ' . mlb_n($n * $p + $m * $q) . '$.'], ['unit' => '₦']],
            ['Emeka has ' . mlb_x_naira($Z) . '. He buys ' . $k . ' pens. What is the greatest number of exercise books he can buy with the money left?', 'num', (string)$nb, 2, ['Left: $' . mlb_n($Z) . ' - ' . $k . ' \\times ' . $p . ' = ' . mlb_n($Z - $k * $p) . '$.', '$' . mlb_n($Z - $k * $p) . ' \\div ' . $q . ' = ' . mlb_rd(($Z - $k * $p) / $q, 2) . '$, so ' . $nb . ' books (he cannot buy part of one).']],
            ['A pack of 5 exercise books costs ' . mlb_x_naira($Y) . '. How much is saved by buying the pack instead of 5 single books?', 'num', (string)(5 * $q - $Y), 2, ['5 single books cost $5 \\times ' . $q . ' = ' . mlb_n(5 * $q) . '$; the pack saves $' . mlb_n(5 * $q) . ' - ' . mlb_n($Y) . ' = ' . mlb_n(5 * $q - $Y) . '$.'], ['unit' => '₦']],
        ], 'Write one equation for each sentence.');
    };
    // B · Algebra · a quadratic from a rectangle, then a comparison with a square.
    $f['MC-101'][] = static function (MlbRng $r) {
        [$x, $L, $dg] = $r->pick([[5, 12, 13], [8, 15, 17], [7, 24, 25], [6, 8, 10], [9, 12, 15], [20, 21, 29], [12, 16, 20], [9, 40, 41], [12, 35, 37], [15, 20, 25], [10, 24, 26], [16, 30, 34], [14, 48, 50], [18, 24, 30], [21, 28, 35], [24, 32, 40], [11, 60, 61]]);
        $a = $L - $x; $A = $x * $L; $per = 2 * ($x + $L); $side = $per / 4; $diff = $side * $side - $A;
        return mlb_w_th('B', 'A rectangular plot is ' . $a . ' m longer than it is wide, and its area is ' . $A . ' m². Let its width be $x$ metres.', [
            ['Form an equation in $x$ and solve it to find the width.', 'num', (string)$x, 4, ['$x(x + ' . $a . ') = ' . $A . '$, so $x^2 + ' . $a . 'x - ' . $A . ' = 0$.', '$(x - ' . $x . ')(x + ' . $L . ') = 0$; a width is positive, so $x = ' . $x . '$.'], ['unit' => 'm']],
            ['Find the perimeter of the plot.', 'num', (string)$per, 2, ['$2(' . $x . ' + ' . $L . ') = ' . $per . '$ m.'], ['unit' => 'm']],
            ['Find the length of a diagonal of the plot.', 'num', (string)$dg, 3, ['$\\sqrt{' . $x . '^2 + ' . $L . '^2} = \\sqrt{' . ($dg * $dg) . '} = ' . $dg . '$ m.'], ['unit' => 'm']],
            ['A square plot has the same perimeter. By how many square metres is its area larger than the rectangle\'s?', 'num', mlb_dec($diff), 3, ['Side of the square $= ' . $per . ' \\div 4 = ' . mlb_dec($side) . '$ m; area $= ' . mlb_dec($side * $side) . '$ m².', 'Larger by $' . mlb_dec($side * $side) . ' - ' . $A . ' = ' . mlb_dec($diff) . '$ m².']],
        ], 'Let the width be $x$; write the length using $x$.');
    };
    // A · Algebra · an arithmetic progression, ending with the first term past a value.
    $f['MC-070'][] = static function (MlbRng $r) {
        do { $a = $r->int(-12, 15); $d = $r->int(2, 7); $i = $r->int(2, 4); $j = $r->int($i + 3, 10); $n = $r->int(10, 25); $V = $r->int(60, 200); } while ($a === 0);
        $Ti = $a + ($i - 1) * $d; $Tj = $a + ($j - 1) * $d; $S = intdiv($n * (2 * $a + ($n - 1) * $d), 2); $k = (int)floor(($V - $a) / $d) + 2; $Tk = $a + ($k - 1) * $d;
        return mlb_w_th('A', 'The ' . mlb_ord($i) . ' term of an arithmetic progression is ' . $Ti . ' and the ' . mlb_ord($j) . ' term is ' . $Tj . '.', [
            ['Find the common difference.', 'num', (string)$d, 2, ['$' . ($j - $i) . 'd = ' . $Tj . ' - ' . ($Ti < 0 ? '(' . $Ti . ')' : $Ti) . ' = ' . ($Tj - $Ti) . '$, so $d = ' . $d . '$.']],
            ['Find the first term.', 'num', (string)$a, 2, ['$a = ' . $Ti . ' - ' . ($i - 1) . ' \\times ' . $d . ' = ' . $a . '$.']],
            ['Find the sum of the first ' . $n . ' terms.', 'num', (string)$S, 2, ['$S_{' . $n . '} = \\frac{' . $n . '}{2}[2(' . $a . ') + ' . ($n - 1) . ' \\times ' . $d . '] = ' . $S . '$.']],
            ['Which term is the first to be greater than ' . $V . '? Give its position $n$.', 'num', (string)$k, 2, ['$' . $a . ' + (n - 1)' . $d . ' > ' . $V . '$ gives $n > ' . mlb_rd(($V - $a) / $d + 1, 2) . '$.', 'So $n = ' . $k . '$ (that term is ' . $Tk . ').']],
        ], 'Two terms give two equations in $a$ and $d$.');
    };
    // B · Algebra · joint variation.
    $f['MC-060'][] = static function (MlbRng $r) {
        $k = $r->int(2, 12); $R1 = $r->int(1, 3); $Q1 = $R1 * $R1 * $r->int(1, 6); $P1 = intdiv($k * $Q1, $R1 * $R1);
        $R2 = $r->int(2, 4); $Q2 = $R2 * $R2 * $r->int(1, 5) * ($r->int(0, 1) ? 1 : 2); $P2 = $k * $Q2 / ($R2 * $R2);
        do { $R3 = $r->int(2, 6); $Q3 = $r->int(2, 12) * $R3; } while (($k * $Q3) % ($R3 * $R3) !== 0 || $R3 === $R2);
        $P3 = intdiv($k * $Q3, $R3 * $R3);
        [$u, $uw] = $r->pick([[2, 'doubled'], [3, 'trebled']]); [$fn, $fd, $zw] = $r->pick([[1, 2, 'halved'], [2, 1, 'doubled'], [3, 1, 'trebled']]);
        return mlb_w_th('B', '$P$ varies directly as $Q$ and inversely as the square of $R$. When $Q = ' . $Q1 . '$ and $R = ' . $R1 . '$, $P = ' . $P1 . '$.', [
            ['Find the constant of variation.', 'num', (string)$k, 3, ['$P = \\frac{kQ}{R^2}$: $' . $P1 . ' = \\frac{k \\times ' . $Q1 . '}{' . ($R1 * $R1) . '}$, so $k = ' . $k . '$.']],
            ['Find $P$ when $Q = ' . $Q2 . '$ and $R = ' . $R2 . '$.', 'num', mlb_dec($P2), 3, ['$P = \\frac{' . $k . ' \\times ' . $Q2 . '}{' . ($R2 * $R2) . '} = ' . mlb_dec($P2) . '$.']],
            ['Find the positive value of $R$ when $P = ' . $P3 . '$ and $Q = ' . $Q3 . '$.', 'num', (string)$R3, 3, ['$R^2 = \\frac{kQ}{P} = \\frac{' . $k . ' \\times ' . $Q3 . '}{' . $P3 . '} = ' . ($R3 * $R3) . '$, so $R = ' . $R3 . '$.']],
            ['If $Q$ is ' . $uw . ' and $R$ is ' . $zw . ', by what number is $P$ multiplied?', 'frac', mlb_frac($u * $fd * $fd, $fn * $fn), 3, ['New $P = \\frac{k(' . $u . 'Q)}{(' . ($fd === 1 ? $fn . 'R' : '\\frac{R}{' . $fd . '}') . ')^2} = ' . mlb_ftex($u * $fd * $fd, $fn * $fn) . ' \\times \\frac{kQ}{R^2}$.']],
        ], 'Write the law with a constant $k$ and find $k$ first.');
    };
    // A · Algebra · sum and product of roots.
    $f['MC-104'][] = static function (MlbRng $r) {
        do { $s = $r->nz(-9, 9); $p = $r->nz(-12, 12); $D = $s * $s - 4 * $p; } while ($D <= 0 || ((int)sqrt($D)) ** 2 === $D);
        return mlb_w_th('A', '$\\alpha$ and $\\beta$ are the roots of the equation $' . mlb_poly([1, -$s, $p]) . ' = 0$.', [
            ['Write down $\\alpha + \\beta$ and $\\alpha\\beta$.', 'pair', [$s, $p], 2, ['For $x^2 + bx + c = 0$, $\\alpha + \\beta = -b = ' . $s . '$ and $\\alpha\\beta = c = ' . $p . '$.'], ['labels' => ['\\alpha + \\beta', '\\alpha\\beta']]],
            ['Find the value of $\\alpha^2 + \\beta^2$.', 'num', (string)($s * $s - 2 * $p), 3, ['$\\alpha^2 + \\beta^2 = (\\alpha + \\beta)^2 - 2\\alpha\\beta = ' . ($s * $s) . ' - ' . ($p < 0 ? '(' . (2 * $p) . ')' : 2 * $p) . ' = ' . ($s * $s - 2 * $p) . '$.']],
            ['Find the value of $\\frac{1}{\\alpha} + \\frac{1}{\\beta}$, as a fraction in its lowest terms.', 'frac', mlb_frac($s, $p), 3, ['$\\frac{1}{\\alpha} + \\frac{1}{\\beta} = \\frac{\\alpha + \\beta}{\\alpha\\beta} = ' . mlb_ftex($s, $p) . '$.'], ['form' => 'lowest']],
        ], 'You do not need the roots themselves.');
    };
    // B · Graphs · a quadratic graph, and a line drawn to solve another equation.
    $f['MC-098'][] = static function (MlbRng $r) {
        do { $r1 = $r->int(-5, 2); $r2 = $r1 + 2 * $r->int(1, 4); $s1 = $r->int(-5, 3); $s2 = $s1 + $r->int(1, 7); } while ($s1 === $r1 && $s2 === $r2 || $s1 + $s2 === $r1 + $r2);
        $b = -($r1 + $r2); $c = $r1 * $r2; $b2 = -($s1 + $s2); $c2 = $s1 * $s2; $h = intdiv($r1 + $r2, 2); $k = $h * $h + $b * $h + $c; $m = $b - $b2; $cc = $c - $c2;
        $lineKey = ($m === 0 ? '' : $m . '*x') . ($cc >= 0 ? ($m === 0 ? '' : ' + ') . $cc : ' - ' . (-$cc));
        return mlb_w_th('B', 'The curve $y = ' . mlb_poly([1, $b, $c]) . '$ is to be drawn.', [
            ['Find the values of $x$ where the curve crosses the $x$-axis, the smaller first.', 'pair', [$r1, $r2], 3, ['$' . mlb_poly([1, $b, $c]) . ' = (x' . mlb_sterm(-$r1) . ')(x' . mlb_sterm(-$r2) . ') = 0$, so $x = ' . $r1 . '$ or $x = ' . $r2 . '$.'], ['labels' => ['x_1', 'x_2']]],
            ['Find the coordinates of the turning point.', 'pair', [$h, $k], 3, ['Halfway between the roots: $x = ' . $h . '$.', '$y = ' . $k . '$, so the turning point is $(' . $h . ', ' . $k . ')$, a minimum.'], ['labels' => ['x', 'y'], 'point' => true]],
            ['The equation $' . mlb_poly([1, $b2, $c2]) . ' = 0$ is to be solved using the same graph. Find the equation of the straight line that must be drawn. Give $y$ in terms of $x$.', 'expr', $lineKey, 3, ['$x^2 = ' . mlb_poly([-$b2, -$c2]) . '$. Put that in place of $x^2$ in the curve: $y = (' . mlb_poly([-$b2, -$c2]) . ')' . mlb_sterm($b, 'x') . mlb_sterm($c) . '$.', 'The line is $y = ' . ($m === 0 ? (string)$cc : mlb_lterm($m, 'x') . mlb_sterm($cc)) . '$.'], ['show' => '$y = ' . ($m === 0 ? (string)$cc : mlb_lterm($m, 'x') . mlb_sterm($cc)) . '$']],
            ['Solve $' . mlb_poly([1, $b2, $c2]) . ' = 0$, the smaller root first, and check that both roots satisfy the line.', 'pair', [$s1, $s2], 3, ['$(x' . mlb_sterm(-$s1) . ')(x' . mlb_sterm(-$s2) . ') = 0$: $x = ' . $s1 . '$ or $' . $s2 . '$ — where the line meets the curve.'], ['labels' => ['x_1', 'x_2']]],
        ], 'Make the curve\'s expression appear in the new equation.');
    };
    // A · Geometry · a cylinder: volume, capacity, surface.
    $f['MC-085'][] = static function (MlbRng $r) {
        $k = $r->int(1, 3); $rr = 7 * $k; $h = $r->int(8, 40); $V = 154 * $k * $k * $h; $S = 44 * $k * ($rr + $h);
        return mlb_w_th('A', 'A closed cylindrical tin has radius ' . $rr . ' cm and height ' . $h . ' cm. (Take $\\pi = \\frac{22}{7}$.)', [
            ['Find its volume in cm³.', 'num', (string)$V, 3, ['$V = \\pi r^2 h = \\frac{22}{7} \\times ' . $rr . '^2 \\times ' . $h . ' = ' . mlb_n($V) . '$ cm³.']],
            ['How many litres does it hold, correct to one decimal place?', 'num', mlb_rd($V / 1000, 1), 2, ['$1000$ cm³ = 1 litre: $' . mlb_n($V) . ' \\div 1000 = ' . mlb_dec($V / 1000) . '$, so ' . mlb_rd($V / 1000, 1) . ' litres.'], ['dp' => 1]],
            ['Find its total surface area in cm².', 'num', (string)$S, 3, ['$2\\pi r^2 + 2\\pi r h = 2\\pi r(r + h) = 2 \\times \\frac{22}{7} \\times ' . $rr . ' \\times ' . ($rr + $h) . ' = ' . mlb_n($S) . '$ cm².']],
        ], 'A closed cylinder has two circular ends.');
    };
    // B · Geometry · a silo: cylinder and cone, then the cost of painting it.
    $f['MC-084'][] = static function (MlbRng $r) {
        [$rr, $h, $l] = $r->pick([[21, 20, 29], [28, 21, 35], [35, 12, 37], [21, 28, 35], [14, 48, 50], [42, 40, 58]]); $H = $r->int(10, 30); $c = 50 * $r->int(4, 30);
        $V = intdiv(22 * $rr * $rr * (3 * $H + $h), 21); $S = intdiv(22 * $rr * (2 * $H + $l), 7); $cost = $S * $c;
        return mlb_w_th('B', 'A storage silo is a cylinder of radius ' . $rr . ' m and height ' . $H . ' m, with a cone of the same radius and vertical height ' . $h . ' m on top. (Take $\\pi = \\frac{22}{7}$.)', [
            ['Find the slant height of the cone.', 'num', (string)$l, 2, ['$l = \\sqrt{' . $rr . '^2 + ' . $h . '^2} = \\sqrt{' . ($l * $l) . '} = ' . $l . '$ m.'], ['unit' => 'm']],
            ['Find the volume of the silo, in m³.', 'num', (string)$V, 4, ['Cylinder $\\pi r^2 H$ plus cone $\\frac{1}{3}\\pi r^2 h$: $\\frac{22}{7} \\times ' . $rr . '^2 \\times (' . $H . ' + \\frac{' . $h . '}{3}) = ' . mlb_n($V) . '$ m³.']],
            ['The curved surfaces of the cylinder and the cone are to be painted (not the floor). Find this area, in m².', 'num', (string)$S, 3, ['$2\\pi r H + \\pi r l = \\pi r(2H + l) = \\frac{22}{7} \\times ' . $rr . ' \\times ' . (2 * $H + $l) . ' = ' . mlb_n($S) . '$ m².']],
            ['Paint costs ' . mlb_x_naira($c) . ' per square metre covered. Find the cost of painting.', 'num', (string)$cost, 3, ['$' . mlb_n($S) . ' \\times ' . mlb_n($c) . ' = ' . mlb_n($cost) . '$.'], ['unit' => '₦']],
        ], 'The cone needs its slant height, not its vertical height, for the surface.');
    };
    // B · Geometry · a sector, and the cone it folds into.
    $f['MC-078'][] = static function (MlbRng $r) {
        do { $R = 7 * $r->int(2, 8); $th = $r->pick([90, 120, 144, 180, 216, 240, 270, 288]); } while (($th * $R) % 360 !== 0 || ($th * 44 * $R) % 2520 !== 0 || ($th * 22 * $R * $R) % 2520 !== 0);
        $arc = intdiv($th * 44 * $R, 2520); $A = intdiv($th * 22 * $R * $R, 2520); $rho = intdiv($th * $R, 360); $hh = sqrt($R * $R - $rho * $rho);
        return mlb_w_th('B', 'A sector of a circle has radius ' . $R . ' cm and an angle of ' . $th . '° at the centre. (Take $\\pi = \\frac{22}{7}$.)', [
            ['Find the length of its arc.', 'num', (string)$arc, 3, ['$\\frac{' . $th . '}{360} \\times 2 \\times \\frac{22}{7} \\times ' . $R . ' = ' . $arc . '$ cm.'], ['unit' => 'cm']],
            ['Find its area, in cm².', 'num', (string)$A, 3, ['$\\frac{' . $th . '}{360} \\times \\frac{22}{7} \\times ' . $R . '^2 = ' . mlb_n($A) . '$ cm².']],
            ['The sector is folded so that its two straight edges meet, forming a cone. Find the radius of the base of the cone.', 'num', (string)$rho, 3, ['The arc becomes the base circumference: $2 \\times \\frac{22}{7} \\times r = ' . $arc . '$, so $r = ' . $rho . '$ cm.'], ['unit' => 'cm']],
            ['Find the vertical height of the cone, correct to one decimal place.', 'num', mlb_rd($hh, 1), 3, ['The sector\'s radius is the slant height: $h = \\sqrt{' . $R . '^2 - ' . $rho . '^2} = \\sqrt{' . ($R * $R - $rho * $rho) . '} = ' . mlb_rd($hh, 3) . '$, so ' . mlb_rd($hh, 1) . ' cm.'], ['dp' => 1, 'unit' => 'cm']],
        ], 'The arc of the sector becomes the rim of the cone.');
    };
    // A · Geometry · cyclic quadrilateral and the centre.
    $f['MC-079'][] = static function (MlbRng $r) {
        $q = $r->int(100, 140);
        return mlb_w_th('A', '$P$, $Q$, $R$ and $S$ lie on a circle with centre $O$, in that order, and $\\angle PQR = ' . $q . '^\\circ$.', [
            ['Find $\\angle PSR$.', 'num', (string)(180 - $q), 3, ['Opposite angles of a cyclic quadrilateral add up to $180^\\circ$: $180 - ' . $q . ' = ' . (180 - $q) . '^\\circ$.'], ['unit' => '°']],
            ['Find the angle $POR$ that the arc $PQR$ subtends at the centre.', 'num', (string)(2 * (180 - $q)), 3, ['The angle at the centre is twice the angle at the circumference on the same arc: $2 \\times ' . (180 - $q) . ' = ' . (360 - 2 * $q) . '^\\circ$.'], ['unit' => '°']],
            ['Find $\\angle OPR$.', 'num', (string)($q - 90), 2, ['$OP = OR$ (radii), so triangle $OPR$ is isosceles: $\\angle OPR = \\frac{180 - ' . (360 - 2 * $q) . '}{2} = ' . ($q - 90) . '^\\circ$.'], ['unit' => '°']],
        ], 'Two theorems in a row: cyclic quadrilateral, then the angle at the centre.');
    };
    // B · Statistics & Trigonometry · two legs of a journey, the distance and the bearing back.
    $f['MC-116'][] = static function (MlbRng $r) {
        $turn = $r->pick([60, 120]);
        [$a, $b, $c] = $turn === 60 ? $r->pick([[3, 5, 7], [5, 3, 7], [7, 8, 13], [8, 7, 13], [5, 16, 19], [16, 5, 19]]) : $r->pick([[3, 8, 7], [8, 3, 7], [5, 8, 7], [8, 5, 7], [8, 15, 13], [15, 8, 13], [7, 15, 13], [15, 7, 13]]);
        $k = $r->int(1, 3); $a *= $k; $b *= $k; $c *= $k; $al = 5 * $r->int(2, 40); $B = 180 - $turn;
        $BAC = rad2deg(acos(($a * $a + $c * $c - $b * $b) / (2 * $a * $c))); $brg = fmod($al + round($BAC), 360);
        $area = 0.5 * $a * $b * sin(deg2rad($B));
        return mlb_w_th('B', 'A ship sails ' . $a . ' km from port $A$ on a bearing of ' . mlb_w_brg($al) . ' to $B$. It then sails ' . $b . ' km on a bearing of ' . mlb_w_brg($al + $turn) . ' to $C$.', [
            ['Find $\\angle ABC$.', 'num', (string)$B, 3, ['The course turns through $' . $turn . '^\\circ$, so the angle inside the triangle at $B$ is $180^\\circ - ' . $turn . '^\\circ = ' . $B . '^\\circ$.'], ['unit' => '°']],
            ['Find $|AC|$.', 'num', (string)$c, 3, ['$AC^2 = ' . $a . '^2 + ' . $b . '^2 - 2(' . $a . ')(' . $b . ')\\cos ' . $B . '^\\circ = ' . ($c * $c) . '$, so $AC = ' . $c . '$ km.'], ['unit' => 'km']],
            ['Find the bearing of $C$ from $A$, correct to the nearest degree.', 'num', mlb_rd($brg, 0), 3, ['$\\cos \\angle BAC = \\frac{' . $a . '^2 + ' . $c . '^2 - ' . $b . '^2}{2(' . $a . ')(' . $c . ')}$, so $\\angle BAC = ' . mlb_rd($BAC, 2) . '^\\circ$.', 'The ship turned clockwise, so $C$ is clockwise of $AB$: bearing $= ' . $al . ' + ' . mlb_rd($BAC, 0) . ' = ' . mlb_w_brg((int)$brg) . '$.'], ['dp' => 0, 'unit' => '°', 'show' => mlb_w_brg((int)$brg)]],
            ['Find the area of triangle $ABC$, in km², correct to one decimal place.', 'num', mlb_rd($area, 1), 3, ['$\\frac{1}{2} \\times ' . $a . ' \\times ' . $b . ' \\times \\sin ' . $B . '^\\circ = ' . mlb_rd($area, 3) . '$, so ' . mlb_rd($area, 1) . ' km².'], ['dp' => 1]],
        ], 'Sketch the journey with a North line at each point.');
    };
    // A · Statistics & Trigonometry · two angles of elevation.
    $f['MC-113'][] = static function (MlbRng $r) {
        [$x, $y] = $r->pick([[30, 60], [30, 45], [45, 60]]); $d = 2 * $r->int(10, 40);
        $cx = 1 / tan(deg2rad($x)); $cy = 1 / tan(deg2rad($y)); $h = $d / ($cx - $cy); $e = $h * $cy;
        return mlb_w_th('A', 'From a point $P$ on level ground, the angle of elevation of the top of a tower is $' . $x . '^\\circ$. From a point $Q$, ' . $d . ' m nearer the tower in a straight line, the angle of elevation is $' . $y . '^\\circ$.', [
            ['Find the height of the tower, correct to one decimal place.', 'num', mlb_rd($h, 1), 5, ['Let the height be $h$. From $P$ the distance to the foot is $\\frac{h}{\\tan ' . $x . '^\\circ}$; from $Q$ it is $\\frac{h}{\\tan ' . $y . '^\\circ}$.', 'Their difference is ' . $d . ': $h\\left(\\frac{1}{\\tan ' . $x . '^\\circ} - \\frac{1}{\\tan ' . $y . '^\\circ}\\right) = ' . $d . '$, so $h = ' . mlb_rd($h, 4) . '$.', 'Height $\\approx ' . mlb_rd($h, 1) . '$ m (rounded only at the end).'], ['dp' => 1, 'unit' => 'm']],
            ['Find the distance from $Q$ to the foot of the tower, correct to one decimal place.', 'num', mlb_rd($e, 1), 3, ['$\\frac{h}{\\tan ' . $y . '^\\circ} = ' . mlb_rd($e, 4) . '$, so ' . mlb_rd($e, 1) . ' m.'], ['dp' => 1, 'unit' => 'm']],
        ], 'Two right-angled triangles share the height.');
    };
    // B · Statistics · grouped data: mean, modal and median class, a probability.
    $f['MC-118'][] = static function (MlbRng $r) {
        do { $fs = []; for ($i = 0; $i < 5; $i++) $fs[] = $r->int(2, 14); $mx = max($fs); } while (count(array_keys($fs, $mx)) !== 1);
        $cls = ['1-10', '11-20', '21-30', '31-40', '41-50']; $mid = [5.5, 15.5, 25.5, 35.5, 45.5]; $N = array_sum($fs); $sfx = 0; foreach ($fs as $i => $fq) $sfx += $fq * $mid[$i]; $mean = $sfx / $N;
        $cum = 0; $medc = 0; foreach ($fs as $i => $fq) { $cum += $fq; if ($cum >= $N / 2) { $medc = $i; break; } }
        $modc = array_search($mx, $fs, true); $over = $fs[3] + $fs[4];
        $acc = static fn(string $c) => [str_replace('-', ' - ', $c), str_replace('-', ' to ', $c), str_replace('-', '–', $c)];
        $desc = implode('; ', array_map(static fn($c, $fq) => $c . ': ' . $fq, $cls, $fs));
        $cums = []; $cc = 0; foreach ($fs as $fq) { $cc += $fq; $cums[] = $cc; }
        return mlb_w_th('B', 'The marks scored by ' . $N . ' students in a test were grouped as follows (marks: number of students) — ' . $desc . '.', [
            ['Using the class mid-values, find the mean mark, correct to one decimal place.', 'num', mlb_rd($mean, 1), 4, ['Mid-values 5.5, 15.5, 25.5, 35.5, 45.5; $\\sum fx = ' . mlb_dec($sfx) . '$.', 'Mean $= \\frac{' . mlb_dec($sfx) . '}{' . $N . '} = ' . mlb_rd($mean, 3) . '$, so ' . mlb_rd($mean, 1) . '.'], ['dp' => 1]],
            ['Write down the modal class.', 'text', $cls[$modc], 2, ['The class with the highest frequency, ' . $mx . ', is ' . $cls[$modc] . '.'], ['accept' => $acc($cls[$modc])]],
            ['Find the class that contains the median.', 'text', $cls[$medc], 3, ['Cumulative frequencies: ' . implode(', ', $cums) . '.', 'The middle mark is number ' . mlb_dec(($N + 1) / 2) . ' in order, which falls in ' . $cls[$medc] . '.'], ['accept' => $acc($cls[$medc])]],
            ['A student is chosen at random. Find the probability that the student scored more than 30 marks, in its lowest terms.', 'frac', mlb_frac($over, $N), 3, ['$' . $fs[3] . ' + ' . $fs[4] . ' = ' . $over . '$ students scored 31 or more: $' . (mlb_gcd($over, $N) > 1 ? '\\frac{' . $over . '}{' . $N . '} = ' : '') . mlb_ftex($over, $N) . '$.'], ['form' => 'lowest']],
        ], 'Use the mid-value of each class for the mean, and the cumulative frequency for the median.');
    };
    // B · Statistics · a frequency table with an unknown.
    $f['MC-117'][] = static function (MlbRng $r) {
        do { $fs = []; for ($i = 0; $i < 6; $i++) $fs[] = $r->int(1, 9); $j = $r->int(0, 5); $x = $fs[$j];
            $N = array_sum($fs); $S = 0; foreach ($fs as $i => $fq) $S += ($i + 1) * $fq; $mean = $S / $N; $mx = max($fs); }
        while (abs($mean * 10 - round($mean * 10)) > 1e-9 || abs($mean - ($j + 1)) < 1e-9 || count(array_keys($fs, $mx)) !== 1);
        $vals = []; foreach ($fs as $i => $fq) for ($t = 0; $t < $fq; $t++) $vals[] = $i + 1; $med = $N % 2 ? $vals[intdiv($N, 2)] : ($vals[$N / 2 - 1] + $vals[$N / 2]) / 2;
        $mode = array_search($mx, $fs, true) + 1; $gt4 = $fs[4] + $fs[5];
        $desc = implode(', ', array_map(static fn($i, $fq) => 'score ' . ($i + 1) . ': ' . ($i === $j ? '$x$' : $fq), array_keys($fs), $fs));
        return mlb_w_th('B', 'A die was thrown a number of times. The frequencies of the scores were — ' . $desc . '. The mean score is ' . mlb_dec($mean) . '.', [
            ['Find $x$.', 'num', (string)$x, 4, ['$\\frac{' . ($S - ($j + 1) * $x) . ' + ' . ($j + 1) . 'x}{' . ($N - $x) . ' + x} = ' . mlb_dec($mean) . '$.', '$' . ($S - ($j + 1) * $x) . ' + ' . ($j + 1) . 'x = ' . mlb_dec($mean * ($N - $x)) . ' + ' . mlb_dec($mean) . 'x$, so $x = ' . $x . '$.']],
            ['Find the median score.', 'num', mlb_dec($med), 3, ['There are ' . $N . ' throws; the median is the ' . ($N % 2 ? mlb_ord(intdiv($N, 2) + 1) . ' value' : 'mean of the ' . mlb_ord($N / 2) . ' and ' . mlb_ord($N / 2 + 1) . ' values') . ': ' . mlb_dec($med) . '.']],
            ['Write down the mode.', 'num', (string)$mode, 2, ['The score with the highest frequency (' . $mx . ') is ' . $mode . '.']],
            ['One of the throws is picked at random. Find the probability that its score is greater than 4, in its lowest terms.', 'frac', mlb_frac($gt4, $N), 3, ['Scores 5 and 6: $' . $fs[4] . ' + ' . $fs[5] . ' = ' . $gt4 . '$ of ' . $N . ': $' . mlb_ftex($gt4, $N) . '$.'], ['form' => 'lowest']],
        ], 'Mean = total of scores ÷ number of throws; write both with $x$.');
    };
    // A · Statistics · mean, variance, standard deviation.
    $f['MC-119'][] = static function (MlbRng $r) {
        do { $xs = []; for ($i = 0; $i < 5; $i++) $xs[] = $r->int(2, 25); $S = array_sum($xs); } while ($S % 5 !== 0 || count(array_unique($xs)) < 4);
        $m = intdiv($S, 5); $ss = array_sum(array_map(static fn($v) => ($v - $m) ** 2, $xs)); $var = $ss / 5; $sd = sqrt($var);
        return mlb_w_th('A', 'The numbers of goals scored by a team in five matches were ' . implode(', ', $xs) . '.', [
            ['Find the mean.', 'num', (string)$m, 2, ['$\\frac{' . $S . '}{5} = ' . $m . '$.']],
            ['Find the variance.', 'num', mlb_dec($var), 3, ['Squared deviations from ' . $m . ': ' . implode(', ', array_map(static fn($v) => (string)(($v - $m) ** 2), $xs)) . '; total ' . $ss . '.', 'Variance $= ' . $ss . ' \\div 5 = ' . mlb_dec($var) . '$.']],
            ['Find the standard deviation, correct to two decimal places.', 'num', mlb_rd($sd, 2), 3, ['$\\sqrt{' . mlb_dec($var) . '} = ' . mlb_rd($sd, 4) . '$, so ' . mlb_rd($sd, 2) . '.'], ['dp' => 2]],
        ], 'Variance is the mean of the squared deviations.');
    };
    // B · Statistics · probability without replacement.
    $f['MC-120'][] = static function (MlbRng $r) {
        do { $a = $r->int(2, 7); $g = $r->int(2, 7); $bl = $r->int(2, 7); } while ($a === $g && $g === $bl);
        $n = $a + $g + $bl; $D = $n * ($n - 1); $rr = $a * ($a - 1); $same = $rr + $g * ($g - 1) + $bl * ($bl - 1); $nob = ($n - $bl) * ($n - $bl - 1);
        return mlb_w_th('B', 'A bag holds ' . $a . ' red, ' . $g . ' green and ' . $bl . ' blue beads. Two beads are taken out at random, one after the other, without replacement.', [
            ['Find the probability that both are red.', 'frac', mlb_frac($rr, $D), 3, ['$\\frac{' . $a . '}{' . $n . '} \\times \\frac{' . ($a - 1) . '}{' . ($n - 1) . '} = ' . mlb_ftex($rr, $D) . '$.']],
            ['Find the probability that both are the same colour.', 'frac', mlb_frac($same, $D), 3, ['Both red, both green or both blue: $\\frac{' . $rr . ' + ' . ($g * ($g - 1)) . ' + ' . ($bl * ($bl - 1)) . '}{' . $D . '} = ' . mlb_ftex($same, $D) . '$.']],
            ['Find the probability that they are different colours.', 'frac', mlb_frac($D - $same, $D), 3, ['$1 - ' . mlb_ftex($same, $D) . ' = ' . mlb_ftex($D - $same, $D) . '$.']],
            ['Find the probability that at least one is blue.', 'frac', mlb_frac($D - $nob, $D), 3, ['No blue: $\\frac{' . ($n - $bl) . '}{' . $n . '} \\times \\frac{' . ($n - $bl - 1) . '}{' . ($n - 1) . '} = ' . mlb_ftex($nob, $D) . '$.', 'At least one blue $= 1 - ' . mlb_ftex($nob, $D) . ' = ' . mlb_ftex($D - $nob, $D) . '$.']],
        ], 'After the first bead there is one fewer in the bag.');
    };
    // B · Statistics & Trigonometry · a triangle from its three sides.
    $f['MC-114'][] = static function (MlbRng $r) {
        [$a, $b, $c, $t] = $r->pick([[3, 5, 7, 120], [7, 8, 13, 120], [5, 16, 19, 120], [3, 8, 7, 60], [5, 8, 7, 60], [8, 15, 13, 60], [7, 15, 13, 60]]); $k = $r->int(1, 3); $a *= $k; $b *= $k; $c *= $k;
        $area = 0.5 * $a * $b * sin(deg2rad($t)); $ht = 2 * $area / $c; $sm = min($a, $b, $c); $o1 = $a + $b + $c - $sm - max($a, $b, $c); $o2 = max($a, $b, $c);
        $ang = rad2deg(acos(($o1 * $o1 + $o2 * $o2 - $sm * $sm) / (2 * $o1 * $o2)));
        return mlb_w_th('B', 'In triangle $XYZ$, $|YZ| = ' . $a . '$ cm, $|XZ| = ' . $b . '$ cm and $|XY| = ' . $c . '$ cm.', [
            ['Find $\\angle XZY$, the angle opposite the side of ' . $c . ' cm.', 'num', (string)$t, 3, ['$\\cos Z = \\frac{' . $a . '^2 + ' . $b . '^2 - ' . $c . '^2}{2(' . $a . ')(' . $b . ')} = ' . ($t === 120 ? '-' : '') . '\\frac{1}{2}$, so $Z = ' . $t . '^\\circ$.'], ['unit' => '°']],
            ['Find the area of the triangle, in cm², correct to one decimal place.', 'num', mlb_rd($area, 1), 3, ['$\\frac{1}{2} \\times ' . $a . ' \\times ' . $b . ' \\times \\sin ' . $t . '^\\circ = ' . mlb_rd($area, 4) . '$, so ' . mlb_rd($area, 1) . ' cm².'], ['dp' => 1]],
            ['Find the perpendicular distance from $Z$ to $XY$, correct to one decimal place.', 'num', mlb_rd($ht, 1), 3, ['Area $= \\frac{1}{2} \\times ' . $c . ' \\times d$, so $d = \\frac{2 \\times ' . mlb_rd($area, 4) . '}{' . $c . '} = ' . mlb_rd($ht, 4) . '$, so ' . mlb_rd($ht, 1) . ' cm.'], ['dp' => 1, 'unit' => 'cm']],
            ['Find the smallest angle of the triangle, correct to one decimal place.', 'num', mlb_rd($ang, 1), 3, ['The smallest angle is opposite the shortest side, ' . $sm . ' cm.', '$\\cos\\theta = \\frac{' . $o1 . '^2 + ' . $o2 . '^2 - ' . $sm . '^2}{2(' . $o1 . ')(' . $o2 . ')}$, so $\\theta = ' . mlb_rd($ang, 3) . '^\\circ \\approx ' . mlb_rd($ang, 1) . '^\\circ$.'], ['dp' => 1, 'unit' => '°']],
        ], 'Three sides known: the cosine rule gives an angle.');
    };
    // A · Graphs · a line segment and its perpendicular bisector.
    $f['MC-095'][] = static function (MlbRng $r) {
        do { $m = $r->nz(-3, 3); $s = $r->nz(-2, 2); $x1 = $r->int(-6, 6); $y1 = $r->int(-6, 6); } while (abs($m) === 1 && $r->int(0, 1) === 0);
        $dx = 2 * $m * $s; $dy = -2 * $s; $x2 = $x1 + $dx; $y2 = $y1 + $dy; $mx = $x1 + intdiv($dx, 2); $my = $y1 + intdiv($dy, 2); $c = $my - $m * $mx;
        $key = ($m === 1 ? 'x' : ($m === -1 ? '-x' : $m . '*x')) . ($c === 0 ? '' : ($c > 0 ? ' + ' . $c : ' - ' . (-$c)));
        return mlb_w_th('A', '$A$ is the point $(' . $x1 . ', ' . $y1 . ')$ and $B$ is the point $(' . $x2 . ', ' . $y2 . ')$.', [
            ['Find the gradient of $AB$.', 'frac', mlb_frac($dy, $dx), 2, ['$\\frac{' . $y2 . ' - ' . ($y1 < 0 ? '(' . $y1 . ')' : $y1) . '}{' . $x2 . ' - ' . ($x1 < 0 ? '(' . $x1 . ')' : $x1) . '} = ' . mlb_ftex($dy, $dx) . '$.']],
            ['Find the midpoint of $AB$.', 'pair', [$mx, $my], 2, ['$\\left(\\frac{' . $x1 . ' + ' . mlb_w_c($x2) . '}{2}, \\frac{' . $y1 . ' + ' . mlb_w_c($y2) . '}{2}\\right) = (' . $mx . ', ' . $my . ')$.'], ['labels' => ['x', 'y'], 'point' => true]],
            ['Find the equation of the perpendicular bisector of $AB$, in the form $y = mx + c$.', 'expr', $key, 4, ['The perpendicular gradient is $-1 \\div \\left(' . mlb_ftex($dy, $dx) . '\\right) = ' . $m . '$.', 'Through $(' . $mx . ', ' . $my . ')$: $y - ' . ($my < 0 ? '(' . $my . ')' : $my) . ' = ' . $m . '(x - ' . ($mx < 0 ? '(' . $mx . ')' : $mx) . ')$, so $y = ' . mlb_lterm($m, 'x') . mlb_sterm($c) . '$.'], ['show' => '$y = ' . mlb_lterm($m, 'x') . mlb_sterm($c) . '$']],
        ], 'A perpendicular bisector passes through the midpoint at right angles.');
    };
    // B · Graphs · a velocity–time graph and a comparison.
    $f['MC-092'][] = static function (MlbRng $r) {
        do { $v = 2 * $r->int(5, 15); $t1 = $r->int(2, 10); $t2 = $r->int(10, 40); $t3 = $r->int(2, 10); } while ($v % $t1 !== 0 || ($v * $t3) % 2 !== 0 || ($v * $t1) % 2 !== 0 || $t1 === $t3 || $v > 5 * $t1 || $v > 7 * $t3);   // a car: at most 5 m/s² up, 7 m/s² braking
        $acc = intdiv($v, $t1); $D1 = intdiv($v * $t1, 2); $D2 = $v * $t2; $D3 = intdiv($v * $t3, 2); $D = $D1 + $D2 + $D3; $T = $t1 + $t2 + $t3;
        return mlb_w_th('B', 'A car starts from rest and accelerates uniformly to ' . $v . ' m/s in ' . $t1 . ' s. It travels at that speed for ' . $t2 . ' s and then decelerates uniformly to rest in ' . $t3 . ' s.', [
            ['Find the acceleration, in m/s².', 'num', (string)$acc, 3, ['Gradient of the first part: $\\frac{' . $v . '}{' . $t1 . '} = ' . $acc . '$ m/s².']],
            ['Find the total distance travelled, in metres.', 'num', (string)$D, 3, ['Area under the graph: $' . $D1 . ' + ' . $D2 . ' + ' . $D3 . ' = ' . $D . '$ m.'], ['unit' => 'm']],
            ['Find the average speed for the whole journey, in m/s, correct to two decimal places.', 'num', mlb_rd($D / $T, 2), 3, ['$\\frac{' . $D . '}{' . $T . '} = ' . mlb_rd($D / $T, 4) . '$, so ' . mlb_rd($D / $T, 2) . ' m/s.'], ['dp' => 2]],
            ['How much further does the car travel at the steady speed than while speeding up and slowing down together?', 'num', (string)($D2 - $D1 - $D3), 3, ['$' . $D2 . ' - (' . $D1 . ' + ' . $D3 . ') = ' . ($D2 - $D1 - $D3) . '$ m.'], ['unit' => 'm']],
        ], 'Gradient is acceleration; area is distance.');
    };

    return $f;
}
