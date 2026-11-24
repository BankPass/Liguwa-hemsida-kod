// Liten, säker Markdown-tolk för våra egna texter (villkor, integritetspolicy). Bygger DOM-noder med textnoder –
// aldrig innerHTML – så att inget i texten kan köras. Stöder rubriker, stycken, listor, tabeller, **fet** och *kursiv rad*.
import { h } from './dom.js';

const inline = (text) => text.split(/(\*\*[^*]+\*\*)/g).filter(Boolean).map((p) => (p.startsWith('**') && p.endsWith('**') ? h('b', null, p.slice(2, -2)) : p));
const cells = (line) => line.trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim());

export function renderMarkdown(md, { skipTitle = false } = {}) {
  const out = h('div', { class: 'md' });
  const lines = md.replace(/\r/g, '').split('\n');
  let ul = null;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trimEnd();
    if (line.startsWith('- ')) { if (!ul) { ul = h('ul'); out.append(ul); } ul.append(h('li', null, inline(line.slice(2)))); continue; }
    ul = null;
    if (!line.trim()) continue;
    if (line.startsWith('|') && lines[i + 1]?.trim().startsWith('|---')) {
      const head = cells(line);
      const rows = [];
      i += 2;
      while (i < lines.length && lines[i].trim().startsWith('|')) rows.push(cells(lines[i++]));
      i--;
      out.append(h('div', { class: 'table-wrap' }, h('table', { class: 'data-table' },
        h('thead', null, h('tr', null, head.map((c) => h('th', null, inline(c))))),
        h('tbody', null, rows.map((r) => h('tr', null, r.map((c) => h('td', null, inline(c)))))))));
      continue;
    }
    if (line.startsWith('# ')) { if (!skipTitle) out.append(h('h1', null, line.slice(2))); continue; }
    if (line.startsWith('## ')) out.append(h('h2', { class: 'h4' }, line.slice(3)));
    else if (line.startsWith('### ')) out.append(h('h3', null, line.slice(4)));
    else if (/^\*[^*].*\*$/.test(line)) out.append(h('p', { class: 'tiny muted' }, line.slice(1, -1)));
    else out.append(h('p', null, inline(line)));
  }
  return out;
}
