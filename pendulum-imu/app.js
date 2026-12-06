'use strict';
// Pendulum + IMU simulator: nonlinear pendulum + Pololu AltIMU-10 v6 (independent sensor clocks, filters, quantization, noise).
// Numerical equivalent of modelica/PendulumAltIMU (see the help dialog for the method and its limits). META comes from params.js.
const $ = (id) => document.getElementById(id),
  P0 = Object.fromEntries(META.map((m) => [m.name, m.value])),
  clone = (x) => JSON.parse(JSON.stringify(x));
let p = clone(P0),
  lang = 'fr',
  theme = 'light',
  tab = 'all',
  stages = { truth: true, filter: false, chip: true, host: true, out: false },
  axes = [true, true, true],
  sim = null,
  now = 0,
  playing = false,
  view = [0, 8],
  dirty = false;
const words = {
  settings: ['Parameters', 'Paramètres', 'Parámetros'],
  title: ['Pendulum + IMU', 'Pendule + IMU', 'Péndulo + IMU'],
  subtitle: ['encoder + AltIMU-10 v6', 'codeur + AltIMU-10 v6', 'encoder + AltIMU-10 v6'],
  experiment: ['Experiment', 'Expérience', 'Experimento'],
  run: ['Simulate', 'Simuler', 'Simular'],
  reset: ['Reset', 'Réinitialiser', 'Restablecer'],
  duration: ['Duration (s)', 'Durée (s)', 'Duración (s)'],
  exportModel: ['Export Modelica (.zip)', 'Exporter Modelica (.zip)', 'Exportar Modelica (.zip)'],
  csv: ['CSV', 'CSV', 'CSV'],
  exportHint: [
    'Export the connected MSL 4.0 package with the current parameters. CSV uses the last simulated run.',
    'Exporter le paquet MSL 4.0 connecté avec les paramètres actuels. Le CSV utilise la dernière simulation.',
    'Exporta el paquete MSL 4.0 conectado con los parámetros actuales. El CSV usa la última simulación.',
  ],
  geometry: ['Geometry', 'Géométrie', 'Geometría'],
  vectors: ['Vectors', 'Vecteurs', 'Vectores'],
  geoHint: [
    'World: X right, Y up, Z out of plane. Board axes are projected; dashed arrows are out-of-plane components.',
    'Monde : X à droite, Y vers le haut, Z hors du plan. Axes projetés ; flèches pointillées pour les composantes hors plan.',
    'Mundo: X derecha, Y arriba, Z fuera del plano. Ejes proyectados; flechas punteadas para componentes fuera del plano.',
  ],
  values: ['Instantaneous values', 'Valeurs instantanées', 'Valores instantáneos'],
  registers: ['Host readings', 'Lectures Arduino', 'Lecturas Arduino'],
  invalidHint: [
    '— = no valid register yet. Age is evaluated at the last host read.',
    '— = registre non valide. Âge lors de la dernière lecture Arduino.',
    '— = registro aún no válido. Edad al momento de la última lectura Arduino.',
  ],
  clocks: ['Independent clocks', 'Horloges indépendantes', 'Relojes independientes'],
  clockHint: [
    'Ticks show chip updates and host reads. When ticks coincide, the host reads the previous register (MSL Sample/Hold left limit).',
    'Les traits montrent les mises à jour et lectures. En cas de simultanéité, la lecture utilise le registre précédent (limite gauche MSL Sample/Hold).',
    'Los trazos muestran actualizaciones y lecturas. Si coinciden los relojes, el Arduino lee el registro anterior (límite izquierdo MSL Sample/Hold).',
  ],
  signals: ['Signals', 'Signaux', 'Señales'],
  fitX: ['Fit X', 'Ajuster X', 'Ajustar X'],
  fitY: ['Fit Y', 'Ajuster Y', 'Ajustar Y'],
  fitAll: ['Fit all', 'Tout ajuster', 'Ajustar todo'],
  zoomHint: [
    'Drag sideways to zoom on X, up or down to zoom on Y, diagonally for a window',
    'Glissez sur le côté pour zoomer en X, vers le haut ou le bas pour zoomer en Y, en diagonale pour une fenêtre',
    'Arrastra de lado para ampliar en X, arriba o abajo para ampliar en Y, en diagonal para una ventana',
  ],
  shareCsv: ['Share CSV', 'Partager le CSV', 'Compartir CSV'],
  preparing: ['Preparing the Modelica project…', 'Préparation du projet Modelica…', 'Preparando el proyecto Modelica…'],
  needHttp: [
    'the Modelica package could not be loaded (the export needs the app served over http/https)',
    'le paquet Modelica n’a pas pu être chargé (l’export nécessite l’app servie en http/https)',
    'no se pudo cargar el paquete Modelica (la exportación necesita la app servida por http/https)',
  ],
  acqApp: ['Acquisition app (real bench)', 'App d’acquisition (banc réel)', 'App de adquisición (banco real)'],
  exitFs: ['Exit full screen', 'Quitter le plein écran', 'Salir de pantalla completa'],
  all: ['All', 'Tous', 'Todos'],
  kin: ['Kinematics', 'Cinématique', 'Cinemática'],
  acc: ['Accelerometer', 'Accéléromètre', 'Acelerómetro'],
  gyro: ['Gyroscope', 'Gyroscope', 'Giroscopio'],
  mag: ['Magnetometer', 'Magnétomètre', 'Magnetómetro'],
  pressure: ['Pressure', 'Pression', 'Presión'],
  plotHint: [
    'Click or tap a plot to move the time cursor.',
    'Cliquer ou toucher un graphique pour déplacer le curseur temporel.',
    'Haga clic o toque un gráfico para mover el cursor de tiempo.',
  ],
  local: ['Local simulation · no server', 'Simulation locale · sans serveur', 'Simulación local · sin servidor'],
  help: ['Model & help', 'Modèle et aide', 'Modelo y ayuda'],
  truth: ['Physical truth', 'Grandeur physique', 'Magnitud física'],
  filter: ['Internal LPF', 'Filtre interne', 'Filtro interno'],
  chip: ['Chip registers', 'Registres capteur', 'Registros sensor'],
  host: ['Arduino read', 'Lecture Arduino', 'Lectura Arduino'],
  out: ['Arduino LPF', 'Filtre Arduino', 'Filtro Arduino'],
  ready: ['Simulation ready', 'Simulation prête', 'Simulación lista'],
  changed: ['Parameters changed — simulate again', 'Paramètres modifiés — relancer', 'Parámetros modificados — volver a simular'],
  running: ['Simulating…', 'Simulation…', 'Simulando…'],
  full: ['Full screen', 'Plein écran', 'Pantalla completa'],
  exit: ['Exit full screen (Esc)', 'Quitter le plein écran (Échap)', 'Salir de pantalla completa (Esc)'],
  theme: ['Light / dark theme', 'Thème clair / sombre', 'Tema claro / oscuro'],
  play: ['Play', 'Lecture', 'Reproducir'],
  pause: ['Pause', 'Pause', 'Pausa'],
  angle: ['Angle / encoder', 'Angle / codeur', 'Ángulo / encoder'],
  angular: ['Angular velocity', 'Vitesse angulaire', 'Velocidad angular'],
  alpha: ['Angular acceleration', 'Accélération angulaire', 'Aceleración angular'],
  linear: ['Linear accelerations at IMU', 'Accélérations linéaires IMU', 'Aceleraciones lineales IMU'],
  vel: ['Tangential velocity', 'Vitesse tangentielle', 'Velocidad tangencial'],
  energy: ['Energy', 'Énergie', 'Energía'],
  age: ['Data age at read', 'Âge à la lecture', 'Edad al leer'],
  time: ['Time', 'Temps', 'Tiempo'],
  sensor: ['Sensor', 'Capteur', 'Sensor'],
  error: ['Invalid parameters', 'Paramètres invalides', 'Parámetros inválidos'],
  mechanics: ['Mechanics', 'Mécanique', 'Mecánica'],
  mount: ['Mounting', 'Montage', 'Montaje'],
  acq: ['Acquisition & clocks', 'Acquisition et horloges', 'Adquisición y relojes'],
  internal: ['Internal filters', 'Filtres internes', 'Filtros internos'],
  hostfilters: ['Arduino filters', 'Filtres Arduino', 'Filtros Arduino'],
  env: ['Environment & encoder', 'Environnement et codeur', 'Entorno y encoder'],
  ranges: ['Ranges & quantization', 'Gammes et quantification', 'Rangos y cuantificación'],
  noise: ['Calibration & noise', 'Étalonnage et bruit', 'Calibración y ruido'],
  advanced: ['Advanced parameters', 'Paramètres avancés', 'Parámetros avanzados'],
  rot: ['Board rotation', 'Rotation de la carte', 'Rotación de la placa'],
  ticks: ['ticks', 'échantillons', 'muestras'],
  modelSaved: ['Modelica project exported', 'Projet Modelica exporté', 'Proyecto Modelica exportado'],
  csvSaved: ['CSV exported', 'CSV exporté', 'CSV exportado'],
  encoder: ['Encoder', 'Codeur', 'Encoder'],
};
const T = (k) => words[k]?.[['en', 'fr', 'es'].indexOf(lang)] ?? k;
// ---------- modes ----------
// feel:   what the board feels (ideal physical quantities along its axes)
// data:   what the sensors deliver (clocks, filters, registers) and the Arduino conversion to units, in float
// fusion: the estimators of θ and ω, computed as on the Arduino (every Ts, single-precision float)
// real:   the real bench (bench.html in a frame: Web Serial acquisition)
const MODES = ['feel', 'data', 'fusion', 'real'];
const MODE_GROUPS = {
  feel: ['Mechanics', 'Mounting', 'Environment and encoder'],
  data: ['Acquisition', 'Internal filters', 'Arduino filters', 'Ranges and quantization', 'Calibration and noise'],
  fusion: ['Arduino filters'],
  real: [],
};
let mode = 'feel';
const est = { tau: 0.5, rKnown: true, r: 0.2 };
Object.assign(words, {
  m_feel: ['1 · What the board feels', '1 · Ce que ressent la carte', '1 · Lo que siente la placa'],
  m_data: ['2 · Board data', '2 · Données de la carte', '2 · Datos de la placa'],
  m_fusion: ['3 · Sensor fusion', '3 · Fusion de capteurs', '3 · Fusión de sensores'],
  m_real: ['4 · Real board', '4 · Carte réelle', '4 · Placa real'],
  d_feel: [
    'Place the board on the pendulum (distance to the axis, orientation) and see the ideal physical quantities along its axes: specific force, angular velocity, magnetic field, pressure. No noise, no sampling, no quantization.',
    'Placez la carte sur le pendule (distance à l’axe, orientation) et observez les grandeurs physiques idéales selon ses axes : force spécifique, vitesse angulaire, champ magnétique, pression. Sans bruit, sans échantillonnage, sans quantification.',
    'Coloque la placa en el péndulo (distancia al eje, orientación) y observe las magnitudes físicas ideales en sus ejes: fuerza específica, velocidad angular, campo magnético, presión. Sin ruido, sin muestreo, sin cuantificación.',
  ],
  d_data: [
    'What the sensors really deliver: output rates, internal filters, integer registers. The Arduino reads them every Ts and multiplies by the scale factors, in single-precision float as on an UNO, to get back to the units of mode 1.',
    'Ce que les capteurs délivrent réellement : cadences de sortie, filtres internes, registres entiers. L’Arduino les lit tous les Ts et les multiplie par les facteurs d’échelle, en flottant simple précision comme sur un UNO, pour retrouver les unités du mode 1.',
    'Lo que los sensores entregan realmente: frecuencias de salida, filtros internos, registros enteros. El Arduino los lee cada Ts y los multiplica por los factores de escala, en punto flotante de simple precisión como en un UNO, para volver a las unidades del modo 1.',
  ],
  d_fusion: [
    'As if we were on the Arduino: at every sample, with the accelerometer and gyroscope readings only, estimate the angle θ and the angular velocity ω. The simulation knows the true values, so each estimator can be judged.',
    'Comme si nous étions sur l’Arduino : à chaque échantillon, avec les seules lectures de l’accéléromètre et du gyroscope, estimer l’angle θ et la vitesse angulaire ω. La simulation connaît les vraies valeurs : on peut juger chaque estimateur.',
    'Como si estuviéramos en el Arduino: en cada muestra, solo con las lecturas del acelerómetro y del giróscopo, estimar el ángulo θ y la velocidad angular ω. La simulación conoce los valores verdaderos, así se puede juzgar cada estimador.',
  ],
  d_real: [
    'The real bench over USB (Chrome or Edge on a computer): raw data of the encoder and the AltIMU-10 v6, live estimation against the encoder, CSV recording.',
    'Le banc réel par USB (Chrome ou Edge sur ordinateur) : données brutes du codeur et de l’AltIMU-10 v6, estimation en direct comparée au codeur, enregistrement CSV.',
    'El banco real por USB (Chrome o Edge en una computadora): datos crudos del encoder y del AltIMU-10 v6, estimación en vivo comparada con el encoder, grabación CSV.',
  ],
  h_est: ['Estimator (on the Arduino)', 'Estimateur (sur l’Arduino)', 'Estimador (en el Arduino)'],
  tau: ['Complementary filter τ', 'Filtre complémentaire τ', 'Filtro complementario τ'],
  rKnown: ['Distance r known (the real one)', 'Distance r connue (la vraie)', 'Distancia r conocida (la real)'],
  rEst: ['Distance r used by the algorithm', 'Distance r utilisée par l’algorithme', 'Distancia r usada por el algoritmo'],
  estHint: [
    'Readings turned back to the pendulum axes (mounting known): X tangent, Y towards the axis, Z along the axis. Raw tilt: θ = atan2(fX, fY). Compensated: θ = atan2(fX − r·α/g, fY − r·ω²/g), with ω and α from the gyroscope. Integrated gyroscope: starts at the encoder angle, then the gyroscope alone. Complementary filter: gyroscope at short term, accelerometer at long term.',
    'Lectures ramenées aux axes du pendule (montage connu) : X tangent, Y vers l’axe, Z selon l’axe. Inclinaison brute : θ = atan2(fX, fY). Compensée : θ = atan2(fX − r·α/g, fY − r·ω²/g), avec ω et α issus du gyroscope. Gyroscope intégré : part de l’angle du codeur, puis le gyroscope seul. Filtre complémentaire : gyroscope à court terme, accéléromètre à long terme.',
    'Lecturas llevadas a los ejes del péndulo (montaje conocido): X tangente, Y hacia el eje, Z según el eje. Inclinación bruta: θ = atan2(fX, fY). Compensada: θ = atan2(fX − r·α/g, fY − r·ω²/g), con ω y α del giróscopo. Giróscopo integrado: parte del ángulo del encoder, luego solo el giróscopo. Filtro complementario: giróscopo a corto plazo, acelerómetro a largo plazo.',
  ],
  thTrue: ['θ true', 'θ vrai', 'θ verdadero'],
  thGyro: ['integrated gyroscope', 'gyroscope intégré', 'giróscopo integrado'],
  thAccN: ['accelerometer (raw tilt)', 'accéléromètre (inclinaison brute)', 'acelerómetro (inclinación bruta)'],
  thAccC: ['accelerometer (compensated)', 'accéléromètre (compensé)', 'acelerómetro (compensado)'],
  thComp: ['complementary filter', 'filtre complémentaire', 'filtro complementario'],
  wTrue: ['ω true', 'ω vrai', 'ω verdadero'],
  wGyro: ['gyroscope', 'gyroscope', 'giróscopo'],
  wEnc: ['encoder derivative', 'dérivée du codeur', 'derivada del encoder'],
  p_theta: ['Angle θ: estimates', 'Angle θ : estimations', 'Ángulo θ: estimaciones'],
  p_thErr: ['Angle error (estimate − true)', 'Erreur d’angle (estimation − vrai)', 'Error de ángulo (estimación − verdadero)'],
  p_omega: ['Angular velocity ω', 'Vitesse angulaire ω', 'Velocidad angular ω'],
  p_wErr: ['ω error (estimate − true)', 'Erreur sur ω (estimation − vrai)', 'Error de ω (estimación − verdadero)'],
  rms: ['RMS error', 'Erreur RMS', 'Error RMS'],
  estimator: ['Estimator', 'Estimateur', 'Estimador'],
  h_code: ['Arduino code (UNO, float = 32 bits)', 'Code Arduino (UNO, float = 32 bits)', 'Código Arduino (UNO, float = 32 bits)'],
  raw: ['raw (LSB)', 'brut (LSB)', 'crudo (LSB)'],
  scale: ['× scale', '× échelle', '× escala'],
  floatVal: ['= float', '= float', '= float'],
  ideal: ['ideal (mode 1)', 'idéal (mode 1)', 'ideal (modo 1)'],
  benchTitle: ['Real bench', 'Banc réel', 'Banco real'],
});

