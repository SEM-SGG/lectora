  /* ---------- Rückmeldung zu den Regeln: Fehlalarme dieser Sitzung ---------- */
  /** Alle als Fehlalarm markierten Befunde: in den geladenen Fassungen und, falls erledigt, in der vorherigen Fassung. */
  function faList() {
    const out = [];
    for (const d of S.docs) {
      for (const f of findingsOf(d)) if (f.fa && f.dismissed) out.push({ f, doc: d });
      const v = S.versions[d.id], rc = v && recheckOf(d);
      if (rc) for (const o of rc.resolved.concat(rc.skipped)) if (o.fa) out.push({ f: o, doc: d, old: v });
    }
    return out;
  }
  /** Satz um die markierte Stelle (für die Rückmeldung mit Textstellen). */
  function sentenceOf(text, start) {
    if (start == null) return '';
    const s = L.sentences(text).find(x => start >= x.start && start < x.end);
    return s ? clip(s.text, 600) : clip(text, 600);
  }
  function feedbackEntries(withQuotes) {
    return faList().map(({ f, doc, old }) => {
      const e = { crit: f.crit, key: f.key || null, source: f.source === 'ai' ? 'ai' : f.cmp ? 'compare' : 'rule', sev: f.sev, lang: doc.lang, type: doc.type, format: doc.format,
        params: f.faParams || R.paramValues(f.crit, S.settings) };
      if (f.cmp) { const rd = docById(f.refDoc); if (rd) e.refLang = rd.lang; }
      if (old) e.version = 'previous';
      if ((f.faNote || '').trim()) e.note = f.faNote.trim().slice(0, 140);
      if (withQuotes) {
        const paras = old ? old.paras : doc.paras, p = f.para != null ? paras[f.para] : null;
        e.quote = clip(f.quote || '', 300); e.sentence = p ? sentenceOf(p.text, f.start) : ''; e.file = old ? old.name : doc.name;
      }
      return e;
    });
  }
  async function saveFeedback() {
    const obj = PF.feedback(feedbackEntries(S.fbQuotes), S.fbQuotes);
    await saveJson(obj, 'Lectora-Rueckmeldung_' + obj.created + '.json', 'fb-save');
  }
  function feedbackCard() {
    const n = faList().length; if (!n) return null;
    return h('section', { class: 'card exp-card fb-card', 'aria-labelledby': 'expFb' },
      h('h2', { id: 'expFb' }, h('span', { class: 'ico', 'aria-hidden': 'true' }, icon('flag')), t('fb.t')),
      h('p', null, t('fb.d')),
      h('div', { class: 'chips' }, h('span', { class: 'tag st-fa' }, icon('flag', 'sm'), tn('fb.n', n))),
      h('label', { class: 'check', for: 'fbQuotes' }, h('input', { type: 'checkbox', id: 'fbQuotes', 'data-fid': 'fbQuotes', checked: S.fbQuotes, onchange: (e) => { S.fbQuotes = e.target.checked; updateClear(); } }), h('span', null, t('fb.quotes'))),
      S.dlAvail === false ? h('p', { class: 'help' }, t('fb.na')) : null,
      h('div', null, btn(t('fb.btn'), { kind: 'outlined', icon: 'download', fid: 'fb-save', tip: t('tip.fb'), onclick: saveFeedback })));
  }
  function viewExport() {
    const page = h('div', { class: 'page' });
    app(page, h('header', { class: 'page-head' }, h('h1', null, t('exp.h')), h('p', { class: 'lead' }, t('exp.lead'))));
    const doc = docById(S.cur);
    if (!doc) { app(page, emptyState('download', t('exp.empty.t'), t('exp.empty.d'), btn(t('chk.empty.b'), { icon: 'upload_file', onclick: () => go('docs') }))); return page; }
    const tabs = docTabs(t('chk.doc')); if (tabs) app(page, tabs);
    const plan = exportPlan(doc);
    app(page, h('section', { class: 'card tight', 'aria-label': t('exp.lang') }, h('div', { class: 'field', style: { 'max-width': '420px' } }, h('label', { for: 'expLang' }, t('exp.lang')),
      h('select', { id: 'expLang', 'data-fid': 'expLang', 'aria-describedby': 'expLangHelp', 'data-tip': t('tip.expLang'), onchange: (e) => { S.expLang[doc.id] = e.target.value; updateClear(); } }, ['de', 'fr', 'it'].map(l => h('option', { value: l, selected: l === expLangOf(doc) }, cap(t('lang.' + l))))),
      h('p', { class: 'help', id: 'expLangHelp' }, t('exp.lang.d')))));
    const grid = h('div', { class: 'exp-grid' });
    const sugg = findingsOf(doc).filter(f => f.fix), nSt = { accepted: 0, open: 0, rejected: 0 };
    for (const f of sugg) nSt[stOf(f)]++;
    const stTags = h('div', { class: 'exp-st' }, h('span', { class: 'help' }, t('exp.st')),
      h('span', { class: 'tag' }, tn('exp.st.acc', nSt.accepted)), h('span', { class: 'tag' }, tn('exp.st.open', nSt.open)), h('span', { class: 'tag' }, tn('exp.st.rej', nSt.rejected)));
    const accHint = !nSt.accepted && nSt.open ? h('div', { class: 'notice plain exp-acc' }, icon('info'), h('div', { class: 'grow' }, h('p', null, t('exp.none') + ' ' + tn('exp.open.hint', nSt.open)),
      btn(t('chk.bulk.all'), { kind: 'outlined sm', icon: 'done_all', fid: 'exp-accall', tip: t('tip.bulk') + (sugg.some(f => stOf(f) === 'open' && aiFix(f)) ? ' ' + tn('tip.bulk.ai', sugg.filter(f => stOf(f) === 'open' && aiFix(f)).length) : ''), onclick: () => bulk(doc, 'accepted', { all: true, focus: doc.format === 'docx' ? 'dl-word' : 'dl-annot' }) }))) : null;
    let word;
    if (doc.format === 'docx') {
      const none = !plan.changes.length && !plan.comments.length, off = none || S.dlAvail === false;
      word = h('section', { class: 'card exp-card fmt-docx', 'aria-labelledby': 'expW' }, h('h2', { id: 'expW' }, h('span', { class: 'ico', 'aria-hidden': 'true' }, icon('edit_document')), h('span', { class: 'swatch', 'aria-hidden': 'true' }), t('exp.word.t')),
        h('p', null, t('exp.word.d')), stTags, accHint,
        h('div', { class: 'chips' }, h('span', { class: 'tag' }, tn('exp.changes', plan.changes.length)), h('span', { class: 'tag' }, tn('exp.comments', plan.comments.length))),
        h('div', { class: 'field' }, h('label', { for: 'author' }, t('exp.author')), h('input', { type: 'text', id: 'author', value: S.author, maxlength: 60, autocomplete: 'off', oninput: (e) => { S.author = e.target.value; updateClear(); } })),
        h('label', { class: 'check', for: 'optC' }, h('input', { type: 'checkbox', id: 'optC', 'data-fid': 'optC', 'data-tip': t('tip.optC'), checked: S.expComments, onchange: (e) => { S.expComments = e.target.checked; render(); } }), h('span', null, t('exp.opt.comments'))),
        h('div', { class: 'exp-vars' },
          h('div', { class: 'exp-var' }, h('h3', null, t('exp.v.tracked.t')), h('p', null, t('exp.v.tracked.d')), h('div', null, btn(t('exp.word.btn'), { icon: 'download', fid: 'dl-word', tip: t('tip.dlWord'), disabled: off, onclick: () => exportWord(doc, 'tracked') }))),
          h('div', { class: 'exp-var' }, h('h3', null, t('exp.v.clean.t')), h('p', null, t('exp.v.clean.d')), h('div', null, btn(t('exp.clean.btn'), { kind: 'tonal', icon: 'download', fid: 'dl-clean', tip: t('tip.dlClean'), disabled: off, onclick: () => exportWord(doc, 'clean') })))),
        h('p', { class: 'help' }, t('exp.v.rest')));
    } else {
      // PDF und PowerPoint: Kopie mit einem Kommentar je Befund (Hauptaktion), dazu die korrigierten Textstellen zum Kopieren
      const nP = accParas(findingsOf(doc)).length, nA = annotPlan(doc).length, err = doc.annErr;
      word = h('section', { class: 'card exp-card fmt-' + doc.format, 'aria-labelledby': 'expF' }, h('h2', { id: 'expF' }, h('span', { class: 'ico', 'aria-hidden': 'true' }, icon('rate_review')), h('span', { class: 'swatch', 'aria-hidden': 'true' }), t('exp.ann.t.' + doc.format)),
        h('p', null, t('exp.ann.d.' + doc.format)), stTags, accHint,
        h('div', { class: 'chips' }, h('span', { class: 'tag', 'data-fid': 'ann-n' }, tn('exp.comments', nA))),
        err ? h('div', { class: 'notice err', role: 'alert', 'data-fid': 'ann-err' }, icon('error_fill'), h('span', null, t('exp.ann.err.' + err))) : null,
        h('div', { class: 'field' }, h('label', { for: 'author' }, t('exp.author.ann')), h('input', { type: 'text', id: 'author', value: S.author, maxlength: 60, autocomplete: 'off', oninput: (e) => { S.author = e.target.value; updateClear(); } })),
        h('label', { class: 'check', for: 'optC' }, h('input', { type: 'checkbox', id: 'optC', 'data-fid': 'optC', 'data-tip': t('tip.optC.ann'), checked: S.expComments, onchange: (e) => { S.expComments = e.target.checked; render(); } }), h('span', null, t('exp.opt.comments'))),
        h('div', null, btn(t('exp.ann.btn'), { icon: 'download', fid: 'dl-annot', tip: t('tip.dlAnn'), disabled: !nA || !!err || S.dlAvail === false, onclick: () => exportAnnot(doc) })),
        h('p', { class: 'help' }, t('exp.ann.rest')),
        h('div', { class: 'exp-fix' }, h('h3', null, t('exp.fix.t')), h('p', null, t('exp.fix.d')),
          h('div', { class: 'row' }, h('span', { class: 'tag' }, tn('exp.fix.n', nP)), btn(t('exp.fix.btn'), { kind: 'outlined', icon: 'content_copy', fid: 'cp-fixed', tip: t('tip.cpFixed'), disabled: !nP, onclick: () => copyFixed(doc) }))));
    }
    const rep = h('section', { class: 'card exp-card', 'aria-labelledby': 'expR' }, h('h2', { id: 'expR' }, h('span', { class: 'ico', 'aria-hidden': 'true' }, icon('summarize')), t('exp.rep.t')), h('p', null, t('exp.rep.d')),
      h('div', { class: 'row between' }, verdictChip(verdictOf(countsOf(plan.all))), countsNode(countsOf(plan.all))),
      S.dlAvail === false ? h('div', { class: 'notice plain' }, icon('info'), h('span', null, t('exp.na'))) : null,
      h('div', { class: 'row' }, btn(t('exp.rep.btn'), { kind: 'tonal', icon: 'download', fid: 'dl-rep', tip: t('tip.dlRep'), disabled: S.dlAvail === false, onclick: () => exportReport(doc) }), btn(t('exp.rep.copy'), { kind: 'outlined', icon: 'content_copy', fid: 'cp-rep', tip: t('tip.cpRep'), onclick: () => copyReport(doc) })));
    app(grid, word, rep); app(page, grid, feedbackCard());
    if (doc.format === 'docx' && plan.changes.length) {
      app(page, h('h2', { class: 'sec' }, t('exp.preview') + ' (' + num(plan.changes.length) + ')'));
      app(page, h('div', { class: 'diff-list' }, plan.changes.slice().sort((a, b) => a.para - b.para || a.start - b.start).slice(0, 200).map(f => { const q = quoteNode(f, doc, 36); q.className = 'diff'; q.prepend(h('span', { class: 'where' }, f.crit + ' · ' + locOf(f, doc))); return q; })));
    }
    return page;
  }

