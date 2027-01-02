// Library « Blocs de Bloquitos » of Bloquitos, published with the app (js/sub.js). Add or update a block: node tools/lib.js
(function (BQ) { BQ.library = BQ.library || {}; BQ.library.std = {
 "name": {
  "fr": "Blocs de Bloquitos",
  "en": "Blocks of Bloquitos",
  "es": "Bloques de Bloquitos"
 },
 "hidden": true,
 "groups": [
  [
   "cont",
   {
    "fr": "Dynamique",
    "en": "Dynamics",
    "es": "Dinámica"
   }
  ],
  [
   "disc",
   {
    "fr": "Discret",
    "en": "Discrete",
    "es": "Discreto"
   }
  ]
 ],
 "blocks": {
  "pid": {
   "kind": "pid",
   "name": "PID",
   "desc": {
    "fr": "Correcteur PID. À l'entrée, l'erreur e (consigne moins mesure) ; à la sortie, la commande u. C'est une boîte : « Entrer » montre les blocs dont il est fait, et on peut les modifier.",
    "en": "PID controller. At the input, the error e (setpoint minus measurement); at the output, the command u. It is a box: “Open” shows the blocks it is made of, and they can be changed.",
    "es": "Controlador PID. A la entrada, el error e (consigna menos medición); a la salida, el mando u. Es una caja: «Entrar» muestra los bloques de los que está hecho, y se pueden modificar."
   },
   "icon": "pid",
   "grp": "cont",
   "v": "2",
   "nid": 130,
   "notes": [],
   "params": {
    "fr": "% PID continu\nKp = 1          % gain proportionnel\nKi = 1          % gain intégral (Kp/Ti)\nKd = 0.1        % gain dérivé (Kp·Td)\nTf = 0.01 [s]   % filtre de la dérivée\numin = -10      % limite basse de la sortie\numax = 10       % limite haute de la sortie\nTt = 1 [s]      % temps de retour de l'anti-windup",
    "en": "% Continuous PID\nKp = 1          % proportional gain\nKi = 1          % integral gain (Kp/Ti)\nKd = 0.1        % derivative gain (Kp·Td)\nTf = 0.01 [s]   % filter of the derivative\numin = -10      % lower limit of the output\numax = 10       % upper limit of the output\nTt = 1 [s]      % tracking time of the anti-windup",
    "es": "% PID continuo\nKp = 1          % ganancia proporcional\nKi = 1          % ganancia integral (Kp/Ti)\nKd = 0.1        % ganancia derivativa (Kp·Td)\nTf = 0.01 [s]   % filtro de la derivada\numin = -10      % límite inferior de la salida\numax = 10       % límite superior de la salida\nTt = 1 [s]      % tiempo de retorno del anti-windup"
   },
   "blocks": [
    { "type": "inp", "id": "i1", "x": 20, "y": 180, "flip": false, "name": "e", "unit": "", "p": {} },
    { "type": "gain", "id": "i2", "x": 340, "y": 60, "flip": false, "name": "P", "unit": "", "p": { "k": "Kp" }
    },
    { "type": "gain", "id": "i6", "x": 160, "y": 180, "flip": false, "name": "", "unit": "", "p": { "k": "Kd" }
    },
    { "type": "sum", "id": "i7", "x": 260, "y": 180, "flip": false, "name": "", "unit": "", "p": { "signs": "+-", "shape": "cercle" },
     "pos": [
      180,
      270
     ]
    },
    { "type": "gain", "id": "i8", "x": 340, "y": 180, "flip": false, "name": "D", "unit": "", "p": { "k": "1/Tf" }
    },
    { "type": "integ", "id": "i9", "x": 340, "y": 270, "flip": true, "name": "", "unit": "", "p": { "x0": "0", "lim": false, "lo": "0", "hi": "1", "reset": false, "rby": "f", "rv": "0", "rest": false, "reps": "1e-3" }
    },
    { "type": "gain", "id": "i3", "x": 160, "y": 380, "flip": false, "name": "", "unit": "", "p": { "k": "Ki" }
    },
    { "type": "sum", "id": "i4", "x": 260, "y": 380, "flip": false, "name": "", "unit": "", "p": { "signs": "++", "shape": "cercle" },
     "pos": [
      180,
      270
     ]
    },
    { "type": "integ", "id": "i5", "x": 340, "y": 380, "flip": false, "name": "I", "unit": "", "p": { "x0": "0", "lim": false, "lo": "0", "hi": "1", "reset": false, "rby": "f", "rv": "0", "rest": false, "reps": "1e-3" }
    },
    { "type": "sum", "id": "i10", "x": 500, "y": 160, "flip": false, "name": "v", "unit": "", "p": { "signs": "+++", "shape": "rect" }
    },
    { "type": "sat", "id": "i11", "x": 620, "y": 180, "flip": false, "name": "u", "unit": "", "p": { "hi": "umax", "lo": "umin", "sym": false }
    },
    { "type": "sum", "id": "i12", "x": 560, "y": 460, "flip": true, "name": "", "unit": "", "p": { "signs": "+-", "shape": "cercle" },
     "pos": [
      180,
      90
     ]
    },
    { "type": "gain", "id": "i13", "x": 340, "y": 460, "flip": true, "name": "", "unit": "", "p": { "k": "1/Tt" }
    },
    { "type": "outp", "id": "i14", "x": 760, "y": 180, "flip": false, "name": "u", "unit": "", "p": {} }
   ],
   "wires": [
    { "id": "i100", "from": [ "i1", 0 ], "to": [ "i2", 0 ], "via": [ 120 ] },
    { "id": "i101", "from": [ "i1", 0 ], "to": [ "i3", 0 ], "via": [ 120 ] },
    { "id": "i102", "from": [ "i1", 0 ], "to": [ "i6", 0 ] },
    { "id": "i103", "from": [ "i3", 0 ], "to": [ "i4", 0 ] },
    { "id": "i104", "from": [ "i4", 0 ], "to": [ "i5", 0 ] },
    { "id": "i105", "from": [ "i6", 0 ], "to": [ "i7", 0 ] },
    { "id": "i106", "from": [ "i7", 0 ], "to": [ "i8", 0 ] },
    { "id": "i107", "from": [ "i8", 0 ], "to": [ "i9", 0 ] },
    { "id": "i108", "from": [ "i9", 0 ], "to": [ "i7", 1 ] },
    { "id": "i109", "from": [ "i2", 0 ], "to": [ "i10", 0 ], "via": [ 470 ] },
    { "id": "i110", "from": [ "i8", 0 ], "to": [ "i10", 1 ] },
    { "id": "i111", "from": [ "i5", 0 ], "to": [ "i10", 2 ], "via": [ 470 ] },
    { "id": "i112", "from": [ "i10", 0 ], "to": [ "i11", 0 ] },
    { "id": "i113", "from": [ "i11", 0 ], "to": [ "i14", 0 ] },
    { "id": "i114", "from": [ "i11", 0 ], "to": [ "i12", 0 ] },
    { "id": "i115", "from": [ "i10", 0 ], "to": [ "i12", 1 ] },
    { "id": "i116", "from": [ "i12", 0 ], "to": [ "i13", 0 ] },
    { "id": "i117", "from": [ "i13", 0 ], "to": [ "i4", 1 ] }
   ]
  },
  "pidz": {
   "kind": "pidz",
   "name": {
    "fr": "PID numérique",
    "en": "Digital PID",
    "es": "PID digital"
   },
   "desc": {
    "fr": "Correcteur PID numérique : il lit l'erreur e à chaque instant k·Ts et garde sa commande u jusqu'au suivant, comme un microcontrôleur. C'est une boîte : « Entrer » montre ses blocs, avec des retards z⁻¹ au lieu d'intégrateurs, et on peut les modifier.",
    "en": "Digital PID controller: it reads the error e at each instant k·Ts and holds its command u until the next one, like a microcontroller. It is a box: “Open” shows its blocks, with z⁻¹ delays instead of integrators, and they can be changed.",
    "es": "Controlador PID digital: lee el error e en cada instante k·Ts y mantiene su mando u hasta el siguiente, como un microcontrolador. Es una caja: «Entrar» muestra sus bloques, con retardos z⁻¹ en lugar de integradores, y se pueden modificar."
   },
   "icon": "pidz",
   "grp": "disc",
   "v": "2",
   "nid": 130,
   "notes": [],
   "params": {
    "fr": "% PID numérique\nKp = 1          % gain proportionnel\nKi = 1          % gain intégral (Kp/Ti)\nKd = 0.1        % gain dérivé (Kp·Td)\nTf = 0 [s]      % filtre de la dérivée\numin = -10      % limite basse de la sortie\numax = 10       % limite haute de la sortie\nTt = 1 [s]      % temps de retour de l'anti-windup\nTs = 0.1 [s]    % période d'échantillonnage : celle de la simulation",
    "en": "% Digital PID\nKp = 1          % proportional gain\nKi = 1          % integral gain (Kp/Ti)\nKd = 0.1        % derivative gain (Kp·Td)\nTf = 0 [s]      % filter of the derivative\numin = -10      % lower limit of the output\numax = 10       % upper limit of the output\nTt = 1 [s]      % tracking time of the anti-windup\nTs = 0.1 [s]    % sampling period: that of the simulation",
    "es": "% PID digital\nKp = 1          % ganancia proporcional\nKi = 1          % ganancia integral (Kp/Ti)\nKd = 0.1        % ganancia derivativa (Kp·Td)\nTf = 0 [s]      % filtro de la derivada\numin = -10      % límite inferior de la salida\numax = 10       % límite superior de la salida\nTt = 1 [s]      % tiempo de retorno del anti-windup\nTs = 0.1 [s]    % período de muestreo: el de la simulación"
   },
   "blocks": [
    { "type": "inp", "id": "i1", "x": 20, "y": 180, "flip": false, "name": "e", "unit": "", "p": {} },
    { "type": "zoh", "id": "i2", "x": 130, "y": 180, "flip": false, "name": "e_k", "unit": "", "p": {} },
    { "type": "gain", "id": "i3", "x": 430, "y": 60, "flip": false, "name": "P", "unit": "", "p": { "k": "Kp" }
    },
    { "type": "delay", "id": "i8", "x": 260, "y": 270, "flip": false, "name": "", "unit": "", "p": { "n": "1", "y0": "0" }
    },
    { "type": "sum", "id": "i9", "x": 340, "y": 180, "flip": false, "name": "", "unit": "", "p": { "signs": "+-", "shape": "cercle" },
     "pos": [
      180,
      270
     ]
    },
    { "type": "gain", "id": "i10", "x": 420, "y": 180, "flip": false, "name": "", "unit": "", "p": { "k": "Kd/(Tf+Ts)" }
    },
    { "type": "sum", "id": "i11", "x": 560, "y": 180, "flip": false, "name": "D", "unit": "", "p": { "signs": "++", "shape": "cercle" },
     "pos": [
      180,
      270
     ]
    },
    { "type": "delay", "id": "i12", "x": 740, "y": 270, "flip": true, "name": "", "unit": "", "p": { "n": "1", "y0": "0" }
    },
    { "type": "gain", "id": "i13", "x": 610, "y": 270, "flip": true, "name": "", "unit": "", "p": { "k": "Tf/(Tf+Ts)" }
    },
    { "type": "gain", "id": "i4", "x": 430, "y": 380, "flip": false, "name": "", "unit": "", "p": { "k": "Ki*Ts" }
    },
    { "type": "sum", "id": "i5", "x": 560, "y": 380, "flip": false, "name": "I", "unit": "", "p": { "signs": "++", "shape": "cercle" },
     "pos": [
      180,
      270
     ]
    },
    { "type": "delay", "id": "i6", "x": 620, "y": 460, "flip": true, "name": "", "unit": "", "p": { "n": "1", "y0": "0" }
    },
    { "type": "sum", "id": "i7", "x": 720, "y": 460, "flip": true, "name": "", "unit": "", "p": { "signs": "++", "shape": "cercle" },
     "pos": [
      90,
      180
     ]
    },
    { "type": "sum", "id": "i14", "x": 890, "y": 160, "flip": false, "name": "v", "unit": "", "p": { "signs": "+++", "shape": "rect" }
    },
    { "type": "sat", "id": "i15", "x": 1010, "y": 180, "flip": false, "name": "u", "unit": "", "p": { "hi": "umax", "lo": "umin", "sym": false }
    },
    { "type": "sum", "id": "i16", "x": 950, "y": 460, "flip": true, "name": "", "unit": "", "p": { "signs": "+-", "shape": "cercle" },
     "pos": [
      180,
      90
     ]
    },
    { "type": "gain", "id": "i17", "x": 790, "y": 460, "flip": true, "name": "", "unit": "", "p": { "k": "Ts/Tt" }
    },
    { "type": "outp", "id": "i18", "x": 1150, "y": 180, "flip": false, "name": "u", "unit": "", "p": {} }
   ],
   "wires": [
    { "id": "i100", "from": [ "i1", 0 ], "to": [ "i2", 0 ] },
    { "id": "i101", "from": [ "i2", 0 ], "to": [ "i3", 0 ], "via": [ 220 ] },
    { "id": "i102", "from": [ "i2", 0 ], "to": [ "i4", 0 ], "via": [ 220 ] },
    { "id": "i103", "from": [ "i2", 0 ], "to": [ "i8", 0 ], "via": [ 220 ] },
    { "id": "i104", "from": [ "i2", 0 ], "to": [ "i9", 0 ] },
    { "id": "i105", "from": [ "i4", 0 ], "to": [ "i5", 0 ] },
    { "id": "i106", "from": [ "i5", 0 ], "to": [ "i7", 0 ] },
    { "id": "i107", "from": [ "i17", 0 ], "to": [ "i7", 1 ] },
    { "id": "i108", "from": [ "i7", 0 ], "to": [ "i6", 0 ] },
    { "id": "i109", "from": [ "i6", 0 ], "to": [ "i5", 1 ] },
    { "id": "i110", "from": [ "i8", 0 ], "to": [ "i9", 1 ] },
    { "id": "i111", "from": [ "i9", 0 ], "to": [ "i10", 0 ] },
    { "id": "i112", "from": [ "i10", 0 ], "to": [ "i11", 0 ] },
    { "id": "i113", "from": [ "i11", 0 ], "to": [ "i12", 0 ] },
    { "id": "i114", "from": [ "i12", 0 ], "to": [ "i13", 0 ] },
    { "id": "i115", "from": [ "i13", 0 ], "to": [ "i11", 1 ] },
    { "id": "i116", "from": [ "i3", 0 ], "to": [ "i14", 0 ], "via": [ 860 ] },
    { "id": "i117", "from": [ "i11", 0 ], "to": [ "i14", 1 ] },
    { "id": "i118", "from": [ "i5", 0 ], "to": [ "i14", 2 ], "via": [ 860 ] },
    { "id": "i119", "from": [ "i14", 0 ], "to": [ "i15", 0 ] },
    { "id": "i120", "from": [ "i15", 0 ], "to": [ "i18", 0 ] },
    { "id": "i121", "from": [ "i15", 0 ], "to": [ "i16", 0 ] },
    { "id": "i122", "from": [ "i14", 0 ], "to": [ "i16", 1 ] },
    { "id": "i123", "from": [ "i16", 0 ], "to": [ "i17", 0 ] }
   ]
  }
 }
}; })(typeof window !== 'undefined' ? (window.BQ = window.BQ || {}) : globalThis.BQ);