// ---------- mode 3: the estimators, as they would run on the Arduino ----------
// One pass over the Arduino samples (every Ts), every operation rounded to single precision (float on an UNO).
// Inputs: accelerometer [g] and gyroscope [°/s] after the Arduino conversion (and Arduino low-pass, if any).
// The mounting rotation Q is supposed known: the readings are turned back to the pendulum axes
// (X tangent, Y towards the axis, Z along the axis). Row: [t, θ true, encoder, θ gyro, θ acc raw, θ acc compensated,
// θ complementary, ω true, ω gyro, ω encoder, then the errors of columns 2-6, 8, 9 against the true values].
function estimate(s) {
  const f = Math.fround,
    P = s.P,
    Ts = f(P.Ts),
    A = s.chans[0].out,
    Gy = s.chans[1].out,
    r = f(est.rKnown ? P.rIMU : est.r),
    a = f(est.tau / (est.tau + P.Ts)),
    kAl = f(P.Ts / (0.015 + P.Ts)),
    DEG = f(D2R),
    G = f(G0),
    rows = [],
    sq = Array(7).fill(0),
    cnt = Array(7).fill(0);
  let thG = NaN,
    thC = NaN,
    wPrev = NaN,
    alF = f(0),
    encPrev = NaN;
  const near = (x, ref) => x + 360 * Math.round((ref - x) / 360);
  for (let k = 0; k < s.hostRows.length; k++) {
    const h = s.hostRows[k],
      thT = h[1],
      wT = h[2],
      enc = h[4];
    const row = [h[0], thT, enc, NaN, NaN, NaN, NaN, wT, NaN, k > 0 ? (enc - encPrev) / P.Ts : NaN];
    encPrev = enc;
    const ar = A[k].slice(1),
      gr = Gy[k].slice(1);
    if (ar.every(Number.isFinite) && gr.every(Number.isFinite)) {
      const an = mv(s.Q, ar).map(f),
        w = f(mv(s.Q, gr)[2]);
      if (Number.isFinite(wPrev)) alF = f(alF + kAl * f(f(w - wPrev) / Ts - alF)); // angular acceleration, low-pass 15 ms
      const wr = f(w * DEG),
        ref = Number.isFinite(thC) ? thC : 0,
        thN = near(f(Math.atan2(an[0], an[1]) / DEG), ref),
        thA = near(f(Math.atan2(f(an[0] - f(r * alF * DEG) / G), f(an[1] - f(r * wr * wr) / G)) / DEG), ref);
      thG = Number.isFinite(thG) ? f(thG + f(0.5) * f(w + wPrev) * Ts) : f(enc); // trapezoid; an integrator needs a starting value: the encoder angle at the first sample
      thC = Number.isFinite(thC) ? f(a * f(thC + w * Ts) + f(1 - a) * thA) : thA;
      wPrev = w;
      row[3] = thG;
      row[4] = thN;
      row[5] = thA;
      row[6] = thC;
      row[8] = w;
    }
    [2, 3, 4, 5, 6, 8, 9].forEach((col, j) => {
      const e = row[col] - (col < 7 ? thT : wT);
      row.push(e);
      if (Number.isFinite(e)) {
        sq[j] += e * e;
        cnt[j]++;
      }
    });
    rows.push(row);
  }
  return { rows, rms: sq.map((v, j) => (cnt[j] ? Math.sqrt(v / cnt[j]) : NaN)), r, a };
}
const EST_SERIES = [
  ['encoder', 2, 'data-o'],
  ['thGyro', 3, 'data-p'],
  ['thAccN', 4, 'data-r'],
  ['thAccC', 5, 'data-g'],
  ['thComp', 6, 'data-t'],
];
const fusionDefs = [
  { key: 'p_theta', unit: '°', custom: [['thTrue', 'kin', 1, 'data-b'], ...EST_SERIES.map(([k, i, c]) => [k, 'est', i, c])] },
  { key: 'p_thErr', unit: '°', custom: EST_SERIES.map(([k, i, c], j) => [k, 'est', 10 + j, c]) },
  {
    key: 'p_omega',
    unit: '°/s',
    custom: [
      ['wTrue', 'kin', 2, 'data-b'],
      ['wGyro', 'est', 8, 'data-t'],
      ['wEnc', 'est', 9, 'data-o'],
    ],
  },
  {
    key: 'p_wErr',
    unit: '°/s',
    custom: [
      ['wGyro', 'est', 15, 'data-t'],
      ['wEnc', 'est', 16, 'data-o'],
    ],
  },
];
const feelDefs = () => [
  { key: 'angle', unit: '°', series: [['θ', 1, 'data-b']] },
  ...names.map((key, i) => ({ key, unit: units[i], sensor: i, only: 'truth' })),
  kinDefs[4],
];
function renderRms() {
  if (!sim || !sim.est) return;
  const rms = sim.est.rms,
    row = (k, v, u) => `<tr><td>${T(k)}</td><td class="mono">${fmt(v, 2)} ${u}</td></tr>`;
  $('rmsTable').innerHTML =
    `<table class="clock-table"><thead><tr><th>θ · ${T('estimator')}</th><th>${T('rms')}</th></tr></thead><tbody>` +
    EST_SERIES.map(([k], j) => row(k, rms[j], '°')).join('') +
    `</tbody><thead><tr><th>ω · ${T('estimator')}</th><th>${T('rms')}</th></tr></thead><tbody>` +
    row('wGyro', rms[5], '°/s') +
    row('wEnc', rms[6], '°/s') +
    '</tbody></table>';
}
// The lines an Arduino program would hold for the current settings (shown, not run: the app computes the same in float).
function renderCode() {
  if (!sim) return;
  const P = sim.P,
    c = sim.c,
    num = (v) => String(Number(Math.fround(v).toPrecision(7)));
  let s;
  if (mode === 'fusion') {
    const e = sim.est;
    s = `// every Ts = ${num(P.Ts)} s. ax, ay [g] and gz [°/s]: readings in the pendulum axes
// (X tangent, Y towards the axis, Z along the axis), already converted to units (mode 2)
const float Ts = ${num(P.Ts)}f, R = ${num(e.r)}f;        // R: distance from the axis to the board [m]
const float A  = ${num(e.a)}f;                     // tau / (tau + Ts), tau = ${num(est.tau)} s
const float K  = ${num(Math.fround(P.Ts / (0.015 + P.Ts)))}f;                     // low-pass of the angular acceleration (15 ms)
const float DEG = 0.01745329f, G = 9.80665f;

float w  = gz;                                  // angular velocity [deg/s]: the gyroscope, directly
al += K * ((w - w_prev) / Ts - al);             // angular acceleration [deg/s2]
float wr = w * DEG;
float th_acc = atan2f(ax - R * al * DEG / G,    // tilt from the accelerometer, without the
                      ay - R * wr * wr / G) / DEG;  // tangential and centripetal accelerations
th_gyro += 0.5f * (w + w_prev) * Ts;            // integrated gyroscope (starts at the encoder angle): drifts
th = A * (th + w * Ts) + (1.0f - A) * th_acc;   // complementary filter
w_prev = w;`;
  } else {
    const mag = { 4: 6842, 8: 3421, 12: 2281, 16: 1711 }[P.magRange_G];
    s = `// AltIMU-10 v6: LSM6DSO ±${P.accRange_g} g, ±${P.gyroRange_dps} °/s; LIS3MDL ±${P.magRange_G} gauss; LPS22DF
// On an UNO, float is 32 bits (about 7 digits) and double is the same type.
const float S_A = ${num(c.q[0])}f;        // g per LSB
const float S_G = ${num(c.q[1])}f;        // deg/s per LSB
const float S_M = 100.0f / ${mag}.0f;     // microtesla per LSB (${mag} LSB per gauss)
const float S_P = 1.0f / 4096.0f;       // hPa per LSB

int16_t raw_ax, raw_gz, raw_mx;  int32_t raw_p;   // registers read over I2C
float ax = raw_ax * S_A;         // [g]
float gz = raw_gz * S_G;         // [deg/s]
float mx = raw_mx * S_M;         // [microtesla]
float p  = raw_p  * S_P;         // [hPa]`;
  }
  $('codeBox').textContent = s;
}
function refreshEstimate() {
  if (!sim) return;
  sim.est = estimate(sim);
  renderRms();
  renderCode();
  if (mode === 'fusion') {
    buildPlots();
    renderGeom();
  }
}
function syncEstControls() {
  $('tau').value = $('tauSlider').value = est.tau;
  $('rKnown').checked = est.rKnown;
  $('rEst').value = est.rKnown && sim ? sim.P.rIMU : est.r;
  $('rEst').disabled = est.rKnown;
}
// the real bench (bench.html) in its frame: it follows the language and the theme, and reports its height
function benchPost() {
  const fr = $('benchFrame');
  if (!fr.contentWindow || !fr.src) return;
  const top = $('benchWrap').getBoundingClientRect().top + window.scrollY;
  const avail = Math.max(420, window.innerHeight - top - 8);
  fr.contentWindow.postMessage({ pendulumImu: 1, lang: lang.toUpperCase(), theme, vh: avail }, location.origin);
  if (window.innerWidth > 980) fr.style.height = avail + 'px';
  else if (benchHeight) fr.style.height = benchHeight + 'px';
}
let benchHeight = 0;
window.addEventListener('message', (e) => {
  if (e.origin !== location.origin || !e.data || !e.data.pendulumImuBench) return;
  if (e.data.height) benchHeight = e.data.height;
  benchPost();
});
function applyMode() {
  document.body.dataset.mode = mode;
  document.querySelectorAll('[data-mode]').forEach((b) => {
    b.classList.toggle('active', b.dataset.mode === mode);
    b.setAttribute('aria-pressed', b.dataset.mode === mode);
  });
  document.querySelectorAll('[data-modes]').forEach((e) => (e.hidden = !e.dataset.modes.split(' ').includes(mode)));
  $('modeDesc').textContent = T('d_' + mode);
  store('mode', mode);
  if (mode === 'real') {
    playing = false;
    syncDependent();
    const fr = $('benchFrame');
    if (!fr.src) fr.src = 'bench.html?embed=1';
    benchPost();
    return;
  }
  renderParams();
  syncEstControls();
  renderRms();
  renderCode();
  buildPlots();
  renderAll();
}
const groups = {
  Mechanics: 'mechanics',
  Mounting: 'mount',
  Acquisition: 'acq',
  'Internal filters': 'internal',
  'Arduino filters': 'hostfilters',
  'Environment and encoder': 'env',
  'Ranges and quantization': 'ranges',
  'Calibration and noise': 'noise',
};
const labels = {
  L: ['Length', 'Longueur', 'Longitud'],
  m: ['Mass', 'Masse', 'Masa'],
  b: ['Viscous damping', 'Frottement visqueux', 'Rozamiento viscoso'],
  g: ['Gravity', 'Gravité', 'Gravedad'],
  theta0_deg: ['Initial angle', 'Angle initial', 'Ángulo inicial'],
  omega0_deg: ['Initial angular velocity', 'Vitesse angulaire initiale', 'Velocidad angular inicial'],
  rIMU: ['IMU distance from pivot', 'Distance IMU–axe', 'Distancia IMU–eje'],
  roll_deg: ['Roll (X)', 'Roulis (X)', 'Roll (X)'],
  pitch_deg: ['Pitch (Y)', 'Tangage (Y)', 'Pitch (Y)'],
  yaw_deg: ['Yaw (Z)', 'Lacet (Z)', 'Yaw (Z)'],
  Ts: ['Arduino period', 'Période Arduino', 'Período Arduino'],
  followFirmware: ['Follow firmware ODR', 'Suivre ODR du firmware', 'ODR según firmware'],
  odrAccUser: ['Accelerometer ODR', 'ODR accéléromètre', 'ODR acelerómetro'],
  odrGyroUser: ['Gyroscope ODR', 'ODR gyroscope', 'ODR giroscopio'],
  odrMag: ['Magnetometer ODR', 'ODR magnétomètre', 'ODR magnetómetro'],
  odrPressure: ['Barometer ODR', 'ODR baromètre', 'ODR barómetro'],
  phaseAcc: ['Accelerometer phase', 'Phase accéléromètre', 'Fase acelerómetro'],
  phaseGyro: ['Gyroscope phase', 'Phase gyroscope', 'Fase giroscopio'],
  phaseMag: ['Magnetometer phase', 'Phase magnétomètre', 'Fase magnetómetro'],
  phasePressure: ['Barometer phase', 'Phase baromètre', 'Fase barómetro'],
  enableInternalFilters: ['Enable internal filters', 'Activer filtres internes', 'Activar filtros internos'],
  internalDigitalEquivalent: ['Digital equivalent LPF', 'Filtre équivalent discret', 'Filtro equivalente discreto'],
  accLPF2: ['Accelerometer LPF2', 'LPF2 accéléromètre', 'LPF2 acelerómetro'],
  accHPCF: ['LPF2 cutoff code', 'Code de coupure LPF2', 'Código de corte LPF2'],
  gyroLPF1: ['Gyroscope LPF1', 'LPF1 gyroscope', 'LPF1 giroscopio'],
  gyroFTYPE: ['Gyroscope FTYPE code', 'Code FTYPE gyroscope', 'Código FTYPE giroscopio'],
  gyroBandwidthOverride: ['Gyroscope bandwidth override', 'Bande passante gyro imposée', 'Ancho de banda gyro forzado'],
  magBandwidth: ['Magnetometer bandwidth', 'Bande passante magnétomètre', 'Ancho de banda magnetómetro'],
  pressureAVG: ['Pressure AVG code', 'Code AVG pression', 'Código AVG presión'],
  pressureExplicitAverage: ['Explicit averaging (boxcar)', 'Moyenne explicite', 'Promedio explícito'],
  pressureLPF1: ['Pressure LPF1', 'LPF1 pression', 'LPF1 presión'],
  pressureLPF9: ['LPF1 ODR/9 instead of ODR/4', 'LPF1 ODR/9 au lieu de ODR/4', 'LPF1 ODR/9 en vez de ODR/4'],
  hostFcAcc: ['Accelerometer cutoff', 'Coupure accéléromètre', 'Corte acelerómetro'],
  hostFcGyro: ['Gyroscope cutoff', 'Coupure gyroscope', 'Corte giroscopio'],
  hostFcMag: ['Magnetometer cutoff', 'Coupure magnétomètre', 'Corte magnetómetro'],
  hostFcPressure: ['Pressure cutoff', 'Coupure pression', 'Corte presión'],
  encoderPPR: ['Encoder counts/rev', 'Points codeur/tour', 'Cuentas encoder/vuelta'],
  Bworld_uT: ['World magnetic field XYZ', 'Champ magnétique monde XYZ', 'Campo magnético mundo XYZ'],
  pPivot_hPa: ['Pressure at pivot', 'Pression à l’axe', 'Presión en el eje'],
  Tair_K: ['Air temperature', 'Température air', 'Temperatura del aire'],
  Rair: ['Air gas constant', 'Constante air', 'Constante del aire'],
  accRange_g: ['Accelerometer full scale', 'Pleine échelle accéléro', 'Rango acelerómetro'],
  gyroRange_dps: ['Gyroscope full scale', 'Pleine échelle gyro', 'Rango giroscopio'],
  magRange_G: ['Magnetometer full scale', 'Pleine échelle magnétomètre', 'Rango magnetómetro'],
  quantize: ['Enable quantization', 'Activer quantification', 'Activar cuantificación'],
  enableNoise: ['Enable sampled noise', 'Activer bruit échantillonné', 'Activar ruido muestreado'],
};
const scalarControls = {
  L: [0.1, 2, 0.01, 'm'],
  m: [0.05, 3, 0.05, 'kg'],
  b: [0, 1, 0.005, 'N·m·s/rad'],
  g: [0, 20, 0.01, 'm/s²'],
  theta0_deg: [-180, 180, 1, '°'],
  omega0_deg: [-360, 360, 1, '°/s'],
  rIMU: [0, 2, 0.01, 'm'],
  roll_deg: [-180, 180, 1, '°'],
  pitch_deg: [-180, 180, 1, '°'],
  yaw_deg: [-180, 180, 1, '°'],
  Ts: [0.001, 0.2, 0.001, 's'],
};
const inertial = [12.5, 26, 52, 104, 208, 417, 833, 1667, 3333, 6667],
  opts = {
    odrAccUser: inertial,
    odrGyroUser: inertial,
    odrMag: [0.625, 1.25, 2.5, 5, 10, 20, 40, 80],
    odrPressure: [1, 4, 10, 25, 50, 75, 100, 200],
    accRange_g: [2, 4, 8, 16],
    gyroRange_dps: [125, 250, 500, 1000, 2000],
    magRange_G: [4, 8, 12, 16],
    accHPCF: [0, 1, 2, 3, 4, 5, 6, 7],
    gyroFTYPE: [0, 1, 2, 3, 4, 5, 6, 7],
    pressureAVG: [0, 1, 2, 3, 4, 5, 6, 7],
  };
