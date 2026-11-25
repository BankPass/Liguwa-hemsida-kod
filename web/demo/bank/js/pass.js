// Kundens pass för banken: viktigaste nyckeltalen först, sedan hela passet med källa per uppgift.
// Sidopanel: status, handläggare, interna anteckningar och samtycke. Återkallat pass = låst.
import { h, mount } from '../../js/dom.js';
import { icon } from '../../js/icons.js';
import * as fmt from '../../js/format.js';
import { SECTIONS, BINDINGS } from '../../js/sections.js';
import { fieldRow, neutralLabel } from '../../js/components/fieldRow.js';
import { sourceBadge, badge } from '../../js/components/sourceBadge.js';
import { openModal, confirmDialog } from '../../js/components/modal.js';
import { toast } from '../../js/components/toast.js';
import { itemTitle, itemSub } from '../../js/assets.js';
import { auth, bank, startDownload } from './api.js';
import { BEST_TIME, CHANNEL, CLOSE_REASONS, STATUS, TIER_NAMES, TOPIC } from './labels.js';

const bindingLabel = (v) => BINDINGS.find((b) => b.v === v)?.l || v || '–';

// ---------- Nyckeltal ----------
function metricCard(m) {
  const x = m.extra || {};
  let value = '–';
  const sub = [];
  switch (m.key) {
    case 'mortgageTotal': if (m.value != null) { value = fmt.kr(m.value); sub.push(fmt.plural(x.parts, 'lånedel', 'lånedelar')); } break;
    case 'ltv': if (m.value != null) value = fmt.ltvPct(m.value); break;
    case 'averageRate': if (m.value != null) value = fmt.rate(m.value); break;
    case 'nextConditionChange': if (m.value) { value = fmt.isoDay(m.value); sub.push(`om ${fmt.plural(x.days, 'dag', 'dagar')}`, fmt.kr(x.amount), bindingLabel(x.binding)); } break;
    case 'householdIncome': if (m.value != null) { value = `${fmt.kr(m.value)}/år`; sub.push(`${fmt.kr(x.monthly)}/mån`); } break;
    case 'debtRatio': if (m.value != null) value = `${String(m.value).replace('.', ',')} ggr`; break;
    case 'amortization': if (m.value != null) { value = `${fmt.kr(m.value)}/år`; sub.push(`Lagkrav: ${x.requiredYearly != null ? `${fmt.kr(x.requiredYearly)}/år (${x.requiredPct} %)` : '–'}`); } break;
    case 'otherDebts': if (m.value != null) { value = fmt.kr(m.value); sub.push(`${fmt.krMonth(x.monthly)}`, fmt.plural(x.count, 'skuld', 'skulder')); } break;
    case 'freeCapital': if (m.value != null) value = fmt.kr(m.value); if (x.monthlySaving != null) sub.push(`Månadssparande ${fmt.krMonth(x.monthlySaving)}`); break;
    case 'remarks': {
      const yn = (b) => (b == null ? 'Inte besvarat' : b ? 'Ja' : 'Nej');
      return h('article', { class: 'metric metric-remarks' },
        h('h3', { class: 'metric-label' }, m.label),
        h('dl', { class: 'metric-dl' },
          h('dt', null, 'Betalningsanmärkning'), h('dd', { class: 'mono' }, yn(m.value.paymentRemarks)),
          h('dt', null, 'Skulder hos Kronofogden'), h('dd', { class: 'mono' }, yn(m.value.kronofogden))),
        h('p', { class: 'metric-expl' }, m.explanation), sourceBadge('self_declared'));
    }
    default: break;
  }
  return h('article', { class: 'metric' },
    h('h3', { class: 'metric-label' }, m.label),
    h('p', { class: 'metric-value mono' }, value),
    sub.length ? h('p', { class: 'metric-sub mono' }, sub.join(' · ')) : null,
    h('p', { class: 'metric-expl' }, m.explanation),
    sourceBadge('derived'));
}

