/* NGG project checks — the helpers every check in assets/projects/ uses (window.__NGG_P).
 *
 * NGG's own code (owner: the NGG owner; version date 12 Dec 2026). The player sends it to the sandbox after the
 * workshop kit, in the same message (assets/sandbox/code-sandbox.html, 'ngg-page'), so it loads before the
 * learner's page. tools/ngg-projects/ builds each check as "(check)(__NGG_P)".
 *
 * A project check never compares the learner's code with an answer. It calls their functions on cases they
 * have not seen, or looks at the page their code made, and throws an Error that says, in plain words, what it
 * saw. Any code that behaves well passes.
 */
(function () {
  function show(v) {
    try {
      if (v === undefined) return 'nothing (undefined)';
      if (typeof v === 'function') return 'a function';
      var s = JSON.stringify(v);
      if (s === undefined) return String(v);
      return s.length > 160 ? s.slice(0, 157) + '…' : s;
    } catch (e) { return String(v); }
  }
  function fail(msg) { throw new Error(msg); }
  /* A function they wrote, by name — `function f` and `const f = …` both, as the page's own scripts see it. */
  function fn(name) {
    var f;
    try { f = (0, eval)('typeof ' + name + ' === "function" ? ' + name + ' : undefined'); } catch (e) { f = undefined; }
    if (typeof f !== 'function') {
      fail('There is no function called ' + name + ' yet. Write  function ' + name + '(…) { … }  in script.js. '
        + 'If you did, open the Console: a mistake higher up can stop the whole script.');
    }
    return f;
  }
  /* Call it the way the check needs to, and say exactly which call went wrong if it crashes. */
  function call(name, args) {
    var f = fn(name), shown = args.map(show).join(', ');
    try { return f.apply(null, args); }
    catch (e) { fail(name + '(' + shown + ') crashed: ' + String(e && e.message || e)); }
  }
  function same(a, b) { return JSON.stringify(a) === JSON.stringify(b); }
  /* Fixed-seed random numbers: the same hidden cases every time, none of them written in the lesson. */
  function rng(seed) {
    var a = seed >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function int(r, lo, hi) { return lo + Math.floor(r() * (hi - lo + 1)); }
  function all(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }
  function text(el) { return String((el && el.textContent) || '').replace(/\s+/g, ' ').trim(); }
  /* What a person can read on the page: the body's text without the code in its <script> and <style>. */
  function pageText() {
    var c = document.body ? document.body.cloneNode(true) : null;
    if (!c) return '';
    Array.prototype.slice.call(c.querySelectorAll('script, style, template, noscript')).forEach(function (n) { n.parentNode.removeChild(n); });
    return text(c);
  }
  function words(s) { return String(s || '').trim().split(/\s+/).filter(Boolean).length; }
  /* WCAG contrast between an element's text and the first solid background behind it (white if none). */
  function rgb(c) {
    var m = String(c).match(/rgba?\(([^)]+)\)/);
    if (!m) return null;
    var p = m[1].split(/[\s,\/]+/).filter(Boolean).map(Number);
    return { r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 };
  }
  function lum(c) {
    function ch(v) { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }
    return 0.2126 * ch(c.r) + 0.7152 * ch(c.g) + 0.0722 * ch(c.b);
  }
  function behind(el) {
    for (var n = el; n && n.nodeType === 1; n = n.parentElement) {
      var c = rgb(getComputedStyle(n).backgroundColor);
      if (c && c.a > 0.5) return c;
    }
    return { r: 255, g: 255, b: 255, a: 1 };
  }
  function contrast(el) {
    var f = rgb(getComputedStyle(el).color) || { r: 0, g: 0, b: 0 }, l1 = lum(f), l2 = lum(behind(el));
    return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
  }
  /* A form control's name as a screen reader hears it: a <label for>, a wrapping <label>, or aria-label. */
  function labelOf(el) {
    if (!el) return '';
    var t = '';
    if (el.id) all('label').forEach(function (l) { if (l.htmlFor === el.id) t += ' ' + text(l); });
    if (el.closest && el.closest('label')) t += ' ' + text(el.closest('label'));
    t += ' ' + (el.getAttribute('aria-label') || '');
    var by = el.getAttribute('aria-labelledby');
    if (by) by.split(/\s+/).forEach(function (id) { t += ' ' + text(document.getElementById(id)); });
    return t.replace(/\s+/g, ' ').trim();
  }
  /* Type into a box the way a person does, so `input` and `change` listeners run. */
  function type(el, value) {
    el.value = value;
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
  }
  window.__NGG_P = { show: show, fail: fail, fn: fn, call: call, same: same, rng: rng, int: int, all: all, text: text,
    words: words, pageText: pageText, contrast: contrast, labelOf: labelOf, type: type };
})();
