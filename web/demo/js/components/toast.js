// Toasts i en aria-live-region. Kan ha en knapp, t.ex. "Ångra".
import { h } from '../dom.js';
import { icon } from '../icons.js';

/**
 * toast(message, { type, ms, action: { label, onClick } })
 * Returnerar { dismiss() }.
 */
export function toast(message, { type = 'ok', ms = 3200, action = null } = {}) {
  const root = document.getElementById('toasts');
  let timer;
  const dismiss = () => {
    clearTimeout(timer);
    if (!el.isConnected) return;
    el.classList.add('out');
    setTimeout(() => el.remove(), 250);
  };
  const btn = action ? h('button', { type: 'button', class: 'toast-action', onclick: async () => {
    btn.disabled = true;
    dismiss();
    await action.onClick();
  } }, action.label) : null;
  const el = h('div', { class: `toast${type === 'error' ? ' err' : ''}`, role: type === 'error' ? 'alert' : null },
    icon(type === 'error' ? 'warn' : 'check'), h('span', { class: 'toast-msg' }, message), btn);
  el.querySelector('svg').style.width = '18px';
  root.append(el);
  timer = setTimeout(dismiss, ms);
  // Pausa medan man har fokus på eller muspekaren över knappen, så att det går att hinna trycka.
  if (btn) {
    const pause = () => clearTimeout(timer);
    const resume = () => { clearTimeout(timer); timer = setTimeout(dismiss, 2500); };
    btn.addEventListener('focus', pause); btn.addEventListener('blur', resume);
    el.addEventListener('mouseenter', pause); el.addEventListener('mouseleave', resume);
  }
  return { dismiss, el };
}
