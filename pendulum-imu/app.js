'use strict';
// The page of the Pendulum + IMU app (modes 1 to 3; mode 4 is bench.html in a frame). The physics is in sim.js.
//   idle     nothing computed: the pendulum is drawn at its start pose, it can be dragged, the plots are empty
//   running  the run is computed at once and played in real time: the plots fill up to the current time
//   done     the whole run is shown; a click on a plot moves the time cursor and the pendulum follows
const $ = (id) => document.getElementById(id);
const M_BOB = 0.26; // kg: the sliding weight of the bench with its nuts
const L_MIN = 0.1,
  L_MAX = 0.5, // m: the rod of the bench is 50 cm long
  R_MIN = 0, // the chip can sit on the axis of rotation
  R_GAP = 0.03; // the board sits on the rod, above the weight
const KEY = 'pendulum-sim-';
const store = (k, v) => {
  try {
    localStorage.setItem(KEY + k, v);
  } catch (e) {}
};
const load = (k) => {
  try {
    return localStorage.getItem(KEY + k);
  } catch (e) {
    return null;
  }
};

// ----------------------------------------------------------------------------------------------- state
const DEFAULTS = {
  L: 0.45, r: 0.2, th0: 60, beta: 0.04, roll: 0, pitch: 0, yaw: 0, dur: 20,
  rate: 100, accR: 4, gyroR: 1000, noise: true, quant: true, filt: true, gBias: 0.3, aOff: 0, fcHost: 0,
  tau: 0.5, rKnown: true, rEst: 0.2,
  stPhys: true, stReg: false, stArd: true, axX: true, axY: true, axZ: true,
}; // prettier-ignore
const u = { ...DEFAULTS };
try {
  const saved = JSON.parse(load('ui3') || '{}');
  for (const k in DEFAULTS) if (typeof saved[k] === typeof DEFAULTS[k]) u[k] = saved[k];
} catch (e) {}
const p = {}; // the parameters of the engine (see params.js)
META.forEach((m) => (p[m.name] = Array.isArray(m.value) ? m.value.slice() : m.value));
const est = { tau: 0.5, rKnown: true, r: 0.2 }; // read by estimate() in sim.js
const MODES = ['feel', 'data', 'fusion', 'real'];
let mode = MODES.includes(location.hash.slice(1)) ? location.hash.slice(1) : MODES.includes(load('mode')) ? load('mode') : 'feel';
let lang = ['en', 'fr', 'es'].includes(load('lang')) ? load('lang') : 'fr';
let theme = document.documentElement.getAttribute('data-theme') || 'light';
let phase = 'idle',
  playing = false,
  sim = null,
  E = null,
  now = 0,
  t0 = 0,
  view = [0, u.dur],
  sat = [false, false];

