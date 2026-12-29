  /* ---------- Überarbeiten mit der Tastatur, Übersicht am Rand, Übergänge, Verbindungslinie ----------
     Alles hier ist Darstellung: Zustand und Entscheide laufen über select, decide, update und render wie mit der Maus.
     Bewegung nur ohne prefers-reduced-motion und nie bei Sammelentscheiden, Profilwechseln oder neuen Prüfläufen. */
  const motionOk = () => !matchMedia('(prefers-reduced-motion: reduce)').matches;
  /** Prüfergebnisse, deren Ring schon gezeigt wurde (Hochzählen nur einmal je Ergebnis). */
  const ringSeen = new WeakSet();
  /** Zahl, die einmal hochzählt: sichtbar über ::before (CSS-Zähler), im DOM steht der Endwert. Ab 1000 ohne Zählen (Tausendertrennung). */
  function countProps(n, play) {
    if (!play || !(n > 0) || n >= 1000) return null;
    return { class: 'cnt', style: { '--n': String(n), '--d': String(String(n).length) } };
  }
  /** Nach dem Hochzählen: Hilfsklasse und Variablen entfernen (danach genau wie ohne Bewegung). Chrome gleicht das style-Attribut
      verzögert ab: erst leeren und lesen, dann entfernen, sonst bleibt style="" stehen. */
  function countDone(root) { setTimeout(() => { for (const el of root.querySelectorAll('.cnt')) { el.removeAttribute('class'); el.style.cssText = ''; el.getAttribute('style'); el.removeAttribute('style'); } root.querySelectorAll('.ring.count').forEach(r => r.classList.remove('count')); }, 680); }
  /** Klasse und Variablen für die Dauer einer Animation; danach sind Klasse und style genau wie vorher. */
  function tmpAnim(el, cls, vars, ms, done) {
    const hadClass = el.hasAttribute('class'), hadStyle = el.hasAttribute('style');
    for (const k in vars || {}) el.style.setProperty(k, vars[k]);
    el.classList.add(cls);
    setTimeout(() => {
      el.classList.remove(cls); for (const k in vars || {}) el.style.removeProperty(k);
      if (!hadClass && !el.getAttribute('class')) el.removeAttribute('class');
      if (!hadStyle && !el.getAttribute('style')) el.removeAttribute('style');
      if (done) done();
    }, ms);
  }
  const SLOW = 240;

  /* --- Rückgängig: Stapel der Entscheide dieser Sitzung (Einzelentscheide, Bearbeitungen, Sammelentscheide) --- */
  const undoStack = [];
  const snapOf = (f) => ({ a: !!f.accepted, d: !!f.dismissed, fa: !!f.fa, fp: f.faParams, repl: f.fix ? f.fix.repl : null, orig: f.fix ? f.fix.orig : undefined });
  const sameSt = (f, s) => !!f.accepted === s.a && !!f.dismissed === s.d && !!f.fa === s.fa && (f.fix ? f.fix.repl : null) === s.repl;
  function pushUndo(items) { if (!S.cur || !items.length) return; undoStack.push({ doc: S.cur, items: items.map(([f, b]) => [f, b, snapOf(f)]) }); if (undoStack.length > 200) undoStack.shift(); }
  /** Letzten Entscheid zurücknehmen. Einträge, die nicht mehr gelten (Befund neu geprüft, mit «Rückgängig» der Meldung schon zurückgenommen), überspringt sie. */
  function kbUndo(doc) {
    const have = new Set(findingsOf(doc));
    for (let k = undoStack.length - 1; k >= 0; k--) {
      const u = undoStack[k]; if (u.doc !== doc.id) continue;
      undoStack.splice(k, 1);
      if (!u.items.every(([f, , a]) => have.has(f) && sameSt(f, a))) continue;
      const one = u.items.length === 1, first = u.items.map(x => x[0]).sort(kbOrder(doc))[0];
      const touched = u.items.map(x => x[0].para).concat(paraOfId(S.sel), paraOfId(S.tb));
      if (one) animPrep(first);
      const from = stOf(first);
      for (const [f, b] of u.items) {
        f.accepted = b.a; f.dismissed = b.d; f.fa = b.fa; f.faParams = b.fp;
        if (f.fix) { f.fix.repl = b.repl; if (b.orig === undefined) delete f.fix.orig; else f.fix.orig = b.orig; }
      }
      if (one) animWant(first, from, stOf(first));
      if (!shownOf([first]).length) { S.sel = null; S.tb = null; S.focus = ['#rvCount']; if (one) update(touched); else render(); }
      else if (one) kbGoto(first, touched); else { S.tb = null; S.sel = first.id; S.focus = kbFocus(first); S.reveal = kbReveal(first); render(); }
      animRun();
      snack(t('rv.undone'));
      return;
    }
    snack(t('kb.noundo'));
  }

  /* --- Reihenfolge wie auf dem Bildschirm: Dokumentansicht nach Stelle, Liste nach Kategorie, Schweregrad und Stelle --- */
  function paraKeyFn(doc) {
    let first = null;
    return (f) => {
      if (f.para != null && doc.paras[f.para]) return f.para;
      if (f.slide && doc.format === 'pptx') {
        if (!first) { first = new Map(); doc.paras.forEach((p, i) => { if (p.loc.slide && !first.has(p.loc.slide)) first.set(p.loc.slide, i); }); }
        if (first.has(f.slide)) return first.get(f.slide) - 0.5;
      }
      return -1;
    };
  }
  function kbOrder(doc) {
    if (S.view === 'list') { const ci = new Map(R.CATS.map((k, i) => [k, i]));
      return (a, b) => (ci.get(a.cat) - ci.get(b.cat)) || SEV_ORDER[a.sev] - SEV_ORDER[b.sev] || (a.para == null ? -1 : a.para) - (b.para == null ? -1 : b.para) || (a.start || 0) - (b.start || 0); }
    const pk = paraKeyFn(doc);
    return (a, b) => pk(a) - pk(b) || posOf(a) - posOf(b) || SEV_ORDER[a.sev] - SEV_ORDER[b.sev];
  }
  const kbFocus = (f) => S.view === 'doc' ? ['chg-' + f.id, 'sel-' + f.id] : ['acc-' + f.id, 'dis-' + f.id, 'rst-' + f.id];
  const kbReveal = (f) => ({ id: f.id, what: S.view === 'doc' ? 'chg' : 'card', near: true });
  /** Befund wählen, ins Bild rollen und den Fokus dorthin setzen, ohne die Werkzeugleiste zu öffnen (Enter öffnet sie). */
  function kbGoto(f, touched) {
    touched = (touched || [paraOfId(S.sel), paraOfId(S.tb)]).concat(f.para);
    S.sel = f.id; S.tb = null; S.focus = kbFocus(f); S.reveal = kbReveal(f);
    let full = false;
    if (S.view === 'doc' && f.para != null && f.para >= S.paraLimit) { S.paraLimit = f.para + 100; full = true; }
    if (S.view === 'list') { const doc = docById(S.cur), k = shownOf(findingsOf(doc)).sort(kbOrder(doc)).indexOf(f); if (k >= S.limit) { S.limit = k + 50; full = true; } }
    if (full) render(); else update(touched);
    return true;
  }
  const openShown = (doc) => shownOf(findingsOf(doc)).filter(x => stOf(x) === 'open').sort(kbOrder(doc));
  function kbStep(doc, dir) {
    const order = kbOrder(doc), list = openShown(doc);
    if (!list.length) { snack(t('kb.none')); return; }
    const cur = findingsOf(doc).find(x => x.id === S.sel), k = cur ? list.indexOf(cur) : -1;
    let f;
    if (k >= 0) f = list[(k + dir + list.length) % list.length];
    else if (!cur) f = dir > 0 ? list[0] : list[list.length - 1];
    else f = dir > 0 ? (list.find(x => order(x, cur) > 0) || list[0]) : (list.slice().reverse().find(x => order(x, cur) < 0) || list[list.length - 1]);
    kbGoto(f);
  }
  function kbDecide(doc, c) {
    const f = findingsOf(doc).find(x => x.id === S.sel);
    if (!f || !shownOf([f]).length) { snack(t('kb.nosel')); return; }
    const st = stOf(f), docv = S.view === 'doc';
    if (c === 'e') {
      if (!f.fix || st === 'rejected') { snack(t('kb.noedit')); return; }
      const card = $('view').querySelector((docv ? '.mc' : '.find') + '[data-id="' + CSS.escape(f.id) + '"]');
      if (card) editFix(f, card, docv ? 'm-' : ''); else snack(t('kb.noedit'));
      return;
    }
    if (st !== 'open') { snack(t('kb.done')); return; }
    if ((c === 'a' || c === 'r') && !f.fix) { snack(t('kb.nofix')); return; }
    if (c === 'i' && f.fix) { snack(t('kb.hasfix')); return; }
    const to = c === 'a' ? 'accepted' : c === 'r' ? 'rejected' : 'ignored';
    const order = kbOrder(doc), rest = openShown(doc).filter(x => x !== f);
    const next = rest.find(x => order(x, f) > 0) || rest[0] || null;
    const back = docv ? 'chg-' + f.id : (f.fix ? 'rst-' : 'dis-') + f.id;
    decide(f, to, back, docv ? 'tb' : 'list', next);
  }
  function onKey(e) {
    if (e.defaultPrevented || e.ctrlKey || e.altKey || e.metaKey || e.isComposing) return;
    if (S.route !== 'check' || (S.view !== 'doc' && S.view !== 'list') || menuOpen || $('dlg').open || !S.keys) return;
    const el = e.target;
    if (el && el.closest && el.closest('input, textarea, select, [contenteditable]:not([contenteditable="false"]), dialog')) return;
    const doc = docById(S.cur); if (!doc || !S.res[doc.id]) return;
    const k = e.key;
    if (k === '?') { e.preventDefault(); kbDialog(); return; }
    if (e.shiftKey || !k || k.length !== 1) return;
    const c = k.toLowerCase();
    if (!'jkariue'.includes(c)) return;
    e.preventDefault();
    if (e.repeat && c !== 'j' && c !== 'k') return;
    hideTip();
    if (c === 'j' || c === 'k') kbStep(doc, c === 'j' ? 1 : -1);
    else if (c === 'u') kbUndo(doc);
    else kbDecide(doc, c);
  }
  const kbdNodes = (s) => s.split(/(, | \+ | oder | ou | o )/).map(x => /^(, | \+ | oder | ou | o )$/.test(x) ? x : h('kbd', null, x));
  function kbTable(fid) {
    return h('table', { class: 'g-keytab kb-tab', 'data-fid': fid },
      h('thead', null, h('tr', null, h('th', { scope: 'col' }, t('g.keys.col.k')), h('th', { scope: 'col' }, t('g.keys.col.a')))),
      h('tbody', null, ['j', 'a', 'r', 'i', 'u', 'e', 'enter', 'q'].map(k => h('tr', null, h('td', null, kbdNodes(t('kb.' + k + '.k'))), h('td', null, t('kb.' + k + '.a'))))));
  }
  /** Übersicht der Tastenkürzel mit dem Schalter, der die Einzeltasten-Kürzel aus- und einschaltet (WCAG 2.1.4). */
  function kbDialog() {
    dialog((d, close) => {
      d.setAttribute('aria-labelledby', 'dlgTitle');
      app(d, h('div', { class: 'dlg-body kb-dlg' }, h('h2', { id: 'dlgTitle' }, t('kb.h')), h('p', { class: 'help' }, t('kb.lead')), kbTable('kb-tab'),
        h('label', { class: 'check kb-sw', for: 'kbOn' }, h('input', { type: 'checkbox', id: 'kbOn', 'data-fid': 'kb-on', checked: S.keys, 'aria-describedby': 'kbOnD', onchange: (e) => { S.keys = e.target.checked; } }), h('span', null, t('kb.on'))),
        h('p', { class: 'help', id: 'kbOnD' }, t('kb.on.d'))),
        h('div', { class: 'dlg-actions' }, h('button', { type: 'button', class: 'btn', 'data-fid': 'kb-close', onclick: close, 'data-autofocus': true }, t('btn.close'))));
    });
  }

  /* --- Übergänge im Text und auf den Karten nach einem Einzelentscheid --- */
  let anim = null;
  /** Vor dem Neuaufbau: Farben der Karte merken (danach blendet sie vom alten zum neuen Zustand über). */
  function animPrep(f) {
    anim = null;
    if (!motionOk() || S.route !== 'check' || (S.view !== 'doc' && S.view !== 'list')) return;
    const card = $('view').querySelector((S.view === 'doc' ? '.mc' : '.find') + '[data-id="' + CSS.escape(f.id) + '"]');
    let cs = null; if (card) { const c = getComputedStyle(card); cs = { bg: c.backgroundColor, sev: c.borderLeftColor }; }
    const chg = S.view === 'doc' ? $('view').querySelector('.chg[data-id="' + CSS.escape(f.id) + '"]') : null;
    anim = { id: f.id, card: cs, mkBg: chg && !f.fix ? getComputedStyle(chg).backgroundColor : null };
  }
  function animWant(f, from, to) { if (anim && anim.id === f.id) { anim.from = from; anim.to = to; } }
  function animRun() {
    const a = anim; anim = null;
    if (!a || !a.from || a.from === a.to || !motionOk()) return;
    const main = $('view'), q = '[data-id="' + CSS.escape(a.id) + '"]', doc = docById(S.cur);
    const f = doc && findingsOf(doc).find(x => x.id === a.id); if (!f) return;
    const card = main.querySelector((S.view === 'doc' ? '.mc' : '.find') + q);
    if (card && a.card) tmpAnim(card, 'st-anim', { '--from-bg': a.card.bg, '--from-sev': a.card.sev }, SLOW + 20);
    if (S.view !== 'doc' || f.para == null) return;
    const chg = main.querySelector('.chg' + q);
    if (chg) chgAnim(chg, f, doc, a.from, a.to);
    // Abgelehnt, ignoriert oder als Fehlalarm ausgeblendet: die Stelle ist wieder gewöhnlicher Text; der Übergang läuft auf dem Text selbst
    else if (a.to !== 'open') plainAnim(f, doc, a);
  }
  /** Textknoten, der die Stelle [s, e] eines Absatzes ganz enthält (Kinder der Absatzzeile: Text und Änderungen in Reihenfolge). */
  function textAt(pEl, doc, s, e) {
    const byId = new Map(findingsOf(doc).map(x => [x.id, x])); let pos = 0;
    for (const n of pEl.childNodes) {
      if (n.nodeType === 3) { if (s >= pos && e <= pos + n.data.length) return { node: n, off: pos }; pos += n.data.length; }
      else if (n.classList && n.classList.contains('chg')) { const x = byId.get(n.dataset.id); if (!x) return null; pos = x.fix ? x.fix.end : x.end; }
    }
    return null;
  }
  function plainAnim(f, doc, a) {
    const pEl = $('view').querySelector('.dv-row[data-row="' + f.para + '"] > .dv-p'); if (!pEl) return;
    const text = doc.paras[f.para].text, s0 = f.fix ? f.fix.start : f.start, e0 = f.fix ? f.fix.end : f.end;
    const hit = textAt(pEl, doc, s0, e0); if (!hit) return;
    const pieces = [];
    if (f.fix) {
      // Abgelehnt: das Original verliert die Streichung, die Einfügung klappt zu
      const old = text.slice(s0, e0), ops = f.fix.words ? DP.exporter.diffOps(old, f.fix.repl, s0) : [{ start: s0, end: e0, repl: f.fix.repl }];
      let pos = s0;
      for (const o of ops) {
        if (o.start > pos) pieces.push(document.createTextNode(text.slice(pos, o.start)));
        if (o.end > o.start) pieces.push(h('span', { class: 'a-set a-del' }, text.slice(o.start, o.end)));
        if (o.repl) pieces.push(h('span', { class: 'a-ghost a-ins', 'data-t': vis(o.repl), 'aria-hidden': 'true' }));
        pos = Math.max(pos, o.end);
      }
      if (pos < e0) pieces.push(document.createTextNode(text.slice(pos, e0)));
    } else if (a.mkBg) pieces.push(h('span', { class: 'a-bg', style: { '--from-bg': a.mkBg } }, text.slice(s0, e0)));
    if (!pieces.length) return;
    const n = hit.node, d = n.data, wrap = h('span', { class: 'a-run' }, pieces);
    const before = document.createTextNode(d.slice(0, s0 - hit.off)), after = document.createTextNode(d.slice(e0 - hit.off));
    n.replaceWith(before, wrap, after);
    for (const g of wrap.querySelectorAll('.a-ghost')) { const w = foldWidth(g); if (w == null) g.remove(); else g.style.setProperty('--w', w + 'px'); }
    // Danach steht wieder derselbe Textknoten wie ohne Übergang
    setTimeout(() => { if (wrap.isConnected) { before.remove(); after.remove(); wrap.replaceWith(n); layoutMargin(); } }, SLOW + 20);
  }
  /** Breite eines Stücks, das auf- oder zuklappt; null, wenn es dafür zu lang ist (mehrzeilig oder breiter als die halbe Zeile). */
  function foldWidth(el) {
    const p = el.closest('.dv-p'); if (!p) return null;
    el.classList.add('a-measure'); const w = el.getBoundingClientRect().width; el.classList.remove('a-measure'); if (!el.getAttribute('class')) el.removeAttribute('class');
    return w > 0 && w < p.clientWidth * 0.5 ? w : null;
  }
  function chgAnim(chg, f, doc, from, to) {
    const done = () => { layoutMargin(); };
    if (!f.fix) { tmpAnim(chg, to === 'ignored' ? 'a-mk-out' : 'a-mk-in', null, SLOW + 20); return; }
    const text = doc.paras[f.para] && doc.paras[f.para].text; if (text == null) return;
    const s0 = f.fix.start, e0 = f.fix.end, old = text.slice(s0, e0), repl = f.fix.repl;
    if (from === 'open' && (to === 'accepted' || to === 'rejected')) {
      // Stücke wie vorher (Streichung, Einfügung, Umfeld) in den sichtbaren Text setzen; Streichung bzw. Einfügung klappt zu (Geist ohne Textknoten),
      // das Bleibende verliert seine Auszeichnung. Danach steht wieder genau der ursprüngliche Inhalt.
      const vis1 = chg.querySelector(':scope > span:not([class])'); if (!vis1) return;
      const ops = f.fix.words ? DP.exporter.diffOps(old, repl, s0) : [{ start: s0, end: e0, repl }];
      const acc = to === 'accepted', pieces = []; let pos = s0, real = '';
      const ghost = (s, kind) => s ? h('span', { class: 'a-ghost a-' + kind, 'data-t': vis(s), 'aria-hidden': 'true' }) : null;
      const keep = (s, kind) => { if (!s) return null; real += s; return h('span', { class: 'a-set a-' + kind }, s); };
      for (const o of ops) {
        if (o.start > pos) { const c = text.slice(pos, o.start); real += c; pieces.push(document.createTextNode(c)); }
        const d = text.slice(o.start, o.end);
        pieces.push(acc ? ghost(d, 'del') : keep(d, 'del'), acc ? keep(o.repl, 'ins') : ghost(o.repl, 'ins'));
        pos = Math.max(pos, o.end);
      }
      if (pos < e0) { const c = text.slice(pos, e0); real += c; pieces.push(document.createTextNode(c)); }
      if (real !== (acc ? repl : old)) return;
      const saved = Array.from(vis1.childNodes), caret = vis1.querySelector('.caret');
      vis1.replaceChildren(...pieces.filter(Boolean), ...(caret ? [caret] : []));
      for (const g of vis1.querySelectorAll('.a-ghost')) { const w = foldWidth(g); if (w == null) g.remove(); else g.style.setProperty('--w', w + 'px'); }
      tmpAnim(chg, 'a-run', null, SLOW + 20, () => { if (chg.isConnected) { vis1.replaceChildren(...saved); done(); } });
      return;
    }
    if (to === 'open') {
      // Zurücksetzen: die zurückkehrende Streichung bzw. Einfügung klappt auf, das andere Stück erhält seine Auszeichnung zurück
      const grow = from === 'accepted' ? 'DEL' : 'INS';
      for (const el of chg.querySelectorAll(':scope > del, :scope > ins')) {
        if (el.tagName === grow) { const w = foldWidth(el); if (w != null) tmpAnim(el, 'a-grow', { '--w': w + 'px' }, SLOW + 20); }
        else tmpAnim(el, 'a-unset', null, SLOW + 20);
      }
      setTimeout(() => { if (chg.isConnected) done(); }, SLOW + 40);
    }
  }

  /* --- Übersicht der Befunde am rechten Rand (Dokumentansicht, ab 1056 px): eine Zeichenfläche, ein bedienbares Element --- */
  let RAIL = null, TOK = null;
  const railCum = new WeakMap();
  /** Gewicht je Absatz (etwa Zeilen) als laufende Summe: so liegt eine Marke ungefähr dort, wo der Befund im ganzen Dokument steht. */
  function railWeights(doc) {
    let c = railCum.get(doc.paras); if (c) return c;
    c = new Float64Array(doc.paras.length + 1);
    doc.paras.forEach((p, i) => { c[i + 1] = c[i] + 1 + Math.ceil(p.text.length / 90) + (p.kind === 'h' || p.kind === 'title' ? 1 : 0); });
    railCum.set(doc.paras, c); return c;
  }
  function railEl() {
    return h('div', { class: 'dv-rail', id: 'dvRail', role: 'slider', tabindex: '0', 'data-fid': 'rail', 'aria-label': t('rail.label'), 'aria-describedby': 'dvRailD', 'aria-orientation': 'vertical',
      'aria-valuemin': '1', 'aria-valuemax': '1', 'aria-valuenow': '1', hidden: true, onclick: railClick, onkeydown: railKey },
      h('canvas', { 'aria-hidden': 'true' }), h('span', { class: 'sr', id: 'dvRailD' }, t('rail.d')));
  }
  function railDraw() {
    const el = $('dvRail'), doc = docById(S.cur);
    if (!el || !doc || S.view !== 'doc') { RAIL = null; return; }
    const shown = shownOf(findingsOf(doc)).sort(kbOrder(doc));
    if (el.hidden !== !shown.length) el.hidden = !shown.length;
    if (!shown.length) { RAIL = null; return; }
    const cum = railWeights(doc), T = cum[cum.length - 1] || 1, pk = paraKeyFn(doc);
    const marks = shown.map(f => { const p = pk(f); let fr = 0;
      if (p >= 0) { const i = Math.floor(p); fr = (cum[i] + (p === i ? (cum[i + 1] - cum[i]) * Math.min(1, posOf(f) / Math.max(1, doc.paras[i].text.length)) : 0)) / T; }
      return { f, fr, sev: f.sev, done: stOf(f) !== 'open' }; });
    RAIL = { doc, list: shown, marks, cum, T };
    const k = shown.findIndex(f => f.id === S.sel), sel = shown[k];
    const set = (a, v) => { if (el.getAttribute(a) !== v) el.setAttribute(a, v); };
    set('aria-valuemax', String(shown.length)); set('aria-valuenow', String(k >= 0 ? k + 1 : 1));
    set('aria-valuetext', sel ? t('rail.vt', { i: num(k + 1), n: num(shown.length), sev: t('sev.' + sel.sev), title: t('c.' + sel.crit + '.t'), loc: locOf(sel, doc) }) : tn('rail.none', shown.length));
    railPlace(el); railPaint();
  }
  function railPlace(el) {
    const m = $('view'), r = m.getBoundingClientRect(), sb = m.offsetWidth - m.clientWidth;
    const top = Math.round(r.top + 8) + 'px', ht = Math.max(0, Math.round(r.height - 16)) + 'px', left = Math.round(r.right - sb - 22) + 'px';
    if (el.style.top !== top) el.style.top = top; if (el.style.height !== ht) el.style.height = ht; if (el.style.left !== left) el.style.left = left;
  }
  /** Sichtbarer Ausschnitt als Anteil am Dokument [von, bis]; null, wenn kein Absatz im Bild ist. */
  function railView() {
    const rows = document.querySelector('.dv-rows'); if (!rows || !RAIL) return null;
    const kids = rows.children, n = kids.length - (rows.lastElementChild && rows.lastElementChild.classList.contains('dv-link') ? 1 : 0); if (!n) return null;
    const mr = $('view').getBoundingClientRect(), bar = $('rvBar'), top = Math.max(mr.top, bar ? bar.getBoundingClientRect().bottom : mr.top), bot = mr.bottom;
    const at = (y) => { let lo = 0, hi = n - 1, ans = -1; while (lo <= hi) { const mid = (lo + hi) >> 1; if (kids[mid].getBoundingClientRect().bottom <= y) lo = mid + 1; else { ans = mid; hi = mid - 1; } } return ans; };
    const frOf = (k, y) => {
      let e = kids[k], j = k; while (e && !e.hasAttribute('data-row') && j < n - 1) e = kids[++j];
      if (!e || !e.hasAttribute('data-row')) return 1;
      const p = +e.getAttribute('data-row'), r = e.getBoundingClientRect(), w = Math.max(0, Math.min(1, (y - r.top) / Math.max(1, r.height)));
      return (RAIL.cum[p] + w * (RAIL.cum[p + 1] - RAIL.cum[p])) / RAIL.T;
    };
    if (kids[0].getBoundingClientRect().top > bot) return null;
    const a = at(top); if (a < 0) return null;
    const b = at(bot);
    return [frOf(a, top), b < 0 ? frOf(n - 1, kids[n - 1].getBoundingClientRect().bottom) : frOf(b, bot)];
  }
  function railPaint() {
    const el = $('dvRail'); if (!el || !RAIL || el.hidden) return;
    const cv = el.firstChild, w = el.clientWidth, H = el.clientHeight; if (!w || !H) return;
    const dpr = devicePixelRatio || 1, W2 = Math.round(w * dpr), H2 = Math.round(H * dpr);
    if (cv.width !== W2) cv.width = W2; if (cv.height !== H2) cv.height = H2;
    if (!TOK) { const cs = getComputedStyle(document.documentElement), v = (n) => cs.getPropertyValue(n).trim();
      TOK = { track: v('--surface-1'), error: v('--error'), warn: v('--warning'), warnEdge: v('--warning-text'), info: v('--ink-subtle'), frame: v('--border-strong'), ink: v('--ink') }; }
    const g = cv.getContext('2d'); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, w, H);
    g.fillStyle = TOK.track; g.fillRect(0, 0, w, H);
    const pad = 4, span = H - 2 * pad - 3, yOf = (fr) => Math.round(pad + fr * span);
    // Dicht beieinander: eine Marke je 3 px, mit dem schwersten offenen Befund (sonst dem schwersten erledigten, blass)
    const bins = new Map();
    for (const m of RAIL.marks) { const b = Math.floor(yOf(m.fr) / 3); let x = bins.get(b); if (!x) bins.set(b, x = { y: b * 3, open: null, done: null, ms: [] });
      x.ms.push(m); const k = m.done ? 'done' : 'open'; if (!x[k] || SEV_ORDER[m.sev] < SEV_ORDER[x[k]]) x[k] = m.sev; }
    RAIL.bins = bins; RAIL.yOf = yOf;
    // Länge nach Schweregrad (Fehler ganze Breite, Warnung zwei Drittel, Hinweis ein Drittel), dazu der Farbton
    const len = { error: w, warn: Math.round(w * 2 / 3), info: Math.round(w / 3) };
    for (const x of bins.values()) {
      const sev = x.open || x.done; g.globalAlpha = x.open ? 1 : 0.3;
      g.fillStyle = TOK[sev]; g.fillRect(0, x.y, len[sev], 3);
      if (sev === 'warn') { g.strokeStyle = TOK.warnEdge; g.lineWidth = 1; g.strokeRect(0.5, x.y + 0.5, len[sev] - 1, 2); }
    }
    g.globalAlpha = 1;
    const fv = railView();
    if (fv) { const y0 = yOf(fv[0]), y1 = Math.max(y0 + 4, yOf(fv[1]) + 3); g.strokeStyle = TOK.frame; g.lineWidth = 1; g.strokeRect(0.5, y0 + 0.5, w - 1, y1 - y0 - 1); }
    const sm = RAIL.marks.find(m => m.f.id === S.sel);
    if (sm) { const y = Math.floor(yOf(sm.fr) / 3) * 3; g.strokeStyle = TOK.ink; g.lineWidth = 2; g.strokeRect(1, y - 2, w - 2, 7); }
  }
  function railClick(e) {
    if (!RAIL || !RAIL.bins) return;
    const el = e.currentTarget, y = e.clientY - el.getBoundingClientRect().top;
    let best = null, bd = 7;
    for (const x of RAIL.bins.values()) { const d = Math.abs(x.y + 1.5 - y); if (d < bd) { bd = d; best = x; } }
    if (best) { const m = best.ms.find(z => !z.done) || best.ms[0]; select(m.f, { reveal: 'chg', focus: ['chg-' + m.f.id, 'sel-' + m.f.id] }); return; }
    // Keine Marke in der Nähe: zum Absatz an dieser Stelle rollen
    const fr = Math.max(0, Math.min(1, (y - 4) / Math.max(1, el.clientHeight - 11))) * RAIL.T, cum = RAIL.cum;
    let lo = 0, hi = cum.length - 2; while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (cum[mid] <= fr) lo = mid; else hi = mid - 1; }
    if (lo >= S.paraLimit) { S.paraLimit = lo + 100; render(); }
    const row = document.querySelector('.dv-rows > .dv-row[data-row="' + lo + '"]'), main = $('view'), bar = $('rvBar');
    if (row) main.scrollTo({ top: main.scrollTop + row.getBoundingClientRect().top - (bar ? bar.getBoundingClientRect().bottom : main.getBoundingClientRect().top) - 16, behavior: motionOk() ? 'smooth' : 'auto' });
  }
  function railKey(e) {
    if (!RAIL) return;
    const L = RAIL.list, k = L.findIndex(f => f.id === S.sel);
    if (e.key === 'Enter' && k >= 0) { e.preventDefault(); applyFocus(['chg-' + L[k].id, 'sel-' + L[k].id]); return; }
    const step = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1, PageDown: 10, PageUp: -10, Home: -1e9, End: 1e9 }[e.key];
    if (!step) return;
    e.preventDefault(); e.stopPropagation();
    // Pos1 und Ende springen immer an den Anfang bzw. das Ende; die übrigen Tasten ohne Auswahl zum ersten bzw. letzten Befund
    const i = Math.abs(step) >= 1e9 ? (step > 0 ? L.length - 1 : 0) : k < 0 ? (step > 0 ? 0 : L.length - 1) : Math.max(0, Math.min(L.length - 1, k + step));
    select(L[i], { reveal: 'chg', focus: '#dvRail' });
  }

  /* --- Verbindungslinie: gewählte Randkarte ↔ Textstelle, als Winkel durch Rand und Zwischenraum (deckt keinen Text und keine Bedienelemente) --- */
  function linkDraw() {
    const ln = $('dvLink'); if (!ln) return;
    const hide = () => { if (!ln.hidden) ln.hidden = true; };
    if (!S.sel || S.view !== 'doc' || matchMedia('(max-width: 1055px)').matches) return hide();
    const rows = ln.parentNode, q = '[data-id="' + CSS.escape(S.sel) + '"]';
    const chg = rows.querySelector('.chg' + q), card = rows.querySelector('.mc' + q);
    if (!chg || !card) return hide();
    const main = $('view'), mr = main.getBoundingClientRect(), bar = $('rvBar'), top = Math.max(mr.top, bar ? bar.getBoundingClientRect().bottom : mr.top);
    const cr = chg.getClientRects()[0], kr = card.getBoundingClientRect(); if (!cr) return hide();
    const yc = kr.top + 16;
    if (cr.top < top || cr.bottom > mr.bottom || yc < top || yc > mr.bottom) return hide();
    const p = chg.closest('.dv-p'), pr = p.getBoundingClientRect(), br = rows.getBoundingClientRect();
    const xm = Math.round(kr.left - br.left - 12), x0 = Math.min(xm - 8, Math.round(pr.right - br.left - (parseFloat(getComputedStyle(p).paddingRight) || 0) + 8));
    const y0 = Math.round(cr.top + cr.height / 2 - br.top), y1 = Math.round(yc - br.top), xc = Math.round(kr.left - br.left);
    const put = (el, l, tp, wd, ht) => { const s = el.style, v = [l + 'px', tp + 'px', wd + 'px', ht + 'px']; if (s.left !== v[0]) s.left = v[0]; if (s.top !== v[1]) s.top = v[1]; if (s.width !== v[2]) s.width = v[2]; if (s.height !== v[3]) s.height = v[3]; };
    put(ln.children[0], x0, y0, xm - x0, 1); put(ln.children[1], xm, Math.min(y0, y1), 1, Math.abs(y1 - y0) + 1); put(ln.children[2], xm, y1, xc - xm, 1);
    if (ln.hidden) ln.hidden = false;
  }
  let scrollRaf = 0;
  function onViewScroll() { if (scrollRaf) return; scrollRaf = requestAnimationFrame(() => { scrollRaf = 0; railPaint(); linkDraw(); }); }

  /** anchor: Abschnitt der Anleitung, zu dem die Ansicht springt. */
  function go(route, anchor) {
    if (menuOpen) setMenu(false); clearSnack(); S.route = route; S.tb = null; S.pin = null; S.enter = true; S.fade = true; S.filter = { sev: null, cat: null, hidden: S.filter.hidden, rc: null }; render();
    if (anchor && $('gh-' + anchor)) jumpTo(anchor); else $('view').focus({ preventScroll: true });
  }
  function setLang(l) { S.lang = l; DP.i18n.set(l); clearSnack(); render(); }
  function sessionDialog() {
    dialog((d, close) => {
      d.setAttribute('aria-labelledby', 'dlgTitle');
      app(d, h('div', { class: 'dlg-body' }, h('h2', { id: 'dlgTitle' }, t('ses.title')), h('ul', null, [['computer', 'ses.p1'], ['cloud_off', 'ses.p2'], ['fact_check', 'ses.p3'], DP.offline ? ['lock', okey('ses.p4.off')] : ['auto_awesome', 'ses.p4']].map(([ic, k]) => h('li', null, icon(ic), h('span', null, t(k)))))),
        h('div', { class: 'dlg-actions' }, h('button', { type: 'button', class: 'btn text', 'data-fid': 'ses-guide', onclick: () => { close(); go('help', 'data'); } }, icon('help', 'sm'), t('ses.guide')), canClear() ? h('button', { type: 'button', class: 'btn text', 'data-fid': 'ses-clear', onclick: () => { close(); confirmClear(); } }, t('ses.clear')) : null, h('button', { type: 'button', class: 'btn', onclick: close, 'data-autofocus': true }, t('btn.close'))));
    });
  }
  function confirmClear() {
    dialog((d, close) => {
      d.setAttribute('aria-labelledby', 'dlgTitle');
      app(d, h('div', { class: 'dlg-body' }, h('h2', { id: 'dlgTitle' }, t('ses.clear')), h('p', null, t('ses.clear.q'))),
        h('div', { class: 'dlg-actions' }, h('button', { type: 'button', class: 'btn text', onclick: close, 'data-autofocus': true }, t('btn.cancel')), h('button', { type: 'button', class: 'btn danger', onclick: () => { close(); clearSession(); } }, t('btn.confirm'))));
    });
  }

