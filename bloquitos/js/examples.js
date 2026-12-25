/* Ready-made diagrams (Exemples). Each one is built in the language of the interface (comments of the
 * parameters, name). The first one is what a new visitor sees. */
(function (root) {
  'use strict';
  const BQ = root.BQ = root.BQ || {};
  const L = (fr, en, es) => [fr, en, es][BQ.langIndex ? BQ.langIndex() : 0];
  function mk(name) {
    const m = { app: 'bloquitos', v: 1, name, nid: 1, blocks: [], wires: [], params: '', plots: [{ id: 'p1', type: 'time', sigs: [] }], sim: { tEnd: '10', method: 'auto', h: '0.01', Ts: '0.1' }, ui: { style: 'temporel', names: true, values: true } };
    let n = 0;
    const B = (type, p, x, y, extra) => { const b = BQ.blocks.create(type, p); Object.assign(b, { id: 'b' + (++n), x, y, flip: false, name: '', unit: '' }, extra || {}); m.blocks.push(b); return b; };
    const W = (a, b, i, o, extra) => { m.wires.push(Object.assign({ id: 'w' + (++n), from: [a.id, o || 0], to: [b.id, i || 0] }, extra || {})); };
    return { m, B, W, done: () => { m.nid = n + 1; return m; } };
  }
  const al = (rows) => { const w = Math.max(...rows.filter((r) => r.length > 1).map((r) => r[0].length)); return rows.map((r) => (r.length === 1 ? r[0] : r[0].padEnd(w) + '  % ' + r[1])).join('\n'); };

  function msd() {
    const { m, B, W, done } = mk(L('Masse – ressort – amortisseur', 'Mass – spring – damper', 'Masa – resorte – amortiguador'));
    m.params = al([
      ['% ' + L('Masse – ressort – amortisseur', 'Mass – spring – damper', 'Masa – resorte – amortiguador')],
      ['F  = 10 [N]', L('force appliquée', 'applied force', 'fuerza aplicada')],
      ['m  = 2 [kg]', L('masse', 'mass', 'masa')],
      ['c  = 4 [N·s/m]', L('amortissement', 'damping', 'amortiguamiento')],
      ['k  = 40 [N/m]', L('raideur', 'stiffness', 'rigidez')],
      ['x0 = 0 [m]', L('position initiale', 'initial position', 'posición inicial')],
      ['v0 = 0 [m/s]', L('vitesse initiale', 'initial speed', 'velocidad inicial')],
      [''],
      ['% ' + L('Grandeurs calculées', 'Computed quantities', 'Magnitudes calculadas')],
      ['ω0 = sqrt(k/m) [rad/s]', L('pulsation propre', 'natural frequency', 'pulsación propia')],
      ['ξ  = c/(2*sqrt(k*m))', L('amortissement réduit', 'damping ratio', 'amortiguamiento reducido')],
    ]);
    const u = B('src', { kind: 'echelon', t0: '1', before: '0', after: 'F' }, 40, 80, { name: 'F', unit: 'N' });
    const s = B('sum', { signs: '+--' }, 160, 80, { pos: [180, 270, 225] });
    const g = B('gain', { k: '1/m' }, 240, 80, { name: 'a', unit: 'm/s²' });
    const iv = B('integ', { x0: 'v0' }, 350, 80, { name: 'v', unit: 'm/s' });
    const ix = B('integ', { x0: 'x0' }, 470, 80, { name: 'x', unit: 'm' });
    const gc = B('gain', { k: 'c' }, 350, 170, { flip: true });
    const gk = B('gain', { k: 'k' }, 350, 250, { flip: true });
    W(u, s, 0); W(s, g); W(g, iv); W(iv, ix); W(iv, gc); W(ix, gk); W(gc, s, 1); W(gk, s, 2);
    m.plots[0].sigs = [ix.id + ':0', iv.id + ':0'];
    m.sim.tEnd = '6';
    return done();
  }
  function rc() {
    const { m, B, W, done } = mk(L('Circuit RC et créneau', 'RC circuit and square wave', 'Circuito RC y onda cuadrada'));
    m.params = al([
      ['% ' + L('Circuit RC', 'RC circuit', 'Circuito RC')],
      ['E = 5 [V]', L('niveau haut de la tension d\'entrée', 'high level of the input voltage', 'nivel alto de la tensión de entrada')],
      ['R = 10 [kΩ]', L('résistance', 'resistance', 'resistencia')],
      ['C = 47 [µF]', L('capacité', 'capacitance', 'capacidad')],
      ['τ = R*C [s]', L('constante de temps', 'time constant', 'constante de tiempo')],
    ]);
    const u = B('src', { kind: 'creneau', low: '0', high: 'E', T: '4', r: '50', t0: '0.5' }, 40, 80, { name: 'ue', unit: 'V' });
    const s = B('sum', { signs: '+-' }, 160, 80, { pos: [180, 270] });
    const g = B('gain', { k: '1/τ' }, 240, 80);
    const i = B('integ', { x0: '0' }, 350, 80, { name: 'uC', unit: 'V' });
    W(u, s, 0); W(s, g); W(g, i); W(i, s, 1);
    m.plots[0].sigs = [u.id + ':0', i.id + ':0'];
    m.sim.tEnd = '10';
    return done();
  }
  function ss2() {
    const { m, B, W, done } = mk(L('Équations d\'état : deux écritures', 'State equations: two ways', 'Ecuaciones de estado: dos escrituras'));
    m.params = al([
      ['% ' + L('Le même système que « Masse – ressort – amortisseur »', 'The same system as “Mass – spring – damper”', 'El mismo sistema que «Masa – resorte – amortiguador»')],
      ['F0 = 10 [N]', L('force appliquée', 'applied force', 'fuerza aplicada')],
      ['m  = 2 [kg]', L('masse', 'mass', 'masa')],
      ['c  = 4 [N·s/m]', L('amortissement', 'damping', 'amortiguamiento')],
      ['k  = 40 [N/m]', L('raideur', 'stiffness', 'rigidez')],
    ]);
    const u = B('src', { kind: 'echelon', t0: '1', before: '0', after: 'F0' }, 40, 150, { name: 'F', unit: 'N' });
    const a = B('ss', { mode: 'nl', in: 'F', out: 'x, v', nl: "x' = v\nv' = (F - c*v - k*x)/m\nx(0) = 0 [m]\nv(0) = 0 [m/s]" }, 200, 60);
    const b = B('ss', { mode: 'lin', lin: 'A  = [0 1; -k/m -c/m]\nB  = [0; 1/m]\nC  = [1 0]\nD  = 0\nx0 = [0; 0]' }, 200, 230);
    W(u, a, 0); W(u, b, 0);
    m.plots[0].sigs = [a.id + ':0', b.id + ':0'];
    m.sim.tEnd = '6';
    return done();
  }
  function pendule() {
    const { m, B, done } = mk(L('Pendule', 'Pendulum', 'Péndulo'));
    m.params = al([
      ['% ' + L('Pendule pesant, grandes oscillations', 'Pendulum, large oscillations', 'Péndulo, grandes oscilaciones')],
      ['g  = 9.81 [m/s²]', L('pesanteur', 'gravity', 'gravedad')],
      ['L  = 0.5 [m]', L('longueur', 'length', 'longitud')],
      ['m  = 0.2 [kg]', L('masse', 'mass', 'masa')],
      ['b  = 0.01 [N·m·s/rad]', L('frottement à l\'axe', 'friction at the pivot', 'rozamiento en el eje')],
      ['θ0 = 60 [°]', L('angle de départ', 'starting angle', 'ángulo inicial')],
      [''],
      ['T0 = 2*π*sqrt(L/g) [s]', L('période des petites oscillations', 'period of small oscillations', 'período de las pequeñas oscilaciones')],
    ]);
    B('ss', { mode: 'nl', in: '', out: 'θ, ω', nl: "θ' = ω\nω' = -(g/L)*sin(θ) - b/(m*L^2)*ω\nθ(0) = θ0 [rad]\nω(0) = 0 [rad/s]" }, 120, 80);
    m.sweep = { on: true, key: 'θ0', mode: 'liste', from: 30, to: 170, n: 6, log: false, txt: '20 ; 60 ; 100 ; 140 ; 170' };
    m.plots[0].sigs = ['b1:0'];
    m.plots[0].px = 'b1:h:θ'; m.plots[0].py = 'b1:h:ω';
    m.ui.plotTab = 'phase';
    m.sim.tEnd = '6';
    return done();
  }
  function thermostat() {
    const { m, B, W, done } = mk(L('Thermostat', 'Thermostat', 'Termostato'));
    m.params = al([
      ['% ' + L('Chauffage tout ou rien avec hystérésis', 'On-off heating with hysteresis', 'Calefacción todo o nada con histéresis')],
      ['Tc = 60 [°C]', L('consigne', 'set point', 'consigna')],
      ['Δ  = 2 [K]', L('demi-largeur de l\'hystérésis', 'half-width of the hysteresis', 'semiancho de la histéresis')],
      ['P  = 1500 [W]', L('puissance de chauffe', 'heating power', 'potencia de calefacción')],
      ['C  = 4000 [J/K]', L('capacité thermique', 'heat capacity', 'capacidad térmica')],
      ['R  = 0.08 [K/W]', L('résistance thermique vers l\'ambiance', 'thermal resistance to the room', 'resistencia térmica hacia el ambiente')],
      ['Ta = 20 [°C]', L('température ambiante', 'room temperature', 'temperatura ambiente')],
    ]);
    const c = B('src', { kind: 'constante', C: 'Tc' }, 40, 80, { name: 'Tc', unit: '°C' });
    const s1 = B('sum', { signs: '+-' }, 160, 80, { pos: [180, 270], name: 'e', unit: 'K' });
    const r = B('relay', { uh: 'Δ', ul: '-Δ', yh: '1', yl: '0', init: 'high' }, 260, 80, { name: 'u' });
    const gp = B('gain', { k: 'P' }, 380, 80, { name: 'Pch', unit: 'W' });
    const s2 = B('sum', { signs: '+-' }, 500, 80, { pos: [180, 270] });
    const gc = B('gain', { k: '1/C' }, 590, 80);
    const it = B('integ', { x0: 'Ta' }, 710, 80, { name: 'T', unit: '°C' });
    const f = B('fn', { f: '(u - Ta)/R', n: '1' }, 590, 180, { flip: true, name: 'Pp', unit: 'W' });
    W(c, s1, 0); W(s1, r); W(r, gp); W(gp, s2, 0); W(s2, gc); W(gc, it); W(it, f); W(f, s2, 1); W(it, s1, 1, 0, { via: [790, 280] });
    m.plots[0].sigs = [it.id + ':0', r.id + ':0'];
    m.sim.tEnd = '400';
    return done();
  }
  function frottement() {
    const { m, B, W, done } = mk(L('Frottement sec : adhérence et glissement', 'Dry friction: stick and slip', 'Rozamiento seco: adherencia y deslizamiento'));
    m.params = al([
      ['% ' + L('Un solide poussé par une force sinusoïdale', 'A body pushed by a sinusoidal force', 'Un sólido empujado por una fuerza sinusoidal')],
      ['m  = 1 [kg]', L('masse', 'mass', 'masa')],
      ['F0 = 3 [N]', L('amplitude de la force', 'force amplitude', 'amplitud de la fuerza')],
      ['Fs = 2 [N]', L('frottement statique', 'static friction', 'rozamiento estático')],
      ['Fc = 1.5 [N]', L('frottement de glissement', 'sliding friction', 'rozamiento de deslizamiento')],
    ]);
    const u = B('src', { kind: 'sinus', A: 'F0', f: '0.25', mode: 'f', phi: '0', off: '0', t0: '0' }, 40, 80, { name: 'Fm', unit: 'N' });
    const s = B('sum', { signs: '+-' }, 160, 80, { pos: [180, 270] });
    const g = B('gain', { k: '1/m' }, 240, 80);
    const iv = B('integ', { x0: '0' }, 350, 80, { name: 'v', unit: 'm/s' });
    const ix = B('integ', { x0: '0' }, 470, 80, { name: 'x', unit: 'm' });
    const fr = B('fric', { Fs: 'Fs', Fc: 'Fc', c: '0' }, 330, 180, { flip: true, name: 'Ff', unit: 'N' });
    W(u, s, 0); W(s, g); W(g, iv); W(iv, ix); W(iv, fr, 0); W(u, fr, 1, 0, { via: [120, 260, 410] }); W(fr, s, 1);
    m.plots[0].sigs = [u.id + ':0', fr.id + ':0', iv.id + ':0', ix.id + ':0'];
    m.sim.tEnd = '12';
    return done();
  }
  function ressort() {
    const { m, B, W, done } = mk(L('Ressort à butée', 'Hardening spring', 'Resorte con tope'));
    m.params = al([
      ['% ' + L('Masse – amortisseur – ressort dont la raideur augmente', 'Mass – damper – spring whose stiffness grows', 'Masa – amortiguador – resorte cuya rigidez aumenta')],
      ['F    = 20 [N]', L('force appliquée', 'applied force', 'fuerza aplicada')],
      ['m    = 2 [kg]', L('masse', 'mass', 'masa')],
      ['c    = 20 [N·s/m]', L('amortissement', 'damping', 'amortiguamiento')],
      ['k    = 40 [N/m]', L('raideur près de x = 0', 'stiffness near x = 0', 'rigidez cerca de x = 0')],
      ['xmax = 0.3 [m]', L('allongement que le ressort ne peut pas dépasser', 'stretch that the spring cannot exceed', 'alargamiento que el resorte no puede superar')],
      [''],
      ['xlin = F/k [m]', L('où irait un ressort linéaire', 'where a linear spring would go', 'adónde iría un resorte lineal')],
    ]);
    const u = B('src', { kind: 'echelon', t0: '1', before: '0', after: 'F' }, 40, 80, { name: 'F', unit: 'N' });
    const s = B('sum', { signs: '+--' }, 160, 80, { pos: [180, 270, 225] });
    const g = B('gain', { k: '1/m' }, 240, 80);
    const iv = B('integ', { x0: '0' }, 350, 80, { name: 'v', unit: 'm/s' });
    const ix = B('integ', { x0: '0' }, 470, 80, { name: 'x', unit: 'm' });
    const gc = B('gain', { k: 'c' }, 350, 170, { flip: true });
    // the force of the spring: k·x near 0, without bound when x comes close to xmax
    const fr = B('fn', { f: 'k*(2*xmax/π)*tan(π*u/(2*xmax))', n: '1' }, 350, 260, { flip: true, name: 'Fr', unit: 'N' });
    W(u, s, 0); W(s, g); W(g, iv); W(iv, ix); W(iv, gc); W(ix, fr); W(gc, s, 1); W(fr, s, 2);
    m.sweep = { on: true, key: 'F', mode: 'liste', from: 5, to: 40, n: 4, log: false, txt: '5 ; 10 ; 20 ; 40' };
    m.plots[0].sigs = [ix.id + ':0', fr.id + ':0'];
    m.sim.tEnd = '6';
    return done();
  }
  function deuxBlocs() {
    const { m, B, W, done } = mk(L('Deux masses, trois ressorts', 'Two masses, three springs', 'Dos masas, tres resortes'));
    m.params = al([
      ['% ' + L('mur – k1 – m1 – k2 – m2 – k3 – mur, force F sur la masse 1', 'wall – k1 – m1 – k2 – m2 – k3 – wall, force F on mass 1', 'pared – k1 – m1 – k2 – m2 – k3 – pared, fuerza F sobre la masa 1')],
      ['F  = 10 [N]', L('force sur la masse 1', 'force on mass 1', 'fuerza sobre la masa 1')],
      ['m1 = 1 [kg]', L('masse 1', 'mass 1', 'masa 1')],
      ['m2 = 1 [kg]', L('masse 2', 'mass 2', 'masa 2')],
      ['k1 = 40 [N/m]', L('ressort mur – masse 1', 'spring wall – mass 1', 'resorte pared – masa 1')],
      ['k2 = 10 [N/m]', L('ressort entre les deux masses', 'spring between the two masses', 'resorte entre las dos masas')],
      ['k3 = 40 [N/m]', L('ressort masse 2 – mur', 'spring mass 2 – wall', 'resorte masa 2 – pared')],
      ['c1 = 0.6 [N·s/m]', L('frottement visqueux de la masse 1 (0 : elle ne s\'arrête jamais)', 'viscous friction of mass 1 (0: it never stops)', 'rozamiento viscoso de la masa 1 (0: no para nunca)')],
      ['c2 = 0.6 [N·s/m]', L('frottement visqueux de la masse 2', 'viscous friction of mass 2', 'rozamiento viscoso de la masa 2')],
    ]);
    // mass 1: m1·a1 = F − c1·v1 − k1·x1 − Fc, with Fc = k2·(x1 − x2) the force of the middle spring
    const u = B('src', { kind: 'echelon', t0: '1', before: '0', after: 'F' }, 40, 40, { name: 'F', unit: 'N' });
    const s1 = B('sum', { signs: '+---' }, 160, 40, { pos: [180, 315, 270, 225] });
    const g1 = B('gain', { k: '1/m1' }, 240, 40);
    const iv1 = B('integ', { x0: '0' }, 350, 40, { name: 'v1', unit: 'm/s' });
    const ix1 = B('integ', { x0: '0' }, 470, 40, { name: 'x1', unit: 'm' });
    const gc1 = B('gain', { k: 'c1' }, 290, 120, { flip: true });
    const gk1 = B('gain', { k: 'k1' }, 350, 200, { flip: true });
    const sc = B('sum', { signs: '+-' }, 580, 290, { flip: true, pos: [90, 270] });
    const gk2 = B('gain', { k: 'k2' }, 440, 290, { flip: true, name: 'Fc', unit: 'N' });
    // mass 2: m2·a2 = Fc − c2·v2 − k3·x2
    const s2 = B('sum', { signs: '+--' }, 160, 390, { pos: [90, 315, 270] });
    const g2 = B('gain', { k: '1/m2' }, 240, 390);
    const iv2 = B('integ', { x0: '0' }, 350, 390, { name: 'v2', unit: 'm/s' });
    const ix2 = B('integ', { x0: '0' }, 470, 390, { name: 'x2', unit: 'm' });
    const gc2 = B('gain', { k: 'c2' }, 290, 470, { flip: true });
    const gk3 = B('gain', { k: 'k3' }, 350, 550, { flip: true });
    W(u, s1, 0); W(s1, g1); W(g1, iv1); W(iv1, ix1);
    W(iv1, gc1); W(gc1, s1, 1); W(ix1, gk1); W(gk1, s1, 2);
    W(ix1, sc, 0); W(ix2, sc, 1); W(sc, gk2); W(gk2, s1, 3); W(gk2, s2, 0);
    W(s2, g2); W(g2, iv2); W(iv2, ix2);
    W(iv2, gc2); W(gc2, s2, 1); W(ix2, gk3); W(gk3, s2, 2);
    m.plots[0].sigs = [ix1.id + ':0', ix2.id + ':0'];
    m.sim.tEnd = '20';
    return done();
  }
  function deuxMasses() {
    const { m, B, done } = mk(L('Deux masses couplées', 'Two coupled masses', 'Dos masas acopladas'));
    m.params = al([
      ['% ' + L('Deux masses, trois ressorts : battements', 'Two masses, three springs: beats', 'Dos masas, tres resortes: batidos')],
      ['m  = 1 [kg]', L('chaque masse', 'each mass', 'cada masa')],
      ['k  = 40 [N/m]', L('ressorts vers les murs', 'springs to the walls', 'resortes hacia las paredes')],
      ['kc = 4 [N/m]', L('ressort de couplage', 'coupling spring', 'resorte de acoplamiento')],
      [''],
      ['ω1 = sqrt(k/m) [rad/s]', L('mode en phase', 'in-phase mode', 'modo en fase')],
      ['ω2 = sqrt((k + 2*kc)/m) [rad/s]', L('mode en opposition', 'out-of-phase mode', 'modo en oposición')],
    ]);
    B('ss', { mode: 'nl', in: '', out: 'x1, x2', nl: "x1' = v1\nv1' = (-k*x1 + kc*(x2 - x1))/m\nx2' = v2\nv2' = (-k*x2 - kc*(x2 - x1))/m\nx1(0) = 0.1 [m]\nx2(0) = 0 [m]" }, 120, 80);
    m.plots[0].sigs = ['b1:0', 'b1:1'];
    m.plots[0].px = 'b1:0'; m.plots[0].py = 'b1:1';
    m.sim.tEnd = '25';
    return done();
  }
  function transfert() {
    const { m, B, W, done } = mk(L('Fonction de transfert', 'Transfer function', 'Función de transferencia'));
    m.params = al([
      ['% ' + L('Le masse – ressort – amortisseur, en un seul bloc', 'The mass – spring – damper, in one block', 'El masa – resorte – amortiguador, en un solo bloque')],
      ['F = 10 [N]', L('force appliquée', 'applied force', 'fuerza aplicada')],
      ['m = 2 [kg]', L('masse', 'mass', 'masa')],
      ['c = 4 [N·s/m]', L('amortissement', 'damping', 'amortiguamiento')],
      ['k = 40 [N/m]', L('raideur', 'stiffness', 'rigidez')],
    ]);
    const u = B('src', { kind: 'echelon', t0: '0.5', before: '0', after: 'F' }, 40, 80, { name: 'F', unit: 'N' });
    const h = B('tf', { num: '1', den: 'm c k' }, 180, 70, { name: 'x', unit: 'm' });
    const d = B('deriv', { mode: 'exact' }, 420, 80, { name: 'v', unit: 'm/s' });
    W(u, h); W(h, d);
    m.plots[0].sigs = [h.id + ':0', d.id + ':0'];
    m.sim.tEnd = '6';
    return done();
  }
  function echantillonne() {
    const { m, B, W, done } = mk(L('Correcteur échantillonné', 'Sampled controller', 'Corrector muestreado'));
    m.params = al([
      ['% ' + L('Un premier ordre commandé par un calculateur', 'A first-order system driven by a computer', 'Un primer orden mandado por un calculador')],
      ['r  = 1', L('consigne', 'set point', 'consigna')],
      ['Kp = 3', L('gain du correcteur : essayez 8', 'gain of the controller: try 8', 'ganancia del corrector: pruebe 8')],
      ['K  = 1', L('gain du procédé', 'gain of the process', 'ganancia del proceso')],
      ['τ  = 2 [s]', L('constante de temps du procédé', 'time constant of the process', 'constante de tiempo del proceso')],
    ]);
    const r = B('src', { kind: 'echelon', t0: '1', before: '0', after: 'r' }, 40, 80, { name: 'r' });
    const s = B('sum', { signs: '+-' }, 160, 80, { pos: [180, 270], name: 'e' });
    const g = B('gain', { k: 'Kp' }, 240, 80);
    const z = B('zoh', {}, 340, 80, { name: 'u' });
    const h = B('tf', { num: 'K', den: 'τ 1' }, 440, 70, { name: 'y' });
    W(r, s, 0); W(s, g); W(g, z); W(z, h); W(h, s, 1);
    m.plots[0].sigs = [r.id + ':0', h.id + ':0', z.id + ':0'];
    m.sim.tEnd = '12'; m.sim.Ts = '0.5';
    return done();
  }
  function tempsMort() {
    const { m, B, W, done } = mk(L('Régulation avec temps mort', 'Control with dead time', 'Regulación con tiempo muerto'));
    m.params = al([
      ['% ' + L('Un premier ordre mesuré avec un retard : une douche, un four, un tuyau', 'A first-order process measured with a delay: a shower, an oven, a pipe', 'Un primer orden medido con retardo: una ducha, un horno, una tubería')],
      ['r  = 1', L('consigne', 'set point', 'consigna')],
      ['Kp = 2', L('gain du correcteur : instable au-delà de 3,8', 'gain of the controller: unstable above 3.8', 'ganancia del corrector: inestable por encima de 3,8')],
      ['T  = 2 [s]', L('constante de temps du procédé', 'time constant of the process', 'constante de tiempo del proceso')],
      ['τ  = 1 [s]', L('temps mort : essayez 0.2, puis 2', 'dead time: try 0.2, then 2', 'tiempo muerto: pruebe 0.2 y luego 2')],
    ]);
    const r = B('src', { kind: 'echelon', t0: '1', before: '0', after: 'r' }, 40, 80, { name: 'r' });
    const s = B('sum', { signs: '+-' }, 160, 80, { pos: [180, 270], name: 'e' });
    const g = B('gain', { k: 'Kp' }, 240, 80, { name: 'u' });
    const h = B('tf', { num: '1', den: 'T 1' }, 340, 70, { name: 'x' });
    const d = B('tdelay', { tau: 'τ', y0: '0' }, 500, 80, { name: 'y' });
    W(r, s, 0); W(s, g); W(g, h); W(h, d); W(d, s, 1);
    m.plots[0].sigs = [r.id + ':0', h.id + ':0', d.id + ':0'];
    m.sim.tEnd = '25';
    return done();
  }
  function contreReaction() {
    const { m, B, W, done } = mk(L('Amplificateur à contre-réaction', 'Amplifier with feedback', 'Amplificador realimentado'));
    m.params = al([
      ['% ' + L('Un gain A très grand, rebouclé par β : la sortie vaut à peu près u/β', 'A very large gain A, fed back through β: the output is about u/β', 'Una ganancia A muy grande, realimentada por β: la salida vale aproximadamente u/β')],
      ['Um   = 1 [V]', L("amplitude de l'entrée : essayez 1.5", 'amplitude of the input: try 1.5', 'amplitud de la entrada: pruebe 1.5')],
      ['A    = 1000', L('gain de l\'amplificateur : essayez 10, puis 100000', 'gain of the amplifier: try 10, then 100000', 'ganancia del amplificador: pruebe 10 y luego 100000')],
      ['β    = 0.1', L('part de la sortie ramenée à l\'entrée', 'share of the output brought back to the input', 'parte de la salida devuelta a la entrada')],
      ['Vsat = 12 [V]', L('la sortie ne dépasse pas ±Vsat', 'the output stays within ±Vsat', 'la salida no pasa de ±Vsat')],
    ]);
    const u = B('src', { kind: 'sinus', A: 'Um', f: '1', mode: 'f', phi: '0', off: '0', t0: '0' }, 40, 80, { name: 'u', unit: 'V' });
    const s = B('sum', { signs: '+-' }, 160, 80, { pos: [180, 270], name: 'ε', unit: 'V' });
    const a = B('gain', { k: 'A' }, 240, 80);
    const st = B('sat', { hi: 'Vsat' }, 350, 80, { name: 'y', unit: 'V' });
    const fb = B('gain', { k: 'β' }, 290, 170, { flip: true, name: 'r', unit: 'V' });
    W(u, s, 0); W(s, a); W(a, st); W(st, fb); W(fb, s, 1);
    m.plots[0].sigs = [u.id + ':0', st.id + ':0'];
    m.sim.tEnd = '2';
    return done();
  }
  function diode() {
    const { m, B, W, done } = mk(L('Diode et résistance en série', 'Diode and series resistor', 'Diodo y resistencia en serie'));
    m.params = al([
      ['% ' + L('Loi des mailles : ve = vd + R·i     Diode : i = Is·(exp(vd/Vt) − 1)', 'Loop law: ve = vd + R·i     Diode: i = Is·(exp(vd/Vt) − 1)', 'Ley de mallas: ve = vd + R·i     Diodo: i = Is·(exp(vd/Vt) − 1)')],
      ['Vm = 5 [V]', L('amplitude de la source : essayez 1, puis 50', 'amplitude of the source: try 1, then 50', 'amplitud de la fuente: pruebe 1 y luego 50')],
      ['R  = 1 [kΩ]', L('résistance en série', 'series resistor', 'resistencia en serie')],
      ['Is = 1 [pA]', L('courant de saturation de la diode', 'saturation current of the diode', 'corriente de saturación del diodo')],
      ['Vt = 25.85 [mV]', L('tension thermique à 27 °C', 'thermal voltage at 27 °C', 'tensión térmica a 27 °C')],
    ]);
    const u = B('src', { kind: 'sinus', A: 'Vm', f: '50', mode: 'f', phi: '0', off: '0', t0: '0' }, 40, 80, { name: 've', unit: 'V' });
    const s = B('sum', { signs: '+-' }, 160, 80, { pos: [180, 270], name: 'vd', unit: 'V' });
    const d = B('fn', { f: 'Is*(exp(u/Vt) - 1)', n: '1' }, 250, 80, { name: 'i', unit: 'A' });
    const r = B('gain', { k: 'R' }, 250, 170, { flip: true, name: 'vR', unit: 'V' });
    W(u, s, 0); W(s, d); W(d, r); W(r, s, 1);
    m.plots[0].sigs = [u.id + ':0', r.id + ':0', s.id + ':0'];
    m.sim.tEnd = '0.04';
    return done();
  }
  function moteur() {
    const { m, B, W, done } = mk(L('Moteur à courant continu', 'DC motor', 'Motor de corriente continua'));
    m.params = al([
      ['% ' + L('Le courant réagit en L/R = 0,5 ms, la vitesse en près de 1 s : un système raide', 'The current reacts in L/R = 0.5 ms, the speed in almost 1 s: a stiff system', 'La corriente reacciona en L/R = 0,5 ms, la velocidad en casi 1 s: un sistema rígido')],
      ['U = 24 [V]', L("tension d'alimentation", 'supply voltage', 'tensión de alimentación')],
      ['R = 1 [Ω]', L("résistance de l'induit", 'armature resistance', 'resistencia del inducido')],
      ['L = 0.5 [mH]', L("inductance de l'induit", 'armature inductance', 'inductancia del inducido')],
      ['K = 0.1 [V*s]', L('constante du moteur', 'motor constant', 'constante del motor')],
      ['J = 0.01 [kg*m^2]', L('inertie', 'inertia', 'inercia')],
      ['f = 0.001 [N*m*s]', L('frottement visqueux', 'viscous friction', 'rozamiento viscoso')],
      ['Cr = 0.5 [N*m]', L('couple résistant, appliqué à t = 6 s', 'load torque, applied at t = 6 s', 'par resistente, aplicado en t = 6 s')],
    ]);
    const u = B('src', { kind: 'echelon', t0: '0.5', before: '0', after: 'U' }, 40, 80, { name: 'u', unit: 'V' });
    const s = B('sum', { signs: '+-' }, 160, 80, { pos: [180, 270], unit: 'V' });
    const e = B('tf', { num: '1', den: 'L R' }, 240, 70, { name: 'i', unit: 'A' });
    const k = B('gain', { k: 'K' }, 400, 80, { name: 'Cm', unit: 'N·m' });
    const s2 = B('sum', { signs: '+-' }, 520, 80, { pos: [180, 90], unit: 'N·m' });
    const c = B('src', { kind: 'echelon', t0: '6', before: '0', after: 'Cr' }, 430, 0, { name: 'C', unit: 'N·m' });
    const g = B('tf', { num: '1', den: 'J f' }, 600, 70, { name: 'Ω', unit: 'rad/s' });
    const fb = B('gain', { k: 'K' }, 400, 180, { flip: true, name: 'E', unit: 'V' });
    W(u, s, 0); W(s, e); W(e, k); W(k, s2, 0); W(c, s2, 1); W(s2, g); W(g, fb); W(fb, s, 1);
    m.plots[0].sigs = [g.id + ':0', e.id + ':0'];
    m.sim.tEnd = '10';
    return done();
  }
  function recurrence() {
    const { m, B, W, done } = mk(L('Suite récurrente', 'Recurrence', 'Sucesión recurrente'));
    m.params = al([
      ['% y[k+1] = a·y[k] + (1 − a)·u[k]'],
      ['a = 0.8', L('mémoire : entre 0 et 1', 'memory: between 0 and 1', 'memoria: entre 0 y 1')],
    ]);
    const u = B('src', { kind: 'constante', C: '1' }, 40, 80, { name: 'u' });
    const g = B('gain', { k: '1 - a' }, 150, 80);
    const s = B('sum', { signs: '++' }, 270, 80, { pos: [180, 270] });
    const d = B('delay', { y0: '0' }, 350, 80, { name: 'y' });
    const ga = B('gain', { k: 'a' }, 350, 180, { flip: true });
    W(u, g); W(g, s, 0); W(s, d); W(d, ga); W(ga, s, 1);
    m.plots[0].sigs = [d.id + ':0'];
    m.sim.tEnd = '25'; m.sim.Ts = '1'; m.sim.xk = true;
    return done();
  }
  function bruitDerivee() {
    const { m, B, W, done } = mk(L('Mesure bruitée et dérivée', 'Noisy measurement and derivative', 'Medida con ruido y derivada'));
    m.params = al([
      ['% ' + L('Dériver une mesure : pourquoi il faut filtrer', 'Deriving a measurement: why it must be filtered', 'Derivar una medida: por qué hay que filtrar')],
      ['σ = 0.02', L('écart-type du bruit de mesure', 'standard deviation of the measurement noise', 'desviación estándar del ruido de medida')],
      ['τ = 0.1 [s]', L('constante de temps de la dérivée filtrée : essayez 0.01', 'time constant of the filtered derivative: try 0.01', 'constante de tiempo de la derivada filtrada: pruebe 0.01')],
    ]);
    const x = B('src', { kind: 'sinus', A: '1', f: '0.5', mode: 'f', phi: '0', off: '0', t0: '0' }, 40, 60, { name: 'x' });
    const n = B('src', { kind: 'bruit', law: 'gauss', mean: '0', sigma: 'σ', seed: '1' }, 40, 180, { name: 'n' });
    const s = B('sum', { signs: '++' }, 180, 180, { pos: [180, 90], name: 'mesure' });
    const de = B('deriv', { mode: 'exact' }, 380, 60, { name: 'dx_exacte' });
    const df = B('deriv', { mode: 'filt', tau: 'τ' }, 380, 180, { name: 'dx_filtrée' });
    W(x, de); W(n, s, 0); W(x, s, 1); W(s, df);
    m.plots[0].sigs = [de.id + ':0', df.id + ':0'];
    m.sim.tEnd = '6'; m.sim.Ts = '0.01';
    return done();
  }
  const LIST = [
    { id: 'msd', build: msd, title: () => L('Masse – ressort – amortisseur', 'Mass – spring – damper', 'Masa – resorte – amortiguador'), desc: () => L('Le schéma-bloc de base : deux intégrateurs, deux retours. Dépassement, ξ et ω₀.', 'The basic block diagram: two integrators, two feedbacks. Overshoot, ξ and ω₀.', 'El esquema básico: dos integradores, dos realimentaciones. Sobreimpulso, ξ y ω₀.') },
    { id: 'rc', build: rc, title: () => L('Circuit RC et créneau', 'RC circuit and square wave', 'Circuito RC y onda cuadrada'), desc: () => L('Un premier ordre : la constante de temps τ = RC, avec des unités électriques.', 'A first-order system: the time constant τ = RC, with electrical units.', 'Un primer orden: la constante de tiempo τ = RC, con unidades eléctricas.') },
    { id: 'ss', build: ss2, title: () => L('Équations d\'état : deux écritures', 'State equations: two ways', 'Ecuaciones de estado: dos escrituras'), desc: () => L('Le même système écrit par ses équations, puis par ses matrices A, B, C, D : les courbes se superposent.', 'The same system written by its equations, then by its matrices A, B, C, D: the curves coincide.', 'El mismo sistema escrito por sus ecuaciones y luego por sus matrices A, B, C, D: las curvas coinciden.') },
    { id: 'pendule', build: pendule, title: () => L('Pendule', 'Pendulum', 'Péndulo'), desc: () => L('Non linéaire : plan de phase, champ de vecteurs et balayage de l\'angle de départ.', 'Non-linear: phase plane, vector field and a sweep of the starting angle.', 'No lineal: plano de fase, campo de vectores y barrido del ángulo inicial.') },
    { id: 'thermostat', build: thermostat, title: () => L('Thermostat', 'Thermostat', 'Termostato'), desc: () => L('Chauffage tout ou rien : relais à hystérésis et cycle limite.', 'On-off heating: relay with hysteresis and limit cycle.', 'Calefacción todo o nada: relé con histéresis y ciclo límite.') },
    { id: 'frottement', build: frottement, title: () => L('Frottement sec', 'Dry friction', 'Rozamiento seco'), desc: () => L('Adhérence et glissement : le solide ne démarre que si la force dépasse Fs.', 'Stick and slip: the body starts only if the force exceeds Fs.', 'Adherencia y deslizamiento: el sólido solo arranca si la fuerza supera Fs.') },
    { id: 'ressort', build: ressort, title: () => L('Ressort à butée', 'Hardening spring', 'Resorte con tope'), desc: () => L('Masse – ressort – amortisseur avec un ressort non linéaire : sa raideur augmente et l\'allongement ne dépasse jamais x_max.', 'Mass – spring – damper with a non-linear spring: its stiffness grows and the stretch never exceeds x_max.', 'Masa – resorte – amortiguador con un resorte no lineal: su rigidez aumenta y el alargamiento nunca supera x_max.') },
    { id: 'deuxblocs', build: deuxBlocs, title: () => L('Deux masses, trois ressorts', 'Two masses, three springs', 'Dos masas, tres resortes'), desc: () => L('Deux masses entre deux murs, reliées par trois ressorts, avec frottement visqueux et une force sur la première : le schéma-bloc complet.', 'Two masses between two walls, joined by three springs, with viscous friction and a force on the first one: the full block diagram.', 'Dos masas entre dos paredes, unidas por tres resortes, con rozamiento viscoso y una fuerza sobre la primera: el diagrama de bloques completo.') },
    { id: 'deuxmasses', build: deuxMasses, title: () => L('Deux masses couplées (équations)', 'Two coupled masses (equations)', 'Dos masas acopladas (ecuaciones)'), desc: () => L('Quatre états écrits en équations : deux modes propres et des battements.', 'Four states written as equations: two modes and beats.', 'Cuatro estados escritos como ecuaciones: dos modos propios y batidos.') },
    { id: 'transfert', build: transfert, title: () => L('Fonction de transfert', 'Transfer function', 'Función de transferencia'), desc: () => L('Le même second ordre en un seul bloc, donné par ses coefficients : H(s) et l\'équation différentielle. Sa vitesse par une dérivée exacte.', 'The same second-order system in one block, given by its coefficients: H(s) and the differential equation. Its speed by an exact derivative.', 'El mismo segundo orden en un solo bloque, dado por sus coeficientes: H(s) y la ecuación diferencial. Su velocidad por una derivada exacta.') },
    { id: 'echantillonne', build: echantillonne, title: () => L('Correcteur échantillonné', 'Sampled controller', 'Corrector muestreado'), desc: () => L('Un procédé continu commandé toutes les Ts secondes à travers un bloqueur : la commande en escalier, et l\'effet de Kp et de Ts sur la stabilité.', 'A continuous process driven every Ts seconds through a hold: the staircase command, and the effect of Kp and Ts on stability.', 'Un proceso continuo mandado cada Ts segundos a través de un retenedor: el mando en escalera, y el efecto de Kp y de Ts sobre la estabilidad.') },
    { id: 'tempsmort', build: tempsMort, title: () => L('Régulation avec temps mort', 'Control with dead time', 'Regulación con tiempo muerto'), desc: () => L('Un procédé du premier ordre mesuré avec un retard pur, dans une boucle : plus le retard est long, moins on peut monter le gain avant que la boucle oscille.', 'A first-order process measured with a pure delay, in a loop: the longer the delay, the less the gain can be raised before the loop oscillates.', 'Un proceso de primer orden medido con un retardo puro, en un lazo: cuanto más largo el retardo, menos se puede subir la ganancia antes de que el lazo oscile.') },
    { id: 'moteur', build: moteur, title: () => L('Moteur à courant continu', 'DC motor', 'Motor de corriente continua'), desc: () => L("Une partie électrique très rapide (0,5 ms) et une partie mécanique lente (1 s) dans la même boucle : un système « raide ». Le calcul automatique passe à une méthode implicite, et le démarrage, puis l'effet d'un couple résistant, se lisent sur les courbes.", 'A very fast electrical part (0.5 ms) and a slow mechanical part (1 s) in the same loop: a “stiff” system. The automatic computation goes over to an implicit method, and the start, then the effect of a load torque, are read on the curves.', 'Una parte eléctrica muy rápida (0,5 ms) y una parte mecánica lenta (1 s) en el mismo lazo: un sistema «rígido». El cálculo automático pasa a un método implícito, y el arranque, y después el efecto de un par resistente, se leen en las curvas.') },
    { id: 'contrereaction', build: contreReaction, title: () => L('Amplificateur à contre-réaction', 'Amplifier with feedback', 'Amplificador realimentado'), desc: () => L("Un gain très grand rebouclé par β, sans intégrateur ni retard : une boucle algébrique, que le calcul résout à chaque instant. La sortie vaut u/β tant qu'elle ne sature pas, presque sans dépendre de A.", 'A very large gain fed back through β, with no integrator or delay: an algebraic loop, which the computation solves at each instant. The output is u/β as long as it does not saturate, almost whatever A is.', 'Una ganancia muy grande realimentada por β, sin integrador ni retardo: un lazo algebraico, que el cálculo resuelve en cada instante. La salida vale u/β mientras no sature, casi sin depender de A.') },
    { id: 'diode', build: diode, title: () => L('Diode et résistance en série', 'Diode and series resistor', 'Diodo y resistencia en serie'), desc: () => L("Le courant dépend de la tension de la diode par une exponentielle, et cette tension dépend du courant : une boucle algébrique non linéaire, résolue par itérations à chaque instant. La résistance ne reçoit que les alternances positives, moins 0,6 V environ.", 'The current depends on the diode voltage through an exponential, and that voltage depends on the current: a non-linear algebraic loop, solved by iterations at every instant. The resistor only gets the positive half-waves, less about 0.6 V.', 'La corriente depende de la tensión del diodo por una exponencial, y esa tensión depende de la corriente: un lazo algebraico no lineal, resuelto por iteraciones en cada instante. La resistencia solo recibe los semiciclos positivos, menos unos 0,6 V.') },
    { id: 'recurrence', build: recurrence, title: () => L('Suite récurrente', 'Recurrence', 'Sucesión recurrente'), desc: () => L('Un schéma purement discret, y[k+1] = a·y[k] + (1 − a)·u[k], tracé en fonction du numéro d\'échantillon k.', 'A purely discrete diagram, y[k+1] = a·y[k] + (1 − a)·u[k], plotted against the sample number k.', 'Un esquema puramente discreto, y[k+1] = a·y[k] + (1 − a)·u[k], trazado en función del número de muestra k.') },
    { id: 'bruit', build: bruitDerivee, title: () => L('Mesure bruitée et dérivée', 'Noisy measurement and derivative', 'Medida con ruido y derivada'), desc: () => L('Une mesure avec du bruit : sa dérivée filtrée comparée à la dérivée exacte du signal. Le compromis du choix de τ.', 'A measurement with noise: its filtered derivative compared with the exact derivative of the signal. The trade-off in choosing τ.', 'Una medida con ruido: su derivada filtrada comparada con la derivada exacta de la señal. El compromiso al elegir τ.') },
  ];
  BQ.examples = { list: () => LIST };
  if (typeof module !== 'undefined' && module.exports) module.exports = BQ;
})(typeof window !== 'undefined' ? window : globalThis);
