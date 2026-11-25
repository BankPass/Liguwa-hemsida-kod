// Banksidans skal: sidomeny (desktop), toppmeny och bottenmeny (mobil), tema, routing och inloggning.
// Samma design och komponenter som kundsidan.
import { h, mount } from '../../js/dom.js';
import { icon } from '../../js/icons.js';
import { toast } from '../../js/components/toast.js';
import { auth } from './api.js';
import inboxView from './inbox.js';
import passView from './pass.js';
import auditView from './audit.js';
import loginView from './login.js';
import { parseHash } from './nav.js';
import { testLabel } from '../../js/env.js';

const app = document.getElementById('app');

// ---------- Tema (delas med kundsidan) ----------
const PREFS = 'liguwa.prefs';
const media = window.matchMedia('(prefers-color-scheme: dark)');
const readPrefs = () => { try { return JSON.parse(localStorage.getItem(PREFS) || 'null') || {}; } catch { return {}; } };
const themePref = () => readPrefs().theme || 'system';
const effective = () => (themePref() === 'light' || themePref() === 'dark' ? themePref() : media.matches ? 'dark' : 'light');
function applyTheme() {
  const t = themePref();
  if (t === 'light' || t === 'dark') document.documentElement.setAttribute('data-theme', t);
  else document.documentElement.removeAttribute('data-theme');
  document.querySelectorAll('[data-theme-toggle]').forEach(paintToggle);
}
function paintToggle(btn) {
  const dark = effective() === 'dark';
  btn.setAttribute('aria-label', dark ? 'Byt till ljust läge' : 'Byt till mörkt läge');
  mount(btn, icon(dark ? 'sun' : 'moon'), btn.dataset.themeToggle === 'text' ? (dark ? 'Ljust läge' : 'Mörkt läge') : null);
}
function toggleTheme() {
  const p = readPrefs();
  p.theme = effective() === 'dark' ? 'light' : 'dark';
  try { localStorage.setItem(PREFS, JSON.stringify(p)); } catch { /* privat läge */ }
  applyTheme();
}
const themeBtn = (text) => { const b = h('button', { type: 'button', class: 'theme-toggle', dataset: { themeToggle: text ? 'text' : 'icon' }, onclick: toggleTheme }); paintToggle(b); return b; };
media.addEventListener?.('change', applyTheme);

// ---------- Skal ----------
const logo = () => h('a', { class: 'logo bank-logo-mark', href: '#/inkorg', 'aria-label': 'Liguwa FinansPass för banker – till inkorgen' },
  h('b', null, 'Liguwa'), h('span', null, 'FinansPass'), h('span', { class: 'for-banks' }, 'För banker'));

let shell = null;
function buildShell() {
  const me = auth.me();
  const nav = [{ path: '/inkorg', label: 'Inkorg', icon: 'list' }];
  if (me.bankRole === 'teamledare') nav.push({ path: '/logg', label: 'Logg', icon: 'shield' });
  const links = (cls) => nav.map((n) => h('a', { href: `#${n.path}`, dataset: { path: n.path }, class: cls }, icon(n.icon), h('span', null, n.label)));
  const logout = h('button', { type: 'button', class: 'btn btn-ghost btn-sm', onclick: async () => { await auth.logout(); shell = null; location.hash = '#/login'; } }, icon('logout'), 'Logga ut');
  logout.querySelector('svg').style.width = '16px';
  const main = h('main', { class: 'main', id: 'main', tabindex: '-1' });
  const label = testLabel();
  const test = label ? h('div', { class: 'test-banner', role: 'note' }, label) : null;
  const root = h('div', { class: label ? 'has-banner' : '' }, test,
    h('div', { class: 'shell' },
      h('aside', { class: 'sidebar', 'aria-label': 'Huvudmeny' },
        logo(),
        h('div', { class: 'bank-ident' },
          h('span', { class: 'bank-logo', style: { background: me.bank.color }, 'aria-hidden': 'true' }, me.bank.initials),
          h('div', null, h('b', null, me.bank.name), me.bank.isFictional ? h('span', { class: 'tiny muted' }, 'Påhittad bank') : null)),
        h('nav', { 'aria-label': 'Huvudmeny' }, h('ul', null, links('sb').map((a) => h('li', null, a)))),
        h('div', { class: 'sidebar-foot' },
          h('div', { class: 'sidebar-user' }, h('b', null, me.name), h('span', { class: 'tiny muted' }, me.bankRole === 'teamledare' ? 'Teamledare' : 'Rådgivare')),
          themeBtn(true), logout)),
      h('div', null,
        h('header', { class: 'topbar' }, logo(), h('div', { class: 'row', style: { gap: '8px' } }, themeBtn(false),
          h('button', { type: 'button', class: 'theme-toggle', 'aria-label': 'Logga ut', onclick: () => logout.click() }, icon('logout')))),
        main),
      nav.length > 1 ? h('nav', { class: 'bottomnav bank-bottomnav', 'aria-label': 'Huvudmeny' }, links('bn')) : null));
  mount(app, root);
  shell = { main, userId: me.userId };
}

// ---------- Routing ----------
let token = 0;
async function route() {
  const t = ++token;
  const { path, query } = parseHash();
  if (path === '/login' || !auth.isLoggedIn()) {
    shell = null;
    if (path !== '/login') { location.replace('#/login'); return; }
    const c = h('div', { id: 'main', tabindex: '-1' });
    mount(app, c);
    await loginView(c);
    document.title = 'Logga in · Liguwa FinansPass för banker';
    return;
  }
  if (!shell || shell.userId !== auth.me().userId || !document.contains(shell.main)) buildShell();
  app.querySelectorAll('[data-path]').forEach((a) => {
    const on = path === a.dataset.path || (a.dataset.path === '/inkorg' && path.startsWith('/pass/'));
    if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  });
  const main = shell.main;
  main.dataset.view = path.split('/')[1] || '';
  const ctx = { isCurrent: () => t === token, query };
  try {
    if (path === '/inkorg') await inboxView(main, ctx);
    else if (path.startsWith('/pass/')) await passView(main, ctx, path.split('/')[2]);
    else if (path === '/logg') {
      if (auth.me().bankRole !== 'teamledare') { location.replace('#/inkorg'); return; }
      await auditView(main, ctx);
    }
    else { location.replace('#/inkorg'); return; }
  } catch (e) {
    if (t === token) mount(main, h('div', { class: 'card error-panel', role: 'alert' }, h('h2', { class: 'h-section' }, 'Något gick fel'), h('p', null, e.message)));
  }
  if (t === token) {
    const h1 = main.querySelector('h1');
    document.title = `${h1 ? h1.textContent : 'Inkorg'} · Liguwa FinansPass för banker`;
  }
}

applyTheme();
window.addEventListener('hashchange', route);
window.addEventListener('unhandledrejection', (e) => toast(e.reason?.message || 'Något gick fel.', { type: 'error' }));
route();
