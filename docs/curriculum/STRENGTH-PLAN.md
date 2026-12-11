# Making the Coding, Tech and Music courses strong — the plan

- **Owner:** the NGG curriculum lead. The owner names the person; until then, the Club admin.
- **Version:** 1, 11 December 2026.
- **Review:** at least every 12 months, and whenever a phase lands.

This is the plan behind the owner's request of 11 December 2026: use freeCodeCamp for coding and tech, keep every lesson easy enough for a ten-year-old, and design it so that anyone who passes is strong. It also covers open material for music, and features worth taking from the best learning platforms. The work goes in phases, and each phase ships complete and tested.

## Phase 1 — done (branch `afv/learn-practice-fcc`)

### 1. Every practice problem was blank, and now has its text

- **What was wrong:** the v2 lessons hold 2,592 practice problems (648 in Coding, 1,944 in Tech Foundations). The seeds write a problem's text as `prompt`, but the engine read only `md`. So under "Keep going — this is where it gets deep" every learner saw empty bullets.
- **The fix:** `le_v2_validate` (api/_lib/domain/learn-engine.php) now reads both fields. It also keeps the minutes (`est`), the source, the steps, and a level given in words ("foundation reasoning").
- **Safeguard:** a problem with no text is refused. `api/tests/learn-engine.php` checks every shipped problem.

### 2. freeCodeCamp practice, linked and credited

- **What was added:** 66 of the 72 Coding lessons now link to freeCodeCamp exercises, 172 links in all. Only the capstone weeks 23–24 are left out.
- **What the links point to:** the exact workshop step range or lab that practises the lesson's skill.
- **How a link is made:**
  - `tools/fcc-practice-map.json` says which freeCodeCamp exercises go with each lesson, and adds one plain sentence saying how the exercise connects to it.
  - `tools/fcc-catalogue.json` holds the real address of every exercise, pinned to freeCodeCamp revision `66e64dff`. It records names and addresses only, no lesson text.
  - `tools/fcc-practice.js` writes the links into the seed. `--check` fails the build if the seed and the map disagree.
- **Where learners see them:** as their own optional list, *More practice, one small step at a time*, after the lesson's own core, stretch and contest problems.
  - They are kept apart on purpose. The lesson's own tiers are its timed session (60–90 minutes, `api/tests/curriculum-v2.php`), and a freeCodeCamp workshop is extra.
  - No lesson asks for more than 65 guided freeCodeCamp steps.
- **What learners read:** every instruction is NGG's own, written for a ten-year-old ("Read the step, type, press Check. Stuck? Read the step again, slowly…").
  - Exercises that run only in freeCodeCamp's own coding space are labelled *On a computer*.
- **Credit:** each lesson names freeCodeCamp.org, links to it, and gives the revision and the date the links were checked.
- **Links checked:** all 172 links answered 200 on 11 December 2026.
  - `node tools/curriculum-link-check.js` now also checks practice and credit links.
  - It found one existing dead link: the FTC phishing page used three times in Tech Foundations. That needs replacing.

### 3. The session exam is fair about time, and learners can see it

- **What was wrong:** the clock started when the exam's intro was *shown*, not when the learner pressed Start. A learner who chose "Skip to today's lesson (it stays due)" came back to a paper already timed out. It was then marked late with nothing in it: 0%, "Not yet".
- **Now:**
  - The clock starts at **Start**, after the honour pledge (`member.exam.begin`).
  - The questions are not sent to the browser until then.
  - A skipped exam stays due, untimed.
  - Old sittings that timed out while only the intro was showing (never pledged, no answers) go back to *not begun* the next time they open. They are no longer zeroed.
- **How learners find it:** a waiting exam now appears on the Learn home's *Up next* card.
  - It leads the card if its clock is running, or if nothing else is half-done.
  - Otherwise the card names it.
  - Before this, the only way to find a due exam was to open the right lesson.
- **Not repaired automatically:** sittings already marked 0% by this bug are not re-opened. To find them, look in *Session exams* for sittings marked "handed in after time" with no answers. An instructor can then decide each one.

## The licence question: can we copy freeCodeCamp's lessons?

**Not today's lessons.** We checked the sources, and they change the picture:

- **The software:** freeCodeCamp's repository is BSD-3-Clause.
- **The current curriculum text:** the README at the current revision (`66e64dff`, the one NGG links to) says the learning resources in `/curriculum` "are copyright © 2014 freeCodeCamp.org". It names no open licence, and `curriculum/LICENSE.md` no longer exists.
- **The curriculum used to be open.** At an older revision (`56d78a11`, from when the repository still had a `/guide` folder), the curriculum was licensed **CC BY-SA 4.0**, and `curriculum/LICENSE.md` held that licence. In 2022, freeCodeCamp staff pointed people to that licence on their forum, and Quincy Larson wrote that they were "proud to make this available to anyone who wants to use it to teach".
- **What changed:** by revision `72d1766f` (2024), the README says "copyright", with no licence.

What that means for NGG:

