# Study Hours

> Owner, 22 Dec 2026: *"It is compulsory for one to go through the curriculum for 1 hour every Saturday and
> Sunday on the timetable, and during the week, to stay ahead."* · *"Start with study reminders with AI
> integration and active-recall verification. They need to ACTUALLY use it."* · *"Then advance it into
> full-time learning."* · On who enters the school details: *"They enter it themselves."* · Then: *"The kids
> do."* · *"We need an alt when AI is unavailable."* · *"Make this feature smarter."* · *"The class is
> determined based on the child's data. They only add when it is missing. They submit their result every term,
> so it also gets info from there. Heavily AI-integrated with strong backup when no AI. We know whether they
> are promoted to the next class: update it based on their result."*

Code: `api/_lib/domain/study-hours.php` and `api/_lib/domain/nerdc.php` · routes `api/member/study-hours.php`,
`api/family/study-hours.php` · screen `/learn/hour` (`LearnHour` in `page-learn.jsx`) · job `study_hours` in
`api/_lib/webcron.php` · tables `study_hours_slots`, `study_hours_topics`, `study_hours_log` (migrations 257,
258) · curriculum seed `api/_lib/seeds/nerdc/` (built offline by `tools/nerdc/extract.py`) · class from the
report: `results_class_guess` / `results_apply_class` in `school-results.php` · tests: the "study hours" block
of `api/tests/run.php` (63 checks, controlled clock) and `tests/study-hours.test.js` (17 checks, real browser
and server).

This is phase 1 of [NGG-AHEAD-OF-SCHOOL.md](NGG-AHEAD-OF-SCHOOL.md), with the first half of phase 2: the
national curriculum's topic order for the child's class, and a read-ahead question on what school teaches
next (§10).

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
| What time | Weekend 16:00, weekday 17:00 until chosen | **The child** |
| What is studied | This week's school topics, up to 6 subjects, picked from their class's national-curriculum list (or typed) | **The child** |
| Which class | From the child's record, kept up to date by their termly report | The record; the child adds it only when it is missing (§10) |
| Quiet hours | 21:00–07:00 Lagos: no reminder, no hour | Policy |

A slot nobody chose falls back to the default time, so no child is without a study hour because a form went
unfilled. The child picks *when*; NGG decides *how much*. A parent reads, and excuses a day; a parent does
not set times or topics.

## 3. How an hour is evidenced

Every item is **typed**, except a Lab question with options, which offers the Lab's own choices. The server
hands out one item at a time and starts its clock; the page never holds an answer.

1. **Cold recall first.** "Before you look at anything, write down everything you remember about
   *Fractions and decimals*." Scored 0–100 on correct ideas (by the AI when it is on; by substance and
   relevance when it is not, honestly labelled). "I don't remember" is accepted and recorded as 0%, which is
   what the family sees.
