# freeCodeCamp text overlap audit

Reviewed 1 December 2026. The comparison used all 72 Coding lessons at `6859b8c1` and 17,218 English challenge Markdown files at freeCodeCamp revision `2fedced3fab971eb3cf8d18982427fdbedf8cb69`. The scan looked for runs of nine case-folded tokens in the NGG body, summary, objectives and checks. The new pilot was also checked across the structured steps, practice and pool. Metadata and links on the upstream side were excluded. The audit detects literal overlap. Paraphrase and older versions outside the reference revision require separate review. [Legacy Coding seed](https://github.com/appadmin-oss/nextgengen/blob/6859b8c1/api/_lib/seeds/curriculum-practical-coding-2026.json) · [freeCodeCamp challenge files](https://github.com/freeCodeCamp/freeCodeCamp/tree/2fedced3fab971eb3cf8d18982427fdbedf8cb69/curriculum/challenges/english/blocks)

| Coding slot | Section | Finding and treatment |
|---|---|---|
| 2.1 | Body | HTML document scaffold, title and viewport markup. The original NGG pilot challenge uses a new chess club example. |
| 3.2 | Body | Common table markup for a caption, headings, rows and column scope. The pilot uses an original inter-school match form and venue table. |
| 5.3 | Body | Shared numerical contrast ratios and conventional labels for normal and large text. These represent standard facts. |
| 6.1 | Body | Shared viewport tag and common responsive grid pattern. These are conventional code. |
| 8.3 | Body | Common CSS Grid repeat and minmax expression. |
| 12.3 | Body | Conventional counted loop with a console print. |
| 17.1 | Checks | A definition option closely follows the wording of the functional programming quiz. Replaced the whole question with a scoreboard decision and original explanations for each wrong option. [Upstream quiz](https://github.com/freeCodeCamp/freeCodeCamp/blob/2fedced3fab971eb3cf8d18982427fdbedf8cb69/curriculum/challenges/english/blocks/quiz-javascript-functional-programming/66edd4f31ff19bf5573bf64b.md) |
| 19.3 | Body | Conventional Express initialisation. |
| 20.3 | Body | Express error-handler signature and logging call. |

The legacy scan returned 4,276 lesson-section/source-file pairs, largely repeated HTML boilerplate from challenge seeds. The nine affected NGG sections are listed above. No qualifying overlap appeared in the 12 rewritten Coding pilot lessons. The course can use freeCodeCamp's skill order and links. Its learning resources remain copyright freeCodeCamp.org, distinct from the BSD licence covering the software. [Upstream licence statement](https://github.com/freeCodeCamp/freeCodeCamp#license)
