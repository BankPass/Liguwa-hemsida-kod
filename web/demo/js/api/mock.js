// Mock-implementation av API:t mot localStorage (via store.js), med 200–500 ms fördröjning.
// Byt ut den här filen mot riktiga anrop när backend (AWS Stockholm) finns.
//
// Regler som mocken håller:
// - Personnumret används aldrig som nyckel, i URL:er eller i loggar. Internt används userId.
// - auditLog får bara tillägg.
// - Partnerns data lämnas bara ut för de sektioner partnern själv har valt att dela.

import * as store from '../store.js';
import { SECTIONS, sectionById, fieldByPath, HOUSEHOLD_SHAREABLE, ASSET_FIELDS } from '../sections.js';
import { valuesOf, tier1Complete, filledPaths, ltv as calcLtv } from '../derive.js';
import { kindOf, detailsFor, freeCapital } from '../assets.js';
import { validateEmail, validatePhone } from '../validate.js';

export const CONSENT_TEXT_VERSION = '2026-11-v1';
const MAX_FILE = 10 * 1024 * 1024;
const ALLOWED_MIME = ['application/pdf', 'image/jpeg', 'image/png'];

export class ApiError extends Error {
  constructor(message, code = 'error') { super(message); this.name = 'ApiError'; this.code = code; }
}

// ---------- Tillstånd ----------

const emptyState = (prefs) => ({
  version: 1,
  userId: null,
  session: null,
  identity: null,
  contact: { email: '', phone: '' },
  passport: { tier1: {}, tier2: {}, tier3: {} },
  documents: [],
  household: { status: 'none', invite: null, partner: null, mySharedSections: [], jointShare: null },
  consents: [],
  shares: [],
  auditLog: [],
  settings: { notifyEmail: true, notifySms: false },
  flags: { welcomed: false },
  prefs: prefs || { theme: 'system', mode: '0A' },
  dev: { failNext: 0 },
});

let state = store.load() || emptyState();
state.prefs = state.prefs || { theme: 'system', mode: '0A' };
state.dev = state.dev || { failNext: 0 };
const persist = () => store.save(state);

// ---------- Migrering av äldre data ----------
// Fas 0 hade sektionen "sparande" med listorna savings.liquid { amount, where },
// investments { type, amount, provider } och pension.occupational { manager, capital, movable }.
// De flyttas till tillgångsformatet { id, kind, provider, value, ... } utan att något försvinner.
const LEGACY_ASSET_MAP = {
  investments: (it) => ({ kind: it.kind ?? it.type ?? 'annat', provider: it.provider ?? null, value: it.value ?? it.amount ?? null }),
  'savings.liquid': (it) => ({ kind: it.kind ?? 'sparkonto', provider: it.provider ?? it.where ?? null, value: it.value ?? it.amount ?? null }),
  'pension.occupational': (it) => ({ kind: it.kind ?? 'tjanste', provider: it.provider ?? it.manager ?? null, value: it.value ?? it.capital ?? null }),
};
const LEGACY_KEYS = { investments: ['type', 'amount'], 'savings.liquid': ['amount', 'where'], 'pension.occupational': ['manager', 'capital'] };

function migrateAssetItem(key, it, fieldAt, cfg) {
  const out = { ...it };
  if (LEGACY_ASSET_MAP[key]) {
    Object.assign(out, LEGACY_ASSET_MAP[key](it));
    for (const k of LEGACY_KEYS[key]) if (!(k === 'provider')) delete out[k];
  }
  if (!cfg.kinds.some((k) => k.v === out.kind)) out.kind = cfg.kinds[cfg.kinds.length - 1].v;
  out.id = out.id || rid('ast');
  out.valueDate = out.valueDate || String(fieldAt || nowIso()).slice(0, 10);
  if (cfg.details.some((d) => d.key === 'ownership')) {
    out.ownership = out.ownership || 'self';
    if (out.ownership === 'self') out.share = 100;
    else out.share = out.share ?? 50;
  }
  out.documentId = out.documentId ?? null;
  out.source = out.source || (out.documentId ? 'document' : 'self_declared');
  out.updatedAt = out.updatedAt || fieldAt || nowIso();
  return out;
}

// Fält som har bytt tier: { nyckel: [från, till] }.
const MOVED_FIELDS = { investments: ['tier2', 'tier1'] };