// ---------- Hela passet ----------
function partsTable(parts, partnerName) {
  return h('div', { class: 'table-wrap' }, h('table', { class: 'data-table' },
    h('thead', null, h('tr', null, ['Lånedel', 'Belopp', 'Ränta', 'Rabatt', 'Bank', 'Bindning', 'Villkorsändring', 'Amortering', 'Ägande'].map((t, i) => h('th', { class: i && i < 4 || i === 7 ? 'num' : null }, t)))),
    h('tbody', null, parts.map((p, i) => h('tr', null,
      h('td', null, `${i + 1}`), h('td', { class: 'num mono' }, fmt.kr(p.amount)), h('td', { class: 'num mono' }, fmt.rate(p.rate)),
      h('td', { class: 'num mono' }, p.discount != null ? fmt.rate(p.discount) : '–'), h('td', null, p.bank || '–'), h('td', null, bindingLabel(p.binding)),
      h('td', { class: 'mono' }, fmt.isoDay(p.endDate)), h('td', { class: 'num mono' }, fmt.krMonth(p.amortization)),
      h('td', null, p.ownership === 'joint' ? `Gemensamt${partnerName ? ` med ${partnerName}` : ''} (andel ${fmt.pct(p.share)})` : 'Eget'))))));
}

function assetsTable(def, items) {
  const cfg = def.asset;
  return h('div', { class: 'table-wrap' }, h('table', { class: 'data-table' },
    h('thead', null, h('tr', null, h('th', null, 'Post'), h('th', { class: 'num' }, 'Värde'), h('th', null, 'Detaljer'), h('th', null, 'Källa'))),
    h('tbody', null, items.map((it) => h('tr', null,
      h('td', null, h('b', null, itemTitle(cfg, it))), h('td', { class: 'num mono' }, fmt.kr(it.value)),
      h('td', { class: 'small' }, itemSub(cfg, it) || '–'),
      h('td', null, sourceBadge(it.source || 'self_declared'), it.updatedAt ? h('span', { class: 'tiny muted', style: { display: 'block' } }, `Uppdaterad ${fmt.shortDate(it.updatedAt)}`) : null))))));
}

function sectionBlock(section, tierData, { partnerName = null, label = null, docs = [], onDoc } = {}) {
  const rows = [];
  for (const f of section.fields) {
    const fld = tierData[f.key];
    if (!fld) continue;
    const k = label ? `${neutralLabel(f.label)}` : f.label;
    if (f.key === 'mortgage.parts' && Array.isArray(fld.value)) {
      rows.push(h('div', { class: 'frow frow-list' }, h('span', { class: 'k' }, k), h('span', { class: 'v' }, partsTable(fld.value, partnerName)),
        h('span', { class: 's' }, sourceBadge(fld.source), h('time', null, `Uppdaterad ${fmt.shortDate(fld.updatedAt)}`))));
      continue;
    }
    if (f.type === 'assets' && Array.isArray(fld.value)) {
      rows.push(h('div', { class: 'frow frow-list' }, h('span', { class: 'k' }, k), h('span', { class: 'v' }, fld.value.length ? assetsTable(f, fld.value) : 'Inga'),
        h('span', { class: 's' }, h('time', null, `Uppdaterad ${fmt.shortDate(fld.updatedAt)}`))));
      continue;
    }
    rows.push(fieldRow({ label: k, def: f, field: fld, docs: docs.filter((d) => d.fieldPath === `${section.tier}.${f.key}`), onDoc }));
  }
  if (!rows.length) return null;
  return h('article', { class: 'card section-card' },
    h('div', { class: 'card-head' }, h('h3', { class: 'h4', style: { fontSize: '17px', margin: 0 } }, label ? `${section.title}` : section.title)),
    h('div', { class: 'rows' }, rows));
}

// ---------- Sidopanel ----------
const FLOW = ['ny', 'oppnad', 'kontaktad', 'erbjudande', 'avslutad'];

