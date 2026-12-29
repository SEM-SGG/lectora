  /* ---------- Ansicht: Prüfung ---------- */
  function emptyState(ic, title, text, action) {
    return h('div', { class: 'empty' }, h('span', { class: 'ico', 'aria-hidden': 'true' }, icon(ic)), h('h2', null, title), h('p', null, text), action || null);
  }
  /** Ring des Ergebnisses. play: das Ergebnis erscheint zum ersten Mal (neue Prüfung oder neue Fassung); dann füllt sich der Ring
      einmal und die Zahl zählt hoch (nur sichtbar: im DOM steht von Anfang an der Endwert). Sonst steht er sofort am Wert. */
  function ring(pct, v, play) {
    const C = 2 * Math.PI * 54, end = (C * (1 - pct / 100)).toFixed(1);
    const bar = h('circle', { class: 'bar', cx: 66, cy: 66, r: 54, 'stroke-dasharray': C.toFixed(1), 'stroke-dashoffset': play ? C.toFixed(1) : end });
    if (play) requestAnimationFrame(() => requestAnimationFrame(() => { bar.setAttribute('stroke-dashoffset', end); }));
    return h('div', { class: 'ring' + (play ? ' count' : ''), role: 'img', 'aria-label': t('chk.ring', { p: pct }), style: { '--ring': 'var(--' + (v === 'pass' ? 'success' : v === 'warn' ? 'warning' : 'error') + ')' } },
      h('svg', { viewBox: '0 0 132 132' }, h('circle', { class: 'track', cx: 66, cy: 66, r: 54 }), bar), h('div', { class: 'mid' }, h('span', countProps(pct, play), String(pct), h('small', null, '\u00a0%'))));
  }
  /** Filter nach Schweregrad, Kategorie und Nachprüfung (neu, geblieben; nur, wenn das Dokument eine vorherige Fassung hat). */
  const inFilter = (f) => { const F = S.filter, rc = F.rc && RC; return (!F.sev || f.sev === F.sev) && (!F.cat || f.cat === F.cat) && (!rc || (F.rc === 'new' ? rc.fresh.has(f.id) : rc.stay.has(f.id))); };
  const shownOf = (all) => all.filter(f => (S.filter.hidden || !f.dismissed) && inFilter(f));
  /** Angenommene Vorschläge eines Absatzes angewendet: so liest sich der Absatz nach der Korrektur. */
  function fixedText(doc, i, all) {
    const fx = all.filter(f => f.para === i && f.fix && stOf(f) === 'accepted').map(f => f.fix).sort((a, b) => b.start - a.start || b.end - a.end);
    let out = doc.paras[i].text, floor = Infinity;
    for (const x of fx) { if (x.end > floor) continue; out = out.slice(0, x.start) + x.repl + out.slice(x.end); floor = x.start; }
    return out;
  }
  function paraLoc(doc, i) {
    const p = doc.paras[i];
    return p.loc.slide ? t('loc.slide', { n: p.loc.slide }) : p.loc.page ? t('loc.page', { n: p.loc.page }) : p.kind === 'fn' ? t(p.loc.end ? 'loc.en' : 'loc.fn') : t('loc.para', { n: i + 1 });
  }
  const accParas = (all) => Array.from(new Set(all.filter(f => f.fix && f.para != null && stOf(f) === 'accepted').map(f => f.para))).sort((a, b) => a - b);
  function copyPara(doc, i) {
    // writeText direkt im Klick: sonst verweigert der Browser die Zwischenablage
    navigator.clipboard.writeText(fixedText(doc, i, findingsOf(doc))).then(() => snack(t('dv.copied')), () => snack(t('dv.copy.fail')));
  }
  function copyFixed(doc) {
    const all = findingsOf(doc), ps = accParas(all);
    const txt = ps.map(i => paraLoc(doc, i) + '\n' + fixedText(doc, i, all)).join('\n\n') + '\n';
    navigator.clipboard.writeText(txt).then(() => snack(tn('exp.fix.copied', ps.length)), () => snack(t('dv.copy.fail')));
  }

