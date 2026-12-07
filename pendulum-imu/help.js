'use strict';
// Texts of the help pop-ups of modes 1 to 3 (the "i" button of each box), in the three languages.
// A key is the name of the box followed by the mode: scene_feel, ctl_data, p_theta_fusion...

// Drawing helpers of the two figures that explain what the accelerometer measures.
const FIG = (() => {
  const G = 'var(--text3)',
    A = 'var(--data-b)',
    F = 'var(--data-o)',
    it = 'font-style="italic" font-family="Georgia,serif" font-size="16" font-weight="600"';
  const arrow = (x0, y0, x1, y1, col, o = {}) => {
    const a = Math.atan2(y1 - y0, x1 - x0),
      h = o.thin ? 7 : 9,
      q = (d) => `${(x1 - h * Math.cos(a + d)).toFixed(1)},${(y1 - h * Math.sin(a + d)).toFixed(1)}`;
    return `<path d="M${x0.toFixed(1)},${y0.toFixed(1)}L${x1.toFixed(1)},${y1.toFixed(1)}" stroke="${col}" stroke-width="${o.thin ? 1.8 : 2.6}" fill="none" ${o.dash ? 'stroke-dasharray="5 4"' : ''}/><polygon points="${x1.toFixed(1)},${y1.toFixed(1)} ${q(0.42)} ${q(-0.42)}" fill="${col}"/>`;
  };
  const board = (x, y, deg = 0) =>
    `<g transform="translate(${x.toFixed(1)},${y.toFixed(1)}) rotate(${deg})"><rect x="-18" y="-9" width="36" height="18" rx="2" fill="#17875a"/><rect x="-4.5" y="-4.5" width="9" height="9" fill="#10151c" stroke="#fff"/></g>`;
  const txt = (s, x, y, col, extra = '') => `<text x="${x.toFixed(1)}" y="${y.toFixed(1)}" fill="${col}" ${extra}>${s}</text>`;
  const sub = (a, b) => `${a}<tspan dy="4" font-size="11">${b}</tspan><tspan dy="-4"> </tspan>`;
  const title = (s, x) => txt(s, x, 20, 'var(--text)', 'text-anchor="middle" font-weight="600" font-size="14"');
  const note = (s, x, y) => txt(s, x, y, 'var(--text2)', 'text-anchor="middle" font-size="13"');
  const dots = (d) => `<path d="${d}" stroke="var(--text3)" stroke-dasharray="2 4" fill="none"/>`;
  const svg = (w, h, body) => `<div class="pop-figwrap"><svg class="pop-fig" viewBox="0 0 ${w} ${h}" role="img"><g font-family="Outfit,sans-serif" font-size="13">${body}</g></svg></div>`;
  return { G, A, F, it, arrow, board, txt, sub, title, note, dots, svg };
})();

// Figure 0: photo of the real board (Pololu AltIMU-10 v6) with the axes of the LSM6DSO drawn on it. t = [chip label, credit].
function figBoard(t) {
  const c = [520, 530], // centre of the LSM6DSO in the photo (1200 × 945)
    ax = [
      ['X', 'var(--data-r)', -0.79, -0.62, 300],
      ['Y', 'var(--data-g)', -0.77, 0.63, 230],
      ['Z', 'var(--data-b)', 0, -1, 280],
    ];
  const arrow = ([n, col, ux, uy, len]) => {
    const x = c[0] + ux * len,
      y = c[1] + uy * len,
      a = Math.atan2(uy, ux),
      q = (d) => `${(x - 34 * Math.cos(a + d)).toFixed(0)},${(y - 34 * Math.sin(a + d)).toFixed(0)}`,
      line = `M${c[0]},${c[1]}L${(x - 20 * ux).toFixed(0)},${(y - 20 * uy).toFixed(0)}`;
    return `<path d="${line}" stroke="#fff" stroke-width="16" stroke-linecap="round"/><polygon points="${x.toFixed(0)},${y.toFixed(0)} ${q(0.42)} ${q(-0.42)}" fill="${col}" stroke="#fff" stroke-width="6" stroke-linejoin="round"/><path d="${line}" stroke="${col}" stroke-width="9" stroke-linecap="round"/>
<text x="${(x + ux * 38).toFixed(0)}" y="${(y + uy * 38 + 16).toFixed(0)}" text-anchor="middle" font-size="50" font-weight="700" fill="${col}" stroke="#fff" stroke-width="8" paint-order="stroke">${n}</text>`;
  };
  return `<div class="pop-figwrap"><svg class="pop-fig photo" viewBox="0 0 1200 945" role="img"><image href="img/altimu10v6.jpg" width="1200" height="945"/>
<g font-family="Outfit,sans-serif">${ax.map(arrow).join('')}<circle cx="${c[0]}" cy="${c[1]}" r="11" fill="#fff" stroke="#10151c" stroke-width="4"/>
<path d="M475,612L330,850" stroke="#10151c" stroke-width="3"/><text x="150" y="895" font-size="34" font-weight="600" fill="#10151c" stroke="#fff" stroke-width="7" paint-order="stroke">${t[0]}</text>
<text x="1185" y="930" text-anchor="end" font-size="26" fill="#5b6675">${t[1]}</text></g></svg></div>`;
}

