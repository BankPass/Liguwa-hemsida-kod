// Kontaktförfrågan: kanal, bästa tid, ämne och ett kort meddelande (max 300 tecken).
// Används i Dela-flödet och under Mina delningar.
import { h, mount } from '../dom.js';
import { control } from './formFields.js';

export const CHANNELS = [{ v: 'telefon', l: 'Telefon' }, { v: 'mejl', l: 'Mejl' }, { v: 'bada', l: 'Båda' }];
export const BEST_TIMES = [{ v: 'formiddag', l: 'Förmiddag' }, { v: 'eftermiddag', l: 'Eftermiddag' }, { v: 'kvall', l: 'Kväll' }, { v: 'spelar_ingen_roll', l: 'Spelar ingen roll' }];
export const TOPICS = [{ v: 'bolan', l: 'Bolån' }, { v: 'sparande', l: 'Sparande' }, { v: 'pension', l: 'Pension' }, { v: 'hela', l: 'Hela relationen' }];
export const MAX_MESSAGE = 300;

const label = (list, v) => list.find((x) => x.v === v)?.l ?? v;

/** Standardval, med ämne förifyllt från "Vad du vill flytta". */
export function defaultContact(intentWhat = []) {
  const topics = (intentWhat || []).filter((t) => TOPICS.some((x) => x.v === t));
  return { channel: 'telefon', bestTime: 'spelar_ingen_roll', topics: topics.length ? topics : ['bolan'], message: '' };
}

/** "Telefon · eftermiddag · bolån, sparande" */
export function contactSummary(c) {
  if (!c) return '';
  return [label(CHANNELS, c.channel), label(BEST_TIMES, c.bestTime).toLowerCase(), c.topics.map((t) => label(TOPICS, t).toLowerCase()).join(', ')].join(' · ');
}

export const contactError = (c) => (!c.topics?.length ? 'Välj minst ett ämne.' : String(c.message || '').length > MAX_MESSAGE ? `Max ${MAX_MESSAGE} tecken.` : '');

/** Fälten. state muteras; onChange() anropas vid varje ändring. */
export function contactFields(state, { idPrefix = 'cr', onChange = () => {} } = {}) {
  const wrap = h('div', { class: 'stack contact-fields' });
  const err = h('p', { class: 'err', id: `${idPrefix}-err`, 'aria-live': 'polite' });
  const refresh = () => { err.textContent = contactError(state); onChange(); };
  const channel = control({ type: 'radio', label: 'Hur vill du bli kontaktad?', options: CHANNELS, required: true }, { id: `${idPrefix}-channel`, value: state.channel, onChange: (v) => { state.channel = v; refresh(); } });
  const time = control({ type: 'radio', label: 'Bästa tid', options: BEST_TIMES, required: true }, { id: `${idPrefix}-time`, value: state.bestTime, onChange: (v) => { state.bestTime = v; refresh(); } });
  const topics = control({ type: 'chips', label: 'Vad gäller det?', options: TOPICS, required: true, help: 'Förifyllt från det du har valt under "Vad du vill flytta".' }, { id: `${idPrefix}-topics`, value: state.topics, onChange: (v) => { state.topics = v; refresh(); } });
  const count = h('span', { class: 'tiny muted', id: `${idPrefix}-count`, 'aria-live': 'polite' });
  const ta = h('textarea', { id: `${idPrefix}-message`, class: 'input', rows: 3, maxlength: MAX_MESSAGE, 'aria-describedby': `${idPrefix}-count`, placeholder: 'T.ex. ring gärna efter kl. 16.' });
  ta.value = state.message || '';
  const updCount = () => { count.textContent = `${ta.value.length} av ${MAX_MESSAGE} tecken`; };
  ta.addEventListener('input', () => { state.message = ta.value; updCount(); refresh(); });
  updCount();
  mount(wrap, channel.el, time.el, topics.el,
    h('div', { class: 'field' }, h('label', { for: `${idPrefix}-message` }, 'Meddelande till banken ', h('span', { class: 'muted' }, '(valfritt)')), ta, count),
    err);
  err.textContent = contactError(state);
  return wrap;
}
