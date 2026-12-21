# Audit: the platform vs. the NGGC mandate ("Raising the Incorruptible Child", 12 Dec 2026)

| | |
|---|---|
| **Code audited** | `afv/amazing-sagan-vyzr8y` @ `2d490df9` (18 Dec 2026), the most recent branch. Schema target 256. |
| **Date** | 21 Dec 2026 |
| **Supersedes** | v1 of this file (commit `ef131a6`). v1 audited a stale May-2026 snapshot (`d2676e1`). Most of its "missing" findings were wrong for the current code. §9 reconciles v1 with this version. |
| **Companions** | `docs/NGGC-2040-BRIEF-AUDIT-2026-09.md` (the earlier 2040 brief, clause by clause). `docs/curriculum/research/nerdc-2025.md` (the national curriculum research this audit relies on in §7). `docs/curriculum/research/nggc-mandate-nerdc-crosswalk.md` (every directive, value and reportable concern mapped to the NERDC subjects and topics that teach it). |
| **Method** | Read-only review of the PHP domains, routes, SPA modules and tests. Every High or Medium finding below was re-opened at the cited line before being written down. Nothing was run against a live database. Production settings (e.g. `autoEnforce`, jump counts) were not visible. |

---

## 1. Summary

The current platform is a long way ahead of what v1 described. It has:
- a family portal with multi-child accounts;
- monthly and termly sealed reports;
- a mentor ↔ family loop (questions, bookable slots, monthly updates);
- a children's safeguarding self-report that bypasses the mentor;
- a `safeguarding` capability;
- a school-results → growth-plan → study-drill loop;
- Maths, English and Physics Labs with spaced review, explain-it-back and promotion exams;
- Courage marks, the Leadership Index, and a public 2040 statement ("1,000,000 incorruptible African leaders").

The mandate, however, is a **parent-and-home** document about the child's **school** term. The platform is built around the **club** and its own content. The gaps follow from that:

| Mandate area | Built | Partial | Missing |
|---|---|---|---|
| Academic directives D1–D7 | – | D4, D5, D7 | D1, D2, D3, D6 |
| Seven-Encounter Mastery (7 encounters) | – | 6 and 7 (own content only) | 1, 3, 4, 5 (2 is in class) |
| Character directives D8–D11 | – | D9 (classification only), D11 (child side) | D8, D10 (and conflicts, see F1) |
| D12 spiritual / D13 communal | – | D13 (mentors yes, Centre Lead and other adults no) | D12 (faith) |
| Six-step reporting | – | Report, Assess | Intervene, Monitor, Evaluate, Reinforce |
| Daily formation timetable | – | free-form personal timetable | template, sleep and screen-time targets |
| Parent checklist (17 items) | 0 | 9 | 8 |
| Seven Afrovanguard values | 0 | 3 approximate (Accountability, Responsibility, Diligence) | 4 (Faith, Individuation, Cultural Appreciation, Communal Spirit) |
| Quarterly formation report (7 domains) | – | Academics, Character (in monthly/termly reports) | 5 domains |
| Alignment with the school (NERDC) curriculum | – | Labs loosely banded Primary/JSS/SSS | no class × term × week model; "NERDC" appears once in the repo |

**Fix §2 before building anything in §3–§8.** The findings in §2 are places where the code currently does the *opposite* of what the mandate says.

---

## 2. Findings that conflict with the mandate (fix first)

Severity is judged against the mandate's own standard: incorruptibility, repair over punishment, and confidential records about children.