function statusPanel(v, reload) {
  const current = v.history.at(-1)?.status ?? 'ny';
  const idx = FLOW.indexOf(current);
  const steps = h('ol', { class: 'flow' }, FLOW.map((s, i) => h('li', { class: i < idx ? 'done' : i === idx ? 'current' : '' , 'aria-current': i === idx ? 'step' : null }, STATUS[s])));
  const setStatus = async (body, btn) => {
    btn.disabled = true;
    try { await bank.setStatus(v.id, body); toast(`Status: ${STATUS[body.status]}`); await reload(); } catch (e) { toast(e.message, { type: 'error' }); btn.disabled = false; }
  };
  const askChoice = (title, label, options, onPick) => {
    const sel = h('select', { class: 'select', id: 'dlg-choice' }, options.map(([val, l]) => h('option', { value: val }, l)));
    openModal({ title, body: h('div', { class: 'field' }, h('label', { for: 'dlg-choice' }, label), sel), actions: [
      { label: 'Avbryt', variant: 'ghost', value: null },
      { label: 'Spara', variant: 'primary', onClick: async (close, e) => { await onPick(sel.value, e.currentTarget); close(true); } },
    ] });
  };
  const actions = h('div', { class: 'stack status-actions' },
    idx < 2 ? h('button', { type: 'button', class: 'btn btn-primary btn-sm', onclick: () => askChoice('Markera som kontaktad', 'Hur kontaktade ni kunden?', [['telefon', 'Telefon'], ['mejl', 'Mejl'], ['mote', 'Möte'], ['annat', 'Annat']], (ch, b) => setStatus({ status: 'kontaktad', channel: ch }, b)) }, 'Markera kontaktad') : null,
    idx < 3 ? h('button', { type: 'button', class: 'btn btn-ghost btn-sm', onclick: (e) => setStatus({ status: 'erbjudande' }, e.currentTarget) }, 'Erbjudande lämnat') : null,
    idx < 4 ? h('button', { type: 'button', class: 'btn btn-ghost btn-sm', onclick: () => askChoice('Avsluta ärendet', 'Orsak', CLOSE_REASONS.map((r) => [r, r]), (r, b) => setStatus({ status: 'avslutad', reason: r }, b)) }, 'Avsluta') : null);
  return h('section', { class: 'side-card', 'aria-labelledby': 'st-title' },
    h('h2', { id: 'st-title', class: 'side-title' }, 'Status'), steps, actions,
    h('details', { class: 'side-history' }, h('summary', null, 'Historik'),
      h('ul', { class: 'log' }, v.history.slice().reverse().map((x) => h('li', null, h('time', { datetime: x.at }, fmt.dateTime(x.at)),
        h('span', null, STATUS[x.status], x.channel ? ` (${(CHANNEL[x.channel] || x.channel).toLowerCase()})` : '', x.reason ? ` – ${x.reason}` : '', x.by ? h('span', { class: 'muted' }, ` · ${x.by}`) : null))))));
}

function assigneePanel(v, colleagues, me, reload) {
  const sel = h('select', { class: 'select select-sm', id: 'assignee', 'aria-label': 'Handläggare' },
    h('option', { value: '' }, 'Ingen'), colleagues.map((c) => h('option', { value: c.userId }, c.name)));
  sel.value = v.assignee?.userId || '';
  sel.addEventListener('change', async () => {
    try { await bank.setAssignee(v.id, sel.value || null); toast(sel.value ? `Tilldelat ${colleagues.find((c) => c.userId === sel.value).name}` : 'Ingen handläggare'); await reload(); } catch (e) { toast(e.message, { type: 'error' }); }
  });
  return h('section', { class: 'side-card', 'aria-labelledby': 'as-title' },
    h('h2', { id: 'as-title', class: 'side-title' }, 'Handläggare'), sel,
    v.assignee?.userId !== me.userId ? h('button', { type: 'button', class: 'link-btn small', style: { marginTop: '8px' }, onclick: () => { sel.value = me.userId; sel.dispatchEvent(new Event('change')); } }, 'Tilldela mig') : null);
}

function notesPanel(v, reload) {
  const ta = h('textarea', { class: 'input', id: 'note', rows: 3, maxlength: 2000, placeholder: 'T.ex. ringde, återkommer på torsdag.' });
  const save = h('button', { type: 'button', class: 'btn btn-ghost btn-sm', onclick: async () => {
    if (!ta.value.trim()) return;
    save.disabled = true;
    try { await bank.addNote(v.id, ta.value); toast('Anteckningen är sparad'); await reload(); } catch (e) { toast(e.message, { type: 'error' }); save.disabled = false; }
  } }, 'Spara anteckning');
  return h('section', { class: 'side-card', 'aria-labelledby': 'no-title' },
    h('h2', { id: 'no-title', class: 'side-title' }, 'Interna anteckningar'),
    h('p', { class: 'tiny muted', style: { margin: '0 0 8px' } }, 'Syns bara för er bank, aldrig för kunden.'),
    h('label', { for: 'note', class: 'sr-only' }, 'Ny anteckning'), ta, h('div', { style: { marginTop: '8px' } }, save),
    v.notes.length ? h('ul', { class: 'notes' }, v.notes.map((n) => h('li', null, h('p', null, n.text), h('span', { class: 'tiny muted' }, `${n.by} · ${fmt.dateTime(n.at)}`)))) : null);
}

