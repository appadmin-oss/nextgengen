# Tech curriculum pilot review

1 December 2026 · Coding and Cybersecurity weeks 1–4.

All 16 lessons use the existing course, level, week and position. Coding has 12 sandbox projects and separately tested repair and modification tasks. Cybersecurity has four instructor-observed tasks using fictional evidence.

| Course and slot | Lesson | Steps | Teach checks | Pool | Application | Session | Practice | Required resource and verification | Licence |
|---|---|---:|---:|---:|---:|---:|---:|---|---|
| Coding 1.1 | How does a tap find its destination? | 12 | 3/3 | 16 | 94% | 90 min | 75 min | — | original |
| Coding 1.2 | Can a reader find Saturday without reading everything? | 12 | 3/3 | 16 | 94% | 90 min | 75 min | — | original |
| Coding 1.3 | Could someone pack this kit without seeing the picture? | 13 | 3/3 | 16 | 94% | 90 min | 75 min | MDN Basic HTML syntax · anchored-questions, bring-back-artifact | original |
| Coding 2.1 | The document and its metadata | 12 | 3/3 | 16 | 94% | 90 min | 75 min | — | original |
| Coding 2.2 | Semantic sections and landmarks | 12 | 3/3 | 16 | 94% | 90 min | 75 min | — | original |
| Coding 2.3 | Version history and publishing | 14 | 3/3 | 16 | 94% | 90 min | 75 min | Pro Git · anchored questions and a staged-copy sketch | original |
| Coding 3.1 | Form controls and labels | 12 | 3/3 | 16 | 94% | 90 min | 75 min | — | original |
| Coding 3.2 | Choice groups and table headers | 12 | 3/3 | 16 | 94% | 90 min | 75 min | — | original |
| Coding 3.3 | Keyboard-friendly pages | 12 | 3/3 | 16 | 94% | 90 min | 75 min | — | original |
| Coding 4.1 | First page project | 12 | 3/3 | 16 | 88% | 90 min | 75 min | — | original |
| Coding 4.2 | CSS rules and selectors | 13 | 3/3 | 16 | 88% | 90 min | 75 min | MDN What is CSS? · anchored-questions, bring-back-artifact | original |
| Coding 4.3 | CSS spacing and readable cards | 12 | 3/3 | 16 | 88% | 90 min | 75 min | — | original |
| Cybersecurity 1.1 | Personal security risk | 12 | 3/3 | 16 | 88% | 90 min | 75 min | — | original |
| Cybersecurity 2.1 | Passwords and account recovery | 12 | 3/3 | 16 | 88% | 90 min | 75 min | — | original |
| Cybersecurity 3.1 | Two-factor authentication | 13 | 3/3 | 16 | 88% | 90 min | 75 min | — | original |
| Cybersecurity 4.1 | Spotting and reporting phishing | 13 | 3/3 | 16 | 88% | 90 min | 75 min | FTC phishing guide · anchored-questions, explain-it-back | original |

[Module assessment scenarios and scoring criteria](pilot-module-assessments.md)

## First revision batch · Coding week 1

The three revised lessons contain 48 assessment items. In each lesson, a member predicts a result, traces a small example, repairs a mistake, changes a requirement and builds a new artefact. All three makes include an alternate correct answer and two examples with specific mistakes.

| Lesson | What to ask a member to show unaided |
|---|---|
| 1.1 · Bakery notice | Start at pickup and return home. Rename the pickup stop. Show which link breaks and repair it. |
| 1.2 · Library notice | Give a reader only the headings and links. Ask them to find the returns box. Watch the first route they choose and invite the author to revise it. |
| 1.3 · Repair kit | Hide the picture. Ask a reader to identify the two-dot kit. Swap two sewing steps and ask the author to explain why their order matters. |

For the first centre trial, record minutes spent reading or typing with help and minutes spent working independently. Note where the member stopped, which hint they used and whether they could complete a changed example at the next meeting. The 90-minute sessions and 75-minute practice sets are planning estimates.

## Second revision batch · Coding week 2

Three projects give the member a visitor to help and an editor’s decision to explain. The 48 assessment items include 45 application questions and three retrieval questions. Each lesson has six core practice tasks, two stretch tasks and a short challenge. Every project includes a second valid solution and specific broken examples.

