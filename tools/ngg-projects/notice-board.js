/* NGG project: Our Notice Board — the first web build (HTML, then CSS).
   Owner: the NGG owner. Version date: 12 Dec 2026. Rules for writing a project: tools/ngg-projects/README.md. */
'use strict';

const START = `<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="utf-8">
    <title>My page</title>
    <link rel="stylesheet" href="styles.css">
  </head>
  <body>

  </body>
</html>
`;
const CSS0 = '/* Your styles go here in mission 5. */\n';
const page = (title, body) => `<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="utf-8">
    <title>${title}</title>
    <link rel="stylesheet" href="styles.css">
  </head>
  <body>
${body}
  </body>
</html>
`;

// ── Checks shared by several missions ──
const oneH1 = {
  id: 'one-h1', name: 'One main heading',
  why: 'The <h1> is the name of the page. Screen readers read it first and search engines show it. A page with two names confuses both.',
  check: P => {
    const n = P.all('h1').length;
    if (n === 0) P.fail('We found no <h1> on your page.');
    if (n > 1) P.fail('We found ' + n + ' <h1> headings. Keep one, and make the others <h2>.');
  },
};
const headingOrder = {
  id: 'heading-order', name: 'Headings go down one level at a time',
  why: 'Headings work like a table of contents. Jumping from <h1> straight to <h3> makes it look as if a part is missing.',
  check: P => {
    let last = 0;
    P.all('h1, h2, h3, h4, h5, h6').forEach(h => {
      const lv = +h.tagName[1];
      if (last && lv > last + 1) P.fail('"' + P.text(h).slice(0, 40) + '" is an <h' + lv + '> right after an <h' + last + '>. Use <h' + (last + 1) + '> there.');
      last = lv;
    });
  },
};
const noticesCheck = {
  id: 'notices', name: 'Each notice is its own section with its own heading',
  why: 'Grouping each notice lets people — and screen readers — jump from one notice to the next.',
  check: P => {
    const boxes = P.all('section, article');
    if (boxes.length < 2) P.fail('We found ' + boxes.length + ' <section> or <article>. Put each notice in its own one; you need at least two.');
    boxes.forEach((b, i) => {
      const h = b.querySelector('h2, h3, h4, h5, h6');
      if (!h || !P.text(h)) P.fail('Notice ' + (i + 1) + ' has no heading. Start it with an <h2> that says what the notice is about.');
      const said = P.text(b).replace(P.text(h), '');
      if (P.words(said) < 5) P.fail('Notice "' + P.text(h).slice(0, 40) + '" has only ' + P.words(said) + ' words under its heading. Say what, when or where in at least 5 words.');
    });
  },
};

const M1a = page('Adeola Street Notice Board', `    <h1>Adeola Street Notice Board</h1>
    <p>News, lost things and events for everyone who lives on Adeola Street.</p>`);
const M1b = page('Chess Club board', `    <h1>Chess Club News</h1>
    <p>Everything the Saturday chess club needs to know this term.</p>`);

const M2a = page('Adeola Street Notice Board', `    <h1>Adeola Street Notice Board</h1>
    <p>News, lost things and events for everyone who lives on Adeola Street.</p>
    <section>
      <h2>Football on Saturday</h2>
      <p>Match at the field behind the church, 4 pm. Bring water.</p>
    </section>
    <section>
      <h2>Lost: a blue school bag</h2>
      <p>Lost near the bus stop on Monday. It has a red keyring.</p>
    </section>`);
const M2b = page('Chess Club board', `    <h1>Chess Club News</h1>
    <p>Everything the Saturday chess club needs to know this term.</p>
    <article>
      <h2>Tournament</h2>
      <h3>When</h3>
      <p>The club tournament starts on 14 March at 10 am.</p>
    </article>
    <article>
      <h2>New boards</h2>
      <p>Three new boards arrived, thanks to the parents' fund.</p>
    </article>`);

const M3a = M2a.replace('<p>Lost near the bus stop on Monday. It has a red keyring.</p>',
  '<p>Lost near the bus stop on Monday. It has a red keyring.</p>\n      <img src="blue-bag.jpg" alt="A blue school bag with a red keyring on the zip">');
