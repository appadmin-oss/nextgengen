/* ── Typing course (/study/tools/typing) ──────────────────────────────────────────────────────────────────────────
 * A standard touch-typing course, taught in order and fitted to the child: docs/TYPING.md.
 *
 * The course: the home row, the top row, the bottom row, capitals and punctuation, numbers, real writing. Each
 * lesson is a short drill made only from the keys taught so far. A wrong key does not move the cursor.
 *
 * What makes it fit the child — rules, no AI, no cost (typCoach and friends):
 *   goals by age      11 and under ×0.75, 15 and over ×1.15 (typGoal); the bar for accuracy does not move
 *   placement         a child who already types takes a one-minute check and starts where they belong
 *   weak keys         every key pressed is measured (missed? how long before it?); a key missed 8%+ of the time,
 *                     or 1.5× slower than the child's middle key, is weak (typWeak = the server's study_typing_weak)
 *   practice          a drill built on those keys, or today's paragraph written for them (below)
 *   stuck             three misses in a row on one lesson: a shorter slow lap, and practice on its keys
 *   warm-up           back after two days or more: one passed lesson first
 *   tired             five goes in fifteen minutes with accuracy falling: a break
 *   rhythm            very uneven gaps between keys at low speed read as looking down for keys: said so
 *   daily goal        ten minutes a day, and the days in a row
 * AI, sparingly: one practice paragraph a day for a member, written for their weak keys and age band, cached on
 *   the server for the day (study_typing_text). Off, busy, used up or unusable: the rules build the practice.
 * A member's runs and key model are kept with their record (member.tools.typing*); a visitor's on this device.
 * Built from the NGG UI kit; its own pieces (the text, the keyboard) are .typ-* in styles-app.css on the kit's tokens.
 *
 * Adapted from QuickQWERTY (https://github.com/susam/quickqwerty, © 2008–2026 Susam Pal, MIT licence; the licence is in
 * vendor/licenses/quickqwerty-LICENSE.txt): the shape of a key lesson — grip drills that go from each new key to its
 * finger's home key and back ("frfr juju"), the words, a word ladder that builds a word a letter at a time
 * ("s su sur surf"), then sentences — and its finger guidance ("…then return the finger to F"). The words and
 * sentences are NGG's own.
 */
const TYP_FINGER = { " ": "either thumb" };
[["left little finger", "`1qaz"], ["left ring finger", "2wsx"], ["left middle finger", "3edc"], ["left index finger", "45rtfgvb"],
 ["right index finger", "67yuhjnm"], ["right middle finger", "8ik,"], ["right ring finger", "9ol."], ["right little finger", "0-=p[];'/"]]
  .forEach(([f, ks]) => ks.split("").forEach(k => { TYP_FINGER[k] = f; }));
/* A character typed with Shift, and the key it sits on. */
const TYP_SHIFTED = { "!": "1", "@": "2", "#": "3", "$": "4", "%": "5", "(": "9", ")": "0", "?": "/", ":": ";", '"': "'", "_": "-", "+": "=" };
const TYP_ROWS = ["1234567890-", "qwertyuiop", "asdfghjkl;'", "zxcvbnm,./"];

/* Words for the drills. A lesson uses the ones made only of keys it has taught. */
const TYP_WORDS = ("a as ad add ads ask asks all fall falls flag flags flask glad dad dads sad lad lads gas has had half hall halls " +
  "salad shall jag lag lash dash gash sash fad lass glass jade " +
  "the to it is in i if of or our out up us use we were with what who why will your you yes yet she he her his here there they " +
  "their this that tree trees free fire fit fits first fish fresh field four for fair far feet desk deep pot pet pie pity " +
  "red read rest right root route rule tire tour tool water write wire word work wait week wet ward pupil quiet quite quit " +
  "sister story stool street strip " +
  "jollof okra ofada egusi garri yam fufu suya akara puff kola lagos kano jos oyo ibadan abuja enugu uyo naija " +
  "can come came class clean clock city vote very visit voice move mix next box zoo zero size buzz maze bus bike book " +
  "brave bring bread number name new now night man many make market mango cow cool cup")
  .split(" ").filter(Boolean);
const TYP_NAMES = ["Lagos", "Abuja", "Kano", "Ibadan", "Enugu", "Jos", "Ada", "Musa", "Tunde", "Ngozi", "Bola", "Chidi", "Halima", "Emeka", "Kemi", "Zainab"];
const TYP_SENTENCES = [
  "We read every day.", "Kemi plays the drum at school.", "The rain came early this year.", "Musa sells fresh oranges at the market.",
  "Our team won the quiz.", "Ada fixed the broken chair.", "Tunde writes a page each night.", "The bus to Ibadan leaves at six.",
  "Grandma tells the best stories.", "We planted maize behind the house.", "Be honest, even when nobody is looking.",
  "Halima solved the sum on the board.", "The library is quiet in the morning.", "Chidi helps his sister with her homework.",
  "A good leader listens first.", "Zainab keeps her promises.", "The harmattan makes the mornings cold.",
];
const TYP_ASKS = ["Where is the key?", "Ngozi said, \"Come and see!\"", "Is it Emeka's turn?", "What a goal!", "\"Wait,\" said Bola, \"I'm coming.\"",
  "Who left the gate open?", "It's ten o'clock already!", "Did you finish? Yes, I did!", "Can we start now?"];
/* Longer, unseen text for the timed tests: everyday Nigerian life, school and character, in plain sentences. */
const TYP_TEST_TEXT = [
  "Every morning Bola sweeps the yard before the sun gets hot.", "The market at Oyingbo is loud, busy and full of colour.",
  "Our teacher says that a mistake is only a lesson we have not finished.", "Emeka keeps a small notebook for every new word he learns.",
  "When the light goes off, we read by the lamp and tell stories.", "Kano is famous for its old city walls and its dye pits.",
  "Ngozi saved her pocket money for three months to buy a dictionary.", "The football match was stopped because of the heavy rain.",
  "A good friend tells you the truth, even when it is hard to hear.", "Fatima helped the new pupil find her way around the school.",
  "We grow tomatoes, peppers and okra in the small garden behind our house.", "The train from Lagos to Ibadan is faster than the bus on a busy day.",
  "Uncle Sule fixes phones in a little shop near the motor park.", "The science club built a model of the solar system from old boxes.",
  "Before an exam, Kemi sleeps early and eats a good breakfast.", "Our class planted ten trees around the field during the holidays.",
  "Honesty means doing the right thing when nobody is watching you.", "The river near the village is cool and clear in the dry season.",
  "Tunde practises the drum every evening until his hands are tired.", "Grandpa remembers the day the country became independent.",
  "A leader serves the people and listens before speaking.", "Ada wants to be an engineer and build bridges across the Niger.",
  "We share the work at home, so nobody has to do everything alone.", "The library opens at nine and closes at four on Saturdays.",
  "Chidi counted the chairs twice before the meeting began.", "In the harmattan, the dust makes the whole sky look pale and quiet.",
  "Zainab writes a letter to her cousin in Abuja every month.", "Learning to type well takes patience, practice and calm hands.",
];
const TYP_NUMS = ["Our class has 34 pupils.", "The bus left at 7:45 this morning.", "Lagos has more than 20 million people.", "I scored 18 out of 20.",
  "The shop opens at 9 and closes at 6.", "Mama bought 12 eggs and 3 loaves.", "Nigeria became independent in 1960.", "Our school was built in 1987."];

/* The course. [title, what it teaches, goal]: a string of new keys, or a kind of text in capitals. Goal = words a
   minute for a 12 to 14 year old (typGoal fits it to the child). */
