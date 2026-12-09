# Coding week 5 · Responsive layout

These three lessons are the first expansion batch after the 24-lesson pilot. Members can trace the rules or measure a paper ticket before opening the sandbox. Each lesson includes six core tasks, two stretch tasks, a challenge and a five-question exit ticket drawn from 16 authored items. The current player imports a fixed selection. A 90-minute session and 75 minutes of practice are planning estimates.

| Lesson | Project and evidence | Interactive work |
|---|---|---|
| 5.1 · Which CSS rule wins on the rehearsal pass? | The reader can find Desk 2 on its own line. Gate B stays inline in regular 16 px sans-serif. A fresh cue on a different element also gets the bold 18 px block style. | Trace weight independently of size. Swap two rules with the same selector, then test whether changing selector type changes the winner. |
| 5.2 · Will the ticket fit its sleeve? | Keep two 12 px pads and two 2 px borders. Fit both the 180 px and 216 px shelves. The content measures 152 px and 188 px. | Predict the width, measure the actual browser box, step the padding manually or play one finite GIF per sizing rule. Sketch the MDN example or complete the paper equivalent. |
| 5.3 · Can the crew read the kit board? | Chalk says Ready and Drum says Wait. Both ordinary-size text rows pass the 4.5-to-1 threshold on white. They retain their meaning in one ink. | Predict a contrast result, then check it. Change the ink or background and try again. Carry the decision back into the working board. |

[Research decisions and primary sources](research/coding.md#coding-week-5--what-the-browser-actually-measures) · [Download both activities for offline use](coding-week-5-offline.zip)

Extract the ZIP before opening either HTML file. Open `css-box-bench.html` for the width bench or `css-ink-check.html` for the contrast activity. Both run locally, with no account or installation. The width bench loads a GIF only when the learner selects replay. Next padding value works with the keyboard and the same measurements are available with reduced motion.

## At the entrance to Responsive layout

Give the member two paper strips. Mark one “180 px for the words” and the other “180 px from edge to edge”. Hand over four small pieces to represent two pads and two borders. Ask the member to show both tickets and point to the distance that stayed fixed each time. A first-time reader can dictate the labels. Record the first explanation before showing the diagram.

Use those first attempts to choose a starting point. A member who counts one pad can fold a strip down its centre and mark the matching pieces on both ends. A member who already distinguishes inside from outside can start with the 216 px shelf and explain which CSS settings must survive that change.

## How to mark the projects

Each project has three criteria worth two points each. Award one for partial evidence and two for a complete demonstration. Read the prompt aloud or enter the member’s dictated code when needed. Record that support separately from help with the underlying decision.

| Slot | Revealing error | Ask first | Fresh case with the worked example covered |
|---|---|---|---|
| 5.1 | Only span elements receive the cue style. The first pass looks right. | Add an em with class cue. What does the new cue share with the old one? | Two ordinary class rules for the same cue set weights 400 and 700 in that order. Swap them. Accept a prediction of 400 after the swap and an explanation that selector specificity tied. |
| 5.2 | A fixed 180 px ticket fits the first shelf only. Removing the pads also gives a misleading success. | Widen the shelf without editing the pass. Measure the left edge, right edge and inside gap. | Set declared width to 200 px with 10 px pads and 3 px borders on both sides. Accept 226 px outside for content-box and 174 px inside for border-box. Ask which ruler marks the member used. |
| 5.3 | A grey label looks acceptable and its ratio rounds up to 4.5. Another board has enough contrast but lacks the state word. | Which check tests the ink? Which could a reader do with one pencil? | Put #777 on white and ask for a prediction before checking. Then use black on white but swap the two state words. Accept a contrast failure first and an inaccurate-state failure second. |

The 5.2 challenge has 12 px of padding per side. A 160 px content-box declaration with those pads and two 1 px borders measures 186 px outside. For the MDN reading, accept a labelled sum of 350 + 25 + 25 + 5 + 5 = 410 px. Its height is 210 px and the margin is outside. The paper example uses different inputs and gives 108 px across the border.

## Check whether the motion earns its place

At the centre, ask for a prediction before introducing any aid. Let the member point to the two edges used. Record the answer, explanation and any help. A member who elects reduced motion can use the still diagram, ruler or manual controls throughout.

At the next meeting, give a fresh problem without either replay or bench. For example, use a 140 px ticket with two 8 px pads and two 2 px borders. Ask for the outside under content-box (160 px) and the content under border-box (120 px). Ask which dimension stays fixed when padding grows. Score one point for each measurement and one for the explanation. Keep the first unaided answer separate from a prompted second attempt.

For members willing to compare formats, alternate which example is introduced with the still and which with replay. Keep the explanation, practice time and new test comparable. Record the aid used, accessibility preference, number reasoning and ability to explain the moving edge. Choosing replay or enjoying the picture alone gives no evidence of transfer. If local trials show the replay adds confusion or offers no useful explanation beyond the still, drop it from the learner path and retain the accessible measurement exercise.
