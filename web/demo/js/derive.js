// Härledda värden och status per sektion. Rena funktioner som används av både
// vyerna (live i formulär) och mock-API:t.
import { SECTIONS, TIER1_STEPS } from './sections.js';
import { isEmptyValue } from './validate.js';
import { ageFrom } from './format.js';

/** { nyckel: värde } för en tier ur passets fältomslag. */
export function valuesOf(tierData = {}) {
  const out = {};
  for (const [k, f] of Object.entries(tierData)) out[k] = f?.value;
  return out;
}

export const sumMortgage = (parts) => (Array.isArray(parts) ? parts.reduce((s, p) => s + (Number(p.amount) || 0), 0) : 0);

/** Belåningsgrad i procent (en decimal) eller null om något saknas. */
export function ltv(parts, homeValue) {
  const total = sumMortgage(parts);
  if (!total || !homeValue || !(homeValue > 0)) return null;
  return Math.round((total / homeValue) * 1000) / 10;
}

/** Hushållets bruttoinkomst: egen inkomst + det partnern själv har delat. */
export function householdGross(ownIncome, partnerIncome) {
  if (ownIncome == null && partnerIncome == null) return null;
  return (Number(ownIncome) || 0) + (Number(partnerIncome) || 0);
}

export const ageFromIdentity = (identity) => ageFrom(identity?.birthDate);

export function isFieldFilled(def, value) {
  return !isEmptyValue(def, value) && !(typeof value === 'number' && Number.isNaN(value));
}

/** Status för en sektion. vals = { nyckel: värde } för sektionens tier. */
export function sectionStatus(section, vals) {
  const visible = section.fields.filter((f) => !f.showIf || f.showIf(vals));
  const filled = visible.filter((f) => isFieldFilled(f, vals[f.key]));
  // Frivillig sektion i tier 1 (investeringar): ifylld när man har svarat, annars valfri.
  if (section.tier === 'tier1' && section.optional) {
    return filled.length ? { state: 'ok', label: 'Ifyllt', missing: 0 } : { state: 'optional', label: 'Valfritt', missing: 0 };
  }
  if (section.tier === 'tier1') {
    const missing = visible.filter((f) => f.required && !isFieldFilled(f, vals[f.key]));
    if (!missing.length) return { state: 'ok', label: 'Ifyllt', missing: 0 };
    return { state: 'missing', label: `Saknas ${missing.length} ${missing.length === 1 ? 'uppgift' : 'uppgifter'}`, missing: missing.length, fields: missing };
  }
  if (!filled.length) return { state: 'optional', label: 'Valfritt', missing: 0 };
  if (filled.length === visible.length) return { state: 'ok', label: 'Ifyllt', missing: 0 };
  return { state: 'partial', label: 'Delvis ifyllt', missing: visible.length - filled.length };
}

/** Saknade tier 1-uppgifter, grupperade per sektion. */
export function tier1Missing(passport) {
  const vals = valuesOf(passport?.tier1);
  // Frivilliga sektioner (investeringar) blockerar aldrig delning.
  return TIER1_STEPS.filter((s) => !s.optional).map((s) => ({ section: s, status: sectionStatus(s, vals) })).filter((x) => x.status.state !== 'ok');
}

export const tier1Complete = (passport) => tier1Missing(passport).length === 0;
export const tier1Empty = (passport) => Object.keys(passport?.tier1 || {}).length === 0;

/** Alla ifyllda fältvägar i en tier ("tier2.pension.private"). */
export function filledPaths(passport, tier) {
  const vals = valuesOf(passport?.[tier]);
  const out = [];
  for (const s of SECTIONS.filter((x) => x.tier === tier)) {
    for (const f of s.fields) {
      if (f.showIf && !f.showIf(vals)) continue;
      if (isFieldFilled(f, vals[f.key])) out.push(`${tier}.${f.key}`);
    }
  }
  return out;
}

export function tierHasData(passport, tier) {
  return filledPaths(passport, tier).length > 0;
}
