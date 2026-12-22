# NGG ahead of school — using the NERDC curriculum to put every member a step in front

*21 Dec 2026. Companion to `docs/AUDIT-NGGC-MANDATE.md` and `docs/curriculum/research/nerdc-2025.md`.
Replaces the values crosswalk as the primary link between the mandate and the national curriculum; that
crosswalk (`research/nggc-mandate-nerdc-crosswalk.md`) is now an appendix for directives D8–D13.*

---

## 1. What "ahead" means, in the mandate's own words

The mandate already defines it, it just never names it:

- **D1** — get the school's scheme of work at the start of term.
- **D2** — the child reads the topic *before* the teacher teaches it.
- **Seven-Encounter Mastery** — encounter 1 is the *preview*, encounter 2 is *in class*.
- **Mastery targets** — **40% before instruction**, 80% after.

Put together: **a member is ahead when the school lesson is their second encounter with a topic, not their
first, and they walk into it already scoring 40% or better.** Ahead is not "a year beyond their class"; it is
"never meeting a school topic cold". A child who previews every topic two weeks early and masters it after
class is the outcome. Acceleration beyond the class is a separate, optional track (§3.3).

That gives one measurable promise to parents: *"Your child has met every topic before their teacher
teaches it."* Everything below is what it takes to keep it.

## 2. Why the platform cannot keep that promise today

Three facts, each verified:

1. **The platform does not know what school will teach next.** It holds a child's class as a number
   (`registration.php:305–308`, 1–12) and school results by term (`school-results.php`), but no topic list,
   no scheme of work, no week. `study-drill.php` takes the school topic as free text the child types.
   NERDC itself gives **no term or week split** (0 hits across 10 documents; `research/nerdc-2025.md` §5).
2. **The Labs follow their own ladder, not the school's.** The Maths Lab's 200 competencies are ordered for
   mathematical dependency, not for the NERDC class sequence. Section 5 shows the consequence.
3. **The Maths Lab's band gate locks a JSS1 child out of a third of JSS1 maths.** Bands open only through a
   promotion exam (`mlb_unlocked` → `mlb_promo_band_open`, `mathslab.php:90–93`, `:1658`). The "Algebra and
   number" band labelled *JSS* (stages 5–7) contains **surds (MC-066/067), logarithms (MC-068/069) and
   AP/GP (MC-070)** — NERDC teaches those in **SS1–SS2**. And JSS1 school topics such as **angles (MC-072),
   plane shapes (MC-075), construction (MC-080), 3D figures (MC-090), data representation (MC-092),
   statistics (MC-117) and base 2 (MC-110)** sit in the *Senior core* band (stages 8–12). So a JSS1 member
   who wants to preview next week's angles lesson must first pass a paper that includes logarithms.
   Their own prerequisites are light (MC-072 needs only MC-071, which needs MC-034; MC-110 needs only MC-061 powers
   and MC-009) — **the gate, not the mathematics, is what blocks them.**

Point 3 is the single biggest structural obstacle to "ahead", and it is invisible from the Lab's labels.

## 3. Three horizons, mapped onto the NGG calendar

| Horizon | When | Lead | What it covers | Where it runs |
|---|---|---|---|---|
| **Week ahead** | During term | 1–2 school weeks | The next topics in the school's scheme | Saturday sessions, Lab practice, "Tomorrow at school" card |
| **Term ahead** | Christmas and Easter holidays | One term | The first 4–6 weeks of next term | Holiday read-ahead pack + Lab |
| **Year ahead** | Long vacation (Aug–Sep) | Next class's Term 1 | The opening topics of the next class | Summer School |

Lagos 2026/27 state calendar: Term 1 14 Sep–18 Dec 2026, **Term 2 11 Jan–16 Apr 2027**, Term 3 3 May–30 Jul
2027. **Today is inside the term-ahead window for Term 2** (§6).

### 3.1 Week ahead — the default for everyone
Pre-teach the next one or two weeks, not more. Further ahead and the child forgets before class (it becomes
encounter 1 of nothing); less and there is no preview. The preview targets **40%, not mastery** — the
school lesson is supposed to do the teaching; NGG's job is to make the child ready for it, then to run
encounters 3–7 (recall, +24h, +3d, +7d teach, +14d assess) after it.

