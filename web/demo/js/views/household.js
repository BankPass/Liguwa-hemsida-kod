// 3.6 Hushåll och partner. Partnern loggar in med eget BankID och väljer själv vad som delas.
// Du kan aldrig fylla i eller ändra din partners uppgifter.
import { h, mount } from '../dom.js';
import { icon } from '../icons.js';
import api from '../api/index.js';
import * as fmt from '../format.js';
import { sectionById, HOUSEHOLD_SHAREABLE } from '../sections.js';
import { householdGross } from '../derive.js';
import { validateContactInput } from '../validate.js';
import { fieldRow, neutralLabel } from '../components/fieldRow.js';
import { partnerOnly } from '../assets.js';
import { ASSET_FIELDS } from '../sections.js';
import { assetRow } from '../components/assetCard.js';
import { confirmDialog } from '../components/modal.js';
import { toast } from '../components/toast.js';
import { skeleton, errorPanel, pageHead, busy } from '../ui.js';

const RELATIONS = [{ v: 'sambo', l: 'Sambo' }, { v: 'gift', l: 'Gift' }, { v: 'registrerad_partner', l: 'Registrerad partner' }];
const relLabel = (v) => RELATIONS.find((r) => r.v === v)?.l || v;
const INFO = 'Din partner loggar in med eget BankID och väljer själv vad som delas med dig och bankerna. Du kan aldrig fylla i din partners inkomst.';

function companyCard() {
  return h('section', { class: 'card card-disabled', 'aria-labelledby': 'co-title', 'aria-disabled': 'true' },
    h('div', { class: 'row', style: { gap: '12px' } },
      h('span', { style: { color: 'var(--ink-soft)' } }, icon('building')),
      h('div', null, h('h2', { id: 'co-title', class: 'h4', style: { margin: 0, fontSize: '17px' } }, 'Koppla ditt företag'),
        h('p', { class: 'small', style: { margin: 0 } }, 'Kommer senare.'))),
  );
}

