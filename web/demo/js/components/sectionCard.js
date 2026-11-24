// Sektionskort på passet: status (Ifyllt / Saknas X / Valfritt), rader och knapp.
import { h } from '../dom.js';
import { fieldRow } from './fieldRow.js';
import { sectionStatus } from '../derive.js';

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
  return h('article', { class: 'card section-card', 'aria-labelledby': titleId },
    h('div', { class: 'card-head' },
      h('div', { class: 'title' }, h('h3', { id: titleId, class: 'h4', style: { fontSize: '18px', margin: 0 } }, section.title)),
      statusPill(st)),
    rows.length ? h('div', { class: 'rows' }, rows) : (section.intro ? h('p', { class: 'small', style: { margin: 0 } }, section.intro) : null),
    h('div', { class: 'actions' },
      h('a', { class: 'link-arrow', href: `#/redigera/${section.id}`, 'aria-label': `${btnLabel}: ${section.title}` }, btnLabel)));
}