const M3b = M2b.replace('<p>Three new boards arrived, thanks to the parents\' fund.</p>',
  '<p>Three new boards arrived, thanks to the parents\' fund.</p>\n      <img src="boards.jpg" alt="Three wooden chess boards set up on a table">\n      <img src="line.png" alt="">');

const M4a = M3a.replace('<p>Match at the field behind the church, 4 pm. Bring water.</p>',
  `<p>Match at the field behind the church, 4 pm. Bring water.</p>
      <ul>
        <li>Water bottle</li>
        <li>Football boots or trainers</li>
        <li>A T-shirt in your team colour</li>
      </ul>
      <p><a href="https://www.openstreetmap.org/">Map of the field on OpenStreetMap</a></p>`);
const M4b = M3b.replace('<p>The club tournament starts on 14 March at 10 am.</p>',
  `<p>The club tournament starts on 14 March at 10 am.</p>
      <ol>
        <li>Sign up by Friday</li>
        <li>Arrive by 9:45</li>
        <li>Shake hands before every game</li>
      </ol>
      <p>Questions? <a href="mailto:chess@example.org">Email the chess club captain</a>.</p>`);

const CSSa = `body {
  font-family: system-ui, sans-serif;
  background: #fffaf0;
  color: #1f1f1f;
  margin: 0 auto;
  max-width: 40rem;
  padding: 1rem;
}
h1 { color: #7a3e00; }
section {
  background: #ffffff;
  border: 2px solid #f0c36d;
  border-radius: 12px;
  padding: 0.5rem 1rem;
  margin-bottom: 1rem;
}
img { max-width: 100%; }
`;
const CSSb = `body {
  background: #10162f;
  color: #f4f4f4;
  font: 18px/1.5 Georgia, serif;
  padding: 24px;
}
article {
  border-left: 6px solid #ffd166;
  padding-left: 16px;
}
a { color: #ffd166; }
`;

