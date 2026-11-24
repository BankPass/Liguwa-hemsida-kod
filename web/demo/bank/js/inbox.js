// Inkorgen: delade pass för den egna banken. Snabbfilter som flikar (med antal), fler filter och sökning.
// Filtren ligger i adressen så att en vy kan delas – aldrig personnummer (sökning sker på namn och ort).
// Ingen rangordning eller poäng: sortering bara på kundens egna uppgifter och tid.
import { h, mount } from '../../js/dom.js';
import { icon } from '../../js/icons.js';
import * as fmt from '../../js/format.js';
import { toast } from '../../js/components/toast.js';
import { bank, startDownload } from './api.js';
import { replaceQuery } from './nav.js';
import { CHANNEL, STATUS, TOPIC, BEST_TIME, relativeHours } from './labels.js';

const TABS = [
  ['kontakt', 'Vill bli kontaktade'], ['ny', 'Nya'], ['pagaende', 'Pågående'], ['erbjudande', 'Erbjudande lämnat'],
  ['avslutad', 'Avslutade'], ['aterkallad', 'Återkallade'], ['alla', 'Alla'],
];
const SORTS = [['shared_desc', 'Senast delade först'], ['shared_asc', 'Äldst delade först'], ['next_change', 'Närmast villkorsändring'], ['mortgage_desc', 'Störst bolån'], ['ltv_desc', 'Högst belåningsgrad']];
const FILTER_KEYS = ['tab', 'assignedTo', 'topic', 'changeWithinMonths', 'ltvMin', 'ltvMax', 'mortgageMin', 'mortgageMax', 'city', 'q', 'sort', 'page'];
const PAGE_SIZE = 50;

