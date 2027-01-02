/* « Equation tool »: the tool of Bloquitos, opened on a circuit (asked by Franco, 02/01/2027: « es útil, por ejemplo,
 * cuando tenemos que elegir resistencias en un circuito con ampli op. Los ejemplos no pueden ser los mismos »).
 *
 * The window and the calculation are the very files of Bloquitos, read from ../bloquitos (js/eqtool.js, js/eqsolve.js
 * and the expressions and units they stand on): a correction made there is made here. This file says what differs:
 *   - the examples, which are of circuits;
 *   - there are no parameters here: a sheet is filled from the values of the components (« Load values »: R1, C1, V1…,
 *     and the other values under « name_component »: beta_Q1, Vf_D1), and a result is put in a component — the one that
 *     has its name, or one chosen among those whose value has the same unit.
 * The sheets belong to the tab (tab.eq, js/app.js), kept and saved in its file as what is written for the report is. */
(function (root) {
  'use strict';
  const BQ = root.BQ = root.BQ || {}, DCS = root.DCS = root.DCS || {};
  const E = BQ.expr, BU = BQ.units;
  const li = () => ({ fr: 0, en: 1, es: 2 })[BQ.lang] || 0, tr = (x) => (Array.isArray(x) ? x[li()] : x);
  const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const L = (fr, en, es) => [fr, en, es];

  const TX = {
    put: L('Mettre dans {0}', 'Put in {0}', 'Poner en {0}'),
    putin: L('Mettre dans…', 'Put in…', 'Poner en…'),
    load: L('Charger des valeurs', 'Load values', 'Cargar valores'),
    loadof: L('Valeurs de « {0} » à écrire dans la feuille', 'Values of “{0}” to write in the sheet', 'Valores de «{0}» para escribir en la hoja'),
    loadno: L('Ce circuit n\'a pas de composant avec une valeur.', 'This circuit has no component with a value.', 'Este circuito no tiene componentes con un valor.'),
    done: L('{0} dans le circuit (avant : {1})', '{0} in the circuit (before: {1})', '{0} en el circuito (antes: {1})'),
    limits: L('{0} n\'accepte que des valeurs entre {1} et {2}.', '{0} only takes values between {1} and {2}.', '{0} solo admite valores entre {1} y {2}.'),
  };
  const say = (k, ...a) => tr(TX[k]).replace(/\{(\d)\}/g, (m, i) => a[i]);

  // one idea each, a few lines (the rule of the examples of the tool)
  const EX = [
    { id: 'inv', n: L('Ampli op inverseur', 'Inverting op-amp', 'Operacional inversor'), unit: { R2: 'kΩ' }, x: [L('Choisir R2 pour un gain de -10', 'Choose R2 for a gain of -10', 'Elegir R2 para una ganancia de -10'), 'R1 = 10 [kΩ]', 'Av = -10', 'Av = -R2/R1'] },
    { id: 'noninv', n: L('Ampli op : deux résistances', 'Op-amp: two resistors', 'Operacional: dos resistencias'), unit: { R1: 'kΩ', R2: 'kΩ' }, x: [L('Non inverseur : le gain et la somme fixent R1 et R2', 'Non-inverting: the gain and the sum set R1 and R2', 'No inversor: la ganancia y la suma fijan R1 y R2'), 'Av = 11', 'Av = 1 + R2/R1', 'R1 + R2 = 110 [kΩ]'] },
    { id: 'range', n: L('Diviseur avec tolérance', 'Divider with a tolerance', 'Divisor con tolerancia'), unit: { R1: 'kΩ' }, x: [L('Quels R1 donnent 5 V à 2 % près', 'Which R1 give 5 V within 2 %', 'Qué R1 dan 5 V con un margen del 2 %'), 'E = 12 [V]', 'R2 = 10 [kΩ]', 'Vo = E*R2/(R1 + R2)', '4.9 < Vo < 5.1 [V]', 'R1 > 0'] },
    { id: 'power', n: L('Deux résistances, même puissance', 'Two resistors, same power', 'Dos resistencias, misma potencia'), x: [L('Deux valeurs de RL reçoivent 0.4 W', 'Two values of RL receive 0.4 W', 'Dos valores de RL reciben 0.4 W'), 'E = 10 [V]', 'Rs = 50 [Ω]', 'P = 0.4 [W]', 'P = RL*(E/(Rs + RL))^2'] },
    { id: 'diode', n: L('Une diode et sa résistance', 'A diode and its resistor', 'Un diodo y su resistencia'), start: { Vd: '0.6' }, unit: { I: 'mA' }, x: [L('Loi exponentielle : impossible à isoler', 'Exponential law: cannot be isolated', 'Ley exponencial: imposible de despejar'), 'E = 5 [V]', 'R = 1 [kΩ]', 'Is = 1e-14 [A]', 'VT = 25.85 [mV]', 'E = R*I + Vd', 'I = Is*(exp(Vd/VT) - 1)'] },
    { id: 'bjt', n: L('Polariser un transistor', 'Bias a transistor', 'Polarizar un transistor'), unit: { RB: 'kΩ', RC: 'kΩ', IB: 'µA' }, x: [L('RB et RC pour le point voulu', 'RB and RC for the wanted point', 'RB y RC para el punto deseado'), 'VCC = 12 [V]', 'beta = 100', 'IC = 2 [mA]', 'VCE = 6 [V]', 'VBE = 0.7 [V]', 'IC = beta*IB', 'VCC = RC*IC + VCE', 'VCC = RB*IB + VBE'] },
    { id: 'rlc', n: L('Filtre RLC', 'RLC filter', 'Filtro RLC'), unit: { C: 'µF', R: 'Ω' }, x: [L('C et R pour f0 et Q donnés', 'C and R for a given f0 and Q', 'C y R para f0 y Q dados'), 'L = 10 [mH]', 'f0 = 1 [kHz]', 'Q = 5', 'f0 = 1/(2*pi*sqrt(L*C))', 'Q = sqrt(L/C)/R', 'C > 0'] },
    { id: 'cosphi', n: L('Relever un facteur de puissance', 'Correct a power factor', 'Corregir un factor de potencia'), unit: { C: 'µF' }, x: [L('Condensateur pour passer de 0.7 à 0.95', 'Capacitor to go from 0.7 to 0.95', 'Condensador para pasar de 0.7 a 0.95'), 'P = 2 [kW]', 'V = 230 [V]', 'f = 50 [Hz]', 'Qc = P*(tan(acos(0.7)) - tan(acos(0.95)))', 'Qc = 2*pi*f*C*V^2'] },
  ];

  // ---- the values of the circuit
  const MAIN = { resistor: 'R', capacitor: 'C', inductor: 'L', vsource: 'V', isource: 'I', acv: 'Vrms', src3: 'U', pot: 'R' };
  const BASE = { 'Ω': 1, F: 1, H: 1, V: 1, A: 1, W: 1, Hz: 1, S: 1 };
  const PRE = [[1e9, 'G'], [1e6, 'M'], [1e3, 'k'], [1, ''], [1e-3, 'm'], [1e-6, 'µ'], [1e-9, 'n'], [1e-12, 'p']];
  const num = (x) => { for (const p of [5, 8, 12]) if (Math.abs(+x.toPrecision(p) - x) <= 1e-9 * Math.abs(x)) return String(+x.toPrecision(p)); return String(x); };
  /** [number, unit]: 4700 Ω is 4.7 kΩ */
  const scaled = (v, u) => { if (!BASE[u] || !v) return [v, u]; const p = PRE.find((q) => Math.abs(v) >= q[0] * 0.9999999) || PRE[PRE.length - 1]; return [v / p[0], p[1] + u]; };
  const shown = (v, u) => { const [x, w] = scaled(v, u); return num(+x.toPrecision(6)) + (w ? ' ' + w : ''); };
  /** Every value one can type in the circuit: { n: its name in a sheet, c, p, v, u: unit, d: dimension, com } */
  function values() {
    const C = DCS.comp, ckt = DCS.app.circuit, out = [], seen = new Set();
    for (const c of ckt.comps) {
      const T = C.TYPES[c.type]; if (!T || !c.name) continue;
      for (const p of T.props || []) {
        const v = c.props[p.key]; if (p.type || typeof v !== 'number' || !isFinite(v) || (p.show && !p.show(c, ckt))) continue;
        const main = MAIN[c.type] === p.key, n = ((main ? '' : p.key + '_') + c.name).replace(/µ/g, 'μ');
        if (!E.RE_NAME.test(n) || n in E.CONST || E.FN[n] || seen.has(n)) continue;
        const src = typeof p.unit === 'function' ? p.unit(c, ckt) : p.unit, u = src === 'var' ? 'V·A' : /^(.)\/\1$/.test(src) ? '' : src || '', q = u ? BU.parse(u) : { d: E.D0, f: 1 }; if (q.err) continue;
        const el = document.createElement('i'); el.innerHTML = main ? '' : DCS.app.ui.propLabel(c, p);
        seen.add(n); out.push({ n, c, p, v, u, d: q.d, f: q.f, com: el.textContent });
      }
    }
    return out.sort((a, b) => !MAIN[a.c.type] - !MAIN[b.c.type]);      // (R, C, L and the sources first)
  }
  /** (a percentage as a number, 0.85: % opens a comment in a sheet) */
  function lines(units) {
    return values().map((q) => { const [x, u] = scaled(q.v, q.u); return { n: q.n, l: { code: units === false || q.u === '%' ? `${q.n} = ${num(q.v * q.f)}` : `${q.n} = ${num(x)}${u ? ` [${u}]` : ''}`, com: q.com } }; });
  }

  // ---- a result put in a component
  const fits = (v, q) => BQ.eqtool.state().units === false || (!!v.d && E.dimEq(v.d, q.d));
  const put = {
    /** The button when the circuit has this name, else the list of the components it could be the value of, else nothing */
    html(v, attr) {
      const all = values(), q = all.find((k) => k.n === v.n);
      if (q && fits(v, q)) return `<button class="btn" ${attr}>${esc(say('put', q.n))}</button>`;
      const can = BQ.eqtool.state().units === false || !v.d || E.isDimless(v.d) ? [] : all.filter((k) => MAIN[k.c.type] && fits(v, k));
      return can.length ? `<select class="fld eqto" ${attr} aria-label="${esc(say('putin'))}"><option value="">${esc(say('putin'))}</option>${can.map((k) => `<option value="${esc(k.n)}">${esc(k.n)} (${esc(shown(k.v, k.u))})</option>`).join('')}</select>` : '';
    },
    go(v, chosen) {
      const q = values().find((k) => k.n === (chosen || v.n)); if (!q || !isFinite(v.x)) return null;
      const app = DCS.app, x = +(v.x / q.f).toPrecision(6), { min, max } = q.p;
      if ((min != null && x < min) || (max != null && x > max)) return say('limits', q.n, shown(min, q.u), shown(max, q.u));
      const was = shown(q.v, q.u);
      if (x !== q.v) { app.checkpoint(); q.c.props[q.p.key] = x; app.commit(); app.ui.update(); }
      return say('done', `${q.n} = ${shown(x, q.u)}`, was);
    },
  };

  BQ.eqhost = {
    TX, EX, lines, put,
    how: ['R1 = 10 [kΩ]', 'Vo = E*R2/(R1 + R2)', 'R1 > 0', '4.9 < Vo < 5.1 [V]'],
    model: () => BQ.app.S.model,
    /** « 1.5915e-7 F » is also said 159.15 nF */
    pretty: (x, u) => { const [y, w] = scaled(x, u); return w === u || !w ? '' : `= ${BQ.eqsolve.fmt(y)} ${w}`; },
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = BQ;
})(typeof window !== 'undefined' ? window : globalThis);
