# Capturas animadas de la página principal

La página principal (`index.html` en la raíz) muestra, en cada tarjeta, una captura animada de la demo: un
film corto, mudo y en bucle (`assets/home/<carpeta>.mp4`, 720 × 450) y su imagen fija (`<carpeta>.webp`), que es
lo que se ve hasta que el film carga. Las tres aplicaciones de arriba (Bloquitos, simulador de circuitos,
unditas) tienen además una versión grande (`<carpeta>-hero.mp4` y `.webp`, 1440 × 900).

**Cada captura existe en los dos temas**: la de siempre es la demo en su tema claro, y `<carpeta>-dark.mp4` /
`-dark.webp` (y `-hero-dark`) la misma demo, con los mismos gestos, en su tema oscuro. La página principal muestra
las del tema en que está, y al cambiar de tema cambian todas. Una demo que tiene un solo tema se anota en
`LIGHT_ONLY` (en `index.html`) y con `themes: ['light']` en su guion: su captura es la misma en los dos.

Son capturas de las demos tal como están, no dibujos: se regraban cuando una demo cambia de aspecto.

## Regrabar

```bash
node tools/home-captures/serve.mjs               # el sitio en http://localhost:8765/, en otra terminal
node tools/home-captures/record.mjs              # todas
node tools/home-captures/record.mjs chirp pendulum   # solo algunas
node tools/home-captures/record.mjs --hero       # las tres grandes
node tools/home-captures/record.mjs chirp --dark # un solo tema (--light o --dark); sin eso, los dos
node tools/home-captures/check.mjs               # que no falte ni sobre ninguna, y que ninguna pese
node tools/home-captures/page.check.mjs          # la página en un navegador: anchos, films, filtros, idiomas
```

Hace falta Playwright (variable `PLAYWRIGHT` con la carpeta del paquete si no está instalado aquí; `CHROMIUM`
con el ejecutable si se usa otro), `ffmpeg` con libx264 y Python con Pillow. unditas vive en otro repositorio:
`UNDITAS=http://localhost:5173/` graba una copia local (`npm run dev` allá); sin ella, la publicada. En una máquina
que no llega a los CDN (Plotly, MathJax, KaTeX), `HOME_CDN` apunta a un `node_modules` que los tenga
(`plotly.js-dist-min`, `mathjax@3`, `katex`).

## Cómo se graba

- **El reloj de la página se detiene y se avanza a mano**, un cuadro por vez (24 por segundo): la animación
  queda a su velocidad real y sin saltos, tarde lo que tarde cada captura.
- **El tema se pone con el interruptor de la propia demo** (`theme.mjs`): cada demo tiene el suyo (un botón 🌗,
  una lista, una casilla), así que se mira la página — ¿es oscuro lo que dibuja? — y se prueban sus
  interruptores probables hasta que muestra el tema pedido. Si ninguno sirve, no se escribe nada y se avisa.
- **Se dibuja un puntero** (un navegador sin pantalla no muestra ninguno), que va al control que se mueve.
- **Cada demo tiene un guion corto** en `apps.mjs`, escrito con los auxiliares de `record.mjs`: `r.range`
  (mover un deslizador), `r.click`, `r.drag`, `r.select`, `r.wait`. La página se pasa a inglés si lo ofrece.
- **Los últimos cuadros se funden con el primero**, así el bucle no salta (`finish.py`).

## Una demo nueva

1. Agregarla a `PAGES` en `index.html`.
2. Escribir su guion en `apps.mjs` (el nombre es el de su carpeta) y grabarla.
3. `check.mjs` (lo corre la publicación) falla si una tarjeta no tiene su captura. Una página de la que no hay
   nada que grabar (un video de YouTube, por ejemplo) se anota en `NO_CAPTURE`, en `index.html`: su tarjeta
   muestra un fondo con un icono.

La página no reproduce nada fuera de la pantalla, respeta «reducir movimiento» y el ahorro de datos del
navegador, y tiene un botón que detiene todas las animaciones.
