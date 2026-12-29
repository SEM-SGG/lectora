"""Umfang der Prüfungen im Workflow checks: Braucht diese Änderung die langen Browser-Tests? Schreibt «oberflaeche=ja» oder
«oberflaeche=nein» (Form von GITHUB_OUTPUT) auf die Standardausgabe, den Grund auf die Fehlerausgabe.

  - Pull Request: nein, wenn alle geänderten Dateien unbedenklich sind (UNBEDENKLICH), sonst ja. Verglichen wird der Merge-Commit, den
    GitHub auscheckt, mit seinem ersten Elternteil (dem Stand von main); das braucht fetch-depth 2.
  - Push auf main: nein. Den zusammengeführten Stand hat der Pull Request geprüft, und der Workflow release führt vor jeder
    Veröffentlichung alle Tests aus.
  - Start von Hand und alles Unklare (Vergleich nicht möglich): ja.
Die Liste nennt nur, was sicher keine Wirkung auf die Ausgaben oder die Tests hat. Eine unbekannte Datei zählt immer als «ja».
"""
import os, re, subprocess, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
UNBEDENKLICH = re.compile(r'''^(?:
    docs/.*
  | [^/]+\.md
  | (?:design|profile|test/sprachkorpus)/[^/]+(?:/[^/]+)*\.md
  | LICENSE[^/]*
  | \.github/(?:ISSUE_TEMPLATE/.*|CODEOWNERS|dependabot\.yml|pull_request_template\.md)
  | \.github/workflows/(?:erlasse|pages|release)\.yml
)$''', re.X)


def umfang(ereignis, dateien):
    """(ja/nein, Grund). dateien: Liste der geänderten Dateien oder None, wenn der Vergleich nicht möglich ist."""
    if ereignis == 'push': return False, 'Push auf main: Den Stand hat der Pull Request geprüft; release prüft vor der Veröffentlichung alles.'
    if ereignis != 'pull_request': return True, f'Start durch «{ereignis}»: alle Tests.'
    if not dateien: return True, 'Geänderte Dateien nicht bekannt: alle Tests.'
    wirksam = [d for d in dateien if not UNBEDENKLICH.match(d)]
    if wirksam: return True, f'{len(wirksam)} von {len(dateien)} Dateien können Lectora oder die Tests ändern, zum Beispiel {wirksam[0]}.'
    return False, f'Alle {len(dateien)} geänderten Dateien sind Dokumentation oder Verwaltung.'


def geaendert():
    # -z: Dateinamen unverändert; --no-renames: Eine umbenannte Datei zählt mit altem und neuem Namen
    r = subprocess.run(['git', 'diff', '--name-only', '--no-renames', '-z', 'HEAD^1', 'HEAD'], cwd=ROOT, capture_output=True, text=True)
    return None if r.returncode else [d for d in r.stdout.split('\0') if d]


if __name__ == '__main__':
    ereignis = os.environ.get('GITHUB_EVENT_NAME', 'unbekannt')
    ja, grund = umfang(ereignis, geaendert() if ereignis == 'pull_request' else None)
    print(grund, file=sys.stderr)
    print('oberflaeche=' + ('ja' if ja else 'nein'))