export default async function inboxView(container, ctx) {
  const state = Object.fromEntries(FILTER_KEYS.map((k) => [k, ctx.query[k] || '']));
  if (!state.tab) state.tab = 'kontakt';
  if (!state.assignedTo) state.assignedTo = 'any';
  const selected = new Set();
  let data = null;
  let timer = null;

  const tabsEl = h('div', { class: 'inbox-tabs', role: 'tablist', 'aria-label': 'Snabbfilter' });
  const filtersEl = h('div', { class: 'inbox-filters card' });
  const bulkEl = h('div', { class: 'bulk-bar', hidden: true, 'aria-live': 'polite' });
  const tableEl = h('div', { class: 'inbox-table-wrap', 'aria-busy': 'true' }, h('p', { class: 'small muted', style: { padding: '16px' } }, 'Hämtar…'));
  const pagerEl = h('nav', { class: 'pager', 'aria-label': 'Sidor' });

  mount(container,
    h('header', { class: 'page-head' },
      h('p', { class: 'eyebrow' }, 'Delade pass'),
      h('h1', null, 'Inkorg'),
      h('p', { class: 'lead' }, 'Pass som kunder har valt att dela med er. Uppgifterna är kundens egna, som de såg ut vid delningen.'),
      h('p', { class: 'tiny muted', style: { margin: '6px 0 0' } }, 'Mål: svar inom 48–72 timmar från delning.')),
    tabsEl, filtersEl, bulkEl, tableEl, pagerEl);

  // Behåll inkorgens filter till "Tillbaka" från ett pass.
  const remember = () => { try { sessionStorage.setItem('liguwa.bank.inboxQuery', location.hash); } catch { /* */ } };

  async function load() {
    const q = { ...state };
    if (q.assignedTo === 'any') delete q.assignedTo;
    if (!q.page || q.page === '1') delete q.page;
    replaceQuery('/inkorg', { ...q });
    remember();
    tableEl.setAttribute('aria-busy', 'true');
    try {
      data = await bank.inbox({ ...q, pageSize: PAGE_SIZE });
    } catch (e) {
      mount(tableEl, h('p', { class: 'err', style: { padding: '16px' } }, e.message));
      return;
    }
    if (!ctx.isCurrent()) return;
    for (const id of [...selected]) if (!data.items.some((r) => r.id === id)) selected.delete(id);
    renderTabs(); renderFilters(); renderTable(); renderBulk(); renderPager();
    tableEl.removeAttribute('aria-busy');
  }
  // Filterändring: tillbaka till sida 1.
  const reloadSoon = () => { state.page = ''; clearTimeout(timer); timer = setTimeout(load, 250); };

  function renderPager() {
    if (!data || data.pages <= 1) { mount(pagerEl); return; }
    const go = (p) => { state.page = String(p); load(); window.scrollTo({ top: 0 }); };
    mount(pagerEl,
      h('button', { type: 'button', class: 'btn btn-ghost btn-sm', disabled: data.page <= 1, onclick: () => go(data.page - 1) }, '← Föregående'),
      h('span', { class: 'small' }, `Sida ${data.page} av ${data.pages} · ${data.total} pass`),
      h('button', { type: 'button', class: 'btn btn-ghost btn-sm', disabled: data.page >= data.pages, onclick: () => go(data.page + 1) }, 'Nästa →'));
  }

  function renderTabs() {
    mount(tabsEl, TABS.map(([id, label]) => {
      const on = state.tab === id;
      return h('button', { type: 'button', role: 'tab', class: `inbox-tab${id === 'kontakt' ? ' is-contact' : ''}`, 'aria-selected': String(on), id: `tab-${id}`,
        onclick: () => { state.tab = id; state.page = ''; load(); } }, label, h('span', { class: 'count' }, String(data?.counts?.[id] ?? '–')));
    }));
  }

  function select(id, label, options, value, onChange) {
    const s = h('select', { id, class: 'select select-sm' }, options.map(([v, l]) => h('option', { value: v }, l)));
    s.value = value;
    s.addEventListener('change', () => onChange(s.value));
    return h('div', { class: 'field field-sm' }, h('label', { for: id }, label), s);
  }
  function numberInput(id, label, value, suffix, onChange) {
    const i = h('input', { id, class: 'input input-sm input-mono', inputmode: 'numeric', value: value || '', placeholder: suffix });
    i.addEventListener('input', () => { onChange(i.value.replace(/[^\d,.]/g, '').replace(',', '.')); });
    return h('div', { class: 'field field-sm' }, h('label', { for: id }, label), i);
  }

  let filtersBuilt = false;
  function renderFilters() {
    if (filtersBuilt) return; // byggs en gång så att fokus och markör inte tappas
    filtersBuilt = true;
    const search = h('input', { id: 'f-q', type: 'search', class: 'input input-sm', placeholder: 'Sök på namn eller ort', value: state.q, autocomplete: 'off' });
    search.addEventListener('input', () => { state.q = search.value; reloadSoon(); });
    const set = (k) => (v) => { state[k] = v; reloadSoon(); };
    const cities = [['', 'Alla orter'], ...(data?.cities || []).map((c) => [c, c])];
    mount(filtersEl,
      h('div', { class: 'field field-sm field-search' }, h('label', { for: 'f-q' }, 'Sök'), search),
      select('f-assigned', 'Tilldelad', [['any', 'Alla'], ['me', 'Mig'], ['none', 'Ingen']], state.assignedTo, set('assignedTo')),
      select('f-topic', 'Ämne för kontakt', [['', 'Alla ämnen'], ...Object.entries(TOPIC)], state.topic, set('topic')),
      select('f-change', 'Villkorsändring inom', [['', 'Alla'], ['3', '3 månader'], ['6', '6 månader'], ['12', '12 månader']], state.changeWithinMonths, set('changeWithinMonths')),
      h('div', { class: 'field-pair' },
        numberInput('f-ltvmin', 'Belåningsgrad från (%)', state.ltvMin, '%', set('ltvMin')),
        numberInput('f-ltvmax', 'till (%)', state.ltvMax, '%', set('ltvMax'))),
      h('div', { class: 'field-pair' },
        numberInput('f-mmin', 'Bolån från (kr)', state.mortgageMin, 'kr', set('mortgageMin')),
        numberInput('f-mmax', 'till (kr)', state.mortgageMax, 'kr', set('mortgageMax'))),
      select('f-city', 'Ort', cities, state.city, set('city')),
      select('f-sort', 'Sortera', SORTS, state.sort || 'shared_desc', set('sort')),
      h('button', { type: 'button', class: 'link-btn small clear-filters', onclick: () => {
        for (const k of FILTER_KEYS) if (k !== 'tab') state[k] = '';
        state.assignedTo = 'any';
        filtersBuilt = false;
        load();
      } }, 'Rensa filter'));
  }

  function renderBulk() {
    bulkEl.hidden = selected.size === 0;
    if (!selected.size) { mount(bulkEl); return; }
    const btn = h('button', { type: 'button', class: 'btn btn-primary btn-sm', onclick: async () => {
      btn.disabled = true;
      try {
        const r = await bank.assignMe([...selected]);
        toast(`${fmt.plural(r.assigned, 'pass', 'pass')} tilldelade dig`);
        selected.clear();
        await load();
      } catch (e) { toast(e.message, { type: 'error' }); btn.disabled = false; }
    } }, 'Tilldela mig');
    const exp = (format, label) => {
      const b = h('button', { type: 'button', class: 'btn btn-ghost btn-sm', onclick: async () => {
        b.disabled = true;
        try {
          const r = await bank.exportBulk([...selected], format);
          startDownload(r.url, r.fileName);
          toast(`${label} med ${fmt.plural(r.count, 'pass', 'pass')} skapad${r.skipped ? ` (${r.skipped} återkallade hoppades över)` : ''}`);
        } catch (e) { toast(e.message, { type: 'error' }); }
        b.disabled = false;
      } }, `Exportera urval (${label})`);
      return b;
    };
    mount(bulkEl, h('span', null, h('b', null, fmt.plural(selected.size, 'markerat pass', 'markerade pass'))), btn, exp('xlsx', 'Excel'), exp('csv', 'CSV'),
      h('button', { type: 'button', class: 'link-btn small', onclick: () => { selected.clear(); renderTable(); renderBulk(); } }, 'Avmarkera'));
  }

  function renderTable() {
    const items = data.items;
    if (!items.length) {
      mount(tableEl, h('div', { class: 'card empty-state' }, h('p', null, 'Inga pass matchar filtret.')));
      return;
    }
    const all = h('input', { type: 'checkbox', 'aria-label': 'Markera alla', checked: items.every((r) => selected.has(r.id)) });
    all.addEventListener('change', () => { for (const r of items) all.checked ? selected.add(r.id) : selected.delete(r.id); renderTable(); renderBulk(); });
    const head = h('thead', null, h('tr', null,
      h('th', { class: 'col-check' }, all), h('th', null, 'Kund'), h('th', null, 'Kontaktönskemål'), h('th', null, 'Delat'),
      h('th', { class: 'num' }, 'Bolån totalt'), h('th', { class: 'num' }, 'Belåningsgrad'), h('th', { class: 'num' }, 'Snittränta'),
      h('th', { class: 'num' }, 'Nästa villkorsändring'), h('th', { class: 'num' }, 'Hushållets inkomst'), h('th', null, 'Status'), h('th', null, 'Handläggare')));
    const body = h('tbody', null, items.map((r) => {
      const cb = h('input', { type: 'checkbox', 'aria-label': `Markera ${r.customerName}`, checked: selected.has(r.id) });
      cb.addEventListener('change', () => { cb.checked ? selected.add(r.id) : selected.delete(r.id); renderBulk(); });
      const cr = r.contactRequest;
      return h('tr', { class: `${cr ? 'has-contact' : ''}${r.status === 'aterkallad' ? ' is-revoked' : ''}` },
        h('td', { class: 'col-check' }, cb),
        h('td', { class: 'col-customer' },
          h('a', { href: `#/pass/${r.id}`, class: 'cust-link' }, r.customerName),
          r.household ? h('span', { class: 'hh-icon', title: 'Delat som hushåll', 'aria-label': 'Delat som hushåll' }, icon('household')) : null,
          h('span', { class: 'cust-city' }, r.city || '')),
        h('td', { class: 'col-contact' }, cr
          ? h('span', { class: 'contact-pill' }, `${CHANNEL[cr.channel] || cr.channel} · ${(BEST_TIME[cr.bestTime] || '').toLowerCase()}`, h('span', { class: 'contact-topics' }, cr.topics.map((t) => TOPIC[t] || t).join(', ')))
          : h('span', { class: 'muted' }, '–')),
        h('td', { class: 'col-shared' }, h('time', { datetime: r.sharedAt, title: fmt.dateTime(r.sharedAt) }, relativeHours(r.hoursSinceShared))),
        h('td', { class: 'num mono' }, r.mortgageTotal != null ? fmt.kr(r.mortgageTotal) : '–'),
        h('td', { class: 'num mono' }, r.ltv != null ? fmt.ltvPct(r.ltv) : '–'),
        h('td', { class: 'num mono' }, r.averageRate != null ? fmt.rate(r.averageRate) : '–'),
        h('td', { class: 'num mono' }, r.nextConditionChange ? fmt.isoDay(r.nextConditionChange) : '–'),
        h('td', { class: 'num mono' }, r.householdIncome != null ? fmt.kr(r.householdIncome) : '–'),
        h('td', null, h('span', { class: `bstatus bstatus-${r.status}` }, STATUS[r.status]), r.deletionConfirmed ? h('span', { class: 'tiny muted', style: { display: 'block' } }, 'Radering bekräftad') : null),
        h('td', { class: 'col-assignee' }, r.assignee ? r.assignee.name : h('span', { class: 'muted' }, 'Ingen')));
    }));
    mount(tableEl, h('table', { class: 'inbox-table' }, h('caption', { class: 'sr-only' }, `${TABS.find(([id]) => id === state.tab)[1]}: ${items.length} pass`), head, body),
      null);
  }

  await load();
}