function labelFor(m) {
  return labels[m.name]?.[['en', 'fr', 'es'].indexOf(lang)] ?? m.name;
}
function setStatus(s, err = false) {
  $('status').textContent = s;
  $('status').classList.toggle('error', err);
}
function changed() {
  dirty = true;
  playing = false;
  setStatus(T('changed'));
  $('exportCSV').disabled = true;
  syncDependent();
}
function renderParams() {
  const host = $('params');
  const open = new Set([...host.querySelectorAll('details[open]')].map((x) => x.dataset.group));
  host.replaceChildren();
  for (const [g, key] of Object.entries(groups)) {
    if (!MODE_GROUPS[mode].includes(g)) continue;
    const card = document.createElement('section');
    card.className = 'card';
    card.style.marginBottom = '12px';
    const compact = ['Mechanics', 'Mounting', 'Acquisition'].includes(g);
    let body = card;
    if (compact) {
      const h = document.createElement('h2');
      h.textContent = T(key);
      card.append(h);
    } else {
      const d = document.createElement('details');
      d.dataset.group = g;
      d.style.cssText = 'margin:0;padding:0;border:0';
      d.open = open.has(g);
      const s = document.createElement('summary');
      s.textContent = T(key);
      d.append(s);
      card.append(d);
      body = d;
    }
    for (const m of META.filter((a) => a.group === g)) {
      let n = m.name;
      const wrap = document.createElement('div');
      wrap.className = 'parameter';
      wrap.title = m.desc;
      const lab = document.createElement('label');
      lab.textContent = labelFor(m);
      lab.htmlFor = 'p_' + n;
      const cfg = scalarControls[n];
      if (cfg || opts[n]) {
        const unit = document.createElement('span');
        unit.className = 'units';
        unit.textContent =
          cfg?.[3] ?? (n.startsWith('odr') ? 'Hz' : n === 'gyroRange_dps' ? '°/s' : n === 'accRange_g' ? 'g' : n === 'magRange_G' ? 'G' : '');
        lab.append(unit);
      }
      if (m.type === 'Boolean') {
        const l = document.createElement('label');
        l.className = 'check';
        const a = document.createElement('input');
        a.id = 'p_' + n;
        a.type = 'checkbox';
        a.checked = p[n];
        a.onchange = () => {
          p[n] = a.checked;
          changed();
          scheduleRun();
        };
        l.append(a, document.createTextNode(labelFor(m)));
        wrap.append(l);
      } else {
        wrap.append(lab);
        const c = document.createElement('div');
        c.className = 'control';
        if (Array.isArray(p[n])) {
          c.classList.add('vectors');
          p[n].forEach((v, i) => {
            let a = document.createElement('input');
            a.type = 'number';
            a.step = 'any';
            a.value = v;
            a.setAttribute('aria-label', n + ' ' + ['X', 'Y', 'Z'][i]);
            a.onchange = () => {
              p[n][i] = a.valueAsNumber;
              changed();
              scheduleRun();
            };
            c.append(a);
          });
        } else if (opts[n]) {
          let a = document.createElement('select');
          a.id = 'p_' + n;
          opts[n].forEach((v) => {
            let o = new Option(n === 'pressureAVG' ? `${v} (${4 * 2 ** v})` : v, v);
            a.append(o);
          });
          a.value = p[n];
          a.onchange = () => {
            p[n] = Number(a.value);
            changed();
            scheduleRun();
          };
          c.append(a);
        } else {
          let a = document.createElement('input');
          a.type = 'number';
          a.id = 'p_' + n;
          a.step = m.type === 'Integer' ? '1' : 'any';
          a.value = p[n];
          if (cfg) {
            let r = document.createElement('input');
            r.type = 'range';
            [r.min, r.max, r.step] = cfg;
            r.value = p[n];
            r.setAttribute('aria-label', labelFor(m));
            r.oninput = () => {
              a.value = r.value;
              p[n] = Number(r.value);
              changed();
              scheduleRun();
            };
            c.append(r);
            a.onchange = () => {
              p[n] = a.valueAsNumber;
              r.value = p[n];
              changed();
              scheduleRun();
            };
          } else {
            a.onchange = () => {
              p[n] = a.valueAsNumber;
              changed();
              scheduleRun();
            };
          }
          c.append(a);
        }
        wrap.append(c);
      }
      body.append(wrap);
    }
    host.append(card);
  }
  syncDependent();
}
function syncDependent() {
  for (const k of ['odrAccUser', 'odrGyroUser']) {
    const a = $('p_' + k);
    if (a) a.disabled = p.followFirmware;
  }
  const s = $('playBtn');
  s.disabled = dirty;
  s.textContent = playing ? '❚❚' : '▶';
}
let pendingRun;
function scheduleRun() {
  clearTimeout(pendingRun);
  pendingRun = setTimeout(() => run(), 250);
}
function translate() {
  document.documentElement.lang = lang;
  document.querySelectorAll('[data-i]').forEach((e) => (e.textContent = T(e.dataset.i)));
  document.querySelectorAll('[data-lang]').forEach((b) => {
    b.classList.toggle('active', b.dataset.lang === lang);
    b.setAttribute('aria-pressed', b.dataset.lang === lang);
  });
  appFs.refresh();
  $('exportCSV').textContent = T(ShareExport.wantsShare('text/csv') ? 'shareCsv' : 'csv');
  $('themeBtn').title = T('theme');
  $('helpBtn').title = T('help');
  $('playBtn').title = T(playing ? 'pause' : 'play');
  renderParams();
  buildPlots();
  plotEls.forEach((o) => o.ui.refresh());
  buildHelp();
  $('modeDesc').textContent = T('d_' + mode);
  $('benchFrame').title = T('benchTitle');
  syncEstControls();
  renderRms();
  renderCode();
  benchPost();
  setStatus(dirty ? T('changed') : T('ready'));
  renderAll();
}
const D2R = Math.PI / 180,
  G0 = 9.80665,
  TAU = 2 * Math.PI,
  EPS = 1e-10;
