  /* ---------- Bausteine ---------- */
  function h(tag, props, ...kids) {
    const svg = SVG_TAGS.has(tag);
    const el = svg ? document.createElementNS(SVGNS, tag) : document.createElement(tag);
    for (const k in props || {}) {
      const v = props[k];
      if (v == null || v === false) continue;
      if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
      else if (k === 'style') for (const p in v) el.style.setProperty(p, v[p]);
      else if (!svg && (k === 'checked' || k === 'disabled' || k === 'selected' || k === 'hidden' || k === 'open')) el[k] = !!v;
      else if (k === 'value') el.value = v;
      else el.setAttribute(k, v === true ? '' : v);
    }
    add(el, kids);
    return el;
  }
  function app(el, ...kids) { add(el, kids); return el; }
  function add(el, kids) { for (const c of kids) { if (c == null || c === false) continue; if (Array.isArray(c)) add(el, c); else el.append(c.nodeType ? c : String(c)); } }
  /** Strich-Icon (Lucide, 24 × 24); das Innere stammt unverändert aus dem Build (window.DP_ICONS). */
  function icon(name, cls) {
    const s = h('svg', { class: 'ic' + (cls ? ' ' + cls : ''), viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', 'stroke-width': '1.5', 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true', focusable: 'false' });
    s.innerHTML = ICONS[name] || '';
    return s;
  }
  const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
  const $ = (id) => document.getElementById(id);
  const docById = (id) => S.docs.find(d => d.id === id);
  const SEV_ICON = { error: 'error_fill', warn: 'warning_fill', info: 'info_fill' };
  const CAT_ICON = { formal: 'assignment_turned_in', struct: 'account_tree', lang: 'spellcheck', typo: 'format_quote', refs: 'link', tech: 'accessibility_new', quality: 'psychology', trans: 'translate' };
  const FMT_ICON = { docx: 'article', pdf: 'picture_as_pdf', pptx: 'slideshow' };
  const SEV_ORDER = { error: 0, warn: 1, info: 2 };

  function btn(label, opts) {
    opts = opts || {};
    return h('button', { type: 'button', class: 'btn ' + (opts.kind || ''), onclick: opts.onclick, disabled: opts.disabled, 'data-fid': opts.fid, 'aria-label': opts.aria, 'data-tip': opts.tip }, opts.icon ? icon(opts.icon, 'sm') : null, label);
  }
  function iconBtn(name, label, onclick, opts) {
    opts = opts || {};
    // Kurzinfo statt title: zeigt den Namen sichtbar an, die Beschreibung (opts.tip) kommt über aria-describedby dazu
    return h('button', { type: 'button', class: 'icon-btn ' + (opts.kind || ''), 'aria-label': label, 'data-tip': opts.tip || '', onclick, 'data-fid': opts.fid, disabled: opts.disabled }, icon(name));
  }
  function toggle(label, checked, onchange, fid, opts) {
    const id = 'sw-' + fid;
    return h('label', { class: 'switch', for: id }, h('input', { type: 'checkbox', id, checked, onchange: (e) => onchange(e.target.checked), 'data-fid': fid, 'aria-label': opts && opts.aria, 'data-tip': opts && opts.tip }), opts && opts.hide ? null : h('span', null, label));
  }
  /** Ruhige, unbestimmte Fortschrittsanzeige. */
  function progress(label) {
    return h('div', { class: 'progress', role: 'progressbar', 'aria-label': label }, h('span', { class: 'progress-bar' }));
  }
  /** Höchstens eine Meldung: eine neue ersetzt die sichtbare, derselbe Text startet nur deren Zeitgeber neu. */
  let snackEl = null, snackTimer = null;
  function clearSnack() { clearTimeout(snackTimer); snackEl = null; $('snacks').replaceChildren(); }
  /** action: {label, run} oder eine Liste davon (höchstens zwei Schaltflächen). */
  function snack(text, action) {
    const host = $('snacks');
    const acts = action ? [].concat(action) : [];
    const ms = acts.length > 1 ? 9000 : acts.length ? 7000 : 4500;
    if (snackEl && snackEl.isConnected && !acts.length && !snackEl.dataset.action && snackEl.dataset.text === text) {
      clearTimeout(snackTimer); snackTimer = setTimeout(snackEl.closeSnack, ms); return;
    }
    clearSnack();
    const el = h('div', { class: 'snack', 'data-text': text, 'data-action': acts.length ? '1' : null }, h('span', null, text));
    const close = () => { if (!el.isConnected) return; el.classList.add('out'); setTimeout(() => { el.remove(); if (snackEl === el) snackEl = null; }, 200); };
    el.closeSnack = close;
    for (const a of acts) app(el, h('button', { type: 'button', class: 'btn text sm', 'data-fid': a.fid, onclick: () => { close(); a.run(); } }, a.label));
    host.append(el); snackEl = el;
    snackTimer = setTimeout(close, ms);
  }
  /** Modaler Dialog. back: Fokusziele (data-fid oder #id), wenn der Dialog mit Escape schliesst und das auslösende Element
      nicht mehr bedienbar ist (etwa ein verstecktes Dateifeld); ohne Angabe der Inhaltsbereich. */
  function dialog(build, back) {
    hideTip();
    const d = $('dlg');
    d.replaceChildren();
    const opener = document.activeElement, close = () => { if (d.open) d.close(); };
    build(d, close);
    if (!d.open) {
      d.showModal();
      const usable = (el) => el && el.isConnected && el !== document.body && !el.disabled && el.getClientRects().length > 0;
      const fromOpener = usable(opener) && opener !== $('view');
      d.addEventListener('close', () => setTimeout(() => {
        if (d.open) return;
        const a = document.activeElement, moved = a && a !== document.body && a.isConnected && !d.contains(a);
        // Eine Schaltfläche im Dialog hat den Fokus schon gesetzt (etwa «Abbrechen» → zurück zum Auslöser)
        if (moved && ((fromOpener && a === opener) || (!fromOpener && !back))) return;
        if (moved && a !== $('view')) return;
        if (fromOpener) { opener.focus({ preventScroll: true }); return; }
        applyFocus([].concat(back || [], '#view'), true);
      }), { once: true });
    }
    const f = d.querySelector('[data-autofocus]') || d.querySelector('button');
    if (f) f.focus();
    return close;
  }

