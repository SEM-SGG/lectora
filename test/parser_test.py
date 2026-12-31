"""Leser für Word, PowerPoint und PDF, mit erfundenen Dokumenten aus dem Speicher:
  1. Klassifizierungsvermerke an jeder Stelle, die Lectora durchsucht, und Dokumente, die keinen Vermerk ergeben dürfen
  2. eine DTD macht die Datei unlesbar, auch hinter einem langen Kommentar
  3. Fuss- und Endnoten gehören zum geprüften Text, verschobener Text zählt nur am neuen Ort; auf ungeprüfte Foliennotizen weist die Oberfläche hin
  4. PDF auch in Browsern, denen die neusten Funktionen fehlen (src/pdf-ergaenzung.js): im Hauptthread und im Worker der Offline-Ausgabe
Aufruf: python3 test/parser_test.py (nach dem Build). Schluss: «FEHLER: keine»."""
import base64, io, os, sys, time, zipfile
from docx import Document
from docx.oxml import parse_xml
from lxml import etree
from pptx import Presentation
from pptx.util import Inches
from pypdf import PdfWriter
from pypdf.generic import DecodedStreamObject, DictionaryObject, NameObject as N
from engine_test import FX, OFFLINE_FILE, b64 as fixture, launch, mock_version, serve, sync_playwright, url

errors = []
def check(ok, msg):
    print(('  ok   ' if ok else '  FEHLER ') + msg)
    if not ok: errors.append(msg)

NS_W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"'
NS_P = 'xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"'
SATZ = 'Die Sektion prüft die Unterlagen im Schritt {} und legt sie danach ab.'

def warte(pg, ausdruck, sekunden=30):
    """Wie wait_for_function, aber über evaluate: Die CSP der Offline-Ausgabe verbietet eval, das wait_for_function braucht."""
    ende = time.time() + sekunden
    while not pg.evaluate(ausdruck):
        if time.time() > ende: raise TimeoutError(ausdruck)
        time.sleep(0.1)
def to_bytes(d): b = io.BytesIO(); d.save(b); return b.getvalue()
def word(change=None):
    d = Document(); d.add_heading('Weisung über die Archivierung', 1)
    for i in range(12): d.add_paragraph(SATZ.format(i + 1))
    if change: change(d)
    return to_bytes(d)
def parts(data, change):
    """Teile eines Office-Pakets ändern oder ergänzen: change erhält {Name: Bytes}."""
    z = zipfile.ZipFile(io.BytesIO(data)); files = {n: z.read(n) for n in z.namelist()}; change(files)
    out = io.BytesIO()
    with zipfile.ZipFile(out, 'w', zipfile.ZIP_DEFLATED) as zo:
        for n, c in files.items(): zo.writestr(n, c)
    return out.getvalue()
def header(text): return word(lambda d: setattr(d.sections[0].header.paragraphs[0], 'text', text))
def textbox(tree, text):
    tree.append(etree.fromstring(f'<p:sp {NS_P}><p:nvSpPr><p:cNvPr id="99" name="V"/><p:cNvSpPr txBox="1"/><p:nvPr userDrawn="1"/></p:nvSpPr><p:spPr/>'
                                 f'<p:txBody><a:bodyPr/><a:p><a:r><a:rPr lang="de-CH"/><a:t>{text}</a:t></a:r></a:p></p:txBody></p:sp>'))
def deck(change=None):
    p = Presentation(); s = p.slides.add_slide(p.slide_layouts[1])
    s.shapes.title.text = 'Planung der Sektion'; s.placeholders[1].text = 'Die Sektion prüft die Unterlagen und legt sie ab.'
    if change: change(p, s)
    return to_bytes(p)
def late_box(p, s):
    for i in range(9): s.shapes.add_textbox(Inches(1), Inches(1), Inches(3), Inches(1)).text_frame.text = f'Schritt {i} der Planung läuft'
    s.shapes.add_textbox(Inches(1), Inches(7), Inches(3), Inches(1)).text_frame.text = 'VERTRAULICH'
