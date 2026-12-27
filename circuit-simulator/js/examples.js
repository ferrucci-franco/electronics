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
          [[0, 6], [0, 8], [16, 8], [16, 6]], [[8, 6], [8, 8]]]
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
        load: 'AM1'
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
          [[0, 8], [0, 12], [32, 12], [32, 10]], [[8, 10], [8, 12]], [[16, 10], [16, 12]], [[24, 10], [24, 12]]]
      }
    },
    diodeor: {
      t: { en: 'Diode OR gate', fr: 'Porte OU à diodes', es: 'Compuerta OR con diodos' },
      d: { en: 'The highest input wins: one diode conducts, the other is reverse biased. Change V2 above V1.', fr: 'L’entrée la plus haute l’emporte : une diode conduit, l’autre est bloquée. Mettez V2 au-dessus de V1.', es: 'Gana la entrada más alta: un diodo conduce y el otro queda en inversa. Ponga V2 por encima de V1.' },
      s: {
        c: [['vsource', 'V1', 0, 6, 1, { V: 5 }], ['vsource', 'V2', 6, 8, 1, { V: 2 }], ['diode', 'D1', 4, 0, 0], ['diode', 'D2', 10, 4, 0],
          ['resistor', 'R1', 14, 6, 1, { R: 10000 }], ['ground', '', 0, 8, 0], ['ground', '', 6, 10, 0], ['ground', '', 14, 8, 0]],
        w: [[[0, 4], [0, 0], [2, 0]], [[6, 0], [14, 0], [14, 4]], [[6, 6], [6, 4], [8, 4]], [[12, 4], [14, 4]]]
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
          [[0, 10], [0, 17], [16, 17], [16, 15]], [[8, 15], [8, 17]]]
      }
    },
    pot: {
      t: { en: 'Potentiometer as a voltage divider', fr: 'Potentiomètre en diviseur de tension', es: 'Potenciómetro como divisor de tensión' },
      d: { en: 'Drag the wiper arrow of P1: with RL = 10 kΩ the output is not proportional to α (loading effect). Try RL = 1 MΩ (almost no load) and RL = 1 kΩ.', fr: 'Faites glisser la flèche du curseur de P1 : avec RL = 10 kΩ la sortie n’est pas proportionnelle à α (effet de charge). Essayez RL = 1 MΩ (presque à vide) et RL = 1 kΩ.', es: 'Arrastre la flecha del cursor de P1: con RL = 10 kΩ la salida no es proporcional a α (efecto de carga). Pruebe RL = 1 MΩ (casi sin carga) y RL = 1 kΩ.' },
      s: {
        c: [['vsource', 'V1', 0, 6, 1, { V: 10 }], ['pot', 'P1', 8, 6, 1, { R: 10000, alpha: 0.5 }], ['voltmeter', 'VM1', 15, 8, 1], ['resistor', 'RL', 22, 8, 1, { R: 10000 }], ['ground', '', 4, 12, 0]],
        w: [[[0, 4], [0, 2], [8, 2], [8, 4]], [[0, 8], [0, 12], [22, 12], [22, 10]], [[8, 8], [8, 12]], [[10, 6], [22, 6]], [[15, 10], [15, 12]]]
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
          [[0, 7], [0, 16], [49, 16], [49, 8]], [[6, 10], [6, 16]], [[13, 10], [13, 16]], [[20, 10], [20, 16]], [[27, 10], [27, 16]]]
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
        w: [[[0, 3], [7, 3]], [[7, 5], [7, 9]], [[7, 8], [8, 8]], [[12, 8], [14, 8], [14, 4]], [[13, 4], [16, 4], [16, 5]]]
      }
    },
    schmitt: {
      t: { en: 'Schmitt trigger (hysteresis)', fr: 'Trigger de Schmitt (hystérésis)', es: 'Disparador de Schmitt (histéresis)' },
      d: { en: 'Positive feedback: the output sits at +15 V or −15 V and remembers its state. Thresholds ±7.5 V: move Vin to 8 V, then back to 2 V, then to −8 V.', fr: 'Réaction positive : la sortie est à +15 V ou −15 V et garde son état. Seuils ±7,5 V : passez Vin à 8 V, revenez à 2 V, puis allez à −8 V.', es: 'Realimentación positiva: la salida queda en +15 V o −15 V y recuerda su estado. Umbrales ±7,5 V: lleve Vin a 8 V, vuelva a 2 V y luego a −8 V.' },
      s: {
        c: [['vsource', 'Vin', 0, 5, 1, { V: 2 }], ['opamp', 'U1', 10, 4, 0], ['resistor', 'R1', 10, 9, 0, { R: 10000 }],
          ['resistor', 'R2', 7, 12, 1, { R: 10000 }], ['ground', '', 0, 7, 0], ['ground', '', 7, 14, 0]],
        w: [[[0, 3], [7, 3]], [[7, 5], [7, 10]], [[7, 9], [8, 9]], [[12, 9], [14, 9], [14, 4], [13, 4]], [[14, 4], [17, 4]]]
      }
    },
    cebias: {
      t: { en: 'Transistor: voltage-divider bias', fr: 'Transistor : polarisation par pont diviseur', es: 'Transistor: polarización por divisor' },
      d: { en: 'Common-emitter bias point (Q point). Change β: IC barely moves thanks to RE.', fr: 'Point de repos d’un émetteur commun. Changez β : IC bouge à peine grâce à RE.', es: 'Punto de reposo (punto Q) de un emisor común. Cambie β: IC casi no se mueve gracias a RE.' },
      s: {
        c: [['vsource', 'VCC', 0, 8, 1, { V: 12 }], ['resistor', 'R1', 6, 3, 1, { R: 47000 }], ['resistor', 'R2', 6, 9, 1, { R: 10000 }],
          ['resistor', 'RC', 11, 2, 1, { R: 2200 }], ['resistor', 'RE', 11, 10, 1, { R: 1000 }], ['bjt', 'Q1', 10, 6, 0], ['ground', '', 3, 14, 0]],
        w: [[[0, 6], [0, 0], [11, 0]], [[6, 0], [6, 1]], [[6, 5], [6, 7]], [[6, 6], [8, 6]],
          [[0, 10], [0, 14], [11, 14], [11, 12]], [[6, 11], [6, 14]]]
      }
    },
    bjtswitch: {
      t: { en: 'Transistor as a switch', fr: 'Transistor en commutation', es: 'Transistor como llave' },
      d: { en: 'With Vin = 5 V the transistor saturates (VCE = 0.2 V); with Vin = 0.5 V it is cut off.', fr: 'Avec Vin = 5 V le transistor est saturé (VCE = 0,2 V) ; avec Vin = 0,5 V il est bloqué.', es: 'Con Vin = 5 V el transistor satura (VCE = 0,2 V); con Vin = 0,5 V queda al corte.' },
      s: {
        c: [['vsource', 'Vin', 0, 9, 1, { V: 5 }], ['resistor', 'RB', 4, 6, 0, { R: 10000 }], ['bjt', 'Q1', 10, 6, 0],
          ['resistor', 'RC', 11, 2, 1, { R: 470 }], ['vsource', 'VCC', 16, 6, 1, { V: 5 }],
          ['ground', '', 0, 11, 0], ['ground', '', 11, 8, 0], ['ground', '', 16, 8, 0]],
        w: [[[0, 7], [0, 6], [2, 6]], [[6, 6], [8, 6]], [[11, 0], [16, 0], [16, 4]]]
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
        sw: { x: ['Vin', 'V', -3, 3], y: [['Q1', 'vce']], t: 1 }
      }
    },
    lampswitch: {
      t: { en: 'Transistor switching a lamp', fr: 'Transistor commandant une lampe', es: 'Transistor que enciende una lámpara' },
      d: { en: 'S1 closed: I_B ≈ 9 mA, more than enough to saturate Q1 with a 12 V / 5 W lamp (I_C ≈ 0.41 A). Open S1: cut-off, the lamp goes out. Try RB = 2.2 kΩ: I_B is too small, Q1 stays in the active region and the lamp is dim.', fr: 'S1 fermé : I_B ≈ 9 mA, bien assez pour saturer Q1 avec une lampe 12 V / 5 W (I_C ≈ 0,41 A). S1 ouvert : blocage, la lampe s’éteint. Essayez RB = 2,2 kΩ : I_B est trop faible, Q1 reste en régime actif et la lampe éclaire faiblement.', es: 'S1 cerrado: I_B ≈ 9 mA, de sobra para saturar Q1 con una lámpara de 12 V / 5 W (I_C ≈ 0,41 A). S1 abierto: corte, la lámpara se apaga. Pruebe RB = 2,2 kΩ: I_B no alcanza, Q1 queda en activa y la lámpara apenas enciende.' },
      s: {
        c: [['vsource', 'Vin', 0, 9, 1, { V: 5 }], ['switch', 'S1', 2, 6, 0, { closed: true }], ['resistor', 'RB', 6, 6, 0, { R: 470 }], ['bjt', 'Q1', 10, 6, 0],
          ['lamp', 'LP1', 11, 2, 1, { Vn: 12, Pn: 5, look: 'lamp_bulb' }], ['vsource', 'VCC', 16, 6, 1, { V: 12 }],
          ['ground', '', 0, 11, 0], ['ground', '', 11, 8, 0], ['ground', '', 16, 8, 0]],
        w: [[[0, 7], [0, 6]], [[11, 0], [16, 0], [16, 4]]]
      }
    },
    mosswitch: {
      t: { en: 'MOSFET switching a lamp', fr: 'MOSFET commandant une lampe', es: 'MOSFET que enciende una lámpara' },
      d: { en: 'Switch model. S1 closed: V_GS = 5 V > V_th = 2 V, the channel is a 0.1 Ω switch (I_D ≈ 0.41 A, V_DS ≈ 41 mV). The gate draws no current: RG only carries the 50 µA of RGS. Open S1: RGS pulls the gate to 0 V and the MOSFET is off.', fr: 'Modèle interrupteur. S1 fermé : V_GS = 5 V > V_th = 2 V, le canal est un interrupteur de 0,1 Ω (I_D ≈ 0,41 A, V_DS ≈ 41 mV). La grille ne consomme pas de courant : RG ne porte que les 50 µA de RGS. S1 ouvert : RGS ramène la grille à 0 V et le MOSFET est bloqué.', es: 'Modelo interruptor. S1 cerrado: V_GS = 5 V > V_th = 2 V, el canal es una llave de 0,1 Ω (I_D ≈ 0,41 A, V_DS ≈ 41 mV). La compuerta no consume corriente: por RG solo pasan los 50 µA de RGS. S1 abierto: RGS lleva la compuerta a 0 V y el MOSFET se corta.' },
      s: {
        c: [['vsource', 'Vin', 0, 9, 1, { V: 5 }], ['switch', 'S1', 2, 6, 0, { closed: true }], ['resistor', 'RG', 6, 6, 0, { R: 100 }], ['mosfet', 'M1', 10, 6, 0, { Ron: 0.1 }],
          ['resistor', 'RGS', 8, 9, 1, { R: 100000 }], ['lamp', 'LP1', 11, 2, 1, { Vn: 12, Pn: 5, look: 'lamp_bulb' }], ['vsource', 'VCC', 19, 6, 1, { V: 12 }],
          ['ground', '', 0, 11, 0], ['ground', '', 8, 11, 0], ['ground', '', 11, 8, 0], ['ground', '', 19, 8, 0]],
        w: [[[0, 7], [0, 6]], [[8, 6], [8, 7]], [[11, 0], [19, 0], [19, 4]]]
      }
    },
    mosamp: {
      t: { en: 'MOSFET: common-source stage', fr: 'MOSFET : montage source commune', es: 'MOSFET: etapa fuente común' },
      d: { en: 'Square-law model, K = 1 mA/V², V_th = 2 V. VG = 3 V: I_D = K(V_GS − V_th)² = 1 mA, V_DS = 9.8 V, saturation (a current source). Raise VG: I_D grows with the square of V_GS − V_th, until V_DS < V_GS − V_th (ohmic). Try a DC sweep of V_DS against VG.', fr: 'Modèle quadratique, K = 1 mA/V², V_th = 2 V. VG = 3 V : I_D = K(V_GS − V_th)² = 1 mA, V_DS = 9,8 V, régime saturé (une source de courant). Augmentez VG : I_D croît comme le carré de V_GS − V_th, jusqu’à V_DS < V_GS − V_th (ohmique). Essayez un balayage DC de V_DS en fonction de VG.', es: 'Modelo cuadrático, K = 1 mA/V², V_th = 2 V. VG = 3 V: I_D = K(V_GS − V_th)² = 1 mA, V_DS = 9,8 V, saturación (una fuente de corriente). Suba VG: I_D crece con el cuadrado de V_GS − V_th, hasta que V_DS < V_GS − V_th (óhmica). Pruebe un barrido DC de V_DS en función de VG.' },
      s: {
        c: [['vsource', 'VG', 0, 9, 1, { V: 3 }], ['resistor', 'RG', 4, 6, 0, { R: 10000 }], ['mosfet', 'M1', 10, 6, 0, { model: 'sq', K: 0.001 }],
          ['resistor', 'RD', 11, 2, 1, { R: 2200 }], ['vsource', 'VDD', 19, 6, 1, { V: 12 }],
          ['ground', '', 0, 11, 0], ['ground', '', 11, 8, 0], ['ground', '', 19, 8, 0]],
        w: [[[0, 7], [0, 6], [2, 6]], [[6, 6], [8, 6]], [[11, 0], [19, 0], [19, 4]]]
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
          [[0, 8], [0, 14], [11, 14], [11, 13]], [[6, 12], [6, 14]]]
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
          [[0, 6], [0, 8], [18, 8], [18, 6]], [[8, 5], [8, 8]], [[11, 7], [11, 8]]]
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
        sw: { y: [['C1', 'v']], t: 1 }
      }
    },
    rcsquare: {
      t: { en: 'RC circuit with a square wave', fr: 'Circuit RC attaqué par un signal carré', es: 'Circuito RC con una onda cuadrada' },
      d: { en: 'Vin switches between 0 and 5 V at 100 Hz; τ = R1·C1 = 1 ms, so the capacitor has time to charge and discharge. Raise the frequency to 1 kHz, or R1 to 10 kΩ: it no longer has. Compare Transient and Steady state.', fr: 'Vin bascule entre 0 et 5 V à 100 Hz ; τ = R1·C1 = 1 ms : le condensateur a le temps de se charger et de se décharger. Montez la fréquence à 1 kHz, ou R1 à 10 kΩ : il ne l’a plus. Comparez Transitoire et Régime permanent.', es: 'Vin conmuta entre 0 y 5 V a 100 Hz; τ = R1·C1 = 1 ms: el capacitor tiene tiempo de cargarse y descargarse. Suba la frecuencia a 1 kHz, o R1 a 10 kΩ: ya no lo tiene. Compare Transitorio y Régimen permanente.' },
      s: {
        c: [['vsource', 'Vin', 0, 5, 1, { V: 5, wave: 'square', lo: 0, duty: 50, f: 100 }], ['resistor', 'R1', 4, 2, 0, { R: 1000 }],
          ['capacitor', 'C1', 8, 5, 1, { C: 1e-6 }], ['ground', '', 4, 9, 0]],
        w: [[[0, 3], [0, 2], [2, 2]], [[6, 2], [8, 2], [8, 3]], [[0, 7], [0, 9], [8, 9], [8, 7]]],
        sw: { y: [['Vin', 'v'], ['C1', 'v']], t: 1 }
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
        sw: { y: [['L1', 'i']], t: 1 }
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
        sw: { y: [['Vin', 'v'], ['RL', 'v']], t: 1 }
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
        sw: { y: [['Vin', 'v'], ['RL', 'v']], t: 1 }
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
        sw: { y: [['Vin', 'v'], ['RL', 'v']], t: 1 }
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
        sim: { tz: 7 }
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
        sim: { tz: 7 }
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
        sim: { ss: 1 }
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
        sim: { ss: 1 }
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
        sim: { tz: 7 }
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
          [[6, 3], [6, 9], [8, 9]], [[7, 6], [7, 11], [8, 11]], [[14, 12], [16, 12]], [[13, 4], [13, 14], [16, 14]], [[12, 10], [22, 10], [22, 11], [24, 11]], [[20, 13], [24, 13]], [[28, 12], [30, 12]]]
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
          [[18, 14], [19, 14], [19, 17], [20, 17]], [[18, 18], [20, 18]], [[18, 22], [19, 22], [19, 19], [20, 19]], [[24, 18], [26, 18]]]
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
          [[16, 3], [17, 3], [17, 6], [18, 6]], [[16, 11], [17, 11], [17, 8], [18, 8]], [[22, 7], [24, 7]]]
      }
    },
    dsub: {
      t: { en: 'Digital · Subtraction A − B in two’s complement', fr: 'Numérique · Soustraction A − B en complément à deux', es: 'Digital · Resta A − B en complemento a dos' },
      d: { en: 'A − B = A + (−B): the NEG block gives the two’s complement of B, the adder does the rest. The values are shown as signed numbers (the radix button: hex, unsigned, signed, binary). Try 3 − 5 = −2, or 7 − (−8): 4 bits only reach +7, the result overflows.', fr: 'A − B = A + (−B) : le bloc NEG donne le complément à deux de B, l’additionneur fait le reste. Les valeurs sont affichées en nombres signés (le bouton de base : hex, non signé, signé, binaire). Essayez 3 − 5 = −2, ou 7 − (−8) : 4 bits ne vont que jusqu’à +7, le résultat déborde.', es: 'A − B = A + (−B): el bloque NEG da el complemento a dos de B y el sumador hace el resto. Los valores se muestran con signo (el botón de base: hex, sin signo, con signo, binario). Pruebe 3 − 5 = −2, o 7 − (−8): con 4 bits solo se llega a +7, el resultado desborda.' },
      s: {
        kind: 'digital', radix: 'sdec',
        c: [['din', 'A', 4, 2, 0, { bits: 4, val: 3 }], ['din', 'B', 4, 8, 0, { bits: 4, val: 5 }], ['dneg', 'NEG1', 11, 8, 0], ['dadd', 'ADD1', 20, 6, 0], ['dout', 'S', 28, 5, 0, { bits: 4 }]],
        w: [[[6, 2], [15, 2], [15, 5], [17, 5]], [[6, 8], [8, 8]], [[14, 8], [15, 8], [15, 7], [17, 7]], [[23, 5], [26, 5]]]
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
          [[37, 3], [38, 3], [38, -1], [36, -1]], [[32, -1], [30, -1], [30, 3], [31, 3]], [[38, 3], [40, 3], [40, 9]]]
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
          [[15, 3], [15, 10]], [[25, 3], [25, 10]], [[35, 3], [35, 10]]]
      }
    },
    dsrlatch: {
      t: { en: 'Digital · SR latch from two NOR gates', fr: 'Numérique · Verrou SR à deux portes NOR', es: 'Digital · Latch SR con dos compuertas NOR' },
      d: { en: 'S = 1 sets Q, R = 1 resets it; with both at 0 the latch remembers.', fr: 'S = 1 met Q à 1, R = 1 le remet à 0 ; avec les deux à 0, le verrou mémorise.', es: 'S = 1 pone Q en 1, R = 1 lo vuelve a 0; con las dos en 0, el latch recuerda.' },
      s: {
        kind: 'digital',
        c: [['din', 'R', 2, 3, 0], ['din', 'S', 2, 13, 0], ['dnor', 'G1', 12, 4, 0], ['dnor', 'G2', 12, 12, 0], ['dout', 'Q', 22, 4, 0], ['dout', 'Qn', 22, 12, 0]],
        w: [[[4, 3], [10, 3]], [[4, 13], [10, 13]], [[14, 4], [20, 4]], [[14, 12], [20, 12]], [[16, 4], [16, 7], [8, 7], [8, 11], [10, 11]], [[16, 12], [16, 9], [9, 9], [9, 5], [10, 5]]]
      }
    },
    dcounter: {
      t: { en: 'Digital · Counter with load and its timing diagram', fr: 'Numérique · Compteur avec chargement et son chronogramme', es: 'Digital · Contador con carga y su cronograma' },
      d: { en: 'Play, or one clock edge per click; LOAD = 1 takes the number V at the next edge, RST clears.', fr: 'Lecture, ou un front d’horloge par clic ; LOAD = 1 prend le nombre V au front suivant, RST remet à 0.', es: 'Play, o un flanco de reloj por clic; LOAD = 1 toma el número V en el flanco siguiente, RST pone en 0.' },
      s: {
        kind: 'digital', chrono: 1,
        c: [['din', 'LOAD', 2, 2, 0], ['din', 'V', 2, 6, 0, { bits: 4, val: 9 }], ['dclk', 'CLK', 2, 11, 0], ['dbtn', 'RST', 2, 14, 0], ['dcnt', 'CNT1', 12, 5, 0], ['dout', 'Q', 22, 4, 0, { bits: 4 }]],
        w: [[[4, 2], [6, 2], [6, 4], [8, 4]], [[4, 6], [8, 6]], [[4, 11], [12, 11], [12, 9]], [[4, 14], [14, 14], [14, 9]], [[16, 4], [20, 4]]]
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
          [4, 35, 'ACC'], [21, 35, 'IS_NOT_ZERO'], [33, 35, 'IS_ZERO'], [45, 34, 'DI'], [45, 37, 'CLK'], [55, 34, 'RST']]
      }
    }
  });

  /* ---------- electrotechnics sheets (kind power): RMS values, powers, triangles ---------- */
  const PW = { kind: 'power', ac: { f: 50, V: 230, U: 400 } };
  Object.assign(L, {
    pwrl: {
      t: { en: 'AC power · Inductive load and its compensation', fr: 'Électrotechnique · Charge inductive et sa compensation', es: 'Electrotecnia · Carga inductiva y su compensación' },
      d: { en: 'A coil R = 8 Ω, X = 6 Ω on 230 V: cos φ = 0.8. Close S1: the capacitor supplies part of the reactive power, cos φ rises to about 0.95 and the line current falls, P does not change. The Triangles tab shows it (select the source).', fr: 'Une bobine R = 8 Ω, X = 6 Ω sur 230 V : cos φ = 0,8. Fermez S1 : le condensateur fournit une partie de la puissance réactive, cos φ monte vers 0,95 et le courant de ligne baisse, P ne change pas. L’onglet Triangles le montre (sélectionnez la source).', es: 'Una bobina R = 8 Ω, X = 6 Ω en 230 V: cos φ = 0,8. Cierre S1: el capacitor aporta parte de la potencia reactiva, cos φ sube a cerca de 0,95 y la corriente de línea baja, P no cambia. La pestaña Triángulos lo muestra (seleccione la fuente).' },
      s: Object.assign({
        c: [['acv', 'V1', 0, 1, 1, { Vrms: 230 }], ['resistor', 'R1', 10, -2, 1, { R: 8 }], ['inductor', 'L1', 10, 4, 1, { L: 0.0190986 }],
          ['switch', 'S1', 16, -6, 0, { closed: false }], ['capacitor', 'C1', 18, 1, 1, { C: 110e-6 }]],
        w: [[[0, -1], [0, -6], [10, -6], [10, -4]], [[10, 0], [10, 2]], [[10, -6], [14, -6]], [[18, -6], [18, -1]], [[10, 6], [10, 8], [0, 8], [0, 3]], [[18, 3], [18, 8], [10, 8]]]
      }, PW),
      show: { p: true }
    },
    pwres: {
      t: { en: 'AC power · RLC series resonance at 50 Hz', fr: 'Électrotechnique · Résonance RLC série à 50 Hz', es: 'Electrotecnia · Resonancia RLC serie a 50 Hz' },
      d: { en: 'R = 10 Ω, L = 0.1 H, C = 70 µF on 230 V. Change C (long press on it) up to 101 µF = 1/(ω²L): the current is largest, cos φ = 1, and the voltages across L and C, equal and opposite, are much higher than the 230 V of the source.', fr: 'R = 10 Ω, L = 0,1 H, C = 70 µF sur 230 V. Changez C (appui long dessus) jusqu’à 101 µF = 1/(ω²L) : le courant est maximal, cos φ = 1, et les tensions aux bornes de L et de C, égales et opposées, dépassent de loin les 230 V de la source.', es: 'R = 10 Ω, L = 0,1 H, C = 70 µF en 230 V. Cambie C (toque largo sobre él) hasta 101 µF = 1/(ω²L): la corriente es máxima, cos φ = 1, y las tensiones en L y en C, iguales y opuestas, superan con mucho los 230 V de la fuente.' },
      s: Object.assign({
        c: [['acv', 'V1', 0, 0, 1, { Vrms: 230 }], ['resistor', 'R1', 4, -4, 0, { R: 10 }], ['inductor', 'L1', 10, -4, 0, { L: 0.1 }], ['capacitor', 'C1', 14, 0, 1, { C: 70e-6 }]],
        w: [[[0, -2], [0, -4], [2, -4]], [[6, -4], [8, -4]], [[12, -4], [14, -4], [14, -2]], [[14, 2], [14, 4], [0, 4], [0, 2]]]
      }, PW)
    },
    pwstar: {
      t: { en: 'AC power · Balanced three-phase load in star', fr: 'Électrotechnique · Charge triphasée équilibrée en étoile', es: 'Electrotecnia · Carga trifásica equilibrada en estrella' },
      d: { en: '400 V network, three branches R = 40 Ω + X = 30 Ω in star with the neutral: each sees 230 V, I = 4.6 A, P = √3·U·I·cos φ = 2.56 kW, the neutral carries nothing. Compare with the same load in delta.', fr: 'Réseau 400 V, trois branches R = 40 Ω + X = 30 Ω en étoile avec le neutre : chacune voit 230 V, I = 4,6 A, P = √3·U·I·cos φ = 2,56 kW, le neutre ne porte rien. Comparez avec la même charge en triangle.', es: 'Red de 400 V, tres ramas R = 40 Ω + X = 30 Ω en estrella con el neutro: cada una ve 230 V, I = 4,6 A, P = √3·U·I·cos φ = 2,56 kW, el neutro no lleva nada. Compárelo con la misma carga en triángulo.' },
      s: Object.assign({
        c: [['src3', 'G1', 0, 0, 0], ['load3', 'Z1', 20, 0, 0, { conn: 'Y', zt: 'RL', R: 40, L: 0.0954930 }]],
        w: [[[3, -3], [17, -3]], [[3, -1], [17, -1]], [[3, 1], [17, 1]], [[3, 3], [17, 3]]]
      }, PW)
    },
    pwdelta: {
      t: { en: 'AC power · The same load in delta', fr: 'Électrotechnique · La même charge en triangle', es: 'Electrotecnia · La misma carga en triángulo' },
      d: { en: 'The same three branches R = 40 Ω + X = 30 Ω, now in delta: each sees 400 V instead of 230 V, so three times the power (7.68 kW) and a line current √3 times the branch current.', fr: 'Les mêmes trois branches R = 40 Ω + X = 30 Ω, maintenant en triangle : chacune voit 400 V au lieu de 230 V, donc trois fois la puissance (7,68 kW) et un courant de ligne √3 fois le courant de branche.', es: 'Las mismas tres ramas R = 40 Ω + X = 30 Ω, ahora en triángulo: cada una ve 400 V en lugar de 230 V, así que el triple de potencia (7,68 kW) y una corriente de línea √3 veces la de rama.' },
      s: Object.assign({
        c: [['src3', 'G1', 0, 0, 0], ['load3', 'Z1', 20, 0, 0, { conn: 'D', zt: 'RL', R: 40, L: 0.0954930 }]],
        w: [[[3, -3], [17, -3]], [[3, -1], [17, -1]], [[3, 1], [17, 1]]]
      }, PW)
    },
    pwunbal: {
      t: { en: 'AC power · Unbalanced star, with and without neutral', fr: 'Électrotechnique · Étoile déséquilibrée, avec et sans neutre', es: 'Electrotecnia · Estrella desequilibrada, con y sin neutro' },
      d: { en: 'Three resistors 50, 100 and 200 Ω in star. With the neutral (S1 closed) each one has its 230 V and the neutral carries the difference of the currents. Open S1: the star point moves, the voltages become unequal (the 200 Ω one gets the most).', fr: 'Trois résistances de 50, 100 et 200 Ω en étoile. Avec le neutre (S1 fermé) chacune a ses 230 V et le neutre porte la différence des courants. Ouvrez S1 : le point étoile se déplace, les tensions deviennent inégales (celle de 200 Ω reçoit le plus).', es: 'Tres resistencias de 50, 100 y 200 Ω en estrella. Con el neutro (S1 cerrado) cada una tiene sus 230 V y el neutro lleva la diferencia de las corrientes. Abra S1: el punto estrella se desplaza y las tensiones quedan desiguales (la de 200 Ω recibe más).' },
      s: Object.assign({
        c: [['src3', 'G1', 0, 0, 0], ['resistor', 'R1', 18, 4, 1, { R: 50 }], ['resistor', 'R2', 22, 4, 1, { R: 100 }], ['resistor', 'R3', 26, 4, 1, { R: 200 }],
          ['switch', 'S1', 12, 9, 0, { closed: true }]],
        w: [[[3, -3], [18, -3], [18, 2]], [[3, -1], [22, -1], [22, 2]], [[3, 1], [26, 1], [26, 2]], [[18, 6], [22, 6], [26, 6]],
          [[3, 3], [3, 9], [10, 9]], [[14, 9], [18, 9], [18, 6]]]
      }, PW)
    },
    pwcomp3: {
      t: { en: 'AC power · Three-phase compensation with a capacitor bank', fr: 'Électrotechnique · Compensation triphasée par une batterie de condensateurs', es: 'Electrotecnia · Compensación trifásica con una batería de condensadores' },
      d: { en: 'A 4 kW motor (cos φ 0.82) and a bank of 1.75 kvar: the power factor seen by the network rises to about 0.95. Set Qc of the bank to 0 to compare the line current; the Results tab gives the balance (Boucherot).', fr: 'Un moteur de 4 kW (cos φ 0,82) et une batterie de 1,75 kvar : le facteur de puissance vu par le réseau monte vers 0,95. Mettez le Qc de la batterie à 0 pour comparer le courant de ligne ; l’onglet Résultats donne le bilan (Boucherot).', es: 'Un motor de 4 kW (cos φ 0,82) y una batería de 1,75 kvar: el factor de potencia visto por la red sube a cerca de 0,95. Ponga el Qc de la batería en 0 para comparar la corriente de línea; la pestaña Resultados da el balance (Boucherot).' },
      s: Object.assign({
        c: [['src3', 'G1', 0, 0, 0, { conn: 'D' }], ['motor', 'M1', 20, 0, 0], ['bank3', 'B1', 30, 8, 0, { Qc: 1750 }]],
        w: [[[3, -3], [16, -3], [16, -2], [17, -2]], [[3, -1], [15, -1], [15, 0], [17, 0]], [[3, 1], [14, 1], [14, 2], [17, 2]],
          [[10, -3], [10, 6], [27, 6]], [[11, -1], [11, 8], [27, 8]], [[12, 1], [12, 10], [27, 10]]]
      }, PW),
      show: { p: true }
    },
    pwdrop: {
      t: { en: 'AC power · Voltage drop along a line', fr: 'Électrotechnique · Chute de tension dans une ligne', es: 'Electrotecnia · Caída de tensión en una línea' },
      d: { en: 'A load of 5 kW, cos φ 0.8 at the end of a line R = 0.5 Ω, X = 0.5 Ω: the voltmeter reads less than 230 V. ΔU ≈ (R·P + X·Q)/U. Change cos φ of the load, or its power, and watch the drop.', fr: 'Une charge de 5 kW, cos φ 0,8 au bout d’une ligne R = 0,5 Ω, X = 0,5 Ω : le voltmètre lit moins de 230 V. ΔU ≈ (R·P + X·Q)/U. Changez le cos φ de la charge, ou sa puissance, et regardez la chute.', es: 'Una carga de 5 kW, cos φ 0,8 al final de una línea R = 0,5 Ω, X = 0,5 Ω: el voltímetro lee menos de 230 V. ΔU ≈ (R·P + X·Q)/U. Cambie el cos φ de la carga, o su potencia, y mire la caída.' },
      s: Object.assign({
        c: [['acv', 'V1', 0, 0, 1, { Vrms: 230 }], ['resistor', 'Rl', 4, -4, 0, { R: 0.5 }], ['inductor', 'Ll', 10, -4, 0, { L: 0.00159155 }],
          ['plate1', 'Z1', 14, 0, 1, { Un: 230, Pn: 5000, cos: 0.8 }], ['voltmeter', 'VM1', 19, 0, 1]],
        w: [[[0, -2], [0, -4], [2, -4]], [[6, -4], [8, -4]], [[12, -4], [14, -4], [14, -2]], [[14, -4], [19, -4], [19, -2]], [[14, 2], [14, 4], [0, 4], [0, 2]], [[14, 4], [19, 4], [19, 2]]]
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
        sw: { y: [['Z1', 'i']], t: 1 }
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
