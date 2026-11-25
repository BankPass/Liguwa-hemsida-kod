// Listredigerare för lånedelar, skulder och andra listor: "+ Lägg till" och "Ta bort".
import { h, mount } from '../dom.js';
import { control } from './formFields.js';

const blankItem = (def) => {
  const item = {};
  for (const c of def.columns) item[c.key] = c.default ?? (c.type === 'chips' ? [] : null);
  return item;
};

/**
 * listEditor(def, { getItems, setItems, idPrefix, registerControl, onChange, onStructure })
 * registerControl(errorKey, ctrl) kopplar fältets felruta till formulärets validering.
 */
export function listEditor(def, { getItems, setItems, idPrefix, registerControl, onChange, onTouched }) {
  const wrap = h('div', { class: 'list-editor' });
  const itemsEl = h('div');
  const addBtn = h('button', { type: 'button', class: 'btn btn-ghost', onclick: () => {
    const items = getItems() || [];
    items.push(blankItem(def));
    setItems(items);
    render();
    onChange();
    const last = itemsEl.lastElementChild;
    last?.querySelector('input, select')?.focus();
  } }, def.addLabel);

  function render() {
    const items = getItems() || [];
    const nodes = items.map((item, i) => {
      const title = `${def.itemLabel} ${i + 1}`;
      const fields = def.columns.filter((c) => !c.showIf || c.showIf(item)).map((c) => {
        const errKey = `${def.key}.${i}.${c.key}`;
        const ctrl = control(c, {
          id: `${idPrefix}-${i}-${c.key}`,
          value: item[c.key],
          onChange: (v, meta) => {
            item[c.key] = v;
            onChange();
            if (meta?.structural && def.columns.some((x) => x.showIf)) { render(); refocus(`${idPrefix}-${i}-${c.key}`); }
          },
          onBlur: () => onTouched(errKey),
        });
        registerControl(errKey, ctrl);
        const wide = c.type === 'radio' || c.type === 'chips';
        return wide ? h('div', { class: 'span-2' }, ctrl.el) : ctrl.el;
      });
      return h('div', { class: 'list-item', role: 'group', 'aria-label': title },
        h('div', { class: 'list-item-head' },
          h('h4', null, title),
          h('button', { type: 'button', class: 'btn btn-ghost btn-sm', 'aria-label': `Ta bort ${title.toLowerCase()}`, onclick: () => {
            const list = getItems();
            list.splice(i, 1);
            setItems(list);
            render();
            onChange();
            addBtn.focus();
          } }, 'Ta bort')),
        h('div', { class: 'form-grid cols-2' }, fields));
    });
    mount(itemsEl, nodes.length ? nodes : h('div', { class: 'list-empty' }, `Inga ${def.label.toLowerCase()} tillagda ännu.`));
  }

  function refocus(id) {
    const el = document.getElementById(id);
    if (el) el.focus();
  }

  render();
  wrap.append(itemsEl, h('div', { style: { marginTop: '12px' } }, addBtn));
  return { el: wrap, render };
}

export const loanPartsEditor = listEditor;
