// Verifiera uppgifterna: alla underlag samlade på ett ställe, efter att uppgifterna är ifyllda.
// Frivilligt. Råden om vad man ska dölja visas en gång i stället för vid varje uppladdning.
import { h } from '../dom.js';
import { icon } from '../icons.js';
import { fileUpload, MASK_ADVICE } from './fileUpload.js';

export const VERIFY_PITCH = 'Frivilligt, men det lönar sig. Med underlag vet banken att siffrorna stämmer från början. Det minskar bankens risk och arbete, vilket kan ge dig ett bättre erbjudande och ett snabbare svar.';

/** Fälten i en sektion som kan styrkas med ett dokument (tillgångsposter har egna underlag). */
export function docFields(section, draft) {
  return section.fields.filter((f) => f.doc && f.type !== 'assets' && (!f.showIf || f.showIf(draft)));
}

/**
 * verifyPanel({ groups: [{ section, fields }], docs, onChanged, showTitles })
 * Returnerar en nod med förklaring, råd och en uppladdning per fält.
 */
export function verifyPanel({ groups, docs, onChanged = () => {}, showTitles = true }) {
  const advice = h('p', { class: 'verify-advice' }, icon('shield'), MASK_ADVICE);
  const blocks = groups.filter((g) => g.fields.length).map((g) => h('div', { class: 'stack' },
    showTitles ? h('h3', { class: 'h4', style: { fontSize: '16px', margin: 0 } }, g.section.title) : null,
    g.fields.map((f) => fileUpload({ fieldPath: `${g.section.tier}.${f.key}`, label: f.doc.label, docs, onChanged, advice: false }))));
  return h('div', { class: 'stack-lg' }, advice, blocks);
}
