// Demofältet överst i demot på liguwa.com: tillbaka till hemsidan och växla mellan kundens och bankens vy.
// Visas inte när kundens vy är inbäddad på startsidan (?inbaddad=1).
(function () {
  var params;
  try { params = new URLSearchParams(location.search); } catch (e) { params = null; }
  if (params && params.get('inbaddad') === '1') return;

  var me = document.currentScript;
  var base = me ? me.src.replace(/demo-bar\.js(\?.*)?$/, '') : '';
  var isBank = /\/bank\//.test(location.pathname);

  function link(href, text, cls, current) {
    var a = document.createElement('a');
    a.href = href;
    a.textContent = text;
    if (cls) a.className = cls;
    if (current) a.setAttribute('aria-current', 'page');
    return a;
  }

  var css = document.createElement('link');
  css.rel = 'stylesheet';
  css.href = base + 'demo-bar.css';
  document.head.appendChild(css);

  var bar = document.createElement('nav');
  bar.className = 'demo-bar';
  bar.setAttribute('aria-label', 'Demo');

  var home = link(base + '../index.html', '← liguwa.com', 'db-home');
  var label = document.createElement('span');
  label.className = 'db-label';
  label.textContent = 'Demo, påhittade uppgifter';

  var seg = document.createElement('span');
  seg.className = 'db-seg';
  seg.appendChild(link(base + 'kund.html', 'Kund', null, !isBank));
  seg.appendChild(link(base + 'bank/index.html', 'Bank', null, isBank));

  bar.appendChild(home);
  bar.appendChild(label);
  bar.appendChild(seg);

  function place() { document.body.insertBefore(bar, document.body.firstChild); }
  if (document.body) place(); else document.addEventListener('DOMContentLoaded', place);
})();