def pdf(extra='', info=None):
    w = PdfWriter(); page = w.add_blank_page(595, 842); s = DecodedStreamObject()
    s.set_data((''.join(f'BT /F1 11 Tf 1 0 0 1 70 {700 - i * 40} Tm ({SATZ.format(i + 1)}) Tj ET\n' for i in range(14)) + extra).encode('latin-1'))
    font = DictionaryObject({N('/Type'): N('/Font'), N('/Subtype'): N('/Type1'), N('/BaseFont'): N('/Helvetica'), N('/Encoding'): N('/WinAnsiEncoding')})
    page[N('/Resources')] = DictionaryObject({N('/Font'): DictionaryObject({N('/F1'): w._add_object(font)})}); page[N('/Contents')] = w._add_object(s)
    if info: w.add_metadata(info)
    b = io.BytesIO(); w.write(b); return b.getvalue()
def watermark(d):
    d.sections[0].header.paragraphs[0]._p.append(parse_xml(f'<w:r {NS_W} xmlns:v="urn:schemas-microsoft-com:vml"><w:pict><v:shape id="PowerPlusWaterMarkObject1" type="#_x0000_t136"><v:textpath string="VERTRAULICH"/></v:shape></w:pict></w:r>'))
def label_table(d):
    t = d.add_table(rows=2, cols=2)
    for c, x in zip([c for r in t.rows for c in r.cells], ['Version', '1.0', 'Klassifizierung', 'Vertraulich']): c.text = x
def meta_table(label, value, legend=None):
    """Metadatentabelle nach dem Text: Beschriftung und Wert in zwei Zellen, wahlweise mit einer Legende als Absatz direkt danach."""
    def change(d):
        t = d.add_table(rows=2, cols=2)
        for c, x in zip([c for r in t.rows for c in r.cells], ['Version', '1.0', label, value]): c.text = x
        if legend: d.add_paragraph(legend)
    return change
LEGENDE = '* nicht klassifiziert, INTERN, VERTRAULICH, GEHEIM'
def in_ex_table(d):
    t = d.add_table(rows=1, cols=2); t.rows[0].cells[0].text = 'INTERN'; t.rows[0].cells[1].text = 'EXTERN'
def custom(value):
    return lambda f: f.__setitem__('docProps/custom.xml', ('<?xml version="1.0"?><Properties xmlns="http://schemas.openxmlformats.org/officeDocument/2006/custom-properties" '
        'xmlns:vt="http://schemas.openxmlformats.org/officeDocument/2006/docPropsVTypes"><property fmtid="{D5CDD505-2E9C-101B-9397-08002B2CF9AE}" pid="2" name="MSIP_Label_1_Name">'
        f'<vt:lpwstr>{value}</vt:lpwstr></property></Properties>').encode())
def notes(text): return lambda p, s: setattr(s.notes_slide.notes_text_frame, 'text', text)
def dtd(pad):
    def change(f):
        s = f['word/document.xml'].decode(); i = s.index('?>') + 2
        f['word/document.xml'] = (s[:i] + '<!--' + 'x' * pad + '--><!DOCTYPE w [<!ENTITY e "AUS-DER-DTD">]>' + s[i:]).replace('Schritt 1 ', 'Schritt &e; ').encode()
    return parts(word(), change)
VERSCHOBEN = 'Diesen Satz, daß die Sektion entscheidet, hat jemand verschoben.'
def moved(d):
    """Mit Änderungsverfolgung verschobener Satz: am alten Ort (w:moveFrom) nach Schritt 1, am neuen Ort (w:moveTo) am Schluss."""
    def move(p, tag, i):
        p._p.append(parse_xml(f'<w:{tag}RangeStart {NS_W} w:id="{i}" w:author="A" w:date="2026-01-01T00:00:00Z" w:name="move1"/>'))
        p._p.append(parse_xml(f'<w:{tag} {NS_W} w:id="{i + 1}" w:author="A" w:date="2026-01-01T00:00:00Z"><w:r><w:t>{VERSCHOBEN}</w:t></w:r></w:{tag}>'))
        p._p.append(parse_xml(f'<w:{tag}RangeEnd {NS_W} w:id="{i}"/>'))
    move(d.paragraphs[1], 'moveFrom', 900); move(d.add_paragraph(), 'moveTo', 910)
