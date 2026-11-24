// Juridiska sidor: användarvillkor, integritetspolicy, hur banken använder uppgifterna och kakor.
// Texterna ligger som Markdown i legal/ (samma filer som juristen granskar) och visas med en säker tolk.
import { h, mount } from '../dom.js';
import api from '../api/index.js';
import { pageHead } from '../ui.js';
import { renderMarkdown } from '../markdown.js';

const PAGES = {
  villkor: { title: 'Användarvillkor', file: 'legal/anvandarvillkor.md' },
  integritet: { title: 'Integritetspolicy', file: 'legal/integritetspolicy.md' },
  banker: { title: 'Om hur banken använder dina uppgifter', file: 'legal/banker.md' },
  kakor: { title: 'Kakor och lagring', file: 'legal/cookies.md' },
};

export default async function infoView(container, ctx) {
  const p = PAGES[ctx.params.sida];
  if (!p) { ctx.navigate('/pass', { replace: true }); return; }
  const back = api.auth.isLoggedIn() ? '#/konto' : '#/login';
  const body = h('div', { class: 'card legal' }, h('p', { class: 'small muted' }, 'Hämtar …'));
  const content = h('div', { style: { maxWidth: '760px' } },
    pageHead('Liguwa FinansPass', p.title, null),
    body,
    h('p', { class: 'small', style: { marginTop: '16px' } },
      Object.entries(PAGES).filter(([k]) => k !== ctx.params.sida).map(([k, x], i) => [i ? ' · ' : '', h('a', { href: `#/info/${k}` }, x.title)])),
    h('p', { style: { marginTop: '20px' } }, h('a', { class: 'link-arrow', href: back }, 'Tillbaka')));
  mount(container, api.auth.isLoggedIn() ? content : h('div', { style: { padding: '40px 16px', maxWidth: '800px', margin: '0 auto' } }, content));
  try {
    const r = await fetch(p.file, { cache: 'no-cache' });
    if (!r.ok) throw new Error();
    mount(body, renderMarkdown(await r.text(), { skipTitle: true }));
  } catch {
    mount(body, h('p', { class: 'err' }, 'Det gick inte att hämta texten. Försök igen om en stund.'));
  }
}
