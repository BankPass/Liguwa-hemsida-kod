/* Liguwa – anonym mätning av hur sidorna används (PostHog, EU, utan kakor).
   Klistra in projektnyckeln (börjar med phc_) nedan. Tom nyckel = ingen mätning alls. */
(function(){
  var KEY = '';
  if (!KEY || !/(^|\.)liguwa\.(com|se)$|\.netlify\.app$/.test(location.hostname)) return;
  !function(t,e){var o,n,p,r;e.__SV||(window.posthog=e,e._i=[],e.init=function(i,s,a){function g(t,e){var o=e.split(".");2==o.length&&(t=t[o[0]],e=o[1]),t[e]=function(){t.push([e].concat(Array.prototype.slice.call(arguments,0)))}}(p=t.createElement("script")).type="text/javascript",p.crossOrigin="anonymous",p.async=!0,p.src=s.api_host.replace(".i.posthog.com","-assets.i.posthog.com")+"/static/array.js",(r=t.getElementsByTagName("script")[0]).parentNode.insertBefore(p,r);var u=e;for(void 0!==a?u=e[a]=[]:a="posthog",u.people=u.people||[],u.toString=function(t){var e="posthog";return"posthog"!==a&&(e+="."+a),t||(e+=" (stub)"),e},u.people.toString=function(){return u.toString(1)+".people (stub)"},o="init capture register register_once unregister opt_out_capturing has_opted_out_capturing opt_in_capturing reset identify alias set_config".split(" "),n=0;n<o.length;n++)g(u,o[n]);e._i.push([i,s,a])},e.__SV=1)}(document,window.posthog||[]);
  posthog.init(KEY, {
    api_host: 'https://eu.i.posthog.com',
    persistence: 'memory',            // inga kakor och ingen lagring i webbläsaren
    autocapture: true,                // klick på länkar och knappar
    capture_pageview: true,
    capture_pageleave: true,
    disable_session_recording: true,  // inga inspelningar utan samtycke
    mask_all_text: false,
    mask_all_element_attributes: false,
    ip: false
  });
})();
