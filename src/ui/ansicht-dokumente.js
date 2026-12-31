  /* ---------- Ansicht: Dokumente ---------- */
  function docTabs(label) {
    if (S.docs.length < 2) return null;
    return h('div', { class: 'chips tabs', role: 'group', 'aria-label': label }, S.docs.map(d => h('button', { type: 'button', class: 'chip', 'aria-pressed': String(d.id === S.cur), 'data-fid': 'tab-' + d.id, onclick: () => { S.cur = d.id; S.enter = true; render(); } }, h('span', { class: 'swatch fmt-' + d.format, 'aria-hidden': 'true' }), clip(d.name, 34))));
  }
  function verdictChip(v) { return h('span', { class: 'verdict-chip v-' + v }, icon(v === 'pass' ? 'check_circle_fill' : v === 'warn' ? 'warning_fill' : 'error_fill', 'sm'), t('verdict.' + v)); }
  function countsNode(c) {
    return h('span', { class: 'counts' }, ['error', 'warn', 'info'].map(s => h('span', { class: 'c-' + s + (c[s] ? '' : ' zero'), title: t('sev.' + s + '.n') }, icon(SEV_ICON[s], 'sm'), num(c[s]), h('span', { class: 'sr' }, ' ' + t('sev.' + s + '.n')))));
  }
  /** Dateien, die sich nicht laden liessen, mit Grund: bleibt bis zum Schliessen oder bis zum nächsten erfolgreichen Laden (Dokumente
      und Prüfansicht). role=alert nur beim ersten Zeichnen, sonst läse ein Screenreader den Hinweis nach jedem render() nochmals vor. */
  function loadErrNote() {
    const E = S.loadErr, MAX = 5; if (!E) return null;
    const role = E.said ? null : 'alert'; E.said = true;
    const li = (f) => h('li', null, f()), rest = E.list.slice(MAX);
    return h('div', { class: 'notice err load-err', role, 'data-fid': 'load-err' }, icon('error_fill'),
      h('div', { class: 'grow' }, h('p', null, h('b', null, tn('docs.err.t', E.list.length))), h('ul', null, E.list.slice(0, MAX).map(li)),
        rest.length ? h('details', null, h('summary', { 'data-fid': 'd-load-err' }, tn('docs.err.more', rest.length), icon('expand_more', 'sm chev')), h('ul', null, rest.map(li))) : null),
      iconBtn('close', t('upd.close'), () => { S.loadErr = null; S.focus = ['pick', 'chk-ver', '#view']; render(); }, { fid: 'load-err-x' }));
  }
  function viewDocs() {
    const page = h('div', { class: 'page' });
    app(page, h('header', { class: 'page-head hero' }, h('h1', null, t('docs.h')), h('p', { class: 'lead' }, t('docs.lead'))));
    const hasDemo = S.docs.some(d => d.demo);
    const drop = h('section', { class: 'drop' + (S.busy ? ' busy' : ''), id: 'drop', 'aria-labelledby': 'dropT' },
      h('div', { class: 'drop-main' },
        h('span', { class: 'drop-ico', 'aria-hidden': 'true' }, icon('upload_file')),
        h('div', { class: 'grow' },
          h('h2', { id: 'dropT' }, S.busy || t('docs.drop.t')),
          S.busy ? progress(S.busy) : h('p', null, t('docs.drop.d')))),
      h('div', { class: 'drop-bar' },
        h('div', { class: 'drop-pills' },
          hasDemo ? null : btn(t('docs.demo'), { kind: 'pill', icon: 'science', fid: 'demo', disabled: !!S.busy, onclick: loadDemo }),
          hasDemo ? null : h('p', { class: 'note' }, t('docs.demo.note'))),
        btn(t('docs.pick'), { icon: 'upload_file', fid: 'pick', disabled: !!S.busy, onclick: () => $('file').click() })));
    drop.addEventListener('dragover', (e) => { e.preventDefault(); drop.classList.add('over'); });
    drop.addEventListener('dragleave', (e) => { if (!drop.contains(e.relatedTarget)) drop.classList.remove('over'); });
    drop.addEventListener('drop', (e) => { e.preventDefault(); drop.classList.remove('over'); addFiles(e.dataTransfer.files); });
    // GitHub Pages: dauerhaft sichtbar, wofür diese Webseite gedacht ist und wie klassifizierte Dokumente geprüft werden (readFiles)
    if (WEB) app(page, h('div', { class: 'notice web-note', 'data-fid': 'web-classif-note' }, icon('gpp_maybe'),
      h('div', null, h('p', null, t('web.note')),
        h('div', { class: 'web-note-acts' },
          h('a', { class: 'btn text sm', href: DOWNLOAD_URL, target: '_blank', rel: 'noopener noreferrer', 'data-fid': 'web-note-dl', 'data-tip': t('tip.webSave') }, icon('download', 'sm'), t('web.save')),
          h('a', { class: 'btn text sm', href: DOC_URL, target: '_blank', rel: 'noopener noreferrer', 'data-fid': 'web-note-doc', 'data-tip': t('tip.doc') }, icon('menu_book', 'sm'), t('help.doc'))))));
    app(page, drop, loadErrNote());
    if (S.docs.length) {
      const list = h('div', { class: 'docs' });
      S.docs.forEach((d, i) => {
        const c = countsOf(findingsOf(d));
        const sel = (id, label, value, options, onchange) => h('div', { class: 'field' }, h('label', { for: id }, label), h('select', { id, 'data-fid': id, onchange: (e) => onchange(e.target.value) }, options.map(o => h('option', { value: o[0], selected: o[0] === value }, o[1]))));
        const meta = [t('fmt.' + d.format), tn('docs.words', d.meta.words)];
        if (d.meta.slides) meta.push(tn('docs.slides', d.meta.slides)); else if (d.meta.pages) meta.push(tn('docs.pages', d.meta.pages));
        const types = d.format === 'pptx' ? ['praesentation', 'bericht'] : ['weisung', 'konzept', 'aktennotiz', 'bericht'];
        const v = S.versions[d.id];
        app(list, h('article', { class: 'card tight doc fmt-' + d.format, style: { '--i': i }, 'aria-label': d.name },
          h('div', { class: 'doc-head' },
            h('span', { class: 'fmt ' + d.format, 'aria-hidden': 'true' }, icon(FMT_ICON[d.format])),
            h('div', { class: 'grow' }, h('div', { class: 'doc-name' }, d.name), h('div', { class: 'doc-meta' }, h('span', { class: 'swatch', 'aria-hidden': 'true' }), meta.join(' · '))),
            d.demo ? h('span', { class: 'tag demo' }, t('docs.demo.tag')) : null,
            iconBtn('delete', t('docs.remove', { name: d.name }), () => confirmRemove(d), { fid: 'rm-' + d.id })),
          d.meta.classification ? h('div', { class: 'notice' }, icon('gpp_maybe'), h('span', null, t('docs.classif', { label: d.meta.classification.label }))) : null,
          v ? h('p', { class: 'doc-ver' }, icon('history', 'sm'), h('span', null, t('docs.ver', { n: v.n, name: v.name }))) : null,
          h('div', { class: 'fields' },
            sel('lang-' + d.id, t('docs.f.lang'), d.lang, ['de', 'fr', 'it', 'en'].map(l => [l, cap(t('lang.' + l))]), (v) => { d.lang = v; if (S.bt && S.bt.id.split('>').includes(d.id)) dropBt(); rerunAll(); render(); }),
            sel('type-' + d.id, t('docs.f.type'), d.type, types.map(x => [x, t('type.' + x)]), (v) => { d.type = v; rerunAll(); render(); })),
          h('div', { class: 'doc-status' }, verdictChip(verdictOf(c)), countsNode(c)),
          h('div', { class: 'row' }, btn(t('docs.open'), { kind: 'tonal sm', icon: 'arrow_forward', fid: 'open-' + d.id, onclick: () => { S.cur = d.id; go('check'); } }),
            btn(t('ver.load'), { kind: 'text sm', icon: 'file_diff', fid: 'ver-' + d.id, tip: t('tip.verLoad'), disabled: !!S.busy, onclick: () => pickVersion(d, 'ver-' + d.id) }))));
      });
      app(page, h('h2', { class: 'sec' }, t('docs.list')), list);
    }
    // Aus dem Katalog gezählt: lokal geprüfte Kriterien (Regeln und formaler Sprachvergleich), Kriterien der KI-Prüfung, alle
    const nLocal = R.CATALOG.filter(c => !c.ai).length, nAi = R.CATALOG.length - nLocal;
    app(page, h('section', { class: 'grid3', 'aria-label': t('ses.title') },
      [['lock', 'docs.fact1', null, 'data'], ['computer', 'docs.fact2', { n: nLocal }, null], DP.offline ? ['cloud_off', 'docs.fact3', null, 'ai', '.off'] : ['auto_awesome', 'docs.fact3', null, 'ai']].map(([ic, k, p, anc, v]) => h('div', { class: 'card tight fact' + (anc === 'ai' && !v ? ' acc-ai' : '') }, h('span', { class: 'ico', 'aria-hidden': 'true' }, icon(ic)), h('h3', null, t(okey(k + '.t' + (v || '')), p)), h('p', null, t(okey(k + '.d' + (v || '')), k === 'docs.fact2' ? { all: num(R.CATALOG.length), ai: num(nAi) } : null)),
        anc ? h('p', { class: 'fact-more' }, h('button', { type: 'button', class: 'linkish', 'data-fid': 'fm-' + anc, onclick: () => go('help', anc) }, t(k + '.more' + (v || '')))) : null))));
    app(page, h('div', { class: 'row' }, btn(t('docs.guide'), { kind: 'text', icon: 'help', fid: 'toguide', onclick: () => go('help') }), btn(t('docs.catalog'), { kind: 'text', icon: 'checklist', fid: 'tocat', onclick: () => go('criteria') })));
    return page;
  }

