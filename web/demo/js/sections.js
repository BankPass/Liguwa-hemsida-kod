// Fältdefinitioner per tier och sektion. Läses från schema/passport.json (den enda källan, delad med backend)
// via den genererade modulen passport-schema.js. Deklarativa villkor görs om till funktioner här,
// så att passet, formulären och förhandsvisningen kan använda dem som förut.
import RAW from './passport-schema.js';

/** { field, equals } | { field, isEmpty } | { field, includes } | { anyOf: [...] } | { notKinds } | { always } */
export function condHolds(c, obj) {
  if (!c) return true;
  if (c.always) return true;
  if (c.anyOf) return c.anyOf.some((x) => condHolds(x, obj));
  if (c.notKinds) return !c.notKinds.includes(obj?.kind);
  if (!c.field) return true;
  const v = obj?.[c.field];
  if (c.isEmpty) return v == null || (Array.isArray(v) && v.length === 0);
  if (c.includes !== undefined) return Array.isArray(v) && v.includes(c.includes);
  if ('equals' in c) return v === c.equals;
  return true;
}

const FN_KEYS = new Set(['showIf', 'countsAsFree']);

function hydrate(v, key) {
  if (Array.isArray(v)) return v.map((x) => hydrate(x));
  if (v && typeof v === 'object') {
    if (key && FN_KEYS.has(key)) { const c = v; return (obj) => condHolds(c, obj); }
    if (key === 'pattern' && typeof v.regex === 'string') return new RegExp(v.regex, v.flags || '');
    const out = {};
    for (const [k, x] of Object.entries(v)) out[k] = hydrate(x, k);
    return out;
  }
  return v;
}

const schema = hydrate(RAW);

export const TIERS = schema.tiers;
export const SECTIONS = schema.sections;

export const TIER1_STEPS = SECTIONS.filter((s) => s.tier === 'tier1');
export const sectionById = (id) => SECTIONS.find((s) => s.id === id);
export const sectionsInTier = (tier) => SECTIONS.filter((s) => s.tier === tier);
export const tierById = (id) => TIERS.find((t) => t.id === id);

const findField = (key) => SECTIONS.flatMap((s) => s.fields).find((f) => f.key === key);
const loanCol = (key) => findField('mortgage.parts').columns.find((c) => c.key === key);
export const BINDINGS = loanCol('binding').options;
export const OWNERSHIP = loanCol('ownership').options;
export const ASSET_TYPES = Object.fromEntries(SECTIONS.flatMap((s) => s.fields).filter((f) => f.type === 'assets').map((f) => [f.key === 'savings.liquid' ? 'savings' : f.key === 'pension.occupational' ? 'pension' : f.key, f.asset]));
export const PROVIDERS = ASSET_TYPES.investments.suggestions;
export const HOLDINGS = ASSET_TYPES.investments.details.find((d) => d.key === 'holdings').options;

/** Hitta fältdefinition och sektion utifrån fieldPath ("tier1.home.value" eller "tier1.investments#inv_x"). */
export function fieldByPath(path) {
  const [base, itemId] = String(path).split('#');
  const [tier, ...rest] = base.split('.');
  const key = rest.join('.');
  for (const s of SECTIONS) {
    if (s.tier !== tier) continue;
    const f = s.fields.find((x) => x.key === key);
    if (f) return { section: s, field: f, tier, key, itemId: itemId || null };
  }
  return null;
}

export const fieldPath = (section, field) => `${section.tier}.${field.key}`;

/** Sektioner som kan delas inom hushållet. */
export const HOUSEHOLD_SHAREABLE = SECTIONS.filter((s) => s.tier !== 'tier3').map((s) => s.id);

/** Alla tillgångsfält ({ section, field }). */
export const ASSET_FIELDS = SECTIONS.flatMap((s) => s.fields.filter((f) => f.type === 'assets').map((f) => ({ section: s, field: f })));
