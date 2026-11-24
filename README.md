# liguwa.com

Koden till Liguwas publika webbplats. Ren HTML, CSS och JavaScript utan byggsteg: mappen `web/` är exakt det som publiceras på Netlify.

```
web/
  index.html            startsidan
  testa/                värderingsverktyget "Testa med dina siffror"
  demo/                 demot: den riktiga tjänsten (repo finanspass) med påhittad data, körs helt i webbläsaren
  banker/               sidan för banker, med formuläret "banksamtal" och länkar till demot
  integritet/           integritetspolicy för webbplatsen (+ integritet/finanspass/ för tjänsten)
  villkor/, kakor/      användarvillkor och kakor (genereras, se nedan)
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

- **Base directory:** `web`
- **Build command:** tomt
- **Publish directory:** `web`

Därefter publiceras sajten automatiskt vid varje push till `main`. Formulären `signup` och `banksamtal` hanteras av Netlify Forms.

## Inloggning och demo

- **Logga in** (meny och sidfot) går till https://app.liguwa.com, den skarpa tjänsten på AWS. Publicera inte den här versionen av webbplatsen förrän app.liguwa.com är uppe.
- **Testa demot** (`/demo/`) är kundsidan och banksidan från repot `finanspass` i webbläsarläge. Inget skickas någonstans. Banksidan visar inspelade svar från backend med påhittade kunder. Bankerna har påhittade namn, och inga riktiga banker förekommer.
- **För banker** länkar dessutom till demomiljön på https://demo.liguwa.com/bank/, där partnerbankers handläggare loggar in med eget BankID.

Uppdatera demot när tjänsten ändras: kopiera `finanspass/frontend/app` till `web/demo` på samma sätt (se git-historiken för `web/demo`), eller be Claude göra det.

## Juridiska sidor

Texterna om tjänsten (integritetspolicy, villkor, kakor) har en enda källa: `finanspass/frontend/app/legal/*.md`. Samma filer visas inne i appen. Efter en ändring där körs:

```bash
python3 tools/juridik.py ../finanspass/frontend/app/legal
```

Webbplatsens egna delar (formulären, testet och demot) står i `tools/juridik.py`. Före publicering:
- en jurist har granskat texterna,
- adressen dataskydd@liguwa.com finns (en Google-grupp eller ett alias räcker).

Slås besöksstatistiken i `analys.js` på (PostHog-nyckel) ska integritetspolicyn och kakor-sidan uppdateras först.

## Ändra innehållet

Redigera filerna i `web/` direkt, gör en gren och en pull request. Filerna i `web/` är källan.

Den äldre källkoden med `src/` och `build.py` (från 30 sep) ligger kvar lokalt i `liguwa-source.zip` men är inte uppdaterad med senare ändringar, till exempel namnbytet till FinansPass och sidan `testa/`. Den används inte längre.