const mul = (a, b) => a.map((r) => b[0].map((_, j) => r.reduce((s, v, k) => s + v * b[k][j], 0))),
  trMul = (a, b) => a[0].map((_, j) => a.reduce((s, r, i) => s + r[j] * b[i], 0)),
  mv = (a, b) => a.map((r) => r.reduce((s, v, i) => s + v * b[i], 0));
const rz = (a) => [
    [Math.cos(a), -Math.sin(a), 0],
    [Math.sin(a), Math.cos(a), 0],
    [0, 0, 1],
  ],
  ry = (a) => [
    [Math.cos(a), 0, Math.sin(a)],
    [0, 1, 0],
    [-Math.sin(a), 0, Math.cos(a)],
  ],
  rx = (a) => [
    [1, 0, 0],
    [0, Math.cos(a), -Math.sin(a)],
    [0, Math.sin(a), Math.cos(a)],
  ];
const baseGyro = [4.2, 8.3, 16.6, 33, 66.8, 135.9, 295.5, 1108.1, 1320.7, 1441.8],
  extraGyro = [
    [4.2, 4.2, 4.2, 4.2, 4.2, 4.2, 4.1, 3.9],
    [8.3, 8.3, 8.3, 8.3, 8.3, 8.3, 7.8, 6.7],
    [16.6, 16.6, 16.6, 16.6, 16.7, 16.8, 13.4, 9.7],
    [33, 33, 33, 33, 33, 31, 19, 11.5],
    [67, 67, 67, 67, 62.4, 43.2, 23.1, 12.2],
    [136.6, 130.5, 120.3, 137.1, 86.7, 48, 24.6, 12.4],
    [239.2, 192.4, 154.2, 281.8, 96.6, 49.4, 25, 12.5],
  ];
const names = ['acc', 'gyro', 'mag', 'pressure'],
  pole = (fc, Ts) => {
    if (fc <= 0) return 0;
    let d = 2 - Math.cos(TAU * fc * Ts);
    return 1 / (d + Math.sqrt(Math.max(0, d * d - 1)));
  };
function config(P) {
  const firmware = P.Ts >= 0.02 ? 104 : P.Ts >= 0.01 ? 208 : 417,
    a = P.followFirmware ? firmware : P.odrAccUser,
    g = P.followFirmware ? firmware : P.odrGyroUser,
    i = inertial.indexOf(g);
  let gb = P.gyroBandwidthOverride || (!P.gyroLPF1 ? baseGyro[i] : extraGyro[i]?.[P.gyroFTYPE]);
  let rates = [a, g, P.odrMag, P.odrPressure],
    fc = [
      a / (P.accLPF2 ? [4, 10, 20, 45, 100, 200, 400, 800][P.accHPCF] : 2),
      gb,
      P.magBandwidth,
      P.odrPressure / (P.pressureLPF1 ? (P.pressureLPF9 ? 9 : 4) : 2),
    ];
  if (P.pressureExplicitAverage && !P.pressureLPF1) fc[3] = 0;
  if (!P.enableInternalFilters) fc = fc.map(() => 0);
  return {
    rates,
    fc,
    gb,
    phases: [P.phaseAcc, P.phaseGyro, P.phaseMag, P.phasePressure],
    host: [P.hostFcAcc, P.hostFcGyro, P.hostFcMag, P.hostFcPressure],
    q: [(0.000061 * P.accRange_g) / 2, (0.00875 * P.gyroRange_dps) / 250, 100 / { 4: 6842, 8: 3421, 12: 2281, 16: 1711 }[P.magRange_G], 1 / 4096],
    limits: [
      [-P.accRange_g, P.accRange_g],
      [-P.gyroRange_dps, P.gyroRange_dps],
      [-100 * P.magRange_G, 100 * P.magRange_G],
      [260, 1260],
    ],
    gain: [P.accGain, P.gyroGain, P.magGain, [P.pressureGain]],
    bias: [P.accBias_g, P.gyroBias_dps, P.magBias_uT, [P.pressureBias_hPa]],
    sigma: [P.sigmaAcc_g, P.sigmaGyro_dps, P.sigmaMag_uT, [P.sigmaPressure_hPa]],
    drift: [[0, 0, 0], P.gyroDrift_dps_s, [0, 0, 0], [0]],
  };
}
function validate(P, d) {
  for (const m of META) {
    let v = P[m.name];
    if (m.type === 'Boolean') continue;
    for (const x of Array.isArray(v) ? v : [v]) if (!Number.isFinite(x) || (m.type === 'Integer' && !Number.isInteger(x))) throw Error(m.name);
  }
  if (
    P.L <= 0 ||
    P.m <= 0 ||
    P.g < 0 ||
    P.b < 0 ||
    P.rIMU < 0 ||
    P.Ts < 0.0001 ||
    P.Tair_K <= 0 ||
    P.Rair <= 0 ||
    P.pPivot_hPa <= 0 ||
    P.encoderPPR < 1 ||
    P.seed < 1 ||
    P.seed > 2147300000 ||
    d < 0.1 ||
    d > 60 ||
    !Number.isFinite(d)
  )
    throw Error('L, m, g, b, rIMU, Ts, Tair_K, Rair, pPivot_hPa, encoderPPR, seed, duration');
  for (const [k, vs] of Object.entries(opts)) if (!vs.includes(P[k])) throw Error(k);
  const c = config(P);
  if (!(c.gb > 0)) throw Error('gyroLPF1 / gyroBandwidthOverride');
  if (c.fc.some((x) => !Number.isFinite(x) || x < 0) || P.gyroBandwidthOverride < 0 || P.magBandwidth < 0) throw Error('internal bandwidth');
  if (c.phases.some((x, i) => x < 0 || x >= 1 / c.rates[i])) throw Error('phase ≥ 0 and < Ts_sensor');
  if (c.host.some((x) => x < 0 || x >= 0.5 / P.Ts)) throw Error('Arduino LPF: 0 ≤ fc < Nyquist');
  if (c.sigma.flat().some((x) => x < 0)) throw Error('σ ≥ 0');
  if (d * (c.rates.reduce((a, b) => a + b, 0) + 1 / P.Ts) > 400000) throw Error('Too many clock events (400 000 max)');
  return c;
}
const clip = (x, a, b) => Math.max(a, Math.min(b, x)),
  rand = (s) => {
    let t = 16807 * (s % 127773) - 2836 * Math.floor(s / 127773);
    return t > 0 ? t : t + 2147483647;
  };
