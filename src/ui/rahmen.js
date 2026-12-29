  /* ---------- Rahmen ---------- */
  const NAV = ['docs', 'check', 'compare', 'export', 'criteria', 'help'];
  let menuOpen = false;
  /** Navigation unter 1056 px: Offenlegung über die Menüschaltfläche (aria-expanded, Escape schliesst). */
  function setMenu(open, focusBtn) {
    menuOpen = open;
    $('topbar').classList.toggle('menu-open', open);
    const b = $('menuBtn'); b.setAttribute('aria-expanded', String(open)); b.replaceChildren(icon(open ? 'close' : 'menu'));
    if (open) { const nav = $('mainNav'); const f = nav.querySelector('[aria-current="page"]') || nav.querySelector('button'); if (f) f.focus(); }
    else if (focusBtn) b.focus();
  }
  function refreshChrome() {
    // Nur bei Änderung setzen: das Attribut löst sonst eine Stilberechnung des ganzen Dokuments aus
    if (document.documentElement.lang !== uiLang()) document.documentElement.lang = uiLang();
    $('skip').textContent = t('app.skip');
    $('brandSub').textContent = t('app.sub');
    $('brandBtn').setAttribute('aria-label', t('app.home')); $('brandBtn').dataset.tip = t('tip.home');
    // Erprobungsphase: Etikett neben der Wortmarke (nicht bedienbar, Erklärung als Kurzinfo und für Screenreader), Schalter BETA
    const beta = $('betaTag');
    if (beta) {
      beta.hidden = !BETA;
      if (BETA) { beta.replaceChildren(h('span', { 'aria-hidden': 'true' }, t('app.beta')), h('span', { class: 'sr' }, t('tip.beta'))); beta.dataset.tip = t('tip.beta'); }
    }
    // Rückmeldung: Symbol zur Auswahl der Vorlagen für Issues (ISSUE_URL), neuer Tab wie die übrigen externen Links; ohne Adresse kein Symbol
    const fb = $('fbLink');
    if (fb) {
      fb.hidden = !ISSUE_URL;
      if (ISSUE_URL) { fb.href = ISSUE_URL; if (!fb.firstChild) fb.append(icon('bug')); fb.setAttribute('aria-label', t('app.report')); fb.dataset.tip = t('tip.report'); }
    }
    const mark = $('offMark');
    if (mark && DP.offline) {
      // Kennzeichnung der Offline-Ausgabe: Version und Stand; die Kurzinfo sagt, welche Verbindung die Datei aufbaut, ein Klick führt zur Anleitung
      mark.hidden = false;
      mark.replaceChildren(h('span', { 'aria-hidden': 'true' }, t('off.mark') + ' ', h('span', { class: 'off-ver' }, DP.version || 'dev'), h('span', { class: 'off-date' }, ' · ' + isoDate(DP.buildDate))),
        h('span', { class: 'sr' }, t('off.mark.sr', { v: DP.version || 'dev', d: isoDate(DP.buildDate) })));
      mark.dataset.tip = t(DP.updateCheck ? 'tip.offMark' : 'tip.offMark.nc');
      if (!mark.onclick) mark.onclick = () => go('help', 'ai');
      const ws = $('webSave');
      if (ws && WEB) {
        document.documentElement.classList.add('is-web');
        // Auf GitHub Pages: eigene Kopie als Datei, direkt die Datei Lectora.html der neusten Ausgabe (feste Adresse, nie aus einer Antwort)
        ws.hidden = false; ws.href = DOWNLOAD_URL;
        ws.replaceChildren(icon('download', 'sm'), h('span', { class: 'lbl' }, t('web.save')));
        ws.setAttribute('aria-label', t('web.save')); ws.dataset.tip = t('tip.webSave');
      }
    }
    updBand();
    const chip = $('sessionChip'); chip.replaceChildren(icon('lock', 'sm'), h('span', { class: 'lbl' }, t('ses.chip'))); chip.setAttribute('aria-label', t('ses.chip')); chip.dataset.tip = t('tip.session');
    const seg = $('langSeg'); seg.setAttribute('aria-label', t('ui.lang'));
    seg.replaceChildren(...['de', 'fr', 'it'].map(l => h('button', { type: 'button', 'aria-pressed': String(S.lang === l), lang: l, 'data-tip': '', 'data-tip-label': cap(DP.i18n.DICT[l]['lang.' + l]), 'aria-label': l.toUpperCase() + ', ' + cap(DP.i18n.DICT[l]['lang.' + l]), 'data-fid': 'lang-' + l, onclick: () => setLang(l) }, l.toUpperCase())));
    const clr = $('clearBtn'); clr.replaceChildren(icon('delete_sweep')); clr.setAttribute('aria-label', t('ses.clear')); clr.dataset.tip = t('tip.clear'); clr.disabled = !canClear();
    const mb = $('menuBtn'); mb.setAttribute('aria-label', t('nav.menu')); mb.dataset.tip = ''; if (!mb.firstChild) mb.append(icon(menuOpen ? 'close' : 'menu'));
    const nav = $('mainNav'); nav.setAttribute('aria-label', t('nav.label'));
    const doc = docById(S.cur);
    const badge = { docs: S.docs.length ? [S.docs.length, 'neutral'] : null, check: null, compare: null, export: null, criteria: null, help: null };
    if (doc) { const c = countsOf(findingsOf(doc)); if (c.error + c.warn) badge.check = [c.error + c.warn, c.error ? 'err' : 'neutral']; const p = exportPlan(doc); if (doc.format === 'docx' && p.changes.length) badge.export = [p.changes.length, 'neutral']; }
    const cms = [S.cmp[S.ref + '>' + S.tgt]].concat(S.cmpMode === 'tri' && S.docs.length >= 3 ? [S.cmp[S.ref + '>' + S.tgt2]] : []).filter(c => c && cmpShown(c));
    const nCmp = cms.reduce((a, cm) => a + live(cm.findings.concat(extraOf(cm.id))).filter(f => f.sev !== 'info').length, 0); if (nCmp) badge.compare = [nCmp, 'err'];
    nav.replaceChildren(...NAV.map(r => h('button', { type: 'button', class: 'nav-link', 'aria-current': S.route === r ? 'page' : null, 'data-fid': 'nav-' + r, onclick: () => go(r) },
      h('span', { class: 'nav-label' }, t('nav.' + r)),
      badge[r] ? h('span', { class: 'badge ' + badge[r][1], 'aria-hidden': 'true' }, badge[r][0] > 99 ? '99+' : String(badge[r][0])) : null)));
  }
  const VIEWS = { docs: viewDocs, check: viewCheck, compare: viewCompare, export: viewExport, criteria: viewCriteria, help: viewHelp };
  /** Fokus setzen: das erste vorhandene, bedienbare Ziel der Liste (data-fid oder '#id'). Gibt es keines und war das Ziel
      ausdrücklich verlangt (strict), geht der Fokus auf ein stabiles Element: den Zähler der Vorschläge oder den Inhaltsbereich. */
  function applyFocus(list, strict) {
    const find = (x) => x.charAt(0) === '#' ? $(x.slice(1)) : document.querySelector('[data-fid="' + CSS.escape(x) + '"]');
    const ok = (el) => el && !el.disabled && el.getClientRects().length > 0;
    for (const x of list) { const el = x && find(x); if (ok(el)) { el.focus({ preventScroll: true }); return el; } }
    if (!strict) return null;
    const a = document.activeElement;
    if (a && a !== document.body && a.isConnected && ok(a)) return a;
    const st = $('rvCount') || $('view'); st.focus({ preventScroll: true }); return st;
  }
  function render() {
    hideTip();
    const main = $('view');
    const active = document.activeElement;
    const fid = active && active.getAttribute ? active.getAttribute('data-fid') : null;
    const tbOpened = S.tb && !$('dvTb');
    const want = S.focus; S.focus = null;
    const openDetails = Array.from(main.querySelectorAll('details[open] > summary')).map(s => s.getAttribute('data-fid'));
    RC = null;
    const page = VIEWS[S.route]();
    if (S.enter) { page.classList.add('enter'); Array.from(page.children).forEach((c, i) => c.style.setProperty('--i', Math.min(i, 8))); }
    else for (const el of page.querySelectorAll('.find, .doc')) el.style.animation = 'none';
    // Wechsel zwischen den Hauptzielen: kurzes Einblenden (110 ms), ohne Einfluss auf den Fokus
    if (S.fade && motionOk()) page.classList.add('fade-in');
    S.fade = false;
    for (const f of openDetails) { const s = page.querySelector('summary[data-fid="' + f + '"]'); if (s) s.parentNode.open = true; }
    main.replaceChildren(page);
    refreshChrome();
    if (want) applyFocus([].concat(want), true); else if (fid) applyFocus([fid], false);
    if (S.enter) main.scrollTop = 0;
    S.enter = false;
    layoutMargin();
    placeTb();
    if (S.reveal) { const rv = S.reveal; S.reveal = null; reveal(rv); }
    if (tbOpened && S.tb) placeTb(true);
    railDraw();
  }
  /** Teilweiser Neuaufbau nach einem Entscheid oder einer Auswahl in der Dokumentansicht: nur die betroffenen Absatzzeilen
      mit ihren Kartenstapeln, die Ergebniskarte, die Leiste und die Abzeichen. Sonst (andere Ansicht, Befund ohne Absatz) alles. */
  function update(paras) {
    const main = $('view'), doc = docById(S.cur), rows = main.querySelector('.dv-rows'), sum = $('sumCard'), bar = $('rvBar');
    const ps = Array.from(new Set(paras.filter(i => i !== undefined)));
    if (S.route !== 'check' || !doc || !sum || (S.view === 'doc' ? !rows : ps.length) || ps.some(i => i == null || !doc.paras[i])) { render(); return; }
    hideTip();
    const active = document.activeElement;
    const fid = active && active.getAttribute ? active.getAttribute('data-fid') : null;
    const tbOpened = S.tb && !$('dvTb');
    const want = S.focus; S.focus = null;
    RC = recheckOf(doc);
    const all = findingsOf(doc), shown = shownOf(all);
    const canCopy = doc.format !== 'docx' ? new Set(accParas(all)) : new Set();
    for (const i of ps) {
      const old = rows.querySelector(':scope > .dv-row[data-row="' + i + '"]'); if (!old) continue;
      old.replaceWith(buildRow(doc, i, shown.filter(f => f.para === i), canCopy));
    }
    const s2 = summaryCard(doc); s2.style.animation = 'none'; if (sum.querySelector('#metList') && s2.querySelector('#metList')) s2.querySelector('#metList').open = sum.querySelector('#metList').open;
    sum.replaceWith(s2);
    if (bar) { const b2 = reviewBar(doc, all); b2.style.animation = 'none'; bar.replaceWith(b2); }
    refreshChrome();
    if (want) applyFocus([].concat(want), true); else if (fid) applyFocus([fid], false);
    layoutMargin();
    placeTb();
    if (S.reveal) { const rv = S.reveal; S.reveal = null; reveal(rv); }
    if (tbOpened && S.tb) placeTb(true);
    railDraw();
  }
  /** Randspalte wie in Word: Jeder Kartenstapel beginnt auf der Höhe seines Absatzes. Reicht der Platz bis zum nächsten Stapel nicht,
      rückt der folgende Absatz so weit nach unten wie nötig; Absätze ohne Befunde nehmen überstehende Karten auf.
      Alle Masse werden einmal gelesen und dann gemeinsam geschrieben (kein Layout-Flattern). Unter 1056 px stehen die Karten unter dem Absatz. */
  function layoutMargin() { layoutRows(); linkDraw(); }
  function layoutRows() {
    const box = document.querySelector('.dv-rows'); if (!box) return;
    const rows = Array.from(box.children).filter(r => r.classList.contains('dv-row'));
    // Bestehende Abstände nicht erst zurücksetzen: sie werden aus den Massen herausgerechnet. So genügt ein Layoutdurchgang,
    // und geschrieben wird nur, was sich ändert (wichtig bei langen Dokumenten)
    const cur = rows.map(r => parseFloat(r.style.marginTop) || 0);
    if (matchMedia('(max-width: 1055px)').matches) { rows.forEach((r, k) => { if (cur[k]) r.style.marginTop = ''; }); if (box.style.minHeight) box.style.minHeight = ''; return; }
    if (!rows.length) return;
    const GAP = 10;
    let cum = 0;
    const m = rows.map((r, k) => { const st = r.querySelector('.dv-stack'); cum += cur[k]; return { r, top: r.offsetTop - cum, h: st ? st.offsetHeight : 0 }; });
    const lastR = rows[rows.length - 1], natural = lastR.offsetTop - cum + lastR.offsetHeight + (parseFloat(getComputedStyle(box).paddingBottom) || 0);
    let shift = 0, prevBottom = -Infinity, last = -1;
    const want = new Array(rows.length).fill(0);
    m.forEach((x, k) => {
      if (!x.h) return;
      const top = x.top + shift;
      const extra = Math.max(0, Math.ceil(prevBottom + GAP - top));
      // Der Abstand kommt direkt nach dem vorigen Absatz mit Befunden: Überschrift und Absatz bleiben beisammen
      if (extra) { want[Math.min(k, last + 1)] += extra; shift += extra; }
      prevBottom = top + extra + x.h; last = k;
    });
    rows.forEach((r, k) => { if (want[k] !== cur[k]) r.style.marginTop = want[k] ? want[k] + 'px' : ''; });
    const need = prevBottom + 24, mh = need > natural + shift ? need + 'px' : '';
    if (box.style.minHeight !== mh) box.style.minHeight = mh;
  }
  /** Werkzeugleiste unter die Änderung setzen, innerhalb der Absatzbreite. */
  function placeTb(scroll) {
    const tb = $('dvTb'); if (!tb) return;
    const c = tb.previousElementSibling, box = tb.offsetParent; if (!c || !box) return;
    const rs = c.getClientRects(), r = rs[rs.length - 1] || c.getBoundingClientRect(), b = box.getBoundingClientRect();
    const left = Math.max(8, Math.min(r.left - b.left, b.width - tb.offsetWidth - 8));
    tb.style.left = left + 'px'; tb.style.top = (r.bottom - b.top + 6) + 'px';
    if (scroll) tb.scrollIntoView({ block: 'nearest', behavior: 'auto' });
  }
  function reveal(rv) {
    const sel = '[data-id="' + CSS.escape(rv.id) + '"]';
    const main = $('view');
    let el = rv.what === 'chg' ? main.querySelector('.chg' + sel) : null;
    el = el || main.querySelector('.mc' + sel) || main.querySelector('.find' + sel);
    if (!el && S.view === 'list') { S.limit = 1e6; S.reveal = null; render(); el = main.querySelector('.find' + sel); }
    if (!el) return;
    const smooth = !matchMedia('(prefers-reduced-motion: reduce)').matches;
    el.scrollIntoView({ block: (rv.what === 'chg' && !rv.near) || S.view === 'list' ? 'center' : 'nearest', behavior: smooth ? 'smooth' : 'auto' });
  }
