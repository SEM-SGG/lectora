"""Baut die Produktdokumentation als eine Datei: docs/dokumentation/index.html mit eingebetteten Bildern (bilder/) und Schriften (schriften/).

  python3 tools/doku_bauen.py                       → dist-doku/dokumentation.html
  python3 tools/doku_bauen.py --quelle ORDNER --nach DATEI

Nur Python, keine Pakete: Der Workflow pages baut damit auch die Dokumentation eines älteren Tags. Bricht ab, wenn ein Bild oder eine
Schrift fehlt, wenn eine Datei in den Ordnern nirgends vorkommt oder wenn die Seite etwas von aussen laden würde.
"""
import base64, os, re, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TYP = {'.webp': 'image/webp', '.png': 'image/png', '.woff2': 'font/woff2'}
VERWEIS = re.compile(r'''(?<=["'(])(?:bilder|schriften)/[\w.-]+(?=["')])''')


def bauen(quelle):
    """Fertige Seite als Text; ValueError mit allen Mängeln."""
    text = open(os.path.join(quelle, 'index.html'), encoding='utf-8').read()
    maengel, benutzt = [], set()

    def einbetten(m):
        f = m.group(0); benutzt.add(f); p = os.path.join(quelle, *f.split('/')); typ = TYP.get(os.path.splitext(f)[1])
        if not typ: maengel.append(f'{f}: Dateityp nicht erlaubt (nur {", ".join(TYP)})'); return f
        if not os.path.isfile(p): maengel.append(f'{f} fehlt in {quelle}'); return f
        with open(p, 'rb') as d: return f'data:{typ};base64,' + base64.b64encode(d.read()).decode()

    seite = VERWEIS.sub(einbetten, text)
    for ordner in ('bilder', 'schriften'):
        for f in sorted(os.listdir(os.path.join(quelle, ordner))):
            if f'{ordner}/{f}' not in benutzt: maengel.append(f'{ordner}/{f} kommt in index.html nicht vor: Datei löschen oder verwenden')
    ohne_daten = re.sub(r'data:[\w/+.-]+;base64,[A-Za-z0-9+/=]+', 'data:', seite)
    for m in re.finditer(r'''<(?:script|img|iframe|source)\b[^>]*\ssrc=["'](?!data:|["'])[^"']+|<link\b[^>]*\shref=["'](?!data:)[^"']+|url\((?!\s*["']?(?:data:|#))[^)]*|@import[^;]+''', ohne_daten):
        maengel.append('lädt etwas von aussen: ' + m.group(0)[:120])
    if maengel: raise ValueError('\n'.join(maengel))
    return seite


def main(argv):
    wert = lambda name, sonst: argv[argv.index(name) + 1] if name in argv[:-1] else sonst
    quelle, nach = wert('--quelle', os.path.join(ROOT, 'docs', 'dokumentation')), wert('--nach', os.path.join(ROOT, 'dist-doku', 'dokumentation.html'))
    try: seite = bauen(quelle)
    except ValueError as e:
        pre = '::error::' if os.environ.get('GITHUB_ACTIONS') == 'true' else '  '
        for z in str(e).split('\n'): print(pre + z)
        print('Produktdokumentation nicht gebaut.'); return 1
    os.makedirs(os.path.dirname(os.path.abspath(nach)), exist_ok=True)
    with open(nach, 'w', encoding='utf-8') as f: f.write(seite)
    print(f'{nach}: {len(seite.encode("utf-8")) / 1e6:.2f} MB')
    return 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