const TYP_UNITS = [
  { id: "home", title: "The home row", acc: 90, goal: 8, say: "Where your fingers rest: A S D F and J K L ;",
    lessons: [["F and J", "fj"], ["D and K", "dk"], ["S and L", "sl"], ["A and ;", "a;"], ["G and H", "gh"], ["Home row words", "WORDS"]] },
  { id: "top", title: "The top row", acc: 90, goal: 10, say: "Reach up, then come home",
    lessons: [["E and I", "ei"], ["R and U", "ru"], ["T and Y", "ty"], ["W and O", "wo"], ["Q and P", "qp"], ["Top row words", "WORDS"]] },
  { id: "bottom", title: "The bottom row", acc: 90, goal: 12, say: "Reach down, then come home",
    lessons: [["V and M", "vm"], ["C and comma", "c,"], ["X and full stop", "x."], ["Z and /", "z/"], ["B and N", "bn"], ["Every letter", "WORDS"]] },
  { id: "caps", title: "Capitals and punctuation", acc: 92, goal: 14, say: "Shift with the other hand",
    lessons: [["Capitals", "CAPS"], ["Sentences", "SENT"], ["Questions and quotes", "ASKS"]] },
  { id: "num", title: "Numbers", acc: 92, goal: 14, say: "The top of the keyboard",
    lessons: [["1 2 3 4 5", "12345"], ["6 7 8 9 0", "67890"], ["Numbers in sentences", "NUMS"]] },
  { id: "real", title: "Real writing", acc: 94, goal: 20, say: "Steady, then faster",
    lessons: [["Short sentences", "SHORT"], ["A paragraph", "PASS"], ["Speed run", "PASS", 25]] },
];
/* Flattened: one entry a lesson, with the letters every earlier lesson taught. */
const TYP_LESSONS = (() => {
  const out = []; let known = "";
  TYP_UNITS.forEach(u => u.lessons.forEach(([title, teach, goal], i) => {
    const isKeys = /^[a-z0-9;,./]+$/.test(teach);
    if (isKeys) known += teach;
    out.push({ id: u.id + "-" + (i + 1), unit: u.id, unitTitle: u.title, title, teach, keys: isKeys ? teach : "", known, acc: u.acc, goal: goal || u.goal });
  }));
  return out;
})();
/* Two lessons outside the order: the placement check, and practice on the child's own weak keys. Neither is passed. */
const TYP_PLACEMENT = { id: "placement", unit: "", unitTitle: "Placement check", title: "Where should you start?", teach: "PLACE", keys: "", known: "", acc: 0, goal: 0, extra: true };
/* Timed tests (docs/TYPING.md "Tests and certificates"): 1, 3 and 5 minutes on unseen text. A certificate at 95%
   or better in a 3- or 5-minute test, at bands of 20, 30, 40 and 50 words a minute; the server decides. */
const TYP_CERT_BANDS = [20, 30, 40, 50];
const TYP_CERT_ACC = 95;
const TYP_TESTS = [60, 180, 300].map(sec => ({ id: "test-" + sec, unit: "", unitTitle: "Typing test", title: (sec / 60) + "-minute test",
  teach: "TEST", keys: "", known: "", acc: 0, goal: 0, extra: true, test: sec }));
const TYP_PRACTICE = { id: "practice", unit: "", unitTitle: "Practice", title: "Your weak keys", teach: "WEAK", keys: "", known: "", acc: 0, goal: 0, extra: true };
/* Where the placement check starts a child: [words a minute, accuracy, first lesson]. */
const TYP_PLACE = [[25, 95, "real-1"], [18, 93, "num-1"], [12, 92, "caps-1"], [8, 90, "bottom-1"], [0, 0, "home-1"]];
const TYP_DAY_MINUTES = 10;
const typPlaceFor = (wpm, acc) => (TYP_PLACE.find(([w, a]) => wpm >= w && acc >= a) || TYP_PLACE[TYP_PLACE.length - 1])[2];

/* The home key of the finger that types each key: where it comes back to (QuickQWERTY's guides). */
const TYP_HOME_OF = {};
[["a", "`1qaz"], ["s", "2wsx"], ["d", "3edc"], ["f", "45rtfgvb"], ["j", "67yuhjnm"], ["k", "8ik,"], ["l", "9ol."], [";", "0-=p[];'/"]]
  .forEach(([h, ks]) => ks.split("").forEach(k => { TYP_HOME_OF[k] = h; }));
/** Grip drill (QuickQWERTY): each new key and its finger's home key, there and back — "frfr" then "rfrf". Two new
 *  keys that are both home keys go to each other instead ("fjfj"). */
function typGrip(keys) {
  const ks = keys.split("");
  return ks.map((k, i) => { const h = TYP_HOME_OF[k] === k ? ks[(i + 1) % ks.length] : TYP_HOME_OF[k] || k; return [h + k + h + k, k + h + k + h]; })
    .reduce((a, b) => a.concat(b), []);
}
/** Word ladder (QuickQWERTY's "control"): the word built a letter at a time — "s su sur surf". */
function typLadder(w) { const out = []; for (let i = 1; i <= w.length; i++) out.push(w.slice(0, i)); return out.join(" "); }
/** How to reach this lesson's keys, in words a child can follow. */
function typGuide(lesson) {
  if (!lesson.keys || /^[0-9]+$/.test(lesson.keys)) return lesson.unit === "num" ? "Reach up from the home row with the finger above each number, then come straight back." : "";
  return lesson.keys.split("").map(k => {
    const h = TYP_HOME_OF[k];
    return "Type " + typKeyName(k) + " with your " + TYP_FINGER[k] + (h && h !== k ? ", then bring it back to " + typKeyName(h) : "") + ".";
  }).join(" ");
}

