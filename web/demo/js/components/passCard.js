// Passhuvudet: ljust paper-kort med plommonfärgad rygg, guilloche och MRZ-rad.
import { h } from '../dom.js';
import * as fmt from '../format.js';
import { sourceBadge } from './sourceBadge.js';

const ASCII = { Å: 'A', Ä: 'A', Ö: 'O', É: 'E', Ü: 'U', Æ: 'AE', Ø: 'O' };
const mrzName = (s) => String(s || '').toUpperCase().replace(/[ÅÄÖÉÜÆØ]/g, (c) => ASCII[c]).replace(/[^A-Z]+/g, '<');

/** MRZ-rader. Innehåller passnummer och utfärdandedatum, aldrig personnummer. */
export function mrzLines(name, passNo, issuedAt) {
  const parts = String(name || '').trim().split(/\s+/);
  const last = parts.length > 1 ? parts[parts.length - 1] : parts[0];
  const first = parts.length > 1 ? parts.slice(0, -1).join(' ') : '';
  const l1 = `P<LGW<<FINANSPASS<<${mrzName(last)}<${mrzName(first)}`.padEnd(44, '<').slice(0, 44);
  const d = issuedAt ? new Date(issuedAt) : new Date();
  const yymmdd = `${String(d.getFullYear()).slice(2)}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
  const l2 = `${passNo}<<<SWE<${yymmdd}<<FP0`.padEnd(42, '<') + '04';
  return [l1, l2];
}

export function passCard({ identity, contact, passNo, issuedAt, onEditContact }) {
  const age = fmt.ageFrom(identity?.birthDate);
  const initials = String(identity?.name || '?').split(/\s+/).map((x) => x[0]).slice(0, 2).join('');
  let shown = false;
  const pnrEl = h('span', { class: 'mono', id: 'pnr-value' }, fmt.maskPnr(identity?.personnummer));
  const toggle = h('button', {
    type: 'button', class: 'pnr-toggle', 'aria-controls': 'pnr-value', 'aria-pressed': 'false',
    onclick: () => {
      shown = !shown;
      pnrEl.textContent = shown ? identity.personnummer : fmt.maskPnr(identity?.personnummer);
      toggle.textContent = shown ? 'Dölj' : 'Visa';
      toggle.setAttribute('aria-pressed', String(shown));
      toggle.setAttribute('aria-label', shown ? 'Dölj personnummer' : 'Visa personnummer');
    },
    'aria-label': 'Visa personnummer',
  }, 'Visa');
  const [l1, l2] = mrzLines(identity?.name, passNo, issuedAt);

  return h('section', { class: 'pp-card', 'aria-label': 'Ditt pass' },
    h('div', { class: 'pp-top' },
      h('b', null, 'Finansiellt pass'),
      h('span', { class: 'mono' }, `Nr ${passNo}`)),
    h('div', { class: 'pp-id' },
      h('div', { class: 'pp-photo', 'aria-hidden': 'true' }, initials),
      h('div', null,
        h('p', { class: 'pp-name' }, identity?.name || '–'),
        h('div', { class: 'pp-meta' },
          age != null ? h('span', null, h('span', { class: 'mono' }, `${age} år`), ' ', h('span', { class: 'badge badge-derived', style: { color: '#7A3150', borderColor: '#A0466C' } }, 'Uträknat')) : null,
          h('span', null, 'Personnummer ', pnrEl, ' ', toggle),
          sourceBadge('bankid')))),
    h('div', { class: 'pp-contact' },
      h('div', null, h('span', { class: 'k' }, 'E-post'), h('span', { class: 'v' }, contact?.email || 'Saknas')),
      h('div', null, h('span', { class: 'k' }, 'Telefon'), h('span', { class: 'v' }, contact?.phone || 'Saknas')),
      h('div', { style: { justifySelf: 'start' } }, h('a', { href: '#/konto', class: 'small', onclick: onEditContact }, 'Ändra kontaktuppgifter'))),
    h('div', { class: 'pp-mrz', 'aria-hidden': 'true' }, l1, h('br'), l2));
}
