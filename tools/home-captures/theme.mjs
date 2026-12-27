/* A demo put in the light or the dark theme before it is recorded. The demos were written one by one and each
 * has its own switch (a button with an emoji, a select, a checkbox…), so the page is looked at — is what it
 * draws dark? — and its likely switches are tried until it shows the theme asked. */

/** Whether the page is dark now: the median brightness of what it draws (a photograph of the window, read on a
 * canvas in a page of its own — a background can be an image or a gradient, which no computed colour tells). */
export async function isDark(pg) {
  const shot = (await pg.screenshot({ type: 'jpeg', quality: 60, scale: 'css' })).toString('base64'), cx = pg.context();
  if (!cx.__lum || cx.__lum.isClosed()) { cx.__lum = await cx.newPage(); await cx.__lum.setContent('<canvas width="96" height="60"></canvas>'); }
  return cx.__lum.evaluate(async (b64) => {
    const im = new Image(); im.src = 'data:image/jpeg;base64,' + b64; await im.decode();
    const g = document.querySelector('canvas').getContext('2d', { willReadFrequently: true }); g.drawImage(im, 0, 0, 96, 60);
    const d = g.getImageData(0, 0, 96, 60).data, ls = [];
    for (let k = 0; k < d.length; k += 4) ls.push((0.2126 * d[k] + 0.7152 * d[k + 1] + 0.0722 * d[k + 2]) / 255);
    ls.sort((a, b) => a - b); return ls[ls.length >> 1] < 0.42;
  }, shot);
}

/** The page's own switches of theme, most likely first; each is tried until the page shows the theme asked.
 * Returns how it was done ('already', 'select', 'click …') or null when nothing worked. */
export async function setTheme(pg, dark) {
  if (await isDark(pg) === dark) return 'already';
  const n = await pg.evaluate(() => {
    const seen = new Set(), list = [];
    const add = (e) => { if (e && !seen.has(e) && !e.closest('#__ptr')) { seen.add(e); list.push(e); } };
    const word = /theme|thème|tema|dark|light|sombre|clair|oscuro|claro|night|nuit/i, emoji = /[\u{1F311}-\u{1F31E}\u{2600}\u{263C}\u{25D0}\u{25D1}\u{1F506}\u{1F505}]/u;
    const els = [...document.querySelectorAll('button, select, input[type=checkbox], [role=button], [role=switch], a[href="#"], label')];
    const says = (e) => [e.id, typeof e.className === 'string' ? e.className : '', e.getAttribute('data-act'), e.getAttribute('data-action'), e.getAttribute('aria-label'), e.title, e.name].join(' ');
    for (const e of els) if (/theme|dark/i.test(says(e)) && e.tagName !== 'LABEL') add(e);          // named as the switch
    for (const e of els) if (emoji.test(e.textContent || '') && (e.textContent || '').trim().length < 24 && e.tagName !== 'SELECT') add(e);   // 🌗 🌙 ☀
    for (const e of els) if (word.test(says(e) + ' ' + (e.tagName === 'SELECT' ? '' : (e.textContent || '').trim().slice(0, 24)))) add(e);
    window.__themeTry = list; return list.length;
  });
  for (let i = 0; i < n; i++) {
    const how = await pg.evaluate(([i, dark]) => {
      const e = window.__themeTry[i], id = e.tagName.toLowerCase() + (e.id ? '#' + e.id : '');
      if (e.tagName === 'SELECT') {
        const o = [...e.options].find((o) => (dark ? /dark|sombre|oscuro|night/i : /light|clair|claro|day/i).test(o.value + ' ' + o.textContent)); if (!o) return null;
        e.value = o.value; e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); return 'select ' + id;
      }
      e.click(); return 'click ' + id;
    }, [i, dark]);
    if (!how) continue;
    await pg.waitForTimeout(350);
    if (await isDark(pg) === dark) return how;
    if (how.startsWith('click')) {   // a switch of three states (auto, light, dark): once more; otherwise put it back
      await pg.evaluate((i) => window.__themeTry[i].click(), i); await pg.waitForTimeout(350);
      if (await isDark(pg) === dark) return how + ' ×2';
    }
  }
  return null;
}