function physical(P, Q, th, w) {
  const a = (-P.g / P.L) * Math.sin(th) - (P.b / (P.m * P.L * P.L)) * w,
    r = P.rIMU,
    R = mul(rz(th), Q),
    aW = mv(rz(th), [r * a, r * w * w, 0]),
    fW = [aW[0], aW[1] + P.g, 0],
    grav = trMul(R, [0, -P.g, 0]),
    acc = trMul(R, fW).map((x) => x / G0),
    gyro = trMul(R, [0, 0, w / D2R]),
    mag = trMul(R, P.Bworld_uT),
    h = -r * Math.cos(th),
    pr = P.pPivot_hPa * Math.exp((-P.g * h) / (P.Rair * P.Tair_K));
  return {
    th,
    w,
    a,
    R,
    acc,
    gyro,
    mag,
    pressure: [pr],
    aW,
    grav,
    fW,
    v: r * w,
    at: r * a,
    ac: r * w * w,
    E: [0.5 * P.m * (P.L * w) ** 2, P.m * P.g * P.L * (1 - Math.cos(th))],
  };
}
function simulate(P, d, c) {
  const Q = mul(mul(rz(P.yaw_deg * D2R), ry(P.pitch_deg * D2R)), rx(P.roll_deg * D2R));
  let t = 0,
    th = P.theta0_deg * D2R,
    w = P.omega0_deg * D2R,
    F = physical(P, Q, th, w);
  const period = c.rates.map((x) => 1 / x),
    phase = c.phases.map((x, i) => (Math.min(999999, Math.floor((x / period[i]) * 1e6 + 0.5)) * period[i]) / 1e6),
    counts = [0, 0, 0, 0],
    next = phase.slice();
  let hCount = 0,
    nextHost = 0;
  const discrete = c.fc.map((fc, i) => P.internalDigitalEquivalent && fc > 0 && fc <= c.rates[i] / 2);
  const cal = (F, t) => names.map((n, i) => F[n].map((x, j) => x * c.gain[i][j] + c.bias[i][j] + t * c.drift[i][j]));
  let u = cal(F, 0),
    y = u.map((x) => x.slice()),
    z = u.map((x) => x.slice());
  const N = 4 * 2 ** P.pressureAVG,
    boxcar = P.enableInternalFilters && P.pressureExplicitAverage;
  const historyT = [0],
    historyP = [u[3][0]];
  let histStart = 0;
  const chans = names.map((n, i) => ({
    truth: [],
    filter: [],
    chip: [],
    host: [],
    out: [],
    raw: [],
    age: [],
    stamp: -1,
    reg: null,
    rawReg: null,
    hostReg: null,
    hostOut: null,
    hostAge: -1,
    hostStamp: -1,
    hostRaw: null,
    rng: c.gain[i].map((_, j) => 1 + ((P.seed + 1000 * i + 7919 * (j + 1)) % 2147483646)),
  }));
  const kin = [],
    hostRows = [],
    clockTicks = [[], [], [], [], []];
  let enc = NaN;
  const dt = Math.min(0.002, Math.max(0.00015, Math.sqrt(P.L / Math.max(P.g, 1e-9)) / 100));
  let gridIndex = 0,
    nextGrid = 0;
  function avgAt(t) {
    if (!boxcar) return u[3][0];
    let sum = 0;
    for (let k = 0; k < N; k++) {
      let target = t - (k * period[3]) / N;
      if (target <= 0) {
        sum += historyP[0];
        continue;
      }
      let lo = histStart,
        hi = historyT.length - 1;
      while (lo + 1 < hi) {
        let m = (lo + hi) >> 1;
        if (historyT[m] <= target) lo = m;
        else hi = m;
      }
      let a = historyT[lo],
        b = historyT[hi];
      sum += b > a ? historyP[lo] + (historyP[hi] - historyP[lo]) * clip((target - a) / (b - a), 0, 1) : historyP[lo];
    }
    return sum / N;
  }
  function step(nt) {
    let h = nt - t;
    if (h <= EPS) return;
    const a = (x, v) => (-P.g / P.L) * Math.sin(x) - (P.b / (P.m * P.L * P.L)) * v;
    let k1 = w,
      l1 = a(th, w),
      k2 = w + (h * l1) / 2,
      l2 = a(th + (h * k1) / 2, w + (h * l1) / 2),
      k3 = w + (h * l2) / 2,
      l3 = a(th + (h * k2) / 2, w + (h * l2) / 2),
      k4 = w + h * l3,
      l4 = a(th + h * k3, w + h * l3);
    th += (h * (k1 + 2 * k2 + 2 * k3 + k4)) / 6;
    w += (h * (l1 + 2 * l2 + 2 * l3 + l4)) / 6;
    F = physical(P, Q, th, w);
    let newU = cal(F, nt);
    if (boxcar) {
      historyT.push(nt);
      historyP.push(newU[3][0]);
      newU[3][0] = avgAt(nt);
      while (histStart + 2 < historyT.length && historyT[histStart + 1] < nt - period[3]) histStart++;
    }
    for (let i = 0; i < 4; i++) {
      let fc = discrete[i] ? 0 : c.fc[i],
        k = TAU * fc * h,
        e = Math.exp(-k),
        ramp = k > 1e-7 ? 1 - (1 - e) / k : k / 2;
      for (let j = 0; j < y[i].length; j++) y[i][j] = fc > 0 ? e * y[i][j] + (1 - e) * u[i][j] + ramp * (newU[i][j] - u[i][j]) : newU[i][j];
    }
    u = newU;
    t = nt;
  }
  function atHost() {
    clockTicks[4].push(t);
    enc = (Math.floor((th / TAU) * P.encoderPPR + 0.5) * 360) / P.encoderPPR;
    let row = [t, th / D2R, w / D2R, F.a / D2R, enc, F.v, F.at, F.ac, ...F.aW, ...F.E, F.E[0] + F.E[1]];
    chans.forEach((ch, i) => {
      let valid = ch.stamp >= 0;
      ch.hostStamp = ch.stamp;
      ch.hostAge = valid ? t - ch.stamp : -1;
      if (valid) {
        ch.hostRaw = ch.rawReg.slice();
        // the Arduino turns the integer registers into units: one product in single-precision float, as on an UNO
        ch.hostReg = P.quantize ? ch.rawReg.map((v) => Math.fround(v * Math.fround(c.q[i]))) : ch.reg.slice();
        let a = Math.fround(pole(c.host[i], P.Ts));
        ch.hostOut = ch.hostOut ? ch.hostOut.map((x, j) => Math.fround(a * x + Math.fround(1 - a) * ch.hostReg[j])) : ch.hostReg.slice();
      }
      let bad = Array(c.gain[i].length).fill(NaN);
      ch.host.push([t, ...(ch.hostReg ?? bad)]);
      ch.out.push([t, ...(ch.hostOut ?? bad)]);
      ch.age.push([t, valid ? ch.hostAge * 1000 : NaN]);
      row.push(
        ...F[names[i]],
        ...(ch.hostReg ?? bad),
        ...(ch.hostOut ?? bad),
        ...(ch.hostRaw ?? bad),
        valid ? ch.hostStamp : NaN,
        valid ? ch.hostAge : NaN,
      );
    });
    hostRows.push(row);
  }
  function atChip(i) {
    const ch = chans[i],
      a = pole(discrete[i] ? c.fc[i] : 0, period[i]);
    z[i] = counts[i] === 0 || !discrete[i] ? y[i].slice() : z[i].map((x, j) => a * x + (1 - a) * y[i][j]);
    let reg = [],
      raw = [];
    for (let j = 0; j < z[i].length; j++) {
      let mid = rand(ch.rng[j]);
      ch.rng[j] = rand(mid);
      let noise = P.enableNoise ? Math.sqrt(-2 * Math.log(mid / 2147483647)) * Math.cos((TAU * ch.rng[j]) / 2147483647) * c.sigma[i][j] : 0;
      let n = clip(z[i][j] + noise, ...c.limits[i]),
        code = clip(Math.floor(n / c.q[i] + 0.5), i === 3 ? -8388608 : -32768, i === 3 ? 8388607 : 32767);
      reg.push(P.quantize ? code * c.q[i] : n);
      raw.push(code);
    }
    ch.reg = reg;
    ch.rawReg = raw;
    ch.stamp = t;
    ch.chip.push([t, ...reg]);
    ch.raw.push([t, ...raw]);
    clockTicks[i].push(t);
    counts[i]++;
    next[i] = phase[i] + counts[i] * period[i];
  }
  while (true) {
    let nt = Math.min(nextGrid, nextHost, ...next, d);
    step(nt);
    if (Math.abs(nextHost - t) < EPS) {
      atHost();
      nextHost = ++hCount * P.Ts;
    }
    for (let i = 0; i < 4; i++) if (Math.abs(next[i] - t) < EPS) atChip(i);
    if (Math.abs(nextGrid - t) < EPS || Math.abs(t - d) < EPS) {
      kin.push([t, th / D2R, w / D2R, F.a / D2R, F.v, F.at, F.ac, F.E[0], F.E[1], F.E[0] + F.E[1], ...F.aW]);
      chans.forEach((ch, i) => {
        ch.truth.push([t, ...F[names[i]]]);
        ch.filter.push([t, ...y[i]]);
      });
      nextGrid = ++gridIndex * dt;
    }
    if (t >= d - EPS) break;
  }
  // Step series end at the simulation horizon, preserving the last register value.
  for (const ch of chans)
    for (const k of ['chip', 'host', 'out', 'raw', 'age']) {
      let a = ch[k];
      if (a.length && a.at(-1)[0] < d - EPS) a.push([d, ...a.at(-1).slice(1)]);
    }
  return { P, d, c, Q, kin, chans, hostRows, clockTicks, period, phase, dt, fullCircle: kin.some((a) => Math.abs(a[1]) > 90) };
}
const colors = () => {
  const s = getComputedStyle(document.documentElement);
  return Object.fromEntries(
    ['text', 'text2', 'text3', 'grid', 'border', 'accent', 'data-r', 'data-t', 'data-o', 'data-p', 'data-g', 'data-b', 'card'].map((k) => [
      k,
      s.getPropertyValue('--' + k).trim(),
    ]),
  );
};
function canvas(id) {
  const el = typeof id === 'string' ? $(id) : id,
    rect = el.getBoundingClientRect(),
    W = Math.max(1, rect.width),
    H = Math.max(1, rect.height),
    dpr = Math.min(devicePixelRatio || 1, 2);
  if (el.width !== Math.round(W * dpr) || el.height !== Math.round(H * dpr)) {
    el.width = Math.round(W * dpr);
    el.height = Math.round(H * dpr);
  }
  const ctx = el.getContext('2d');
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, W, H);
  ctx.lineJoin = 'round';
  return { ctx, W, H };
}
function text(ctx, s, x, y, col, size = 12, align = 'left') {
  ctx.font = `${size}px Outfit,system-ui,sans-serif`;
  ctx.fillStyle = col;
  ctx.textAlign = align;
  ctx.fillText(s, x, y);
}
function line(ctx, x, y, X, Y, col, width = 1, dash = []) {
  ctx.strokeStyle = col;
  ctx.lineWidth = width;
  ctx.setLineDash(dash);
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(X, Y);
  ctx.stroke();
  ctx.setLineDash([]);
}
function arrow(ctx, x, y, X, Y, col, label, dash = []) {
  let a = Math.atan2(Y - y, X - x);
  if (Math.hypot(X - x, Y - y) < 2) return;
  line(ctx, x, y, X, Y, col, 2, dash);
  ctx.beginPath();
  ctx.moveTo(X, Y);
  ctx.lineTo(X - 8 * Math.cos(a - 0.45), Y - 8 * Math.sin(a - 0.45));
  ctx.lineTo(X - 8 * Math.cos(a + 0.45), Y - 8 * Math.sin(a + 0.45));
  ctx.closePath();
  ctx.fillStyle = col;
  ctx.fill();
  if (label) text(ctx, label, X + 5 * Math.cos(a), Y + 5 * Math.sin(a) - 4, col, 12, Math.cos(a) < -0.2 ? 'right' : 'left');
}
function floorIndex(a, t) {
  let l = 0,
    r = a.length;
  while (l < r) {
    let m = (l + r) >> 1;
    if (a[m][0] <= t + EPS) l = m + 1;
    else r = m;
  }
  return l - 1;
}
function stateAt(t) {
  let a = sim.kin,
    i = Math.max(0, floorIndex(a, t)),
    x = a[i],
    y = a[Math.min(i + 1, a.length - 1)],
    f = y[0] > x[0] ? clip((t - x[0]) / (y[0] - x[0]), 0, 1) : 0;
  return physical(sim.P, sim.Q, (x[1] + f * (y[1] - x[1])) * D2R, (x[2] + f * (y[2] - x[2])) * D2R);
}
function fmt(x, n = 2) {
  return Number.isFinite(x) ? x.toFixed(n) : '—';
}
function renderGeom() {
  if (!sim) return;
  const { ctx, W, H } = canvas('pendulum'),
    c = colors(),
    P = sim.P,
    F = stateAt(now),
    fullCircle = sim.fullCircle,
    s = Math.min((W - 74) / (2 * Math.max(P.L, P.rIMU, 0.01)), (H - 60) / (Math.max(P.L, P.rIMU, 0.01) * (fullCircle ? 2 : 1))),
    x0 = W / 2,
    y0 = fullCircle ? H / 2 : 33;
  const pt = (r) => [x0 + r * s * Math.sin(F.th), y0 + r * s * Math.cos(F.th)],
    bob = pt(P.L),
    board = pt(P.rIMU);
  for (let x = 15; x < W; x += 28) line(ctx, x, 12, x, H - 12, c.grid);
  for (let y = 12; y < H; y += 28) line(ctx, 12, y, W - 12, y, c.grid);
  line(ctx, x0, y0, x0, H - 15, c.text3, 1, [4, 4]);
  line(ctx, x0 - 35, y0, x0 + 35, y0, c.text, 3);
  for (let x = x0 - 30; x < x0 + 35; x += 10) line(ctx, x, y0, x + 7, y0 - 9, c.text3, 1);
  line(ctx, x0, y0, bob[0], bob[1], c.text2, 4);
  ctx.fillStyle = c.accent;
  ctx.beginPath();
  ctx.arc(...bob, 12, 0, TAU);
  ctx.fill();
  ctx.fillStyle = c.text;
  ctx.beginPath();
  ctx.arc(x0, y0, 5, 0, TAU);
  ctx.fill();
  ctx.strokeStyle = c['data-o'];
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(x0, y0, 29, Math.PI / 2, Math.PI / 2 - F.th, F.th > 0);
  ctx.stroke();
  text(ctx, 'θ', x0 + 39 * Math.sin(F.th / 2), y0 + 39 * Math.cos(F.th / 2), c['data-o'], 12, 'center');
  const proj = (v) => [v[0] + 0.42 * v[2], -v[1] - 0.34 * v[2]],
    basis = [0, 1, 2].map((i) => proj(F.R.map((r) => r[i]))),
    bx = board[0],
    by = board[1];
  const corner = (a, b) => [bx + 20 * a * basis[0][0] + 11 * b * basis[1][0], by + 20 * a * basis[0][1] + 11 * b * basis[1][1]];
  ctx.beginPath();
  [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ].forEach((v, i) => {
    let q = corner(...v);
    i ? ctx.lineTo(...q) : ctx.moveTo(...q);
  });
  ctx.closePath();
  ctx.fillStyle = c['data-t'];
  ctx.globalAlpha = 0.82;
  ctx.fill();
  ctx.globalAlpha = 1;
  ctx.strokeStyle = c.text;
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.fillStyle = c.card;
  ctx.fillRect(bx - 4, by - 4, 8, 8);
  text(ctx, 'IMU', bx + 8, by - 12, c.text, 11);
  text(ctx, `r = ${fmt(P.rIMU, 2)} m`, x0 + 0.5 * (bx - x0) + 8, y0 + 0.5 * (by - y0) - 6, c.text2, 11);
  basis.forEach((v, i) =>
    arrow(
      ctx,
      bx,
      by,
      bx + 43 * v[0],
      by + 43 * v[1],
      [c['data-r'], c['data-g'], c['data-b']][i],
      ['X', 'Y', 'Z'][i],
      Math.abs(F.R[2][i]) > 0.5 ? [3, 3] : [],
    ),
  );
  if ($('vectorsOn').checked) {
    let k = 42 / Math.max(P.g, Math.abs(F.at), F.ac, 1),
      at = mv(rz(F.th), [F.at, 0, 0]),
      ac = mv(rz(F.th), [0, F.ac, 0]);
    arrow(ctx, bx, by, bx + at[0] * k, by - at[1] * k, c['data-o'], 'aₜ');
    arrow(ctx, bx, by, bx + ac[0] * k, by - ac[1] * k, c['data-p'], 'a꜀');
    arrow(ctx, 27, 32, 27, 32 + P.g * k, c.text3, 'g');
    arrow(ctx, bx, by, bx + F.fW[0] * k, by - F.fW[1] * k, c['data-t'], 'f');
  }
  if (mode === 'fusion' && sim.est) {
    // the pendulum as the Arduino sees it: the angle of the complementary filter
    const e = sim.est.rows[Math.max(0, floorIndex(sim.est.rows, now))],
      thE = e[6] * D2R;
    if (Number.isFinite(thE)) {
      line(ctx, x0, y0, x0 + P.L * s * Math.sin(thE), y0 + P.L * s * Math.cos(thE), c['data-t'], 2.5, [7, 5]);
      text(ctx, 'θ̂', x0 + (P.L * s + 14) * Math.sin(thE), y0 + (P.L * s + 14) * Math.cos(thE) + 4, c['data-t'], 13, 'center');
    }
  }
  text(ctx, `L = ${fmt(P.L, 2)} m`, W - 12, H - 10, c.text2, 11, 'right');
  $('timeValue').textContent = fmt(now, 3) + ' s';
  $('timeSlider').value = now;
  const metrics = [
    ['θ', F.th / D2R, '°'],
    ['ω', F.w / D2R, '°/s'],
    ['α', F.a / D2R, '°/s²'],
    ['vₜ', F.v, 'm/s'],
    ['aₜ', F.at, 'm/s²'],
    ['a꜀', F.ac, 'm/s²'],
  ];
  $('metrics').innerHTML = metrics
    .map(([n, v, u]) => `<div class="metric"><small>${n}</small><strong>${fmt(v, 2)}</strong> <span>${u}</span></div>`)
    .join('');
  // the last Arduino read: integer registers, scale factor, float result, and the ideal value of mode 1 at that instant
  const hr = sim.hostRows[clip(floorIndex(sim.hostRows, now), 0, sim.hostRows.length - 1)];
  let off = 14;
  const rows = names.map((n, i) => {
    const m = i === 3 ? 1 : 3,
      d = i === 3 ? 3 : i === 2 ? 2 : 3,
      col = (o, dig) =>
        hr
          .slice(off + o, off + o + m)
          .map((v) => fmt(v, dig))
          .join('<br>'),
      html = `<tr><td>${T(n)}<br><span class="mini">${units[i]}</span></td><td class="mono">${col(3 * m, 0)}</td><td class="mono">${Number(sim.c.q[i].toPrecision(4))}</td><td class="mono">${col(m, d)}</td><td class="mono">${col(0, d)}</td><td>${fmt(hr[off + 4 * m + 1] * 1000, 2)}</td></tr>`;
    off += 4 * m + 2;
    return html;
  });
  $('registers').innerHTML =
    `<div class="table-scroll"><table class="clock-table"><thead><tr><th>${T('sensor')}</th><th>${T('raw')}</th><th>${T('scale')}</th><th>${T('floatVal')}</th><th>${T('ideal')}</th><th>ms</th></tr></thead><tbody>${rows.join('')}</tbody></table></div>`;
}
function renderClock() {
  if (!sim) return;
  let { ctx, W, H } = canvas('clockCanvas'),
    c = colors(),
    l = Math.min(124, W * 0.36),
    r = W - 10,
    span = Math.min(sim.d, Math.max(0.08, Math.min(0.25, 5 * sim.P.Ts))),
    start = clip(now - span / 2, 0, Math.max(0, sim.d - span)),
    end = start + span,
    X = (t) => l + ((t - start) / (end - start)) * (r - l);
  let labels = [T('acc'), T('gyro'), T('mag'), T('pressure'), 'Arduino'];
  for (let i = 0; i < 5; i++) {
    let y = 12 + i * 22,
      rate = i === 4 ? 1 / sim.P.Ts : sim.c.rates[i];
    text(ctx, `${labels[i]} ${fmt(rate, rate % 1 ? 1 : 0)} Hz`, l - 7, y + 4, c.text2, 10, 'right');
    line(ctx, l, y, r, y, c.border);
    let arr = sim.clockTicks[i],
      a = Math.max(
        0,
        arr.findIndex((t) => t >= start - EPS),
      );
    for (let j = a; j < arr.length && arr[j] <= end + EPS; j++)
      if (arr[j] >= start - EPS) line(ctx, X(arr[j]), y - 6, X(arr[j]), y + 6, i === 4 ? c['data-o'] : c.accent, 1.5);
  }
  for (let i = 0; i <= 4; i++) {
    let t = start + (i * span) / 4;
    text(ctx, fmt(t * 1000, 0), X(t), H - 8, c.text3, 10, 'center');
  }
  text(ctx, 'ms', W - 2, H - 1, c.text3, 9, 'right');
  line(ctx, X(now), 3, X(now), H - 23, c['data-r'], 1, [3, 3]);
  $('clockSummary').textContent = `Ts = ${fmt(sim.P.Ts * 1000, 2)} ms`;
}
const kinDefs = [
  {
    key: 'angle',
    unit: '°',
    series: [
      ['θ', 1, 'data-b'],
      ['encoder', 0, 'data-o'],
    ],
  },
  { key: 'angular', unit: '°/s', series: [['ω', 2, 'data-b']] },
  { key: 'alpha', unit: '°/s²', series: [['α', 3, 'data-p']] },
  { key: 'vel', unit: 'm/s', series: [['vₜ', 4, 'data-b']] },
  {
    key: 'linear',
    unit: 'm/s²',
    series: [
      ['aₜ', 5, 'data-o'],
      ['a꜀', 6, 'data-p'],
      ['aX', 10, 'data-r'],
      ['aY', 11, 'data-g'],
    ],
  },
  {
    key: 'energy',
    unit: 'J',
    series: [
      ['Ekin', 7, 'data-b'],
      ['Epot', 8, 'data-o'],
      ['Etot', 9, 'data-t'],
    ],
  },
];
const units = ['g', '°/s', 'µT', 'hPa'],
  defs = () =>
    mode === 'feel'
      ? feelDefs()
      : mode === 'fusion'
        ? fusionDefs
        : tab === 'kin'
          ? kinDefs
          : tab === 'all'
            ? [kinDefs[0], ...names.map((key, i) => ({ key, unit: units[i], sensor: i })), kinDefs[4]]
            : [
                { key: tab, unit: units[names.indexOf(tab)], sensor: names.indexOf(tab) },
                { key: 'age', unit: 'ms', sensor: names.indexOf(tab), isAge: true },
              ];
