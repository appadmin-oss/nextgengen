/* NGG code editor — the bundle behind vendor/ngg-editor/ngg-editor.js (built by tools/code-editor/build.js).

   CodeMirror 6 — the editor inside Chrome's and Firefox's developer tools, Replit and the Svelte playground —
   with the HTML, CSS and JavaScript language packs and Emmet. A learner types in the same kind of editor the
   people who build the web use: colours for the parts of the code, tags and brackets that close themselves,
   suggestions as they type, undo, search (Ctrl+F), and Emmet (type ul>li*3 and press Tab).

   window.NGGEditor.create(parent, opts) → handle
     opts.doc       the text
     opts.lang      'html' | 'css' | 'js'
     opts.label     the accessible name of the editing area
     opts.region    { from, to } 1-based lines to mark as "your change goes here", or null
     opts.onChange  (text) → void, on every edit
     opts.onRun     () → void, on Ctrl/Cmd+Enter
     opts.readOnly  true for a code sample the learner reads but does not edit
   handle: getDoc(), setDoc(text), setRegion(r), goToLine(n), focus(), destroy()
   window.NGGEditor.confetti(opts) — canvas-confetti; nothing when the learner asked for reduced motion. */
import { EditorView, basicSetup } from 'codemirror';
import { EditorState, Compartment, StateField, StateEffect, RangeSetBuilder, Prec } from '@codemirror/state';
import { Decoration, keymap } from '@codemirror/view';
import { indentWithTab } from '@codemirror/commands';
import { indentUnit } from '@codemirror/language';
import { html } from '@codemirror/lang-html';
import { css } from '@codemirror/lang-css';
import { javascript } from '@codemirror/lang-javascript';
import { abbreviationTracker, emmetConfig } from '@emmetio/codemirror6-plugin';
import { oneDark } from '@codemirror/theme-one-dark';
import confetti from 'canvas-confetti';

// Emmet's tracker is put ahead of Tab-to-indent: with an abbreviation under the cursor, Tab expands it; otherwise it indents.
const LANGS = {
  html: () => [html({ autoCloseTags: true, matchClosingTags: true }), emmetConfig.of({ syntax: 'html' }), Prec.high(abbreviationTracker())],
  css: () => [css(), emmetConfig.of({ syntax: 'css' }), Prec.high(abbreviationTracker())],
  js: () => [javascript()],
};

// "Your change goes here": a tint on the step's lines, so the learner can see where to work without hunting.
const setRegion = StateEffect.define();
const regionLine = Decoration.line({ class: 'cm-ngg-region' });
const regionField = StateField.define({
  create: () => ({ r: null, deco: Decoration.none }),
  update(v, tr) {
    let r = v.r;
    for (const e of tr.effects) if (e.is(setRegion)) r = e.value;
    if (r && tr.docChanged && !tr.effects.some(e => e.is(setRegion))) {
      // Lines typed inside the region grow it; lines typed above it move it.
      const before = tr.startState.doc.lines, after = tr.state.doc.lines, grew = after - before;
      let at = null; tr.changes.iterChangedRanges((fA) => { if (at === null) at = tr.startState.doc.lineAt(fA).number; });
      if (grew && at !== null) r = at < r.from ? { from: r.from + grew, to: r.to + grew } : at <= r.to + 1 ? { from: r.from, to: Math.max(r.from, r.to + grew) } : r;
    }
    if (r === v.r && !tr.docChanged) return v;
    if (!r) return { r: null, deco: Decoration.none };
    const b = new RangeSetBuilder(), doc = tr.state.doc;
    for (let n = Math.max(1, r.from); n <= Math.min(doc.lines, r.to); n++) b.add(doc.line(n).from, doc.line(n).from, regionLine);
    return { r, deco: b.finish() };
  },
  provide: f => EditorView.decorations.from(f, v => v.deco),
});

const theme = EditorView.theme({
  '&': { fontSize: '15px', height: '100%' },
  '.cm-scroller': { fontFamily: 'ui-monospace, "SF Mono", Menlo, Consolas, monospace', lineHeight: '1.55' },
  '.cm-content': { padding: '8px 0' },
  '.cm-ngg-region': { backgroundColor: 'rgba(245, 176, 38, 0.2)', boxShadow: 'inset 3px 0 0 #f5b026' },
  '&.cm-focused': { outline: '3px solid #f5b026', outlineOffset: '1px' },
}, { dark: true });

function create(parent, opts) {
  opts = opts || {};
  const lang = new Compartment(), ro = new Compartment();
  const run = keymap.of([{ key: 'Mod-Enter', preventDefault: true, run: () => { if (opts.onRun) opts.onRun(); return true; } }]);
  const view = new EditorView({
    parent,
    state: EditorState.create({
      doc: String(opts.doc || ''),
      extensions: [
        run, basicSetup, keymap.of([indentWithTab]), indentUnit.of('  '), EditorState.tabSize.of(2),
        lang.of((LANGS[opts.lang] || LANGS.html)()), ro.of(EditorState.readOnly.of(!!opts.readOnly)),
        regionField, oneDark, theme, EditorView.lineWrapping,
        EditorView.contentAttributes.of({ 'aria-label': String(opts.label || 'Code'), autocapitalize: 'off', autocorrect: 'off', spellcheck: 'false' }),
        EditorView.updateListener.of(u => { if (u.docChanged && opts.onChange) opts.onChange(u.state.doc.toString()); }),
      ],
    }),
  });
  const h = {
    view,
    getDoc: () => view.state.doc.toString(),
    setDoc(text) {
      text = String(text || '');
      if (text === view.state.doc.toString()) return;
      view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: text } });
    },
    setRegion(r) { view.dispatch({ effects: setRegion.of(r && r.from ? { from: r.from, to: Math.max(r.from, r.to) } : null) }); },
    goToLine(n, focus) {
      const doc = view.state.doc, line = doc.line(Math.max(1, Math.min(doc.lines, n || 1)));
      view.dispatch({ selection: { anchor: line.to }, effects: EditorView.scrollIntoView(line.from, { y: 'center' }) });
      if (focus) view.focus();
    },
    focus: () => view.focus(),
    destroy: () => view.destroy(),
  };
  if (opts.region) h.setRegion(opts.region);
  return h;
}

function fire(o) {
  try { if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) return; } catch (_) { /* no matchMedia: play it */ }
  confetti(Object.assign({ particleCount: 90, spread: 70, origin: { y: 0.7 }, disableForReducedMotion: true }, o || {}));
}

window.NGGEditor = { create, confetti: fire, version: 1 };
