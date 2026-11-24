// Sektionskort på passet: status (Ifyllt / Saknas X / Valfritt), rader och knapp.
import { h } from '../dom.js';
import { icon } from '../icons.js';
import { fieldRow } from './fieldRow.js';
import { sectionStatus } from '../derive.js';

// Vilka sektioner som är utfällda. Ligger i minnet så att de förblir öppna när sidan ritas om.
const openSections = new Set();

/**
 * Hopfällbart sektionskort: rubrik, status och ev. en åtgärd syns alltid, resten fälls ut vid klick.
 * foldCard({ section, titleId, pill, headAction, body, extraClass })
 */
export function foldCard({ section, titleId, pill, headAction = null, body, extraClass = '' }) {
  const bodyId = `${titleId}-body`;
  const isOpen = openSections.has(section.id);
  const content = h('div', { class: 'fold-content', id: bodyId, hidden: !isOpen }, body);
  const article = h('article', { class: `card section-card is-fold${isOpen ? ' is-open' : ''}${extraClass}`, 'aria-labelledby': titleId });
  const toggle = h('button', { type: 'button', class: 'fold-toggle', id: titleId, 'aria-expanded': String(isOpen), 'aria-controls': bodyId },
    h('span', { class: 'fold-title' }, section.title),
    pill,
    h('span', { class: 'fold-chev', 'aria-hidden': 'true' }, icon('chevron')));
  toggle.addEventListener('click', () => {
    const open = content.hidden;
    content.hidden = !open;
    toggle.setAttribute('aria-expanded', String(open));
    article.classList.toggle('is-open', open);
    if (open) openSections.add(section.id); else openSections.delete(section.id);
  });
  article.append(h('div', { class: 'fold-head' }, h('h3', { class: 'fold-h' }, toggle), headAction), content);
  return article;
}

export function statusPill(st) {
  const cls = st.state === 'ok' ? 'status-ok' : st.state === 'missing' ? 'status-missing' : 'status-optional';
  return h('span', { class: `status ${cls}` }, st.label);
}

/**
 * sectionCard(section, { tierData, docs, derivedRows, onDoc, ctx })
 * derivedRows: [{ label, value, help }]
 */
export function sectionCard(section, { tierData = {}, docs = [], derivedRows = [], onDoc, ctx = {} }) {
  const vals = {};
  for (const [k, f] of Object.entries(tierData)) vals[k] = f?.value;
  const st = sectionStatus(section, vals);
  const anyFilled = section.fields.some((f) => tierData[f.key]);
  const titleId = `sec-${section.id}`;

  const rows = section.fields
    .filter((f) => !f.showIf || f.showIf(vals))
    .filter((f) => section.tier === 'tier1' || tierData[f.key])
    .map((f) => fieldRow({
      def: f,
      field: tierData[f.key],
      docs: docs.filter((d) => d.fieldPath === `${section.tier}.${f.key}`),
      onDoc,
      ctx,
    }));

  for (const d of derivedRows) {
    rows.push(fieldRow({
      label: d.label,
      def: { type: 'text' },
      valueEl: d.value != null ? document.createTextNode(d.value) : null,
      source: 'derived',
      updatedAt: d.value != null ? 'derived' : null,
      help: d.help,
      emptyText: d.emptyText || 'Räknas ut när uppgifterna finns',
    }));
  }

  const btnLabel = anyFilled ? 'Redigera' : 'Fyll i';
  const editLink = () => h('a', { class: 'link-arrow', href: `#/redigera/${section.id}`, 'aria-label': `${btnLabel}: ${section.title}` }, btnLabel);
  return foldCard({
    // Allt utom grunduppgifterna är frivilligt, så tomma sektioner behöver ingen etikett.
    section, titleId, pill: st.state === 'optional' ? null : statusPill(st),
    // Tomma sektioner får Fyll i direkt i raden, så man inte behöver fälla ut dem först.
    headAction: anyFilled ? null : editLink(),
    body: [
      anyFilled && rows.length ? h('div', { class: 'rows' }, rows) : (section.intro ? h('p', { class: 'small', style: { margin: 0 } }, section.intro) : null),
      anyFilled ? h('div', { class: 'actions' }, editLink()) : null,
    ],
  });
}
