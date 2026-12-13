/* The redesign flag. The family and instructor portals show their v2 views by
   default (owner, 13 Dec 2026: "v2 for everyone"). `?design=v1` brings back the
   old view in this browser (kept in localStorage `ngg.design`); `?design=v2`
   returns to the default. Every v2 screen is a NEW view over the SAME controller
   and data, so the old views stay in the code as the fallback until the owner
   asks for them to be removed (docs/design/IMPLEMENTING-A-DESIGN.md). */
function nggDesign() {
  try {
    const q = new URLSearchParams(window.location.search).get("design");
    if (q === "v1") localStorage.setItem("ngg.design", "v1");
    if (q === "v2") localStorage.removeItem("ngg.design");
    return localStorage.getItem("ngg.design") === "v1" ? "v1" : "v2";
  } catch (_) { return "v2"; }
}
