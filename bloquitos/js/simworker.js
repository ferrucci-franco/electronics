/* Bloquitos — the simulations that take long, beside the page (a worker): the page goes on answering meanwhile.
 * It receives { id, model }, tells how far it is ({ id, done: 0 … 1, i: the run of the sweep, part: its
 * points since the last time }), gives each run when it ends ({ id, i, res, dyn }), then { id, n, ms }; or { id, error }.
 * It computes with the very files of the page (js/simrun.js). To stop it, the page ends it: js/simjob.js. */
'use strict';
const V = self.location.search;                                          // (?v=…: the version of the page, tools/stamp.js)
importScripts(...['ranges', 'expr', 'units', 'params', 'weather', 'filesrc', 'blocks', 'sub', 'eig', 'engine', 'i18n', 'dims', 'simrun'].map((f) => f + '.js' + V));
self.postMessage({ ready: true });
self.onmessage = (e) => {
  const { id, model } = e.data, BQ = self.BQ, t0 = performance.now();
  let said = t0;
  try {
    const p = BQ.simrun.prepare(model);
    BQ.simrun.compute(p, (done, i, part) => { const now = performance.now(); if (now - said > 100) { said = now; self.postMessage({ id, done, i, part: part() }); } return false; },
      (i, r) => self.postMessage({ id, i, res: r.res, dyn: r.res.error ? null : BQ.engine.dynamics(r.sys, r.res) }));
    self.postMessage({ id, n: p.sims.length, ms: performance.now() - t0 });
  } catch (ex) { self.postMessage({ id, error: String((ex && ex.message) || ex) }); }
};
