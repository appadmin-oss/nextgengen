#!/usr/bin/env node
/* ============================================================================
   Baseline & endline in the Control Room (src/modules/control/cr-tab-programme.jsx).

   The screen that makes the measurement real. What it must not do is let a reader take the headline without the
   things that qualify it. These promises were held by tests/ui-smoke.js against the first Control Room's panel
   (AdminAssessment); that panel was mounted by nothing once Control Room v2 drew the same screen, and it went
   (2 Dec 2026). The promises did not: they are held here against what staff actually see, by driving the v2
   screen's own block builders (crPgGainBlocks, the tab's blocks(), the catalogue drawer) with the same fixtures.

     · the headline is the PAIRED per-child change, with its interval;
     · beside their own baseline AND the whole edition's, labelled apart;
     · every caveat stands ABOVE the breakdowns — a reader who has absorbed the split by sex does not go back;
     · how many did not return, and which way that cuts;
     · a group too small to carry a claim says so instead of a verdict;
     · an instrument where a FALL is the win is coloured as the improvement, not by its sign;
     · provenance travels with the result, and the catalogue says what adapting it needs.

   Run: node tests/cr-assess.test.js
   ========================================================================== */
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const esbuild = require('esbuild');

const ROOT = path.resolve(__dirname, '..');
const T = { React: { createElement: () => null, Fragment: 'F' }, CR_TAB_DEFS: {}, NGGApi: {}, console };
vm.createContext(T);
vm.runInContext(fs.readFileSync(path.join(ROOT, 'src/modules/control/cr-core.jsx'), 'utf8'), T);
const prog = esbuild.transformSync(fs.readFileSync(path.join(ROOT, 'src/modules/control/cr-tab-programme.jsx'), 'utf8'), { loader: 'jsx' }).code;
vm.runInContext(prog + '\n;Object.assign(this, { crPgGainBlocks, crPgCatOpen });', T);

let passed = 0, failed = 0;
const ok = (label, cond, extra) => { if (cond) { passed++; console.log('  ✓ ' + label); } else { failed++; console.log('  ✗ FAIL: ' + label + (extra ? '\n      ' + extra : '')); } };

const GAIN = {
  instrument: { instrumentId: 'AI-1', name: 'EGRA oral reading', domainLabel: 'Literacy', maxScore: 50, version: 1, scale: 'points', source: '', citation: '' },
  pctMeaningful: true, unit: '', higherIsBetter: true, improved: true,
  baselineMean: 20.8, pairedBaselineMean: 19.0, satBaseline: 40, satEndline: 24, paired: 24,
  baselineMeanPct: 41.5, pairedBaselinePct: 38.0,
  gain: { n: 24, mean: 8.4, sd: 5.1, lo: 6.2, hi: 10.6, d: 1.65, significant: true, tooThin: false },
  bySex: [{ group: 'Female', n: 13, meanGain: 9.1, lo: 6.0, hi: 12.2, significant: true, tooThin: false },
    { group: 'Male', n: 11, meanGain: 7.6, lo: 4.1, hi: 11.1, significant: true, tooThin: false },
    { group: 'Not recorded', n: 2, meanGain: 3.0, lo: -9.0, hi: 15.0, significant: false, tooThin: true }],
  byBand: [{ group: 'Primary 4–6', n: 15, meanGain: 9.0, lo: 6.1, hi: 11.9, significant: true, tooThin: false }], byCentre: [],
  attrition: { baselineOnly: 16, endlineOnly: 0, bias: { leftMean: 33.0, stayedMean: 38.0, deltaPoints: 5.0, direction: 'leavers_were_weaker' } },
  caveats: [
    { level: 'method', text: 'Pre/post with no comparison group. This measures how much these children changed, not how much of the change the programme caused.' },
    { level: 'warn', text: '60% of the children who sat the baseline came back for the endline.' },
  ],
};
const RATE = {
  instrument: { instrumentId: 'AI-2', name: 'SDQ total difficulties', domainLabel: 'Social & emotional', maxScore: 40, version: 1, scale: 'points',
    source: 'Robert Goodman / Youthinmind', citation: 'Goodman, R. (1997).' },
  pctMeaningful: true, unit: 'difficulties score (lower is better)', higherIsBetter: false, improved: true,
  baselineMean: 21.0, pairedBaselineMean: 20.8, satBaseline: 20, satEndline: 18, paired: 18, baselineMeanPct: 52.5, pairedBaselinePct: 52.0,
  gain: { n: 18, mean: -4.5, sd: 2.9, lo: -5.9, hi: -3.1, d: -1.55, significant: true, tooThin: false },
  bySex: [], byBand: [], byCentre: [], attrition: { baselineOnly: 2, endlineOnly: 0, bias: null },
  caveats: [{ level: 'method', text: 'On this instrument a LOWER score is the better result, so a negative change is the improvement.' }],
};
const text = b => JSON.stringify(b);

