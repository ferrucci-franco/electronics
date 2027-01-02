# Cahier de charges — Bloquitos, simulador de diagramas de bloques

**Versión 2.3 — 22/12/2026.** La v1 de la app está hecha y publicada: **el §16 dice qué contiene, qué
falta y en qué se apartó de este cahier**. Versión 2.2 (15/12/2026): reemplaza las versiones anteriores (la 1 preveía Modelica
como referencia y puente). La 2.1 agrega el editor de los bloques no lineales (§10.5, mockup
`docs/mockup-bloquitos-nonlineaires-v2.html`) y las respuestas de Franco sobre el frotamiento y el relé. La 2.2
agrega las dos vistas de la pestaña Paramètres, Texte y Liste, y las letras griegas (§6.1–6.3, mockup
`docs/mockup-bloquitos-parametres-texte-v4.html`) y el editor de las entradas (§8.1, mockup
`docs/mockup-bloquitos-entrees-v2.html`) y el sumador (§8.2, mockup `docs/mockup-bloquitos-sommateurs-v2.html`).
Escrito para que una sesión nueva pueda implementarlo **sin haber leído la conversación de
origen**: cada fase tiene su criterio de terminado.

- **[F]**: pedido o decisión de Franco (14 y 15/12/2026).
- **[M]**: decisión mostrada en el mockup `docs/mockup-bloquitos-v2.html` (adjunto), aprobado por Franco.
- **[D]**: propuesta con un valor por defecto, que Franco puede cambiar. Lo abierto está en §15.

## 1. Objetivo

Curso **DS 4.6 — Modélisation des systèmes physiques** (L2 SPI, UPF). Hasta 2025-2026 los estudiantes
implementaban sus modelos como **diagramas de bloques causales en OMEdit**. No usaban lo que distingue a
Modelica (modelado acausal, conectores físicos) y sí pagaban su costo: instalación, navegación en la MSL,
tipos Real/Boolean (`BooleanToReal`), diferencias entre versiones de la MSL, errores de compilación oscuros.

**Bloquitos reemplaza a OMEdit por completo [F]**: una app web, la misma en teléfono, tableta y
computadora, sin instalación, para construir un diagrama de bloques, simularlo y entender el resultado. No
hay exportación a Modelica ni comparación con OpenModelica [F]: la app debe bastar sola para el curso.

El nombre forma familia con **unditas** (unditas.com): unditas para las señales, Bloquitos para los
diagramas de bloques [F]. En francés se lee «blo-ki-tos»; «bloc» se reconoce enseguida.

Pedido de Franco **[F]**, en lo esencial:

1. Una **barra inferior con todos los bloques**, como la paleta de circuit-simulator.
2. Un **panel lateral con pestañas para los tracés**: temporal, 2D, y 2D animado (el vector de estado
   moviéndose).
3. Una interfaz **tan cuidada como unditas, en versión para teléfono**; la misma app en todas las pantallas.
4. **Barridos de parámetros configurados en un solo lugar**, sin recorrer bloque por bloque.
5. Nombre **Bloquitos**.
6. **Olvidar Modelica**: agregar a Bloquitos lo que haga falta en lugar de depender de OMEdit.
7. **Estilo de los bloques elegible**; el integrador debe poder dibujarse con **∫** (1/s supone saber de
   funciones de transferencia).
8. Parámetros **con nombre**, como en un script (§6).
9. **PID discreto**: no al inicio, pero el motor debe estar pensado para mezclar tiempo continuo y discreto.
10. Una **biblioteca de unidades por dominio** con un buscador excelente (§7).
11. Un bloque **«Équations d'état»**: estados y ecuaciones escritos a mano, y matrices como en MATLAB (§9).
12. **Sin importación de mediciones**: el TP del péndulo ya lo hace con la app del péndulo.

Fuera de alcance de la v1: Modelica [F], importación de mediciones [F], cables vectoriales, subsistemas,
bloques discretos (fase posterior, con el motor ya preparado: §11.3), barrido de dos parámetros a la vez.

## 2. Calendario del curso 2026-2027 (iCal de Franco, hora de Tahití)

| Fecha | Sesión | Lo que necesita de Bloquitos |
|---|---|---|
| lun 18/01, 13:30–16:30 | CM + TD: masse-ressort-amortisseur, équations d'état | (ver §15, punto 1) |
| jue 28/01, 09:00–12:00 | CM + TD: masse-ressort, **diagramme de blocs** | fases 0–2 |
| lun 01/02, 13:30–16:30 | TD: barre chauffée par une résistance, refroidie par un ventilateur | fase 3 |
| lun 08/02, 13:30–16:30 | TP1: pendule au banc (équations, modèle, mesures) | fase 3 (Fonction sin) |
| lun 15/02 | CC1 | — |
| mar 23/02, 09:00–12:00 | TP2: 2 masses 3 ressorts, système thermique ouvert (vanne en √P) | fase 4 |
| mar 02/03, 13:30–16:30 | TP3: projets, préparation de l'oral | fase 5 |
| vie 12/03 | CC2 oral + rapport | — |

## 3. Decisiones de fondo