function migratePassport(passport) {
  if (!passport) return passport;
  for (const [key, [from, to]] of Object.entries(MOVED_FIELDS)) {
    const old = passport[from]?.[key];
    if (!old) continue;
    passport[to] = passport[to] || {};
    const cur = passport[to][key];
    if (!cur) passport[to][key] = old;
    else if (Array.isArray(cur.value) && Array.isArray(old.value)) {
      // Båda finns: slå ihop utan dubbletter, så att inget försvinner.
      const ids = new Set(cur.value.map((x) => x.id).filter(Boolean));
      cur.value = [...cur.value, ...old.value.filter((x) => !x.id || !ids.has(x.id))];
    }
    delete passport[from][key];
  }
  for (const { section, field } of ASSET_FIELDS) {
    const f = passport[section.tier]?.[field.key];
    if (!f || !Array.isArray(f.value)) continue;
    f.value = f.value.map((it) => migrateAssetItem(field.key, it, f.updatedAt, field.asset));
  }
  return passport;
}

const LEGACY_SECTIONS = { sparande: ['investeringar', 'sparkonton'] };
const migrateSectionIds = (ids) => Array.from(new Set((ids || []).flatMap((id) => LEGACY_SECTIONS[id] || [id])));

/** "tier2.investments#inv_x" → "tier1.investments#inv_x" */
function migrateFieldPath(path) {
  const [base, item] = String(path).split('#');
  const [tier, ...rest] = base.split('.');
  const key = rest.join('.');
  const moved = MOVED_FIELDS[key];
  if (!moved || moved[0] !== tier) return path;
  return `${moved[1]}.${key}${item ? `#${item}` : ''}`;
}

function migrateState(st) {
  if (!st) return st;
  migratePassport(st.passport);
  for (const d of st.documents || []) d.fieldPath = migrateFieldPath(d.fieldPath);
  // Poster som har dokument får källan "Dokument bifogat" (gäller även data från före migreringen).
  for (const d of st.documents || []) {
    const [base, itemId] = String(d.fieldPath).split('#');
    if (!itemId) continue;
    const [tier, ...rest] = base.split('.');
    const item = (st.passport?.[tier]?.[rest.join('.')]?.value || []).find?.((x) => x.id === itemId);
    if (item) { item.documentId = d.id; item.source = 'document'; }
  }
  if (st.household) {
    st.household.mySharedSections = migrateSectionIds(st.household.mySharedSections);
    if (st.household.partner) {
      st.household.partner.sharedSections = migrateSectionIds(st.household.partner.sharedSections);
      migratePassport(st.household.partner.passport);
    }
  }
  return st;
}


// Förhandsvisning av uppladdade filer finns bara under sessionen.
const objectUrls = new Map();

const clone = (x) => (x === undefined ? undefined : structuredClone(x));
const nowIso = () => new Date().toISOString();
const rid = (p) => `${p}_${Math.random().toString(36).slice(2, 10)}${Date.now().toString(36).slice(-4)}`;

function audit(action, detail = '') {
  state.auditLog.push({ at: nowIso(), action, detail });
}

async function delay(min = 200, max = 500) {
  await new Promise((r) => setTimeout(r, min + Math.random() * (max - min)));
  if (state.dev?.failNext > 0) {
    state.dev.failNext -= 1;
    persist();
    throw new ApiError('Det gick inte att nå servern just nu. Försök igen om en stund.', 'simulated');
  }
}

function requireSession() {
  if (!state.session) throw new ApiError('Du är utloggad. Logga in igen.', 'unauthenticated');
}

// ---------- Statiska mockfiler ----------

let personasCache, banksCache;
const consentTextCache = {};

async function loadPersonas() {
  if (!personasCache) {
    const r = await fetch('mock/personas.json');
    if (!r.ok) throw new ApiError('Kunde inte läsa testpersonerna.');
    personasCache = await r.json();
  }
  return personasCache;
}

async function loadBanks() {
  if (!banksCache) {
    const r = await fetch('mock/banks.json');
    if (!r.ok) throw new ApiError('Kunde inte läsa banklistan.');
    banksCache = await r.json();
  }
  const list = state.prefs.mode === '0A' ? banksCache : banksCache.filter((b) => !b.example);
  // Ingen bank får förtur: alltid alfabetisk ordning.
  return [...list].sort((a, b) => a.name.localeCompare(b.name, 'sv'));
}

// ---------- Hjälpare för passet ----------

function wrapField(value, at, documentId = null) {
  return {
    value,
    source: documentId ? 'document' : 'self_declared',
    updatedAt: at,
    verification: documentId ? 'document_attached' : 'unverified',
    documentId,
    owner: 'self',
  };
}

function wrapTier(raw, at) {
  const out = {};
  for (const [k, v] of Object.entries(raw || {})) out[k] = wrapField(v, at);
  return out;
}

function passNumber(userId) {
  let h = 0;
  for (const c of userId || 'x') h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return String(10000 + (h % 90000));
}

function docsFor(path) {
  return state.documents.filter((d) => d.fieldPath === path);
}

