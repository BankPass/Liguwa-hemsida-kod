import { h } from '../dom.js';

const MAP = {
  bankid: { cls: 'badge-ok', label: '✓ BankID-verifierad' },
  document: { cls: 'badge-ok', label: '✓ Dokument bifogat' },
  self_declared: { cls: 'badge-self', label: 'Självdeklarerad' },
  derived: { cls: 'badge-derived', label: 'Uträknat' },
};

export function sourceBadge(source) {
  const m = MAP[source] || MAP.self_declared;
  return h('span', { class: `badge ${m.cls}` }, m.label);
}

export const badge = (label, cls = 'badge-muted') => h('span', { class: `badge ${cls}` }, label);
