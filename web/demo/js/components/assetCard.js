// Visning av tillgångar: summering, fördelningsstapel och en rad per post.
// Bara det kunden själv har fyllt i – ingen bedömning, värdering eller jämförelse.
import { h } from '../dom.js';
import { icon } from '../icons.js';
import * as fmt from '../format.js';
import { sourceBadge, badge } from './sourceBadge.js';
import { fieldRow } from './fieldRow.js';
import { statusPill } from './sectionCard.js';
import { assetDialog } from './assetPicker.js';
import { kindOf, itemTitle, itemSub, sumValue, sumKey, distribution, initials } from '../assets.js';
import { sectionStatus } from '../derive.js';

const TOTAL_LABEL = {
  investments: 'Totalt investerat',
  'savings.liquid': 'Totalt på sparkonton',
  'pension.occupational': 'Totalt pensionskapital',
  otherAssets: 'Totalt värde',
};
const BAR_COLORS = ['var(--plum)', 'var(--ok)', 'var(--plum-700)', 'var(--plum-100)', 'var(--foil)', 'var(--plum-900)', 'var(--ink-soft)'];

function summary(def, items) {
  const cfg = def.asset;
  const total = sumValue(items);
  const monthly = cfg.monthlyKey ? sumKey(items, cfg.monthlyKey) : 0;
  return h('div', { class: 'asset-sum' },
    h('div', { class: 'asset-sum-item' },
      h('span', { class: 'k' }, TOTAL_LABEL[def.key] || 'Totalt'),
      h('span', { class: 'v' }, fmt.kr(total)),
      sourceBadge('derived')),
    monthly > 0 ? h('div', { class: 'asset-sum-item' },
      h('span', { class: 'k' }, 'Månadssparande totalt'),
      h('span', { class: 'v' }, fmt.krMonth(monthly)),
      sourceBadge('derived')) : null);
}

function bar(def, items) {
  const rows = distribution(def.asset, items);
  if (!rows.length) return null;
  const legend = rows.map((r) => `${r.label} ${r.rounded} %`).join(' · ');
  return h('div', { class: 'asset-bar-wrap' },
    h('div', { class: 'asset-bar', role: 'img', 'aria-label': `Fördelning per kontotyp av det du har fyllt i: ${legend}` },
      rows.map((r, i) => h('span', { class: 'seg', style: { width: `${r.pct}%`, background: BAR_COLORS[i % BAR_COLORS.length] }, title: `${r.label} ${r.rounded} %` }))),
    h('p', { class: 'asset-legend', 'aria-hidden': 'true' }, rows.map((r, i) => h('span', null,
      h('i', { class: 'dot', style: { background: BAR_COLORS[i % BAR_COLORS.length] } }), `${r.label} ${r.rounded} %`))));
}

/** En rad: avatar, "ISK · Avanza", undertext, värde, källa och datum. Klickbar om onEdit finns. */
export function assetRow(def, item, { onEdit = null, partnerName = null, owner = null } = {}) {
  const cfg = def.asset;
  const k = kindOf(cfg, item.kind);
  const sub = itemSub(cfg, item, { partnerName });
  const content = [
    h('span', { class: 'asset-av', 'aria-hidden': 'true' }, initials(item[cfg.nameKey] || k.short)),
    h('span', { class: 'asset-main' },
      h('span', { class: 'asset-title' }, itemTitle(cfg, item)),
      sub ? h('span', { class: 'asset-sub' }, sub) : null,
      owner ? h('span', { class: 'asset-owner' }, owner) : null),
    h('span', { class: 'asset-right' },
      h('span', { class: 'asset-val' }, fmt.kr(item.value)),
      h('span', { class: 'asset-meta' },
        sourceBadge(item.source || 'self_declared'),
        item.ownership === 'joint' ? badge('Gemensamt', 'badge-joint') : null,
        item.updatedAt ? h('time', { datetime: item.updatedAt }, `Uppdaterad ${fmt.shortDate(item.updatedAt)}`) : null)),
  ];
  if (onEdit) {
    return h('li', null, h('button', { type: 'button', class: 'asset-row is-btn', id: `row-${item.id}`, dataset: { section: def.key }, onclick: () => onEdit(item), 'aria-label': `${itemTitle(cfg, item)}, ${fmt.kr(item.value)}. Ändra` },
      content, h('span', { class: 'asset-chev', 'aria-hidden': 'true' }, icon('chevron'))));
  }
  return h('li', null, h('div', { class: 'asset-row' }, content));
}

/** Tom vy med snabbval: ett klick öppnar dialogen direkt i steg 2. */
function emptyState(def, onAdd) {
  const cfg = def.asset;
  return h('div', { class: 'asset-empty' },
    h('p', { class: 'asset-empty-title' }, cfg.empty.title),
    h('p', { class: 'small' }, cfg.empty.text),
    onAdd ? h('div', { class: 'quick-tiles' }, cfg.empty.quick.map((v) => {
      const k = kindOf(cfg, v);
      return h('button', { type: 'button', class: 'quick-tile', onclick: () => onAdd(v), 'aria-label': `Lägg till ${k.l}` }, icon(k.icon), h('span', null, k.short));
    })) : null);
}

/**
 * assetBlock(def, { items, onAdd(kind), onEdit(item), partnerName, showBar })
 * Själva listan med summering – används i Mitt pass och på redigeringssidan.
 */
export function assetBlock(def, { items = [], onAdd = null, onEdit = null, partnerName = null }) {
  if (!items.length) return emptyState(def, onAdd);
  return h('div', { class: 'asset-block' },
    summary(def, items),
    def.asset.bar ? bar(def, items) : null,
    h('ul', { class: 'asset-rows' }, items.map((it) => assetRow(def, it, { onEdit, partnerName }))));
}