### 3.2 Term ahead — holidays
The two short holidays are the D1 window: the scheme of work for next term is either out or predictable.
A child who spends ten holiday days previewing the first five weeks of next term starts the term at 40%+
on all of them. This is cheap: it is the same content as the week-ahead horizon, just batched.

### 3.3 Year ahead — Summer School, and only for some
Summer School sits between Term 3 (ends 30 Jul) and the next Term 1 (14 Sep). It can preview the **first
term of the child's next class**. Pre-teaching a whole year is only right for a child already secure in the
current one; for anyone else, the summer should close gaps in the class just finished (§4). The edition's
groups (`summer_groups`) are the natural place to split the two.

## 4. Gaps first: you cannot get ahead on a missing floor

A child who cannot do fractions cannot preview fractions-of-quantities; the preview fails and teaches them
they are "behind". Before any read-ahead:

1. **Place by competency, not by class.** The Lab already diagnoses by prerequisite (`mlb_unlocked`, the
   prerequisite walk at `mathslab.php:344–374`). Run it against the **prerequisites of next term's school
   topics** (§5), not against the Lab's own stage order.
2. **Close those gaps in the read-ahead window**, before the preview. The read-ahead list for a child is
   *(prerequisites they lack) + (next topics)*, in that order.
3. Course placement (`course-placement.php`) is about tracks — Tech, Media — and does not do this; do not
   stretch it.

## 5. The bridge: NERDC topic → Lab competency

The link must be keyed by **NERDC class and topic**, with Lab competencies hanging off it — not the other
way round — because the school order is the clock. Maths, JSS1 and JSS2 (2025 curriculum, topic numbers as
NERDC prints them):

### JSS1 Mathematics

| # | NERDC topic | Lab | Lab band | Note |
|---|---|---|---|---|
| 1 | Whole numbers | MC-001–010 | Foundations | |
| 2–3 | LCM, HCF | MC-019, MC-020 | Foundations | |
| 4–5 | Counting in twos; base ten to binary | MC-110 | **Senior core** | gated; prerequisites MC-061, MC-009 only |
| 6 | Fractions | MC-025, MC-026 | Foundations | |
| 7–9 | Operations, incl. fractions | MC-011–016, MC-027 | Foundations | |
| 10–11 | Estimation; approximation | MC-035, MC-036 | Foundations | |
| 12–14 | Base 2: add, subtract, multiply | MC-110 | **Senior core** | one Lab topic for three school topics: thin |
| 15–16 | Use of symbols | MC-041, MC-042 | Algebra and number | |
| 17 | Simplifying algebraic expressions | MC-043, MC-044 | Algebra and number | |
| 18 | Simple equations | MC-047–049 | Algebra and number | |
| 19 | Plane shapes | MC-075, MC-081 | **Senior core** | gated |
| 20 | 3D figures | MC-090 | **Senior core** | gated |
| 21 | Construction | MC-080 | **Senior core** | gated |
| 22 | Angles | MC-072 | **Senior core** | gated |
| 23 | Need for statistics | MC-117 | **Senior core** | gated |
| 24 | Data representation | MC-092 | **Senior core** | gated |

**11 of 24 JSS1 topics, and 7 of JSS2's, are behind the Senior-core gate.**

### JSS2 Mathematics

| # | NERDC topic | Lab | Lab band | Note |
|---|---|---|---|---|
| 1 | Whole numbers | MC-001–010, MC-065 | Foundations / Algebra | standard form |
| 2 | Square root | MC-062 | Algebra and number | |
| 3 | Fractions | MC-025–030 | Foundations | |
| 4 | Commercial arithmetic | MC-037, MC-038 | Foundations | |
| 5 | Approximation | MC-035, MC-036 | Foundations | |
| 6 | Directed numbers ×, ÷ | MC-021–023 | Foundations | |
| 7 | Algebraic expressions | MC-043–046 | Algebra and number | |
| 8 | Simple equations | MC-047–050 | Algebra and number | |
| 9 | Linear inequalities | MC-052 | Algebra and number | |
| 10 | Graph | MC-091, MC-094 | **Senior core** | gated |
| 11 | Plane figures | MC-082, MC-083 | **Senior core** | gated |
| 12 | Angles | MC-072, MC-073 | **Senior core** | gated |
| 14 | Bearing | MC-087 | **Senior core** | gated |
| 15 | Construction | MC-080 | **Senior core** | gated |
| 16 | Data presentation | MC-092 | **Senior core** | gated |
| 17 | Probability | MC-120 | **Senior core** | gated |

