/* The workshop kit: what a freeCodeCamp-style step check expects to find, for NGG's own sandbox
   (assets/sandbox/code-sandbox.html, message 'ngg-page'). Built by tools/workshop-kit/build.js into
   assets/sandbox/workshop-kit.js — never edited by hand.

     assert     Chai's assert (chai 4.3.7, MIT) — the checks are written against it.
     __helpers  freeCodeCamp's curriculum helpers 1.1.0 (BSD-3-Clause): CSSHelp, removeHtmlComments, …
                The version freeCodeCamp's own client used at the June 2023 snapshot the workshops come from.
     $          a tiny stand-in for the few jQuery calls the old checks make ($(sel), .length, [i], .css, .attr,
                .text, .children, .find, .last). Nothing else of jQuery is needed, so none of it is shipped.

   The kit runs INSIDE the learner's page, so CSSHelp reads that page's own style sheets. */
import { assert } from 'chai';
import * as helpers from './vendor/curriculum-helpers-1.1.0/index.js';

function wrap(els, doc) {
  const list = Array.from(els).filter(Boolean);
  const q = Object.assign(list, {
    css(prop) { const el = list[0]; return el ? doc.defaultView.getComputedStyle(el).getPropertyValue(prop) : undefined; },
    attr(name) { const el = list[0]; const v = el ? el.getAttribute(name) : null; return v === null ? undefined : v; },
    text() { return list.map(el => el.textContent).join(''); },
    children(sel) { return wrap(list.flatMap(el => Array.from(el.children)).filter(c => !sel || c.matches(sel)), doc); },
    find(sel) { return wrap(list.flatMap(el => Array.from(el.querySelectorAll(sel))), doc); },
    last() { return wrap(list.length ? [list[list.length - 1]] : [], doc); },
    first() { return wrap(list.length ? [list[0]] : [], doc); },
    eq(i) { return wrap(list[i < 0 ? list.length + i : i] ? [list[i < 0 ? list.length + i : i]] : [], doc); },
    is(sel) { return list.some(el => el.matches(sel)); },
    hasClass(c) { return list.some(el => el.classList.contains(c)); },
    html() { const el = list[0]; return el ? el.innerHTML : undefined; },
  });
  return q;
}
function makeDollar(doc) {
  return function $(x) {
    if (typeof x === 'string') return wrap(doc.querySelectorAll(x), doc);
    if (x && x.nodeType) return wrap([x], doc);
    if (x && typeof x.length === 'number') return wrap(Array.from(x), doc);
    return wrap([], doc);
  };
}

window.__NGG_KIT = { assert, __helpers: helpers, makeDollar };
