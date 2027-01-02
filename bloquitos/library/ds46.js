// Library « Bibliothèque DS 4.6 » of Bloquitos, published with the app (js/sub.js). Add or update a block: node tools/lib.js
(function (BQ) { BQ.library = BQ.library || {}; BQ.library.ds46 = {
 "name": {
  "fr": "Bibliothèque DS 4.6",
  "en": "DS 4.6 library",
  "es": "Biblioteca DS 4.6"
 },
 "away": true,
 "groups": [
  [
   "hidr",
   {
    "fr": "Hydraulique",
    "en": "Hydraulics",
    "es": "Hidráulica"
   }
  ],
  [
   "term",
   {
    "fr": "Thermique",
    "en": "Thermal",
    "es": "Térmica"
   }
  ],
  [
   "meca",
   {
    "fr": "Mécanique",
    "en": "Mechanics",
    "es": "Mecánica"
   }
  ],
  [
   "elec",
   {
    "fr": "Électrique",
    "en": "Electrical",
    "es": "Eléctrica"
   }
  ]
 ],
 "blocks": {
  "tank": {
   "name": {
    "fr": "Réservoir",
    "en": "Tank",
    "es": "Tanque"
   },
   "desc": {
    "fr": "Niveau d'un réservoir qui se vide par un orifice au fond (loi de Torricelli).",
    "en": "Level of a tank that empties through a hole in its bottom (Torricelli’s law).",
    "es": "Nivel de un tanque que se vacía por un orificio en el fondo (ley de Torricelli)."
   },
   "icon": "tank",
   "grp": "hidr",
   "v": "1",
   "nid": 60,
   "notes": [],
   "params": {
    "fr": "% Réservoir avec un orifice au fond\nS  = 0.5 [m²]     % section du réservoir\na  = 5 [cm²]      % section de l'orifice\nh0 = 1 [m]        % niveau au départ\ng  = 9.81 [m/s²]  % pesanteur",
    "en": "% Tank with a hole in its bottom\nS  = 0.5 [m²]     % section of the tank\na  = 5 [cm²]      % section of the hole\nh0 = 1 [m]        % level at the start\ng  = 9.81 [m/s²]  % gravity",
    "es": "% Tanque con un orificio en el fondo\nS  = 0.5 [m²]     % sección del tanque\na  = 5 [cm²]      % sección del orificio\nh0 = 1 [m]        % nivel al inicio\ng  = 9.81 [m/s²]  % gravedad"
   },
   "blocks": [
    { "type": "inp", "id": "i1", "x": 20, "y": 80, "flip": false, "name": "qe", "unit": "", "p": {} },
    { "type": "sum", "id": "i2", "x": 160, "y": 80, "flip": false, "name": "", "unit": "", "p": { "signs": "+-", "shape": "cercle" },
     "pos": [
      180,
      270
     ]
    },
    { "type": "gain", "id": "i3", "x": 250, "y": 80, "flip": false, "name": "", "unit": "", "p": { "k": "1/S" }
    },
    { "type": "integ", "id": "i4", "x": 360, "y": 80, "flip": false, "name": "h", "unit": "m", "p": { "x0": "h0", "lim": false, "lo": "0", "hi": "1", "reset": false, "rby": "f", "rv": "0" }
    },
    { "type": "fn", "id": "i5", "x": 270, "y": 190, "flip": true, "name": "qs", "unit": "L/s", "p": { "f": "a*sqrt(2*g*max(u, 0))", "n": "1" }
    },
    { "type": "outp", "id": "i6", "x": 500, "y": 80, "flip": false, "name": "h", "unit": "", "p": {} },
    { "type": "outp", "id": "i7", "x": 500, "y": 250, "flip": false, "name": "qs", "unit": "", "p": {} }
   ],
   "wires": [
    { "id": "i11", "from": [ "i1", 0 ], "to": [ "i2", 0 ] },
    { "id": "i12", "from": [ "i2", 0 ], "to": [ "i3", 0 ] },
    { "id": "i13", "from": [ "i3", 0 ], "to": [ "i4", 0 ] },
    { "id": "i14", "from": [ "i4", 0 ], "to": [ "i6", 0 ] },
    { "id": "i15", "from": [ "i4", 0 ], "to": [ "i5", 0 ] },
    { "id": "i16", "from": [ "i5", 0 ], "to": [ "i2", 1 ] },
    { "id": "i17", "from": [ "i5", 0 ], "to": [ "i7", 0 ] }
   ]
  },
  "headloss": {
   "name": {
    "fr": "Perte de charge",
    "en": "Pressure drop",
    "es": "Pérdida de carga"
   },
   "desc": {
    "fr": "Chute de pression dans un tube droit de section circulaire. Laminaire : f = 64/Re. Turbulent : formule de Swamee et Jain.",
    "en": "Pressure drop in a straight pipe of circular section. Laminar: f = 64/Re. Turbulent: Swamee and Jain formula.",
    "es": "Caída de presión en un tubo recto de sección circular. Laminar: f = 64/Re. Turbulento: fórmula de Swamee y Jain."
   },
   "icon": "pipe",
   "grp": "hidr",
   "v": "1",
   "nid": 60,
   "notes": [],
   "params": {
    "fr": "% Tube droit de section circulaire\nD   = 25 [mm]        % diamètre intérieur\nL   = 20 [m]         % longueur du tube\nε   = 0.05 [mm]      % rugosité\nρ   = 998 [kg/m³]    % masse volumique du fluide\nμ   = 0.001 [Pa·s]   % viscosité du fluide\n% Calculé à l'intérieur\nSc  = pi*D^2/4 [m²]  % section du tube",
    "en": "% Straight pipe of circular section\nD   = 25 [mm]        % inner diameter\nL   = 20 [m]         % length of the pipe\nε   = 0.05 [mm]      % roughness\nρ   = 998 [kg/m³]    % density of the fluid\nμ   = 0.001 [Pa·s]   % viscosity of the fluid\n% Computed inside\nSc  = pi*D^2/4 [m²]  % section of the pipe",
    "es": "% Tubo recto de sección circular\nD   = 25 [mm]        % diámetro interior\nL   = 20 [m]         % largo del tubo\nε   = 0.05 [mm]      % rugosidad\nρ   = 998 [kg/m³]    % densidad del fluido\nμ   = 0.001 [Pa·s]   % viscosidad del fluido\n% Calculado adentro\nSc  = pi*D^2/4 [m²]  % sección del tubo"
   },
   "blocks": [
    { "type": "inp", "id": "i1", "x": 20, "y": 80, "flip": false, "name": "qv", "unit": "", "p": {} },
    { "type": "gain", "id": "i2", "x": 150, "y": 80, "flip": false, "name": "v", "unit": "m/s", "p": { "k": "1/Sc" }
    },
    { "type": "fn", "id": "i3", "x": 280, "y": 0, "flip": false, "name": "Re", "unit": "", "p": { "f": "ρ*abs(u)*D/μ", "n": "1" }
    },
    { "type": "ifelse", "id": "i4", "x": 430, "y": 0, "flip": false, "name": "f", "unit": "", "p": { "n": "1", "pre": "", "m": "1", "c1": "u < 2300", "y1": "64/max(u, 1)", "c2": "", "y2": "", "c3": "", "y3": "", "els": "0.25/log10(ε/(3.7*D) + 5.74/u^0.9)^2" }
    },
    { "type": "fn", "id": "i5", "x": 580, "y": 60, "flip": false, "name": "Δp", "unit": "bar", "p": { "f": "u1*L/D*ρ*u2*abs(u2)/2", "n": "2" }
    },
    { "type": "outp", "id": "i6", "x": 750, "y": 70, "flip": false, "name": "Δp", "unit": "", "p": {} }
   ],
   "wires": [
    { "id": "i11", "from": [ "i1", 0 ], "to": [ "i2", 0 ] },
    { "id": "i12", "from": [ "i2", 0 ], "to": [ "i3", 0 ] },
    { "id": "i13", "from": [ "i3", 0 ], "to": [ "i4", 0 ] },
    { "id": "i14", "from": [ "i4", 0 ], "to": [ "i5", 0 ] },
    { "id": "i15", "from": [ "i2", 0 ], "to": [ "i5", 1 ] },
    { "id": "i16", "from": [ "i5", 0 ], "to": [ "i6", 0 ] }
   ]
  },
  "room": {
   "name": {
    "fr": "Local chauffé",
    "en": "Heated room",
    "es": "Local calefaccionado"
   },
   "desc": {
    "fr": "Température d'un local : une capacité C et une résistance R vers l'extérieur.",
    "en": "Temperature of a room: a heat capacity C and a resistance R to the outside.",
    "es": "Temperatura de un local: una capacidad C y una resistencia R hacia el exterior."
   },
   "icon": "house",
   "grp": "term",
   "v": "1",
   "nid": 60,
   "notes": [],
   "params": {
    "fr": "% Local avec une capacité thermique et une résistance\nC  = 2e6 [J/K]   % capacité thermique\nR  = 0.01 [K/W]  % résistance thermique vers l'extérieur\nT0 = 290 [K]     % température au départ",
    "en": "% Room with one heat capacity and one resistance\nC  = 2e6 [J/K]   % heat capacity\nR  = 0.01 [K/W]  % thermal resistance to the outside\nT0 = 290 [K]     % temperature at the start",
    "es": "% Local con una capacidad térmica y una resistencia\nC  = 2e6 [J/K]   % capacidad térmica\nR  = 0.01 [K/W]  % resistencia térmica hacia afuera\nT0 = 290 [K]     % temperatura al inicio"
   },
   "blocks": [
    { "type": "inp", "id": "i1", "x": 20, "y": 80, "flip": false, "name": "P", "unit": "", "p": {} },
    { "type": "inp", "id": "i2", "x": 20, "y": 190, "flip": false, "name": "Text", "unit": "", "p": {} },
    { "type": "sum", "id": "i3", "x": 170, "y": 80, "flip": false, "name": "", "unit": "", "p": { "signs": "+-", "shape": "cercle" },
     "pos": [
      180,
      270
     ]
    },
    { "type": "gain", "id": "i4", "x": 260, "y": 80, "flip": false, "name": "", "unit": "", "p": { "k": "1/C" }
    },
    { "type": "integ", "id": "i5", "x": 370, "y": 80, "flip": false, "name": "T", "unit": "K", "p": { "x0": "T0", "lim": false, "lo": "0", "hi": "1", "reset": false, "rby": "f", "rv": "0" }
    },
    { "type": "fn", "id": "i6", "x": 270, "y": 180, "flip": true, "name": "Pp", "unit": "W", "p": { "f": "(u1 - u2)/R", "n": "2" }
    },
    { "type": "outp", "id": "i7", "x": 520, "y": 80, "flip": false, "name": "T", "unit": "", "p": {} }
   ],
   "wires": [
    { "id": "i11", "from": [ "i1", 0 ], "to": [ "i3", 0 ] },
    { "id": "i12", "from": [ "i3", 0 ], "to": [ "i4", 0 ] },
    { "id": "i13", "from": [ "i4", 0 ], "to": [ "i5", 0 ] },
    { "id": "i14", "from": [ "i5", 0 ], "to": [ "i7", 0 ] },
    { "id": "i15", "from": [ "i5", 0 ], "to": [ "i6", 0 ] },
    { "id": "i16", "from": [ "i2", 0 ], "to": [ "i6", 1 ] },
    { "id": "i17", "from": [ "i6", 0 ], "to": [ "i3", 1 ] }
   ]
  },
  "mass": {
   "name": {
    "fr": "Masse et ressort",
    "en": "Mass and spring",
    "es": "Masa y resorte"
   },
   "desc": {
    "fr": "Masse avec un ressort et un amortisseur, poussée par une force F.",
    "en": "Mass with a spring and a damper, pushed by a force F.",
    "es": "Masa con resorte y amortiguador, empujada por una fuerza F."
   },
   "icon": "spring",
   "grp": "meca",
   "v": "1",
   "nid": 60,
   "notes": [],
   "params": {
    "fr": "% Masse, ressort et amortisseur\nm = 1 [kg]     % masse\nk = 40 [N/m]   % raideur du ressort\nc = 1 [N·s/m]  % amortissement",
    "en": "% Mass, spring and damper\nm = 1 [kg]     % mass\nk = 40 [N/m]   % stiffness of the spring\nc = 1 [N·s/m]  % damping",
    "es": "% Masa, resorte y amortiguador\nm = 1 [kg]     % masa\nk = 40 [N/m]   % rigidez del resorte\nc = 1 [N·s/m]  % amortiguamiento"
   },
   "blocks": [
    { "type": "inp", "id": "i1", "x": 20, "y": 80, "flip": false, "name": "F", "unit": "", "p": {} },
    { "type": "fn", "id": "i2", "x": 160, "y": 80, "flip": false, "name": "a", "unit": "m/s²", "p": { "f": "(u1 - c*u2 - k*u3)/m", "n": "3" }
    },
    { "type": "integ", "id": "i3", "x": 300, "y": 80, "flip": false, "name": "v", "unit": "m/s", "p": { "x0": "0", "lim": false, "lo": "0", "hi": "1", "reset": false, "rby": "f", "rv": "0" }
    },
    { "type": "integ", "id": "i4", "x": 420, "y": 80, "flip": false, "name": "x", "unit": "m", "p": { "x0": "0", "lim": false, "lo": "0", "hi": "1", "reset": false, "rby": "f", "rv": "0" }
    },
    { "type": "outp", "id": "i5", "x": 560, "y": 80, "flip": false, "name": "x", "unit": "", "p": {} },
    { "type": "outp", "id": "i6", "x": 560, "y": 170, "flip": false, "name": "v", "unit": "", "p": {} }
   ],
   "wires": [
    { "id": "i11", "from": [ "i1", 0 ], "to": [ "i2", 0 ] },
    { "id": "i12", "from": [ "i2", 0 ], "to": [ "i3", 0 ] },
    { "id": "i13", "from": [ "i3", 0 ], "to": [ "i4", 0 ] },
    { "id": "i14", "from": [ "i4", 0 ], "to": [ "i5", 0 ] },
    { "id": "i15", "from": [ "i3", 0 ], "to": [ "i2", 1 ] },
    { "id": "i16", "from": [ "i4", 0 ], "to": [ "i2", 2 ] },
    { "id": "i17", "from": [ "i3", 0 ], "to": [ "i6", 0 ] }
   ]
  },
  "rc": {
   "name": {
    "fr": "Circuit RC",
    "en": "RC circuit",
    "es": "Circuito RC"
   },
   "desc": {
    "fr": "Tension du condensateur dans un circuit RC série.",
    "en": "Voltage of the capacitor in a series RC circuit.",
    "es": "Tensión del condensador en un circuito RC serie."
   },
   "icon": "rc",
   "grp": "elec",
   "v": "1",
   "nid": 60,
   "notes": [],
   "params": {
    "fr": "% Circuit RC série\nR = 1 [kΩ]    % résistance\nC = 100 [µF]  % capacité",
    "en": "% Series RC circuit\nR = 1 [kΩ]    % resistance\nC = 100 [µF]  % capacitance",
    "es": "% Circuito RC serie\nR = 1 [kΩ]    % resistencia\nC = 100 [µF]  % capacidad"
   },
   "blocks": [
    { "type": "inp", "id": "i1", "x": 20, "y": 80, "flip": false, "name": "V", "unit": "", "p": {} },
    { "type": "sum", "id": "i2", "x": 160, "y": 80, "flip": false, "name": "", "unit": "", "p": { "signs": "+-", "shape": "cercle" },
     "pos": [
      180,
      270
     ]
    },
    { "type": "gain", "id": "i3", "x": 250, "y": 80, "flip": false, "name": "", "unit": "", "p": { "k": "1/(R*C)" }
    },
    { "type": "integ", "id": "i4", "x": 360, "y": 80, "flip": false, "name": "Vc", "unit": "V", "p": { "x0": "0", "lim": false, "lo": "0", "hi": "1", "reset": false, "rby": "f", "rv": "0" }
    },
    { "type": "outp", "id": "i5", "x": 500, "y": 80, "flip": false, "name": "Vc", "unit": "", "p": {} }
   ],
   "wires": [
    { "id": "i11", "from": [ "i1", 0 ], "to": [ "i2", 0 ] },
    { "id": "i12", "from": [ "i2", 0 ], "to": [ "i3", 0 ] },
    { "id": "i13", "from": [ "i3", 0 ], "to": [ "i4", 0 ] },
    { "id": "i14", "from": [ "i4", 0 ], "to": [ "i5", 0 ] },
    { "id": "i15", "from": [ "i4", 0 ], "to": [ "i2", 1 ] }
   ]
  }
 }
}; })(typeof window !== 'undefined' ? (window.BQ = window.BQ || {}) : globalThis.BQ);
