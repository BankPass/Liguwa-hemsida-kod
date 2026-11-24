// App-skal: sidomeny (desktop), bottenmeny (mobil), testbanner, tema och vyernas livscykel.
import { h, mount } from './dom.js';
import { icon } from './icons.js';
import * as router from './router.js';
import api from './api/index.js';
import { toast } from './components/toast.js';
import { DEBUG, errorPanel, consumeShellDirty } from './ui.js';

import loginView from './views/login.js';
import passView from './views/pass.js';
import editView from './views/edit.js';
import shareView from './views/share.js';
import sharesView from './views/shares.js';
import householdView from './views/household.js';
import accountView from './views/account.js';
import infoView from './views/info.js';

const app = document.getElementById('app');

const NAV = [
  { path: '/pass', label: 'Mitt pass', short: 'Pass', icon: 'pass' },
  { path: '/redigera', label: 'Mina uppgifter', short: 'Uppgifter', icon: 'edit' },
  { path: '/dela', label: 'Dela med banker', short: 'Dela', icon: 'share' },
  { path: '/delningar', label: 'Mina delningar', short: 'Delningar', icon: 'list' },
  { path: '/hushall', label: 'Hushåll och partner', short: 'Hushåll', icon: 'household' },
  { path: '/konto', label: 'Konto och integritet', short: 'Konto', icon: 'user' },
];

// ---------- Tema ----------
const media = window.matchMedia('(prefers-color-scheme: dark)');
function effectiveTheme() {
  const t = api.prefs.theme();
  return t === 'light' || t === 'dark' ? t : (media.matches ? 'dark' : 'light');
}
function applyTheme() {
  const t = api.prefs.theme();
  if (t === 'light' || t === 'dark') document.documentElement.setAttribute('data-theme', t);
  else document.documentElement.removeAttribute('data-theme');
  document.querySelectorAll('[data-theme-toggle]').forEach(updateThemeBtn);
}
function toggleTheme() {
  api.prefs.setTheme(effectiveTheme() === 'dark' ? 'light' : 'dark');
  applyTheme();
}
function updateThemeBtn(btn) {
  const dark = effectiveTheme() === 'dark';
  const label = dark ? 'Byt till ljust läge' : 'Byt till mörkt läge';
  btn.setAttribute('aria-label', label);
  btn.title = label;
  const withText = btn.dataset.themeToggle === 'text';
  mount(btn, icon(dark ? 'sun' : 'moon'), withText ? (dark ? 'Ljust läge' : 'Mörkt läge') : null);
}
const themeBtn = (withText) => {
  const b = h('button', { type: 'button', class: 'theme-toggle', dataset: { themeToggle: withText ? 'text' : 'icon' }, onclick: toggleTheme });
  updateThemeBtn(b);
  return b;
};
media.addEventListener?.('change', applyTheme);

// ---------- Skal ----------
const logo = () => h('a', { class: 'logo', href: '#/pass', 'aria-label': 'Liguwa FinansPass – till Mitt pass' }, h('b', null, 'Liguwa'), h('span', null, 'FinansPass'));

function testBanner() {
  if (api.prefs.mode() !== '0A') return null;
  return h('div', { class: 'test-banner', role: 'note' }, 'Testläge – påhittad data ', h('span', null, '· inget skickas till någon bank'));
}

