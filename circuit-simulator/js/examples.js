/* Example circuits.  Coordinates are grid units; see components.js for the terminal positions. */
(function (root) {
  'use strict';
  const DCS = root.DCS;

  function make(spec) {
    let k = 0;
    // (an 8th item: in diagonal, an eighth of a turn more; electrotechnics sheets)
    const comps = spec.c.map(([type, name, x, y, rot, props, flip, diag]) => Object.assign({
      id: 'c' + (++k), type, name: name || '', x, y, rot: rot || 0, flip: !!flip,
      props: Object.assign(DCS.comp.defaults(type), props || {})
    }, diag ? { diag: true } : {}));
    const wires = [];
    for (const path of spec.w) for (let i = 0; i + 1 < path.length; i++) {
      wires.push({ id: 'w' + (++k), x1: path[i][0], y1: path[i][1], x2: path[i + 1][0], y2: path[i + 1][1] });
    }
    const out = { comps, wires };
    if (spec.load) out.thevLoad = comps.find(c => c.name === spec.load).id;
    // named nodes: [x, y, name] (a point of the node)
    // (tag: the name is drawn on the circuit as a flag, always, also while the values are hidden in a quiz)
    if (spec.n) out.nodeNames = spec.n.map(([x, y, name]) => ({ x, y, name, tag: true }));
    // a plot ready with the example: sw = { y: [[name, quantity]], x: [name, key, from, to] (optional), t: 1 (against time) }
    if (spec.sw) {
      const id = (name) => comps.find(c => c.name === name).id;
      out.sweep = { x: spec.sw.x ? { id: id(spec.sw.x[0]), key: spec.sw.x[1], from: spec.sw.x[2], to: spec.sw.x[3], log: false } : null, ys: spec.sw.y.map(([name, q], c) => ({ id: id(name), q, c })) };
      if (spec.sw.t) out.sweep.t = 1;
      // (an electrotechnics sheet: the views shown, « t » time, « p » phasors, « r » triangles; js/sweep.js)
      if (spec.sw.pv) out.sweep.pv = spec.sw.pv;
    }
    // capacitors, inductors: steady state rather than transient (ss), the length of time shown (tz, tzs)
    if (spec.sim) out.sim = Object.assign({}, spec.sim);
    // a digital sheet (logic blocks), with its timing diagram open (chrono)
    if (spec.kind) { out.kind = spec.kind; if (spec.chrono) out.chrono = 1; if (spec.radix) out.radix = spec.radix; }
    // an electrotechnics sheet: its network (phase / line voltage, frequency)
    if (spec.ac) out.ac = Object.assign({}, spec.ac);
    // Text blocks that explain the circuit (js/notes.js): [x, y, width, title, text, 1 = it opens folded], the
    // title and the text in the three languages
    if (spec.tn) out.notes = spec.tn.map(([x, y, w, title, text, folded]) => Object.assign({ id: 'n' + (++k), x, y, w, title, text }, folded ? { open: false } : {}));
    return out;
  }

  const TRY = { fr: 'À essayer', en: 'To try', es: 'Para probar' };
  const L = {
    divider: {
      t: { en: 'Voltage divider with meters', fr: 'Diviseur de tension avec appareils de mesure', es: 'Divisor de tensión con instrumentos' },
      d: { en: 'Series circuit: the ammeter is in series, the voltmeter in parallel.', fr: 'Circuit série : l’ampèremètre est en série, le voltmètre en parallèle.', es: 'Circuito serie: el amperímetro va en serie, el voltímetro en paralelo.' },
      s: {
        c: [['vsource', 'V1', 0, 4, 1, { V: 12 }], ['ammeter', 'AM1', 4, 0, 0], ['resistor', 'R1', 10, 0, 0, { R: 1000 }],
          ['resistor', 'R2', 14, 4, 1, { R: 2000 }], ['voltmeter', 'VM1', 18, 4, 1], ['ground', '', 8, 8, 0]],
        w: [[[0, 2], [0, 0], [2, 0]], [[6, 0], [8, 0]], [[12, 0], [14, 0], [14, 2]], [[14, 0], [18, 0], [18, 2]],
          [[0, 6], [0, 8], [18, 8], [18, 6]], [[14, 6], [14, 8]]],
        tn: [[0, 11, 300, { fr: 'Diviseur de tension', en: 'Voltage divider', es: 'Divisor de tensión' }, {
          fr: 'Les deux résistances sont en **série** : le même courant les traverse.\n$$ I = \\frac{V_1}{R_1+R_2} = 4\\ \\text{mA} $$\nLa tension se partage en proportion des résistances :\n$$ V_{R2} = V_1\\,\\frac{R_2}{R_1+R_2} = 8\\ \\text{V} $$',
          en: 'The two resistors are in **series**: the same current flows through both.\n$$ I = \\frac{V_1}{R_1+R_2} = 4\\ \\text{mA} $$\nThe voltage is shared in proportion to the resistances:\n$$ V_{R2} = V_1\\,\\frac{R_2}{R_1+R_2} = 8\\ \\text{V} $$',
          es: 'Las dos resistencias están en **serie**: las atraviesa la misma corriente.\n$$ I = \\frac{V_1}{R_1+R_2} = 4\\ \\text{mA} $$\nLa tensión se reparte en proporción a las resistencias:\n$$ V_{R2} = V_1\\,\\frac{R_2}{R_1+R_2} = 8\\ \\text{V} $$' }],
        [15, 11, 260, TRY, {
          fr: '- Changez $R_2$ : $V_{R2}$ suit la formule.\n- Avec $R_1 = R_2$, la tension se partage en deux.\n- L\'ampèremètre est en **série**, le voltmètre en **parallèle** de $R_2$.',
          en: '- Change $R_2$: $V_{R2}$ follows the formula.\n- With $R_1 = R_2$ the voltage is halved.\n- The ammeter is in **series**, the voltmeter in **parallel** with $R_2$.',
          es: '- Cambie $R_2$: $V_{R2}$ sigue la fórmula.\n- Con $R_1 = R_2$ la tensión se reparte en dos.\n- El amperímetro va en **serie**, el voltímetro en **paralelo** con $R_2$.' }, 1]]
      }
    },
    mesh: {
      t: { en: 'Two sources, three resistors', fr: 'Deux sources, trois résistances', es: 'Dos fuentes, tres resistencias' },
      d: { en: 'Classic exercise for nodal / mesh analysis and superposition. Turn on P to see which source delivers power.', fr: 'Exercice classique d’analyse nodale / par mailles et de superposition. Activez P pour voir quelle source fournit de la puissance.', es: 'Ejercicio clásico de análisis nodal / de mallas y superposición. Active P para ver qué fuente entrega potencia.' },
      s: {
        c: [['vsource', 'V1', 0, 4, 1, { V: 10 }], ['resistor', 'R1', 4, 0, 0, { R: 1000 }], ['resistor', 'R3', 8, 4, 1, { R: 3000 }],
          ['resistor', 'R2', 12, 0, 0, { R: 2000 }], ['vsource', 'V2', 16, 4, 1, { V: 5 }], ['ground', '', 4, 8, 0]],
        w: [[[0, 2], [0, 0], [2, 0]], [[6, 0], [10, 0]], [[8, 0], [8, 2]], [[14, 0], [16, 0], [16, 2]],
          [[0, 6], [0, 8], [16, 8], [16, 6]], [[8, 6], [8, 8]]],
        tn: [[0, 11, 320, { fr: 'Loi des nœuds', en: 'Node equation', es: 'Ley de nodos' }, {
          fr: 'Une seule inconnue : $V_A$, la tension du nœud en haut de $R_3$. La somme des courants qui y arrivent est nulle :\n$$ \\frac{V_1 - V_A}{R_1} + \\frac{V_2 - V_A}{R_2} = \\frac{V_A}{R_3} $$\n$$ V_A \\approx 6{,}82\\ \\text{V} $$\nD\'où 3,18 mA dans $R_1$, 2,27 mA dans $R_3$ et 0,91 mA dans $R_2$, qui **entre** dans $V_2$ : cette source reçoit de la puissance.',
          en: 'A single unknown: $V_A$, the voltage of the node on top of $R_3$. The currents that reach it add up to zero:\n$$ \\frac{V_1 - V_A}{R_1} + \\frac{V_2 - V_A}{R_2} = \\frac{V_A}{R_3} $$\n$$ V_A \\approx 6.82\\ \\text{V} $$\nHence 3.18 mA in $R_1$, 2.27 mA in $R_3$ and 0.91 mA in $R_2$, which flows **into** $V_2$: that source receives power.',
          es: 'Una sola incógnita: $V_A$, la tensión del nodo de arriba de $R_3$. Las corrientes que llegan a él suman cero:\n$$ \\frac{V_1 - V_A}{R_1} + \\frac{V_2 - V_A}{R_2} = \\frac{V_A}{R_3} $$\n$$ V_A \\approx 6{,}82\\ \\text{V} $$\nDe ahí 3,18 mA en $R_1$, 2,27 mA en $R_3$ y 0,91 mA en $R_2$, que **entra** en $V_2$: esa fuente recibe potencia.' }],
        [16, 11, 260, TRY, {
          fr: '- Avec **P** activé : $V_1$ fournit 31,8 mW, $V_2$ en reçoit 4,5 mW.\n- Superposition : mettez $V_2$ à 0 et lisez $V_A$ (5,45 V), puis $V_1$ seule à 0 (1,36 V). La somme redonne 6,82 V.\n- Montez $V_2$ au-dessus de 7,5 V : elle se met à fournir à son tour.',
          en: '- With **P** on: $V_1$ delivers 31.8 mW, $V_2$ receives 4.5 mW.\n- Superposition: set $V_2$ to 0 and read $V_A$ (5.45 V), then $V_1$ alone to 0 (1.36 V). The sum gives 6.82 V again.\n- Raise $V_2$ above 7.5 V: it starts to deliver power too.',
          es: '- Con **P** activado: $V_1$ entrega 31,8 mW, $V_2$ recibe 4,5 mW.\n- Superposición: ponga $V_2$ en 0 y lea $V_A$ (5,45 V); después solo $V_1$ en 0 (1,36 V). La suma da otra vez 6,82 V.\n- Suba $V_2$ por encima de 7,5 V: pasa a entregar potencia también.' }, 1]]
      },
      show: { p: true }
    },
    bridge: {
      t: { en: 'Wheatstone bridge', fr: 'Pont de Wheatstone', es: 'Puente de Wheatstone' },
      d: { en: 'Unbalanced bridge: the ammeter reads the current across it. Try R4 = 1 kΩ to balance it. Thévenin seen by the ammeter is already computed.', fr: 'Pont déséquilibré : l’ampèremètre mesure le courant qui le traverse. Essayez R4 = 1 kΩ pour l’équilibrer. Le Thévenin vu par l’ampèremètre est déjà calculé.', es: 'Puente desequilibrado: el amperímetro mide la corriente que lo atraviesa. Pruebe R4 = 1 kΩ para equilibrarlo. El Thévenin visto por el amperímetro ya está calculado.' },
      s: {
        c: [['vsource', 'V1', 0, 6, 1, { V: 10 }], ['resistor', 'R1', 6, 4, 1, { R: 1000 }], ['resistor', 'R2', 6, 10, 1, { R: 1000 }],
          ['resistor', 'R3', 16, 4, 1, { R: 1000 }], ['resistor', 'R4', 16, 10, 1, { R: 1500 }], ['ammeter', 'AM1', 11, 7, 0], ['ground', '', 3, 14, 0]],
        w: [[[0, 4], [0, 0], [16, 0], [16, 2]], [[6, 0], [6, 2]], [[6, 6], [6, 8]], [[16, 6], [16, 8]],
          [[0, 8], [0, 14], [16, 14], [16, 12]], [[6, 12], [6, 14]], [[6, 7], [9, 7]], [[13, 7], [16, 7]]],
        load: 'AM1',
        tn: [[0, 17, 320, { fr: 'Pont de Wheatstone', en: 'Wheatstone bridge', es: 'Puente de Wheatstone' }, {
          fr: 'Le pont est **équilibré**, et l\'ampèremètre lit zéro, quand $R_1 R_4 = R_2 R_3$. Avec $R_4 = 1{,}5\\ \\text{k}\\Omega$, il ne l\'est pas.\nThévenin vu par l\'ampèremètre : à vide, les deux diviseurs donnent 6 V à droite et 5 V à gauche, soit $E_{Th} = 1\\ \\text{V}$, et\n$$ R_{Th} = R_1 \\parallel R_2 + R_3 \\parallel R_4 = 1{,}1\\ \\text{k}\\Omega $$\n$$ I = \\frac{E_{Th}}{R_{Th}} \\approx 0{,}91\\ \\text{mA} $$',
          en: 'The bridge is **balanced**, and the ammeter reads zero, when $R_1 R_4 = R_2 R_3$. With $R_4 = 1.5\\ \\text{k}\\Omega$ it is not.\nThévenin seen by the ammeter: open circuit, the two dividers give 6 V on the right and 5 V on the left, so $V_{Th} = 1\\ \\text{V}$, and\n$$ R_{Th} = R_1 \\parallel R_2 + R_3 \\parallel R_4 = 1.1\\ \\text{k}\\Omega $$\n$$ I = \\frac{V_{Th}}{R_{Th}} \\approx 0.91\\ \\text{mA} $$',
          es: 'El puente está **equilibrado**, y el amperímetro marca cero, cuando $R_1 R_4 = R_2 R_3$. Con $R_4 = 1{,}5\\ \\text{k}\\Omega$ no lo está.\nThévenin visto por el amperímetro: en vacío, los dos divisores dan 6 V a la derecha y 5 V a la izquierda, o sea $E_{Th} = 1\\ \\text{V}$, y\n$$ R_{Th} = R_1 \\parallel R_2 + R_3 \\parallel R_4 = 1{,}1\\ \\text{k}\\Omega $$\n$$ I = \\frac{E_{Th}}{R_{Th}} \\approx 0{,}91\\ \\text{mA} $$' }],
        [16, 17, 260, TRY, {
          fr: '- $R_4 = 1\\ \\text{k}\\Omega$ : le pont est équilibré, le courant de l\'ampèremètre s\'annule.\n- L\'onglet **Thévenin et Réq** donne $E_{Th}$ et $R_{Th}$ vus par l\'ampèremètre.\n- Changez $V_1$ : un pont équilibré le reste, quelle que soit la source.',
          en: '- $R_4 = 1\\ \\text{k}\\Omega$: the bridge is balanced, the ammeter current falls to zero.\n- The **Thévenin & Req** tab gives $V_{Th}$ and $R_{Th}$ seen by the ammeter.\n- Change $V_1$: a balanced bridge stays balanced, whatever the source.',
          es: '- $R_4 = 1\\ \\text{k}\\Omega$: el puente queda equilibrado, la corriente del amperímetro se anula.\n- La pestaña **Thévenin y Req** da $E_{Th}$ y $R_{Th}$ vistos por el amperímetro.\n- Cambie $V_1$: un puente equilibrado sigue equilibrado, sea cual sea la fuente.' }, 1]]
      }
    },
    thevenin: {
      t: { en: 'Thévenin equivalent of a network', fr: 'Équivalent de Thévenin d’un réseau', es: 'Equivalente de Thévenin de una red' },
      d: { en: 'Thévenin and Norton equivalents seen by the load RL (V and I sources, resistors). Check: VTh = 11.6 V, RTh = 4.4 kΩ.', fr: 'Équivalents de Thévenin et de Norton vus par la charge RL (sources V et I, résistances). Vérification : ETh = 11,6 V, RTh = 4,4 kΩ.', es: 'Equivalentes de Thévenin y Norton vistos por la carga RL (fuentes V e I, resistencias). Verificación: VTh = 11,6 V, RTh = 4,4 kΩ.' },
      s: {
        c: [['vsource', 'V1', 0, 5, 1, { V: 12 }], ['resistor', 'R1', 4, 1, 0, { R: 4000 }], ['resistor', 'R2', 9, 5, 1, { R: 6000 }],
          ['resistor', 'R3', 14, 1, 0, { R: 2000 }], ['isource', 'I1', 19, 5, 3, { I: 1e-3 }], ['resistor', 'RL', 26, 5, 1, { R: 3000 }], ['ground', '', 4, 9, 0]],
        w: [[[0, 3], [0, 1], [2, 1]], [[6, 1], [12, 1]], [[9, 1], [9, 3]], [[16, 1], [26, 1], [26, 3]], [[19, 1], [19, 3]],
          [[0, 7], [0, 9], [26, 9], [26, 7]], [[9, 7], [9, 9]], [[19, 7], [19, 9]]],
        load: 'RL',
        tn: [[0, 12.5, 340, { fr: 'Thévenin vu par RL', en: 'Thévenin seen by RL', es: 'Thévenin visto por RL' }, {
          fr: 'Vu de la charge $R_L$, le reste du réseau se réduit à une source $E_{Th}$ en série avec $R_{Th}$.\n- $R_{Th}$, sources éteintes : $R_3 + R_1 \\parallel R_2 = 2 + 2{,}4 = 4{,}4\\ \\text{k}\\Omega$\n- $E_{Th}$, à vide, par superposition : $7{,}2 + 1\\ \\text{mA} \\cdot 4{,}4\\ \\text{k}\\Omega = 11{,}6\\ \\text{V}$\n$$ I_L = \\frac{E_{Th}}{R_{Th}+R_L} \\approx 1{,}57\\ \\text{mA} $$',
          en: 'Seen from the load $R_L$, the rest of the network reduces to a source $V_{Th}$ in series with $R_{Th}$.\n- $R_{Th}$, sources turned off: $R_3 + R_1 \\parallel R_2 = 2 + 2.4 = 4.4\\ \\text{k}\\Omega$\n- $V_{Th}$, open circuit, by superposition: $7.2 + 1\\ \\text{mA} \\cdot 4.4\\ \\text{k}\\Omega = 11.6\\ \\text{V}$\n$$ I_L = \\frac{V_{Th}}{R_{Th}+R_L} \\approx 1.57\\ \\text{mA} $$',
          es: 'Visto desde la carga $R_L$, el resto de la red se reduce a una fuente $E_{Th}$ en serie con $R_{Th}$.\n- $R_{Th}$, fuentes apagadas: $R_3 + R_1 \\parallel R_2 = 2 + 2{,}4 = 4{,}4\\ \\text{k}\\Omega$\n- $E_{Th}$, en vacío, por superposición: $7{,}2 + 1\\ \\text{mA} \\cdot 4{,}4\\ \\text{k}\\Omega = 11{,}6\\ \\text{V}$\n$$ I_L = \\frac{E_{Th}}{R_{Th}+R_L} \\approx 1{,}57\\ \\text{mA} $$' }],
        [17, 12.5, 260, TRY, {
          fr: '- L\'onglet **Thévenin et Réq** donne $E_{Th}$, $R_{Th}$ et l\'équivalent de Norton.\n- Changez $R_L$ : $E_{Th}$ et $R_{Th}$ ne bougent pas, seul $I_L$ change.\n- Avec $R_L = R_{Th}$, la charge reçoit la puissance maximale.',
          en: '- The **Thévenin & Req** tab gives $V_{Th}$, $R_{Th}$ and the Norton equivalent.\n- Change $R_L$: $V_{Th}$ and $R_{Th}$ stay put, only $I_L$ changes.\n- With $R_L = R_{Th}$ the load receives the maximum power.',
          es: '- La pestaña **Thévenin y Req** da $E_{Th}$, $R_{Th}$ y el equivalente de Norton.\n- Cambie $R_L$: $E_{Th}$ y $R_{Th}$ no se mueven, solo cambia $I_L$.\n- Con $R_L = R_{Th}$ la carga recibe la potencia máxima.' }, 1]]
      }
    },
    diodes: {
      t: { en: 'Diode models compared', fr: 'Comparaison des modèles de diode', es: 'Comparación de modelos de diodo' },
      d: { en: 'Same source and resistor with an ideal diode, the 0.7 V model, the exact Shockley model and a Schottky diode.', fr: 'Même source et même résistance avec une diode idéale, le modèle 0,7 V, le modèle exact de Shockley et une diode Schottky.', es: 'Misma fuente y misma resistencia con un diodo ideal, el modelo de 0,7 V, el modelo exacto de Shockley y un diodo Schottky.' },
      s: {
        c: [['vsource', 'V1', 0, 6, 1, { V: 5 }],
          ['diode', 'D1', 8, 3, 1, { model: 'ideal' }], ['resistor', 'R1', 8, 8, 1, { R: 1000 }],
          ['diode', 'D2', 16, 3, 1, { model: 'cvd' }], ['resistor', 'R2', 16, 8, 1, { R: 1000 }],
          ['diode', 'D3', 24, 3, 1, { model: 'exact' }], ['resistor', 'R3', 24, 8, 1, { R: 1000 }],
          ['schottky', 'D4', 32, 3, 1, { model: 'exact' }], ['resistor', 'R4', 32, 8, 1, { R: 1000 }], ['ground', '', 3, 12, 0]],
        w: [[[0, 4], [0, 0], [32, 0], [32, 1]], [[8, 0], [8, 1]], [[16, 0], [16, 1]], [[24, 0], [24, 1]],
          [[8, 5], [8, 6]], [[16, 5], [16, 6]], [[24, 5], [24, 6]], [[32, 5], [32, 6]],
          [[0, 8], [0, 12], [32, 12], [32, 10]], [[8, 10], [8, 12]], [[16, 10], [16, 12]], [[24, 10], [24, 12]]],
        tn: [[0, 15, 320, { fr: 'Quatre modèles de diode', en: 'Four diode models', es: 'Cuatro modelos de diodo' }, {
          fr: 'La même maille, 5 V et 1 kΩ, avec quatre modèles de diode : $I = (V_1 - V_D)/R$.\n- $D_1$, idéale : $V_D = 0$, $I = 5\\ \\text{mA}$\n- $D_2$, seuil de 0,7 V : $I = 4{,}3\\ \\text{mA}$\n- $D_3$, Shockley : $V_D \\approx 0{,}69\\ \\text{V}$, $I \\approx 4{,}31\\ \\text{mA}$\n- $D_4$, Schottky : $V_D \\approx 0{,}35\\ \\text{V}$, $I \\approx 4{,}65\\ \\text{mA}$\nLe modèle exact résout $I = I_S\\,(e^{V_D/nV_T} - 1)$ ; celui à 0,7 V en est très proche.',
          en: 'The same loop, 5 V and 1 kΩ, with four diode models: $I = (V_1 - V_D)/R$.\n- $D_1$, ideal: $V_D = 0$, $I = 5\\ \\text{mA}$\n- $D_2$, 0.7 V drop: $I = 4.3\\ \\text{mA}$\n- $D_3$, Shockley: $V_D \\approx 0.69\\ \\text{V}$, $I \\approx 4.31\\ \\text{mA}$\n- $D_4$, Schottky: $V_D \\approx 0.35\\ \\text{V}$, $I \\approx 4.65\\ \\text{mA}$\nThe exact model solves $I = I_S\\,(e^{V_D/nV_T} - 1)$; the 0.7 V model is very close to it.',
          es: 'La misma malla, 5 V y 1 kΩ, con cuatro modelos de diodo: $I = (V_1 - V_D)/R$.\n- $D_1$, ideal: $V_D = 0$, $I = 5\\ \\text{mA}$\n- $D_2$, caída de 0,7 V: $I = 4{,}3\\ \\text{mA}$\n- $D_3$, Shockley: $V_D \\approx 0{,}69\\ \\text{V}$, $I \\approx 4{,}31\\ \\text{mA}$\n- $D_4$, Schottky: $V_D \\approx 0{,}35\\ \\text{V}$, $I \\approx 4{,}65\\ \\text{mA}$\nEl modelo exacto resuelve $I = I_S\\,(e^{V_D/nV_T} - 1)$; el de 0,7 V queda muy cerca.' }],
        [16, 15, 260, TRY, {
          fr: '- Baissez $V_1$ à 1 V : les modèles s\'écartent (1 mA, 0,3 mA, 0,37 mA et 0,7 mA).\n- Mettez $V_1$ à −5 V : aucune diode ne conduit.\n- Sélectionnez une diode : l\'onglet **Élément** permet de changer son modèle.',
          en: '- Lower $V_1$ to 1 V: the models move apart (1 mA, 0.3 mA, 0.37 mA and 0.7 mA).\n- Set $V_1$ to −5 V: no diode conducts.\n- Select a diode: the **Element** tab lets you change its model.',
          es: '- Baje $V_1$ a 1 V: los modelos se separan (1 mA, 0,3 mA, 0,37 mA y 0,7 mA).\n- Ponga $V_1$ en −5 V: ningún diodo conduce.\n- Seleccione un diodo: la pestaña **Elemento** permite cambiar su modelo.' }, 1]]
      }
    },
    diodeor: {
      t: { en: 'Diode OR gate', fr: 'Porte OU à diodes', es: 'Compuerta OR con diodos' },
      d: { en: 'The highest input wins: one diode conducts, the other is reverse biased. Change V2 above V1.', fr: 'L’entrée la plus haute l’emporte : une diode conduit, l’autre est bloquée. Mettez V2 au-dessus de V1.', es: 'Gana la entrada más alta: un diodo conduce y el otro queda en inversa. Ponga V2 por encima de V1.' },
      s: {
        c: [['vsource', 'V1', 0, 6, 1, { V: 5 }], ['vsource', 'V2', 6, 8, 1, { V: 2 }], ['diode', 'D1', 4, 0, 0], ['diode', 'D2', 10, 4, 0],
          ['resistor', 'R1', 14, 6, 1, { R: 10000 }], ['ground', '', 0, 8, 0], ['ground', '', 6, 10, 0], ['ground', '', 14, 8, 0]],
        w: [[[0, 4], [0, 0], [2, 0]], [[6, 0], [14, 0], [14, 4]], [[6, 6], [6, 4], [8, 4]], [[12, 4], [14, 4]]],
        tn: [[0, 13, 300, { fr: 'Porte OU à diodes', en: 'Diode OR gate', es: 'Compuerta OR con diodos' }, {
          fr: 'La sortie, sur $R_1$, suit la plus haute des deux entrées, à un seuil de diode près :\n$$ V_{out} = \\max(V_1, V_2) - 0{,}7\\ \\text{V} $$\nIci $V_{out} = 4{,}3\\ \\text{V}$ : $D_1$ conduit (0,43 mA), et $D_2$ est **bloquée**, en inverse sous $2 - 4{,}3 = -2{,}3\\ \\text{V}$.',
          en: 'The output, across $R_1$, follows the higher of the two inputs, less one diode drop:\n$$ V_{out} = \\max(V_1, V_2) - 0.7\\ \\text{V} $$\nHere $V_{out} = 4.3\\ \\text{V}$: $D_1$ conducts (0.43 mA), and $D_2$ is **off**, reverse biased by $2 - 4.3 = -2.3\\ \\text{V}$.',
          es: 'La salida, sobre $R_1$, sigue a la más alta de las dos entradas, menos una caída de diodo:\n$$ V_{out} = \\max(V_1, V_2) - 0{,}7\\ \\text{V} $$\nAquí $V_{out} = 4{,}3\\ \\text{V}$: $D_1$ conduce (0,43 mA) y $D_2$ está **en corte**, en inversa con $2 - 4{,}3 = -2{,}3\\ \\text{V}$.' }],
        [15, 13, 260, TRY, {
          fr: '- Montez $V_2$ à 8 V : c\'est $D_2$ qui conduit, la sortie passe à 7,3 V.\n- Avec 0 V et 5 V comme niveaux logiques, c\'est une porte OU : la sortie est haute dès qu\'une entrée l\'est.\n- Baissez $V_1$ et $V_2$ sous 0,7 V : plus aucune diode ne conduit, la sortie est à 0 V.',
          en: '- Raise $V_2$ to 8 V: now $D_2$ conducts, the output goes to 7.3 V.\n- With 0 V and 5 V as logic levels this is an OR gate: the output is high as soon as one input is.\n- Lower $V_1$ and $V_2$ below 0.7 V: no diode conducts any more, the output is at 0 V.',
          es: '- Suba $V_2$ a 8 V: ahora conduce $D_2$, la salida pasa a 7,3 V.\n- Con 0 V y 5 V como niveles lógicos es una compuerta OR: la salida está en alto en cuanto una entrada lo está.\n- Baje $V_1$ y $V_2$ por debajo de 0,7 V: ya no conduce ningún diodo, la salida queda en 0 V.' }, 1]]
      }
    },
    switches: {
      t: { en: 'Switch and push button', fr: 'Interrupteur et bouton-poussoir', es: 'Interruptor y pulsador' },
      d: { en: 'Select S1 with a click, then each click opens or closes it (it stays). Select S2 and hold it down: LED2 lights only while it is pressed (spring return).', fr: 'Sélectionnez S1 d’un clic, puis chaque clic l’ouvre ou le ferme (il reste). Sélectionnez S2 et maintenez-le appuyé : LED2 ne s’allume que pendant l’appui (retour par ressort).', es: 'Seleccione S1 con un clic; después cada clic lo abre o lo cierra (queda así). Seleccione S2 y manténgalo apretado: LED2 se enciende solo mientras se pulsa (vuelve por resorte).' },
      s: {
        c: [['vsource', 'V1', 0, 8, 1, { V: 5 }],
          ['switch', 'S1', 8, 3, 1, { closed: true }], ['resistor', 'R1', 8, 8, 1, { R: 330 }], ['led', 'LED1', 8, 13, 1, { color: 'red', Vf: 1.8 }],
          ['button', 'S2', 16, 3, 1], ['resistor', 'R2', 16, 8, 1, { R: 330 }], ['led', 'LED2', 16, 13, 1, { color: 'green', Vf: 2.2 }],
          ['ground', '', 4, 17, 0]],
        w: [[[0, 6], [0, 0], [16, 0], [16, 1]], [[8, 0], [8, 1]], [[8, 5], [8, 6]], [[8, 10], [8, 11]], [[16, 5], [16, 6]], [[16, 10], [16, 11]],
          [[0, 10], [0, 17], [16, 17], [16, 15]], [[8, 15], [8, 17]]],
        tn: [[0, 20, 300, { fr: 'Interrupteur et poussoir', en: 'Switch and push button', es: 'Interruptor y pulsador' }, {
          fr: 'Fermé, un interrupteur laisse passer le courant ; ouvert, il le coupe. La résistance série fixe alors le courant de la LED :\n$$ I = \\frac{V_1 - V_\\gamma}{R} $$\n- LED1 ($V_\\gamma = 1{,}8\\ \\text{V}$) : $I \\approx 9{,}7\\ \\text{mA}$\n- LED2 ($V_\\gamma = 2{,}2\\ \\text{V}$), bouton appuyé : $I \\approx 8{,}5\\ \\text{mA}$\n$S_1$ garde sa position ; $S_2$ revient par son ressort.',
          en: 'Closed, a switch lets the current through; open, it stops it. The series resistor then sets the LED current:\n$$ I = \\frac{V_1 - V_\\gamma}{R} $$\n- LED1 ($V_\\gamma = 1.8\\ \\text{V}$): $I \\approx 9.7\\ \\text{mA}$\n- LED2 ($V_\\gamma = 2.2\\ \\text{V}$), button pressed: $I \\approx 8.5\\ \\text{mA}$\n$S_1$ stays where it is put; $S_2$ springs back.',
          es: 'Cerrado, un interruptor deja pasar la corriente; abierto, la corta. La resistencia en serie fija entonces la corriente del LED:\n$$ I = \\frac{V_1 - V_\\gamma}{R} $$\n- LED1 ($V_\\gamma = 1{,}8\\ \\text{V}$): $I \\approx 9{,}7\\ \\text{mA}$\n- LED2 ($V_\\gamma = 2{,}2\\ \\text{V}$), pulsador apretado: $I \\approx 8{,}5\\ \\text{mA}$\n$S_1$ queda como se lo deja; $S_2$ vuelve por su resorte.' }],
        [15, 20, 260, TRY, {
          fr: '- Sélectionnez $S_1$, puis cliquez dessus : il s\'ouvre, LED1 s\'éteint.\n- Sélectionnez $S_2$ et maintenez-le appuyé : LED2 ne s\'allume que pendant l\'appui.\n- Ouvert, l\'interrupteur porte toute la tension : 5 V à ses bornes, 0 V sur la LED.',
          en: '- Select $S_1$, then click it: it opens, LED1 goes out.\n- Select $S_2$ and hold it down: LED2 lights only while it is pressed.\n- Open, the switch takes all the voltage: 5 V across it, 0 V across the LED.',
          es: '- Seleccione $S_1$ y luego haga clic en él: se abre, LED1 se apaga.\n- Seleccione $S_2$ y manténgalo apretado: LED2 se enciende solo mientras se pulsa.\n- Abierto, el interruptor soporta toda la tensión: 5 V en sus bornes, 0 V en el LED.' }, 1]]
      }
    },
    pot: {
      t: { en: 'Potentiometer as a voltage divider', fr: 'Potentiomètre en diviseur de tension', es: 'Potenciómetro como divisor de tensión' },
      d: { en: 'Drag the wiper arrow of P1: with RL = 10 kΩ the output is not proportional to α (loading effect). Try RL = 1 MΩ (almost no load) and RL = 1 kΩ.', fr: 'Faites glisser la flèche du curseur de P1 : avec RL = 10 kΩ la sortie n’est pas proportionnelle à α (effet de charge). Essayez RL = 1 MΩ (presque à vide) et RL = 1 kΩ.', es: 'Arrastre la flecha del cursor de P1: con RL = 10 kΩ la salida no es proporcional a α (efecto de carga). Pruebe RL = 1 MΩ (casi sin carga) y RL = 1 kΩ.' },
      s: {
        c: [['vsource', 'V1', 0, 6, 1, { V: 10 }], ['pot', 'P1', 8, 6, 1, { R: 10000, alpha: 0.5 }], ['voltmeter', 'VM1', 15, 8, 1], ['resistor', 'RL', 22, 8, 1, { R: 10000 }], ['ground', '', 4, 12, 0]],
        w: [[[0, 4], [0, 2], [8, 2], [8, 4]], [[0, 8], [0, 12], [22, 12], [22, 10]], [[8, 8], [8, 12]], [[10, 6], [22, 6]], [[15, 10], [15, 12]]],
        tn: [[0, 15, 320, { fr: 'Diviseur chargé', en: 'Loaded divider', es: 'Divisor cargado' }, {
          fr: 'Le curseur partage $P_1$ en deux : $R_a$ au-dessus, $R_b$ en dessous. La charge $R_L$ vient en parallèle de $R_b$ :\n$$ V_{out} = V_1\\,\\frac{R_b \\parallel R_L}{R_a + R_b \\parallel R_L} $$\nCurseur au milieu, $R_a = R_b = 5\\ \\text{k}\\Omega$ et $R_b \\parallel R_L = 3{,}33\\ \\text{k}\\Omega$ : la sortie vaut 4 V, au lieu de 5 V à vide. C\'est l\'**effet de charge**.',
          en: 'The wiper splits $P_1$ in two: $R_a$ above, $R_b$ below. The load $R_L$ comes in parallel with $R_b$:\n$$ V_{out} = V_1\\,\\frac{R_b \\parallel R_L}{R_a + R_b \\parallel R_L} $$\nWith the wiper in the middle, $R_a = R_b = 5\\ \\text{k}\\Omega$ and $R_b \\parallel R_L = 3.33\\ \\text{k}\\Omega$: the output is 4 V, instead of 5 V with no load. That is the **loading effect**.',
          es: 'El cursor divide $P_1$ en dos: $R_a$ arriba, $R_b$ abajo. La carga $R_L$ queda en paralelo con $R_b$:\n$$ V_{out} = V_1\\,\\frac{R_b \\parallel R_L}{R_a + R_b \\parallel R_L} $$\nCon el cursor en el medio, $R_a = R_b = 5\\ \\text{k}\\Omega$ y $R_b \\parallel R_L = 3{,}33\\ \\text{k}\\Omega$: la salida vale 4 V, en lugar de 5 V en vacío. Es el **efecto de carga**.' }],
        [16, 15, 260, TRY, {
          fr: '- Faites glisser la flèche du curseur de $P_1$ : la sortie ne varie pas en ligne droite.\n- $R_L = 1\\ \\text{M}\\Omega$ : presque à vide, 4,99 V au milieu.\n- $R_L = 1\\ \\text{k}\\Omega$ : la charge l\'emporte, 1,43 V au milieu.',
          en: '- Drag the wiper arrow of $P_1$: the output does not follow a straight line.\n- $R_L = 1\\ \\text{M}\\Omega$: almost no load, 4.99 V in the middle.\n- $R_L = 1\\ \\text{k}\\Omega$: the load wins, 1.43 V in the middle.',
          es: '- Arrastre la flecha del cursor de $P_1$: la salida no varía en línea recta.\n- $R_L = 1\\ \\text{M}\\Omega$: casi sin carga, 4,99 V en el medio.\n- $R_L = 1\\ \\text{k}\\Omega$: la carga domina, 1,43 V en el medio.' }, 1]]
      }
    },
    zener: {
      t: { en: 'Zener regulator', fr: 'Régulateur à diode Zener', es: 'Regulador con diodo Zener' },
      d: { en: 'The Zener diode holds V_Z on the load while it is in breakdown. Lower RL (or V1) until it leaves breakdown and the output falls.', fr: 'La diode Zener maintient V_Z sur la charge tant qu’elle est en claquage. Diminuez RL (ou V1) jusqu’à ce qu’elle en sorte et que la sortie chute.', es: 'El diodo Zener mantiene V_Z sobre la carga mientras está en ruptura. Baje RL (o V1) hasta que salga de ruptura y la salida caiga.' },
      s: {
        c: [['vsource', 'V1', 0, 4, 1, { V: 12 }], ['resistor', 'RS', 4, 0, 0, { R: 470 }], ['zener', 'DZ1', 8, 4, 3, { Vz: 5.1 }],
          ['resistor', 'RL', 13, 4, 1, { R: 1000 }], ['ground', '', 4, 8, 0]],
        w: [[[0, 2], [0, 0], [2, 0]], [[6, 0], [13, 0], [13, 2]], [[8, 0], [8, 2]], [[0, 6], [0, 8], [13, 8], [13, 6]], [[8, 6], [8, 8]]],
        tn: [[0, 11, 300, { fr: 'Régulateur Zener', en: 'Zener regulator', es: 'Regulador Zener' }, {
          fr: 'Tant que la diode Zener est en **claquage**, elle impose $V_Z \\approx 5{,}1\\ \\text{V}$ sur la charge.\n$$ I_S = \\frac{V_1 - V_Z}{R_S} \\approx 14{,}7\\ \\text{mA} $$\n$$ I_L = \\frac{V_Z}{R_L} \\approx 5{,}1\\ \\text{mA} $$\nLa diode prend la différence : $I_Z = I_S - I_L$.',
          en: 'While the Zener diode is in **breakdown** it holds $V_Z \\approx 5.1\\ \\text{V}$ on the load.\n$$ I_S = \\frac{V_1 - V_Z}{R_S} \\approx 14.7\\ \\text{mA} $$\n$$ I_L = \\frac{V_Z}{R_L} \\approx 5.1\\ \\text{mA} $$\nThe diode takes the difference: $I_Z = I_S - I_L$.',
          es: 'Mientras el diodo Zener está en **ruptura**, impone $V_Z \\approx 5{,}1\\ \\text{V}$ en la carga.\n$$ I_S = \\frac{V_1 - V_Z}{R_S} \\approx 14{,}7\\ \\text{mA} $$\n$$ I_L = \\frac{V_Z}{R_L} \\approx 5{,}1\\ \\text{mA} $$\nEl diodo toma la diferencia: $I_Z = I_S - I_L$.' }],
        [15, 11, 260, TRY, {
          fr: '- Diminuez $R_L$ : la régulation cesse quand $I_Z$ tombe à zéro, vers $R_L \\approx 350\\ \\Omega$.\n- Baissez $V_1$ : même effet en dessous de 7,5 V environ.\n- Augmentez $V_1$ : la sortie ne bouge presque pas, c\'est la diode qui prend le courant en plus.',
          en: '- Lower $R_L$: regulation stops when $I_Z$ falls to zero, near $R_L \\approx 350\\ \\Omega$.\n- Lower $V_1$: the same below about 7.5 V.\n- Raise $V_1$: the output hardly moves, the diode takes the extra current.',
          es: '- Disminuya $R_L$: la regulación termina cuando $I_Z$ cae a cero, cerca de $R_L \\approx 350\\ \\Omega$.\n- Baje $V_1$: el mismo efecto por debajo de unos 7,5 V.\n- Suba $V_1$: la salida casi no se mueve, el diodo toma la corriente de más.' }, 1]]
      }
    },
    leds: {
      t: { en: 'LEDs and an RGB LED', fr: 'LED et LED RVB', es: 'LEDs y un LED RGB' },
      d: { en: 'Each LED needs a series resistor: I = (V − Vγ)/R. LED4 has too small a resistor (warning). The RGB LED mixes its three colours according to the channel currents: change RR, RG, RB.', fr: 'Chaque LED a besoin d’une résistance série : I = (V − Vγ)/R. LED4 a une résistance trop faible (avertissement). La LED RVB mélange ses trois couleurs selon les courants : changez RR, RG, RB.', es: 'Cada LED necesita una resistencia en serie: I = (V − Vγ)/R. LED4 tiene una resistencia demasiado chica (aviso). El LED RGB mezcla sus tres colores según las corrientes de cada canal: cambie RR, RG, RB.' },
      s: {
        c: [['vsource', 'V1', 0, 5, 1, { V: 5 }],
          ['resistor', 'R1', 6, 3, 1, { R: 220 }], ['led', 'LED1', 6, 8, 1, { color: 'red', Vf: 1.8 }],
          ['resistor', 'R2', 13, 3, 1, { R: 220 }], ['led', 'LED2', 13, 8, 1, { color: 'green', Vf: 2.2 }],
          ['resistor', 'R3', 20, 3, 1, { R: 150 }], ['led', 'LED3', 20, 8, 1, { color: 'blue', Vf: 3.0 }],
          ['resistor', 'R4', 27, 3, 1, { R: 47 }], ['led', 'LED4', 27, 8, 1, { color: 'yellow', Vf: 2.1 }],
          ['resistor', 'RR', 36, 2, 0, { R: 330 }], ['resistor', 'RG', 36, 8, 0, { R: 1000 }], ['resistor', 'RB', 36, 14, 0, { R: 470 }],
          ['rgbled', 'LED5', 46, 8, 0], ['ground', '', 3, 16, 0]],
        w: [[[0, 3], [0, 0], [34, 0], [34, 14]], [[6, 0], [6, 1]], [[13, 0], [13, 1]], [[20, 0], [20, 1]], [[27, 0], [27, 1]],
          [[6, 5], [6, 6]], [[13, 5], [13, 6]], [[20, 5], [20, 6]], [[27, 5], [27, 6]],
          [[38, 2], [41, 2], [41, 6], [43, 6]], [[38, 8], [43, 8]], [[38, 14], [41, 14], [41, 10], [43, 10]],
          [[0, 7], [0, 16], [49, 16], [49, 8]], [[6, 10], [6, 16]], [[13, 10], [13, 16]], [[20, 10], [20, 16]], [[27, 10], [27, 16]]],
        tn: [[0, 19, 340, { fr: 'Résistance série d\'une LED', en: 'Series resistor of an LED', es: 'Resistencia serie de un LED' }, {
          fr: 'Allumée, une LED garde à peu près sa tension de seuil $V_\\gamma$ ; c\'est la résistance qui fixe le courant :\n$$ I = \\frac{V_1 - V_\\gamma}{R} $$\n- LED1 à LED3 : 14,5 mA, 12,7 mA et 13,3 mA\n- LED4, avec $R_4 = 47\\ \\Omega$ : 61,7 mA, trois fois le maximum de 20 mA\n- LED RVB : 9,1 mA (rouge), 2 mA (vert) et 4 mA (bleu) ; la couleur vient du mélange',
          en: 'When lit, an LED keeps roughly its forward voltage $V_\\gamma$; the resistor sets the current:\n$$ I = \\frac{V_1 - V_\\gamma}{R} $$\n- LED1 to LED3: 14.5 mA, 12.7 mA and 13.3 mA\n- LED4, with $R_4 = 47\\ \\Omega$: 61.7 mA, three times the 20 mA maximum\n- RGB LED: 9.1 mA (red), 2 mA (green) and 4 mA (blue); the colour comes from the mix',
          es: 'Encendido, un LED mantiene más o menos su tensión de umbral $V_\\gamma$; la resistencia fija la corriente:\n$$ I = \\frac{V_1 - V_\\gamma}{R} $$\n- LED1 a LED3: 14,5 mA, 12,7 mA y 13,3 mA\n- LED4, con $R_4 = 47\\ \\Omega$: 61,7 mA, tres veces el máximo de 20 mA\n- LED RGB: 9,1 mA (rojo), 2 mA (verde) y 4 mA (azul); el color sale de la mezcla' }],
        [17, 19, 260, TRY, {
          fr: '- Mettez $R_4 = 220\\ \\Omega$ : 13,2 mA, l\'avertissement disparaît.\n- Changez $R_R$, $R_G$, $R_B$ : la couleur de la LED RVB suit les trois courants.\n- Montez $V_1$ : les courants augmentent, la tension des LED ne bouge pas.',
          en: '- Set $R_4 = 220\\ \\Omega$: 13.2 mA, the warning goes away.\n- Change $R_R$, $R_G$, $R_B$: the colour of the RGB LED follows the three currents.\n- Raise $V_1$: the currents grow, the voltage of the LEDs does not move.',
          es: '- Ponga $R_4 = 220\\ \\Omega$: 13,2 mA, el aviso desaparece.\n- Cambie $R_R$, $R_G$, $R_B$: el color del LED RGB sigue a las tres corrientes.\n- Suba $V_1$: las corrientes aumentan, la tensión de los LED no se mueve.' }, 1]]
      }
    },
    inverting: {
      t: { en: 'Inverting amplifier', fr: 'Amplificateur inverseur', es: 'Amplificador inversor' },
      d: { en: 'Gain −R2/R1 = −10. The − input is a virtual ground. Raise Vin above 1.5 V to see the saturation.', fr: 'Gain −R2/R1 = −10. L’entrée − est une masse virtuelle. Dépassez 1,5 V en entrée pour voir la saturation.', es: 'Ganancia −R2/R1 = −10. La entrada − es una masa virtual. Suba Vin por encima de 1,5 V para ver la saturación.' },
      s: {
        c: [['vsource', 'Vin', 0, 5, 1, { V: 1 }], ['resistor', 'R1', 4, 3, 0, { R: 1000 }], ['resistor', 'R2', 10, 0, 0, { R: 10000 }],
          ['opamp', 'U1', 10, 4, 0], ['resistor', 'RL', 16, 7, 1, { R: 2000 }],
          ['ground', '', 0, 7, 0], ['ground', '', 7, 7, 0], ['ground', '', 16, 9, 0]],
        w: [[[0, 3], [2, 3]], [[6, 3], [7, 3]], [[6, 3], [6, 0], [8, 0]], [[12, 0], [14, 0], [14, 4]], [[13, 4], [16, 4], [16, 5]], [[7, 5], [7, 7]]],
        tn: [[0, 12, 320, { fr: 'Amplificateur inverseur', en: 'Inverting amplifier', es: 'Amplificador inversor' }, {
          fr: 'L\'ampli op tient $v_- \\approx v_+ = 0$ : l\'entrée − est une **masse virtuelle**. Aucun courant n\'entre dans l\'ampli : celui de $R_1$ passe tout entier dans $R_2$.\n$$ \\frac{V_{in}}{R_1} = -\\frac{V_{out}}{R_2} $$\n$$ V_{out} = -\\frac{R_2}{R_1}\\,V_{in} = -10\\,V_{in} $$',
          en: 'The op-amp holds $v_- \\approx v_+ = 0$: the − input is a **virtual ground**. No current enters the op-amp: all of the current of $R_1$ flows through $R_2$.\n$$ \\frac{V_{in}}{R_1} = -\\frac{V_{out}}{R_2} $$\n$$ V_{out} = -\\frac{R_2}{R_1}\\,V_{in} = -10\\,V_{in} $$',
          es: 'El amplificador operacional mantiene $v_- \\approx v_+ = 0$: la entrada − es una **masa virtual**. No entra corriente al amplificador: la de $R_1$ pasa entera por $R_2$.\n$$ \\frac{V_{in}}{R_1} = -\\frac{V_{out}}{R_2} $$\n$$ V_{out} = -\\frac{R_2}{R_1}\\,V_{in} = -10\\,V_{in} $$' }],
        [16, 12, 260, TRY, {
          fr: '- Changez $R_2$ : le gain suit $-R_2/R_1$.\n- Dépassez 1,5 V en entrée : la sortie ne peut pas dépasser l\'alimentation, elle **sature**.\n- Changez $R_L$ : la sortie ne bouge pas, l\'ampli fournit le courant.',
          en: '- Change $R_2$: the gain follows $-R_2/R_1$.\n- Go above 1.5 V at the input: the output cannot go past the supply, it **saturates**.\n- Change $R_L$: the output does not move, the op-amp supplies the current.',
          es: '- Cambie $R_2$: la ganancia sigue $-R_2/R_1$.\n- Supere 1,5 V en la entrada: la salida no puede pasar de la alimentación, **satura**.\n- Cambie $R_L$: la salida no se mueve, el amplificador entrega la corriente.' }, 1]]
      }
    },
    noninverting: {
      t: { en: 'Non-inverting amplifier', fr: 'Amplificateur non inverseur', es: 'Amplificador no inversor' },
      d: { en: 'Gain 1 + Rf/Rg = 11. The op-amp supplies the load current. Try Rg = 0.5 kΩ: the output saturates at +15 V.', fr: 'Gain 1 + Rf/Rg = 11. L’AOP fournit le courant de la charge. Essayez Rg = 0,5 kΩ : la sortie sature à +15 V.', es: 'Ganancia 1 + Rf/Rg = 11. El AO entrega la corriente de la carga. Pruebe Rg = 0,5 kΩ: la salida satura en +15 V.' },
      s: {
        c: [['vsource', 'Vin', 0, 5, 1, { V: 1 }], ['opamp', 'U1', 10, 4, 0, null, true], ['resistor', 'Rf', 10, 8, 0, { R: 10000 }],
          ['resistor', 'Rg', 7, 11, 1, { R: 1000 }], ['resistor', 'RL', 16, 7, 1, { R: 1000 }],
          ['ground', '', 0, 7, 0], ['ground', '', 7, 13, 0], ['ground', '', 16, 9, 0]],
        w: [[[0, 3], [7, 3]], [[7, 5], [7, 9]], [[7, 8], [8, 8]], [[12, 8], [14, 8], [14, 4]], [[13, 4], [16, 4], [16, 5]]],
        tn: [[0, 16, 320, { fr: 'Amplificateur non inverseur', en: 'Non-inverting amplifier', es: 'Amplificador no inversor' }, {
          fr: 'L\'ampli op règle sa sortie pour que $v_- = v_+ = V_{in}$. Or $v_-$ est la sortie divisée par $R_f$ et $R_g$ :\n$$ V_{in} = V_{out}\\,\\frac{R_g}{R_f + R_g} $$\n$$ V_{out} = \\left(1 + \\frac{R_f}{R_g}\\right) V_{in} = 11\\ \\text{V} $$\nL\'entrée + ne prend aucun courant à $V_{in}$ ; c\'est l\'ampli qui fournit les 11 mA de $R_L$ et le 1 mA de $R_f$.',
          en: 'The op-amp sets its output so that $v_- = v_+ = V_{in}$. And $v_-$ is the output divided by $R_f$ and $R_g$:\n$$ V_{in} = V_{out}\\,\\frac{R_g}{R_f + R_g} $$\n$$ V_{out} = \\left(1 + \\frac{R_f}{R_g}\\right) V_{in} = 11\\ \\text{V} $$\nThe + input draws no current from $V_{in}$; the op-amp supplies the 11 mA of $R_L$ and the 1 mA of $R_f$.',
          es: 'El amplificador operacional ajusta su salida para que $v_- = v_+ = V_{in}$. Y $v_-$ es la salida dividida por $R_f$ y $R_g$:\n$$ V_{in} = V_{out}\\,\\frac{R_g}{R_f + R_g} $$\n$$ V_{out} = \\left(1 + \\frac{R_f}{R_g}\\right) V_{in} = 11\\ \\text{V} $$\nLa entrada + no toma corriente de $V_{in}$; el amplificador entrega los 11 mA de $R_L$ y el 1 mA de $R_f$.' }],
        [16, 16, 260, TRY, {
          fr: '- $R_g = 0{,}5\\ \\text{k}\\Omega$ : le gain passe à 21, la sortie **sature** à +15 V.\n- Baissez $V_{in}$ à 0,5 V : la sortie suit, 5,5 V.\n- Changez $R_L$ : la sortie ne bouge pas, seul le courant fourni par l\'ampli change.',
          en: '- $R_g = 0.5\\ \\text{k}\\Omega$: the gain becomes 21, the output **saturates** at +15 V.\n- Lower $V_{in}$ to 0.5 V: the output follows, 5.5 V.\n- Change $R_L$: the output does not move, only the current supplied by the op-amp changes.',
          es: '- $R_g = 0{,}5\\ \\text{k}\\Omega$: la ganancia pasa a 21, la salida **satura** en +15 V.\n- Baje $V_{in}$ a 0,5 V: la salida sigue, 5,5 V.\n- Cambie $R_L$: la salida no se mueve, solo cambia la corriente que entrega el amplificador.' }, 1]]
      }
    },
    schmitt: {
      t: { en: 'Schmitt trigger (hysteresis)', fr: 'Trigger de Schmitt (hystérésis)', es: 'Disparador de Schmitt (histéresis)' },
      d: { en: 'Positive feedback: the output sits at +15 V or −15 V and remembers its state. Thresholds ±7.5 V: move Vin to 8 V, then back to 2 V, then to −8 V.', fr: 'Réaction positive : la sortie est à +15 V ou −15 V et garde son état. Seuils ±7,5 V : passez Vin à 8 V, revenez à 2 V, puis allez à −8 V.', es: 'Realimentación positiva: la salida queda en +15 V o −15 V y recuerda su estado. Umbrales ±7,5 V: lleve Vin a 8 V, vuelva a 2 V y luego a −8 V.' },
      s: {
        c: [['vsource', 'Vin', 0, 5, 1, { V: 2 }], ['opamp', 'U1', 10, 4, 0], ['resistor', 'R1', 10, 9, 0, { R: 10000 }],
          ['resistor', 'R2', 7, 12, 1, { R: 10000 }], ['ground', '', 0, 7, 0], ['ground', '', 7, 14, 0]],
        w: [[[0, 3], [7, 3]], [[7, 5], [7, 10]], [[7, 9], [8, 9]], [[12, 9], [14, 9], [14, 4], [13, 4]], [[14, 4], [17, 4]]],
        tn: [[0, 17, 320, { fr: 'Hystérésis', en: 'Hysteresis', es: 'Histéresis' }, {
          fr: 'La réaction revient sur l\'entrée **+** : la sortie n\'a que deux états, +15 V et −15 V. Le seuil est la part de la sortie ramenée sur $v_+$ par $R_1$ et $R_2$ :\n$$ V_T = \\pm 15\\,\\frac{R_2}{R_1 + R_2} = \\pm 7{,}5\\ \\text{V} $$\nSortie haute, elle ne bascule que si $V_{in}$ dépasse +7,5 V ; sortie basse, que s\'il descend sous −7,5 V. Entre les deux, elle garde son état : c\'est l\'**hystérésis**.',
          en: 'The feedback goes to the **+** input: the output has only two states, +15 V and −15 V. The threshold is the share of the output that $R_1$ and $R_2$ bring back to $v_+$:\n$$ V_T = \\pm 15\\,\\frac{R_2}{R_1 + R_2} = \\pm 7.5\\ \\text{V} $$\nWith the output high it switches only when $V_{in}$ goes above +7.5 V; with the output low, only when it goes below −7.5 V. In between it keeps its state: that is **hysteresis**.',
          es: 'La realimentación vuelve a la entrada **+**: la salida solo tiene dos estados, +15 V y −15 V. El umbral es la parte de la salida que $R_1$ y $R_2$ llevan a $v_+$:\n$$ V_T = \\pm 15\\,\\frac{R_2}{R_1 + R_2} = \\pm 7{,}5\\ \\text{V} $$\nCon la salida en alto, solo conmuta si $V_{in}$ supera +7,5 V; con la salida en bajo, solo si baja de −7,5 V. Entre los dos conserva su estado: es la **histéresis**.' }],
        [16, 17, 260, TRY, {
          fr: '- Passez $V_{in}$ à 8 V : la sortie tombe à −15 V et le seuil devient −7,5 V.\n- Revenez à 2 V : rien ne change, la sortie **se souvient**.\n- Allez à −8 V : elle remonte à +15 V.',
          en: '- Set $V_{in}$ to 8 V: the output drops to −15 V and the threshold becomes −7.5 V.\n- Go back to 2 V: nothing changes, the output **remembers**.\n- Go to −8 V: it returns to +15 V.',
          es: '- Lleve $V_{in}$ a 8 V: la salida cae a −15 V y el umbral pasa a −7,5 V.\n- Vuelva a 2 V: nada cambia, la salida **recuerda**.\n- Vaya a −8 V: vuelve a +15 V.' }, 1]]
      }
    },
    cebias: {
      t: { en: 'Transistor: voltage-divider bias', fr: 'Transistor : polarisation par pont diviseur', es: 'Transistor: polarización por divisor' },
      d: { en: 'Common-emitter bias point (Q point). Change β: IC barely moves thanks to RE.', fr: 'Point de repos d’un émetteur commun. Changez β : IC bouge à peine grâce à RE.', es: 'Punto de reposo (punto Q) de un emisor común. Cambie β: IC casi no se mueve gracias a RE.' },
      s: {
        c: [['vsource', 'VCC', 0, 8, 1, { V: 12 }], ['resistor', 'R1', 6, 3, 1, { R: 47000 }], ['resistor', 'R2', 6, 9, 1, { R: 10000 }],
          ['resistor', 'RC', 11, 2, 1, { R: 2200 }], ['resistor', 'RE', 11, 10, 1, { R: 1000 }], ['bjt', 'Q1', 10, 6, 0], ['ground', '', 3, 14, 0]],
        w: [[[0, 6], [0, 0], [11, 0]], [[6, 0], [6, 1]], [[6, 5], [6, 7]], [[6, 6], [8, 6]],
          [[0, 10], [0, 14], [11, 14], [11, 12]], [[6, 11], [6, 14]]],
        tn: [[0, 17, 320, { fr: 'Polarisation par pont', en: 'Voltage-divider bias', es: 'Polarización por divisor' }, {
          fr: 'Le pont $R_1$, $R_2$ fixe la base ; l\'émetteur suit, 0,7 V plus bas, et $R_E$ fixe alors le courant :\n$$ V_B \\approx V_{CC}\\,\\frac{R_2}{R_1 + R_2} \\approx 2{,}1\\ \\text{V} $$\n$$ I_C \\approx \\frac{V_B - 0{,}7}{R_E} \\approx 1{,}4\\ \\text{mA} $$\nLe simulateur compte aussi le courant de base, qui charge le pont : $I_C = 1{,}29\\ \\text{mA}$ et $V_{CE} = 7{,}9\\ \\text{V}$. Le transistor est en régime **actif**.',
          en: 'The divider $R_1$, $R_2$ sets the base; the emitter follows, 0.7 V lower, and $R_E$ then sets the current:\n$$ V_B \\approx V_{CC}\\,\\frac{R_2}{R_1 + R_2} \\approx 2.1\\ \\text{V} $$\n$$ I_C \\approx \\frac{V_B - 0.7}{R_E} \\approx 1.4\\ \\text{mA} $$\nThe simulator also counts the base current, which loads the divider: $I_C = 1.29\\ \\text{mA}$ and $V_{CE} = 7.9\\ \\text{V}$. The transistor is in the **active** region.',
          es: 'El divisor $R_1$, $R_2$ fija la base; el emisor la sigue, 0,7 V más abajo, y $R_E$ fija entonces la corriente:\n$$ V_B \\approx V_{CC}\\,\\frac{R_2}{R_1 + R_2} \\approx 2{,}1\\ \\text{V} $$\n$$ I_C \\approx \\frac{V_B - 0{,}7}{R_E} \\approx 1{,}4\\ \\text{mA} $$\nEl simulador cuenta también la corriente de base, que carga el divisor: $I_C = 1{,}29\\ \\text{mA}$ y $V_{CE} = 7{,}9\\ \\text{V}$. El transistor está en zona **activa**.' }],
        [16, 17, 260, TRY, {
          fr: '- Passez β de 100 à 200 : $I_C$ ne monte que de 1,29 à 1,34 mA, grâce à $R_E$.\n- $R_C = 10\\ \\text{k}\\Omega$ : il ne reste plus de tension pour $Q_1$, il **sature** ($V_{CE} = 0{,}2\\ \\text{V}$).\n- $R_2 = 4{,}7\\ \\text{k}\\Omega$ : la base descend, $I_C$ tombe à 0,37 mA.',
          en: '- Change β from 100 to 200: $I_C$ only rises from 1.29 to 1.34 mA, thanks to $R_E$.\n- $R_C = 10\\ \\text{k}\\Omega$: no voltage is left for $Q_1$, it **saturates** ($V_{CE} = 0.2\\ \\text{V}$).\n- $R_2 = 4.7\\ \\text{k}\\Omega$: the base goes down, $I_C$ falls to 0.37 mA.',
          es: '- Pase β de 100 a 200: $I_C$ solo sube de 1,29 a 1,34 mA, gracias a $R_E$.\n- $R_C = 10\\ \\text{k}\\Omega$: no queda tensión para $Q_1$, **satura** ($V_{CE} = 0{,}2\\ \\text{V}$).\n- $R_2 = 4{,}7\\ \\text{k}\\Omega$: la base baja, $I_C$ cae a 0,37 mA.' }, 1]]
      }
    },
    bjtswitch: {
      t: { en: 'Transistor as a switch', fr: 'Transistor en commutation', es: 'Transistor como llave' },
      d: { en: 'With Vin = 5 V the transistor saturates (VCE = 0.2 V); with Vin = 0.5 V it is cut off.', fr: 'Avec Vin = 5 V le transistor est saturé (VCE = 0,2 V) ; avec Vin = 0,5 V il est bloqué.', es: 'Con Vin = 5 V el transistor satura (VCE = 0,2 V); con Vin = 0,5 V queda al corte.' },
      s: {
        c: [['vsource', 'Vin', 0, 9, 1, { V: 5 }], ['resistor', 'RB', 4, 6, 0, { R: 10000 }], ['bjt', 'Q1', 10, 6, 0],
          ['resistor', 'RC', 11, 2, 1, { R: 470 }], ['vsource', 'VCC', 16, 6, 1, { V: 5 }],
          ['ground', '', 0, 11, 0], ['ground', '', 11, 8, 0], ['ground', '', 16, 8, 0]],
        w: [[[0, 7], [0, 6], [2, 6]], [[6, 6], [8, 6]], [[11, 0], [16, 0], [16, 4]]],
        tn: [[0, 14, 320, { fr: 'Saturé ou bloqué', en: 'Saturated or cut off', es: 'Saturado o al corte' }, {
          fr: 'Le transistor est **saturé** quand la base reçoit plus de courant qu\'il n\'en faut pour le collecteur :\n$$ I_B = \\frac{V_{in} - 0{,}7}{R_B} = 0{,}43\\ \\text{mA} $$\n$$ I_{C,sat} = \\frac{V_{CC} - 0{,}2}{R_C} \\approx 10{,}2\\ \\text{mA} $$\nIci $\\beta I_B = 43\\ \\text{mA}$, plus que $I_{C,sat}$ : $V_{CE} = 0{,}2\\ \\text{V}$, le transistor se comporte comme un interrupteur fermé.',
          en: 'The transistor is **saturated** when the base gets more current than the collector needs:\n$$ I_B = \\frac{V_{in} - 0.7}{R_B} = 0.43\\ \\text{mA} $$\n$$ I_{C,sat} = \\frac{V_{CC} - 0.2}{R_C} \\approx 10.2\\ \\text{mA} $$\nHere $\\beta I_B = 43\\ \\text{mA}$, more than $I_{C,sat}$: $V_{CE} = 0.2\\ \\text{V}$, the transistor behaves like a closed switch.',
          es: 'El transistor está **saturado** cuando la base recibe más corriente de la que necesita el colector:\n$$ I_B = \\frac{V_{in} - 0{,}7}{R_B} = 0{,}43\\ \\text{mA} $$\n$$ I_{C,sat} = \\frac{V_{CC} - 0{,}2}{R_C} \\approx 10{,}2\\ \\text{mA} $$\nAquí $\\beta I_B = 43\\ \\text{mA}$, más que $I_{C,sat}$: $V_{CE} = 0{,}2\\ \\text{V}$, el transistor se comporta como una llave cerrada.' }],
        [16, 14, 260, TRY, {
          fr: '- $V_{in} = 0{,}5\\ \\text{V}$ : sous 0,7 V, pas de courant de base ; le transistor est **bloqué** et $V_{CE} = 5\\ \\text{V}$.\n- $R_B = 100\\ \\text{k}\\Omega$ : $\\beta I_B = 4{,}3\\ \\text{mA}$ ne suffit plus, le transistor quitte la saturation ($V_{CE} \\approx 3\\ \\text{V}$).\n- Bloqué, $R_C$ ne porte aucun courant ; saturé, elle a 4,8 V à ses bornes.',
          en: '- $V_{in} = 0.5\\ \\text{V}$: below 0.7 V there is no base current; the transistor is **cut off** and $V_{CE} = 5\\ \\text{V}$.\n- $R_B = 100\\ \\text{k}\\Omega$: $\\beta I_B = 4.3\\ \\text{mA}$ is no longer enough, the transistor leaves saturation ($V_{CE} \\approx 3\\ \\text{V}$).\n- Cut off, $R_C$ carries no current; saturated, it has 4.8 V across it.',
          es: '- $V_{in} = 0{,}5\\ \\text{V}$: por debajo de 0,7 V no hay corriente de base; el transistor queda **al corte** y $V_{CE} = 5\\ \\text{V}$.\n- $R_B = 100\\ \\text{k}\\Omega$: $\\beta I_B = 4{,}3\\ \\text{mA}$ ya no alcanza, el transistor sale de saturación ($V_{CE} \\approx 3\\ \\text{V}$).\n- Al corte, por $R_C$ no pasa corriente; saturado, tiene 4,8 V en sus bornes.' }, 1]]
      }
    },
    bjtclip: {
      t: { en: 'Transistor amplifier: a sine that clips', fr: 'Amplificateur à transistor : un sinus écrêté', es: 'Amplificador con transistor: una senoide que recorta' },
      d: { en: 'A sine Vin in series with the bias VBB. The plots show VCE against Vin and against time: the output is clipped where the transistor saturates. Change VBB or the amplitude (long press) and watch.', fr: 'Un sinus Vin en série avec la polarisation VBB. Les graphiques montrent VCE en fonction de Vin et du temps : la sortie est écrêtée là où le transistor sature. Changez VBB ou l’amplitude (appui long) et observez.', es: 'Una senoide lenta Vin en serie con la polarización VBB. Las gráficas muestran VCE en función de Vin y del tiempo: la salida queda recortada donde el transistor satura. Cambie VBB o la amplitud (toque largo) y observe.' },
      s: {
        c: [['vsource', 'VBB', 0, 9, 1, { V: 3.5 }], ['vsource', 'Vin', 4, 6, 2, { V: 0, wave: 'sine', amp: 2, f: 50 }], ['resistor', 'RB', 10, 6, 0, { R: 47000 }], ['bjt', 'Q1', 16, 6, 0],
          ['resistor', 'RC', 17, 2, 1, { R: 1000 }], ['vsource', 'VCC', 22, 6, 1, { V: 10 }],
          ['ground', '', 0, 11, 0], ['ground', '', 17, 8, 0], ['ground', '', 22, 8, 0]],
        w: [[[0, 7], [0, 6], [2, 6]], [[6, 6], [8, 6]], [[12, 6], [14, 6]], [[17, 0], [22, 0], [22, 4]]],
        sw: { x: ['Vin', 'V', -3, 3], y: [['Q1', 'vce']], t: 1 },
        tn: [[0, 14, 320, { fr: 'Amplifier, puis écrêter', en: 'Amplify, then clip', es: 'Amplificar y recortar' }, {
          fr: 'Autour du point de repos ($V_{BB} = 3{,}5\\ \\text{V}$ : $I_C \\approx 6\\ \\text{mA}$, $V_{CE} \\approx 4\\ \\text{V}$), le transistor amplifie et inverse :\n$$ \\frac{\\Delta V_{CE}}{\\Delta V_{in}} = -\\beta\\,\\frac{R_C}{R_B} \\approx -2{,}1 $$\nMais $V_{CE}$ ne descend pas sous 0,2 V : dès que $V_{in}$ dépasse 1,8 V, le transistor **sature** et le bas de la sinusoïde est écrêté.',
          en: 'Around the bias point ($V_{BB} = 3.5\\ \\text{V}$: $I_C \\approx 6\\ \\text{mA}$, $V_{CE} \\approx 4\\ \\text{V}$) the transistor amplifies and inverts:\n$$ \\frac{\\Delta V_{CE}}{\\Delta V_{in}} = -\\beta\\,\\frac{R_C}{R_B} \\approx -2.1 $$\nBut $V_{CE}$ cannot go below 0.2 V: as soon as $V_{in}$ exceeds 1.8 V the transistor **saturates** and the bottom of the sine is clipped.',
          es: 'Alrededor del punto de reposo ($V_{BB} = 3{,}5\\ \\text{V}$: $I_C \\approx 6\\ \\text{mA}$, $V_{CE} \\approx 4\\ \\text{V}$) el transistor amplifica e invierte:\n$$ \\frac{\\Delta V_{CE}}{\\Delta V_{in}} = -\\beta\\,\\frac{R_C}{R_B} \\approx -2{,}1 $$\nPero $V_{CE}$ no baja de 0,2 V: en cuanto $V_{in}$ supera 1,8 V el transistor **satura** y la parte baja de la senoide queda recortada.' }],
        [16, 14, 260, TRY, {
          fr: '- Ramenez l\'amplitude de $V_{in}$ à 1 V (appui long) : plus d\'écrêtage, $V_{CE}$ est une sinusoïde de 2,1 V d\'amplitude.\n- $V_{BB} = 4{,}5\\ \\text{V}$ : le repos se rapproche de la saturation, l\'écrêtage commence dès $V_{in} \\approx 0{,}8\\ \\text{V}$.\n- $V_{BB} = 1{,}5\\ \\text{V}$ : c\'est le haut qui est écrêté, à 10 V ; le transistor se bloque.',
          en: '- Bring the amplitude of $V_{in}$ down to 1 V (long press): no more clipping, $V_{CE}$ is a sine of amplitude 2.1 V.\n- $V_{BB} = 4.5\\ \\text{V}$: the bias point moves towards saturation, clipping starts at $V_{in} \\approx 0.8\\ \\text{V}$.\n- $V_{BB} = 1.5\\ \\text{V}$: now the top is clipped, at 10 V; the transistor cuts off.',
          es: '- Lleve la amplitud de $V_{in}$ a 1 V (toque largo): ya no recorta, $V_{CE}$ es una senoide de 2,1 V de amplitud.\n- $V_{BB} = 4{,}5\\ \\text{V}$: el reposo se acerca a la saturación, el recorte empieza en $V_{in} \\approx 0{,}8\\ \\text{V}$.\n- $V_{BB} = 1{,}5\\ \\text{V}$: ahora se recorta la parte alta, en 10 V; el transistor se corta.' }, 1]]
      }
    },
    lampswitch: {
      t: { en: 'Transistor switching a lamp', fr: 'Transistor commandant une lampe', es: 'Transistor que enciende una lámpara' },
      d: { en: 'S1 closed: I_B ≈ 9 mA, more than enough to saturate Q1 with a 12 V / 5 W lamp (I_C ≈ 0.41 A). Open S1: cut-off, the lamp goes out. Try RB = 2.2 kΩ: I_B is too small, Q1 stays in the active region and the lamp is dim.', fr: 'S1 fermé : I_B ≈ 9 mA, bien assez pour saturer Q1 avec une lampe 12 V / 5 W (I_C ≈ 0,41 A). S1 ouvert : blocage, la lampe s’éteint. Essayez RB = 2,2 kΩ : I_B est trop faible, Q1 reste en régime actif et la lampe éclaire faiblement.', es: 'S1 cerrado: I_B ≈ 9 mA, de sobra para saturar Q1 con una lámpara de 12 V / 5 W (I_C ≈ 0,41 A). S1 abierto: corte, la lámpara se apaga. Pruebe RB = 2,2 kΩ: I_B no alcanza, Q1 queda en activa y la lámpara apenas enciende.' },
      s: {
        c: [['vsource', 'Vin', 0, 9, 1, { V: 5 }], ['switch', 'S1', 2, 6, 0, { closed: true }], ['resistor', 'RB', 6, 6, 0, { R: 470 }], ['bjt', 'Q1', 10, 6, 0],
          ['lamp', 'LP1', 11, 2, 1, { Vn: 12, Pn: 5, look: 'lamp_bulb' }], ['vsource', 'VCC', 16, 6, 1, { V: 12 }],
          ['ground', '', 0, 11, 0], ['ground', '', 11, 8, 0], ['ground', '', 16, 8, 0]],
        w: [[[0, 7], [0, 6]], [[11, 0], [16, 0], [16, 4]]],
        tn: [[0, 14, 320, { fr: 'Commander une lampe', en: 'Switching a lamp', es: 'Encender una lámpara' }, {
          fr: 'La lampe 12 V / 5 W demande $I_C \\approx 0{,}41\\ \\text{A}$. Pour **saturer** $Q_1$ ($\\beta = 100$), la base doit recevoir plus de $I_C/\\beta \\approx 4{,}1\\ \\text{mA}$ :\n$$ I_B = \\frac{V_{in} - 0{,}7}{R_B} \\approx 9{,}1\\ \\text{mA} $$\nSaturé, $V_{CE} = 0{,}2\\ \\text{V}$ : la lampe a 11,8 V et le transistor dissipe moins de 0,1 W. Quelques milliampères en commandent 410.',
          en: 'The 12 V / 5 W lamp needs $I_C \\approx 0.41\\ \\text{A}$. To **saturate** $Q_1$ ($\\beta = 100$) the base must get more than $I_C/\\beta \\approx 4.1\\ \\text{mA}$:\n$$ I_B = \\frac{V_{in} - 0.7}{R_B} \\approx 9.1\\ \\text{mA} $$\nSaturated, $V_{CE} = 0.2\\ \\text{V}$: the lamp has 11.8 V and the transistor dissipates less than 0.1 W. A few milliamperes control 410.',
          es: 'La lámpara de 12 V / 5 W pide $I_C \\approx 0{,}41\\ \\text{A}$. Para **saturar** $Q_1$ ($\\beta = 100$) la base debe recibir más de $I_C/\\beta \\approx 4{,}1\\ \\text{mA}$:\n$$ I_B = \\frac{V_{in} - 0{,}7}{R_B} \\approx 9{,}1\\ \\text{mA} $$\nSaturado, $V_{CE} = 0{,}2\\ \\text{V}$: la lámpara tiene 11,8 V y el transistor disipa menos de 0,1 W. Unos pocos miliamperios manejan 410.' }],
        [16, 14, 260, TRY, {
          fr: '- Ouvrez $S_1$ : plus de courant de base, $Q_1$ se bloque et la lampe s\'éteint.\n- $R_B = 2{,}2\\ \\text{k}\\Omega$ : $I_B \\approx 2\\ \\text{mA}$ ne suffit plus. $Q_1$ reste en régime actif ($V_{CE} \\approx 6{,}4\\ \\text{V}$), la lampe éclaire faiblement et le transistor dissipe plus de 1 W.',
          en: '- Open $S_1$: no base current, $Q_1$ cuts off and the lamp goes out.\n- $R_B = 2.2\\ \\text{k}\\Omega$: $I_B \\approx 2\\ \\text{mA}$ is no longer enough. $Q_1$ stays in the active region ($V_{CE} \\approx 6.4\\ \\text{V}$), the lamp is dim and the transistor dissipates more than 1 W.',
          es: '- Abra $S_1$: sin corriente de base, $Q_1$ se corta y la lámpara se apaga.\n- $R_B = 2{,}2\\ \\text{k}\\Omega$: $I_B \\approx 2\\ \\text{mA}$ ya no alcanza. $Q_1$ queda en zona activa ($V_{CE} \\approx 6{,}4\\ \\text{V}$), la lámpara apenas enciende y el transistor disipa más de 1 W.' }, 1]]
      }
    },
    mosswitch: {
      t: { en: 'MOSFET switching a lamp', fr: 'MOSFET commandant une lampe', es: 'MOSFET que enciende una lámpara' },
      d: { en: 'Switch model. S1 closed: V_GS = 5 V > V_th = 2 V, the channel is a 0.1 Ω switch (I_D ≈ 0.41 A, V_DS ≈ 41 mV). The gate draws no current: RG only carries the 50 µA of RGS. Open S1: RGS pulls the gate to 0 V and the MOSFET is off.', fr: 'Modèle interrupteur. S1 fermé : V_GS = 5 V > V_th = 2 V, le canal est un interrupteur de 0,1 Ω (I_D ≈ 0,41 A, V_DS ≈ 41 mV). La grille ne consomme pas de courant : RG ne porte que les 50 µA de RGS. S1 ouvert : RGS ramène la grille à 0 V et le MOSFET est bloqué.', es: 'Modelo interruptor. S1 cerrado: V_GS = 5 V > V_th = 2 V, el canal es una llave de 0,1 Ω (I_D ≈ 0,41 A, V_DS ≈ 41 mV). La compuerta no consume corriente: por RG solo pasan los 50 µA de RGS. S1 abierto: RGS lleva la compuerta a 0 V y el MOSFET se corta.' },
      s: {
        c: [['vsource', 'Vin', 0, 9, 1, { V: 5 }], ['switch', 'S1', 2, 6, 0, { closed: true }], ['resistor', 'RG', 6, 6, 0, { R: 100 }], ['mosfet', 'M1', 10, 6, 0, { Ron: 0.1 }],
          ['resistor', 'RGS', 8, 9, 1, { R: 100000 }], ['lamp', 'LP1', 11, 2, 1, { Vn: 12, Pn: 5, look: 'lamp_bulb' }], ['vsource', 'VCC', 19, 6, 1, { V: 12 }],
          ['ground', '', 0, 11, 0], ['ground', '', 8, 11, 0], ['ground', '', 11, 8, 0], ['ground', '', 19, 8, 0]],
        w: [[[0, 7], [0, 6]], [[8, 6], [8, 7]], [[11, 0], [19, 0], [19, 4]]],
        tn: [[0, 14, 320, { fr: 'MOSFET en interrupteur', en: 'MOSFET as a switch', es: 'MOSFET como llave' }, {
          fr: 'Un MOSFET se commande en **tension** : il conduit quand $V_{GS}$ dépasse $V_{th} = 2\\ \\text{V}$. Ici $V_{GS} \\approx 5\\ \\text{V}$ : le canal est une résistance $R_{on} = 0{,}1\\ \\Omega$, en série avec la lampe ($12^2/5 = 28{,}8\\ \\Omega$).\n$$ I_D = \\frac{12}{28{,}8 + 0{,}1} \\approx 0{,}415\\ \\text{A} $$\n$$ V_{DS} = R_{on}\\,I_D \\approx 41\\ \\text{mV} $$\nLa grille ne prend aucun courant : $R_G$ ne porte que les 50 µA de $R_{GS}$.',
          en: 'A MOSFET is driven by a **voltage**: it conducts when $V_{GS}$ exceeds $V_{th} = 2\\ \\text{V}$. Here $V_{GS} \\approx 5\\ \\text{V}$: the channel is a resistance $R_{on} = 0.1\\ \\Omega$, in series with the lamp ($12^2/5 = 28.8\\ \\Omega$).\n$$ I_D = \\frac{12}{28.8 + 0.1} \\approx 0.415\\ \\text{A} $$\n$$ V_{DS} = R_{on}\\,I_D \\approx 41\\ \\text{mV} $$\nThe gate draws no current: $R_G$ only carries the 50 µA of $R_{GS}$.',
          es: 'Un MOSFET se maneja con una **tensión**: conduce cuando $V_{GS}$ supera $V_{th} = 2\\ \\text{V}$. Aquí $V_{GS} \\approx 5\\ \\text{V}$: el canal es una resistencia $R_{on} = 0{,}1\\ \\Omega$, en serie con la lámpara ($12^2/5 = 28{,}8\\ \\Omega$).\n$$ I_D = \\frac{12}{28{,}8 + 0{,}1} \\approx 0{,}415\\ \\text{A} $$\n$$ V_{DS} = R_{on}\\,I_D \\approx 41\\ \\text{mV} $$\nLa compuerta no toma corriente: por $R_G$ solo pasan los 50 µA de $R_{GS}$.' }],
        [16, 14, 260, TRY, {
          fr: '- Ouvrez $S_1$ : $R_{GS}$ ramène la grille à 0 V, le MOSFET se bloque.\n- Baissez $V_{in}$ sous 2 V : $V_{GS}$ passe sous $V_{th}$, même effet.\n- Comparez avec la lampe commandée par un transistor bipolaire : 41 mV au lieu de 0,2 V, et presque aucun courant de commande.',
          en: '- Open $S_1$: $R_{GS}$ pulls the gate to 0 V, the MOSFET turns off.\n- Lower $V_{in}$ below 2 V: $V_{GS}$ goes under $V_{th}$, the same effect.\n- Compare with the lamp switched by a bipolar transistor: 41 mV instead of 0.2 V, and almost no drive current.',
          es: '- Abra $S_1$: $R_{GS}$ lleva la compuerta a 0 V, el MOSFET se corta.\n- Baje $V_{in}$ por debajo de 2 V: $V_{GS}$ queda bajo $V_{th}$, el mismo efecto.\n- Compare con la lámpara manejada por un transistor bipolar: 41 mV en lugar de 0,2 V, y casi nada de corriente de mando.' }, 1]]
      }
    },
    mosamp: {
      t: { en: 'MOSFET: common-source stage', fr: 'MOSFET : montage source commune', es: 'MOSFET: etapa fuente común' },
      d: { en: 'Square-law model, K = 1 mA/V², V_th = 2 V. VG = 3 V: I_D = K(V_GS − V_th)² = 1 mA, V_DS = 9.8 V, saturation (a current source). Raise VG: I_D grows with the square of V_GS − V_th, until V_DS < V_GS − V_th (ohmic). Try a DC sweep of V_DS against VG.', fr: 'Modèle quadratique, K = 1 mA/V², V_th = 2 V. VG = 3 V : I_D = K(V_GS − V_th)² = 1 mA, V_DS = 9,8 V, régime saturé (une source de courant). Augmentez VG : I_D croît comme le carré de V_GS − V_th, jusqu’à V_DS < V_GS − V_th (ohmique). Essayez un balayage DC de V_DS en fonction de VG.', es: 'Modelo cuadrático, K = 1 mA/V², V_th = 2 V. VG = 3 V: I_D = K(V_GS − V_th)² = 1 mA, V_DS = 9,8 V, saturación (una fuente de corriente). Suba VG: I_D crece con el cuadrado de V_GS − V_th, hasta que V_DS < V_GS − V_th (óhmica). Pruebe un barrido DC de V_DS en función de VG.' },
      s: {
        c: [['vsource', 'VG', 0, 9, 1, { V: 3 }], ['resistor', 'RG', 4, 6, 0, { R: 10000 }], ['mosfet', 'M1', 10, 6, 0, { model: 'sq', K: 0.001 }],
          ['resistor', 'RD', 11, 2, 1, { R: 2200 }], ['vsource', 'VDD', 19, 6, 1, { V: 12 }],
          ['ground', '', 0, 11, 0], ['ground', '', 11, 8, 0], ['ground', '', 19, 8, 0]],
        w: [[[0, 7], [0, 6], [2, 6]], [[6, 6], [8, 6]], [[11, 0], [19, 0], [19, 4]]],
        tn: [[0, 14, 320, { fr: 'Source commune', en: 'Common source', es: 'Fuente común' }, {
          fr: 'En **saturation**, le MOSFET est une source de courant réglée par $V_{GS}$ ; la grille ne prend pas de courant, donc $V_{GS} = V_G = 3\\ \\text{V}$.\n$$ I_D = K\\,(V_{GS} - V_{th})^2 = 1\\ \\text{mA} $$\n$$ V_{DS} = V_{DD} - R_D I_D = 9{,}8\\ \\text{V} $$\nUne petite variation de $V_G$ ressort multipliée par $-g_m R_D$, avec $g_m = 2K(V_{GS} - V_{th}) = 2\\ \\text{mS}$ : un gain de −4,4.',
          en: 'In **saturation** the MOSFET is a current source set by $V_{GS}$; the gate draws no current, so $V_{GS} = V_G = 3\\ \\text{V}$.\n$$ I_D = K\\,(V_{GS} - V_{th})^2 = 1\\ \\text{mA} $$\n$$ V_{DS} = V_{DD} - R_D I_D = 9.8\\ \\text{V} $$\nA small change of $V_G$ comes out multiplied by $-g_m R_D$, with $g_m = 2K(V_{GS} - V_{th}) = 2\\ \\text{mS}$: a gain of −4.4.',
          es: 'En **saturación** el MOSFET es una fuente de corriente fijada por $V_{GS}$; la compuerta no toma corriente, así que $V_{GS} = V_G = 3\\ \\text{V}$.\n$$ I_D = K\\,(V_{GS} - V_{th})^2 = 1\\ \\text{mA} $$\n$$ V_{DS} = V_{DD} - R_D I_D = 9{,}8\\ \\text{V} $$\nUna pequeña variación de $V_G$ sale multiplicada por $-g_m R_D$, con $g_m = 2K(V_{GS} - V_{th}) = 2\\ \\text{mS}$: una ganancia de −4,4.' }],
        [16, 14, 260, TRY, {
          fr: '- $V_G = 4\\ \\text{V}$ : $I_D$ quadruple (4 mA) et $V_{DS}$ tombe à 3,2 V.\n- Au-delà de $V_G \\approx 4{,}1\\ \\text{V}$, $V_{DS}$ passe sous $V_{GS} - V_{th}$ : régime **ohmique**, le gain s\'effondre.\n- Tracez $V_{DS}$ en fonction de $V_G$ avec un **balayage DC**.',
          en: '- $V_G = 4\\ \\text{V}$: $I_D$ is four times larger (4 mA) and $V_{DS}$ falls to 3.2 V.\n- Above $V_G \\approx 4.1\\ \\text{V}$, $V_{DS}$ goes below $V_{GS} - V_{th}$: **ohmic** region, the gain collapses.\n- Plot $V_{DS}$ against $V_G$ with a **DC sweep**.',
          es: '- $V_G = 4\\ \\text{V}$: $I_D$ se cuadruplica (4 mA) y $V_{DS}$ cae a 3,2 V.\n- Por encima de $V_G \\approx 4{,}1\\ \\text{V}$, $V_{DS}$ queda por debajo de $V_{GS} - V_{th}$: zona **óhmica**, la ganancia se derrumba.\n- Grafique $V_{DS}$ en función de $V_G$ con un **barrido DC**.' }, 1]]
      }
    },
    pnp: {
      t: { en: 'PNP current source', fr: 'Source de courant à PNP', es: 'Fuente de corriente con PNP' },
      d: { en: 'The PNP transistor keeps the load current almost constant: change RL between 100 Ω and 4 kΩ.', fr: 'Le transistor PNP maintient le courant de charge presque constant : faites varier RL entre 100 Ω et 4 kΩ.', es: 'El transistor PNP mantiene casi constante la corriente de carga: varíe RL entre 100 Ω y 4 kΩ.' },
      s: {
        c: [['vsource', 'VCC', 0, 6, 1, { V: 12 }], ['resistor', 'RE', 11, 3, 1, { R: 2000 }], ['bjt', 'Q1', 10, 7, 0, { pol: 'pnp' }, true],
          ['resistor', 'R1', 6, 3, 1, { R: 10000 }], ['resistor', 'R2', 6, 10, 1, { R: 22000 }],
          ['resistor', 'RL', 11, 11, 1, { R: 1000 }], ['ground', '', 3, 14, 0]],
        w: [[[0, 4], [0, 0], [11, 0], [11, 1]], [[6, 0], [6, 1]], [[6, 5], [6, 8]], [[6, 7], [8, 7]],
          [[0, 8], [0, 14], [11, 14], [11, 13]], [[6, 12], [6, 14]]],
        tn: [[0, 17, 320, { fr: 'Source de courant', en: 'Current source', es: 'Fuente de corriente' }, {
          fr: 'Le pont $R_1$, $R_2$ fixe la base ; l\'émetteur est 0,7 V au-dessus. La tension de $R_E$ ne dépend donc pas de la charge :\n$$ V_{RE} \\approx V_{CC}\\,\\frac{R_1}{R_1 + R_2} - 0{,}7 \\approx 3\\ \\text{V} $$\n$$ I_L \\approx \\frac{V_{RE}}{R_E} \\approx 1{,}5\\ \\text{mA} $$\n(1,46 mA en comptant le courant de base.) Tant que $Q_1$ reste en régime actif, $R_L$ reçoit ce courant quelle que soit sa valeur.',
          en: 'The divider $R_1$, $R_2$ sets the base; the emitter is 0.7 V above it. So the voltage across $R_E$ does not depend on the load:\n$$ V_{RE} \\approx V_{CC}\\,\\frac{R_1}{R_1 + R_2} - 0.7 \\approx 3\\ \\text{V} $$\n$$ I_L \\approx \\frac{V_{RE}}{R_E} \\approx 1.5\\ \\text{mA} $$\n(1.46 mA when the base current is counted.) As long as $Q_1$ stays in the active region, $R_L$ gets this current whatever its value.',
          es: 'El divisor $R_1$, $R_2$ fija la base; el emisor está 0,7 V por encima. Entonces la tensión de $R_E$ no depende de la carga:\n$$ V_{RE} \\approx V_{CC}\\,\\frac{R_1}{R_1 + R_2} - 0{,}7 \\approx 3\\ \\text{V} $$\n$$ I_L \\approx \\frac{V_{RE}}{R_E} \\approx 1{,}5\\ \\text{mA} $$\n(1,46 mA contando la corriente de base.) Mientras $Q_1$ siga en zona activa, $R_L$ recibe esa corriente sea cual sea su valor.' }],
        [16, 17, 260, TRY, {
          fr: '- Faites varier $R_L$ de 100 Ω à 4 kΩ : le courant reste à 1,46 mA, c\'est la tension de $R_L$ qui change (0,15 V à 5,8 V).\n- Au-delà de 6 kΩ environ, il ne reste plus de tension pour $Q_1$ : il **sature** et le courant chute.\n- Changez $R_E$ : c\'est elle qui règle le courant.',
          en: '- Vary $R_L$ from 100 Ω to 4 kΩ: the current stays at 1.46 mA, it is the voltage across $R_L$ that changes (0.15 V to 5.8 V).\n- Above about 6 kΩ no voltage is left for $Q_1$: it **saturates** and the current drops.\n- Change $R_E$: it is the one that sets the current.',
          es: '- Varíe $R_L$ de 100 Ω a 4 kΩ: la corriente sigue en 1,46 mA, lo que cambia es la tensión de $R_L$ (0,15 V a 5,8 V).\n- Por encima de unos 6 kΩ no queda tensión para $Q_1$: **satura** y la corriente cae.\n- Cambie $R_E$: es la que fija la corriente.' }, 1]]
      }
    },
    depsrc: {
      t: { en: 'Dependent source and Thévenin', fr: 'Source commandée et Thévenin', es: 'Fuente dependiente y Thévenin' },
      d: { en: 'E1 = μ·vx depends on the voltage across the load. The dependent source is not set to zero: R_Th comes from a test source. Try μ = 3: R_Th becomes negative.', fr: 'E1 = μ·vx dépend de la tension aux bornes de la charge. La source commandée n’est pas annulée : R_Th s’obtient avec une source de test. Essayez μ = 3 : R_Th devient négative.', es: 'E1 = μ·vx depende de la tensión sobre la carga. La fuente dependiente no se pasiva: R_Th se obtiene con una fuente de prueba. Pruebe μ = 3: R_Th se vuelve negativa.' },
      s: {
        load: 'RL',
        c: [['vsource', 'V1', 0, 4, 1, { V: 10 }], ['resistor', 'R1', 4, 0, 0, { R: 1000 }], ['vsense', 'vx', 8, 4, 1],
          ['resistor', 'RL', 11, 5, 1, { R: 1000 }], ['resistor', 'R2', 14, 0, 0, { R: 1000 }],
          ['depv', 'E1', 18, 4, 1, { ctrl: 'vx', k: 0.5 }], ['ground', '', 4, 8, 0]],
        w: [[[0, 2], [0, 0], [2, 0]], [[6, 0], [12, 0]], [[8, 0], [8, 3]], [[11, 0], [11, 3]], [[16, 0], [18, 0], [18, 2]],
          [[0, 6], [0, 8], [18, 8], [18, 6]], [[8, 5], [8, 8]], [[11, 7], [11, 8]]],
        tn: [[0, 11, 320, { fr: 'Thévenin et source commandée', en: 'Thévenin and a dependent source', es: 'Thévenin y fuente dependiente' }, {
          fr: '$E_1 = \\mu\\,v_x$ suit la tension de la charge : on ne peut pas l\'éteindre pour calculer $R_{Th}$. Avec $R_1 = R_2 = R = 1\\ \\text{k}\\Omega$ et $\\mu = 0{,}5$, la loi des nœuds sans $R_L$ donne\n$$ E_{Th} = \\frac{V_1}{2 - \\mu} \\approx 6{,}67\\ \\text{V} $$\net une source de test à la place de $R_L$ :\n$$ R_{Th} = \\frac{R}{2 - \\mu} \\approx 667\\ \\Omega $$\nD\'où $I_L = E_{Th}/(R_{Th} + R_L) = 4\\ \\text{mA}$.',
          en: '$E_1 = \\mu\\,v_x$ follows the voltage of the load: it cannot be turned off to find $R_{Th}$. With $R_1 = R_2 = R = 1\\ \\text{k}\\Omega$ and $\\mu = 0.5$, the node equation without $R_L$ gives\n$$ V_{Th} = \\frac{V_1}{2 - \\mu} \\approx 6.67\\ \\text{V} $$\nand a test source in the place of $R_L$:\n$$ R_{Th} = \\frac{R}{2 - \\mu} \\approx 667\\ \\Omega $$\nHence $I_L = V_{Th}/(R_{Th} + R_L) = 4\\ \\text{mA}$.',
          es: '$E_1 = \\mu\\,v_x$ sigue a la tensión de la carga: no se la puede apagar para calcular $R_{Th}$. Con $R_1 = R_2 = R = 1\\ \\text{k}\\Omega$ y $\\mu = 0{,}5$, la ley de nodos sin $R_L$ da\n$$ E_{Th} = \\frac{V_1}{2 - \\mu} \\approx 6{,}67\\ \\text{V} $$\ny una fuente de prueba en el lugar de $R_L$:\n$$ R_{Th} = \\frac{R}{2 - \\mu} \\approx 667\\ \\Omega $$\nDe ahí $I_L = E_{Th}/(R_{Th} + R_L) = 4\\ \\text{mA}$.' }],
        [16, 11, 260, TRY, {
          fr: '- L\'onglet **Thévenin et Réq** donne $E_{Th}$, $R_{Th}$ et le courant de Norton, 10 mA.\n- $\\mu = 3$ : $R_{Th} = -1\\ \\text{k}\\Omega$. Une résistance négative : la source commandée fournit de l\'énergie.\n- $\\mu = 0$ : $E_1$ vaut 0 V, et l\'on retrouve $R_1 \\parallel R_2 = 500\\ \\Omega$.',
          en: '- The **Thévenin & Req** tab gives $V_{Th}$, $R_{Th}$ and the Norton current, 10 mA.\n- $\\mu = 3$: $R_{Th} = -1\\ \\text{k}\\Omega$. A negative resistance: the dependent source supplies energy.\n- $\\mu = 0$: $E_1$ is 0 V, and you are back to $R_1 \\parallel R_2 = 500\\ \\Omega$.',
          es: '- La pestaña **Thévenin y Req** da $E_{Th}$, $R_{Th}$ y la corriente de Norton, 10 mA.\n- $\\mu = 3$: $R_{Th} = -1\\ \\text{k}\\Omega$. Una resistencia negativa: la fuente dependiente entrega energía.\n- $\\mu = 0$: $E_1$ vale 0 V, y se vuelve a $R_1 \\parallel R_2 = 500\\ \\Omega$.' }, 1]]
      }
    },
    rc: {
      t: { en: 'RC circuit: charge and discharge', fr: 'Circuit RC : charge et décharge', es: 'Circuito RC: carga y descarga' },
      d: { en: 'S1 closed: C1 charges through R1 with τ = R1·C1 = 1 ms. Open S1 and close S2: it discharges through R2. ⟲ starts again from the discharged capacitor; the plot shows the voltage of C1 against time.', fr: 'S1 fermé : C1 se charge à travers R1 avec τ = R1·C1 = 1 ms. Ouvrez S1 et fermez S2 : il se décharge dans R2. ⟲ repart du condensateur déchargé ; le graphique montre la tension de C1 en fonction du temps.', es: 'S1 cerrada: C1 se carga a través de R1 con τ = R1·C1 = 1 ms. Abra S1 y cierre S2: se descarga sobre R2. ⟲ vuelve a empezar con el capacitor descargado; la gráfica muestra la tensión de C1 en función del tiempo.' },
      s: {
        c: [['vsource', 'V1', 0, 5, 1, { V: 10 }], ['switch', 'S1', 4, 2, 0, { closed: true }], ['resistor', 'R1', 8, 2, 0, { R: 1000 }],
          ['capacitor', 'C1', 12, 5, 1, { C: 1e-6 }], ['switch', 'S2', 16, 2, 0], ['resistor', 'R2', 18, 5, 1, { R: 1000 }], ['ground', '', 6, 9, 0]],
        w: [[[0, 3], [0, 2], [2, 2]], [[10, 2], [14, 2]], [[12, 2], [12, 3]], [[18, 2], [18, 3]],
          [[0, 7], [0, 9], [18, 9], [18, 7]], [[12, 7], [12, 9]]],
        sw: { y: [['C1', 'v']], t: 1 },
        tn: [[0, 12, 320, { fr: 'Charge et décharge', en: 'Charge and discharge', es: 'Carga y descarga' }, {
          fr: '$S_1$ fermé, le condensateur se charge à travers $R_1$ :\n$$ v_C(t) = V_1\\left(1 - e^{-t/\\tau}\\right) $$\n$$ \\tau = R_1 C_1 = 1\\ \\text{ms} $$\nAprès $\\tau$ il est à 63 % de $V_1$ ; après $5\\tau$, chargé. $S_1$ ouvert et $S_2$ fermé, il se décharge dans $R_2$ :\n$$ v_C(t) = V_0\\,e^{-t/(R_2 C_1)} $$',
          en: 'With $S_1$ closed the capacitor charges through $R_1$:\n$$ v_C(t) = V_1\\left(1 - e^{-t/\\tau}\\right) $$\n$$ \\tau = R_1 C_1 = 1\\ \\text{ms} $$\nAfter $\\tau$ it is at 63 % of $V_1$; after $5\\tau$, charged. With $S_1$ open and $S_2$ closed it discharges into $R_2$:\n$$ v_C(t) = V_0\\,e^{-t/(R_2 C_1)} $$',
          es: 'Con $S_1$ cerrado, el capacitor se carga a través de $R_1$:\n$$ v_C(t) = V_1\\left(1 - e^{-t/\\tau}\\right) $$\n$$ \\tau = R_1 C_1 = 1\\ \\text{ms} $$\nDespués de $\\tau$ está al 63 % de $V_1$; después de $5\\tau$, cargado. Con $S_1$ abierto y $S_2$ cerrado, se descarga en $R_2$:\n$$ v_C(t) = V_0\\,e^{-t/(R_2 C_1)} $$' }],
        [16, 12, 260, TRY, {
          fr: '- Doublez $R_1$ ou $C_1$ : la charge est deux fois plus lente.\n- ⟲ repart du condensateur déchargé.\n- Ouvrez $S_1$ en pleine charge : la tension reste où elle est, rien ne décharge $C_1$.',
          en: '- Double $R_1$ or $C_1$: the charge is twice as slow.\n- ⟲ starts again from the discharged capacitor.\n- Open $S_1$ during the charge: the voltage stays where it is, nothing discharges $C_1$.',
          es: '- Duplique $R_1$ o $C_1$: la carga es dos veces más lenta.\n- ⟲ vuelve a empezar con el capacitor descargado.\n- Abra $S_1$ en plena carga: la tensión se queda donde está, nada descarga $C_1$.' }, 1]]
      }
    },
    rcspdt: {
      t: { en: 'RC circuit with a changeover switch', fr: 'Circuit RC avec un inverseur', es: 'Circuito RC con un conmutador' },
      d: { en: 'One switch does it all: on A, C1 charges from V1 through R1 (τ = R1·C1 = 1 ms); on B, it discharges through the same R1. Select S1 and tap it to throw it. In its properties, "Operated: by a clock" makes it switch by itself: the square wave of the RC, with no generator.', fr: 'Un seul interrupteur fait tout : sur A, C1 se charge depuis V1 à travers R1 (τ = R1·C1 = 1 ms) ; sur B, il se décharge dans la même R1. Sélectionnez S1 et touchez-le pour le basculer. Dans ses propriétés, « Commande : par une horloge » le fait commuter tout seul : le créneau du RC, sans générateur.', es: 'Una sola llave hace todo: en A, C1 se carga desde V1 a través de R1 (τ = R1·C1 = 1 ms); en B, se descarga sobre la misma R1. Seleccione S1 y tóquelo para cambiarlo de posición. En sus propiedades, «Mando: por reloj» lo hace conmutar solo: la onda cuadrada del RC, sin generador.' },
      s: {
        c: [['vsource', 'V1', 0, 5, 1, { V: 10 }], ['spdt', 'S1', 6, 3, 2, { pos: 'a' }, true], ['resistor', 'R1', 10, 3, 0, { R: 1000 }],
          ['capacitor', 'C1', 14, 6, 1, { C: 1e-6 }], ['ground', '', 8, 9, 0]],
        w: [[[0, 3], [0, 2], [4, 2]], [[4, 4], [4, 9]], [[12, 3], [14, 3], [14, 4]], [[0, 7], [0, 9], [14, 9], [14, 8]]],
        sw: { y: [['C1', 'v']], t: 1 },
        tn: [[0, 12, 320, { fr: 'Un inverseur, deux positions', en: 'One switch, two positions', es: 'Una llave, dos posiciones' }, {
          fr: 'Sur **A**, $C_1$ se charge depuis $V_1$ à travers $R_1$ ; sur **B**, il se décharge dans la même $R_1$. La constante de temps est donc la même dans les deux sens :\n$$ \\tau = R_1 C_1 = 1\\ \\text{ms} $$\n$$ v_C(t) = v_\\infty + (v_0 - v_\\infty)\\,e^{-t/\\tau} $$\navec $v_\\infty = V_1$ sur A et $v_\\infty = 0$ sur B, et $v_0$ la tension au moment du basculement : celle d\'un condensateur ne saute jamais.',
          en: 'On **A**, $C_1$ charges from $V_1$ through $R_1$; on **B**, it discharges through the same $R_1$. So the time constant is the same both ways:\n$$ \\tau = R_1 C_1 = 1\\ \\text{ms} $$\n$$ v_C(t) = v_\\infty + (v_0 - v_\\infty)\\,e^{-t/\\tau} $$\nwith $v_\\infty = V_1$ on A and $v_\\infty = 0$ on B, and $v_0$ the voltage when the switch is thrown: the voltage of a capacitor never jumps.',
          es: 'En **A**, $C_1$ se carga desde $V_1$ a través de $R_1$; en **B**, se descarga sobre la misma $R_1$. La constante de tiempo es entonces la misma en los dos sentidos:\n$$ \\tau = R_1 C_1 = 1\\ \\text{ms} $$\n$$ v_C(t) = v_\\infty + (v_0 - v_\\infty)\\,e^{-t/\\tau} $$\ncon $v_\\infty = V_1$ en A y $v_\\infty = 0$ en B, y $v_0$ la tensión en el momento de conmutar: la de un capacitor nunca salta.' }],
        [16, 12, 260, TRY, {
          fr: '- Sélectionnez $S_1$ et touchez-le pour le basculer : charge, puis décharge.\n- Basculez avant la fin de la charge : la décharge part de la tension atteinte.\n- Dans ses propriétés, « Commande : Par une horloge » le fait commuter tout seul.',
          en: '- Select $S_1$ and tap it to throw it: charge, then discharge.\n- Throw it before the charge is over: the discharge starts from the voltage reached.\n- In its properties, "Operated: By a clock" makes it switch by itself.',
          es: '- Seleccione $S_1$ y tóquelo para cambiarlo de posición: carga, luego descarga.\n- Conmute antes de que termine la carga: la descarga parte de la tensión alcanzada.\n- En sus propiedades, «Mando: Por reloj» lo hace conmutar solo.' }, 1]]
      }
    },
    rcsquare: {
      t: { en: 'RC circuit with a square wave', fr: 'Circuit RC attaqué par un signal carré', es: 'Circuito RC con una onda cuadrada' },
      d: { en: 'Vin switches between 0 and 5 V at 100 Hz; τ = R1·C1 = 1 ms, so the capacitor has time to charge and discharge. Raise the frequency to 1 kHz, or R1 to 10 kΩ: it no longer has. Compare Transient and Steady state.', fr: 'Vin bascule entre 0 et 5 V à 100 Hz ; τ = R1·C1 = 1 ms : le condensateur a le temps de se charger et de se décharger. Montez la fréquence à 1 kHz, ou R1 à 10 kΩ : il ne l’a plus. Comparez Transitoire et Régime permanent.', es: 'Vin conmuta entre 0 y 5 V a 100 Hz; τ = R1·C1 = 1 ms: el capacitor tiene tiempo de cargarse y descargarse. Suba la frecuencia a 1 kHz, o R1 a 10 kΩ: ya no lo tiene. Compare Transitorio y Régimen permanente.' },
      s: {
        c: [['vsource', 'Vin', 0, 5, 1, { V: 5, wave: 'square', lo: 0, duty: 50, f: 100 }], ['resistor', 'R1', 4, 2, 0, { R: 1000 }],
          ['capacitor', 'C1', 8, 5, 1, { C: 1e-6 }], ['ground', '', 4, 9, 0]],
        w: [[[0, 3], [0, 2], [2, 2]], [[6, 2], [8, 2], [8, 3]], [[0, 7], [0, 9], [8, 9], [8, 7]]],
        sw: { y: [['Vin', 'v'], ['C1', 'v']], t: 1 },
        tn: [[0, 12, 320, { fr: 'Réponse à un signal carré', en: 'Response to a square wave', es: 'Respuesta a una onda cuadrada' }, {
          fr: 'À chaque front de $V_{in}$, $C_1$ repart vers la nouvelle valeur avec $\\tau = R_1 C_1 = 1\\ \\text{ms}$. À 100 Hz, il dispose d\'une demi-période :\n$$ \\frac{T}{2} = 5\\ \\text{ms} = 5\\,\\tau $$\nC\'est assez pour arriver : $v_C$ va de 0,03 V à 4,97 V. Quand $T/2$ devient comparable à $\\tau$, il n\'a plus le temps, et $v_C$ oscille peu autour de la moyenne, 2,5 V.',
          en: 'At each edge of $V_{in}$, $C_1$ sets off towards the new value with $\\tau = R_1 C_1 = 1\\ \\text{ms}$. At 100 Hz it has half a period to do so:\n$$ \\frac{T}{2} = 5\\ \\text{ms} = 5\\,\\tau $$\nThat is enough to get there: $v_C$ goes from 0.03 V to 4.97 V. When $T/2$ becomes comparable with $\\tau$ it no longer has the time, and $v_C$ swings a little around the average, 2.5 V.',
          es: 'En cada flanco de $V_{in}$, $C_1$ sale hacia el nuevo valor con $\\tau = R_1 C_1 = 1\\ \\text{ms}$. A 100 Hz dispone de medio período:\n$$ \\frac{T}{2} = 5\\ \\text{ms} = 5\\,\\tau $$\nAlcanza para llegar: $v_C$ va de 0,03 V a 4,97 V. Cuando $T/2$ se vuelve comparable con $\\tau$ ya no tiene tiempo, y $v_C$ oscila poco alrededor del promedio, 2,5 V.' }],
        [16, 12, 260, TRY, {
          fr: '- 1 kHz : $T/2 = \\tau/2$, $v_C$ ne va plus que de 1,9 V à 3,1 V.\n- $R_1 = 10\\ \\text{k}\\Omega$ à 100 Hz : le même résultat, seul le rapport entre $T$ et $\\tau$ compte.\n- Comparez **Transitoire** et **Régime permanent**.',
          en: '- 1 kHz: $T/2 = \\tau/2$, $v_C$ only goes from 1.9 V to 3.1 V.\n- $R_1 = 10\\ \\text{k}\\Omega$ at 100 Hz: the same result, only the ratio of $T$ to $\\tau$ matters.\n- Compare **Transient** and **Steady state**.',
          es: '- 1 kHz: $T/2 = \\tau/2$, $v_C$ solo va de 1,9 V a 3,1 V.\n- $R_1 = 10\\ \\text{k}\\Omega$ a 100 Hz: el mismo resultado, solo cuenta la relación entre $T$ y $\\tau$.\n- Compare **Transitorio** y **Régimen permanente**.' }, 1]]
      }
    },
    rl: {
      t: { en: 'RL circuit with a free-wheeling diode', fr: 'Circuit RL avec diode de roue libre', es: 'Circuito RL con diodo de rueda libre' },
      d: { en: 'S1 closed: the current of L1 rises with τ = L1/R1 = 1 ms. Open S1: the current cannot stop at once and goes on through D1. Remove D1 and open S1 again: the simulator reports the jump that a real circuit turns into a spark.', fr: 'S1 fermé : le courant de L1 s’établit avec τ = L1/R1 = 1 ms. Ouvrez S1 : le courant ne peut pas s’arrêter d’un coup et continue à travers D1. Retirez D1 et ouvrez S1 de nouveau : le simulateur signale le saut qui, dans un vrai circuit, donne une étincelle.', es: 'S1 cerrada: la corriente de L1 crece con τ = L1/R1 = 1 ms. Abra S1: la corriente no puede cortarse de golpe y sigue por D1. Quite D1 y abra S1 otra vez: el simulador avisa del salto que en un circuito real es una chispa.' },
      s: {
        c: [['vsource', 'V1', 0, 5, 1, { V: 12 }], ['switch', 'S1', 4, 2, 0, { closed: true }], ['diode', 'D1', 6, 6, 3],
          ['resistor', 'R1', 10, 2, 0, { R: 100 }], ['inductor', 'L1', 14, 5, 1, { L: 0.1 }], ['ground', '', 10, 9, 0]],
        w: [[[0, 3], [0, 2], [2, 2]], [[6, 2], [8, 2]], [[6, 2], [6, 4]], [[6, 8], [6, 9]], [[12, 2], [14, 2], [14, 3]],
          [[0, 7], [0, 9], [14, 9], [14, 7]]],
        sw: { y: [['L1', 'i']], t: 1 },
        tn: [[0, 12, 320, { fr: 'Bobine et roue libre', en: 'Inductor and free-wheeling', es: 'Inductor y rueda libre' }, {
          fr: '$S_1$ fermé, le courant de la bobine s\'établit sans saut, vers $V_1/R_1 = 120\\ \\text{mA}$ :\n$$ i_L(t) = \\frac{V_1}{R_1}\\left(1 - e^{-t/\\tau}\\right) $$\n$$ \\tau = \\frac{L_1}{R_1} = 1\\ \\text{ms} $$\nÀ l\'ouverture, ce courant ne peut pas s\'arrêter d\'un coup : il continue par $D_1$, la diode de **roue libre**, et s\'éteint dans $R_1$. Sans elle, la bobine imposerait une surtension à l\'interrupteur.',
          en: 'With $S_1$ closed the inductor current builds up without a jump, towards $V_1/R_1 = 120\\ \\text{mA}$:\n$$ i_L(t) = \\frac{V_1}{R_1}\\left(1 - e^{-t/\\tau}\\right) $$\n$$ \\tau = \\frac{L_1}{R_1} = 1\\ \\text{ms} $$\nWhen the switch opens, this current cannot stop at once: it goes on through $D_1$, the **free-wheeling** diode, and dies out in $R_1$. Without it the inductor would force an overvoltage on the switch.',
          es: 'Con $S_1$ cerrada, la corriente del inductor se establece sin saltos, hacia $V_1/R_1 = 120\\ \\text{mA}$:\n$$ i_L(t) = \\frac{V_1}{R_1}\\left(1 - e^{-t/\\tau}\\right) $$\n$$ \\tau = \\frac{L_1}{R_1} = 1\\ \\text{ms} $$\nAl abrir, esa corriente no puede cortarse de golpe: sigue por $D_1$, el diodo de **rueda libre**, y se extingue en $R_1$. Sin él, el inductor impondría una sobretensión a la llave.' }],
        [16, 12, 260, TRY, {
          fr: '- Ouvrez $S_1$ : le courant décroît à travers $D_1$ et s\'annule en 3 ms environ.\n- ⟲ repart du courant nul.\n- Retirez $D_1$ et ouvrez $S_1$ : le simulateur signale le saut de courant, une étincelle dans un vrai circuit.',
          en: '- Open $S_1$: the current decays through $D_1$ and reaches zero in about 3 ms.\n- ⟲ starts again from zero current.\n- Remove $D_1$ and open $S_1$: the simulator reports the jump of the current, a spark in a real circuit.',
          es: '- Abra $S_1$: la corriente decrece por $D_1$ y se anula en unos 3 ms.\n- ⟲ vuelve a empezar con corriente nula.\n- Quite $D_1$ y abra $S_1$: el simulador avisa del salto de corriente, una chispa en un circuito real.' }, 1]]
      }
    },
    rlc: {
      t: { en: 'Series RLC: damped oscillation', fr: 'RLC série : oscillation amortie', es: 'RLC serie: oscilación amortiguada' },
      d: { en: 'A 5 V step on R, L and C in series: the voltage of C1 overshoots and oscillates around 5 V (f ≈ 500 Hz) before settling. Try R1 = 632 Ω (critical damping) and 2 kΩ (no oscillation). The Results tab gives the natural frequency and the damping.', fr: 'Un échelon de 5 V sur R, L et C en série : la tension de C1 dépasse 5 V et oscille autour (f ≈ 500 Hz) avant de se stabiliser. Essayez R1 = 632 Ω (amortissement critique) et 2 kΩ (plus d’oscillation). L’onglet Résultats donne la fréquence propre et l’amortissement.', es: 'Un escalón de 5 V sobre R, L y C en serie: la tensión de C1 sobrepasa 5 V y oscila alrededor (f ≈ 500 Hz) antes de estabilizarse. Pruebe R1 = 632 Ω (amortiguamiento crítico) y 2 kΩ (sin oscilación). La pestaña Resultados da la frecuencia propia y el amortiguamiento.' },
      s: {
        c: [['vsource', 'V1', 0, 5, 1, { V: 5 }], ['switch', 'S1', 4, 2, 0, { closed: true }], ['resistor', 'R1', 8, 2, 0, { R: 100 }],
          ['inductor', 'L1', 12, 2, 0, { L: 0.1 }], ['capacitor', 'C1', 16, 5, 1, { C: 1e-6 }], ['ground', '', 8, 9, 0]],
        w: [[[0, 3], [0, 2], [2, 2]], [[14, 2], [16, 2], [16, 3]], [[0, 7], [0, 9], [16, 9], [16, 7]]],
        sw: { y: [['C1', 'v']], t: 1 },
        tn: [[0, 12, 340, { fr: 'Second ordre', en: 'Second order', es: 'Segundo orden' }, {
          fr: 'Le même courant traverse $R$, $L$ et $C$ ; la tension du condensateur obéit à\n$$ LC\\,\\ddot{v}_C + RC\\,\\dot{v}_C + v_C = V_1 $$\n$$ \\omega_0 = \\frac{1}{\\sqrt{LC}} \\approx 3160\\ \\text{rad/s} $$\n$$ \\zeta = \\frac{R}{2}\\sqrt{\\frac{C}{L}} \\approx 0{,}16 $$\n$\\zeta < 1$ : la réponse **oscille** (≈ 500 Hz) avant de se poser sur $V_1$.',
          en: 'The same current flows through $R$, $L$ and $C$; the capacitor voltage obeys\n$$ LC\\,\\ddot{v}_C + RC\\,\\dot{v}_C + v_C = V_1 $$\n$$ \\omega_0 = \\frac{1}{\\sqrt{LC}} \\approx 3160\\ \\text{rad/s} $$\n$$ \\zeta = \\frac{R}{2}\\sqrt{\\frac{C}{L}} \\approx 0.16 $$\n$\\zeta < 1$: the response **oscillates** (≈ 500 Hz) before settling on $V_1$.',
          es: 'La misma corriente atraviesa $R$, $L$ y $C$; la tensión del capacitor obedece a\n$$ LC\\,\\ddot{v}_C + RC\\,\\dot{v}_C + v_C = V_1 $$\n$$ \\omega_0 = \\frac{1}{\\sqrt{LC}} \\approx 3160\\ \\text{rad/s} $$\n$$ \\zeta = \\frac{R}{2}\\sqrt{\\frac{C}{L}} \\approx 0{,}16 $$\n$\\zeta < 1$: la respuesta **oscila** (≈ 500 Hz) antes de asentarse en $V_1$.' }],
        [17, 12, 260, TRY, {
          fr: '- $R_1 = 632\\ \\Omega$ : amortissement **critique** ($\\zeta = 1$), le plus rapide sans dépassement.\n- $R_1 = 2\\ \\text{k}\\Omega$ : plus d\'oscillation, la réponse est lente.\n- L\'onglet Résultats donne la fréquence propre et l\'amortissement.',
          en: '- $R_1 = 632\\ \\Omega$: **critical** damping ($\\zeta = 1$), the fastest without overshoot.\n- $R_1 = 2\\ \\text{k}\\Omega$: no oscillation any more, the response is slow.\n- The Results tab gives the natural frequency and the damping.',
          es: '- $R_1 = 632\\ \\Omega$: amortiguamiento **crítico** ($\\zeta = 1$), el más rápido sin sobrepaso.\n- $R_1 = 2\\ \\text{k}\\Omega$: ya no oscila, la respuesta es lenta.\n- La pestaña Resultados da la frecuencia propia y el amortiguamiento.' }, 1]]
      }
    },
    rectifier: {
      t: { en: 'Bridge rectifier with a filter capacitor', fr: 'Pont de diodes avec condensateur de filtrage', es: 'Puente de diodos con capacitor de filtro' },
      d: { en: 'Four diodes rectify the 50 Hz sine; C1 holds the voltage between two peaks, and RL discharges it: that is the ripple. Change C1 (10 µF, 470 µF) or RL and watch it. Steady state shows the ripple once the capacitor is charged.', fr: 'Quatre diodes redressent le sinus à 50 Hz ; C1 maintient la tension entre deux crêtes et RL le décharge : c’est l’ondulation. Changez C1 (10 µF, 470 µF) ou RL et observez. Le régime permanent montre l’ondulation une fois le condensateur chargé.', es: 'Cuatro diodos rectifican la senoide de 50 Hz; C1 sostiene la tensión entre dos picos y RL lo descarga: ese es el rizado. Cambie C1 (10 µF, 470 µF) o RL y observe. El régimen permanente muestra el rizado con el capacitor ya cargado.' },
      s: {
        c: [['vsource', 'Vin', 9, 6, 0, { V: 0, wave: 'sine', amp: 10, f: 50 }], ['diode', 'D1', 5, 3, 3], ['diode', 'D2', 5, 9, 3], ['diode', 'D3', 13, 3, 3], ['diode', 'D4', 13, 9, 3],
          ['capacitor', 'C1', 17, 6, 1, { C: 1e-4 }], ['resistor', 'RL', 21, 6, 1, { R: 1000 }], ['ground', '', 19, 11, 0]],
        w: [[[5, 5], [5, 7]], [[13, 5], [13, 7]], [[5, 6], [7, 6]], [[11, 6], [13, 6]], [[5, 1], [21, 1], [21, 4]], [[17, 1], [17, 4]],
          [[5, 11], [21, 11], [21, 8]], [[17, 8], [17, 11]]],
        sw: { y: [['Vin', 'v'], ['RL', 'v']], t: 1 },
        tn: [[4.5, 14, 320, { fr: 'Redresser et filtrer', en: 'Rectify and filter', es: 'Rectificar y filtrar' }, {
          fr: 'À chaque alternance, deux diodes conduisent : la charge voit $|v_{in}|$ moins deux seuils.\n$$ V_{max} = 10 - 2 \\times 0{,}7 = 8{,}6\\ \\text{V} $$\nEntre deux crêtes (10 ms), $C_1$ alimente seul $R_L$ et se décharge un peu : c\'est l\'**ondulation**.\n$$ \\Delta V \\approx \\frac{V_{max}}{2 f R_L C_1} \\approx 0{,}86\\ \\text{V} $$\nLa simulation donne 0,72 V : la décharge dure un peu moins d\'une demi-période.',
          en: 'In each half-cycle two diodes conduct: the load sees $|v_{in}|$ less two diode drops.\n$$ V_{max} = 10 - 2 \\times 0.7 = 8.6\\ \\text{V} $$\nBetween two peaks (10 ms) $C_1$ feeds $R_L$ alone and discharges a little: that is the **ripple**.\n$$ \\Delta V \\approx \\frac{V_{max}}{2 f R_L C_1} \\approx 0.86\\ \\text{V} $$\nThe simulation gives 0.72 V: the discharge lasts a little less than half a period.',
          es: 'En cada semiciclo conducen dos diodos: la carga ve $|v_{in}|$ menos dos caídas de diodo.\n$$ V_{max} = 10 - 2 \\times 0{,}7 = 8{,}6\\ \\text{V} $$\nEntre dos picos (10 ms), $C_1$ alimenta solo a $R_L$ y se descarga un poco: ese es el **rizado**.\n$$ \\Delta V \\approx \\frac{V_{max}}{2 f R_L C_1} \\approx 0{,}86\\ \\text{V} $$\nLa simulación da 0,72 V: la descarga dura un poco menos de medio período.' }],
        [20.5, 14, 260, TRY, {
          fr: '- $C_1 = 470\\ \\mu\\text{F}$ : l\'ondulation tombe à 0,17 V. $C_1 = 10\\ \\mu\\text{F}$ : la tension retombe à 4,5 V entre deux crêtes.\n- Diminuez $R_L$ : plus de courant, donc plus d\'ondulation.\n- **Régime permanent** montre l\'ondulation une fois $C_1$ chargé.',
          en: '- $C_1 = 470\\ \\mu\\text{F}$: the ripple falls to 0.17 V. $C_1 = 10\\ \\mu\\text{F}$: the voltage drops to 4.5 V between two peaks.\n- Lower $R_L$: more current, so more ripple.\n- **Steady state** shows the ripple once $C_1$ is charged.',
          es: '- $C_1 = 470\\ \\mu\\text{F}$: el rizado cae a 0,17 V. $C_1 = 10\\ \\mu\\text{F}$: la tensión baja hasta 4,5 V entre dos picos.\n- Disminuya $R_L$: más corriente, entonces más rizado.\n- **Régimen permanente** muestra el rizado con $C_1$ ya cargado.' }, 1]]
      }
    },
    integrator: {
      t: { en: 'Op-amp integrator', fr: 'Intégrateur à AOP', es: 'Integrador con amplificador operacional' },
      d: { en: 'The square wave at the input becomes a triangle at the output: v_out = −(1/R1·C1)·∫v_in dt. Rf keeps the output from drifting; remove it and feed a constant voltage: the output ramps until the op-amp saturates.', fr: 'Le carré à l’entrée devient un triangle à la sortie : v_s = −(1/R1·C1)·∫v_e dt. Rf empêche la sortie de dériver ; retirez-la et appliquez une tension constante : la sortie part en rampe jusqu’à la saturation de l’AOP.', es: 'La cuadrada de la entrada se vuelve una triangular en la salida: v_o = −(1/R1·C1)·∫v_i dt. Rf evita que la salida derive; quítela y aplique una tensión constante: la salida sube en rampa hasta que el operacional satura.' },
      s: {
        c: [['vsource', 'Vin', 0, 6, 1, { V: 1, wave: 'square', lo: -1, duty: 50, f: 100 }], ['resistor', 'R1', 5, 4, 0, { R: 10000 }], ['opamp', 'U1', 12, 5, 0],
          ['capacitor', 'C1', 12, 1, 0, { C: 1e-6 }], ['resistor', 'Rf', 12, -2, 0, { R: 100000 }], ['resistor', 'RL', 18, 7, 1, { R: 10000 }],
          ['ground', '', 0, 8, 0], ['ground', '', 9, 8, 0], ['ground', '', 18, 9, 0]],
        w: [[[0, 4], [3, 4]], [[7, 4], [9, 4]], [[9, 6], [9, 8]], [[8, 4], [8, -2], [10, -2]], [[8, 1], [10, 1]], [[14, 1], [16, 1]], [[14, -2], [16, -2], [16, 5]], [[15, 5], [18, 5]]],
        sw: { y: [['Vin', 'v'], ['RL', 'v']], t: 1 },
        tn: [[0, 12, 320, { fr: 'Intégrateur', en: 'Integrator', es: 'Integrador' }, {
          fr: 'L\'entrée − est une masse virtuelle : le courant $v_{in}/R_1$ ne peut aller que dans $C_1$, qui l\'intègre.\n$$ v_{out} = -\\frac{1}{R_1 C_1}\\int v_{in}\\,dt $$\n$R_1 C_1 = 10\\ \\text{ms}$ : avec ±1 V en entrée, la sortie est une rampe de ∓100 V/s. En une demi-période (5 ms) elle parcourt 0,5 V : un **triangle** de ±0,25 V.',
          en: 'The − input is a virtual ground: the current $v_{in}/R_1$ can only go into $C_1$, which integrates it.\n$$ v_{out} = -\\frac{1}{R_1 C_1}\\int v_{in}\\,dt $$\n$R_1 C_1 = 10\\ \\text{ms}$: with ±1 V at the input the output is a ramp of ∓100 V/s. In half a period (5 ms) it covers 0.5 V: a **triangle** of ±0.25 V.',
          es: 'La entrada − es una masa virtual: la corriente $v_{in}/R_1$ solo puede ir a $C_1$, que la integra.\n$$ v_{out} = -\\frac{1}{R_1 C_1}\\int v_{in}\\,dt $$\n$R_1 C_1 = 10\\ \\text{ms}$: con ±1 V en la entrada, la salida es una rampa de ∓100 V/s. En medio período (5 ms) recorre 0,5 V: una **triangular** de ±0,25 V.' }],
        [16, 12, 260, TRY, {
          fr: '- Doublez la fréquence : le triangle est deux fois plus petit.\n- $R_f$ limite le gain en continu à $-R_f/R_1 = -10$ et empêche la sortie de dériver.\n- Retirez $R_f$ et mettez $V_{in}$ en continu : la sortie part en rampe jusqu\'à la saturation de l\'ampli.',
          en: '- Double the frequency: the triangle is half as large.\n- $R_f$ limits the DC gain to $-R_f/R_1 = -10$ and keeps the output from drifting.\n- Remove $R_f$ and make $V_{in}$ a constant voltage: the output ramps until the op-amp saturates.',
          es: '- Duplique la frecuencia: la triangular es la mitad de grande.\n- $R_f$ limita la ganancia en continua a $-R_f/R_1 = -10$ y evita que la salida derive.\n- Quite $R_f$ y ponga $V_{in}$ en continua: la salida sube en rampa hasta que el amplificador satura.' }, 1]]
      }
    },
    differentiator: {
      t: { en: 'Op-amp differentiator', fr: 'Dérivateur à AOP', es: 'Derivador con amplificador operacional' },
      d: { en: 'The triangle at the input becomes a square at the output: v_out = −R1·C1·dv_in/dt (slope 400 V/s × 1 ms = 0.4 V). Set Vin to a sine: the output is a cosine, and its amplitude grows with the frequency.', fr: 'Le triangle à l’entrée devient un carré à la sortie : v_s = −R1·C1·dv_e/dt (pente 400 V/s × 1 ms = 0,4 V). Passez Vin en sinus : la sortie est un cosinus, dont l’amplitude croît avec la fréquence.', es: 'La triangular de la entrada se vuelve una cuadrada en la salida: v_o = −R1·C1·dv_i/dt (pendiente 400 V/s × 1 ms = 0,4 V). Ponga Vin en senoidal: la salida es un coseno, y su amplitud crece con la frecuencia.' },
      s: {
        c: [['vsource', 'Vin', 0, 6, 1, { V: 0, wave: 'tri', amp: 1, f: 100 }], ['capacitor', 'C1', 5, 4, 0, { C: 1e-7 }], ['opamp', 'U1', 12, 5, 0],
          ['resistor', 'R1', 12, 1, 0, { R: 10000 }], ['resistor', 'RL', 18, 7, 1, { R: 10000 }],
          ['ground', '', 0, 8, 0], ['ground', '', 9, 8, 0], ['ground', '', 18, 9, 0]],
        w: [[[0, 4], [3, 4]], [[7, 4], [9, 4]], [[9, 6], [9, 8]], [[8, 4], [8, 1], [10, 1]], [[14, 1], [16, 1], [16, 5]], [[15, 5], [18, 5]]],
        sw: { y: [['Vin', 'v'], ['RL', 'v']], t: 1 },
        tn: [[0, 12, 320, { fr: 'Dérivateur', en: 'Differentiator', es: 'Derivador' }, {
          fr: 'Le courant de $C_1$ est proportionnel à la **pente** de l\'entrée, et il passe tout entier dans $R_1$ :\n$$ v_{out} = -R_1 C_1\\,\\frac{dv_{in}}{dt} $$\n$R_1 C_1 = 1\\ \\text{ms}$. Le triangle (±1 V, 100 Hz) monte et descend à 400 V/s : la sortie est un **carré** de ∓0,4 V.',
          en: 'The current of $C_1$ is proportional to the **slope** of the input, and all of it flows through $R_1$:\n$$ v_{out} = -R_1 C_1\\,\\frac{dv_{in}}{dt} $$\n$R_1 C_1 = 1\\ \\text{ms}$. The triangle (±1 V, 100 Hz) rises and falls at 400 V/s: the output is a **square wave** of ∓0.4 V.',
          es: 'La corriente de $C_1$ es proporcional a la **pendiente** de la entrada, y pasa entera por $R_1$:\n$$ v_{out} = -R_1 C_1\\,\\frac{dv_{in}}{dt} $$\n$R_1 C_1 = 1\\ \\text{ms}$. La triangular (±1 V, 100 Hz) sube y baja a 400 V/s: la salida es una **cuadrada** de ∓0,4 V.' }],
        [16, 12, 260, TRY, {
          fr: '- Passez $V_{in}$ en sinus : la sortie est un cosinus d\'amplitude $2\\pi f R_1 C_1 \\approx 0{,}63\\ \\text{V}$.\n- Doublez la fréquence : l\'amplitude de la sortie double aussi.\n- Un dérivateur amplifie ce qui varie vite : il est sensible au bruit.',
          en: '- Make $V_{in}$ a sine: the output is a cosine of amplitude $2\\pi f R_1 C_1 \\approx 0.63\\ \\text{V}$.\n- Double the frequency: the amplitude of the output doubles too.\n- A differentiator amplifies what changes fast: it is sensitive to noise.',
          es: '- Ponga $V_{in}$ en senoidal: la salida es un coseno de amplitud $2\\pi f R_1 C_1 \\approx 0{,}63\\ \\text{V}$.\n- Duplique la frecuencia: la amplitud de la salida también se duplica.\n- Un derivador amplifica lo que varía rápido: es sensible al ruido.' }, 1]]
      }
    },
    bucksw: {
      t: { en: 'Buck converter with an ideal switch', fr: 'Hacheur série (buck) à interrupteur idéal', es: 'Fuente buck con llave ideal' },
      d: { en: 'S1 opens and closes by itself at 20 kHz (duty cycle D = 50 %): no transistor, no gate drive. While it is closed the current of L1 rises; while it is open it goes on through D1 and falls. L1 and C1 smooth the pulses: V_out ≈ D·V_in. Transient shows the start-up, Steady state the ripple. Change the duty cycle of S1, or raise RL to 200 Ω (discontinuous conduction).', fr: 'S1 s’ouvre et se ferme tout seul à 20 kHz (rapport cyclique D = 50 %) : ni transistor ni commande de grille. Fermé, le courant de L1 monte ; ouvert, il continue par D1 et descend. L1 et C1 lissent les impulsions : V_s ≈ D·V_e. Le transitoire montre le démarrage, le régime permanent l’ondulation. Changez le rapport cyclique de S1, ou montez RL à 200 Ω (conduction discontinue).', es: 'S1 abre y cierra sola a 20 kHz (ciclo de trabajo D = 50 %): sin transistor ni excitación de compuerta. Cerrada, la corriente de L1 sube; abierta, sigue por D1 y baja. L1 y C1 alisan los pulsos: V_o ≈ D·V_i. El transitorio muestra el arranque, el régimen permanente el rizado. Cambie el ciclo de trabajo de S1, o suba RL a 200 Ω (conducción discontinua).' },
      s: {
        c: [['vsource', 'Vin', 0, 5, 1, { V: 12 }], ['switch', 'S1', 6, 2, 0, { drive: 'clk', f: 20000, duty: 50 }], ['diode', 'D1', 12, 6, 3],
          ['inductor', 'L1', 19, 2, 0, { L: 1e-3 }], ['capacitor', 'C1', 27, 6, 1, { C: 4.7e-5 }], ['resistor', 'RL', 34, 6, 1, { R: 10 }], ['ground', '', 19, 10, 0]],
        w: [[[0, 3], [0, 2], [4, 2]], [[8, 2], [17, 2]], [[12, 2], [12, 4]], [[21, 2], [34, 2], [34, 4]], [[27, 2], [27, 4]],
          [[0, 7], [0, 10], [34, 10], [34, 8]], [[12, 8], [12, 10]], [[27, 8], [27, 10]]],
        sw: { y: [['L1', 'i'], ['RL', 'v']], t: 1 },
        sim: { tz: 7 },
        tn: [[0, 13, 340, { fr: 'Principe du hacheur série', en: 'How a buck converter works', es: 'Principio del convertidor buck' }, {
          fr: '$S_1$ fermé, pendant $DT$, la bobine voit $V_{in} - V_{out}$ et son courant monte ; ouvert, le courant continue par $D_1$ et descend. En régime permanent, montée et descente se compensent :\n$$ V_{out} \\approx D\\,V_{in} = 6\\ \\text{V} $$\n$$ \\Delta i_L = \\frac{(V_{in} - V_{out})\\,D}{L_1 f} \\approx 0{,}16\\ \\text{A} $$\nLa simulation donne 5,65 V : le seuil de $D_1$ (0,7 V) compte pendant la moitié du temps.',
          en: 'With $S_1$ closed, during $DT$, the inductor sees $V_{in} - V_{out}$ and its current rises; open, the current goes on through $D_1$ and falls. In steady state the rise and the fall cancel:\n$$ V_{out} \\approx D\\,V_{in} = 6\\ \\text{V} $$\n$$ \\Delta i_L = \\frac{(V_{in} - V_{out})\\,D}{L_1 f} \\approx 0.16\\ \\text{A} $$\nThe simulation gives 5.65 V: the drop of $D_1$ (0.7 V) counts for half of the time.',
          es: 'Con $S_1$ cerrada, durante $DT$, el inductor ve $V_{in} - V_{out}$ y su corriente sube; abierta, la corriente sigue por $D_1$ y baja. En régimen permanente, subida y bajada se compensan:\n$$ V_{out} \\approx D\\,V_{in} = 6\\ \\text{V} $$\n$$ \\Delta i_L = \\frac{(V_{in} - V_{out})\\,D}{L_1 f} \\approx 0{,}16\\ \\text{A} $$\nLa simulación da 5,65 V: la caída de $D_1$ (0,7 V) cuenta durante la mitad del tiempo.' }],
        [17, 13, 260, TRY, {
          fr: '- Changez le rapport cyclique de $S_1$ : $V_{out}$ suit $D\\,V_{in}$.\n- $R_L = 200\\ \\Omega$ : le courant de $L_1$ s\'annule à chaque période (**conduction discontinue**) et $V_{out}$ monte à 7,8 V.\n- **Transitoire** montre le démarrage, **Régime permanent** l\'ondulation.',
          en: '- Change the duty cycle of $S_1$: $V_{out}$ follows $D\\,V_{in}$.\n- $R_L = 200\\ \\Omega$: the current of $L_1$ reaches zero in every period (**discontinuous conduction**) and $V_{out}$ rises to 7.8 V.\n- **Transient** shows the start-up, **Steady state** the ripple.',
          es: '- Cambie el ciclo de trabajo de $S_1$: $V_{out}$ sigue a $D\\,V_{in}$.\n- $R_L = 200\\ \\Omega$: la corriente de $L_1$ se anula en cada período (**conducción discontinua**) y $V_{out}$ sube a 7,8 V.\n- **Transitorio** muestra el arranque, **Régimen permanente** el rizado.' }, 1]]
      }
    },
    bucksync: {
      t: { en: 'Synchronous buck (a changeover switch)', fr: 'Buck synchrone (un inverseur)', es: 'Buck síncrono (una llave inversora)' },
      d: { en: 'S1 changes over by itself at 20 kHz: on A (V_in) during the first part of each period, the duty cycle D = 50 %, on B (ground) for the rest. It is the pair of complementary switches of a synchronous buck, in one switch: no diode drop, V_out = D·V_in, and the current of L1 can go negative (raise RL to 200 Ω: no discontinuous conduction, unlike the buck with a diode). Hold S1 down to change its duty cycle.', fr: 'S1 bascule tout seul à 20 kHz : sur A (V_e) pendant la première partie de chaque période, le rapport cyclique D = 50 %, sur B (masse) le reste du temps. C’est la paire d’interrupteurs complémentaires d’un buck synchrone, en un seul inverseur : pas de chute de diode, V_s = D·V_e, et le courant de L1 peut devenir négatif (montez RL à 200 Ω : pas de conduction discontinue, contrairement au buck à diode). Maintenez S1 appuyé pour changer son rapport cyclique.', es: 'S1 conmuta sola a 20 kHz: en A (V_i) durante la primera parte de cada período, el ciclo de trabajo D = 50 %, y en B (masa) el resto. Es el par de llaves complementarias de un buck síncrono en una sola llave: sin caída de diodo, V_o = D·V_i, y la corriente de L1 puede hacerse negativa (suba RL a 200 Ω: no hay conducción discontinua, a diferencia del buck con diodo). Mantenga S1 apretada para cambiar su ciclo de trabajo.' },
      s: {
        c: [['vsource', 'Vin', 0, 5, 1, { V: 12 }], ['spdt', 'S1', 8, 3, 2, { drive: 'clk', f: 20000, duty: 50 }, true],
          ['inductor', 'L1', 14, 3, 0, { L: 1e-3 }], ['capacitor', 'C1', 21, 6, 1, { C: 4.7e-5 }], ['resistor', 'RL', 26, 6, 1, { R: 10 }], ['ground', '', 13, 10, 0]],
        w: [[[0, 3], [0, 2], [6, 2]], [[10, 3], [12, 3]], [[16, 3], [26, 3], [26, 4]], [[21, 3], [21, 4]],
          [[0, 7], [0, 10], [26, 10], [26, 8]], [[6, 4], [6, 10]], [[21, 8], [21, 10]]],
        sw: { y: [['L1', 'i'], ['RL', 'v']], t: 1 },
        sim: { tz: 7 },
        tn: [[0, 13, 340, { fr: 'Buck synchrone', en: 'Synchronous buck', es: 'Buck síncrono' }, {
          fr: '$S_1$ relie la bobine à $V_{in}$ pendant $DT$, puis à la masse : le point milieu est un créneau de moyenne $D\\,V_{in}$, que $L_1$ et $C_1$ lissent.\n$$ V_{out} = D\\,V_{in} = 6\\ \\text{V} $$\n$$ \\Delta i_L = \\frac{V_{out}\\,(1 - D)}{L_1 f} = 0{,}15\\ \\text{A} $$\nPas de diode, donc pas de seuil : la relation est exacte, et le courant de $L_1$ (0,6 A en moyenne) peut circuler dans les deux sens.',
          en: '$S_1$ connects the inductor to $V_{in}$ during $DT$, then to ground: the middle point is a square wave of average $D\\,V_{in}$, which $L_1$ and $C_1$ smooth.\n$$ V_{out} = D\\,V_{in} = 6\\ \\text{V} $$\n$$ \\Delta i_L = \\frac{V_{out}\\,(1 - D)}{L_1 f} = 0.15\\ \\text{A} $$\nNo diode, so no diode drop: the relation is exact, and the current of $L_1$ (0.6 A on average) can flow both ways.',
          es: '$S_1$ conecta el inductor a $V_{in}$ durante $DT$ y luego a masa: el punto medio es una onda cuadrada de promedio $D\\,V_{in}$, que $L_1$ y $C_1$ alisan.\n$$ V_{out} = D\\,V_{in} = 6\\ \\text{V} $$\n$$ \\Delta i_L = \\frac{V_{out}\\,(1 - D)}{L_1 f} = 0{,}15\\ \\text{A} $$\nSin diodo no hay caída de diodo: la relación es exacta, y la corriente de $L_1$ (0,6 A en promedio) puede circular en los dos sentidos.' }],
        [17, 13, 260, TRY, {
          fr: '- $R_L = 200\\ \\Omega$ : le courant de $L_1$ va de −45 mA à +105 mA, et $V_{out}$ reste à 6 V.\n- Maintenez $S_1$ appuyé pour changer son rapport cyclique : 25 % donne 3 V.\n- Comparez avec le buck à diode : 5,65 V au lieu de 6 V.',
          en: '- $R_L = 200\\ \\Omega$: the current of $L_1$ goes from −45 mA to +105 mA, and $V_{out}$ stays at 6 V.\n- Hold $S_1$ down to change its duty cycle: 25 % gives 3 V.\n- Compare with the buck with a diode: 5.65 V instead of 6 V.',
          es: '- $R_L = 200\\ \\Omega$: la corriente de $L_1$ va de −45 mA a +105 mA, y $V_{out}$ sigue en 6 V.\n- Mantenga $S_1$ apretada para cambiar su ciclo de trabajo: 25 % da 3 V.\n- Compare con el buck con diodo: 5,65 V en lugar de 6 V.' }, 1]]
      }
    },
    hbridge: {
      t: { en: 'H-bridge (one switch sets the pace)', fr: 'Pont en H (un interrupteur donne le rythme)', es: 'Puente H (un interruptor marca el ritmo)' },
      d: { en: 'Only S1 has a clock (1 kHz, duty cycle 50 %). S4 moves the same as S1, S2 and S3 the opposite way: the load sees +12 V, then −12 V. Change the duty cycle of S1 alone: the average current of L1 follows (zero at 50 %).', fr: 'Seul S1 a une horloge (1 kHz, rapport cyclique 50 %). S4 bouge comme S1, S2 et S3 à l’inverse : la charge voit +12 V, puis −12 V. Changez le rapport cyclique de S1 seul : le courant moyen de L1 suit (nul à 50 %).', es: 'Solo S1 tiene reloj (1 kHz, ciclo de trabajo 50 %). S4 se mueve igual que S1, S2 y S3 al revés: la carga ve +12 V y luego −12 V. Cambie el ciclo de trabajo de S1 solamente: la corriente media de L1 lo sigue (nula al 50 %).' },
      s: {
        c: [['vsource', 'Vdc', 0, 8, 1, { V: 12 }],
          ['switch', 'S1', 8, 4, 1, { drive: 'clk', f: 1000, duty: 50 }], ['switch', 'S3', 8, 12, 1, { drive: 'sync', link: 'S1', rel: 'inv' }],
          ['switch', 'S2', 22, 4, 1, { drive: 'sync', link: 'S1', rel: 'inv' }], ['switch', 'S4', 22, 12, 1, { drive: 'sync', link: 'S1', rel: 'same' }],
          ['resistor', 'R1', 13, 8, 0, { R: 10 }], ['inductor', 'L1', 17, 8, 0, { L: 0.01 }], ['ground', '', 4, 15, 0]],
        w: [[[0, 6], [0, 2], [22, 2]], [[0, 10], [0, 15], [22, 15], [22, 14]], [[8, 14], [8, 15]],
          [[8, 6], [8, 10]], [[22, 6], [22, 10]], [[8, 8], [11, 8]], [[19, 8], [22, 8]]],
        sw: { y: [['L1', 'i'], ['R1', 'v']], t: 1 },
        sim: { ss: 1 },
        tn: [[0, 18, 340, { fr: 'Pont en H', en: 'H-bridge', es: 'Puente H' }, {
          fr: '$S_1$ et $S_4$ fermés, la charge $R_1$, $L_1$ voit +12 V ; $S_2$ et $S_3$ fermés, −12 V. La moyenne dépend du rapport cyclique $D$ de $S_1$ :\n$$ \\langle v \\rangle = (2D - 1)\\,V_{dc} $$\n$$ \\langle i_L \\rangle = \\frac{(2D - 1)\\,V_{dc}}{R_1} $$\nÀ $D = 50\\ \\%$ la moyenne est nulle : le courant oscille entre ±0,29 A, car la période dure autant que $\\tau = L_1/R_1 = 1\\ \\text{ms}$.',
          en: 'With $S_1$ and $S_4$ closed the load $R_1$, $L_1$ sees +12 V; with $S_2$ and $S_3$ closed, −12 V. The average depends on the duty cycle $D$ of $S_1$:\n$$ \\langle v \\rangle = (2D - 1)\\,V_{dc} $$\n$$ \\langle i_L \\rangle = \\frac{(2D - 1)\\,V_{dc}}{R_1} $$\nAt $D = 50\\ \\%$ the average is zero: the current swings between ±0.29 A, as the period is as long as $\\tau = L_1/R_1 = 1\\ \\text{ms}$.',
          es: 'Con $S_1$ y $S_4$ cerrados, la carga $R_1$, $L_1$ ve +12 V; con $S_2$ y $S_3$ cerrados, −12 V. El promedio depende del ciclo de trabajo $D$ de $S_1$:\n$$ \\langle v \\rangle = (2D - 1)\\,V_{dc} $$\n$$ \\langle i_L \\rangle = \\frac{(2D - 1)\\,V_{dc}}{R_1} $$\nCon $D = 50\\ \\%$ el promedio es cero: la corriente oscila entre ±0,29 A, porque el período dura lo mismo que $\\tau = L_1/R_1 = 1\\ \\text{ms}$.' }],
        [17, 18, 260, TRY, {
          fr: '- $D = 75\\ \\%$ : le courant moyen passe à 0,6 A.\n- $D = 25\\ \\%$ : −0,6 A, le courant s\'inverse. C\'est ainsi qu\'on fait tourner un moteur dans les deux sens.\n- Jamais $S_1$ et $S_3$ fermés ensemble : ils mettraient la source en court-circuit.',
          en: '- $D = 75\\ \\%$: the average current becomes 0.6 A.\n- $D = 25\\ \\%$: −0.6 A, the current reverses. That is how a motor is driven both ways.\n- Never $S_1$ and $S_3$ closed together: they would short-circuit the source.',
          es: '- $D = 75\\ \\%$: la corriente media pasa a 0,6 A.\n- $D = 25\\ \\%$: −0,6 A, la corriente se invierte. Así se hace girar un motor en los dos sentidos.\n- Nunca $S_1$ y $S_3$ cerrados a la vez: pondrían la fuente en cortocircuito.' }, 1]]
      }
    },
    spwm: {
      t: { en: 'Sine PWM inverter', fr: 'Onduleur MLI sinus', es: 'Inversor PWM senoidal' },
      d: { en: 'U1 compares a 50 Hz sine (Vs, 0.8 V) with a 1050 Hz triangle (Vt, 1 V): its output, ±15 V, is read by vx1. The four switches are worked by that voltage (S1 and S4 closed when it is high, S2 and S3 when it is low): the load sees ±100 V pulses whose width follows the sine, and the current of L1 is almost a sine of 80/|Z| ≈ 7.6 A peak. Change the amplitude of Vs (the modulation index).', fr: 'U1 compare une sinusoïde à 50 Hz (Vs, 0,8 V) à un triangle à 1050 Hz (Vt, 1 V) : sa sortie, ±15 V, est lue par vx1. Les quatre interrupteurs sont commandés par cette tension (S1 et S4 fermés quand elle est haute, S2 et S3 quand elle est basse) : la charge voit des impulsions de ±100 V dont la largeur suit la sinusoïde, et le courant de L1 est presque une sinusoïde de 80/|Z| ≈ 7,6 A crête. Changez l’amplitude de Vs (l’indice de modulation).', es: 'U1 compara una senoide de 50 Hz (Vs, 0,8 V) con una triangular de 1050 Hz (Vt, 1 V): su salida, ±15 V, la lee vx1. Las cuatro llaves se manejan con esa tensión (S1 y S4 cerradas cuando es alta, S2 y S3 cuando es baja): la carga ve pulsos de ±100 V cuyo ancho sigue a la senoide, y la corriente de L1 es casi una senoide de 80/|Z| ≈ 7,6 A pico. Cambie la amplitud de Vs (el índice de modulación).' },
      s: {
        c: [['vsource', 'Vdc', 4, 8, 1, { V: 100 }],
          ['switch', 'S1', 12, 4, 1, { drive: 'volt', ctrl: 'vx1', when: 'hi' }], ['switch', 'S3', 12, 12, 1, { drive: 'volt', ctrl: 'vx1', when: 'lo' }],
          ['switch', 'S2', 26, 4, 1, { drive: 'volt', ctrl: 'vx1', when: 'lo' }], ['switch', 'S4', 26, 12, 1, { drive: 'volt', ctrl: 'vx1', when: 'hi' }],
          ['resistor', 'R1', 17, 8, 0, { R: 10 }], ['inductor', 'L1', 21, 8, 0, { L: 0.01 }], ['ground', '', 8, 15, 0],
          ['vsource', 'Vt', 4, 23, 1, { V: 0, wave: 'tri', amp: 1, f: 1050 }], ['vsource', 'Vs', 10, 25, 1, { V: 0, wave: 'sine', amp: 0.8, f: 50 }],
          ['opamp', 'U1', 17, 20, 0], ['vsense', 'vx1', 23, 23, 1], ['ground', '', 7, 29, 0]],
        w: [[[4, 6], [4, 2], [26, 2]], [[4, 10], [4, 15], [26, 15], [26, 14]], [[12, 14], [12, 15]],
          [[12, 6], [12, 10]], [[26, 6], [26, 10]], [[12, 8], [15, 8]], [[23, 8], [26, 8]],
          [[4, 21], [4, 19], [14, 19]], [[10, 23], [10, 21], [14, 21]], [[4, 25], [4, 29], [10, 29], [10, 27]], [[20, 20], [23, 20], [23, 22]], [[23, 24], [23, 29], [10, 29]]],
        sw: { y: [['L1', 'i'], ['R1', 'v']], t: 1 },
        sim: { ss: 1 },
        tn: [[4, 32, 340, { fr: 'MLI sinus', en: 'Sine PWM', es: 'PWM senoidal' }, {
          fr: '$U_1$ compare la sinusoïde $V_s$ (0,8 V) au triangle $V_t$ (1 V) et commande le pont : la charge reçoit des impulsions de ±100 V dont la largeur suit la sinusoïde. Leur fondamental, à 50 Hz, a pour amplitude\n$$ \\hat V_1 = m\\,V_{dc} = 80\\ \\text{V} $$\navec $m = 0{,}8$, le rapport des deux amplitudes. $L_1$ filtre les harmoniques, autour de 1050 Hz :\n$$ \\hat I_1 = \\frac{\\hat V_1}{\\sqrt{R_1^2 + (\\omega L_1)^2}} \\approx 7{,}6\\ \\text{A} $$',
          en: '$U_1$ compares the sine $V_s$ (0.8 V) with the triangle $V_t$ (1 V) and drives the bridge: the load gets ±100 V pulses whose width follows the sine. Their fundamental, at 50 Hz, has an amplitude\n$$ \\hat V_1 = m\\,V_{dc} = 80\\ \\text{V} $$\nwith $m = 0.8$, the ratio of the two amplitudes. $L_1$ filters the harmonics, around 1050 Hz:\n$$ \\hat I_1 = \\frac{\\hat V_1}{\\sqrt{R_1^2 + (\\omega L_1)^2}} \\approx 7.6\\ \\text{A} $$',
          es: '$U_1$ compara la senoide $V_s$ (0,8 V) con la triangular $V_t$ (1 V) y maneja el puente: la carga recibe pulsos de ±100 V cuyo ancho sigue a la senoide. Su fundamental, de 50 Hz, tiene una amplitud\n$$ \\hat V_1 = m\\,V_{dc} = 80\\ \\text{V} $$\ncon $m = 0{,}8$, la relación de las dos amplitudes. $L_1$ filtra los armónicos, alrededor de 1050 Hz:\n$$ \\hat I_1 = \\frac{\\hat V_1}{\\sqrt{R_1^2 + (\\omega L_1)^2}} \\approx 7{,}6\\ \\text{A} $$' }],
        [20.5, 32, 260, TRY, {
          fr: '- Changez l\'amplitude de $V_s$ : le courant suit l\'indice de modulation $m$.\n- Montez la fréquence de $V_t$ : l\'ondulation du courant diminue.\n- Le courant est en retard d\'environ 17° sur le fondamental de la tension : $\\tan\\varphi = \\omega L_1/R_1$.',
          en: '- Change the amplitude of $V_s$: the current follows the modulation index $m$.\n- Raise the frequency of $V_t$: the ripple of the current gets smaller.\n- The current lags the fundamental of the voltage by about 17°: $\\tan\\varphi = \\omega L_1/R_1$.',
          es: '- Cambie la amplitud de $V_s$: la corriente sigue al índice de modulación $m$.\n- Suba la frecuencia de $V_t$: el rizado de la corriente disminuye.\n- La corriente atrasa unos 17° respecto de la fundamental de la tensión: $\\tan\\varphi = \\omega L_1/R_1$.' }, 1]]
      }
    },
    buck: {
      t: { en: 'Buck converter', fr: 'Hacheur série (buck)', es: 'Fuente buck (reductor)' },
      d: { en: 'M1 switches at 20 kHz (gate drive VG, duty cycle D = 50 %); L1 and C1 smooth the pulses: V_out ≈ D·V_in. Transient shows the start-up, Steady state the ripple of the inductor current. Change the duty cycle of VG, or raise RL to 200 Ω: the current of L1 reaches zero (discontinuous conduction).', fr: 'M1 commute à 20 kHz (commande de grille VG, rapport cyclique D = 50 %) ; L1 et C1 lissent les impulsions : V_s ≈ D·V_e. Le transitoire montre le démarrage, le régime permanent l’ondulation du courant de la bobine. Changez le rapport cyclique de VG, ou montez RL à 200 Ω : le courant de L1 s’annule (conduction discontinue).', es: 'M1 conmuta a 20 kHz (excitación de compuerta VG, ciclo de trabajo D = 50 %); L1 y C1 alisan los pulsos: V_o ≈ D·V_i. El transitorio muestra el arranque, el régimen permanente el rizado de la corriente del inductor. Cambie el ciclo de trabajo de VG, o suba RL a 200 Ω: la corriente de L1 llega a cero (conducción discontinua).' },
      s: {
        c: [['vsource', 'Vin', 0, 5, 1, { V: 12 }], ['mosfet', 'M1', 6, 3, 3, { Ron: 0.1 }], ['vsource', 'VG', 8, 7, 0, { V: 10, wave: 'square', lo: 0, duty: 50, f: 20000 }],
          ['diode', 'D1', 13, 6, 3], ['inductor', 'L1', 17, 2, 0, { L: 1e-3 }], ['capacitor', 'C1', 21, 6, 1, { C: 4.7e-5 }], ['resistor', 'RL', 25, 6, 1, { R: 10 }], ['ground', '', 17, 12, 0]],
        w: [[[0, 3], [0, 2], [4, 2]], [[8, 2], [15, 2]], [[6, 5], [6, 7]], [[10, 7], [10, 2]], [[13, 2], [13, 4]], [[19, 2], [25, 2], [25, 4]], [[21, 2], [21, 4]],
          [[0, 7], [0, 12], [25, 12], [25, 8]], [[13, 8], [13, 12]], [[21, 8], [21, 12]]],
        sw: { y: [['L1', 'i'], ['RL', 'v']], t: 1 },
        sim: { tz: 7 },
        tn: [[0, 15, 340, { fr: 'Buck à MOSFET', en: 'Buck with a MOSFET', es: 'Buck con MOSFET' }, {
          fr: 'Le même hacheur avec un vrai interrupteur : $M_1$, commandé par $V_G$ (carré de 0 à 10 V, 20 kHz, $D = 50\\ \\%$).\n$$ V_{out} \\approx D\\,V_{in} = 6\\ \\text{V} $$\nLes pertes ramènent la sortie à 5,62 V : le seuil de $D_1$ quand $M_1$ est bloqué, et $R_{on} = 0{,}1\\ \\Omega$ quand il conduit.\n$$ \\Delta i_L \\approx \\frac{(V_{in} - V_{out})\\,D}{L_1 f} \\approx 0{,}16\\ \\text{A} $$',
          en: 'The same converter with a real switch: $M_1$, driven by $V_G$ (square wave from 0 to 10 V, 20 kHz, $D = 50\\ \\%$).\n$$ V_{out} \\approx D\\,V_{in} = 6\\ \\text{V} $$\nThe losses bring the output down to 5.62 V: the drop of $D_1$ while $M_1$ is off, and $R_{on} = 0.1\\ \\Omega$ while it conducts.\n$$ \\Delta i_L \\approx \\frac{(V_{in} - V_{out})\\,D}{L_1 f} \\approx 0.16\\ \\text{A} $$',
          es: 'El mismo convertidor con una llave real: $M_1$, manejado por $V_G$ (cuadrada de 0 a 10 V, 20 kHz, $D = 50\\ \\%$).\n$$ V_{out} \\approx D\\,V_{in} = 6\\ \\text{V} $$\nLas pérdidas bajan la salida a 5,62 V: la caída de $D_1$ cuando $M_1$ está cortado, y $R_{on} = 0{,}1\\ \\Omega$ cuando conduce.\n$$ \\Delta i_L \\approx \\frac{(V_{in} - V_{out})\\,D}{L_1 f} \\approx 0{,}16\\ \\text{A} $$' }],
        [17, 15, 260, TRY, {
          fr: '- Changez le rapport cyclique de $V_G$ : $V_{out}$ suit.\n- $R_L = 200\\ \\Omega$ : le courant de $L_1$ s\'annule (conduction discontinue) et $V_{out}$ monte à 7,8 V.\n- Comparez **Transitoire** (le démarrage) et **Régime permanent** (l\'ondulation).',
          en: '- Change the duty cycle of $V_G$: $V_{out}$ follows.\n- $R_L = 200\\ \\Omega$: the current of $L_1$ reaches zero (discontinuous conduction) and $V_{out}$ rises to 7.8 V.\n- Compare **Transient** (the start-up) and **Steady state** (the ripple).',
          es: '- Cambie el ciclo de trabajo de $V_G$: $V_{out}$ lo sigue.\n- $R_L = 200\\ \\Omega$: la corriente de $L_1$ llega a cero (conducción discontinua) y $V_{out}$ sube a 7,8 V.\n- Compare **Transitorio** (el arranque) y **Régimen permanente** (el rizado).' }, 1]]
      }
    }
  };

  /* ---------- digital sheets ---------- */
  Object.assign(L, {
    dfulladd: {
      t: { en: 'Digital · Full adder from gates', fr: 'Numérique · Additionneur complet en portes', es: 'Digital · Sumador completo con compuertas' },
      d: { en: 'Click the inputs A, B, Cin; the Results tab gives the truth table.', fr: 'Cliquez sur les entrées A, B, Cin ; l’onglet Résultats donne la table de vérité.', es: 'Clic en las entradas A, B, Cin; la pestaña Resultados da la tabla de verdad.' },
      s: {
        kind: 'digital',
        c: [['din', 'A', 2, 2, 0], ['din', 'B', 2, 6, 0], ['din', 'Cin', 2, 12, 0], ['dxor', 'G1', 10, 4, 0], ['dxor', 'G2', 18, 5, 0], ['dand', 'G3', 10, 10, 0], ['dand', 'G4', 18, 13, 0], ['dor', 'G5', 26, 12, 0],
          ['dout', 'S', 26, 5, 0], ['dout', 'Cout', 32, 12, 0]],
        w: [[[4, 2], [6, 2], [6, 3], [8, 3]], [[4, 6], [7, 6], [7, 5], [8, 5]], [[12, 4], [16, 4]], [[4, 12], [14, 12], [14, 6], [16, 6]], [[20, 5], [24, 5]],
          [[6, 3], [6, 9], [8, 9]], [[7, 6], [7, 11], [8, 11]], [[14, 12], [16, 12]], [[13, 4], [13, 14], [16, 14]], [[12, 10], [22, 10], [22, 11], [24, 11]], [[20, 13], [24, 13]], [[28, 12], [30, 12]]],
        tn: [[0, 17, 320, { fr: 'Additionneur complet', en: 'Full adder', es: 'Sumador completo' }, {
          fr: 'Il additionne trois bits : $A$, $B$ et la retenue d\'entrée $C_{in}$. Le résultat tient sur deux bits, la somme $S$ et la retenue $C_{out}$ :\n$$ S = A \\oplus B \\oplus C_{in} $$\n$$ C_{out} = A \\cdot B + C_{in} \\cdot (A \\oplus B) $$\n$S$ vaut 1 quand le nombre d\'entrées à 1 est impair ; $C_{out}$, quand deux entrées au moins sont à 1.',
          en: 'It adds three bits: $A$, $B$ and the carry in $C_{in}$. The result takes two bits, the sum $S$ and the carry out $C_{out}$:\n$$ S = A \\oplus B \\oplus C_{in} $$\n$$ C_{out} = A \\cdot B + C_{in} \\cdot (A \\oplus B) $$\n$S$ is 1 when an odd number of inputs are 1; $C_{out}$, when at least two inputs are 1.',
          es: 'Suma tres bits: $A$, $B$ y el acarreo de entrada $C_{in}$. El resultado ocupa dos bits, la suma $S$ y el acarreo $C_{out}$:\n$$ S = A \\oplus B \\oplus C_{in} $$\n$$ C_{out} = A \\cdot B + C_{in} \\cdot (A \\oplus B) $$\n$S$ vale 1 cuando el número de entradas en 1 es impar; $C_{out}$, cuando al menos dos entradas están en 1.' }],
        [16, 17, 260, TRY, {
          fr: '- Cliquez sur les entrées : avec les trois à 1, $S = 1$ et $C_{out} = 1$, soit 3 en binaire.\n- L\'onglet **Résultats** donne la table de vérité.\n- En reliant $C_{out}$ au $C_{in}$ de l\'étage suivant, on additionne des nombres de plusieurs bits.',
          en: '- Click the inputs: with all three at 1, $S = 1$ and $C_{out} = 1$, that is 3 in binary.\n- The **Results** tab gives the truth table.\n- Wire $C_{out}$ to the $C_{in}$ of the next stage to add numbers of several bits.',
          es: '- Haga clic en las entradas: con las tres en 1, $S = 1$ y $C_{out} = 1$, o sea 3 en binario.\n- La pestaña **Resultados** da la tabla de verdad.\n- Uniendo $C_{out}$ con el $C_{in}$ de la etapa siguiente se suman números de varios bits.' }, 1]]
      }
    },
    dmajority: {
      t: { en: 'Digital · Majority vote of three', fr: 'Numérique · Vote à la majorité de trois', es: 'Digital · Voto por mayoría de tres' },
      d: { en: 'Y = 1 when at least two of A, B, C are 1: Y = A·B + A·C + B·C. Click the inputs; the Results tab gives the truth table. Where is it used? Three sensors, one of which may fail.', fr: 'Y = 1 quand au moins deux de A, B, C sont à 1 : Y = A·B + A·C + B·C. Cliquez sur les entrées ; l’onglet Résultats donne la table de vérité. À quoi ça sert ? Trois capteurs, dont un peut tomber en panne.', es: 'Y = 1 cuando al menos dos de A, B, C están en 1: Y = A·B + A·C + B·C. Clic en las entradas; la pestaña Resultados da la tabla de verdad. ¿Para qué sirve? Tres sensores, uno de los cuales puede fallar.' },
      s: {
        kind: 'digital',
        c: [['din', 'A', 2, 2, 0], ['din', 'B', 2, 6, 0], ['din', 'C', 2, 10, 0], ['dand', 'G1', 16, 14, 0], ['dand', 'G2', 16, 18, 0], ['dand', 'G3', 16, 22, 0],
          ['dor', 'G4', 22, 18, 0, { n: 3 }], ['dout', 'Y', 28, 18, 0]],
        w: [[[4, 2], [6, 2], [6, 17], [14, 17]], [[4, 6], [8, 6], [8, 21], [14, 21]], [[4, 10], [10, 10], [10, 23], [14, 23]],
          [[6, 13], [14, 13]], [[8, 15], [14, 15]], [[10, 19], [14, 19]],
          [[18, 14], [19, 14], [19, 17], [20, 17]], [[18, 18], [20, 18]], [[18, 22], [19, 22], [19, 19], [20, 19]], [[24, 18], [26, 18]]],
        tn: [[0, 26, 320, { fr: 'Vote à la majorité', en: 'Majority vote', es: 'Voto por mayoría' }, {
          fr: 'Chaque porte ET repère une paire d\'entrées à 1 ; la porte OU réunit les trois cas :\n$$ Y = A \\cdot B + A \\cdot C + B \\cdot C $$\n$Y$ suit l\'avis de la **majorité**. Avec trois capteurs qui mesurent la même chose, si l\'un tombe en panne, les deux autres l\'emportent et la sortie reste juste.',
          en: 'Each AND gate spots a pair of inputs at 1; the OR gate gathers the three cases:\n$$ Y = A \\cdot B + A \\cdot C + B \\cdot C $$\n$Y$ follows the **majority**. With three sensors that measure the same thing, if one fails the other two win and the output stays right.',
          es: 'Cada compuerta AND detecta un par de entradas en 1; la compuerta OR reúne los tres casos:\n$$ Y = A \\cdot B + A \\cdot C + B \\cdot C $$\n$Y$ sigue a la **mayoría**. Con tres sensores que miden lo mismo, si uno falla los otros dos ganan y la salida sigue siendo correcta.' }],
        [16, 26, 260, TRY, {
          fr: '- Cliquez sur les entrées : il faut au moins deux 1 pour que $Y$ passe à 1.\n- L\'onglet **Résultats** donne la table de vérité : 4 lignes sur 8 donnent 1.\n- C\'est aussi la retenue d\'un additionneur complet.',
          en: '- Click the inputs: at least two 1s are needed for $Y$ to become 1.\n- The **Results** tab gives the truth table: 4 rows out of 8 give 1.\n- It is also the carry of a full adder.',
          es: '- Haga clic en las entradas: hacen falta al menos dos 1 para que $Y$ pase a 1.\n- La pestaña **Resultados** da la tabla de verdad: 4 filas de 8 dan 1.\n- Es también el acarreo de un sumador completo.' }, 1]]
      }
    },
    dmux2: {
      t: { en: 'Digital · 2:1 multiplexer from gates', fr: 'Numérique · Multiplexeur 2:1 en portes', es: 'Digital · Multiplexor 2:1 con compuertas' },
      d: { en: 'S chooses which input goes to Y: Y = A when S = 0, Y = B when S = 1, that is Y = S̄·A + S·B. Compare it with the MUX block of the palette, which does the same on buses.', fr: 'S choisit l’entrée qui passe vers Y : Y = A quand S = 0, Y = B quand S = 1, soit Y = S̄·A + S·B. Comparez avec le bloc MUX de la palette, qui fait la même chose sur des bus.', es: 'S elige qué entrada pasa a Y: Y = A cuando S = 0, Y = B cuando S = 1, es decir Y = S̄·A + S·B. Compárelo con el bloque MUX de la paleta, que hace lo mismo con buses.' },
      s: {
        kind: 'digital',
        c: [['din', 'A', 2, 2, 0], ['din', 'B', 2, 8, 0], ['din', 'S', 2, 14, 0], ['dnot', 'G1', 8, 5, 0], ['dand', 'G2', 14, 3, 0], ['dand', 'G3', 14, 11, 0],
          ['dor', 'G4', 20, 7, 0], ['dout', 'Y', 26, 7, 0]],
        w: [[[4, 2], [12, 2]], [[4, 14], [5, 14], [5, 5], [6, 5]], [[10, 5], [11, 5], [11, 4], [12, 4]], [[4, 8], [9, 8], [9, 10], [12, 10]], [[5, 12], [12, 12]],
          [[16, 3], [17, 3], [17, 6], [18, 6]], [[16, 11], [17, 11], [17, 8], [18, 8]], [[22, 7], [24, 7]]],
        tn: [[0, 17, 320, { fr: 'Multiplexeur 2:1', en: '2:1 multiplexer', es: 'Multiplexor 2:1' }, {
          fr: '$S$ choisit laquelle des deux entrées passe vers $Y$. Chaque porte ET laisse passer son entrée ou la bloque : celle de $A$ est ouverte quand $S = 0$, celle de $B$ quand $S = 1$.\n$$ Y = \\overline{S} \\cdot A + S \\cdot B $$\nLa porte OU réunit les deux voies ; une seule est active à la fois.',
          en: '$S$ chooses which of the two inputs goes to $Y$. Each AND gate lets its input through or blocks it: the one of $A$ is open when $S = 0$, the one of $B$ when $S = 1$.\n$$ Y = \\overline{S} \\cdot A + S \\cdot B $$\nThe OR gate joins the two paths; only one is active at a time.',
          es: '$S$ elige cuál de las dos entradas pasa a $Y$. Cada compuerta AND deja pasar su entrada o la bloquea: la de $A$ está abierta cuando $S = 0$, la de $B$ cuando $S = 1$.\n$$ Y = \\overline{S} \\cdot A + S \\cdot B $$\nLa compuerta OR reúne los dos caminos; solo uno está activo a la vez.' }],
        [16, 17, 260, TRY, {
          fr: '- Mettez $A = 1$, $B = 0$ et basculez $S$ : $Y$ recopie $A$, puis $B$.\n- L\'onglet **Résultats** donne la table de vérité.\n- Le bloc MUX de la palette fait la même chose sur des bus.',
          en: '- Set $A = 1$, $B = 0$ and toggle $S$: $Y$ copies $A$, then $B$.\n- The **Results** tab gives the truth table.\n- The MUX block of the palette does the same on buses.',
          es: '- Ponga $A = 1$, $B = 0$ y cambie $S$: $Y$ copia $A$, luego $B$.\n- La pestaña **Resultados** da la tabla de verdad.\n- El bloque MUX de la paleta hace lo mismo con buses.' }, 1]]
      }
    },
    dsub: {
      t: { en: 'Digital · Subtraction A − B in two’s complement', fr: 'Numérique · Soustraction A − B en complément à deux', es: 'Digital · Resta A − B en complemento a dos' },
      d: { en: 'A − B = A + (−B): the NEG block gives the two’s complement of B, the adder does the rest. The values are shown as signed numbers (the radix button: hex, unsigned, signed, binary). Try 3 − 5 = −2, or 7 − (−8): 4 bits only reach +7, the result overflows.', fr: 'A − B = A + (−B) : le bloc NEG donne le complément à deux de B, l’additionneur fait le reste. Les valeurs sont affichées en nombres signés (le bouton de base : hex, non signé, signé, binaire). Essayez 3 − 5 = −2, ou 7 − (−8) : 4 bits ne vont que jusqu’à +7, le résultat déborde.', es: 'A − B = A + (−B): el bloque NEG da el complemento a dos de B y el sumador hace el resto. Los valores se muestran con signo (el botón de base: hex, sin signo, con signo, binario). Pruebe 3 − 5 = −2, o 7 − (−8): con 4 bits solo se llega a +7, el resultado desborda.' },
      s: {
        kind: 'digital', radix: 'sdec',
        c: [['din', 'A', 4, 2, 0, { bits: 4, val: 3 }], ['din', 'B', 4, 8, 0, { bits: 4, val: 5 }], ['dneg', 'NEG1', 11, 8, 0], ['dadd', 'ADD1', 20, 6, 0], ['dout', 'S', 28, 5, 0, { bits: 4 }]],
        w: [[[6, 2], [15, 2], [15, 5], [17, 5]], [[6, 8], [8, 8]], [[14, 8], [15, 8], [15, 7], [17, 7]], [[23, 5], [26, 5]]],
        tn: [[2, 11, 320, { fr: 'Soustraire en complément à deux', en: 'Subtracting in two\'s complement', es: 'Restar en complemento a dos' }, {
          fr: 'Pour soustraire, on additionne l\'opposé : $A - B = A + (-B)$. En **complément à deux**, l\'opposé s\'obtient en inversant les bits puis en ajoutant 1 :\n$$ -B = \\overline{B} + 1 $$\nSur 4 bits, $-5$ s\'écrit 1011. Alors $3 - 5$ devient $0011 + 1011 = 1110$, c\'est-à-dire $-2$.',
          en: 'To subtract, add the opposite: $A - B = A + (-B)$. In **two\'s complement** the opposite is found by inverting the bits and then adding 1:\n$$ -B = \\overline{B} + 1 $$\nOn 4 bits, $-5$ is written 1011. Then $3 - 5$ becomes $0011 + 1011 = 1110$, that is $-2$.',
          es: 'Para restar se suma el opuesto: $A - B = A + (-B)$. En **complemento a dos**, el opuesto se obtiene invirtiendo los bits y sumando 1:\n$$ -B = \\overline{B} + 1 $$\nCon 4 bits, $-5$ se escribe 1011. Entonces $3 - 5$ pasa a ser $0011 + 1011 = 1110$, es decir $-2$.' }],
        [18, 11, 260, TRY, {
          fr: '- Le bouton de base (hex, déc, ±déc, bin) change l\'affichage : en binaire, on voit les bits.\n- $7 - (-8)$ : le vrai résultat, 15, ne tient pas sur 4 bits signés (de −8 à +7). La sortie affiche −1 : c\'est un **débordement**.',
          en: '- The radix button (hex, dec, ±dec, bin) changes the display: in binary you see the bits.\n- $7 - (-8)$: the true result, 15, does not fit in 4 signed bits (−8 to +7). The output shows −1: that is an **overflow**.',
          es: '- El botón de base (hex, dec, ±dec, bin) cambia la presentación: en binario se ven los bits.\n- $7 - (-8)$: el resultado verdadero, 15, no cabe en 4 bits con signo (de −8 a +7). La salida muestra −1: es un **desbordamiento**.' }, 1]]
      }
    },
    ddivider: {
      t: { en: 'Digital · Frequency divider with flip-flops', fr: 'Numérique · Diviseur de fréquence à bascules', es: 'Digital · Divisor de frecuencia con flip-flops' },
      d: { en: 'Each D flip-flop takes its own inverted output at every rising edge of its clock: it toggles, at half the frequency. Three in a row divide by 2, 4 and 8. Watch the timing diagram: Play, or one clock edge per click.', fr: 'Chaque bascule D prend sa propre sortie inversée à chaque front montant de son horloge : elle bascule, à la moitié de la fréquence. Trois à la suite divisent par 2, 4 et 8. Regardez le chronogramme : Lecture, ou un front d’horloge par clic.', es: 'Cada flip-flop D toma su propia salida invertida en cada flanco ascendente de su reloj: cambia de estado, a la mitad de la frecuencia. Tres seguidos dividen por 2, 4 y 8. Mire el cronograma: Play, o un flanco de reloj por clic.' },
      s: {
        kind: 'digital', chrono: 1,
        c: [['dclk', 'CLK', 2, 5, 0], ['dff', 'FF1', 10, 4, 0], ['dnot', 'G1', 10, -1, 2], ['dff', 'FF2', 22, 4, 0], ['dnot', 'G2', 22, -1, 2], ['dff', 'FF3', 34, 4, 0], ['dnot', 'G3', 34, -1, 2],
          ['dout', 'f/2', 18, 9, 0], ['dout', 'f/4', 30, 9, 0], ['dout', 'f/8', 42, 9, 0]],
        w: [[[4, 5], [7, 5]],
          [[13, 3], [14, 3], [14, -1], [12, -1]], [[8, -1], [6, -1], [6, 3], [7, 3]], [[14, 3], [16, 3], [16, 5], [19, 5]], [[16, 5], [16, 9]],
          [[25, 3], [26, 3], [26, -1], [24, -1]], [[20, -1], [18, -1], [18, 3], [19, 3]], [[26, 3], [28, 3], [28, 5], [31, 5]], [[28, 5], [28, 9]],
          [[37, 3], [38, 3], [38, -1], [36, -1]], [[32, -1], [30, -1], [30, 3], [31, 3]], [[38, 3], [40, 3], [40, 9]]],
        tn: [[0, 12, 320, { fr: 'Diviseur de fréquence', en: 'Frequency divider', es: 'Divisor de frecuencia' }, {
          fr: 'Chaque bascule D reçoit sur $D$ sa propre sortie inversée : à chaque front montant de son horloge, elle **change d\'état**. Il faut deux fronts pour un cycle complet de sa sortie :\n$$ f_Q = \\frac{f_{CLK}}{2} $$\nLa sortie de chaque bascule sert d\'horloge à la suivante, d\'où $f/2$, $f/4$ et $f/8$. Lues comme un nombre de 3 bits, les sorties comptent à rebours, de 7 à 0.',
          en: 'Each D flip-flop gets its own inverted output on $D$: at every rising edge of its clock it **toggles**. Two edges are needed for a full cycle of its output:\n$$ f_Q = \\frac{f_{CLK}}{2} $$\nThe output of each flip-flop is the clock of the next, hence $f/2$, $f/4$ and $f/8$. Read as a 3-bit number, the outputs count down, from 7 to 0.',
          es: 'Cada flip-flop D recibe en $D$ su propia salida invertida: en cada flanco ascendente de su reloj **cambia de estado**. Hacen falta dos flancos para un ciclo completo de su salida:\n$$ f_Q = \\frac{f_{CLK}}{2} $$\nLa salida de cada flip-flop es el reloj del siguiente, de ahí $f/2$, $f/4$ y $f/8$. Leídas como un número de 3 bits, las salidas cuentan hacia atrás, de 7 a 0.' }],
        [16, 12, 260, TRY, {
          fr: '- Lancez la lecture (▶), ou avancez d\'un front d\'horloge par clic, et suivez le chronogramme.\n- Comptez : il faut 8 fronts de CLK pour un cycle de $f/8$.\n- Une quatrième bascule donnerait $f/16$.',
          en: '- Press play (▶), or go one clock edge per click, and watch the timing diagram.\n- Count: 8 edges of CLK are needed for one cycle of $f/8$.\n- A fourth flip-flop would give $f/16$.',
          es: '- Pulse ▶, o avance un flanco de reloj por clic, y siga el cronograma.\n- Cuente: hacen falta 8 flancos de CLK para un ciclo de $f/8$.\n- Un cuarto flip-flop daría $f/16$.' }, 1]]
      }
    },
    dshift: {
      t: { en: 'Digital · Shift register (four flip-flops)', fr: 'Numérique · Registre à décalage (quatre bascules)', es: 'Digital · Registro de desplazamiento (cuatro flip-flops)' },
      d: { en: 'At each rising edge of CLK every flip-flop takes the bit of the one before it: what is set on DIN walks along Q1 → Q4, one place per edge. Set DIN to 1 for one edge, back to 0, and watch the bit travel in the timing diagram.', fr: 'À chaque front montant de CLK, chaque bascule prend le bit de la précédente : ce qui est mis sur DIN avance de Q1 à Q4, d’une place par front. Mettez DIN à 1 pendant un front, remettez-le à 0, et suivez le bit dans le chronogramme.', es: 'En cada flanco ascendente de CLK cada flip-flop toma el bit del anterior: lo que se pone en DIN avanza de Q1 a Q4, un lugar por flanco. Ponga DIN en 1 durante un flanco, vuelva a 0, y siga el bit en el cronograma.' },
      s: {
        kind: 'digital', chrono: 1,
        c: [['din', 'DIN', 2, 3, 0], ['dclk', 'CLK', 2, 7, 0], ['dff', 'FF1', 10, 4, 0], ['dff', 'FF2', 20, 4, 0], ['dff', 'FF3', 30, 4, 0], ['dff', 'FF4', 40, 4, 0],
          ['dout', 'Q1', 17, 10, 0], ['dout', 'Q2', 27, 10, 0], ['dout', 'Q3', 37, 10, 0], ['dout', 'Q4', 47, 10, 0]],
        w: [[[4, 3], [7, 3]], [[13, 3], [17, 3]], [[23, 3], [27, 3]], [[33, 3], [37, 3]], [[43, 3], [45, 3], [45, 10]],
          [[4, 7], [36, 7], [36, 5], [37, 5]], [[6, 7], [6, 5], [7, 5]], [[16, 7], [16, 5], [17, 5]], [[26, 7], [26, 5], [27, 5]],
          [[15, 3], [15, 10]], [[25, 3], [25, 10]], [[35, 3], [35, 10]]],
        tn: [[0, 13, 320, { fr: 'Registre à décalage', en: 'Shift register', es: 'Registro de desplazamiento' }, {
          fr: 'Les quatre bascules ont la **même horloge**. À chaque front montant, chacune recopie la sortie de la précédente :\n$$ Q_1 \\leftarrow D_{IN}, \\qquad Q_{k+1} \\leftarrow Q_k $$\nUn bit mis sur DIN avance d\'une place par front et arrive en $Q_4$ au quatrième. Le registre convertit une suite de bits en un mot de 4 bits, ou retarde un signal de 4 périodes.',
          en: 'The four flip-flops share the **same clock**. At each rising edge each one copies the output of the one before it:\n$$ Q_1 \\leftarrow D_{IN}, \\qquad Q_{k+1} \\leftarrow Q_k $$\nA bit set on DIN moves one place per edge and reaches $Q_4$ at the fourth. The register turns a stream of bits into a 4-bit word, or delays a signal by 4 periods.',
          es: 'Los cuatro flip-flops tienen el **mismo reloj**. En cada flanco ascendente cada uno copia la salida del anterior:\n$$ Q_1 \\leftarrow D_{IN}, \\qquad Q_{k+1} \\leftarrow Q_k $$\nUn bit puesto en DIN avanza un lugar por flanco y llega a $Q_4$ en el cuarto. El registro convierte una serie de bits en una palabra de 4 bits, o retrasa una señal 4 períodos.' }],
        [16, 13, 260, TRY, {
          fr: '- Mettez DIN à 1 pendant un front, puis à 0 : un seul 1 traverse $Q_1$ à $Q_4$.\n- Laissez DIN à 1 : le registre se remplit, 1000, 1100, 1110, 1111.\n- Suivez le bit dans le chronogramme.',
          en: '- Set DIN to 1 for one edge, then to 0: a single 1 travels from $Q_1$ to $Q_4$.\n- Leave DIN at 1: the register fills up, 1000, 1100, 1110, 1111.\n- Follow the bit in the timing diagram.',
          es: '- Ponga DIN en 1 durante un flanco y luego en 0: un solo 1 recorre de $Q_1$ a $Q_4$.\n- Deje DIN en 1: el registro se llena, 1000, 1100, 1110, 1111.\n- Siga el bit en el cronograma.' }, 1]]
      }
    },
    dsrlatch: {
      t: { en: 'Digital · SR latch from two NOR gates', fr: 'Numérique · Verrou SR à deux portes NOR', es: 'Digital · Latch SR con dos compuertas NOR' },
      d: { en: 'S = 1 sets Q, R = 1 resets it; with both at 0 the latch remembers.', fr: 'S = 1 met Q à 1, R = 1 le remet à 0 ; avec les deux à 0, le verrou mémorise.', es: 'S = 1 pone Q en 1, R = 1 lo vuelve a 0; con las dos en 0, el latch recuerda.' },
      s: {
        kind: 'digital',
        c: [['din', 'R', 2, 3, 0], ['din', 'S', 2, 13, 0], ['dnor', 'G1', 12, 4, 0], ['dnor', 'G2', 12, 12, 0], ['dout', 'Q', 22, 4, 0], ['dout', 'Qn', 22, 12, 0]],
        w: [[[4, 3], [10, 3]], [[4, 13], [10, 13]], [[14, 4], [20, 4]], [[14, 12], [20, 12]], [[16, 4], [16, 7], [8, 7], [8, 11], [10, 11]], [[16, 12], [16, 9], [9, 9], [9, 5], [10, 5]]],
        tn: [[0, 16, 320, { fr: 'Verrou SR', en: 'SR latch', es: 'Latch SR' }, {
          fr: 'Deux portes NOR, la sortie de chacune ramenée sur une entrée de l\'autre : le circuit a **deux états stables** et garde le dernier ordre reçu.\n- $S = 1$ : mise à 1, $Q = 1$\n- $R = 1$ : remise à 0, $Q = 0$\n- $S = R = 0$ : mémoire, $Q$ garde sa valeur\n$S = R = 1$ est à éviter : les deux sorties passent à 0 et ne sont plus complémentaires.',
          en: 'Two NOR gates, the output of each fed back to an input of the other: the circuit has **two stable states** and keeps the last order it was given.\n- $S = 1$: set, $Q = 1$\n- $R = 1$: reset, $Q = 0$\n- $S = R = 0$: memory, $Q$ keeps its value\n$S = R = 1$ is to be avoided: both outputs go to 0 and are no longer complementary.',
          es: 'Dos compuertas NOR, la salida de cada una llevada a una entrada de la otra: el circuito tiene **dos estados estables** y conserva la última orden recibida.\n- $S = 1$: puesta en 1, $Q = 1$\n- $R = 1$: puesta en 0, $Q = 0$\n- $S = R = 0$: memoria, $Q$ conserva su valor\n$S = R = 1$ debe evitarse: las dos salidas pasan a 0 y dejan de ser complementarias.' }],
        [16, 16, 260, TRY, {
          fr: '- Mettez $S$ à 1, puis à 0 : $Q$ reste à 1.\n- Faites de même avec $R$ : $Q$ revient à 0 et y reste.\n- $S = R = 1$ : $Q$ et Qn valent 0 tous les deux.',
          en: '- Set $S$ to 1, then to 0: $Q$ stays at 1.\n- Do the same with $R$: $Q$ returns to 0 and stays there.\n- $S = R = 1$: $Q$ and Qn are both 0.',
          es: '- Ponga $S$ en 1 y luego en 0: $Q$ queda en 1.\n- Haga lo mismo con $R$: $Q$ vuelve a 0 y ahí queda.\n- $S = R = 1$: $Q$ y Qn valen 0 los dos.' }, 1]]
      }
    },
    dcounter: {
      t: { en: 'Digital · Counter with load and its timing diagram', fr: 'Numérique · Compteur avec chargement et son chronogramme', es: 'Digital · Contador con carga y su cronograma' },
      d: { en: 'Play, or one clock edge per click; LOAD = 1 takes the number V at the next edge, RST clears.', fr: 'Lecture, ou un front d’horloge par clic ; LOAD = 1 prend le nombre V au front suivant, RST remet à 0.', es: 'Play, o un flanco de reloj por clic; LOAD = 1 toma el número V en el flanco siguiente, RST pone en 0.' },
      s: {
        kind: 'digital', chrono: 1,
        c: [['din', 'LOAD', 2, 2, 0], ['din', 'V', 2, 6, 0, { bits: 4, val: 9 }], ['dclk', 'CLK', 2, 11, 0], ['dbtn', 'RST', 2, 14, 0], ['dcnt', 'CNT1', 12, 5, 0], ['dout', 'Q', 22, 4, 0, { bits: 4 }]],
        w: [[[4, 2], [6, 2], [6, 4], [8, 4]], [[4, 6], [8, 6]], [[4, 11], [12, 11], [12, 9]], [[4, 14], [14, 14], [14, 9]], [[16, 4], [20, 4]]],
        tn: [[0, 17, 320, { fr: 'Compteur 4 bits', en: '4-bit counter', es: 'Contador de 4 bits' }, {
          fr: 'À chaque front montant de CLK, le compteur ajoute 1 à $Q$. Sur 4 bits il va de 0 à 15, puis repart de 0 :\n$$ Q \\leftarrow (Q + 1) \\bmod 16 $$\nAvec LOAD = 1, il prend au front suivant le nombre présent sur V (ici 9) au lieu de compter. RST le remet à 0.',
          en: 'At each rising edge of CLK the counter adds 1 to $Q$. On 4 bits it goes from 0 to 15, then starts again from 0:\n$$ Q \\leftarrow (Q + 1) \\bmod 16 $$\nWith LOAD = 1 it takes, at the next edge, the number present on V (here 9) instead of counting. RST clears it.',
          es: 'En cada flanco ascendente de CLK el contador suma 1 a $Q$. Con 4 bits va de 0 a 15 y vuelve a empezar de 0:\n$$ Q \\leftarrow (Q + 1) \\bmod 16 $$\nCon LOAD = 1 toma, en el flanco siguiente, el número presente en V (aquí 9) en lugar de contar. RST lo pone en 0.' }],
        [16, 17, 260, TRY, {
          fr: '- Lancez la lecture (▶), ou avancez d\'un front par clic : $Q$ compte dans le chronogramme.\n- Mettez LOAD à 1 pendant un front : le comptage reprend à partir de 9.\n- Laissez LOAD à 1 : $Q$ reste à 9.',
          en: '- Press play (▶), or go one edge per click: $Q$ counts in the timing diagram.\n- Set LOAD to 1 for one edge: the count goes on from 9.\n- Leave LOAD at 1: $Q$ stays at 9.',
          es: '- Pulse ▶, o avance un flanco por clic: $Q$ cuenta en el cronograma.\n- Ponga LOAD en 1 durante un flanco: la cuenta sigue desde 9.\n- Deje LOAD en 1: $Q$ queda en 9.' }, 1]]
      }
    },
    dmicro: {
      t: { en: 'Digital · Minimal microcontroller (4 bits)', fr: 'Numérique · Microcontrôleur minimal (4 bits)', es: 'Digital · Microcontrolador mínimo (4 bits)' },
      d: {
        en: 'Program counter, instruction ROM, decoder ROM and accumulator. One instruction per clock edge: the program counts 5 → 0, then reads DI and adds 3. Instruction = Value · 16 + OpCode (1 LDI, 2 IN, 3 CLR, 4 ADD, 5 SUB, 6 INC, 7 DEC, 8 JMP, 9 JZ, A JNZ).',
        fr: 'Compteur de programme, ROM d’instructions, ROM de décodage et accumulateur. Une instruction par front d’horloge : le programme compte 5 → 0, puis lit DI et ajoute 3. Instruction = Value · 16 + OpCode (1 LDI, 2 IN, 3 CLR, 4 ADD, 5 SUB, 6 INC, 7 DEC, 8 JMP, 9 JZ, A JNZ).',
        es: 'Contador de programa, ROM de instrucciones, ROM decodificadora y acumulador. Una instrucción por flanco de reloj: el programa cuenta 5 → 0, luego lee DI y suma 3. Instrucción = Value · 16 + OpCode (1 LDI, 2 IN, 3 CLR, 4 ADD, 5 SUB, 6 INC, 7 DEC, 8 JMP, 9 JZ, A JNZ).'
      },
      s: {
        kind: 'digital',
        // the decoder: OpCode → bit 7 E (write ACC), bits 6:5 L (what goes into ACC: sum, Value, DI, 0),
        // bits 4:3 S (what is added: Value, −Value, +1, −1), bits 2:1 J (jump: never, always, if zero, if not zero)
        c: [['dconst', 'K1', 2, 1, 0, { val: 0 }], ['dconst', 'K2', 2, 3, 0, { val: 1 }], ['dmux', 'MUX3', 6, 4, 0, { sel: 2, bits: 1 }], ['dcnt', 'PC', 15, 5, 0],
          ['drom', 'Instructions ROM', 25, 4, 0, { data: [0x51, 0x07, 0x1A, 0x02, 0x34, 0x58] }], ['dsplit', 'SP1', 32, 4, 0, { ranges: '0:3, 4:7' }],
          ['drom', 'OpCode decoder', 40, 4, 0, { data: [0x00, 0xA0, 0xC0, 0xE0, 0x80, 0x88, 0x90, 0x98, 0x02, 0x04, 0x06] }], ['dsplit', 'SP2', 47, 4, 0, { ranges: '1:2, 3:4, 5:6, 7' }],
          ['dneg', 'NEG1', 8, 19, 0], ['dconst', 'K3', 11, 21, 0, { bits: 4, val: 1 }], ['dconst', 'K4', 11, 23, 0, { bits: 4, val: 15 }], ['dmux', 'MUX1', 14, 20, 0, { sel: 2, bits: 4 }],
          ['dadd', 'ADD1', 22, 21, 0], ['dconst', 'K5', 21, 25, 0, { val: 0 }], ['dconst', 'K6', 29, 25, 0, { bits: 4, val: 0 }], ['dmux', 'MUX2', 32, 22, 0, { sel: 2, bits: 4 }],
          ['dreg', 'REG', 41, 23, 0], ['dout', 'ACC', 51, 22, 0, { bits: 4 }],
          ['dsplit', 'SP3', 9, 35, 0, { ranges: '0, 1, 2, 3' }], ['dor', 'G1', 17, 35, 0, { n: 4 }], ['dnot', 'G2', 28, 35, 0],
          ['din', 'DI', 40, 34, 0, { bits: 4, val: 6 }], ['dclk', 'CLK', 40, 37, 0], ['dbtn', 'RST', 50, 34, 0]],
        w: [[[3, 1], [4, 1]], [[3, 3], [4, 3]], [[2, 5], [4, 5]], [[2, 7], [4, 7]], [[6, 9], [6, 11]], [[8, 4], [11, 4]], [[10, 6], [11, 6]], [[15, 9], [15, 11]], [[17, 9], [17, 11]],
          [[19, 4], [21, 4]], [[29, 4], [31, 4]], [[34, 4], [36, 4]], [[34, 5], [34, 7]], [[44, 4], [46, 4]], [[49, 3], [52, 3]], [[49, 4], [52, 4]], [[49, 5], [52, 5]], [[49, 6], [52, 6]],
          [[4, 17], [12, 17]], [[5, 17], [5, 19]], [[11, 19], [12, 19]], [[14, 25], [14, 27]], [[16, 20], [17, 20], [17, 22], [19, 22]], [[19, 20], [19, 17]], [[22, 24], [22, 25]],
          [[25, 20], [26, 20], [26, 19], [30, 19]], [[28, 21], [30, 21]], [[28, 23], [30, 23]], [[32, 27], [32, 29]], [[34, 22], [37, 22]], [[35, 24], [37, 24]], [[41, 27], [41, 29]], [[43, 27], [43, 29]], [[45, 22], [49, 22]], [[47, 22], [47, 20]],
          [[4, 35], [8, 35]], [[11, 34], [12, 34], [12, 33], [15, 33]], [[11, 35], [13, 35], [13, 34], [15, 34]], [[11, 36], [15, 36]], [[11, 37], [15, 37]], [[19, 35], [26, 35]], [[30, 35], [33, 35]],
          [[42, 34], [45, 34]], [[42, 37], [45, 37]], [[52, 34], [55, 34]]],
        n: [[2, 5, 'IS_ZERO'], [2, 7, 'IS_NOT_ZERO'], [6, 11, 'J'], [10, 6, 'Value'], [15, 11, 'CLK'], [17, 11, 'RST'], [34, 7, 'Value'], [52, 3, 'J'], [52, 4, 'S'], [52, 5, 'L'], [52, 6, 'E'],
          [4, 17, 'Value'], [14, 27, 'S'], [19, 17, 'ACC'], [28, 21, 'Value'], [28, 23, 'DI'], [32, 29, 'L'], [35, 24, 'E'], [41, 29, 'CLK'], [43, 29, 'RST'], [47, 20, 'ACC'],
          [4, 35, 'ACC'], [21, 35, 'IS_NOT_ZERO'], [33, 35, 'IS_ZERO'], [45, 34, 'DI'], [45, 37, 'CLK'], [55, 34, 'RST']],
        tn: [[1, 40, 340, { fr: 'Microcontrôleur minimal', en: 'Minimal microcontroller', es: 'Microcontrolador mínimo' }, {
          fr: 'Une instruction par front d\'horloge : le compteur de programme **PC** donne l\'adresse, la ROM donne l\'instruction, coupée en deux moitiés de 4 bits.\n$$ \\text{instruction} = 16 \\cdot \\text{Value} + \\text{OpCode} $$\nLa ROM de décodage traduit l\'OpCode en commandes : $E$ (écrire dans ACC), $L$ (ce qui y entre), $S$ (ce qu\'on ajoute), $J$ (le saut).\nLe programme : LDI 5, DEC, JNZ 1, IN, ADD 3, JMP 5. ACC compte de 5 à 0, puis lit DI et ajoute 3.',
          en: 'One instruction per clock edge: the program counter **PC** gives the address, the ROM gives the instruction, split into two halves of 4 bits.\n$$ \\text{instruction} = 16 \\cdot \\text{Value} + \\text{OpCode} $$\nThe decoder ROM turns the OpCode into controls: $E$ (write ACC), $L$ (what goes into it), $S$ (what is added), $J$ (the jump).\nThe program: LDI 5, DEC, JNZ 1, IN, ADD 3, JMP 5. ACC counts from 5 to 0, then reads DI and adds 3.',
          es: 'Una instrucción por flanco de reloj: el contador de programa **PC** da la dirección, la ROM da la instrucción, partida en dos mitades de 4 bits.\n$$ \\text{instrucción} = 16 \\cdot \\text{Value} + \\text{OpCode} $$\nLa ROM decodificadora traduce el OpCode en órdenes: $E$ (escribir en ACC), $L$ (qué entra en él), $S$ (qué se suma), $J$ (el salto).\nEl programa: LDI 5, DEC, JNZ 1, IN, ADD 3, JMP 5. ACC cuenta de 5 a 0, luego lee DI y suma 3.' }],
        [17.5, 40, 280, TRY, {
          fr: '- Avancez front par front : ACC vaut 5, 4, … 0, puis 6 (la valeur de DI), puis 9.\n- Changez DI : le résultat final est DI + 3, sur 4 bits.\n- Dans la ROM d\'instructions, remplacez 0x51 par 0x31 (LDI 3) : le compte part de 3.',
          en: '- Go edge by edge: ACC is 5, 4, … 0, then 6 (the value of DI), then 9.\n- Change DI: the final result is DI + 3, on 4 bits.\n- In the instructions ROM, replace 0x51 with 0x31 (LDI 3): the count starts from 3.',
          es: '- Avance flanco por flanco: ACC vale 5, 4, … 0, luego 6 (el valor de DI), luego 9.\n- Cambie DI: el resultado final es DI + 3, en 4 bits.\n- En la ROM de instrucciones, reemplace 0x51 por 0x31 (LDI 3): la cuenta parte de 3.' }, 1]]
      }
    }
  });

  /* ---------- electrotechnics sheets (kind power): RMS values, powers, triangles ---------- */
  const PW = { kind: 'power', ac: { f: 50, V: 230, U: 400 } };
  Object.assign(L, {
    pwrl: {
      t: { en: 'AC power · Inductive load and its compensation', fr: 'Électrotechnique · Charge inductive et sa compensation', es: 'Electrotecnia · Carga inductiva y su compensación' },
      d: { en: 'A coil R = 8 Ω, X = 6 Ω on 230 V: cos φ = 0.8. Close S1: the capacitor supplies part of the reactive power, cos φ rises to about 0.95 and the line current falls, P does not change. The Triangles view of the plots shows it (select the source, then the triangles button).', fr: 'Une bobine R = 8 Ω, X = 6 Ω sur 230 V : cos φ = 0,8. Fermez S1 : le condensateur fournit une partie de la puissance réactive, cos φ monte vers 0,95 et le courant de ligne baisse, P ne change pas. La vue Triangles des tracés le montre (sélectionnez la source, puis le bouton des triangles).', es: 'Una bobina R = 8 Ω, X = 6 Ω en 230 V: cos φ = 0,8. Cierre S1: el capacitor aporta parte de la potencia reactiva, cos φ sube a cerca de 0,95 y la corriente de línea baja, P no cambia. La vista Triángulos de los gráficos lo muestra (seleccione la fuente y pulse el botón de triángulos).' },
      s: Object.assign({
        c: [['acv', 'V1', 0, 1, 1, { Vrms: 230 }], ['resistor', 'R1', 10, -2, 1, { R: 8 }], ['inductor', 'L1', 10, 4, 1, { L: 0.0190986 }],
          ['switch', 'S1', 16, -6, 0, { closed: false }], ['capacitor', 'C1', 18, 1, 1, { C: 110e-6 }]],
        w: [[[0, -1], [0, -6], [10, -6], [10, -4]], [[10, 0], [10, 2]], [[10, -6], [14, -6]], [[18, -6], [18, -1]], [[10, 6], [10, 8], [0, 8], [0, 3]], [[18, 3], [18, 8], [10, 8]]],
        tn: [[0, 11, 320, { fr: 'Compenser le réactif', en: 'Compensating reactive power', es: 'Compensar la reactiva' }, {
          fr: 'La bobine ($R_1 = 8\\ \\Omega$, $X_L = 6\\ \\Omega$) a une impédance de 10 Ω : $I = 23\\ \\text{A}$ et $\\cos\\varphi = R/Z = 0{,}8$.\n$$ P = R\\,I^2 \\approx 4{,}23\\ \\text{kW} $$\n$$ Q = X_L\\,I^2 \\approx 3{,}17\\ \\text{kvar} $$\n$S_1$ fermé, $C_1$ fournit $Q_C = V^2 \\omega C \\approx 1{,}83\\ \\text{kvar}$ : la source ne donne plus que $Q - Q_C$. $\\cos\\varphi$ monte à 0,95 et le courant de ligne tombe à 19,3 A, pour la même $P$.',
          en: 'The coil ($R_1 = 8\\ \\Omega$, $X_L = 6\\ \\Omega$) has an impedance of 10 Ω: $I = 23\\ \\text{A}$ and $\\cos\\varphi = R/Z = 0.8$.\n$$ P = R\\,I^2 \\approx 4.23\\ \\text{kW} $$\n$$ Q = X_L\\,I^2 \\approx 3.17\\ \\text{kvar} $$\nWith $S_1$ closed, $C_1$ supplies $Q_C = V^2 \\omega C \\approx 1.83\\ \\text{kvar}$: the source only gives $Q - Q_C$. $\\cos\\varphi$ rises to 0.95 and the line current falls to 19.3 A, for the same $P$.',
          es: 'La bobina ($R_1 = 8\\ \\Omega$, $X_L = 6\\ \\Omega$) tiene una impedancia de 10 Ω: $I = 23\\ \\text{A}$ y $\\cos\\varphi = R/Z = 0{,}8$.\n$$ P = R\\,I^2 \\approx 4{,}23\\ \\text{kW} $$\n$$ Q = X_L\\,I^2 \\approx 3{,}17\\ \\text{kvar} $$\nCon $S_1$ cerrado, $C_1$ aporta $Q_C = V^2 \\omega C \\approx 1{,}83\\ \\text{kvar}$: la fuente solo da $Q - Q_C$. $\\cos\\varphi$ sube a 0,95 y la corriente de línea baja a 19,3 A, con la misma $P$.' }],
        [16, 11, 260, TRY, {
          fr: '- Fermez $S_1$ et regardez la vue **Triangles** des tracés (sélectionnez la source, puis le bouton des triangles).\n- Pour $\\cos\\varphi = 1$ il faudrait $Q_C = Q$, soit $C_1 \\approx 191\\ \\mu\\text{F}$.\n- Au-delà, la charge devient capacitive et le courant de ligne remonte.',
          en: '- Close $S_1$ and look at the **Triangles** view of the plots (select the source, then the triangles button).\n- For $\\cos\\varphi = 1$ you would need $Q_C = Q$, that is $C_1 \\approx 191\\ \\mu\\text{F}$.\n- Beyond that the load becomes capacitive and the line current rises again.',
          es: '- Cierre $S_1$ y mire la vista **Triángulos** de los gráficos (seleccione la fuente y pulse el botón de triángulos).\n- Para $\\cos\\varphi = 1$ haría falta $Q_C = Q$, o sea $C_1 \\approx 191\\ \\mu\\text{F}$.\n- Más allá, la carga se vuelve capacitiva y la corriente de línea vuelve a subir.' }, 1]]
      }, PW),
      show: { p: true }
    },
    pwres: {
      t: { en: 'AC power · RLC series resonance at 50 Hz', fr: 'Électrotechnique · Résonance RLC série à 50 Hz', es: 'Electrotecnia · Resonancia RLC serie a 50 Hz' },
      d: { en: 'R = 10 Ω, L = 0.1 H, C = 70 µF on 230 V. Change C (long press on it) up to 101 µF = 1/(ω²L): the current is largest, cos φ = 1, and the voltages across L and C, equal and opposite, are much higher than the 230 V of the source.', fr: 'R = 10 Ω, L = 0,1 H, C = 70 µF sur 230 V. Changez C (appui long dessus) jusqu’à 101 µF = 1/(ω²L) : le courant est maximal, cos φ = 1, et les tensions aux bornes de L et de C, égales et opposées, dépassent de loin les 230 V de la source.', es: 'R = 10 Ω, L = 0,1 H, C = 70 µF en 230 V. Cambie C (toque largo sobre él) hasta 101 µF = 1/(ω²L): la corriente es máxima, cos φ = 1, y las tensiones en L y en C, iguales y opuestas, superan con mucho los 230 V de la fuente.' },
      s: Object.assign({
        c: [['acv', 'V1', 0, 0, 1, { Vrms: 230 }], ['resistor', 'R1', 4, -4, 0, { R: 10 }], ['inductor', 'L1', 10, -4, 0, { L: 0.1 }], ['capacitor', 'C1', 14, 0, 1, { C: 70e-6 }]],
        w: [[[0, -2], [0, -4], [2, -4]], [[6, -4], [8, -4]], [[12, -4], [14, -4], [14, -2]], [[14, 2], [14, 4], [0, 4], [0, 2]]],
        tn: [[0, 7, 320, { fr: 'Résonance série', en: 'Series resonance', es: 'Resonancia serie' }, {
          fr: 'Les réactances de $L_1$ et de $C_1$ se retranchent :\n$$ Z = \\sqrt{R^2 + (X_L - X_C)^2} $$\nAvec 70 µF, $X_L = 31{,}4\\ \\Omega$ et $X_C = 45{,}5\\ \\Omega$ : $Z \\approx 17{,}3\\ \\Omega$, $I \\approx 13{,}3\\ \\text{A}$, et le circuit est capacitif ($\\cos\\varphi \\approx 0{,}58$).\nÀ la **résonance**, $X_L = X_C$ : il ne reste que $R$, et le courant est maximal.',
          en: 'The reactances of $L_1$ and $C_1$ subtract:\n$$ Z = \\sqrt{R^2 + (X_L - X_C)^2} $$\nWith 70 µF, $X_L = 31.4\\ \\Omega$ and $X_C = 45.5\\ \\Omega$: $Z \\approx 17.3\\ \\Omega$, $I \\approx 13.3\\ \\text{A}$, and the circuit is capacitive ($\\cos\\varphi \\approx 0.58$).\nAt **resonance** $X_L = X_C$: only $R$ is left, and the current is largest.',
          es: 'Las reactancias de $L_1$ y de $C_1$ se restan:\n$$ Z = \\sqrt{R^2 + (X_L - X_C)^2} $$\nCon 70 µF, $X_L = 31{,}4\\ \\Omega$ y $X_C = 45{,}5\\ \\Omega$: $Z \\approx 17{,}3\\ \\Omega$, $I \\approx 13{,}3\\ \\text{A}$, y el circuito es capacitivo ($\\cos\\varphi \\approx 0{,}58$).\nEn **resonancia** $X_L = X_C$: solo queda $R$, y la corriente es máxima.' }],
        [16, 7, 260, TRY, {
          fr: '- $C_1 = 101\\ \\mu\\text{F}$, soit $1/(\\omega^2 L_1)$ : $I = 23\\ \\text{A}$ et $\\cos\\varphi = 1$.\n- Les tensions de $L_1$ et de $C_1$ valent alors 723 V chacune, plus de trois fois les 230 V de la source : opposées, elles s\'annulent.\n- Au-delà de 101 µF, le circuit devient inductif.',
          en: '- $C_1 = 101\\ \\mu\\text{F}$, that is $1/(\\omega^2 L_1)$: $I = 23\\ \\text{A}$ and $\\cos\\varphi = 1$.\n- The voltages across $L_1$ and $C_1$ are then 723 V each, more than three times the 230 V of the source: opposite, they cancel.\n- Above 101 µF the circuit becomes inductive.',
          es: '- $C_1 = 101\\ \\mu\\text{F}$, o sea $1/(\\omega^2 L_1)$: $I = 23\\ \\text{A}$ y $\\cos\\varphi = 1$.\n- Las tensiones de $L_1$ y de $C_1$ valen entonces 723 V cada una, más de tres veces los 230 V de la fuente: opuestas, se anulan.\n- Por encima de 101 µF el circuito se vuelve inductivo.' }, 1]]
      }, PW)
    },
    pwstar: {
      t: { en: 'AC power · Balanced three-phase load in star', fr: 'Électrotechnique · Charge triphasée équilibrée en étoile', es: 'Electrotecnia · Carga trifásica equilibrada en estrella' },
      d: { en: '400 V network, three branches R = 40 Ω + X = 30 Ω in star with the neutral: each sees 230 V, I = 4.6 A, P = √3·U·I·cos φ = 2.56 kW, the neutral carries nothing. Compare with the same load in delta.', fr: 'Réseau 400 V, trois branches R = 40 Ω + X = 30 Ω en étoile avec le neutre : chacune voit 230 V, I = 4,6 A, P = √3·U·I·cos φ = 2,56 kW, le neutre ne porte rien. Comparez avec la même charge en triangle.', es: 'Red de 400 V, tres ramas R = 40 Ω + X = 30 Ω en estrella con el neutro: cada una ve 230 V, I = 4,6 A, P = √3·U·I·cos φ = 2,56 kW, el neutro no lleva nada. Compárelo con la misma carga en triángulo.' },
      s: Object.assign({
        c: [['src3', 'G1', 0, 0, 0], ['load3', 'Z1', 20, 0, 0, { conn: 'Y', zt: 'RL', R: 40, L: 0.0954930 }]],
        w: [[[3, -3], [17, -3]], [[3, -1], [17, -1]], [[3, 1], [17, 1]], [[3, 3], [17, 3]]],
        // (it opens with its phasors: the three voltages and the three currents of the load)
        sw: { y: [['Z1', 'V1'], ['Z1', 'V2'], ['Z1', 'V3'], ['Z1', 'I1'], ['Z1', 'I2'], ['Z1', 'I3']], t: 1, pv: 'p' },
        tn: [[-2, 6.5, 320, { fr: 'Étoile équilibrée', en: 'Balanced star', es: 'Estrella equilibrada' }, {
          fr: 'En étoile, chaque branche ($Z = \\sqrt{40^2 + 30^2} = 50\\ \\Omega$, $\\cos\\varphi = 0{,}8$) est entre une phase et le neutre : elle voit la tension simple $V = U/\\sqrt{3} \\approx 231\\ \\text{V}$.\n$$ I = \\frac{V}{Z} \\approx 4{,}62\\ \\text{A} $$\n$$ P = \\sqrt{3}\\,U I \\cos\\varphi \\approx 2{,}56\\ \\text{kW} $$\net $Q = \\sqrt{3}\\,U I \\sin\\varphi \\approx 1{,}92\\ \\text{kvar}$. Les trois courants, égaux et décalés de 120°, ont une somme nulle : le neutre ne porte rien.',
          en: 'In star, each branch ($Z = \\sqrt{40^2 + 30^2} = 50\\ \\Omega$, $\\cos\\varphi = 0.8$) is between a phase and the neutral: it sees the phase voltage $V = U/\\sqrt{3} \\approx 231\\ \\text{V}$.\n$$ I = \\frac{V}{Z} \\approx 4.62\\ \\text{A} $$\n$$ P = \\sqrt{3}\\,U I \\cos\\varphi \\approx 2.56\\ \\text{kW} $$\nand $Q = \\sqrt{3}\\,U I \\sin\\varphi \\approx 1.92\\ \\text{kvar}$. The three currents, equal and 120° apart, add up to zero: the neutral carries nothing.',
          es: 'En estrella, cada rama ($Z = \\sqrt{40^2 + 30^2} = 50\\ \\Omega$, $\\cos\\varphi = 0{,}8$) está entre una fase y el neutro: ve la tensión de fase $V = U/\\sqrt{3} \\approx 231\\ \\text{V}$.\n$$ I = \\frac{V}{Z} \\approx 4{,}62\\ \\text{A} $$\n$$ P = \\sqrt{3}\\,U I \\cos\\varphi \\approx 2{,}56\\ \\text{kW} $$\ny $Q = \\sqrt{3}\\,U I \\sin\\varphi \\approx 1{,}92\\ \\text{kvar}$. Las tres corrientes, iguales y desfasadas 120°, suman cero: el neutro no lleva nada.' }],
        [14, 6.5, 260, TRY, {
          fr: '- Les **phaseurs** des tracés : trois tensions à 120°, et chaque courant en retard de 36,9° sur la sienne ($\\cos\\varphi = 0{,}8$). Le bouton **Temporel** ajoute les courbes.\n- Supprimez le fil de neutre : rien ne change, la charge est équilibrée.\n- Comparez avec la même charge en triangle : trois fois plus de puissance.',
          en: '- The **phasors** of the plots: three voltages 120° apart, and each current 36.9° behind its own ($\\cos\\varphi = 0.8$). The **Time** button adds the curves.\n- Delete the neutral wire: nothing changes, the load is balanced.\n- Compare with the same load in delta: three times the power.',
          es: '- Los **fasores** de los gráficos: tres tensiones a 120°, y cada corriente atrasada 36,9° respecto de la suya ($\\cos\\varphi = 0{,}8$). El botón **Temporal** agrega las curvas.\n- Borre el cable de neutro: nada cambia, la carga está equilibrada.\n- Compare con la misma carga en triángulo: el triple de potencia.' }, 1]]
      }, PW)
    },
    pwdelta: {
      t: { en: 'AC power · The same load in delta', fr: 'Électrotechnique · La même charge en triangle', es: 'Electrotecnia · La misma carga en triángulo' },
      d: { en: 'The same three branches R = 40 Ω + X = 30 Ω, now in delta: each sees 400 V instead of 230 V, so three times the power (7.68 kW) and a line current √3 times the branch current.', fr: 'Les mêmes trois branches R = 40 Ω + X = 30 Ω, maintenant en triangle : chacune voit 400 V au lieu de 230 V, donc trois fois la puissance (7,68 kW) et un courant de ligne √3 fois le courant de branche.', es: 'Las mismas tres ramas R = 40 Ω + X = 30 Ω, ahora en triángulo: cada una ve 400 V en lugar de 230 V, así que el triple de potencia (7,68 kW) y una corriente de línea √3 veces la de rama.' },
      s: Object.assign({
        c: [['src3', 'G1', 0, 0, 0], ['load3', 'Z1', 20, 0, 0, { conn: 'D', zt: 'RL', R: 40, L: 0.0954930 }]],
        w: [[[3, -3], [17, -3]], [[3, -1], [17, -1]], [[3, 1], [17, 1]]],
        // (it opens with its phasors: the voltages of the branches, their currents J and the line currents I)
        sw: { y: [['Z1', 'U12'], ['Z1', 'U23'], ['Z1', 'U31'], ['Z1', 'J12'], ['Z1', 'J23'], ['Z1', 'J31'], ['Z1', 'I1'], ['Z1', 'I2'], ['Z1', 'I3']], t: 1, pv: 'p' },
        tn: [[-2, 6.5, 320, { fr: 'Couplage triangle', en: 'Delta connection', es: 'Conexión en triángulo' }, {
          fr: 'En triangle, chaque branche ($Z = 50\\ \\Omega$) est entre deux phases : elle voit la tension composée $U = 400\\ \\text{V}$ et porte $J = U/Z = 8\\ \\text{A}$. Le courant de ligne est la différence de deux courants de branche :\n$$ I = \\sqrt{3}\\,J \\approx 13{,}9\\ \\text{A} $$\n$$ P = 3 R J^2 = 7{,}68\\ \\text{kW} $$\nC\'est trois fois la puissance de l\'étoile : la tension de branche est $\\sqrt{3}$ fois plus grande, et $P$ varie comme son carré.',
          en: 'In delta, each branch ($Z = 50\\ \\Omega$) is between two phases: it sees the line voltage $U = 400\\ \\text{V}$ and carries $J = U/Z = 8\\ \\text{A}$. The line current is the difference of two branch currents:\n$$ I = \\sqrt{3}\\,J \\approx 13.9\\ \\text{A} $$\n$$ P = 3 R J^2 = 7.68\\ \\text{kW} $$\nThat is three times the power of the star: the branch voltage is $\\sqrt{3}$ times larger, and $P$ goes as its square.',
          es: 'En triángulo, cada rama ($Z = 50\\ \\Omega$) está entre dos fases: ve la tensión de línea $U = 400\\ \\text{V}$ y lleva $J = U/Z = 8\\ \\text{A}$. La corriente de línea es la diferencia de dos corrientes de rama:\n$$ I = \\sqrt{3}\\,J \\approx 13{,}9\\ \\text{A} $$\n$$ P = 3 R J^2 = 7{,}68\\ \\text{kW} $$\nEs el triple de la potencia de la estrella: la tensión de rama es $\\sqrt{3}$ veces mayor, y $P$ varía con su cuadrado.' }],
        [14, 6.5, 260, TRY, {
          fr: '- Comparez les courants de ligne : 13,9 A ici, 4,62 A en étoile, soit trois fois moins.\n- Les **phaseurs** des tracés : chaque courant de branche $J$ en retard de 36,9° sur sa tension $U$ ; chaque courant de ligne $I$, $\\sqrt{3}$ fois plus long, 30° derrière.\n- C\'est le principe du démarrage étoile-triangle d\'un moteur : en étoile, le courant de ligne est divisé par 3.',
          en: '- Compare the line currents: 13.9 A here, 4.62 A in star, three times less.\n- The **phasors** of the plots: each branch current $J$ 36.9° behind its voltage $U$; each line current $I$, $\\sqrt{3}$ times longer, 30° further behind.\n- This is the idea behind the star-delta starting of a motor: in star the line current is divided by 3.',
          es: '- Compare las corrientes de línea: 13,9 A aquí, 4,62 A en estrella, tres veces menos.\n- Los **fasores** de los gráficos: cada corriente de rama $J$ atrasada 36,9° respecto de su tensión $U$; cada corriente de línea $I$, $\\sqrt{3}$ veces más larga, 30° más atrás.\n- Es el principio del arranque estrella-triángulo de un motor: en estrella la corriente de línea se divide por 3.' }, 1]]
      }, PW)
    },
    pwunbal: {
      t: { en: 'AC power · Unbalanced star, with and without neutral', fr: 'Électrotechnique · Étoile déséquilibrée, avec et sans neutre', es: 'Electrotecnia · Estrella desequilibrada, con y sin neutro' },
      d: { en: 'Three resistors 50, 100 and 200 Ω in star. With the neutral (S1 closed) each one has its 230 V and the neutral carries the difference of the currents. Open S1: the star point moves, the voltages become unequal (the 200 Ω one gets the most).', fr: 'Trois résistances de 50, 100 et 200 Ω en étoile. Avec le neutre (S1 fermé) chacune a ses 230 V et le neutre porte la différence des courants. Ouvrez S1 : le point étoile se déplace, les tensions deviennent inégales (celle de 200 Ω reçoit le plus).', es: 'Tres resistencias de 50, 100 y 200 Ω en estrella. Con el neutro (S1 cerrado) cada una tiene sus 230 V y el neutro lleva la diferencia de las corrientes. Abra S1: el punto estrella se desplaza y las tensiones quedan desiguales (la de 200 Ω recibe más).' },
      s: Object.assign({
        c: [['src3', 'G1', 0, 0, 0], ['resistor', 'R1', 18, 4, 1, { R: 50 }], ['resistor', 'R2', 22, 4, 1, { R: 100 }], ['resistor', 'R3', 26, 4, 1, { R: 200 }],
          ['switch', 'S1', 12, 9, 0, { closed: true }]],
        w: [[[3, -3], [18, -3], [18, 2]], [[3, -1], [22, -1], [22, 2]], [[3, 1], [26, 1], [26, 2]], [[18, 6], [22, 6], [26, 6]],
          [[3, 3], [3, 9], [10, 9]], [[14, 9], [18, 9], [18, 6]]],
        tn: [[-2, 12, 340, { fr: 'Étoile déséquilibrée', en: 'Unbalanced star', es: 'Estrella desequilibrada' }, {
          fr: '**Avec le neutre** ($S_1$ fermé), chaque résistance garde ses 231 V : 4,62 A, 2,31 A et 1,15 A. Ces courants ne s\'annulent plus : leur somme, 3,06 A, revient par le neutre.\n**Sans le neutre**, le point étoile se déplace (théorème de Millman) :\n$$ \\underline{V}_{N\'} = \\frac{\\sum \\underline{V}_k / R_k}{\\sum 1 / R_k} $$\nsoit 87 V d\'écart. Les tensions deviennent 151 V, 262 V et 302 V : la plus grande résistance subit la surtension.',
          en: '**With the neutral** ($S_1$ closed) each resistor keeps its 231 V: 4.62 A, 2.31 A and 1.15 A. These currents no longer cancel: their sum, 3.06 A, returns through the neutral.\n**Without the neutral** the star point moves (Millman\'s theorem):\n$$ \\underline{V}_{N\'} = \\frac{\\sum \\underline{V}_k / R_k}{\\sum 1 / R_k} $$\na shift of 87 V. The voltages become 151 V, 262 V and 302 V: the largest resistance takes the overvoltage.',
          es: '**Con el neutro** ($S_1$ cerrado) cada resistencia conserva sus 231 V: 4,62 A, 2,31 A y 1,15 A. Esas corrientes ya no se anulan: su suma, 3,06 A, vuelve por el neutro.\n**Sin el neutro**, el punto estrella se desplaza (teorema de Millman):\n$$ \\underline{V}_{N\'} = \\frac{\\sum \\underline{V}_k / R_k}{\\sum 1 / R_k} $$\nun corrimiento de 87 V. Las tensiones pasan a 151 V, 262 V y 302 V: la resistencia más grande sufre la sobretensión.' }],
        [14.5, 12, 260, TRY, {
          fr: '- Ouvrez $S_1$ et lisez les tensions de $R_1$, $R_2$ et $R_3$.\n- Mettez les trois résistances à 100 Ω : le neutre ne porte plus rien, et l\'ouvrir ne change rien.\n- Dans une installation, un neutre coupé met ainsi certains appareils en surtension.',
          en: '- Open $S_1$ and read the voltages of $R_1$, $R_2$ and $R_3$.\n- Set the three resistors to 100 Ω: the neutral carries nothing, and opening it changes nothing.\n- In an installation, a broken neutral puts some appliances under overvoltage in this way.',
          es: '- Abra $S_1$ y lea las tensiones de $R_1$, $R_2$ y $R_3$.\n- Ponga las tres resistencias en 100 Ω: el neutro ya no lleva nada, y abrirlo no cambia nada.\n- En una instalación, un neutro cortado deja así algunos aparatos con sobretensión.' }, 1]]
      }, PW)
    },
    pwcomp3: {
      t: { en: 'AC power · Three-phase compensation with a capacitor bank', fr: 'Électrotechnique · Compensation triphasée par une batterie de condensateurs', es: 'Electrotecnia · Compensación trifásica con una batería de condensadores' },
      d: { en: 'A 4 kW motor (cos φ 0.82) and a bank of 1.75 kvar: the power factor seen by the network rises to about 0.95. Set Qc of the bank to 0 to compare the line current; the Results tab gives the balance (Boucherot).', fr: 'Un moteur de 4 kW (cos φ 0,82) et une batterie de 1,75 kvar : le facteur de puissance vu par le réseau monte vers 0,95. Mettez le Qc de la batterie à 0 pour comparer le courant de ligne ; l’onglet Résultats donne le bilan (Boucherot).', es: 'Un motor de 4 kW (cos φ 0,82) y una batería de 1,75 kvar: el factor de potencia visto por la red sube a cerca de 0,95. Ponga el Qc de la batería en 0 para comparar la corriente de línea; la pestaña Resultados da el balance (Boucherot).' },
      s: Object.assign({
        c: [['src3', 'G1', 0, 0, 0, { conn: 'D' }], ['motor', 'M1', 20, 0, 0], ['bank3', 'B1', 30, 8, 0, { Qc: 1750 }]],
        w: [[[3, -3], [16, -3], [16, -2], [17, -2]], [[3, -1], [15, -1], [15, 0], [17, 0]], [[3, 1], [14, 1], [14, 2], [17, 2]],
          [[10, -3], [10, 6], [27, 6]], [[11, -1], [11, 8], [27, 8]], [[12, 1], [12, 10], [27, 10]]],
        tn: [[-2, 13, 340, { fr: 'Compensation triphasée', en: 'Three-phase compensation', es: 'Compensación trifásica' }, {
          fr: 'Le moteur (4 kW utiles, rendement 85 %) absorbe $P \\approx 4{,}71\\ \\text{kW}$ avec $\\cos\\varphi = 0{,}82$ :\n$$ Q = P \\tan\\varphi \\approx 3{,}28\\ \\text{kvar} $$\nLa batterie fournit sur place $Q_C = 1{,}75\\ \\text{kvar}$ ; le réseau ne donne que le reste (théorème de Boucherot) :\n$$ \\tan\\varphi\' = \\frac{Q - Q_C}{P} \\approx 0{,}33 $$\nsoit $\\cos\\varphi\' \\approx 0{,}95$. Le courant de ligne passe de 8,3 A à 7,1 A, pour la même puissance active.',
          en: 'The motor (4 kW at the shaft, efficiency 85 %) draws $P \\approx 4.71\\ \\text{kW}$ with $\\cos\\varphi = 0.82$:\n$$ Q = P \\tan\\varphi \\approx 3.28\\ \\text{kvar} $$\nThe bank supplies $Q_C = 1.75\\ \\text{kvar}$ on the spot; the network only gives the rest (Boucherot\'s theorem):\n$$ \\tan\\varphi\' = \\frac{Q - Q_C}{P} \\approx 0.33 $$\nthat is $\\cos\\varphi\' \\approx 0.95$. The line current goes from 8.3 A to 7.1 A, for the same active power.',
          es: 'El motor (4 kW útiles, rendimiento 85 %) absorbe $P \\approx 4{,}71\\ \\text{kW}$ con $\\cos\\varphi = 0{,}82$:\n$$ Q = P \\tan\\varphi \\approx 3{,}28\\ \\text{kvar} $$\nLa batería aporta en el lugar $Q_C = 1{,}75\\ \\text{kvar}$; la red solo da el resto (teorema de Boucherot):\n$$ \\tan\\varphi\' = \\frac{Q - Q_C}{P} \\approx 0{,}33 $$\no sea $\\cos\\varphi\' \\approx 0{,}95$. La corriente de línea pasa de 8,3 A a 7,1 A, con la misma potencia activa.' }],
        [14.5, 13, 260, TRY, {
          fr: '- Mettez le Qc de la batterie à 0 : le courant de ligne remonte à 8,3 A.\n- L\'onglet **Résultats** donne le bilan des puissances (Boucherot).\n- Pour $\\cos\\varphi\' = 1$ il faudrait $Q_C = Q \\approx 3{,}3\\ \\text{kvar}$.',
          en: '- Set Qc of the bank to 0: the line current goes back to 8.3 A.\n- The **Results** tab gives the power balance (Boucherot).\n- For $\\cos\\varphi\' = 1$ you would need $Q_C = Q \\approx 3.3\\ \\text{kvar}$.',
          es: '- Ponga el Qc de la batería en 0: la corriente de línea vuelve a 8,3 A.\n- La pestaña **Resultados** da el balance de potencias (Boucherot).\n- Para $\\cos\\varphi\' = 1$ haría falta $Q_C = Q \\approx 3{,}3\\ \\text{kvar}$.' }, 1]]
      }, PW),
      show: { p: true }
    },
    pwdrop: {
      t: { en: 'AC power · Voltage drop along a line', fr: 'Électrotechnique · Chute de tension dans une ligne', es: 'Electrotecnia · Caída de tensión en una línea' },
      d: { en: 'A load of 5 kW, cos φ 0.8 at the end of a line R = 0.5 Ω, X = 0.5 Ω: the voltmeter reads less than 230 V. ΔU ≈ (R·P + X·Q)/U. Change cos φ of the load, or its power, and watch the drop.', fr: 'Une charge de 5 kW, cos φ 0,8 au bout d’une ligne R = 0,5 Ω, X = 0,5 Ω : le voltmètre lit moins de 230 V. ΔU ≈ (R·P + X·Q)/U. Changez le cos φ de la charge, ou sa puissance, et regardez la chute.', es: 'Una carga de 5 kW, cos φ 0,8 al final de una línea R = 0,5 Ω, X = 0,5 Ω: el voltímetro lee menos de 230 V. ΔU ≈ (R·P + X·Q)/U. Cambie el cos φ de la carga, o su potencia, y mire la caída.' },
      s: Object.assign({
        c: [['acv', 'V1', 0, 0, 1, { Vrms: 230 }], ['resistor', 'Rl', 4, -4, 0, { R: 0.5 }], ['inductor', 'Ll', 10, -4, 0, { L: 0.00159155 }],
          ['plate1', 'Z1', 14, 0, 1, { Un: 230, Pn: 5000, cos: 0.8 }], ['voltmeter', 'VM1', 19, 0, 1]],
        w: [[[0, -2], [0, -4], [2, -4]], [[6, -4], [8, -4]], [[12, -4], [14, -4], [14, -2]], [[14, -4], [19, -4], [19, -2]], [[14, 2], [14, 4], [0, 4], [0, 2]], [[14, 4], [19, 4], [19, 2]]],
        tn: [[0, 7, 320, { fr: 'Chute de tension en ligne', en: 'Voltage drop along a line', es: 'Caída de tensión en la línea' }, {
          fr: 'Le courant de la charge traverse la ligne ($R = X = 0{,}5\\ \\Omega$) et y laisse une partie de la tension :\n$$ \\Delta U \\approx R\\,I \\cos\\varphi + X\\,I \\sin\\varphi $$\nce qui s\'écrit aussi $\\Delta U \\approx (R\\,P + X\\,Q)/U$. Ici $I \\approx 25{,}1\\ \\text{A}$ :\n$$ \\Delta U \\approx 25{,}1 \\times (0{,}4 + 0{,}3) \\approx 17{,}6\\ \\text{V} $$\nLe voltmètre lit 212 V, soit 7,6 % de moins que les 230 V de la source.',
          en: 'The load current flows through the line ($R = X = 0.5\\ \\Omega$) and leaves part of the voltage there:\n$$ \\Delta U \\approx R\\,I \\cos\\varphi + X\\,I \\sin\\varphi $$\nalso written $\\Delta U \\approx (R\\,P + X\\,Q)/U$. Here $I \\approx 25.1\\ \\text{A}$:\n$$ \\Delta U \\approx 25.1 \\times (0.4 + 0.3) \\approx 17.6\\ \\text{V} $$\nThe voltmeter reads 212 V, that is 7.6 % less than the 230 V of the source.',
          es: 'La corriente de la carga atraviesa la línea ($R = X = 0{,}5\\ \\Omega$) y deja allí parte de la tensión:\n$$ \\Delta U \\approx R\\,I \\cos\\varphi + X\\,I \\sin\\varphi $$\nque también se escribe $\\Delta U \\approx (R\\,P + X\\,Q)/U$. Aquí $I \\approx 25{,}1\\ \\text{A}$:\n$$ \\Delta U \\approx 25{,}1 \\times (0{,}4 + 0{,}3) \\approx 17{,}6\\ \\text{V} $$\nEl voltímetro lee 212 V, o sea 7,6 % menos que los 230 V de la fuente.' }],
        [16, 7, 260, TRY, {
          fr: '- $\\cos\\varphi = 1$ : la chute tombe à 10,6 V (le voltmètre lit 219 V).\n- Doublez la puissance de la charge (10 kW) : la chute passe à 33 V.\n- La ligne dissipe $R\\,I^2 \\approx 315\\ \\text{W}$.',
          en: '- $\\cos\\varphi = 1$: the drop falls to 10.6 V (the voltmeter reads 219 V).\n- Double the power of the load (10 kW): the drop becomes 33 V.\n- The line dissipates $R\\,I^2 \\approx 315\\ \\text{W}$.',
          es: '- $\\cos\\varphi = 1$: la caída baja a 10,6 V (el voltímetro lee 219 V).\n- Duplique la potencia de la carga (10 kW): la caída pasa a 33 V.\n- La línea disipa $R\\,I^2 \\approx 315\\ \\text{W}$.' }, 1]]
      }, PW)
    },
    pwled: {
      t: { en: 'AC power · LED lamps and the neutral current', fr: 'Électrotechnique · Lampes LED et courant de neutre', es: 'Electrotecnia · Lámparas LED y corriente de neutro' },
      d: { en: 'Three groups of LED lamps in star: the current comes in short peaks (PF ≈ 0.56, THD ≈ 140 %). Their harmonics 3, 9, 15… add up in the neutral, which carries more than a line. The analyser is wired with its clamps: select it (Phasors, Spectrum tabs); turn a clamp over and its phase reads a negative P.', fr: 'Trois groupes de lampes LED en étoile : le courant vient par pointes (FP ≈ 0,56, THD ≈ 140 %). Leurs harmoniques 3, 9, 15… s’ajoutent dans le neutre, qui porte plus qu’une ligne. L’analyseur est branché avec ses pinces : sélectionnez-le (onglets Phaseurs, Spectre) ; retournez une pince et sa phase lit une P négative.', es: 'Tres grupos de lámparas LED en estrella: la corriente llega en picos (FP ≈ 0,56, THD ≈ 140 %). Sus armónicos 3, 9, 15… se suman en el neutro, que lleva más que una línea. El analizador está conectado con sus pinzas: selecciónelo (pestañas Fasores, Espectro); dé vuelta una pinza y su fase lee una P negativa.' },
      s: Object.assign({
        c: [['src3', 'G1', 0, 0, 0], ['nlload', 'Z1', 18, 4, 1, { preset: 'led', Pn: 100 }], ['nlload', 'Z2', 22, 4, 1, { preset: 'led', Pn: 100 }], ['nlload', 'Z3', 26, 4, 1, { preset: 'led', Pn: 100 }],
          ['analyzer', 'W1', 9, -12, 0], ['clamp', 'K1', 16, -3, 0, {}, true], ['clamp', 'K2', 20, -1, 0, {}, true], ['clamp', 'K3', 24, 1, 0, {}, true]],
        w: [[[3, -3], [18, -3], [18, 2]], [[3, -1], [22, -1], [22, 2]], [[3, 1], [26, 1], [26, 2]], [[18, 6], [22, 6], [26, 6]], [[3, 3], [3, 8], [14, 8], [14, 6], [18, 6]],
          [[6, -9], [6, -3]], [[8, -9], [8, -1]], [[10, -9], [10, 1]], [[12, -9], [12, 8]],
          [[14, -15], [16, -15], [16, -4]], [[14, -14], [20, -14], [20, -2]], [[14, -13], [24, -13], [24, 0]]],
        sw: { y: [['Z1', 'i']], t: 1 },
        tn: [[-2, 11, 340, { fr: 'Harmoniques et neutre', en: 'Harmonics and the neutral', es: 'Armónicos y neutro' }, {
          fr: 'Une lampe LED ne prend du courant qu\'aux crêtes de la tension : son courant, 0,78 A efficace pour 100 W, est très déformé (THD ≈ 140 %).\n$$ \\text{FP} = \\frac{P}{V I} \\approx 0{,}56 $$\nalors que son fondamental est presque en phase ($\\cos\\varphi_1 \\approx 0{,}97$). Dans le neutre, les fondamentaux des trois phases s\'annulent, mais les harmoniques de rang 3, 9, 15… sont en phase et **s\'ajoutent** :\n$$ I_N \\approx 1{,}35\\ \\text{A} \\approx \\sqrt{3}\\,I $$',
          en: 'An LED lamp only draws current at the peaks of the voltage: its current, 0.78 A RMS for 100 W, is badly distorted (THD ≈ 140 %).\n$$ \\text{PF} = \\frac{P}{V I} \\approx 0.56 $$\nwhile its fundamental is almost in phase ($\\cos\\varphi_1 \\approx 0.97$). In the neutral the fundamentals of the three phases cancel, but the harmonics of order 3, 9, 15… are in phase and **add up**:\n$$ I_N \\approx 1.35\\ \\text{A} \\approx \\sqrt{3}\\,I $$',
          es: 'Una lámpara LED solo toma corriente en los picos de la tensión: su corriente, 0,78 A eficaces para 100 W, está muy deformada (THD ≈ 140 %).\n$$ \\text{FP} = \\frac{P}{V I} \\approx 0{,}56 $$\nmientras que su fundamental está casi en fase ($\\cos\\varphi_1 \\approx 0{,}97$). En el neutro las fundamentales de las tres fases se anulan, pero los armónicos de orden 3, 9, 15… están en fase y **se suman**:\n$$ I_N \\approx 1{,}35\\ \\text{A} \\approx \\sqrt{3}\\,I $$' }],
        [14.5, 11, 260, TRY, {
          fr: '- Sélectionnez l\'analyseur : ses onglets **Phaseurs** et **Spectre** montrent les harmoniques.\n- Retournez une pince : sa phase lit une $P$ négative.\n- Le neutre porte plus qu\'une phase : avec ce type de charge, on ne réduit pas sa section.',
          en: '- Select the analyser: its **Phasors** and **Spectrum** tabs show the harmonics.\n- Turn a clamp over: its phase reads a negative $P$.\n- The neutral carries more than a phase: with this kind of load its cross-section is not reduced.',
          es: '- Seleccione el analizador: sus pestañas **Fasores** y **Espectro** muestran los armónicos.\n- Dé vuelta una pinza: su fase lee una $P$ negativa.\n- El neutro lleva más que una fase: con este tipo de carga no se reduce su sección.' }, 1]]
      }, PW)
    }
  });

  /* The topics of the menu of examples, in order (icon, examples). An example left out of every topic goes to
   * the first one (so that a new example is never lost). */
  const TOPICS = [
    { id: 'dc', icon: '🔋', keys: ['divider', 'mesh', 'bridge', 'thevenin', 'pot', 'switches', 'depsrc'] },
    { id: 'diode', icon: '💡', keys: ['diodes', 'diodeor', 'zener', 'leds', 'rectifier'] },
    { id: 'opamp', icon: '🔺', keys: ['inverting', 'noninverting', 'schmitt', 'integrator', 'differentiator'] },
    { id: 'trans', icon: '🎚️', keys: ['cebias', 'bjtswitch', 'bjtclip', 'lampswitch', 'mosswitch', 'mosamp', 'pnp'] },
    { id: 'time', icon: '⏱️', keys: ['rc', 'rcspdt', 'rcsquare', 'rl', 'rlc'] },
    { id: 'pwel', icon: '🔁', keys: ['bucksw', 'bucksync', 'buck', 'hbridge', 'spwm'] },
    { id: 'digital', icon: '🔢', keys: [] },
    { id: 'power', icon: '⚡', keys: [] }
  ];
  const topicOf = (k) => {
    if (L[k].s.kind === 'digital') return 'digital';
    if (L[k].s.kind === 'power') return 'power';
    const t = TOPICS.find(q => q.keys.includes(k));
    return t ? t.id : TOPICS[0].id;
  };
  // (the titles of the digital and electrotechnics examples start with the name of their kind: "Digital · …";
  // short: without it, in their own topic)
  function list(lang) {
    const out = Object.keys(L).map(k => {
      const title = L[k].t[lang] || L[k].t.en;
      return { key: k, title, short: title.replace(/^[^·]{2,24} · /, ''), desc: L[k].d[lang] || L[k].d.en, topic: topicOf(k) };
    });
    // (in a topic, the order of its list; the others as they come)
    const rank = (e) => { const t = TOPICS.find(q => q.id === e.topic); const i = t.keys.indexOf(e.key); return i < 0 ? 1e3 : i; };
    return out.map((e, n) => [e, n]).sort((a, b) => TOPICS.findIndex(q => q.id === a[0].topic) - TOPICS.findIndex(q => q.id === b[0].topic) || rank(a[0]) - rank(b[0]) || a[1] - b[1]).map(x => x[0]);
  }
  function get(key) {
    const e = L[key];
    if (!e) return null;
    const c = make(e.s);
    c.show = e.show || null;
    return c;
  }
  DCS.examples = { list, topics: TOPICS.map(q => ({ id: q.id, icon: q.icon })), get, make, keys: Object.keys(L), digital: (key) => !!(L[key] && L[key].s.kind === 'digital'), power: (key) => !!(L[key] && L[key].s.kind === 'power') };
})(window);
