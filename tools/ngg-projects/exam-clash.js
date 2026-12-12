/* NGG project: Exam Clash Finder — times, overlaps and checking every pair once.
   Owner: the NGG owner. Version date: 12 Dec 2026. Rules for writing a project: tools/ngg-projects/README.md. */
'use strict';

const S1 = `// A school timetable writes times like "09:30" and "13:05".
// Computers compare numbers more easily than text.
// Write toMinutes(time): how many minutes after midnight is that time?

function toMinutes(time) {

}
`;
const T1a = `function toMinutes(time) {
  const parts = String(time).split(":");
  if (parts.length !== 2) return null;
  const h = Number(parts[0]);
  const m = Number(parts[1]);
  if (parts[0] === "" || parts[1].length !== 2) return null;
  if (!Number.isInteger(h) || !Number.isInteger(m)) return null;
  if (h < 0 || h > 23 || m < 0 || m > 59) return null;
  return h * 60 + m;
}
`;
const T1b = `const toMinutes = time => {
  const match = /^(\\d{1,2}):(\\d{2})$/.exec(time);
  if (!match) return null;
  const hours = parseInt(match[1], 10), minutes = parseInt(match[2], 10);
  return hours < 24 && minutes < 60 ? hours * 60 + minutes : null;
};
`;
const C2a = T1a + `
function clash(a, b) {
  if (a.day !== b.day) return false;
  return toMinutes(a.start) < toMinutes(b.end) && toMinutes(b.start) < toMinutes(a.end);
}
`;
// A different way: the exams do NOT clash if one ends before (or as) the other starts.
const C2b = T1b + `
function clash(first, second) {
  if (first.day !== second.day) {
    return false;
  }
  const firstEndsBefore = toMinutes(first.end) <= toMinutes(second.start);
  const secondEndsBefore = toMinutes(second.end) <= toMinutes(first.start);
  return !(firstEndsBefore || secondEndsBefore);
}
`;
const F3a = C2a + `
function findClashes(exams) {
  const found = [];
  for (let i = 0; i < exams.length; i++) {
    for (let j = i + 1; j < exams.length; j++) {
      if (clash(exams[i], exams[j])) found.push([exams[i].subject, exams[j].subject]);
    }
  }
  return found;
}
`;
const F3b = C2b + `
function findClashes(exams) {
  return exams.flatMap((a, i) => exams.slice(i + 1)
    .filter(b => clash(a, b))
    .map(b => [b.subject, a.subject]));
}
`;

