  /* ---------- Status: offen, angenommen, abgelehnt (Vorschläge) bzw. offen, ignoriert (Befunde ohne Vorschlag) ----------
     Gespeichert bleiben die beiden Merker accepted und dismissed; der Status leitet sich daraus ab. */
  function stOf(f) { return f.fix ? (f.dismissed ? 'rejected' : f.accepted ? 'accepted' : 'open') : (f.dismissed ? 'ignored' : 'open'); }
  /** st 'fa': ausgeblendet wie «Ignorieren» bzw. «Ablehnen» und als Fehlalarm markiert (f.fa, mit den dabei geltenden Parametern).
      Jeder andere Entscheid entfernt die Markierung. */
  function setSt(f, st) {
    f.accepted = st === 'accepted'; f.dismissed = st === 'rejected' || st === 'ignored' || st === 'fa';
    if (st === 'fa') { f.fa = true; f.faParams = R.paramValues(f.crit, S.settings); } else f.fa = false;
  }
  const posOf = (f) => (f.fix ? f.fix.start : f.start) || 0;
  const docOrder = (a, b) => (a.para == null ? -1 : a.para) - (b.para == null ? -1 : b.para) || posOf(a) - posOf(b);
  /** Fokusziele nach einem Entscheid, falls das Element verschwindet: die nächste offene Stelle in Dokumentreihenfolge.
      ctx: 'tb' (Werkzeugleiste im Text), 'm' (Randkarte) oder 'list' (Liste). */
  function nextFocus(f, ctx) {
    // Vergleich (paarweise und Synopse): die nächste Befundkarte auf dem Bildschirm, sonst die vorherige, sonst der Schalter darüber
    if (S.route === 'compare') {
      const cards = Array.from($('view').querySelectorAll('.find[data-id]')), k = cards.findIndex(c => c.dataset.id === f.id);
      const near = k < 0 ? cards : cards.slice(k + 1).concat(cards.slice(0, k).reverse());
      const out = [];
      for (const c of near) { const b = c.querySelector('button[data-fid]'); if (b) out.push(b.dataset.fid); if (out.length >= 3) break; }
      return out.concat('cmp-only');
    }
    const doc = docById(S.cur); if (!doc) return [];
    // In der Liste in der Reihenfolge der Liste (Kategorie, Schweregrad, Stelle), sonst in Dokumentreihenfolge
    const order = ctx === 'list' && S.view === 'list' ? kbOrder(doc) : docOrder;
    const list = shownOf(findingsOf(doc)).filter(x => x !== f && stOf(x) === 'open').sort(order);
    const n = list.find(x => order(x, f) > 0) || list[0];
    if (!n) return [];
    return ctx === 'tb' ? ['chg-' + n.id, 'm-acc-' + n.id, 'm-dis-' + n.id] : ctx === 'm' ? ['m-acc-' + n.id, 'm-dis-' + n.id, 'sel-' + n.id] : ['acc-' + n.id, 'dis-' + n.id];
  }
  /** Entscheid zu einem Befund; focus: data-fid, das danach den Fokus erhält; ctx: Herkunft (siehe nextFocus). */
  function decide(f, st, focus, ctx, next) {
    const touched = [f.para, paraOfId(S.sel), paraOfId(S.tb)];
    const before = snapOf(f), from = stOf(f);
    animPrep(f);
    // Zurücksetzen stellt nach einer Bearbeitung den ursprünglichen Vorschlag des Tools wieder her
    if (st === 'open' && f.fix && f.fix.orig != null) { f.fix.repl = f.fix.orig; delete f.fix.orig; }
    setSt(f, st); S.tb = null; S.sel = f.id;
    pushUndo([[f, before]]);
    animWant(f, from, stOf(f));
    // Tastenkürzel: danach ist der nächste offene Befund gewählt und im Bild
    if (next && kbGoto(next, touched)) { animRun(); }
    else { S.focus = [focus].concat(nextFocus(f, ctx)).filter(Boolean); update(touched); animRun(); }
    if (st === 'fa' || (!f.fix && st === 'ignored')) snack(t(st === 'fa' ? 'fd.fa.done' : 'fd.ignored'), { label: t('fd.undo'), fid: 'snack-undo', run: () => { setSt(f, 'open'); S.focus = [focus]; update([f.para]); } });
    else snack(t(f.fix ? 'st.done.' + st : 'fd.restored'));
  }
  /** Markierung als Fehlalarm entfernen; der Befund bleibt ausgeblendet. */
  function unmarkFa(f, focus) {
    f.fa = false; S.focus = [focus]; update([f.para]);
    snack(t('fd.fa.unmarked'), { label: t('fd.undo'), fid: 'snack-undo', run: () => { f.fa = true; f.dismissed = true; S.focus = [focus]; update([f.para]); } });
  }
  const stTag = (f) => { const st = stOf(f); if (st === 'open') return null;
    if (f.fa) return h('span', { class: 'tag st st-fa' }, icon('flag', 'sm'), t('st.fa'));
    return h('span', { class: 'tag st st-' + st }, st === 'accepted' ? icon('check', 'sm') : null, t('st.' + st)); };
  /** Etikett «Neu» der Nachprüfung (RC: Zuordnung des Dokuments in der Prüfansicht, sonst null). */
  let RC = null;
  const rcTag = (f) => RC && RC.fresh.has(f.id) ? h('span', { class: 'tag rc-new' }, t('rc.tag.new')) : null;
  /** Notiz zu einem Fehlalarm: eine Zeile, freiwillig, nur in Liste und aufgeklappter Randkarte. */
  function faNoteField(f, pre) {
    if (!f.fa) return null;
    const id = (pre || '') + 'fan-' + f.id;
    return h('div', { class: 'field fa-note' }, h('label', { for: id }, t('fd.fa.note')),
      h('input', { type: 'text', id, 'data-fid': id, maxlength: 140, autocomplete: 'off', value: f.faNote || '', placeholder: t('fd.fa.note.ph'), oninput: (e) => { f.faNote = e.target.value; } }));
  }
  /** Aktionen eines Befunds, gleich in Liste, Randspalte und Werkzeugleiste. */
  /** part: 'main' ohne Bearbeiten, 'edit' nur Bearbeiten, sonst alle. */
  function findActions(f, card, pre, part) {
    pre = pre || '';
    const st = stOf(f), out = [], ctx = pre ? 'm' : 'list';
    if (part !== 'edit') {
      if (f.fix) {
        if (st === 'open') out.push(
          btn(t('fd.accept'), { kind: 'text sm', icon: 'check', fid: pre + 'acc-' + f.id, tip: t('tip.accept'), onclick: () => decide(f, 'accepted', pre + 'rst-' + f.id, ctx) }),
          btn(t('fd.reject'), { kind: 'text sm', icon: 'close', fid: pre + 'rej-' + f.id, tip: t('tip.reject'), onclick: () => decide(f, 'rejected', pre + 'rst-' + f.id, ctx) }));
        else out.push(btn(t('fd.reset'), { kind: 'text sm', icon: 'undo', fid: pre + 'rst-' + f.id, tip: t('tip.reset'), onclick: () => decide(f, 'open', pre + 'acc-' + f.id, ctx) }));
      } else out.push(st === 'ignored'
        ? btn(t('fd.restore'), { kind: 'text sm', icon: 'undo', fid: pre + 'dis-' + f.id, tip: t('tip.restore'), onclick: () => decide(f, 'open', pre + 'dis-' + f.id, ctx) })
        : btn(t('fd.ignore'), { kind: 'text sm', icon: 'visibility_off', fid: pre + 'dis-' + f.id, tip: t('tip.ignore'), onclick: () => decide(f, 'ignored', pre + 'dis-' + f.id, ctx) }));
    }
    if (part !== 'main' && f.fix && st !== 'rejected' && card) out.push(btn(t('fd.edit'), { kind: 'text sm', icon: 'edit', fid: pre + 'edit-' + f.id, tip: t('tip.edit'), onclick: () => editFix(f, card, pre) }));
    // Fehlalarm melden: in der Liste neben «Ignorieren» bzw. «Ablehnen», in der Randspalte erst in der aufgeklappten Karte
    if (part !== 'main') {
      const back = pre + (f.fix ? 'rst-' : 'dis-') + f.id;
      if (st === 'open') out.push(btn(t('fd.fa'), { kind: 'text sm', icon: 'flag', fid: pre + 'fa-' + f.id, tip: t('tip.fa'), onclick: () => decide(f, 'fa', back, ctx) }));
      else if (f.fa) out.push(btn(t('fd.fa.unmark'), { kind: 'text sm', icon: 'flag_off', fid: pre + 'fau-' + f.id, tip: t('tip.faUnmark'), onclick: () => unmarkFa(f, back) }));
    }
    return out;
  }
  function findCard(f, doc, i, opts) {
    opts = opts || {};
    const st = stOf(f);
    const card = h('article', { class: 'find ' + f.sev + ' st-' + st + (f.dismissed ? ' dismissed' : '') + (S.sel === f.id ? ' sel' : ''), style: { '--i': i }, 'data-id': f.id });
    const top = h('div', { class: 'find-top' },
      h('span', { class: 'find-title' }, t('c.' + f.crit + '.t')),
      h('span', { class: 'tag id' }, f.crit),
      h('span', { class: 'tag sev-' + f.sev }, t('sev.' + f.sev)),
      f.source === 'ai' ? h('span', { class: 'tag ai' }, h('span', { class: 'swatch acc-ai', 'aria-hidden': 'true' }), t('src.ai')) : null,
      f.cmp && !opts.inCmp ? h('span', { class: 'tag cmp' }, h('span', { class: 'swatch acc-cmp', 'aria-hidden': 'true' }), t('src.compare')) : null, opts.pair || null, opts.inCmp ? null : rcTag(f), stTag(f));
    const bodyEl = h('div', null, top, h('p', { class: 'find-msg' }, msgOf(f)));
    if (!opts.inCmp) app(bodyEl, h('div', { class: 'find-loc' }, locOf(f, doc)));
    const q = quoteNode(f, doc); if (q) app(bodyEl, q);
    app(bodyEl, rwNote(f));
    if (f.hint) app(bodyEl, h('blockquote', { class: 'quote', lang: doc.lang }, h('span', { class: 'lbl' }, t('fd.suggest')), f.hint));
    if (f.bt) app(bodyEl, h('blockquote', { class: 'quote ref', lang: f.btLang || null }, h('span', { class: 'lbl' }, t('bt.col.plain')), f.bt));
    if (f.refPara && f.refPara.length && !opts.inCmp) {
      const rd = docById(f.refDoc);
      if (rd) app(bodyEl, h('blockquote', { class: 'quote ref', lang: rd.lang }, h('span', { class: 'lbl' }, t('fd.ref') + ' · ' + rd.name), clip(f.refPara.map(k => rd.paras[k].text).join(' '), 320)));
    }
    app(bodyEl, h('div', { class: 'find-actions' }, findActions(f, card), rwActs(f, doc, '')), faNoteField(f, ''));
    app(card, h('span', { class: 'sev-ico', 'aria-hidden': 'true' }, icon(SEV_ICON[f.sev], 'sm')), bodyEl);
    return card;
  }
  const clip = (s, n) => s.length > n ? s.slice(0, n - 1).trim() + '…' : s;
  function editFix(f, card, pre) {
    pre = pre || '';
    const acts = card.querySelector('.find-actions');
    if (card.querySelector('.edit-row')) return;
    const id = pre + 'fix-' + f.id;
    const input = h('input', { type: 'text', id, value: f.fix.repl, 'aria-label': t('fd.edit') });
    // Der ursprüngliche Vorschlag des Tools bleibt in fix.orig, damit «Zurücksetzen» ihn wiederherstellt
    const save = () => { const before = snapOf(f); if (input.value !== f.fix.repl && f.fix.orig == null) f.fix.orig = f.fix.repl; f.fix.repl = input.value; setSt(f, 'accepted'); pushUndo([[f, before]]); S.sel = f.id; S.focus = [pre + 'edit-' + f.id, pre + 'rst-' + f.id]; update([f.para]); snack(t('st.done.accepted')); };
    // Enter: preventDefault, sonst löst derselbe Tastendruck den Stift aus, der eben den Fokus erhalten hat
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); save(); } if (e.key === 'Escape') { e.stopPropagation(); S.focus = [pre + 'edit-' + f.id]; update([f.para]); } });
    acts.before(h('div', { class: 'edit-row' }, input, iconBtn('check', t('fd.accept'), save, { kind: 'tonal' })));
    layoutMargin(); placeTb();
    input.focus(); input.select();
  }

