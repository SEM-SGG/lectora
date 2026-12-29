  /* ---------- Kurzinfos: ein Element (#tip), delegierte Ereignisse, Inhalt aus data-tip (Beschreibung) und data-tip-label ----------
     Erscheint beim Zeigen mit der Maus nach kurzer Verzögerung und sofort bei Tastaturfokus; verschwindet mit Escape, beim Verlassen und beim Fokuswechsel.
     Die Beschreibung hängt per aria-describedby am Bedienelement, der Name bleibt dessen eigener. Bei Schaltflächen ohne sichtbaren Text zeigt
     die Kurzinfo zusätzlich den Namen (nur sichtbar, aria-hidden). Auf Berührungsgeräten gibt es kein Zeigen: dort steht nichts Wesentliches nur in Kurzinfos. */
  let tipFor = null, tipVia = null, tipShowT = null, tipHideT = null, tabAt = 0;
  const tipTarget = (n) => { const el = n && n.closest ? n.closest('[data-tip]') : null; return el && !el.disabled && el.isConnected ? el : null; };
  function placeTip() {
    const tip = $('tip'), el = tipFor; if (!el || tip.hidden) return;
    const r = el.getBoundingClientRect(), M = 8, vw = document.documentElement.clientWidth, vh = document.documentElement.clientHeight;
    // Ausserhalb des Bildes (etwa während des Hineinrollens nach einem Fokuswechsel) nur unsichtbar, nicht geschlossen
    tip.style.visibility = r.bottom < 0 || r.top > vh ? 'hidden' : '';
    const w = tip.offsetWidth, ht = tip.offsetHeight;
    let top = r.bottom + 8; if (top + ht > vh - M && r.top - 8 - ht >= M) top = r.top - 8 - ht;
    top = Math.max(M, Math.min(top, vh - ht - M));
    const left = Math.max(M, Math.min(r.left + r.width / 2 - w / 2, vw - w - M));
    tip.style.left = Math.round(left) + 'px'; tip.style.top = Math.round(top) + 'px';
  }
  function showTip(el, via) {
    clearTimeout(tipShowT); clearTimeout(tipHideT);
    if (tipFor === el) { if (via === 'focus') tipVia = via; return; }
    hideTip();
    const desc = el.getAttribute('data-tip') || '';
    const label = el.getAttribute('data-tip-label') || (el.innerText.trim() ? '' : el.getAttribute('aria-label') || '');
    if (!desc && !label) return;
    const tip = $('tip');
    tip.replaceChildren(...[label ? h('span', { class: 'tip-l', 'aria-hidden': 'true' }, label) : null, desc ? h('span', { id: 'tipD' }, desc) : null].filter(Boolean));
    tip.classList.toggle('two', !!(label && desc));
    if (desc) { const db = el.getAttribute('aria-describedby'); el.setAttribute('data-tip-db', db || ''); el.setAttribute('aria-describedby', (db ? db + ' ' : '') + 'tipD'); }
    tipFor = el; tipVia = via; tip.hidden = false; placeTip();
  }
  function hideTip() {
    clearTimeout(tipShowT); clearTimeout(tipHideT);
    const el = tipFor, tip = $('tip'); tipFor = null; tipVia = null;
    if (tip && !tip.hidden) { tip.hidden = true; tip.replaceChildren(); }
    if (el && el.hasAttribute('data-tip-db')) { const db = el.getAttribute('data-tip-db'); if (db) el.setAttribute('aria-describedby', db); else el.removeAttribute('aria-describedby'); el.removeAttribute('data-tip-db'); }
  }
  function initTips() {
    const tip = $('tip');
    document.addEventListener('pointerover', (e) => {
      if (e.pointerType !== 'mouse') return;
      if (tip.contains(e.target)) { clearTimeout(tipHideT); return; }
      const el = tipTarget(e.target);
      if (el && el === tipFor) { clearTimeout(tipHideT); return; }
      clearTimeout(tipShowT);
      if (el) tipShowT = setTimeout(() => { if (el.isConnected && el.matches(':hover')) showTip(el, 'hover'); }, 500);
    });
    document.addEventListener('pointerout', (e) => {
      if (e.pointerType !== 'mouse') return;
      const to = e.relatedTarget, el = tipTarget(e.target) || (tip.contains(e.target) ? tipFor : null);
      if (!el || (to && (el.contains(to) || tip.contains(to)))) return;
      clearTimeout(tipShowT);
      // Kurz warten, damit der Zeiger auf die Kurzinfo wechseln kann (WCAG 1.4.13); bei Tastaturfokus bleibt sie stehen
      if (tipFor === el && tipVia === 'hover') tipHideT = setTimeout(hideTip, 150);
    });
    document.addEventListener('focusin', (e) => { const el = tipTarget(e.target); if (el && el === e.target && el.matches(':focus-visible') && Date.now() - tabAt < 400) showTip(el, 'focus'); else if (tipFor && tipFor !== el) hideTip(); });
    document.addEventListener('focusout', (e) => { if (tipFor && e.target === tipFor) hideTip(); });
    // Kurzinfo bei Fokus nur nach Tab (Tastaturnavigation), nie bei programmatisch zurückgesetztem Fokus, etwa nach einem Dialog
    document.addEventListener('keydown', (e) => { if (e.key === 'Tab') tabAt = Date.now(); }, true);
    document.addEventListener('pointerdown', () => { tabAt = 0; if (tipFor) hideTip(); }, true);
    // Escape schliesst zuerst nur die Kurzinfo: das Ereignis geht nicht weiter an Werkzeugleiste, Menü oder Dialog
    document.addEventListener('keydown', (e) => {
      if (!tipFor) return;
      if (e.key === 'Escape') { const shown = !$('tip').hidden; hideTip(); if (shown) { e.stopPropagation(); e.preventDefault(); } return; }
      if (e.key !== 'Tab' && e.key !== 'Shift' && tipFor.matches('select, input[type="number"]')) hideTip();
    }, true);
    document.addEventListener('scroll', () => placeTip(), true);
    window.addEventListener('resize', () => placeTip());
  }