function syncFieldSource(path) {
  const ref = fieldByPath(path);
  if (!ref) return;
  const f = state.passport[ref.tier]?.[ref.key];
  if (!f) return;
  if (ref.itemId) {
    const item = Array.isArray(f.value) ? f.value.find((x) => x.id === ref.itemId) : null;
    if (!item) return;
    const docs = docsFor(path);
    item.documentId = docs.length ? docs[docs.length - 1].id : null;
    item.source = docs.length ? 'document' : 'self_declared';
    return;
  }
  const docs = docsFor(path);
  if (docs.length) {
    f.source = 'document';
    f.verification = 'document_attached';
    f.documentId = docs[docs.length - 1].id;
  } else {
    f.source = 'self_declared';
    f.verification = 'unverified';
    f.documentId = null;
  }
}

function cleanListItem(item, columns, withId) {
  const out = {};
  if (withId) out.id = item.id || rid('lp');
  for (const c of columns) {
    if (c.showIf && !c.showIf(item)) continue;
    const v = item[c.key];
    out[c.key] = v === '' || v === undefined || (typeof v === 'number' && Number.isNaN(v)) ? null : v;
  }
  if (withId && out.ownership === 'self') out.share = 100;
  return out;
}

function isBlank(def, v) {
  if (v === undefined || v === null || v === '') return true;
  if (typeof v === 'string' && !v.trim()) return true;
  if (Array.isArray(v) && v.length === 0 && !(def.type === 'list' && def.gate)) return true;
  return false;
}

/** Tar bara med kända nycklar, tömmer dolda detaljfält och sätter standardvärden. */
function cleanAssetItem(cfg, item) {
  const out = { id: item.id || rid('ast'), kind: item.kind };
  out[cfg.nameKey] = typeof item[cfg.nameKey] === 'string' ? item[cfg.nameKey].trim() : (item[cfg.nameKey] ?? null);
  out.value = Number.isFinite(item.value) ? Math.round(item.value) : null;
  out.valueDate = item.valueDate || nowIso().slice(0, 10);
  const visible = new Set(detailsFor(cfg, item).map((d) => d.key));
  for (const d of cfg.details) {
    let v = visible.has(d.key) ? item[d.key] : null;
    if (v === '' || v === undefined || (typeof v === 'number' && Number.isNaN(v)) || (Array.isArray(v) && !v.length)) v = null;
    out[d.key] = v;
  }
  if ('ownership' in out) {
    out.ownership = out.ownership || 'self';
    out.share = out.ownership === 'joint' ? (out.share ?? 50) : 100;
  }
  return out;
}

const assetContent = (it) => { const { source, updatedAt, documentId, ...rest } = it; return JSON.stringify(rest); };

/** Slår ihop en ny lista med den sparade: oförändrade poster behåller källa och datum. */
function mergeAssets(section, def, prevField, nextItems, at) {
  const cfg = def.asset;
  const prev = Array.isArray(prevField?.value) ? prevField.value : [];
  const prevById = new Map(prev.map((x) => [x.id, x]));
  const notes = [];
  const label = (it) => kindOf(cfg, it.kind).short;
  const out = nextItems.map((raw) => {
    const it = cleanAssetItem(cfg, raw);
    const old = prevById.get(it.id);
    const docs = docsFor(`${section.tier}.${def.key}#${it.id}`);
    it.documentId = docs.length ? docs[docs.length - 1].id : null;
    it.source = docs.length ? 'document' : 'self_declared';
    if (old && assetContent({ ...old, documentId: null }) === assetContent({ ...it, documentId: null })) {
      it.updatedAt = old.updatedAt;
    } else {
      it.updatedAt = at;
      notes.push(old ? `Ändrade ${cfg.noun} (${label(it)})` : `Lade till ${cfg.noun} (${label(it)})`);
    }
    return it;
  });
  const nextIds = new Set(out.map((x) => x.id));
  for (const old of prev) if (!nextIds.has(old.id)) notes.push(`Tog bort ${cfg.noun} (${label(old)})`);
  const tier = state.passport[section.tier];
  const orderChanged = !notes.length && prev.map((x) => x.id).join() !== out.map((x) => x.id).join();
  if (!notes.length && !orderChanged) return { notes };
  if (!out.length) { delete tier[def.key]; return { notes }; }
  tier[def.key] = wrapField(out, at);
  syncFieldSource(`${section.tier}.${def.key}`);
  return { notes };
}

function bankName(id) {
  return banksCache?.find((b) => b.id === id)?.name || id;
}

function partnerVisibleData() {
  const p = state.household.partner;
  if (!p || state.household.status !== 'linked') return null;
  const shared = new Set(p.sharedSections || []);
  const data = {};
  for (const s of SECTIONS) {
    if (!shared.has(s.id)) continue;
    const tierData = p.passport?.[s.tier] || {};
    const fields = {};
    for (const f of s.fields) if (tierData[f.key]) fields[f.key] = clone(tierData[f.key]);
    if (Object.keys(fields).length) data[s.id] = fields;
  }
  return data;
}

