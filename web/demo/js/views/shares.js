// 3.5 Mina delningar. Återkalla är lika enkelt som att dela (GDPR art. 7.3).
import { h, mount } from '../dom.js';
import api from '../api/index.js';
import * as fmt from '../format.js';
import { confirmDialog, openModal } from '../components/modal.js';
import { contactError, contactFields, contactSummary, defaultContact } from '../components/contactForm.js';
import { toast } from '../components/toast.js';
import { skeleton, errorPanel, pageHead, busy } from '../ui.js';

const TIER_NAMES = { tier1: 'Grunduppgifter', tier2: 'Mer om din ekonomi', tier3: 'Bra att ha' };

/** Dialog: be banken kontakta mig. Resolvar true om förfrågan skickades. */
function askContact(s) {
  const state = defaultContact(s.contactRequest?.topics);
  const errBox = h('p', { class: 'err', 'aria-live': 'polite' });
  const m = openModal({
    title: `Be ${s.bank.name} kontakta dig`,
    body: h('div', { class: 'stack' }, h('p', { class: 'small' }, 'Banken ser att du vill bli kontaktad, hur och när.'), contactFields(state, { idPrefix: `cr-${s.id.slice(0, 8)}` }), errBox),
    actions: [
      { label: 'Avbryt', variant: 'ghost', value: false },
      { label: 'Skicka', variant: 'primary', onClick: async (close, e) => {
        const msg = contactError(state);
        if (msg) { errBox.textContent = msg; return; }
        try {
          await busy(e.currentTarget, () => api.shares.requestContact(s.id, { ...state, message: state.message?.trim() || null }), 'Skickar…');
          close(true);
        } catch (err) { errBox.textContent = err.message; }
      } },
    ],
  });
  return m.result.then((v) => v === true);
}

function auditLog() {
  const body = h('div', { class: 'fold-body' }, h('p', { class: 'small' }, 'Hämtar…'));
  const det = h('details', { class: 'fold' }, h('summary', null, 'Aktivitetslogg'), body);
  let loaded = false;
  det.addEventListener('toggle', async () => {
    if (!det.open || loaded) return;
    try {
      const log = await api.audit.list();
      loaded = true;
      mount(body,
        h('p', { class: 'small' }, 'Allt som har hänt med ditt pass. Loggen kan inte ändras i efterhand.'),
        log.length ? h('ul', { class: 'log' }, log.map((e) => h('li', null,
          h('time', { datetime: e.at }, fmt.dateTime(e.at)),
          h('span', null, h('b', null, e.action), e.detail ? h('span', { class: 'muted' }, ` – ${e.detail}`) : null)))) : h('p', null, 'Inga händelser ännu.'));
    } catch (e) {
      mount(body, h('p', { class: 'err' }, e.message), h('button', { type: 'button', class: 'btn btn-ghost btn-sm', onclick: () => { det.open = false; det.open = true; } }, 'Försök igen'));
    }
  });
  return det;
}