### What the mapping says

- **The content is there; the doors are in the wrong places.** Almost every JSS1–2 topic has a Lab
  competency. The obstacle is the band boundary (§2 point 3), not missing questions.
- **Two real content gaps:** base-2 arithmetic is one competency where school spends five topics on it;
  JSS1 "need for statistics" has nothing conceptual (MC-117 is collection and charts).
- **Two fixes, either sufficient:** (a) a **school-pace route** — open any competency mapped to the
  member's current NERDC class regardless of band, keeping the band exams for the Lab's own ladder; or
  (b) re-cut the bands so geometry, data and number bases that NERDC teaches in JSS sit in the JSS band and
  surds, logarithms and sequences move to Senior. (a) is smaller and does not disturb anyone's progress.
- English and Physics Labs need the same table; English's stages ("Words and Sentences", "Building
  Sentences", "The Sounds of English", "Grammar in Use") map onto NERDC English by strand, not by week, so
  English read-ahead leans on reading passages and grammar topics (§6), not on Lab order.

## 6. Now: Term 2 read-ahead (starts 11 Jan 2027)

Classes on the 2025 curriculum in 2026/27: **P1, P2, P4, P5, JSS1, JSS2, SS1, SS2**. P3, P6, JSS3 and SS3 are
still on the old curriculum (and BECE/WASSCE examine the old one until 2028) — out of scope here.

Estimated Term 2 slices, **NERDC order split into thirds**. This is an *estimate*: NERDC sets no term, and a
school's scheme overrides it. One third-party JSS1 scheme ([schoolings.org](https://schoolings.org/scheme-of-work-for-mathematics-jss-1-first-term-2nd-term-and-3rd-term/))
puts fractions, estimation and approximation in Term 2 — topics 6–11, a little *earlier* than thirds give —
so preview the start of the range first.

| Class | Maths, estimated Term 2 (NERDC topic numbers) |
|---|---|
| P4 | 8–15: multiplication, division, estimation, open sentences, money, length |
| P5 | 8–14: open sentences, circle, length, weight, time and speed |
| JSS1 | 9–16 (6–11 per the third-party scheme): fractions ×÷, estimation, approximation, base-2 arithmetic, use of symbols |
| JSS2 | 7–12: algebraic expressions, simple equations, linear inequalities, graph, plane figures, angles |
| SS1 | 5–8: number base (2), modular arithmetic, sets, logic |
| SS2 | 7–13: simultaneous linear and quadratic, linear inequalities, logic, bearings, proofs, chord properties, gradient of a curve |

English and Science Term 2 previews by the same rule (middle third), e.g.:

- **JSS1 English** — reading for meaning; literal, inferential and critical questions; reading for summary.
- **JSS2 English** — word meanings in context, critical reading, direct and indirect speech.
- **JSS2 Intermediate Science** — growth and development, plant and animal resources, chemicals.
- **P5 Basic Science and Technology** — plant reproduction, acids and bases, electrical circuits.

**What a centre can do before 11 Jan without any code:** print the table for its classes, run two holiday
sessions on the JSS1 and JSS2 rows, and — the bigger win — **ask the schools its members attend for their
Term 2 scheme of work.** Ten or twenty schools usually cover a centre.

## 7. Schemes of work: collect per school, not per parent

D1 puts the scheme on the parent. Across a centre that means the same PDF uploaded fifty times, unevenly.
Collect it **once per school per class per term**, and attach every member at that school to it. **Families
enter it themselves** (owner, 22 Dec 2026): the first family at a school to enter a term's scheme offers it to
the others there, who confirm or correct it ("my child's teacher is a week behind"), and a household's own
answer always wins for its own child. Staff only see where nothing has been entered. Where no scheme arrives,
the NERDC-thirds estimate stands in, marked *estimated* on every screen that uses it.

