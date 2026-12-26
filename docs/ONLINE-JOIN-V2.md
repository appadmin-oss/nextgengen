# Online members, reworked: apply, checked in seconds, pay, in (25 Dec 2026)

Status: **decided 25 Dec 2026** (§7). Built: §2–§5 (domain/online-join.php, migration 261, the form, /policies). Not yet: §6's form fixes, and a held-reasons column on the staff screen (the reason is on the application record and in the staff alert). Builds on docs/ONLINE-MEMBERS-PLAN.md (prices, grace,
live classes), which stays true.

## 1. What is wrong today

| Today | Effect |
|---|---|
| Every online application waits for a person to press Accept; the family is told "we review every application by hand and write back within a week" | A family abroad who is ready to pay at 9 pm waits days; some never come back |
| Payment is only possible after acceptance, by a link in an email (`/pay/<token>` needs a member row) | Two visits, one email that can go to spam, and the drop-off between them |
| Online applicants see the **centre** agreements: "Saturday sessions at a centre", "wear the ID card", "nothing is paid when you apply… membership fee… Saturdays left" | The terms they sign describe a membership they are not buying; nothing on monthly prepayment, refunds, cancelling, live video, recordings or online contact |
| `mou_start` refuses online members ("they have their own terms") — and no such terms exist (ENTRY-STEPS.md) | An online member has signed nothing specific to online |
| The mentor is paired by a separate staff step | "$10 comes with a mentor", but the member may have none |
| The child can fill and submit the whole form; the parent's email is typed, never confirmed | For a member nobody ever meets in person, nobody has proved a parent agreed |
| Typos at source: a wrong email or phone is only found when mail bounces | The family never hears back and thinks NGG ignored them |

## 2. The new flow

```
Start ─► About the child ─► Parent ─► Course ─► Photo ─► Online terms ─► Review
                              │ code to parent's email/phone (verifies it, and is the parent's signature)
                                                                          │
                                                         Submit ─► automatic check (seconds)
                                                                          │
                                ┌─────────────── clear ───────────────────┴──── needs a person ──┐
                                ▼                                                                  ▼
                   "Accepted. Pay ₦13,000 to start"                          "We're checking one thing" (named)
                   member made, invoice made, Paystack opens                 staff queue, answer within 24 h
                                │ paid                                                             │
                                ▼                                                                  ▼
                   mentor paired automatically, portal sign-in,              accept → the same pay screen
                   first live class booked, welcome email
                                │ not paid in 7 days
                                ▼
                   member closed quietly, application kept, one reminder on day 2 and day 6
```

A centre (scholarship) application is unchanged: a person still reviews it, because a place at a centre is
limited and given, not bought.

## 3. The automatic check

Three layers, in order. A layer can only **hold** an application for a person; nothing is refused without a
person unless it is already refused today (age, consents, photo quality).

1. **The rules already in `public_apply`** (age 10–17, consents, photo quality, edit code, 24 h duplicate,
   online offered). Unchanged.
2. **New rules, no AI, always available:**
   - Parent contact **verified** by a 6-digit code (email, or phone where SMS is set up). Required for online.
   - The parent's email and phone are not the child's own.
   - Not a second online membership for the same child (name + date of birth + parent email, any status).
   - The same parent phone or email on more than 4 children in 30 days → hold (a school or a scam).
   - Name looks like a name: letters, at least two characters each part, not a word list ("test", "asdf",
     "admin"), not all one letter → else hold.
   - Promo code: a real, live code or nothing (today only the format is checked).
   - Photo: one face, not a cartoon or a screenshot (the face check that already runs in the browser, with its
     result sent and checked again).
3. **AI, when it is available** (`ai_enabled('screen')`, three-slot limit from outbound.php): reads the vision
   statement and the free-text answers for harm, an adult writing as a child, or contact details for strangers,
   and returns `clear | hold(reason)`. **When AI is off, busy or fails, the decision is the rules' alone** — the
   string backup the owner asked for. The child's text is sent without the name, email, phone or photo.

Every decision is recorded with its reasons (`applications.review`), shown on the staff screen, and any
held application says to the family *what* is being checked, never "rejected".

Target: 9 in 10 online applications accepted in seconds. The hold rate is on the Online screen, so a rule that
holds too many is visible.

## 4. Paying at once

