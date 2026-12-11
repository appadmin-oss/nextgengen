/* NGG's repairs to the imported freeCodeCamp workshops (tools/fcc-workshops.js applies them on import).

   tests/workshops.test.js runs every step's checks against the code the NEXT step starts from: that code is what
   a learner has when the step is done right. In the June 2023 snapshot a few dozen checks fail that test. They
   would fail a learner who did exactly what the step asked:
     · "empty function" checks that accept `{}` but not the `{\n\n}` the step itself shows;
     · checks written for `function (a, b) { … }` callbacks in steps that teach, and continue with, arrow functions;
     · regex slips: `\_currentWeapon` (needs a literal underscore), `(level * 5)` read as a group, not brackets;
     · `border: none`, which current browsers write back as an empty `border` value.
   Each repair keeps what the check was testing and widens only what it wrongly refused. Every one names why.

   Shape: { [slug]: { mocks?, steps: { [n]: { hints?: { [index]: { js, why } }, verify?: [{ file, find, replace }],
            passesAtStart?: why } } } }
     hints          the replacement check (index into the step's hints, 0-based); `text` replaces its words too
     verify         for the test only: edits that turn the next step's starting code into a finished answer, where
                    that code is not one yet (the next step still has the work to do)
     seed           edits to the step's OWN starting code, where the snapshot's was wrong (with `why`)
     passesAtStart  the step's checks already pass on its starting code; kept, with the reason it is harmless
     mocks          a URL the workshop fetches → the text NGG's sandbox answers with (the sandbox has no network)

   The workshops are CC BY-SA 4.0 (freeCodeCamp.org); these changes are listed in each workshop's credit. */
'use strict';

/* A callback with parameters P whose body is just `return B` — as a function expression or an arrow, with or
   without braces and the semicolon. Returns regex SOURCE. */
const cb = (P, B) => `(function\\s*\\(\\s*${P}\\s*\\)\\s*\\{\\s*return\\s+${B}\\s*;?\\s*\\}|\\(?\\s*${P}\\s*\\)?\\s*=>\\s*(\\{\\s*return\\s+${B}\\s*;?\\s*\\}|${B}))`;
const opener = P => `(function\\s*\\(\\s*${P}\\s*\\)|\\(?\\s*${P}\\s*\\)?\\s*=>)`;
const m = (subject, source) => `assert.match(${subject}, new RegExp(${JSON.stringify(source)}));`;
const emptyFn = (name, params = '') => ({ js: `assert.match(${name}.toString(), /^function ${name}\\(${params}\\)\\s*\\{\\s*\\}$/);`,
  why: 'Accepts the empty function written as the step shows it, with a blank line between the braces.' });
const ARROW = 'The step teaches arrow functions and the next step continues with one; the original check accepted only `function` callbacks.';

const SUM = cb('acc\\s*,\\s*el', 'acc\\s*\\+\\s*el');
const VAR_BODY = '\\{\\s*(var|let|const)\\s+difference\\s*=\\s*el\\s*-\\s*mean\\s*;?\\s*(var|let|const)\\s+squared\\s*=\\s*(Math\\.pow\\(\\s*difference\\s*,\\s*2\\s*\\)|difference\\s*\\*\\*\\s*2)\\s*;?\\s*return\\s+acc\\s*\\+\\s*squared\\s*;?\\s*\\}';
const VAR_HEAD = 'variance\\s*=\\s*array\\.reduce\\(\\s*' + opener('acc\\s*,\\s*el') + '\\s*';

/* The authors page workshop fetched freeCodeCamp's list of its news writers. NGG's sandbox has no network, and a
   list of real people is not ours to copy, so the workshop gets twenty made-up writers instead: same fields
   (author, image, url, bio), pictures drawn as small SVG badges, links to example.org (a name kept for examples).
   Bios run past 50 characters where the workshop's shortening step needs them to. */
