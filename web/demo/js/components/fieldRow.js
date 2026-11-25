// En rad per fält: etikett (k), värde (v) och källa (s) – som passraderna på liguwa.com.
import { h } from '../dom.js';
import * as fmt from '../format.js';
import { icon } from '../icons.js';
import { sourceBadge, badge } from './sourceBadge.js';
import { BINDINGS, OWNERSHIP } from '../sections.js';
import { itemTitle, itemSub } from '../assets.js';

const optLabel = (def, v) => def.options?.find((o) => o.v === v)?.l ?? v;

/** Text för ett enskilt värde. */
export function valueText(def, v) {
  if (v === undefined || v === null || v === '') return '–';
  switch (def.type) {
    case 'money': return def.suffix === 'kr/mån' ? fmt.krMonth(v) : fmt.kr(v);
    case 'rate': return fmt.rate(v);
    case 'percent': return fmt.pct(v);
    case 'int': return fmt.int(v);
    case 'date': return fmt.isoDay(v);
    case 'yesno': return v ? 'Ja' : 'Nej';
    case 'select': case 'radio': return optLabel(def, v);
    case 'chips': return v.length ? v.map((x) => optLabel(def, x)).join(', ') : '–';
    default: return String(v);
  }
}

/** Värde som DOM – listor blir en underlista. */
export function valueNode(def, v, { jointIds = null, partnerName = null } = {}) {
  if (def.type === 'assets') return assetList(def, v, { partnerName });
  if (def.type !== 'list') return document.createTextNode(valueText(def, v));
  if (!Array.isArray(v)) return document.createTextNode('–');
  if (!v.length) return document.createTextNode(def.gate ? 'Inga' : '–');
  if (def.key === 'mortgage.parts') return loanList(v, { jointIds, partnerName });
  return h('ul', { class: 'sublist' }, v.map((item, i) => {
    const parts = def.columns.filter((c) => item[c.key] !== null && item[c.key] !== undefined && item[c.key] !== '' && (!c.showIf || c.showIf(item)));
    return h('li', null,
      h('span', { class: 'lbl' }, `${def.itemLabel} ${i + 1}`),
      parts.map((c, j) => [j ? h('span', { class: 'sep', 'aria-hidden': 'true' }, '·') : null,
        h('span', { title: c.label }, c.type === 'money' && /monthly|amortization/.test(c.key) ? fmt.krMonth(item[c.key]) : valueText(c, item[c.key]))]));
  }));
}

/** Tillgångar som underlista: typ, leverantör, värde och detaljer (förhandsvisning, partner). */
function assetList(def, items, { partnerName }) {
  if (!Array.isArray(items) || !items.length) return document.createTextNode(Array.isArray(items) && def.gate ? 'Inga' : '–');
  return h('ul', { class: 'sublist' }, items.map((it) => {
    const sub = itemSub(def.asset, it, { partnerName });
    return h('li', null,
      h('span', { class: 'lbl' }, itemTitle(def.asset, it)),
      h('span', null, fmt.kr(it.value)),
      sub ? [h('span', { class: 'sep', 'aria-hidden': 'true' }, '·'), h('span', { class: 'sub' }, sub)] : null,
      sourceBadge(it.source || 'self_declared'));
  }));
}

function loanList(parts, { jointIds, partnerName }) {
  return h('ul', { class: 'sublist' }, parts.map((p, i) => h('li', null,
    h('span', { class: 'lbl' }, `Lånedel ${i + 1} · ${BINDINGS.find((b) => b.v === p.binding)?.l || '–'}`),
    p.ownership === 'joint' ? badge(partnerName ? `Gemensamt med ${partnerName}` : 'Gemensamt', 'badge-joint') : null,
    h('span', { style: { flexBasis: '100%', height: '0' } }),
    h('span', null, fmt.kr(p.amount)), h('span', { class: 'sep' }, '·'),
    h('span', null, fmt.rate(p.rate)), h('span', { class: 'sep' }, '·'),
    h('span', null, p.bank || '–'), h('span', { class: 'sep' }, '·'),
    h('span', { title: 'Villkorsändringsdag / slutdatum' }, `t.o.m. ${fmt.isoDay(p.endDate)}`), h('span', { class: 'sep' }, '·'),
    h('span', { title: 'Amortering' }, `amort. ${fmt.krMonth(p.amortization)}`),
    p.ownership === 'joint' ? [h('span', { class: 'sep' }, '·'), h('span', { title: 'Din andel' }, `din andel ${fmt.pct(p.share)}`)] : null,
    p.discount != null ? [h('span', { class: 'sep' }, '·'), h('span', { title: 'Rabatt på räntan i dag' }, `rabatt ${fmt.rate(p.discount)}`)] : null,
  )));
}

/**
 * fieldRow({ label, def, field, docs, onDoc, help, derived })
 * field = { value, source, updatedAt } eller undefined (saknas)
 */
export function fieldRow({ label, def, field, docs = [], onDoc = null, help = null, valueEl = null, source = null, updatedAt = null, emptyText = 'Inte ifyllt', extraBadge = null, ctx = {} }) {
  const has = field && field.value !== undefined && field.value !== null;
  const v = valueEl || (has ? valueNode(def, field.value, ctx) : null);
  const src = source || field?.source;
  const at = updatedAt || field?.updatedAt;
  return h('div', { class: def.type === 'list' || def.type === 'assets' ? 'frow frow-list' : 'frow' },
    h('span', { class: 'k' }, label || def.label),
    v ? h('span', { class: 'v' }, v) : h('span', { class: 'v empty' }, emptyText),
    h('span', { class: 's' },
      // Tillgångar har källa per post i listan, så fältets egen badge behövs inte.
      (v && src && def.type !== 'assets') ? sourceBadge(src) : null,
      extraBadge,
      (v && src === 'derived') ? h('time', null, 'Räknas om automatiskt')
        : (v && at) ? h('time', { datetime: at }, `Uppdaterad ${fmt.shortDate(at)}`) : null),
    help ? h('span', { class: 'help' }, help) : null,
    docs.length ? h('span', { class: 'docs' }, docs.map((d) => onDoc
      ? h('button', { type: 'button', class: 'doc-pill', onclick: () => onDoc(d), 'aria-label': `Visa dokument ${d.fileName}` }, icon('clip'), h('span', null, d.fileName))
      : h('span', { class: 'doc-pill' }, icon('clip'), h('span', null, d.fileName)))) : null,
  );
}

/** Etikett för någon annans fält: "Din bruttoinkomst per år" → "Bruttoinkomst per år". */
export function neutralLabel(label) {
  const s = String(label).replace(/^(Din|Ditt|Dina)\s+/i, '');
  return s.charAt(0).toUpperCase() + s.slice(1);
}

export { OWNERSHIP };
