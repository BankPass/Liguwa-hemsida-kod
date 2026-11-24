#!/usr/bin/env python3
"""Bygger de juridiska sidorna på liguwa.com.

Källan för texterna om tjänsten är Markdown-filerna i repot finanspass (frontend/app/legal/), som också
visas inne i appen. Kör efter varje ändring där, så att webbplatsen och appen säger samma sak:

    python3 tools/juridik.py ../finanspass/frontend/app/legal

Webbplatsens egna delar (formulär, testet, demot) står i WEBBPLATSEN nedan.
"""
import html
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent / "web"
SRC = Path(sys.argv[1] if len(sys.argv) > 1 else "../finanspass/frontend/app/legal").resolve()
UPDATED = "24 november 2026"

CSS = """
:root{--plum:#A0466C;--ink:#14201A;--soft:#4B5550;--bg:#FFFFFF;--line:#E5E1DF;--alt:#F6F4F3}
@media (prefers-color-scheme: dark){:root:not([data-theme="light"]){--plum:#E8A9C2;--ink:#EEF1EF;--soft:#AAB3AE;--bg:#111814;--line:#2C3631;--alt:#161E1A;color-scheme:dark}}
body{background:var(--bg);color:var(--ink);font-family:"Plus Jakarta Sans",ui-sans-serif,system-ui,sans-serif;font-size:17px;line-height:1.65;padding-inline:20px;padding-block:0 72px}
.top{max-width:760px;margin:0 auto;height:64px;display:flex;align-items:center;justify-content:space-between;border-bottom:1px solid var(--line)}
.lockup{font-size:24px;letter-spacing:-0.02em;text-decoration:none;white-space:nowrap}.wm{font-weight:800;color:var(--plum)}.wm-prod{font-weight:500;color:var(--ink)}
.top nav{display:flex;gap:18px;font-size:15px}.top nav a{color:var(--soft);text-decoration:none}.top nav a[aria-current]{color:var(--ink);font-weight:600}
main{max-width:760px;margin:0 auto;padding-top:44px}
h1{font-size:clamp(32px,5vw,44px);font-weight:800;letter-spacing:-0.025em;line-height:1.1;margin:0 0 14px;text-wrap:balance}
h2{font-size:21px;font-weight:700;margin:36px 0 8px;letter-spacing:-0.01em}
h3{font-size:17px;margin:24px 0 6px}
.lead{font-size:19px;color:var(--soft);margin:0 0 12px}
.meta{font-size:14px;color:var(--soft);margin:0 0 8px}
p,li{color:var(--soft)} ul{padding-left:20px} li{margin:4px 0} b{color:var(--ink)}
a{color:var(--plum)} .mono{font-family:"JetBrains Mono",ui-monospace,monospace;font-size:15px;color:var(--ink)}
.tbl{overflow-x:auto;margin:10px 0 18px}
table{border-collapse:collapse;width:100%;font-size:15px}th,td{text-align:left;vertical-align:top;padding:10px 12px;border-bottom:1px solid var(--line)}th{color:var(--ink);font-weight:700;background:var(--alt)}td{color:var(--soft)}
.box{background:var(--alt);border-radius:14px;padding:16px 18px;margin:18px 0}
.box p{margin:0}
footer{max-width:760px;margin:56px auto 0;padding-top:20px;border-top:1px solid var(--line);font-size:14px;color:var(--soft);display:flex;flex-wrap:wrap;gap:8px 18px}
footer a{color:var(--soft)}
@media(max-width:600px){.top nav{display:none}table{font-size:14px}}
"""

NAV = [("integritet", "Integritet"), ("villkor", "Villkor"), ("kakor", "Kakor")]


def inline(text: str) -> str:
    t = html.escape(text, quote=False)
    t = re.sub(r"\*\*([^*]+)\*\*", r"<b>\1</b>", t)
    t = re.sub(r"\b([a-z0-9.]+@liguwa\.com)\b", r'<a class="mono" href="mailto:\1">\1</a>', t)
    t = re.sub(r"\b(imy\.se|arn\.se)\b", r'<a href="https://www.\1">\1</a>', t)
    return t


