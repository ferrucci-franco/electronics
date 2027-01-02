# Bloquitos

Simulador de sistemas dinámicos por **diagrama de bloques**, para el curso DS 4.6 «Modélisation des systèmes
physiques» (L2 SPI, UPF). La misma app en teléfono, tableta y computadora, sin instalación:
https://ferrucci-lab.com/bloquitos/

Se arma un esquema con la paleta, se definen los parámetros con nombre y unidad, y la simulación se rehace
sola con cada cambio (si tarda mucho, con el botón «Simular»): curvas en el tiempo, plano de fase animado, barrido de hasta cuatro parámetros.

- Especificación y estado de la v1: [`docs/CAHIER_BLOQUITOS.md`](docs/CAHIER_BLOQUITOS.md) (el §16 dice qué
  está hecho, qué falta y qué cambió). Los mockups aprobados están en `docs/`.
- Idiomas: francés (referencia), inglés, español. Código y comentarios en inglés.

## Cómo está hecho

Sin compilación, como `circuit-simulator/`: HTML + CSS + JS que se abren tal cual (también desde `file://`).
Cada archivo de `js/` agrega su parte al objeto global `BQ`; los del motor se cargan igual con `require` en
los tests.

| Archivo | Qué contiene |
|---|---|
| `js/expr.js` | Expresiones tipo MATLAB: analizador, evaluación con dimensiones, compilación a funciones con detección de conmutaciones |
| `js/ranges.js` | Qué hace una señal en todo un tramo de tiempo, y no solo en puntos (aritmética de intervalos con derivada): con eso se encuentran las conmutaciones y los pulsos, por cortos que sean, antes de simular si dependen solo de `t` y en cada paso si dependen de un estado |
| `js/units.js` | Unidades: analizador de unidades compuestas, catálogo por dominio, buscador |
| `js/params.js` | El texto de Paramètres: `nom = valeur [unité]  % commentaire`, errores y correcciones |
| `js/blocks.js` | Catálogo de bloques: parámetros, puertos y comportamiento (`sim`) |
| `js/weather.js` | Fuentes especiales: temperatura exterior, irradiancia, producción PV, viento, producción eólica y demanda eléctrica de un sitio, como funciones del instante. Son los modelos del generador de datos de unditas (`timeseries-explorer/src/generator/energy/`), con los mismos números bit a bit (`tests/weather.test.js`) |
| `js/envwin.js` | La ventana donde se configura una fuente especial (magnitud, ciudad o latitud, fecha de inicio, tamaño de la instalación, vista previa en días, duración de la simulación) y lo que muestra de ella la pestaña Bloc |
| `js/engine.js` | Compilación del esquema, integración (Dormand–Prince 5(4), Radau IIA 5 para sistemas rígidos, RK4, Euler) con eventos, linealización, medidas |
| `js/simrun.js` | Una simulación completa, sin pantalla: preparar el esquema, la clave que dice si el cálculo es el mismo (`keyOf`), y las corridas. Lo usan la página y el worker |
| `js/simjob.js`, `js/simworker.js` | Cuándo y dónde se simula: resultado ya calculado, en la página si es corta, en un Web Worker si no, y a pedido (botón «Simular») si la última tardó más de medio segundo |
| `js/eig.js` | Valores propios (tomado de `circuit-simulator/js/transient.js`) |
| `js/i18n.js` | Textos FR · EN · ES y formato de los números |
| `js/router.js` | Trazado que rodea los bloques, cuando el camino normal de un cable pasaría por debajo de uno |
| `js/draw.js` | Geometría y dibujo de los bloques (Temporel, Laplace, DIN; giro y espejo), camino de los cables a partir de sus codos (`w.via`) |
| `js/examples.js` | Los ejemplos |
| `js/textedit.js` | Editor de texto coloreado, autocompletado de unidades, nombres y letras griegas |
| `js/editor.js` | El diagrama: dibujo SVG y edición con ratón o dedo (colocar un bloque, dibujar un cable codo a codo, derivar desde un cable) |
| `js/plots.js` | Tracés (Plotly) y reproductor |
| `js/panel.js`, `js/bloc.js` | El panel: Paramètres, Simulation y el editor de cada bloque |
| `js/app.js` | Modelo, pestañas de esquemas, historia, simulación, archivos, enlace, menú |
| `js/plot-interactions.js`, `js/fullscreen.js` | Copias de la skill `plot-interactions` (no modificarlas aquí) |
| `js/vendor/` | Plotly (basic) y generador de QR |
| `sw.js` | Service worker: red primero, caché si no hay red |
| `js/update.js` | Aviso «hay una versión nueva» con Recargar / Más tarde (compara `<html data-build>` con `version.json`) |
| `js/report.js` | Informe en PDF: esquema, parámetros, ajustes de los bloques, notas y todas las curvas, en páginas A4 (SVG propio, sin Plotly), con la letra de los policopiés (`js/vendor/pagella`: TeX Gyre Pagella recortada, licencia GUST) |
| `js/spell.js` | La ortografía de las notas: corrector propio (Hunspell en WebAssembly y un diccionario por idioma, en `js/vendor/hunspell`), cargado solo al abrir las notas. |
| `js/paper.js` | El informe como trabajo para entregar: ventana con tres casillas (título y nombres, respuestas y notas, varios esquemas) y editor de las respuestas, con títulos, recuadros de color y ecuaciones en el texto o centradas (botones con casillas, o LaTeX; `js/vendor/mathlive`, licencia MIT, cargado al abrir el editor). Se guarda en el esquema (`model.paper`), nunca en el enlace ni en el QR |
| `js/share-export.js` | Copia del módulo común del sitio: en teléfono y tableta, el PDF va al menú de compartir |
| `js/tabstore.js` | Esquemas guardados en el navegador con varias páginas de la app abiertas: cada una agrega los suyos sin borrar los de las otras |
| `js/csv.js` | Curvas en CSV; con un barrido, todas las corridas, un objeto de unditas por valor (`k = 10 N/m.x [m]`) o por combinación de valores |
| `js/unditas.js` | «Ouvrir dans unditas»: ese mismo CSV pasa a una pestaña de unditas.com con `postMessage`, sin descarga ni servidor; si falla, ofrece el CSV |
| `js/demo.js` | Guía animada: la app real en un marco (`?demo=1`), manejada por un guion, con subtítulos y voz grabada (`audio/demo/`); primera visita, menú, `?tour=1` |
| `js/textnote.js`, `css/textnote.css` | Bloque Texto: la tarjeta, su Markdown con ecuaciones KaTeX, el formulario y sus textos. **El mismo archivo que en `circuit-simulator/`**: se cambia en una app y se copia a la otra (`tests/textnote.test.js` falla si difieren) |
| `js/notes.js` | Une el bloque Texto a Bloquitos: `model.notes`, paleta, panel, historia, vista |
| `js/physdata.js`, `css/physdata.css` | Ventana «Datos físicos» (menú «Herramientas» de la barra, y botón de Paramètres): propiedades de sólidos y fluidos, valores típicos y constantes, con su fuente; los inserta como líneas de Paramètres. Datos y textos están en el mismo archivo |
| `js/parampick.js`, `css/parampick.css` | Lista de los parámetros en los campos que los aceptan: botón con flecha, o al escribir una letra. Un campo nuevo que acepte un parámetro se arma con `BQ.parampick.wrap(input, unidad)` |
| `js/eqsolve.js`, `js/eqtool.js`, `css/eqtool.css` | «Herramienta de ecuaciones» (menú «Herramientas» de la barra, y botón de Paramètres): el cálculo (sin pantalla) y la ventana. Resuelve ecuaciones e inecuaciones antes de simular; no tiene relación con los métodos del motor |
| `js/search.js` | Buscador de bloques: el índice (nombres en los tres idiomas, familia, otros nombres como «1/s» o «if», y las funciones de las expresiones —«log», «atan», «sqrt»…—, que llevan a los bloques donde se escriben), la lupa de la paleta y el cuadro rápido del teclado (`/` o Ctrl + F) |
| `js/keys.js` | Teclado del esquema: espacio (ver todo), una letra por bloque, «?» (la lista); solo cuando se trabaja en el esquema |
| `js/dims.js` | Unidades de las señales: las deduce de los parámetros y de los bloques, dice lo que no concuerda (amarillo, sin bloquear), propone la unidad donde falta y convierte: lo escrito en un bloque pasa de su unidad a SI, lo que se muestra vuelve a ella (Pa → bar). Toda señal va en SI; un esquema de antes conserva su regla (`ui.si`) |
| `js/wirelab.js` | Unidades en los cables: dónde va la etiqueta de cada señal (`model.ui.wu`: sin nada, `block` o `si`). Qué unidad dice, lo da `js/dims.js` (`wire`); el dibujo está en `js/editor.js` |
| `js/vbar.js` | Barras de desplazamiento verticales dibujadas por la app: anchas, oscuras, siempre presentes. Una zona nueva que se desplace se agrega a `SEL` |
| `js/filesrc.js` | Fuente «Archivo»: lee el CSV (separador, coma decimal, columnas y unidades del encabezado) y da el valor en cada instante |
| (fuente «Tabla») | Puntos t ; y escritos en el panel: `tabRead`, `tabShape` en `js/blocks.js`, `tabEditor` en `js/bloc.js` |
| `js/sub.js` | Subsistemas (cajas), sin pantalla: `X.flat` abre las cajas y da el esquema de un solo nivel que se simula; originales y enlaces, valores, bibliotecas, «Actualizar» y volver atrás |
| `js/subui.js`, `css/sub.css` | Subsistemas, la pantalla: agrupar, entrar y salir, desarrollar, enlace, copiar y pegar, «Más» de la paleta, «Mis bloques», bloques por enlace y archivo |
| `js/tree.js`, `css/tree.css` | Pestaña «Árbol»: todos los bloques, con el interior de las cajas; misma selección que el esquema, ir a un bloque, renombrar en la fila |
| `library/std.js` | Las cajas de la app: PID continuo y PID digital (biblioteca oculta; se colocan desde la paleta) |
| `library/ds46.js`, `tools/lib.js` | Biblioteca del curso (enlace: `…/bloquitos/?bib=ds46`), **oculta por ahora**: `"away": true` en el archivo. Agregar o actualizar un bloque: `node tools/lib.js add archivo.bloquitos.json --group hidr`; `node tools/lib.js` la verifica |
| `js/reader.js` | Lectura de un esquema que no escribió la app (a mano o por una IA): completa lo omitido, deja de lado lo que no entiende y lo dice |
| `llms.txt`, `tools/llms.js`, `tools/llms.template.md` | Guía para asistentes de IA, publicada junto a la app; es lo que copia el botón IA de la barra (ventana «Usar su IA con Bloquitos», en `js/app.js`). **Se genera**: `node tools/llms.js` después de cambiar un bloque (`tests/llms.test.js` falla si no está al día) |
| `tools/check.js` | Verifica un esquema con el código de la app y da su enlace: `node tools/check.js esquema.json` |
| `js/nozoom.js` | En pantalla táctil, dos dedos (o un doble toque) nunca hacen zoom de la página entera; siguen haciendo zoom del esquema y de los tracés. En una computadora, el pellizco del trackpad y Ctrl + rueda tampoco amplían la página (pedido de Franco del 30/12/2026 para el simulador de circuitos, que comparte este archivo); el zoom del teclado y del menú del navegador no se toca |
| `tools/stamp.js` | Escribe la versión (commit) en la copia publicada: lo llama `deploy-pages.yml`; el código del repo no lleva versión |

