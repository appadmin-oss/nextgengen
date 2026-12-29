# NGG: agreed build plan for the festive ad and the typing upgrade (chair's decision, 29 Dec 2026)

Status: **panel verdict, for the owner** (29 Dec 2026). Research by two agents (learning science; the typing market), plans by a learning scientist, a product designer and a staff engineer, a cross-examination round, and this chair's verdict.

## 1. What each ad slide claims, and when it becomes true

| Slide | Claim | True today? | True after this plan? |
|---|---|---|---|
| 02 | Nigeria's curriculum built in | **Partly.** There is no seed for P3, P6, JSS 3 or SSS 3, which are the exam years. | Yes, once the four seeds have passed review (slice A8). Until then, those classes get an honest "syllabus coming" screen (A1). |
| 02 | Previews the next topic | **No.** There is one read-ahead question per batch. | Yes (A3). |
| 02 | Takes questions to class | **No.** | Yes (A4). |
| 03 | Preview → close the book and draw → explain why | Preview no, draw no, explain yes. | Yes (A3, A7; explain already exists). |
| 03 | Try again tomorrow | **No.** Misses come back only within the same hour. | Yes (A2). |
| 03 | Mix in thirds and eighths | **No.** Today it rotates subjects; it does not interleave. | Yes (A6). |
| 04 | Timetable and reminders | Yes. | Yes. |
| 04 | Journal: "What did I finish today?" | **No.** | Yes (A5). |
| 05 | Five roles: goals, instructors, mentors, AI, parents | Yes. Mentor accountability for missed study is thin. | Yes, stronger (A9). |
| 06 | Guided study, mentoring, tech and art; enrol online | Yes. | Yes. |

## 2. The build: ordered slices, each shippable on its own

The organisation's operating standard applies to every slice. A slice ships with:
- a runbook section in `docs/` with a named owner and a version date;
- a test that is in `test:all`;
- a run by someone other than its builder before it is called launched.

Migration numbers are reserved now and land in one ordered PR: **265 `study_again`, 266 `class_questions`, 267 `typing_runs`**. Each one bumps `NGG_SCHEMA_TARGET`, is mirrored in `db/schema-mysql.sql`, and is run with `NGG_REQUIRE_MYSQL=1` before release.

### Ad gaps

**A1. Honest state for unseeded classes (S).**
- **What:** Curriculum and Study hour say "Your class's syllabus is coming; your study hour uses your own topics" instead of showing a dash.
- **Where:** `/learn/school/curriculum` and the Study hour topic picker. Extends `sh_curriculum` / `sh_nerdc`.
- **Test:** a PHP check that every class from P1 to SSS 3 resolves either to a seed or to the marked "coming" state.

**A2. Try again tomorrow (M). Migration 265.**
- **Data:** table `study_again` with `memberId, sessionId, subject, topic, cls, ref, kind, objective, dueDate, tries, status open|cleared|mentor|aged, createdAt`, indexed `(memberId, status, dueDate)`.
- **Filling the queue:** at `member_studyhours_finish` and at the nightly close in `sh_tick`, every item still wrong or blank is written with dueDate = tomorrow (Lagos). At most 6 rows are open per member; past that, the oldest become `aged` and pass to SM-2 cards.
- **Next hour:** `sh_refill` opens with at most 3 due rows. Each is asked as a **new variant** through `sh_ai_questions`, falling back to `sh_offline_items`, and the earlier item's text is excluded.
- **Outcomes:** a right answer sets `cleared` and creates a `study_cards` card through `study_schedule` (+3d/+7d/+14d). A second miss sets `mentor`.
- **Screens:** `sh_session_public` returns `again`. The finish screen says "Tomorrow: 2 to try again: fractions, angles", and Today shows a "Try again: 2" line. The word "failed" never appears.
- **Tests:** carry-over; a new variant rather than the same text; the cap and ageing; the hand-off to SM-2; second miss → mentor.

**A3. Next at school preview (L). No migration.**
- **What:** a new item kind, `preview`, built from `sh_next_tp` and the NERDC objectives. It is offered when the topic is 1–7 days ahead and never more than 14.
- **Steps:**
  1. Three cold prequestions, with the copy "Most people get these wrong before the lesson. That is the point."
  2. One overview screen: the three big ideas and the link to last week's topic. AI writes it within the budget; the rules fallback uses the seed's content lines.
  3. The same three questions again, with feedback, scored against the 40% target.
  4. Hand-off to A4.
- **Scoring:** prequestion answers carry a `pre` flag and are excluded from attempts, correct answers, the verdict, the streak and `study_again`. Active seconds still count toward the hour.
- **Where it starts:** a "Next at school: <topic>" UiCard on Today, and a Preview button on the next topic on the Curriculum page. The card has "We already did this" and "Not yet" controls that move the pointer.
- **Test:** a named PHP test, "a preview never lowers the verdict, the streak or the again queue".

