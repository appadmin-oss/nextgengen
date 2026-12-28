/* ngg-pet-motion.js — the companion pet player (plain JS, no dependencies).
 *
 * How it works
 *  - Every pose is a drawn frame (GPT Image), cut out and foot-aligned into
 *    8-frame strips: <species>-a (idle 0-3, celebrate 4-7), -d (dance), -s (standing groove; lion, tortoise).
 *  - Between two poses it plays 4 optical-flow in-betweens from an atlas, eased per animal,
 *    and blends neighbouring in-betweens every rAF tick, so there are no hard cuts.
 *  - Springs add follow-through on top: lean toward the direction of travel, stretch when the body
 *    rises, squash on landings, slow breathing during holds.
 *  - Moves are data (moves.json): [frameKey, holdMs, flag]. Flags: L land, J jump/sparkles,
 *    N music note, C crumbs, Z sleep z.
 *  - Sleepy uses <species>-z: the resting pose with the eyes closed.
 *  - Seasonal outfits (party hat, head tie, scarf, sash) are drawn in code on the pet's head and neck.
 *    anchors.json gives each frame's eye line, eye spacing and crown height; anchors are blended
 *    through in-betweens, and an outfit fades out on frames with no face (a ball, upside down).
 *
 * Repo fit: this file is plain JS like photos.js / outbox.js. It defines ONE global, NGGPetMotion.
 * Add it to build.js ORDER and the index.html script list together (see CLAUDE.md §1).
 *
 * Usage (add alwaysRun: true only inside a design canvas or preview frame)
 *   const pm = NGGPetMotion.create(canvasEl, {
 *     species: 'pangolin', base: '/assets/pets/',          // folder holding frames/ and inbetweens/
 *     data: { moves, tweens, cxy, anchors },                // the JSON files in assets/pets/data/
 *   });
 *   pm.play('celebrate');     // idle | notice | nod | happy | eat | sleepy | celebrate | dance | groove
 *   pm.react('streak');       // lesson | mission | streak | stage  (smart choice, never the same big move twice)
 *   pm.setSpecies('lion');
 *   pm.setOutfit('christmas');  // independence | christmas | eid | childrens | null
 *   pm.greet('christmas');      // outfit on, a dance, and a 'greet' event carrying { text, lang }
 *   NGGPetMotion.seasonFor(new Date(), { eid: ['2027-03-10', '2027-05-17'] })  // which season is on today
 *   pm.destroy();
 */
