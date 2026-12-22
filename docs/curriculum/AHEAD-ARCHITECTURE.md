# The school clock — architecture for keeping members ahead of school

*21 Dec 2026. Design, not code. Implements `NGG-AHEAD-OF-SCHOOL.md`. Written against `afv/zen-cerf-n0zf44`
(latest code `2d490df9`), CLAUDE.md, and the organisation's Five Operating Tests.*

> **Changed 22 Dec 2026 — families enter it themselves.** Where this document has a Centre Lead linking the
> school, confirming the class, entering term dates or collecting schemes, the owner's decision is that the
> member or guardian enters each of these. Staff keep the coverage view and fill only what nobody entered.
> Later the same day, more exactly: **the child** enters them ("the kids do"), and the class is not entered at
> all when the record has it — it comes from the child's data and their termly report, including promotion
> ([STUDY-HOURS.md](STUDY-HOURS.md) §9–11).
> Phase 1, the compulsory study hours, is built: see [STUDY-HOURS.md](STUDY-HOURS.md), whose §6 is the road
> from there to full-time learning.

---

## 0. The problem in one sentence

To put a child ahead, the platform must answer **"what will this child's school teach them in the next two
weeks, and how ready are they for it?"** for every member, every day, on shared hosting, with data that
arrives late, partially and from outside.

Everything below is built around one function that answers the first half — the **school clock** — and keeps
the second half (readiness) in the Labs, where it already lives.

## 1. What exists, and what is wrong with it for this purpose

| Need | What the code has | Problem |
|---|---|---|
| The child's school | `members.school` — free text. A `schools` table exists (GRID3 Lagos + Ogun, `events.php:1073`, migration ~`db.php:4618`) and feeds the application picker | **The member is not linked to it.** A name string cannot carry a scheme of work |
| The child's class | Summer: `grade` as an international number with the date recorded (`registration.php:305`, `person_grade`). Club: `class` as free text in `profileJson` (`admin2.php:1112`) | **Two encodings, one meaning.** Neither says which curriculum edition the class is on |
| The school calendar | `RESULTS_TERM_ENDS = [1 => '12-15', 2 => '04-10', 3 => '07-25']` (`school-results.php:49`) | **A calendar as a constant.** Lagos 2026/27 actually ends 18 Dec, 16 Apr, 30 Jul; term *starts* are not known at all |
| The school's topics | Nothing. `study-drill.php` takes the topic as free text | No reference data |
| Readiness | Lab mastery per competency (`mlab_state`), spaced reviews, the explain-back | Good, but keyed by the Lab's ladder, and **band-gated** (`mlb_unlocked` → `mlb_promo_band_open`) so school topics in a higher band cannot be practised |
| Jobs | `api/tools/run-jobs.php`, a daily host cron | Fine: there are no workers and none are needed |

The first three rows are **data hygiene that has to happen before any feature**: a plan built on a free-text
school, an ambiguous class and a guessed calendar is wrong for most children, quietly.

## 2. Bounded contexts

Five, with one owner each. The arrows are the only dependencies allowed.

```
  ┌──────────────────┐    ┌───────────────────────┐
  │ 1. Reference      │    │ 2. Schools             │
  │ NERDC editions,   │    │ schools, calendars,    │
  │ topics, rollout   │◄───┤ schemes of work        │
  └────────┬─────────┘    └──────────┬────────────┘
           │                           │
           ▼                           ▼
  ┌─────────────────────────────────────────────┐
  │ 3. The school clock (derived, read-only)     │
  │ school × class × date → topics, provenance   │
  └────────────────────┬────────────────────────┘
                       │  joined with
  ┌────────────────────▼────────────────────────┐
  │ 4. Readiness — the Labs (existing)           │
  │ mastery per competency, reviews, unlocks     │
  └────────────────────┬────────────────────────┘
                       ▼
  ┌─────────────────────────────────────────────┐
  │ 5. Surfaces — member card, parent report,    │
  │ Saturday session sheet, Summer groups        │
  └─────────────────────────────────────────────┘
```