| Project | Decision the member makes | What was verified on a 360 px phone viewport |
|---|---|---|
| Blue Hall lost property | Choose a title that identifies the tab and an instruction that gets the reader to the correct desk. | The preview document had its own title and language. The surrounding playground kept its title. The same source opened as a standalone page had the intended title in its head. |
| Activity day | Write shortcuts that let visitors find chalk and Gate 3 even after sections move. | Tapping Arrival and then Kit reached the matching section and displayed the expected visitor fact. |
| Chess club notice | Release the approved 5 pm decision, keep 4 pm in history and hold back the 6 pm suggestion. | The history opened and closed by touch. Its earlier time was visible when open, and the public notice still showed the approved time and room after closing. |

The Git stretch exercise was also run in a fresh local repository. After staging 4 pm and editing the file to 5 pm, the staged diff showed 4 pm. After staging again and committing, the recorded file contained 5 pm. The paper route lets a member make and inspect the same decisions offline.

Use the [centre trial sheet](centre-trial-week-2.md) for first attempts, hints, active minutes and a different problem at the next meeting. No member observations have been recorded in this review.

## Third revision batch · Coding week 3

A member can begin with a slip of paper, a bottle cap or a pencil. Progress each time from a prediction to a change in the browser, then ask the member to explain an unexpected result. Each lesson includes three brief teaching passages and checks, a worked example, a trace, a repair, a modification, a project, nine practice tasks and sixteen assessment items. Fifteen items per lesson ask the member to apply the idea. [Research and design decisions](research/coding.md#coding-week-3--from-a-paper-prediction-to-a-browser-test)

| Project | First attempt with help available | New case to give unaided at the next meeting | What counts as evidence |
|---|---|---|---|
| Play tickets | Give the member a slip marked 007. Ask them to tap the ticket label, enter the slip and try booking four and five seats. | “Design a pencil desk. Keep bundle code 009 exactly. Each visitor may take 2 to 6 pencils.” | The label focuses its box. Code 009 survives. The member finds a value that fails below the minimum and another above the maximum, and explains why 2 and 6 should pass. |
| Club rooms | Move one cap from Saturday to Sunday, then find Sunday art by crossing its row and column. Compare a second cell that also says Hall. | “Add a separate morning or afternoon choice. Change the time without losing the day. Now turn the room grid sideways.” | Two day choices still exclude each other. A day and time can coexist. Ask for one room in each activity and watch which headers the member uses after the grid turns. |
| Rehearsal card | Let the member trace Tab with a pencil. Then ask them to locate the keyboard cue, open the kit and close it. | “Make a returns link and a separate opening-hours panel. Find Saturday’s hours and then reach the returns box using only keys.” | The member can reach both controls, show where the next key will act, change the panel state and follow the link. Record a paper prediction separately if a keyboard is unavailable. |

For a trial, use one anonymous member code per sheet. Record first action, exact hint, completed action, independent minutes and supported minutes. Record elapsed setup and breaks separately. Cover the worked example before the changed case and note whether the member can explain the result by pointing, speaking or typing. A successful paper trace and a successful device test are distinct observations.

The automated browser test uses a 360 px viewport with touch support. It taps both ticket labels, enters 007, checks six seat entries, switches the selected day both ways and reads the Sunday room cells. It then uses Tab, Enter, Space and Shift+Tab to check the native focus outline, open and close the kit, and follow the link. Device checks establish the reference project’s behaviour. Trial timing and unaided member performance remain unmeasured.

## Review findings

- A Coding week 4 showcase retains a generated project check alongside the sandbox make. This keeps the existing term project cadence and gives the instructor an acceptance-test record.
- The Code Playground wraps the submitted HTML. Chromium applies the submitted language and title to the preview document. A standalone check verifies the title in head, and the instructor can ask the member to point to the head and body in the original file.
- The Cybersecurity trace uses a fictional case record and observed evidence. The existing player receives it as a text table prompt and a task check. An instructor can assess the paper artefact.
- The current importer receives a fixed selection. Fresh draws, interactive step completion, deterministic sandbox marking in Learn and separate offline resource verification depend on the player work described in the brief. The offline route gives an instructor an equivalent work product to inspect. The existing graded anchored item uses the online example.
- Week 1 starts retrieval with assumed general digital skills. Later lessons use earlier pilot topics. Estimated practice minutes include making and explaining, and need observation with members.
- Git in week 2 is a local representation of versions and a diff. The sandbox does not start a Git process. A centre session can use the same case for real Git practice.
- The four Cybersecurity scenarios stay within the existing four slots. See the [research map](research/cybersecurity.md) for the separate expansion decision.
- The [freeCodeCamp audit](freecodecamp-overlap-audit.md) checked the complete legacy Coding seed. It identified one close quiz wording and records its replacement.

## Three full lessons

The sections below reproduce the complete member-facing render and review information for three lessons. Full schema records are in the [Coding seed](../../api/_lib/seeds/curriculum-practical-coding-2026.json) and [Cybersecurity seed](../../api/_lib/seeds/curriculum-tech-foundations-2026.json).

### Coding 1.1 · How does a tap find its destination?

- Trace a tap and explain whether it needs another file
- Build and repair a two-way route inside one page

#### Your routes

**If this is new:** Open Code Playground and choose HTML. Copy a short example into the editor, tap Run and look at the preview. Draw two boxes named Start and Pickup. Walk each arrow with your finger before typing its link.

**If you already can:** Start with Make. Rename the destination and repair every affected link. Hand your preview to someone who has never seen it.

#### Hook · 5 min

Your data runs out after a bakery notice opens. One link says #pickup. Another says price.html. Predict which can still work. What would you check first?

#### Teach · 3 min

A browser is the app that shows a web page. When it needs a file online, it sends a request. The server holding the file sends a response. Imagine asking a baker for a price card. When you already hold the card, you can read the other side without asking again.

![The browser sends a request for the menu. The server sends the page back.](../../assets/learn-media/tech/coding-request-flow.svg)

#### Check · 5 min

Draw two arrows between Phone and Server. On which arrow would the page travel? What might already be on the phone?



#### Teach · 3 min

HTML tells the browser what each part of a page does. The marks inside angle brackets are called tags. Try these two lines in Code Playground:

```html
<p id="desk">Ask here</p>
<a href="#desk">Find help</a>
```

The first line gives a paragraph the name desk. The second makes a link. Its ticket, #desk, points to that name. Tap Run. Read the link words aloud, then tap them. A short page may already show both lines.

#### Check · 5 min

Circle what you would change to rename the link on screen. Underline what you would change if the stop moved to #office.



#### Teach · 3 min

Read href as the address on a ticket. A ticket marked #desk points inside this file. A ticket marked desk.html names a file. The reader sees the words between the opening and closing tags. Those words can look right even when the ticket points somewhere else.

#### Check · 6 min

On paper, draw the route for <a href="#desk">Prices</a>. The desk says Ask here. Which part would mislead a visitor? Give it a better name.



#### Worked · 10 min

Follow a visitor through a school hall.

**Start with the visitor** Sade is at the gate. She wants to see which room hosts chess. Put your finger at gate.

**Read the ticket** The link in the gate points to #room. Find the matching id. What useful detail does Sade learn?

```
<div id="gate">
<a href="#room">Find chess</a>
</div>
<p id="room">Chess: Room 4</p>
```

**Change one fact** Rename room to hall in the last line only. The words Find chess stay on screen. The destination has disappeared. Repair the ticket and try again.

#### Trace · 5 min

Record the value at each line before you run it.

```
<a href="#bus">Ride times</a>
<p id="bus">Last bus: 5 pm</p>
<a href="fares.html">Prices</a>
```

- Line 1 · Write the stop name on the first ticket
- Line 2 · Copy the detail the visitor finds
- Line 3 · Name the other file the phone needs

#### Fix · 10 min

Keep the Find map ticket. Repair the stop so a visitor reaches Room 3. Trace the route with your finger.

```
<div id="desk">
<a href="#map">Find map</a>
</div>
<p id="maps">Room 3</p>
```

- Check Find map leads to one existing stop

Hint: Read the letters after #, then compare them with the id.

#### Modify · 9 min

A visitor arrives at Hall and needs to get back to Gate. Add one labelled link inside Hall.

```
<section id="gate">Gate</section>
<section id="hall">Hall</section>
```

- Check A visitor at the hall can return to the gate

#### Reveal · 1 min

If pickup exists in the open page, #pickup can work offline. The price file needs a saved copy or a working connection. Compare that with your first guess.

#### Make · 20 min

Build a two-way route in the bakery notice. Start must lead to Pickup. Pickup must lead back to Start. Choose words that tell a visitor where each tap goes. Test both directions. Rename one stop temporarily and show which ticket breaks. Repair it before you finish.

```
<section id="start">
<h1>Lagos bakery</h1>
</section>
<section id="pickup">
<p>Collect at 4 pm.</p>
</section>
```

Explain your choice. Which tap stopped working after you renamed the stop? Show the two pieces of HTML that must agree.

#### Exit ticket · 5 min

Answer the checks from memory.

#### Core practice

- Draw a school gate, library and hall. Put a different id on each stop. Write two tickets from the gate. (7 min)
- Type your three stops in the playground. Tap both tickets. Add enough lines above one stop to see the page move. (8 min)
- A ticket reads Lunch but points to #bus. Give two possible repairs. Say which one serves a hungry visitor. (8 min)
- From memory, draw who asks and who replies when a phone first opens an online menu. Add the file name to your arrows. (7 min)
- Keep a working copy. Break the return route by changing one letter. Give the broken copy to a partner or trace it yourself. Mark the first mismatch. (8 min)
- Close the example. Build a fresh two-stop route for an Aba shop. Give a visitor the start and ask them to find the opening time and return. (9 min)

#### Stretch practice

- Add a third stop called fees. Reach it from two places and show two different ways home. Draw your map after testing. (11 min)
- Two visitors tap links called Details. One needs the price and one needs the location. Revise the labels, then test the routes with the labels alone. (11 min)

#### Contest practice

- A map has Gate → Hall → Desk. Desk has no exit. Add exactly one ticket so a visitor starting anywhere can reach every stop. Trace all three starts. (6 min)

#### Instructor review

- Both named stops exist once and both tickets lead to them (3 points)
- Demonstrate both taps and a repaired rename (2 points)
- Explain how the ticket and stop match (1 points)

The pool below lists the authored keys.

- The notice is open. Which ticket can work using only a named stop in this notice? **Key** · #hall
  - hall.html · This asks for another file.
  - /hall/ · This points to a path outside the current document fragment.
  - https://hall.example/ · This names a site address.

- A visitor taps “Find lunch” and lands on bus times. What would you inspect first? **Key** · The link address and its target
  - The heading size · Size affects appearance. The wrong route still leads to bus times.
  - The length of the lunch title · A long title can be inconvenient, but it does not choose a destination.
  - The phone volume · Sound is unrelated to the target chosen by the link.

- Your blue ticket points to #room. After an edit only id="rooms" exists. What happened? **Key** · The ticket lost its matching stop
  - The ticket changed colour · The edit changed the stop name.
  - The browser renamed the ticket · A link keeps the href written by its author.
  - A second HTML file appeared · Renaming a stop does not create a file.

- A classmate says a visible page proves the host is online now. Which observation challenges that claim? **Key** · A saved copy opens with data off
  - The page has a new heading · A heading can appear on a saved or live page.
  - There are two links on screen · A link count gives no evidence about a connection.
  - The phone has a wide screen · Screen width does not tell you where the file came from.

- The visitor starts at #desk. Write a ticket leading to #gate with useful words on screen. **Key** · For example, <a href="#gate">Back to gate</a> inside the desk area.

- Does tapping #prices always mean the browser downloads a file? Name the condition for finding the stop. **Key** · No. The current file must contain the matching id prices.

- A page has a link to #bus and two stops named bus. What should the author change before testing? **Key** · Give each stop a unique id and point the ticket at the intended one.

- Your visitor gets from Gate to Hall. Describe a second test that proves they can return. **Key** · Start at Hall and follow its return ticket to Gate.

- Chika opens a fresh online timetable. Who asks for the file? Who sends it back? **Key** · The browser asks the server. The server sends the file in its response.

- A label reads Return home. Its href points to #fees. Describe the fault using both the label and the destination. **Key** · The words promise home but the address points to fees.

- A phone has saved index.html only. Its link asks for map.html. What extra fact do you need before promising the link will work? **Key** · Is map.html available locally, or can the phone fetch the file online?

- Write the id for a stop reached by href="#blue-box". Which character belongs only in the href? **Key** · Use id="blue-box". The # belongs in the fragment address.

- Can two links use different words but lead to the same stop? Show a possible pair. **Key** · Yes. Lunch menu and Food today can both point to #lunch.

- The local hours section already fits on screen. A tap makes no obvious movement. How else can you check the route? **Key** · Compare the href with the unique target id, or separate the sections with content and try again.

- A page has Home → Dates → Fees. Add one link so a visitor at Fees can reach Dates again using the existing route. **Key** · Add Fees → Home or Fees → Dates and follow the resulting route.

- From earlier digital skills, what tells two copies called notice.html apart on a phone? **Key** · Their folder paths or locations.

Instructor solution

```html
<section id="start">
<h1>Lagos bakery</h1>
<a href="#pickup">Pickup time</a>
</section>
<section id="pickup">
<p>Collect at 4 pm.</p>
<a href="#start">Back to bakery</a>
</section>
```

### Coding 4.3 · CSS spacing and readable cards

- Predict how padding changes a box
- Create a card that fits a narrow viewport

#### Your routes

**If this is new:** Work through the example with a partner. Padding sits between a box’s content and border. Margin separates the box from its neighbours. Then explain one decision before you start.

**If you already can:** Start with Make. Then try this change. Add a long word and check the page again at 360 pixels. Continue with Stretch practice.

#### Hook · 5 min

A full-width card fits at first. Predict what may happen when you add padding under content-box sizing.

#### Teach · 4 min

Padding sits between a box’s content and border. Margin separates the box from its neighbours.

![Padding goes inside the border. Margin goes outside.](../../assets/learn-media/tech/coding-box-spacing.svg)

#### Check · 4 min

Draw a card and label where padding goes.



#### Teach · 4 min

With content-box sizing, padding adds to the declared width. That can cause a card to spill beyond its parent.

#### Check · 4 min

Calculate the outer size of a 120px content box with 8px padding on each side.



#### Teach · 4 min

Border-box sizing includes padding and border in the width. Check the result in a 360 pixel preview.

#### Check · 5 min

Choose the sizing rule that keeps padding within the declared width.



#### Worked · 10 min

Read an example for an Abuja book exchange card.

**Name the goal** Predict how padding changes a box. Mark the lines where you see that choice.

**Follow the structure** Predict what you will see. Run the example, then point to the piece of code that causes the result.

```
<style>p { width:100%; padding:8px;
box-sizing:border-box; }</style>
<p>Books</p>
```

**Check an edge case** Add a long word and check the page again at 360 pixels.

#### Predict · 5 min

Predict what this example does before you change it. What should change?



```
<style>p { width:100%; padding:8px; }</style>
<p>Books</p>
```

#### Fix · 12 min

Keep the 8px padding but fix the sideways scroll.

```
<style>p { width:100%; padding:8px; }</style>
<p>Books</p>
```

- Check the repair meets the brief

Hint: Padding sits between a box’s content and border. Margin separates the box from its neighbours.

#### Modify · 8 min

Add 12px of outside spacing while keeping 8px of inside space.

```
<style>p { padding:8px; margin:0; }</style>
<p>Books</p>
```

- Check the changed page meets the brief

#### Reveal · 0 min

The padding adds to the content width and can make the card overflow.

#### Make · 20 min

Use border-box and 16px padding. Keep the card at full width without horizontal scrolling.

```
<style>
.card { width: 100%; padding: 16px; }
</style>
<p class="card">Swap one book.</p>
```

Explain your choice. Where would you add space between two cards?

#### Exit ticket · 5 min

Answer the checks from memory.

#### Core practice

- The design must include padding in width. Sketch your decision and give a reason. (7 min)
- A reviewer opens the page at 360 pixels. Show the result, then change one detail and check again. (8 min)
- The gap inside the border needs to grow. Explain why a different choice would fail. (7 min)
- The box changed borders and now spills beyond the parent. Give an example and a case where your answer changes. (8 min)
- The CSS declares border-box and adds padding. Repair the example. Record one check that would catch the same mistake. (9 min)
- Earlier practice. A rule uses color = green. Explain a decision from an earlier lesson and test it in this case. (8 min)

#### Stretch practice

- Adapt your work for an Abuja book exchange card after the instructor changes a requirement. Add a long word and check the page again at 360 pixels. (11 min)
- Two adjacent cards need a gap without reducing their internal space. Write a second case that looks similar but needs a different answer. Ask a partner to justify both. (11 min)

#### Contest practice

- Draw a 120-pixel content box with 16 pixels of padding on both sides. Calculate the outer width, then compare border-box. (6 min)

#### Instructor review

- Show a box with padding and border-box sizing (2 points)
- Show a card fitting the viewport (2 points)
- Explain a specific choice in your own page (1 points)

The pool below lists the authored keys.

- The outer width must stay at 360 pixels after you add padding. Which sizing rule helps? **Key** · border-box
  - content-box · With this rule the declared width is for the content alone.
  - margin: 0 · Outer space can shrink, but padding still adds to a content-box width.
  - font-size: 16px · A text size does not change how the box width is calculated.

- The card’s text sits too close to its border. Which change adds space inside? **Key** · Increase padding
  - Increase margin · Margin is outside the border.
  - Set a shorter heading · A shorter heading leaves the box spacing unchanged.
  - Remove all spacing · This gives the text less room.

- Text touches the card’s inner edge. What fits this case? **Key** · increase padding

- Two card borders touch. What fits this case? **Key** · add margin

- A box is width 100% plus padding in content-box. What fits this case? **Key** · overflows

- The design must include padding in width. What fits this case? **Key** · border-box

- A reviewer opens the page at 360 pixels. What fits this case? **Key** · check horizontal overflow

- The gap outside the border needs to grow. What fits this case? **Key** · margin

- The gap inside the border needs to grow. What fits this case? **Key** · padding

- The box changed borders and now spills beyond the parent. What fits this case? **Key** · check total width

- The CSS declares border-box and adds padding. What fits this case? **Key** · outer width stays fixed

- The page fits on a laptop and spills on a phone. What fits this case? **Key** · test narrower width

- Two adjacent cards need a gap without reducing their internal space. What fits this case? **Key** · margin

- The content is wider than the card after sizing is fixed. What fits this case? **Key** · check wrapping

- You have to explain your choice for an Abuja book exchange card. Where would you add space between two cards? **Key** · Names a specific choice in their own page and explains an observable result.

- Earlier lesson. Only the notice should receive the style. What fits this case? **Key** · class selector

Instructor solution

```html
<style>
.card { box-sizing: border-box;
  width: 100%; padding: 16px; }
</style>
<p class="card">Swap one book.</p>
```

### Cybersecurity 4.1 · Spotting and reporting phishing

- Check a sender through an independent channel
- Report a suspicious message with minimal evidence

#### Your routes

**If this is new:** Work through the example with a partner. Phishing is a message that tries to trick you into sharing something or taking an unsafe action. Then explain one decision before you start.

**If you already can:** Start with Make. Then try this change. The office is closed today. Decide what can wait and what you can record safely. Continue with Stretch practice.

#### Hook · 5 min

A fee message sounds urgent and has a school logo. Write the first action you would take using your separate contact card.

#### Teach · 4 min

Phishing is a message that tries to trick you into sharing something or taking an unsafe action.

![Pause, use the known contact card and ask the office to confirm the claim.](../../assets/learn-media/tech/cyber-independent-contact.svg)

#### Check · 4 min

Point to the clue that asks you to act before checking.



#### Teach · 4 min

A familiar picture or display name can be copied. Use a contact you already trust to check the claim.

#### Check · 4 min

Name the trusted channel you would use separately.



#### Teach · 4 min

A useful report records the time, channel and reason for concern. Leave passwords and full account numbers out.

#### Check · 5 min

List what the instructor needs in your report and cross out any secrets.



#### Resource · 5 min

[FTC phishing guide](https://consumer.ftc.gov/articles/how-recognize-avoid-phishing-scams) · What To Do if You Suspect a Phishing Attack · about 0.55 MB.

Read the Yes and No branches. Explain their different actions. Apply the Yes branch to your invented school message.

Offline: Read this original case card. If you know the sender, check through a contact you already have. If you cannot identify them, show the message details to your instructor. Use the branch that fits the school case. Show this work to your instructor if you could not open the page.

In the guide’s No branch, what action follows reporting the message?



What two things does the Yes branch say could install harmful malware?



What two kinds of trusted contact route does the guide give in its Yes branch?



#### Worked · 10 min

Work through a case before making your own plan.

**Read the claim** The invented message claims the school fee is overdue. It asks for immediate action.

**Verify separately** You have a contact card from the office. Use its number to check the claim.

**Write a short report** Keep the message time, channel and reason you paused. Leave made-up account values off the report.

#### Predict · 6 min

A school fee message supplies a number you have never used. You also have a school contact card. What comes first?



```
A fictional message claims that a school fee is overdue. You have a separate contact card from the school office.
```

#### Trace · 7 min

Record the value at each line before you run it.

```
1. The invented message claims the school fee is overdue. It asks for immediate action.
2. You have a contact card from the office. Use its number to check the claim.
3. Keep the message time, channel and reason you paused. Leave made-up account values off the report.
```

- Line 2 · Main decision
- Line 3 · Evidence to keep

#### Parsons · 7 min

Arrange these lines.

```
Record the decision and one reason.
Identify the people and records involved.
Check that the chosen action addresses the risk.
```

#### Reveal · 0 min

Pause and use the trusted card to contact the school. The message alone cannot confirm the claim.

#### Make · 20 min

Write a verification and reporting card for the fictional school fee message. Identify the trusted route and retain only necessary evidence. Use a fictional fee message arriving by chat at 4 pm. A trusted office number is on a separate card. Give the completed sheet to your instructor.

Explain your choice. Which part of your report helps the instructor decide what to do?

#### Exit ticket · 5 min

Answer the checks from memory.

#### Core practice

- A screen capture shows a complete account number. Sketch your decision and give a reason. (7 min)
- The message demands immediate payment. Show the result, then change one detail and check again. (8 min)
- A genuine warning can arrive urgently. Explain why a different choice would fail. (7 min)
- The sender name matches the school but the route is unfamiliar. Give an example and a case where your answer changes. (8 min)
- A report includes a password. Repair the example. Record one check that would catch the same mistake. (9 min)
- Earlier practice. Codes live only on the lost device. Explain a decision from an earlier lesson and test it in this case. (8 min)

#### Stretch practice

- Adapt your work for a fictional school fee message after the instructor changes a requirement. The office is closed today. Decide what can wait and what you can record safely. (11 min)
- A message asks for an OTP. Write a second case that looks similar but needs a different answer. Ask a partner to justify both. (11 min)

#### Contest practice

- Compare two fictional school notices and one known contact card. Pick the verification path and write the minimum report. (6 min)

#### Instructor review

- Identifies the correct role or asset in the fictional case (2 points)
- Shows a defensible action and verification step (2 points)
- Explains one decision using their own evidence (1 points)

The pool below lists the authored keys.

- A school fee message supplies a number you have never used. You also have a school contact card. What comes first? **Key** · Contact the office using the known card
  - Call the number in the message · That number belongs to the same unverified route as the claim.
  - Check whether the school logo looks right · A picture can be copied.
  - Forward the message for a vote · Other people may lack an independent way to verify it.

- The instructor needs a short report about a fictional suspicious SMS. What belongs in it? **Key** · The time, channel and reason you paused
  - The full password · The password is unnecessary and private.
  - The full bank account number · A complete sensitive identifier is unnecessary for this report.
  - Screenshots of every recent chat · Unrelated chat contains data the instructor does not need.

- A school logo appears in an unsolicited message. What fits this case? **Key** · verify independently

- A separate school contact card is available. What fits this case? **Key** · use known contact

- An instructor needs to know when it arrived. What fits this case? **Key** · time

- A screen capture shows a complete account number. What fits this case? **Key** · redact it

- The message demands immediate payment. What fits this case? **Key** · pause and verify

- A friend forwarded the claim from an unknown source. What fits this case? **Key** · check with school office

- A genuine warning can arrive urgently. What fits this case? **Key** · verify the claim

- The sender name matches the school but the route is unfamiliar. What fits this case? **Key** · use known contact

- A report includes a password. What fits this case? **Key** · remove it

- The report omits whether the message was SMS or chat. What fits this case? **Key** · add channel

- A message asks for an OTP. What fits this case? **Key** · do not share it

- A trusted office says no fee is due. What fits this case? **Key** · report suspicious message

- You have to explain your choice for a fictional school fee message. Which part of your report helps the instructor decide what to do? **Key** · The office is closed today. Decide what can wait and what you can record safely.

- Earlier lesson. A password and a PIN are both memorised. What fits this case? **Key** · same factor

- Resource check · In the guide’s No branch, what action follows reporting the message? **Key** · delete it

- Resource check · What two things does the Yes branch say could install harmful malware? **Key** · attachments and links

- Resource check · What two kinds of trusted contact route does the guide give in its Yes branch? **Key** · a phone number or website you know is real