(function () {
  'use strict';
  if (window.NGGPetMotion) return;

  var FW = 380, FH = 360;                       // frame cell size in every strip and atlas
  var TT = { pangolin: 150, tortoise: 300, hornbill: 95, lion: 140 };   // in-between time, ms
  function eio(x) { return x < .5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2; }
  function eoq(x) { return 1 - Math.pow(1 - x, 4); }
  function eic(x) { return x < .5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; }
  var EASE = { pangolin: eio, tortoise: eic, hornbill: eoq, lion: eio };   // tortoise slow in/out, hornbill snaps
  var WINS = { lesson: 'nod', mission: 'happy', streak: 'celebrate', stage: 'groove' };
  /* Seasons: the outfit, the greeting and its language. Eid moves every year, so its dates come from staff
     (opts.eid / seasonFor's second argument), never from this file. Each season lasts a week. */
  var SEASONS = {
    independence: { outfit: 'sash',     text: 'Happy Independence Day, Naija!', lang: 'en',  from: '10-01', days: 7 },
    christmas:    { outfit: 'scarf',    text: 'Ẹ kú ọdún! Merry Christmas!',     lang: 'yo',  from: '12-20', days: 13 },
    eid:          { outfit: 'headtie',  text: 'Barka da Sallah! Eid Mubarak!',   lang: 'ha',  days: 7 },
    childrens:    { outfit: 'partyhat', text: 'Happy Children’s Day!',           lang: 'en',  from: '05-27', days: 7 }
  };
  // The reward accessories a chest can give (domain/rewards.php RW_ITEMS); the crown comes with the rank of Genius.
  var WEAR = { cap: 1, shades: 1, headphones: 1, flower: 1, bowtie: 1, crown: 1 };
  // Where the chin sits below the eye line, in eye spacings, per animal.
  var CHIN = { pangolin: 0.78, tortoise: 0.62, hornbill: 1.0, lion: 0.9 };
  // Independence sash length in eye spacings. The tortoise stands on four legs most of the time, so it wears a rosette and ribbon instead.
  var SASH = { pangolin: 2.1, tortoise: 0, hornbill: 1.8, lion: 2.1 };
  function seasonFor(d, cfg) {
    d = d || new Date(); cfg = cfg || {};
    function within(start, days) { var s = new Date(start + 'T00:00:00'); return d >= s && d < new Date(s.getTime() + days * 864e5); }
    for (var k in SEASONS) {
      var S = SEASONS[k];
      if (k === 'eid') { if ((cfg.eid || []).some(function (x) { return within(x, S.days); })) return k; continue; }
      var y = d.getFullYear();
      if (within(y + '-' + S.from, S.days) || within((y - 1) + '-' + S.from, S.days)) return k;
    }
    return null;
  }

  function Spring(k, d) { this.x = 0; this.v = 0; this.k = k; this.d = d; this.t = 0; }
  Spring.prototype.step = function (dt) { var f = -this.k * (this.x - this.t) - this.d * this.v; this.v += f * dt; this.x += this.v * dt; return this.x; };

  function create(canvas, opts) {
    var data = opts.data, M = data.moves, TM = data.tweens.map, TN = data.tweens.n, TC = data.tweens.cols, CXY = data.cxy, AN = data.anchors || {};
    var base = (opts.base || '/assets/pets/').replace(/\/?$/, '/');
    var rm = opts.reducedMotion != null ? !!opts.reducedMotion
      : !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches);
    var S = { pet: null, img: {}, state: 'idle', seq: null, i: 0, tf: 0, cur: null, shown: null, from: null, tt: 0, td: 0, lastBig: '', parts: [], outfit: null, oa: 0 };
    var sq = new Spring(520, 18), rot = new Spring(140, 9), lift = new Spring(260, 16);
    var raf = 0, last = 0, visible = true, alive = true, listeners = [];

    function load(p) {
      var used = {};                                                       // only the strips this species' moves use
      Object.keys(M[p]).forEach(function (st) { if (st === 'base') return; JSON.stringify(M[p][st]).replace(/"([adsz])\d"/g, function (_, k) { used[k] = 1; }); });
      Object.keys(used).forEach(function (k) {
        var key = p + k; if (S.img[key] !== undefined) return;
        var im = new Image(); im.onerror = function () { S.img[key] = null; }; im.onload = function () { last = 0; schedule(); };
        im.src = opts.frameUrl ? opts.frameUrl(p, k) : base + 'frames/' + p + '-' + k + '.webp'; S.img[key] = im;
      });
      if (S.img[p + 'tw'] === undefined) { var t = new Image(); t.src = opts.atlasUrl ? opts.atlasUrl(p) : base + 'inbetweens/' + p + '.webp'; S.img[p + 'tw'] = t; }
    }
    function idleSeq() {
      var I = M[S.pet].idle, b = I[Math.floor(Math.random() * I.length)];
      var hold = S.pet === 'tortoise' ? 2600 : S.pet === 'hornbill' ? 1300 : 1700;
      return [[M[S.pet].base, hold + Math.random() * hold]].concat(b);
    }
    function emit(name, detail) { listeners.forEach(function (l) { l(name, detail); }); }

    function play(st, auto) {
      if (!M[S.pet][st]) st = 'idle';
      if (auto && (st === 'celebrate' || st === 'groove')) {               // smart: never the same big move twice
        if (S.lastBig === st) st = st === 'celebrate' ? 'groove' : 'celebrate';
        S.lastBig = st;
      }
      S.state = st; S.cur = S.shown || S.cur;
      S.seq = st === 'idle' ? idleSeq() : M[S.pet][st].slice(); S.i = 0; S.tf = 0;
      enter(); emit('state', st);
    }
    function geo() { return { W: canvas.clientWidth, H: canvas.clientHeight }; }
    function enter() {
      var f = S.seq[S.i], fl = f[2], g = geo(), FX = g.W / 2, FY = g.H - 46, k = g.H / 420;
      if (fl === 'L') { sq.v -= 4.2; puff(FX, FY, 7, 'dust'); }
      if (fl === 'J') puff(FX, FY - 220 * k, 14, 'spark');
      if (fl === 'N') puff(FX + (Math.random() < .5 ? -1 : 1) * 120 * k, FY - 230 * k, 1, 'note');
      if (fl === 'C') puff(FX + 50 * k, FY - 130 * k, 5, 'crumb');
      if (fl === 'Z') puff(FX + 90 * k, FY - 240 * k, 1, 'z');
      var to = f[0], from = S.cur || to;
      if (to !== from) {
        var A = CXY[S.pet][from], B = CXY[S.pet][to];
        if (A && B) {                                                      // follow-through
          rot.v += Math.max(-1.2, Math.min(1.2, (B[0] - A[0]) * 0.012));
          var dy = B[1] - A[1];
          if (dy < -25) { sq.v += 0.9; lift.v -= 60; } else if (dy > 25) { sq.v -= 0.7; }
        }
        S.from = from; S.tt = 0; S.td = Math.min(TT[S.pet], f[1] * 0.65);
      } else S.td = 0;
      S.cur = to;
    }
    function puff(x, y, n, kind) {
      for (var i = 0; i < n; i++) {
        var a = kind === 'dust' ? Math.PI + (i / Math.max(1, n - 1)) * Math.PI : Math.random() * Math.PI * 2, sp = kind === 'spark' ? 170 : 60;
        var still = kind === 'note' || kind === 'z';
        S.parts.push({ x: x, y: y, vx: still ? 0 : Math.cos(a) * sp * (0.6 + Math.random() * 0.6),
          vy: still ? 0 : (kind === 'dust' ? -20 : Math.sin(a) * sp) - (kind === 'crumb' ? 60 : 0),
          life: 0, max: still ? 1.8 : (kind === 'spark' ? 0.9 : 0.6), k: kind, r: kind === 'dust' ? 7 + Math.random() * 5 : 3 + Math.random() * 3 });
      }
    }
    function ready(im) { return im && im.complete && im.naturalWidth; }
    function frame(nowMs) {
      raf = 0; if (!alive) return;
      var now = nowMs / 1000, dt = last ? Math.min(0.05, now - last) : 0.016; last = now;
      var ctx = canvas.getContext('2d'), DPR = window.devicePixelRatio || 1, CW = canvas.clientWidth, CH = canvas.clientHeight;
      if (canvas.width !== Math.round(CW * DPR) || canvas.height !== Math.round(CH * DPR)) { canvas.width = Math.round(CW * DPR); canvas.height = Math.round(CH * DPR); }
      ctx.setTransform(DPR, 0, 0, DPR, 0, 0); ctx.clearRect(0, 0, CW, CH);
      var key;
      if (rm) key = M[S.pet].base;
      else {
        S.tf += dt * 1000;
        if (S.tf >= S.seq[S.i][1]) { S.tf = 0; S.i++; if (S.i >= S.seq.length) { emit('done', S.state); play('idle'); } else enter(); }
        key = S.seq[S.i][0];
      }
      var s = rm ? 0 : sq.step(dt), sy = 1 + s, sx = 1 / Math.sqrt(sy);                       // volume-preserving squash
      var rr = rm ? 0 : rot.step(dt) * 0.06, ly = rm ? 0 : lift.step(dt);
      var br = rm ? 0 : Math.sin(now * 2 * Math.PI / (S.pet === 'tortoise' ? 4.2 : 3.1)) * 0.008;    // breathing
      S.hz = S.hz || 0.98; S.hz += (((S.outfit === 'partyhat' || S.outfit === 'headtie') ? 0.82 : 0.98) - S.hz) * Math.min(1, dt * 6);   // headroom for hats
      var DH = Math.min(430, CH * S.hz), DW = DH * FW / FH, FX = CW / 2, FY = CH - 46 + DH * 12 / FH;
      function src(k) { return [S.img[S.pet + k[0]], (+k.slice(1)) * FW, 0]; }
      function draw(sp, a) { if (!ready(sp[0]) || a <= 0.003) return; ctx.globalAlpha = a; ctx.drawImage(sp[0], sp[1], sp[2], FW, FH, -DW / 2, -DH, DW, DH); ctx.globalAlpha = 1; }
      ctx.save(); ctx.translate(FX, FY + ly); ctx.rotate(rr); ctx.scale(sx * (1 - br * 0.5), sy * (1 + br));
      if (!rm && S.td > 0 && S.tt < S.td && S.from) {
        S.tt += dt * 1000;
        var e = EASE[S.pet](Math.min(1, S.tt / S.td)), m = TM[S.pet][S.from + '>' + key], at = S.img[S.pet + 'tw'];
        if (m != null && ready(at)) {
          var pos = e * (TN + 1), i0 = Math.floor(pos), fr = pos - i0;
          var tsp = function (i) { if (i <= 0) return src(S.from); if (i >= TN + 1) return src(key); var n = m + i - 1; return [at, (n % TC) * FW, Math.floor(n / TC) * FH]; };
          draw(tsp(i0), 1); draw(tsp(i0 + 1), fr);
        } else { draw(src(S.from), 1 - e); draw(src(key), e); }             // no in-between for this pair: eased crossfade
      } else draw(src(key), 1);
      if (S.outfit) {
        var A0 = AN[S.pet] || {}, an = A0[key] || null, mix = 1;
        if (!rm && S.td > 0 && S.tt < S.td && S.from) {
          var e2 = EASE[S.pet](Math.min(1, S.tt / S.td)), fa = A0[S.from];
          if (fa && an) an = lerpA(fa, an, e2); else if (fa && !an) { an = fa; mix = 1 - e2; } else if (an && !fa) mix = e2;
        }
        S.oa += ((an ? mix : 0) - S.oa) * Math.min(1, dt * 14);
        if (an) S.lastA = an;
        if (S.oa > 0.02 && S.lastA) { ctx.save(); ctx.globalAlpha = S.oa; ctx.translate(-DW / 2, -DH); ctx.scale(DW / FW, DH / FH); drawOutfit(ctx, S.outfit, S.lastA, CHIN[S.pet] || 0.8, SASH[S.pet]); ctx.restore(); }
      }
      ctx.restore(); S.shown = key;
      for (var j = S.parts.length - 1; j >= 0; j--) {
        var q = S.parts[j]; q.life += dt; if (q.life > q.max) { S.parts.splice(j, 1); continue; }
        var lf = q.life / q.max; q.x += q.vx * dt; q.y += q.vy * dt;
        if (q.k === 'crumb' || q.k === 'spark') q.vy += 260 * dt; if (q.k === 'dust') { q.vx *= 0.92; q.vy *= 0.9; }
        ctx.globalAlpha = 1 - lf;
        if (q.k === 'dust') { ctx.fillStyle = 'rgba(180,170,150,.55)'; ctx.beginPath(); ctx.arc(q.x, q.y, q.r * (1 + lf), 0, 7); ctx.fill(); }
        if (q.k === 'crumb') { ctx.fillStyle = '#c98a3a'; ctx.fillRect(q.x, q.y, 3, 3); }
        if (q.k === 'spark') { ctx.fillStyle = ['#f5b026', '#e2462f', '#2f5bd8', '#1e8a4c'][j % 4]; ctx.save(); ctx.translate(q.x, q.y); ctx.rotate(q.life * 6); ctx.fillRect(-q.r, -1.2, q.r * 2, 2.4); ctx.fillRect(-1.2, -q.r, 2.4, q.r * 2); ctx.restore(); }
        if (q.k === 'note') { ctx.fillStyle = ['#2f5bd8', '#f5b026', '#e2462f'][j % 3]; ctx.font = '600 ' + (18 + lf * 6) + 'px Epilogue, sans-serif'; ctx.fillText(j % 2 ? '♪' : '♫', q.x + Math.sin(lf * 6) * 8, q.y - lf * 70); }
        if (q.k === 'z') { ctx.fillStyle = '#1d2a5c'; ctx.font = '600 ' + (14 + lf * 10) + 'px Epilogue, sans-serif'; ctx.fillText('z', q.x + lf * 16, q.y - lf * 50); }
        ctx.globalAlpha = 1;
      }
      schedule();
    }
    function lerpA(a, b, t) { return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, u: a.u + (b.u - a.u) * t, a: a.a + (b.a - a.a) * t, top: a.top + (b.top - a.top) * t }; }
    function schedule() {
      // opts.alwaysRun: for embeds whose host hides the page from IntersectionObserver / visibilitychange
      // (a design canvas, a preview frame). Products leave it off so the pet sleeps off screen.
      if (!raf && alive && (opts.alwaysRun || (visible && !document.hidden))) raf = requestAnimationFrame(frame);
    }

    // Only animate while on screen and the tab is visible (battery, low-end Android phones).
    var io = 'IntersectionObserver' in window ? new IntersectionObserver(function (es) { visible = es[0].isIntersecting; if (visible) { last = 0; schedule(); } }) : null;
    if (io) io.observe(canvas);
    function onVis() { last = 0; schedule(); }
    document.addEventListener('visibilitychange', onVis);

    function setSpecies(p) { if (!M[p]) throw new Error('unknown species ' + p); S.pet = p; S.cur = S.shown = null; load(p); play('idle'); }
    setSpecies(opts.species || 'pangolin'); schedule();

    return {
      play: function (st) { play(st); schedule(); },
      react: function (kind) { play(WINS[kind] || 'happy', true); schedule(); },
      setSpecies: function (p) { setSpecies(p); schedule(); },
      setReducedMotion: function (v) { rm = !!v; schedule(); },
      /* A season's outfit, or one of the reward accessories (domain/rewards.php RW_ITEMS) the child chose to wear. */
      setOutfit: function (season) { var S2 = SEASONS[season]; S.outfit = S2 ? S2.outfit : (WEAR[season] ? season : null); schedule(); },
      greet: function (season) { var S2 = SEASONS[season]; if (!S2) return; S.outfit = S2.outfit; S.lastBig = ''; play(M[S.pet].groove ? 'groove' : 'dance'); emit('greet', { season: season, text: S2.text, lang: S2.lang }); schedule(); },
      on: function (fn) { listeners.push(fn); },
      get state() { return S.state; },
      destroy: function () { alive = false; if (raf) cancelAnimationFrame(raf); if (io) io.disconnect(); document.removeEventListener('visibilitychange', onVis); }
    };
  }

  /* ── Outfits, drawn in frame pixels around the eye line. Local axes: x along the eyes, y down the face;
        u = eye spacing, top = eye line to crown, chin = eye line to chin (u units). ── */
  function drawOutfit(c, kind, A, chin, sash) {
    var u = A.u, top = A.top;
    c.save(); c.translate(A.x, A.y); c.rotate(A.a); c.lineJoin = 'round'; c.lineCap = 'round';
    var ink = 'rgba(20,24,52,.55)';
    if (kind === 'partyhat') {                       // Children's Day
      c.translate(0, -top + 0.16 * u); c.rotate(-0.22);
      var w = 1.0 * u, h = 1.28 * u;
      c.beginPath(); c.moveTo(-w / 2, 0); c.lineTo(0, -h); c.lineTo(w / 2, 0); c.closePath();
      c.fillStyle = '#2f5bd8'; c.fill(); c.save(); c.clip();
      for (var i = -3; i < 6; i++) { c.fillStyle = i % 2 ? '#f5b026' : '#ff5a3c'; c.beginPath(); c.moveTo(-w, -i * h / 4); c.lineTo(w, -i * h / 4 - h / 3); c.lineTo(w, -i * h / 4 - h / 3 + h / 9); c.lineTo(-w, -i * h / 4 + h / 9); c.closePath(); c.fill(); }
      c.restore(); c.lineWidth = 2.2; c.strokeStyle = ink; c.beginPath(); c.moveTo(-w / 2, 0); c.lineTo(0, -h); c.lineTo(w / 2, 0); c.stroke();
      c.fillStyle = '#fff'; c.beginPath(); c.arc(0, -h, 0.12 * u, 0, 7); c.fill(); c.stroke();
      c.fillStyle = '#f5b026'; c.beginPath(); c.ellipse(0, 0, w / 2 + 2, 0.07 * u, 0, 0, 7); c.fill(); c.stroke();
    } else if (kind === 'headtie') {                 // Eid / Sallah: a green and gold gele, pleated fan over a wrapped band
      c.translate(0, -top + 0.34 * u);
      var gold = '#e8b21e';
      c.lineWidth = 2; c.strokeStyle = gold;
      var petals = [[-0.62, 0.86, '#0f6b40'], [-0.32, 1.02, '#18925a'], [0.0, 1.1, '#0f6b40'], [0.32, 1.0, '#18925a'], [0.6, 0.84, '#0f6b40']];
      petals.forEach(function (q) {
        var ang = q[0], len = q[1] * u, wd = 0.34 * u;
        c.save(); c.rotate(ang * 0.75); c.beginPath(); c.moveTo(-wd * 0.35, 0); c.bezierCurveTo(-wd, -len * 0.45, -wd * 0.7, -len, 0, -len); c.bezierCurveTo(wd * 0.7, -len, wd, -len * 0.45, wd * 0.35, 0); c.closePath();
        c.fillStyle = q[2]; c.fill(); c.stroke();
        c.strokeStyle = 'rgba(232,178,30,.75)'; c.lineWidth = 1.4; c.beginPath(); c.moveTo(0, -0.08 * u); c.lineTo(0, -len * 0.85); c.stroke(); c.lineWidth = 2; c.strokeStyle = gold; c.restore();
      });
      c.beginPath(); c.ellipse(0, 0.02 * u, 0.74 * u, 0.2 * u, 0, 0, 7); c.fillStyle = '#127a4a'; c.fill(); c.stroke();
      c.beginPath(); c.ellipse(0, 0.02 * u, 0.74 * u, 0.2 * u, 0, 0.15, Math.PI - 0.15); c.strokeStyle = gold; c.lineWidth = 3; c.stroke();
    } else if (kind === 'scarf') {                   // Christmas
      var y = chin * u, SW = 1.5 * u, SH = 0.32 * u;
      c.strokeStyle = ink; c.lineWidth = 2.2;
      function stripes(x0, y0, w, h) { c.save(); c.beginPath(); c.roundRect ? c.roundRect(x0, y0, w, h, h / 2) : c.rect(x0, y0, w, h); c.fillStyle = '#c62828'; c.fill(); c.clip(); c.fillStyle = 'rgba(255,255,255,.95)'; for (var k = -6; k < 12; k++) c.fillRect(x0 + k * 0.22 * u, y0, 0.07 * u, h); c.restore(); c.beginPath(); c.roundRect ? c.roundRect(x0, y0, w, h, h / 2) : c.rect(x0, y0, w, h); c.stroke(); }
      c.save(); c.translate(0.32 * u, y + 0.12 * u); c.rotate(0.18); stripes(-0.13 * u, 0, 0.27 * u, 0.85 * u);
      c.strokeStyle = '#c62828'; c.lineWidth = 2; for (var f = 0; f < 4; f++) { c.beginPath(); c.moveTo(-0.1 * u + f * 0.065 * u, 0.85 * u); c.lineTo(-0.1 * u + f * 0.065 * u, 0.95 * u); c.stroke(); } c.restore();
      stripes(-SW / 2, y - SH / 2, SW, SH);
    } else if (kind === 'sash') {                    // Independence Day: green-white-green
      var y2 = chin * u + 0.05 * u, L = (sash || 0) * u, B = 0.34 * u, ink2 = ink;
      function band(x, y, len, rot) { c.save(); c.translate(x, y); c.rotate(rot); c.fillStyle = '#008751'; c.fillRect(0, -B / 2, len, B); c.fillStyle = '#fff'; c.fillRect(0, -B / 6, len, B / 3); c.strokeStyle = ink2; c.lineWidth = 2; c.strokeRect(0, -B / 2, len, B); c.restore(); }
      var rx = L > 0 ? -0.52 * u : 0, ry = L > 0 ? y2 + 0.12 * u : y2;
      if (L > 0) band(-0.7 * u, y2, L, 0.9);
      else { band(rx - 0.06 * u, ry + 0.1 * u, 0.55 * u, 1.95); band(rx + 0.06 * u, ry + 0.1 * u, 0.55 * u, 1.2); }   // ribbon tails under the rosette
      c.save(); c.translate(rx, ry);
      for (var r = 0; r < 10; r++) { c.fillStyle = r % 2 ? '#fff' : '#008751'; c.beginPath(); c.moveTo(0, 0); c.arc(0, 0, 0.2 * u, r * Math.PI / 5, (r + 1) * Math.PI / 5); c.closePath(); c.fill(); }
      c.fillStyle = '#f5b026'; c.beginPath(); c.arc(0, 0, 0.08 * u, 0, 7); c.fill(); c.strokeStyle = ink; c.lineWidth = 2; c.beginPath(); c.arc(0, 0, 0.2 * u, 0, 7); c.stroke(); c.restore();
    } else if (kind === 'shades') {                  // reward: sunglasses on the eye line
      var lw = 0.66 * u, lh = 0.44 * u;
      c.strokeStyle = '#111827'; c.lineWidth = 2.4;
      [-0.5, 0.5].forEach(function (sx) {
        c.beginPath(); c.roundRect ? c.roundRect(sx * u - lw / 2, -lh / 2, lw, lh, lh / 2.4) : c.rect(sx * u - lw / 2, -lh / 2, lw, lh);
        c.fillStyle = '#1f2937'; c.fill(); c.stroke();
        c.fillStyle = 'rgba(255,255,255,.35)'; c.beginPath(); c.ellipse(sx * u - lw * 0.18, -lh * 0.12, lw * 0.16, lh * 0.12, -0.4, 0, 7); c.fill();
      });
      c.beginPath(); c.moveTo(-0.5 * u + lw / 2, -lh * 0.1); c.quadraticCurveTo(0, -lh * 0.45, 0.5 * u - lw / 2, -lh * 0.1); c.stroke();
    } else if (kind === 'cap') {                     // reward: a graduation cap at the crown, tassel to the side
      c.translate(0, -top + 0.12 * u);
      c.strokeStyle = ink; c.lineWidth = 2.2;
      c.beginPath(); c.moveTo(-0.5 * u, 0.02 * u); c.lineTo(-0.46 * u, 0.3 * u); c.quadraticCurveTo(0, 0.42 * u, 0.46 * u, 0.3 * u); c.lineTo(0.5 * u, 0.02 * u); c.closePath();
      c.fillStyle = '#1e2a5a'; c.fill(); c.stroke();
      c.beginPath(); c.moveTo(-1.0 * u, 0); c.lineTo(0, -0.34 * u); c.lineTo(1.0 * u, 0); c.lineTo(0, 0.3 * u); c.closePath();
      c.fillStyle = '#26356f'; c.fill(); c.stroke();
      c.strokeStyle = '#f5b026'; c.lineWidth = 2.6;
      c.beginPath(); c.moveTo(0, -0.02 * u); c.lineTo(0.62 * u, 0.06 * u); c.lineTo(0.66 * u, 0.5 * u); c.stroke();
      c.fillStyle = '#f5b026'; c.beginPath(); c.ellipse(0.66 * u, 0.58 * u, 0.08 * u, 0.13 * u, 0, 0, 7); c.fill();
      c.beginPath(); c.arc(0, -0.02 * u, 0.06 * u, 0, 7); c.fill();
    } else if (kind === 'headphones') {              // reward: headphones, band over the crown
      c.strokeStyle = ink; c.lineWidth = 2.2;
      c.save(); c.lineWidth = 0.16 * u; c.strokeStyle = '#0f766e';
      c.beginPath(); c.ellipse(0, -0.1 * u, 1.02 * u, top * 0.98, 0, Math.PI * 1.08, Math.PI * 1.92); c.stroke(); c.restore();
      [-1, 1].forEach(function (sx) {
        c.beginPath(); c.roundRect ? c.roundRect(sx * 1.02 * u - 0.19 * u, -0.22 * u, 0.38 * u, 0.62 * u, 0.16 * u) : c.rect(sx * 1.02 * u - 0.19 * u, -0.22 * u, 0.38 * u, 0.62 * u);
        c.fillStyle = '#14b8a6'; c.fill(); c.stroke();
        c.fillStyle = '#f5b026'; c.beginPath(); c.arc(sx * 1.02 * u, 0.09 * u, 0.07 * u, 0, 7); c.fill();
      });
    } else if (kind === 'flower') {                  // reward: a hibiscus behind the ear
      c.translate(0.82 * u, -top + 0.32 * u);
      c.strokeStyle = 'rgba(120,10,30,.6)'; c.lineWidth = 1.6;
      for (var pi = 0; pi < 5; pi++) {
        c.save(); c.rotate(pi * Math.PI * 2 / 5);
        c.beginPath(); c.ellipse(0, -0.24 * u, 0.17 * u, 0.26 * u, 0, 0, 7); c.fillStyle = pi % 2 ? '#f43f5e' : '#e11d48'; c.fill(); c.stroke(); c.restore();
      }
      c.fillStyle = '#7f1d1d'; c.beginPath(); c.arc(0, 0, 0.1 * u, 0, 7); c.fill();
      c.strokeStyle = '#facc15'; c.lineWidth = 2; c.beginPath(); c.moveTo(0, 0); c.lineTo(0.18 * u, -0.22 * u); c.stroke();
      c.fillStyle = '#facc15'; c.beginPath(); c.arc(0.19 * u, -0.24 * u, 0.05 * u, 0, 7); c.fill();
    } else if (kind === 'bowtie') {                  // reward: a bow tie under the chin
      c.translate(0, chin * u + 0.1 * u);
      c.strokeStyle = ink; c.lineWidth = 2;
      [-1, 1].forEach(function (sx) {
        c.beginPath(); c.moveTo(0, 0); c.lineTo(sx * 0.46 * u, -0.22 * u); c.lineTo(sx * 0.46 * u, 0.22 * u); c.closePath();
        c.fillStyle = '#f5b026'; c.fill(); c.stroke();
        c.fillStyle = '#1e2a5a'; c.beginPath(); c.arc(sx * 0.3 * u, 0, 0.05 * u, 0, 7); c.fill();
      });
      c.beginPath(); c.ellipse(0, 0, 0.1 * u, 0.13 * u, 0, 0, 7); c.fillStyle = '#d97706'; c.fill(); c.stroke();
    } else if (kind === 'crown') {                   // the rank of Genius: a gold crown at the crown
      c.translate(0, -top + 0.18 * u);
      var cw = 0.82 * u, ch = 0.62 * u;
      c.strokeStyle = 'rgba(120,80,0,.8)'; c.lineWidth = 2.2;
      c.beginPath(); c.moveTo(-cw, 0); c.lineTo(-cw, -ch * 0.55); c.lineTo(-cw * 0.5, -ch * 0.2); c.lineTo(0, -ch); c.lineTo(cw * 0.5, -ch * 0.2); c.lineTo(cw, -ch * 0.55); c.lineTo(cw, 0); c.closePath();
      c.fillStyle = '#f5b026'; c.fill(); c.stroke();
      c.fillStyle = '#fde68a'; c.fillRect(-cw, -0.14 * u, cw * 2, 0.12 * u);
      [[-cw, -ch * 0.55, '#e11d48'], [0, -ch, '#2563eb'], [cw, -ch * 0.55, '#16a34a']].forEach(function (g) { c.fillStyle = g[2]; c.beginPath(); c.arc(g[0], g[1], 0.09 * u, 0, 7); c.fill(); c.stroke(); });
    }
    c.restore();
  }

  window.NGGPetMotion = { create: create, WINS: WINS, SEASONS: SEASONS, seasonFor: seasonFor };
})();
