  /* ---------- Prüfläufe ---------- */
  function sig(f) { return [f.crit, f.key, f.para, f.start, f.quote].join('|'); }
  /** Entscheide (und Fehlalarm, Notiz, Stand der Nachprüfung) von einer früheren Prüfung derselben Fassung übernehmen. */
  function keepDecisions(fresh, old) {
    const keep = new Map();
    for (const f of old || []) keep.set(sig(f), f);
    for (const f of fresh) { const o = keep.get(sig(f)); if (!o) continue;
      f.dismissed = o.dismissed; f.accepted = o.accepted; f.fa = o.fa; f.faNote = o.faNote; f.faParams = o.faParams; f.rcSeen = o.rcSeen;
      if (o.fix && f.fix) { f.fix.repl = o.fix.repl; if (o.fix.orig != null) f.fix.orig = o.fix.orig; }
      // Formulierungsvorschlag von Claude zu einem Befund ohne eigenen Vorschlag: bleibt bei gleicher Stelle erhalten
      else if (o.fix && o.fixAi && !f.fix) { f.fix = Object.assign({}, o.fix); f.fixAi = true; f.fixWarn = o.fixWarn; } }
  }
  function runRules(doc) {
    const old = S.res[doc.id];
    const r = R.runRules(doc, S.settings);
    keepDecisions(r.findings, old && old.rule);
    S.res[doc.id] = Object.assign(old || { ai: [], aiState: 'idle' }, { rule: r.findings, checked: r.checked });
  }
  /** Vergleich neu berechnen; Entscheide zu Befunden, die gleich bleiben, gehen nicht verloren. */
  function compareKeep(a, b) {
    const id = a.id + '>' + b.id, old = S.cmp[id], c = DP.align.compare(a, b, S.settings);
    keepDecisions(c.findings, old && old.findings);
    return (S.cmp[id] = c);
  }
  function rerunAll() {
    for (const d of S.docs) runRules(d);
    for (const id in S.cmp) { const c = S.cmp[id]; const a = docById(c.ref), b = docById(c.tgt); if (a && b) compareKeep(a, b); else delete S.cmp[id]; }
    for (const d of S.docs) dutyGapsOf(d);
    dutySync();
    for (const d of S.docs) recheckOf(d);
  }
  function cmpOf(a, b) {
    if (!a || !b || a === b) return null;
    const id = a.id + '>' + b.id;
    if (!S.cmp[id]) { S.cmp[id] = DP.align.compare(a, b, S.settings); recheckOf(b); }
    return S.cmp[id];
  }
  const ensureCmp = () => cmpOf(docById(S.ref), docById(S.tgt));
  function suggestPair() {
    if (!(docById(S.ref) && docById(S.tgt) && S.ref !== S.tgt)) {
      if (S.docs.length < 2) { S.ref = S.docs[0] ? S.docs[0].id : null; S.tgt = null; S.tgt2 = null; return; }
      const ref = S.docs.find(d => d.lang === 'de') || S.docs[0];
      const tgt = S.docs.find(d => d !== ref && d.lang !== ref.lang) || S.docs.find(d => d !== ref);
      S.ref = ref.id; S.tgt = tgt.id;
    }
    // Dritte Fassung für «Alle drei»: möglichst eine weitere Sprache
    if (docById(S.tgt2) && S.tgt2 !== S.ref && S.tgt2 !== S.tgt) return;
    const a = docById(S.ref), b = docById(S.tgt), rest = S.docs.filter(d => d !== a && d !== b);
    const c = rest.find(d => d.lang !== a.lang && d.lang !== b.lang) || rest[0];
    S.tgt2 = c ? c.id : null;
  }

  let pdfLoading = null, pdfLibLoading = null;
  /** Offline-Ausgabe: pdf.js ist eingebettet; die Hilfsdatei (Worker) startet aus dem eingebetteten Text über eine blob:-Adresse. */
  function offlineWorker() {
    const W = pdfjsLib.GlobalWorkerOptions;
    if (!DP.offline || W.workerPort) return;
    const src = $('pdfWorkerSrc');
    if (src) W.workerPort = new Worker(URL.createObjectURL(new Blob(['(' + DP.pdfErgaenzung + ')();\n', src.textContent], { type: 'text/javascript' })));
  }
  function loadPdfJs() {
    if (globalThis.pdfjsLib) { offlineWorker(); return Promise.resolve(); }
    if (!pdfLoading) pdfLoading = new Promise((ok, fail) => {
      const libs = globalThis.DP_LIBS || {};
      const s = document.createElement('script'); s.type = 'module'; s.src = libs.pdf;
      if (libs.pdfSri) { s.integrity = libs.pdfSri; s.crossOrigin = 'anonymous'; s.referrerPolicy = 'no-referrer'; }
      // Artefakt- und Testausgabe: Die Hilfsdatei (Worker) kommt ebenfalls als Skript-Element mit Integritätsprüfung. pdf.js findet dann
      // globalThis.pdfjsWorker und liest PDF-Dateien im Hauptthread (kein nachgeladener Code ohne Prüfung).
      s.onload = () => {
        const w = document.createElement('script'); w.type = 'module'; w.src = libs.worker;
        if (libs.workerSri) { w.integrity = libs.workerSri; w.crossOrigin = 'anonymous'; w.referrerPolicy = 'no-referrer'; }
        w.onload = () => ok();
        w.onerror = () => { pdfLoading = null; fail(new Error('pdfjs')); };
        document.head.append(w);
      };
      s.onerror = () => { pdfLoading = null; fail(new Error('pdfjs')); };
      document.head.append(s);
    });
    return pdfLoading;
  }
  /** pdf-lib (Anmerkungen in PDF-Kopien) erst laden, wenn jemand eine PDF-Datei mit Kommentaren exportiert. */
  function loadPdfLib() {
    if (globalThis.PDFLib) return Promise.resolve();
    if (!pdfLibLoading) pdfLibLoading = new Promise((ok, fail) => {
      const libs = globalThis.DP_LIBS || {};
      if (!libs.pdflib) { pdfLibLoading = null; fail(new Error('pdflib')); return; }
      const s = document.createElement('script'); s.src = libs.pdflib;
      if (libs.pdflibSri) { s.integrity = libs.pdflibSri; s.crossOrigin = 'anonymous'; s.referrerPolicy = 'no-referrer'; }
      s.onload = () => ok();
      s.onerror = () => { pdfLibLoading = null; fail(new Error('pdflib')); };
      document.head.append(s);
    });
    return pdfLibLoading;
  }

  const nextPaint = () => new Promise(r => requestAnimationFrame(() => setTimeout(r, 0)));
  const isJsonFile = (f) => /\.json$/i.test(f.name) || f.type === 'application/json';
  /** Dateien einlesen. Profildateien (.json oder Inhalt eines Lectora-Profils) gehen an loadProfileFile, Dokumente in die Prüfung.
      opts.versionOf: Kennung des Dokuments, das die Datei als neue Fassung ersetzt; ohne diese Angabe fragt das Tool nach, wenn eine
      Datei gleich heisst wie ein schon geladenes Dokument oder dessen Text weitgehend gleicht (gleiche Sprache). opts.focus: Fokusziel. */
  let adding = false;
  async function addFiles(files, demo, opts) {
    files = Array.from(files); opts = opts || {};
    // Während der Rückfrage zu einer neuen Fassung ist S.busy leer: ein zweites Ablegen wartet nicht, es wird übergangen
    if (!files.length || S.busy || adding) return;
    adding = true;
    try { await readFiles(files, demo, opts); } finally { adding = false; }
  }
  async function readFiles(files, demo, opts) {
    const before = S.docs.slice(), profs = files.filter(isJsonFile);
    // errs: Fehler dieses Laufs als Funktionen, die den Text in der Sprache der Oberfläche liefern (loadErrNote)
    const errs = [];
    let ok = 0, ver = null;
    for (const file of files.filter(f => !isJsonFile(f))) {
      S.busy = t('docs.reading', { name: file.name }); render();
      let doc = null;
      try {
        if (file.size > MAX_BYTES) { errs.push(() => t('docs.err.big', { name: file.name })); continue; }
        if (/\.pdf$/i.test(file.name) || file.type === 'application/pdf') await loadPdfJs();
        // Erst die Fortschrittsanzeige zeichnen lassen: das Lesen kann den Hauptthread eine Weile beanspruchen
        await nextPaint();
        doc = await DP.parse.parseFile(file);
        doc.demo = !!demo;
        // Auf GitHub Pages und im Artefakt: INTERN, VERTRAULICH und GEHEIM (und Entsprechungen) nie laden und nie prüfen (CL_BLOCK). Vor
        // der Fassungsrückfrage, damit auch «Neue Fassung laden» geschützt ist; ein verworfenes Dokument bleibt nirgends liegen.
        const cl = CL_BLOCK && !demo ? doc.meta.classification : null;
        if (cl && cl.level >= 1) { S.busy = null; render(); await webClassifBlocked(doc.name, cl.label, opts.focus || 'pick'); continue; }
        let target = opts.versionOf ? docById(opts.versionOf) : null;
        // Nicht exportierte Entscheide der bisherigen Fassung: erst fragen; bei anderer Sprache weist replaceVersion die Datei ohnehin ab
        if (target && !otherLang(target, doc) && unexportedDoc(target)) {
          S.busy = null; render();
          if (!await askLoss(t('ver.load'), [t('dec.ver', { name: target.name }), t('dec.ver.no')], t('ver.load'), opts.focus)) continue;
        }
        if (!target && !demo) {
          const m = versionCandidate(doc, before);
          if (m) { S.busy = null; render(); if (await askVersion(doc, m) === 'version') target = m.doc; }
        }
        if (target) { const r = replaceVersion(target, doc); if (r.err) errs.push(r.err); else ver = r; continue; }
        // Erst prüfen, dann ablegen: Wirft eine Regel, steht das Dokument sonst ohne Ergebnis als «Bestanden» in der Liste
        runRules(doc); S.docs.push(doc); ok++;
        if (!S.cur) S.cur = doc.id;
      } catch (e) {
        // Ohne Endung .json, aber mit dem Inhalt eines Profils: als Profil behandeln statt als nicht unterstütztes Dokument
        if (e && e.message === 'unsupported' && file.size <= DP.profile.MAX_BYTES && DP.profile.looksLikeProfile(await file.text().catch(() => ''))) { profs.push(file); continue; }
        const m = e && e.message;
        const k = doc ? 'docs.err.check' : m === 'unsupported' ? 'docs.err.unsupported' : m === 'xml' ? 'docs.err.xml' : m === 'empty' ? 'docs.err.empty' : m === 'unzip' ? 'docs.err.unzip' : 'docs.err.read';
        errs.push(() => t(k, { name: file.name, mb: num(DP.parse.PART_MAX / 1048576) }));
      }
    }
    S.busy = null; suggestPair();
    // Fehler ersetzen den Hinweis des letzten Laufs; ein Lauf ohne Fehler räumt ihn weg, sobald etwas geladen ist
    if (errs.length || ok || ver) S.loadErr = errs.length ? { list: errs, said: false } : null;
    if (ver) snack(t('ver.done', ver)); else if (ok) snack(tn('docs.added', ok));
    if (opts.focus) S.focus = [opts.focus];
    render();
    if (errs.length) {
      const note = $('view').querySelector('[data-fid="load-err"]');
      if (note) note.scrollIntoView({ block: 'nearest' });
      if (!ok && !ver) {
        snack(errs.length === 1 ? errs[0]() : tn('docs.err.t', errs.length));
        // Den Hinweis sagt role=alert an; dieselbe Meldung unten ist dann nur sichtbar, sonst hört man den Fehler doppelt
        if (note) snackEl.setAttribute('aria-hidden', 'true');
      }
    }
    if (profs.length) loadProfileFile(profs[0], profs.slice(1));
  }