| # | Sev | Finding | Evidence | Mandate clause |
|---|---|---|---|---|
| **F1** | High | **Exercise is used as punishment, and fines are used as the conduct consequence for children.** The default rulebook gives "frog jumps" for lateness bands, absence and rule breaches, plus ₦500/₦1,000 fines. Sanctions auto-apply (`autoEnforce`). There is no age input, no developmental-difficulty check, and no repair record. | `api/_lib/domain/policy.php:497` (`'jumps' => 3`/`5`), `:515` (`jumpWord 'frog jumps'`), `:1683-1694`, `:1791`; `docs/POLICY.md:285-300` | D10: corrective action "proportionate, age-appropriate, aimed at repair"; "physical fitness … not punishment" |
| **F2** | High | **AI- or rule-written text is printed as the mentor's words in sealed parent reports.** "Mentor comments" prints `member_assessments.summary` and signs it "— {mentor name}, Mentor". That summary is written by the companion (`companion_ai_note`, or the rules fallback) and addressed to the child. Reports are sealed by cron with **no human approval** (compare growth plans, which need a mentor's approval). | `parent-reports.php:156,173` (source), `:391-398` (signature), `:448-457` (`preport_issue`, no review); `companion.php:3-31` | "Live truer"; accountability; the report is the mandate's main measurement instrument |
| **F3** | High | **A child reporting the safeguarding officer can be routed to that officer.** `sg_officer()` returns the *first* active holder of `safeguarding` whose scope covers the centre. It does not check whether that person is the subject of the report, or the child's mentor. | `mentorship-pods.php:1186-1193` | "Children also get a safe way to report mistreatment" |
| **F4** | High | **Behaviour logs, including wellbeing and "urgent" notes, are readable by anyone with the `people` or `summer` capability**, including centre leads through the club portal. Reads are not audited. Community safeguarding cases are not centre-scoped. Behaviour trend and open-flag counts are unscoped, and scoped lists are filtered *after* `LIMIT 300`. | `behaviour.php:140-146,216-257`; `club-portal.php:689-699`; `community.php:2151-2160`; contrast `mentorship-pods.php:1293-1300`, which audits reads | "Records are confidential and limited to authorised staff" |
| **F5** | Medium | **School results can be self-reported without anyone seeing it.** The child confirms the AI-read report card and can overwrite any score. The original reading is stored (`ocrScore`) and returned by the API, but **no screen shows it**. Parents see the child-typed figures. Separately, `member.results.tick` lets a child add study sessions on their word alone, and adherence built on it goes to mentors. | `school-results.php:577-591`, `:332` (API), no `.jsx` reads `ocrScore`; tick at `school-results.php:838-857`, called from `src/modules/member9/mp9-app.jsx:507`, `src/modules/portal/member-results.jsx:412` | D7: "never reward in ways that tempt dishonesty" |
| **F6** | Medium | **Mission verification has no capability or centre gate.** Any `require_admin` holder, including an editor or a read-only auditor, can verify any child's mission and award XP. `proof='none'` missions auto-award XP. Text-proof missions accept an empty note. | `anchor.php:76-84,105-114`; `api/admin/missions.php:18-28` | D7 |
| **F7** | Medium | **Lab promotion-exam integrity depends on events the browser chooses to report** ("away", "paste", "burst"). A modified client reports nothing, and the exam is never voided. Only explain-back is timed on the server. | `mathslab.php:696-716` | D7; exam malpractice is a reportable concern |
| **F8** | Medium | **A child's safeguarding self-report only emails the officer**, while mentor-filed concerns also send an SMS. There is no anonymous option and no response deadline field. The fallback phone number is hard-coded. | `mentorship-pods.php:1268-1270` vs `mentor-portal.php:1959-1962`; `db.php:4375-4390`; `mp9-app.jsx:532-533` | Safe reporting |
| **F9** | Low | **Copy promises a parent view that doesn't exist.** Parent nudges tell parents to check their child's journal reflections, but families cannot see the journal (by design). Parents can also get two overlapping weekly emails, sent to two different address sources (`guardians.email` vs `members.parentEmail`). | `nudges.php:118-132`; `family.php:26-30,609-646`; `companion.php:176-195` | Honesty with parents |
| **F10** | Policy | These need a decision, not a bug fix: <br>• The FAQ "Is this religious…? **Neither.**" vs D12. <br>• The best sleep band is "8 hours or more", below 9–12 h for ages 6–12. <br>• The "Gods of Maths" tier naming. <br>• Registration accepts ages 5–19, public copy says 10–17 or 12–17, and nothing is built for ages 6–9. <br>• Observation text is sent to an external AI classifier (consent wording). | `data.js:175`; `mp9-app.jsx:811`; `learn-mastery.php:21`; `registration.php:51-52`; `behaviour.php:36-45` | D12; the timetable; scope (ages 6–18) |

**Suggested fixes, all small and local:**
- **F1:** default `jumps` to 0. Re-define `corrective` as a repair task (apology, restitution or service). Turn conduct fines for members off by default. Update `tests/conduct-rulebook.test.js` to match.
- **F2:** relabel the section "NGG Companion (automated)", or print the mentor's own evaluation note. Add `status draft → approved` to `parent_reports`, following the growth-plan `approvedAt` pattern.
- **F3:** skip a holder who is the subject or the child's mentor. Fall back to the next holder, then `super_admin`.
- **F4:** require `safeguarding` for `wellbeing`/`urgent` rows. Audit reads. Scope the counts and the community queue, and filter before `LIMIT`.
- **F5:** show OCR vs typed scores to the mentor and parent. Count only drill-verified sessions in adherence.
- **F6:** gate verification on `content`, or on being the child's mentor plus centre scope. Require non-empty proof.

