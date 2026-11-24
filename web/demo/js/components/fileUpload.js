// Dokumentuppladdning per fält. Bara metadata sparas; filen visas via object-URL under sessionen.
import { h, mount } from '../dom.js';
import { icon } from '../icons.js';
import * as fmt from '../format.js';
import api from '../api/index.js';
import { toast } from './toast.js';
import { openModal, confirmDialog } from './modal.js';

const ACCEPT = '.pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png';
const MAX = 10 * 1024 * 1024;
export const MASK_ADVICE = 'Dölj kontonummer och sådant som inte behövs. Välj gärna årsbesked i stället för lönespec – en lönespec kan visa fackavgift och sjukfrånvaro.';

export function openPreview(doc) {
  const url = api.documents.previewUrl(doc.id);
  let body;
  if (!url) {
    body = h('div', { class: 'stack' },
      h('p', null, 'Förhandsvisning finns bara under sessionen då du laddade upp filen. I testläget sparas inte själva filen, bara uppgifterna om den.'),
      h('dl', { class: 'kv' },
        h('dt', null, 'Fil'), h('dd', null, doc.fileName),
        h('dt', null, 'Storlek'), h('dd', null, fmt.fileSize(doc.size)),
        h('dt', null, 'Uppladdad'), h('dd', null, fmt.dateTime(doc.uploadedAt))));
  } else if (doc.mime === 'application/pdf') {
    body = h('iframe', { class: 'preview-frame', src: url, title: `Förhandsvisning av ${doc.fileName}` });
  } else {
    body = h('img', { class: 'preview-img', src: url, alt: `Förhandsvisning av ${doc.fileName}` });
  }
  openModal({ title: doc.fileName, body, wide: !!url, actions: [{ label: 'Stäng', variant: 'primary', value: null }] });
}

/**
 * fileUpload({ fieldPath, label, docs, onChanged })
 * docs är en delad array med alla dokument; komponenten uppdaterar den.
 */
export function fileUpload({ fieldPath, label, docs, onChanged = () => {}, advice = true }) {
  const errId = `upl-err-${fieldPath.replace(/\W/g, '-')}`;
  const err = h('p', { class: 'err', id: errId, 'aria-live': 'polite' });
  const listEl = h('ul', { class: 'upload-list' });
  let busy = false;

  const input = h('input', { type: 'file', accept: ACCEPT, 'aria-describedby': errId, 'aria-label': `Ladda upp ${label.toLowerCase()}` });
  const btnLabel = h('span', null, 'Ladda upp');
  const btn = h('span', { class: 'btn btn-ghost btn-sm file-btn' }, icon('upload'), btnLabel, input);
  btn.querySelector('svg').style.width = '16px';

  input.addEventListener('change', async () => {
    const file = input.files?.[0];
    input.value = '';
    if (!file || busy) return;
    err.textContent = '';
    const okType = ['application/pdf', 'image/jpeg', 'image/png'].includes(file.type) || /\.(pdf|jpe?g|png)$/i.test(file.name);
    if (!okType) { err.textContent = 'Filen behöver vara en PDF, JPG eller PNG.'; return; }
    if (file.size > MAX) { err.textContent = `Filen är ${fmt.fileSize(file.size)}. Max är 10 MB.`; return; }
    busy = true; btnLabel.textContent = 'Laddar upp…'; input.disabled = true;
    try {
      const doc = await api.documents.upload(fieldPath, file);
      docs.push(doc);
      toast('Dokumentet är bifogat');
      render();
      onChanged();
    } catch (e) {
      err.textContent = e.message || 'Det gick inte att ladda upp filen.';
    } finally {
      busy = false; btnLabel.textContent = 'Ladda upp'; input.disabled = false;
    }
  });

  function render() {
    const mine = docs.filter((d) => d.fieldPath === fieldPath);
    mount(listEl, mine.map((d) => h('li', null,
      h('span', { class: 'name' }, icon('doc'), h('span', null, d.fileName)),
      h('span', { class: 'row', style: { gap: '6px', flexWrap: 'nowrap' } },
        h('span', { class: 'meta' }, fmt.fileSize(d.size)),
        h('button', { type: 'button', class: 'btn btn-ghost btn-sm', onclick: () => openPreview(d), 'aria-label': `Visa ${d.fileName}` }, 'Visa'),
        h('button', { type: 'button', class: 'btn btn-ghost btn-sm', 'aria-label': `Ta bort ${d.fileName}`, onclick: async () => {
          const ok = await confirmDialog({ title: 'Ta bort dokumentet?', message: `${d.fileName} tas bort från ditt pass. Uppgiften blir självdeklarerad igen om inget annat dokument finns.`, confirmLabel: 'Ta bort', danger: true });
          if (!ok) return;
          try {
            await api.documents.remove(d.id);
            const i = docs.findIndex((x) => x.id === d.id);
            if (i >= 0) docs.splice(i, 1);
            toast('Dokumentet är borttaget');
            render(); onChanged();
          } catch (e) { err.textContent = e.message; }
        } }, 'Ta bort')))));
    listEl.hidden = !mine.length;
    listEl.querySelectorAll('svg').forEach((s) => { s.style.width = '16px'; s.style.flex = 'none'; });
  }
  render();

  return h('div', { class: 'upload' },
    h('div', { class: 'upload-head' },
      h('div', null, h('b', null, label), h('div', { class: 'tiny muted' }, 'Valfritt. PDF, JPG eller PNG, max 10 MB.')),
      btn),
    advice ? h('p', { class: 'advice' }, icon('shield'), MASK_ADVICE) : null,
    listEl, err);
}
