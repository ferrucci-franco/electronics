# Voz de la guía animada

Archivo hecho por `node tools/demo-voice.js` (no editarlo a mano: las frases están en `js/i18n.js`, claves `dm_…`).

Cada frase es un archivo MP3 con el nombre del paso, en la carpeta de su idioma:

```
bloquitos/audio/demo/fr/a1.mp3
bloquitos/audio/demo/en/a1.mp3
bloquitos/audio/demo/es/a1.mp3
```

Después de agregar o cambiar grabaciones: `node tools/demo-voice.js` (rehace `audio/demo/manifest.json`) y publicar. Una frase sin grabación se muestra como subtítulo durante el tiempo de lectura; con grabación, el paso dura lo que dura la voz. Conviene grabar sin silencio largo al principio ni al final, voz sola, MP3 mono de 64 a 96 kbit/s.

## Français — 26 de 26 grabadas

**Blocs et fils**

- `a1.mp3` ✓ — Bloquitos simule un système dessiné avec des blocs. Ce guide montre tout en trois minutes environ, avec un seul exemple.
- `a2.mp3` ✓ — Les blocs sont en bas, rangés par familles. On en choisit un, ici un échelon, et on le pose sur le schéma.
- `a3.mp3` ✓ — Dans la famille « Dynamique » se trouve l'intégrateur. On le pose à droite de l'échelon.
- `a4.mp3` ✓ — Pour relier deux blocs, on tire un fil de la sortie de l'un jusqu'à l'entrée de l'autre.
- `a5.mp3` ✓ — Il n'y a pas de bouton pour simuler : la courbe apparaît toute seule. L'intégrale d'un échelon est une rampe.

**Un exemple**

- `b1.mp3` ✓ — Dans « Exemples », il y a des modèles prêts à modifier. Ouvrons le premier : une masse retenue par un ressort et un amortisseur.
- `b2.mp3` ✓ — Il y a deux intégrateurs : le premier donne la vitesse v, le second la position x. Les gains c et k renvoient les forces de l'amortisseur et du ressort.
- `b3.mp3` ✓ — En bas, les courbes de x et de v : la masse oscille, puis s'arrête là où le ressort équilibre la force.

**L'écran**

- `s1.mp3` ✓ — Trois boutons, en haut, arrangent l'écran. Le premier met les courbes sous le schéma, ou les cache.
- `s2.mp3` ✓ — Le deuxième met les courbes sur le côté : le schéma garde toute la hauteur.
- `s3.mp3` ✓ — Le troisième montre ou cache le panneau de droite. Et cette flèche cache la barre des blocs, pour laisser plus de place.

**Paramètres**

- `p1.mp3` ✓ — Les valeurs sont dans l'onglet « Paramètres », chacune avec son nom et son unité. Ici, c est l'amortissement.
- `p2.mp3` ✓ — Passons c de 4 à 1. Avec moins d'amortissement, la masse oscille plus longtemps.
- `p3.mp3` ✓ — Ce bouton fait un balayage : la simulation est refaite pour plusieurs valeurs de c, et les courbes se superposent.

**Plan de phase**

- `f1.mp3` ✓ — Le plan de phase trace la vitesse v en fonction de la position x. La trajectoire est une spirale qui finit au point d'équilibre.
- `f2.mp3` ✓ — Avec « Animation », le point parcourt la trajectoire au rythme de la simulation.

**Rapport PDF**

- `r1.mp3` ✓ — Pour rendre un travail, le menu propose « Rapport (PDF) ».
- `r2.mp3` ✓ — On peut y mettre un titre et les noms du groupe.
- `r3.mp3` ✓ — Si d'autres schémas sont ouverts dans d'autres onglets, on peut les réunir dans le même PDF.
- `r4.mp3` ✓ — Dans « Notes », on écrit comme sur une feuille : des titres, du texte, des listes, des images.
- `r5.mp3` ✓ — Les équations se construisent avec des boutons, sans connaître LaTeX. Un encadré de couleur met un résultat en valeur.
- `r6.mp3` ✓ — Le PDF réunit le schéma, les paramètres, les courbes et les notes.

