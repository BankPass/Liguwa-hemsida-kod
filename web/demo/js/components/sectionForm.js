// Formulär för en sektion. Håller ett utkast (draft) och validerar live.
import { h, mount } from '../dom.js';
import { control } from './formFields.js';
import { listEditor } from './loanPartsEditor.js';
import { fileUpload } from './fileUpload.js';
import { validateSection } from '../validate.js';
import { assetEditor } from './assetCard.js';
import { verifyPanel, docFields, VERIFY_PITCH } from './verifyPanel.js';
import api from '../api/index.js';

/**
 * Normaliserar listor i ett utkast: saknade kolumner får standardvärden och en
 * obligatorisk lista (t.ex. lånedelar) börjar med en tom rad att fylla i.
 */
export function normalizeDraft(section, draft) {
  for (const f of section.fields) {
    // Tillgångar med ja/nej-fråga: tom sparad lista = svarat nej, poster = ja.
    if (f.type === 'assets' && f.gate) {
      const gk = `${f.key}#gate`;
      if (draft[gk] === undefined && Array.isArray(draft[f.key])) draft[gk] = draft[f.key].length ? 'ja' : 'nej';
      continue;
    }
    if (f.type !== 'list') continue;
    const blank = () => Object.fromEntries(f.columns.map((c) => [c.key, c.default ?? null]));
    if (Array.isArray(draft[f.key])) {
      draft[f.key] = draft[f.key].map((it) => {
        const out = { ...it };
        for (const c of f.columns) if (out[c.key] === undefined) out[c.key] = c.default ?? null;
        return out;
      });
    }
    if ((f.minItems || 0) > 0 && (!Array.isArray(draft[f.key]) || !draft[f.key].length)) draft[f.key] = [blank()];
  }
  return draft;
}

/**
 * sectionForm(section, { draft, docs, onChange, idPrefix, extra })
 * draft: { nyckel: värde } – muteras direkt.
 * extra(section, draft): valfri nod som visas sist (t.ex. live-belåningsgrad).
 * uploads: 'inline' (vid varje fält), 'group' (samlat sist, hopfällt) eller 'none' (eget steg i flödet).
 * Returnerar { el, validate(showAll) -> errors, isValid() }
 */
