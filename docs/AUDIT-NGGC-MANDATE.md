# Audit: NextGen platform vs. the NGGC mandate

**Source compared:** "Raising the Incorruptible Child: the NGGC mandate" (Afrovanguard Diary, 12 Dec 2026)
**Repo state audited:** branch `afv/zen-cerf-n0zf44` @ `d2676e1`
**Date:** 21 Dec 2026

---

## 1. Summary

The blog describes a programme for **parents**. It is about formation at home: academic routines, chores, behaviour, faith, reading partners, mastery, and a quarterly report on the whole child.

The repo is a platform for **teens**. It covers club activity: Anchor 12 missions, XP, badges, streaks, events, a journal, mentors, and a blog. It is well built for that job. But it has **almost none of the formation, accountability and reporting machinery** the mandate commits to.

| Area | Blog commitments | Built | Partial | Missing |
|---|---|---|---|---|
| Academic directives (D1–D7) | 7 | 0 | 1 (D7) | 6 |
| Character directives (D8–D11) | 4 | 0 | 0 | 4 |
| Spiritual / community (D12–D13) | 2 | 0 | 1 (D13) | 1 |
| Seven-Encounter Mastery System | 7 encounters + 4 targets | 0 | 0 | all |
| Six-step behavioural reporting | 6 steps | 0 | 0 | all |
| Daily formation timetable | 10 blocks | 0 | 0 | all |
| Parent accountability checklist | 17 items | 0 | 1 | 16 |
| Seven values measurement | 7 | 0 | 1 (Cultural) | 6 |
| Quarterly child formation report | 7 domains | 0 | 3 (weak signals) | 4 |
| Roles: parent, mentor, Centre Lead | 3 | 0 | 1 (mentor) | 2 |

**Most important finding:** before building anything new, fix the places where **the live site says something the code does not do** (section 2). A programme that is named after *incorruptibility* cannot ship claims it has not built.

---

## 2. Integrity and safeguarding issues. Fix these first.

These are not missing features. In each case the current code or copy conflicts with the mandate's own values.

| # | Issue | Evidence | Why it matters |
|---|---|---|---|
| **I-1** | **A logged-in member can read another child's journal.** `GET /api/member/journal.php?memberId=<anyone>` returns that member's non-private entries (mood + reflection). The code comment says this is for "mentors of assigned mentees", but the check is `isOwn \|\| isAdmin \|\| !r.private`. Nothing checks for a mentor or an assignment. | `api/member/journal.php:8`, `apps-script/Anchor.gs:192-199` | This exposes children's data (an IDOR: one user reaching another user's records by changing an ID). It breaks the blog's rule that records are "confidential and limited to authorised staff". |
| **I-2** | **The Join form says "Application received", but sends nothing.** Step 3 → 4 only changes local state. No API call exists. The child's and parent's details are discarded. | `page-other.jsx:280-425` | Families are told something that is false. This is the same pattern as the "fake-fix newsletter" removed in `d2676e1`. |
| **I-3** | **The Parents page claims a "Weekly digest sent to parents". No digest exists.** There is no digest code in Apps Script, PHP or triggers. `parentEmail` is stored but never used. | `page-other.jsx:132`, `data.js:151`, `photos.js:147`; `grep -ri digest` matches nothing in the backend | This is a safeguarding promise made to parents that the system does not keep. |
| **I-4** | **The site claims "Anonymous reporting". No reporting channel exists.** | `page-other.jsx:151`, `photos.js:147` | The blog (D11) says this channel is *planned* ("shall work towards"). The site presents it as live. |
| **I-5** | **Any mentor can verify any member's mission, including a mentor whose background check is still pending.** Verification only checks that the verifier's email is in `Mentors`. It does not check `status = active` or a `MentorAssignments` link. | `apps-script/Anchor.gs:120-121` | This contradicts the "background checks, two-mentor minimum" claim. An unvetted adult can affect a child's record. |
| **I-6** | **Missions with `proof = none` are auto-verified and award XP with no evidence.** | `apps-script/Anchor.gs:75,85` | This conflicts with D7, "never reward in ways that tempt dishonesty". It is low severity, but it goes against the mandate's message. |
| **I-7** | **Hard-coded testimonials and member cards appear as if they are real.** | `data.js:91,134-140` | The blog sets a "live truer" standard. Label these as illustrative, or replace them with consented, real content. |

**Recommendation:** fix I-1 and I-5 in code now. They are small, contained changes. Then remove or soften the claims behind I-2, I-3 and I-4 until the features exist.

---

## 3. Gap matrix: blog → repo

Legend: ✅ built · 🟡 partial · ❌ missing

### 3.1 Academic directives

