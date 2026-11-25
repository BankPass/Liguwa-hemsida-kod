// Adressen: väg och filter (query). Personnummer hamnar aldrig här – sökning sker på namn och ort.
export function parseHash() {
  const raw = location.hash.replace(/^#/, '') || '/inkorg';
  const [path, query = ''] = raw.split('?');
  return { path, query: Object.fromEntries(new URLSearchParams(query)) };
}


/** Uppdaterar filtren i adressen utan att rita om (vyerna sköter själva omhämtningen). */
export function replaceQuery(path, q) {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(q)) if (v !== undefined && v !== null && v !== '') p.set(k, String(v));
  const s = p.toString();
  history.replaceState(null, '', `#${path}${s ? `?${s}` : ''}`);
}
