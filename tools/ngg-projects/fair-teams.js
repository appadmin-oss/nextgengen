/* NGG project: Fair Teams — what "as fair as possible" means, and how to get there.
   Owner: the NGG owner. Version date: 12 Dec 2026. Rules for writing a project: tools/ngg-projects/README.md. */
'use strict';

const S1 = `// Players look like this: { name: "Ada", skill: 7 }
// Write totalSkill(players): add up the skill of everyone in the list.

function totalSkill(players) {

}
`;
const T1a = `function totalSkill(players) {
  let total = 0;
  for (const p of players) {
    total += p.skill;
  }
  return total;
}
`;
const T1b = `const totalSkill = players => players.reduce((sum, player) => sum + player.skill, 0);
`;
// Way 1: best player first into the weaker team (keeping sizes even), then keep swapping while a swap helps.
const M2a = T1a + `
function makeTeams(players) {
  const sorted = players.slice().sort((x, y) => y.skill - x.skill);
  const a = [], b = [];
  const half = Math.ceil(players.length / 2);
  for (const p of sorted) {
    const aRoom = a.length < half, bRoom = b.length < half;
    if (aRoom && (!bRoom || totalSkill(a) <= totalSkill(b))) a.push(p); else b.push(p);
  }
  let better = true;
  while (better) {
    better = false;
    const gap = Math.abs(totalSkill(a) - totalSkill(b));
    for (let i = 0; i < a.length && !better; i++) {
      for (let j = 0; j < b.length && !better; j++) {
        const change = b[j].skill - a[i].skill;
        if (Math.abs(totalSkill(a) + change - (totalSkill(b) - change)) < gap) {
          const t = a[i]; a[i] = b[j]; b[j] = t;
          better = true;
        }
      }
    }
  }
  return { a: a.map(p => p.name), b: b.map(p => p.name) };
}
`;
// Way 2: try every possible split with the right sizes and keep the fairest one.
const M2b = T1b + `
function makeTeams(players) {
  const n = players.length;
  const size = Math.floor(n / 2);
  let best = null;
  let bestGap = Infinity;
  for (let mask = 0; mask < (1 << n); mask++) {
    let count = 0;
    for (let i = 0; i < n; i++) if (mask & (1 << i)) count++;
    if (count !== size) continue;
    const one = players.filter((p, i) => mask & (1 << i));
    const two = players.filter((p, i) => !(mask & (1 << i)));
    const gap = Math.abs(totalSkill(one) - totalSkill(two));
    if (gap < bestGap) {
      bestGap = gap;
      best = { a: one.map(p => p.name), b: two.map(p => p.name) };
    }
  }
  return best || { a: [], b: [] };
}
`;