function activeShares() {
  return state.shares.filter((s) => s.status === 'active');
}

// Migrera sparad data från äldre format när den läses.
migrateState(state);
if (state.userId) persist();

// ---------- API ----------

export const auth = {
  /** Synkron koll som routern använder. */
  isLoggedIn: () => !!state.session,
  hasStoredUser: () => !!state.identity,
  current() {
    if (!state.session) return null;
    return {
      userId: state.session.userId,
      mode: state.session.mode,
      name: state.identity?.name || '',
      firstLogin: !state.flags.welcomed,
    };
  },
  async personas() {
    const p = await loadPersonas();
    return p.personas.map(({ id, label, summary }) => ({ id, label, summary }));
  },
  async startLogin() {
    await delay();
    return { orderRef: rid('order'), startedAt: nowIso() };
  },
  /** Slutför mock-BankID. Utan personaId återanvänds befintlig användare eller så skapas ett tomt pass. */
  async completeLogin(orderRef, { personaId = null } = {}) {
    if (!orderRef) throw new ApiError('Inloggningen avbröts. Försök igen.');
    await delay();
    const data = await loadPersonas();
    const at = nowIso();
    if (personaId) {
      const p = data.personas.find((x) => x.id === personaId);
      if (!p) throw new ApiError('Testpersonen finns inte.');
      for (const url of objectUrls.values()) URL.revokeObjectURL(url);
      objectUrls.clear();
      const prefs = state.prefs;
      state = emptyState(prefs);
      const updated = new Date(Date.now() - (p.updatedDaysAgo || 3) * 86400000);
      const t1 = updated.toISOString();
      const t2 = new Date(updated.getTime() - 2 * 86400000).toISOString();
      state.userId = rid('usr');
      state.identity = { ...p.identity, method: 'bankid', verifiedAt: at };
      state.contact = { ...p.contact };
      state.passport = migratePassport({ tier1: wrapTier(p.passport.tier1, t1), tier2: wrapTier(p.passport.tier2, t2), tier3: wrapTier(p.passport.tier3, t2) });
      state.documents = (p.documents || []).map((d) => ({ id: rid('doc'), ...d, uploadedAt: t1 }));
      state.documents.forEach((d) => syncFieldSource(d.fieldPath));
      state.personaId = p.id;
      state.flags.welcomed = false;
    } else if (!state.identity) {
      state.userId = rid('usr');
      state.identity = { ...data.newUser.identity, method: 'bankid', verifiedAt: at };
      state.contact = { ...data.newUser.contact };
    } else {
      state.identity.verifiedAt = at;
    }
    state.session = { userId: state.userId, loggedInAt: at, mode: state.prefs.mode || '0A' };
    audit('Inloggning', 'BankID');
    persist();
    return auth.current();
  },
  async markWelcomed() {
    state.flags.welcomed = true;
    persist();
  },
  async logout() {
    await delay(150, 250);
    if (state.session) audit('Utloggning');
    state.session = null;
    persist();
  },
};

export const passport = {
  async get() {
    requireSession();
    await delay();
    return {
      identity: clone(state.identity),
      contact: clone(state.contact),
      passport: clone(state.passport),
      documents: clone(state.documents),
      passNo: passNumber(state.userId),
      issuedAt: state.identity?.verifiedAt,
      hasActiveShares: activeShares().length > 0,
    };
  },
  /**
   * Sparar en sektion. values = { fältnyckel: värde }. Kräver intygande.
   * updatedAt sätts bara på fält som faktiskt ändrats.
   */
  async update(sectionId, values, { attested = false } = {}) {
    requireSession();
    const section = sectionById(sectionId);
    if (!section) throw new ApiError('Okänd sektion.');
    if (!attested) throw new ApiError('Du behöver intyga att uppgifterna stämmer.', 'not_attested');
    await delay();
    const tier = state.passport[section.tier] || (state.passport[section.tier] = {});
    const at = nowIso();
    let changed = 0;
    const assetNotes = [];
    for (const f of section.fields) {
      if (f.type === 'assets' && f.gate && `${f.key}#gate` in values) {
        const answer = values[`${f.key}#gate`];
        const prev = tier[f.key];
        const hasItems = Array.isArray(prev?.value) && prev.value.length > 0;
        if (answer === 'nej' && !hasItems && !(prev && Array.isArray(prev.value))) { tier[f.key] = wrapField([], at); changed++; }
        else if (answer === 'ja' && prev && Array.isArray(prev.value) && !prev.value.length) { delete tier[f.key]; changed++; }
      }
      if (!(f.key in values)) continue;
      let v = values[f.key];
      if (f.type === 'assets') {
        const res = mergeAssets(section, f, tier[f.key], Array.isArray(v) ? v : [], at);
        if (res.notes.length) assetNotes.push(...res.notes);
        continue;
      }
      if (f.showIf && !f.showIf(values)) v = null;
      if (f.type === 'list' && Array.isArray(v)) v = v.map((it) => cleanListItem(it, f.columns, f.key === 'mortgage.parts'));
      if (typeof v === 'string') v = v.trim();
      const prev = tier[f.key];
      if (isBlank(f, v)) {
        if (prev) { delete tier[f.key]; changed++; }
        continue;
      }
      if (prev && JSON.stringify(prev.value) === JSON.stringify(v)) continue;
      tier[f.key] = wrapField(v, at);
      syncFieldSource(`${section.tier}.${f.key}`);
      changed++;
    }
    if (changed) audit('Ändrade uppgifter', `${section.title}: ${changed} ${changed === 1 ? 'fält' : 'fält'}`);
    // Loggen får en rad per tillgång – typ, aldrig belopp.
    for (const n of assetNotes) audit(n);
    persist();
    const fields = {};
    for (const f of section.fields) if (f.key in values) fields[f.key] = clone(tier[f.key]) || null;
    return { changed: changed + assetNotes.length, hasActiveShares: activeShares().length > 0, fields };
  },
};

