# Cahier de charges — modo «Electrotecnia» y cambio de nombre de la app

Borrador del 14/12/2026; las respuestas de Franco de ese mismo día están incorporadas y marcadas **[F]**. Escrito para que una sesión nueva pueda implementarlo
**sin haber leído la conversación de origen**: cada fase tiene su criterio de terminado.
Las decisiones marcadas **[D]** son propuestas mías con un valor por defecto; las preguntas abiertas están en §10.

## 1. Objetivo

Usar la app (hoy `dc-circuit-simulator`) en un **curso introductorio de electrotecnia**: régimen senoidal
monofásico y trifásico a 50 o 60 Hz, valores eficaces, potencias activa / reactiva / aparente, triángulo de
potencias, triángulo de impedancias, factor de potencia y su compensación, y una primera mirada a la
**potencia deformante** con consumos no lineales (lámparas LED, fluocompactas), como la muestra un
analizador Chauvin Arnoux Qualistar C.A 8333.

Pedido de Franco (14/12/2026), textual en lo esencial:

1. Fuentes trifásicas en estrella o en triángulo.
2. Cargas en estrella y en triángulo; poder fijar **potencias nominales**.
3. Poder colocar los componentes **en diagonal** (armar una carga trifásica con resistencias y capacitores).
4. Frecuencia: 50 o 60 Hz.
5. Tensiones y corrientes: ver **valores eficaces**.
6. Potencia deformante, con ejemplos de consumos «feos».
7. Transformador: **no por ahora**.
8. Los estudiantes siguen teniendo el **osciloscopio**.
9. Misma app, en un **tercer modo**: Analógico | Digital | Electrotecnia.
10. Después: la app pasa a `https://ferrucci-lab.com/circuit-simulator/` (ya no es «dc»), con redirección
    de los enlaces viejos.

Fuera de alcance (primera versión): transformador, máquinas con modelo propio (el motor de §4 es una
carga de placa con carga mecánica variable, no un modelo de máquina), acoplamiento
magnético, componentes simétricas, cortocircuitos y protecciones, por unidad, respuesta en frecuencia,
frecuencia variable, filtros de armónicos.

## 2. Decisión de fondo: un solo motor, en el tiempo

**[D] No se escribe un solver fasorial.** La app ya calcula el **régimen periódico** directamente (método de
disparo, `js/transient.js`) con fuentes senoidales y componentes no lineales. Todas las magnitudes de
electrotecnia se obtienen **de un período de las formas de onda** v(t), i(t) de ese régimen:

| Magnitud | Definición (sobre un período T) |
|---|---|
| Valor eficaz | X = √(media de x²) |
| Potencia activa | P = media de v·i |
| Potencia aparente | S = V·I |
| Fundamental | V₁, I₁, φ₁ por DFT a la frecuencia de la hoja |
| Reactiva (fundamental) | Q = Q₁ = V₁·I₁·sen φ₁ (>0 inductiva, <0 capacitiva) |
| Deformante | D = √(S² − P² − Q₁²) (se muestra 0 si es < 0,5 % de S) |
| Factor de potencia | FP = P/S |
| Factor de desplazamiento | cos φ = cos φ₁, con «ind.» o «cap.» |
| Distorsión | THD = √(X² − X₁²)/X₁, y armónicos 1…25 |
| Impedancia (elemento lineal) | Z = V₁/I₁ = R + jX = \|Z\|∠φ |

Trifásico **con neutro**: P = ΣPₖ, Q₁ = ΣQ₁ₖ, S = ΣSₖ (suma aritmética por fase), D = √(S² − P² − Q₁²).

**Verificado contra el manual del C.A 8333** (§16.1.4 y §16.1.5, que Franco envió el 14/12/2026): son
exactamente sus fórmulas en el modo «grandeurs non-actives décomposées» (por fase: S = V·I,
Q₁ de las fundamentales, D = √(S² − P² − Q₁²); totales como arriba). Además, del manual:

- modo «no descompuestas»: en lugar de Q₁ y D el aparato muestra la **potencia no activa N = √(S² − P²)**.
  **[D]** El vatímetro de la app muestra Q₁ y D, y N como una línea más.
- trifásico **sin neutro**: solo totales (no hay potencias por fase). P y Q₁ por el método de los dos
  vatímetros (Aron), y S = (1/√3)·√(U₁₂² + U₂₃² + U₃₁²)·√(I₁² + I₂² + I₃²) (aparente efectiva, IEEE 1459).
- FP = P/S; factor de desplazamiento DPF = cos φ₁ = P₁/√(P₁² + Q₁²); tan φ; φ es el ángulo de la
  fundamental de la tensión simple respecto de la fundamental de la corriente.

**Ángulos: siempre en grados** (fases de las fuentes, φ, diagrama fasorial).

Por qué así: (a) con circuitos lineales da exactamente lo mismo que los fasores (D = 0); (b) las cargas
«feas» salen gratis, sin un segundo motor que no las sabría tratar; (c) el osciloscopio y los números salen
de la misma solución, no pueden contradecirse. Convenciones: receptor en las cargas, generador en las fuentes.