Agregar un bloque: su entrada en `DEFS` y en `PALETTE` (`js/blocks.js`), su dibujo en `symbol` (`js/draw.js`),
su editor en `EDIT` (`js/bloc.js`), sus textos `bt_…` y `bd_…` en `js/i18n.js`, un test en
`tests/engine.test.js` y `NBLOCKS` en `tests/layout.check.js`.

## Tests

```bash
node tests/engine.test.js       # motor numérico contra soluciones exactas
node tests/examples.test.js     # ejemplos en los tres idiomas, textos de la interfaz
node tests/textnote.test.js     # bloque Texto: Markdown, lo que una nota no puede hacer, notas de los ejemplos
node tests/physdata.test.js     # datos físicos: cada línea que puede escribir se lee sin error en los tres idiomas; valores conocidos
node tests/eqsolve.test.js      # herramienta de ecuaciones: soluciones conocidas, unidades, rangos, mensajes, tiempos
node tests/tabstore.test.js     # esquemas guardados con varias páginas abiertas
node tests/keys.test.js         # atajos de teclado: qué bloque pone cada letra y cuándo no hacen nada
node tests/search.test.js       # buscador de bloques: qué encuentra cada texto y en qué orden
node tests/si.test.js           # señales en SI: lo que se convierte al leer y al mostrar, los esquemas de antes sin cambios
node tests/dims.test.js         # unidades: lo que se deduce, lo que se avisa, lo que nunca se avisa (números sin unidad), la conversión; los 27 ejemplos sin avisos
node tests/wirelab.test.js      # unidades en los cables: qué dice cada señal (del bloque, SI, desconocida) y dónde va la etiqueta
node tests/sub.test.js          # subsistemas: mismas curvas con cajas y sin ellas, enlaces, biblioteca contra cálculos a mano, actualizar y volver atrás
node tests/pid.test.js          # cajas PID: contra soluciones exactas y contra la recurrencia, Ki Kd o Ti Td, límites y anti-windup, unidades
node tests/xcos.test.js         # limitador de velocidad, juego, cuantificador y señal desde un archivo
node tests/simrun.test.js       # qué cambio obliga a simular de nuevo y cuál no; una corrida que se abandona
node tests/reader.test.js       # esquema escrito fuera de la app: lo que se completa, lo que se deja de lado y se dice; tools/check.js
node tests/llms.test.js         # la guía para IA: al día con el código, todos los bloques, sus ejemplos aceptados
node tests/stamp.test.js        # versión escrita en la copia publicada, decisión del aviso de versión nueva
node tests/ui.check.js          # armar, conectar, escribir, barrer, deshacer… en un navegador
node tests/layout.check.js      # cada pantalla en 5 tamaños y 3 idiomas
node tests/all.js               # todo lo anterior a la vez (unos 3 min; `node tests/all.js ui`, `layout:phone`, `unit`…)
```

