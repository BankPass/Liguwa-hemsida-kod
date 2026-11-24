// GENERERAD från schema/passport.json av backend/scripts/build-schema.ts (npm run schema:build).
// Ändra inte här – ändra schema/passport.json och bygg om.
export default {
  "$comment": "Den ENDA källan till passets fält, delad av backend och kundsidan. Efter ändring: npm run schema:build (skapar frontend/app/js/passport-schema.js).",
  "version": 1,
  "tiers": [
    {
      "id": "tier1",
      "title": "Grunduppgifter",
      "kicker": "Krävs för ett indikativt erbjudande",
      "required": true
    },
    {
      "id": "tier2",
      "title": "Mer om din ekonomi",
      "kicker": "Valfritt",
      "required": false
    },
    {
      "id": "tier3",
      "title": "Bra att ha",
      "kicker": "Valfritt",
      "required": false
    }
  ],
  "sections": [
    {
      "id": "bolan",
      "tier": "tier1",
      "title": "Bolån",
      "step": "Bolån",
      "intro": "Lägg in varje lånedel för sig. Uppgifterna finns på ditt årsbesked eller i bankens app.",
      "fields": [
        {
          "key": "mortgage.parts",
          "label": "Lånedelar",
          "type": "list",
          "required": true,
          "minItems": 1,
          "itemLabel": "Lånedel",
          "addLabel": "+ Lägg till lånedel",
          "columns": [
            {
              "key": "amount",
              "label": "Belopp",
              "type": "money",
              "required": true,
              "min": 1,
              "max": 50000000
            },
            {
              "key": "rate",
              "label": "Ränta",
              "type": "rate",
              "required": true
            },
            {
              "key": "bank",
              "label": "Bank",
              "type": "text",
              "required": true,
              "maxLength": 60,
              "placeholder": "T.ex. din nuvarande bank"
            },
            {
              "key": "binding",
              "label": "Bindningstid",
              "type": "select",
              "required": true,
              "options": [
                {
                  "v": "rorlig",
                  "l": "Rörlig (3 mån)"
                },
                {
                  "v": "1",
                  "l": "1 år"
                },
                {
                  "v": "2",
                  "l": "2 år"
                },
                {
                  "v": "3",
                  "l": "3 år"
                },
                {
                  "v": "5",
                  "l": "5 år"
                },
                {
                  "v": "10",
                  "l": "10 år"
                }
              ]
            },
            {
              "key": "endDate",
              "label": "Villkorsändringsdag / slutdatum",
              "type": "date",
              "required": true,
              "future": true,
              "help": "Dagen då räntan sätts om eller bindningstiden tar slut."
            },
            {
              "key": "amortization",
              "label": "Amortering per månad",
              "type": "money",
              "required": true,
              "min": 0,
              "max": 500000,
              "help": "Skriv 0 om du inte amorterar."
            },
            {
              "key": "ownership",
              "label": "Vem äger lånet?",
              "type": "radio",
              "required": true,
              "options": [
                {
                  "v": "self",
                  "l": "Bara jag"
                },
                {
                  "v": "joint",
                  "l": "Gemensamt med partner"
                }
              ],
              "default": "self"
            },
            {
              "key": "share",
              "label": "Din andel",
              "type": "percent",
              "required": true,
              "min": 1,
              "max": 100,
              "default": 50,
              "showIf": {
                "field": "ownership",
                "equals": "joint"
              },
              "help": "Hur stor del av lånet som är ditt."
            },
            {
              "key": "discount",
              "label": "Rabatt på räntan i dag",
              "type": "rate",
              "required": false,
              "max": 5,
              "help": "Valfritt. Rabatten du har från listräntan, i procentenheter. Står ofta i bankens app.",
              "placeholder": "t.ex. 0,85"
            }
          ],
          "doc": {
            "label": "Årsbesked eller lånebesked"
          }
        }
      ]
    },
    {
      "id": "bostad",
      "tier": "tier1",
      "title": "Bostad",
      "step": "Bostad",
      "intro": "Bostaden som bolånet gäller.",
      "fields": [
        {
          "key": "home.type",
          "label": "Typ av bostad",
          "type": "radio",
          "required": true,
          "options": [
            {
              "v": "villa",
              "l": "Villa"
            },
            {
              "v": "bostadsratt",
              "l": "Bostadsrätt"
            },
            {
              "v": "radhus",
              "l": "Radhus"
            },
            {
              "v": "fritidshus",
              "l": "Fritidshus"
            }
          ]
        },
        {
          "key": "home.city",
          "label": "Ort",
          "type": "text",
          "required": true,
          "maxLength": 60,
          "placeholder": "T.ex. Lund"
        },
        {
          "key": "home.value",
          "label": "Bostadens värde",
          "type": "money",
          "required": true,
          "min": 100000,
          "max": 200000000,
          "help": "Ungefär vad bostaden skulle säljas för i dag.",
          "doc": {
            "label": "Värdering eller mäklarutlåtande"
          }
        },
        {
          "key": "home.postalCode",
          "label": "Postnummer",
          "type": "text",
          "required": false,
          "maxLength": 6,
          "inputmode": "numeric",
          "pattern": {
            "regex": "^\\d{3}\\s?\\d{2}$",
            "flags": ""
          },
          "patternMsg": "Skriv postnumret med fem siffror, t.ex. 222 22.",
          "placeholder": "T.ex. 222 22",
          "help": "Valfritt."
        },
        {
          "key": "home.monthlyCost",
          "label": "Boendekostnad per månad",
          "type": "money",
          "required": false,
          "min": 0,
          "max": 200000,
          "suffix": "kr/mån",
          "help": "Valfritt. Avgiften till föreningen eller driftkostnaden för huset (el, vatten, värme)."
        }
      ],
      "derived": [
        "ltv"
      ]
    },
    {
      "id": "inkomst",
      "tier": "tier1",
      "title": "Inkomst och anställning",
      "step": "Inkomst",
      "intro": "Bara din egen inkomst. Din partners inkomst fyller din partner i själv.",
      "fields": [
        {
          "key": "income.ownGrossYearly",
          "label": "Din bruttoinkomst per år",
          "type": "money",
          "required": true,
          "min": 0,
          "max": 100000000,
          "help": "Lön före skatt, inklusive fasta tillägg.",
          "doc": {
            "label": "Inkomstdeklaration eller årsbesked"
          }
        },
        {
          "key": "employment.type",
          "label": "Anställning",
          "type": "select",
          "required": true,
          "options": [
            {
              "v": "tillsvidare",
              "l": "Tillsvidareanställd (fast)"
            },
            {
              "v": "visstid",
              "l": "Visstidsanställd"
            },
            {
              "v": "foretagare",
              "l": "Egen företagare"
            },
            {
              "v": "pension",
              "l": "Pensionär"
            },
            {
              "v": "student",
              "l": "Student"
            },
            {
              "v": "annat",
              "l": "Annat"
            }
          ]
        },
        {
          "key": "income.other",
          "label": "Andra inkomster",
          "type": "list",
          "required": false,
          "minItems": 0,
          "itemLabel": "Inkomst",
          "addLabel": "+ Lägg till annan inkomst",
          "note": "Valfritt. T.ex. hyresintäkter, kapitalinkomster eller pension.",
          "columns": [
            {
              "key": "type",
              "label": "Typ",
              "type": "select",
              "required": true,
              "options": [
                {
                  "v": "hyra",
                  "l": "Hyra"
                },
                {
                  "v": "kapital",
                  "l": "Kapitalinkomst"
                },
                {
                  "v": "pension",
                  "l": "Pension"
                },
                {
                  "v": "bidrag",
                  "l": "Bidrag"
                },
                {
                  "v": "annat",
                  "l": "Annat"
                }
              ]
            },
            {
              "key": "monthly",
              "label": "Belopp per månad",
              "type": "money",
              "required": true,
              "min": 0,
              "max": 10000000
            }
          ]
        }
      ],
      "derived": [
        "householdGross"
      ]
    },
    {
      "id": "hushall",
      "tier": "tier1",
      "title": "Hushåll",
      "step": "Hushåll",
      "intro": "Hur många ni är i hushållet. Det påverkar bankens kalkyl för levnadskostnader.",
      "fields": [
        {
          "key": "household.adults",
          "label": "Vuxna i hushållet",
          "type": "int",
          "required": true,
          "min": 1,
          "max": 8
        },
        {
          "key": "household.children",
          "label": "Barn i hushållet",
          "type": "int",
          "required": true,
          "min": 0,
          "max": 15,
          "help": "Barn under 18 år som bor hos dig, helt eller delvis."
        }
      ],
      "derived": [
        "coBorrower"
      ]
    },
    {
      "id": "skulder",
      "tier": "tier1",
      "title": "Övriga skulder",
      "step": "Skulder",
      "intro": "Andra lån och krediter än bolånet, till exempel privatlån, kortkrediter och CSN.",
      "fields": [
        {
          "key": "debts",
          "label": "Övriga skulder",
          "type": "list",
          "required": true,
          "minItems": 0,
          "gate": "Har du andra skulder än bolånet?",
          "itemLabel": "Skuld",
          "addLabel": "+ Lägg till skuld",
          "columns": [
            {
              "key": "type",
              "label": "Typ",
              "type": "select",
              "required": true,
              "options": [
                {
                  "v": "blanco",
                  "l": "Privatlån (blanco)"
                },
                {
                  "v": "kort",
                  "l": "Kort eller kredit"
                },
                {
                  "v": "billan",
                  "l": "Billån"
                },
                {
                  "v": "csn",
                  "l": "CSN-lån"
                },
                {
                  "v": "annat",
                  "l": "Annat"
                }
              ]
            },
            {
              "key": "lender",
              "label": "Långivare",
              "type": "text",
              "required": true,
              "maxLength": 60
            },
            {
              "key": "balance",
              "label": "Skuld kvar",
              "type": "money",
              "required": true,
              "min": 0,
              "max": 20000000
            },
            {
              "key": "monthly",
              "label": "Kostnad per månad",
              "type": "money",
              "required": true,
              "min": 0,
              "max": 500000
            },
            {
              "key": "limit",
              "label": "Limit",
              "type": "money",
              "required": false,
              "min": 0,
              "max": 20000000,
              "help": "Bara för kort och krediter. Hur mycket du får använda."
            }
          ]
        },
        {
          "key": "debts.guarantees",
          "label": "Har du gått i borgen för någon?",
          "type": "yesno",
          "required": false,
          "help": "Valfritt. Till exempel för ett barns bostadslån eller ett företag."
        },
        {
          "key": "debts.guaranteesAmount",
          "label": "Borgensbelopp",
          "type": "money",
          "required": false,
          "min": 0,
          "max": 100000000,
          "showIf": {
            "field": "debts.guarantees",
            "equals": true
          },
          "help": "Ungefär hur mycket borgen gäller."
        }
      ]
    },
    {
      "id": "investeringar",
      "tier": "tier1",
      "title": "Investeringar",
      "step": "Investeringar",
      "layout": "wide",
      "optional": true,
      "intro": "Frivilligt. Fonder, aktier och annat sparande på ISK, kapitalförsäkring eller depå. Det du har här kan ge dig bättre villkor på bolånet.",
      "fields": [
        {
          "key": "investments",
          "label": "Investeringar",
          "type": "assets",
          "required": false,
          "asset": {
            "noun": "investering",
            "nounPl": "investeringar",
            "addLabel": "Lägg till investering",
            "nameKey": "provider",
            "nameLabel": "Var har du det?",
            "namePlaceholder": "T.ex. Avanza",
            "suggestions": [
              "Avanza",
              "Nordnet",
              "SEB",
              "Swedbank",
              "Handelsbanken",
              "Nordea",
              "Danske Bank",
              "Länsförsäkringar",
              "Skandia",
              "SPP",
              "Lysa",
              "Folksam",
              "Sparbanken",
              "Montrose"
            ],
            "valueLabel": "Värde i dag",
            "valueHelp": "Ungefär räcker. Du ser det i appen hos banken eller mäklaren.",
            "monthlyKey": "monthlySaving",
            "bar": true,
            "nameJoin": "hos",
            "countsAsFree": {
              "notKinds": [
                "ips"
              ]
            },
            "kinds": [
              {
                "v": "isk",
                "l": "Investeringssparkonto (ISK)",
                "short": "ISK",
                "desc": "Det vanligaste för fonder och aktier",
                "icon": "chart"
              },
              {
                "v": "kf",
                "l": "Kapitalförsäkring (KF)",
                "short": "KF",
                "desc": "Sparande i försäkringsform, ofta via bank eller försäkringsbolag",
                "icon": "umbrella"
              },
              {
                "v": "depa",
                "l": "Aktie- och fonddepå",
                "short": "Depå",
                "desc": "Vanlig depå där du skattar på vinsten",
                "icon": "briefcase"
              },
              {
                "v": "fondkonto",
                "l": "Fondkonto",
                "short": "Fondkonto",
                "desc": "Fonder direkt hos en bank eller ett fondbolag",
                "icon": "pie"
              },
              {
                "v": "ips",
                "l": "Privat pensionssparande (IPS)",
                "short": "IPS",
                "desc": "Eget pensionssparande utanför jobbet",
                "icon": "hourglass"
              },
              {
                "v": "krypto",
                "l": "Kryptotillgångar",
                "short": "Krypto",
                "desc": "T.ex. bitcoin hos en kryptobörs",
                "icon": "coin"
              },
              {
                "v": "annat",
                "l": "Annat",
                "short": "Annat",
                "desc": "Något som inte passar ovan",
                "icon": "dots",
                "neuter": true
              }
            ],
            "details": [
              {
                "key": "monthlySaving",
                "label": "Månadssparande",
                "type": "money",
                "required": false,
                "min": 0,
                "max": 10000000,
                "suffix": "kr/mån",
                "help": "Hur mycket du sätter in varje månad, om du sparar regelbundet."
              },
              {
                "key": "holdings",
                "label": "Vad innehåller kontot?",
                "type": "chips",
                "required": false,
                "options": [
                  {
                    "v": "fonder",
                    "l": "Fonder"
                  },
                  {
                    "v": "aktier",
                    "l": "Aktier"
                  },
                  {
                    "v": "rantor",
                    "l": "Räntor/obligationer"
                  },
                  {
                    "v": "blandat",
                    "l": "Blandat"
                  },
                  {
                    "v": "vet_ej",
                    "l": "Vet inte"
                  }
                ]
              },
              {
                "key": "fundFeePct",
                "label": "Ungefärlig fondavgift",
                "type": "percent",
                "required": false,
                "min": 0,
                "max": 3,
                "suffix": "% per år",
                "help": "Står i fondens faktablad. Hoppa över om du inte vet.",
                "showIf": {
                  "anyOf": [
                    {
                      "field": "holdings",
                      "isEmpty": true
                    },
                    {
                      "field": "holdings",
                      "includes": "fonder"
                    }
                  ]
                }
              },
              {
                "key": "ownership",
                "label": "Vem äger det?",
                "type": "radio",
                "required": true,
                "options": [
                  {
                    "v": "self",
                    "l": "Bara jag"
                  },
                  {
                    "v": "joint",
                    "l": "Gemensamt med partner"
                  }
                ],
                "default": "self"
              },
              {
                "key": "share",
                "label": "Din andel",
                "type": "percent",
                "required": true,
                "min": 1,
                "max": 100,
                "default": 50,
                "showIf": {
                  "field": "ownership",
                  "equals": "joint"
                },
                "help": "Hur stor del som är din."
              }
            ],
            "doc": {
              "label": "Innehavsrapport eller årsbesked"
            },
            "empty": {
              "title": "Har du sparande i fonder eller aktier?",
              "text": "Lägg till det på några sekunder. Ungefärliga belopp räcker.",
              "quick": [
                "isk",
                "kf",
                "depa",
                "annat"
              ]
            }
          },
          "gate": "Har du investeringar, t.ex. ISK, kapitalförsäkring eller fonder?"
        }
      ]
    },
    {
      "id": "anmarkningar",
      "tier": "tier1",
      "title": "Anmärkningar",
      "step": "Anmärkningar",
      "intro": "Bankerna frågar alltid om detta. Ett ärligt svar gör att erbjudandet håller hela vägen.",
      "fields": [
        {
          "key": "flags.paymentRemarks",
          "label": "Har du betalningsanmärkningar?",
          "type": "yesno",
          "required": true,
          "help": "En anmärkning är en obetald skuld som har registrerats hos ett kreditupplysningsföretag."
        },
        {
          "key": "flags.kronofogden",
          "label": "Har du skulder hos Kronofogden?",
          "type": "yesno",
          "required": true,
          "help": "Du ser det på Mina sidor hos Kronofogden.",
          "doc": {
            "label": "Skärmdump från Kronofogden"
          }
        }
      ]
    },
    {
      "id": "sparkonton",
      "tier": "tier2",
      "title": "Sparkonton och buffert",
      "intro": "Pengar på konton som du kan ta ut när du behöver.",
      "fields": [
        {
          "key": "savings.liquid",
          "label": "Sparkonton",
          "type": "assets",
          "required": false,
          "asset": {
            "noun": "sparkonto",
            "nounPl": "sparkonton",
            "addLabel": "Lägg till sparkonto",
            "nameKey": "provider",
            "nameLabel": "Var har du det?",
            "namePlaceholder": "T.ex. din bank",
            "suggestions": [
              "Avanza",
              "Nordnet",
              "SEB",
              "Swedbank",
              "Handelsbanken",
              "Nordea",
              "Danske Bank",
              "Länsförsäkringar",
              "Skandia",
              "SPP",
              "Lysa",
              "Folksam",
              "Sparbanken",
              "Montrose"
            ],
            "valueLabel": "Saldo i dag",
            "valueHelp": "Ungefär räcker. Du ser det i bankens app.",
            "nameJoin": "hos",
            "countsAsFree": {
              "always": true
            },
            "kinds": [
              {
                "v": "sparkonto",
                "l": "Sparkonto",
                "short": "Sparkonto",
                "desc": "Pengarna går att ta ut när du vill",
                "icon": "vault",
                "neuter": true
              },
              {
                "v": "fastrante",
                "l": "Fasträntekonto",
                "short": "Fasträntekonto",
                "desc": "Fast ränta under en bestämd tid",
                "icon": "clock",
                "neuter": true
              },
              {
                "v": "annat",
                "l": "Annat konto",
                "short": "Konto",
                "desc": "T.ex. ett transaktionskonto du sparar på",
                "icon": "dots",
                "neuter": true
              }
            ],
            "details": [
              {
                "key": "ownership",
                "label": "Vem äger det?",
                "type": "radio",
                "required": true,
                "options": [
                  {
                    "v": "self",
                    "l": "Bara jag"
                  },
                  {
                    "v": "joint",
                    "l": "Gemensamt med partner"
                  }
                ],
                "default": "self"
              },
              {
                "key": "share",
                "label": "Din andel",
                "type": "percent",
                "required": true,
                "min": 1,
                "max": 100,
                "default": 50,
                "showIf": {
                  "field": "ownership",
                  "equals": "joint"
                },
                "help": "Hur stor del som är din."
              }
            ],
            "doc": null,
            "empty": {
              "title": "Har du pengar på sparkonto?",
              "text": "Saldot på dina sparkonton. Ungefär räcker.",
              "quick": [
                "sparkonto",
                "fastrante"
              ]
            }
          }
        },
        {
          "key": "savings.monthly",
          "label": "Sparar du till konto varje månad?",
          "type": "money",
          "required": false,
          "min": 0,
          "max": 10000000,
          "suffix": "kr/mån",
          "help": "Valfritt. Ungefär hur mycket du för över till sparkonto varje månad."
        }
      ],
      "derived": [
        "freeCapital"
      ]
    },
    {
      "id": "pension",
      "tier": "tier2",
      "title": "Pension",
      "intro": "Tjänstepension från jobbet och eget pensionssparande. Allt finns samlat på minpension.se.",
      "fields": [
        {
          "key": "pension.occupational",
          "label": "Pension",
          "type": "assets",
          "required": false,
          "asset": {
            "noun": "pension",
            "nounPl": "pensioner",
            "addLabel": "Lägg till pension",
            "nameKey": "provider",
            "nameLabel": "Vem förvaltar den?",
            "namePlaceholder": "T.ex. Alecta eller AMF",
            "suggestions": [
              "Alecta",
              "AMF",
              "Folksam",
              "Skandia",
              "SPP",
              "SEB",
              "Swedbank",
              "Handelsbanken",
              "Nordea",
              "Länsförsäkringar",
              "Avanza",
              "Nordnet",
              "Movestic",
              "Futur Pension",
              "KPA Pension"
            ],
            "valueLabel": "Kapital i dag",
            "valueHelp": "Står på minpension.se eller hos förvaltaren.",
            "nameJoin": "hos",
            "kinds": [
              {
                "v": "tjanste",
                "l": "Tjänstepension",
                "short": "Tjänstepension",
                "desc": "Från jobbet, t.ex. ITP, SAF-LO eller KAP-KL",
                "icon": "briefcase"
              },
              {
                "v": "privat",
                "l": "Pensionsförsäkring",
                "short": "Pensionsförsäkring",
                "desc": "Äldre eget pensionssparande i försäkring",
                "icon": "umbrella"
              },
              {
                "v": "annat",
                "l": "Annat",
                "short": "Pension",
                "desc": "Något som inte passar ovan",
                "icon": "dots"
              }
            ],
            "details": [
              {
                "key": "movable",
                "label": "Går den att flytta?",
                "type": "select",
                "required": false,
                "options": [
                  {
                    "v": "ja",
                    "l": "Ja"
                  },
                  {
                    "v": "nej",
                    "l": "Nej"
                  },
                  {
                    "v": "vet_ej",
                    "l": "Vet inte"
                  }
                ]
              },
              {
                "key": "fee",
                "label": "Avgift",
                "type": "percent",
                "required": false,
                "min": 0,
                "max": 3,
                "suffix": "% per år",
                "help": "Avgiften förvaltaren tar per år. Står på minpension.se. Hoppa över om du inte vet."
              }
            ],
            "doc": {
              "label": "Utdrag från minpension.se"
            },
            "empty": {
              "title": "Har du tjänstepension?",
              "text": "Det mesta finns samlat på minpension.se.",
              "quick": [
                "tjanste",
                "privat"
              ]
            }
          }
        },
        {
          "key": "pension.private",
          "label": "Övrigt privat pensionssparande",
          "type": "money",
          "required": false,
          "min": 0,
          "max": 1000000000,
          "help": "Valfritt. Har du IPS lägger du hellre in det under Investeringar."
        }
      ]
    },
    {
      "id": "energi",
      "tier": "tier2",
      "title": "Bostadens energiklass",
      "intro": "Många banker ger lägre ränta (gröna bolån) för bostäder med energiklass A eller B.",
      "fields": [
        {
          "key": "home.energyClass",
          "label": "Energiklass",
          "type": "select",
          "required": false,
          "options": [
            {
              "v": "A",
              "l": "A"
            },
            {
              "v": "B",
              "l": "B"
            },
            {
              "v": "C",
              "l": "C"
            },
            {
              "v": "D",
              "l": "D"
            },
            {
              "v": "E",
              "l": "E"
            },
            {
              "v": "F",
              "l": "F"
            },
            {
              "v": "G",
              "l": "G"
            },
            {
              "v": "vet_ej",
              "l": "Vet inte"
            }
          ],
          "help": "Står i bostadens energideklaration.",
          "doc": {
            "label": "Energideklaration"
          }
        }
      ]
    },
    {
      "id": "huvudbank",
      "tier": "tier2",
      "title": "Huvudbank",
      "intro": "Banken där din lön kommer in.",
      "fields": [
        {
          "key": "mainBank",
          "label": "Din huvudbank",
          "type": "text",
          "required": false,
          "maxLength": 60
        },
        {
          "key": "currentPackage",
          "label": "Har du ett bankpaket eller förmåner i dag?",
          "type": "text",
          "required": false,
          "maxLength": 80,
          "placeholder": "T.ex. Premium hos SEB",
          "help": "Valfritt. Så att en ny bank vet vilka förmåner du har i dag."
        }
      ]
    },
    {
      "id": "flytta",
      "tier": "tier2",
      "title": "Vad du vill flytta",
      "intro": "Så att banken vet vad du är intresserad av.",
      "fields": [
        {
          "key": "intent.what",
          "label": "Vad vill du flytta?",
          "type": "chips",
          "required": false,
          "options": [
            {
              "v": "bolan",
              "l": "Bolån"
            },
            {
              "v": "sparande",
              "l": "Sparande"
            },
            {
              "v": "pension",
              "l": "Pension"
            },
            {
              "v": "hela",
              "l": "Hela bankrelationen"
            }
          ]
        },
        {
          "key": "intent.when",
          "label": "När?",
          "type": "select",
          "required": false,
          "options": [
            {
              "v": "nu",
              "l": "Nu"
            },
            {
              "v": "inom_3",
              "l": "Inom 3 månader"
            },
            {
              "v": "vid_villkor",
              "l": "Vid villkorsändringsdagen"
            }
          ]
        }
      ]
    },
    {
      "id": "ovriga_tillgangar",
      "tier": "tier3",
      "title": "Övriga tillgångar",
      "intro": "Fritidshus, fordon eller aktier i ett onoterat bolag.",
      "fields": [
        {
          "key": "otherAssets",
          "label": "Övriga tillgångar",
          "type": "assets",
          "required": false,
          "asset": {
            "noun": "tillgång",
            "nounPl": "tillgångar",
            "addLabel": "Lägg till tillgång",
            "nameKey": "name",
            "nameLabel": "Beskrivning",
            "valueLabel": "Värde",
            "valueHelp": "Ungefär räcker.",
            "nameJoin": "·",
            "kinds": [
              {
                "v": "fastighet",
                "l": "Fritidshus eller annan fastighet",
                "short": "Fastighet",
                "desc": "T.ex. sommarstuga eller en lägenhet du hyr ut",
                "icon": "home",
                "nameLabel": "Ort",
                "namePlaceholder": "T.ex. Visby",
                "nameJoin": "i"
              },
              {
                "v": "fordon",
                "l": "Bil, båt eller annat fordon",
                "short": "Fordon",
                "desc": "Det du äger, inte det du leasar",
                "icon": "car",
                "neuter": true,
                "nameLabel": "Vad är det?",
                "namePlaceholder": "T.ex. Volvo V60 eller segelbåt"
              },
              {
                "v": "onoterat",
                "l": "Aktier i onoterat bolag",
                "short": "Onoterat bolag",
                "desc": "T.ex. ditt eget bolag eller ett familjeföretag",
                "icon": "building",
                "neuter": true,
                "nameLabel": "Bolagets namn",
                "namePlaceholder": "T.ex. Holm Konsult AB",
                "valueLabel": "Ungefärligt värde av din andel"
              },
              {
                "v": "annat",
                "l": "Annan tillgång",
                "short": "Annat",
                "desc": "T.ex. konst, skog eller en fordran",
                "icon": "dots",
                "neuter": true
              }
            ],
            "details": [
              {
                "key": "loan",
                "label": "Lån på fastigheten",
                "type": "money",
                "required": false,
                "min": 0,
                "max": 200000000,
                "kinds": [
                  "fastighet"
                ]
              },
              {
                "key": "rentIncome",
                "label": "Hyresintäkt per månad",
                "type": "money",
                "required": false,
                "min": 0,
                "max": 1000000,
                "suffix": "kr/mån",
                "kinds": [
                  "fastighet"
                ]
              },
              {
                "key": "financed",
                "label": "Finns det lån eller leasing kopplat?",
                "type": "yesno",
                "required": false,
                "kinds": [
                  "fordon"
                ],
                "help": "Själva lånet eller leasingavtalet lägger du in under Billån och leasing.",
                "link": {
                  "href": "#/redigera/billan",
                  "label": "Billån och leasing"
                }
              },
              {
                "key": "ownershipPct",
                "label": "Din ägarandel",
                "type": "percent",
                "required": false,
                "min": 0,
                "max": 100,
                "kinds": [
                  "onoterat"
                ]
              },
              {
                "key": "isOwnCompany",
                "label": "Är det ditt eget bolag?",
                "type": "yesno",
                "required": false,
                "kinds": [
                  "onoterat"
                ],
                "help": "Mer om bolaget kan du lägga in under Eget bolag.",
                "link": {
                  "href": "#/redigera/bolag",
                  "label": "Eget bolag"
                }
              }
            ],
            "doc": null,
            "empty": {
              "title": "Äger du något mer av värde?",
              "text": "Fritidshus, fordon eller aktier i ett onoterat bolag.",
              "quick": [
                "fastighet",
                "fordon",
                "onoterat",
                "annat"
              ]
            }
          }
        }
      ]
    },
    {
      "id": "avgifter",
      "tier": "tier3",
      "title": "Avgifter",
      "intro": "Ungefär vad du betalar i avgifter för fonder och aktiehandel.",
      "fields": [
        {
          "key": "fees.fundYearly",
          "label": "Fondavgifter per år",
          "type": "money",
          "required": false,
          "min": 0,
          "max": 10000000
        },
        {
          "key": "fees.brokerageYearly",
          "label": "Courtage per år",
          "type": "money",
          "required": false,
          "min": 0,
          "max": 10000000,
          "help": "Courtage är avgiften när du köper eller säljer aktier."
        }
      ]
    },
    {
      "id": "kort",
      "tier": "tier3",
      "title": "Kort",
      "fields": [
        {
          "key": "cards",
          "label": "Kort",
          "type": "list",
          "required": false,
          "minItems": 0,
          "itemLabel": "Kort",
          "addLabel": "+ Lägg till kort",
          "columns": [
            {
              "key": "name",
              "label": "Kort",
              "type": "text",
              "required": true,
              "maxLength": 60,
              "placeholder": "T.ex. betalkort, kreditkort"
            },
            {
              "key": "annualFee",
              "label": "Årsavgift",
              "type": "money",
              "required": true,
              "min": 0,
              "max": 100000
            }
          ]
        }
      ]
    },
    {
      "id": "forsakringar",
      "tier": "tier3",
      "title": "Försäkringar",
      "fields": [
        {
          "key": "insurance",
          "label": "Försäkringar",
          "type": "list",
          "required": false,
          "minItems": 0,
          "itemLabel": "Försäkring",
          "addLabel": "+ Lägg till försäkring",
          "columns": [
            {
              "key": "type",
              "label": "Typ",
              "type": "select",
              "required": true,
              "options": [
                {
                  "v": "hem",
                  "l": "Hemförsäkring"
                },
                {
                  "v": "villa",
                  "l": "Villaförsäkring"
                },
                {
                  "v": "liv",
                  "l": "Livförsäkring"
                },
                {
                  "v": "olycksfall",
                  "l": "Olycksfall"
                },
                {
                  "v": "annat",
                  "l": "Annat"
                }
              ]
            },
            {
              "key": "company",
              "label": "Bolag",
              "type": "text",
              "required": true,
              "maxLength": 60
            },
            {
              "key": "monthly",
              "label": "Premie per månad",
              "type": "money",
              "required": false,
              "min": 0,
              "max": 100000
            }
          ]
        }
      ]
    },
    {
      "id": "billan",
      "tier": "tier3",
      "title": "Billån och leasing",
      "fields": [
        {
          "key": "carLoan",
          "label": "Billån och leasing",
          "type": "list",
          "required": false,
          "minItems": 0,
          "itemLabel": "Avtal",
          "addLabel": "+ Lägg till billån eller leasing",
          "columns": [
            {
              "key": "type",
              "label": "Typ",
              "type": "select",
              "required": true,
              "options": [
                {
                  "v": "billan",
                  "l": "Billån"
                },
                {
                  "v": "leasing",
                  "l": "Leasing"
                }
              ]
            },
            {
              "key": "lender",
              "label": "Bolag",
              "type": "text",
              "required": true,
              "maxLength": 60
            },
            {
              "key": "balance",
              "label": "Skuld kvar",
              "type": "money",
              "required": false,
              "min": 0,
              "max": 10000000
            },
            {
              "key": "monthly",
              "label": "Kostnad per månad",
              "type": "money",
              "required": true,
              "min": 0,
              "max": 200000
            }
          ]
        }
      ]
    },
    {
      "id": "bolag",
      "tier": "tier3",
      "title": "Eget bolag",
      "fields": [
        {
          "key": "ownCompany",
          "label": "Har du ett eget bolag?",
          "type": "yesno",
          "required": false
        },
        {
          "key": "ownCompany.industry",
          "label": "Bransch",
          "type": "text",
          "required": false,
          "maxLength": 80,
          "showIf": {
            "field": "ownCompany",
            "equals": true
          }
        }
      ]
    },
    {
      "id": "utland",
      "tier": "tier3",
      "title": "Utlandsköp",
      "fields": [
        {
          "key": "travel.foreignCardShare",
          "label": "Andel kortköp i utlandet",
          "type": "percent",
          "required": false,
          "min": 0,
          "max": 100,
          "help": "Ungefär hur stor del av dina kortköp som görs utomlands eller i utländsk valuta."
        }
      ]
    },
    {
      "id": "arbetsgivare",
      "tier": "tier3",
      "title": "Arbetsgivare och bransch",
      "fields": [
        {
          "key": "employer.industry",
          "label": "Bransch",
          "type": "select",
          "required": false,
          "options": [
            {
              "v": "offentlig",
              "l": "Offentlig sektor"
            },
            {
              "v": "vard",
              "l": "Vård och omsorg"
            },
            {
              "v": "utbildning",
              "l": "Utbildning"
            },
            {
              "v": "it",
              "l": "IT och telekom"
            },
            {
              "v": "bygg",
              "l": "Bygg"
            },
            {
              "v": "handel",
              "l": "Handel"
            },
            {
              "v": "industri",
              "l": "Industri"
            },
            {
              "v": "finans",
              "l": "Bank och finans"
            },
            {
              "v": "transport",
              "l": "Transport"
            },
            {
              "v": "hotell",
              "l": "Hotell och restaurang"
            },
            {
              "v": "annat",
              "l": "Annat"
            }
          ]
        },
        {
          "key": "education",
          "label": "Högsta utbildning",
          "type": "select",
          "required": false,
          "options": [
            {
              "v": "grundskola",
              "l": "Grundskola"
            },
            {
              "v": "gymnasium",
              "l": "Gymnasium"
            },
            {
              "v": "hogskola",
              "l": "Högskola eller universitet"
            }
          ],
          "help": "Valfritt. Vissa banker har förmåner för akademiker."
        }
      ]
    }
  ]
};
