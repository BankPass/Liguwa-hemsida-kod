// Formatering på svenska. Belopp, räntor och datum visas i JetBrains Mono i vyerna.

const nfKr = new Intl.NumberFormat('sv-SE', { style: 'currency', currency: 'SEK', maximumFractionDigits: 0, minimumFractionDigits: 0 });
const nfInt = new Intl.NumberFormat('sv-SE', { maximumFractionDigits: 0 });
const nfPct1 = new Intl.NumberFormat('sv-SE', { style: 'percent', minimumFractionDigits: 1, maximumFractionDigits: 1 });
const nfRate = new Intl.NumberFormat('sv-SE', { style: 'percent', minimumFractionDigits: 2, maximumFractionDigits: 2 });
const nfPct0 = new Intl.NumberFormat('sv-SE', { style: 'percent', maximumFractionDigits: 1 });

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'maj', 'jun', 'jul', 'aug', 'sep', 'okt', 'nov', 'dec'];

export const kr = (n) => (n == null || n === '' || Number.isNaN(+n) ? '–' : nfKr.format(+n));
export const krMonth = (n) => `${kr(n)}/mån`;
export const int = (n) => (n == null || n === '' ? '–' : nfInt.format(+n));
export const ltvPct = (n) => (n == null ? '–' : nfPct1.format(n / 100));
export const rate = (n) => (n == null || n === '' ? '–' : nfRate.format(n / 100));
export const pct = (n) => (n == null || n === '' ? '–' : nfPct0.format(n / 100));

/** Grupperar siffror med mellanslag medan man skriver: "3120000" -> "3 120 000". */
export function groupDigits(str) {
  const digits = String(str ?? '').replace(/[^\d]/g, '');
  if (!digits) return '';
  return digits.replace(/^0+(?=\d)/, '').replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
}

/** Tolkar svenska tal: "3 120 000 kr", "3,95 %", "3.95". Returnerar null om tomt, NaN om ogiltigt. */
export function parseNum(str) {
  if (str == null) return null;
  const s = String(str).replace(/[\s  ]/g, '').replace(/kr$/i, '').replace(/%$/, '').replace(',', '.');
  if (s === '') return null;
  if (!/^-?\d*\.?\d+$|^-?\d+\.?$/.test(s)) return NaN;
  return Number(s);
}

const toDate = (d) => (d instanceof Date ? d : new Date(d));

/** "12 nov 2026" */
export function date(d) {
  if (!d) return '–';
  const x = toDate(d);
  if (Number.isNaN(x.getTime())) return '–';
  return `${x.getDate()} ${MONTHS[x.getMonth()]} ${x.getFullYear()}`;
}
/** "12 nov" i år, annars "12 nov 2025" */
export function shortDate(d) {
  if (!d) return '–';
  const x = toDate(d);
  return x.getFullYear() === new Date().getFullYear() ? `${x.getDate()} ${MONTHS[x.getMonth()]}` : date(x);
}
export const time = (d) => { const x = toDate(d); return `${String(x.getHours()).padStart(2, '0')}:${String(x.getMinutes()).padStart(2, '0')}`; };
/** "12 nov 22:14" */
export const dateTime = (d) => `${shortDate(d)} ${time(d)}`;
/** Datum från "YYYY-MM-DD" utan tidszonsförskjutning. */
export function isoDay(s) {
  if (!s) return '–';
  const [y, m, dd] = String(s).split('-').map(Number);
  return date(new Date(y, m - 1, dd));
}

export function fileSize(b) {
  if (b < 1024) return `${b} B`;
  if (b < 1024 * 1024) return `${Math.round(b / 1024)} kB`;
  return `${(b / 1024 / 1024).toFixed(1).replace('.', ',')} MB`;
}

/** "19850412-••••". Personnumret visas aldrig i klartext utan att kunden ber om det. */
export const maskPnr = (pnr) => (pnr ? `${String(pnr).slice(0, 8)}-••••` : '–');

export function ageFrom(birthDate, now = new Date()) {
  if (!birthDate) return null;
  const [y, m, d] = birthDate.split('-').map(Number);
  let age = now.getFullYear() - y;
  if (now.getMonth() + 1 < m || (now.getMonth() + 1 === m && now.getDate() < d)) age -= 1;
  return age;
}

export function listJoin(items) {
  if (items.length <= 1) return items.join('');
  return `${items.slice(0, -1).join(', ')} och ${items[items.length - 1]}`;
}

export const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
