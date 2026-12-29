  function init() {
    const nav = (navigator.language || 'de').slice(0, 2).toLowerCase();
    S.lang = ['de', 'fr', 'it'].includes(nav) ? nav : 'de'; DP.i18n.set(S.lang);
    $('sessionChip').addEventListener('click', sessionDialog);
    $('clearBtn').addEventListener('click', confirmClear);
    $('skip').addEventListener('click', () => $('view').focus());
    $('file').addEventListener('change', (e) => { const f = Array.from(e.target.files); e.target.value = ''; addFiles(f); });
    // Neue Fassung eines bestimmten Dokuments; Profildatei
    $('verFile').addEventListener('change', (e) => { const f = Array.from(e.target.files); e.target.value = ''; const v = verFor; verFor = null; if (f.length && v) addFiles(f.slice(0, 1), false, { versionOf: v.id, focus: v.focus }); });
    $('profFile').addEventListener('change', (e) => { const f = Array.from(e.target.files); e.target.value = ''; if (f.length) loadProfileFile(f[0], f.slice(1)); });
    $('dlg').addEventListener('click', (e) => { if (e.target === $('dlg')) $('dlg').close(); });
    $('menuBtn').addEventListener('click', () => setMenu(!menuOpen));
    initTips();
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && menuOpen) { e.preventDefault(); setMenu(false, true); }
      else if (e.key === 'Escape' && S.tb && !$('dlg').open) { e.preventDefault(); closeTb(true); }
    });
    // Klick ausserhalb schliesst die Werkzeugleiste an der Textstelle
    document.addEventListener('click', (e) => { if (S.tb && e.target.isConnected && !e.target.closest('.dv-tb, .chg')) closeTb(false); });
    $('brandBtn').addEventListener('click', () => go('docs'));
    window.addEventListener('resize', () => { layoutMargin(); placeTb(false); railDraw(); });
    // Tastenkürzel der Prüfung; Übersicht am Rand und Verbindungslinie folgen dem Rollen
    document.addEventListener('keydown', onKey);
    $('view').addEventListener('scroll', onViewScroll, { passive: true });
    // Ganzes Fenster als Ablage: Zieht jemand eine Datei über die Seite «Dokumente», hebt sich die Ablagefläche hervor
    const dragFiles = (e) => e.dataTransfer && Array.from(e.dataTransfer.types || []).includes('Files');
    const dropOver = (on) => { const d = $('drop'); if (d) d.classList.toggle('over', on); };
    window.addEventListener('dragenter', (e) => { if (S.route === 'docs' && dragFiles(e)) dropOver(true); });
    window.addEventListener('dragover', (e) => { if (S.route === 'docs' && dragFiles(e)) dropOver(true); });
    window.addEventListener('dragleave', (e) => { if (!e.relatedTarget) dropOver(false); });
    window.addEventListener('drop', () => dropOver(false), true);
    document.addEventListener('click', (e) => { if (menuOpen && !e.composedPath().includes($('topbar'))) setMenu(false); });
    $('topbar').addEventListener('focusout', (e) => { if (menuOpen && e.relatedTarget && !$('topbar').contains(e.relatedTarget)) setMenu(false); });
    // Dateien, die neben die Ablagefläche fallen, öffnet der Browser sonst als Seite
    window.addEventListener('dragover', (e) => e.preventDefault());
    window.addEventListener('drop', (e) => { e.preventDefault(); if (e.dataTransfer && e.dataTransfer.files.length && !e.target.closest('#drop')) { if (S.route !== 'docs') go('docs'); addFiles(e.dataTransfer.files); } });
    render();
    // Zurück-Cache des Browsers (bfcache): Wer die Seite verlässt und mit «Zurück» wiederkommt, findet keine Dokumente mehr vor.
    // Beim Verlassen wird geleert; kommt die Seite trotzdem aus dem Cache zurück, lädt sie neu.
    window.addEventListener('pagehide', (e) => { if (e.persisted) dropAll(); });
    // Schliessen, Neuladen, Verlassen: Der Browser fragt nach, solange Entscheide nicht exportiert sind (Text des Browsers, nicht gestaltbar).
    // Verwirft der Browser einen Tab im Hintergrund (schlafende Tabs), fragt er nicht; die Anleitung rät, vor Pausen zu exportieren.
    window.addEventListener('beforeunload', (e) => { if (!unexported()) return; e.preventDefault(); e.returnValue = ''; });
    window.addEventListener('pageshow', (e) => { if (e.persisted) location.reload(); });
    // Offline-Ausgabe: keine KI, Speichern immer über den Browser; die Schnittstelle zu Claude wird gar nicht erst abgefragt
    if (DP.offline) { S.aiAvail = false; S.dlAvail = true; startUpdateCheck(); return; }
    DP.ai.getSample().then(s => { S.aiAvail = !!s; if (!s) render(); });
    DP.ai.getDownloads().then(d => { if (globalThis.claude) { S.dlAvail = !!d; if (!d) render(); } });
  }
  DP.ui = { init, render, go, setLang, addFiles, reportBlocks, stOf, msgOf, recheckOf, feedbackEntries, loadProfileFile, annotItems,
    // Testhaken: Marken der Übersicht am Rand (Kennung, Höhe in px ab Oberkante) und Rückgängig-Stapel
    rail: () => RAIL && RAIL.yOf ? RAIL.marks.map(m => ({ id: m.f.id, y: Math.floor(RAIL.yOf(m.fr) / 3) * 3 + 1.5, done: m.done })) : null,
    undoDepth: () => undoStack.length,
    findings: (d) => findingsOf(d || docById(S.cur)),
    fixedText: (i, d) => { d = d || docById(S.cur); return fixedText(d, i, findingsOf(d)); } };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
