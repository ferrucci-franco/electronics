/* Component catalogue: terminals, properties and symbols (USA and IEC/European styles).
 * Geometry is in grid units, in the component's local frame; the editor rotates (0..3 quarter turns,
 * clockwise on screen) and mirrors (flip: y -> -y, before the rotation) that frame. */
(function (root) {
  'use strict';

  // LED colours: typical forward voltage at about 10 mA and the colour of the light
  const LED_COLORS = {
    red: { vf: 1.8, rgb: [255, 45, 45] }, orange: { vf: 2.0, rgb: [255, 140, 20] }, yellow: { vf: 2.1, rgb: [255, 215, 0] },
    green: { vf: 2.2, rgb: [40, 220, 70] }, blue: { vf: 3.0, rgb: [50, 120, 255] }, white: { vf: 3.1, rgb: [255, 255, 255] }
  };
  // rotary track: radius and angles (degrees, y downwards) of the ends A (α = 0) and B (α = 1): a half circle
  // below the pivot, so that the leads come in straight and the wiper lead comes from the top
  const ROT = { R: 1.3, a0: 180, a1: 0 };
  const potAngle = (c) => ROT.a0 + (ROT.a1 - ROT.a0) * Math.max(0, Math.min(1, c.props.alpha));
  const potX = (c) => -1.2 + 2.4 * Math.max(0, Math.min(1, c.props.alpha));
  // fraction of the resistance between A and the wiper: linear, or logarithmic (audio) taper
  const potFrac = (c) => { const a = Math.max(0, Math.min(1, c.props.alpha)); return c.props.taper === 'log' ? (Math.pow(10, 2 * a) - 1) / 99 : a; };
  const isDiode = (c) => c.type === 'diode' || c.type === 'schottky' || c.type === 'led' || c.type === 'zener';
  // switches: the toggle switch keeps its position; the push button is closed only while it is held down
  // (normally open) or opened while held (normally closed). Held buttons live here, never in the saved circuit.
  const pressed = new Set();
  const isSwitch = (c) => c.type === 'switch' || c.type === 'button';
  // meters and control sensors: 'A' reads a current (0 Ω), 'V' a voltage (open circuit)
  const meterKind = (c) => (c.type === 'ammeter' || c.type === 'isense' ? 'A' : c.type === 'voltmeter' || c.type === 'vsense' ? 'V' : null);
  const isDep = (c) => c.type === 'depv' || c.type === 'depi';
  // the control of a dependent source: the sensor (or meter) named in props.ctrl
  const ctrlOf = (c, circuit) => (c.props.ctrl ? circuit.comps.find(s => meterKind(s) && s.name === c.props.ctrl) || null : null);
  // gain symbol and unit by the kind of source: VCVS μ, CCVS r_m, VCCS g_m, CCCS β
  function depKind(c, circuit) {
    const s = ctrlOf(c, circuit), cur = s && meterKind(s) === 'A';
    if (c.type === 'depv') return cur ? { sym: 'r<sub>m</sub>', unit: 'Ω', code: 'ccvs', x: 'i' } : { sym: 'μ', unit: 'V/V', code: 'vcvs', x: 'v' };
    return cur ? { sym: 'β', unit: 'A/A', code: 'cccs', x: 'i' } : { sym: 'g<sub>m</sub>', unit: 'S', code: 'vccs', x: 'v' };
  }
  // op-amp internal supplies: the local y of the upper side (−1, or +1 when mirrored) and the end of the stubs
  const opampUp = (c) => (c.flip ? 1 : -1);
  const SUP_END = 2.35, SUP_X = -0.6, SUP_Y0 = 1.3;   // stub: x, from the edge (|y| = 1.3) to |y| = SUP_END

  /* Varying sources: a voltage or current source can follow V + A·sin(2π f t) (or a triangle, or a square wave)
   * instead of a constant. A circuit with no capacitor and no inductor stays a DC circuit: each instant is solved
   * as a DC operating point (quasi-static), shown slowly enough to watch the voltages, the currents and the
   * operating points move; with capacitors or inductors the instants are linked (transient.js). The time is
   * shared by the whole app (wave.t, seconds of the circuit: the app shows it in slow motion). */
  const WAVE_T = { slow: 20, normal: 8, fast: 3 };      // (the three speeds of the older versions: periods, s)
  const F_DEF = 50;
  // (cos: the sources of an electrotechnics sheet are cosines, v = √2·V·cos(ωt + φ), and the phasors are read against a
  // cosine: the convention of the sheet, set by js/app.js from the circuit)
  const wave = { t: 0, paused: false, scrub: false, cos: false };   // scrub: the time is held by a finger on the time plot
  const WAVES = { sine: 1, square: 1, tri: 1, saw: 1 };
  const waving = (c) => ((c.type === 'vsource' || c.type === 'isource') && WAVES[c.props.wave] === 1) || c.type === 'acv' || c.type === 'src3';
  const srcKey = (c) => (c.type === 'vsource' || c.type === 'acv' ? 'V' : 'I');
  // the value of a source now (its constant value, its offset plus the sine or the triangle, or for a square
  // wave its high value V (I) during the first duty·T of each period and its low value lo for the rest; a
  // sawtooth starts each period at its lowest, offset − amplitude, rises in a straight line to offset +
  // amplitude over the whole period and falls back at once)
  // (t: at another instant than now, for the plot against time)
  const waveFreq = (c) => (c.props.f > 0 ? +c.props.f : c.props.speed && WAVE_T[c.props.speed] ? 1 / WAVE_T[c.props.speed] : F_DEF);
  const wavePeriod = (c) => 1 / waveFreq(c);
  const dutyOf = (c) => Math.max(0, Math.min(100, c.props.duty != null ? +c.props.duty : 50)) / 100;
  /* Switches worked by a clock: a toggle switch (or a changeover switch, 'spdt') can open and close by itself,
   * closed (on contact A) during the first duty·T of each period, open (on contact B) for the rest: the ideal
   * switch of a chopper, with no gate drive to draw. Such a switch is not a wire that comes and goes (the nodes
   * would change at every edge): it is an element of the circuit, a short circuit or an open circuit by the
   * instant (see netlist.js). props.hold fixes its state (a copy of the circuit taken at one instant).
   * props.start 'off' turns the sequence over: open (on B) during the first duty·T, closed (on A) for the rest,
   * so that two switches with the same frequency and duty cycle, one of each kind, are complementary. */
  const clocked = (c) => (c.type === 'switch' || c.type === 'spdt') && (c.props.drive === 'clk' || c.props.drive === 'sync');
  /* A switch can also follow the clock of another one (props.drive 'sync', props.link: the name of that
   * switch, props.rel 'same' or 'inv'): one switch sets the frequency and the duty cycle of a whole bridge.
   * syncLinks copies the frequency, the duty cycle and the sequence of the leading switch into the follower
   * (inverted for 'inv'), so that everything else reads a follower as any switch worked by a clock; it gives
   * the followers whose leading switch is missing (a name that no switch worked by its own clock bears). */
  const ownClock = (c) => (c.type === 'switch' || c.type === 'spdt') && c.props.drive === 'clk';
  const follows = (c) => (c.type === 'switch' || c.type === 'spdt') && c.props.drive === 'sync';
  const leaderOf = (c, circuit) => (c.props.link ? circuit.comps.find(m => m !== c && ownClock(m) && m.name === c.props.link) || null : null);
  // (the followers without their leading switch: open, on B, all the time)
  const unlinked = new Set();
  const syncLinks = (circuit) => {
    const lost = [];
    for (const c of circuit.comps) {
      if (!follows(c)) continue;
      const m = leaderOf(c, circuit);
      if (!m) { lost.push(c); unlinked.add(c.id); continue; }
      unlinked.delete(c.id);
      c.props.f = m.props.f; c.props.duty = m.props.duty;
      if ('speed' in m.props) c.props.speed = m.props.speed;
      c.props.start = (m.props.start === 'off') !== (c.props.rel === 'inv') ? 'off' : 'on';
    }
    return lost;
  };
  /* A switch can also be worked by a voltage (props.drive 'volt'): the voltage read by a sensor v_x
   * (props.ctrl), compared with a threshold. Closed (on contact A) while v_x is above it, or below it
   * (props.when 'lo'): the switches of an inverter driven by a comparator (sine against triangle: SPWM).
   * The threshold is the middle of the two levels the sensor can read (props.th 'auto': the saturation
   * voltages of the op-amp that drives it, the two values of a square wave, …; see netlist.js), or props.vth
   * (props.th 'set'). Such a switch is an element with two states that the solver chooses (closed, open);
   * vsw holds the state of the last solution shown (for the drawing), vthOf the threshold found. */
  const vdriven = (c) => (c.type === 'switch' || c.type === 'spdt') && c.props.drive === 'volt';
  const vctrlOf = (c, circuit) => (c.props.ctrl ? circuit.comps.find(s => meterKind(s) === 'V' && s.name === c.props.ctrl) || null : null);
  const vsw = new Map(), vthOf = new Map();
  // worked by something else than a hand: an element of the circuit, not a wire that comes and goes
  const driven = (c) => clocked(c) || vdriven(c);
  const clkOn = (c, t) => {
    if (c.props.hold != null) return !!c.props.hold;
    if (follows(c) && unlinked.has(c.id)) return false;
    const ph = (t === undefined ? wave.t : t) * waveFreq(c);
    return (ph - Math.floor(ph) < dutyOf(c)) !== (c.props.start === 'off');
  };
  const clkInv = (c) => clocked(c) && c.props.start === 'off';
  const isClosed = (c, t) => (c.type === 'switch' ? (clocked(c) ? clkOn(c, t) : vdriven(c) ? !!vsw.get(c.id) : !!c.props.closed) : c.type === 'button' ? (c.props.nc === 'nc') !== pressed.has(c.id) : false);
  // changeover switch: 0 = the common terminal on contact A, 1 = on contact B
  const spdtPos = (c, t) => (clocked(c) ? (clkOn(c, t) ? 0 : 1) : vdriven(c) ? (vsw.get(c.id) ? 0 : 1) : c.props.pos === 'b' ? 1 : 0);
  // a switch that a tap throws (not the push button, held; not one worked by a clock)
  const toggles = (c) => (c.type === 'switch' || c.type === 'spdt') && !driven(c);
  const throwSwitch = (c) => { if (c.type === 'spdt') c.props.pos = c.props.pos === 'b' ? 'a' : 'b'; else c.props.closed = !c.props.closed; };
  // something of the circuit follows the time by itself: a varying source, a switch worked by a clock
  const varying = (c) => waving(c) || clocked(c);
  const clkProps = (spdt) => [
    { key: 'drive', type: 'select', options: ['drive_man', 'drive_clk', 'drive_sync', 'drive_volt'], vals: ['man', 'clk', 'sync', 'volt'], def: 'man', help: 'drive_help' },
    { key: 'f', unit: 'Hz', def: 1000, min: 1e-3, max: 1e7, show: ownClock },
    { key: 'duty', unit: '%', def: 50, min: 0, max: 100, show: ownClock },
    { key: 'start', type: 'select', options: spdt ? ['start_a', 'start_b'] : ['start_on', 'start_off'], vals: ['on', 'off'], def: 'on', show: ownClock },
    { key: 'link', type: 'select', def: '', show: follows },
    { key: 'rel', type: 'select', options: ['rel_same', 'rel_inv'], vals: ['same', 'inv'], def: 'same', show: follows },
    { key: 'ctrl', type: 'select', def: '', show: vdriven },
    { key: 'when', type: 'select', options: ['when_hi', 'when_lo'], vals: ['hi', 'lo'], def: 'hi', show: vdriven },
    { key: 'th', type: 'select', options: ['th_auto', 'th_set'], vals: ['auto', 'set'], def: 'auto', show: vdriven },
    { key: 'vth', unit: 'V', def: 0, min: -1e6, max: 1e6, show: c => vdriven(c) && c.props.th === 'set' }
  ];
  // the threshold of a switch worked by a voltage: set by hand, or the one found (undefined: not found yet)
  const vthText = (c, f) => { const o = vthOf.get(c.id); return c.props.th === 'set' ? f(+c.props.vth || 0, 'V') : o ? f(o.th, 'V') : '?'; };
  // (inv.: the sequence turned over, see props.start; a follower: the name of its leading switch)
  const clkText = (c, f) => (vdriven(c) ? (c.props.ctrl || '?') + (c.props.when === 'lo' ? ' < ' : ' > ') + vthText(c, f) : follows(c) ? (c.props.rel === 'inv' ? '≠ ' : '= ') + (c.props.link || '?') : f(waveFreq(c), 'Hz') + ' · ' + Math.round(dutyOf(c) * 100) + ' %' + (clkInv(c) ? ' inv.' : ''));
  const srcValue = (c, t) => {
    // (an AC source of an electrotechnics sheet: RMS value and phase in degrees, v = √2·V·cos(2π f t + φ); a sine
    // on a sheet that keeps the other convention)
    if (c.type === 'acv') return Math.SQRT2 * (+c.props.Vrms || 0) * Math.sin(2 * Math.PI * (t === undefined ? wave.t : t) * waveFreq(c) + (+c.props.ph || 0) * Math.PI / 180 + (wave.cos ? Math.PI / 2 : 0));
    const v = +c.props[srcKey(c)] || 0;
    if (!waving(c)) return v;
    const ph = (t === undefined ? wave.t : t) * waveFreq(c), x = ph - Math.floor(ph);
    if (c.props.wave === 'square') return x < dutyOf(c) ? v : (+c.props.lo || 0);
    if (c.props.wave === 'tri') return v + (+c.props.amp || 0) * (x < 0.25 ? 4 * x : x < 0.75 ? 2 - 4 * x : 4 * x - 4);
    if (c.props.wave === 'saw') return v + (+c.props.amp || 0) * (2 * x - 1);
    return v + (+c.props.amp || 0) * Math.sin(2 * Math.PI * ph);
  };
  // the fractions of the period where the wave jumps or bends (the time steps end there)
  const waveEdges = (c) => (c.type === 'acv' ? null : clocked(c) ? (follows(c) && unlinked.has(c.id) ? [] : dutyOf(c) > 0 && dutyOf(c) < 1 ? [0, dutyOf(c)] : []) : c.props.wave === 'square' ? (dutyOf(c) > 0 && dutyOf(c) < 1 ? [0, dutyOf(c)] : []) : c.props.wave === 'tri' ? [0.25, 0.75] : c.props.wave === 'saw' ? [0] : null);
  const sine = (c) => c.props.wave === 'sine';
  const square = (c) => c.props.wave === 'square';
  const tri = (c) => c.props.wave === 'tri';
  const saw = (c) => c.props.wave === 'saw';
  const waveProps = (unit, amp) => [
    { key: 'wave', type: 'select', options: ['wave_dc', 'wave_sine', 'wave_square', 'wave_tri', 'wave_saw'], vals: ['dc', 'sine', 'square', 'tri', 'saw'], def: 'dc', help: 'wave_help' },
    { key: 'amp', unit, def: amp, min: 0, max: unit === 'V' ? 1e6 : 1e3, show: c => sine(c) || tri(c) || saw(c) },
    // square wave: the main value (V, I) is the high value; lo the low value, duty the % of the period high
    { key: 'lo', unit, def: 0, min: unit === 'V' ? -1e6 : -1e3, max: unit === 'V' ? 1e6 : 1e3, show: square },
    { key: 'duty', unit: '%', def: 50, min: 0, max: 100, show: square },
    { key: 'f', unit: 'Hz', def: F_DEF, min: 1e-3, max: 1e7, show: waving }
  ];
  // the value written on a source, kept short (its symbol already shows the waveform): the constant value; or
  // "V0 ± amplitude" for a sine, a triangle or a sawtooth ("± amplitude" around zero), "low / high" for a square wave (with
  // its duty cycle when it is not 50 %); and the frequency on a line of its own
  const srcText = (c, f, u) => {
    const main = c.props[u === 'V' ? 'V' : 'I'];
    if (!waving(c)) return f(main, u);
    let s;
    if (square(c)) {
      const lo = +c.props.lo || 0, d = Math.round(+c.props.duty);
      s = (lo ? f(lo, u) : '0') + ' / ' + f(main, u) + (d !== 50 ? ' · ' + d + ' %' : '');
    } else s = (+main ? f(main, u) + ' ' : '') + '± ' + f(c.props.amp, u);
    return s + '\n' + f(waveFreq(c), 'Hz');
  };

  // output saturation of the dependent sources: a check box and the two limits (V or A)
  const satProps = (unit, m) => [
    { key: 'sat', type: 'bool', def: false },
    { key: 'smax', unit, def: m, min: -1e6, max: 1e6, show: c => c.props.sat },
    { key: 'smin', unit, def: -m, min: -1e6, max: 1e6, show: c => c.props.sat }
  ];
  const satText = (c, f, u) => {
    if (!c.props.sat) return '';
    const lo = Math.min(c.props.smin, c.props.smax), hi = Math.max(c.props.smin, c.props.smax);
    return lo === -hi ? ' ±' + f(hi, u) : ' [' + f(lo, u) + ', ' + f(hi, u) + ']';
  };

  // an angle in degrees, short: 0°, −120°, 30,5°
  const fmtDeg = (d) => { const r = Math.round(d * 10) / 10; return (r < 0 ? '−' : '') + String(Math.abs(r)).replace('.', root.DCS && root.DCS.units && root.DCS.units.isComma && root.DCS.units.isComma() ? ',' : '.') + '°'; };
  const TYPES = {
    resistor: {
      prefix: 'R', terms: [[-2, 0], [2, 0]], box: [-2, -0.75, 2, 0.75],
      props: [{ key: 'R', unit: 'Ω', def: 1000, min: 1e-3, max: 1e10 }],
      valueText: (c, f) => f(c.props.R, 'Ω')
    },
    // capacitor and inductor: the circuit is no longer a DC circuit, it is simulated in time (transient.js).
    // V0, I0: the voltage (+ on the terminal of the voltage reference) and the current (along the current
    // reference) at t = 0
    capacitor: {
      prefix: 'C', terms: [[-2, 0], [2, 0]], box: [-2, -0.9, 2, 0.9],
      props: [{ key: 'C', unit: 'F', def: 1e-6, min: 1e-15, max: 1e3 }, { key: 'V0', unit: 'V', def: 0, min: -1e6, max: 1e6, help: 'ic_help' }],
      valueText: (c, f) => f(c.props.C, 'F') + (c.props.V0 ? ' · V₀ = ' + f(c.props.V0, 'V') : '')
    },
    inductor: {
      // (its box no taller than that of a resistor: its name and its readings were pushed a row away from the coil)
      prefix: 'L', terms: [[-2, 0], [2, 0]], box: [-2, -0.75, 2, 0.75],
      props: [{ key: 'L', unit: 'H', def: 0.1, min: 1e-12, max: 1e6 }, { key: 'I0', unit: 'A', def: 0, min: -1e3, max: 1e3, help: 'ic_help' }],
      valueText: (c, f) => f(c.props.L, 'H') + (c.props.I0 ? ' · I₀ = ' + f(c.props.I0, 'A') : '')
    },
    vsource: {
      prefix: 'V', terms: [[-2, 0], [2, 0]], box: [-2, -1, 2, 1], defRot: 1,
      props: [{ key: 'V', unit: 'V', def: 5, min: -1e6, max: 1e6 }].concat(waveProps('V', 1)),
      valueText: (c, f) => srcText(c, f, 'V')
    },
    isource: {
      prefix: 'I', terms: [[-2, 0], [2, 0]], box: [-2, -1, 2, 1], defRot: 3,
      props: [{ key: 'I', unit: 'A', def: 1e-3, min: -1e3, max: 1e3 }].concat(waveProps('A', 5e-4)),
      valueText: (c, f) => srcText(c, f, 'A')
    },
    /* Electrotechnics sheets (circuit.kind === 'power'): an AC source given by its RMS value and its phase in
     * degrees. Its frequency is that of the sheet (props.f, kept equal to it by the app); at the voltage of the
     * sheet, its value follows a change of that voltage. */
    acv: {
      prefix: 'V', terms: [[-2, 0], [2, 0]], box: [-2, -1, 2, 1], defRot: 1, power: true,
      props: [
        { key: 'Vrms', unit: 'V', def: 230, min: 0, max: 1e6 },
        { key: 'ph', unit: '°', def: 0, min: -360, max: 360 },
        { key: 'f', unit: 'Hz', def: 50, min: 1, max: 1e4, show: () => false }
      ],
      valueText: (c, f) => f(c.props.Vrms, 'V') + (+c.props.ph ? ' ∠' + fmtDeg(c.props.ph) : '')
    },
    /* Three-phase blocks and loads given by their plate (electrotechnics sheets). Each is expanded by the netlist
     * into primitive elements (sources, R, L, C) at the frequency of the sheet; the solver does not know them.
     * Terminals: L1, L2, L3 (and N for a star with its neutral), 2 apart, on one side of the block. */
    src3: {
      prefix: 'G', power: true, block: true, terms: [[3, -3], [3, -1], [3, 1], [3, 3]], termNames: ['L1', 'L2', 'L3', 'N'],
      pins: (c) => (c.props.conn === 'D' ? [[3, -3], [3, -1], [3, 1]] : [[3, -3], [3, -1], [3, 1], [3, 3]]).map(([x, y]) => ({ x, y })),
      box: [-2, -3.8, 3, 3.8],
      props: [
        { key: 'conn', type: 'select', options: ['conn_Y', 'conn_D'], vals: ['Y', 'D'], def: 'Y' },
        { key: 'U', unit: 'V', def: 400, min: 0, max: 1e6 },
        { key: 'seq', type: 'select', options: ['seq_dir', 'seq_inv'], vals: ['dir', 'inv'], def: 'dir' },
        { key: 'ph', unit: '°', def: 0, min: -360, max: 360 },
        { key: 'f', unit: 'Hz', def: 50, min: 1, max: 1e4, show: () => false }
      ],
      valueText: (c, f) => f(c.props.U, 'V') + ' · ' + (c.props.conn === 'D' ? 'Δ' : 'Y') + (c.props.seq === 'inv' ? ' · L1 L3 L2' : '') + (+c.props.ph ? ' ∠' + fmtDeg(c.props.ph) : '')
    },
    load3: {
      prefix: 'Z', power: true, block: true, terms: [[-3, -3], [-3, -1], [-3, 1], [-3, 3]], termNames: ['L1', 'L2', 'L3', 'N'],
      pins: (c) => (c.props.conn === 'D' ? [[-3, -3], [-3, -1], [-3, 1]] : [[-3, -3], [-3, -1], [-3, 1], [-3, 3]]).map(([x, y]) => ({ x, y })),
      box: [-3, -3.8, 2.2, 3.8],
      props: [
        { key: 'conn', type: 'select', options: ['conn_Y', 'conn_D'], vals: ['Y', 'D'], def: 'Y' },
        { key: 'def', type: 'select', options: ['def_Z', 'def_plate'], vals: ['Z', 'plate'], def: 'Z' },
        { key: 'zt', type: 'select', options: ['zt_R', 'zt_RL', 'zt_RC'], vals: ['R', 'RL', 'RC'], def: 'RL', show: (c) => c.props.def !== 'plate' },
        { key: 'R', unit: 'Ω', def: 40, min: 0, max: 1e9, show: (c) => c.props.def !== 'plate' },
        { key: 'L', unit: 'H', def: 0.1, min: 0, max: 1e6, show: (c) => c.props.def !== 'plate' && c.props.zt === 'RL' },
        { key: 'C', unit: 'F', def: 100e-6, min: 1e-12, max: 1e3, show: (c) => c.props.def !== 'plate' && c.props.zt === 'RC' },
        { key: 'Un', unit: 'V', def: 400, min: 1, max: 1e6, show: (c) => c.props.def === 'plate' },
        { key: 'Pn', unit: 'W', def: 3000, min: 0, max: 1e9, show: (c) => c.props.def === 'plate' },
        { key: 'cos', unit: '', def: 0.8, min: 0.01, max: 1, show: (c) => c.props.def === 'plate' },
        { key: 'qk', type: 'select', options: ['q_ind', 'q_cap'], vals: ['ind', 'cap'], def: 'ind', show: (c) => c.props.def === 'plate' && +c.props.cos < 1 }
      ],
      valueText: (c, f) => (c.props.conn === 'D' ? 'Δ · ' : 'Y · ') + (c.props.def === 'plate' ? f(c.props.Pn, 'W') + ' · ' + f(c.props.Un, 'V') + ' · cos φ ' + (+c.props.cos).toFixed(2) : f(c.props.R, 'Ω') + (c.props.zt === 'RL' ? ' + ' + f(c.props.L, 'H') : c.props.zt === 'RC' ? ' + ' + f(c.props.C, 'F') : ''))
    },
    plate1: {
      prefix: 'Z', power: true, block: true, terms: [[-2, 0], [2, 0]], box: [-2, -0.75, 2, 0.75],
      props: [
        { key: 'Un', unit: 'V', def: 230, min: 1, max: 1e6 },
        { key: 'Pn', unit: 'W', def: 1000, min: 0, max: 1e9 },
        { key: 'cos', unit: '', def: 0.8, min: 0.01, max: 1 },
        { key: 'qk', type: 'select', options: ['q_ind', 'q_cap'], vals: ['ind', 'cap'], def: 'ind', show: (c) => +c.props.cos < 1 }
      ],
      valueText: (c, f) => f(c.props.Pn, 'W') + ' · ' + f(c.props.Un, 'V') + '\ncos φ ' + (+c.props.cos).toFixed(2) + (+c.props.cos < 1 ? (c.props.qk === 'cap' ? ' cap.' : ' ind.') : '')
    },
    bank3: {
      prefix: 'CB', power: true, block: true, terms: [[-3, -2], [-3, 0], [-3, 2]], termNames: ['L1', 'L2', 'L3'], box: [-3, -2.8, 2.2, 2.8],
      props: [
        { key: 'conn', type: 'select', options: ['conn_Y', 'conn_D'], vals: ['Y', 'D'], def: 'D' },
        { key: 'mode', type: 'select', options: ['bank_Q', 'bank_C'], vals: ['Q', 'C'], def: 'Q' },
        { key: 'Qc', unit: 'var', def: 2000, min: 0, max: 1e9, show: (c) => c.props.mode !== 'C' },
        { key: 'Un', unit: 'V', def: 400, min: 1, max: 1e6, show: (c) => c.props.mode !== 'C' },
        { key: 'C', unit: 'F', def: 10e-6, min: 1e-12, max: 1e3, show: (c) => c.props.mode === 'C' }
      ],
      valueText: (c, f) => (c.props.conn === 'D' ? 'Δ · ' : 'Y · ') + (c.props.mode === 'C' ? '3 × ' + f(c.props.C, 'F') : f(c.props.Qc, 'var') + ' · ' + f(c.props.Un, 'V'))
    },
    motor: {
      prefix: 'M', power: true, block: true, terms: [[-3, -2], [-3, 0], [-3, 2]], termNames: ['L1', 'L2', 'L3'],
      pins: (c) => (c.props.phs === '1' ? [[-3, -1], [-3, 1]] : [[-3, -2], [-3, 0], [-3, 2]]).map(([x, y]) => ({ x, y })),
      box: [-3, -2.3, 2.3, 2.3],
      props: [
        { key: 'phs', type: 'select', options: ['mot_3', 'mot_1'], vals: ['3', '1'], def: '3' },
        { key: 'Pn', unit: 'W', def: 4000, min: 1, max: 1e9 },
        { key: 'eta', unit: '%', def: 85, min: 5, max: 99.9 },
        { key: 'cosn', unit: '', def: 0.82, min: 0.05, max: 0.999 },
        { key: 'Un', unit: 'V', def: 400, min: 1, max: 1e6 },
        { key: 'load', unit: '%', def: 100, min: 0, max: 125 }
      ],
      valueText: (c, f) => f(c.props.Pn, 'W') + ' · ' + f(c.props.Un, 'V') + '\n' + Math.round(+c.props.load) + ' %'
    },
    /* A load that deforms the current (electrotechnics sheets): presets of usual appliances, calibrated to draw
     * Pₙ at Uₙ (P.nlParts: a diode bridge with C ∥ R; the incandescent lamp, a resistance) */
    nlload: {
      prefix: 'Z', power: true, block: true, terms: [[-2, 0], [2, 0]], box: [-2, -0.75, 2, 0.75],
      props: [
        // (another appliance: its usual rated power)
        { key: 'preset', type: 'select', options: ['nl_led', 'nl_cfl', 'nl_psu', 'nl_inc'], vals: ['led', 'cfl', 'psu', 'inc'], def: 'led',
          onChange: (c) => { c.props.Pn = { led: 10, cfl: 15, psu: 200, inc: 60 }[c.props.preset] || c.props.Pn; } },
        { key: 'Pn', unit: 'W', def: 10, min: 0.1, max: 1e6 },
        { key: 'Un', unit: 'V', def: 230, min: 1, max: 1e6 }
      ],
      valueText: (c, f, tr) => (tr ? tr('nls_' + c.props.preset) : c.props.preset) + ' · ' + f(c.props.Pn, 'W')
    },
    /* The power analyser (electrotechnics sheets), wired by the student as the real instrument: four inputs of
     * voltage (L1, L2, L3, N, at the bottom) and three sockets I1, I2, I3 (on the right) for the leads of its
     * clamps (type clamp) put on the conductors. It draws no current; what it reads is worked out from one period
     * of the steady state (P.meter). */
    analyzer: {
      prefix: 'W', power: true, terms: [[-3, 3], [-1, 3], [1, 3], [3, 3], [5, -3], [5, -2], [5, -1]], termNames: ['L1', 'L2', 'L3', 'N', 'I1', 'I2', 'I3'], box: [-4.2, -3.6, 5, 3],
      props: []
    },
    // a clamp of the analyser: on a wire, its arrow along the wire (the positive direction of the current); its
    // lead (one terminal, a step from the wire) is wired to a socket I1, I2 or I3 of the analyser
    clamp: {
      prefix: 'K', power: true, terms: [[0, 1]], termNames: ['I'], box: [-0.75, -1.3, 0.75, 1],
      props: []
    },
    lamp: {
      prefix: 'LP', terms: [[-2, 0], [2, 0]], box: [-2, -2.1, 2, 1.0],
      props: [
        { key: 'lmodel', type: 'select', options: ['lamp_lin', 'lamp_real'], def: 'lin', vals: ['lin', 'real'], help: 'lamp_help' },
        { key: 'Vn', unit: 'V', def: 12, min: 0.1, max: 1e4 },
        { key: 'Pn', unit: 'W', def: 5, min: 1e-3, max: 1e5 },
        { key: 'look', type: 'select', options: ['lamp_sym', 'lamp_bulb'], def: 'lamp_sym' }
      ],
      valueText: (c, f) => f(c.props.Vn, 'V') + ' · ' + f(c.props.Pn, 'W')
    },
    // dependent sources: value = k · (control variable); the control is a sensor anywhere in the circuit
    // (optional output saturation: the output is held between a lower and an upper limit, e.g. the supply
    // rails of an amplifier modelled by its gain)
    depv: {
      prefix: 'E', terms: [[-2, 0], [2, 0]], box: [-2, -1.05, 2, 1.05], defRot: 1,
      props: [{ key: 'ctrl', type: 'select', def: '' }, { key: 'k', unit: (c, ckt) => depKind(c, ckt).unit, def: 2, min: -1e9, max: 1e9 }].concat(satProps('V', 15)),
      valueText: (c, f) => depText(c) + satText(c, f, 'V')
    },
    depi: {
      prefix: 'G', terms: [[-2, 0], [2, 0]], box: [-2, -1.05, 2, 1.05], defRot: 3,
      props: [{ key: 'ctrl', type: 'select', def: '' }, { key: 'k', unit: (c, ckt) => depKind(c, ckt).unit, def: 0.01, min: -1e9, max: 1e9 }].concat(satProps('A', 0.01)),
      valueText: (c, f) => depText(c) + satText(c, f, 'A')
    },
    // control sensors: a small ammeter (a wire that measures i_x) and a small voltmeter (open, measures v_x)
    isense: { prefix: 'ix', terms: [[-1, 0], [1, 0]], box: [-1, -0.75, 1, 0.6], props: [] },
    vsense: { prefix: 'vx', terms: [[-1, 0], [1, 0]], box: [-1, -0.6, 1, 0.6], defRot: 1, props: [] },
    ammeter: { prefix: 'AM', terms: [[-2, 0], [2, 0]], box: [-2, -1, 2, 1], props: [] },
    voltmeter: { prefix: 'VM', terms: [[-2, 0], [2, 0]], box: [-2, -1, 2, 1], defRot: 1, props: [] },
    switch: {
      prefix: 'S', terms: [[-2, 0], [2, 0]], box: [-2, -1.15, 2, 0.45],
      props: [{ key: 'closed', type: 'bool', def: false, show: c => !driven(c) }].concat(clkProps()),
      valueText: (c, f, t) => (driven(c) ? clkText(c, f) : t(c.props.closed ? 'sw_closed' : 'sw_open'))
    },
    // changeover switch (SPDT): the common terminal goes to contact A or to contact B
    spdt: {
      prefix: 'S', terms: [[-2, 0], [2, -1], [2, 1]], termNames: ['C', 'A', 'B'], box: [-2, -1.85, 2, 1.85],
      props: [{ key: 'pos', type: 'select', options: ['spdt_a', 'spdt_b'], vals: ['a', 'b'], def: 'a', show: c => !driven(c) }].concat(clkProps(true)),
      valueText: (c, f) => (driven(c) ? clkText(c, f) : '')
    },
    button: {
      prefix: 'S', terms: [[-2, 0], [2, 0]], box: [-2, -1.6, 2, 0.75],
      props: [{ key: 'nc', type: 'select', options: ['no', 'nc'], def: 'no' }],
      valueText: (c, f, t) => t('pb_' + c.props.nc)
    },
    diode: {
      prefix: 'D', terms: [[-2, 0], [2, 0]], box: [-2, -0.8, 2, 0.8],
      props: [
        { key: 'model', type: 'select', options: ['ideal', 'cvd', 'exact'], def: 'cvd' },
        { key: 'Vf', unit: 'V', def: 0.7, min: 0, max: 10, show: c => c.props.model === 'cvd' },
        { key: 'rd', unit: 'Ω', def: 0, min: 0, max: 1e6, show: c => c.props.model === 'cvd' },
        { key: 'Is', unit: 'A', def: 1e-14, min: 1e-20, max: 1e-3, show: c => c.props.model === 'exact' },
        { key: 'N', unit: '', def: 1, min: 0.5, max: 5, show: c => c.props.model === 'exact' },
        { key: 'bd', type: 'bool', def: false },
        { key: 'Vbr', unit: 'V', def: 100, min: 0.1, max: 1e5, show: c => c.props.bd }
      ],
      valueText: (c, f, t) => t('model_' + c.props.model + '_short')
    },
    schottky: {
      prefix: 'D', terms: [[-2, 0], [2, 0]], box: [-2, -0.8, 2, 0.8],
      props: [
        { key: 'model', type: 'select', options: ['ideal', 'cvd', 'exact'], def: 'cvd' },
        { key: 'Vf', unit: 'V', def: 0.3, min: 0, max: 10, show: c => c.props.model === 'cvd' },
        { key: 'rd', unit: 'Ω', def: 0, min: 0, max: 1e6, show: c => c.props.model === 'cvd' },
        { key: 'Is', unit: 'A', def: 1e-8, min: 1e-20, max: 1e-3, show: c => c.props.model === 'exact' },
        { key: 'N', unit: '', def: 1.05, min: 0.5, max: 5, show: c => c.props.model === 'exact' },
        { key: 'bd', type: 'bool', def: false },
        { key: 'Vbr', unit: 'V', def: 40, min: 0.1, max: 1e5, show: c => c.props.bd }
      ],
      valueText: (c, f, t) => t('model_' + c.props.model + '_short')
    },
    // Zener diode: conducts forward like a diode and, reverse biased, holds −V_Z (breakdown), with r_z
    zener: {
      prefix: 'DZ', terms: [[-2, 0], [2, 0]], box: [-2, -0.8, 2, 0.8],
      props: [
        { key: 'model', type: 'select', options: ['ideal', 'cvd', 'exact'], def: 'cvd' },
        { key: 'Vz', unit: 'V', def: 5.1, min: 0.1, max: 1e4 },
        { key: 'rz', unit: 'Ω', def: 0, min: 0, max: 1e6, show: c => c.props.model === 'cvd' },
        { key: 'Vf', unit: 'V', def: 0.7, min: 0, max: 10, show: c => c.props.model === 'cvd' },
        { key: 'rd', unit: 'Ω', def: 0, min: 0, max: 1e6, show: c => c.props.model === 'cvd' },
        { key: 'Is', unit: 'A', def: 1e-14, min: 1e-20, max: 1e-3, show: c => c.props.model === 'exact' },
        { key: 'N', unit: '', def: 1, min: 0.5, max: 5, show: c => c.props.model === 'exact' }
      ],
      valueText: (c, f) => 'Vz = ' + f(c.props.Vz, 'V')
    },
    led: {
      prefix: 'LED', terms: [[-2, 0], [2, 0]], box: [-2, -1.25, 2, 0.8],
      props: [
        { key: 'color', type: 'select', options: ['red', 'orange', 'yellow', 'green', 'blue', 'white'], def: 'red', onChange: c => { c.props.Vf = LED_COLORS[c.props.color].vf; } },
        { key: 'model', type: 'select', options: ['cvd', 'exact'], def: 'cvd' },
        { key: 'Vf', unit: 'V', def: 1.8, min: 0.5, max: 6 },
        { key: 'rd', unit: 'Ω', def: 0, min: 0, max: 1e6, show: c => c.props.model === 'cvd' },
        { key: 'Imax', unit: 'A', def: 0.02, min: 1e-4, max: 10 },
        { key: 'bd', type: 'bool', def: false },
        { key: 'Vbr', unit: 'V', def: 5, min: 0.1, max: 1e3, show: c => c.props.bd }
      ],
      valueText: (c, f, t) => t(c.props.color) + ' · ' + f(c.props.Vf, 'V')
    },
    rgbled: {
      prefix: 'LED', terms: [[-3, -2], [-3, 0], [-3, 2], [3, 0]], termNames: ['R', 'G', 'B', 'COM'], box: [-3, -2.4, 3, 2.4],
      props: [
        { key: 'common', type: 'select', options: ['cc', 'ca'], def: 'cc' },
        { key: 'model', type: 'select', options: ['cvd', 'exact'], def: 'cvd' },
        { key: 'VfR', unit: 'V', def: 2.0, min: 0.5, max: 6 },
        { key: 'VfG', unit: 'V', def: 3.0, min: 0.5, max: 6 },
        { key: 'VfB', unit: 'V', def: 3.1, min: 0.5, max: 6 },
        { key: 'Imax', unit: 'A', def: 0.02, min: 1e-4, max: 10 }
      ],
      valueText: (c, f, t) => 'RGB · ' + t(c.props.common)
    },
    pot: {
      prefix: 'P', terms: [[-2, 0], [2, 0], [0, -2]], termNames: ['A', 'B', 'W'], box: [-2, -2, 2, 1.65],
      props: [
        { key: 'R', unit: 'Ω', def: 10000, min: 1, max: 1e10 },
        { key: 'alpha', type: 'slider', def: 0.5 },
        { key: 'ctl', type: 'select', options: ['slider', 'knob'], def: 'slider' },
        { key: 'taper', type: 'select', options: ['lin', 'log'], def: 'lin' }
      ],
      valueText: (c, f) => f(c.props.R, 'Ω') + ' · ' + Math.round(c.props.alpha * 100) + ' %'
    },
    ground: { prefix: 'GND', terms: [[0, 0]], box: [-0.9, -0.2, 0.9, 1.6], props: [] },
    opamp: {
      prefix: 'U', terms: [[-3, 1], [-3, -1], [3, 0]], termNames: ['+', '−', 'out'], box: [-3, -2.5, 3, 2.5],
      props: [
        { key: 'sat', type: 'bool', def: true },
        { key: 'Vpos', unit: 'V', def: 15, min: -1e4, max: 1e4, show: c => c.props.sat },
        { key: 'Vneg', unit: 'V', def: -15, min: -1e4, max: 1e4, show: c => c.props.sat }
      ]
    },
    bjt: {
      prefix: 'Q', terms: [[-2, 0], [1, -2], [1, 2]], termNames: ['B', 'C', 'E'], box: [-2, -2, 1.8, 2],
      props: [
        { key: 'pol', type: 'select', options: ['npn', 'pnp'], def: 'npn' },
        { key: 'model', type: 'select', options: ['simple', 'em'], def: 'simple' },
        { key: 'beta', unit: '', def: 100, min: 1, max: 1e5 },
        { key: 'Vbe', unit: 'V', def: 0.7, min: 0, max: 5, show: c => c.props.model !== 'em' },
        { key: 'Vcesat', unit: 'V', def: 0.2, min: 0, max: 5, show: c => c.props.model !== 'em' },
        { key: 'Is', unit: 'A', def: 1e-14, min: 1e-20, max: 1e-6, show: c => c.props.model === 'em' },
        { key: 'betaR', unit: '', def: 1, min: 0.01, max: 1e3, show: c => c.props.model === 'em' },
        { key: 'VA', unit: 'V', def: 100, min: 0, max: 1e4, show: c => c.props.model === 'em' }
      ],
      valueText: (c, f, t) => 'β = ' + c.props.beta + (c.props.model === 'em' ? ' · ' + t('model_em_short') : '')
    },
    // enhancement MOSFET, body tied to the source (3 terminals); a switch (R_on) or the square law
    mosfet: {
      prefix: 'M', terms: [[-2, 0], [1, -2], [1, 2]], termNames: ['G', 'D', 'S'], box: [-2, -2, 1.8, 2],
      props: [
        { key: 'pol', type: 'select', options: ['nmos', 'pmos'], def: 'nmos' },
        { key: 'model', type: 'select', options: ['sw', 'sq'], def: 'sw', help: 'mos_help' },
        { key: 'Vth', unit: 'V', def: 2, min: 0, max: 100 },
        { key: 'Ron', unit: 'Ω', def: 1, min: 1e-3, max: 1e6, show: c => c.props.model !== 'sq' },
        { key: 'K', unit: 'A/V²', def: 0.05, min: 1e-9, max: 1e3, show: c => c.props.model === 'sq' },
        { key: 'lambda', unit: '1/V', def: 0, min: 0, max: 1, show: c => c.props.model === 'sq' }
      ],
      valueText: (c, f) => 'Vth = ' + f(c.props.Vth, 'V')
    }
  };

  function depText(c) {
    const k = +c.props.k;
    const ks = Math.abs(k) >= 1e4 || (Math.abs(k) < 1e-3 && k !== 0) ? k.toExponential(2).replace(/\.?0+e/, 'e') : String(+k.toPrecision(4));
    return ks + '·' + (c.props.ctrl || '?');
  }

  function defaults(type) {
    const p = {};
    for (const d of TYPES[type].props) p[d.key] = Array.isArray(d.def) ? d.def.slice() : d.def;
    return p;
  }

  /* ---------- reference directions chosen by the user ----------
   * refV: terminal marked + for the voltage (0 = terminal 1, 1 = terminal 2)
   * refI: reference arrow of the current (0 = from terminal 1 to terminal 2 through the element, 1 = reverse)
   * Defaults: passive convention, except the sources (generator convention, positive values when they deliver).
   * Meters keep the reference of their own + terminal. */
  function defRef(type) {
    if (type === 'vsource' || type === 'depv' || type === 'acv') return { refV: 0, refI: 1 };
    if (type === 'isource' || type === 'depi') return { refV: 1, refI: 0 };
    // a Zener works reverse biased: + on the cathode, so that V_Z and the current read positive
    if (type === 'zener') return { refV: 1, refI: 1 };
    return { refV: 0, refI: 0 };
  }
  const flippable = (c) => TYPES[c.type].terms.length === 2 && c.type !== 'ground' && !meterKind(c);
  // passive elements always use the passive convention (the current arrow enters through +): flipping the
  // voltage reference flips the current reference with it. Only the sources can take the generator convention.
  const isDyn = (c) => c.type === 'capacitor' || c.type === 'inductor';
  const passiveOnly = (c) => c.type === 'resistor' || c.type === 'lamp' || isDyn(c) || isDiode(c) || isSwitch(c) || c.type === 'spdt';
  // incandescent lamp: a resistance V_n²/P_n; brightness ~ P/P_n; above about 1.1 V_n it overheats
  const lampState = (c, r) => {
    if (!r) return null;
    const b = Math.abs(r.p) / Math.max(1e-12, c.props.Pn);
    return { b, state: Math.abs(r.v) > 1.1 * c.props.Vn ? 'hot' : b > 0.5 ? 'on' : b > 0.02 ? 'dim' : 'off' };
  };
  function refs(c) {
    let d = defRef(c.type);
    if (c.type === 'resistor' || c.type === 'lamp' || isDyn(c)) {
      // a resistor has no polarity: by default + is the upper (or left) terminal, passive convention
      const [t0, t1] = terminals(c);
      const first = t0[1] < t1[1] || (t0[1] === t1[1] && t0[0] <= t1[0]);
      d = { refV: first ? 0 : 1, refI: first ? 0 : 1 };
    }
    if (!flippable(c)) return d;
    const refV = c.refV === 1 || c.refV === 0 ? c.refV : d.refV;
    if (passiveOnly(c)) return { refV, refI: refV };
    return { refV, refI: c.refI === 1 || c.refI === 0 ? c.refI : d.refI };
  }
  // values in the user's reference directions (passive convention values r.v, r.i come from the solver)
  function signed(c, r) {
    const f = refs(c);
    return { v: (f.refV ? -1 : 1) * r.v, i: (f.refI ? -1 : 1) * r.i, passive: f.refV === f.refI };
  }

  /* ---------- frame transform ----------
   * A quarter turn rot (0..3, clockwise on screen), a mirror flip (y → −y, before the turn) and, on the
   * electrotechnics sheets, an eighth of a turn more for a two-terminal element (diag: rot·90° + 45°). In
   * diagonal its body keeps its size and its leads get longer: its terminals, at ±2√2 along its axis, fall on
   * the grid at (±2, ±2). */
  const R2 = Math.SQRT1_2;
  // the linear part [a, b, cc, d]: x' = a·x + cc·y, y' = b·x + d·y
  function matrix(c) {
    const r = ((c.rot || 0) % 4 + 4) % 4;
    let a, b, cc, d;
    if (c.diag) { a = r === 0 || r === 3 ? R2 : -R2; b = r < 2 ? R2 : -R2; cc = -b; d = a; }
    else switch (r) {
      case 1: a = 0; b = 1; cc = -1; d = 0; break;
      case 2: a = -1; b = 0; cc = 0; d = -1; break;
      case 3: a = 0; b = -1; cc = 1; d = 0; break;
      default: a = 1; b = 0; cc = 0; d = 1;
    }
    if (c.flip) { cc = -cc; d = -d; }
    return [a, b, cc, d];
  }
  function toWorld(c, lx, ly) {
    const [a, b, cc, d] = matrix(c);
    return [c.x + a * lx + cc * ly, c.y + b * lx + d * ly];
  }
  function toLocal(c, wx, wy) {
    // (an orthogonal matrix: its inverse is its transpose)
    const [a, b, cc, d] = matrix(c), x = wx - c.x, y = wy - c.y;
    return [a * x + b * y, cc * x + d * y];
  }
  // the types that can be put in diagonal (two terminals, electrotechnics sheets)
  const diagOK = (type) => !!TYPES[type] && TYPES[type].terms.length === 2 && type !== 'ground' && (!!TYPES[type].power || POWER_TOO.has(type));
  // pins and box of a component: fixed for most, a function of the properties for the digital blocks (digital.js)
  function termsOf(c) {
    const T = TYPES[c.type];
    if (c.diag) return T.terms.map(([x, y]) => [x * Math.SQRT2, y]);
    return T.pins ? T.pins(c).map(p => [p.x, p.y]) : T.terms;
  }
  function boxOf(c) { const T = TYPES[c.type]; return T.boxOf ? T.boxOf(c) : T.box; }
  function terminals(c) { return termsOf(c).map(([x, y]) => toWorld(c, x, y)).map(p => (c.diag ? [Math.round(p[0]), Math.round(p[1])] : p)); }
  function hit(c, wx, wy, pad) {
    const [lx, ly] = toLocal(c, wx, wy);
    const b = boxOf(c);
    pad = pad || 0;
    return lx >= b[0] - pad && lx <= b[2] + pad && ly >= b[1] - pad && ly <= b[3] + pad;
  }
  function bounds(c) {
    const b = boxOf(c);
    const pts = [toWorld(c, b[0], b[1]), toWorld(c, b[2], b[3])];
    // (in diagonal, the four corners)
    if (c.diag) {
      const q = [toWorld(c, b[0], b[3]), toWorld(c, b[2], b[1])].concat(pts);
      return [Math.min(...q.map(p => p[0])), Math.min(...q.map(p => p[1])), Math.max(...q.map(p => p[0])), Math.max(...q.map(p => p[1]))];
    }
    return [Math.min(pts[0][0], pts[1][0]), Math.min(pts[0][1], pts[1][1]), Math.max(pts[0][0], pts[1][0]), Math.max(pts[0][1], pts[1][1])];
  }

  /* ---------- symbols ---------- */
  // P is a pen in the local frame: P.line(pts), P.poly(pts, fill), P.circle(x, y, r, fill), P.plus(x, y, s),
  // P.minus(x, y, s), P.text(x, y, str, size), P.arrow(x1, y1, x2, y2, head). Glyphs stay upright on screen.
  // the small square wave next to a switch worked by a clock
  // (it starts high, closed first; low when the sequence is turned over)
  // the mark of a switch worked by a voltage: a small comparator (a triangle), with a bubble when it closes
  // on a low voltage
  function cmpMark(P, x, y, lo) {
    const w = 0.28;
    P.line([[x - w, y - w], [x + w, y], [x - w, y + w], [x - w, y - w]], 0.6);
    if (lo) P.circle(x + w + 0.09, y, 0.09, false);
  }
  function clkMark(P, x, y, inv) {
    const w = 0.3, h = inv ? -0.3 : 0.3;
    P.line([[x - 2 * w, y - h / 2], [x - w, y - h / 2], [x - w, y + h / 2], [x, y + h / 2], [x, y - h / 2], [x + w, y - h / 2], [x + w, y + h / 2], [x + 2 * w, y + h / 2]], 0.6);
  }
  // a small star (Y, with its neutral point marked when it has one) or triangle (Δ) of three branches around
  // (x, y), of size r; boxes: the branches drawn as small rectangles (impedances)
  function starOrDelta(P, x, y, r, delta, neutral, boxes) {
    const pt = (a, k) => [x + k * Math.cos(a), y + k * Math.sin(a)];
    const ang = [-Math.PI / 2, Math.PI / 6, 5 * Math.PI / 6];
    // one branch from a to b, with a small rectangle in its middle when boxes
    const branch = (a, b) => {
      if (!boxes) { P.line([a, b]); return; }
      const m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], L = Math.hypot(b[0] - a[0], b[1] - a[1]), h = Math.min(0.32, L * 0.3);
      const u = [(b[0] - a[0]) / L * h, (b[1] - a[1]) / L * h], n = [-u[1] * 0.5, u[0] * 0.5];
      P.line([a, [m[0] - u[0], m[1] - u[1]]]); P.line([[m[0] + u[0], m[1] + u[1]], b]);
      P.poly([[m[0] - u[0] + n[0], m[1] - u[1] + n[1]], [m[0] + u[0] + n[0], m[1] + u[1] + n[1]], [m[0] + u[0] - n[0], m[1] + u[1] - n[1]], [m[0] - u[0] - n[0], m[1] - u[1] - n[1]]], false);
    };
    if (delta) { const v = ang.map(a => pt(a, r)); for (let k = 0; k < 3; k++) branch(v[k], v[(k + 1) % 3]); }
    else {
      for (const a of ang) branch([x, y], pt(a, r));
      if (neutral) P.circle(x, y, 0.13, true);
    }
  }
  // the sockets of the clamps of an analyser (on the right) and its inputs of voltage (at the bottom)
  function anSockets(P) {
    [-3, -2, -1].forEach((y, k) => { P.line([[4, y], [5, y]]); P.text(3.3, y, 'I' + (k + 1), 0.42); });
    [-3, -1, 1, 3].forEach((x, k) => { P.line([[x, 2.4], [x, 3]]); P.circle(x, 1.85, 0.22, false); P.text(x, 1.25, ['L1', 'L2', 'L3', 'N'][k], 0.42); });
  }
  const SYM = {
    resistor(P, c, us) {
      if (us) {
        P.line([[-2, 0], [-1.2, 0], [-1, -0.4], [-0.6, 0.4], [-0.2, -0.4], [0.2, 0.4], [0.6, -0.4], [1, 0.4], [1.2, 0], [2, 0]]);
      } else {
        P.line([[-2, 0], [-1.2, 0]]); P.line([[1.2, 0], [2, 0]]);
        P.poly([[-1.2, -0.4], [1.2, -0.4], [1.2, 0.4], [-1.2, 0.4]], false);
      }
    },
    // capacitor: two plates. Inductor: four humps (USA), a filled bar (IEC)
    capacitor(P) {
      P.line([[-2, 0], [-0.22, 0]]); P.line([[0.22, 0], [2, 0]]);
      P.thick([[-0.22, -0.7], [-0.22, 0.7]]); P.thick([[0.22, -0.7], [0.22, 0.7]]);
    },
    inductor(P, c, us) {
      if (us) {
        const pts = [[-2, 0], [-1.2, 0]];
        for (let h = 0; h < 4; h++) for (let k = 1; k <= 10; k++) { const a = Math.PI * k / 10; pts.push([-1.2 + 0.6 * h + 0.3 * (1 - Math.cos(a)), -0.42 * Math.sin(a)]); }
        pts.push([2, 0]);
        P.line(pts);
      } else {
        P.line([[-2, 0], [-1.2, 0]]); P.line([[1.2, 0], [2, 0]]);
        P.poly([[-1.2, -0.32], [1.2, -0.32], [1.2, 0.32], [-1.2, 0.32]], true);
      }
    },
    vsource(P, c, us) {
      P.circle(0, 0, 0.9, false);
      if (c && c.props && waving(c)) {
        // a varying source: a sine (or a square wave) inside the circle (level on screen), the + terminal marked outside
        P.line([[-2, 0], [-0.9, 0]]); P.line([[0.9, 0], [2, 0]]);
        const across = (c.rot || 0) % 2 === 1, pts = [];
        if (square(c)) for (const [u, w] of [[-0.6, 0.28], [-0.3, 0.28], [-0.3, -0.28], [0.3, -0.28], [0.3, 0.28], [0.6, 0.28]]) pts.push(across ? [w, u] : [u, w]);
        else if (tri(c)) for (const [u, w] of [[-0.6, 0], [-0.3, -0.3], [0.3, 0.3], [0.6, 0]]) pts.push(across ? [w, u] : [u, w]);
        // (a sawtooth: two teeth, each rising to the right on screen and falling straight down)
        else if (saw(c)) for (const [u, w] of [[-0.6, 0.28], [0, -0.28], [0, 0.28], [0.6, -0.28], [0.6, 0.28]]) pts.push(across ? [w, u] : [u, w]);
        else for (let k = 0; k <= 16; k++) { const u = -0.55 + 1.1 * k / 16, w = -0.3 * Math.sin(Math.PI * 2 * k / 16); pts.push(across ? [w, u] : [u, w]); }
        P.line(pts);
        P.plus(-1.45, -0.7, 0.36);
        return;
      }
      if (us) {
        P.line([[-2, 0], [-0.9, 0]]); P.line([[0.9, 0], [2, 0]]);
        P.plus(-0.42, 0, 0.36); P.minus(0.42, 0, 0.36);
      } else {
        P.line([[-2, 0], [2, 0]]);
        P.plus(-1.45, -0.7, 0.36);
      }
    },
    /* three-phase blocks: a box with its terminals on one side (L1, L2, L3, N), the star or the triangle drawn
     * inside; a small sine for a source, a rectangle (impedance), capacitor plates or an M for the loads */
    src3(P, c) {
      const d = c && c.props.conn === 'D', ys = d ? [-3, -1, 1] : [-3, -1, 1, 3];
      P.poly([[-2, -3.6], [2, -3.6], [2, 3.6], [-2, 3.6]], false);
      ys.forEach((y, k) => { P.line([[2, y], [3, y]]); P.text(1.4, y, ['L1', 'L2', 'L3', 'N'][k], 0.42); });
      starOrDelta(P, -0.35, 0.2, 1.05, d, !d);
      const pts = [];
      for (let k = 0; k <= 12; k++) pts.push([-1.25 + 1.2 * k / 12, -2.55 - 0.32 * Math.sin(Math.PI * 2 * k / 12)]);
      P.line(pts, 0.8);
      P.text(0.45, -2.55, '3~', 0.62);
    },
    load3(P, c) {
      const d = c && c.props.conn === 'D', ys = d ? [-3, -1, 1] : [-3, -1, 1, 3];
      P.poly([[-2, -3.6], [2, -3.6], [2, 3.6], [-2, 3.6]], false);
      ys.forEach((y, k) => { P.line([[-3, y], [-2, y]]); P.text(-1.4, y, ['L1', 'L2', 'L3', 'N'][k], 0.42); });
      starOrDelta(P, 0.35, 0.3, 1.05, d, !d, true);
    },
    nlload(P) {
      P.line([[-2, 0], [-1.2, 0]]); P.line([[1.2, 0], [2, 0]]);
      P.poly([[-1.2, -0.5], [1.2, -0.5], [1.2, 0.5], [-1.2, 0.5]], false);
      // (a current in short peaks)
      P.line([[-0.95, 0.1], [-0.55, 0.1], [-0.42, -0.32], [-0.3, 0.1], [0.3, 0.1], [0.42, 0.32], [0.55, 0.1], [0.95, 0.1]], 0.8);
    },
    analyzer(P) {
      P.poly([[-4, -3.4], [4, -3.4], [4, 2.4], [-4, 2.4]], false);
      // the screen
      // (solved: what it reads, on a wide screen; else, or too small to be read, a wave and a spectrum)
      if (P.lit && P.readout(-3.5, -3.0, 2.6, 0.75, P.lit)) { P.poly([[-3.6, -3.05], [2.75, -3.05], [2.75, 0.8], [-3.6, 0.8]], false); return anSockets(P); }
      P.poly([[-3.4, -2.9], [1.4, -2.9], [1.4, 0.7], [-3.4, 0.7]], false);
      const pts = [];
      for (let k = 0; k <= 16; k++) pts.push([-3.0 + 2.0 * k / 16, -1.9 - 0.55 * Math.sin(Math.PI * 2 * k / 16)]);
      P.line(pts, 0.7);
      [[-0.6, 0.9], [-0.2, 0.5], [0.2, 0.3], [0.6, 0.2], [1.0, 0.12]].forEach(([x, h]) => P.line([[x, 0.35], [x, 0.35 - 1.6 * h]], 1.6));
      P.text(-2.0, 0.05, 'P Q S', 0.42);
      anSockets(P);
    },
    clamp(P) {
      // the jaw around the conductor, the arrow along it, and its lead (wired to the analyser)
      P.circle(0, 0, 0.55, false);
      P.line([[-0.2, -0.52], [0.2, -0.52]], 1.4);
      P.arrow(-0.5, -0.95, 0.5, -0.95, 0.3);
      P.line([[0, 0.55], [0, 1]]);
    },
    plate1(P) {
      P.line([[-2, 0], [-1.2, 0]]); P.line([[1.2, 0], [2, 0]]);
      P.poly([[-1.2, -0.5], [1.2, -0.5], [1.2, 0.5], [-1.2, 0.5]], false);
      P.text(0, 0, 'P · cos φ', 0.42);
    },
    bank3(P, c) {
      const d = !c || c.props.conn !== 'Y';
      P.poly([[-2, -2.6], [2, -2.6], [2, 2.6], [-2, 2.6]], false);
      [-2, 0, 2].forEach((y, k) => { P.line([[-3, y], [-2, y]]); P.text(-1.4, y, ['L1', 'L2', 'L3'][k], 0.42); });
      // two capacitor plates and the connection
      P.line([[0.2, -1.6], [0.2, -0.7]], 1.3); P.line([[0.6, -1.6], [0.6, -0.7]], 1.3);
      P.line([[-0.3, -1.15], [0.2, -1.15]]); P.line([[0.6, -1.15], [1.1, -1.15]]);
      starOrDelta(P, 0.4, 1.15, 0.75, d, false);
    },
    motor(P, c) {
      const one = c && c.props.phs === '1', ys = one ? [-1, 1] : [-2, 0, 2];
      // (each lead up to the circle)
      ys.forEach((y) => P.line([[-3, y], [-Math.sqrt(2.1 * 2.1 - y * y), y]]));
      P.circle(0, 0, 2.1, false);
      P.text(0, -0.45, 'M', 1.0);
      P.text(0, 0.7, one ? '1~' : '3~', 0.55);
    },
    // AC source of an electrotechnics sheet: a sine in the circle, as a varying voltage source
    acv(P, c) {
      P.circle(0, 0, 0.9, false);
      P.line([[-2, 0], [-0.9, 0]]); P.line([[0.9, 0], [2, 0]]);
      const across = c && (c.rot || 0) % 2 === 1, pts = [];
      // (in diagonal: the sine level on screen, in the local frame)
      const ex = c && c.diag ? toLocal({ x: 0, y: 0, rot: c.rot, flip: c.flip, diag: true }, 1, 0) : null, ey = ex ? toLocal({ x: 0, y: 0, rot: c.rot, flip: c.flip, diag: true }, 0, 1) : null;
      for (let k = 0; k <= 16; k++) { const u = -0.55 + 1.1 * k / 16, w = -0.3 * Math.sin(Math.PI * 2 * k / 16); pts.push(ex ? [u * ex[0] + w * ey[0], u * ex[1] + w * ey[1]] : across ? [w, u] : [u, w]); }
      P.line(pts);
      P.plus(-1.45, -0.7, 0.36);
    },
    isource(P, c, us) {
      P.circle(0, 0, 0.9, false);
      P.line([[-2, 0], [-0.9, 0]]); P.line([[0.9, 0], [2, 0]]);
      if (us) P.arrow(-0.55, 0, 0.55, 0, 0.32);
      else { P.line([[0, -0.9], [0, 0.9]]); P.arrow(1.1, 0, 1.75, 0, 0.32); }
    },
    ammeter(P) {
      P.circle(0, 0, 0.9, false);
      P.line([[-2, 0], [-0.9, 0]]); P.line([[0.9, 0], [2, 0]]);
      P.text(0, 0, 'A', 1.05);
      P.plus(-1.45, -0.6, 0.32);
    },
    voltmeter(P) {
      P.circle(0, 0, 0.9, false);
      P.line([[-2, 0], [-0.9, 0]]); P.line([[0.9, 0], [2, 0]]);
      P.text(0, 0, 'V', 1.05);
      P.plus(-1.45, -0.6, 0.32);
    },
    // lamp: the classic symbol (USA: a filament loop in a circle; IEC: a cross in a circle) or a drawing of a
    // bulb in its socket; the glass takes the colour of the light (P.lit = [brightness, overheated])
    lamp(P, c, us) {
      const b = P.lit ? P.lit[0] : 0, hot = P.lit && P.lit[1];
      const glow = hot ? '255,90,40' : '255,205,40';
      if (c.props.look === 'lamp_bulb') {
        // a bulb standing on its socket: both leads come in straight, in line with the pins, to the two sides
        // of the base; the glass rises to one side of the line
        const cy = -1.25, R = 0.8;
        const pts = [];
        for (let k = 0; k <= 28; k++) { const a = Math.PI * (0.75 + 1.5 * k / 28); pts.push([Math.cos(a) * R, cy + Math.sin(a) * R]); }
        pts.push([0.32, -0.3], [-0.32, -0.3]);
        P.poly(pts, b > 0.01 ? `rgb(${glow})` : false, b > 0.01 ? 0.15 + 0.75 * Math.sqrt(Math.min(1, b)) : 1);
        // the base with its threads
        P.poly([[-0.42, -0.3], [0.42, -0.3], [0.42, 0.3], [-0.42, 0.3]], false);
        P.line([[-0.42, -0.1], [0.42, -0.1]]); P.line([[-0.42, 0.1], [0.42, 0.1]]);
        // filament: two supports and a coil
        P.line([[-0.16, -0.3], [-0.3, -1.3]]); P.line([[0.16, -0.3], [0.3, -1.3]]);
        const coil = [[-0.3, -1.3]];
        for (let k = 1; k < 8; k++) coil.push([-0.3 + 0.6 * k / 8, -1.3 + (k % 2 ? -0.15 : 0)]);
        coil.push([0.3, -1.3]);
        P.line(coil);
        P.line([[-2, 0], [-0.42, 0]]); P.line([[0.42, 0], [2, 0]]);
        return;
      }
      P.circle(0, 0, 0.9, b > 0.01 ? `rgb(${glow})` : false, b > 0.01 ? 0.15 + 0.75 * Math.sqrt(Math.min(1, b)) : 1);
      P.line([[-2, 0], [-0.9, 0]]); P.line([[0.9, 0], [2, 0]]);
      if (us) {
        // the filament: a loop between the two leads
        const f = [[-0.9, 0], [-0.45, 0]];
        for (let k = 0; k <= 16; k++) { const a = Math.PI * k / 16; f.push([-0.45 * Math.cos(a), -0.5 * Math.sin(a)]); }
        f.push([0.9, 0]);
        P.line(f);
      } else {
        const d = 0.9 / Math.SQRT2;
        P.line([[-d, -d], [d, d]]); P.line([[-d, d], [d, -d]]);
      }
    },
    // dependent sources: a diamond (USA); IEC: the same diamond with the conventions of the independent sources
    depv(P, c, us) {
      const d = [[-0.95, 0], [0, -0.95], [0.95, 0], [0, 0.95]];
      P.poly(d, false);
      if (us) {
        P.line([[-2, 0], [-0.95, 0]]); P.line([[0.95, 0], [2, 0]]);
        P.plus(-0.45, 0, 0.32); P.minus(0.45, 0, 0.32);
      } else {
        P.line([[-2, 0], [2, 0]]);
        P.plus(-1.45, -0.7, 0.36);
      }
    },
    depi(P, c, us) {
      P.poly([[-0.95, 0], [0, -0.95], [0.95, 0], [0, 0.95]], false);
      P.line([[-2, 0], [-0.95, 0]]); P.line([[0.95, 0], [2, 0]]);
      if (us) P.arrow(-0.55, 0, 0.55, 0, 0.3);
      else { P.line([[0, -0.95], [0, 0.95]]); P.arrow(1.1, 0, 1.75, 0, 0.32); }
    },
    isense(P) {
      P.circle(0, 0, 0.5, false);
      P.line([[-1, 0], [-0.5, 0]]); P.line([[0.5, 0], [1, 0]]);
      P.text(0, 0, 'A', 0.62);
      P.arrow(-0.5, -0.72, 0.5, -0.72, 0.22);
    },
    vsense(P) {
      P.circle(0, 0, 0.5, false);
      P.line([[-1, 0], [-0.5, 0]]); P.line([[0.5, 0], [1, 0]]);
      P.text(0, 0, 'V', 0.62);
      P.plus(-0.8, -0.42, 0.2); P.minus(0.8, -0.42, 0.2);
    },
    diode(P, c, us) {
      P.line([[-2, 0], [-0.6, 0]]); P.line([[0.6, 0], [2, 0]]);
      P.poly([[-0.6, -0.6], [-0.6, 0.6], [0.6, 0]], us);
      if (!us) P.line([[-0.6, 0], [0.6, 0]]);
      P.line([[0.6, -0.6], [0.6, 0.6]]);
    },
    zener(P, c, us) {
      P.line([[-2, 0], [-0.6, 0]]); P.line([[0.6, 0], [2, 0]]);
      P.poly([[-0.6, -0.6], [-0.6, 0.6], [0.6, 0]], us);
      if (!us) P.line([[-0.6, 0], [0.6, 0]]);
      // cathode bar with bent ends (a Z); IEC: a single bent end
      if (us) P.line([[0.32, -0.78], [0.6, -0.6], [0.6, 0.6], [0.88, 0.78]]);
      else P.line([[0.6, 0.6], [0.6, -0.6], [0.88, -0.78]]);
    },
    schottky(P, c, us) {
      P.line([[-2, 0], [-0.6, 0]]); P.line([[0.6, 0], [2, 0]]);
      P.poly([[-0.6, -0.6], [-0.6, 0.6], [0.6, 0]], us);
      if (!us) P.line([[-0.6, 0], [0.6, 0]]);
      P.line([[0.35, -0.42], [0.35, -0.6], [0.6, -0.6], [0.6, 0.6], [0.85, 0.6], [0.85, 0.42]]);
    },
    led(P, c, us) {
      // the body has the colour of the LED: dull when it is off, brighter with the current (P.lit = I/I_max);
      // without a solution (palette, placing) a middle brightness
      const rgb = (LED_COLORS[c.props.color] || LED_COLORS.red).rgb;
      const b = P.lit ? P.lit[0] : 0.5;
      const k = 0.3 + 0.7 * Math.sqrt(b);
      const body = `rgb(${rgb.map(v => Math.round(v * k)).join(',')})`;
      P.line([[-2, 0], [-0.6, 0]]); P.line([[0.6, 0], [2, 0]]);
      P.poly([[-0.6, -0.6], [-0.6, 0.6], [0.6, 0]], body, 1);
      if (!us) P.line([[-0.6, 0], [0.6, 0]]);
      P.line([[0.6, -0.6], [0.6, 0.6]]);
      // light arrows in the colour of the LED
      P.tint(`rgb(${rgb.join(',')})`, true);
      P.arrow(-0.05, -0.75, 0.55, -1.3, 0.28);
      P.arrow(0.45, -0.6, 1.05, -1.15, 0.28);
      P.tint(null);
    },
    rgbled(P, c) {
      const ca = c.props.common === 'ca';
      P.circle(0.2, 0, 1.95, false);
      const cols = [[255, 45, 45], [40, 200, 70], [50, 120, 255]];
      [-1.1, 0, 1.1].forEach((y, k) => {
        const yt = [-2, 0, 2][k];
        P.line([[-3, yt], [-1.6, yt], [-1.25, y], [-0.75, y]]);
        // small diode, anode on the channel side (common cathode) or on the common side (common anode)
        const a = ca ? 0.25 : -0.75, b = ca ? -0.75 : 0.25;
        // outlined like the rest of the symbol, filled with the channel colour as it lights up
        // (a faint tint when off, or when there is no solution yet, e.g. in the palette)
        const lit = P.lit ? P.lit[k] : 0.35;
        P.poly([[a, y - 0.32], [a, y + 0.32], [b, y]], `rgb(${cols[k].join(',')})`, 0.15 + 0.85 * Math.sqrt(lit));
        P.line([[b, y - 0.32], [b, y + 0.32]]);
        P.line([[0.25, y], [0.95, y]]);
      });
      P.line([[0.95, -1.1], [0.95, 1.1]]);
      P.line([[0.95, 0], [3, 0]]);
    },
    pot(P, c, us) {
      if (c.props.ctl === 'knob') { SYM.potRotary(P, c, us); return; }
      SYM.resistor(P, c, us);
      // the wiper arrow sits at the position α along the resistor (A at α = 0, B at α = 1)
      const x = potX(c);
      P.line([[0, -2], [0, -1.3], [x, -1.3], [x, -0.85]]);
      P.head(x, -1.3, x, -0.45, 0.4);
    },
    // rotary potentiometer: the resistance is a circular track (zigzag in USA style, a band in IEC style)
    // and the wiper turns around the centre; same terminals as the straight one (A left, B right, W top)
    potRotary(P, c, us) {
      const R = ROT.R, a0 = ROT.a0, a1 = ROT.a1, rad = Math.PI / 180;
      const pt = (deg, r) => [Math.cos(deg * rad) * r, Math.sin(deg * rad) * r];
      if (us) {
        // zigzag along the arc (like the straight resistor), straight bits at both ends
        const n = 20, pts = [pt(a0, R), pt(a0 + (a1 - a0) * 0.05, R)];
        for (let k = 1; k < n; k++) pts.push(pt(a0 + (a1 - a0) * (0.05 + 0.9 * k / n), R + (k % 2 ? 0.2 : -0.2)));
        pts.push(pt(a0 + (a1 - a0) * 0.95, R), pt(a1, R));
        P.line(pts);
      } else {
        const inner = [], outer = [];
        for (let k = 0; k <= 24; k++) { const d = a0 + (a1 - a0) * k / 24; inner.push(pt(d, R - 0.2)); outer.push(pt(d, R + 0.2)); }
        P.poly(inner.concat(outer.reverse()), false);
      }
      // leads from the terminals to the ends of the track
      P.line([[-2, 0], pt(a0, R)]);
      P.line([[2, 0], pt(a1, R)]);
      // wiper: from the W terminal down to the pivot, then the arrow towards the track
      P.line([[0, -2], [0, 0]]);
      P.circle(0, 0, 0.13, true);
      const d = potAngle(c), tip = pt(d, R - 0.3), base = pt(d, 0.15);
      P.line([base, pt(d, R - 0.62)]);
      P.head(base[0], base[1], tip[0], tip[1], 0.38);
    },
    // toggle switch: the blade pivots on the left contact
    // USA: contacts drawn as small circles; IEC 60617: the blade leaves the lead itself, no circles
    switch(P, c, us) {
      const on = isClosed(c);
      if (!us) {
        P.line([[-2, 0], [-0.9, 0]]); P.line([[0.9, 0], [2, 0]]);
        P.line(on ? [[-0.9, 0], [1.15, -0.2]] : [[-0.9, 0], [1, -0.95]]);
      } else {
        P.line([[-2, 0], [-1, 0]]); P.line([[1, 0], [2, 0]]);
        P.circle(-1, 0, 0.14, true); P.circle(1, 0, 0.14, true);
        P.line(on ? [[-1, 0], [1.05, -0.2]] : [[-1, 0], [0.75, -0.95]]);
      }
      if (clocked(c)) clkMark(P, 0, 0.72, clkInv(c));
      else if (vdriven(c)) cmpMark(P, 0, 0.72, c.props.when === 'lo');
    },
    // changeover switch: the blade pivots on the common contact (left) and rests on A (up) or on B (down)
    spdt(P, c, us) {
      const up = spdtPos(c) === 0, y = up ? -1 : 1;
      P.line([[2, -1], [0.9, -1]]); P.line([[2, 1], [0.9, 1]]);
      if (!us) {
        P.line([[-2, 0], [-0.9, 0]]);
        P.line([[-0.9, 0], [1.05, y * 0.88]]);
      } else {
        P.line([[-2, 0], [-1, 0]]);
        P.circle(-1, 0, 0.14, true); P.circle(0.9, -1, 0.14, true); P.circle(0.9, 1, 0.14, true);
        P.line([[-1, 0], [0.82, y * 0.9]]);
      }
      P.text(1.5, -1.52, 'A', 0.5); P.text(1.5, 1.55, 'B', 0.5);
      // (between the two contacts: clear of the blade and of the contacts in both positions)
      if (clocked(c)) clkMark(P, 1.4, 0, clkInv(c));
      else if (vdriven(c)) cmpMark(P, 1.4, 0, c.props.when === 'lo');
    },
    // push button with its return spring. USA: a bar on a plunger; normally open = bar above the contacts,
    // normally closed = bar under them; pressing pushes the bar down. IEC 60617: a make (NO) or break (NC,
    // with its stop on the fixed contact) contact worked through a dashed link by the push operator ⊓.
    button(P, c, us) {
      const nc = c.props.nc === 'nc', down = pressed.has(c.id);
      if (!us) {
        P.line([[-2, 0], [-0.9, 0]]); P.line([[0.9, 0], [2, 0]]);
        if (nc) P.line([[0.9, 0], [0.9, -0.75]]);     // the stop of the break contact
        // blade end: NO open up / closed down on the contact; NC resting on the stop / lifted away from it
        const tip = nc ? (down ? [0.6, -1.15] : [1.15, -0.78]) : (down ? [1.15, -0.2] : [1, -0.95]);
        P.line([[-0.9, 0], tip]);
        const mx = (tip[0] - 0.9) / 2, my = tip[1] / 2, top = my - 0.95;
        for (let y = my - 0.08; y > top + 0.12; y -= 0.3) P.line([[mx, y], [mx, Math.max(top + 0.08, y - 0.16)]]);
        P.line([[mx - 0.42, top + 0.26], [mx - 0.42, top], [mx + 0.42, top], [mx + 0.42, top + 0.26]]);
        return;
      }
      P.line([[-2, 0], [-1, 0]]); P.line([[1, 0], [2, 0]]);
      P.circle(-1, 0, 0.14, true); P.circle(1, 0, 0.14, true);
      const y = nc ? (down ? 0.6 : 0.2) : (down ? -0.2 : -0.6);
      P.line([[-1.2, y], [1.2, y]]);
      const top = y - (nc ? 1.55 : 0.75);
      P.line([[0, y], [0, top]]);
      P.line([[-0.45, top], [0.45, top]]);
    },
    ground(P) {
      P.line([[0, 0], [0, 0.8]]);
      P.line([[-0.8, 0.8], [0.8, 0.8]]);
      P.line([[-0.5, 1.12], [0.5, 1.12]]);
      P.line([[-0.2, 1.44], [0.2, 1.44]]);
    },
    opamp(P, c) {
      P.poly([[-2, -2], [-2, 2], [2, 0]], false);
      P.line([[-3, 1], [-2, 1]]); P.line([[-3, -1], [-2, -1]]); P.line([[2, 0], [3, 0]]);
      P.plus(-1.45, 1, 0.42); P.minus(-1.45, -1, 0.42);
      // the internal supplies: thin muted stubs ending in a bar (a power port, not a terminal), V+ on the upper
      // side of the triangle and V− on the lower one, whatever the mirroring (which only swaps the inputs)
      if (P.supplies) {
        const up = opampUp(c), sat = c.props.sat, fv = P.fmtV || ((v) => v + ' V');
        P.tint(P.muted, true);
        for (const [side, label] of [[up, sat ? fv(Math.max(c.props.Vpos, c.props.Vneg), true) : 'V+'], [-up, sat ? fv(Math.min(c.props.Vpos, c.props.Vneg), true) : 'V−']]) {
          // on the slanted side, towards the inputs (the output side stays free for the readings)
          P.line([[SUP_X, side * SUP_Y0], [SUP_X, side * SUP_END]], 0.6);
          P.line([[SUP_X - 0.35, side * SUP_END], [SUP_X + 0.35, side * SUP_END]], 0.6);
          P.textOut(SUP_X, side * (SUP_END + 0.18), 0, side, label, 0.5);
        }
        P.tint(null);
      }
    },
    mosfet(P, c, us) {
      const pmos = c.props.pol === 'pmos';
      if (us) P.circle(0.3, 0, 1.4, false);
      // gate, insulated from the channel; the channel broken in three (enhancement); body joined to the source
      P.line([[-2, 0], [-0.8, 0]]);
      P.line([[-0.8, -0.85], [-0.8, 0.85]]);
      for (const [y0, y1] of [[-1.05, -0.5], [-0.25, 0.25], [0.5, 1.05]]) P.thick([[-0.35, y0], [-0.35, y1]]);
      P.line([[-0.35, -0.78], [1, -0.78], [1, -2]]);
      P.line([[-0.35, 0.78], [1, 0.78], [1, 2]]);
      P.line([[-0.35, 0], [1, 0], [1, 0.78]]);
      // the arrow on the body: into the channel (N), out of it (P)
      if (!pmos) P.head(0.7, 0, -0.3, 0, 0.36);
      else P.head(-0.3, 0, 0.75, 0, 0.36);
    },
    bjt(P, c, us) {
      const pnp = c.props.pol === 'pnp';
      if (us) P.circle(0.3, 0, 1.4, false);
      P.line([[-2, 0], [-0.45, 0]]);
      P.thick([[-0.45, -0.85], [-0.45, 0.85]]);
      P.line([[-0.45, -0.4], [1, -1.15], [1, -2]]);
      P.line([[-0.45, 0.4], [1, 1.15], [1, 2]]);
      if (!pnp) P.head(-0.45, 0.4, 0.85, 1.07, 0.38);
      else P.head(1, 1.15, -0.3, 0.48, 0.38);
    }
  };

  /* The kinds of sheet: an analog circuit (no circuit.kind), a digital sheet ('digital': logic blocks only) and an
   * electrotechnics sheet ('power': AC sources and the loads of a power network, with the passive components,
   * the switches, the diode and the meters of the analog sheet). A type flagged power belongs to the
   * electrotechnics sheets only. */
  const POWER_TOO = new Set(['resistor', 'capacitor', 'inductor', 'switch', 'button', 'diode', 'ammeter', 'voltmeter', 'ground']);
  const sheetOK = (type, kind) => {
    const T = TYPES[type];
    if (!T) return false;
    if (kind === 'digital') return !!T.digital;
    if (kind === 'power') return !!T.power || POWER_TOO.has(type);
    return !T.digital && !T.power;
  };

  const api = { POWER_TOO, sheetOK, fmtDeg, WAVE_T, F_DEF, wave, waving, waveFreq, wavePeriod, waveEdges, srcKey, srcValue, isDyn, TYPES, LED_COLORS, opampUp, SUP_END, SUP_X, SUP_Y0, lampState, meterKind, isDep, ctrlOf, depKind, depText, isDiode, pressed, isSwitch, isClosed, clocked, ownClock, follows, leaderOf, vdriven, vctrlOf, vsw, vthOf, driven, syncLinks, clkOn, clkInv, spdtPos, toggles, throwSwitch, varying, passiveOnly, potX, potFrac, ROT, defaults, defRef, refs, signed, flippable, matrix, diagOK, toWorld, toLocal, termsOf, boxOf, terminals, hit, bounds, SYM };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else (root.DCS = root.DCS || {}).comp = api;
})(typeof window !== 'undefined' ? window : globalThis);