**unditas**

- `u1.mp3` ✓ — Pour analyser les courbes plus loin, « Ouvrir dans unditas » les envoie à unditas.com, dans un autre onglet, prêtes à être mesurées et comparées.
- `u2.mp3` ✓ — Dans unditas, les courbes arrivent avec leurs noms et leurs unités. On peut y poser des curseurs, comparer des signaux et faire d'autres analyses.

**Enregistrer**

- `g1.mp3` ✓ — « Enregistrer » télécharge le schéma dans un fichier. « Partager par lien » donne un lien et un code QR pour le passer à quelqu'un.
- `g2.mp3` ✓ — Tout ce que vous faites est gardé tout seul dans ce navigateur. À vous de jouer.

## English — 26 de 26 grabadas

**Blocks and wires**

- `a1.mp3` ✓ — Bloquitos simulates a system drawn with blocks. This guide shows everything in about three minutes, with a single example.
- `a2.mp3` ✓ — The blocks are at the bottom, sorted in families. You pick one, here a step, and place it on the diagram.
- `a3.mp3` ✓ — The integrator is in the “Dynamics” family. We place it to the right of the step.
- `a4.mp3` ✓ — To connect two blocks, drag a wire from the output of one to the input of the other.
- `a5.mp3` ✓ — There is no button to simulate: the curve appears by itself. The integral of a step is a ramp.

**An example**

- `b1.mp3` ✓ — In “Examples” there are models ready to be modified. Let us open the first one: a mass held by a spring and a damper.
- `b2.mp3` ✓ — There are two integrators: the first gives the velocity v, the second the position x. The gains c and k feed back the forces of the damper and of the spring.
- `b3.mp3` ✓ — At the bottom, the curves of x and v: the mass oscillates, then stops where the spring balances the force.

**The screen**

- `s1.mp3` ✓ — Three buttons at the top arrange the screen. The first one puts the curves under the diagram, or hides them.
- `s2.mp3` ✓ — The second one puts the curves on the side: the diagram keeps the whole height.
- `s3.mp3` ✓ — The third one shows or hides the panel on the right. And this arrow hides the bar of blocks, to leave more room.

**Parameters**

- `p1.mp3` ✓ — The values are in the “Parameters” tab, each with its name and its unit. Here, c is the damping.
- `p2.mp3` ✓ — Let us change c from 4 to 1. With less damping, the mass oscillates for longer.
- `p3.mp3` ✓ — This button makes a sweep: the simulation is run again for several values of c, and the curves are overlaid.

**Phase plane**

- `f1.mp3` ✓ — The phase plane draws the velocity v against the position x. The trajectory is a spiral that ends at the equilibrium point.
- `f2.mp3` ✓ — With “Animation”, the point travels along the trajectory at the pace of the simulation.

**PDF report**

- `r1.mp3` ✓ — To hand in a piece of work, the menu has “Report (PDF)”.
- `r2.mp3` ✓ — You can give it a title and the names of the group.
- `r3.mp3` ✓ — If other diagrams are open in other tabs, they can be gathered in the same PDF.
- `r4.mp3` ✓ — In “Notes” you write as on a sheet: titles, text, lists, pictures.
- `r5.mp3` ✓ — Equations are built with buttons, without knowing LaTeX. A coloured box makes a result stand out.
- `r6.mp3` ✓ — The PDF gathers the diagram, the parameters, the curves and the notes.

**unditas**

- `u1.mp3` ✓ — To analyse the curves further, “Open in unditas” sends them to unditas.com, in another tab, ready to be measured and compared.
- `u2.mp3` ✓ — In unditas the curves arrive with their names and their units. There you can place cursors, compare signals and run other analyses.

**Save**