module.exports = {
  slug: 'fair-teams',
  title: 'Fair Teams',
  skill: 'JavaScript: lists, and what "fair" really means',
  icon: 'ph-users-three',
  kind: 'js',
  level: 3,
  intro: 'Picking teams can leave someone feeling left out — and a match where one side is much stronger is no fun for anyone. Write the fairest team-picker you can. There are many good ways to do it, and the checks accept any of them. But "fair" has to mean something you can **test**.',
  missions: [
    {
      title: 'Add up the skill',
      problem: 'Each player has a name and a skill from 1 to 10: `{ name: "Ada", skill: 7 }`.\n\nWrite `totalSkill(players)`. It adds up the skill of everyone in the list. An empty list adds up to **0**.',
      files: { 'script.js': S1 },
      principles: [
        {
          id: 'total', name: 'The total is right',
          why: 'Every fairness decision later is made from these totals. A wrong total means unfair teams, however clever the rest is.',
          check: P => {
            const r = P.rng(2);
            for (let k = 0; k < 10; k++) {
              const list = []; for (let i = 0; i < P.int(r, 1, 9); i++) list.push({ name: 'P' + i, skill: P.int(r, 1, 10) });
              const want = list.reduce((s, p) => s + p.skill, 0), got = P.call('totalSkill', [list]);
              if (got !== want) P.fail('totalSkill(' + P.show(list) + ') gave ' + P.show(got) + '. The skills add up to ' + want + '.');
            }
            const z = P.call('totalSkill', [[]]);
            if (z !== 0) P.fail('totalSkill([]) gave ' + P.show(z) + '. Nobody in the list means a total of 0.');
          },
        },
        {
          id: 'leaves-list', name: 'Leaves the list as it was',
          why: 'Adding up is a question, not a change. If your function changes the list, whoever uses the list next gets a nasty surprise.',
          check: P => {
            const list = [{ name: 'Ada', skill: 7 }, { name: 'Bayo', skill: 3 }, { name: 'Chi', skill: 9 }], before = JSON.stringify(list);
            P.call('totalSkill', [list]);
            if (JSON.stringify(list) !== before) P.fail('After totalSkill the list changed to ' + JSON.stringify(list) + '.');
          },
        },
      ],
      think: [
        'Add up 7 + 3 + 9 out loud. What did you keep in your head while you went along?',
        'A loop can visit each player. What do you do with each one?',
        'What should the total be before you have looked at anyone?',
      ],
      reason: 'How does your function keep the running total? Why does an empty list give 0?',
      solutions: [{ 'script.js': T1a }, { 'script.js': T1b }],
      wrong: [
        { fails: 'total', note: 'counts players, not skill', files: { 'script.js': 'function totalSkill(p) { return p.length; }\n' } },
        { fails: 'leaves-list', note: 'empties the list while adding', files: { 'script.js': 'function totalSkill(p) { let t = 0; while (p.length) t += p.pop().skill; return t; }\n' } },
        { fails: 'total', note: 'starts at the first player and crashes on empty', files: { 'script.js': 'function totalSkill(p) { let t = p[0].skill; for (let i = 1; i < p.length; i++) t += p[i].skill; return t; }\n' } },
      ],
    },
    {
      title: 'Two fair teams',
      problem: 'Write `makeTeams(players)`. It gives back two teams of names: `{ a: ["Ada", "Chi"], b: ["Bayo", "Dami"] }`.\n\nWhat makes teams **fair**? Three rules:\n\n1. Everyone plays, in exactly one team.\n2. The team sizes differ by **at most one**.\n3. No single swap of one player from team A with one from team B would make the totals closer. (If a swap would make it fairer, it was not as fair as it could be!)\n\nYou choose **how**. Sort and share out? Keep swapping until no swap helps? Try every split? All of them can pass.',
      principles: [
        {
          id: 'everyone', name: 'Everyone plays, once',
          why: 'Leaving someone out — or putting them on both sides — is the most unfair thing a team-picker can do.',
          check: P => {
            const r = P.rng(6);
            for (let k = 0; k < 8; k++) {
              const list = []; for (let i = 0; i < P.int(r, 2, 11); i++) list.push({ name: 'P' + i, skill: P.int(r, 1, 10) });
              const got = P.call('makeTeams', [list]);
              if (!got || !Array.isArray(got.a) || !Array.isArray(got.b)) P.fail('makeTeams gave ' + P.show(got) + '. Give back { a: [names], b: [names] }.');
              const names = got.a.concat(got.b).slice().sort(), want = list.map(p => p.name).sort();
              if (JSON.stringify(names) !== JSON.stringify(want)) P.fail('For ' + list.length + ' players, the teams hold ' + P.show(got) + '. Each of ' + want.join(', ') + ' must be in exactly one team.');
            }
          },
        },
        {
          id: 'sizes', name: 'Team sizes differ by at most one',
          why: 'Six players against four is unfair however good they are. With an odd number, one team has one extra — that is the best anyone can do.',
          check: P => {
            const r = P.rng(13);
            for (let k = 0; k < 8; k++) {
              const list = []; for (let i = 0; i < P.int(r, 2, 11); i++) list.push({ name: 'P' + i, skill: P.int(r, 1, 10) });
              const got = P.call('makeTeams', [list]);
              if (!got || !got.a || !got.b) P.fail('makeTeams gave ' + P.show(got) + '.');
              if (Math.abs(got.a.length - got.b.length) > 1) P.fail('For ' + list.length + ' players you made teams of ' + got.a.length + ' and ' + got.b.length + '.');
            }
          },
        },
        {
          id: 'no-better-swap', name: 'No single swap would make it fairer',
          why: 'This is what "as fair as we can tell" means here: if trading one player for one player would bring the totals closer, the teams were not as fair as they could be. Many different methods reach this — sorting and sharing, swapping until stuck, trying every split.',
          check: P => {
            const r = P.rng(27), tough = [[9, 8, 2, 2, 1, 1], [10, 6, 5, 5, 4], [7, 7, 7, 1, 1, 1], [10, 1, 1, 1, 1, 1, 1, 1]];
            for (let k = 0; k < 14; k++) { const s = []; for (let i = 0; i < P.int(r, 4, 11); i++) s.push(P.int(r, 1, 10)); tough.push(s); }
            tough.forEach(skills => {
              const list = skills.map((s, i) => ({ name: 'P' + i, skill: s })), by = {};
              list.forEach(p => { by[p.name] = p.skill; });
              const got = P.call('makeTeams', [list]);
              if (!got || !Array.isArray(got.a) || !Array.isArray(got.b)) P.fail('makeTeams gave ' + P.show(got) + '.');
              const sa = got.a.reduce((s, n) => s + (by[n] || 0), 0), sb = got.b.reduce((s, n) => s + (by[n] || 0), 0), gap = Math.abs(sa - sb);
              got.a.forEach(x => got.b.forEach(y => {
                const d = by[y] - by[x];
                if (Math.abs(sa + d - (sb - d)) < gap) P.fail('Skills ' + skills.join(', ') + ': your teams total ' + sa + ' and ' + sb + '. Swapping ' + x + ' (' + by[x] + ') with ' + y + ' (' + by[y] + ') would make it ' + (sa + d) + ' and ' + (sb - d) + ' — fairer.');
              }));
            });
          },
        },
        {
          id: 'leaves-list', name: 'Leaves the player list as it was',
          why: 'Sorting the coach\'s list in place scrambles the signing-up order they rely on. Sort a copy instead.',
          check: P => {
            const list = [{ name: 'Ada', skill: 3 }, { name: 'Bayo', skill: 9 }, { name: 'Chi', skill: 5 }, { name: 'Dami', skill: 7 }], before = JSON.stringify(list);
            P.call('makeTeams', [list]);
            if (JSON.stringify(list) !== before) P.fail('After makeTeams the list was ' + JSON.stringify(list) + '. It started as ' + before + '.');
          },
        },
      ],
      think: [
        'Take skills 9, 8, 2, 2, 1, 1. Make two teams of three by hand, as fair as you can. What did you try first? Did you change your mind?',
        'If you put the best player in one team, where should the next-best go? After that, what decides where each player goes?',
        'Whatever you start with, can you then look at every pair (one from A, one from B) and ask: "would swapping these two make it closer?" When does that stop?',
      ],
      reason: 'Describe your method. Why do you believe it always ends with no swap that would make it fairer?',
      solutions: [{ 'script.js': M2a }, { 'script.js': M2b }],
      wrong: [
        { fails: 'no-better-swap', note: 'takes turns down the list', files: { 'script.js': T1a + 'function makeTeams(p) { return { a: p.filter((x, i) => i % 2 === 0).map(x => x.name), b: p.filter((x, i) => i % 2 === 1).map(x => x.name) }; }\n' } },
        { fails: 'sizes', note: 'only cares about totals', files: { 'script.js': T1a + 'function makeTeams(p) { const s = p.slice().sort((x, y) => y.skill - x.skill), a = [], b = []; s.forEach(x => (totalSkill(a) <= totalSkill(b) ? a : b).push(x)); return { a: a.map(x => x.name), b: b.map(x => x.name) }; }\n' } },
        { fails: 'leaves-list', note: 'sorts the real list', files: { 'script.js': M2a.replace('const sorted = players.slice().sort(', 'const sorted = players.sort(') } },
        { fails: 'everyone', note: 'drops the last player when odd', files: { 'script.js': T1a + 'function makeTeams(p) { const h = Math.floor(p.length / 2); return { a: p.slice(0, h).map(x => x.name), b: p.slice(h, 2 * h).map(x => x.name) }; }\n' } },
      ],
    },
  ],
};