| Context | Owns | Owner (capability) | Changes |
|---|---|---|---|
| Reference | NERDC editions, topics in order, topic → competency map, which edition each class is on per state | `curriculum` | Rarely — a NERDC revision, a new class phased in |
| Schools | the member ↔ school link, each school's calendar and scheme of work per class per term | centre staff with `curriculum`, **centre-scoped** | Termly |
| School clock | nothing — it is a pure function of 1 and 2 | — | Never written to |
| Readiness | mastery, reviews (existing tables) | the Labs | Every practice |
| Surfaces | nothing new; they read 3 and 4 | per surface | — |

**The load-bearing decision: the clock is derived, never stored per member.** Members at the same school in
the same class share one answer. A centre with 300 members in 25 schools × 4 classes resolves 100 timelines,
not 300; the member's own part is the mastery overlay the Labs already hold. That keeps it cheap on shared
hosting and means correcting one school's scheme fixes it for every child there at once.

## 3. Vocabulary — fix it before the code exists

CLAUDE.md §5 exists because one word with two meanings broke things repeatedly. Every obvious word here is
already taken:

| Word | Already means | So the new concept is called |
|---|---|---|
| class | a Club class (`club-class.php`) | **school class**, a code: `P1`…`P6`, `JSS1`…`JSS3`, `SS1`…`SS3` |
| curriculum | what the Club teaches (`domain/curriculum.php`, `curriculum_units`) | **school curriculum** / **NERDC edition**; tables prefixed `sc_` |
| level | a member's Club level | not used |
| week | a Club unit's week | **school week**, ISO Monday, always with a term key |
| cohort | a member's intake year | not used |
| edition | a Summer School season | **NERDC edition** only in full; the column is `ncEdition` |

Add these rows to CLAUDE.md §5 when the first table lands.

## 4. Data model

Column names camelCase, per the house rule. Each is one migration on the ladder (from 257), mirrored into
`db/schema-mysql.sql`.

```
sc_editions        id, code ('nerdc-2025-bec', 'nerdc-2025-ssec', 'nerdc-2013'), title, publishedOn
sc_topics          id, ncEdition, schoolClass, subject, position, title, theme
                   UNIQUE (ncEdition, schoolClass, subject, position)
sc_topic_comps     topicId, compId ('MC-072', 'EL-…', 'PH-…'), weight ('core' | 'support')
sc_rollout         state, schoolClass, schoolYear ('2026/27'), ncEdition     -- which edition a class is on
school_calendars   id, schoolId NULL, state, schoolYear, term (1–3), startsOn, endsOn, midtermFrom, midtermTo,
                   source ('state' | 'school' | 'family'), confirmedBy, confirmedAt
school_schemes     id, schoolId, schoolClass, subject, termKey ('2026/27-2'), status ('draft' | 'confirmed'),
                   source ('school' | 'centre' | 'family'), updatedBy, updatedAt
school_scheme_weeks schemeId, week (1–14), topicId, position
members            + schoolId (→ schools.id), + schoolClass, + schoolClassAt, + schoolClassConfirmedAt
```

Notes:

- **Topic identity is `(ncEdition, schoolClass, subject, position)` and is never renumbered.** NERDC prints
  numbers; we keep them. A correction adds a row; it does not reorder.
- **Titles only** (copyright, `research/nerdc-2025.md` §8). Objectives and evaluation guides stay in the PDF,
  linked.
- `sc_rollout` is how *"Lagos has moved P1, P4, JSS1 and SS1 only"* becomes a row instead of a code
  change. JSS3 and SS3 stay on `nerdc-2013` until they don't.
- A calendar with `schoolId NULL` is the state default; a school's own row overrides it. Private schools
  routinely differ from the state by a week or two.
- `members.schoolClass` supersedes both the Club's `profileJson.class` and, for members, the application's
  grade number; a one-off migration fills it from both and **flags disagreements** rather than choosing.
  Summer participants keep `grade` (funder reporting uses it); a pure mapping function converts.
- `RESULTS_TERM_ENDS` becomes a fallback read *through* `school_calendars`, not deleted: school results keep
  working for a member with no calendar row.

## 5. The resolver — one function, provenance always attached

```
school_clock(schoolId, schoolClass, date) →
  { termKey, week, topics: [{topicId, subject, title, comps[]}],
    source: 'scheme' | 'scheme-draft' | 'estimate', calendarSource, confidence }
```

The fallback chain, tried in order, the first that answers wins:

