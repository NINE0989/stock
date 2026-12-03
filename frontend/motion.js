// Keep geometry consistent even when switching between 7, 30 and 90 samples.
export function resample(values, count = 90) {
  return Array.from({length: count}, (_, i) => {
    const position = i / (count - 1) * (values.length - 1);
    const left = Math.floor(position), right = Math.min(left + 1, values.length - 1);
    return values[left] + (values[right] - values[left]) * (position - left);
  });
}
export function chartCoordinates(values) {
  const min = Math.min(...values), span = Math.max(...values) - min || 1;
  return resample(values).map((value, i) => [18 + i / 89 * 764, 242 - (value - min) / span * 224]);
}
export function interpolateCoordinates(from, to, progress) {
  return to.map(([x, y], i) => [x, from[i][1] + (y - from[i][1]) * progress]);
}
export const reducedMotion = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : {matches: true};
const active = new WeakMap();
// Only visual layers animate; assistive technology receives the final value once.
export function transitionValue(element, value, kind = 'text') {
  const next = String(value), previous = element.dataset.value ?? element.textContent;
  active.get(element)?.();
  element.dataset.value = next;
  if (previous === next || reducedMotion.matches || !previous || previous === '—') {
    element.textContent = next; return;
  }
  const animations = [];
  const accessible = document.createElement('span');
  accessible.className = 'sr-only'; accessible.textContent = next;
  // The final string alone determines layout. Outgoing text must never size a
  // grid track or add padding that disappears when the animation finishes.
  const sizer = document.createElement('span');
  sizer.className = 'motion-sizer'; sizer.textContent = next;
  sizer.setAttribute('aria-hidden', 'true');
  const visual = document.createElement('span');
  visual.className = kind === 'number' ? 'scoreboard' : 'text-transition';
  visual.setAttribute('aria-hidden', 'true');
  function layer(text, className) {
    const span = document.createElement('span'); span.className = className; span.textContent = text; return span;
  }
  const timing = {duration: kind === 'number' ? 420 : 300, easing: 'cubic-bezier(.22,1,.36,1)', fill: 'both'};
  if (kind === 'number') {
    const width = Math.max(previous.length, next.length);
    const oldChars = previous.padStart(width, ' '), newChars = next.padStart(width, ' ');
    for (let i = 0; i < width; i++) {
      const slot = layer('', 'score-slot');
      const old = layer(oldChars[i] === ' ' ? '\u00a0' : oldChars[i], 'score-old');
      const incoming = layer(newChars[i] === ' ' ? '\u00a0' : newChars[i], 'score-new');
      slot.append(old, incoming); visual.append(slot);
      if (oldChars[i] !== newChars[i]) {
        const options = {...timing, delay: Math.min(70, (width - i - 1) * 9)};
        animations.push(old.animate([{transform:'rotateX(0deg)',opacity:1},{transform:'rotateX(-85deg)',opacity:0}], options));
        animations.push(incoming.animate([{transform:'rotateX(85deg)',opacity:0},{transform:'rotateX(0deg)',opacity:1}], options));
      } else old.style.visibility = 'hidden';
    }
  } else {
    const old = layer(previous, 'text-old'), incoming = layer(next, 'text-new');
    visual.append(old, incoming);
    animations.push(old.animate([{opacity:1,transform:'translateY(0)'},{opacity:0,transform:'translateY(-5px)'}],timing));
    animations.push(incoming.animate([{opacity:0,transform:'translateY(5px)'},{opacity:1,transform:'translateY(0)'}],timing));
  }
  // Anchor overlays to the CONTENT box, not the decorated badge's padding box.
  // This keeps animated and settled glyphs at exactly the same inset/baseline.
  const stage = document.createElement('span');
  stage.className = 'motion-stage';
  stage.append(accessible, sizer, visual);
  element.classList.add('motion-value');
  element.replaceChildren(stage);
  const finish = () => {
    if (active.get(element) !== finish) return;
    active.delete(element); animations.forEach(animation => animation.cancel());
    visual.remove();
    sizer.classList.add('settled');
  };
  active.set(element, finish);
  Promise.all(animations.map(animation => animation.finished)).then(finish).catch(() => {});
  if (!animations.length) finish();
}
