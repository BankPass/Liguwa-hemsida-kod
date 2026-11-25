// Hjälpare för tillgångsposter (investeringar, sparkonton, pension, övriga tillgångar).
// Rena funktioner som används av både vyerna och mock-API:t.
import { ASSET_FIELDS, sectionById } from './sections.js';
import * as fmt from './format.js';

export const kindOf = (cfg, v) => cfg.kinds.find((k) => k.v === v) || cfg.kinds[cfg.kinds.length - 1];

/** Etiketter för en typ, där typen kan skriva över tillgångstypens standard. */
export function labelsFor(cfg, kind) {
  const k = kindOf(cfg, kind);
  return {
    nameLabel: k.nameLabel || cfg.nameLabel,
    namePlaceholder: k.namePlaceholder || cfg.namePlaceholder || '',
    valueLabel: k.valueLabel || cfg.valueLabel,
    nameJoin: k.nameJoin || cfg.nameJoin || '·',
  };
}

/** Detaljfält som gäller för en viss post. */
export function detailsFor(cfg, item) {
  return cfg.details.filter((d) => (!d.kinds || d.kinds.includes(item.kind)) && (!d.showIf || d.showIf(item)));
}

/** "ISK · Avanza" – rubriken på en rad. */
export function itemTitle(cfg, item) {
  const k = kindOf(cfg, item.kind);
  const name = item[cfg.nameKey];
  return name ? `${k.short} · ${name}` : k.short;
}

/** "ISK hos Avanza" – används i toasts. */
export function itemPhrase(cfg, item) {
  const k = kindOf(cfg, item.kind);
  const { nameJoin } = labelsFor(cfg, item.kind);
  const name = item[cfg.nameKey];
  if (!name) return k.short;
  return nameJoin === '·' ? `${k.short} · ${name}` : `${k.short} ${nameJoin} ${name}`;
}

const optLabel = (def, v) => def.options?.find((o) => o.v === v)?.l ?? v;

/** Text för ett detaljvärde. */
export function detailText(def, v) {
  if (v === null || v === undefined || v === '' || (Array.isArray(v) && !v.length)) return null;
  switch (def.type) {
    case 'money': return def.suffix === 'kr/mån' ? fmt.krMonth(v) : fmt.kr(v);
    case 'percent': return def.suffix === '% per år' ? `${fmt.rate(v)} per år` : fmt.pct(v);
    case 'yesno': return v ? 'Ja' : 'Nej';
    case 'chips': return v.map((x) => optLabel(def, x)).join(', ');
    case 'select': case 'radio': return optLabel(def, v);
    default: return String(v);
  }
}

/** "Fonder, aktier · 3 000 kr/mån" – undertexten på en rad i Mitt pass. */
export function itemSub(cfg, item, { partnerName = null } = {}) {
  const parts = [];
  for (const d of detailsFor(cfg, item)) {
    if (d.key === 'ownership' || d.key === 'share') continue;
    let t = detailText(d, item[d.key]);
    if (!t) continue;
    if (d.key === 'fundFeePct') t = `fondavgift ${t}`;
    else if (d.key === 'fee') t = `avgift ${t}`;
    else if (d.key === 'movable') t = `går att flytta: ${t.toLowerCase()}`;
    else if (d.key === 'loan') t = `lån ${t}`;
    else if (d.key === 'rentIncome') t = `hyra ${t}`;
    else if (d.key === 'ownershipPct') t = `ägarandel ${t}`;
    else if (d.key === 'financed') t = item.financed ? 'lån eller leasing kopplat' : 'inget lån kopplat';
    else if (d.key === 'isOwnCompany') t = item.isOwnCompany ? 'eget bolag' : null;
    if (t) parts.push(t);
  }
  if (item.ownership === 'joint') parts.push(`${partnerName ? `gemensamt med ${partnerName}` : 'gemensamt'}, din andel ${fmt.pct(item.share ?? 50)}`);
  return parts.join(' · ');
}

export const sumValue = (items) => (Array.isArray(items) ? items.reduce((s, it) => s + (Number(it.value) || 0), 0) : 0);
export const sumKey = (items, key) => (Array.isArray(items) ? items.reduce((s, it) => s + (Number(it[key]) || 0), 0) : 0);

/** Fördelning per typ: [{ kind, label, value, pct }], störst först. Bara det kunden själv har fyllt i. */
export function distribution(cfg, items) {
  const total = sumValue(items);
  if (!total) return [];
  const by = new Map();
  for (const it of items) by.set(it.kind, (by.get(it.kind) || 0) + (Number(it.value) || 0));
  const rows = [...by.entries()].filter(([, v]) => v > 0).map(([kind, value]) => ({ kind, label: kindOf(cfg, kind).short, value, pct: (value / total) * 100 }));
  rows.sort((a, b) => b.value - a.value);
  // Avrunda så att procenten summerar till 100.
  let acc = 0;
  rows.forEach((r, i) => { r.rounded = i === rows.length - 1 ? 100 - acc : Math.round(r.pct); acc += r.rounded; });
  return rows;
}

/**
 * Totalt fritt sparat kapital: sparkonton (tier 2) + investeringar (tier 1), inte IPS och inte pension.
 * freeCapital(tier1Values, tier2Values)
 */
export function freeCapital(tier1Values, tier2Values) {
  const sav = tier2Values?.['savings.liquid'];
  const inv = tier1Values?.investments;
  if (!(Array.isArray(sav) && sav.length) && !(Array.isArray(inv) && inv.length)) return null;
  const s = sumValue(sav);
  const i = Array.isArray(inv) ? sumValue(inv.filter((it) => it.kind !== 'ips')) : 0;
  return s + i;
}

/** Partnerns poster utan de gemensamma som redan finns hos dig (visas en gång). */
export function partnerOnly(partnerItems, myItems) {
  const mine = new Set((myItems || []).map((x) => x.id));
  return (partnerItems || []).filter((x) => !(x.ownership === 'joint' && mine.has(x.id)));
}

/** Avatartext: leverantörens initialer ("Avanza" → "AV", "Danske Bank" → "DB"). */
export function initials(name) {
  const words = String(name || '').trim().split(/\s+/).filter(Boolean);
  if (!words.length) return '?';
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return (words[0][0] + words[1][0]).toUpperCase();
}

export const assetFieldByKey = (key) => ASSET_FIELDS.find((x) => x.field.key === key);

/** Finns posten som ett dokument hör till kvar? (dokument på en borttagen post visas inte). */
export function docTargetExists(passport, doc) {
  const [base, itemId] = String(doc.fieldPath).split('#');
  if (!itemId) return true;
  const [tier, ...rest] = base.split('.');
  const items = passport?.[tier]?.[rest.join('.')]?.value;
  return Array.isArray(items) && items.some((x) => x.id === itemId);
}

export { sectionById };
