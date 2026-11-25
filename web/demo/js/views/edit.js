// 3.3 Redigera uppgifter. Tier 1 är ett stegvis flöde; tier 2 och 3 är fristående sektioner.
import { h, mount } from '../dom.js';
import { icon } from '../icons.js';
import api from '../api/index.js';
import * as fmt from '../format.js';
import * as router from '../router.js';
import { TIERS, TIER1_STEPS, sectionById, sectionsInTier, tierById } from '../sections.js';
import { valuesOf, sectionStatus, ltv, sumMortgage } from '../derive.js';
import { validateSection } from '../validate.js';
import { sectionForm, normalizeDraft } from '../components/sectionForm.js';
import { verifyPanel, docFields, VERIFY_PITCH } from '../components/verifyPanel.js';
import { stepper } from '../components/stepper.js';
import { statusPill } from '../components/sectionCard.js';
import { fieldRow } from '../components/fieldRow.js';
import { toast } from '../components/toast.js';
import { skeleton, errorPanel, pageHead, busy } from '../ui.js';

const clone = (x) => (x === undefined ? undefined : structuredClone(x));

/** Normaliserat innehåll för en sektion – används för att jämföra om något ändrats. */
function payload(section, draft) {
  const out = {};
  for (const f of section.fields) {
    if (f.type === 'assets') {
      // Posterna sparas direkt via dialogen. Bara ett nej-svar utan poster sparas med formuläret.
      if (f.gate) out[`${f.key}#gate`] = draft[`${f.key}#gate`] === 'nej' && !(draft[f.key] || []).length ? 'nej' : null;
      continue;
    }
    let v = draft[f.key];
    if (f.showIf && !f.showIf(draft)) v = null;
    if (f.type === 'list' && Array.isArray(v)) v = v.map((it) => Object.fromEntries(f.columns.map((c) => [c.key, it[c.key] ?? c.default ?? null])));
    if (typeof v === 'string') v = v.trim();
    if (v === '' || v === undefined || (typeof v === 'number' && Number.isNaN(v))) v = null;
    if (Array.isArray(v) && !v.length && !(f.type === 'list' && f.gate)) v = null;
    out[f.key] = v;
  }
  return JSON.stringify(out);
}

/** Det formuläret skickar: tillgångsposter tas bort (de sparas direkt via dialogen), ja/nej-svaret följer med. */
function formValues(section, draft) {
  const out = { ...draft };
  for (const f of section.fields) {
    if (f.type !== 'assets') continue;
    delete out[f.key];
    if (f.gate && out[`${f.key}#gate`] === 'ja' && (draft[f.key] || []).length) delete out[`${f.key}#gate`];
  }
  return out;
}

function draftFrom(section, tierData) {
  const d = {};
  for (const f of section.fields) if (tierData?.[f.key]) d[f.key] = clone(tierData[f.key].value);
  return normalizeDraft(section, d);
}

function attestBox() {
  const id = 'attest';
  const err = h('p', { class: 'err', id: 'attest-err', 'aria-live': 'polite' });
  const input = h('input', { type: 'checkbox', id, 'aria-describedby': 'attest-err' });
  input.addEventListener('change', () => { if (input.checked) err.textContent = ''; });
  return {
    el: h('div', { class: 'stack', style: { marginTop: '0' } },
      h('label', { class: 'check', for: id }, input, h('span', null, h('b', null, 'Jag intygar att uppgifterna stämmer'), h('br'), h('span', { class: 'small muted' }, 'Bankerna utgår från det du har fyllt i. Felaktiga uppgifter kan göra att ett erbjudande ändras senare.'))),
      err),
    checked: () => input.checked,
    fail() { err.textContent = 'Kryssa i rutan för att intyga att uppgifterna stämmer.'; input.focus(); },
  };
}

