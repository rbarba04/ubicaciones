/* Entorno de prueba (almacen-prueba.html): lee los datos reales y resuelve aquí mismo todo lo que en la página normal
   se guardaría o enviaría. Los ensayos quedan en esta pestaña (sessionStorage) y se borran al cerrarla. */
(function () {
'use strict';
const CL = 'rd-ensayo', LEE = ['rutasInicio', 'rutaDia', 'rutaPrevios', 'rutaBuscar', 'ubicar'], copia = x => JSON.parse(JSON.stringify(x));
let G = { dias: {}, equipo: null, hor: null };
try { G = JSON.parse(sessionStorage.getItem(CL)) || G; } catch (e) { /* sin copia */ }
const guarda = () => { try { sessionStorage.setItem(CL, JSON.stringify(G)); } catch (e) { /* queda en memoria */ } };
const ahora = () => new Date().toLocaleString('sv-SE', { timeZone: 'America/Lima' }).slice(0, 16);
const pon = (d, e) => { d.e = e || d.e; d.ver = (d.ver || 0) + 1; d.act = ahora(); let max = 0; const T = Dia.todos(d), ya = new Set(); T.forEach(x => { max = Math.max(max, +x.u || 0); }); T.forEach(x => { if (!+x.u || ya.has(+x.u)) x.u = ++max; ya.add(+x.u); }); G.dias[d.f] = d; guarda(); return { ok: true, dia: copia(d) }; };
const limpiaEq = F => { const m = new Map(); F.forEach(x => { const n = String(x.n || '').trim().toUpperCase().replace(/^([A-Z0-9]{3})[ -]?(\d{3})$/, (t, a, b) => x.t === 'CAMION' ? a + ' ' + b : t); if (!n) return; const k = x.t + '|' + n, y = m.get(k); m.set(k, { t: x.t, n, c: x.c || (y ? y.c : ''), a: x.a !== false }); }); return [...m.values()]; };
/** Responde como el servicio. real(o) consulta el servicio y solo se usa para leer. */
async function atender(o, real) {
  const leer = async () => { const d = G.dias[o.fecha]; if (d) return { ok: true, dia: copia(d) }; return real({ a: 'rutaDia', fecha: o.fecha }); };
  if (o.a === 'rutaDia') return leer();
  if (o.a === 'rutasInicio') { const r = await real(o); if (r.ok) { r.choferes = []; if (G.equipo) r.equipo = G.equipo; else G.equipo = r.equipo; if (G.hor) r.hor = G.hor; } return r; } // sin enlaces de choferes: nada que enviarles
  if (o.a === 'rutaPrevios') { const r = await real(o); if (r.ok) { const m = new Map(r.dias.map(d => [d.f, d])); Object.values(G.dias).forEach(d => { if (d.f < o.fecha) { if (d.e === 'borrador') m.delete(d.f); else m.set(d.f, copia(d)); } }); r.dias = [...m.values()].sort((a, b) => a.f < b.f ? -1 : 1).slice(-8); } return r; }
  if (LEE.includes(o.a)) return real(o);
  if (o.a === 'rutaGuardar') { const y = G.dias[o.fecha]; if (y && y.e === 'cerrado') return { ok: false, error: 'Este día ya está cerrado. Reábrelo para cambiarlo.' }; return pon({ ...copia(o.dia), f: o.fecha, ver: o.base || 0 }, o.estado === 'publicado' || y && y.e === 'publicado' ? 'publicado' : 'borrador'); }
  if (o.a === 'rutaEstado' || o.a === 'rutaCerrar') {
    const r = await leer(); if (!r.ok || !r.dia) return { ok: false, error: r.error || 'Ese día no existe.' }; const d = r.dia;
    if (o.a === 'rutaCerrar') {
      if (!o.abrir && d.e === 'borrador') return { ok: false, error: 'Primero publica las rutas del día.' };
      if (!o.abrir && d.cam.some(c => c.d.some(q => q.s === 'U'))) return { ok: false, error: 'Todavía hay pedidos en ruta. Marca cómo terminó cada uno.', dia: d };
      return pon(d, o.abrir ? 'publicado' : 'cerrado');
    }
    if (d.e === 'cerrado') return { ok: false, error: 'Este día ya está cerrado. Reábrelo para cambiarlo.' };
    const m = new Map(o.cambios.map(c => [+c.u, c])); Dia.todos(d).forEach(q => { const c = m.get(+q.u); if (!c) return; q.s = c.s; if (c.m) q.m = c.m; else delete q.m; if (c.s === 'U') delete q.h; else q.h = ahora().slice(11); }); return pon(d);
  }
  if (o.a === 'despacho') return { ok: true, publicado: true, choferes: [] };
  if (o.a === 'equipoGuardar') { G.equipo = limpiaEq(o.uno ? [...(G.equipo || []), o.uno] : o.filas); guarda(); return { ok: true, equipo: copia(G.equipo) }; }
  if (o.a === 'horariosGuardar') { G.hor = copia(o.filas); guarda(); return { ok: true, n: G.hor.length }; }
  return { ok: false, error: 'En el entorno de prueba esta acción no está disponible.' };
}
window.Ensayo = { atender, dias: () => Object.values(G.dias).map(copia), hay: () => Object.keys(G.dias).length > 0, borrar: () => { sessionStorage.removeItem(CL); sessionStorage.removeItem('rd-pedidos-prueba'); } };
})();