---

## 3. The 13 directives

| | Directive | Status | What exists (evidence) | Gap |
|---|---|---|---|---|
| D1 | Get the school curriculum and textbooks before term | ❌ | Only the results-due calendar (`school-results.php:48-87`). Class is stored as a number 1–12 (`registration.php:305-308`) and is not used by the Labs. | No scheme-of-work or textbook record per child per term. No holiday-preparation mode. See §7. |
| D2 | Read ahead; prepare questions | ❌ | The Labs' "quick" pre-check tests the platform's own topic (`mathslab.php:880-886`) | No "tomorrow at school" topic, preview or question log |
| D3 | Finish assignments early | ❌ | Club homework only (`community-homework.php`, `assignments.php`) | School assignments are not tracked |
| D4 | No emergency reading | 🟡 | Weekly plan check-ins, Sunday reminder, stalled-plan alert (`school-results.php:296,838-857`) | Starts only after results are uploaded and a plan is approved; at most 3 subjects; honour tick (F5) |
| D5 | Daily reading routine | 🟡 | Personal Timetable Maker (`timetable-personal.php`; modes in `src/modules/timetable/tt-core.jsx:49-54`); Anchor daily ticks such as "Studied at my fixed time" and "Controlled my phone" (`journal/app.jsx:73-80`); parent confirms days (`circle.php:311-320`) | No template with the mandate's blocks; the family sees the club timetable only (`family.php:419`) |
| D6 | Reading partners / circles | ❌ | Mentor pods of 5–8 with "Teach-back" (`mentorship-pods.php`, `mentor-portal.php:1573`); team projects (`project-team.php`) | No peer reading pairs; no twice-weekly parent touchpoint |
| D7 | Reward with integrity | 🟡 | Grades earn no XP; practice XP capped at 60/day (`mathslab.php:100-106`); answer keys stay on the server; outside achievements count only once confirmed (`achievements.php:21-28`) | F5, F6, F7; school improvement is not celebrated beyond a mentor "cheer" (`school-results.php:977`) |
| D8 | Chores; persistent refusal reported | ❌ | Anchor suggestions only ("One chore without being asked", `journal/app.jsx:162-173`). `duties.php` is portal reminders, not chores. | No chores log, no refusal record, no escalation |
| D9 | No intimidation or violence; tell misconduct from difficulty apart | 🟡 | `behaviour.php` categories: respect / discipline / participation / peer / wellbeing / commendation (`:11`) | Not the mandate's nine concerns; no SEN or "difficulty considered" flag |
| D10 | Law of consequences (repair) | ❌ | Sanctions: warning, dormant, suspension, fine, eviction, corrective, review (`policy.php:1228`) | **Conflicts with the mandate (F1)**; no intervention or repair record |
| D11 | Confidential reporting channel | 🟡 | **Child side is built:** My NGG → Help → `member.sg.self`, with categories incl. "Something about my mentor" and "Something at home", routed to the officer, not the mentor (`mp9-more.jsx:664-671`; `mentorship-pods.php:1224-1272`); escalation timer (`mentor-automations.php:882-904`) | **Parent side is missing:** no "concern about my child" request kind (`family.php:48`) and no support category (`support.php:36-67`). F3, F4, F8 apply. |
| D12 | Relationship with God / daily reflection | ❌ (moral 🟡) | Journal value/virtue prompts (`formation.jsx:252-262`), Saturday Musing (`saturday-formation.php:59`), weekly proverbs (`wisdom.php`) | No prayer or faith option; no daily 10–15 min slot; FAQ says "Neither" (F10) |
| D13 | Communal parenting | 🟡 | Mentor questions, bookable mentor slots, monthly mentor family update with an "overdue after 30 days" flag (`family.php:506-513`; `family-portal.php:447-466`; `mentor-automations.php:53-54`); a `centre_lead` role exists (`util.php:499`) | No parent → Centre Lead channel; the family view does not name the lead; relationship types are limited to parent/guardian/carer/relative (`family.php:35`) |

---

## 4. Seven-Encounter Mastery System