## 8. Measuring it, and telling parents

- **Ahead score, per member per subject:** of the school topics in the next two weeks, the share where the
  member is at **≥40%** before the lesson date. Plus **lead time**: median days between first encounter and
  the school lesson.
- **Status:** *Ahead* (≥80% of upcoming topics previewed at 40%+), *On pace* (some), *Behind* (gaps in
  prerequisites, or none previewed). One line per subject in the monthly parent report, next to the school
  results already there.
- **Check it against school:** the term results the platform already stores (`school-results.php`) are the
  outside measure. An "Ahead" child whose school score falls is the alarm, and the OCR score that is stored
  but never shown (audit F5) belongs here.

## 9. Platform changes, smallest first

1. **School-pace route in the Maths Lab** — open competencies mapped to the member's class regardless of
   band (§5 fix a). Removes the largest blocker; touches `mlb_unlocked` only.
2. **`curriculum_topics`** — NERDC topic titles per class and subject, with order (titles only; copyright
   §`research/nerdc-2025.md`). Seed Maths, English and Science for the eight 2025-curriculum classes.
3. **`topic_crosswalk`** — NERDC topic → Lab competency ids (§5 tables as data).
4. **`school_schemes` + `scheme_weeks`** — per school, class, term: which topic in which week; `estimated`
   flag when derived from NERDC thirds.
5. **"Next at school" card and read-ahead list** for the member and parent: the next two weeks' topics,
   prerequisites missing first, each with its Lab practice.
6. **Encounter scheduler** — after the school week passes, schedule encounters 3–7 against the topic.
7. **Ahead score and status** in parent reports.

The architecture — contexts, data model, the `school_clock` resolver, jobs, permissions, failure modes — is `AHEAD-ARCHITECTURE.md`; it supersedes the sketch in `AUDIT-NGGC-MANDATE.md` §7.

## 10. What needs the owner

1. **Week ahead or term ahead as the default promise?** This plan recommends *week ahead for all, term ahead
   in holidays, year ahead for the secure few*.
2. **Fix the Lab's bands, or add the school-pace route?** Recommended: the route.
3. ~~**Who collects schemes**~~ — decided 22 Dec 2026: the children enter them themselves — "the kids do" (see §7 and [STUDY-HOURS.md](STUDY-HOURS.md) §9). The class comes from the child's record and their termly report ([STUDY-HOURS.md](STUDY-HOURS.md) §10).
4. **Which classes first.** Recommended: JSS1 and JSS2 Maths and English for Term 2, because they are on the
   new curriculum, have the clearest mapping, and the band gate hurts them most.
5. **Lagos phase.** An unverified report says Lagos has moved only P1, P4, JSS1 and SS1; confirm with the
   state ministry before seeding P2, P5, JSS2 and SS2.

## Sources

- NERDC 2025 curricula, `lmis.nerdcportals.com.ng/{level}/necurrdc/{n}.pdf` — P2, P4, P5, JSS1, JSS2, SS1,
  SS2 Mathematics; P4, P5, JSS1, JSS2 English; P4, P5 Basic Science and Technology; JSS2 Intermediate Science.
  Topic titles only are cited.
- Lagos State 2026/27 school calendar.
- Third-party schemes, secondary only:
  [schoolings.org JSS1 maths](https://schoolings.org/scheme-of-work-for-mathematics-jss-1-first-term-2nd-term-and-3rd-term/),
  [schoolings.org Lagos JSS](https://schoolings.org/lagos-state-scheme-of-work-for-junior-secondary-schools-jss1-jss3-for-all-subjects/),
  [syllabus.ng JSS1](https://syllabus.ng/jss1-scheme-of-work/math/),
  [classbasic.com (2021 Lagos)](https://classbasic.com/?p=51197),
  [teststreams.com](https://teststreams.com/studypack/nerdc-mathematics-scheme-of-work-for-jss1).
- Code: `api/_lib/domain/mathslab.php` (`mlb_unlocked` :90, `mlb_promo_open` :1658, `mlb_promo_papers` :1638),
  `mathslab-map.php` (`MLB_BANDS` :280, `MLB_EDGES` :300), `registration.php:305–308`, `school-results.php`,
  `study-drill.php`, `course-placement.php`.
