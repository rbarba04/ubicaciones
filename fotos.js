/* Copia temporal de las fotos ya vistas, para no pedirlas otra vez (el servicio tarda unos 4 segundos por foto).
   La original está en el Drive. "sello" cambia cuando cambian la foto: una copia con otro sello no se usa. */
const Fotos = (() => {
  'use strict';
  const MAX = 100;
  const bd = (modo, f) => new Promise((ok, mal) => {
    const a = indexedDB.open('ubi_vistas', 1);
    a.onupgradeneeded = () => a.result.createObjectStore('f', { keyPath: 'id' }).createIndex('t', 't');
    a.onerror = () => mal(a.error);
    a.onsuccess = () => { const t = a.result.transaction('f', modo), r = f(t.objectStore('f')); t.oncomplete = () => { a.result.close(); ok(r && r.result); }; t.onerror = t.onabort = () => { a.result.close(); mal(t.error); }; };
  });
  return {
    ver: async (id, sello) => { try { const x = await bd('readonly', s => s.get(id)); return x && x.sello === sello ? x.foto : ''; } catch (e) { return ''; } },
    poner: async (id, sello, foto) => {
      try {
        await bd('readwrite', s => {
          s.put({ id, sello, foto, t: Date.now() });
          s.count().onsuccess = e => { let n = e.target.result - MAX; if (n > 0) s.index('t').openCursor().onsuccess = c => { const k = c.target.result; if (k && n-- > 0) { k.delete(); k.continue(); } }; };
        });
      } catch (e) { /* sin copia: se vuelve a pedir */ }
    },
    borrar: async () => { try { await bd('readwrite', s => s.clear()); } catch (e) { /* no había */ } }
  };
})();
