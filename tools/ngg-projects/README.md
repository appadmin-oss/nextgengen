# NGG projects — how to write one

Owner: the NGG owner. Version date: 12 Dec 2026. Review: at least every 12 months, and whenever the rules below change.

NGG projects are open-ended problems. Many different answers are right. An answer is wrong **only when it breaks a principle**, and the learner is always told which principle and why it matters. When every principle holds, the learner finishes the mission by writing their reasons (at least 12 words, checked by the server).

This is different from the workshops in `assets/workshops/`. A workshop has one right next step.

## Where things live

| What | Where |
|---|---|
| Project sources, with their solutions and wrong attempts | `tools/ngg-projects/<slug>.js` |
| Order, rules, and the build | `tools/ngg-projects/build.js` (`ORDER` sets the order learners see) |
| What the browser gets (no solutions, no wrong attempts) | `assets/projects/<slug>.json`, `assets/projects/index.json` |
| Helpers every check uses (`window.__NGG_P`) | `assets/sandbox/project-kit.js` |
| Which lesson holds it | `tools/lesson-builds.json` (written into the Coding seed by `node tools/fcc-practice.js`) |
| The player, inside its lesson | `src/modules/learn/lrn-project.jsx`, opened by `src/modules/learn/lrn-build.jsx` (`/learn/lesson/<unitId>/build/<mission>`) |
| Progress, reasons and code on the account | `api/_lib/domain/learn.php` (`member.learn.project*`, state key `learn.projects`) |
| Proof that the checks are fair | `tests/ngg-projects.test.js` |
| Proof that the player works | `tests/ngg-project-player.test.js` |

## Steps to add or change a project

Someone who did not write this guide should be able to follow these steps unassisted.

1. Copy the shape of an existing project. `savings-planner.js` is the smallest JavaScript one, and `notice-board.js` is the HTML and CSS one.
2. Write each mission:
   - `title`, and `problem`: the real problem in plain words a ten-year-old can follow.
   - `files` (mission 1, or a fresh start), or `add` (new files only — a later mission carries on from the learner's own code).
   - `principles`: at least 2. Each has an `id`, a `name`, a `why` of at least 40 characters (why it matters to a real person), and a `check: P => { … }`.
   - `think`: at least 2 questions that help them think. Never give the answer.
   - `reason`: the question their written reasons must answer.
   - `solutions`: at least 2 **genuinely different** right answers (a different method, not different spacing).
   - `wrong`: at least 2 unprincipled attempts, each `{ fails: '<principle id>', note, files }`.
3. Write checks the right way:
   - Call the learner's functions on cases they have not seen. Use `P.rng(seed)` for fixed random cases.
   - Or look at the page their code made: `P.all`, `P.pageText`, `P.contrast`, `P.labelOf`, `P.type`.
   - Never compare their code with a solution. Never require a particular variable name, loop or layout unless the problem says so.
   - Fail with `P.fail('…')`, saying in plain words **what you saw**. The player shows it under "What we saw".
4. Add the slug to `ORDER` in `build.js`.
5. Choose the Coding lesson it belongs in, and add `"<week>.<position>": "project:<slug>"` to `tools/lesson-builds.json`. A lesson holds one build at most, and every project must be in exactly one lesson.
6. Run these and fix anything they report:

```bash
node tests/ngg-projects.test.js <slug>
```

```bash
node tools/ngg-projects/build.js
```

```bash
node tools/fcc-practice.js
```

```bash
node tests/ngg-project-player.test.js
```

The proof test fails if any of these is true:

- the start already passes every check;
- any solution fails a check;
- a wrong attempt does not fail the principle it names, or fails it with a message shorter than 15 characters;
- a principle never fails anywhere.

`PROJECT_REPORT=1` prints every failure message, so you can read them as a learner would.

## Rules that do not bend

- No exam body's name in anything a learner sees.
- Solutions and wrong attempts never reach the browser. `build.js` ships only `files`, `add`, the principles (with their check code), `think` and `reason`.
- Each check's code must be at most 7,000 characters. The sandbox runs at most 60 checks of at most 8,000 characters each.
- Saved code is at most 4 files (`.html`, `.css` or `.js`, plain names) and 30 KB per mission. Reasons are at most 2,000 characters.