function ltvBox(parts, homeValue) {
  const v = ltv(parts, homeValue);
  const total = sumMortgage(parts);
  return h('div', { class: 'ltv-box', 'aria-live': 'polite' },
    h('div', null,
      h('div', { class: 'row', style: { gap: '8px' } }, h('b', null, 'Belåningsgrad'), h('span', { class: 'badge badge-derived' }, 'Uträknat')),
      h('p', { class: 'muted' }, v != null
        ? `Hur stor del av bostaden som är belånad: ${fmt.kr(total)} av ${fmt.kr(homeValue)}.`
        : 'Hur stor del av bostaden som är belånad. Räknas ut när du har fyllt i bolån och bostadens värde.')),
    h('span', { class: 'v' }, v != null ? fmt.ltvPct(v) : '–'));
}

function activeShareNotice() {
  return h('div', { class: 'alert alert-info' }, icon('info'),
    h('p', null, 'Banker du delat med ser de nya uppgifterna nästa gång du delar. Inget skickas automatiskt.'));
}

// ---------- Översikt (#/redigera) ----------
function overview(container, data) {
  const t1vals = valuesOf(data.passport.tier1);
  const t1stats = TIER1_STEPS.map((s) => ({ s, st: sectionStatus(s, t1vals) }));
  const done = t1stats.filter((x) => x.st.state === 'ok').length;
  const anyT1 = Object.keys(data.passport.tier1).length > 0;

  const tierBlock = (tid) => {
    const t = tierById(tid);
    const vals = valuesOf(data.passport[tid]);
    return h('section', { class: 'tier', 'aria-labelledby': `ov-${tid}` },
      h('p', { class: 'eyebrow' }, t.kicker),
      h('h2', { id: `ov-${tid}`, class: 'h-section' }, t.title),
      h('div', { class: 'card', style: { padding: '6px 18px' } },
        h('ul', { class: 'log' }, sectionsInTier(tid).map((s) => {
          const st = sectionStatus(s, vals);
          return h('li', { style: { gridTemplateColumns: '1fr auto', alignItems: 'center' } },
            h('div', null, h('b', null, s.title), s.intro ? h('div', { class: 'small muted' }, s.intro) : null),
            h('div', { class: 'row', style: { gap: '12px', justifyContent: 'flex-end' } }, statusPill(st),
              h('a', { class: 'link-arrow', href: `#/redigera/${s.id}`, 'aria-label': `${st.state === 'optional' ? 'Fyll i' : 'Redigera'}: ${s.title}` }, st.state === 'optional' ? 'Fyll i' : 'Redigera')));
        }))));
  };

  mount(container,
    pageHead('Mina uppgifter', 'Redigera uppgifter', 'Fyll i grunduppgifterna först. Resten är valfritt.'),
    h('section', { class: 'card card-hero', 'aria-labelledby': 'ov-tier1' },
      h('p', { class: 'eyebrow' }, 'Krävs för ett indikativt erbjudande'),
      h('h2', { id: 'ov-tier1', class: 'h-section' }, 'Grunduppgifter'),
      h('p', null, `${done} av ${TIER1_STEPS.length} steg ifyllda. Tar ca 3–4 minuter. Investeringar är frivilligt.`),
      h('ul', { class: 'chips', style: { listStyle: 'none', padding: 0, margin: '0 0 16px' } }, t1stats.map(({ s, st }) =>
        h('li', null, h('a', { class: 'fchip', href: `#/redigera/${s.id}`, style: { textDecoration: 'none', color: 'var(--ink)' } }, s.title, statusPill(st))))),
      h('a', { class: 'btn btn-primary', href: '#/redigera/tier1' }, anyT1 ? 'Gå igenom grunduppgifterna' : 'Fyll i grunduppgifterna')),
    h('p', { class: 'lead', style: { marginTop: '32px' } }, 'Mer uppgifter ger bankerna bättre underlag för ett erbjudande.'),
    tierBlock('tier2'),
    tierBlock('tier3'));
}