export const documents = {
  async list() {
    requireSession();
    await delay(100, 200);
    return clone(state.documents);
  },
  async upload(fieldPath, file) {
    requireSession();
    if (!fieldByPath(fieldPath)) throw new ApiError('Okänt fält för dokumentet.');
    if (!file) throw new ApiError('Ingen fil vald.');
    const mime = file.type || (/\.pdf$/i.test(file.name) ? 'application/pdf' : '');
    if (!ALLOWED_MIME.includes(mime)) throw new ApiError('Filen behöver vara en PDF, JPG eller PNG.', 'bad_type');
    if (file.size > MAX_FILE) throw new ApiError('Filen är större än 10 MB. Välj en mindre fil eller ta en skärmdump av det viktiga.', 'too_large');
    await delay(300, 600);
    const doc = { id: rid('doc'), fieldPath, fileName: file.name, mime, size: file.size, uploadedAt: nowIso() };
    state.documents.push(doc);
    try { objectUrls.set(doc.id, URL.createObjectURL(file)); } catch { /* ingen förhandsvisning */ }
    syncFieldSource(fieldPath);
    audit('Laddade upp dokument', `${fieldByPath(fieldPath).section.title}: ${file.name}`);
    persist();
    return clone(doc);
  },
  async remove(id) {
    requireSession();
    await delay();
    const doc = state.documents.find((d) => d.id === id);
    if (!doc) throw new ApiError('Dokumentet finns inte längre.');
    state.documents = state.documents.filter((d) => d.id !== id);
    if (objectUrls.has(id)) { URL.revokeObjectURL(objectUrls.get(id)); objectUrls.delete(id); }
    syncFieldSource(doc.fieldPath);
    audit('Tog bort dokument', doc.fileName);
    persist();
  },
  /** Synkron. Finns bara för filer som laddats upp under den här sessionen. */
  previewUrl: (id) => objectUrls.get(id) || null,
};

export const banks = {
  async list() {
    await delay(150, 300);
    return clone(await loadBanks());
  },
};

