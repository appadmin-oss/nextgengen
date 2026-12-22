# School in NGG: one structure

> Owner, 22 Dec 2026: *"Work on the structure of this integration so it does not feel patchy and integrates
> smoothly with all that existed."*

This is the map of everything in the product that concerns a member's **school** (as opposed to the NGG Club
they belong to), what each piece is the single home of, and how they connect. It was written after a survey
of the code. The items marked **built** are in the code now; the rest are the next steps, in order.

## 1. What the survey found

Before this, a child met their school in five unconnected places:

| Where | What it was | Its own idea of… |
|---|---|---|
| `/learn/plan` ("School" in Learn's sidebar) | The growth plan from the termly report: up to 3 subjects, drills on a **typed** topic | the topic |
| `/learn/hour` (only under "More") | Study Hours: the compulsory hour, this week's topics picked from the national curriculum | the topic, the class, the term |
| The planned `/learn/curriculum` | The national curriculum to read | the class |
| `/dashboard/results` | Termly report upload, scores, plan, mentor approval | the class, the term |
| My Week (`timetable-personal.php`) | The child's own week, with school hours and "study time" | the study time |

And underneath, the same facts kept several times:

- **Term dates** in four places: `RESULTS_TERM_ENDS` (results due dates), `NERDC_TERMS` (topic estimate),
  `study_school_terms` (the child's school), and NGG's own programme terms (`programme_term_bounds`,
  `sessions` — a different thing: NGG's calendar, not the school's).
- **The class** written by four paths, one of them (the Club portal profile) unnormalised; and three other
  ideas that are *not* the school class: Summer's `gradeLevel`, the Club's programme **Year 1–3**, and
  `members.level` (the NGV rung, which the member portal's profile mislabelled "Class").
- **This week's school topic** typed twice: once for Study Hours, again for each drill.
- **The word "curriculum"** already meant the Club's curriculum (`curriculum.php`, the Club curriculum PDF).
- **Parents** had an API for Study Hours and no screen; the termly parent report carries neither school
  results nor study hours.

## 2. The vocabulary (add to CLAUDE.md §5 when it settles)

| Term | Is | Is not | Single home |
|---|---|---|---|
| **School** | The school the member attends | a centre | `members.school`, keyed by `school_key()` against the `schools` directory |
| **Class** | Their class at school: Primary 1 … SSS 3 | the Club's Year 1–3, Summer's grade, the NGV level | `profileJson.class`, normalised by `nerdc_class_norm()`, moved on by `results_apply_class()` |
| **School term** | A term of the member's school | NGG's programme term or session | `scl_term_dates()` (school-clock.php): the child's own → their school's → typical |
| **School curriculum** | The national (NERDC 2025) curriculum for a class | the Club curriculum | `nerdc.php` + `api/_lib/seeds/nerdc/` |
| **This week's topics** | What school is teaching this week, per subject | | `study_hours_topics` (with `cls`, `ref`) |
| **Where school is** | The topic school is on now | | `scl_where()`: scheme → classmates → term dates, always with its source |
| **Study hour** | The compulsory evidenced study block | a timetable slot, a growth-plan session | `study_hours_log` |
| **School plan** | The mentor-approved plan from a termly report | | `growth_plans` |

## 3. The structure

### One "School" home in Learn — built

Learn's sidebar already had **School**. It is now the one place for school, with four tabs at real addresses:

| Tab | Address | What |
|---|---|---|
| **This week** | `/learn/school` | The study hour: today, this week's topics, the meters, the fortnight (was `/learn/hour`) |
| **Curriculum** | `/learn/school/curriculum`, `…/curriculum/<subject>` | The school curriculum for their class to read, subject by subject, topic by topic; any other published class to look ahead |
| **My school** | `/learn/school/my-school` | Their school, this year's term dates (theirs or their school's), and a scheme of work per subject |
| **My plan** | `/learn/school/plan`, drills at `/learn/plan/<item>` | The growth plan from their report |

Old addresses are aliases, never dead routes: `/learn/hour` opens **This week** (reminders and WhatsApp
links point there), `/learn/plan` opens **My plan**, `/learn/curriculum` opens **Curriculum**.

The tabs are connected, not side by side:

- **Curriculum → This week**: "Study this in my next hour" on any topic (`member.studyhours.study`).
- **Curriculum → Labs**: each Maths, Physics and English topic lists the Lab topics that practise it, with the
  child's Lab progress, linked to the Lab (`/study/lab/learn/MC-025`). The Labs keep their own path.
- **My school → everything**: term dates and schemes decide "where school is" in This week and Curriculum.
- **My plan → This week**: a drill starts on this week's topic for its subject instead of asking again.
- **Results → class**: confirming a termly report confirms or moves the class (§2), which every tab reads.

### Parents — built

The family app's **Growth** area gains **Study hours**, beside Results: the week, today's hour, the evidence
(minutes, answers, recall), this week's topics, and **Excuse a day** with a reason. Parents read and excuse;
times and topics are the child's.

### Next, in order

1. **My Week and Learn's timetable** show the study-hour slots as fixed entries, read from
   `study_hours_slots`, so the child's week has one picture and the times are set in one place.
2. **The member portal's Today** shows today's study hour as a to-do beside the plan's promises.
3. **The termly parent report** (`parent-reports.php`) carries the term's study hours and the report-card
   summary.
4. **Results due dates** read `scl_term_dates()` instead of `RESULTS_TERM_ENDS`, so a report is due when the
   child's own school's term ends.
5. **The class has one writer path**: the Club portal's profile edit and the members import go through
   `nerdc_class_norm()`, and the member portal stops calling the NGV level "Class".
6. **Spaced review**: school items missed in a study hour become flashcards in the "School · <subject>" deck,
   as drills already do, so the one review queue covers both.

## 4. Rules that keep it from going patchy again

- A school fact has **one home** (§2). A new screen reads it there; it does not keep its own copy.
- Every guess **says where it came from** ("your school's scheme, week 6", "a guess from typical Lagos
  dates"). A screen never presents an estimate as a fact.
- The child enters school facts; their own entry always wins for themselves, and is offered to the other
  children at the same school. Staff see coverage and fill gaps, they are not a step in the loop.
- Everything works without the AI. The AI makes it better (reading a report card, matching a scheme of
  work, writing questions); a key-term or manual path always exists, and the screen says which ran.
- Retire by **aliasing**, never by deleting an address.