function consentPanel(v) {
  const scope = ['Identitet och kontakt', ...v.consent.tiers.map((t) => TIER_NAMES[t])];
  if (v.consent.household) scope.push('hushållets uppgifter');
  return h('section', { class: 'side-card', 'aria-labelledby': 'co-title' },
    h('h2', { id: 'co-title', class: 'side-title' }, 'Samtycke'),
    h('dl', { class: 'kv' },
      h('dt', null, 'Version'), h('dd', null, v.consent.version),
      h('dt', null, 'Givet'), h('dd', null, fmt.dateTime(v.consent.givenAt)),
      h('dt', null, 'Omfång'), h('dd', null, scope.join(', ')),
      h('dt', null, 'Dokument'), h('dd', null, String(v.consent.documentCount)),
      h('dt', null, 'Pass nr'), h('dd', null, v.passNo),
      v.consent.revokedAt ? [h('dt', null, 'Återkallat'), h('dd', null, fmt.dateTime(v.consent.revokedAt))] : null),
    h('p', { class: 'tiny muted', style: { margin: '8px 0 0' } }, 'Kunden kan återkalla när som helst. Då låses passet här direkt.'));
}

function exportPanel(v, reload) {
  const btn = (format, label) => h('button', { type: 'button', class: 'btn btn-ghost btn-sm', dataset: { format }, onclick: async (e) => {
    const b = e.currentTarget;
    b.disabled = true;
    try {
      const r = await bank.exportShare(v.id, format);
      startDownload(r.url, r.fileName);
      toast(`${label} skapad – nedladdningen startar`);
    } catch (err) { toast(err.message, { type: 'error' }); }
    b.disabled = false;
  } }, label);
  return h('section', { class: 'side-card', 'aria-labelledby': 'ex-title' },
    h('h2', { id: 'ex-title', class: 'side-title' }, 'Exportera'),
    h('div', { class: 'export-grid' }, btn('pdf', 'PDF'), btn('xlsx', 'Excel'), btn('csv', 'CSV'), btn('json', 'JSON')),
    h('p', { class: 'tiny muted', style: { margin: '8px 0 0' } }, 'Varje fil märks med bank, datum, samtyckesversion och passnummer. Länken gäller i 5 minuter, och exporten loggas och syns för kunden.'));
}