2. **Retrieval questions** on the week's topics, from the sources in §11: the Maths, Physics and English
   Labs' own questions (marked exactly), questions the AI writes from the topic's national-curriculum lines,
   and the curriculum's evaluation guide. One is a **read-ahead** on the next topic in the class's list.
   Due flashcards come in as typed recall and are **marked by the server**, not the child.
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
| Member | `/learn/hour`: their class and where it came from, today, the meters, what is still missing, the fortnight | Add their class once if the record has none; set times and topics; start; move once; stop |
| Guardian | Notices, WhatsApp, the weekly report; `family.studyhours.get` returns the same view | Excuse a day with a reason (times and topics are the child's) |
| Staff with `people`, `club` or `curriculum` | `admin.studyhours.overview`: per member for a week, centre-scoped per row, with the number to call (2+ missed) | Read only |
| Staff with `settings` | `admin.studyhours.policy` | Change minutes, days, defaults, quiet hours (not below the weekend minimum) |

## 6. Phase 2 onward: from study hours to full-time learning

Each step reuses the session engine in §3. What changes is where the questions come from and how much of
the day it fills.

| Phase | Adds | Needs |
|---|---|---|
| **1. Study hours** (built) | Compulsory weekend hour and weekday blocks; topics entered by the child; typed recall, server-timed; reminders and escalation | — |
| **2a. National curriculum** (built) | The class from the child's record and report; topics picked from that class's NERDC list; Lab, AI and evaluation-guide questions grounded in it; a read-ahead question on the next topic; marking that runs without AI | §10, §11 |
| **2b. School clock** | The child's school, and its own term dates and scheme of work, so "where school is" is known instead of estimated; a scheme entered once is offered to every child at the same school | [AHEAD-ARCHITECTURE.md](AHEAD-ARCHITECTURE.md) §4–6, with the child as the source (§9 below) |
| **3. Spaced encounters** | Items from past weeks return on the 1–3–7–14-day ladder inside the study hour, so "stay ahead" does not mean "forget last month" | A per-topic schedule over `study_hours_log` items |
| **4. Mastery gate** | The Labs open the topics matching the child's class (school pace), and a study hour can be a Lab session | `mlb_unlocked` school-pace route |
| **5. Full-time learning** | Holidays, strikes and out-of-school members: a full day timetable (several study blocks, lessons, Labs, breaks), the same evidence rules, a mentor's daily view | The personal timetable (`timetable-personal.php`) writing `study` entries; a mentor dashboard over the overview op |

## 7. Operating it (the Five Operating Tests)

| Test | How it passes |
|---|---|
| **Repeatability** | This document and the ADMIN-GUIDE section are the procedure; the policy is a setting, not code. Families set their own times and topics, so no staff member is a step in the daily loop |
| **Visibility** | `admin.studyhours.overview`: done, partial, missed and excused per member per week, and the count to call; the weekly report goes to every family without anyone sending it |
| **Ownership** | Policy: the programme owner (`settings`). Follow-up on two or more misses a week: the member's mentor, then the centre. The job: whoever runs the deployment's cron |
| **Proof** | 63 PHP checks with a controlled clock (the whole ladder, every refusal, the class from the report and promotion, and a whole hour with the AI off) and 17 browser checks |
| **Scale** | The work grows with families, not staff: one cron tick creates the day's rows in one pass, sends at most three messages per child per day, and reads slots once per tick, not per member |

## 8. Known limits

- **Without the AI, a written answer is marked on the curriculum's key words, not on meaning.** That rewards
  a child who uses the right ideas, and cannot tell a right idea from the same words used wrongly. The screen
  says so. Lab questions are exact with or without the AI, which is why they lead.
- **"Where school is" is only as good as what the children at a school enter** (§12). With no scheme of work,
  no classmates and no term dates it falls back to Lagos's typical dates, and the screen says so.
- **Only Maths, Physics and English have Lab questions.** Other subjects run on AI questions, or without the
  AI on the curriculum's evaluation guide.
- **The seed covers Primary 1, 2, 4, 5, JSS 1, 2 and SSS 1, 2**, the classes NERDC has published under the
  2025 curriculum. Primary 3 and 6, JSS 3 and SSS 3 type their topics until NERDC publishes (§10).
- **It does not check who is typing.** It proves somebody recalled and explained the topic, at a human pace,
  in the child's account. That is the bar a parent can also check, by reading the child's words in the report.

## 9. The child enters it (owner, 22 Dec 2026)

[AHEAD-ARCHITECTURE.md](AHEAD-ARCHITECTURE.md) first had Centre Leads linking schools, confirming classes and
entering term dates. The owner's answer was that families enter it themselves, and then, more exactly: **the
kids do**. Times and topics are the member's alone (`setByKind` is `member`); the family ops that set them
were removed, and a parent keeps reading and excusing. Phase 2b follows the same rule:

- the child's class comes from their own data (§10); they pick the school from the directory;
- term dates and schemes of work are entered by a child and **offered to the other children at the same
  school** to confirm or correct. A child's own answer always wins for themselves;
- staff see coverage and gaps, and step in only where nobody has entered anything.

## 10. The national curriculum and the child's class

**The class comes from the child's data, not a form.** `sh_class_info()` reads the profile's `class` (the
member's own record, normalised by `nerdc_class_norm()`: "JS1", "Basic 7", "S.S.S 2", "Pry 4" all resolve).
The child adds it only when the record has none (`member.studyhours.class`, refused with `class_known`
otherwise). From then on **the termly report keeps it**:

1. The report-card reader (`results_ocr`) also reads the class printed on the card and any promotion line.
2. When the member checks their scores, the class (and, on a third-term report, "promoted" or "repeating") is
   offered from that reading, falling back to the profile when there is no AI or nothing was printed. The
   member confirms or corrects it; both results screens ask.
3. `results_apply_class()` writes it to the profile: the report's class, or the next class on a third-term
   report that says promoted. Logged in the results history and audited. A late confirmation of an older
   report never moves a child back.
4. Study Hours shows where the class came from ("from your 2026/27 Term 1 report"). In the holiday after the
   third term, a class that no third-term report has confirmed is **stale**: the child reads ahead in the next
   class's first topics and is asked for the report.

**The topics are NERDC's.** NERDC's 2025 curriculum documents are public PDFs (`lmis.nerdcportals.com.ng`, no
sign-in). `tools/nerdc/extract.py` turns them, offline, into `api/_lib/seeds/nerdc/` (one JSON per class,
about 1.2 MB in all): for each subject, its topics in order, each with the performance objectives, content and
evaluation guide. The server never reads a PDF. The setup screen offers each subject's list, weakest subject
on the latest report first, with the topic suggested from last week's choice (within three weeks) or the
point in the term (`nerdc_topic_estimate`). The child picks what their teacher is actually on, or the next one
to get ahead, or types a topic that is not listed. Each subject links to its official PDF.

Copyright in the documents is the Federal Ministry of Education's and NERDC's. The seed holds topic lists and
short curriculum lines used to set and mark questions, and links to the source; it does not republish the
documents. Classes NERDC has not yet published under 2025 (Primary 3 and 6, JSS 3, SSS 3) type their topics.
Lagos phases the curriculum in a class a year, and national exams test the old curriculum until 2028.

**The Labs are linked, not merged.** `nerdc_lab_comps()` maps a Maths, Physics or English topic to the Lab
competencies that teach it (hand-pinned overrides first, then key-term matching capped to the class's level).
A study hour asks the Lab's own questions and marks them with the Lab's marker, but it does not move Lab
mastery or open Lab topics: the Labs keep their own path.

## 11. With the AI and without it

The AI is the first choice everywhere it helps, and nothing depends on it.

| Step | With the AI | Without it |
|---|---|---|
| Class from the report | Read from the card, offered to confirm | The profile's class offered; the member picks |
| Questions | Written from the topic's curriculum lines, plus one read-ahead question on the next topic | Lab questions for the topic (exact); the curriculum's evaluation guide as written tasks, activities filtered out; a Lab or guide read-ahead on the next topic |
| Lab questions | Asked first, marked exactly | The same |
| Recall | Correct ideas counted against the curriculum's content | The curriculum's key terms the child used, and the content lines they never touched, listed as "worth revising" |
| Evaluation-guide task | Judged against the curriculum, with a model answer | Enough of the topic's key terms, said to be marked without AI |
| Explanation | Judged correct | Must use the topic's own words and give a reason |
| Short answers | Numbers exact, words by meaning | Numbers and words exact against the accepted answers |

The screen says when marking is running without the AI. Only class, subject, topic and the child's answer are
sent to a model, never a name or an ID.

## 12. School as one home, the school clock, and parents (22 Dec 2026)

> Owner: *"The kids need to be able to see the curriculum for their class and subjects themselves."* On the
> estimate and the missing family screen: *"Fix."* And: *"Work on the structure of this integration so it does
> not feel patchy."* The structure is in `SCHOOL-STRUCTURE.md`; this section is what it does.

**Learn → School** is one home with four tabs at real addresses: **This week** (`/learn/school`, the study hour),
**Curriculum** (`/learn/school/curriculum[/<subject>]`), **My school** (`/learn/school/my-school`) and **My plan**
(`/learn/school/plan`). `/learn/hour`, `/learn/plan` and `/learn/curriculum` still work and open the right tab.

- **Curriculum** (`member.studyhours.syllabus`): every subject of the child's class; for a subject, every topic in
  order with what they will be able to do, what it covers and how their teacher checks it (NERDC's own words),
  the weeks they studied it, and the Maths/Physics/English Lab topics that practise it with their Lab progress
  and a link into the Lab. **Study this in my next hour** puts a topic into this week (`member.studyhours.study`).
  Any published class opens, to read ahead or back; study hours stay on their own class.
- **The school clock** (`school-clock.php`). "Where school is", best first: a **scheme of work** for this term
  (the child's own, else their school's), what **classmates** at the same school and class picked this week, then
  the point in the term from **term dates** (the child's own, else their school's, else typical Lagos). Every
  answer says which, on screen.
- **My school**: the school is asked for only when the record has none (`member.school.set`; the profile edits it
  after). Term dates per term, labelled by source; "These are wrong" lets the child enter their own. A **scheme
  of work** is pasted one week a line; it is matched to the class's topics by meaning with the AI and by key words
  without (`member.school.scheme.read`), shown week by week for the child to correct, and only then saved.
- **Drills** in My plan start on this week's topic for the subject, so the child does not type it twice.
- **Parents**: the family app's **Growth → Study hours** shows the week (done of owed, minutes, answers, recall),
  today's hour, the topics in the child's words and the last fortnight, and **Excuse a day** (today or the two
  days before, not yet done) with a reason. Parents read and excuse; times and topics stay the child's.

