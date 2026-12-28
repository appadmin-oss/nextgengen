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
| Computer, or a tablet with a keyboard | Owner, 28 Dec 2026, decided by the DEVICE, never by screen size or pointer (`typDeviceKind`): phone, tablet or computer from the user agent and `userAgentData.mobile`; an iPad asking for desktop pages (Macintosh with touch points) is a tablet. A phone shows "Practise on a computer" and never opens a lesson. A tablet shows "Connect a keyboard" until a letter key is pressed on the course page (no text box is focused there, so it can only be a real keyboard; owner: "allow iPads with a keyboard"), then the lessons open for the session. The server refuses a phone's run always and a tablet's unless the page says it saw a keyboard (`typing_device_refused`, `computer_only`, from the request's own `User-Agent` and `Sec-CH-UA-Mobile`). |
| The lesson screen | A white stage over the whole window (drawn on the page body). A plain bar: close (Esc), the lesson's name in the middle, new text, and a hairline of progress. Before the first key: the new keys as keycaps with their finger, one sentence, the goal. Then one big line of text, no box, fading at both edges, sliding under a blinking caret; a slip turns the letter red and shakes the line. Above it, once typing starts: accuracy, keys in a row, and speed from the second unit on. Below it, one line: the finger to use, or a cheer. A quiet white keyboard: the next key dark, that finger's keys tinted; two hands seen from above, one soft grey silhouette (fingers of real lengths fanning from the palm, the thumb angled to the space bar, a nail on each tip) with the finger for the next key filled in its colour, and the other hand's little finger when Shift is held; shown only when needed. The result: stars, a verdict, three numbers, one sentence of advice, the slowest keys as keycaps, the best run; Enter and Esc. |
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

## Tests and certificates (owner, 28 Dec 2026)

Three tests under the lessons: 1, 3 and 5 minutes (`TYP_TESTS`). A test is unseen text — everyday Nigerian sentences
(`TYP_TEST_TEXT`), with the course's own sentences, questions and numbers — always more than anyone could type in the
time, so the clock ends it, not the text. The clock starts at the first key. Speed is the characters typed right over
the test's whole length (wpm = characters ÷ 5 ÷ minutes); accuracy as in the lessons. No keyboard, hands or finger
hints are drawn: a test measures what the lessons taught.

A 3- or 5-minute test at 95% accuracy or better earns a certificate at the highest band reached: 20, 30, 40 or 50+
words a minute (`TYPING_CERT_BANDS`). The server decides, never the page (`member.tools.typing.test`,
`study_typing_test`): the length must be one offered, the numbers must agree with each other (characters ÷ 5 per
minute is the speed, within one), the human-speed cap and the device rule apply, and a certificate is issued only for a
band above every band the member already holds — never twice, never for a lower result.

The certificate is an NGG document, the Club's own (`documents.php`, `doc_club_issue` scope `typing`): the same A4
landscape sheet as the course, promotion and God-tier certificates, in the technology style (`club_cert_style`), its
background woven from the course's drills, the band in the hexagon badge ("WPM 30"), the test's numbers beside it, the
Head of the Club's and the Programme Director's signature lines, and a QR code with its number (`NGG-CLT-YYYY-#####`)
and check code. It is frozen at issue and printed or saved as a PDF by the browser. `/verify` shows the holder's first
name and initial, the band and the accuracy. `typing_certs` (migration 263) keeps the band per member, so a lower
result never issues one; its `certId` is the document's number. Staff revoke one with the "revoke a certificate" box
(`admin.cert.revoke`, under `curriculum`, not `summer`): the sheet and the verify page then say it is revoked.
A merge keeps the survivor's own certificates and moves the rest (`MOVE_UNIQUE`).

## Badges (owner, 28 Dec 2026)

Seventeen badges, worked out by the server from the typing record and never stored (`typing_badges`, the rule of
`domain/achievements.php`): First keys; one per unit (Home row, Top row, Bottom row, Capitals, Numbers, Real writer:
a run on the unit's last lesson at its accuracy bar); Sharp shooter and Flawless ten (one and ten lessons with no
slips); Seven days (typed seven days in a row) and Ten-minute habit (ten minutes on ten days); Under the clock (a test
taken); 20, 30, 40 and 50 words a minute at 95% — counted only in tests and the Real writing lessons, never in the
short drills; and Certified. Each is a hexagon, the certificate's shape, coloured by its family when earned, grey with
a lock and a line saying how to earn it when not. The course shows them earned first, then the next four, with
"Show all"; a result names the badges that go earned ("New badge"); and earned badges join the member's
Achievements (`member_achievements_for`), so the portal and the family see them with the rest.

## Why it works this way: the psychology (28 Dec 2026)

What the research says, and what the course does about it. The evidence on children and typing specifically is thin
(small studies, some by curriculum vendors), so each rule below is the conservative reading.

| Finding | What the course does |
|---|---|
| **Accuracy before speed.** Typing teachers turn speed scores off in the first modules: an early clock pushes children to rush and builds errors into their fingers ([Read and Spell](https://readandspell.com/node/1102); [Tes](https://www.tes.com/magazine/archive/learning-type-speed-and-accuracy)). Children from about 6 can learn touch typing ([ERIC ED313002](https://files.eric.ed.gov/fulltext/ED313002.pdf)). | No live speed in the home-row unit; its goal line says "Aim for 90% accuracy. Go slowly; speed comes later." Accuracy and keys-in-a-row are shown. Speed appears from the top row on, and on every result. |
| **Praise the method, not the child.** Fifth-graders praised for intelligence chose easier tasks and did worse after a setback; praise for effort did the opposite ([Mueller & Dweck 1998](https://www.columbia.edu/cu/psychology/courses/3615/Readings/Mueller_Dweck.pdf); [Pomerantz & Kempner, PMC3655123](https://pmc.ncbi.nlm.nih.gov/articles/PMC3655123)). Replications are mixed and the effect is weaker in adolescence ([NSF PAR](https://par.nsf.gov/servlets/purl/10572660)), so the words stay plain. | Cheers name the strategy ("Slow and careful works", "Eyes on the screen is paying off"), never "Brilliant". A failed go says what to change ("slow down a little", "eyes on the screen"), not how good the child is. |
| **Guidance that fades.** Help on every trial makes learners rely on it instead of their own feel; the evidence is mixed but leans toward fading it ([PMC10933749](https://pmc.ncbi.nlm.nih.gov/articles/PMC10933749); [Frontiers 2016](https://www.frontiersin.org/articles/10.3389/fnins.2016.00251/full)). | The hands show in the first unit, for a lesson's new keys, and after a slip; otherwise the keyboard alone guides. |
| **Rewards can crowd out the reason to learn.** Points and leaderboards show small, inconsistent effects on motivation and can turn it extrinsic; autonomy and competence matter more ([Springer 2023 meta-analysis](https://link.springer.com/article/10.1007/s11423-023-10337-7); [arXiv 2203.16175](https://arxiv.org/pdf/2203.16175)). | No points, coins or leaderboard. Stars measure the lesson's own standard; keys-in-a-row is information, not a prize. The child chooses: try again, slow lap, weak keys, or skip. |
