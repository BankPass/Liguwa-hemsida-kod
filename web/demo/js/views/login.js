// 3.1 Logga in med BankID. Kunden skriver aldrig in sitt personnummer.
// Med backend: riktigt BankID-flöde (simulerat lokalt). I mock-läget (statisk visning): simulerad inloggning.
import { h, mount, sleep } from '../dom.js';
import { icon } from '../icons.js';
import api from '../api/index.js';
import { openModal, confirmDialog } from '../components/modal.js';
import { takeFlash, alertBox } from '../ui.js';
import { bankidLogin } from '../components/bankidLogin.js';

const isMobile = () => window.matchMedia('(max-width: 759px), (pointer: coarse)').matches;

function qrCode() {
  const N = 21;
  const grid = h('div', { class: 'qr', role: 'img', 'aria-label': 'QR-kod för BankID (simulerad)' });
  const cells = [];
  const finder = (r, c) => {
    const inBox = (r0, c0) => r >= r0 && r < r0 + 7 && c >= c0 && c < c0 + 7;
    for (const [r0, c0] of [[0, 0], [0, N - 7], [N - 7, 0]]) {
      if (inBox(r0, c0)) {
        const rr = r - r0; const cc = c - c0;
        return rr === 0 || rr === 6 || cc === 0 || cc === 6 || (rr >= 2 && rr <= 4 && cc >= 2 && cc <= 4) ? 1 : 0;
      }
    }
    return null;
  };
  for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
    const i = h('i');
    const f = finder(r, c);
    cells.push({ el: i, fixed: f !== null });
    if (f) i.classList.add('on');
    grid.append(i);
  }
  const shuffle = () => cells.forEach((c) => { if (!c.fixed) c.el.classList.toggle('on', Math.random() < 0.45); });
  shuffle();
  const timer = setInterval(shuffle, 450);
  return { el: grid, stop: () => clearInterval(timer) };
}

export function showWelcome(navigate) {
  const li = (ic, title, text) => h('li', { class: 'row', style: { alignItems: 'flex-start', flexWrap: 'nowrap', gap: '12px' } },
    h('span', { style: { color: 'var(--plum-700)', marginTop: '2px' } }, ic),
    h('div', null, h('b', null, title), h('p', { class: 'small', style: { margin: 0 } }, text)));
  const body = h('div', { class: 'stack' },
    h('p', null, 'Ditt FinansPass samlar dina ekonomiska uppgifter på ett ställe. Du fyller i dem en gång och väljer själv om och när en bank får se dem.'),
    h('ul', { style: { listStyle: 'none', padding: 0, margin: 0, display: 'grid', gap: '14px' } },
      li(icon('pass'), 'Ditt pass, dina uppgifter', 'Du fyller i uppgifterna själv och kan bifoga dokument som styrker dem.'),
      li(icon('lock'), 'Inget delas utan ditt samtycke', 'Du väljer vilka banker som får passet och vad de får se. Du kan återkalla när som helst.'),
      li(icon('building'), 'Banken gör sin egen kontroll', 'När du ansöker gör banken sin egen kundkännedom (KYC) och tar en egen kreditupplysning (UC).'),
      li(icon('trash'), 'Radera när du vill', 'Du kan radera hela kontot och allt du har fyllt i, när som helst.')));
  body.querySelectorAll('svg').forEach((s) => { s.style.width = '22px'; s.style.height = '22px'; });
  const m = openModal({
    title: 'Välkommen till ditt FinansPass',
    body,
    actions: [
      { label: 'Titta runt först', variant: 'ghost', value: 'look' },
      { label: 'Kom igång', variant: 'primary', value: 'start' },
    ],
  });
  m.result.then(async (v) => {
    await api.auth.markWelcomed();
    navigate(v === 'start' ? '/redigera/tier1' : '/pass');
  });
}

