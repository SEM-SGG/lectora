  /* ---------- KI ---------- */
  /** Zustimmung vor dem Senden. o: intro (was geschieht), items (was genau gesendet wird), quotes ([{label, text, lang}]: der Wortlaut,
      der gesendet wird), classif (Klassifizierungsvermerk: sperrt), remember (Beschriftung: «in dieser Sitzung nicht mehr fragen»),
      title, ok (Beschriftung), back (Fokusziel beim Abbrechen). onOk(remember). */
  function aiAsk(o, onOk) {
    // INTERN, VERTRAULICH, GEHEIM (und die Entsprechungen): nie an Claude (Datenregel der SGG); ruhige Erklärung, keine Möglichkeit,
    // trotzdem zu senden
    if (o.classif && o.classif.level >= 1) return aiBlocked(o.classif, o.back);
    dialog((d, close) => {
      let okBtn;
      const body = h('div', { class: 'dlg-body ai-dlg' }, h('h2', { id: 'dlgTitle' }, o.title || t('ai.dlg.t')), h('p', null, o.intro));
      if (o.items && o.items.length) app(body, h('h3', { class: 'ai-send-h' }, t('ai.dlg.what')), h('ul', { class: 'ai-send', 'data-fid': 'ai-send' }, o.items.map(x => h('li', null, icon('check', 'sm'), h('span', null, x)))));
      for (const q of o.quotes || []) app(body, h('figure', { class: 'ai-quote' }, h('figcaption', null, q.label), h('blockquote', { class: 'quote', lang: q.lang, tabindex: '0', 'data-fid': q.fid || null }, q.text)));
      // Datenregel der SGG: nur unklassifizierte Dokumente, nie besonders schützenswerte Personendaten oder Falldaten zu Personen
      app(body, h('p', { 'data-fid': 'ai-rule' }, t('ai.dlg.p2')));
      if (o.remember) app(body, h('label', { class: 'check', for: 'aiRemember' }, h('input', { type: 'checkbox', id: 'aiRemember', 'data-fid': 'aiRemember' }), h('span', null, o.remember)));
      app(body, h('p', { class: 'help' }, t('ai.dlg.heur')));
      okBtn = btn(o.ok || t('ai.dlg.ok'), { icon: 'auto_awesome', fid: 'aiask-ok', onclick: () => { const rem = !!o.remember && !!($('aiRemember') && $('aiRemember').checked); close(); onOk(rem); } });
      d.setAttribute('aria-labelledby', 'dlgTitle');
      app(d, body, h('div', { class: 'dlg-actions' }, h('button', { type: 'button', class: 'btn text', 'data-fid': 'aiask-cancel', onclick: () => { close(); if (o.back) applyFocus([o.back], false); }, 'data-autofocus': true }, t('btn.cancel')), okBtn));
    });
  }
  /** Dokument mit Vermerk INTERN, VERTRAULICH oder GEHEIM: Erklärung statt Zustimmung; nichts wird gesendet. */
  function aiBlocked(cl, back) {
    dialog((d, close) => {
      d.setAttribute('aria-labelledby', 'dlgTitle');
      app(d, h('div', { class: 'dlg-body ai-dlg', 'data-fid': 'ai-blocked' }, h('h2', { id: 'dlgTitle' }, t('ai.block.t')),
        h('div', { class: 'notice' }, icon('gpp_maybe'), h('span', null, t('ai.block.p', { label: cl.label }))), h('p', null, t('ai.block.p2')), h('p', { class: 'help' }, t('ai.dlg.heur'))),
        h('div', { class: 'dlg-actions' }, h('button', { type: 'button', class: 'btn', 'data-fid': 'aiblock-close', 'data-autofocus': true, onclick: () => { close(); if (back) applyFocus([back], false); } }, t('btn.close'))));
    });
  }
  /** Was die KI-Prüfung sendet: Liste für die Zustimmung (Teile, eigene Kriterien, Obergrenze). */
  function aiDocItems(doc) {
    const P = DP.ai.docPlan(doc), custom = DP.ai.customLines(S.settings), items = [t('ai.dlg.doc.i1', { name: doc.name, lang: t('lang.' + doc.lang) }), t('ai.dlg.doc.i2', { type: t('type.' + doc.type) })];
    if (P.outline) items.push(t('duty.dlg.i2'));
    items.push(custom.length ? tn('ai.dlg.custom', custom.length) : t('ai.dlg.custom.none'));
    if (P.cut) items.push(t('ai.dlg.limit', { n: num(P.sent), m: num(P.total) }));
    items.push(t('ai.dlg.doc.i3'));
    return { items, quotes: custom.length ? [{ label: t('ai.dlg.custom.l'), text: custom.join('\n'), lang: null, fid: 'ai-custom' }] : [] };
  }
  function startAi(doc) {
    if (aiPaused()) { snack(t('ai.paused')); return; }
    const w = aiDocItems(doc);
    aiAsk({ intro: t('ai.dlg.p1', { name: doc.name }), items: w.items, quotes: w.quotes, classif: doc.meta.classification, back: 'aiDoc-go' }, async () => {
      const r = S.res[doc.id];
      r.ctl = new AbortController(); r.aiState = 'running'; r.aiProg = [1, 1]; r.aiErr = null; r.ai = []; r.aiPlan = null; render();
      try {
        const out = await DP.ai.runDoc(doc, S.settings, { signal: r.ctl.signal, onPlan: (P) => { r.aiPlan = { sent: P.sent, total: P.total, cut: P.cut }; }, onProgress: (i, n) => { r.aiProg = [i, n]; render(); }, onPart: (list) => { r.ai = list; } });
        r.ai = out; r.aiState = 'done'; recheckOf(doc); snack(tn('chk.ai.done', out.length));
      } catch (e) {
        const key = DP.ai.errKey(e);
        r.aiState = r.ai.length ? 'partial' : 'idle';
        if (key === 'cancelled') snack(t('ai.cancelled')); else { r.aiErr = key; if (key === 'ai.err.unavailable') S.aiAvail = false; if (key === 'ai.err.rate_limited') pauseAi(); }
      }
      r.ctl = null; render();
    });
  }
  function startCmpAi(cmp) {
    if (aiPaused()) { snack(t('ai.paused')); return; }
    const a = docById(cmp.ref), b = docById(cmp.tgt);
    const cl = classOf(a, b), P = DP.ai.cmpPlan(a, b, cmp);
    const items = [t('ai.dlg.cmp.i1', { a: a.name, b: b.name, n: num(P.sent) }), t('ai.dlg.cmp.i2'), t('ai.dlg.cmp.i3')];
    if (P.cut) items.push(t('ai.dlg.cmp.limit', { n: num(P.sent), m: num(P.total) }));
    items.push(t('ai.dlg.doc.i3'));
    aiAsk({ intro: t('ai.dlg.cmp', { a: a.name, b: b.name }), items, classif: cl, back: 'aiCmp-go' }, async () => {
      const st = S.cmpAi[cmp.id] = { state: 'running', prog: [1, 1], list: [], ctl: new AbortController(), err: null, plan: null }; render();
      try {
        const out = await DP.ai.runCompare(a, b, cmp, S.settings, { signal: st.ctl.signal, onPlan: (Q) => { st.plan = { sent: Q.sent, total: Q.total, cut: Q.cut }; }, onProgress: (i, n) => { st.prog = [i, n]; render(); }, onPart: (list) => { st.list = list; } });
        st.list = out; st.state = 'done'; recheckOf(b); snack(tn('chk.ai.done', out.length));
      } catch (e) {
        const key = DP.ai.errKey(e);
        st.state = st.list.length ? 'partial' : 'idle';
        if (key === 'cancelled') snack(t('ai.cancelled')); else { st.err = key; if (key === 'ai.err.unavailable') S.aiAvail = false; if (key === 'ai.err.rate_limited') pauseAi(); }
      }
      st.ctl = null; render();
    });
  }
  /** Offline-Ausgabe: an jeder Stelle, an der sonst die KI angeboten wird, dieselbe ruhige Erklärung (kein Fehler, keine tote Schaltfläche). */
  function aiOffNote(id, compact) {
    return h('section', { class: 'card tight ai-off' + (compact ? ' compact' : ''), 'aria-labelledby': id, 'data-fid': 'ai-off' },
      h('span', { class: 'ico', 'aria-hidden': 'true' }, icon('cloud_off')),
      h('div', null, h('h2', { id }, t('ai.off.t')), h('p', null, t('ai.off.d'), compact ? ' ' : null,
        h('button', { type: 'button', class: 'linkish' + (compact ? '' : ' ai-off-more'), 'data-fid': id + '-more', onclick: () => go('help', 'ai') }, t('ai.off.more')))));
  }
  /** KI-Karte: Titel, Beschreibung, Start, Fortschritt, Abbruch, Fehler. o.extra: weitere Zeilen, o.second: zweite Aktion,
      o.pause: nach «ausgelastet» für eine Weile gesperrt (neue KI-Funktionen), o.runParams: weitere Platzhalter der Fortschrittszeile. */
  function aiCard(o) {
    if (DP.offline) return aiOffNote(o.id, o.compact);
    const running = o.state === 'running', wait = o.pause && !running ? aiPaused() : 0;
    const card = h('section', { class: 'ai-card' + (running ? ' running' : '') + (o.compact ? ' compact' : ''), 'aria-labelledby': o.id });
    const runText = running ? t(o.runKey, Object.assign({ i: o.prog[0], n: o.prog[1] }, o.runParams)) : null;
    const body = h('div', { class: 'ai-body' }, h('h2', { id: o.id }, h('span', { class: 'ai-ico', 'aria-hidden': 'true' }, icon('auto_awesome', 'sm')), o.title), h('p', null, running ? runText : o.desc));
    if (running) app(body, progress(runText));
    for (const x of o.extra || []) app(body, x);
    if (o.err) app(body, h('p', { role: 'alert', class: 'ai-note' }, t(o.err) + (o.state === 'partial' ? ' ' + t('ai.partial') : '')));
    if (S.aiAvail === false && !running) app(body, h('p', { class: 'ai-note' }, t('chk.ai.na')));
    if (o.allOff && !running) app(body, h('p', { class: 'ai-note' }, t('chk.ai.off')));
    if (wait) app(body, h('p', { class: 'ai-note' }, t('ai.paused')));
    const act = running
      ? btn(t('btn.stop'), { kind: 'outlined', icon: 'stop_circle', fid: o.id + '-stop', onclick: o.stop })
      : btn(o.state === 'done' || o.state === 'partial' ? o.again : o.start, { kind: 'outlined', icon: 'auto_awesome', fid: o.id + '-go', tip: o.tip, disabled: S.aiAvail === false || o.allOff || !!wait, onclick: o.run });
    app(card, body, h('div', { class: 'ai-bar' }, o.compact ? null : h('span', { class: 'ai-by', 'aria-hidden': 'true' }, h('span', { class: 'swatch' }), 'Claude'),
      o.second && !running ? h('div', { class: 'ai-acts' }, o.second, act) : act));
    return card;
  }
