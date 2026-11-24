// Lägg till-mönstret för tillgångar: dialog i två steg (typ → tre fält), som ett kort i en mobilplånbok.
// Används för investeringar, sparkonton, pension och övriga tillgångar. Allt sparas via api.passport.update.
import { h, mount, nextId } from '../dom.js';
import { icon } from '../icons.js';
import api from '../api/index.js';
import { control } from './formFields.js';
import { fileUpload } from './fileUpload.js';
import { openModal, confirmDialog } from './modal.js';
import { toast } from './toast.js';
import { validateValue } from '../validate.js';
import { kindOf, labelsFor, detailsFor, itemPhrase } from '../assets.js';
import { sectionById } from '../sections.js';
import { busy } from '../ui.js';

// Intygandet är förkryssat om kunden redan har kryssat i det under sessionen.
let attestedBy = null;
const attestedThisSession = () => !!attestedBy && attestedBy === api.auth.current()?.userId;

const todayIso = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const ID_PREFIX = { investments: 'inv', 'savings.liquid': 'sav', 'pension.occupational': 'pen', otherAssets: 'oth' };
const newId = (key) => `${ID_PREFIX[key] || 'ast'}_${Math.random().toString(36).slice(2, 6)}${Date.now().toString(36).slice(-3)}`;

const NAME_REQUIRED = {
  'Var har du det?': 'Skriv var du har det, t.ex. Avanza. Det går bra att skriva något som inte finns i listan.',
  'Vem förvaltar den?': 'Skriv vem som förvaltar pensionen.',
  'Vad är det?': 'Skriv vad det är.',
};

const VALUE_MAX = 1_000_000_000;

/** Grammatik för toasts: "ISK hos Avanza tillagd", "Sparkonto hos SEB tillagt". */
const added = (cfg, item, verb) => {
  const neuter = kindOf(cfg, item.kind).neuter;
  const forms = { add: neuter ? 'tillagt' : 'tillagd', upd: neuter ? 'uppdaterat' : 'uppdaterad', del: neuter ? 'borttaget' : 'borttagen', undo: neuter ? 'tillbaka' : 'tillbaka' };
  return `${itemPhrase(cfg, item)} ${forms[verb]}`;
};