| Encounter | Mandate | Platform | Status |
|---|---|---|---|
| 1 | Before class: preview and list questions | Lab "quick" check, but on the platform's topic, not the school's | ❌ |
| 2 | During class | (school) | n/a |
| 3 | Same day, within 2 h: recall without notes | — | ❌ |
| 4 | +24 h: practice questions and corrections | The first Lab review is +5 d ("known") or +10 d ("mastered") (`mathslab.php:829,843,863`). Drill flashcards use simplified SM-2 (`study-tools.php:39-59`). | ❌ |
| 5 | +3 d: apply to new situations | — | ❌ |
| 6 | +7 d: teach someone | Explain-it-back unlocks once a topic is known (`labs-explain.php`), with no schedule | 🟡 |
| 7 | +14 d: independent assessment | Review promotes to "secure" with the next review at +45 d (`mathslab.php:876`); a welcome-back check after 14 days away (`:1559`) | 🟡 |

| Mastery target | Mandate | Platform |
|---|---|---|
| Before instruction | 40% | No baseline |
| After instruction | 80% | 80%, Lab mastery check (`mathslab.php:20-21`) |
| After reinforcement | 85% | 85%, Course Trial (`learn-exam.php:53`) |
| After repeated learning | 100% | — |

**The engine is mostly there:** `mlab_state.nextReview`, `study-drill`, `labs-explain` and the mastery check. What is missing is a **trigger from the school timetable** ("taught today: topic X") that schedules +0, +1, +3, +7 and +14 days onto those existing tools. That trigger needs the NERDC crosswalk in §7.

---

## 5. Six-step behavioural reporting

| Step | Exists? | Where |
|---|---|---|
| Report | 🟡 | Staff and mentors only (`behaviour.php:142-146`; `mentor.php:676-712`). The child can report safeguarding issues; **parents cannot report behaviour.** |
| Assess | 🟡 | AI or keyword categorisation, then `open → reviewed` with no note (`behaviour.php:36-57,263-270`) |
| Intervene | ❌ | Only auto-sanctions (F1) |
| Monitor | ❌ (pattern exists) | `mentor_goals` has goal, plan and progress checks, but nothing links a goal to a concern |
| Evaluate | ❌ | — |
| Reinforce | ❌ (pattern exists) | Courage marks, stars and Leadership Index notes could carry it |

**Smallest build:**
- Add a `concern` kind to `FAMILY_REQUEST_KINDS` with the mandate's 9 categories. It lands in `behaviour_logs` (source `guardian`). Harm categories go to `sg_case_open`.
- Extend the status to `reported → assessed → intervening → monitoring → evaluated → closed`, with a notes table on the `safeguarding_notes` pattern.
- Link each intervention to a `mentor_goals` row.

---

## 6. Parent accountability checklist (17 items)

The family portal is real, but nothing models the parent's own commitments or their cadence.

| Cadence | Item | Status | Nearest thing |
|---|---|---|---|
| Term | Obtain curriculum | ❌ | — |
| Term | Provide textbooks | ❌ | — |
| Term | Set a home timetable | 🟡 | Child's personal timetable; **parent can't see it** |
| Term | Reward excellence and integrity | 🟡 | Mentor "cheer"; sign growth plan |
| Daily | Prepare for tomorrow | ❌ | — |
| Daily | Monitor revision | 🟡 | Anchor day confirmation |
| Daily | Ensure chores | ❌ | Anchor suggestion only |
| Daily | Encourage reading | ❌ | — |
| Daily | Spiritual development | ❌ | — |
| Daily | Sleep and recreation | 🟡 | Child's weekly sleep self-report (bands too low, F10) |
| Daily | Monitor screen time | 🟡 | Child's "Controlled my phone" tick |
| 2× weekly | Engage reading partners | ❌ | — |
| Weekly | Run mastery assessments | ❌ | Lab mastery is invisible to families |
| Weekly | Review character development | 🟡 | Monday "week at NGG" email (`family.php:609`) |
| Monthly | Engage mentors and Centre Leads | 🟡 | Mentor: yes. Centre Lead: no channel. |
| Quarterly | Review academic and character reports | 🟡 | Monthly and termly reports exist (`parent-reports.php`); not formation-shaped (§8) |
| As required | Report persistent concerns | ❌ | §5 |

**Build:** a `guardian_tasks` table plus `family.tasks` / `family.task.done` ops in `family-portal.php`. Seed the 17 items with their cadence. Generate due rows from the existing `family_reminders_run` cron. Show a "This week" card on the family Today screen.

Put the daily items on the **existing** Anchor day grid (`circle.php` `anchor_confirm`), so parents tick revision, chores, reading, sleep and screen time without learning a second screen.

