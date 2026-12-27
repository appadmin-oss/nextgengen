# Portal research 2: what the guidance says, and what it means for NGG

Written 27 Dec 2026 for the member portal rebuild (`docs/design/NGG-UI.md`, `PORTAL-STRUCTURE.md`).
Every claim below comes from a source listed in section 4. Where a source gives a number, the number is
quoted. Where a source did not say something, this document does not say it for them.

---

## 1. What the sources agree on

1. **Three to five top-level places, always visible, each with a word label.** Android: a navigation bar
   holds "three to five navigation destinations across the same hierarchy level" and becomes a rail on large
   screens ([Android nav patterns](https://developer.android.com/design/ui/mobile/guides/layout-and-content/layout-and-nav-patterns),
   [Compose navigation bar](https://developer.android.com/develop/ui/compose/components/navigation-bar)). Apple:
   fewer tabs are easier, avoid the overflow "More" tab, include labels, "use single words whenever possible", aim
   for "five or fewer" ([HIG Tab bars](https://developer.apple.com/design/human-interface-guidelines/tab-bars)).
   NN/g: above 5 options a tab bar cannot keep good touch targets; labelled icons are best practice
   ([NN/g mobile navigation](https://www.nngroup.com/articles/mobile-navigation-patterns/)).

2. **Visible navigation beats hidden navigation.** In NN/g's 179-person study, the site with prominent visible
   navigation had 89% navigation use against 44% for one whose menu icon blended into the logo; hidden gesture
   menus are "rarely discovered" ([NN/g hidden navigation](https://www.nngroup.com/articles/find-navigation-mobile-even-hamburger/),
   [NN/g mobile navigation](https://www.nngroup.com/articles/mobile-navigation-patterns/)). Discord replaced a
   hidden sliding menu with four bottom tabs ([Discord](https://discord.com/blog/improving-our-mobile-experience)).

3. **The tab bar never hides, never disables a tab, and never holds an action.** If a section is empty, keep its
   tab and explain why; actions go in a toolbar or the page ([HIG Tab bars](https://developer.apple.com/design/human-interface-guidelines/tab-bars)).

4. **No more than two levels of navigation.** Apple: "show no more than two levels of hierarchy in a sidebar"
   ([HIG Sidebars](https://developer.apple.com/design/human-interface-guidelines/sidebars)). NN/g: progressive
   disclosure beyond two levels "usually" has low usability because people get lost
   ([NN/g progressive disclosure](https://www.nngroup.com/articles/progressive-disclosure/)). Android treats tabs as
   the secondary layer under primary navigation ([Android nav patterns](https://developer.android.com/design/ui/mobile/guides/layout-and-content/layout-and-nav-patterns)).

5. **Home is one clear next step, not a directory.** Headspace removed its category tabs and made **Today** the
   entry point with one-tap activities by time of day ([Apple, Headspace](https://developer.apple.com/news/?id=fkfnhq8u)).
   Duolingo replaced a skill tree with one path so learners "have a clear path to follow" and folded Stories and
   practice into it ([Duolingo home](https://blog.duolingo.com/new-duolingo-home-screen-design)). Apple Health's
   summary changes with the time of day: sleep and readiness in the morning, activity later
   ([Apple Health](https://apple.com/newsroom/2026/12/the-redesigned-apple-health-app-is-now-available)). Notion Home
   shows "what needs attention" ([Notion Home](https://www.notion.com/help/home-and-my-tasks)).

6. **One prominent action per view.** Apple: one or two prominent buttons per view; distinguish the preferred
   choice by style, not size; never give a destructive action the primary role
   ([HIG Buttons](https://developer.apple.com/design/human-interface-guidelines/buttons)). Android: the filled style
   "should be used sparingly, ideally for only one action on a page"; one FAB-level action at a time
   ([Compose buttons](https://developer.android.com/develop/ui/compose/components/button),
   [Android nav patterns](https://developer.android.com/design/ui/mobile/guides/layout-and-content/layout-and-nav-patterns)).
   Anthropic: at most 2 actions on a card ([Anthropic MCP Apps](https://claude.com/docs/connectors/building/mcp-apps/design-guidelines)).

7. **Touch targets: 44 px to be comfortable, 24 px as the legal floor.** 44×44 pt hit region (Apple, Anthropic);
   Android buttons default to 40dp tall on an 8dp grid; WCAG 2.2 AA requires 24×24 CSS px and recommends 44×44
   for important controls ([HIG Buttons](https://developer.apple.com/design/human-interface-guidelines/buttons),
   [HIG Accessibility](https://developer.apple.com/design/human-interface-guidelines/accessibility),
   [Compose buttons](https://developer.android.com/develop/ui/compose/components/button),
   [Android grids](https://developer.android.com/design/ui/mobile/guides/layout-and-content/grids-and-units),
   [WCAG 2.5.8](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html)). Prefer full-width buttons for
   the primary action on a phone (HIG Buttons).

8. **Few type sizes, readable defaults, scalable text.** NN/g: at most 3 type sizes (body 14–16px, subheader
   18–22px, header up to 32px), at most 2 large elements ([NN/g visual hierarchy](https://www.nngroup.com/articles/visual-hierarchy-ux-definition/)).
   Anthropic: three levels (heading, body, caption) and two weights ([Anthropic MCP Apps](https://claude.com/docs/connectors/building/mcp-apps/design-guidelines)).
   Apple: body 17 pt, minimum 11 pt, avoid Ultralight/Thin/Light weights, layouts must survive the largest text
   setting ([HIG Typography](https://developer.apple.com/design/human-interface-guidelines/typography)). Android: font
   sizes in sp so the user's text setting applies ([Android grids](https://developer.android.com/design/ui/mobile/guides/layout-and-content/grids-and-units)).

9. **Contrast 4.5:1 for text, 3:1 for large text and controls; colour never alone.**
   ([HIG Accessibility](https://developer.apple.com/design/human-interface-guidelines/accessibility),
   [NN/g visual hierarchy](https://www.nngroup.com/articles/visual-hierarchy-ux-definition/)). NN/g also caps a
   design at 2 primary + 2 secondary colours and 3 contrast variations: "if everything is contrasted, then nothing
   stands out".

10. **Cards for mixed content you browse; lists for similar items you scan, rank or compare.** Cards take more
    room, hide rank and hurt comparison; make the whole card the target and keep secondary actions apart
    ([NN/g cards](https://www.nngroup.com/articles/cards-component/)). Duolingo's tab redesign used whitespace
    rather than boxes to separate components ([Duolingo tabs](https://blog.duolingo.com/core-tabs-redesign)).

11. **Every empty, loading and failed state says what is happening and what to do.** Never show "No records"
    before loading finishes; teach what fills the space and link the action that fills it
    ([NN/g empty states](https://www.nngroup.com/articles/empty-state-interface-design/)). Fill empty views with
    starter content where possible ([Android billions UI](https://developer.android.com/docs/quality-guidelines/building-for-billions-ui)).
    Use skeletons that match the final layout, not spinners ([Anthropic MCP Apps](https://claude.com/docs/connectors/building/mcp-apps/design-guidelines)).
    Apple: don't hide a tab because it is empty; explain instead (HIG Tab bars).

12. **Onboarding: avoid it; if needed, make it short, interactive and skippable.** NN/g found deck-of-cards
    tutorials did not improve task performance ([NN/g onboarding](https://www.nngroup.com/articles/mobile-app-onboarding/)).
    Apple: teach through interaction, prefer context-specific tips, make tutorials optional and don't repeat a
    skipped one, postpone non-essential setup with good defaults ([HIG Onboarding](https://developer.apple.com/design/human-interface-guidelines/onboarding)).
    Content choices (level, language) belong in onboarding; visual customisation does not (NN/g).

13. **Defaults beat customisation.** Users felt less oriented (60%→53%) and less in control (66%→60%) on
    customisation sites, and many never customise; keep a strong default
    ([NN/g customisation](https://www.nngroup.com/articles/customization-of-uis-and-products/)). Discord rolled back
    channel-list options that "made the tab feel cluttered" ([Discord](https://discord.com/blog/improving-our-mobile-experience)).

14. **Fewer places, one per purpose.** Circle calls "30+ spaces" before the first member the #1 community
    mistake: start with fewer than you think and keep "one place to ask questions, not five"
    ([Circle](https://circle.so/blog/community-structure-mistake)). Slack grouped tabs by intent: Home, DMs,
    Activity, Later, More, and one create button ([Slack](https://slack.com/intl/en-sg/blog/productivity/a-redesigned-slack-built-for-focus)).
    Hick's law: decision time grows with choices; highlight the recommended one, but don't simplify away meaning
    ([Hick's law](https://lawsofux.com/hicks-law/)).

15. **Streaks work by fear unless you design against it.** Of 859 streak designs, most count days and lean on loss
    aversion (late-night countdowns). The humane levers have numbers: one lesson instead of the full goal kept
    40% more people on a 7-day streak; two freezes instead of one brought 200,000 more daily returns; missing one
    day "did not materially affect" habit formation (Lally) while a break can trigger the "what the hell" effect
    ([Mobbin streaks](https://mobbin.com/blog/streaks-are-about-losing-a-study-of-859-streak-designs)). Visible
    progress pulls people to finish ([Goal-gradient](https://lawsofux.com/goal-gradient-effect/)).

16. **Build for 2G-class networks and cheap phones.** "Over half of all users worldwide" meet your app on 2G;
    text before media, cache everything, work offline, queue writes, only tell the user about lost connection when
    an action needs it ([Android billions connectivity](https://developer.android.com/docs/quality-guidelines/building-for-billions-connectivity)).
    Konga (Nigeria; "nearly two-thirds" of users on 2G) cut first-load data 92% against its native app with a
    service-worker PWA and offline browsing ([Konga](https://web.dev/case-studies/konga)). Facebook Lite: under
    1 MB, exact-size images, Unicode icons, no heavy animation ([Facebook Lite](https://engineering.fb.com/2016/03/09/android/how-we-built-facebook-lite-for-every-android-phone-and-network/)).
    Discord cut first-load data about 4x by caching ([Discord](https://discord.com/blog/improving-our-mobile-experience)).

17. **A page budget is a number.** For a 3-second interactive first load on a P75 budget Android (7.2 Mbps,
    94 ms RTT): a JS-based page gets about 730 KiB total with about 365 KiB of script; at 5 s, about 1.3 MiB with
    650 KiB of script ([Performance inequality gap](https://infrequently.org/2024/01/performance-inequality-gap-2024/)).
    Honour `Save-Data`: 1x images, system fonts, fewer items; optimised pages used 80% fewer bytes
    ([web.dev Save-Data](https://web.dev/articles/optimizing-content-efficiency-save-data)).

18. **Children and teenagers are different audiences.** Children mine-sweep, avoid scrolling, skip long
    instructions and cannot tell ads from content; design by narrow age band, and a 6-year-old called one site "for
    babies" ([NN/g children](https://www.nngroup.com/articles/childrens-websites-usability-issues/)). Teens (13–17)
    succeed less than adults, are impatient, blame the site, reject "babyish" design and a "Kids" label, and need
    text at a 6th-grade level or lower ([NN/g teens](https://www.nngroup.com/articles/usability-of-websites-for-teenagers/)).
    Apple's Kids category uses bands (≤5, 6–8, 9–11) and parental gates for purchases and external links
    ([Apple kids apps](https://developer.apple.com/app-store/kids-apps/)).

19. **Respect motion and low-end hardware.** Honour Reduce Motion, avoid flashing (HIG Accessibility); give touch
    feedback on everything, avoid blocking loading dialogs, cut animation on low-cost devices
    ([Android billions UI](https://developer.android.com/docs/quality-guidelines/building-for-billions-ui)).

---

## 2. What this means for NGG

Each rule is written to be checkable by a test or a reviewer.

### The member frame

- **Five places, no more:** Today · Learn · School · Club · Me (`NGG_MEMBER_PLACES`). Adding a sixth requires
  removing one. Labels stay single words. A bottom bar on phones, a sidebar/rail at desktop widths, decided by the
  frame's container width, not a viewport media query (§1.1, CLAUDE.md §11).
- **The bar is always on screen** in every member place, including Learn, the study tools and Labs; only a modal
  covers it. No place is ever hidden or greyed for a member; an unavailable place opens an explained empty state
  (§1.3).
- **Two levels only:** place → tab. The optional chip row is a *filter* of the tab's content, not a third
  navigation level. If a chip leads to a different page with its own chips, it is a third level and must be
  redesigned. At most five tabs per place; aim for three.
- **No actions in the bar.** "Start typing", "Join session", "Post" live on the page.
- **Today opens with the one thing that needs this member now**, as a single card with one filled button: the next
  lesson in the typing course, tonight's study hour, a mentor reply, a club session starting. Below it, at most
  three secondary items (a list, not a grid of cards). Content changes with time of day and term (before school:
  today's plan; after school: study hour; weekend: club). No stats grid; no stat that is only a dash (§1.5).
- **Badges on tabs only for things the member must act on** (a mentor message), never for promotion (§1.3).

### Buttons

- One filled (primary) button per screen, on the live action. Secondary actions are tonal/outlined; tertiary are
  text. Destructive actions are never the filled button (§1.6).
- Minimum hit area 44×44 CSS px for every member control; 24×24 is the absolute floor for dense staff tools only
  (§1.7). On phones the primary action is full width and in the lower half of the screen.
- Labels are verbs that say what happens: "Start lesson 4", "Send to mentor", not "OK", "Continue", "Submit".

### Cards versus lists

- **List** for lessons, badges, club posts, timetable rows, mentor messages, leaderboard (anything ranked,
  compared or scanned). **Card** only for the Today focus item and for genuinely mixed content (a Labs picker with
  maths, physics, English). Whole card is the tap target; one action per card (§1.10).
- Whitespace before borders; no card inside a card.

### Type and line length

- Three sizes on any member screen (body, section heading, page heading) plus one caption size; two weights.
  Body 16px minimum on phones; nothing under 12px; no light weights (§1.8).
- Sizes in `rem` so the phone's text setting applies; every screen must work at 200% text without clipped
  labels in the bar.
- Copy at roughly a 6th-grade reading level for members, one idea per sentence, short paragraphs (§1.18).
  (No source read here gave a line-length figure; keep the existing NGG-UI measure.)

### Empty, loading and error states

- **Loading:** a skeleton shaped like the final content; never "Nothing here" before the request returns.
- **Empty:** says what will appear here, why it is empty, and links the one action that fills it ("No badges yet.
  Finish your first typing lesson to earn one. [Start lesson 1]"). For Learn and Labs, prefer starter content over
  emptiness.
- **Error:** names what failed in plain words, keeps any cached content visible, offers Retry. Offline is not an
  error until the member does something that needs the network (§1.11, §1.16).

### Onboarding: 10 versus 17

- No carousel at first sign-in for anyone. The first screen is Today with a real first task.
- Ask only what changes content: class (JSS1–SS3 / primary year) for the study hour, typing level. Everything
  else has a default. Every question has "Skip"; a skipped tip never reappears unprompted but is findable in Me.
- Teach in context: the first typing lesson *is* the keyboard tutorial; a one-line tip sits next to the thing it
  explains, once.
- **Younger members (10–12):** fewer words, larger targets, more illustration; sound off by default; parent
  links (fees, consent) out of the child's main path.
- **Older members (13–17):** same structure, plainer adult visuals, never "kids", no mascot that talks down.
  The structure is identical at every age so a member who grows up keeps their map (§1.18, §1.3).

### Streaks and goals

- Count a **meaningful minimum** (one lesson, one 10-minute study block), not "the full daily goal".
- Give **repair, not punishment:** at least two freezes held at once, automatic rest days (Sundays, exam weeks,
  public holidays), and a missed day shown as a gap in a calendar, not a reset to zero.
- **No loss language and no deadlines at night:** no "your streak will die", no countdown timers, no
  notifications after 20:00 local time, no guilt mascot. Frame as "You've studied 12 of the last 14 days".
- Show progress toward a near, finite goal (lesson 4 of 6, 70% of this week's typing target) using the
  goal-gradient effect; never a streak as the headline number on Today.
- Rewards follow learning (a badge for reaching 25 wpm), not presence; Lepper et al. warn external rewards can
  erode intrinsic motivation (§1.15).

### Progressive disclosure

- First view of any tab shows only what most members use most; advanced options (typing settings, Lab
  parameters, export) sit behind one clearly labelled "More options" control on the same screen, never a third
  navigation level (§1.4).
- Customisation is limited: members may choose class, subjects and theme; they do not rearrange places or tabs
  (§1.13).

### Low data and slow networks

- **Budget:** the member shell plus Today must be interactive in about 3 s on a budget Android at 7.2 Mbps:
  under about 365 KiB of compressed JavaScript and about 730 KiB total for the first load; under 150 KiB transferred
  for a repeat visit. Bundles for Learn, Labs and study tools load only when opened (already NGG's bundle split).
- Text before media; images at drawn size, WebP, lazy below the fold; no autoplay; no raster icons.
- **Offline-first for what a member uses daily:** typing lessons, today's study-hour material and the timetable
  cached by the service worker; practice results queued (`outbox.js`) and sent when back online, with a quiet
  "will send when online" note.
- When `Save-Data` is on: 1x images, system fonts, fewer items per list, and a "Lite mode" toggle in Me that the
  member controls.
- Test every new screen throttled to 3G-class on a low-end Android profile.

### Accessibility for children and parents

- 4.5:1 text contrast, 3:1 for controls and the selected tab state; colour plus shape or text for every status.
- Every icon in the bar has a visible label; icon-only buttons have `aria-label`.
- Respect `prefers-reduced-motion`; no flashing; celebrations are short and skippable.
- Parent screens (family portal) use the same frame rules, larger default text, plain words for money and
  consent, and parental confirmation before purchases or external links (Apple kids guidance, §1.18).
- Shared centre computers: sign-out one tap from Me; session ends on idle.

---

## 3. What NGG should stop doing

- **A separate menu per area** (portal, Learn, study tools). One persistent bar.
- **A dashboard of tiles as home.** Headspace and Duolingo both replaced tiles with one next step.
- **Hamburger or swipe-only navigation** for anything a member uses weekly.
- **Third-level navigation** (place → tab → chip → sub-chip) and "More" overflow tabs.
- **Several filled buttons on one screen**, buttons distinguished only by size, and vague labels ("Go", "OK").
- **Cards for everything**, especially for ranked or comparable lists (leaderboards, lessons, timetables).
- **Silent empty tables, spinners that never end, and "No records" while loading.**
- **Welcome carousels and feature tours**, and re-showing a tip the member already dismissed.
- **Loss-framed streaks**, late-night reminders, countdowns, streak reset to zero, and rewards for merely opening
  the app.
- **Childish design for teenagers** ("Kids zone", cartoon voice) and dense, text-heavy pages for 10-year-olds.
- **Heavy first loads** (hero images, extra fonts, animation), refetching on every visit, and an error screen
  the moment the network drops.
- **Too many Club spaces.** One place to ask, one for events; add more only when these fill.
- **Customisation as a substitute for a good default.**

---

## 4. Sources

Read means the page content was retrieved and used. Apple HIG pages returned only their title through the normal
fetch; their full text was read from the same pages' public JSON data
(`developer.apple.com/tutorials/data/design/human-interface-guidelines/<page>.json`).

| Source | URL | Status |
|---|---|---|
| Apple HIG, Layout | https://developer.apple.com/design/human-interface-guidelines/layout | read (via JSON) |
| Apple HIG, Buttons | https://developer.apple.com/design/human-interface-guidelines/buttons | read (via JSON) |
| Apple HIG, Sidebars | https://developer.apple.com/design/human-interface-guidelines/sidebars | read (via JSON) |
| Apple HIG, Tab bars | https://developer.apple.com/design/human-interface-guidelines/tab-bars | read (via JSON) |
| Apple HIG, Onboarding | https://developer.apple.com/design/human-interface-guidelines/onboarding | read (via JSON) |
| Apple HIG, Typography | https://developer.apple.com/design/human-interface-guidelines/typography | read (via JSON) |
| Apple HIG, Accessibility | https://developer.apple.com/design/human-interface-guidelines/accessibility | read (via JSON) |
| Apple, Headspace design story | https://developer.apple.com/news/?id=fkfnhq8u | read |
| Apple Health redesign | https://apple.com/newsroom/2026/12/the-redesigned-apple-health-app-is-now-available | read |
| Android, Layout and nav patterns | https://developer.android.com/design/ui/mobile/guides/layout-and-content/layout-and-nav-patterns | read |
| Android, Compose buttons | https://developer.android.com/develop/ui/compose/components/button | read |
| Android, Layout basics | https://developer.android.com/design/ui/mobile/guides/layout-and-content/layout-basics | read |
| Android, Grids and units | https://developer.android.com/design/ui/mobile/guides/layout-and-content/grids-and-units | read |
| Android, Building for Billions: UI | https://developer.android.com/docs/quality-guidelines/building-for-billions-ui | read |
| Android, Building for Billions: connectivity | https://developer.android.com/docs/quality-guidelines/building-for-billions-connectivity | read |
| web.dev, Konga case study | https://web.dev/case-studies/konga | read (percentages only; no absolute KB figures on the page) |
| Anthropic, MCP Apps design guidelines | https://claude.com/docs/connectors/building/mcp-apps/design-guidelines | read |
| NN/g, Visual hierarchy | https://www.nngroup.com/articles/visual-hierarchy-ux-definition/ | read |
| NN/g, Cards | https://www.nngroup.com/articles/cards-component/ | read |
| NN/g, Hidden navigation | https://www.nngroup.com/articles/find-navigation-mobile-even-hamburger/ | read |
| NN/g, Mobile navigation patterns | https://www.nngroup.com/articles/mobile-navigation-patterns/ | read |
| NN/g, Minimize cognitive load | https://www.nngroup.com/articles/minimize-cognitive-load/ | read |
| NN/g, Customisation | https://www.nngroup.com/articles/customization-of-uis-and-products/ | read |
| NN/g, Empty states | https://www.nngroup.com/articles/empty-state-interface-design/ | read |
| NN/g, Progressive disclosure | https://www.nngroup.com/articles/progressive-disclosure/ | read |
| NN/g, Mobile app onboarding | https://www.nngroup.com/articles/mobile-app-onboarding/ | read |
| Duolingo, New home screen | https://blog.duolingo.com/new-duolingo-home-screen-design | read (no metrics given) |
| Duolingo, Core tabs redesign | https://blog.duolingo.com/core-tabs-redesign | read (no tab count or metrics given) |
| Mobbin, 859 streak designs | https://mobbin.com/blog/streaks-are-about-losing-a-study-of-859-streak-designs | read |
| Slack redesign | https://slack.com/intl/en-sg/blog/productivity/a-redesigned-slack-built-for-focus | read |
| Discord mobile | https://discord.com/blog/improving-our-mobile-experience | read |
| Circle, Community structure | https://circle.so/blog/community-structure-mistake | read |
| Notion Home | https://www.notion.com/help/home-and-my-tasks | read |
| Facebook Lite | https://engineering.fb.com/2016/03/09/android/how-we-built-facebook-lite-for-every-android-phone-and-network/ | read |
| Laws of UX, Hick's law | https://lawsofux.com/hicks-law/ | read |
| Laws of UX, Goal-gradient effect | https://lawsofux.com/goal-gradient-effect/ | read (no coffee-card figures on the page) |
| *Added:* Android, Compose navigation bar | https://developer.android.com/develop/ui/compose/components/navigation-bar | read |
| *Added:* NN/g, Children's websites | https://www.nngroup.com/articles/childrens-websites-usability-issues/ | read |
| *Added:* NN/g, Teenagers' websites | https://www.nngroup.com/articles/usability-of-websites-for-teenagers/ | read |
| *Added:* Apple, Kids apps | https://developer.apple.com/app-store/kids-apps/ | read |
| *Added:* W3C, WCAG 2.2 SC 2.5.8 Target size | https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html | read |
| *Added:* Alex Russell, Performance inequality gap 2024 | https://infrequently.org/2024/01/performance-inequality-gap-2024/ | read |
| *Added:* web.dev, Save-Data | https://web.dev/articles/optimizing-content-efficiency-save-data | read |
| *Attempted:* UK ICO Children's Code, detrimental use of data / nudge techniques | https://ico.org.uk/for-organisations/uk-gdpr-guidance-and-resources/childrens-information/childrens-code-guidance-and-resources/age-appropriate-design-a-code-of-practice-for-online-services/ | **failed** (403 / bot challenge); not used |