// ---------- plots: Chart.js + chart-interactions.js (mouse, trackpad and touch behaviour of the ferrucci-lab.com apps) ----------
// A fixed pool of plot cards: ChartInteractions is attached once per canvas, the charts are destroyed and rebuilt on them.
const MAX_PLOTS = 6,
  MAX_POINTS = 3000;
const STYLE = {
  truth: { alpha: 0.83, width: 1.3, dash: [] },
  filter: { alpha: 0.65, width: 1.3, dash: [6, 3] },
  chip: { alpha: 0.6, width: 1.3, dash: [3, 3] },
  host: { alpha: 1, width: 1.7, dash: [] },
  out: { alpha: 1, width: 1.3, dash: [8, 2, 2, 2] },
};
const isStep = (s) => !['truth', 'filter'].includes(s.style);
let plotEls = [],
  palette = {},
  refillPending = false;
function rgba(hex, a) {
  const m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(hex);
  if (!m || a >= 1) return hex;
  let h = m[1];
  if (h.length === 3) h = [...h].map((c) => c + c).join('');
  const n = parseInt(h, 16);
  return `rgba(${n >> 16},${(n >> 8) & 255},${n & 255},${a})`;
}
// The points of one series inside [a,b] (plus one on each side). Above MAX_POINTS, the minimum and maximum of each bucket; invalid readings stay gaps.
function pointsFor(s, a, b) {
  const d = s.data,
    k = s.index,
    out = [];
  if (!d.length) return out;
  const i0 = Math.max(0, floorIndex(d, a)),
    i1 = Math.min(d.length - 1, floorIndex(d, b) + 1),
    n = i1 - i0 + 1;
  if (n <= MAX_POINTS) {
    for (let i = i0; i <= i1; i++) {
      const v = d[i][k];
      out.push({ x: d[i][0], y: Number.isFinite(v) ? v : NaN });
    }
    return out;
  }
  const size = Math.ceil(n / (MAX_POINTS / 2));
  for (let i = i0; i <= i1; i += size) {
    let lo = -1,
      hi = -1,
      gap = false;
    const e = Math.min(i1 + 1, i + size);
    for (let j = i; j < e; j++) {
      const v = d[j][k];
      if (!Number.isFinite(v)) {
        gap = true;
        continue;
      }
      if (lo < 0 || v < d[lo][k]) lo = j;
      if (hi < 0 || v > d[hi][k]) hi = j;
    }
    if (lo >= 0) {
      const first = Math.min(lo, hi),
        second = Math.max(lo, hi);
      out.push({ x: d[first][0], y: d[first][k] });
      if (second !== first) out.push({ x: d[second][0], y: d[second][k] });
    }
    if (gap) out.push({ x: d[e - 1][0], y: NaN });
  }
  return out;
}
const cursorPlugin = {
  id: 'timeCursor',
  afterDatasetsDraw(chart) {
    if (!sim) return;
    const x = chart.scales.x,
      a = chart.chartArea;
    if (!(now >= x.min && now <= x.max)) return;
    const px = x.getPixelForValue(now),
      ctx = chart.ctx;
    ctx.save();
    ctx.strokeStyle = palette['data-o'];
    ctx.lineWidth = 1.2;
    ctx.setLineDash([4, 3]);
    ctx.beginPath();
    ctx.moveTo(px, a.top);
    ctx.lineTo(px, a.bottom);
    ctx.stroke();
    ctx.restore();
  },
};
function ensureCards() {
  if (plotEls.length) return;
  const g = $('plotGrid');
  for (let i = 0; i < MAX_PLOTS; i++) {
    const card = document.createElement('section'),
      h = document.createElement('h3'),
      box = document.createElement('div'),
      cv = document.createElement('canvas'),
      read = document.createElement('div');
    card.className = 'card plotcard';
    card.hidden = true;
    box.className = 'plotbox';
    read.className = 'readout';
    cv.tabIndex = 0;
    cv.id = 'plot' + i;
    box.append(cv);
    card.append(h, box, read);
    g.append(card);
    const o = { card, h, cv, read, def: null, chart: null, series: [], down: null };
    o.ui = ChartInteractions.attach(cv, {
      getChart: () => o.chart,
      texts: () => ({ fitX: T('fitX'), fitY: T('fitY'), fitAll: T('fitAll'), zoomHint: T('zoomHint') }),
      onViewChange,
      all: () => plotEls.map((q) => q.chart),
    });
    // a click or a tap (not the end of a zoom or pan drag) moves the time cursor
    cv.addEventListener('mousedown', (e) => {
      o.down = [e.clientX, e.clientY];
    });
    cv.addEventListener('click', (e) => {
      const ch = o.chart;
      if (!ch || !sim) return;
      if (o.down && Math.hypot(e.clientX - o.down[0], e.clientY - o.down[1]) > 5) return;
      const r = cv.getBoundingClientRect(),
        px = e.clientX - r.left,
        py = e.clientY - r.top,
        a = ch.chartArea;
      if (px < a.left || px > a.right || py < a.top || py > a.bottom) return;
      playing = false;
      syncDependent();
      setTime(ch.scales.x.getValueForPixel(px));
    });
    cv.addEventListener('keydown', (e) => {
      if (sim && (e.key === 'ArrowRight' || e.key === 'ArrowLeft')) {
        e.preventDefault();
        setTime(now + (e.key === 'ArrowRight' ? 1 : -1) * sim.P.Ts);
      }
    });
    plotEls.push(o);
  }
}
function datasetFor(s) {
  const st = STYLE[s.style],
    col = rgba(palette[s.color], st.alpha);
  return {
    label: s.label,
    data: [],
    borderColor: col,
    backgroundColor: st.dash.length ? 'transparent' : col,
    borderWidth: st.width,
    borderDash: st.dash,
    pointRadius: 0,
    pointHitRadius: 8,
    tension: 0,
    stepped: isStep(s),
    spanGaps: false,
    parsing: false,
    normalized: true,
  };
}
function fill(o) {
  o.chart.data.datasets.forEach((ds, i) => {
    ds.data = pointsFor(o.series[i], view[0], view[1]);
  });
}
function buildPlots() {
  ensureCards();
  const list = sim ? defs() : [];
  palette = colors();
  $('plotGrid').classList.toggle('single', mode === 'data' && tab !== 'all' && tab !== 'kin');
  plotEls.forEach((o, i) => {
    if (o.chart) {
      o.chart.destroy();
      o.chart = null;
    }
    const def = list[i];
    o.def = def || null;
    o.card.hidden = !def;
    if (!def) {
      o.ui.sync();
      return;
    }
    o.h.textContent = `${T(def.key)} · ${def.unit}`;
    o.cv.setAttribute('aria-label', T(def.key));
    o.series = seriesFor(def);
    const tick = { color: palette.text2, includeBounds: false, font: { family: 'Outfit, system-ui, sans-serif', size: 11 } };
    o.chart = new Chart(o.cv, {
      type: 'line',
      data: { datasets: o.series.map(datasetFor) },
      plugins: [cursorPlugin],
      options: {
        animation: false,
        responsive: true,
        maintainAspectRatio: false,
        interaction: { mode: 'nearest', axis: 'x', intersect: false },
        scales: {
          x: {
            type: 'linear',
            min: 0,
            max: sim.d,
            title: { display: true, text: 't (s)', color: palette.text2, padding: 0, font: { family: 'Outfit, system-ui, sans-serif', size: 11 } },
            ticks: { ...tick, maxTicksLimit: 9 },
            grid: { color: palette.grid },
          },
          y: { ticks: { ...tick, maxTicksLimit: 7 }, grid: { color: palette.grid } },
        },
        plugins: {
          legend: {
            display: o.series.length > 0 && (!!def.series || !!def.isAge || !!def.custom || !!def.only),
            position: 'top',
            align: 'start',
            labels: { color: palette.text, boxWidth: 18, boxHeight: 2, padding: 8, font: { family: 'Outfit, system-ui, sans-serif', size: 12 } },
          },
          tooltip: {
            animation: false,
            callbacks: {
              title: (items) => (items.length ? `t = ${fmt(items[0].parsed.x, 4)} s` : ''),
              label: (c) => `${c.dataset.label}: ${fmt(c.parsed.y, digitsFor(c.chart))}`,
            },
          },
        },
      },
    });
    o.ui.sync(); // initial view: the whole run on x, autoscale on y
    if (view[0] > 0 || view[1] < sim.d) {
      o.chart.options.scales.x.min = view[0];
      o.chart.options.scales.x.max = view[1];
    }
    fill(o);
    o.chart.update('none');
  });
  renderToggles();
  renderPlots();
}
// Linked time axes: a zoom, pan or fit on one plot moves them all; the visible window is then refilled (once per frame).
function onViewChange(ch) {
  if (!sim) return;
  const x = ch.options.scales.x;
  view = [x.min ?? 0, x.max ?? sim.d];
  for (const o of plotEls)
    if (o.chart && o.chart !== ch) {
      o.chart.options.scales.x.min = view[0];
      o.chart.options.scales.x.max = view[1];
    }
  if (refillPending) return;
  refillPending = true;
  requestAnimationFrame(() => {
    refillPending = false;
    for (const o of plotEls)
      if (o.chart) {
        fill(o);
        o.chart.update('none');
        readout(o);
      }
  });
}
function digitsFor(chart) {
  const y = chart.scales.y,
    span = y ? y.max - y.min : 1;
  return span < 0.01 ? 5 : span < 1 ? 3 : span < 10 ? 2 : 1;
}
function readout(o) {
  const digits = digitsFor(o.chart),
    vals = o.series.map((s) => {
      const data = s.data,
        i = floorIndex(data, now);
      let v = i >= 0 ? data[i][s.index] : NaN;
      if (i >= 0 && !isStep(s) && i < data.length - 1) {
        const a = data[i],
          b = data[i + 1];
        v += (b[s.index] - v) * clip((now - a[0]) / (b[0] - a[0]), 0, 1);
      }
      return `${s.label}: ${fmt(v, digits)}`;
    });
  o.read.textContent = vals.length ? vals.join('  ·  ') : '—';
}
// The time cursor moved: redraw (no new layout) and update the values under the plots.
function renderPlots() {
  for (const o of plotEls)
    if (o.chart && o.cv.offsetParent !== null) {
      o.chart.draw();
      readout(o);
    }
}
function renderAll() {
  if (!sim) return;
  renderGeom();
  renderClock();
  renderPlots();
}

