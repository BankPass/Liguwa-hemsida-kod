/*
 * BankPass besparingsmodell – fristående version 1.2
 * ---------------------------------------------------
 * Ingen annan fil behövs. Fungerar i webbläsare, React/React Native, Node och
 * med import/require.
 *
 *   const r = BankPassModell.beraknaBesparing(profil);
 *   r.betyg, r.total_vinst_ar, r.total_vinst_manad, r.specifikation, r.scenarier ...
 *
 * Profilen följer nycklarna i top10_kunddata.json. Värden som saknas
 * (t.ex. från snabbformuläret) fylls i med uppskattningar via kompletteraProfil().
 *
 * Alla viktningar och antaganden finns i PARAMETRAR nedan (samma innehåll som
 * parametrar.json). Skicka in egna parametrar som andra argument för att ändra dem.
 *
 * Nytt i 1.2: inget betyg i resultatet utan ett spann (vinst_spann), och vad relationen är värd för
 * banken (bankvarde). Betyget finns kvar i koden men används bara med spann.metod saknas (1.0/1.1).
 *
 * Nytt i 1.1 (se MODELL.md): marknadsdata okt 2026, sparränta mot bästa marknadsränta,
 * 80 % tak för tilläggslån, ränteavdragsgräns per vuxen, betalningsanmärkning stoppar
 * kreditbud, bunden ränta väntar till bindningens slut, pensionär som anställningsform
 * och jämförelsen storbank (paket) mot specialister (unbundling).
 * Alla nya regler styrs av parametrar. Med parametrarna från 1.0 blir resultatet
 * exakt som i 1.0.
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.BankPassModell = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  const PARAMETRAR = {
    "version": "1.2",
    "beskrivning": "Alla viktningar, gränser och antaganden i BankPass besparingsmodell. Ändra värdena här för att justera modellen utan att röra koden. Ändringar står i MODELL.md under 'Ändringar i 1.2' och 'Ändringar i 1.1'.",
    "spann": {
      "metod": "spann",
      "lag": 0.35,
      "hog": 0.85,
      "kommentar": "Från 1.2 visas inget betyg. Vinsten räknas som ett spann: 'lag' tar kunden 35 % av vägen mot marknadens bästa villkor (en vanlig förhandling), 'hog' 85 % (nära marknadens bästa). Ta bort 'metod' för att räkna med betyget som i 1.0/1.1."
    },
    "betyg": {
      "belaningsgrad": {
        "max": 25,
        "nivaer": [
          {
            "under": 50,
            "poang": 25,
            "text": "under 50 %, banken har mycket god säkerhet i bostaden"
          },
          {
            "under": 70,
            "poang": 18,
            "text": "50–70 %, god säkerhet i bostaden"
          },
          {
            "under": 85,
            "poang": 10,
            "text": "70–85 %, mindre marginal om bostadspriserna faller"
          },
          {
            "under": null,
            "poang": 3,
            "text": "över 85 %, nära bolånetaket på 90 %"
          }
        ],
        "utan_bolan": {
          "poang": 15,
          "text": "inget bolån – ingen säkerhet, men inte heller någon bolånerisk"
        }
      },
      "skuldkvot": {
        "max": 20,
        "nivaer": [
          {
            "under": 3,
            "poang": 20,
            "text": "låg skuld i förhållande till inkomsten"
          },
          {
            "under": 4.5,
            "poang": 14,
            "text": "måttlig skuld i förhållande till inkomsten"
          },
          {
            "under": 5.5,
            "poang": 7,
            "text": "hög skuld i förhållande till inkomsten"
          },
          {
            "under": null,
            "poang": 2,
            "text": "mycket hög skuld i förhållande till inkomsten"
          }
        ]
      },
      "kreditbetyg": {
        "max": 25,
        "poang_per_riskklass": 5,
        "poang_vid_betalningsanmarkning": 0,
        "texter": {
          "1": "förhöjd risk",
          "2": "förhöjd risk",
          "3": "medelrisk",
          "4": "låg risk",
          "5": "lägsta risk"
        }
      },
      "anstallning": {
        "max": 10,
        "poang": {
          "tillsvidare": 10,
          "pensionär": 8,
          "egen företagare": 6,
          "visstid": 4,
          "annat": 4
        },
        "texter": {
          "tillsvidare": "tillsvidareanställd – trygg inkomst",
          "pensionär": "pensionär – låg men mycket stabil inkomst",
          "egen företagare": "egen företagare – inkomsten kan variera",
          "visstid": "visstid – osäkrare inkomst framåt",
          "annat": "annat – osäkrare inkomst framåt"
        }
      },
      "affarsvolym": {
        "max": 20,
        "kr_per_poang": 300000,
        "nivaer_text": [
          {
            "minst": 6000000,
            "text": "stor kund som banker gärna konkurrerar om"
          },
          {
            "minst": 3000000,
            "text": "medelstor kund"
          },
          {
            "minst": 0,
            "text": "liten affär för banken"
          }
        ]
      }
    },
    "basta_marknadsvillkor": {
      "bolan_ranta": 2.4,
      "privatlan_ranta": 4.6,
      "billan_ranta": 4,
      "kreditkort_ranta": 12.9,
      "fondavgift": 0.2,
      "aviavgifter_ar": 0,
      "kreditkort_arsavgift": 0,
      "courtage_sats": 0.069,
      "sparranta": 2.5
    },
    "sparande": {
      "metod": "mot_basta",
      "max_sparranta_hojning": 0.5,
      "skatt_kapital": 0.3,
      "kommentar": "mot_basta: sparräntan flyttas till bästa marknadsränta oavsett betyg, eftersom vem som helst kan öppna ett sparkonto. hojning: 1.0-logiken (+0,5 × betyg/100)."
    },
    "samla_dyra_lan": {
      "max_belaningsgrad": 80,
      "min_betyg": 40,
      "min_belopp": 20000,
      "kommentar": "Från 1 april 2026 får tilläggslån på befintlig bostad bara tas upp till 80 % belåning (bolånetaket 90 % gäller vid köp)."
    },
    "ranteavdrag": {
      "sats_upp_till_grans": 0.3,
      "grans_kr": 100000,
      "sats_over_grans": 0.21,
      "grans_per_vuxen": true,
      "avdragsgilla_lan": [
        "bolan",
        "billan"
      ],
      "kommentar": "Från 2026 ger bara lån med säkerhet ränteavdrag. Privatlån, kreditkort och CSN ger inget avdrag. Gränsen 100 000 kr gäller per person, så i ett hushåll med två vuxna som delar lånen blir den 200 000 kr."
    },
    "kredit": {
      "anmarkning_blockerar_kredit": true,
      "kommentar": "Med betalningsanmärkning ger storbanker och de flesta bolånegivare normalt inga nya kreditbud. Då förbättras bara sparande, fonder och courtage."
    },
    "bunden_ranta": {
      "vanta_om_slut_om_manader": 12,
      "kommentar": "Bunden ränta som löper ut om mer än 12 månader räknas inte in i vinsten i dag, eftersom ett byte kostar ränteskillnadsersättning. Vinsten visas separat som vinst efter bindningstiden."
    },
    "relation": {
      "beskrivning": "Jämför två sätt att ta hem värdet: hela relationen hos en storbank (paket) eller varje produkt hos den bästa specialisten (unbundling).",
      "storbank": {
        "bolan_paslag_over_basta": 0.15,
        "sparranta": 0.5,
        "sparranta_hojning_helkund": 0.5,
        "fondavgift": 0.25,
        "courtage_sats": 0.09,
        "privatlan_ranta": 5.9,
        "billan_ranta": 4.5,
        "kreditkort_ranta": 12.9,
        "kommentar": "Storbankernas snitträntor på bolån ligger 0,1–0,2 procentenheter över de billigaste aktörerna. Sparräntan på rörliga konton är 0,05–0,5 %. Indexfonder hos storbankerna kostar runt 0,2–0,3 %, courtage 0,09 %."
      },
      "relationsrabatt": {
        "lon_och_vardagsbank": 0.05,
        "sparande": {
          "minst": 100000,
          "rabatt": 0.05
        },
        "fonder": {
          "minst": 250000,
          "rabatt": 0.05
        },
        "pension_flytt": {
          "rabatt": 0.05
        },
        "fackmedlem": {
          "rabatt": 0.1
        },
        "max": 0.2,
        "kommentar": "Antaganden. Bankerna säger att mer sparande, pension och lön ger större bolånerabatt men vill inte ange storleken. Fackrabatten på 0,10 finns hos Swedbank, SEB och Danske Bank."
      }
    },
    "jamforelse": {
      "betyg_intervall": 15,
      "daligt_avtal_over": 0.15,
      "nagot_samre_over": 0.05
    },
    "uppskattningar_om_svar_saknas": {
      "bolan_ranta": {
        "rörlig": 2.73,
        "bunden": 3.18,
        "okand": 2.78,
        "kalla": "SCB, nya bolån aug 2026"
      },
      "privatlan_ranta": 11.7,
      "billan_ranta": 6.5,
      "kreditkort_ranta": 19,
      "kreditkort_limit": 30000,
      "kreditkort_arsavgift": 295,
      "aviavgift_per_lan_manad": 35,
      "sparranta": 0.5,
      "fondavgift": 0.9,
      "courtage_sats": 0.15,
      "handelsvolym_ar": 0,
      "kreditbetyg_utan_anmarkning": "4",
      "kreditbetyg_med_anmarkning": "1",
      "amortering": {
        "over_70": 0.02,
        "over_50": 0.01,
        "kommentar": "Amorteringskravet, andel av skulden per år"
      },
      "fasta_kostnader_manad": {
        "villa": 9000,
        "radhus": 7500,
        "bostadsrätt": 5500,
        "fritidshus": 3000,
        "ingen_bostad": 9000,
        "per_extra_person": 1500
      }
    },
    "nettolon": {
      "brytpunkt_manad": 53600,
      "andel_under_30000": 0.8,
      "andel_under_40000": 0.785,
      "andel_under_brytpunkt": 0.77,
      "andel_over_brytpunkt": 0.48,
      "kommentar": "Ungefärlig nettolön 2026. Över brytpunkten för statlig skatt behålls ca 48 % av varje extra krona."
    },
    "marknadsdata": {
      "hamtad": "2026-10-02",
      "bolan_snitt_nya_avtal_aug_2026": {
        "rorlig": 2.73,
        "bunden_1_5_ar": 3.18,
        "bunden_over_5_ar": 3.34,
        "totalt": 2.78,
        "kalla": "SCB finansmarknadsstatistik augusti 2026"
      },
      "bolan_lagsta_snittranta_3man": {
        "bank": "Skandia",
        "ranta": 2.58,
        "kalla": "Ekonomifokus, 17 sep 2026"
      },
      "bolan_lagsta_listranta_3man": {
        "bank": "Stabelo",
        "ranta": 2.66,
        "kalla": "Ekonomifokus, 17 sep 2026"
      },
      "bolan_listranta_storbank_3man": {
        "SEB": 3.94,
        "Danske Bank": 3.84,
        "kalla": "Ekonomifokus, 17 sep 2026"
      },
      "styrranta": {
        "ranta": 1.75,
        "datum": "2026-09-23",
        "kalla": "Riksbanken"
      },
      "inlaning_hushall_snitt": {
        "ranta": 0.48,
        "kalla": "SCB augusti 2026"
      },
      "sparranta_basta_rorlig": {
        "Sparbanken Spira": 2.75,
        "Moank": 2.52,
        "Avida": 2.5,
        "kalla": "sparkonton.se, 2 okt 2026"
      },
      "sparranta_storbank_rorlig": {
        "Swedbank": 0.5,
        "Nordea": 0.5,
        "SEB": 0.1,
        "Handelsbanken": 0.05,
        "kalla": "sparkonton.se, 2 okt 2026"
      },
      "privatlan_lagsta": {
        "ranta": 4.59,
        "kalla": "Ekonomifokus juni 2026 (SBAB, Spendwise)"
      },
      "privatlan_median": {
        "storbank": 9,
        "alla": 10,
        "kalla": "FI, Svenska konsumtionslån 2025 (data 2024)"
      },
      "billan": {
        "basta": "3,95–5,50",
        "snitt": "5,50–7,50",
        "kalla": "minbilkoll.se 2026"
      },
      "courtage": {
        "Avanza Medium": 0.069,
        "SEB/Nordea/Handelsbanken": 0.09,
        "Swedbank": 0.2,
        "kalla": "isk-guiden.se"
      }
    },
    "bankvarde": {
      "beskrivning": "Vad relationen är värd för en bank per år, före bankens egna kostnader, som ett spann [lägre, högre]. Används för att visa att banken fortfarande tjänar på kunden efter bättre villkor.",
      "bolan_finansiering": [
        1.85,
        2.1
      ],
      "inlaning_varde": [
        1.5,
        2
      ],
      "fond_andel": [
        0.55,
        0.85
      ],
      "privatlan_kostnad": [
        3.5,
        5
      ],
      "billan_kostnad": [
        2.5,
        3.2
      ],
      "kreditkort_kostnad": [
        5,
        7
      ],
      "pension_andel": [
        0.15,
        0.4
      ],
      "vardagsbank_kr": [
        600,
        1500
      ],
      "forvarvskostnad_kr": [
        3000,
        10000
      ],
      "kallor": {
        "bolan_finansiering": "FI:s bruttomarginal på bolån var 0,81 procentenheter mot finansieringskostnaden (dec 2024, senast publicerad). Med snitträntan 2,78 % (SCB aug 2026) ger det en finansiering runt 1,95 %.",
        "inlaning_varde": "Styrräntan är 1,75 % (Riksbanken, 23 sep 2026). Inlåning är billig finansiering för banken, värd ungefär styrräntan.",
        "fond_andel": "Antagande: banken behåller merparten av avgiften i egna fonder, mindre i externa.",
        "privatlan_kostnad": "Antagande: finansiering ca 2–2,5 % plus kreditförluster 1,5–2,5 %.",
        "pension_andel": "Antagande: avgifter på 0,15–0,40 % av pensionskapitalet per år.",
        "forvarvskostnad_kr": "Antagande, ska valideras med bankerna: marknadsföring, rådgivarmöten och handläggning för en ny helkund."
      }
    }
  };

  // ---------------------------------------------------------------------------
  // Hjälpfunktioner
  // ---------------------------------------------------------------------------
  const klona = o => JSON.parse(JSON.stringify(o));
  const tal = v => (v == null || v === "" || Number.isNaN(Number(v)) ? null : Number(v));
  const avrunda = (v, d = 0) => Math.round(v * 10 ** d) / 10 ** d;
  const fmtKr = v => `${Math.round(v).toLocaleString("sv-SE")} kr`;
  const fmtPct = v => (v == null ? "–" : `${+Number(v).toFixed(2)} %`);
  const KREDITNYCKLAR = ["bolan_ranta", "privatlan_ranta", "billan_ranta", "kreditkort_ranta"];

  function nivaFor(nivaer, varde) {
    for (const n of nivaer) if (n.under == null || varde < n.under) return n;
    return nivaer[nivaer.length - 1];
  }
  function manaderTill(datumStr, idag) {
    if (!datumStr) return null;
    const d = new Date(String(datumStr).slice(0, 10) + "T12:00:00");
    if (Number.isNaN(d.getTime())) return null;
    return (d.getFullYear() - idag.getFullYear()) * 12 + (d.getMonth() - idag.getMonth()) + (d.getDate() - idag.getDate()) / 30;
  }

  // ---------------------------------------------------------------------------
  // 0. Gör om svar från snabbformuläret (formular_kort.json) till en profil
  // ---------------------------------------------------------------------------
  function franFormular(svar) {
    const s = svar || {};
    const harBolan = s.bostad_typ && s.bostad_typ !== "hyresrätt / inget bolån";
    const andra = Array.isArray(s.andra_lan) ? s.andra_lan : [];
    const har = namn => andra.includes(namn);
    const p = {
      id: s.id || null,
      bostad_typ: harBolan ? s.bostad_typ : null,
      bostad_varde: harBolan ? tal(s.bostad_varde) : 0,
      bolan_skuld: harBolan ? tal(s.bolan_skuld) : 0,
      bolan_langivare: harBolan ? (s.bolan_langivare || null) : null,
      bolan_rantetyp: harBolan ? (s.bolan_rantetyp || null) : null,
      bolan_ranta: harBolan ? tal(s.bolan_ranta) : null,
      bolan_bindning_slutdatum: s.bolan_bindning_ar ? `${String(s.bolan_bindning_ar).slice(0, 4)}-12-31` : (s.bolan_bindning_slutdatum || null),
      amortering_per_manad: harBolan ? tal(s.amortering_per_manad) : 0,
      privatlan_skuld: har("Privatlån / konsumtionslån") ? tal(s.privatlan_skuld) || 0 : tal(s.privatlan_skuld) || 0,
      privatlan_ranta: tal(s.privatlan_ranta),
      privatlan_langivare: s.privatlan_langivare || null,
      billan_skuld: har("Billån / billeasing") ? tal(s.billan_skuld) || 0 : tal(s.billan_skuld) || 0,
      billan_ranta: tal(s.billan_ranta),
      kreditkort_skuld: tal(s.kreditkort_skuld) || 0,
      kreditkort_limit: tal(s.kreditkort_limit),
      kreditkort_ranta: tal(s.kreditkort_ranta),
      csn_skuld: tal(s.csn_skuld) || 0,
      kreditbetyg: s.kreditbetyg || null,
      betalningsanmarkningar: s.betalningsanmarkningar === true || s.betalningsanmarkningar === "Ja",
      inkomst_brutto_ar: s.inkomst_manad != null ? tal(s.inkomst_manad) * 12 : tal(s.inkomst_brutto_ar),
      anstallningsform: s.anstallningsform || "annat",
      hushall_vuxna: tal(s.hushall_vuxna) || 1,
      hushall_barn: tal(s.hushall_barn) || 0,
      fasta_kostnader_manad: tal(s.fasta_kostnader_manad),
      sparande_totalt: tal(s.sparande_totalt) || 0,
      sparranta: tal(s.sparranta),
      fondsparande_totalt: tal(s.fondsparande_totalt) || 0,
      fondavgift: tal(s.fondavgift),
      handelsvolym_ar: tal(s.handelsvolym_ar),
      // Nytt i 1.1 (valfria, används i jämförelsen storbank mot specialister)
      pension_flyttbar: s.pension_flyttbar === true || s.pension_flyttbar === "Ja",
      fackmedlem: s.fackmedlem === true || s.fackmedlem === "Ja"
    };
    return p;
  }

  // ---------------------------------------------------------------------------
  // 1. Fyll i saknade värden och räkna ut härledda värden
  // ---------------------------------------------------------------------------
  function nettolon(bruttoAr, P) {
    const n = P.nettolon, m = bruttoAr / 12;
    if (m <= n.brytpunkt_manad) {
      const r = m <= 30000 ? n.andel_under_30000 : m <= 40000 ? n.andel_under_40000 : n.andel_under_brytpunkt;
      return Math.round(m * r / 100) * 100;
    }
    return Math.round((n.brytpunkt_manad * n.andel_under_brytpunkt + (m - n.brytpunkt_manad) * n.andel_over_brytpunkt) / 100) * 100;
  }

  function kompletteraProfil(profil, parametrar) {
    const P = parametrar || PARAMETRAR;
    const U = P.uppskattningar_om_svar_saknas;
    const p = klona(profil);
    const uppskattat = [];
    const satt = (k, v) => { p[k] = v; uppskattat.push(k); };

    for (const k of ["bolan_skuld", "bostad_varde", "privatlan_skuld", "billan_skuld", "kreditkort_skuld",
                     "csn_skuld", "sparande_totalt", "fondsparande_totalt"]) p[k] = tal(p[k]) || 0;
    p.inkomst_brutto_ar = tal(p.inkomst_brutto_ar) || 0;

    // Räntor
    if (p.bolan_skuld > 0 && tal(p.bolan_ranta) == null)
      satt("bolan_ranta", U.bolan_ranta[p.bolan_rantetyp] ?? U.bolan_ranta.okand);
    if (p.bolan_skuld === 0 && p.bolan_ranta == null) p.bolan_ranta = 0;
    if (p.privatlan_skuld > 0 && tal(p.privatlan_ranta) == null) satt("privatlan_ranta", U.privatlan_ranta);
    if (p.billan_skuld > 0 && tal(p.billan_ranta) == null) satt("billan_ranta", U.billan_ranta);
    if (tal(p.kreditkort_limit) == null) {
      if (p.kreditkort_skuld > 0) satt("kreditkort_limit", Math.max(U.kreditkort_limit, p.kreditkort_skuld));
      else p.kreditkort_limit = 0;
    }
    if (tal(p.kreditkort_ranta) == null) {
      if (p.kreditkort_skuld > 0 || p.kreditkort_limit > 0) satt("kreditkort_ranta", U.kreditkort_ranta);
      else p.kreditkort_ranta = U.kreditkort_ranta;
    }
    if (p.sparande_totalt > 0 && tal(p.sparranta) == null) satt("sparranta", U.sparranta);
    if (p.fondsparande_totalt > 0 && tal(p.fondavgift) == null) satt("fondavgift", U.fondavgift);
    if (tal(p.handelsvolym_ar) == null) {
      if (p.fondsparande_totalt > 0) satt("handelsvolym_ar", U.handelsvolym_ar);
      else p.handelsvolym_ar = 0;
    }

    // Kreditbetyg
    if (!p.kreditbetyg) satt("kreditbetyg", p.betalningsanmarkningar ? U.kreditbetyg_med_anmarkning : U.kreditbetyg_utan_anmarkning);

    // Härledda nyckeltal
    p.belaningsgrad = p.bostad_varde > 0 ? avrunda(p.bolan_skuld / p.bostad_varde * 100, 1) : null;
    const lan = p.bolan_skuld + p.privatlan_skuld + p.billan_skuld + p.kreditkort_skuld + p.csn_skuld;
    p.skuldkvot = p.inkomst_brutto_ar > 0 ? avrunda(lan / p.inkomst_brutto_ar, 2) : null;
    if (tal(p.inkomst_netto_manad) == null) p.inkomst_netto_manad = nettolon(p.inkomst_brutto_ar, P);

    // Amortering enligt amorteringskravet om den saknas
    if (p.bolan_skuld > 0 && tal(p.amortering_per_manad) == null) {
      const a = p.belaningsgrad > 70 ? U.amortering.over_70 : p.belaningsgrad > 50 ? U.amortering.over_50 : 0;
      satt("amortering_per_manad", Math.ceil(p.bolan_skuld * a / 12 / 100) * 100);
    }
    if (tal(p.fasta_kostnader_manad) == null) {
      const f = U.fasta_kostnader_manad;
      satt("fasta_kostnader_manad", (f[p.bostad_typ] ?? f.ingen_bostad) + Math.max(0, (p.hushall_vuxna || 1) + (p.hushall_barn || 0) - 1) * f.per_extra_person);
    }

    // Avgifter (ligger under total_kostnad, som i profiles.json)
    p.total_kostnad = p.total_kostnad ? klona(p.total_kostnad) : {};
    const tk = p.total_kostnad;
    if (tk.aviavgifter_ar == null) {
      const antal = (p.privatlan_skuld > 0 ? 1 : 0) + (p.billan_skuld > 0 ? 1 : 0);
      tk.aviavgifter_ar = antal * U.aviavgift_per_lan_manad * 12;
      if (antal > 0) uppskattat.push("aviavgifter_ar");
    }
    if (tk.kreditkort_arsavgift == null) {
      tk.kreditkort_arsavgift = p.kreditkort_limit > 0 ? U.kreditkort_arsavgift : 0;
      if (p.kreditkort_limit > 0) uppskattat.push("kreditkort_arsavgift");
    }
    if (tk.courtage_sats === undefined) {
      tk.courtage_sats = p.handelsvolym_ar > 0 ? U.courtage_sats : null;
      if (p.handelsvolym_ar > 0) uppskattat.push("courtage_sats");
    }

    p.uppskattade_varden = uppskattat;
    return p;
  }

  // ---------------------------------------------------------------------------
  // 2. Betyg 0–100
  // ---------------------------------------------------------------------------
  function betygDelar(p, parametrar) {
    const B = (parametrar || PARAMETRAR).betyg;
    const delar = [];

    if (p.bolan_skuld > 0 && p.belaningsgrad != null) {
      const n = nivaFor(B.belaningsgrad.nivaer, p.belaningsgrad);
      delar.push({ faktor: "Belåningsgrad", max: B.belaningsgrad.max, poang: n.poang, varfor: `${avrunda(p.belaningsgrad, 1)} % – ${n.text}` });
    } else {
      delar.push({ faktor: "Belåningsgrad", max: B.belaningsgrad.max, poang: B.belaningsgrad.utan_bolan.poang, varfor: B.belaningsgrad.utan_bolan.text });
    }

    const sk = p.skuldkvot ?? 0;
    const ns = nivaFor(B.skuldkvot.nivaer, sk);
    delar.push({ faktor: "Skuldkvot", max: B.skuldkvot.max, poang: ns.poang, varfor: `${avrunda(sk, 2)} ggr årsinkomsten – ${ns.text}` });

    const kb = Number(p.kreditbetyg);
    delar.push({ faktor: "Kreditbetyg", max: B.kreditbetyg.max,
      poang: p.betalningsanmarkningar ? B.kreditbetyg.poang_vid_betalningsanmarkning : kb * B.kreditbetyg.poang_per_riskklass,
      varfor: p.betalningsanmarkningar ? "har betalningsanmärkning – ger 0 poäng oavsett riskklass"
            : `UC-riskklass ${kb} av 5 – ${B.kreditbetyg.texter[String(kb)] || ""}` });

    const af = p.anstallningsform || "annat";
    delar.push({ faktor: "Anställning", max: B.anstallning.max,
      poang: B.anstallning.poang[af] ?? B.anstallning.poang.annat,
      varfor: B.anstallning.texter[af] || `${af} – osäkrare inkomst framåt` });

    const vol = p.bolan_skuld + p.sparande_totalt + p.fondsparande_totalt;
    const vt = B.affarsvolym.nivaer_text.find(x => vol >= x.minst);
    delar.push({ faktor: "Affärsvolym", max: B.affarsvolym.max,
      poang: avrunda(Math.min(B.affarsvolym.max, vol / B.affarsvolym.kr_per_poang), 1),
      varfor: `${avrunda(vol / 1e6, 2)} mkr i bolån, sparande och fonder – ${vt.text}` });
    return delar;
  }

  function betyg(p, parametrar) {
    return Math.round(Math.min(100, betygDelar(p, parametrar).reduce((s, d) => s + d.poang, 0)));
  }

  // ---------------------------------------------------------------------------
  // 3. Nytt erbjudande utifrån betyget
  // ---------------------------------------------------------------------------
  function forbattra(nuvarande, bast, f) {
    if (nuvarande == null) return nuvarande;
    return Math.min(nuvarande, +(nuvarande - (nuvarande - bast) * f).toFixed(3));
  }

  // Målen för scenariot "specialister" är bästa marknadsvillkor (som i 1.0).
  function malSpecialister(P) {
    const BV = P.basta_marknadsvillkor;
    const sp = P.sparande || {};
    return Object.assign({}, BV, {
      _sparMetod: sp.metod === "mot_basta" && BV.sparranta != null ? "mot_basta" : "hojning",
      _sparHojning: sp.max_sparranta_hojning
    });
  }

  // Relationsrabatt hos en storbank för det kunden tar med sig (nytt i 1.1).
  function relationsrabatt(p, P) {
    const R = P.relation.relationsrabatt, delar = [];
    if (R.lon_och_vardagsbank) delar.push({ del: "Lön och vardagsbank", rabatt: R.lon_och_vardagsbank });
    if (R.sparande && p.sparande_totalt >= R.sparande.minst) delar.push({ del: `Sparande över ${fmtKr(R.sparande.minst)}`, rabatt: R.sparande.rabatt });
    if (R.fonder && p.fondsparande_totalt >= R.fonder.minst) delar.push({ del: `Fonder över ${fmtKr(R.fonder.minst)}`, rabatt: R.fonder.rabatt });
    if (R.pension_flytt && p.pension_flyttbar) delar.push({ del: "Flyttbar pension", rabatt: R.pension_flytt.rabatt });
    if (R.fackmedlem && p.fackmedlem) delar.push({ del: "Medlem i fackförbund", rabatt: R.fackmedlem.rabatt });
    const summa = delar.reduce((s, d) => s + d.rabatt, 0);
    return { delar, summa: +summa.toFixed(3), total: +Math.min(R.max, summa).toFixed(3), max: R.max };
  }

  // Målen för scenariot "hela relationen hos en storbank" (nytt i 1.1).
  function malStorbank(p, P) {
    const BV = P.basta_marknadsvillkor, S = P.relation.storbank;
    const rr = relationsrabatt(p, P);
    return Object.assign({}, BV, {
      bolan_ranta: +(BV.bolan_ranta + S.bolan_paslag_over_basta - rr.total).toFixed(3),
      privatlan_ranta: S.privatlan_ranta, billan_ranta: S.billan_ranta, kreditkort_ranta: S.kreditkort_ranta,
      fondavgift: S.fondavgift, courtage_sats: S.courtage_sats,
      _sparMetod: "storbank", _sparBas: S.sparranta, _sparHojning: S.sparranta_hojning_helkund,
      _relationsrabatt: rr
    });
  }

  function nyttErbjudande(p, parametrar, malIn, idagIn, fIn) {
    const P = parametrar || PARAMETRAR;
    const mal = malIn || malSpecialister(P);
    const S = P.samla_dyra_lan;
    const idag = idagIn || new Date();
    const spannLage = fIn != null;
    const b = betyg(p, P), f = spannLage ? fIn : b / 100;
    const ny = klona(p);
    const atgarder = [], noteringar = [];

    const blockera = !!(P.kredit && P.kredit.anmarkning_blockerar_kredit && p.betalningsanmarkningar);

    for (const k of ["bolan_ranta", "privatlan_ranta", "billan_ranta", "kreditkort_ranta", "fondavgift"])
      ny[k] = blockera && KREDITNYCKLAR.includes(k) ? p[k] : forbattra(p[k], mal[k], f);
    for (const k of ["aviavgifter_ar", "kreditkort_arsavgift", "courtage_sats"]) {
      const v = blockera && k !== "courtage_sats" ? p.total_kostnad[k] : forbattra(p.total_kostnad[k], mal[k], f);
      ny.total_kostnad[k] = k === "courtage_sats" || v == null ? v : Math.round(v);
    }
    if (blockera) noteringar.push(P.kredit.kommentar || "Betalningsanmärkning: inga nya kreditbud.");

    // Sparränta
    if (p.sparranta != null) {
      if (mal._sparMetod === "mot_basta") ny.sparranta = +Math.max(p.sparranta, mal.sparranta).toFixed(2);
      else if (mal._sparMetod === "storbank") ny.sparranta = +Math.max(p.sparranta, mal._sparBas + mal._sparHojning * f).toFixed(2);
      else ny.sparranta = +(p.sparranta + mal._sparHojning * f).toFixed(2);
    }

    // Bunden ränta: vänta till bindningens slut (nytt i 1.1)
    let vantande = null;
    const BR = P.bunden_ranta;
    if (BR && BR.vanta_om_slut_om_manader != null && p.bolan_skuld > 0 && p.bolan_rantetyp === "bunden") {
      const m = manaderTill(p.bolan_bindning_slutdatum, idag);
      if (m != null && m > BR.vanta_om_slut_om_manader && ny.bolan_ranta < p.bolan_ranta) {
        vantande = { bolan_ranta: ny.bolan_ranta, slut: String(p.bolan_bindning_slutdatum).slice(0, 7) };
        ny.bolan_ranta = p.bolan_ranta;
        noteringar.push(`Bolånet är bundet till ${vantande.slut}. Ett byte före dess kostar ränteskillnadsersättning, så den lägre räntan (${fmtPct(vantande.bolan_ranta)}) räknas först efter bindningstiden.`);
      }
    }

    const dyraLan = ny.privatlan_skuld + ny.kreditkort_skuld;
    if (blockera) {
      // inga flyttar av lån
    } else if (dyraLan >= S.min_belopp && p.bolan_skuld > 0 && (spannLage || b >= S.min_betyg)) {
      const nyBelaning = (ny.bolan_skuld + dyraLan) / ny.bostad_varde * 100;
      if (nyBelaning <= S.max_belaningsgrad) {
        atgarder.push(`löser ${dyraLan.toLocaleString("sv-SE")} kr privatlån/kortskuld med bolånet`);
        ny.bolan_skuld += dyraLan;
        if (ny.privatlan_skuld > 0 && ny.billan_skuld === 0) ny.total_kostnad.aviavgifter_ar = 0;
        ny.privatlan_skuld = 0; ny.privatlan_ranta = null; ny.privatlan_langivare = null;
        ny.kreditkort_skuld = 0;
        ny.belaningsgrad = +nyBelaning.toFixed(1);
      } else {
        noteringar.push(`Dyra lån (${dyraLan.toLocaleString("sv-SE")} kr) flyttas inte till bolånet: belåningsgraden skulle bli ${nyBelaning.toFixed(1)} %, över taket ${S.max_belaningsgrad} %.`);
      }
    } else if (dyraLan >= S.min_belopp && p.bolan_skuld > 0) {
      noteringar.push(`Dyra lån (${dyraLan.toLocaleString("sv-SE")} kr) flyttas inte till bolånet: betyget ${b} är under ${S.min_betyg}, så banken tar inte den risken.`);
    }
    return { profil: ny, betyg: b, atgarder, noteringar, vantande };
  }

  // ---------------------------------------------------------------------------
  // 4. Kostnader
  // ---------------------------------------------------------------------------
  function avdragsgillRanta(p) {
    return p.bolan_skuld * (p.bolan_ranta ?? 0) / 100 + p.billan_skuld * (p.billan_ranta ?? 0) / 100;
  }
  function ranteavdrag(ranta, P, p) {
    const R = (P || PARAMETRAR).ranteavdrag;
    const grans = R.grans_kr * (R.grans_per_vuxen && p ? Math.max(1, Number(p.hushall_vuxna) || 1) : 1);
    return Math.min(ranta, grans) * R.sats_upp_till_grans + Math.max(ranta - grans, 0) * R.sats_over_grans;
  }
  function totalKostnadAr(p, parametrar) {
    const P = parametrar || PARAMETRAR, tk = p.total_kostnad;
    const ranta = p.bolan_skuld * (p.bolan_ranta ?? 0) / 100
                + p.privatlan_skuld * (p.privatlan_ranta ?? 0) / 100
                + p.billan_skuld * (p.billan_ranta ?? 0) / 100
                + p.kreditkort_skuld * (p.kreditkort_ranta ?? 0) / 100;
    return ranta - ranteavdrag(avdragsgillRanta(p), P, p)
         + (p.kreditkort_skuld + p.privatlan_skuld + p.billan_skuld > 0 ? tk.aviavgifter_ar : 0)
         + (p.kreditkort_limit > 0 ? tk.kreditkort_arsavgift : 0)
         + p.fondsparande_totalt * (p.fondavgift ?? 0) / 100
         + (p.handelsvolym_ar || 0) * (tk.courtage_sats ?? 0) / 100;
  }
  function sparIntaktAr(p, P) {
    return p.sparande_totalt * (p.sparranta ?? 0) / 100 * (1 - (P || PARAMETRAR).sparande.skatt_kapital);
  }
  function vinst(p, ny, P) {
    return totalKostnadAr(p, P) - totalKostnadAr(ny, P) + sparIntaktAr(ny, P) - sparIntaktAr(p, P);
  }

  // ---------------------------------------------------------------------------
  // 5. Jämförelse med liknande profiler (valfritt)
  // ---------------------------------------------------------------------------
  function jamforMedLiknande(p, falt, b, jamforelse, P, hogreArBattre = false) {
    if (!jamforelse || !jamforelse.length) return "";
    const J = P.jamforelse;
    let liknande = jamforelse.filter(q => q.id !== p.id && q[falt] != null && Math.abs(q._betyg - b) <= J.betyg_intervall);
    if (falt === "bolan_ranta") {
      const sammaTyp = liknande.filter(q => q.bolan_rantetyp === p.bolan_rantetyp);
      if (sammaTyp.length) liknande = sammaTyp;
    }
    if (!liknande.length) return "Inga profiler med liknande betyg att jämföra med. ";
    const snitt = liknande.reduce((s, q) => s + q[falt], 0) / liknande.length;
    const diff = (p[falt] - snitt) * (hogreArBattre ? -1 : 1);
    const typ = falt === "bolan_ranta" ? ` ${p.bolan_rantetyp} ränta och` : "";
    const grupp = `${liknande.length} profil${liknande.length > 1 ? "er" : ""} med${typ} liknande betyg (${Math.max(0, b - J.betyg_intervall)}–${Math.min(100, b + J.betyg_intervall)})`;
    const ord = hogreArBattre ? ["lägre", "högre"] : ["högre", "lägre"];
    const skillnad = `${p[falt]} % är ${Math.abs(p[falt] - snitt).toFixed(2)} procentenheter ${ord[0]} än snittet ${snitt.toFixed(2)} % för ${grupp}`;
    if (diff > J.daligt_avtal_over) return `${skillnad} – kunden har ett dåligt avtal i dag och mycket att hämta. `;
    if (diff > J.nagot_samre_over) return `${skillnad} – något sämre än jämförbara kunder. `;
    if (diff < -J.nagot_samre_over) return `${p[falt]} % är redan ${ord[1]} än snittet ${snitt.toFixed(2)} % för ${grupp} – vinsten kommer främst från betyget. `;
    return `${p[falt]} % ligger i nivå med snittet ${snitt.toFixed(2)} % för ${grupp}. `;
  }

  // ---------------------------------------------------------------------------
  // 6. Specifikation post för post
  // ---------------------------------------------------------------------------
  function specifikation(p, ny, b, jamforelse, P, spannLage) {
    const BV = P.basta_marknadsvillkor, S = P.samla_dyra_lan;
    const rader = [];
    const lagg = (id, post, fore, efter, kr, varfor) => {
      if (Math.round(kr) !== 0) rader.push({ id, post, fore, efter, kr: Math.round(kr), varfor: varfor.trim() });
    };
    const andel = mal => spannLage ? `Marknadens bästa villkor är ${mal} %. Hur nära du kommer beror på vad banken ser i din ekonomi.` : `Betyget ${b} tar kunden ${b} % av vägen mot bästa marknadsvillkor (${mal} %).`;
    const jmf = (falt, hb) => jamforMedLiknande(p, falt, b, jamforelse, P, hb);

    if (p.bolan_skuld > 0)
      lagg("bolan_ranta", "Bolåneränta", fmtPct(p.bolan_ranta), fmtPct(ny.bolan_ranta),
           p.bolan_skuld * (p.bolan_ranta - ny.bolan_ranta) / 100,
           `${jmf("bolan_ranta")}${andel(BV.bolan_ranta)} På ett bolån på ${fmtKr(p.bolan_skuld)} blir även en liten sänkning mycket pengar.`);

    const flyttatPrivat = p.privatlan_skuld > 0 && ny.privatlan_skuld === 0;
    const flyttatKort = p.kreditkort_skuld > 0 && ny.kreditkort_skuld === 0;
    const flyttVarfor = (namn, ranta) => `${namn} kostar ${ranta} % mot bolånets ${+ny.bolan_ranta.toFixed(2)} %. Efter flytten blir belåningsgraden ${ny.belaningsgrad} %, under taket ${S.max_belaningsgrad} % för tilläggslån${spannLage ? "" : `, och betyget ${b} räcker för att banken ska godta det`}. Som en del av bolånet blir räntan dessutom avdragsgill (privatlån och kortskulder ger inget ränteavdrag från 2026).`;
    if (flyttatPrivat) {
      lagg("privatlan_flytt", `Privatlån (${fmtKr(p.privatlan_skuld)}) flyttat till bolånet`, fmtPct(p.privatlan_ranta), fmtPct(ny.bolan_ranta),
           p.privatlan_skuld * (p.privatlan_ranta - ny.bolan_ranta) / 100, flyttVarfor("Privatlånet", p.privatlan_ranta));
    } else if (p.privatlan_skuld > 0) {
      lagg("privatlan_ranta", "Privatlåneränta", fmtPct(p.privatlan_ranta), fmtPct(ny.privatlan_ranta),
           p.privatlan_skuld * (p.privatlan_ranta - ny.privatlan_ranta) / 100, `${jmf("privatlan_ranta")}${andel(BV.privatlan_ranta)}`);
    }
    if (p.billan_skuld > 0)
      lagg("billan_ranta", "Billåneränta", fmtPct(p.billan_ranta), fmtPct(ny.billan_ranta),
           p.billan_skuld * (p.billan_ranta - ny.billan_ranta) / 100, `${jmf("billan_ranta")}${andel(BV.billan_ranta)}`);
    if (flyttatKort) {
      lagg("kreditkort_flytt", `Kortskuld (${fmtKr(p.kreditkort_skuld)}) flyttad till bolånet`, fmtPct(p.kreditkort_ranta), fmtPct(ny.bolan_ranta),
           p.kreditkort_skuld * (p.kreditkort_ranta - ny.bolan_ranta) / 100, flyttVarfor("Kortskulden", p.kreditkort_ranta));
    } else if (p.kreditkort_skuld > 0) {
      lagg("kreditkort_ranta", "Kreditkortsränta", fmtPct(p.kreditkort_ranta), fmtPct(ny.kreditkort_ranta),
           p.kreditkort_skuld * (p.kreditkort_ranta - ny.kreditkort_ranta) / 100,
           `${jmf("kreditkort_ranta")}Skulden är ${fmtKr(p.kreditkort_skuld)}, så vinsten i kronor blir begränsad.`);
    }

    const avdragDiff = ranteavdrag(avdragsgillRanta(ny), P, ny) - ranteavdrag(avdragsgillRanta(p), P, p);
    lagg("ranteavdrag", avdragDiff >= 0 ? "Större ränteavdrag (dyra lån blir avdragsgilla i bolånet)" : "Mindre ränteavdrag (följd av lägre ränta)",
         fmtKr(ranteavdrag(avdragsgillRanta(p), P, p)), fmtKr(ranteavdrag(avdragsgillRanta(ny), P, ny)),
         ranteavdrag(avdragsgillRanta(ny), P, ny) - ranteavdrag(avdragsgillRanta(p), P, p),
         "Från 2026 ger bara bolån och billån ränteavdrag: 30 % av räntan (21 % på det som överstiger 100 000 kr per person). Privatlån och kreditkort ger inget avdrag. När räntan på bolån och billån sjunker krymper avdraget, så en del av räntevinsten äts upp. Lån som flyttas in i bolånet blir däremot avdragsgilla.");

    const tk = p.total_kostnad, ntk = ny.total_kostnad;
    const harLan = x => x.kreditkort_skuld + x.privatlan_skuld + x.billan_skuld > 0;
    const aviFore = harLan(p) ? tk.aviavgifter_ar : 0, aviEfter = harLan(ny) ? ntk.aviavgifter_ar : 0;
    lagg("aviavgifter_ar", "Aviavgifter", fmtKr(aviFore) + "/år", fmtKr(aviEfter) + "/år", aviFore - aviEfter,
         aviEfter === 0 && flyttatPrivat ? "Aviavgiften försvinner helt när privatlånet flyttas in i bolånet."
         : "Aviavgifter är rena administrationsavgifter som banker ofta sänker eller tar bort för att vinna en kund.");
    if (p.kreditkort_limit > 0)
      lagg("kreditkort_arsavgift", "Kreditkortets årsavgift", fmtKr(tk.kreditkort_arsavgift), fmtKr(ntk.kreditkort_arsavgift),
           tk.kreditkort_arsavgift - ntk.kreditkort_arsavgift,
           spannLage ? "Banker ger ofta avgiftsfritt eller billigare kort till kunder som flyttar sitt bolån." : "Banker ger ofta avgiftsfritt eller billigare kort till kunder som flyttar sitt bolån, mer ju högre betyg.");
    if (p.fondsparande_totalt > 0)
      lagg("fondavgift", "Fondavgift", fmtPct(p.fondavgift), fmtPct(ny.fondavgift),
           p.fondsparande_totalt * (p.fondavgift - ny.fondavgift) / 100,
           `${jmf("fondavgift")}Billiga indexfonder kostar runt ${BV.fondavgift} %, och med ${fmtKr(p.fondsparande_totalt)} i fonder märks varje tiondels procent.`);
    if (p.handelsvolym_ar > 0 && tk.courtage_sats != null) {
      const s = tk.courtage_sats;
      lagg("courtage_sats", "Courtage", fmtPct(s), fmtPct(ntk.courtage_sats),
           p.handelsvolym_ar * (s - ntk.courtage_sats) / 100,
           `Kunden handlar för ${fmtKr(p.handelsvolym_ar)} per år med ${s} % courtage` +
           (s >= 0.2 ? ", en dyr courtageklass." : s >= 0.1 ? ", en medeldyr courtageklass." : ", redan en billig courtageklass.") +
           (spannLage ? ` Med mer affär hos banken går det att få en lägre klass (bästa ${BV.courtage_sats} %).` : ` Med högre betyg och mer affär hos banken går det att få en lägre klass (bästa ${BV.courtage_sats} %).`));
    }
    if (p.sparande_totalt > 0) {
      const sparText = P.sparande.metod === "mot_basta" && BV.sparranta != null
        ? `Vem som helst kan få runt ${BV.sparranta} % på ett sparkonto med insättningsgaranti, oavsett betyg. Ränteintäkten beskattas med 30 %.`
        : "Banker höjer gärna sparräntan för att få hela kundens ekonomi. Ränteintäkten beskattas med 30 %.";
      lagg("sparranta", "Sparränta (efter skatt)", fmtPct(p.sparranta), fmtPct(ny.sparranta), sparIntaktAr(ny, P) - sparIntaktAr(p, P),
           `${jmf("sparranta", true)}${sparText}`);
    }
    return rader;
  }

  function sammanfattning(r) {
    const plus = r.specifikation.filter(x => x.kr > 0);
    const storst = [...plus].sort((a, b) => b.kr - a.kr).slice(0, 2);
    if (!storst.length) return "Ingen besparing hittades.";
    const andel = Math.round(storst.reduce((s, x) => s + x.kr, 0) / plus.reduce((s, x) => s + x.kr, 0) * 100);
    return `De största posterna är ${storst.map(x => `${x.post.charAt(0).toLowerCase() + x.post.slice(1)} (+${Math.round(x.kr).toLocaleString("sv-SE")} kr)`).join(" och ")}, som står för ${andel} % av förbättringarna.`;
  }

  // ---------------------------------------------------------------------------
  // 7. Storbank (paket) mot specialister (unbundling) – nytt i 1.1
  // ---------------------------------------------------------------------------
  function scenarier(p, P, idag, specialist, fIn) {
    if (!P.relation) return null;
    const mal = malStorbank(p, P);
    const sb = nyttErbjudande(p, P, mal, idag, fIn);
    const vSb = vinst(p, sb.profil, P);
    const vSp = specialist.vinst;
    const villkor = x => ({ bolan_ranta: x.bolan_ranta, privatlan_ranta: x.privatlan_ranta, billan_ranta: x.billan_ranta,
      sparranta: x.sparranta, fondavgift: x.fondavgift, courtage_sats: x.total_kostnad.courtage_sats });
    return {
      specialister: { namn: "Varje produkt hos den bästa specialisten", vinst_ar: Math.round(vSp), vinst_manad: Math.round(vSp / 12), nya_villkor: villkor(specialist.profil) },
      storbank_helkund: { namn: "Hela relationen hos en storbank", vinst_ar: Math.round(vSb), vinst_manad: Math.round(vSb / 12),
        relationsrabatt: mal._relationsrabatt, nya_villkor: villkor(sb.profil), atgarder: sb.atgarder },
      basta: vSp >= vSb ? "specialister" : "storbank_helkund",
      skillnad_ar: Math.round(Math.abs(vSp - vSb)),
      tolkning: vSp > vSb
        ? `Att dela upp relationen ger ${fmtKr(vSp - vSb)} mer per år. Vill en storbank behålla hela relationen behöver den matcha det.`
        : `Hela relationen hos en storbank ger ${fmtKr(vSb - vSp)} mer per år, tack vare relationsrabatten på bolånet.`
    };
  }


  // ---------------------------------------------------------------------------
  // 8. Vad relationen är värd för banken – nytt i 1.2
  // ---------------------------------------------------------------------------
  // Bankens intjäning i dag, före bankens egna kostnader, som ett spann [lag, hog].
  function bankvarde(p, P, pensionKapital) {
    const V = P.bankvarde; if (!V) return null;
    const delar = [];
    const rad = (post, lag, hog, hur) => { lag = Math.max(0, lag); hog = Math.max(lag, hog); if (hog >= 1) delar.push({ post, lag: Math.round(lag), hog: Math.round(hog), hur }); };
    if (p.bolan_skuld > 0)
      rad("Bolån", p.bolan_skuld * (p.bolan_ranta - V.bolan_finansiering[1]) / 100, p.bolan_skuld * (p.bolan_ranta - V.bolan_finansiering[0]) / 100,
          `din ränta ${fmtPct(p.bolan_ranta)} minus bankens finansiering ${fmtPct(V.bolan_finansiering[0])}–${fmtPct(V.bolan_finansiering[1])}`);
    if (p.sparande_totalt > 0)
      rad("Sparande", p.sparande_totalt * (V.inlaning_varde[0] - (p.sparranta ?? 0)) / 100, p.sparande_totalt * (V.inlaning_varde[1] - (p.sparranta ?? 0)) / 100,
          `banken lånar ut eller placerar pengarna till ca ${fmtPct(V.inlaning_varde[0])}–${fmtPct(V.inlaning_varde[1])} och ger dig ${fmtPct(p.sparranta ?? 0)}`);
    if (p.fondsparande_totalt > 0)
      rad("Fonder", p.fondsparande_totalt * (p.fondavgift ?? 0) * V.fond_andel[0] / 100, p.fondsparande_totalt * (p.fondavgift ?? 0) * V.fond_andel[1] / 100,
          `${Math.round(V.fond_andel[0] * 100)}–${Math.round(V.fond_andel[1] * 100)} % av fondavgiften stannar hos banken`);
    if (p.handelsvolym_ar > 0 && p.total_kostnad.courtage_sats != null)
      rad("Courtage", p.handelsvolym_ar * p.total_kostnad.courtage_sats / 100, p.handelsvolym_ar * p.total_kostnad.courtage_sats / 100, "courtage på dina affärer");
    if (p.privatlan_skuld > 0)
      rad("Privatlån", p.privatlan_skuld * (p.privatlan_ranta - V.privatlan_kostnad[1]) / 100, p.privatlan_skuld * (p.privatlan_ranta - V.privatlan_kostnad[0]) / 100,
          `räntan minus finansiering och kreditförluster (${fmtPct(V.privatlan_kostnad[0])}–${fmtPct(V.privatlan_kostnad[1])})`);
    if (p.billan_skuld > 0)
      rad("Billån", p.billan_skuld * (p.billan_ranta - V.billan_kostnad[1]) / 100, p.billan_skuld * (p.billan_ranta - V.billan_kostnad[0]) / 100,
          `räntan minus finansiering (${fmtPct(V.billan_kostnad[0])}–${fmtPct(V.billan_kostnad[1])})`);
    if (p.kreditkort_skuld > 0 || p.kreditkort_limit > 0) {
      const r = p.kreditkort_skuld * (p.kreditkort_ranta ?? 0) / 100, avg = p.kreditkort_limit > 0 ? (p.total_kostnad.kreditkort_arsavgift || 0) : 0;
      rad("Kreditkort", r - p.kreditkort_skuld * V.kreditkort_kostnad[1] / 100 + avg, r - p.kreditkort_skuld * V.kreditkort_kostnad[0] / 100 + avg, "kortränta och årsavgift");
    }
    const avi = p.kreditkort_skuld + p.privatlan_skuld + p.billan_skuld > 0 ? (p.total_kostnad.aviavgifter_ar || 0) : 0;
    if (avi > 0) rad("Aviavgifter", avi, avi, "avgifter på dina lån");
    if (pensionKapital > 0 && V.pension_andel)
      rad("Pension", pensionKapital * V.pension_andel[0] / 100, pensionKapital * V.pension_andel[1] / 100,
          `banken behåller ca ${fmtPct(V.pension_andel[0])}–${fmtPct(V.pension_andel[1])} av kapitalet per år i avgifter`);
    rad("Vardagsbank och kort", V.vardagsbank_kr[0], V.vardagsbank_kr[1], "kontoavgifter, kortintäkter och betalningar");
    const lag = delar.reduce((s, d) => s + d.lag, 0), hog = delar.reduce((s, d) => s + d.hog, 0);
    return { ar: { lag, hog }, delar, forvarvskostnad: { lag: V.forvarvskostnad_kr[0], hog: V.forvarvskostnad_kr[1] } };
  }

  // Det banken avstår när du får bättre villkor (före skatt, utan ränteavdrag).
  function avstaende(p, ny) {
    const ranta = x => x.bolan_skuld * (x.bolan_ranta ?? 0) / 100 + x.privatlan_skuld * (x.privatlan_ranta ?? 0) / 100
      + x.billan_skuld * (x.billan_ranta ?? 0) / 100 + x.kreditkort_skuld * (x.kreditkort_ranta ?? 0) / 100;
    const avg = x => (x.kreditkort_skuld + x.privatlan_skuld + x.billan_skuld > 0 ? x.total_kostnad.aviavgifter_ar : 0)
      + (x.kreditkort_limit > 0 ? x.total_kostnad.kreditkort_arsavgift : 0)
      + x.fondsparande_totalt * (x.fondavgift ?? 0) / 100 + (x.handelsvolym_ar || 0) * (x.total_kostnad.courtage_sats ?? 0) / 100;
    const spar = x => x.sparande_totalt * (x.sparranta ?? 0) / 100;
    return ranta(p) + avg(p) - ranta(ny) - avg(ny) + spar(ny) - spar(p);
  }

  // Version 1.2: inget betyg i resultatet, i stället ett spann mellan en vanlig förhandling och nära marknadens bästa.
  function beraknaSpann(p, P, idag, opt) {
    const SP = P.spann;
    const lag = nyttErbjudande(p, P, null, idag, SP.lag);
    const hog = nyttErbjudande(p, P, null, idag, SP.hog);
    const vL = vinst(p, lag.profil, P), vH = vinst(p, hog.profil, P);
    const radL = specifikation(p, lag.profil, null, null, P, true), radH = specifikation(p, hog.profil, null, null, P, true);
    const ids = [...new Set(radH.map(r => r.id).concat(radL.map(r => r.id)))];
    const spec = ids.map(id => {
      const h = radH.find(r => r.id === id), l = radL.find(r => r.id === id), bas = h || l;
      return { id, post: bas.post, fore: bas.fore, efter_lag: l ? l.efter : bas.fore, efter_hog: h ? h.efter : bas.fore,
        kr_lag: l ? l.kr : 0, kr_hog: h ? h.kr : 0, varfor: bas.varfor };
    });
    const efterBindning = (res) => {
      if (!res.vantande) return null;
      const senare = klona(res.profil); senare.bolan_ranta = res.vantande.bolan_ranta;
      return totalKostnadAr(res.profil, P) - totalKostnadAr(senare, P);
    };
    const ebL = efterBindning(lag), ebH = efterBindning(hog);
    const bv = bankvarde(p, P, tal(opt.pensionKapital) || 0);
    const avL = avstaende(p, lag.profil), avH = avstaende(p, hog.profil);
    const r = {
      id: p.id ?? null,
      modellversion: P.version,
      vinst_spann: { lag: Math.round(vL), hog: Math.round(vH), lag_manad: Math.round(vL / 12), hog_manad: Math.round(vH / 12) },
      total_vinst_ar: Math.round((vL + vH) / 2),
      total_vinst_manad: Math.round((vL + vH) / 24),
      kostnad_fore_ar: Math.round(totalKostnadAr(p, P)),
      vinst_efter_bindning: hog.vantande ? { fran: hog.vantande.slut, extra_lag: Math.round(ebL || 0), extra_hog: Math.round(ebH || 0) } : null,
      specifikation: spec.filter(s => s.kr_lag !== 0 || s.kr_hog !== 0),
      atgarder: hog.atgarder,
      noteringar: hog.noteringar,
      uppskattade_varden: p.uppskattade_varden,
      nya_villkor: { lag: lag.profil, hog: hog.profil },
      bankvarde: bv ? Object.assign(bv, {
        avstar: { lag: Math.round(avL), hog: Math.round(avH) },
        kvar: { lag: Math.round(bv.ar.lag - avH), hog: Math.round(bv.ar.hog - avL) }
      }) : null
    };
    delete r.nya_villkor.lag.uppskattade_varden; delete r.nya_villkor.hog.uppskattade_varden;
    r.scenarier = scenarier(p, P, idag, { profil: hog.profil, vinst: vH }, SP.hog);
    const top = [...r.specifikation].filter(x => x.kr_hog > 0).sort((a, b) => b.kr_hog - a.kr_hog).slice(0, 2);
    r.sammanfattning = top.length ? `Mest att hämta på ${top.map(x => x.post.charAt(0).toLowerCase() + x.post.slice(1)).join(" och ")}.` : "Ingen förbättring hittades.";
    return r;
  }

  // ---------------------------------------------------------------------------
  // 9. Huvudfunktion
  // ---------------------------------------------------------------------------
  /**
   * @param {object} profil  Profil med nycklar från top10_kunddata.json (fält får saknas).
   * @param {object} [alternativ]
   * @param {object} [alternativ.parametrar]  Egna parametrar (samma format som parametrar.json).
   * @param {object[]} [alternativ.jamforelseProfiler]  Andra profiler att jämföra med, t.ex. profiles.json.
   * @param {Date|string} [alternativ.idag]  Beräkningsdatum (för bunden ränta). Standard: i dag.
   * @param {number} [alternativ.pensionKapital]  Pensionskapital i kr, används bara i bankens värde (1.2).
   */
  function beraknaBesparing(profil, alternativ) {
    const opt = alternativ || {};
    const P = opt.parametrar || PARAMETRAR;
    const idag = opt.idag ? new Date(opt.idag) : new Date();
    const p = kompletteraProfil(profil, P);
    if (P.spann && P.spann.metod === "spann") return beraknaSpann(p, P, idag, opt);
    const jamforelse = (opt.jamforelseProfiler || []).map(q => {
      const k = kompletteraProfil(q, P); k._betyg = betyg(k, P); return k;
    });
    const { profil: ny, betyg: b, atgarder, noteringar, vantande } = nyttErbjudande(p, P, null, idag);
    const kostnadFore = totalKostnadAr(p, P), kostnadEfter = totalKostnadAr(ny, P);
    const merSparranta = sparIntaktAr(ny, P) - sparIntaktAr(p, P);
    const totalVinst = kostnadFore - kostnadEfter + merSparranta;

    let vinstEfterBindning = null;
    if (vantande) {
      const senare = klona(ny); senare.bolan_ranta = vantande.bolan_ranta;
      vinstEfterBindning = { fran: vantande.slut, bolan_ranta: vantande.bolan_ranta,
        extra_ar: Math.round(totalKostnadAr(ny, P) - totalKostnadAr(senare, P)) };
    }

    const r = {
      id: p.id ?? null,
      modellversion: P.version || "1.0",
      betyg: b,
      kostnad_fore_ar: Math.round(kostnadFore),
      kostnad_efter_ar: Math.round(kostnadEfter),
      kostnad_fore_manad: Math.round(kostnadFore / 12),
      kostnad_efter_manad: Math.round(kostnadEfter / 12),
      lagre_kostnad_ar: Math.round(kostnadFore - kostnadEfter),
      mer_sparranta_ar: Math.round(merSparranta),
      total_vinst_ar: Math.round(totalVinst),
      total_vinst_manad: Math.round(totalVinst / 12),
      vinst_efter_bindning: vinstEfterBindning,
      betyg_delar: betygDelar(p, P),
      specifikation: specifikation(p, ny, b, jamforelse, P),
      atgarder,
      noteringar,
      uppskattade_varden: p.uppskattade_varden,
      nya_villkor: {
        bolan_ranta: ny.bolan_ranta, privatlan_ranta: ny.privatlan_ranta, billan_ranta: ny.billan_ranta,
        kreditkort_ranta: ny.kreditkort_ranta, sparranta: ny.sparranta, fondavgift: ny.fondavgift,
        aviavgifter_ar: ny.total_kostnad.aviavgifter_ar, kreditkort_arsavgift: ny.total_kostnad.kreditkort_arsavgift,
        courtage_sats: ny.total_kostnad.courtage_sats
      }
    };
    r.scenarier = scenarier(p, P, idag, { profil: ny, vinst: totalVinst });
    r.sammanfattning = sammanfattning(r);
    return r;
  }

  return {
    PARAMETRAR,
    franFormular,
    kompletteraProfil,
    betyg,
    betygDelar,
    nyttErbjudande,
    relationsrabatt,
    totalKostnadAr,
    bankvarde,
    beraknaBesparing
  };
});