// ---------- Vyn ----------
export default async function passView(container, ctx, shareId) {
  const back = (() => { try { return sessionStorage.getItem('liguwa.bank.inboxQuery') || '#/inkorg'; } catch { return '#/inkorg'; } })();
  mount(container, h('div', { class: 'skeleton', 'aria-busy': 'true', 'aria-label': 'Laddar' }, h('div', { class: 'sk sk-title' }), h('div', { class: 'sk sk-card' })));
  const [v, colleagues] = await Promise.all([bank.share(shareId), bank.colleagues()]);
  if (!ctx.isCurrent()) return;
  const me = auth.me();
  const reload = async () => {
    const y = window.scrollY;
    await passView(container, ctx, shareId);
    window.scrollTo({ top: y });
  };
  const backLink = h('a', { class: 'link-back', href: back }, '← Inkorg');

  if (v.locked) {
    const confirmBtn = v.deletionConfirmed ? null : h('button', { type: 'button', class: 'btn btn-primary', onclick: async () => {
      const ok = await confirmDialog({ title: 'Bekräfta radering?', message: 'Bekräfta att ni har raderat kundens uppgifter, även exporterade filer. Kunden ser bekräftelsen.', confirmLabel: 'Bekräfta radering' });
      if (!ok) return;
      try { await bank.confirmDeletion(v.id); toast('Raderingen är bekräftad'); await reload(); } catch (e) { toast(e.message, { type: 'error' }); }
    } }, 'Bekräfta radering');
    mount(container, backLink,
      h('header', { class: 'page-head' }, h('p', { class: 'eyebrow' }, 'Återkallat pass'), h('h1', null, v.customerName)),
      h('div', { class: 'pass-layout' },
        h('div', { class: 'stack-lg' },
          h('section', { class: 'card locked-card', role: 'status' }, icon('lock'),
            h('div', null,
              h('h2', { class: 'h4', style: { fontSize: '18px' } }, 'Passet är låst'),
              h('p', null, `Kunden återkallade samtycket ${fmt.date(v.consent.revokedAt)}. Enligt avtalet ska ni radera uppgifterna, även exporterade filer.`),
              v.deletionConfirmed
                ? h('p', { class: 'small', style: { margin: 0 } }, h('span', { class: 'badge badge-ok' }, '✓ Radering bekräftad'), ` ${fmt.dateTime(v.deletionConfirmed.at)} av ${v.deletionConfirmed.by}. Kunden ser bekräftelsen.`)
                : confirmBtn))),
        h('aside', { class: 'pass-side' }, consentPanel(v))));
    container.querySelectorAll('.locked-card > svg').forEach((s) => { s.style.width = '28px'; s.style.flex = 'none'; });
    return;
  }

  const c = v.customer;
  let pnrShown = false;
  const pnrEl = h('span', { class: 'mono' }, c.personnummerMasked);
  const pnrBtn = h('button', { type: 'button', class: 'link-btn small', onclick: async () => {
    if (pnrShown) { pnrEl.textContent = c.personnummerMasked; pnrBtn.textContent = 'Visa'; pnrShown = false; return; }
    try { const r = await bank.revealPnr(v.id); pnrEl.textContent = r.personnummer; pnrBtn.textContent = 'Dölj'; pnrShown = true; } catch (e) { toast(e.message, { type: 'error' }); }
  } }, 'Visa');
  const cr = v.contactRequest;

  const onDoc = async (d) => {
    try {
      const link = await bank.documentLink(v.id, d.id);
      const body = link.mime === 'application/pdf'
        ? h('iframe', { class: 'preview-frame', src: link.url, title: `Förhandsvisning av ${link.fileName}` })
        : h('img', { class: 'preview-img', src: link.url, alt: `Förhandsvisning av ${link.fileName}` });
      openModal({ title: link.fileName, body, wide: true, actions: [{ label: 'Stäng', variant: 'primary', value: null }] });
    } catch (e) { toast(e.message, { type: 'error' }); }
  };

  // Hela passet: tier för tier, med kundens sektioner.
  const tiers = Object.keys(v.passport).sort().map((t) => {
    const blocks = SECTIONS.filter((s) => s.tier === t).map((s) => sectionBlock(s, v.passport[t] || {}, { partnerName: v.partner?.name, docs: v.documents, onDoc })).filter(Boolean);
    return blocks.length ? h('section', { class: 'tier', 'aria-label': TIER_NAMES[t] }, h('h2', { class: 'h-section', style: { fontSize: '24px' } }, TIER_NAMES[t]), h('div', { class: 'sections' }, blocks)) : null;
  });

  // Partnerns delade uppgifter (gemensamma lån visas en gång – hos kunden).
  let partnerBlock = null;
  if (v.partner) {
    const myParts = new Set((v.passport.tier1?.['mortgage.parts']?.value || []).map((p) => p.id));
    const blocks = Object.entries(v.partner.data).map(([sid, fields]) => {
      const s = SECTIONS.find((x) => x.id === sid);
      if (!s) return null;
      const data = { ...fields };
      if (data['mortgage.parts']) {
        const only = data['mortgage.parts'].value.filter((p) => !(p.ownership === 'joint' && myParts.has(p.id)));
        if (only.length) data['mortgage.parts'] = { ...data['mortgage.parts'], value: only }; else delete data['mortgage.parts'];
      }
      return sectionBlock(s, data, { label: true });
    }).filter(Boolean);
    partnerBlock = h('section', { class: 'tier partner-tier', 'aria-label': `Partner: ${v.partner.name}` },
      h('h2', { class: 'h-section', style: { fontSize: '24px' } }, `Partner: ${v.partner.name}`),
      h('p', { class: 'small' }, `Det ${v.partner.name} själv har valt att dela, med eget godkännande. Gemensamma lån visas en gång, under kunden.`),
      blocks.length ? h('div', { class: 'sections' }, blocks) : h('p', { class: 'small' }, 'Inget delat.'));
  }

  mount(container, backLink,
    h('header', { class: 'cust-head card' },
      h('div', { class: 'cust-main' },
        h('p', { class: 'eyebrow' }, `Delat ${fmt.dateTime(v.sharedAt)}`),
        h('h1', null, c.name),
        h('dl', { class: 'cust-facts' },
          h('dt', null, 'Ålder'), h('dd', null, c.age != null ? `${c.age} år` : '–'),
          h('dt', null, 'Personnummer'), h('dd', null, pnrEl, ' ', pnrBtn),
          h('dt', null, 'E-post'), h('dd', null, c.email ? h('a', { href: `mailto:${c.email}` }, c.email) : '–'),
          h('dt', null, 'Telefon'), h('dd', null, c.phone ? h('a', { href: `tel:${c.phone.replace(/[\s-]/g, '')}` }, c.phone) : '–'),
          h('dt', null, 'Ort'), h('dd', null, c.city || '–'),
          h('dt', null, 'Hushåll'), h('dd', null, v.household && v.partner ? h('span', null, icon('household'), ` Delat som hushåll med ${v.partner.name}`) : 'Nej'))),
      cr ? h('section', { class: 'contact-request', 'aria-labelledby': 'cr-title' },
        h('h2', { id: 'cr-title', class: 'h4' }, 'Vill bli kontaktad'),
        h('p', { class: 'cr-line' }, h('b', null, CHANNEL[cr.channel] || cr.channel), ` · ${(BEST_TIME[cr.bestTime] || '').toLowerCase()}`),
        h('p', { class: 'cr-line' }, cr.topics.map((t) => TOPIC[t] || t).join(', ')),
        cr.message ? h('blockquote', { class: 'cr-message' }, cr.message) : null,
        h('p', { class: 'tiny muted', style: { margin: 0 } }, `Bad om kontakt ${fmt.dateTime(cr.createdAt)}`)) : null),
    h('div', { class: 'pass-layout' },
      h('div', { class: 'stack-lg' },
        h('section', { 'aria-labelledby': 'm-title' },
          h('h2', { id: 'm-title', class: 'h-section', style: { fontSize: '24px' } }, 'Nyckeltal'),
          h('div', { class: 'metrics' }, v.metrics.map(metricCard)),
          h('p', { class: 'tiny muted', style: { marginTop: '10px' } }, 'Uträknat från kundens egna uppgifter vid delningen. Banken gör egen kreditprövning, KYC och UC.')),
        tiers, partnerBlock,
        h('section', { class: 'card', 'aria-labelledby': 'd-title' },
          h('h2', { id: 'd-title', class: 'h4', style: { fontSize: '18px' } }, 'Dokument'),
          v.documents.length
            ? h('ul', { class: 'upload-list' }, v.documents.map((d) => h('li', null, h('span', { class: 'name' }, icon('doc'), h('span', null, d.fileName)),
              h('span', { class: 'row', style: { gap: '8px', flexWrap: 'nowrap' } }, h('span', { class: 'meta' }, fmt.fileSize(d.size)), h('button', { type: 'button', class: 'btn btn-ghost btn-sm', onclick: () => onDoc(d) }, 'Visa')))))
            : h('p', { class: 'small', style: { margin: 0 } }, 'Kunden har inte delat några dokument med er.'),
          h('p', { class: 'tiny muted', style: { margin: '8px 0 0' } }, 'Bara dokument kunden har samtyckt till. Varje öppning loggas.'))),
      h('aside', { class: 'pass-side' }, statusPanel(v, reload), assigneePanel(v, colleagues, me, reload), notesPanel(v, reload), exportPanel(v, reload), consentPanel(v))));
  container.querySelectorAll('.upload-list svg, .cust-facts svg').forEach((s) => { s.style.width = '16px'; s.style.display = 'inline-block'; s.style.verticalAlign = '-3px'; });
}

export { badge };
