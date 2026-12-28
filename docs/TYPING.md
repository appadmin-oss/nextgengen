# The typing course

`/study/tools/typing` — a standard touch-typing course that fits itself to the child. Code:
`src/modules/tools/tools-typing.jsx` (the page), `api/_lib/domain/study-tools.php` (the record and the daily text),
`.typ-*` in `styles-app.css`. Tests: `tests/study-tools.test.js` (the course in a browser, the rules) and the
"typing ·" checks in `api/tests/run.php`.

Typing Club is not open source, and NGG does not copy it. The drill shapes come from **QuickQWERTY**
(<https://github.com/susam/quickqwerty>, © 2008–2026 Susam Pal, MIT licence, kept in
`vendor/licenses/quickqwerty-LICENSE.txt`); the words, sentences and everything else are NGG's own.

## The course

Six units, 27 lessons, in order: the home row, the top row, the bottom row, capitals and punctuation, numbers, real
writing. A key lesson is built like QuickQWERTY's: **grip** (each new key to its finger's home key and back,
`frfr rfrf`), the new keys alone, the new keys mixed with the ones already known, words that use them, and one
**word ladder** (`s su sur surf`). Only keys taught so far ever appear; the test checks 59 seeds of every lesson.
A wrong key does not move the cursor. The guidance under the title names the finger and the home key it comes back to.

A lesson passes at the unit's accuracy (90–94%) and the lesson's speed goal. Stars: one for a pass, two at 95%, three
at 97% and a quarter over the goal.

## What makes it fit the child — rules, no AI, no cost

| Rule | What it does |
|---|---|
| Goals by age | 11 and under ×0.75, 15 and over ×1.15, never under 5 wpm. The accuracy bar does not move. Age from `members.dob`, Lagos time. |
| Placement | A child who can already type takes a one-minute check: ≥25 wpm at 95% starts at Real writing, ≥18/93% Numbers, ≥12/92% Capitals, ≥8/90% the bottom row, else the home row. |
| Weak keys | Every key pressed is measured: missed or not, and the wait before it. Older runs fade (×0.85 a run). A key pressed 12+ times is weak when missed 8%+ of the time or 1.5× slower than the child's middle key; the four worst are shown, marked on the keyboard, and practised. |
| Stuck | Three goes in a row short of the lesson up next: a slow lap (half as long, no clock) and practice on the weak keys are offered. |
| Warm-up | Back after two days or more: one passed lesson first, one with a weak key in it if there is one. |
| Tired | Five goes in fifteen minutes with the last three's accuracy 4 points under the first two's: take a break. |
| Computer only | Owner, 28 Dec 2026, decided by the DEVICE, never by screen size or pointer: the browser's own report (`userAgentData.mobile`), else the user agent (Android, iPhone, iPad, iPod, "Mobile", Kindle/Silk), and an iPad asking for desktop pages (it says Macintosh but has touch points). A phone or tablet shows "Practise on a computer", the progress and the lesson map, and opens no lesson; a narrow window on a computer still opens lessons. The server refuses a run from a phone or tablet too (`computer_only`, read from the request's own `User-Agent` and `Sec-CH-UA-Mobile`, never the body). A phone's glass keyboard has no home row to learn, and its speeds would mean nothing. |
| The lesson screen | A stage over the whole window (drawn on the page body): a bar with Close (Esc), the lesson, a progress bar, New text, the keys right in a row, speed and accuracy; one big line of text that slides under a still cursor; a get-ready line before the first key; the keyboard coloured by finger (eight colours, the one set of values off the kit's scale because they are data) with the next key dark; two hands with the finger to use lit; a cheer at 10, 25 and 50 in a row; a shake on a miss (none under reduced motion). The result is big numbers, stars, the best run, and the slowest keys ringed on the keyboard; Enter takes the main button. The course is a map of lesson tiles per unit, the next one ringed. |
| Human speed | A run faster than 200 wpm, or one whose median gap between keys is under 40 ms, is a stuck key or pasted text: the page says so and does not save it, and the server refuses it (`too_fast`) and never reads such a run back as a best speed. |
| Rhythm | Very uneven gaps between keys at under 20 wpm read as looking down for keys, and the result says so. |
| Daily goal | Ten minutes a day, and the days in a row (Lagos days). Being done is said once; more is not pushed. |

## AI, sparingly

One practice paragraph a day for a member, written around their weak keys for their age band
(`member.tools.typing.text`). The prompt carries the weak keys, the characters allowed and an age band — never the
child's name. It is cached for the day in `member_state` (`typing.text.<day>`), comes out of the daily study allowance
(`study_ai_take`, refunded on failure), is tried at most twice a day (`TYPING_AI_TRIES`), and must pass a shape check
(150–520 plain characters) and the distress filter. In every other case — AI off, busy, used up, a bad answer, no weak
keys — the answer is `source: "rules"` and the page builds the practice drill itself. Practice never waits on AI.

## The record

A member's runs are `study_sessions` rows (`tool = 'typing'`, `label = 'course:<lesson>'`), so they count in the study
record and the weekly minutes; the key model is `member_state` `typing.keys`. A visitor's runs and model stay on the
device (`ngg-typing-course-v1`, `ngg-typing-keys-v1`) and say so.
