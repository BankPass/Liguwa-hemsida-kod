// Ett formulärfält per typ, med etikett, hjälptext och felmeddelande vid fältet.
import { h } from '../dom.js';
import { groupDigits, parseNum } from '../format.js';

const tomorrowIso = () => {
  const d = new Date(Date.now() + 86400000);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

const numToInput = (v) => (v === null || v === undefined || Number.isNaN(v) ? '' : String(v).replace('.', ','));

/** Formaterar med tusentalsavgränsare och behåller markörens position. */
function liveGroup(input) {
  const raw = input.value;
  const caret = input.selectionStart ?? raw.length;
  const digitsAfter = raw.slice(caret).replace(/\D/g, '').length;
  const formatted = groupDigits(raw);
  if (formatted === raw) return;
  input.value = formatted;
  let pos = formatted.length; let seen = 0;
  while (pos > 0 && seen < digitsAfter) { pos--; if (/\d/.test(formatted[pos])) seen++; }
  try { input.setSelectionRange(pos, pos); } catch { /* vissa typer stöder inte markör */ }
}

/**
 * control(def, { id, value, onChange(value, { structural }), onBlur(), labelOverride })
 * Returnerar { el, setError(msg) }
 */
export function control(def, { id, value, onChange, onBlur = () => {}, required = def.required }) {
  // "Valfritt." i början av hjälptexten blir en kort markering vid etiketten. Resten av texten
  // ligger bakom en i-knapp så att formuläret blir kort i mobilen. Skärmläsare får texten ändå.
  const optional = !required && /^Valfritt\.?\s*/.test(def.help || '');
  const helpText = (def.help || '').replace(/^Valfritt\.?\s*/, '') || null;
  const hintId = helpText ? `${id}-hint` : null;
  const errId = `${id}-err`;
  const err = h('p', { class: 'err', id: errId, 'aria-live': 'polite' });
  const describedBy = [hintId, errId].filter(Boolean).join(' ');
  const hint = helpText ? h('p', { class: 'hint', id: hintId, hidden: true }, helpText) : null;
  const infoBtn = helpText ? h('button', { type: 'button', class: 'info-btn', 'aria-expanded': 'false', 'aria-controls': hintId, 'aria-label': `Mer om ${def.label.toLowerCase()}` }, 'i') : null;
  if (infoBtn) infoBtn.addEventListener('click', () => {
    hint.hidden = !hint.hidden;
    infoBtn.setAttribute('aria-expanded', String(!hint.hidden));
  });
  const labelText = [def.label, optional ? h('span', { class: 'opt' }, ' valfritt') : null, required ? h('span', { class: 'req', 'aria-hidden': 'true' }, ' *') : null];
  const labelRow = (labelEl) => (infoBtn ? h('div', { class: 'label-row' }, labelEl, infoBtn) : labelEl);
  let focusables = [];

  const common = { id, 'aria-describedby': describedBy, 'aria-required': required ? 'true' : null };
  let el;

  const textual = (opts) => {
    const input = h('input', { ...common, class: `input${opts.mono ? ' input-mono' : ''}`, type: opts.type || 'text', inputmode: opts.inputmode, autocomplete: 'off', placeholder: def.placeholder || opts.placeholder || null, maxlength: def.maxLength || null, min: opts.min || null });
    input.value = opts.initial;
    input.addEventListener('input', () => { opts.onInput(input); });
    input.addEventListener('blur', () => { if (opts.onBlurFmt) opts.onBlurFmt(input); onBlur(); });
    focusables = [input];
    const inner = opts.suffix ? h('div', { class: 'input-wrap', style: `--sfx:${opts.suffix.length}ch` }, input, h('span', { class: 'suffix', 'aria-hidden': 'true' }, opts.suffix)) : input;
    return h('div', { class: 'field' }, labelRow(h('label', { for: id }, labelText)), hint, inner, err);
  };

  switch (def.type) {
    case 'money':
      el = textual({ mono: true, inputmode: 'numeric', suffix: def.suffix || 'kr', initial: value == null ? '' : groupDigits(String(value)),
        onInput: (i) => { liveGroup(i); onChange(parseNum(i.value)); } });
      break;
    case 'rate':
    case 'percent':
      el = textual({ mono: true, inputmode: 'decimal', suffix: def.suffix || '%', initial: numToInput(value), placeholder: def.type === 'rate' ? 't.ex. 3,95' : null,
        onInput: (i) => onChange(parseNum(i.value)) });
      break;
    case 'int':
      el = textual({ mono: true, inputmode: 'numeric', initial: numToInput(value), onInput: (i) => onChange(parseNum(i.value)) });
      break;
    case 'date':
      el = textual({ mono: true, type: 'date', initial: value || '', min: def.future ? tomorrowIso() : null, onInput: (i) => onChange(i.value || null) });
      focusables[0].addEventListener('change', () => onChange(focusables[0].value || null));
      break;
    case 'text':
      el = textual({ initial: value ?? '', inputmode: def.inputmode, onInput: (i) => onChange(i.value) });
      break;
    case 'select': {
      const sel = h('select', { ...common, class: 'select' },
        h('option', { value: '' }, 'Välj…'),
        def.options.map((o) => h('option', { value: o.v }, o.l)));
      sel.value = value ?? '';
      sel.addEventListener('change', () => { onChange(sel.value || null, { structural: true }); onBlur(); });
      focusables = [sel];
      el = h('div', { class: 'field' }, labelRow(h('label', { for: id }, labelText)), hint, sel, err);
      break;
    }
    case 'radio':
    case 'yesno':
    case 'chips': {
      const multi = def.type === 'chips';
      const options = def.type === 'yesno' ? [{ v: true, l: 'Ja' }, { v: false, l: 'Nej' }] : def.options;
      const legendId = `${id}-legend`;
      const inputs = options.map((o, i) => {
        const checked = multi ? (value || []).includes(o.v) : value === o.v;
        const inp = h('input', { type: multi ? 'checkbox' : 'radio', name: id, id: i === 0 ? id : `${id}-${i}`, checked });
        inp.addEventListener('change', () => {
          if (multi) {
            const cur = new Set(value || []);
            if (inp.checked) cur.add(o.v); else cur.delete(o.v);
            value = options.map((x) => x.v).filter((x) => cur.has(x));
            onChange(value, { structural: true });
          } else {
            value = o.v;
            onChange(o.v, { structural: true });
          }
          onBlur();
        });
        return h('label', { class: 'fchip' }, inp, multi ? h('span', { class: 'tick', 'aria-hidden': 'true' }) : null, o.l);
      });
      focusables = inputs.map((l) => l.querySelector('input'));
      el = h('fieldset', { class: 'field', 'aria-describedby': describedBy, role: multi ? 'group' : 'radiogroup', 'aria-labelledby': legendId, 'aria-required': required && !multi ? 'true' : null },
        h('legend', { class: 'label', id: legendId, style: { marginBottom: '6px' } }, labelText, infoBtn), hint, h('div', { class: 'chips' }, inputs), err);
      break;
    }
    default:
      el = h('div');
  }

  return {
    el,
    setError(msg) {
      err.textContent = msg || '';
      for (const f of focusables) f.setAttribute('aria-invalid', msg ? 'true' : 'false');
    },
    focus: () => focusables[0]?.focus(),
  };
}
