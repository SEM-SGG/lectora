  /* ---------- Dokumentansicht: Text in Lesereihenfolge, Befunde in der Randspalte ---------- */
  /** Sprache der Oberfläche als Sprachkennung; aus S.lang, damit sie beim Sprachwechsel sofort stimmt. */
  const uiLang = () => DP.i18n.LOCALE[S.lang] || S.lang;
  /** Änderung oder Markierung im Text: eine echte Schaltfläche (role=button), die Randkarte und Werkzeugleiste öffnet.
      Der Name entsteht aus dem Inhalt: Der sichtbare Text steht an seinem Platz, unsichtbarer Begleittext (.sr) sagt, was er ist,
      etwa «Vorschlag: «alt» ersetzen durch «neu», offen». So enthält der Name immer den sichtbaren Text (WCAG 2.5.3). */
  function chgNode(doc, text, it) {
    const f = it.f, st = it.st, old = text.slice(it.s, it.e), kids = [];
    const state = t('st.' + st).toLocaleLowerCase(S.lang), ui = uiLang();
    const sr = (s) => s ? h('span', { class: 'sr', lang: ui }, s) : null;
    /** Vorlage zerlegen: Platzhalter werden zu Knoten, der Rest zu unsichtbarem Text. */
    const fill = (key, nodes) => { for (const part of t(key, { state, title: t('c.' + f.crit + '.t') }).split(/(\{old\}|\{new\}|\{text\})/)) { const n = nodes[part.slice(1, -1)]; if (/^\{\w+\}$/.test(part) && n !== undefined) kids.push(n); else if (part) kids.push(sr(part)); } };
    const caret = () => h('span', { class: 'caret', 'aria-hidden': 'true' });
    if (f.fix) {
      const repl = f.fix.repl, key = old && repl ? 'dv.chg.repl' : old ? 'dv.chg.del' : 'dv.chg.ins';
      if (st === 'open') {
        const ops = f.fix.words ? DP.exporter.diffOps(old, repl, it.s) : [{ start: it.s, end: it.e, repl }];
        if (ops.length === 1 && ops[0].start === it.s && ops[0].end === it.e) fill(key, { old: h('del', null, visN(old)), new: h('ins', null, visN(repl)) });
        else {
          // Wortweise Änderung: Kontext bleibt sichtbar, jede Streichung und Einfügung trägt ihren Begleittext
          const parts = []; let pos = it.s;
          for (const o of ops) {
            if (o.start > pos) parts.push(text.slice(pos, o.start));
            if (o.end > o.start) parts.push(sr(t('dv.sr.del')), h('del', null, visN(text.slice(o.start, o.end))));
            if (o.repl) parts.push(sr(t('dv.sr.ins')), h('ins', null, visN(o.repl)));
            pos = Math.max(pos, o.end);
          }
          if (pos < it.e) parts.push(text.slice(pos, it.e));
          fill('dv.chg.words', { text: parts });
        }
      } else {
        const shown = st === 'accepted' ? repl : old;
        const vis1 = h('span', null, shown, shown.trim() ? null : caret());
        fill(key, st === 'accepted' ? { old: sr(clip(visW(old), 60)), new: vis1 } : { old: vis1, new: sr(clip(visW(repl), 60)) });
        // Bei «löschen» bzw. «einfügen» fehlt ein Platzhalter für den sichtbaren Text: dann steht er am Schluss
        if (!kids.includes(vis1)) kids.push(vis1);
      }
    } else fill('dv.mark', { text: old });
    const open = S.tb === f.id;
    const el = h('span', { class: 'chg ' + (f.fix ? 'c-' + st : 'mk mk-' + f.sev + (st === 'ignored' ? ' c-ignored' : '')) + (S.sel === f.id ? ' sel' : ''), role: 'button', tabindex: '0',
      'aria-expanded': String(open), 'aria-controls': open ? 'dvTb' : null, 'data-fid': 'chg-' + f.id, 'data-id': f.id,
      onclick: (e) => { e.stopPropagation(); if (S.tb === f.id) closeTb(false); else select(f, { tb: true, reveal: 'card', focus: 'chg-' + f.id }); },
      onkeydown: (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); if (S.tb === f.id) closeTb(true); else select(f, { tb: true, reveal: 'card', focus: 'chg-' + f.id }); } } }, kids);
    const out = [el];
    if (open) {
      const fx = f.fix, after = 'chg-' + f.id, acts = [];
      if (fx && st === 'open') acts.push(btn(t('fd.accept'), { kind: 'sm', icon: 'check', fid: 'tb-acc', tip: t('tip.accept'), onclick: () => decide(f, 'accepted', after, 'tb') }), btn(t('fd.reject'), { kind: 'outlined sm', icon: 'close', fid: 'tb-rej', tip: t('tip.reject'), onclick: () => decide(f, 'rejected', after, 'tb') }));
      else if (fx) acts.push(btn(t('fd.reset'), { kind: 'outlined sm', icon: 'undo', fid: 'tb-rst', tip: t('tip.reset'), onclick: () => decide(f, 'open', after, 'tb') }));
      else acts.push(st === 'ignored' ? btn(t('fd.restore'), { kind: 'outlined sm', icon: 'undo', fid: 'tb-ign', tip: t('tip.restore'), onclick: () => decide(f, 'open', after, 'tb') }) : btn(t('fd.ignore'), { kind: 'outlined sm', icon: 'visibility_off', fid: 'tb-ign', tip: t('tip.ignore'), onclick: () => decide(f, 'ignored', after, 'tb') }));
      acts.push(iconBtn('arrow_forward', t('rv.next.l'), () => step(doc, 1), { fid: 'tb-next', kind: 'flat', tip: t('tip.next') }));
      out.push(h('span', { class: 'dv-tb', id: 'dvTb', role: 'group', 'aria-label': t('dv.tb'), lang: uiLang(), onclick: (e) => e.stopPropagation() }, acts));
    }
    return out;
  }
  /** Zwei Stellen überschneiden sich (eine Einfügung nur, wenn sie im Inneren der anderen liegt). */
  const clash = (a, b) => Math.max(a.s, b.s) < Math.min(a.e, b.e) || (a.s === a.e && b.s < a.s && a.s < b.e) || (b.s === b.e && a.s < b.s && b.s < a.e);
  /** Text eines Absatzes mit seinen Befunden. Vorschläge haben Vorrang: zuerst die Vorschläge (bei Überschneidung gewinnt der erste),
      danach die Markierungen ohne Vorschlag, soweit sie keine gesetzte Stelle überschneiden. Die übrigen stehen nur am Rand, mit Textstelle. */
  function inlineNodes(doc, text, fs, inl) {
    const items = [];
    for (const f of fs) {
      if (f.fix) items.push({ f, st: stOf(f), s: f.fix.start, e: f.fix.end });
      else if (f.start != null && f.end > f.start) items.push({ f, st: stOf(f), s: f.start, e: f.end });
    }
    const byPos = (a, b) => a.s - b.s || a.e - b.e;
    const placed = [];
    for (const it of items.filter(x => x.f.fix).sort(byPos).concat(items.filter(x => !x.f.fix).sort(byPos))) {
      if (it.e > text.length || it.s < 0 || placed.some(p => clash(p, it))) continue;
      placed.push(it);
    }
    placed.sort(byPos);
    const out = []; let pos = 0;
    for (const it of placed) {
      if (it.s > pos) out.push(text.slice(pos, it.s));
      out.push(chgNode(doc, text, it)); inl.add(it.f.id);
      pos = Math.max(pos, it.e);
    }
    if (pos < text.length) out.push(text.slice(pos));
    return out;
  }
  /** Kompakte Karte in der Randspalte, wie ein Kommentar in Word: Titel, Kennung und Entscheid in ein bis zwei Zeilen.
      Gewählt (Klick, Fokus in der Karte oder über die Stelle im Text) zeigt sie Erklärung, Textstelle und weitere Aktionen. */
  function marginCard(f, doc, inline) {
    const st = stOf(f), open = S.sel === f.id, mid = 'mcm-' + f.id;
    const card = h('article', { class: 'mc ' + f.sev + ' st-' + st + (open ? ' sel' : ''), 'data-id': f.id, 'aria-labelledby': 'mct-' + f.id,
      onclick: (e) => { if (e.target.closest('button, input, a, [role="button"]')) return; e.stopPropagation(); if (S.sel !== f.id) markSel(f.id); reveal({ id: f.id, what: 'chg' }); },
      onfocusin: () => { if (S.sel !== f.id) markSel(f.id); } });
    const more = h('div', { class: 'mc-more', id: mid, hidden: !open },
      h('div', { class: 'mc-tags' }, h('span', { class: 'tag sev-' + f.sev }, t('sev.' + f.sev)), f.cmp ? h('span', { class: 'tag cmp' }, h('span', { class: 'swatch acc-cmp', 'aria-hidden': 'true' }), t('src.compare')) : null),
      h('p', { class: 'mc-msg' }, msgOf(f)));
    if (!inline && f.para != null) { const q = quoteNode(f, doc, 30); if (q) app(more, q); }
    app(more, rwNote(f));
    if (f.hint) app(more, h('blockquote', { class: 'quote', lang: doc.lang }, h('span', { class: 'lbl' }, t('fd.suggest')), f.hint));
    if (f.bt) app(more, h('blockquote', { class: 'quote ref', lang: f.btLang || null }, h('span', { class: 'lbl' }, t('bt.col.plain')), f.bt));
    const sec = findActions(f, card, 'm-', 'edit').concat(rwActs(f, doc, 'm-'));
    if (sec.length) app(more, h('div', { class: 'find-actions mc-sec' }, sec));
    app(more, faNoteField(f, 'm-'));
    app(card,
      h('div', { class: 'mc-top' }, h('span', { class: 'sev-ico', 'aria-hidden': 'true' }, icon(SEV_ICON[f.sev], 'sm')),
        h('button', { type: 'button', class: 'mc-title', id: 'mct-' + f.id, 'data-fid': 'sel-' + f.id, 'aria-expanded': String(open), 'aria-controls': mid,
          // Zustand vor dem Mausdruck merken: der Fokus beim Drücken klappt die Karte schon auf (focusin), der Klick soll sie dann nicht gleich wieder zuklappen
          onpointerdown: (e) => { e.currentTarget.dataset.was = String(S.sel === f.id); },
          onclick: (e) => { e.stopPropagation(); const b = e.currentTarget, was = b.dataset.was ? b.dataset.was === 'true' : S.sel === f.id; delete b.dataset.was;
            if (was) markSel(null); else { markSel(f.id); reveal({ id: f.id, what: 'chg', near: true }); } } }, t('c.' + f.crit + '.t')),
        rcTag(f),
        // KI: Befund von Claude oder Vorschlag von Claude zu einem Befund der Regeln
        f.source === 'ai' || (f.fix && f.fixAi) ? h('span', { class: 'tag ai' }, h('span', { class: 'swatch acc-ai', 'aria-hidden': 'true' }), t('src.ai')) : null,
        h('span', { class: 'tag id' }, f.crit)),
      h('div', { class: 'find-actions mc-acts' }, findActions(f, card, 'm-', 'main'), stTag(f)),
      more);
    return card;
  }
  /** Legende, wenn Vorschläge des Dokuments unsichtbare Zeichen enthalten (⍽, ␣). */
  function usesVis(doc, all) { return all.some(f => f.fix && f.para != null && doc.paras[f.para] && (hasVis(f.fix.repl) || hasVis(doc.paras[f.para].text.slice(f.fix.start, f.fix.end)))); }
  const visLegend = () => h('p', { class: 'help dv-help' }, icon('info', 'sm'), h('span', null, t('leg.vis')));
  /** Eine Zeile der Dokumentansicht: Absatz und Kartenstapel. */
  function buildRow(doc, i, fs, canCopy) {
    const p = doc.paras[i];
    fs = fs.slice().sort((a, b) => posOf(a) - posOf(b) || SEV_ORDER[a.sev] - SEV_ORDER[b.sev]);
    const inl = new Set();
    const kind = p.kind === 'h' ? 'k-h l' + Math.min(Math.max(p.level || 1, 1), 4) : 'k-' + p.kind;
    const pin = S.pin && S.pin.para === i;
    const text = h('div', { class: 'dv-p ' + kind, lang: doc.lang, 'data-p': i, tabindex: pin ? '-1' : null, 'data-fid': pin ? 'pin-p' : null, style: p.kind === 'li' && p.level ? { '--lvl': Math.min(p.level, 4) } : null }, inlineNodes(doc, p.text, fs, inl));
    const cards = [canCopy.has(i) ? btn(t('dv.copy'), { kind: 'outlined sm', icon: 'content_copy', fid: 'cpp-' + i, tip: t('tip.copyPara'), onclick: () => copyPara(doc, i) }) : null, fs.map(f => marginCard(f, doc, inl.has(f.id)))];
    const margin = h('div', { class: 'dv-margin' }, canCopy.has(i) || fs.length ? h('div', { class: 'dv-stack' }, cards) : null);
    return h('div', { class: 'dv-row' + (fs.some(f => f.id === S.sel) ? ' sel' : '') + (pin ? ' pin' : ''), 'data-row': i }, text, margin);
  }
  function viewDocument(doc, shown, all) {
    const wrap = h('div', { class: 'dv' }, h('p', { class: 'help dv-help' }, icon('info', 'sm'), h('span', null, t('dv.help') + (usesVis(doc, all) ? ' ' + t('leg.vis') : ''))));
    // Übersicht am Rand (fest positioniert): früh in der Tabulatorfolge, vor den Befunden
    app(wrap, railEl(doc));
    // Folienbefunde ohne Absatz stehen am Rand der Foliengrenze, alle übrigen ohne Absatz unter «Ganzes Dokument»
    const bySlide = new Map();
    if (doc.format === 'pptx') for (const f of shown) if ((f.para == null || !doc.paras[f.para]) && f.slide && doc.paras.some(p => p.loc.slide === f.slide)) { let l = bySlide.get(f.slide); if (!l) bySlide.set(f.slide, l = []); l.push(f); }
    const onSlide = new Set(Array.from(bySlide.values()).flat());
    const general = shown.filter(f => (f.para == null || !doc.paras[f.para]) && !onSlide.has(f)).sort((a, b) => SEV_ORDER[a.sev] - SEV_ORDER[b.sev]);
    if (general.length) app(wrap, h('section', { class: 'dv-general', 'aria-labelledby': 'dvGen' }, h('h2', { id: 'dvGen' }, t('fd.doc'), h('span', { class: 'n' }, num(general.length))), h('div', { class: 'dv-gen-list' }, general.map(f => marginCard(f, doc, false)))));
    const byPara = new Map();
    for (const f of shown) if (f.para != null && doc.paras[f.para]) { let l = byPara.get(f.para); if (!l) byPara.set(f.para, l = []); l.push(f); }
    const canCopy = doc.format !== 'docx' ? new Set(accParas(all)) : new Set();
    const rows = h('div', { class: 'dv-rows' });
    const n = Math.min(doc.paras.length, S.paraLimit);
    const sep = (label, fs) => h('div', { class: 'dv-row dv-row-sep' + (fs && fs.some(f => f.id === S.sel) ? ' sel' : '') }, h('div', { class: 'dv-sep' }, h('span', null, label)), h('div', { class: 'dv-margin' }, fs && fs.length ? h('div', { class: 'dv-stack' }, fs.map(f => marginCard(f, doc, false))) : null));
    let lastLoc = null, fnSep = null;
    for (let i = 0; i < n; i++) {
      const p = doc.paras[i];
      const loc = doc.format === 'pdf' ? p.loc.page : doc.format === 'pptx' ? p.loc.slide : null;
      if (loc != null && loc !== lastLoc) { app(rows, sep(t(doc.format === 'pdf' ? 'loc.page' : 'loc.slide', { n: loc }), bySlide.get(loc))); lastLoc = loc; }
      const sepKey = p.kind === 'fn' ? (p.loc.end ? 'dv.en' : 'dv.fn') : null;
      if (sepKey && sepKey !== fnSep) { app(rows, sep(t(sepKey))); fnSep = sepKey; }
      app(rows, buildRow(doc, i, byPara.get(i) || [], canCopy));
    }
    // Verbindungslinie zwischen gewählter Randkarte und Textstelle (Überlagerung ohne Zeigerereignisse)
    app(rows, h('div', { class: 'dv-link', id: 'dvLink', 'aria-hidden': 'true', hidden: true }, h('span', { class: 'l1' }), h('span', { class: 'l2' }), h('span', { class: 'l3' })));
    app(wrap, rows);
    if (doc.paras.length > n) app(wrap, h('div', null, btn(t('dv.more', { n: num(doc.paras.length - n) }), { kind: 'tonal', icon: 'south', fid: 'more-p', onclick: () => { S.paraLimit += 300; render(); } })));
    return wrap;
  }
  function viewList(doc, shown, all, page) {
    if (usesVis(doc, all)) app(page, visLegend());
    if (!shown.length) app(page, emptyState('verified', t('chk.none.t'), all.length ? t('chk.none.d') : t('verdict.pass.d')));
    let i = 0;
    for (const k of R.CATS) {
      const group = shown.filter(f => f.cat === k).sort((a, b) => SEV_ORDER[a.sev] - SEV_ORDER[b.sev] || (a.para == null ? -1 : a.para) - (b.para == null ? -1 : b.para) || (a.start || 0) - (b.start || 0));
      if (!group.length) continue;
      app(page, h('h2', { class: 'group-head' }, h('span', { class: 'ico', 'aria-hidden': 'true' }, icon(CAT_ICON[k], 'sm')), t('cat.' + k), h('span', { class: 'n' }, num(group.length))));
      const room = Math.max(0, S.limit - i);
      app(page, h('div', { class: 'finds' }, group.slice(0, room).map(f => findCard(f, doc, i++))));
      if (group.length > room) { i += group.length - room; }
    }
    if (shown.length > S.limit) app(page, h('div', null, btn(t('more.findings', { n: num(shown.length - S.limit) }), { kind: 'tonal', icon: 'south', fid: 'more-f', onclick: () => { S.limit += 300; render(); } })));
  }
  function reviewBar(doc, all) {
    const F = S.filter, filt = filtered();
    // Mit Filter beziehen sich Zähler und Sammelentscheide auf die gezeigten Vorschläge
    const pool = filt ? all.filter(inFilter) : all;
    const sugg = pool.filter(f => f.fix), nOpen = sugg.filter(f => stOf(f) === 'open').length, nAi = sugg.filter(f => stOf(f) === 'open' && aiFix(f)).length;
    const bulkTip = (filt ? t('tip.bulk.shown') : t('tip.bulk')) + (nAi ? ' ' + tn('tip.bulk.ai', nAi) : '');
    const chip = (label, pressed, onclick, fid, extra, cls, tip) => h('button', { type: 'button', class: 'chip ' + (cls || ''), 'aria-pressed': String(pressed), 'data-fid': fid, 'data-tip': tip, onclick }, extra || null, label);
    const liveAll = live(all), c = liveCounts(all);
    const cats = R.CATS.filter(k => liveAll.some(f => f.cat === k) || F.cat === k);
    const catSel = h('div', { class: 'tb-field' }, h('label', { for: 'catFilter' }, t('chk.f.cat')),
      h('select', { id: 'catFilter', 'data-fid': 'catFilter', 'data-tip': t('tip.cat'), onchange: (e) => { F.cat = e.target.value || null; render(); } },
        h('option', { value: '', selected: !F.cat }, t('chk.f.all')), cats.map(k => h('option', { value: k, selected: F.cat === k }, t('cat.' + k)))));
    const setView = (v) => { S.view = v; S.tb = null; S.pin = null; render(); };
    const seg = h('div', { class: 'seg view-seg', role: 'group', 'aria-label': t('chk.view') },
      h('button', { type: 'button', 'aria-pressed': String(S.view === 'doc'), 'data-fid': 'view-doc', 'data-tip': t('tip.viewDoc'), onclick: () => setView('doc') }, icon('article', 'sm'), t('chk.view.doc')),
      h('button', { type: 'button', 'aria-pressed': String(S.view === 'list'), 'data-fid': 'view-list', 'data-tip': t('tip.viewList'), onclick: () => setView('list') }, icon('checklist', 'sm'), t('chk.view.list')),
      // Pflichtenmatrix: dritte Ansicht der Prüfung; in der Offline-Ausgabe gibt es sie nicht
      DP.offline ? null : h('button', { type: 'button', 'aria-pressed': String(S.view === 'duty'), 'data-fid': 'view-duty', 'data-tip': t('tip.viewDuty'), onclick: () => setView('duty') }, icon('table', 'sm'), t('chk.view.duty')));
    if (S.view === 'duty') return h('section', { class: 'toolbar review-bar', id: 'rvBar', 'aria-label': t('rv.label') }, h('div', { class: 'rv-row' }, seg,
      h('span', { class: 'rv-count', id: 'rvCount', tabindex: '-1' }, dutyCount(doc)),
      h('div', { class: 'rv-acts' }, btn(t('rv.export'), { kind: 'outlined sm', icon: 'download', fid: 'rv-export', onclick: () => go('export') }))));
    const row1 = h('div', { class: 'rv-row' }, seg,
      // tabindex −1: stabiles Fokusziel, wenn die bearbeitete Stelle nach einem Entscheid verschwindet
      h('span', { class: 'rv-count', id: 'rvCount', tabindex: '-1' }, sugg.length ? (filt ? tn('rv.count.f', sugg.length, { a: num(nOpen) }) : tn('rv.count', sugg.length, { a: num(nOpen) })) : filt ? t('rv.none.f') : t('rv.none')),
      sugg.length ? h('div', { class: 'rv-step' },
        btn(t('rv.prev'), { kind: 'text sm', icon: 'arrow_back', fid: 'rv-prev', tip: t('tip.prev'), onclick: () => step(doc, -1) }),
        btn(t('rv.next'), { kind: 'text sm', icon: 'arrow_forward', fid: 'rv-next', tip: t('tip.next'), onclick: () => step(doc, 1) })) : null,
      h('div', { class: 'rv-acts' },
        sugg.length ? btn(filt ? t('chk.bulk.shown') : t('chk.bulk.all'), { kind: 'text sm', icon: 'done_all', fid: 'bulk-all', tip: bulkTip, onclick: () => bulk(doc, 'accepted') }) : null,
        sugg.length ? btn(filt ? t('chk.bulk.shown.none') : t('chk.bulk.none'), { kind: 'text sm', icon: 'remove_done', fid: 'bulk-none', tip: bulkTip, onclick: () => bulk(doc, 'rejected') }) : null,
        btn(t('rv.export'), { kind: 'outlined sm', icon: 'download', fid: 'rv-export', onclick: () => go('export') }),
        iconBtn('keyboard', t('kb.btn'), () => kbDialog(), { fid: 'kb-help', kind: 'flat', tip: t('tip.kb') })));
    const row2 = h('div', { class: 'rv-row' },
      h('div', { class: 'chips', role: 'group', 'aria-label': t('chk.filter') },
        chip(t('chk.f.all'), !F.sev && !F.cat && !(F.rc && RC), () => { F.sev = null; F.cat = null; F.rc = null; render(); }, 'f-all', h('span', { class: 'n' }, num(liveAll.length))),
        ['error', 'warn', 'info'].map(s => chip(t('sev.' + s + '.n'), F.sev === s, () => { F.sev = F.sev === s ? null : s; render(); }, 'f-' + s, h('span', { class: 'n' }, num(c[s])), 'sev-' + s)),
        chip(t('chk.f.hidden'), F.hidden, () => { F.hidden = !F.hidden; render(); }, 'f-hidden', icon(F.hidden ? 'visibility' : 'visibility_off', 'sm'), null, t('tip.hidden'))),
      // Nachprüfung: nur neue bzw. nur gebliebene Befunde
      RC ? h('div', { class: 'chips', role: 'group', 'aria-label': t('rc.f') }, [['new', RC.fresh], ['stay', RC.stay]].map(([k, set]) =>
        chip(t('rc.f.' + k), F.rc === k, () => { F.rc = F.rc === k ? null : k; render(); }, 'f-rc-' + k, h('span', { class: 'n' }, num(liveAll.filter(f => set.has(f.id)).length)), null, t('tip.rc.' + k)))) : null,
      cats.length > 1 || F.cat ? catSel : null);
    return h('section', { class: 'toolbar review-bar', id: 'rvBar', 'aria-label': t('rv.label') }, row1, row2);
  }
  /** Ergebnis: Ring, Urteil und Kennzahlen links, erfüllte Kriterien kompakt rechts (zuklappbar). Angenommene Vorschläge gelten als erledigt. */
  function summaryCard(doc) {
    const all = findingsOf(doc), c = countsOf(all), v = verdictOf(c), m = metOf(doc), nAcc = nAccepted(all);
    // Hochzählen einmal je Prüfergebnis (S.res[doc.id] entsteht neu bei einem neuen Dokument und bei einer neuen Fassung)
    const r = S.res[doc.id], play = !!r && !ringSeen.has(r) && S.route === 'check' && motionOk();
    if (r) ringSeen.add(r);
    const main = h('div', { class: 'sum-main' }, ring(m.pct, v, play),
      h('div', { class: 'sum-text' }, h('h2', null, t('verdict.' + v)), h('p', { class: 'sub' }, t('verdict.' + v + '.d')),
        nAcc ? h('p', { class: 'sum-acc' }, icon('check', 'sm'), h('span', null, t('chk.withacc'))) : null,
        h('p', { class: 'help met' }, t('chk.met', { a: m.met.length, b: m.checked.size })),
        h('div', { class: 'stats' }, ['error', 'warn', 'info'].map(s => h('div', { class: 'stat ' + s }, h('b', countProps(c[s], play), num(c[s])), t('sev.' + s + '.n'))),
          h('div', { class: 'stat acc' + (nAcc ? '' : ' zero') }, h('b', countProps(nAcc, play), num(nAcc)), t('chk.st.acc')))));
    let metBox = null;
    if (m.met.length) {
      const LIM = 12, list = R.CATALOG.filter(x => m.met.includes(x.id)), cut = !S.metAll && list.length > LIM + 2;
      const items = (cut ? list.slice(0, LIM) : list).map(x => h('li', null, icon('check', 'sm c-ok'), h('span', { class: 'tag id' }, x.id), h('span', null, t('c.' + x.id + '.t'))));
      metBox = h('details', { class: 'met-box', id: 'metList', open: S.metOpen, ontoggle: (e) => { if (e.target === e.currentTarget) { S.metOpen = e.target.open; updateClear(); } } },
        h('summary', { 'data-fid': 'd-met' }, icon('check_circle_fill', 'sm c-ok'), h('span', null, t('chk.passed', { n: m.met.length })), icon('expand_more', 'chev')),
        h('ul', { id: 'metUl' }, items),
        list.length > LIM + 2 ? h('button', { type: 'button', class: 'btn text sm met-more', 'data-fid': 'met-all', 'aria-expanded': String(!cut), 'aria-controls': 'metUl',
          onclick: () => { S.metAll = !S.metAll; S.focus = ['met-all']; update([]); } }, cut ? t('chk.met.all', { n: num(list.length) }) : t('chk.met.less')) : null);
    }
    const card = h('section', { class: 'card summary' + (metBox ? ' has-met' : ''), id: 'sumCard', 'aria-label': doc.name }, main, metBox);
    if (play) countDone(card);
    return card;
  }
  /** Band der Nachprüfung: Zahlen erledigt, geblieben, neu; darunter die erledigten Befunde der vorherigen Fassung (zuklappbar). */
  function rcBand(doc, rc) {
    const v = S.versions[doc.id], old = { paras: v.paras, format: v.format };
    const list = rc.resolved.slice().sort((a, b) => (a.para == null ? -1 : a.para) - (b.para == null ? -1 : b.para) || (a.start || 0) - (b.start || 0));
    const LIM = 8, cut = !S.rcAll && list.length > LIM + 2;
    const RCK = { done: (n) => tn('rc.done', n), stay: (n) => tn('rc.stay', n), new: (n) => tn('rc.new', n) };
    const cnt = (k, n) => h('span', { class: 'rc-n rc-' + k }, h('b', null, num(n)), ' ' + RCK[k](n));
    const items = (cut ? list.slice(0, LIM) : list).map(o => h('li', null, icon('check', 'sm c-ok'), h('span', { class: 'tag id' }, o.crit),
      h('span', { class: 'rc-what' }, h('span', { class: 'rc-t' }, t('c.' + o.crit + '.t')), o.quote ? h('span', { class: 'rc-q', lang: v.lang }, '«' + clip(o.quote, 90) + '»') : null, h('small', null, locOf(o, old)))));
    return h('section', { class: 'card rc-band', id: 'rcBand', 'aria-labelledby': 'rcT' },
      h('h2', { class: 'rc-head', id: 'rcT' }, icon('history', 'sm'), h('span', null, t('rc.h', { name: v.name }))),
      h('p', { class: 'rc-counts' }, cnt('done', rc.resolved.length), cnt('stay', rc.stay.size), cnt('new', rc.fresh.size)),
      h('p', { class: 'help' }, t('rc.d'), rc.skipped.length ? ' ' + tn('rc.skip', rc.skipped.length) : ''),
      list.length ? h('details', { class: 'met-box rc-box', id: 'rcList', open: S.rcOpen, ontoggle: (e) => { if (e.target === e.currentTarget) { S.rcOpen = e.target.open; updateClear(); } } },
        h('summary', { 'data-fid': 'd-rc' }, icon('check_circle_fill', 'sm c-ok'), h('span', null, t('rc.list', { n: num(list.length) })), icon('expand_more', 'chev')),
        h('ul', { id: 'rcUl' }, items),
        list.length > LIM + 2 ? h('button', { type: 'button', class: 'btn text sm met-more', 'data-fid': 'rc-all', 'aria-expanded': String(!cut), 'aria-controls': 'rcUl',
          onclick: () => { S.rcAll = !S.rcAll; S.focus = ['rc-all']; render(); } }, cut ? t('chk.met.all', { n: num(list.length) }) : t('chk.met.less')) : null)
        : h('p', { class: 'help' }, t('rc.list.none')));
  }
  function viewCheck() {
    const page = h('div', { class: 'page page-check' });
    const doc = docById(S.cur);
    // «Neue Fassung laden» rechts neben dem Titel: braucht keine eigene Zeile über dem Text
    app(page, h('header', { class: 'page-head' }, h('div', { class: 'ph-row' }, h('h1', null, t('chk.h')),
      doc ? btn(t('ver.load'), { kind: 'text sm', icon: 'file_diff', fid: 'chk-ver', tip: t('tip.verLoad'), onclick: () => pickVersion(doc, 'chk-ver') }) : null)), loadErrNote());
    if (!doc) { app(page, emptyState('fact_check', t('chk.empty.t'), t('chk.empty.d'), btn(t('chk.empty.b'), { icon: 'upload_file', onclick: () => go('docs') }))); return page; }
    const tabs = docTabs(t('chk.doc')); if (tabs) app(page, tabs);
    RC = recheckOf(doc);
    const all = findingsOf(doc), m = metOf(doc), r = S.res[doc.id];
    // Erfüllte Kriterien zuerst, in der Ergebniskarte: offen, kompakt, zuklappbar; bei einer neuen Fassung danach die erledigten Befunde
    app(page, summaryCard(doc));
    if (RC) app(page, rcBand(doc, RC));
    if (doc.meta.classification) app(page, h('div', { class: 'notice' }, icon('gpp_maybe'), h('span', null, t('f.F06', { label: doc.meta.classification.label }))));
    if (doc.meta.notes) app(page, h('div', { class: 'notice', 'data-fid': 'notes-hint' }, icon('info'), h('span', null, tn('chk.notes', doc.meta.notes))));
    const chp = changedParams(true);
    if (chp.length) {
      const crits = Array.from(new Set(chp.map(p => p.crit)));
      app(page, h('div', { class: 'par-hint' }, icon('tune', 'sm'), h('p', null, t('chk.params', { list: crits.map(id => id + ' ' + t('c.' + id + '.t')).join(', ') }), ' ',
        h('button', { type: 'button', class: 'linkish', 'data-fid': 'par-hint', onclick: () => { for (const id of crits) S.critOpen.add(R.BY_ID[id].cat); go('criteria'); } }, t('chk.params.go')))));
    }
    const li = (id, note, ic, cls) => h('li', null, icon(ic, 'sm ' + cls), h('span', null, h('span', { class: 'tag id' }, id), ' ' + t('c.' + id + '.t'), note ? h('small', null, note) : null));
    const qOn = R.CATALOG.filter(x => x.cat === 'quality' && !x.duty && !S.settings.off.has(x.id) && (x.id !== 'Q07' || S.settings.custom.trim()));
    app(page, aiCard({ id: 'aiDoc', compact: true, title: t('chk.ai.t'), desc: t('chk.ai.d'), state: r.aiState, prog: r.aiProg || [1, 1], runKey: 'chk.ai.run', err: r.aiErr, pause: true,
      extra: r.aiPlan && r.aiPlan.cut && r.aiState !== 'running' ? [h('p', { class: 'help', 'data-fid': 'aiDoc-cut' }, t('chk.ai.cut', { n: num(r.aiPlan.sent), m: num(r.aiPlan.total) }))] : null, start: t('chk.ai.start'), again: t('chk.ai.again'), allOff: !qOn.length, tip: t('tip.aiDoc'), run: () => startAi(doc), stop: () => r.ctl && r.ctl.abort() }));
    app(page, reviewBar(doc, all));
    const shown = shownOf(all);
    if (S.view === 'doc') app(page, viewDocument(doc, shown, all)); else if (S.view === 'duty' && !DP.offline) viewDuty(doc, page); else viewList(doc, shown, all, page);
    // X17 ist keine Prüfung, sondern ein von Hand festgehaltener Befund; in der Offline-Ausgabe entfallen die Lücken der Pflichtenmatrix
    const notRun = R.CATALOG.filter(x => !m.checked.has(x.id) && !x.manual && !(DP.offline && x.duty) && R.applies(x, doc) && !(x.custom && x.id === 'T09' && !S.settings.terms.length) && !(x.id === 'Q07' && !S.settings.custom.trim()));
    if (notRun.length) app(page, h('details', { class: 'more' }, h('summary', { 'data-fid': 'd-not' }, icon('info'), t('chk.notrun', { n: notRun.length }), icon('expand_more', 'chev')), h('ul', null, notRun.map(x => li(x.id, S.settings.off.has(x.id) ? t('chk.notrun.off') : x.duty ? t(x.cmp ? 'chk.notrun.dutycmp' : 'chk.notrun.duty') : x.cmp && !Object.values(S.cmp).some(cm => cm.tgt === doc.id) ? t('chk.notrun.cmp') : x.ai ? t('chk.notrun.ai') : t('chk.notrun.cmp'), 'info', '')))));
    return page;
  }