| Tema | Decisión |
|---|---|
| Dónde vive | **[D]** Carpeta `bloquitos/` del repo `ferrucci-franco/electronics`, publicada en `https://ferrucci-lab.com/bloquitos/`. |
| Tecnología | **[D]** Como circuit-simulator: HTML/CSS/JS sin compilación, abre en `file://`, scripts con un espacio global, funciona sin conexión (`sw.js`). Motor propio en JavaScript, sin Pyodide. |
| Idiomas | Francés (idioma principal para los estudiantes de la UPF), inglés y español. |
| Estilo visual | **[M]** El de unditas (tema claro, azul `#2196F3`, oscuro opcional); mecánica responsive de circuit-simulator. |
| Señales | **[M]** Sin bloques Scope: se guardan todas las señales; tocar un cable → «Tracer dans…». **[D]** Cables escalares en la v1. **[D]** Sin tipo booleano: comparaciones y lógica dan 0 o 1 reales (nada de `BooleanToReal`). |
| Expresiones | **[D]** Una sola sintaxis, tipo MATLAB, en toda la app (parámetros, bloque Fonction, Équations d'état): `+ - * / ^`, `sin cos tan exp log sqrt abs sign min max`, `pi`, `[a, b; c, d]`, `'` (traspuesta). Base: el motor de fórmulas de unditas (`expr/`), ampliado a matrices. |
| Unidades | **[F]** Biblioteca por dominio con buscador (§7). **[D]** Propagación y verificación de homogeneidad, como aviso (no bloquea la simulación). |
| Gráficos | **[D]** Plotly 2.x con la skill `plot-interactions` para ejes, gestos y botones de ajuste; lo que se anima en cada cuadro (cursor, punto del estado, flechas) en un canvas superpuesto con la escala de Plotly. |
| Validación | **[D]** Soluciones analíticas y una solución de referencia de alta precisión calculada en los tests (§13). Sin OpenModelica [F]. |

## 4. Qué se reutiliza

### 4.1 De circuit-simulator (`electronics/circuit-simulator/js/`)

Tal cual o casi: `units.js` (prefijos SI), `keypad.js` (teclado numérico del teléfono), `share.js` (enlace
+ QR + lector), `fullscreen.js`, `update.js`, `demo.js` (guía animada), `quiz.js` (motor), `eigenvalues(A)` de
`transient.js` y la idea de `modes()` (matriz A por perturbación), `tests/layout.check.js` con su paso en
`.github/workflows/deploy-pages.yml`.

Esqueleto a adaptar: `editor.js` (depende del catálogo solo por `terminals`, `hit`, `bounds`, `toLocal`,
`ROT`), `render.js`, `ui.js`, `app.js`, `tidy.js` (Ordonner), `sim.js` (interacción con el tiempo), `i18n.js`,
`examples.js`. La **hoja digital** (`digital.js`, `logic.js`) es el antecedente más cercano: dibujo →
bloques con pines orientados → evaluación en orden.

No sirve: `solver.js`, `netlist.js`, la integración de `transient.js`, los componentes de circuito.

### 4.2 De unditas (`timeseries-explorer/src/`, módulos ES a convertir al formato sin compilación)

- `expr/parse.js`, `expr/compile.js`, `expr/noise.js`: base del motor de expresiones (§3).
- `generator/signals.js` (+ `axis.js`, `rhythm.js`, `numbers.js`): catálogo de señales para las fuentes.
- `ui/guide-om-result.js`: escribe un `.mat` v4 que unditas y `read_mat.py` leen (exportación hacia unditas,
  §12; no tiene relación con Modelica en Bloquitos).
- `ui/mini-plot.js`: gráfico chico en canvas; `docs/phone-web-specification.md`: modelo de especificación.
- `plots/methods/state-methods.js`: referencia de diseño para el estado animado (flechas x y dx/dt).

No se toma `plot-manager.js` (acoplado a unditas). El `CLAUDE.md` de unditas pide no alinear su código con
la skill `plot-interactions`: aquí sí se usa la skill.

## 5. Interfaz (referencia: mockup v2)

### 5.1 Disposición por pantalla **[M]**

- **Computadora** (≥ 900 px): encabezado; diagrama a la izquierda; panel acoplado a la derecha (ancho
  ajustable); paleta abajo a todo lo ancho; nombres bajo los íconos desde 1100 px.
- **Teléfono vertical**: encabezado de una fila; diagrama; paleta abajo; panel como **hoja** que sube desde
  abajo y se aparta al elegir un bloque.
- **Teléfono horizontal**: paleta en columna a la izquierda, diagrama al centro, panel a la derecha,
  encabezado en una columna angosta a la derecha.

### 5.2 Paleta **[F][M]**

Selector de familia (Sources · Opérations · Continu · Non linéaire · Discret) y los bloques en una tira que se
desplaza; herramientas Sélection / Fil / Effacer.

> Las cuatro familias de la paleta son **un rectángulo cortado en cuatro, pegado a los bordes**, en todos los
> tamaños de pantalla (pedido de Franco: primero en escritorio, el 24/12 también en el teléfono).

### 5.3 Estilo de los bloques **[F]**

Ajuste en ⚙ (por usuario, guardado). Cambia solo el dibujo, nunca el modelo.

| Estilo | Integrador | Ganancia | Otros | Para |
|---|---|---|---|---|
| **Temporel** (por defecto) | rectángulo con **∫** | rectángulo con su expresión (`k`, `1/m`) | Σ en círculo, `d/dt`, `f(u)`, gráfico de la característica en los no lineales | DS 4.6 (L2: conocen la integral, no Laplace) |
| **DIN** | rectángulo con la **rampa** (su respuesta al escalón) | rectángulo con el escalón y K | cada bloque lineal con su respuesta al escalón | tradición alemana (DIN 19226, retirada en 2009, hoy DIN IEC 60050-351) |
| **Laplace** | **1/s** | triángulo | funciones de transferencia | cursos de control en L3 |

### 5.4 Edición del diagrama

- **[D]** Conectar en el teléfono: tocar un puerto de salida y luego uno de entrada; los puertos atraen el
  dedo en ~24 px. Con mouse: arrastrar desde un puerto.
- **[D]** Cables en ángulo recto trazados solos; botón Ordonner.
- **[D]** **Mover un cable a mano**: se arrastra un tramo (no el último, que entra al puerto); un tramo
  horizontal sube o baja, uno vertical va a los lados. Si el tramo toca un extremo fijo se agrega un codo (con
  un tramito en el sentido de salida del bloque), así los ángulos siguen rectos. Se pega a la grilla y se alinea
  con una guía punteada (fuente, puerto, otros tramos); los codos que sobran desaparecen. Un punto de derivación
  se desliza sobre su cable cuando se arrastra el tramo que sale de él. En el teléfono, pulsación larga y luego
  arrastrar (arrastrar de entrada mueve la vista, como en circuit-simulator). Barra del cable: «tracé à la main»
  o «automatique», ↺ Tracé automatique; Ordonner vuelve todos al trazado automático. Si se mueve un bloque o un
  puerto, el cable se adapta conservando lo hecho a mano. Mockup `docs/mockup-bloquitos-sommateurs-v2.html`.
- **Tamaño de los bloques [F]**: fijo por defecto, sobre la grilla. Ancho estándar (≈ 64 × 48 px) para todos;
  si la expresión no entra, el bloque se alarga solo de a una celda, hasta dos celdas más; más larga → «…», con
  la expresión completa al tocar el bloque y en la pestaña Bloc (§6). El alto crece con el número de puertos,
  una celda por puerto, para que los puertos caigan sobre la grilla (Somme rectangular, Équations d'état,
  Fonction con varias entradas); los bloques de una entrada y una salida tienen todos el mismo alto, con el
  puerto al centro, así la cadena principal sale alineada. La tipografía no se achica para entrar. Sin
  redimensionar a mano en la v1 (después, si hace falta: una poignée que avanza de a una celda). Los íconos (∫,
  escalón, característica, respuesta al escalón DIN) se escalan dentro de ese tamaño; si el estilo DIN queda
  apretado, su ancho estándar es una celda más.
- **[M]** Barra contextual arriba del diagrama: cable → «Tracer dans 1 · Temporel | 2 · Phase | ＋ Nouveau ·
  Renommer»; bloque → «Tourner · Dupliquer · Supprimer · Propriétés».
- **[M]** Chip «Valeurs»: valor de cada señal sobre su cable, en vivo.
- **[M]** Bloque barrido: borde punteado y rango en su rótulo.
- **[D]** Rotación por cuartos de vuelta y espejo.
- **[D]** **Historial único** para el diagrama, los parámetros (Texte y Liste) y el barrido: ↶ ↷ en el
  encabezado, también en el teléfono; Ctrl+Z, Ctrl+Shift+Z o Ctrl+Y, también dentro del editor de texto. Un
  paso por gesto: lo escrito se agrupa por línea hasta una pausa de 1,5 s; un deslizador, un arrastre o un
  Alt+arrastrar es un paso; una autocompletación, una corrección o un pegado, un paso cada uno. ↶ dice qué va
  a deshacer («Annuler : curseur de m») y un aviso lo confirma. La manera de mirar (zoom, pestaña, curva en
  evidencia) no se deshace. Base: el historial de circuit-simulator (`app.js`: instantáneas JSON, 200 pasos).
  Mockup `docs/mockup-bloquitos-parametres-texte-v4.html`.
- **[D]** **Portapapeles**: Ctrl+C, Ctrl+X, Ctrl+V y Dupliquer para bloques y cables, como circuit-simulator
  (`app.copySel`, `app.paste`), pero por el portapapeles del sistema, para pasar de una pestaña o de un archivo
  a otro. Los bloques copiados llevan las líneas de parámetros que usan: al pegar, las que faltan se agregan al
  texto; un nombre que ya existe con otro valor conserva el del destino, con un aviso. En el editor de texto,
  el copiar y pegar del sistema.

### 5.5 Panel: Bloc · Paramètres · Tracés · Simulation **[M]**

- **Bloc**: el bloque seleccionado (ícono, familia, nombre, expresiones de sus parámetros con su valor
  calculado, entradas y salidas con unidad). Los no lineales tienen el editor del §10.5; Équations d'état,
  el del §9.
- **Paramètres [F]**: la lista de **parámetros con nombre** (§6), con ⇄ para elegir el parámetro barrido y su
  configuración en la misma fila (Plage: de, à, nombre, échelle log; o Liste), y el resumen del barrido.
  Dos vistas del mismo contenido, **Liste** y **Texte** (§6.1).
- **Tracés**: reproductor (§5.6), pestañas de tracés (1 · Temporel, 2 · Phase, 3 · Balayage si hay barrido,
  ＋), «Empiler» en computadora.
- **Simulation**: durée, méthode (Auto, RK4, Euler), pas h si es fijo, «Avancé» (tolerancias), tarjeta
  **Dynamique** (estados, matriz A linealizada, valores propios, f y τ, ω₀ y ξ si hay un par complejo,
  equilibrio, bloques no lineales en tope en ese punto), exportes (§12).

### 5.6 Reproductor común **[M]**

⟲, ▶/❚❚, tiempo, `t = 2,35 s`, velocidad (× ¼ … × 4). Mueve a la vez el cursor de los temporales, el punto
del plano de fases, el punto de funcionamiento de los bloques no lineales y los valores sobre los cables.
Con barrido, una segunda fila: insignia del parámetro (abre Paramètres), deslizador de la curva resaltada,
su valor, «Atténuer». Los valores del diagrama siguen a la curva resaltada.

### 5.7 Tracés **[F][M]**

- **Temporel**: señales elegidas; **un gráfico por unidad** con eje de tiempo compartido; cursor con un punto
  en cada curva; las señales discretas se dibujan en escalera.
- **Phase**: dos señales cualesquiera (por defecto los dos primeros estados). Con **exactamente dos estados
  y entradas constantes**: campo de vectores y **toque = nueva trayectoria** (hasta 6, botón Effacer). Con más
  estados: proyección, sin campo, y una etiqueta lo dice. Estado animado con flechas **x→** y **dx/dt**.
  Equilibrio marcado. **[D]** Las **superficies de conmutación** de los bloques no lineales se dibujan en el
  plano cuando dependen de las dos señales del plano (§10.4).
- **Balayage**: magnitud de una señal en función del parámetro barrido (Dépassement [%], Temps de réponse à
  5 % [s], Pseudo-période [s], Valeur finale); un punto por corrida, toque = resaltar; «non atteint» con ✕.
  Curva **«Théorie (2ᵉ ordre)»** cuando el sistema linealizado tiene dos estados con un par complejo: ξ y ω₀
  salen de los valores propios; D = 100·exp(−πξ/√(1−ξ²)), Tp = 2π/(ω₀√(1−ξ²)), tr5 % ≈ 3/(ξω₀) (solo ξ < 0,7,
  «approx.»).
- **Barrido en todos los tracés**: degradé de color y barra de color como leyenda.

#### Cursores de medida A y B (23/12/2026, pedido de Franco: «lo mismo que unditas, sin la recta entre los dos puntos; tiene que andar en móvil») — `js/cursors.js`

- Botón **A|B Curseurs** en la barra de los tracés (vista Temps; la marca «A|B» es la de unditas, el primer icono dibujado no gustó). Dos cursores, A y B: cada uno es una línea
  vertical en un instante, atada a una curva (selector), con un punto donde corta esa curva. Las líneas cruzan
  todos los gráficos de tiempo (comparten el eje t); el punto se dibuja solo en el gráfico de su curva. B va en
  punteado cuando está sobre la misma curva que A. **No hay recta entre los dos puntos.**
- Lectura: t y valor en A y en B, Δt, Δy, pendiente Δy/Δt y 1/Δt (Hz); botón para copiar. Va **al costado de
  los gráficos** cuando hay 760 px o más, **encima** en los demás casos (teléfono, tracés al costado). No es
  una caja flotante como en unditas: no tapa las curvas ni hay que moverla.
- Ratón: se arrastra la línea (a 5 px) o su pestaña; Ctrl + arrastrar mueve los dos. Fuera de las líneas el
  gráfico conserva su zoom y su desplazamiento.
- Dedo (reglas de `utils/cursor-handles.js` de unditas): pestaña A / B al pie de cada línea, del tamaño de un
  dedo; un cursor fuera de la vista deja su pestaña en el borde por donde salió (‹A, B›) y al agarrarla
  vuelve; la pestaña no tapa el punto de su curva; dos pestañas muy juntas se apilan. Pestaña mantenida un
  instante (450 ms) y luego arrastrada: los dos juntos.
- Flechas ‹ › por cursor: van al punto, máximo, mínimo o cero siguiente o anterior de su curva (se elige una
  vez para las cuatro flechas) y repiten mientras se mantienen. Dos máximos seguidos dan el pseudo-período en
  Δt y su frecuencia en 1/Δt.
- El estado (encendido, instantes, curvas) vive en la sesión; no se guarda en el archivo.
- Tests: `tests/cursors.test.js` (19: valor interpolado, saltos, pestañas) y 27 verificaciones en
  `tests/ui.check.js` con ratón y con dedo simulado.

### 5.8 Deslizadores de resorte **[F]**

**[F]** (22/12, tras la prueba) Los deslizadores de un valor (vista Liste de Paramètres, Réglages de un
bloque) son los **de resorte de circuit-simulator**, que Franco llama «magnéticos»; reemplazan a los de
graduaciones imantadas que se habían especificado aquí.

- Una franja con el cursor **en el centro**. Se aprieta en cualquier punto y se arrastra: el valor sigue el
  desplazamiento; **al soltar, el cursor vuelve al centro** y la escala se toma de nuevo alrededor del valor
  nuevo, de modo que arrastres repetidos llegan a cualquier valor.
- Valor positivo: escala logarítmica, de ÷10 (izquierda) a ×10 (derecha); el tope izquierdo es **0**. Valor
  negativo: lineal, v ± |v|. Valor 0: lineal, ±1. Ángulos en grados: lineal, ±90°, en grados enteros.
- El valor se redondea a 3 cifras significativas. Un arrastre es un paso de la historia (Ctrl+Z).
- Teclado: ← y → dan un paso (×10^±0,1). En un teléfono, un gesto vertical sobre la franja desplaza la lista.
- El deslizador de la curva resaltada de un barrido sigue siendo uno clásico, con una marca por corrida.

## 6. Parámetros con nombre (la pestaña Paramètres como «script») **[F]**

- Cada parámetro: **nombre** (`m`, `c`, `k`, `L`, `g`, `A`…), **valor o expresión** (`20`, `2*pi*f`,
  `[0, 1; -k/m, -c/m]`), **unidad** (§7), descripción opcional. Se definen una sola vez para todo el diagrama.
- Los bloques usan **expresiones** de esos nombres: ganancia `1/m`, `c`, `k/m`; condición inicial `x0`;
  amplitud `F`. Un número suelto también vale.
- **Visualización en el bloque**: la expresión si es corta (≤ ~6 caracteres con el ancho estándar: `k`, `1/m`, `c/m`; hasta ~11 con el
  ensanche automático de §5.4); si no, `…`
  (como el `-K-` de Simulink), con la expresión completa en la pestaña Bloc. El valor calculado en gris
  debajo del bloque (`= 20 N/m`), con el chip «Valeurs».
- Errores claros: nombre inexistente (bloque en rojo y el nombre subrayado), definición circular entre
  parámetros, tamaño de matriz incompatible.
- **El barrido se aplica a un parámetro con nombre**: barrer `m` cambia todos los bloques que lo usan. Solo
  parámetros escalares.
- Nombres reservados: `t`, `pi`, `e` y las funciones de §3.

### 6.1 Dos vistas: Texte y Liste **[F]**

Referencia: `docs/mockup-bloquitos-parametres-texte-v4.html`.

- Selector **Liste | Texte** en la pestaña Paramètres; las dos vistas muestran el mismo contenido.
- **El texto es la referencia**: es lo único que se guarda (§12). La Liste se calcula a partir del texto;
  mover un deslizador o escribir un valor en la Liste reescribe el número en su línea, sin tocar la
  alineación ni el comentario.
- Correspondencia: una línea `% …` sola → título de sección en la Liste; el comentario al final de una línea
  → descripción del parámetro; una línea con un número → fila con deslizador, campo, unidad y ⇄; una línea
  calculada → fila gris con la expresión y su valor; una matriz → su tamaño (y valores propios si es 2×2).
- **«Copier»** copia el texto: para pegarlo en un compte rendu, o para dar los parámetros de un TD en el
  énoncé y que los estudiantes los peguen tal cual.
- **[D]** El lenguaje se limita a una hoja de parámetros: asignaciones, comentarios, expresiones y matrices.
  Sin `if`, `for` ni funciones propias.
- El mismo editor sirve para el bloque Équations d'état (§9): misma sintaxis, mismos mensajes.

### 6.2 Sintaxis del texto **[D]**

```
% Données de l'énoncé
m  = 2    [kg]     % masse
k  = 40   [N/m]    % raideur
ω0 = sqrt(k/m) [rad/s]
ξ  = c/(2*sqrt(k*m))
A  = [0, 1; -k/m, -c/m]
```

- `nom = valeur [unité]  % commentaire`. La unidad va entre corchetes: sin ellos, en `x0 = 0.1 m` la «m» se
  confunde con el parámetro `m`. Un `[…]` después de un valor completo es una unidad; al comienzo de la
  expresión, una matriz. Dentro de corchetes, `%` es una unidad, no un comentario.
- En una línea con un número, o con una expresión sin nombres (`2*pi*50 [rad/s]`), la unidad da la
  magnitud. En una línea calculada, la unidad se verifica (✓) y sirve para mostrar el resultado; si no
  coincide, aviso con corrección, sin bloquear (§7.4).
- Punto decimal (`2.5`). Matrices: coma entre elementos (así están los ejemplos y la ayuda, pedido de Franco
  del 31/12) y `;` entre filas. El espacio solo también separa, como en MATLAB: `[a -b]` son dos elementos,
  `[a - b]` uno solo. En una fila que tiene una coma, los espacios de una expresión no separan: `[a -b, c]`
  son dos elementos (en MATLAB, tres). Igual en los coeficientes de la función de transferencia y en la tabla.
- Orden libre de las líneas, como en una hoja de cálculo; un ciclo es un error que nombra la cadena
  (`k → ω0 → k`). `t` no se puede usar en un parámetro.
- **Letras griegas [F]** como nombres de verdad: `ξ = c/(2*sqrt(k*m))`. `π` es la constante (igual que
  `pi`). La `µ` del teclado francés (signo micro) vale `μ` fuera de las unidades. Fuera del texto, la cifra
  final de un nombre va en subíndice (`ω0` → ω₀ en la Liste, el diagrama y los tracés); en el texto queda
  como se escribió.

### 6.3 Margen, errores y ayudas a la escritura **[D]**

- **Margen derecho**, por línea: para un número, a quién alimenta (bloques en azul, parámetros en violeta) y
  ⇄; para una línea calculada, `= valor unidad` con la unidad deducida (`xf = F/k` → m); para una matriz, su
  tamaño y los valores propios si es 2×2. Con barrido, el rango de cada línea que depende del parámetro
  barrido.
- **Línea del cursor**: el recuadro bajo el editor dice qué es, a quién alimenta y de qué depende; el
  diagrama resalta los bloques que la usan y el editor marca las líneas que dependen de ella.
- **Errores por línea**, en francés, con corrección en un clic cuando la hay: virgule décimale (`2,5` →
  «Écrire 2.5»), crochet oublié, unité sans crochets, nom inconnu («Vouliez-vous dire m ?»), matrice mal
  formée, définition circulaire, nom défini deux fois, bloc qui utilise un nom absent (bandeau «Ajouter F = 1»).
- Una línea que depende de un error se muestra en gris («attend m»), sin repetir el error.
- Un error **detiene la simulación solo si toca un bloque**; mientras tanto el tracé muestra la última versión
  válida, atenuada, con un aviso. Un error en una grandeur déduite que ningún bloque usa no la detiene.
- **Mientras se escribe**, la línea en curso no se marca en rojo: se verifica tras una pausa de 1 s o al
  cambiar de línea.
- **Autocompletado**: unidades del catálogo (§7.3) al escribir `[` (por símbolo, nombre o grandeur, con la
  dimensión: `N·s/m = kg/s`); nombres de parámetros y funciones al escribir una letra.
- **Escribir una letra griega [F]**, de dos maneras:
  - botón **αβ**: una tira con 23 letras y su nombre debajo (α alpha … Ω Omega; sin ο, ι ni υ, que se
    confunden con letras latinas). En el teléfono, la tecla αβ cambia la fila de símbolos por las letras;
  - por el nombre: desde dos letras, el menú propone la letra (`ome` → ω, `xi` o `ksi` → ξ) y los
    parámetros cuyo nombre la usa (`om` → `ω0`).
  El recuadro de la línea dice el nombre de la letra: «ξ (xi)».
- **[D]** Aviso si dos nombres se parecen en pantalla (κ y k, ν y v, ρ y p, χ y x); no bloquea.
- **Alt + arrastrar** sobre un número (computadora) lo hace variar; diagrama y tracés siguen.
- **Teléfono**: fila de teclas `= [ ] ( ) ; * / ^ . % -` sobre el teclado y sugerencias en chips; con el
  teclado abierto se ven de 10 a 12 líneas.
- El barrido se configura fuera del texto (⇄ en el margen o en la Liste; tarjeta bajo el editor).
- **[D]** Con barrido activo, el deslizador de la fila barrida (Liste) o el de la tarjeta (Texte, y en el
  teléfono) recorre los valores del barrido, con una marca por valor, y elige la **curva en evidencia**: las
  demás se atenúan y el diagrama muestra sus valores, con el rango entre paréntesis. Es el mismo deslizador
  que la segunda fila del reproductor (§5.6), sincronizado. Por defecto, el valor más cercano al nominal.

## 7. Unidades **[F]**

### 7.1 Catálogo

**[D]** Catálogo propio de unas 200 unidades. Cada una: símbolo, nombres FR/EN/ES, magnitud(es) en los tres
idiomas, **dimensión en SI de base** (exponentes de m, kg, s, A, K, mol, cd), factor, desfase (°C), dominios,
alias. Dominios: mécanique (translation), rotation, thermique, électrique, électronique, fluides, temps et
fréquence, sans dimension (rad, %, tr/min).

### 7.2 Unidades compuestas y prefijos

Analizador para `N·s/m`, `N.s/m`, `W/(m²·K)`, `W/(m2.K)`, `J/(kg·K)`, `m3/h`, `l/min`, `kWh`, `µF`, `uF`,
`mbar`; prefijos de `units.js`. Toda unidad válida tiene una dimensión; una inválida se señala sin bloquear.

### 7.3 Buscador

- Un solo campo, resultados al tipear, sin demora perceptible en un teléfono.
- Busca por símbolo, nombre en los tres idiomas, magnitud y alias («ohm» → Ω, «micro» → µ, «pression» → Pa,
  bar, mmHg; «conductivité» → W/(m·K), S/m). Tolera acentos y mayúsculas, y errores de una letra.
- La `u` del teclado vale `µ` (1/1/2027): «uF» propone µF.
- `bool` (1/1/2027, pedido por Franco): señal lógica, 0 o 1. Sin dimensión y sin prefijos; se escribe en el bloque, no
  se deduce. En las gráficas no se convierte a rad ni a %. Se encuentra también por «logic», «logique», «lógica».
- Orden: símbolo exacto > prefijo del símbolo > nombre > magnitud > aproximado; recientes primero.
- Botones de dominio para filtrar. Cada resultado: `Pa — pascal — pression — kg·m⁻¹·s⁻²`.
- Una unidad compuesta escrita a mano se valida en vivo: «N·s/m ✓ = kg/s».
- Disponible en todo campo de unidad (parámetros, cables, estados); en el teléfono, hoja a toda la altura.

### 7.4 Propagación y homogeneidad **[D]**

Las unidades se propagan por el diagrama cuando se pueden deducir: ganancia `k [N/m]` × `x [m]` → `N`;
integrador `[m/s]` → `[m]`; Somme exige entradas de la misma dimensión. Una inconsistencia da un **aviso**
(«somme non homogène : N + m»), con el cable marcado, sin impedir la simulación. Una unidad escrita a mano en
un cable tiene prioridad y se verifica contra la deducida.

## 8. Bloques de la v1

| Familia | Bloque | Parámetros | Para |
|---|---|---|---|
| Sources | Échelon, Constante, Rampe, Sinus, Créneau, **Trapèze [F]**; **[D]** Impulsion, f(t) | valores, instantes, período; **«Un seul cycle» [F]** en Sinus, Créneau y Trapèze, desmarcado por defecto (§8.1) | todos |
| Opérations | Somme (signos), Gain, Produit, Division | expresiones | todos |
| Opérations | Fonction f(u, t) | expresión (varias entradas: `u1`, `u2`…) | sin θ, √P, P = U²/R |
| Opérations | **Si / Sinon [F]** | 1 a 3 condiciones con su valor, «Sinon», cálculos intermedios (§8 quinquies) | desborde de un tanque, f(Re) laminar/turbulento, topes |
| Opérations | Comparateur, Commutateur | umbral; condición | lógica 0/1 |
| Continu | Intégrateur | condición inicial; **[D]** opciones: límites (§10.3), reinicio (§10.3) | todos |
| Continu | **Équations d'état** | §9 | todos los modelos del curso |
| Non linéaire | Saturation, Zone morte, Signe, Valeur absolue, Min/Max | límites, ancho; **simétrico por defecto [F]** | |
| Non linéaire | Relais à hystérésis **[F]** | seuil haut, seuil bas, sortie haute, sortie basse; sortie au départ | bouilloire (thermostat armado con los niveles), comparador con histéresis |
| Non linéaire | Table 1D | puntos (u, y), interpolación, extrapolación | saturation magnétique |
| Non linéaire | Frottement **[F]** | Coulomb F_c, statique F_s, visqueux c; **dos entradas** v y F_m (§10.3) | rail incliné |

Después de la v1: Chirp, Bruit, Dérivée, Fonction de transfert, Retard pur, Limiteur de pente, Jeu
mécanique; familia **Discret** (Bloqueur d'ordre 0, Retard z⁻¹, PID discret, Quantificateur,
Échantillonneur), con el motor ya preparado (§11.3).

Ejemplos incluidos, por tema: masse-ressort-amortisseur (en bloques y en Équations d'état); deux masses,
trois ressorts; pendule simple; barre chauffée / refroidie; système thermique ouvert (vanne en √P);
bouilloire avec thermostat; RLC série à saturation magnétique; masse sur rail incliné avec frottement.

### 8.1 Editor de una entrada (pestaña Bloc) **[F][D]**

> **Orden actual de todos los editores (23/12/2026, pedido de Franco: «no se entiende qué hay que hacer, no hay
> ayuda sobre el tipo de entradas, el plot viene antes que la función, no hay ayuda popup»).** Título → una
> sola línea de errores de conexión («Las entradas «1», «c» y «0» no están conectadas») → qué es el bloque →
> nombre y unidad de su señal → lo que se ajusta. Regla para la curva: **lo que se escribe** (la fórmula de
> una fuente, la expresión de un bloque Fonction, los puntos de una Tabla) va **antes** de su curva; **lo que
> se ajusta con deslizadores** (las otras fuentes, saturación, zona muerta, relé, rozamiento) tiene la curva
> **justo encima** de los deslizadores, para verla mientras se mueven. Cada curva lleva un título («Le signal
> obtenu», «La caractéristique obtenue»).
> Entrada: título «Type de signal» con un «?» que abre la ventana **Les signaux d'entrée** (las ocho formas,
> con su dibujo, qué es cada una y qué se ajusta). Fórmula: campo `u(t) =`, una línea de ayuda con ejemplos y
> el botón «ƒ Fonctions et opérateurs…» (misma ventana que el bloque Fonction, con `t` como única variable y
> ejemplos en `t`); la curva se calcula con la fórmula misma (antes dependía de la última simulación y
> desaparecía si otro bloque tenía un error). Se quitó la línea «Le solveur s'arrête à t = …».
> En la ventana de funciones, los ejemplos van justo después de las variables; un ejemplo **reemplaza** el
> campo, una función se escribe en el cursor (o al final si nunca se puso el cursor en el campo).
> Bajo los valores de cualquier bloque: «Chaque valeur peut être un nombre, un paramètre (m) ou une
> expression (2*pi*f)», con un enlace a la misma ventana en modo solo lectura.
> Mini gráficas: los nombres de los ejes van fuera del área de trazado (el nombre de la señal tapaba la curva).

Referencia: `docs/mockup-bloquitos-entrees-v2.html`. Mismo orden en computadora y en teléfono:

1. **Nombre y unidad a la vista [F]**, bajo el título: «Nom du signal [u]» y «Unité [N]» con la búsqueda de
   unidades (§7.3). La unidad se deduce de los parámetros que usa la entrada («✓ déduite de F»); una unidad
   de otra magnitud da un aviso. El nombre va al cable, a la frase, a las leyendas y a los ejes; un nombre ya
   usado por otra señal es un error.
2. **Tipo**: pastillas con ícono (Échelon, Constante, Rampe, Sinus, Créneau, Trapèze, Impulsion, f(t); la constante va justo después del escalón, pedido de Franco del 23/12).
   Cambiar de tipo cambia el bloque en su lugar (mismo cable, mismo nombre) y conserva la amplitud si es un
   parámetro con nombre.
3. **Frase en francés** con los valores actuales: «u vaut 0 N jusqu’à t = 1 s, puis F = 10 N.»
4. **Vista previa** de u(t) sobre la duración de la simulación, con **poignées** (instante, valor, período,
   duración); la escala no cambia mientras se arrastra.
5. **Instants exacts ◆**: los instantes en que la entrada salta o cambia de pendiente, marcados en la vista
   previa y listados («le calcul s’arrête exactement à ces instants», §11.2).
6. **Réglages**: deslizador de resorte (§5.8) + campo + unidad. Un campo acepta un número, un parámetro con
   nombre (violeta; el deslizador modifica el parámetro global y lo dice) o una expresión (`m*9.81`).
7. **Formule équivalente**: cada tipo es un formulario que escribe una fórmula de t, como las tarjetas de
   «Créer des données» de unditas (`generator/signals.js`). Siempre visible; «Modifier comme formule» pasa
   el bloque a f(t) con esa fórmula.
8. **f(t)**: el lenguaje de los parámetros más `t`, `step(x)`, `ramp(x)`, `mod`, `min`, `max` y las
   comparaciones (0 o 1); botones para insertar y ejemplos. Los instantes exactos salen de la fórmula (cruces
   por cero de los argumentos de `step`, `ramp`, `min`, `max` y de las comparaciones).
9. **[D]** La respuesta del tracé se recalcula en vivo y la entrada se dibuja con ella, en punteado, con su
   eje a la derecha.

Tipos:

- **Trapèze [F]**: valeur basse, valeur haute, départ, montée, palier haut, descente, période (como la fuente
  PULSE de SPICE; el Créneau es el caso sin montée ni descente). Montée y descente > 0; período ≥ montée +
  palier + descente, con mensaje claro.
- **«Un seul cycle» [F]** en Sinus, Créneau y Trapèze, desmarcado por defecto: un solo ciclo y después la
  valeur basse (el décalage en el Sinus). En el Trapèze la période queda sin efecto y se dice.
- **[D]** **Impulsion**: hauteur, début, durée; botón «Aire = 1» (un Dirac no se simula; un impulso corto de
  área 1 se le acerca).
- **[D]** Sinus: fréquence en Hz por defecto, con el botón Période (como unditas).

### 8.2 Sumador y conexiones **[F][D]**

Referencia: `docs/mockup-bloquitos-sommateurs-v2.html`.

- **Conectar**: se toca una salida libre y luego el sumador; **todo el círculo** es zona de toque. La entrada se
  crea sola, del lado por donde llega el cable (arriba, abajo o a la izquierda). Borrar el cable (o ✕ en la
  lista) quita la entrada: no quedan puertos sueltos.
- **«−» automático [F]** cuando el cable cierra un lazo (la señal viene de después del sumador); un aviso lo
  dice. Las demás entradas nacen con «+».
- **Cambiar el signo**: tocar el signo junto a la flecha, o el botón ± de la lista en la pestaña Bloc. Campo
  «Signes» (`+ - +`) para quien prefiere escribir.
- **Entrar a 45° [D]**: ocho posiciones cada 45° (la de la derecha es la salida). El puerto se arrastra
  alrededor del círculo y se pega a las posiciones libres; también con una pequeña brújula por entrada. Los
  cables siguen en ángulo recto (§5.4); solo el último tramo es diagonal. Signo a la izquierda del sentido de
  llegada. Siete entradas como máximo en el círculo; con más, el panel propone el rectángulo.
- **Forma por sumador [D]**: Cercle | Rectangle. En el rectángulo las entradas se apilan a la izquierda,
  ordenadas por la altura de su cable, con el signo adentro.
- **Dibujo según el estilo general (§5.3)**: Temporel con **Σ dentro del círculo [F]**; Laplace con el círculo
  vacío y los signos afuera; DIN con una X y el sector de la entrada negativa relleno (tocar el sector invierte
  el signo).
- **Nombre y ecuación [D]**: con una entrada + y una −, el bloque se llama «Comparateur» («e = r − ym : l’écart
  entre la consigne et la mesure»); si no, «Somme», con su ecuación (`e = r − ym + d`).

## 8 bis. Bloques agregados el 24/12/2026 **[F]**

Pedido de Franco: «faltan bloques: a) función de transferencia o ec. dif. de orden N; b) sistemas discretos;
c) ruido; d) derivador». Familias de la paleta: Sources, Opérations, Dynamique, **Discret**, Non linéaire
(cinco botones: dos columnas, el quinto a todo lo ancho; desde el 26/12/2026 son seis, con **Autres** (el bloque Texto, § 8 ter),
en tres filas de dos).

> **Fórmulas con LaTeX (24/12/2026, pedido de Franco: «inaceptable, tienes que usar algún paquete LaTeX»).**
> La primera tarjeta de la función de transferencia dibujaba la fracción con HTML a mano; en el iPhone la barra
> quedaba del ancho del numerador y el denominador se partía. Ahora toda fórmula mostrada en los editores se
> compone con **KaTeX** (`js/vendor/katex`, la misma copia 0.16.45 que usan las otras apps del sitio en
> `pendulum/lib/katex`; solo las fuentes woff2; en el service worker para uso sin conexión): `panel.tex` /
> `panel.math`, con el LaTeX generado por `BL.tfTeX`, `exprTeX`, `nameTeX` (`blocks.js`). La ecuación
> diferencial se escribe con d/dt en fracciones (m d²x/dt² + c dx/dt + k x = F). También pasan por KaTeX la
> línea del derivador, de los retardos, del bloqueador y la de las matrices A, B, C, D. Una fórmula más ancha
> que el panel se desplaza dentro de su línea. **Sobre el esquema el texto de los bloques sigue en la sans de
> la app** (pedido anterior: una sola familia tipográfica en el lienzo). Verificado en WebKit con perfil de
> iPhone (barra tan ancha como el denominador, numerador centrado), además de Chrome.

**Fonction de transfert** (`tf`, familia Dynamique). Dos listas de coeficientes, del grado más alto al más
bajo (`m, c, k`, `[m, c, k]` o `m c k`; números, parámetros o expresiones). El editor muestra **las dos
escrituras a la vez**: H(s) como fracción y la ecuación diferencial con los nombres reales de las señales
(`m·x″ + c·x′ + k·x = F`), para que quien no conoce H(s) lea la ecuación. Sobre el bloque: la ecuación en
estilo Temporel y DIN, la fracción en estilo Laplace. Por dentro: forma canónica controlable (`tfSim` →
`linSim`, compartido con las matrices de Équations d'état). Numerador de grado mayor que el denominador:
rechazado, con la explicación. Condiciones iniciales y(0), y′(0)… solo si el numerador es una constante.

**Dérivée** (`deriv`, familia Dynamique), dos modos explícitos:
- **Exacte** (por defecto): el motor deriva **a través del esquema**. Cada bloque sabe dar la derivada de su
  salida a partir de las de sus entradas (`dif` en `blocks.js`): la de un integrador es su entrada; fuentes
  continuas (rampa, seno que arranca en su valor medio, trapecio, fórmula sin saltos) por fórmula; suma,
  ganancia, producto, división, función (derivadas parciales por diferencia sobre la expresión misma), tabla,
  saturación, zona muerta, valor absoluto, mín/máx; salidas de Fonction de transfert y de Équations d'état
  (estados). No se resta nada entre dos pasos: no depende del paso ni agrega estados.
  Lo que no tiene derivada se **rechaza nombrando el bloque**: una fuente que salta (escalón, cuadrada,
  pulso), un relé, signo, umbral, conmutador (`derjump`); un ruido o una señal muestreada (`derdisc`); otra
  derivada exacta (`dertwice`: una por camino); lo demás (`dernot`). El editor ofrece «Passer en Filtrée».
  Una derivada que alimenta lo que deriva sale como lazo algebraico (rechazado, §11.1 bis).
- **Filtrée**: s/(τ·s + 1), un estado, que arranca sobre su entrada (sin golpe en t = 0).
- No existe la diferencia numérica entre pasos de Simulink.

**Retard pur** (`tdelay`, familia Dynamique, agregado el 24/12 por la tarde): y(t) = u(t − τ), H(s) = e^(−τ·s).
Parámetros: τ (s) y la salida antes de t = τ. Es el tiempo muerto de un proceso con transporte (tubería, cinta,
sensor alejado) y lo que limita la ganancia de un lazo.
- Por dentro no es un estado: el bloque **guarda el pasado de su entrada** (cada punto que el motor conserva:
  pasos, puntos de la grilla de salida, los dos lados de cada evento; `cx.hist`) y lee u(t − τ) por
  interpolación (polinomio por 4 puntos vecinos del mismo tramo; un tramo plano se devuelve tal cual).
- El motor **no da un paso más largo que τ** (`cx.hcap`, `sys.hcap`: vale para el paso automático y para
  Euler/RK4): así nunca se lee un pasado que todavía no existe, y un lazo que pasa por el retardo queda
  explícito (el retardo **corta un lazo algebraico**, como un integrador).
- **Los saltos atraviesan el retardo como saltos**: se para en t = τ y, cuando la entrada salta en t, se
  planifica una parada en t + τ (`cx.tevNew`); la salida muestra el escalón limpio, no una rampa.
  Un salto se distingue del redondeo entre los dos lados de una parada (umbral 10⁻⁷ del máximo visto).
- τ = 0: deja pasar la entrada. τ < 0: `positive0`. Duración/τ > 200 000: `tdsmall` (demasiados pasos).
- La derivada exacta no lo atraviesa (`dernot`, el retardo nombrado). «Valores propios» del panel
  Simulation: no se calculan con un retardo (el sistema ya no tiene un número finito de polos).
- Dibujo: e^(−τs) en estilo Laplace; en Temporel y DIN, un escalón y el mismo escalón más tarde.
- Tests (`tests/newblocks.test.js`, §5): seno, rampa y t² retardados en cada muestra; escalón y cuadrada que
  salen exactamente τ después; la ecuación con retardo x′(t) = −x(t − 1) contra su solución exacta por
  tramos (paso automático y RK4); lazo retardo + ganancia sin integrador (escalera 1; 1,5; 1,75…);
  1/(2s + 1)·e^(−s) en lazo cerrado: estable con Kp = 3,7, inestable con 3,9 (teoría: 3,807).
- Ejemplo `tempsmort` («Régulation avec temps mort»).

**Discret** (familia nueva): `delay` (z⁻¹), `delayn` (z⁻ᴺ, N entero de 1 a 10 000), `zoh` (bloqueador). Ver §11.3.

**Bruit** (fuente): gaussiano (media, σ, Box–Muller) o uniforme (mín, máx), con **semilla** (mulberry32): un
valor por instante k·Ts, mantenido entre medio; la misma semilla repite la serie. Así un paso de Runge–Kutta
ve una señal constante y el resultado no depende del método (test: integral = Ts·Σ valores, con paso
automático y con Euler). La vista previa de la fuente dibuja la misma serie que usará la simulación.

Ejemplos nuevos: `transfert`, `tempsmort`, `echantillonne`, `recurrence` (puramente discreto, eje k), `bruit`.

## 8 ter. Bloque Texto (26/12/2026) **[F]**

Pedido de Franco: «falta algo a bloquitos y a la app de circuitos eléctricos: un bloque Texto que permita
escribir texto con formato, minimizar el bloque a un icono, y que con click se despliegue. La idea es usarlo para
explicar los ejemplos. Con LaTeX para ecuaciones». Aprobado sobre mockup, con tres decisiones: Markdown con
botones (no un editor «lo que ves es lo que hay»), desplegado en pantalla grande y plegado en el teléfono, y un
texto por idioma.

- **Qué es.** Una nota sobre el diagrama. No es un bloque del modelo: no tiene puertos, no se cablea, no entra en
  la simulación. Vive en `model.notes`, aparte de `blocks` y `wires`, así que el motor, el trazado de cables y las
  comprobaciones de unidades no la ven por construcción. Sexta familia de la paleta, **Autres / Other / Otros** (se llamó «Texte» unas horas; Franco, 26/12/2026: «no debería
  llamarse Otros? así dejamos lugar para más bloques popurrí» — el bloque sigue llamándose Texto), con un solo
  elemento: un clic lo agrega en el lugar libre más cercano al centro superior de lo que se ve.
- **Una nota:** `{ id, x, y, w, title, text, open }`. `x`, `y` en unidades del diagrama (grilla de 10); `w` es el
  ancho en píxeles con zoom 1 (150 a 720, por defecto 260); `title` y `text` son `{ fr, en, es }` (solo los idiomas
  escritos); `open: false` = el archivo se abre con la nota plegada.
- **Sobre el diagrama:** una tarjeta (icono, título, lápiz = editar, ⤡ = plegar, y el texto) o, plegada, un icono
  de 40 px con el título debajo; un clic en el icono la despliega. Se arrastra por cualquier parte (sobre la
  grilla), su borde derecho cambia el ancho (de a 10), doble clic abre el formulario. Sigue el zoom y el
  desplazamiento del diagrama; el icono plegado nunca se dibuja a menos de 0,8 de su tamaño, para que siga siendo
  tocable con el diagrama alejado. La rueda sobre una nota hace zoom del diagrama; el botón del medio lo desplaza.
  Mientras se coloca un bloque o se tiende un cable, las notas dejan pasar el puntero.
- **Plegado y desplegado.** Lo que el usuario pliega o despliega mientras mira no se guarda (es de la pestaña).
  Al abrir un archivo o un ejemplo: en pantalla grande, cada nota como dice su casilla «Déplié à l'ouverture du
  fichier»; en un teléfono, todas plegadas —el diagrama se queda con el lugar— (ver «En un teléfono»).
- **En un teléfono** (la disposición con el panel en hoja) las notas **no se dibujan sobre el diagrama**: son una
  fila de fichas (icono + título) fija arriba del diagrama, bajo el estado de la simulación; tocar una la muestra
  como una hoja debajo de la fila (una a la vez), a la izquierda de los botones de zoom; tocarla otra vez, o ⤡,
  la guarda. Al mostrar una nota el panel baja a su barra —salvo que se esté escribiendo su texto en él— y el
  diagrama se reencuadra **debajo de la nota**, para leer la explicación y ver el diagrama a la vez; al guardarla,
  vuelve a tomar toda la altura. Si bajo la nota no queda lugar para el diagrama (unos 90 px sobre los botones),
  la nota se lee **encima** del diagrama, hasta los botones de abajo (una más larga se desplaza dentro), y el
  diagrama no se toca. Si ni siquiera hay lugar bajo la fila de fichas —el panel a media altura con las curvas, en
  una pantalla chica— la fila se oculta hasta que vuelve a haberlo (taparía bloques); al volver, un diagrama que
  estaba encuadrado se reencuadra bajo ella, y una vista elegida a mano no se toca. Con las notas guardadas el diagrama conserva su lugar y su zoom («Ajustar» solo
  le quita la altura de la fila de fichas). Primera versión,
  descartada el mismo día: iconos sobre el diagrama también en el teléfono, que nunca se dibujaban a menos de 32 px;
  con el diagrama alejado (0,3 a 0,5) chocaban entre sí, con los bloques y con los botones, y achicaban el
  diagrama. La posición de una nota se elige en pantalla grande.
- **Cómo se escribe** (pestaña Bloc con la nota seleccionada): título, y el texto en **Markdown** con una barra de
  botones (negrita, cursiva, título, lista, lista numerada, ∑ ecuación, enlace). `**negrita**`, `*cursiva*`,
  `# Título` (tres niveles), listas con `-` o `1.`, `` `código` ``, `---`, `[texto](https://…)`. Ecuaciones con
  KaTeX: `$…$` en la línea, `$$…$$` centrada. La tarjeta se actualiza mientras se escribe; lo escrito de corrido es
  un solo paso de Deshacer. Escribir no recalcula la simulación.
- **Clic en la barra de título** (pedido de Franco, 1/1/2027): pliega la nota, como ⤡; arrastrar desde ella la mueve.
  Mantenerla apretada más de medio segundo sin mover tampoco la pliega. Plegada, un clic en el icono o en su título
  la despliega. El doble clic que abre el formulario queda en el texto de la nota (en la barra está el lápiz).
- **Un texto por idioma:** pestañitas FR · EN · ES en el formulario (un punto marca los idiomas escritos). La
  tarjeta muestra el idioma de la interfaz; si ese idioma no tiene texto, el primero escrito.
- **Se guarda** con el diagrama: archivo, enlace para compartir, pestañas, deshacer/rehacer, duplicar (Ctrl+D),
  borrar (Supr), mover con las flechas. «Ajustar a la vista» cuenta las notas tal como están dibujadas.
- **Lo que una nota no puede hacer.** Los archivos y los enlaces vienen de cualquiera: el texto se escapa antes de
  leer el Markdown (el HTML escrito en una nota se ve como texto), los enlaces solo van a `http(s)://` y se abren
  aparte (`noopener`), KaTeX corre sin `trust`, y al leer un archivo solo se conservan los campos conocidos, con
  tamaños acotados (título 80, texto 8000 caracteres, 60 notas).
- **Todos los ejemplos están explicados** (pedido de Franco el 27/12/2026: «agregar texto a todos los ejemplos»;
  antes lo estaban seis). Cada uno lleva dos notas, en los tres idiomas: la explicación —desplegada al abrir—, con
  las ecuaciones del sistema, qué muestra el ejemplo y las cifras que se leen en las curvas, y «À essayer / To try /
  Para probar» —plegada—, con dos o tres cambios para hacer en *Paramètres* y lo que se va a ver. Las cifras
  escritas salen del propio ejemplo (constantes de tiempo, valores finales, límites de estabilidad) y se
  comprobaron simulándolo. En las ecuaciones, coma decimal en francés y en español, punto en inglés.
  **Dónde van:** la explicación a la derecha del diagrama (debajo, si el diagrama es muy ancho y bajo), y «À
  essayer» bajo el diagrama, bajo la explicación o a su lado — lo que deje el diagrama más grande al abrir; el
  ancho de cada explicación se eligió igual. **Desplegar una nota reencuadra** (pantalla grande): la tarjeta ocupa
  más que su icono, así que un diagrama que estaba ajustado a la vista se vuelve a ajustar y la nota se lee entera;
  al plegarla recupera su tamaño. Una vista elegida a mano (zoom o desplazamiento) no se toca — la misma regla que
  en el teléfono. Reglas que vigilan los tests: `tests/textnote.test.js` — todo ejemplo
  tiene sus dos notas, la primera desplegada y la última plegada, sin HTML, con el decimal de cada idioma —;
  `tests/ui.check.js` (parte 3), en los tres idiomas y con cada ejemplo — las notas se ven enteras al abrir y con todas
  desplegadas, no tapan ningún bloque ni cable ni otra nota, no achican el diagrama (conserva 0,6 del zoom que
  tendría solo, o 0,8; las notas se ubicaron para 0,9, porque con otras fuentes las tarjetas son algo más altas), y desplegar no mueve una vista elegida a mano.
- **Código.** `js/textnote.js` + `css/textnote.css`: la tarjeta, el Markdown, el formulario y sus textos en los
  tres idiomas, sin saber nada de Bloquitos — **es el mismo archivo que en `circuit-simulator/`** (un test compara
  las dos copias; se cambia en una y se copia a la otra). `js/notes.js` lo une a la app. Colores por variables
  `--tn-*`.
- **No está:** las notas no salen en la imagen PNG del diagrama; el recuadro donde se escribe no colorea el
  Markdown; no hay imágenes ni tablas.

## 8 quater. Fuentes especiales: clima y energía de un sitio (28/12/2026) **[F]**

Pedido de Franco: «nuevas fuentes: a) evolución de la temperatura, b) producción PV, c) eólica. La idea sería
poder usar estas fuentes en los modelos. Para ello, debería aparecer una ventana para configurar la fuente en
cuestión. Mira lo que ya hacemos en unditas: quizás puedas tomar lo mismo, incluso otras fuentes que ahí
generamos y nosotros no tenemos ("fuentes especiales"?). Respecto al eje de tiempo, dejarlo por ahora en
segundos». Y luego: «No olvidar Temperatura».

- **Qué hay.** Un bloque nuevo, `env` (familia Sources, sin entrada, una salida), con seis magnitudes (`p.q`),
  cada una con su celda en la paleta, después de las nueve fuentes:

  | `q` | Magnitud | Unidad (otras) | Nombre | Lo que la hace |
  |---|---|---|---|---|
  | `temp` | Temperatura exterior | °C (K) | `T_ext` | estación, día y noche, tiempo de un día a otro |
  | `ghi` | Irradiancia solar (plano horizontal) | W/m² (kW/m²) | `G` | recorrido del sol según latitud y fecha, nubes |
  | `pv` | Producción PV | kW (W, MW) | `P_pv` | sol sobre paneles inclinados, calentamiento, pérdidas, inversor |
  | `wind` | Velocidad del viento | m/s (km/h) | `v` | días calmos y ventosos, ráfagas, estación ventosa |
  | `pwind` | Producción eólica | kW (W, MW) | `P_eol` | el viento pasado por la curva de potencia |
  | `demand` | Demanda eléctrica de una ciudad | MW (GW, kW, W) | `P_dem` | horas del día, semana, calefacción y aire acondicionado |

- **De dónde salen.** Son los modelos del generador de datos de unditas (`timeseries-explorer`,
  `src/generator/energy/`: `field`, `climate`, `solar`, `wind`, `city`), llevados a `js/weather.js` como
  **funciones del instante**: `BQ.weather.make(q, opciones) → f(t)`. unditas llena columnas de una vez; un
  solver pide cualquier `t` en cualquier orden, así que el ruido (interpolación entre nudos sorteados por un
  hash del índice), la cadena de Markov de los tipos de día y el viento se calculan a pedido, con caché. Los
  números son **los mismos que en unditas, bit a bit**: `tests/weather.test.js` lleva valores de referencia
  calculados con el código de unditas (cuatro sitios y fechas, seis magnitudes). No se portó el consumo de una
  casa (unditas lo arma con eventos y promedios por intervalo; no es una función continua del tiempo).