**A4. Questions for my teacher (M). Migration 266.**
- **Data:** table `class_questions` with `id, memberId, subject, ref, topicLabel, text, classDate, status open|asked|notyet|foundit, answer, createdAt, updatedAt`, indexed `(memberId, status, classDate)`.
- **Writing them:** the last step of the preview asks for 1–2 questions, with the stems "Why does…", "What happens if…" and "How is X different from Y…". `safeguard_check` runs on each one.
- **Ops:** `member.classq.list`, `member.classq.save` and `member.classq.report`, all registered in `backend_dispatch`.
- **Class day:** Today shows a "Take to class" card on the subject's next school day from the timetable. If the timetable does not know it, the card uses the next weekday and offers "Not this week".
- **Report-back:** three taps — Asked (in class, after class or on paper are all fine) / Didn't get to it / Found it myself — plus an optional one-line answer. That answer becomes the cue for the post-class `sh_item_recall`.
- **Who sees what:** "Didn't get to it" goes to the mentor digest only. The family portal shows a count only. There is no XP and no reward of any kind.
- **Tests:** the family op returns no text (also run on MySQL); scoping; safeguarding.

**A5. "What did I finish today?" (M). No journal migration.**
- **Prerequisite:** persist the onboarding `studyTime` to the server's member profile. Today it lives only in `journal/app.jsx`.
- **Op:** a new `member.journal.today` returns the prefill:
  - a done-list from today's `study_hours_log`, plus typing minutes, which the child confirms;
  - "What was hard?";
  - "Tomorrow, when I ___, I will ___", prefilled from tomorrow's `sh_slots` and the `study_again` topics.
- **Saving:** through `journal_mine_save` with the tag `today`, private under the existing rules. `safeguard_check` runs on all fields. `jm_prompt_for` serves the same prompt to the Journal PWA.
- **Nudge:** one child-only nudge from `sh_tick` at studyTime + 2h, or 19:30 Lagos when there is none. It respects `sh_quiet`, is de-duplicated by `jm.evening.<day>`, is skipped if today's entry exists, and can be switched off in Me.
- **Next morning:** Today shows the if-then plan.
- **Not included:** grading and streak penalties.
- **Tests:** the prefill; one nudge a day; nothing sent to guardians.

**A6. Interleaving related skills (S). No migration.**
- **What:** `sh_refill` keeps a topic blocked on first contact (the preview and the first session after class). From the second review on, it mixes in 1–2 already-met topics with the same seed `theme` (ref below the current one, or Lab competency neighbours). No two consecutive items share a topic.
- **Copy:** the item shows "Mixed with: halves and quarters". Subject rotation is never called interleaving.
- **Test:** no unmet topic is mixed in, and no two adjacent items share a topic.

**A7. Draw from memory (M). No migration.**
- **What:** an item of kind `draw`, only for seed topics flagged `visual: true`, at most one per hour. Prompt: "Close the book. Draw it on paper. Label 3 parts."
- **Routes:** a photo through `photos.js` (session-life or existing retention), or "I drew it on paper". There is **no canvas**.
- **Checking:** a 3-point self-check against a reference, then a "why" line marked by `sh_mark_explain`. Neatness is never scored. AI judgement of the photo stays off.
- **References:** SVGs for about 20 high-traffic maths topics; text descriptions for the rest.

**A8. Exam-year seeds (L, content work, in parallel from day one).**
- **What:** `primary-3`, `primary-6`, `jss-3` and `sss-3.json` in the existing shape, including `theme`, registered in `index.json`. Maths, English and basic science come first. Backfill `visual` on all twelve files.
- **Gate:** these ship only with a named reviewer's sign-off, never on a passing test alone.

**A9. Mentor weekly study digest (S).**
- **What:** a new `study_digest` job in `mentor-automations.php`, driven by `mpa_job_on` / `mpa_tick` and logged in `mentor_job_log`.
- **Query:** ONE grouped query over `study_again` status = mentor and `class_questions` status = notyet for the last 7 days.
- **Content:** one digest per mentor, topics only. It also appears as a "Study this week" section in `app-mentor`.
- **Test:** no question text appears in the digest (also run on MySQL).

**A10. Ad-claims proof (S).**
- **What:** PHP behaviour checks for each slide, plus one boot smoke test in `tests/ad-claims.test.js`, added to `test:all`. Examples: a miss returns tomorrow as a new item; prequestions do not lower the verdict; a class question appears on its class day; the family op returns counts.
- **Docs:** the claim-to-feature map goes in `docs/ADMIN-GUIDE.md` so marketing knows what it may say.

