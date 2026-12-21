/* NGG project: The Change Machine — JavaScript problem solving with naira.
   Owner: the NGG owner. Version date: 12 Dec 2026. Rules for writing a project: tools/ngg-projects/README.md. */
'use strict';

const S1 = `// A shopkeeper needs help giving change.
// Write a function called changeDue(price, paid).
// It gives back (returns) how much change the customer gets.

function changeDue(price, paid) {

}
`;
const C1a = `function changeDue(price, paid) {
  if (paid < price) {
    return "You need ₦" + (price - paid) + " more.";
  }
  return paid - price;
}
`;
const C1b = `const changeDue = (price, paid) => {
  const left = paid - price;
  return left >= 0 ? left : \`Not enough money: ₦\${-left} short\`;
};
`;
const N2a = C1a + `
const NOTES = [1000, 500, 200, 100, 50, 20, 10, 5];

function notesFor(amount) {
  if (amount < 0 || amount % 5 !== 0) return null;
  const out = [];
  for (const note of NOTES) {
    while (amount >= note) {
      out.push(note);
      amount -= note;
    }
  }
  return out;
}
`;
// A different way: count how many of each note with division, smallest first, then reverse.
const N2b = C1b + `
function notesFor(amount) {
  if (!Number.isInteger(amount) || amount < 0 || amount % 5) return null;
  let result = [];
  [1000, 500, 200, 100, 50, 20, 10, 5].forEach(function (n) {
    const count = Math.floor(amount / n);
    amount = amount % n;
    for (let i = 0; i < count; i++) result.push(n);
  });
  return result.reverse();
}
`;
const D3a = N2a + `
// Try the biggest note we can, and if that leads nowhere, take it back and try a smaller one.
function notesFrom(amount, drawer) {
  const have = Object.assign({}, drawer);
  const kinds = Object.keys(have).map(Number).sort((a, b) => b - a);
  function go(left, from) {
    if (left === 0) return [];
    for (let i = from; i < kinds.length; i++) {
      const n = kinds[i];
      if (n <= left && have[n] > 0) {
        have[n]--;
        const rest = go(left - n, i);
        have[n]++;
        if (rest) return [n].concat(rest);
      }
    }
    return null;
  }
  return go(amount, 0);
}
`;
// A different way: for every amount from 0 up, remember one way to make it (a table), without using a note twice too many.
const D3b = N2b + `
function notesFrom(amount, drawer) {
  let ways = { 0: [] };
  for (const key of Object.keys(drawer)) {
    const note = Number(key);
    for (let k = 0; k < drawer[key]; k++) {
      const next = Object.assign({}, ways);
      for (const made of Object.keys(ways)) {
        const total = Number(made) + note;
        if (total <= amount && !(total in next)) next[total] = ways[made].concat(note);
      }
      ways = next;
    }
  }
  return ways[amount] || null;
}
`;
const PAGE = `<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="utf-8">
    <title>Change Machine</title>
  </head>
  <body>
    <h1>Change Machine</h1>

    <script src="script.js"></script>
  </body>
</html>
`;
const P4a = `<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="utf-8">
    <title>Change Machine</title>
  </head>
  <body>
    <h1>Change Machine</h1>
    <label for="price">Price (₦)</label>
    <input id="price" type="number">
    <label for="paid">Money paid (₦)</label>
    <input id="paid" type="number">
    <button id="go" type="button">Work out the change</button>
    <output id="result" aria-live="polite"></output>
    <script src="script.js"></script>
  </body>
</html>
`;
const J4a = D3a + `
document.getElementById("go").addEventListener("click", function () {
  const priceText = document.getElementById("price").value;
  const paidText = document.getElementById("paid").value;
  const out = document.getElementById("result");
  if (priceText === "" || paidText === "") {
    out.textContent = "Type the price and the money paid first.";
    return;
  }
  const change = changeDue(Number(priceText), Number(paidText));
  if (typeof change === "string") {
    out.textContent = change;
    return;
  }
  const notes = notesFor(change);
  out.textContent = "Change: ₦" + change + (notes && notes.length ? " — give " + notes.join(", ") : "");
});
`;
const P4b = `<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="utf-8">
    <title>Change Machine</title>
  </head>
  <body>
    <h1>Change Machine</h1>
    <form id="shop">
      <label>How much is it? <input name="price" inputmode="numeric"></label>
      <label>How much did they pay? <input name="paid" inputmode="numeric"></label>
      <button>Count the change</button>
    </form>
    <p id="answer" role="status"></p>
    <script src="script.js"></script>
  </body>
</html>
`;
const J4b = D3b + `
const form = document.getElementById("shop");
form.addEventListener("submit", event => {
  event.preventDefault();
  const answer = document.getElementById("answer");
  const price = parseInt(form.price.value, 10);
  const paid = parseInt(form.paid.value, 10);
  if (Number.isNaN(price) || Number.isNaN(paid)) {
    answer.textContent = "Please type both amounts as numbers.";
  } else {
    const c = changeDue(price, paid);
    answer.textContent = typeof c === "number" ? \`₦\${c} change: \${(notesFor(c) || []).join(" + ")}\` : c;
  }
});
`;