def md_to_html(md: str, skip_title=True) -> str:
    out, ul, lines, i = [], False, md.replace("\r", "").split("\n"), 0
    cells = lambda l: [c.strip() for c in l.strip().strip("|").split("|")]
    while i < len(lines):
        line = lines[i].rstrip()
        if line.startswith("- "):
            if not ul:
                out.append("<ul>"); ul = True
            out.append(f"<li>{inline(line[2:])}</li>"); i += 1; continue
        if ul:
            out.append("</ul>"); ul = False
        if not line.strip():
            i += 1; continue
        if line.startswith("|") and i + 1 < len(lines) and lines[i + 1].strip().startswith("|---"):
            head = cells(line); i += 2; rows = []
            while i < len(lines) and lines[i].strip().startswith("|"):
                rows.append(cells(lines[i])); i += 1
            out.append('<div class="tbl"><table><thead><tr>' + "".join(f"<th>{inline(c)}</th>" for c in head) + "</tr></thead><tbody>"
                       + "".join("<tr>" + "".join(f"<td>{inline(c)}</td>" for c in r) + "</tr>" for r in rows) + "</tbody></table></div>")
            continue
        if line.startswith("# "):
            if not skip_title: out.append(f"<h1>{inline(line[2:])}</h1>")
        elif line.startswith("## "): out.append(f"<h2>{inline(line[3:])}</h2>")
        elif line.startswith("### "): out.append(f"<h3>{inline(line[4:])}</h3>")
        elif re.match(r"^\*[^*].*\*$", line):
            # "Utkast – granskas av jurist" står kvar i appens källfiler men visas inte på webbplatsen.
            out.append(f'<p class="meta">Senast uppdaterad {UPDATED}.</p>' if "Utkast" in line else f'<p class="meta">{inline(line[1:-1])}</p>')
        else: out.append(f"<p>{inline(line)}</p>")
        i += 1
    if ul: out.append("</ul>")
    return "\n".join(out)


def page(slug: str, title: str, description: str, body: str, current: str) -> str:
    depth = slug.count("/") + 1
    up = "../" * depth
    nav = "".join(f'<a href="{up}{k}/index.html"{" aria-current=\"page\"" if k == current else ""}>{v}</a>' for k, v in NAV)
    return f"""<!doctype html>
<html lang="sv">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>{html.escape(title)} – Liguwa</title>
<meta name="description" content="{html.escape(description)}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="Liguwa">
<meta property="og:title" content="{html.escape(title)} – Liguwa">
<meta property="og:url" content="https://liguwa.com/{slug}/">
<meta property="og:image" content="https://liguwa.com/og.png">
<meta name="theme-color" content="#A0466C">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="stylesheet" href="/fonts/fonts.css">
<link rel="canonical" href="https://liguwa.com/{slug}/">
<style>:root{{color-scheme:light}}body{{margin:0}}{CSS}</style>
<script src="/analys.js" defer></script>
</head>
<body>
<header class="top"><a class="lockup" href="{up}index.html"><span class="wm">Liguwa</span><span class="wm-prod">&nbsp;FinansPass</span></a><nav aria-label="Juridiskt">{nav}</nav></header>
<main>
{body}
</main>
<footer>
<span>Liguwa AB · org.nr 559608-4482 · momsnr SE559608448201 · Stockholm</span>
<a href="mailto:hej@liguwa.com">hej@liguwa.com</a>
<a href="mailto:dataskydd@liguwa.com">dataskydd@liguwa.com</a>
<a href="{up}index.html">liguwa.com</a>
</footer>
</body>
</html>
"""


def write(slug: str, content: str):
    p = ROOT / slug / "index.html"
    p.parent.mkdir(parents=True, exist_ok=True)
    p.write_text(content, encoding="utf-8")
    print("skrev", p.relative_to(ROOT.parent))