### Typing upgrade

**T1. typing_runs and idempotent saves (M). Migration 267.**
- **Data:** table `typing_runs` with `memberId, kind lesson|test|review|free|game, lesson, seconds, wpm, rawWpm, accuracy, errors, consistency, keyboard, refKey UNIQUE, at`, indexed `(memberId, at)` and `(kind, at)`.
- **Dedupe:** the client mints a runId. `study_typing_run` / `study_typing_test` insert `typing_runs` first and write `study_sessions` only when that insert is new. On a duplicate they replay the first result. Rewards, streaks and certificates keep reading `study_sessions`.
- **Correction:** the plans assumed a `typing:run` key already existed. It does not; this dedupe is new work.

**T2. Offline and power-cut safe (M), after T1.**
- **What:** add a member-op lane to `outbox.js`. It refreshes the CSRF token on replay, and a 4xx (for example `daily_limit`) dequeues the save and is shown to the child.
- **Resume:** the in-progress run is mirrored to localStorage every 5 seconds and offered on the next open as "Finish your last run?".
- **Offline shell:** `/study/tools/typing` and its drill text go into the service-worker shell. The course header says "Works offline once opened".

**T3. Shared centre PCs (S).**
- **What:** the header shows the child's initials or avatar (never the full name) with "Not you? Switch".
- **Local data:** local stores are keyed by memberId and cleared at sign-out.
- **UK layout:** detected and kept in localStorage per device.

**T4. Letter pairs and review lessons (M).**
- **Client:** counts tries, misses and ms per bigram and sends them as `pairs`.
- **Server:** merges them into `typing.pairs` with the ×0.85 decay, keeping the top 60. A pair is weak at ≥10% misses over ≥15 tries.
- **Drill:** a PAIRS drill draws from a word bank of Nigerian names and places from every region, NERDC words and "N500" amounts, limited to keys already taught.
- **Review lessons:** an automatic review lesson at the end of each unit.
- **Elsewhere:** weak pairs feed the daily AI paragraph and its rules fallback. Results show "Your trickiest pairs: th, ng".
- **Tests:** the merge and decay; the weak threshold; the payload cap.

**T5. Better results and a progress chart (S).**
- **Results:** raw vs net wpm, consistency (100 minus the coefficient of variation of key gaps), and the 5 slowest words.
- **Chart:** wpm and accuracy over the last 30 runs, as kit UiStats plus an SVG line, with no vendor library.

**T6. Accessibility (M).**
- **Settings:** stored in member_state `typing.a11y`:
  - text size (4 steps) and letter spacing (3);
  - a readable face as a new font role (owner decision);
  - high contrast at ≥7:1;
  - block-on-error and the finger guide, each on or off;
  - left-hand-only and right-hand-only orders, as filters on `TYP_LESSONS`.
- **Screen-reader mode:** an `aria-live="polite"` region announces the next character and each slip. Optional speechSynthesis echoes keys and reads out the result.
- **Tests:** axe in `test:a11y`, and a unit test of the one-hand orders.

**T7. Coaching (S).**
- **Accuracy floor:** the unit-1 floor becomes 85% for ages 10–11, for new attempts only. Certificates stay at ≥95%.
- **Posture:** a skippable 20-second posture card before the first lesson of the day.
- **Session length:** a gentle stop at about 20 minutes a day, extending `typTired`.

**T8. Instructor class view and parent report (L).**
- **Op:** `instructor.typing.class`. ONE grouped query, centre-scoped on the way in through `admin_centre_allowed`, returning each child's lesson, best test, top weak keys and pairs, last active, and a stuck flag (≥3 runs below the bar).
- **Assign a unit:** writes `staff.typing.assigned`, which members cannot write, through `runAdminAction` (capped, one audit event). The course shows it as "Up next, from your instructor".
- **Parent report:** `preport_member_data` gains a typing line, left out when there were no runs.

**T9. Free-practice track (M).**
- **What:** an optional track in which letters unlock in frequency order. The next letter unlocks once every unlocked key meets **both** an accuracy bar and an age-scaled speed bar.
- **Stall guard:** after 4 stuck sessions, the stuck letter gets its own drill and the next letter unlocks anyway.
- **Rules:** runs are kind `free` and never count toward certificates.

**T10. One original weak-pair game (L).**
- **What:** a falling-words game with our own name and art, built from the child's weak pairs, with a finger filter.
- **Limits:** it unlocks after the day's lesson and is capped at 5 minutes a day. It never counts toward certificates, badges or the daily goal.
- **Bundle:** a lazy chunk, held by `tests/bundle-split.test.js`. An IP design review is required before it ships.

## 3. Cut or deferred