export function sectionForm(section, { draft, docs, onChange = () => {}, idPrefix = section.id, extra = null, uploads = 'inline' }) {
  const root = h('div', { class: 'stack-lg' });
  const extraSlot = h('div');
  let controls = new Map();
  const touched = new Set();
  let showAll = false;

  const register = (key, ctrl) => controls.set(key, ctrl);
  const touch = (key) => { touched.add(key); refreshErrors(); };

  function refreshErrors() {
    const errors = validateSection(section, draft);
    for (const [key, ctrl] of controls) {
      ctrl.setError(showAll || touched.has(key) ? errors[key] : '');
    }
    return errors;
  }

  function changed() {
    onChange();
    refreshErrors();
    if (extra) mount(extraSlot, extra(section, draft));
  }

  function render() {
    controls = new Map();
    const blocks = [];
    for (const f of section.fields) {
      if (f.showIf && !f.showIf(draft)) continue;
      const id = `${idPrefix}-${f.key.replace(/\W/g, '-')}`;
      const block = h('div', { class: 'stack' });

      if (f.type === 'assets') {
        const gk = `${f.key}#gate`;
        const hasItems = () => (draft[f.key] || []).length > 0;
        // Ja/nej-frågan visas bara när det inte finns några poster.
        if (f.gate && !hasItems()) {
          const gate = control({ type: 'radio', label: f.gate, required: false, options: [{ v: 'ja', l: 'Ja' }, { v: 'nej', l: 'Nej' }] }, {
            id: `${id}-gate`, value: draft[gk],
            onChange: (v) => {
              draft[gk] = v;
              draft[f.key] = v === 'nej' ? [] : undefined;
              rerenderKeepFocus(`${id}-gate${v === 'ja' ? '' : '-1'}`);
              changed();
            },
          });
          block.append(gate.el);
          if (draft[gk] === 'nej') block.append(h('p', { class: 'hint', style: { margin: 0 } }, 'Då är steget klart. Du kan lägga till investeringar när som helst.'));
        }
        if (!f.gate || hasItems() || draft[gk] === 'ja') {
          let had = hasItems();
          block.append(assetEditor(section, f, {
            getItems: () => draft[f.key] || [],
            setItems: (items) => { draft[f.key] = items; if (items.length) draft[gk] = 'ja'; },
            docs, api,
            // När första posten läggs till (eller sista tas bort) ändras om frågan ska visas.
            onChanged: () => { if (f.gate && had !== hasItems()) { had = hasItems(); render(); } onChange(); },
          }));
        }
        blocks.push(block);
        continue;
      }

      if (f.type === 'list') {
        const listErr = h('p', { class: 'err', id: `${id}-err`, 'aria-live': 'polite' });
        register(f.key, { setError: (m) => { listErr.textContent = m || ''; } });
        if (f.gate) {
          const gateKey = `${f.key}#gate`;
          if (draft[gateKey] === undefined && Array.isArray(draft[f.key])) draft[gateKey] = draft[f.key].length ? 'ja' : 'nej';
          const gate = control({ type: 'radio', label: f.gate, required: true, options: [{ v: 'ja', l: 'Ja' }, { v: 'nej', l: 'Nej' }] }, {
            id: `${id}-gate`, value: draft[gateKey],
            onChange: (v) => {
              draft[gateKey] = v;
              if (v === 'nej') draft[f.key] = [];
              else if (!Array.isArray(draft[f.key]) || !draft[f.key].length) draft[f.key] = [Object.fromEntries(f.columns.map((c) => [c.key, c.default ?? null]))];
              rerenderKeepFocus(`${id}-gate${v === 'ja' ? '' : '-1'}`);
              changed();
            },
            onBlur: () => touch(f.key),
          });
          block.append(gate.el);
          if (draft[gateKey] !== 'ja') { block.append(listErr); blocks.push(block); continue; }
        } else {
          block.append(h('h3', { class: 'h4', style: { fontSize: '16px', margin: 0 } }, f.label));
          if (f.note) block.append(h('p', { class: 'hint', style: { margin: 0 } }, f.note));
        }
        const le = listEditor(f, {
          getItems: () => draft[f.key] || [],
          setItems: (items) => { draft[f.key] = items; },
          idPrefix: id,
          registerControl: register,
          onChange: changed,
          onTouched: touch,
        });
        block.append(le.el, listErr);
      } else {
        const ctrl = control(f, {
          id,
          value: draft[f.key],
          onChange: (v, meta) => {
            draft[f.key] = v;
            if (meta?.structural && section.fields.some((x) => x.showIf)) rerenderKeepFocus(document.activeElement?.id);
            changed();
          },
          onBlur: () => touch(f.key),
        });
        register(f.key, ctrl);
        block.append(ctrl.el);
      }

      if (f.doc && uploads === 'inline') block.append(fileUpload({ fieldPath: `${section.tier}.${f.key}`, label: f.doc.label, docs, onChanged: onChange }));
      blocks.push(block);
    }
    let verify = null;
    const withDocs = uploads === 'group' ? docFields(section, draft) : [];
    if (withDocs.length) {
      const hasDoc = withDocs.some((f) => docs.some((d) => d.fieldPath === `${section.tier}.${f.key}`));
      verify = h('details', { class: 'fold', open: hasDoc || null },
        h('summary', null, h('span', null, 'Verifiera uppgifterna ', h('span', { class: 'opt' }, 'valfritt'))),
        h('div', { class: 'fold-body stack' },
          h('p', { class: 'small', style: { margin: 0 } }, VERIFY_PITCH),
          verifyPanel({ groups: [{ section, fields: withDocs }], docs, onChanged: onChange, showTitles: false })));
    }
    mount(root, blocks, extraSlot, verify);
    if (extra) mount(extraSlot, extra(section, draft));
    refreshErrors();
  }

  function rerenderKeepFocus(id) {
    render();
    if (id) document.getElementById(id)?.focus();
  }

  normalizeDraft(section, draft);
  render();

  return {
    el: root,
    validate(all = true) {
      showAll = all;
      const errors = refreshErrors();
      if (all) {
        const firstKey = Object.keys(errors)[0];
        if (firstKey) {
          const ctrl = controls.get(firstKey);
          if (ctrl?.focus) ctrl.focus();
        }
      }
      return errors;
    },
    isValid: () => Object.keys(validateSection(section, draft)).length === 0,
    rerender: render,
  };
}