- `g1.mp3` ✓ — “Save” downloads the diagram as a file. “Share by link” gives a link and a QR code to pass it on.
- `g2.mp3` ✓ — Everything you do is kept by itself in this browser. Now it is your turn.

## Español — 26 de 26 grabadas

**Bloques y cables**

- `a1.mp3` ✓ — Bloquitos simula un sistema dibujado con bloques. Esta guía muestra todo en unos tres minutos, con un solo ejemplo.
- `a2.mp3` ✓ — Los bloques están abajo, ordenados por familias. Se elige uno, aquí un escalón, y se lo pone en el esquema.
- `a3.mp3` ✓ — En la familia «Dinámica» está el integrador. Lo ponemos a la derecha del escalón.
- `a4.mp3` ✓ — Para conectar dos bloques, se arrastra un cable desde la salida de uno hasta la entrada del otro.
- `a5.mp3` ✓ — No hay botón para simular: la curva aparece sola. La integral de un escalón es una rampa.

**Un ejemplo**

- `b1.mp3` ✓ — En «Ejemplos» hay modelos listos para modificar. Abrimos el primero: una masa sujeta por un resorte y un amortiguador.
- `b2.mp3` ✓ — Hay dos integradores: el primero da la velocidad v, el segundo la posición x. Las ganancias c y k devuelven las fuerzas del amortiguador y del resorte.
- `b3.mp3` ✓ — Abajo, las curvas de x y de v: la masa oscila y luego se detiene donde el resorte equilibra la fuerza.

**La pantalla**

- `s1.mp3` ✓ — Tres botones, arriba, ordenan la pantalla. El primero pone las curvas debajo del esquema, o las oculta.
- `s2.mp3` ✓ — El segundo pone las curvas al costado: el esquema conserva toda la altura.
- `s3.mp3` ✓ — El tercero muestra u oculta el panel de la derecha. Y esta flecha oculta la barra de bloques, para dejar más lugar.

**Parámetros**

- `p1.mp3` ✓ — Los valores están en la pestaña «Parámetros», cada uno con su nombre y su unidad. Aquí, c es el amortiguamiento.
- `p2.mp3` ✓ — Cambiamos c de 4 a 1. Con menos amortiguamiento, la masa oscila más tiempo.
- `p3.mp3` ✓ — Este botón hace un barrido: la simulación se repite con varios valores de c, y las curvas se superponen.

**Plano de fase**

- `f1.mp3` ✓ — El plano de fase dibuja la velocidad v en función de la posición x. La trayectoria es una espiral que termina en el punto de equilibrio.
- `f2.mp3` ✓ — Con «Animación», el punto recorre la trayectoria al ritmo de la simulación.

**Informe PDF**

- `r1.mp3` ✓ — Para entregar un trabajo, en el menú está «Informe (PDF)».
- `r2.mp3` ✓ — Se le puede poner un título y los nombres del grupo.
- `r3.mp3` ✓ — Si hay otros esquemas abiertos en otras pestañas, se pueden reunir en el mismo PDF.
- `r4.mp3` ✓ — En «Notas» se escribe como en una hoja: títulos, texto, listas, imágenes.
- `r5.mp3` ✓ — Las ecuaciones se arman con botones, sin saber LaTeX. Un recuadro de color resalta un resultado.
- `r6.mp3` ✓ — El PDF reúne el esquema, los parámetros, las curvas y las notas.

**unditas**

- `u1.mp3` ✓ — Para analizar más las curvas, «Abrir en unditas» las envía a unditas.com, en otra pestaña, listas para medir y comparar.
- `u2.mp3` ✓ — En unditas, las curvas llegan con sus nombres y sus unidades. Allí se pueden poner cursores, comparar señales y hacer otros análisis.

**Guardar**

- `g1.mp3` ✓ — «Guardar» descarga el esquema en un archivo. «Compartir por enlace» da un enlace y un código QR para pasarlo a otra persona.
- `g2.mp3` ✓ — Todo lo que usted hace se guarda solo en este navegador. Ahora le toca a usted.
