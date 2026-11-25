/* Banksidans scener: innehållet står still och scenerna byts efter hur långt man har scrollat.
   Varje scen får 90 % av fönstrets höjd. Efter sista scenen tonar det bort och kontakten tar över.
   Scenerna får tidsstegen t1, t2 och t3 som CSS:en använder. Med minskad rörelse visas slutläget direkt. */
(function () {
  'use strict';
  var track = document.querySelector('.bk-track');
  var pin = document.querySelector('.bk-pin');
  if (!track || !pin) return;
  var scenes = Array.prototype.slice.call(track.querySelectorAll('.bk-scene'));
  var head = document.querySelector('.site-head');
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
  var timers = [];
  var current = 0;

  function show(n) {
    if (n === current) return;
    current = n;
    timers.forEach(clearTimeout);
    timers = [];
    scenes.forEach(function (sc) {
      var on = Number(sc.getAttribute('data-scene')) === n;
      sc.classList.remove('t1', 't2', 't3');
      sc.classList.toggle('is-on', on);
      if (!on) return;
      if (reduce.matches) { sc.classList.add('t1', 't2', 't3'); return; }
      timers.push(setTimeout(function () { sc.classList.add('t1'); }, 300));
      timers.push(setTimeout(function () { sc.classList.add('t2'); }, 700));
      timers.push(setTimeout(function () { sc.classList.add('t3'); }, 1100));
    });
  }

  // Bilden krymps i mobilen så att den får plats under texten.
  function fit() {
    var h = head ? head.offsetHeight : 68;
    document.documentElement.style.setProperty('--head', h + 'px');
    var narrow = window.matchMedia('(max-width: 900px)').matches;
    scenes.forEach(function (sc) {
      var vis = sc.querySelector('.bk-vis');
      if (!vis) return;
      vis.style.transform = '';
      if (!narrow) return;
      var room = pin.offsetHeight - (vis.offsetTop) - 12;
      var need = vis.offsetHeight;
      var k = need > room ? Math.max(0.6, room / need) : 1;
      vis.style.transform = k < 1 ? 'scale(' + k.toFixed(3) + ')' : '';
    });
  }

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
      var per = window.innerHeight * 0.9;
      var span = per * scenes.length;
      show(Math.min(scenes.length, Math.floor(done / per) + 1));
      var fade = done > span ? Math.max(0, 1 - (done - span) / Math.max(1, total - span)) : 1;
      pin.style.setProperty('--fade', fade.toFixed(3));
    });
  }

  fit();
  onScroll();
  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', function () { fit(); onScroll(); });
  window.addEventListener('load', fit);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(fit);
})();
