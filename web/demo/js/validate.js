// Validering på klarspråk. Felmeddelandena visas vid fältet.
import { kr, int } from './format.js';

export const RATE_MIN = 0;
export const RATE_MAX = 15;

export function isEmptyValue(def, v) {
  if (v === undefined || v === null || v === '') return true;
  if (typeof v === 'number' && Number.isNaN(v)) return false; // ogiltigt, inte tomt
  if (Array.isArray(v)) {
    if ((def.type === 'list' || def.type === 'assets') && def.gate) return false; // [] = "Nej" är ett svar
    return v.length === 0;
  }
  return false;
}

const todayIso = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

/** Validerar ett enskilt värde mot sin definition. Returnerar felmeddelande eller ''. */
export function validateValue(def, v, { required = def.required } = {}) {
  if (isEmptyValue(def, v)) return required ? requiredMsg(def) : '';
  switch (def.type) {
    case 'money': {
      if (Number.isNaN(v)) return 'Skriv beloppet med siffror, t.ex. 3 120 000.';
      if (v < (def.min ?? 0)) return def.min > 0 ? `Beloppet behöver vara minst ${kr(def.min)}.` : 'Beloppet kan inte vara negativt.';
      if (def.max != null && v > def.max) return `Det ser för högt ut. Max är ${kr(def.max)}.`;
      return '';
    }
    case 'rate': {
      if (Number.isNaN(v)) return 'Skriv räntan som ett tal, t.ex. 3,95.';
      if (v < RATE_MIN || v > RATE_MAX) return `Räntan ska vara mellan ${RATE_MIN} och ${RATE_MAX} %.`;
      return '';
    }
    case 'percent': {
      if (Number.isNaN(v)) return 'Skriv ett tal mellan ' + (def.min ?? 0) + ' och ' + (def.max ?? 100) + '.';
      if (v < (def.min ?? 0) || v > (def.max ?? 100)) return `Ska vara mellan ${def.min ?? 0} och ${def.max ?? 100} %.`;
      return '';
    }
    case 'int': {
      if (Number.isNaN(v) || !Number.isInteger(v)) return 'Skriv ett heltal.';
      if (v < def.min || v > def.max) return `Ska vara mellan ${int(def.min)} och ${int(def.max)}.`;
      return '';
    }
    case 'text': {
      const s = String(v).trim();
      if (!s) return required ? requiredMsg(def) : '';
      if (def.maxLength && s.length > def.maxLength) return `Max ${def.maxLength} tecken.`;
      if (def.pattern && !def.pattern.test(s)) return def.patternMsg || 'Kolla formatet.';
      return '';
    }
    case 'date': {
      if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) return 'Välj ett datum.';
      if (def.future && v <= todayIso()) return 'Datumet behöver ligga i framtiden.';
      return '';
    }
    case 'select':
    case 'radio':
      return def.options.some((o) => o.v === v) ? '' : requiredMsg(def);
    case 'chips':
      return v.every((x) => def.options.some((o) => o.v === x)) ? '' : 'Välj bland alternativen.';
    default:
      return '';
  }
}

function requiredMsg(def) {
  if (def.requiredMsg) return def.requiredMsg;
  switch (def.type) {
    case 'money': return `Fyll i ${def.label.toLowerCase()}.`;
    case 'select': case 'radio': case 'yesno': return 'Välj ett alternativ.';
    case 'date': return 'Välj ett datum.';
    case 'list': return def.gate ? 'Svara ja eller nej.' : `Lägg till minst en ${def.itemLabel.toLowerCase()}.`;
    default: return `Fyll i ${def.label.toLowerCase()}.`;
  }
}

/**
 * Validerar en sektion. `draft` är { fältnyckel: värde }.
 * Returnerar { "fält": fel, "fält.0.kolumn": fel, ... } – tomt objekt om allt är okej.
 */
export function validateSection(section, draft) {
  const errors = {};
  for (const f of section.fields) {
    if (f.showIf && !f.showIf(draft)) continue;
    const v = draft[f.key];
    if (f.type === 'list') {
      if (v === undefined || v === null) {
        if (f.required) errors[f.key] = requiredMsg(f);
        continue;
      }
      if ((f.minItems || 0) > 0 && v.length < f.minItems) errors[f.key] = requiredMsg(f);
      if (f.gate && draft[`${f.key}#gate`] === 'ja' && v.length === 0) errors[f.key] = `Lägg till minst en ${f.itemLabel.toLowerCase()}, eller svara Nej.`;
      v.forEach((item, i) => {
        for (const c of f.columns) {
          if (c.showIf && !c.showIf(item)) continue;
          const e = validateValue(c, item[c.key]);
          if (e) errors[`${f.key}.${i}.${c.key}`] = e;
        }
      });
      continue;
    }
    const e = validateValue(f, v);
    if (e) errors[f.key] = e;
  }
  return errors;
}

export function validateEmail(s) {
  const v = String(s || '').trim();
  if (!v) return 'Fyll i din e-postadress.';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v)) return 'Det ser inte ut som en e-postadress. Kolla att den har @ och en domän.';
  return '';
}

export function validatePhone(s) {
  const v = String(s || '').replace(/[\s-]/g, '');
  if (!v) return 'Fyll i ditt mobilnummer.';
  if (!/^(\+46|0046|0)7\d{8}$/.test(v)) return 'Skriv ett svenskt mobilnummer, t.ex. 070-123 45 67.';
  return '';
}

export function validateContactInput(s) {
  const v = String(s || '').trim();
  if (!v) return 'Fyll i e-post eller mobilnummer.';
  if (v.includes('@')) return validateEmail(v);
  return validatePhone(v) ? 'Skriv en e-postadress eller ett svenskt mobilnummer.' : '';
}
