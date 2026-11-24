// 3.4 Dela med banker. Alla banker är förvalda (alfabetisk ordning, ingen förtur).
// Tier 1 krävs, tier 2/3 väljs per bank, varje dokument har eget samtycke (förvalt av).
import { h, mount, sleep } from '../dom.js';
import { icon } from '../icons.js';
import api from '../api/index.js';
import * as fmt from '../format.js';
import { TIERS, sectionsInTier, sectionById, fieldByPath } from '../sections.js';
import { valuesOf, tier1Missing, tierHasData, ltv } from '../derive.js';
import { validateEmail, validatePhone } from '../validate.js';
import { fieldRow, neutralLabel } from '../components/fieldRow.js';
import { sourceBadge } from '../components/sourceBadge.js';
import { openModal } from '../components/modal.js';
import { toast } from '../components/toast.js';
import { skeleton, errorPanel, pageHead, busy } from '../ui.js';
import { contactError, contactFields, contactSummary, defaultContact } from '../components/contactForm.js';
import { docTargetExists, itemTitle, freeCapital, partnerOnly } from '../assets.js';

const TIER_NAMES = { tier1: 'Grunduppgifter', tier2: 'Mer om din ekonomi', tier3: 'Bra att ha' };

function keepFocus(fn) {
  const id = document.activeElement?.id;
  fn();
  if (id) document.getElementById(id)?.focus();
}

/** Minimal markdown för samtyckestexten: ###, listor, **fet** och *kursiv* rad. */
function renderConsentMd(md) {
  const out = h('div', { class: 'consent-text', tabindex: '0', role: 'region', 'aria-label': 'Samtyckestext' });
  let ul = null;
  const inline = (text) => text.split(/(\*\*[^*]+\*\*)/g).map((p) => (p.startsWith('**') ? h('b', null, p.slice(2, -2)) : p));
  for (const raw of md.split('\n')) {
    const line = raw.trimEnd();
    if (line.startsWith('- ')) { if (!ul) { ul = h('ul'); out.append(ul); } ul.append(h('li', null, inline(line.slice(2)))); continue; }
    ul = null;
    if (!line.trim()) continue;
    if (line.startsWith('### ')) out.append(h('h3', null, line.slice(4)));
    else if (/^\*[^*].*\*$/.test(line)) out.append(h('p', { class: 'tiny muted' }, line.slice(1, -1)));
    else out.append(h('p', null, inline(line)));
  }
  return out;
}

function bankLogo(b) {
  return h('span', { class: 'bank-logo', style: { background: b.color }, 'aria-hidden': 'true' }, b.initials);
}

function bankIdSign(text) {
  let cancelled = false;
  const m = openModal({
    title: 'Signera med BankID',
    dismissable: false,
    body: h('div', { class: 'stack', style: { textAlign: 'center' } },
      h('div', { class: 'bankid-spinner', 'aria-hidden': 'true' }),
      h('p', { style: { color: 'var(--ink)', fontWeight: 600, margin: 0 } }, 'Öppna BankID och skriv under'),
      h('p', { class: 'small', style: { margin: 0 } }, `Du skriver under: ${text}`),
      h('p', { class: 'tiny muted', style: { margin: 0 } }, 'Simulerad signering i testläget.')),
    actions: [{ label: 'Avbryt', variant: 'ghost', onClick: (close) => { cancelled = true; close(false); } }],
  });
  return Promise.race([m.result, sleep(2200).then(() => { if (!cancelled) m.close(true); return !cancelled; })]);
}