function renderToggles() {
  $('stageToggles').innerHTML = Object.keys(stages)
    .map(
      (k) =>
        `<label><input type="checkbox" data-stage="${k}" ${stages[k] ? 'checked' : ''}><svg class="stage-line" viewBox="0 0 26 6" aria-hidden="true"><path d="M1 3h24" stroke-width="${STYLE[k].width + 1}" stroke-dasharray="${STYLE[k].dash.join(' ')}" opacity="${STYLE[k].alpha}"/></svg>${T(k)}</label>`,
    )
    .join('');
  $('axisToggles').innerHTML = axes
    .map(
      (v, i) =>
        `<label><input type="checkbox" data-axis="${i}" ${v ? 'checked' : ''}><span style="color:var(--${['data-r', 'data-g', 'data-b'][i]})">${['X', 'Y', 'Z'][i]}</span></label>`,
    )
    .join('');
  $('stageToggles').onchange = (e) => {
    stages[e.target.dataset.stage] = e.target.checked;
    buildPlots();
  };
  $('axisToggles').onchange = (e) => {
    axes[+e.target.dataset.axis] = e.target.checked;
    buildPlots();
  };
}
function seriesFor(def) {
  if (!sim) return [];
  if (def.custom)
    return def.custom.map(([key, src, index, color]) => ({
      label: T(key),
      data: src === 'kin' ? sim.kin : sim.est.rows,
      index,
      color,
      style: src === 'kin' ? 'truth' : 'host',
    }));
  if (def.series)
    return def.series.map(([label, i, color]) => ({
      label: label === 'encoder' ? T('encoder') : label,
      data: label === 'encoder' ? sim.hostRows.map((x) => [x[0], x[4]]) : sim.kin,
      index: label === 'encoder' ? 1 : i,
      color,
      style: label === 'encoder' ? 'host' : 'truth',
    }));
  let ch = sim.chans[def.sensor];
  if (def.isAge) return [{ label: T('age'), data: ch.age, index: 1, color: 'data-o', style: 'host' }];
  let res = [];
  for (let i = 0; i < (def.sensor === 3 ? 1 : 3); i++) {
    if (!def.only && def.sensor !== 3 && !axes[i]) continue;
    for (let k of Object.keys(stages))
      if (def.only ? k === def.only : stages[k])
        res.push({
          label: (def.sensor === 3 ? 'P' : ['X', 'Y', 'Z'][i]) + (def.only ? '' : ` · ${T(k)}`),
          data: ch[k],
          index: i + 1,
          color: ['data-r', 'data-g', 'data-b'][i],
          style: k,
        });
  }
  return res;
}

function setTime(t) {
  if (!sim) return;
  now = clip(t, 0, sim.d);
  renderAll();
}

function run() {
  clearTimeout(pendingRun);
  let d = $('duration').valueAsNumber;
  try {
    let P = clone(p),
      c = validate(P, d);
    playing = false;
    syncDependent();
    let s = simulate(P, d, c);
    sim = s;
    sim.est = estimate(sim);
    now = clip(now, 0, d);
    view = [0, d];
    $('timeSlider').max = d;
    dirty = false;
    setStatus(`${T('ready')} · ${s.hostRows.length} ${T('ticks')}`);
    $('exportCSV').disabled = false;
    syncDependent();
    buildPlots();
    renderGeom();
    renderClock();
    syncEstControls();
    renderRms();
    renderCode();
  } catch (e) {
    dirty = true;
    playing = false;
    syncDependent();
    $('exportCSV').disabled = true;
    setStatus(`${T('error')}: ${e.message}`, true);
    console.error(e);
  }
}
let lastFrame = 0,
  lastPaint = 0;
function animate(ts) {
  requestAnimationFrame(animate);
  if (!playing || !sim) {
    lastFrame = ts;
    return;
  }
  now += Math.min(0.05, (ts - lastFrame) / 1000) * Number($('speed').value);
  lastFrame = ts;
  if (now > sim.d) now = 0;
  if (ts - lastPaint > 45) {
    renderAll();
    lastPaint = ts;
  }
}
requestAnimationFrame(animate);
const encText = new TextEncoder(),
  decText = new TextDecoder();
