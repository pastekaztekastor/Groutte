"""en-html.py MODE-EMPLOI.md > MODE-EMPLOI.html : une page autonome, lisible sans internet."""
import html
import re
import sys

STYLE = """body{font:17px/1.5 system-ui,sans-serif;max-width:46rem;margin:2rem auto;padding:0 1rem;color:#222;background:#fff}
h1,h2,h3{line-height:1.2;color:#5c1f2e}h2{margin-top:2.5rem;border-top:2px solid #5c1f2e;padding-top:1rem}
code{background:#f1ecec;padding:.1em .3em;border-radius:4px}pre{background:#2b1b20;color:#fff;padding:1rem;border-radius:8px;overflow:auto}
pre code{background:none;padding:0}table{border-collapse:collapse;width:100%}td,th{border:1px solid #ccc;padding:.45rem .6rem;text-align:left;vertical-align:top}
th{background:#f1ecec}blockquote{margin:1rem 0;padding:.6rem 1rem;border-left:5px solid #c77700;background:#fff6e5}
nav a{margin-right:1rem}@media print{body{font-size:12px;margin:0}h2{break-after:avoid}pre,table{break-inside:avoid}}"""


def ligne(t):
    t = html.escape(t, quote=False)
    morceaux = re.split(r"(`[^`]+`)", t)
    for i, m in enumerate(morceaux):
        if m.startswith("`"):
            morceaux[i] = f"<code>{m[1:-1]}</code>"
        else:
            m = re.sub(r"(https://[^\s*,)<]+[^\s*,.)<])", r'<a href="\1">\1</a>', m)
            morceaux[i] = m
    return re.sub(r"\*\*(.+?)\*\*", r"<b>\1</b>", "".join(morceaux))


def convertir(texte):
    sortie, menu, blocs = [], [], re.split(r"\n\n+(?=(?:[^`]|`(?!``))*(?:```[^`]*```(?:[^`]|`(?!``))*)*$)", texte.strip())
    for b in blocs:
        lignes = b.split("\n")
        titre = re.match(r"(#+) (.*)", b)
        if titre:
            n = len(titre[1])
            if n == 2:
                menu.append(titre[2])
            sortie.append(f'<h{n} id="t{len(menu)}">{ligne(titre[2])}</h{n}>' if n == 2 else f"<h{n}>{ligne(titre[2])}</h{n}>")
        elif b.startswith("```"):
            sortie.append("<pre><code>" + html.escape("\n".join(lignes[1:-1])) + "</code></pre>")
        elif b.startswith("|"):
            rangs = [[c.strip() for c in l.strip("|").split("|")] for l in lignes]
            corps = "".join("<tr>" + "".join(f"<td>{ligne(c)}</td>" for c in r) + "</tr>" for r in rangs[2:])
            sortie.append("<table><tr>" + "".join(f"<th>{ligne(c)}</th>" for c in rangs[0]) + f"</tr>{corps}</table>")
        elif b.startswith("> "):
            sortie.append("<blockquote>" + ligne(" ".join(l[2:] for l in lignes)) + "</blockquote>")
        elif re.match(r"\d+\. ", b):
            debut = int(re.match(r"\d+", b)[0])
            sortie.append(f'<ol start="{debut}">' + "".join(f"<li>{ligne(re.sub(r'^[0-9]+[.] ', '', l))}</li>" for l in lignes) + "</ol>")
        else:
            sortie.append(f"<p>{ligne(' '.join(lignes))}</p>")
    liens = "<nav>" + " ".join(f'<a href="#t{i}">{html.escape(m)}</a>' for i, m in enumerate(menu, 1)) + "</nav>"
    sortie.insert(1, liens)
    return f'<!DOCTYPE html><html lang="fr"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Mode d\'emploi de la salle</title><style>{STYLE}</style>' + "\n".join(sortie)


if __name__ == "__main__":
    print(convertir(open(sys.argv[1], encoding="utf-8").read()))
