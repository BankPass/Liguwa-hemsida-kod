// API-gränssnittet som vyerna använder. Det speglar backendmodulerna:
// Identitet, Pass, Dokument, Samtycke, Delningar (Bankleverans), Hushåll, Konto och Logg.
// Vyerna anropar bara den här filen. Implementationen väljs i config.js:
// http (backend, standard) eller mock (localStorage, för att visa sidan utan backend).
import { API_MODE } from './config.js';

const impl = await import('./mock.js'); // Demo: bara webbläsarläget

export const { ApiError, CONSENT_TEXT_VERSION } = impl;

export const auth = impl.auth;            // startLogin(), completeLogin(), logout(), current(), isLoggedIn()
export const passport = impl.passport;    // get(), update(section, data, { attested })
export const documents = impl.documents;  // upload(fieldPath, file), remove(id), list(), previewUrl(id)
export const consent = impl.consent;      // give(bankIds, scope, textVersion), revoke(consentId), list(), text()
export const shares = impl.shares;        // list(), requestContact(shareId, c), cancelContact(shareId)
export const banks = impl.banks;          // list()
export const household = impl.household;  // get(), invite(), accept(), unlink(), setSharedSections(), ...
export const account = impl.account;      // export(), delete(), updateContact(), getSettings(), updateSettings()
export const audit = impl.audit_;         // list()
export const prefs = impl.prefs;
export const dev = impl.dev;
export const mode = API_MODE;

const api = { auth, passport, documents, consent, shares, banks, household, account, audit, prefs, dev, ApiError, CONSENT_TEXT_VERSION, mode };
export default api;