def notes_parts(f):
    for name, tag, text in (('footnotes', 'footnote', 'Text der FUSSNOTE'), ('endnotes', 'endnote', 'Text der ENDNOTE, daß')):
        f[f'word/{name}.xml'] = f'<w:{name} {NS_W}><w:{tag} w:id="1"><w:p><w:r><w:t>{text}</w:t></w:r></w:p></w:{tag}></w:{name}>'.encode()

# Name, Datei, erwartete Stufe (None: kein Vermerk)
FAELLE = [
    ('Word ohne Vermerk.docx', word(), None),
    ('Word Kopfzeile.docx', header('VERTRAULICH'), 2),
    ('Word Kopfzeile gesperrt geschrieben.docx', header('V E R T R A U L I C H'), 2),
    ('Word Kopfzeile mit Zusatz.docx', header('Klassifizierung INTERN Version 1.0'), 1),
    ('Word Wasserzeichen.docx', word(watermark), 2),
    ('Word Kategorie.docx', word(lambda d: setattr(d.core_properties, 'category', 'VERTRAULICH')), 2),
    ('Word Vertraulichkeitsbezeichnung.docx', parts(word(), custom('INTERN')), 1),
    ('Word andere Eigenschaft.docx', parts(word(), custom('Abteilung intern und extern')), None),
    ('Word letzte Zeile.docx', word(lambda d: d.add_paragraph('VERTRAULICH')), 2),
    ('Word Metadatentabelle.docx', word(label_table), 2),
    ('Word Metadatentabelle mit Fussnotenzeichen.docx', word(meta_table('Klassifizierung*', 'Intern')), 1),
    ('Word Metadatentabelle mit Fussnotenzeichen und Legende.docx', word(meta_table('Klassifizierung*', 'INTERN', LEGENDE)), 1),
    ('Word Metadatentabelle mit Fussnotenzeichen nach Leerzeichen.docx', word(meta_table('Klassifizierung *', 'Vertraulich')), 2),
    ('Word Metadatentabelle französisch mit Fussnotenzeichen.docx', word(meta_table('Classification *', 'Interne')), 1),
    ('Word Metadatentabelle nicht klassifiziert.docx', word(meta_table('Klassifizierung', 'Nicht klassifiziert')), None),
    ('Word Metadatentabelle nicht klassifiziert mit Legende.docx', word(meta_table('Klassifizierung*', 'Nicht klassifiziert', LEGENDE)), None),
    ('Word Mention de classification.docx', word(lambda d: d.add_paragraph('Mention de classification : CONFIDENTIEL')), 2),
    ('Word Kopfzeile Mention de classification.docx', header('Mention de classification : CONFIDENTIEL'), 2),
    ('Word Tabelle INTERN und EXTERN.docx', word(in_ex_table), None),
    ('Word Wort im Text.docx', word(lambda d: d.add_paragraph('Vertraulich behandelt die Sektion alle Angaben.')), None),
    ('PowerPoint ohne Vermerk.pptx', deck(), None),
    ('PowerPoint Master.pptx', deck(lambda p, s: textbox(p.slide_master.shapes._spTree, 'VERTRAULICH')), 2),
    ('PowerPoint Layout.pptx', deck(lambda p, s: textbox(p.slide_layouts[1].shapes._spTree, 'Vertraulich')), 2),
    ('PowerPoint unbenutztes Layout.pptx', deck(lambda p, s: textbox(p.slide_layouts[5].shapes._spTree, 'VERTRAULICH')), None),
    ('PowerPoint Notizen.pptx', deck(notes('VERTRAULICH')), 2),
    ('PowerPoint Textfeld weit hinten.pptx', deck(late_box), 2),
    ('PDF ohne Vermerk.pdf', pdf(), None),
    ('PDF Seitenrand.pdf', pdf('BT /F1 11 Tf 1 0 0 1 70 810 Tm (VERTRAULICH) Tj ET'), 2),
    ('PDF Wasserzeichen schräg.pdf', pdf('BT /F1 60 Tf 0.7 0.7 -0.7 0.7 150 250 Tm (Vertraulich) Tj ET'), 2),
    ('PDF Wasserzeichen in Stücken.pdf', pdf('BT /F1 60 Tf 0.7 0.7 -0.7 0.7 150 250 Tm (VERTR) Tj (AULICH) Tj ET'), 2),
    ('PDF Stichwort.pdf', pdf(info={'/Keywords': 'INTERN'}), 1),
]
b64 = lambda b: base64.b64encode(b).decode()
LOAD = 'async ([n, b]) => { try { await loadDoc(n, b); } catch (e) { return { err: e.message }; } const d = docs[n]; return { cl: d.meta.classification, notes: d.meta.notes, paras: d.paras.map(p => [p.kind, p.text, !!p.loc.end]), t01: DP.rules.runRules(d, {}).findings.filter(f => f.crit === "T01").length }; }'

