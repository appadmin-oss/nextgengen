# UX principles: the psychology, and the line we hold

Owner, 1 Dec 2026, sharing *The UX Psychology Behind Apps People Can't Stop Using* (uxpeak): "Use these
principles".

The video teaches six principles:
1. smart defaults;
2. the goal-gradient effect;
3. reciprocity;
4. the endowment (IKEA) effect;
5. loss aversion;
6. the contrast effect.

Each one helps people finish things they want to finish. Each one also has a dark twin that pushes people into
things they did not want, and the video shows some of those too. NGG's users are children and their families,
and some of the screens ask for money. So there is one rule over all six, and it comes before any of them:

> **Every number is true, every deadline is real, and "no" costs nothing.** A meter moves only when an answer
> does. A warning names a date the system will actually act on. A decline button is plainly worded and never
> shames the person pressing it ("I'll risk it" is the example from the video we will not copy). Nothing that
> costs money is ever pre-chosen.

## 1. Smart defaults (blank fields are friction)

**The idea:** choose for people where one answer is overwhelmingly likely. Let them pick instead of typing.

**Where NGG does it:**
- The join form opens with *Nationality: Nigerian* already chosen.
- A centre arrives from the link (`/join?centre=`).
- Schools, classes, states and local governments are search-and-pick, not typing.
- *Apply for another child* keeps the parent, address and centre.

**Line held:** a default is never something that costs money or gives away a consent. Every agreement on the
join form starts unticked.

## 2. The goal-gradient effect (progress pulls people to the finish)

**The idea:** people speed up as a goal gets closer, and a bar that already shows some progress (the car-wash
card with two free stamps) gets finished more often than an empty one.

**Built (1 Dec 2026):**
- **The join form's meter** (`apfProgress`, `ApfMeter` in `page-apply.jsx`) shows the share of required
  answers given across the whole form.
  - It is measured by the same rule book that decides *Continue* (`apfErr`). So it moves when an answer does,
    and never because a step was opened.
  - It opens a little above zero, because the pre-chosen nationality is a real answer. That is the honest
    version of the free stamps.
  - The words follow the number: *Good start*, *More than halfway*, *Nearly there*. They are only shown when
    true.
  - On a phone the step line carries *N% answered* instead of a second bar.
- **The registration card** (`RclProgress`) now counts *Accepted into NGG* as the first step done. A member let
  in sees *2 of 10 done*, not an empty bar, and it is true: acceptance is a step behind them.

`tests/club-apply.test.js` holds the measure:
- the meter opens low;
- an empty Continue does not move it;
- two answers move it a little.

`tests/registration-checklist.test.js` holds the counted acceptance.

## 3. Reciprocity (give before you ask)

**The idea:** people who have been given something real are more willing to give something back. Ask for the
sign-up after the value, not before it.

**Where NGG does it:** the public site explains the programme, the centres and the fees before anybody is
asked for anything. The join form asks for payment only after acceptance (*Pay with the link we send*).

**Proposed, for the owner:** an online applicant's **first Saturday session free**, before the first $10 month
is due. It gives before it asks, and it lets a family see the mentor and the session before paying. It is a
money decision, so it waits for a yes.

## 4. The endowment (IKEA) effect (people value what they made)

**The idea:** let people make something of their own early. They value it, and they finish to keep it.

**Built (1 Dec 2026):**
- The join form's **ID card preview** (`ApfIdPreview`) shows the child's own name, class, course, centre and
  photo on an NGG member card while the form is filled in.
- It used to appear only on screens 1,280 px and wider, which most families on phones never saw. It now also
  shows inside the form on the photo step and the review step at every width.
- It is labelled *Preview*. The printed card comes from the ID Card Studio's renderer after acceptance; this is
  a sketch of it that nobody prints.

## 5. Loss aversion (a loss weighs about twice a gain)

**The idea:** people work harder to keep what they have than to gain the same thing (Kahneman).

**Built (1 Dec 2026):**
- A family returning to a half-finished application is told *Welcome back. Your answers were kept on this
  device and you're N% of the way through*.
- That is the honest use: what they would lose by starting again is nothing, and saying so is what brings them
  back. One button starts over for anybody who wants to.

**Line held:** no invented scarcity ("3 places left") and no countdowns that reset. The one real loss in the
product is an unpaid online member's access, and how that works is the owner's call (below). When it is
decided, the warning names the real date and what pauses. It never threatens what does not happen.

## 6. The contrast effect (a price is judged against what sits beside it)

**The idea:** the same number feels different beside a bigger one, as with the $90 steak beside the $40 salmon,
or *just 2.6%* of a laptop.

**Where NGG does it, honestly:**
- The online offer shows the monthly price *beside what it includes*: a named mentor, the Saturday session,
  the Labs, certificates, a monthly report and a digital card.
- The comparison is with what the family gets, never with a decoy price invented to make the real one look
  small.

**Line held:**
- No anchor price that nobody pays.
- No "was ₦X" without a real previous price.
- No add-on pre-ticked into a checkout.

## Open decisions for the owner

1. **Lapsed online members** (loss aversion, honestly). The proposal: a 14-day grace period after a missed
   month, then pause the Saturday session and course feedback but keep the account, the journal and the
   mentor's notes, and resume the day payment lands. The reminder names the pause date.
2. **A free first Saturday session for online applicants** (reciprocity).
