  /* ---------- Ansicht: Anleitung ---------- */
  const GUIDE = ['steps', 'data', 'ai', 'rule', 'check', 'cmp', 'exp', 'crit', 'lim', 'keys', 'help'];
  const range = (n) => Array.from({ length: n }, (_, i) => i + 1);
  function jumpTo(id) { const hd = $('gh-' + id); if (!hd) return; hd.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); hd.focus({ preventScroll: true }); }
  function viewHelp() {
    const page = h('div', { class: 'page guide' });
    app(page, h('header', { class: 'page-head' }, h('h1', null, t('g.h')), h('p', { class: 'lead' }, t('g.lead'))));
    const toc = h('nav', { class: 'g-toc', 'aria-labelledby': 'gToc' }, h('p', { class: 'g-eyebrow', id: 'gToc' }, t('g.toc')),
      h('ol', null, GUIDE.map((id, i) => h('li', null, h('a', { href: '#g-' + id, 'data-fid': 'gt-' + id, onclick: (e) => { e.preventDefault(); jumpTo(id); } }, h('span', { class: 'n', 'aria-hidden': 'true' }, String(i + 1).padStart(2, '0')), h('span', null, t(DP.offline && id === 'ai' ? 'g.ai.h.off' : 'g.' + id + '.h')))))));
    // Inhaltsverzeichnis (Toc) links, Abschnitte rechts
    const body = h('div', { class: 'g-body' });
    const goBtn = (route) => h('div', { class: 'g-go' }, btn(t('g.go.' + route), { kind: 'text sm', icon: 'arrow_forward', fid: 'gg-' + route, onclick: () => go(route) }));
    // Offline-Ausgabe: Abschnitte mit eigener Fassung (Schlüssel mit .off) zeigen diese
    // Vorrang: GitHub Pages (.off.web), Ausgabe ohne Versionsabfrage (.off.nc), dann die gewöhnliche Offline-Fassung (.off)
    const off = (k) => {
      if (!DP.offline) return k;
      const D = DP.i18n.DICT.de;
      if (WEB && (k + '.off.web') in D) return k + '.off.web';
      if (!DP.updateCheck && (k + '.off.nc') in D) return k + '.off.nc';
      return (k + '.off') in D ? k + '.off' : k;
    };
    const list = (id, n, ...more) => h('ul', { class: 'g-list' }, range(n).map(k => h('li', null, t(off('g.' + id + '.' + k)))), more.map(k => h('li', null, t(off(k)))));
    const head = (id, lead) => h('div', { class: 'g-side' }, h('h2', { id: 'gh-' + id, tabindex: '-1' }, t('g.' + id + '.h')), lead ? h('p', { class: 'g-lead' }, t('g.' + id + '.lead')) : null);
    const sec = (id, lead, ...body) => h('section', { class: 'g-sec', id: 'g-' + id, 'aria-labelledby': 'gh-' + id }, head(id, lead), h('div', { class: 'g-main' }, body));
    // In fünf Schritten
    const steps = [['docs'], ['check'], [null], ['compare'], ['export']];
    app(body, sec('steps', false, h('ol', { class: 'g-steps' }, steps.map(([route], k) => h('li', null,
      h('span', { class: 'g-num', 'aria-hidden': 'true' }, String(k + 1)),
      h('div', null, h('h3', null, t(off('g.steps.' + (k + 1) + '.t'))), h('p', null, t(off('g.steps.' + (k + 1) + '.d'))), route ? goBtn(route) : null))))));
    // Datenhaltung und KI: hervorgehoben, nebeneinander
    const key = (id, icn, n, ...more) => h('section', { class: 'card g-key' + (id === 'ai' && !DP.offline ? ' acc-ai' : ''), id: 'g-' + id, 'aria-labelledby': 'gh-' + id },
      h('span', { class: 'ico', 'aria-hidden': 'true' }, icon(icn)), h('h2', { id: 'gh-' + id, tabindex: '-1' }, t(off('g.' + id + '.h'))), h('p', { class: 'g-lead' }, t(off('g.' + id + '.lead'))), list(id, n, ...more));
    // Datenhaltung: zum Schluss der Hinweis auf Tabs, die der Browser im Hintergrund verwirft (vor Pausen exportieren)
    app(body, h('div', { class: 'g-keys' }, key('data', 'lock', DP.offline ? 8 : 7, 'g.data.tab'), DP.offline ? key('ai', 'cloud_off', 5) : key('ai', 'auto_awesome', 9)));
    // Datenregel der SGG, in der Anrede der Oberfläche; dazu, was sie für Lectora heisst
    app(body, sec('rule', true, h('ol', { class: 'g-list g-rule', 'data-fid': 'g-rule' }, range(4).map(k => h('li', null, h('b', null, t('g.rule.' + k + '.t')), ' ', t('g.rule.' + k)))),
      h('p', { class: 'g-p' }, t('g.rule.note')), h('h3', null, t('g.rule.lt')), list('rule.l', 3)));
    app(body, sec('check', true,
      h('h3', null, t('g.check.vt')),
      h('dl', { class: 'g-defs' }, ['fail', 'warn', 'pass'].map(v => [h('dt', null, verdictChip(v)), h('dd', null, t('g.check.v.' + v))])),
      h('p', { class: 'g-p' }, t('g.check.sev')),
      h('h3', null, t('g.check.lt')), list('check', 5),
      h('h3', null, t('g.check.rt')), list('rc', 3), goBtn('check')));
    app(body, sec('cmp', true, list('cmp', DP.offline ? 5 : 6), goBtn('compare')));
    app(body, sec('exp', true,
      h('dl', { class: 'g-defs' }, [['exp.v.tracked.t', 'g.exp.tracked'], ['exp.v.clean.t', 'g.exp.clean']].map(([a, b]) => [h('dt', null, t(a)), h('dd', null, t(b))])),
      list('exp', 5), goBtn('export')));
    app(body, sec('crit', false, list('crit', 4), h('h3', null, t('g.prof.t')), list('prof', 4), goBtn('criteria')));
    app(body, sec('lim', false, list('lim', 6)));
    const extLink = (href, fid, icn, label) => h('a', { class: 'btn text sm', href, target: '_blank', rel: 'noopener noreferrer', 'data-fid': fid }, icon(icn, 'sm'), label);
    const helpBody = () => [
      h('div', { class: 'g-go g-links' }, extLink(DOC_URL, 'g-doc', 'menu_book', t('help.doc')), extLink(ISSUE_URL, 'g-issue', 'bug', t('help.issue'))),
      h('ul', { class: 'g-list' }, h('li', null, t('g.help.1')),
        h('li', null, t('g.help.2'), ' ', h('a', { class: 'linkish g-mail', href: 'mailto:' + CONTACT, 'data-fid': 'g-mail' }, CONTACT), '.'),
        h('li', null, t('g.help.3')), h('li', null, t('g.help.4')))];
    app(body, sec('keys', true, h('table', { class: 'g-keytab' },
      h('thead', null, h('tr', null, h('th', { scope: 'col' }, t('g.keys.col.k')), h('th', { scope: 'col' }, t('g.keys.col.a')))),
      h('tbody', null, range(6).map(k => h('tr', null, h('td', null, kbdNodes(t('g.keys.' + k + '.k'))), h('td', null, t('g.keys.' + k + '.a')))))),
      // Einzeltasten-Kürzel der Prüfung: gleiche Tabelle wie im Dialog «Tastenkürzel»
      h('h3', { id: 'gKbRv' }, t('g.keys.rv.h')), h('p', { class: 'g-p' }, t('g.keys.rv.p')), kbTable('g-kbtab')));
    app(body, sec('help', true, ...helpBody()));
    app(page, h('div', { class: 'g-layout' }, toc, body));
    app(page, h('footer', { class: 'g-foot', id: 'gFoot' }, t('g.version', { v: DP.version || 'dev', d: isoDate(DP.buildDate) })));
    // Aktueller Abschnitt im Inhaltsverzeichnis (aria-current); der Beobachter endet, sobald die Ansicht ersetzt ist
    const seen = new Set(), obs = new IntersectionObserver((es) => {
      if (!toc.isConnected) { obs.disconnect(); return; }
      for (const e of es) { const id = e.target.id.slice(2); if (e.isIntersecting) seen.add(id); else seen.delete(id); }
      const cur = GUIDE.find(id => seen.has(id));
      for (const a of toc.querySelectorAll('a')) { if (a.dataset.fid === 'gt-' + cur) a.setAttribute('aria-current', 'location'); else a.removeAttribute('aria-current'); }
    }, { root: $('view'), rootMargin: '0px 0px -55% 0px' });
    for (const id of GUIDE) { const el = body.querySelector('#g-' + id); if (el) obs.observe(el); }
    return page;
  }

