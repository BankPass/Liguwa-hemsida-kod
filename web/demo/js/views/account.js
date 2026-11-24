// 3.7 Konto och integritet: kontaktuppgifter, notiser, export, radering och utloggning.
import { h, mount } from '../dom.js';
import { icon } from '../icons.js';
import api from '../api/index.js';
import { validateEmail, validatePhone } from '../validate.js';
import { openModal } from '../components/modal.js';
import { toast } from '../components/toast.js';
import { skeleton, errorPanel, pageHead, busy, setFlash, invalidateShell, DEBUG } from '../ui.js';

function textField(id, label, value, { type = 'text', inputmode, autocomplete, validate, hint }) {
  const input = h('input', { class: 'input', id, type, inputmode, autocomplete, 'aria-describedby': `${id}-err${hint ? ` ${id}-hint` : ''}` });
  input.value = value || '';
  const err = h('p', { class: 'err', id: `${id}-err`, 'aria-live': 'polite' });
  const check = () => { const m = validate(input.value); err.textContent = m; input.setAttribute('aria-invalid', m ? 'true' : 'false'); return !m; };
  input.addEventListener('blur', () => { if (input.value) check(); });
  input.addEventListener('input', () => { if (err.textContent) check(); });
  return { el: h('div', { class: 'field' }, h('label', { for: id }, label), hint ? h('p', { class: 'hint', id: `${id}-hint` }, hint) : null, input, err), input, check };
}

function deleteFlow(ctx) {
  const step1 = openModal({
    title: 'Radera ditt konto?',
    body: h('div', { class: 'stack' },
      h('p', null, 'Det här händer:'),
      h('ol', { style: { margin: 0, paddingLeft: '20px', color: 'var(--ink-soft)' } },
        h('li', null, 'Alla aktiva delningar återkallas. Vi ber bankerna radera dina uppgifter.'),
        h('li', null, 'Allt du har fyllt i, dina dokument, samtycken och din logg raderas.'),
        h('li', null, 'Du loggas ut.')),
      h('p', null, 'Vill du spara en kopia först? Exportera dina uppgifter innan du raderar.')),
    actions: [
      { label: 'Avbryt', variant: 'ghost', value: false },
      { label: 'Fortsätt', variant: 'danger', value: true },
    ],
  });
  step1.result.then((go) => {
    if (!go) return;
    const input = h('input', { class: 'input input-mono', id: 'del-confirm', autocomplete: 'off', autocapitalize: 'characters', spellcheck: 'false', 'aria-describedby': 'del-err', autofocus: true });
    const err = h('p', { class: 'err', id: 'del-err', 'aria-live': 'polite' });
    const m = openModal({
      title: 'Bekräfta radering',
      body: h('div', { class: 'stack' },
        h('div', { class: 'field' }, h('label', { for: 'del-confirm' }, 'Skriv RADERA för att bekräfta'), input, err)),
      actions: [
        { label: 'Avbryt', variant: 'ghost', value: false },
        { label: 'Radera allt', variant: 'danger', onClick: async (close, e) => {
          if (input.value.trim() !== 'RADERA') { err.textContent = 'Skriv RADERA med stora bokstäver.'; input.focus(); return; }
          try {
            await busy(e.currentTarget, () => api.account.delete('RADERA'), 'Raderar…');
          } catch (er) { err.textContent = er.message; return; }
          close(true);
          setFlash('Ditt konto är raderat. Alla aktiva delningar är återkallade.');
          invalidateShell();
          ctx.navigate('/login');
        } },
      ],
    });
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') m.el.querySelector('.btn-danger')?.click(); });
  });
}

