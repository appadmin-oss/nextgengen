/* ================================================================
   NGG — About (/about)

   The public statement of the NGGC 2040 Human Capital Formation &
   Leadership Development Brief, in the redesign: the view is
   compiled from docs/design/site/about-v2.dc.html (AboutV2View) and
   its values are built by Sab2About in
   src/modules/site2/about-v2-app.jsx, every list from formation.jsx.

   The route id stays `about` and the page component stays AboutPage,
   so the registry, the nav, the palette and the sitemaps are
   unchanged. The design carries its own header and footer.
   ================================================================ */

function AboutPage() {
  return <Sab2About />;
}