Exigencia numérica: frente al resultado analítico (fasores), error ≤ 0,2 % en eficaces, P, Q, S de circuitos
lineales; el balance ΣP y ΣQ de las cargas iguala al de las fuentes dentro de 0,5 %; D de un circuito lineal
se muestra como 0. El muestreo del período para la DFT debe ser uniforme (≥ 256 puntos) aunque el paso de
integración no lo sea.

## 3. El tercer modo

- **[D]** `circuit.kind === 'power'` (hoy: sin `kind` = analógica, `'digital'`). Una pestaña es de un solo
  tipo, como ya se decidió para lo digital. Nombre visible: **Electrotecnia / Électrotechnique / AC power**
  (corto, para teléfono: «Electrot.» / «Électrot.» / «AC»).
- El selector de la paleta (`#palKind`, `app.setKind`) pasa a tres botones; sigue siendo lo primero de la
  paleta y se desplaza con ella.
- Una hoja de electrotecnia **es una hoja analógica para el motor** (mismo netlist, mismo solver, mismo
  osciloscopio) con cuatro diferencias de interfaz:
  1. **Red de la hoja** **[F]**: frecuencia (50 | 60 Hz) y tensión nominal (por defecto **230/400 V**).
     No son controles siempre desplegados: una **etiqueta compacta** en la barra muestra el estado
     («230/400 V · 50 Hz») y al tocarla abre un cuadro con preajustes (230/400 V 50 Hz; 220/380 V 60 Hz;
     127/220 V 60 Hz) y valores libres. Todas las fuentes siguen la frecuencia de la hoja (no hay frecuencia
     por fuente). Las fuentes nuevas y las placas nuevas toman la tensión de la hoja; al cambiarla, la siguen
     las fuentes cuyo valor no fue escrito a mano; **las placas de las cargas no cambian** (una lámpara de
     230 V sigue siendo de 230 V). Se guarda en el circuito y en el enlace compartido.
  2. Las fuentes se dan en **valor eficaz** (y fase en grados), no en amplitud.
  3. Las lecturas dibujadas sobre el circuito (botones V, I, P) son **valores eficaces y potencias medias**.
     Como no cambian en régimen permanente, se muestran también con el tiempo corriendo, en el circuito y en
     las tablas del panel (compatible con la regla «números en el panel solo en pausa»: esa regla es para
     valores instantáneos). Los valores instantáneos se ven **en el osciloscopio**.
  4. Paleta propia (§4), sin transistores, AO, LED, potenciómetro, fuentes dependientes.
- No hace falta el símbolo de tierra: si no hay, la referencia se elige sola (el neutro de la primera
  fuente). Las tensiones que se leen son siempre entre dos puntos (voltímetro, analizador, elemento).
- Las etiquetas sobre el circuito quedan cortas («230 V», «4,35 A», «800 W · 600 var»); unidades W, var, VA
  con prefijos k/M.
- Ningún gesto analógico sin sentido debe llegar a los bloques nuevos: revisar en teléfono cada gesto
  (toque, toque largo, doble toque, dos dedos, rueda) sobre cada bloque nuevo, como se hizo con lo digital.

## 4. Componentes de la hoja de electrotecnia

Ya existentes, reutilizados: resistencia, inductor, capacitor, interruptor, diodo, amperímetro, voltímetro
(en esta hoja indican **eficaz verdadero**), tierra (opcional), cable.

Nuevos. **Los bloques compuestos se expanden a elementos primitivos al armar el netlist**; el solver no los
conoce.

| Bloque | Terminales | Parámetros | Notas |
|---|---|---|---|
| Fuente monofásica | 2 | V eficaz (def. 230 V), **fase en grados** (def. 0°) | **[F]** la fuente senoidal actual con otra ficha; hoy **no tiene fase**: hay que agregarla (`waveProps`, valor de la fuente en el tiempo). Con tres de ellas a 0°, −120°, +120° el estudiante arma su propio sistema trifásico |
| Fuente trifásica | L1 L2 L3 (+N en estrella) | conexión Y \| Δ, U entre líneas eficaz (def. 400 V), secuencia directa \| inversa, **fase de V₁ en grados** (def. 0°) | muestra U y V = U/√3. **[D]** La Δ ideal se resuelve por dentro como su estrella equivalente sin neutro accesible (tres fuentes ideales en lazo dan una matriz singular) |
| Carga trifásica | L1 L2 L3 (+N en Y con neutro) | conexión Y \| Δ; definición **por impedancia** (R, R-L, R-C serie) o **por placa** | equilibrada. El símbolo dibuja la estrella o el triángulo |
| Carga monofásica de placa | 2 | Uₙ, Pₙ, cos φ ind./cap. (o Qₙ) | «receptor»: calefactor, motor visto como carga, etc. |
| Motor | L1 L2 L3 (o 2 en monofásico) | placa: Uₙ, Pₙ **mecánica**, ηₙ, cos φₙ; **deslizador de carga mecánica** 0…125 % de Pₙ | **[F]** ver abajo |
| Batería de capacitores | L1 L2 L3 | Y \| Δ, Qc nominal (kvar) a Uₙ, o C por rama | para compensar el factor de potencia |
| Carga no lineal | 2 | preajuste + Pₙ | §6 |
| Vatímetro / analizador (estilo Qualistar C.A 8333) | 4 bornes de tensión L1 L2 L3 N + **3 pinzas de corriente** I1 I2 I3 | — | **[F]** §5.4; lo cablea el estudiante; no altera el circuito |
| Pinza de corriente | se coloca sobre un conductor (2 terminales en línea, caída nula) | a qué instrumento y a qué canal pertenece (I1, I2, I3); sentido (flecha hacia la carga) | parte del vatímetro |

