/* ============================================================================
   Number Cages — the waiting room's two-minute puzzle (owner, 29 Dec 2026: "a quick mini game … look for a good
   built game, customize, improve based on psychology").

   The puzzle engine is adapted from "Calcudoku" in wavde/games (https://github.com/wavde/games), MIT License,
   Copyright (c) 2026 Tejas Wavde — the generator, the cage arithmetic and the solver that proves each puzzle has
   exactly one answer. The licence's notice is kept here as it requires:

     Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated
     documentation files (the "Software"), to deal in the Software without restriction, including without limitation
     the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and
     to permit persons to whom the Software is furnished to do so, subject to the following conditions: The above
     copyright notice and this permission notice shall be included in all copies or substantial portions of the
     Software. THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND.

   What NGG changed, and why (docs/design/APPLICANT-ROOM.md has the sources):
   · A round ENDS. One puzzle, then a calm finish with a fact; no auto-next, no endless mode, no streak, no timer
     (children's-app dark patterns: Radesky et al. 2022; ICO Children's Code std 13).
   · The child chooses the size: 4 × 4 to start, 5 × 5 offered after a win, never raised silently (flow, autonomy).
   · Progress is inside one puzzle only — "cages done 5 of 8" (goal gradient), nothing carried over to chase.
   · A hint is free and asked for; "Check" marks only what is wrong, without penalty (competence, not fear).
   · Every move is a tap or a key: arrows move, 1–n write, Backspace or 0 erases. No drag.
   · The engine lives in one closure: every top-level name in this codebase is global across files.
   ========================================================================== */