export default async function accountView(container, ctx) {
  mount(container, skeleton());
  let data, settings;
  try {
    [data, settings] = await Promise.all([api.passport.get(), api.account.getSettings()]);
  } catch (e) {
    if (ctx.isCurrent()) mount(container, errorPanel(e, () => accountView(container, ctx)));
    return;
  }
  if (!ctx.isCurrent()) return;

  // ---------- Kontaktuppgifter ----------
  const email = textField('c-email', 'E-post', data.contact.email, { type: 'email', inputmode: 'email', autocomplete: 'email', validate: validateEmail });
  const phone = textField('c-phone', 'Mobilnummer', data.contact.phone, { type: 'tel', inputmode: 'tel', autocomplete: 'tel', validate: validatePhone, hint: 'T.ex. 070-123 45 67' });
  const saveBtn = h('button', { type: 'submit', class: 'btn btn-primary' }, 'Spara kontaktuppgifter');
  const contactForm = h('form', { class: 'stack', novalidate: true },
    h('div', { class: 'form-grid cols-2' }, email.el, phone.el),
    h('p', { class: 'small', style: { margin: 0 } }, 'Kontaktuppgifterna skickas med när du delar ditt pass, så att banken kan höra av sig till dig.'),
    h('div', null, saveBtn));
  contactForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const ok1 = email.check(); const ok2 = phone.check();
    if (!ok1) { email.input.focus(); return; }
    if (!ok2) { phone.input.focus(); return; }
    try {
      await busy(saveBtn, () => api.account.updateContact({ email: email.input.value, phone: phone.input.value }), 'Sparar…');
      toast('Sparat');
    } catch (er) { toast(er.message, { type: 'error' }); }
  });

  // ---------- Notiser ----------
  const notifSwitch = (key, label, hint) => {
    const id = `n-${key}`;
    const input = h('input', { type: 'checkbox', id, role: 'switch', checked: !!settings[key] });
    input.addEventListener('change', async () => {
      try { settings = await api.account.updateSettings({ [key]: input.checked }); toast('Sparat'); }
      catch (e) { input.checked = !input.checked; toast(e.message, { type: 'error' }); }
    });
    return h('label', { class: 'switch', for: id }, h('span', { class: 'switch-label' }, h('b', null, label), h('small', null, hint)), input, h('span', { class: 'track', 'aria-hidden': 'true' }));
  };

  // ---------- Export: läsbar PDF/Excel/CSV och maskinläsbar JSON ----------
  const save = (blob, name) => {
    const url = URL.createObjectURL(blob);
    const a = h('a', { href: url, download: name });
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
    toast('Filen är nedladdad');
  };
  const fileBtn = (format, label) => {
    const b = h('button', { type: 'button', class: 'btn btn-ghost btn-sm', onclick: async () => {
      try {
        if (format === 'json') {
          const out = await busy(b, () => api.account.export(), 'Förbereder…');
          save(new Blob([JSON.stringify(out, null, 2)], { type: 'application/json' }), `finanspass-export-${new Date().toISOString().slice(0, 10)}.json`);
        } else {
          const f = await busy(b, () => api.account.exportFile(format), 'Förbereder…');
          save(f.blob, f.name);
        }
      } catch (e) { toast(e.message, { type: 'error' }); }
    } }, icon('download'), label);
    return b;
  };
  // Läsbara filer skapas i backend; i webbläsarläget (demo) finns bara JSON.
  const exportBtn = h('div', { class: 'row', style: { gap: '8px', flexWrap: 'wrap' } },
    api.account.exportFile ? [fileBtn('pdf', 'PDF'), fileBtn('xlsx', 'Excel'), fileBtn('csv', 'CSV')] : null,
    fileBtn('json', 'JSON'));

  const logoutBtn = h('button', { type: 'button', class: 'btn btn-ghost', onclick: async () => {
    try { await api.auth.logout(); } catch { /* lokalt ändå */ }
    invalidateShell();
    ctx.navigate('/login');
  } }, icon('logout'), 'Logga ut');

  // ---------- Dolda testflaggor (?debug) ----------
  let debugPanel = null;
  if (DEBUG) {
    const mode = api.prefs.mode();
    const failBtn = h('button', { type: 'button', class: 'btn btn-ghost btn-sm', onclick: () => { api.dev.failNext(1); toast('Nästa API-anrop misslyckas'); } }, 'Låt nästa anrop misslyckas');
    const modeBtn = h('button', { type: 'button', class: 'btn btn-ghost btn-sm', onclick: () => { api.dev.setMode(mode === '0A' ? '0B' : '0A'); invalidateShell(); accountView(container, ctx); } }, mode === '0A' ? 'Byt till 0B (riktig data, utan banner)' : 'Byt till 0A (testläge)');
    debugPanel = h('section', { class: 'card', style: { borderStyle: 'dashed' }, 'aria-labelledby': 'dbg' },
      h('h2', { id: 'dbg', class: 'h4' }, 'Testflaggor'),
      h('p', { class: 'small' }, `Läge: ${mode}. Lagring: ${api.dev.persistent() ? 'localStorage' : 'bara i minnet'}.`),
      h('div', { class: 'row' }, failBtn, modeBtn));
  }

  mount(container,
    pageHead('Konto och integritet', 'Konto och integritet', 'Dina kontaktuppgifter, notiser och dina rättigheter: exportera eller radera allt när du vill.'),
    h('div', { class: 'stack-lg' },
      h('section', { class: 'card', 'aria-labelledby': 'k-contact' },
        h('h2', { id: 'k-contact', class: 'h4', style: { fontSize: '18px' } }, 'Kontaktuppgifter'),
        contactForm),
      h('section', { class: 'card', 'aria-labelledby': 'k-notif' },
        h('h2', { id: 'k-notif', class: 'h4', style: { fontSize: '18px' } }, 'Notiser'),
        h('p', { class: 'small' }, 'Få besked när en bank har hört av sig om ditt pass.'),
        notifSwitch('notifyEmail', 'E-post', 'Till din e-postadress'),
        notifSwitch('notifySms', 'Sms', 'Till ditt mobilnummer')),
      h('section', { class: 'card', 'aria-labelledby': 'k-data' },
        h('h2', { id: 'k-data', class: 'h4', style: { fontSize: '18px' } }, 'Dina uppgifter'),
        h('p', { class: 'small' }, 'Ladda ned allt: passet, dokumentuppgifter, samtycken, delningar och aktivitetslogg. PDF för att läsa, Excel eller CSV för att räkna, JSON för att flytta till en annan tjänst.'),
        exportBtn,
        h('hr', { class: 'sep' }),
        h('h3', { class: 'h4', style: { color: 'var(--danger)' } }, 'Radera konto'),
        h('p', { class: 'small' }, 'Alla aktiva delningar återkallas först. Sedan raderas allt du har sparat.'),
        h('button', { type: 'button', class: 'btn btn-danger', onclick: () => deleteFlow(ctx) }, icon('trash'), 'Radera konto')),
      h('section', { class: 'card', 'aria-labelledby': 'k-links' },
        h('h2', { id: 'k-links', class: 'h4', style: { fontSize: '18px' } }, 'Villkor och integritet'),
        h('ul', { style: { listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: '4px' } },
          h('li', null, h('a', { class: 'link-arrow', href: '#/info/villkor' }, 'Användarvillkor')),
          h('li', null, h('a', { class: 'link-arrow', href: '#/info/integritet' }, 'Integritetspolicy')),
          h('li', null, h('a', { class: 'link-arrow', href: '#/info/kakor' }, 'Kakor och lagring')),
          h('li', null, h('a', { class: 'link-arrow', href: '#/info/banker' }, 'Om hur banken använder dina uppgifter')))),
      h('div', null, logoutBtn),
      debugPanel));
  container.querySelectorAll('.btn svg').forEach((s) => { s.style.width = '18px'; s.style.height = '18px'; });
}