Carga **de placa** (potencias nominales): Uₙ (entre líneas en trifásico), Pₙ total, cos φ.
**[D]** Se modela como **impedancia constante** calculada de la placa a la frecuencia de la hoja
(Y: |Z| = Uₙ²/Sₙ por fase; Δ: |Z| = 3·Uₙ²/Sₙ; R = |Z|cos φ en serie con X = |Z|sen φ). Fuera de la tensión
nominal la potencia cambia como U² (una carga de 230 V puesta entre líneas de 400 V consume 3 veces más: es
el ejercicio estrella–triángulo). La ficha muestra la placa **y** la impedancia equivalente.

**[F] Motor** (pedido: con rendimiento y con un deslizador de potencia mecánica, para ver que sin carga
consume poco y que cambia la relación entre P y Q). Modelo de curso introductorio, sin deslizamiento ni
circuito equivalente; con x = P_mec/Pₙ:

- pérdidas nominales pₙ = Pₙ/ηₙ − Pₙ, mitad fijas y mitad en el cobre: **P(x) = x·Pₙ + pₙ/2 + (pₙ/2)·x²**;
- reactiva: la de magnetización casi no depende de la carga: **Q(x) = Q₀ + (Qₙ − Q₀)·x²**, con
  Qₙ = (Pₙ/ηₙ)·tan φₙ y **[D]** Q₀ = 0,75·Qₙ;
- resultado que el estudiante ve al mover el deslizador: en vacío P es chica y Q casi igual → cos φ muy bajo
  (≈ 0,1–0,2); a plena carga, los valores de placa; el triángulo de potencias «se levanta». La ficha muestra
  también η(x) = x·Pₙ/P(x) y la corriente.
- **[D] Potencia constante frente a la tensión**: la carga mecánica fija P. Si la tensión en bornes baja
  (línea con impedancia), el motor **toma más corriente** para dar la misma potencia; Q₀ sigue a U².
  Implementación: impedancia equivalente por fase recalculada con la tensión real en bornes (iteración
  exterior sobre el régimen periódico, pocas vueltas; si no converge, se usa la impedancia a Uₙ y se avisa
  con el mensaje genérico). Es la diferencia con la carga de placa genérica, que es impedancia constante:
  **cada modelo es el realista para su tipo de carga** (calefactor, lámpara incandescente, batería de
  capacitores: impedancia constante; motor con carga mecánica y fuentes electrónicas: potencia constante).
- El deslizador de carga es el deslizador de valor del bloque (toque largo / botón de la barra), en vivo.

Cargas desequilibradas: **[D]** no en el bloque; se arman con R, L, C sueltos (para eso los componentes en
diagonal, §7). Con y sin neutro se ve el desplazamiento del punto neutro.

## 5. Resultados y visualización

1. **Sobre el circuito**: eficaces de tensión y corriente, P (y Q) de cada elemento; corriente eficaz en
   los cables de línea y en el neutro.
