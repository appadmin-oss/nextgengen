#!/usr/bin/env python3
"""Writes the reference v2 lesson (Coding, week 1, position 2) into the Coding seed, in place.

The exemplar the Learn engine (api/_lib/domain/learn-engine.php) was built against, and the model the
curriculum rebuild copies. Identity (course/level/week/position) is unchanged, so progress stays attached.
Run from the repo root:  python3 tools/curriculum-v2-reference.py
"""
import json, pathlib

SEED = pathlib.Path('api/_lib/seeds/curriculum-practical-coding-2026.json')

def mcq(id, obj, diff, prompt, options, answer, whys, explain='', code=None):
    it = {'id': id, 'kind': 'mcq', 'objective': obj, 'difficulty': diff, 'prompt': prompt, 'options': options, 'answer': answer, 'whys': whys}
    if explain: it['explain'] = explain
    if code: it['code'] = code
    return it

V2 = {
  'schema': 2,
  'module': 'mod.web.html-basics',
  'benchmark': 'freeCodeCamp Responsive Web Design (HTML basics); Cambridge IGCSE CS 0478 — web authoring foundations',
  'licence': 'original',
  'passMark': 80,
  'objectives': [
    'You will write elements with matching opening and closing tags, nested correctly',
    'You will choose h1–h6 and p for what the text is, not for how big it looks',
    'You will make a working link with an a element and its href',
  ],
  'misconceptions': [
    'Using a heading level for its size (h4 because it is smaller) instead of its place in the outline',
    'Closing tags in the wrong order when elements are nested',
    'Writing the address as the link text but leaving href empty, or leaving out https://',
    'Thinking <head>, <header> and <h1> are the same thing',
  ],
  'steps': [
    {'type': 'hook', 'est': 3, 'title': 'Guess first',
     'prompt': 'A browser gets this text. What do you think it shows?',
     'code': '<h1>Mama Put Kitchen</h1>\n<p>Jollof, ₦1,500</p>',
     'options': ['The words with the angle-bracket codes showing', 'A big title, then a line of normal text', 'Nothing — it is broken', 'Two lines the same size']},
    {'type': 'teach', 'est': 5, 'title': 'Pages are labelled text',
     'md': 'A web page is text with **labels** on it. The labels tell the browser what each piece *is*: a title, a paragraph, a link.\n\nA label is called a **tag**. Tags sit inside angle brackets: `<p>`. Most come in pairs:\n\n```html\n<p>Jollof, ₦1,500</p>\n```\n\n`<p>` opens the label. `</p>`, with a slash, closes it. Everything between them is the **content**. The whole thing — open tag, content, close tag — is an **element**.\n\nThe browser hides the tags and shows the content the way that kind of element should look.'},
    {'type': 'check', 'est': 2, 'item': mcq('c1', 0, 1, 'Which line is a complete paragraph element?',
        ['<p>Open on Saturdays<p>', '<p>Open on Saturdays</p>', '</p>Open on Saturdays<p>', 'p>Open on Saturdays</p'], 1,
        ['The second tag has no slash, so this opens a second paragraph instead of closing the first.', '', 'The closing tag comes first here — the slash goes on the tag at the END.', 'Each tag needs both angle brackets, < and >.'],
        'An element opens with <p>, ends with </p>, and the content sits between.')},
    {'type': 'teach', 'est': 5, 'title': 'Headings are an outline',
     'md': 'Headings work like the outline of a school notebook:\n\n- `<h1>` is the title of the whole page. Use **one**.\n- `<h2>` starts a section.\n- `<h3>` starts a part inside a section.\n\nThere are six levels, `<h1>` to `<h6>`. Most pages need three.\n\nPick a heading by its **place in the outline**, never by its size. If you want smaller text, that is a job for CSS later. Screen readers and Google read your outline: a blind user jumps from heading to heading to find their way.\n\n`<p>` is for ordinary sentences.'},
    {'type': 'check', 'est': 2, 'item': mcq('c2', 1, 2, 'Ada wants a smaller title for the "Prices" section, so she uses <h5> straight after the page’s <h1>. What should she use?',
        ['<h5> — it is the size she wants', '<h2> — it is the next level of the outline', '<p> — titles do not need headings', '<h1> — every section title is a main title'], 1,
        ['Size is CSS’s job. Jumping from h1 to h5 breaks the outline that screen readers use.', '', 'A section title is a heading; a screen reader user would never find it as a paragraph.', 'A page has one h1. A section inside it is one level down.'],
        'A section directly under the page title is h2. Its size can be changed with CSS later.')},
    {'type': 'worked', 'est': 8, 'title': 'Building a menu page, part by part',
     'goal': 'A small page for Mama Put Kitchen: a title, one section, and a link to their WhatsApp catalogue.',
     'parts': [
        {'label': 'Name the page', 'md': 'One `h1` for the whole page.', 'code': '<h1>Mama Put Kitchen</h1>'},
        {'label': 'Open a section', 'md': 'A section title is one level down: `h2`. Its sentences go in `p`.', 'code': '<h2>Today’s menu</h2>\n<p>Jollof and chicken, ₦2,500</p>'},
        {'label': 'Add the link', 'md': 'A link is an `a` element. Where it goes is written in the **href** attribute, inside the opening tag. The words people tap go between the tags.', 'code': '<a href="https://wa.me/c/2348030000000">See the full menu</a>'},
        {'label': 'Check it closes', 'md': 'Read it back: every tag you opened is closed, and nothing is closed twice.'},
     ]},
    {'type': 'teach', 'est': 5, 'title': 'Links and attributes',
     'md': 'A link is the `<a>` element — "a" for **anchor**. On its own it goes nowhere. It needs an **attribute**: extra information written inside the opening tag as `name="value"`.\n\n```html\n<a href="https://ngg.example.org">Visit NGG</a>\n```\n\n- `href` holds the address. Write all of it, starting with `https://`. Leave that out and the browser looks for a page on *your* site with that strange name.\n- "Visit NGG" is what people see and tap.\n\nGood link text says where it goes. "Click here" tells a screen-reader user nothing.'},
    {'type': 'predict', 'est': 3, 'item': mcq('pr1', 2, 2, 'What happens when someone taps this link?',
        ['It opens google.com', 'It opens a page on your own site called "google.com", which probably does not exist', 'Nothing — href must be last', 'The browser shows an error before the page loads'], 1,
        ['Without https:// the browser does not know it is another website.', '', 'Attributes can come in any order inside the tag.', 'The page loads fine; the link only fails when tapped.'],
        'An address without https:// is treated as a page on the same site.', code='<a href="google.com">Search</a>')},
    {'type': 'trace', 'est': 4, 'item': {'id': 'tr1', 'kind': 'trace', 'objective': 0, 'difficulty': 2,
        'prompt': 'Read the code one line at a time. Which element is still open — waiting to be closed — at the end of each line? (Write none if nothing is open.)',
        'code': '<p>Order on\n<a href="https://wa.me/2348030000000">WhatsApp\n</a> today.\n</p>',
        'table': [{'line': 'Line 1', 'var': 'still open', 'answer': 'p'}, {'line': 'Line 2', 'var': 'still open (innermost)', 'answer': 'a'},
                  {'line': 'Line 3', 'var': 'still open', 'answer': 'p'}, {'line': 'Line 4', 'var': 'still open', 'answer': 'none'}],
        'explain': 'The link opens inside the paragraph, so it must close first: the last one opened is the first one closed.'}},
    {'type': 'parsons', 'est': 3, 'prompt': 'Put the lines in order to make a section with a heading, a paragraph and a link inside it.', 'objective': 0,
     'lines': ['<h2>Contact</h2>', '<p>', 'Message us on', '<a href="https://wa.me/2348030000000">WhatsApp</a>', '</p>']},
    {'type': 'fix', 'est': 6, 'objective': 0, 'title': 'Find the bug',
     'brief': 'This page has one mistake. The second heading swallowed the rest of the page. Fix it so both tests pass.',
     'code': '<h1>Lagos Tech Club</h1>\n<h2>About us\n<p>We meet every Saturday at Egbeda.</p>',
     'tests': [{'name': 'The h2 is closed before the paragraph starts', 'js': "document.querySelector('h2') && !document.querySelector('h2 p')"},
               {'name': 'The paragraph is still there', 'js': "(document.querySelector('p')||{}).textContent === 'We meet every Saturday at Egbeda.'"}],
     'hint': 'Look for a tag that was opened but never closed.'},
    {'type': 'modify', 'est': 6, 'objective': 2, 'title': 'Change it',
     'brief': 'Make "our class page" a link to https://ngg.example.org/club — keep the rest of the sentence as it is.',
     'code': '<p>Read our class page before Saturday.</p>',
     'tests': [{'name': 'There is a link inside the paragraph', 'js': "!!document.querySelector('p a')"},
               {'name': 'It goes to https://ngg.example.org/club', 'js': "(document.querySelector('p a')||{}).getAttribute && document.querySelector('p a').getAttribute('href') === 'https://ngg.example.org/club'"},
               {'name': 'The link text is "our class page"', 'js': "(document.querySelector('p a')||{}).textContent && document.querySelector('p a').textContent.trim() === 'our class page'"}],
     'hint': 'Wrap only the three words in <a href="…"> and </a>.'},
    {'type': 'resource', 'est': 12, 'title': 'Read it from the people who write the web’s manual', 'ref': 'mdn-content',
     'do': 'Open MDN’s page "Creating the content" and read two parts only: "Marking up text → Headings" and "Creating links". Then answer — every answer is on that page.',
     'anchorItems': [
        mcq('a1', 2, 2, 'In MDN’s "Creating links" section, what does href stand for?', ['Hypertext reference', 'Hyperlink redirect', 'Home reference', 'HTML reference'], 0,
            ['', 'Close, but MDN gives a different second word.', 'The page explains the h and the ref — open it and look.', 'The page explains the h and the ref — open it and look.']),
        mcq('a2', 2, 2, 'Which link text does MDN use in its four-step example?', ['Mozilla Developer Network', 'Mozilla Manifesto', 'Firefox download', 'Click here'], 1,
            ['That is the site’s name, not the example’s text.', '', 'That is not the example — open the section and look at step 1.', 'MDN warns against vague link text; it is not their example.']),
        mcq('a3', 1, 2, 'According to MDN, how many heading levels does HTML have, and how many will you commonly use?', ['6, and commonly 3 to 4', '6, and always all 6', '4, and commonly 2', '3, and commonly 3'], 0,
            ['', 'MDN says you rarely need them all.', 'Look again at the Headings subsection: there are more levels than that.', 'Look again at the Headings subsection: there are more levels than that.']),
     ]},
    {'type': 'reveal', 'est': 2, 'refers': 0,
     'md': 'At the start you guessed what the browser shows. It shows a **big title** ("Mama Put Kitchen") and a **line of normal text** — the tags never appear. That is the whole job of HTML: label the content, and the browser draws each kind of element in its own way.'},
  ],
  'resources': [
    {'id': 'mdn-content', 'url': 'https://developer.mozilla.org/en-US/docs/Learn_web_development/Getting_started/Your_first_website/Creating_the_content',
     'title': 'Creating the content', 'owner': 'MDN Web Docs (Mozilla Contributors)', 'licence': 'CC-BY-SA 2.5', 'section': 'Marking up text → Headings; Creating links',
     'mb': 0.6, 'required': True},
    {'id': 'fcc-rwd', 'url': 'https://www.freecodecamp.org/learn/2022/responsive-web-design/',
     'title': 'Responsive Web Design (practice on freeCodeCamp)', 'owner': 'freeCodeCamp', 'licence': 'link only', 'section': 'Learn HTML by Building a Cat Photo App — first steps', 'mb': 1.0, 'required': False},
  ],
  'make': {
    'kind': 'sandbox',
    'brief': 'Build the first page of a small business you know — a barber, a bakery, a phone repair shop. It needs: one h1 with the business name; at least two sections, each with an h2 and a paragraph; and a link, with useful words, to a real https:// address (their WhatsApp, Instagram or a map).',
    'explain': 'Why did you choose h2 for your section titles and not h3 or h4? And why did you pick the words you used for your link?',
    'rubric': 'Explains that h2 is the level under the page title in the outline (not chosen for size); link text names the destination; mentions screen readers or the outline for extra insight.',
    'points': 10,
    'starter': '<!-- Write your page here -->\n<h1></h1>\n',
    'solution': '<h1>Tunde Cuts</h1>\n<h2>Prices</h2>\n<p>Low cut ₦2,000. Beard trim ₦1,000.</p>\n<h2>Find us</h2>\n<p>12 Ola Street, Egbeda. <a href="https://wa.me/2348030000000">Book on WhatsApp</a></p>',
    'tests': [
      {'name': 'Exactly one h1, and it has words in it', 'js': "document.querySelectorAll('h1').length === 1 && document.querySelector('h1').textContent.trim().length > 1"},
      {'name': 'At least two h2 section titles', 'js': "document.querySelectorAll('h2').length >= 2"},
      {'name': 'At least two paragraphs with text', 'js': "[...document.querySelectorAll('p')].filter(p => p.textContent.trim().length > 3).length >= 2"},
      {'name': 'No heading level is skipped (no h3–h6 straight under the h1)', 'js': "![...document.querySelectorAll('h3,h4,h5,h6')].some(h => { let e = h.previousElementSibling; while (e && !/^H[1-6]$/.test(e.tagName)) e = e.previousElementSibling; return e && +h.tagName[1] - +e.tagName[1] > 1; })"},
      {'name': 'A link to a full https:// address', 'js': "[...document.querySelectorAll('a[href]')].some(a => /^https:\\/\\/[^\\s]+\\.[^\\s]+/.test(a.getAttribute('href')))"},
      {'name': 'The link text is not "click here" and is not empty', 'js': "[...document.querySelectorAll('a[href]')].some(a => { const t = a.textContent.trim().toLowerCase(); return t.length > 2 && t !== 'click here' && t !== 'here'; })"},
    ],
  },
  'practice': {
    'core': [
      {'title': 'Your school’s page', 'md': 'Write a page for your school: an h1, three h2 sections (Subjects, Clubs, Contact) each with a paragraph, and a link to the school or a map. Read it back: is every tag closed?', 'difficulty': 2},
      {'title': 'Spot the outline', 'md': 'Open any news website on your phone. Write down its h1 and three h2s as you guess them. (Later in the course you will learn to check this with the browser’s tools.)', 'difficulty': 1},
      {'title': 'freeCodeCamp: the first steps', 'md': 'Do the first 10 steps of "Learn HTML by Building a Cat Photo App". Then come back and rebuild step 10’s page in the NGG playground from memory, with your own words.', 'url': 'https://www.freecodecamp.org/learn/2022/responsive-web-design/', 'difficulty': 2},
    ],
    'stretch': [
      {'title': 'Three levels, done right', 'md': 'Make a page for a football league with h1 → h2 (each team) → h3 (Players, Fixtures). Then explain in two sentences why a fourth level would or would not help the reader.', 'difficulty': 3},
      {'title': 'Links that work without sight', 'md': 'Rewrite five "click here" links from a made-up school notice so each one says where it goes. Ask someone to read only the link texts aloud: can they tell where each goes?', 'difficulty': 3},
    ],
    'contest': [
      {'title': 'Validator challenge', 'md': 'Paste your make-task page into the W3C validator and get it to zero errors and zero warnings. Write down every message you fixed and what it meant.', 'url': 'https://validator.w3.org/#validate_by_input', 'benchmark': 'WorldSkills Web Technologies — valid, standards-compliant markup', 'difficulty': 4},
    ],
  },
  'routes': {
    'new': 'Take it slowly: every element is a sandwich. The opening tag is the top slice, the content is the filling, and the closing tag — the one with the slash — is the bottom slice. When one sandwich goes inside another (a link inside a paragraph), the inside one must be finished before the outside one is.',
    'already': 'You know this. Jump to the task and add a third section with an h3 under one of your h2s, then try the contest problem: a page the W3C validator passes with zero warnings.',
  },
  'exitTicket': {'draw': 5, 'fromEarlier': 1},
  'credits': [{'source': 'MDN Web Docs', 'url': 'https://developer.mozilla.org/', 'licence': 'CC-BY-SA 2.5', 'changes': 'linked and quoted for anchored questions; no text adapted'}],
  'pool': [
    # objective 0 — tags and nesting
    mcq('p1', 0, 1, 'What does the slash in </p> mean?', ['It closes the paragraph', 'It makes the text italic', 'It opens a new paragraph', 'It hides the paragraph'], 0,
        ['', 'Italic is a different element.', 'An opening tag has no slash.', 'Nothing is hidden; the slash ends the element.']),
    mcq('p2', 0, 2, 'Which line is nested correctly?', ['<p>Call <a href="https://wa.me/1">us</p></a>', '<p>Call <a href="https://wa.me/1">us</a></p>', '<a href="https://wa.me/1"><p>Call us</a></p>', '<p>Call <a href="https://wa.me/1">us</a>'], 1,
        ['The paragraph closes before the link inside it does — the last opened must close first.', '', 'The link closes before the paragraph inside it does.', 'The paragraph is never closed.']),
    mcq('p3', 0, 2, 'How many elements are in this code?', ['1', '2', '3', '4'], 2,
        ['Count each opening tag.', 'Count the link too — it is inside the paragraph but still an element.', '', 'A closing tag is not a new element.'], code='<h1>Menu</h1>\n<p>Rice, <a href="https://x.ng">order</a></p>'),
    {'id': 'p4', 'kind': 'short', 'objective': 0, 'difficulty': 2, 'prompt': 'This paragraph is missing its end. Type exactly the tag that closes it:  <p>See you on Saturday',
     'accept': ['</p>'], 'why': 'A closing tag is the opening tag with a slash after the <.'},
    {'id': 'p5', 'kind': 'order', 'objective': 0, 'difficulty': 3, 'prompt': 'Arrange these so the link sits inside the paragraph, correctly nested.',
     'lines': ['<p>', 'Book a seat on', '<a href="https://wa.me/1">WhatsApp</a>', '</p>']},
    mcq('p6', 0, 3, 'A page shows everything after a heading as one giant heading. What is the most likely cause?', ['The heading was never closed', 'The heading has no h1', 'There are too many paragraphs', 'The page has no title'], 0,
        ['', 'An h2 or h3 can stand without an h1 near it; this is not what causes it.', 'Paragraphs do not make text into a heading.', 'The title is in the browser tab; it does not change the body.']),
    # objective 1 — headings and paragraphs
    mcq('p7', 1, 1, 'How many h1 elements should a normal page have?', ['None', 'One', 'One per section', 'As many as you like'], 1,
        ['Every page needs a main title.', '', 'Sections start with h2.', 'Several h1s make the outline confusing for screen readers and search engines.']),
    mcq('p8', 1, 2, 'A blog post has the title "How I saved ₦10,000", then sections "The plan" and "What went wrong". What should the section titles be?', ['<h1>', '<h2>', '<h4>', '<p><b>'], 1,
        ['The post’s title is already the h1.', '', 'Skipping to h4 breaks the outline.', 'Bold text is not a heading; a screen reader cannot jump to it.']),
    mcq('p9', 1, 2, 'Why should you not choose <h4> just because it is smaller?', ['h4 does not work on phones', 'Headings describe the outline; size is CSS’s job', 'h4 is not real HTML', 'It makes the page load slower'], 1,
        ['It works everywhere — the problem is meaning, not support.', '', 'h1 to h6 are all real.', 'Speed is not the reason.']),
    mcq('p10', 1, 3, 'Which outline is correct for a page about a school with a "Clubs" section that contains "Chess" and "Drama"?', ['h1 School, h2 Clubs, h3 Chess, h3 Drama', 'h1 School, h3 Clubs, h2 Chess, h2 Drama', 'h1 School, h1 Clubs, h2 Chess, h2 Drama', 'h2 School, h2 Clubs, h2 Chess, h2 Drama'], 0,
        ['', 'A section cannot be a lower level than the things inside it.', 'Only the page title is h1.', 'Everything at one level means there is no outline.']),
    {'id': 'p11', 'kind': 'short', 'objective': 1, 'difficulty': 1, 'prompt': 'Type the tag you would open for an ordinary sentence of text.', 'accept': ['<p>', 'p'], 'why': 'Sentences of ordinary text go in a paragraph, <p>.'},
    mcq('p12', 1, 2, 'Which of these is NOT a heading?', ['<h1>', '<h3>', '<head>', '<h6>'], 2,
        ['h1 is the main heading.', 'h3 is a heading.', '', 'h6 is the smallest heading.'], explain='<head> holds information about the page (like its title for the tab); it is not shown as a heading.'),
    # objective 2 — links
    mcq('p13', 2, 1, 'Which attribute gives a link its address?', ['src', 'href', 'link', 'to'], 1,
        ['src is for things like images.', '', 'There is no link attribute on <a>.', 'There is no to attribute.']),
    mcq('p14', 2, 2, 'Which link works and tells people where it goes?', ['<a>wa.me/2348030000000</a>', '<a href="https://wa.me/2348030000000">Chat with us on WhatsApp</a>', '<a href="wa.me/2348030000000">Click here</a>', '<a href="https://wa.me/2348030000000"></a>'], 1,
        ['No href, so it goes nowhere.', '', 'No https://, and "Click here" says nothing.', 'Empty link text: nothing to tap or read.']),
    mcq('p15', 2, 3, 'Your link is <a href="www.paystack.com">Pay</a>. It opens a "page not found" on your own site. Why?', ['Paystack is down', 'The href has no https://, so the browser treats it as a page on your site', 'Link text must be longer', 'href must come after the text'], 1,
        ['The error is on your site, not theirs.', '', 'Short text is allowed.', 'Attributes go in the opening tag; order is not the problem.']),
    {'id': 'p16', 'kind': 'short', 'objective': 2, 'difficulty': 2, 'prompt': 'Fill the gap so the link goes to https://ngg.example.org :   <a ____="https://ngg.example.org">NGG</a>', 'accept': ['href'], 'why': 'The address of a link always goes in href.'},
    mcq('p17', 2, 2, 'What will a screen reader say for a page full of links that all read "here"?', ['Where each one goes', '"here, here, here" — no clue where they go', 'Nothing; screen readers skip links', 'The address of each link'], 1,
        ['It reads the link text, and the text says nothing.', '', 'Screen readers announce links.', 'It reads the text, not the address.']),
    mcq('p18', 2, 3, 'Which part of this link do people see and tap?', ['https://maps.app.goo.gl/x', 'href', 'Find our shop', 'a'], 2,
        ['That is the address, hidden in the attribute.', 'That is the attribute’s name.', '', 'That is the element’s name.'], code='<a href="https://maps.app.goo.gl/x">Find our shop</a>'),
  ],
}

def main():
    d = json.loads(SEED.read_text())
    hit = [l for l in d['lessons'] if l['course'] == 'Coding' and l['week'] == 1 and l['position'] == 2]
    assert len(hit) == 1, 'reference lesson not found'
    l = hit[0]
    for k in [k for k in l if k not in ('course', 'level', 'week', 'position', 'title', 'summary', 'durationMins', 'materials', 'checks', 'body')]:
        del l[k]
    l.update({k: v for k, v in V2.items()})
    SEED.write_text(json.dumps(d, ensure_ascii=False, indent=2) + '\n')
    print('wrote v2 lesson:', l['title'], '·', len(V2['steps']), 'steps ·', len(V2['pool']), 'pool items ·', sum(s.get('est', 0) for s in V2['steps']), 'min of steps')

if __name__ == '__main__':
    main()
