'use strict';
/* ============================================================================
   The brand's type, as ROLES (owner, 1 Dec 2026: "Use my Epilogue and Source
   Sans. We're rebranding NGG … Get rid of Geist, Sora and Bricolage. For the
   Control Room, use just Source Sans.").

   One registry. The roles are declared once, in assets/fonts/fonts.css :root:
     --v2-font-display  Epilogue 600         headings, numbers in tiles
     --v2-font-body     Source Sans 3        everything else
     --v2-font-mono     JetBrains Mono       literal codes only (IDs, ⌘K)
     --v2-font-staff    Source Sans 3        the staff face. The Control Room
                                             points every role at it (no mono
                                             at all, tabular figures); the two
                                             studios take it for text and keep
                                             the mono for figures (CLAUDE.md §8)
   and NOTHING else names a font — with one exception: the printed card faces
   (card-template.jsx CARD_FONTS / TPL_FONTS, ids-member-back.jsx), because a
   card in a wallet must match the next one printed. That is print data, not
   the brand.

   A design handoff names whatever its designer used ('Geist', 'Bricolage
   Grotesque'). tools/dc-compile.js maps those to the roles below as it
   compiles, so the design file stays as sent and the page gets the brand.
   tests/fonts.test.js holds every rule here.
   ========================================================================== */

const ROLES = {
  display: 'var(--v2-font-display)',
  body: 'var(--v2-font-body)',
  mono: 'var(--v2-font-mono)',
};

/** What a design's font becomes. Retired faces and the redesign's own faces alike. */
const DESIGN_FONT_ROLE = {
  'Epilogue': 'display', 'Bricolage Grotesque': 'display', 'Sora': 'display', 'Archivo': 'display', 'Archivo Black': 'display',
  'Source Sans 3': 'body', 'Geist': 'body', 'Inter': 'body', 'Space Grotesk': 'body', 'system-ui': 'body',
  'Geist Mono': 'mono', 'Space Mono': 'mono', 'JetBrains Mono': 'mono',
};

/** Retired: named nowhere in what ships (the card print path excepted, see above). */
const RETIRED = ['Geist', 'Geist Mono', 'Sora', 'Bricolage Grotesque'];

/** The first family of a font-family value, unquoted. */
function firstFamily(value) {
  const m = String(value).trim().match(/^(?:"([^"]+)"|'([^']+)'|([^,]+))/);
  return m ? (m[1] || m[2] || m[3]).trim() : '';
}

/** A font-family value in the brand's terms: the role its first family maps to, or the value as it was.
 *  A `var(--x, fallback)` keeps its variable and has its fallback mapped. */
function mapFamily(value) {
  const v = String(value).trim();
  const vm = v.match(/^var\(\s*(--[\w-]+)\s*,\s*([\s\S]*)\)$/);
  if (vm) return 'var(' + vm[1] + ', ' + mapFamily(vm[2]) + ')';
  const role = DESIGN_FONT_ROLE[firstFamily(v)];
  return role ? ROLES[role] : value;
}

/** Rewrite every font-family declaration and font shorthand family in a CSS text to the roles. */
function mapCss(css) {
  return css
    // A custom property that holds a font stack (--cr-font: "Geist", …) is a family too.
    // Never into itself: `--v2-font-display: "Epilogue"` inside a scope would become `var(--v2-font-display)`, a
    // cycle CSS treats as invalid, which leaves that scope with no font at all. A role re-declared is left as it is.
    .replace(/(--([\w-]*(?:font|mono|disp|body)[\w-]*)\s*:\s*)((?:"[^"]*"|'[^']*'|[^;}"'])+)/g, (m, head, name, v) => {
      if (!DESIGN_FONT_ROLE[firstFamily(v)]) return m;
      const r = mapFamily(v).trim();
      return r === 'var(--' + name + ')' ? m : head + r;
    })
    .replace(/font-family\s*:\s*((?:"[^"]*"|'[^']*'|[^;}"'])+)/g, (m, v) => { const r = mapFamily(v).trim(); return r === v.trim() ? m : 'font-family:' + r; })
    .replace(/(font\s*:\s*[^;}]*?)((?:"[^"]+"|'[^']+')(?:\s*,\s*(?:"[^"]+"|'[^']+'|[a-z-]+))*)(?=\s*[;}]|$)/gi,
      (m, head, fam) => DESIGN_FONT_ROLE[firstFamily(fam)] ? head + mapFamily(fam) : m);
}

module.exports = { ROLES, DESIGN_FONT_ROLE, RETIRED, firstFamily, mapFamily, mapCss };