export const consent = {
  version: CONSENT_TEXT_VERSION,
  async text(version = CONSENT_TEXT_VERSION) {
    if (version !== CONSENT_TEXT_VERSION) throw new ApiError('Okänd version av samtyckestexten.');
    if (!consentTextCache[version]) {
      const r = await fetch('mock/consentText.v1.md');
      if (!r.ok) throw new ApiError('Kunde inte läsa samtyckestexten.');
      consentTextCache[version] = await r.text();
    }
    return consentTextCache[version];
  },
  /**
   * Ger samtycke och delar passet.
   * scope = { perBank: { [bankId]: { tiers: ['tier1', ...], documentIds: [...] } }, household: boolean }
   */
  async give(bankIds, scope, textVersion) {
    requireSession();
    if (!bankIds?.length) throw new ApiError('Välj minst en bank.');
    if (textVersion !== CONSENT_TEXT_VERSION) throw new ApiError('Samtyckestexten har uppdaterats. Läs den nya versionen.', 'stale_text');
    if (!tier1Complete(state.passport)) throw new ApiError('Fyll i grunduppgifterna innan du delar.', 'tier1_incomplete');
    if (validateEmail(state.contact.email) || validatePhone(state.contact.phone)) throw new ApiError('Lägg till e-post och telefon så att banken kan kontakta dig.', 'contact_missing');
    if (scope.household && state.household.jointShare?.status !== 'approved') throw new ApiError('Din partner behöver godkänna att ni delar som hushåll.', 'partner_pending');
    await delay(400, 700);
    await loadBanks();
    const at = nowIso();
    const created = [];
    for (const bankId of bankIds) {
      const s = scope.perBank?.[bankId] || { tiers: ['tier1'], documentIds: [] };
      const tiers = Array.from(new Set(['tier1', ...(s.tiers || [])]));
      const documentIds = (s.documentIds || []).filter((id) => state.documents.some((d) => d.id === id));
      const fields = ['identity.name', 'identity.personnummer', 'contact.email', 'contact.phone'];
      for (const t of tiers) fields.push(...filledPaths(state.passport, t));
      fields.push('tier1.derived.ltv');
      if (scope.household) {
        const pdata = partnerVisibleData() || {};
        for (const [sid, fs] of Object.entries(pdata)) {
          const sec = sectionById(sid);
          if (!tiers.includes(sec.tier)) continue;
          for (const k of Object.keys(fs)) fields.push(`partner.${sec.tier}.${k}`);
        }
      }
      const c = { id: rid('cns'), bankId, scope: { tiers, documentIds, household: !!scope.household }, textVersion, givenAt: at, revokedAt: null };
      const sh = { id: rid('shr'), bankId, consentId: c.id, fields, documentIds, tiers, household: !!scope.household, sharedAt: at, status: 'active', revokedAt: null, contactRequest: scope.contact ? { ...scope.contact, createdAt: at } : null };
      state.consents.push(c);
      state.shares.push(sh);
      created.push(sh);
      audit('Delade med bank', `${bankName(bankId)} · ${tiers.map((t) => t.replace('tier', 'Tier ')).join(', ')} · ${documentIds.length} dokument · samtycke ${textVersion}${scope.contact ? ' · vill bli kontaktad' : ''}`);
    }
    if (scope.household) state.household.jointShare = null; // nytt godkännande krävs nästa gång
    persist();
    return { sharedAt: at, shares: clone(created), bankNames: bankIds.map(bankName) };
  },
  async revoke(consentId) {
    requireSession();
    await delay();
    const c = state.consents.find((x) => x.id === consentId);
    if (!c) throw new ApiError('Samtycket finns inte.');
    if (c.revokedAt) return clone(c);
    await loadBanks();
    const at = nowIso();
    c.revokedAt = at;
    for (const s of state.shares) if (s.consentId === consentId && s.status === 'active') { s.status = 'revoked'; s.revokedAt = at; s.contactRequest = null; }
    audit('Återkallade delning', `${bankName(c.bankId)} · banken ombeds radera uppgifterna`);
    persist();
    return clone(c);
  },
  async list() {
    requireSession();
    await delay(100, 250);
    return clone(state.consents);
  },
};

export const shares = {
  async list() {
    requireSession();
    await delay();
    const bl = await loadBanks().catch(() => []);
    const all = banksCache || bl;
    return state.shares.map((s) => {
      const c = state.consents.find((x) => x.id === s.consentId);
      const b = all.find((x) => x.id === s.bankId);
      return {
        ...clone(s),
        bank: b ? { id: b.id, name: b.name, color: b.color, initials: b.initials, example: b.example } : { id: s.bankId, name: s.bankId },
        textVersion: c?.textVersion,
        documents: s.documentIds.map((id) => state.documents.find((d) => d.id === id)?.fileName || 'Borttaget dokument'),
        contactRequest: s.contactRequest || null,
        events: [],
      };
    }).sort((a, b) => b.sharedAt.localeCompare(a.sharedAt));
  },
  async requestContact(shareId, contact) {
    requireSession();
    await delay();
    const s = state.shares.find((x) => x.id === shareId);
    if (!s) throw new ApiError('Delningen finns inte.');
    if (s.status !== 'active') throw new ApiError('Delningen är återkallad.');
    s.contactRequest = { channel: contact.channel, bestTime: contact.bestTime, topics: [...contact.topics], message: contact.message || null, createdAt: nowIso() };
    audit('Bad om att bli kontaktad', `${bankName(s.bankId)} · ${contact.channel === 'bada' ? 'telefon eller mejl' : contact.channel}`);
    persist();
  },
  async cancelContact(shareId) {
    requireSession();
    await delay();
    const s = state.shares.find((x) => x.id === shareId);
    if (s?.contactRequest) { s.contactRequest = null; audit('Avbröt kontaktförfrågan', bankName(s.bankId)); persist(); }
  },
};