/* A small seeded random, so a lesson's text can be made again from its seed. */
function typRand(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const typPick = (r, list) => list[Math.floor(r() * list.length)];
function typGroup(r, keys, n) { let s = ""; for (let i = 0; i < n; i++) s += typPick(r, keys.split("")); return s; }
function typWordsFrom(known) { return TYP_WORDS.filter(w => w.split("").every(c => known.includes(c))); }
const TYP_ALL = "abcdefghijklmnopqrstuvwxyz;,./";

/** The text for one go at a lesson. Only keys the lesson or an earlier one taught. `weak` steers practice; `slow`
 *  makes it a slow lap, half as long. */
function typText(lesson, seed, weak, slow) {
  const r = typRand(seed), t = lesson.teach, words = typWordsFrom(lesson.known || TYP_ALL);
  const some = (list, n) => { const out = []; for (let i = 0; i < n && list.length; i++) out.push(typPick(r, list)); return out; };
  const cut = n => slow ? Math.max(1, Math.ceil(n / 2)) : n;
  if (lesson.keys) {
    const k = lesson.keys, digits = /^[0-9]+$/.test(k);
    const out = digits ? [] : typGrip(k).slice(0, cut(4));                                          // grip: to home and back
    for (let i = 0; i < cut(digits ? 6 : 3); i++) out.push(typGroup(r, k, digits ? 3 : 3 + (i % 2)));  // the new keys alone
    const mix = digits ? "1234567890".slice(0, k === "12345" ? 5 : 10) : lesson.known;
    for (let i = 0; i < cut(4); i++) out.push(typGroup(r, k, 1) + typGroup(r, mix, 3));            // with the keys already known
    if (!digits) {
      const withNew = words.filter(w => w.split("").some(c => k.includes(c)));
      out.push(...some(withNew.length >= 3 ? withNew : words, cut(4)));
      const long = withNew.filter(w => w.length >= 4);                                               // one word ladder
      if (long.length && !slow) out.push(typLadder(typPick(r, long)));
    }
    return out.join(" ");
  }
  if (t === "WEAK") {
    const lw = (weak || []).map(c => c.toLowerCase()).filter(c => TYP_ALL.includes(c) || /[0-9]/.test(c));
    if (!lw.length) return some(TYP_SENTENCES, 3).join(" ");
    const out = [];
    for (let i = 0; i < 4; i++) out.push(typGroup(r, lw.join(""), 3));
    const hit = TYP_WORDS.filter(x => lw.some(c => x.includes(c)));
    out.push(...some(hit.length ? hit : TYP_WORDS, 8));
    const sent = TYP_SENTENCES.filter(x => lw.some(c => x.toLowerCase().includes(c)));
    out.push(typPick(r, sent.length ? sent : TYP_SENTENCES));
    return out.join(" ");
  }
  if (t === "PLACE") return some(TYP_SENTENCES, 4).join(" ");
  if (t === "TEST") {   // more text than anyone can type in the time, so the clock, not the text, ends a test
    const pool = TYP_TEST_TEXT.concat(TYP_SENTENCES, TYP_ASKS, TYP_NUMS), out = []; let len = 0;
    while (len < (lesson.test || 60) * 18) { const x = typPick(r, pool); if (out[out.length - 1] !== x) { out.push(x); len += x.length + 1; } }
    return out.join(" ");
  }
  if (t === "WORDS") return some(words, cut(14)).join(" ");
  if (t === "CAPS") return some(TYP_NAMES.concat(words.slice(0, 40).map(w => w[0].toUpperCase() + w.slice(1))), cut(10)).join(" ");
  if (t === "SENT") return some(TYP_SENTENCES, cut(2)).join(" ");
  if (t === "ASKS") return some(TYP_ASKS, cut(3)).join(" ");
  if (t === "NUMS") return some(TYP_NUMS, cut(2)).join(" ");
  if (t === "SHORT") return some(TYP_SENTENCES, cut(3)).join(" ");
  const passages = typeof STT_PASSAGES !== "undefined" ? STT_PASSAGES : TYP_SENTENCES;
  const p = typPick(r, passages);
  return slow ? p.split(". ")[0].replace(/\.?$/, ".") : p;
}

/** A lesson's speed goal for this child: younger hands are given less to reach, older ones more. */
function typGoal(lesson, age) {
  if (!lesson || !lesson.goal) return 0;
  const f = age && age <= 11 ? 0.75 : age >= 15 ? 1.15 : 1;
  return Math.max(5, Math.round(lesson.goal * f));
}
/** Stars for one run: 0 not passed, 1 passed, 2 at 95% accuracy, 3 at 97% and a quarter over the goal. */
function typStars(lesson, wpm, acc, age) {
  if (!lesson || lesson.extra) return 0;
  const g = typGoal(lesson, age);
  if (acc < lesson.acc || wpm < g) return 0;
  return acc >= 97 && wpm >= Math.ceil(g * 1.25) ? 3 : acc >= 95 ? 2 : 1;
}
/** The best of every run, per lesson: { [id]: { stars, wpm, acc } }. */
function typBest(runs, age) {
  const best = {};
  (runs || []).forEach(x => {
    const l = TYP_LESSONS.find(y => y.id === x.lesson); if (!l) return;
    const s = typStars(l, x.wpm, x.accuracy, age), b = best[l.id];
    if (!b || s > b.stars || (s === b.stars && x.wpm > b.wpm)) best[l.id] = { stars: s, wpm: x.wpm, acc: x.accuracy };
  });
  return best;
}

/* ── The key model: per character, n pressed, m missed, ms the average wait before it; older runs fade (×0.85). The
   server keeps a member's (study_typing_run); this is the same sum for a visitor's, on this device. */
const TYP_DECAY = 0.85;
function typMergeKeys(model, keys) {
  const out = {};
  Object.keys(model || {}).forEach(k => { const v = model[k]; out[k] = { n: v.n * TYP_DECAY, m: v.m * TYP_DECAY, ms: v.ms }; });
  Object.keys(keys || {}).forEach(ch => {
    const [ok, miss, ms] = keys[ch]; if (!ok && !miss) return;
    const o = out[ch] || { n: 0, m: 0, ms };
    out[ch] = { n: o.n + ok + miss, m: o.m + miss, ms: ok ? Math.round((o.ms * o.n + ms * ok) / Math.max(1, o.n + ok)) : o.ms };
  });
  return out;
}
/** Up to four weak keys: pressed 12+ times, and missed 8%+ of the time or 1.5× slower than the child's middle key. */
function typWeak(model) {
  const ks = Object.keys(model || {}).filter(k => k !== " " && model[k].n >= 12);
  if (!ks.length) return [];
  const ms = ks.map(k => model[k].ms).sort((a, b) => a - b), mid = ms[Math.floor(ms.length / 2)] || 1;
  const score = x => x.miss + Math.max(0, x.slow - 1) * 0.1;
  return ks.map(k => ({ k, miss: model[k].m / model[k].n, slow: model[k].ms / mid }))
    .filter(x => x.miss >= 0.08 || x.slow >= 1.5).sort((a, b) => score(b) - score(a)).slice(0, 4).map(x => x.k);
}
const typKeyName = k => k === " " ? "space" : k === "," ? "comma" : k === "." ? "full stop" : k.toUpperCase();

/* This device's record: runs and, for a visitor, the key model. */
const TYP_LOCAL = "ngg-typing-course-v1", TYP_LOCAL_KEYS = "ngg-typing-keys-v1";
function typLocalRuns() { try { const v = JSON.parse(localStorage.getItem(TYP_LOCAL) || "[]"); return Array.isArray(v) ? v.filter(r => r && !(r.wpm > TYP_WPM_MAX)) : []; } catch (_) { return []; } }
function typSaveLocal(run) { try { localStorage.setItem(TYP_LOCAL, JSON.stringify([run].concat(typLocalRuns()).slice(0, 400))); } catch (_) {} }
function typLocalKeys() { try { return JSON.parse(localStorage.getItem(TYP_LOCAL_KEYS) || "{}") || {}; } catch (_) { return {}; } }
function typSaveLocalKeys(m) { try { localStorage.setItem(TYP_LOCAL_KEYS, JSON.stringify(m)); } catch (_) {} }

/* A Lagos day (UTC+1), as the study record counts them. */
const typDay = ms => new Date(ms + 3600e3).toISOString().slice(0, 10);

/** What the course says to this child today: all rules, no AI. */
function typCoach({ runs, best, weak, age, now }) {
  const t = now || Date.now(), today = typDay(t);
  const dated = (runs || []).filter(x => x.at).sort((a, b) => String(b.at).localeCompare(String(a.at)));
  const minutes = dated.filter(x => typDay(Date.parse(x.at)) === today).reduce((n, x) => n + (x.minutes || 1), 0);
  const days = new Set(dated.map(x => typDay(Date.parse(x.at))));
  let streak = 0;
  for (let back = days.has(today) ? 0 : 1; days.has(typDay(t - back * 86400e3)); back++) streak++;
  /* The placement check sets where the course starts; lessons before it are not "up next". */
  const placed = dated.find(x => x.lesson === "placement");
  const from = TYP_LESSONS.findIndex(l => l.id === (placed ? typPlaceFor(placed.wpm, placed.accuracy) : "home-1"));
  const open = l => !(best[l.id] && best[l.id].stars);
  const upNext = TYP_LESSONS.slice(Math.max(0, from)).find(open) || TYP_LESSONS.find(open) || null;
  /* Stuck: the last three goes at the lesson up next all short of it. */
  const onNext = upNext ? dated.filter(x => x.lesson === upNext.id).slice(0, 3) : [];
  const stuck = onNext.length === 3 && onNext.every(x => !typStars(upNext, x.wpm, x.accuracy, age));
  /* Back after two days or more, with something passed: warm up on a passed lesson, one with a weak key if any. */
  const last = dated[0], gapDays = last ? (t - Date.parse(last.at)) / 86400e3 : 0;
  const passed = TYP_LESSONS.filter(l => !open(l));
  const warm = gapDays >= 2 && passed.length ? (passed.find(l => (weak || []).some(k => (l.keys || "").includes(k))) || passed[passed.length - 1]) : null;
  const lines = [];
  if (!dated.length) lines.push("New here? Start with F and J, or take the one-minute placement check if you can already type.");
  else if (warm) lines.push("Welcome back. Warm up with " + warm.title + " first: fingers forget after a break.");
  if (stuck) lines.push("This one is hard. Try a slow lap (half as long), then practise your weak keys.");
  if (weak && weak.length) lines.push("Your weak keys: " + weak.map(typKeyName).join(", ") + ". A few minutes on them makes everything faster.");
  if (minutes >= TYP_DAY_MINUTES) lines.push("Today’s " + TYP_DAY_MINUTES + " minutes are done. More is fine; rest is too.");
  return { minutes, streak, upNext, stuck, warm, placed: !!placed, lines: lines.slice(0, 3) };
}
/** Tired: five goes in fifteen minutes, accuracy falling (the last three average 4 points under the first two). */
function typTired(runs, now) {
  const t = now || Date.now();
  const recent = (runs || []).filter(x => x.at && t - Date.parse(x.at) < 15 * 60e3).sort((a, b) => String(a.at).localeCompare(String(b.at)));
  if (recent.length < 5) return false;
  const avg = xs => xs.reduce((n, x) => n + x.accuracy, 0) / xs.length;
  return avg(recent.slice(-3)) < avg(recent.slice(0, 2)) - 4;
}
/** Hunting for keys: very uneven gaps between keys at a low speed (their spread above 1.1× their average). */
function typHunting(gaps, wpm) {
  if (gaps.length < 20 || wpm >= 20) return false;
  const mean = gaps.reduce((a, b) => a + b, 0) / gaps.length;
  const sd = Math.sqrt(gaps.reduce((a, b) => a + (b - mean) * (b - mean), 0) / gaps.length);
  return sd / mean > 1.1;
}

/* The key a character sits on, and whether Shift is held for it. */
function typKeyOf(ch) {
  if (ch === " ") return { key: " ", shift: false };
  if (TYP_SHIFTED[ch]) return { key: TYP_SHIFTED[ch], shift: true };
  const lo = ch.toLowerCase();
  return { key: lo, shift: ch !== lo };
}
/* Shift is pressed by the hand that is NOT typing the key. */
function typShiftSide(key) { return /^(left)/.test(TYP_FINGER[key] || "") ? "right" : "left"; }
/* iPhones and some Android keyboards type curly quotes. */
const typPlain = ch => ch.replace(/[\u2018\u2019]/g, "'").replace(/[\u201C\u201D]/g, '"');

/* No child types faster than this on these drills, and few adults do: the world's fastest sustain about 200 words a
   minute. A run above it, or with keys arriving faster than a hand can press them, came from a stuck key, a paste or
   a script. It is shown as not counted and never saved, so it cannot become anyone's "best". The server holds the
   same line (TYPING_WPM_MAX). */
/* A computer, a tablet or a phone (owner, 28 Dec 2026): decided by the DEVICE, never by its screen size or pointer.
   Touch typing is the home row under eight fingers. A phone's glass keyboard has neither, so a phone never opens a
   lesson. A tablet opens them once it has shown it has a real keyboard (owner: "allow iPads with a keyboard"): a
   glass keyboard only appears for a focused text box, and the course page has none, so a letter key pressed there
   can only come from a keyboard plugged in or paired. The server applies the same rule (typing_device_refused). */
function typDeviceKind() {
  try {
    const n = typeof navigator !== "undefined" ? navigator : {}, ua = String(n.userAgent || "");
    if (/iPad|Tablet|Silk|Kindle/i.test(ua) || (/Android/i.test(ua) && !/Mobile/i.test(ua))) return "tablet";
    if (/Macintosh/.test(ua) && (n.maxTouchPoints || 0) > 1) return "tablet";   // an iPad asking for desktop pages
    if ((n.userAgentData && n.userAgentData.mobile === true) || /iPhone|iPod|Android|Mobile|Opera Mini|IEMobile|BlackBerry/i.test(ua)) return "phone";
    return "computer";
  } catch (_) { return "computer"; }
}
const TYP_KB_KEY = "ngg.typing.keyboard";
function typTabletKeyboard() { try { return sessionStorage.getItem(TYP_KB_KEY) === "1"; } catch (_) { return false; } }
/* Kept for older callers: true when this device cannot open a lesson right now. */
function typNoKeyboard() { const k = typDeviceKind(); return k === "phone" || (k === "tablet" && !typTabletKeyboard()); }
const TYP_WPM_MAX = 200;
const TYP_GAP_MIN_MS = 40;   // a median of 40ms between keys is 300 words a minute
function typHuman(wpm, gaps) {
  if (wpm > TYP_WPM_MAX) return false;
  if (gaps.length >= 10) { const s = gaps.slice().sort((a, b) => a - b); if (s[Math.floor(s.length / 2)] < TYP_GAP_MIN_MS) return false; }
  return true;
}

function TypStars({ n }) {
  return <span className="typ-stars" role="img" aria-label={n + " of 3 stars"}>
    {[1, 2, 3].map(i => <i key={i} className={"ph " + (i <= n ? "ph-fill ph-star is-on" : "ph-star")} aria-hidden="true"/>)}
  </span>;
}

/* Each finger has a colour (docs/TYPING.md, "The lesson screen"): the keys it presses and the finger on the hands share
   it, as in every serious typing course, so a child learns the map by sight before it is in their fingers. Index
   fingers differ by hand because each covers two columns; the thumbs are the space bar's. */
const TYP_FINGER_ID = { "left little finger": "l4", "left ring finger": "l3", "left middle finger": "l2", "left index finger": "l1",
  "right index finger": "r1", "right middle finger": "r2", "right ring finger": "r3", "right little finger": "r4", "either thumb": "th" };
const typFingerOf = key => TYP_FINGER_ID[TYP_FINGER[key]] || "";

/* The keyboard is quiet: white keys, lowercase labels. The next key is the one dark key; the keys the same finger
   presses take that finger's colour, so the child sees the finger's patch of the board, not a rainbow. */
function TypKeyboard({ next, weak }) {
  const k = next ? typKeyOf(next) : null, side = k && k.shift ? typShiftSide(k.key) : "", zone = k ? typFingerOf(k.key) : "";
  const cls = (key, extra) => "typ-key" + (extra ? " " + extra : "") + (k && k.key === key ? " is-next" : zone && typFingerOf(key) === zone ? " typ-z-" + zone : "")
    + (key === "f" || key === "j" ? " is-home" : "") + ((weak || []).includes(key) ? " is-weak" : "");
  const label = c => c === " " ? "" : c;
  return <div className="typ-kb" aria-hidden="true">
    {TYP_ROWS.map((row, i) => <div className="typ-kb-row" key={row}>
      {i === 3 ? <span className={"typ-key is-mod is-wide" + (side === "left" ? " is-next" : "")}>shift</span> : null}
      {row.split("").map(c => <span key={c} className={cls(c)}>{label(c)}</span>)}
      {i === 3 ? <span className={"typ-key is-mod is-wide" + (side === "right" ? " is-next" : "")}>shift</span> : null}
    </div>)}
    <div className="typ-kb-row"><span className={cls(" ", "is-mod is-space")}>space</span></div>
  </div>;
}

/* Two hands seen from above, resting on the keys: fingers of real lengths fanning from the palm, a thumb angled to
   the space bar, a nail on each tip. One silhouette in a quiet grey; the finger for the next key fills with its
   colour (and the other hand's little finger when Shift is held). One SVG, drawn once and mirrored. */
const TYP_HAND_FINGERS = [   // [finger, x, top, width, tilt]: little, ring, middle, index (the left hand; the right is mirrored)
  [4, 10, 74, 27, -10], [3, 44, 36, 30, -4], [2, 81, 20, 31, 0], [1, 119, 38, 30, 6]];
function TypHand({ side, on }) {
  const id = n => (side === "left" ? "l" : "r") + n;
  const cls = f => "typ-hf" + (on.has(f) ? " is-on typ-z-" + f : "");
  return <g transform={side === "left" ? "translate(16 0)" : "translate(524 0) scale(-1 1)"}>
    {TYP_HAND_FINGERS.map(([n, x, top, w, tilt]) => <g key={n} transform={"rotate(" + tilt + " " + (x + w / 2) + " 170)"}>
      <rect className={cls(id(n))} x={x} y={top} width={w} height={175 - top} rx={w / 2}/>
      <rect className="typ-nail" x={x + 7} y={top + 5} width={w - 14} height={13} rx="6"/>
    </g>)}
    <path className="typ-palm" d="M6 150 C4 134 16 128 34 132 L148 130 C164 130 170 142 168 160 C164 200 138 222 94 222 C42 222 8 200 6 150 Z"/>
    <g transform="rotate(48 158 176)">
      <rect className={cls("th")} x="143" y="120" width="30" height="66" rx="15"/>
      <rect className="typ-nail" x="150" y="125" width="16" height="13" rx="6"/>
    </g>
  </g>;
}
function TypHands({ next }) {
  const k = next ? typKeyOf(next) : null;
  const on = new Set(k ? [typFingerOf(k.key)].concat(k.shift ? [typShiftSide(k.key) === "left" ? "l4" : "r4"] : []) : []);
  return <svg className="typ-hands" viewBox="0 0 540 230" aria-hidden="true">
    <TypHand side="left" on={on}/><TypHand side="right" on={on}/>
  </svg>;
}

/* What a test's result says: the certificate earned, or the one honest next step toward it. */
function typTestVerdict(sec, wpm, acc, cert, signedIn, save) {
  const next = TYP_CERT_BANDS.find(b => b > wpm);
  if (cert) return { head: "Certificate earned.", say: "Your " + cert.band + " words a minute certificate is ready to open, print and share." };
  if (!signedIn) return { head: "Test done.", say: "Sign in to keep your result and earn certificates." };
  if (save === "saving") return { head: "Test done.", say: "Saving your result…" };
  if (sec < 180) return { head: "Test done.", say: "Certificates come from the 3- and 5-minute tests. Try one when you’re ready." };
  if (acc < TYP_CERT_ACC) return { head: "Test done.", say: "For a certificate you need " + TYP_CERT_ACC + "% accuracy. Slow down a little; accuracy brings the speed." };
  if (wpm < TYP_CERT_BANDS[0]) return { head: "Test done.", say: "The first certificate is at " + TYP_CERT_BANDS[0] + " words a minute. The lessons will get you there." };
  return { head: "Test done.", say: next ? "You hold this band already. The next certificate is at " + next + " words a minute." : "You hold the top certificate. Keep it sharp." };
}

const TYP_CHEERS = [10, 25, 50];
/* Praise the method, never the child (Mueller & Dweck 1998: praise for ability makes children pick easy tasks and
   give up after a slip; praise for effort and strategy does the opposite). Each cheer names what they are doing. */
const TYP_CHEER_WORDS = { 10: "10 in a row. Slow and careful works.", 25: "25 in a row. Your fingers are finding the keys.", 50: "50 in a row. Eyes on the screen is paying off." };

function TypLesson({ lesson, age, signedIn, runs, weak, given, slow, onBack, onSaved, onNext, onPractise, hasNext }) {
  const [seed, setSeed] = React.useState(() => Math.floor(Math.random() * 1e9));
  const [lap, setLap] = React.useState(!!slow);
  const [own, setOwn] = React.useState(given || null);   // today's written text, used once; "Again" makes a drill
  const text = React.useMemo(() => (own && own.text) || typText(lesson, seed, weak, lap), [lesson, seed, lap, own]); // eslint-disable-line
  const goal = lap ? 0 : typGoal(lesson, age);
  const [pos, setPos] = React.useState(0);
  const [missed, setMissed] = React.useState(() => new Set());
  const [keys, setKeys] = React.useState({ all: 0, ok: 0 });
  const [bad, setBad] = React.useState(false);
  const [t0, setT0] = React.useState(0);
  const [now, setNow] = React.useState(Date.now());
  const [res, setRes] = React.useState(null);
  const [focused, setFocused] = React.useState(false);
  const [save, setSave] = React.useState("");
  /* Keys right first time in a row, and the best run of them this go: a child sees progress inside a lesson, not
     only at its end. A cheer at 10, 25, 50 and every 50 after; a miss starts the count again, without a fuss. */
  const [row, setRow] = React.useState({ n: 0, best: 0, cheer: 0 });
  const inRef = React.useRef(null);
  /* Per character this go: [right first time, missed, total ms waited before it]; and every gap between keys. */
  const perKey = React.useRef({}), gaps = React.useRef([]), lastAt = React.useRef(0);
  const st = React.useRef({}); st.current = { pos, keys, t0, missed, res };
  const coarse = typNoKeyboard();
  const focus = () => { try { inRef.current && inRef.current.focus({ preventScroll: true }); } catch (_) {} };
  React.useEffect(() => { if (!coarse) focus(); }, [text]); // eslint-disable-line
  React.useEffect(() => { if (!t0 || res) return; const t = setInterval(() => setNow(Date.now()), 250); return () => clearInterval(t); }, [t0, res]);
  /* A test ends on the clock: the words a minute are the characters typed right over the test's full length. */
  const isTest = !!lesson.test;
  const [cert, setCert] = React.useState(null);
  const [newBadges, setNewBadges] = React.useState([]);   // badges this go earned
  React.useEffect(() => { if (isTest && t0 && !res && now - t0 >= lesson.test * 1000) { const s = st.current; finish(s.keys.all, s.keys.ok, t0, s.pos); } }, [now]); // eslint-disable-line

  const finish = (allKeys, okKeys, start, typed) => {
    const at = Date.now(), mins = lesson.test ? lesson.test / 60 : Math.max(1 / 60, (at - start) / 60000);
    const chars = lesson.test ? (typed == null ? text.length : typed) : text.length;
    const wpm = Math.round(chars / 5 / mins), acc = allKeys ? Math.round(okKeys / allKeys * 100) : 100;
    if (!typHuman(wpm, gaps.current)) { setRes({ wpm: 0, acc, stars: 0, slowest: [], hunting: false, place: "", void: true }); return; }
    const stars = lap ? 0 : typStars(lesson, wpm, acc, age);
    const sum = {}; Object.keys(perKey.current).forEach(c => { const v = perKey.current[c]; sum[c] = [v[0], v[1], v[0] ? Math.round(v[2] / v[0]) : 0]; });
    /* This go's slowest keys, for the result: pressed three times or more, the three longest waits. */
    const slowest = Object.keys(sum).filter(c => c !== " " && sum[c][0] >= 3).sort((a, b) => sum[b][2] - sum[a][2]).slice(0, 3);
    const run = { lesson: lap ? "practice" : lesson.id, wpm, accuracy: acc, minutes: Math.max(1, Math.round(mins)), at: new Date(at).toISOString() };
    setRes({ wpm, acc, stars, slowest, hunting: typHunting(gaps.current, wpm), place: lesson.id === "placement" ? typPlaceFor(wpm, acc) : "" });
    typSaveLocal(run);
    if (lesson.test) {
      if (!signedIn) { onSaved(run, null, null, sum); return; }
      setSave("saving");
      NGGApi.member.tools.typingTest({ seconds: lesson.test, wpm, accuracy: acc, chars, keyboard: typDeviceKind() === "tablet" && typTabletKeyboard() })
        .then(r => { setSave("saved"); setCert((r && r.cert) || null); setNewBadges((r && r.newBadges) || []); onSaved(run, null, null, sum, r); }, () => { setSave("failed"); onSaved(run, null, null, sum); });
      return;
    }
    if (signedIn && wpm > 0) {
      setSave("saving");
      NGGApi.member.tools.typingRun(Object.assign({}, run, { keys: sum, keyboard: typDeviceKind() === "tablet" && typTabletKeyboard() }))
        .then(r => { setSave("saved"); setNewBadges((r && r.newBadges) || []); onSaved(run, r && r.keys, r && r.weak, null, r); }, () => { setSave("failed"); onSaved(run, null, null, sum); });
    } else onSaved(run, null, null, sum);
  };
  const press = raw => {
    const s = st.current; if (s.res) return;
    const ch = typPlain(raw), start = s.t0 || Date.now(), want = text[s.pos], at = Date.now();
    if (!s.t0) setT0(start);
    const right = ch === want, firstTry = !s.missed.has(s.pos);
    const k = perKey.current[want] || (perKey.current[want] = [0, 0, 0]);
    const allKeys = s.keys.all + 1, okKeys = s.keys.ok + (right && firstTry ? 1 : 0);
    setKeys({ all: allKeys, ok: okKeys });
    if (!right) {
      if (firstTry) k[1]++;
      const m = firstTry ? new Set(s.missed).add(s.pos) : s.missed;
      setRow(r => ({ n: 0, best: r.best, cheer: 0 }));
      setMissed(m); setBad(true); st.current = Object.assign({}, s, { keys: { all: allKeys, ok: okKeys }, missed: m, t0: start }); return;
    }
    if (firstTry) {
      k[0]++;
      if (lastAt.current) { const g = Math.min(5000, at - lastAt.current); gaps.current.push(g); k[2] += g; }
    }
    lastAt.current = at;
    if (firstTry) setRow(r => { const n = r.n + 1; return { n, best: Math.max(r.best, n), cheer: TYP_CHEERS.includes(n) || (n > 50 && n % 50 === 0) ? n : r.cheer }; });
    setBad(false);
    const np = s.pos + 1; setPos(np); st.current = Object.assign({}, s, { pos: np, keys: { all: allKeys, ok: okKeys }, t0: start });
    if (np >= text.length) finish(allKeys, okKeys, start, np);
  };
  const onChange = e => { const v = e.target.value; e.target.value = ""; for (const ch of v) press(ch); };
  const reset = () => { setRow({ n: 0, best: 0, cheer: 0 }); setPos(0); setMissed(new Set()); setKeys({ all: 0, ok: 0 }); setBad(false); setT0(0); setRes(null); setSave("");
    perKey.current = {}; gaps.current = []; lastAt.current = 0; };
  const again = () => { reset(); setOwn(null); setSeed(Math.floor(Math.random() * 1e9)); };
  const slowLap = () => { reset(); setLap(true); setSeed(Math.floor(Math.random() * 1e9)); };

  const mins = t0 ? Math.max(1 / 60, ((res ? Date.now() : now) - t0) / 60000) : 0;
  const wpm = res ? res.wpm : t0 ? Math.round(pos / 5 / mins) : 0;
  const acc = res ? res.acc : keys.all ? Math.round(keys.ok / keys.all * 100) : 100;
  const next = res ? "" : text[pos];
  const nk = next ? typKeyOf(next) : null;
  const hint = !nk ? "" : nk.key === " " ? "Space: " + TYP_FINGER[" "] : (nk.shift ? "Shift with your " + typShiftSide(nk.key) + " little finger, then " : "") +
    next + ": " + (TYP_FINGER[nk.key] || "");
  const tired = res && typTired(runs);
  const g3 = Math.ceil(goal * 1.25);
  const placeAt = res && res.place ? TYP_LESSONS.find(x => x.id === res.place) : null;
  const verdict = !res ? null
    : res.void ? { head: "That go wasn’t counted.", say: "The keys came in faster than a person can type, so it looks like a stuck key or pasted text. Type it yourself, one key at a time." }
    : lesson.test ? typTestVerdict(lesson.test, res.wpm, res.acc, cert, signedIn, save)
    : placeAt ? { head: "You start at " + placeAt.unitTitle + ": " + placeAt.title + ".", say: placeAt.id === "home-1" ? "Everyone who is still finding keys starts at the home row; it is where fast typing comes from." : "The lessons before it stay open if you want them." }
    : lesson.extra || lap ? { head: "Practice done: " + res.wpm + " words a minute, " + res.acc + "%.", say: lap ? "A slow lap doesn’t pass a lesson; it gets your fingers ready for it." : "Practice counts toward your weak keys and today’s minutes." }
    : res.stars ? { head: "Passed.", say: res.stars < 3 ? "For three stars: " + [res.acc < 97 ? "97% accuracy" : "", res.wpm < g3 ? g3 + " words a minute" : ""].filter(Boolean).join(" and ") + "." : "Three stars. On to the next one." }
    : res.acc < lesson.acc ? { head: "Not yet: slow down a little.", say: "You need " + lesson.acc + "% accuracy. Keep your eyes on the screen, not the keys." }
    : { head: "Not yet: a little faster.", say: "You need " + goal + " words a minute. Keep going; it comes with practice." };
  const failedHere = res && !res.void && !lesson.extra && !lap && !res.stars;

  /* The keyboard is the whole control: Escape leaves, Enter takes the result's main button. */
  const openCert = () => { if (cert && cert.url) window.open(cert.url, "_blank", "noopener"); };
  const primary = !res ? null : cert ? openCert : placeAt ? onBack : res.stars && hasNext ? onNext : again;
  React.useEffect(() => {
    const k = e => {
      if (e.key === "Escape") { e.preventDefault(); onBack(); }
      else if (e.key === "Enter" && primary) { e.preventDefault(); primary(); }
    };
    window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k);
  }, [primary, onBack]);
  const fresh = !lesson.extra && !lap && lesson.keys && !/^[0-9]+$/.test(lesson.keys) ? lesson.keys.split("").filter(c => c !== " ") : [];
  const secs = t0 && res ? (lesson.test || Math.max(1, Math.round(mins * 60))) : 0;
  const goalLine = goal && lesson.unit === (TYP_UNITS[0] && TYP_UNITS[0].id) ? "Aim for " + lesson.acc + "% accuracy. Go slowly; speed comes later."
    : goal ? "Goal: " + goal + " words a minute at " + lesson.acc + "% accuracy"
    : lap ? "Slow lap: half as long, no clock to beat."
    : lesson.id === "placement" ? "Type at your normal speed. About a minute."
    : own && own.source === "ai" ? "Written for you today, around your weak keys." : "Made from your weak keys.";
  /* A test's progress is its clock; a lesson's is the text. */
  const done = lesson.test ? Math.min(100, Math.round((t0 ? (res ? lesson.test * 1000 : now - t0) : 0) / (lesson.test * 10))) : Math.round(pos / text.length * 100);

  /* A lesson is a stage of its own, over the whole window: the menus, the sidebar and the page go, as in every
     serious typing course, so the line of text and the keyboard are the only things to look at. */
  /* Drawn on document.body: a panel that sizes its children by its own width (container queries) is also the box a
     fixed child is placed in, so inside the page the stage would cover only the page's column. */
  /* Accuracy before speed: in the first unit the clock is not shown while typing (a speed number early pushes
     children to rush and build errors into their fingers); accuracy and keys-in-a-row are. Speed appears from the
     top row on, and on every result. */
  const firstUnit = lesson.unit === (TYP_UNITS[0] && TYP_UNITS[0].id);
  /* Help that fades (the guidance hypothesis: guidance on every key makes learners lean on it). The hands show for
     the first unit, for this lesson's new keys, and right after a slip; otherwise the keyboard alone guides. */
  const showHands = !isTest && (firstUnit || bad || (next && fresh.includes(next.toLowerCase())));
  const left = isTest ? Math.max(0, lesson.test - (t0 ? Math.floor((now - t0) / 1000) : 0)) : 0;
  const clock = n => Math.floor(n / 60) + ":" + String(n % 60).padStart(2, "0");
  const time = secs ? (secs < 60 ? secs + "s" : Math.floor(secs / 60) + ":" + String(secs % 60).padStart(2, "0")) : "";
  const coachLine = !res ? "" : res.hunting ? "Your rhythm was uneven, which usually means looking down. Eyes on the screen; feel for the bumps on F and J."
    : tired ? "You’ve done a lot and your accuracy is dropping. Take five minutes, then come back." : verdict.say;
  const stage = <div className="typ-stage typ-lesson" role="dialog" aria-modal="true" aria-label={lesson.title}>
    <header className="typ-bar">
      <UiButton kind="ghost" icon="ph ph-x" label="Close the lesson (Esc)" onClick={onBack}/>
      <h2 className="typ-bar-t">{lesson.title}<small className="typ-unit">{lesson.unitTitle}</small></h2>
      <div className="typ-bar-end">{!res && !own ? <UiButton kind="ghost" icon="ph ph-arrows-clockwise" label="New text" onClick={again}/> : null}</div>
      <span className="typ-prog" role="progressbar" aria-label={lesson.test ? "How much of the time has gone" : "How much of the text is typed"} aria-valuemin="0" aria-valuemax="100" aria-valuenow={done}><span style={{ width: done + "%" }}/></span>
    </header>

    {!res ? <main className="typ-play">
      <div className="typ-head">
        {!t0 && fresh.length ? <div className="typ-new" aria-label={"New " + (fresh.length === 1 ? "key" : "keys")}>
          {fresh.map(c => <span key={c} className="typ-cap"><kbd>{c}</kbd><small><i className={"typ-dot typ-z-" + (typFingerOf(c) || "x")}/>{TYP_FINGER[c]}</small></span>)}
        </div> : null}
        {!t0 && isTest ? <p className="typ-ready">The clock starts at your first key. Type steadily; a slip costs more time than it saves.</p>
          : !t0 ? <p className="typ-ready">{typGuide(lesson) || "Fingers on A S D F and J K L ;. Feel the bumps on F and J."}</p> : null}
        {!t0 ? <p className="typ-goal">{goalLine}</p> : null}
        {t0 ? <div className="typ-live" aria-live="polite">
          {isTest ? <span className="typ-clock"><b>{clock(left)}</b>left</span> : null}
          {firstUnit ? null : <span><b>{isTest ? Math.round(pos / 5 / Math.max(1 / 60, (now - t0) / 60000)) : wpm}</b>words a minute</span>}
          <span><b>{acc}%</b>accuracy</span>
          <span className={row.cheer ? "is-cheer" : ""}><b>{row.n}</b>in a row</span>
        </div> : null}
      </div>
      <div className={"typ-text" + (focused ? " is-focus" : " is-away") + (bad ? " is-bad" : "")} onClick={focus}>
        <p aria-hidden="true"><span className="typ-track" style={{ transform: "translateX(" + (-pos) + "ch)" }}>
          {text.split("").map((c, i) => <span key={i} className={i < pos ? (missed.has(i) ? "typ-miss" : "typ-done") : i === pos ? "typ-cur" + (bad ? " is-bad" : "") : undefined}>{c === " " ? "\u00a0" : c}</span>)}
        </span></p>
        <label className="ui-sr" htmlFor="typ-in">{"Type this: " + text}</label>
        <input id="typ-in" ref={inRef} className="typ-in" type="text" onChange={onChange} onFocus={() => setFocused(true)} onBlur={() => setFocused(false)}
          autoCapitalize="off" autoCorrect="off" autoComplete="off" spellCheck="false" onPaste={e => e.preventDefault()}/>
      </div>
      <p className={"typ-say" + (row.cheer ? " is-cheer" : "")} role="status" key={"s" + row.cheer + (focused ? 1 : 0)}>
        {!focused ? (t0 ? "Paused. Click the text to carry on." : "Click the text, then start typing.")
          : row.cheer ? TYP_CHEER_WORDS[row.cheer] || row.cheer + " in a row. Keep going!"
          : nk && !isTest ? <><i className={"typ-dot typ-z-" + (typFingerOf(nk.key) || "x")}/>{hint}</> : "\u00a0"}
      </p>
      {isTest ? null : <div className="typ-desk"><TypKeyboard next={next} weak={weak}/>{showHands ? <TypHands next={next}/> : <div className="typ-hands-off"/>}</div>}
    </main> : <main className="typ-play is-result">
      <div className="typ-result" role="status">
        {cert ? <i className="ph-fill ph-seal-check typ-seal" aria-hidden="true"/> : !lesson.extra && !lap && !res.void ? <TypStars n={res.stars}/> : null}
        <h3 className="typ-verdict">{verdict.head}</h3>
        {!res.void ? <div className="typ-big typ-live">
          <span><b>{res.wpm}</b>words a minute</span><span><b>{res.acc}%</b>accuracy</span>{time ? <span><b>{time}</b>time</span> : null}
        </div> : null}
        <p className="typ-coach-line">{coachLine}</p>
        {res.slowest.length || row.best >= 10 ? <p className="typ-facts">
          {res.slowest.length ? <span>Slowest {res.slowest.map(c => <kbd key={c}>{c === " " ? "space" : c}</kbd>)}</span> : null}
          {row.best >= 10 ? <span><i className="ph-fill ph-lightning" aria-hidden="true"/>{row.best} in a row, your best run</span> : null}
        </p> : null}
        {newBadges.length ? <ul className="typ-newbadges" aria-label="New badges">{newBadges.map(b => <li key={b.id}>
          <TypBadge b={b}/><span><small>New badge</small><b>{b.name}</b></span></li>)}</ul> : null}
        {save === "saved" ? <small>Saved to your record.</small> : save === "failed" ? <small>Not saved to your record (no connection). It is kept on this device.</small> : !signedIn ? <small>Kept on this device. Sign in to keep it with your record.</small> : null}
      </div>
      <div className="typ-acts">
        {cert ? <><UiButton kind="primary" icon="ph ph-seal-check" onClick={openCert}>See your certificate</UiButton><UiButton onClick={again}>Take it again</UiButton></>
          : isTest ? <UiButton kind="primary" onClick={again}>Take it again</UiButton>
          : placeAt ? <UiButton kind="primary" onClick={onBack}>See where you start</UiButton>
          : res.stars && hasNext ? <><UiButton kind="primary" onClick={onNext}>Next lesson</UiButton><UiButton onClick={again}>Try again</UiButton></>
          : <><UiButton kind="primary" onClick={again}>{lesson.extra || lap ? "Again" : "Try again"}</UiButton>
              {failedHere ? <UiButton onClick={slowLap}>Slow lap</UiButton> : null}
              {failedHere && weak && weak.length ? <UiButton onClick={onPractise}>Practise my weak keys</UiButton> : null}
              {!lesson.extra && hasNext ? <UiButton kind="ghost" onClick={onNext}>Skip to the next lesson</UiButton> : null}</>}
      </div>
      <p className="typ-keys"><span><kbd>Enter</kbd>{cert ? "Your certificate" : placeAt ? "Where you start" : res.stars && hasNext ? "Next lesson" : "Again"}</span>
        <button type="button" className="typ-link" onClick={onBack}><kbd>Esc</kbd>All lessons</button></p>
    </main>}
  </div>;
  return typeof document !== "undefined" && ReactDOM.createPortal ? ReactDOM.createPortal(stage, document.body) : stage;
}

