/* ============================================================================
   Stories (/stories) — the redesign's index of writing, films and showcases.
   The view is compiled from docs/design/site/stories-v1.dc.html
   (StoriesV1View, prefix sst1); this file builds its values from real data.

   What each of the design's samples became:
     · the topic chips ("All", "Speaking", "Tech" …) → the categories the
       published posts actually carry, with "All" first; a chip filters the
       list in place and says so with aria-pressed;
     · the lead story, the side story and the grid of three → the published
       posts (NGGApi.public.posts, promos left out) followed by the editorial
       pieces the Journal already shows (BLOG_POSTS), newest first; every card
       opens the article at /blog?post=<slug>;
     · "Ada O. · 6 min read" → the post's author and its reading time;
     · the photos → the post's cover, or one of the programme's own photographs
       (assets/photos-v2), fixed per story;
     · "Get one story a month" → the real newsletter op (useS2Newsletter),
       with every outcome said in words.
   Loading, an empty list and a failed load each say what is true, and a
   failure offers a retry.
   ========================================================================== */

const SST1_PHOTOS = ["studio", "code", "art", "group", "class"].map(n => "/assets/photos-v2/" + n + ".jpg");
function sst1Hash(t) { let h = 0; for (let k = 0; k < t.length; k++) h = (h * 31 + t.charCodeAt(k)) >>> 0; return h; }

function sst1Card(p, i) {
  /* A post's own cover; otherwise one of the programme's photographs, the same one for the same story every time. */
  const cover = typeof p.cover === "string" && p.cover ? p.cover : SST1_PHOTOS[sst1Hash(String(p.slug || p.id || i)) % SST1_PHOTOS.length];
  const by = p.author && p.author.name ? p.author.name : "NGG Editorial";
  return {
    href: "/blog?post=" + encodeURIComponent(String(p.slug || p.id)),
    img: cover, cat: p.category || "Journal", title: p.title || "Untitled",
    meta: by + (p.read ? " · " + String(p.read).replace(/ min$/, "") + " min read" : ""),
  };
}

function StoriesPage() {
  const rootRef = React.useRef(null);
  const w = useS2Width(rootRef);
  const news = useS2Newsletter("stories");
  const [state, setState] = React.useState({ posts: null, failed: false });
  const [cat, setCat] = React.useState("All");
  const [tries, setTries] = React.useState(0);

  React.useEffect(() => {
    let live = true;
    setState(s => ({ ...s, failed: false }));
    NGGApi.public.posts()
      .then(r => {
        if (!live) return;
        if (!r || r.ok === false) { setState({ posts: null, failed: true }); return; }
        const api = ((r.posts) || []).filter(x => x.kind !== "promo").map(mapApiPost);
        setState({ posts: api, failed: false });
      })
      .catch(() => { if (live) setState({ posts: null, failed: true }); });
    return () => { live = false; };
  }, [tries]);

  /* The editorial pieces are part of the Journal whether or not the API answers. */
  const editorial = typeof BLOG_POSTS !== "undefined" ? BLOG_POSTS : [];
  const all = (state.posts || []).concat(editorial);
  const cats = ["All"].concat([...new Set(all.map(p => p.category || "Journal"))]);
  const on = cats.includes(cat) ? cat : "All";
  const list = all.filter(p => on === "All" || (p.category || "Journal") === on).map(sst1Card);

  useSite2Chrome(rootRef, [list.length, on]);

  const loading = state.posts === null && !state.failed;
  const narrow = w < 760;
  let note = "";
  if (state.failed && !list.length) note = "We couldn’t load the stories just now. Check your connection and try again.";
  else if (loading && !list.length) note = "Loading the stories…";
  else if (!list.length) note = on === "All" ? "No stories have been published yet. The first ones are on their way." : "Nothing under " + on + " yet. Try another topic.";

  const v = Object.assign({}, news, {
    scRef: rootRef,
    cats: cats.map(l => {
      const pressed = l === on;
      return { l, pressed: pressed ? "true" : "false", bg: pressed ? "#0b0b0c" : "#fff", bd: pressed ? "#0b0b0c" : "#e2e2df", fg: pressed ? "#fff" : "#0b0b0c", onClick: () => setCat(l) };
    }),
    hasLead: list.length > 0, lead: list.slice(0, 1),
    hasSide: list.length > 1, side: list.slice(1, 2),
    hasRest: list.length > 2, rest: list.slice(2),
    splitCols: narrow || list.length < 2 ? "minmax(0, 1fr)" : "1.4fr 1fr",
    showNote: !!note, note, showRetry: state.failed && !list.length, retry: () => setTries(t => t + 1),
  });
  return StoriesV1View(v);
}
