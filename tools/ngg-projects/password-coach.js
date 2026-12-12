/* NGG project: Password Coach — rules that have reasons, and feedback that explains itself.
   Owner: the NGG owner. Version date: 12 Dec 2026. Rules for writing a project: tools/ngg-projects/README.md.
   The principles follow today's advice on passwords (length beats strange symbols; block the famous ones),
   as the US National Institute of Standards and Technology's guidance SP 800-63B sets it out. */
'use strict';

const S1 = `// Write checkPassword(password).
// It gives back an object: { ok: true or false, reasons: [ ...sentences... ] }
// You decide the rules — but each rule must have a good reason, and must say it.

function checkPassword(password) {

}
`;
const C1a = `const FAMOUS = ["password", "12345678", "123456789", "qwerty123", "qwertyuiop", "iloveyou", "11111111", "password1", "abc12345"];

function checkPassword(password) {
  const reasons = [];
  if (password.length < 8) {
    reasons.push("It is too short: use at least 8 characters. Short passwords are guessed in seconds.");
  }
  if (FAMOUS.includes(password.toLowerCase())) {
    reasons.push("This is one of the most famous passwords, so attackers try it first.");
  }
  if (/^(.)\\1+$/.test(password)) {
    reasons.push("It is one character repeated, which is very easy to guess.");
  }
  return { ok: reasons.length === 0, reasons: reasons };
}
`;
// A different coach: scores length, wants 12+ for a perfect score, but still accepts 8+ that is not famous.
const C1b = `function checkPassword(pw) {
  const common = new Set(["password", "12345678", "qwertyuiop", "iloveyou", "letmein123", "football1"]);
  const problems = [];
  if (pw.length < 8) problems.push(\`Make it longer: \${pw.length} characters is not enough — 8 is the least, 12 or more is better.\`);
  if (common.has(pw.toLowerCase())) problems.push("Everyone uses this one; pick something nobody else would guess.");
  const ok = problems.length === 0;
  return { ok, reasons: problems };
}
`;
const PAGE = `<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="utf-8">
    <title>Password Coach</title>
  </head>
  <body>
    <h1>Password Coach</h1>

    <script src="script.js"></script>
  </body>
</html>
`;
const H2a = `<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="utf-8">
    <title>Password Coach</title>
  </head>
  <body>
    <h1>Password Coach</h1>
    <label for="pw">Try a password</label>
    <input id="pw" type="password" autocomplete="off">
    <div id="advice" aria-live="polite"></div>
    <script src="script.js"></script>
  </body>
</html>
`;
const J2a = C1a + `
const box = document.getElementById("pw");
const advice = document.getElementById("advice");
box.addEventListener("input", function () {
  const result = checkPassword(box.value);
  if (box.value === "") {
    advice.textContent = "";
  } else if (result.ok) {
    advice.textContent = "Good: that password follows every rule.";
  } else {
    advice.textContent = result.reasons.join(" ");
  }
});
`;
const H2b = `<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="utf-8">
    <title>Password Coach</title>
  </head>
  <body>
    <h1>Password Coach</h1>
    <label>New password <input type="password" id="secret"></label>
    <ul id="tips" role="status"></ul>
    <script src="script.js"></script>
  </body>
</html>
`;
const J2b = C1b + `
document.getElementById("secret").addEventListener("input", e => {
  const { ok, reasons } = checkPassword(e.target.value);
  const tips = document.getElementById("tips");
  tips.replaceChildren();
  (ok ? ["Strong enough — nice!"] : reasons).forEach(text => {
    const li = document.createElement("li");
    li.textContent = text;
    tips.appendChild(li);
  });
});
`;

