# Tech curriculum pilot review

1 December 2026 · Coding and Cybersecurity weeks 1–4.

All 16 lessons use the existing course, level, week and position. Coding has 12 sandbox projects and separately tested repair and modification tasks. Cybersecurity has four instructor-observed tasks using fictional evidence.

| Course and slot | Lesson | Steps | Teach checks | Pool | Application | Session | Practice | Required resource and verification | Licence |
|---|---|---:|---:|---:|---:|---:|---:|---|---|
| Coding 1.1 | Web requests and local pages | 12 | 3/3 | 16 | 88% | 90 min | 75 min | — | original |
| Coding 1.2 | Headings, paragraphs and links | 12 | 3/3 | 16 | 88% | 90 min | 75 min | — | original |
| Coding 1.3 | Lists, images and nested elements | 13 | 3/3 | 16 | 88% | 90 min | 75 min | MDN Basic HTML syntax · anchored-questions, bring-back-artifact | original |
| Coding 2.1 | The document and its metadata | 12 | 3/3 | 16 | 88% | 90 min | 75 min | — | original |
| Coding 2.2 | Semantic sections and landmarks | 12 | 3/3 | 16 | 88% | 90 min | 75 min | — | original |
| Coding 2.3 | Version history and publishing | 13 | 3/3 | 16 | 88% | 90 min | 75 min | — | original |
| Coding 3.1 | Form controls and labels | 12 | 3/3 | 16 | 88% | 90 min | 75 min | — | original |
| Coding 3.2 | Choice groups and table headers | 12 | 3/3 | 16 | 88% | 90 min | 75 min | — | original |
| Coding 3.3 | Keyboard-friendly pages | 12 | 3/3 | 16 | 88% | 90 min | 75 min | — | original |
| Coding 4.1 | First page project | 12 | 3/3 | 16 | 88% | 90 min | 75 min | — | original |
| Coding 4.2 | CSS rules and selectors | 13 | 3/3 | 16 | 88% | 90 min | 75 min | MDN What is CSS? · anchored-questions, bring-back-artifact | original |
| Coding 4.3 | CSS spacing and readable cards | 12 | 3/3 | 16 | 88% | 90 min | 75 min | — | original |
| Cybersecurity 1.1 | Personal security risk | 12 | 3/3 | 16 | 88% | 90 min | 75 min | — | original |
| Cybersecurity 2.1 | Passwords and account recovery | 12 | 3/3 | 16 | 88% | 90 min | 75 min | — | original |
| Cybersecurity 3.1 | Two-factor authentication | 13 | 3/3 | 16 | 88% | 90 min | 75 min | — | original |
| Cybersecurity 4.1 | Spotting and reporting phishing | 13 | 3/3 | 16 | 88% | 90 min | 75 min | FTC phishing guide · anchored-questions, explain-it-back | original |

[Module assessment scenarios and scoring criteria](pilot-module-assessments.md)

## Review findings

- A Coding week 4 showcase retains a generated project check alongside the sandbox make. This keeps the existing term project cadence and gives the instructor an acceptance-test record.
- The real Code Playground receives HTML fragments and supplies an outer document with its own default language. The metadata activity checks the resulting tab title and heading in the sandbox. The instructor checks the full submitted source for its explicit language.
- The Cybersecurity trace uses a fictional case record and observed evidence. The existing player receives it as a text table prompt and a task check. An instructor can assess the paper artefact.
- The current importer receives a fixed selection. Fresh draws, interactive step completion, deterministic sandbox marking in Learn and separate offline resource verification depend on the player work described in the brief. The offline route gives an instructor an equivalent work product to inspect. The existing graded anchored item uses the online example.
- Week 1 starts retrieval with assumed general digital skills. Later lessons use earlier pilot topics. Estimated practice minutes include making and explaining, and need observation with members.
- Git in week 2 is a local representation of versions and a diff. The sandbox does not start a Git process. A centre session can use the same case for real Git practice.
- The four Cybersecurity scenarios stay within the existing four slots. See the [research map](research/cybersecurity.md) for the separate expansion decision.
- The [freeCodeCamp audit](freecodecamp-overlap-audit.md) checked the complete legacy Coding seed. It identified one close quiz wording and records its replacement.

## Three full lessons

The sections below reproduce the complete member-facing render and review information for three lessons. Full schema records are in the [Coding seed](../../api/_lib/seeds/curriculum-practical-coding-2026.json) and [Cybersecurity seed](../../api/_lib/seeds/curriculum-tech-foundations-2026.json).

### Coding 1.1 · Web requests and local pages

- Identify the client and server in a request
- Build a readable local page with a relative menu link

#### Your routes

**If this is new:** Work through the example with a partner. You open a bakery menu on your phone. Your browser sends a request. The server answers with a response. Draw the direction of each message. Then explain one decision before you start.

**If you already can:** Start with Make. Then try this change. Move the menu to food/menu.html and test its new path. Continue with Stretch practice.

#### Hook · 5 min

You saved the bakery page, switched data off, and tapped a link to a file you never saved. Predict what appears.

