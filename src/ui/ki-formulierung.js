  /* ---------- KI-Funktionen: Formulierungsvorschlag, Rückübersetzung, Pflichtenmatrix ----------
     Jede startet nur auf Klick, sagt vorher, was gesendet wird, lässt sich abbrechen und zeigt den Fortschritt. Nach «ausgelastet»
     (rate_limited) nimmt Lectora für PAUSE_MS keine neue Anfrage an (kein automatisches Wiederholen). */
  const PAUSE_MS = 30000;
  const aiPaused = () => Math.max(0, S.aiPause - Date.now());
  let pauseTimer = null;
  function pauseAi() { S.aiPause = Date.now() + PAUSE_MS; clearTimeout(pauseTimer); pauseTimer = setTimeout(() => { if (!aiPaused()) render(); }, PAUSE_MS + 200); }
  /** KI-Funktionen anbieten? Nicht in der Offline-Ausgabe und nicht, wenn die Schnittstelle fehlt. */
  const aiOn = () => !DP.offline && S.aiAvail !== false;
  /** Höchster Klassifizierungsvermerk mehrerer Dokumente. */
  const classOf = (...ds) => ds.filter(Boolean).map(d => d.meta.classification).filter(Boolean).sort((x, y) => y.level - x.level)[0] || null;
  /** Ergebnisse der KI-Funktionen zu einem Dokument verwerfen (Fassung ersetzt, Dokument entfernt). */
  function dropAiOf(docId) {
    if (S.bt && S.bt.id.split('>').includes(docId)) dropBt();
    for (const id of Object.keys(S.dutyCmp)) if (id.split('>').includes(docId)) delete S.dutyCmp[id];
    for (const id of Object.keys(S.btKept)) if (id.split('>').includes(docId)) delete S.btKept[id];
  }
  /** Gründe einer Warnung oder Ablehnung in Worten. */
  function rwWhy(list) {
    const q = (vals) => vals.slice(0, 4).map(v => '«' + v + '»').join(', ');
    const cls = (xs) => xs.length ? xs.map(c => t('mod.' + c)).join(', ') : t('rw.mod.none');
    return list.map(x => x.vals && x.vals.length && /^(?:num|time|date|ref|url|name)$/.test(x.kind) ? t('rw.w.' + x.kind + '.' + x.dir, { v: q(x.vals) })
      : x.kind === 'lang' ? t('rw.w.lang', { v: x.vals ? t('lang.' + x.vals[0]) : '' })
      : x.kind === 'mod' ? t('rw.w.mod', { a: cls(x.from || []), b: cls(x.to || []) })
      : t('rw.w.' + x.kind, { v: x.vals ? q(x.vals) : '' })).join(' ');
  }
  /** Vorschlag aus einer KI-Funktion (KI-Prüfung, Bedeutungsvergleich, Formulierungsvorschlag)? Solche Vorschläge nimmt nur an,
      wer sie einzeln gelesen hat; Sammelentscheide übergehen sie, und jeder Export kennzeichnet sie. */
  const aiFix = (f) => !!(f.fix && (f.fixAi || f.source === 'ai'));

  /* ----- 1. Formulierungsvorschlag je Befund: eine Anfrage nach der anderen, Warteschlange höchstens RW_MAX_Q ----- */
  const RWQ = []; let rwCur = null;
  const RW_MAX_Q = 5;
  function rwClear() { RWQ.length = 0; if (rwCur && rwCur.ctl) rwCur.ctl.abort(); rwCur = null; }
  /** KI-Vorschlag mit Warnung: «Alle annehmen» übergeht ihn. */
  const rwJobOf = (f, doc) => f.dismissed && !f.fix ? null : DP.ai.rewordJob(doc, f, f.refDoc ? docById(f.refDoc) : null, S.settings);
  const rwState = (f) => rwCur && rwCur.f === f ? 'running' : RWQ.some(x => x.f === f) ? 'queued' : null;
  function requestReword(f, doc, pre) {
    if (aiPaused()) { snack(t('ai.paused')); return; }
    const job = rwJobOf(f, doc); if (!job || rwState(f)) return;
    if (RWQ.length + (rwCur ? 1 : 0) >= RW_MAX_Q) { snack(t('rw.full')); return; }
    const rd = f.refDoc ? docById(f.refDoc) : null, cl = classOf(doc, job.ref ? rd : null), back = pre + 'rw-' + f.id;
    const go2 = () => { RWQ.push({ f, doc, job, pre }); f.rwErr = null; S.focus = [pre + 'rwx-' + f.id, back]; refresh(f); rwPump(); };
    if (S.rwOk && !cl) { go2(); return; }
    const quotes = [{ label: t('rw.dlg.passage', { lang: t('lang.' + doc.lang) }), text: job.passage, lang: doc.lang }];
    if (job.ref) quotes.push({ label: t('rw.dlg.ref', { lang: t('lang.' + rd.lang) }), text: job.ref, lang: rd.lang });
    aiAsk({ title: t('rw.dlg.t'), intro: t('rw.dlg.p'), quotes, classif: cl, remember: t('rw.dlg.remember'), ok: t('rw.dlg.ok'), back,
      items: [t(job.ref ? 'rw.dlg.i1.cmp' : 'rw.dlg.i1'), t('rw.dlg.i2', { crit: f.crit + ' ' + t('c.' + f.crit + '.t') }), t('rw.dlg.i3', { lang: t('lang.' + doc.lang), type: t('type.' + doc.type) }), t('rw.dlg.i4')] },
    (rem) => { if (rem) S.rwOk = true; go2(); });
  }
  /** Teilweiser Neuaufbau, wenn möglich (Prüfansicht mit Dokument), sonst ganz. */
  function refresh(f) { if (S.route === 'check' && f && f.para != null && S.view === 'doc') update([f.para]); else render(); }
  function cancelReword(f, pre) {
    S.focus = [pre + 'rw-' + f.id];
    if (rwCur && rwCur.f === f) { rwCur.ctl.abort(); return; }
    const k = RWQ.findIndex(x => x.f === f); if (k >= 0) RWQ.splice(k, 1);
    refresh(f); snack(t('rw.cancelled'));
  }
  function rwDropQueue(key) { for (const x of RWQ) x.f.rwErr = { key }; RWQ.length = 0; }
  async function rwPump() {
    if (rwCur || !RWQ.length) return;
    const it = rwCur = RWQ.shift(); it.ctl = new AbortController();
    refresh(it.f);
    let res = null, err = null;
    try { res = await DP.ai.runReword(it.job, { signal: it.ctl.signal }); } catch (e) { err = e; }
    if (rwCur !== it) return;
    rwCur = null;
    // Gilt der Befund noch (Regeln neu ausgeführt: gleiche Stelle)? Steht derselbe Text noch dort?
    const doc = docById(it.doc.id), all = doc ? findingsOf(doc) : [];
    const f = all.find(x => x === it.f) || all.find(x => sig(x) === sig(it.f));
    const still = f && doc.paras[it.job.para] && doc.paras[it.job.para].text.slice(it.job.start, it.job.end) === it.job.passage;
    const a = document.activeElement, afid = a && a.getAttribute ? a.getAttribute('data-fid') : '';
    if (afid === it.pre + 'rwx-' + it.f.id) S.focus = [it.pre + 'acc-' + it.f.id, it.pre + 'rw-' + it.f.id, it.pre + 'dis-' + it.f.id, 'sel-' + it.f.id];
    if (err) {
      const key = DP.ai.errKey(err);
      if (key === 'cancelled') snack(t('rw.cancelled'));
      else {
        if (f) f.rwErr = { key };
        if (key === 'ai.err.rate_limited') { pauseAi(); rwDropQueue(key); }
        else if (key === 'ai.err.not_granted' || key === 'ai.err.unavailable') { if (key === 'ai.err.unavailable') S.aiAvail = false; rwDropQueue(key); }
        snack(t(key));
      }
    } else if (still) {
      if (res.status === 'ok') {
        Object.assign(f, { fix: { start: it.job.start, end: it.job.end, repl: res.text, words: true }, fixAi: true, fixWarn: res.warn && res.warn.length ? res.warn : null, accepted: false, dismissed: false, fa: false, rwErr: null });
        recheckOf(doc); snack(t(f.fixWarn ? 'rw.done.warn' : 'rw.done'));
      } else if (res.status === 'same') { f.rwErr = { key: 'rw.same' }; snack(t('rw.same')); }
      else { f.rwErr = { key: 'rw.reject', why: res.why }; snack(t('rw.rejected')); }
    }
    refresh(f || it.f); rwPump();
  }
  function removeReword(f, pre) {
    delete f.fix; delete f.fixAi; delete f.fixWarn; f.accepted = false; f.dismissed = false;
    S.focus = [pre + 'rw-' + f.id, pre + 'dis-' + f.id]; refresh(f); snack(t('rw.removed'));
  }
  /** Hinweis an der Karte: in Arbeit, Vorschlag von Claude (bitte prüfen, mit Warnung) oder Grund, weshalb keiner kam. */
  function rwNote(f) {
    const st = rwState(f), ai = h('span', { class: 'tag ai' }, h('span', { class: 'swatch acc-ai', 'aria-hidden': 'true' }), t('rw.tag'));
    if (st) return h('div', { class: 'rw-note' }, ai, h('span', { class: 'help' }, t(st === 'running' ? 'rw.running' : 'rw.queued')), st === 'running' ? progress(t('rw.running')) : null);
    if (f.fix && f.fixAi) return h('div', { class: 'rw-note' }, ai, h('span', { class: 'help' }, t('rw.check')),
      f.fixWarn ? h('p', { class: 'rw-warn', 'data-fid': 'rww-' + f.id }, icon('warning_fill', 'sm'), h('span', null, t('rw.warn') + ' ' + rwWhy(f.fixWarn))) : null);
    if (f.rwErr) return h('p', { class: 'rw-err', 'data-fid': 'rwe-' + f.id }, icon('info', 'sm'), h('span', null, f.rwErr.key === 'rw.reject' ? t('rw.reject') + ' ' + rwWhy(f.rwErr.why) : t(f.rwErr.key)));
    if (f.fixRej) return h('p', { class: 'rw-err', 'data-fid': 'rwj-' + f.id }, icon('info', 'sm'), h('span', null, t('ai.fix.rej') + ' ' + rwWhy(f.fixRej)));
    return null;
  }
  /** Schaltflächen: anfordern, erneut anfordern, entfernen, abbrechen. pre: Präfix der Kennungen ('' Liste, 'm-' Randkarte). */
  function rwActs(f, doc, pre) {
    if (!aiOn()) return [];
    if (!rwJobOf(f, doc)) return [];
    if (rwState(f)) return [btn(t('rw.cancel'), { kind: 'text sm', icon: 'stop_circle', fid: pre + 'rwx-' + f.id, onclick: () => cancelReword(f, pre) })];
    const wait = !!aiPaused();
    if (f.fix && f.fixAi) return stOf(f) !== 'open' ? [] : [
      btn(t('rw.again'), { kind: 'text sm', icon: 'refresh', fid: pre + 'rw-' + f.id, tip: t('tip.rwAgain'), disabled: wait, onclick: () => requestReword(f, doc, pre) }),
      btn(t('rw.remove'), { kind: 'text sm', icon: 'remove', fid: pre + 'rwd-' + f.id, tip: t('tip.rwRemove'), onclick: () => removeReword(f, pre) })];
    return [btn(t('rw.ask'), { kind: 'text sm', icon: 'wand', fid: pre + 'rw-' + f.id, tip: t('tip.rw'), disabled: wait, onclick: () => requestReword(f, doc, pre) })];
  }

