/* NGG project: Savings Planner — loops, rounding up, and two functions that must agree.
   Owner: the NGG owner. Version date: 12 Dec 2026. Rules for writing a project: tools/ngg-projects/README.md. */
'use strict';

const S1 = `// You want to buy something. You have some money saved, and you save the same amount every week.
// Write weeksToSave(price, saved, perWeek): how many weeks until you have enough?

function weeksToSave(price, saved, perWeek) {

}
`;
const W1a = `function weeksToSave(price, saved, perWeek) {
  if (saved >= price) return 0;
  if (perWeek <= 0) return null;
  return Math.ceil((price - saved) / perWeek);
}
`;
// A different way: count the weeks one by one.
const W1b = `function weeksToSave(price, saved, perWeek) {
  let weeks = 0;
  let money = saved;
  if (money < price && perWeek <= 0) {
    return null;
  }
  while (money < price) {
    money = money + perWeek;
    weeks = weeks + 1;
  }
  return weeks;
}
`;
const P2a = W1a + `
function plan(price, saved, perWeek) {
  const weeks = weeksToSave(price, saved, perWeek);
  if (weeks === null) return null;
  const out = [];
  for (let w = 1; w <= weeks; w++) out.push(saved + w * perWeek);
  return out;
}
`;
const P2b = W1b + `
const plan = (price, saved, perWeek) => {
  if (saved < price && perWeek <= 0) return null;
  const list = [];
  let money = saved;
  while (money < price) {
    money += perWeek;
    list.push(money);
  }
  return list;
};
`;

