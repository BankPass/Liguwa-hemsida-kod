// Tillgänglig dialog: role="dialog", aria-modal, fokusfälla, Esc stänger, fokus återställs.
import { h, nextId } from '../dom.js';

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * openModal({ title, body, actions, wide, dismissable, onClose })
 * actions: [{ label, variant: 'primary'|'ghost'|'danger', value, onClick(close) }]
 * Returnerar { el, close(value), result: Promise }
 */
export function openModal({ title, body, actions = [], wide = false, dismissable = true, describe = null, className = '', footer = null, onRequestClose = null, labelledBy = null }) {
  const root = document.getElementById('modal-root');
  const app = document.getElementById('app');
  const prevFocus = document.activeElement;
  const titleId = nextId('dlg');
  let resolve;
  const result = new Promise((r) => { resolve = r; });

  // onRequestClose kan stoppa stängning (t.ex. för att fråga om osparade ändringar).
  const requestClose = async () => {
    if (onRequestClose && (await onRequestClose()) === false) return;
    close(null);
  };
  const closeBtn = dismissable ? h('button', { class: 'modal-close', type: 'button', 'aria-label': 'Stäng', onclick: requestClose }, '×') : null;
  const actionsEl = actions.length ? h('div', { class: 'modal-actions' }, actions.map((a) => h('button', {
    type: 'button', class: `btn btn-${a.variant || 'ghost'}`,
    onclick: async (e) => { if (a.onClick) { await a.onClick(close, e); } else close(a.value); },
  }, a.label))) : null;

  const dialog = h('div', {
    class: `modal${wide ? ' modal-wide' : ''}${className ? ` ${className}` : ''}`, role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': labelledBy || titleId,
    ...(describe ? { 'aria-describedby': describe } : {}),
  }, closeBtn, title != null ? h('h2', { id: titleId }, title) : null, body, actionsEl, footer);
  const backdrop = h('div', { class: 'modal-backdrop' }, dialog);
  backdrop.addEventListener('mousedown', (e) => { if (e.target === backdrop && dismissable) requestClose(); });

  function onKey(e) {
    // Bara den översta dialogen reagerar (t.ex. en bekräftelse ovanpå en annan dialog).
    if (root.lastElementChild !== backdrop) return;
    if (e.key === 'Escape' && dismissable) {
      // En öppen förslagslista stängs först, inte dialogen.
      if (e.target?.getAttribute?.('aria-expanded') === 'true') return;
      e.preventDefault(); requestClose(); return;
    }
    if (e.key !== 'Tab') return;
    const items = [...dialog.querySelectorAll(FOCUSABLE)].filter((x) => x.offsetParent !== null || x === document.activeElement);
    if (!items.length) { e.preventDefault(); dialog.focus(); return; }
    const first = items[0]; const last = items[items.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  }

  let closed = false;
  function close(value) {
    if (closed) return;
    closed = true;
    document.removeEventListener('keydown', onKey, true);
    backdrop.remove();
    if (!root.children.length) { app.inert = false; app.removeAttribute('aria-hidden'); document.body.style.overflow = ''; }
    if (prevFocus && typeof prevFocus.focus === 'function' && document.contains(prevFocus)) prevFocus.focus();
    resolve(value);
  }

  document.addEventListener('keydown', onKey, true);
  root.append(backdrop);
  app.inert = true;
  document.body.style.overflow = 'hidden';
  dialog.tabIndex = -1;
  requestAnimationFrame(() => {
    const target = dialog.querySelector('[autofocus]') || dialog.querySelector('.modal-actions .btn-primary, .modal-actions .btn-danger') || dialog.querySelector(FOCUSABLE) || dialog;
    target.focus();
  });
  return { el: dialog, close, result };
}

export function confirmDialog({ title, message, confirmLabel = 'Bekräfta', cancelLabel = 'Avbryt', danger = false }) {
  const body = typeof message === 'string' ? h('p', null, message) : message;
  const m = openModal({
    title, body,
    actions: [
      { label: cancelLabel, variant: 'ghost', value: false },
      { label: confirmLabel, variant: danger ? 'danger' : 'primary', value: true },
    ],
  });
  return m.result.then((v) => v === true);
}
