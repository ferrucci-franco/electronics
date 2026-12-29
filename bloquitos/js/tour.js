/* Bloquitos — guided tour: a first diagram built by the student in about a minute (asked by Franco, 24/12/2026).
 *
 * Each step says one thing to do, shows where with a ring, and waits until it has been done in the app itself:
 * nothing is simulated apart, the app stays entirely usable meanwhile. « Le faire pour moi » does the step and
 * goes on. It opens in a tab of its own, so nothing of the user's is touched.
 *
 * It is offered once, on the very first visit (not when the page is opened by a link to a diagram or to an
 * example); after that it is in the menu, and at the address …/bloquitos/?tour=1. */
(function (root) {
  'use strict';
  const BQ = root.BQ, T = BQ.tour = {}, t = (...a) => BQ.t(...a), $ = (s) => document.querySelector(s), app = () => BQ.app, S = () => BQ.app.S;
  const esc = BQ.draw.esc;
  const LS = { get: (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* private mode */ } } };
  let on = false, at = 0, tab = null, timer = 0, doneAt = 0, card = null, rings = [], lastPos = '';

  const src = () => S().model.blocks.find((b) => b.type === 'src'), integ = () => S().model.blocks.find((b) => b.type === 'integ');
  const wired = () => { const a = src(), b = integ(); return !!(a && b && S().model.wires.some((w) => w.from[0] === a.id && w.to[0] === b.id)); };
  /** Rectangle on the screen of a place of the diagram, given in its coordinates. */
  const world = (x, y, w, h) => { const v = BQ.editor.view(), r = $('#diag').getBoundingClientRect(); return { left: r.left + v.x + x * v.k, top: r.top + v.y + y * v.k, width: w * v.k, height: h * v.k }; };
  const ofBlock = (b, d) => { const g = BQ.draw.geom(b); return world(g.x - d, g.y - d, g.w + 2 * d, g.h + 2 * d); };
  const ofPort = (p) => world(p.x - 11, p.y - 11, 22, 22);
  const el = (s) => { const e = $(s); if (!e || !e.getClientRects().length) return null; const r = e.getBoundingClientRect(); return { left: r.left, top: r.top, width: r.width, height: r.height }; };
  const SPOT = { x: 260, y: 100 };

  /* where: the places to show (the first one matters most to the card, which stays clear of them all).
   * done: has the user done it?  act: do it for the user. */
  const STEPS = [
    { k: 'place', where: () => {
      if (S().place) return [world(SPOT.x - 6, SPOT.y - 6, 72, 52)];
      if (S().family !== 'cont') return [el('#palFam [data-fam="cont"]')];
      return [el('#palStrip [data-pal="0"]')];
    }, done: () => !!integ(), act: () => app().edit(t('act_add'), () => { S().place = null; S().sel = [{ b: app().addBlock('integ', null, SPOT.x, SPOT.y).id }]; }, null, { hard: true }) },
    { k: 'wire', where: () => { const a = src(), b = integ(); return a && b ? [ofPort(BQ.draw.geom(a).outs[0]), ofPort(BQ.draw.geom(b).ins[0])] : []; },
      done: wired, act: () => app().edit(t('act_connect'), () => { S().connect = null; app().connect([src().id, 0], [integ().id, 0]); }) },
    { k: 'curve', enter: () => { if (!app().wide()) { S().sheet = 'min'; app().refresh(); } }, where: () => (app().wide() ? [el('#dock')] : [el('#plotsBtn') || el('#gT0') || el('#pbody')]),
      hold: () => !app().wide(),                                       // (the curve has just appeared: the user says when to go on)
     
      done: () => !app().wide() && S().tab === 'plots' && S().sheet !== 'min', info: () => app().wide(), act: () => { if (!app().wide()) app().action('showplots'); else if (S().lay.dock === 'off') app().setDock('show'); } },
    { k: 'block', enter: () => { if (!app().wide()) { S().sheet = 'min'; S().tab = 'bloc'; S().sel = []; app().refresh(); } else { S().sel = []; app().refresh(); } }, where: () => { const set = S().sel.length === 1 && S().sel[0].b === src().id ? el('#ctx [data-ctx=set]') : null; return [set && app().phone() ? set : ofBlock(src(), 8)]; },
      done: () => { const s = S(); return s.sel.length === 1 && s.sel[0].b === src().id && s.tab === 'bloc' && s.sheet !== 'min' && s.lay.panel; }, act: () => app().openBlock(src().id) },
    { k: 'value', enter: () => { T.v0 = src().p.after; const f = $('#pbody [data-bp="after"]'); if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); if (f) f.scrollIntoView({ block: 'center' }); }, where: () => { const f = $('#pbody [data-bp="after"]'); if (!f) return [ofBlock(src(), 8)]; return [el('#pbody [data-bp="after"]')]; },
      done: () => { const v = src().p.after; return String(v) !== String(T.v0) && !!app().run && !app().run.errors.length && !!app().run.res && document.activeElement !== $('#pbody [data-bp="after"]'); }, act: () => app().edit(t('act_edit'), () => { src().p.after = '3'; }, null, { hard: true }) },
    { k: 'tabs', info: () => true, where: () => [el('#tabs')] },
    { k: 'end', info: () => true, where: () => [el('.hdr [data-act="examples"]') || el('.menub')] },
  ];
  T.steps = STEPS.map((s) => s.k);
  T.state = () => ({ on, step: on ? STEPS[at].k : null, n: at });

  function model() {
    const A = app(), m = A.blank();
    m.name = t('tour_name'); m.sim.tEnd = '5';
    return m;
  }
  T.start = () => {
    const A = app(), s = S();
    T.invite(false); LS.set('bq.tour', '1');
    if (on) T.stop();
    A.closeModal();
    A.setPalette(true);                                  // (its first step is there)
    A.newTab(model());
    tab = A.tabs[A.tabIdx];
    const b = A.addBlock('src', { kind: 'echelon', t0: '1', before: '0', after: '1' }, 80, 100);
    b.name = 'u';
    s.family = 'src'; s.sheet = 'min'; s.tab = 'bloc'; s.sel = [];
    if (!s.lay.panel) { s.lay.panel = true; A.saveLay(); }
    if (A.wide() && (s.lay.dock === 'off' || s.lay.dock === 'max')) A.setDock('show');
    A.renderPalette(); A.changed({ hard: true });
    frame();
    on = true;
    card = document.createElement('div'); card.className = 'tour'; card.id = 'tour'; card.setAttribute('role', 'dialog'); card.setAttribute('aria-live', 'polite');
    card.addEventListener('click', onClick);
    document.body.appendChild(card);
    go(0);
    timer = setInterval(tick, 100);
  };
  /** The two blocks of the tour in view, at a size where a finger can take their ports. */
  function frame() {
    const r = $('#diag').getBoundingClientRect(), row = document.querySelector('.statrow'), top = (row ? row.getBoundingClientRect().bottom - r.top : 40) + 8;
    const k = Math.max(0.6, Math.min(1.5, (r.width - 40) / 300, (r.height - top - 20) / 110));
    // (on a phone the bar of the selected block stands at the bottom of the diagram)
    const bot = !app().wide() && S().sel.length ? r.height - 58 : r.height;
    BQ.editor.view({ k, x: r.width / 2 - 200 * k, y: (top + bot) / 2 - 120 * k });
  }
  T.stop = () => {
    if (!on) return;
    on = false; clearInterval(timer); timer = 0; tab = null;
    if (card) card.remove(); card = null;
    for (const q of rings) q.remove(); rings = []; lastPos = '';
  };
  function go(i) {
    at = i; doneAt = 0; lastPos = ''; card.classList.remove('ok');
    const s = STEPS[at];
    if (s.enter) s.enter();
    if (['block', 'wire', 'curve', 'value'].includes(s.k)) frame();
    render(); tick();
  }
  function next() { if (at + 1 >= STEPS.length) T.stop(); else go(at + 1); }
  function render() {
    if (!card) return;
    const s = STEPS[at], info = (s.info && s.info()) || (doneAt && s.hold && s.hold()), last = at === STEPS.length - 1;
    card.innerHTML = `<div class="tourh"><span class="tourn">${at + 1} / ${STEPS.length}</span><b>${esc(t('tour_' + s.k + '_t'))}</b><button type="button" class="updx" data-tour="stop" title="${esc(t('tour_quit'))}" aria-label="${esc(t('tour_quit'))}">✕</button></div>
      <p>${esc(t('tour_' + s.k + (((s.k === 'curve' || s.k === 'value') && !app().wide()) || (s.k === 'block' && app().phone()) ? '_m' : '')))}</p>
      <div class="tourb">${last ? `<button type="button" class="btn" data-tour="examples">${esc(t('tour_examples'))}</button><button type="button" class="btn pri" data-tour="stop">${esc(t('tour_finish'))}</button>` : info ? `<button type="button" class="btn pri" data-tour="next">${esc(t('tour_next'))}</button>` : `<button type="button" class="btn" data-tour="do">${esc(t('tour_do'))}</button>`}</div>`;
  }
  T.render = () => { render(); lastPos = ''; };
  function onClick(e) {
    const b = e.target.closest('[data-tour]');
    if (!b) return;
    const k = b.dataset.tour;
    // the second click of a double click, or a click while a step already done shows its green mark, does nothing: it
    // would do the step twice (two integrators), or go past the next card before it has been read
    if (e.detail > 1 || (k === 'do' && doneAt)) return;
    if (k === 'stop') T.stop();
    else if (k === 'examples') { T.stop(); app().action('examples'); }
    else if (k === 'next') next();
    else if (k === 'do') { if (document.activeElement && document.activeElement.blur) document.activeElement.blur(); STEPS[at].act(); tick(); }
  }
  function tick() {
    if (!on) return;
    // another diagram is shown, or what the step needs has been deleted: the tour gives way
    if (app().tabs[app().tabIdx] !== tab || !src() || (at > 0 && !integ()) || (at > 1 && !wired())) return T.stop();
    const s = STEPS[at];
    if (s.done && !doneAt && s.done()) { doneAt = Date.now(); card.classList.add('ok'); if (s.hold && s.hold()) { render(); lastPos = ''; } }
    const hold = !!(doneAt && s.hold && s.hold());
    if (doneAt && !hold && Date.now() - doneAt > 650) { card.classList.remove('ok'); return next(); }
    place((doneAt && !hold) || !$('#modal').hidden || !$('#menu').hidden ? [] : s.where().filter(Boolean));
  }
  /** The rings on what is to be touched, and the card where it hides none of it. */
  function place(rs) {
    while (rings.length < rs.length) { const q = document.createElement('div'); q.className = 'tourring'; document.body.appendChild(q); rings.push(q); }
    rings.forEach((q, i) => {
      const r = rs[i]; q.hidden = !r; if (!r) return;
      const d = 5; q.style.left = r.left - d + 'px'; q.style.top = r.top - d + 'px'; q.style.width = r.width + 2 * d + 'px'; q.style.height = r.height + 2 * d + 'px';
    });
    if (!rs.length && lastPos) return;                               // (the card stays where it was while there is nothing to show)
    const W = window.innerWidth, H = window.innerHeight, w = card.offsetWidth, h = card.offsetHeight, m = 10, a = rs[0] || { left: W / 2, top: H / 2, width: 0, height: 0 };
    const cx = Math.max(m, Math.min(W - w - m, a.left + a.width / 2 - w / 2)), cy = Math.max(m, Math.min(H - h - m, a.top + a.height / 2 - h / 2)), gap = 16;
    const cand = [[cx, a.top + a.height + gap], [cx, a.top - h - gap], [a.left + a.width + gap, cy], [a.left - w - gap, cy], [(W - w) / 2, m], [(W - w) / 2, H - h - m], [m, H - h - m], [W - w - m, m]];
    // the diagram is where the user works: the card may stand on it, but not on the blocks
    const busy = rs.concat(at < 4 ? S().model.blocks.map((b) => ofBlock(b, 14)) : [], at === 0 ? [world(SPOT.x - 10, SPOT.y - 20, 84, 80)] : []);
    const over = ([x, y]) => { let v = x < m - 1 || y < m - 1 || x + w > W - m + 1 || y + h > H - m + 1 ? 1e6 : 0; busy.forEach((r, i) => { const ox = Math.min(x + w, r.left + r.width + 6) - Math.max(x, r.left - 6), oy = Math.min(y + h, r.top + r.height + 6) - Math.max(y, r.top - 6); if (ox > 0 && oy > 0) v += ox * oy * (i < rs.length ? 10 : 1); }); return v; };
    let best = null, bv = Infinity;
    cand.forEach((c, i) => { const v = over(c) + i; if (v < bv) { bv = v; best = c; } });
    const x = Math.max(m, Math.min(W - w - m, best[0])), y = Math.max(m, Math.min(H - h - m, best[1])), pos = Math.round(x) + ',' + Math.round(y);
    if (pos !== lastPos) { lastPos = pos; card.style.left = x + 'px'; card.style.top = y + 'px'; card.classList.add('on'); }
  }

  /** The offer of the first visit. */
  T.invite = (yes) => {
    const old = $('#tourInvite'); if (old) old.remove();
    if (!yes) return;
    const q = document.createElement('div');
    q.id = 'tourInvite'; q.className = 'tour invite on';
    const fill = () => { q.innerHTML = `<div class="tourh"><b>${esc(t('tour_inv_t'))}</b></div><p>${esc(t('tour_inv'))}</p><div class="tourb"><button type="button" class="btn" data-tour="later">${esc(t('tour_later'))}</button><button type="button" class="btn pri" data-tour="start">${esc(t('tour_start'))}</button></div>`; };
    fill(); T.refill = fill;
    q.addEventListener('click', (e) => { const b = e.target.closest('[data-tour]'); if (!b) return; if (b.dataset.tour === 'start') T.start(); else { LS.set('bq.tour', '1'); T.invite(false); } });
    document.body.appendChild(q);
  };
  T.langChanged = () => { if ($('#tourInvite') && T.refill) T.refill(); if (on) T.render(); };
  T.seen = () => !!LS.get('bq.tour');
})(window);