1. **Linking and crediting**, which is what NGG does now, is always fine.
2. **Text from a revision that carried CC BY-SA 4.0** can be adapted. Creative Commons licences cannot be taken back for copies already released. The conditions are:
   - credit freeCodeCamp, name the licence and link to it;
   - say what was changed;
   - release NGG's adapted lessons under **CC BY-SA 4.0** as well ("share-alike").

   This covers only the old curriculum, which is not the 2025–26 workshops NGG links to.
3. **Copying today's lessons needs freeCodeCamp's written permission.** Credit alone is not enough. Their forum suggests they would be willing. If the owner wants this, the next step is a short email to freeCodeCamp asking for permission for named courses. Keep their reply with this plan.

This is a reading of the licences, not legal advice.

## Phase 2 — the strength features, taken from the best platforms

Each feature below says where it comes from and what NGG already has, so nothing is built twice.

| Feature | Where it comes from | NGG today | To build |
|---|---|---|---|
| Tiny steps, each checked by a test before moving on | freeCodeCamp workshops | Sandbox *fix* and *modify* steps with tests | A "first step done" mark on the linked workshops, recorded by the learner and checked by the instructor |
| Build-it-yourself projects with user stories | freeCodeCamp labs and certification projects | The lesson's *Make*, with a rubric and portfolio | A projects page per course that lists the labs as the bridge to the capstone |
| A daily small challenge | freeCodeCamp Daily Coding Challenge, Codewars kata | The kind streak, and contest problems | One contest problem a day from the learner's finished lessons, counted towards the streak |
| Mastery before moving on, and a course challenge | Khan Academy | BKT mastery, the 85% rule, session exams, the Trial | Show "ready for the Trial" progress on the course page |
| Predict before you run | Brilliant | Predict and trace steps | Nothing new: write more predict steps in the weeks that have few |
| Spaced review of what slipped | Anki, Duolingo | Spaced half-life review, and the exam's spaced questions | Nothing new |
| A mentor reads the solution | Exercism | Instructor marking of held answers | Instructor comments on a *Make*, returned to the learner |
| Remix and share | Scratch | Portfolio | Remix a classmate's portfolio project, credited to them |

Design rules for children, which every feature must keep:

- one job per screen;
- the learner sees progress after every step;
- no leaderboards that shame anyone;
- a learner never loses a streak to the Sunday rest day;
- hints before answers;
- feedback praises the strategy, never "smart".

## Phase 3 — open material for music and the other courses

These were verified on 11 December 2026. Use only what each licence allows, and credit as it says.

| Source | What it is | Licence | How NGG may use it |
|---|---|---|---|
| [Open Music Theory](https://viva.pressbooks.pub/openmusictheory/) (Gotham, Gullings, Hamm, Hughes, Jarvis, Lavengood, Peterson) | A complete music theory textbook | CC BY-SA 4.0 | Adapt freely. Credit the authors, and release the adapted lessons as CC BY-SA |
| [Sight-Reading for Guitar: The Keep Going Method](https://open.maricopa.edu/sightreadingforguitar/) | A guitar sight-reading course | CC BY | Adapt freely, with credit. Best fit for the guitar course |
| [Mutopia Project](https://www.mutopiaproject.org/) | Typeset public-domain scores (LilyPond) | Per piece: public domain, CC BY or CC BY-SA | Piano and guitar repertoire. Check each piece's licence line. Its host has said the site may close, so keep local copies of what we use |
| [Musopen](https://musopen.org/) | Recordings and scores | Its recordings are public domain; the site's own text is copyrighted | Listening examples. Download only the public-domain recordings |
| [IMSLP](https://imslp.org/) | Public-domain scores | Public domain varies by country | Use only scores marked public domain in Nigeria and the UK, where the composer, arranger and editor died more than 70 years ago |
| MSU *Ear Training and Sight Singing*; *Equipping the Musical Ear*; *Multimodal Musicianship* | Ear training | NC licences (CC BY-NC, BY-NC-SA) | Link only, unless NGG is sure its use is non-commercial. Do not copy into paid courses |

Every music lesson built from these sources:

- is written fresh at a ten-year-old's level;
- names its source in the lesson's credits;
- keeps share-alike text apart from NGG's own all-rights-reserved text.

For the other courses (AI, Robotics and the rest), the same rule applies: link to the best free material, and adapt only CC BY or CC BY-SA material with credit.

## How to run and check it (the runbook)

1. To change which freeCodeCamp exercises a Coding lesson links to:
   1. Edit `tools/fcc-practice-map.json`.
   2. Run `node tools/fcc-practice.js`.
   3. Check the result with `npm run test:fcc-practice`.
   4. If an exercise is new, first add its real address (`dashedName`) to `tools/fcc-catalogue.json`. The tool refuses a link it has no address for.
2. Check all links once a term with `node tools/curriculum-link-check.js`.
3. The exam rules are pinned by tests:
   - `php api/tests/run.php` (look for "exam clock" and "exam due");
   - `node tests/learn-app.test.js` (the session exam section).