export default async function loginView(container, ctx) {
  const flash = takeFlash();
  const isTest = api.prefs.mode() === '0A';
  const status = h('div', { 'aria-live': 'polite' });
  const err = h('p', { class: 'err', role: 'alert' });
  let personas = null;
  let running = false;

  const loginBtn = h('button', { type: 'button', class: 'btn btn-primary btn-bankid btn-block', onclick: () => start(null) }, 'Logga in med BankID');
  const personaBox = h('div', { hidden: true, style: { marginTop: '18px' } });
  const personaLink = isTest ? h('button', { type: 'button', class: 'link-btn small', 'aria-expanded': 'false', onclick: togglePersonas }, 'Välj testperson') : null;

  async function togglePersonas() {
    const open = personaBox.hidden;
    personaBox.hidden = !open;
    personaLink.setAttribute('aria-expanded', String(open));
    if (!open || personas) return;
    mount(personaBox, h('p', { class: 'small muted' }, 'Hämtar testpersoner…'));
    try {
      personas = await api.auth.personas();
      mount(personaBox,
        h('p', { class: 'small', style: { textAlign: 'left' } }, 'Påhittade personer med påhittade uppgifter. Välj en för att se hur passet ser ut ifyllt.'),
        h('ul', { class: 'persona-list' },
          personas.map((p) => h('li', null, h('button', { type: 'button', onclick: () => pickPersona(p) }, h('b', null, p.label), h('span', null, p.summary)))),
          h('li', null, h('button', { type: 'button', onclick: () => pickPersona(null, true) }, h('b', null, 'Tomt pass'), h('span', null, 'En ny användare som fyller i allt från början.')))));
    } catch (e) {
      mount(personaBox, h('p', { class: 'err' }, e.message));
    }
  }

  async function pickPersona(p, empty = false) {
    if (api.auth.hasStoredUser()) {
      const ok = await confirmDialog({
        title: p ? `Ladda ${p.label}?` : 'Börja med ett tomt pass?',
        message: 'Det som redan finns sparat i den här webbläsaren ersätts.',
        confirmLabel: p ? 'Ladda testperson' : 'Börja om',
      });
      if (!ok) return;
    }
    if (empty) {
      await api.dev.resetForNewUser();
      start(null);
    } else start(p.id);
  }

  // Riktigt BankID-flöde (backend). Testpersoner och mock-läget använder den simulerade vägen nedan.
  async function startBankId() {
    running = true;
    err.textContent = '';
    loginBtn.disabled = true;
    const flow = bankidLogin({ post: api.auth.bankidPost, purpose: 'customer', returnPath: '/' });
    mount(status, flow.el);
    try {
      const res = await flow.run();
      if (!res) return;
      const session = api.auth.completeBankId(res);
      if (session.firstLogin) showWelcome(ctx.navigate);
      else ctx.navigate('/pass');
    } catch (e) {
      mount(status);
      err.textContent = e.message || 'Inloggningen misslyckades. Försök igen.';
    } finally {
      running = false;
      loginBtn.disabled = false;
    }
  }

  async function start(personaId) {
    if (running) return;
    if (!personaId && api.auth.bankidPost && !api.auth.wantsFreshTestUser?.()) return startBankId();
    running = true;
    err.textContent = '';
    loginBtn.disabled = true;
    let qr = null;
    try {
      const { orderRef } = await api.auth.startLogin();
      if (isMobile()) {
        mount(status, h('div', { class: 'card card-muted', style: { marginTop: '18px' } },
          h('div', { class: 'bankid-spinner', 'aria-hidden': 'true' }), h('p', { style: { margin: 0, fontWeight: 600, color: 'var(--ink)' } }, 'Öppnar BankID…'),
          h('p', { class: 'small', style: { margin: 0 } }, 'Simulerad inloggning. Du loggas in automatiskt.')));
      } else {
        qr = qrCode();
        mount(status, h('div', { class: 'card card-muted', style: { marginTop: '18px' } },
          qr.el,
          h('p', { style: { margin: 0, fontWeight: 600, color: 'var(--ink)' } }, 'Öppna BankID-appen och skanna QR-koden'),
          h('p', { class: 'small', style: { margin: '4px 0 0' } }, 'Simulerad inloggning. Du loggas in automatiskt om ett par sekunder.')));
      }
      await sleep(2000);
      const session = await api.auth.completeLogin(orderRef, { personaId });
      qr?.stop();
      if (session.firstLogin) showWelcome(ctx.navigate);
      else ctx.navigate('/pass');
    } catch (e) {
      qr?.stop();
      mount(status);
      err.textContent = e.message || 'Inloggningen misslyckades. Försök igen.';
    } finally {
      running = false;
      loginBtn.disabled = false;
    }
  }

  mount(container, h('div', { class: 'login-wrap' },
    h('div', { class: 'login-card' },
      h('a', { class: 'logo', href: '#/login' }, h('b', null, 'Liguwa'), h('span', null, 'FinansPass')),
      isTest ? h('p', { class: 'badge badge-joint', style: { margin: '0 auto 16px', display: 'inline-flex' } }, 'Testläge – påhittad data') : null,
      h('div', { class: 'card card-hero' },
        flash ? alertBox('ok', icon('check'), h('p', null, flash)) : null,
        h('h1', { class: 'h-section', style: { fontSize: '30px', marginTop: flash ? '16px' : 0 } }, 'Logga in'),
        h('p', null, 'Logga in med BankID för att se och fylla i ditt pass. Du behöver inte skriva in ditt personnummer.'),
        loginBtn,
        status,
        err,
        personaLink ? h('div', { style: { marginTop: '16px' } }, personaLink) : null,
        personaBox),
      h('p', { class: 'tiny muted', style: { marginTop: '18px' } },
        h('a', { href: '#/info/villkor' }, 'Användarvillkor'), ' · ',
        h('a', { href: '#/info/integritet' }, 'Integritetspolicy'), ' · ',
        h('a', { href: '#/info/kakor' }, 'Kakor')))));
  container.querySelectorAll('.alert svg').forEach((s) => { s.style.width = '20px'; });
}