2. **Panel «Elemento»** (elemento o bloque seleccionado): V, I, φ, Z = R + jX = |Z|∠φ, P, Q, S, FP, cos φ, y
   D y THD si no son nulos. Dos dibujos a escala, que se actualizan en vivo:
   - **triángulo de potencias** (P, Q, S, ángulo φ; con D ≠ 0 se indica aparte, no se fuerza en el plano);
   - **triángulo de impedancias** (R, X, |Z|, φ), solo para elementos y bloques lineales.
   **[F] De qué se piden los triángulos** (el estudiante debe poder elegir «de qué parte»).
   *Cambio del 30/12/2026 (pedido de Franco: «el fasor y el triángulo aparecen en la barra lateral, en vez de
   aparecer en la barra de plot»): las pestañas «Triángulos» y «Fasores» del panel ya no existen. Son dos
   **vistas de la ventana de gráficos**, junto a la temporal (fila de tres botones: Temporal, Fasores,
   Triángulos; varias a la vez donde hay lugar). Una sola lista de magnitudes: cada curva es también un fasor
   de su color. Los triángulos se eligen con fichas: «Todo» (todas las cargas), elementos, o A–B. Detalle en
   el README, sección de electrotecnia. Lo que sigue describe los mismos gestos, que ahora abren esa vista.*
   *Mismo día (Franco: «¿qué pasa si en un circuito trifásico elijo A y B en dos fases?… que avise o que ni
   siquiera lo calcule», y «el vatímetro lo puedo conectar como quiera y da lo que daría uno real»): A–B dibuja
   triángulos solo cuando A y B separan una parte del circuito (un dipolo). Si no, da la lectura del vatímetro
   y explica por qué no hay triángulos. De una fase al neutro en una hoja equilibrada: «una fase» de la
   estrella equivalente.*
   *Cambio del 31/12/2026 (Franco, sobre la primera versión: «eso no es un triángulo», «no se entiende qué
   pestaña está activada», «la forma de los botones cambia según qué está activado», «es un kilombo»). Reglas
   que quedan: (1) el triángulo es **siempre un triángulo rectángulo de los totales** (P horizontal, Q vertical,
   S hipotenusa, φ en el origen; igual R, X, Z), nunca una cadena; el aporte de cada elemento es una opción
   («Parte de cada elemento», flechas finas junto a los catetos) que no deforma el triángulo; con P = 0 o
   Q = 0 no hay triángulo y se dice con palabras. (2) **Un solo aspecto para «activado»** en toda la ventana:
   azul lleno; los tres botones de vista llevan una casilla tildada porque se combinan. (3) **El encabezado no
   cambia** con las vistas: título fijo «Gráficos» y los botones de la ventana; cada vista lleva su nombre y
   sus herramientas sobre su dibujo (las de las curvas, cursores, valores eficaces, escala de tiempo y
   Tensiones / Corrientes / Potencias, en la franja «Temporal»). (4) La lista de magnitudes se llama
   **«Señales»** y va en **columnas alineadas** (nombre a la izquierda, valor y ángulo a la derecha; el ancho
   de columna se mide sobre el texto, así entran dos en un teléfono de 390 px y una sola si no caben; pedido
   del mismo día desde el teléfono: «¿No se puede alinear en dos columnas bien alineadas?»); el botón
   **«＋ Señal»** está en el encabezado, siempre en el mismo lugar (apagado con los triángulos solos, que no
   usan la lista); vacía, una sola indicación.*
   *Correcciones del 30/12/2026, tarde en Tahití (Franco, una tanda de capturas «para hacer de un saque»).
   Reglas que quedan, con sus palabras: (1) **convención de los fasores**: «en mi curso, los fasores son la
   parte real, no imaginaria, así que comenzamos con cosenos»; se elige en Ajustes (coseno por defecto, o
   seno) y «que viaje con el circuito» (`circuit.sinref`); solo en la hoja de electrotecnia. (2) Los puntos de
   «Girar» son la proyección sobre el eje de la convención y aparecen **también sobre las curvas** («así el
   usuario hace la conexión mental»). (3) «**No usar líneas de trazo, nunca**, y comenzar con colores más
   distintivos»: la corriente se distingue por la punta hueca de su flecha; niveles y guías, líneas finas
   continuas. (4) «Deshabilitar la funcionalidad A|B en los plots de electrotecnia». (5) El botón de valores
   eficaces dice «RMS · media» (también en las hojas analógicas): un icono que no se entiende lleva texto.
   (6) «Se debería poder deshabilitar los tres» (temporal, fasores, triángulos): `pv: 'n'`. (7) La fila de
   opciones de los fasores: botones de una sola altura; «Mostrar ángulos» y, si está tildada, «Elegir
   referencia 0°:» (antes «Ángulos φ · 0° en», que no se entendía; la lista del navegador escribía «VV1» sin
   subíndices: ahora es un menú de la app). (8) Triángulos: casillas «Potencias» e «Impedancias» (`tk`), y
   «✕ Quitar A y B». (9) Encadenados: sin la barra negra «100 V» en una esquina; ejes graduados y leyenda.
   (10) «Bug grave: no se aprovecha todo el espacio vertical»: al costado, la ventana ocupa toda la columna.
   (11) «La barra de scroll vertical es imperceptible… además no debe desaparecer»: barra propia (`js/sbar.js`)
   en todo lo que se desplaza. (12) Las ✕ de la lista de señales no respondían al mouse (la lista se
   reconstruía en cada refresco): hay ahora una prueba con un clic real. (13) La flecha de corriente de una
   fuente, fuera de su círculo. (14) El pellizco del trackpad no amplía la página.
   Decidido por Claude dentro de esa tanda (sin opinión de Franco todavía): «Mostrar ángulos» gobierna también
   los ángulos de la lista de señales; fasores idénticos comparten un rótulo «a = b = c»; en un teléfono las
   opciones pasan a una segunda fila en lugar de desplazarse de costado sin barra; las rectas de carga de las
   hojas analógicas siguen en trazo (son una construcción sobre la curva); el zoom del teclado (Ctrl +/−) no
   se toca.*
   *30/12/2026, 19:22 en Tahití (Franco, con una captura de V_R1 y V_L1 de una rama R1, R2, L1): «en
   encadenados, estas tensiones deberían estar encadenadas, no? entiendo que dejar espacio para V_R2, pero no
   queda bien así, además el orden no importa». Regla que queda: encadenadas, las tensiones elegidas se tocan
   siempre. Los grupos que no se tocan (falta la tensión que los une) se ponen punta con cola, el que toca la
   referencia primero; si todas se tocan, potenciales verdaderos (la malla cierra). Y sobre las curvas: «cuando
   se pasa el mouse sobre la curva, se muestra el puntero de dos flechas horizontales. no tiene sentido. y no
   entiendo por qué no se puede hacer zoom, y ver los valores de hover, como bloquitos». Las curvas de una hoja
   de electrotecnia siguen ahora la regla común de los gráficos de sus apps: recuadro con los valores bajo el
   puntero, zoom arrastrando (tiempo, eje vertical o ventana), mover con el botón derecho, doble clic, tres
   botones de ajuste, gestos con el dedo; la rueda no amplía. Decidido por Claude (sin opinión de Franco
   todavía): en estas hojas arrastrar ya no mueve el instante (era lo que anunciaba el puntero de dos flechas);
   las hojas analógicas no cambian; el zoom no se guarda con el circuito; en un gráfico bajo los tres botones
   aparecen solo con algo ampliado; el recuadro de valores va sobre la página, no dentro del gráfico, para que
   uno bajo no lo corte.*
   *30/12/2026, 19:43 en Tahití (Franco): «necesitamos un botón para "clear all"». «✕ Quitar todas» junto al
   título «Señales» y al final del menú «＋ Señal»; un solo paso, que «Deshacer» recupera. En el mismo mensaje
   señaló como bug que, con las tres vistas apagadas, V_R1 figurara en la lista bajo el cartel «no hay ninguna
   vista activada»; cuatro minutos después lo retiró: «está correcto que no se muestre nada, porque no hay
   ninguna pestaña activada». Queda así: agregar una señal no enciende ninguna vista. Decidido por Claude: con
   señales en la lista el cartel dice «Las señales están elegidas, pero las tres vistas están apagadas…»; el
   botón no pide confirmación; en un teléfono está solo en el menú (el título de la lista no se muestra allí).
   De paso: en un teléfono de menos de 700 px de alto el dibujo de fasores o de triángulos quedaba en una franja
   de 54 px (las opciones ocupan tres filas); la ventana toma ahora 210 px para sus vistas.*
   *Publicación de esa tanda (31/12/2026, UTC): el deploy se frenó en la prueba de pantalla de tableta, por dos
   causas que la serie local no había mostrado. (1) La guía animada, cerrada antes de su primer cuadro, tocaba
   una ventana que ya no existía (`T.open` de `js/tour.js`): un fallo en la primera pasada. (2) En la segunda
   pasada, que recorre todas las pantallas en una sola página, la marca «el puntero está cerca de un cursor»
   (`cur-near`) de una hoja analógica seguía puesta sobre el gráfico de la hoja de electrotecnia, y con ella el
   puntero de dos flechas: se quita al apagar los cursores. Lección: antes de publicar un cambio de
   `js/sweep.js`, correr también la serie sin `--split`, como la segunda pasada del deploy.*
   *30/12/2026, 20:34 a 20:37 en Tahití (Franco, tres mensajes). (1) «se debería poder hacer pause, y play y
   stop. de este modo, el usuario puede congelar la imagen y analizar la relación entre las señales temporales
   y los fasores»: «▶ Girar» / «❚❚ Pausar» en un botón y «■ Detener» al lado; en pausa todo queda donde está.
   (2) «queda raro que el dropdown genere unos botones lejos del dropdown. no es mejor un buen drop down?»: la
   referencia 0° se elige en una lista que cae de su botón, una opción por línea (el menú se ataba al área del
   circuito y, con los gráficos al costado, aparecía lejos). (3) «"las fuentes" es incorrecto, pues no funciona
   cuando hay varias fuentes, es decir, que tenemos que explicitarlas»: cada fuente por su nombre. Decidido por
   Claude (sin opinión de Franco todavía): sin elección, la referencia es la primera fuente de la hoja (antes
   era «ninguna rotación»: una fuente con fase 30° se dibujaba a 30°, ahora a 0°); de una fuente trifásica se
   ofrece su tensión V_1; girando o en pausa los fasores se dibujan en su posición real de ese instante, sin la
   rotación de la referencia, para que la proyección coincida con la curva (con una referencia elegida no
   coincidía); un clic sobre las curvas, girando o en pausa, lleva el instante ahí; con las tensiones
   encadenadas «Girar» no se ofrece (estaba a la vista por un error de CSS y no hacía nada). Corregido de paso:
   el nombre sobre el botón de la referencia perdía su subíndice («V V1»).*
   *30/12/2026, 21:47 y 21:48 en Tahití (Franco, dos capturas de V1, R1, C1 a tierra, luego A, R3 y R2 hasta B
   en tierra). (1) Con V1 sin conectar a R1: «dime por qué no me da el triángulo de impedancia. por qué
   necesita de una fuente?». (2) Con V1 conectada y la flecha de A hacia la fuente: «y por qué aquí no pasiva la
   fuente de tensión?». Causa: la impedancia de A–B salía solo de lo medido (v_AB sobre la corriente de A), que
   sin corriente es 0/0 y del lado de la fuente no es una impedancia; nunca se pasivaba nada. Además un error:
   la fuente desconectada, que solo toca la tierra donde está B, se contaba del lado de A y el cartel decía
   «contiene fuentes». Hecho: cuando el lado elegido contiene fuentes, o no circula corriente, el triángulo de
   impedancias es el de la impedancia vista desde A y B con las fuentes pasivadas (tensión: un cable;
   corriente: abierto), y el título lo dice. En sus capturas: 2 kΩ (R3 + R2) y 936 Ω ∠−20,7° (R1 en paralelo
   con C1, 60 Hz). Decidido por Claude (sin opinión de Franco todavía): con el lado alimentado y sin fuentes
   se sigue mostrando lo medido (para una carga no lineal es su punto de trabajo); el triángulo de potencias
   es siempre el medido, y sin corriente no se dibuja (lo que quedaba eran los µW de las resistencias de 1 GΩ
   del cálculo); una fuente ideal sola da «cortocircuito: Z = 0»; un lado con diodos, «no es lineal».*
   Vista **«Triángulos»**, con los mismos gestos que «Thévenin y R_eq»:
   - **Selección de uno o varios componentes** (camino principal, sin concepto nuevo): triángulo de
     potencias de la selección, P = ΣP y Q = ΣQ (Boucherot): el triángulo rectángulo del total; con
     «Parte de cada elemento», el aporte de cada uno en flechas finas junto a los catetos (las Q de L hacia
     arriba, las de C hacia abajo: la compensación se ve como un tramo que vuelve). Triángulo de impedancias
     si la selección es un **dipolo** (se une al resto en dos puntos): Z = V₁/I₁ entre ellos; para elementos
     en serie, con la misma opción (R, X_L, −X_C). Si no es un dipolo, solo el de potencias.
   - **«Visto desde aquí»: dos puntos A y B**, con las banderitas y el flujo de Thévenin. Dos nodos solos
     definen una tensión pero no una potencia, así que **A se pone sobre un conductor** (ahí se mide la
     corriente, con una flecha de sentido que se puede invertir) y B es el conductor de referencia (neutro
     o retorno): es un vatímetro virtual, P = media de v_AB·i_A. Da los triángulos de todo lo que queda
     del lado de la flecha; si eso es pasivo, también su impedancia Z = V₁/I₁.
   - Seleccionar una **fuente**: todo lo que ella alimenta. Un bloque trifásico: total y por fase.
   - A y B quedan fijados y en vivo, y el botón 📌 deja los triángulos en una ventanita (acoplada en
     teléfono), como hoy el equivalente de Thévenin: se ven moverse al arrastrar un valor o la carga del
     motor.
