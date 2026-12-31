  const { t, tn, num } = DP.i18n;
  const R = DP.rules, L = DP.lang;
  const ICONS = globalThis.DP_ICONS || {};
  /** Offline-Ausgabe ohne Versionsabfrage (node build.mjs --offline --no-update-check): Texte mit der Endung .nc, wo es sie gibt. */
  const okey = (k) => DP.offline && !DP.updateCheck && (k + '.nc') in DP.i18n.DICT.de ? k + '.nc' : k;
  const SVGNS = 'http://www.w3.org/2000/svg';
  const SVG_TAGS = new Set(['svg', 'path', 'circle']);
  const MAX_BYTES = 60 * 1024 * 1024;
  /** Feste Adressen, nie aus einer Antwort. RELEASE_URL: Seite der neusten Ausgabe («Auf GitHub nachsehen» im Altershinweis).
      DOWNLOAD_URL: die Datei Lectora.html der neusten Ausgabe direkt («Neue Version herunterladen», «Als Datei speichern»); der Name
      Lectora.html ist deshalb fest (Workflow release). DOC_URL: Produktdokumentation auf GitHub Pages. ISSUE_URL: Fehler melden.
      CONTACT: Funktionsadresse der Sektion für Rückmeldungen ohne GitHub-Konto. */
  const RELEASE_URL = 'https://github.com/SEM-SGG/lectora/releases/latest';
  const DOWNLOAD_URL = RELEASE_URL + '/download/Lectora.html';
  const DOC_URL = 'https://sem-sgg.github.io/lectora/dokumentation.html';
  const ISSUE_URL = 'https://github.com/SEM-SGG/lectora/issues/new/choose';
  const CONTACT = 'sektion-grenze@sem.admin.ch';
  /** Erprobungsphase: true zeigt das Etikett «BETA» rechts neben der Wortmarke (alle Ausgaben). false blendet nur das Etikett aus;
      das Symbol «Fehler melden oder Änderung vorschlagen» (ISSUE_URL) bleibt. Ablauf: docs/pflege.md, «BETA-Kennzeichnung entfernen». */
  const BETA = true;
  /** Offline-Ausgabe über http(s) geöffnet, also auf GitHub Pages oder einem Webserver: Dokumente mit Klassifizierungsvermerk (INTERN,
      VERTRAULICH, GEHEIM) prüft Lectora dort nicht (readFiles, Datenregel der SGG). Als lokale Datei (file:) und in der Artefakt-Ausgabe gilt WEB nicht. */
  const WEB = !!DP.offline && /^https?:$/.test(location.protocol);
  /** Dokumente mit Klassifizierungsvermerk lädt Lectora nicht: auf der Webseite (WEB) und in der Artefakt-Ausgabe (DP.offline ist false).
      In beiden liefert eine fremde Infrastruktur den Programmcode bei jedem Aufruf aus (GitHub Pages bzw. claude.ai mit Bibliotheken von
      cdnjs). Nur die gespeicherte Datei Lectora.html (file:) prüft alle Stufen. Datenregel der SGG; die Sperre der KI-Funktionen (aiBlocked)
      bleibt als zweite Sicherung. */
  const CL_BLOCK = WEB || !DP.offline;

  /** Einstellungen und Ansichtszustände mit ihren Ausgangswerten; «Sitzung leeren» setzt alle darauf zurück. */
  const DEFAULTS = () => ({
    // rc: Filter der Nachprüfung ('new' neue, 'stay' gebliebene Befunde)
    filter: { sev: null, cat: null, hidden: false, rc: null }, cmpOnly: true, cmpMode: 'pair',
    // actsText/acts: eigene Erlasse (Zeilen «SR; DE; FR; IT» bzw. gelesen mit DP.erlasse.parseCustom); bleiben in settings für eine spätere Profildatei
    settings: { off: new Set(), custom: '', termsText: '', terms: [], params: {}, actsText: '', acts: [] },
    author: 'Lectora', expComments: true, expLang: {}, limit: 150, rowLimit: 300,
    // Prüfansicht: Dokument oder Liste, gewählter Befund, offene Werkzeugleiste, Anzahl gezeigter Absätze, erfüllte Kriterien offen bzw. vollständig
    view: 'doc', sel: null, tb: null, paraLimit: 150, metOpen: true, metAll: false, rcOpen: true, rcAll: false,
    // Kriterienkatalog: aufgeklappte Abschnitte; Anleitung: Sprungziel nach dem Wechsel
    critOpen: new Set(), anchor: null,
    // Prüfprofil: geladenes bzw. gespeichertes Profil {name, sig, how: 'loaded'|'saved'} und eingegebener Name (null: Vorgabe);
    // Rückmeldung zu den Regeln: Textstellen beilegen (aus, bis die Person es ausdrücklich einschaltet)
    profile: null, profName: null, fbQuotes: false, profStd: null,
    // Vergleiche, die trotz offensichtlich verschiedener Dokumente gezeigt werden sollen (Kennung des Vergleichs → true)
    cmpForce: {},
    // Dateien, die der letzte Lauf nicht laden konnte: {list: Texte als Funktionen, said: schon angesagt} (loadErrNote)
    loadErr: null
  });
  const S = Object.assign({
    // versions: je Dokument die unmittelbar vorangehende Fassung für die Nachprüfung (nur Absatztexte und Befunde mit Entscheiden)
    lang: 'de', route: 'docs', docs: [], res: {}, cmp: {}, cmpAi: {}, versions: {}, cur: null, ref: null, tgt: null, tgt2: null,
    busy: null, aiAvail: null, dlAvail: null, enter: true, focus: null, reveal: null,
    // keys: Einzeltasten-Kürzel der Prüfung (WCAG 2.1.4: abschaltbar; gilt für die Sitzung, «Sitzung leeren» lässt die Wahl stehen)
    keys: true
  }, DEFAULTS(), AIX());
  DP.state = S;
  /** Ergebnisse der KI-Funktionen (nur im Arbeitsspeicher; «Sitzung leeren» setzt sie zurück):
      duty: Pflichtenmatrix je Dokument; dutyCmp: Abgleich zweier Matrizen je Vergleich; dutyStale: Matrix einer ersetzten Fassung verworfen;
      bt: Rückübersetzung des gewählten Paars; btKept: von Hand festgehaltene Abweichungen je Vergleich; rwOk: Zustimmung zu
      Formulierungsvorschlägen für diese Sitzung; aiPause: nach «ausgelastet» bis zu diesem Zeitpunkt keine neue Anfrage;
      pin: Stelle aus der Pflichtenmatrix in der Dokumentansicht; dutyGaps, dutySort, dutySynAll, btShow, btSort, btNote: Ansicht */
  function AIX() { return { duty: {}, dutyCmp: {}, dutyStale: {}, bt: null, btKept: {}, rwOk: false, aiPause: 0, pin: null, dutyGaps: false, dutySort: null, dutySynAll: false, btShow: true, btSort: false, btNote: null }; }
  /** Weicht eine Einstellung oder ein Ansichtszustand vom Ausgangswert ab? */
  function settingsChanged() {
    const d = DEFAULTS(), s = S.settings, F = S.filter;
    return S.author !== d.author || S.expComments !== d.expComments || Object.keys(S.expLang).length > 0 || S.view !== d.view || S.metOpen !== d.metOpen || S.metAll !== d.metAll || S.rcOpen !== d.rcOpen || S.rcAll !== d.rcAll ||
      S.critOpen.size > 0 || !!(F.sev || F.cat || F.hidden || F.rc) || !!S.profile || S.profName != null || S.fbQuotes || S.cmpOnly !== d.cmpOnly || S.cmpMode !== d.cmpMode || s.off.size > 0 || !!s.custom || !!s.termsText || s.terms.length > 0 || !!s.actsText || s.acts.length > 0 ||
      Object.keys(s.params).length > 0 || S.limit !== d.limit || S.rowLimit !== d.rowLimit || S.paraLimit !== d.paraLimit;
  }
  const canClear = () => S.docs.length > 0 || !!S.loadErr || settingsChanged();
  function updateClear() { const b = $('clearBtn'); if (b) b.disabled = !canClear(); profStateRefresh(); }

