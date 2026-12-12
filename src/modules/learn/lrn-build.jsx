/* ============================================================================
   BUILD IT — the NGG project or workshop that is part of a Coding lesson
   ===========================================================================

   Owner: the NGG owner. Version date: 12 Dec 2026.

   Every NGG build — the 7 projects (lrn-project.jsx) and the 23 workshops
   (lrn-workshop.jsx) — belongs to the Coding lesson it fits, as that lesson's
   "Build it" section (owner, 12 Dec 2026: "These should be inside with
   lessons"). Which lesson holds which is tools/lesson-builds.json; the seed
   carries it as the lesson's `build: {kind, slug}` (tools/fcc-practice.js), and
   the server hands it out with the lesson and in the member's lesson list
   (domain/learn-engine.php le_build_of).

     /learn/lesson/<unitId>/build      the build, opened where they left off
     /learn/lesson/<unitId>/build/<n>  step or mission n of it

   The lesson page shows the build as a card (LpBuildCard): on its last screen,
   and as a link under the lesson's title the whole way through. The old
   addresses — /learn/workshops, /learn/workshop/<slug>, /learn/project/<slug> —
   still work: they move to the lesson that holds the build (LearnBuildMoved).

   How to move a build to another lesson: change tools/lesson-builds.json, run
   `node tools/fcc-practice.js`, and the server re-seeds the lesson on boot.
   ========================================================================== */

function lbHref(unitId, n) { return "/learn/lesson/" + encodeURIComponent(unitId) + "/build" + (n ? "/" + n : ""); }
function lbNav(unitId) {
  return { href: n => lbHref(unitId, n), back: "/learn/lesson/" + encodeURIComponent(unitId), backLabel: "Back to the lesson" };
}

/* A build's name, skill and icon. Workshops know theirs (lrn-workshop.jsx WS_INFO); a project's come from the
   shipped project index (cached by wsFetchJson). */
function useLbInfo(build) {
  const pj = !!build && build.kind === "project";
  const [ix, setIx] = React.useState(null);
  React.useEffect(() => {
    if (!pj) return undefined;
    let off = false;
    wsFetchJson("/assets/projects/index.json").then(r => { if (!off) setIx(r.projects || []); }).catch(() => { if (!off) setIx([]); });
    return () => { off = true; };
  }, [pj]);
  if (!build) return null;
  if (!pj) return Object.assign({ kind: "workshop" }, wsInfo(build.slug));
  const p = (ix || []).find(x => x.slug === build.slug);
  return { kind: "project", name: p ? p.title : ix ? build.slug.replace(/-/g, " ") : "", skill: p ? p.skill : "", icon: (p && p.icon) || "ph-lightbulb" };
}

/* How far they are: their own row from member.learn.workshops / member.learn.projects. undefined while it loads. */
function useLbMine(build) {
  const [s, setS] = React.useState(undefined);
  const kind = build ? build.kind : "", slug = build ? build.slug : "";
  React.useEffect(() => {
    if (!kind) return undefined;
    let off = false;
    setS(undefined);
    const p = kind === "project" ? NGGApi.member.projects().then(r => r.projects || []) : NGGApi.member.workshops().then(r => r.workshops || []);
    p.then(list => { if (!off) setS(list.find(x => x.slug === slug) || null); }).catch(() => { if (!off) setS(null); });
    return () => { off = true; };
  }, [kind, slug]);
  return s;
}