// Figure 1: f = a − g in three simple situations. t = [rest, free fall, pushed, table].
function figCases(t) {
  const { G, A, F, it, arrow, board, txt, title, note, dots, svg } = FIG,
    y = 120,
    g = 56;
  const x1 = 100,
    x2 = 300,
    x3 = 490;
  return svg(
    600,
    230,
    `${title(t[0], x1)}
<path d="M${x1 - 50},${y + 10}H${x1 + 50}" stroke="var(--text3)" stroke-width="3"/>${txt(t[3], x1 + 54, y + 14, G, 'font-size="12"')}
${board(x1, y)}${arrow(x1, y, x1, y + g, G)}${txt('g', x1 + 9, y + g - 4, G, it)}
${arrow(x1, y, x1, y - g, F)}${txt('f = −g', x1 + 10, y - g + 12, F, it)}
${note('a = 0', x1, 215)}
<path d="M200,10V220" stroke="var(--border2)"/>
${title(t[1], x2)}
${board(x2, y)}${arrow(x2 - 9, y, x2 - 9, y + g, G)}${txt('g', x2 - 26, y + g - 4, G, it)}
${arrow(x2 + 9, y, x2 + 9, y + g, A)}${txt('a = g', x2 + 18, y + g - 4, A, it)}
${txt('f = 0', x2, y - 26, F, it + ' text-anchor="middle"')}
${note('a = g', x2, 215)}
<path d="M400,10V220" stroke="var(--border2)"/>
${title(t[2], x3)}
${board(x3 - 30, y)}${arrow(x3 - 30, y, x3 - 30, y + g, G)}${txt('g', x3 - 48, y + g - 4, G, it)}
${arrow(x3 - 30, y, x3 - 30, y - g, G, { dash: 1 })}${txt('−g', x3 - 58, y - g + 12, G, it)}
${arrow(x3 - 30, y, x3 + 30, y, A)}${txt('a', x3 + 36, y + 16, A, it)}
${dots(`M${x3 - 30},${y - g}H${x3 + 30}V${y}`)}
${arrow(x3 - 30, y, x3 + 30, y - g, F)}${txt('f = a − g', x3 + 14, y - g - 8, F, it + ' text-anchor="middle"')}
${note('a ≠ 0', x3, 215)}`
  );
}

// Figure 2: on the pendulum, a = tangential + centripetal (left), then f = a − g (right). t = [title left, title right, axis].
function figPendulum(t) {
  const { G, A, F, it, arrow, board, txt, sub, title, dots, svg } = FIG;
  const th = (40 * Math.PI) / 180,
    th0 = (75 * Math.PI) / 180,
    R = 125, // px from the axis to the chip
    Lp = 262, // px from the axis to the weight
    S = 84, // px for 1 g
    d = [Math.sin(th), Math.cos(th)], // along the rod, away from the axis (y down)
    tg = [Math.cos(th), -Math.sin(th)], // tangent, towards increasing angle
    k = R / Lp,
    at = -k * Math.sin(th) * S, // r·α with α = −(g/L)·sin θ
    ac = k * 2 * (Math.cos(th) - Math.cos(th0)) * S; // r·ω² from the energy
  const panel = (x0, second) => {
    const px = x0 + 95,
      py = 58,
      cx = px + R * d[0],
      cy = py + R * d[1],
      bx = px + Lp * d[0],
      by = py + Lp * d[1],
      vt = [at * tg[0], at * tg[1]],
      vc = [-ac * d[0], -ac * d[1]],
      va = [vt[0] + vc[0], vt[1] + vc[1]];
    const arc = (a0, a1) => {
      const P = (a) => `${(px + R * Math.sin(a)).toFixed(1)},${(py + R * Math.cos(a)).toFixed(1)}`;
      return `<path d="M${P(a0)}A${R},${R} 0 0 0 ${P(a1)}" stroke="var(--text3)" stroke-dasharray="3 5" fill="none"/>`;
    };
    let o = `${arc(-0.35, 1.25)}<path d="M${px},${py}V${py + 60}" stroke="var(--text3)" stroke-dasharray="2 4"/>
<path d="M${px},${py}L${bx.toFixed(1)},${by.toFixed(1)}" stroke="var(--text3)" stroke-width="3"/>
<circle cx="${bx.toFixed(1)}" cy="${by.toFixed(1)}" r="11" fill="var(--accent)"/>
<circle cx="${px}" cy="${py}" r="5" fill="var(--text)"/>${txt(t[2], px - 10, py - 10, 'var(--text2)', 'font-size="12" text-anchor="middle"')}
${second ? '' : txt('r', px + (R / 2) * d[0] + 12, py + (R / 2) * d[1] + 2, 'var(--data-g)', it)}
${board(cx, cy, 90 - 40)}`;
    if (!second) {
      o += `${dots(`M${(cx + vt[0]).toFixed(1)},${(cy + vt[1]).toFixed(1)}L${(cx + va[0]).toFixed(1)},${(cy + va[1]).toFixed(1)}L${(cx + vc[0]).toFixed(1)},${(cy + vc[1]).toFixed(1)}`)}
${arrow(cx, cy, cx + vt[0], cy + vt[1], A, { thin: 1 })}${txt(sub('a', 't') + '= r·α', cx + vt[0] - 4, cy + vt[1] + 22, A, it + ' text-anchor="middle"')}
${arrow(cx, cy, cx + vc[0], cy + vc[1], A, { thin: 1 })}${txt(sub('a', 'c') + '= r·ω²', cx + vc[0] + 12, cy + vc[1] - 6, A, it)}
${arrow(cx, cy, cx + va[0], cy + va[1], A)}${txt('a', cx + va[0] - 16, cy + va[1] + 4, A, it)}`;
    } else {
      o += `${arrow(cx, cy, cx, cy + S, G)}${txt('g', cx + 9, cy + S - 4, G, it)}
${arrow(cx, cy, cx, cy - S, G, { dash: 1 })}${txt('−g', cx + 10, cy - S + 30, G, it)}
${dots(`M${cx.toFixed(1)},${(cy - S).toFixed(1)}L${(cx + va[0]).toFixed(1)},${(cy + va[1] - S).toFixed(1)}L${(cx + va[0]).toFixed(1)},${(cy + va[1]).toFixed(1)}`)}
${arrow(cx, cy, cx + va[0], cy + va[1], A)}${txt('a', cx + va[0] - 16, cy + va[1] + 6, A, it)}
${arrow(cx, cy, cx + va[0], cy + va[1] - S, F)}${txt('f = a − g', cx + va[0] + 4, cy + va[1] - S - 10, F, it)}`;
    }
    return o;
  };
  return svg(600, 290, `${title(t[0], 150)}${panel(10, false)}<path d="M300,10V280" stroke="var(--border2)"/>${title(t[1], 450)}${panel(310, true)}`);
}