- **El tiempo sigue en segundos.** `t = 0` es la fecha y la hora de inicio de la fuente (hora solar del sitio).
  Como nadie escribe 604800, la ventana y el panel tienen botones **1 · 3 · 7 · 30 días** que ponen la
  duración de la simulación; el recuadro dice siempre lo mismo («La simulación dura 10 s. Cambiar a:») y se
  pone amarillo cuando la simulación dura menos de una hora, sin más explicación (29/12: la frase «la fuente
  casi no habrá cambiado» confundía). **Los gráficos chicos del panel** (vista previa de una fuente, de una
  fuente de clima, característica de un no lineal, «La curva» de una Función) escriben sus ejes en la letra de
  la app, derecha, como los Trazados: «P_pv [kW]», el nombre de cada eje en negrita y los números en 10 px (28/12, pedido), fechas «4 jun» (29/12: la serif de las
  ecuaciones, con la unidad en cursiva, no gustó). Un número de eje que caería sobre otro ya escrito no se
  escribe (queda la marca): los umbrales −2 y 2 de un relé conservan el suyo, el 0 del medio no. De paso
  (29/12): «agrandar» y «cerrar» de la barra de los trazados quedan siempre a la derecha (al costado y sin
  curvas se pegaban a la izquierda, porque «Cursores», oculto, ya no empujaba), y **las pestañas del panel
  terminan con una cruz «Ocultar el panel»**, igual a la de los trazados (en el celular no: el panel es la
  hoja, que se guarda con su barra). La vista previa lleva horas o fechas en el eje y se puede mirar sobre la simulación, 1, 7 o 30
  días; debajo, mínimo, media, máximo y —para una potencia— la energía.
- **La ventana** (`js/envwin.js`, `app.modal`): se abre al colocar el bloque (paleta, arrastre o buscador), con
  doble clic sobre él y con «Configurar…» en la pestaña Bloc. Magnitud (seis botones con icono) → vista
  previa → duración de la simulación → **Sitio** (siete ciudades de unditas —Papeete, Singapur, Ciudad del
  Cabo, Buenos Aires, Montreal, París, Estocolmo— u «Otro…»: latitud y cielo cubierto) → **Inicio** (fecha y
  hora) → lo propio de la magnitud (potencia pico; viento medio y potencia nominal; pico de la demanda y qué
  depende de la temperatura) y la unidad de la salida → «Más ajustes» (inclinación, inversor, pérdidas, γ,
  NOCT; Weibull k y los tres vientos de la turbina; crecimiento y feriados; el clima del sitio; la semilla y
  «Otro tiempo»). Cada cambio es una edición como cualquier otra (deshacer, guardado, la simulación se
  rehace); un campo en uso conserva el cursor mientras la ventana se redibuja.
- **Valores.** Cada campo acepta un número, un parámetro o una expresión, como todo valor de un bloque. Un
  número se lee en la unidad del campo («5» son 5 kW); un parámetro con una unidad de la misma clase llega en SI
  y se convierte (`Pc = 8 [kW]` son 8 kW; `h0 = 6 [h]` son las seis). Fuera de rango, o un nombre que no
  existe: error en el campo, como en cualquier bloque.
- **Unidades.** La fuente da números en la unidad escrita en el bloque (regla de las fuentes, §7.4). Elegir
  otra de la lista de la magnitud (kW → MW, °C → K) cambia los números; escribir a mano otra cosa en el campo
  Unidad es solo una etiqueta.
- **El mismo tiempo en dos bloques.** Con el mismo sitio, inicio y semilla, dos fuentes viven el mismo tiempo:
  la PV sigue a la irradiancia, la demanda a la temperatura.
- **Motor.** `cx.hstep(v)` (nuevo): ningún paso más largo que `v`, sin tocar el análisis de valores propios
  (a diferencia de `hcap`, que es para los retardos). Una fuente especial pide
  `max(tEnd/4000, τ/2)`, con τ el tiempo más corto en que la magnitud cambia sola (nubes 5 min, ráfagas 2 min,
  demanda 30 min, temperatura 3 h): el solver no saltea una nube. La integral de cada magnitud queda a menos
  de 0,3 % de una suma fina (30 días de eólica incluidos).
- **IA.** `llms.txt` lleva el bloque, sus magnitudes y sus campos (tablas generadas del código);
  `js/reader.js` completa un `env` escrito a mano, dice si la magnitud no existe (`rd_envq`) y toma la unidad
  escrita en el bloque; `tools/check.js` lo simula.
- **Buscador.** «temperatura», «solar», «pv», «viento», «eolienne», «demanda», «clima», «meteo»…
- **Ejemplos** (tema nuevo «Energía»): `batterie` (PV en Papeete menos consumo, batería limitada, tres días),
  `chauffage` (temperatura de Montreal en enero y un termostato), `eolien` (demanda de una ciudad menos N
  aerogeneradores: lo que debe dar una central de respaldo, una semana).
- **No está:** el eje de tiempo en horas o fechas en los Tracés (quedó en segundos, como se pidió); cargar
  mediciones reales (un CSV) como fuente; el consumo de una casa; más de un año de crecimiento visible en la
  demanda solo aparece en simulaciones muy largas.

## 8 quinquies. Bloque «Si / Sinon» (28/12/2026) **[F]**

Pedido de Franco: un bloque «if, else» aparte de Fonction, con el «si» y el «sinon» ya escritos, donde el
usuario completa adentro; más cálculos intermedios antes del «si». Se hizo primero una maqueta; aprobada.

- **Tipo `ifelse`**, familia Opérations, después de Fonction. FR «Si / Sinon», EN «If / Else», ES «Si / Si no».
  El Commutateur se conserva: conmuta entre dos señales; este bloque se escribe con expresiones.
- **Parámetros** (todos textos): `n` entradas (1 a 4: `u` o `u1`…`u4`), `m` condiciones (1 a 3), `c1`…`c3`,
  `y1`…`y3`, `els`, y `pre`, los cálculos intermedios (hasta 6, una línea «nombre = expresión» cada uno).
- **Regla**: de arriba hacia abajo, la primera condición verdadera da la salida; si ninguna lo es, `els`.
- **Cálculos intermedios**: cada uno puede usar los de más arriba. **Se calculan solo si el caso activo los
  necesita**: `r = sqrt(u)` usado detrás de `u > 0` nunca detiene la simulación. Su nombre no puede ser el de un
  parámetro, de una entrada, de la salida, de una función ni de otro cálculo.
- **Instantes de cambio exactos**: cada comparación detiene el solver donde cambia de signo, y solo cuenta si
  las condiciones de más arriba no se cumplen; los quiebres dentro del valor de un caso, solo mientras ese caso
  está activo (`BQ.blocks.ifMake`, que usan el motor y el editor).
- **Lazo algebraico**: se intenta resolver, como con Fonction (converge si la salida no salta).
  **Derivada exacta**: la del caso activo. **Unidades**: los valores de los casos deben ser una misma magnitud.
- **Dibujo**: una llave con las palabras «si / sinon si / sinon» en el idioma de la página, una fila por caso.
- **Editor**: una tarjeta de color por caso, los errores bajo su campo, botones para insertar entradas, `t`,
  `>`, `<`, `AND`, `OR`, `XOR`, `NOT`, cálculos y parámetros; la fórmula compuesta con KaTeX; la curva por tramos, cada uno
  del color de su caso, con los mismos ajustes que la de Fonction; un aviso si la salida salta (permitido); una
  franja que dice qué caso estuvo activo a lo largo del tiempo. «Jamais utilisé» en un caso que no se usó.
  El caso activo se marca en el bloque y en su tarjeta **solo con la barra de animación** (sin ella no hay
  instante que mostrar).
- **Dos ejemplos** (pedido de Franco, 28/12), en «Équations»: `tropplein`, un tanque con rebosadero (Si / Sinon), y
  `butees`, una masa entre dos topes (Si / Sinon si / Sinon). Verificados en `tests/examples.test.js` contra la
  solución exacta y contra un Runge-Kutta de paso fino.
- **AND, OR, XOR, NOT** (31/12/2026, pedido de Franco: «¿no sería bueno poder usar AND, OR, NOT, XOR?»; aprobó el
  operador y no la función `OR(a, b)`, y aceptar las dos formas). Valen en todo el lenguaje de fórmulas, en mayúsculas o
  minúsculas; `&&`, `||` y `!` siguen igual. Orden, de lo que une más a lo que une menos: comparaciones, NOT, AND,
  XOR, OR. `NOT u > 3` niega la comparación; `!u > 3` sigue siendo `(!u) > 3`, como antes. Dentro de un cálculo, NOT
  pide paréntesis. **No son nombres reservados**: son operadores por el lugar donde están (entre dos valores, o delante
  de uno), donde un nombre era un error; un esquema guardado con un parámetro `or` se lee igual, y Paramètres avisa que
  conviene otro nombre. En una fila de matriz sin comas, `[a or b]` son tres elementos: ahí van entre paréntesis.
  La ecuación compuesta los escribe con palabras en el idioma de la página, salvo NOT, que queda así: «si non (u > 3)»
  se confunde con «sinon» (y en español «si no» con el «Si no» del bloque). Dónde se explican: en la flecha de los
  campos «Si» (arriba de los parámetros, con un ejemplo y su signo) y en «ƒ Fonctions et opérateurs…».
  `tests/logic.test.js`.
- Probado en `tests/newblocks.test.js` (soluciones exactas), `dims`, `reader`, `search` y `tests/ui.check.js`.

## 9. Bloque «Équations d'état» **[F]**

Un bloque con dos modos, elegidos con un selector en la pestaña Bloc. El texto se escribe en el **mismo
editor** que la vista Texte de Paramètres (§6.1–6.3): misma sintaxis, coloreado, margen de resultados,
errores por línea y autocompletado.

### 9.1 Modo no lineal (ecuaciones)

**Entradas y salidas aparte de las ecuaciones (pedido de Franco, 23/12/2026: «hay que escribir "entradas:" o
"entrées", y es hiper confuso»).** El bloque guarda tres cosas: `in` (nombres de las entradas, separados por
comas, unidad entre corchetes permitida), `nl` (las ecuaciones solas) y `out` (las salidas; vacío: todos los
estados). Ya no hay que escribir ninguna palabra clave, que además cambiaba con el idioma. Las líneas
`entrées: …` / `sorties: …` dentro del texto, la primera forma, se siguen entendiendo, y un esquema guardado
así se pasa a la forma actual al abrirlo (`ssMigrate`; el comentario que tuvieran queda como línea propia).

**Dos vistas del mismo sistema.** Por defecto, **Champs**: una tarjeta para las *entradas*, una por *estado*
(nombre, `dx/dt =`, `x(0) =` y unidad), una para los *cálculos intermedios* (opcional) y una para las
*salidas*, cada una con una frase que dice qué va ahí. La otra vista, **Texte**, tiene tres secciones: el campo
de las entradas, el editor de líneas con las ecuaciones («États et équations»; debajo, los estados
reconocidos) y el campo de las salidas; más abajo, una tabla con los tres tipos de línea (`x' = v`,
`x(0) = 0.1`, `F = k*x`). Un campo de la vista Champs reescribe su línea y nada más (los comentarios `%` se
conservan); un nombre se toma al salir del campo y se cambia en todas las ecuaciones y en las salidas; borrar
un estado lo quita también de las salidas. El mensaje de un error aparece bajo el campo al que se refiere (un
nombre de salida que no existe, bajo el campo de las salidas). Una derivada vacía (`x' =`) conserva su estado
y dice «falta la expresión». El modo lineal queda como texto (cinco líneas con nombre fijo: A, B, C, D, x0).

El esquema de abajo es el del cahier original; la forma actual no tiene las palabras `Entrées :`, `États :`,
`Équations :`, `Sorties :` dentro del texto.

```
Entrées :   u [N]
États :     x [m]     x(0) = 0
            v [m/s]   v(0) = 0
Équations : x' = v
            v' = (u - c*v - k*x)/m
Sorties :   y = x
```

- Se acepta `x' =` y `dx/dt =`. Una ecuación por estado; falta o sobra una → error claro.
- **[D]** Variables auxiliares opcionales (`F = k*x`), evaluadas en orden; un ciclo entre ellas es un lazo
  algebraico (§11.1).
- Los parámetros con nombre (§6) se usan directamente; el barrido funciona.
- Puertos creados según las entradas y salidas declaradas; los estados aparecen en el plano de fases.
- La pestaña Bloc muestra las ecuaciones bien escritas y la **matriz A linealizada** en el equilibrio, con
  sus valores propios.
- Las funciones discontinuas dentro de las ecuaciones generan sus eventos solas (§10.2).

### 9.2 Modo lineal (matrices, sintaxis MATLAB)

> **Un bloque, un solo sistema (23/12/2026, pedido de Franco).** Antes el bloque guardaba dos textos
> independientes (`nl` y `lin`) y al apretar «Système linéaire (A, B, C, D)» mostraba unas matrices que no
> tenían nada que ver con las ecuaciones: «es como que un bloque tiene dos modelos». Ahora las ecuaciones y
> las matrices son **dos escrituras del mismo sistema** (`BL.ssSwitch`, `ssToLin`, `ssFromLin` en `blocks.js`):
> - **Ecuaciones → matrices**: si el sistema es lineal, se escriben sus A, B, C, D con los parámetros por
>   nombre (`A = [0, 1; -k/m, -c/m]`). Los cálculos intermedios que dependen de los estados entran en las
>   matrices; los que no (p. ej. `w = 2*pi*f`) quedan como línea propia. Salidas que son una derivada o un
>   cálculo intermedio dan sus filas de C y D.
> - **Si no es lineal** no se cambia nada: una tarjeta dice «Ce système n'est pas linéaire», que no se puede
>   escribir con cuatro matrices, **en qué ecuación y por qué** (producto de dos magnitudes del sistema,
>   división por una, potencia, función — `sin(θ)` —, comparación, el tiempo t, o un término constante), y
>   ofrece «Revenir aux équations» o **«Effacer le système et écrire des matrices»**. Mientras tanto el bloque
>   sigue simulando con sus ecuaciones. Un sistema lineal sin entradas tampoco pasa (B necesita una columna).
> - **Matrices → ecuaciones**: siempre posible si las matrices están completas y escritas elemento por
>   elemento; salen `x1' = …` (o con los nombres que el sistema tenía si vino de ecuaciones). Matrices
>   incompletas o con error: misma tarjeta, con «Revenir aux matrices» o borrar.
> - Ir a mirar la otra escritura y volver **sin tocarla** devuelve el texto tal como se había tecleado
>   (`p.twin`); solo se reescribe si la escritura mostrada cambió.
> - Tests: `tests/ssforms.test.js` (30: textos de la conversión, motivos de rechazo y **misma respuesta
>   simulada** por las dos escrituras) y 12 verificaciones en `tests/ui.check.js`.

```
A  = [0, 1; -k/m, -c/m]
B  = [0; 1/m]
C  = [1, 0]
D  = 0
x0 = [0; 0]
```

- Tamaños verificados (A n×n, B n×m, C p×n, D p×m, x0 n×1), con mensaje claro.
- Valores propios de A en vivo; ẋ = A·x + B·u mostrado con las matrices desplegadas.
- Matrices también como parámetros con nombre (§6).

### 9.3 Vectores

**[D]** Matrices y vectores **dentro de este bloque y en los parámetros**; los **cables siguen escalares** en
la v1 (un puerto por entrada y por salida). Cables vectoriales, Mux/Demux y operaciones vectoriales en los
demás bloques: después.

## 10. Bloques no lineales **[D]**

### 10.1 Dos familias