// ----------------------------------------------------------------------------------------------- words
const words = {
  fr: {
    title: 'Pendule + IMU', subtitle: 'codeur + AltIMU-10 v6',
    m_feel: 'Ce que ressent la carte', m_data: 'Données de la carte', m_fusion: 'Fusion de capteurs', m_real: 'Carte réelle',
    d_feel: 'Placez la carte sur la tige et lancez : l’accéléromètre et le gyroscope idéaux, selon la position et l’orientation de la carte.',
    d_data: 'Ce que la carte donne vraiment : cadence, étendue de mesure, bruit, registres entiers, puis la conversion en unités sur l’Arduino UNO (float 32 bits).',
    d_fusion: 'L’Arduino estime l’angle θ et la vitesse ω avec l’accéléromètre et le gyroscope, sans le codeur. Le codeur sert de référence.',
    d_real: 'Le vrai banc par USB : codeur + AltIMU-10 v6, estimation en direct et réglage automatique avec le codeur comme référence.',
    run: '▶ Lancer', pause: '⏸ Pause', resume: '▶ Reprendre', rerun: '▶ Relancer', skip: 'Aller à la fin', reset: '↺ Réinitialiser',
    hintRun: '▶ Lancer pour voir les mesures', fLegend: 'f : ce que mesure l’accéléromètre (accélération − gravité)', dragHint: 'Glissez la masse (longueur, angle) ou la carte (position)',
    L: 'Longueur L', r: 'Position r', th0: 'Angle de départ', beta: 'Frottement',
    orient: 'Orientation de la carte', roll: 'Carte : roulis X', pitch: 'Carte : tangage Y', yaw: 'Carte : lacet Z', flat: 'Carte à plat',
    rate: 'Cadence Arduino', accR: 'Accéléromètre ±', gyroR: 'Gyroscope ± (°/s)', noise: 'Bruit des capteurs', quant: 'Registres entiers (16 bits)',
    filt: 'Filtre interne des capteurs', show: 'Afficher', stPhys: 'grandeur physique', stReg: 'registre du capteur', stArd: 'lecture de l’Arduino',
    adv: 'Défauts des capteurs', gBias: 'Biais du gyroscope', aOff: 'Décalage de l’accéléromètre', fcHost: 'Passe-bas sur l’Arduino', off: 'sans',
    tau: 'Constante de temps τ', rKnown: 'L’Arduino connaît la position r de la carte', rEst: 'r supposé',
    h_est: 'Filtre complémentaire', h_conv: 'Conversion sur l’Arduino', h_rms: 'Erreur efficace (RMS)', rmsHint: 'Lancez pour comparer les estimateurs.',
    sensor: 'Capteur', reg: 'registre', value: 'valeur', perLsb: 'par LSB', at: 'à t =',
    e_gyro: 'gyroscope intégré', e_tilt: 'accéléromètre seul', e_acc: 'accéléromètre corrigé', e_comp: 'filtre complémentaire', e_wg: 'ω gyroscope', e_we: 'ω codeur dérivé',
    p_theta: 'Angle θ', p_acc: 'Accéléromètre', p_gyro: 'Gyroscope', p_err: 'Erreur sur θ', p_omega: 'Vitesse angulaire ω', s_true: 'vrai',
    fitX: 'Ajuster X', fitY: 'Ajuster Y', fitAll: 'Tout ajuster', zoomHint: 'Glissez pour zoomer', full: 'Plein écran', exitFs: 'Quitter le plein écran', exit: 'Quitter',
    help: 'Aide', h_code: 'Code Arduino', plotHint: 'Glisser = zoom · clic droit = déplacer · double-clic = tout voir · clic = curseur', csv: 'Exporter CSV',
    csvSaved: 'CSV exporté.', error: 'Erreur', satAcc: 'L’accéléromètre sature : augmentez son étendue.', satGyro: 'Le gyroscope sature : augmentez son étendue.',
    theme: 'Thème clair / sombre',
    helpBody: `<p>Un pendule (tige de 50 cm, masse coulissante de 0,26 kg) porte une carte <b>AltIMU-10 v6</b> : accéléromètre et gyroscope LSM6DSO. Le codeur de l’axe donne l’angle vrai.</p>
<h3>1 · Ce que ressent la carte</h3><p>L’accéléromètre mesure la <b>force spécifique</b> f = a − g (en g), dans les axes de la carte : X tangent, Y vers l’axe, Z le long de l’axe. Le gyroscope mesure ω. Les deux sont dans la même puce (LSM6DSO) : r est la distance de l’axe à cette puce, le carré noir cerclé de blanc sur la carte (r = 0 : la puce est sur l’axe). Glissez la carte le long de la tige ou tournez-la : les courbes changent.</p>
<h3>2 · Données de la carte</h3><p>Le capteur échantillonne, filtre, ajoute du bruit, sature à son étendue et range un entier de 16 bits dans un registre. L’Arduino lit ce registre à sa cadence et le multiplie par un facteur (float 32 bits) pour retrouver des g et des °/s.</p>
<h3>3 · Fusion de capteurs</h3><p>Le gyroscope intégré est précis à court terme mais dérive ; l’accéléromètre ne dérive pas mais est perturbé par le mouvement. Le <b>filtre complémentaire</b> θ = A·(θ + ω·Ts) + (1 − A)·θ<sub>acc</sub>, A = τ/(τ + Ts), garde le meilleur des deux.</p>
<h3>4 · Carte réelle</h3><p>Le banc par USB (Chrome ou Edge), avec le firmware <code>galileo_to_arduino_imu</code>.</p>
<h3>Graphiques</h3><p>Glisser = zoom ; clic droit = déplacer ; double-clic = tout voir ; clic = curseur de temps. Au doigt : lent = déplacer, maintenir puis glisser = zoom, deux doigts = pincer.</p>`,
  },
  en: {
    title: 'Pendulum + IMU', subtitle: 'encoder + AltIMU-10 v6',
    m_feel: 'What the board feels', m_data: 'Board data', m_fusion: 'Sensor fusion', m_real: 'Real board',
    d_feel: 'Place the board on the rod and launch: the ideal accelerometer and gyroscope, depending on where the board sits and how it is turned.',
    d_data: 'What the board really gives: rate, range, noise, integer registers, then the conversion to units on the Arduino UNO (32-bit float).',
    d_fusion: 'The Arduino estimates the angle θ and the velocity ω from the accelerometer and the gyroscope, without the encoder. The encoder is the reference.',
    d_real: 'The real bench over USB: encoder + AltIMU-10 v6, live estimation and automatic tuning with the encoder as the reference.',
    run: '▶ Launch', pause: '⏸ Pause', resume: '▶ Resume', rerun: '▶ Launch again', skip: 'Go to the end', reset: '↺ Reset',
    hintRun: '▶ Launch to see the measurements', fLegend: 'f: what the accelerometer measures (acceleration − gravity)', dragHint: 'Drag the weight (length, angle) or the board (position)',
    L: 'Length L', r: 'Position r', th0: 'Start angle', beta: 'Friction',
    orient: 'Board orientation', roll: 'Board: roll X', pitch: 'Board: pitch Y', yaw: 'Board: yaw Z', flat: 'Board flat',
    rate: 'Arduino rate', accR: 'Accelerometer ±', gyroR: 'Gyroscope ± (°/s)', noise: 'Sensor noise', quant: 'Integer registers (16 bits)',
    filt: 'Internal filter of the sensors', show: 'Show', stPhys: 'physical quantity', stReg: 'sensor register', stArd: 'Arduino reading',
    adv: 'Sensor defects', gBias: 'Gyroscope bias', aOff: 'Accelerometer offset', fcHost: 'Low-pass on the Arduino', off: 'none',
    tau: 'Time constant τ', rKnown: 'The Arduino knows the board position r', rEst: 'assumed r',
    h_est: 'Complementary filter', h_conv: 'Conversion on the Arduino', h_rms: 'RMS error', rmsHint: 'Launch to compare the estimators.',
    sensor: 'Sensor', reg: 'register', value: 'value', perLsb: 'per LSB', at: 'at t =',
    e_gyro: 'integrated gyroscope', e_tilt: 'accelerometer alone', e_acc: 'accelerometer corrected', e_comp: 'complementary filter', e_wg: 'ω gyroscope', e_we: 'ω encoder derivative',
    p_theta: 'Angle θ', p_acc: 'Accelerometer', p_gyro: 'Gyroscope', p_err: 'Error on θ', p_omega: 'Angular velocity ω', s_true: 'true',
    fitX: 'Fit X', fitY: 'Fit Y', fitAll: 'Fit all', zoomHint: 'Drag to zoom', full: 'Full screen', exitFs: 'Exit full screen', exit: 'Exit',
    help: 'Help', h_code: 'Arduino code', plotHint: 'Drag = zoom · right-click = pan · double-click = see all · click = cursor', csv: 'Export CSV',
    csvSaved: 'CSV exported.', error: 'Error', satAcc: 'The accelerometer saturates: increase its range.', satGyro: 'The gyroscope saturates: increase its range.',
    theme: 'Light / dark theme',
    helpBody: `<p>A pendulum (50 cm rod, 0.26 kg sliding weight) carries an <b>AltIMU-10 v6</b> board: LSM6DSO accelerometer and gyroscope. The encoder on the axis gives the true angle.</p>
<h3>1 · What the board feels</h3><p>The accelerometer measures the <b>specific force</b> f = a − g (in g), in the board axes: X tangent, Y towards the axis, Z along the axis. The gyroscope measures ω. Both are in the same chip (LSM6DSO): r is the distance from the axis to that chip, the black square outlined in white on the board (r = 0: the chip is on the axis). Slide the board along the rod or turn it: the curves change.</p>
<h3>2 · Board data</h3><p>The sensor samples, filters, adds noise, saturates at its range and stores a 16-bit integer in a register. The Arduino reads that register at its own rate and multiplies it by a factor (32-bit float) to get g and °/s back.</p>
<h3>3 · Sensor fusion</h3><p>The integrated gyroscope is accurate in the short term but drifts; the accelerometer does not drift but is disturbed by the motion. The <b>complementary filter</b> θ = A·(θ + ω·Ts) + (1 − A)·θ<sub>acc</sub>, A = τ/(τ + Ts), keeps the best of both.</p>
<h3>4 · Real board</h3><p>The bench over USB (Chrome or Edge), with the <code>galileo_to_arduino_imu</code> firmware.</p>
<h3>Plots</h3><p>Drag = zoom; right-click = pan; double-click = see all; click = time cursor. With a finger: slow = pan, hold then drag = zoom, two fingers = pinch.</p>`,
  },
  es: {
    title: 'Péndulo + IMU', subtitle: 'encoder + AltIMU-10 v6',
    m_feel: 'Lo que siente la placa', m_data: 'Datos de la placa', m_fusion: 'Fusión de sensores', m_real: 'Placa real',
    d_feel: 'Coloca la placa en la varilla y lanza: el acelerómetro y el giroscopio ideales, según la posición y la orientación de la placa.',
    d_data: 'Lo que la placa da realmente: cadencia, rango, ruido, registros enteros y luego la conversión a unidades en el Arduino UNO (float de 32 bits).',
    d_fusion: 'El Arduino estima el ángulo θ y la velocidad ω con el acelerómetro y el giroscopio, sin el encoder. El encoder sirve de referencia.',
    d_real: 'El banco real por USB: encoder + AltIMU-10 v6, estimación en vivo y ajuste automático con el encoder como referencia.',
    run: '▶ Lanzar', pause: '⏸ Pausa', resume: '▶ Seguir', rerun: '▶ Relanzar', skip: 'Ir al final', reset: '↺ Reiniciar',
    hintRun: '▶ Lanzar para ver las mediciones', fLegend: 'f: lo que mide el acelerómetro (aceleración − gravedad)', dragHint: 'Arrastra la masa (largo, ángulo) o la placa (posición)',
    L: 'Largo L', r: 'Posición r', th0: 'Ángulo inicial', beta: 'Rozamiento',
    orient: 'Orientación de la placa', roll: 'Placa: alabeo X', pitch: 'Placa: cabeceo Y', yaw: 'Placa: guiñada Z', flat: 'Placa a plano',
    rate: 'Cadencia Arduino', accR: 'Acelerómetro ±', gyroR: 'Giroscopio ± (°/s)', noise: 'Ruido de los sensores', quant: 'Registros enteros (16 bits)',
    filt: 'Filtro interno de los sensores', show: 'Mostrar', stPhys: 'magnitud física', stReg: 'registro del sensor', stArd: 'lectura del Arduino',
    adv: 'Defectos de los sensores', gBias: 'Sesgo del giroscopio', aOff: 'Offset del acelerómetro', fcHost: 'Pasa-bajos en el Arduino', off: 'sin',
    tau: 'Constante de tiempo τ', rKnown: 'El Arduino conoce la posición r de la placa', rEst: 'r supuesto',
    h_est: 'Filtro complementario', h_conv: 'Conversión en el Arduino', h_rms: 'Error eficaz (RMS)', rmsHint: 'Lanza para comparar los estimadores.',
    sensor: 'Sensor', reg: 'registro', value: 'valor', perLsb: 'por LSB', at: 'en t =',
    e_gyro: 'giroscopio integrado', e_tilt: 'acelerómetro solo', e_acc: 'acelerómetro corregido', e_comp: 'filtro complementario', e_wg: 'ω giroscopio', e_we: 'ω encoder derivado',
    p_theta: 'Ángulo θ', p_acc: 'Acelerómetro', p_gyro: 'Giroscopio', p_err: 'Error en θ', p_omega: 'Velocidad angular ω', s_true: 'real',
    fitX: 'Ajustar X', fitY: 'Ajustar Y', fitAll: 'Ajustar todo', zoomHint: 'Arrastra para ampliar', full: 'Pantalla completa', exitFs: 'Salir de pantalla completa', exit: 'Salir',
    help: 'Ayuda', h_code: 'Código Arduino', plotHint: 'Arrastrar = zoom · clic derecho = mover · doble clic = ver todo · clic = cursor', csv: 'Exportar CSV',
    csvSaved: 'CSV exportado.', error: 'Error', satAcc: 'El acelerómetro satura: aumenta su rango.', satGyro: 'El giroscopio satura: aumenta su rango.',
    theme: 'Tema claro / oscuro',
    helpBody: `<p>Un péndulo (varilla de 50 cm, masa deslizante de 0,26 kg) lleva una placa <b>AltIMU-10 v6</b>: acelerómetro y giroscopio LSM6DSO. El encoder del eje da el ángulo real.</p>
<h3>1 · Lo que siente la placa</h3><p>El acelerómetro mide la <b>fuerza específica</b> f = a − g (en g), en los ejes de la placa: X tangente, Y hacia el eje, Z a lo largo del eje. El giroscopio mide ω. Los dos están en el mismo chip (LSM6DSO): r es la distancia del eje a ese chip, el cuadrado negro con borde blanco de la placa (r = 0: el chip está en el eje de giro). Desliza la placa por la varilla o gírala: las curvas cambian.</p>
<h3>2 · Datos de la placa</h3><p>El sensor muestrea, filtra, agrega ruido, satura en su rango y guarda un entero de 16 bits en un registro. El Arduino lee ese registro a su cadencia y lo multiplica por un factor (float de 32 bits) para volver a g y °/s.</p>
<h3>3 · Fusión de sensores</h3><p>El giroscopio integrado es preciso a corto plazo pero deriva; el acelerómetro no deriva pero el movimiento lo perturba. El <b>filtro complementario</b> θ = A·(θ + ω·Ts) + (1 − A)·θ<sub>acc</sub>, A = τ/(τ + Ts), se queda con lo mejor de ambos.</p>
<h3>4 · Placa real</h3><p>El banco por USB (Chrome o Edge), con el firmware <code>galileo_to_arduino_imu</code>.</p>
<h3>Gráficos</h3><p>Arrastrar = zoom; clic derecho = mover; doble clic = ver todo; clic = cursor de tiempo. Con el dedo: lento = mover, mantener y arrastrar = zoom, dos dedos = pellizcar.</p>`,
  },
}; // prettier-ignore
const T = (k) => words[lang][k] ?? words.en[k] ?? k;
const dec = (x, n) => x.toFixed(n).replace('.', lang === 'en' ? '.' : ',');

