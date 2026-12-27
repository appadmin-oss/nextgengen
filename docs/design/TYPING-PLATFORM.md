# Decision: a typing platform stronger than TypingMaster and EdClub (27 Dec 2026)

Status: **accepted for build**, in four phases. The course that exists (docs/TYPING.md) is phase 0.

## Where the bar is

| | TypingMaster | EdClub (TypingClub school edition) | NGG after this plan |
|---|---|---|---|
| Adaptive practice | Weak keys and letter pairs, custom review | Fixed lesson path | Weak keys **and** letter pairs, decaying model, review lessons inserted by the model |
| Fitted to the learner | Speed-based lesson length | Grade bands | Age goals, placement, stuck / warm-up / tired rules, daily AI paragraph (cached, rules fallback) |
| Tests | 1–30 min, printable certificate | Tests with teacher-made certificates | 1, 3, 5 min tests; an NGG certificate with a verify code (existing certificates system) |
| Games | Bubbles, Strike, KeyMagnet | Many | Original games built on the learner's own weak keys and pairs (no copies) |
| Teacher side | — | Classes, reports, assign lessons | Instructor area: the class's typing, who is stuck, assign a unit; the parent's monthly report carries it |
| Accessibility | — | Low vision, dyslexia, one-handed, screen readers | Large text, wide spacing, a dyslexia-friendly face, high contrast, one-handed courses, screen-reader mode |
| Context | Generic | Generic, US | Nigerian words and names; works offline; runs on a shared centre computer |

Sources: typingmaster.com, typingmaster.com/games, Common Sense Media's TypingClub review, TypingClub's accessibility
docs, Educators' Technology on TypingClub (links in the chat record of 27 Dec 2026).

## Architecture

**One table for typing, not `study_sessions`.** Tests, games and reports need typing-specific fields and an index by
class. Migration 263: `typing_runs (id, memberId, kind ['lesson'|'practice'|'test'|'game'|'placement'], lesson,
durationS, wpm, accuracy, errors, at, day)` with `(memberId, at)` and `(kind, at)`. `study_sessions` still gets one
row per run (the study record and weekly minutes stay one source); `typing_runs` holds the detail.

**The model stays in `member_state`**, now two keys: `typing.keys` (per key) and `typing.pairs` (per letter pair,
the same decay; a pair is weak when missed 10%+ over 15+ tries). The page sends a run's per-key and per-pair counts;
the server merges, so two devices agree.

**Text generation stays rules-first.** `typText` gains a PAIRS kind; review lessons are generated after each unit from
the model. The AI paragraph remains one a day, cached, inside the study allowance.

**Tests and certificates.** A test is a fixed-length run (60/180/300 s) on unseen text; net wpm = (correct chars / 5)
/ minutes. A certificate is issued through the existing certificates domain (verify code, printable), at bands
(20, 30, 40, 50+ wpm at ≥ 95%), best result kept, never reissued for a lower one.

**Instructor view** in the instructor bundle (`app-instructor`), capability-scoped like every roster: per class, each
member's lesson, best test, weak keys, last active, "stuck" (three fails); assigning a unit writes a `member_state`
`typing.assigned` the course reads as "up next". Centre scoping on the way in, one grouped query (no N+1).

**Accessibility** is a member setting (`typing.a11y`): text size, letter spacing, face, contrast, one hand
(left/right courses re-order the lessons to that hand's keys), and a screen-reader mode that announces the next
character and each error through a polite live region instead of drawing the keyboard.

## Phases

1. **Measure and prove**: `typing_runs` (migration 263), letter pairs, review lessons, timed tests, certificate, a
   progress chart (speed and accuracy over time, from the kit), the finger guide (a hand diagram, SVG, one renderer).
2. **Everyone can use it**: accessibility settings, one-handed courses.
3. **Teachers and parents**: instructor class view and assign; typing in the parent's monthly report.
4. **Play**: two original games on the learner's own weak keys and pairs; a Saturday class race on the centre's
   screen.

Each phase ships with its tests (PHP suite for the model, tests and certificates; the study-tools browser suite for
the page) and an update to docs/TYPING.md.