module.exports = {
  slug: 'password-coach',
  title: 'Password Coach',
  skill: 'JavaScript: rules with reasons, and feedback that helps',
  icon: 'ph-shield-check',
  kind: 'js',
  level: 2,
  intro: 'A good password coach does not just say "bad password" — it says **why**, so people can fix it. You decide your coach\'s rules. The checks only ask that your rules are **principled**: they block what is really weak, they let strong passwords through, and they explain themselves.',
  missions: [
    {
      title: 'The coach\'s rules',
      problem: 'Write `checkPassword(password)`. It gives back `{ ok: true or false, reasons: [...] }`.\n\nWhen the password is not ok, `reasons` holds **one sentence per problem**, saying what is wrong and why.\n\nSome facts to build on:\n\n- **Length matters most.** Under 8 characters can be guessed by a computer in seconds.\n- **Famous passwords** like `password` and `12345678` are tried first by attackers, however long they are.\n- A long phrase like `my dog eats 3 rice balls` is **strong**, even with no symbols or capitals. Do not reject it.',
      files: { 'script.js': S1 },
      principles: [
        {
          id: 'short', name: 'Too short is never ok — and the reason says so',
          why: 'A computer can try every short password in seconds. The reason should talk about length, so the person knows what to change.',
          check: P => {
            ['abc', 'Ab1!', 'sunny', 'x9#Lq2'].forEach(pw => {
              const got = P.call('checkPassword', [pw]);
              if (!got || typeof got !== 'object') P.fail('checkPassword("' + pw + '") gave ' + P.show(got) + '. Give back { ok: …, reasons: [...] }.');
              if (got.ok !== false) P.fail('checkPassword("' + pw + '") said ok. It has only ' + pw.length + ' characters.');
              const all = (got.reasons || []).join(' ');
              if (!/(short|long|length|8|eight|characters|letters)/i.test(all)) P.fail('For "' + pw + '" your reasons were ' + P.show(got.reasons) + '. Say that it is too short.');
            });
          },
        },
        {
          id: 'famous', name: 'Famous passwords are never ok',
          why: 'Attackers start with lists of the most-used passwords. Being 8 characters long does not help if everyone else uses it too.',
          check: P => {
            ['password', '12345678', 'qwertyuiop', 'iloveyou'].forEach(pw => {
              const got = P.call('checkPassword', [pw]);
              if (!got || got.ok !== false) P.fail('checkPassword("' + pw + '") said ok. It is one of the most famous passwords in the world.');
            });
          },
        },
        {
          id: 'explains', name: 'Every "no" comes with reasons people understand',
          why: '"Invalid" helps nobody. A reason is a real sentence about this password, so the person learns what to do.',
          check: P => {
            ['abc', 'password', 'hi', '12345678', 'kola'].forEach(pw => {
              const got = P.call('checkPassword', [pw]);
              if (!got || got.ok) return;
              if (!Array.isArray(got.reasons) || !got.reasons.length) P.fail('checkPassword("' + pw + '") said no, but gave no reasons.');
              got.reasons.forEach(r => {
                if (typeof r !== 'string' || P.words(r) < 4) P.fail('One reason for "' + pw + '" is ' + P.show(r) + '. Write a sentence of at least 4 words that says what is wrong.');
              });
            });
          },
        },
        {
          id: 'strong-ok', name: 'Strong passwords are let through',
          why: 'A coach that says no to everything is as useless as one that says yes to everything. Long phrases are strong even without symbols — rules that demand symbols push people to "Password1!" instead.',
          check: P => {
            ['my dog eats 3 rice balls', 'Blue-Mango-Rides-At-Dawn', 'Tx9#kP2!vL', 'ogbono soup on fridays'].forEach(pw => {
              const got = P.call('checkPassword', [pw]);
              if (!got || got.ok !== true) P.fail('checkPassword("' + pw + '") said ' + P.show(got) + '. That is a strong password, so it should be ok.');
            });
          },
        },
      ],
      think: [
        'Write down three weak passwords and three strong ones. For each weak one, say in one sentence what makes it weak.',
        'Each of your sentences can become one rule: an `if` that checks something and adds a reason to the list.',
        'When is the password ok? Can you decide that from the reasons list itself?',
      ],
      reason: 'List your rules. For each one, why is it there? Is there a rule you decided NOT to add, and why?',
      solutions: [{ 'script.js': C1a }, { 'script.js': C1b }],
      wrong: [
        { fails: 'strong-ok', note: 'demands a symbol and a capital', files: { 'script.js': C1a.replace('return { ok:', 'if (!/[A-Z]/.test(password) || !/[^A-Za-z0-9 ]/.test(password)) reasons.push("Add a capital letter and a symbol to make it stronger.");\n  return { ok:') } },
        { fails: 'famous', note: 'length only', files: { 'script.js': 'function checkPassword(p) { return p.length >= 8 ? { ok: true, reasons: [] } : { ok: false, reasons: ["Too short: use at least 8 characters."] }; }\n' } },
        { fails: 'explains', note: 'one-word reasons', files: { 'script.js': C1a.replace(/reasons\.push\("[^"]*"\)/g, 'reasons.push("Invalid")') } },
        { fails: 'short', note: 'reason does not mention length', files: { 'script.js': C1a.replace('It is too short: use at least 8 characters. Short passwords are guessed in seconds.', 'This password is too weak, please change it.') } },
      ],
    },
    {
      title: 'The coach page',
      problem: 'Build a page where someone types a password and **sees advice as they type** — no button needed.\n\nUse your `checkPassword`. Think about who might be looking over their shoulder, and about people who cannot see the screen.',
      add: { 'index.html': PAGE },
      principles: [
        {
          id: 'hidden', name: 'The password box hides what is typed',
          why: 'Someone looking over your shoulder should not see your password. type="password" shows dots instead.',
          check: P => {
            const box = P.all('input')[0];
            if (!box) P.fail('We found no <input> box.');
            if (box.type !== 'password') P.fail('Your box is type="' + box.type + '". Use type="password" so the letters are hidden.');
          },
        },
        {
          id: 'label', name: 'The box has a label',
          why: 'A label says what to type, to everyone — and a screen reader reads it out when the box is chosen.',
          check: P => {
            const box = P.all('input')[0];
            if (!box) P.fail('We found no <input> box.');
            if (!P.labelOf(box)) P.fail('Your password box has no label. Use <label for="…"> or put the box inside a <label>.');
          },
        },
        {
          id: 'live', name: 'Advice appears as they type',
          why: 'Feedback while typing helps people fix a password before they finish. Waiting for a button means more tries and more frustration.',
          check: P => {
            const box = P.all('input')[0];
            if (!box) P.fail('We found no <input> box.');
            P.type(box, 'abc');
            const a = P.pageText();
            if (!/(short|long|length|8|eight|characters)/i.test(a)) P.fail('We typed "abc". The page did not show advice about its length.');
            P.type(box, 'my dog eats 3 rice balls');
            const b = P.pageText();
            if (/(short|too short)/i.test(b)) P.fail('We typed "my dog eats 3 rice balls" and the page still says it is short.');
          },
        },
        {
          id: 'announced', name: 'The advice is announced',
          why: 'New text on the page is silent for a screen reader unless its place has aria-live, role="status" or is an <output>. Then the advice is read out as it changes.',
          check: P => {
            const live = P.all('output, [role=status], [role=alert], [aria-live]');
            if (!live.length) P.fail('We found no aria-live, role="status" or <output> place for the advice.');
            const box = P.all('input')[0];
            if (box) P.type(box, 'abc');
            if (!live.some(l => P.text(l))) P.fail('After typing "abc" the advice did not appear inside your announced place.');
          },
        },
        {
          id: 'no-alert', name: 'No pop-up boxes',
          why: 'alert() stops everything and makes you click OK after every letter. Advice on the page is calmer and easier to read.',
          check: P => {
            const code = __file('script.js') || '';
            if (/\balert\s*\(/.test(code)) P.fail('Your script uses alert(). Show the advice on the page instead.');
          },
        },
      ],
      think: [
        'Which event happens every time a letter is typed into a box?',
        'Where on the page will the advice go? What does that place need so a screen reader notices new text in it?',
        'What should the page show when the box is empty, or the password is fine?',
      ],
      reason: 'Why does your page show advice the way it does? What did you do for someone who cannot see the screen?',
      solutions: [{ 'script.js': J2a, 'index.html': H2a }, { 'script.js': J2b, 'index.html': H2b }],
      wrong: [
        { fails: 'hidden', note: 'type="text"', files: { 'script.js': J2a, 'index.html': H2a.replace('type="password"', 'type="text"') } },
        { fails: 'live', note: 'only on a button that is not there', files: { 'script.js': J2a.replace('box.addEventListener("input"', 'box.addEventListener("keyup-never"'), 'index.html': H2a } },
        { fails: 'announced', note: 'plain div', files: { 'script.js': J2a, 'index.html': H2a.replace(' aria-live="polite"', '') } },
        { fails: 'no-alert', note: 'alert per letter', files: { 'script.js': J2a.replace('advice.textContent = result.reasons.join(" ");', 'alert(result.reasons.join(" "));'), 'index.html': H2a } },
        { fails: 'label', note: 'placeholder only', files: { 'script.js': J2a, 'index.html': H2a.replace('<label for="pw">Try a password</label>\n    ', '').replace('autocomplete="off"', 'autocomplete="off" placeholder="Password"') } },
      ],
    },
  ],
};
