import sys, os, json
sys.path.insert(0, os.path.dirname(__file__))
from engine_test import *
# Neue Prüfungen (X11 Modalverben, X12 Erlasse, R04 Abkürzungen von Erlassen): auf den echten Paralleltexten keine Befunde,
# auf den Demodokumenten genau die erwarteten (geprüft von Hand: echte Abweichungen)
EXPECT_NEW = {('weisung_de_demo.docx', 'weisung_fr_errors.docx'): ['X11 [info] f.X11.absent'], ('weisung_de_demo.docx', 'weisung_it_clean.docx'): ['X11 [info] f.X11.absent'],
  ('weisung_fr_errors.docx', 'weisung_de_demo.docx'): ['X11 [info] f.X11.added'], ('weisung_it_clean.docx', 'weisung_de_demo.docx'): ['X11 [info] f.X11.added']}
PAIRS = [('weisung_de_demo.docx','weisung_it_clean.docx'),('weisung_fr_errors.docx','weisung_it_clean.docx'),('weisung_it_clean.docx','weisung_fr_errors.docx'),('weisung_fr_errors.docx','weisung_de_demo.docx'),('weisung_it_clean.docx','weisung_de_demo.docx'),('weisung_fr_clean.docx','weisung_de_clean.docx'),('weisung_it_clean.docx','weisung_de_clean.docx'),('weisung_it_clean.docx','weisung_fr_clean.docx'),('konzept_real_fr.docx','konzept_real_de.docx'),('konzept_real_it.docx','konzept_real_fr.docx'),('konzept_real_fr.pdf','konzept_real_it.docx'),
  ('konzept_real_de.docx','konzept_real_fr.docx'),('konzept_real_de.docx','konzept_real_it.docx'),('konzept_real_fr.docx','konzept_real_it.docx'),('konzept_real_it.docx','konzept_real_de.docx'),('konzept_real_de.docx','konzept_real_fr.pdf'),('weisung_de_clean.docx','weisung_fr_clean.docx'),('weisung_de_clean.docx','weisung_it_clean.docx'),('weisung_fr_clean.docx','weisung_it_clean.docx'),('weisung_de_clean.docx','weisung_fr_errors.docx'),('weisung_de_demo.docx','weisung_fr_errors.docx'),('weisung_de_clean.pdf','weisung_fr_clean.docx')]