module.exports = {
  slug: 'exam-clash',
  title: 'Exam Clash Finder',
  skill: 'JavaScript: times, overlaps and checking every pair',
  icon: 'ph-calendar-x',
  kind: 'js',
  level: 2,
  intro: 'Two exams at the same time is a disaster — someone has to be in two rooms at once. Build a clash finder a school could really use. Think carefully about the edges: does an exam that ends at 10:00 clash with one that starts at 10:00?',
  missions: [
    {
      title: 'Times as numbers',
      problem: 'Write `toMinutes(time)`. It turns a time like `"09:30"` into minutes after midnight: **570**.\n\n- `"9:05"` (one digit for the hour) is fine: **545**.\n- A time that cannot be real — `"25:00"`, `"9:60"`, `"nine"`, `""` — gives back `null`.',
      files: { 'script.js': S1 },
      principles: [
        {
          id: 'minutes', name: 'Real times become the right number of minutes',
          why: 'Every later check depends on this. If 13:05 turns into the wrong number, every clash found from it will be wrong too.',
          check: P => {
            const list = [['09:30', 570], ['9:05', 545], ['00:00', 0], ['23:59', 1439], ['13:05', 785], ['12:00', 720]];
            const r = P.rng(31);
            for (let i = 0; i < 12; i++) { const h = P.int(r, 0, 23), m = P.int(r, 0, 59); list.push([(h < 10 && r() < 0.5 ? '' + h : String(h).padStart(2, '0')) + ':' + String(m).padStart(2, '0'), h * 60 + m]); }
            list.forEach(c => {
              const got = P.call('toMinutes', [c[0]]);
              if (got !== c[1]) P.fail('toMinutes("' + c[0] + '") gave ' + P.show(got) + '. It is ' + c[1] + ' minutes after midnight.');
            });
          },
        },
        {
          id: 'bad-times', name: 'Impossible times are null',
          why: 'A timetable that says 25:00 has a typo. Saying "that is not a time" helps someone find the mistake; quietly turning it into a number hides it.',
          check: P => {
            ['25:00', '9:60', '24:00', 'nine', '', '12', '12:5', '-1:30', '10:30 am'].forEach(t => {
              const got = P.call('toMinutes', [t]);
              if (got !== null) P.fail('toMinutes("' + t + '") gave ' + P.show(got) + '. That is not a real time, so give back null.');
            });
          },
        },
      ],
      think: [
        'How many minutes are in one hour? So how many minutes is 9 hours and 30 minutes?',
        'How can you split "09:30" into the part before the colon and the part after?',
        'Make a list of ways a time can be wrong. How will your function notice each one?',
      ],
      reason: 'How does your function decide a time is impossible? Which wrong times did you think of yourself?',
      solutions: [{ 'script.js': T1a }, { 'script.js': T1b }],
      wrong: [
        { fails: 'bad-times', note: 'accepts 25:00', files: { 'script.js': 'function toMinutes(t) { const p = String(t).split(":"); if (p.length !== 2) return null; return Number(p[0]) * 60 + Number(p[1]); }\n' } },
        { fails: 'minutes', note: 'hours times 100', files: { 'script.js': T1a.replace('h * 60 + m', 'h * 100 + m') } },
        { fails: 'bad-times', note: 'NaN instead of null', files: { 'script.js': 'function toMinutes(t) { const p = String(t).split(":"); const h = parseInt(p[0], 10), m = parseInt(p[1], 10); if (h > 23 || m > 59) return null; return h * 60 + m; }\n' } },
      ],
    },
    {
      title: 'Do two exams clash?',
      problem: 'An exam looks like this: `{ subject: "Maths", day: "Mon", start: "09:00", end: "11:00" }`.\n\nWrite `clash(a, b)`. It gives back `true` if a student could not sit both, and `false` if they could.\n\nThink hard about the edges. What about two exams on different days? One that ends at 10:00 and one that starts at 10:00?',
      principles: [
        {
          id: 'overlap', name: 'Overlapping exams on the same day clash',
          why: 'If the times overlap at all, even by one minute, one student would need to be in two rooms.',
          check: P => {
            const e = (s, d, a, b) => ({ subject: s, day: d, start: a, end: b });
            [[e('A', 'Mon', '09:00', '11:00'), e('B', 'Mon', '10:00', '12:00')], [e('A', 'Tue', '09:00', '12:00'), e('B', 'Tue', '10:00', '10:30')],
             [e('A', 'Wed', '13:00', '14:00'), e('B', 'Wed', '13:00', '14:00')], [e('A', 'Thu', '08:00', '09:01'), e('B', 'Thu', '09:00', '10:00')]].forEach(c => {
              const got = P.call('clash', c);
              if (got !== true) P.fail('clash gave ' + P.show(got) + ' for ' + c[0].start + '–' + c[0].end + ' and ' + c[1].start + '–' + c[1].end + ' on the same day. Those overlap.');
            });
          },
        },
        {
          id: 'apart', name: 'Separate times or days do not clash',
          why: 'Calling it a clash when it is not would make the school move an exam for no reason.',
          check: P => {
            const e = (s, d, a, b) => ({ subject: s, day: d, start: a, end: b });
            [[e('A', 'Mon', '09:00', '10:00'), e('B', 'Mon', '13:00', '14:00')], [e('A', 'Mon', '09:00', '11:00'), e('B', 'Tue', '09:00', '11:00')]].forEach(c => {
              const got = P.call('clash', c);
              if (got !== false) P.fail('clash gave ' + P.show(got) + ' for ' + c[0].day + ' ' + c[0].start + '–' + c[0].end + ' and ' + c[1].day + ' ' + c[1].start + '–' + c[1].end + '. Those can both be sat.');
            });
          },
        },
        {
          id: 'touching', name: 'Ending as the other begins is not a clash',
          why: 'If one exam ends at 10:00 and the next starts at 10:00, a student can sit both. The times only touch; they do not overlap.',
          check: P => {
            const e = (s, d, a, b) => ({ subject: s, day: d, start: a, end: b });
            const a = e('English', 'Fri', '09:00', '10:00'), b = e('Science', 'Fri', '10:00', '11:30');
            const got = P.call('clash', [a, b]);
            if (got !== false) P.fail('clash gave ' + P.show(got) + ' for 09:00–10:00 and 10:00–11:30. They only touch, so a student can sit both.');
          },
        },
        {
          id: 'either-order', name: 'The order you ask in does not matter',
          why: 'Maths clashing with English is the same fact as English clashing with Maths. A rule that gives different answers depending on the order is not a rule.',
          check: P => {
            const r = P.rng(12), days = ['Mon', 'Tue'];
            const t = m => String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0');
            for (let i = 0; i < 40; i++) {
              const s1 = P.int(r, 8, 15) * 60 + P.int(r, 0, 3) * 15, s2 = P.int(r, 8, 15) * 60 + P.int(r, 0, 3) * 15;
              const a = { subject: 'A', day: days[P.int(r, 0, 1)], start: t(s1), end: t(s1 + P.int(r, 1, 8) * 15) };
              const b = { subject: 'B', day: days[P.int(r, 0, 1)], start: t(s2), end: t(s2 + P.int(r, 1, 8) * 15) };
              const x = P.call('clash', [a, b]), y = P.call('clash', [b, a]);
              if (x !== y) P.fail('clash(A, B) gave ' + P.show(x) + ' but clash(B, A) gave ' + P.show(y) + ' for ' + a.day + ' ' + a.start + '–' + a.end + ' and ' + b.day + ' ' + b.start + '–' + b.end + '.');
            }
          },
        },
      ],
      think: [
        'Draw two exams as bars on a time line. Draw some that overlap and some that do not. What is true about the ones that do not?',
        'It can be easier to describe when two exams do NOT clash. Can you then say "clash = not that"?',
        'Test your rule with an exam that sits completely inside another one. Does it still work?',
      ],
      reason: 'Explain your rule for a clash in your own words. Why is 09:00–10:00 and 10:00–11:00 not a clash?',
      solutions: [{ 'script.js': C2a }, { 'script.js': C2b }],
      wrong: [
        { fails: 'touching', note: 'touching counts as a clash', files: { 'script.js': C2a.replace('toMinutes(a.start) < toMinutes(b.end) && toMinutes(b.start) < toMinutes(a.end)', 'toMinutes(a.start) <= toMinutes(b.end) && toMinutes(b.start) <= toMinutes(a.end)') } },
        { fails: 'apart', note: 'ignores the day', files: { 'script.js': C2a.replace('if (a.day !== b.day) return false;', '') } },
        { fails: 'either-order', note: 'only checks if b starts inside a', files: { 'script.js': T1a + 'function clash(a, b) { if (a.day !== b.day) return false; const s = toMinutes(b.start); return s >= toMinutes(a.start) && s < toMinutes(a.end); }\n' } },
        { fails: 'overlap', note: 'compares the text, not the times', files: { 'script.js': T1a + 'function clash(a, b) { return a.day === b.day && a.start === b.start; }\n' } },
      ],
    },
    {
      title: 'Check the whole timetable',
      problem: 'Write `findClashes(exams)`. It gets a whole list of exams and gives back **every pair that clashes**, as subject names: `[["Maths", "Physics"], ["English", "Art"]]`.\n\n- Each clashing pair appears **once** (not both `["Maths","Physics"]` and `["Physics","Maths"]`).\n- An exam never clashes with **itself**.\n- No clashes? An empty list.',
      principles: [
        {
          id: 'finds-all', name: 'Finds every clashing pair',
          why: 'Missing even one clash means a student turns up to find two exams at once. We check timetables you have not seen.',
          check: P => {
            const r = P.rng(44), days = ['Mon', 'Tue', 'Wed'];
            const t = m => String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0');
            for (let k = 0; k < 6; k++) {
              const list = [];
              for (let i = 0; i < 6 + k; i++) { const s = P.int(r, 8, 14) * 60 + P.int(r, 0, 3) * 15; list.push({ subject: 'S' + i, day: days[P.int(r, 0, 2)], start: t(s), end: t(s + P.int(r, 2, 8) * 15) }); }
              const m = x => { const p = x.split(':'); return +p[0] * 60 + +p[1]; };
              const want = [];
              list.forEach((a, i) => list.slice(i + 1).forEach(b => { if (a.day === b.day && m(a.start) < m(b.end) && m(b.start) < m(a.end)) want.push([a.subject, b.subject].sort().join('+')); }));
              const got = P.call('findClashes', [JSON.parse(JSON.stringify(list))]);
              if (!Array.isArray(got)) P.fail('findClashes gave ' + P.show(got) + '. Give back a list of pairs.');
              const have = got.map(p => (Array.isArray(p) ? p.slice().sort().join('+') : String(p)));
              want.forEach(w => { if (have.indexOf(w) < 0) P.fail('findClashes missed ' + w.replace('+', ' and ') + ', which clash.'); });
              have.forEach(h => { if (want.indexOf(h) < 0 && h.split('+')[0] !== h.split('+')[1]) P.fail('findClashes said ' + h.replace('+', ' and ') + ' clash, but they do not.'); });
            }
          },
        },
        {
          id: 'once', name: 'Each pair once, and never an exam with itself',
          why: 'A list with repeats looks twice as bad as it is, and "Maths clashes with Maths" is nonsense. A good report says each problem exactly once.',
          check: P => {
            const list = [{ subject: 'Maths', day: 'Mon', start: '09:00', end: '11:00' }, { subject: 'Physics', day: 'Mon', start: '10:00', end: '12:00' }, { subject: 'Art', day: 'Mon', start: '10:30', end: '11:30' }];
            const got = P.call('findClashes', [list]);
            if (!Array.isArray(got)) P.fail('findClashes gave ' + P.show(got) + '.');
            const seen = {};
            got.forEach(p => {
              if (!Array.isArray(p) || p.length !== 2) P.fail('One item is ' + P.show(p) + '. Each item should be a pair of two subject names.');
              if (p[0] === p[1]) P.fail('findClashes says ' + p[0] + ' clashes with itself.');
              const k = p.slice().sort().join('+');
              if (seen[k]) P.fail(p.join(' and ') + ' appear twice. Report each pair once.');
              seen[k] = 1;
            });
            if (got.length !== 3) P.fail('For Maths 09–11, Physics 10–12 and Art 10:30–11:30 on Monday there are 3 clashing pairs; you gave ' + got.length + '.');
          },
        },
        {
          id: 'none', name: 'No clashes gives an empty list',
          why: '"Nothing wrong" is a real answer that a school wants to hear — an empty list says it clearly.',
          check: P => {
            const a = P.call('findClashes', [[]]);
            if (!Array.isArray(a) || a.length) P.fail('findClashes([]) gave ' + P.show(a) + '. With no exams there are no clashes: [].');
            const b = P.call('findClashes', [[{ subject: 'Maths', day: 'Mon', start: '09:00', end: '10:00' }, { subject: 'Art', day: 'Mon', start: '10:00', end: '11:00' }]]);
            if (!Array.isArray(b) || b.length) P.fail('Maths 09–10 and Art 10–11 do not clash, but findClashes gave ' + P.show(b) + '.');
          },
        },
      ],
      think: [
        'With 4 exams, how many pairs are there to check? Write them all down. How did you make sure you got each one once?',
        'If you compare exam number i with exam number j, which values of j do you still need to try?',
        'You already wrote `clash`. Can `findClashes` use it?',
      ],
      reason: 'How does your code make sure it checks every pair, but each pair only once?',
      solutions: [{ 'script.js': F3a }, { 'script.js': F3b }],
      wrong: [
        { fails: 'once', note: 'every pair twice and itself', files: { 'script.js': C2a + 'function findClashes(e) { const o = []; e.forEach(a => e.forEach(b => { if (clash(a, b)) o.push([a.subject, b.subject]); })); return o; }\n' } },
        { fails: 'finds-all', note: 'only neighbours in the list', files: { 'script.js': C2a + 'function findClashes(e) { const o = []; for (let i = 0; i + 1 < e.length; i++) if (clash(e[i], e[i + 1])) o.push([e[i].subject, e[i + 1].subject]); return o; }\n' } },
        { fails: 'none', note: 'null when none', files: { 'script.js': F3a.replace('  return found;\n}', '  return found.length ? found : null;\n}') } },
      ],
    },
  ],
};
