// Delade vy-hjälpare: laddning, fel, flash-meddelanden och sidrubrik.
import { h } from './dom.js';

let flashMsg = null;
export const setFlash = (m) => { flashMsg = m; };
export const takeFlash = () => { const m = flashMsg; flashMsg = null; return m; };

let shellDirty = false;
export const invalidateShell = () => { shellDirty = true; };
export const consumeShellDirty = () => { const d = shellDirty; shellDirty = false; return d; };

export const DEBUG = new URLSearchParams(location.search).has('debug');

export function skeleton() {
  return h('div', { class: 'skeleton', 'aria-busy': 'true', 'aria-label': 'Laddar' },
    h('div', { class: 'sk sk-title' }), h('div', { class: 'sk sk-line' }), h('div', { class: 'sk sk-card' }), h('div', { class: 'sk sk-card' }));
}

export function errorPanel(err, retry) {
  return h('div', { class: 'card error-panel', role: 'alert' },
    h('h2', { class: 'h-section' }, 'Något gick fel'),
    h('p', null, err?.message || 'Det gick inte att hämta dina uppgifter.'),
    retry ? h('button', { type: 'button', class: 'btn btn-primary', onclick: retry }, 'Försök igen') : null);
}

export function pageHead(eyebrow, title, lead) {
  return h('header', { class: 'page-head' },
    eyebrow ? h('p', { class: 'eyebrow' }, eyebrow) : null,
    h('h1', null, title),
    lead ? h('p', { class: 'lead' }, lead) : null);
}

export function alertBox(kind, iconEl, ...children) {
  return h('div', { class: `alert alert-${kind}`, role: kind === 'danger' ? 'alert' : null }, iconEl, h('div', null, ...children));
}

/** Kör en async-knappåtgärd med spinner och låst knapp. */
export async function busy(btn, fn, label = null) {
  const prev = [...btn.childNodes];
  btn.disabled = true;
  btn.setAttribute('aria-busy', 'true');
  btn.replaceChildren(h('span', { class: 'inline-spin', 'aria-hidden': 'true' }), label || btn.textContent);
  try { return await fn(); } finally {
    btn.disabled = false;
    btn.removeAttribute('aria-busy');
    btn.replaceChildren(...prev);
  }
}
