  /* ---------- Ansicht: Export ---------- */
  /** Befund aus einer KI-Funktion (KI-Prüfung, Bedeutungsvergleich, Pflichtenmatrix, festgehaltene Rückübersetzung)? */
  const aiFinding = (f) => f.source === 'ai';
  /** Kennung eines Befunds in Exporten: «KI-Befund (Claude) · Q02 Widerspruchsfreiheit» bzw. «Q02 Widerspruchsfreiheit». */
  const expLabel = (f) => (aiFinding(f) ? t('exp.ai.mark') + ' · ' : '') + f.crit + ' ' + t('c.' + f.crit + '.t');
  /** Herkunft eines angenommenen KI-Vorschlags (für Kommentar, Anmerkung und Bericht). */
  const aiNote = (f, name) => t(f.fix && f.fix.orig != null ? 'exp.ai.note.edit' : 'exp.ai.note', { name });
  function commentText(f) {
    let s = '[' + expLabel(f) + '] ' + msgOf(f);
    const sug = f.fix ? f.fix.repl : f.hint;
    if (sug) s += '\n' + t('fd.suggest') + ': ' + sug;
    if (aiFix(f)) s += '\n' + (f.accepted ? aiNote(f, S.author.trim() || 'Lectora') : t('rw.exp'));
    else if (!f.fix && f.hint && aiFinding(f)) s += '\n' + t('rw.exp');
    if (f.bt) s += '\n' + t('bt.col.plain') + ': ' + f.bt;
    return s;
  }
  function exportPlan(doc) {
    const all = live(findingsOf(doc));
    const changes = all.filter(f => f.fix && f.accepted && f.para != null && doc.paras[f.para] && doc.paras[f.para].x != null);
    const rest = all.filter(f => !changes.includes(f) && f.crit !== 'D01' && f.crit !== 'D02');
    return { all, changes, comments: S.expComments ? rest : [] };
  }
  /** Exportdatei eines Dokuments speichern; ohne Downloads (ausserhalb von Claude und nicht offline) meldet die Seite das und bietet den
      Text an. Gespeichert: Die Entscheide dieses Dokuments gelten als exportiert (Warnung beim Verlassen, unexported). */
  async function save(blob, filename, doc) {
    const sig = doc ? decSig(doc) : null;
    const r = await saveFile(blob, filename);
    if (r === 'na') { S.dlAvail = false; snack(t('exp.na')); render(); }
    if (r === 'saved' && doc) EXPORTED.set(doc, sig);
    return r;
  }
  const baseName = (d) => d.name.replace(/\.[^.]+$/, '').replace(/[^\p{L}\p{N}._-]+/gu, '_').slice(0, 80);
  const expLangOf = (doc) => S.expLang[doc.id] || (['de', 'fr', 'it'].includes(doc.lang) ? doc.lang : S.lang);
  /** Führt fn in der Sprache der Rückmeldung aus und stellt die Sprache der Oberfläche wieder her. */
  function inLang(l, fn) { const ui = S.lang; S.lang = l; DP.i18n.set(l); try { return fn(); } finally { S.lang = ui; DP.i18n.set(ui); } }
  /** mode 'tracked': angenommene Vorschläge als nachverfolgte Änderungen; 'clean': direkt im Text. Der Rest wird in beiden Fällen Kommentar. */
  async function exportWord(doc, mode) {
    mode = mode === 'clean' ? 'clean' : 'tracked';
    const plan = exportPlan(doc);
    try {
      const L2 = expLangOf(doc), author = S.author.trim() || 'Lectora';
      // Änderungen aus einem KI-Vorschlag: eigener Autor «<Name> (KI-Vorschlag)» in der Sprache des Exports
      const aiAuthor = inLang(L2, () => t('exp.ai.author', { name: author }));
      const args = inLang(L2, () => ({
        changes: plan.changes.map(f => ({ para: f.para, start: f.fix.start, end: f.fix.end, repl: f.fix.repl, minimal: !f.fix.words, fallback: commentText(f),
          author: aiFix(f) ? aiAuthor : null, note: aiFix(f) ? '[' + expLabel(f) + '] ' + aiNote(f, author) : null })),
        comments: plan.comments.map(f => ({ para: f.para == null || !doc.paras[f.para] || doc.paras[f.para].x == null ? null : f.para, text: commentText(f) })),
        general: t('rep.general'), file: t(mode === 'clean' ? 'exp.file.clean' : 'exp.file.korr') }));
      const res = await DP.exporter.exportTracked(doc, args.changes, args.comments,
        { mode, author, initials: initialsOf(author), generalLabel: args.general });
      if (res.failed.length) snack(t('exp.partial', { n: res.failed.length }));
      await save(res.blob, baseName(doc) + '_' + args.file + '.docx', doc);
    } catch (e) { snack(t('exp.fail')); }
  }
  /** Inhalt der Kopie mit Kommentaren (PDF, PowerPoint), nach den Regeln des Word-Exports: angenommene Vorschläge immer (in Word
      nachverfolgte Änderungen, hier Kommentare mit dem Vorschlag), die übrigen offenen Befunde nur mit der Kommentaroption;
      abgelehnte, ignorierte und als Fehlalarm markierte fehlen. Textstelle: der Bereich des Vorschlags bzw. des Befunds. */
  function annotPlan(doc) {
    const all = live(findingsOf(doc));
    const acc = all.filter(f => f.fix && f.accepted && f.para != null && doc.paras[f.para]);
    const rest = all.filter(f => !acc.includes(f) && f.crit !== 'D01' && f.crit !== 'D02');
    return acc.concat(S.expComments ? rest : []);
  }
  function annotItems(doc) {
    return inLang(expLangOf(doc), () => annotPlan(doc).map(f => {
      const p = f.para != null && doc.paras[f.para] ? f.para : null;
      const rg = f.fix ? f.fix : f.start != null && f.end != null ? f : null;
      const kind = p == null || !rg ? 'note' : f.fix && !f.fix.repl && f.fix.end > f.fix.start ? 'strike' : 'mark';
      return { para: p, start: rg ? rg.start : null, end: rg ? rg.end : null, kind, slide: f.slide || null, page: f.page || null, text: commentText(f), subj: expLabel(f), f };
    }).sort((a, b) => (a.para == null ? -1 : a.para) - (b.para == null ? -1 : b.para) || (a.start || 0) - (b.start || 0)));
  }
  const initialsOf = (name) => name.split(/\s+/).map(w => w[0]).join('').slice(0, 3).toUpperCase();
  /** Signierte PDF-Datei: vor dem Export fragen. Liefert true (weiter) oder false. */
  function confirmSigned() {
    return new Promise((done) => {
      let answered = false;
      const end = (v) => { if (answered) return; answered = true; done(v); };
      dialog((d, close) => {
        d.setAttribute('aria-labelledby', 'dlgTitle');
        d.addEventListener('close', () => end(false), { once: true });
        app(d, h('div', { class: 'dlg-body' }, h('h2', { id: 'dlgTitle' }, t('exp.ann.sig.t')), h('div', { class: 'notice' }, icon('warning_fill'), h('span', null, t('exp.ann.sig.p')))),
          h('div', { class: 'dlg-actions' }, h('button', { type: 'button', class: 'btn text', 'data-fid': 'sig-cancel', 'data-autofocus': true, onclick: () => { end(false); close(); } }, t('btn.cancel')),
            h('button', { type: 'button', class: 'btn', 'data-fid': 'sig-go', onclick: () => { end(true); close(); } }, icon('download', 'sm'), t('exp.ann.sig.ok'))));
      });
    });
  }
  /** Kopie mit Kommentaren herunterladen (PDF: Anmerkungen über pdf-lib, PowerPoint: klassische Kommentare). */
  let annBusy = false;
  async function exportAnnot(doc) {
    if (annBusy) return;
    annBusy = true;
    const author = S.author.trim() || 'Lectora', file = inLang(expLangOf(doc), () => t('exp.file.ann'));
    try {
      const items = annotItems(doc);
      if (doc.format === 'pdf') {
        let opened;
        try { await loadPdfLib(); opened = await DP.annot.pdfOpen(doc); }
        catch (e) { doc.annErr = e && e.code === 'encrypted' ? 'encrypted' : 'unreadable'; S.focus = ['dl-rep']; render(); snack(t('exp.ann.err.' + doc.annErr)); return; }
        if (opened.signed && !(await confirmSigned())) { applyFocus(['dl-annot'], false); return; }
        const res = await DP.annot.exportPdf(doc, opened, items, { author });
        if (res.fallback) snack(tn('exp.ann.fallback', res.fallback));
        const r2 = await save(res.blob, baseName(doc) + '_' + file + '.pdf', doc);
        // Vorlage im Format PDF/A: Die Kopie trägt die Kennung nicht mehr (Anmerkungen sind nicht als PDF/A geprüft)
        if (res.pdfa && r2 === 'saved') snack(t('exp.ann.pdfa'));
      } else {
        let res;
        try { res = await DP.annot.exportPptx(doc, items, { author, initials: initialsOf(author) }); }
        catch (e) { doc.annErr = 'unreadable'; S.focus = ['dl-rep']; render(); snack(t('exp.ann.err.unreadable')); return; }
        await save(res.blob, baseName(doc) + '_' + file + '.pptx', doc);
      }
      applyFocus(['dl-annot'], false);
    } catch (e) { snack(t('exp.fail')); }
    finally { annBusy = false; }
  }
  function reportBlocks(doc) {
    const all = live(findingsOf(doc)), c = countsOf(all), v = verdictOf(c), m = metOf(doc), r = S.res[doc.id], nAcc = nAccepted(all);
    const scope = [t('rep.scope.rule')];
    if (r.aiState === 'done' || r.aiState === 'partial') scope.push(t('rep.scope.ai'));
    for (const id in S.cmp) if (S.cmp[id].tgt === doc.id) { const rd = docById(S.cmp[id].ref); if (rd) scope.push(t('rep.scope.cmp', { name: rd.name })); }
    const B = [{ title: t('rep.title') }, { kv: [[t('rep.doc'), doc.name], [t('rep.format'), t('fmt.' + doc.format)], [t('rep.lang'), cap(t('lang.' + doc.lang))], [t('rep.type'), t('type.' + doc.type)], [t('rep.date'), DP.i18n.date(new Date())], [t('rep.scope'), scope.join(', ')], [t('rep.result'), t('verdict.' + v) + ' (' + (nAcc ? t('rep.withacc') + '; ' : '') + t('chk.met', { a: m.met.length, b: m.checked.size }) + ')'], [t('rep.counts'), ['error', 'warn', 'info'].map(s => num(c[s]) + ' ' + t('sev.' + s + '.n')).join(', ')], [t('rep.acc'), num(nAcc)]] }, { p: [{ text: t('rep.note'), i: true }] }];
    // Angenommene Vorschläge gelten als erledigt: Ergebnis und Zahlen beziehen sich auf den korrigierten Stand
    if (nAcc) B.push({ p: [{ text: t('rep.acc.d'), i: true }] });
    if (usesVis(doc, all)) B.push({ p: [{ text: t('leg.vis'), i: true }] });
    // Nachvollziehbarkeit: abweichende Prüfparameter stehen vor den Befunden
    const chp = changedParams(true);
    if (chp.length) {
      const P = R.resolveParams(S.settings);
      B.push({ h1: t('rep.params') }, { p: t('rep.params.d') }, { table: { head: [t('rep.col.crit'), t('rep.col.param'), t('rep.col.value'), t('rep.col.def')], widths: [3000, 2900, 1860, 1860],
        rows: chp.map(p => [p.crit + ' ' + t('c.' + p.crit + '.t'), t('par.' + p.id), parVal(p, P[p.id]), parVal(p, p.def)]) } });
    }
    // Nachprüfung: Zahlen gegenüber der vorherigen Fassung und die erledigten Befunde
    const rc = recheckOf(doc), ver = S.versions[doc.id];
    if (rc) {
      B.push({ h1: t('rep.rc') }, { p: t('rep.rc.d', { name: ver.name, a: num(rc.resolved.length), b: num(rc.stay.size), c: num(rc.fresh.size) }) + (rc.skipped.length ? ' ' + tn('rc.skip', rc.skipped.length) : '') }, { p: [{ text: t('rep.rc.method'), i: true }] });
      const old = { paras: ver.paras, format: ver.format }, res = rc.resolved.slice().sort((a, b) => (a.para == null ? -1 : a.para) - (b.para == null ? -1 : b.para));
      if (res.length) B.push({ table: { head: [t('rep.col.no'), t('rep.col.crit'), t('rep.col.oldwhere'), t('rep.col.quote')], widths: [520, 3400, 2600, 3100],
        rows: res.map((o, k) => [String(k + 1), o.crit + ' ' + t('c.' + o.crit + '.t'), locOf(o, old).split(' · ').join('\n'), o.quote ? clip(o.quote, 260) : '–']) } });
    }
    B.push({ h1: t('rep.findings') });
    if (!all.length) B.push({ p: t('rep.nofindings') });
    let n = 0;
    for (const k of R.CATS) {
      const group = all.filter(f => f.cat === k).sort((a, b) => SEV_ORDER[a.sev] - SEV_ORDER[b.sev] || (a.para == null ? -1 : a.para) - (b.para == null ? -1 : b.para));
      if (!group.length) continue;
      B.push({ h2: t('cat.' + k) });
      B.push({ table: { head: [t('rep.col.no'), t('rep.col.where'), t('rep.col.what'), t('rep.col.quote'), t('rep.col.fix')], widths: [520, 1700, 3100, 2200, 2100], rows: group.map(f => {
        const fix = f.fix ? [{ text: f.fix.repl.replace(/\u00a0/g, '⍽') }, { text: '\n' + t('st.' + stOf(f)) + (aiFix(f) ? ' · ' + t('rw.tag') + (f.accepted ? ' · ' + aiNote(f, S.author.trim() || 'Lectora') : '') : ''), i: true }] : f.hint ? [{ text: f.hint }].concat(aiFinding(f) ? [{ text: '\n' + t('rw.tag'), i: true }] : []) : '';
        return [String(++n), locOf(f, doc).split(' · ').join('\n'), [{ text: t('sev.' + f.sev) + ' · ' + expLabel(f) + (rc && rc.fresh.has(f.id) ? ' · ' + t('rc.tag.new') : '') + '\n', b: true }, { text: msgOf(f) }], f.quote ? clip(f.quote, 260) : '', fix];
      }) } });
    }
    // Angenommene Korrekturen: bisher → neu, mit Fundstelle; vor allem für PDF und PowerPoint, deren Original das Tool nicht ändert
    const acc = all.filter(f => f.fix && f.para != null && doc.paras[f.para] && stOf(f) === 'accepted').sort(docOrder);
    if (acc.length) {
      B.push({ h1: t('rep.fixed') }, { p: t('rep.fixed.d') });
      B.push({ table: { head: [t('rep.col.no'), t('rep.col.where'), t('rep.col.old'), t('rep.col.new')], widths: [520, 2100, 3500, 3500], rows: acc.map((f, k) => {
        const old = doc.paras[f.para].text.slice(f.fix.start, f.fix.end);
        return [String(k + 1), locOf(f, doc).split(' · ').join('\n'), old ? clip(vis(old), 400) : '–', f.fix.repl ? [{ text: clip(vis(f.fix.repl), 400) }].concat(aiFix(f) ? [{ text: '\n' + aiNote(f, S.author.trim() || 'Lectora'), i: true }] : []) : '–'];
      }) } });
    }
    dutyReport(doc, B);
    B.push({ h1: t('rep.criteria') });
    B.push({ table: { head: [t('rep.col.no'), t('rep.col.crit'), t('rep.col.state')], widths: [900, 6600, 2120], rows: R.CATALOG.filter(x => m.checked.has(x.id)).map(x => [x.id, t('c.' + x.id + '.t'), m.met.includes(x.id) ? t('rep.ok') : [{ text: t('rep.nok'), b: true }]]) } });
    return B;
  }
  /** Prüfbericht: Pflichtenmatrix des Dokuments und, wenn es Zielfassung eines Abgleichs ist, die Unterschiede zur Referenz. */
  function dutyReport(doc, B) {
    const D = S.duty[doc.id];
    if (!D || !D.rows.length) return;
    B.push({ h1: t('rep.duty') }, { p: t(D.state === 'done' ? 'rep.duty.d' : 'rep.duty.part', { n: num(D.rows.length) }) }, { p: [{ text: t('duty.help'), i: true }] });
    B.push({ table: { head: [t('rep.col.no'), t('duty.col.where'), t('duty.col.actor'), t('duty.col.mod'), t('duty.col.action'), t('duty.col.due'), t('duty.col.cond'), t('duty.col.quote')], widths: [420, 1000, 1300, 1150, 1650, 1200, 1100, 1800],
      rows: D.rows.map((r, k) => [String(k + 1), paraLoc(doc, r.p), r.actor || t('duty.noactor'), dutyMod(r.modality) + (r.disagree ? '\n' + t('duty.disagree', { raw: r.local.raw, cls: t('mod.' + r.local.cls) }) : ''),
        r.action + (r.object ? '\n' + t('duty.obj', { v: r.object }) : ''), r.deadline || '–', r.condition || '–', clip(r.quote, 300)]) } });
    for (const id in S.dutyCmp) {
      const c = S.cmp[id], sy = S.dutyCmp[id]; if (!c || c.tgt !== doc.id || !sy.diffs.length) continue;
      const rd = docById(c.ref); if (!rd) continue;
      B.push({ h2: t('rep.duty.syn', { name: rd.name }) }, { table: { head: [t('rep.col.no'), t('duty.syn.col.diff'), t('duty.syn.col.ref', { lang: langLbl(rd) }), t('rep.duty.this'), t('rep.duty.f')], widths: [420, 2300, 2700, 2700, 1500],
        rows: sy.diffs.map((d, k) => [String(k + 1), t('sev.' + d.sev) + ' · ' + t('duty.syn.k.' + d.kind + (d.one ? '.single' : ''), { lang: t('lang.' + doc.lang) }),
          d.a ? clip(d.a.quote, 240) : '–', d.b ? clip(d.b.quote, 240) : '–', d.dup ? t('duty.syn.dup', { crit: d.dup }) : (d.fid ? R.BY_ID[{ missing: 'X13', extra: 'X13', mod: 'X14', due: 'X15', actor: 'X16' }[d.kind]].id : '–')]) } });
    }
  }
  async function exportReport(doc) {
    try {
      const L2 = expLangOf(doc);
      const a = inLang(L2, () => ({ blocks: reportBlocks(doc), title: t('rep.title') + ' ' + doc.name, footer: t('rep.title') + ' · ' + doc.name, file: t('exp.file.rep') }));
      const blob = await DP.exporter.exportReport(a.blocks, { lang: L2, title: a.title, footer: a.footer, author: S.author.trim() || 'Lectora' });
      await save(blob, baseName(doc) + '_' + a.file + '.docx', doc);
    }
    catch (e) { snack(t('exp.fail')); }
  }
  async function copyReport(doc) {
    try { await navigator.clipboard.writeText(DP.exporter.reportText(inLang(expLangOf(doc), () => reportBlocks(doc)))); snack(t('exp.copied')); } catch (e) { snack(t('exp.copy.fail')); }
  }
