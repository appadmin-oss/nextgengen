'use strict';
const ink = document.getElementById('ink');
const ground = document.getElementById('ground');
const prediction = document.getElementById('prediction');
const sample = document.getElementById('sample');
const result = document.getElementById('result');

function luminance(hex) {
  const digits = hex.slice(1);
  const full = digits.length === 3 ? [...digits].map(d => d+d).join('') : digits;
  const channels = full.match(/../g).map(pair => parseInt(pair, 16) / 255);
  const [r,g,b] = channels.map(s => s <= 0.04045 ? s/12.92 : ((s+0.055)/1.055)**2.4);
  return 0.2126*r + 0.7152*g + 0.0722*b;
}

function updateSample() {
  result.textContent = '';
  prediction.value = '';
  sample.hidden = !ink.validity.valid || !ground.validity.valid;
  if (!sample.hidden) {
    sample.style.color = ink.value;
    sample.style.backgroundColor = ground.value;
  }
}

ink.addEventListener('input', updateSample);
ground.addEventListener('input', updateSample);
prediction.addEventListener('change', () => { result.textContent = ''; });
document.getElementById('pair').addEventListener('submit', event => {
  event.preventDefault();
  const a = luminance(ink.value), b = luminance(ground.value);
  const ratio = (Math.max(a,b)+0.05) / (Math.min(a,b)+0.05);
  const passes = ratio >= 4.5;
  const correct = prediction.value === (passes ? 'pass' : 'fail');
  const digits = !passes && Number(ratio.toFixed(2)) >= 4.5 ? 5 : 2;
  result.textContent = (correct ? 'Your prediction matches. ' : 'Compare the measured pair. ')
    + ratio.toFixed(digits) + ' to 1. '
    + (passes ? 'This pair meets the target. Read the state word with colour covered.'
              : 'This pair is below 4.5. Increase the difference between the ink and its background, then measure again.');
});
updateSample();
