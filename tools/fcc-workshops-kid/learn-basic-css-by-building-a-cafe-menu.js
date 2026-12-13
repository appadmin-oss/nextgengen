/* NGG's wording for the Café Menu workshop (tools/fcc-workshops-kid/apply.js puts it in assets/workshops/).
   Owner: the NGG owner. Version date: 12 Dec 2026.

   One step only. freeCodeCamp's step 1 begins "As you learned in the last few steps of the Cat Photo App" — a
   workshop NGG no longer hosts (owner, 12 Dec 2026: "I do not want the cat photo app"; tools/fcc-workshops.js
   LEFT_OUT). The Café Menu is now the first web workshop, so its first step stands on its own. Every other step
   keeps freeCodeCamp's words (null). */
'use strict';
const STEPS = 91;
const steps = new Array(STEPS).fill(null);
steps[0] = 'Every web page starts with the same basic structure. You build it first, then put your café menu inside it.\n\n'
  + 'Add the `<!DOCTYPE html>` tag, and an `html` element with a `lang` attribute of `en`.';
module.exports = {
  steps,
  /* Its original words would send a child to the Cat Photo App, which is not here: "The original words" is not
     offered on step 1. The credit line says the step was reworded, and links freeCodeCamp's original. */
  hideOriginal: [1],
  changes: 'Step 1 reworded so it does not point to a workshop NGG does not host; checks run in NGG’s own sandbox.',
};
