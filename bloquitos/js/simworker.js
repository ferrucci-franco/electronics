/* Bloquitos — the simulations that take long, beside the page (a worker): the page goes on answering meanwhile.
 * It receives { id, model }, tells how far it is ({ id, done: 0 … 1 }) and gives { id, out, ms }, or { id, error }.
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
    const runs = BQ.simrun.compute(p, (done) => { const now = performance.now(); if (now - said > 100) { said = now; self.postMessage({ id, done }); } return false; });
    const out = runs.map((r) => ({ res: r.res, dyn: r.res && !r.res.error ? BQ.engine.dynamics(r.sys, r.res) : null }));
    self.postMessage({ id, out, ms: performance.now() - t0 });
  } catch (ex) { self.postMessage({ id, error: String((ex && ex.message) || ex) }); }
};