- **Suaves** (sin, x², √, producto, división, exp): no necesitan nada especial del integrador. Lo que sí
  necesitan: **errores de dominio claros** (raíz de un negativo, división por cero, log de ≤ 0) con el bloque,
  la señal y el instante («√ d'un nombre négatif dans « vanne » à t = 2,31 s»), en lugar de NaN silenciosos.
- **No suaves** (saturación, zona muerta, relé, signo, valor absoluto, min/max, tabla, comparador,
  conmutador, frotamiento): una esquina o un salto. El integrador debe **ubicar el instante exacto** en que se
  cruza la esquina (§11.2); si no, la precisión cae y el paso adaptativo se vuelve diminuto.

### 10.2 Funciones de conmutación

Cada bloque no suave declara sus funciones de conmutación: signo → u; saturación → u − máx y u − mín; zona
muerta → u ∓ ancho/2; relé → u − umbral alto si está apagado, u − umbral bajo si está encendido; tabla →
opcional en los puntos de quiebre. **Dentro de las expresiones** (Fonction, Équations d'état), el compilador
detecta `abs`, `sign`, `min`, `max`, comparaciones y condicionales y genera esas funciones solo.

### 10.3 Casos difíciles

- **Frotamiento seco y estático [F].** Con un bloque Signe sobre v aparece el **castañeteo** cerca de v = 0:
  el signo cambia en cada paso. Por eso un bloque **Frottement** propio con **dos entradas**: **v** (la
  velocidad, que sale del integrador de la ecuación de la masa) y **F_m** (la fuerza motriz: la suma de las
  **otras** fuerzas). Salida **F_r**, que se resta en la suma de fuerzas.
  - Glissement: F_r = F_c·sign(v) + c·v.
  - Adhérence (v = 0): mientras |F_m| ≤ F_s, F_r = F_m, la fuerza neta es nula y la masa queda quieta. Cuando
    |F_m| supera F_s, evento: la masa decola y pasa a glissement. Al llegar v a 0 en glissement con
    |F_m| ≤ F_s, evento: adhérence.
  - **[D]** Implementación: en el evento de adherencia el compilador **pone a 0 el integrador que produce v**
    (lo encuentra siguiendo el cable de la entrada v; si v no sale directamente de un integrador, error claro
    al compilar). Así v queda exactamente en 0 sin depender de una banda de velocidad.
  - **[F]** La pestaña Bloc lo **explica bien**: sección «Pourquoi deux entrées ?» con el esquema de conexión
    (F_m → Σ → 1/m → ∫ → v; v y F_m hacia Frottement; F_r de vuelta a Σ con signo −) y cuatro frases (mockup).
  Es el caso de la masse sur rail incliné.
- **Relé con histéresis [F]**, genérico, sin referencia térmica: cuando u **sube** por encima del seuil haut
  u_h, y = y_haut; cuando u **baja** por debajo del seuil bas u_b, y = y_bas; entre los dos umbrales, y
  conserva su valor (memoria, que forma parte del estado de la simulación). Sortie au départ en «Avancé». Un
  termostato de calefacción se arma eligiendo y_haut = 0 y y_bas = P.
- **Integrador con límites** (≠ saturar su salida): deja de integrar en el tope y vuelve a integrar cuando
  la entrada cambia de signo. Nivel de un tanque ≥ 0, apertura de una válvula entre 0 y 1, antiwindup.
- **Integrador con reinicio**: una entrada de disparo y un valor de reinicio (pelota que rebota: v → −e·v).
  **[F]** (29/12, pedido de Franco) El valor viene, a elección, de una **fórmula** de la propia salida, `t` y los
  parámetros, o de una **entrada** «val» (`rby: 'in'`), leída justo antes del evento. Los integradores reiniciados en
  el mismo instante leen todos los valores de antes: así dos masas que chocan intercambian sus velocidades.
  **[F]** (29/12) En la fórmula la salida se llama como el bloque (`-0.8*v1`), no `x`: «v1 juste après = …», con tres
  ejemplos para tocar escritos con ese nombre. Al renombrar o pegar el bloque la fórmula lo sigue; `x` sigue valiendo
  (esquemas anteriores, y bloques cuyo nombre no se puede escribir en una fórmula). Si el disparo no depende de nada de lo que se reinicia (un reloj, un
  contador), el cruce se procesa **una sola vez** (`passCrossing` en `engine.js`); antes se repetía y detenía el cálculo.
  Ejemplos en «Mécanique»: `choc` (dos masas) y `chocmur` (dos masas y una pared, con un contador de choques: 3, 31
  y 314 para una masa 1, 100 y 10000 veces mayor). Verificados en `tests/examples.test.js`.
  **Reinicios que se acumulan** (Zeno; cambiado el 1/1/2027): la simulación se detiene en ese instante con un aviso
  naranja, no con un error: el bloque no queda en rojo ni dice «a corregir» (`res.stopped`, `why: 'resets'`). El texto
  nombra la señal que se reinicia y no supone ningún sistema (Franco: «no me gusta que diga "la pelota", pues no
  necesariamente es un sistema que rebota»).
  **Mantener la salida cuando los reinicios se vuelven muy pequeños** (`rest`, `reps`, apagado al empezar): cuando un
  reinicio cambia la salida menos que `reps` (0,001 en la unidad del bloque), la salida queda en el valor al que
  tienden los reinicios, leído en los dos últimos, hasta que la entrada cambie de signo. Solo si el disparo depende del
  propio integrador (un reloj nunca lo retiene) y si ningún otro integrador se reinicia en el mismo instante.
  Un reinicio al valor que el integrador ya tiene sí es un error, con su mensaje (`sameval`).
  Que haya muchos eventos juntos no es acumularse (`crowded`, 1/1/2027): hace falta que los intervalos se achiquen y que
  la suma de los que faltan, si siguen así, sea nada frente a la duración, o que el tiempo ya no avance. Con masas en
  relación 10⁶, `chocmur` da sus 3141 choques; antes se detenía en 554.
- **Castañeteo en general**: más de N eventos por segundo simulado → aviso con el bloque responsable.
- **Linealización**: en una esquina (signo en 0, saturación en el tope) la derivada no existe. La tarjeta
  Dynamique dice qué bloques están en tope o en una esquina en el punto de equilibrio, y que la matriz A
  vale solo de ese lado.

### 10.4 Lo pedagógico

- **Característica con punto de funcionamiento**: cada bloque no lineal muestra su curva y(u) (también como
  ícono en el estilo Temporel) y, en la pestaña Bloc, un punto que se mueve sobre la curva con el
  reproductor. Se ve cuándo el sistema entra en saturación o en la zona muerta. El relé dibuja su ciclo y la
  rama activa.
- **Superficies de conmutación en el plano de fases**: cuando la función de conmutación depende solo de
  las dos señales del plano (v = 0 para el frotamiento, x = umbral para un relé sobre x), se dibuja la línea
  donde cambia la dinámica.

### 10.5 Editor de un bloque no lineal (pestaña Bloc) **[F]**

Referencia: `docs/mockup-bloquitos-nonlineaires-v2.html`. Mismo orden en computadora y en teléfono (hoja
ampliada sobre el diagrama):

1. **Qué hace**: una frase en francés y la ecuación.
2. **Característica en grande**, con **poignées** que se arrastran (círculos grandes para el dedo). La escala
   no cambia mientras se arrastra. Zonas sombreadas donde el bloque no es lineal (butées, zona muerta, zona de
   memoria del relé, segmento de adhérence). En el relé, las dos ramas llegan hasta los bordes y los saltos
   llevan flechas; la rama activa se resalta.
3. **Punto de funcionamiento** animado con su lectura (u, y) en los ejes, y una **pastilla de estado**: «Zone
   linéaire · gain local 1», «En butée haute · gain local 0», «Dans la zone morte», «Entre les seuils : la
   sortie garde sa valeur», «Glissement / Adhérence», «Pente locale dφ/di = … H».
4. **Banco de ensayo** «Entrée : Essai | Simulation»: con Essai, una **senoidal** propia **[F]** cuya amplitud
   por defecto pasa bien más allá de los umbrales; con Simulation, la señal real del diagrama sincronizada
   con el reproductor.
5. **Entrada y salida en el tiempo** (dos gráficos chicos), con el cursor del reproductor.
6. **Réglages**: por parámetro, deslizador + campo + unidad, sincronizados con las poignées. Un campo con un
   **parámetro con nombre** (§6) se muestra en violeta, y el deslizador modifica ese parámetro global y lo
   dice («utilisé par 2 blocs»). «Symétrique» marcado por defecto en Saturation y Zone morte **[F]**.
7. **Explicación propia** cuando el bloque la necesita (Frottement: «Pourquoi deux entrées ?»).
8. **«Avancé»** (sortie au départ del relé, cálculo exacto de los instantes de conmutación…) y
   entradas/salidas con unidad.

Table 1D: tabla de puntos editable (＋ Point, ✕, pegar dos columnas desde un tableur, préréglages), tocar el
vacío del gráfico agrega un punto, interpolación **Linéaire | Lisse** (monótona, sin sobreoscilación) y
extrapolación **Valeur constante | Prolonger la pente**.

## 11. Motor numérico

### 11.1 Compilación

- Cada salida de integrador (y cada estado de Équations d'état) es un **estado**; los demás bloques son
  algebraicos.
- Orden topológico del grafo algebraico. Un ciclo sin integrador ni retardo es un **lazo algebraico**. En la
  v1 era un error; desde el 24/12 se resuelve cuando se puede y se muestra siempre (§11.1 bis).
- Entrada sin conectar: error con el puerto resaltado. Salida sin usar: se acepta.

### 11.1 bis Lazos algebraicos **[F]** (24/12/2026)

Pedidos de Franco, por voz: marcar el lazo entero como Simulink (que pinta de amarillo sus cables), en
anaranjado; después, «resolver los lazos lineales y los no lineales sin salto», y que el lazo «se marque en
todo caso, sea resoluble o no», con «un botoncito chiquito al lado de la píldora que diga mostrar lazo».

**Detección.** Los bloques que se leen unos a otros en el mismo instante se agrupan en componentes fuertemente
conexas (Tarjan, `components` en `compile`). Una componente con ciclo es un lazo; dos ciclos que comparten un
bloque son un solo lazo. Cada lazo se describe entero (`describe`): sus bloques en el orden de la señal y
**todos** los cables por los que uno de sus bloques lee a otro (en una componente, cada uno de esos cables
está en un ciclo). Las ramas que salen del lazo y el cable de la fuente no forman parte.

**Lo que se resuelve.** Un lazo de bloques continuos: sumas, ganancias, productos, divisiones, funciones,
tablas, saturación, zona muerta, valor absoluto, mín/máx, y funciones de transferencia o ecuaciones de estado
con paso directo (incluida la derivada filtrada).
- Incógnitas (`tearOf`): se sacan bloques, primero el que más lee y es leído dentro del lazo, hasta que nada
  gira; sus salidas son las incógnitas z. Un lazo simple tiene una; dos lazos acoplados sin bloque común, dos.
- En cada evaluación (`loopSolver`) se busca z tal que F(z) = z, con F = «poner z, correr los bloques del lazo,
  leer de nuevo». Arranque en el valor de la evaluación anterior. Tolerancia: |F(z) − z| ≤ 10⁻¹²·(1 + |z|).
  - Una incógnita: Newton con la pendiente por diferencia; en cuanto el residuo cambia de signo, la solución
    queda entre dos valores y se cierra por falsa posición con una bisección cada tres. Si Newton se estanca
    junto a una esquina (saturación con ganancia grande delante), se camina con pasos que se duplican hasta el
    cambio de signo. Un lazo de sumas y ganancias sale en una iteración.
  - Varias incógnitas: Newton con jacobiano por diferencias y paso amortiguado; si falla, otra vez con las
    diferencias del otro lado.
- El lazo resuelto es una sola función en el orden de evaluación: eventos, instantes k·Ts, el pasado del
  retardo puro, el barrido y la linealización (valores propios) ven señales ya resueltas.
- `res.stats.loopSolves` y `loopIters` cuentan evaluaciones e iteraciones; la pestaña Simulation muestra el
  promedio por cálculo.

**Lo que se rechaza al leer el esquema** (`algloop`, con `why` y `via` = el bloque que lo impide):
- `jump`: un bloque cuya salida salta (relé, signo, umbral, conmutador, rozamiento seco);
- `smp`: un bloque muestreado (bloqueador, ruido); se pide un z⁻¹ en el lazo;
- `der`: una derivada exacta que depende de sí misma.
Una derivada exacta **después** de un lazo resuelto tampoco se calcula (`derloop`: no se deriva a través del
lazo); el mensaje propone «Filtrée».

**Lo que falla durante el cálculo** (`res.error`, con `loop` = índice del lazo y el instante):
- `algsing`: infinitas soluciones o ninguna; en un lazo lineal, ganancia 1 (y = u + y);
- `algconv`: no hay valor que satisfaga los bloques (y = y² + 1), o los bloques saltan.
Un residuo nulo no alcanza (1/1/2027): y = y se cumple con cualquier valor y antes se daba 0 por bueno. En los
puntos que se guardan, si no hizo falta una pendiente para llegar a la solución, `freeLoop` mira si las incógnitas
pueden moverse sin que el residuo cambie → `algsing`. Una raíz aislada con pendiente nula (y = y + y³) se acepta.
`freeLoop` mira a distancias de 10 a 10⁻⁹: donde el residuo se pierde en el redondeo, compara con lo que debería valer
según cómo crece más lejos; así distingue una saturación de ±10⁻⁴ (tramo de soluciones) de y = y + y⁷ (solo 0).
Un residuo pequeño tampoco asegura el valor: con ganancia 0,9999999, el error es 10⁷ veces el residuo; `polish` sigue
con Newton hasta que la corrección es despreciable. La pendiente se da por nula solo si cabe en el redondeo; por debajo de
10⁻⁹ se resuelve y se avisa (`algsens`).
Un lazo con varias soluciones (realimentación positiva a través de una saturación) da la que está cerca de la
anterior, y salta a otra cuando esa desaparece: es un comparador con histéresis.

**Cómo se ve.**
- Anaranjado (`--loop`, `#f76707`; oscuro `#ff8a1f`): cables del lazo con trazo de 2,8 px sobre una banda
  clara de 9 px y flecha anaranjada; bloques con borde anaranjado y fondo claro. El barrido
  (`--sw`, `#8b2be2`; oscuro `#cc8cff`) es violeta desde el 31/12, porque el anaranjado parecía una advertencia
  **[F]**: solo un borde fino de bloque, sin fondo ni cables. Un cable del lazo seleccionado toma el azul de
  selección y conserva su banda.
- **Lazo no resuelto** (rechazado o fallado en el cálculo): anaranjado encendido de entrada; la píldora de
  estado da el error, que dice «marquée en orange» y qué lo corta.
- **Lazo resuelto**: la simulación corre; la píldora dice «Simulation à jour · boucle algébrique résolue» y el
  anaranjado se enciende con el botón.
- Botón `#loopBtn` junto a la píldora (`.statrow`): «Montrer la boucle / Masquer la boucle» (plural con
  varios lazos), visible solo si el esquema tiene un lazo. Un clic en la píldora hace lo mismo cuando no hay
  error (con error, sigue seleccionando el bloque). En un teléfono el botón pasa bajo la píldora, y el ajuste
  del esquema a la vista deja ese lugar libre. La elección se olvida al cambiar de esquema o cuando el lazo
  cambia de clase (resuelto ↔ no resuelto).
- Ventana «?» de Simulation: sección «Les boucles algébriques» (qué se resuelve y qué no).

Ejemplo `contrereaction` («Amplificateur à contre-réaction»): ganancia A = 1000, saturación ±Vsat y retorno
β = 0,1; la salida vale u/β mientras no sature.

Ejemplo `diode` («Diode et résistance en série», pedido de Franco el 24/12: faltaba un lazo **no lineal**; el
de arriba es lineal por tramos). Fuente senoidal ve (Vm = 5 V, 50 Hz), sumador vd = ve − vR, bloque Fonction
i = Is·(exp(vd/Vt) − 1) y ganancia R en el retorno (vR = R·i): la corriente depende de la tensión del diodo por
una exponencial y esa tensión depende de la corriente. Una incógnita, unas 3 iteraciones por cálculo. Se ve la
rectificación de media onda con la caída de 0,6 V; el editor del bloque Fonction muestra la característica del
diodo con el punto de funcionamiento. Verificado en cada muestra contra la solución exacta del circuito
(función W de Lambert, error relativo < 10⁻⁸) con Vm = 0,2, 5 y 50 V, paso automático y RK4
(`tests/examples.test.js`).

Tests: `tests/engine.test.js` (lazo descrito; e = u − 2e en cada muestra; y = cos y → 0,739085133215;
x′ = y con y = (1 − x) − 3y contra 1 − e^(−t/4), paso automático y RK4, valor propio −1/4; dos lazos acoplados
con dos incógnitas; dos lazos separados; saturación en zona lineal y saturada; amplificador con A = 10³, 10⁵
y 10⁷; función de transferencia con paso directo; lazo singular; lazo sin solución a partir de t = 0,55;
relé, signo y bloqueador rechazados; bloqueador y retardo puro después de un lazo resuelto; derivada exacta
después de un lazo) y `tests/ui.check.js` (píldora, botón, colores, error, teléfono en tres idiomas).

### 11.2 Bucle de eventos (desde la v1)

- **Eventos de tiempo**, conocidos de antemano: flancos de Échelon y Créneau en la v1; instantes de muestreo
  de los bloques discretos después.
- **Eventos de estado**: cruces por cero de las funciones de conmutación (§10.2), ubicados por bisección
  sobre la salida densa.
- El integrador **nunca saltea un evento**: acorta su paso para terminar exactamente en él, se procesa el
  evento (cambio de modo, reinicio, salto) y el integrador **vuelve a arrancar**.
- En cada salto se guardan **dos puntos** (antes y después) para dibujar el salto vertical.

**Auditoría del 1/1/2027** **[F]** (otra IA; Franco: «corregir las cosas que sean necesarias»). Siete fallos
confirmados y corregidos, y uno más encontrado al probarlos. Pruebas en `tests/solver.test.js` (valores exactos).
- **Cruces dentro del paso** (`stepEvents`): antes se miraban solo los dos extremos, y un seno de 100 Hz que
  dispara un contador contaba 1 en vez de 100. Ahora se busca el primer cruce en todo el paso (ver la segunda
  auditoría). Lo que depende de un estado solo cuenta si supera la tolerancia. Con Euler y RK4, adentro del paso solo
  se busca lo que depende de las fuentes: el resto es el h que eligió el estudiante, y se avisa.
- **Fórmulas de `t`** (`js/ranges.js`): los instantes en que conmutan se buscan antes de simular con aritmética
  de intervalos (valor y derivada) y no en una grilla de 4000 puntos. Un pulso de 10⁻⁸ s se encuentra. Límite: dos
  conmutaciones a menos de 10⁻¹² de la duración, y las fórmulas de las que no se puede probar nada, que se miran en la
  grilla (y se avisa).
- **Bloque que salta o dobla solo** (umbral, signo, valor absoluto, saturación; el hallazgo propio): el paso que
  contenía el salto promediaba los dos lados. La integral de un umbral con un seno, 1 s simulado, RK4: 1 % de error a
  20 Hz y 10 % a 200 Hz, sin aviso. El paso se rehace hasta justo antes del salto (`cut`).
- **Reinicios en cadena** (`cascade`): uno que dispara a otro, y a otro, hasta que nada más se dispara, en el mismo
  instante; las acciones de una vuelta leen los valores de antes de esa vuelta. Sin fin → error `evloop`.
- **Valor que no existe** (infinito, raíz de un negativo): se comprueba después de todo evento, también en el último
  instante, y en cada punto de la curva.
- Topes de trabajo, cada uno con su mensaje: `toomanyev` (100 000 eventos) y `fxfast` (fórmula que conmuta más
  de lo que se puede seguir en la duración pedida).

**Segunda auditoría, del mismo día** **[F]** (la misma IA, sobre la versión corregida). Todo lo que señala se confirmó;
pruebas 10 a 15 de `tests/solver.test.js`. El defecto común de la primera corrección: valía para una fórmula de `t`, y la
misma fórmula de `u` detrás de una rampa seguía fallando; los máximos se listaban de antemano, con un tope de 200.
- **Rango de una señal a través de los bloques.** Cada bloque da, además de su valor, una función con su rango
  (`node.rng`, hecha con `BQ.ranges.on`; sus entradas se leen con `cx.u(i)`). Un estado tiene el rango del polinomio del paso
  recién hecho (`poly`, `setPoly`). Así todo el esquema se puede acotar sobre un tramo de tiempo y no solo en puntos.
  Sin rango: el tiempo y la energía de un lugar (`env`); lo que pasa por ellos se mira en tres puntos del paso, como antes. Al agregar un bloque: darle su `rng`, y a sus `cx.zc` funciones hechas con `on`.
- **Conmutaciones que dependen solo del tiempo**, haya los bloques que haya entre la fuente y ellas: eventos de tiempo,
  conocidos antes de simular. Las demás: `proved` parte el paso hasta que cada trozo está de un lado del cero o va en un
  solo sentido. Desaparecen `cx.look`, `turns`, `narrow` y el error `toofast`.
- **Pulsos que el paso no ve** (`overlooked`): lo que alimenta cada estado (`cx.drive`) se acota en todo el paso y se
  compara con los valores que leyó el método; si sale claramente de ellos, el paso se rehace hasta ahí. Además, la pendiente de la
  curva hallada se compara en tres puntos con lo que debe seguir: un pulso angosto en el lugar justo anula la estimación del
  error (en las pruebas, 1 de cada 100 pulsos, con hasta 20 % de error en él). Tren de 200 pulsos: error < 10⁻⁶.
- **Una señal comparada consigo misma** (`f.who`): `max(a, a)`, o la misma señal detrás de un conmutador o de una saturación que no
  actúa. Ningún rango puede decir que la diferencia es 0; se sigue de qué señal viene cada valor. Sin eso, el aviso `unsure` salía
  sin motivo en 27 de 300 esquemas al azar; con eso, en 1 de cada 80, casi siempre por `atan2` cerca del origen.
- **Esquemas al azar** (1200, contra la versión anterior y contra una tolerancia mucho más fina): ninguno peor. Hallaron dos
  bucles sin fin: el paso partido una y otra vez al lado de un salto de `atan2`, y un paso rechazado que se volvía a estirar hasta
  el punto donde debía terminar (este ya estaba antes). Los pasos rechazados cuentan ahora para el tope `toomany`.
- **Avisos** (`res.warnings`, píldora anaranjada y línea en Simulation; la simulación llega al final): `coarse`, con RK4 y Euler, la
  señal varía entre dos pasos; `unsure`, no se pudo probar que no falte nada; `algsens`, lazo de ganancia casi 1.
- **Derivada exacta** de fórmulas: por las reglas del cálculo (`derive` en `js/expr.js`), no por diferencias. Con diferencias,
  `1e12 + u1 + u2` daba 0 y `sqrt(1e-9 + (u1 - u2))` un error. Vale para Función, Si/Sino, la fuente de fórmula y la Tabla.
- **Lazos** (§11.1 bis): tramos de soluciones muy cortos, raíces muy planas y ganancias muy cercanas a 1.
- **Reinicios en cadena**: todos quedan en la lista de eventos (antes, las 50 primeras vueltas).
- **Dominio** de raíz, logaritmo, arcoseno y arcocoseno: salir de él es un evento, y da error aunque pase entre dos muestras.
- Dos fallos hallados al probar: `atan2` saltaba de π a −π sin que el paso terminara ahí, y `floor`, `ceil` y `mod` podían
  tomar el lado equivocado en el último instante por el redondeo de π.
- Lo que sigue sin verse: en una fórmula de un estado, una excursión menor que la tolerancia con que se conoce ese estado.

**Tercera auditoría, del mismo día** **[F]** (misma IA, sobre 092ae57a). Sus 38 casos se reprodujeron iguales (21 fallaban) y pasan;
pruebas 18 de `tests/solver.test.js`. El defecto común: tres bloques cortaban la cadena de rangos, y lo que había detrás se volvía a
mirar en puntos. La integral de la derivada de un escalón suave daba 0 en vez de 2, sin aviso.
- **Derivador exacto.** `BQ.ranges.derive` escribe la derivada con operaciones que tienen rango (`WRITE`), así que tiene el suyo y el de su
  propia derivada. Toda función hecha con `on` o `pick` tiene su `dd()`; la de un estado es lo que lo alimenta (`cx.drive`, o `cx.rate` si no
  tiene entradas). Al agregar un bloque derivable, su `rng` debe tener `dd()`.
- **Lazos algebraicos** (`loopRange`, hasta 6 incógnitas): la solución se encierra en una caja sobre todo el tramo con el operador de
  Krawczyk, que prueba que está ahí; su derivada sale del mismo sistema.
- **Retardo puro.** Si la entrada depende solo del tiempo, se vuelve a calcular τ antes, exacta. Si no, el historial guarda valor y pendiente, y se le agregan
  puntos dentro del paso hasta que una cúbica entre dos de ellos sea la señal (con la tolerancia de la simulación): un pulso que solo entra en un
  retardo no le da al solver ninguna razón para detenerse. Solo el tiempo y la energía de un lugar quedan sin rango.
- **Tramos de soluciones** (`level`): se mira el rango de la pendiente sobre una caja y no el residuo en unos puntos, así que no
  depende de dónde está el tramo ni de su ancho. Una solución aislada con un tramo de soluciones más lejos también es `algsing`.
- **Cero de un lazo**: una incógnita que es nada al lado de las otras señales del lazo se da como 0 si 0 también es solución; su signo, de
  puro redondeo, cruzaba un umbral una y otra vez. Y `polish` llega al último dígito (un conteo se detenía por eso).
- **Potencia de exponente no entero**: su base tiene el mismo borde que una raíz.
- Medio millón de intentos para menos de una milésima de lo que falta → `toomany` enseguida, y no un minuto después.

**Cuarta auditoría, del mismo día** **[F]** (misma IA, sobre f2424bf). De sus 129 casos nuevos, 12 quedaban fuera; se reprodujeron
iguales y hoy quedan 2, que no son un fallo (abajo). Pruebas 19 de `tests/solver.test.js`.
- **Retardo puro con τ = 0.** Devolvía la entrada sin su rango, y un pulso o cientos de cruces detrás de él se perdían sin aviso. Un bloque
  que en algún ajuste deja pasar su entrada es un cable: la prueba 19 compara todos ellos con un cable; agregar ahí los nuevos.
- **Historia de un retardo.** El cúbico entre dos puntos se probaba solo en el medio, donde el error de una curva impar se anula (0,7 % en
  una sinusoide de 1 kHz). Se prueba también en 0,276 del tramo, donde ese error es máximo. Costo medido: nada con una fuente temporal;
  15 % con un retardo de un estado; 50 % en el caso peor visto, 20 retardos en lazo (0,14 s → 0,21 s de cálculo).
- **Derivada de u⁰**: 0 en todas partes, también en u = 0 (daba NaN).
- **Lazos.** Donde el residuo no cambia alrededor del punto de partida se busca un cambio de signo más lejos (`beyond`) antes de decir que no
  hay solución única: `y = min(y + 1, 5)` da 5, `y = 1 + 0,999999999999·y` da 10¹² con el aviso de ganancia casi 1. El mensaje de error
  dice ahora que el lazo también puede estar demasiado cerca de ese caso. Al revés, un residuo que se apaga sin llegar a cero
  (`y = √(1 + y²)`, sin solución) daba un número grande cualquiera: ahora es un error.
- **Encontrado con esquemas al azar, no por la auditoría:** integral → ganancia (o suma) → derivador exacto → zona muerta, saturación u otro
  bloque con umbral cortaba la simulación con un error interno, cuando esa derivada depende solo del tiempo. La derivada leía también los
  operandos que no usa (`needs` en ranges.js).
- **Sin cambio:** la integral de la derivada de un arcotangente de 20 µs tiene un error de 1,4·10⁻⁵ con la tolerancia normal, y baja con
  ella (8·10⁻⁸ con 10⁻⁸): es la precisión pedida, el umbral de 10⁻⁵ es de la auditoría.

**Quinta auditoría, del mismo día** **[F]** (misma IA, sobre 726669d). Tres hallazgos, los tres reproducidos y corregidos; pruebas 20 de
`tests/solver.test.js`. Los 2 casos del arcotangente de la cuarta siguen igual, a propósito.
- **Cuantificador con decimales.** 0,3 con escalones de 0,1 hacia abajo daba 0,2, porque en la máquina 0,3/0,1 es 2,9999999999999996. Un
  cociente a menos de 10⁻¹² de un borde está en el borde y pertenece al escalón de arriba; en «al más cercano», 0,15 da 0,2 y −0,15 da −0,1
  (`edge`, `quantFn`). Valor, curva, rango y detector usan la misma función. Cuando 1/q es entero el resultado es n/(1/q): 0,3, no
  0,30000000000000004. `floor` y `round` escritos en una fórmula siguen siendo los de la máquina.
- **Rango de una división.** Se calculaba a·(1/b), que puede diferir de a/b en la última cifra: detrás de un `floor` era un escalón entero, y
  el cálculo daba 36 756 pasos en vez de 102 buscando la causa. Regla: el rango contiene lo que la operación calcula, hasta la última cifra. La
  prueba 20 lo revisa para todos los operadores y funciones (salvo `mod`); el coseno tenía el mismo defecto.
- **Quiebres detrás de un retardo.** El retardo trasladaba los saltos de su entrada, no los quiebres: un triángulo de 0,3 ms perdía 10⁻⁴ de su
  área en automático y casi toda con RK4 de 1 ms (con aviso). Ahora el cálculo se detiene también en ellos (`corner`, `plan`). Si la
  señal viene de un estado, el cruce que hace el quiebre queda entre dos puntos separados por 10⁻¹³ s: se comparan las pendientes de los tramos de
  antes y de después. Una sola prueba pasaba por suerte con una versión de Node y fallaba con otra; ahora son 40 casos. Dos ecos
  combinados multiplican los quiebres: hay un límite de 20 000 por retardo; después decide el error del paso, como antes.

### 11.3 Tiempo discreto **[F]**

> **Hecho el 24/12/2026 (pedido de Franco), con un cambio respecto de lo previsto abajo: un solo Ts para todo
> el esquema** («no entiendo la idea de un Ts para cada bloque»). `model.sim.Ts` (por defecto 0,1 s; acepta un
> parámetro) se edita en la pestaña Simulation —visible solo si el esquema tiene bloques muestreados— y desde
> el editor de cualquiera de ellos. Varios períodos (multi-frecuencia) quedan para más adelante.
> - Instante k·Ts (`sys.sample`): 1) los retardos y los ruidos toman su valor nuevo, sin leer nada; 2) los
>   bloqueadores leen su entrada, en el orden del esquema (por eso un bloqueador cuenta como salida directa:
>   un lazo bloqueador → suma → bloqueador sin retardo es un lazo algebraico); 3) los retardos leen la suya,
>   para el instante siguiente. Se lee en el instante mismo, no un poco después. En t = 0 no hay paso 1.
> - Un instante de muestreo que coincide con el final de la simulación también se procesa.
> - Δt del resultado: divide Ts (cada instante k·Ts es una muestra); si **todo** es muestreado y no hay
>   estados continuos, Δt = Ts, un punto por instante, sin integrar nada.
> - Señales muestreadas (`signals[].disc`): salidas de los bloques muestreados y de los bloques sin memoria
>   alimentados solo por ellas; se trazan en escalera.
> - «Axe des tracés» (Simulation): tiempo t o **n.º de muestra k = t / Ts**; los cursores leen entonces k y Δk.
> - Errores: `tsbad` (Ts no positivo), `tsmany` (durée / Ts > 200 000).
> - Tests en `tests/newblocks.test.js`: retardo, retardo N y bloqueador de una rampa; acumulador; primer orden
>   discreto contra 1 − aᵏ; integrador con corrección muestreada contra su recurrencia exacta, también con RK4
>   de paso que no divide Ts.


- Cada bloque discreto tiene su período Ts y un desfase. Sus instantes son eventos de tiempo calculados como
  **k·Ts con un contador entero** (no sumando Ts). Varios períodos conviven; el próximo evento es el mínimo.
- En un instante de muestreo: salidas continuas en t_k → bloques discretos en orden topológico → sus salidas
  quedan **fijas hasta el instante siguiente** (bloqueador de orden cero) → actualización de sus estados.
- `z⁻¹` corta un lazo algebraico como un integrador; un bloque discreto con salida directa no lo corta.
- Con Euler o RK4 de paso fijo, el paso también se acorta en los eventos.
- Prueba al llegar los bloques: PI discreto sobre un primer orden contra su solución discreta exacta; con
  Ts → 0, converge al caso continuo.

### 11.4 Métodos

