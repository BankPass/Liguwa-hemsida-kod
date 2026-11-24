// Bankens API-klient. Sessionen ligger i sessionStorage per flik (egen nyckel, skild från kundsidan),
// så att man kan vara kund i en flik och handläggare i en annan.
const BASE = '/api';
const KEY = 'liguwa.bank.session';

export class ApiError extends Error {
  constructor(message, code = 'error', status = 0) { super(message); this.name = 'ApiError'; this.code = code; this.status = status; }
}

let session = null;
try { session = JSON.parse(sessionStorage.getItem(KEY) || 'null'); } catch { session = null; }
const save = (s) => { session = s; try { if (s) sessionStorage.setItem(KEY, JSON.stringify(s)); else sessionStorage.removeItem(KEY); } catch { /* privat läge */ } };

async function req(method, path, body, { auth = true } = {}) {
  const headers = { 'X-Liguwa-Request': '1' };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (auth && session?.token) headers.Authorization = `Bearer ${session.token}`;
  let res;
  try {
    res = await fetch(BASE + path, { method, headers, body: body !== undefined ? JSON.stringify(body) : undefined, credentials: 'same-origin' });
  } catch {
    throw new ApiError('Det gick inte att nå servern just nu. Försök igen om en stund.', 'network');
  }
  if (res.status === 204) return null;
  let data = null;
  try { data = await res.json(); } catch { /* tomt */ }
  if (!res.ok) {
    if (res.status === 401 && auth) { save(null); location.hash = '#/login'; }
    throw new ApiError(data?.error?.message || 'Något gick fel.', data?.error?.code || `http_${res.status}`, res.status);
  }
  return data;
}

const qs = (o) => {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(o || {})) if (v !== undefined && v !== null && v !== '') p.set(k, String(v));
  const s = p.toString();
  return s ? `?${s}` : '';
};

export const auth = {
  me: () => session?.me || null,
  isLoggedIn: () => !!session?.token && session.me?.role === 'bank_user' && (!session.expiresAt || Date.parse(session.expiresAt) > Date.now()),
  /** Handläggare att logga in som (bara lokalt/test – i produktion: bankens egen inloggning via OIDC). */
  async accounts() {
    try { return (await req('GET', '/dev/accounts', undefined, { auth: false })).banks; } catch (e) { if (e.status === 404) return null; throw e; }
  },
  async loginAs(userId) {
    const r = await req('POST', '/dev/login-as', { userId }, { auth: false });
    if (r.me.role !== 'bank_user') throw new ApiError('Kontot är inte en handläggare.');
    save({ token: r.token, expiresAt: r.expiresAt, me: r.me });
    return r.me;
  },
  /** Inloggning med eget BankID (handläggare). */
  bankidPost: (path, body) => req('POST', path, body, { auth: false }),
  completeBankId(r) {
    if (r.me.role !== 'bank_user') throw new ApiError('Ditt BankID är inte kopplat till en bank. Logga in som admin på adminsidan.');
    save({ token: r.token, expiresAt: r.expiresAt, me: r.me });
    return r.me;
  },
  async logout() { try { await req('POST', '/auth/logout'); } finally { save(null); } },
};

export const bank = {
  inbox: (q) => req('GET', `/bank/inbox${qs(q)}`),
  colleagues: () => req('GET', '/bank/colleagues'),
  share: (id) => req('GET', `/bank/shares/${id}`),
  revealPnr: (id) => req('POST', `/bank/shares/${id}/reveal-pnr`),
  documentLink: (id, docId) => req('GET', `/bank/shares/${id}/documents/${docId}`),
  setStatus: (id, body) => req('PATCH', `/bank/shares/${id}/status`, body),
  setAssignee: (id, bankUserId) => req('PUT', `/bank/shares/${id}/assignee`, { bankUserId }),
  assignMe: (shareIds) => req('POST', '/bank/assign-me', { shareIds }),
  addNote: (id, text) => req('POST', `/bank/shares/${id}/notes`, { text }),
  confirmDeletion: (id) => req('POST', `/bank/shares/${id}/confirm-deletion`),
  audit: (q) => req('GET', `/bank/audit${qs(q)}`),
  exportShare: (id, format) => req('POST', `/bank/shares/${id}/exports`, { format }),
  exportBulk: (shareIds, format) => req('POST', '/bank/exports/bulk', { shareIds, format }),
};

/** Startar nedladdningen från en tidsbegränsad länk (gäller 5 minuter). */
export function startDownload(url, fileName) {
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName || '';
  a.rel = 'noopener';
  document.body.append(a);
  a.click();
  a.remove();
}
