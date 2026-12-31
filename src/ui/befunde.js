  /* ---------- Befunde: Zugriff und Darstellung ---------- */
  function findingsOf(doc) {
    const r = S.res[doc.id]; if (!r) return [];
    let out = r.rule.concat(r.ai || [], (S.duty[doc.id] && S.duty[doc.id].findings) || []);
    // Vergleiche zweier Dokumente, die einander offensichtlich nicht entsprechen, zählen erst mit, wenn die Person sie trotzdem zeigt
    for (const id in S.cmp) if (S.cmp[id].tgt === doc.id && cmpShown(S.cmp[id])) out = out.concat(S.cmp[id].findings, extraOf(id));
    return out;
  }
  const cmpShown = (c) => !c.stats.mismatch || !!S.cmpForce[c.id];
  /* ---------- Warnung vor Verlust: Entscheide, die seit dem letzten Export nicht exportiert sind ----------
     Ein Entscheid ist jeder Befund, der nicht offen ist (angenommen, abgelehnt, ignoriert, Fehlalarm) oder einen bearbeiteten Vorschlag
     trägt. EXPORTED hält je Dokument den Stand beim letzten Export (Word, bereinigte Fassung, Prüfbericht, PDF oder PowerPoint mit
     Kommentaren). Nur im Arbeitsspeicher. Beim Verlassen der Seite warnt der Browser (beforeunload); vor dem Entfernen eines Dokuments
     und vor einer neuen Fassung fragt askLoss (nachpruefung.js). */
  const EXPORTED = new WeakMap();
  const decided = (list) => list.filter(f => stOf(f) !== 'open' || f.fa || (f.fix && f.fix.orig != null));
  const decSig = (doc) => decided(findingsOf(doc))
    .map(f => f.id + ':' + stOf(f) + (f.fa ? ':fa' : '') + (f.fix && f.fix.orig != null ? ':' + f.fix.repl : '')).sort().join('|');
  const unexportedDoc = (d) => { const sig = decSig(d); return sig !== '' && sig !== EXPORTED.get(d); };
  const unexported = () => S.docs.some(unexportedDoc);
  /** Zielfassungen, deren Vergleich mit doc als Referenz nicht exportierte Entscheide trägt (beim Entfernen von doc entfällt der Vergleich). */
  const unexportedCmps = (doc) => Object.keys(S.cmp).filter(id => S.cmp[id].ref === doc.id && cmpShown(S.cmp[id]) && decided(S.cmp[id].findings.concat(extraOf(id))).length)
    .map(id => docById(S.cmp[id].tgt)).filter(d => d && unexportedDoc(d));
  /** Hinweis über dem Vergleich: die Dokumente entsprechen einander offensichtlich nicht (DP.align: Zuordnung und Anker schwach). */
  function mismatchNote(c) {
    const ref = docById(c.ref), tgt = docById(c.tgt);
    return h('div', { class: 'notice', role: 'status', 'data-fid': 'cmp-mismatch-' + c.tgt }, icon('warning_fill'), h('div', null,
      h('p', null, t('cmp.mismatch', { ref: ref.name, tgt: tgt.name, a: num(c.stats.aligned), b: num(c.stats.total) })),
      btn(t('cmp.mismatch.show'), { kind: 'text sm', icon: 'visibility', fid: 'cmp-force-' + c.tgt, onclick: () => { S.cmpForce[c.id] = true; S.focus = ['cmp-only', '#view']; render(); } })));
  }
  /** Befunde eines Vergleichs ausser den lokalen: Bedeutungsvergleich, Abgleich der Pflichtenmatrizen, festgehaltene Rückübersetzung. */
  function extraOf(id) {
    return ((S.cmpAi[id] && S.cmpAi[id].list) || []).concat((S.dutyCmp[id] && S.dutyCmp[id].findings) || [], S.settings.off.has('X17') ? [] : (S.btKept[id] || []));
  }
  const live = (list) => list.filter(f => !f.dismissed);
  /** Erledigt: abgelehnt, ignoriert oder als Vorschlag angenommen. Ergebnis, Zähler und Abzeichen zählen nur offene Befunde. */
  const isOpen = (f) => !f.dismissed && !(f.fix && f.accepted);
  function countsOf(list) { const c = { error: 0, warn: 0, info: 0 }; for (const f of list) if (isOpen(f)) c[f.sev]++; return c; }
  /** Nicht ausgeblendete Befunde je Schweregrad: Zahlen der Filter, die auch angenommene Vorschläge zeigen. */
  function liveCounts(list) { const c = { error: 0, warn: 0, info: 0 }; for (const f of live(list)) c[f.sev]++; return c; }
  const nAccepted = (list) => list.filter(f => f.fix && !f.dismissed && f.accepted).length;
  function verdictOf(c) { return c.error ? 'fail' : c.warn ? 'warn' : 'pass'; }
  function checkedOf(doc) {
    const r = S.res[doc.id]; const set = new Set(r ? r.checked : []);
    if (r && r.aiState === 'done') for (const c of R.CATALOG) if (c.ai && !c.cmp && !c.duty && !S.settings.off.has(c.id) && (c.id !== 'Q07' || S.settings.custom.trim())) set.add(c.id);
    // Lücken der Pflichtenmatrix gelten als geprüft, sobald die Matrix vollständig ist
    if (S.duty[doc.id] && S.duty[doc.id].state === 'done') for (const c of R.CATALOG) if (c.duty && !c.cmp && !S.settings.off.has(c.id) && R.applies(c, doc)) set.add(c.id);
    for (const id in S.cmp) if (S.cmp[id].tgt === doc.id) { for (const x of S.cmp[id].checked) set.add(x); if (S.cmpAi[id] && S.cmpAi[id].state === 'done') for (const x of ['X09', 'X10']) if (!S.settings.off.has(x)) set.add(x);
      if (S.dutyCmp[id] && S.dutyCmp[id].done) for (const x of ['X13', 'X14', 'X15', 'X16']) if (!S.settings.off.has(x)) set.add(x); }
    return set;
  }
  function metOf(doc) {
    const checked = checkedOf(doc);
    // Ein Kriterium gilt als erfüllt, sobald alle seine Befunde angenommen, abgelehnt oder ignoriert sind
    const bad = new Set(findingsOf(doc).filter(f => isOpen(f) && f.crit !== 'F06').map(f => f.crit));
    const met = Array.from(checked).filter(id => !bad.has(id));
    return { checked, met, pct: checked.size ? Math.round(met.length / checked.size * 100) : 100 };
  }
  /** Platzhalter der Prüfparameter eines Kriteriums, formatiert ({note: '32'} …). */
  function paramText(crit) { const v = R.paramValues(crit, S.settings), o = {}; for (const k in v) o[k] = num(v[k]); return o; }
  // {n} in R04: Zahl der eingebauten Erlasse (aus der Tabelle, damit Text und Tabelle nicht auseinanderlaufen)
  const critDesc = (id) => t('c.' + id + '.d', Object.assign(id === 'R04' && DP.erlasse ? { n: num(DP.erlasse.TABLE.length) } : {}, paramText(id)));
  function msgOf(f) {
    if (f.msg) return f.msg[S.lang] || f.msg.de;
    const p = paramText(f.crit);
    for (const k in f.params) { const v = f.params[k]; p[k] = typeof v === 'string' && /^(?:sec|lang|mod)\.[\w.]+$/.test(v) ? t(v) : typeof v === 'number' ? num(v) : v; }
    // Befundtexte mit Pluralformen (.one/.other) richten sich nach der Zahl n
    if (f.params && typeof f.params.n === 'number' && (f.key + '.one') in DP.i18n.DICT.de) return tn(f.key, f.params.n, p);
    return t(f.key, p);
  }
  function locOf(f, doc) {
    const parts = [];
    const p = f.para != null ? doc.paras[f.para] : null;
    const slide = f.slide || (p && p.loc.slide), page = p && p.loc.page;
    if (slide) parts.push(t('loc.slide', { n: slide }));
    if (page) parts.push(t('loc.page', { n: page }));
    if (p) {
      if (p.kind === 'fn') parts.push(t(p.loc.end ? 'loc.en' : 'loc.fn'));
      const sec = p.kind === 'h' || p.kind === 'title' ? p : (p.loc.sec != null ? doc.paras[p.loc.sec] : null);
      if (sec && !slide) parts.push(sec.text.length > 48 ? sec.text.slice(0, 46).trim() + '…' : sec.text);
      if (doc.format === 'docx' && p.kind !== 'fn') parts.push(t('loc.para', { n: p.i + 1 }));
    }
    return parts.length ? parts.join(' · ') : t('fd.doc');
  }
  /** Unsichtbare Zeichen sichtbar: ⍽ steht für ein geschütztes Leerzeichen, ␣ für ein sonst unsichtbares Leerzeichen.
      vis() für Bericht und kopierten Text (mit Legende), visN() für die Oberfläche: Symbol sichtbar, für Screenreader in Worten. */
  const vis = (s) => s.replace(/\u00a0/g, '⍽').replace(/^ +$| {2,}/g, (m) => '␣'.repeat(m.length));
  const hasVis = (s) => /\u00a0|^ +$| {2,}/.test(s || '');
  function visN(s) {
    const v = vis(s); if (!/[⍽␣]/.test(v)) return v;
    const out = [];
    for (const part of v.split(/([⍽␣])/)) {
      if (part === '⍽' || part === '␣') out.push(h('span', { 'aria-hidden': 'true' }, part), h('span', { class: 'sr', lang: uiLang() }, ' ' + t(part === '⍽' ? 'sym.nbsp' : 'sym.space') + ' '));
      else if (part) out.push(part);
    }
    return out;
  }
  /** Begleittext für Screenreader: die Zeichen in Worten. */
  const visW = (s) => vis(s).replace(/⍽/g, ' ' + t('sym.nbsp') + ' ').replace(/␣/g, ' ' + t('sym.space') + ' ').replace(/ {2,}/g, ' ');
  /** Textstelle mit Umfeld; bei Vorschlag als Streichung und Einfügung. */
  function quoteNode(f, doc, ctxLen) {
    if (f.para == null || f.start == null) return null;
    const text = doc.paras[f.para].text;
    ctxLen = ctxLen == null ? 70 : ctxLen;
    let a = Math.max(0, f.start - ctxLen), b = Math.min(text.length, f.end + ctxLen);
    if (a > 0) { const sp = text.indexOf(' ', a); if (sp > 0 && sp < f.start) a = sp + 1; }
    if (b < text.length) { const sp = text.lastIndexOf(' ', b); if (sp > f.end) b = sp; }
    const q = h('blockquote', { class: 'quote', lang: doc.lang });
    const ctx = (s) => s ? h('span', { class: 'ctx' }, s) : null;
    app(q, a > 0 ? '… ' : '');
    if (f.fix && !f.dismissed) {
      const ops = f.fix.words ? DP.exporter.diffOps(text.slice(f.fix.start, f.fix.end), f.fix.repl, f.fix.start) : [{ start: f.fix.start, end: f.fix.end, repl: f.fix.repl }];
      let pos = a;
      for (const o of ops) {
        if (o.start > pos) app(q, ctx(text.slice(pos, o.start)));
        if (o.end > o.start) app(q, h('del', null, visN(text.slice(o.start, o.end))));
        if (o.repl) app(q, h('ins', null, visN(o.repl)));
        pos = Math.max(pos, o.end);
      }
      if (pos < b) app(q, ctx(text.slice(pos, b)));
    } else {
      app(q, ctx(text.slice(a, f.start)), h('mark', null, text.slice(f.start, f.end)), ctx(text.slice(f.end, b)));
    }
    app(q, b < text.length ? ' …' : '');
    return q;
  }