---

## 7. Alignment with the national (NERDC) curriculum

**The plan for this section — keeping members ahead of school, the NERDC → Lab map, and the Maths Lab band gate that blocks it — is `docs/curriculum/NGG-AHEAD-OF-SCHOOL.md`.** Full research, with sources: `docs/curriculum/research/nerdc-2025.md`. Directive-by-directive mapping of the mandate to NERDC topics: `docs/curriculum/research/nggc-mandate-nerdc-crosswalk.md`.

**What the research found:**
1. **Nigeria is mid-transition.** The 2025 revised BEC and SSEC phase in one class a year. 2025/26: P1, P4, JSS1, SS1. 2026/27: adds P2, P5, JSS2, SS2. WASSCE and BECE examine the old curriculum until **2028**. A forum report says Lagos may be one phase behind **[unverified]**. Children at the same centre may therefore be on different curriculum versions.
2. **NERDC documents carry no term or week breakdown.** They go class → theme → topic → performance objectives. Week placement comes from a scheme of work published by the state, the FCT-ERC, a publisher or the school. So **D1 ("obtain the scheme of work") is the only practical source for D2 and the mastery triggers.** The platform should take the school's scheme from the parent, not guess it.
3. **The 2025 curriculum already teaches the mandate's integrity themes.** JSS Social and Citizenship Studies has "Illegal Means of Acquiring Money" (bribery), exam malpractice, and the focal competence *"Returning lost items or being transparent in group tasks."* SSS Citizenship and Heritage Studies has "accountability and transparency in leadership" and academic integrity. This lets NGGC reinforce what school teaches that week.
4. **The documents are © FME/NERDC.** Store topic titles and IDs, and link to the LMIS PDFs. Do not republish objective tables without written permission.

**What the platform has today:**

| Lab | Organised by | Class labels |
|---|---|---|
| Maths | 20 stages × 10 competencies (MC-001…MC-200), from the owner's own ladder (`mathslab-map.php:1-17`) | Bands: Primary / JSS / SSS / Further Maths (`:280-293`) |
| English | Map (`englishlab-map.php:139-153`) states "No exam body is named anywhere in this Lab" (`:26`) | JSS 1–2 … SS 3 |
| Physics | Map (`physicslab-map.php:142-153`) | JSS Basic Science … SS 3 |

- Drills accept a **free-text** school topic and an exam choice (`study-drill.php:258-265`).
- **"NERDC" appears once in the repository**, in a prompt file (`docs/curriculum/CODEX-PROMPT-tech-v2.md:103`).
- **No table relates a child's class, term and week to any topic.**

**Bridge (reuses existing parts):**

| New piece | What it does | Reuses |
|---|---|---|
| `curriculum_topics` | version (BEC-2014 / BEC-2025 / SSEC-2025) × class × subject × topic × order, titles and IDs only | — |
| `school_schemes` + `scheme_weeks` | uploaded or entered by the parent at term start (D1); keyed on the existing term keys | `results_terms()` (`school-results.php:57-87`); the AI-from-photo reader already used for report cards |
| `topic_crosswalk` | curriculum topic ↔ Lab competency id (MC-, EL-, PH-) | Lab maps |
| "Tomorrow at school" card | encounter 1, using the Lab quick check as the preview; stores a pre-score as the 40% baseline | Lab quick check |
| Encounter scheduler | +0 recall · +1 drill · +3 mixed review · +7 explain-back · +14 mastery check | `mlab_state.nextReview`, `study-drill`, `labs-explain` |
| Integrity tags | link SCS / CHS integrity topics to the values model (§8) and to the Saturday formation theme for that week | — |

**Start narrow.** Mathematics and English for JSS1–JSS2 cover most current members and are the best-mapped Labs. Then add Basic/Intermediate Science, then Social and Citizenship Studies (for the values link).

---

## 8. Values and the quarterly formation report

**Values.** None of the mandate's seven values exist in code by name. `formation.jsx:96-99` lists a *different* set as display text: Integrity, Discipline, Responsibility, Accountability, Courage, Self-control, Diligence, Respect, Identity, Community consciousness. What is actually measured is the Leadership Index (`mentor-portal.php:30-41`), Saturday evaluation criteria (`:60-69`), courage marks and mentor-review keys.