const CDK = (function () {
  const OP_SIGN = { "=": "", "+": "+", "-": "−", "*": "×", "/": "÷" };
  const OP_WORD = { "=": "", "+": "add to", "-": "differ by", "*": "multiply to", "/": "divide to" };
  const SIZES = { 4: { maxCage: 3, singles: 2, grade: "basic" }, 5: { maxCage: 3, singles: 1, grade: "deduce" } };
  const bitCount = m => { let c = 0; while (m) { m &= m - 1; c++; } return c; };
  function mulberry32(seed) {
    let a = seed >>> 0;
    return function () { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  }
  function shuffle(arr, rng) { for (let i = arr.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); const t = arr[i]; arr[i] = arr[j]; arr[j] = t; } return arr; }
  function latinSquare(n, rng) {
    const g = new Int8Array(n * n);
    (function fill(i) {
      if (i === n * n) return true;
      const r = Math.floor(i / n), c = i % n;
      for (const d of shuffle(Array.from({ length: n }, (_, k) => k + 1), rng)) {
        let ok = true;
        for (let k = 0; k < c && ok; k++) if (g[r * n + k] === d) ok = false;
        for (let k = 0; k < r && ok; k++) if (g[k * n + c] === d) ok = false;
        if (!ok) continue;
        g[i] = d;
        if (fill(i + 1)) return true;
      }
      g[i] = 0; return false;
    })(0);
    return g;
  }
  function holds(op, target, vals) {
    if (op === "=") return vals[0] === target;
    if (op === "+") return vals.reduce((a, b) => a + b, 0) === target;
    if (op === "*") return vals.reduce((a, b) => a * b, 1) === target;
    const hi = Math.max(vals[0], vals[1]), lo = Math.min(vals[0], vals[1]);
    return op === "-" ? hi - lo === target : hi === lo * target;
  }
  function cageTuples(n, cells, op, target) {
    const out = [], vals = new Array(cells.length);
    const clash = (a, b) => Math.floor(a / n) === Math.floor(b / n) || a % n === b % n;
    (function rec(j) {
      if (j === cells.length) { if (holds(op, target, vals)) out.push(vals.slice()); return; }
      for (let d = 1; d <= n; d++) {
        let ok = true;
        for (let m = 0; m < j && ok; m++) if (vals[m] === d && clash(cells[m], cells[j])) ok = false;
        if (!ok) continue;
        vals[j] = d; rec(j + 1);
      }
    })(0);
    return out;
  }
  function puzzle(n, cages) {
    const units = [];
    for (let r = 0; r < n; r++) units.push(Array.from({ length: n }, (_, c) => r * n + c));
    for (let c = 0; c < n; c++) units.push(Array.from({ length: n }, (_, r) => r * n + c));
    const cageOf = new Int16Array(n * n);
    cages.forEach((g, k) => { for (const i of g.cells) cageOf[i] = k; g.tuples = cageTuples(n, g.cells, g.op, g.target); });
    return { n, cages, units, cageOf, full: ((1 << (n + 1)) - 2) };
  }
  function propagate(P, dom) {
    for (;;) {
      let changed = false;
      for (const g of P.cages) {
        const allowed = new Array(g.cells.length).fill(0); let any = false;
        for (const t of g.tuples) {
          let ok = true;
          for (let j = 0; j < t.length && ok; j++) if (!(dom[g.cells[j]] & (1 << t[j]))) ok = false;
          if (!ok) continue;
          any = true;
          for (let j = 0; j < t.length; j++) allowed[j] |= 1 << t[j];
        }
        if (!any) return false;
        g.cells.forEach((i, j) => { const d = dom[i] & allowed[j]; if (d !== dom[i]) { dom[i] = d; changed = true; } });
      }
      for (const u of P.units) {
        for (const i of u) {
          if (bitCount(dom[i]) !== 1) continue;
          for (const j of u) { if (j === i || !(dom[j] & dom[i])) continue; dom[j] &= ~dom[i]; if (!dom[j]) return false; changed = true; }
        }
        for (let d = 1; d <= P.n; d++) {
          const bit = 1 << d; let where = -1, count = 0;
          for (const i of u) if (dom[i] & bit) { where = i; count++; }
          if (!count) return false;
          if (count === 1 && dom[where] !== bit) { dom[where] = bit; changed = true; }
        }
      }
      if (!changed) return true;
    }
  }
  const fresh = P => new Uint16Array(P.n * P.n).fill(P.full);
  const solved = (P, dom) => { for (let i = 0; i < dom.length; i++) if (bitCount(dom[i]) !== 1) return false; return true; };
  const basicSolve = P => { const dom = fresh(P); return propagate(P, dom) && solved(P, dom); };
  function logicSolve(P) {
    const dom = fresh(P);
    if (!propagate(P, dom)) return false;
    let progress = true;
    while (progress && !solved(P, dom)) {
      progress = false;
      for (let i = 0; i < dom.length; i++) {
        if (bitCount(dom[i]) === 1) continue;
        for (let m = dom[i]; m; m &= m - 1) {
          const bit = m & -m, t = dom.slice(); t[i] = bit;
          if (!propagate(P, t)) { dom[i] &= ~bit; if (!propagate(P, dom)) return false; progress = true; }
        }
      }
    }
    return solved(P, dom);
  }
  function findSolutions(P, limit, budget) {
    const sols = []; let ok = true;
    (function search(dom) {
      if (sols.length >= limit || !ok) return;
      if (--budget < 0) { ok = false; return; }
      if (!propagate(P, dom)) return;
      let best = -1, bestK = 99;
      for (let i = 0; i < dom.length; i++) { const m = dom[i]; if (!(m & (m - 1))) continue; const k = bitCount(m); if (k < bestK) { bestK = k; best = i; if (k === 2) break; } }
      if (best < 0) { sols.push(dom); return; }
      for (let m = dom[best]; m; m &= m - 1) { const t = dom.slice(); t[best] = m & -m; search(t); }
    })(fresh(P));
    return { sols, complete: ok };
  }
  const orth = (n, i) => { const r = Math.floor(i / n), c = i % n, o = []; if (r > 0) o.push(i - n); if (r < n - 1) o.push(i + n); if (c > 0) o.push(i - 1); if (c < n - 1) o.push(i + 1); return o; };
  function partition(n, maxCage, singles, rng) {
    const cageOf = new Int16Array(n * n).fill(-1), cages = [];
    for (const s of shuffle(Array.from({ length: n * n }, (_, i) => i), rng)) {
      if (cageOf[s] >= 0) continue;
      const x = rng(), want = Math.min(maxCage, x < 0.08 ? 1 : x < 0.55 ? 2 : x < 0.85 ? 3 : 4);
      const cells = [s]; cageOf[s] = cages.length;
      while (cells.length < want) {
        const front = [];
        for (const c of cells) for (const y of orth(n, c)) if (cageOf[y] < 0) front.push(y);
        if (!front.length) break;
        const y = front[Math.floor(rng() * front.length)]; cageOf[y] = cages.length; cells.push(y);
      }
      cages.push(cells);
    }
    let ones = cages.filter(c => c.length === 1).length;
    for (let k = 0; k < cages.length && ones > singles; k++) {
      if (cages[k].length !== 1) continue;
      const i = cages[k][0];
      const into = orth(n, i).map(y => cageOf[y]).filter(g => cages[g].length > 1 && cages[g].length <= maxCage).sort((a, b) => cages[a].length - cages[b].length)[0];
      if (into === undefined) continue;
      cages[into].push(i); cageOf[i] = into; cages[k] = []; ones--;
    }
    return cages.filter(c => c.length).map(c => c.sort((a, b) => a - b));
  }
  function chooseOp(vals, rng) {
    if (vals.length === 1) return { op: "=", target: vals[0] };
    if (vals.length === 2) {
      const hi = Math.max(vals[0], vals[1]), lo = Math.min(vals[0], vals[1]), x = rng();
      if (hi % lo === 0 && x < 0.5) return { op: "/", target: hi / lo };
      if (x < 0.75) return { op: "-", target: hi - lo };
      return x < 0.88 ? { op: "+", target: hi + lo } : { op: "*", target: hi * lo };
    }
    return rng() < 0.6 ? { op: "+", target: vals.reduce((a, b) => a + b, 0) } : { op: "*", target: vals.reduce((a, b) => a * b, 1) };
  }
  /* A puzzle with exactly one answer at the size's grade. Bounded: a cheap phone must not spin; after 300 tries the
     grade is relaxed to "has one answer", which every board that reaches it does. */
  function generate(n, seed) {
    const { maxCage, singles, grade } = SIZES[n] || SIZES[4];
    const rng = mulberry32(seed);
    for (let tries = 0; ; tries++) {
      const sol = latinSquare(n, rng);
      const cages = partition(n, maxCage, singles, rng).map(cells => Object.assign({ cells }, chooseOp(cells.map(i => sol[i]), rng)));
      const P = puzzle(n, cages);
      const r = findSolutions(P, 2, 4000);
      if (!r.complete || r.sols.length !== 1) continue;
      P.solution = sol;
      if (tries > 300 || (grade === "basic" ? basicSolve(P) : !basicSolve(P) && logicSolve(P))) return P;
    }
  }
  const cageDone = (P, g, val) => g.cells.every(i => val[i]) && holds(g.op, g.target, g.cells.map(i => val[i]));
  return { generate, cageDone, OP_SIGN, OP_WORD };
})();

