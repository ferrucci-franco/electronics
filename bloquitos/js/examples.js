/* Ready-made diagrams (Exemples). Each one is built in the language of the interface (comments of the
 * parameters, name). The first one is what a new visitor sees. */
(function (root) {
  'use strict';
  const BQ = root.BQ = root.BQ || {};
  if (typeof require !== 'undefined' && !(BQ.library && BQ.library.std)) { if (!BQ.sub) require('./sub.js'); require('../library/std.js'); }   // (in Node; the page loads them before)
  const L = (fr, en, es) => [fr, en, es][BQ.langIndex ? BQ.langIndex() : 0];
  function mk(name) {
    const m = { app: 'bloquitos', v: 1, name, nid: 1, blocks: [], wires: [], notes: [], params: '', plots: [{ id: 'p1', type: 'time', sigs: [] }], sim: { tEnd: '10', method: 'auto', h: '0.01', Ts: '0.1' }, ui: { style: 'temporel', names: true, values: true, si: true } };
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
    T(590, 60, 340, ['Le modèle', 'The model', 'El modelo'], [
      'La masse $m$, tirée par $F$, est retenue par le ressort $k$ et l\'amortisseur $c$ :\n$$ m\\,\\ddot{x} + c\\,\\dot{x} + k\\,x = F $$\nChaque intégrateur porte un **état** : la vitesse $v = \\dot{x}$, puis la position $x$. À la fin, $x_\\infty = F/k$.',
      'The mass $m$, pulled by $F$, is held back by the spring $k$ and the damper $c$:\n$$ m\\,\\ddot{x} + c\\,\\dot{x} + k\\,x = F $$\nEach integrator holds one **state**: the speed $v = \\dot{x}$, then the position $x$. At the end, $x_\\infty = F/k$.',
      'La masa $m$, tirada por $F$, es retenida por el resorte $k$ y el amortiguador $c$:\n$$ m\\,\\ddot{x} + c\\,\\dot{x} + k\\,x = F $$\nCada integrador lleva un **estado**: la velocidad $v = \\dot{x}$ y luego la posición $x$. Al final, $x_\\infty = F/k$.',
    ]);
    T(590, 300, 300, TRY, [
      '- Changez `c` dans *Paramètres* : $\\xi = \\dfrac{c}{2\\sqrt{k\\,m}}$ dit si la réponse oscille. Ici $\\xi \\approx 0{,}22$.\n- Mettez `c = 0` : plus rien n\'arrête l\'oscillation.\n- Mettez `c = 18` : $\\xi \\approx 1$, la position arrive sans dépasser.',
      '- Change `c` in *Parameters*: $\\xi = \\dfrac{c}{2\\sqrt{k\\,m}}$ tells whether the response oscillates. Here $\\xi \\approx 0.22$.\n- Set `c = 0`: nothing stops the oscillation any more.\n- Set `c = 18`: $\\xi \\approx 1$, the position arrives without overshoot.',
      '- Cambie `c` en *Parámetros*: $\\xi = \\dfrac{c}{2\\sqrt{k\\,m}}$ dice si la respuesta oscila. Aquí $\\xi \\approx 0{,}22$.\n- Ponga `c = 0`: ya nada detiene la oscilación.\n- Ponga `c = 18`: $\\xi \\approx 1$, la posición llega sin sobrepasar.',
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
    T(460, 60, 300, ['Le modèle', 'The model', 'El modelo'], [
      'Le condensateur se charge à travers $R$ :\n$$ \\tau\\,\\frac{du_C}{dt} + u_C = u_e, \\qquad \\tau = R\\,C $$\nAprès chaque front, $u_C$ parcourt **63 %** du chemin en un temps $\\tau$, et 95 % en $3\\tau$.',
      'The capacitor charges through $R$:\n$$ \\tau\\,\\frac{du_C}{dt} + u_C = u_e, \\qquad \\tau = R\\,C $$\nAfter each edge, $u_C$ covers **63 %** of the way in a time $\\tau$, and 95 % in $3\\tau$.',
      'El condensador se carga a través de $R$:\n$$ \\tau\\,\\frac{du_C}{dt} + u_C = u_e, \\qquad \\tau = R\\,C $$\nDespués de cada flanco, $u_C$ recorre el **63 %** del camino en un tiempo $\\tau$, y el 95 % en $3\\tau$.',
    ]);
    T(40, 180, 300, TRY, [
      '- Doublez `R` ou `C` dans *Paramètres* : la courbe met deux fois plus de temps.\n- Mettez `C = 470` : $\\tau = 4{,}7\\ \\text{s}$, le condensateur n\'a plus le temps de se charger avant le front suivant.',
      '- Double `R` or `C` in *Parameters*: the curve takes twice as long.\n- Set `C = 470`: $\\tau = 4.7\\ \\text{s}$, the capacitor no longer has time to charge before the next edge.',
      '- Duplique `R` o `C` en *Parámetros*: la curva tarda el doble.\n- Ponga `C = 470`: $\\tau = 4{,}7\\ \\text{s}$, el capacitor ya no tiene tiempo de cargarse antes del flanco siguiente.',
    ], { open: false });
    m.plots[0].sigs = [u.id + ':0', i.id + ':0'];
    m.sim.tEnd = '10';
    return done();
  }
  function ss2() {
    const { m, B, W, T, done } = mk(L('Équations d\'état : deux écritures', 'State equations: two ways', 'Ecuaciones de estado: dos escrituras'));
    m.params = al([
      ['% ' + L('Le même système que « Masse – ressort – amortisseur »', 'The same system as “Mass – spring – damper”', 'El mismo sistema que «Masa – resorte – amortiguador»')],
      ['F0 = 10 [N]', L('force appliquée', 'applied force', 'fuerza aplicada')],
      ['m  = 2 [kg]', L('masse', 'mass', 'masa')],
      ['c  = 4 [N·s/m]', L('amortissement', 'damping', 'amortiguamiento')],
      ['k  = 40 [N/m]', L('raideur', 'stiffness', 'rigidez')],
    ]);
    const u = B('src', { kind: 'echelon', t0: '1', before: '0', after: 'F0' }, 40, 150, { name: 'F', unit: 'N' });
    const a = B('ss', { mode: 'nl', in: 'F', out: 'x, v', nl: "x' = v\nv' = (F - c*v - k*x)/m\nx(0) = 0 [m]\nv(0) = 0 [m/s]" }, 200, 60);
    const b = B('ss', { mode: 'lin', lin: 'A  = [0, 1; -k/m, -c/m]\nB  = [0; 1/m]\nC  = [1, 0]\nD  = 0\nx0 = [0; 0]' }, 200, 230);
    W(u, a, 0); W(u, b, 0);
    m.plots[0].sigs = [a.id + ':0', b.id + ':0'];
    m.sim.tEnd = '6';
    T(380, 60, 300, ['Deux écritures', 'Two ways of writing', 'Dos escrituras'], [
      'Les deux blocs décrivent le **même** système, celui du premier exemple.\n- En haut, ses équations :\n$$ \\dot{x} = v \\qquad \\dot{v} = \\frac{F - c\\,v - k\\,x}{m} $$\n- En bas, ses matrices :\n$$ \\dot{X} = A\\,X + B\\,u \\qquad y = C\\,X $$\nLes deux courbes se superposent.',
      'Both blocks describe the **same** system, that of the first example.\n- At the top, its equations:\n$$ \\dot{x} = v \\qquad \\dot{v} = \\frac{F - c\\,v - k\\,x}{m} $$\n- At the bottom, its matrices:\n$$ \\dot{X} = A\\,X + B\\,u \\qquad y = C\\,X $$\nThe two curves lie on top of each other.',
      'Los dos bloques describen el **mismo** sistema, el del primer ejemplo.\n- Arriba, sus ecuaciones:\n$$ \\dot{x} = v \\qquad \\dot{v} = \\frac{F - c\\,v - k\\,x}{m} $$\n- Abajo, sus matrices:\n$$ \\dot{X} = A\\,X + B\\,u \\qquad y = C\\,X $$\nLas dos curvas se superponen.',
    ]);
    T(710, 60, 300, TRY, [
      '- Sélectionnez chaque bloc : le premier contient les équations, le second $A$, $B$, $C$, $D$.\n- Changez `c` dans *Paramètres* : les deux courbes bougent ensemble.\n- Dans le premier bloc, remplacez `k*x` par `k*x^3` : un ressort non linéaire, que des matrices ne savent pas écrire.',
      '- Select each block: the first holds the equations, the second $A$, $B$, $C$, $D$.\n- Change `c` in *Parameters*: both curves move together.\n- In the first block, replace `k*x` with `k*x^3`: a non-linear spring, which matrices cannot write.',
      '- Seleccione cada bloque: el primero contiene las ecuaciones, el segundo $A$, $B$, $C$, $D$.\n- Cambie `c` en *Parámetros*: las dos curvas se mueven juntas.\n- En el primer bloque, reemplace `k*x` por `k*x^3`: un resorte no lineal, que las matrices no saben escribir.',
    ], { open: false });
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
    T(300, 80, 300, ['Le modèle', 'The model', 'El modelo'], [
      'Sans l\'approximation des petits angles :\n$$ \\ddot{\\theta} = -\\frac{g}{L}\\,\\sin\\theta - \\frac{b}{m\\,L^2}\\,\\dot{\\theta} $$\nLe *plan de phase* trace $\\omega = \\dot{\\theta}$ en fonction de $\\theta$ : une spirale vers le repos.',
      'Without the small-angle approximation:\n$$ \\ddot{\\theta} = -\\frac{g}{L}\\,\\sin\\theta - \\frac{b}{m\\,L^2}\\,\\dot{\\theta} $$\nThe *phase plane* draws $\\omega = \\dot{\\theta}$ against $\\theta$: a spiral towards rest.',
      'Sin la aproximación de ángulos pequeños:\n$$ \\ddot{\\theta} = -\\frac{g}{L}\\,\\sin\\theta - \\frac{b}{m\\,L^2}\\,\\dot{\\theta} $$\nEl *plano de fase* traza $\\omega = \\dot{\\theta}$ en función de $\\theta$: una espiral hacia el reposo.',
    ]);
    T(630, 80, 300, TRY, [
      '- Le balayage de `θ0` compare cinq angles de départ : plus l\'angle est grand, plus la période s\'éloigne de $T_0 = 2\\pi\\sqrt{L/g}$.\n- Mettez `b = 0` : dans le plan de phase, la spirale devient une courbe fermée.',
      '- The sweep of `θ0` compares five starting angles: the larger the angle, the further the period moves from $T_0 = 2\\pi\\sqrt{L/g}$.\n- Set `b = 0`: in the phase plane, the spiral becomes a closed curve.',
      '- El barrido de `θ0` compara cinco ángulos iniciales: cuanto mayor es el ángulo, más se aleja el período de $T_0 = 2\\pi\\sqrt{L/g}$.\n- Ponga `b = 0`: en el plano de fase, la espiral se vuelve una curva cerrada.',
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
    T(830, 60, 340, ['Le modèle', 'The model', 'El modelo'], [
      'Le chauffage est **tout ou rien** : il s\'allume quand $T < T_c - \\Delta$ et s\'éteint quand $T > T_c + \\Delta$.\n$$ C\\,\\frac{dT}{dt} = P\\,u - \\frac{T - T_a}{R}, \\qquad u \\in \\{0,\\,1\\} $$\nLa température n\'atteint jamais un régime constant : elle oscille autour de $T_c$ (*cycle limite*).',
      'The heating is **on-off**: it turns on when $T < T_c - \\Delta$ and off when $T > T_c + \\Delta$.\n$$ C\\,\\frac{dT}{dt} = P\\,u - \\frac{T - T_a}{R}, \\qquad u \\in \\{0,\\,1\\} $$\nThe temperature never settles: it oscillates around $T_c$ (a *limit cycle*).',
      'La calefacción es **todo o nada**: se enciende cuando $T < T_c - \\Delta$ y se apaga cuando $T > T_c + \\Delta$.\n$$ C\\,\\frac{dT}{dt} = P\\,u - \\frac{T - T_a}{R}, \\qquad u \\in \\{0,\\,1\\} $$\nLa temperatura nunca llega a un régimen constante: oscila alrededor de $T_c$ (*ciclo límite*).',
    ]);
    T(40, 310, 300, TRY, [
      '- Réduisez `Δ` : l\'oscillation est plus petite, mais le relais commute plus souvent.\n- Augmentez `C` : les cycles sont plus lents.\n- Mettez `P = 400` : le chauffage ne peut pas dépasser $T_a + P\\,R = 52\\ \\text{°C}$ ; il reste allumé sans atteindre la consigne.',
      '- Reduce `Δ`: the oscillation is smaller, but the relay switches more often.\n- Increase `C`: the cycles are slower.\n- Set `P = 400`: the heating cannot get past $T_a + P\\,R = 52\\ \\text{°C}$; it stays on without reaching the set point.',
      '- Reduzca `Δ`: la oscilación es menor, pero el relé conmuta más seguido.\n- Aumente `C`: los ciclos son más lentos.\n- Ponga `P = 400`: la calefacción no puede pasar de $T_a + P\\,R = 52\\ \\text{°C}$; queda encendida sin alcanzar la consigna.',
    ], { open: false });
    m.plots[0].sigs = [it.id + ':0', r.id + ':0'];
    m.sim.tEnd = '400';
    return done();
  }
  function frottement() {
    const { m, B, W, T, done } = mk(L('Frottement sec : adhérence et glissement', 'Dry friction: stick and slip', 'Rozamiento seco: adherencia y deslizamiento'));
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
    T(570, 60, 300, ['Adhérence et glissement', 'Stick and slip', 'Adherencia y deslizamiento'], [
      'Un solide de masse $m$ est poussé par $F_m = F_0\\,\\sin(2\\pi f\\,t)$ sur un sol qui frotte.\n- **À l\'arrêt**, le frottement équilibre la poussée tant que $|F_m| \\le F_s$ : rien ne bouge.\n- **En glissement**, il vaut $F_c$ et s\'oppose à la vitesse :\n$$ m\\,\\dot{v} = F_m - F_c\\,\\operatorname{sign}(v) $$\nComme $F_c < F_s$, le solide part d\'un coup.',
      'A body of mass $m$ is pushed by $F_m = F_0\\,\\sin(2\\pi f\\,t)$ on a floor with friction.\n- **At rest**, friction balances the push as long as $|F_m| \\le F_s$: nothing moves.\n- **Sliding**, it equals $F_c$ and opposes the speed:\n$$ m\\,\\dot{v} = F_m - F_c\\,\\operatorname{sign}(v) $$\nAs $F_c < F_s$, the body starts with a jerk.',
      'Un sólido de masa $m$ es empujado por $F_m = F_0\\,\\sin(2\\pi f\\,t)$ sobre un suelo con rozamiento.\n- **En reposo**, el rozamiento equilibra el empuje mientras $|F_m| \\le F_s$: nada se mueve.\n- **Deslizando**, vale $F_c$ y se opone a la velocidad:\n$$ m\\,\\dot{v} = F_m - F_c\\,\\operatorname{sign}(v) $$\nComo $F_c < F_s$, el sólido arranca de golpe.',
    ]);
    T(900, 60, 300, TRY, [
      '- Mettez `F0 = 1.5` : la poussée ne dépasse jamais $F_s$, le solide ne démarre pas.\n- Mettez `Fc = 2`, égal à `Fs` : le départ se fait sans à-coup.\n- Regardez `Ff` : à l\'arrêt il suit `Fm`, en glissement il vaut $\\pm F_c$.',
      '- Set `F0 = 1.5`: the push never exceeds $F_s$, the body does not start.\n- Set `Fc = 2`, equal to `Fs`: it starts without a jerk.\n- Look at `Ff`: at rest it follows `Fm`, sliding it equals $\\pm F_c$.',
      '- Ponga `F0 = 1.5`: el empuje nunca supera $F_s$, el sólido no arranca.\n- Ponga `Fc = 2`, igual a `Fs`: el arranque se hace sin sacudida.\n- Mire `Ff`: en reposo sigue a `Fm`, deslizando vale $\\pm F_c$.',
    ], { open: false });
    return done();
  }
  function ressort() {
    const { m, B, W, T, done } = mk(L('Ressort à butée', 'Hardening spring', 'Resorte con tope'));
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
    T(580, 60, 300, ['Un ressort qui durcit', 'A hardening spring', 'Un resorte que se endurece'], [
      'Le ressort n\'est plus linéaire : sa force grandit de plus en plus vite et devient infinie en $x_{max}$.\n$$ F_r = k\\,\\frac{2\\,x_{max}}{\\pi}\\,\\tan\\frac{\\pi\\,x}{2\\,x_{max}} $$\nPrès de $x = 0$ il se comporte comme $k\\,x$. Le balayage de `F` le montre : doubler la force ne double plus l\'allongement, qui reste sous $x_{max}$.',
      'The spring is no longer linear: its force grows faster and faster and becomes infinite at $x_{max}$.\n$$ F_r = k\\,\\frac{2\\,x_{max}}{\\pi}\\,\\tan\\frac{\\pi\\,x}{2\\,x_{max}} $$\nNear $x = 0$ it behaves like $k\\,x$. The sweep of `F` shows it: doubling the force no longer doubles the extension, which stays below $x_{max}$.',
      'El resorte ya no es lineal: su fuerza crece cada vez más rápido y se hace infinita en $x_{max}$.\n$$ F_r = k\\,\\frac{2\\,x_{max}}{\\pi}\\,\\tan\\frac{\\pi\\,x}{2\\,x_{max}} $$\nCerca de $x = 0$ se comporta como $k\\,x$. El barrido de `F` lo muestra: duplicar la fuerza ya no duplica el alargamiento, que queda por debajo de $x_{max}$.',
    ]);
    T(910, 60, 300, TRY, [
      '- Comparez avec `xlin` $= F/k$, l\'allongement d\'un ressort linéaire : pour `F = 40` il vaudrait 1 m.\n- Changez `xmax`.\n- Dans les tracés, l\'onglet *Plan de phase* dessine une grandeur en fonction d\'une autre : `Fr` en fonction de `x` est la caractéristique du ressort.',
      '- Compare with `xlin` $= F/k$, the extension of a linear spring: for `F = 40` it would be 1 m.\n- Change `xmax`.\n- In the plots, the *Phase plane* tab draws one quantity against another: `Fr` against `x` is the characteristic of the spring.',
      '- Compare con `xlin` $= F/k$, el alargamiento de un resorte lineal: para `F = 40` valdría 1 m.\n- Cambie `xmax`.\n- En las gráficas, la pestaña *Plano de fase* dibuja una magnitud en función de otra: `Fr` en función de `x` es la característica del resorte.',
    ], { open: false });
    return done();
  }
  function deuxBlocs() {
    const { m, B, W, T, done } = mk(L('Deux masses, trois ressorts', 'Two masses, three springs', 'Dos masas, tres resortes'));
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
    T(660, 20, 300, ['Deux masses, trois ressorts', 'Two masses, three springs', 'Dos masas, tres resortes'], [
      'Chaque masse a sa chaîne « somme, $1/m$, deux intégrateurs ». Le ressort du milieu les relie par $F_c = k_2\\,(x_1 - x_2)$ : il retient la masse 1 et pousse la masse 2.\n$$ m_1\\,\\ddot{x}_1 = F - c_1\\,\\dot{x}_1 - k_1\\,x_1 - F_c $$\n$$ m_2\\,\\ddot{x}_2 = F_c - c_2\\,\\dot{x}_2 - k_3\\,x_2 $$',
      'Each mass has its own chain “sum, $1/m$, two integrators”. The middle spring links them through $F_c = k_2\\,(x_1 - x_2)$: it holds mass 1 back and pushes mass 2.\n$$ m_1\\,\\ddot{x}_1 = F - c_1\\,\\dot{x}_1 - k_1\\,x_1 - F_c $$\n$$ m_2\\,\\ddot{x}_2 = F_c - c_2\\,\\dot{x}_2 - k_3\\,x_2 $$',
      'Cada masa tiene su cadena «suma, $1/m$, dos integradores». El resorte del medio las une con $F_c = k_2\\,(x_1 - x_2)$: retiene la masa 1 y empuja la masa 2.\n$$ m_1\\,\\ddot{x}_1 = F - c_1\\,\\dot{x}_1 - k_1\\,x_1 - F_c $$\n$$ m_2\\,\\ddot{x}_2 = F_c - c_2\\,\\dot{x}_2 - k_3\\,x_2 $$',
    ]);
    T(660, 290, 300, TRY, [
      '- Mettez `c1 = 0` et `c2 = 0` : l\'oscillation ne s\'arrête plus, et l\'énergie passe d\'une masse à l\'autre.\n- Mettez `k2 = 0` : la masse 2 ne bouge plus.\n- À la fin, $x_1 \\approx 0{,}21\\ \\text{m}$ et $x_2 \\approx 0{,}04\\ \\text{m}$ : l\'équilibre des trois ressorts.',
      '- Set `c1 = 0` and `c2 = 0`: the oscillation no longer stops, and the energy goes from one mass to the other.\n- Set `k2 = 0`: mass 2 no longer moves.\n- At the end, $x_1 \\approx 0.21\\ \\text{m}$ and $x_2 \\approx 0.04\\ \\text{m}$: the equilibrium of the three springs.',
      '- Ponga `c1 = 0` y `c2 = 0`: la oscilación ya no se detiene, y la energía pasa de una masa a la otra.\n- Ponga `k2 = 0`: la masa 2 ya no se mueve.\n- Al final, $x_1 \\approx 0{,}21\\ \\text{m}$ y $x_2 \\approx 0{,}04\\ \\text{m}$: el equilibrio de los tres resortes.',
    ], { open: false });
    return done();
  }
  function deuxMasses() {
    const { m, B, T, done } = mk(L('Deux masses couplées', 'Two coupled masses', 'Dos masas acopladas'));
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
    T(300, 80, 420, ['Battements', 'Beats', 'Batidos'], [
      'Deux masses identiques, reliées aux murs par $k$ et entre elles par un ressort faible $k_c$. Le système a deux **modes propres** :\n- en phase, $\\omega_1 = \\sqrt{k/m}$ ;\n- en opposition, $\\omega_2 = \\sqrt{(k + 2\\,k_c)/m}$.\n\nOn lâche la masse 1 seule : les deux modes se superposent, et l\'énergie passe d\'une masse à l\'autre en $\\pi/(\\omega_2 - \\omega_1) \\approx 5{,}2\\ \\text{s}$.',
      'Two identical masses, tied to the walls by $k$ and to each other by a weak spring $k_c$. The system has two **normal modes**:\n- in phase, $\\omega_1 = \\sqrt{k/m}$;\n- out of phase, $\\omega_2 = \\sqrt{(k + 2\\,k_c)/m}$.\n\nMass 1 alone is released: the two modes add up, and the energy goes from one mass to the other in $\\pi/(\\omega_2 - \\omega_1) \\approx 5.2\\ \\text{s}$.',
      'Dos masas idénticas, unidas a las paredes por $k$ y entre sí por un resorte débil $k_c$. El sistema tiene dos **modos propios**:\n- en fase, $\\omega_1 = \\sqrt{k/m}$;\n- en oposición, $\\omega_2 = \\sqrt{(k + 2\\,k_c)/m}$.\n\nSe suelta solo la masa 1: los dos modos se superponen, y la energía pasa de una masa a la otra en $\\pi/(\\omega_2 - \\omega_1) \\approx 5{,}2\\ \\text{s}$.',
    ]);
    T(750, 80, 300, TRY, [
      '- Dans le bloc, mettez `x2(0) = 0.1` : le mode en phase seul, plus de battement.\n- Mettez `x2(0) = -0.1` : le mode en opposition seul.\n- Augmentez `kc` : les battements sont plus rapides.',
      '- In the block, set `x2(0) = 0.1`: the in-phase mode alone, no more beats.\n- Set `x2(0) = -0.1`: the out-of-phase mode alone.\n- Increase `kc`: the beats are faster.',
      '- En el bloque, ponga `x2(0) = 0.1`: solo el modo en fase, ya no hay batidos.\n- Ponga `x2(0) = -0.1`: solo el modo en oposición.\n- Aumente `kc`: los batidos son más rápidos.',
    ], { open: false });
    return done();
  }
  function transfert() {
    const { m, B, W, T, done } = mk(L('Fonction de transfert', 'Transfer function', 'Función de transferencia'));
    m.params = al([
      ['% ' + L('Le masse – ressort – amortisseur, en un seul bloc', 'The mass – spring – damper, in one block', 'El masa – resorte – amortiguador, en un solo bloque')],
      ['F = 10 [N]', L('force appliquée', 'applied force', 'fuerza aplicada')],
      ['m = 2 [kg]', L('masse', 'mass', 'masa')],
      ['c = 4 [N·s/m]', L('amortissement', 'damping', 'amortiguamiento')],
      ['k = 40 [N/m]', L('raideur', 'stiffness', 'rigidez')],
    ]);
    const u = B('src', { kind: 'echelon', t0: '0.5', before: '0', after: 'F' }, 40, 80, { name: 'F', unit: 'N' });
    const h = B('tf', { num: '1', den: 'm, c, k' }, 180, 70, { name: 'x', unit: 'm' });
    const d = B('deriv', { mode: 'exact' }, 420, 80, { name: 'v', unit: 'm/s' });
    W(u, h); W(h, d);
    m.plots[0].sigs = [h.id + ':0', d.id + ':0'];
    m.sim.tEnd = '6';
    T(530, 50, 300, ['Fonction de transfert', 'Transfer function', 'Función de transferencia'], [
      'Tout le schéma du premier exemple tient dans un bloc :\n$$ H(s) = \\frac{X(s)}{F(s)} = \\frac{1}{m\\,s^2 + c\\,s + k} $$\nLe bloc suivant dérive $x$ pour donner la vitesse $v = \\dot{x}$. On n\'a plus accès aux états intérieurs, mais le schéma se lit d\'un coup d\'œil.',
      'The whole diagram of the first example fits in one block:\n$$ H(s) = \\frac{X(s)}{F(s)} = \\frac{1}{m\\,s^2 + c\\,s + k} $$\nThe next block differentiates $x$ to give the speed $v = \\dot{x}$. The inner states are no longer at hand, but the diagram reads at a glance.',
      'Todo el esquema del primer ejemplo cabe en un bloque:\n$$ H(s) = \\frac{X(s)}{F(s)} = \\frac{1}{m\\,s^2 + c\\,s + k} $$\nEl bloque siguiente deriva $x$ para dar la velocidad $v = \\dot{x}$. Ya no se accede a los estados internos, pero el esquema se lee de un vistazo.',
    ]);
    T(40, 170, 300, TRY, [
      '- Sélectionnez le bloc : son dénominateur s\'écrit par ses coefficients, `m, c, k`.\n- Mettez `c = 0` : deux pôles imaginaires, l\'oscillation ne s\'amortit plus.\n- Comparez avec l\'exemple *Masse – ressort – amortisseur* : les mêmes courbes.',
      '- Select the block: its denominator is written by its coefficients, `m, c, k`.\n- Set `c = 0`: two imaginary poles, the oscillation is no longer damped.\n- Compare with the example *Mass – spring – damper*: the same curves.',
      '- Seleccione el bloque: su denominador se escribe con sus coeficientes, `m, c, k`.\n- Ponga `c = 0`: dos polos imaginarios, la oscilación ya no se amortigua.\n- Compare con el ejemplo *Masa – resorte – amortiguador*: las mismas curvas.',
    ], { open: false });
    return done();
  }
  function echantillonne() {
    const { m, B, W, T, done } = mk(L('Correcteur échantillonné', 'Sampled controller', 'Corrector muestreado'));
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
    const h = B('tf', { num: 'K', den: 'τ, 1' }, 440, 70, { name: 'y' });
    W(r, s, 0); W(s, g); W(g, z); W(z, h); W(h, s, 1);
    m.plots[0].sigs = [r.id + ':0', h.id + ':0', z.id + ':0'];
    m.sim.tEnd = '12'; m.sim.Ts = '0.5';
    T(570, 50, 340, ['Commande échantillonnée', 'Sampled control', 'Control muestreado'], [
      'Le calculateur ne lit la sortie et ne change la commande $u$ que toutes les $T_s$ secondes ; entre deux instants, le **bloqueur** la maintient : $u$ est un escalier.\n\nEn continu, cette boucle serait toujours stable. Échantillonnée, elle ne l\'est que si\n$$ K_p\\,K < \\frac{1 + a}{1 - a} \\qquad a = e^{-T_s/\\tau} $$\nsoit $K_p < 8$ environ avec $T_s = 0{,}5\\ \\text{s}$.',
      'The computer reads the output and changes the command $u$ only every $T_s$ seconds; in between, the **hold** keeps it: $u$ is a staircase.\n\nIn continuous time this loop would always be stable. Sampled, it is only if\n$$ K_p\\,K < \\frac{1 + a}{1 - a} \\qquad a = e^{-T_s/\\tau} $$\nthat is $K_p < 8$ or so with $T_s = 0.5\\ \\text{s}$.',
      'El computador solo lee la salida y cambia el mando $u$ cada $T_s$ segundos; entre dos instantes, el **retenedor** lo mantiene: $u$ es una escalera.\n\nEn tiempo continuo este lazo sería siempre estable. Muestreado, solo lo es si\n$$ K_p\\,K < \\frac{1 + a}{1 - a} \\qquad a = e^{-T_s/\\tau} $$\nes decir $K_p < 8$ aproximadamente con $T_s = 0{,}5\\ \\text{s}$.',
    ]);
    T(40, 200, 300, TRY, [
      '- Mettez `Kp = 8` : la sortie oscille d\'un échantillon à l\'autre presque sans s\'amortir ; `Kp = 9` : elle diverge.\n- Dans *Simulation*, réduisez la période `Ts` à 0.1 : le même gain redevient sage.\n- La sortie s\'arrête à $K_p K/(1 + K_p K) = 0{,}75$ : un gain seul laisse une erreur.',
      '- Set `Kp = 8`: the output swings from one sample to the next, hardly damped; `Kp = 9`: it diverges.\n- In *Simulation*, reduce the period `Ts` to 0.1: the same gain behaves again.\n- The output settles at $K_p K/(1 + K_p K) = 0.75$: a gain alone leaves an error.',
      '- Ponga `Kp = 8`: la salida oscila de una muestra a la otra casi sin amortiguarse; `Kp = 9`: diverge.\n- En *Simulación*, reduzca el período `Ts` a 0.1: la misma ganancia vuelve a portarse bien.\n- La salida se detiene en $K_p K/(1 + K_p K) = 0{,}75$: una ganancia sola deja un error.',
    ], { open: false });
    return done();
  }
  function tempsMort() {
    const { m, B, W, T, done } = mk(L('Régulation avec temps mort', 'Control with dead time', 'Regulación con tiempo muerto'));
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
    const h = B('tf', { num: '1', den: 'T, 1' }, 340, 70, { name: 'x' });
    const d = B('tdelay', { tau: 'τ', y0: '0' }, 500, 80, { name: 'y' });
    W(r, s, 0); W(s, g); W(g, h); W(h, d); W(d, s, 1);
    m.plots[0].sigs = [r.id + ':0', h.id + ':0', d.id + ':0'];
    m.sim.tEnd = '25';
    T(40, 190, 520, ['Le temps mort', 'Dead time', 'El tiempo muerto'], [
      'La mesure $y$ arrive avec un retard pur $\\tau$ : $y(t) = x(t - \\tau)$. Le correcteur réagit à une situation déjà passée, et corrige trop.\n\nLe retard ne change pas l\'amplitude mais ajoute un déphasage $-\\omega\\,\\tau$, qui grandit avec la fréquence : ici la boucle devient instable pour $K_p > 3{,}8$.',
      'The measurement $y$ arrives with a pure delay $\\tau$: $y(t) = x(t - \\tau)$. The controller reacts to a situation already past, and corrects too much.\n\nThe delay does not change the amplitude but adds a phase lag $-\\omega\\,\\tau$, which grows with frequency: here the loop becomes unstable for $K_p > 3.8$.',
      'La medición $y$ llega con un retardo puro $\\tau$: $y(t) = x(t - \\tau)$. El controlador reacciona a una situación ya pasada, y corrige de más.\n\nEl retardo no cambia la amplitud pero agrega un desfase $-\\omega\\,\\tau$, que crece con la frecuencia: aquí el lazo se vuelve inestable para $K_p > 3{,}8$.',
    ]);
    T(590, 190, 300, TRY, [
      '- Mettez `Kp = 3.8` : l\'oscillation s\'entretient ; `Kp = 4.5` : elle grandit.\n- Mettez `τ = 0.2` : on peut monter le gain bien plus haut ; `τ = 2` : même `Kp = 2` oscille longtemps.\n- La sortie s\'arrête à $K_p/(1 + K_p) \\approx 0{,}67$.',
      '- Set `Kp = 3.8`: the oscillation keeps going; `Kp = 4.5`: it grows.\n- Set `τ = 0.2`: the gain can go much higher; `τ = 2`: even `Kp = 2` oscillates for a long time.\n- The output settles at $K_p/(1 + K_p) \\approx 0.67$.',
      '- Ponga `Kp = 3.8`: la oscilación se mantiene; `Kp = 4.5`: crece.\n- Ponga `τ = 0.2`: se puede subir mucho más la ganancia; `τ = 2`: incluso `Kp = 2` oscila largo rato.\n- La salida se detiene en $K_p/(1 + K_p) \\approx 0{,}67$.',
    ], { open: false });
    return done();
  }
  function contreReaction() {
    const { m, B, W, T, done } = mk(L('Amplificateur à contre-réaction', 'Amplifier with feedback', 'Amplificador realimentado'));
    m.params = al([
      ['% ' + L('Un amplificateur et sa contre-réaction', 'An amplifier and its feedback', 'Un amplificador y su realimentación')],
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
    T(460, 60, 320, ['Contre-réaction', 'Negative feedback', 'Realimentación negativa'], [
      'L\'amplificateur a un gain $A$ énorme mais mal connu. On ramène à l\'entrée une part $\\beta$ de la sortie, $y = A\\,(u - \\beta\\,y)$, d\'où\n$$ y = \\frac{A}{1 + A\\,\\beta}\\,u \\approx \\frac{u}{\\beta} $$\nLe gain vaut $1/\\beta = 10$ et ne dépend presque plus de $A$. La boucle n\'a ni intégrateur ni retard : c\'est une **boucle algébrique**, résolue à chaque instant.',
      'The amplifier has a huge but poorly known gain $A$. A share $\\beta$ of the output is fed back to the input, $y = A\\,(u - \\beta\\,y)$, hence\n$$ y = \\frac{A}{1 + A\\,\\beta}\\,u \\approx \\frac{u}{\\beta} $$\nThe gain is $1/\\beta = 10$ and hardly depends on $A$ any more. The loop has no integrator and no delay: it is an **algebraic loop**, solved at every instant.',
      'El amplificador tiene una ganancia $A$ enorme pero mal conocida. Se devuelve a la entrada una parte $\\beta$ de la salida, $y = A\\,(u - \\beta\\,y)$, de donde\n$$ y = \\frac{A}{1 + A\\,\\beta}\\,u \\approx \\frac{u}{\\beta} $$\nLa ganancia vale $1/\\beta = 10$ y casi no depende de $A$. El lazo no tiene integrador ni retardo: es un **lazo algebraico**, resuelto en cada instante.',
    ]);
    T(40, 260, 300, TRY, [
      '- Mettez `A = 10` : le gain tombe à 5 ; `A = 100000` : il ne change plus.\n- Mettez `Um = 1.5` : la sortie voudrait atteindre 15 V et s\'écrête à $V_{sat} = 12\\ \\text{V}$.\n- Regardez `ε` : tant que la sortie ne sature pas, il reste minuscule.',
      '- Set `A = 10`: the gain drops to 5; `A = 100000`: it no longer changes.\n- Set `Um = 1.5`: the output would reach 15 V and is clipped at $V_{sat} = 12\\ \\text{V}$.\n- Look at `ε`: as long as the output does not saturate, it stays tiny.',
      '- Ponga `A = 10`: la ganancia cae a 5; `A = 100000`: ya no cambia.\n- Ponga `Um = 1.5`: la salida querría llegar a 15 V y se recorta en $V_{sat} = 12\\ \\text{V}$.\n- Mire `ε`: mientras la salida no satura, sigue siendo minúsculo.',
    ], { open: false });
    return done();
  }
  function diode() {
    const { m, B, W, T, done } = mk(L('Diode et résistance en série', 'Diode and series resistor', 'Diodo y resistencia en serie'));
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
    T(360, 60, 340, ['Diode et résistance', 'Diode and resistor', 'Diodo y resistencia'], [
      'Deux relations lient le courant $i$ et la tension $v_d$ de la diode :\n$$ v_e = v_d + R\\,i $$\n$$ i = I_s\\left(e^{v_d/V_t} - 1\\right) $$\nAucune ne donne $i$ directement : c\'est une **boucle algébrique** non linéaire, résolue par itérations à chaque instant. La résistance ne reçoit que les alternances positives, diminuées de 0,6 V environ.',
      'Two relations link the current $i$ and the voltage $v_d$ of the diode:\n$$ v_e = v_d + R\\,i $$\n$$ i = I_s\\left(e^{v_d/V_t} - 1\\right) $$\nNeither gives $i$ directly: it is a non-linear **algebraic loop**, solved by iterations at every instant. The resistor only gets the positive half-waves, less about 0.6 V.',
      'Dos relaciones vinculan la corriente $i$ y la tensión $v_d$ del diodo:\n$$ v_e = v_d + R\\,i $$\n$$ i = I_s\\left(e^{v_d/V_t} - 1\\right) $$\nNinguna da $i$ directamente: es un **lazo algebraico** no lineal, resuelto por iteraciones en cada instante. La resistencia solo recibe los semiciclos positivos, menos unos 0,6 V.',
    ]);
    T(730, 60, 300, TRY, [
      '- Mettez `Vm = 1` : le seuil de la diode mange une grande part du signal.\n- Mettez `Vm = 50` : il devient négligeable.\n- Regardez `vd` : dans le sens passant il ne dépasse guère 0,6 V ; en inverse, il suit $v_e$.',
      '- Set `Vm = 1`: the threshold of the diode eats a large share of the signal.\n- Set `Vm = 50`: it becomes negligible.\n- Look at `vd`: forward, it hardly exceeds 0.6 V; in reverse, it follows $v_e$.',
      '- Ponga `Vm = 1`: el umbral del diodo se come gran parte de la señal.\n- Ponga `Vm = 50`: se vuelve despreciable.\n- Mire `vd`: en directa apenas supera 0,6 V; en inversa, sigue a $v_e$.',
    ], { open: false });
    return done();
  }
  function moteur() {
    const { m, B, W, T, done } = mk(L('Moteur à courant continu', 'DC motor', 'Motor de corriente continua'));
    m.params = al([
      ['% ' + L('Moteur à courant continu : les données', 'DC motor: the data', 'Motor de corriente continua: los datos')],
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
    const e = B('tf', { num: '1', den: 'L, R' }, 240, 70, { name: 'i', unit: 'A' });
    const k = B('gain', { k: 'K' }, 400, 80, { name: 'Cm', unit: 'N·m' });
    const s2 = B('sum', { signs: '+-' }, 520, 80, { pos: [180, 90], unit: 'N·m' });
    const c = B('src', { kind: 'echelon', t0: '6', before: '0', after: 'Cr' }, 430, 0, { name: 'C', unit: 'N·m' });
    const g = B('tf', { num: '1', den: 'J, f' }, 600, 70, { name: 'Ω', unit: 'rad/s' });
    const fb = B('gain', { k: 'K' }, 400, 180, { flip: true, name: 'E', unit: 'V' });
    W(u, s, 0); W(s, e); W(e, k); W(k, s2, 0); W(c, s2, 1); W(s2, g); W(g, fb); W(fb, s, 1);
    m.plots[0].sigs = [g.id + ':0', e.id + ':0'];
    m.sim.tEnd = '10';
    T(750, -20, 300, ['Moteur à courant continu', 'DC motor', 'Motor de corriente continua'], [
      'Deux équations, couplées par la constante $K$ :\n$$ L\\,\\frac{di}{dt} = u - R\\,i - K\\,\\Omega $$\n$$ J\\,\\frac{d\\Omega}{dt} = K\\,i - f\\,\\Omega - C $$\nLe courant réagit en $L/R = 0{,}5\\ \\text{ms}$, la vitesse en 0,9 s environ : un système **raide**. À vide, $\\Omega \\approx 218\\ \\text{rad/s}$ ; le couple résistant la fait tomber à 173.',
      'Two equations, coupled by the constant $K$:\n$$ L\\,\\frac{di}{dt} = u - R\\,i - K\\,\\Omega $$\n$$ J\\,\\frac{d\\Omega}{dt} = K\\,i - f\\,\\Omega - C $$\nThe current reacts in $L/R = 0.5\\ \\text{ms}$, the speed in about 0.9 s: a **stiff** system. With no load, $\\Omega \\approx 218\\ \\text{rad/s}$; the load torque brings it down to 173.',
      'Dos ecuaciones, acopladas por la constante $K$:\n$$ L\\,\\frac{di}{dt} = u - R\\,i - K\\,\\Omega $$\n$$ J\\,\\frac{d\\Omega}{dt} = K\\,i - f\\,\\Omega - C $$\nLa corriente reacciona en $L/R = 0{,}5\\ \\text{ms}$, la velocidad en unos 0,9 s: un sistema **rígido**. En vacío, $\\Omega \\approx 218\\ \\text{rad/s}$; el par resistente la hace caer a 173.',
    ]);
    T(40, 270, 300, TRY, [
      '- Au démarrage, le courant monte presque à $U/R = 24\\ \\text{A}$, puis retombe : la f.é.m. $E = K\\,\\Omega$ s\'oppose à $u$.\n- Changez `Cr` : la vitesse perd $R/(R\\,f + K^2) \\approx 91\\ \\text{rad/s}$ par N·m.\n- Zoomez sur le démarrage du courant : il s\'établit en quelques millisecondes.',
      '- At start-up the current rises almost to $U/R = 24\\ \\text{A}$, then falls back: the back-EMF $E = K\\,\\Omega$ opposes $u$.\n- Change `Cr`: the speed loses $R/(R\\,f + K^2) \\approx 91\\ \\text{rad/s}$ per N·m.\n- Zoom in on the start of the current: it settles in a few milliseconds.',
      '- En el arranque, la corriente sube casi hasta $U/R = 24\\ \\text{A}$ y luego baja: la f.e.m. $E = K\\,\\Omega$ se opone a $u$.\n- Cambie `Cr`: la velocidad pierde $R/(R\\,f + K^2) \\approx 91\\ \\text{rad/s}$ por N·m.\n- Haga zoom en el arranque de la corriente: se establece en unos milisegundos.',
    ], { open: false });
    return done();
  }
  function recurrence() {
    const { m, B, W, T, done } = mk(L('Suite récurrente', 'Recurrence', 'Sucesión recurrente'));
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
    T(470, 60, 300, ['Suite récurrente', 'Recurrence', 'Sucesión recurrente'], [
      'Un schéma purement **discret** : le bloc retard $z^{-1}$ garde la valeur d\'un échantillon pour le suivant.\n$$ y[k+1] = a\\,y[k] + (1 - a)\\,u[k] $$\nAvec $u = 1$ : $y[k] = 1 - a^k$. C\'est un filtre passe-bas numérique, et $a$ est sa mémoire.',
      'A purely **discrete** diagram: the delay block $z^{-1}$ keeps the value of one sample for the next.\n$$ y[k+1] = a\\,y[k] + (1 - a)\\,u[k] $$\nWith $u = 1$: $y[k] = 1 - a^k$. It is a digital low-pass filter, and $a$ is its memory.',
      'Un esquema puramente **discreto**: el bloque retardo $z^{-1}$ guarda el valor de una muestra para la siguiente.\n$$ y[k+1] = a\\,y[k] + (1 - a)\\,u[k] $$\nCon $u = 1$: $y[k] = 1 - a^k$. Es un filtro pasabajos digital, y $a$ es su memoria.',
    ]);
    T(800, 60, 300, TRY, [
      '- Mettez `a = 0.5` : plus rapide ; `a = 0.95` : plus lent.\n- Mettez `a = -0.8` : la suite alterne autour de sa limite.\n- Mettez `a = 1.1` : elle diverge. La suite converge si $|a| < 1$.',
      '- Set `a = 0.5`: faster; `a = 0.95`: slower.\n- Set `a = -0.8`: the sequence alternates around its limit.\n- Set `a = 1.1`: it diverges. The sequence converges if $|a| < 1$.',
      '- Ponga `a = 0.5`: más rápido; `a = 0.95`: más lento.\n- Ponga `a = -0.8`: la sucesión alterna alrededor de su límite.\n- Ponga `a = 1.1`: diverge. La sucesión converge si $|a| < 1$.',
    ], { open: false });
    return done();
  }
  function bruitDerivee() {
    const { m, B, W, T, done } = mk(L('Mesure bruitée et dérivée', 'Noisy measurement and derivative', 'Medida con ruido y derivada'));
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
    T(490, 40, 300, ['Dériver une mesure', 'Differentiating a measurement', 'Derivar una medición'], [
      'Dériver amplifie ce qui varie vite : un bruit minuscule ($\\sigma = 0{,}02$) donnerait une dérivée inutilisable. On filtre donc :\n$$ D(s) = \\frac{s}{\\tau\\,s + 1} $$\nLa dérivée filtrée de la mesure suit la dérivée exacte du signal sans bruit, avec un peu de retard et un reste de bruit.',
      'Differentiating amplifies what changes fast: a tiny noise ($\\sigma = 0.02$) would give a useless derivative. So it is filtered:\n$$ D(s) = \\frac{s}{\\tau\\,s + 1} $$\nThe filtered derivative of the measurement follows the exact derivative of the noiseless signal, a little late and with some noise left.',
      'Derivar amplifica lo que varía rápido: un ruido minúsculo ($\\sigma = 0{,}02$) daría una derivada inutilizable. Por eso se filtra:\n$$ D(s) = \\frac{s}{\\tau\\,s + 1} $$\nLa derivada filtrada de la medición sigue a la derivada exacta de la señal sin ruido, con un poco de retraso y un resto de ruido.',
    ]);
    T(820, 40, 300, TRY, [
      '- Mettez `τ = 0.01` : presque plus de retard, mais le bruit revient.\n- Mettez `τ = 0.5` : une courbe lisse, mais en retard et trop petite.\n- Mettez `σ = 0` : sans bruit, le filtre ne fait que retarder.',
      '- Set `τ = 0.01`: hardly any delay, but the noise is back.\n- Set `τ = 0.5`: a smooth curve, but late and too small.\n- Set `σ = 0`: without noise, the filter only delays.',
      '- Ponga `τ = 0.01`: casi sin retraso, pero vuelve el ruido.\n- Ponga `τ = 0.5`: una curva lisa, pero atrasada y demasiado pequeña.\n- Ponga `σ = 0`: sin ruido, el filtro solo retrasa.',
    ], { open: false });
    return done();
  }
  // ----- thermal, fluids, filters, control: systems that are none of the exercises of the course (their solution
  // must not be found here: kettle, heated bar, open thermal system, inclined rail, RLC with a saturable core)
  function cafe() {
    const { m, B, W, T, done } = mk(L('Le café qui refroidit', 'Coffee cooling down', 'El café que se enfría'));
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
    const it = B('integ', { x0: 'T0' }, 280, 80, { name: 'T', unit: '°C' });
    W(f, g); W(g, it); W(it, f);
    m.sweep = { on: true, key: 'G', mode: 'liste', from: 0.1, to: 1, n: 4, log: false, txt: '0.2 ; 0.5 ; 1' };
    m.plots[0].sigs = [it.id + ':0'];
    m.sim.tEnd = '3600';
    T(430, 60, 300, ['Refroidissement', 'Cooling', 'Enfriamiento'], [
      'Le café perd une puissance proportionnelle à son écart avec la pièce :\n$$ C\\,\\frac{dT}{dt} = -G\\,(T - T_a) $$\nd\'où $T(t) = T_a + (T_0 - T_a)\\,e^{-t/\\tau}$ avec $\\tau = C/G$. Le balayage de `G` compare trois tasses : $\\tau$ vaut 52, 21 et 10 min.',
      'The coffee loses a power proportional to its difference with the room:\n$$ C\\,\\frac{dT}{dt} = -G\\,(T - T_a) $$\nhence $T(t) = T_a + (T_0 - T_a)\\,e^{-t/\\tau}$ with $\\tau = C/G$. The sweep of `G` compares three cups: $\\tau$ is 52, 21 and 10 min.',
      'El café pierde una potencia proporcional a su diferencia con la habitación:\n$$ C\\,\\frac{dT}{dt} = -G\\,(T - T_a) $$\nde donde $T(t) = T_a + (T_0 - T_a)\\,e^{-t/\\tau}$ con $\\tau = C/G$. El barrido de `G` compara tres tazas: $\\tau$ vale 52, 21 y 10 min.',
    ]);
    T(760, 60, 300, TRY, [
      '- Après un temps $\\tau$, l\'écart est tombé à 37 % : de 60 à 22 °C.\n- Doublez `m` : $\\tau$ double.\n- Changez `Ta` : la courbe glisse, sa forme ne change pas.',
      '- After a time $\\tau$ the difference has dropped to 37 %: from 60 to 22 °C.\n- Double `m`: $\\tau$ doubles.\n- Change `Ta`: the curve shifts, its shape does not change.',
      '- Tras un tiempo $\\tau$, la diferencia cayó al 37 %: de 60 a 22 °C.\n- Duplique `m`: $\\tau$ se duplica.\n- Cambie `Ta`: la curva se desplaza, su forma no cambia.',
    ], { open: false });
    return done();
  }
  function maison() {
    const { m, B, W, T, done } = mk(L("Maison : l'air et les murs", 'House: the air and the walls', 'Casa: el aire y las paredes'));
    m.params = al([
      ['% ' + L('Une maison : l\'air et les murs', 'A house: the air and the walls', 'Una casa: el aire y las paredes')],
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
    T(400, 40, 360, ['Deux inerties', 'Two thermal masses', 'Dos inercias'], [
      'L\'air et les murs ont chacun leur température :\n- air : $C_a\\,\\dot{T}_a = P - \\Phi_i - \\Phi_f$\n- murs : $C_w\\,\\dot{T}_w = \\Phi_i - \\Phi_e$\n\navec $\\Phi_i = G_i\\,(T_a - T_w)$ de l\'air vers les murs, $\\Phi_f$ par les fenêtres et $\\Phi_e$ des murs vers l\'extérieur.\n\nL\'air réagit en une demi-heure, les murs en plus d\'un jour. Quand le chauffage s\'arrête (à 48 h), l\'air chute vite, puis suit la lente descente des murs.',
      'The air and the walls each have their temperature:\n- air: $C_a\\,\\dot{T}_a = P - \\Phi_i - \\Phi_f$\n- walls: $C_w\\,\\dot{T}_w = \\Phi_i - \\Phi_e$\n\nwith $\\Phi_i = G_i\\,(T_a - T_w)$ from the air to the walls, $\\Phi_f$ through the windows and $\\Phi_e$ from the walls to the outside.\n\nThe air reacts in half an hour, the walls in more than a day. When the heating stops (at 48 h), the air drops fast, then follows the slow descent of the walls.',
      'El aire y las paredes tienen cada uno su temperatura:\n- aire: $C_a\\,\\dot{T}_a = P - \\Phi_i - \\Phi_f$\n- paredes: $C_w\\,\\dot{T}_w = \\Phi_i - \\Phi_e$\n\ncon $\\Phi_i = G_i\\,(T_a - T_w)$ del aire a las paredes, $\\Phi_f$ por las ventanas y $\\Phi_e$ de las paredes al exterior.\n\nEl aire reacciona en media hora, las paredes en más de un día. Cuando la calefacción se apaga (a las 48 h), el aire cae rápido y luego sigue el lento descenso de las paredes.',
    ]);
    T(790, 40, 300, TRY, [
      '- Mettez `Gf = 0` (fenêtres parfaites), puis `Gf = 200`.\n- Augmentez `Cw` : les murs lissent encore mieux le jour et la nuit.\n- La température extérieure varie de ±5 K : à l\'intérieur, on en retrouve bien moins.',
      '- Set `Gf = 0` (perfect windows), then `Gf = 200`.\n- Increase `Cw`: the walls smooth day and night even better.\n- The outside temperature varies by ±5 K: inside, much less of it is found.',
      '- Ponga `Gf = 0` (ventanas perfectas), luego `Gf = 200`.\n- Aumente `Cw`: las paredes suavizan todavía mejor el día y la noche.\n- La temperatura exterior varía ±5 K: adentro se encuentra mucho menos.',
    ], { open: false });
    return done();
  }
  function reservoir() {
    const { m, B, W, T, done } = mk(L('Réservoir qui se vide', 'Tank emptying', 'Tanque que se vacía'));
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
    T(470, 60, 300, ['Loi de Torricelli', 'Torricelli\'s law', 'Ley de Torricelli'], [
      'L\'eau sort par le trou à la vitesse $\\sqrt{2\\,g\\,h}$ :\n$$ S\\,\\frac{dh}{dt} = q_e - a\\,\\sqrt{2\\,g\\,h} $$\nLe débit dépend de $\\sqrt{h}$ : le modèle est **non linéaire**, et le réservoir se vide en un temps fini, 450 s environ, au lieu de tendre vers zéro sans l\'atteindre. À 600 s le robinet s\'ouvre : le niveau remonte vers 0,46 m.',
      'The water leaves through the hole at the speed $\\sqrt{2\\,g\\,h}$:\n$$ S\\,\\frac{dh}{dt} = q_e - a\\,\\sqrt{2\\,g\\,h} $$\nThe flow depends on $\\sqrt{h}$: the model is **non-linear**, and the tank empties in a finite time, about 450 s, instead of tending to zero without reaching it. At 600 s the tap opens: the level rises towards 0.46 m.',
      'El agua sale por el orificio a la velocidad $\\sqrt{2\\,g\\,h}$:\n$$ S\\,\\frac{dh}{dt} = q_e - a\\,\\sqrt{2\\,g\\,h} $$\nEl caudal depende de $\\sqrt{h}$: el modelo es **no lineal**, y el tanque se vacía en un tiempo finito, unos 450 s, en lugar de tender a cero sin alcanzarlo. A los 600 s se abre la canilla: el nivel sube hacia 0,46 m.',
    ]);
    T(30, 260, 300, TRY, [
      '- Doublez `a` : la vidange dure deux fois moins longtemps.\n- Changez `Qe` : le niveau d\'équilibre est $h = (Q_e/a)^2/(2\\,g)$, il varie comme $Q_e^2$.\n- Mettez `h0 = 0` : le réservoir ne se remplit qu\'à partir de 600 s.',
      '- Double `a`: emptying takes half the time.\n- Change `Qe`: the equilibrium level is $h = (Q_e/a)^2/(2\\,g)$, it varies as $Q_e^2$.\n- Set `h0 = 0`: the tank only fills from 600 s on.',
      '- Duplique `a`: el vaciado dura la mitad.\n- Cambie `Qe`: el nivel de equilibrio es $h = (Q_e/a)^2/(2\\,g)$, varía como $Q_e^2$.\n- Ponga `h0 = 0`: el tanque solo se llena a partir de los 600 s.',
    ], { open: false });
    return done();
  }
  /** Three tanks, one under the other. The first two are boxes that show the same interior (linked); the third had its
   *  link broken, then a second hole added: an interior of its own (js/sub.js). */
  /* A synchronous buck converter, its PID and its PWM at 100 kHz (Franco, 1/1/2027). The box is the PID of the library, whose output
     is called d here. The output voltage v_o goes back along one line under the whole diagram, which its three readers leave. */
  function buck() {
    const { m, B, W, T, done } = mk(L('Convertisseur buck avec PID', 'Buck converter with PID', 'Convertidor buck con PID'));
    m.params = al([
      ['% ' + L('Buck synchrone, interrupteurs idéaux', 'Synchronous buck, ideal switches', 'Buck síncrono, interruptores ideales')],
      ['fs = 100 [kHz]', L('fréquence de découpage', 'switching frequency', 'frecuencia de conmutación')],
      ['T = 1/fs [s]', L('période de découpage', 'switching period', 'período de conmutación')],
      ['L = 47 [µH]', L('inductance', 'inductance', 'inductancia')],
      ['C = 470 [µF]', L('capacité', 'capacitance', 'capacidad')],
      ['R = 2.5 [Ω]', L('charge (2 A sous 5 V), divisée par deux à tR', 'load (2 A at 5 V), halved at tR', 'carga (2 A con 5 V), se divide por dos en tR')],
      ['Vref = 5 [V]', L('tension de sortie demandée', 'output voltage asked for', 'tensión de salida pedida')],
      ['ta = 1 [ms]', L('démarrage progressif', 'soft start', 'arranque suave')],
      [''],
      ['% ' + L('Échelons de la tension d\'entrée', 'Steps of the input voltage', 'Escalones de la tensión de entrada')],
      ['V1 = 12 [V]'], ['V2 = 24 [V]'], ['V3 = 6 [V]'], ['V4 = 30 [V]'], ['V5 = 9 [V]'],
      ['t2 = 4 [ms]'], ['t3 = 8 [ms]'], ['t4 = 12 [ms]'], ['t5 = 16 [ms]'],
      [''],
      ['tR = 18 [ms]', L('instant où R est divisée par deux', 'time when R is halved', 'instante en que R se divide por dos')],
      [''],
      ['% ' + L('PID (sa sortie : le rapport cyclique d, de 0 à 1)', 'PID (its output: the duty cycle d, from 0 to 1)', 'PID (su salida: el ciclo de trabajo d, de 0 a 1)')],
      ['Kp = 0.62 [1/V]', L('gain proportionnel', 'proportional gain', 'ganancia proporcional')],
      ['Ki = 2100 [1/(V·s)]', L('gain intégral', 'integral gain', 'ganancia integral')],
      ['Kd = 46e-6 [s/V]', L('gain dérivé', 'derivative gain', 'ganancia derivativa')],
      ['Tf = 3 [µs]', L('filtre de la dérivée', 'filter of the derivative', 'filtro de la derivada')],
    ]);
    m.defs = {};
    const def = BQ.sub.unpack(m, BQ.sub.item('std/pid'), 'std/pid');
    for (const b of m.defs[def].blocks) if (b.name === 'u') b.name = 'd';
    const LOW = { pos: [180, 270] }, sum = (x, name, unit) => B('sum', { signs: '+-' }, x, 160, Object.assign({ name, unit }, LOW));
    const ref = B('src', { kind: 'formule', fx: 'Vref*min(t/ta, 1)' }, 40, 160, { name: 'v_ref', unit: 'V' });
    const e = sum(160, 'e', 'V');
    const pid = Object.assign(B('sub', {}, 250, 150, { name: 'PID', def, pid: { lim: true } }), { p: { Kp: 'Kp', Ki: 'Ki', Kd: 'Kd', Tf: 'Tf', umin: '0', umax: '1', Tt: '0.1e-3' } });
    const tri = B('src', { kind: 'trapeze', low: '0', high: '1', t0: '0', tr: 'T/2', pw: '0', tf: 'T/2', T: 'T' }, 250, 260, { name: 'tri' });
    const cmp = sum(410, 'Δd', '');
    const q = B('seuil', { s: '0', op: '>' }, 500, 160, { name: 'q' });
    const vin = B('src', { kind: 'formule', fx: 'V1 + (V2-V1)*step(t-t2) + (V3-V2)*step(t-t3) + (V4-V3)*step(t-t4) + (V5-V4)*step(t-t5)' }, 500, 50, { name: 'v_in', unit: 'V' });
    const vx = B('prod', {}, 630, 150, { name: 'v_x', unit: 'V' });
    const vL = sum(760, 'v_L', 'V');
    const gL = B('gain', { k: '1/L' }, 850, 160, { name: 'i_L\'', unit: 'A/s' });
    const iL = B('integ', { x0: '0' }, 970, 160, { name: 'i_L', unit: 'A' });
    const iC = sum(1100, 'i_C', 'A');
    const gC = B('gain', { k: '1/C' }, 1190, 160, { name: 'v_o\'', unit: 'V/s' });
    const vo = B('integ', { x0: '0' }, 1310, 160, { name: 'v_o', unit: 'V' });
    const io = B('ifelse', { c1: 't < tR', y1: 'u/R', els: 'u/(R/2)' }, 1180, 260, { flip: true, name: 'i_o', unit: 'A' });
    W(ref, e); W(e, pid); W(pid, cmp); W(tri, cmp, 1); W(cmp, q); W(vin, vx); W(q, vx, 1); W(vx, vL); W(vL, gL); W(gL, iL); W(iL, iC); W(iC, gC); W(gC, vo); W(io, iC, 1);
    W(vo, io, 0, 0, { via: [1390] }); W(vo, vL, 1, 0, { via: [1390, 340] }); W(vo, e, 1, 0, { via: [1390, 340] });
    m.plots[0].sigs = [vin, vo, iL].map((b) => b.id + ':0');
    Object.assign(m.sim, { tEnd: '0.02', h: '1e-7', Ts: '1e-5', dt: '0.5e-6' });
    T(40, 380, 430, ['Le modèle', 'The model', 'El modelo'], [
      'Interrupteurs idéaux : $v_x = q\\,v_{in}$, avec $q = 1$ quand $d$ dépasse le triangle de 100 kHz, c\'est-à-dire quand $\\Delta d = d - tri$ est positif.\n\n$$L\\,\\frac{di_L}{dt} = v_x - v_o \\qquad C\\,\\frac{dv_o}{dt} = i_L - i_o$$\n\nLe PID donne le rapport cyclique $d$, limité entre 0 et 1. Le bloc *Si / Sinon* est la charge : $i_o = v_o/R$, puis, à partir de 18 ms, $i_o = v_o/(R/2)$.',
      'Ideal switches: $v_x = q\\,v_{in}$, with $q = 1$ when $d$ is above the 100 kHz triangle, that is when $\\Delta d = d - tri$ is positive.\n\n$$L\\,\\frac{di_L}{dt} = v_x - v_o \\qquad C\\,\\frac{dv_o}{dt} = i_L - i_o$$\n\nThe PID gives the duty cycle $d$, limited between 0 and 1. The *If / Else* block is the load: $i_o = v_o/R$, then, from 18 ms on, $i_o = v_o/(R/2)$.',
      'Interruptores ideales: $v_x = q\\,v_{in}$, con $q = 1$ cuando $d$ supera al triángulo de 100 kHz, es decir, cuando $\\Delta d = d - tri$ es positivo.\n\n$$L\\,\\frac{di_L}{dt} = v_x - v_o \\qquad C\\,\\frac{dv_o}{dt} = i_L - i_o$$\n\nEl PID da el ciclo de trabajo $d$, limitado entre 0 y 1. El bloque *Si / Si no* es la carga: $i_o = v_o/R$ y, a partir de los 18 ms, $i_o = v_o/(R/2)$.',
    ]);
    T(500, 380, 430, TRY, [
      '- L\'entrée passe par 12, 24, 6, 30 et 9 V : en régime établi, $d \\approx 5/v_{in}$.\n- Ajoutez `v_x` au graphique et zoomez sur environ 50 µs : on voit le signal carré.\n- Changez `C` ou `Kd` et regardez le pic de `v_o` au saut de 6 à 30 V.\n- À 18 ms, la charge passe de 2 à 4 A : `v_o` baisse un instant, puis le PID la ramène à 5 V.',
      '- The input goes through 12, 24, 6, 30 and 9 V: in steady state, $d \\approx 5/v_{in}$.\n- Add `v_x` to the plot and zoom in on about 50 µs: the square wave appears.\n- Change `C` or `Kd` and look at the peak of `v_o` at the jump from 6 to 30 V.\n- At 18 ms the load goes from 2 to 4 A: `v_o` drops for a moment, then the PID brings it back to 5 V.',
      '- La entrada pasa por 12, 24, 6, 30 y 9 V: en régimen, $d \\approx 5/v_{in}$.\n- Agregue `v_x` a la gráfica y acérquese a unos 50 µs: se ve la señal cuadrada.\n- Cambie `C` o `Kd` y mire el pico de `v_o` en el salto de 6 a 30 V.\n- A los 18 ms la carga pasa de 2 a 4 A: `v_o` baja un momento y el PID la devuelve a 5 V.',
    ], { open: false });
    return done();
  }
  function cascade() {
    const { m, B, W, T, done } = mk(L('Cascade de réservoirs', 'Cascade of tanks', 'Cascada de tanques'));
    m.params = al([
      ['% ' + L('Chaque réservoir a ses propres valeurs : elles sont dans sa boîte', 'Each tank has its own values: they are in its box', 'Cada tanque tiene sus propios valores: están en su caja')],
      ['Qe = 2 [L/s]', L('débit du robinet', 'flow of the tap', 'caudal de la canilla')],
    ]);
    const own = (more) => al([
      ['S  = 0.2 [m²]', L('section du réservoir', 'section of the tank', 'sección del tanque')],
      ['a  = 5 [cm²]', more ? L('section de chaque trou', 'section of each hole', 'sección de cada orificio') : L('section du trou', 'section of the hole', 'sección del orificio')],
      ['h0 = 0 [m]', L('niveau au départ', 'level at the start', 'nivel al inicio')]].concat(more ? [['b  = 0.5 [m]', L('hauteur du second trou', 'height of the second hole', 'altura del segundo orificio')]] : [], [
      ['g  = 9.81 [m/s²]', L('pesanteur', 'gravity', 'gravedad')]]));
    /** An interior: its blocks [id, type, p, x, y, extra] and its wires [from, to, input] */
    const inside = (name, desc, params, rows, wires) => ({ name, desc, icon: 'tank', params, nid: 60, notes: [],
      blocks: rows.map(([id, type, p, x, y, extra]) => Object.assign(BQ.blocks.create(type, p), { id, x, y, flip: false, name: '', unit: '' }, extra || {})),
      wires: wires.map(([a, b, i], k) => ({ id: 'i' + (20 + k), from: [a, 0], to: [b, i || 0] })) });
    const hole = (z) => 'a*sqrt(2*g*max(u' + (z || '') + ', 0))';
    m.defs = {
      d1: inside(L('Réservoir', 'Tank', 'Tanque'), L('Niveau d\'un réservoir qui se vide par un trou au fond.', 'Level of a tank that empties through a hole in its bottom.', 'Nivel de un tanque que se vacía por un orificio en el fondo.'), own(false), [
        ['i1', 'inp', {}, 20, 80, { name: 'qe' }], ['i2', 'sum', { signs: '+-' }, 160, 80, { pos: [180, 270] }], ['i3', 'gain', { k: '1/S' }, 250, 80], ['i4', 'integ', { x0: 'h0' }, 360, 80, { name: 'h', unit: 'm' }],
        ['i5', 'fn', { f: hole(), n: '1' }, 270, 190, { flip: true, name: 'qs', unit: 'L/s' }], ['i6', 'outp', {}, 500, 80, { name: 'h' }], ['i7', 'outp', {}, 500, 270, { name: 'qs' }],
      ], [['i1', 'i2'], ['i2', 'i3'], ['i3', 'i4'], ['i4', 'i6'], ['i4', 'i5'], ['i5', 'i2', 1], ['i5', 'i7']]),
      d2: inside(L('Réservoir à deux trous', 'Tank with two holes', 'Tanque con dos orificios'), L('Le même réservoir, avec un second trou à la hauteur b.', 'The same tank, with a second hole at the height b.', 'El mismo tanque, con un segundo orificio a la altura b.'), own(true), [
        ['i1', 'inp', {}, 20, 80, { name: 'qe' }], ['i2', 'sum', { signs: '+-' }, 160, 80, { pos: [180, 270] }], ['i3', 'gain', { k: '1/S' }, 250, 80], ['i4', 'integ', { x0: 'h0' }, 360, 80, { name: 'h', unit: 'm' }],
        ['i5', 'fn', { f: hole(), n: '1' }, 340, 190, { flip: true, name: 'q1', unit: 'L/s' }], ['i8', 'fn', { f: hole(' - b'), n: '1' }, 340, 270, { flip: true, name: 'q2', unit: 'L/s' }],
        ['i9', 'sum', { signs: '++' }, 220, 190, { flip: true, pos: [180, 270], name: 'qs', unit: 'L/s' }], ['i6', 'outp', {}, 560, 80, { name: 'h' }], ['i7', 'outp', {}, 560, 350, { name: 'qs' }],
      ], [['i1', 'i2'], ['i2', 'i3'], ['i3', 'i4'], ['i4', 'i6'], ['i4', 'i5'], ['i4', 'i8'], ['i5', 'i9'], ['i8', 'i9', 1], ['i9', 'i2', 1], ['i9', 'i7']]),
    };
    m.defs.d2.was = 'd1';                                      // (where it comes from: its panel offers to link it again)
    const nm = (i) => L('Réservoir ', 'Tank ', 'Tanque ') + i, box = (i, def, p, x, y) => Object.assign(B('sub', {}, x, y, { name: nm(i), def }), { p });
    const q = B('src', { kind: 'constante', C: 'Qe' }, 40, 60, { name: 'qe', unit: 'L/s' });
    const t1 = box(1, 'd1', { S: '0.2', a: '5' }, 160, 60), t2 = box(2, 'd1', { S: '0.4', a: '6' }, 320, 170), t3 = box(3, 'd2', { S: '0.3', a: '4', b: '0.5' }, 480, 280);
    W(q, t1); W(t1, t2, 0, 1); W(t2, t3, 0, 1);
    m.plots[0].sigs = [t1, t2, t3].map((t) => t.id + '/i4:0');
    m.sim.tEnd = '1800';
    T(640, 20, 330, ['Trois boîtes, deux intérieurs', 'Three boxes, two interiors', 'Tres cajas, dos interiores'], [
      'Le robinet remplit le premier réservoir, qui se vide dans le deuxième, puis dans le troisième. Chaque boîte contient un schéma : un double-clic l\'ouvre.\n\n- Les réservoirs **1 et 2 sont liés** (l\'icône de lien, en bas à gauche) : ils montrent le même intérieur. Ce qu\'on change dans l\'un change dans l\'autre.\n- Le réservoir **3 est indépendant** : il vient du même bloc, mais son lien a été rompu, puis on lui a ajouté un second trou, à 0,5 m du fond.\n\nLiées ou non, les boîtes ont chacune leurs valeurs : $S$ et $a$ sont différents dans les trois.',
      'The tap fills the first tank, which empties into the second one, then into the third. Each box holds a diagram: a double click opens it.\n\n- Tanks **1 and 2 are linked** (the link icon, at the bottom left): they show the same interior. What is changed in one changes in the other.\n- Tank **3 is independent**: it comes from the same block, but its link was broken, then a second hole was added to it, 0.5 m above the bottom.\n\nLinked or not, each box has its own values: $S$ and $a$ are different in the three of them.',
      'La canilla llena el primer tanque, que se vacía en el segundo, y luego en el tercero. Cada caja contiene un esquema: un doble clic la abre.\n\n- Los tanques **1 y 2 están enlazados** (el icono de enlace, abajo a la izquierda): muestran el mismo interior. Lo que se cambia en uno cambia en el otro.\n- El tanque **3 es independiente**: viene del mismo bloque, pero se rompió su enlace y luego se le agregó un segundo orificio, a 0,5 m del fondo.\n\nEnlazadas o no, cada caja tiene sus propios valores: $S$ y $a$ son distintos en las tres.',
    ]);
    T(40, 320, 330, TRY, [
      '- Ouvrez le réservoir 1 et, dans le bloc `qs`, écrivez `0.6*` devant la formule (le jet se resserre à la sortie du trou). Sortez : les niveaux 1 et 2 montent tous les deux, avec un seul changement. Le 3 garde son intérieur.\n- Sélectionnez le réservoir 1 et changez `a` dans le panneau : c\'est une valeur de cette boîte, le trou du réservoir 2 ne change pas.\n- Sélectionnez le réservoir 2, appuyez sur « Rompre le lien », puis refaites le premier essai : cette fois, seul le réservoir 1 change.',
      '- Open tank 1 and, in the block `qs`, write `0.6*` before the formula (the jet narrows as it leaves the hole). Leave the box: levels 1 and 2 both rise, with a single change. Tank 3 keeps its interior.\n- Select tank 1 and change `a` in the panel: it is a value of that box, the hole of tank 2 does not change.\n- Select tank 2, press “Break the link”, then do the first trial again: this time, only tank 1 changes.',
      '- Abra el tanque 1 y, en el bloque `qs`, escriba `0.6*` delante de la fórmula (el chorro se contrae al salir del orificio). Salga: los niveles 1 y 2 suben los dos, con un solo cambio. El 3 conserva su interior.\n- Seleccione el tanque 1 y cambie `a` en el panel: es un valor de esa caja, el orificio del tanque 2 no cambia.\n- Seleccione el tanque 2, pulse «Romper el enlace» y repita la primera prueba: esta vez solo cambia el tanque 1.',
    ], { open: false });
    return done();
  }
  function communicants() {
    const { m, B, W, T, done } = mk(L('Vases communicants', 'Communicating vessels', 'Vasos comunicantes'));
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
    T(570, -30, 300, ['Vases communicants', 'Communicating vessels', 'Vasos comunicantes'], [
      'Le débit dans le tuyau est proportionnel à l\'écart de niveau, $q = K\\,(h_1 - h_2)$ ; ce qui quitte un réservoir entre dans l\'autre :\n$$ S_1\\,\\dot{h}_1 = -q \\qquad S_2\\,\\dot{h}_2 = q $$\nLe volume $S_1 h_1 + S_2 h_2$ se conserve : les niveaux se rejoignent à 0,47 m, avec une constante de temps $\\tau = \\dfrac{S_1\\,S_2}{K\\,(S_1 + S_2)} \\approx 133\\ \\text{s}$.',
      'The flow in the pipe is proportional to the difference of level, $q = K\\,(h_1 - h_2)$; what leaves one tank enters the other:\n$$ S_1\\,\\dot{h}_1 = -q \\qquad S_2\\,\\dot{h}_2 = q $$\nThe volume $S_1 h_1 + S_2 h_2$ is conserved: the levels meet at 0.47 m, with a time constant $\\tau = \\dfrac{S_1\\,S_2}{K\\,(S_1 + S_2)} \\approx 133\\ \\text{s}$.',
      'El caudal en el tubo es proporcional a la diferencia de nivel, $q = K\\,(h_1 - h_2)$; lo que sale de un tanque entra en el otro:\n$$ S_1\\,\\dot{h}_1 = -q \\qquad S_2\\,\\dot{h}_2 = q $$\nEl volumen $S_1 h_1 + S_2 h_2$ se conserva: los niveles se igualan en 0,47 m, con una constante de tiempo $\\tau = \\dfrac{S_1\\,S_2}{K\\,(S_1 + S_2)} \\approx 133\\ \\text{s}$.',
    ]);
    T(900, -30, 300, TRY, [
      '- Échangez `S1` et `S2` : le niveau final change, pas le volume.\n- Doublez `K` (un tuyau plus gros) : deux fois plus rapide.\n- Mettez `h2 = 1` : rien ne bouge, il n\'y a pas d\'écart.',
      '- Swap `S1` and `S2`: the final level changes, not the volume.\n- Double `K` (a larger pipe): twice as fast.\n- Set `h2 = 1`: nothing moves, there is no difference.',
      '- Intercambie `S1` y `S2`: el nivel final cambia, el volumen no.\n- Duplique `K` (un tubo más grueso): el doble de rápido.\n- Ponga `h2 = 1`: nada se mueve, no hay diferencia.',
    ], { open: false });
    return done();
  }
  function niveau() {
    const { m, B, W, T, done } = mk(L('Régulation de niveau', 'Level control', 'Control de nivel'));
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
    T(790, 60, 300, ['Régulation de niveau', 'Level control', 'Regulación de nivel'], [
      'Le correcteur demande un débit $K_p\\,(h_c - h)$, mais la pompe ne donne pas plus de $Q_m$ : au début elle **sature**, et le niveau monte aussi vite qu\'il peut. Elle quitte la saturation vers 0,8 m ; le niveau s\'arrête quand la pompe compense juste la fuite :\n$$ K_p\\,(h_c - h) = a\\,\\sqrt{2\\,g\\,h} $$\nsoit $h \\approx 0{,}90\\ \\text{m}$ : il reste une erreur de 10 cm.',
      'The controller asks for a flow $K_p\\,(h_c - h)$, but the pump gives no more than $Q_m$: at first it **saturates**, and the level rises as fast as it can. It leaves saturation near 0.8 m; the level stops when the pump just makes up for the leak:\n$$ K_p\\,(h_c - h) = a\\,\\sqrt{2\\,g\\,h} $$\nthat is $h \\approx 0.90\\ \\text{m}$: an error of 10 cm remains.',
      'El controlador pide un caudal $K_p\\,(h_c - h)$, pero la bomba no da más de $Q_m$: al principio **satura**, y el nivel sube tan rápido como puede. Sale de la saturación cerca de 0,8 m; el nivel se detiene cuando la bomba compensa justo la fuga:\n$$ K_p\\,(h_c - h) = a\\,\\sqrt{2\\,g\\,h} $$\nes decir $h \\approx 0{,}90\\ \\text{m}$: queda un error de 10 cm.',
    ]);
    T(40, 310, 300, TRY, [
      '- Augmentez `Kp` : l\'erreur diminue sans s\'annuler ; il faudrait une action intégrale (exemple *Correcteur PI*).\n- Mettez `Qm = 2` : même à fond, la pompe ne dépasse pas 0,82 m.\n- Regardez `qe` : en palier à $Q_m$, puis en baisse.',
      '- Increase `Kp`: the error shrinks without vanishing; an integral action would be needed (example *PI controller*).\n- Set `Qm = 2`: even flat out, the pump does not get past 0.82 m.\n- Look at `qe`: flat at $Q_m$, then falling.',
      '- Aumente `Kp`: el error disminuye sin anularse; haría falta una acción integral (ejemplo *Controlador PI*).\n- Ponga `Qm = 2`: aun a fondo, la bomba no pasa de 0,82 m.\n- Mire `qe`: plano en $Q_m$, luego en descenso.',
    ], { open: false });
    return done();
  }
  function passeBas() {
    const { m, B, W, T, done } = mk(L('Filtre passe-bas', 'Low-pass filter', 'Filtro pasabajos'));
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
    const f = B('tf', { num: '1', den: 'τ, 1' }, 260, 70, { name: L('sortie', 'output', 'salida'), unit: 'V' });
    W(u, s, 0); W(n, s, 1); W(s, f);
    m.plots[0].sigs = [s.id + ':0', f.id + ':0'];
    m.sim.tEnd = '2';
    T(390, 50, 300, ['Filtre passe-bas', 'Low-pass filter', 'Filtro pasabajos'], [
      'Un premier ordre laisse passer ce qui est lent et atténue ce qui est rapide :\n$$ H(s) = \\frac{1}{\\tau\\,s + 1} $$\n$$ |H| = \\frac{1}{\\sqrt{1 + (f/f_c)^2}} $$\nAvec $f_c = 5\\ \\text{Hz}$ : le signal utile (1 Hz) garde 98 % de son amplitude, le parasite (50 Hz) n\'en garde que 10 %.',
      'A first-order filter lets through what is slow and attenuates what is fast:\n$$ H(s) = \\frac{1}{\\tau\\,s + 1} $$\n$$ |H| = \\frac{1}{\\sqrt{1 + (f/f_c)^2}} $$\nWith $f_c = 5\\ \\text{Hz}$: the wanted signal (1 Hz) keeps 98 % of its amplitude, the noise (50 Hz) only 10 %.',
      'Un primer orden deja pasar lo lento y atenúa lo rápido:\n$$ H(s) = \\frac{1}{\\tau\\,s + 1} $$\n$$ |H| = \\frac{1}{\\sqrt{1 + (f/f_c)^2}} $$\nCon $f_c = 5\\ \\text{Hz}$: la señal útil (1 Hz) conserva el 98 % de su amplitud, el ruido (50 Hz) solo el 10 %.',
    ]);
    T(720, 50, 300, TRY, [
      '- Mettez `fc = 1` : le parasite disparaît, mais le signal utile tombe à 71 % et prend du retard.\n- Mettez `fc = 50` : le parasite passe à 71 %.\n- Aucun réglage ne fait les deux : c\'est un compromis.',
      '- Set `fc = 1`: the noise is gone, but the wanted signal drops to 71 % and lags.\n- Set `fc = 50`: the noise gets through at 71 %.\n- No setting does both: it is a trade-off.',
      '- Ponga `fc = 1`: el ruido desaparece, pero la señal útil cae al 71 % y se atrasa.\n- Ponga `fc = 50`: el ruido pasa al 71 %.\n- Ningún ajuste logra las dos cosas: es un compromiso.',
    ], { open: false });
    return done();
  }
  function passeBas2() {
    const { m, B, W, T, done } = mk(L('Filtre du second ordre : le facteur Q', 'Second-order filter: the Q factor', 'Filtro de segundo orden: el factor Q'));
    m.params = al([
      ['% ' + L('Filtre passe-bas du second ordre', 'Second-order low-pass filter', 'Filtro pasabajos de segundo orden')],
      ['f0 = 10 [Hz]', L('fréquence propre', 'natural frequency', 'frecuencia propia')],
      ['Q  = 0.7', L('facteur de qualité', 'quality factor', 'factor de calidad')],
      ['ω0 = 2*π*f0 [rad/s]', L('pulsation propre', 'natural angular frequency', 'pulsación propia')],
    ]);
    const u = B('src', { kind: 'echelon', t0: '0.05', before: '0', after: '1' }, 40, 80, { name: L('entrée', 'input', 'entrada'), unit: 'V' });
    const f = B('tf', { num: 'ω0^2', den: '1, ω0/Q, ω0^2' }, 170, 70, { name: L('sortie', 'output', 'salida'), unit: 'V' });
    W(u, f);
    m.sweep = { on: true, key: 'Q', mode: 'liste', from: 0.3, to: 5, n: 4, log: true, txt: '0.3 ; 0.7 ; 1.5 ; 5' };
    m.plots[0].sigs = [f.id + ':0'];
    m.sim.tEnd = '0.6';
    T(410, 60, 360, ['Le facteur de qualité', 'The quality factor', 'El factor de calidad'], [
      'Un second ordre, de fréquence propre $f_0$ :\n$$ H(s) = \\frac{\\omega_0^2}{s^2 + \\dfrac{\\omega_0}{Q}\\,s + \\omega_0^2} $$\nLe balayage montre quatre valeurs de $Q = 1/(2\\,\\xi)$ : en dessous de 0,5 la sortie monte sans dépasser ; au-dessus elle dépasse et oscille, d\'autant plus longtemps que $Q$ est grand.',
      'A second-order filter with natural frequency $f_0$:\n$$ H(s) = \\frac{\\omega_0^2}{s^2 + \\dfrac{\\omega_0}{Q}\\,s + \\omega_0^2} $$\nThe sweep shows four values of $Q = 1/(2\\,\\xi)$: below 0.5 the output rises without overshoot; above, it overshoots and oscillates, the longer the larger $Q$.',
      'Un segundo orden, de frecuencia propia $f_0$:\n$$ H(s) = \\frac{\\omega_0^2}{s^2 + \\dfrac{\\omega_0}{Q}\\,s + \\omega_0^2} $$\nEl barrido muestra cuatro valores de $Q = 1/(2\\,\\xi)$: por debajo de 0,5 la salida sube sin sobrepasar; por encima sobrepasa y oscila, tanto más tiempo cuanto mayor es $Q$.',
    ]);
    T(40, 170, 300, TRY, [
      '- $Q = 0{,}7$ : la montée la plus rapide avec un dépassement à peine visible (4 %).\n- $Q = 5$ : comptez les oscillations visibles, il y en a à peu près $Q$.\n- Changez `f0` : la même forme, sur une autre durée.',
      '- $Q = 0.7$: the fastest rise with a barely visible overshoot (4 %).\n- $Q = 5$: count the visible oscillations, there are about $Q$ of them.\n- Change `f0`: the same shape, over another duration.',
      '- $Q = 0{,}7$: la subida más rápida con un sobrepaso apenas visible (4 %).\n- $Q = 5$: cuente las oscilaciones visibles, hay más o menos $Q$.\n- Cambie `f0`: la misma forma, en otra duración.',
    ], { open: false });
    return done();
  }
  function passeBande() {
    const { m, B, W, T, done } = mk(L('Filtre passe-bande et harmoniques', 'Band-pass filter and harmonics', 'Filtro pasabanda y armónicos'));
    m.params = al([
      ['% ' + L('Sortir une sinusoïde d\'un créneau', 'Get a sine wave out of a square wave', 'Sacar una senoidal de una onda cuadrada')],
      ['f  = 10 [Hz]', L('fréquence du créneau', 'frequency of the square wave', 'frecuencia de la onda cuadrada')],
      ['f0 = 10 [Hz]', L("fréquence du filtre : 30 donne l'harmonique 3", 'frequency of the filter: 30 gives the 3rd harmonic', 'frecuencia del filtro: 30 da el armónico 3')],
      ['Q  = 10', L('facteur de qualité : sélectivité du filtre', 'quality factor: how selective the filter is', 'factor de calidad: selectividad del filtro')],
      ['ω0 = 2*π*f0 [rad/s]', L('pulsation du filtre', 'angular frequency of the filter', 'pulsación del filtro')],
    ]);
    const u = B('src', { kind: 'creneau', low: '-1', high: '1', T: '1/f', r: '50', t0: '0' }, 40, 80, { name: L('créneau', 'square', 'cuadrada'), unit: 'V' });
    const f = B('tf', { num: 'ω0/Q, 0', den: '1, ω0/Q, ω0^2' }, 170, 70, { name: L('sortie', 'output', 'salida'), unit: 'V' });
    W(u, f);
    m.plots[0].sigs = [u.id + ':0', f.id + ':0'];
    m.sim.tEnd = '1.5';
    T(410, 50, 420, ['Filtrer un créneau', 'Filtering a square wave', 'Filtrar una onda cuadrada'], [
      'Un créneau est une somme de sinusoïdes de fréquences $f$, $3f$, $5f$… et d\'amplitudes $\\dfrac{4}{\\pi}$, $\\dfrac{4}{3\\pi}$, $\\dfrac{4}{5\\pi}$…\n\nLe filtre passe-bande, de gain 1 à $f_0$, n\'en laisse passer qu\'une :\n$$ H(s) = \\frac{\\dfrac{\\omega_0}{Q}\\,s}{s^2 + \\dfrac{\\omega_0}{Q}\\,s + \\omega_0^2} $$\nAccordé sur $f_0 = f$, il sort le fondamental : une sinusoïde d\'amplitude 1,27.',
      'A square wave is a sum of sine waves of frequencies $f$, $3f$, $5f$… and amplitudes $\\dfrac{4}{\\pi}$, $\\dfrac{4}{3\\pi}$, $\\dfrac{4}{5\\pi}$…\n\nThe band-pass filter, of gain 1 at $f_0$, lets only one through:\n$$ H(s) = \\frac{\\dfrac{\\omega_0}{Q}\\,s}{s^2 + \\dfrac{\\omega_0}{Q}\\,s + \\omega_0^2} $$\nTuned to $f_0 = f$, it gives the fundamental: a sine wave of amplitude 1.27.',
      'Una onda cuadrada es una suma de senoides de frecuencias $f$, $3f$, $5f$… y amplitudes $\\dfrac{4}{\\pi}$, $\\dfrac{4}{3\\pi}$, $\\dfrac{4}{5\\pi}$…\n\nEl filtro pasabanda, de ganancia 1 en $f_0$, solo deja pasar una:\n$$ H(s) = \\frac{\\dfrac{\\omega_0}{Q}\\,s}{s^2 + \\dfrac{\\omega_0}{Q}\\,s + \\omega_0^2} $$\nSintonizado en $f_0 = f$, entrega la fundamental: una senoide de amplitud 1,27.',
    ]);
    T(30, 170, 300, TRY, [
      '- Mettez `f0 = 30` : l\'harmonique 3, trois fois plus petite ($4/(3\\pi) \\approx 0{,}42$).\n- Mettez `f0 = 20` : il ne sort presque rien, un créneau n\'a pas d\'harmonique paire.\n- Mettez `Q = 1` : le filtre est moins sélectif, la sortie n\'est plus une sinusoïde.',
      '- Set `f0 = 30`: harmonic 3, three times smaller ($4/(3\\pi) \\approx 0.42$).\n- Set `f0 = 20`: almost nothing comes out, a square wave has no even harmonic.\n- Set `Q = 1`: the filter is less selective, the output is no longer a sine wave.',
      '- Ponga `f0 = 30`: el armónico 3, tres veces menor ($4/(3\\pi) \\approx 0{,}42$).\n- Ponga `f0 = 20`: no sale casi nada, una onda cuadrada no tiene armónicos pares.\n- Ponga `Q = 1`: el filtro es menos selectivo, la salida ya no es una senoide.',
    ], { open: false });
    return done();
  }
  function pi() {
    const { m, B, W, T, done } = mk(L('Correcteur PI', 'PI controller', 'Controlador PI'));
    m.params = al([
      ['% ' + L('Un procédé et son correcteur PI', 'A process and its PI controller', 'Un proceso y su controlador PI')],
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
    const h = B('tf', { num: '1', den: 'T, 1' }, 620, 70, { name: 'y' });
    W(c, e, 0); W(e, kp); W(e, ki); W(ki, it); W(kp, u, 0); W(it, u, 1); W(u, s, 0); W(p, s, 1); W(s, h); W(h, e, 1, 0, { via: [770, 220] });
    T(800, -30, 300, ['Le correcteur', 'The controller', 'El controlador'], [
      'La commande se calcule à partir de l\'erreur $e = r - y$ :\n$$ u = K_p\\,e + K_i \\int_0^t e\\,d\\tau $$\nAvec $K_i = 0$ (P seul) il reste une erreur $\\dfrac{r}{1 + K_p}$ ; l\'intégrale l\'annule, aussi après la perturbation $d$ à $t = 15$ s.',
      'The command is computed from the error $e = r - y$:\n$$ u = K_p\\,e + K_i \\int_0^t e\\,d\\tau $$\nWith $K_i = 0$ (P alone) an error $\\dfrac{r}{1 + K_p}$ remains; the integral removes it, also after the disturbance $d$ at $t = 15$ s.',
      'El mando se calcula a partir del error $e = r - y$:\n$$ u = K_p\\,e + K_i \\int_0^t e\\,d\\tau $$\nCon $K_i = 0$ (P solo) queda un error $\\dfrac{r}{1 + K_p}$; la integral lo anula, también después de la perturbación $d$ en $t = 15$ s.',
    ]);
    T(800, 260, 300, TRY, [
      '- Le balayage de `Ki` montre le compromis : plus rapide, mais plus d\'oscillations.\n- Avec `Ki = 0` (P seul), la sortie s\'arrête à $K_p/(1 + K_p) \\approx 0{,}67$.\n- À 15 s arrive la perturbation `d` : l\'action intégrale la rattrape aussi.',
      '- The sweep of `Ki` shows the trade-off: faster, but more oscillations.\n- With `Ki = 0` (P alone), the output settles at $K_p/(1 + K_p) \\approx 0.67$.\n- At 15 s the disturbance `d` comes in: the integral action makes up for it too.',
      '- El barrido de `Ki` muestra el compromiso: más rápido, pero con más oscilaciones.\n- Con `Ki = 0` (P solo), la salida se detiene en $K_p/(1 + K_p) \\approx 0{,}67$.\n- A los 15 s llega la perturbación `d`: la acción integral también la compensa.',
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
    T(300, 80, 360, ['Le modèle', 'The model', 'El modelo'], [
      'Les proies $x$ se multiplient, les prédateurs $y$ les mangent :\n$$ \\dot{x} = a\\,x - b\\,x\\,y \\qquad \\dot{y} = -c\\,y + d\\,x\\,y $$\nDans le *plan de phase*, la trajectoire est une courbe fermée : les deux populations oscillent, décalées, autour de l\'équilibre $x^* = c/d$, $y^* = a/b$.',
      'The prey $x$ multiply, the predators $y$ eat them:\n$$ \\dot{x} = a\\,x - b\\,x\\,y \\qquad \\dot{y} = -c\\,y + d\\,x\\,y $$\nIn the *phase plane* the trajectory is a closed curve: the two populations oscillate, one behind the other, around the equilibrium $x^* = c/d$, $y^* = a/b$.',
      'Las presas $x$ se multiplican, los depredadores $y$ se las comen:\n$$ \\dot{x} = a\\,x - b\\,x\\,y \\qquad \\dot{y} = -c\\,y + d\\,x\\,y $$\nEn el *plano de fase* la trayectoria es una curva cerrada: las dos poblaciones oscilan, desfasadas, alrededor del equilibrio $x^* = c/d$, $y^* = a/b$.',
    ]);
    T(690, 80, 300, TRY, [
      '- Partez de l\'équilibre (`x0 = 25`, `y0 = 10`) : plus rien ne bouge.\n- Partez tout près (`x0 = 26`) : une petite boucle, de période proche de $2\\pi/\\sqrt{a\\,c} \\approx 8{,}9$.\n- Plus le départ est loin de l\'équilibre, plus la boucle est grande.',
      '- Start from the equilibrium (`x0 = 25`, `y0 = 10`): nothing moves any more.\n- Start close to it (`x0 = 26`): a small loop, with a period near $2\\pi/\\sqrt{a\\,c} \\approx 8.9$.\n- The further the start is from the equilibrium, the larger the loop.',
      '- Parta del equilibrio (`x0 = 25`, `y0 = 10`): ya nada se mueve.\n- Parta muy cerca (`x0 = 26`): un lazo pequeño, de período cercano a $2\\pi/\\sqrt{a\\,c} \\approx 8{,}9$.\n- Cuanto más lejos del equilibrio se parte, más grande es el lazo.',
    ], { open: false });
    m.plots[0].sigs = ['b1:0', 'b1:1'];
    m.sim.tEnd = '40';
    m.ui.plotTab = 'phase';
    return done();
  }
  function batterie() {
    const { m, B, W, T, done } = mk(L('Batterie solaire', 'Solar battery', 'Batería solar'));
    m.params = al([
      ['% ' + L('Des panneaux, une maison, une batterie — à Papeete', 'Panels, a house, a battery — in Papeete', 'Paneles, una casa, una batería — en Papeete')],
      ['Pc   = 3', L('puissance crête des panneaux, en kW', 'peak power of the panels, in kW', 'potencia pico de los paneles, en kW')],
      ['Pm   = 0.4', L('consommation de la maison, en kW', 'consumption of the house, in kW', 'consumo de la casa, en kW')],
      ['Emax = 10', L('capacité de la batterie, en kW·h', 'capacity of the battery, in kW·h', 'capacidad de la batería, en kW·h')],
      ['E0   = 5', L('énergie au départ, en kW·h', 'energy at the start, in kW·h', 'energía al inicio, en kW·h')],
    ]);
    const pv = B('env', { q: 'pv', city: 'papeete', lat: '-17.5', cloud: '35', date: '2026-06-01', hour: '0', seed: '7', peak: 'Pc' }, 40, 80, { name: 'P_pv', unit: 'kW' });
    const ld = B('src', { kind: 'constante', C: 'Pm' }, 40, 180, { name: 'P_m', unit: 'kW' });
    const s = B('sum', { signs: '+-' }, 180, 80, { name: 'P_b', unit: 'kW' });
    const it = B('integ', { x0: 'E0', lim: true, lo: '0', hi: 'Emax' }, 310, 80, { name: 'E', unit: 'kW·h' });
    W(pv, s, 0); W(ld, s, 1); W(s, it);
    m.plots[0].sigs = [pv.id + ':0', ld.id + ':0', it.id + ':0'];
    m.sim.tEnd = '259200';
    T(470, 40, 400, ['Le bilan d\'une batterie', 'The balance of a battery', 'El balance de una batería'], [
      'La source $P_{pv}$ est une **source météo / énergie** : la production de panneaux de `Pc` kW à Papeete, calculée à partir du 1ᵉʳ juin ($t$ en secondes).\n\nCe que la maison ne consomme pas charge la batterie :\n$$ \\frac{dE}{dt} = P_{pv} - P_m $$\nDans les fils, tout est en SI : des watts et des joules. Bloquitos les affiche dans l\'unité écrite sur chaque bloc, kW et kW·h. L\'intégrateur est **limité** entre 0 et `Emax` : la batterie ne peut être ni plus que pleine, ni moins que vide.',
      'The source $P_{pv}$ is a **weather / energy source**: the production of panels of `Pc` kW in Papeete, computed from 1 June ($t$ in seconds).\n\nWhat the house does not use charges the battery:\n$$ \\frac{dE}{dt} = P_{pv} - P_m $$\nOn the wires everything is in SI: watts and joules. Bloquitos shows them in the unit written on each block, kW and kW·h. The integrator is **limited** between 0 and `Emax`: the battery can be neither more than full nor less than empty.',
      'La fuente $P_{pv}$ es una **fuente de clima / energía**: la producción de paneles de `Pc` kW en Papeete, calculada desde el 1 de junio ($t$ en segundos).\n\nLo que la casa no consume carga la batería:\n$$ \\frac{dE}{dt} = P_{pv} - P_m $$\nEn los cables todo está en SI: vatios y julios. Bloquitos los muestra en la unidad escrita en cada bloque, kW y kW·h. El integrador está **limitado** entre 0 y `Emax`: la batería no puede estar ni más que llena ni menos que vacía.',
    ]);
    T(40, 262, 410, TRY, [
      '- Double-cliquez sur la source : sa fenêtre change le site, la date, le ciel — ou la grandeur (vent, température, demande…).\n- « Autre temps » tire d\'autres nuages, avec les mêmes réglages.\n- Avec `Pc = 1.5`, la batterie se vide chaque nuit.\n- Dans cette fenêtre, « 7 jours » règle la durée de la simulation : 604800 s.',
      '- Double-click the source: its window changes the site, the date, the sky — or the quantity (wind, temperature, demand…).\n- “Other weather” draws other clouds, with the same settings.\n- With `Pc = 1.5` the battery runs empty every night.\n- In that window, “7 days” sets the duration of the simulation: 604800 s.',
      '- Doble clic en la fuente: su ventana cambia el sitio, la fecha, el cielo — o la magnitud (viento, temperatura, demanda…).\n- «Otro tiempo» sortea otras nubes, con los mismos ajustes.\n- Con `Pc = 1.5`, la batería se vacía cada noche.\n- En esa ventana, «7 días» ajusta la duración de la simulación: 604800 s.',
    ], { open: false });
    return done();
  }
  function chauffage() {
    const { m, B, W, T, done } = mk(L('Chauffage et météo', 'Heating and weather', 'Calefacción y clima'));
    m.params = al([
      ['% ' + L('Une maison à Montréal, en janvier', 'A house in Montréal, in January', 'Una casa en Montreal, en enero')],
      ['Tc = 20 [°C]', L('consigne', 'set point', 'consigna')],
      ['Δ  = 0.5 [K]', L('demi-largeur de l\'hystérésis', 'half-width of the hysteresis', 'semiancho de la histéresis')],
      ['P  = 6000 [W]', L('puissance de chauffe', 'heating power', 'potencia de calefacción')],
      ['C  = 8e6 [J/K]', L('capacité thermique de la maison', 'heat capacity of the house', 'capacidad térmica de la casa')],
      ['G  = 150 [W/K]', L('pertes vers l\'extérieur', 'losses to the outside', 'pérdidas hacia el exterior')],
      ['T0 = 18 [°C]', L('température au départ', 'temperature at the start', 'temperatura al inicio')],
    ]);
    const te = B('env', { q: 'temp', city: 'montreal', lat: '45.5', cloud: '50', date: '2026-01-10', hour: '0', seed: '1' }, 260, 40, { name: 'T_ext', unit: '°C' });
    const ge = B('gain', { k: 'G' }, 380, 40);
    const c = B('src', { kind: 'constante', C: 'Tc' }, 40, 140, { name: 'Tc', unit: '°C' });
    const s1 = B('sum', { signs: '+-' }, 160, 140, { pos: [180, 270], name: 'e', unit: 'K' });
    const r = B('relay', { uh: 'Δ', ul: '-Δ', yh: '1', yl: '0', init: 'high' }, 260, 140, { name: 'u' });
    const gp = B('gain', { k: 'P' }, 380, 140, { name: 'Pch', unit: 'W' });
    const s2 = B('sum', { signs: '+-+' }, 500, 140, { pos: [180, 270, 90] });
    const gc = B('gain', { k: '1/C' }, 590, 140);
    const it = B('integ', { x0: 'T0' }, 710, 140, { name: 'T', unit: '°C' });
    const f = B('gain', { k: 'G' }, 590, 240, { flip: true });
    W(te, ge); W(ge, s2, 2); W(c, s1, 0); W(s1, r); W(r, gp); W(gp, s2, 0); W(s2, gc); W(gc, it); W(it, f); W(f, s2, 1); W(it, s1, 1, 0, { via: [790, 340] });
    m.plots[0].sigs = [it.id + ':0', te.id + ':0', gp.id + ':0'];
    m.sim.tEnd = '259200';
    T(830, 40, 340, ['Le modèle', 'The model', 'El modelo'], [
      'La température extérieure $T_{ext}$ est une **source météo / énergie** : Montréal, à partir du 10 janvier ($t$ en secondes ; ici trois jours).\n$$ C\\,\\frac{dT}{dt} = P\\,u - G\\,(T - T_{ext}), \\qquad u \\in \\{0,\\,1\\} $$\nLe thermostat allume le chauffage sous $T_c - \\Delta$ et l\'éteint au-dessus de $T_c + \\Delta$. Plus il fait froid dehors, plus il reste allumé longtemps.',
      'The outdoor temperature $T_{ext}$ is a **weather / energy source**: Montréal, from 10 January ($t$ in seconds; three days here).\n$$ C\\,\\frac{dT}{dt} = P\\,u - G\\,(T - T_{ext}), \\qquad u \\in \\{0,\\,1\\} $$\nThe thermostat turns the heating on below $T_c - \\Delta$ and off above $T_c + \\Delta$. The colder it is outside, the longer it stays on.',
      'La temperatura exterior $T_{ext}$ es una **fuente de clima / energía**: Montreal, desde el 10 de enero ($t$ en segundos; aquí tres días).\n$$ C\\,\\frac{dT}{dt} = P\\,u - G\\,(T - T_{ext}), \\qquad u \\in \\{0,\\,1\\} $$\nEl termostato enciende la calefacción por debajo de $T_c - \\Delta$ y la apaga por encima de $T_c + \\Delta$. Cuanto más frío hace afuera, más tiempo queda encendida.',
    ]);
    T(40, 370, 320, TRY, [
      '- Double-cliquez sur $T_{ext}$ : choisissez Papeete, ou le mois de juillet — le chauffage ne s\'allume plus.\n- Mettez `P = 3000` : par grand froid, la maison n\'atteint plus la consigne.\n- Divisez `G` par deux (meilleure isolation) : les cycles s\'allongent.',
      '- Double-click $T_{ext}$: choose Papeete, or the month of July — the heating no longer turns on.\n- Set `P = 3000`: in very cold weather the house no longer reaches the set point.\n- Halve `G` (better insulation): the cycles get longer.',
      '- Doble clic en $T_{ext}$: elija Papeete, o el mes de julio — la calefacción ya no se enciende.\n- Ponga `P = 3000`: con mucho frío, la casa ya no alcanza la consigna.\n- Divida `G` por dos (mejor aislación): los ciclos se alargan.',
    ], { open: false });
    return done();
  }
  function eolien() {
    const { m, B, W, T, done } = mk(L('Parc éolien et demande', 'Wind farm and demand', 'Parque eólico y demanda'));
    m.params = al([
      ['% ' + L('Une petite ville et ses éoliennes, une semaine de janvier', 'A small town and its wind turbines, a week in January', 'Una ciudad pequeña y sus aerogeneradores, una semana de enero')],
      ['N = 3', L('nombre d\'éoliennes de 2 MW', 'number of 2 MW turbines', 'cantidad de aerogeneradores de 2 MW')],
    ]);
    const pd = B('env', { q: 'demand', city: 'paris', lat: '49', cloud: '60', date: '2026-01-10', hour: '0', seed: '1', dem: '5', sens: 'heating' }, 40, 80, { name: 'P_dem', unit: 'MW' });
    const pw = B('env', { q: 'pwind', unit: 'MW', city: 'paris', lat: '49', date: '2026-01-10', hour: '0', seed: '1', mean: '7', rated: '2000' }, 40, 190, { name: 'P_eol', unit: 'MW' });
    const gn = B('gain', { k: 'N' }, 160, 190, { name: 'P_parc', unit: 'MW' });
    const f = B('fn', { f: 'max(u1 - u2, 0)', n: '2' }, 290, 80, { name: 'P_c', unit: 'MW' });
    const it = B('integ', { x0: '0' }, 460, 80, { name: 'E_c', unit: 'MW·h' });
    W(pd, f, 0); W(pw, gn); W(gn, f, 1); W(f, it);
    m.plots[0].sigs = [pd.id + ':0', gn.id + ':0', f.id + ':0', it.id + ':0'];
    m.sim.tEnd = '604800'; m.sim.dt = '60';   // (the gusts last two minutes)
    T(320, 152, 560, ['Ce que le vent ne couvre pas', 'What the wind does not cover', 'Lo que el viento no cubre'], [
      'Deux **sources météo / énergie** : la demande d\'une ville (pointe de 5 MW) et la production d\'une éolienne de 2 MW, multipliée par `N`.\n\nLa centrale d\'appoint fournit ce qui manque, jamais moins que zéro :\n$$ P_c = \\max(P_{dem} - P_{parc},\\ 0), \\qquad P_{parc} = N\\,P_{eol} $$\net son énergie s\'accumule : $E_c = \\int P_c\\,dt$, calculée en joules et affichée en MW·h.',
      'Two **weather / energy sources**: the demand of a town (peak of 5 MW) and the production of a 2 MW wind turbine, multiplied by `N`.\n\nThe backup plant supplies what is missing, never less than zero:\n$$ P_c = \\max(P_{dem} - P_{parc},\\ 0), \\qquad P_{parc} = N\\,P_{eol} $$\nand its energy adds up: $E_c = \\int P_c\\,dt$, computed in joules and shown in MW·h.',
      'Dos **fuentes de clima / energía**: la demanda de una ciudad (pico de 5 MW) y la producción de un aerogenerador de 2 MW, multiplicada por `N`.\n\nLa central de respaldo entrega lo que falta, nunca menos que cero:\n$$ P_c = \\max(P_{dem} - P_{parc},\\ 0), \\qquad P_{parc} = N\\,P_{eol} $$\ny su energía se acumula: $E_c = \\int P_c\\,dt$, calculada en julios y mostrada en MW·h.',
    ]);
    T(40, 262, 260, TRY, [
      '- Balayez `N` de 0 à 6 : l\'énergie d\'appoint baisse, mais de moins en moins — les jours sans vent restent.\n- Double-cliquez sur $P_{eol}$ : un site plus venté (vent moyen 9 m/s), ou « Autre temps ».\n- Dans la fenêtre, « 30 jours » montre un mois entier.',
      '- Sweep `N` from 0 to 6: the backup energy drops, but less and less — the days without wind remain.\n- Double-click $P_{eol}$: a windier site (mean wind 9 m/s), or “Other weather”.\n- In the window, “30 days” shows a whole month.',
      '- Barra `N` de 0 a 6: la energía de respaldo baja, pero cada vez menos — los días sin viento siguen ahí.\n- Doble clic en $P_{eol}$: un sitio más ventoso (viento medio 9 m/s), u «Otro tiempo».\n- En la ventana, «30 días» muestra un mes entero.',
    ], { open: false });
    return done();
  }
  function tropPlein() {
    const { m, B, W, T, done } = mk(L('Réservoir à trop-plein : Si / Sinon', 'Tank with an overflow: If / Else', 'Tanque con rebosadero: Si / Si no'));
    m.params = al([
      ['% ' + L('Un robinet remplit un réservoir ; au-dessus de h_m, l\'eau déborde', 'A tap fills a tank; above h_m the water overflows', 'Una canilla llena un tanque; por encima de h_m, el agua rebosa')],
      ['Q_e = 2 [L/s]', L('débit du robinet, fermé à t = 500 s', 'flow of the tap, closed at t = 500 s', 'caudal de la canilla, cerrada en t = 500 s')],
      ['S   = 0.5 [m²]', L('section du réservoir', 'section of the tank', 'sección del tanque')],
      ['h_m = 0.8 [m]', L('hauteur du trop-plein', 'height of the overflow', 'altura del rebosadero')],
      ['K   = 0.02 [m²/s]', L('débit évacué par mètre d\'eau au-dessus du trop-plein', 'flow drained per metre of water above the overflow', 'caudal evacuado por metro de agua sobre el rebosadero')],
    ]);
    const q = B('src', { kind: 'echelon', t0: '500', before: 'Q_e', after: '0' }, 40, 80, { name: 'q_e', unit: 'm³/s' });
    const s = B('sum', { signs: '+-' }, 160, 80, { pos: [180, 270] });
    const k = B('gain', { k: '1/S' }, 240, 80);
    const h = B('integ', { x0: '0' }, 350, 80, { name: 'h', unit: 'm' });
    const f = B('ifelse', { c1: 'u > h_m', y1: 'K*(u - h_m)', els: '0' }, 290, 180, { flip: true, name: 'q_s', unit: 'm³/s' });
    W(q, s, 0); W(s, k); W(k, h); W(h, f); W(f, s, 1);
    m.plots[0].sigs = [h.id + ':0', q.id + ':0', f.id + ':0'];
    m.sim.tEnd = '800';
    T(470, 50, 380, ['Deux cas', 'Two cases', 'Dos casos'], [
      'L\'eau ne sort que si le niveau dépasse le trop-plein :\n$$ q_s = \\begin{cases} K\\,(h - h_m) & \\text{si } h > h_m \\\\ 0 & \\text{sinon} \\end{cases} $$\net le bilan d\'eau donne le niveau : $S\\,\\dot{h} = q_e - q_s$.\n\nLe niveau monte en ligne droite jusqu\'à $h_m$ (à 200 s), puis s\'arrête à 0,9 m, quand $q_s = q_e$. À 500 s le robinet se ferme : l\'eau redescend jusqu\'au trop-plein.',
      'The water leaves only if the level is above the overflow:\n$$ q_s = \\begin{cases} K\\,(h - h_m) & \\text{if } h > h_m \\\\ 0 & \\text{else} \\end{cases} $$\nand the water balance gives the level: $S\\,\\dot{h} = q_e - q_s$.\n\nThe level rises in a straight line up to $h_m$ (at 200 s), then stops at 0.9 m, when $q_s = q_e$. At 500 s the tap closes: the water goes down to the overflow.',
      'El agua solo sale si el nivel supera el rebosadero:\n$$ q_s = \\begin{cases} K\\,(h - h_m) & \\text{si } h > h_m \\\\ 0 & \\text{si no} \\end{cases} $$\ny el balance de agua da el nivel: $S\\,\\dot{h} = q_e - q_s$.\n\nEl nivel sube en línea recta hasta $h_m$ (a los 200 s) y se detiene en 0,9 m, cuando $q_s = q_e$. A los 500 s la canilla se cierra: el agua baja hasta el rebosadero.',
    ]);
    T(30, 260, 300, TRY, [
      '- Double-cliquez sur le bloc *Si / Sinon* : sa courbe a une couleur par cas.\n- Mettez `K = 0.005` (évacuation étroite) : le niveau vise $h_m + Q_e/K = 1{,}2$ m.\n- Mettez `h_m = 2.5` : le robinet se ferme avant le débordement, et le premier cas ne sert jamais.',
      '- Double-click the *If / Else* block: its curve has one colour per case.\n- Set `K = 0.005` (narrow drain): the level heads for $h_m + Q_e/K = 1.2$ m.\n- Set `h_m = 2.5`: the tap closes before the water overflows, and the first case is never used.',
      '- Doble clic en el bloque *Si / Si no*: su curva tiene un color por caso.\n- Ponga `K = 0.005` (desagüe angosto): el nivel tiende a $h_m + Q_e/K = 1{,}2$ m.\n- Ponga `h_m = 2.5`: la canilla se cierra antes de que el agua rebose, y el primer caso no se usa nunca.',
    ], { open: false });
    return done();
  }
  function butees() {
    const { m, B, W, T, done } = mk(L('Masse entre deux butées : Si / Sinon si / Sinon', 'Mass between two stops: If / Else if / Else', 'Masa entre dos topes: Si / Si no, si / Si no'));
    m.params = al([
      ['% ' + L('Un chariot tenu par un ressort, une butée en caoutchouc dur de chaque côté', 'A cart held by a spring, a hard rubber stop on each side', 'Un carrito sujeto por un resorte, un tope de goma dura de cada lado')],
      ['m   = 1 [kg]', L('masse', 'mass', 'masa')],
      ['c   = 0.6 [N·s/m]', L('amortissement', 'damping', 'amortiguamiento')],
      ['k   = 20 [N/m]', L('raideur du ressort', 'stiffness of the spring', 'rigidez del resorte')],
      ['k_b = 5000 [N/m]', L('raideur des butées', 'stiffness of the stops', 'rigidez de los topes')],
      ['d   = 0.1 [m]', L('distance entre le centre et chaque butée', 'distance from the centre to each stop', 'distancia del centro a cada tope')],
      ['v0  = 1 [m/s]', L('vitesse de lancement', 'launch speed', 'velocidad de lanzamiento')],
    ]);
    const s = B('sum', { signs: '--' }, 160, 80, { pos: [270, 225] });
    const g = B('gain', { k: '1/m' }, 240, 80, { name: 'a', unit: 'm/s²' });
    const iv = B('integ', { x0: 'v0' }, 350, 80, { name: 'v', unit: 'm/s' });
    const ix = B('integ', { x0: '0' }, 470, 80, { name: 'x', unit: 'm' });
    const gc = B('gain', { k: 'c' }, 350, 170, { flip: true });
    const f = B('ifelse', { m: '2', c1: 'u > d', y1: 'k*u + k_b*(u - d)', c2: 'u < -d', y2: 'k*u + k_b*(u + d)', els: 'k*u' }, 340, 260, { flip: true, name: 'F_r', unit: 'N' });
    W(s, g); W(g, iv); W(iv, ix); W(iv, gc); W(ix, f); W(gc, s, 0); W(f, s, 1);
    m.plots[0].sigs = [ix.id + ':0', f.id + ':0'];
    m.sim.tEnd = '5';
    T(590, 40, 380, ['Trois cas', 'Three cases', 'Tres casos'], [
      'Un chariot sur un rail est ramené vers le centre, $x = 0$, par un ressort. À 10 cm de chaque côté, une butée en caoutchouc dur ne pousse que pendant que le chariot l\'écrase. La force de rappel a donc trois cas :\n$$ F_r = \\begin{cases} k\\,x + k_b\\,(x - d) & \\text{si } x > d \\\\ k\\,x + k_b\\,(x + d) & \\text{sinon si } x < -d \\\\ k\\,x & \\text{sinon} \\end{cases} $$\nLe bloc *Si / Sinon* lit les cas de haut en bas et garde le premier qui est vrai. Le mouvement suit $m\\,\\ddot{x} = -c\\,\\dot{x} - F_r$.\n\nÀ $x = 0{,}11$ m, le ressort fait 2,2 N et la butée, écrasée de 1 cm, 50 N : chaque pic de $F_r$ est un choc. Quand le chariot a perdu assez d\'énergie, il ne touche plus les butées et oscille sur son ressort seul.',
      'A cart on a rail is pulled back to the centre, $x = 0$, by a spring. 10 cm away on each side, a hard rubber stop pushes only while the cart is squeezing it. So the restoring force has three cases:\n$$ F_r = \\begin{cases} k\\,x + k_b\\,(x - d) & \\text{if } x > d \\\\ k\\,x + k_b\\,(x + d) & \\text{else if } x < -d \\\\ k\\,x & \\text{else} \\end{cases} $$\nThe *If / Else* block reads the cases from top to bottom and keeps the first one that is true. The motion follows $m\\,\\ddot{x} = -c\\,\\dot{x} - F_r$.\n\nAt $x = 0.11$ m, the spring gives 2.2 N and the stop, squeezed by 1 cm, 50 N: each peak of $F_r$ is an impact. Once the cart has lost enough energy, it no longer touches the stops and swings on its spring alone.',
      'Un resorte lleva un carrito sobre un riel hacia el centro, $x = 0$. A 10 cm de cada lado, un tope de goma dura empuja solo mientras el carrito lo aplasta. La fuerza de retorno tiene entonces tres casos:\n$$ F_r = \\begin{cases} k\\,x + k_b\\,(x - d) & \\text{si } x > d \\\\ k\\,x + k_b\\,(x + d) & \\text{si no, si } x < -d \\\\ k\\,x & \\text{si no} \\end{cases} $$\nEl bloque *Si / Si no* lee los casos de arriba hacia abajo y se queda con el primero que es verdadero. El movimiento sigue $m\\,\\ddot{x} = -c\\,\\dot{x} - F_r$.\n\nEn $x = 0{,}11$ m, el resorte hace 2,2 N y el tope, aplastado 1 cm, 50 N: cada pico de $F_r$ es un choque. Cuando el carrito perdió bastante energía, ya no toca los topes y oscila solo con su resorte.',
    ]);
    T(40, 350, 330, TRY, [
      '- Double-cliquez sur le bloc *Si / Sinon* : la courbe a trois morceaux, et la bande du bas montre quand la masse touche une butée.\n- Mettez `v0 = 0.4` : elle n\'atteint aucune butée, seul « Sinon » sert.\n- Mettez `k_b = 400` : les butées sont molles, le chariot les écrase de plusieurs centimètres et les chocs sont plus longs et moins forts.',
      '- Double-click the *If / Else* block: the curve has three pieces, and the strip at the bottom shows when the mass touches a stop.\n- Set `v0 = 0.4`: it reaches neither stop, only “Else” is used.\n- Set `k_b = 400`: the stops are soft, the cart squeezes them by several centimetres and the impacts are longer and weaker.',
      '- Doble clic en el bloque *Si / Si no*: la curva tiene tres tramos, y la franja de abajo muestra cuándo la masa toca un tope.\n- Ponga `v0 = 0.4`: no llega a ningún tope, solo se usa «Si no».\n- Ponga `k_b = 400`: los topes son blandos, el carrito los aplasta varios centímetros y los choques son más largos y menos fuertes.',
    ], { open: false });
    return done();
  }
  /* Two bodies that collide. Each speed is an integrator reset at the contact; its new value comes by a wire from a
     formula of the two speeds just before (js/blocks.js, integ, rby: 'in'). */
  const chocPar = (m1, m2, v1, cr, more) => al([
    ['% ' + L('Deux masses sur un rail, sans frottement', 'Two masses on a rail, without friction', 'Dos masas sobre un riel, sin rozamiento')],
    ['m1  = ' + m1 + ' [kg]', L('masse 1', 'mass 1', 'masa 1')],
    ['m2  = ' + m2 + ' [kg]', L('masse 2', 'mass 2', 'masa 2')],
    ['V1  = ' + v1 + ' [m/s]', L('vitesse initiale de la masse 1', 'initial speed of mass 1', 'velocidad inicial de la masa 1')],
    ['V2  = 0 [m/s]', L('vitesse initiale de la masse 2', 'initial speed of mass 2', 'velocidad inicial de la masa 2')],
    ['X2  = 1 [m]', L('position initiale de la masse 2 (la masse 1 part de 0)', 'initial position of mass 2 (mass 1 starts from 0)', 'posición inicial de la masa 2 (la masa 1 sale de 0)')],
    ...more,
    ['C_r = 1', cr],
  ]);
  const NV1 = '(m1*u1 + m2*u2 - m2*C_r*(u1 - u2))/(m1 + m2)', NV2 = '(m1*u1 + m2*u2 + m1*C_r*(u1 - u2))/(m1 + m2)';
  function choc() {
    const { m, B, W, T, done } = mk(L('Choc de deux masses', 'Collision of two masses', 'Choque de dos masas'));
    m.params = chocPar(1, 3, 2, L('coefficient de restitution : 1 élastique, 0 les masses restent ensemble', 'coefficient of restitution: 1 elastic, 0 the masses stay together', 'coeficiente de restitución: 1 elástico, 0 las masas quedan juntas'), []);
    const RS = { reset: true, rby: 'in' };
    const a1 = B('src', { kind: 'constante', C: '0' }, 120, 40, { name: 'a1', unit: 'm/s²' });
    const f1 = B('fn', { f: NV1, n: '2' }, 100, 130, { unit: 'm/s' });
    const v1 = B('integ', Object.assign({ x0: 'V1' }, RS), 300, 40, { name: 'v1', unit: 'm/s' });
    const x1 = B('integ', { x0: '0' }, 440, 60, { name: 'x1', unit: 'm' });
    const a2 = B('src', { kind: 'constante', C: '0' }, 120, 280, { name: 'a2', unit: 'm/s²' });
    const f2 = B('fn', { f: NV2, n: '2' }, 100, 370, { unit: 'm/s' });
    const v2 = B('integ', Object.assign({ x0: 'V2' }, RS), 300, 280, { name: 'v2', unit: 'm/s' });
    const x2 = B('integ', { x0: 'X2' }, 440, 300, { name: 'x2', unit: 'm' });
    const s = B('sum', { signs: '+-' }, 550, 190, { flip: true, pos: [90, 270], unit: 'm' });
    W(a1, v1, 0); W(v1, x1); W(a2, v2, 0); W(v2, x2); W(x1, s, 0); W(x2, s, 1);
    W(s, v1, 1, 0, { via: [270] }); W(s, v2, 1, 0, { via: [270] }); W(f1, v1, 2, 0, { via: [230] }); W(f2, v2, 2, 0, { via: [230] });
    // the two speeds go round to the formulas: v1 above, v2 below
    const up = { via: [390, 0, 70] }, dn = { via: [390, 460, 50] };
    W(v1, f1, 0, 0, up); W(v1, f2, 0, 0, up); W(v2, f1, 1, 0, dn); W(v2, f2, 1, 0, dn);
    m.plots[0].sigs = [x1.id + ':0', x2.id + ':0', v1.id + ':0', v2.id + ':0'];
    m.sim.tEnd = '1.5';
    T(660, 20, 400, ['Un choc instantané', 'An instantaneous collision', 'Un choque instantáneo'], [
      'La masse 1 rattrape la masse 2, immobile. Quand $x_1 - x_2$ devient positif, elles se touchent : l\'entrée ↺ des deux intégrateurs de vitesse reçoit ce signal, et chaque vitesse **saute** à sa nouvelle valeur :\n$$ v_1^+ = \\frac{m_1 v_1 + m_2 v_2 - m_2 C_r\\,(v_1 - v_2)}{m_1 + m_2} $$\n$$ v_2^+ = \\frac{m_1 v_1 + m_2 v_2 + m_1 C_r\\,(v_1 - v_2)}{m_1 + m_2} $$\nLes deux blocs *Fonction* calculent ces formules avec les vitesses juste avant le choc, et les envoient à l\'entrée « val ».\n\nIci, $v_1$ passe de 2 à −1 m/s et $v_2$ de 0 à 1 m/s : la quantité de mouvement (2 kg·m/s) et l\'énergie (2 J) sont conservées.',
      'Mass 1 catches up with mass 2, at rest. When $x_1 - x_2$ becomes positive, they touch: the input ↺ of the two speed integrators receives this signal, and each speed **jumps** to its new value:\n$$ v_1^+ = \\frac{m_1 v_1 + m_2 v_2 - m_2 C_r\\,(v_1 - v_2)}{m_1 + m_2} $$\n$$ v_2^+ = \\frac{m_1 v_1 + m_2 v_2 + m_1 C_r\\,(v_1 - v_2)}{m_1 + m_2} $$\nThe two *Function* blocks compute these formulas with the speeds just before the collision, and send them to the input “val”.\n\nHere $v_1$ goes from 2 to −1 m/s and $v_2$ from 0 to 1 m/s: the momentum (2 kg·m/s) and the energy (2 J) are conserved.',
      'La masa 1 alcanza a la masa 2, que está quieta. Cuando $x_1 - x_2$ se vuelve positivo, se tocan: la entrada ↺ de los dos integradores de velocidad recibe esa señal, y cada velocidad **salta** a su nuevo valor:\n$$ v_1^+ = \\frac{m_1 v_1 + m_2 v_2 - m_2 C_r\\,(v_1 - v_2)}{m_1 + m_2} $$\n$$ v_2^+ = \\frac{m_1 v_1 + m_2 v_2 + m_1 C_r\\,(v_1 - v_2)}{m_1 + m_2} $$\nLos dos bloques *Función* calculan estas fórmulas con las velocidades justo antes del choque, y las envían a la entrada «val».\n\nAquí $v_1$ pasa de 2 a −1 m/s y $v_2$ de 0 a 1 m/s: la cantidad de movimiento (2 kg·m/s) y la energía (2 J) se conservan.',
    ]);
    T(100, 510, 400, TRY, [
      '- Mettez `m2 = 1` : à masses égales, la première s\'arrête et la seconde part à sa vitesse.\n- Mettez `C_r = 0` : elles repartent ensemble, et une partie de l\'énergie est perdue.\n- Mettez `V2 = -1` : elles se rencontrent plus tôt, de face.',
      '- Set `m2 = 1`: with equal masses, the first one stops and the second one leaves at its speed.\n- Set `C_r = 0`: they leave together, and part of the energy is lost.\n- Set `V2 = -1`: they meet earlier, head-on.',
      '- Ponga `m2 = 1`: con masas iguales, la primera se detiene y la segunda sale con su velocidad.\n- Ponga `C_r = 0`: salen juntas, y se pierde una parte de la energía.\n- Ponga `V2 = -1`: se encuentran antes, de frente.',
    ], { open: false });
    return done();
  }
  function chocMur() {
    const { m, B, W, T, done } = mk(L('Deux masses et un mur : combien de chocs ?', 'Two masses and a wall: how many collisions?', 'Dos masas y una pared: ¿cuántos choques?'));
    m.params = chocPar(16, 1, 1, L('coefficient de restitution : 1 élastique, moins de 1 chaque choc perd de l\'énergie', 'coefficient of restitution: 1 elastic, below 1 each collision loses energy', 'coeficiente de restitución: 1 elástico, menos de 1 cada choque pierde energía'), [['D   = 2 [m]', L('position du mur', 'position of the wall', 'posición de la pared')]]);
    const RS = { reset: true, rby: 'in' };
    const a1 = B('src', { kind: 'constante', C: '0' }, 120, 40, { name: 'a1', unit: 'm/s²' });
    const f1 = B('fn', { f: NV1, n: '2' }, 100, 130, { unit: 'm/s' });
    const v1 = B('integ', Object.assign({ x0: 'V1' }, RS), 300, 40, { name: 'v1', unit: 'm/s' });
    const x1 = B('integ', { x0: '0' }, 440, 60, { name: 'x1', unit: 'm' });
    const a2 = B('src', { kind: 'constante', C: '0' }, 120, 300, { name: 'a2', unit: 'm/s²' });
    // the small mass: hit by the big one if this contact is the closer of the two, by the wall otherwise
    const f2 = B('ifelse', { n: '4', c1: 'u3 > u4', y1: NV2, els: '-C_r*u2' }, 80, 390, { unit: 'm/s' });
    const v2 = B('integ', Object.assign({ x0: 'V2' }, RS), 300, 300, { name: 'v2', unit: 'm/s' });
    const x2 = B('integ', { x0: 'X2' }, 440, 320, { name: 'x2', unit: 'm' });
    const s = B('sum', { signs: '+-' }, 550, 180, { flip: true, pos: [90, 270], name: 'c12', unit: 'm' });
    const p = B('fn', { f: 'u - D' }, 620, 320, { name: 'c_2p', unit: 'm' });
    const mx = B('minmax', { op: 'max' }, 440, 230, { flip: true, unit: 'm' });
    const z = B('src', { kind: 'constante', C: '0' }, 450, 420);
    const N = B('integ', { x0: '0', reset: true, rv: 'N + 1' }, 580, 420, { name: 'N' });
    W(a1, v1, 0); W(v1, x1); W(a2, v2, 0); W(v2, x2); W(x1, s, 0); W(x2, s, 1); W(x2, p);
    W(s, v1, 1, 0, { via: [270] }); W(f1, v1, 2, 0, { via: [230] }); W(mx, v2, 1, 0, { via: [270] }); W(f2, v2, 2, 0, { via: [230] });
    W(s, mx, 0, 0, { via: [530] }); W(p, mx, 1, 0, { via: [700, 270, 520] });
    const up = { via: [390, 0, 50] }, dn = { via: [390, 540, 30] };
    W(v1, f1, 0, 0, up); W(v1, f2, 0, 0, up); W(v2, f1, 1, 0, dn); W(v2, f2, 1, 0, dn);
    W(s, f2, 2, 0, { via: [40] }); W(p, f2, 3, 0, { via: [700, 520, 50] });
    W(z, N, 0); W(mx, N, 1, 0, { via: [420, 490, 560] });
    m.plots[0].sigs = [x1.id + ':0', x2.id + ':0', v1.id + ':0', v2.id + ':0', N.id + ':0'];
    m.sim.tEnd = '4';
    T(740, 0, 420, ['Le mur et le compteur', 'The wall and the counter', 'La pared y el contador'], [
      'La grosse masse 1 pousse la petite masse 2, immobile, vers un mur en $x = D$. La petite rebondit sur le mur, revient, retape la grosse, et ainsi de suite, de plus en plus vite, jusqu\'à ce que la grosse reparte en arrière.\n\nLa vitesse $v_1$ ne change qu\'au contact des deux masses ($c_{12} = x_1 - x_2$ devient positif). La vitesse $v_2$ change aussi au mur ($c_{2p} = x_2 - D$ devient positif) : le bloc *max* réunit les deux événements, et le bloc *Si / Sinon* choisit la nouvelle vitesse :\n$$ v_2^+ = \\begin{cases} \\text{formule du choc} & \\text{si } c_{12} > c_{2p} \\\\ -C_r\\,v_2 & \\text{sinon (mur)} \\end{cases} $$\n$N$ compte les chocs : c\'est un intégrateur d\'entrée nulle, qui passe à `x + 1` à chaque événement. Ici, 12 chocs.',
      'The big mass 1 pushes the small mass 2, at rest, towards a wall at $x = D$. The small one bounces off the wall, comes back, hits the big one again, and so on, faster and faster, until the big one goes back.\n\nThe speed $v_1$ changes only when the two masses touch ($c_{12} = x_1 - x_2$ becomes positive). The speed $v_2$ also changes at the wall ($c_{2p} = x_2 - D$ becomes positive): the *max* block brings the two events together, and the *If / Else* block chooses the new speed:\n$$ v_2^+ = \\begin{cases} \\text{collision formula} & \\text{if } c_{12} > c_{2p} \\\\ -C_r\\,v_2 & \\text{else (wall)} \\end{cases} $$\n$N$ counts the collisions: it is an integrator with a zero input, which goes to `x + 1` at each event. Here, 12 collisions.',
      'La masa grande 1 empuja a la masa pequeña 2, que está quieta, hacia una pared en $x = D$. La pequeña rebota en la pared, vuelve, choca otra vez con la grande, y así cada vez más rápido, hasta que la grande retrocede.\n\nLa velocidad $v_1$ cambia solo cuando las dos masas se tocan ($c_{12} = x_1 - x_2$ se vuelve positivo). La velocidad $v_2$ cambia también en la pared ($c_{2p} = x_2 - D$ se vuelve positivo): el bloque *max* reúne los dos eventos, y el bloque *Si / Si no* elige la nueva velocidad:\n$$ v_2^+ = \\begin{cases} \\text{fórmula del choque} & \\text{si } c_{12} > c_{2p} \\\\ -C_r\\,v_2 & \\text{si no (pared)} \\end{cases} $$\n$N$ cuenta los choques: es un integrador con entrada nula, que pasa a `x + 1` en cada evento. Aquí, 12 choques.',
    ]);
    T(80, 590, 420, TRY, [
      '- Mettez `m1 = 1` : masses égales, 3 chocs.\n- Mettez `m1 = 100` : 31 chocs. Puis `m1 = 10000`, avec une durée de 10 s : 314 chocs. Ce sont les chiffres de $\\pi$ !\n- Changez `V1` : les chocs viennent plus tôt ou plus tard, mais leur nombre reste le même.\n- Mettez `C_r = 0.9` : chaque choc perd de l\'énergie.',
      '- Set `m1 = 1`: equal masses, 3 collisions.\n- Set `m1 = 100`: 31 collisions. Then `m1 = 10000`, with a duration of 10 s: 314 collisions. These are the digits of $\\pi$!\n- Change `V1`: the collisions come earlier or later, but their number stays the same.\n- Set `C_r = 0.9`: each collision loses energy.',
      '- Ponga `m1 = 1`: masas iguales, 3 choques.\n- Ponga `m1 = 100`: 31 choques. Luego `m1 = 10000`, con una duración de 10 s: 314 choques. ¡Son las cifras de $\\pi$!\n- Cambie `V1`: los choques llegan antes o después, pero su número sigue igual.\n- Ponga `C_r = 0.9`: cada choque pierde energía.',
    ], { open: false });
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
    { id: 'batterie', build: batterie, title: () => L('Batterie solaire', 'Solar battery', 'Batería solar'), desc: () => L('Une source météo / énergie : la production de panneaux à Papeete, moins la consommation, charge une batterie limitée. Trois jours, en secondes.', 'A weather / energy source: the production of panels in Papeete, minus the consumption, charges a limited battery. Three days, in seconds.', 'Una fuente de clima / energía: la producción de paneles en Papeete, menos el consumo, carga una batería limitada. Tres días, en segundos.') },
    { id: 'chauffage', build: chauffage, title: () => L('Chauffage et météo', 'Heating and weather', 'Calefacción y clima'), desc: () => L('La température extérieure de Montréal en janvier, par une source météo : un thermostat tient la maison à 20 °C, et travaille plus quand il gèle.', 'The outdoor temperature of Montréal in January, from a weather source: a thermostat keeps the house at 20 °C, and works harder when it freezes.', 'La temperatura exterior de Montreal en enero, con una fuente de clima: un termostato mantiene la casa a 20 °C, y trabaja más cuando hiela.') },
    { id: 'eolien', build: eolien, title: () => L('Parc éolien et demande', 'Wind farm and demand', 'Parque eólico y demanda'), desc: () => L('La demande d\'une ville et la production de N éoliennes sur une semaine : ce qu\'une centrale d\'appoint doit fournir, et son énergie.', 'The demand of a town and the production of N wind turbines over a week: what a backup plant must supply, and its energy.', 'La demanda de una ciudad y la producción de N aerogeneradores en una semana: lo que debe entregar una central de respaldo, y su energía.') },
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
    { id: 'tropplein', build: tropPlein, title: () => L('Réservoir à trop-plein : Si / Sinon', 'Tank with an overflow: If / Else', 'Tanque con rebosadero: Si / Si no'), desc: () => L('Deux cas : au-dessus du trop-plein l\'eau s\'évacue, sinon rien ne sort. Le niveau monte en ligne droite, puis se stabilise.', 'Two cases: above the overflow the water drains, else nothing leaves. The level rises in a straight line, then settles.', 'Dos casos: por encima del rebosadero el agua se evacua, si no, nada sale. El nivel sube en línea recta y luego se estabiliza.') },
    { id: 'butees', build: butees, title: () => L('Masse entre deux butées : Si / Sinon si / Sinon', 'Mass between two stops: If / Else if / Else', 'Masa entre dos topes: Si / Si no, si / Si no'), desc: () => L('Trois cas : butée de droite, butée de gauche, ou le ressort seul. La masse rebondit, puis oscille sans plus toucher.', 'Three cases: the right stop, the left stop, or the spring alone. The mass bounces, then swings without touching any more.', 'Tres casos: tope derecho, tope izquierdo o el resorte solo. La masa rebota y luego oscila sin volver a tocar.') },
    { id: 'choc', build: choc, title: () => L('Choc de deux masses', 'Collision of two masses', 'Choque de dos masas'), desc: () => L('Un contact instantané : les deux vitesses sautent en même temps, chacune calculée avec les deux d\'avant.', 'An instantaneous contact: the two speeds jump together, each computed from the two before.', 'Un contacto instantáneo: las dos velocidades saltan a la vez, cada una calculada con las dos de antes.') },
    { id: 'chocmur', build: chocMur, title: () => L('Deux masses et un mur : combien de chocs ?', 'Two masses and a wall: how many collisions?', 'Dos masas y una pared: ¿cuántos choques?'), desc: () => L('Une grosse masse pousse une petite contre un mur : elle rebondit entre les deux, de plus en plus vite. Un compteur compte les chocs.', 'A big mass pushes a small one against a wall: it bounces between the two, faster and faster. A counter counts the collisions.', 'Una masa grande empuja a una pequeña contra una pared: rebota entre las dos, cada vez más rápido. Un contador cuenta los choques.') },
    { id: 'buck', build: buck, title: () => L('Convertisseur buck avec PID', 'Buck converter with PID', 'Convertidor buck con PID'), desc: () => L('Un hacheur abaisseur découpe à 100 kHz une tension d\'entrée qui saute de 6 à 30 V ; un PID garde la sortie à 5 V, même quand la charge double. Le calcul prend quelques secondes.', 'A step-down converter switches at 100 kHz an input voltage that jumps between 6 and 30 V; a PID keeps the output at 5 V, even when the load doubles. The computation takes a few seconds.', 'Un convertidor reductor conmuta a 100 kHz una tensión de entrada que salta entre 6 y 30 V; un PID mantiene la salida en 5 V, aun cuando la carga se duplica. El cálculo tarda unos segundos.') },
    { id: 'cascade', build: cascade, title: () => L('Cascade de réservoirs : sous-systèmes', 'Cascade of tanks: subsystems', 'Cascada de tanques: subsistemas'), desc: () => L('Trois réservoirs dans des boîtes : deux sont liées et partagent leur intérieur, la troisième est indépendante et a été modifiée.', 'Three tanks in boxes: two are linked and share their interior, the third is independent and was modified.', 'Tres tanques en cajas: dos están enlazadas y comparten su interior, la tercera es independiente y fue modificada.') },
  ];
  /* The examples by topic, in the order of the window (its texts: ext_<id> in js/i18n.js). An example belongs to one
     topic; tests/examples.test.js checks that none is left out. */
  const TOPICS = [
    { id: 'meca', icon: '⚙️', keys: ['msd', 'ressort', 'pendule', 'frottement', 'deuxblocs', 'deuxmasses', 'choc', 'chocmur'] },
    { id: 'elec', icon: '⚡', keys: ['rc', 'diode', 'contrereaction', 'moteur', 'buck'] },
    { id: 'therm', icon: '🌡️', keys: ['cafe', 'maison', 'thermostat'] },
    { id: 'ener', icon: '☀️', keys: ['batterie', 'chauffage', 'eolien'] },
    { id: 'fluid', icon: '💧', keys: ['communicants', 'reservoir', 'niveau', 'cascade'] },
    { id: 'filt', icon: '〰️', keys: ['passebas', 'passebas2', 'passebande', 'bruit'] },
    { id: 'regul', icon: '🎯', keys: ['pi', 'tempsmort', 'echantillonne'] },
    { id: 'eq', icon: '📐', keys: ['ss', 'transfert', 'recurrence', 'proies', 'tropplein', 'butees'] },
  ];
  BQ.examples = { list: () => LIST, topics: TOPICS };
  if (typeof module !== 'undefined' && module.exports) module.exports = BQ;
})(typeof window !== 'undefined' ? window : globalThis);