| Mandate value | Closest measured thing | Match |
|---|---|---|
| Accountability | LI "Accountability" | ≈ |
| Responsibility | review key, courage rung 4 | ≈ |
| Diligence | Goal 02 label, not measured | weak |
| Communal Spirit | LI Service, community module | partial |
| Individuation | LI Critical Thinking / Initiative | loose |
| Faith | — | none |
| Cultural Appreciation | — | none |

**Decision needed:** the platform now carries two value vocabularies (the 2040 brief and this mandate). Pick one canonical list, add it as `NGGC_VALUES` in `formation.jsx` and `formation.php` (the existing parity test keeps them in step), and tag LI skills, courage prompts and journal prompts to it, so evidence accumulates per value.

**Quarterly report.** `parent-reports.php` issues **monthly** and **per-session (term)** reports, plus Summer edition reports. There is no quarterly report. Their sections are Attendance, Learning (club), Conduct (sanctions), Fees, and Mentor comments (but see F2), each mapped to the mandate's domains below:

| Mandate domain | Source that already exists | Status |
|---|---|---|
| Academics | club lessons and exams + `results_subjects` (school) + Lab mastery | 🟡, school results and Labs not in the report |
| Character | LI, evaluations, courage marks, value evidence | 🟡, only sanctions and an LI number today |
| Responsibility | mentor-review key, duties, chores log (new) | ❌ |
| Emotional intelligence | `member_checkins` trend, as an aggregate only (wellbeing stays private) | ❌ |
| Creativity | projects, learn-engine portfolio | ❌ |
| Spiritual / moral | value evidence, reflection log (new) | ❌ |
| Community | attendance, community module, service | ❌ |

**Build:** NGG sessions already run on a roughly termly rhythm, so add a `formation` section to the **session** report rather than a new quarterly kind. Gate release on mentor or Centre Lead approval, which also fixes F2.

---

## 9. v1 → v2 reconciliation

v1 audited `d2676e1` (May 2026). This is what became of each v1 finding on the current branch:

| v1 | Finding | Now |
|---|---|---|
| I-1 | Member reads another member's journal | **Fixed.** The route is scoped to the session (`api/member/journal.php:16-23`). The domain function still permits it if called directly (`anchor.php:207`), but no route does that. |
| I-2 | Join form fakes success | **Fixed.** Submits via `public.apply` (`page-apply.jsx:464-486`). |
| I-3 | "Weekly digest" claim, not built | **Fixed.** A Monday family email exists; copy rewritten (`parents-v2-app.jsx`). |
| I-4 | "Anonymous reporting" claim, not built | **Copy fixed.** The child self-report exists; anonymity does not (F8). |
| I-5 | Any mentor verifies any mission | **Changed but still loose** (F6). |
| I-6 | XP without proof | **Still open** (F6). |
| I-7 | Hard-coded testimonials | **Fixed.** Consented, staff-published only (`testimonials.php:12-40`). |
| v1 §3 | "No parent account", "no mentor portal", "no reporting", "no centre lead" | **Wrong for the current code.** See §3–§6. |

---

## 10. Roadmap

Each phase reuses what exists. Sizes are rough.

| Phase | What | Size |
|---|---|---|
| **0. Stop contradicting the mandate** | F1–F6 fixes as listed in §2; F9 copy fixes | days |
| **1. Parent loop** | Parent concern request kind + six-step status (§5). Parent checklist plus Anchor-grid daily ticks (§6). Centre Lead name and request channel. Show the child's personal timetable to the family. | 1–2 weeks |
| **2. School bridge** | NERDC `curriculum_topics` (titles and IDs) for Maths and English JSS1–2. Scheme-of-work capture at term start. Crosswalk to MC- and EL- ids. "Tomorrow at school" card. | 2–3 weeks |
| **3. Seven encounters** | Scheduler on top of existing Lab review, drill and explain-back. Baseline pre-score. Parent's four prompts as a weekly card. Lab mastery in the family view. | 1–2 weeks |
| **4. Formation measurement** | Canonical values list + evidence tagging. Formation section in the session report with approval. Chores log and reflection slot (after the D12 policy decision). | 2 weeks |

**Owner decisions that block Phases 1 and 4:**
1. The D12 faith stance vs the "Neither" FAQ (faith-inclusive options?).
2. Repair-based consequences replacing jumps and fines (F1).
3. Which values list is canonical.
4. Whether ages 6–9 are served.
5. Confirm the Lagos curriculum phase with the state ministry.

**Organisational standard:** each new capability, especially the concern workflow (§5), needs a runbook, a named owner, and an unassisted run by someone other than its builder before launch (the Five Operating Tests).