Los dos últimos necesitan Playwright (`npm i playwright && npx playwright install chromium`; o
`CHROME=/usr/bin/google-chrome` para usar un navegador ya instalado). Los cuatro corren en
`.github/workflows/deploy-pages.yml` antes de cada publicación: una falla de los dos primeros detiene la
publicación de todo el sitio; los dos de navegador por ahora solo avisan (`continue-on-error`, a quitar cuando
hayan pasado varias veces en la CI). Allí corren en paralelo, un trabajo cada uno: `ui.check.js` en sus nueve
partes (`UI_PART=1` … `9`; cada parte arranca de una página recién cargada) y `layout.check.js` un tamaño
por trabajo, con sus tres idiomas en tres tramos cada uno y nueve páginas a la vez
(`node tests/layout.check.js phone --split 3 --jobs 9`). La publicación tarda lo que tarda el trabajo más largo:
una sección nueva de `ui.check.js` va en la parte más corta y no usa nada que haya dejado una parte anterior, y
una parte que pasa del minuto se corta de nuevo donde se carga una página (`UI_TIMES=1 node tests/ui.check.js`
dice dónde se va el tiempo; el número de partes está en `PARTS` y en la matriz del workflow). Los gestos de los gráficos se verifican con
`.claude/skills/plot-interactions/scripts/check-plot-interactions.js <url>/bloquitos/?tab=plots gT0 gT1`
(y `…/?tab=plots&plot=phase&ex=pendule gP` para el plano de fase).

Lo que solo se puede juzgar con un teléfono real (suavidad del desplazamiento, teclado de iOS sobre el editor
de texto) no está cubierto por estos tests.
