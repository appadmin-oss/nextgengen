/* NGG project: Market Price Board — data in a table people can read, then a little JavaScript on top.
   Owner: the NGG owner. Version date: 12 Dec 2026. Rules for writing a project: tools/ngg-projects/README.md. */
'use strict';

const START = `<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="utf-8">
    <title>Market prices</title>
    <link rel="stylesheet" href="styles.css">
  </head>
  <body>
    <h1>Market prices this week</h1>

  </body>
</html>
`;
const CSS0 = '/* Make your table easy to read. */\n';
const TABLE_A = `<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="utf-8">
    <title>Market prices</title>
    <link rel="stylesheet" href="styles.css">
  </head>
  <body>
    <h1>Market prices this week</h1>
    <table>
      <caption>Prices at Oja Oba market, Saturday</caption>
      <thead>
        <tr><th scope="col">Item</th><th scope="col">Amount</th><th scope="col" class="price">Price</th></tr>
      </thead>
      <tbody>
        <tr><th scope="row">Rice</th><td>1 cup</td><td class="price">₦900</td></tr>
        <tr><th scope="row">Beans</th><td>1 cup</td><td class="price">₦1,200</td></tr>
        <tr><th scope="row">Garri</th><td>1 cup</td><td class="price">₦450</td></tr>
        <tr><th scope="row">Tomatoes</th><td>1 basket</td><td class="price">₦8,500</td></tr>
        <tr><th scope="row">Palm oil</th><td>1 bottle</td><td class="price">₦2,300</td></tr>
      </tbody>
    </table>
  </body>
</html>
`;
const CSS_A = `table { border-collapse: collapse; }
th, td { padding: 6px 12px; border-bottom: 1px solid #ccc; }
.price { text-align: right; }
`;
const TABLE_B = `<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="utf-8">
    <title>Prices</title>
    <link rel="stylesheet" href="styles.css">
  </head>
  <body>
    <h1>Market prices this week</h1>
    <table id="board">
      <caption>What things cost at our school tuck shop</caption>
      <tr><th>Snack</th><th>Cost</th></tr>
      <tr><td>Puff-puff (5)</td><td>₦200</td></tr>
      <tr><td>Meat pie</td><td>₦700</td></tr>
      <tr><td>Zobo drink</td><td>₦350</td></tr>
      <tr><td>Chin-chin bag</td><td>₦500</td></tr>
    </table>
  </body>
</html>
`;
const CSS_B = `body { font-family: sans-serif; }
td:last-child, th:last-child { text-align: end; font-variant-numeric: tabular-nums; }
td, th { padding: 4px 10px; }
`;
const JS_A = `// Turn "₦1,200" into the number 1200.
function priceOf(text) {
  return Number(text.replace(/[^0-9]/g, ""));
}

function cheapest(items) {
  if (items.length === 0) return null;
  let best = items[0];
  for (const item of items) {
    if (item.price < best.price) best = item;
  }
  return best.name;
}

// Read the table, find the cheapest, and mark its row with words.
const rows = Array.from(document.querySelectorAll("tbody tr"));
const items = rows.map(row => ({ name: row.querySelector("th").textContent, price: priceOf(row.querySelector(".price").textContent) }));
const winner = cheapest(items);
rows.forEach(row => {
  if (row.querySelector("th").textContent === winner) {
    row.classList.add("best");
    row.querySelector("th").textContent += " (cheapest)";
  }
});
`;
const JS_B = `const cheapest = items => {
  const sorted = items.slice().sort((a, b) => a.price - b.price);
  return sorted.length ? sorted[0].name : null;
};

const table = document.getElementById("board");
const rows = [...table.querySelectorAll("tr")].slice(1);
const list = rows.map(r => ({ name: r.cells[0].textContent, price: parseInt(r.cells[1].textContent.replace(/\\D/g, ""), 10), row: r }));
const name = cheapest(list);
const row = list.find(i => i.name === name).row;
const badge = document.createElement("strong");
badge.textContent = "Cheapest";
row.cells[0].append(" ", badge);
row.style.background = "#fff3c4";
`;