console.log('the headline and what qualifies it');
const g = T.crPgGainBlocks(GAIN, {});
const kp = g[0], items = kp.items || [], item = l => items.find(x => x.l.indexOf(l) === 0) || {};
ok('the headline is the per-child change, with its interval', kp.type === 'kpis' && /\+8\.4/.test(item('Mean change, per child').v) && /6\.2 to 10\.6/.test(item('Mean change, per child').dn || ''), text(item('Mean change, per child')));
ok('…beside the paired baseline AND the whole edition’s, labelled apart', item('Their baseline').v === '38%' && /Whole edition 41\.5%/.test(item('Their baseline').dn));
ok('…and how many sat both papers', item('Sat both papers').v === '24' && /40 baseline · 24 endline/.test(item('Sat both papers').dn));
ok('how many did not return, and that the leavers scored lower', item('Did not return').v === '16' && /33% vs 38%/.test(item('Did not return').dn || ''), text(item('Did not return')));
const firstTable = g.findIndex(b => b.type === 'table'), caveatsAt = g.map((b, i) => b.type === 'note' ? i : -1).filter(i => i >= 0);
ok('every caveat stands above the breakdowns', caveatsAt.length === 2 && firstTable > Math.max(...caveatsAt), 'notes at ' + caveatsAt + ', first table at ' + firstTable);
ok('…including that a pre/post with no comparison group is not an effect of the programme', g.some(b => b.type === 'note' && /not how much of the change the programme caused/.test(b.text)));

console.log('a group too small to carry a claim');
const sex = g.find(b => b.type === 'table' && /by sex/.test(b.title));
const verdict = grp => ((sex.rows.find(r => r.cells[0].t === grp) || {}).cells || [])[4] || {};
ok('says “Too few to say” instead of a verdict', verdict('Not recorded').t === 'Too few to say' && verdict('Not recorded').tone === 'warn');
ok('…while a group that carries one is “Clear of zero”', verdict('Female').t === 'Clear of zero' && verdict('Female').tone === 'ok');

console.log('an instrument where a fall is the win');
const r = T.crPgGainBlocks(RATE, {}), ri = (r[0].items || []).find(x => x.l.indexOf('Mean change, per child') === 0) || {};
ok('a negative change on a lower-is-better instrument reads as the improvement it is', /-4\.5/.test(ri.v) && ri.tone === 'up' && ri.d === 'Improvement', text(ri));
ok('…its unit says which direction is better', /lower is better/.test(ri.l));
ok('…and the caveat says so in words', r.some(b => b.type === 'note' && /LOWER score is the better result/.test(b.text)));
ok('provenance travels with the result', /Robert Goodman \/ Youthinmind · Goodman, R\. \(1997\)\./.test(r[0].sub));

console.log('the catalogue');
let drawn = null;
T.crPgCatOpen({ drawer: d => { drawn = d; } }, { key: 'egra.orf', family: 'EGRA', name: 'EGRA · Oral reading fluency', domainLabel: 'Literacy', scale: 'rate', unit: 'correct words per minute',
  adapt: 'Passage must be levelled to the local curriculum.', source: 'RTI International, for USAID', licence: 'Public good', citation: 'RTI International. (2015). EGRA Toolkit.', sourceUrl: 'https://shared.rti.org/', adopted: null });
const sec = h => (drawn.sections.filter(Boolean).find(s => s.h === h) || {});
ok('an entry names the publisher, the licence and the citation', JSON.stringify(sec('Provenance').rows).includes('RTI International, for USAID') && JSON.stringify(sec('Provenance').rows).includes('Public good') && JSON.stringify(sec('Provenance').rows).includes('EGRA Toolkit'));
ok('…and the local adaptation it needs before a child sits it', /levelled to the local curriculum/.test(sec('Before you use it').text || ''));

console.log('\n' + (failed ? '❌ FAIL: ' : '✅ PASS: ') + passed + ' passed, ' + failed + ' failed (assessments)');
process.exit(failed ? 1 : 0);
