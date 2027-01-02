/* Bloquitos — the diagrams the browser keeps, when several pages of the app are open at once.
 *
 * All the pages of Bloquitos share one list (localStorage, « bq.tabs »). Each used to write its own whole list over it,
 * so a page left open behind erased the diagrams opened since in another: on a phone, where the browser closes and
 * loads again the pages it has no memory for, the diagram one was working on came back as another one (Franco,
 * 1/1/2027). Now a page adds what it has to what is there:
 *   - a diagram this page does not have stays in the list, unless it was closed here;
 *   - a diagram not changed here since the last save stays as it is in the list;
 *   - one changed here and in another page since: both are kept.
 * Each diagram has an id, kept beside the list (« ids ») and never in the diagram itself: files and links do not carry it.
 *
 * The logic only, without storage nor page: node tests/tabstore.test.js. The page's side: app.store, app.init (js/app.js). */
(function (root) {
  'use strict';
  const BQ = root.BQ = root.BQ || {}, T = BQ.tabstore = {};
  T.id = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  /** The id of a diagram of a list without ids: the same one for every page that reads it. */
  const idOf = (s, i) => { let h = 5381; for (let k = 0; k < s.length; k++) h = (h * 33 ^ s.charCodeAt(k)) >>> 0; return 'x' + i + '-' + h.toString(36); };
  /** The list as it was written → { active, items: [{ id, json }] }. « ids » is missing in a list of an earlier version. */
  T.read = (raw) => {
    let o = null; try { o = JSON.parse(raw); } catch (e) { /* nothing that can be read */ }
    if (!o || !Array.isArray(o.tabs)) return { active: 0, items: [] };
    const ids = Array.isArray(o.ids) ? o.ids : [], items = [];
    let active = 0;
    o.tabs.forEach((m, i) => { if (!m || m.app !== 'bloquitos') return; if (i === +o.active) active = items.length; const json = JSON.stringify(m), known = typeof ids[i] === 'string' && ids[i]; items.push({ id: known || idOf(json, i), old: !known, json, bare: !(m.blocks || []).length && !(m.notes || []).length && !String(m.params || '').trim() && !m.eq }); });
    return { active, items };
  };
  /** What to write. raw: the list as it is now; mine: the tabs of this page, in order, { sid, json: as they are now,
   *  saved: as they were when last read or written here, seen: as the list had them then }, which are updated; gone: the
   *  tabs closed here, Map id → as the list had them; active: which of mine is on the page. → the text of the new list. */
  T.merge = (raw, mine, gone, active) => {
    const items = T.read(raw).items, used = new Set(), out = [];
    // (a list without ids, of the version before: a diagram that this page has is recognised by what it is)
    for (const q of items) if (q.old) { const tb = mine.find((x) => x.sid && (x.seen === q.json || x.json === q.json) && !items.some((y) => y.id === x.sid)); if (tb) q.id = tb.sid; }
    for (const tb of mine) {
      if (!tb.sid) tb.sid = T.id();
      const k = items.findIndex((q, i) => !used.has(i) && q.id === tb.sid), q = items[k];
      if (q && q.json !== tb.seen && q.json !== tb.json) {
        if (tb.json === tb.saved) { used.add(k); out.push({ id: tb.sid, json: q.json }); continue; }      // (changed elsewhere only)
        tb.sid = T.id();                                                  // (changed on both sides: this one goes on under a new id, the other is kept below)
      } else if (q) used.add(k);
      tb.saved = tb.seen = tb.json;
      out.push({ id: tb.sid, json: tb.json });
    }
    // what the other pages have; an empty diagram is not worth keeping
    items.forEach((q, i) => { if (used.has(i) || q.bare || (gone.has(q.id) && gone.get(q.id) === q.json)) return; out.push({ id: q.id, json: q.json }); });
    return '{"active":' + active + ',"ids":' + JSON.stringify(out.map((q) => q.id)) + ',"tabs":[' + out.map((q) => q.json).join(',') + ']}';
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = T;
})(typeof window !== 'undefined' ? window : globalThis);