WEBBPLATSEN = f"""
<h1>Integritetspolicy</h1>
<p class="lead">Så hanterar Liguwa AB personuppgifter på liguwa.com och i tjänsten FinansPass.</p>
<p class="meta">Senast uppdaterad {UPDATED}.</p>

<div class="box"><p><b>Kortfattat:</b> vi sparar bara det du själv lämnar, vi delar ingenting med en bank utan ditt samtycke, vi säljer aldrig uppgifter och du kan när som helst få dem raderade.</p></div>

<h2>Personuppgiftsansvarig</h2>
<p>Liguwa AB, organisationsnummer 559608-4482, c/o Vide Lisiderius Gustavii, Tre Kronors Väg 33, 131 31 Nacka, momsregistreringsnummer SE559608448201. Frågor om dataskydd: <a class="mono" href="mailto:dataskydd@liguwa.com">dataskydd@liguwa.com</a>. Övriga frågor: <a class="mono" href="mailto:hej@liguwa.com">hej@liguwa.com</a>.</p>

<h2>Tjänsten FinansPass</h2>
<p>När du loggar in i FinansPass med BankID gäller <a href="finanspass/index.html">integritetspolicyn för FinansPass</a>. Där står vilka uppgifter tjänsten behandlar, hur delning med banker fungerar och hur länge uppgifterna sparas.</p>

<h2>Webbplatsen liguwa.com</h2>
<h3>Anmälan och kontaktformulär</h3>
<ul>
<li><b>Vad:</b> e-postadress, om du är privatperson, från en bank, investerare eller annat, vad du är intresserad av och det du skriver i fritext. I formuläret för banker även namn, bank och roll.</li>
<li><b>Varför:</b> för att kontakta dig om FinansPass, till exempel när det finns något att testa, för att boka ett samtal eller för att svara dig.</li>
<li><b>Rättslig grund:</b> ditt samtycke, som du ger när du kryssar i rutan. Du kan återkalla det när som helst.</li>
<li><b>Hur länge:</b> tills du ber oss radera uppgifterna, eller högst 24 månader efter senaste kontakten.</li>
</ul>
<p>Vi ber aldrig om personnummer, kontonummer eller andra ekonomiska uppgifter i formulären.</p>

<h3>Testet med dina siffror</h3>
<p>När du gör testet på liguwa.com/testa räknas resultatet ut i din webbläsare. Vi sparar dina svar anonymt och i grova intervall (till exempel "bolån 2–3 mkr"), tillsammans med dina svar på frågorna efteråt. Vi sparar inget namn, ingen e-post och inget personnummer med svaren. Svaren används för att utveckla FinansPass och för att visa intresset på gruppnivå. Lämnar du din e-post sparas den separat och kopplas aldrig ihop med svaren.</p>

<h3>Demot</h3>
<p>Demot på liguwa.com/demo körs helt i din webbläsare. Det du fyller i sparas bara lokalt i webbläsaren och skickas ingenstans. Alla personer och banker i demot är påhittade.</p>

<h3>Besöksstatistik och kakor</h3>
<p>Webbplatsen använder inga kakor och inga analys- eller spårningsverktyg. Typsnitten ligger på vår egen server. Se även sidan om <a href="../kakor/index.html">kakor</a>.</p>

<h2>Mottagare och personuppgiftsbiträden</h2>
<div class="tbl"><table><thead><tr><th>Leverantör</th><th>Vad</th><th>Var</th></tr></thead><tbody>
<tr><td>Netlify, Inc.</td><td>Drift av webbplatsen och formulären</td><td>USA och EU. Överföring enligt Netlifys dataskyddsavtal</td></tr>
<tr><td>Google (Workspace)</td><td>E-post</td><td>EU och USA, enligt Googles dataskyddsavtal</td></tr>
<tr><td>Amazon Web Services</td><td>Drift av FinansPass</td><td>Stockholm (eu-north-1)</td></tr>
</tbody></table></div>
<p>Vi delar inte uppgifter från webbplatsen med banker eller andra företag, och vi säljer dem aldrig.</p>

<h2>Dina rättigheter</h2>
<p>Du har rätt att få veta vilka uppgifter vi har om dig, få dem rättade eller raderade, begränsa eller invända mot behandlingen, få ut dem i ett maskinläsbart format och återkalla ett samtycke. Mejla <a class="mono" href="mailto:dataskydd@liguwa.com">dataskydd@liguwa.com</a>, så svarar vi inom en månad. Du kan också klaga hos Integritetsskyddsmyndigheten, <a href="https://www.imy.se">imy.se</a>.</p>

<h2>Ändringar</h2>
<p>Ändrar vi policyn uppdaterar vi datumet överst. Väsentliga ändringar för användare av FinansPass meddelar vi i tjänsten.</p>
"""

KAKOR_WEB = """
<h1>Kakor och lagring</h1>
<p class="lead">Vi använder bara det som behövs för att sidorna och tjänsten ska fungera. Inga kakor för reklam, spårning eller analys, och inga tredjepartskakor.</p>
<p class="meta">Senast uppdaterad {updated}.</p>
<h2>Webbplatsen liguwa.com</h2>
<p>Webbplatsen sätter inga kakor. Demot och testet sparar det du fyller i lokalt i din webbläsare (localStorage) så att det finns kvar om du laddar om sidan. Inget av det skickas till oss.</p>
<h2>Tjänsten FinansPass</h2>
{app}
"""


def main():
    if not SRC.is_dir():
        sys.exit(f"Hittar inte {SRC}. Ange sökvägen till finanspass/frontend/app/legal.")
    read = lambda n: (SRC / n).read_text(encoding="utf-8")

    write("integritet", page("integritet", "Integritetspolicy", "Så hanterar Liguwa AB personuppgifter på liguwa.com och i FinansPass.", WEBBPLATSEN, "integritet"))

    pol = md_to_html(read("integritetspolicy.md"), skip_title=False).replace("<h1>Integritetspolicy för Liguwa FinansPass</h1>", "<h1>Integritetspolicy för FinansPass</h1>")
    pol = pol.replace("Se sidan om kakor.", 'Se sidan om <a href="../../kakor/index.html">kakor</a>.')
    write("integritet/finanspass", page("integritet/finanspass", "Integritetspolicy för FinansPass", "Så behandlar FinansPass dina personuppgifter.", pol, "integritet"))

    vill = md_to_html(read("anvandarvillkor.md"), skip_title=False)
    write("villkor", page("villkor", "Användarvillkor", "Användarvillkor för Liguwa FinansPass.", vill, "villkor"))

    app = md_to_html(read("cookies.md"), skip_title=True)
    app = re.sub(r'<p class="meta">.*?</p>\n?', "", app)
    write("kakor", page("kakor", "Kakor och lagring", "Kakor och lagring på liguwa.com och i FinansPass.", KAKOR_WEB.format(updated=UPDATED, app=app), "kakor"))


if __name__ == "__main__":
    main()
