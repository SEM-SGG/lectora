  /* ---------- Hinweis auf eine neue Version (nur Offline-Ausgabe) ----------
     Das Ergebnis der Versionsabfrage (src/update.js) steht in UPD; die Antwort ist fremd und wird nur als Text gezeigt. Der Link geht
     immer an die feste Adresse der neusten Ausgabe. Auf GitHub Pages (WEB) ist dieselbe Datei über https geöffnet: dort lädt man die
     Seite neu, statt herunterzuladen. Ohne Antwort und bei einem Stand älter als 90 Tage: ruhiger Hinweis, im Repository nachzusehen.
     «Ausblenden» gilt bis zum Neuladen (nichts wird gespeichert). */
  const AGE_DAYS = 90;
  let UPD = null, updHidden = false;
  /** Datum JJJJ-MM-TT in der Schreibweise der Oberfläche («18. November 2026»); sonst unverändert. */
  const isoDate = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s || '') ? DP.i18n.date(new Date(s + 'T12:00:00Z')) : (s || '–');
  function buildAgeDays() {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(DP.buildDate || ''); if (!m) return 0;
    return Math.floor((Date.now() - Date.UTC(+m[1], +m[2] - 1, +m[3])) / 86400000);
  }
  function updBand() {
    const band = $('updBand'); if (!band) return;
    const newer = UPD && UPD.state === 'newer', old = UPD && UPD.state !== 'newer' && UPD.state !== 'current' && buildAgeDays() > AGE_DAYS;
    if (!DP.offline || updHidden || !(newer || old)) { if (!band.hidden) { band.hidden = true; band.replaceChildren(); } return; }
    const close = h('button', { type: 'button', class: 'icon-btn upd-x', 'data-fid': 'upd-close', 'aria-label': t('upd.close'), 'data-tip': '', onclick: () => { updHidden = true; updBand(); $('view').focus({ preventScroll: true }); } }, icon('close'));
    let text, act;
    if (newer) {
      const info = UPD.info;
      text = [h('b', null, t('upd.new', { v: info.version })), ' ', h('span', { class: 'upd-date' }, t('upd.date', { d: isoDate(info.date) })), ' ', h('span', { class: 'upd-note', lang: S.lang }, info.note[S.lang] || info.note.de)];
      act = WEB ? h('button', { type: 'button', class: 'btn text sm', 'data-fid': 'upd-reload', onclick: () => location.reload() }, icon('refresh', 'sm'), t('upd.reload'))
        : h('a', { class: 'btn text sm', 'data-fid': 'upd-dl', href: DOWNLOAD_URL, target: '_blank', rel: 'noopener noreferrer' }, icon('download', 'sm'), t('upd.dl'));
    } else {
      text = [h('span', null, t('upd.old', { d: isoDate(DP.buildDate) }))];
      act = h('a', { class: 'btn text sm', 'data-fid': 'upd-repo', href: RELEASE_URL, target: '_blank', rel: 'noopener noreferrer' }, icon('arrow_forward', 'sm'), t('upd.old.link'));
    }
    band.dataset.kind = newer ? 'newer' : 'old';
    band.setAttribute('aria-label', t('upd.region'));
    band.replaceChildren(h('span', { class: 'upd-ic', 'aria-hidden': 'true' }, icon('info', 'sm')), h('p', { class: 'upd-text' }, text), h('div', { class: 'upd-acts' }, act, close));
    band.hidden = false;
  }
  /** Versionsabfrage einmal je Start, nachdem die Seite bedienbar ist; ohne Modul (Ausgabe ohne Abfrage) nur der Altershinweis. */
  function startUpdateCheck() {
    if (!DP.offline) return;
    const done = (r) => { UPD = r; updBand(); };
    if (DP.updateCheck && DP.update && typeof DP.update.check === 'function') setTimeout(() => DP.update.check().then(done, () => done({ state: 'failed' })), 600);
    else done({ state: 'off' });
  }