3. **Panel «Resultados»**: **balance de potencias (Boucherot)**: una fila por carga con P y Q, la suma, y la
   fuente; en trifásico, por fase y total.
4. **Vatímetro / analizador** **[F]** («hacer el vatímetro, y dibujar uno bien hecho, estilo Qualistar 8333:
   3 corrientes, 3 tensiones»). Un solo instrumento, **que el estudiante conecta** como el aparato real:
   - **Dibujo**: el aparato con su pantalla y sus entradas rotuladas: cuatro bornes de tensión (L1, L2, L3,
     N), que se cablean con cables comunes (impedancia infinita), y tres **pinzas** que se ponen sobre los
     conductores, cada una con su número y una flecha de sentido. Un trazo fino punteado une cada pinza con
     el aparato (no es un cable eléctrico). Cuidar el dibujo: es lo que verán después en el laboratorio.
   - **Usos**: monofásico (L1, N, I1); trifásico con neutro (potencias por fase y total); trifásico sin
     neutro (tensiones entre líneas y potencia total; las potencias por fase no se muestran).
   - **Los errores de conexión se ven, no se corrigen**: una pinza al revés da P negativa en esa fase; una
     pinza en la fase equivocada da un ángulo absurdo. Es parte de lo que se aprende; sin mensaje especial.
   - **Pantalla** (en el panel o en una ventana, acoplada en teléfono), con las pestañas del aparato: tabla
     por fase y total con U, V, I, P, Q₁, D, S, FP, cos φ, THD; triángulo de potencias; **diagrama
     fasorial** de las tres tensiones y las tres corrientes (fundamentales); **espectro de armónicos**
     (barras, 1…25); formas de onda. Sobre el circuito, el aparato muestra solo una lectura corta (P total).
   - Para una mirada rápida sin instrumento sigue estando el panel «Elemento» (punto 2).
