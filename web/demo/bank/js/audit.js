// Bankens logg (bara teamledare): vem som öppnat, visat personnummer, öppnat dokument, exporterat,
// ändrat status och bekräftat radering. Kan filtreras.
import { h, mount } from '../../js/dom.js';
import * as fmt from '../../js/format.js';
import { bank } from './api.js';
import { replaceQuery } from './nav.js';

export default async function auditView(container, ctx) {
  const state = { action: ctx.query.action || '', userId: ctx.query.userId || '' };
  const tableSlot = h('div', { class: 'inbox-table-wrap' });
  const filters = h('div', { class: 'inbox-filters card' });
  mount(container,
    h('header', { class: 'page-head' }, h('p', { class: 'eyebrow' }, 'Teamledare'), h('h1', null, 'Logg'),
      h('p', { class: 'lead' }, 'Allt er bank har gjort med delade pass. Loggen kan inte ändras i efterhand.')),
    filters, tableSlot);
  let built = false;
  async function load() {
    replaceQuery('/logg', state);
    let d;
    try { d = await bank.audit(state); } catch (e) { mount(tableSlot, h('p', { class: 'err' }, e.message)); return; }
    if (!ctx.isCurrent()) return;
    if (!built) {
      built = true;
      const sel = (id, label, opts, key) => {
        const s = h('select', { id, class: 'select select-sm' }, opts.map(([v, l]) => h('option', { value: v }, l)));
        s.value = state[key];
        s.addEventListener('change', () => { state[key] = s.value; load(); });
        return h('div', { class: 'field field-sm' }, h('label', { for: id }, label), s);
      };
      mount(filters,
        sel('a-action', 'Händelse', [['', 'Alla händelser'], ...d.actions.map((a) => [a, a])], 'action'),
        sel('a-user', 'Handläggare', [['', 'Alla'], ...d.users.map((u) => [u.userId, u.name])], 'userId'));
    }
    mount(tableSlot, d.items.length ? h('table', { class: 'inbox-table audit-table' },
      h('thead', null, h('tr', null, h('th', null, 'Tid'), h('th', null, 'Handläggare'), h('th', null, 'Händelse'), h('th', null, 'Kund'), h('th', null, 'Detalj'))),
      h('tbody', null, d.items.map((r) => h('tr', null,
        h('td', { class: 'mono' }, fmt.dateTime(r.at)), h('td', null, r.user || '–'), h('td', null, h('b', null, r.action)),
        h('td', null, r.customer || '–'), h('td', { class: 'small muted' }, r.detail || '')))))
      : h('div', { class: 'card empty-state' }, h('p', null, 'Inga händelser matchar filtret.')));
  }
  await load();
}
