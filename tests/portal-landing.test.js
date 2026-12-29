/* Where a person lands after signing in (auth.jsx nggLandingFor), and the screen-change helper's contract.
 * The owner-approved navigation (docs/design/proposals/portal-navigation.html, 28 Dec 2026): each person lands on
 * their own desk, by role first. The old rule tested "holds a console cap", and a club coordinator, a centre lead and
 * every admin hold `people`, so all of them landed on the member dashboard. */
const fs = require('fs');
const path = require('path');
const ROOT = path.join(__dirname, '..');
let pass = 0, fail = 0;
const chk = (label, ok, info) => { if (ok) { pass++; console.log('  ✓ ' + label); } else { fail++; console.log('  ✗ FAIL: ' + label + (info !== undefined ? '  ' + info : '')); } };

function extract(file, name) {
  const s = fs.readFileSync(path.join(ROOT, file), 'utf8');
  const i = s.indexOf('function ' + name + '(');
  if (i < 0) throw new Error(name + ' not found in ' + file);
  let d = 0, j = s.indexOf('{', i);
  for (; j < s.length; j++) { if (s[j] === '{') d++; else if (s[j] === '}') { d--; if (!d) break; } }
  return s.slice(i, j + 1);
}
const nggLandingFor = new Function(extract('auth.jsx', 'nggLandingFor') + '; return nggLandingFor;')();

const cases = [
  ['a child', { role: 'member', caps: [] }, 'dashboard'],
  ['a child who peer-mentors stays on their own dashboard', { role: 'member', caps: [], portal: 'mentor', mentorRole: 'peer' }, 'dashboard'],
  ['a pod mentor', { role: 'member', caps: [], portal: 'mentor', mentorRole: 'pod' }, 'mentor'],
  ['a lead mentor', { role: 'member', caps: [], portal: 'mentor', mentorRole: 'lead' }, 'mentor'],
  ['an instructor', { role: 'member', caps: [], portal: 'instructor', mentorRole: 'instructor' }, 'instructor'],
  ['a club coordinator (holds people) lands on the Club desk', { role: 'club_admin', caps: ['club', 'people', 'checkin', 'curriculum'] }, 'club-admin'],
  ['a centre lead (holds people) lands on the Club desk', { role: 'centre_lead', caps: ['club', 'people', 'checkin'] }, 'club-admin'],
  ['a Summer coordinator', { role: 'summer_admin', caps: ['summer', 'checkin'] }, 'summer-admin'],
  ['an admin lands in the Control Room', { role: 'admin', caps: ['content', 'people', 'inbox', 'club', 'summer'], portal: 'admin' }, 'admin'],
  ['a super admin', { role: 'super_admin', caps: ['rbac', 'settings'] }, 'admin'],
  ['an editor', { role: 'editor', caps: ['content'] }, 'admin'],
  ['a member granted only club as an extra', { role: 'member', caps: ['club'] }, 'club-admin'],
  ['a member granted only summer as an extra', { role: 'member', caps: ['summer'] }, 'summer-admin'],
  ['nobody signed in', null, 'dashboard'],
];
for (const [label, m, want] of cases) { const got = nggLandingFor(m); chk(label + ' → ' + want, got === want, 'got ' + got); }

// Every landing is a registered page (the router renders a 404 for anything else).
const app = fs.readFileSync(path.join(ROOT, 'app.jsx'), 'utf8');
const ids = new Set([...app.matchAll(/\{ id: "([a-z-]+)"/g)].map(m => m[1]));
chk('every landing is a page in ROUTES', [...new Set(cases.map(c => c[2]))].every(id => ids.has(id)));

// The sign-in path uses the rule, and no second copy of it exists.
const auth = fs.readFileSync(path.join(ROOT, 'auth.jsx'), 'utf8');
chk('the /login boot lands through nggLandingFor', /const dest = nggLandingFor\(me\.member\)/.test(auth));
chk('the old console-cap landing is gone', !/dest = "summer-admin";\s*\n\s*else if \(!hasConsole/.test(auth));

// Each portal announces its screen changes through the one helper.
const files = ['src/modules/member9/mp9-app.jsx', 'src/modules/family3/fp3-app.jsx', 'src/modules/mentor15/mp15-app.jsx', 'src/modules/club3/cp3-app.jsx',
  'src/modules/summer3/ss3-app.jsx', 'src/modules/instructor6/ip6-app.jsx', 'src/modules/shell/ngg-shell.jsx'];
const missing = files.filter(f => !/nggAnnounceScreen\(\)/.test(fs.readFileSync(path.join(ROOT, f), 'utf8')));
chk('every portal\'s screen change calls nggAnnounceScreen (title, announcement, focus)', missing.length === 0, JSON.stringify(missing));
const safety = fs.readFileSync(path.join(ROOT, 'safety.jsx'), 'utf8');
chk('the skip link falls back to the page\'s own <main> (no portal\'s main has id="main")', /getElementById\("main"\) \|\| \[\.\.\.document\.querySelectorAll\("main"\)\]/.test(safety));

console.log((fail ? '❌' : '✅') + ' portal landing: ' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
