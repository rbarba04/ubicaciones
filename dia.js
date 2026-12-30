/* Lógica del día de despacho: estados, pendientes que se arrastran, horarios de recepción, reparto por tiempo
   y los partes para el grupo. La usa almacen.html; se prueba con node pruebas/dia.js */
(function (G) {
'use strict';
const R = typeof module !== 'undefined' ? require('./rutas.js') : G.Rutas, N = R.N;

// ---- Estados ----
const EST = { U: 'En ruta', E: 'Entregado', G: 'Reprogramado', R: 'Rechazo', X: 'Anulado', P: 'Pendiente', M: 'Embalado' };
const MOTIVOS = { G: ['Horario', 'Cola de proveedores', 'Falta cita', 'Local cerrado', 'No estaba', 'Falta documento', 'No alcanzó el tiempo', 'Dirección errada'], R: ['Sin efectivo', 'No hizo el pedido', 'Ya no lo quiere', 'Mal facturado', 'Pedido repetido', 'Sin espacio', 'Producto vencido o dañado', 'Horario'] };
/** Estado escrito a mano en el Excel del almacén -> { s, m, a }. a = ya venía reprogramado. */
function estadoDe(t, enRuta) {
  const x = N(t), a = /REPR|REPOR/.test(x) || undefined;
  const m = /HORA/.test(x) ? 'Horario' : /EFECTIV|EFECIV/.test(x) ? 'Sin efectivo' : /CERRAD/.test(x) ? 'Local cerrado' : /DIGIT|FACTURA/.test(x) ? 'Mal facturado' : /ESTABA/.test(x) ? 'No estaba' : /NO PIDIO|NO QUER|NO QUISO/.test(x) ? 'Ya no lo quiere' : /ESPACIO/.test(x) ? 'Sin espacio' : undefined;
  if (/ENTR\w*GADO|RECOGIDO/.test(x)) return { s: 'E', a };
  if (/ANULAD/.test(x)) return { s: 'X' };
  if (/RECHAZ/.test(x)) return { s: 'R', m };
  if (/^EN RUTA/.test(x)) return { s: 'U', a };
  if (/PENDI/.test(x) && !enRuta) return { s: /EMBAL/.test(x) ? 'M' : 'P', a };
  if (a || /NO SE ENTREGO|CERRADO|PENDI/.test(x)) return { s: 'G', m };
  if (/E[MN]BAL/.test(x)) return { s: 'M' };
  return { s: enRuta ? 'U' : 'P' };
}
const vuelta = t => /SEGUND|^2/i.test(t) ? 2 : /TERCER|^3/i.test(t) ? 3 : 1;
const docHoja = (f, enRuta) => { const e = estadoDe(f.status, enRuta), o = { c: f.cliente, r: f.dir, v: f.vend, n: f.docs, p: f.pde || '', s: e.s, w: vuelta(f.vuelta) }; if (e.m) o.m = e.m; if (e.a) o.a = 1; return o; };
const T = t => N(t).replace(/^MINIBAN (?=\w)/, ''), placa = t => String(t).toUpperCase().replace(/^([A-Z0-9]{3})[ -]?(\d{3})$/, '$1 $2');
/** Hoja del Excel del almacén (Rutas.leerHoja) -> día. */
const diaDeHoja = (f, h) => ({ f, cam: h.camiones.map(c => ({ ch: T(c.chofer), cel: c.celular, pl: placa(c.placa), aux: c.auxiliar || '', d: c.filas.filter(x => N(x.status) !== 'STATUS' && N(x.dir) !== 'RUTA').map(x => docHoja(x, true)) })).filter(c => c.d.length), pen: h.pendientes.filter(x => N(x.dir) !== 'RUTA').map(x => docHoja(x, false)) });

const clave = d => N(d.n) + '|' + N(d.c), claveR = d => clave(d) + '|' + N(d.r);
const todos = dia => [...dia.cam.flatMap(c => c.d), ...dia.pen];
/** Lo que quedó sin entregar. viejo = no figura en el último día, así que quizá ya se resolvió: se ofrece aparte. Un documento en ruta sin estado final solo cuenta si es del último día. */
function arrastre(dias) {
  const m = new Map(), D = dias.slice().sort((a, b) => a.f < b.f ? -1 : 1), ult = D.length ? D[D.length - 1].f : '';
  D.forEach(x => {
    const hoy = new Map();
    todos(x).forEach(d => { const k = clave(d), y = hoy.get(k); if (!y || !/[ERX]/.test(y.s)) hoy.set(k, d); });
    hoy.forEach((d, k) => m.set(k, { ...d, f: x.f }));
  });
  return [...m.values()].filter(d => /[GPM]/.test(d.s) || d.s === 'U' && d.f === ult).map(d => {
    const o = { ...d, de: d.f, a: 1, sf: d.s === 'U', viejo: d.f !== ult }; if (d.s === 'P' || d.s === 'M') { if (!d.a) delete o.a; }
    o.s = d.s === 'M' ? 'M' : 'P'; delete o.u; delete o.f; delete o.m; delete o.h; return o;
  });
}
/** Junta pedidos sin repetir documento; si ya venía arrastrado, conserva la marca y completa importe. */
function juntar(A, B) {
  const m = new Map(), L = [];
  [...A, ...B].forEach(d => { const k = d.n ? clave(d) : ''; if (k && m.has(k)) { const y = m.get(k); if (!y.i && d.i) y.i = d.i; if (d.k) y.k = 1; if (d.a) y.a = 1; return; } const o = { ...d }; if (k) m.set(k, o); L.push(o); });
  return L;
}
const docSistema = d => { const o = { c: d.cliente, r: d.dir, v: d.vend, n: d.docs, p: d.pde, s: 'P', w: 1 }; if (d.imp) o.i = d.imp; if (d.contado) o.k = 1; return o; };

// ---- Horarios de recepción ----
const hora = t => { const x = /^\s*(\d{1,2})(?::(\d\d))?/.exec(String(t || '')); return x ? +x[1] + (+x[2] || 0) / 60 : null; };
const hhmm = h => { const m = Math.round(h * 60); return Math.floor(m / 60) + ':' + String(m % 60).padStart(2, '0'); };
/** Reglas que aplican a un pedido; la más precisa (con dirección) manda. */
function regla(hor, d) {
  const c = N(d.c), r = N(d.r), t = (h, x) => N(h).split(' ').filter(String).every(w => (' ' + x + ' ').includes(' ' + w + ' '));
  const q = hor.filter(h => N(h.cliente) && t(h.cliente, c) && (!N(h.direccion) || t(h.direccion, r))).sort((a, b) => N(b.direccion).length - N(a.direccion).length);
  if (!q.length) return null;
  const v = k => { const h = q.find(x => String(x[k] || '').trim()); return h ? h[k] : ''; }, p = q.find(x => hora(x.desde) != null || hora(x.hasta) != null) || {};
  return { desde: hora(p.desde), hasta: hora(p.hasta), c1: hora(p.corte_desde), c2: hora(p.corte_hasta), dias: N(v('dias')), espera: +v('espera') || 0, nota: [...new Set(q.map(x => x.nota).filter(Boolean))].join(' ') };
}
const HCOL = { cliente: 'CLIENTE', suc: 'SUCURSAL|LOCAL', dias: 'DIAS QUE RECIBE', md: 'MANANA DESDE|DESDE', mh: 'MANANA HASTA', td: 'TARDE DESDE', th: 'TARDE HASTA|HASTA', cita: 'PIDE CITA', espera: 'ESPERA', doc: 'DOCUMENTOS', nota: 'NOTA|COMENTARIO', LUN: 'LUN', MAR: 'MAR', MIE: 'MIE', JUE: 'JUE', VIE: 'VIE', SAB: 'SAB' };
/** Hora de una celda: fracción de día de Excel, 8, "8:30", "2:30 pm". null si está vacía, NaN si no se entiende. */
function horaCelda(x) {
  if (x == null || String(x).trim() === '') return null; let h;
  if (typeof x === 'number') h = x < 1 ? Math.round(x * 1440) / 60 : Number.isInteger(x) ? x : NaN;
  else { const m = /^(\d{1,2})(?:[:.](\d\d))?(?::00)?\s*([ap])?\.?\s*(?:m\.?)?$/i.exec(String(x).trim().replace(/\s/g, ' ')); if (!m || +(m[2] || 0) > 59) return NaN; h = +m[1] + (+m[2] || 0) / 60; if (m[3]) h = h % 12 + (/p/i.test(m[3]) ? 12 : 0); }
  return h > 0 && h < 24 ? h : NaN;
}
/** Lee una hoja del formato de horarios (celdas sin formatear). null si no lo es; si no, reglas listas y filas por corregir. */
function horariosDeHoja(F) {
  const nom = c => { const x = N(c); return Object.keys(HCOL).find(k => HCOL[k].split('|').some(t => x === t || (t.length > 3 && x.startsWith(t + ' ')))); };
  const i = F.findIndex(f => { const q = f.map(nom); return q.includes('cliente') && q.includes('md'); }); if (i < 0) return null;
  const K = {}; F[i].forEach((c, j) => { const k = nom(c); if (k && !(k in K)) K[k] = j; }); const L = [], mal = [];
  F.slice(i + 1).forEach((f, j) => {
    const v = k => k in K && f[K[k]] != null ? String(f[K[k]]).trim() : '', fila = i + j + 2, c = v('cliente'), err = t => mal.push({ fila, c: c || 'Sin cliente', t }), D = R.DIAS, w = D.map(d => N(d).slice(0, 3));
    if (!Object.keys(K).some(k => k !== 'cliente' && k !== 'suc' && v(k))) return; // sin horario: todavía no se llenó
    if (!c) return err('falta el cliente');
    const [md, mh, td, th] = ['md', 'mh', 'td', 'th'].map(k => k in K ? horaCelda(f[K[k]]) : null);
    if ([md, mh, td, th].some(Number.isNaN)) return err('hay una hora que no se entiende; va como 8:00 o 14:30');
    if ((md != null && mh != null && td == null && th != null) || (md != null && mh == null && td != null)) return err('completa las horas de mañana y tarde');
    const o = [md, mh, td, th].filter(x => x != null); if (o.some((x, n) => n && x < o[n - 1]) || (o.length > 1 && o[0] === o[o.length - 1]) || (md != null && md === mh) || (td != null && td === th)) return err('las horas no van en orden');
    let ds = D.filter((d, n) => v(w[n])); const t = N(v('dias')).replace(/ A DOMINGO/, ' A SABADO').replace(/^DOMINGO A /, 'LUNES A ').replace(/DOMINGO/, '').trim();
    if (!ds.length && t && !/^TODOS/.test(t)) {
      const ab = t.split(' ').map(x => x === 'A' ? 'A' : w.indexOf(x.slice(0, 3))).filter(x => x === 'A' || x >= 0), z = new Set(); ab.forEach((x, n) => { if (x !== 'A') z.add(x); else if (n && ab[n + 1] != null) for (let y = ab[n - 1]; y !== ab[n + 1]; y = (y + 1) % D.length) z.add(y); });
      if (!z.size || /(^| )(NO|MENOS|EXCEPTO|SALVO)( |$)/.test(t)) return err('no se entienden los días'); ds = D.filter((d, n) => z.has(n));
    }
    const e = v('espera'); if (e && !/^\d{1,3}$/.test(e)) return err('la espera va en minutos, solo el número');
    const p = x => x && (/[.!?]$/.test(x) ? x : x + '.'), nota = [/^S/i.test(v('cita')) && 'Pide cita.', v('doc') && p(/^llevar/i.test(v('doc')) ? v('doc') : 'Llevar ' + v('doc')), p(v('nota'))].filter(Boolean).join(' '); if (nota.length > 200) return err('acorta la nota y los documentos');
    const corto = (x, n) => { x = x.replace(/(,\s*LIMA){1,2}\s*$/i, ''); return x.length <= n ? x : x.slice(0, n + 1).replace(/[^A-Za-z0-9ÁÉÍÓÚÑÜáéíóúñü]+[A-Za-z0-9ÁÉÍÓÚÑÜáéíóúñü]*$/, ''); }, g = h => h == null ? '' : hhmm(h); // el servicio guarda hasta 80 letras: cortar entre palabras
    L.push({ cliente: corto(c, 80), direccion: /^TOD[AO]S/.test(N(v('suc'))) ? '' : corto(v('suc'), 80), dias: ds.length === D.length ? '' : ds.join(' '), desde: g(md != null ? md : td), hasta: g(th != null ? th : td != null ? null : mh), corte_desde: td != null && mh != null ? g(mh) : '', corte_hasta: td != null && mh != null ? g(td) : '', espera: e === '0' ? '' : e, nota });
  });
  return { L, mal };
}
/** Suma reglas nuevas a las que hay: la del mismo cliente y local se reemplaza, el resto queda. */
function juntarHorarios(A, B) {
  const den = (x, y) => { const q = N(y).split(' '); return N(x).split(' ').every(w => q.includes(w)); }, igual = (x, y) => N(x.direccion) === N(y.direccion) && (den(x.cliente, y.cliente) || den(y.cliente, x.cliente)), txt = h => ['dias', 'desde', 'hasta', 'corte_desde', 'corte_hasta', 'espera', 'nota'].map(k => N(h[k])).join('|');
  const L = A.slice(), n = { nuevos: 0, cambian: 0, iguales: 0 };
  B.forEach(b => { const i = L.findIndex(a => igual(a, b)); if (i < 0) { L.push(b); n.nuevos++; } else { txt(L[i]) === txt(b) ? n.iguales++ : n.cambian++; L[i] = b; } });
  return { L, ...n };
}
const SALIDA = 7.5, VEL = 18, ENTREGA = .5, EXTRA = .25;
/** Prepara cada parada con su horario y su tiempo de atención. */
function conHorario(S, hor, fecha) {
  const w = N(R.DIAS[R.diaSemana(fecha)]);
  S.forEach(s => {
    const L = s.docs.map(d => regla(hor, { c: d.cliente, r: d.dir })).filter(Boolean), max = k => L.map(x => x[k]).filter(x => x != null);
    s.t = ENTREGA + (new Set(s.docs.map(d => N(d.cliente))).size - 1) * EXTRA + Math.max(0, ...L.map(x => x.espera)) / 60;
    const a = max('desde'), b = max('hasta'), p = L.find(x => x.c1 != null && x.c2 != null);
    s.desde = a.length ? Math.max(...a) : null; s.hasta = b.length ? Math.min(...b) : null; s.c1 = p ? p.c1 : null; s.c2 = p ? p.c2 : null;
    s.diaNo = L.some(x => x.dias && !x.dias.split(' ').includes(w)); s.nota = [...new Set(L.map(x => x.nota).filter(Boolean))].join(' ');
  });
  return S;
}
/** Horas estimadas de una ruta: llegada a cada parada, regreso y minutos fuera de horario. */
function simular(ruta) {
  let h = SALIDA, p = R.ALMACEN, tarde = 0; const eta = [];
  ruta.forEach(s => {
    h += R.dist(p, s.p) / VEL; p = s.p; const llega = h;
    if (s.desde != null && h < s.desde) h = s.desde;
    if (s.c1 != null && h >= s.c1 && h < s.c2) h = s.c2;
    const f = s.hasta != null && h > s.hasta ? h - s.hasta : 0; tarde += f;
    eta.push({ llega, atiende: h, tarde: f > 0 }); h += s.t == null ? ENTREGA : s.t;
  });
  return { eta, fin: ruta.length ? h + R.dist(p, R.ALMACEN) / VEL : SALIDA, tarde };
}
/** km + castigo por jornada larga (empareja camiones), por llegar fuera de horario o volver después de las 17:00. */
const costo = r => { if (!r.length) return 0; const x = simular(r); return R.km(r) + x.tarde * 30 + (x.tarde ? 15 : 0) + Math.max(0, x.fin - 17) * 40 + (x.fin - SALIDA) ** 2; };
function mejorLugar(r, x) { let b = null; for (let k = 0; k <= r.length; k++) { const q = r.slice(); q.splice(k, 0, x); const c = costo(q); if (!b || c < b.c) b = { c, r: q }; } return b; }
/** Mejor orden considerando horarios. */
function ordenar(r) {
  let a = R.ordenar(r), c = costo(a), m = a.length > 1;
  const inv = a.slice().reverse(); if (m && costo(inv) < c) { a = inv; c = costo(inv); }
  while (m) {
    m = false;
    for (const x of a.slice()) { const b = mejorLugar(a.filter(y => y !== x), x); if (b.c < c - 1e-6) { a = b.r; c = b.c; m = true; } }
    for (let i = 0; i < a.length - 1; i++) for (let j = i + 1; j < a.length; j++) { const q = a.slice(0, i).concat(a.slice(i, j + 1).reverse(), a.slice(j + 1)), d = costo(q); if (d < c - 1e-6) { a = q; c = d; m = true; } }
  }
  return a;
}
// Vecinas: paradas a menos de CERCA km. Separarlas en camiones distintos cuesta, más cuanto más juntas están.
const CERCA = 6, JUNTAS = 1.5;
const lazo = (a, b) => { const d = R.dist(a.p, b.p); return d < CERCA ? JUNTAS * (1 - d / CERCA) : 0; };
/** Mejora un reparto moviendo o intercambiando paradas entre camiones. */
function mejorar(L0, topes, une) {
  const L = L0.map(ordenar), C = L.map(costo); let m = true, v = 0;
  const con = (s, r, no) => r.reduce((t, y) => y === s || y === no ? t : t + une.get(s).get(y), 0);
  while (m && v++ < 40) {
    m = false;
    for (const s of L.flat()) {
      const a = L.findIndex(r => r.includes(s)), A = ordenar(L[a].filter(y => y !== s)), ca = costo(A), sa = con(s, L[a]); let mejor = null;
      for (let b = 0; b < L.length; b++) {
        if (b === a) continue;
        if (L[b].length < topes[b]) { const q = mejorLugar(L[b], s), g = C[a] + C[b] - ca - q.c + con(s, L[b]) - sa; if (g > 1e-6 && (!mejor || g > mejor.g)) mejor = { g, b, A, B: q.r }; }
        for (const y of L[b]) { const p = mejorLugar(A, y), q = mejorLugar(L[b].filter(z => z !== y), s), g = C[a] + C[b] - p.c - q.c + con(s, L[b], y) - sa + con(y, L[a], s) - con(y, L[b]); if (g > 1e-6 && (!mejor || g > mejor.g)) mejor = { g, b, A: p.r, B: q.r }; }
      }
      if (mejor) { L[a] = ordenar(mejor.A); L[mejor.b] = ordenar(mejor.B); C[a] = costo(L[a]); C[mejor.b] = costo(L[mejor.b]); m = true; }
    }
  }
  let sep = 0; L.forEach((r, i) => r.forEach(s => L.slice(i + 1).forEach(q => { sep += con(s, q); })));
  return { L, c: C.reduce((a, b) => a + b, 0) + sep };
}
/** Reparte entre camiones equilibrando km, horarios, hora de regreso y zonas juntas. Prueba varios arranques y se queda con el mejor. */
function proponer(S, topes) {
  const x = R.armar(S, topes), T = x.rutas.flat(), K = topes.length, une = new Map(T.map(a => [a, new Map(T.map(b => [b, a === b ? 0 : lazo(a, b)]))]));
  const ini = [x.rutas], ang = s => Math.atan2(s.p[0] - R.ALMACEN[0], s.p[1] - R.ALMACEN[1]), O = T.slice().sort((a, b) => ang(a) - ang(b)), n = O.length, tam = Math.ceil(n / K);
  // Barridos: gajos alrededor del almacén, empezando en distintos puntos.
  if (K > 1 && n > K && topes.every(t => t >= tam)) for (let j = 0; j < 6; j++) { const g = Math.round(j * tam / 6), Q = [...O.slice(g), ...O.slice(0, g)]; ini.push(topes.map((_, k) => Q.slice(k * tam, (k + 1) * tam))); }
  const t0 = Date.now(); let mejor = null;
  for (const L of ini) { if (mejor && Date.now() - t0 > 2500) break; const r = mejorar(L, topes, une); if (!mejor || r.c < mejor.c - 1e-6) mejor = r; }
  return { rutas: mejor.L, fuera: x.fuera };
}

// ---- Otras formas de repartir ----
const ZONAS_JUNTAS = [['SANTA ANITA', 'LA MOLINA']]; // pedido de gerencia: van en el mismo camión
/** Pares de zonas que deberían ir juntas y quedaron en más de un camión. */
const separadas = L => ZONAS_JUNTAS.filter(([a, b]) => { const t = z => L.some(r => r.some(s => s.distrito === z)); return t(a) && t(b) && L.filter(r => r.some(s => s.distrito === a || s.distrito === b)).length > 1; });
/** Reordena los camiones de L para que se parezcan lo más posible a los de B (así cada chofer conserva su zona). */
function alinear(L, B) {
  const de = new Map(); B.forEach((r, k) => r.forEach(s => de.set(s, k))); const igual = L.map(r => B.map((_, k) => r.filter(s => de.get(s) === k).length)), sal = Array(B.length), libres = new Set(L.keys()), pend = new Set(B.keys());
  if (L.length < 7) { let mejor = null; const va = (k, us, t) => { if (k === L.length) { if (!mejor || t > mejor.t) mejor = { t, us }; return; } L.forEach((_, i) => { if (!us.includes(i)) va(k + 1, [...us, i], t + igual[i][k]); }); }; va(0, [], 0); return mejor.us.map(i => L[i]); }
  while (libres.size) { let b = null; libres.forEach(i => pend.forEach(k => { if (!b || igual[i][k] > b.n) b = { n: igual[i][k], i, k }; })); sal[b.k] = L[b.i]; libres.delete(b.i); pend.delete(b.k); }
  return sal;
}
const distintas = (L, B) => L.reduce((t, r, k) => t + r.filter(s => !B[k].includes(s)).length, 0);
/** Hasta n formas distintas de repartir las mismas paradas con los mismos criterios, la mejor primero. No bloquea la página; si sigue() da falso, abandona. */
async function alternativas(S, topes, n = 3, sigue = () => true) {
  const x = proponer(S, topes), T = x.rutas.flat(), K = topes.length, N0 = T.length, une = new Map(T.map(a => [a, new Map(T.map(b => [b, a === b ? 0 : lazo(a, b)]))])), t0 = Date.now();
  const valor = L => { let s = L.reduce((t, r) => t + costo(r), 0) + separadas(L).length * 20; L.forEach((r, i) => r.forEach(a => L.slice(i + 1).forEach(q => q.forEach(b => { s += une.get(a).get(b); })))); return s; };
  const V = [{ L: x.rutas, c: valor(x.rutas) }]; let z = 7; const azar = () => (z = z * 16807 % 2147483647) / 2147483647; // siempre la misma secuencia: el mismo día da las mismas opciones
  const ang = s => Math.atan2(s.p[0] - R.ALMACEN[0], s.p[1] - R.ALMACEN[1]), O = T.slice().sort((a, b) => ang(a) - ang(b));
  if (K > 1 && N0 > K) for (let j = 0; j < 60 && Date.now() - t0 < 5000; j++) {
    if (j % 4 === 0) { await new Promise(r => setTimeout(r)); if (!sigue()) return null; }
    let L;
    if (j % 2) { const g = Math.floor(azar() * N0), Q = [...O.slice(g), ...O.slice(0, g)], c = [0, ...Array.from({ length: K - 1 }, (_, i) => Math.round((i + 1) * N0 / K + (azar() - .5) * 4)), N0]; L = topes.map((_, i) => Q.slice(c[i], c[i + 1])); }
    else { const P = T.map(s => [azar(), s]).sort((a, b) => a[0] - b[0]).map(q => q[1]); L = P.slice(0, K).map(s => [s]); P.slice(K).forEach(s => { L.filter((r, i) => r.length < topes[i]).sort((a, b) => R.dist(a[0].p, s.p) - R.dist(b[0].p, s.p))[0].push(s); }); }
    if (L.some((r, i) => !r.length || r.length > topes[i])) continue;
    const q = mejorar(L, topes, une).L; if (q.every(r => r.length)) V.push({ L: q, c: valor(q) });
  }
  V.sort((a, b) => a.c - b.c); const min = Math.max(2, Math.round(N0 * .15)), ops = [];
  for (const v of V) { if (ops.length === n || v.c > V[0].c * 1.15) break; if (ops.every(o => distintas(alinear(v.L, o), o) >= min)) ops.push(ops.length ? alinear(v.L, ops[0]) : v.L); }
  return { ops, fuera: x.fuera };
}

// ---- Partes para el grupo ----
const etiqueta = d => ({ U: d.a ? 'EN RUTA / REPROG' : 'EN RUTA', E: d.a ? 'ENTREGADO / REPROG' : 'ENTREGADO', G: 'REPROGRAMACION', R: 'RECHAZO', X: 'ANULADO', P: d.a ? 'PENDIENTE / REPROG' : 'PENDIENTE', M: 'EMBALADO' }[d.s]) + (d.m && /[GR]/.test(d.s) ? ' - ' + d.m.toUpperCase() : '');
const VUELTAS = ['', 'PRIMERA', 'SEGUNDA', 'TERCERA'];
const corta = r => String(r).replace(/\s*,\s*LIMA\s*,\s*LIMA\s*$/i, '');
function cuenta(L) { const o = { t: L.length }; Object.keys(EST).forEach(k => { o[k] = L.filter(d => d.s === k).length; }); return o; }
const plural = (n, a, b) => n + ' ' + (n === 1 ? a : b);
/** Texto que acompaña las imágenes. tipo: 'inicio', 'avance' o 'final'. */
function texto(dia, tipo, fechaLarga, hor) {
  const L = dia.cam.flatMap(c => c.d), t = cuenta(L), no = L.filter(d => /[GR]/.test(d.s)), cam = dia.cam.filter(c => c.d.length);
  const det = no.length ? ['', '*No entregados:*', ...no.map(d => `• ${d.c} (doc. ${d.n || 's/n'}): ${EST[d.s].toLowerCase()}${d.m ? ', ' + d.m.toLowerCase() : ''}`)] : [];
  const pen = dia.pen.length ? ['', `*Pendientes por despachar:* ${dia.pen.length}`, ...dia.pen.map(d => `• ${d.c} (doc. ${d.n || 's/n'})${d.s === 'M' ? ': embalado' : ''}`)] : [];
  if (tipo === 'inicio') return ['BUENOS DÍAS, ADJUNTO LA PROGRAMACIÓN DE HOY', `*${fechaLarga}*`, `${plural(cam.length, 'camión', 'camiones')}, ${plural(L.length, 'documento', 'documentos')}`, '', ...cam.map(c => `• ${c.ch} (${c.pl || 'sin placa'}): ${plural(c.d.length, 'documento', 'documentos')}`), ...pen].join('\n');
  const cab = tipo === 'final' ? 'BUENAS TARDES, ADJUNTO EL CIERRE DE RUTAS' : 'BUENAS TARDES, ADJUNTO EL AVANCE';
  return [cab, `*${fechaLarga}${tipo === 'avance' ? ', ' + hor : ''}*`, `Entregados: ${t.E} de ${t.t}`, t.U ? `En ruta: ${t.U}` : null, t.G ? `Reprogramados: ${t.G}` : null, t.R ? `Rechazos: ${t.R}` : null, t.X ? `Anulados: ${t.X}` : null, '',
    ...cam.map(c => { const q = cuenta(c.d); return `• ${c.ch} (${c.pl || 'sin placa'}): ${q.E} de ${q.t}${q.U ? ', ' + q.U + ' en ruta' : ''}`; }), ...det, ...(tipo === 'final' ? pen : [])].filter(x => x !== null).join('\n');
}

const TINTA = { E: ['#c6efce', '#0b6b1e'], U: ['#ddebf7', '#1f5fa8'], G: ['#ffeb9c', '#7a5200'], R: ['#ffc7ce', '#9c0006'], X: ['#e3e3e3', '#444444'], P: ['#fff2cc', '#7a5200'], M: ['#e2dcf3', '#4b3a86'] };
/** Dibuja un cuadro como los del almacén. sello = fecha y hora que va en la cabecera. */
function lienzo(bloques, sello) {
  const E = 2, W = [300, 500, 270, 250, 74, 96, 96], T = W.reduce((a, b) => a + b, 0), F = 26, sep = 18, c = document.createElement('canvas');
  const alto = b => (b.pen ? 34 : 52) + 26 + b.d.length * F; c.width = T * E; c.height = (bloques.reduce((a, b) => a + alto(b) + sep, 0) - sep) * E;
  const x = c.getContext('2d'); x.scale(E, E); x.fillStyle = '#fff'; x.fillRect(0, 0, T, c.height); x.textBaseline = 'middle'; let y = 0;
  const caja = (t, X, Y, w, h, fondo, tinta, fuente, izq) => {
    x.fillStyle = fondo; x.fillRect(X, Y, w, h); x.strokeStyle = '#8ea9c9'; x.lineWidth = 1; x.strokeRect(X + .5, Y + .5, w, h); if (!t) return;
    x.fillStyle = tinta; x.font = fuente; let s = String(t); while (s.length > 1 && x.measureText(s).width > w - 10) s = s.slice(0, s.endsWith('…') ? -2 : -1) + '…';
    x.textAlign = izq ? 'left' : 'center'; x.fillText(s, izq ? X + 5 : X + w / 2, Y + h / 2 + 1);
  };
  const G1 = 'bold italic 14px Calibri, Arial, sans-serif', G2 = 'bold 13px Calibri, Arial, sans-serif', X = i => W.slice(0, i).reduce((a, b) => a + b, 0);
  bloques.forEach(b => {
    if (b.pen) { caja('PENDIENTES ' + sello, 0, y, T, 34, '#00b0f0', '#fff', G1); y += 34; }
    else {
      const au = (b.aux || '').split(' / ').filter(Boolean), z = '#2f5597';
      caja(sello, 0, y, W[0], 52, z, '#fff', G1); caja('DESPACHO SAGA CORP / SAGA DIS', X(1), y, W[1], 52, z, '#fff', G1); caja('CHOFER: ' + b.ch + (b.cel ? ' ' + b.cel.replace(/(\d{3})(?=\d)/g, '$1 ') : ''), X(2), y, W[2], 52, z, '#fff', G1);
      caja('AUXILIAR: ' + (au[0] || '-'), X(3), y, W[3] + W[4] + W[5], 26, z, '#fff', G1); caja(au.length > 1 ? 'AUXILIAR: ' + au.slice(1).join(' / ') : '', X(3), y + 26, W[3] + W[4] + W[5], 26, z, '#fff', G1); caja(b.pl, X(6), y, W[6], 52, z, '#fff', G1); y += 52;
    }
    ['CLIENTES', 'RUTA', 'VENDEDOR', 'STATUS', 'PDE', '# DOC', 'VUELTAS'].forEach((t, i) => caja(t, X(i), y, W[i], 26, '#fff', '#1f3864', G1)); y += 26;
    b.d.forEach((d, i) => {
      const f = i % 2 ? '#fff' : '#d9e1f2', q = TINTA[d.s];
      caja(d.c, 0, y, W[0], F, f, '#111', G2, 1); caja(corta(d.r), X(1), y, W[1], F, f, '#111', G2, 1); caja(d.v, X(2), y, W[2], F, f, '#111', G2, 1);
      caja(etiqueta(d), X(3), y, W[3], F, q[0], q[1], G2); caja(d.p, X(4), y, W[4], F, f, '#1f3864', G2); caja(d.n, X(5), y, W[5], F, f, '#111', G2); caja(b.pen ? '' : VUELTAS[d.w || 1], X(6), y, W[6], F, '#ddebf7', '#1f3864', G2); y += F;
    }); y += sep;
  });
  return c;
}

const api = { EST, MOTIVOS, estadoDe, diaDeHoja, todos, clave, claveR, arrastre, juntar, docSistema, hora, hhmm, regla, horariosDeHoja, juntarHorarios, conHorario, simular, costo, ordenar, proponer, alternativas, alinear, distintas, separadas, etiqueta, corta, cuenta, texto, lienzo, VUELTAS };
if (typeof module !== 'undefined') module.exports = api; else G.Dia = api;
})(this);
