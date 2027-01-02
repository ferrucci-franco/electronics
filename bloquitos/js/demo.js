/* Bloquitos — the animated guide: one animation of about three minutes that shows the whole app (asked by Franco,
 * 29/12/2026, in place of the guided tour: « una sola animación, donde se explique todo, incluso esta parte de pdf »,
 * as in unditas.com, but spoken).
 *
 * It is not a recording. The real app runs in a frame (index.html?demo=1: nothing read from nor written to the
 * browser's storage, no new tab, no print dialog — js/app.js, js/report.js) and a script drives it: a drawn pointer
 * goes to a control, presses it, types. So it is always up to date with the app, in its language and its theme.
 * It breaks when a control it uses moves: tests/ui.check.js plays it to its end.
 *
 * One example all along, the mass on a spring (it shows the phase plane well). Seven chapters, each of a few
 * sentences. A sentence is a step: its text is shown under the frame, and, when its recording exists
 * (audio/demo/<lang>/<step>.mp3, listed in audio/demo/manifest.json by tools/demo-voice.js), it is spoken: the
 * step then lasts as long as the voice. A chapter can be jumped to: the frame is loaded anew and brought to the
 * state the chapter starts from. */
(function (root) {
  'use strict';
  const BQ = root.BQ, G = BQ.demo = {}, t = (...a) => BQ.t(...a), esc = BQ.draw.esc;
  const $ = (s, e) => (e || document).querySelector(s);
  const FW = 1240, FH = 680;                                   // the frame: the wide layout of the app, scaled to fit
  const CANCEL = { cancel: true };
  const st = { el: null, frame: null, run: 0, paused: false, speed: 1, voice: true, clips: new Set(), audio: null, at: 0, done: false, err: null };

  // ---------------------------------------------------------------------------------------------------
  // The driver: what a hand does, in the frame
  // ---------------------------------------------------------------------------------------------------
  function driver(id) {
    const W = st.frame.contentWindow, D = W.document, A = W.BQ.app, d = { W, D, A, tt: (...a) => W.BQ.t(...a) };
    const live = () => { if (id !== st.run) throw CANCEL; };
    d.wait = async (ms) => { let left = ms / st.speed; live(); while (left > 0) { const q = Math.min(40, left); await new Promise((r) => setTimeout(r, q)); live(); if (!st.paused) left -= q; } };
    d.until = async (f, ms) => { for (let i = 0; i < (ms || 8000) / 50; i++) { live(); if (f()) return true; await new Promise((r) => setTimeout(r, 50)); } throw new Error('demo: waited in vain for ' + f); };
    d.q = (s) => (typeof s === 'string' ? D.querySelector(s) : s);
    /** A control pressed without the pointer (to set a chapter up): waited for, a slow machine draws it a moment later. */
    d.hit = async (s) => { await d.until(() => d.q(s)); d.q(s).click(); };
    let ptr = D.getElementById('dmPtr');
    if (!ptr) { ptr = D.createElement('div'); ptr.id = 'dmPtr'; ptr.className = 'dm-ptr'; ptr.innerHTML = '<i></i><svg viewBox="0 0 24 24" width="30" height="30"><path d="M5 2.5v17l4.6-4.3 3 6.6 2.9-1.3-3-6.5h6.3z"/></svg>'; D.body.appendChild(ptr); ptr.style.transform = `translate(${FW * 0.55}px, ${FH * 0.45}px)`; }
    /** A place of the diagram, given in its own coordinates, on the screen. */
    d.world = (x, y) => { const v = W.BQ.editor.view(), r = D.getElementById('diag').getBoundingClientRect(); return { x: r.left + v.x + x * v.k, y: r.top + v.y + y * v.k }; };
    d.block = (b) => { const g = W.BQ.draw.geom(b); return d.world(g.x + g.w / 2, g.y + g.h / 2); };
    /* Brought into view by scrolling the lists of the frame that hold it, and nothing else: scrollIntoView and focus()
     * also scroll what is around the frame (the window of the guide cuts the frame: on an iPhone the frame slid away). */
    const show = (e) => {
      for (let n = e.parentElement; n && n !== D.documentElement; n = n.parentElement) {
        if (n.scrollHeight <= n.clientHeight + 1 || !/auto|scroll/.test(W.getComputedStyle(n).overflowY)) continue;
        const r = e.getBoundingClientRect(), q = n.getBoundingClientRect();
        if (r.top < q.top + 4) n.scrollTop -= q.top + 4 - r.top; else if (r.bottom > q.bottom - 4) n.scrollTop += Math.min(r.bottom - q.bottom + 4, r.top - q.top - 4);
      }
    };
    /** The caret in a field, without the keyboard of a phone and without anything scrolling. */
    const focus = (e) => { try { e.setAttribute('inputmode', 'none'); e.focus({ preventScroll: true }); } catch (er) { /* an old browser */ } };
    const at = (target) => {
      const e = typeof target === 'function' ? target() : d.q(target);
      if (!e) throw new Error('demo: nothing at ' + target);
      if (e.x != null) return { x: e.x, y: e.y, el: null };
      show(e);
      const r = e.getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + Math.min(r.height / 2, 60), el: e };
    };
    d.to = async (target, ms) => { await d.until(() => { try { return typeof target === 'function' ? target() : d.q(target); } catch (e) { return null; } }); const p = at(target); ms = ms || 620; ptr.style.transitionDuration = ms / st.speed + 'ms'; ptr.style.transform = `translate(${p.x}px, ${p.y}px)`; await d.wait(ms + 60); return p.el; };
    d.press = async () => { ptr.classList.add('down'); await d.wait(170); ptr.classList.remove('down'); };
    /** Go there and press; a real control is clicked (o.fake: only shown). */
    d.click = async (target, o) => { o = o || {}; const e = await d.to(target, o.ms); await d.press(); if (e && !o.fake) e.click(); await d.wait(o.after == null ? 420 : o.after); return e; };
    d.type = async (target, text, o) => {
      const e = d.q(target); o = o || {};
      focus(e);
      if (o.clear) { e.value = ''; e.dispatchEvent(new W.Event('input', { bubbles: true })); await d.wait(160); }
      for (const ch of text) { e.value += ch; e.dispatchEvent(new W.Event('input', { bubbles: true })); await d.wait(o.per || 55); }
      if (o.done) { e.dispatchEvent(new W.Event('change', { bubbles: true })); e.blur(); }
    };
    /** Typed in the sheet of the answers. */
    d.write = async (text) => { for (const ch of text) { D.execCommand('insertText', false, ch); await d.wait(38); } };
    d.caretEnd = async () => { const e = d.q('#ppDoc'); focus(e); const s = W.getSelection(); s.selectAllChildren(e); s.collapseToEnd(); await d.wait(80); };
    /** One sentence: shown, spoken when its recording exists, while `act` is done; it lasts until both are over. */
    d.step = async (key, act) => {
      live();
      const text = t('dm_' + key), t0 = Date.now(), said = say(key, text);
      if (act) await act();
      await said;
      const need = st.spoken ? 350 : (1500 + 50 * text.length) - (Date.now() - t0) * st.speed;
      if (need > 0) await d.wait(need);
    };
    return d;
  }
  function say(key, text) {
    caption(text);
    st.spoken = false;
    const a = st.audio;
    if (!a || !st.voice || st.speed !== 1 || !st.clips.has(key)) return Promise.resolve();
    st.spoken = true;
    const my = st.run;
    return new Promise((ok) => {
      const end = () => { a.onended = a.onerror = null; clearInterval(w); ok(); };
      const w = setInterval(() => { if (my !== st.run) { a.pause(); end(); } }, 100);
      a.onended = end; a.onerror = end;
      a.src = `audio/demo/${BQ.lang}/${key}.mp3`;
      // (a browser that lets no sound start without a touch: the sentence is only shown, and the button offers the voice)
      a.play().catch(() => { if (my === st.run) { st.spoken = false; st.voice = false; if (st.el) mark(); } end(); });
    });
  }
  /** The sentence under the frame. A new one fades in, blurred at first: the eye sees that the text has changed. */
  let capT = 0;
  const caption = (text) => {
    const c = $('.dm-cap', st.el);
    if (!c) return;
    clearTimeout(capT);
    if (st.speed !== 1 || !text || !c.textContent) { c.classList.remove('out'); c.textContent = text || ''; if (text && st.speed === 1) { c.classList.add('out'); void c.offsetWidth; c.classList.remove('out'); } return; }
    c.classList.add('out');
    capT = setTimeout(() => { if (c.isConnected) { c.textContent = text; void c.offsetWidth; c.classList.remove('out'); } }, 230);
  };

  // ---------------------------------------------------------------------------------------------------
  // The script
  // ---------------------------------------------------------------------------------------------------
  const ex = (d, id) => d.W.BQ.examples.list().find((e) => e.id === id).build();
  const blockOf = (d, f) => d.A.S.model.blocks.find(f);
  const view1 = (d) => { const r = d.D.getElementById('diag').getBoundingClientRect(), k = 1.5; d.W.BQ.editor.view({ k, x: r.width / 2 - 215 * k, y: r.height / 2 - 118 * k }); };
  const first = (d) => { const A = d.A, m = A.blank(); m.name = d.tt('tour_name'); m.sim.tEnd = '5'; A.load(m); A.setPalette(true); view1(d); };
  const addSrc = (d) => d.A.edit(d.tt('act_add'), () => { const b = d.A.addBlock('src', { kind: 'echelon', t0: '1', before: '0', after: '1' }, 80, 100); b.name = 'u'; d.A.S.place = null; }, null, { hard: true });
  const addInt = (d) => d.A.edit(d.tt('act_add'), () => { d.A.addBlock('integ', null, 260, 100); d.A.S.place = null; }, null, { hard: true });
  const wire = (d) => d.A.edit(d.tt('act_connect'), () => { const a = blockOf(d, (b) => b.type === 'src'), b = blockOf(d, (q) => q.type === 'integ'); d.A.S.connect = null; d.A.connect([a.id, 0], [b.id, 0]); });
  /** As after the first two chapters: the first diagram in its tab, the example in a second one. */
  const msd = (d, c) => { const m = ex(d, 'msd'); if (c) m.params = m.params.replace(/^(c\s*=\s*)4/m, '$1' + c); first(d); addSrc(d); addInt(d); wire(d); d.A.newTab(m); };
  const listTab = async (d) => { await d.hit('#tabs [data-tab=params]'); await d.hit('[data-pview=liste]'); };
  const phase = (d) => d.hit('#pTabs [data-ptab=phase]');
  const rowOf = (d, name) => [...d.D.querySelectorAll('#pbody .lrow')].find((r) => { const b = r.querySelector('.lnameb b'); return b && b.textContent === name; });
  const ANSWER = { title: 'dm_w_title', names: 'dm_w_names', h: 'dm_w_h', p: 'dm_w_p' };

  const CH = [
    { id: 'c1', setup: first, play: async (d) => {
      await d.step('a1');
      await d.step('a2', async () => { await d.click('#palStrip [data-pal="0"]', { fake: true }); await d.to(() => d.world(110, 120)); await d.press(); addSrc(d); await d.wait(300); });
      await d.step('a3', async () => { await d.click('#palFam [data-fam=cont]'); await d.click('#palStrip [data-pal="0"]', { fake: true }); await d.to(() => d.world(290, 120)); await d.press(); addInt(d); await d.wait(300); });
      await d.step('a4', async () => {
        const a = blockOf(d, (b) => b.type === 'src'), b = blockOf(d, (q) => q.type === 'integ'), G1 = d.W.BQ.draw.geom;
        await d.to(() => d.world(G1(a).outs[0].x, G1(a).outs[0].y)); d.q('#dmPtr').classList.add('down');
        await d.to(() => d.world(G1(b).ins[0].x, G1(b).ins[0].y), 900); d.q('#dmPtr').classList.remove('down');
        wire(d); await d.wait(300);
      });
      await d.step('a5', async () => { await d.to('#pvTime', 800); });
    } },
    { id: 'c2', setup: (d) => { first(d); addSrc(d); addInt(d); wire(d); }, play: async (d) => {
      await d.step('b1', async () => { await d.click('.menub'); await d.click('#menu [data-act=examples]'); await d.wait(700); await d.click('#mbox [data-example="0"]'); });
      await d.step('b2', async () => {
        const B = d.A.S.model.blocks, v = B.find((b) => b.name === 'v'), x = B.find((b) => b.name === 'x'), g = B.filter((b) => b.type === 'gain');
        await d.to(() => d.block(v)); await d.wait(900); await d.to(() => d.block(x)); await d.wait(1300);
        for (const q of g.slice(-2)) { await d.to(() => d.block(q)); await d.wait(700); }
      });
      await d.step('b3', async () => { await d.to('#cT0', 800); await d.wait(900); await d.to('#cT1'); });
    } },
    { id: 'cs', setup: (d) => msd(d), play: async (d) => {
      const lay = (k) => '#layCtl [data-lay=' + k + ']';
      await d.step('s1', async () => { await d.to(lay('bottom')); await d.wait(700); await d.click(lay('bottom'), { after: 1500 }); await d.click(lay('bottom'), { after: 900 }); });
      await d.step('s2', async () => { await d.click(lay('side'), { after: 2600 }); await d.click(lay('bottom'), { after: 800 }); });
      await d.step('s3', async () => { await d.click(lay('panel'), { after: 1500 }); await d.click(lay('panel'), { after: 900 }); await d.click('#palTog', { after: 1500 }); await d.click('#palTog', { after: 700 }); });
    } },
    { id: 'c3', setup: (d) => msd(d), play: async (d) => {
      await d.step('p1', async () => { await d.click('#tabs [data-tab=params]'); await d.click('[data-pview=liste]'); await d.to(() => rowOf(d, 'c').querySelector('.lnameb')); });
      await d.step('p2', async () => { const i = rowOf(d, 'c').querySelector('input.num'); await d.click(i, { fake: true }); await d.type(i, '1', { clear: true, done: true }); await d.wait(500); await d.to('#pvTime', 800); });
      await d.step('p3', async () => { await d.click(() => rowOf(d, 'c').querySelector('[data-sweep]')); await d.wait(600); await d.to('#pvTime', 800); });
      await d.wait(600);
      d.A.edit(d.tt('act_edit'), (m) => { (m || d.A.S.model).sweep.on = false; }, null, { hard: true });
    } },
    { id: 'c4', setup: async (d) => { msd(d, 1); await listTab(d); }, play: async (d) => {
      await d.step('f1', async () => { await d.click('#pTabs [data-ptab=phase]'); await d.wait(600); await d.to('#gP', 900); });
      await d.step('f2', async () => { await d.click('#plOn'); await d.click('#player [data-pl=reset]'); await d.click('#player [data-pl=play]'); await d.to('#gP', 800); await d.wait(5200); });
      if (d.A.S.playing) await d.hit('#player [data-pl=play]');
      await d.hit('#plOn');
    } },
    { id: 'c5', setup: async (d) => { msd(d, 1); await listTab(d); await phase(d); }, play: async (d) => {
      await d.step('r1', async () => { await d.click('.menub'); await d.click('#menu [data-act=report]'); });
      await d.step('r2', async () => { await d.click('#ppHead'); await d.click('#ppTitle', { fake: true }); await d.type('#ppTitle', t(ANSWER.title)); await d.click('#ppNames', { fake: true }); await d.type('#ppNames', t(ANSWER.names)); });
      await d.step('r3', async () => { await d.click('#ppMulti'); await d.wait(300); await d.click('#mbox [data-pptab="0"]'); await d.wait(500); });
      await d.step('r4', async () => {
        await d.click('#ppAns'); await d.click('#ppWrite'); await d.until(() => d.q('#ppDoc')); await d.caretEnd();
        await d.click('[data-ppb=h2]'); await d.write(t(ANSWER.h)); d.D.execCommand('insertParagraph'); await d.wait(200);
        await d.write(t(ANSWER.p) + ' ');
      });
      await d.step('r5', async () => {
        await d.click('#ppEq'); await d.until(() => !d.q('#ppEqp').hidden && !!d.W.MathfieldElement && d.q('#ppPal .hbtn')); await d.wait(500);
        const mf = d.q('#ppMf'), put = async (f) => { f(); mf.dispatchEvent(new d.W.Event('input', { bubbles: true })); await d.wait(420); };
        await put(() => mf.insert('x_{\\infty}=', { focus: false, feedback: false }));
        await d.click('#ppPal [data-ppi="0"]');
        await put(() => mf.executeCommand(['typedText', 'F', { focus: false, feedback: false }]));
        await put(() => mf.executeCommand('moveToNextPlaceholder'));
        await put(() => mf.executeCommand(['typedText', 'k', { focus: false, feedback: false }]));
        await d.wait(500); await d.click('#ppOk');
        await d.click('#ppBox'); await d.click('.pp-sw[data-ppx=az]');
      });
      await d.step('r6', async () => {
        await d.click('#ppDone'); await d.wait(500); await d.click('#ppMake');
        await d.until(() => d.q('#report.rp-show .rp-page')); await d.wait(2200);
        // every page is gone through slowly, top then bottom, with a stop on each (a smooth scrollTo is a jump on some phones)
        const R = d.q('#report'), glide = async (to, ms) => { const from = R.scrollTop, n = Math.max(1, Math.round(ms / 30)); for (let k = 1; k <= n; k++) { const u = k / n; R.scrollTop = from + (to - from) * (u * u * (3 - 2 * u)); await d.wait(30); } };
        const P = [...R.querySelectorAll('.rp-page')], max = () => R.scrollHeight - R.clientHeight;
        for (let k = 0; k < P.length; k++) {
          const top = Math.min(max(), P[k].offsetTop - 14), bot = Math.min(max(), P[k].offsetTop + P[k].offsetHeight - R.clientHeight + 14);
          if (k) { await glide(top, 1000); await d.wait(1100); }
          if (bot > R.scrollTop + 20) { await glide(bot, 1500); await d.wait(k === P.length - 1 ? 2600 : 1100); }
        }
      });
      d.W.BQ.report.clear();
    } },
    { id: 'c6', setup: async (d) => { msd(d, 1); await phase(d); }, play: async (d) => {
      await d.step('u1', async () => { await d.click('.menub'); await d.click('#menu [data-act=unditas]'); await d.wait(1300); });
      // unditas opens in another tab: here, a picture of it with these curves (the guide opens no tab)
      const u = d.D.createElement('div');
      u.className = 'dm-und'; u.innerHTML = '<div><i></i><b>unditas.com</b></div><img alt="unditas" src="img/demo-unditas.jpg">';
      d.D.body.appendChild(u); await d.wait(60); u.classList.add('on');
      await d.step('u2', async () => { await d.to(() => { const r = u.querySelector('img').getBoundingClientRect(); return { x: r.left + r.width * 0.62, y: r.top + r.height * 0.3 }; }, 900); await d.wait(1600); await d.to(() => { const r = u.querySelector('img').getBoundingClientRect(); return { x: r.left + r.width * 0.62, y: r.top + r.height * 0.75 }; }, 900); await d.wait(1200); });
      u.classList.remove('on'); await d.wait(350); u.remove();
    } },
    { id: 'c7', setup: async (d) => { msd(d, 1); await phase(d); }, play: async (d) => {
      await d.step('g1', async () => { await d.click('.menub'); await d.to('#menu [data-act=save]'); await d.wait(1500); await d.to('#menu [data-act=share]'); await d.wait(1500); });
      await d.hit('.menub');
      await d.step('g2');
    } }
  ];
  G.chapters = CH.map((c) => c.id);
  G.STEPS = ['a1', 'a2', 'a3', 'a4', 'a5', 'b1', 'b2', 'b3', 's1', 's2', 's3', 'p1', 'p2', 'p3', 'f1', 'f2', 'r1', 'r2', 'r3', 'r4', 'r5', 'r6', 'u1', 'u2', 'g1', 'g2'];

  // ---------------------------------------------------------------------------------------------------
  // The window
  // ---------------------------------------------------------------------------------------------------
  const theme = () => (document.documentElement.classList.contains('dark') ? 'dark' : 'light');
  /** The app loaded anew in the frame. The page that was there stays in place until the new one arrives (on a phone,
   *  a second or more): it is the new one that is waited for, known by the mark in its address. */
  function boot() {
    return new Promise((ok, no) => {
      const f = st.frame, my = st.run, tag = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
      let n = 0;
      const look = () => {
        if (my !== st.run) return no(CANCEL);
        let W = null, here = false;
        try { W = f.contentWindow; here = !!W && W.location.search.indexOf('r=' + tag) >= 0; } catch (e) { /* between two pages */ }
        if (here && W.BQ && W.BQ.app && W.BQ.app.demo && W.BQ.app.run && W.BQ.app.S.model && W.BQ.editor && W.document.getElementById('diag') && W.document.readyState !== 'loading') return ok();
        if (++n > 900) return no(new Error('demo: the app did not start in the frame'));
        setTimeout(look, 50);
      };
      f.src = `index.html?demo=1&lang=${BQ.lang}&theme=${theme()}${document.documentElement.classList.contains('gray') ? '&dark=gray' : ''}${document.documentElement.classList.contains('sepia') ? '&light=sepia' : ''}&r=${tag}`;
      setTimeout(look, 60);
    });
  }
  const mark = () => { [...st.el.querySelectorAll('[data-dmch]')].forEach((b, i) => { b.classList.toggle('on', i === st.at && !st.done); b.classList.toggle('past', i < st.at || st.done); }); const p = $('[data-dm=play]', st.el); p.textContent = st.paused ? '▶' : '❚❚'; p.title = t(st.paused ? 'dm_play' : 'dm_pause'); p.setAttribute('aria-label', p.title); const v = $('[data-dm=voice]', st.el); v.hidden = !st.clips.size; v.classList.toggle('off', !st.voice); v.title = t(st.voice ? 'dm_voice_off' : 'dm_voice_on'); v.setAttribute('aria-label', v.title); };
  /** Play from chapter k to the end. */
  async function play(k) {
    const my = ++st.run;
    st.at = k; st.done = false; st.paused = false; st.err = null;
    if (st.audio) st.audio.pause();
    $('.dm-end', st.el).hidden = true; st.el.classList.add('busy'); caption(''); mark();
    try {
      await boot();
      const d = driver(my);
      await d.wait(250);
      await CH[k].setup(d);
      st.el.classList.remove('busy');
      await d.wait(500);
      for (let i = k; i < CH.length; i++) { st.at = i; mark(); await CH[i].play(d); await d.wait(500); }
      st.done = true; mark(); caption('');
      $('.dm-end', st.el).hidden = false;
    } catch (e) {
      if (e === CANCEL) return;
      st.err = String(e && e.message || e); console.error(e);
      st.done = true; st.el.classList.remove('busy'); caption(t('dm_broken')); $('.dm-end', st.el).hidden = false; mark();
    }
  }
  function fit() {
    if (!st.el) return;
    const stage = $('.dm-stage', st.el), box = $('.dm-fit', st.el), s = Math.min(stage.clientWidth / FW, stage.clientHeight / FH);
    box.style.width = FW * s + 'px'; box.style.height = FH * s + 'px';
    st.frame.style.transform = `scale(${s})`;
  }
  const onKey = (e) => { if (!st.el) return; if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); G.close(); } else if (e.key === ' ' && !e.target.closest('button')) { e.preventDefault(); e.stopPropagation(); G.pause(!st.paused); } };
  G.pause = (yes) => { st.paused = yes; if (st.audio && st.spoken) { if (yes) st.audio.pause(); else st.audio.play().catch(() => {}); } mark(); };
  G.isOpen = () => !!st.el;
  G.frame = () => st.frame;
  G.state = () => ({ open: !!st.el, cap: st.el ? $('.dm-cap', st.el).textContent : '', at: st.at, chapter: CH[st.at].id, done: st.done, paused: st.paused, err: st.err, voice: st.voice && st.clips.size > 0 });
  /** o.speed: how many times faster (the tests); o.from: the chapter to start at. */
  G.open = (o) => {
    o = o || {};
    if (st.el) G.close();
    if (BQ.app.demo) return;                                   // (not inside its own frame)
    { const c = $('#tourInvite'); if (c) { c.remove(); seen(); } }
    BQ.app.closeModal();
    st.speed = o.speed || 1; st.voice = true; st.clips = new Set();
    const el = st.el = document.createElement('div');
    el.id = 'demo'; el.className = 'dm'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', t('dm_title'));
    el.innerHTML = `<div class="dm-win"><div class="dm-hd"><b>${esc(t('dm_title'))}</b><span class="dm-turn">${esc(t('dm_turn'))}</span><button class="hbtn ico" data-dm="close" title="${esc(t('pp_close'))}" aria-label="${esc(t('pp_close'))}">${BQ.X}</button></div>
<div class="dm-stage"><div class="dm-fit"><iframe class="dm-frame" title="${esc(t('dm_title'))}" tabindex="-1" style="width:${FW}px; height:${FH}px"></iframe><div class="dm-shield" data-dm="toggle"></div>
<div class="dm-end" hidden><b>${esc(t('dm_end'))}</b><div><button class="btn" data-dm="again">${esc(t('dm_again'))}</button><button class="btn" data-dm="examples">${esc(t('tour_examples'))}</button><button class="btn pri" data-dm="close">${esc(t('dm_start'))}</button></div></div><i class="dm-wait"></i></div></div>
<div class="dm-capl"><p class="dm-cap" aria-live="polite"></p></div>
<div class="dm-ctl"><button class="hbtn ico" data-dm="play"></button><button class="hbtn ico" data-dm="voice" hidden>🔊</button><div class="dm-chs">${CH.map((c, i) => `<button class="hbtn" data-dmch="${i}"><i>${i + 1}</i>${esc(t('dm_ch_' + c.id))}</button>`).join('')}</div></div></div>`;
    document.body.appendChild(el);
    st.frame = $('.dm-frame', el);
    // (started here, in the click that opens the guide: a phone then lets the sentences be spoken later)
    try { st.audio = new Audio(); st.audio.preload = 'auto'; if (st.speed === 1) { st.audio.src = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YQAAAAA='; st.audio.play().catch(() => {}); } } catch (e) { st.audio = null; }
    el.addEventListener('click', (e) => {
      const b = e.target.closest('[data-dm], [data-dmch]');
      if (!b) { if (e.target === el) G.close(); return; }
      if (b.dataset.dmch) return void play(+b.dataset.dmch);
      const k = b.dataset.dm;
      if (k === 'close') G.close();
      else if (k === 'play' || k === 'toggle') { if (st.done) play(0); else G.pause(!st.paused); }
      else if (k === 'voice') { st.voice = !st.voice; if (!st.voice && st.audio) { st.audio.pause(); if (st.audio.onended) st.audio.onended(); } mark(); }
      else if (k === 'again') play(0);
      else if (k === 'examples') { G.close(); BQ.app.action('examples'); }
    });
    root.addEventListener('resize', fit); document.addEventListener('keydown', onKey, true);
    // (whatever happens in the frame, what is around it stays where it is)
    el.addEventListener('scroll', (e) => { const x = e.target; if (x.classList && !x.classList.contains('dm-chs') && (x.scrollTop || x.scrollLeft)) { x.scrollTop = 0; x.scrollLeft = 0; } }, true);
    st.frame.addEventListener('load', () => { try { st.frame.contentWindow.document.addEventListener('keydown', onKey, true); } catch (e) { /* the frame is being changed */ } });
    fit(); mark();
    const go = () => { if (st.el === el) { mark(); play(o.from || 0); } };
    if (st.speed !== 1 || typeof fetch !== 'function') go();
    else fetch('audio/demo/manifest.json', { cache: 'no-cache' }).then((r) => (r.ok ? r.json() : {})).catch(() => ({})).then((m) => { st.clips = new Set((m && m[BQ.lang]) || []); go(); });
  };
  // the card of the very first visit
  const seen = () => { try { localStorage.setItem('bq.tour', '1'); } catch (e) { /* private mode */ } };
  G.invite = (yes) => {
    if (yes === false) { const c0 = $('#tourInvite'); if (c0) c0.remove(); return; }
    if ($('#tourInvite')) return;
    const c = document.createElement('div');
    c.className = 'tour invite on'; c.id = 'tourInvite'; c.setAttribute('role', 'dialog');
    const fill = () => { c.innerHTML = `<div class="tourh"><b>${esc(t('tour_inv_t'))}</b></div><p>${esc(t('tour_inv'))}</p><div class="tourb"><button type="button" class="btn" data-tour="later">${esc(t('tour_later'))}</button><button type="button" class="btn pri" data-tour="start">${esc(t('tour_start'))}</button></div>`; };
    fill(); c._fill = fill;
    c.addEventListener('click', (e) => { const b = e.target.closest('[data-tour]'); if (!b) return; seen(); c.remove(); if (b.dataset.tour === 'start') G.open(); });
    document.body.appendChild(c);
  };
  G.langChanged = () => { const c = $('#tourInvite'); if (c) c._fill(); };
  G.close = () => {
    if (!st.el) return;
    st.run++;
    if (st.audio) { st.audio.pause(); st.audio = null; }
    root.removeEventListener('resize', fit); document.removeEventListener('keydown', onKey, true);
    st.el.remove(); st.el = null; st.frame = null;
  };
})(window);