module.exports = {
  slug: 'notice-board',
  title: 'Our Notice Board',
  skill: 'HTML and CSS: a real page, your way',
  icon: 'ph-push-pin',
  kind: 'web',
  level: 1,
  intro: 'Make a notice board page for your street, your school or your club. **You choose what goes on it.** There is no single right answer: your page passes when it follows the rules good web builders use, and every rule tells you why.',
  missions: [
    {
      title: 'Give it a name',
      problem: 'Your page is empty. Give it a **main heading** that says what the board is, and **one sentence** that says who it is for.\n\nThen change the words in `<title>` too: they are what shows on the browser tab.',
      files: { 'index.html': START, 'styles.css': CSS0 },
      principles: [
        oneH1,
        {
          id: 'real-name', name: 'The heading says something real',
          why: '"Hello World" or "Title" tells a visitor nothing. A good name tells them in one look whether the page is for them.',
          check: P => {
            const h = P.all('h1')[0], t = P.text(h);
            if (!h) P.fail('There is no <h1> yet.');
            if (/^(hello,? world|title|heading|my page|untitled|notice board|page)$/i.test(t)) P.fail('Your heading says "' + t + '". Say whose board it is, like "Adeola Street Notice Board".');
            if (P.words(t) < 2) P.fail('Your heading is one word ("' + t + '"). Use at least two, so it says what and whose.');
          },
        },
        {
          id: 'who-for', name: 'Say who it is for',
          why: 'Visitors decide in a second whether a page is meant for them. One clear sentence helps them decide.',
          check: P => {
            const p = P.all('p').find(x => P.words(P.text(x)) >= 6);
            if (!p) P.fail('We found no sentence of 6 words or more in a <p>. Add one under the heading saying who the board is for.');
          },
        },
        {
          id: 'tab-name', name: 'The tab has a real name too',
          why: 'The <title> shows on the browser tab and in bookmarks. "My page" would not help anyone find your board again.',
          check: P => {
            const t = (document.title || '').trim();
            if (!t || /^(my page|untitled|document|page)$/i.test(t)) P.fail('The <title> still says "' + t + '". Give it the name of your board.');
          },
        },
      ],
      think: [
        'What is your board about, and who will read it? Write that down in plain words first.',
        'Which tag makes the biggest heading on a page? Which tag holds a sentence?',
        'Look at the top of your page in the preview, then at the `<title>` line. Do they tell the same story?',
      ],
      reason: 'Why did you choose this name? Who did you have in mind when you wrote the sentence?',
      solutions: [{ 'index.html': M1a, 'styles.css': CSS0 }, { 'index.html': M1b, 'styles.css': CSS0 }],
      wrong: [
        { fails: 'one-h1', note: 'two main headings', files: { 'index.html': M1a.replace('<p>News', '<h1>Welcome</h1>\n    <p>News'), 'styles.css': CSS0 } },
        { fails: 'real-name', note: 'placeholder heading', files: { 'index.html': M1a.replace('<h1>Adeola Street Notice Board</h1>', '<h1>Hello World</h1>'), 'styles.css': CSS0 } },
        { fails: 'who-for', note: 'no sentence', files: { 'index.html': M1a.replace(/\s*<p>.*<\/p>/, ''), 'styles.css': CSS0 } },
        { fails: 'tab-name', note: 'tab left as My page', files: { 'index.html': M1a.replace('<title>Adeola Street Notice Board</title>', '<title>My page</title>'), 'styles.css': CSS0 } },
      ],
    },
    {
      title: 'Put up the notices',
      problem: 'Add **at least two notices** — a match, a lost bag, a meeting, a birthday: real things your readers want to know.\n\nPut each notice in its own `<section>` (or `<article>`), starting with its own heading.',
      principles: [noticesCheck, headingOrder, oneH1],
      think: [
        'Think of a real notice board: each paper is separate. How can your page keep each notice separate too?',
        'Your page name is the `<h1>`. What is one step smaller than that?',
        'Read your page from top to bottom using only the headings. Does it still make sense?',
      ],
      reason: 'How did you decide what goes in each notice, and which heading level to use?',
      solutions: [{ 'index.html': M2a, 'styles.css': CSS0 }, { 'index.html': M2b, 'styles.css': CSS0 }],
      wrong: [
        { fails: 'notices', note: 'bold text instead of sections', files: { 'index.html': M1a.replace('</p>', '</p>\n    <p><b>Football on Saturday</b> at the field, 4 pm.</p>\n    <p><b>Lost bag</b> near the bus stop.</p>'), 'styles.css': CSS0 } },
        { fails: 'one-h1', note: 'every notice an h1', files: { 'index.html': M2a.replace(/<h2>/g, '<h1>').replace(/<\/h2>/g, '</h1>'), 'styles.css': CSS0 } },
        { fails: 'heading-order', note: 'h1 then h3', files: { 'index.html': M2a.replace(/<h2>/g, '<h3>').replace(/<\/h2>/g, '</h3>'), 'styles.css': CSS0 } },
        { fails: 'notices', note: 'a notice with no words', files: { 'index.html': M2a.replace('<p>Lost near the bus stop on Monday. It has a red keyring.</p>', '<p>Blue bag.</p>'), 'styles.css': CSS0 } },
      ],
    },
    {
      title: 'A picture that speaks',
      problem: 'Add a **picture** to one of your notices with `<img>`.\n\nNo picture to hand? Use a made-up file name like `bag.jpg`. It will not show here, and your **alt words** will show in its place. That is exactly what alt words are for.',
      principles: [
        {
          id: 'has-img', name: 'There is a picture', why: 'A picture makes a notice quicker to understand — a lost bag is easier to spot when you have seen it.',
          check: P => { if (!P.all('img').length) P.fail('We found no <img> on your page.'); },
        },
        {
          id: 'alt-present', name: 'Every picture has alt words',
          why: 'Blind visitors, and anyone on a slow connection, get the alt words instead of the picture. With no alt, a screen reader may read out the file name.',
          check: P => {
            P.all('img').forEach(i => { if (!i.hasAttribute('alt')) P.fail('The picture "' + (i.getAttribute('src') || '') + '" has no alt="…".'); });
          },
        },
        {
          id: 'alt-says', name: 'The alt words say what matters in the picture',
          why: '"image" or "photo" tells nobody anything. Say what the picture shows that matters for the notice. (Only a picture that is pure decoration gets alt="".)',
          check: P => {
            const imgs = P.all('img');
            const real = imgs.filter(i => (i.getAttribute('alt') || '').trim() !== '');
            if (!real.length) P.fail('Every picture has empty alt="". That is only for decoration; a notice picture carries information.');
            real.forEach(i => {
              const a = i.getAttribute('alt').trim(), file = (i.getAttribute('src') || '').split('/').pop();
              if (/^(image|picture|photo|img|pic|alt)( \d+)?$/i.test(a)) P.fail('One picture\'s alt words are "' + a + '". Say what it shows.');
              if (a === file || /\.(jpe?g|png|gif|webp|svg)$/i.test(a)) P.fail('One picture\'s alt words are a file name ("' + a + '"). Describe the picture instead.');
              if (P.words(a) < 3) P.fail('"' + a + '" is a bit short. Use at least 3 words to describe the picture.');
            });
          },
        },
      ],
      think: [
        'Close your eyes and imagine a friend describing the picture to you. What would they say first?',
        'What in the picture matters for *this* notice? For a lost bag, the colour and the keyring matter. The sky behind it does not.',
        'Does every `<img>` on your page have an `alt="…"`?',
      ],
      reason: 'Read your alt words out loud. Why would they help someone who cannot see the picture?',
      solutions: [{ 'index.html': M3a, 'styles.css': CSS0 }, { 'index.html': M3b, 'styles.css': CSS0 }],
      wrong: [
        { fails: 'alt-present', note: 'no alt', files: { 'index.html': M3a.replace(/ alt="[^"]*"/, ''), 'styles.css': CSS0 } },
        { fails: 'alt-says', note: 'alt="image"', files: { 'index.html': M3a.replace(/alt="[^"]*"/, 'alt="image"'), 'styles.css': CSS0 } },
        { fails: 'alt-says', note: 'alt is the file name', files: { 'index.html': M3a.replace(/alt="[^"]*"/, 'alt="blue-bag.jpg"'), 'styles.css': CSS0 } },
        { fails: 'has-img', note: 'no picture', files: { 'index.html': M2a, 'styles.css': CSS0 } },
      ],
    },
    {
      title: 'Lists and links that say where they go',
      problem: 'Add a **list** — what to bring, the club rules, the steps to sign up.\n\nAdd at least one **link**: a map, a club page, or an email link like `mailto:captain@example.org`.',
      principles: [
        {
          id: 'has-list', name: 'Several things in a row are a list',
          why: 'A list is quicker to scan than a long sentence, and screen readers say how many items it has.',
          check: P => {
            const l = P.all('ul, ol').find(x => x.querySelectorAll(':scope > li').length >= 3);
            if (!l) P.fail('We found no <ul> or <ol> with 3 or more <li> items.');
            [].slice.call(l.querySelectorAll(':scope > li')).forEach(li => { if (!P.text(li)) P.fail('One <li> in your list is empty.'); });
          },
        },
        {
          id: 'has-link', name: 'There is a link that goes somewhere',
          why: 'A link with href="#" or no href goes nowhere, and a reader who clicks it feels tricked.',
          check: P => {
            const a = P.all('a[href]').filter(x => !/^\s*(#|javascript:)?\s*$/i.test(x.getAttribute('href')));
            if (!a.length) P.fail('We found no <a href="…"> that goes somewhere real.');
          },
        },
        {
          id: 'link-text', name: 'Link words say where the link goes',
          why: 'People using screen readers often listen to just the list of links on a page. Hearing "click here, click here" tells them nothing.',
          check: P => {
            P.all('a').forEach(a => {
              const t = (P.text(a) || a.getAttribute('aria-label') || '').toLowerCase();
              if (!t) P.fail('One link has no words at all.');
              if (/^(click here|here|link|this|this link|read more|more|go|click)$/.test(t)) P.fail('A link says only "' + t + '". Say where it goes, like "Map of the field".');
            });
          },
        },
      ],
      think: [
        'Is there anything on your board that is really a few separate things in a row?',
        'Numbered steps, or just a group of things? That tells you `<ol>` or `<ul>`.',
        'Read only your link words out loud. Would someone know where each one goes?',
      ],
      reason: 'Why did you choose a numbered or a bulleted list? Why did you choose those words for your link?',
      solutions: [{ 'index.html': M4a, 'styles.css': CSS0 }, { 'index.html': M4b, 'styles.css': CSS0 }],
      wrong: [
        { fails: 'link-text', note: 'click here', files: { 'index.html': M4a.replace('>Map of the field on OpenStreetMap<', '>click here<'), 'styles.css': CSS0 } },
        { fails: 'has-link', note: 'href="#"', files: { 'index.html': M4a.replace('href="https://www.openstreetmap.org/"', 'href="#"'), 'styles.css': CSS0 } },
        { fails: 'has-list', note: 'items in a sentence', files: { 'index.html': M3a.replace('Bring water.</p>', 'Bring water, boots and a T-shirt.</p>\n      <p><a href="https://www.openstreetmap.org/">Map of the field</a></p>'), 'styles.css': CSS0 } },
      ],
    },
    {
      title: 'Make it easy to read',
      problem: 'Now style your board in **styles.css** — colours, spacing, fonts, borders. It is your board: make it look how you want.\n\nTwo things must stay true: everyone can **read** it, and the style lives in **styles.css**.',
      principles: [
        {
          id: 'styled', name: 'Your style lives in styles.css',
          why: 'With every style in one file you can change the whole look in one place. style="…" scattered through the page is hard to find and fix.',
          check: P => {
            const css = (__file('styles.css') || '').replace(/\/\*[\s\S]*?\*\//g, '');
            const rules = (css.match(/\{[^}]*:[^}]*\}/g) || []).length;
            if (rules < 2) P.fail('styles.css has ' + rules + ' rule' + (rules === 1 ? '' : 's') + ' with a style in it. Write at least two, like  body { … }  and  h1 { … }.');
            const inl = P.all('body [style]');
            if (inl.length) P.fail('We found style="…" on a <' + inl[0].tagName.toLowerCase() + '>. Move that style into styles.css.');
          },
        },
        {
          id: 'contrast', name: 'Text stands out from its background',
          why: 'Text needs a contrast of at least 4.5 to 1 against what is behind it. Then people with weak eyesight — and anyone reading a phone in the sun — can still read it.',
          check: P => {
            P.all('h1, h2, h3, p, li, a').forEach(el => {
              if (!P.text(el)) return;
              const c = P.contrast(el);
              if (c < 4.5) P.fail('"' + P.text(el).slice(0, 40) + '" has a contrast of ' + c.toFixed(1) + ' to 1. Make the text darker or the background lighter (or the other way round) to reach 4.5.');
            });
          },
        },
        {
          id: 'size', name: 'Words are big enough',
          why: 'Text smaller than 14 pixels is hard work for young eyes and old eyes, and nearly everyone reads on a small phone.',
          check: P => {
            P.all('p, li').forEach(el => {
              const px = parseFloat(getComputedStyle(el).fontSize);
              if (P.text(el) && px < 14) P.fail('"' + P.text(el).slice(0, 40) + '" is ' + px + 'px. Use 14px or more.');
            });
          },
        },
      ],
      think: [
        'Pick a background colour first, then a text colour that is very different in lightness — dark on light, or light on dark.',
        'Which selectors would style the whole page at once? Which would style just your notices?',
        'If a check says the contrast is too low, which colour is too close to the other?',
      ],
      reason: 'Why did you pick these colours and sizes? Who did you think about while choosing?',
      solutions: [{ 'index.html': M4a, 'styles.css': CSSa }, { 'index.html': M4b, 'styles.css': CSSb }],
      wrong: [
        { fails: 'contrast', note: 'light grey on white', files: { 'index.html': M4a, 'styles.css': 'body { color: #cccccc; background: #ffffff; }\nh1 { color: #333; }\n' } },
        { fails: 'styled', note: 'inline style', files: { 'index.html': M4a.replace('<h1>', '<h1 style="color: brown">'), 'styles.css': CSSa } },
        { fails: 'size', note: 'tiny text', files: { 'index.html': M4a, 'styles.css': CSSa + 'p, li { font-size: 11px; }\n' } },
        { fails: 'styled', note: 'nothing styled', files: { 'index.html': M4a, 'styles.css': CSS0 } },
      ],
    },
  ],
};
