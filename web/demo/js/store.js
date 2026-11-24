// Lagring under en enda nyckel. Läs och skriv inom try/catch, med reserv i minnet
// om localStorage inte går att använda (privat läge, blockerad lagring).
// Bara mock-API:t får använda den här modulen.

export const KEY = 'liguwa.fp.v1';
let memory = null;
let usable = true;

export function load() {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) return JSON.parse(raw);
    return memory ? structuredClone(memory) : null;
  } catch {
    usable = false;
    return memory ? structuredClone(memory) : null;
  }
}

export function save(state) {
  memory = structuredClone(state);
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
    usable = true;
  } catch {
    usable = false;
  }
}

export function clear() {
  memory = null;
  try { localStorage.removeItem(KEY); } catch { /* ingen lagring */ }
}

export const isPersistent = () => usable;
