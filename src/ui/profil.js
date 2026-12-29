  /* ---------- Prüfprofil: Einstellungen als Datei auf der eigenen Festplatte ---------- */
  const PF = DP.profile;
  const profDefaultName = () => t('prof.name.def', { date: DP.i18n.date(new Date()) });
  const stdName = (p) => { const e = p && p.std && STD.find(x => x.id === p.std); return e ? e.names[S.lang] || e.names.de : p ? p.name : ''; };
  const profName = () => (S.profName != null ? S.profName : stdName(S.profile)).trim() || profDefaultName();
  /** Zustand für die Anzeige: aktives Profil (Name), geändert seit dem Laden bzw. Speichern, Abweichung vom Standard. */
  function profState() {
    const cur = PF.sig(S);
    return { p: S.profile, dirty: !!S.profile && cur !== S.profile.sig, std: cur === PF.defaultSig() };
  }
  function profStateNodes() {
    const st = profState();
    if (!st.p) return [h('span', null, t(st.std ? 'prof.none' : 'prof.none.chg'))];
    // Standardprofil: Name in der Sprache der Oberfläche
    const pname = stdName(st.p);
    return [h('span', null, t('prof.active'), ' ', h('b', { class: 'prof-name' }, pname)), ' ',
      st.dirty ? h('span', { class: 'tag par-tag', 'data-fid': 'prof-dirty' }, t('prof.changed')) : null,
      h('span', { class: 'help' }, t(st.dirty ? 'prof.state.dirty.' + st.p.how : 'prof.state.' + st.p.how))];
  }
  function profStateRefresh() { const el = $('profState'); if (el) el.replaceChildren(...profStateNodes()); }
  /**
   * Einziger Weg, eine Datei zu speichern (Word, Bericht, PDF und PowerPoint mit Kommentaren, Prüfprofil, Rückmeldung).
   * In Claude über die Downloads von Claude. In der Offline-Ausgabe (DP.offline) über eine blob:-Adresse und einen vorübergehenden
   * Link mit download-Attribut: die einzige Stelle mit einem solchen Link, und nur dort erreichbar. Sonst: Downloads fehlen.
   * Liefert 'saved', 'declined', 'failed' oder 'na' (keine Downloads).
   */
  /** blob:-Adressen der letzten Downloads: «Sitzung leeren» gibt sie sofort frei. */
  const BLOBS = new Set();
  function revokeBlobs() { for (const u of BLOBS) URL.revokeObjectURL(u); BLOBS.clear(); }
  async function saveFile(blob, filename) {
    if (DP.offline) {
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a'); a.href = url; a.download = filename; a.hidden = true;
      document.body.append(a); a.click(); a.remove();
      BLOBS.add(url); setTimeout(() => { URL.revokeObjectURL(url); BLOBS.delete(url); }, 60000);
      snack(t('exp.saved', { name: filename })); return 'saved';
    }
    const dl = await DP.ai.getDownloads();
    if (!dl) return 'na';
    try { await dl.save({ filename, data: blob }); snack(t('exp.saved', { name: filename })); return 'saved'; }
    catch (e) { const d = e && e.code === 'declined'; snack(t(d ? 'exp.declined' : 'exp.fail')); return d ? 'declined' : 'failed'; }
  }
  /** JSON-Datei speichern; ohne Downloads zeigt ein Dialog den Inhalt zum Kopieren (kein Download-Link). */
  async function saveJson(obj, filename, focus) {
    const text = JSON.stringify(obj, null, 2) + '\n';
    const r = await saveFile(new Blob([text], { type: 'application/json' }), filename);
    if (r === 'na') { copyDialog(text, filename, focus); return true; }
    return r === 'saved';
  }
  function copyDialog(text, filename, focus) {
    dialog((d, close) => {
      d.setAttribute('aria-labelledby', 'dlgTitle');
      const ta = h('textarea', { id: 'copyText', class: 'copy-text', readonly: true, rows: 10, spellcheck: 'false', 'aria-label': filename }, text);
      const copy = () => navigator.clipboard.writeText(text).then(() => snack(t('prof.copy.done')), () => { ta.focus(); ta.select(); snack(t('prof.copy.fail')); });
      app(d, h('div', { class: 'dlg-body' }, h('h2', { id: 'dlgTitle' }, t('prof.copy.t')), h('p', null, t('prof.copy.d', { name: filename })), ta),
        h('div', { class: 'dlg-actions' }, h('button', { type: 'button', class: 'btn text', 'data-fid': 'copy-close', onclick: () => { close(); if (focus) applyFocus([focus], false); } }, t('btn.close')),
          h('button', { type: 'button', class: 'btn', 'data-fid': 'copy-go', 'data-autofocus': true, onclick: copy }, icon('content_copy', 'sm'), t('prof.copy.btn'))));
    });
  }
  async function saveProfile() {
    const name = profName(), obj = PF.build(S, name);
    if (await saveJson(obj, PF.fileName(name), 'prof-save')) { S.profile = { name, sig: PF.sig(S), how: 'saved' }; S.profName = null; S.focus = ['prof-save']; render(); }
  }
  /** Profildatei lesen, prüfen und nach Rückfrage übernehmen. rest: weitere gleichzeitig abgelegte Profile (übergangen). */
  async function loadProfileFile(file, rest) {
    if (rest && rest.length) snack(t('prof.many', { list: rest.map(f => f.name).join(', ') }));
    let text;
    if (file.size > PF.MAX_BYTES) { snack(t('prof.err.size', { name: file.name })); return; }
    try { text = await file.text(); } catch (e) { snack(t('prof.err.read', { name: file.name })); return; }
    const r = PF.parse(text);
    if (!r.ok) { snack(t('prof.err.' + r.err, { name: file.name })); return; }
    confirmProfile(r, file.name);
  }
  function confirmProfile(r, fileName, back) {
    back = back || 'prof-load';
    const P = r.profile, s = P.settings, rep = r.report, F = (k) => t('prof.field.' + k);
    const nTerms = R.parseTerms(s.terms).length, nActs = DP.erlasse ? DP.erlasse.parseCustom(s.acts).valid : 0;
    const li = (txt, ic) => h('li', null, icon(ic || 'check', 'sm'), h('span', null, txt));
    const what = [
      li(tn('prof.dlg.off', s.off.length)), li(tn('prof.dlg.par', Object.keys(s.params).length)), li(tn('prof.dlg.terms', nTerms)), li(tn('prof.dlg.acts', nActs)),
      li(t(s.custom.trim() ? 'prof.dlg.custom.yes' : 'prof.dlg.custom.no')), li(t('prof.dlg.author', { v: s.author.trim() || 'Lectora' })), li(t(s.comments ? 'prof.dlg.comments.on' : 'prof.dlg.comments.off'))];
    const ign = [];
    if (rep.unknownCrit.length) ign.push(li(tn('prof.dlg.ign.crit', rep.unknownCrit.length, { list: rep.unknownCrit.slice(0, 6).join(', ') }), 'info'));
    if (rep.unknownParam.length) ign.push(li(tn('prof.dlg.ign.par', rep.unknownParam.length, { list: rep.unknownParam.slice(0, 4).join(', ') }), 'info'));
    if (rep.clamped.length) ign.push(li(tn('prof.dlg.clamped', rep.clamped.length, { list: rep.clamped.map(k => k.split('.')[0] + ' ' + t('par.' + k)).join('; ') }), 'info'));
    if (rep.cut.length) ign.push(li(t('prof.dlg.cut', { list: rep.cut.map(F).join(', ') }), 'info'));
    if (rep.badField.length) ign.push(li(t('prof.dlg.bad', { list: rep.badField.map(F).join(', ') }), 'info'));
    const name = P.name || fileName.replace(/\.json$/i, '');
    dialog((d, close) => {
      d.setAttribute('aria-labelledby', 'dlgTitle');
      const meta = [[t('prof.dlg.name'), name], [t('prof.dlg.created'), P.created ? DP.i18n.date(new Date(P.created)) : '–'], [t('prof.dlg.ver'), P.lectora || '–']];
      app(d, h('div', { class: 'dlg-body prof-dlg' }, h('h2', { id: 'dlgTitle' }, t('prof.dlg.t')),
        h('dl', { class: 'prof-meta' }, meta.map(([k, v]) => [h('dt', null, k), h('dd', null, v)])),
        h('h3', null, t('prof.dlg.what')), h('ul', { class: 'prof-list' }, what),
        ign.length ? [h('h3', null, t('prof.dlg.ign')), h('ul', { class: 'prof-list ign' }, ign)] : null,
        rep.newer ? h('p', { class: 'help' }, t('prof.dlg.newer')) : null,
        h('p', null, t('prof.dlg.p'))),
        h('div', { class: 'dlg-actions' }, h('button', { type: 'button', class: 'btn text', 'data-fid': 'prof-cancel', 'data-autofocus': true, onclick: () => { close(); applyFocus([back], false); } }, t('btn.cancel')),
          h('button', { type: 'button', class: 'btn', 'data-fid': 'prof-apply', onclick: () => { close(); applyProfile(P, name, back); } }, t('prof.dlg.ok'))));
    }, [back, 'prof-load']);
  }
  function applyProfile(P, name, back) {
    PF.apply(S, P.settings);
    rerunAll();
    S.profile = { name, sig: PF.sig(S), how: 'loaded', std: P.std || null }; S.profName = null;
    S.focus = [S.route === 'criteria' ? (back || 'prof-load') : '#view'];
    render();
    snack(t('prof.applied', { name }));
  }
  /** Standardprofile der Sektion: beim Build aus profile/*.json eingebettet (window.DP_PROFILES), gelesen wie eine Profildatei. */
  const STD = Array.isArray(globalThis.DP_PROFILES) ? globalThis.DP_PROFILES : [];
  function loadStdProfile() {
    const sel = $('profStd'), e = sel && STD.find(x => x.id === sel.value); if (!e) return;
    S.profStd = e.id;
    const r = PF.parse(e.text);
    if (!r.ok) { snack(t('prof.err.' + r.err, { name: e.id })); return; }
    const name = e.names[S.lang] || e.names.de;
    r.profile.name = name; r.profile.std = e.id;
    confirmProfile(r, name, 'prof-std');
  }
  function profileBand() {
    const nameIn = h('input', { type: 'text', id: 'profName', 'data-fid': 'profName', maxlength: PF.LIMITS.name, autocomplete: 'off', value: profName(),
      oninput: (e) => { S.profName = e.target.value; updateClear(); } });
    return h('section', { class: 'card tight prof-band', id: 'profBand', 'aria-labelledby': 'profT' },
      h('div', { class: 'prof-main' },
        h('h2', { id: 'profT' }, icon('file_json', 'sm'), t('prof.h')),
        h('p', { class: 'prof-state', id: 'profState', 'aria-live': 'polite' }, profStateNodes()),
        h('p', { class: 'help' }, t('prof.d'))),
      h('div', { class: 'prof-acts' },
        h('div', { class: 'field' }, h('label', { for: 'profName' }, t('prof.name')), nameIn),
        h('div', { class: 'prof-btns' },
          btn(t('prof.save'), { kind: 'outlined', icon: 'save', fid: 'prof-save', tip: t('tip.profSave'), onclick: saveProfile }),
          btn(t('prof.load'), { kind: 'text', icon: 'folder_open', fid: 'prof-load', tip: t('tip.profLoad'), onclick: () => $('profFile').click() })),
        STD.length ? h('div', { class: 'prof-std' },
          h('div', { class: 'field' }, h('label', { for: 'profStd' }, t('prof.std.l')),
            h('select', { id: 'profStd', 'data-fid': 'profStd', onchange: (e) => { S.profStd = e.target.value; } },
              STD.map(x => h('option', { value: x.id, selected: (S.profStd || STD[0].id) === x.id }, x.names[S.lang] || x.names.de)))),
          btn(t('prof.std.btn'), { kind: 'text', icon: 'file_json', fid: 'prof-std', tip: t('tip.profStd'), onclick: loadStdProfile })) : null));
  }