const changeRight = {
  id: 'right-change', name: 'The change is right',
  why: 'A shop that gives the wrong change loses money or loses customers. We try your function on prices you have not seen.',
  check: P => {
    const r = P.rng(7), cases = [[500, 1000], [1250, 2000], [300, 300], [0, 50], [999, 1000]];
    for (let i = 0; i < 12; i++) { const p = P.int(r, 1, 9000); cases.push([p, p + P.int(r, 0, 5000)]); }
    cases.forEach(c => {
      const got = P.call('changeDue', c);
      if (got === undefined) P.fail('changeDue(' + c.join(', ') + ') gave back nothing. Did you use  return ?');
      if (got !== c[1] - c[0]) P.fail('changeDue(' + c.join(', ') + ') gave ' + P.show(got) + '. The change is ₦' + (c[1] - c[0]) + '.');
    });
  },
};

module.exports = {
  slug: 'change-machine',
  title: 'The Change Machine',
  skill: 'JavaScript: functions, loops and a tricky puzzle',
  icon: 'ph-coins',
  kind: 'js',
  level: 2,
  intro: 'Help a shopkeeper give the right change in naira notes. You will write functions that work for **any** price — not just the examples — and a page the shopkeeper can use. Your code can look completely different from a friend\'s and still pass: the checks test what your code **does**, on cases you have not seen.',
  missions: [
    {
      title: 'How much change?',
      problem: 'Write `changeDue(price, paid)`. It gives back the change as a number.\n\nBut what if the customer has **not paid enough**? A negative number of naira is not real money. In that case give back a **message** (text) that says how much more they need.\n\nTry it in the Console: `console.log(changeDue(500, 1000))`.',
      files: { 'script.js': S1 },
      principles: [
        changeRight,
        {
          id: 'short', name: 'Not enough money gets a message, not a minus number',
          why: '"-200" is not something a shopkeeper can hand over. "You need ₦200 more" is something a person understands.',
          check: P => {
            [[1000, 800], [450, 0], [2500, 1000]].forEach(c => {
              const got = P.call('changeDue', c), need = c[0] - c[1];
              if (typeof got !== 'string') P.fail('changeDue(' + c.join(', ') + ') gave ' + P.show(got) + '. When the money is short, give back a message (text in quotes).');
              if (got.indexOf(String(need)) < 0) P.fail('changeDue(' + c.join(', ') + ') said ' + P.show(got) + '. Say how much more is needed: ₦' + need + '.');
            });
          },
        },
      ],
      think: [
        'Work one out on paper: the price is ₦500 and they pay ₦1,000. What did you do to get the change?',
        'How can your function tell the two situations apart — enough money, and not enough?',
        'A message is text. How do you join words and a number into one piece of text?',
      ],
      reason: 'How did your function decide between giving a number and giving a message? Why is a message better than a minus number?',
      solutions: [{ 'script.js': C1a }, { 'script.js': C1b }],
      wrong: [
        { fails: 'right-change', note: 'subtracts the wrong way', files: { 'script.js': 'function changeDue(price, paid) { return price - paid; }\n' } },
        { fails: 'short', note: 'minus number when short', files: { 'script.js': 'function changeDue(price, paid) { return paid - price; }\n' } },
        { fails: 'right-change', note: 'prints instead of returning', files: { 'script.js': 'function changeDue(price, paid) { console.log(paid - price); }\n' } },
        { fails: 'short', note: 'message without the amount', files: { 'script.js': 'function changeDue(price, paid) { return paid < price ? "Not enough" : paid - price; }\n' } },
      ],
    },
    {
      title: 'Which notes?',
      problem: 'Now the shopkeeper needs to know **which notes** to hand over. Write `notesFor(amount)`. It gives back a list (an array) of notes, like `[1000, 200, 50]` for ₦1,250.\n\nThe notes are **₦1000, ₦500, ₦200, ₦100, ₦50, ₦20, ₦10 and ₦5**.\n\nUse **as few notes as you can**. If the amount cannot be made from these notes (like ₦37), give back `null`.',
      principles: [
        {
          id: 'adds-up', name: 'The notes add up to the amount',
          why: 'If the notes add up to more or less, someone loses money.',
          check: P => {
            const r = P.rng(11), cases = [0, 5, 35, 1250, 1995, 3880];
            for (let i = 0; i < 15; i++) cases.push(P.int(r, 1, 2000) * 5);
            cases.forEach(a => {
              const got = P.call('notesFor', [a]);
              if (!Array.isArray(got)) P.fail('notesFor(' + a + ') gave ' + P.show(got) + '. Give back a list of notes, like [100, 50].');
              const sum = got.reduce((s, n) => s + n, 0);
              if (sum !== a) P.fail('notesFor(' + a + ') gave ' + P.show(got) + ', which adds up to ₦' + sum + ', not ₦' + a + '.');
            });
          },
        },
        {
          id: 'real-notes', name: 'Only real naira notes',
          why: 'There is no ₦300 note. The shopkeeper can only hand over notes that exist.',
          check: P => {
            const ok = [1000, 500, 200, 100, 50, 20, 10, 5];
            [5, 30, 300, 2715, 4995].forEach(a => {
              const got = P.call('notesFor', [a]);
              (Array.isArray(got) ? got : []).forEach(n => { if (ok.indexOf(n) < 0) P.fail('notesFor(' + a + ') used ' + P.show(n) + ', which is not a naira note.'); });
            });
          },
        },
        {
          id: 'fewest', name: 'As few notes as possible',
          why: 'Fewer notes means less counting, fewer mistakes, and small notes saved for other customers. Any method is fine — it only has to reach the fewest.',
          check: P => {
            const NOTES = [1000, 500, 200, 100, 50, 20, 10, 5];
            const best = a => { const b = [0]; for (let x = 1; x <= a; x++) { b[x] = Infinity; NOTES.forEach(n => { if (n <= x && b[x - n] + 1 < b[x]) b[x] = b[x - n] + 1; }); } return b[a]; };
            const r = P.rng(5), cases = [40, 90, 400, 1395, 2880];
            for (let i = 0; i < 12; i++) cases.push(P.int(r, 1, 800) * 5);
            cases.forEach(a => {
              const got = P.call('notesFor', [a]);
              if (Array.isArray(got) && got.length > best(a)) P.fail('notesFor(' + a + ') used ' + got.length + ' notes: ' + P.show(got) + '. It can be done with ' + best(a) + '.');
            });
          },
        },
        {
          id: 'impossible', name: 'Says when it cannot be done',
          why: 'Quietly giving a wrong answer is worse than saying "this cannot be paid in notes". null means "no answer".',
          check: P => {
            [37, 1, 1003, -50].forEach(a => {
              const got = P.call('notesFor', [a]);
              if (got !== null) P.fail('notesFor(' + a + ') gave ' + P.show(got) + '. No set of naira notes makes ₦' + a + ', so give back null.');
            });
          },
        },
      ],
      think: [
        'Make ₦1,250 by hand with play money. Which note did you reach for first, and why?',
        'After you take one note, the amount left is smaller. What do you do with the amount left? When do you stop?',
        'How can you tell, before you start, that ₦37 can never be made from these notes?',
      ],
      reason: 'Explain how your function picks the notes. Why does your way end up with the fewest notes?',
      solutions: [{ 'script.js': N2a }, { 'script.js': N2b }],
      wrong: [
        { fails: 'fewest', note: 'only ₦5 notes', files: { 'script.js': C1a + 'function notesFor(a) { if (a < 0 || a % 5) return null; const o = []; for (let i = 0; i < a / 5; i++) o.push(5); return o; }\n' } },
        { fails: 'real-notes', note: 'invents notes', files: { 'script.js': C1a + 'function notesFor(a) { if (a < 0 || a % 5) return null; return a ? [a] : []; }\n' } },
        { fails: 'impossible', note: 'never says null', files: { 'script.js': N2a.replace('if (amount < 0 || amount % 5 !== 0) return null;', '') } },
        { fails: 'adds-up', note: 'skips the small notes', files: { 'script.js': N2a.replace('[1000, 500, 200, 100, 50, 20, 10, 5]', '[1000, 500, 200, 100]') } },
      ],
    },
    {
      title: 'The drawer runs out',
      problem: '⭐ **Puzzle mission.** Real drawers run out of notes. Write `notesFrom(amount, drawer)`. The drawer says how many of each note there are, like `{ 1000: 2, 500: 0, 200: 5, 50: 3 }`.\n\nGive back notes that add up to the amount, using **only notes the drawer has**. If it truly cannot be done, give back `null`.\n\nWatch out: ₦600 from `{ 500: 1, 200: 3 }`. Taking the ₦500 first leaves ₦100, and there is no ₦100 note. But it **can** be done another way. Your function must find a way whenever there is one.',
      principles: [
        {
          id: 'from-drawer', name: 'Only notes the drawer really has',
          why: 'You cannot hand over a note that is not in the drawer.',
          check: P => {
            const r = P.rng(3), K = [1000, 500, 200, 100, 50, 20, 10, 5];
            for (let i = 0; i < 25; i++) {
              const d = {}; K.forEach(k => { if (r() < 0.7) d[k] = P.int(r, 0, 3); });
              const a = P.int(r, 1, 400) * 5, got = P.call('notesFrom', [a, Object.assign({}, d)]);
              if (got === null) continue;
              if (!Array.isArray(got)) P.fail('notesFrom(' + a + ', ' + P.show(d) + ') gave ' + P.show(got) + '. Give back a list of notes, or null.');
              const used = {}; got.forEach(n => { used[n] = (used[n] || 0) + 1; });
              Object.keys(used).forEach(n => { if (used[n] > (d[n] || 0)) P.fail('notesFrom(' + a + ', ' + P.show(d) + ') used ' + used[n] + ' × ₦' + n + ', but the drawer has ' + (d[n] || 0) + '.'); });
              const sum = got.reduce((s, n) => s + n, 0);
              if (sum !== a) P.fail('notesFrom(' + a + ', ' + P.show(d) + ') gave notes adding up to ₦' + sum + '.');
            }
          },
        },
        {
          id: 'finds-a-way', name: 'Finds a way whenever there is one',
          why: 'Saying "no change" when the drawer could make it loses the shop a sale. This is the puzzle: the biggest-note-first idea is not always enough.',
          check: P => {
            const can = (a, d) => { const ks = Object.keys(d).map(Number); let s = { 0: 1 }; ks.forEach(k => { for (let c = 0; c < (d[k] || 0); c++) { const t = Object.assign({}, s); Object.keys(s).forEach(x => { if (+x + k <= a) t[+x + k] = 1; }); s = t; } }); return !!s[a]; };
            const tough = [[600, { 500: 1, 200: 3 }], [60, { 50: 1, 20: 3 }], [1200, { 1000: 1, 500: 0, 200: 6 }], [400, { 500: 2, 200: 2 }]];
            const r = P.rng(9), K = [1000, 500, 200, 100, 50, 20, 10, 5];
            for (let i = 0; i < 25; i++) { const d = {}; K.forEach(k => { if (r() < 0.6) d[k] = P.int(r, 0, 3); }); tough.push([P.int(r, 1, 300) * 5, d]); }
            tough.forEach(c => {
              if (!can(c[0], c[1])) return;
              const got = P.call('notesFrom', [c[0], Object.assign({}, c[1])]);
              if (got === null || !Array.isArray(got)) P.fail('notesFrom(' + c[0] + ', ' + P.show(c[1]) + ') said it cannot be done, but it can. Keep looking when your first try gets stuck.');
            });
          },
        },
        {
          id: 'says-no', name: 'Says null when it truly cannot be done',
          why: 'If the drawer cannot make the amount, pretending it can would short-change the customer.',
          check: P => {
            [[300, { 500: 3 }], [25, { 20: 2, 10: 0 }], [1000, {}], [35, { 5: 6 }]].forEach(c => {
              const got = P.call('notesFrom', [c[0], Object.assign({}, c[1])]);
              if (got !== null) P.fail('notesFrom(' + c[0] + ', ' + P.show(c[1]) + ') gave ' + P.show(got) + '. That drawer cannot make ₦' + c[0] + ', so give back null.');
            });
          },
        },
        {
          id: 'drawer-unchanged', name: 'Does not change the drawer it was given',
          why: 'Your function was asked a question ("can you make this?"). It should not quietly take notes out of the real drawer — other code still needs the true counts.',
          check: P => {
            const d = { 1000: 1, 200: 3, 50: 2, 5: 4 }, before = JSON.stringify(d);
            P.call('notesFrom', [650, d]); P.call('notesFrom', [5000, d]);
            if (JSON.stringify(d) !== before) P.fail('After notesFrom, the drawer changed from ' + before + ' to ' + JSON.stringify(d) + '. Work on a copy.');
          },
        },
      ],
      think: [
        'Try ₦600 from `{ 500: 1, 200: 3 }` with play money. When taking the ₦500 led nowhere, what did you do?',
        'Can you write the idea as: "try a note; if the rest cannot be made, put it back and try the next note"? A function that calls itself does this neatly.',
        'Another way: start from ₦0 and list every amount you can make as you add notes one by one. Is your amount on the list?',
      ],
      reason: 'Explain how your function avoids getting stuck when the biggest note first does not work. How do you know it never gives up too early?',
      solutions: [{ 'script.js': D3a }, { 'script.js': D3b }],
      wrong: [
        { fails: 'finds-a-way', note: 'greedy only', files: { 'script.js': N2a + 'function notesFrom(a, d) { const h = Object.assign({}, d), o = []; [1000,500,200,100,50,20,10,5].forEach(n => { while (a >= n && h[n] > 0) { o.push(n); a -= n; h[n]--; } }); return a === 0 ? o : null; }\n' } },
        { fails: 'drawer-unchanged', note: 'takes notes out of the real drawer', files: { 'script.js': N2a + 'function notesFrom(a, d) { const o = []; [1000,500,200,100,50,20,10,5].forEach(n => { while (a >= n && d[n] > 0) { o.push(n); a -= n; d[n]--; } }); return a === 0 ? o : null; }\n' } },
        { fails: 'from-drawer', note: 'ignores the drawer', files: { 'script.js': N2a + 'function notesFrom(a, d) { return notesFor(a); }\n' } },
      ],
    },
    {
      title: 'The shop counter page',
      problem: 'Make a page the shopkeeper can use. It needs a box for the **price**, a box for the **money paid**, a **button**, and a place where the answer appears.\n\nWire it up in script.js with your functions. What should happen if a box is left empty?',
      add: { 'index.html': PAGE },
      principles: [
        {
          id: 'labels', name: 'Every box has a label',
          why: 'A label tells everyone — and screen readers — what to type. Tapping the label also puts the cursor in the box.',
          check: P => {
            const boxes = P.all('input:not([type=hidden]):not([type=submit]):not([type=button])');
            if (boxes.length < 2) P.fail('We found ' + boxes.length + ' input box' + (boxes.length === 1 ? '' : 'es') + '. You need one for the price and one for the money paid.');
            boxes.forEach((b, i) => { if (!P.labelOf(b)) P.fail('Box ' + (i + 1) + ' has no label. Use <label for="…"> or put the box inside a <label>.'); });
          },
        },
        {
          id: 'works', name: 'It works when you press the button',
          why: 'The page is only useful if a real person can type and press.',
          check: P => {
            const boxes = P.all('input:not([type=hidden]):not([type=submit]):not([type=button])');
            const btn = P.all('button, input[type=submit], input[type=button]')[0];
            if (boxes.length < 2 || !btn) P.fail('We need two boxes and a button to try it.');
            const before = P.pageText();
            P.type(boxes[0], '1500'); P.type(boxes[1], '5000'); btn.click();
            const after = P.pageText();
            if (after === before || after.indexOf('3500') < 0 && after.indexOf('3,500') < 0) P.fail('We typed price 1500 and paid 5000, then pressed the button. The page did not show the change, ₦3500.');
          },
        },
        {
          id: 'announced', name: 'The answer is announced',
          why: 'A screen reader does not notice new text appearing unless the place it appears in is an <output>, or has role="status" or aria-live. Then it reads the answer out.',
          check: P => {
            const live = P.all('output, [role=status], [role=alert], [aria-live]');
            if (!live.length) P.fail('We found no <output>, role="status" or aria-live place for the answer.');
            const boxes = P.all('input:not([type=hidden]):not([type=submit]):not([type=button])'), btn = P.all('button, input[type=submit], input[type=button]')[0];
            if (boxes.length >= 2 && btn) { P.type(boxes[0], '200'); P.type(boxes[1], '1000'); btn.click(); }
            if (!live.some(l => /800/.test(P.text(l)))) P.fail('The answer (₦800 for price 200, paid 1000) did not appear inside your announced place.');
          },
        },
        {
          id: 'empty', name: 'Empty boxes get a helpful message',
          why: 'People press buttons too early all the time. "NaN" or "undefined" scares them; "Type the price first" helps them.',
          check: P => {
            const boxes = P.all('input:not([type=hidden]):not([type=submit]):not([type=button])'), btn = P.all('button, input[type=submit], input[type=button]')[0];
            if (boxes.length < 2 || !btn) P.fail('We need two boxes and a button to try it.');
            P.type(boxes[0], ''); P.type(boxes[1], ''); btn.click();
            const t = P.pageText();
            if (/NaN|undefined|null|Infinity/.test(t)) P.fail('With both boxes empty, the page shows "' + (t.match(/NaN|undefined|null|Infinity/) || [''])[0] + '". Show a message that says what to do.');
          },
        },
      ],
      think: [
        'List what the person sees, from top to bottom. Which tags make each part?',
        'When the button is pressed, what has to happen, step by step? Read the boxes, then…?',
        'What does `Number("")` give? How can your code notice an empty box before doing sums?',
      ],
      reason: 'Why did you choose the way your page shows the answer? What did you do so it works for someone who cannot see the screen?',
      solutions: [{ 'script.js': J4a, 'index.html': P4a }, { 'script.js': J4b, 'index.html': P4b }],
      wrong: [
        { fails: 'labels', note: 'placeholder instead of label', files: { 'script.js': J4a, 'index.html': P4a.replace(/<label[^>]*>[^<]*<\/label>\s*/g, '') } },
        { fails: 'announced', note: 'plain div for the answer', files: { 'script.js': J4a, 'index.html': P4a.replace('<output id="result" aria-live="polite"></output>', '<div id="result"></div>') } },
        { fails: 'empty', note: 'NaN on empty', files: { 'script.js': J4b.replace('if (Number.isNaN(price) || Number.isNaN(paid))', 'if (false)'), 'index.html': P4b } },
        { fails: 'works', note: 'button not wired', files: { 'script.js': D3a, 'index.html': P4a } },
      ],
    },
  ],
};