// ---------- Förslagslista (ARIA combobox + listbox) ----------
function combobox({ id, label, help, placeholder, value, options, onChange, onBlur, onEnter }) {
  const listId = `${id}-list`;
  const hintId = `${id}-hint`;
  const errId = `${id}-err`;
  const statusId = `${id}-status`;
  const err = h('p', { class: 'err', id: errId, 'aria-live': 'polite' });
  const status = h('span', { class: 'sr-only', id: statusId, 'aria-live': 'polite' });
  const input = h('input', {
    id, class: 'input', type: 'text', role: 'combobox', autocomplete: 'off', autocapitalize: 'words', spellcheck: 'false',
    'aria-autocomplete': 'list', 'aria-expanded': 'false', 'aria-controls': listId, 'aria-required': 'true',
    'aria-describedby': `${hintId} ${errId}`, placeholder, maxlength: 60,
  });
  input.value = value || '';
  const list = h('ul', { id: listId, role: 'listbox', class: 'combo-list', 'aria-label': `Förslag: ${label}`, hidden: true });
  let filtered = [];
  let active = -1;

  const filter = (q) => {
    const s = q.trim().toLocaleLowerCase('sv');
    if (!s) return [...options];
    const starts = options.filter((o) => o.toLocaleLowerCase('sv').startsWith(s));
    const contains = options.filter((o) => !o.toLocaleLowerCase('sv').startsWith(s) && o.toLocaleLowerCase('sv').includes(s));
    return [...starts, ...contains];
  };
  const isOpen = () => !list.hidden;

  function render() {
    const q = input.value.trim().toLocaleLowerCase('sv');
    mount(list, filtered.map((o, i) => {
      const li = h('li', { id: `${listId}-${i}`, role: 'option', class: 'combo-opt', 'aria-selected': i === active ? 'true' : 'false' });
      const at = q ? o.toLocaleLowerCase('sv').indexOf(q) : -1;
      if (at >= 0) li.append(o.slice(0, at), h('mark', null, o.slice(at, at + q.length)), o.slice(at + q.length));
      else li.append(o);
      li.addEventListener('mousedown', (e) => { e.preventDefault(); choose(o); });
      return li;
    }));
    if (active >= 0) {
      input.setAttribute('aria-activedescendant', `${listId}-${active}`);
      list.children[active]?.scrollIntoView({ block: 'nearest' });
    } else input.removeAttribute('aria-activedescendant');
  }
  function open() {
    filtered = filter(input.value);
    // Ingen lista om det man skrivit redan är exakt ett förslag.
    if (!filtered.length || (filtered.length === 1 && filtered[0].toLocaleLowerCase('sv') === input.value.trim().toLocaleLowerCase('sv'))) { close(); return; }
    active = Math.min(active, filtered.length - 1);
    list.hidden = false;
    input.setAttribute('aria-expanded', 'true');
    render();
    status.textContent = `${filtered.length} förslag. Använd pil upp och ner för att välja, eller fortsätt skriva.`;
  }
  function close() {
    list.hidden = true;
    input.setAttribute('aria-expanded', 'false');
    input.removeAttribute('aria-activedescendant');
    active = -1;
  }
  function choose(o) {
    input.value = o;
    onChange(o);
    close();
    status.textContent = `${o} vald.`;
  }

  input.addEventListener('input', () => { active = -1; onChange(input.value); open(); });
  input.addEventListener('click', () => { if (!isOpen()) open(); });
  input.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (!isOpen()) { open(); active = 0; render(); return; }
      active = Math.min(active + 1, filtered.length - 1); render();
    } else if (e.key === 'ArrowUp') {
      if (!isOpen()) return;
      e.preventDefault();
      active = Math.max(active - 1, 0); render();
    } else if (e.key === 'Enter') {
      if (isOpen() && active >= 0) { e.preventDefault(); choose(filtered[active]); return; }
      close();
      if (onEnter) { e.preventDefault(); onEnter(); }
    } else if (e.key === 'Escape') {
      if (isOpen()) { e.preventDefault(); close(); }
    } else if (e.key === 'Tab') {
      close();
    }
  });
  input.addEventListener('blur', () => { setTimeout(close, 120); onBlur(); });

  const el = h('div', { class: 'field combo' },
    h('label', { for: id }, label, h('span', { class: 'req', 'aria-hidden': 'true' }, ' *')),
    h('p', { class: 'hint', id: hintId }, help),
    h('div', { class: 'combo-wrap' }, input, list),
    status, err);
  return {
    el,
    setError(msg) { err.textContent = msg || ''; input.setAttribute('aria-invalid', msg ? 'true' : 'false'); },
    focus: () => input.focus(),
  };
}

// ---------- Dialogen ----------

/**
 * openAssetDialog({ sectionId, fieldKey, getItems, docs, item, kind, onChange })
 *  item: befintlig post → öppnas direkt i steg 2 (ändra).
 *  kind: förvald typ → öppnas direkt i steg 2 (snabbval).
 *  onChange(): anropas efter varje sparad ändring (spara, ta bort, ångra, dokument).
 */