// ---------- Stegflöde för tier 1 ----------
function wizard(container, ctx, data, startId) {
  const docs = data.documents;
  const drafts = {};
  const initial = {};
  for (const s of TIER1_STEPS) drafts[s.id] = draftFrom(s, data.passport.tier1);
  for (const s of TIER1_STEPS) initial[s.id] = payload(s, drafts[s.id]);
  const visited = new Set();

  const steps = [...TIER1_STEPS.map((s) => ({ id: s.id, label: s.step })), { id: 'verifiera', label: 'Verifiera' }, { id: 'granska', label: 'Granska' }];
  const tier1Docs = () => docs.some((d) => d.fieldPath.startsWith('tier1.'));
  let idx;
  if (startId === 'tier1') {
    const firstMissing = TIER1_STEPS.findIndex((s) => Object.keys(validateSection(s, drafts[s.id])).length);
    idx = firstMissing === -1 ? steps.length - 1 : firstMissing;
  } else idx = Math.max(0, steps.findIndex((s) => s.id === startId));

  const isDirty = () => TIER1_STEPS.some((s) => payload(s, drafts[s.id]) !== initial[s.id]);
  router.setLeaveGuard(isDirty);

  const noticeSlot = h('div');
  const updateNotice = () => mount(noticeSlot, data.hasActiveShares && isDirty() ? activeShareNotice() : null);
  const stepperSlot = h('div');
  const body = h('div');
  const liveLtv = () => ltvBox(drafts.bolan['mortgage.parts'], drafts.bostad['home.value']);

  const stepState = () => steps.map((s, i) => {
    if (s.id === 'granska') return { ...s, done: false, error: false };
    if (s.id === 'verifiera') return { ...s, done: tier1Docs(), error: false };
    const errs = validateSection(sectionById(s.id), drafts[s.id]);
    const ok = !Object.keys(errs).length;
    return { ...s, done: ok, error: !ok && visited.has(s.id) && i !== idx };
  });

  function renderStepper() {
    mount(stepperSlot, stepper(stepState(), idx, (i) => { visited.add(steps[idx].id); go(i); }));
  }

  function go(i) {
    idx = i;
    render();
    const head = body.querySelector('h2');
    if (head) { head.tabIndex = -1; head.focus({ preventScroll: false }); }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function render() {
    renderStepper();
    updateNotice();
    const step = steps[idx];
    if (step.id === 'granska') { renderReview(); return; }
    if (step.id === 'verifiera') { renderVerify(); return; }
    const section = sectionById(step.id);
    let form;
    const showLtv = section.id === 'bolan' || section.id === 'bostad';
    form = sectionForm(section, {
      draft: drafts[section.id], docs, idPrefix: `w-${section.id}`, uploads: 'none',
      onChange: () => { updateNotice(); },
      extra: showLtv ? () => liveLtv() : null,
    });
    const next = h('button', { type: 'button', class: 'btn btn-primary', onclick: () => {
      const errs = form.validate(true);
      visited.add(section.id);
      if (Object.keys(errs).length) { renderStepper(); return; }
      go(idx + 1);
    } }, steps[idx + 1].id === 'verifiera' ? 'Nästa: Verifiera' : 'Nästa →');
    const back = idx > 0 ? h('button', { type: 'button', class: 'btn btn-ghost', onclick: () => { visited.add(section.id); go(idx - 1); } }, '← Tillbaka') : h('a', { class: 'btn btn-ghost', href: '#/pass' }, 'Avbryt');
    mount(body, h('section', { class: 'card', 'aria-labelledby': `step-${section.id}` },
      h('p', { class: 'eyebrow' }, `Steg ${idx + 1} av ${steps.length}`),
      h('h2', { id: `step-${section.id}`, class: 'h-section' }, section.title),
      section.intro ? h('p', null, section.intro) : null,
      form.el,
      h('hr', { class: 'sep' }),
      h('div', { class: 'row-between' }, back,
        h('div', { class: 'row' },
          isDirty() ? h('button', { type: 'button', class: 'link-btn small', onclick: () => go(steps.length - 1) }, 'Gå till granska och spara') : null,
          next))));
  }

  function renderVerify() {
    const groups = TIER1_STEPS.map((s) => ({ section: s, fields: docFields(s, drafts[s.id]) }));
    mount(body, h('section', { class: 'card', 'aria-labelledby': 'step-verifiera' },
      h('p', { class: 'eyebrow' }, `Steg ${idx + 1} av ${steps.length} · valfritt`),
      h('h2', { id: 'step-verifiera', class: 'h-section' }, 'Verifiera uppgifterna'),
      h('p', null, VERIFY_PITCH),
      h('p', { class: 'small muted' }, 'Ladda upp det du har nära till hands. Du kan hoppa över steget och lägga till underlag senare under Mina uppgifter.'),
      verifyPanel({ groups, docs, onChanged: () => renderStepper() }),
      h('hr', { class: 'sep' }),
      h('div', { class: 'row-between' },
        h('button', { type: 'button', class: 'btn btn-ghost', onclick: () => go(idx - 1) }, '← Tillbaka'),
        h('button', { type: 'button', class: 'btn btn-primary', onclick: () => go(idx + 1) }, tier1Docs() ? 'Nästa: Granska' : 'Hoppa över och granska'))));
  }

  function renderReview() {
    const attest = attestBox();
    const errBox = h('div', { 'aria-live': 'polite' });
    const cards = TIER1_STEPS.map((s, i) => {
      const d = drafts[s.id];
      const st = sectionStatus(s, d);
      const rows = s.fields.filter((f) => !f.showIf || f.showIf(d)).map((f) => {
        const path = `${s.tier}.${f.key}`;
        const has = d[f.key] !== undefined && d[f.key] !== null && d[f.key] !== '' && !(Array.isArray(d[f.key]) && !d[f.key].length && !f.gate);
        return fieldRow({ def: f, field: has ? { value: d[f.key], source: docs.some((x) => x.fieldPath === path) ? 'document' : 'self_declared' } : undefined, docs: docs.filter((x) => x.fieldPath === path) });
      });
      return h('article', { class: 'card section-card' },
        h('div', { class: 'card-head' }, h('h3', { class: 'h4', style: { fontSize: '18px', margin: 0 } }, s.title), statusPill(st)),
        h('div', { class: 'rows' }, rows),
        s.id === 'bostad' ? liveLtv() : null,
        h('div', { class: 'actions' }, h('button', { type: 'button', class: 'link-arrow', onclick: () => go(i) }, `Ändra ${s.title.toLowerCase()}`)));
    });
    const saveBtn = h('button', { type: 'button', class: 'btn btn-primary', onclick: () => save(saveBtn, attest, errBox) }, 'Spara');
    mount(body,
      h('section', { 'aria-labelledby': 'step-granska', class: 'stack' },
        h('div', null,
          h('p', { class: 'eyebrow' }, `Steg ${steps.length} av ${steps.length}`),
          h('h2', { id: 'step-granska', class: 'h-section' }, 'Granska och spara'),
          h('p', null, 'Kolla att allt stämmer. Inget delas med någon bank när du sparar.')),
        h('div', { class: 'sections' }, cards),
        h('div', { class: 'card stack' }, errBox, attest.el,
          h('div', { class: 'row-between' },
            h('button', { type: 'button', class: 'btn btn-ghost', onclick: () => go(idx - 1) }, '← Tillbaka'),
            saveBtn))));
  }

  async function save(btn, attest, errBox) {
    const bad = TIER1_STEPS.filter((s) => Object.keys(validateSection(s, drafts[s.id])).length);
    if (bad.length) {
      bad.forEach((s) => visited.add(s.id));
      renderStepper();
      mount(errBox, h('div', { class: 'alert alert-warn', role: 'alert' }, icon('warn'),
        h('div', null, h('p', null, h('b', null, 'Några uppgifter behöver kompletteras:')),
          h('ul', { style: { margin: '6px 0 0', paddingLeft: '18px' } }, bad.map((s) => h('li', null,
            h('button', { type: 'button', class: 'link-btn', onclick: () => go(TIER1_STEPS.indexOf(s)) }, s.title)))))));
      return;
    }
    if (!attest.checked()) { attest.fail(); return; }
    const changed = TIER1_STEPS.filter((s) => payload(s, drafts[s.id]) !== initial[s.id]);
    try {
      await busy(btn, async () => {
        for (const s of changed) await api.passport.update(s.id, formValues(s, drafts[s.id]), { attested: true });
      }, 'Sparar…');
    } catch (e) {
      mount(errBox, h('div', { class: 'alert alert-danger' }, icon('warn'), h('p', null, e.message)));
      return;
    }
    for (const s of TIER1_STEPS) initial[s.id] = payload(s, drafts[s.id]);
    router.clearLeaveGuard();
    toast(changed.length ? 'Sparat' : 'Inga ändringar att spara');
    ctx.navigate('/pass');
  }

  mount(container,
    pageHead('Krävs för ett indikativt erbjudande', 'Grunduppgifter', null),
    stepperSlot, noticeSlot, body);
  render();
}

// ---------- Fristående sektion (tier 2 och 3) ----------
function single(container, ctx, data, section) {
  const docs = data.documents;
  const draft = draftFrom(section, data.passport[section.tier]);
  let initial = payload(section, draft);
  const isDirty = () => payload(section, draft) !== initial;
  router.setLeaveGuard(isDirty);
  const noticeSlot = h('div');
  const updateNotice = () => mount(noticeSlot, data.hasActiveShares && isDirty() ? activeShareNotice() : null);
  const form = sectionForm(section, { draft, docs, idPrefix: `s-${section.id}`, onChange: updateNotice, uploads: 'group' });
  initial = payload(section, draft); // efter normalisering av listor
  const attest = attestBox();
  const errBox = h('div', { 'aria-live': 'polite' });
  const saveBtn = h('button', { type: 'button', class: 'btn btn-primary', onclick: async () => {
    const errs = form.validate(true);
    if (Object.keys(errs).length) return;
    if (!attest.checked()) { attest.fail(); return; }
    try {
      await busy(saveBtn, () => api.passport.update(section.id, formValues(section, draft), { attested: true }), 'Sparar…');
    } catch (e) {
      mount(errBox, h('div', { class: 'alert alert-danger' }, icon('warn'), h('p', null, e.message)));
      return;
    }
    initial = payload(section, draft);
    router.clearLeaveGuard();
    toast('Sparat');
    ctx.navigate('/pass');
  } }, 'Spara');
  const tier = tierById(section.tier);
  const onlyAssets = section.fields.every((f) => f.type === 'assets');

  mount(container,
    pageHead(`${tier.title} · valfritt`, section.title, 'Mer uppgifter ger bankerna bättre underlag för ett erbjudande.'),
    h('div', { class: 'stack' }, noticeSlot,
      h('section', { class: 'card' },
        section.intro ? h('p', null, section.intro) : null,
        form.el,
        h('hr', { class: 'sep' }),
        onlyAssets
          ? h('div', { class: 'row-between' }, h('a', { class: 'link-arrow', href: '#/redigera' }, 'Alla uppgifter'), h('a', { class: 'btn btn-primary', href: '#/pass' }, 'Klar'))
          : h('div', { class: 'stack' }, errBox, attest.el,
            h('div', { class: 'row-between' }, h('a', { class: 'btn btn-ghost', href: '#/redigera' }, 'Avbryt'), saveBtn)))));
}

export default async function editView(container, ctx) {
  mount(container, skeleton());
  let data;
  try {
    data = await api.passport.get();
  } catch (e) {
    if (ctx.isCurrent()) mount(container, errorPanel(e, () => editView(container, ctx)));
    return;
  }
  if (!ctx.isCurrent()) return;
  const id = ctx.params.sektion;
  if (!id) return overview(container, data);
  if (id === 'tier1') return wizard(container, ctx, data, 'tier1');
  const section = sectionById(id);
  if (!section) { ctx.navigate('/redigera', { replace: true }); return; }
  if (section.tier === 'tier1') return wizard(container, ctx, data, section.id);
  return single(container, ctx, data, section);
}

export { TIERS };