- **Auto** (por defecto): Dormand–Prince 5(4), paso adaptativo, salida densa.
- **RK4** y **Euler explícito**, paso fijo h, para mostrar el efecto del método y del paso. Aviso cuando la
  amplitud crece («Instable : l'amplitude croît · Euler h = 0,1 s»); «Divergence» si explota.
- **Verlet: fuera de la v1** (un método simpléctico necesita separar posiciones y velocidades, cosa que un
  diagrama arbitrario no dice; el bloque Équations d'état podría permitirlo más adelante).
- **Implicite** y rigidez **[F]** (24/12/2026): Radau IIA de 3 etapas, orden 5 (Hairer & Wanner, §IV.8), implícito
  y L-estable, paso adaptativo. Newton simplificado sobre las 3 etapas, matriz I − h·A⊗J factorizada entera (los
  esquemas tienen pocos estados), J por diferencias y conservada mientras Newton converge rápido; curva dentro del
  paso por el polinomio de colocación. La estimación del error no se filtra por segunda vez después de un salto
  (RADAU5 sí lo hace): el transitorio rápido dentro del paso también se dibuja.
  - **Automatique cambia solo**: mide la velocidad más rápida del sistema con las dos últimas etapas de
    Dormand–Prince (h·λ > 2,5 durante 15 pasos, y más de 500 pasos por delante) y pasa a Radau; vuelve al
    explícito cuando h·‖J‖ < 1,5 durante 12 pasos. Un esquema no rígido da el mismo resultado que antes.
  - Convive con eventos, bloques muestreados, retardo puro, lazos algebraicos y barrido. `stats.implicit`: pasos
    implícitos. La pestaña Simulation lo dice («Système raide : …»); la ventana «?» explica los cuatro métodos.
  - Ejemplo `moteur` (motor de corriente continua: L/R = 0,5 ms, mecánica cerca de 1 s).
  - Medido: 1 µs y 1 s en cascada, 10 s simulados: 2 720 143 pasos y 3 s antes, 133 pasos y 4 ms ahora.
  - Tests `tests/stiff.test.js` (28): cascada 1 µs / 1 s, Prothero–Robinson con λ hasta 10⁹, Robertson, Van der Pol
    con ε = 10⁻⁶, rectificador con diodo y capacitor, retardo y bloqueador junto a un bloque de 1 µs.

### 11.5 Linealización y equilibrio

Equilibrio por Newton con jacobiano numérico (si no converge, simular hasta estabilizar). Matriz A por
perturbación de cada estado; valores propios con `eigenvalues(A)`. Alimenta Dynamique, Balayage (§5.7) y la
pestaña Bloc de Équations d'état.

### 11.6 Desempeño

< 20 ms por simulación de un modelo del curso (< 20 estados, 10 s) en un teléfono de gama media; barrido de
20 corridas < 300 ms; un deslizador vuelve a simular en el cuadro siguiente; salida remuestreada en ≥ 1 000
puntos para tracés y exportes.

## 12. Datos, archivos y exportación

- **Modelo**: JSON (bloques, cables con nombre y unidad, parámetros con nombre, tracés, barrido, ajustes).
  Guardado por pestaña en `localStorage`, archivo `.bloquitos.json`, **enlace compartible + QR** (`share.js`).
- **Informe en PDF** (`js/report.js`, 29/12/2026, pedido por Franco: «un PDF lindo, muy lindo, que el estudiante lo puede bajar y le
- **Informe para entregar** (`js/paper.js`, 29/12/2026, pedido por Franco para recibir el PDF como *devoir*): «Informe (PDF)» abre
  primero una ventana con fondo difuminado y tres casillas, desmarcadas al principio (sin marcar ninguna sale el informe de siempre):
  **Título y nombres** (van en el recuadro de la primera página; el nombre del esquema pasa debajo), **Notas** (primero se llamó «Respuestas y notas»; Franco, 29/12: «no me gusta que el punto de las notas en el pdf se llame Respuestas»; texto
  propio, después de las curvas) y **Varios esquemas** (pestañas abiertas a elegir; cada una empieza en su página con su recuadro y
  su QR, las figuras y las páginas se numeran de corrido y las respuestas van al final, en páginas propias). El **QR va dentro del
  recuadro** del título (Franco: «no me gusta que el qr code esté fuera del recuadro»).
  Pedido el mismo día: un botón de **ortografía** que deja elegir el idioma (Français, English, Español, o no revisar; es el
  corrector del navegador, con el atributo `lang` de la hoja: subraya solo si ese idioma está en los ajustes del navegador; se
  guarda en `paper.spell`) e **imágenes** (botón «Imagen», pegar del portapapeles o arrastrar; se achican a 1400 px como
  máximo y se guardan dentro del texto como PNG o JPEG; al tocar una imagen aparece su barra: izquierda, centrada, derecha,
  ancho de 10 a 100 % y borrar; tope de unos 3 millones de caracteres de imágenes por esquema, porque el navegador guarda
  unos 5 en total, y se avisa si no queda lugar).
  El **editor de respuestas** (Franco rechazó la primera idea de campos de texto numerados: «no parece muy cómodo para escribir»)
  es una hoja con la letra del informe: Título, Subtítulo, Texto, negrita, cursiva, listas, **recuadros con color de fondo**
  (seis colores claros; Enter en un renglón vacío sale del recuadro) y **ecuaciones en el texto o centradas**. La ecuación se arma
  con botones que dejan casillas para llenar («una especie de MathType bien pedagógico»: cada botón tiene dibujo, nombre y un
  consejo), con las señales y los parámetros del esquema ya escritos, o en LaTeX (casilla «LaTeX», o `$…$` y `$$…$$` tecleados en
  el texto). El editor de ecuaciones es MathLive (`js/vendor/mathlive`, se carga al abrir el editor; sin él, se escribe en LaTeX).
  **Guardado:** todo queda en el esquema (`model.paper`), o sea en el navegador con las pestañas y en el archivo `.json`; no va en
  el enlace, ni en el QR, ni en el texto para una IA, para que los nombres no circulen con el esquema. Deshacer en el esquema no
  toca lo escrito. El texto se guarda como un HTML mínimo y se reconstruye al abrir un archivo (`paper.sane`): solo títulos,
  párrafos, listas, recuadros y ecuaciones.
  sirve para analizar»): páginas A4 con el esquema, los parámetros y sus valores (con la fórmula de los calculados), los ajustes de
  cada bloque, la simulación, las notas y las curvas: las elegidas en las gráficas, a todo el ancho y con una tabla de inicio, mínimo,
  máximo y final; el plano de fase solo si se eligieron sus ejes (Franco, 29/12: la app no puede saber qué pareja tiene sentido); todas las demás señales con nombre, de a dos; las constantes, escritas. Con un
  barrido, una curva por valor. Tiene el aspecto de los policopiés del curso: Palatino en el texto y en las ecuaciones (TeX Gyre
  Pagella, `js/vendor/pagella`; KaTeX con esas letras), títulos azul marino numerados, figuras numeradas, tablas de tres líneas. Los
  ajustes se leen de los editores de los bloques (`panel.blockFields`): un bloque nuevo entra solo. En la computadora se abre la
  impresión del navegador («Guardar como PDF», vectorial); en teléfono y tableta se hace el archivo y va al menú de compartir.
  Junto al título, un **código QR** y la palabra «Enlace» con el vínculo (pedido de Franco: sin la dirección a la vista). El enlace
  lleva el esquema entero. El QR lo lleva abreviado (`app.shorten`, código `d…` en cifras), sin las notas, que ya están impresas:
  unos 65 a 100 módulos de lado en vez de 133 a 177, legible en papel; si pasa de 125 no se pone.
- **Corrector propio (30/12).** Franco: «ortografía: no funciona ni en chrome ni en firefox». El corrector del navegador
  sigue los idiomas del navegador, no el elegido en la app. Ahora la app trae el suyo (`js/spell.js`): Hunspell en WebAssembly
  (0,7 MB) y un diccionario por idioma (es 0,9 MB, en 0,6 MB, fr 1,4 MB), que se bajan al abrir las notas y quedan guardados
  para usar sin conexión. Las palabras desconocidas se subrayan con la API de resaltado de CSS (el texto no se toca; el PDF
  no lleva marcas). Un toque sobre una palabra subrayada lista hasta cinco correcciones y «Ignorar» (solo durante la visita) y «Agregar al diccionario» (se
  recuerda en el navegador, clave `bq.spell.ok`). No se marcan nombres pegados a cifras (x2), siglas cortas ni ecuaciones.
  En un navegador sin esa API (Firefox anterior a 140, Safari anterior a 17.2) queda el corrector del navegador.
- **Deshacer y rehacer en las Notas (30/12).** Franco: «falta un botón de control Z y control Y para rehacer en el editor
  (botones y atajos)». Los botones ↶ ↷ existían, pero Ctrl+Z dentro de las Notas deshacía el esquema de atrás (el atajo
  general de la app se quedaba con la tecla), y en pantalla angosta el botón ↶ quedaba tapado por el ícono √x de «Ecuación».
  Ahora el editor tiene su propio historial (hasta 200 pasos: texto, ecuaciones, recuadros, imágenes), con Ctrl+Z, Ctrl+Y o
  Ctrl+Mayús+Z y los dos botones, grises cuando no hay nada que hacer. Con una ventana abierta, el atajo general no actúa.
- **Voz de la guía (30/12).** Franco eligió las voces en el hilo de las voces: «francés: voz 2, inglés: voz 2, español: voz 1,
  las tres, voz femenina». Hechas con Supertonic 3 (sherpa-onnx), 26 MP3 por idioma en `audio/demo/<idioma>/<paso>.mp3`
  (mono, 64 kbit/s; fr 157 s, en 143 s, es 173 s). Si cambia una frase, se rehace solo ese paso con la misma voz, y luego
  `node tools/demo-voice.js`. `tools/demo-voice-gen.py` (Kokoro) queda como referencia vieja.
- **Bloque Stop (30/12).** Franco: «los límites sirven, por ejemplo, para parar una simulación, no? ahora me doy cuenta que
  falta un bloque stop». Familia Operaciones, una entrada y ninguna salida (el primer bloque sin salida): detiene la
  simulación en el instante exacto en que la entrada supera el límite (o baja de él, a elección); el límite es un número, un
  parámetro o una expresión. Es un evento de estado como los demás (`cx.zc` con dirección; el manejador pone `c.halt`), y el
  resultado lleva `res.stopped = { t, block }`. La píldora dice «Detenida en t = … s (bloque Stop)» y la pestaña Simulación
  tiene una fila que lleva al bloque. Si la condición ya se cumple en t = 0, no se simula nada. No es un error: el punto
  queda verde, y el bloque Stop que cortó se dibuja en rojo (pedido de Franco). Los gráficos conservan el eje hasta la duración pedida, así se ve que la simulación se cortó antes.
- **Pantalla completa (30/12).** Franco: en Firefox el diálogo de impresión sale cortado en una esquina si la app está en
  pantalla completa; y Escape, al cancelar un cable, salía de la pantalla completa. Ahora el informe sale primero de la
  pantalla completa y después imprime (`fs.leave()`). Mientras se coloca un bloque o se traza un cable, `fullscreen.js`
  retiene Escape con la API Keyboard Lock (Chrome, Edge): cancela el trazo y la pantalla sigue completa. Donde esa API no
  existe, el navegador sale igual: el trazo se cancela y el clic siguiente vuelve a pantalla completa. Otra forma de
  cancelar un cable, en todos los navegadores: clic derecho.
- **CSV** (`js/csv.js`): todas las señales, nombre y unidad en el encabezado. Con un barrido **[F]** (25/12/2026):
  todas las curvas de todas las corridas, una sola columna de tiempo, y cada columna con el valor del parámetro en
  su nombre: `k = 10 N/m.x [m]`. unditas lee lo que va antes del punto como un objeto, así que cada valor del
  barrido es un objeto con sus señales (`x`, `v`…). El punto decimal (`k = 2.5`) no corta; un punto en la unidad se
  escribe `·`, y una unidad que no termina en letra va entre paréntesis (`D = 50 (%)`). Se usa el punto y no
  «|» porque con «|» unditas elige solo de qué lado está el objeto, y agrupaba por señal cuando había más corridas
  que señales. Una corrida que se cortó deja celdas vacías; si se barre el período de muestreo, van todos los
  instantes y cada corrida llena los suyos. El archivo se llama `<esquema>_<parámetro>.csv`.
- **`.mat`** (formato que leen unditas y `read_mat.py`, a partir de `guide-om-result.js`), unidad entre
  corchetes en la descripción; con barrido, la corrida resaltada.
- **«Ouvrir dans unditas»** **[F]** (26/12/2026, pedido de Franco: «abrir en unditas las curvas, con un solo
  botón»; `js/unditas.js`): en la pestaña Simulation y en el menú. Las curvas se abren en unditas.com sin
  descargar ni elegir ningún archivo: es **el mismo CSV** que «Exporter les courbes», con el mismo nombre, así que
  el resultado es el de cargarlo a mano (nombres, unidades, un objeto por valor del barrido). Va de pestaña a
  pestaña con `postMessage`: no pasa por ningún servidor ni queda en ninguna dirección. Apretar otra vez después
  de cambiar la simulación no pierde nada: se reutiliza la pestaña `unditas` sin recargar su página (por eso
  nunca se le da una dirección a una pestaña que ya existe) y unditas abre el archivo nuevo al lado, como
  `nombre (2).csv`. unditas solo escucha a `ferrucci-lab.com`; Bloquitos solo a `www.unditas.com` y a la pestaña
  que abrió. El archivo queda pendiente hasta que unditas dice «loaded» y se manda en cada «ready» (su página
  puede recargarse sola, y un teléfono puede dormir esta pestaña). Si unditas no responde en 20 s, si el navegador
  no abre la pestaña o si unditas no puede abrir el archivo, una ventana lo dice y ofrece el CSV como antes.
  Los mensajes y el lado de unditas: `docs/open-from-another-app.md` en `timeseries-explorer`. Sin probar en un
  iPhone real: Safari puede dormir la pestaña de Bloquitos en cuanto unditas pasa al frente.
  **Una sola pestaña de unditas para Bloquitos y el simulador de circuitos** (30/12/2026, pedido de Franco: «¿no
  podemos hacer que verifiquen si no hay una instancia en otra pestaña?»): un navegador solo deja encontrar una
  pestaña desde la página que la abrió, así que esa página queda anotada (`localStorage`) y la otra le pregunta por
  `BroadcastChannel`; si responde, hace de intermediaria. Si no responde en 0,4 s (se cerró, o el navegador la
  durmió), se abre una pestaña nueva. Límites: un unditas abierto a mano no se detecta, y el navegador no permite
  traer al frente la pestaña desde la otra app (comprobado en Chromium): una ventana dice dónde están las curvas.

## 13. Validación

- **Tests numéricos** (`node`, como `circuit-simulator/tests/`):
  - compilación: orden, lazo algebraico, puerto sin conectar, nombre de parámetro inexistente, tamaños de
    matrices;
  - integradores contra soluciones exactas (exponencial, oscilador armónico, 2.º orden amortiguado);
  - eventos: termostato con conmutaciones analíticas (± 1e-4 s); pelota que rebota (altura de los primeros
    rebotes, detección de Zeno); frotamiento seco (instante de adherencia de una masa frenada);
  - Équations d'état ≡ el mismo modelo en bloques, y modo lineal ≡ modo no lineal para un sistema lineal;
  - unidades: analizador (§7.2), propagación y avisos (§7.4);
  - magnitudes del barrido: D y Tp de un 2.º orden dentro de 0,5 % de la teoría con Auto;
  - valores propios contra el cálculo analítico.
- **Solución de referencia** para los modelos no lineales sin solución analítica (péndulo, rail incliné,
  saturación magnética): **[D]** `scipy.integrate.solve_ivp` con tolerancias muy estrictas en un script
  Python de los tests (CI con Python), o el mismo motor con tolerancias 10⁻¹². Error máximo ≤ 1e-3 del rango.
- **`tests/layout.check.js`** propio: cada pantalla en teléfono, tableta y escritorio, tres idiomas.
- **Publicación**: un paso en `deploy-pages.yml`; una falla bloquea la publicación.

## 14. Fases de implementación

Cada fase: tests al día, layout check, README al día, merge a `main`.

| Fase | Contenido | Terminado cuando | Para |
|---|---|---|---|
| 0 | Carpeta `bloquitos/`, módulos reutilizados (§4), tarjeta en el `index.html` de la raíz, paso de CI | abre en las tres pantallas y los tres idiomas; layout check pasa | — |
| 1 | Editor, compilación, **bucle de eventos** (§11.2), Auto / RK4 / Euler, Sources, Opérations, Intégrateur, **parámetros con nombre** (§6: el texto como modelo, vista Liste), estilo Temporel, tracé Temporel, reproductor, chip Valeurs, guardado | masse-ressort armado desde cero en un teléfono; coincide con la solución analítica; lazo algebraico señalado; los flancos de un Créneau caen exactos | 28/01 |
| 2 | Tracé Phase (campo, toque, flechas), pestañas Bloc, Paramètres y Simulation con Dynamique, **catálogo y buscador de unidades** (§7.1–7.3), **vista Texte** de Paramètres (§6.1–6.3) | valores propios = analíticos; el buscador encuentra «pression», «ohm», «W/(m²·K)»; el texto del mockup pegado en Texte da los mismos valores que la Liste; un test por cada error de §6.3 | 28/01 |
| 3 | No lineales (§8, §10) con sus eventos, Fonction, característica con punto de funcionamiento, ejemplos del curso | tests de eventos de §13; referencias de los ejemplos no lineales dentro de la tolerancia | 01/02 – 08/02 |
| 4 | **Équations d'état** (dos modos), barrido completo, tracé Balayage | Équations d'état ≡ bloques; D y Tp del barrido dentro de 0,5 % | 23/02 |
| 5 | Propagación de unidades y avisos (§7.4), estilos DIN y Laplace, CSV, `.mat`, enlace y QR | `.mat` abre en unditas y `read_mat.py`; una suma N + m da el aviso | 02/03 |
| 6 | Visita guiada, ejemplos por tema, quiz opcional | capítulos en los tres idiomas | — |

Después del curso: bloques discretos y PID discreto, cables vectoriales, subsistemas, Fonction de transfert,
barrido de dos parámetros, Verlet, 3D. («Ouvrir dans unditas» está hecho: §12.)

## 15. Decisiones de Franco y lo que queda abierto

Decidido el 14/12/2026 **[F]**: los doce puntos de §1; mockup v1 aprobado, v2 con el barrido centralizado.
Decidido el 15/12/2026 **[F]**: la pestaña Paramètres tiene las dos vistas, Texte y Liste; el texto es la
referencia y la Liste una vista (§6.1). Letras griegas como nombres, escritas con el botón αβ o por su
nombre en el autocompletado (§6.2–6.3).

Abierto (con valor por defecto, no bloquea):

1. **Sesión del 18/01**: la progresión dice «Modelica (texte)». Sin Modelica, su equivalente natural es el
   **bloque Équations d'état** (escribir el modelo como texto). Si se usa el 18/01, ese bloque pasa a la
   fase 1. Por defecto: el 18/01 en papel, y el bloque en la fase 4.
2. **Respaldo en esta primera edición**: sin OMEdit, si Bloquitos falla el 28/01 no hay plan B. Por defecto:
   ensayo completo de la sesión del 28/01 en un teléfono y en las PC de la sala la semana anterior.
3. Valores sobre los cables: chip «Valeurs», encendido por defecto.
4. Bloque «Afficheur»: no en la v1.
5. Reproductor en computadora: dentro del panel.
6. Orientación de los bloques: rotación por cuartos de vuelta y espejo.
7. Tema por defecto: claro.
8. Barrido de dos parámetros: no en la v1. Máximo de corridas: 20.
9. (Resuelto **[F]**: Frottement con dos entradas, v y F_m, explicado en la pestaña Bloc; §10.3.)
10. Dominio propio (bloquitos.com, no verificado); la v1 vive en ferrucci-lab.com/bloquitos/.
11. Unidades: un error de homogeneidad avisa y no bloquea la simulación.
12. Paramètres, vista por defecto: Liste en el teléfono, Texte en la computadora; la app recuerda la última
    elegida.
13. Orden de las líneas del texto: libre, como una hoja de cálculo (no de arriba abajo como un script MATLAB).
14. Separador decimal: punto en el texto (como en MATLAB y la calculadora); coma en el resto de la interfaz en
    francés (Liste, diagrama, tracés). Los campos de la Liste aceptan los dos.
15. Barrido: se configura fuera del texto (⇄ en el margen o en la Liste), no con una sintaxis del tipo
    `c = 4 [N·s/m] ⇄ 1:16`.
16. (Resuelto **[F]**: letras griegas como nombres, con el botón αβ y el autocompletado por el nombre; §6.2–6.3.)
17. Nombres de las funciones de f(t): `step` y `ramp` (como unditas; en inglés, como `sin`), no `echelon` ni
    `rampe`.
18. Impulsion y f(t) entran en la v1 (§8.1).
19. La entrada se dibuja siempre con la respuesta, en punteado y con su eje (§8.1).
20. Sumador: la salida queda fija a la derecha (no se mueve alrededor del círculo).
21. Cruces de cables sin conexión: sin puente por defecto; opción «ponts aux croisements» en ⚙.
22. Sumador circular: siete entradas como máximo; con más, rectángulo.

## 16. Estado de la v1 (22/12/2026, con los cambios pedidos por Franco esa misma noche)

La app está en `electronics/bloquitos/` (https://ferrucci-lab.com/bloquitos/). Se hizo de una vez, sin pasar
por las fases del §14: lo que sigue reemplaza la columna «Terminado cuando» de esa tabla. Después de probarla,
Franco pidió 16 cambios y, una vez publicados, otras tandas la misma noche **[F]**; están incorporados y marcados abajo con
«(pedido tras la prueba)».

### 16.1 Hecho

- **Colocar bloques** (pedido tras la prueba, como en circuit-simulator): un toque en la paleta elige el bloque,
  que sigue al puntero; un clic o un toque en el esquema lo coloca ahí. **R** lo gira (cuartos de vuelta) y **F**
  lo voltea, antes o después de colocarlo (también ⟳ y ⇋ en la barra del esquema). Arrastrarlo fuera de la
  paleta lo coloca al soltar.
- **Cables dibujados por el usuario** (pedido tras la prueba): se arrastra desde una salida hasta una entrada;
  soltar en el camino hace un codo ahí y el cable sigue, clic a clic. **Arrastrar desde cualquier punto de un
  cable** (no seleccionado) saca una derivación de la misma señal. Un toque en una salida y otro en un bloque
  también conecta, con los codos elegidos por la app. Un cable seleccionado se mueve segmento a segmento; ↺ le
  devuelve el trazado automático. Los extremos siguen a los bloques; los codos quedan donde el usuario los puso.
  Modelo: `w.via = [x, y, x, …]` (cahier §12), en lugar de `mx` / `my`.
- **Resto del editor** (§5.4): sumador que recibe una entrada nueva al soltar un cable sobre él, «−» automático
  cuando el cable cierra un lazo, signo que cambia con un toque, entradas del sumador circular arrastrables de
  a 45°, sumador rectangular, selección múltiple, duplicar, Supr, flechas, Ctrl+C / X / V con los parámetros que
  los bloques usan, una sola historia (Ctrl+Z, Ctrl+Y) por esquema. **La rueda del ratón hace zoom** alrededor
  del puntero, como en circuit-simulator (en un touchpad, dos dedos mueven la vista y el pellizco hace zoom);
  botón derecho o central: mover la vista; **doble clic o doble toque en el fondo: todo el esquema** (pedidos
  tras la prueba; el «Mayús + rueda» de la primera tanda se quitó a pedido de Franco).
- **Pestañas de esquemas** (pedido tras la prueba, como en circuit-simulator): varios esquemas abiertos, cada
  uno con su historia y su vista; «+», doble clic para renombrar, × para cerrar; un ejemplo, un archivo o un
  enlace se abre en una pestaña nueva si la actual no está vacía. Guardadas en el navegador.
- **Menú** (pedido tras la prueba): un solo botón ☰ Menu, a la derecha del todo (ejemplos, nuevo, abrir,
  guardar, renombrar, compartir, CSV, estilo, nombres y valores).
- **Bloques**: Sources (échelon, constante, rampe, sinus, créneau, trapèze, impulsion, formule; «Un seul
  cycle»; vista previa; instantes donde se detiene el solver; fórmula equivalente y «Modifier comme formule»),
  Sommateur, Gain, Produit, Division, Fonction (1 a 4 entradas; con una entrada muestra su curva y = f(u)),
  Si / Sinon (§8 quinquies),
  Détecteur de seuil, Commutateur, Intégrateur (limitado, con remise sur événement), Équations d'état
  (ecuaciones y matrices), Saturation, Zone morte, Relais à hystérésis, Frottement sec (dos entradas), Table
  1D, Signe, Valeur absolue, Min / Max. Los no lineales muestran su característica con el camino recorrido y
  el punto de funcionamiento.
- **Paramètres** (§6): vistas Texte y Liste del mismo texto, unidades entre corchetes con verificación de
  dimensión, líneas calculadas, matrices, errores con corrección propuesta, margen con valores, letras griegas
  (botón αβ y autocompletado por nombre), autocompletado de unidades, Alt + arrastrar sobre un número,
  **deslizadores de resorte** como en circuit-simulator (§5.8; pedido tras la prueba, en lugar de los de
  graduaciones imantadas), **barrido** (plage o liste, log, hasta 20 corridas) con deslizador de la curva
  resaltada. Tras la prueba: el panel ya no reconstruye el control que se está usando, el barrido tiene una
  tarjeta cerrada con «Arrêter» en su encabezado, y su signo son unos ejes con tres curvas. **La vista Liste
  edita todo** (pedido: «en modo lista casi nada funciona»): el nombre (un clic sobre él; el nombre nuevo
  reemplaza al anterior en las demás líneas, en los bloques y en el barrido), la descripción, el valor (un
  número, o una expresión: la línea pasa a ser calculada), la expresión de una línea calculada, la unidad
  (vaciar el campo la quita), y cada línea se borra con su ✕ (Ctrl+Z la devuelve). Una línea con error se
  corrige ahí mismo. «Ajouter un paramètre» deja el nombre listo para escribir. En la vista Texte, un rango de
  barrido largo ya no empuja el botón de su línea fuera del margen.
- **Unidades** (§7.1–7.3): catálogo por dominio, unidades compuestas y prefijos, buscador en tres idiomas.
- **Tracés**: dos vistas. Temps (un gráfico por unidad, hasta tres; **lado a lado** cuando la franja es ancha,
  uno bajo otro si no; con la animación encendida, clic = instante mostrado) y Plan de phase (campo de
  vectores y clic = nueva trayectoria cuando el sistema tiene dos estados sin modos discretos; equilibrio;
  punto que se mueve; sin leyenda, pedido). Gestos: skill `plot-interactions`; los avisos propios de Plotly
  («Double-click to zoom back out») están apagados.
  Tras la prueba: cuando el esquema cambia (bloques o cables) y no se puede simular, **las curvas viejas ya no
  se muestran** (solo se conservan, atenuadas, mientras se escribe un valor). **Cerrar todas las curvas deja el
  gráfico vacío**, con un botón «+ signal» (antes volvía la elección automática y reaparecían curvas).
  **La vista Mesures / Balayage se quitó** (23/12, a pedido de Franco: «Borrar mesure»). Mostraba dépassement,
  temps de réponse à 5 %, valeur finale, pseudo-période y máximo, medidos sobre una curva y comparados con las
  fórmulas del 2.º orden, y esas medidas contra el parámetro barrido. Solo tenía sentido para la respuesta a
  un escalón de un sistema lineal de 2.º orden que llega a su régimen permanente; en los demás casos (resorte
  no lineal, simulación demasiado corta) confundía. Un barrido se lee ahora en Temps y en Plan de phase, con
  el deslizador de la curva resaltada. El motor conserva `metrics` y `theory2` (y sus tests), sin uso en la
  interfaz, por si la vista vuelve acotada a ese caso.
- **Disposición** (pedido tras la prueba; segunda versión, la primera con pestañitas flotantes confundía): tres
  botones **en el encabezado, siempre en el mismo lugar**, junto a pantalla completa: tracés bajo el esquema,
  tracés al costado del esquema, panel. Cada uno es un dibujito de la ventana, ancho y en color: la parte que
  representa va **rellena** (azul los tracés, violeta el panel) cuando se ve y solo **punteada** cuando está
  oculta; volver a apretarlo oculta (los tracés ocultos no aparecen en ningún otro lado). Bajo el esquema los
  gráficos van lado a lado; al costado, uno bajo otro con el tiempo alineado. El borde entre esquema y tracés
  se arrastra. En la barra de los tracés queda un solo botón, **agrandar** (cubren el esquema; el mismo botón o
  Esc los devuelve). En pantallas de menos de 1100 px los tracés son una pestaña del panel y solo queda el
  botón del panel. Las pestañas del panel (Bloc, Paramètres, Simulation) ocupan todo su ancho.
- **Doble clic o doble toque en un bloque**: abre sus propiedades (pestaña Bloc; el panel vuelve si estaba
  oculto; con ratón, el primer campo queda listo para escribir) (pedido tras la prueba).
- **Teléfono: tocar un bloque solo lo selecciona** (pedido, 25/12): el panel inferior ya no sube solo, y si está
  abierto en otra pestaña (Tracés, Paramètres) se queda en ella. Los ajustes se abren con **«⚙ Réglages»**, primer
  botón de la barra azul del bloque, o con un doble toque; el bloque queda a la vista por encima del panel. En el
  teléfono los demás botones de esa barra son solo su signo, así entra entera (antes «Supprimer» quedaba cortado).
  En tableta acostada y computadora, el panel está al costado y no cambia nada.
- **Barra de animación** (⟲ ▶, instante mostrado) **oculta por defecto**: se enciende con la casilla
  «Animation» de la barra de los tracés o en el menú. Sin ella, el esquema y los gráficos muestran el final de
  la corrida. Con un barrido queda a la vista el deslizador de la curva resaltada (pedido tras la prueba).
- **Plano de fase animado, con las opciones de unditas** (pedido tras la prueba), en la barra de animación:
  **Complet** (toda la trayectoria en gris; apagado, la parte por recorrer no se dibuja y los ejes no se
  mueven), **Trace** (la parte recorrida, en color), **x→** (vector de estado desde el origen), **dx/dt**
  (vector derivada, de largo fijo en pantalla) y **Zoom** (la vista sigue al punto y se cierra cuando se
  acerca al equilibrio, o al origen si no hay equilibrio; el campo de vectores no se dibuja en ese modo).
- **Paleta** (pedidos tras la prueba): los nombres largos de los bloques van en dos líneas; las cuatro
  familias van **de a dos** (2 × 2), lo que deja más lugar a los bloques; la franja tiene **su propia barra de
  desplazamiento, siempre visible** cuando hay bloques fuera de la vista (Firefox y Edge esconden la suya, y
  no quedaba señal de que la franja seguía a la derecha): se arrastra, y la rueda sobre la franja también
  la mueve.
- **Botón derecho** (pedido): el menú del navegador ya no aparece en ningún lugar de la app, salvo en los
  campos de texto (copiar, pegar). Sobre la pestaña de un esquema abre un menú propio: Renommer, Dupliquer,
  Vider, Fermer, Fermer les autres, Tout fermer (los dos últimos preguntan antes si se perdería un esquema).
  *Vider* (2/1/2027, pedido) vacía ese esquema solo, previa confirmación, y Deshacer recupera todo, también el
  informe y las ecuaciones (`app.emptyTab`).
- **Bloque Fonction** (pedido): en lugar de una línea de ejemplos, un botón abre una ventana con todo lo que
  una expresión puede contener (variables, operadores, constantes, las 24 funciones con una frase cada una,
  ejemplos); un clic en una línea la escribe en el campo, en el lugar del cursor (una función envuelve lo
  que estaba seleccionado).
- **Simulation**: durée, Automatique (Dormand–Prince con eventos, e implícito si el sistema es rígido), Implicite (Radau), RK4, Euler, tarjeta Dynamique
  (linealización, A, valores propios, ω₀, ξ, τ), **plegada por defecto** (pedido). Un **«?»** junto a
  «Méthode» y a «Dernier calcul» abre una ventana que explica, para quien no los conoce, qué son los pasos y
  los eventos, los tres métodos con sus ventajas e inconvenientes, y el paso de muestreo (pedido). Las notas
  de la pestaña quedaron en una frase simple (la de «como OpenModelica» no le decía nada a un estudiante). **Resultados muestreados a paso constante, como OpenModelica**
  (pedido tras la prueba, para poder calcular una FFT): solo quedan los instantes k·Δt, con Δt = durée / 2000
  por defecto o el «Pas d'échantillonnage Δt» que se escriba (entre 10 y 200 000 puntos); en un instante donde
  algo salta, la muestra es el valor después del salto. El solver sigue deteniéndose exactamente en cada
  discontinuidad; los instantes de los eventos quedan aparte. El CSV sale con ese mismo Δt.
- **Archivos**: guardado automático en el navegador, `.bloquitos.json`, enlace compartible con QR, CSV (con
  barrido, todas las curvas, un objeto de unditas por valor), «Ouvrir dans unditas» (ese mismo CSV, abierto en unditas.com con un clic). `?ex=pendule` abre un ejemplo; `?tab=plots` una pestaña del panel; `?plot=phase` el
  plano de fase; `?lang=es` un idioma.
- **Estilos** Temporel, Laplace y DIN; claro / oscuro; FR · EN · ES; pantalla completa; sin conexión después
  de la primera visita (service worker).
- **Ejemplos**: masse-ressort-amortisseur, circuit RC, Équations d'état en dos escrituras, pendule,
  thermostat, frottement sec, **ressort à butée** (resorte no lineal F = k·(2·xmax/π)·tan(π·x/(2·xmax)): su
  rigidez crece y el alargamiento nunca pasa de xmax), **deux masses, trois ressorts** (dos paredes, fuerza en
  la primera masa, rozamiento viscoso c1 y c2 para que se detenga, en bloques) (los dos pedidos tras la prueba), deux masses couplées (ecuaciones).
- **Ejemplos por tema** (pedido, 25/12, como en circuit-simulator): la ventana tiene un menú de siete temas a la
  izquierda (en el teléfono, una fila que se desliza): Mécanique, Électrique, Thermique, Fluides, Filtres et
  signaux, Régulation, Équations. Se abre en el último tema usado. Lista: `BQ.examples.topics` en `js/examples.js`;
  un test exige que cada ejemplo esté en un tema y en uno solo. Diez ejemplos nuevos (27 en total):
  `cafe`, `maison` (aire y paredes, cuatro días), `communicants`, `reservoir` (Torricelli), `niveau` (bomba
  limitada), `passebas`, `passebas2` (factor Q), `passebande` (armónicos de una cuadrada), `pi`, `proies`
  (Lotka–Volterra). Cada uno comparado con su solución conocida en `tests/examples.test.js`.
  **No se agregan los sistemas de los ejercicios del curso** (bouilloire, barre chauffée, système thermique ouvert,
  rail incliné, RLC à saturation): la app no debe dar su solución.
- **Ronda del 23/12/2026, 10:47–10:54** (pedidos de Franco tras la prueba):
  - *Pellizco sobre un tracé*: en el trackpad (Ctrl + rueda) hace zoom de ese tracé alrededor del puntero, en
    los dos ejes, y la página ya no se agranda; los tracés temporales siguen con la x enlazada. Está en
    `plots.js` (`pinchZoom`), no en el módulo compartido `plot-interactions.js`, que ya trata el pellizco con
    dos dedos en pantalla táctil. La rueda sola sigue sin hacer zoom sobre un tracé.
  - **Zoom de la página bloqueado en teléfono y tableta** (pedido, 24/12): dos dedos sobre el encabezado, la
    paleta, el panel o una ventana hacían zoom de toda la página, y volver al tamaño natural era difícil. Ahora
    dos dedos solo hacen zoom del esquema y de los tracés; en el resto no hacen nada, y el doble toque tampoco.
    Tres guardas (`css/style.css`: `html{touch-action:pan-x pan-y}`; `js/nozoom.js`: eventos `gesturestart` /
    `gesturechange` de Safari y `touchmove` con dos dedos). Si la página llega igual a estar ampliada (ajuste
    del navegador), se deja libre para poder volver. El pellizco del trackpad y Ctrl + rueda en una computadora
    no cambian. Contradice a propósito la regla común «no bloquear el zoom»: decisión de Franco para esta app.
  - *Puntos de salida de los bloques*: radio 3,1 en vez de 4,2.
  - *Équations d'état*: vista **Champs** (§9.1); un bloque vacío ya no muestra un error en rojo sino una
    tarjeta «Le bloc est vide» con el botón «Écrire un exemple»; en la vista Texte, la guía es una tabla con una
    fila por tipo de línea, en vez de un párrafo. El segundo modo se llama **«Système linéaire (A, B, C, D)»**
    y cada modo tiene una frase que dice qué es (caso general / ẋ = A·x + B·u, y = C·x + D·u).
  - *Paramètres, vista Texte*: una sola ayuda, la del botón «?» (31/12: antes había otra bajo una línea vacía, y
    eran dos). Muestra la línea de ejemplo `m = 2 [kg]  % masse` y cada parte con su nombre (nombre, valor,
    unidad, comentario); debajo, lo demás que se puede escribir (cálculo, matriz, título, subíndice, letra
    griega, funciones). Una línea vacía o un título no muestran ninguna tarjeta.
  - *Barra de los tracés*: botón **✕** junto al de agrandar; se vuelven a mostrar con los botones del encabezado.
  - *Iconos «+», deshacer y rehacer*: dibujados (SVG) en vez de caracteres de la fuente, que quedaban un poco
    por debajo del centro del botón.
- **La vista sigue a lo que se arrastra** (pedido, 23/12): al llevar un cable, un bloque, un tramo o el
  rectángulo de selección a menos de 36 px de un borde del lienzo, el esquema se desplaza hacia ese lado (más
  rápido cuanto más cerca del borde; nada antes de 0,18 s, para que cruzar el borde camino a la paleta no mueva
  nada). También con el cable o el bloque que sigue al ratón sin botón. `edgeTick` en `editor.js`.
- **Un cable seleccionado se modifica por cualquier tramo o codo** (pedido, 23/12): antes solo se movían los
  tramos entre dos codos, y un cable de un solo codo no tenía ninguno. Ahora el primer y el último tramo
  también se arrastran: como están atados a su puerto, al tirar de uno se agrega un escalón (dos codos más, un
  tramo corto queda en el puerto). Los codos muestran un punto y se arrastran (mueven sus dos tramos). Un
  escalón devuelto a su línea desaparece al soltar. `grabSeg`, `corners`, `tidyVia` en `editor.js`.
- **«Simplifier» un cable** (pedido, 23/12: «mirá el quilombo que se armó, no sé cómo volverlo limpio»): botón
  en la barra del cable seleccionado, junto a «↺ Automatique», visible solo cuando hay algo que quitar. Saca
  una y otra vez el tramo más corto entre dos codos (los dos tramos vecinos pasan a ser uno, donde estaba el
  más largo), mientras el cable no pase a cruzar un bloque que rodeaba: un escalón hecho para esquivar un
  bloque queda, los que dejó el tanteo se van. `simplerVia` en `editor.js`.
- **Lista de parámetros** (pedidos, 23/12): el deslizador va **bajo su línea**, a todo el ancho, siempre que el
  panel mide menos de 600 px (su ancho habitual; antes solo bajo 400 px, y quedaba de 50 px); y el campo
  **unidad** abre el mismo buscador de unidades que el editor de un bloque (dominios, búsqueda por nombre,
  un clic la escribe).
- **La derivada de un estado como salida** (pedido, 23/12: «en una representación de estados las derivadas
  están accesibles»): en las salidas del bloque Équations d'état se puede pedir `x'` (o `dx/dt`); es el segundo
  miembro de la ecuación de x, se puede trazar y cablear. Si esa ecuación usa una entrada, la salida depende de
  la entrada al instante (un lazo sin integrador se señala como lazo algebraico). Las entradas son escalares:
  no hay señales vectoriales (los corchetes tras un nombre son su unidad); el texto de ayuda lo dice.
- **Subíndices en los nombres** (decidido con Franco, 23/12): lo que sigue al primer guion bajo de un nombre se
  muestra como subíndice (`P_thermal` → P con «thermal» abajo, como en LaTeX); los números al final siguen sin
  necesitar guion (`x1`). Más guiones bajos separan índices (`x_i_j` → «i,j»); una prima final queda en la
  línea (`v_1'`). Solo cambia cómo se muestra: en las expresiones, los archivos y el CSV el nombre sigue siendo
  `P_thermal`, y al renombrar se ve tal como se escribe. Vale para parámetros, señales, estados y entradas, en
  el esquema, el panel y los tracés (leyenda, ejes, chips). En `draw.js`: `nameHTML` (página y Plotly,
  `<sub>`), `nameSVG` (esquema; tspan desplazado con `dy`, porque Firefox no dibuja `baseline-shift`) y
  `dispName` (texto plano de tooltips y mensajes: ahí solo los dígitos pasan a ₁₂₃).
- **Teléfono: achicar el panel en un toque** (pedido, 23/12, desde el iPhone: «no hay manera fácil de
  minimizar»): el botón único, que solo alternaba entre medio y pantalla completa, pasó a ser dos, **⌄ y ⌃**:
  cada uno cambia un tamaño (solo pestañas ↔ medio ↔ pantalla completa) y se apaga en su extremo. La barrita de
  arriba es más alta (para el dedo) y un toque en ella guarda el panel o lo trae de vuelta; arrastrarla sigue
  funcionando. Los dos botones están en la fila de la barrita, a la derecha, y no en la de las pestañas: así las
  pestañas conservan todo el ancho y ninguna se corta en ningún idioma (verificado a 320 px, también con una
  fuente más ancha; la primera versión, con los botones junto a las pestañas, cortaba una en la CI).
- **Controles de la animación con el dedo** (23/12, desde el iPhone: «Animation» no se podía desmarcar mientras
  corría): no se pudo reproducir en Chrome (escritorio ni tamaño teléfono). En pantalla táctil, la casilla y los
  botones ▶ / ⏸ / ↺ / velocidad / opciones del plano de fase responden ahora al levantar el dedo, sin esperar
  el «click» que el teléfono fabrica después y que Safari puede descartar cuando la página cambia bajo el dedo
  (cosa que pasa todo el tiempo durante la animación). La casilla es más grande en pantalla táctil. **Sin
  verificar en un iPhone.**
- **Ronda del 23/12, 18:20–18:25, desde el iPhone** (pedidos de Franco):
  - *Señales de los tracés en el panel*: ya no hay una barra de desplazamiento atravesando las etiquetas; las
    pestañas Temps / Plan de phase y «Animation» van en una línea, y las señales debajo, en las líneas que
    hagan falta. «Animation» se escribe entera cuando hay lugar (antes solo «☐ ▶»).
  - *Encontrar los tracés en el teléfono*: un botón **«Tracés»** (con un icono de gráfico) arriba a la derecha
    del esquema, siempre que los tracés son una pestaña del panel (teléfono, tableta) y no se están viendo.
    Abre el panel en esa pestaña.
  - *Menú*: cambiar un ajuste (las casillas, el estilo de los bloques, el idioma, el tema) ya no cierra el
    menú; sus marcas se actualizan en el lugar. Una acción (ejemplos, abrir, guardar…) sí lo cierra.
  - *Bloques*: esquinas rectas (antes redondeadas, radio 5).
  - *Ventana de ayuda de la simulación*: texto un poco más grande (15 px; 16 px en pantalla táctil; el resto de
    la app va a 14 px).
  - *Estilo Laplace*: el texto de una ganancia va en el centro de gravedad del triángulo (a un tercio de la
    base), no en el centro de la caja, en las cuatro orientaciones y volteado.
- **Familias de la paleta en escritorio** (pedido, 23/12): en pantallas de 900 px o más, las cuatro familias son
  un rectángulo cortado en cuatro, pegado a los bordes izquierdo, superior e inferior de la paleta (antes, un
  bloque redondeado flotando en la barra). En el teléfono sigue siendo el bloque redondeado.
- **1/s del estilo Laplace** (pedido, 23/12): la barra queda a la misma distancia del pie del 1 que del tope de
  la s (los dos caracteres se apoyan ahora en su línea de base; centrados en su caja, el 1 casi tocaba la
  barra, porque una cifra es más alta que una s).
- **Seleccionar con el dedo** (pedido, 23/12, para su computadora con pantalla táctil): un dedo mantenido un
  instante (0,38 s) sobre el fondo y luego arrastrado traza el rectángulo de selección, como clic y arrastre
  con el ratón; un anillo bajo el dedo avisa que el rectángulo está armado. Un dedo arrastrado enseguida sigue
  moviendo la vista. Sobre un bloque no se arma nada.
- **Un bloque empuja la línea que tiene delante** (pedido, 23/12): un cable trazado a mano guarda sus codos
  donde se pusieron; al mover uno de sus dos bloques, un codo podía quedar detrás de la salida (o pasada la
  entrada) y el cable corría por debajo del bloque. Ahora el primer codo queda siempre un tramo (20 px) por
  delante de la salida y el último un tramo antes de la entrada (`keepClear` en `draw.js`). No se guarda nada:
  si el bloque vuelve, la línea está donde se había puesto. Si los dos extremos no dejan lugar (un solo codo,
  bloques demasiado cerca), se usa el trazado automático. Tampoco se puede arrastrar un tramo por encima de su
  propio bloque.
- **Ningún cable pasa por debajo de un bloque** (Franco: «ninguna línea puede pasar por debajo de un bloque»;
  hecho el 24/12, `js/router.js`): cada cable se traza primero como antes; solo si ese trazado cruza un bloque se
  busca otro, el más barato sobre una grilla hecha con los bordes de los bloques (largo, codos, nombres que
  conviene no tapar, cables de otras señales que no hay que superponer). En un cable trazado a mano es más barato
  quedarse en la línea del usuario: se aparta solo para pasar el bloque. No se guarda nada: si el bloque se va, el
  cable vuelve a ser el de antes. Un cable así desviado se puede arrastrar, y lo que se arrastra pasa a ser la
  forma del usuario. Tests: `tests/router.test.js` (400 esquemas al azar, 3816 cables, 1149 cruzaban un bloque,
  ninguno después; ejemplos sin cambio).
- **Guía animada** (`js/demo.js`; pedida por Franco el 29/12 en lugar de la visita guiada del 24/12, que no le gustaba:
  «preferiría tener una sola animación, donde se explique todo, incluso esta parte de pdf», como en unditas pero hablada;
  ejemplo elegido por él: masa-resorte, «así también se ve el diagrama de fase», y la exportación a unditas después del
  PDF). No es un video: la app real corre en un marco (`index.html?demo=1`) y un guion la maneja con un puntero dibujado,
  así que siempre está al día, en el idioma y el tema de la app. En modo demostración la app no lee ni escribe nada de lo
  que guarda el navegador, no cuenta visitas, no instala el service worker, no abre pestañas (unditas) y muestra las
  páginas del informe en pantalla en vez del diálogo de impresión. Capítulos a los que se puede saltar (bloques y
  cables, el ejemplo, la pantalla, parámetros y barrido, plano de fase, informe PDF con notas, unditas, guardar y compartir), pausa
  (botón, clic en el marco o barra espaciadora), Esc cierra. Cada frase es un subtítulo y, si existe su grabación
  (`audio/demo/<idioma>/<paso>.mp3`, lista en `audio/demo/manifest.json` hecha por `node tools/demo-voice.js`, que también
  escribe `docs/DEMO_VOZ.md` con las frases a grabar), se dice en voz alta y el paso dura lo que dura la voz. El 30/12 Franco pidió además: el subtítulo en ámbar como en unditas y con una entrada difuminada («el usuario no se da
  cuenta cuando cambia el texto»); dos pestañas para mostrar «Varios esquemas» en el PDF; y una captura real de unditas con
  las curvas importadas (`img/demo-unditas.jpg`, sacada de su app de escritorio con el CSV de masa-resorte, c = 1), que la guía
  muestra como si fuera la pestaña nueva. También un capítulo «La pantalla» («no me gusta que no muestras cómo hacer aparecer y ocultar el menú lateral…»): curvas
  abajo, al costado u ocultas, panel de la derecha, barra de bloques. Son ocho capítulos y 26 frases. Una voz sintética (`tools/demo-voice-gen.py`, modelo Kokoro) se publicó el 30/12 y se quitó el mismo día: Franco la
  encontró «muy robótica» y prefiere generarla él con otra herramienta (las frases y un prompt listo: `docs/DEMO_VOZ.md`).
  Mientras no haya grabaciones, la guía solo muestra los subtítulos. En iPhone los capítulos 3 y 4 fallaban (visto por
  Franco, no reproducido en Chromium): el guion ya no usa `scrollIntoView` ni `focus()` con desplazamiento, que podían
  mover el marco dentro de su ventana, y no deja salir el teclado. Se ofrece en
  la primera visita, está en el menú y en `…/bloquitos/?tour=1`. `tests/ui.check.js` la reproduce entera: si un control
  que usa cambia de lugar, la prueba falla. En un teléfono vertical el marco queda chico (se sugiere girarlo).
- **Nombre de la señal junto a la salida cuando el tope está ocupado** (pedido, 23/12: «¿qué es ese e = 0 en
  la línea vertical?»): el nombre (y el valor) de la señal de salida va encima del bloque, centrado; si por el
  tope llega o sale un cable (sumador alimentado desde arriba, bloque girado), quedaba escrito sobre ese cable
  y parecía ser su valor. En ese caso va junto a la salida, por encima de su cable.
- **Nombre y unidad de la señal, arriba** (pedido, 23/12): en el editor de un bloque van justo después del
  título y de la descripción, antes de los ajustes y de la curva (antes quedaban al final, bajo la gráfica).
- **Aviso de versión nueva** (pedido de Franco, 23/12/2026: «unditas avisa con un mensaje para recargar la
  página; quiero lo mismo aquí»). La publicación escribe el commit del último cambio de la app en
  `version.json`, en `<html data-build>` y como `?v=…` detrás de cada script y hoja de estilos de la página
  (`tools/stamp.js`, paso «Bloquitos - write its version in the published copy» de `deploy-pages.yml`; el
  código del repo no lleva versión). La página compara su versión con `version.json` al abrir, cada vez que
  se vuelve a su ventana o a su pestaña (con 20 s como mínimo entre dos consultas) y cada 3 min mientras está
  a la vista (`js/update.js`; al principio era cada 15 min y solo al cambiar de pestaña: Franco no llegaba a
  ver el aviso). Si son distintas, muestra «Une nouvelle version est
  disponible» con **Recharger** y **Plus tard**; nunca recarga sola. «Recharger» guarda los esquemas y abre la
  página con `?build=…`, que ningún caché tiene; al llegar, ese parámetro se quita de la dirección. Si la
  página que vuelve sigue siendo la vieja, no insiste durante 10 min (sin bucle). «Plus tard» calla el aviso
  para esa versión. Sin red, desde `file://` o sin versión escrita, no hace nada. El nombre del caché del
  service worker es ahora el de la versión (ya no hay que cambiarlo a mano).
- **Tests**: `tests/engine.test.js` (178 verificaciones contra soluciones exactas), `tests/examples.test.js`
  (ejemplos en los tres idiomas y textos de la interfaz), `tests/stamp.test.js` (22: versión escrita en la
  copia publicada y decisión del aviso), `tests/ui.check.js` (425 verificaciones con ratón,
  teclado y dedo simulado en un navegador), `tests/cursors.test.js` (19), `tests/ssforms.test.js` (30), `tests/newblocks.test.js` (148), `tests/stiff.test.js` (28), `tests/csv.test.js` (39), `tests/unditas.test.js` (30), `tests/router.test.js` (12), `tests/layout.check.js` (141 pantallas × 5 tamaños × 3 idiomas). Los cuatro corren
  en `deploy-pages.yml` antes de publicar: una falla de los dos primeros **detiene** la publicación; los dos
  de navegador, nuevos, por ahora solo **avisan** (`continue-on-error`), hasta verlos pasar varias veces en la CI.
  Desde el 26/12/2026 corren **en paralelo** (pedido de Franco: «separa los tests como en unditas»): un trabajo
  por cada una de las tres partes de `ui.check.js` (`UI_PART`) y por cada tamaño de `layout.check.js`, más los
  de circuit-simulator y el de los tests numéricos; el sitio se arma y se publica cuando terminan todos.
  Desde el 28/12/2026 son **más cortos** (pedido de Franco: «busca la forma que los tests tarden menos, quizás
  ponerlos en paralelo»): medido, casi todo el tiempo de una verificación en navegador es espera (a que una
  pantalla se asiente), no cálculo. `ui.check.js` pasó de 3 partes de ~115 s a **9 partes de 25–50 s**
  (`UI_TIMES=1` dice dónde se va el tiempo); `layout.check.js` mira cada idioma en tres tramos, nueve páginas a
  la vez (`--split 3 --jobs 9`: 80 s → 38 s por tamaño; lo mismo en circuit-simulator); la CI baja solo el
  navegador que usa (`--only-shell`). Y **`node tests/all.js`** corre todo a la vez en una máquina (unidad,
  las 9 partes, los 15 tamaño × idioma), con un segundo intento para lo que falla una vez.
- **Buscador de bloques** (pedido de Franco el 27/12/2026: «no tenemos un buscador de bloque»; de las cuatro
  ubicaciones propuestas eligió dos juntas). Un solo índice (`js/search.js`), dos puertas:
  - **la lupa de la paleta**, última celda de las familias (la familia que la precede le cede un tercio de su
    lugar: la paleta no crece). Al tocarla, las familias dejan su lugar a un campo y la tira muestra los bloques
    que responden, de todas las familias, con cuántos son; sin texto, todos. Un resultado es una celda de la
    paleta como cualquier otra (un toque lo elige, arrastrarlo fuera lo coloca). Intro elige el primero. La cruz
    o Escape cierran y vuelve la familia que estaba. En el teléfono, elegir un resultado suelta el teclado;
  - **el cuadro rápido**, con teclado: `/` (o Ctrl + F) abre un campo bajo el puntero si está sobre el esquema
    (si no, en el medio de lo que se ve); flechas para elegir, Intro coloca el bloque ahí, centrado y
    seleccionado; Escape o un clic al costado lo cierran. El doble clic en el fondo **no** se usó: ya muestra el
    esquema entero.
  Un bloque responde por su nombre en los tres idiomas (sea cual sea el de la página), por el nombre de su
  familia y por otros nombres (`ALIAS`: «1/s», «if», «limit», «tiempo muerto», «pwm»…); ni acentos ni
  mayúsculas cuentan; cada palabra escrita debe encontrarse; el nombre en el idioma de la página pesa más. No
  hay bloque PID: «pid» lleva a sus partes. El bloque Texto también se encuentra. Tests:
  `tests/search.test.js` (el índice: cada bloque se encuentra por su nombre en cada idioma, los otros nombres,
  ningún alias huérfano), `tests/ui.check.js` (parte 3: lupa, campo, resultados, Intro, Escape, cuadro rápido
  bajo el puntero, deshacer, teléfono con el dedo) y `tests/layout.check.js` (seis pantallas nuevas).
- **Ocultar la barra de bloques** **[F]** (29/12/2026): un botón en su extremo derecho la deja en una línea fina
  («Bloques»), en el mismo lugar; tocar la línea la devuelve. Se recuerda (`S.lay.palOff`). El esquema se reajusta solo
  si estaba ajustado. La visita guiada la vuelve a mostrar.
- **Pestañas en pantalla táctil** **[F]** (29/12/2026): el nombre de un esquema no se corta nunca (con ratón, el nombre
  entero sale en el texto emergente). En el teléfono en vertical las pestañas tienen una fila propia; si aun así no
  entra, sigue en una segunda línea. De costado y en tableta, idiomas, tema y ejemplos pasan al menú y dejan su
  lugar a los nombres. Mantener el dedo medio segundo sobre una pestaña abre el menú del botón derecho.
- **Atajos de teclado** **[F]** (29/12/2026, `js/keys.js`): la barra espaciadora muestra todo el esquema; una letra pone
  el bloque bajo el puntero (I integrador, G ganancia, S suma, P producto, C constante, E escalón, U función, B Si/Si no,
  D derivada, L saturación, T función de transferencia, Q ecuaciones de estado, N texto), iguales en los tres idiomas;
  «?» o el menú muestran la lista, y la paleta dice la letra en el nombre emergente. Solo valen cuando el ratón está
  sobre el esquema (o fue lo último que se tocó): nunca al escribir en un campo, sobre los trazados o el panel. R gira el
  bloque elegido y Mayús + F lo voltea. **F** entra y sale de pantalla completa en toda la app, salvo al escribir en un
  campo (1/1/2027, pedido por Franco; antes F volteaba el bloque, y Mayús + F es elección de Claude).
- **El buscador encuentra las funciones** (pedido de Franco el 27/12/2026: «Buscar: si escribimos "log", no
  aparece nada. Lo mismo si escribo cualquier otra función: tan, atan, cos, log10, exp, etc.»). Una función de
  las expresiones no es un bloque: su nombre lleva ahora a los bloques **en los que se escribe** — Función
  (f(u)) primero, después la fuente Fórmula (f(t)) y Ecuaciones de estado (`WRITTEN` en `js/search.js`).
  - **La lista es la del lenguaje**: `BQ.expr.FN` y las constantes de `BQ.expr.CONST` («pi», «π»; «e», de una
    sola letra, no se busca: es el comienzo de demasiadas palabras). Una función agregada a `js/expr.js` se
    encuentra sin tocar el buscador; por eso «sin cos sqrt exp» salieron de los otros nombres del bloque Función.
  - **Orden**: el nombre entero de una función pesa menos que otro nombre de un bloque y más que el comienzo de
    uno. Así el bloque que lleva ese nombre sigue primero («abs» → Valor absoluto; «sign», «min», «max», «step»,
    «ramp», «sin», «cos» → su bloque, y después los tres), y «tan» ya no muestra «Constante» antes. El comienzo
    de un nombre de función vale desde dos letras, como para los otros nombres, y va detrás de todo lo demás
    («lo» → Tabla 1D, y después los tres; una sola letra no cambia nada). Escrita con su paréntesis —«log(»,
    «sqrt(u)»— es la misma palabra.
  - **El resultado dice por qué está**: en el cuadro rápido, una segunda línea «se escribe aquí: log(…)»; en la
    paleta, el título de la celda («Función — se escribe aquí: log(…)»). Un bloque encontrado por su propio
    nombre no dice nada más.
  Tests: `tests/search.test.js` (cada función de `FN` encuentra el bloque Función; el motor acepta cada función
  en cada uno de los tres bloques; una función agregada al lenguaje se encuentra; el bloque del mismo nombre va
  primero; una palabra que no es nada sigue sin dar nada) y `tests/ui.check.js` (parte 3: «log» en la lupa,
  «abs» en el cuadro rápido).
- **Bloquitos para una IA** (pedido de Franco el 27/12/2026, a partir de una guía, un script y un esquema que
  otro chat había escrito: «faltan cosas para que una ia pueda trabajar fácil con bloquitos»). Un asistente no
  maneja la app: **escribe el esquema** (un JSON) y la persona lo abre. Cuatro piezas:
  1. **`llms.txt`**, publicada en `ferrucci-lab.com/bloquitos/llms.txt`: cómo entregar un esquema, el modelo, cómo
     ubicar los bloques, la tabla de bloques y de fuentes, parámetros y expresiones, notas. **La tabla se genera
     desde el código** (`tools/llms.js` + `tools/llms.template.md`): tipos, puertos y valores por defecto salen
     de `DEFS` y `SRC_DEF`; lo que hace cada bloque se dice en `NOTES`. `tests/llms.test.js` falla si la guía no
     está al día, si un bloque no tiene su línea, si queda una línea de un bloque que ya no existe, o si un
     ejemplo de la guía no es aceptado por la app. Después de tocar un bloque: `node tools/llms.js`.
  2. **`tools/check.js`**: `node tools/check.js esquema.json` dice lo que la app no leería, los errores de
     parámetros y de bloques, simula una vez y da el rango de cada señal (en SI) y el enlace. Junto a la app usa
     `../js`; solo, baja esos archivos del sitio. Código de salida 1 si algo está mal.
  3. **La app dice lo que no entendió** (`js/reader.js`). Antes descartaba en silencio un tipo de bloque
     desconocido con sus cables, e ignoraba un parámetro mal escrito. Ahora un archivo, un enlace o un texto
     pegado se abren y, si algo no se pudo leer, una ventana lo lista (una línea por cosa, con los nombres
     válidos) y permite copiar la lista para devolvérsela a quien escribió el esquema. Además se completa lo que
     se puede omitir: los campos de una fuente (antes: «undefined no está definido»), un número dado como número,
     y una saturación o zona muerta a la que se le da `lo` sin `sym` se lee como no simétrica (antes ignoraba
     `lo` sin aviso). Lo que la app escribe pasa sin una palabra (los 27 ejemplos y todos los bloques de la
     paleta: `tests/reader.test.js`).
  4. **Menú** (estas dos líneas se quitaron del menú el mismo día: ver «La IA sale del menú y tiene su botón»): «Copiar para una IA» (copia la guía seguida del esquema abierto: lo que se pega en la
     conversación) y «Abrir un texto pegado» (el JSON, aunque esté en medio de un mensaje y dentro de un bloque
     de código, o un enlace de Bloquitos).
  No hay acomodo automático: la guía dice cómo ubicar los bloques. Un asistente dentro de la app (como en
  unditas) queda para después.
- **Unidades: verificar, completar, mostrar** (pedido de Franco el 27/12/2026: «la aplicación debería verificar
  unidades (como opción…), una especie de unit check, o unit completion, y una manera de que el usuario pueda
  cambiar las unidades de visualización»; interruptor encendido por defecto). `js/dims.js`, sin tocar el motor:
  **el cálculo sigue en SI**.
  - **Deducir.** La unidad de cada señal sale de los parámetros (los que llevan unidad) y de los bloques: una
    ganancia multiplica, un integrador agrega segundos, una función de transferencia divide por su denominador,
    una suma exige lo mismo en sus entradas. Es un punto fijo sobre el esquema (los lazos convergen).
  - **Completar.** Donde un bloque no tiene unidad escrita, la deducida se muestra en gris (en el valor sobre el
    cable y en el campo «Unidad»), con el botón «Completar»; el menú ofrece «Completar las unidades (n)».
  - **Verificar.** Lo que no concuerda se avisa **en amarillo, sin bloquear**: en la pastilla de estado, en el
    contorno del bloque y bajo su unidad. Seis avisos: magnitudes distintas sumadas o comparadas; la misma
    magnitud en dos unidades (números dichos en bar sumados a pascales); una unidad escrita que no es la que el
    bloque calcula; una función que espera un número (`sin` de una longitud); un tiempo o una frecuencia que no
    lo son. Una etiqueta equivocada da **un** aviso: lo calculado sigue hacia adelante.
  - **Un número sin unidad nunca es un error: adopta.** `3`, `Kp = 3`: toma la unidad de aquello a lo que se
    suma o con lo que se compara; multiplicando una señal (ganancia «3») es una *suposición* que cede sin aviso
    ante cualquier unidad escrita (puede ser 3 A/V). Junto a un parámetro con unidad, un número es solo un
    número (`1/m`, `2*k`), en cualquier orden. Por eso los 27 ejemplos dan cero avisos (prueba), y un esquema
    hecho solo de números se ve exactamente como antes.
  - **Mostrar.** La unidad escrita en un bloque, si es de la misma magnitud que la calculada, pasa a ser la de
    visualización: Pa → bar, m/s → km/h, rad → °, rad/s → tr/min. Se convierte en el esquema, las gráficas, el
    plano de fase (campo y clics incluidos), los cursores y el CSV (`app.view`); el panel dice «Se muestra en
    km/h; se calcula en m/s» y los valores tecleados en el bloque llevan la unidad del cálculo. Sobre números
    sin unidad, la unidad escrita dice en qué están («2», bar): se muestran tal cual, y lo que se calcula a
    partir de ellos con parámetros queda bien (2 bar × 10 cm² = 200 N).
  - **Interruptor** «Verificar las unidades» (Menú), por esquema (`ui.units`, guardado en archivo y enlace):
    apagado, todo es como antes (la unidad es una etiqueta, nada se deduce ni se convierte).
    (Desde el 31/12/2026 las señales van siempre en SI: apagado, solo faltan los avisos. Ver «Señales en SI» al final.)
  - **Límites, dichos**: °C es K, sin desplazamiento (no se convierte una temperatura); Hz y rad/s son la
    misma dimensión; no se analizan las ecuaciones de un bloque «Ecuaciones de estado» (sus salidas llevan la
    unidad escrita al lado) ni los puntos de una tabla. Las gráficas agrupan sus ejes por la unidad escrita,
    no por la deducida.
  - `tools/check.js` da los mismos avisos; la guía `llms.txt` lo explica a un asistente.
- **Iconos en el menú** (pedido de Franco el 27/12/2026: «agregar iconos representativos a cada línea dentro de
  Menú, pues ahora es poco intuitivo»). Cada línea lleva su dibujo (`MICON` en `js/app.js`), también las del menú
  de una pestaña; las casillas (nombres, valores, unidades, animación) son interruptores al final de la línea,
  con `aria-checked`. Una prueba exige que toda línea tenga icono y que no haya dos iguales.
  Los iconos llevan un poco de color, uno por familia (`MIHUE`: descubrir, el archivo, enviar afuera, el estilo,
  lo que se muestra, cerrar); el de una casilla apagada queda gris. «Abrir en unditas» lleva el logo de unditas,
  copia de `public/icons/app-icon.svg` de su app (`unditas.svg`, también en el botón de la pestaña Simulación).
- **La IA sale del menú y tiene su botón** (mismo pedido: «hiciste un muy mal trabajo… la experiencia usuario es
  horrible. a) poner un icono ia como en unditas, mismo logo; b) ahí aparece un menú con fondo difuminado»; la
  ventana se definió con Franco sobre maquetas, el 27/12/2026). Las líneas «Copiar para una IA» y «Abrir un texto
  pegado» se quitaron del menú. En la barra, al lado de «Menú», el botón IA: las dos chispas de unditas, con su
  degradado (`aiIcon` en `js/app.js`, mismo dibujo que `src/ui/ai-icon.js` de unditas). Abre una ventana sobre el
  esquema difuminado (`.modal.blur`; en teléfono sube desde abajo, `.sheet`):
  - **Lo que dice primero**: «Bloquitos no trae una IA, pero le da a la suya las instrucciones para crear o
    corregir modelos». Las primeras maquetas parecían una IA integrada (un cuadro donde escribir el pedido): se
    quitó todo campo de texto; lo que se quiere se escribe en la IA, no en Bloquitos.
  - **Dos pasos**, no tres. 1 «Copiar las instrucciones»: «Para uno nuevo» (la guía y la línea «Lo que quiero
    modelar:») o «Con mi esquema» (la guía, el esquema abierto en JSON, lo que la app señala —errores, unidades
    que no concuerdan: `app.aiSays`— y la línea «Mi pregunta, o lo que quiero cambiar:»). Al copiar, el paso queda
    tildado y dice qué sigue: «Copiado. Péguelo en su IA… y escríbale lo que quiere». 2 «Traer su respuesta»:
    «Pegar la respuesta» (lee el portapapeles y abre lo que haya: la respuesta entera, el JSON o un enlace) y
    «Abrir un archivo…».
  - **Pegar en la IA no es un paso numerado**: quien ya tiene abierta la app de su IA no necesita nada de
    Bloquitos para eso (observación de Franco). Solo después de copiar aparece «¿No la tiene abierta?» con tres
    atajos que abren Claude, ChatGPT o Gemini en otra pestaña.
  - **Casos cuidados**: si el portapapeles todavía tiene las instrucciones, se dice y no se abre nada (la guía
    lleva un ejemplo que si no se abriría); si el navegador no deja leer el portapapeles o lo pegado no es un
    esquema, se abre el cuadro para pegar a mano con lo que había; al volver de la IA la ventana está como se
    dejó (paso 2 resaltado), y vuelve al inicio cuando una respuesta se abrió.
  - En tema oscuro la ventana no se distinguía del fondo (captura de Franco): lleva un borde claro, un fondo
    algo más claro que los paneles y lo de atrás más oscurecido.
  - Sin clave ni cuenta: nada pasa por un servidor. Un asistente dentro de la app, como el de unditas, queda
    para más adelante.
- **Unidades: una señal sin unidad no vuelve conocido lo que toca** (27/12/2026). Franco le pidió a ChatGPT, con las
  instrucciones del botón IA, «un ampli operacional, el modelo de un integrador "real"»: el esquema llegó bien, con
  parámetros en kΩ y µF y cada bloque con su unidad, y daba cero avisos. Al cambiar el escalón por un Seno sin unidad
  aparecieron cinco («la unidad escrita es A, pero este bloque calcula F/s»). Dos defectos nuestros:
  - *La regla*: una señal que es solo números (fuente sin unidad) se trataba, dentro de un producto, como un número
    escrito en una expresión, de modo que `u/Rin` valía «1/Ω» con certeza y contradecía el «A» del bloque. Una señal
    de unidad desconocida no es un número: lo que sale de multiplicarla o dividirla es una suposición (marca `q` al
    leer la entrada, `js/dims.js`), que cede sin aviso ante la unidad escrita en el bloque y en una suma. Lo que se
    conoce sigue verificado (una corriente en A por 1/R declarada en A da aviso).
  - *Los nombres*: 1/Ω se llamaba «F/s» y 1/F «Ω/s» (correctos, ilegibles). Ahora «S» (siemens) y, para el inverso
    de una unidad con nombre, esa unidad a la −1 (F⁻¹, H⁻¹), como ya eran s⁻¹, m⁻¹, kg⁻¹ (`dimStr`, `js/units.js`).
- **Bloque Función: se dice que la entrada se escribe «u»** (27/12/2026, pedido de Franco con una captura: eligió
  `log10` en «Funciones y operadores…», quedó `log10()` y el error «log10 espera 1 argumento(s)», sin nada que dijera
  qué poner adentro). Tres cambios (`js/bloc.js`):
  - bajo el campo, una línea «La entrada se escribe u — por ejemplo log10(u), 2*u + 1.» (con varias entradas:
    «u1, u2…») y botones `u` / `u1 u2…` / `t` que escriben la variable en el cursor;
  - una función elegida en la ventana llega con su argumento: `log10(u)` con la `u` seleccionada (la tecla siguiente
    la reemplaza), `sin(t)` en la fórmula de una fuente, y las de dos argumentos completas (`atan2(u, 1)`,
    `max(u1, u2)`). Si había texto seleccionado, sigue envolviéndolo como antes;
  - ya no queda nunca una expresión inválida por haber hecho un solo clic.
- **El menú en el celular es una hoja, no la lista del escritorio** (27/12/2026, pedido de Franco con una captura
  del iPhone: «este menú es una copia de la versión desktop»). Donde `app.phone()` vale, «Menú» abre una hoja que
  sube desde abajo (`menuSheet`, `js/app.js`; `.menu.msheet` y `.menuback`, `css/style.css`), con el fondo atenuado
  y difuminado:
  - cabecera: idioma (EN/FR/ES), tema y la cruz;
  - lo que se hace una vez (ejemplos, visita, nuevo, abrir, guardar, renombrar, compartir, CSV, unditas): nueve
    fichas grandes, tres por fila, con el mismo icono y las mismas palabras que en el escritorio;
  - (el estilo de los bloques está en «Ajustes» desde el 1/1/2027: última línea del menú);
  - lo que se prende o apaga: un grupo de líneas con interruptor de tamaño de dedo (44 px).
  Se cierra con la cruz, tocando fuera (sin tocar el esquema) o tirándola hacia abajo por la cabecera. Un ajuste
  (interruptor, estilo, idioma, tema) deja la hoja abierta, como en el escritorio. A 390 × 700 entra entera; en una
  pantalla más baja el cuerpo se desplaza. El menú de una pestaña y el teléfono acostado conservan la lista.
- **El logo, y a dónde lleva** (27/12/2026, pedido de Franco: «no me gusta que el clic en el logo se va a
  ferrucci-lab; debería abrir una pestaña nueva. Además, el logo es feo»). El logo de la barra abre ferrucci-lab.com
  **en otra pestaña** (`target="_blank" rel="noopener"`): el esquema en el que se trabaja queda donde está. El
  dibujo (`icon.svg`, también el icono de la pestaña y el de la pantalla de inicio del teléfono) es nuevo: dos
  bloques unidos en un lazo —uno va al otro y el otro vuelve—, blancos sobre un degradé azul-violeta. El anterior
  (sumador, bloque integrador y realimentación, todo en trazo fino) no se leía a 30 px.
- **La curva de un bloque Fonction con varias entradas** (27/12/2026, pedido de Franco: «las funciones no
  permiten ver la curva; entiendo que no es fácil, porque depende de los rangos de u1, u2…»; y luego: «¿no
  podrían elegirse los rangos: a) de la simulación, b) overwrite, con sliders con textbox?»). Antes solo el
  bloque de **una** entrada mostraba su curva; ahora todos, bajo el título «La curva»:
  - **Una entrada va en el eje x** (botones u1 | u2 | …), las otras quedan **fijas en un valor**.
  - **Por defecto todo sale de la simulación**: el rango del eje x es el que esa entrada recorrió (con 3 % de
    margen y **extremos redondos**: 0 … 0,5, no −0,0141 … 0,482); una entrada fija vale lo que valía en el
    instante mostrado (con la barra de animación sigue al cursor; sin ella, el final de la simulación). Sin
    simulación: rango −2,4…2,4 y valor 1.
  - **A mano, cada entrada con su deslizador y sus campos** (pedido de Franco al verlo, 27/12: «no aparece un
    slider para u1… quizás un slider que se ajuste desde los dos lados, con sus respectivos textboxes»): el
    rango del eje x, con un deslizador de **dos puntas** y dos campos «de … a …»; el valor de una entrada fija,
    con un deslizador y un campo. El riel de cada deslizador va de lo recorrido en la simulación más la mitad
    de su ancho a cada lado (un valor escrito más lejos lo alarga), y **lo recorrido en la simulación está
    marcado sobre el riel**, en naranja. Mientras se arrastra, la escala del riel no cambia (`cvHold`); una
    punta se detiene un paso antes de la otra. Se acepta la coma decimal. Bajo cada renglón, de dónde sale lo
    que muestra («Rango de la simulación», «Valor de la simulación en t = 300 s», «Elegido a mano · ↺ vuelve a
    la simulación»).
  - **Extremos «magnéticos»** (pedido de Franco, 27/12: «al llegar al límite deberían ser un poquito
    magnéticos, de manera que el usuario pueda seguir corriendo los límites sin tener que ingresar un
    número»): un mando sostenido contra el extremo de su riel **empuja ese extremo**, tras 0,3 s y cada vez
    más rápido (`cvPushStart`); se detiene al volver el mando o al soltar. Al soltar, el riel queda un 15 % más
    allá del mando, para que se pueda volver a empujar. Un mando llevado al extremo y soltado enseguida no
    mueve el riel.
    «Contra el extremo» es **cerca** de él (a menos del 3 % del riel, `cvZone`), no exactamente sobre él: la
    mano que sostiene un mando tiembla un píxel, y en un riel corto un píxel es un paso; el empuje se
    cancelaba y volvía a empezar en cada temblor, y nunca llegaba (visto por Franco en el deslizador de u2,
    más corto que el de u1: «¿por qué la parte magnética es solo para u1?»). Mientras empuja, el extremo
    muestra una doble flecha (» o «).
    Segundo defecto, mismo síntoma (captura de Franco, 28/12/2026: el mando de u2 apoyado en el borde, en
    0.41): un mando **soltado sobre el borde se quedaba ahí**, y apretado donde está no se mueve, así que
    ningún `input` disparaba el empuje. Dos arreglos: (1) `cvTrack` deja siempre el riel más allá del mando
    (margen del 15 % si el mando está a menos del 5 % del extremo; antes la comparación era exacta y un
    extremo calculado como suma, 0.27 + 0.14, no la cumplía); (2) el empuje también arranca al **apretar**
    un mando que ya está en la zona del extremo (`pointerdown` → `cvKnob(el, b, false)`), y el gesto termina
    al levantar el puntero (`cvGestureEnd`), porque un apretón que no cambió el valor no da `change`.
  - **Unidad elegida en la lista del bloque: el campo la muestra** (Franco, 28/12/2026: «cuando hacemos click en
    la unidad, el textbox no la toma, queda en blanco»). La unidad sí quedaba en el bloque, pero el campo
    conservaba el foco y el panel no toca el valor de un campo con foco. Ahora el clic escribe la unidad en
    el campo y le quita el foco, como ya hacía la lista de unidades de un parámetro.
  - **Leyenda con colores bajo el gráfico**, en lugar de un párrafo (mismo pedido: «la explicación es muy
    larga y difícil de entender… quizás con color, estilo leyenda»): trazo azul «La función, con u2 = 0,8»
    (los valores de las entradas fijas; «en t = …» si la fórmula usa el tiempo), trazo naranja «Recorrido
    durante la simulación» (una franja si el bloque tiene una sola entrada: ahí las muestras caen sobre la
    curva), punto «El instante mostrado (t = …)» cuando está la barra de animación. Solo figura lo que está
    dibujado. Con varias entradas las muestras no caen sobre la curva, que es la de un valor de las otras; el
    punto cae sobre ella mientras las entradas fijas siguen al cursor.
  - **Graduaciones redondas** en este gráfico (0 · 0,5 · 1…), tantas como entran (`cvTicks`); antes eran los
    extremos de lo dibujado, con todas sus cifras.
  - **Se guarda con el bloque** (`view: { x, r: { entrada: [de, a] }, v: { entrada: valor } }`, entradas
    contadas desde 0; `BQ.blocks.fnViewFit` lo sanea al abrir un archivo y al cambiar el número de entradas) y
    entra en deshacer. **No cambia la simulación**: una línea bajo los ajustes lo dice («Estos ajustes cambian lo
    que se mira, no la simulación»), y no se vuelve a simular al tocarlos (`app.viewed`). Una IA puede escribir ese campo en el JSON (`llms.txt`).
  - Las fuentes ya tenían su vista previa y no cambian.
  Probado en `tests/ui.check.js` («the curve of a function of several inputs…»).