serve('parser')
with sync_playwright() as pw:
    br = launch(pw); pg = br.new_page(); pg.goto(url('parser') + '/test/harness.html'); pg.wait_for_function('!!globalThis.pdfjsLib')
    print('== 1. Klassifizierungsvermerke')
    for name, data, want in FAELLE:
        r = pg.evaluate(LOAD, [name, b64(data)]); got = r.get('cl') and r['cl']['level']
        check('err' not in r and got == want, f'{name}: Stufe {got} (erwartet {want}) {r.get("err", "")}')
    print('== 2. DTD')
    for pad in (10, 5000):
        r = pg.evaluate(LOAD, ['dtd.docx', b64(dtd(pad))]); check(r.get('err') == 'xml', f'DTD nach {pad} Zeichen Kommentar: unlesbar ({r.get("err")})')
    print('== 3. Fussnoten, Endnoten, Foliennotizen')
    r = pg.evaluate(LOAD, ['noten.docx', b64(parts(word(), notes_parts))])
    check([p for p in r['paras'] if p[0] == 'fn'] == [['fn', 'Text der FUSSNOTE', False], ['fn', 'Text der ENDNOTE, daß', True]], 'Fussnote und Endnote gelesen, Endnote gekennzeichnet')
    check(r['t01'] == 1, 'Regeln prüfen Endnoten (T01: «daß»)')
    r = pg.evaluate(LOAD, ['verschoben.docx', b64(word(moved))]); texte = [p[1] for p in r['paras']]
    check([t for t in texte if VERSCHOBEN in t] == [VERSCHOBEN] and texte[-1] == VERSCHOBEN and SATZ.format(1) in texte, f'Verschobener Text zählt einmal, am neuen Ort ({sum(VERSCHOBEN in t for t in texte)}-mal gelesen)')
    check(r['t01'] == 1, f'Regeln prüfen verschobenen Text einmal (T01: {r["t01"]} Befund)')
    pg.goto(url('parser') + '/dist-local/index.html'); pg.wait_for_selector('#file', state='attached')
    put = lambda name, data: pg.set_input_files('#file', [{'name': name, 'mimeType': 'application/octet-stream', 'buffer': data}])
    put('wasserzeichen.docx', word(watermark)); pg.wait_for_selector('#dlg[open] [data-fid="web-classif-blocked"]')
    check(pg.evaluate('DP.state.docs.length') == 0, 'Wasserzeichen: Artefakt lädt das Dokument nicht'); pg.click('[data-fid="webblock-close"]')
    put('notizen.pptx', deck(notes('Hier die Einleitung sprechen.'))); pg.wait_for_function('DP.state.docs.length === 1 && !DP.state.busy')
    pg.evaluate('DP.ui.go("check")')
    hint = pg.wait_for_selector('[data-fid="notes-hint"]').inner_text()
    check('Foliennotizen nicht' in hint and '1 Folie)' in hint, f'Hinweis auf ungeprüfte Notizen: «{hint}»')
    check('Einleitung' not in pg.evaluate('DP.state.docs[0].paras.map(p => p.text).join("|")'), 'Notizen gehören nicht zum geprüften Text')
    print('== 4. PDF ohne die neusten Funktionen des Browsers')
    ALT = '''(() => { for (const [o, ns] of [[Math, ['sumPrecise']], [Map.prototype, ['getOrInsert', 'getOrInsertComputed']], [WeakMap.prototype, ['getOrInsert', 'getOrInsertComputed']], [Promise, ['withResolvers', 'try']],
      [URL, ['parse']], [Set.prototype, ['intersection']], [Uint8Array.prototype, ['toHex', 'toBase64']], [Uint8Array, ['fromBase64']], [globalThis.Response && Response.prototype, ['bytes']]]) if (o) for (const n of ns) delete o[n]; })();'''
    names = ['weisung_de_flawed.pdf', 'weisung_de_verschluesselt.pdf', 'weisung_de_flawed_rot90.pdf']
    TEXT = 'async ([n, b]) => { await loadDoc(n, b); return docs[n].paras.map(p => p.text).join("|"); }'
    pg.goto(url('parser') + '/test/harness.html'); pg.wait_for_function('!!globalThis.pdfjsLib')
    soll = {n: pg.evaluate(TEXT, [n, fixture(n)]) for n in names}
    # Hauptthread (Artefakt- und Testausgabe)
    pa = br.new_page(); pa.add_init_script(ALT); pa.goto(url('parser') + '/test/harness.html'); pa.wait_for_function('!!globalThis.pdfjsLib')
    check(pa.evaluate('!/native code/.test(Math.sumPrecise) && !/native code/.test(Map.prototype.getOrInsertComputed)'), 'Ergänzungen aktiv, wo der Browser die Funktion nicht hat')
    for n in names: check(pa.evaluate(TEXT, [n, fixture(n)]) == soll[n] and len(soll[n]) > 200, f'Hauptthread: {n} gleich gelesen ({len(soll[n])} Zeichen)')
    pa.close()
    # Worker der Offline-Ausgabe: Funktionen auch dort entfernen (vor dem Text, aus dem die Seite den Worker startet)
    ctx = br.new_context(); mock_version(ctx); po = ctx.new_page(); fehler = []; po.on('pageerror', lambda e: fehler.append(str(e)))
    po.add_init_script(ALT + f'''const B = Blob; window.__worker = 0; window.Blob = class extends B {{ constructor(p, o) {{ if (o && o.type === 'text/javascript') {{ window.__worker++; p = [{ALT!r}, ...p]; }} super(p, o); }} }};''')
    po.goto('file://' + OFFLINE_FILE); warte(po, '!!globalThis.pdfjsLib')
    po.set_input_files('#file', [os.path.join(FX, n) for n in names[:1]]); warte(po, 'DP.state.docs.length === 1 && !DP.state.busy')
    check(po.evaluate('window.__worker') == 1 and po.evaluate('DP.state.docs[0].paras.map(p => p.text).join("|")') == soll[names[0]] and not fehler, f'Worker der Offline-Ausgabe: {names[0]} gleich gelesen {fehler[:1]}')
    br.close()
print('FEHLER:', 'keine' if not errors else '\n  ' + '\n  '.join(errors))
sys.exit(1 if errors else 0)
