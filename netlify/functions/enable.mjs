// Netlify-funktion som pratar med Enable Bankings API åt sandlådan.
// Nycklarna ligger bara här, som miljövariabler i Netlify, och når aldrig webbläsaren.
//
// Miljövariabler (Site configuration → Environment variables):
//   ENABLE_APP_ID        appens ID från Enables kontrollpanel
//   ENABLE_PRIVATE_KEY   innehållet i .pem-filen (eller ENABLE_PRIVATE_KEY_B64 med filen base64-kodad)
//   ENABLE_REDIRECT_URL  t.ex. https://<er-sajt>.netlify.app/sandlada/  (samma som vitlistats hos Enable)
//
// Anrop från sidan:
//   GET  /.netlify/functions/enable?action=aspsps&country=SE   lista banker
//   POST /.netlify/functions/enable?action=start   {aspsp:{name,country}, state}  → {url}
//   POST /.netlify/functions/enable?action=session {code}  → {session_id, accounts:[...]}

import crypto from "node:crypto";

const API = process.env.ENABLE_API_URL || "https://api.enablebanking.com";

function nyckel() {
  if (process.env.ENABLE_PRIVATE_KEY_B64) return Buffer.from(process.env.ENABLE_PRIVATE_KEY_B64, "base64").toString("utf8");
  return (process.env.ENABLE_PRIVATE_KEY || "").replace(/\\n/g, "\n");
}

function jwt() {
  const nu = Math.floor(Date.now() / 1000);
  const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
  const huvud = b64({ typ: "JWT", alg: "RS256", kid: process.env.ENABLE_APP_ID });
  const last = b64({ iss: "enablebanking.com", aud: "api.enablebanking.com", iat: nu, exp: nu + 3600 });
  const sign = crypto.createSign("RSA-SHA256").update(`${huvud}.${last}`).sign(nyckel(), "base64url");
  return `${huvud}.${last}.${sign}`;
}

async function enable(sokvag, metod = "GET", kropp) {
  const svar = await fetch(API + sokvag, {
    method: metod,
    headers: { Authorization: `Bearer ${jwt()}`, "Content-Type": "application/json" },
    body: kropp ? JSON.stringify(kropp) : undefined,
  });
  const text = await svar.text();
  if (!svar.ok) throw new Error(`Enable svarade ${svar.status}: ${text.slice(0, 300)}`);
  return text ? JSON.parse(text) : {};
}

const json = (data, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });

function saldo(balances) {
  const lista = balances || [];
  const forst = ["CLBD", "ITAV", "XPCD", "CLAV"];
  const b = forst.map((t) => lista.find((x) => x.balance_type === t)).find(Boolean) || lista[0];
  return b ? { belopp: Number(b.balance_amount.amount), valuta: b.balance_amount.currency, typ: b.balance_type } : null;
}

export default async (req) => {
  if (!process.env.ENABLE_APP_ID || !(process.env.ENABLE_PRIVATE_KEY || process.env.ENABLE_PRIVATE_KEY_B64)) {
    return json({ fel: "ENABLE_APP_ID och ENABLE_PRIVATE_KEY saknas i Netlifys miljövariabler." }, 500);
  }
  const url = new URL(req.url);
  const action = url.searchParams.get("action");
  try {
    if (action === "aspsps" && req.method === "GET") {
      const land = (url.searchParams.get("country") || "SE").toUpperCase().slice(0, 2);
      const d = await enable(`/aspsps?country=${land}`);
      return json({ aspsps: (d.aspsps || []).map((a) => ({ name: a.name, country: a.country })) });
    }

    if (action === "start" && req.method === "POST") {
      const { aspsp, state } = await req.json();
      if (!aspsp?.name || !aspsp?.country || !state) return json({ fel: "aspsp och state krävs." }, 400);
      const giltigTill = new Date(Date.now() + 10 * 24 * 3600 * 1000).toISOString();
      const d = await enable("/auth", "POST", {
        access: { valid_until: giltigTill },
        aspsp: { name: aspsp.name, country: aspsp.country },
        state,
        redirect_url: process.env.ENABLE_REDIRECT_URL,
        psu_type: "personal",
      });
      return json({ url: d.url });
    }

    if (action === "session" && req.method === "POST") {
      const { code } = await req.json();
      if (!code) return json({ fel: "code krävs." }, 400);
      const s = await enable("/sessions", "POST", { code });
      const konton = [];
      for (const a of s.accounts || []) {
        const uid = typeof a === "string" ? a : a.uid;
        if (!uid) continue;
        let bal = null, antalTransaktioner = null;
        try { bal = saldo((await enable(`/accounts/${uid}/balances`)).balances); } catch (e) { bal = null; }
        try {
          const fran = new Date(Date.now() - 90 * 24 * 3600 * 1000).toISOString().slice(0, 10);
          antalTransaktioner = ((await enable(`/accounts/${uid}/transactions?date_from=${fran}`)).transactions || []).length;
        } catch (e) { antalTransaktioner = null; }
        konton.push({
          uid,
          namn: a.name || a.product || a.account_id?.iban || "Konto",
          typ: a.cash_account_type || null,
          iban: a.account_id?.iban || null,
          valuta: a.currency || bal?.valuta || null,
          saldo: bal,
          kreditgrans: a.credit_limit ? Number(a.credit_limit.amount) : null,
          transaktioner_90d: antalTransaktioner,
        });
      }
      return json({ session_id: s.session_id || null, konton });
    }

    return json({ fel: "Okänd åtgärd." }, 404);
  } catch (e) {
    return json({ fel: e.message }, 502);
  }
};
