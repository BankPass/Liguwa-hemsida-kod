// 3.2 Mitt pass – översikt över allt kunden har lagt in.
// Ingen poäng, värdering eller jämförelse – bara status per sektion.
import { h, mount } from '../dom.js';
import { icon } from '../icons.js';
import api from '../api/index.js';
import * as fmt from '../format.js';
import { TIERS, sectionsInTier, sectionById } from '../sections.js';
import { valuesOf, ltv, householdGross, tier1Empty, tier1Missing } from '../derive.js';
import { passCard } from '../components/passCard.js';
import { sectionCard } from '../components/sectionCard.js';
import { fieldRow, valueNode, neutralLabel } from '../components/fieldRow.js';
import { openPreview } from '../components/fileUpload.js';
import { assetSectionCard } from '../components/assetCard.js';
import { freeCapital, partnerOnly } from '../assets.js';
import { skeleton, errorPanel } from '../ui.js';
import { toast } from '../components/toast.js';

export function derivedRowsFor(section, { t1, t2 = {}, partner }) {
  if (section.id === 'bolan') {
    const parts = Array.isArray(t1['mortgage.parts']) ? t1['mortgage.parts'].filter((p) => Number(p.amount) > 0) : [];
    if (!parts.length) return [];
    const total = parts.reduce((a, p) => a + Number(p.amount), 0);
    const withRate = parts.filter((p) => p.rate != null && p.rate !== '');
    const rateBase = withRate.reduce((a, p) => a + Number(p.amount), 0);
    const avgRate = rateBase ? withRate.reduce((a, p) => a + Number(p.amount) * Number(p.rate), 0) / rateBase : null;
    const amort = parts.reduce((a, p) => a + (Number(p.amortization) || 0), 0);
    const next = parts.map((p) => p.endDate).filter(Boolean).sort()[0] || null;
    return [
      { label: 'Bolån totalt', value: fmt.kr(total), help: `Summan av ${fmt.plural(parts.length, 'lånedel', 'lånedelar')}.` },
      { label: 'Snittränta', value: avgRate != null ? fmt.rate(avgRate) : null, help: 'Räntan per lånedel, viktad efter belopp.' },
      { label: 'Amortering per månad', value: fmt.krMonth(amort) },
      { label: 'Nästa villkorsändring', value: next ? fmt.isoDay(next) : null, help: 'Den lånedel som först får ny ränta. Då är det enklast att flytta lånet.' },
    ];
  }
  if (section.id === 'sparkonton') {
    const v = freeCapital(t1, t2);
    return [{ label: 'Totalt fritt sparat kapital', value: v != null ? fmt.kr(v) : null,
      help: 'Sparkonton plus investeringar, utom IPS och pension. Pengar du kan ta ut om du behöver. Bankerna ser det som buffert.' }];
  }
  if (section.id === 'bostad') {
    const v = ltv(t1['mortgage.parts'], t1['home.value']);
    return [{ label: 'Belåningsgrad', value: v != null ? fmt.ltvPct(v) : null, help: 'Hur stor del av bostaden som är belånad: summan av bolånen delat med bostadens värde.' }];
  }
  if (section.id === 'inkomst') {
    const pInc = partner?.data?.inkomst?.['income.ownGrossYearly']?.value;
    const own = t1['income.ownGrossYearly'];
    const v = householdGross(own, pInc);
    return [{
      label: 'Hushållets bruttoinkomst per år',
      value: own != null ? fmt.kr(v) : null,
      help: pInc != null ? `Din inkomst plus det ${partner.name} själv har delat.` : 'Bara din egen inkomst. Om din partner kopplar sitt pass och delar sin inkomst räknas den med.',
    }];
  }
  if (section.id === 'hushall') {
    return [{ label: 'Medlåntagare', value: partner ? partner.name : null, help: partner ? 'Kopplad via Hushåll och partner.' : null, emptyText: 'Ingen partner kopplad' }];
  }
  return [];
}

/** Senaste händelsen från bankerna, i neutral text (8.3). */
function latestEvent(active) {
  const evs = active.flatMap((s) => (s.events || []).map((e) => ({ ...e, bank: s.bank.name })));
  if (!evs.length) return null;
  const e = evs.sort((a, b) => b.at.localeCompare(a.at))[0];
  return h('p', { class: 'small latest-event' }, h('b', null, 'Senast: '), `${e.bank} – ${e.text.charAt(0).toLowerCase()}${e.text.slice(1)} (${fmt.shortDate(e.at)}).`);
}

