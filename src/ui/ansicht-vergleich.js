  /* ---------- Ansicht: Sprachvergleich ---------- */
  function markText(text, ranges) {
    if (!ranges.length) return [text];
    ranges = ranges.slice().sort((a, b) => a.start - b.start);
    const out = []; let pos = 0;
    for (const r of ranges) { if (r.start < pos) continue; if (r.start > pos) out.push(text.slice(pos, r.start)); out.push(h('mark', { class: r.sev }, text.slice(r.start, r.end))); pos = r.end; }
    if (pos < text.length) out.push(text.slice(pos));
    return out;
  }
  /** Zeile eines Vergleichs zu einem Befund: über den Referenzabsatz, sonst über den Absatz der Zielfassung. */
  function rowFinder(cmp) {
    const byA = new Map(), byB = new Map();
    for (const r of cmp.rows) { if (r.a.length) byA.set(r.a[0], r.row); for (const i of r.b) if (!byB.has(i)) byB.set(i, r.row); }
    return (f) => f.refPara && f.refPara.length ? byA.get(f.refPara[0]) : byB.get(f.para);
  }
  const langLbl = (d) => cap(t('lang.' + d.lang));
  /** Sprachpaar als Etikett: sichtbar «DE → FR», für Screenreader in Worten. */
  function pairTag(ref, tgt) {
    return h('span', { class: 'tag pair' }, h('span', { 'aria-hidden': 'true' }, t('cmp.pair', { a: ref.lang.toUpperCase(), b: tgt.lang.toUpperCase() })), h('span', { class: 'sr' }, t('cmp.pair.sr', { a: langLbl(ref), b: t('lang.' + tgt.lang) })));
  }
  /** Zelle der Gegenüberstellung: Absätze mit markierten Stellen (ranges je Absatz). */
  function segCell(doc, idx, mob, none, ranges) {
    // Spaltenname (.mob): sichtbar, wenn die Spalten gestapelt sind, sonst nur für Screenreader; in der Sprache der Oberfläche
    const lbl = () => h('span', { class: 'mob', lang: uiLang() }, mob, h('span', { class: 'sr' }, ': '));
    if (!idx.length) return h('div', { class: 'cell none' }, lbl(), none);
    const head = idx.some(i => doc.paras[i].kind === 'h' || doc.paras[i].kind === 'title');
    const el = h('div', { class: 'cell' + (head ? ' h' : ''), lang: doc.lang }, lbl());
    idx.forEach((i, k) => { if (k) app(el, '\n'); add(el, markText(doc.paras[i].text, ranges(i))); });
    return el;
  }
  const tgtRanges = (fs) => (i) => fs.filter(f => f.para === i && f.start != null && !f.dismissed).map(f => ({ start: f.start, end: f.end, sev: f.sev }));
  const refRanges = (fs) => (i) => fs.filter(f => f.refMark && f.refMark.para === i && !f.dismissed).map(f => ({ start: f.refMark.start, end: f.refMark.end, sev: f.sev }));
  const worstOf = (fs) => fs.length ? fs.map(f => f.sev).sort((x, y) => SEV_ORDER[x] - SEV_ORDER[y])[0] : null;
  const rowSev = (w) => w ? { '--rowsev': 'var(--' + (w === 'error' ? 'error' : w === 'warn' ? 'warning' : 'ink-subtle') + ')' } : null;
  function cmpStats(cmp, all) {
    const liveAll = live(all), c = countsOf(all);
    return [h('div', { class: 'stats', style: { 'margin-top': '0' } },
      h('div', { class: 'stat' }, h('b', null, num(cmp.stats.aligned)), t('cmp.st.aligned')),
      h('div', { class: 'stat ' + (cmp.stats.missing ? 'error' : '') }, h('b', null, num(cmp.stats.missing)), t('cmp.st.missing')),
      h('div', { class: 'stat ' + (cmp.stats.extra ? 'warn' : '') }, h('b', null, num(cmp.stats.extra)), t('cmp.st.extra')),
      h('div', { class: 'stat ' + (c.error ? 'error' : c.warn ? 'warn' : '') }, h('b', null, num(liveAll.length)), t('cmp.st.findings'))), countsNode(c)];
  }
  function viewCompare() {
    const page = h('div', { class: 'page' });
    app(page, h('header', { class: 'page-head' }, h('h1', null, t('cmp.h')), h('p', { class: 'lead' }, t('cmp.lead'))));
    if (S.docs.length < 2) { app(page, emptyState('compare_arrows', t('cmp.empty.t'), t('cmp.empty.d'), btn(t('chk.empty.b'), { icon: 'upload_file', onclick: () => go('docs') }))); return page; }
    suggestPair();
    const tri = S.cmpMode === 'tri' && S.docs.length >= 3;
    // Rückübersetzung gehört zum gewählten Paar: ein anderes Paar verwirft sie
    if (S.bt && S.bt.id !== S.ref + '>' + S.tgt) dropBt();
    if (S.docs.length >= 3) {
      const mode = (m, ic) => h('button', { type: 'button', 'aria-pressed': String(S.cmpMode === m), 'data-fid': 'cmp-mode-' + m, 'data-tip': t('tip.cmpMode'), onclick: () => { if (S.cmpMode === m) return; S.cmpMode = m; S.focus = ['cmp-mode-' + m]; render(); } }, icon(ic, 'sm'), t('cmp.mode.' + m));
      app(page, h('div', { class: 'cmp-mode' }, h('span', { class: 'cmp-mode-l', id: 'cmpModeL' }, t('cmp.mode')),
        h('div', { class: 'seg view-seg', role: 'group', 'aria-labelledby': 'cmpModeL' }, mode('pair', 'compare_arrows'), mode('tri', 'view_column'))));
    }
    const sel = (id, label, value, onchange) => h('div', { class: 'field' }, h('label', { for: id }, label), h('select', { id, 'data-fid': id, onchange: (e) => { onchange(e.target.value); S.enter = true; render(); } }, S.docs.map(d => h('option', { value: d.id, selected: d.id === value }, d.name + ' (' + cap(t('lang.' + d.lang)) + ')'))));
    const swap = iconBtn('swap_horiz', t('cmp.swap'), () => { const x = S.ref; S.ref = S.tgt; S.tgt = x; S.enter = true; render(); }, { kind: 'tonal', fid: 'swap', tip: t('tip.swap') });
    app(page, h('section', { class: 'card tight pick' + (tri ? ' tri' : '') }, sel('cmpRef', t('cmp.ref'), S.ref, (v) => { S.ref = v; }), swap,
      sel('cmpTgt', tri ? t('cmp.tgt1') : t('cmp.tgt'), S.tgt, (v) => { S.tgt = v; }), tri ? sel('cmpTgt2', t('cmp.tgt2'), S.tgt2, (v) => { S.tgt2 = v; }) : null));
    if (tri) return viewCompareTri(page);
    const cmp = ensureCmp();
    if (!cmp) { app(page, h('div', { class: 'notice plain' }, icon('info'), h('span', null, t('cmp.same')))); return page; }
    const ref = docById(cmp.ref), tgt = docById(cmp.tgt);
    if (ref.lang === tgt.lang) app(page, h('div', { class: 'notice' }, icon('warning_fill'), h('span', null, t('cmp.samelang', { lang: cap(t('lang.' + ref.lang)) }))));
    if (!cmpShown(cmp)) { app(page, mismatchNote(cmp)); return page; }
    const st = S.cmpAi[cmp.id] || { state: 'idle', list: [], prog: [1, 1] };
    const all = cmp.findings.concat(extraOf(cmp.id)), liveAll = live(all);
    app(page, h('section', { class: 'card tight', 'aria-label': t('cmp.st.findings') }, h('div', { class: 'row between' }, cmpStats(cmp, all)), h('p', { class: 'help', style: { 'margin-top': 'var(--space-sm)' } }, t('cmp.to.export'))));
    const xOn = ['X09', 'X10'].some(x => !S.settings.off.has(x));
    app(page, aiCard({ id: 'aiCmp', title: t('cmp.ai.t'), desc: t('cmp.ai.d'), state: st.state, prog: st.prog, runKey: 'cmp.ai.run', err: st.err, pause: true,
      extra: st.plan && st.plan.cut && st.state !== 'running' ? [h('p', { class: 'help', 'data-fid': 'aiCmp-cut' }, t('cmp.ai.cut', { n: num(st.plan.sent), m: num(st.plan.total) }))] : null, start: t('cmp.ai.start'), again: t('cmp.ai.again'), allOff: !xOn, tip: t('tip.aiCmp'), run: () => startCmpAi(cmp), stop: () => st.ctl && st.ctl.abort() }));
    app(page, btCard(cmp, ref, tgt));
    const B = S.bt && S.bt.id === cmp.id && S.bt.rows.size ? S.bt : null, showBt = !!(B && S.btShow);
    const general = all.filter(f => f.para == null && !f.refPara);
    if (general.length) app(page, h('div', { class: 'finds' }, general.filter(f => S.filter.hidden || !f.dismissed).map((f, i) => findCard(f, tgt, i, { inCmp: true }))));
    if (!liveAll.length) app(page, h('div', { class: 'notice ok' }, icon('check_circle_fill'), h('span', null, t('cmp.clean'))));
    app(page, onlyBar(B ? [
      h('button', { type: 'button', class: 'chip', 'aria-pressed': String(S.btShow), 'data-fid': 'bt-show', 'data-tip': t('tip.btShow'), onclick: () => { S.btShow = !S.btShow; S.focus = ['bt-show']; render(); } }, S.btShow ? icon('check', 'sm') : null, t('bt.show')),
      showBt ? h('button', { type: 'button', class: 'chip', 'aria-pressed': String(S.btSort), 'data-fid': 'bt-sort', 'data-tip': t('tip.btSort'), onclick: () => { S.btSort = !S.btSort; S.focus = ['bt-sort']; render(); } }, icon('sort', 'sm'), t('bt.sort')) : null] : null));
    if (showBt) app(page, h('p', { class: 'help bt-legend' }, icon('info', 'sm'), h('span', null, t('bt.legend', { lang: t('lang.' + ref.lang) }))));
    const byRow = new Map(), rowOf = rowFinder(cmp);
    for (const f of all) {
      if (f.para == null && !f.refPara) continue;
      const row = rowOf(f);
      if (row != null) { if (!byRow.has(row)) byRow.set(row, []); byRow.get(row).push(f); }
    }
    const segs = h('div', { class: 'segs' + (showBt ? ' bt' : '') });
    app(segs, h('div', { class: 'seg-head', 'aria-hidden': 'true' }, h('span', null, h('span', { class: 'swatch fmt-' + ref.format }), t('cmp.ref') + ' · ' + langLbl(ref)), h('span', null, h('span', { class: 'swatch fmt-' + tgt.format }), t('cmp.tgt') + ' · ' + langLbl(tgt)),
      showBt ? h('span', null, h('span', { class: 'swatch acc-ai' }), t('bt.col', { lang: langLbl(ref) })) : null));
    let n = 0, fi = 0, more = 0;
    // «Grösste Abweichungen zuerst»: Zeilen mit harten Signalen, dann nach Abweichung im Wortlaut
    const order = showBt && S.btSort ? cmp.rows.slice().sort((x, y) => btRank(B, y) - btRank(B, x) || x.row - y.row) : cmp.rows;
    for (const r of order) {
      const fs = (byRow.get(r.row) || []).filter(f => S.filter.hidden || !f.dismissed), br = showBt ? B.rows.get(r.row) : null;
      if (S.cmpOnly && !fs.length && !(br && br.sig.length)) continue;
      if (++n > S.rowLimit) { more++; continue; }
      const rowEl = h('div', { class: 'seg-row' + (fs.length ? ' flag' : ''), style: rowSev(worstOf(fs)), 'data-row': r.row },
        segCell(ref, r.a, t('cmp.ref') + ' · ' + langLbl(ref), t('cmp.noref'), refRanges(fs)), segCell(tgt, r.b, t('cmp.tgt') + ' · ' + langLbl(tgt), t('cmp.missing'), tgtRanges(fs)), showBt ? btCell(cmp, ref, r, br) : null);
      if (fs.length) app(rowEl, h('div', { class: 'seg-finds' }, fs.map(f => findCard(f, tgt, fi++, { inCmp: true }))));
      app(segs, rowEl);
    }
    app(page, segs);
    if (more) app(page, h('div', null, btn(t('more.rows', { n: num(more) }), { kind: 'tonal', icon: 'south', fid: 'more-r', onclick: () => { S.rowLimit += 600; render(); } })));
    return page;
  }
  function onlyBar(extra) {
    return h('div', { class: 'toolbar' }, h('h2', { class: 'sec' }, t('cmp.table')), h('div', { class: 'chips' },
      h('button', { type: 'button', class: 'chip', 'aria-pressed': String(S.cmpOnly), 'data-fid': 'cmp-only', 'data-tip': t('tip.cmpOnly'), onclick: () => { S.cmpOnly = !S.cmpOnly; render(); } }, S.cmpOnly ? icon('check', 'sm') : null, t('cmp.only')), extra || null));
  }
  /** Synopse: Referenz und zwei Zielfassungen nebeneinander, Zeilen über die Referenz verbunden (DP.align.join3).
      Der Bedeutungsvergleich mit KI bleibt paarweise; vorhandene KI-Befunde erscheinen hier mit. */
  function viewCompareTri(page) {
    const ref = docById(S.ref), T = [docById(S.tgt), docById(S.tgt2)];
    if (!ref || !T[0] || !T[1] || new Set([ref, T[0], T[1]]).size < 3) { app(page, h('div', { class: 'notice plain' }, icon('info'), h('span', null, t('cmp.same3')))); return page; }
    const C = T.map(d => cmpOf(ref, d));
    const same = T.filter(d => d.lang === ref.lang);
    if (same.length) app(page, h('div', { class: 'notice' }, icon('warning_fill'), h('span', null, t('cmp.samelang', { lang: cap(t('lang.' + ref.lang)) }))));
    const odd = C.filter(c => !cmpShown(c));
    if (odd.length) { for (const c of odd) app(page, mismatchNote(c)); return page; }
    const ALL = C.map(c => c.findings.concat(extraOf(c.id)));
    const tags = T.map(d => () => pairTag(ref, d));
    app(page, h('section', { class: 'card tight tri-stats', 'aria-label': t('cmp.st.findings') },
      C.map((c, k) => h('div', { class: 'pair-stats' }, h('h2', { class: 'pair-h' }, h('span', { class: 'swatch fmt-' + T[k].format, 'aria-hidden': 'true' }), t('cmp.pair.sr', { a: langLbl(ref), b: t('lang.' + T[k].lang) }) + ' · ' + clip(T[k].name, 40)),
        h('div', { class: 'row between' }, cmpStats(c, ALL[k])))),
      h('p', { class: 'help', style: { 'margin-top': 'var(--space-sm)' } }, t('cmp.to.export'))));
    if (DP.offline) app(page, aiOffNote('aiTri', true));
    else app(page, h('div', { class: 'notice plain tri-ai' }, icon('auto_awesome'), h('div', null, h('p', null, t('cmp.tri.ai')),
      btn(t('cmp.tri.ai.go'), { kind: 'text sm', icon: 'compare_arrows', fid: 'cmp-tri-ai', onclick: () => { S.cmpMode = 'pair'; S.focus = ['cmp-mode-pair']; render(); } }))));
    const general = [];
    ALL.forEach((all, k) => { for (const f of all) if (f.para == null && !f.refPara && (S.filter.hidden || !f.dismissed)) general.push([f, k]); });
    if (general.length) app(page, h('div', { class: 'finds' }, general.map(([f, k], i) => findCard(f, T[k], i, { inCmp: true, pair: tags[k]() }))));
    if (!ALL.some(a => live(a).length)) app(page, h('div', { class: 'notice ok' }, icon('check_circle_fill'), h('span', null, t('cmp.clean'))));
    app(page, onlyBar());
    const rows = DP.align.join3(C[0], C[1]);
    // Befunde je Synopsezeile: Zeile des Paarvergleichs → Zeile der Synopse
    const syn = [new Map(), new Map()];
    rows.forEach((r, k) => { for (const x of r.r1) syn[0].set(x, k); for (const x of r.r2) syn[1].set(x, k); });
    const byRow = new Map();
    C.forEach((c, k) => { const rowOf = rowFinder(c); for (const f of ALL[k]) { if (f.para == null && !f.refPara) continue; const r = syn[k].get(rowOf(f)); if (r == null) continue; if (!byRow.has(r)) byRow.set(r, [[], []]); byRow.get(r)[k].push(f); } });
    const segs = h('div', { class: 'segs tri' });
    const headL = [t('cmp.ref') + ' · ' + langLbl(ref), t('cmp.tgt1') + ' · ' + langLbl(T[0]), t('cmp.tgt2') + ' · ' + langLbl(T[1])];
    const mobL = (d, k) => [h('span', { class: 'swatch fmt-' + d.format, 'aria-hidden': 'true' }), headL[k]];
    app(segs, h('div', { class: 'seg-head', 'aria-hidden': 'true' }, [ref, T[0], T[1]].map((d, k) => h('span', null, h('span', { class: 'swatch fmt-' + d.format }), headL[k]))));
    let n = 0, fi = 0, more = 0;
    rows.forEach((r, k) => {
      const both = byRow.get(k) || [[], []];
      const fs = both.map(l => l.filter(f => S.filter.hidden || !f.dismissed));
      const flat = fs[0].concat(fs[1]);
      if (S.cmpOnly && !flat.length) return;
      if (++n > S.rowLimit) { more++; return; }
      const noneOf = (j) => r.extra && r.extra !== j + 1 ? t('cmp.tri.na') : t('cmp.missing');
      const rowEl = h('div', { class: 'seg-row' + (flat.length ? ' flag' : ''), style: rowSev(worstOf(flat)) },
        segCell(ref, r.a, mobL(ref, 0), t('cmp.noref'), refRanges(flat)),
        segCell(T[0], r.b1, mobL(T[0], 1), noneOf(0), tgtRanges(fs[0])),
        segCell(T[1], r.b2, mobL(T[1], 2), noneOf(1), tgtRanges(fs[1])));
      if (flat.length) app(rowEl, h('div', { class: 'seg-finds' }, fs.map((l, j) => l.map(f => findCard(f, T[j], fi++, { inCmp: true, pair: tags[j]() })))));
      app(segs, rowEl);
    });
    app(page, segs);
    if (more) app(page, h('div', null, btn(t('more.rows', { n: num(more) }), { kind: 'tonal', icon: 'south', fid: 'more-r', onclick: () => { S.rowLimit += 600; render(); } })));
    return page;
  }

