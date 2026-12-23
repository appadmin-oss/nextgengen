/* ============================================================================================================
   /ui — the reference page for NGG UI (docs/design/NGG-UI.md). Every component in every state, and one real page
   (a member's Today) built only from them. Sample data, labelled as such. tests/ui-kit.test.js renders it at a
   phone and a desktop width and measures it. Not indexed.
   ============================================================================================================ */
const UI_GALLERY_PLACES = [
  { id: "today", label: "Today", icon: "ph ph-house", href: "/ui" },
  { id: "learn", label: "Learn", icon: "ph ph-book-open", href: "/ui/learn" },
  { id: "school", label: "School", icon: "ph ph-graduation-cap", href: "/ui/school", badge: 1 },
  { id: "club", label: "Club", icon: "ph ph-users-three", href: "/ui/club" },
  { id: "me", label: "Me", icon: "ph ph-user-circle", href: "/ui/kit" },
];

function UiGalleryPage() {
  const at = () => (location.pathname.replace(/\/+$/, "").split("/")[2] || "today");
  const [cur, setCur] = React.useState(at);
  React.useEffect(() => { const on = () => setCur(at()); addEventListener("popstate", on); return () => removeEventListener("popstate", on); }, []);
  const go = href => { history.pushState({}, "", href); setCur(at()); window.scrollTo(0, 0); };
  const place = cur === "kit" ? "me" : UI_GALLERY_PLACES.some(p => p.id === cur) ? cur : "today";
  return <UiApp brand={{ name: "My NGG", line: "Reference · sample data", logo: "/assets/logo.png", href: "/ui" }}
    places={UI_GALLERY_PLACES} current={place} onGo={go}
    crumbs={["My NGG", cur === "kit" ? "Components" : (UI_GALLERY_PLACES.find(p => p.id === place) || {}).label]}
    topEnd={<UiButton kind="ghost" icon="ph ph-bell" label="Notifications"/>}
    account={{ name: "Tobi Adeyemi", line: "JSS 2 · Egbeda", onSignOut: () => {} }}>
    {cur === "kit" ? <UiGalleryKit/> : <UiGalleryToday/>}
  </UiApp>;
}

/* A member's Today, the way NGG-UI §2 says a home is built: what needs them first, then the week, then numbers. */
function UiGalleryToday() {
  return <UiPage title="Good afternoon, Tobi" lead="Wednesday 23 December · 2 things need you"
    actions={<UiButton kind="primary" href="#study" icon="ph ph-timer">Start my study hour</UiButton>}>
    <UiCols>
      <div className="ui-stack">
        <UiSection title="Needs you">
          <UiCard flush><UiList label="Needs you" rows={[
            { id: "s", icon: "ph ph-timer", tone: "warn", title: "Study hour · 17:00", meta: "Maths: Fractions · English: Comprehension", badge: { tone: "warn", text: "Today" }, href: "#study" },
            { id: "m", icon: "ph ph-flag", tone: "info", title: "This week’s mission: Identity", meta: "Who am I when no one is watching? About 10 minutes", badge: { text: "Before Saturday" }, href: "#mission" },
          ]}/></UiCard>
        </UiSection>
        <UiSection title="This week" link={{ label: "Week", href: "#week" }}>
          <UiCard flush><UiList label="This week" rows={[
            { id: "sat", icon: "ph ph-calendar-blank", title: "Saturday at Egbeda", meta: "Doors 09:00 · Coding, Lab 1 at 11:00", end: "Sat 26" },
            { id: "hw", icon: "ph ph-pencil-simple", title: "Coding homework", meta: "Web pages, part 1", end: "Due Wed" },
            { id: "j", icon: "ph ph-notebook", title: "Journal", meta: "Opens the Journal app", href: "/journal/" },
          ]}/></UiCard>
        </UiSection>
      </div>
      <div className="ui-stack">
        <UiSection title="Your week so far">
          <UiStats stats={[
            { label: "Study hours", value: "2 of 6", note: "On pace", tone: "ok" },
            { label: "Streak", value: "4 days" },
          ]}/>
        </UiSection>
        <UiSection title="Your mentor">
          <UiCard>
            <p className="ui-p"><b>Coach Eke</b> replied to your check-in yesterday.</p>
            <p className="ui-p"><UiButton href="#mentor">Read it</UiButton></p>
          </UiCard>
        </UiSection>
      </div>
    </UiCols>
  </UiPage>;
}

