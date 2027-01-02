/* Units: catalogue by domain, parser of compound units (N·s/m, W/(m²·K), m3/h, µF, tr/min…), SI dimension of
 * every unit, and the search used by every unit field (symbol, name or quantity, in French, English and Spanish).
 * A unit is { d: [m, kg, s, A, K, mol, cd] exponents, f: factor to SI }. °C counts as K (no offset: the app
 * never converts a temperature, it only checks the dimension). */
(function (root) {
  'use strict';
  const BQ = root.BQ = root.BQ || {};
  const D0 = [0, 0, 0, 0, 0, 0, 0];
  const dim = (a) => { const d = D0.slice(); a.forEach((x, i) => { d[i] = x; }); return d; };
  const BASE = {
    m: { d: dim([1]), f: 1 }, g: { d: dim([0, 1]), f: 1e-3 }, kg: { d: dim([0, 1]), f: 1 }, t: { d: dim([0, 1]), f: 1e3 },
    s: { d: dim([0, 0, 1]), f: 1 }, min: { d: dim([0, 0, 1]), f: 60 }, h: { d: dim([0, 0, 1]), f: 3600 }, j: { d: dim([0, 0, 1]), f: 86400 },
    Hz: { d: dim([0, 0, -1]), f: 1 }, N: { d: dim([1, 1, -2]), f: 1 }, J: { d: dim([2, 1, -2]), f: 1 }, Wh: { d: dim([2, 1, -2]), f: 3600 },
    cal: { d: dim([2, 1, -2]), f: 4.184 }, W: { d: dim([2, 1, -3]), f: 1 }, Pa: { d: dim([-1, 1, -2]), f: 1 }, bar: { d: dim([-1, 1, -2]), f: 1e5 },
    atm: { d: dim([-1, 1, -2]), f: 101325 }, mmHg: { d: dim([-1, 1, -2]), f: 133.322 }, V: { d: dim([2, 1, -3, -1]), f: 1 }, A: { d: dim([0, 0, 0, 1]), f: 1 },
    'Ω': { d: dim([2, 1, -3, -2]), f: 1 }, ohm: { d: dim([2, 1, -3, -2]), f: 1 }, F: { d: dim([-2, -1, 4, 2]), f: 1 }, H: { d: dim([2, 1, -2, -2]), f: 1 },
    C: { d: dim([0, 0, 1, 1]), f: 1 }, Ah: { d: dim([0, 0, 1, 1]), f: 3600 }, S: { d: dim([-2, -1, 3, 2]), f: 1 }, T: { d: dim([0, 1, -2, -1]), f: 1 },
    Wb: { d: dim([2, 1, -2, -1]), f: 1 }, K: { d: dim([0, 0, 0, 0, 1]), f: 1 }, '°C': { d: dim([0, 0, 0, 0, 1]), f: 1 }, mol: { d: dim([0, 0, 0, 0, 0, 1]), f: 1 },
    cd: { d: dim([0, 0, 0, 0, 0, 0, 1]), f: 1 }, rad: { d: D0, f: 1 }, '°': { d: D0, f: Math.PI / 180 }, deg: { d: D0, f: Math.PI / 180 },
    tr: { d: D0, f: 2 * Math.PI }, rev: { d: D0, f: 2 * Math.PI }, rpm: { d: dim([0, 0, -1]), f: 2 * Math.PI / 60 }, '%': { d: D0, f: 0.01 },
    dB: { d: D0, f: 1 }, bool: { d: D0, f: 1 }, l: { d: dim([3]), f: 1e-3 }, L: { d: dim([3]), f: 1e-3 },
  };
  const PREF = { 'µ': 1e-6, 'μ': 1e-6, u: 1e-6, n: 1e-9, p: 1e-12, m: 1e-3, c: 1e-2, d: 1e-1, h: 1e2, k: 1e3, M: 1e6, G: 1e9 };
  const NOPREF = new Set(['min', 'h', 'j', '°C', '°', 'deg', 'tr', 'rev', 'rpm', '%', 'dB', 'kg', 't', 'atm', 'mmHg', 'cal', 'rad', 'bool']);
  function lookup(tok) {
    if (BASE[tok]) return BASE[tok];
    for (const p in PREF) {
      if (tok.length > p.length && tok.startsWith(p)) {
        const b = tok.slice(p.length);
        if (BASE[b] && !NOPREF.has(b)) return { d: BASE[b].d, f: BASE[b].f * PREF[p] };
      }
    }
    if (tok === 'mrad') return { d: D0, f: 1e-3 };
    return null;
  }
  /** parse('N·s/m') -> { d, f } or { err: 'unknown' | 'syntax' | 'empty', bad } */
  function parse(src) {
    let s = String(src == null ? '' : src).trim();
    if (!s) return { err: 'empty', bad: '' };
    if (s === '1' || s === '-') return { d: D0, f: 1 };
    s = s.replace(/[·.*×]/g, '*').replace(/[⁻⁰¹²³⁴⁵⁶⁷⁸⁹]+/g, (q) => '^' + q.replace(/./g, (c) => '-0123456789'['⁻⁰¹²³⁴⁵⁶⁷⁸⁹'.indexOf(c)]))
      .replace(/([A-Za-zµμΩ])(-?\d)/g, '$1^$2').replace(/\s+/g, '');
    const toks = s.match(/[A-Za-zµμΩ°%]+|\^-?\d+|\d+|[*/()]/g) || [];
    if (toks.join('') !== s) return { err: 'syntax', bad: src };
    let p = 0;
    const mul = (a, b, sg) => ({ d: a.d.map((x, i) => x + sg * b.d[i]), f: sg > 0 ? a.f * b.f : a.f / b.f });
    function expr() {
      let a = factor();
      if (a.err) return a;
      while (toks[p] === '*' || toks[p] === '/') { const op = toks[p++]; const b = factor(); if (b.err) return b; a = mul(a, b, op === '*' ? 1 : -1); }
      return a;
    }
    function factor() {
      const t = toks[p++];
      let a;
      if (t === '(') { a = expr(); if (a.err) return a; if (toks[p++] !== ')') return { err: 'syntax', bad: src }; }
      else if (t && /^\d+$/.test(t)) a = { d: D0, f: +t };
      else if (t && /^[A-Za-zµμΩ°%]/.test(t)) { a = lookup(t); if (!a) return { err: 'unknown', bad: t }; }
      else return { err: 'syntax', bad: src };
      if (toks[p] && toks[p][0] === '^') { const n = +toks[p++].slice(1); a = { d: a.d.map((x) => x * n), f: Math.pow(a.f, n) }; }
      return a;
    }
    const r = expr();
    if (r.err) return r;
    if (p < toks.length) return { err: 'syntax', bad: src };
    return r;
  }
  const DNAME = {
    '1,0,0,0,0,0,0': 'm', '0,1,0,0,0,0,0': 'kg', '0,0,1,0,0,0,0': 's', '0,0,-1,0,0,0,0': 's⁻¹', '0,0,-2,0,0,0,0': 's⁻²',
    '1,1,-2,0,0,0,0': 'N', '0,1,-2,0,0,0,0': 'N/m', '0,1,-1,0,0,0,0': 'kg/s', '1,0,-1,0,0,0,0': 'm/s', '1,0,-2,0,0,0,0': 'm/s²',
    '2,1,-2,0,0,0,0': 'J', '2,1,-3,0,0,0,0': 'W', '0,-1,0,0,0,0,0': 'kg⁻¹', '-1,1,-2,0,0,0,0': 'Pa', '2,1,-3,-1,0,0,0': 'V',
    '0,0,0,1,0,0,0': 'A', '2,1,-3,-2,0,0,0': 'Ω', '0,0,0,0,1,0,0': 'K', '2,1,0,0,0,0,0': 'kg·m²', '-1,0,0,0,0,0,0': 'm⁻¹', '3,0,0,0,0,0,0': 'm³',
    '2,0,0,0,0,0,0': 'm²', '3,0,-1,0,0,0,0': 'm³/s', '2,1,-2,0,-1,0,0': 'J/K', '2,1,-3,0,-1,0,0': 'W/K', '-2,-1,3,0,1,0,0': 'K/W',
    '-2,-1,4,2,0,0,0': 'F', '2,1,-2,-2,0,0,0': 'H', '0,0,1,1,0,0,0': 'C', '2,1,-1,0,0,0,0': 'N·m·s', '0,0,0,0,1,0,-0': 'K',
    '-2,-1,3,2,0,0,0': 'S', '0,0,-1,0,1,0,0': 'K/s', '2,0,-2,0,-1,0,0': 'J/(kg·K)', '0,1,-3,0,-1,0,0': 'W/(m²·K)', '1,1,-3,0,-1,0,0': 'W/(m·K)', '-3,1,0,0,0,0,0': 'kg/m³',
  };
  const SUP = { '-': '⁻', 0: '⁰', 1: '¹', 2: '²', 3: '³', 4: '⁴', 5: '⁵', 6: '⁶', 7: '⁷', 8: '⁸', 9: '⁹', '.': '·' };
  /** dimension vector -> a readable SI unit ('' when dimensionless) */
  function dimStr(d) {
    const r = d.map((x) => Math.round(x * 1000) / 1000 || 0);
    if (r.every((x) => x === 0)) return '';
    const key = r.join(',');
    if (DNAME[key]) return DNAME[key];
    // the inverse of a named unit (1/F, 1/H, 1/C): that unit to the power −1, as s⁻¹, m⁻¹, kg⁻¹ are
    { const nm = DNAME[r.map((x) => -x || 0).join(',')]; if (nm && !/[\/⁻(·²³]/.test(nm)) return nm + '⁻¹'; }
    // a named unit per second, or times a second (V/s, N·s, Pa/s, W·s…) reads better than its base units
    for (const n of [1, -1, 2]) { const q = r.slice(); q[2] += n; const nm = DNAME[q.join(',')]; if (nm && !/[\/⁻(]/.test(nm)) return n === 1 ? nm + '/s' : n === 2 ? nm + '/s²' : nm + '·s'; }
    // … and under a fraction: 1/(V·s), s/V, s²/V
    for (const n of [-1, 1, 2]) { const q = r.map((x) => -x || 0); q[2] += n; const nm = DNAME[q.join(',')]; if (nm && !/[\/⁻(·²³]/.test(nm)) return n === -1 ? '1/(' + nm + '·s)' : (n === 2 ? 's²/' : 's/') + nm; }
    const B = ['m', 'kg', 's', 'A', 'K', 'mol', 'cd'];
    const pos = [], neg = [];
    r.forEach((x, i) => { if (x > 0) pos.push(B[i] + (x === 1 ? '' : String(x).replace(/./g, (c) => SUP[c] || c))); if (x < 0) neg.push(B[i] + (x === -1 ? '' : String(-x).replace(/./g, (c) => SUP[c] || c))); });
    if (!neg.length) return pos.join('·');
    return (pos.join('·') || '1') + '/' + (neg.length > 1 ? '(' + neg.join('·') + ')' : neg[0]);
  }

  // symbol | name fr | en | es | quantity fr | en | es | domain  (en, es: empty = as in French)
  const RAW = `
m|mètre|metre|metro|longueur, position|length, position|longitud, posición|meca
mm|millimètre|millimetre|milímetro|longueur|length|longitud|meca
cm|centimètre|centimetre|centímetro|longueur|length|longitud|meca
km|kilomètre|kilometre|kilómetro|longueur|length|longitud|meca
µm|micromètre|micrometre|micrómetro|longueur|length|longitud|meca
m/s|mètre par seconde|metre per second|metro por segundo|vitesse|speed, velocity|velocidad|meca
km/h|kilomètre par heure|kilometre per hour|kilómetro por hora|vitesse|speed|velocidad|meca
m/s²|mètre par seconde carrée|metre per second squared|metro por segundo al cuadrado|accélération|acceleration|aceleración|meca
kg|kilogramme|kilogram|kilogramo|masse|mass|masa|meca
g|gramme|gram|gramo|masse|mass|masa|meca
t|tonne|tonne|tonelada|masse|mass|masa|meca
N|newton|||force|force|fuerza|meca
kN|kilonewton|||force|force|fuerza|meca
N/m|newton par mètre|newton per metre|newton por metro|raideur|stiffness|rigidez|meca
N·s/m|newton-seconde par mètre|newton second per metre|newton segundo por metro|frottement visqueux, amortissement|viscous friction, damping|rozamiento viscoso, amortiguamiento|meca
kg/s|kilogramme par seconde|kilogram per second|kilogramo por segundo|débit massique, amortissement|mass flow, damping|caudal másico, amortiguamiento|meca
J|joule|||énergie, travail|energy, work|energía, trabajo|meca
kJ|kilojoule|||énergie|energy|energía|meca
W|watt|||puissance|power|potencia|meca
kW|kilowatt|||puissance|power|potencia|meca
Wh|wattheure|watt-hour|vatio-hora|énergie|energy|energía|elec
kWh|kilowattheure|kilowatt-hour|kilovatio-hora|énergie|energy|energía|elec
m²|mètre carré|square metre|metro cuadrado|surface, section|area, cross-section|superficie, sección|meca
m³|mètre cube|cubic metre|metro cúbico|volume|volume|volumen|fluid
kg/m³|kilogramme par mètre cube|kilogram per cubic metre|kilogramo por metro cúbico|masse volumique|density|densidad|fluid
rad|radian||radián|angle|angle|ángulo|rot
°|degré|degree|grado|angle|angle|ángulo|rot
tr|tour|turn|vuelta|angle|angle|ángulo|rot
rad/s|radian par seconde|radian per second|radián por segundo|pulsation, vitesse angulaire|angular frequency, angular speed|pulsación, velocidad angular|rot
tr/min|tour par minute|revolution per minute|vuelta por minuto|vitesse de rotation|rotation speed|velocidad de rotación|rot
rad/s²|radian par seconde carrée|radian per second squared|radián por segundo al cuadrado|accélération angulaire|angular acceleration|aceleración angular|rot
N·m|newton-mètre|newton metre|newton metro|couple, moment|torque|par, momento|rot
kg·m²|kilogramme-mètre carré|kilogram square metre|kilogramo metro cuadrado|moment d'inertie|moment of inertia|momento de inercia|rot
N·m/rad|newton-mètre par radian|newton metre per radian|newton metro por radián|raideur en torsion|torsional stiffness|rigidez torsional|rot
N·m·s/rad|newton-mètre-seconde par radian|newton metre second per radian|newton metro segundo por radián|frottement visqueux en rotation|rotational viscous friction|rozamiento viscoso en rotación|rot
K|kelvin|||température|temperature|temperatura|therm
°C|degré Celsius|degree Celsius|grado Celsius|température|temperature|temperatura|therm
J/K|joule par kelvin|joule per kelvin|joule por kelvin|capacité thermique|heat capacity|capacidad térmica|therm
W/K|watt par kelvin|watt per kelvin|vatio por kelvin|conductance thermique|thermal conductance|conductancia térmica|therm
K/W|kelvin par watt|kelvin per watt|kelvin por vatio|résistance thermique|thermal resistance|resistencia térmica|therm
J/(kg·K)|joule par kilogramme-kelvin|joule per kilogram kelvin|joule por kilogramo kelvin|capacité thermique massique|specific heat capacity|calor específico|therm
W/(m·K)|watt par mètre-kelvin|watt per metre kelvin|vatio por metro kelvin|conductivité thermique|thermal conductivity|conductividad térmica|therm
W/(m²·K)|watt par mètre carré-kelvin|watt per square metre kelvin|vatio por metro cuadrado kelvin|coefficient d'échange|heat transfer coefficient|coeficiente de intercambio|therm
W/m²|watt par mètre carré|watt per square metre|vatio por metro cuadrado|flux thermique, éclairement|heat flux, irradiance|flujo de calor, irradiancia|therm
K/s|kelvin par seconde|kelvin per second|kelvin por segundo|vitesse de chauffe|heating rate|velocidad de calentamiento|therm
V|volt||voltio|tension|voltage|tensión|elec
mV|millivolt||milivoltio|tension|voltage|tensión|elec
µV|microvolt||microvoltio|tension|voltage|tensión|elec
kV|kilovolt||kilovoltio|tension|voltage|tensión|elec
A|ampère|ampere|amperio|courant|current|corriente|elec
mA|milliampère|milliampere|miliamperio|courant|current|corriente|elec
µA|microampère|microampere|microamperio|courant|current|corriente|elec
Ω|ohm||ohmio|résistance|resistance|resistencia|elec
kΩ|kilohm||kiloohmio|résistance|resistance|resistencia|elec
MΩ|mégohm|megohm|megaohmio|résistance|resistance|resistencia|elec
S|siemens|||conductance|conductance|conductancia|elec
F|farad||faradio|capacité|capacitance|capacidad|elec
mF|millifarad||milifaradio|capacité|capacitance|capacidad|elec
µF|microfarad||microfaradio|capacité|capacitance|capacidad|elec
nF|nanofarad||nanofaradio|capacité|capacitance|capacidad|elec
pF|picofarad||picofaradio|capacité|capacitance|capacidad|elec
H|henry||henrio|inductance|inductance|inductancia|elec
mH|millihenry||milihenrio|inductance|inductance|inductancia|elec
µH|microhenry||microhenrio|inductance|inductance|inductancia|elec
C|coulomb||culombio|charge|charge|carga|elec
Ah|ampère-heure|ampere-hour|amperio-hora|charge, capacité d'une batterie|charge, battery capacity|carga, capacidad de una batería|elec
Wb|weber|||flux magnétique|magnetic flux|flujo magnético|elec
T|tesla|||induction magnétique|magnetic flux density|inducción magnética|elec
V/A|volt par ampère|volt per ampere|voltio por amperio|transrésistance|transresistance|transresistencia|elec
A/V|ampère par volt|ampere per volt|amperio por voltio|transconductance|transconductance|transconductancia|elec
V·s/rad|volt-seconde par radian|volt second per radian|voltio segundo por radián|constante de f.é.m.|back-EMF constant|constante de f.e.m.|elec
N·m/A|newton-mètre par ampère|newton metre per ampere|newton metro por amperio|constante de couple|torque constant|constante de par|elec
V/V|volt par volt|volt per volt|voltio por voltio|gain en tension|voltage gain|ganancia de tensión|elec
Pa|pascal|||pression|pressure|presión|fluid
kPa|kilopascal|||pression|pressure|presión|fluid
hPa|hectopascal|||pression|pressure|presión|fluid
bar|bar|||pression|pressure|presión|fluid
mbar|millibar||milibar|pression|pressure|presión|fluid
atm|atmosphère|atmosphere|atmósfera|pression|pressure|presión|fluid
mmHg|millimètre de mercure|millimetre of mercury|milímetro de mercurio|pression|pressure|presión|fluid
m³/s|mètre cube par seconde|cubic metre per second|metro cúbico por segundo|débit volumique|volume flow|caudal volumétrico|fluid
m³/h|mètre cube par heure|cubic metre per hour|metro cúbico por hora|débit volumique|volume flow|caudal volumétrico|fluid
l|litre|litre|litro|volume|volume|volumen|fluid
l/min|litre par minute|litre per minute|litro por minuto|débit volumique|volume flow|caudal volumétrico|fluid
l/s|litre par seconde|litre per second|litro por segundo|débit volumique|volume flow|caudal volumétrico|fluid
Pa·s|pascal-seconde|pascal second|pascal segundo|viscosité dynamique|dynamic viscosity|viscosidad dinámica|fluid
m²/s|mètre carré par seconde|square metre per second|metro cuadrado por segundo|viscosité cinématique, diffusivité|kinematic viscosity, diffusivity|viscosidad cinemática, difusividad|fluid
Pa·s/m³|pascal-seconde par mètre cube|pascal second per cubic metre|pascal segundo por metro cúbico|résistance hydraulique|hydraulic resistance|resistencia hidráulica|fluid
m³/Pa|mètre cube par pascal|cubic metre per pascal|metro cúbico por pascal|capacité hydraulique|hydraulic capacitance|capacidad hidráulica|fluid
s|seconde|second|segundo|temps|time|tiempo|time
ms|milliseconde|millisecond|milisegundo|temps|time|tiempo|time
µs|microseconde|microsecond|microsegundo|temps|time|tiempo|time
min|minute||minuto|temps|time|tiempo|time
h|heure|hour|hora|temps|time|tiempo|time
Hz|hertz||hercio|fréquence|frequency|frecuencia|time
kHz|kilohertz||kilohercio|fréquence|frequency|frecuencia|time
1/s|par seconde|per second|por segundo|inverse d'un temps, taux|inverse time, rate|inverso de un tiempo, tasa|time
%|pour cent|percent|por ciento|sans dimension|dimensionless|sin dimensión|sans
bool|booléen|boolean|booleano|signal logique (0 ou 1)|logic signal (0 or 1)|señal lógica (0 o 1)|sans
1|sans unité|no unit|sin unidad|sans dimension, rapport|dimensionless, ratio|sin dimensión, relación|sans
mol|mole||mol|quantité de matière|amount of substance|cantidad de sustancia|sans
mol/m³|mole par mètre cube|mole per cubic metre|mol por metro cúbico|concentration|concentration|concentración|sans
`;
  const CAT = RAW.trim().split('\n').map((l) => {
    const [sym, fr, en, es, mf, me, ms, dom] = l.split('|');
    const u = parse(sym);
    return { sym, name: [fr, en || fr, es || fr], mag: [mf, me || mf, ms || mf], dom, d: u.d, f: u.f, ds: u.err ? '' : dimStr(u.d) };
  });
  const DOMAINS = ['meca', 'rot', 'therm', 'elec', 'fluid', 'time', 'sans'];
  const ALIAS = { ohm: 'Ω', ohms: 'Ω', micro: 'µ', celsius: '°C', degre: '°', degree: '°', grado: '°', rpm: 'tr/min', litre: 'l', liter: 'l', litro: 'l' };
  // (the sign µ, and the Greek μ, are typed « u »: uF finds µF)
  const norm = (s) => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[µμ]/g, 'u').replace(/[.*×]/g, '·').replace(/\s/g, '').replace(/2/g, '²').replace(/3/g, '³');
  function lev1(a, b) {
    if (Math.abs(a.length - b.length) > 1) return false;
    let i = 0, j = 0, e = 0;
    while (i < a.length && j < b.length) {
      if (a[i] === b[j]) { i++; j++; continue; }
      if (++e > 1) return false;
      if (a.length > b.length) i++; else if (a.length < b.length) j++; else { i++; j++; }
    }
    return e + (a.length - i) + (b.length - j) <= 1;
  }
  /** search('press', { lang: 0|1|2, dom, recent: [symbols], limit }) -> catalogue entries, best first */
  function search(q, o) {
    o = o || {};
    const limit = o.limit || 8, recent = o.recent || [];
    let nq = norm(q || '');
    const pool = o.dom ? CAT.filter((u) => u.dom === o.dom) : CAT;
    if (!nq) {
      const first = recent.map((s) => CAT.find((u) => u.sym === s)).filter(Boolean);
      return first.concat(pool.filter((u) => !first.includes(u))).slice(0, limit);
    }
    const al = ALIAS[nq] ? norm(ALIAS[nq]) : null;
    const out = [];
    for (const u of pool) {
      const ns = norm(u.sym);
      let sc = 0;
      if (ns === nq || ns === al) sc = 100;
      else if (ns.startsWith(nq) || (al && ns.startsWith(al))) sc = 80 - ns.length;
      else {
        for (let L = 0; L < 3 && !sc; L++) {
          const nn = norm(u.name[L]), words = u.mag[L].split(/[ ,'’-]+/).map(norm).filter((w) => w.length > 1);
          const bonus = L === (o.lang || 0) ? 3 : 0;
          if (nn.startsWith(nq)) sc = 60 + bonus;
          else if (words.some((w) => w.startsWith(nq))) sc = 50 + bonus;
          else if (nq.length > 2 && (nn.includes(nq) || norm(u.mag[L]).includes(nq))) sc = 40 + bonus;
          else if (nq.length > 3 && (lev1(nn.slice(0, nq.length), nq) || words.some((w) => lev1(w.slice(0, nq.length), nq)))) sc = 25 + bonus;
        }
      }
      if (sc) out.push({ u, sc: sc + (recent.includes(u.sym) ? 5 : 0) });
    }
    out.sort((a, b) => b.sc - a.sc);
    return out.slice(0, limit).map((x) => x.u);
  }

  BQ.units = { parse, dimStr, search, CAT, DOMAINS, D0, lookup };
  if (typeof module !== 'undefined' && module.exports) module.exports = BQ;
})(typeof window !== 'undefined' ? window : globalThis);
