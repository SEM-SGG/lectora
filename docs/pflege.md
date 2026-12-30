# Lectora pflegen

Diese Anleitung richtet sich an die Fachperson, die Lectora betreut. Du erledigst alles im Browser auf GitHub, ohne Kommandozeile. Für Arbeiten am Code nutzt du einen kopierbaren Auftrag an einen KI-Agenten (zum Beispiel Claude Code im Web mit diesem Repository, also dem Projektordner auf GitHub); der Agent arbeitet nach [AGENTS.md](../AGENTS.md).

Was regelmässig anfällt:

| Was | Wie oft | Anleitung |
| --- | --- | --- |
| Pull Requests von Dependabot prüfen | etwa monatlich | [unten](#pull-requests-von-dependabot) |
| Pull Request für den Abgleich der Erlasstabelle prüfen | monatlich, wenn Fedlex etwas geändert hat | [erlasstabelle.md](erlasstabelle.md#automatisch-jeden-monat) und [unten](#zeitgesteuerter-lauf-übergabe-verspätung-start-von-hand) |
| Sicherheitsmeldungen von Dependabot ansehen | sobald eine erscheint | [unten](#sicherheitsmeldungen-von-dependabot) |
| Neue Version veröffentlichen | nach Bedarf | [release.md](release.md) |
| Artefakt auf claude.ai aktualisieren | nach jeder Version | [artefakt-erstellen.md](artefakt-erstellen.md) |
| Übergabe an eine Nachfolge | einmal | [unten](#zeitgesteuerter-lauf-übergabe-verspätung-start-von-hand), dazu [repo-einstellungen.md](repo-einstellungen.md) |
| BETA-Kennzeichnung entfernen | einmal, nach der Erprobung | [unten](#beta-kennzeichnung-entfernen) |

Knöpfe und Menüs von GitHub stehen in **Fettschrift**, mit dem englischen Wort, das auf dem Bildschirm steht.

## Pull Requests von Dependabot

Unter **Pull requests** erscheinen etwa einmal im Monat (bei bekannten Sicherheitslücken auch sofort) automatische Änderungsanträge vom Absender `dependabot`. **Das ist normaler Unterhalt und kein Hinweis auf einen Fehler in Lectora.**

**Was ist Dependabot und wozu dient das?** Dependabot ist der eingebaute Aktualisierungsdienst von GitHub (Einstellung `.github/dependabot.yml`). Er prüft jeden Monat, ob es neuere Versionen der verwendeten Software-Bausteine gibt, und schlägt sie als Pull Request vor. Zusammengehörige Aktualisierungen kommen gesammelt: alle Aktionen, alle Python-Werkzeuge, die npm-Werkzeuge (`axe-core`, `eslint`) sowie Schriften und Icons je als ein Pull Request; JSZip und pdf-lib einzeln. Das dient zwei Zielen: Sicherheitslücken in eingebundenen Bausteinen schliessen und die automatischen Prüf- und Release-Abläufe auf GitHub langfristig lauffähig halten (GitHub schaltet ältere Bausteine irgendwann ab).

Du findest diese Anträge im Reiter **Pull requests**; als Autor steht dort «dependabot». Der Titel beginnt mit einem dieser Wörter:

- **«Aktionen:»** – ein Baustein für die automatischen Abläufe bei GitHub (Workflows in GitHub Actions), zum Beispiel `actions/checkout`. Ändert `Lectora.html` selbst **nicht**.
- **«pip:»** – ein Werkzeug für die automatischen Tests in Python (Programmiersprache), zum Beispiel `playwright` oder `python-docx`. Ändert `Lectora.html` selbst **nicht**.
- **«npm:»** – ein Paket aus Node.js (JavaScript-Umgebung). `axe-core` und `eslint` dienen nur den Tests. JSZip (`jszip`), PDF.js (`pdfjs-dist`) und pdf-lib (`pdf-lib`) sind dagegen in Lectora eingebettet, ebenso die Schriften (`@fontsource/…`) und die Icons (`lucide-static`).

GitHub prüft jeden Pull Request automatisch mit denselben Tests wie jede andere Änderung. Öffne den Pull Request und sieh ganz unten auf der Seite nach: Dort steht «Prüfungen bestanden»; diese Prüfung fasst alle anderen zusammen. Warte, bis sie abgeschlossen ist (etwa 10 bis 20 Minuten). Du siehst dann daneben einen grünen Haken (bestanden) oder ein rotes Kreuz (gescheitert). Ändert ein Pull Request nur Dokumentation, überspringt GitHub die lange Prüfung der Oberfläche («Skipped»); das ist in Ordnung.

**Freigabe:** Pflegst du Lectora allein, führst du selbst zusammen. Sobald eine zweite Person mitarbeitet, gibt sie jeden Pull Request vorher frei ([repo-einstellungen.md](repo-einstellungen.md#freigabe-durch-eine-zweite-person)).

**«This branch is out-of-date with the base branch»:** Inzwischen kam etwas anderes auf `main`. Klicke auf **Update branch** und warte die Prüfungen noch einmal ab. Bei Pull Requests von Dependabot kannst du stattdessen `@dependabot rebase` kommentieren. Sind mehrere Pull Requests offen, führe einen nach dem anderen zusammen.

So entscheidest du:

| Fall | Was du tust |
| --- | --- |
| **Aktionen** oder **Werkzeuge für Tests** (`pip:`, `npm: … werkzeuge`), «Prüfungen bestanden» grün | Zusammenführen: Klicke auf **Merge pull request** und dann auf **Confirm merge**. Oben erscheint **Merged** in Violett. |
| **Eingebettete Bibliothek** (`jszip`, `pdfjs-dist`, `pdf-lib`), Prüfungen rot | Das ist Absicht: Lectora vergleicht jede eingebettete Bibliothek mit einer festen Prüfsumme (SHA-512) in `build.mjs`. Die Artefakt-Ausgabe lädt diese Bibliotheken zudem vom externen Server cdnjs und prüft dieselbe Summe (Integritätsprüfung). Gib den Auftrag unten an einen KI-Agenten. |
| **Ein anderer Pull Request von Dependabot mit roter Prüfung** (zum Beispiel Schriften, Icons, eine Aktion) | Gib denselben Auftrag an einen KI-Agenten. |
| **Hauptversion, die einen Umbau verlangt** (die erste Zahl der Version steigt, zum Beispiel `pdfjs-dist` 3 → 6), und niemand hat den Umbau beauftragt | Nicht zusammenführen. Schreibe unten im Kommentarfeld `@dependabot ignore this major version` und klicke **Comment**. Dependabot schliesst den Pull Request daraufhin selbst (oben erscheint **Closed**) und schlägt diese Hauptversion nicht mehr vor. Für `pdfjs-dist` steht diese Regel schon in `.github/dependabot.yml`. |

Im Zweifel führst du nichts zusammen und gibst den Auftrag an einen KI-Agenten. Ein Update, das liegen bleibt, schadet weniger als eines, das Lectora verändert, ohne dass jemand es geprüft hat.

**Auftrag an einen KI-Agenten** (ersetze `<Nummer>` durch die Nummer des Pull Request ohne `#`, zum Beispiel `12`):

```text
Im Repository SEM-SGG/lectora liegt der Pull Request #<Nummer> von Dependabot. Übernimm das Update nach AGENTS.md und
docs/entwicklung.md (Abschnitt «Bauen»): bei einer eingebetteten Bibliothek den neuen SHA-512-Wert und die Adresse auf
cdnjs in build.mjs eintragen; bei jedem Update danach node tools/notices.mjs --write; dann alle Tests (npm test). Ändere sonst nichts.
Verlangt das Update einen Umbau, brich ab und sag mir, was der Umbau umfasst. Lege einen eigenen Pull Request gegen main
an, der #<Nummer> nennt, und sag mir, ob ich #<Nummer> danach schliessen soll.
```

So schliesst du den Vorgang ab, sobald der Agent seinen Pull Request angelegt hat:

1. Warte im Pull Request des Agenten, bis «Prüfungen bestanden» einen grünen Haken zeigt, und sieh dir die Änderungen an (Reiter **Files changed**).
2. Klicke auf **Merge pull request** und dann auf **Confirm merge**. Oben erscheint **Merged** in Violett.
3. Öffne den ursprünglichen Pull Request von Dependabot und klicke unten auf **Close pull request**, falls er noch offen ist. Oben erscheint **Closed**.

Die Änderung wird erst mit der nächsten Veröffentlichung für alle verfügbar ([release.md](release.md)).

## Sicherheitsmeldungen von Dependabot

Unter **Security** meldet Dependabot bekannte Lücken in den verwendeten Bausteinen, unabhängig vom monatlichen Update. Gibt es eine korrigierte Version, legt es gleich einen Pull Request an; behandle ihn wie [oben](#pull-requests-von-dependabot).

Gibt es noch keine, lass die Meldung offen: Dependabot schlägt das Update vor, sobald es erscheint. Wie dringend sie ist, hängt vom Baustein ab:

- **Python-Werkzeuge** (`requirements.txt`), `axe-core`, `eslint` und **Aktionen** stecken nicht in `Lectora.html`. Sie betreffen nur Tests und Veröffentlichung.
- **JSZip, PDF.js und pdf-lib** lesen in Lectora fremde Dateien. Eine Lücke dort kann Nutzerinnen und Nutzer betreffen.

Im zweiten Fall oder im Zweifel gibst du diesen Auftrag an einen KI-Agenten:

```text
Im Repository SEM-SGG/lectora meldet Dependabot eine Sicherheitslücke in <Paket> (<Kennung, zum Beispiel CVE-…>). Prüfe, ob Lectora
die betroffene Funktion verwendet und ob die Lücke über ein Dokument ausnutzbar ist. Sag mir, ob und wie dringend etwas zu tun ist.
Ist eine korrigierte Version da, lege nach AGENTS.md einen Pull Request gegen main an. Schreibe keine Einzelheiten zu einer
ausnutzbaren Lücke in einen Pull Request oder ein Issue, bevor eine korrigierte Lectora-Version veröffentlicht ist.
```

## Zeitgesteuerter Lauf: Übergabe, Verspätung, Start von Hand

Der Workflow «erlasse» startet von selbst am 3. jedes Monats (geplant um 04:23 Uhr UTC). Er gleicht die Erlasstabelle mit Fedlex ab und eröffnet bei Unterschieden einen Pull Request; wie du ihn prüfst, steht in [erlasstabelle.md](erlasstabelle.md#automatisch-jeden-monat). GitHub führt ihn auf das Konto der Person aus, die ihn zuletzt eingerichtet oder wieder eingeschaltet hat. Nur diese Person erhält die Fehlermail. Verlässt sie die Organisation, läuft der Workflow weiter, aber die Fehlermails gehen weiter an sie.

**Bei der Übergabe an eine Nachfolge** (am besten vor dem Austritt der bisherigen Person):

1. Die neue zuständige Person meldet sich mit ihrem eigenen Konto bei GitHub an. Sie braucht Schreibrecht auf das Repository.
2. Unter ihrem Profilbild → **Settings** → **Notifications** → **GitHub Actions** schaltet sie **Email** ein und wählt **Only notify for failed workflows**.
3. Im Repository öffnet sie **Actions** und wählt links den Workflow **erlasse**. Sie klickt rechts auf **…** → **Disable workflow** und gleich danach auf **Enable workflow**. Ab jetzt erhält sie die Fehlermails.

**Wenn der Lauf ausbleibt:** GitHub startet zeitgesteuerte Läufe oft mehrere Stunden zu spät, an manchen Tagen auch gar nicht. Warte bis zum nächsten Morgen. Fehlt der Lauf dann noch, starte ihn von Hand: **Actions** → Workflow **erlasse** wählen → rechts **Run workflow** → Branch `main` lassen → **Run workflow**.

**Was ein Lauf von Hand bewirkt:** Er tut dasselbe wie der zeitgesteuerte Lauf. Er eröffnet keine Issues. Einen zweiten Pull Request eröffnet er nicht: Der Workflow arbeitet immer auf dem Zweig `erlasse/abgleich`; ist der Pull Request eines früheren Laufs noch offen, ersetzt er dessen Inhalt und Beschreibung durch das neue Ergebnis. Was du in diesem Zweig von Hand geändert hast (Schritt 3 in [erlasstabelle.md](erlasstabelle.md#automatisch-jeden-monat)), geht dabei verloren. Starte ihn deshalb von Hand nur, wenn kein Pull Request «Erlasstabelle: Abgleich mit Fedlex» offen ist oder wenn du dessen Änderungen nicht brauchst. Findet der Lauf keine Unterschiede, tut er nichts; ein offener Pull Request bleibt dann, wie er ist. Startest du ihn zweimal kurz nacheinander, wartet der zweite Lauf, bis der erste fertig ist.

**Wenn GitHub den Workflow abgeschaltet hat:** Bei öffentlichen Repositories schaltet GitHub zeitgesteuerte Workflows nach 60 Tagen ohne Aktivität im Repository ab. Zeigt **Actions** einen entsprechenden Hinweis, wähle den Workflow und klicke **Enable workflow**. Wer das tut, erhält ab dann die Fehlermails.

## BETA-Kennzeichnung entfernen

Während der Erprobung steht in der Kopfzeile von Lectora rechts neben dem Namen das Etikett «BETA» (französisch «BÊTA»). Rechts davon steht ein Käfersymbol: Es öffnet auf GitHub die Auswahl der Vorlagen für Issues («Fehler», «Regel meldet Fehlalarm», «Wunsch oder Änderungsvorschlag»). Ist die Erprobung abgeschlossen, entfernst du nur das Etikett. Das Käfersymbol bleibt, damit Nutzerinnen und Nutzer weiterhin Fehler und Wünsche melden können.

Das Etikett hängt an einem einzigen Schalter: der Zeile `const BETA = true;` in `src/ui/kern.js`. Gib diesen Auftrag an einen KI-Agenten:

```text
Im Repository SEM-SGG/lectora ist die Erprobung abgeschlossen. Entferne die BETA-Kennzeichnung nach AGENTS.md: Setze in
src/ui/kern.js den Schalter auf «const BETA = false;». Entferne den Hinweis auf die Erprobung und das Etikett aus
docs/dokumentation/index.html (DE, FR, IT, Abschnitt «Hilfe und Rückmeldung») und den Abschnitt «BETA-Kennzeichnung
entfernen» aus docs/pflege.md. Das Käfersymbol und das Formular «Wunsch oder Änderungsvorschlag» bleiben. Ergänze
CHANGELOG.md, führe alle Tests aus (npm test) und lege einen Pull Request gegen main an.
```

So schliesst du den Vorgang ab:

1. Warte im Pull Request des Agenten, bis «Prüfungen bestanden» einen grünen Haken zeigt, und sieh dir die Änderungen an (Reiter **Files changed**).
2. Klicke auf **Merge pull request** und dann auf **Confirm merge**. Oben erscheint **Merged** in Violett.
3. Das Etikett verschwindet erst mit der nächsten Veröffentlichung ([release.md](release.md)) und danach im Artefakt auf claude.ai ([artefakt-erstellen.md](artefakt-erstellen.md)).

## Produktdokumentation

Die Produktdokumentation (`docs/dokumentation/index.html`, im Web unter [sem-sgg.github.io/lectora/dokumentation.html](https://sem-sgg.github.io/lectora/dokumentation.html)) muss zum aktuellen Stand von Lectora passen. Wer eine Funktion, die Oberfläche oder einen Bedienweg ändert, führt sie auf Deutsch, Französisch und Italienisch nach; das verlangt [AGENTS.md](../AGENTS.md#produktdokumentation). Jeder Pull Request nennt in seiner Beschreibung, ob die Dokumentation nachgeführt ist.

Zwei automatische Prüfungen kontrollieren das. Scheitert eine davon (rotes Kreuz bei den Prüfungen → **Details**), sagt ihre Meldung, was nicht stimmt und wie es zu beheben ist:

- `tools/release_check.py` (erster Schritt der Prüfungen und der Veröffentlichung): prüft die Versionsangaben in der Dokumentation. Erste und zweite Zahl müssen mit `package.json` übereinstimmen. Bei einer Korrekturversion (nur die letzte Zahl steigt) musst du die Dokumentation also nicht ändern; bei einer Neben- oder Hauptversion schon. Die Meldung nennt die Datei, die Version in der Dokumentation, die erwartete Version und die Behebung (meist einen Auftrag an einen Agenten), aber keine Zeilennummer.
- `tools/doku_check.py` (läuft nach dem Bauen): prüft, ob die Zahl der Kriterien, die Zahl der Erlasse und die Dateigrössen zum aktuellen Stand passen. Die Meldung nennt die Datei, die Zeile, die veraltete Angabe und den richtigen Wert.

Kleine Textkorrekturen kannst du auf GitHub direkt in `docs/dokumentation/index.html` machen (alle drei Sprachen). Die Bildschirmfotos liegen daneben im Ordner `bilder`. Meldet eine der Prüfungen eine Abweichung, kopierst du die Meldung und gibst sie mit diesem Auftrag an einen KI-Agenten:

```text
Im Repository SEM-SGG/lectora meldet die Prüfung der Produktdokumentation: <Meldung hier einfügen>. Ziehe
docs/dokumentation/index.html nach AGENTS.md nach: Versionsangaben, Kennzahlen und betroffene Texte in Deutsch,
Französisch und Italienisch. Lege einen Pull Request gegen main an.
```