module.exports = {
  slug: 'market-prices',
  title: 'Market Price Board',
  skill: 'HTML tables people can read, then JavaScript to compare',
  icon: 'ph-storefront',
  kind: 'web',
  level: 2,
  intro: 'Shoppers want to compare prices quickly. Build a price board for a market, a shop or your school tuck shop — **your prices, your items**. Then make the page find the cheapest thing for them.',
  missions: [
    {
      title: 'A table people can read',
      problem: 'Add a **table** of at least **four** things and their prices, in naira (like `₦900`).\n\nA good table has a **caption** that says what it is about, and **header cells** (`<th>`) that name each column. Then, in styles.css, line the prices up so they are easy to compare.',
      files: { 'index.html': START, 'styles.css': CSS0 },
      principles: [
        {
          id: 'caption', name: 'The table says what it is',
          why: 'A caption tells everyone what they are looking at before they start reading — and screen readers announce it when they reach the table.',
          check: P => {
            const t = P.all('table')[0];
            if (!t) P.fail('We found no <table> on your page.');
            const c = t.querySelector('caption');
            if (!c || P.words(P.text(c)) < 2) P.fail('Your table has no <caption> that says what it is (use two words or more).');
          },
        },
        {
          id: 'headers', name: 'Columns have header cells',
          why: 'With <th> headers, a screen reader says "Price: ₦900" instead of just "₦900" — the number means something.',
          check: P => {
            const t = P.all('table')[0];
            if (!t) P.fail('We found no <table> on your page.');
            const first = t.querySelector('tr');
            const ths = first ? first.querySelectorAll('th').length : 0;
            if (ths < 2) P.fail('The first row of your table has ' + ths + ' <th> cell' + (ths === 1 ? '' : 's') + '. Name each column with a <th>.');
          },
        },
        {
          id: 'prices', name: 'At least four things, each with a naira price',
          why: 'A price board with one or two prices does not help anyone compare. Writing ₦ makes it clear the number is money.',
          check: P => {
            const rows = P.all('table tr').filter(r => /₦\s?[\d,]+/.test(P.text(r)));
            if (rows.length < 4) P.fail('We found ' + rows.length + ' row' + (rows.length === 1 ? '' : 's') + ' with a price like ₦900. Add at least four.');
          },
        },
        {
          id: 'lined-up', name: 'Prices line up on the right',
          why: 'Numbers are compared by their last digit, so they line up on the right — then ₦900 and ₦1,200 can be compared at a glance.',
          check: P => {
            const cells = P.all('table td, table th').filter(c => /^₦\s?[\d,]+$/.test(P.text(c)));
            if (!cells.length) P.fail('We found no cell that holds just a price like ₦900.');
            cells.forEach(c => {
              const a = getComputedStyle(c).textAlign;
              if (a !== 'right' && a !== 'end') P.fail('The price "' + P.text(c) + '" is lined up "' + a + '". In styles.css, set text-align: right for the price cells.');
            });
          },
        },
      ],
      think: [
        'Draw your table on paper first: what are the columns? What is the first row?',
        'Which tag is a row? Which is an ordinary cell, and which is a header cell?',
        'How can a CSS rule choose only the price cells? (A class on them, or the last cell in each row…)',
      ],
      reason: 'Why did you pick these columns? How does your table help someone compare prices quickly?',
      solutions: [{ 'index.html': TABLE_A, 'styles.css': CSS_A }, { 'index.html': TABLE_B, 'styles.css': CSS_B }],
      wrong: [
        { fails: 'caption', note: 'no caption', files: { 'index.html': TABLE_A.replace(/\s*<caption>.*<\/caption>/, ''), 'styles.css': CSS_A } },
        { fails: 'headers', note: 'bold td instead of th', files: { 'index.html': TABLE_B.replace('<tr><th>Snack</th><th>Cost</th></tr>', '<tr><td><b>Snack</b></td><td><b>Cost</b></td></tr>'), 'styles.css': CSS_B } },
        { fails: 'lined-up', note: 'prices on the left', files: { 'index.html': TABLE_A, 'styles.css': CSS0 } },
        { fails: 'prices', note: 'prices without ₦', files: { 'index.html': TABLE_A.replace(/₦/g, ''), 'styles.css': CSS_A } },
      ],
    },
    {
      title: 'Find the cheapest',
      problem: 'Write `cheapest(items)` in script.js. It gets a list like `[{ name: "Rice", price: 900 }, { name: "Garri", price: 450 }]` and gives back the **name** of the cheapest. An empty list gives back `null`.\n\nThen make your page **mark the cheapest row** in your own table. Do not rely on colour alone.\n\n(Add `<script src="script.js"></script>` at the end of your body.)',
      add: { 'script.js': '// Your code goes here.\n' },
      principles: [
        {
          id: 'cheapest-fn', name: 'cheapest() finds the lowest price',
          why: 'We try it on lists you have not seen — including the cheapest being first, last, or the only item.',
          check: P => {
            const r = P.rng(17);
            for (let k = 0; k < 10; k++) {
              const n = P.int(r, 1, 8), list = [], used = {};
              while (list.length < n) { const p = P.int(r, 1, 300) * 50; if (used[p]) continue; used[p] = 1; list.push({ name: 'Item' + list.length, price: p }); }
              const want = list.reduce((b, x) => (x.price < b.price ? x : b)).name, got = P.call('cheapest', [JSON.parse(JSON.stringify(list))]);
              if (got !== want) P.fail('cheapest(' + P.show(list) + ') gave ' + P.show(got) + '. The cheapest is ' + want + '.');
            }
            const z = P.call('cheapest', [[]]);
            if (z !== null) P.fail('cheapest([]) gave ' + P.show(z) + '. With nothing in the list there is no cheapest: null.');
          },
        },
        {
          id: 'marked', name: 'The cheapest row is marked in words',
          why: 'Colour alone fails for people who cannot tell colours apart, and on a black-and-white printout. A word like "cheapest" works for everyone.',
          check: P => {
            const rows = P.all('table tr').filter(r => /₦\s?[\d,]+/.test(P.text(r)));
            if (!rows.length) P.fail('We found no rows with prices in your table.');
            const price = r => Number((P.text(r).match(/₦\s?([\d,]+)/) || ['', '0'])[1].replace(/,/g, ''));
            const low = rows.reduce((b, r) => (price(r) < price(b) ? r : b));
            const marked = rows.filter(r => /cheapest/i.test(P.text(r)));
            if (!marked.length) P.fail('No row in your table says "cheapest". Add the word to the cheapest row with your script.');
            if (marked.length > 1 || marked[0] !== low) P.fail('The word "cheapest" is on "' + P.text(marked[0]).slice(0, 40) + '", but the lowest price is on "' + P.text(low).slice(0, 40) + '".');
          },
        },
        {
          id: 'from-table', name: 'The page works out the cheapest from the table',
          why: 'Prices change every week. If the script reads the table, a shopkeeper updates one price and the mark moves by itself.',
          check: P => {
            const html = __file('index.html') || '';
            if (/cheapest/i.test(html.replace(/<script[\s\S]*?<\/script>/gi, ''))) P.fail('The word "cheapest" is typed into your HTML. Let your script add it, so it moves when prices change.');
          },
        },
      ],
      think: [
        'Find the cheapest of 900, 1200, 450, 8500 in your head. What did you remember as you went along the list?',
        'Your function gets a list of objects. How do you look at `item.price` for each one?',
        'For the page: how can your script read each row of the table, turn "₦1,200" into 1200, and then change the right row?',
      ],
      reason: 'How does your page find and mark the cheapest row? Why is a word better than colour alone?',
      solutions: [
        { 'index.html': TABLE_A.replace('  </body>', '    <script src="script.js"></script>\n  </body>'), 'styles.css': CSS_A + '.best { background: #fff3c4; }\n', 'script.js': JS_A },
        { 'index.html': TABLE_B.replace('  </body>', '    <script src="script.js"></script>\n  </body>'), 'styles.css': CSS_B, 'script.js': JS_B },
      ],
      wrong: [
        { fails: 'marked', note: 'colour only', files: { 'index.html': TABLE_A.replace('  </body>', '    <script src="script.js"></script>\n  </body>'), 'styles.css': CSS_A + '.best { background: #fff3c4; }\n', 'script.js': JS_A.replace('    row.querySelector("th").textContent += " (cheapest)";\n', '') } },
        { fails: 'cheapest-fn', note: 'gives the most expensive', files: { 'index.html': TABLE_A.replace('  </body>', '    <script src="script.js"></script>\n  </body>'), 'styles.css': CSS_A, 'script.js': JS_A.replace('item.price < best.price', 'item.price > best.price') } },
        { fails: 'from-table', note: 'typed into the HTML', files: { 'index.html': TABLE_A.replace('<th scope="row">Garri</th>', '<th scope="row">Garri (cheapest)</th>'), 'styles.css': CSS_A, 'script.js': 'function cheapest(items) { if (!items.length) return null; return items.slice().sort((a, b) => a.price - b.price)[0].name; }\n' } },
      ],
    },
  ],
};
