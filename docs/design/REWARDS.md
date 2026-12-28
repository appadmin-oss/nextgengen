# NGG Rewards — one XP, achievements, leagues, quests and gifts

Status: **decided, 28 Dec 2026** (owner's answers in §9). Phase 1 building. Owner: "NGG needs to have achievement badges. Make
the NGG portal like Duolingo + Google + Apple designers would. Research. Adopt the gift and prize/award motivation of
Duolingo." Then: "Add a leaderboard, rep people's name with just their ID or a short name."

## 1. What exists today, and why a fifth system is the wrong answer

The portal already runs **four XP and streak systems that do not know about each other**:

| System | Where | XP | Level | Streak |
|---|---|---|---|---|
| Portal missions | `member_stats`, `recompute_member_stats()` (util.php) | per verified mission | xp/250 + 1 | days with a verified mission |
| Journal momentum | `momentum.php` (derived) | 60 per reflection day | Seedling … Vanguard | reflection days |
| Maths Lab and the Labs | `mlab_profile`, `mathslab.php` | practice, capped 60/day; chests +25 | Apprentice … Grandmaster | with freezes (1 per 7 days, max 2) |
| Learn engine | `learn_days`, `learn-engine.php` | per step; goal 40/day | — | Sundays never break it |

Plus derived achievements (`achievements.php`: attendance, lessons, streak ladders, typing badges), staff awards
(`awards`), instructors' stars (`member_stars`), six `MEMBER_BADGES`, Maths Lab's six badges, seventeen typing
badges, and six leaderboards with three different naming rules. The member's tally card shows the missions level
and the momentum level side by side: two different numbers called "level".

Duolingo works because it is **one** economy: every lesson, in every course, earns the same XP, and everything —
the streak, the daily goal, the league, the quests, the achievements — reads that one number. So the plan is not
"add Duolingo's features"; it is **one XP ledger that every existing source writes to**, with the Duolingo layer on
top, and the old level numbers retired from the screens.

## 2. What we take from Duolingo, and what we don't (research)

| Duolingo | What it does | NGG |
|---|---|---|
| One XP across all courses | Every activity speaks the same currency | **Yes**: `xp_ledger`, one row per real piece of work (§3) |
| Streak with milestones (7, 30, 100, 365) and a phoenix celebration | The streak made "universal, celebratory, shareable" | **Yes**: one portal streak; milestones celebrated full-screen; a share card a parent can post |
| Streak freeze | A missed day does not end the streak | **Yes, earned not bought**: a *streak shield* comes from quests and chests; Sundays and approved absences never break a streak (the Learn engine's and achievements' rule) |
| Daily quests (3) + a chest for all three | A small, varied goal every day | **Yes** (§5) |
| Chests and gems | Variable reward; a currency for the shop | **Chests yes, gems no** in phase 1: a chest gives XP, a streak shield, or a badge frame. A currency with a shop is a second economy to balance and police; ask (§9) |
| Leagues: 30 learners, weekly, 10 tiers, top move up, bottom move down | Small, fresh competition every week | **Yes** (§6), with NGG's own league names and child-safe naming |
| Achievements with levels, on a "shelf"; personal records | Badges were "buried in the profile"; redesigned with characters, tiers, records | **Yes** (§4): tiered achievements with progress, a shelf on Me, personal records |
| Notifications that taunt ("Miller took your spot") | Loss aversion | **No**: children. One kind reminder a day at most, never naming another child |
| Hearts (mistakes cost lives) | Penalty for errors | **No**: slips are how practice works (docs/TYPING.md, the psychology) |
| Paid boosts, League Repair for gems | Monetisation | **No** |

Research on leaderboards for learning (Park & Kim 2021, PMC8097522): a single big board makes low-ranked learners
pile up failure; **small "micro" boards beside the macro one** give everyone a place they can win; and boards should
count more than test scores. K-12 reviews find gamification helps on average but not for every child, and that the
design decides it. So: small weekly leagues of similar pace, XP from **effort and progress** (not raw ability), a
personal-best board where you only compete with yourself, and an opt-out.

## 3. One XP (`xp_ledger`)

`xp_ledger (memberId, source, refKey UNIQUE, xp, day, at)` — one row per piece of real work, written by the domain
that owns the work, with a `refKey` that makes a double write impossible (`learn:attempt:123`, `typing:run:456`,
`mlab:session:789`, `hour:2026-12-28`, `attend:2026-12-28`). XP per source, set once in `REWARDS_XP`:

| Source | XP | Cap |
|---|---|---|
| A Learn step / attempt | the engine's own XP | engine's |
| A Lab practice / check / boss | the Lab's own XP | 60 a day (Lab's cap) |
| A typing lesson passed / a test | 10 / 15 | 60 a day |
| A study hour logged and checked | 20 | 1 a day |
| A mission verified | the mission's XP | — |
| A journal reflection | 15 | 1 a day |
| Present at the Club, on time | 20 | 1 a day |

