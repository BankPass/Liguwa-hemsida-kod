// Inloggning med BankID enligt BankIDs riktlinjer för gränssnittet:
// - Dator: animerad QR-kod (ny varje anrop, räknas i backend) och länk för BankID på samma dator.
// - Mobil: knapp som öppnar BankID-appen (autostart), och QR-kod för BankID på en annan enhet.
// Status hämtas var 2:a sekund. Texterna kommer från backend (BankIDs rekommenderade meddelanden).
//
// post(path, body) → JSON. Delas av kundsidan, banksidan och admin.
import { h, mount } from '../dom.js';

const isMobile = () => window.matchMedia('(max-width: 759px), (pointer: coarse)').matches;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function qrSvg({ size, rows }) {
  const q = 4; // tyst zon
  const n = size + q * 2;
  let d = '';
  rows.forEach((row, y) => { for (let x = 0; x < row.length; x++) if (row[x] === '1') d += `M${x + q} ${y + q}h1v1h-1z`; });
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', `0 0 ${n} ${n}`);
  svg.setAttribute('class', 'bankid-qr');
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', 'QR-kod för BankID. Skanna med BankID-appen.');
  svg.setAttribute('shape-rendering', 'crispEdges');
  const bg = document.createElementNS(ns, 'rect');
  bg.setAttribute('width', String(n)); bg.setAttribute('height', String(n)); bg.setAttribute('fill', '#fff');
  const p = document.createElementNS(ns, 'path');
  p.setAttribute('d', d); p.setAttribute('fill', '#000');
  svg.append(bg, p);
  return svg;
}

/**
 * @param {{ post: (path: string, body: object) => Promise<any>, purpose: 'customer'|'staff', returnPath?: string }} o
 * @returns {{ el: HTMLElement, run: () => Promise<{token:string, expiresAt:string, me:object}|null>, cancel: () => void }}
 */
export function bankidLogin({ post, purpose, returnPath = '/' }) {
  const el = h('div', { class: 'bankid-box', 'aria-live': 'polite' });
  let cancelled = false;
  let order = null;
  let sameDevice = isMobile();

  const message = h('p', { class: 'bankid-msg' });
  const qrSlot = h('div', { class: 'bankid-qr-slot' });
  const actions = h('div', { class: 'bankid-actions' });

  const openApp = () => {
    if (!order) return;
    const t = encodeURIComponent(order.autoStartToken);
    // Mobil: universell länk. Dator: bankid:-schemat. redirect=null: appen återvänder via returnUrl/fokus.
    location.href = isMobile() ? `https://app.bankid.com/?autostarttoken=${t}&redirect=null` : `bankid:///?autostarttoken=${t}&redirect=null`;
  };

  const cancelBtn = h('button', { type: 'button', class: 'btn btn-ghost btn-sm', onclick: () => api.cancel() }, 'Avbryt');

  function renderActions() {
    if (sameDevice) {
      mount(actions,
        h('button', { type: 'button', class: 'btn btn-primary btn-block', onclick: openApp }, 'Öppna BankID-appen'),
        h('button', { type: 'button', class: 'link-btn small', onclick: () => { sameDevice = false; renderActions(); } }, 'Mobilt BankID på annan enhet'),
        cancelBtn);
    } else {
      mount(actions,
        h('button', { type: 'button', class: 'link-btn small', onclick: () => { sameDevice = true; renderActions(); openApp(); } }, isMobile() ? 'Öppna BankID på den här telefonen' : 'Öppna BankID på den här datorn'),
        cancelBtn);
    }
    qrSlot.hidden = sameDevice;
  }

  mount(el, qrSlot, message, actions);

  const api = {
    el,
    cancel() {
      cancelled = true;
      if (order) post('/auth/bankid/cancel', { orderToken: order.orderToken }).catch(() => {});
      mount(el);
    },
    async run() {
      cancelled = false;
      message.textContent = 'Startar BankID …';
      const r = await post('/auth/bankid/start', { purpose, sameDevice, returnPath });
      order = r;
      message.textContent = sameDevice ? 'Försöker starta BankID-appen.' : r.message;
      mount(qrSlot, qrSvg(r.qr));
      renderActions();
      if (sameDevice) openApp();

      for (;;) {
        await sleep(2000);
        if (cancelled) return null;
        const c = await post('/auth/bankid/collect', { orderToken: order.orderToken, sameDevice });
        if (cancelled) return null;
        if (c.status === 'complete') { mount(el); return c; }
        if (c.status === 'failed') {
          const err = new Error(c.message);
          err.code = c.hintCode;
          mount(el);
          throw err;
        }
        message.textContent = sameDevice && (c.hintCode === 'outstandingTransaction' || c.hintCode === 'noClient') ? 'Försöker starta BankID-appen.' : c.message;
        if (c.qr) mount(qrSlot, qrSvg(c.qr));
        else if (!qrSlot.hidden) mount(qrSlot);
      }
    },
  };
  return api;
}