5. **Osciloscopio**: sin cambios (v, i, p instantáneos de lo seleccionado, dos períodos), más **[F]** líneas
   horizontales punteadas con su rótulo corto y su valor:
   - en una curva de potencia p(t) = v·i (que oscila a 100 Hz), su **valor medio «P»**: la potencia activa
     es el promedio de p(t) (en R la curva queda toda arriba de cero; en L o C puros la media es 0; en un
     trifásico equilibrado la p(t) total es una recta);
   - en una curva de tensión o de corriente, su **valor eficaz** («V ef», «I ef»), para ver dónde queda
     respecto del pico (pico/√2 en una senoide; otra relación en la corriente de una lámpara LED).
   Un botón de la ventana las muestra u oculta (encendidas por defecto en esta hoja); con varias curvas, una
   línea por curva, del color de su curva.
6. En teléfono, las ventanas nuevas van **acopladas**, no flotantes; gráficos según la skill
   `plot-interactions`.

## 6. Consumos «feos» (potencia deformante)

Bloque «carga no lineal» de dos terminales, con preajustes. Por dentro es un circuito hecho con lo que el
motor ya resuelve (puente de 4 diodos + capacitor + resistencia, con una pequeña resistencia serie), con
valores calibrados para dar la Pₙ del preajuste a 230 V y un FP y un THD realistas:

