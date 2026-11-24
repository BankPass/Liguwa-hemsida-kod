# Kakor och lagring i webbläsaren

*Utkast 2026-11-24 – granskas av jurist före lansering.*

FinansPass använder bara kakor och lagring som behövs för att tjänsten ska fungera. Därför frågar vi inte om samtycke för dem (9 kap. 28 § lagen (2022:482) om elektronisk kommunikation). Vi använder inga kakor för reklam, spårning eller analys, och inga tredjepartskakor.

| Namn | Typ | Syfte | Hur länge |
|---|---|---|---|
| lg_session | Kaka (httpOnly) | Håller dig inloggad | Högst 8 timmar |
| lg_bankid | Kaka (httpOnly) | Kopplar en pågående BankID-inloggning till din webbläsare, så att ingen annan kan slutföra den | 5 minuter |
| lg_device | Kaka (httpOnly) | Slumpat id för din webbläsare. Skickas som en hash till BankID, som använder det för att upptäcka bedrägerier | 12 månader |
| Sessionslagring | Webbläsaren | Inloggningen för just den fliken | Tills fliken stängs |
| liguwa.prefs | Webbläsaren | Ljust eller mörkt läge | Tills du rensar |

Du kan rensa kakor och lagring i webbläsarens inställningar. Då blir du utloggad.
