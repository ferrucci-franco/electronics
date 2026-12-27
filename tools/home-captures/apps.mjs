/* What each capture of the home page shows: a short script for each demo, written with the helpers of record.mjs
 * (r.range, r.click, r.drag, r.wait… counted in frames, 24 a second). A demo without `run` has no capture: the
 * home page draws its card without one. `hero: true` marks the ones also recorded large (--hero). */
const WIDE = [1120, 700];   // for a page that puts its plot under its controls in a narrower window
export const APPS = [
  { name: 'complex-numbers-operations', size: WIDE, run: async (r) => {
    await r.range('#ph1', 150, 34); await r.range('#ph2', -150, 30); await r.range('#amp1', 1.8, 18);
    await r.range('#ph2', -40, 24); await r.range('#amp1', 1.1, 14); await r.range('#ph1', 20, 26); } },
  { name: 'complex-multiplication-rotation', before: async (r) => { await r.eval(() => document.getElementById('complexPlane').scrollIntoView({ block: 'end' })); },
    run: async (r) => { await r.wait(6); await r.range('#angleSlider', 200, 44); await r.range('#powerSlider', 5, 36); await r.range('#phaseSlider', 150, 30);
      await r.range('#powerSlider', 1, 18); await r.range('#angleSlider', 45, 18); await r.range('#phaseSlider', 30, 14); } },
  { name: 'complex-exponential-explorer', run: async (r) => { await r.wait(8); await r.click('#mode-complex'); await r.wait(10); await r.click('#btn-play'); await r.wait(130); } },
  { name: 'complex-exponentials-and-phasors', run: async (r) => {
    await r.range('#slPhi', 150, 44); await r.range('#slA', 2, 24); await r.range('#slOmega', 1.5, 26);
    await r.range('#slOmega', 1, 16); await r.range('#slA', 1, 16); await r.range('#slPhi', -30, 26); } },
  { name: 'damped-complex-exponential', run: async (r) => {
    await r.range('#slSigma', -9, 34); await r.range('#slOmega', 40, 30); await r.range('#slSigma', 3, 34);
    await r.range('#slOmega', 100, 22); await r.range('#slSigma', -2, 24); } },
  { name: 'damped-complex-exponential-discrete', run: async (r) => {
    await r.range('#slAngZ', 55, 36); await r.range('#slAbsZ', 0.86, 28); await r.range('#slAbsZ', 1.0, 30);
    await r.range('#slAngZ', 20, 26); await r.range('#slAbsZ', 0.95, 18); } },
  { name: 'fourier-series-2d', run: async (r) => {
    await r.wait(14); await r.click('#presetTriangle'); await r.wait(26); await r.click('#presetSawtooth'); await r.wait(26);
    await r.click('#presetRcCharge'); await r.wait(26); await r.click('#presetSquare'); await r.wait(10); await r.range(1, 0.3, 22); await r.range(1, 1.27, 16); } },
  { name: 'adjustable-filters', run: async (r) => {
    await r.range('#fc1', 3.2, 40); await r.range('#freq', 3.4, 36); await r.range('#fc1', 2.39794, 30); await r.range('#freq', 2.54407, 30); } },
  { name: 'chirp', run: async (r) => {
    await r.range('#fc1', 3.6, 40); await r.range('#fc2', 1.6, 34); await r.range('#fc1', 2.398, 30); await r.range('#fc2', 2.176, 26); } },
  { name: 'sampling-aliasing', run: async (r) => { await r.wait(8); await r.click('#sweepBtn'); await r.wait(150); } },
  { name: 'correlation-discrete', run: async (r) => { await r.range('#lSlider', 4, 40); await r.range('#lSlider', -4, 62); await r.range('#lSlider', 0, 34); } },
  { name: 'step-response', run: async (r) => {
    await r.range(2, 0.05, 30); await r.range(2, 0.8, 40); await r.range(1, 1700, 34); await r.range(2, 0.2, 30); await r.range(1, 1000, 26); } },
  { name: 'closed-loop-control', run: async (r) => { await r.range('#k-slider', 2.7, 50); await r.range('#k-slider', 0.2, 56); await r.range('#k-slider', 1.4, 34); } },
  { name: 'power-converters', size: WIDE, run: async (r) => { await r.range(1, 78, 40); await r.range(1, 25, 46); await r.range(0, 400000, 30); await r.range(0, 50000, 22); await r.range(1, 50, 20); } },
  { name: 'quadrature-encoder-animation', size: WIDE, run: async (r) => { await r.click('#btnConst'); await r.range('#rpm', 6, 30); await r.wait(60); await r.range('#rpm', -5, 36); await r.wait(36); } },
  { name: 'monte-carlo-pi-estimation', size: WIDE, run: async (r) => { await r.wait(6); await r.click('#playPauseBtn'); await r.wait(40); await r.range('#speedSlider', 400, 30); await r.wait(84); } },
  { name: 'pendulum-imu', size: WIDE, run: async (r) => { await r.wait(6); await r.click('#runBtn'); await r.wait(160); } },
  { name: 'fourier-series-3d', run: async (r) => {
    await r.wait(6); await r.click('#presetHeart'); await r.wait(8); await r.click('#viewPlane'); await r.wait(8); await r.click('#animationEnabled'); await r.click('#playPauseBtn'); await r.wait(150); } },
  { name: 'fourier-series-and-forier-transform', run: async (r) => {
    await r.wait(10); await r.click('#signal-square'); await r.wait(34); await r.click('#signal-triangle'); await r.wait(34); await r.click('#signal-sine'); await r.wait(20); } },
  { name: 'fourier-oscilloscope_and_spectrum', settle: 45, run: async (r) => { await r.wait(6); await r.click('#start-btn'); await r.wait(170); } },
  // (a pair of poles is one element of the drawing: the pointer takes its upper pole)
  { name: 'laplace-explorer', run: async (r) => {
    await r.wait(6); const b = await r.el('#splane-svg g.sp-item').boundingBox(), x = b.x + b.width / 2, y = b.height > 40 ? b.y + 9 : b.y + b.height / 2; await r.drag([[x, y], [x + 36, y - 50], [x - 30, y + 34], [x, y]], 34); await r.range('#k-slider', 2.2, 26); await r.range('#k-slider', 1, 20); } },
  { name: 'LTI-systems-discrete', size: WIDE, run: async (r) => {
    await r.wait(8); await r.click('text:IIR 2'); await r.wait(26); await r.select('#inputType', 'step'); await r.wait(26); await r.click('text:FIR 4'); await r.wait(26);
    await r.click('text:IIR 6'); await r.wait(26); await r.select('#inputType', 'impulse'); await r.click('text:IIR LP 1'); await r.wait(20); } },
  { name: 'bloquitos', size: WIDE, hero: true, query: '?ex=msd', init: () => { try { localStorage.setItem('bq.tour', '1'); } catch (e) { /* no storage */ } },
    run: async (r) => { await r.wait(10); await r.click('label.animck'); await r.wait(6); await r.click('#plPlay'); await r.wait(150); } },
  // (this page has one theme only)
  { name: 'shower-control', themes: ['light'], step: 220, run: async (r) => {
    await r.wait(6); await r.click('#btn-demarrer'); await r.range('#sl-angle', 75, 20); await r.wait(50); await r.range('#sl-angle', 110, 16); await r.wait(50); await r.range('#sl-angle', 92, 14); await r.wait(40); } },
  { name: 'pid-tuning', size: WIDE, run: async (r) => {
    await r.wait(6); await r.click('text:PI'); await r.wait(14); await r.range(1, 1500, 40); await r.wait(8); await r.range(1, 500, 40); await r.range(1, 800, 20); } },
  { name: 'circuit-simulator', hero: true, before: async (r) => { await r.eval(() => { const a = DCS.app; a.openInTab(DCS.examples.get('rlc'), 'RLC'); }); },
    run: async (r) => { await r.wait(10); await r.click('.chip[data-show="animate"]'); await r.wait(60); await r.click('#waveBtn'); await r.wait(90); } },
  // the sheet of measurements is filled as a student does at the bench (an RC, R = 1 kΩ, C = 100 nF): the Bode plot builds up
  { name: 'bode-measure', size: WIDE, blend: 14, before: async (r) => { await r.eval(() => document.querySelector('table').scrollIntoView({ block: 'center' })); },
    run: async (r) => {
      await r.wait(8); const fc = 1 / (2 * Math.PI * 1000 * 100e-9);
      for (const [i, f] of [100, 300, 800, 1600, 3000, 8000, 20000, 50000].entries()) {
        const row = r.pg.locator('table tbody tr').nth(i).locator('input'), g = 1 / Math.hypot(1, f / fc), dt = Math.atan(f / fc) / (2 * Math.PI * f) * 1e6;
        const b = await row.nth(0).boundingBox(); if (b) await r.to(b.x + b.width / 2, b.y + b.height / 2, 5);
        for (const [k, v] of [f, 2, +(2 * g).toPrecision(3), +dt.toPrecision(3)].entries()) { await row.nth(k).fill(String(v)); await row.nth(k).dispatchEvent('change'); }
        await r.wait(11);
      }
      await r.wait(34); } },
  { name: 'dsp-with-arduino-and-esp32', before: async (r) => { await r.el('text:3').click(); },
    run: async (r) => { await r.wait(8); await r.range('#step3MaNSlider', 14, 44); await r.range('#step3F0LogSlider', 3, 40); await r.range('#step3MaNSlider', 5, 30); } },
  { name: 'room-acoustic-response', before: async (r) => { await r.eval(() => document.getElementById('p-L').scrollIntoView({ block: 'center' })); },
    run: async (r) => { await r.wait(6); await r.range('#p-L', 9, 40); await r.range('#p-W', 7, 34); await r.range('#p-H', 3.6, 24); await r.range('#p-L', 5, 24); await r.range('#p-W', 4, 20); await r.range('#p-H', 2.7, 14); } },
  // (the pendulum is shown in its 3D view)
  { name: 'pendulum', before: async (r) => { await r.el('text:3').click(); await r.pg.waitForTimeout(400); await r.el('#btnSim').click(); await r.el('.pend-view-btn[data-view="3d"]').click(); await r.pg.waitForTimeout(600);
      // …seen from closer: the wheel over the view, as a visitor does
      const c = await r.eval(() => { const b = [...document.querySelectorAll('canvas')].map((e) => e.getBoundingClientRect()).filter((b) => b.width > 100 && b.top > innerHeight * 0.4)[0]; return b ? [b.left + b.width / 2, b.top + b.height / 2] : null; });
      if (c) { await r.pg.mouse.move(c[0], c[1]); for (let i = 0; i < 4; i++) { await r.pg.mouse.wheel(0, -120); await r.pg.waitForTimeout(60); } await r.pg.waitForTimeout(400); } },
    run: async (r) => { await r.wait(8); await r.click('text:▶ Start'); await r.wait(160); } },
  // unditas is another repository: UNDITAS says where a copy of it is served (its `npm run dev`), else the published one.
  { name: 'unditas', hero: true, url: process.env.UNDITAS || 'https://ferrucci-franco.github.io/timeseries-explorer/', english: false, loadWait: 3500,
    before: async (r) => { await r.pg.waitForFunction(() => window.app && window.app.plotManager, null, { timeout: 60000 });
      await r.eval(async () => { const call = (n, a) => window.app._aiRunner().call(n, a, { client: 'capture', connection: 'c1' });
        const a = await call('open_file', { example: 'lorenz' }); await call('set_animation', { plot: a.result.plots[0].id, speed: 1, play: true }); }); await r.pg.waitForTimeout(3500); },
    run: async (r) => { await r.wait(168); } },
  // discrete-cos-video is a film on YouTube: nothing of this site to record.
];