/* Small things true about numbers, one after each puzzle — the reward carries the learning, it is not a test. */
const CDK_FACTS = [
  "Every row of your grid adds up to the same total. For 4 × 4 it is 10; for 5 × 5 it is 15.",
  "Multiplying by 9? Your fingers know it: fold down finger 3 and you see 2 and 7, so 9 × 3 = 27.",
  "A number divides by 3 when its digits add up to a number that does: 4 + 5 + 6 = 15, so 456 does.",
  "Ancient Egyptians multiplied by doubling and adding, the same trick a computer uses today.",
  "Zero as a number with its own symbol was worked out in India around the 5th century.",
  "The Ishango bone, found in Central Africa, has tally marks cut more than 20,000 years ago.",
  "Puzzles like this one are Latin squares, studied by the mathematician Leonhard Euler in the 1780s.",
  "Any odd number squared is one more than a multiple of 8: 7 × 7 = 49 = 48 + 1.",
];

function AprCalcudoku() {
  const [game, setGame] = React.useState(() => ({ n: 4, seed: (Date.now() ^ (Math.random() * 1e9)) >>> 0 }));
  const again = size => setGame(g => ({ n: size || g.n, seed: (g.seed * 1103515245 + 12345) >>> 0 }));
  return <CdkBoard key={game.n + ":" + game.seed} n={game.n} seed={game.seed} again={again}/>;
}

