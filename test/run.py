"""Alle Tests, oder eine Gruppe, oder einzelne Dateien. Baut vorher alle Ausgaben.

  python3 test/run.py                 alle Gruppen (wie in GitHub Actions)
  python3 test/run.py schnell         nur die Tests ohne Browser (wenige Sekunden)
  python3 test/run.py logik export    mehrere Gruppen
  python3 test/run.py ui_test.py      einzelne Testdatei(en), mit allen ihren Teilen
  python3 test/run.py --ohne-build …  ohne vorherigen Build
  python3 test/run.py --parallel 1 …  nacheinander statt gleichzeitig (Vorgabe: ein Test je Prozessorkern, höchstens 4)
  python3 test/run.py --liste         Gruppen und Dateien anzeigen

Die Tests laufen gleichzeitig, jeder in einem eigenen Prozess mit eigenem Browser. Tests, die Zeiten messen (ALLEIN), laufen danach
allein: Andere Tests würden die Messung verfälschen. Jede Ausgabe steht vollständig in test/out/logs/<Test>.log. Exit-Code 1, wenn ein
Test scheitert. Die Gruppe «netz» braucht Internet (cdnjs); LECTORA_OHNE_NETZ=1 lässt sie aus.
"""
import os, subprocess, sys, threading, time
from concurrent.futures import ThreadPoolExecutor

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PY, NODE = sys.executable, os.environ.get('NODE', 'node')
# Ein Eintrag: 'datei' oder 'datei teil' (Argument für die Testdatei), oder (Name, Befehl)
GROUPS = {
    'schnell': [('lint', [NODE, 'node_modules/eslint/bin/eslint.js', '.']), 'i18n_test.mjs', 'ausbau_test.mjs', 'sprachkorpus_test.mjs', 'werkzeug_test.mjs', 'ki_test.mjs', 'profile_test.mjs', 'erlasse_test.py', 'statik_test.mjs', 'release_test.py',
                ('hygiene', [PY, 'tools/hygiene.py']), ('hygiene-commits', [PY, 'tools/hygiene.py', '--commits']), 'hygiene_test.py',
                ('notices', [NODE, 'tools/notices.mjs', '--check']),
                ('versionen', [PY, 'tools/release_check.py', '--aktuell']), ('dokumentation', [PY, 'tools/doku_check.py']), 'doku_test.py'],
    'logik': ['engine_test.py', 'parser_test.py', 'compare_test.py', 'corpus_test.py'],
    'export': ['export_test.py', 'annot_test.py'],
    'browser': ['ui_test.py haupt', 'ui_test.py weitere', 'contrast_test.py breit', 'contrast_test.py schmal', 'a11y_test.py', 'ki_ui_test.py', 'feinschliff_test.py', 'review_test.py',
                'sprachfassungen_ui_test.py', 'tempo_test.py'],
    'offline': ['offline_test.py'],
    'netz': ['cdn_test.py'],
}
ALLEIN = {'tempo_test.py'}
# Lange Tests zuerst, damit am Schluss kein langer allein übrig bleibt (Sekunden, grob gemessen; Reihenfolge der übrigen wie oben)
DAUER = {'offline_test.py': 150, 'contrast_test.py schmal': 160, 'contrast_test.py breit': 150, 'ui_test.py haupt': 150, 'ui_test.py weitere': 160, 'a11y_test.py': 120, 'ki_ui_test.py': 80, 'feinschliff_test.py': 57,
         'review_test.py': 47, 'sprachfassungen_ui_test.py': 39, 'annot_test.py': 28}
ORDER = ['schnell', 'logik', 'export', 'browser', 'offline', 'netz']
BUILDS = [['--local'], [], ['--offline'], ['--offline', '--no-update-check']]
AUSGABE = threading.Lock()


def name_of(e): return e if isinstance(e, str) else e[0]


def command(e):
    if not isinstance(e, str): return e[1]
    f, *teil = e.split(' ')
    return ([NODE] if f.endswith('.mjs') else [PY]) + [os.path.join('test', f)] + teil


