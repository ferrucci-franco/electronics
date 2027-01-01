/* Bloquitos — when a simulation runs, and where (the screen of it: app.simUI, js/app.js).
 *
 *   - the computation is the same as one already made (js/simrun.js, keyOf): its result is taken again, nothing runs;
 *   - it is short: it runs in the page at once, as each change is made. Past `sync` ms it is given up and made again
 *     in a worker, which the page watches and can stop;
 *   - the last one took more than `manual` ms: nothing runs by itself any more. The curves stay, said to be those of
 *     before the change, until « Simuler » is pressed. As soon as a run is short again, everything is automatic again.
 */
(function (root) {
  'use strict';
  const BQ = root.BQ, J = BQ.simjob = {};
  // (a test that is not about this sets window.BQ_SIM = { sync: Infinity }: every simulation in the page, whatever the machine)
  J.limits = Object.assign({ sync: root.BQ_DEMO ? Infinity : 200, manual: 500, show: 250 }, root.BQ_SIM);
  const KEEP = 4, kept = new Map();                                      // the last results, by their key
  let est = null;                                                        // how long the last one of this diagram took (ms); null: not known
  let job = null, wk = null, noWorker = false, seq = 0, ended = () => {};

  J.est = () => est;
  /** Another diagram is shown: nothing is known of the time it takes. */
  J.reset = () => { est = null; J.stop(); };
  J.onEnd = (f) => { ended = f; };
  J.job = () => job;
  const keep = (key, e) => { kept.delete(key); kept.set(key, e); while (kept.size > KEEP) kept.delete(kept.keys().next().value); return e; };
  const now = () => performance.now();

  /** What is to be shown of p (simrun.prepare): { out, ms } when there is a result, { wait: 'busy' | 'stale' } otherwise.
   *  go: asked by the user. */
  J.plan = (p, key, go) => {
    const k = kept.get(key);
    if (k) { J.stop(); return keep(key, k); }
    if (job && job.key === key) return { wait: 'busy' };
    if (job) { const ms = now() - job.t0; J.stop(); if (ms > J.limits.manual) est = Math.max(est || 0, ms); }
    if (!go && est > J.limits.manual) return { wait: 'stale' };
    if (!(est > J.limits.sync)) {
      const t0 = now(), out = BQ.simrun.compute(p, J.limits.sync < Infinity ? () => now() - t0 > J.limits.sync : null);
      if (out) { est = now() - t0; return keep(key, { out, ms: est }); }
      est = J.limits.sync + 1;
    }
    start(p, key);
    return { wait: 'busy' };
  };
  /** Ends what runs; asked: by the button, and then nothing starts again by itself. */
  J.stop = (asked) => {
    if (!job) return;
    if (asked) est = Math.max(est || 0, J.limits.manual + 1);
    clearTimeout(job.timer); job = null;
    if (wk) { wk.terminate(); wk = null; }
  };
  function start(p, key) {
    const j = job = { key, id: ++seq, t0: now(), done: 0, seen: false, free: true, timer: 0 };
    const model = JSON.parse(JSON.stringify({ params: p.m.params, blocks: p.m.blocks, wires: p.m.wires, defs: p.m.defs, sim: p.m.sim, sweep: p.m.sweep, ui: p.m.ui }));
    j.timer = setTimeout(() => { j.seen = true; BQ.app.simUI(true); }, J.limits.show);          // (one that ends at once is not announced)
    const end = (e) => { if (job !== j) return; clearTimeout(j.timer); job = null; if (e) { est = e.ms; keep(key, e); } else est = J.limits.manual + 1; ended(key); };
    // without a worker (the app opened as a file, a browser that refuses it): in the page, once it has said so
    const here = () => { noWorker = true; if (wk) { wk.terminate(); wk = null; } if (job !== j) return; j.free = false; j.seen = true; BQ.app.simUI(true); setTimeout(() => { if (job !== j) return; const t0 = now(), out = BQ.simrun.compute(BQ.simrun.prepare(model)); end({ out, ms: now() - t0 }); }, 60); };
    if (noWorker || typeof Worker === 'undefined' || location.protocol === 'file:') { here(); return; }
    try {
      if (!wk) { const v = document.documentElement.dataset.build; wk = new Worker('js/simworker.js' + (v ? '?v=' + v : '')); }
      wk.onerror = (e) => { if (e.preventDefault) e.preventDefault(); here(); };
      wk.onmessage = (e) => {
        const d = e.data;
        if (job !== j || d.id !== j.id) return;
        if (d.error) { console.error('simulation:', d.error); end(null); } else if (d.out) end({ out: d.out, ms: d.ms }); else { j.done = d.done; if (j.seen) BQ.app.simUI(); }
      };
      wk.postMessage({ id: j.id, model });
    } catch (ex) { here(); }
  }
})(window);