| Directive | Repo status | What exists | Gap / what to build |
|---|---|---|---|
| D1 Get the curriculum early | ❌ | `Members.school` (free text) only | `Curriculum` tab: member × term × subject × scheme-of-work URL × textbooks-obtained flag. Parent confirms at term start. |
| D2 Read ahead, prepare questions | ❌ | — | This is Encounter 1 of the Mastery System (see 3.5). |
| D3 Early completion of assignments | ❌ | — | `Assignments` log: subject, due date, completed time, accuracy self-rating. |
| D4 No emergency reading | ❌ | `MemberStats.streak` counts *any* activity | A study streak, separate from the mission streak. Alert when study stops for more than N days during term. |
| D5 Daily reading routine / timetable | ❌ | Club `Sessions` calendar only | A home timetable template (section 3.6). Daily parent tick-off. |
| D6 Reading partners / circles | ❌ | `MentorAssignments` shows a usable many-to-many pattern | `ReadingCircles` and `ReadingCircleMembers` tabs. Twice-weekly check-in (matches checklist item). |
| D7 Reward with integrity | 🟡 | XP, levels, badges, streaks, leaderboard | Rewards cover club missions, not academics or integrity. Add improvement- and diligence-based badges and an **integrity** badge. Remove XP for unevidenced proof (I-6). Consider hiding the public leaderboard rank for under-13s. |

### 3.2 Character directives

| Directive | Repo status | What exists | Gap |
|---|---|---|---|
| D8 Domestic responsibilities | ❌ | Mission `type: Serve`, theme "Responsibility" (club-side only) | Parent-confirmed chores log. "Persistent refusal" should feed the concern workflow (3.4). |
| D9 No intimidation / violence | ❌ | — | A concern category in 3.4, with the blog's distinction between misconduct and developmental difficulty. |
| D10 Law of consequences | ❌ | — | An `Interventions` record: proportionate, supervised, age-appropriate, aimed at repair. Linked to a concern. Fitness is logged as exercise, never as punishment. |
| D11 Confidential digital reporting | ❌ (claimed live, I-4) | `AuditLog` and admin 2FA give a good base for restricted access | See 3.4. |

### 3.3 Spiritual and community

| Directive | Repo status | What exists | Gap |
|---|---|---|---|
| D12 Relationship with God / moral reflection | ❌ | Mission `type: Reflect`; `Journal` | A daily 10–15 min reflection slot in the timetable. Optional faith-neutral prompts, so non-religious families are included. |
| D13 Communal parenting (mentors, responsible adults) | 🟡 | `Mentors`, `MentorAssignments`, `maxMentees`, `checkedAt` | No mentor login or portal: mentors are recognised only by email matching. No **Centre Lead** role. No parent ↔ mentor contact. Nothing supports the "monthly engage mentors and Centre Leads" checklist item. |

### 3.4 Six-step behavioural reporting (Report → Assess → Intervene → Monitor → Evaluate → Reinforce): ❌ entirely missing

Minimum build:
- **`Concerns` tab.** Columns: `concernId`, `memberId`, `reportedBy` (parent / mentor / child-self / anonymous), `category`, `description`, `severity`, `status` (`reported` → `assessed` → `intervening` → `monitoring` → `evaluated` → `closed`), `assignedTo`, timestamps.
- **Categories** come straight from the blog: dishonesty/stealing/manipulation, chore refusal, verbal abuse/intimidation/bullying, aggression/destruction, academic negligence, exam malpractice, inappropriate device use, anger management, emotional distress.
- **A separate `safeguarding_lead` role.** This data must **not** be visible to ordinary `admin`. Every read is logged to `AuditLog`.
- **A child-facing "tell someone safely" route.** The blog says this is required: "children also get a safe way to report mistreatment". This route must reach someone *other than* the parent.
- An explicit retention and deletion policy, because these are sensitive records about minors (NDPA 2023).

### 3.5 Seven-Encounter Mastery System: ❌ entirely missing

Nothing in the repo models learning topics or spaced practice. Proposed build:
- **`MasteryTopics` tab**: member, subject, topic, date taught.
- **`MasteryEncounters` tab**: topic × encounter number (1–7) × due date × done date × score.
- **Reminders** from `Trigger_hourly`, due at **class day, +2 h, +24 h, +3 d, +7 d, +14 d**. These use the existing `Notifications` tab.
- **A mastery % per topic** tracked against the blog's 40 / 80 / 85 / 100 targets. Label the targets "proposed", as the blog does.
- **Parent prompt cards** with the blog's four questions, e.g. "Can you explain it without the book?"

### 3.6 Daily formation timetable: ❌ missing

Make a configurable template from the blog's 10 blocks: rest 60–90 min, chores 15–30 min, revision 20 min, assignments 30–45 min, next-day prep 20 min, reading 20 min, exercise 30 min, reflection 10–15 min, family 20–30 min, and sleep by age (9–12 h for ages 6–12, 8–10 h for ages 13–18). Store a daily check-off per child.

