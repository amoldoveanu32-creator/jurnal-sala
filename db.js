// Datele stau doar pe acest dispozitiv (IndexedDB).
const STORES = ['sessions', 'kv'];
let db;
export function open() {
  return new Promise((ok, no) => {
    const r = indexedDB.open('sala', 1);
    r.onupgradeneeded = () => STORES.forEach(s => r.result.createObjectStore(s, { keyPath: 'id' }));
    r.onsuccess = () => { db = r.result; ok(); };
    r.onerror = () => no(r.error);
  });
}
function tx(stores, mode, fn) {
  return new Promise((ok, no) => {
    const t = db.transaction(stores, mode), out = fn(t);
    t.oncomplete = () => ok(out?.result);
    t.onerror = t.onabort = () => no(t.error);
  });
}
export const all = s => tx(s, 'readonly', t => t.objectStore(s).getAll());
export const put = (s, v) => tx(s, 'readwrite', t => t.objectStore(s).put(v));
export const del = (s, id) => tx(s, 'readwrite', t => t.objectStore(s).delete(id));
export const putAll = (s, list) => tx(s, 'readwrite', t => { list.forEach(v => t.objectStore(s).put(v)); });
export const delAll = (s, ids) => tx(s, 'readwrite', t => { ids.forEach(id => t.objectStore(s).delete(id)); });
export async function dump() {
  const out = { app: 'sala', version: 1, exported: new Date().toISOString() };
  for (const s of STORES) out[s] = await all(s);
  return out;
}
const pair = p => p && [p.w, p.r].every(n => typeof n === 'number' && isFinite(n) && n >= 0);
export async function restore(d) { // totul sau nimic
  const ok = d?.app === 'sala' && STORES.every(s => Array.isArray(d[s]) && d[s].every(x => typeof x?.id === 'string'))
    && d.sessions.every(s => /^\d{4}-\d\d-\d\d$/.test(s.date) && typeof s.type === 'string' && Array.isArray(s.ex)
      && s.ex.every(e => typeof e.name === 'string' && Array.isArray(e.sets) && e.sets.every(x => pair(x) && Array.isArray(x.d) && x.d.every(pair))));
  if (!ok) throw new Error('Fișierul nu este o copie validă a jurnalului de sală.');
  await tx(STORES, 'readwrite', t => { for (const s of STORES) { const o = t.objectStore(s); o.clear(); d[s].forEach(x => o.put(x)); } });
}
