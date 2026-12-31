  /* ---------- Nachprüfung: neue Fassung eines Dokuments ---------- */
  /** Text der Referenzabsätze eines Vergleichsbefunds (Ort des Befunds in der Nachprüfung). */
  function refTextOf(f) {
    const rd = f.refPara && f.refPara.length ? docById(f.refDoc) : null;
    return rd ? clip(f.refPara.map(k => rd.paras[k] ? rd.paras[k].text : '').join(' '), 400) : '';
  }
  const cmpsOf = (doc) => Object.values(S.cmp).filter(c => c.tgt === doc.id);
  const pairsOf = (doc) => new Set(cmpsOf(doc).map(c => c.ref));
  const aiPairsOf = (doc) => new Set(cmpsOf(doc).filter(c => S.cmpAi[c.id] && S.cmpAi[c.id].state === 'done').map(c => c.ref));
  /** Zuordnung gegenüber der vorherigen Fassung (DP.recheck.classify), zwischengespeichert, solange sich die Befundlisten nicht ändern.
      Übernimmt beim ersten Mal je Befund «ignoriert» und den Fehlalarm, wo der Befund geblieben ist; angenommene und abgelehnte
      Vorschläge bleiben offen, weil der Text neu ist. */
  const rcCache = new WeakMap();
  function recheckOf(doc) {
    const v = doc && S.versions[doc.id]; if (!v) return null;
    const all = findingsOf(doc), r = S.res[doc.id];
    const dy = S.duty[doc.id];
    const parts = [v, r && r.rule, r && r.ai, r && r.aiState, dy && dy.findings, dy && dy.state].concat(cmpsOf(doc).flatMap(c => [c, S.cmpAi[c.id] && S.cmpAi[c.id].list, S.cmpAi[c.id] && S.cmpAi[c.id].state, S.dutyCmp[c.id] && S.dutyCmp[c.id].findings, S.btKept[c.id] && S.btKept[c.id].length]), S.settings.off.size);
    const c = rcCache.get(doc);
    if (c && c.n === all.length && c.parts.length === parts.length && c.parts.every((x, k) => x === parts[k])) return c.res;
    const res = DP.recheck.classify({ findings: v.findings, paraMap: v.paraMap, checked: new Set(v.checked), pairs: new Set(v.pairs), aiPairs: new Set(v.aiPairs), paras: v.paras },
      { findings: all, checked: checkedOf(doc), pairs: pairsOf(doc), aiPairs: aiPairsOf(doc), paras: doc.paras, refText: refTextOf });
    for (const f of all) {
      if (f.rcSeen) continue; f.rcSeen = true;
      const o = res.stay.get(f.id); if (!o) continue;
      if (o.fa) Object.assign(f, { fa: true, faNote: o.faNote, faParams: o.faParams, dismissed: true, accepted: false });
      else if (o.st === 'ignored' && !f.fix) f.dismissed = true;
    }
    rcCache.set(doc, { parts, n: all.length, res });
    return res;
  }
  /** Geladenes Dokument derselben Sprache, das die neue Datei ersetzen könnte: gleicher Name, sonst sehr ähnlicher Text (Dice ab 0.7; Fassungen derselben Weisung liegen in den Testdateien bei 0.75 bis 1, verschiedene Dokumente höchstens bei 0.42). */
  function versionCandidate(doc, pool) {
    const same = (d) => S.docs.includes(d) && (d.lang === doc.langAuto || d.langAuto === doc.langAuto);
    const byName = pool.find(d => same(d) && d.name === doc.name);
    if (byName) return { doc: byName, why: 'same' };
    let best = null, bs = 0;
    for (const d of pool) if (same(d)) { const x = DP.recheck.similarity(d, doc); if (x > bs) { bs = x; best = d; } }
    return bs >= 0.7 ? { doc: best, why: 'sim' } : null;
  }
  /** Rückfrage: neue Fassung oder eigenes Dokument? Escape und Schliessen gelten als «eigenes Dokument» (nichts geht verloren).
      Nicht exportierte Entscheide nennt sie selbst; eine zweite Rückfrage (askLoss) folgt darum nicht. */
  function askVersion(doc, m) {
    return new Promise((done) => {
      let ans = 'separate';
      dialog((d, close) => {
        d.setAttribute('aria-labelledby', 'dlgTitle');
        app(d, h('div', { class: 'dlg-body' }, h('h2', { id: 'dlgTitle' }, t('ver.dlg.t', { name: m.doc.name })),
          h('p', null, t('ver.dlg.' + m.why, { file: doc.name, name: m.doc.name, lang: cap(t('lang.' + m.doc.lang)) })), h('p', null, t('ver.dlg.q')),
          unexportedDoc(m.doc) ? h('div', { class: 'notice', 'data-fid': 'dec-warn' }, icon('warning_fill'), h('span', null, t('dec.ver', { name: m.doc.name }))) : null),
          h('div', { class: 'dlg-actions' },
            h('button', { type: 'button', class: 'btn text', 'data-fid': 'ver-separate', 'data-autofocus': true, onclick: () => { ans = 'separate'; close(); } }, t('ver.dlg.separate')),
            h('button', { type: 'button', class: 'btn', 'data-fid': 'ver-version', onclick: () => { ans = 'version'; close(); } }, icon('file_diff', 'sm'), t('ver.dlg.version'))));
        d.addEventListener('close', () => done(ans), { once: true });
      });
    });
  }
  /** Auf GitHub Pages (WEB) und im Artefakt (CL_BLOCK): Dokument mit Vermerk INTERN, VERTRAULICH oder GEHEIM. Erklärung statt Prüfung; das
      Dokument wird nicht geladen. Texte je Ausgabe (web.* bzw. art.*). Erhält nur Dateiname und Vermerk (keinen Verweis auf das
      Dokumentobjekt). Löst auf, sobald der Dialog schliesst. */
  function webClassifBlocked(name, label, back) {
    const x = WEB ? { t: t('web.block.t'), p: t('web.block.p', { name, label }), p2: t('web.block.p2'), heur: t('web.heur') }
      : { t: t('art.block.t'), p: t('art.block.p', { name, label }), p2: t('art.block.p2'), heur: t('art.heur') };
    return new Promise((done) => {
      dialog((d, close) => {
        d.setAttribute('aria-labelledby', 'dlgTitle');
        app(d, h('div', { class: 'dlg-body', 'data-fid': 'web-classif-blocked' }, h('h2', { id: 'dlgTitle' }, x.t),
          h('div', { class: 'notice err' }, icon('gpp_maybe'), h('span', null, x.p)),
          h('p', null, x.p2), h('p', { class: 'help' }, x.heur)),
          h('div', { class: 'dlg-actions' },
            h('a', { class: 'btn text', href: DOWNLOAD_URL, target: '_blank', rel: 'noopener noreferrer', 'data-fid': 'webblock-dl', 'data-tip': t('tip.webSave') }, icon('download', 'sm'), t('web.save')),
            h('button', { type: 'button', class: 'btn', 'data-fid': 'webblock-close', 'data-autofocus': true, onclick: close }, t('btn.close'))));
        d.addEventListener('close', () => done(), { once: true });
      }, back);
    });
  }
  /** Rückfrage, bevor nicht exportierte Entscheide verloren gehen. title und go: Titel und Knopf zum Fortfahren, lines: Absätze,
      back: Fokusziel nach «Abbrechen» und Escape (die Ansicht kann inzwischen neu gezeichnet sein). Ergebnis: fortfahren? */
  function askLoss(title, lines, go, back) {
    return new Promise((done) => {
      let ok = false;
      dialog((d, close) => {
        d.setAttribute('aria-labelledby', 'dlgTitle');
        app(d, h('div', { class: 'dlg-body' }, h('h2', { id: 'dlgTitle' }, title), lines.map(x => h('p', null, x))),
          h('div', { class: 'dlg-actions' },
            h('button', { type: 'button', class: 'btn text', 'data-fid': 'dec-cancel', 'data-autofocus': true, onclick: close }, t('btn.cancel')),
            h('button', { type: 'button', class: 'btn danger', 'data-fid': 'dec-go', onclick: () => { ok = true; close(); } }, go)));
        d.addEventListener('close', () => { if (!ok) applyFocus([back, '#view'], true); done(ok); }, { once: true });
      });
    });
  }
  /** Papierkorb: fragt nach, wenn mit dem Dokument nicht exportierte Entscheide entfallen (eigene oder aus Vergleichen, deren Referenz es ist). */
  async function confirmRemove(doc) {
    const lines = (unexportedDoc(doc) ? [t('dec.rm', { name: doc.name })] : []).concat(unexportedCmps(doc).map(d => t('dec.cmp', { name: d.name })));
    if (!lines.length || await askLoss(t('docs.remove', { name: doc.name }), lines, t('btn.confirm'), 'rm-' + doc.id)) removeDoc(doc);
  }
  /** «Neue Fassung laden»: Dateiauswahl für genau dieses Dokument. */
  let verFor = null;
  function pickVersion(doc, focus) { verFor = { id: doc.id, focus }; $('verFile').click(); }
  const otherLang = (old, nu) => nu.langAuto !== old.lang && nu.langAuto !== old.langAuto;
  /** Ersetzt old durch die neue Fassung nu. Behalten wird nur, was die Nachprüfung braucht: Absatztexte und Befunde mit Entscheiden
      der alten Fassung, im Arbeitsspeicher; die Dateidaten der alten Fassung gibt das Tool frei. Liefert die Angaben der Meldung
      oder { err }, wenn die Fassung nicht passt (Text als Funktion, siehe loadErrNote). */
  function replaceVersion(old, nu) {
    if (otherLang(old, nu)) return { err: () => t('ver.err.lang', { file: nu.name, name: old.name, lang: cap(t('lang.' + old.lang)) }) };
    const types = nu.format === 'pptx' ? ['praesentation', 'bericht'] : ['weisung', 'konzept', 'aktennotiz', 'bericht'];
    Object.assign(nu, { id: old.id, lang: old.lang, type: types.includes(old.type) ? old.type : nu.typeAuto, demo: old.demo });
    // Vor jeder Änderung prüfen: Wirft eine Regel, bleibt die bisherige Fassung mit Ergebnis und Entscheiden bestehen
    const res = R.runRules(nu, S.settings);
    recheckOf(old);
    const prev = S.versions[old.id];
    const snap = { name: old.name, format: old.format, lang: old.lang, n: (prev ? prev.n : 1) + 1,
      paras: old.paras.map(p => ({ i: p.i, text: p.text, kind: p.kind, level: p.level, loc: Object.assign({}, p.loc) })),
      findings: findingsOf(old).map(f => DP.recheck.slim(f, stOf(f), refTextOf(f))),
      checked: Array.from(checkedOf(old)), pairs: Array.from(pairsOf(old)), aiPairs: Array.from(aiPairsOf(old)),
      paraMap: DP.recheck.mapParas(old.paras, nu.paras) };
    const r = S.res[old.id]; if (r && r.ctl) r.ctl.abort();
    // Pflichtenmatrix der alten Fassung verwerfen (die Ansicht sagt es); Rückübersetzung und Abgleich mit dieser Fassung ebenso
    const dy = S.duty[old.id]; if (dy) { if (dy.ctl) dy.ctl.abort(); delete S.duty[old.id]; S.dutyStale[old.id] = true; }
    dropAiOf(old.id);
    const pairs = [];
    for (const cid in S.cmp) {
      const c = S.cmp[cid]; if (c.ref !== old.id && c.tgt !== old.id) continue;
      pairs.push([c.ref, c.tgt]); if (S.cmpAi[cid] && S.cmpAi[cid].ctl) S.cmpAi[cid].ctl.abort(); delete S.cmpAi[cid];
      // Vergleiche mit der alten Fassung als Zielfassung beginnen neu; als Referenz behalten sie die Entscheide der anderen Fassung
      if (c.tgt === old.id) delete S.cmp[cid];
    }
    old.buffer = null; old.geo = null;
    S.docs[S.docs.indexOf(old)] = nu;
    S.res[old.id] = { ai: [], aiState: 'idle', rule: res.findings, checked: res.checked };
    for (const [a, b] of pairs) { const A = docById(a), B = docById(b); if (A && B) compareKeep(A, B); }
    S.versions[old.id] = snap;
    for (const d of S.docs) recheckOf(d);
    const rc = recheckOf(nu);
    S.cur = nu.id;
    const n1 = rc.resolved.length, n2 = rc.stay.size, n3 = rc.fresh.size;
    return { file: nu.name, name: old.name, a: num(n1) + ' ' + tn('rc.done', n1), b: num(n2) + ' ' + tn('rc.stay', n2), c: num(n3) + ' ' + tn('rc.new', n3) };
  }
  function loadDemo() {
    const files = Object.entries(globalThis.DP_DEMO || {}).map(([name, b64]) => { const bin = atob(b64); const u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return new File([u], name); });
    addFiles(files, true);
  }
  function removeDoc(doc) {
    const at = S.docs.indexOf(doc);
    S.docs = S.docs.filter(d => d !== doc); delete S.res[doc.id]; delete S.versions[doc.id];
    for (const id in S.cmp) if (S.cmp[id].ref === doc.id || S.cmp[id].tgt === doc.id) { delete S.cmp[id]; delete S.cmpAi[id]; }
    if (S.duty[doc.id] && S.duty[doc.id].ctl) S.duty[doc.id].ctl.abort();
    delete S.duty[doc.id]; delete S.dutyStale[doc.id]; dropAiOf(doc.id);
    doc.buffer = null; doc.geo = null;
    if (S.cur === doc.id) S.cur = S.docs[0] ? S.docs[0].id : null;
    if (S.ref === doc.id) S.ref = null; if (S.tgt === doc.id) S.tgt = null; if (S.tgt2 === doc.id) S.tgt2 = null;
    // Fokus auf das nächste Dokument (sonst das vorherige), ohne Dokumente auf «Dateien auswählen»
    const k = Math.min(at, S.docs.length - 1);
    S.focus = k >= 0 ? ['rm-' + S.docs[k].id, 'pick', '#view'] : ['pick', 'demo', '#view'];
    suggestPair(); snack(t('docs.removed', { name: doc.name })); render();
  }
  /** Alles verwerfen ohne Rückmeldung (beim Verlassen der Seite). */
  function dropAll() {
    for (const d of S.docs) { d.buffer = null; d.geo = null; }
    rwClear(); undoStack.length = 0; revokeBlobs();
    Object.assign(S, { docs: [], res: {}, cmp: {}, cmpAi: {}, versions: {}, cur: null, ref: null, tgt: null, tgt2: null, route: 'docs', enter: true, focus: null, reveal: null }, DEFAULTS(), AIX());
    clearSnack(); $('dlg').replaceChildren(); $('view').replaceChildren();
  }
  function clearSession() {
    for (const d of S.docs) { d.buffer = null; d.geo = null; }
    for (const id in S.res) if (S.res[id].ctl) S.res[id].ctl.abort();
    for (const id in S.cmpAi) if (S.cmpAi[id].ctl) S.cmpAi[id].ctl.abort();
    for (const id in S.duty) if (S.duty[id].ctl) S.duty[id].ctl.abort();
    if (S.bt && S.bt.ctl) S.bt.ctl.abort();
    rwClear();
    // Rückgängig-Stapel und noch gültige Download-Adressen (blob:) gehören zur Sitzung
    undoStack.length = 0;
    revokeBlobs();
    // Alles auf den Ausgangszustand: Dokumente, Ergebnisse, Einstellungen, Filter, Prüfparameter, eigene Kriterien, Ansichten, KI-Ergebnisse
    Object.assign(S, { docs: [], res: {}, cmp: {}, cmpAi: {}, versions: {}, cur: null, ref: null, tgt: null, tgt2: null, route: 'docs', enter: true, focus: null, reveal: null }, DEFAULTS(), AIX());
    clearSnack(); $('dlg').replaceChildren();
    render();
    // Die Schaltfläche zum Leeren ist danach gesperrt: der Fokus geht auf den Inhaltsbereich
    $('view').focus({ preventScroll: true });
    snack(t('ses.clear.done'));
  }