#### Teach · 4 min

You open a bakery menu on your phone. Your browser sends a request. The server answers with a response. Draw the direction of each message.

![The browser sends a request for the menu. The server sends the page back.](../../assets/learn-media/tech/coding-request-flow.svg)

#### Check · 4 min

Draw the request arrow from a phone to the menu host.



#### Teach · 4 min

A relative link names a file from the current page. From index.html, menu.html points to a file in the same folder.

#### Check · 4 min

Write the relative path from index.html to pickup.html in the same folder.



#### Teach · 4 min

Your local preview can show what HTML does without contacting a server. An online publish is a separate step.

#### Check · 5 min

Name one part of a saved page that can still be seen with data off.



#### Worked · 10 min

Read an example for a Lagos bakery pickup page.

**Name the goal** Identify the client and server in a request. Mark the lines where you see that choice.

**Follow the structure** Predict what you will see. Run the example, then point to the piece of code that causes the result.

```
<p><a href="today.html">Hours</a></p>
```

**Check an edge case** Move the menu to food/menu.html and test its new path.

#### Predict · 5 min

Predict what this example does before you change it. What should change?



```
<p><a href="old.html">Hours</a></p>
```

#### Fix · 12 min

Fix the path after the ticket office moves hours to today.html.

```
<p><a href="old.html">Hours</a></p>
```

- Check the repair meets the brief

Hint: You open a bakery menu on your phone. Your browser sends a request. The server answers with a response. Draw the direction of each message.

#### Modify · 8 min

Move the hours page into the info folder and update the link.

```
<a href="today.html">Hours</a>
```

- Check the changed page meets the brief

#### Reveal · 0 min

The saved page can open. A link to the unsaved file needs a copy or access to its server.

#### Make · 20 min

Add a local link named Menu that opens menu.html. Keep the Lagos shop heading visible.

```
<h1>Lagos bakery</h1>
```

Explain your choice. Why can the browser show your heading even if menu.html is missing?

#### Exit ticket · 5 min

Answer the checks from memory.

#### Core practice

- Your local file and prices.html share a folder. Sketch your decision and give a reason. (7 min)
- The browser receives the requested page. Show the result, then change one detail and check again. (8 min)
- A file preview works while data is off. Explain why a different choice would fail. (7 min)
- A member needs to open your page from another phone. Give an example and a case where your answer changes. (8 min)
- The server replies with 404. Repair the example. Record one check that would catch the same mistake. (9 min)
- Earlier practice. Identify the owner and intended audience for a shared digital document. Explain a decision from an earlier lesson and test it in this case. (8 min)

#### Stretch practice

- Adapt your work for a Lagos bakery pickup page after the instructor changes a requirement. Move the menu to food/menu.html and test its new path. (11 min)
- Your phone asks; the web host replies. Write a second case that looks similar but needs a different answer. Ask a partner to justify both. (11 min)

#### Contest practice

- Sketch a request from a phone and a response containing a missing menu. Label the actors and predict what still appears in a saved local page. (6 min)

#### Instructor review

- Show a local menu link (2 points)
- Show one visible shop heading (2 points)
- Explain a specific choice in your own page (1 points)

The pool below lists the authored keys.

- Your phone opens the bakery page. Which message is the response? **Key** · The host returns the page
  - The phone asks for the page · That message travels from the browser to the host.
  - You tap the bakery shortcut · A tap starts the action on your own device.
  - The browser reads the saved HTML · Reading a local file skips the trip to the host.

- Your preview opens while data is off. A friend’s phone cannot open your saved copy. What explains that? **Key** · The saved preview is local
  - Both phones must use the same browser · A browser brand cannot make the file public.
  - The page needs a shorter heading · A heading does not control who can fetch a file.
  - The file has already reached the host · A local preview does not demonstrate publication.

- Your browser asks for prices. What fits this case? **Key** · client

- The machine storing the page returns it. What fits this case? **Key** · server

- The shop moves menu.html into food/. What fits this case? **Key** · food/menu.html

- Your local file and prices.html share a folder. What fits this case? **Key** · prices.html

- The browser receives the requested page. What fits this case? **Key** · response

- The browser asks for a page that is missing. What fits this case? **Key** · request

- A file preview works while data is off. What fits this case? **Key** · local preview

- A member needs to open your page from another phone. What fits this case? **Key** · publish

- The server replies with 404. What fits this case? **Key** · page not found

- A new page in the same folder is called pickup.html. What fits this case? **Key** · pickup.html

- Your phone asks; the web host replies. What fits this case? **Key** · server

- A preview contains an image from an external host. What fits this case? **Key** · network

- You have to explain your choice for a Lagos bakery pickup page. Why can the browser show your heading even if menu.html is missing? **Key** · Names a specific choice in their own page and explains an observable result.

- Earlier digital skills: two filenames differ by their folder. What helps you find the right copy? **Key** · Check the folder path

Instructor solution

```html
<h1>Lagos bakery</h1>
<a href="menu.html">Menu</a>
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
