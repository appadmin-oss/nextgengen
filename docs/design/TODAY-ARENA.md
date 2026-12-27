# The member's Today, chosen in an arena (27 Dec 2026)

The owner asked for the portals to be rebuilt on what the best teams do (the sources are in
`PORTAL-RESEARCH-2.md`), using the arena method: several designs built apart, scored, one picked as the base, the
best of the others grafted in. This is the record of that for `memToday()` in `src/modules/member/mem-portal.jsx`.

## The task and the rubric

One redesign of Today for members aged 10–17 on budget Android phones, from the NGG UI kit only, from data the portal
already loads (no new endpoints). Scored on:

1. the one next step comes first, with exactly one filled button on the screen;
2. few blocks, and nothing lost (every block that leaves Today has a real tab);
3. correct: real kit props, real data fields;
4. streaks and goals without guilt; progress shown as what is done;
5. honest loading, empty and error states;
6. phone-first at 390px, plain words.

## The candidates

| | Lean | Judge's score (of 30) |
|---|---|---|
| C1 | Coach-first: one "Now" card that changes with the clock and the week, then at most three rows | **28** |
| C2 | The week as a path (study hours, mission, Saturday as the finish line) | 21 |
| C3 | One ranked checklist, the top item opened | 24 |

A separate read-only judge scored them; reading all three end to end gave the same order. C2 had the best
goal-gradient but up to five blocks and two filled buttons when a record was asked for. C3 had the best loading rule
but read a chat field that does not exist (`read`), which would have shown every message ever received as new.

## The base: C1, and why

The fewest blocks (a card and three rows), the only design that reads the clock (before 2pm the plan, from 2pm the
study hour, Thursday and Friday the mission, Saturday morning the club, after 9pm rest), one kit primary, and nothing
invented.

## Grafts

- **From C3:** the card waits on the study hour only if the hour could still outrank what is ready (it scores up to
  95), so a safety answer, a record due or Saturday morning is never held behind an unrelated request. The record form
  opens in a `UiSheet` behind a kit "Finish my record" button, so the card never carries a second filled button.
- **From C2:** the week's near goal in the lead ("3 of 6 done this week": study hours done or excused of those owed,
  plus the mission once sent); a missed hour said once, kindly ("Today's hour has closed. The next one still counts.");
  the study hour re-read after a minute, keeping the last answer on screen, so an hour just finished shows as done.

## Fixes to the base

- An unpicked check-in answered from the card now stays to say thank you (`wbDoneText`), instead of vanishing.
- The celebration (a birthday, a year with NGG) is a moment, not a task: a notice above the card that the member puts
  away (no filled button), not lost; the lead keeps the tenure.
- "Days written this week" counts from Monday in local time, not UTC.
- The day's reflection is always one tap from Today (the owner's decision of 1 Dec 2026): the card's button when
  nothing else is waiting, otherwise the link on "Also today" (which replaced "See my week", already the Week view).
- Never ranked off the screen: the weekly check-in (it has no tab) and today's study hour (the daily habit). Each takes
  the last ranked row when it is not already the card or a row.

## What left Today, and where it is

| Was on Today | Now |
|---|---|
| Study hour card | The Now card from 2pm (or a row); School → Study hour |
| Getting started (five rows) | The next step as the card or a row, with "n of 5 done" |
| To do | Ranked with everything else; the top three show |
| This week's mission | The card on Thursday and Friday, a row otherwise; Club → Saturday |
| Weekly check-in | A row that brings it into the card; the follow-up after "struggling" always first |
| Study promises | A row while some are open; ticked in School → Report |
| Account notice | A quiet row, "for your parent or guardian"; Me → Money |
| Mentor card | Only when the mentor wrote last; Club → Mentor |
| This Saturday | The card on Saturday morning, a row the evening before; Club → Saturday |
| Streak and level | Me → Progress. Today shows no streak number |

## Verification

`tests/member-portal.test.js` pins the shape (one card first, its one filled button inside it, at most three rows),
the mission being reachable, the celebration put away, the check-in answered from the card;
`tests/portal-account.test.js` the getting-started count; `tests/a11y.test.js` the page under axe.
