// Etiketter på klarspråk för banksidan.
export const STATUS = { ny: 'Ny', oppnad: 'Öppnad', kontaktad: 'Kontaktad', erbjudande: 'Erbjudande lämnat', avslutad: 'Avslutad', aterkallad: 'Återkallad' };
export const CHANNEL = { telefon: 'Telefon', mejl: 'Mejl', bada: 'Telefon eller mejl', mote: 'Möte', annat: 'Annat' };
export const BEST_TIME = { formiddag: 'Förmiddag', eftermiddag: 'Eftermiddag', kvall: 'Kväll', spelar_ingen_roll: 'Spelar ingen roll' };
export const TOPIC = { bolan: 'Bolån', sparande: 'Sparande', pension: 'Pension', hela: 'Hela relationen' };
export const CLOSE_REASONS = ['Kunden tackade nej', 'Går vidare till ansökan', 'Ej aktuellt nu', 'Annat'];
export const TIER_NAMES = { tier1: 'Grunduppgifter', tier2: 'Mer om ekonomin', tier3: 'Bra att ha' };

/** Neutral tidsindikator: "Delat för 26 h sedan" / "för 3 dagar sedan". Ingen varning. */
export function relativeHours(hours) {
  if (hours < 1) return 'Delat nyss';
  if (hours < 48) return `Delat för ${hours} h sedan`;
  return `Delat för ${Math.floor(hours / 24)} dagar sedan`;
}