export default async function sharesView(container, ctx) {
  mount(container, skeleton());
  let list;
  try {
    list = await api.shares.list();
  } catch (e) {
    if (ctx.isCurrent()) mount(container, errorPanel(e, () => sharesView(container, ctx)));
    return;
  }
  if (!ctx.isCurrent()) return;

  const card = (s) => {
    const active = s.status === 'active';
    const revokeBtn = active ? h('button', { type: 'button', class: 'btn btn-danger btn-sm', onclick: async () => {
      const ok = await confirmDialog({
        title: `Återkalla delningen med ${s.bank.name}?`,
        message: 'Vi meddelar banken och ber den radera uppgifterna. Banken får inga nya uppgifter från ditt pass.',
        confirmLabel: 'Återkalla', danger: true,
      });
      if (!ok) return;
      try {
        await busy(revokeBtn, () => api.consent.revoke(s.consentId), 'Återkallar…');
        toast(`Delningen med ${s.bank.name} är återkallad`);
        sharesView(container, ctx);
      } catch (e) { toast(e.message, { type: 'error' }); }
    } }, 'Återkalla') : null;

    const reload = () => sharesView(container, ctx);
    const crBox = active ? h('div', { class: 'contact-box' },
      s.contactRequest
        ? [h('p', { class: 'small', style: { margin: 0 } }, h('b', null, 'Du vill bli kontaktad: '), contactSummary(s.contactRequest)),
          h('button', { type: 'button', class: 'link-btn small', onclick: async (e) => {
            try { await busy(e.currentTarget, () => api.shares.cancelContact(s.id), 'Avbryter…'); toast(`Kontaktförfrågan till ${s.bank.name} är avbruten`); reload(); } catch (err) { toast(err.message, { type: 'error' }); }
          } }, 'Avbryt kontaktförfrågan')]
        : [h('p', { class: 'small muted', style: { margin: 0 } }, 'Ingen kontaktförfrågan. Banken kan ändå höra av sig om de har ett erbjudande.'),
          h('button', { type: 'button', class: 'link-btn small', onclick: async () => { if (await askContact(s)) { toast(`${s.bank.name} ser att du vill bli kontaktad`); reload(); } } }, 'Be banken kontakta mig')]) : null;
    const events = (s.events || []).length ? h('div', { class: 'bank-events' },
      h('p', { class: 'col-label' }, `Från ${s.bank.name}`),
      h('ul', { class: 'log' }, s.events.slice().reverse().map((ev) => h('li', null, h('time', { datetime: ev.at }, fmt.dateTime(ev.at)), h('span', null, ev.text))))) : null;

    return h('article', { class: 'card', 'aria-label': `Delning med ${s.bank.name}` },
      h('div', { class: 'card-head' },
        h('div', { class: 'bank-name' },
          h('span', { class: 'bank-logo', style: { background: s.bank.color || 'var(--charcoal)' }, 'aria-hidden': 'true' }, s.bank.initials || '?'),
          h('div', null, h('h2', { class: 'h4', style: { margin: 0, fontSize: '17px' } }, s.bank.name),
            h('span', { class: 'tiny muted' }, `Delat ${fmt.dateTime(s.sharedAt)}`))),
        active ? h('span', { class: 'badge badge-ok' }, 'Aktiv') : h('span', { class: 'badge badge-muted' }, `Återkallad ${fmt.dateTime(s.revokedAt)}`)),
      h('dl', { class: 'kv' },
        h('dt', null, 'Sektioner'), h('dd', null, ['Identitet och kontakt', ...s.tiers.map((t) => TIER_NAMES[t])].join(', ') + (s.household ? ', hushåll' : '')),
        h('dt', null, 'Dokument'), h('dd', null, s.documents.length ? s.documents.join(', ') : 'Inga'),
        h('dt', null, 'Samtycke'), h('dd', null, `version ${s.textVersion}`),
        h('dt', null, 'Uppgifter'), h('dd', null, `${s.fields.length} st`)),
      crBox,
      events,
      active ? h('div', { class: 'row', style: { justifyContent: 'flex-end', marginTop: '14px' } }, revokeBtn) : null);
  };

  const active = list.filter((s) => s.status === 'active');
  const old = list.filter((s) => s.status !== 'active');

  mount(container,
    pageHead('Mina delningar', 'Mina delningar', 'Här ser du vilka banker som har fått ditt pass och vad de fick. Du kan återkalla när som helst.'),
    h('div', { class: 'stack-lg' },
      list.length ? null : h('div', { class: 'card empty-state' },
        h('p', null, 'Du har inte delat ditt pass med någon bank ännu.'),
        h('a', { class: 'btn btn-primary', href: '#/dela' }, 'Dela med banker')),
      active.length ? h('section', { class: 'stack', 'aria-label': 'Aktiva delningar' }, active.map(card)) : null,
      old.length ? h('section', { class: 'stack', 'aria-labelledby': 'hist' }, h('h2', { id: 'hist', class: 'h-section', style: { fontSize: '22px' } }, 'Historik'), old.map(card)) : null,
      list.length ? h('div', null, h('a', { class: 'btn btn-ghost', href: '#/dela' }, 'Dela igen')) : null,
      auditLog()));
}
