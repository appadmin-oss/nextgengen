# Study Hours

> Owner, 22 Dec 2026: *"It is compulsory for one to go through the curriculum for 1 hour every Saturday and
> Sunday on the timetable, and during the week, to stay ahead."* · *"Start with study reminders with AI
> integration and active-recall verification. They need to ACTUALLY use it."* · *"Then advance it into
> full-time learning."* · On who enters the school details: *"They enter it themselves."*

Code: `api/_lib/domain/study-hours.php` · routes `api/member/study-hours.php`, `api/family/study-hours.php` ·
screen `/learn/hour` (`LearnHour` in `page-learn.jsx`) · job `study_hours` in `api/_lib/webcron.php` ·
tables `study_hours_slots`, `study_hours_topics`, `study_hours_log` (migration 257) ·
tests: the "study hours" block of `api/tests/run.php` (37 checks, controlled clock) and
`tests/study-hours.test.js` (14 checks, real browser and server).

This is phase 1 of [NGG-AHEAD-OF-SCHOOL.md](NGG-AHEAD-OF-SCHOOL.md). Phase 2 (§9) adds the national
curriculum's topic order, so a child's questions can be on next week's lesson, not only this week's.

---

## 1. The problem this is built against

A reminder system fails in one of two ways: nobody opens it, or people open it and tick it without doing the
work. The study tools already in the app have the second weakness:

| Existing tool | Why it cannot prove study |
|---|---|
| Drill (`study-drill.php`) | Multiple choice: recognising is not recalling, and a guess is right one time in four. |
| Flashcards (`study-tools.php`) | The child marks their own card. |
| Weekly plan tick | Pressing it is the whole act. |

So a study hour is built so that **the evidence is the session itself**, and the family sees the evidence,
not a tick.

## 2. What a member owes

| | Default | Who sets it |
|---|---|---|
| Saturday and Sunday | 60 minutes each, **compulsory** | Policy; the weekend can never go below 30 (`weekend_minimum`) |
| Weekdays | Mon–Thu, 30 minutes | Policy (`settings`) |
| What time | Weekend 16:00, weekday 17:00 until chosen | **The family**: member or guardian |
| What is studied | This week's school topics, up to 6 subjects | **The family**: member or guardian |
| Quiet hours | 21:00–07:00 Lagos: no reminder, no hour | Policy |

A slot nobody chose falls back to the default time, so no child is without a study hour because a form went
unfilled. The family picks *when*; NGG decides *how much*.

## 3. How an hour is evidenced

Every item is **typed**, never chosen. The server hands out one item at a time and starts its clock; the page
never holds an answer.

1. **Cold recall first.** "Before you look at anything, write down everything you remember about
   *Fractions and decimals*." Scored 0–100 on correct ideas (by the AI when it is on; by substance and
   relevance when it is not, honestly labelled). "I don't remember" is accepted and recorded as 0%, which is
   what the family sees.
2. **Retrieval questions.** Short answers the AI writes on the week's topics; numbers are marked exactly,
   words by meaning. Due flashcards come in as typed recall and are **marked by the server**, not the child.
   When the AI is off, generative recall ("write a question your teacher could set, and answer it") keeps the
   hour going.
3. **One explanation**, from 30 minutes up, once a third of the time is in: own words, at least 30, a reason
   ("because", "so"), on the topic, and judged correct when the AI is on.

**It counts** when all of these hold (`sh_targets`, one function so screen, report and tests agree):

| Evidence | 60-minute hour | 30-minute block |
|---|---|---|
| Answering time (each item counts at most 4 min) | 48 min | 24 min |
| Real attempts | 20 | 10 |
| Cold recall answered | yes | yes |
| Explanation accepted | yes | yes |

Accuracy is **reported, never required**: honest struggle is the point of practice.

**What does not count:**
- **Faster than reading:** an answer under 4 s, or a long answer at more than ~60 words a minute from when
  the question appeared.
- **Pasted text:** a paste is blocked. Anything that gets past the block (a phone keyboard's clipboard
  chip) is reported, refused and explained.
- **An open tab:** time counts per answered item, capped, so leaving the page open earns nothing.
- **"I don't know":** earns 20 seconds and is not an attempt. The answer is shown and the question comes
  back later in the hour.

A pasted or rushed recall or explanation is asked again, because without one the hour could never count.

## 4. Making them actually use it

| When (Lagos) | Who | How |
|---|---|---|
| T − 10 min | The child | Push to the app (opens the hour) and WhatsApp buttons: **Start now · An hour later · I can't today** |
| T + 15 min, not started | The child again | Push and WhatsApp |
| T + 40 min, not started | The family | Family app notice, then WhatsApp buttons **Remind them · Later today · Excuse today**, or Telegram |
| Hour done | The family | "Tobi finished today's study hour: 52 minutes answering, 23 answers, 74% right" |
| Sunday 19:30 | The family and the child | The week: done / partial / missed / excused, minutes, answers, recall score |
| Next morning | — | An untouched day closes as **missed**; one started but not evidenced as **partial** |

Rules that keep the ladder honest:

