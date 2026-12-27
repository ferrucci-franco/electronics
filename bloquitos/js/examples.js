/* Ready-made diagrams (Exemples). Each one is built in the language of the interface (comments of the
 * parameters, name). The first one is what a new visitor sees. */
(function (root) {
  'use strict';
  const BQ = root.BQ = root.BQ || {};
  const L = (fr, en, es) => [fr, en, es][BQ.langIndex ? BQ.langIndex() : 0];
  function mk(name) {
    const m = { app: 'bloquitos', v: 1, name, nid: 1, blocks: [], wires: [], notes: [], params: '', plots: [{ id: 'p1', type: 'time', sigs: [] }], sim: { tEnd: '10', method: 'auto', h: '0.01', Ts: '0.1' }, ui: { style: 'temporel', names: true, values: true } };
    let n = 0;
    const B = (type, p, x, y, extra) => { const b = BQ.blocks.create(type, p); Object.assign(b, { id: 'b' + (++n), x, y, flip: false, name: '', unit: '' }, extra || {}); m.blocks.push(b); return b; };
    const W = (a, b, i, o, extra) => { m.wires.push(Object.assign({ id: 'w' + (++n), from: [a.id, o || 0], to: [b.id, i || 0] }, extra || {})); };
    // a Text block that explains the example (js/notes.js): title and text are [fr, en, es]; the block holds the three
    const T = (x, y, w, title, text, extra) => { m.notes.push(Object.assign({ id: 'n' + (++n), x, y, w, title: { fr: title[0], en: title[1], es: title[2] }, text: { fr: text[0], en: text[1], es: text[2] } }, extra || {})); };
    return { m, B, W, T, done: () => { m.nid = n + 1; return m; } };
  }
  const TRY = ['À essayer', 'To try', 'Para probar'];   // (the second note of an example: folded into its icon when the example opens)
  const al = (rows) => { const w = Math.max(...rows.filter((r) => r.length > 1).map((r) => r[0].length)); return rows.map((r) => (r.length === 1 ? r[0] : r[0].padEnd(w) + '  % ' + r[1])).join('\n'); };

  function msd() {
    const { m, B, W, T, done } = mk(L('Masse – ressort – amortisseur', 'Mass – spring – damper', 'Masa – resorte – amortiguador'));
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
    T(610, 50, 300, ['Le modèle', 'The model', 'El modelo'], [
      'La masse $m$, tirée par $F$, est retenue par le ressort $k$ et l\'amortisseur $c$ :\n$$ m\\,\\ddot{x} + c\\,\\dot{x} + k\\,x = F $$\nChaque intégrateur porte un **état** : la vitesse $v = \\dot{x}$, puis la position $x$. À la fin, $x_\\infty = F/k$.',
      'The mass $m$, pulled by $F$, is held back by the spring $k$ and the damper $c$:\n$$ m\\,\\ddot{x} + c\\,\\dot{x} + k\\,x = F $$\nEach integrator holds one **state**: the speed $v = \\dot{x}$, then the position $x$. At the end, $x_\\infty = F/k$.',
      'La masa $m$, tirada por $F$, es retenida por el resorte $k$ y el amortiguador $c$:\n$$ m\\,\\ddot{x} + c\\,\\dot{x} + k\\,x = F $$\nCada integrador lleva un **estado**: la velocidad $v = \\dot{x}$ y luego la posición $x$. Al final, $x_\\infty = F/k$.',
    ]);
    T(50, 190, 280, TRY, [
      '- changer `c` dans l\'onglet *Paramètres* : $\\xi = \\dfrac{c}{2\\sqrt{k\\,m}}$ dit si la réponse oscille ;\n- mettre `c = 0` : plus rien n\'arrête l\'oscillation.',
      '- change `c` in the *Parameters* tab: $\\xi = \\dfrac{c}{2\\sqrt{k\\,m}}$ tells whether the response oscillates;\n- set `c = 0`: nothing stops the oscillation any more.',
      '- cambiar `c` en la pestaña *Parámetros*: $\\xi = \\dfrac{c}{2\\sqrt{k\\,m}}$ dice si la respuesta oscila;\n- poner `c = 0`: ya nada detiene la oscilación.',
    ], { open: false });
    m.plots[0].sigs = [ix.id + ':0', iv.id + ':0'];
    m.sim.tEnd = '6';
    return done();
  }
  function rc() {
    const { m, B, W, T, done } = mk(L('Circuit RC et créneau', 'RC circuit and square wave', 'Circuito RC y onda cuadrada'));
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
    T(480, 50, 300, ['Le modèle', 'The model', 'El modelo'], [
      'Le condensateur se charge à travers $R$ :\n$$ \\tau\\,\\frac{du_C}{dt} + u_C = u_e, \\qquad \\tau = R\\,C $$\nAprès chaque front, $u_C$ parcourt **63 %** du chemin en un temps $\\tau$, et 95 % en $3\\tau$.',
      'The capacitor charges through $R$:\n$$ \\tau\\,\\frac{du_C}{dt} + u_C = u_e, \\qquad \\tau = R\\,C $$\nAfter each edge, $u_C$ covers **63 %** of the way in a time $\\tau$, and 95 % in $3\\tau$.',
      'El condensador se carga a través de $R$:\n$$ \\tau\\,\\frac{du_C}{dt} + u_C = u_e, \\qquad \\tau = R\\,C $$\nDespués de cada flanco, $u_C$ recorre el **63 %** del camino en un tiempo $\\tau$, y el 95 % en $3\\tau$.',
    ]);
    T(50, 170, 280, TRY, [
      'Doubler `R` ou `C` dans *Paramètres* — la courbe met deux fois plus de temps.',
      'Double `R` or `C` in *Parameters* — the curve takes twice as long.',
      'Duplicar `R` o `C` en *Parámetros* — la curva tarda el doble.',
    ], { open: false });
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
    const { m, B, T, done } = mk(L('Pendule', 'Pendulum', 'Péndulo'));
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
    T(330, 50, 300, ['Le modèle', 'The model', 'El modelo'], [
      'Sans l\'approximation des petits angles :\n$$ \\ddot{\\theta} = -\\frac{g}{L}\\,\\sin\\theta - \\frac{b}{m\\,L^2}\\,\\dot{\\theta} $$\nLe *plan de phase* trace $\\omega = \\dot{\\theta}$ en fonction de $\\theta$ : une spirale vers le repos.',
      'Without the small-angle approximation:\n$$ \\ddot{\\theta} = -\\frac{g}{L}\\,\\sin\\theta - \\frac{b}{m\\,L^2}\\,\\dot{\\theta} $$\nThe *phase plane* draws $\\omega = \\dot{\\theta}$ against $\\theta$: a spiral towards rest.',
      'Sin la aproximación de ángulos pequeños:\n$$ \\ddot{\\theta} = -\\frac{g}{L}\\,\\sin\\theta - \\frac{b}{m\\,L^2}\\,\\dot{\\theta} $$\nEl *plano de fase* traza $\\omega = \\dot{\\theta}$ en función de $\\theta$: una espiral hacia el reposo.',
    ]);
    T(170, 180, 280, TRY, [
      'Le balayage de `θ0` — plus l\'angle de départ est grand, plus la période s\'éloigne de $T_0 = 2\\pi\\sqrt{L/g}$.',
      'The sweep of `θ0` — the larger the starting angle, the further the period moves from $T_0 = 2\\pi\\sqrt{L/g}$.',
      'El barrido de `θ0` — cuanto mayor es el ángulo inicial, más se aleja el período de $T_0 = 2\\pi\\sqrt{L/g}$.',
    ], { open: false });
    m.sweep = { on: true, key: 'θ0', mode: 'liste', from: 30, to: 170, n: 6, log: false, txt: '20 ; 60 ; 100 ; 140 ; 170' };
    m.plots[0].sigs = ['b1:0'];
    m.plots[0].px = 'b1:h:θ'; m.plots[0].py = 'b1:h:ω';
    m.ui.plotTab = 'phase';
    m.sim.tEnd = '6';
    return done();
  }
  function thermostat() {
    const { m, B, W, T, done } = mk(L('Thermostat', 'Thermostat', 'Termostato'));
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
    T(40, -70, 360, ['Le modèle', 'The model', 'El modelo'], [
      'Le chauffage est **tout ou rien** : il s\'allume quand $T < T_c - \\Delta$ et s\'éteint quand $T > T_c + \\Delta$.\n$$ C\\,\\frac{dT}{dt} = P\\,u - \\frac{T - T_a}{R}, \\qquad u \\in \\{0,\\,1\\} $$\nLa température n\'atteint jamais un régime constant : elle oscille autour de $T_c$ (*cycle limite*).',
      'The heating is **on-off**: it turns on when $T < T_c - \\Delta$ and off when $T > T_c + \\Delta$.\n$$ C\\,\\frac{dT}{dt} = P\\,u - \\frac{T - T_a}{R}, \\qquad u \\in \\{0,\\,1\\} $$\nThe temperature never settles: it oscillates around $T_c$ (a *limit cycle*).',
      'La calefacción es **todo o nada**: se enciende cuando $T < T_c - \\Delta$ y se apaga cuando $T > T_c + \\Delta$.\n$$ C\\,\\frac{dT}{dt} = P\\,u - \\frac{T - T_a}{R}, \\qquad u \\in \\{0,\\,1\\} $$\nLa temperatura nunca llega a un régimen constante: oscila alrededor de $T_c$ (*ciclo límite*).',
    ], { open: false });   // (a wide diagram: the two notes open as icons, and it keeps the room)
    T(340, -70, 280, TRY, [
      'Réduire `Δ` — l\'oscillation est plus petite, mais le relais commute plus souvent.',
      'Reduce `Δ` — the oscillation is smaller, but the relay switches more often.',
      'Reducir `Δ` — la oscilación es menor, pero el relé conmuta más seguido.',
    ], { open: false });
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
  // ----- thermal, fluids, filters, control: systems that are none of the exercises of the course (their solution
  // must not be found here: kettle, heated bar, open thermal system, inclined rail, RLC with a saturable core)
  function cafe() {
    const { m, B, W, done } = mk(L('Le café qui refroidit', 'Coffee cooling down', 'El café que se enfría'));
    m.params = al([
      ['% ' + L('Une tasse posée sur la table', 'A cup left on the table', 'Una taza sobre la mesa')],
      ['T0 = 85 [°C]', L('température du café servi', 'temperature when served', 'temperatura al servirlo')],
      ['Ta = 25 [°C]', L('température de la pièce', 'room temperature', 'temperatura del ambiente')],
      ['m  = 0.15 [kg]', L('masse de café', 'mass of coffee', 'masa de café')],
      ['c  = 4180 [J/(kg·K)]', L('capacité thermique massique', 'specific heat', 'calor específico')],
      ['G  = 0.5 [W/K]', L('échange avec la pièce : grand pour une tasse fine', 'exchange with the room: large for a thin cup', 'intercambio con el ambiente: grande para una taza fina')],
      ['C  = m*c [J/K]', L('capacité thermique', 'heat capacity', 'capacidad térmica')],
      ['τ  = C/G [s]', L('constante de temps', 'time constant', 'constante de tiempo')],
    ]);
    const f = B('fn', { f: 'G*(u - Ta)', n: '1' }, 280, 180, { flip: true, name: 'P', unit: 'W' });
    const g = B('gain', { k: '-1/C' }, 160, 80);
    const T = B('integ', { x0: 'T0' }, 280, 80, { name: 'T', unit: '°C' });
    W(f, g); W(g, T); W(T, f);
    m.sweep = { on: true, key: 'G', mode: 'liste', from: 0.1, to: 1, n: 4, log: false, txt: '0.2 ; 0.5 ; 1' };
    m.plots[0].sigs = [T.id + ':0'];
    m.sim.tEnd = '3600';
    return done();
  }
  function maison() {
    const { m, B, W, done } = mk(L("Maison : l'air et les murs", 'House: the air and the walls', 'Casa: el aire y las paredes'));
    m.params = al([
      ['% ' + L("L'air s'échauffe vite, les murs lentement", 'The air warms up fast, the walls slowly', 'El aire se calienta rápido, las paredes lentamente')],
      ['P  = 3000 [W]', L('chauffage, coupé au bout de 48 h', 'heating, switched off after 48 h', 'calefacción, cortada a las 48 h')],
      ['Tm = 10 [°C]', L('température extérieure moyenne', 'mean outside temperature', 'temperatura exterior media')],
      ['ΔT = 5 [K]', L("amplitude du jour et de la nuit", 'amplitude of day and night', 'amplitud del día y la noche')],
      ['Ca = 1e6 [J/K]', L("capacité thermique de l'air et des meubles", 'heat capacity of the air and furniture', 'capacidad térmica del aire y los muebles')],
      ['Cw = 2e7 [J/K]', L('capacité thermique des murs', 'heat capacity of the walls', 'capacidad térmica de las paredes')],
      ['Gi = 400 [W/K]', L('échange air – murs', 'exchange air – walls', 'intercambio aire – paredes')],
      ['Ge = 150 [W/K]', L('échange murs – extérieur', 'exchange walls – outside', 'intercambio paredes – exterior')],
      ['Gf = 60 [W/K]', L('échange direct par les fenêtres', 'direct exchange through the windows', 'intercambio directo por las ventanas')],
      ['j  = 24 [h]', L('un jour', 'one day', 'un día')],
    ]);
    const e = B('src', { kind: 'sinus', A: 'ΔT', f: '1/j', mode: 'f', phi: '0', off: 'Tm', t0: '0' }, 40, 60, { name: 'Te', unit: '°C' });
    const p = B('src', { kind: 'echelon', t0: '2*j', before: 'P', after: '0' }, 40, 160, { name: 'Pch', unit: 'W' });
    const s = B('ss', { mode: 'nl', in: 'Te, P', out: 'Ta, Tw', nl: "Ta' = (P - Gi*(Ta - Tw) - Gf*(Ta - Te))/Ca\nTw' = (Gi*(Ta - Tw) - Ge*(Tw - Te))/Cw\nTa(0) = 18 [°C]\nTw(0) = 16 [°C]" }, 220, 80, { unit: '°C' });
    W(e, s, 0); W(p, s, 1);
    m.plots[0].sigs = [s.id + ':0', s.id + ':1', e.id + ':0'];
    m.sim.tEnd = '345600';
    return done();
  }
  function reservoir() {
    const { m, B, W, done } = mk(L('Réservoir qui se vide', 'Tank emptying', 'Tanque que se vacía'));
    m.params = al([
      ['% ' + L('Écoulement par un trou au fond : loi de Torricelli', 'Flow through a hole at the bottom: Torricelli’s law', 'Salida por un orificio en el fondo: ley de Torricelli')],
      ['h0 = 1 [m]', L("hauteur d'eau au départ", 'water level at the start', 'altura de agua al inicio')],
      ['S  = 0.5 [m²]', L('section du réservoir', 'section of the tank', 'sección del tanque')],
      ['a  = 5 [cm²]', L('section du trou', 'section of the hole', 'sección del orificio')],
      ['Qe = 1.5 [L/s]', L('débit du robinet, ouvert à t = 600 s', 'flow of the tap, opened at t = 600 s', 'caudal de la canilla, abierta en t = 600 s')],
      ['g  = 9.81 [m/s²]', L('pesanteur', 'gravity', 'gravedad')],
    ]);
    const q = B('src', { kind: 'echelon', t0: '600', before: '0', after: 'Qe' }, 40, 80, { name: 'qe', unit: 'm³/s' });
    const s = B('sum', { signs: '+-' }, 160, 80, { pos: [180, 270] });
    const k = B('gain', { k: '1/S' }, 240, 80);
    const h = B('integ', { x0: 'h0' }, 350, 80, { name: 'h', unit: 'm' });
    const f = B('fn', { f: 'a*sqrt(2*g*max(u, 0))', n: '1' }, 290, 180, { flip: true, name: 'qs', unit: 'm³/s' });
    W(q, s, 0); W(s, k); W(k, h); W(h, f); W(f, s, 1);
    m.plots[0].sigs = [h.id + ':0', f.id + ':0'];
    m.sim.tEnd = '3600';
    return done();
  }
  function communicants() {
    const { m, B, W, done } = mk(L('Vases communicants', 'Communicating vessels', 'Vasos comunicantes'));
    m.params = al([
      ['% ' + L('Deux réservoirs reliés par un tuyau fin', 'Two tanks joined by a thin pipe', 'Dos tanques unidos por un tubo fino')],
      ['h1 = 1 [m]', L('hauteur au départ, à gauche', 'level at the start, left', 'altura inicial, izquierda')],
      ['h2 = 0.2 [m]', L('hauteur au départ, à droite', 'level at the start, right', 'altura inicial, derecha')],
      ['S1 = 0.2 [m²]', L('section à gauche', 'section, left', 'sección, izquierda')],
      ['S2 = 0.4 [m²]', L('section à droite', 'section, right', 'sección, derecha')],
      ['K  = 1e-3 [m²/s]', L("débit par mètre d'écart de niveau", 'flow per metre of difference in level', 'caudal por metro de diferencia de nivel')],
    ]);
    const s = B('sum', { signs: '+-' }, 10, 80, { pos: [90, 270], name: 'Δh', unit: 'm' });
    const k = B('gain', { k: 'K' }, 170, 80, { name: 'q', unit: 'm³/s' });
    const g1 = B('gain', { k: '-1/S1' }, 310, 20), i1 = B('integ', { x0: 'h1' }, 430, 20, { name: 'h1', unit: 'm' });
    const g2 = B('gain', { k: '1/S2' }, 310, 140), i2 = B('integ', { x0: 'h2' }, 430, 140, { name: 'h2', unit: 'm' });
    W(s, k); W(k, g1); W(k, g2); W(g1, i1); W(g2, i2);
    W(i1, s, 0, 0, { via: [530, -30, 30] }); W(i2, s, 1, 0, { via: [530, 220, 30] });
    m.plots[0].sigs = [i1.id + ':0', i2.id + ':0'];
    m.sim.tEnd = '800';
    return done();
  }
  function niveau() {
    const { m, B, W, done } = mk(L('Régulation de niveau', 'Level control', 'Control de nivel'));
    m.params = al([
      ['% ' + L('Une pompe remplit un réservoir percé', 'A pump fills a tank with a hole', 'Una bomba llena un tanque con un orificio')],
      ['hc = 1 [m]', L('consigne', 'set point', 'consigna')],
      ['Kp = 0.02 [m²/s]', L('débit demandé par mètre d\'erreur', 'flow asked for per metre of error', 'caudal pedido por metro de error')],
      ['Qm = 4 [L/s]', L('débit maximal de la pompe', 'largest flow of the pump', 'caudal máximo de la bomba')],
      ['S  = 0.5 [m²]', L('section du réservoir', 'section of the tank', 'sección del tanque')],
      ['a  = 5 [cm²]', L('section du trou', 'section of the hole', 'sección del orificio')],
      ['g  = 9.81 [m/s²]', L('pesanteur', 'gravity', 'gravedad')],
    ]);
    const c = B('src', { kind: 'echelon', t0: '10', before: '0', after: 'hc' }, 40, 80, { name: 'hc', unit: 'm' });
    const e = B('sum', { signs: '+-' }, 160, 80, { pos: [180, 270], name: 'e', unit: 'm' });
    const k = B('gain', { k: 'Kp' }, 240, 80);
    const p = B('sat', { lo: '0', hi: 'Qm' }, 350, 80, { name: 'qe', unit: 'm³/s' });
    const s = B('sum', { signs: '+-' }, 470, 80, { pos: [180, 270] });
    const gs = B('gain', { k: '1/S' }, 550, 80);
    const h = B('integ', { x0: '0' }, 660, 80, { name: 'h', unit: 'm' });
    const f = B('fn', { f: 'a*sqrt(2*g*max(u, 0))', n: '1' }, 600, 180, { flip: true, name: 'qs', unit: 'm³/s' });
    W(c, e, 0); W(e, k); W(k, p); W(p, s, 0); W(s, gs); W(gs, h); W(h, f); W(f, s, 1); W(h, e, 1, 0, { via: [760, 270] });
    m.plots[0].sigs = [c.id + ':0', h.id + ':0', p.id + ':0', f.id + ':0'];
    m.sim.tEnd = '900';
    return done();
  }
  function passeBas() {
    const { m, B, W, done } = mk(L('Filtre passe-bas', 'Low-pass filter', 'Filtro pasabajos'));
    m.params = al([
      ['% ' + L('Garder le signal lent, enlever le parasite rapide', 'Keep the slow signal, take away the fast disturbance', 'Conservar la señal lenta, quitar la perturbación rápida')],
      ['f1 = 1 [Hz]', L('fréquence du signal utile', 'frequency of the wanted signal', 'frecuencia de la señal útil')],
      ['f2 = 50 [Hz]', L('fréquence du parasite', 'frequency of the disturbance', 'frecuencia de la perturbación')],
      ['fc = 5 [Hz]', L('fréquence de coupure : essayez 1, puis 50', 'cut-off frequency: try 1, then 50', 'frecuencia de corte: pruebe 1 y luego 50')],
      ['τ  = 1/(2*π*fc) [s]', L('constante de temps', 'time constant', 'constante de tiempo')],
    ]);
    const u = B('src', { kind: 'sinus', A: '1', f: 'f1', mode: 'f', phi: '0', off: '0', t0: '0' }, 40, 80, { name: L('utile', 'signal', 'señal'), unit: 'V' });
    const n = B('src', { kind: 'sinus', A: '0.3', f: 'f2', mode: 'f', phi: '0', off: '0', t0: '0' }, 40, 180, { name: L('parasite', 'noise', 'ruido'), unit: 'V' });
    const s = B('sum', { signs: '++' }, 170, 80, { pos: [180, 270], name: L('entrée', 'input', 'entrada'), unit: 'V' });
    const f = B('tf', { num: '1', den: 'τ 1' }, 260, 70, { name: L('sortie', 'output', 'salida'), unit: 'V' });
    W(u, s, 0); W(n, s, 1); W(s, f);
    m.plots[0].sigs = [s.id + ':0', f.id + ':0'];
    m.sim.tEnd = '2';
    return done();
  }
  function passeBas2() {
    const { m, B, W, done } = mk(L('Filtre du second ordre : le facteur Q', 'Second-order filter: the Q factor', 'Filtro de segundo orden: el factor Q'));
    m.params = al([
      ['% ' + L('Q petit : lent ; Q grand : la sortie dépasse et oscille', 'Small Q: slow; large Q: the output overshoots and rings', 'Q chico: lento; Q grande: la salida se pasa y oscila')],
      ['f0 = 10 [Hz]', L('fréquence propre', 'natural frequency', 'frecuencia propia')],
      ['Q  = 0.7', L('facteur de qualité', 'quality factor', 'factor de calidad')],
      ['ω0 = 2*π*f0 [rad/s]', L('pulsation propre', 'natural angular frequency', 'pulsación propia')],
    ]);
    const u = B('src', { kind: 'echelon', t0: '0.05', before: '0', after: '1' }, 40, 80, { name: L('entrée', 'input', 'entrada'), unit: 'V' });
    const f = B('tf', { num: 'ω0^2', den: '1 ω0/Q ω0^2' }, 170, 70, { name: L('sortie', 'output', 'salida'), unit: 'V' });
    W(u, f);
    m.sweep = { on: true, key: 'Q', mode: 'liste', from: 0.3, to: 5, n: 4, log: true, txt: '0.3 ; 0.7 ; 1.5 ; 5' };
    m.plots[0].sigs = [f.id + ':0'];
    m.sim.tEnd = '0.6';
    return done();
  }
  function passeBande() {
    const { m, B, W, done } = mk(L('Filtre passe-bande et harmoniques', 'Band-pass filter and harmonics', 'Filtro pasabanda y armónicos'));
    m.params = al([
      ['% ' + L('Sortir une sinusoïde d\'un créneau', 'Get a sine wave out of a square wave', 'Sacar una senoidal de una onda cuadrada')],
      ['f  = 10 [Hz]', L('fréquence du créneau', 'frequency of the square wave', 'frecuencia de la onda cuadrada')],
      ['f0 = 10 [Hz]', L("fréquence du filtre : 30 donne l'harmonique 3", 'frequency of the filter: 30 gives the 3rd harmonic', 'frecuencia del filtro: 30 da el armónico 3')],
      ['Q  = 10', L('facteur de qualité : sélectivité du filtre', 'quality factor: how selective the filter is', 'factor de calidad: selectividad del filtro')],
      ['ω0 = 2*π*f0 [rad/s]', L('pulsation du filtre', 'angular frequency of the filter', 'pulsación del filtro')],
    ]);
    const u = B('src', { kind: 'creneau', low: '-1', high: '1', T: '1/f', r: '50', t0: '0' }, 40, 80, { name: L('créneau', 'square', 'cuadrada'), unit: 'V' });
    const f = B('tf', { num: 'ω0/Q 0', den: '1 ω0/Q ω0^2' }, 170, 70, { name: L('sortie', 'output', 'salida'), unit: 'V' });
    W(u, f);
    m.plots[0].sigs = [u.id + ':0', f.id + ':0'];
    m.sim.tEnd = '1.5';
    return done();
  }
  function pi() {
    const { m, B, W, T, done } = mk(L('Correcteur PI', 'PI controller', 'Controlador PI'));
    m.params = al([
      ['% ' + L("L'intégrale annule l'erreur qui reste avec P seul", 'The integral removes the error left by P alone', 'La integral anula el error que queda con P solo')],
      ['r  = 1', L('consigne', 'set point', 'consigna')],
      ['Kp = 2', L('gain proportionnel', 'proportional gain', 'ganancia proporcional')],
      ['Ki = 1 [1/s]', L('gain intégral : 0 = P seul', 'integral gain: 0 = P alone', 'ganancia integral: 0 = P solo')],
      ['T  = 2 [s]', L('constante de temps du procédé', 'time constant of the process', 'constante de tiempo del proceso')],
      ['d  = -0.5', L('perturbation, à t = 15 s', 'disturbance, at t = 15 s', 'perturbación, en t = 15 s')],
    ]);
    const c = B('src', { kind: 'echelon', t0: '1', before: '0', after: 'r' }, 40, 80, { name: 'r' });
    const e = B('sum', { signs: '+-' }, 160, 80, { pos: [180, 270], name: 'e' });
    const kp = B('gain', { k: 'Kp' }, 260, 40), ki = B('gain', { k: 'Ki' }, 240, 130), it = B('integ', { x0: '0' }, 340, 130);
    const u = B('sum', { signs: '++' }, 450, 80, { pos: [180, 270], name: 'u' });
    const s = B('sum', { signs: '++' }, 540, 80, { pos: [180, 90] });
    const p = B('src', { kind: 'echelon', t0: '15', before: '0', after: 'd' }, 440, -10, { name: 'd' });
    const h = B('tf', { num: '1', den: 'T 1' }, 620, 70, { name: 'y' });
    W(c, e, 0); W(e, kp); W(e, ki); W(ki, it); W(kp, u, 0); W(it, u, 1); W(u, s, 0); W(p, s, 1); W(s, h); W(h, e, 1, 0, { via: [770, 220] });
    T(40, -80, 360, ['Le correcteur', 'The controller', 'El controlador'], [
      'La commande se calcule à partir de l\'erreur $e = r - y$ :\n$$ u = K_p\\,e + K_i \\int_0^t e\\,d\\tau $$\nAvec $K_i = 0$ (P seul) il reste une erreur $\\dfrac{r}{1 + K_p}$ ; l\'intégrale l\'annule, aussi après la perturbation $d$ à $t = 15$ s.',
      'The command is computed from the error $e = r - y$:\n$$ u = K_p\\,e + K_i \\int_0^t e\\,d\\tau $$\nWith $K_i = 0$ (P alone) an error $\\dfrac{r}{1 + K_p}$ remains; the integral removes it, also after the disturbance $d$ at $t = 15$ s.',
      'El mando se calcula a partir del error $e = r - y$:\n$$ u = K_p\\,e + K_i \\int_0^t e\\,d\\tau $$\nCon $K_i = 0$ (P solo) queda un error $\\dfrac{r}{1 + K_p}$; la integral lo anula, también después de la perturbación $d$ en $t = 15$ s.',
    ], { open: false });   // (a wide diagram: the two notes open as icons, and it keeps the room)
    T(40, 170, 280, TRY, [
      'Le balayage de `Ki` montre le compromis — plus rapide, mais plus d\'oscillations.',
      'The sweep of `Ki` shows the trade-off — faster, but more oscillations.',
      'El barrido de `Ki` muestra el compromiso — más rápido, pero con más oscilaciones.',
    ], { open: false });
    m.sweep = { on: true, key: 'Ki', mode: 'liste', from: 0, to: 3, n: 4, log: false, txt: '0 ; 0.3 ; 1 ; 4' };
    m.plots[0].sigs = [h.id + ':0'];
    m.sim.tEnd = '30';
    return done();
  }
  function proies() {
    const { m, B, T, done } = mk(L('Proies et prédateurs', 'Prey and predators', 'Presas y depredadores'));
    m.params = al([
      ['% ' + L('Modèle de Lotka et Volterra', 'Lotka and Volterra model', 'Modelo de Lotka y Volterra')],
      ['a  = 1', L('naissances des proies', 'births of the prey', 'nacimientos de las presas')],
      ['b  = 0.1', L('proies mangées, par rencontre', 'prey eaten, per encounter', 'presas comidas, por encuentro')],
      ['c  = 0.5', L('disparition des prédateurs sans proies', 'loss of predators without prey', 'desaparición de los depredadores sin presas')],
      ['d  = 0.02', L('naissances de prédateurs, par rencontre', 'births of predators, per encounter', 'nacimientos de depredadores, por encuentro')],
      ['x0 = 40', L('proies au départ', 'prey at the start', 'presas al inicio')],
      ['y0 = 9', L('prédateurs au départ', 'predators at the start', 'depredadores al inicio')],
    ]);
    B('ss', { mode: 'nl', in: '', out: 'x, y', nl: "x' = a*x - b*x*y\ny' = -c*y + d*x*y\nx(0) = x0\ny(0) = y0" }, 120, 80);
    T(330, 50, 310, ['Le modèle', 'The model', 'El modelo'], [
      'Les proies $x$ se multiplient, les prédateurs $y$ les mangent :\n$$ \\dot{x} = a\\,x - b\\,x\\,y \\qquad \\dot{y} = -c\\,y + d\\,x\\,y $$\nDans le *plan de phase*, la trajectoire est une courbe fermée : les deux populations oscillent, décalées, autour de l\'équilibre $x^* = c/d$, $y^* = a/b$.',
      'The prey $x$ multiply, the predators $y$ eat them:\n$$ \\dot{x} = a\\,x - b\\,x\\,y \\qquad \\dot{y} = -c\\,y + d\\,x\\,y $$\nIn the *phase plane* the trajectory is a closed curve: the two populations oscillate, one behind the other, around the equilibrium $x^* = c/d$, $y^* = a/b$.',
      'Las presas $x$ se multiplican, los depredadores $y$ se las comen:\n$$ \\dot{x} = a\\,x - b\\,x\\,y \\qquad \\dot{y} = -c\\,y + d\\,x\\,y $$\nEn el *plano de fase* la trayectoria es una curva cerrada: las dos poblaciones oscilan, desfasadas, alrededor del equilibrio $x^* = c/d$, $y^* = a/b$.',
    ]);
    T(170, 180, 280, TRY, [
      'Partir de l\'équilibre (`x0 = 25`, `y0 = 10`) — plus rien ne bouge.',
      'Start from the equilibrium (`x0 = 25`, `y0 = 10`) — nothing moves any more.',
      'Partir del equilibrio (`x0 = 25`, `y0 = 10`) — ya nada se mueve.',
    ], { open: false });
    m.plots[0].sigs = ['b1:0', 'b1:1'];
    m.sim.tEnd = '40';
    m.ui.plotTab = 'phase';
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
    { id: 'cafe', build: cafe, title: () => L('Le café qui refroidit', 'Coffee cooling down', 'El café que se enfría'), desc: () => L('Un premier ordre thermique : plus la tasse échange avec la pièce, plus vite le café la rejoint. Trois tasses comparées.', 'A first-order thermal system: the more the cup exchanges with the room, the sooner the coffee reaches its temperature. Three cups compared.', 'Un primer orden térmico: cuanto más intercambia la taza con el ambiente, antes llega el café a su temperatura. Tres tazas comparadas.') },
    { id: 'maison', build: maison, title: () => L('Maison : l\'air et les murs', 'House: the air and the walls', 'Casa: el aire y las paredes'), desc: () => L('Deux températures couplées sur quatre jours. Quand on coupe le chauffage, l\'air chute vite, puis suit la lente descente des murs.', 'Two coupled temperatures over four days. When the heating is switched off, the air drops fast, then follows the slow fall of the walls.', 'Dos temperaturas acopladas en cuatro días. Al cortar la calefacción, el aire cae rápido y después sigue el lento descenso de las paredes.') },
    { id: 'reservoir', build: reservoir, title: () => L('Réservoir qui se vide', 'Tank emptying', 'Tanque que se vacía'), desc: () => L('Le débit de sortie dépend de la racine de la hauteur : non linéaire. Le réservoir se vide en un temps fini, puis un robinet s\'ouvre et un nouvel équilibre s\'établit.', 'The outflow depends on the square root of the level: non-linear. The tank empties in a finite time, then a tap opens and a new balance sets in.', 'El caudal de salida depende de la raíz de la altura: no lineal. El tanque se vacía en un tiempo finito; después se abre una canilla y aparece un nuevo equilibrio.') },
    { id: 'communicants', build: communicants, title: () => L('Vases communicants', 'Communicating vessels', 'Vasos comunicantes'), desc: () => L('Deux réservoirs reliés par un tuyau fin : les niveaux se rejoignent, et le volume total reste le même.', 'Two tanks joined by a thin pipe: the levels meet, and the total volume stays the same.', 'Dos tanques unidos por un tubo fino: los niveles se igualan y el volumen total no cambia.') },
    { id: 'niveau', build: niveau, title: () => L('Régulation de niveau', 'Level control', 'Control de nivel'), desc: () => L('Une pompe limitée remplit un réservoir percé. Elle travaille d\'abord à fond, puis le niveau s\'arrête un peu sous la consigne.', 'A pump with a limited flow fills a tank with a hole. It first runs flat out, then the level stops a little below the set point.', 'Una bomba de caudal limitado llena un tanque con un orificio. Primero trabaja al máximo; después el nivel queda un poco por debajo de la consigna.') },
    { id: 'passebas', build: passeBas, title: () => L('Filtre passe-bas', 'Low-pass filter', 'Filtro pasabajos'), desc: () => L('Un signal lent avec un parasite à 50 Hz : le filtre du premier ordre garde l\'un et réduit l\'autre dix fois.', 'A slow signal with a 50 Hz disturbance: the first-order filter keeps the one and reduces the other tenfold.', 'Una señal lenta con una perturbación de 50 Hz: el filtro de primer orden conserva una y reduce la otra diez veces.') },
    { id: 'passebas2', build: passeBas2, title: () => L('Filtre du second ordre : le facteur Q', 'Second-order filter: the Q factor', 'Filtro de segundo orden: el factor Q'), desc: () => L('La réponse à un échelon pour quatre valeurs de Q : de la montée lente à l\'oscillation qui dure.', 'The step response for four values of Q: from the slow rise to the ringing that lasts.', 'La respuesta al escalón para cuatro valores de Q: de la subida lenta a la oscilación que dura.') },
    { id: 'passebande', build: passeBande, title: () => L('Filtre passe-bande et harmoniques', 'Band-pass filter and harmonics', 'Filtro pasabanda y armónicos'), desc: () => L('Un créneau contient des sinusoïdes : un filtre accordé en sort une. À 10 Hz le fondamental, à 30 Hz l\'harmonique 3.', 'A square wave contains sine waves: a tuned filter gets one out. At 10 Hz the fundamental, at 30 Hz the 3rd harmonic.', 'Una onda cuadrada contiene senoidales: un filtro sintonizado saca una. A 10 Hz la fundamental, a 30 Hz el armónico 3.') },
    { id: 'pi', build: pi, title: () => L('Correcteur PI', 'PI controller', 'Controlador PI'), desc: () => L('Avec P seul il reste une erreur ; l\'action intégrale l\'annule, aussi après une perturbation. Trop forte, elle fait osciller.', 'With P alone an error is left; the integral action removes it, after a disturbance too. Too strong, it makes the loop oscillate.', 'Con P solo queda un error; la acción integral lo anula, también después de una perturbación. Demasiado fuerte, hace oscilar.') },
    { id: 'proies', build: proies, title: () => L('Proies et prédateurs', 'Prey and predators', 'Presas y depredadores'), desc: () => L('Deux populations qui dépendent l\'une de l\'autre : dans le plan de phase, la trajectoire se referme.', 'Two populations that depend on each other: in the phase plane, the path closes on itself.', 'Dos poblaciones que dependen una de la otra: en el plano de fase, la trayectoria se cierra.') },
  ];
  /* The examples by topic, in the order of the window (its texts: ext_<id> in js/i18n.js). An example belongs to one
     topic; tests/examples.test.js checks that none is left out. */
  const TOPICS = [
    { id: 'meca', icon: '⚙️', keys: ['msd', 'ressort', 'pendule', 'frottement', 'deuxblocs', 'deuxmasses'] },
    { id: 'elec', icon: '⚡', keys: ['rc', 'diode', 'contrereaction', 'moteur'] },
    { id: 'therm', icon: '🌡️', keys: ['cafe', 'maison', 'thermostat'] },
    { id: 'fluid', icon: '💧', keys: ['communicants', 'reservoir', 'niveau'] },
    { id: 'filt', icon: '〰️', keys: ['passebas', 'passebas2', 'passebande', 'bruit'] },
    { id: 'regul', icon: '🎯', keys: ['pi', 'tempsmort', 'echantillonne'] },
    { id: 'eq', icon: '📐', keys: ['ss', 'transfert', 'recurrence', 'proies'] },
  ];
  BQ.examples = { list: () => LIST, topics: TOPICS };
  if (typeof module !== 'undefined' && module.exports) module.exports = BQ;
})(typeof window !== 'undefined' ? window : globalThis);
