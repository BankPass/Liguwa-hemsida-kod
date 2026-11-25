/* Kundresan på Så fungerar det.
   Sektionen är lång och innehållet står still medan man scrollar. Hur långt man har scrollat avgör
   vilket av de fem stegen som visas, så varje steg ligger kvar ungefär en skärmhöjd innan nästa kommer.
   Efter sista steget tonar resan bort och Testa själv tar över.
   Varje skärm i telefonen har tre tidssteg (t1, t2, t3) som CSS:en använder. Med minskad rörelse
   visas slutläget direkt. */
(function () {
  'use strict';
  var track = document.querySelector('.jr-track');
  var pin = document.querySelector('.jr-pin');
  var stage = document.querySelector('.jr-stage');
  if (!track || !pin || !stage) return;

  var phone = stage.querySelector('.phone');
  var steps = Array.prototype.slice.call(document.querySelectorAll('.jr-step'));
  var items = Array.prototype.slice.call(document.querySelectorAll('.jr-list li'));
  var screens = Array.prototype.slice.call(phone.querySelectorAll('.screen'));
  var head = document.querySelector('.site-head');
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
  var timers = [];
  var current = 0;

  // QR-koden: ett fast mönster med de tre hörnrutorna, ingen riktig kod.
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

  function later(ms, fn) { timers.push(setTimeout(fn, ms)); }
  function clearTimers() { timers.forEach(clearTimeout); timers = []; }

  // Skriver in värdena i fälten ett i taget, som om någon fyllde i dem.
  function typeFields(screen) {
    var fields = Array.prototype.slice.call(screen.querySelectorAll('[data-type]'));
    fields.forEach(function (b) { b.textContent = ''; b.classList.remove('typing'); });
    if (reduce.matches) {
      fields.forEach(function (b) { b.textContent = b.getAttribute('data-type'); });
      return;
    }
    var t = 250;
    fields.forEach(function (b) {
      var text = b.getAttribute('data-type');
      later(t, function () { b.classList.add('typing'); });
      for (var i = 1; i <= text.length; i++) {
        (function (k) { later(t + k * 45, function () { b.textContent = text.slice(0, k); }); })(i);
      }
      t += text.length * 45 + 200;
      later(t, function () { b.classList.remove('typing'); });
    });
  }

  function show(n) {
    if (n === current) return;
    current = n;
    clearTimers();
    steps.forEach(function (s) { s.classList.toggle('is-on', Number(s.getAttribute('data-step')) === n); });
    items.forEach(function (li) {
      var i = Number(li.getAttribute('data-i'));
      li.classList.toggle('is-on', i === n);
      li.classList.toggle('is-done', i < n);
    });
    screens.forEach(function (sc) {
      var on = Number(sc.getAttribute('data-screen')) === n;
      sc.classList.remove('t1', 't2', 't3');
      sc.classList.toggle('is-on', on);
      if (!on) return;
      if (sc.classList.contains('s2')) typeFields(sc);
      if (reduce.matches) { sc.classList.add('t1', 't2', 't3'); return; }
      later(700, function () { sc.classList.add('t1'); });
      later(1300, function () { sc.classList.add('t2'); });
      later(2000, function () { sc.classList.add('t3'); });
    });
  }

  // Telefonen krymps så att den alltid får plats i fönstret bredvid eller under texten.
  function fit() {
    var h = head ? head.offsetHeight : 68;
    document.documentElement.style.setProperty('--head', h + 'px');
    var pinH = window.innerHeight - h;
    var narrow = window.matchMedia('(max-width: 900px)').matches;
    // Mobil: telefonen står under texten och får det som är kvar ner till fönstrets kant.
    var room = narrow
      ? pin.getBoundingClientRect().top + pin.offsetHeight - stage.getBoundingClientRect().top - 36
      : pinH - 48;
    var k = Math.max(0.5, Math.min(1, room / 612));
    stage.style.setProperty('--k', k.toFixed(3));
  }

  // Vilket steg: varje steg får 85 % av fönstrets höjd i scroll. Det som är kvar av sektionen
  // används till att tona bort resan.
  var STEPS = steps.length;
  var ticking = false;
  function onScroll() {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(function () {
      ticking = false;
      var r = track.getBoundingClientRect();
      var h = head ? head.offsetHeight : 0;
      var total = track.offsetHeight - (window.innerHeight - h);
      var done = Math.min(Math.max(h - r.top, 0), total);
      var per = window.innerHeight * 0.85;
      var stepSpan = per * STEPS;
      show(Math.min(STEPS, Math.floor(done / per) + 1));
      var fade = done > stepSpan ? Math.max(0, 1 - (done - stepSpan) / Math.max(1, total - stepSpan)) : 1;
      pin.style.setProperty('--fade', fade.toFixed(3));
    });
  }

  steps.forEach(function (s) { s.classList.remove('is-on'); });
  screens.forEach(function (s) { s.classList.remove('is-on'); });
  fit();
  onScroll();
  // Typsnitten kan ändra textens höjd, så räkna om när de har laddats.
  window.addEventListener('load', fit);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(fit);
  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', function () { fit(); onScroll(); });
})();
