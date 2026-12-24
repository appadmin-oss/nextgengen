# How professional portals are built — and what it means for NGG

Research for the member portal rebuild (owner, 23 Dec 2026: "rebuild the member portal. Research first how to build
portals like these, the layout, components, best practices"). Each finding is followed by the decision it drives in
`docs/design/NGG-UI.md` and `src/ui/ui-kit.jsx`. Sources are at the end.

## 1. The frame: one shell, visible places

| What the evidence says | Source | NGG decision |
|---|---|---|
| Hiding the main navigation behind a menu button makes people slower and find less, on phones and on computers; the effect is larger on computers. | NN/g, hidden navigation study (179 people, 6 sites) | The five places are always visible: a sidebar on a wide screen, a bottom bar on a phone. No hamburger. |
| A tab bar holds at most about five items before the touch targets get too small. Bottom bars are the iOS norm; Android uses them too. | NN/g, mobile navigation patterns | Five places, never six: Today · Learn · School · Club · Me. |
| The same navigation changes form with the window: a bar on a compact window, a rail or drawer on a wider one. The content is the same. | Material 3, window size classes / NavigationSuiteScaffold | One portal, one design: `UiApp` swaps the bottom bar for the sidebar at 900px. Nothing else changes with the width. |
| The service's own navigation sits in its own component, under the site header, and only names the service's main sections. | GOV.UK Design System, Service navigation | The places are the portal's navigation; the place's tabs are the page's. Help, profile and sign-out are not places. |
| Page layouts cap their width (Primer: 1280px) so lines stay readable; a split layout is for list-detail pages, not for everything. | Primer, layout foundations | `--ui-page` is 1040px. Two columns only where the second column supports the first (`UiCols`). |

## 2. The page: a header, then the content

| What the evidence says | Source | NGG decision |
|---|---|---|
| A page header is a context bar, a title, a description and the page's own navigation — in that order, and the title is the page's one main heading. | Primer, PageHeader | `UiPage`: crumbs in the top bar, one `h1`, one lead line, the place's tabs. |
| At most one primary action per page, and page actions go in the header only if they apply to the whole page. Never at the bottom. | Shopify Polaris, Page | One `.ui-btn.is-primary` per page, in the header; `tests/ui-kit.test.js` counts them. |
| A home page gives daily value: status, quick numbers, what can be acted on now. Single column, not a primary/secondary split of unrelated things. | Shopify, app home page guidelines | Today opens with *Needs you* (a list), then *This week*, then two numbers. Nothing decorative. |
| Navigation has two levels in a well-run service: the service's sections and the section's pages. A third level is where people get lost. | GOV.UK "Help users to navigate a service"; our own walk-through (four levels in Me → Progress) | A tab never has tabs. A page that used to be a sub-tab is reached from its parent page's content. |

## 3. What a learner's home is for

| What the evidence says | Source | NGG decision |
|---|---|---|
| Student dashboards that only describe performance are not used; they work when they tell the student what to do next. | Open University learning-analytics research; systematic review of student-facing dashboards | Every row on Today is an action with a place to go; a number appears only with its meaning ("2 of 6 · on pace"). |
| Layout sets reading order: people read a dashboard from its arrangement first, then the content. | Tableau Research, how people read dashboards | The most urgent thing is first and largest; the same order on a phone and a computer. |
| Position and length are read accurately; area, angle and colour are not. | NN/g, dashboards and preattentive attributes | Progress is a bar with words, never a ring or a gauge. Colour only marks status, with a word beside it. |

## 4. Children, teenagers, and the conditions they use it in

| What the evidence says | Source | NGG decision |
|---|---|---|
| Children and teenagers read less fluently, are less patient and have weaker search skills than adults; teens want sites that are simple and relatable, not childish. | NN/g, UX design for children (3–12) and teenagers (13–17) | Short labels, one idea per row, plain words; the simple view changes the words, never the layout. |
| Text-only interfaces fail first-time and low-literacy users; icons with words do better. | Medhi et al. (Microsoft Research), low-literacy UI studies | Every place and row has an icon *and* a word. No icon-only navigation. |
| In emerging markets, connections are slow and intermittent, and many users have a small monthly data allowance. | Google, Building for Billions / Next Billion Users | Skeletons only for a full page; a weak-signal banner that keeps what was loaded; no auto-refresh in a hidden tab. |

## 5. States

| What the evidence says | Source | NGG decision |
|---|---|---|
| A designed empty state says what will appear and how to get there; a blank screen reads as broken. | NN/g, empty states | `UiState kind="empty"` always has a sentence about what fills it. |
| Skeleton screens suit a full-page load; for short waits they flash and annoy. | NN/g, skeleton screens | A skeleton for the first load of a page; nothing for a quick refresh. |
| An error must say what happened and offer the way out. | NN/g error-message guidelines; CLAUDE.md §9 | `UiState kind="error"` cannot be drawn without a retry. |

## 6. What this rules out

- A second menu for any member screen (Learn, the study tools and the portal share one frame).
- Phone-only and age-band layouts (there were six member designs for this reason alone).
- Hero cards, progress rings, decorative illustrations, tiles that show only a dash.
- Sub-tabs under tabs.

## Sources

- NN/g — [Hamburger menus and hidden navigation hurt UX metrics](https://www.nngroup.com/articles/find-navigation-mobile-even-hamburger/), [Hidden navigation methodology](https://www.nngroup.com/articles/hidden-navigation-methodology/), [Mobile navigation patterns](https://www.nngroup.com/articles/mobile-navigation-patterns/)
- NN/g — [Dashboards: making charts easier to understand](https://www.nngroup.com/articles/dashboards-preattentive/)
- NN/g — [Empty states](https://nngroup.com/articles/empty-state-interface-design), [Skeleton screens](https://nngroup.com/articles/skeleton-screens/)
- NN/g — [UX design for teenagers](https://www.nngroup.com/reports/teenagers-on-the-web/), [Children's websites usability issues](https://nngroup.com/articles/childrens-websites-usability-issues), [Young users](https://www.nngroup.com/topic/young-users/)
- GOV.UK Design System — [Service navigation](https://design-system.service.gov.uk/components/service-navigation), [Help users to navigate a service](https://design-system.service.gov.uk/patterns/navigate-a-service)
- Material Design 3 / Android — [Build adaptive navigation](https://developer.android.com/develop/adaptive-apps/guides/build-adaptive-navigation), [Adaptive layout codelab](https://developer.android.com/codelabs/adaptive-material-guidance)
- GitHub Primer — [Page header](https://primer.style/components/page-header), [Layout](https://primer.style/foundations/layout)
- Shopify — [App home page](https://shopify.dev/docs/apps/design/user-experience/app-home-page), [Page component](https://shopify.dev/docs/api/app-home/web-components/layout-and-structure/page)
- Tableau Research — [How people read dashboards](https://www.tableau.com/blog/research-how-do-people-read-dashboards)
- Learning analytics — [Open University, JLA](https://analyse.kmi.open.ac.uk/resources/documents/JLA_v3_FINAL.pdf), [Student-facing dashboards review (Springer)](https://link.springer.com/article/10.1007/s10639-023-12401-4)
- Low literacy and emerging markets — [Medhi et al., Microsoft Research](https://www.microsoft.com/en-us/research/wp-content/uploads/2016/02/ToCHI2711_Medhi.pdf), [Google Design: connectivity, culture and credit](https://design.google/library/connectivity-culture-and-credit)