// ----------------------------------------------------------------------------------------------- run
function applyParams() {
  u.r = Math.max(R_MIN, Math.min(u.r, u.L - R_GAP));
  Object.assign(p, {
    L: u.L, m: M_BOB, b: 2 * u.beta * M_BOB * u.L * u.L, theta0_deg: u.th0, omega0_deg: 0, rIMU: u.r,
    roll_deg: u.roll, pitch_deg: u.pitch, yaw_deg: u.yaw, Ts: 1 / u.rate, followFirmware: true,
    accRange_g: u.accR, gyroRange_dps: u.gyroR, enableNoise: u.noise, quantize: u.quant, enableInternalFilters: u.filt,
    gyroBias_dps: [u.gBias, u.gBias, u.gBias], accBias_g: [u.aOff / 1000, u.aOff / 1000, u.aOff / 1000],
    hostFcAcc: Math.min(u.fcHost, 0.45 * u.rate), hostFcGyro: Math.min(u.fcHost, 0.45 * u.rate),
  }); // prettier-ignore
  Object.assign(est, { tau: u.tau, rKnown: u.rKnown, r: u.rEst });
}
function compute() {
  applyParams();
  try {
    sim = simulate(p, u.dur, validate(p, u.dur));
    E = estimate(sim);
  } catch (e) {
    sim = E = null;
    phase = 'idle';
    setStatus(T('error') + ': ' + e.message, true);
    return false;
  }
  sat = [0, 1].map((i) => {
    const lim = sim.c.limits[i][1] - sim.c.q[i];
    return sim.chans[i].chip.some((row) => Math.abs(row[1]) >= lim || Math.abs(row[2]) >= lim || Math.abs(row[3]) >= lim);
  });
  return true;
}
function setStatus(msg, warn) {
  $('status').textContent = msg || '';
  $('status').className = 'note' + (warn ? ' warn' : '');
}
function showStatus() {
  const m = sim && mode !== 'feel' ? [sat[0] && T('satAcc'), sat[1] && T('satGyro')].filter(Boolean).join(' ') : '';
  setStatus(m, true);
}
function launch() {
  if (!compute()) return;
  now = 0;
  view = [0, sim.d];
  phase = 'running';
  playing = true;
  t0 = performance.now();
  buildPlots();
  syncUI();
  requestAnimationFrame(tick);
}
function toEnd() {
  if (!sim && !compute()) return;
  phase = 'done';
  playing = false;
  now = sim.d;
  buildPlots();
  syncUI();
}
function toIdle() {
  sim = E = null;
  phase = 'idle';
  playing = false;
  now = 0;
  view = [0, u.dur];
  buildPlots();
  syncUI();
}
// a setting changed: before the launch nothing is computed; after it, the run is computed again and stays on screen
let recomputeTimer = 0;
function changed(startPose) {
  save();
  if (startPose || phase === 'idle') {
    if (phase !== 'idle' || view[1] !== u.dur) toIdle();
    else syncUI();
    return;
  }
  clearTimeout(recomputeTimer);
  recomputeTimer = setTimeout(recompute, 120);
  drawScene();
}
function recompute() {
  clearTimeout(recomputeTimer);
  recomputeTimer = 0;
  {
    if (phase === 'idle') return;
    const d = sim.d;
    if (!compute()) return toIdle();
    if (sim.d !== d) view = [0, sim.d];
    now = Math.min(now, sim.d);
    buildPlots();
    syncUI();
  }
}
function reEstimate() {
  save();
  applyParams();
  if (sim) {
    E = estimate(sim);
    buildPlots();
  }
  syncUI();
}
let lastFill = 0;
function tick(ts) {
  if (phase !== 'running' || !playing) return;
  now = (ts - t0) / 1000;
  if (now >= sim.d) {
    now = sim.d;
    phase = 'done';
    playing = false;
    buildPlots();
    syncUI();
    return;
  }
  if (ts - lastFill > 60) {
    lastFill = ts;
    fillAll();
    renderSide();
  }
  drawScene();
  $('timeValue').textContent = dec(now, 2) + ' s';
  requestAnimationFrame(tick);
}
const revealT = () => (phase === 'running' ? now : Infinity);
function save() {
  store('ui3', JSON.stringify(u));
}

// ----------------------------------------------------------------------------------------------- pendulum drawing
const cv = $('pendulum'),
  ctx = cv.getContext('2d');