Backfill: the first run copies each existing source's last 8 weeks so nobody starts at zero. The old per-system
levels stay in their own screens (the Lab's ranks are part of the Lab) but the portal shows **one level, one streak,
one XP**.

## 4. Achievements with levels (replacing the flat badge grid)

Duolingo's achievements page: a badge, a title, "Level 3", what it is for, and a progress bar to the next level.
Every achievement has **levels** (I to X), so a child always has a next step and the page is never a wall of
padlocks. Thirteen, each drawn once as an SVG medal (a shape per family, a glyph, the level's metal ring):

| Achievement | Levels at |
|---|---|
| On fire (streak) | 3, 7, 14, 30, 50, 100, 200, 365 days |
| Scholar (XP) | 100, 500, 1k, 2.5k, 5k, 10k, 25k |
| Present (Club days) | 10, 25, 50, 100, 200 |
| Early bird (on time in a row) | 4, 8, 12, 24 |
| Learner (lessons) | 5, 10, 25, 50, 100, 250 |
| Sharpshooter (perfect lessons/checks) | 1, 5, 10, 25, 50 |
| Mathematician (Lab topics mastered) | 1, 10, 25, 50, 100 |
| Typist (words a minute, tests or Real writing) | 20, 30, 40, 50, 60 |
| Champion (league finishes in the top 3) | 1, 3, 10, 25 |
| Climber (league promotions) | 1, 3, 5, 9 |
| Quester (quests done) | 10, 50, 100, 250, 500 |
| Reflector (journal days) | 5, 15, 30, 60, 100 |
| Ahead of school (study hours) | 5, 15, 30, 60, 100 |

Plus **personal records** (longest streak, most XP in a day, best league, best typing speed) and the staff's own
awards and stars, which stay as they are. All worked out from records (the rule of achievements.php), except league
history, which is stored because a week cannot be recomputed later. The typing badges fold into Typist, Learner and
Sharpshooter.

## 5. Daily quests and gifts

Three quests a day, chosen by rules from what the child can actually do today (a Saturday quest is about the Club; a
school day's is about the study hour): "Earn 30 XP", "Finish a lesson at 90%", "Practise your slowest keys",
"Log your study hour". All three done: a **gift chest** — tap to open, an animation, then one of: bonus XP (most
often), a streak shield (if you have fewer than two), or a new frame for your avatar. A **weekly gift** for keeping
the streak all week. Milestones (streak 7/30/100, a new level, a promotion) are full-screen celebrations, with
reduced motion respected, and a share card for the family.

## 6. Leagues

- Weekly, Monday to Sunday, Lagos time. Groups of up to **30**, matched by recent weekly XP (similar pace), across
  centres and online members — so a child meets peers at their pace, not only their classmates.
- **Eight leagues with NGG's own names** (not Duolingo's): Spark, Ember, Flame, Blaze, Comet, Star, Nova, Zenith
  (`RW_TIERS`). "Genius" is the top RANK (§11), so the top league has its own word.
- **Moves scale with the group** (`rw_league_moves`): a quarter of the group moves up (at least 1, at most 7) when it has
  3 or more; a sixth moves down (at most 5) when it has 8 or more. None move down from Spark; none up from Zenith. A group
  smaller than 3 cannot rank anyone, so a member there who earned 150 XP in the week moves up anyway.
- A member joins a group only once they have earned XP that week — no one sits at the bottom with 0. The rewards job
  (`rw_tick`, every 5 minutes) puts everyone who has earned XP into a group (`rw_league_sweep`), so the first child to
  open the League finds the others, not a board of one.
- Week end (`rw_league_close`): places and moves are recorded on `league_members`, the top 3 of a group of 3 or more get
  a chest, and the child sees the result once the next time they open the portal (`rw_celebrations`).
- **Names (§9, decision 1: member ID only)**: other children see the printed member ID (`026-014`), or a masked one
  (`NGG-••W3`) before the ID is minted, and the child's pet beside it (`rw_public_label`). Never a name. The child sees
  "You". A child can leave the leagues (`member.rewards.hide`); they keep earning XP and their streak.
- Fix on the way: `v3_leaderboard()` returns full names and `arcade_leaderboard()` names children without the
  consent check; both move to the same naming function.

## 7. Where it appears (the five places, NGG UI kit)

- **Today**: the streak and today's XP against the daily goal, the three quests, the league position ("4th in Ember,
  45 XP behind 3rd"). One card, not five.
- **Me → Achievements**: the shelf (§4), personal records, certificates.
- **Club → League** (or Today → League on a phone): the board for this week.
- Every lesson, Lab session, typing run and study hour ends with "+15 XP" and, when it happens, a quest ticked or an
  achievement levelled up. One component (`RwResult`) used by all of them.
- Parents (family portal): the streak, the level, the week's XP and achievements — not the league standings of
  other children.

## 8. Phases

1. `xp_ledger` + writers in every source + backfill; one level and streak; the achievements shelf with levels; the
   leagues with names and opt-out; Today card; tests (PHP: ledger idempotence, caps, league grouping, promotion,
   naming and consent; browser: shelf, board, celebrations).
2. Daily quests, gift chests, streak shields, milestone celebrations, results reveal, share card.
3. Parents' view, staff view (a centre's league week at a glance, for a Saturday shout-out), a monthly award minted
   to `awards` for each league's winner.

## 9. Decisions (owner, 28 Dec 2026)

1. **Names on a board: the member ID only** (`026-014`; `NGG-••12` for a member not yet given a printed ID), never
   a name, so no consent question arises. The child's pet is drawn beside the ID, so a row is recognisable without
   a name. The viewer's own row says "You".
2. **No currency, no shop.** A chest gives something directly: an accessory for the child's pet, a streak shield, or
   bonus XP.
3. **A pet the child raises** (§10) and **a rank that is smarter than an XP total** (§11). Learning should be
   lightly addictive: always a next step in sight, never punishment.
4. **Prizes at the end of each session** — TONI, MEDI, DOMI and Summer, the twelve-week blocks CACENTRE keeps
   (`sessions`, `session_current()`). The session standings (§12) name the best performers overall and per centre;
   staff award the prizes.
5. **Leagues across all of NGG, by pace.**
6. **Courses get targets, goals and deadlines each session** (§13).

## 10. The pet

The pet is the one NGG already has (`domain/pets.php`, owner-approved): the pangolin, tortoise, hornbill or lion, named
and moderated, with its care meters, Saturdays of growth and seasonal outfits. Rewards adds to it, not beside it:

- **Chests give it things to wear** (`RW_ITEMS`): a graduation cap, sunglasses, headphones, a hibiscus flower, a bow
  tie, and a crown only at the rank of Genius. The pet rig draws them at the head anchor exactly as it draws the
  season's outfits (`pet-motion.jsx` `drawOutfit`); a season's outfit, when there is one, comes first.
- **Today's strip** shows its face; a tap opens it moving, with its wardrobe (`RwPetSheet`) and a way to its care.
- **The board** shows each member's pet beside their ID (`assets/pets/avatar/*.webp`, 128px, ~6 KB each); an egg for
  a member with no pet yet.

## 11. A smarter rank

XP alone rewards grinding one easy thing. A rank asks for **four kinds of proof**, so the only way up is a rounded
learner: XP (effort), **active days in the last four weeks** (habit), **areas** the child works in (Learn, the Labs,
typing, the study hour, the journal, the Club), and from Scholar up **a proof of mastery** (a certificate, a session
exam passed, a Lab boss beaten, a typing test at 95%).

| Rank | XP | Active days (28) | Areas | Proof |
|---|---|---|---|---|
| Cadet | 0 | — | — | — |
| Explorer | 200 | 4 | 2 | — |
| Scholar | 800 | 8 | 3 | 1 |
| Achiever | 2,000 | 12 | 3 | 2 |
| Pathfinder | 4,000 | 14 | 4 | 3 |
| Luminary | 7,000 | 16 | 4 | 5 |
| Vanguard | 12,000 | 18 | 5 | 8 |
| Genius | 20,000 | 20 | 5 | 12 |

A rank once reached is kept (it is a child's achievement, not a credit score). The next rank is always on screen
with each requirement ticked or shown as "3 more active days", and reaching it opens a chest.

## 12. Session standings and prizes

For the current session (dates from `sessions`): each member's session XP, active days and rank, the top ten across
NGG and the top three per centre — by **XP earned in the session**, ties broken by active days. Members see their own
place and the board by ID; staff see names, for the prize-giving. The standings are worked out from the ledger, so a
past session can always be shown again.

## 13. Course targets and deadlines (next)

Each course has, per session, a target (lessons, a level, or a test) with a due week, set by the Club (curriculum
staff), shown on the course and as a quest when it is close, counted in the session standings. Built after phase 1.

Sources: Duolingo blog — [achievement badges](https://blog.duolingo.com/achievement-badges),
[leagues](https://blog.duolingo.com/duolingo-leagues-leaderboards/),
[streak milestones](https://blog.duolingo.com/streak-milestone-design-animation);
[Deconstructor of Fun: Duolingo leagues](https://duolingo.deconstructoroffun.com/mechanics/leagues) (third-party
analysis); [Park & Kim 2021, leaderboard design principles](https://pmc.ncbi.nlm.nih.gov/articles/PMC8097522/);
[K-12 gamification review](https://pmc.ncbi.nlm.nih.gov/articles/PMC8037535).

## Addendum, 28 Dec 2026: where it lives (structure C)

The owner approved structure C for Me (`docs/design/proposals/me-structure.html`). Achievements are their own page
under Me → My progress, led by the two closest to a new level. Me opens on the member's profile: four personal
records and a **showcase** of up to three earned medals the member picks (`member.rewards.pin`, kept in
`reward_state.seen.pins`; only they and their family see it). The weekly league opens with the member's own
progress ("You passed N members this week", `rw_passed`) before the whole group, by member ID.
