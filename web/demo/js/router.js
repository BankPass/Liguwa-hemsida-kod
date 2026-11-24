// Hash-routing med inloggningskrav och varning för osparade ändringar.
// Inga personuppgifter får någonsin hamna i en route.

import { confirmDialog } from './components/modal.js';

const routes = [];
let current = { path: '', hash: '' };
let leaveGuard = null;
let suppressNext = false;
let onRoute = () => {};
let isAuthed = () => false;

export function route(pattern, view, opts = {}) {
  const keys = [];
  const re = new RegExp('^' + pattern.replace(/\/:(\w+)/g, (_, k) => { keys.push(k); return '/([^/]+)'; }) + '/?$');
  routes.push({ pattern, re, keys, view, public: !!opts.public });
}

export function setLeaveGuard(fn) { leaveGuard = fn; }
export function clearLeaveGuard() { leaveGuard = null; }
const dirty = () => { try { return !!(leaveGuard && leaveGuard()); } catch { return false; } };

export function navigate(path, { replace = false } = {}) {
  const hash = '#' + path;
  if (location.hash === hash) { handle(); return; }
  if (replace) history.replaceState(null, '', hash), handle();
  else location.hash = hash;
}

export const currentPath = () => current.path;

function match(path) {
  for (const r of routes) {
    const m = path.match(r.re);
    if (m) {
      const params = {};
      r.keys.forEach((k, i) => { params[k] = decodeURIComponent(m[i + 1]); });
      return { r, params };
    }
  }
  return null;
}

async function onHashChange() {
  if (suppressNext) { suppressNext = false; return; }
  if (dirty()) {
    const target = location.hash;
    // Gå tillbaka till sidan med osparade ändringar medan vi frågar.
    suppressNext = true;
    history.replaceState(null, '', current.hash || '#/pass');
    suppressNext = false;
    const leave = await confirmDialog({
      title: 'Du har osparade ändringar',
      message: 'Om du lämnar sidan nu försvinner det du har ändrat.',
      confirmLabel: 'Lämna utan att spara',
      cancelLabel: 'Stanna kvar',
      danger: true,
    });
    if (!leave) return;
    leaveGuard = null;
    location.hash = target;
    return;
  }
  handle();
}

function handle() {
  const hash = location.hash || '#/pass';
  const path = hash.replace(/^#/, '') || '/pass';
  let m = match(path);
  if (!m) { navigate('/pass', { replace: true }); return; }
  if (!m.r.public && !isAuthed()) { navigate('/login', { replace: true }); return; }
  if (path === '/login' && isAuthed()) { navigate('/pass', { replace: true }); return; }
  leaveGuard = null;
  current = { path, hash };
  onRoute({ path, params: m.params, view: m.r.view, isPublic: m.r.public });
}

export function start({ onRouteChange, authed }) {
  onRoute = onRouteChange;
  isAuthed = authed;
  window.addEventListener('hashchange', onHashChange);
  window.addEventListener('beforeunload', (e) => {
    if (dirty()) { e.preventDefault(); e.returnValue = ''; }
  });
  if (!location.hash) history.replaceState(null, '', '#/pass');
  handle();
}