- **Datos físicos** (29/12/2026; formato discutido con Franco sobre un mockup): botón «Datos» en Paramètres.
  Lista con buscador: sólidos, fluidos (agua, agua de mar, agua con glicol, aire), órdenes de magnitud y
  constantes. «Solo propiedades, no fórmulas»: por eso no está el número de Biot. En un fluido, cada propiedad
  marcada abre su propia curva; se elige el valor a una temperatura o el valor medio entre dos (promedio de la
  curva), con las mismas temperaturas para todas. Un rango tiene tramos con texto que dicen qué representa cada
  valor (los límites entre tramos son un criterio, no un dato de la fuente) y no inserta nada hasta que se toca.
  Los límites (fusión, ebullición, uso máximo) sirven para el bloque Stop. Un nombre que ya existe recibe un
  número, o reemplaza la línea si se pide. Cada ficha dice su fuente. En espera, por decisión de Franco: aire
  húmedo.
- **Herramienta de ecuaciones** (30/12/2026; discutida con Franco sobre un mockup): botón «Outil équations» en
  Paramètres. Es «una super calculadora» para obtener un valor antes de simular; no busca el equilibrio del modelo.
  Nunca se la llama «solveur»: se confunde con el del simulador. Se escriben datos, ecuaciones (también
  implícitas y no lineales) e inecuaciones; lo que no tiene valor se calcula, sin declararlo. La hoja no toma
  nada del modelo por su cuenta (abajo). La unidad del resultado se
  deduce y se puede cambiar; una casilla apaga control y conversión de unidades (los números quedan como están).
  Si el sistema no es lineal se muestra la «Estimación inicial» (nombre elegido por Franco:
  «initial guess») y se da la solución más cercana a ella, sin avisos sobre cómo se la buscó;
  un botón busca otras. Una solución más cercana que no cumple una inecuación se descarta y se dice. Con un solo valor libre
  el resultado es un rango (`a < x < b`, o varios); con dos o más se pide fijar alguno (decidido: no
  implementarlo por ahora). `t` es el tiempo: pasa a Paramètres como `t1`.
  **Ejemplos y hojas guardadas** (Franco, 01/01/2027: «los ejemplos son algo complicados… más generales, donde se
  muestre la potencia del solver no lineal, y con inecuaciones también»): ocho, de pocas líneas y con una sola idea
  cada uno, casi todos sin física; `tests/eqsolve.test.js` comprueba lo que da cada uno.
  **Hojas** (reglas de Franco, 01/01/2027; reemplazan una sola hoja con «Mis hojas»): «cada hoja está asociada a una
  pestaña… una pestaña puede tener varias… los parámetros no se mezclan entre pestañas… los ejemplos viven en un
  mundo aparte, el usuario puede modificarlos, pero nada se guarda». Un solo desplegable: las hojas de la pestaña,
  «+ Nueva hoja» y los ejemplos. La primera hoja lleva el nombre de la pestaña, las otras «(2)», «(3)»…; un lápiz
  renombra y una papelera borra (con «Deshacer»; el cartel se va solo a los 8 s o al escribir, y Ctrl+Z
  recupera la hoja mientras la ventana esté abierta). Se guardan en `model.eq = { sheets: [{ no, name, text, start, unit,
  units }], at }`, también en el archivo y en el enlace, fuera de «deshacer»; si el QR del informe queda demasiado
  grande, va sin ellas. **«Cargar parámetros»** muestra los de la pestaña con casillas, ninguna marcada, y escribe los
  marcados como líneas de la hoja: un número como está escrito, una fórmula como su valor con la fórmula de comentario.
  Un nombre que ya está en la hoja no se pisa; una matriz no se puede cargar. Un cálculo sin
  incógnita (`x = 20/200e-6`) también es un resultado; un número solo (`x = 5`) no. Ctrl+Z y Ctrl+Y tienen su propio
  historial, uno por hoja: el del navegador se pierde cuando la ventana se redibuja. Lo guardado antes se convierte al abrir
  (`clean` en `js/eqtool.js`): cada texto pasa a ser una hoja, con los valores que tomaba de Paramètres escritos en ella.
  **También en el simulador de circuitos** (02/01/2027): abre estos mismos archivos (`js/ranges.js`, `expr.js`, `units.js`,
  `eqsolve.js`, `eqtool.js`, `css/eqtool.css`); lo que cambia allá (ejemplos, valores de los componentes) entra por
  `BQ.eqhost` (`circuit-simulator/js/eqhost.js`). Después de tocarlos, correr `circuit-simulator/tests/eqtool.test.js`.

