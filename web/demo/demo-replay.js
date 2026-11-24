// Demo: spelar upp riktiga svar från FinansPass-backenden (inspelade mot påhittad demodata).
// Ersätter fetch för /api/* så att bank- och adminsidan kan visas utan server.
// Inkorgens flikar, filter, sökning och sortering räknas här på samma sätt som i backend.
// Ändringar (status, anteckningar, tilldelning) sparas bara i den här fliken.
(function () {
  'use strict';
  var base = new URL('.', document.currentScript.src).href;
  var realFetch = window.fetch.bind(window);
  var dataP = realFetch(base + 'demo-data.json').then(function (r) { return r.json(); });

  function json(body, status) {
    return new Response(body == null ? null : JSON.stringify(body), { status: status || 200, headers: { 'Content-Type': 'application/json' } });
  }
  function err(status, message, code) { return json({ error: { code: code || 'demo', message: message } }, status); }
  function tokenOf(init) {
    var h = (init && init.headers) || {};
    var a = h.Authorization || h.authorization || '';
    return a.indexOf('Bearer ') === 0 ? a.slice(7) : '';
  }

  var TABS = {
    kontakt: function (r) { return r.contactRequest && r.status !== 'aterkallad' && r.status !== 'avslutad'; },
    ny: function (r) { return r.status === 'ny'; },
    pagaende: function (r) { return r.status === 'oppnad' || r.status === 'kontaktad'; },
    erbjudande: function (r) { return r.status === 'erbjudande'; },
    avslutad: function (r) { return r.status === 'avslutad'; },
    aterkallad: function (r) { return r.status === 'aterkallad'; },
    alla: function () { return true; },
  };
  var desc = function (k) { return function (a, b) { return (b[k] == null) - (a[k] == null) || (b[k] || 0) - (a[k] || 0) || (b.sharedAt > a.sharedAt ? 1 : -1); }; };
  var SORT = {
    shared_desc: function (a, b) { return a.sharedAt < b.sharedAt ? 1 : -1; },
    shared_asc: function (a, b) { return a.sharedAt > b.sharedAt ? 1 : -1; },
    next_change: function (a, b) { return (a.nextConditionChange == null) - (b.nextConditionChange == null) || String(a.nextConditionChange).localeCompare(String(b.nextConditionChange)) || (a.sharedAt < b.sharedAt ? 1 : -1); },
    ltv_desc: desc('ltv'), mortgage_desc: desc('mortgageTotal'),
    contact_first: function (a, b) { return (!!b.contactRequest - !!a.contactRequest) || (a.sharedAt < b.sharedAt ? 1 : -1); },
  };

  function inbox(bank, user, q) {
    var rows = bank.inbox.items.filter(function (r) {
      if (q.assignedTo === 'me' && !(r.assignee && r.assignee.userId === user.userId)) return false;
      if (q.assignedTo === 'none' && r.assignee) return false;
      if (q.topic && !(r.contactRequest && r.contactRequest.topics.indexOf(q.topic) >= 0)) return false;
      var keyFilter = q.changeWithinMonths || q.ltvMin || q.ltvMax || q.mortgageMin || q.mortgageMax;
      if (keyFilter && r.status === 'aterkallad') return false;
      if (q.changeWithinMonths) {
        var d = new Date(); d.setMonth(d.getMonth() + Number(q.changeWithinMonths));
        if (!r.nextConditionChange || r.nextConditionChange > d.toISOString().slice(0, 10)) return false;
      }
      if (q.ltvMin && !(r.ltv >= Number(q.ltvMin))) return false;
      if (q.ltvMax && !(r.ltv <= Number(q.ltvMax))) return false;
      if (q.mortgageMin && !(r.mortgageTotal >= Number(q.mortgageMin))) return false;
      if (q.mortgageMax && !(r.mortgageTotal <= Number(q.mortgageMax))) return false;
      if (q.city && (r.city || '').toLowerCase() !== q.city.toLowerCase()) return false;
      if (q.q && q.q.trim()) {
        var s = q.q.trim().toLowerCase();
        var words = (r.customerName || '').toLowerCase().split(/\s+/);
        var nameHit = s.split(/\s+/).every(function (w) { return words.some(function (x) { return x.indexOf(w) === 0; }); });
        if (!nameHit && (r.city || '').toLowerCase().indexOf(s) !== 0) return false;
      }
      return true;
    });
    var counts = {};
    Object.keys(TABS).forEach(function (k) { counts[k] = rows.filter(TABS[k]).length; });
    var tab = TABS[q.tab] ? q.tab : 'kontakt';
    var list = rows.filter(TABS[tab]).sort(SORT[q.sort] || SORT.shared_desc);
    var pageSize = Math.min(Math.max(Number(q.pageSize) || 50, 1), 200);
    var page = Math.max(Number(q.page) || 1, 1);
    return {
      items: list.slice((page - 1) * pageSize, page * pageSize), total: list.length, page: page, pageSize: pageSize,
      pages: Math.max(1, Math.ceil(list.length / pageSize)), counts: counts, cities: bank.inbox.cities,
    };
  }

  function setStatus(bank, share, row, status, by, extra) {
    var at = new Date().toISOString();
    row.status = status; row.statusAt = at;
    if (share && share.history) share.history.push({ status: status, channel: (extra && extra.channel) || null, reason: (extra && extra.reason) || null, at: at, by: by });
  }

  async function handle(path, method, init, data) {
    var url = new URL(path, location.href);
    var p = url.pathname.replace(/^.*?\/api/, '');
    var q = Object.fromEntries(url.searchParams);
    var body = init && init.body ? JSON.parse(init.body) : {};

    if (p === '/env') return json({ dataMode: 'demo', customerLogin: 'open', bankid: 'simulated' });
    if (p.indexOf('/auth/bankid/') === 0) return err(400, 'I demon väljer du en påhittad handläggare nedan.');
    if (p === '/dev/accounts') return json(data.accounts);
    if (p === '/dev/login-as' && method === 'POST') {
      var l = data.logins[body.userId];
      return l ? json(l) : err(404, 'Kontot finns inte i demon.');
    }
    if (p === '/auth/logout') { try { sessionStorage.setItem('liguwa.demo.loggedOut', '1'); } catch (e) { /* */ } return json(null, 204); }

    var tok = tokenOf(init);
    var login = Object.keys(data.logins).map(function (k) { return data.logins[k]; }).find(function (x) { return x.token === tok; });
    if (!login) return err(401, 'Du behöver logga in.', 'unauthorized');
    var me = login.me;

    if (p === '/admin/stats') return me.role === 'liguwa_admin' ? json(data.admin.stats) : err(403, 'Ingen behörighet.');
    if (me.role !== 'bank_user') return err(403, 'Ingen behörighet.');

    var bank = data.banks[me.bank.id];
    var m;
    if (p === '/bank/inbox') return json(inbox(bank, me, q));
    if (p === '/bank/colleagues') return json(bank.colleagues);
    if (p === '/bank/audit') return me.bankRole === 'teamledare' ? json(bank.audit) : err(403, 'Loggen är bara för teamledare.');
    if (p === '/bank/assign-me' && method === 'POST') {
      body.shareIds.forEach(function (id) {
        var r = bank.inbox.items.find(function (x) { return x.id === id; });
        if (r) r.assignee = { userId: me.userId, name: me.name };
        if (bank.shares[id]) bank.shares[id].assignee = { userId: me.userId, name: me.name };
      });
      return json({ assigned: body.shareIds.length });
    }
    if (p.indexOf('/bank/exports') === 0) return err(501, 'Export fungerar i den riktiga versionen men inte i den här demon.');

    if ((m = p.match(/^\/bank\/shares\/([^/]+)(\/.*)?$/))) {
      var id = m[1], rest = m[2] || '';
      var share = bank.shares[id];
      var row = bank.inbox.items.find(function (x) { return x.id === id; });
      if (!share || share._err) return err(404, 'Hittades inte.', 'not_found');
      if (!rest && method === 'GET') {
        if (row && row.status === 'ny') setStatus(bank, share, row, 'oppnad', me.name);
        return json(share);
      }
      if (rest === '/reveal-pnr') return json(bank.pnr[id]);
      if (rest === '/status') { setStatus(bank, share, row, body.status, me.name, body); return json(null, 204); }
      if (rest === '/assignee') {
        var u = body.bankUserId && (bank.colleagues.items || bank.colleagues).find(function (c) { return c.userId === body.bankUserId; });
        var a = u ? { userId: u.userId, name: u.name } : null;
        share.assignee = a; if (row) row.assignee = a;
        return json(null, 204);
      }
      if (rest === '/notes') {
        var n = { id: 'demo-' + Date.now(), text: body.text, at: new Date().toISOString(), by: me.name };
        (share.notes = share.notes || []).unshift(n);
        return json(n);
      }
      if (rest === '/confirm-deletion') { share.deletionConfirmed = { at: new Date().toISOString(), by: me.name }; if (row) row.deletionConfirmed = true; return json(null, 204); }
      if (rest.indexOf('/documents/') === 0) return err(501, 'Dokument öppnas i den riktiga versionen men inte i den här demon.');
      if (rest === '/exports') return err(501, 'Export fungerar i den riktiga versionen men inte i den här demon.');
    }
    return err(404, 'Finns inte i demon.', 'not_found');
  }

  window.fetch = function (input, init) {
    var path = typeof input === 'string' ? input : input.url;
    if (path.indexOf('/api/') === -1 && !/\/api$/.test(path)) return realFetch(input, init);
    var method = ((init && init.method) || 'GET').toUpperCase();
    return dataP.then(function (data) { return handle(path, method, init, data); });
  };
})();
