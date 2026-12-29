  /* ---------- Überarbeiten: Auswahl, Werkzeugleiste, Schritte, Sammelentscheide ---------- */
  /** Absatz eines Befunds (null: ohne Absatz); undefined, wenn keiner gewählt ist. */
  const paraOfId = (id) => { if (!id) return undefined; const d = docById(S.cur); const f = d && findingsOf(d).find(x => x.id === id); return f ? f.para : undefined; };
  /** Wählt einen Befund. o.tb öffnet die Werkzeugleiste an der Textstelle, o.focus setzt den Fokus, o.reveal rollt 'chg' (Textstelle) oder 'card' ins Bild. */
  function select(f, o) {
    o = o || {};
    const touched = [f.para, paraOfId(S.sel), paraOfId(S.tb)];
    S.sel = f.id; S.tb = o.tb ? f.id : null;
    let full = false;
    if (S.view === 'doc' && f.para != null && f.para >= S.paraLimit) { S.paraLimit = f.para + 100; full = true; }
    S.focus = o.focus ? [].concat(o.focus) : null; S.reveal = o.reveal ? { id: f.id, what: o.reveal } : null;
    if (full) render(); else update(touched);
  }
  /** Auswahl ohne neuen Aufbau: Randkarte auf- bzw. zuklappen, Markierung im Text, Randspalte neu ausrichten. */
  function markSel(id) {
    const main = $('view');
    for (const el of main.querySelectorAll('.mc.sel, .chg.sel, .dv-row.sel')) setSelCls(el, false);
    S.sel = id;
    if (id) { const q = '[data-id="' + CSS.escape(id) + '"]'; for (const el of main.querySelectorAll('.mc' + q + ', .chg' + q)) setSelCls(el, true); }
    layoutMargin(); placeTb(); railDraw();
  }
  function setSelCls(el, on) {
    el.classList.toggle('sel', on);
    if (el.classList.contains('mc')) { const b = el.querySelector('.mc-title'), m = el.querySelector('.mc-more'); if (b) b.setAttribute('aria-expanded', String(on)); if (m) m.hidden = !on; }
    if (on) { const r = el.closest('.dv-row'); if (r) r.classList.add('sel'); }
  }
  function closeTb(focusBack) {
    const id = S.tb; S.tb = null;
    const tb = $('dvTb'); if (tb) tb.remove();
    const c = id && document.querySelector('.chg[data-id="' + CSS.escape(id) + '"]');
    if (c) { c.setAttribute('aria-expanded', 'false'); c.removeAttribute('aria-controls'); if (focusBack) c.focus(); }
  }
  function step(doc, dir) {
    const list = shownOf(findingsOf(doc)).filter(f => f.fix && stOf(f) === 'open').sort(docOrder);
    if (!list.length) { snack(t('rv.none.open')); return; }
    const cur = findingsOf(doc).find(f => f.id === S.sel);
    let f, k = cur ? list.indexOf(cur) : -1;
    if (k >= 0) f = list[(k + dir + list.length) % list.length];
    else if (!cur) f = dir > 0 ? list[0] : list[list.length - 1];
    else f = dir > 0 ? (list.find(x => docOrder(x, cur) > 0) || list[0]) : (list.slice().reverse().find(x => docOrder(x, cur) < 0) || list[list.length - 1]);
    // In der Dokumentansicht landet der Fokus auf der Änderung (wie die Einfügemarke in Word), in der Liste auf «Annehmen»
    select(f, { tb: S.view === 'doc', reveal: S.view === 'doc' ? 'chg' : 'card', focus: S.view === 'doc' ? 'chg-' + f.id : 'acc-' + f.id });
  }
  /** Filter nach Schweregrad oder Kategorie aktiv? Dann wirken Sammelentscheide und Zähler nur auf die gezeigten Vorschläge. */
  const filtered = () => !!(S.filter.sev || S.filter.cat || (S.filter.rc && RC));
  /** Sammelentscheid über alle offenen Vorschläge der aktuellen Auswahl; mit Rückgängig und, nach dem Annehmen, dem Weg zum Export. */
  function bulk(doc, st, o) {
    o = o || {};
    const pool = o.all ? findingsOf(doc) : shownOf(findingsOf(doc));
    // KI-Vorschläge mit Warnung (Namen oder Kürzel geändert) nimmt nur an, wer sie einzeln gelesen hat
    const open = pool.filter(f => f.fix && stOf(f) === 'open'), skipped = open.filter(aiFix).length;
    const targets = open.filter(f => !aiFix(f));
    if (!targets.length) { snack(skipped ? tn('rv.ai.only', skipped) : t('rv.none.open')); return; }
    const prev = targets.map(f => [f, f.accepted, f.dismissed]);
    const snaps = targets.map(f => [f, snapOf(f)]);
    for (const f of targets) setSt(f, st);
    pushUndo(snaps);
    S.tb = null; if (o.focus) S.focus = [].concat(o.focus); render();
    const back = o.focus || (st === 'accepted' ? 'bulk-all' : 'bulk-none');
    const undo = { label: t('fd.undo'), fid: 'snack-undo', run: () => { for (const [f, a, d] of prev) { f.accepted = a; f.dismissed = d; } S.focus = [].concat(back); render(); snack(t('rv.undone')); } };
    const msg = tn(st === 'accepted' ? 'rv.acc' : 'rv.rej', targets.length) + (skipped ? ' ' + tn('rv.ai.left', skipped) : '');
    snack(msg, st === 'accepted' && S.route !== 'export' ? [undo, { label: t('rv.toexp'), fid: 'snack-exp', run: () => go('export') }] : undo);
  }

