// Förloppsrad för tier 1: Bolån → Bostad → Inkomst → Hushåll → Skulder → Anmärkningar → Granska.
import { h } from '../dom.js';

/** stepper([{ id, label, done, error }], currentIndex, onSelect(index)) */
export function stepper(steps, current, onSelect) {
  return h('nav', { 'aria-label': 'Steg i grunduppgifterna' },
    h('ol', { class: 'stepper' }, steps.map((s, i) => h('li', {
      class: [i === current ? 'current' : '', s.done ? 'done' : '', s.error ? 'has-error' : ''].filter(Boolean).join(' '),
    }, h('button', {
      type: 'button',
      'aria-current': i === current ? 'step' : null,
      'aria-label': `Steg ${i + 1} av ${steps.length}: ${s.label}${s.done ? ', klart' : ''}${s.error ? ', behöver kompletteras' : ''}`,
      onclick: () => onSelect(i),
    }, `${i + 1}. ${s.label}`)))));
}