- **Saturday class race: deferred.** It is live ranking of children, and polling on shared hosting would be unmeasured load. Revisit after a term of T8.
- **Drawing canvas: cut.** It is a drag surface. Paper with a photo, or "I drew it", covers the need on any phone.
- **AI marking of drawings: deferred** until the owner opts in.
- **XP or rewards for class questions, reporting back or journal length: cut.** It produces junk questions and padded entries, and a self-report cannot be verified.
- **Parent or mentor access to question or journal text by default: cut.**
- **Custom or pasted text practice: cut.** It defeats the paste guard and certificate integrity.
- **Heatmap and burst chart: deferred.** Trickiest pairs and slowest words tell the child the same thing in plain words.
- **Recorded voice narration and any "WCAG 2.2 AA" claim: deferred** until a manual screen-reader pass.
- **A new `/learn/school/questions` page: cut.** School is frozen until it moves to the kit.
- **Previews more than 14 days ahead, or teaching the whole topic in the preview: cut.** Both destroy the prequestion effect.

## 4. Where the panel disagreed and how I decided

- **Try-again store.** Table vs member_state: the **scientist won**. `member_state_set` lets a child write `sh.*`, and the mentor digest needs one grouped query. Both rivals conceded.
- **Journal storage.** Day column vs tag: the **engineer and designer won**. Three short fields fit promptText, body and tags, and a migration buys nothing.
- **Preview window.** 1–14 days vs 1–7 with a 14-day cap: the **scientist won**, on the prequestion evidence.
- **Evening nudge time.** At studyTime vs studyTime + 2h: the **scientist and designer won**. Sending at studyTime collides with the study-hour reminder ladder. I added the engineer's catch that studyTime must first be stored on the server.
- **Seed priority.** Seeds at P1 vs later: **split.** The honest empty state ships at P1 (designer). The content starts now, in parallel, behind a named reviewer (engineer). That serves the scientist's point that these are the years parents check.
- **Report-back options.** Five vs three: the **designer won**.
- **Reward for reporting back.** The **engineer and scientist won**: none.
- **Canvas.** The **scientist and designer won**: no canvas, not even optional.
- **Ad-claims test.** Existence checks vs behaviour: the **scientist won**. The engineer's point stands that it should be PHP plus one boot smoke, not nine Playwright screens.
- **Instructor assignment key.** I took the scientist's concession: `staff.typing.assigned`.
- **Interleaving field.** The seeds already carry `theme`, so the new `strand` field is dropped.

## 5. Owner decisions still needed

1. **The ad is live while slides 02–04 overclaim.** *Recommend:* soften the slides 02 and 03 copy now and restore it when A2–A5 ship, rather than pausing the campaign.
2. **Who reviews the P3, P6, JSS 3 and SSS 3 seeds, and by when?** *Recommend:* one named NGG instructor per subject, with maths, English and basic science signed off before any of them ships.
3. **Privacy line.** *Recommend:* parents see counts only; mentors see topics only, never the child's text, unless the child shares.
4. **Evening nudge channel.** *Recommend:* in-app and push only, never SMS.
5. **Add one OFL-licensed dyslexia-friendly face as a font role?** *Recommend:* yes, scoped to the typing reading setting.
6. **Saturday race.** *Recommend:* defer for one term after T8.

## 6. Risks and how each is held

- **Prequestions punish children:** the named PHP test in A3, and `pre` answers are excluded from the verdict and the streak.
- **Text leaks to family or mentors:** privacy tests on the family op and the digest, run on MySQL, because the earlier empty-parameter privacy defect appeared only there.
- **Migration collisions:** the numbers 265–267 are reserved, land in one PR, and `db_assert_migration_ladder` checks them.
- **Double-counted typing runs or certificates:** the UNIQUE refKey and replay of the first result in T1, which ships before T2.
- **Outbox replay failures:** a CSRF refresh on replay, and a 4xx is dequeued and shown to the child (tested).
- **Seed accuracy:** reviewer sign-off is a release gate; "We already did this" corrects the pointer.
- **Wrong class day:** the timetable is used first, with "Not this week" as the escape.
- **Reminder fatigue:** at most one evening nudge a day, child only, respecting `sh_quiet`, with an off switch.
- **AI budget:** every AI path (overview, variants, paragraph) has a rules fallback that is good enough on its own.
- **sh_tick load:** the nightly close and the nudges are batched within the existing limit of 400, and run time per tick is watched.
- **Bundle weight:** the game, chart and a11y code are lazy; `bundle-split.test.js` holds the line.
- **Look-alike risk:** our own names and art, and a design review before T10.
- **Pre-existing gap found during review:** the AI allowance counter `typing.tries.<day>` can be written by the member. Move it under `ai.` in T1.

