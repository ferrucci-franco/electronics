# Cahier de charges — modo «Electrotecnia» y cambio de nombre de la app

Borrador del 14/12/2026, a validar por Franco. Escrito para que una sesión nueva pueda implementarlo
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

Fuera de alcance (primera versión): transformador, máquinas (motor como modelo propio), acoplamiento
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

Trifásico: P = ΣPₖ, Q = ΣQ₁ₖ, S = ΣSₖ (suma aritmética por fase, como el analizador; **verificar contra el
manual del C.A 8333** antes de fijarlo), D = √(S² − P² − Q²).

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
  1. **Frecuencia de la hoja**: 50 | 60 Hz, un interruptor visible; todas las fuentes de la hoja la siguen
     (no hay frecuencia por fuente). Se guarda en el circuito y en el enlace compartido.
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
| Fuente monofásica | 2 | V eficaz (def. 230 V), fase (°) | la fuente senoidal actual, con otra ficha |
| Fuente trifásica | L1 L2 L3 (+N en estrella) | conexión Y \| Δ, U entre líneas eficaz (def. 400 V), secuencia directa \| inversa | muestra U y V = U/√3. **[D]** La Δ ideal se resuelve por dentro como su estrella equivalente sin neutro accesible (tres fuentes ideales en lazo dan una matriz singular) |
| Carga trifásica | L1 L2 L3 (+N en Y con neutro) | conexión Y \| Δ; definición **por impedancia** (R, R-L, R-C serie) o **por placa** | equilibrada. El símbolo dibuja la estrella o el triángulo |
| Carga monofásica de placa | 2 | Uₙ, Pₙ, cos φ ind./cap. (o Qₙ) | «receptor»: calefactor, motor visto como carga, etc. |
| Batería de capacitores | L1 L2 L3 | Y \| Δ, Qc nominal (kvar) a Uₙ, o C por rama | para compensar el factor de potencia |
| Carga no lineal | 2 | preajuste + Pₙ | §6 |
| Analizador de potencia | en línea: mono (L, N) o trifásico (L1 L2 L3, N opcional) | — | §5; no altera el circuito |

Carga **de placa** (potencias nominales): Uₙ (entre líneas en trifásico), Pₙ total, cos φ.
**[D]** Se modela como **impedancia constante** calculada de la placa a la frecuencia de la hoja
(Y: |Z| = Uₙ²/Sₙ por fase; Δ: |Z| = 3·Uₙ²/Sₙ; R = |Z|cos φ en serie con X = |Z|sen φ). Fuera de la tensión
nominal la potencia cambia como U² (una carga de 230 V puesta entre líneas de 400 V consume 3 veces más: es
el ejercicio estrella–triángulo). La ficha muestra la placa **y** la impedancia equivalente.

Cargas desequilibradas: **[D]** no en el bloque; se arman con R, L, C sueltos (para eso los componentes en
diagonal, §7). Con y sin neutro se ve el desplazamiento del punto neutro.

## 5. Resultados y visualización

1. **Sobre el circuito**: eficaces de tensión y corriente, P (y Q) de cada elemento; corriente eficaz en
   los cables de línea y en el neutro.
2. **Panel «Elemento»** (elemento o bloque seleccionado): V, I, φ, Z = R + jX = |Z|∠φ, P, Q, S, FP, cos φ, y
   D y THD si no son nulos. Dos dibujos a escala, que se actualizan en vivo:
   - **triángulo de potencias** (P, Q, S, ángulo φ; con D ≠ 0 se indica aparte, no se fuerza en el plano);
   - **triángulo de impedancias** (R, X, |Z|, φ), solo para elementos y bloques lineales.
   Seleccionar la **fuente** da los triángulos de todo lo que ella alimenta (la impedancia vista).
3. **Panel «Resultados»**: **balance de potencias (Boucherot)**: una fila por carga con P y Q, la suma, y la
   fuente; en trifásico, por fase y total.
4. **Analizador de potencia** (bloque en línea, estilo Qualistar): tabla por fase y total con U, V, I, P, Q₁,
   D, S, FP, cos φ, THD; sus pestañas: triángulo de potencias, **diagrama fasorial** (fundamentales de
   tensiones y corrientes), **espectro de armónicos** de la corriente (barras, 1…25).
5. **Osciloscopio**: sin cambios (v, i, p instantáneos de lo seleccionado, dos períodos). Agregado menor: en
   una curva de potencia p(t), una línea horizontal en su media P.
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
- Vale también en las hojas **analógicas** (puente de Wheatstone en rombo); no en las digitales.
- **[D]** Los **cables siguen siendo ortogonales** en la primera versión: una estrella o un triángulo se
  cierran con los terminales que coinciden en un punto de la grilla. (Triángulo con dos lados a 45° y uno
  horizontal; estrella con una rama vertical y dos a 45°.)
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
| 2 | Hoja `power`: selector de tres modos, paleta, 50/60 Hz, fuente en eficaz, lecturas eficaces, panel Elemento con P Q S cos φ y los dos triángulos | un RL serie a 230 V muestra los valores del cálculo a mano; cambiar 50↔60 Hz cambia X y los triángulos; ningún gesto analógico fuera de lugar en teléfono |
| 3 | Bloques trifásicos (fuente Y/Δ, carga Y/Δ por impedancia o por placa, carga monofásica de placa, batería de capacitores) y balance de Boucherot | P = √3·U·I·cos φ; misma carga de Y a Δ: potencia ×3; la batería calculada a mano lleva cos φ al valor pedido |
| 4 | Componentes en diagonal (§7) | carga en triángulo y en estrella armadas con R y C sueltos, se guardan, se comparten y se reabren; los circuitos viejos no cambian |
| 5 | Analizador, cargas no lineales, D, THD, espectro, diagrama fasorial | lámpara LED: FP y THD en el rango de §6; tres en estrella con neutro: I de neutro > I de línea |
| 6 | Ejemplos, capítulo de la visita guiada, README | lista de abajo disponible en los tres idiomas |

Ejemplos a incluir: RL monofásico y su compensación con un capacitor; RLC serie (resonancia a 50 Hz
ajustando C); carga trifásica equilibrada en Y; la misma en Δ; desequilibrada con y sin neutro; compensación
trifásica con batería; caída de tensión en una línea R-L; lámparas LED y corriente de neutro.

## 10. Preguntas abiertas para Franco

1. Nombre del modo en los tres idiomas (§3).
2. Tensiones por defecto: 230/400 V. ¿Con 60 Hz se proponen otras (220/380 V, red local)?
3. Q = Q₁ (fundamental) y D = √(S² − P² − Q₁²): ¿coincide con lo que enseñás y con la configuración que
   usás en el Qualistar? (El aparato también puede mostrar la potencia no activa N = √(S² − P²).)
4. Diagrama fasorial (Fresnel): no estaba en el pedido; propuesto en la fase 5. ¿Lo querés antes, ya en el
   panel Elemento?
5. ¿Vatímetro clásico de cuatro bornes (método de los dos vatímetros), o alcanza con el analizador?
6. Carga de placa como impedancia constante (§4): ¿de acuerdo?
7. Motor con rendimiento (Pₙ mecánica, η, cos φ): propuesto para una segunda versión.
8. Cables en diagonal: propuesto no hacerlos (§7).