export default async function shareView(container, ctx) {
  mount(container, skeleton());
  let data, bankList, hh, consentMd;
  try {
    [data, bankList, hh, consentMd] = await Promise.all([api.passport.get(), api.banks.list(), api.household.get(), api.consent.text()]);
  } catch (e) {
    if (ctx.isCurrent()) mount(container, errorPanel(e, () => shareView(container, ctx)));
    return;
  }
  if (!ctx.isCurrent()) return;

  const { passport, identity, contact } = data;
  // Dokument som hör till en borttagen tillgång visas inte och kan inte delas.
  const documents = data.documents.filter((d) => docTargetExists(passport, d));
  const head = pageHead('Dela med banker', 'Dela ditt pass', 'Välj vilka banker som får se ditt pass och vad de får se. Det är frivilligt – du kan använda passet utan att dela något.');

  // ---------- Spärr: tier 1 och kontaktuppgifter krävs ----------
  const missing = tier1Missing(passport);
  const contactMissing = !!(validateEmail(contact.email) || validatePhone(contact.phone));
  if (missing.length || contactMissing) {
    mount(container, head, h('section', { class: 'card card-hero', 'aria-labelledby': 'gate-title' },
      h('h2', { id: 'gate-title', class: 'h-section', style: { fontSize: '24px' } }, 'Innan du kan dela'),
      h('p', null, 'Bankerna behöver grunduppgifterna och dina kontaktuppgifter för att kunna ge dig ett erbjudande. Det här saknas:'),
      h('ul', { class: 'log' },
        missing.map(({ section, status }) => h('li', { style: { gridTemplateColumns: '1fr auto' } },
          h('span', null, h('b', null, section.title), ' – ', status.label.toLowerCase()),
          h('a', { class: 'link-arrow', href: `#/redigera/${section.id}` }, 'Fyll i'))),
        contactMissing ? h('li', { style: { gridTemplateColumns: '1fr auto' } },
          h('span', null, h('b', null, 'Kontaktuppgifter'), ' – e-post och mobilnummer'),
          h('a', { class: 'link-arrow', href: '#/konto' }, 'Fyll i')) : null)));
    return;
  }

  // ---------- Tillstånd ----------
  const selected = new Set(bankList.map((b) => b.id)); // alla förvalda
  const scope = Object.fromEntries(bankList.map((b) => [b.id, { tier2: false, tier3: false, docs: new Set() }]));
  const hasT2 = tierHasData(passport, 'tier2');
  const hasT3 = tierHasData(passport, 'tier3');
  const linked = hh.status === 'linked' && hh.partner;
  let household = !!(linked && hh.jointShare);
  let joint = hh.jointShare; // { status: pending|approved }
  let previewBank = bankList[0]?.id;
  let consentChecked = false;
  // Kontaktförfrågan: förvalt av. Ämnet förifylls från "Vad du vill flytta".
  let contactOn = false;
  const contactReq = defaultContact(passport.tier2?.['intent.what']?.value);

  const banksSlot = h('div', { class: 'stack' });
  const hhSlot = h('div');
  const contactSlot = h('div');
  const previewSlot = h('div');
  const consentSlot = h('div');
  const footerSlot = h('div');

  const selectedBanks = () => bankList.filter((b) => selected.has(b.id));
  const tiersFor = (id) => ['tier1', scope[id].tier2 && 'tier2', scope[id].tier3 && 'tier3'].filter(Boolean);
  const docLabel = (d) => {
    const ref = fieldByPath(d.fieldPath);
    if (!ref) return `${d.fileName} (Dokument)`;
    const item = ref.itemId ? (passport[ref.tier]?.[ref.key]?.value || []).find((x) => x.id === ref.itemId) : null;
    return `${d.fileName} (${ref.section.title}${item ? ` · ${itemTitle(ref.field.asset, item)}` : ''})`;
  };

  function renderAll() {
    keepFocus(() => { renderBanks(); renderContact(); renderHousehold(); renderPreview(); renderConsent(); renderFooter(); });
  }

  // ---------- Banker och omfång ----------
  function renderBanks() {
    mount(banksSlot, bankList.map((b) => {
      const on = selected.has(b.id);
      const sc = scope[b.id];
      const sw = (key, label, hint, disabled) => {
        const id = `sc-${b.id}-${key}`;
        const input = h('input', { type: 'checkbox', id, role: 'switch', checked: key === 'tier1' ? true : sc[key], disabled });
        input.addEventListener('change', () => { sc[key] = input.checked; renderAll(); });
        return h('label', { class: 'switch', for: id }, h('span', { class: 'switch-label' }, h('b', null, label), h('small', null, hint)), input, h('span', { class: 'track', 'aria-hidden': 'true' }));
      };
      const bankCb = h('input', { type: 'checkbox', id: `bank-${b.id}`, checked: on });
      bankCb.addEventListener('change', () => {
        if (bankCb.checked) selected.add(b.id); else selected.delete(b.id);
        if (!selected.has(previewBank)) previewBank = selectedBanks()[0]?.id;
        if (!previewBank && bankCb.checked) previewBank = b.id;
        renderAll();
      });
      return h('div', { class: 'card bank-row', style: on ? null : { opacity: '.75' } },
        h('label', { class: 'check', for: `bank-${b.id}`, style: { alignItems: 'center' } }, bankCb,
          h('span', { class: 'bank-name' }, bankLogo(b), h('b', null, b.name),
            b.pilot ? h('span', { class: 'badge badge-muted' }, 'Pilotbank') : null,
            b.example ? h('span', { class: 'badge badge-warn' }, 'exempel') : null)),
        on ? h('div', { class: 'scope', role: 'group', 'aria-label': `Vad ${b.name} får se` },
          sw('tier1', 'Grunduppgifter', 'Krävs för att kunna dela', true),
          sw('tier2', 'Mer om din ekonomi', hasT2 ? 'Sparande, pension, energiklass, huvudbank och vad du vill flytta' : 'Inget ifyllt ännu', !hasT2),
          sw('tier3', 'Bra att ha', hasT3 ? 'Avgifter, kort, försäkringar med mera' : 'Inget ifyllt ännu', !hasT3),
          documents.length ? h('fieldset', { style: { marginTop: '8px' } },
            h('legend', { class: 'small', style: { fontWeight: 700, color: 'var(--ink)' } }, 'Dokument – kryssa i de som får skickas'),
            h('p', { class: 'tiny muted', style: { margin: '0 0 6px' } }, 'Varje dokument kräver ett eget samtycke.'),
            documents.map((d) => {
              const id = `doc-${b.id}-${d.id}`;
              const cb = h('input', { type: 'checkbox', id, checked: sc.docs.has(d.id) });
              cb.addEventListener('change', () => { if (cb.checked) sc.docs.add(d.id); else sc.docs.delete(d.id); renderAll(); });
              return h('label', { class: 'check small', for: id, style: { padding: '4px 0' } }, cb, h('span', null, docLabel(d)));
            })) : null) : null);
    }));
  }

  // ---------- Vill du att bankerna kontaktar dig? ----------
  function renderContact() {
    const id = 'contact-on';
    const input = h('input', { type: 'checkbox', id, role: 'switch', checked: contactOn });
    input.addEventListener('change', () => { contactOn = input.checked; renderAll(); });
    mount(contactSlot, h('section', { class: 'card', 'aria-labelledby': 'contact-title' },
      h('h2', { id: 'contact-title', class: 'h4', style: { fontSize: '18px' } }, 'Vill du att bankerna kontaktar dig?'),
      h('label', { class: 'switch', for: id }, h('span', { class: 'switch-label' }, h('b', null, 'Ja, kontakta mig'),
        h('small', null, contactOn ? contactSummary(contactReq) : 'Av')), input, h('span', { class: 'track', 'aria-hidden': 'true' })),
      contactOn ? h('div', { style: { marginTop: '14px' } }, contactFields(contactReq, { idPrefix: 'share-cr', onChange: () => { renderConsent(); renderPreview(); renderFooter(); } })) : null,
      h('p', { class: 'small muted', style: { margin: '12px 0 0' } }, 'Utan kontaktförfrågan kan banken ändå se ditt pass och höra av sig om de har ett erbjudande. Med förfrågan vet de att du vill bli kontaktad.')));
  }

  // ---------- Dela som hushåll ----------
  function renderHousehold() {
    if (!linked) { mount(hhSlot); return; }
    const p = hh.partner;
    const id = 'hh-share';
    const input = h('input', { type: 'checkbox', id, role: 'switch', checked: household });
    input.addEventListener('change', async () => {
      input.disabled = true;
      try {
        if (input.checked) { joint = await api.household.requestJointShare(); household = true; }
        else { await api.household.cancelJointShare(); joint = null; household = false; }
      } catch (e) { toast(e.message, { type: 'error' }); }
      renderAll();
    });
    let status = null;
    if (household && joint?.status === 'pending') {
      const simBtn = h('button', { type: 'button', class: 'btn btn-ghost btn-sm', onclick: async () => {
        try { joint = await busy(simBtn, () => api.household.simulateJointApproval(), 'Väntar…'); toast(`${p.name} har godkänt`); } catch (e) { toast(e.message, { type: 'error' }); }
        renderAll();
      } }, 'Simulera partnerns godkännande');
      status = h('div', { class: 'row', style: { marginTop: '8px' } }, h('span', { class: 'badge badge-warn' }, 'Väntar på partnerns godkännande'), api.prefs.mode() === '0A' ? simBtn : null);
    } else if (household && joint?.status === 'approved') {
      status = h('div', { style: { marginTop: '8px' } }, h('span', { class: 'badge badge-ok' }, `✓ ${p.name} har godkänt med BankID`));
    }
    mount(hhSlot, h('section', { class: 'card', 'aria-labelledby': 'hh-share-title' },
      h('h2', { id: 'hh-share-title', class: 'h4', style: { fontSize: '18px' } }, 'Dela som hushåll'),
      h('label', { class: 'switch', for: id },
        h('span', { class: 'switch-label' }, h('b', null, `Ta med det ${p.name} har delat`), h('small', null, `Kräver att både du och ${p.name} godkänner. ${p.name} väljer själv vad som ingår.`)),
        input, h('span', { class: 'track', 'aria-hidden': 'true' })),
      status));
  }

  // ---------- Förhandsvisning ----------
  function bankView(bankId) {
    const sc = scope[bankId];
    const tiers = tiersFor(bankId);
    const t1 = valuesOf(passport.tier1);
    let shown = false;
    const pnrV = h('span', null, fmt.maskPnr(identity.personnummer));
    const pnrBtn = h('button', { type: 'button', class: 'link-btn small', 'aria-label': 'Visa personnummer', onclick: () => {
      shown = !shown;
      pnrV.textContent = shown ? identity.personnummer : fmt.maskPnr(identity.personnummer);
      pnrBtn.textContent = shown ? 'Dölj' : 'Visa';
    } }, 'Visa');
    const blocks = [
      h('div', null, h('p', { class: 'col-label' }, 'Identitet och kontakt'),
        h('div', { class: 'rows' },
          fieldRow({ label: 'Namn', def: { type: 'text' }, field: { value: identity.name, source: 'bankid', updatedAt: identity.verifiedAt } }),
          fieldRow({ label: 'Personnummer', def: { type: 'text' }, valueEl: h('span', null, pnrV, ' ', pnrBtn), source: 'bankid', updatedAt: identity.verifiedAt }),
          fieldRow({ label: 'E-post', def: { type: 'text' }, field: { value: contact.email, source: 'self_declared' } }),
          fieldRow({ label: 'Telefon', def: { type: 'text' }, field: { value: contact.phone, source: 'self_declared' } }))),
    ];
    for (const t of tiers) {
      const rows = [];
      for (const s of sectionsInTier(t)) {
        for (const f of s.fields) {
          const fld = passport[t][f.key];
          if (!fld) continue;
          rows.push(fieldRow({ label: `${s.title} · ${f.label}`, def: f, field: fld }));
        }
        if (s.id === 'sparkonton') {
          const v = freeCapital(valuesOf(passport.tier1), valuesOf(passport.tier2));
          if (v != null) rows.push(fieldRow({ label: 'Sparkonton · Totalt fritt sparat kapital', def: { type: 'text' }, valueEl: document.createTextNode(fmt.kr(v)), source: 'derived' }));
        }
        if (s.id === 'bostad') {
          const v = ltv(t1['mortgage.parts'], t1['home.value']);
          if (v != null) rows.push(fieldRow({ label: 'Bostad · Belåningsgrad', def: { type: 'text' }, valueEl: document.createTextNode(fmt.ltvPct(v)), source: 'derived' }));
        }
      }
      blocks.push(h('div', null, h('p', { class: 'col-label' }, TIER_NAMES[t]), rows.length ? h('div', { class: 'rows' }, rows) : h('p', { class: 'small' }, 'Inget ifyllt.')));
    }
    if (contactOn) {
      blocks.push(h('div', null, h('p', { class: 'col-label' }, 'Kontaktförfrågan'), h('div', { class: 'rows' },
        fieldRow({ label: 'Vill bli kontaktad', def: { type: 'text' }, field: { value: contactSummary(contactReq), source: 'self_declared' } }),
        contactReq.message?.trim() ? fieldRow({ label: 'Meddelande', def: { type: 'text' }, field: { value: contactReq.message.trim(), source: 'self_declared' } }) : null)));
    }
    const docs = documents.filter((d) => sc.docs.has(d.id));
    blocks.push(h('div', null, h('p', { class: 'col-label' }, 'Dokument'),
      docs.length ? h('ul', { class: 'upload-list' }, docs.map((d) => h('li', null, h('span', { class: 'name' }, icon('doc'), h('span', null, docLabel(d))), sourceBadge('document'))))
        : h('p', { class: 'small' }, 'Inga dokument skickas.')));
    if (household && joint?.status === 'approved' && hh.partner?.data) {
      const rows = [];
      for (const [sid, fs] of Object.entries(hh.partner.data)) {
        const s = sectionById(sid);
        if (!tiers.includes(s.tier)) continue;
        for (const f of s.fields) {
          if (!fs[f.key]) continue;
          if (f.key === 'mortgage.parts') {
            // Gemensamma lånedelar finns redan bland dina uppgifter – visa dem bara en gång.
            const mine = new Set((passport.tier1['mortgage.parts']?.value || []).map((x) => x.id));
            const only = fs[f.key].value.filter((x) => !(x.ownership === 'joint' && mine.has(x.id)));
            if (only.length) rows.push(fieldRow({ label: `${s.title} · bara ${hh.partner.name}`, def: f, field: { ...fs[f.key], value: only } }));
            continue;
          }
          if (f.type === 'assets') {
            const only = partnerOnly(fs[f.key].value, passport[s.tier]?.[f.key]?.value);
            if (only.length) rows.push(fieldRow({ label: `${s.title} · bara ${hh.partner.name}`, def: f, field: { ...fs[f.key], value: only } }));
            continue;
          }
          rows.push(fieldRow({ label: `${s.title} · ${neutralLabel(f.label)}`, def: f, field: fs[f.key] }));
        }
      }
      blocks.push(h('div', null, h('p', { class: 'col-label' }, `Delat av ${hh.partner.name}`), rows.length ? h('div', { class: 'rows' }, rows) : h('p', { class: 'small' }, 'Inget.')));
    }
    return h('div', { class: 'stack-lg' }, blocks);
  }

  function renderPreview() {
    const sb = selectedBanks();
    if (!sb.length) { mount(previewSlot, h('p', { class: 'small' }, 'Välj minst en bank för att se vad den får.')); return; }
    if (!sb.some((b) => b.id === previewBank)) previewBank = sb[0].id;
    const tabs = h('div', { class: 'tabs', role: 'tablist', 'aria-label': 'Välj bank att förhandsvisa' }, sb.map((b) => {
      const sel = b.id === previewBank;
      return h('button', { type: 'button', role: 'tab', id: `tab-${b.id}`, 'aria-selected': String(sel), 'aria-controls': 'preview-panel', tabindex: sel ? '0' : '-1',
        onclick: () => { previewBank = b.id; keepFocus(renderPreview); },
        onkeydown: (e) => {
          if (!['ArrowRight', 'ArrowLeft'].includes(e.key)) return;
          const i = sb.findIndex((x) => x.id === previewBank);
          const n = sb[(i + (e.key === 'ArrowRight' ? 1 : sb.length - 1)) % sb.length];
          previewBank = n.id; renderPreview(); document.getElementById(`tab-${n.id}`)?.focus();
        } }, b.name);
    }));
    mount(previewSlot, tabs, h('div', { role: 'tabpanel', id: 'preview-panel', 'aria-labelledby': `tab-${previewBank}` }, bankView(previewBank)));
  }

  // ---------- Samtyckestext ----------
  function scopeLines() {
    const sb = selectedBanks();
    const lines = ['Grunduppgifter: bolån, bostad, belåningsgrad, inkomst och anställning, hushåll, övriga skulder, investeringar (om du har fyllt i dem) och anmärkningar.'];
    const t2 = sb.filter((b) => scope[b.id].tier2).map((b) => b.name);
    const t3 = sb.filter((b) => scope[b.id].tier3).map((b) => b.name);
    if (t2.length) lines.push(`Mer om din ekonomi (sparande, pension, energiklass, huvudbank och vad du vill flytta) till ${fmt.listJoin(t2)}.`);
    if (t3.length) lines.push(`Bra att ha (avgifter, kort, försäkringar, billån, eget bolag, utlandsköp och bransch) till ${fmt.listJoin(t3)}.`);
    for (const b of sb) {
      const n = scope[b.id].docs.size;
      if (n) lines.push(`${fmt.plural(n, 'dokument', 'dokument')} till ${b.name}: ${documents.filter((d) => scope[b.id].docs.has(d.id)).map((d) => d.fileName).join(', ')}.`);
    }
    if (household && hh.partner) lines.push(`Det ${hh.partner.name} själv har delat med dig, efter ${hh.partner.name}s eget godkännande.`);
    if (contactOn) lines.push(`Att du vill bli kontaktad: ${contactSummary(contactReq)}${contactReq.message ? ', med ditt meddelande' : ''}.`);
    return lines;
  }

  function renderConsent() {
    const names = selectedBanks().map((b) => b.name);
    const md = consentMd
      .replace('{banker}', names.length ? fmt.listJoin(names) : 'de banker du väljer')
      .replace('{omfang}', scopeLines().join('\n- '))
      .replace('{version}', api.CONSENT_TEXT_VERSION);
    mount(consentSlot, renderConsentMd(md));
  }

  // ---------- Bekräfta ----------
  function renderFooter() {
    const sb = selectedBanks();
    const cb = h('input', { type: 'checkbox', id: 'consent-cb', checked: consentChecked, 'aria-describedby': 'consent-err' });
    const err = h('p', { class: 'err', id: 'consent-err', 'aria-live': 'polite' });
    cb.addEventListener('change', () => { consentChecked = cb.checked; keepFocus(renderFooter); });
    const blocked = (household && joint?.status !== 'approved') || (contactOn && !!contactError(contactReq));
    const btn = h('button', { type: 'button', class: 'btn btn-primary', id: 'share-btn', disabled: !sb.length || !consentChecked || blocked,
      onclick: () => confirm(btn, err) }, sb.length ? `Dela med ${fmt.plural(sb.length, 'bank', 'banker')}` : 'Välj minst en bank');
    mount(footerSlot,
      h('label', { class: 'check', for: 'consent-cb' }, cb,
        h('span', null, h('b', null, 'Jag samtycker'), h('br'), h('span', { class: 'small muted' },
          `till att mitt pass delas med ${sb.length ? fmt.listJoin(sb.map((b) => b.name)) : 'de valda bankerna'} enligt texten ovan (version ${api.CONSENT_TEXT_VERSION}).`))),
      blocked ? h('p', { class: 'small', style: { color: 'var(--warn)', fontWeight: 600, margin: '8px 0 0' } }, 'Väntar på partnerns godkännande innan du kan dela som hushåll.') : null,
      err,
      h('div', { class: 'row', style: { marginTop: '14px' } }, btn));
  }

  async function confirm(btn, err) {
    const sb = selectedBanks();
    err.textContent = '';
    const names = fmt.listJoin(sb.map((b) => b.name));
    const signed = await bankIdSign(`Jag delar mitt FinansPass med ${names}.`);
    if (!signed) { toast('Delningen avbröts. Inget delades.'); return; }
    let res;
    try {
      res = await busy(btn, () => api.consent.give(sb.map((b) => b.id), {
        perBank: Object.fromEntries(sb.map((b) => [b.id, { tiers: tiersFor(b.id), documentIds: [...scope[b.id].docs] }])),
        household,
        contact: contactOn ? { channel: contactReq.channel, bestTime: contactReq.bestTime, topics: [...contactReq.topics], message: contactReq.message?.trim() || null } : null,
      }, api.CONSENT_TEXT_VERSION), 'Delar…');
    } catch (e) {
      err.textContent = e.message;
      return;
    }
    receipt(res);
  }

  function receipt(res) {
    mount(container, h('section', { class: 'card card-hero receipt', 'aria-labelledby': 'rc-title', style: { maxWidth: '640px', margin: '24px auto' } },
      h('div', { class: 'big-check' }, icon('check')),
      h('p', { class: 'eyebrow' }, 'Kvitto'),
      h('h1', { id: 'rc-title', class: 'h-section' }, 'Ditt pass är delat'),
      h('p', { class: 'lead', style: { margin: '0 auto 12px' } }, `Delat med ${fmt.listJoin(res.bankNames)} ${fmt.dateTime(res.sharedAt)}. Banken brukar höra av sig inom 2–3 arbetsdagar.`),
      h('p', { class: 'small' }, `Samtycke version ${api.CONSENT_TEXT_VERSION}. Du kan återkalla när som helst under Mina delningar.`),
      h('div', { class: 'row', style: { justifyContent: 'center', marginTop: '16px' } },
        h('a', { class: 'btn btn-primary', href: '#/delningar' }, 'Till Mina delningar'),
        h('a', { class: 'btn btn-ghost', href: '#/pass' }, 'Till Mitt pass'))));
    container.querySelector('h1').focus?.();
  }

  mount(container, head,
    h('div', { class: 'stack-lg' },
      h('section', { 'aria-labelledby': 'banks-title' },
        h('h2', { id: 'banks-title', class: 'h-section' }, '1. Välj banker'),
        h('p', { class: 'small' }, 'Alla banker är förvalda. Klicka bort de som inte ska få ditt pass. Listan är i bokstavsordning – ingen bank får förtur.'),
        banksSlot),
      contactSlot,
      hhSlot,
      h('section', { 'aria-labelledby': 'prev-title', class: 'card' },
        h('h2', { id: 'prev-title', class: 'h-section' }, '2. Det här ser banken'),
        h('p', { class: 'small' }, 'Exakt de uppgifter som skickas, inklusive namn, personnummer, e-post och telefon.'),
        previewSlot),
      h('section', { 'aria-labelledby': 'cons-title', class: 'card' },
        h('h2', { id: 'cons-title', class: 'h-section' }, '3. Samtycke'),
        consentSlot,
        h('div', { style: { marginTop: '16px' } }, footerSlot))));
  renderAll();
}

export { TIERS };