export default async function householdView(container, ctx) {
  mount(container, skeleton());
  let hh, pass;
  try {
    [hh, pass] = await Promise.all([api.household.get(), api.passport.get()]);
  } catch (e) {
    if (ctx.isCurrent()) mount(container, errorPanel(e, () => householdView(container, ctx)));
    return;
  }
  if (!ctx.isCurrent()) return;
  const reload = () => householdView(container, ctx);
  const head = pageHead('Hushåll och partner', 'Hushåll och partner', 'Har ni bolånet tillsammans? Koppla ihop era pass. Var och en fyller i sina egna uppgifter och väljer själv vad som delas.');
  let content;

  // ---------- 1. Ingen partner ----------
  if (hh.status === 'none') {
    const contactIn = h('input', { class: 'input', id: 'inv-contact', type: 'text', autocomplete: 'off', inputmode: 'email', 'aria-describedby': 'inv-contact-err', placeholder: 'namn@exempel.se eller 070-123 45 67' });
    const contactErr = h('p', { class: 'err', id: 'inv-contact-err', 'aria-live': 'polite' });
    let relation = null;
    const relErr = h('p', { class: 'err', id: 'inv-rel-err', 'aria-live': 'polite' });
    const relChips = h('div', { class: 'chips' }, RELATIONS.map((r, i) => {
      const inp = h('input', { type: 'radio', name: 'relation', id: i ? `rel-${i}` : 'rel', value: r.v });
      inp.addEventListener('change', () => { relation = r.v; relErr.textContent = ''; });
      return h('label', { class: 'fchip' }, inp, r.l);
    }));
    contactIn.addEventListener('blur', () => { if (contactIn.value) contactErr.textContent = validateContactInput(contactIn.value); });
    contactIn.addEventListener('input', () => { if (contactErr.textContent) contactErr.textContent = validateContactInput(contactIn.value); });
    const btn = h('button', { type: 'submit', class: 'btn btn-primary' }, 'Skicka inbjudan');
    const form = h('form', { class: 'stack', novalidate: true },
      h('div', { class: 'field' }, h('label', { for: 'inv-contact' }, 'Din partners e-post eller mobilnummer'), contactIn, contactErr),
      h('fieldset', { class: 'field', 'aria-describedby': 'inv-rel-err' }, h('legend', { class: 'label', style: { marginBottom: '6px' } }, 'Ni är'), relChips, relErr),
      h('div', { class: 'alert alert-info' }, icon('info'), h('p', null, INFO)),
      h('div', null, btn));
    form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const ce = validateContactInput(contactIn.value);
      contactErr.textContent = ce;
      relErr.textContent = relation ? '' : 'Välj hur ni är kopplade.';
      if (ce) { contactIn.setAttribute('aria-invalid', 'true'); contactIn.focus(); return; }
      if (!relation) { relChips.querySelector('input').focus(); return; }
      try {
        await busy(btn, () => api.household.invite({ contact: contactIn.value, relation }), 'Skickar…');
        toast('Inbjudan skickad');
        reload();
      } catch (er) { toast(er.message, { type: 'error' }); }
    });
    content = h('section', { class: 'card card-hero', 'aria-labelledby': 'inv-title' },
      h('h2', { id: 'inv-title', class: 'h-section', style: { fontSize: '24px' } }, 'Bjud in din partner'), form);
  }

  // ---------- 2. Inbjudan skickad ----------
  else if (hh.status === 'invited') {
    const inv = hh.invite;
    const resend = h('button', { type: 'button', class: 'btn btn-ghost btn-sm', onclick: async () => {
      try { await busy(resend, () => api.household.resendInvite(), 'Skickar…'); toast('Inbjudan skickad igen'); reload(); } catch (e) { toast(e.message, { type: 'error' }); }
    } }, 'Skicka igen');
    const cancel = h('button', { type: 'button', class: 'btn btn-danger btn-sm', onclick: async () => {
      const ok = await confirmDialog({ title: 'Avbryta inbjudan?', message: 'Länken i inbjudan slutar fungera.', confirmLabel: 'Avbryt inbjudan', cancelLabel: 'Behåll', danger: true });
      if (!ok) return;
      try { await api.household.cancelInvite(); toast('Inbjudan avbruten'); reload(); } catch (e) { toast(e.message, { type: 'error' }); }
    } }, 'Avbryt inbjudan');
    const sim = h('button', { type: 'button', class: 'btn btn-primary', onclick: async () => {
      try { await busy(sim, () => api.household.accept(), 'Partnern loggar in…'); toast('Ni är kopplade'); reload(); } catch (e) { toast(e.message, { type: 'error' }); }
    } }, 'Simulera att partnern accepterar');
    content = h('section', { class: 'card card-hero', 'aria-labelledby': 'inv-title' },
      h('div', { class: 'card-head' }, h('h2', { id: 'inv-title', class: 'h-section', style: { fontSize: '24px', margin: 0 } }, 'Inbjudan skickad'), h('span', { class: 'badge badge-warn' }, 'Väntar på svar')),
      h('dl', { class: 'kv' },
        h('dt', null, inv.via === 'email' ? 'E-post' : 'Mobil'), h('dd', null, inv.contact),
        h('dt', null, 'Relation'), h('dd', null, relLabel(inv.relation)),
        h('dt', null, 'Skickad'), h('dd', null, fmt.dateTime(inv.sentAt)),
        inv.resentAt ? [h('dt', null, 'Skickad igen'), h('dd', null, fmt.dateTime(inv.resentAt))] : null),
      h('p', { class: 'small', style: { marginTop: '14px' } }, INFO),
      h('div', { class: 'row' }, resend, cancel),
      api.prefs.mode() === '0A' ? h('div', { class: 'alert', style: { marginTop: '18px' } }, icon('info'),
        h('div', null, h('p', null, h('b', null, 'Testläge. '), 'Simulera att din partner loggar in med eget BankID och accepterar. Partnern får en egen profil med egna grunduppgifter.'),
          h('div', { style: { marginTop: '10px' } }, sim))) : null);
  }

  // ---------- 3. Kopplad ----------
  else {
    const p = hh.partner;
    const mine = new Set(hh.mySharedSections);
    const theirs = new Set(p.sharedSections);
    const myParts = pass.passport.tier1['mortgage.parts']?.value || [];
    const theirParts = p.data?.bolan?.['mortgage.parts']?.value || [];
    const myIds = new Set(myParts.map((x) => x.id));
    const joint = myParts.filter((x) => x.ownership === 'joint');
    const jointConfirmed = joint.filter((x) => theirParts.some((t) => t.id === x.id));
    const ownInc = pass.passport.tier1['income.ownGrossYearly']?.value;
    const theirInc = p.data?.inkomst?.['income.ownGrossYearly']?.value;

    const mySwitch = (sid) => {
      const s = sectionById(sid);
      const id = `my-${sid}`;
      const input = h('input', { type: 'checkbox', id, role: 'switch', checked: mine.has(sid) });
      input.addEventListener('change', async () => {
        if (input.checked) mine.add(sid); else mine.delete(sid);
        input.disabled = true;
        try { await api.household.setSharedSections([...mine]); toast(input.checked ? `Du delar ${s.title.toLowerCase()} med ${p.name}` : `Du delar inte längre ${s.title.toLowerCase()}`); }
        catch (e) { input.checked = !input.checked; if (input.checked) mine.add(sid); else mine.delete(sid); toast(e.message, { type: 'error' }); }
        input.disabled = false;
      });
      return h('label', { class: 'switch', for: id }, h('span', { class: 'switch-label' }, h('b', null, s.title)), input, h('span', { class: 'track', 'aria-hidden': 'true' }));
    };

    const theirRow = (sid) => {
      const s = sectionById(sid);
      const on = theirs.has(sid);
      if (api.prefs.mode() !== '0A') return h('div', { class: 'switch' }, h('span', { class: 'switch-label' }, h('b', null, s.title)), on ? h('span', { class: 'badge badge-ok' }, 'Delas') : h('span', { class: 'badge badge-muted' }, 'Delas inte'));
      const id = `their-${sid}`;
      const input = h('input', { type: 'checkbox', id, role: 'switch', checked: on });
      input.addEventListener('change', async () => {
        if (input.checked) theirs.add(sid); else theirs.delete(sid);
        try { await api.household.simulatePartnerSharing([...theirs]); reload(); } catch (e) { toast(e.message, { type: 'error' }); }
      });
      return h('label', { class: 'switch', for: id }, h('span', { class: 'switch-label' }, h('b', null, s.title), h('small', null, 'Simulerat – i verkligheten väljer partnern')), input, h('span', { class: 'track', 'aria-hidden': 'true' }));
    };

    const jointAssets = ASSET_FIELDS.flatMap(({ section, field }) => (pass.passport[section.tier]?.[field.key]?.value || [])
      .filter((it) => it.ownership === 'joint').map((item) => ({ field, item })));
    const partnerRows = [];
    for (const [sid, fs] of Object.entries(p.data || {})) {
      const s = sectionById(sid);
      for (const f of s.fields) {
        const fld = fs[f.key];
        if (!fld) continue;
        if (f.key === 'mortgage.parts') {
          const only = fld.value.filter((x) => !(x.ownership === 'joint' && myIds.has(x.id)));
          if (only.length) partnerRows.push(fieldRow({ label: `${s.title} · bara ${p.name}`, def: f, field: { ...fld, value: only } }));
          continue;
        }
        if (f.type === 'assets') {
          // Gemensamma poster finns redan i ditt pass och visas där, med er båda som ägare.
          const only = partnerOnly(fld.value, pass.passport[s.tier]?.[f.key]?.value);
          if (only.length) partnerRows.push(fieldRow({ label: `${s.title} · bara ${p.name}`, def: f, field: { ...fld, value: only }, extraBadge: h('span', { class: 'badge badge-muted' }, `Delat av ${p.name.split(' ')[0]}`) }));
          continue;
        }
        partnerRows.push(fieldRow({ label: `${s.title} · ${neutralLabel(f.label)}`, def: f, field: fld, extraBadge: h('span', { class: 'badge badge-muted' }, `Delat av ${p.name.split(' ')[0]}`) }));
      }
    }

    const unlink = h('button', { type: 'button', class: 'btn btn-danger', onclick: async () => {
      const ok = await confirmDialog({ title: `Koppla bort ${p.name}?`, message: `Det ${p.name} har delat försvinner från din vy, och ${p.name} ser inte längre det du delar. Era egna pass påverkas inte.`, confirmLabel: 'Koppla bort', danger: true });
      if (!ok) return;
      try { await busy(unlink, () => api.household.unlink(), 'Kopplar bort…'); toast('Partnern är bortkopplad'); reload(); } catch (e) { toast(e.message, { type: 'error' }); }
    } }, 'Koppla bort partner');

    content = h('div', { class: 'stack-lg' },
      h('section', { class: 'card card-hero', 'aria-labelledby': 'linked-title' },
        h('div', { class: 'card-head' },
          h('div', null, h('p', { class: 'eyebrow' }, relLabel(p.relation)), h('h2', { id: 'linked-title', class: 'h-section', style: { fontSize: '26px', margin: 0 } }, `Du och ${p.name}`)),
          h('span', { class: 'badge badge-ok' }, `✓ Kopplad ${fmt.shortDate(p.linkedAt)}`)),
        h('div', { class: 'grid-2' },
          h('div', { class: 'ltv-box' },
            h('div', null, h('div', { class: 'row', style: { gap: '8px' } }, h('b', null, 'Hushållets bruttoinkomst'), h('span', { class: 'badge badge-derived' }, 'Uträknat')),
              h('p', { class: 'muted' }, theirInc != null ? `Din inkomst plus det ${p.name} själv har delat.` : `${p.name} delar inte sin inkomst. Bara din egen räknas.`)),
            h('span', { class: 'v' }, ownInc != null || theirInc != null ? fmt.kr(householdGross(ownInc, theirInc)) : '–')),
          h('div', { class: 'ltv-box', style: { borderColor: 'var(--line)', background: 'var(--bg-alt)' } },
            h('div', null, h('b', null, 'Gemensamma lånedelar'), h('p', { class: 'muted' }, 'Visas en gång, med er båda som låntagare.')),
            h('span', { class: 'v' }, String(joint.length))))),

      h('section', { class: 'card', 'aria-labelledby': 'joint-title' },
        h('h2', { id: 'joint-title', class: 'h4', style: { fontSize: '18px' } }, 'Gemensamma lån'),
        joint.length ? h('div', { class: 'rows' }, fieldRow({
          label: `Låntagare: du och ${p.name}`, def: sectionById('bolan').fields[0], field: { ...pass.passport.tier1['mortgage.parts'], value: joint },
          extraBadge: h('span', { class: 'badge badge-joint' }, 'Gemensamt'),
          help: jointConfirmed.length === joint.length ? `${p.name} har samma lånedelar i sitt pass.` : (theirs.has('bolan') ? `${p.name} har inte lagt in alla de här lånedelarna.` : `${p.name} delar inte sitt bolån med dig, så det går inte att stämma av.`),
        })) : h('p', { class: 'small' }, 'Inga lånedelar är markerade som gemensamma. Ändra ägarskap under Bolån.'),
        h('a', { class: 'link-arrow', href: '#/redigera/bolan' }, 'Redigera bolån')),

      jointAssets.length ? h('section', { class: 'card', 'aria-labelledby': 'joint-assets-title' },
        h('h2', { id: 'joint-assets-title', class: 'h4', style: { fontSize: '18px' } }, 'Gemensamma tillgångar'),
        h('p', { class: 'small' }, `Visas en gång, med dig och ${p.name} som ägare.`),
        h('ul', { class: 'asset-rows' }, jointAssets.map(({ field, item }) => assetRow(field, item, { partnerName: p.name, owner: `Ägare: du och ${p.name}` })))) : null,

      h('div', { class: 'partner-cols' },
        h('section', { class: 'card', 'aria-labelledby': 'mine-title' },
          h('h2', { id: 'mine-title', class: 'h4', style: { fontSize: '18px' } }, `Det du delar med ${p.name}`),
          h('p', { class: 'small' }, 'Bara det du slår på syns för din partner.'),
          HOUSEHOLD_SHAREABLE.map(mySwitch)),
        h('section', { class: 'card', 'aria-labelledby': 'theirs-title' },
          h('h2', { id: 'theirs-title', class: 'h4', style: { fontSize: '18px' } }, `Det ${p.name} delar med dig`),
          h('p', { class: 'small' }, `${p.name} väljer själv. Du kan inte ändra ${p.name}s uppgifter.`),
          HOUSEHOLD_SHAREABLE.map(theirRow))),

      h('section', { class: 'card', 'aria-labelledby': 'pdata-title' },
        h('h2', { id: 'pdata-title', class: 'h4', style: { fontSize: '18px' } }, `Delat av ${p.name}`),
        h('div', { class: 'alert alert-info', style: { marginBottom: '12px' } }, icon('lock'), h('p', null, `Skrivskyddat. ${p.name} fyller i och ändrar sina egna uppgifter med eget BankID.`)),
        partnerRows.length ? h('div', { class: 'rows' }, partnerRows) : h('p', { class: 'small' }, `${p.name} delar inget med dig just nu.`)),

      h('div', null, unlink));
  }

  mount(container, head, h('div', { class: 'stack-lg' }, content, companyCard()));
}