/* The lesson's "Build it" section. `slim` is the one-line link under the lesson's title. */
function LpBuildCard({ unitId, build, slim }) {
  const info = useLbInfo(build);
  const s = useLbMine(slim ? null : build);
  if (!build || !info) return null;
  const pj = build.kind === "project";
  if (slim) return (
    <a className="lp-build-chip" {...wsLink(lbHref(unitId))}>
      <i className={"ph " + info.icon} aria-hidden="true"/><span>Build it: <b>{info.name || "…"}</b></span><i className="ph ph-arrow-right" aria-hidden="true"/>
    </a>);
  const total = s ? (pj ? s.missions : s.steps) : 0, done = s ? s.passed : 0, built = total > 0 && done >= total;
  const go = built ? "Look at it again" : done || (s && s.at)
    ? (pj ? "Carry on with mission " + Math.min(total, done + 1) : "Carry on at step " + Math.min(total, s.at || 1)) : "Start building";
  return (
    <section className={"lp-build" + (built ? " is-built" : "")} aria-labelledby="lp-build-h">
      <span className="ws-ico is-big" aria-hidden="true"><i className={"ph " + (built ? "ph-check-fat" : info.icon)}/></span>
      <div className="lp-build-t">
        <p className="lp-build-k">Build it · {pj ? "a project with many right answers" : "a workshop, step by step"}</p>
        <h3 id="lp-build-h" className="lp-build-h">{info.name || "…"}</h3>
        <p className="lp-build-p">{pj
          ? "A real problem you solve your own way. The checks only stop you when your work breaks a principle, and they tell you why. Then you explain your choices."
          : "Build it one small change at a time, with your page beside your code. Every step checks your work, and your place is saved."}</p>
        {s && total > 0 && <>
          <span className="ws-bar" aria-hidden="true"><span style={{ width: Math.round(done * 100 / total) + "%" }}/></span>
          <small className="lp-build-n">{built ? "Built — all " + total + " " + (pj ? "missions" : "steps") + " done" : done + " of " + total + " " + (pj ? "missions" : "steps") + " done"}</small>
        </>}
      </div>
      <a className="lp-btn lp-build-go" {...wsLink(lbHref(unitId))}>{go} <i className="ph ph-arrow-right" aria-hidden="true"/></a>
    </section>);
}

/* /learn/lesson/<unitId>/build[/<n>]: the lesson's build, in the lesson's frame. */
function LearnLessonBuild({ unitId, n }) {
  const [d, setD] = React.useState(null);
  const [err, setErr] = React.useState("");
  const load = React.useCallback(() => {
    setErr(""); setD(null);
    return NGGApi.member.curriculumUnit(unitId).then(setD).catch(e => setErr(e.code || e.message || "failed"));
  }, [unitId]);
  React.useEffect(() => { load(); }, [load]);
  const nav = React.useMemo(() => lbNav(unitId), [unitId]);
  if (err) return <ErrorState title="Couldn't open this build" code={err} onRetry={load}/>;
  if (!d) return <div className="lrn-wait" role="status" aria-label="Loading the build"/>;
  const b = d.build;
  if (!b) return (
    <div className="lrn-empty"><i className="ph ph-question" aria-hidden="true"/><h2>This lesson has no build.</h2>
      <p>Its practice is at the end of the lesson.</p>
      <a className="lrn-btn" {...wsLink(nav.back)}>{nav.backLabel}</a></div>);
  return b.kind === "project" ? <LearnProject slug={b.slug} n={n} nav={nav}/> : <LearnWorkshop slug={b.slug} n={n} nav={nav}/>;
}

/* The old addresses. /learn/workshops goes to their courses; a build's own address goes to the lesson that holds it,
   at the same step. Replaced, so Back does not land here again. */
function LearnBuildMoved({ kind, slug, n, units, ready }) {
  const u = kind ? (units || []).find(x => x.build && x.build.kind === kind && x.build.slug === slug) : null;
  React.useEffect(() => {
    if (!kind) { lrnGo("/learn/courses", true); return; }
    if (u) lrnGo(lbHref(u.unitId, n), true);
  }, [kind, u && u.unitId, n]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!kind || u || !ready) return <div className="lrn-wait" role="status" aria-label="Opening the build"/>;
  return (
    <div className="lrn-empty"><i className="ph ph-lock-simple" aria-hidden="true"/><h2>This build is part of a Coding lesson.</h2>
      <p>It opens from inside that lesson, as its “Build it” part. The lesson isn’t open to you yet — your courses show the lessons you have.</p>
      <a className="lrn-btn" {...wsLink("/learn/courses")}>My courses</a></div>);
}

/* The left column's "Build something": the build in the first of their lessons that has one and is not done yet. */
function Ln2Build({ units }) {
  const withBuild = (units || []).filter(u => u.build)
    .sort((a, b) => (a.year || 0) - (b.year || 0) || a.week - b.week || a.position - b.position);
  const u = withBuild.find(x => !lrnDone(x)) || withBuild[0] || null;
  const info = useLbInfo(u ? u.build : null);
  if (!u || !info) return null;
  return (
    <section className="ln2x-card" aria-label="Build something">
      <div className="ln2x-h"><h2>Build something</h2><a {...wsLink("/learn/lesson/" + encodeURIComponent(u.unitId))}>The lesson</a></div>
      <div className="ln2x-empty"><p>Your next build is <b>{info.name || "…"}</b>{info.skill ? " (" + info.skill + ")" : ""}, part of the lesson “{u.title}”.</p>
        <a className="ln2x-btn" {...wsLink(lbHref(u.unitId))}>Open the build</a></div>
    </section>);
}
