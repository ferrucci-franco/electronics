/* Bloquitos — the special sources (block « env »: the weather and the energy of a site, js/weather.js): what the
 * « Bloc » tab shows of one, and the window where it is set.
 *
 * The window opens when such a source is put on the diagram, and from the button of its panel. It holds
 * everything: the quantity (temperature, irradiance, PV, wind, turbine, demand), the site (a city, or a
 * latitude and its climate), the start (t = 0 of the simulation is that date and hour; t stays in seconds),
 * the sizes of the installation, and a preview drawn over days — with the buttons that set the duration of the
 * simulation in days, since nobody types 604800. Every change is an edit like any other (undo, save).
 *
 * A field takes a number, a parameter or an expression, like every value of a block. */
(function (root) {
  'use strict';
  const BQ = root.BQ, panel = BQ.panel, P = BQ.params, D = BQ.draw, BL = BQ.blocks, WX = BQ.weather, esc = D.esc, t = (...a) => BQ.t(...a);
  const app = () => BQ.app, S = () => BQ.app.S, DAY = 86400;
  const vals = () => { const r = app().run; return r.runs && r.runs[S().hi || 0] ? r.runs[S().hi || 0].vals : r.pm.vals; };
  const numP = (b, key) => { const r = P.evalExpr(String(b.p[key] == null ? '' : b.p[key]), vals()); return r.err || r.v.m ? NaN : r.v.s / BL.envScale(b.p, key, vals()); };
  const fmt = (v, n) => BQ.fmt(v, n || 3);
  const icon = (q, w) => `<svg viewBox="0 0 26 17" width="${w}" height="${Math.round(w * 17 / 26)}" aria-hidden="true"><path d="${D.ENV_ICON[q]}"/></svg>`;
  const POWER = { pv: 1, pwind: 1, demand: 1 };
  const SPANS = [1, 7, 30];
  /** The sizes of an installation are typed in the first unit of its quantity (kW of panels, MW of peak). */
  const sizeUnit = (q) => BL.ENV_UNITS[q][0][0], unitOf = BL.envFieldUnit;

  // ---------------------------------------------------------------------------------------------------
  // The preview: the quantity over a span of time, drawn with the hours and the days on its axis
  // ---------------------------------------------------------------------------------------------------
  const tEnd = () => { const v = +app().run.opt.tEnd; return v > 0 ? v : 10; };
  /** The span that is looked at (s): the simulation when it lasts an hour or more, a day otherwise, or the one chosen. */
  function spanOf() { const c = S().ed.envSpan; return c === 'sim' ? tEnd() : c > 0 ? c * DAY : tEnd() >= 3600 ? tEnd() : DAY; }
  const spanKey = () => { const c = S().ed.envSpan; return c === 'sim' || c > 0 ? c : tEnd() >= 3600 ? 'sim' : 1; };
  function nice(lo, hi, n) {
    const raw = (hi - lo) / Math.max(1, n), p = Math.pow(10, Math.floor(Math.log10(raw))), m = raw / p, step = (m <= 1 ? 1 : m <= 2 ? 2 : m <= 5 ? 5 : 10) * p, out = [];
    for (let v = Math.ceil(lo / step - 1e-9) * step; v <= hi + 1e-9 * step; v += step) out.push(+v.toPrecision(12));
    return out;
  }
  /** The graduations of the time axis: [t, text]. Hours of the day over a day or two, dates beyond. */
  function timeTicks(span, startMs) {
    const out = [];
    if (span < 2 * 3600) { for (const v of nice(0, span, 4)) out.push([v, fmt(v) + ' s']); return out; }
    const s0 = startMs / 1000, every = span <= 12 * 3600 ? 2 * 3600 : span <= 1.5 * DAY ? 6 * 3600 : span <= 3.5 * DAY ? 12 * 3600 : span <= 12 * DAY ? DAY : span <= 70 * DAY ? 7 * DAY : 30 * DAY;
    for (let a = Math.ceil(s0 / every - 1e-9) * every; a <= s0 + span + 1e-6; a += every) {
      const d = new Date(a * 1000), h = d.getUTCHours();
      out.push([a - s0, every < DAY && !(h === 0 && span > 1.5 * DAY) ? h + ' h' : t('ew_daymon', d.getUTCDate(), t('ew_months').split(',')[d.getUTCMonth()])]);
    }
    return out;
  }
  /** What is drawn of a block: { svg, stats } — or a word when it cannot be. */
  function preview(b, o) {
    o = o || {};
    const q = BL.envQ(b.p), f = BL.envFn(b.p, (k) => numP(b, k)), span = spanOf(), start = WX.startMs(b.p.date, numP(b, 'hour')), u = BL.envUnit(b.p)[0];
    if (!f) return { svg: `<p class="berr">✕ ${esc(t('ew_cannot'))}</p>`, stats: '' };
    const N = 480, pts = [];
    let lo = Infinity, hi = -Infinity, sum = 0;
    for (let i = 0; i <= N; i++) { const x = span * i / N, y = f(x); pts.push([x, y]); if (y < lo) lo = y; if (y > hi) hi = y; if (i < N) sum += y; }
    // (the mean and the energy: from more points than are drawn — a cloud lasts minutes)
    const M = Math.min(6000, Math.max(N, Math.round(span / 120)));
    if (M > N) { sum = 0; for (let i = 0; i < M; i++) sum += f(span * (i + 0.5) / M); }
    const mean = sum / (M > N ? M : N);
    let a = Math.min(lo, q === 'temp' ? lo : 0), z = hi;
    if (!(z - a > 1e-9 * Math.max(1, Math.abs(z)))) { a -= 1; z += 1; }
    const pad = 0.06 * (z - a); z += pad; if (a < 0 || q === 'temp') a -= pad;
    const Wd = o.w || 640, H = o.h || 190, l = 46, r = 12, tp = 20, bt = 24;
    const X = (x) => l + x / span * (Wd - l - r), Y = (y) => H - bt - (y - a) / (z - a) * (H - tp - bt);
    let s = `<svg class="mini envplot" viewBox="0 0 ${Wd} ${H}" preserveAspectRatio="xMidYMid meet" role="img" aria-label="${esc(t('env_' + q))}"><rect class="mbg" x="${l}" y="${tp}" width="${Wd - l - r}" height="${H - tp - bt}"/>`;
    const xt = timeTicks(span, start), keep = Math.ceil(xt.length / (Wd < 400 ? 6 : 10));
    xt.forEach(([v, lab], i) => { if (v < 0 || v > span) return; s += `<path class="mgd" d="M${X(v).toFixed(1)} ${tp}V${H - bt}"/>` + (i % keep ? '' : `<text class="mtx" x="${X(v).toFixed(1)}" y="${H - bt + 15}" text-anchor="middle">${esc(lab)}</text>`); });
    for (const v of nice(a, z, 4)) s += `<path class="mtk" d="M${l - 4} ${Y(v).toFixed(1)}h4"/><text class="mtx" x="${l - 7}" y="${(Y(v) + 3.5).toFixed(1)}" text-anchor="end">${esc(fmt(v))}</text>`;
    if (a < 0 && z > 0) s += `<path class="max" d="M${l} ${Y(0).toFixed(1)}H${Wd - r}"/>`;
    s += `<path class="mln" d="${pts.map((p, i) => (i ? 'L' : 'M') + X(p[0]).toFixed(1) + ' ' + Y(p[1]).toFixed(1)).join('')}"/>`;
    s += `<text class="mlb" x="${l - 4}" y="${tp - 7}">${D.nameSVG(b.name || BL.ENV_NAME[q])}${u ? ' [' + esc(u) + ']' : ''}</text></svg>`;
    const kv = (k, v) => `<span><i>${esc(k)}</i> <b>${esc(v)}</b></span>`;
    const stats = kv(t('ew_min'), fmt(lo) + ' ' + u) + kv(t('ew_mean'), fmt(mean) + ' ' + u) + kv(t('ew_max'), fmt(hi) + ' ' + u)
      + (POWER[q] ? kv(t('ew_energy'), fmt(mean * span / 3600) + ' ' + u + '·h') : '');
    return { svg: s, stats };
  }
  const dateText = (b) => { const d = new Date(WX.startMs(b.p.date, numP(b, 'hour'))), two = (n) => String(n).padStart(2, '0'); return d.getUTCDate() + '/' + two(d.getUTCMonth() + 1) + '/' + d.getUTCFullYear() + ', ' + two(d.getUTCHours()) + ':' + two(d.getUTCMinutes()); };
  const daysText = (s) => (s >= DAY ? t(s === DAY ? 'ew_day1' : 'ew_days', fmt(s / DAY)) : s >= 3600 ? fmt(s / 3600) + ' h' : fmt(s) + ' s');
  /** The preview with what it spans said under it, and the spans that can be chosen. */
  function previewBlock(b, o) {
    const pv = preview(b, o), span = spanOf(), cur = spanKey();
    const chips = [['sim', t('ew_span_sim')]].concat(SPANS.map((d) => [d, t(d === 1 ? 'ew_day1' : 'ew_days', d)]));
    return `<div data-el="pv">${pv.svg}</div>
      <div class="envspan"><span class="muted small" data-el="cap">${esc(t('ew_cap', dateText(b), daysText(span)))}</span><div class="seg sm" data-el="spans">${chips.map(([k, l]) => `<button data-espan="${k}" class="${String(cur) === String(k) ? 'on' : ''}">${esc(l)}</button>`).join('')}</div></div>
      <div class="envstats" data-el="st">${pv.stats}</div>`;
  }

  // ---------------------------------------------------------------------------------------------------
  // In the « Bloc » tab: the preview, what was chosen in a few lines, and the button that opens the window
  // ---------------------------------------------------------------------------------------------------
  const cityName = (id) => t('ew_city_' + id);
  /** (js/report.js: the same lines, as fields) */
  const fields = (b) => lines(b).map(([label, value]) => ({ label: esc(label), text: '', value }));
  function lines(b) {
    const p = b.p, q = BL.envQ(p), city = BL.envCity(p), L = [];
    L.push([t('ew_site'), (city && +p.lat === city.lat ? cityName(city.id) + ' · ' : '') + t('ew_lat_v', String(p.lat)) + (BL.envSky(q) ? ' · ' + t('ew_cloud_v', String(p.cloud)) : '')]);
    L.push([t('ew_start'), dateText(b)]);
    if (q === 'pv') L.push([t('ew_peak'), String(p.peak) + ' ' + sizeUnit(q)]);
    if (q === 'wind' || q === 'pwind') L.push([t('ew_mean_wind'), String(p.mean) + ' m/s']);
    if (q === 'pwind') L.push([t('ew_rated'), String(p.rated) + ' ' + sizeUnit(q)]);
    if (q === 'demand') L.push([t('ew_dem'), String(p.dem) + ' ' + sizeUnit(q) + ' · ' + t('ew_sens_' + p.sens)]);
    L.push([t('ew_seed'), String(p.seed)]);
    return L;
  }
  const summary = (b) => lines(b).map(([k, v]) => `<div class="kv"><span>${esc(k)}</span><b>${esc(v)}</b></div>`).join('');
  function editor(b) {
    const errs = app().run.errors.filter((e) => e.block === b.id && e.param);
    return `<div class="fsec"><h4>${esc(t('ew_preview'))}</h4></div>
      <div class="envpanel" data-live="envp">${previewBlock(b, { w: 320, h: 170 })}</div>
      ${shortSim()}
      <div data-live="envs">${summary(b)}${errs.slice(0, 2).map((e) => `<div class="berr">✕ ${esc(t('ew_f_' + e.param))} : ${esc(app().errText(e))}</div>`).join('')}</div>
      <div class="row"><button class="btn pri envopen" data-envopen="${esc(b.id)}">${icon(BL.envQ(b.p), 22)}<span>${esc(t('ew_open'))}</span></button></div>
      <p class="muted small">${esc(t('ew_synth'))}</p>`;
  }
  /** The duration of the simulation, in days: the buttons that set it. Said louder while it lasts under an hour. */
  function simRow(inWindow) {
    const te = tEnd(), short = te < 3600;
    return `<div class="envsim${short ? ' short' : ''}" data-el="sim"><span>${esc(t(short ? 'ew_sim_short' : 'ew_sim', daysText(te), String(+te.toPrecision(10))))}</span><div class="seg sm">${[1, 3, 7, 30].map((d) => `<button data-esim="${d}" class="${Math.abs(te - d * DAY) < 1e-6 ? 'on' : ''}">${esc(t(d === 1 ? 'ew_day1' : 'ew_days', d))}</button>`).join('')}</div></div>`;
  }
  const shortSim = () => (tEnd() < 3600 ? `<div data-live="envsim">${simRow()}</div>` : '<div data-live="envsim"></div>');

  // ---------------------------------------------------------------------------------------------------
  // The window
  // ---------------------------------------------------------------------------------------------------
  /** A field of the window: a number, a parameter or an expression. Under it, what is wrong or what it is worth. */
  function fld(b, key, o) {
    o = o || {};
    const q = BL.envQ(b.p), src = String(b.p[key] == null ? '' : b.p[key]), err = app().run.errors.find((e) => e.block === b.id && e.param === key), un = unitOf(q, key);
    let hint = '';
    if (err) hint = `<span class="e">✕ ${esc(app().errText(err))}</span>`;
    else if (src.trim() === '' && o.auto != null) hint = `<span class="muted">${esc(t('ew_auto', fmt(o.auto) + (un ? ' ' + un : '')))}</span>`;
    else if (src.trim() !== '' && !BL.isNum(src)) { const v = numP(b, key); if (isFinite(v)) hint = `<span>= ${esc(fmt(v))}${un ? ' ' + esc(un) : ''}</span>`; }
    else if (o.note) hint = `<span class="muted">${esc(o.note)}</span>`;
    const slider = o.range && (src.trim() === '' || BL.isNum(src)) ? `<input type="range" class="ewsl" data-efr="${key}" min="${o.range[0]}" max="${o.range[1]}" step="${o.range[2]}" value="${esc(src.trim() === '' ? String(o.auto == null ? o.range[0] : o.auto) : src)}" aria-label="${esc(t('ew_f_' + key))}">` : '';
    return `<div class="ewf${err ? ' err' : ''}"><label for="ew-${key}">${esc(t('ew_f_' + key))}</label><div class="rf">${BQ.parampick.wrap(`<input class="fld mono" id="ew-${key}" data-ef="${key}" value="${esc(src)}" ${o.auto != null ? `placeholder="${esc(fmt(o.auto))}"` : ''} inputmode="${o.text ? 'text' : 'decimal'}" spellcheck="false" autocapitalize="off" autocomplete="off" autocorrect="off">`, un)}<span class="un">${esc(un)}</span></div>${slider}<div class="rhint" data-el="h-${key}">${hint}</div></div>`;
  }
  const sec = (title, body, note) => `<section class="ewsec"><h3>${esc(title)}</h3>${note ? `<p class="muted small">${esc(note)}</p>` : ''}<div class="ewgrid">${body}</div></section>`;
  function html(b) {
    const p = b.p, q = BL.envQ(p), ed = S().ed, city = BL.envCity(p), onCity = city && +p.lat === city.lat ? city.id : '', sky = BL.envSky(q), more = !!ed.envMore;
    const lat = numP(b, 'lat'), rule = WX.climateRule(isFinite(lat) ? Math.max(-66, Math.min(66, lat)) : 0), clim = onCity ? city : rule;
    const quant = `<div class="envq" role="group" aria-label="${esc(t('ew_quant'))}">${BL.ENV_Q.map((k) => `<button data-eq="${k}" class="${k === q ? 'on' : ''}">${icon(k, 30)}<span>${esc(t('env_' + k))}</span></button>`).join('')}</div>`;
    const cities = `<div class="ewchips">${WX.CITIES.map((c) => `<button data-ecity="${c.id}" class="${c.id === onCity ? 'on' : ''}">${esc(cityName(c.id))}</button>`).join('')}<button data-ecity="" class="${onCity ? '' : 'on'}">${esc(t('ew_city_other'))}</button></div>`;
    let site = fld(b, 'lat', { range: [-66, 66, 0.5], note: t('ew_lat_note') });
    if (sky) site += fld(b, 'cloud', { range: [0, 100, 1], note: t('ew_cloud_note') });
    const start = `<div class="ewf"><label for="ew-date">${esc(t('ew_f_date'))}</label><div class="rf"><input class="fld" type="date" id="ew-date" data-ef="date" value="${esc(String(p.date || ''))}"></div><div class="rhint" data-el="h-date">${app().run.errors.some((e) => e.block === b.id && e.param === 'date') ? `<span class="e">✕ ${esc(t('err_envdate'))}</span>` : ''}</div></div>` + fld(b, 'hour', { range: [0, 23.5, 0.5] });
    let own = '', adv = '';
    if (q === 'pv') { own = fld(b, 'peak'); adv = fld(b, 'tilt', { auto: WX.defaultTilt(isFinite(lat) ? lat : 0), note: t('ew_tilt_note') }) + fld(b, 'inv', { note: t('ew_inv_note') }) + fld(b, 'loss') + fld(b, 'gam') + fld(b, 'noct'); }
    if (q === 'wind' || q === 'pwind') { own = fld(b, 'mean', { range: [1, 15, 0.1] }); adv = fld(b, 'k', { note: t('ew_k_note') }); }
    if (q === 'pwind') { own += fld(b, 'rated'); adv += fld(b, 'vin') + fld(b, 'vr') + fld(b, 'vout'); }
    if (q === 'demand') {
      own = fld(b, 'dem') + `<div class="ewf wide"><label>${esc(t('ew_sens'))}</label><div class="seg sm wrap">${WX.SENS.map((k) => `<button data-esens="${k}" class="${p.sens === k ? 'on' : ''}">${esc(t('ew_sens_' + k))}</button>`).join('')}</div></div>`;
      adv = fld(b, 'growth') + `<label class="chk ewf"><input type="checkbox" data-ec="hol" ${p.hol ? 'checked' : ''}><span>${esc(t('ew_hol'))}</span></label>`;
    }
    if (sky) adv += fld(b, 'tMean', { auto: clim.tMean }) + fld(b, 'tSwing', { auto: clim.tSwing }) + fld(b, 'tRange', { auto: clim.tRange });
    const units = BL.ENV_UNITS[q], cur = BL.envUnit(p)[0];
    const unit = `<div class="ewf wide"><label>${esc(t('ew_unit'))}</label><div class="seg sm">${units.map((u) => `<button data-eunit="${esc(u[0])}" class="${u[0] === cur ? 'on' : ''}">${esc(u[0])}</button>`).join('')}</div></div>`;
    const seed = `<div class="ewf"><label for="ew-seed">${esc(t('ew_f_seed'))}</label><div class="rf"><input class="fld mono" id="ew-seed" data-ef="seed" value="${esc(String(p.seed))}" inputmode="numeric" autocomplete="off"><button class="btn sm" data-eseed="1" title="${esc(t('ew_seed_new'))}">${esc(t('ew_seed_btn'))}</button></div><div class="rhint" data-el="h-seed"><span class="muted">${esc(t('ew_seed_note'))}</span></div></div>`;
    return `<div class="envw" data-envw="${esc(b.id)}" data-sig="${esc([q, onCity, more, cur, p.sens, sky].join('|'))}">
      <div class="mhead"><h2>${esc(t('ew_title'))}</h2><button class="hbtn ico" data-act="closemodal" aria-label="${esc(t('und_close'))}">${BQ.X}</button></div>
      ${quant}
      <p class="ewdesc" data-el="desc">${esc(t('ew_d_' + q))}</p>
      <div class="ewpv">${previewBlock(b, typeof window !== 'undefined' && window.innerWidth < 600 ? { w: 340, h: 180 } : { w: 640, h: 190 })}</div>
      ${simRow(true)}
      ${sec(t('ew_site'), cities + site, sky ? '' : t('ew_site_wind'))}
      ${sec(t('ew_start'), start, t('ew_start_note'))}
      ${sec(t('ew_s_' + q), own + unit)}
      <section class="ewsec"><button class="lnk ewmore" data-emore="1" aria-expanded="${more}">${esc(t(more ? 'ew_less' : 'ew_more'))}</button>${more ? `<div class="ewgrid">${adv + seed}</div>` : ''}</section>
      <p class="muted small ewnote">${esc(t('ew_synth'))} ${esc(t('ew_same'))}</p>
      <div class="mrow2 end"><button class="btn pri" data-act="closemodal">${esc(t('ew_done'))}</button></div></div>`;
  }
  const box = () => document.querySelector('#mbox .envw');
  /** The window follows the model: what changed is redrawn, a field in use is left alone. */
  function refresh() {
    const cur = box();
    if (!cur) return;
    const b = app().block(cur.dataset.envw);
    if (!b || b.type !== 'env') { document.getElementById('modal').hidden = true; return; }
    const tmp = document.createElement('div');
    tmp.innerHTML = html(b);
    const nw = tmp.firstElementChild, ae = document.activeElement, key = ae && cur.contains(ae) ? ae.dataset.ef || ae.dataset.efr : null;
    if (nw.dataset.sig !== cur.dataset.sig) {
      const mb = document.getElementById('mbox'), sc = mb.scrollTop, sel = key && ae.selectionStart != null && ae.type !== 'range' && ae.type !== 'date' ? [ae.selectionStart, ae.selectionEnd] : null, isR = ae && ae.dataset.efr;
      cur.replaceWith(nw); mb.scrollTop = sc;
      if (key) { const el = nw.querySelector(isR ? `[data-efr="${key}"]` : `[data-ef="${key}"]`); if (el) { if (!isR) el.value = ae.value; el.focus({ preventScroll: true }); if (sel) { try { el.setSelectionRange(sel[0], sel[1]); } catch (e) { /* not a text field */ } } } }
      return;
    }
    for (const el of cur.querySelectorAll('[data-el]')) { const n = nw.querySelector(`[data-el="${el.dataset.el}"]`); if (n && n.innerHTML !== el.innerHTML) el.innerHTML = n.innerHTML; if (n && el.className !== n.className) el.className = n.className; }
    for (const el of cur.querySelectorAll('.ewf')) { const k = el.querySelector('[data-ef]'), n = k && nw.querySelector(`[data-ef="${k.dataset.ef}"]`); if (n) el.classList.toggle('err', n.closest('.ewf').classList.contains('err')); }
    for (const el of cur.querySelectorAll('[data-ef], [data-efr]')) {
      if (el === ae) continue;
      const n = nw.querySelector(el.dataset.ef ? `[data-ef="${el.dataset.ef}"]` : `[data-efr="${el.dataset.efr}"]`);
      if (n && el.value !== n.value) el.value = n.value;
    }
  }
  function open(id) {
    const b = app().block(id);
    if (!b || b.type !== 'env') return;
    app().modal(html(b), 'envm');
  }
  const blockOf = (el) => { const w = el.closest && el.closest('.envw'); return w ? app().block(w.dataset.envw) : null; };
  const edit = (b, key, fn, o) => app().edit(t('ew_act'), fn, key ? 'env:' + b.id + ':' + key : null, o);       // (the window follows: app.changed calls refresh)
  /** Another quantity: its unit, and its name while the name is still the one the app gave. */
  function setQuantity(b, q) {
    const old = BL.envQ(b.p), was = BL.ENV_NAME[old];
    b.p.q = q; b.p.unit = ''; b.unit = BL.envUnit(b.p)[0];
    if (!b.name || new RegExp('^' + was + '\\d*$').test(b.name)) { b.name = ''; b.name = app().autoName('env', b.p); }
  }
  function setField(b, key, value) {
    b.p[key] = value;
    if (key === 'lat') { const c = BL.envCity(b.p); if (c && +value !== c.lat) b.p.city = ''; }
  }
  if (typeof document !== 'undefined') {
    document.addEventListener('click', (e) => {
      const el = e.target.closest && e.target.closest('.envw button'), b = el && blockOf(el);
      if (!b) return;
      const d = el.dataset;
      if (d.eq) { if (d.eq !== BL.envQ(b.p)) edit(b, null, () => setQuantity(b, d.eq), { hard: true }); }
      else if (d.ecity != null) edit(b, null, () => { const c = WX.CITIES.find((x) => x.id === d.ecity); if (c) { b.p.city = c.id; b.p.lat = String(c.lat); b.p.cloud = String(c.cloud); b.p.tMean = b.p.tSwing = b.p.tRange = ''; } else b.p.city = ''; }, { hard: true });
      else if (d.espan) { S().ed.envSpan = d.espan === 'sim' ? 'sim' : +d.espan; refresh(); panel.render({ soft: true }); }
      else if (d.esim) { S().ed.envSpan = 'sim'; edit(b, null, (m) => { m.sim.tEnd = String(+d.esim * DAY); }, { hard: true }); }
      else if (d.eunit) edit(b, null, () => { b.p.unit = d.eunit === BL.ENV_UNITS[BL.envQ(b.p)][0][0] ? '' : d.eunit; b.unit = d.eunit; }, { hard: true });
      else if (d.esens) edit(b, null, () => { b.p.sens = d.esens; }, { hard: true });
      else if (d.eseed) edit(b, null, () => { b.p.seed = String(1 + Math.floor(Math.random() * 99999)); }, { hard: true });
      else if (d.emore) { S().ed.envMore = !S().ed.envMore; refresh(); }
    });
    document.addEventListener('input', (e) => {
      const el = e.target, b = el.dataset && (el.dataset.ef || el.dataset.efr) ? blockOf(el) : null;
      if (!b) return;
      const key = el.dataset.ef || el.dataset.efr;
      if (el.dataset.efr) { const f = box().querySelector(`[data-ef="${key}"]`); if (f) f.value = el.value; }
      edit(b, key, () => setField(b, key, el.value));
    });
    document.addEventListener('change', (e) => {
      const el = e.target, b = el.dataset && el.dataset.ec ? blockOf(el) : null;
      if (b) edit(b, null, () => { b.p[el.dataset.ec] = !!el.checked; }, { hard: true });
      else if (el.dataset && (el.dataset.ef || el.dataset.efr) && blockOf(el)) app().endGesture();
    });
    // in the panel: the button, the spans of the preview, the days of the simulation
    panel.on('click', (e) => {
      const el = e.target.closest('[data-envopen], [data-espan], [data-esim]'), b = app().selBlock();
      if (!el || !b || b.type !== 'env' || S().tab !== 'bloc') return;
      if (el.dataset.envopen) { open(b.id); return true; }
      if (el.dataset.espan) { S().ed.envSpan = el.dataset.espan === 'sim' ? 'sim' : +el.dataset.espan; panel.render({ soft: true }); return true; }
      if (el.dataset.esim) { S().ed.envSpan = 'sim'; app().edit(t('ew_act'), (m) => { m.sim.tEnd = String(+el.dataset.esim * DAY); }, null, { hard: true }); return true; }
    });
  }

  BQ.envwin = { fields, open, editor, refresh, preview, html, timeTicks, spanOf };
})(typeof window !== 'undefined' ? window : globalThis);