let pal = {};
function colors() {
  const cs = getComputedStyle(document.documentElement),
    o = {};
  for (const k of ['bg', 'card', 'border', 'border2', 'text', 'text2', 'text3', 'accent', 'grid', 'data-r', 'data-g', 'data-b', 'data-o', 'data-p', 'data-t'])
    o[k] = cs.getPropertyValue('--' + k).trim();
  return o;
}
function geo() {
  const W = cv.clientWidth,
    H = cv.clientHeight;
  return { W, H, cx: W / 2, cy: H / 2, S: (Math.min(W / 2, H / 2) - 30) / L_MAX };
}
// angle [rad] and velocity [rad/s] of the pendulum on screen
function pose() {
  if (!sim) return { th: u.th0 * D2R, w: 0 };
  const k = sim.kin,
    i = Math.max(0, floorIndex(k, now)),
    a = k[i],
    b = k[Math.min(i + 1, k.length - 1)],
    f = b[0] > a[0] ? clip((now - a[0]) / (b[0] - a[0]), 0, 1) : 0;
  return { th: (a[1] + (b[1] - a[1]) * f) * D2R, w: (a[2] + (b[2] - a[2]) * f) * D2R };
}
function arrow(x0, y0, x1, y1, col, w = 2) {
  const a = Math.atan2(y1 - y0, x1 - x0),
    h = 7;
  ctx.strokeStyle = ctx.fillStyle = col;
  ctx.lineWidth = w;
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.lineTo(x1, y1);
  ctx.stroke();
  if (Math.hypot(x1 - x0, y1 - y0) < 4) return;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x1 - h * Math.cos(a - 0.4), y1 - h * Math.sin(a - 0.4));
  ctx.lineTo(x1 - h * Math.cos(a + 0.4), y1 - h * Math.sin(a + 0.4));
  ctx.closePath();
  ctx.fill();
}
function label(s, x, y, col, align = 'left', font = '500 13px "JetBrains Mono", monospace') {
  ctx.font = font;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.lineWidth = 3;
  ctx.strokeStyle = pal.card;
  ctx.strokeText(s, x, y);
  ctx.fillStyle = col;
  ctx.fillText(s, x, y);
}
function drawScene() {
  const g = geo(),
    dpr = window.devicePixelRatio || 1;
  if (g.W < 80 || g.H < 80) return;
  if (cv.width !== Math.round(g.W * dpr) || cv.height !== Math.round(g.H * dpr)) {
    cv.width = Math.round(g.W * dpr);
    cv.height = Math.round(g.H * dpr);
  }
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, g.W, g.H);
  ctx.lineCap = 'round';
  const { th, w } = pose(),
    L = sim ? sim.P.L : u.L,
    r = Math.min(u.r, L - R_GAP),
    dx = Math.sin(th),
    dy = Math.cos(th),
    bx = g.cx + L * g.S * dx,
    by = g.cy + L * g.S * dy,
    ix = g.cx + r * g.S * dx,
    iy = g.cy + r * g.S * dy;
  // the reach of the 50 cm rod, the vertical, the angle
  ctx.strokeStyle = pal.grid;
  ctx.lineWidth = 1;
  ctx.setLineDash([3, 5]);
  ctx.beginPath();
  ctx.arc(g.cx, g.cy, L_MAX * g.S, 0, TAU);
  ctx.moveTo(g.cx, g.cy);
  ctx.lineTo(g.cx, g.cy + L_MAX * g.S);
  ctx.stroke();
  ctx.setLineDash([]);
  if (Math.abs(th) > 0.03) {
    ctx.strokeStyle = pal.text3;
    ctx.beginPath();
    ctx.arc(g.cx, g.cy, 30, Math.PI / 2 - Math.max(th, 0), Math.PI / 2 - Math.min(th, 0));
    ctx.stroke();
  }
  // gravity, in its own corner
  arrow(48, 14, 48, 50, pal.text3, 2);
  label('g', 57, 32, pal.text3, 'left', 'italic 600 16px Georgia, serif');
  label(`t = ${dec(now, 2)} s`, g.W - 6, 14, pal.text2, 'right');
  label(`θ = ${dec(th / D2R, 1)}°`, g.W - 6, 32, pal.text2, 'right');
  // the estimate of the Arduino (mode 3)
  if (mode === 'fusion' && E) {
    const row = E.rows[Math.max(0, floorIndex(E.rows, now))],
      te = row[6] * D2R;
    if (Number.isFinite(te)) {
      ctx.strokeStyle = pal['data-t'];
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 5]);
      ctx.beginPath();
      ctx.moveTo(g.cx, g.cy);
      ctx.lineTo(g.cx + L * g.S * Math.sin(te), g.cy + L * g.S * Math.cos(te));
      ctx.stroke();
      ctx.setLineDash([]);
      label('θ̂', g.cx + (L * g.S + 14) * Math.sin(te), g.cy + (L * g.S + 14) * Math.cos(te), pal['data-t'], 'center', '600 15px Georgia, serif');
    }
  }
  // rod, axis, weight
  ctx.strokeStyle = pal.text2;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(g.cx, g.cy);
  ctx.lineTo(bx, by);
  ctx.stroke();
  ctx.fillStyle = pal.text;
  ctx.beginPath();
  ctx.arc(g.cx, g.cy, 5, 0, TAU);
  ctx.fill();
  ctx.fillStyle = pal.accent;
  ctx.beginPath();
  ctx.arc(bx, by, 12, 0, TAU);
  ctx.fill();
  // the board, with its axes
  applyParams();
  const Q = mul(mul(rz(u.yaw * D2R), ry(u.pitch * D2R)), rx(u.roll * D2R)),
    F = physical(p, Q, th, w);
  // the real board (25.4 x 12.7 mm, drawn 3 px per mm so that it can be read), seen through its mounting rotation.
  // Millimetres from the LSM6DSO, which is the point at the distance r: X along the board away from the pins,
  // Y towards the SCL edge, Z out of the component side (Pololu drawing and pinout picture of item 2863).
  const K = Math.max(3, g.S / 100),
    front = F.R[2][2] > 0,
    bp = (x, y) => [ix + K * (F.R[0][0] * x + F.R[0][1] * y), iy - K * (F.R[1][0] * x + F.R[1][1] * y)],
    quad = (x0, y0, x1, y1, fill, stroke) => {
      ctx.beginPath();
      [[x0, y0], [x1, y0], [x1, y1], [x0, y1]].forEach(([x, y], n) => (n ? ctx.lineTo(...bp(x, y)) : ctx.moveTo(...bp(x, y)))); // prettier-ignore
      ctx.closePath();
      if (fill) {
        ctx.fillStyle = fill;
        ctx.fill();
      }
      if (stroke) {
        ctx.strokeStyle = stroke;
        ctx.lineWidth = 1;
        ctx.stroke();
      }
    },
    dot = (x, y, rad, fill) => {
      ctx.fillStyle = fill;
      ctx.beginPath();
      ctx.arc(...bp(x, y), rad, 0, TAU);
      ctx.fill();
    };
  quad(-12, -9.8, 13.4, 2.9, front ? '#17875a' : '#0f5c3d', pal.card);
  dot(6.1, 0.5, 2, pal.card); // mounting holes
  dot(11.3, -7.4, 2, pal.card);
  for (const y of [2, -0.7, -3.5, -6.1, -8.8]) dot(-10.9, y, 1.3, '#e3b341'); // SCL, SDA, GND, VIN, VDD
  if (front) {
    quad(-1.5, -1.5, 1.5, 1.5, '#10151c', '#ffffff'); // LSM6DSO: accelerometer and gyroscope, one origin
    quad(4.4, -5.9, 6.4, -3.9, '#10151c'); // LIS3MDL
    quad(10.3, -2.7, 12.3, -0.7, '#aeb6c2'); // LPS22DF
  }
  if (r * g.S < 40) {
    // the axis of rotation stays visible through the board
    ctx.strokeStyle = pal.card;
    ctx.lineWidth = 2;
    ctx.fillStyle = pal.text;
    ctx.beginPath();
    ctx.arc(g.cx, g.cy, 4, 0, TAU);
    ctx.fill();
    ctx.stroke();
  }
  ['data-r', 'data-g', 'data-b'].forEach((c, j) => {
    const ex = F.R[0][j],
      ey = -F.R[1][j],
      n = Math.hypot(ex, ey),
      len = 44;
    if (n < 0.25) {
      // the axis points at the reader (dot) or away (cross)
      const ox = ix - 48 * dy,
        oy = iy + 48 * dx;
      ctx.strokeStyle = ctx.fillStyle = pal[c];
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(ox, oy, 6, 0, TAU);
      ctx.stroke();
      ctx.beginPath();
      if (F.R[2][j] > 0) ctx.arc(ox, oy, 2, 0, TAU);
      else {
        ctx.moveTo(ox - 4, oy - 4);
        ctx.lineTo(ox + 4, oy + 4);
        ctx.moveTo(ox + 4, oy - 4);
        ctx.lineTo(ox - 4, oy + 4);
      }
      F.R[2][j] > 0 ? ctx.fill() : ctx.stroke();
      label('XYZ'[j], ox - 14 * dy, oy + 14 * dx, pal[c], 'center', '600 13px Outfit, sans-serif');
    } else {
      arrow(ix, iy, ix + len * ex, iy + len * ey, pal[c], 2);
      label('XYZ'[j], ix + (len + 9) * ex, iy + (len + 9) * ey, pal[c], 'center', '600 13px Outfit, sans-serif');
    }
  });
  // what the accelerometer feels: the specific force, 1 g = 46 px
  if (mode === 'feel') {
    const k = 46 / G0,
      fx = ix + F.fW[0] * k,
      fy = iy - F.fW[1] * k;
    arrow(ix, iy, fx, fy, pal['data-o'], 2.5);
    label('f', fx + 9 * Math.sign(F.fW[0] || 1), fy - 8, pal['data-o'], 'center', 'italic 600 16px Georgia, serif');
  }
  // handles
  const idle = phase === 'idle';
  if (idle) {
    ctx.strokeStyle = pal.accent;
    ctx.lineWidth = 1.5;
    ctx.setLineDash([3, 3]);
    ctx.beginPath();
    ctx.arc(bx, by, 18, 0, TAU);
    ctx.stroke();
    ctx.strokeStyle = pal['data-g'];
    ctx.beginPath();
    ctx.arc(ix, iy, 30, 0, TAU);
    ctx.stroke();
    ctx.setLineDash([]);
    label(T('dragHint'), g.cx, g.H - 9, pal.text3, 'center', '13px Outfit, sans-serif');
  }
  label(`L = ${dec(L, 2)} m`, g.W - 6, 50, pal.accent, 'right');
  label(`r = ${dec(r, 2)} m`, g.W - 6, 68, pal['data-g'], 'right');
}
// direct manipulation: the weight sets the length and the start angle, the board slides along the rod
let drag = null;
function handleAt(x, y) {
  const g = geo(),
    { th } = pose(),
    L = sim ? sim.P.L : u.L,
    dB = Math.hypot(x - g.cx - L * g.S * Math.sin(th), y - g.cy - L * g.S * Math.cos(th)),
    dI = Math.hypot(x - g.cx - u.r * g.S * Math.sin(th), y - g.cy - u.r * g.S * Math.cos(th));
  if (dB > 26 && dI > 34) return null;
  return dB <= dI ? 'bob' : 'imu';
}
function dragTo(x, y) {
  const g = geo(),
    px = (x - g.cx) / g.S,
    py = (y - g.cy) / g.S;
  if (drag === 'bob') {
    u.L = Math.round(clip(Math.hypot(px, py), L_MIN, L_MAX) * 100) / 100;
    u.th0 = Math.round(Math.atan2(px, py) / D2R);
    u.r = Math.max(R_MIN, Math.min(u.r, u.L - R_GAP));
    changed(true);
  } else {
    const { th } = pose();
    u.r = Math.round(clip(px * Math.sin(th) + py * Math.cos(th), R_MIN, u.L - R_GAP) * 200) / 200;
    changed(false);
  }
  syncControls();
}
const local = (e) => {
  const b = cv.getBoundingClientRect();
  return [e.clientX - b.left, e.clientY - b.top];
};
cv.addEventListener('mousedown', (e) => {
  drag = handleAt(...local(e));
  if (drag) e.preventDefault();
});
window.addEventListener('mousemove', (e) => {
  if (drag) dragTo(...local(e));
  else if (e.target === cv) cv.style.cursor = handleAt(...local(e)) ? 'grab' : '';
});
window.addEventListener('mouseup', () => (drag = null));
cv.addEventListener(
  'touchstart',
  (e) => {
    if (e.touches.length !== 1) return;
    drag = handleAt(...local(e.touches[0]));
    if (drag) e.preventDefault(); // elsewhere on the drawing the finger scrolls the page
  },
  { passive: false },
);
cv.addEventListener(
  'touchmove',
  (e) => {
    if (!drag) return;
    e.preventDefault();
    dragTo(...local(e.touches[0]));
  },
  { passive: false },
);
cv.addEventListener('touchend', () => (drag = null));
cv.addEventListener('touchcancel', () => (drag = null));