def run_one(e, logs, env):
    """Einen Test ausführen, Protokoll schreiben, das Ende der Ausgabe am Stück zeigen. Ergebnis: (Name, Exit-Code, Sekunden)."""
    name, t0 = name_of(e), time.time()
    p = subprocess.run(command(e), cwd=ROOT, env=env, stdin=subprocess.DEVNULL, stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True, encoding='utf-8', errors='replace')
    dt = time.time() - t0
    with open(os.path.join(logs, name.replace('/', '_').replace(' ', '_') + '.log'), 'w', encoding='utf-8') as lf: lf.write(p.stdout)
    # Bei einem Fehler mehr zeigen: Das genügt meist, ohne das Protokoll herunterzuladen
    tail = p.stdout.rstrip('\n').split('\n')[-(40 if p.returncode else 6):]
    with AUSGABE: print(f'\n===== {name} ({dt:.1f} s)\n' + '\n'.join(tail), flush=True)
    return name, p.returncode, dt


def main(argv):
    if '--liste' in argv:
        for g in ORDER: print(g + ':', ', '.join(name_of(e) for e in GROUPS[g]))
        return 0
    build = '--ohne-build' not in argv
    n = min(4, os.cpu_count() or 1)
    if '--parallel' in argv:
        i = argv.index('--parallel')
        if not argv[i + 1:i + 2] or not argv[i + 1].isdigit() or int(argv[i + 1]) < 1: print('--parallel braucht eine Zahl ab 1'); return 2
        n = int(argv[i + 1]); argv = argv[:i] + argv[i + 2:]
    args = [a for a in argv if not a.startswith('--')]
    todo = []
    if not args: args = [g for g in ORDER if not (g == 'netz' and os.environ.get('LECTORA_OHNE_NETZ'))]
    for a in args:
        if a in GROUPS: todo += GROUPS[a]
        else:
            hit = [e for g in ORDER for e in GROUPS[g] if name_of(e) == a or name_of(e).split(' ')[0] == os.path.basename(a)]
            if not hit: print('Unbekannt:', a, '(python3 test/run.py --liste)'); return 2
            todo += hit
    logs = os.path.join(ROOT, 'test', 'out', 'logs'); os.makedirs(logs, exist_ok=True); os.makedirs(os.path.join(ROOT, 'test', 'shots'), exist_ok=True)
    env = dict(os.environ, PYTHONHASHSEED='0', PYTHONUNBUFFERED='1', PYTHONDONTWRITEBYTECODE='1')
    if build:
        for b in BUILDS:
            r = subprocess.run([NODE, 'build.mjs'] + b, cwd=ROOT, capture_output=True, text=True)
            print('build', ' '.join(b) or '(Artefakt)', '→', (r.stdout.strip() or r.stderr.strip()).splitlines()[-1] if (r.stdout or r.stderr) else '')
            if r.returncode: print(r.stderr); return 1
    t0 = time.time()
    zusammen = sorted((e for e in todo if name_of(e) not in ALLEIN), key=lambda e: -DAUER.get(name_of(e), 0))
    with ThreadPoolExecutor(n) as ex: results = list(ex.map(lambda e: run_one(e, logs, env), zusammen))
    results += [run_one(e, logs, env) for e in todo if name_of(e) in ALLEIN]
    print('\n===== Zusammenfassung')
    for name, rc, dt in results: print(f'{"ok    " if rc == 0 else "FEHLER"}  {name:<28} {dt:7.1f} s')
    bad = [x for x, rc, _ in results if rc != 0]
    print(f'{len(results) - len(bad)} von {len(results)} bestanden' + (f'; gescheitert: {", ".join(bad)}' if bad else '')
          + f'. {time.time() - t0:.0f} s mit höchstens {n} Tests gleichzeitig. Protokolle: test/out/logs/')
    return 1 if bad else 0


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