serve(8766)
with sync_playwright() as pw:
    br = launch(pw)
    pg = br.new_page(); pg.on('pageerror', lambda e: print('[pageerror]', e))
    pg.goto(url(8766) + '/test/harness.html')
    bad = []
    for n in set(sum(PAIRS, ())): pg.evaluate('([n,b]) => loadDoc(n,b)', [n, b64(n)])
    print(pg.evaluate('''() => Object.keys(docs).map(n => n+': '+DP.rules.runRules(docs[n],{}).findings.map(f=>f.crit).join(','))'''))
    print(pg.evaluate('''() => docs['weisung_de_clean.pdf'].paras.map(p=>p.kind+p.level+'|'+p.text.slice(0,60))'''))
    for a, b in PAIRS:
        r = pg.evaluate('''([a,b]) => { const c = DP.align.compare(docs[a], docs[b], {}); return {stats:c.stats, f:c.findings.map(f => f.crit+' ['+f.sev+'] '+f.key+' '+JSON.stringify(f.params)+(f.quote?' «'+f.quote.slice(0,50)+'»':'')+(f.fix?' → «'+f.fix.repl+'»':''))}; }''', [a, b])
        print('\n=====', a, '→', b, r['stats'])
        for f in r['f']: print('  ', f)
        got = [f.split(' {')[0] for f in r['f'] if f.startswith(('X11', 'X12'))]
        exp = EXPECT_NEW.get((a, b), [])
        if got != exp: print('FEHLER neue Prüfungen', a, b, got, 'erwartet', exp); bad.append((a, b))
    # X01, Klassifizierungsvermerk: verschiedene Stufen werden gemeldet, in beiden Richtungen; gleiche Stufe oder in beiden kein Vermerk nicht
    KLASSIF = [('klassif_intern_kopf.docx', 'klassif_vertraulich_fuss.docx', ['INTERN', 'VERTRAULICH']), ('klassif_vertraulich_fuss.docx', 'klassif_secret_kopf_fr.docx', ['VERTRAULICH', 'SECRET']),
               ('klassif_keine.docx', 'klassif_intern_kopf.docx', ['–', 'INTERN']), ('klassif_intern_kopf.docx', 'klassif_keine.docx', ['INTERN', '–']),
               ('klassif_vertraulich_fuss.docx', 'klassif_confidenziale_folie.pptx', None), ('klassif_keine.docx', 'weisung_de_clean.docx', None)]
    for n in set(x for a, b, _ in KLASSIF for x in (a, b)): pg.evaluate('([n,b]) => loadDoc(n,b)', [n, b64(n)])
    for a, b, want in KLASSIF:
        got = pg.evaluate("([a,b]) => DP.align.compare(docs[a], docs[b], {}).findings.filter(f => f.key === 'f.X01.classif').map(f => [f.params.ref, f.params.tgt])", [a, b])
        print('Klassifizierungsvermerke', a, '→', b, got or 'kein Befund')
        if got != ([want] if want else []): print('FEHLER Klassifizierungsvermerke', a, b, got, 'erwartet', want); bad.append(('f.X01.classif', a, b))
    # R04 auf allen Fixtures: keine Befunde (keine falsche Paarung, kein Kürzel einer anderen Sprache)
    r04 = pg.evaluate('''() => Object.keys(docs).map(n => [n, DP.rules.runRules(docs[n], {}).findings.filter(f => f.crit === 'R04').map(f => f.key + ' «' + f.quote + '»')]).filter(x => x[1].length)''')
    print('\nR04 auf allen Fixtures:', r04 or 'keine Befunde')
    if r04: bad.append('R04')
    # Synopse: Demo DE/FR/IT, jede Referenz- und Zielzeile genau einmal
    j = pg.evaluate('''() => { const [a, b, c] = ['weisung_de_demo.docx', 'weisung_fr_errors.docx', 'weisung_it_clean.docx'].map(n => docs[n]);
      const c1 = DP.align.compare(a, b, {}), c2 = DP.align.compare(a, c, {}), rows = DP.align.join3(c1, c2);
      const flat = (k) => rows.flatMap(r => r[k]).sort((x, y) => x - y).join();
      return [rows.length, flat('a') === a.paras.map(p => p.i).join(), flat('b1') === b.paras.map(p => p.i).join(), flat('b2') === c.paras.map(p => p.i).join(), rows.filter(r => !r.b1.length).length]; }''')
    print('Synopse Demo: Zeilen', j[0], '| Abdeckung Referenz/FR/IT', j[1:4], '| Zeilen ohne FR', j[4])
    if not all(j[1:4]) or j[4] != 1: bad.append('join3')
    # Grosse Dokumente: Ein zusätzlicher Teil am Anfang oder Schluss einer Fassung schiebt den Weg aus dem Band um die Diagonale
    # (DP.align, ganze Tabelle nur bis rund 1730 Absätze je Fassung). Jeder gemeinsame Absatz gehört trotzdem zu seinem Gegenstück.
    for name, von, bis, ref in [('300 am Anfang der Zielfassung', -300, 2600, False), ('200 am Schluss der Zielfassung', 0, 2800, False),
                                ('300 am Anfang der Referenz', -300, 2600, True), ('200 am Schluss der Referenz', 0, 2800, True)]:
        r = pg.evaluate('''([von, bis, ref]) => {
          const S = { de: ['Die Kommission', 'Das Sekretariat', 'Die Direktion', 'Der Dienst', 'Die Sektion', 'Das Personal', 'Die Behörde'], fr: ['La commission', 'Le secrétariat', 'La direction', 'Le service', 'La section', 'Le personnel', "L'autorité"] };
          const O = { de: ['das Dossier', 'die Identität', 'das Formular', 'die Dokumentation', 'das Protokoll'], fr: ['le dossier', "l'identité", 'le formulaire', 'la documentation', 'le protocole'] };
          const Z = { de: [' prüft ', ' und meldet das Ergebnis', ' der zuständigen Stelle'], fr: [' examine ', ' et communique le résultat', ' au service compétent'] };
          const doc = (lang, von, bis) => ({ id: 'gross-' + lang, lang, format: 'docx', type: 'bericht', name: 'gross', meta: { words: 100, classification: null, headerFooter: '' },
            paras: Array.from({ length: bis - von }, (_, i) => { const k = von + i + 1000, z = Z[lang]; return { i, k, kind: 'p', level: 0, loc: {}, text: S[lang][k % 7] + z[0] + O[lang][k % 5] + ' ' + (k + 1000) + z[1] + z[2].repeat(k % 3) + '.' }; }) });
          const a = ref ? doc('de', von, bis) : doc('de', 0, 2600), b = ref ? doc('fr', 0, 2600) : doc('fr', von, bis);
          const t = performance.now(), c = DP.align.compare(a, b, {}), ms = Math.round(performance.now() - t);
          return { ok: c.rows.filter(r => r.a.length === 1 && r.b.length === 1 && a.paras[r.a[0]].k === b.paras[r.b[0]].k).length, x02: c.findings.filter(f => f.crit === 'X02').length, x01: c.findings.filter(f => f.crit === 'X01').length, ms };
        }''', [von, bis, ref])
        print(f"2600 Absätze, {name}: {r['ok']} richtig zugeordnet, X02 {r['x02']}, X01 {r['x01']}, {r['ms']} ms")
        if r['ok'] != 2600 or r['x02'] or r['x01'] != bis - von - 2600: bad.append('Band: ' + name)
    print('FEHLER:', bad if bad else 'keine')
    br.close()
    sys.exit(1 if bad else 0)