export const household = {
  async get() {
    requireSession();
    await delay();
    const h = state.household;
    return {
      status: h.status,
      invite: clone(h.invite),
      mySharedSections: [...(h.mySharedSections || [])],
      jointShare: clone(h.jointShare),
      partner: h.status === 'linked' && h.partner ? {
        name: h.partner.name,
        relation: h.partner.relation,
        linkedAt: h.partner.linkedAt,
        sharedSections: [...(h.partner.sharedSections || [])],
        data: partnerVisibleData(),
      } : null,
    };
  },
  async invite({ contact, relation }) {
    requireSession();
    await delay();
    if (state.household.status === 'linked') throw new ApiError('Du har redan en kopplad partner.');
    const via = String(contact).includes('@') ? 'email' : 'phone';
    state.household.status = 'invited';
    state.household.invite = { via, contact: String(contact).trim(), relation, sentAt: nowIso(), resentAt: null };
    audit('Bjöd in partner', via === 'email' ? 'via e-post' : 'via sms');
    persist();
  },
  async resendInvite() {
    requireSession();
    await delay();
    if (state.household.status !== 'invited') throw new ApiError('Det finns ingen inbjudan att skicka igen.');
    state.household.invite.resentAt = nowIso();
    audit('Skickade inbjudan igen');
    persist();
  },
  async cancelInvite() {
    requireSession();
    await delay();
    state.household.status = 'none';
    state.household.invite = null;
    audit('Avbröt inbjudan till partner');
    persist();
  },
  /** Mock: simulerar att partnern loggar in med eget BankID och accepterar. */
  async accept() {
    requireSession();
    await delay(400, 700);
    if (state.household.status !== 'invited') throw new ApiError('Det finns ingen inbjudan att acceptera.');
    const data = await loadPersonas();
    const persona = data.personas.find((p) => p.id === state.personaId);
    const at = nowIso();
    let partner;
    if (persona?.partner) {
      partner = {
        name: persona.partner.name,
        relation: state.household.invite.relation || persona.partner.relation,
        sharedSections: [...persona.partner.sharedSections],
        passport: migratePassport({ tier1: wrapTier(persona.partner.passport.tier1, at), tier2: wrapTier(persona.partner.passport.tier2, at), tier3: {} }),
      };
    } else {
      const last = (state.identity?.name || 'Test').split(' ').slice(-1)[0];
      const myParts = state.passport.tier1['mortgage.parts']?.value || [];
      const jointParts = myParts.filter((p) => p.ownership === 'joint').map((p) => ({ ...p, share: 100 - (p.share || 50) }));
      const adults = state.passport.tier1['household.adults']?.value ?? 2;
      const children = state.passport.tier1['household.children']?.value ?? 0;
      const t1 = {
        'income.ownGrossYearly': 470000, 'employment.type': 'tillsvidare',
        'household.adults': Math.max(2, adults), 'household.children': children,
        debts: [], 'flags.paymentRemarks': false, 'flags.kronofogden': false,
      };
      if (jointParts.length) t1['mortgage.parts'] = jointParts;
      // Gemensamma tillgångar finns i båda passen, med partnerns andel.
      const t2 = {};
      const shared = ['bolan', 'inkomst', 'hushall'];
      for (const { section, field } of ASSET_FIELDS) {
        if (section.tier === 'tier3') continue;
        const joint = (state.passport[section.tier][field.key]?.value || []).filter((x) => x.ownership === 'joint').map((x) => ({ ...x, share: 100 - (x.share || 50) }));
        if (!joint.length) continue;
        (section.tier === 'tier1' ? t1 : t2)[field.key] = joint;
        shared.push(section.id);
      }
      partner = { name: `Robin ${last}`, relation: state.household.invite.relation, sharedSections: shared, passport: migratePassport({ tier1: wrapTier(t1, at), tier2: wrapTier(t2, at), tier3: {} }) };
    }
    for (const t of ['tier1', 'tier2']) for (const f of Object.values(partner.passport[t] || {})) f.owner = 'partner';
    partner.linkedAt = at;
    partner.invitedVia = state.household.invite.via;
    state.household.partner = partner;
    state.household.status = 'linked';
    state.household.mySharedSections = [];
    audit('Partner kopplad', `${partner.name} loggade in med eget BankID`);
    persist();
  },
  async unlink() {
    requireSession();
    await delay();
    const name = state.household.partner?.name;
    state.household = { status: 'none', invite: null, partner: null, mySharedSections: [], jointShare: null };
    audit('Kopplade bort partner', name || '');
    persist();
  },
  /** Vad du delar med din partner. */
  async setSharedSections(sections) {
    requireSession();
    await delay(150, 300);
    const valid = sections.filter((s) => HOUSEHOLD_SHAREABLE.includes(s));
    state.household.mySharedSections = valid;
    audit('Ändrade vad du delar med partnern', valid.length ? valid.map((s) => sectionById(s).title).join(', ') : 'Inget');
    persist();
    return valid;
  },
  /** Mock: partnern ändrar vad hen delar med dig. */
  async simulatePartnerSharing(sections) {
    requireSession();
    await delay(150, 300);
    if (!state.household.partner) throw new ApiError('Ingen partner kopplad.');
    state.household.partner.sharedSections = sections.filter((s) => HOUSEHOLD_SHAREABLE.includes(s));
    persist();
  },
  async requestJointShare() {
    requireSession();
    await delay();
    if (state.household.status !== 'linked') throw new ApiError('Koppla din partner först.');
    state.household.jointShare = { status: 'pending', requestedAt: nowIso(), approvedAt: null };
    audit('Bad partnern godkänna delning som hushåll');
    persist();
    return clone(state.household.jointShare);
  },
  /** Mock: partnern godkänner med eget BankID. */
  async simulateJointApproval() {
    requireSession();
    await delay(400, 700);
    if (state.household.jointShare?.status !== 'pending') throw new ApiError('Det finns ingen förfrågan att godkänna.');
    state.household.jointShare.status = 'approved';
    state.household.jointShare.approvedAt = nowIso();
    audit('Partnern godkände delning som hushåll');
    persist();
    return clone(state.household.jointShare);
  },
  async cancelJointShare() {
    requireSession();
    await delay(100, 200);
    state.household.jointShare = null;
    persist();
  },
};