/* One puzzle. Keyed on its size and seed, so a new puzzle is a new board and nothing of the last one shows. */
function CdkBoard({ n, seed, again }) {
  const P = React.useMemo(() => CDK.generate(n, seed), [n, seed]);
  const [val, setVal] = React.useState(() => new Array(n * n).fill(0));
  const [sel, setSel] = React.useState(0);
  const [wrong, setWrong] = React.useState([]);
  const [hints, setHints] = React.useState(0);
  const [say, setSay] = React.useState("");
  const gridRef = React.useRef(null);
  const won = val.every((v, i) => v === P.solution[i]);
  const done = P.cages.filter(g => CDK.cageDone(P, g, val)).length;
  const write = (i, d) => {
    if (won) return;
    setVal(v => { const x = v.slice(); x[i] = d; return x; });
    setWrong(w => w.filter(k => k !== i));
  };
  const move = (dr, dc) => setSel(s => { const r = Math.min(n - 1, Math.max(0, Math.floor(s / n) + dr)), c = Math.min(n - 1, Math.max(0, (s % n) + dc)); return r * n + c; });
  React.useEffect(() => { const b = gridRef.current && gridRef.current.querySelector('[data-i="' + sel + '"]'); if (b && gridRef.current.contains(document.activeElement)) b.focus(); }, [sel]);
  const key = e => {
    const k = e.key;
    if (k === "ArrowUp") { move(-1, 0); e.preventDefault(); } else if (k === "ArrowDown") { move(1, 0); e.preventDefault(); }
    else if (k === "ArrowLeft") { move(0, -1); e.preventDefault(); } else if (k === "ArrowRight") { move(0, 1); e.preventDefault(); }
    else if (/^[1-9]$/.test(k) && +k <= n) { write(sel, +k); e.preventDefault(); }
    else if (k === "Backspace" || k === "Delete" || k === "0") { write(sel, 0); e.preventDefault(); }
  };
  const check = () => {
    const w = val.map((v, i) => (v && v !== P.solution[i] ? i : -1)).filter(i => i >= 0);
    setWrong(w);
    setSay(w.length ? w.length + (w.length === 1 ? " square doesn’t fit yet. It’s marked." : " squares don’t fit yet. They’re marked.") : "Everything you’ve written so far fits.");
  };
  const hint = () => {
    const i = val[sel] !== P.solution[sel] ? sel : val.findIndex((v, k) => v !== P.solution[k]);
    if (i < 0) return;
    write(i, P.solution[i]); setSel(i); setHints(h => h + 1);
    setSay("Filled in: " + P.solution[i] + ".");
  };
  const labelAt = {};
  P.cages.forEach(g => { labelAt[g.cells[0]] = g; });
  const edge = (i, j) => j < 0 || j >= n * n || P.cageOf[i] !== P.cageOf[j];
  const fact = CDK_FACTS[seed % CDK_FACTS.length];
  return (
    <UiSection label="Number Cages">
      <UiCard>
        <div className="cdk">
          <div className="cdk-head">
            <div><h2 className="ui-h2">Number Cages</h2>
              <p className="cdk-rule">Use 1 to {n} once in every row and column. The numbers in each outlined cage make its target: <b>6+</b> means they add to 6, <b>2÷</b> means one divided by the other is 2.</p></div>
          </div>
          {won ? (
            <div className="cdk-won" role="status">
              <i className="ph-fill ph-star" aria-hidden="true"/>
              <b>Solved{hints ? "" : ", with no hints"}!</b>
              <p>{fact}</p>
              <div className="cdk-acts">
                {n === 4 ? <UiButton kind="primary" onClick={() => again(5)}>Try a 5 × 5</UiButton> : <UiButton kind="primary" onClick={() => again()}>Another puzzle</UiButton>}
                {n === 5 ? <UiButton onClick={() => again(4)}>Back to 4 × 4</UiButton> : <UiButton onClick={() => again()}>Another 4 × 4</UiButton>}
              </div>
              <p className="cdk-note">That’s a round. Come back to your application whenever you like.</p>
            </div>
          ) : <>
            <UiProgress value={done} max={P.cages.length} text={"Cages done: " + done + " of " + P.cages.length}/>
            <div className="cdk-grid" ref={gridRef} role="grid" aria-label={"Number Cages, " + n + " by " + n} style={{ "--n": n }} onKeyDown={key}>
              {Array.from({ length: n }, (_, r) => <div key={r} role="row" className="cdk-row">
                {Array.from({ length: n }, (_, c) => {
                  const i = r * n + c, g = P.cages[P.cageOf[i]], lab = labelAt[i];
                  const cls = "cdk-cell" + (i === sel ? " is-sel" : "") + (wrong.includes(i) ? " is-wrong" : "") + (CDK.cageDone(P, g, val) ? " is-cage-done" : "")
                    + (edge(i, i - n) ? " b-t" : "") + (edge(i, i + n) ? " b-b" : "") + (c === 0 || edge(i, i - 1) ? " b-l" : "") + (c === n - 1 || edge(i, i + 1) ? " b-r" : "");
                  const said = "Row " + (r + 1) + ", column " + (c + 1) + ". " + (val[i] ? val[i] : "Empty") + ". Cage: " + g.target + (g.op === "=" ? "" : " " + CDK.OP_WORD[g.op]) + (wrong.includes(i) ? ". Doesn’t fit." : "");
                  return <button key={c} type="button" role="gridcell" data-i={i} className={cls} tabIndex={i === sel ? 0 : -1} aria-label={said}
                    onClick={() => setSel(i)}>
                    {lab ? <span className="cdk-cage" aria-hidden="true">{lab.target}{CDK.OP_SIGN[lab.op]}</span> : null}
                    <span className="cdk-v" aria-hidden="true">{val[i] || ""}</span>
                  </button>;
                })}
              </div>)}
            </div>
            <div className="cdk-pad" role="group" aria-label="Write a number">
              {Array.from({ length: n }, (_, k) => <button key={k} type="button" className="cdk-key" onClick={() => write(sel, k + 1)}>{k + 1}</button>)}
              <button type="button" className="cdk-key" onClick={() => write(sel, 0)} aria-label="Erase"><i className="ph ph-backspace" aria-hidden="true"/></button>
            </div>
            <div className="cdk-acts">
              <UiButton onClick={check}>Check</UiButton>
              <UiButton onClick={hint}>Hint</UiButton>
              <UiButton onClick={() => again()}>New puzzle</UiButton>
            </div>
            <p className="ui-sr" aria-live="polite">{say}</p>
            {say ? <p className="cdk-say" aria-hidden="true">{say}</p> : null}
            <p className="cdk-note">Arrow keys move; type 1–{n} to write; Backspace erases.</p>
          </>}
        </div>
      </UiCard>
    </UiSection>
  );
}