- On "clear", the server makes the member (as `app_convert` does today, acting as the system) and the first
  invoice, and the page shows **Pay ₦13,000 now** (with the family's own currency beside it, fx.php). Paystack
  opens; on success the member is confirmed, the mentor is paired (`admin_online_mentor_pair` auto, least
  loaded), the first live class is booked and the welcome email goes (through the queue).
- **Not paid**: the page and one email say the place is held for 7 days. Reminders on day 2 and day 6. On day 7
  the member is closed (`status` `lapsed_unpaid`), the application kept, nothing charged, nothing owed.
- A held application that a person accepts gets the same pay screen by email and on "Check your status".
- Refund if a person later finds the application should not have been accepted: automatic, full.

## 5. Online terms (a separate agreement, version 2026.12-online)

Drafted plainly; **needs a lawyer's read before it goes live** (NDPA 2023 for children's data; consumer terms
for a subscription sold abroad).

1. **What the membership is** — a named mentor with a monthly 1:1, the live Saturday class for each course, an
   instructor who marks work, Labs, Learn, journal, Community, a digital card, a monthly report to the family.
2. **Paying** — monthly, in advance, on the 1st; the first month in full on joining (not pro-rated); each
   course ₦6,500 a month on top; amounts in naira, other currencies shown for guidance only.
3. **Late payment** — 48 hours' grace; then live classes and the session pause; nothing else; open again the
   moment it is paid.
4. **Cancelling** — any time, from the family page; it takes effect at the end of the paid month; no further
   charge.
5. **Refunds** — the first payment in full within 7 days if no live class was attended; otherwise months are
   not refunded part-way.
6. **Live classes and video** — first names only on screen; cameras optional; no recording by members;
   NGG records a class only for its members to re-watch, keeps it 30 days, never publishes it. Separate tick.
7. **Staying safe online** — every contact on the NGG platform; no private messages, social media, phone or
   in-person meeting with a mentor or instructor; a parent can read every mentor conversation; the Help button
   reaches a safeguarding lead; mentors and instructors are vetted and trained.
8. **Your child's data** — what is kept, why, where, for how long, who sees it, the parent's rights to see,
   correct and delete it; AI is used to check applications and help learning, without names.
9. **Conduct online** — the club rules, adapted: on time, camera-on not required, kind in chat, own work.
10. **Contact** — one address and the safeguarding lead.

The parent's code (§2) is the parent's signature on these terms: the consent ledger records the parent's
verified contact, the version and the time, not a tick a child could press.

## 6. Fixing mistakes at the source (Mam Centre's notes, the parts that touch joining)

- **Case**: names, school, address and LGA are tidied as typed (Title Case, "JSS 1", no ALL CAPS), not later.
- **Email and phone**: the code in §2 proves them; the "did you mean gmail.com?" fix stays.
- **Courses**: one course to start, chosen from **three suggested for this child** (age, class, what they said
  they enjoy), with "see all" behind them. More can be added from the portal later; each is ₦6,500 a month, so
  starting with one is also cheaper.
- **The vision**: the question changes with age — 10–12: "What do you want to be good at, and why?" with
  starters; 13–17: today's question. The minimum length drops to 25 characters for 10–12.

**Done 26 Dec 2026.** As built:
- School names, addresses and class arms are tidied when the person leaves the box, and again on the server
  (`apfPlace` / `club_tidy_place`). Lower case and SHOUTING become Title Case. An acronym typed in an ordinary
  sentence stays as typed. In text typed all in capitals, only a short word with no vowel stays in capitals:
  "12 OLA STREET" becomes "12 Ola Street", and CMS stays CMS.
- The Interests step asks for hobbies first. The course question then shows three suggestions from those
  hobbies and the child's age (`apfSuggest`; office courses are left out at 10 to 12), with "See all" and a
  search behind them.
- The vision question depends on age: 10 to 12-year-olds are asked "What do you want to be good at, and why?"
  and need 25 characters. From 13 the question is the old one, with 40 characters. The server applies the
  same minimum (`club_vision_min`).
- Less clutter: the join page has a one-line footer, the promo code waits behind "Someone gave me a code",
  the currency menu shows only for NGG Online, and the numbered section headings are gone.

## 7. Owner decisions, 25 Dec 2026

1. **Accept automatically, then pay.** No money is taken before the check is clear.
2. **Parent proof by a code to the parent's email.**
3. **Unpaid places close after 7 days** (default; a setting).
4. **Refunds:** the first payment in full within 7 days if no live class was attended; otherwise months are not
   refunded part-way.
5. **AI screening of the vision statement, anonymised:** yes. The rules decide alone when AI is off or busy.

## 8. Build order (after §7)

1. Online terms text + version + the parent code (consent ledger records the parent).
2. The rules layer + `applications.review` + the staff screen's reasons and hold queue.
3. Auto-accept + pay now + 7-day close + mentor auto-pair on payment.
4. AI layer behind `ai_enabled('screen')`.
5. Form fixes (§6).

Each with tests in api/tests/run.php and tests/club-apply.test.js; the sandbox outage test runs again.