module.exports = {
  slug: 'savings-planner',
  title: 'Savings Planner',
  skill: 'JavaScript: loops, rounding up, and plans that agree',
  icon: 'ph-piggy-bank',
  kind: 'js',
  level: 1,
  intro: 'You want a football, a game or a bicycle. How many weeks of saving will it take? Write a planner that works for **any** price — a loop or a sum, your choice. The checks try it on amounts you have not seen.',
  missions: [
    {
      title: 'How many weeks?',
      problem: 'Write `weeksToSave(price, saved, perWeek)`. It gives back **how many weeks** until you have enough money.\n\n- If you already have enough, it is **0** weeks.\n- You cannot wait half a week, so give back a **whole number**.\n- If you save ₦0 a week (or less) and do not have enough, you will never get there: give back `null`.\n\nTry it: `console.log(weeksToSave(1000, 200, 300))` should say 3.',
      files: { 'script.js': S1 },
      principles: [
        {
          id: 'right-weeks', name: 'The number of weeks is right',
          why: 'If the planner says 3 weeks and it takes 4, you are disappointed on the day you expected to buy it. We try amounts you have not seen.',
          check: P => {
            const r = P.rng(21);
            const list = [[1000, 200, 300], [500, 0, 100], [750, 0, 250], [1200, 1000, 1], [1001, 0, 100]];
            for (let i = 0; i < 15; i++) list.push([P.int(r, 100, 20000), P.int(r, 0, 5000), P.int(r, 1, 3000)]);
            list.forEach(c => {
              const need = c[1] >= c[0] ? 0 : Math.ceil((c[0] - c[1]) / c[2]);
              const got = P.call('weeksToSave', c);
              if (got === undefined) P.fail('weeksToSave(' + c.join(', ') + ') gave back nothing. Did you use  return ?');
              if (got !== need) P.fail('weeksToSave(' + c.join(', ') + ') gave ' + P.show(got) + '. It takes ' + need + ' week' + (need === 1 ? '' : 's') + '.');
            });
          },
        },
        {
          id: 'whole', name: 'Whole weeks only',
          why: 'Pocket money comes once a week. "2.6 weeks" really means you must wait 3 weeks — round UP, never down.',
          check: P => {
            [[1000, 200, 300], [100, 0, 30], [999, 0, 500]].forEach(c => {
              const got = P.call('weeksToSave', c);
              if (typeof got !== 'number' || !Number.isInteger(got)) P.fail('weeksToSave(' + c.join(', ') + ') gave ' + P.show(got) + '. Give a whole number of weeks.');
            });
          },
        },
        {
          id: 'already', name: 'Already enough means 0 weeks',
          why: 'If you can buy it today, the planner should say so instead of making you wait.',
          check: P => {
            [[900, 900, 50], [100, 450, 20], [0, 0, 0]].forEach(c => {
              const got = P.call('weeksToSave', c);
              if (got !== 0) P.fail('weeksToSave(' + c.join(', ') + ') gave ' + P.show(got) + '. You already have enough, so it is 0 weeks.');
            });
          },
        },
        {
          id: 'never', name: '"Never" is null, not a number',
          why: 'Saving ₦0 a week, you never get there. "Infinity", a huge number, or a page that freezes forever are all wrong answers; null means "no answer".',
          check: P => {
            [[1000, 200, 0], [500, 0, -50]].forEach(c => {
              const got = P.call('weeksToSave', c);
              if (got !== null) P.fail('weeksToSave(' + c.join(', ') + ') gave ' + P.show(got) + '. Saving ₦' + c[2] + ' a week never gets there, so give back null.');
            });
          },
        },
      ],
      think: [
        'Try it on paper: price ₦1000, saved ₦200, ₦300 a week. Count the weeks. What did you do in your head?',
        'You can count week by week with a loop, or work it out with one sum and round up. Which feels clearer to you?',
        'If you count with a loop, what stops the loop when you save ₦0 a week? (A loop that never stops freezes the page.)',
      ],
      reason: 'Did you count with a loop or use a sum? Why? How did you make sure "never" cannot freeze the page?',
      solutions: [{ 'script.js': W1a }, { 'script.js': W1b }],
      wrong: [
        { fails: 'whole', note: 'not rounded', files: { 'script.js': 'function weeksToSave(p, s, w) { if (s >= p) return 0; if (w <= 0) return null; return (p - s) / w; }\n' } },
        { fails: 'right-weeks', note: 'rounds down', files: { 'script.js': 'function weeksToSave(p, s, w) { if (s >= p) return 0; if (w <= 0) return null; return Math.floor((p - s) / w); }\n' } },
        { fails: 'never', note: 'Infinity', files: { 'script.js': 'function weeksToSave(p, s, w) { if (s >= p) return 0; return Math.ceil((p - s) / w); }\n' } },
        { fails: 'already', note: 'forgets what is saved', files: { 'script.js': 'function weeksToSave(p, s, w) { if (w <= 0) return null; return Math.max(1, Math.ceil((p - s) / w)); }\n' } },
      ],
    },
    {
      title: 'The week-by-week plan',
      problem: 'Now write `plan(price, saved, perWeek)`. It gives back a **list of how much money you will have at the end of each week**, until you have enough.\n\n`plan(1000, 200, 300)` gives `[500, 800, 1100]`.\n\n- Already enough? An empty list `[]`.\n- Never? `null`.\n\nAnd one important rule: your plan must **agree** with `weeksToSave`.',
      principles: [
        {
          id: 'plan-right', name: 'Each week adds the same saving',
          why: 'The plan is only useful if every number in it is true: start from what you saved and add the weekly amount, week after week.',
          check: P => {
            const r = P.rng(4), list = [[1000, 200, 300], [500, 0, 100], [1201, 0, 400]];
            for (let i = 0; i < 12; i++) list.push([P.int(r, 100, 9000), P.int(r, 0, 2000), P.int(r, 50, 2000)]);
            list.forEach(c => {
              const got = P.call('plan', c);
              if (!Array.isArray(got)) P.fail('plan(' + c.join(', ') + ') gave ' + P.show(got) + '. Give back a list of amounts.');
              got.forEach((v, i) => { if (v !== c[1] + (i + 1) * c[2]) P.fail('plan(' + c.join(', ') + ') says week ' + (i + 1) + ' ends with ₦' + v + '. It should be ₦' + (c[1] + (i + 1) * c[2]) + '.'); });
            });
          },
        },
        {
          id: 'stops', name: 'It stops the first week you have enough',
          why: 'Once you can buy it, the plan is done. Stopping early leaves you short; going on wastes weeks.',
          check: P => {
            const r = P.rng(8), list = [[1000, 200, 300], [1100, 200, 300], [600, 0, 200]];
            for (let i = 0; i < 12; i++) list.push([P.int(r, 100, 9000), P.int(r, 0, 2000), P.int(r, 50, 2000)]);
            list.forEach(c => {
              if (c[1] >= c[0]) return;
              const got = P.call('plan', c);
              if (!Array.isArray(got) || !got.length) P.fail('plan(' + c.join(', ') + ') gave ' + P.show(got) + '.');
              const last = got[got.length - 1], before = got.length > 1 ? got[got.length - 2] : c[1];
              if (last < c[0]) P.fail('plan(' + c.join(', ') + ') ends with ₦' + last + ', still short of ₦' + c[0] + '.');
              if (before >= c[0]) P.fail('plan(' + c.join(', ') + ') keeps going after you already have ₦' + before + '.');
            });
          },
        },
        {
          id: 'edges', name: 'Already enough is [], never is null',
          why: 'The two special cases mean different things: "nothing to plan" is an empty plan; "impossible" is no plan at all.',
          check: P => {
            const a = P.call('plan', [900, 900, 50]);
            if (!Array.isArray(a) || a.length) P.fail('plan(900, 900, 50) gave ' + P.show(a) + '. You already have enough, so give back [].');
            const b = P.call('plan', [1000, 200, 0]);
            if (b !== null) P.fail('plan(1000, 200, 0) gave ' + P.show(b) + '. Saving ₦0 never gets there, so give back null.');
          },
        },
        {
          id: 'agree', name: 'The plan agrees with weeksToSave',
          why: 'Two answers to the same question must match. If the plan has 4 weeks but weeksToSave says 3, one of them is lying — and you cannot tell which.',
          check: P => {
            const r = P.rng(15), list = [[1000, 200, 300], [900, 900, 50]];
            for (let i = 0; i < 15; i++) list.push([P.int(r, 100, 9000), P.int(r, 0, 3000), P.int(r, 1, 2000)]);
            list.forEach(c => {
              const w = P.call('weeksToSave', c), p = P.call('plan', c);
              if (Array.isArray(p) && p.length !== w) P.fail('For ' + c.join(', ') + ': weeksToSave says ' + P.show(w) + ' but your plan has ' + p.length + ' weeks.');
            });
          },
        },
      ],
      think: [
        'Write the plan for ₦1000, ₦200 saved, ₦300 a week by hand. Where does each number come from?',
        'You already know how many weeks it takes. Could `plan` use `weeksToSave`? Or could both use the same loop idea?',
        'What should the list look like when you need 0 weeks?',
      ],
      reason: 'How did you make sure your plan and weeksToSave can never disagree?',
      solutions: [{ 'script.js': P2a }, { 'script.js': P2b }],
      wrong: [
        { fails: 'stops', note: 'one week too many', files: { 'script.js': W1a + 'function plan(p, s, w) { const n = weeksToSave(p, s, w); if (n === null) return null; const o = []; for (let i = 1; i <= n + (n ? 1 : 0); i++) o.push(s + i * w); return o; }\n' } },
        { fails: 'plan-right', note: 'forgets the saved money', files: { 'script.js': W1a + 'function plan(p, s, w) { const n = weeksToSave(p, s, w); if (n === null) return null; const o = []; for (let i = 1; i <= n; i++) o.push(i * w); return o; }\n' } },
        { fails: 'edges', note: 'null when already enough', files: { 'script.js': W1a + 'function plan(p, s, w) { const n = weeksToSave(p, s, w); if (!n) return null; const o = []; for (let i = 1; i <= n; i++) o.push(s + i * w); return o; }\n' } },
        { fails: 'agree', note: 'weeksToSave rounds down, the plan does not', files: { 'script.js': 'function weeksToSave(p, s, w) { if (s >= p) return 0; if (w <= 0) return null; return Math.floor((p - s) / w); }\n' + P2b.slice(W1b.length) } },
      ],
    },
  ],
};
