# freeCodeCamp text overlap audit

Reviewed 1 December 2026. The comparison used all 72 Coding lessons at `6859b8c1` and 17,218 English challenge Markdown files at freeCodeCamp revision `2fedced3fab971eb3cf8d18982427fdbedf8cb69`. The scan looked for runs of nine case-folded tokens in the NGG body, summary, objectives and checks. The new pilot was also checked across the structured steps, practice and pool. Metadata and links on the upstream side were excluded. The audit detects literal overlap. Paraphrase and older versions outside the reference revision require separate review. [Legacy Coding seed](https://github.com/appadmin-oss/nextgengen/blob/6859b8c1/api/_lib/seeds/curriculum-practical-coding-2026.json) · [freeCodeCamp challenge files](https://github.com/freeCodeCamp/freeCodeCamp/tree/2fedced3fab971eb3cf8d18982427fdbedf8cb69/curriculum/challenges/english/blocks)

| Coding slot | Section | Finding and treatment |
|---|---|---|
| 2.1 | Body | HTML document scaffold, title and viewport markup. The revised NGG pilot challenge uses a lost-property notice. |
| 3.2 | Body | Common table markup for a caption, headings, rows and column scope. The pilot uses an original inter-school match form and venue table. |
| 5.3 | Body | Shared numerical contrast ratios and conventional labels for normal and large text. These represent standard facts. |
| 6.1 | Body | Shared viewport tag and common responsive grid pattern. These are conventional code. |
| 8.3 | Body | Common CSS Grid repeat and minmax expression. |
| 12.3 | Body | Conventional counted loop with a console print. |
| 17.1 | Checks | A definition option closely follows the wording of the functional programming quiz. Replaced the whole question with a scoreboard decision and original explanations for each wrong option. [Upstream quiz](https://github.com/freeCodeCamp/freeCodeCamp/blob/2fedced3fab971eb3cf8d18982427fdbedf8cb69/curriculum/challenges/english/blocks/quiz-javascript-functional-programming/66edd4f31ff19bf5573bf64b.md) |
| 19.3 | Body | Conventional Express initialisation. |
| 20.3 | Body | Express error-handler signature and logging call. |

The legacy scan returned 4,276 lesson-section/source-file pairs, largely repeated HTML boilerplate from challenge seeds. The nine affected NGG sections are listed above. The initial 12 pilot lessons had no qualifying overlap. After the week 2 revision, the nine-token scan also included the structured make. It returned 4,193 pairs in the 12 pilot lessons, all in lesson 2.1. Inspection found three overlapping nine-token sequences, all within the standard HTML document opening from doctype through the start of title. The exercise wording, reader tasks and assessment prompts produced no matching sequence. The course can use freeCodeCamp's skill order and links. Its learning resources remain copyright freeCodeCamp.org, distinct from the BSD licence covering the software. [Upstream licence statement](https://github.com/freeCodeCamp/freeCodeCamp#license)

The week 3 check included complete projects and their marking examples as well as rendered text, checks, steps, practice and the assessment pool. No nine-token match appeared between the three revised lessons and the 17,218 upstream challenge files.

The week 4 comparison covered all three revised lessons, including the projects, rubric text, marking examples and tests. No run of nine tokens matched the 17,218 upstream challenge files. The introductory CSS resource is a link to MDN with page-specific questions.


The three Cybersecurity week 2 lessons were also checked against the same 17,218 English challenge files at upstream revision `2fedced3fab971eb3cf8d18982427fdbedf8cb69`. The comparison covered the summaries, objectives, rendered lessons, checks, steps, projects, practice and assessment pools. It found zero matching nine-token sequences.

For Cybersecurity week 3, the summaries, objectives, rendered text, checks, steps, projects, practice and 48 pool items were compared against the same 17,218 English challenge files. No nine-token sequence matched. This comparison used upstream revision `2fedced3fab971eb3cf8d18982427fdbedf8cb69`.

The final three Cybersecurity lessons returned zero matching nine-token sequences against the 17,218 English challenge files at upstream revision `2fedced3fab971eb3cf8d18982427fdbedf8cb69`. This included summaries, objectives, rendered lessons, checks, steps, projects, practice and all 48 week 4 pool questions. UX examples were newly authored from fictional club rules.

The first expansion batch covers the three Coding week 5 slots. Its summaries, objectives, rendered lessons, checks, steps, projects, practice and 48 questions had no matching nine-token sequence among the 17,218 English challenge files at revision `2fedced3fab971eb3cf8d18982427fdbedf8cb69`.