// ----------------------------------------------------------------------------------------------- controls
// one definition per control: [key, min, max, step, text of the value]
const SLIDERS = {
  L: [L_MIN, L_MAX, 0.01, (v) => dec(v, 2) + ' m'],
  r: [R_MIN, L_MAX - R_GAP, 0.005, (v) => dec(v, 3) + ' m'],
  th0: [-180, 180, 0.5, (v) => deg(v)],
  beta: [0, 0.3, 0.01, (v) => dec(v, 2) + ' s⁻¹'],
  roll: [-180, 180, 0.5, (v) => deg(v)],
  pitch: [-180, 180, 0.5, (v) => deg(v)],
  yaw: [-180, 180, 0.5, (v) => deg(v)],
  gBias: [0, 2, 0.05, (v) => dec(v, 2) + ' °/s'],
  aOff: [0, 50, 1, (v) => v + ' mg'],
  fcHost: [0, 20, 0.5, (v) => (v ? dec(v, 1) + ' Hz' : T('off'))],
  tau: [0.02, 3, 0.02, (v) => dec(v, 2) + ' s'],
  rEst: [0, L_MAX, 0.01, (v) => dec(v, 2) + ' m'],
};
const deg = (v) => (Number.isInteger(v) ? v : dec(v, 1)) + '°';
const START_POSE = ['L', 'th0'],
  EST_ONLY = ['tau', 'rKnown', 'rEst'],
  VIEW_ONLY = ['stPhys', 'stReg', 'stArd', 'axX', 'axY', 'axZ'];
const slider = (k) => {
  const [a, b, s, f] = SLIDERS[k];
  return `<div class="ctl"><label for="c_${k}"><span>${T(k)}</span><b id="v_${k}">${f(u[k])}</b></label><input type="range" id="c_${k}" data-k="${k}" min="${a}" max="${b}" step="${s}" value="${u[k]}"></div>`;
};
const seg = (k, vals, unit) =>
  `<div class="row"><span class="lbl">${T(k)}</span><div class="seg" data-seg="${k}">${vals.map((v) => `<button type="button" data-v="${v}" class="${u[k] === v ? 'active' : ''}">${v}${unit}</button>`).join('')}</div></div>`;
const check = (k, extra = '') =>
  `<label class="checkbox row"><input type="checkbox" data-k="${k}" ${u[k] ? 'checked' : ''}>${extra}<span>${T(k)}</span></label>`;
const swatch = (dash, w) => `<svg class="stage-line" viewBox="0 0 26 6"><path d="M1 3h24" stroke-width="${w}" stroke-dasharray="${dash}"/></svg>`;
function renderControls() {
  let h = '';
  const col = (...parts) => `<div>${parts.join('')}</div>`;
  if (mode === 'feel') {
    h = slider('L') + slider('r') + slider('th0') + slider('beta') + slider('roll') + slider('pitch') + slider('yaw') +
      `<div class="row"><button type="button" class="btn small" id="flatBtn">${T('flat')}</button></div>`; // prettier-ignore
  } else if (mode === 'data') {
    h = col(seg('rate', [50, 100, 200], ' Hz'), seg('accR', [2, 4, 8, 16], ' g'), seg('gyroR', [125, 250, 500, 1000, 2000], ''), check('noise'), check('quant'), check('filt')) +
      col(`<h3>${T('show')}</h3>`, check('stPhys', swatch('', 1.2)), check('stReg', swatch('2 3', 1.6)), check('stArd', swatch('', 2.4)),
        `<div class="row"><div class="seg" id="axisSeg">${['X', 'Y', 'Z'].map((a) => `<button type="button" data-ax="ax${a}" class="${u['ax' + a] ? 'active' : ''}">${a}</button>`).join('')}</div></div>`,
        `<details class="adv" ${advOpen ? 'open' : ''}><summary>${T('adv')}</summary>` + slider('gBias') + slider('aOff') + slider('fcHost') + '</details>'); // prettier-ignore
  } else if (mode === 'fusion') {
    h = `<h3 class="wide">${T('h_est')}</h3>` + slider('tau') + slider('gBias') + (u.rKnown ? '' : slider('rEst')) + check('rKnown') + check('noise');
  }
  h = `<div class="ctlgrid${mode === 'fusion' ? ' two' : ''}">${h}</div>`;
  $('controls').innerHTML = h + '<button type="button" class="infobtn corner br" data-help="ctl@">i</button>';
}
let advOpen = false;
$('controls').addEventListener('toggle', (e) => (advOpen = e.target.open), true);
function setKey(k, v) {
  u[k] = v;
  if (EST_ONLY.includes(k)) return reEstimate();
  if (VIEW_ONLY.includes(k)) {
    save();
    return buildPlots();
  }
  if (k === 'L') u.r = Math.max(R_MIN, Math.min(u.r, u.L - R_GAP));
  if (k === 'r') u.r = Math.max(R_MIN, Math.min(u.r, u.L - R_GAP));
  changed(START_POSE.includes(k));
}
$('controls').addEventListener('input', (e) => {
  const k = e.target.dataset.k;
  if (!k) return;
  if (e.target.type === 'checkbox') {
    setKey(k, e.target.checked);
    if (k === 'rKnown') renderControls();
  } else setKey(k, +e.target.value);
  syncControls();
});
$('controls').addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  if (b.id === 'flatBtn') {
    u.roll = u.pitch = u.yaw = 0;
    changed(false);
  } else if (b.dataset.ax) setKey(b.dataset.ax, !u[b.dataset.ax]);
  else if (b.parentNode.dataset.seg) setKey(b.parentNode.dataset.seg, +b.dataset.v);
  else return;
  renderControls();
});
function syncControls() {
  for (const k in SLIDERS) {
    const el = $('c_' + k);
    if (!el) continue;
    if (document.activeElement !== el || +el.value !== u[k]) el.value = u[k];
    $('v_' + k).textContent = SLIDERS[k][3](u[k]);
  }
}

