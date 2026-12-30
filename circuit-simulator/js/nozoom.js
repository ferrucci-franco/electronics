/* The page itself is never zoomed with two fingers (nor with a double tap).
 *
 * On a phone, a pinch that starts on the header, the palette, the panel or a window used to zoom the whole page:
 * it happens when one aims at the diagram and a finger lands beside it, and the way back to the natural size is
 * hard to find. Two fingers zoom the diagram and the plots, which handle them themselves; everywhere else they
 * do nothing.
 *
 * Three guards, because no single one is honoured everywhere:
 *   - css/style.css: html{touch-action:pan-x pan-y} (Chrome, Firefox, Safari 13+);
 *   - `gesturestart` / `gesturechange` cancelled (Safari's own pinch events);
 *   - a `touchmove` with two fingers or more cancelled (older Safari).
 * A page that is zoomed all the same (zoom set by the browser, an accessibility setting) is left alone, so that
 * the same two fingers can bring it back: see `zoomed`.
 *
 * The trackpad pinch and Ctrl + wheel on a computer are not touched. */
(function () {
  'use strict';
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  const root = document.documentElement, vv = window.visualViewport;
  const zoomed = () => !!vv && vv.scale > 1.02;
  const mark = () => root.classList.toggle('pagezoom', zoomed());
  if (vv) { vv.addEventListener('resize', mark); mark(); }
  const stop = (e) => { if (!zoomed() && e.cancelable) e.preventDefault(); };
  document.addEventListener('gesturestart', stop, { passive: false });
  document.addEventListener('gesturechange', stop, { passive: false });
  document.addEventListener('touchmove', (e) => { if (e.touches && e.touches.length > 1) stop(e); }, { passive: false, capture: true });
}());