| Preajuste | Orden de magnitud esperado |
|---|---|
| Lámpara LED (≈ 10 W) | FP 0,5–0,6; THD de corriente > 100 % |
| Fluocompacta (≈ 15 W) | FP ≈ 0,6; THD ≈ 100 % |
| Fuente de PC / cargador sin corrección | FP ≈ 0,6–0,7 |
| Lámpara incandescente (referencia «linda») | FP 1; D = 0 |

El estudiante también puede armar el rectificador con diodos sueltos y ver lo mismo. Ejemplo fuerte para el
curso: tres grupos de lámparas LED en estrella **con neutro**: los armónicos de orden 3 se suman y la
corriente de neutro supera a la de línea. (Atenuador por recorte de fase: segunda versión.)

## 7. Componentes en diagonal

- Componentes de dos terminales (R, L, C, fuentes, medidores, cargas de dos terminales, diodo, interruptor)
  admiten **8 orientaciones** (pasos de 45°). En diagonal los terminales siguen en la grilla: van de
  (−2, −2) a (2, 2) (cuerpo del mismo tamaño, patas más largas).
- **[D]** El botón girar sigue dando cuartos de vuelta (no se duplican los toques de siempre); un botón
  aparte «45°» en la barra de selección (y Mayús+R) pone o saca la diagonal.
- **[F]** Diagonales (componentes y cables) **solo en las hojas de electrotecnia por ahora**; las hojas
  analógicas y digitales no cambian.
- **[F] Cables en diagonal: sí.** La herramienta de cable admite las 8 direcciones: un tramo arrastrado
  cerca de 45° queda en diagonal, de punto de grilla a punto de grilla. Dos diagonales que se cruzan fuera
  de un punto de la grilla **no se conectan** (las uniones existen solo en puntos de la grilla); las reglas
  de unión, corte y fusión de tramos valen igual que para los ortogonales.
- Dibujo típico: triángulo con dos lados a 45° y uno horizontal; estrella con una rama vertical y dos a 45°.
- Cables: `js/netlist.js` ya trata el caso general de un tramo cualquiera; `js/editor.js` supone tramos
  horizontales o verticales en varios lugares (trazado, arrastre con cables que siguen, fusión de tramos).
- A revisar en el código, que hoy supone `rot` 0..3: `js/components.js` (transformación local→grilla, cajas,
  `defRot`), `js/editor.js` (selección, arrastre, «h»/«v» de un componente, unión con cables, colocar),
  `js/render.js` (símbolo, etiquetas, flechas de referencia V/I, lecturas), `js/tidy.js` (no «ordenar» un
  componente en diagonal), guardado/compartido (`rot` 0..7 o un indicador aparte, sin romper los circuitos
  ya guardados ni los enlaces `#c=` existentes).

## 8. Cambio de nombre y de dirección (fase 0, independiente)

`dc-circuit-simulator/` → `circuit-simulator/`. El sitio es GitHub Pages (`.github/workflows/deploy-pages.yml`,
publica `main`): **no hay redirecciones de servidor**, así que:

1. `git mv dc-circuit-simulator circuit-simulator`; actualizar `index.html` de la raíz (tarjeta, `url:`), el
   workflow (clave de caché `HEAD:dc-circuit-simulator`, `working-directory`, `cd`), el README (título: ya no
   es «de continua»), `<title>` y metadatos, y las menciones en comentarios / skill `plot-interactions`.
2. **Carpeta vieja = página de redirección**: `dc-circuit-simulator/index.html` mínimo que hace
   `location.replace('../circuit-simulator/' + location.search + location.hash)`. **El hash debe
   conservarse**: los enlaces y códigos QR ya repartidos llevan el circuito (`#c=…`) y los quiz (`#quiz=…`).
   Con `<link rel="canonical">` y un enlace visible por si no hay JavaScript.