/* Badges (docs/TYPING.md "Badges"): worked out by the server from the typing record. A badge is a hexagon, the
   certificate's own shape, with its icon; earned ones in their family's colour, the rest grey with what earns them. */
function TypBadge({ b }) {
  return <span className={"typ-badge typ-bf-" + b.family + (b.earned ? " is-on" : "")} aria-hidden="true">
    <i className={"ph-fill ph-" + (b.earned ? b.icon : "lock-simple")}/></span>;
}
function TypBadgeShelf({ badges }) {
  const got = badges.filter(b => b.earned).length;
  const [all, setAll] = React.useState(false);
  /* Earned first, then the next few within reach; the rest behind "Show all", so the shelf never shouts. */
  const list = all ? badges : badges.filter(b => b.earned).concat(badges.filter(b => !b.earned).slice(0, 4));
  return <UiSection title="Badges">
    <p className="typ-say" aria-live="polite">{got ? got + " of " + badges.length + " earned." : "Every badge is earned by typing: lessons finished, slips avoided, days kept up, speed reached."}</p>
    <ul className="typ-badges" aria-label={"Typing badges, " + got + " of " + badges.length + " earned"}>{list.map(b =>
      <li key={b.id} className={b.earned ? "is-on" : ""}><TypBadge b={b}/><b>{b.name}</b><small>{b.earned ? b.what : b.how}</small></li>)}</ul>
    {list.length < badges.length || all ? <UiButton kind="ghost" onClick={() => setAll(!all)}>{all ? "Show fewer" : "Show all " + badges.length}</UiButton> : null}
  </UiSection>;
}