function shareCard(shares) {
  const active = shares.filter((s) => s.status === 'active');
  const banks = [...new Set(active.map((s) => s.bank.name))];
  return h('section', { class: 'card', 'aria-labelledby': 'share-status' },
    h('p', { class: 'eyebrow' }, 'Delning'),
    h('h2', { id: 'share-status', class: 'h-section', style: { fontSize: '24px' } }, banks.length ? `Delat med ${fmt.plural(banks.length, 'bank', 'banker')}` : 'Inte delat ännu'),
    banks.length
      ? h('p', { class: 'small' }, `${fmt.listJoin(banks)}. Du kan återkalla när som helst under Mina delningar.`)
      : h('p', { class: 'small' }, 'Inget delas utan ditt samtycke. Du väljer själv vilka banker som får se ditt pass.'),
    latestEvent(active),
    h('div', { class: 'row' },
      h('a', { class: 'btn btn-primary', href: '#/dela' }, 'Dela med banker'),
      banks.length ? h('a', { class: 'link-arrow', href: '#/delningar' }, 'Mina delningar') : null));
}

function householdBlock(hh, passport) {
  const t1Raw = passport.tier1;
  if (hh.status !== 'linked' || !hh.partner) {
    return h('section', { class: 'card card-muted', 'aria-labelledby': 'hh-title' },
      h('div', { class: 'row-between' },
        h('div', null,
          h('h2', { id: 'hh-title', class: 'h4', style: { fontSize: '18px', margin: 0 } }, 'Hushåll'),
          h('p', { class: 'small', style: { margin: '4px 0 0' } }, hh.status === 'invited'
            ? `Inbjudan skickad ${fmt.shortDate(hh.invite?.sentAt)}. Väntar på att din partner loggar in.`
            : 'Har ni bolånet tillsammans? Koppla ihop ditt pass med din partners.')),
        h('a', { class: 'link-arrow', href: '#/hushall' }, hh.status === 'invited' ? 'Se inbjudan' : 'Koppla partner')));
  }
  const p = hh.partner;
  const myParts = t1Raw['mortgage.parts']?.value || [];
  const partnerParts = p.data?.bolan?.['mortgage.parts']?.value || [];
  const myIds = new Set(myParts.map((x) => x.id));
  const joint = myParts.filter((x) => x.ownership === 'joint');
  const partnerOnlyParts = partnerParts.filter((x) => !(x.ownership === 'joint' && myIds.has(x.id)));
  const sharedSecs = Object.keys(p.data || {}).map(sectionById).filter(Boolean);

  const partnerRows = [];
  for (const s of sharedSecs) {
    for (const f of s.fields) {
      const fld = p.data[s.id][f.key];
      if (!fld) continue;
      if (f.key === 'mortgage.parts') {
        if (!partnerOnlyParts.length) continue;
        partnerRows.push(fieldRow({ label: `${s.title} · bara ${p.name.split(' ')[0]}`, def: f, field: { ...fld, value: partnerOnlyParts } }));
        continue;
      }
      if (f.type === 'assets') {
        // Gemensamma poster finns redan i ditt pass – visas en gång.
        const only = partnerOnly(fld.value, passport[s.tier]?.[f.key]?.value);
        if (!only.length) continue;
        partnerRows.push(fieldRow({ label: `${s.title} · bara ${p.name.split(' ')[0]}`, def: f, field: { ...fld, value: only } }));
        continue;
      }
      partnerRows.push(fieldRow({ label: `${s.title} · ${neutralLabel(f.label)}`, def: f, field: fld }));
    }
  }

  return h('section', { class: 'card', 'aria-labelledby': 'hh-title' },
    h('div', { class: 'card-head' },
      h('div', null,
        h('p', { class: 'eyebrow' }, 'Hushåll'),
        h('h2', { id: 'hh-title', class: 'h-section', style: { fontSize: '24px', margin: 0 } }, `Du och ${p.name}`)),
      h('a', { class: 'link-arrow', href: '#/hushall' }, 'Hantera')),
    h('div', { class: 'partner-cols' },
      h('div', null,
        h('p', { class: 'col-label' }, 'Gemensamma lån'),
        joint.length
          ? h('div', { class: 'rows' }, fieldRow({
            label: `Låntagare: du och ${p.name}`,
            def: sectionById('bolan').fields[0],
            field: { ...t1Raw['mortgage.parts'], value: joint },
            extraBadge: h('span', { class: 'badge badge-joint' }, 'Gemensamt'),
          }))
          : h('p', { class: 'small' }, 'Inga lånedelar är markerade som gemensamma.')),
      h('div', null,
        h('p', { class: 'col-label' }, `Delat av ${p.name}`),
        partnerRows.length ? h('div', { class: 'rows' }, partnerRows) : h('p', { class: 'small' }, `${p.name} delar inget med dig just nu.`))),
    h('p', { class: 'tiny muted', style: { margin: '12px 0 0' } }, `${p.name} fyller i och styr sina egna uppgifter. Du kan inte ändra dem.`));
}