- **The child cannot excuse a day.** There is no member op for it. "I can't today" asks the parent, and only
  a guardian (app or WhatsApp) excuses, with a reason, for a day not yet done and at most two days old.
- **One move a day**, by an hour, before it starts, and never into quiet hours.
- **At most three messages** about one hour; none in quiet hours (a stage that falls there is passed, never
  sent at night). Each stage is claimed with a conditional update before sending, so overlapping cron ticks
  send once.
- **WhatsApp taps act only for that child or their family.** A tap from any other number goes to the inbox
  like any message. The child's own number gets the daily reminder; the parent's phone hears from NGG only
  when something is wrong, never every day.
- **Safeguarding first.** Anything a child types (a topic, a recall, an explanation) goes through
  `safeguard_check` before it is stored or sent to a model. A disclosure goes to people and opens a case.
  Nothing identifying the child is sent to the AI; it receives the subject, the topic and the answer.

## 5. Who sees what

| Who | Sees | Can do |
|---|---|---|
| Member | `/learn/hour`: today, the meters, what is still missing, the fortnight | Set times and topics; start; move once; stop |
| Guardian | Notices, WhatsApp, the weekly report; `family.studyhours.get` returns the same view | Set times and topics; excuse with a reason |
| Staff with `people`, `club` or `curriculum` | `admin.studyhours.overview`: per member for a week, centre-scoped per row, with the number to call (2+ missed) | Read only |
| Staff with `settings` | `admin.studyhours.policy` | Change minutes, days, defaults, quiet hours (not below the weekend minimum) |

## 6. Phase 2 onward: from study hours to full-time learning

Each step reuses the session engine in §3. What changes is where the questions come from and how much of
the day it fills.

| Phase | Adds | Needs |
|---|---|---|
| **1. Study hours** (built) | Compulsory weekend hour and weekday blocks; topics entered by the family; typed recall, server-timed; reminders and escalation | — |
| **2. School clock** | Questions on **next** week's topic as well as this week's: the read-ahead. National topic lists per class (`sc_topics`); the family enters the school, the class and the term dates themselves; a scheme of work entered once is offered to every family at the same school | [AHEAD-ARCHITECTURE.md](AHEAD-ARCHITECTURE.md) §4–6, with families as the source (§9 below) |
| **3. Spaced encounters** | Items from past weeks return on the 1–3–7–14-day ladder inside the study hour, so "stay ahead" does not mean "forget last month" | A per-topic schedule over `study_hours_log` items |
| **4. Mastery gate** | The Labs open the topics matching the child's class (school pace), and a study hour can be a Lab session | `mlb_unlocked` school-pace route |
| **5. Full-time learning** | Holidays, strikes and out-of-school members: a full day timetable (several study blocks, lessons, Labs, breaks), the same evidence rules, a mentor's daily view | The personal timetable (`timetable-personal.php`) writing `study` entries; a mentor dashboard over the overview op |

## 7. Operating it (the Five Operating Tests)

| Test | How it passes |
|---|---|
| **Repeatability** | This document and the ADMIN-GUIDE section are the procedure; the policy is a setting, not code. Families set their own times and topics, so no staff member is a step in the daily loop |
| **Visibility** | `admin.studyhours.overview`: done, partial, missed and excused per member per week, and the count to call; the weekly report goes to every family without anyone sending it |
| **Ownership** | Policy: the programme owner (`settings`). Follow-up on two or more misses a week: the member's mentor, then the centre. The job: whoever runs the deployment's cron |
| **Proof** | 37 PHP checks with a controlled clock (the whole ladder, every refusal) and 14 browser checks |
| **Scale** | The work grows with families, not staff: one cron tick creates the day's rows in one pass, sends at most three messages per child per day, and reads slots once per tick, not per member |

## 8. Known limits

- **The family portal has no screen for this yet.** Guardians get the notices, WhatsApp and the weekly
  report, and the family API is built and tested, but the family app does not yet draw the times, topics and
  excuse form.
- **Without the AI, recall is scored on substance, not correctness**, and the screen says so. Retrieval
  questions then come only from due flashcards and generative recall.
- **The topics are only as good as what the family types.** Phase 2 replaces "what school taught" with the
  national order, so the questions can be on what school will teach next.
- **It does not check who is typing.** It proves somebody recalled and explained the topic, at a human pace,
  in the child's account. That is the bar a parent can also check, by reading the child's words in the report.

## 9. Families enter it themselves (owner, 22 Dec 2026)

[AHEAD-ARCHITECTURE.md](AHEAD-ARCHITECTURE.md) first had Centre Leads linking schools, confirming classes and
entering term dates. The owner's answer is that **families enter it themselves**. Study Hours does this
already: times and topics are the member's or guardian's (`setByKind` records which). Phase 2 follows the
same rule:

- the member or guardian picks the school from the directory and the class from the fixed list;
- term dates and schemes of work are entered by a family and **offered to the other families at the same
  school** to confirm or correct. A household's own answer always wins for its own child;
- staff see coverage and gaps, and step in only where nobody has entered anything.