export function assetDialog({ sectionId, fieldKey, getItems, docs = [], item = null, kind = null, onChange = () => {} }) {
  const section = sectionById(sectionId);
  const def = section.fields.find((f) => f.key === fieldKey);
  const cfg = def.asset;
  const editing = !!item;
  const nameKey = cfg.nameKey;

  const blank = (k) => {
    const d = { id: newId(fieldKey), kind: k, [nameKey]: '', value: null, valueDate: todayIso(), documentId: null };
    for (const x of cfg.details) d[x.key] = x.default ?? (x.type === 'chips' ? [] : null);
    return d;
  };
  let draft = editing ? structuredClone(item) : blank(kind);
  if (editing) for (const x of cfg.details) if (draft[x.key] === undefined) draft[x.key] = x.default ?? (x.type === 'chips' ? [] : null);
  let initial = JSON.stringify(draft);
  let step = editing || kind ? 2 : 1;
  let detailsOpen = false;
  let touched = new Set();
  let showAll = false;
  let uploadedHere = [];
  let saving = false;
  let anyPersisted = false;

  const titleId = nextId('ad-title');
  const stepEl = h('p', { class: 'eyebrow ad-step' });
  const titleEl = h('h2', { id: titleId, class: 'ad-title' });
  const head = h('div', { class: 'ad-head' }, h('div', { class: 'sheet-grip', 'aria-hidden': 'true' }), stepEl, titleEl);
  const viewport = h('div', { class: 'ad-body' });
  const footer = h('div', { class: 'ad-foot' });

  let controls = new Map();

  const modal = openModal({
    title: null, labelledBy: titleId, className: 'asset-dialog', body: [head, viewport], footer,
    onRequestClose: async () => {
      if (saving) return false;
      const dirty = step === 2 && JSON.stringify(draft) !== initial && (String(draft[nameKey] || '').trim() || draft.value != null);
      if (dirty) {
        const ok = await confirmDialog({ title: 'Stäng utan att spara?', message: 'Det du har skrivit sparas inte.', confirmLabel: 'Stäng utan att spara', cancelLabel: 'Fortsätt fylla i' });
        if (!ok) return false;
      }
      await cleanupUnsaved();
      return true;
    },
  });
  modal.result.then(() => { if (anyPersisted) onChange(); });

  /** Dokument som laddats upp till en post som aldrig sparades tas bort igen. */
  async function cleanupUnsaved() {
    if (editing || !uploadedHere.length) return;
    const saved = (getItems() || []).some((x) => x.id === draft.id);
    if (saved) return;
    for (const id of uploadedHere) {
      try { await api.documents.remove(id); } catch { /* ignoreras */ }
      const i = docs.findIndex((d) => d.id === id);
      if (i >= 0) docs.splice(i, 1);
    }
    uploadedHere = [];
  }

  // ---------- Validering ----------
  const L = () => labelsFor(cfg, draft.kind);
  const nameDef = () => ({ type: 'text', label: L().nameLabel, required: true, maxLength: 60, requiredMsg: NAME_REQUIRED[L().nameLabel] || `Fyll i ${L().nameLabel.toLowerCase()}.` });
  const valueDef = () => ({ type: 'money', label: L().valueLabel, required: true, min: 0, max: VALUE_MAX, requiredMsg: `Fyll i ${L().valueLabel.toLowerCase()}. Ungefär räcker.` });

  function errors() {
    const e = {};
    const n = validateValue(nameDef(), draft[nameKey]); if (n) e.name = n;
    const v = validateValue(valueDef(), draft.value); if (v) e.value = v;
    for (const d of detailsFor(cfg, draft)) {
      const m = validateValue(d, draft[d.key]);
      if (m) e[d.key] = m;
    }
    return e;
  }
  function refreshErrors() {
    const e = errors();
    for (const [k, c] of controls) c.setError(showAll || touched.has(k) ? e[k] : '');
    return e;
  }
  const touch = (k) => { touched.add(k); refreshErrors(); };

  // ---------- Steg ----------
  function go(n, dir = 'fwd') {
    step = n;
    render(dir);
  }

  function render(dir = null) {
    controls = new Map();
    const inner = step === 1 ? renderStep1() : renderStep2();
    const wrap = h('div', { class: `ad-pane${dir ? ` slide-${dir}` : ''}` }, inner);
    mount(viewport, wrap);
    viewport.scrollTop = 0;
    renderFooter();
    // Fokus
    requestAnimationFrame(() => {
      if (step === 1) (viewport.querySelector('.kind-tile[tabindex="0"]') || viewport.querySelector('.kind-tile'))?.focus();
      else if (!editing) controls.get('name')?.focus();
      else titleEl.focus();
    });
  }

  function renderStep1() {
    stepEl.textContent = editing ? 'Ändra typ' : 'Steg 1 av 2';
    titleEl.textContent = 'Vad vill du lägga till?';
    const tiles = cfg.kinds.map((k) => {
      const selected = draft.kind === k.v;
      const b = h('button', {
        type: 'button', class: `kind-tile${selected ? ' is-selected' : ''}`, tabindex: '-1',
        'aria-current': selected ? 'true' : null,
        onclick: () => { draft.kind = k.v; go(2, 'fwd'); },
      }, h('span', { class: 'kind-ic' }, icon(k.icon)), h('b', null, k.l), h('span', { class: 'kind-desc' }, k.desc));
      return b;
    });
    const first = tiles.find((t) => t.classList.contains('is-selected')) || tiles[0];
    first.tabIndex = 0;
    const grid = h('div', { class: 'kind-grid', role: 'group', 'aria-labelledby': titleId }, tiles);
    grid.addEventListener('keydown', (e) => {
      const i = tiles.indexOf(document.activeElement);
      if (i < 0) return;
      const cols = getComputedStyle(grid).gridTemplateColumns.split(' ').filter(Boolean).length || 1;
      const map = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: cols, ArrowUp: -cols, Home: -i, End: tiles.length - 1 - i };
      if (!(e.key in map)) return;
      e.preventDefault();
      const j = Math.max(0, Math.min(tiles.length - 1, i + map[e.key]));
      tiles.forEach((t, x) => { t.tabIndex = x === j ? 0 : -1; });
      tiles[j].focus();
    });
    return [h('p', { class: 'small ad-lead' }, 'Välj typ. Sedan behövs bara två uppgifter.'), grid];
  }

  function renderStep2() {
    const k = kindOf(cfg, draft.kind);
    const lb = L();
    stepEl.textContent = editing ? `Ändra ${cfg.noun}` : 'Steg 2 av 2';
    titleEl.textContent = editing ? itemPhrase(cfg, draft) : k.l;
    titleEl.tabIndex = -1;
    const pfx = `ad-${draft.id}`;

    const kindRow = h('div', { class: 'kind-chosen' },
      h('span', { class: 'kind-chip' }, icon(k.icon), h('span', null, k.l)),
      h('button', { type: 'button', class: 'link-btn small', 'aria-label': `Ändra typ (nu ${k.l})`, onclick: () => go(1, 'back') }, 'Ändra'));

    const name = cfg.suggestions
      ? combobox({
        id: `${pfx}-name`, label: lb.nameLabel, help: 'Välj i listan eller skriv själv.', placeholder: lb.namePlaceholder,
        value: draft[nameKey], options: cfg.suggestions,
        onChange: (v) => { draft[nameKey] = v; refreshErrors(); }, onBlur: () => touch('name'), onEnter: () => controls.get('value')?.focus(),
      })
      : control({ type: 'text', label: lb.nameLabel, required: true, maxLength: 60, placeholder: lb.namePlaceholder }, {
        id: `${pfx}-name`, value: draft[nameKey], onChange: (v) => { draft[nameKey] = v; refreshErrors(); }, onBlur: () => touch('name'),
      });
    controls.set('name', name);

    const value = control({ type: 'money', label: lb.valueLabel, required: true, help: cfg.valueHelp }, {
      id: `${pfx}-value`, value: draft.value, onChange: (v) => { draft.value = v; refreshErrors(); }, onBlur: () => touch('value'),
    });
    controls.set('value', value);
    // Enter i beloppet sparar direkt.
    value.el.querySelector('input').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); save(false); } });

    // Fler detaljer (valfritt)
    const regionId = `${pfx}-details`;
    const detailsBody = h('div', { id: regionId, class: 'ad-details', hidden: !detailsOpen });
    const filledCount = () => detailsFor(cfg, draft).filter((d) => d.key !== 'ownership' && d.key !== 'share' && draft[d.key] != null && !(Array.isArray(draft[d.key]) && !draft[d.key].length)).length
      + (draft.ownership === 'joint' ? 1 : 0) + docs.filter((d) => d.fieldPath === docPath()).length;
    const countEl = h('span', { class: 'ad-count' });
    const updateCount = () => { const n = filledCount(); countEl.textContent = n ? `${n} ifyllda` : ''; };
    const toggle = h('button', { type: 'button', class: 'ad-toggle', 'aria-expanded': String(detailsOpen), 'aria-controls': regionId, onclick: () => {
      detailsOpen = !detailsOpen;
      toggle.setAttribute('aria-expanded', String(detailsOpen));
      detailsBody.hidden = !detailsOpen;
      if (detailsOpen) detailsBody.querySelector('input, select, button')?.focus();
    } }, h('span', null, 'Lägg till fler detaljer ', h('span', { class: 'muted' }, '(valfritt)')), countEl, icon('chevron', 'ad-chev'));

    function renderDetails(keepFocusId = null) {
      for (const key of [...controls.keys()]) if (key !== 'name' && key !== 'value') controls.delete(key);
      const blocks = detailsFor(cfg, draft).map((d) => {
        const c = control(d, {
          id: `${pfx}-${d.key}`, value: draft[d.key],
          onChange: (v, meta) => {
            draft[d.key] = v;
            if (meta?.structural) { const fid = document.activeElement?.id; renderDetails(fid); }
            updateCount();
            refreshErrors();
          },
          onBlur: () => touch(d.key),
        });
        controls.set(d.key, c);
        const wide = d.type === 'chips' || d.type === 'radio' || d.type === 'yesno';
        return h('div', { class: wide ? 'span-2' : null }, c.el,
          d.link && draft[d.key] != null ? h('a', { class: 'link-arrow small', href: d.link.href, onclick: (e) => { e.preventDefault(); goTo(d.link.href); } }, d.link.label) : null);
      });
      const docEl = cfg.doc ? h('div', { class: 'span-2' }, fileUpload({
        fieldPath: docPath(), label: cfg.doc.label, docs,
        onChanged: () => {
          const mine = docs.filter((d) => d.fieldPath === docPath()).map((d) => d.id);
          uploadedHere = uploadedHere.filter((id) => mine.includes(id));
          for (const id of mine) if (!uploadedHere.includes(id)) uploadedHere.push(id);
          if (editing) anyPersisted = true;
          updateCount();
        },
      })) : null;
      mount(detailsBody, h('div', { class: 'form-grid cols-2' }, blocks, docEl));
      if (keepFocusId) document.getElementById(keepFocusId)?.focus();
      refreshErrors();
    }
    renderDetails();
    updateCount();

    return [
      kindRow,
      h('div', { class: 'stack ad-fields' }, name.el, value.el),
      h('div', { class: 'ad-more' }, toggle, detailsBody),
    ];
  }

  const docPath = () => `${section.tier}.${fieldKey}#${draft.id}`;

  async function goTo(href) {
    if ((await modal_requestClose()) === false) return;
    location.hash = href;
  }
  async function modal_requestClose() {
    const dirty = JSON.stringify(draft) !== initial;
    if (dirty) {
      const ok = await confirmDialog({ title: 'Lämna utan att spara?', message: 'Det du har skrivit här sparas inte.', confirmLabel: 'Lämna', cancelLabel: 'Stanna kvar' });
      if (!ok) return false;
    }
    await cleanupUnsaved();
    modal.close(null);
    return true;
  }

  // ---------- Footer ----------
  const attestId = nextId('ad-attest');
  const attestErr = h('p', { class: 'err', id: `${attestId}-err`, 'aria-live': 'polite' });
  const attestInput = h('input', { type: 'checkbox', id: attestId, 'aria-describedby': `${attestId}-err`, checked: attestedThisSession() });
  attestInput.addEventListener('change', () => { if (attestInput.checked) attestErr.textContent = ''; });
  const formErr = h('div', { 'aria-live': 'polite' });

  function renderFooter() {
    footer.hidden = step !== 2;
    if (step !== 2) { mount(footer); return; }
    const saveBtn = h('button', { type: 'button', class: 'btn btn-primary', onclick: () => save(false, saveBtn) }, 'Spara');
    const another = !editing ? h('button', { type: 'button', class: 'link-btn ad-another', onclick: (e) => save(true, e.currentTarget) }, 'Spara och lägg till en till', h('span', { 'aria-hidden': 'true' }, ' →')) : null;
    const del = editing ? h('button', { type: 'button', class: 'btn btn-ghost btn-sm ad-del', onclick: remove }, icon('trash'), 'Ta bort') : null;
    mount(footer,
      formErr,
      h('label', { class: 'check small', for: attestId }, attestInput, h('span', null, h('b', null, 'Jag intygar att uppgifterna stämmer'))),
      attestErr,
      h('div', { class: 'ad-actions' }, del || h('span'), h('div', { class: 'ad-right' }, another, saveBtn)));
    footer.querySelectorAll('.ad-del svg').forEach((s) => { s.style.width = '16px'; });
  }

  // ---------- Spara ----------
  async function save(addAnother, btn = footer.querySelector('.btn-primary')) {
    if (saving) return;
    showAll = true;
    const e = refreshErrors();
    const first = ['name', 'value', ...cfg.details.map((d) => d.key)].find((k) => e[k]);
    if (first) {
      if (first !== 'name' && first !== 'value' && !detailsOpen) footer.ownerDocument && viewport.querySelector('.ad-toggle')?.click();
      controls.get(first)?.focus();
      return;
    }
    if (!attestInput.checked) {
      attestErr.textContent = 'Kryssa i rutan för att intyga att uppgifterna stämmer.';
      attestInput.focus();
      return;
    }
    const out = { ...draft, [nameKey]: String(draft[nameKey] || '').trim() };
    // Värdedatum: i dag om värdet är nytt eller har ändrats.
    out.valueDate = editing && item.value === out.value ? (item.valueDate || todayIso()) : todayIso();
    const list = (getItems() || []).map((x) => ({ ...x }));
    const i = list.findIndex((x) => x.id === out.id);
    if (i >= 0) list[i] = out; else list.push(out);
    saving = true;
    mount(formErr);
    let res;
    try {
      res = await busy(btn, () => api.passport.update(sectionId, { [fieldKey]: list }, { attested: true }), 'Sparar…');
    } catch (err) {
      saving = false;
      mount(formErr, h('div', { class: 'alert alert-danger', role: 'alert' }, icon('warn'), h('p', null, err.message)));
      formErr.querySelector('svg').style.width = '20px';
      return;
    }
    saving = false;
    attestedBy = api.auth.current()?.userId || null;
    anyPersisted = true;
    setItemsCache(res.fields?.[fieldKey]?.value || []);
    toast(added(cfg, out, editing ? 'upd' : 'add'));
    if (addAnother) {
      onChange();
      anyPersisted = false;
      draft = blank(null);
      initial = JSON.stringify(draft);
      touched = new Set(); showAll = false; detailsOpen = false; uploadedHere = [];
      go(1, 'back');
      return;
    }
    modal.close(true);
  }

  // Senast sparade lista, så att "Spara och lägg till en till" bygger vidare på rätt data.
  let cache = null;
  const baseGet = getItems;
  getItems = () => cache || baseGet() || [];
  function setItemsCache(v) { cache = v; }

  // ---------- Ta bort (med ångra) ----------
  async function remove() {
    const phrase = itemPhrase(cfg, item);
    const ok = await confirmDialog({ title: `Ta bort ${phrase}?`, message: `${phrase} tas bort från ditt pass. Du kan ångra direkt efteråt.`, confirmLabel: 'Ta bort', danger: true });
    if (!ok) return;
    const before = (getItems() || []).map((x) => ({ ...x }));
    const index = before.findIndex((x) => x.id === item.id);
    const list = before.filter((x) => x.id !== item.id);
    saving = true;
    try {
      await busy(footer.querySelector('.ad-del'), () => api.passport.update(sectionId, { [fieldKey]: list }, { attested: true }), 'Tar bort…');
    } catch (err) {
      saving = false;
      mount(formErr, h('div', { class: 'alert alert-danger', role: 'alert' }, icon('warn'), h('p', null, err.message)));
      return;
    }
    saving = false;
    anyPersisted = true;
    modal.close(true);
    toast(added(cfg, item, 'del'), {
      ms: 6000,
      action: {
        label: 'Ångra',
        onClick: async () => {
          try {
            const p = await api.passport.get();
            const cur = (p.passport[section.tier][fieldKey]?.value || []).map((x) => ({ ...x }));
            if (!cur.some((x) => x.id === item.id)) cur.splice(Math.min(index, cur.length), 0, { ...item });
            await api.passport.update(sectionId, { [fieldKey]: cur }, { attested: true });
            toast(`${itemPhrase(cfg, item)} är tillbaka`);
            onChange();
          } catch (err) {
            toast(err.message || 'Det gick inte att ångra.', { type: 'error' });
          }
        },
      },
    });
  }

  render();
  return modal;
}