/** Öppnar dialogen för en sektion. */
export function openAssetDialog({ section, def, getItems, docs, item = null, kind = null, onChange }) {
  return assetDialog({ sectionId: section.id, fieldKey: def.key, getItems, docs, item, kind, onChange });
}

/**
 * Sektionskort i Mitt pass för en sektion med tillgångar.
 * assetSectionCard(section, { tierData, docs, derivedRows, onDoc, ctx, onChange })
 */
export function assetSectionCard(section, { tierData = {}, docs = [], derivedRows = [], onDoc, ctx = {}, onChange }) {
  const assetDefs = section.fields.filter((f) => f.type === 'assets');
  const main = assetDefs[0];
  const items = tierData[main.key]?.value || [];
  const titleId = `sec-${section.id}`;
  const vals = {};
  for (const [k, f] of Object.entries(tierData)) vals[k] = f?.value;

  const open = (opts) => openAssetDialog({ section, def: main, getItems: () => tierData[main.key]?.value || [], docs, onChange, ...opts });

  const addBtn = h('button', { type: 'button', class: 'btn btn-ghost btn-sm add-asset', id: `add-${section.id}`, onclick: () => open({}) }, icon('plus'), main.asset.addLabel);
  const count = items.length;
  // Svarat nej på ja/nej-frågan: sparad tom lista.
  const answeredNo = !!main.gate && Array.isArray(tierData[main.key]?.value) && !count;
  const pill = count
    ? h('span', { class: 'status status-ok' }, fmt.plural(count, main.asset.noun, main.asset.nounPl))
    : answeredNo ? h('span', { class: 'status status-ok' }, `Inga ${main.asset.nounPl}`)
      : statusPill(sectionStatus(section, vals));

  const otherRows = section.fields.filter((f) => f.type !== 'assets' && tierData[f.key]).map((f) => fieldRow({
    def: f, field: tierData[f.key], docs: docs.filter((d) => d.fieldPath === `${section.tier}.${f.key}`), onDoc, ctx,
  }));
  for (const d of derivedRows) {
    otherRows.push(fieldRow({
      label: d.label, def: { type: 'text' },
      valueEl: d.value != null ? document.createTextNode(d.value) : null,
      source: 'derived', updatedAt: d.value != null ? 'derived' : null, help: d.help,
      emptyText: d.emptyText || 'Räknas ut när uppgifterna finns',
    }));
  }
  const hasOtherFields = section.fields.some((f) => f.type !== 'assets');

  return h('article', { class: `card section-card asset-card${section.layout === 'wide' ? ' is-wide' : ''}`, 'aria-labelledby': titleId },
    h('div', { class: 'card-head' },
      h('div', { class: 'title' },
        h('h3', { id: titleId, class: 'h4', style: { fontSize: section.layout === 'wide' ? '22px' : '18px', margin: 0 } }, section.title),
        pill),
      addBtn),
    answeredNo
      ? h('div', { class: 'rows' }, fieldRow({
        label: main.gate, def: { type: 'text' }, valueEl: document.createTextNode('Nej'),
        source: tierData[main.key].source, updatedAt: tierData[main.key].updatedAt,
        help: `Har du ${main.asset.nounPl} ändå kan du lägga till dem när som helst.`,
      }))
      : assetBlock(main, { items, onAdd: (kind) => open({ kind }), onEdit: (item) => open({ item }), partnerName: ctx.partnerName }),
    otherRows.length ? h('div', { class: 'rows asset-extra' }, otherRows) : null,
    hasOtherFields ? h('div', { class: 'actions' },
      h('a', { class: 'link-arrow', href: `#/redigera/${section.id}`, 'aria-label': `Fler uppgifter: ${section.title}` }, 'Fler uppgifter')) : null);
}

/**
 * Tillgångslistan på redigeringssidan. Ändringar sparas direkt via dialogen,
 * så listan hämtar om sina poster efteråt (getItems/setItems håller formulärets utkast i synk).
 */
export function assetEditor(section, def, { getItems, setItems, docs, onChanged = () => {}, api }) {
  const wrap = h('div', { class: 'asset-editor' });
  const open = (opts) => openAssetDialog({ section, def, getItems, docs, onChange: reload, ...opts });
  async function reload() {
    try {
      const p = await api.passport.get();
      setItems(p.passport[section.tier]?.[def.key]?.value || []);
      docs.splice(0, docs.length, ...p.documents);
    } catch { /* behåll det som visas */ }
    const focusedId = document.activeElement?.id;
    render();
    onChanged();
    if (focusedId && !document.getElementById('modal-root')?.children.length) {
      (document.getElementById(focusedId) || wrap.querySelector('.add-asset'))?.focus();
    }
  }
  function render() {
    const items = getItems() || [];
    const addBtn = h('button', { type: 'button', class: 'btn btn-ghost add-asset', id: `add-${section.id}-${def.key.replace(/\W/g, '-')}`, onclick: () => open({}) }, icon('plus'), def.asset.addLabel);
    wrap.replaceChildren(
      h('div', { class: 'row-between', style: { marginBottom: '8px' } },
        h('h3', { class: 'h4', style: { fontSize: '16px', margin: 0 } }, def.label),
        items.length ? addBtn : null),
      assetBlock(def, { items, onAdd: (kind) => open({ kind }), onEdit: (item) => open({ item }) }),
      !items.length ? h('div', { style: { marginTop: '10px' } }, addBtn) : null,
      h('p', { class: 'tiny muted', style: { margin: '8px 0 0' } }, 'Det du lägger till här sparas direkt.'));
  }
  render();
  return wrap;
}