let shell = null;
function buildShell() {
  const isTest = api.prefs.mode() === '0A';
  const main = h('main', { class: 'main', id: 'main', tabindex: '-1' });
  const navLinks = (cls) => NAV.map((n) => h('a', { href: `#${n.path}`, dataset: { path: n.path }, class: cls }, icon(n.icon), h('span', null, cls === 'bn' ? n.short : n.label)));
  const user = api.auth.current();
  const logoutBtn = h('button', { type: 'button', class: 'btn btn-ghost btn-sm', onclick: logout }, icon('logout'), 'Logga ut');
  logoutBtn.querySelector('svg').style.width = '16px';

  const sidebar = h('aside', { class: 'sidebar', 'aria-label': 'Huvudmeny' },
    logo(),
    h('nav', { 'aria-label': 'Huvudmeny' }, h('ul', null, navLinks('sb').map((a) => h('li', null, a)))),
    h('div', { class: 'sidebar-foot' },
      h('div', { class: 'sidebar-user' }, h('b', null, user?.name || ''), h('span', { class: 'tiny muted' }, 'Inloggad med BankID')),
      themeBtn(true),
      logoutBtn));

  const topbar = h('header', { class: 'topbar' }, logo(), h('div', { class: 'row', style: { gap: '8px' } }, themeBtn(false)));
  const bottom = h('nav', { class: 'bottomnav', 'aria-label': 'Huvudmeny' }, navLinks('bn'));

  const root = h('div', { class: isTest ? 'has-banner' : '' },
    testBanner(),
    h('div', { class: 'shell' }, sidebar, h('div', null, topbar, main), bottom));
  mount(app, root);
  shell = { main, root, mode: api.prefs.mode(), userName: user?.name };
}

function markNav(path) {
  app.querySelectorAll('[data-path]').forEach((a) => {
    const on = path === a.dataset.path || path.startsWith(a.dataset.path + '/');
    if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current');
  });
}

async function logout() {
  try {
    await api.auth.logout();
  } catch { /* logga ut lokalt ändå */ }
  shell = null;
  router.navigate('/login');
}

function refreshShell() { shell = null; }

let renderToken = 0;
async function onRouteChange({ path, params, view, isPublic }) {
  const token = ++renderToken;
  const authed = api.auth.isLoggedIn();
  let container;
  if (isPublic && (!authed || path === '/login')) {
    shell = null;
    container = h('div', { id: 'main', tabindex: '-1' });
    mount(app, container);
  } else {
    if (consumeShellDirty() || !shell || shell.mode !== api.prefs.mode() || !document.contains(shell.main) || shell.userName !== api.auth.current()?.name) buildShell();
    markNav(path);
    container = shell.main;
    // Vilken vy som visas, så att CSS kan ge t.ex. Mitt pass en bredare layout.
    container.dataset.view = path.split('/')[1] || '';
  }
  const ctx = {
    path, params,
    isCurrent: () => token === renderToken,
    navigate: router.navigate,
    debug: DEBUG,
  };
  container.classList.remove('view-enter');
  void container.offsetWidth;
  container.classList.add('view-enter');
  window.scrollTo({ top: 0 });
  try {
    await view(container, ctx);
  } catch (e) {
    if (token !== renderToken) return;
    mount(container, errorPanel(e, () => onRouteChange({ path, params, view, isPublic })));
  }
  // Flytta fokus till innehållet vid navigering (inte vid första laddningen).
  if (token > 1 && token === renderToken && !document.querySelector('.modal')) container.focus({ preventScroll: true });
  const h1 = container.querySelector('h1');
  document.title = `${h1 ? h1.textContent : 'FinansPass'} · Liguwa FinansPass`;
}

// ---------- Routes ----------
router.route('/login', loginView, { public: true });
router.route('/pass', passView);
router.route('/redigera', editView);
router.route('/redigera/:sektion', editView);
router.route('/dela', shareView);
router.route('/delningar', sharesView);
router.route('/hushall', householdView);
router.route('/konto', accountView);
router.route('/info/:sida', infoView, { public: true });

applyTheme();
if (DEBUG) {
  window.fp = { failNext: (n = 1) => api.dev.failNext(n), setMode: (m) => { api.dev.setMode(m); refreshShell(); } };
}
window.addEventListener('unhandledrejection', (e) => {
  toast(e.reason?.message || 'Något gick fel.', { type: 'error' });
});
router.start({ onRouteChange, authed: () => api.auth.isLoggedIn() });