- **Lista de los parámetros donde se escribe un valor** (30/12/2026; Franco: «ahora hay que recordar el nombre del
  parámetro»; eligió sobre un mockup el botón en el campo, entre tres opciones). Cada campo que acepta un parámetro
  lleva una flecha que abre la lista: nombre, descripción y valor, primero los de la unidad del campo. También se
  abre sola al escribir una letra y filtra por nombre, por letra griega («omeg» → ω0) o por descripción (desde tres
  letras). Un clic agrega el nombre donde está (o estaba) el cursor; sin cursor, al final. Solo toma el lugar de un número
  solo, de la parte seleccionada o de un nombre a medio escribir (31/12/2026, Franco, desde el iPhone: «se borra la
  función. No debería reemplazar, sino agregar»). Junto a otro valor, sin operador, pone un `*`. Enter
  acepta la fila marcada, salvo que lo escrito ya signifique algo ahí (`u`, `t`, un estado, una función); Tab solo
  acepta si se eligió con las flechas. En el teléfono la flecha no abre el teclado. Está en los valores de los bloques,
  Si / Sinon, ecuaciones de estado, bloque Meteo y Simulación; en los textos (f(t), ecuaciones de estado, herramienta
  de ecuaciones) es un botón «Paramètres»; en la vista Liste de Paramètres, solo la lista al escribir.

### 16.2 No está en la v1

- La vista Mesures / Balayage del §5.7 (hecha y luego quitada a pedido de Franco: ver 16.1, Tracés).
- Propagación de unidades por los cables y sus avisos (§7.4): la dimensión se verifica en Paramètres; la unidad
  de la salida de un bloque es una etiqueta que escribe el usuario.
- Export `.mat` (§12).
- Quiz (fase 6).
- PID discreto y función de transferencia en z, varios períodos de muestreo, cables
  vectoriales (§9.3), subsistemas, barrido de dos parámetros. (Fonction de transfert, Dérivée, bloques
  discretos y Bruit: hechos el 24/12, §8 bis y §11.3.)
- Cables sueltos: un cable siempre termina en una entrada (no queda a medio dibujar al cerrar la app).
- En los tracés: un punto sobre cada curva en el cursor (hay la línea vertical), «Empiler», pestañas de tracés
  creadas por el usuario (hay tres vistas fijas), flechas x→ y dx/dt, superficies de conmutación en el plano de
  fase, barra de color del barrido, «Atténuer», la entrada dibujada en punteado con la respuesta (§15, punto 19).
- «Avancé» (tolerancias) en Simulation; «bloques en tope» en Dynamique.
- Puentes en los cruces de cables (§15, punto 21).
- Tests contra `scipy` (§13): el péndulo se verifica contra la serie de su período.
- Asas arrastrables sobre la vista previa de una entrada o sobre una característica.

### 16.3 Cambios respecto del cahier

- El **nombre y el valor de una señal** se escriben sobre su bloque (no sobre el cable): entre bloques cercanos
  el cable no tiene lugar para el texto.
- «Valeurs» y «Noms» se encienden en el menú (no hay chip sobre el diagrama).
- El bloque «Comparateur» se llama **Détecteur de seuil** (en francés, «comparateur» nombra al sumador + / −).
- En un teléfono acostado la app usa la disposición de dos columnas, no la hoja inferior.
- Estilo DIN: versión simple (sector lleno para el «−» del sumador, respuestas indiciales en el integrador y
  la ganancia).
- El texto de un bloque no gira con él (queda legible); giran sus puertos, el triángulo de la ganancia en
  estilo Laplace y el símbolo del conmutador.
- El signo ∫ del integrador es un trazo dibujado, no un carácter: cada fuente lo ponía a otra altura.
- **Una sola familia tipográfica** (pedido: la cursiva serif mezclada con la sans quedaba fea): los nombres van
  en la cursiva de la misma sans del resto; ya no hay serif, ni monoespaciada en el esquema ni en las tablas
  (los números se alinean con cifras tabulares). La monoespaciada queda solo donde se escribe código: el
  texto de Paramètres y los campos de expresión.

## Unidad de una señal en las gráficas (30/12/2026)

Pedido de Franco: «en los plots, falta la posibilidad de cambiar el display units. Útil para hacer cambio cómo m3/h a L/min».

- En la barra de las gráficas, la etiqueta de cada señal que tiene unidad (subrayado punteado) abre un menú: campo para escribir la unidad, sugerencias de la misma magnitud tomadas del catálogo (`BQ.units.CAT`), y «Unidad del bloque (…)» para volver.
- Se guarda por señal en el modelo: `model.plots[0].du = { clave de señal: 'L/min' }` (viaja con el archivo y el enlace; entra en deshacer).
- Solo cambia lo que se dibuja: curvas, ejes, cursores, plano de fase, barrido e informe PDF. El esquema (valores sobre los bloques), el cálculo y las exportaciones CSV y unditas siguen en la unidad del bloque.
- Código: `app.unitRatio(base, u)` (null si no es la misma magnitud), `app.plotUnit`, campos `pu`/`pk` en `app.signals()`, `app.view(res, true)` (variante para las gráficas), `plots.inPlot`, `plots.setUnit`.
- No se convierte entre °C y K (la app no maneja el desfase); una unidad de otra magnitud se rechaza con una frase.
- Prueba: `tests/ui.check.js` parte 3 («unit in the plots»).

## Señales en SI (31/12/2026)

Franco preguntó qué pasa al dividir por T con T en minutos: «a mi me da confusion incluso. Por lo que entiendo, si decidimos usar unidades, bloquitos convierte todo a SI en las señales, no?». No era así: la unidad de un bloque decía en qué estaban sus números, y por el cable iba el número escrito (5, no 300). Reemplaza lo dicho el 27/12 sobre los números sin unidad de un bloque.

- **Regla.** Toda señal circula en SI. La unidad de un bloque es la unidad en que se escribe y se muestra.
  - Un número escrito en un campo de un bloque (o un parámetro sin unidad, o `t`) está en la unidad mostrada de esa señal y se convierte al leerlo: valores de las fuentes, valor inicial, límites de la saturación, umbrales, puntos de una tabla. El panel escribe la unidad junto al campo.
  - Un parámetro con unidad ya está en SI: no se multiplica otra vez.
  - Sin unidad escrita, se muestra en la que transmite la entrada (suma, saturación, retardo, ganancia sin unidad).
  - Fórmulas, ganancias y coeficientes de una función de transferencia: todo en SI. `u > 3` con u en l/min compara con 3 m³/s: aviso en amarillo que propone un parámetro (`p = 3 [l/min]`).
  - °C no se convierte (la app no maneja el desfase).
- **«Verificar las unidades» apagado** quita los avisos y las propuestas, nunca las conversiones: un interruptor de avisos no debe cambiar un resultado.
- **Esquemas de antes.** `model.ui.si`: `true` es la regla nueva; `false`, la anterior. Al abrir un esquema que no lo dice, `BQ.dims.matters` mira si la regla cambia algo: si no, pasa a `true` sin decir nada; si sí, queda en `false` con los mismos resultados y una barra arriba ofrece «Pasar a SI» (se deshace) o «Dejar así» (`ui.siKeep`); el menú lo sigue ofreciendo. Vale para archivos, enlaces, pestañas guardadas y el código QR del informe (el QR nuevo dice siempre `si`; uno sin él es de antes).
- **Ejemplos**: todos con `si: true` y los mismos valores mostrados. «Batería» y «eólica» ya no llevan la ganancia 1/3600.
- **Código**: `js/dims.js` (regla, `scale`, `unitOf`, `inUnit`, `matters`), `js/engine.js` (`cx.sc`), `js/blocks.js`, `js/bloc.js` (paneles), `js/app.js` (`normalize`, `siBar`, `shorten`).
- **Pruebas**: `tests/si.test.js`; `tests/dims.test.js` cubre la regla anterior; `tests/ui.check.js` partes 5, 6 y 7.

## Subsistemas y bibliotecas (31/12/2026)

Franco: «no podemos compartir un bloque, porque no podemos hacer subsistemas... ahí está el problema mayor». Pidió enlace, sin enlace y enlace que se rompe; desarrollar; qué pasa con los parámetros; copiar entre pestañas. Después del plan y del mockup: «me gusta. Implementar TODO y merge a main.»

**Modelo.** Un bloque `sub` apunta con `def` a un original de `model.defs`: `{ name, desc, icon, author, params, blocks, wires, notes, nid }`. Sus entradas y salidas son los bloques `inp` y `outp` de adentro, en el orden de la lista. Dos cajas con el mismo `def` están enlazadas; romper el enlace hace una copia del original (`was` recuerda de cuál, para volver a enlazar).

**Cálculo.** `BQ.sub.flat` abre las cajas antes de simular: el motor ve un esquema de un solo nivel, con bloques llamados `b2/i4`, así que las curvas son las mismas con cajas y sin ellas. Cada bloque se evalúa con los parámetros de su caja (`scope`). `run.flat` guarda nombres, ámbitos y a qué señal real corresponde cada salida de una caja (`alias`). Una caja no puede contenerse a sí misma.

**Parámetros.** Adentro solo existen los de la caja. Cada línea de sus Parámetros que es un número es un campo de la caja afuera, en la unidad de esa línea; se escribe un número o una expresión de los parámetros de afuera. Cada caja tiene sus valores, aunque esté enlazada. Se puede barrer el valor de una sola caja (`sweep.box`).

**Agrupar** (Ctrl + G): los parámetros que usan los bloques entran en la caja y siguen a los del esquema (`a` = `a`), que no cambian. **Desarrollar** (Ctrl + Mayús + G): lo contrario; un nombre que ya existe con otro valor toma el de la caja (`a_Tanque2`).

**Copiar y pegar.** En el mismo esquema la caja se pega como estaba (enlazada o independiente) y un cartel deja cambiarlo con un clic. En otra pestaña llega independiente y con sus valores como números, y el cartel dice cuáles.

**Bibliotecas.** Franco: que viva en el navegador «no me sirve, pues los estudiantes cambian de máquina».
- Nivel 1: el esquema lleva sus cajas en el archivo, el enlace y el QR; un bloque solo se comparte por enlace o archivo (`share.items`). Al abrirlo, una ventana lo muestra antes de ponerlo.
- Nivel 2: la biblioteca del curso está en el repo (`library/ds46.js`), con su enlace `?bib=ds46`. El original recuerda de dónde viene (`lib`, `libv`, `base`).
  **Oculta desde el 2/1/2027** (Franco: «ni debería existir aún»): `"away": true` en `library/ds46.js`. No aparece en «Más», ni en la lupa, ni en la ventana de «Mis bloques», y `?bib=ds46` abre la app normal; la guía para IA no la nombra. Los esquemas que ya usan sus bloques se abren, se simulan y se actualizan igual. Para mostrarla de nuevo: quitar esa línea. Las cajas del PID (`library/std.js`) no cambian.
- «Mis bloques» queda en el navegador, y la app lo dice.
- Nivel 3, biblioteca de grupo con servidor: más adelante.

**Actualizar.** La app avisa que hay una versión nueva y qué entradas o salidas cambian; no actualiza nada sola. Al actualizar, los cables siguen a cada conector por su nombre. Si la simulación ya no corre, la barra lo dice; «Volver a la versión anterior» conserva los demás cambios hechos entretanto.

**Paleta.** Los grupos nuevos no agregan botones a la izquierda: el sexto botón, «Más», abre la lista (Otros, Mis bloques, bibliotecas por tema) y toma el nombre del grupo elegido. La lupa busca también en las bibliotecas.

**Informe PDF.** Después de los ajustes, una sección por original: su diagrama, los valores de la primera caja y sus bloques.

**Correcciones de Franco (30/12, noche, Tahití).**
- La barra «Salir» y las de aviso van siempre arriba del esquema y solo sobre su ancho, también con las gráficas al lado (filas 1 a 3 de la grilla `dock-side`).
- Ejemplo «Cascada de tanques: subsistemas» (Fluidos, 31/12; Franco: «faltan ejemplos de subsistemas con y sin link»): dos cajas enlazadas (`d1`) y una independiente (`d2`, con un segundo orificio). Sus interiores están escritos en `js/examples.js`, no vienen de la biblioteca: así el ejemplo no recibe avisos de versión nueva.
- Los puertos, vistos desde adentro (31/12): entrada verde y salida naranja (`--pin`, `--pout`), la palabra adentro (no depender solo del color) y su número, «Entrada 1», «Salida 2»: el de la caja contando de arriba hacia abajo (`BQ.sub.portNo`). Desde afuera la caja muestra los nombres, en ese mismo orden. Un error, un aviso o un lazo tapan el color. Sin flecha en el lado libre: Franco la quitó el 31/12, parecía que ahí había algo por conectar.
- El icono de enlace, en la esquina de abajo a la izquierda. El nombre de una caja puede ocupar varias líneas si se marca «Nombre en varias líneas» (entonces Intro pasa a la línea siguiente; sin marcar, el campo es de una línea; desmarcar junta el nombre en una): `b.nl` guarda los cortes, `b.name` es siempre el mismo texto en una línea (lo que lee todo lo demás); `BQ.sub.lines(b)` da las líneas.
- «Copiar» está en la barra de la selección. Con algo copiado y nada seleccionado, la misma barra ofrece «Pegar aquí», donde se tocó el fondo por última vez: es la manera de pegar con el dedo.
- El conector de una caja muestra la lista ordenada de las entradas o salidas, con «Subir» y «Bajar».
- Ganancia escrita como número: se dice la unidad que debe tener, a partir de lo que entra y lo que sale, o por qué no se conoce (`gainUnit`, js/bloc.js).

**Desactivar** (Franco: «así una parte a medio terminar se puede deshabilitar y permite simular el resto»; Ctrl + Mayús + X). `b.off: true`: ni el bloque ni el interior de una caja apagada se calculan, y no dan errores. Quien lee su señal lee 0: `BQ.sub.flat` pone una fuente propia, `#0`, sin unidad fija y que no aparece entre las señales. El estado de la simulación dice cuántos hay.

**Touchpad.** Dos dedos mueven la vista; un movimiento empezado así ya no se toma por la rueda de un ratón (zoom) cuando va derecho hacia arriba o abajo. En Windows, Chromium pide al sistema que mantenga el movimiento de dos dedos en la dirección en que empezó (`RAILS_X`, `RAILS_Y` en direct_manipulation_helper_win.cc): la página recibe `deltaX` o `deltaY` en cero y no puede evitarlo. Para eso, la barra espaciadora mantenida mueve la vista con el puntero, sin apretar ningún botón; sola, sigue mostrando todo el esquema.

**Pruebas**: `tests/sub.test.js`; `tests/ui.check.js` parte 7; pantallas «boxes» de `tests/layout.check.js`.

## Pestaña «Árbol» (31/12/2026)

Franco: la parte derecha se desaprovecha cuando no hay nada seleccionado; quiere ahí el árbol de los componentes, en una pestaña más (no el panel partido en dos: «la mitad del espacio es poco»), donde se siga leyendo que no hay nada seleccionado y se vea dónde está el elemento elegido; con un botón para ir a las propiedades y otro para renombrar.

- `js/tree.js`. Árbol y esquema tienen una sola selección. Clic en el esquema: la fila se marca y se abre su rama. Clic en una fila: el esquema va al bloque (entra en su caja) y el árbol queda. La flecha solo despliega.
- Con el árbol abierto, seleccionar o colocar un bloque no cambia de pestaña (`app.toSel`); el doble clic, «Ajustes» y un error sí llevan a Bloque.
- Orden: entradas, bloques en el orden en que se pusieron, salidas, textos. Las ramas abiertas y la posición se guardan con la pestaña del esquema mientras la app está abierta, no en el archivo.
- El nombre de un bloque común es el de su señal de salida: ahí el botón dice «Renombrar la señal de salida» (Franco: «si no, no se entiende qué señal»); en cajas, conectores y textos, «Renombrar».
- Renombrar se hace en la fila (también F2): Intro o salir del campo acepta, Escape deja como estaba. Mismas reglas que el campo «Nombre». Dentro de una caja enlazada el nombre cambia también en las otras, y se dice cuáles; el nombre de la caja es solo suyo. Un bloque que no muestra nombre (Stop) no se renombra, y se dice.
- Un bloque con varias señales de salida (ecuaciones de estado) las muestra debajo, una fila cada una (Franco: «debería aparecer función y dos elementos abajo»); con una sola, es una fila con su nombre. Elegir una señal (`S.outSel`) selecciona su bloque y resalta su punto en el esquema. Renombrarla la cambia en las ecuaciones; las de matrices (y1, y2) y las derivadas no se cambian desde el árbol.