/* A signed-out learner's best test from this device's own runs. */
function typLocalTestBest(runs, id) {
  const r = (runs || []).filter(x => x.lesson === id).sort((a, b) => b.wpm - a.wpm)[0];
  return r ? { wpm: r.wpm, accuracy: r.accuracy } : null;
}

function TypCourse({ signedIn }) {
  const [runs, setRuns] = React.useState(typLocalRuns);
  const [model, setModel] = React.useState(typLocalKeys);
  const [srv, setSrv] = React.useState({ weak: null, age: 0 });
  const [tests, setTests] = React.useState({ best: {}, certs: [], badges: [] });
  const [phase, setPhase] = React.useState(signedIn ? "loading" : "ok");
  const [open, setOpen] = React.useState(null);   // { id, slow, given }
  const [busy, setBusy] = React.useState(false);
  const load = React.useCallback(() => {
    if (!signedIn) { setPhase("ok"); return; }
    setPhase("loading");
    NGGApi.member.tools.typing().then(r => {
      setRuns(typLocalRuns().concat((r && r.runs) || []));
      if (r && r.keys) setModel(r.keys);
      setSrv({ weak: (r && r.weak) || [], age: (r && r.age) || 0 }); setPhase("ok");
      setTests({ best: (r && r.tests) || {}, certs: (r && r.certs) || [], badges: (r && r.badges) || [] });
    }, () => setPhase("error"));
  }, [signedIn]);
  React.useEffect(load, [load]);
  const age = srv.age;
  const weak = srv.weak || typWeak(model);
  const best = typBest(runs, age);
  const coach = typCoach({ runs, best, weak, age });
  const passed = TYP_LESSONS.filter(l => best[l.id] && best[l.id].stars).length;
  const top = Object.values(best).reduce((m, b) => Math.max(m, b.stars ? b.wpm : 0), 0);
  const lesson = open ? TYP_LESSONS.concat([TYP_PLACEMENT, TYP_PRACTICE], TYP_TESTS).find(l => l.id === open.id) : null;
  const idx = lesson ? TYP_LESSONS.indexOf(lesson) : -1;
  const kind = typDeviceKind();
  const [kb, setKb] = React.useState(typTabletKeyboard);
  const phone = kind === "phone" || (kind === "tablet" && !kb);
  /* A tablet proves its keyboard with one letter key pressed here (no text box is focused, so no glass keyboard). */
  React.useEffect(() => {
    if (kind !== "tablet" || kb) return;
    const k = e => { if (e.key && e.key.length === 1 && /[a-z]/i.test(e.key) && !e.metaKey && !e.ctrlKey) { try { sessionStorage.setItem(TYP_KB_KEY, "1"); } catch (_) {} setKb(true); } };
    window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k);
  }, [kind, kb]);
  const go = (id, opts) => { if (phone) return; setOpen(Object.assign({ id }, opts || {})); try { window.scrollTo(0, 0); } catch (_) {} };
  /* Practice: today's paragraph for a member (AI, at most once a day, cached by the server), else a drill the rules
     build. The rules' drill is the answer to every failure, so practice never waits on the AI to work. */
  const practise = () => {
    if (!signedIn) return go("practice");
    setBusy(true);
    NGGApi.member.tools.typingText().then(r => go("practice", { given: r && r.source === "ai" && r.text ? { text: r.text, source: "ai" } : null }),
      () => go("practice")).finally(() => setBusy(false));
  };
  const saved = (run, keys, w, local, tested) => {
    if (tested && tested.tests) setTests(t => Object.assign({}, t, { best: tested.tests, certs: tested.certs || [] }));
    if (tested && tested.badges) setTests(t => Object.assign({}, t, { badges: tested.badges }));
    setRuns(r => [run].concat(r));
    if (keys) { setModel(keys); setSrv(s => Object.assign({}, s, { weak: w || [] })); return; }
    if (local) {
      const m = typMergeKeys(model, local); setModel(m);
      if (!signedIn) { typSaveLocalKeys(m); setSrv(s => Object.assign({}, s, { weak: null })); }
    }
  };

  if (lesson && !phone) return <TypLesson key={lesson.id + (open.slow ? "-slow" : "")} lesson={lesson} age={age} signedIn={signedIn} runs={runs} weak={weak}
    given={open.given} slow={open.slow} hasNext={idx >= 0 && idx < TYP_LESSONS.length - 1}
    onBack={() => setOpen(null)} onNext={() => go(TYP_LESSONS[idx + 1].id)} onPractise={practise} onSaved={saved}/>;
  if (phase === "loading") return <UiState kind="loading" title="Loading your typing course"/>;
  if (phase === "error") return <UiState kind="error" title="Your typing progress didn’t load." onRetry={load}>The lessons still work; what you pass now is kept on this device.</UiState>;
  const up = coach.warm || coach.upNext;
  return <div className="ui-stack">
    {phone && kind === "tablet" ? <UiNotice tone="info" icon="ph ph-keyboard" title="Connect a keyboard">
      Typing lessons need a real keyboard. Plug one in or pair it with this tablet, then press any letter key and the
      lessons open. Without one, use a computer or laptop: your lessons, stars and best speed are waiting there too.
    </UiNotice> : phone ? <UiNotice tone="info" icon="ph ph-desktop" title="Practise on a computer">
      Typing lessons need a real keyboard, so they open on a computer or laptop, not on a phone. Sign in there with the
      same account: your lessons, stars and best speed are waiting. Here you can see how far you have come.
    </UiNotice> : null}
    <UiStats stats={[
      { label: "Lessons passed", value: passed + " of " + TYP_LESSONS.length },
      { label: "Today", value: coach.minutes + " of " + TYP_DAY_MINUTES + " minutes" },
      { label: "Days in a row", value: coach.streak ? String(coach.streak) : "" },
      { label: "Best speed", value: top ? top + " words a minute" : "" },
    ]}/>
    {phone ? null : up ? <UiCard accent>
      <div className="typ-next">
        <div><small>{coach.warm ? "Warm-up" : passed ? "Up next" : "Start here"} · {up.unitTitle}</small><b>{up.title}</b>
          <span>Goal: {typGoal(up, age)} words a minute at {up.acc}% accuracy. About two minutes.</span></div>
        <UiButton kind="primary" onClick={() => go(up.id)}>{coach.warm ? "Warm up" : passed ? "Start lesson" : "Start the first lesson"}</UiButton>
      </div>
      {coach.lines.length ? <ul className="typ-coach">{coach.lines.map(l => <li key={l}>{l}</li>)}</ul> : null}
      <div className="typ-acts">
        {coach.stuck ? <UiButton onClick={() => go(coach.upNext.id, { slow: true })}>Slow lap: {coach.upNext.title}</UiButton> : null}
        {weak.length ? <UiButton onClick={practise} disabled={busy}>{busy ? "Getting today’s text…" : "Practise " + weak.map(typKeyName).join(", ")}</UiButton> : null}
        {!coach.placed && passed === 0 ? <UiButton onClick={() => go("placement")}>I can already type: placement check</UiButton> : null}
      </div>
    </UiCard> : <UiNotice tone="ok" icon="ph ph-trophy" title="Every lesson passed">Go back to any lesson for three stars, or take the speed run again.</UiNotice>}
    {TYP_UNITS.map(u => <UiSection key={u.id} title={u.title}>
      <p className="typ-say">{u.say}</p>
      <ul className="typ-map" aria-label={u.title}>{TYP_LESSONS.filter(l => l.unit === u.id).map(l => {
        const b = best[l.id], isUp = coach.upNext && coach.upNext.id === l.id;
        const body = <><span className="typ-tile-t">{l.title}</span>
          {b && b.stars ? <TypStars n={b.stars}/> : isUp ? <span className="typ-tile-up">Up next</span> : <span className="typ-tile-g">{typGoal(l, age)} wpm</span>}
          {b ? <small>Best {b.wpm} wpm · {b.acc}%</small> : null}</>;
        const cls = "typ-tile" + (b && b.stars ? " is-done" : "") + (isUp ? " is-up" : "");
        return <li key={l.id}>{phone ? <div className={cls}>{body}</div>
          : <button type="button" className={cls} onClick={() => go(l.id)} aria-label={l.title + (b && b.stars ? ", " + b.stars + " of 3 stars" : isUp ? ", up next" : "")}>{body}</button>}</li>;
      })}</ul>
    </UiSection>)}
    {signedIn && tests.badges && tests.badges.length ? <TypBadgeShelf badges={tests.badges}/> : null}
    <UiSection title="Tests and certificates">
      <p className="typ-say">Unseen text against the clock. A 3- or 5-minute test at {TYP_CERT_ACC}% accuracy earns a certificate at {TYP_CERT_BANDS.join(", ")} words a minute.</p>
      <ul className="typ-map" aria-label="Typing tests">{TYP_TESTS.map(t => {
        const b = (tests.best || {})[String(t.test)] || typLocalTestBest(runs, t.id);
        const body = <><span className="typ-tile-t">{t.title}</span>
          <span className="typ-tile-g">{t.test >= 180 ? "Certificate test" : "Warm-up"}</span>
          {b ? <small>Best {b.wpm} wpm · {b.accuracy}%</small> : <small>Not taken yet</small>}</>;
        return <li key={t.id}>{phone ? <div className="typ-tile">{body}</div>
          : <button type="button" className="typ-tile" onClick={() => go(t.id)} aria-label={t.title + (b ? ", best " + b.wpm + " words a minute" : "")}>{body}</button>}</li>;
      })}</ul>
      {tests.certs && tests.certs.length ? <ul className="typ-certs" aria-label="Your typing certificates">{tests.certs.map(c =>
        <li key={c.certId}><a href={c.url} target="_blank" rel="noopener"><i className="ph-fill ph-seal-check" aria-hidden="true"/>
          <b>{c.band} words a minute</b><small>{c.wpm} wpm · {c.accuracy}% · {c.seconds / 60} minutes</small></a></li>)}</ul> : null}
    </UiSection>
    <p className="typ-say">Fingers rest on the home keys, A S D F and J K L ;. Feel for the bumps on F and J. Eyes on the screen, not your hands.</p>
  </div>;
}

Object.assign(window, { TYP_TESTS, typTestVerdict, typGrip, typLadder, typGuide, TypCourse, TYP_LESSONS, TYP_UNITS, typText, typStars, typBest, typGoal, typWeak, typMergeKeys, typCoach, typTired, typHunting, typPlaceFor });
