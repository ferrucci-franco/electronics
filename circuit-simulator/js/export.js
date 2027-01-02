/* « Export »: the curves as data (CSV) or as a picture of the plots (PNG, SVG), chosen in one window, as in unditas.
 *
 * The CSV holds every quantity of the circuit, not only those plotted (js/sweep.js, ui.curvesFile). The pictures are
 * the plots shown (ui.plotSpecs), drawn again in the light colours on white, one under the other, by the function
 * that draws them on the screen: DCS.iv.draw. For the SVG it draws on Svg, which understands the few words of a
 * canvas that it uses and writes them down as shapes and texts. */
(function (root) {
  'use strict';
  const DCS = root.DCS, W = 960, H = 330, LEG = 26, PAD = 12, FONT = "system-ui, 'Segoe UI', Roboto, Arial, sans-serif";
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const n2 = (v) => String(Math.round(v * 100) / 100);

  /** What a canvas's context does for ivplot.js, written as SVG. */
  function Svg(prefix) {
    const m = document.createElement('canvas').getContext('2d'), out = [], stack = [];
    let d = '', clips = 0, dash = [], open = 0;
    const c = { fillStyle: '#000', strokeStyle: '#000', lineWidth: 1, globalAlpha: 1, lineCap: 'butt', lineJoin: 'miter', textAlign: 'left', textBaseline: 'alphabetic', font: '10px sans-serif' };
    const KEYS = Object.keys(c), al = () => (c.globalAlpha < 1 ? ` opacity="${n2(c.globalAlpha)}"` : '');
    const pen = () => `stroke="${esc(c.strokeStyle)}" stroke-width="${n2(c.lineWidth)}"${c.lineCap !== 'butt' ? ` stroke-linecap="${c.lineCap}"` : ''}${c.lineJoin !== 'miter' ? ` stroke-linejoin="${c.lineJoin}"` : ''}${dash.length ? ` stroke-dasharray="${dash.join(' ')}"` : ''}`;
    const text = (s, x, y, paint) => {
      const f = /(?:(\d{3}|bold)\s+)?([\d.]+)px/.exec(c.font) || [0, '', 10], px = +f[2];
      // (the place of the baseline, written out: not every program knows « dominant-baseline »)
      const dy = { middle: 0.35, top: 0.86, bottom: -0.2 }[c.textBaseline] || 0, an = { center: 'middle', right: 'end' }[c.textAlign];
      out.push(`<text x="${n2(x)}" y="${n2(y + dy * px)}" font-size="${px}"${f[1] ? ` font-weight="${f[1]}"` : ''}${an ? ` text-anchor="${an}"` : ''} xml:space="preserve" ${paint}${al()}>${esc(s)}</text>`);
    };
    Object.assign(c, {
      setTransform() {}, setLineDash(a) { dash = a.slice(); },
      beginPath() { d = ''; }, moveTo(x, y) { d += `M${n2(x)} ${n2(y)}`; }, lineTo(x, y) { d += (d ? 'L' : 'M') + `${n2(x)} ${n2(y)}`; }, closePath() { d += 'Z'; },
      rect(x, y, w, h) { d += `M${n2(x)} ${n2(y)}h${n2(w)}v${n2(h)}h${n2(-w)}Z`; },
      arc(x, y, r) { d += `M${n2(x - r)} ${n2(y)}a${n2(r)} ${n2(r)} 0 1 0 ${n2(2 * r)} 0a${n2(r)} ${n2(r)} 0 1 0 ${n2(-2 * r)} 0Z`; },   // (whole circles only)
      fill() { if (d) out.push(`<path d="${d}" fill="${esc(c.fillStyle)}"${al()}/>`); },
      stroke() { if (d) out.push(`<path d="${d}" fill="none" ${pen()}${al()}/>`); },
      clip() { const id = prefix + ++clips; out.push(`<clipPath id="${id}"><path d="${d}"/></clipPath><g clip-path="url(#${id})">`); open++; },
      fillRect(x, y, w, h) { if (w < 0) { x += w; w = -w; } if (h < 0) { y += h; h = -h; } out.push(`<rect x="${n2(x)}" y="${n2(y)}" width="${n2(w)}" height="${n2(h)}" fill="${esc(c.fillStyle)}"${al()}/>`); },
      fillText(s, x, y) { text(s, x, y, `fill="${esc(c.fillStyle)}"`); },
      strokeText(s, x, y) { text(s, x, y, 'fill="none" ' + pen()); },
      measureText(s) { m.font = c.font; return m.measureText(s); },
      save() { stack.push([KEYS.map((k) => c[k]), dash, open]); },
      restore() { const q = stack.pop(); if (!q) return; KEYS.forEach((k, i) => { c[k] = q[0][i]; }); dash = q[1]; while (open > q[2]) { out.push('</g>'); open--; } },
      done() { while (open > 0) { out.push('</g>'); open--; } return out.join('\n'); }
    });
    return c;
  }

  /** The names over a plot: its curves when there are several (one alone is named by its axis), its shaded regions. */
  function legend(g, p) {
    const col = DCS.render.colors(), L = (p.names.length > 1 ? p.names.map((q) => [q.name, q.color, 3]) : []).concat(((p.spec && p.spec.regions) || []).filter((r, k, a) => r.label && a.findIndex((q) => q.label === r.label) === k).map((r) => [r.label, DCS.iv.regionColor(r, col), 10]));
    let x = DCS.iv.PAD.L;
    for (const [s, color, h] of L) {
      const wd = DCS.iv.subText(g, s, 0, 0, 'left', 12.5, 600, false);
      if (x + 22 + wd > W - 8) break;
      g.globalAlpha = h > 3 ? 0.35 : 1; g.fillStyle = color; g.fillRect(x, 17 - h / 2, 16, h); g.globalAlpha = 1;
      g.fillStyle = col.fg; DCS.iv.subText(g, s, x + 22, 21, 'left', 12.5, 600); x += 22 + wd + 18;
    }
    return L.length > 0;
  }
  const page = (g, P, h) => ({ clientWidth: W, clientHeight: h || H, paper: P, width: W * P, height: (h || H) * P, getContext: () => g });
  // (a plot that draws itself, p.draw, with its own height p.h: the phasors and the triangles of js/pview.js)
  const paint = (p, to) => { if (p.draw) p.draw(to); else DCS.iv.draw(to, p.spec, null); };
  /** All of them, one under the other: what `one` makes of each, and the height of the page. */
  function each(plots, one) {
    let y = PAD;
    plots.forEach((p, k) => { if (p.spec) p.spec = Object.assign({}, p.spec, { tight: false }); y += one(p, k, y) + PAD; });
    return y;
  }
  function svg(plots) {
    const parts = [];
    const h = each(plots, (p, k, y) => {
      const a = Svg('a' + k + '-'), b = Svg('b' + k + '-'), l = legend(a, p) ? LEG : 0;
      paint(p, page(b, 1, p.h));
      parts.push(`<g transform="translate(0 ${y})">\n${a.done()}\n<g transform="translate(0 ${l})">\n${b.done()}\n</g>\n</g>`);
      return l + (p.h || H);
    });
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${h}" viewBox="0 0 ${W} ${h}" font-family="${FONT}">\n<rect width="${W}" height="${h}" fill="#ffffff"/>\n${parts.join('\n')}\n</svg>\n`;
  }
  function png(plots) {
    const P = 3, big = document.createElement('canvas'), pics = [];
    const h = each(plots, (p, k, y) => {
      const a = document.createElement('canvas'), b = document.createElement('canvas');
      a.width = W * P; a.height = LEG * P;
      const g = a.getContext('2d'); g.scale(P, P);
      const l = legend(g, p) ? LEG : 0;
      paint(p, { clientWidth: W, clientHeight: p.h || H, paper: P, getContext: (q) => b.getContext(q), get width() { return b.width; }, set width(v) { b.width = v; }, get height() { return b.height; }, set height(v) { b.height = v; } });
      if (l) pics.push([a, y]);
      pics.push([b, y + l]);
      return l + (p.h || H);
    });
    big.width = W * P; big.height = h * P;
    const g = big.getContext('2d'); g.fillStyle = '#ffffff'; g.fillRect(0, 0, big.width, big.height);
    for (const [c, y] of pics) g.drawImage(c, 0, y * P);
    return new Promise((ok) => big.toBlob(ok, 'image/png'));
  }

  DCS.export = {
    Svg,
    init(app, ui) {
      const BQ = root.BQ, tp = (k, p) => app.tp(k, p), $ = (s) => document.querySelector('#mbox ' + s);
      /** The plots shown, drawn in the light colours, on white. */
      function onWhite(f) {
        const h = document.documentElement, dark = h.classList.contains('dark'), was = h.classList.contains('light'), sepia = h.classList.contains('sepia');
        h.classList.remove('dark', 'sepia'); h.classList.add('light');
        DCS.render.readColors(); DCS.render.colors().bg = '#ffffff';
        try { return f(ui.plotSpecs()); } finally { if (dark) h.classList.add('dark'); if (sepia) h.classList.add('sepia'); if (!was) h.classList.remove('light'); DCS.render.readColors(); ui.sweep.update(false); app.requestRender(); }
      }
      /** The picture of the plots shown: « svg » → its text, « png » → a promise of its blob; null without a plot. */
      ui.plotPicture = (kind) => onWhite((P) => (P.length ? (kind === 'svg' ? svg(P) : png(P)) : null));
      const KIND = [['csv', 'text/csv'], ['png', 'image/png'], ['svg', 'image/svg+xml']];
      let kind = 'csv';
      ui.exportCurves = () => {
        if (app.quizHidden && app.quizHidden()) return;
        const plots = !ui.sweep.win.hidden && ui.plotSpecs().length > 0, can = { csv: ui.hasCurves(), png: plots, svg: plots };
        if (!can.csv && !plots) return void app.toast(tp(app.digital() ? 'exp_no_d' : 'exp_no'), 4200);
        if (!can[kind]) kind = can.csv ? 'csv' : 'png';
        const name = app.fileName('csv', app.circuit.sweep && !app.circuit.sweep.off && app.circuit.sweep.x ? 'sweep' : '').replace(/\.csv$/, '');
        BQ.app.modal(`<div class="mhead"><h2>${esc(tp('exp_title'))}</h2><button class="hbtn ico" data-act="closemodal" aria-label="${esc(tp('dlg_close'))}">${DCS.X}</button></div>
          <div class="expk" role="radiogroup" aria-label="${esc(tp('exp_title'))}">${KIND.map(([k]) => `<label class="expo${can[k] ? '' : ' na'}"><input type="radio" name="expkind" value="${k}"${k === kind ? ' checked' : ''}${can[k] ? '' : ' disabled'}><span><b>${esc(tp('exp_' + k))}</b><small>${esc(tp(can[k] ? 'exp_' + k + '_d' : k === 'csv' ? 'exp_csv_no' : 'exp_pic_no'))}</small></span></label>`).join('')}</div>
          <label class="expn"><span>${esc(tp('exp_name'))}</span><span class="expf"><input type="text" id="expName" value="${esc(name)}" spellcheck="false" autocomplete="off"><i id="expExt">.${kind}</i></span></label>
          <div class="mrow2 end"><button class="btn" data-act="closemodal">${esc(tp('dlg_cancel'))}</button><button class="btn pri" data-act="expgo">${esc(tp('exp_go'))}</button></div>`);
        $('.expk').addEventListener('change', (e) => { kind = e.target.value; $('#expExt').textContent = '.' + kind; });
        $('#expName').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); go(); } });
      };
      async function go() {
        const q = $('input[name=expkind]:checked'); if (!q) return;
        const k = q.value, ext = '.' + k, typed = $('#expName').value.replace(/[\\/:*?"<>|\u0000-\u001f]+/g, '_').trim() || 'circuit';
        const name = typed.toLowerCase().endsWith(ext) ? typed : typed + ext;
        BQ.app.closeModal();
        let data;
        if (k === 'csv') { const f = ui.curvesFile(true); if (!f) return; data = f.text + '\r\n'; } else data = await ui.plotPicture(k);
        if (data) app.deliver(new File([data], name, { type: KIND.find((x) => x[0] === k)[1] }));
      }
      BQ.app.on('expgo', go);
    }
  };
})(typeof window !== 'undefined' ? window : globalThis);