**Pruebas**: `tests/ui.check.js` parte 4; pantallas «tree» de `tests/layout.check.js`.

## Unidades en los cables (31/12/2026)

Pedido de Franco: «me gustaria buscar una manera que se muestren, además, y como opcion turn on/off, las unidades de las señales». Entre tres maneras eligió («implementar la 2») un solo control con tres posiciones: **No · Del bloque · SI**.

- **Control**: en el menú, junto a los nombres y los valores. Se guarda en el esquema (`model.ui.wu`: ausente, `block` o `si`), así que viaja con el archivo, el enlace y el QR, y se deshace. Un esquema nuevo empieza en «No».
- **Etiqueta**: solo la unidad, en verde vivo (`--wu`; Franco no quiso el gris ni el azul petróleo: «algo que sea distinto de la gama "negro"»), sin repetir el nombre; una por señal, cerca de su salida, aunque el cable se ramifique. Se ubica sola donde no tapa bloques, nombres, signos ni cables (`js/wirelab.js`).
- **Del bloque**: la unidad en que el bloque muestra su señal (escrita o deducida). **SI**: la del número que circula. Se nombra como la escrita: rad/s para tr/min, N·m para kN·m (no J). °C queda °C, porque la app no lo convierte.
- **°C a través de los bloques** (1/1/2027): antes, un bloque sin unidad escrita que recibía °C se deducía en K. Ahora un retardo, un límite, un filtro o una ganancia 1 conservan °C; una diferencia de dos °C es K; la media de dos °C es °C. En `js/dims.js`, `c` cuenta cuántas veces entra el cero de °C en el número. Cambia solo el nombre de la unidad, nunca un resultado.
- **«?»**: unidad desconocida. Al tocarlo, un mensaje dice qué bloque mirar: se remonta por los cables hasta el primero que no la tiene. **«–»**: señal sin unidad (un cociente, un seno, 0 o 1, o «1» escrito en el bloque). El panel del cable dice lo mismo, con las dos unidades, también con las etiquetas apagadas.
- **Esquemas de antes** (`ui.si: false`): sus señales no están en SI. La posición «SI» no se puede elegir y el menú dice por qué; si el archivo la pedía, se muestra la del bloque.
- **Subsistemas**: una caja muestra la unidad del bloque interior de donde sale la señal, y una entrada, la del cable que llega a la caja. Una señal apagada no lleva etiqueta.
- **Informe PDF**: el diagrama sale como se ve en pantalla.
- Elecciones de Claude, sin confirmar por Franco: el dibujo de la etiqueta, «?» y «–», empezar en «No», guardar la elección con el esquema, bloquear «SI» en los esquemas de antes.
- **Pruebas**: `tests/wirelab.test.js`; `tests/ui.check.js` parte 9.

## Barras de desplazamiento (31/12/2026)

Franco, sobre la del menú: «es impercreptible, hacerla un poco mas gruesa, y mas oscura». Ya lo había pedido en otras pantallas. Causa: Firefox y Edge en Windows 11 dibujan la suya de 3 px y la esconden, y una página no puede evitarlo. `js/vbar.js` dibuja la barra vertical de la app (14 px, oscura, presente mientras haya algo fuera de la vista) en el menú, el panel, las ventanas, las gráficas y las listas; una zona nueva que se desplace se agrega a su lista `SEL`. El editor de texto de Parámetros y las horizontales usan la del navegador, más gruesa y oscura.

El menú termina con «Ajustes» (desde el 1/1/2027; antes, con «Estilo de los bloques»).

## Constante `eps` en las fórmulas (1/1/2027)

Franco: «y no falta la constante eps?». `eps` vale 2,22·10⁻¹⁶, como `%eps` en Scilab. No es un nombre reservado: un parámetro o una señal que se llame eps (rugosidad, emisividad) tiene prioridad (`SOFT` en `js/expr.js`). En «Outil équations» un eps sin valor sigue siendo una incógnita.

## Ajustes y tema oscuro gris (31/12/2026, Tahití)

Franco: «poner un Settings, y llevar ahí dentro Block Style»; «el dark mode azul no me gusta, pero no quiero eliminarlo», y elegir en Settings entre el azul y «el mismo look de unditas (un gris)».

- **Ventana «Ajustes»** (`settingsWindow`, `js/app.js`): última línea del menú, también en el teléfono. Cada opción lleva un dibujo, se aplica al instante y la ventana queda abierta.
- **Estilo de los bloques**: como antes, se guarda con el esquema y se deshace.
- **Tema**: Claro · Oscuro azul · Oscuro gris, una sola elección. Se guarda en el navegador: `bq.theme` (light, dark) y `bq.dark` (blue, gray). El botón 🌗 alterna entre el claro y el último oscuro elegido. Quien ya usaba el oscuro sigue en el azul.
- **Gris**: clases `dark gray` en `<html>`; colores de `src/styles/base.css` de unditas (#1e1e1e, #252525, #2d2d2d; botones #1976d2 con texto blanco). Las barras de desplazamiento son más claras que las de unditas, para que se vean.
- **CSS**: lo que se rellena con el color de acento usa `--fill` y `--fill-fg`; `--accent` queda para textos, trazos y bordes. En el claro y el azul son iguales.
- **Pruebas**: `tests/ui.check.js` (Ajustes); pantalla «window: the settings» de `tests/layout.check.js`.

## Tema sepia y botón que recorre los temas (2/1/2027)

Franco: «qué opinás de un theme sepia, para las dos aplicaciones. además, el boton de theme debería recorrer todos los
themes». Igual en Bloquitos y en el simulador de circuitos.

- **Sepia**: un tema claro, clases `light sepia` en `<html>`; variables en `html.sepia` (`css/style.css` de cada app).
  Papel crema, tinta marrón; los colores que se leen sobre la crema son algo más oscuros que sobre blanco. Las curvas
  tienen su propia serie: `COL.sepia` (`js/plots.js`) y `SLOTS.sepia` (`js/ivplot.js` del simulador).
- **Botón 🌗**: claro → sepia → oscuro gris → oscuro azul → claro, y muestra un momento el nombre (`app.nextTheme`).
  «Ajustes» muestra los cuatro en ese mismo orden.
- **Guardado**: `bq.theme` (light, dark), `bq.light` (white, sepia), `bq.dark` (blue, gray); `dcs.*` en el simulador.
- El PDF, las imágenes y la hoja de las notas siguen en blanco.
- Un color nuevo se prueba en los cuatro temas.

## Menú «Herramientas» (1/1/2027)

Franco, sobre la herramienta de ecuaciones: «es una herramienta muy buena, y está escondida»; propuso un menú
desplegable con el icono de una herramienta en la barra superior, y sacar el botón de ejemplos, «pues ya está dentro
del menú». Hecho: botón con una llave (`#toolBtn`, `data-menu="tools"`) junto al menú, con su texto si hay lugar y
solo el icono en teléfono y tableta. Abre «Datos físicos» y «Herramienta de ecuaciones», cada una con una línea que
dice para qué sirve (`toolsHTML` en `js/app.js`); en un teléfono es también una lista corta, no la hoja del menú.
Los botones de Paramètres siguen. Los datos se pueden insertar con el panel cerrado: se abre en Paramètres.
Los ejemplos están en el menú ☰; la guía animada los abre desde ahí (su frase y su voz no cambian).

## PID, limitador de velocidad, juego, cuantificador y señal desde un archivo (1/1/2027)

Franco eligió estos bloques de la lista de Xcos. Sobre el PID: «me gustaría que sea un subsistema así se pueden ver
las tripas hechas con bloques» y «el usuario debe poder elegir Ki Kd o Ti Td».

**PID** (`library/std.js`, `X.pid…` en `js/sub.js`, `pidEd` en `js/subui.js`)
- Dos cajas, en «Dinámica» (`std/pid`) y «Discreto» (`std/pidz`), con una entrada, el error `e`. «Entrar» muestra los
  bloques; se pueden modificar, como los de cualquier caja. La biblioteca `std` está oculta (`hidden`): las cajas se
  colocan desde la paleta, y en un archivo se escriben `{type: 'sub', lib: 'std/pid'}`.
- Continuo: derivada filtrada con integrador y resta (1/Tf). Digital: entrada bloqueada en k·Ts, retardos z⁻¹, Euler
  hacia atrás; Ts es el de la simulación.
- **Ki, Kd o Ti, Td**: las tripas usan siempre Ki y Kd; con `b.pid.form = 'T'` el panel muestra Ki = Kp/Ti y
  Kd = Kp·Td. Cambiar de forma convierte los valores sin cambiar el resultado.
- Casillas P, I, D; límites umin y umax; anti-windup por retorno (lo que el límite recorta vuelve a la integral con
  ganancia 1/Tt). Sin límites el anti-windup no interviene.
- Dibujo (versión 2 de las cajas, 1/1/2027; Franco: «está medio desordenado»): D en la línea de la salida, P arriba, I
  abajo con el retorno del anti-windup, y ningún cable se cruza. Un esquema que ya tiene la caja recibe el aviso
  «Actualizar»; los valores se conservan y el resultado es el mismo.
- Valores por defecto (elección de Claude): Kp = 1, Ki = 1, Kd = 0,1, Tf = 0,01 s (0 en el digital), ±10, Tt = 1 s.
- Unidades: Ki se toma en [Kp]/s y Kd en [Kp]·s solo como suposición (`guess` en `js/dims.js`): si no concuerda con lo
  escrito, no hay aviso.

**Bloques con memoria** (`rate`, `play` en `js/blocks.js`, `mem: true`)
- Limitador: una velocidad para subir y otra para bajar; parte del valor de la entrada en t = 0. Juego: la salida sigue
  a la entrada a medio juego de distancia.
- La memoria se fija al final de cada paso con `cx.keep`, después de los historiales: así un retardo que lee dentro
  del paso ve todavía la memoria anterior.
- `moded(all, L, which)` da el rango de un bloque que es ahora una señal, ahora otra (§11.2).
- Un lazo algebraico que pasa por uno de ellos se rechaza (`err_algloop_mem`): la salida depende de sí misma en el
  mismo instante y el número de eventos no tiene fin. Un integrador o un retardo en el lazo lo resuelve.

**Cuantificador**: escalones iguales, al más cercano o hacia abajo; cada cambio de escalón es un evento.

**Archivo** (clase `fichier` de la fuente, `js/filesrc.js`): CSV con tiempo y valores; el usuario elige las columnas y
la unidad; entre dos puntos, recta o escalón. Los datos viajan dentro del esquema. Si no entran en un enlace o un QR,
la ventana de compartir lo dice y ofrece guardar el archivo.

**Pruebas**: `tests/pid.test.js`, `tests/xcos.test.js`, `tests/ui.check.js` (parte 3). Además, esquemas al azar: 2700
con los bloques de antes, idénticos a la versión publicada; 764 con los nuevos, iguales a una tolerancia muy fina.

`tools/check.js` no cargaba `js/ranges.js` ni las bibliotecas: corregido.

## Simulaciones largas: botón «Simular» y cálculo aparte (1/1/2027)

Pedido de Franco, con una fuente buck síncrona de 100 kHz y su PID (20 ms: unos 8000 eventos, 3 a 4 s): ver si no hace
falta un botón RUN. Cada cambio, hasta mover un bloque o escribir una letra, congelaba la página. Aprobó las tres partes.

- **No se vuelve a calcular lo que ya está calculado.** `BQ.simrun.keyOf` da un texto con todo lo que entra en el cálculo;
  lo que solo es aspecto (`LOOKS`: lugar, nombre, giro…) queda afuera. Un campo nuevo de un bloque entra solo en la clave,
  que es el lado seguro: si es de aspecto, agregarlo a `LOOKS`. Se guardan los 4 últimos resultados (deshacer, cambiar de pestaña).
- **Límites** (`BQ.simjob.limits`): hasta 200 ms, en la página y en el acto, como antes; pasado ese tiempo se abandona
  (`tick` de `engine.simulate`) y se rehace en un Web Worker; si la última tardó más de 500 ms, los cambios ya no simulan solos:
  quedan las curvas de antes, atenuadas, con «Curvas de antes del último cambio» y «Simular». Abrir un esquema sí lo simula.
- **Worker** (`js/simworker.js`): recibe el esquema, no el sistema compilado (las funciones no se envían), y rehace todo con los
  mismos archivos. «Detener» lo termina. Abierta como archivo (`file://`) no hay worker: se calcula en la página, sin «Detener».
- `app.run.wait`: `''`, `'busy'` o `'stale'`; entonces `run.res` es null y `app.shown()` da el último resultado.
  CSV y PDF esperan la simulación que falta (`app.upToDate`); unditas pide simular primero (la pestaña se abre con el clic).
- Pruebas: `window.BQ_SIM = { sync: Infinity }` deja todo en la página, para que no dependan de la máquina.

## Las gráficas en otra ventana (1/1/2027)

Pedido de Franco, para trabajar con dos monitores (o con el proyector en clase). Botón «Otra ventana» en la barra de las
gráficas, entre «Agrandar» y la cruz. Las propiedades se quedan con el esquema.

- **Cómo está hecho** (`plots.html`, `js/plotwin.js`, `js/plotpage.js`): la ventana nueva carga su propia copia de `plots.js`,
  `cursors.js` y Plotly, y lee todo lo demás de la página que la abrió (`BQ = Object.create(opener.BQ)`). Hay un solo modelo y
  un solo historial. Mientras está abierta, `BQ.plots` y `BQ.cursors` de la app **son** los de la otra ventana: quien llama a
  `BQ.plots.render()` no se entera. No guardar `BQ.plots` en una constante.
- El zoom, los cursores y las trayectorias agregadas van y vuelven (`plots.handover`, `plots.take`).
- Vuelven al cerrar la ventana, con «Traer de vuelta» (allá o en la etiqueta que flota abajo a la izquierda del esquema; la tira de todo el ancho, de la primera versión, «ocupa mucho», Franco) y con los botones de disposición.
- Recargar cualquiera de las dos las vuelve a unir; cerrar la app cierra la ventana. Si se publicó otra versión entre tanto, la
  ventana no se abre y la app muestra su aviso de versión nueva.
- La animación usa la imagen de la ventana que esté a la vista (`frame` en `plots.js`): una ventana tapada no tiene imágenes.
- No aparece en pantallas táctiles ni donde las gráficas son una pestaña del panel; desde un archivo (`file://`) no funciona
  y lo dice. Se recuerda el tamaño y el lugar, pero Chrome no deja abrirla en otro monitor sin un permiso
  (Window Management API), que no se pide: se arrastra.
- Corregido de paso: una gráfica agregada con las otras ampliadas mostraba todo el tiempo, y sus números parecían ser los de las otras.
- Pruebas: `tests/ui.check.js`, parte 6, solo en Chromium.

## La lista «+ señal» de las gráficas (1/1/2027)

Franco: «falta un buscador de señales ahí mismo. y no entiendo el orden que le das a las señales» (era el de creación de los bloques).

- **Orden** (`plots.sigGroups`): primero las trazadas, en el orden de sus curvas; después las demás por nombre (sin distinguir
  mayúsculas ni acentos, x2 antes que x10), las de la página primero y luego las de cada subsistema juntas, bajo el nombre de su caja.
  Los dos ejes del plano de fase también van por nombre.
- **Buscador** arriba, fijo: cada palabra escrita debe estar en el nombre (con el de su caja); `vr1` encuentra `V_R1`. Flechas y Enter
  marcan sin soltar el teclado. En un teléfono el teclado no se abre solo.
- La lista queda abierta al marcar varias y ninguna línea cambia de lugar: el orden es el del momento en que se abrió.
- Pruebas: `tests/ui.check.js`, parte 7.

## Señales ocultas y ajuste de las gráficas (1/1/2027)

Franco: «el doble click para auto-escalar no tiene en cuenta cuando hay señales ocultadas».

- Doble clic, doble toque y «Ajustar todo» ajustan el eje y a las señales visibles (`fitView` en `plots.js`, por la opción
  `getFitView` de `plot-interactions.js`, que no se modificó); x vuelve a la duración completa. Con todas ocultas, a todas.
- Ocultar una señal (clic en su nombre en la leyenda) no mueve los ejes: los mueve el doble clic.
- Una señal oculta sigue oculta cuando las gráficas se vuelven a dibujar (antes reaparecía con cualquier cambio). No se guarda
  en el esquema: abrir otro, cambiar de pestaña o quitarla y agregarla la muestra. Va y viene con la otra ventana.
- Después de ese ajuste, una simulación nueva se ajusta a las mismas señales (`gd._bqOut`), como sin señales ocultas.
- En un barrido, el nombre en la leyenda oculta todas las curvas de la señal. Los cursores no marcan un punto sobre una oculta.
- Pruebas: `tests/ui.check.js`, parte 9, «hidden signal».

## Ventana «Compartir por enlace» sin el texto del enlace (1/1/2027)

Franco: «queda feo poner el texto del link, no hace falta».

- Quedan la nota, «Copiar el enlace» y el QR. Ni el enlace ni su número de caracteres están a la vista; vale también para compartir un bloque.
- Si el navegador no deja copiar, se dice y el enlace aparece seleccionado, para copiarlo a mano (antes decía «Copiado» igual).
- Enlace demasiado largo para un QR: una línea de texto, sin la franja blanca.
- Pruebas: `tests/ui.check.js`, parte 6, «share».

## Aviso de Δt y método usado por «Automático» (1/1/2027)

Franco tenía un triángulo de 10 µs con Δt = 10 µs: un punto por período, y la curva siempre en 0. Y: «cuando se elige Solver
automático, no se avisa cuál se utilizó».

- **Detección** (`missed` en `engine.js`, antes de reducir los puntos del solver a la grilla de Δt): si entre dos puntos dibujados
  la señal se aleja de los dos en más del 5 % de su amplitud total, los puntos la esconden. `res.miss[señal]` es el Δt que hace falta:
  20 puntos por ciclo (el ciclo corto, percentil 10) si hay 20 ciclos o más; si no, 10 puntos en el pulso más corto. Una señal que se
  repite y ya tiene sus 20 puntos no avisa, aunque algunos pulsos sean más finos. Solo ve lo que vio el solver.
- **Aviso** (`app.dtSays`, en la barra `#simBar`, también en la otra ventana): solo para señales trazadas contra el tiempo, con todas las
  simulaciones de un barrido. El botón pone Δt (redondeado a 1, 2 o 5) y se deshace; Δt nunca cambia solo, porque también fija los
  puntos del CSV. Más de 100 000 puntos: sin botón, pide acortar la duración. La cruz lo oculta hasta que cambie algo de lo que dice.
- El ejemplo del parque eólico escondía ráfagas de 2 minutos: ahora tiene Δt = 60 s. Ningún ejemplo avisa.
- **Método usado**: línea en la pestaña Simulación, bajo la elección del método (`panel.methodUsed`), y en el informe PDF: Dormand–Prince,
  Radau IIA, los dos con sus pasos, o ninguno si no hay estados. En un barrido, el de la simulación elegida.
- Pruebas: `tests/simrun.test.js` y `tests/ui.check.js`, parte 8.

## El panel del teléfono, hasta arriba de todo (1/1/2027)

Franco, con una captura del iPhone: «¿por qué no se maximiza hasta arriba de todo? En iPhone sería muy útil para tener más espacio».

- La hoja tiene tres alturas: barra sola, media y **pantalla completa** (`S.sheet = 'full'`), que oculta el
  encabezado y las pestañas de los esquemas. Con `env(safe-area-inset-top)`, para la isla cuando la app está en la pantalla de inicio.
  La altura intermedia «hasta el encabezado», la máxima de antes, se quitó (Franco: «Quitarla»).
- Se llega con ⌃ o arrastrando la barra; un arrastre largo va de una punta a la otra (la altura más cercana al dedo). Para volver:
  ⌄, resaltado en azul, arrastrar hacia abajo, o un toque en la barra.
- «Animación» va en la línea de «Tiempo / Plano de fase» y «Cursores» (Franco: «ocupa una línea muy preciosa para el espacio de un
  iPhone»): los tres, más apretados por debajo de 430 px, entran desde 360 px en los tres idiomas; más angosto, quedan los signos. Con una letra más ancha
  cede la palabra «Cursores» y queda «A|B».
- Pruebas: `tests/ui.check.js` («the heights of the sheet») y `tests/layout.check.js` («sheet: full, the plots»). Sin probar en Safari real.

## Varias páginas abiertas, y el teléfono que cierra una (1/1/2027)

Franco, en iPhone: unditas no abrió un barrido de 84,5 MB y «bloquitos se reinicia con un modelo distinto».

- **Causa de la pérdida** (reproducida): todas las páginas de Bloquitos comparten una lista en el navegador, y cada una escribía la
  suya entera: una página vieja, abierta detrás, borraba los esquemas abiertos después en otra. Al recargarse, aparecía el de la otra.
- Ahora cada página agrega lo suyo a lo que hay (`js/tabstore.js`): lo que no tiene, lo deja; lo cambiado en las dos, queda dos veces. Cada
  esquema tiene un identificador en la lista (`ids`), nunca dentro del esquema. Cuál está a la vista es de cada página (`sessionStorage`).
- Al pasar a otra pestaña se guarda en el acto, y si el navegador no tiene más lugar, se dice (antes fallaba en silencio).
- **Archivo grande hacia unditas** (2/1/2027; Franco: «quiero se le entregue todo los valores, sin cambiar nada la arborescencia que ve
  unditas»): se manda siempre todo. Un archivo de más de `app.CSV_TEXT` va como `blob` más `columns`, sus números ya leídos
  (`BQ.csv.file`), y unditas no relee el texto (2,3 GB de memoria antes, 0,8 GB ahora, en Chromium). Los números son exactamente los del
  CSV. Un unditas de antes, todavía abierto, recibe el texto. Su lado: `docs/open-from-another-app.md` de `timeseries-explorer`.
  Si unditas se cierra antes de abrirlo, no se reenvía: se dice y se ofrece mandar menos (`app.lessWindow`).
- Pruebas: `tests/tabstore.test.js` y `tests/ui.check.js`, parte 5. En Safari no se pudo probar.

### Ejemplo «Convertidor buck con PID» (01/01/2027)

Pedido de Franco: «Agregar este ejemplo en la app. Mejorar el camino de la señal vo y nombrar todas las señales», y
luego «quizás la resistencia sea un if else para que su valor se divida por dos al final de la simulación».
- `buck` en `js/examples.js`, tema Eléctrico. Buck síncrono a 100 kHz, entrada de 12, 24, 6, 30 y 9 V, 20 ms, Δt = 0,5 µs.
- v_o vuelve por una sola línea debajo de todo el esquema, sin cruzar ningún cable: de ahí salen v_L y e; 1/R la toma a la derecha.
- Todos los bloques tienen nombre; las derivadas llevan prima (`i_L'`, `v_o'`). La caja es el PID de `std` con su salida
  llamada `d` en vez de `u`: es un interior modificado respecto de la biblioteca.
- La carga es un bloque *Si / Si no* que da i_o: `u/R` si `t < tR` (18 ms), si no `u/(R/2)`. v_o baja a 4,88 V y vuelve a 5 V.
- El informe PDF de este ejemplo no lleva código QR (demasiado denso con el interior del PID), solo el enlace.

## Fuente «Tabla» (2/1/2027)

Franco: «falta una source importante: tabla: el usuario va colocando t e y, y puede elegir si es stairs, o lineal».
- `{ kind: 'tableau', t: '0; 1; 2', y: '0; 5; 5', tu: 's', how: 'lin' | 'hold' }`. Dos listas separadas por «;» (signo que ninguna
  expresión usa) y no pares: un valor a medio escribir, `max(1, `, no estropea los demás. Cada casilla es un número, un parámetro o una expresión.
- Un número de t está en `tu`, uno de y en la unidad del bloque; un parámetro con unidad ya está en SI (`BL.tabRead`, `BL.tabShape`).
- Los puntos se toman en orden de tiempo, escritos como sea; dos en el mismo instante son un salto. Antes del primero y después del
  último, el valor no cambia. La señal es la misma que la de la fuente «Archivo» (`BQ.filesrc.through`), con sus eventos exactos.
- Panel (`tabEditor` en `js/bloc.js`): una línea por punto, Enter avanza y al final agrega otro, se pegan dos columnas de una planilla,
  500 puntos como máximo (más datos: «Archivo»).
- `tu`, `how`, `file` y `data` ya no se leen como expresiones al agrupar en una caja (`NOTEXPR`, `js/subui.js`): un parámetro llamado
  `h` o `min` habría cambiado la unidad del tiempo de la fuente «Archivo».
- Pruebas: `tests/xcos.test.js` y `tests/ui.check.js`.

## Curvas durante el cálculo, y al detenerlo (2/1/2027)

Franco: «cuando una simulación se para con el botón de stop, ¿no podría mostrarse el resultado de las curvas hasta ese momento?»,
y «verificar que eso no lentifique mucho».

- El worker envía cada 100 ms los puntos nuevos de la grilla de Δt (`part` en `engine.js`; son los mismos números que da al final), y cada
  simulación de un barrido cuando termina. La página los junta (`simjob.soFar`).
- **Mientras calcula** (`app.live`): se dibujan en lugar de las curvas de antes, como mucho cada 250 ms y sin pasar de un décimo del tiempo
  de la página; no se redibuja mientras se arrastra algo en las gráficas. El esquema sigue atenuado hasta el final.
- **«Detener»** (`run.part`): las curvas quedan hasta ese instante, con el eje de tiempo entero; en un barrido, las terminadas y la que estaba en
  curso. Se dice junto al esquema, sobre las gráficas (esa franja se puede cerrar) y en el informe PDF. «Simular» empieza de cero.
  El CSV lleva los puntos calculados. Si no llegó ningún punto, quedan las curvas de antes.
- **Medido** con el buck de 10 ms y 20 000 puntos, cinco veces cada versión, alternadas: 1,87 s antes y 1,90 s después (mediana).
- Abierta como archivo (`file://`) no hay worker: ni curvas durante el cálculo ni «Detener», como antes.
- Pruebas: `tests/simrun.test.js` y `tests/ui.check.js`, parte 8.

## Barrido de hasta cuatro parámetros (2/1/2027)

Franco: «falta algo obvio: que se pueda hacer un multi-sweep»; «4 parámetros máximos, y que aparezcan 4 sliders independientes»; «con dos
o tres: los sliders en la misma línea; con 4: dos líneas con 2 sliders por línea»; el 8 por defecto «tiene que bajar»; «lo importante es que
el usuario pase por las curvas y se dé, en el hover, los parámetros de sweep de esa traza»; «avisar si alguien pone 10 pasos y 4 parámetros».
Uso que imagina: sintonizar un PID por fuerza bruta.

- **Modelo**: `m.sweep` sigue siendo el primer parámetro (con `on`); los demás van en `m.sweep.more` (tres como máximo), cada uno con
  `key`, `box`, `mode`, `from`, `to`, `n`, `log`, `txt`. Un archivo de antes se lee igual, y una versión vieja de la app ve solo el primero.
  `simrun.sweepList`, `sweepDrop` (al quitar el primero, el siguiente toma su lugar).
- **Cantidad de valores**: mientras el usuario no la escriba (`nu`; en un archivo de antes, `n: 8` quiere decir «no escrita»), es 8 con un
  parámetro, 5 con dos, 3 con tres o cuatro (`simrun.autoN`): 8, 25, 27 y 81 simulaciones. El campo dice «(auto)».
- **Cálculo**: una simulación por combinación (`p.sims`, con `ix` y `vs`; el primer parámetro cambia más lento; `p.sws`, `p.dims`).
  Valores de cajas incluidos (Kp, Ki de un PID). `run.grid` son todas; `run.runs`, `run.sw`, `run.hi` siguen existiendo y son las del
  parámetro «en color» (`run.fan`, `fanOf` en `js/app.js`), con los demás como dicen los deslizadores (`run.his`): lo usa el informe PDF.
- **Deslizadores** (`#plHl`, `panel.hlInput`): uno por parámetro, hasta tres en una línea y cuatro en dos líneas de dos; sin lugar al lado,
  el valor va arriba (`tight`). El que se movió último da el color (`S.fan`, etiqueta con fondo violeta).
- **Curvas**: se dibujan todas. Las del parámetro en color, una por una con el degradado de siempre; las demás detrás, tenues, todas las de
  un mismo color en una sola traza con huecos (512 trazas hacían cada movimiento de un deslizador de 0,4 s; así, 0,06 s por gráfica) y,
  pasadas 40, con 160 a 400 puntos cada una (mínimo y máximo de cada tramo). Cada punto lleva el texto de sus parámetros: al pasar por
  una curva se leen; un clic la destaca (`app.setCombo`).
- **Muchas simulaciones**: pasadas 100 (`simrun.ASK`) no se lanzan solas: la franja y la tarjeta dicen «6 × 3 × 3 × 3 = 162 simulaciones»,
  con el tiempo estimado cuando se conoce (`simjob.per`), y esperan «Simular». Más de 512 (256 con puntero táctil, `simrun.MAXRUNS`) se
  rechazan: medido, 512 corridas de 7 señales ocupan unos 260 MB en la página.
- **CSV y unditas**: todas las combinaciones, un objeto por cada una, «k = 10 N/m, c = 1 N·s/m» (`csv.combos`). **Informe PDF**: las curvas
  del parámetro en color, y debajo de la leyenda «con k = 45 N/m, m = 2,25 kg».
- Pruebas: `tests/simrun.test.js`, `tests/csv.test.js`, `tests/ui.check.js` (parte 2).