function UiGalleryKit() {
  const [tab, setTab] = React.useState("parts");
  return <UiPage title="Components" lead="Every part of NGG UI, in every state. A screen is built from these and nothing else."
    tabs={{ current: tab, label: "Reference", items: [
      { id: "parts", label: "Parts", onClick: () => setTab("parts") },
      { id: "states", label: "States", onClick: () => setTab("states") },
      { id: "forms", label: "Forms", onClick: () => setTab("forms") },
    ] }}>
    {tab === "parts" ? <>
      <UiSection title="Buttons">
        <UiCard><div className="ui-head-act">
          <UiButton kind="primary">Primary — one per page</UiButton><UiButton>Secondary</UiButton>
          <UiButton kind="ghost">Ghost</UiButton><UiButton kind="danger">Remove</UiButton>
          <UiButton icon="ph ph-gear" label="Settings"/><UiButton disabled>Not now</UiButton>
        </div></UiCard>
      </UiSection>
      <UiSection title="Badges">
        <UiCard><div className="ui-head-act">
          <UiBadge>Neutral</UiBadge><UiBadge tone="ok">Done</UiBadge><UiBadge tone="warn">Due today</UiBadge>
          <UiBadge tone="due">Overdue</UiBadge><UiBadge tone="info">New</UiBadge>
        </div></UiCard>
      </UiSection>
      <UiSection title="Stats">
        <UiStats stats={[
          { label: "Attendance", value: "11 of 12", note: "Saturdays this term", tone: "ok" },
          { label: "Study hours", value: "2 of 6", note: "This week" },
          { label: "Leadership index", value: null, note: "Left out: no score yet" },
          { label: "Fees", value: "₦0", note: "Nothing owed" },
        ]}/>
      </UiSection>
      <UiSection title="List">
        <UiCard flush><UiList label="Example list" rows={[
          { id: 1, icon: "ph ph-warning", tone: "due", title: "Missing consent", meta: "Keep them out of class until it is in", badge: { tone: "due", text: "3" }, href: "#" },
          { id: 2, icon: "ph ph-chat-circle", tone: "info", title: "1 message waiting", meta: "From Coach Eke", href: "#" },
          { id: 3, icon: "ph ph-check", tone: "ok", title: "Timetable has no clashes", meta: "Checked 09:00", end: "Done" },
        ]}/></UiCard>
      </UiSection>
      <UiSection title="Progress">
        <UiCard><UiProgress value={2} max={6} text="2 of 6 study hours"/></UiCard>
      </UiSection>
    </> : null}
    {tab === "states" ? <>
      <UiSection title="Loading"><UiCard flush><UiState kind="loading"/></UiCard></UiSection>
      <UiSection title="Empty"><UiCard flush><UiState kind="empty" title="No homework this week.">Homework your instructor sets shows here, with the mark once it is marked.</UiState></UiCard></UiSection>
      <UiSection title="Error"><UiCard flush><UiState kind="error" title="Your study hour didn’t load." onRetry={() => {}}>You’re offline. It loads again when you’re back.</UiState></UiCard></UiSection>
    </> : null}
    {tab === "forms" ? <UiCard><div className="ui-stack">
      <UiField label="Your school" hint="As it is written on your report" placeholder="e.g. Ikeja Model College"/>
      <UiField label="Class" as="select" defaultValue="jss2"><option value="jss1">JSS 1</option><option value="jss2">JSS 2</option><option value="jss3">JSS 3</option></UiField>
      <UiField label="What did school teach this week?" as="textarea" error="Write at least one subject."/>
      <div className="ui-head-act"><UiButton kind="primary">Save</UiButton><UiButton kind="ghost">Cancel</UiButton></div>
    </div></UiCard> : null}
  </UiPage>;
}
