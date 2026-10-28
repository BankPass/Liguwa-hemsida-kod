# liguwa.com

Koden till Liguwas publika webbplats. Ren HTML, CSS och JavaScript utan byggsteg: mappen `web/` är exakt det som publiceras på Netlify.

```
web/
  index.html            startsidan
  testa/                värderingsverktyget "Testa med dina siffror"
  app/                  den klickbara prototypen av FinansPass
  banker/               sidan för banker, med formuläret "banksamtal"
  integritet/           integritetspolicy
  tack/                 tacksida när formulär skickas utan JavaScript
  modell/               värderingsmodellen som testa/ använder (bankpassModell.js)
  analys.js             besöksstatistik
  fonts/                självhostade typsnitt (Plus Jakarta Sans, JetBrains Mono)
  og.png, favicon.svg   delningsbild och ikon
  netlify.toml          säkerhetshuvuden och www → liguwa.com
  robots.txt, sitemap.xml
```

## Publicera

Koppla repot i Netlify (Site configuration → Build & deploy → Link repository) och sätt:

- **Base directory:** tomt
- **Build command:** tomt

`netlify.toml` i roten sätter publiceringsmappen till `web` och funktionsmappen till `netlify/functions`. Lås publiceringen under Deploys ("Lock to stop auto publishing") så att en push bara bygger en version och ingenting går live förrän någon klickar "Publish deploy". Formulären `signup` och `banksamtal` hanteras av Netlify Forms.

Drar ni i stället upp mappen `web/` för hand gäller `web/netlify.toml`, och sandlådans funktion följer inte med.

## Ändra innehållet

Redigera filerna i `web/` direkt, gör en gren och en pull request. Filerna i `web/` är källan.

Den äldre källkoden med `src/` och `build.py` (från 30 sep) ligger kvar lokalt i `liguwa-source.zip` men är inte uppdaterad med senare ändringar, till exempel namnbytet till FinansPass och sidan `testa/`. Den används inte längre.

## Sandlådan (`web/sandlada/`)

En testsida för hela "Hämta allt"-flödet. Bankkonton kan hämtas från Enable Bankings riktiga testmiljö via Netlify-funktionen `netlify/functions/enable.mjs`. Övriga källor (Insurely) är simulerade tills vidare, eftersom Insurely kräver fasta IP-adresser. Sidan är dold för sökmotorer.

Kör den på en **egen Netlify-sajt** så att liguwa.com inte påverkas:

1. **Enable:** I kontrollpanelen, registrera en app i miljön *Sandbox*. Ange redirect-URL `https://<er-testsajt>.netlify.app/sandlada/` (exakt, med snedstreck på slutet). Spara `.pem`-filen och notera appens ID.
2. **Netlify:** Add new site → Import an existing project → GitHub → `Liguwa-hemsida-kod`. Välj grenen med sandlådan. Lämna Base directory och Build command tomma; `netlify.toml` i roten sätter resten.
3. **Miljövariabler** (Site configuration → Environment variables):
   - `ENABLE_APP_ID` – appens ID
   - `ENABLE_PRIVATE_KEY` – hela innehållet i `.pem`-filen
   - `ENABLE_REDIRECT_URL` – samma URL som i steg 1
4. Gör en ny deploy och öppna `https://<er-testsajt>.netlify.app/sandlada/`. Kryssa i "Hämta bankkonton från Enables riktiga testmiljö" i steg 3.

Nycklarna ligger bara i Netlify. Lägg dem aldrig i repot.