export default async function passView(container, ctx, { quiet = false } = {}) {
  if (!quiet) mount(container, skeleton());
  let data, hh, shares;
  try {
    [data, hh, shares] = await Promise.all([api.passport.get(), api.household.get(), api.shares.list()]);
  } catch (e) {
    if (!ctx.isCurrent()) return;
    if (quiet) { toast(e.message || 'Det gick inte att uppdatera sidan.', { type: 'error' }); return; }
    mount(container, errorPanel(e, () => passView(container, ctx)));
    return;
  }
  if (!ctx.isCurrent()) return;
  const scrollY = window.scrollY;
  const focusedId = document.activeElement?.id;

  // Efter en ändring i tillgångsdialogen: hämta om och rita upp igen utan laddningsskelett.
  const refresh = () => passView(container, ctx, { quiet: true });

  const { identity, contact, passport, documents, passNo, issuedAt } = data;
  const t1 = valuesOf(passport.tier1);
  const t2 = valuesOf(passport.tier2);
  const partner = hh.status === 'linked' ? hh.partner : null;
  const empty = tier1Empty(passport);
  const missing = tier1Missing(passport);
  const firstName = (identity?.name || '').split(' ')[0];

  const startPanel = empty ? h('section', { class: 'card start-panel', 'aria-labelledby': 'start-title' },
    h('h2', { id: 'start-title', class: 'h-section', style: { fontSize: '24px' } }, 'Fyll i grunduppgifterna – tar ca 3–4 minuter'),
    h('p', null, 'Bolån, bostad, inkomst, hushåll, skulder, investeringar och anmärkningar. Det är det bankerna behöver för att kunna ge dig ett första erbjudande. Investeringarna är frivilliga. Inget delas förrän du själv väljer det.'),
    h('a', { class: 'btn btn-primary', href: '#/redigera/tier1' }, 'Fyll i grunduppgifterna')) : null;

  const missingNote = (!empty && missing.length) ? h('div', { class: 'alert alert-warn' }, icon('info'),
    h('div', null, h('p', null, h('b', null, 'Några grunduppgifter saknas. '),
      'När de är ifyllda kan du dela passet med banker. ',
      h('a', { href: `#/redigera/${missing[0].section.id}` }, 'Fyll i det som saknas')))) : null;

  const ctxRow = { partnerName: partner?.name || null };
  const onDoc = (d) => openPreview(d);

  const tiers = TIERS.map((t) => {
    const secs = sectionsInTier(t.id);
    return h('section', { class: 'tier', 'aria-labelledby': `tier-${t.id}` },
      h('div', { class: 'tier-head' },
        h('p', { class: 'eyebrow' }, t.kicker),
        h('h2', { id: `tier-${t.id}`, class: 'h-section' }, t.title),
        !t.required ? h('p', { class: 'small' }, 'Mer uppgifter ger bankerna bättre underlag för ett erbjudande.') : null),
      h('div', { class: 'sections' }, secs.map((s) => (s.fields.some((f) => f.type === 'assets') ? assetSectionCard : sectionCard)(s, {
        tierData: passport[t.id] || {},
        docs: documents,
        derivedRows: derivedRowsFor(s, { t1, t2, partner }),
        onChange: refresh,
        onDoc,
        ctx: ctxRow,
      }))));
  });

  mount(container,
    h('header', { class: 'page-head row-between', style: { alignItems: 'flex-end' } },
      h('div', null,
        h('p', { class: 'eyebrow' }, 'Mitt pass'),
        h('h1', null, firstName ? `Hej ${firstName}` : 'Mitt pass')),
      h('a', { class: 'link-arrow', href: '#/redigera' }, 'Redigera uppgifter')),
    h('div', { class: 'stack-lg' },
      h('div', { class: 'grid-2', style: { alignItems: 'start' } },
        passCard({ identity, contact, passNo, issuedAt }),
        h('div', { class: 'stack' }, shareCard(shares), householdBlock(hh, passport))),
      startPanel,
      missingNote),
    tiers);
  container.querySelectorAll('.alert > svg').forEach((s) => { s.style.width = '20px'; });
  if (quiet) {
    window.scrollTo({ top: scrollY });
    const modalOpen = document.getElementById('modal-root')?.children.length;
    if (!modalOpen && focusedId) {
      // Fokus tillbaka till samma rad, eller till sektionens lägg till-knapp om raden togs bort.
      const target = document.getElementById(focusedId) || (focusedId.startsWith('row-') ? container.querySelector('.asset-card .add-asset') : null);
      target?.focus({ preventScroll: true });
    }
  }
}

export { valueNode };
