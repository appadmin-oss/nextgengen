'use strict';
const byId = id => document.getElementById(id);
const model = byId('model');
const target = byId('target');
const ticket = byId('ticket');
const paper = byId('paper');
const movie = byId('movie');
const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
const values = [0, 4, 8, 12];
let padding = 0;

function measure(value) {
  padding = value;
  ticket.style.boxSizing = model.value;
  ticket.style.paddingInline = value + 'px';
  const outside = ticket.getBoundingClientRect().width;
  const inside = paper.getBoundingClientRect().width;
  byId('setting').textContent = model.value + ' · padding ' + value + ' px per side';
  byId('reading').textContent = 'Outside ' + outside + ' px · content ' + inside + ' px';
  return outside;
}

function stopReplay() {
  movie.hidden = true;
  movie.removeAttribute('src');
  byId('stop').hidden = true;
}

function reset() {
  stopReplay();
  byId('controls').hidden = true;
  byId('feedback').textContent = '';
  byId('guess').value = '';
  measure(0);
}

function updateMotion() {
  stopReplay();
  byId('play').hidden = motion.matches;
  byId('manual').hidden = !motion.matches;
}

byId('trial').addEventListener('submit', event => {
  event.preventDefault();
  stopReplay();
  const outside = measure(Number(target.value));
  const matched = Number(byId('guess').value) === outside;
  const reason = model.value === 'content-box'
    ? 'Add both pads and both borders to 180.'
    : 'Both pads and borders fit inside the declared 180.';
  byId('feedback').textContent = (matched ? 'Your prediction matches. ' : 'Compare your prediction with the edges. ')
    + 'At ' + target.value + ' px padding per side, the outside measured ' + outside + ' px. ' + reason;
  byId('controls').hidden = false;
});
model.addEventListener('change', reset);
target.addEventListener('change', reset);
byId('step').addEventListener('click', () => {
  stopReplay();
  measure(values[(values.indexOf(padding) + 1) % values.length]);
});
byId('play').addEventListener('click', () => {
  if (motion.matches) return;
  movie.alt = model.value === 'content-box'
    ? 'Padding rises from 0 to 12 px. Outside width grows from 184 to 208 px. Content stays 180 px.'
    : 'Padding rises from 0 to 12 px. Outside width stays 180 px. Content narrows from 176 to 152 px.';
  movie.src = 'css-' + model.value + '.gif';
  movie.hidden = false;
  byId('stop').hidden = false;
});
byId('stop').addEventListener('click', () => {
  stopReplay();
  byId('play').focus();
});
byId('reading').setAttribute('aria-live', 'polite');
motion.addEventListener('change', updateMotion);
updateMotion();
reset();
