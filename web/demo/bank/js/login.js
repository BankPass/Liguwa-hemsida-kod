// Inloggning för handläggare: eget BankID. Liguwa kopplar handläggarens personnummer till banken
// (npm run staff / drift-Lambdan). Lokalt och i test finns dessutom en lista med påhittade handläggare.
import { h, mount } from '../../js/dom.js';
import { bankidLogin } from '../../js/components/bankidLogin.js';
import { testLabel } from '../../js/env.js';
import { auth } from './api.js';

export default async function loginView(container) {
  const err = h('p', { class: 'err', 'aria-live': 'polite' });
  const status = h('div');
  const list = h('div', { class: 'stack' });
  const label = testLabel();

  const loginBtn = h('button', { type: 'button', class: 'btn btn-primary btn-bankid btn-block', onclick: start }, 'Logga in med BankID');
  async function start() {
    err.textContent = '';
    loginBtn.disabled = true;
    const flow = bankidLogin({ post: auth.bankidPost, purpose: 'staff', returnPath: '/bank/' });
    mount(status, flow.el);
    try {
      const r = await flow.run();
      if (r) { auth.completeBankId(r); location.hash = '#/inkorg'; }
    } catch (e) {
      mount(status);
      err.textContent = e.message || 'Inloggningen misslyckades. Försök igen.';
    } finally { loginBtn.disabled = false; }
  }

  mount(container, h('div', { class: 'login-wrap bank-login' },
    h('div', { class: 'login-card card' },
      h('div', { class: 'bank-logo-mark logo', style: { marginBottom: '18px' } }, h('b', null, 'Liguwa'), h('span', null, 'FinansPass'), h('span', { class: 'for-banks' }, 'För banker')),
      label ? h('div', { class: 'test-banner', role: 'note', style: { position: 'static', borderRadius: '10px', marginBottom: '16px' } }, label) : null,
      h('h1', { style: { fontSize: '30px' } }, 'Logga in som handläggare'),
      h('p', null, 'Här tar banken emot pass som kunder har valt att dela. I demon väljer du en påhittad handläggare. Alla kunder och banker är påhittade.'),
      err, list,
      h('p', { class: 'tiny muted', style: { marginTop: '18px' } }, 'I skarp drift loggar handläggaren in med eget BankID. Partnerbanker får tillgång till demomiljön via hej@liguwa.com.'),
      h('p', { class: 'small', style: { margin: 0 } }, h('a', { class: 'link-arrow', href: '../index.html' }, 'Till demons startsida')))));

  // Lokalt och i test: påhittade handläggare (finns inte i drift).
  let banks;
  try { banks = await auth.accounts(); } catch { banks = null; }
  if (!banks) return;
  mount(list,
    banks.map((b) => h('section', { class: 'bank-login-group', 'aria-label': b.name },
      h('h2', { class: 'h4', style: { fontSize: '16px', margin: '0 0 6px' } }, b.name, b.isFictional ? h('span', { class: 'badge badge-muted', style: { marginLeft: '8px' } }, 'Påhittad bank') : null),
      h('ul', { class: 'persona-list' }, b.users.map((u) => h('li', null, h('button', { type: 'button', onclick: async (e) => {
        const btn = e.currentTarget;
        btn.disabled = true;
        try { await auth.loginAs(u.userId); location.hash = '#/inkorg'; } catch (x) { err.textContent = x.message; btn.disabled = false; }
      } }, h('b', null, u.name), h('span', null, u.bankRole === 'teamledare' ? 'Teamledare' : 'Rådgivare'))))))));
}