const WRITERS = [
  ['Adaeze Okafor', 'Writes about building small web apps with nothing but HTML, CSS and a little JavaScript.'],
  ['Tunde Bakare', 'Explains how computers store numbers, and why 0.1 + 0.2 is not quite 0.3.'],
  ['Chiamaka Eze', 'Loves CSS grid and draws a new layout every week.'],
  ['Ibrahim Musa', 'Teaches beginners to read error messages calmly, one line at a time.'],
  ['Funmilayo Adeyemi', 'Builds games in the browser and writes up how each one works.'],
  ['Emeka Nwosu', 'Short notes on clean code.'],
  ['Zainab Bello', 'Writes about accessibility: making pages that everyone can use, with or without a mouse.'],
  ['Segun Oladipo', 'Turns maths puzzles into JavaScript functions and tests every one of them.'],
  ['Ngozi Umeh', 'Covers fetch, promises and how data travels from a server to your page.'],
  ['Kelechi Obi', 'Writes about colour, contrast and picking palettes that are easy to read.'],
  ['Aisha Lawal', 'Shares one keyboard shortcut a week.'],
  ['Chidi Anozie', 'Explains arrays and objects with everyday examples like shopping lists and school timetables.'],
  ['Bisi Ajayi', 'Writes step-by-step guides to responsive design, from phones to large screens.'],
  ['Yusuf Garba', 'Builds tiny tools for teachers and explains the code behind each one.'],
  ['Halima Sani', 'Writes about regular expressions without the fear.'],
  ['Obinna Ike', 'Covers debugging: finding the one line that is wrong in a hundred that are right.'],
  ['Ronke Fashola', 'Writes about forms: labels, inputs and checking what people type before it is sent.'],
  ['Danjuma Audu', 'Explains how the web works, from typing an address to seeing a page.'],
  ['Efe Omoregie', 'Writes short stories about programmers solving everyday problems with code.'],
  ['Kemi Adebayo', 'Teaches functional programming with spreadsheets, maps and filters.'],
];
const COLOURS = ['#1d6b4f', '#7a3e9d', '#b2541a', '#1f5f99', '#9b2335'];
const badge = (name, i) => 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="32" fill="${COLOURS[i % COLOURS.length]}"/><text x="32" y="40" font-family="sans-serif" font-size="22" fill="#fff" text-anchor="middle">${name.split(' ').map(p => p[0]).join('')}</text></svg>`);
const AUTHORS = JSON.stringify(WRITERS.map(([author, bio], i) => ({ author, image: badge(author, i),
  url: 'https://example.org/writers/' + author.toLowerCase().replace(/\s+/g, '-'), bio })));

module.exports = {
  'learn-fetch-and-promises-by-building-an-fcc-authors-page': {
    mocks: { 'https://cdn.freecodecamp.org/curriculum/news-author-page/authors.json': AUTHORS },
    steps: {},
  },

  'learn-html-forms-by-building-a-registration-form': { steps: {
    45: { hints: { 0: { js: "const s = new __helpers.CSSHelp(document).getStyle('fieldset');\nassert(s && (/(none)|(0px)/.test(s.border) || s.borderTopStyle === 'none' || s.borderTopWidth === '0px'));",
      why: 'Current browsers write `border: none` back as an empty `border` value; this reads the border\'s style and width instead.' } } },
    47: { hints: { 1: { js: "const s = new __helpers.CSSHelp(document).getStyle('fieldset:last-of-type');\nassert(s && (['none', 'medium none', 'medium'].includes(s.borderBottom) || s.borderBottomStyle === 'none'));",
      why: 'Current browsers write `border-bottom: none` back differently; this also reads the bottom border\'s style.' } } },
  } },

  'learn-advanced-array-methods-by-building-a-statistics-calculator': { steps: {
    12: { hints: { 0: { js: m('getMean.toString()', 'array\\.reduce\\(\\s*' + SUM + '\\s*,\\s*0\\s*\\)'), why: 'The original needed a `;` inside a one-line arrow function, which cannot have one.' } } },
    15: { hints: {
      2: { js: m('getMean.toString()', 'array\\.reduce\\(\\s*' + SUM + '\\s*,\\s*0\\s*\\)'), why: 'The original needed a `;` inside a one-line arrow function, which cannot have one.' },
      3: { js: m('getMean.toString()', 'array\\.reduce\\(\\s*' + SUM + '\\s*,\\s*0\\s*\\)\\s*\\/\\s*array\\.length'), why: 'The original needed a `;` inside a one-line arrow function, which cannot have one.' } } },
    19: { hints: { 2: { js: m('getMedian.toString()', '\\(\\s*array\\s*\\)\\s*(=>\\s*)?\\{\\s*\\}'), why: 'The original refused every arrow function, the form the step asks for.' } } },
    25: { hints: { 2: { js: m('getMode.toString()', '\\(\\s*array\\s*\\)\\s*(=>\\s*)?\\{\\s*\\}'), why: 'The original refused every arrow function, the form the step asks for.' } } },
    30: { hints: {
      1: { js: m('getMode.toString()', 'highest\\s*=\\s*Object\\.keys\\(\\s*counts\\s*\\)\\.sort\\(\\s*' + opener('a\\s*,\\s*b')), why: ARROW },
      2: { js: m('getMode.toString()', 'highest\\s*=\\s*Object\\.keys\\(\\s*counts\\s*\\)\\.sort\\(\\s*' + cb('a\\s*,\\s*b', 'counts\\[\\s*b\\s*\\]\\s*-\\s*counts\\[\\s*a\\s*\\]') + '\\s*\\)'), why: ARROW },
      3: { js: m('getMode.toString()', 'highest\\s*=\\s*Object\\.keys\\(\\s*counts\\s*\\)\\.sort\\(\\s*' + cb('a\\s*,\\s*b', 'counts\\[\\s*b\\s*\\]\\s*-\\s*counts\\[\\s*a\\s*\\]') + '\\s*\\)\\s*\\[\\s*0\\s*\\]'), why: ARROW } } },
    32: { hints: {
      1: { js: m('getMode.toString()', 'mode\\s*=\\s*Object\\.keys\\(\\s*counts\\s*\\)\\.filter\\(\\s*' + opener('el')), why: ARROW },
      2: { js: m('getMode.toString()', 'mode\\s*=\\s*Object\\.keys\\(\\s*counts\\s*\\)\\.filter\\(\\s*' + cb('el', 'counts\\[\\s*el\\s*\\]\\s*===\\s*counts\\[\\s*highest\\s*\\]')), why: ARROW } } },
    38: { hints: {
      2: { js: m('getVariance.toString()', 'differences\\s*=\\s*array\\.map\\(\\s*' + opener('el')), why: ARROW },
      3: { js: m('getVariance.toString()', 'differences\\s*=\\s*array\\.map\\(\\s*' + cb('el', 'el\\s*-\\s*mean')), why: ARROW } } },
    39: { hints: {
      2: { js: m('getVariance.toString()', 'squaredDifferences\\s*=\\s*differences\\.map\\(\\s*' + opener('el')), why: ARROW },
      3: { js: m('getVariance.toString()', 'squaredDifferences\\s*=\\s*differences\\.map\\(\\s*' + cb('el', '(Math\\.pow\\(\\s*el\\s*,\\s*2\\s*\\)|el\\s*\\*\\*\\s*2|el\\s*\\*\\s*el)')),
        why: ARROW + ' It also accepts `el ** 2`, the operator the step itself teaches.' } } },
    40: { hints: {
      2: { js: m('getVariance.toString()', 'sumSquaredDifferences\\s*=\\s*squaredDifferences\\.reduce\\(\\s*' + opener('acc\\s*,\\s*el')), why: ARROW },
      3: { js: m('getVariance.toString()', 'sumSquaredDifferences\\s*=\\s*squaredDifferences\\.reduce\\(\\s*' + SUM + '\\s*,\\s*0\\s*\\)'), why: ARROW } } },
    41: { hints: {
      5: { js: m('getVariance.toString()', VAR_HEAD), why: ARROW },
      6: { js: m('getVariance.toString()', VAR_HEAD + '\\{\\s*\\}'), why: ARROW },
      7: { js: m('getVariance.toString()', VAR_HEAD + '\\{\\s*\\}\\s*,\\s*0\\s*\\)'), why: ARROW } } },
    42: { hints: {
      0: { js: m('getVariance.toString()', VAR_HEAD + '\\{\\s*(var|let|const)\\s+difference\\s*='), why: ARROW + ' It also accepts `const`, which the workshop uses everywhere else.' },
      1: { js: m('getVariance.toString()', VAR_HEAD + '\\{\\s*(var|let|const)\\s+difference\\s*=\\s*el\\s*-\\s*mean'), why: ARROW + ' It also accepts `const`.' },
      2: { js: m('getVariance.toString()', VAR_HEAD + '\\{\\s*(var|let|const)\\s+difference\\s*=\\s*el\\s*-\\s*mean\\s*;?\\s*(var|let|const)\\s+squared\\s*='), why: ARROW + ' It also accepts `const`.' },
      3: { js: m('getVariance.toString()', VAR_HEAD + '\\{\\s*(var|let|const)\\s+difference\\s*=\\s*el\\s*-\\s*mean\\s*;?\\s*(var|let|const)\\s+squared\\s*=\\s*(Math\\.pow\\(\\s*difference\\s*,\\s*2\\s*\\)|difference\\s*\\*\\*\\s*2)'),
        why: ARROW + ' It also accepts `const` and `difference ** 2`.' },
      4: { js: m('getVariance.toString()', VAR_HEAD + VAR_BODY), why: ARROW + ' It also accepts `const` and `difference ** 2`.' },
      5: { js: m('getVariance.toString()', VAR_HEAD + VAR_BODY + '\\s*,\\s*0\\s*\\)'), why: ARROW + ' It also accepts `const` and `difference ** 2`.' } } },
    43: { hints: { 0: { js: m('getVariance.toString()', VAR_HEAD + VAR_BODY + '\\s*,\\s*0\\s*\\)\\s*\\/\\s*array\\.length'), why: ARROW + ' It also accepts `const` and `difference ** 2`.' } } },
    50: { hints: { 2: { js: m('getMedian.toString()', 'array\\.slice\\(\\)\\.sort\\(\\s*' + cb('a\\s*,\\s*b', 'a\\s*-\\s*b')), why: ARROW } } },
  } },

  'learn-basic-algorithmic-thinking-by-building-a-number-sorter': { steps: {
    2: { hints: { 4: { js: m('sortInputArray.toString()', '\\(\\s*event\\s*\\)\\s*(=>\\s*)?\\{\\s*\\}'), why: 'The original refused every arrow function, the form the step asks for.' } } },
  } },

  'learn-basic-javascript-by-building-a-role-playing-game': { steps: {
    38: { hints: { 3: emptyFn('goStore') } },
    46: { hints: { 3: emptyFn('buyHealth'), 4: emptyFn('buyWeapon'), 5: emptyFn('goTown') } },
    50: { hints: { 2: emptyFn('update', 'location') } },
    59: { hints: { 7: emptyFn('goTown'), 8: emptyFn('goStore') } },
    69: { hints: { 2: emptyFn('fightSlime'), 3: emptyFn('fightBeast') } },
    105: { hints: {
      2: { js: "assert.match(sellWeapon.toString(), /text\\.innerText\\s*=\\s*('|\")You sold a\\s\\1\\s*\\+\\s*currentWeapon/);", why: 'The original asked for `_currentWeapon`, with an underscore the step never mentions.' },
      3: { js: "assert.match(sellWeapon.toString(), /text\\.innerText\\s*=\\s*('|\")You sold a \\1\\s*\\+\\s*currentWeapon\\s*\\+\\s*('|\")\\.\\2/);", why: 'The original asked for `_currentWeapon`, with an underscore the step never mentions.' } } },
    135: { hints: { 0: { text: 'Your `lose` function should call `update` with the sixth location, `locations[5]`.',
      js: "assert.match(lose.toString(), /update\\(\\s*locations\\s*\\[\\s*5\\s*\\]\\s*\\)/);",
      why: 'The snapshot had an empty placeholder check here, so any answer passed.' } } },
        144: { hints: { 1: { js: "assert.match(getMonsterAttackValue.toString(), /\\(?\\s*level\\s*\\*\\s*5\\s*\\)?\\s*-\\s*\\(?\\s*Math\\.floor\\(\\s*Math\\.random\\(\\)\\s*\\*\\s*xp\\s*\\)\\s*\\)?/);",
      why: 'The original read the brackets in `(level * 5)` as a regex group, so it refused the equation exactly as the step writes it.' } } },
  } },

  'learn-data-structures-by-building-a-shopping-cart': { steps: {
    18: { hints: {
      2: { js: "const cart = new ShoppingCart();\n" + m('cart.addItem.toString()', 'products\\.find\\(\\s*(function\\s*\\(|\\(?\\s*\\w+\\s*\\)?\\s*=>)'), why: ARROW },
      3: { js: "const cart = new ShoppingCart();\n" + m('cart.addItem.toString()', 'products\\.find\\(\\s*' + opener('item')), why: ARROW },
      4: { js: "const cart = new ShoppingCart();\n" + m('cart.addItem.toString()', 'products\\.find\\(\\s*' + cb('item', 'item\\.id\\s*===\\s*id')), why: ARROW } } },
    22: { hints: {
      2: { js: "const cart = new ShoppingCart();\n" + m('cart.addItem.toString()', 'this\\.items\\.forEach\\(\\s*(function\\s*\\(|\\(?\\s*\\w+\\s*\\)?\\s*=>)'), why: ARROW },
      3: { js: "const cart = new ShoppingCart();\n" + m('cart.addItem.toString()', 'this\\.items\\.forEach\\(\\s*' + opener('dessert')), why: ARROW },
      4: { js: "const cart = new ShoppingCart();\n" + m('cart.addItem.toString()', 'this\\.items\\.forEach\\(\\s*' + opener('dessert') + '\\s*\\{\\s*\\}'), why: ARROW } } },
  } },

  'learn-functional-programming-by-building-a-spreadsheet': { steps: {
    29: { hints: { 0: { js: "const s = applyFn.toString().replace(/\\s/g, '');\nassert(['var', 'let', 'const'].some(k => s.includes(k + 'regex=/([a-z]*)\\\\(([0-9.,]*)\\\\)(?!.*\\\\()/i')));",
      why: 'The original needed `var regex`; the workshop declares it with `const`, as the next step shows.' } } },
    30: { verify: [{ file: 'index.html', find: '  const toNumberList = args => args.split(",");\n}', replace: '  const toNumberList = args => args.split(",");\n  return toNumberList;\n}' }] },
    63: { seed: [{ file: 'index.html', find: 'const elemValue = n => c => document.getElementById(c + n).value;', replace: 'const elemValue = n => (c => document.getElementById(c + n).value);' }],
      why: 'The step asks the learner to remove the brackets around the inner function, but its starting code had them removed already; they are put back so the step has its work to do.' },
    141: { passesAtStart: 'The closing step: it congratulates the learner and asks for no change.' },
        131: { hints: { 0: { js: "assert(\n  /constmedian=nums=>\\{constsorted=nums\\.slice\\(\\)\\.sort\\(\\((.+),(.+)\\)=>\\1-\\2\\);?constlength=sorted\\.length;?constmiddle=(sorted\\.)?length\\/2-1/.test(\n    code.replace(/\\s/g, '')\n  )\n);",
      why: 'Also accepts `sorted.length / 2 - 1`, the form the next step itself uses.' } } },
  } },
};
