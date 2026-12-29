  /* ----- 2. Rückübersetzung (paarweiser Vergleich) ----- */
  function dropBt() { if (S.bt && S.bt.ctl) S.bt.ctl.abort(); S.bt = null; S.btNote = null; }
  function startBt(cmp) {
    if (aiPaused()) { snack(t('ai.paused')); return; }
    const ref = docById(cmp.ref), tgt = docById(cmp.tgt), seg = DP.ai.btSegments(ref, tgt, cmp);
    const resume = !!(S.bt && S.bt.id === cmp.id && S.bt.state === 'partial');
    const items = [t('bt.dlg.i1', { name: tgt.name, lang: t('lang.' + tgt.lang) }), t('bt.dlg.i2'), t('bt.dlg.i3', { lang: t('lang.' + ref.lang) })];
    if (seg.segs.length < seg.all) items.push(t('bt.dlg.limit', { n: num(seg.segs.length), m: num(seg.all) }));
    aiAsk({ intro: t('bt.dlg.p', { name: tgt.name }), items, classif: classOf(tgt), ok: t('bt.dlg.ok'), back: 'aiBt-go' }, () => runBt(cmp, resume));
  }
  async function runBt(cmp, resume) {
    const ref = docById(cmp.ref), tgt = docById(cmp.tgt); if (!ref || !tgt) return;
    const B = resume && S.bt && S.bt.id === cmp.id ? S.bt : (S.bt = { id: cmp.id, rows: new Map(), stats: { lang: 0, bad: 0 } });
    const seg = DP.ai.btSegments(ref, tgt, cmp), byId = new Map(seg.segs.map(x => [x.id, x])), base = Object.assign({}, B.stats);
    Object.assign(B, { state: 'running', prog: [1, 1], err: null, ctl: new AbortController(), total: seg.segs.length, all: seg.all });
    S.focus = ['aiBt-stop']; render();
    try {
      await DP.ai.runBack(ref, tgt, cmp, { signal: B.ctl.signal,
        onProgress: (i, n) => { B.prog = [i, n]; if (S.bt === B && S.route === 'compare') render(); },
        onPart: (ok, st) => { for (const [id, text] of ok) { const x = byId.get(id); B.rows.set(id, { text, ref: x.refText, sig: x.refText ? DP.ai.btSignals(x.refText, text, ref.lang) : [], dev: DP.ai.btDeviation(x.refText, text) }); }
          B.stats = { lang: base.lang + st.lang, bad: base.bad + st.bad }; } }, new Set(B.rows.keys()));
      if (S.bt !== B) return;
      B.state = B.rows.size >= B.total ? 'done' : 'partial';
      snack(tn('bt.done', B.rows.size));
    } catch (e) {
      if (S.bt !== B) return;
      const key = DP.ai.errKey(e);
      B.state = B.rows.size ? 'partial' : 'idle';
      if (key === 'cancelled') snack(t('bt.cancelled'));
      else { B.err = key; if (key === 'ai.err.unavailable') S.aiAvail = false; if (key === 'ai.err.rate_limited') pauseAi(); }
    }
    B.ctl = null; S.focus = ['aiBt-go']; if (S.route === 'compare') render();
  }
  function btCard(cmp, ref, tgt) {
    if (DP.offline) return null;
    const B = S.bt && S.bt.id === cmp.id ? S.bt : null, seg = DP.ai.btSegments(ref, tgt, cmp), extra = [];
    if (seg.segs.length < seg.all) extra.push(h('p', { class: 'help', 'data-fid': 'bt-limit' }, t('bt.limit', { n: num(seg.segs.length), m: num(seg.all), k: num(seg.limit) })));
    if (B && B.rows.size && B.state !== 'running') extra.push(h('p', { class: 'help', 'data-fid': 'bt-status' }, tn('bt.status', B.rows.size, { m: num(B.total) }) + (B.stats.lang + B.stats.bad ? ' ' + tn('bt.dropped', B.stats.lang + B.stats.bad) : '')));
    return aiCard({ id: 'aiBt', title: t('bt.t'), desc: t('bt.d', { a: t('lang.' + tgt.lang), b: t('lang.' + ref.lang) }), state: B ? B.state : 'idle', prog: B ? B.prog : [1, 1], runKey: 'bt.run', err: B && B.err,
      start: t('bt.start'), again: B && B.state === 'partial' ? t('bt.resume') : t('bt.again'), tip: t('tip.bt'), pause: true, extra, run: () => startBt(cmp), stop: () => B && B.ctl && B.ctl.abort() });
  }
  /** Rang einer Zeile für «Grösste Abweichungen zuerst»: zuerst harte Signale, dann die Abweichung im Wortlaut. */
  const btRank = (B, r) => { const x = B.rows.get(r.row); return x ? x.sig.length * 10 + (x.dev || 0) : -1; };
  function btDevNode(dev) {
    const lvl = dev == null ? 'none' : dev < 0.35 ? 'low' : dev < 0.6 ? 'mid' : 'high';
    return h('span', { class: 'bt-dev' }, dev == null ? null : h('span', { class: 'bt-bar', 'aria-hidden': 'true' }, h('span', { style: { width: Math.round(Math.max(0.04, dev) * 100) + '%' } })), h('span', null, t('bt.dev.' + lvl)));
  }
  function btSigText(x) {
    const list = (v) => v.length ? v.join(', ') : '–';
    if (x.kind === 'num' || x.kind === 'date' || x.kind === 'ref') return t('bt.sig.' + x.kind, { a: list(x.a), b: list(x.b) });
    if (x.kind === 'mod') return t('bt.sig.mod', { a: x.a[0], ac: t('mod.' + x.ac), b: x.b[0], bc: t('mod.' + x.bc) });
    return t('bt.sig.neg.' + x.side);
  }
  function keepBt(cmp, r, br) {
    const ref = docById(cmp.ref), tgt = docById(cmp.tgt), note = (S.btNote && S.btNote.text || '').trim().slice(0, 140);
    const f = { id: tgt.id + '-bk' + ref.id + '-' + r.row + '-' + Date.now().toString(36), docId: tgt.id, crit: 'X17', cat: 'trans', sev: 'warn', source: 'ai', manual: true, cmp: cmp.id, refDoc: ref.id,
      refPara: r.a.slice(), para: r.b[0], key: note ? 'f.X17.note' : 'f.X17', params: note ? { note } : {}, bt: br.text, btRow: r.row, btLang: ref.lang, accepted: false };
    (S.btKept[cmp.id] = S.btKept[cmp.id] || []).push(f);
    S.btNote = null; S.focus = ['dis-' + f.id]; recheckOf(tgt); render(); snack(t('bt.kept.done'));
  }
  function btKeepUi(cmp, r, br) {
    const kept = (S.btKept[cmp.id] || []).find(f => f.btRow === r.row);
    if (kept) return h('span', { class: 'tag st-accepted', 'data-fid': 'btkd-' + r.row }, icon('check', 'sm'), t('bt.kept'));
    if (S.settings.off.has('X17')) return null;
    if (S.btNote && S.btNote.id === cmp.id && S.btNote.row === r.row) {
      const id = 'btNote-' + r.row, cancel = () => { S.btNote = null; S.focus = ['btk-' + r.row]; render(); };
      return h('div', { class: 'bt-keep' }, h('div', { class: 'field' }, h('label', { for: id }, t('bt.note')),
        h('input', { type: 'text', id, 'data-fid': 'btn-' + r.row, maxlength: 140, autocomplete: 'off', value: S.btNote.text, placeholder: t('bt.note.ph'),
          oninput: (e) => { S.btNote.text = e.target.value; }, onkeydown: (e) => { if (e.key === 'Enter') { e.preventDefault(); keepBt(cmp, r, br); } else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); cancel(); } } })),
        h('div', { class: 'row' }, btn(t('bt.keep.ok'), { kind: 'outlined sm', icon: 'pin', fid: 'btk-ok-' + r.row, onclick: () => keepBt(cmp, r, br) }), btn(t('btn.cancel'), { kind: 'text sm', fid: 'btk-x-' + r.row, onclick: cancel })));
    }
    return btn(t('bt.keep'), { kind: 'text sm', icon: 'pin', fid: 'btk-' + r.row, tip: t('tip.btKeep'), onclick: () => { S.btNote = { id: cmp.id, row: r.row, text: '' }; S.focus = ['btn-' + r.row]; render(); } });
  }
  /** Dritte Spalte: Rückübersetzung mit wortweisem Abgleich zur Referenz (gestrichen: nur in der Referenz, eingefügt: nur in der
      Rückübersetzung), Abweichung im Wortlaut, harte Signale, «Als Befund festhalten». Screenreader erhalten den Text ohne Abgleich. */
  function btCell(cmp, ref, r, br) {
    const mob = h('span', { class: 'mob', lang: uiLang() }, h('span', { class: 'swatch acc-ai', 'aria-hidden': 'true' }), t('bt.col', { lang: langLbl(ref) }), h('span', { class: 'sr' }, ': '));
    if (!br) return h('div', { class: 'cell none bt-cell' }, mob, t(!r.b.length ? 'bt.row.none' : S.bt && S.bt.state === 'running' ? 'bt.row.wait' : 'bt.row.missing'));
    const el = h('div', { class: 'cell bt-cell', lang: ref.lang }, mob);
    if (br.ref) {
      const vis = h('span', { 'aria-hidden': 'true' }), ops = DP.exporter.diffOps(br.ref, br.text, 0); let pos = 0;
      for (const o of ops) { if (o.start > pos) app(vis, br.ref.slice(pos, o.start)); if (o.end > o.start) app(vis, h('del', null, br.ref.slice(o.start, o.end))); if (o.repl) app(vis, h('ins', null, o.repl)); pos = Math.max(pos, o.end); }
      if (pos < br.ref.length) app(vis, br.ref.slice(pos));
      app(el, vis, h('span', { class: 'sr' }, br.text));
    } else app(el, br.text);
    app(el, h('div', { class: 'bt-meta', lang: uiLang() }, btDevNode(br.dev),
      br.sig.map(x => h('span', { class: 'bt-sig', 'data-fid': 'bts-' + r.row + '-' + x.kind }, icon('flag', 'sm'), h('span', null, btSigText(x)))), btKeepUi(cmp, r, br)));
    return el;
  }

