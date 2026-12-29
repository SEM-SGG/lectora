  /* ----- 3. Pflichtenmatrix ----- */
  const dutyDone = (id) => !!(S.duty[id] && S.duty[id].state === 'done');
  /** Fassungen für «Für alle Fassungen erstellen»: die Auswahl des Sprachvergleichs (Referenz und Zielfassungen), wenn das Dokument dazugehört. */
  function dutySet(doc) {
    const ds = Array.from(new Set([S.ref, S.tgt, S.docs.length >= 3 ? S.tgt2 : null].filter(Boolean))).map(docById).filter(Boolean);
    return ds.includes(doc) && ds.length > 1 ? ds : [doc];
  }
  function dutyCount(doc) { const D = S.duty[doc.id]; return D && D.rows.length ? tn('duty.count', D.rows.length) : t('duty.count.none'); }
  /** Lücken (Q08–Q10) aus den Zeilen neu berechnen; Entscheide an gleicher Stelle bleiben. */
  function dutyGapsOf(doc) {
    const D = S.duty[doc.id]; if (!D) return;
    const F = DP.duties.gaps(doc, D.rows, (id) => !S.settings.off.has(id));
    F.forEach((f, k) => { f.id = doc.id + '-q' + (k + 1); });
    keepDecisions(F, D.findings); D.findings = F;
  }
  /** Abgleich der Matrizen: für jeden Vergleich, dessen beide Fassungen eine vollständige Matrix haben (Teilergebnisse ergäben
      scheinbar fehlende Pflichten). Für die Auswahl des Sprachvergleichs wird der Vergleich bei Bedarf erstellt. */
  function dutySync() {
    const offSig = Array.from(S.settings.off).sort().join();
    const ref = docById(S.ref);
    if (ref && dutyDone(ref.id)) for (const tid of [S.tgt, S.tgt2]) { const tg = docById(tid); if (tg && tg !== ref && dutyDone(tg.id)) cmpOf(ref, tg); }
    for (const id of Object.keys(S.dutyCmp)) { const c = S.cmp[id]; if (!c || !dutyDone(c.ref) || !dutyDone(c.tgt)) delete S.dutyCmp[id]; }
    for (const id in S.cmp) {
      const c = S.cmp[id]; if (!dutyDone(c.ref) || !dutyDone(c.tgt)) continue;
      const A = S.duty[c.ref], B = S.duty[c.tgt], old = S.dutyCmp[id], key = [A.rows, B.rows, c, offSig];
      if (old && old.key.every((x, k) => x === key[k])) continue;
      const res = DP.duties.synopsis(docById(c.ref), docById(c.tgt), c, A.rows, B.rows, c.findings, (x) => !S.settings.off.has(x));
      keepDecisions(res.findings, old && old.findings);
      S.dutyCmp[id] = { key, diffs: res.diffs, findings: res.findings, al: res.al, done: true };
    }
  }
  function startDuty(list, back) {
    if (aiPaused()) { snack(t('ai.paused')); return; }
    const items = list.map(d => t('duty.dlg.i1', { name: d.name, lang: t('lang.' + d.lang) })).concat(t('duty.dlg.i2'));
    const cut = list.filter(d => DP.duties.plan(d).cut);
    if (cut.length) items.push(t('duty.dlg.limit', { list: cut.map(d => '«' + d.name + '»').join(', ') }));
    if (list.length > 1 || list.some(d => dutyLabelsFor(d))) items.push(t('duty.dlg.i3'));
    aiAsk({ intro: t(list.length > 1 ? 'duty.dlg.p.all' : 'duty.dlg.p', { name: list[0].name, n: num(list.length) }), items, classif: classOf(...list), ok: t(list.length > 1 ? 'duty.dlg.ok.all' : 'duty.dlg.ok'), back }, () => runDuty(list));
  }
  /** Kanonische Bezeichnungen der Matrix einer anderen Fassung (Referenz eines Vergleichs, sonst die erste fertige), damit die Zeilen
      über die Sprachen zusammenpassen. Nur Bezeichnungen (englische Kurzformen), kein Dokumenttext; null, wenn es keine gibt. */
  function dutyLabelsFor(doc) {
    const refs = Object.values(S.cmp).filter(c => c.tgt === doc.id).map(c => c.ref).concat(S.docs.map(d => d.id)).filter(id => id !== doc.id);
    for (const id of refs) { const D = S.duty[id]; if (D && D.state === 'done' && D.rows.length) { const l = DP.duties.labelsOf(D.rows); if (l.actors.length || l.actions.length) return l; } }
    return null;
  }
  async function runDuty(list) {
    let k = 0;
    for (const doc of list) {
      k++;
      if (!docById(doc.id)) continue;
      const prev = S.duty[doc.id], resume = !!(prev && prev.state === 'partial' && prev.stats && list.length === 1);
      const D = S.duty[doc.id] = resume ? prev : { rows: [], stats: null, findings: [] };
      Object.assign(D, { state: 'running', prog: [1, 1], err: null, ctl: new AbortController(), batch: list.length > 1 ? [k, list.length] : null });
      delete S.dutyStale[doc.id];
      S.focus = ['aiDuty-stop']; render();
      const base = resume ? D.rows.slice() : [];
      try {
        await DP.duties.run(doc, { signal: D.ctl.signal, onProgress: (i, n) => { D.prog = [i, n]; if (S.route === 'check') render(); },
          onPart: (rows, st) => { D.rows = base.concat(rows); D.stats = st; dutyGapsOf(doc); } }, resume ? D.stats.done : 0, dutyLabelsFor(doc));
        if (S.duty[doc.id] !== D) return;
        D.state = 'done'; D.ctl = null; dutyGapsOf(doc); dutySync(); recheckOf(doc);
        snack(tn('duty.done', D.rows.length, { name: doc.name }));
      } catch (e) {
        if (S.duty[doc.id] !== D) return;
        const key = DP.ai.errKey(e);
        D.ctl = null; D.state = D.stats && D.stats.done ? 'partial' : 'idle';
        if (key === 'cancelled') snack(t('duty.cancelled'));
        else { D.err = key; if (key === 'ai.err.unavailable') S.aiAvail = false; if (key === 'ai.err.rate_limited') pauseAi(); }
        dutyGapsOf(doc); dutySync(); S.focus = ['aiDuty-go']; render();
        return;
      }
    }
    S.focus = ['aiDuty-go']; render();
  }
  const MOD_ORDER = { obligation: 0, prohibition: 1, permission: 2, recommendation: 3 };
  /** Frist als Tage für die Sortierung (Näherung); ohne Frist zuletzt. */
  function dueDays(r) {
    const d = r.due; if (!d) return r.deadline ? 5e5 : 1e6;
    if (d.n != null) return d.n * { hours: 1 / 24, days: 1, working_days: 1.4, weeks: 7, months: 30, years: 365 }[d.unit];
    if (d.every) return { day: 1, week: 7, month: 30, quarter: 91, year: 365 }[d.every] + 0.5;
    if (d.date) return 2e5 + Date.parse(d.date) / 864e5; return 4e5;
  }
  const rowGaps = (D, r) => D.findings.filter(f => !f.dismissed && f.para === r.p && f.start === r.start);
  const dutyMod = (m) => t('duty.mod.' + m);
  function dutyRowsOf(doc, D) {
    let rows = D.rows.map((r, k) => ({ r, k, gaps: rowGaps(D, r) }));
    const so = S.dutySort;
    if (so) {
      const key = so.col === 'actor' ? (x) => (x.r.actor || '￿').toLocaleLowerCase(S.lang) : so.col === 'mod' ? (x) => MOD_ORDER[x.r.modality] : (x) => dueDays(x.r);
      rows.sort((a, b) => { const x = key(a), y = key(b); return (x < y ? -1 : x > y ? 1 : 0) * (so.dir === 'desc' ? -1 : 1) || a.k - b.k; });
    }
    return rows;
  }
  /** Sprung zur Stelle in der Dokumentansicht; die Zeile ist markiert, der Absatz hat den Fokus, die Meldung führt zurück. */
  function dutyJump(doc, x) {
    S.view = 'doc'; S.pin = { para: x.r.p }; S.tb = null; S.sel = null;
    if (x.r.p >= S.paraLimit) S.paraLimit = x.r.p + 100;
    S.focus = ['pin-p']; render();
    const row = document.querySelector('.dv-row[data-row="' + x.r.p + '"]');
    if (row) row.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    snack(t('duty.jumped'), { label: t('duty.back'), fid: 'snack-duty', run: () => { S.view = 'duty'; S.pin = null; S.focus = ['dj-' + x.k]; render(); } });
  }
  /** Tabulatorgetrennt für Excel und Word; Zellen ohne Tabulator und Zeilenumbruch, Formeln entschärft. */
  function dutyTsv(doc, D) {
    const cell = (s) => { s = String(s == null ? '' : s).replace(/[\t\r\n]+/g, ' ').trim(); return /^[=+\-@]/.test(s) ? "'" + s : s; };
    const head = ['duty.col.where', 'duty.col.actor', 'duty.col.mod', 'duty.col.action', 'duty.col.object', 'duty.col.due', 'duty.col.cond', 'duty.col.quote', 'duty.col.gaps'].map(k => t(k));
    const lines = [head.join('\t')].concat(dutyRowsOf(doc, D).map(x => [paraLoc(doc, x.r.p), x.r.actor || t('duty.noactor'), dutyMod(x.r.modality) + (x.r.disagree ? ' (' + t('duty.disagree.short') + ')' : ''), x.r.action, x.r.object, x.r.deadline, x.r.condition, x.r.quote,
      x.gaps.map(f => f.crit + ' ' + t('c.' + f.crit + '.t')).join('; ')].map(cell).join('\t')));
    return lines.join('\r\n') + '\r\n';
  }
  function dutyTable(doc, D) {
    const all = dutyRowsOf(doc, D), nGap = all.filter(x => x.gaps.length).length, rows = S.dutyGaps ? all.filter(x => x.gaps.length) : all;
    const chip = (label, pressed, onclick, fid, n) => h('button', { type: 'button', class: 'chip', 'aria-pressed': String(pressed), 'data-fid': fid, onclick }, label, h('span', { class: 'n' }, num(n)));
    const sec = h('section', { class: 'duty', 'aria-labelledby': 'dutyT' },
      h('div', { class: 'duty-head' }, h('h2', { id: 'dutyT', class: 'sec' }, t('duty.h')),
        h('div', { class: 'chips', role: 'group', 'aria-label': t('duty.filter') },
          chip(t('duty.f.all'), !S.dutyGaps, () => { S.dutyGaps = false; S.focus = ['duty-f-all']; render(); }, 'duty-f-all', all.length),
          chip(t('duty.f.gaps'), S.dutyGaps, () => { S.dutyGaps = true; S.focus = ['duty-f-gaps']; render(); }, 'duty-f-gaps', nGap)),
        btn(t('duty.copy'), { kind: 'outlined sm', icon: 'content_copy', fid: 'duty-copy', tip: t('tip.dutyCopy'), onclick: () => navigator.clipboard.writeText(dutyTsv(doc, D)).then(() => snack(tn('duty.copied', D.rows.length)), () => snack(t('dv.copy.fail'))) })),
      h('p', { class: 'help' }, t('duty.help')));
    if (!rows.length) { app(sec, h('p', { class: 'help', 'data-fid': 'duty-nogaps' }, t('duty.f.none'))); return sec; }
    const so = S.dutySort;
    const th = (col, key) => {
      if (!col) return h('th', { scope: 'col' }, t(key));
      const cur = so && so.col === col, dir = cur ? so.dir : null;
      return h('th', { scope: 'col', 'aria-sort': cur ? (dir === 'asc' ? 'ascending' : 'descending') : null },
        h('button', { type: 'button', class: 'th-sort' + (cur ? ' on' : ''), 'data-fid': 'duty-sort-' + col, 'data-tip': t('tip.dutySort'),
          onclick: () => { S.dutySort = cur && dir === 'asc' ? { col, dir: 'desc' } : cur ? null : { col, dir: 'asc' }; S.focus = ['duty-sort-' + col]; render(); } },
        h('span', null, t(key)), icon(cur ? 'expand_more' : 'sort', 'sm' + (cur && dir === 'asc' ? ' flip' : ''))));
    };
    const lbl = (key) => h('span', { class: 'mob', 'aria-hidden': 'true' }, t(key));
    const none = (key) => h('span', { class: 'none' }, t(key));
    const body = h('tbody', null, rows.map(x => {
      const r = x.r;
      return h('tr', { 'data-k': x.k, class: x.gaps.length ? 'gap' : null, onclick: (e) => { if (e.target.closest('button, a, input')) return; dutyJump(doc, x); } },
        h('td', { class: 'c-where' }, lbl('duty.col.where'), h('button', { type: 'button', class: 'linkish', 'data-fid': 'dj-' + x.k, 'aria-label': t('duty.jump', { loc: paraLoc(doc, r.p) }) }, paraLoc(doc, r.p)),
          x.gaps.length ? h('span', { class: 'duty-gaps' }, x.gaps.map(f => h('span', { class: 'tag sev-' + f.sev }, f.crit + ' ' + t('duty.gap.' + f.crit)))) : null),
        h('td', null, lbl('duty.col.actor'), r.actor || none('duty.noactor')),
        h('td', null, lbl('duty.col.mod'), h('span', { class: 'tag duty-mod' }, dutyMod(r.modality)),
          r.disagree ? h('span', { class: 'duty-dis' }, icon('help', 'sm'), h('span', null, t('duty.disagree', { raw: r.local.raw, cls: t('mod.' + r.local.cls) }))) : null),
        h('td', null, lbl('duty.col.action'), r.action, r.object ? h('span', { class: 'duty-obj' }, t('duty.obj', { v: r.object })) : null),
        h('td', null, lbl('duty.col.due'), r.deadline || none('duty.none')),
        h('td', null, lbl('duty.col.cond'), r.condition || none('duty.none')),
        h('td', { class: 'c-quote', lang: doc.lang }, lbl('duty.col.quote'), r.quote));
    }));
    // Klick auf die Stelle: Sprung (Tastatur über die Schaltfläche in der ersten Spalte)
    body.addEventListener('click', (e) => { const b = e.target.closest('button[data-fid^="dj-"]'); if (!b) return; const x = all.find(y => 'dj-' + y.k === b.dataset.fid); if (x) dutyJump(doc, x); });
    app(sec, h('div', { class: 'duty-wrap' }, h('table', { class: 'duty-table' },
      h('caption', { class: 'sr' }, t('duty.caption', { name: doc.name })),
      h('thead', null, h('tr', null, th(null, 'duty.col.where'), th('actor', 'duty.col.actor'), th('mod', 'duty.col.mod'), th(null, 'duty.col.action'), th('due', 'duty.col.due'), th(null, 'duty.col.cond'), th(null, 'duty.col.quote'))),
      body)));
    return sec;
  }
  /** Kurzfassung einer Zeile in der Synopse. */
  function synCell(d, r, key, lblKey, lblP) {
    const mob = h('span', { class: 'mob', 'aria-hidden': 'true' }, t(lblKey, lblP));
    if (!r) return h('td', { class: 'syn-none' }, mob, t(key));
    return h('td', { lang: d.lang }, mob, h('span', { class: 'syn-act' }, r.actor || t('duty.noactor')), ' ', h('span', { class: 'tag duty-mod', lang: uiLang() }, dutyMod(r.modality)), ' ', r.action,
      r.deadline ? h('span', { class: 'syn-due' }, r.deadline) : null);
  }
  function dutySynopsis(doc) {
    const ref = docById(S.ref); if (!ref) return null;
    const tg = Array.from(new Set([S.tgt, S.docs.length >= 3 ? S.tgt2 : null])).map(docById).filter(d => d && d !== ref);
    const set = [ref].concat(tg); if (set.length < 2 || !set.includes(doc)) return null;
    const sec = h('section', { class: 'duty-syn', 'aria-labelledby': 'dutySynT' }, h('h2', { id: 'dutySynT', class: 'sec' }, t('duty.syn.h')));
    const missing = set.filter(d => !dutyDone(d.id));
    const syns = tg.map(d => ({ d, s: S.dutyCmp[ref.id + '>' + d.id] })).filter(x => x.s && dutyDone(x.d.id));
    if (!dutyDone(ref.id) || !syns.length) { app(sec, h('p', { class: 'help', 'data-fid': 'duty-syn-need' }, t('duty.syn.need', { list: missing.map(d => '«' + d.name + '»').join(', ') }))); return sec; }
    if (missing.length) app(sec, h('p', { class: 'help' }, t('duty.syn.part', { list: missing.map(d => '«' + d.name + '»').join(', ') })));
    app(sec, h('p', { class: 'help' }, t('duty.syn.d')));
    // Zeilen: je Pflicht der Referenz die zugeordneten Pflichten der Zielfassungen, danach Pflichten, die nur in einer Zielfassung stehen
    const A = S.duty[ref.id].rows, lines = [];
    const mapOf = syns.map(x => { const m = new Map(); for (const p of x.s.al.pairs) m.set(p.a, p.b); return m; });
    const diffsOf = (x, pred) => x.s.diffs.filter(pred);
    for (const a of A) lines.push({ a, b: mapOf.map(m => m.get(a) || null), diffs: syns.map(x => diffsOf(x, d => d.a === a)) });
    syns.forEach((x, k) => { for (const o of x.s.al.onlyB) lines.push({ a: null, b: syns.map((_, j) => j === k ? o.b : null), diffs: syns.map((y, j) => j === k ? diffsOf(y, d => d.b === o.b && d.kind === 'extra') : []) }); });
    const shown = S.dutySynAll ? lines : lines.filter(l => l.diffs.some(ds => ds.length));
    const nDiff = lines.filter(l => l.diffs.some(ds => ds.length)).length;
    app(sec, h('div', { class: 'duty-head' }, h('p', { class: 'syn-count', 'data-fid': 'duty-syn-n' }, tn('duty.syn.n', nDiff)),
      h('button', { type: 'button', class: 'chip', 'aria-pressed': String(S.dutySynAll), 'data-fid': 'duty-syn-all', onclick: () => { S.dutySynAll = !S.dutySynAll; S.focus = ['duty-syn-all']; render(); } }, S.dutySynAll ? icon('check', 'sm') : null, t('duty.syn.all'))));
    if (!shown.length) { app(sec, h('div', { class: 'notice ok' }, icon('check_circle_fill'), h('span', null, t('duty.syn.clean')))); return sec; }
    const diffNode = (d, x) => h('li', null, h('span', { class: 'tag sev-' + d.sev }, t('sev.' + d.sev)), ' ', h('span', null, t('duty.syn.k.' + d.kind + (d.one ? '.single' : ''), { lang: t('lang.' + x.d.lang) })),
      d.dup ? h('span', { class: 'help' }, ' ' + t('duty.syn.dup', { crit: d.dup })) : null);
    app(sec, h('div', { class: 'duty-wrap' }, h('table', { class: 'duty-table syn-table' },
      h('caption', { class: 'sr' }, t('duty.syn.caption')),
      h('thead', null, h('tr', null, h('th', { scope: 'col' }, t('duty.syn.col.ref', { lang: langLbl(ref) })), syns.map(x => h('th', { scope: 'col' }, langLbl(x.d) + ' · ' + clip(x.d.name, 28))), h('th', { scope: 'col' }, t('duty.syn.col.diff')))),
      h('tbody', null, shown.map(l => h('tr', { class: l.diffs.some(ds => ds.length) ? 'gap' : null },
        synCell(ref, l.a, 'duty.syn.only', 'duty.syn.col.ref', { lang: langLbl(ref) }),
        syns.map((x, k) => synCell(x.d, l.b[k], l.a ? 'duty.syn.miss' : 'duty.syn.only', 'duty.syn.col.tgt', { lang: langLbl(x.d) })),
        h('td', { class: 'syn-diff' }, h('span', { class: 'mob', 'aria-hidden': 'true' }, t('duty.syn.col.diff')),
          l.diffs.some(ds => ds.length) ? h('ul', null, syns.map((x, k) => l.diffs[k].map(d => diffNode(d, x)))) : h('span', { class: 'none' }, t('duty.syn.same')))))))));
    return sec;
  }
  function viewDuty(doc, page) {
    const D = S.duty[doc.id], vers = dutySet(doc), plan = DP.duties.plan(doc), extra = [];
    if (S.dutyStale[doc.id] && !D) extra.push(h('p', { class: 'ai-note', 'data-fid': 'duty-stale' }, t('duty.stale')));
    if (plan.cut) extra.push(h('p', { class: 'help', 'data-fid': 'duty-limit' }, tn('duty.limit', plan.cut, { m: num(plan.paras) })));
    if (D && D.stats && D.state !== 'running') extra.push(h('p', { class: 'help', 'data-fid': 'duty-status' }, tn('duty.status', D.rows.length) + (D.stats.dropped ? ' ' + tn('duty.dropped', D.stats.dropped) : '') + (D.stats.capped ? ' ' + tn('duty.capped', D.stats.capped, { max: num(DP.duties.MAX_ROWS) }) : '') + (D.state === 'partial' ? ' ' + tn('duty.partial', D.stats.done, { a: num(D.stats.done), b: num(D.stats.parts) }) : '')));
    const busy = vers.some(d => S.duty[d.id] && S.duty[d.id].state === 'running');
    const second = vers.length > 1 && aiOn() ? btn(t('duty.all', { n: num(vers.length) }), { kind: 'text', icon: 'auto_awesome', fid: 'aiDuty-all', tip: t('tip.dutyAll'), disabled: !!aiPaused() || busy, onclick: () => startDuty(vers, 'aiDuty-all') }) : null;
    app(page, aiCard({ id: 'aiDuty', title: t('duty.t'), desc: t('duty.d'), state: D ? D.state : 'idle', prog: D ? D.prog : [1, 1], runKey: D && D.batch ? 'duty.run.all' : 'duty.run', runParams: D && D.batch ? { k: num(D.batch[0]), m: num(D.batch[1]) } : null,
      err: D && D.err, start: t('duty.start'), again: D && D.state === 'partial' ? t('duty.resume') : t('duty.again'), tip: t('tip.duty'), pause: true, extra, second, run: () => startDuty([doc], 'aiDuty-go'), stop: () => D && D.ctl && D.ctl.abort() }));
    if (D && D.rows.length) app(page, dutyTable(doc, D));
    else if (D && D.state === 'done') app(page, emptyState('table', t('duty.none.t'), t('duty.none.d')));
    const syn = dutySynopsis(doc); if (syn) app(page, syn);
  }

