/* Kundresan på Så fungerar det.
   - Dator: telefonen står still och byter skärm efter det steg som är mitt i fönstret.
   - Mobil: varje skärm flyttas in i en egen telefon under sitt steg och spelas upp när den syns.
   - Varje skärm har tre tidssteg (t1, t2, t3) som CSS:en använder. Med minskad rörelse visas slutläget direkt. */
(function () {
  'use strict';
  var steps = Array.prototype.slice.call(document.querySelectorAll('.jr-step'));
  var phone = document.querySelector('.jr-stage .phone');
  if (!steps.length || !phone) return;

  var screens = Array.prototype.slice.call(phone.querySelectorAll('.screen'));
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
  var narrow = window.matchMedia('(max-width: 900px)');
  var timers = new WeakMap();

  // QR-koden ritas en gång: ett fast mönster med de tre hörnrutorna, inte en riktig kod.
  (function drawQr() {
    var svg = phone.querySelector('.qr-code');
    if (!svg) return;
    var n = 21, seed = 7, out = '';
    function rnd() { seed = (seed * 9301 + 49297) % 233280; return seed / 233280; }
    function finder(x, y) {
      return '<rect x="' + x + '" y="' + y + '" width="7" height="7"/>' +
        '<rect x="' + (x + 1) + '" y="' + (y + 1) + '" width="5" height="5" style="fill:#fff"/>' +
        '<rect x="' + (x + 2) + '" y="' + (y + 2) + '" width="3" height="3"/>';
    }
    for (var y = 0; y < n; y++) {
      for (var x = 0; x < n; x++) {
        var inFinder = (x < 8 && y < 8) || (x > 12 && y < 8) || (x < 8 && y > 12);
        if (!inFinder && rnd() > 0.52) out += '<rect x="' + x + '" y="' + y + '" width="1" height="1"/>';
      }
    }
    svg.innerHTML = out + finder(0, 0) + finder(14, 0) + finder(0, 14);
  })();

  function clearTimers(screen) {
    (timers.get(screen) || []).forEach(clearTimeout);
    timers.set(screen, []);
  }

  function later(screen, ms, fn) {
    var list = timers.get(screen) || [];
    list.push(setTimeout(fn, ms));
    timers.set(screen, list);
  }

  // Skriver in värdena i fälten ett i taget, som om någon fyllde i dem.
  function typeFields(screen) {
    var fields = Array.prototype.slice.call(screen.querySelectorAll('[data-type]'));
    fields.forEach(function (b) { b.textContent = ''; b.classList.remove('typing'); });
    if (reduce.matches) {
      fields.forEach(function (b) { b.textContent = b.getAttribute('data-type'); });
      return;
    }
    var t = 300;
    fields.forEach(function (b) {
      var text = b.getAttribute('data-type');
      later(screen, t, function () { b.classList.add('typing'); });
      for (var i = 1; i <= text.length; i++) {
        (function (k) { later(screen, t + k * 55, function () { b.textContent = text.slice(0, k); }); })(i);
      }
      t += text.length * 55 + 250;
      later(screen, t, function () { b.classList.remove('typing'); });
    });
  }

  function play(screen) {
    clearTimers(screen);
    screen.classList.remove('t1', 't2', 't3');
    screen.classList.add('is-on');
    if (screen.classList.contains('s2')) typeFields(screen);
    if (reduce.matches) { screen.classList.add('t1', 't2', 't3'); return; }
    later(screen, 800, function () { screen.classList.add('t1'); });
    later(screen, 1500, function () { screen.classList.add('t2'); });
    later(screen, 2300, function () { screen.classList.add('t3'); });
  }

  function stop(screen) {
    clearTimers(screen);
    screen.classList.remove('is-on', 't1', 't2', 't3');
  }

  // ---- Dator: en telefon som byter skärm ----
  var current = 0;
  function show(n) {
    if (n === current) return;
    current = n;
    steps.forEach(function (s) { s.classList.toggle('is-on', Number(s.getAttribute('data-step')) === n); });
    screens.forEach(function (sc) {
      if (Number(sc.getAttribute('data-screen')) === n) play(sc); else stop(sc);
    });
  }

  var deskObserver = new IntersectionObserver(function (entries) {
    entries.forEach(function (e) {
      if (e.isIntersecting) show(Number(e.target.getAttribute('data-step')));
    });
  }, { rootMargin: '-45% 0px -45% 0px' });

  // ---- Mobil: en telefon per steg ----
  var mobileObserver = new IntersectionObserver(function (entries) {
    entries.forEach(function (e) {
      var sc = e.target.querySelector('.screen');
      if (!sc) return;
      if (e.isIntersecting) { if (!sc.classList.contains('is-on')) play(sc); } else stop(sc);
    });
  }, { threshold: 0.45 });

  var bar = phone.querySelector('.ph-bar');

  function toMobile() {
    deskObserver.disconnect();
    steps.forEach(function (step) {
      var n = step.getAttribute('data-step');
      var sc = phone.querySelector('.screen[data-screen="' + n + '"]');
      var shot = step.querySelector('.shot');
      if (!shot) {
        shot = document.createElement('div');
        shot.className = 'shot';
        shot.setAttribute('aria-hidden', 'true');
        var p = document.createElement('div');
        p.className = 'phone';
        p.appendChild(bar.cloneNode(true));
        shot.appendChild(p);
        step.appendChild(shot);
      }
      if (sc) { stop(sc); shot.querySelector('.phone').appendChild(sc); }
      mobileObserver.observe(shot);
    });
  }

  function toDesktop() {
    mobileObserver.disconnect();
    steps.forEach(function (step) {
      var sc = step.querySelector('.shot .screen');
      if (sc) { stop(sc); phone.appendChild(sc); }
    });
    current = 0;
    steps.forEach(function (s) { deskObserver.observe(s); });
  }

  function layout() { if (narrow.matches) toMobile(); else toDesktop(); }
  layout();
  if (narrow.addEventListener) narrow.addEventListener('change', layout);
  else if (narrow.addListener) narrow.addListener(layout);
})();