function download(blob, name) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}
// Standards-compliant ZIP store writer (CRC-32, local records, central directory, EOCD).
const crcTable = Uint32Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
function crc32(b) {
  let c = 0xffffffff;
  for (let x of b) c = crcTable[(c ^ x) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function zip(entries) {
  let parts = [],
    central = [],
    offset = 0,
    cs = 0;
  const w = (a, p, v, n) => (n === 2 ? new DataView(a.buffer).setUint16(p, v, true) : new DataView(a.buffer).setUint32(p, v, true));
  for (let [name, bytes] of Object.entries(entries)) {
    let n = encText.encode(name),
      crc = crc32(bytes),
      l = new Uint8Array(30 + n.length),
      c = new Uint8Array(46 + n.length);
    w(l, 0, 0x04034b50, 4);
    w(l, 4, 20, 2);
    w(l, 6, 0x800, 2);
    w(l, 12, 0x5c85, 2);
    w(l, 14, crc, 4);
    w(l, 18, bytes.length, 4);
    w(l, 22, bytes.length, 4);
    w(l, 26, n.length, 2);
    l.set(n, 30);
    w(c, 0, 0x02014b50, 4);
    w(c, 4, 20, 2);
    w(c, 6, 20, 2);
    w(c, 8, 0x800, 2);
    w(c, 14, 0x5c85, 2);
    w(c, 16, crc, 4);
    w(c, 20, bytes.length, 4);
    w(c, 24, bytes.length, 4);
    w(c, 28, n.length, 2);
    w(c, 42, offset, 4);
    c.set(n, 46);
    parts.push(l, bytes);
    central.push(c);
    offset += l.length + bytes.length;
    cs += c.length;
  }
  let e = new Uint8Array(22),
    count = central.length;
  w(e, 0, 0x06054b50, 4);
  w(e, 8, count, 2);
  w(e, 10, count, 2);
  w(e, 12, cs, 4);
  w(e, 16, offset, 4);
  return new Blob([...parts, ...central, e], { type: 'application/zip' });
}
function modelValue(v) {
  return Array.isArray(v) ? '{' + v.map(modelValue).join(',') + '}' : String(v);
}
async function exportProject() {
  try {
    let d = $('duration').valueAsNumber;
    validate(p, d);
    setStatus(T('preparing'));
    let files = {};
    try {
      const get = async (n) => {
          const r = await fetch('modelica/' + n);
          if (!r.ok) throw Error(n);
          return r;
        },
        listing = await (await get('files.json')).json(),
        bytes = await Promise.all(listing.map(async (n) => new Uint8Array(await (await get(n)).arrayBuffer())));
      listing.forEach((n, i) => {
        files[n] = bytes[i];
      });
    } catch {
      throw Error(T('needHttp'));
    }
    let k = 'PendulumAltIMU/ExamplePendulumAltIMU10.mo',
      s = decText.decode(files[k]);
    let seen = new Set();
    s = s
      .split('\n')
      .map((l) => {
        let m = l.match(
          /^(  parameter (?:Real|Integer|Boolean) (\w+)(?:\[3\])?(?:\([^)]*\))?\s*=\s*)(.*?)(\s*(?:"[^"]*"\s*)?annotation\(Dialog\(tab="[^"]+"\)\);)$/,
        );
        if (!m || !Object.hasOwn(p, m[2])) return l;
        seen.add(m[2]);
        return m[1] + modelValue(p[m[2]]) + m[4];
      })
      .join('\n');
    if (seen.size !== META.length) throw Error('Modelica parameter mismatch ' + seen.size);
    let outputDt = Math.min(0.001, p.Ts / 2);
    s = s.replace(
      /experiment\(StartTime=0,StopTime=20,Interval=0\.001,Tolerance=1e-8\)/,
      `experiment(StartTime=0,StopTime=${d},Interval=${outputDt},Tolerance=1e-8)`,
    );
    files[k] = encText.encode(s);
    files['PendulumAltIMU/web-experiment.json'] = encText.encode(JSON.stringify({ parameters: p, stopTime: d, outputInterval: outputDt }, null, 2));
    files['PendulumAltIMU/simulate_web.mos'] = encText.encode(
      `loadModel(Modelica,{"4.0.0"});\nloadFile("package.mo");\ngetErrorString();\nsimulate(PendulumAltIMU.ExamplePendulumAltIMU10,startTime=0,stopTime=${d},numberOfIntervals=${Math.ceil(d / outputDt)},tolerance=1e-8,outputFormat="mat");\ngetErrorString();\n`,
    );
    download(zip(files), 'PendulumAltIMU_Modelica.zip');
    setStatus(T('modelSaved'));
  } catch (e) {
    setStatus(T('error') + ': ' + e.message, true);
  }
}
function exportCSV() {
  if (!sim || dirty) return;
  let headers = [
    'time_s',
    'theta_deg',
    'omega_deg_s',
    'alpha_deg_s2',
    'encoder_deg',
    'v_t_m_s',
    'a_t_m_s2',
    'a_c_m_s2',
    'aWorld_x_m_s2',
    'aWorld_y_m_s2',
    'aWorld_z_m_s2',
    'Ekin_J',
    'Epot_J',
    'Etot_J',
  ];
  for (let i = 0; i < 4; i++) {
    let suffix = i === 3 ? ['hPa'] : ['X', 'Y', 'Z'];
    for (let k of ['truth', 'read', 'filtered', 'raw']) for (let axis of suffix) headers.push(`${names[i]}_${k}_${axis}`);
    headers.push(`${names[i]}_timestamp_s`, `${names[i]}_age_s`);
  }
  let lines = [headers.join(','), ...sim.hostRows.map((r) => r.map((v) => (Number.isFinite(v) ? String(v) : '')).join(','))];
  ShareExport.deliver(new File(['\uFEFF' + lines.join('\n')], 'PendulumAltIMU.csv', { type: 'text/csv' }), { title: 'PendulumAltIMU.csv' });
  setStatus(T('csvSaved'));
}
function buildHelp() {
  let content = {
    es: [
      'Modelo no lineal',
      'La dinámica se integra en el navegador con RK4 y se fuerza un paso en cada evento de reloj. Los filtros continuos usan propagación exponencial con entrada interpolada; los digitales, la recurrencia de un polo. El promedio de presión usa historia interpolada. No se ejecuta una FMU ni OpenModelica.',
      'Señal específica: f = a − g, con ejes X tangencial, Y hacia el eje, Z perpendicular. Q = Rz(yaw) Ry(pitch) Rx(roll); la placa gira solidariamente con la varilla.',
      'Los rangos, sensibilidades y ODR siguen el modelo de la AltIMU; las funciones de transferencia son equivalentes, no el firmware propietario. Las cifras de ruido son ilustrativas.',
      'Exportación: descomprima el ZIP, abra PendulumAltIMU/package.mo en OMEdit y seleccione ExamplePendulumAltIMU10. El archivo simulate_web.mos reproduce la configuración y genera MAT. La compilación en OMEdit no ha sido comprobada aquí.',
    ],
    en: [
      'Nonlinear model',
      'The browser integrates with RK4, landing on every clock event. Continuous filters use exponential propagation with interpolated input; digital filters use a one-pole recurrence. Pressure averaging uses interpolated history. This is not an FMU or OpenModelica runtime.',
      'Specific force: f = a − g; nominal X tangent, Y inward, Z normal. Q = Rz(yaw) Ry(pitch) Rx(roll); the board is fixed to the rod.',
      'Ranges, sensitivities and ODR follow the AltIMU model; filters are equivalent responses, not proprietary firmware. Noise figures are illustrative.',
      'Export: unzip, open PendulumAltIMU/package.mo in OMEdit and choose ExamplePendulumAltIMU10. simulate_web.mos uses the chosen settings and produces MAT. OMEdit compilation has not been verified here.',
    ],
    fr: [
      'Modèle non linéaire',
      'Intégration RK4 dans le navigateur, avec un pas à chaque événement d’horloge. Filtres continus par propagation exponentielle à entrée interpolée ; filtres discrets à un pôle. Moyenne de pression par historique interpolé. Ce n’est ni une FMU ni OpenModelica.',
      'Force spécifique : f = a − g. X tangent, Y vers l’axe, Z normal. Q = Rz(yaw) Ry(pitch) Rx(roll) ; la carte est solidaire de la tige.',
      'Gammes, sensibilités et ODR suivent le modèle AltIMU ; les filtres sont des équivalents, non le firmware propriétaire. Bruit indicatif.',
      'Export : décompresser, ouvrir PendulumAltIMU/package.mo dans OMEdit et choisir ExamplePendulumAltIMU10. simulate_web.mos reprend les paramètres et produit un MAT. Compilation OMEdit non vérifiée ici.',
    ],
  }[lang];
  $('helpBody').innerHTML =
    `<h3>${content[0]}</h3><p class="formula">θ̇ = ω &nbsp; | &nbsp; ω̇ = −(g/L) sin θ − (b/mL²) ω</p><p class="formula">vₜ = rω &nbsp; | &nbsp; aₜ = rα &nbsp; | &nbsp; a꜀ = rω²</p><p class="formula">f = Rᵀ(a − g) &nbsp; | &nbsp; p = p₀ exp(−gh/RT)</p><p>${content[1]}</p><p>${content[2]}</p><div class="chain">${['truth', 'filter', 'chip', 'host', 'out'].map((k) => '<span>' + T(k) + '</span>').join(' → ')}</div><p>${content[3]}</p><p>${content[4]}</p><div class="help-images">${['geometry', 'mounting_angles', 'signal_chain'].map((n) => `<img alt="${n}" loading="lazy" src="modelica/PendulumAltIMU/Resources/Images/${n}.png">`).join('')}</div><p><a href="https://www.pololu.com/product/2863" target="_blank" rel="noopener">Pololu AltIMU-10 v6</a> · <a href="https://github.com/ferrucci-franco/from_galileo_to_arduino" target="_blank" rel="noopener">Galileo to Arduino</a></p>`;
}
function store(k, v) {
  try {
    localStorage.setItem('pendulum-sim-' + k, v);
  } catch {}
}
function load(k, f) {
  try {
    return localStorage.getItem('pendulum-sim-' + k) || f;
  } catch {
    return f;
  }
}
function setTheme(v) {
  theme = v;
  document.documentElement.dataset.theme = v;
  $('themeBtn').textContent = v === 'dark' ? '☀️' : '🌓';
  store('theme', v);
  benchPost();
  if (sim) {
    buildPlots();
    renderGeom();
    renderClock();
  }
}
$('showValues').onclick = () => {
  document.body.classList.toggle('mobile-values');
  renderAll();
};
$('runBtn').onclick = run;
$('resetBtn').onclick = () => {
  p = clone(P0);
  $('duration').value = $('durationSlider').value = 8;
  now = 0;
  renderParams();
  run();
};
$('durationSlider').oninput = () => {
  $('duration').value = $('durationSlider').value;
  changed();
  scheduleRun();
};
$('duration').onchange = () => {
  $('durationSlider').value = $('duration').value;
  changed();
  scheduleRun();
};
$('playBtn').onclick = () => {
  if (dirty) return;
  playing = !playing;
  lastFrame = performance.now();
  syncDependent();
};
$('rewindBtn').onclick = () => {
  playing = false;
  syncDependent();
  setTime(0);
};
$('timeSlider').oninput = () => {
  playing = false;
  syncDependent();
  setTime(Number($('timeSlider').value));
};
$('vectorsOn').onchange = renderGeom;
$('plotTabs').onclick = (e) => {
  let b = e.target.closest('[data-tab]');
  if (!b) return;
  tab = b.dataset.tab;
  document.querySelectorAll('[data-tab]').forEach((x) => x.classList.toggle('active', x === b));
  buildPlots();
};
$('exportModel').onclick = exportProject;
$('exportCSV').onclick = exportCSV;
$('themeBtn').onclick = () => setTheme(theme === 'dark' ? 'light' : 'dark');
document.querySelectorAll('[data-lang]').forEach(
  (b) =>
    (b.onclick = () => {
      lang = b.dataset.lang;
      store('lang', lang);
      translate();
    }),
);
$('helpBtn').onclick = () => {
  $('help').showModal();
};
$('closeHelp').onclick = () => {
  $('help').close();
};
$('help').onclick = (e) => {
  if (e.target === $('help')) $('help').close();
};
const appFs = AppFullscreen.install({
  button: $('fsBtn'),
  texts: () => ({ fullscreen: T('full'), exitFullscreen: T('exitFs'), exitPill: T('exit') }),
});
document.addEventListener('fullscreenchange', () => renderAll());
window.addEventListener('resize', () => renderAll());
document.querySelectorAll('[data-mode]').forEach(
  (b) =>
    (b.onclick = () => {
      mode = b.dataset.mode;
      history.replaceState(null, '', '#' + mode);
      applyMode();
    }),
);
$('tauSlider').oninput = () => {
  est.tau = Number($('tauSlider').value);
  $('tau').value = est.tau;
  refreshEstimate();
};
$('tau').onchange = () => {
  const v = $('tau').valueAsNumber;
  if (v > 0) est.tau = v;
  syncEstControls();
  refreshEstimate();
};
$('rKnown').onchange = () => {
  est.rKnown = $('rKnown').checked;
  if (!est.rKnown && sim) est.r = sim.P.rIMU;
  syncEstControls();
  refreshEstimate();
};
$('rEst').onchange = () => {
  const v = $('rEst').valueAsNumber;
  if (v >= 0) est.r = v;
  refreshEstimate();
};
window.addEventListener('resize', benchPost);
mode = location.hash.slice(1) || load('mode', 'feel');
if (!MODES.includes(mode)) mode = 'feel';
lang = (new URLSearchParams(location.search).get('lang') || load('lang', 'fr')).toLowerCase();
if (!['en', 'fr', 'es'].includes(lang)) lang = 'fr';
setTheme(load('theme', matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'));
translate();
run();
applyMode();
