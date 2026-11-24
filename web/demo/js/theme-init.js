// Sätter tema före första rendering (undviker blink). Egen fil i stället för inline-skript, så att
// sidorna kan ha en strikt Content-Security-Policy (script-src 'self').
try {
  var p = JSON.parse(localStorage.getItem('liguwa.prefs') || 'null') || (JSON.parse(localStorage.getItem('liguwa.fp.v1') || '{}').prefs) || {};
  if (p.theme === 'light' || p.theme === 'dark') document.documentElement.setAttribute('data-theme', p.theme);
} catch (e) { /* privat läge */ }
