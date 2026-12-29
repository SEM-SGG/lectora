  /* ---------- Ansicht: Kriterien ---------- */
  /** Prüfparameter mit abweichendem Wert, in Katalogreihenfolge; active: nur solche eingeschalteter Kriterien. */
  function changedParams(active) { const o = S.settings.params || {}; return R.PARAMS.filter(p => p.id in o && o[p.id] !== p.def && !(active && S.settings.off.has(p.crit))); }
  const parVal = (p, v) => num(v) + ' ' + t('par.unit.' + p.unit);
  const parFid = (p) => 'par-' + p.id.replace('.', '-');
  /** Wert übernehmen: prüfen, auf die Schrittweite runden, in die Grenzen setzen, Prüfungen neu ausführen, Rückmeldung als Meldung. */
  function setParam(p, raw, focusFid) {
    const o = S.settings.params, before = R.resolveParams(S.settings);
    const str = String(raw == null ? '' : raw).trim(), n = Number(str.replace(/[\s\u00a0\u202f’']/g, '').replace(',', '.'));
    let v = R.clampParam(p, str), msg = null;
    if (!str || !Number.isFinite(n)) msg = t('par.invalid', { v: parVal(p, p.def) });
    // Die Warnschwelle der Satzlänge liegt nie unter der Hinweisschwelle
    const lo = p.id === 'L01.warn' ? Math.max(p.min, before['L01.note']) : p.min;
    if (v < lo) v = lo;
    // Innerhalb der Grenzen, aber nicht auf der Schrittweite: gerundet, nicht begrenzt
    if (!msg && n !== v) msg = n >= lo && n <= p.max ? t('par.rounded', { step: num(p.step), v: parVal(p, v) }) : t('par.clamped', { min: num(lo), max: num(p.max), v: parVal(p, v) });
    if (v === p.def) delete o[p.id]; else o[p.id] = v;
    let raised = null;
    if (p.id === 'L01.note' && v > before['L01.warn']) {
      const w = R.PARAM_BY_ID['L01.warn']; if (v === w.def) delete o[w.id]; else o[w.id] = v;
      raised = t('par.raised', { old: parVal(w, before['L01.warn']), v: parVal(w, v) });
    }
    const after = R.resolveParams(S.settings), changed = R.PARAMS.some(q => after[q.id] !== before[q.id]);
    if (changed) rerunAll();
    if (focusFid) S.focus = [focusFid];
    render();
    const main = msg || (changed ? t('par.applied', { label: t('par.' + p.id), v: parVal(p, v) }) : null);
    if (main || raised) snack([main, raised].filter(Boolean).join(' '));
  }
  function paramRow(c, p) {
    const o = S.settings.params, val = p.id in o ? o[p.id] : p.def, changed = val !== p.def, off = S.settings.off.has(c.id);
    const fid = parFid(p), uid = fid + '-u', did = fid + '-d', lbl = t('par.' + p.id);
    const min = p.id === 'L01.warn' ? Math.max(p.min, R.resolveParams(S.settings)['L01.note']) : p.min;
    // Übernehmen bei Enter sofort; bei change (Verlassen des Felds, Pfeile) erst nach dem Fokuswechsel, damit Tab nicht im Feld hängen bleibt
    const input = h('input', { type: 'number', id: fid, 'data-fid': fid, inputmode: 'numeric', min, max: p.max, step: p.step, value: String(val), disabled: off,
      'aria-describedby': uid + (changed ? ' ' + did : ''),
      onkeydown: (e) => { if (e.key === 'Enter') { e.preventDefault(); setParam(p, input.value, fid); } },
      onchange: () => { const v = input.value; setTimeout(() => setParam(p, v, null), 0); } });
    return h('div', { class: 'par' + (changed ? ' changed' : '') },
      h('label', { for: fid }, lbl),
      h('span', { class: 'par-in' }, input, h('span', { class: 'par-unit', id: uid }, t('par.unit.' + p.unit))),
      changed ? h('span', { class: 'par-state' }, h('span', { class: 'tag par-tag' }, t('par.changed')), h('span', { class: 'help', id: did }, t('par.def', { v: num(p.def) })),
        iconBtn('undo', t('par.reset', { label: c.id + ' ' + lbl }), () => setParam(p, String(p.def), fid), { kind: 'flat', fid: 'parrst-' + fid.slice(4), tip: t('tip.parReset', { v: parVal(p, p.def) }), disabled: off })) : null);
  }
  function critSection(key, icn, title, meta, body) {
    const open = S.critOpen.has(key), bid = 'ccb-' + key;
    return h('section', { class: 'card crit-cat cat-' + key + (open ? ' open' : ''), 'aria-labelledby': 'cc-' + key },
      h('h2', { class: 'crit-h' }, h('button', { type: 'button', class: 'crit-dis', id: 'cc-' + key, 'data-fid': 'cc-' + key, 'aria-expanded': String(open), 'aria-controls': bid,
        onclick: () => { if (S.critOpen.has(key)) S.critOpen.delete(key); else S.critOpen.add(key); render(); } },
        h('span', { class: 'ico', 'aria-hidden': 'true' }, icon(icn)), h('span', { class: 'crit-name' }, key === 'quality' || key === 'trans' ? h('span', { class: 'swatch ' + (key === 'quality' ? 'acc-ai' : 'acc-cmp'), 'aria-hidden': 'true' }) : null, title), meta ? h('span', { class: 'crit-sum' }, meta) : null, icon('expand_more', 'chev'))),
      h('div', { class: 'crit-body', id: bid, hidden: !open }, body));
  }
  /** Rückmeldung zu den eigenen Erlassen: Zahl der gültigen Zeilen, ungültige Zeilen mit Grund. */
  function actsCount() {
    if (!S.settings.actsText.trim()) return [t('crit.custom.acts.none')];
    const r = DP.erlasse.parseCustom(S.settings.actsText), out = [tn('crit.custom.acts.n', r.valid)];
    if (r.invalid.length) {
      const list = r.invalid.slice(0, 6).map(x => t('crit.custom.acts.line', { n: x.line, why: t('crit.custom.acts.why.' + x.why) })).join(', ') + (r.invalid.length > 6 ? ', …' : '');
      out.push(' ', h('span', { class: 'acts-bad' }, icon('warning_fill', 'sm'), tn('crit.custom.acts.bad', r.invalid.length, { list })));
    }
    return out;
  }
  function viewCriteria() {
    const page = h('div', { class: 'page' });
    const total = R.CATALOG.length, on = total - S.settings.off.size, chp = changedParams(), keys = R.CATS.concat('custom');
    app(page, h('header', { class: 'page-head' }, h('h1', null, t('crit.h')), h('p', { class: 'lead' }, t('crit.lead')), h('p', { class: 'help', id: 'critCount' }, t('crit.count', { on, all: total }))));
    app(page, profileBand());
    if (DP.offline) app(page, h('div', { class: 'notice plain', 'data-fid': 'crit-ai-off' }, icon('cloud_off'), h('span', null, t('crit.ai.off'))));
    const faN = {}; for (const e of faList()) faN[e.f.crit] = (faN[e.f.crit] || 0) + 1;
    const all = keys.every(k => S.critOpen.has(k)), none = !keys.some(k => S.critOpen.has(k));
    app(page, h('div', { class: 'crit-tools' },
      btn(t('crit.expandAll'), { kind: 'outlined sm', icon: 'unfold_more', fid: 'crit-open-all', tip: t('tip.openAll'), disabled: all, onclick: () => { S.critOpen = new Set(keys); S.focus = 'crit-close-all'; render(); } }),
      btn(t('crit.collapseAll'), { kind: 'outlined sm', icon: 'unfold_less', fid: 'crit-close-all', tip: t('tip.closeAll'), disabled: none, onclick: () => { S.critOpen = new Set(); S.focus = 'crit-open-all'; render(); } }),
      h('span', { class: 'grow' }),
      btn(t('par.resetAll'), { kind: 'text sm', icon: 'undo', fid: 'par-reset-all', tip: t('tip.parAll'), disabled: !chp.length, onclick: () => { S.settings.params = {}; rerunAll(); S.focus = 'crit-open-all'; render(); snack(t('par.resetAll.done')); } })));
    const secs = h('div', { class: 'crit-list' });
    for (const k of R.CATS) {
      const list = R.CATALOG.filter(x => x.cat === k), nOn = list.filter(x => !S.settings.off.has(x.id)).length;
      const changed = chp.some(p => R.BY_ID[p.crit].cat === k);
      const rows = list.map(c => {
        const only = [], ps = R.PARAMS.filter(p => p.crit === c.id);
        if (c.formats) only.push(c.formats.map(f => t('fmt.' + f)).join(', '));
        if (c.types) only.push(c.types.length === 1 ? t('type.' + c.types[0]) : null);
        if (c.langs) only.push(c.langs.map(l => cap(t('lang.' + l))).join(', '));
        return h('div', { class: 'crit' + (ps.length ? ' has-par' : '') },
          toggle('', !S.settings.off.has(c.id), (v) => { if (v) S.settings.off.delete(c.id); else S.settings.off.add(c.id); rerunAll(); render(); }, 'crit-' + c.id, { hide: true, aria: t('crit.on', { id: c.id, title: t('c.' + c.id + '.t') }), tip: t('tip.crit') }),
          h('div', { class: 'crit-t' }, t('c.' + c.id + '.t')),
          h('div', { class: 'crit-meta' }, h('span', { class: 'tag id' }, c.id), h('span', { class: 'tag sev-' + c.sev }, t('sev.' + c.sev)), c.ai ? h('span', { class: 'tag ai' }, h('span', { class: 'swatch acc-ai', 'aria-hidden': 'true' }), t('crit.tag.ai')) : null, c.cmp ? h('span', { class: 'tag cmp' }, h('span', { class: 'swatch acc-cmp', 'aria-hidden': 'true' }), t('crit.tag.cmp')) : null, only.filter(Boolean).map(o => h('span', { class: 'tag' }, t('crit.tag.only', { what: o }))),
            faN[c.id] ? h('span', { class: 'tag st-fa', 'data-fid': 'fan-crit-' + c.id }, icon('flag', 'sm'), tn('crit.fa', faN[c.id])) : null),
          h('div', { class: 'crit-d' }, critDesc(c.id)),
          ps.length ? h('div', { class: 'crit-params', role: 'group', 'aria-label': t('par.group', { id: c.id + ' ' + t('c.' + c.id + '.t') }) }, ps.map(p => paramRow(c, p))) : null);
      });
      const nFa = list.reduce((a, c) => a + (faN[c.id] || 0), 0);
      app(secs, critSection(k, CAT_ICON[k], t('cat.' + k), [t('crit.active', { a: nOn, b: list.length }), changed ? h('span', { class: 'tag par-tag' }, t('crit.changed')) : null, nFa ? h('span', { class: 'tag st-fa' }, icon('flag', 'sm'), tn('crit.fa', nFa)) : null], rows));
    }
    app(page, secs);
    app(secs, critSection('custom', 'edit', t('crit.custom.h'), null, [
      h('div', { class: 'field' }, h('label', { for: 'custAi' }, t('crit.custom.ai') + ' (Q07)'), h('textarea', { id: 'custAi', 'data-fid': 'custAi', placeholder: t('crit.custom.ai.ph'), oninput: (e) => { S.settings.custom = e.target.value; updateClear(); } }, S.settings.custom)),
      h('div', { class: 'field', style: { 'margin-top': 'var(--space-md)' } }, h('label', { for: 'custTerms' }, t('crit.custom.terms') + ' (T09)'), h('textarea', { id: 'custTerms', 'data-fid': 'custTerms', placeholder: t('crit.custom.terms.ph'), 'aria-describedby': 'termsHelp', oninput: (e) => { S.settings.termsText = e.target.value; updateClear(); }, onchange: () => { S.settings.terms = R.parseTerms(S.settings.termsText); rerunAll(); refreshChrome(); } }, S.settings.termsText), h('p', { class: 'help', id: 'termsHelp' }, t('crit.custom.terms.d'))),
      h('div', { class: 'field', style: { 'margin-top': 'var(--space-md)' } }, h('label', { for: 'custActs' }, t('crit.custom.acts') + ' (R04, X12)'),
        h('textarea', { id: 'custActs', 'data-fid': 'custActs', placeholder: t('crit.custom.acts.ph'), 'aria-describedby': 'actsHelp actsCount', spellcheck: 'false',
          oninput: (e) => { S.settings.actsText = e.target.value; const c = $('actsCount'); if (c) c.replaceChildren(...actsCount()); updateClear(); },
          onchange: () => { S.settings.acts = DP.erlasse.parseCustom(S.settings.actsText).acts; rerunAll(); refreshChrome(); } }, S.settings.actsText),
        h('p', { class: 'help', id: 'actsHelp' }, t('crit.custom.acts.d')),
        h('p', { class: 'help acts-count', id: 'actsCount', 'aria-live': 'polite' }, actsCount()))]));
    return page;
  }