// ----------------------------------------------------------------------------------------------- side card and code
const num = (v) => String(Number(Math.fround(v).toPrecision(7)));
const INFO = (k) => `<button type="button" class="infobtn" data-help="${k}">i</button>`;
function renderSide() {
  const el = $('sideInfo');
  if (mode === 'data') {
    applyParams();
    const c = config(p),
      k = sim ? Math.max(0, floorIndex(sim.hostRows, Math.min(now, sim.d))) : -1,
      row = k >= 0 ? sim.hostRows[k] : null;
    let h = `<h3>${T('h_conv')}${INFO('side@')}</h3><div class="table-scroll"><table class="tbl"><tr><th>${row ? T('at') + ' ' + dec(row[0], 2) + ' s' : ''}</th><th>${T('reg')}</th><th>× ${T('perLsb')}</th><th>= float</th></tr>`;
    [
      ['p_acc', 0, 14, 'g', 5],
      ['p_gyro', 1, 28, '°/s', 2],
    ].forEach(([name, i, o, unit, d]) => {
      for (let j = 0; j < 3; j++) {
        const raw = row ? row[o + 9 + j] : NaN,
          val = row ? row[o + 3 + j] : NaN;
        h += `<tr><td>${T(name)} ${'XYZ'[j]}</td><td>${Number.isFinite(raw) ? raw : '—'}</td><td>${num(c.q[i])}</td><td>${Number.isFinite(val) ? val.toFixed(d) + ' ' + unit : '—'}</td></tr>`;
      }
    });
    el.innerHTML = h + '</table></div>';
  } else if (mode === 'fusion') {
    let h = `<h3>${T('h_rms')}${INFO('side@')}</h3>`;
    if (!E) h += `<p class="note">${T('rmsHint')}</p>`;
    else {
      const rows = [['e_gyro', 1, '°'], ['e_tilt', 2, '°'], ['e_acc', 3, '°'], ['e_comp', 4, '°'], ['e_wg', 5, '°/s'], ['e_we', 6, '°/s']]; // prettier-ignore
      const best = Math.min(...[1, 2, 3, 4].map((i) => E.rms[i]));
      h += '<table class="tbl">' + rows.map(([k, i, un]) => `<tr class="${i < 5 && E.rms[i] === best ? 'best' : ''}"><td>${T(k)}</td><td>${dec(E.rms[i], 2)} ${un}</td></tr>`).join('') + '</table>'; // prettier-ignore
    }
    el.innerHTML = h;
  }
}
// colours of the Arduino code: comments, types and keywords, numbers, functions
function highlight(src) {
  const esc = (t) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;');
  return src.replace(
    /(\/\/.*)|\b(const|float|double|int16_t|int|if|else|for|while|return|void)\b|\b(\d+\.?\d*(?:e-?\d+)?f?)\b|\b([A-Za-z_]\w*)(?=\()|([^\/\w]+|\/|\w+)/g,
    (m, com, kw, numb, fn) =>
      com ? `<span class="c-com">${esc(com)}</span>` : kw ? `<span class="c-kw">${kw}</span>` : numb ? `<span class="c-num">${numb}</span>` : fn ? `<span class="c-fn">${fn}</span>` : esc(m),
  );
}
function renderCode() {
  applyParams();
  const c = config(p);
  let s;
  if (mode === 'data')
    s = `// LSM6DSO: ±${u.accR} g, ±${u.gyroR} °/s. Arduino UNO: float = 32 bits (double too).
const float ACC_G_PER_LSB    = ${num(c.q[0])}f;   // ${num(c.q[0] * 1000)} mg/LSB
const float GYRO_DPS_PER_LSB = ${num(c.q[1])}f;   // ${num(c.q[1] * 1000)} mdps/LSB

int16_t rawAx = (int16_t)(lo | (hi << 8));   // OUTX_L_A, OUTX_H_A
float ax = rawAx * ACC_G_PER_LSB;            // g
float gz = rawGz * GYRO_DPS_PER_LSB;         // °/s`;
  else
    s = `// every Ts = ${num(1 / u.rate)} s — board flat on the rod: X tangent, Y towards the axis, Z along the axis
const float TS = ${num(1 / u.rate)}f, TAU = ${num(u.tau)}f, A = TAU / (TAU + TS);   // A = ${num(u.tau / (u.tau + 1 / u.rate))}
const float R = ${num(u.rKnown ? u.r : u.rEst)}f;            // m, board to axis
const float DEG = 0.01745329f, G = 9.80665f;

float w = gz;                                        // °/s: the angular velocity is the gyroscope
alpha += TS / (0.015f + TS) * ((w - wPrev) / TS - alpha);   // °/s², low-pass 15 ms
float wr = w * DEG;
float thAcc = atan2(ax - R * alpha * DEG / G,        // remove the tangential acceleration
                    ay - R * wr * wr / G) / DEG;     // and the centripetal one
theta = A * (theta + w * TS) + (1.0f - A) * thAcc;   // complementary filter
wPrev = w;`;
  $('codeBox').innerHTML = highlight(s);
}

// ----------------------------------------------------------------------------------------------- plots
const MAX_POINTS = 3000,
  FONT = 'Outfit, system-ui, sans-serif';
let plots = [],
  refillPending = false;
function rgba(hex, a) {
  const m = /^#([0-9a-f]{6})$/i.exec(hex);
  if (!m || a >= 1) return hex;
  const n = parseInt(m[1], 16);
  return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`;
}
// the points of one series inside [a,b]; above MAX_POINTS, the minimum and the maximum of each bucket
function pointsFor(s, a, b) {
  const d = s.data,
    k = s.index,
    out = [];
  if (!d.length || b < a) return out;
  const i0 = Math.max(0, floorIndex(d, a)),
    i1 = Math.min(d.length - 1, floorIndex(d, b) + (phase === 'running' ? 0 : 1)),
    n = i1 - i0 + 1;
  if (n <= MAX_POINTS) {
    for (let i = i0; i <= i1; i++) out.push({ x: d[i][0], y: Number.isFinite(d[i][k]) ? d[i][k] : NaN });
    return out;
  }
  const size = Math.ceil(n / (MAX_POINTS / 2));
  for (let i = i0; i <= i1; i += size) {
    let lo = -1,
      hi = -1;
    const e = Math.min(i1 + 1, i + size);
    for (let j = i; j < e; j++) {
      const v = d[j][k];
      if (!Number.isFinite(v)) continue;
      if (lo < 0 || v < d[lo][k]) lo = j;
      if (hi < 0 || v > d[hi][k]) hi = j;
    }
    if (lo < 0) continue;
    const first = Math.min(lo, hi),
      second = Math.max(lo, hi);
    out.push({ x: d[first][0], y: d[first][k] });
    if (second !== first) out.push({ x: d[second][0], y: d[second][k] });
  }
  return out;
}
// what each mode plots: title, unit, series {label, color, data, index, step, dash, width, alpha, legend, hidden}
function plotDefs() {
  const AX = ['data-r', 'data-g', 'data-b'],
    c = sim ? sim.chans : null,
    xyz = (data, extra = {}) => [0, 1, 2].map((j) => ({ label: 'XYZ'[j], color: AX[j], data, index: j + 1, ...extra }));
  if (mode === 'feel')
    return [
      { key: 'p_theta', unit: '°', series: sim ? [{ label: 'θ', color: 'accent', data: sim.kin, index: 1 }] : [], legend: false },
      { key: 'p_acc', unit: 'g', series: sim ? xyz(c[0].truth) : [] },
      { key: 'p_gyro', unit: '°/s', series: sim ? xyz(c[1].truth) : [] },
    ];
  if (mode === 'data') {
    const stages = (i) => {
      if (!sim) return [];
      let first = true;
      const out = [];
      const add = (on, data, name, extra) => {
        if (!on) return;
        xyz(data, extra).forEach((s, j) => {
          if (u['ax' + 'XYZ'[j]]) out.push({ ...s, legend: first, tip: `${s.label} · ${T(name)}` });
        });
        first = false;
      };
      add(u.stArd, c[i].out, 'stArd', { step: true, width: 2 });
      add(u.stReg, c[i].chip, 'stReg', { step: true, dash: [2, 3], width: 1.4, alpha: 0.8 });
      add(u.stPhys, c[i].truth, 'stPhys', { width: 1.1, alpha: 0.6 });
      return out;
    };
    return [
      { key: 'p_acc', unit: 'g', series: stages(0) },
      { key: 'p_gyro', unit: '°/s', series: stages(1) },
    ];
  }
  const e = E ? E.rows : null,
    S = (key, color, index, extra) => ({ label: T(key), color, data: e, index, ...extra });
  return [
    { key: 'p_theta', unit: '°', series: sim ? [{ label: T('s_true'), color: 'text', data: sim.kin, index: 1, width: 2.4, alpha: 0.55 }, S('e_gyro', 'data-o', 3), S('e_acc', 'data-p', 5, { alpha: 0.75 }), S('e_comp', 'data-t', 6, { width: 1.8 })] : [] },
    { key: 'p_err', unit: '°', series: sim ? [S('e_gyro', 'data-o', 11), S('e_tilt', 'text3', 12, { hidden: true }), S('e_acc', 'data-p', 13, { alpha: 0.75 }), S('e_comp', 'data-t', 14, { width: 1.8 })] : [] },
    { key: 'p_omega', unit: '°/s', series: sim ? [{ label: T('s_true'), color: 'text', data: sim.kin, index: 2, width: 2.4, alpha: 0.55 }, S('e_we', 'data-p', 9, { alpha: 0.6 }), S('e_wg', 'data-t', 8, { width: 1.6 })] : [] },
  ]; // prettier-ignore
}
function yRange(series) {
  let lo = Infinity,
    hi = -Infinity;
  for (const s of series) {
    if (s.hidden) continue;
    for (const row of s.data) {
      const v = row[s.index];
      if (v < lo) lo = v;
      if (v > hi) hi = v;
    }
  }
  if (!(hi >= lo)) return [undefined, undefined];
  const pad = Math.max((hi - lo) * 0.08, 1e-3 * Math.max(1, Math.abs(hi)), hi === lo ? 0.5 : 0);
  return [lo - pad, hi + pad];
}
const overlay = {
  id: 'overlay',
  afterDatasetsDraw(chart) {
    const a = chart.chartArea,
      c = chart.ctx,
      x = chart.scales.x;
    c.save();
    if (phase === 'idle') {
      c.font = '500 15px ' + FONT;
      c.fillStyle = pal.text3;
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText(T('hintRun'), (a.left + a.right) / 2, (a.top + a.bottom) / 2);
    } else if (now >= x.min && now <= x.max) {
      const px = x.getPixelForValue(now);
      c.strokeStyle = pal['data-o'];
      c.lineWidth = 1.2;
      c.setLineDash([4, 3]);
      c.beginPath();
      c.moveTo(px, a.top);
      c.lineTo(px, a.bottom);
      c.stroke();
    }
    c.restore();
  },
};
function ensureCards(n) {
  const grid = $('plotGrid');
  while (plots.length < n) {
    const card = document.createElement('section');
    card.className = 'card plot-card';
    card.innerHTML = '<div class="plot-head"><h4></h4><span class="note"></span><button type="button" class="infobtn">i</button></div><div class="chart-box"><canvas tabindex="0"></canvas></div>';
    grid.append(card);
    const o = { card, h: card.querySelector('h4'), unit: card.querySelector('.note'), cv: card.querySelector('canvas'), chart: null, series: [], down: null };
    o.cv.id = 'plot' + plots.length;
    o.ui = ChartInteractions.attach(o.cv, {
      getChart: () => o.chart,
      texts: () => ({ fitX: T('fitX'), fitY: T('fitY'), fitAll: T('fitAll'), zoomHint: T('zoomHint') }),
      onViewChange,
      all: () => plots.map((q) => q.chart).filter(Boolean),
    });
    // a click (not the end of a zoom or pan drag) moves the time cursor once the run is over
    o.cv.addEventListener('mousedown', (e) => (o.down = [e.clientX, e.clientY]));
    o.cv.addEventListener('click', (e) => {
      const ch = o.chart;
      if (!ch || phase !== 'done') return;
      if (o.down && Math.hypot(e.clientX - o.down[0], e.clientY - o.down[1]) > 5) return;
      const b = o.cv.getBoundingClientRect(),
        px = e.clientX - b.left,
        py = e.clientY - b.top,
        a = ch.chartArea;
      if (px < a.left || px > a.right || py < a.top || py > a.bottom) return;
      setNow(ch.scales.x.getValueForPixel(px));
    });
    o.cv.addEventListener('keydown', (e) => {
      if (phase === 'done' && (e.key === 'ArrowRight' || e.key === 'ArrowLeft')) {
        e.preventDefault();
        setNow(now + (e.key === 'ArrowRight' ? 1 : -1) * sim.P.Ts);
      }
    });
    plots.push(o);
  }
}
function setNow(t) {
  now = clip(t, 0, sim.d);
  for (const o of plots) if (o.chart) o.chart.draw();
  syncUI();
}
function fill(o) {
  const end = Math.min(view[1], revealT());
  o.chart.data.datasets.forEach((ds, i) => (ds.data = pointsFor(o.series[i], view[0], end)));
}
function fillAll() {
  for (const o of plots)
    if (o.chart) {
      fill(o);
      o.chart.update('none');
    }
}
function buildPlots() {
  if (mode === 'real') return;
  pal = colors();
  const defs = plotDefs();
  ensureCards(defs.length);
  const d = sim ? sim.d : u.dur;
  plots.forEach((o, i) => {
    if (o.chart) {
      o.chart.destroy();
      o.chart = null;
    }
    const def = defs[i];
    o.card.hidden = !def;
    if (!def) return o.ui.sync();
    o.h.textContent = T(def.key);
    o.unit.textContent = def.unit;
    o.card.querySelector('.infobtn').dataset.help = def.key + '@';
    o.cv.setAttribute('aria-label', T(def.key));
    o.series = def.series;
    const tick = { color: pal.text2, includeBounds: false, font: { family: FONT, size: 12 } },
      [y0, y1] = yRange(o.series);
    o.chart = new Chart(o.cv, {
      type: 'line',
      data: {
        datasets: o.series.map((s) => ({
          label: s.label,
          tip: s.tip || s.label,
          inLegend: s.legend !== false,
          hidden: !!s.hidden,
          data: [],
          borderColor: rgba(pal[s.color], s.alpha ?? 1),
          backgroundColor: rgba(pal[s.color], s.alpha ?? 1),
          borderWidth: s.width ?? 1.5,
          borderDash: s.dash || [],
          pointRadius: 0,
          pointHitRadius: 8,
          tension: 0,
          stepped: !!s.step,
          parsing: false,
          normalized: true,
        })),
      },
      plugins: [overlay],
      options: {
        animation: false,
        responsive: true,
        maintainAspectRatio: false,
        interaction: { mode: 'nearest', axis: 'x', intersect: false },
        scales: {
          x: { type: 'linear', min: 0, max: d, ticks: { ...tick, maxTicksLimit: 9, callback: (v) => +v.toFixed(3) + ' s' }, grid: { color: pal.grid } },
          y: { min: y0, max: y1, ticks: { ...tick, maxTicksLimit: 6, display: !!sim }, grid: { color: pal.grid } },
        },
        plugins: {
          legend: {
            display: def.legend !== false && o.series.length > 0,
            position: 'top',
            align: 'start',
            labels: { color: pal.text, boxWidth: 16, boxHeight: 2, padding: 8, font: { family: FONT, size: 13 }, filter: (it, data) => data.datasets[it.datasetIndex].inLegend },
          },
          tooltip: {
            enabled: phase !== 'running',
            animation: false,
            callbacks: {
              title: (items) => (items.length ? `t = ${fmt(items[0].parsed.x, 3)} s` : ''),
              label: (c) => `${c.dataset.tip}: ${fmt(c.parsed.y, 3)} ${def.unit}`,
            },
          },
        },
      },
    });
    o.ui.sync(); // initial view: the whole run on x, the range of the whole run on y
    if (view[0] > 0 || view[1] < d) {
      o.chart.options.scales.x.min = view[0];
      o.chart.options.scales.x.max = view[1];
    }
    fill(o);
    o.chart.update('none');
  });
}
// linked time axes: a zoom, a pan or a fit on one plot moves them all
function onViewChange(ch) {
  const x = ch.options.scales.x,
    d = sim ? sim.d : u.dur;
  view = [x.min ?? 0, x.max ?? d];
  for (const o of plots)
    if (o.chart && o.chart !== ch) {
      o.chart.options.scales.x.min = view[0];
      o.chart.options.scales.x.max = view[1];
    }
  if (refillPending) return;
  refillPending = true;
  requestAnimationFrame(() => {
    refillPending = false;
    fillAll();
  });
}

// ----------------------------------------------------------------------------------------------- CSV
// Dotted names, as Modelica writes them: a viewer such as unditas.com folds them into a tree
// (pendulum, imu > acc / gyro > physical / register / arduino, estimator > theta / omega / error).
function exportCSV() {
  if (recomputeTimer) recompute(); // a setting was just changed: export the run now on screen
  if (!sim) return;
  const cols = [['time', (h) => h[0]], ['pendulum.theta_deg', (h) => h[1]], ['pendulum.omega_dps', (h) => h[2]], ['pendulum.alpha_dps2', (h) => h[3]], ['pendulum.encoder_deg', (h) => h[4]]]; // prettier-ignore
  [
    ['acc', 14, 'g'],
    ['gyro', 28, 'dps'],
  ].forEach(([n, o, un]) => {
    [
      ['physical', 0, '_' + un],
      ['register', 9, '_lsb'],
      ['arduino', 6, '_' + un],
    ].forEach(([stage, off, suf]) => {
      for (let j = 0; j < 3; j++) cols.push([`imu.${n}.${stage}.${'xyz'[j]}${suf}`, (h) => h[o + off + j]]);
    });
  });
  [
    ['theta.gyro_integrated_deg', 3], ['theta.accelerometer_alone_deg', 4], ['theta.accelerometer_corrected_deg', 5], ['theta.complementary_deg', 6],
    ['omega.gyro_dps', 8], ['omega.encoder_derivative_dps', 9],
    ['error.gyro_integrated_deg', 11], ['error.accelerometer_alone_deg', 12], ['error.accelerometer_corrected_deg', 13], ['error.complementary_deg', 14],
  ].forEach(([n, i]) => cols.push(['estimator.' + n, (h, k) => E.rows[k][i]])); // prettier-ignore
  const lines = [cols.map((c) => c[0]).join(',')];
  sim.hostRows.forEach((h, k) => lines.push(cols.map((c) => {
    const v = c[1](h, k);
    return Number.isFinite(v) ? String(+v.toPrecision(9)) : '';
  }).join(','))); // prettier-ignore
  // a new name for each export, so that a viewer or the downloads folder never shows an older file in its place
  const n = new Date(),
    two = (v) => String(v).padStart(2, '0'),
    name = `pendulum_imu_${two(n.getHours())}${two(n.getMinutes())}${two(n.getSeconds())}.csv`;
  ShareExport.deliver(new File([lines.join('\n') + '\n'], name, { type: 'text/csv' }), { title: name });
}

// ----------------------------------------------------------------------------------------------- help pop-ups
// The "i" button of a box opens its explanation (help.js). A key that ends with @ takes the current mode.
const pop = document.createElement('div');
pop.className = 'pop';
pop.hidden = true;
function closePop() {
  pop.hidden = true;
  document.querySelectorAll('.infobtn[aria-expanded=true]').forEach((b) => b.setAttribute('aria-expanded', 'false'));
}
document.addEventListener('click', (e) => {
  const b = e.target.closest('.infobtn');
  if (!b) {
    if (!e.target.closest('.pop') || e.target.closest('.pop-x')) closePop();
    return;
  }
  e.preventDefault(); // inside a <summary>, the button must not fold the box
  const key = b.dataset.help.replace('@', '_' + mode),
    open = !pop.hidden && pop.dataset.key === key;
  closePop();
  if (open) return;
  const text = (HELP[lang] || HELP.en)[key] || HELP.en[key];
  if (!text) return;
  if (!pop.parentNode) document.body.append(pop);
  pop.dataset.key = key;
  pop.innerHTML = text();
  const wide = !!pop.querySelector('.pop-fig'); // a long explanation with figures opens as a large centred window
  pop.classList.toggle('wide', wide);
  if (wide) pop.insertAdjacentHTML('afterbegin', '<button type="button" class="pop-x" aria-label="×">×</button>');
  pop.scrollTop = 0;
  pop.hidden = false;
  b.setAttribute('aria-expanded', 'true');
  if (wide) {
    pop.style.left = pop.style.top = '';
    return;
  }
  const r = b.getBoundingClientRect(),
    w = pop.offsetWidth,
    hh = pop.offsetHeight,
    left = Math.max(8, Math.min(r.left, innerWidth - w - 8)),
    top = r.bottom + 6 + hh > innerHeight ? Math.max(8, Math.min(r.top - 6 - hh, innerHeight - hh - 8)) : r.bottom + 6;
  pop.style.left = left + scrollX + 'px';
  pop.style.top = (r.bottom + 6 + hh > innerHeight && r.top - 6 - hh < 8 ? Math.max(8, innerHeight - hh - 8) : top) + scrollY + 'px';
});
document.addEventListener('keydown', (e) => e.key === 'Escape' && closePop());

// ----------------------------------------------------------------------------------------------- page
function syncUI() {
  const b = $('runBtn');
  b.textContent = T(phase === 'idle' ? 'run' : phase === 'done' ? 'rerun' : playing ? 'pause' : 'resume');
  $('skipBtn').disabled = phase === 'done';
  $('skipBtn').title = T('skip');
  $('skipBtn').setAttribute('aria-label', T('skip'));
  $('duration').value = String(u.dur);
  $('timeValue').textContent = dec(now, 2) + ' s';
  $('exportCSV').disabled = !sim;
  $('resetBtn').disabled = phase === 'idle';
  $('resetBtn').textContent = T('reset');
  showStatus();
  drawScene();
  renderSide();
  renderCode();
}
// the real bench (bench.html) in its frame: it follows the language and the theme, and reports its height
let benchHeight = 0;
function benchPost() {
  const fr = $('benchFrame');
  if (!fr.contentWindow || !fr.getAttribute('src')) return;
  const top = $('benchWrap').getBoundingClientRect().top + window.scrollY,
    avail = Math.max(420, window.innerHeight - top - 8);
  fr.contentWindow.postMessage({ pendulumImu: 1, lang: lang.toUpperCase(), theme, vh: avail }, location.origin);
  if (window.innerWidth > 980) fr.style.height = avail + 'px';
  else if (benchHeight) fr.style.height = benchHeight + 'px';
}
window.addEventListener('message', (e) => {
  if (e.origin !== location.origin || !e.data || !e.data.pendulumImuBench) return;
  if (e.data.height) benchHeight = e.data.height;
  benchPost();
});
function applyMode() {
  closePop();
  document.querySelectorAll('[data-mode]').forEach((b) => {
    b.classList.toggle('active', b.dataset.mode === mode);
    b.setAttribute('aria-pressed', b.dataset.mode === mode);
    b.title = T('d_' + b.dataset.mode);
  });
  document.querySelectorAll('[data-modes]').forEach((e) => (e.hidden = !e.dataset.modes.split(' ').includes(mode)));
  store('mode', mode);
  if (mode === 'real') {
    if (phase === 'running') playing = false;
    const fr = $('benchFrame');
    if (!fr.getAttribute('src')) fr.src = 'bench.html?embed=1';
    benchPost();
    return;
  }
  renderControls();
  buildPlots();
  syncUI();
}
function translate() {
  document.documentElement.lang = lang;
  document.title = T('title') + ' — ferrucci-lab.com';
  document.querySelectorAll('[data-i]').forEach((e) => (e.textContent = T(e.dataset.i)));
  document.querySelectorAll('.lang-btn').forEach((b) => b.classList.toggle('active', b.dataset.lang === lang));
  $('helpBody').innerHTML = T('helpBody');
  $('helpBtn').title = T('help');
  $('themeBtn').title = T('theme');
  $('exportCSV').textContent = T('csv');
  for (const o of plots) o.ui.refresh();
  appFs.refresh();
  applyMode();
}
$('runBtn').onclick = () => {
  if (phase === 'idle' || phase === 'done') return launch();
  playing = !playing;
  if (playing) {
    t0 = performance.now() - now * 1000;
    requestAnimationFrame(tick);
  }
  syncUI();
};
$('skipBtn').onclick = toEnd;
$('resetBtn').onclick = toIdle;
$('duration').onchange = (e) => {
  u.dur = +e.target.value;
  save();
  toIdle();
};
$('exportCSV').onclick = exportCSV;
$('helpBtn').onclick = () => $('help').showModal();
$('closeHelp').onclick = () => $('help').close();
$('help').onclick = (e) => {
  if (e.target === $('help')) $('help').close();
};
$('themeBtn').onclick = () => {
  theme = theme === 'dark' ? 'light' : 'dark';
  document.documentElement.setAttribute('data-theme', theme);
  store('theme', theme);
  buildPlots();
  drawScene();
  benchPost();
};
document.querySelectorAll('.lang-btn').forEach(
  (b) =>
    (b.onclick = () => {
      lang = b.dataset.lang;
      store('lang', lang);
      translate();
    }),
);
document.querySelectorAll('[data-mode]').forEach(
  (b) =>
    (b.onclick = () => {
      if (mode === 'real' && b.dataset.mode !== 'real' && phase === 'running') toIdle();
      mode = b.dataset.mode;
      history.replaceState(null, '', '#' + mode);
      applyMode();
    }),
);
const appFs = AppFullscreen.install({
  button: $('fsBtn'),
  texts: () => ({ fullscreen: T('full'), exitFullscreen: T('exitFs'), exitPill: T('exit') }),
});
new ResizeObserver(() => drawScene()).observe(cv);
window.addEventListener('resize', () => {
  drawScene();
  benchPost();
});
document.addEventListener('fullscreenchange', () => {
  drawScene();
  benchPost();
});
applyParams();
translate();
if (document.fonts && document.fonts.ready) document.fonts.ready.then(drawScene);