1. the school's **confirmed** scheme for that class, subject and term;
2. the school's **draft** scheme (a family or centre entered it, nobody at the school confirmed);
3. the **estimate**: the class's NERDC topics for that edition, split into thirds by term and spread evenly
   over that term's weeks in the calendar.

Same shape for the calendar: school row → state row → `RESULTS_TERM_ENDS` constants.

This mirrors a pattern the codebase already trusts (`idcard_program($subject)` layering a programme over shared
defaults): **one resolver, every reader goes through it, nobody re-derives a week anywhere else.** Reports,
cards, session sheets and the Lab route all call `school_clock`, and the answer carries `source` so every
screen can say *"estimated"* without having to work it out.

A per-member `schoolOffsetWeeks` (−4…+4), set by a parent ("her teacher is two weeks behind"), shifts the
answer for that child only; it does not touch the shared scheme. The offset expires at term end, so a
correction from February does not mislead in May.

## 6. Readiness: the Labs, with one new door

The Labs stay the engine. Two changes only:

1. **School-pace unlock.** `mlb_unlocked` gains one more reason to allow a competency: it is mapped
   (`sc_topic_comps`) to a topic in the member's school class, this term or next. Band exams keep their
   meaning — they still open the *Lab's* ladder — but no longer stand between a child and their own school
   syllabus. One condition in one function, tested on both sides: a JSS1 member opens MC-072 by school pace;
   the same member still cannot open MC-068 (logarithms).
2. **Readiness is read, not stored.** "Ahead on topic T" = the member's states on T's `core` competencies are
   at least *practised to 40%* before the topic's school week starts. Computed at read time from
   `mlab_state`; a report that has to be sealed snapshots it, the way parent reports already seal their figures.

Subjects without a Lab, or topics mapped to nothing, show *"No Lab practice yet"* and land on a **content gap
list** in the Control Room: a work queue for whoever writes questions, ordered by how many members meet that
topic next.

## 7. Jobs, on a cron and nothing else

`run-jobs.php` gains three steps, all idempotent and all cheap:

| Step | When | Does |
|---|---|---|
| Read-ahead digest | Fridays | For each member with a school and class: next two school weeks via `school_clock`, minus what is already ready, prerequisites first. Writes notifications through the existing notification layer; one digest per family, not one per topic |
| Encounter scheduler | Daily | For topics whose school week ended yesterday, schedule recall reviews (+1, +3, +7, +14 days) into the Lab's existing `nextReview`. Never overwrites an earlier review |
| Term rollover check | Daily, acts on term boundaries | Flags schools with members but no calendar or scheme for the term starting within 21 days; Centre Lead's to-do list |

**September is a person's job, not a cron's.** Every member's school class advances one step on 1 September
*as a proposal*; families confirm it (repeated years, changes of school). Until confirmed, the clock answers
for the proposed class with `confidence: 'unconfirmed'`. An automatic advance is wrong for exactly the
children who most need help.

No job reads a PDF. NERDC topic lists are produced offline by a script in `tools/` into a versioned, gzipped
seed loaded once, exactly as `schools_seed_once()` loads GRID3 (`SCHOOLS_SEED_VERSION`). The host never parses
anything.

## 8. Ops, permissions, caps

Registered in `backend_dispatch()`'s map; domain `domain/school-clock.php`, added to the bootstrap list.

| Op | Cap | Notes |
|---|---|---|
| `member.school.clock` | member | own child; the read-ahead card |
| `family.school.offset` | guardian | sets the per-child offset; audited |
| `family.school.scheme.propose` | guardian | a draft scheme for their child's school/class; never `confirmed` |
| `admin.school.schemes.list/save/confirm` | `curriculum`, centre-scoped | scope resolved per row against the members of that school at the admin's centres |
| `admin.school.calendars.save` | `curriculum` | state rows need an unscoped admin |
| `admin.school.link` (bulk) | `people`, capped 500 | link members to `schools.id`; the fuzzy matches are proposed, a person confirms |
| `admin.school.clock.health` | `curriculum` | coverage dashboard (§9) |
| `admin.sc.topics.*` | `curriculum`, unscoped | reference data; changes audited with the seed version |

