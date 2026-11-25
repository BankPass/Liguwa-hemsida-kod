// Miljön sidorna körs i (från backend). Styr testmarkeringen och om kundinloggning är öppen.
// Utan backend (statisk visning, ?api=mock) gäller demo.
const FALLBACK = { dataMode: 'demo', customerLogin: 'open', bankid: 'simulated' };

async function load() {
  try {
    const r = await fetch('/api/env', { headers: { 'X-Liguwa-Request': '1' } });
    if (!r.ok) return FALLBACK;
    const e = await r.json();
    return { ...FALLBACK, ...e };
  } catch {
    return FALLBACK;
  }
}

export const env = await load();

/** Text för testmarkeringen, eller null i skarp drift med riktigt BankID. */
export function testLabel() {
  if (env.dataMode === 'demo') return 'Demo – påhittade kunder';
  if (env.bankid !== 'production') return 'Testmiljö – test-BankID';
  return null;
}