export const account = {
  async updateContact({ email, phone }) {
    requireSession();
    const e1 = validateEmail(email); const e2 = validatePhone(phone);
    if (e1 || e2) throw new ApiError(e1 || e2, 'invalid');
    await delay();
    state.contact = { email: email.trim(), phone: phone.trim() };
    audit('Ändrade kontaktuppgifter');
    persist();
    return clone(state.contact);
  },
  async getSettings() {
    requireSession();
    await delay(100, 200);
    return clone(state.settings);
  },
  async updateSettings(settings) {
    requireSession();
    await delay(150, 250);
    state.settings = { ...state.settings, ...settings };
    persist();
    return clone(state.settings);
  },
  /** Hela passet, samtycken, delningar och logg. */
  async export() {
    requireSession();
    await delay();
    audit('Exporterade uppgifter', 'JSON-fil');
    persist();
    const p = state.passport;
    return {
      format: 'liguwa.finanspass.export',
      formatVersion: 1,
      exportedAt: nowIso(),
      mode: state.session.mode,
      userId: state.userId,
      identity: clone(state.identity),
      contact: clone(state.contact),
      passport: clone(p),
      derived: {
        ltv: calcLtv(p.tier1['mortgage.parts']?.value, p.tier1['home.value']?.value),
        freeCapital: freeCapital(valuesOf(p.tier1), valuesOf(p.tier2)),
      },
      documents: clone(state.documents),
      household: clone({ ...state.household, partner: state.household.partner ? { name: state.household.partner.name, relation: state.household.partner.relation, linkedAt: state.household.partner.linkedAt, sharedWithYou: state.household.partner.sharedSections, data: partnerVisibleData() } : null }),
      consents: clone(state.consents),
      shares: clone(state.shares),
      auditLog: clone(state.auditLog),
      settings: clone(state.settings),
    };
  },
  /** Återkallar alla aktiva delningar och rensar sedan all lagrad data. */
  async delete(confirmWord) {
    requireSession();
    if (confirmWord !== 'RADERA') throw new ApiError('Skriv RADERA för att bekräfta.');
    await delay(400, 700);
    const active = state.consents.filter((c) => !c.revokedAt);
    for (const c of active) await consent.revoke(c.id).catch(() => {});
    const revoked = active.length;
    for (const url of objectUrls.values()) URL.revokeObjectURL(url);
    objectUrls.clear();
    const prefs = { theme: state.prefs.theme, mode: state.prefs.mode };
    store.clear();
    state = emptyState(prefs);
    // Bara temavalet sparas igen, så att sidan inte blinkar. Inga personuppgifter.
    if (prefs.theme !== 'system') persist();
    return { revoked };
  },
};

export const audit_ = {
  async list() {
    requireSession();
    await delay(100, 250);
    return clone(state.auditLog).reverse();
  },
};

export const prefs = {
  theme: () => state.prefs.theme || 'system',
  setTheme(t) { state.prefs.theme = t; persist(); },
  mode: () => state.session?.mode || state.prefs.mode || '0A',
};

/** Dolda testflaggor (visas i Konto med ?debug i adressen). */
export const dev = {
  failNext(n = 1) { state.dev.failNext = n; persist(); },
  pendingFailures: () => state.dev.failNext || 0,
  setMode(mode) {
    state.prefs.mode = mode;
    if (state.session) state.session.mode = mode;
    persist();
  },
  persistent: () => store.isPersistent(),
  /** Testläge: börja om som en helt ny användare (tomt pass). */
  async resetForNewUser() {
    for (const url of objectUrls.values()) URL.revokeObjectURL(url);
    objectUrls.clear();
    state = emptyState({ theme: state.prefs.theme, mode: state.prefs.mode });
    persist();
  },
};
