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

- **Base directory:** `web`
- **Build command:** tomt
- **Publish directory:** `web`

Därefter publiceras sajten automatiskt vid varje push till `main`. Formulären `signup` och `banksamtal` hanteras av Netlify Forms.

## Ändra innehållet

Redigera filerna i `web/` direkt, gör en gren och en pull request. Filerna i `web/` är källan.

Den äldre källkoden med `src/` och `build.py` (från 30 sep) ligger kvar lokalt i `liguwa-source.zip` men är inte uppdaterad med senare ändringar, till exempel namnbytet till FinansPass och sidan `testa/`. Den används inte längre.