### 3.7 Parent accountability checklist (17 items): ❌ structural gap

**There is no parent account.** A parent exists only as `parentName/Email/Phone` columns on a member row. Auth only signs in members. Every checklist item needs a parent to log in and act:
- Add `Parents` and `ParentChildren` tabs. One parent can have many children. Use the same magic-link / one-time-code login with a `parent` role.
- Build a parent dashboard that shows the checklist by cadence (term / daily / twice-weekly / weekly / monthly / quarterly / as required), with completion state.

The only partial item is "Review academic and character reports quarterly". Club `Sessions` are already quarterly (TONI / MEDI / SUMMER / DOMI), so the reporting rhythm exists. The report itself does not.

### 3.8 Seven Afrovanguard values: ❌ not modelled (🟡 Cultural only)

The values Individuation, Faith, Diligence, Accountability, Responsibility, Cultural Appreciation and Communal Spirit appear **nowhere** in code. "African Intelligence" / "Cultural Ambassador" themes partly cover Cultural Appreciation.
- Add a `ValueObservations` tab: member × value × observer (parent / mentor / Centre Lead) × evidence × rating × date.
- Tag each `AnchorMissions` row with the value(s) it builds. Mission completions then become evidence automatically.

### 3.9 Quarterly child formation report: ❌ missing

| Report domain (blog) | Existing signal | Status |
|---|---|---|
| Academics | none | ❌ |
| Character | none | ❌ |
| Responsibility | Mission theme "Responsibility" completions | 🟡 weak |
| Emotional intelligence | `Journal.mood` | 🟡 weak |
| Creativity | Mission type `Make`, track | 🟡 weak |
| Spiritual / moral growth | none | ❌ |
| Community participation | `EventRSVPs.attendedAt`, `Serve` missions | 🟡 weak |

Build: a per-session report generator in Apps Script. It reads the new tabs above, produces a PDF or page per child, and a Centre Lead approves it before it reaches the parent dashboard.

### 3.10 Programme framing and reach

| Item | Blog | Repo | Gap |
|---|---|---|---|
| Name | "Next Generation Genius **Club** (NGGC)" | "Next Generation Genius" / "NGG" | Minor: align the naming. |
| Age range | 6–18 (sleep table) | 10–17 (`page-other.jsx:338`, `page-home.jsx:55`); schema says "one row per teen" | Decide policy. Under-10s need a parent-operated experience. |
| Mission line | "One million incorruptible leaders by 2040" | Not on site | Add to home / about. |
| Partner, Donate, Mentor calls to action | On afrovanguard.org.ng nav | Only Volunteers + Join | Add Partner / Donate, or link out. |
| Teachers | Not defined in blog | Not in repo | A gap in both. Worth defining (school liaison for D1/D3). |
| CACENTREs | Mentioned in closing vision | Not in repo | Clarify how they relate to the Egbeda / Ayobo centres. |

---

## 4. Suggested roadmap

**Phase 0: integrity (days).** Fix I-1 (journal access check: own / admin / *assigned active* mentor only). Fix I-5 (require `Mentors.status = active` and an active assignment). Fix I-6. Remove or soften the digest, anonymous-reporting and fake-submit copy, or make Join POST to a real `Applications` tab.

**Phase 1: parent foundation.** Add the parent role and login, the `Parents` / `ParentChildren` tabs and a parent dashboard. Ship a real weekly digest, which makes the existing claim true.

**Phase 2: confidential reporting.** Add `Concerns`, the 6-step workflow, the `safeguarding_lead` role, the child self-report route and audit logging. This delivers D8–D11.

**Phase 3: formation tools.** Add the timetable template, chores log, reading circles and the Mastery System with spaced reminders. This delivers D1–D7, D12 and the parent checklist.

**Phase 4: measurement.** Add value observations, mission-to-value tagging and the quarterly formation report with Centre Lead sign-off.

**Note on organisational standard.** Under the Five Operating Tests, each new capability needs a written runbook, a named owner, and an unassisted run by someone who did not build it. The reporting workflow (Phase 2) needs this most, because it handles sensitive data about minors.

---

## 5. What is already strong (reuse it)

- The Sheet-as-database contract (`docs/SCHEMAS.md`) makes adding tabs cheap and auditable.
- Signed PHP ↔ Apps Script calls, CSRF, rate limiting, admin TOTP 2FA, and `AuditLog`. These are a good base for a confidential reporting channel.
- `MentorAssignments`, `Notifications`, `Trigger_hourly` and per-session `Sessions` cover most of the infrastructure that mastery reminders and quarterly reports need.
- `Journal` with a `private` flag, once I-1 is fixed, is a natural home for reflection (D12) and an emotional-intelligence signal.