3. **Service worker viejo**: quien ya visitó la app tiene registrado `dc-circuit-simulator/sw.js` con su
   caché (`dcs-offline-v1`). Dejar en la carpeta vieja un `sw.js` «de retiro» que borra sus cachés, se
   desregistra y recarga las pestañas, para que nadie se quede con la copia vieja sin conexión. Revisar la
   estrategia actual de `sw.js` para confirmar el caso.
4. `localStorage` es por origen, no por carpeta: pestañas y preferencias guardadas **siguen ahí** si no se
   cambian las claves. No renombrarlas (ni el espacio global `DCS`).
5. Archivos guardados: `app.js` escribe `app: 'dc-circuit-simulator'`; escribir el nombre nuevo y **seguir
   aceptando el viejo** al abrir.

Terminado cuando: la URL vieja con un `#c=` real abre el mismo circuito en la URL nueva; ídem un `#quiz=`;
los tests numéricos y `tests/layout.check.js` pasan desde la carpeta nueva; el workflow publica.

## 9. Fases de implementación

Cada fase: tests numéricos + `tests/layout.check.js` (pantallas nuevas incluidas, tres idiomas, teléfono) +
README al día + merge a `main`.

| Fase | Contenido | Terminado cuando |
|---|---|---|
| 0 | Cambio de nombre y redirección (§8) | criterios de §8 |
| 1 | `js/power.js`: funciones puras sobre un período (eficaz, P, Q₁, S, D, FP, cos φ, THD, armónicos, Z) + `tests/power.test.js` | R, RL, RC, RLC serie y paralelo, trifásico Y y Δ equilibrado y desequilibrado (con y sin neutro) coinciden con el cálculo fasorial (§2); un rectificador con capacitor da D > 0 y balance de P correcto |
| 2 | Hoja `power`: selector de tres modos, paleta, 50/60 Hz, fuente en eficaz, lecturas eficaces, panel Elemento con P Q S cos φ, pestaña «Triángulos» (selección, A y B, 📌) | un RL serie a 230 V muestra los valores del cálculo a mano; cambiar 50↔60 Hz cambia X y los triángulos; ningún gesto analógico fuera de lugar en teléfono |
| 3 | Bloques trifásicos (fuente Y/Δ, carga Y/Δ por impedancia o por placa, carga monofásica de placa, batería de capacitores), **motor con deslizador de carga**, red de la hoja (tensión) y balance de Boucherot | P = √3·U·I·cos φ; misma carga de Y a Δ: potencia ×3; la batería calculada a mano lleva cos φ al valor pedido; motor: a x = 1 da la placa, a x = 0 cos φ < 0,25, y detrás de una línea R-L mantiene P mientras sube I |
| 4 | Componentes y cables en diagonal, solo en esta hoja (§7) | carga en triángulo y en estrella armadas con R y C sueltos y cables a 45°, se guardan, se comparten y se reabren; las hojas analógicas y digitales y los circuitos viejos no cambian |
| 5 | Vatímetro / analizador con sus pinzas (§5.4), cargas no lineales, D, THD, espectro, diagrama fasorial | el vatímetro bien conectado da los mismos P, Q, S que el balance; una pinza invertida da P negativa; lámpara LED: FP y THD en el rango de §6; tres en estrella con neutro: I de neutro > I de línea |
| 6 | Ejemplos, capítulo de la visita guiada, README | lista de abajo disponible en los tres idiomas |

Ejemplos a incluir: RL monofásico y su compensación con un capacitor; RLC serie (resonancia a 50 Hz
ajustando C); carga trifásica equilibrada en Y; la misma en Δ; desequilibrada con y sin neutro; compensación
trifásica con batería; caída de tensión en una línea R-L; lámparas LED y corriente de neutro.

## 10. Decisiones de Franco y lo que queda abierto

Respondido el 14/12/2026 **[F]**:

- Motor: con rendimiento y deslizador de potencia mecánica (§4).
- Q y D: no lo enseña hoy, pero lo quiere **ya armado**. Definición de §2, **verificada contra el manual**.
- Líneas de valor medio de p(t) y de valor eficaz de v(t), i(t) en el osciloscopio: sí (§5.5).
- Fase en grados como parámetro de las fuentes (§4); todos los ángulos en grados.
- Cables en diagonal: sí, solo en este modo por ahora (§7).
- Tensiones por defecto 230/400 V, fáciles de cambiar junto con la frecuencia, sin controles siempre
  desplegados (§3, «red de la hoja»).
- Impedancia o potencia constante: no tenía preferencia; se adopta lo realista para cada tipo de carga
  (§4): carga de placa genérica = impedancia constante; motor = potencia constante.

Abierto (con valor por defecto, no bloquea):

1. (Resuelto **[F]**: Electrotecnia / Électrotechnique / AC power; cortos «Electrot.» / «Électrot.» / «AC».
   La app: Simulador de circuitos / Simulateur de circuits / Circuit simulator.)
2. Diagrama fasorial (Fresnel): en la fase 5, como pestaña del vatímetro.
3. (Resuelto **[F]**: se hace el vatímetro, estilo Qualistar, conectado por el estudiante; §5.4.)