Scheme saves are validated whole before any write: every topic belongs to the scheme's own edition and class
(*cross-class topics are refused, not coerced* — the same rule as a participant in another edition's group),
weeks within the term's length, no topic twice.

## 9. Visibility — so it does not depend on anyone chasing

A **School clock** panel in the Control Room, per centre:

- members with a linked school; with a confirmed class; with a calendar; with a scheme for this term
  (confirmed / draft / estimate only);
- schools ranked by members × missing data, so the Centre Lead's next call is obvious;
- the content gap list (§6);
- ahead / on pace / behind counts by class and subject.

A silent "estimate" is the failure mode to design against: if 90% of a centre runs on estimates, that number
is on the screen, not discovered in a parent complaint.

## 10. Failure modes and what the system does

| Failure | Behaviour |
|---|---|
| No school linked | Lab ladder only; card says "Add your school to get a read-ahead list"; counted on the health panel |
| Class wrong or stale | September proposal + confirm; `unconfirmed` shown; parent can correct any time |
| No scheme | NERDC estimate, labelled; Centre Lead to-do |
| Teacher off-schedule | per-child offset, expires at term end |
| Strike, closure, exam weeks | calendar `midtermFrom/To` and an `interruptions` list on the calendar row; the clock pauses |
| School on the old curriculum | `sc_rollout` row; old-edition topics, or "not mapped yet" if the 2013 list is not seeded |
| Topic with no Lab content | shown honestly; on the gap list |
| Two schools of one name | link by `schools.id` with LGA shown, never by name |
| A family's draft scheme is wrong | drafts never outrank a confirmed scheme; a centre confirms or replaces |

## 11. The Five Operating Tests

| Test | How this design passes it |
|---|---|
| **Repeatability** | Three runbooks, written before launch: *termly scheme collection* (Centre Lead), *September class confirmation*, *NERDC edition update* (re-run the `tools/` extractor, bump the seed version). Each executed once by someone who did not write it |
| **Visibility** | The School clock panel (§9); no metric needs a query |
| **Ownership** | Reference = curriculum owner; schemes and calendars = each centre's Lead; content gaps = Lab content owner. Named in `ADMIN-GUIDE.md` |
| **Proven** | Tests below; a pilot term at one centre with the ahead score compared against the school results already collected |
| **Scales without proportional overhead** | Work grows with schools × classes, not members; schemes are entered once per school; the clock is derived |

## 12. Tests that pin the promises

- the resolver's fallback order (confirmed → draft → estimate), and that `source` is always set;
- a scheme referencing another class's or edition's topic is refused;
- topic identity is stable across a seed reload (`(edition, class, subject, position)`);
- the school-pace unlock opens a mapped competency and still refuses an unmapped one in the same band;
- an offset shifts one child and nobody else, and expires at term end;
- September proposes and never commits a class change;
- scope: a centre-scoped admin cannot read or save a scheme for a school none of their members attend;
- school results still resolve for a member with no calendar row (fallback to the constants);
- MySQL run of all of it (CLAUDE.md §10).

## 13. Build order

| Phase | Ships | Unblocks |
|---|---|---|
| 0. Hygiene | `members.schoolId`, `schoolClass`; link and class-merge tools with flags; calendars table seeded with the Lagos and Ogun state rows | everything |
| 1. Reference + door | `sc_*` tables, Maths seed for the 2025 classes, `sc_topic_comps` for JSS1–JSS2, `school_clock` with estimate only, school-pace unlock | JSS1–2 maths read-ahead for Term 2, on estimates |
| 2. Schemes | scheme entry (no drag: pick-and-order with keyboard, "use NERDC order" as the starting point), family drafts, offsets, health panel | real weeks instead of thirds |
| 3. Rhythm | Friday digest, encounter scheduler, ahead status in the monthly parent report | the parent promise |
| 4. Breadth | English and Science seeds and maps, Summer year-ahead groups, old-curriculum seeds for JSS3/SS3 | the rest of the school |

Phase 0 and the unlock in Phase 1 are worth doing even if nothing else is: the first fixes data every other
feature already misreads, the second removes the one rule that actively keeps children from their own syllabus.

## 14. Decisions this design needs

1. The vocabulary in §3, adopted into CLAUDE.md.
2. School-pace unlock rather than re-cutting the Maths bands (recommended).
3. Whether schemes are `curriculum` (as here) or a narrower new capability for Centre Leads.
4. Whether families may propose schemes at all, or only offsets.
5. The pilot centre for Term 2.