const HELP = {
  fr: {
    scene_feel: () => `<p><b>Le dessin</b> : le pendule vu de face, avec la carte AltIMU-10 v6 (agrandie) et ses axes <b style="color:var(--data-r)">X</b>, <b style="color:var(--data-g)">Y</b>, <b style="color:var(--data-b)">Z</b>. Glissez la masse pour changer la longueur et l’angle de départ, la carte pour changer sa position r.</p><p>Sur la carte réelle, les axes sont ceux de la puce LSM6DSO (accéléromètre et gyroscope dans le même boîtier) : X le long de la carte, en s’éloignant des broches ; Y vers le bord SCL ; Z sortant de la face des composants.</p>${figBoard(['LSM6DSO', 'Photo : Pololu'])}<p>La flèche orange <i style="color:var(--data-o)"><b>f</b></i> est ce que mesure l’accéléromètre ; voici d’où elle vient.</p>
<h4>1. Ce que mesure un accéléromètre</h4>
<p>Dans la puce, une minuscule masse est tenue par des ressorts. La puce mesure la <b>force que les ressorts exercent pour tenir cette masse</b>, divisée par la masse : c’est le vecteur <i style="color:var(--data-o)"><b>f</b></i>, appelé <b>force spécifique</b> (en m/s² ou en g).</p>
<p><b>La gravité seule ne déforme pas les ressorts.</b> Elle tire de la même façon sur la masse et sur le boîtier : si rien d’autre n’agit (chute libre), les deux tombent ensemble et les ressorts restent détendus.</p><p><b>Ce qui déforme les ressorts, c’est toute autre force appliquée au boîtier</b> : la table qui le soutient, la tige qui l’entraîne. Cette force ne touche pas la masse ; ce sont les ressorts qui doivent la lui transmettre pour qu’elle suive le boîtier. Posée sur une table, la puce mesure donc bien quelque chose : pas la gravité, mais la table qui l’empêche de tomber.</p><p>La loi de Newton pour la petite masse, m·a = (force des ressorts) + m·g, donne :</p>
<p class="eq"><i style="color:var(--data-o)"><b>f</b></i> = <i style="color:var(--data-b)"><b>a</b></i> − <i><b>g</b></i></p>
<ul><li><i style="color:var(--data-b)"><b>a</b></i> : l’<b>accélération de la puce</b>, c’est-à-dire la façon dont sa vitesse change (en valeur ou en direction), vue depuis la salle ;</li><li><i><b>g</b></i> : la <b>gravité</b>, 9,81 m/s² vers le bas.</li></ul>
${figCases(['posée, immobile', 'en chute libre', 'poussée vers la droite', 'table'])}
<ul><li><b>Immobile</b> : a = 0, donc f = −g. La puce indique 1 g <b>vers le haut</b> : les ressorts retiennent la masse contre son poids.</li><li><b>En chute libre</b> : a = g, donc f = 0. Rien ne retient la masse : la puce indique zéro.</li><li><b>Poussée</b> : a n’est pas nulle, et f n’est plus vertical.</li></ul>
<h4>2. Qui est a sur le pendule ?</h4>
<p>La puce est à la distance r de l’axe : elle parcourt un arc de cercle de rayon r. Son accélération <i style="color:var(--data-b)"><b>a</b></i> a deux parties.</p>
<ul><li><b>Tangentielle</b>, a<sub>t</sub> = r·α, le long de l’arc : la puce va plus vite ou moins vite. α est l’accélération angulaire du pendule (la variation de ω par seconde).</li><li><b>Centripète</b>, a<sub>c</sub> = r·ω², vers l’axe : la trajectoire se courbe. ω est la vitesse angulaire du pendule.</li></ul>
${figPendulum(['l’accélération a de la puce', 'ce que mesure la puce', 'axe'])}
<h4>3. À retenir</h4>
<ul><li>a<sub>t</sub> et a<sub>c</sub> sont proportionnelles à r. Avec la puce <b>sur l’axe</b> (r = 0), a = 0 et f = −g à tout instant : la direction de f donne exactement l’inclinaison.</li><li>Plus la puce est <b>loin de l’axe</b> et plus le mouvement est vif, plus f s’écarte de −g. Un angle calculé avec l’accéléromètre seul est alors faux : c’est le problème traité dans le mode 3.</li><li>Le graphique « Accéléromètre » montre f projeté sur les axes X, Y, Z de la carte.</li></ul>
<p><b>Lancer</b> joue la simulation ; <b>⏭</b> va directement à la fin ; <b>Réinitialiser</b> efface tout ; <b>Exporter CSV</b> enregistre les courbes.</p>`,
    scene_data: () => `<p>Le pendule vu de face, avec la carte AltIMU-10 v6 (agrandie) et ses axes X, Y, Z. Le carré noir cerclé de blanc est la puce LSM6DSO : accéléromètre et gyroscope y sont au même point, à la distance r de l’axe.</p><p>Glissez la masse (longueur, angle de départ) ou la carte (position r). <b>Lancer</b> joue la simulation ; <b>⏭</b> va à la fin ; <b>Réinitialiser</b> efface tout ; <b>Exporter CSV</b> enregistre les courbes.</p>`,
    scene_fusion: () => `<p>Le pendule vu de face. Le trait pointillé <b style="color:var(--data-t)">θ̂</b> est l’angle estimé par l’Arduino (filtre complémentaire) : il doit rester sur la tige.</p><p>Glissez la masse (longueur, angle de départ) ou la carte (position r). <b>Lancer</b> joue la simulation ; <b>⏭</b> va à la fin ; <b>Réinitialiser</b> efface tout ; <b>Exporter CSV</b> enregistre les courbes.</p>`,
    ctl_feel: () => `<ul><li><b>Longueur L</b> : distance de l’axe à la masse (tige de 50 cm).</li><li><b>Position r</b> : distance de l’axe à la puce. À r = 0 la carte ne sent que la gravité.</li><li><b>Angle de départ</b> : le pendule est lâché sans vitesse depuis cet angle.</li><li><b>Frottement</b> : vitesse à laquelle l’oscillation s’amortit.</li><li><b>Roulis, tangage, lacet</b> : rotations de la carte autour de ses axes X, Y, Z. À plat : X tangent, Y vers l’axe, Z le long de l’axe de rotation.</li></ul><p>Au clavier, les flèches changent la valeur d’un pas.</p>`,
    ctl_data: () => `<ul><li><b>Cadence Arduino</b> : nombre de lectures par seconde. Le capteur, lui, mesure à sa propre cadence (104, 208 ou 416 Hz).</li><li><b>Étendues ±</b> : valeur maximale mesurable. Petite étendue = meilleure résolution, mais saturation si le mouvement est fort.</li><li><b>Bruit</b> : ajoute le bruit typique des capteurs.</li><li><b>Registres entiers</b> : le capteur range sa mesure dans un entier de 16 bits ; décochez pour voir la mesure sans cet arrondi.</li><li><b>Filtre interne</b> : passe-bas à l’intérieur de la puce.</li></ul>
<p><b>Afficher</b> choisit les étapes tracées : la <b>grandeur physique</b> (idéale, trait fin), le <b>registre du capteur</b> (pointillé, à la cadence du capteur) et la <b>lecture de l’Arduino</b> (trait épais, à sa cadence, convertie en unités). <b>X, Y, Z</b> masquent ou montrent un axe.</p>
<p><b>Défauts des capteurs</b> : biais du gyroscope, décalage de l’accéléromètre, et un passe-bas optionnel calculé sur l’Arduino.</p>`,
    ctl_fusion: () => `<ul><li><b>Constante de temps τ</b> du filtre complémentaire. Petite : il suit l’accéléromètre (pas de dérive, plus de bruit). Grande : il suit le gyroscope (lisse, mais corrige lentement son biais).</li><li><b>Biais du gyroscope</b> : erreur constante du gyroscope ; c’est elle qui fait dériver le gyroscope intégré.</li><li><b>L’Arduino connaît r</b> : il retire alors les accélérations tangentielle et centripète de la mesure. Décochez pour voir l’effet d’un r mal connu.</li><li><b>Bruit des capteurs</b> : avec ou sans.</li></ul>`,
    side_data: () => `<p>Ce que fait l’Arduino à chaque lecture : il lit un <b>entier</b> de 16 bits dans le registre et le multiplie par un <b>facteur</b> (unités par LSB, qui dépend de l’étendue choisie) pour obtenir un <b>float</b> de 32 bits en g ou en °/s.</p><p>Les valeurs sont celles de l’instant du curseur.</p>`,
    side_fusion: () => `<p>Erreur efficace (RMS) de chaque estimateur sur toute la simulation, par rapport à la valeur vraie. Le plus petit des quatre estimateurs d’angle est en gras.</p><ul><li><b>gyroscope intégré</b> : dérive à cause du biais.</li><li><b>accéléromètre seul</b> : angle de la gravité, faussé par le mouvement.</li><li><b>accéléromètre corrigé</b> : accélérations du mouvement retirées.</li><li><b>filtre complémentaire</b> : mélange des deux.</li></ul>`,
    code_data: () => `<p>Le code que l’Arduino exécute pour convertir un registre en unités, avec les facteurs correspondant aux étendues choisies. Sur un UNO ou un Mega, <code>float</code> a 32 bits.</p>`,
    code_fusion: () => `<p>Le filtre complémentaire tel qu’il s’écrit sur l’Arduino, avec les valeurs choisies. Il s’exécute à chaque lecture.</p>`,
    p_theta_feel: () => `<p>L’angle vrai du pendule, 0° à la verticale. C’est ce que donnerait un codeur parfait.</p>`,
    p_acc_feel: () => `<p>Les composantes de la force spécifique f sur les axes X, Y, Z de la carte, en g, sans aucun défaut de capteur. Carte à plat : X = partie tangentielle (r·α + g·sin θ), Y = partie vers l’axe (r·ω² + g·cos θ), Z = 0.</p>`,
    p_gyro_feel: () => `<p>La vitesse de rotation autour de chaque axe de la carte, en °/s. Carte à plat, seule Z tourne : c’est ω. Elle ne dépend pas de la position r.</p>`,
    p_acc_data: () => `<p>L’accéléromètre aux étapes cochées dans « Afficher » : grandeur physique (trait fin), registre du capteur (pointillé) et lecture de l’Arduino (trait épais). Zoomez pour voir les marches d’échantillonnage et de quantification.</p>`,
    p_gyro_data: () => `<p>Le gyroscope aux étapes cochées dans « Afficher ». Si la courbe s’aplatit en haut ou en bas, le capteur sature : augmentez son étendue.</p>`,
    p_theta_fusion: () => `<p>L’angle vrai et trois estimations faites avec l’IMU seule : <b style="color:var(--data-o)">gyroscope intégré</b>, <b style="color:var(--data-p)">accéléromètre corrigé</b> et <b style="color:var(--data-t)">filtre complémentaire</b>. Cliquez sur une légende pour masquer une courbe.</p>`,
    p_err_fusion: () => `<p>Estimation moins angle vrai. Le gyroscope intégré s’éloigne peu à peu (dérive) ; l’accéléromètre est bruité mais centré ; le filtre complémentaire garde le meilleur des deux. « accéléromètre seul » est masqué au départ : cliquez sur sa légende pour le voir.</p>`,
    p_omega_fusion: () => `<p>La vitesse angulaire vraie, celle du gyroscope (axe du pendule) et la dérivée du codeur, en escalier parce que le codeur avance par pas.</p>`,
  },
  en: {
    scene_feel: () => `<p><b>The drawing</b>: the pendulum seen from the front, with the AltIMU-10 v6 board (enlarged) and its axes <b style="color:var(--data-r)">X</b>, <b style="color:var(--data-g)">Y</b>, <b style="color:var(--data-b)">Z</b>. Drag the weight to change the length and the start angle, the board to change its position r.</p><p>On the real board, the axes are those of the LSM6DSO chip (accelerometer and gyroscope in the same package): X along the board, away from the pins; Y towards the SCL edge; Z out of the component side.</p>${figBoard(['LSM6DSO', 'Photo: Pololu'])}<p>The orange arrow <i style="color:var(--data-o)"><b>f</b></i> is what the accelerometer measures; here is where it comes from.</p>
<h4>1. What an accelerometer measures</h4>
<p>Inside the chip, a tiny mass is held by springs. The chip measures the <b>force the springs exert to hold that mass</b>, divided by the mass: this is the vector <i style="color:var(--data-o)"><b>f</b></i>, called the <b>specific force</b> (in m/s² or in g).</p>
<p><b>Gravity alone does not deform the springs.</b> It pulls on the mass and on the package in the same way: if nothing else acts (free fall), both fall together and the springs stay relaxed.</p><p><b>What deforms the springs is any other force applied to the package</b>: the table holding it, the rod dragging it along. That force does not touch the mass; the springs have to pass it on so that the mass follows the package. Lying on a table, the chip does measure something: not gravity, but the table that keeps it from falling.</p><p>Newton's law for the small mass, m·a = (spring force) + m·g, gives:</p>
<p class="eq"><i style="color:var(--data-o)"><b>f</b></i> = <i style="color:var(--data-b)"><b>a</b></i> − <i><b>g</b></i></p>
<ul><li><i style="color:var(--data-b)"><b>a</b></i>: the <b>acceleration of the chip</b>, that is, how its velocity changes (in size or in direction), seen from the room;</li><li><i><b>g</b></i>: <b>gravity</b>, 9.81 m/s² downwards.</li></ul>
${figCases(['lying still', 'in free fall', 'pushed to the right', 'table'])}
<ul><li><b>Still</b>: a = 0, so f = −g. The chip reads 1 g <b>upwards</b>: the springs hold the mass against its weight.</li><li><b>In free fall</b>: a = g, so f = 0. Nothing holds the mass: the chip reads zero.</li><li><b>Pushed</b>: a is not zero, and f is no longer vertical.</li></ul>
<h4>2. What is a on the pendulum?</h4>
<p>The chip is at the distance r from the axis: it moves along an arc of radius r. Its acceleration <i style="color:var(--data-b)"><b>a</b></i> has two parts.</p>
<ul><li><b>Tangential</b>, a<sub>t</sub> = r·α, along the arc: the chip speeds up or slows down. α is the angular acceleration of the pendulum (the change of ω per second).</li><li><b>Centripetal</b>, a<sub>c</sub> = r·ω², towards the axis: the path bends. ω is the angular velocity of the pendulum.</li></ul>
${figPendulum(['the acceleration a of the chip', 'what the chip measures', 'axis'])}
<h4>3. To remember</h4>
<ul><li>a<sub>t</sub> and a<sub>c</sub> are proportional to r. With the chip <b>on the axis</b> (r = 0), a = 0 and f = −g at every instant: the direction of f gives the tilt exactly.</li><li>The <b>farther from the axis</b> the chip is and the livelier the motion, the more f departs from −g. An angle computed from the accelerometer alone is then wrong: this is the problem treated in mode 3.</li><li>The "Accelerometer" plot shows f projected on the X, Y, Z axes of the board.</li></ul>
<p><b>Launch</b> plays the simulation; <b>⏭</b> goes straight to the end; <b>Reset</b> clears everything; <b>Export CSV</b> saves the curves.</p>`,
    scene_data: () => `<p>The pendulum seen from the front, with the AltIMU-10 v6 board (enlarged) and its axes X, Y, Z. The black square outlined in white is the LSM6DSO chip: accelerometer and gyroscope are at the same point in it, at the distance r from the axis.</p><p>Drag the weight (length, start angle) or the board (position r). <b>Launch</b> plays the simulation; <b>⏭</b> goes to the end; <b>Reset</b> clears everything; <b>Export CSV</b> saves the curves.</p>`,
    scene_fusion: () => `<p>The pendulum seen from the front. The dashed line <b style="color:var(--data-t)">θ̂</b> is the angle estimated by the Arduino (complementary filter): it should stay on the rod.</p><p>Drag the weight (length, start angle) or the board (position r). <b>Launch</b> plays the simulation; <b>⏭</b> goes to the end; <b>Reset</b> clears everything; <b>Export CSV</b> saves the curves.</p>`,
    ctl_feel: () => `<ul><li><b>Length L</b>: distance from the axis to the weight (50 cm rod).</li><li><b>Position r</b>: distance from the axis to the chip. At r = 0 the board feels gravity only.</li><li><b>Start angle</b>: the pendulum is released without velocity from this angle.</li><li><b>Friction</b>: how fast the oscillation dies out.</li><li><b>Roll, pitch, yaw</b>: rotations of the board about its X, Y, Z axes. Flat: X tangent, Y towards the axis, Z along the axis of rotation.</li></ul><p>On the keyboard, the arrows change the value by one step.</p>`,
    ctl_data: () => `<ul><li><b>Arduino rate</b>: number of readings per second. The sensor itself measures at its own rate (104, 208 or 416 Hz).</li><li><b>Ranges ±</b>: largest measurable value. Small range = finer resolution, but saturation if the motion is strong.</li><li><b>Noise</b>: adds the typical noise of the sensors.</li><li><b>Integer registers</b>: the sensor stores its measurement in a 16-bit integer; untick to see the measurement without that rounding.</li><li><b>Internal filter</b>: low-pass inside the chip.</li></ul>
<p><b>Show</b> chooses the stages that are plotted: the <b>physical quantity</b> (ideal, thin line), the <b>sensor register</b> (dotted, at the sensor rate) and the <b>Arduino reading</b> (thick line, at its rate, converted to units). <b>X, Y, Z</b> hide or show an axis.</p>
<p><b>Sensor defects</b>: gyroscope bias, accelerometer offset, and an optional low-pass computed on the Arduino.</p>`,
    ctl_fusion: () => `<ul><li><b>Time constant τ</b> of the complementary filter. Small: it follows the accelerometer (no drift, more noise). Large: it follows the gyroscope (smooth, but slow to correct its bias).</li><li><b>Gyroscope bias</b>: constant error of the gyroscope; it is what makes the integrated gyroscope drift.</li><li><b>The Arduino knows r</b>: it then removes the tangential and centripetal accelerations from the measurement. Untick to see the effect of a badly known r.</li><li><b>Sensor noise</b>: with or without.</li></ul>`,
    side_data: () => `<p>What the Arduino does at each reading: it reads a 16-bit <b>integer</b> from the register and multiplies it by a <b>factor</b> (units per LSB, which depends on the chosen range) to get a 32-bit <b>float</b> in g or in °/s.</p><p>The values are those at the cursor time.</p>`,
    side_fusion: () => `<p>RMS error of each estimator over the whole run, against the true value. The smallest of the four angle estimators is in bold.</p><ul><li><b>integrated gyroscope</b>: drifts because of the bias.</li><li><b>accelerometer alone</b>: angle of gravity, disturbed by the motion.</li><li><b>accelerometer corrected</b>: accelerations of the motion removed.</li><li><b>complementary filter</b>: blend of the two.</li></ul>`,
    code_data: () => `<p>The code the Arduino runs to convert a register into units, with the factors for the chosen ranges. On an UNO or a Mega, <code>float</code> has 32 bits.</p>`,
    code_fusion: () => `<p>The complementary filter as it is written on the Arduino, with the chosen values. It runs at each reading.</p>`,
    p_theta_feel: () => `<p>The true angle of the pendulum, 0° at the vertical. It is what a perfect encoder would give.</p>`,
    p_acc_feel: () => `<p>The components of the specific force f along the X, Y, Z axes of the board, in g, without any sensor defect. Board flat: X = tangential part (r·α + g·sin θ), Y = part towards the axis (r·ω² + g·cos θ), Z = 0.</p>`,
    p_gyro_feel: () => `<p>The rotation rate about each axis of the board, in °/s. Board flat, only Z turns: it is ω. It does not depend on the position r.</p>`,
    p_acc_data: () => `<p>The accelerometer at the stages ticked in "Show": physical quantity (thin line), sensor register (dotted) and Arduino reading (thick line). Zoom in to see the sampling and quantization steps.</p>`,
    p_gyro_data: () => `<p>The gyroscope at the stages ticked in "Show". If the curve flattens at the top or bottom, the sensor saturates: increase its range.</p>`,
    p_theta_fusion: () => `<p>The true angle and three estimates made from the IMU alone: <b style="color:var(--data-o)">integrated gyroscope</b>, <b style="color:var(--data-p)">accelerometer corrected</b> and <b style="color:var(--data-t)">complementary filter</b>. Click a legend entry to hide a curve.</p>`,
    p_err_fusion: () => `<p>Estimate minus true angle. The integrated gyroscope moves away little by little (drift); the accelerometer is noisy but centred; the complementary filter keeps the best of both. "accelerometer alone" is hidden at first: click its legend entry to see it.</p>`,
    p_omega_fusion: () => `<p>The true angular velocity, that of the gyroscope (pendulum axis) and the derivative of the encoder, in steps because the encoder moves by counts.</p>`,
  },
  es: {
    scene_feel: () => `<p><b>El dibujo</b>: el péndulo visto de frente, con la placa AltIMU-10 v6 (ampliada) y sus ejes <b style="color:var(--data-r)">X</b>, <b style="color:var(--data-g)">Y</b>, <b style="color:var(--data-b)">Z</b>. Arrastra la masa para cambiar el largo y el ángulo inicial, y la placa para cambiar su posición r.</p><p>En la placa real, los ejes son los del chip LSM6DSO (acelerómetro y giroscopio en el mismo encapsulado): X a lo largo de la placa, alejándose de los pines; Y hacia el borde SCL; Z saliendo de la cara de los componentes.</p>${figBoard(['LSM6DSO', 'Foto: Pololu'])}<p>La flecha naranja <i style="color:var(--data-o)"><b>f</b></i> es lo que mide el acelerómetro; aquí se explica de dónde sale.</p>
<h4>1. Qué mide un acelerómetro</h4>
<p>Dentro del chip, una masa minúscula está sostenida por resortes. El chip mide la <b>fuerza que hacen los resortes para sostener esa masa</b>, dividida por la masa: es el vector <i style="color:var(--data-o)"><b>f</b></i>, llamado <b>fuerza específica</b> (en m/s² o en g).</p>
<p><b>La gravedad sola no deforma los resortes.</b> Tira igual de la masa y del encapsulado: si nada más actúa (caída libre), los dos caen juntos y los resortes quedan relajados.</p><p><b>Lo que deforma los resortes es cualquier otra fuerza aplicada al encapsulado</b>: la mesa que lo sostiene, la varilla que lo arrastra. Esa fuerza no toca la masa; son los resortes los que tienen que transmitírsela para que la masa siga al encapsulado. Apoyado en una mesa, el chip sí mide algo: no la gravedad, sino la mesa que le impide caer.</p><p>La ley de Newton para la masa pequeña, m·a = (fuerza de los resortes) + m·g, da:</p>
<p class="eq"><i style="color:var(--data-o)"><b>f</b></i> = <i style="color:var(--data-b)"><b>a</b></i> − <i><b>g</b></i></p>
<ul><li><i style="color:var(--data-b)"><b>a</b></i>: la <b>aceleración del chip</b>, es decir, cómo cambia su velocidad (en valor o en dirección), vista desde la sala;</li><li><i><b>g</b></i>: la <b>gravedad</b>, 9,81 m/s² hacia abajo.</li></ul>
${figCases(['apoyada, quieta', 'en caída libre', 'empujada hacia la derecha', 'mesa'])}
<ul><li><b>Quieta</b>: a = 0, entonces f = −g. El chip indica 1 g <b>hacia arriba</b>: los resortes sostienen la masa contra su peso.</li><li><b>En caída libre</b>: a = g, entonces f = 0. Nada sostiene la masa: el chip indica cero.</li><li><b>Empujada</b>: a no es nula, y f deja de ser vertical.</li></ul>
<h4>2. ¿Quién es a en el péndulo?</h4>
<p>El chip está a la distancia r del eje: recorre un arco de círculo de radio r. Su aceleración <i style="color:var(--data-b)"><b>a</b></i> tiene dos partes.</p>
<ul><li><b>Tangencial</b>, a<sub>t</sub> = r·α, a lo largo del arco: el chip va más rápido o más lento. α es la aceleración angular del péndulo (cuánto cambia ω por segundo).</li><li><b>Centrípeta</b>, a<sub>c</sub> = r·ω², hacia el eje: la trayectoria se curva. ω es la velocidad angular del péndulo.</li></ul>
${figPendulum(['la aceleración a del chip', 'lo que mide el chip', 'eje'])}
<h4>3. Para recordar</h4>
<ul><li>a<sub>t</sub> y a<sub>c</sub> son proporcionales a r. Con el chip <b>en el eje</b> (r = 0), a = 0 y f = −g en todo instante: la dirección de f da exactamente la inclinación.</li><li>Cuanto más <b>lejos del eje</b> está el chip y más vivo es el movimiento, más se aparta f de −g. Un ángulo calculado solo con el acelerómetro sale entonces mal: es el problema que trata el modo 3.</li><li>El gráfico «Acelerómetro» muestra f proyectado sobre los ejes X, Y, Z de la placa.</li></ul>
<p><b>Lanzar</b> reproduce la simulación; <b>⏭</b> va directo al final; <b>Reiniciar</b> borra todo; <b>Exportar CSV</b> guarda las curvas.</p>`,
    scene_data: () => `<p>El péndulo visto de frente, con la placa AltIMU-10 v6 (ampliada) y sus ejes X, Y, Z. El cuadrado negro con borde blanco es el chip LSM6DSO: acelerómetro y giroscopio están en el mismo punto, a la distancia r del eje.</p><p>Arrastra la masa (largo, ángulo inicial) o la placa (posición r). <b>Lanzar</b> reproduce la simulación; <b>⏭</b> va al final; <b>Reiniciar</b> borra todo; <b>Exportar CSV</b> guarda las curvas.</p>`,
    scene_fusion: () => `<p>El péndulo visto de frente. La línea punteada <b style="color:var(--data-t)">θ̂</b> es el ángulo estimado por el Arduino (filtro complementario): debe quedar sobre la varilla.</p><p>Arrastra la masa (largo, ángulo inicial) o la placa (posición r). <b>Lanzar</b> reproduce la simulación; <b>⏭</b> va al final; <b>Reiniciar</b> borra todo; <b>Exportar CSV</b> guarda las curvas.</p>`,
    ctl_feel: () => `<ul><li><b>Largo L</b>: distancia del eje a la masa (varilla de 50 cm).</li><li><b>Posición r</b>: distancia del eje al chip. Con r = 0 la placa solo siente la gravedad.</li><li><b>Ángulo inicial</b>: el péndulo se suelta sin velocidad desde ese ángulo.</li><li><b>Rozamiento</b>: qué tan rápido se amortigua la oscilación.</li><li><b>Alabeo, cabeceo, guiñada</b>: rotaciones de la placa alrededor de sus ejes X, Y, Z. A plano: X tangente, Y hacia el eje, Z a lo largo del eje de giro.</li></ul><p>Con el teclado, las flechas cambian el valor de a un paso.</p>`,
    ctl_data: () => `<ul><li><b>Cadencia Arduino</b>: lecturas por segundo. El sensor mide a su propia cadencia (104, 208 o 416 Hz).</li><li><b>Rangos ±</b>: valor máximo medible. Rango chico = mejor resolución, pero satura si el movimiento es fuerte.</li><li><b>Ruido</b>: agrega el ruido típico de los sensores.</li><li><b>Registros enteros</b>: el sensor guarda su medición en un entero de 16 bits; desmárcalo para ver la medición sin ese redondeo.</li><li><b>Filtro interno</b>: pasa-bajos dentro del chip.</li></ul>
<p><b>Mostrar</b> elige las etapas que se dibujan: la <b>magnitud física</b> (ideal, línea fina), el <b>registro del sensor</b> (punteado, a la cadencia del sensor) y la <b>lectura del Arduino</b> (línea gruesa, a su cadencia, convertida a unidades). <b>X, Y, Z</b> ocultan o muestran un eje.</p>
<p><b>Defectos de los sensores</b>: sesgo del giroscopio, offset del acelerómetro y un pasa-bajos opcional calculado en el Arduino.</p>`,
    ctl_fusion: () => `<ul><li><b>Constante de tiempo τ</b> del filtro complementario. Chica: sigue al acelerómetro (sin deriva, más ruido). Grande: sigue al giroscopio (suave, pero corrige lento su sesgo).</li><li><b>Sesgo del giroscopio</b>: error constante del giroscopio; es lo que hace derivar al giroscopio integrado.</li><li><b>El Arduino conoce r</b>: entonces resta las aceleraciones tangencial y centrípeta de la medición. Desmárcalo para ver el efecto de un r mal conocido.</li><li><b>Ruido de los sensores</b>: con o sin.</li></ul>`,
    side_data: () => `<p>Lo que hace el Arduino en cada lectura: lee un <b>entero</b> de 16 bits del registro y lo multiplica por un <b>factor</b> (unidades por LSB, que depende del rango elegido) para obtener un <b>float</b> de 32 bits en g o en °/s.</p><p>Los valores son los del instante del cursor.</p>`,
    side_fusion: () => `<p>Error eficaz (RMS) de cada estimador en toda la simulación, respecto al valor real. El menor de los cuatro estimadores de ángulo está en negrita.</p><ul><li><b>giroscopio integrado</b>: deriva por el sesgo.</li><li><b>acelerómetro solo</b>: ángulo de la gravedad, alterado por el movimiento.</li><li><b>acelerómetro corregido</b>: sin las aceleraciones del movimiento.</li><li><b>filtro complementario</b>: mezcla de los dos.</li></ul>`,
    code_data: () => `<p>El código que ejecuta el Arduino para convertir un registro a unidades, con los factores de los rangos elegidos. En un UNO o un Mega, <code>float</code> tiene 32 bits.</p>`,
    code_fusion: () => `<p>El filtro complementario tal como se escribe en el Arduino, con los valores elegidos. Se ejecuta en cada lectura.</p>`,
    p_theta_feel: () => `<p>El ángulo real del péndulo, 0° en la vertical. Es lo que daría un encoder perfecto.</p>`,
    p_acc_feel: () => `<p>Las componentes de la fuerza específica f en los ejes X, Y, Z de la placa, en g, sin ningún defecto de sensor. Placa a plano: X = parte tangencial (r·α + g·sen θ), Y = parte hacia el eje (r·ω² + g·cos θ), Z = 0.</p>`,
    p_gyro_feel: () => `<p>La velocidad de giro alrededor de cada eje de la placa, en °/s. Con la placa a plano solo gira Z: es ω. No depende de la posición r.</p>`,
    p_acc_data: () => `<p>El acelerómetro en las etapas marcadas en «Mostrar»: magnitud física (línea fina), registro del sensor (punteado) y lectura del Arduino (línea gruesa). Amplía para ver los escalones de muestreo y de cuantización.</p>`,
    p_gyro_data: () => `<p>El giroscopio en las etapas marcadas en «Mostrar». Si la curva se aplana arriba o abajo, el sensor satura: aumenta su rango.</p>`,
    p_theta_fusion: () => `<p>El ángulo real y tres estimaciones hechas solo con el IMU: <b style="color:var(--data-o)">giroscopio integrado</b>, <b style="color:var(--data-p)">acelerómetro corregido</b> y <b style="color:var(--data-t)">filtro complementario</b>. Haz clic en una leyenda para ocultar una curva.</p>`,
    p_err_fusion: () => `<p>Estimación menos ángulo real. El giroscopio integrado se aleja de a poco (deriva); el acelerómetro es ruidoso pero centrado; el filtro complementario se queda con lo mejor de ambos. «acelerómetro solo» empieza oculto: haz clic en su leyenda para verlo.</p>`,
    p_omega_fusion: () => `<p>La velocidad angular real, la del giroscopio (eje del péndulo) y la derivada del encoder, escalonada porque el encoder avanza por pasos.</p>`,
  },
};
