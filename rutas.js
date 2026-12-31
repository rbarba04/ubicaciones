/* Lógica de despacho sin pantalla: lee los Excel, aplica el cuadro de días y arma las rutas.
   La usan despacho.html y rutas.html; se prueba con node pruebas/rutas.js */
(function (G) {
'use strict';
const T = v => v == null ? '' : String(v).replace(/\s+/g, ' ').trim();
const N = s => T(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/[^A-Z0-9]+/g, ' ').trim();
const esProv = d => !/LIMA\s*,\s*LIMA\s*$|CALLAO\s*$/i.test(d);

/** Hasta julio de 2026 el camión iba en una sola celda: "DESPACHO ... AL 14-01-2026 / CHOFER: JUAN - BDO849 - 961 839 361 AUXILIAR: X". */
function cabeceraVieja(t) {
  const x = /\bAL\s+[\d\/.\-]+\s*[\/\-]?\s*(.+)$/i.exec(t || ''); if (!x) return null;
  const [a, ...b] = x[1].split(/\/?\s*AUXILIAR(?:ES)?\s*:?\s*/i), q = a.replace(/^CHOFER\s*:?\s*/i, ''), pl = /\b[A-Z]{3}[ -]?\d{3}\b(?!\s*\d{3})/i.exec(q), r = pl ? q.replace(pl[0], ' ') : q;
  return { chofer: ((/^[^\d\-–\/]+/.exec(r) || [''])[0]).trim().toUpperCase(), celular: (/9(?:\s*\d){8}/.exec(r) || [''])[0].replace(/\D/g, ''), placa: pl ? pl[0].toUpperCase() : '', aux: b.map(v => v.trim()).filter(Boolean).join(' / ') };
}

/** Hoja del almacén: un bloque por camión, desde "CHOFER:" hasta "PENDIENTES". */
function leerHoja(filas) {
  const cam = [], pendientes = []; let c = null, enPend = false, cols = [];
  for (const f of filas) {
    const x = f.map(T), ch = x.find(v => /^CHOFER\s*:/i.test(v));
    if (ch || x.some(v => /DESPACHO SAGA/i.test(v))) {
      enPend = false; const t = (ch || '').replace(/^CHOFER\s*:\s*/i, '');
      c = { chofer: t.replace(/[\d\-–\s]+$/, '').trim(), celular: (t.match(/\d/g) || []).join('').slice(-9), placa: x.find(v => /^[A-Z0-9]{3}[ -]?\d{3}$/i.test(v)) || '', aux: [], paradas: [], filas: [] };
      if (!ch) { const v = cabeceraVieja(x.find(q => /DESPACHO SAGA/i.test(q))); if (v) { c.chofer = v.chofer; c.celular = v.celular; c.placa = c.placa || v.placa; if (v.aux) c.aux.push(v.aux); } }
      cam.push(c);
    }
    const a = x.find(v => /^AUXILIAR\s*:/i.test(v)); if (a && c) c.aux.push(a.replace(/^AUXILIAR\s*:\s*/i, ''));
    if (ch || a) continue;
    if (/^PENDIENTE/i.test(x[0])) { enPend = true; c = null; continue; }
    if (/^CLIENTES?$/i.test(x[0]) || /^RUTA$/i.test(x[1])) { cols = x.map(v => v.toUpperCase()); continue; }
    if (!x[0] || !x[1] || /DESPACHO SAGA/i.test(x.join(' '))) continue;
    const g = (...n) => { const i = cols.findIndex(v => n.includes(v)); return i < 0 ? '' : x[i] || ''; };
    const s = { cliente: x[0], dir: x[1], vend: g('VENDEDOR'), status: g('STATUS', 'ESTATUS'), docs: g('# DOC'), vuelta: g('VUELTAS').toUpperCase() }, fila = { ...s, pde: g('PDE') };
    if (enPend) { pendientes.push(fila); continue; }
    if (!c) continue;
    c.filas.push(fila);
    const y = c.paradas.find(p => p.cliente === s.cliente && p.dir === s.dir && p.vuelta === s.vuelta);
    if (y) { if (s.docs) y.docs += ', ' + s.docs; } else c.paradas.push(s);
  }
  return { camiones: cam.filter(k => k.paradas.length).map(k => ({ ...k, auxiliar: k.aux.join(' / '), aux: undefined })), pendientes, pend: pendientes.length };
}
const fechaHoja = n => { const x = /^\D*(\d{1,2})-(\d{1,2})-(\d{2,4})/.exec(n.trim()); return x && +x[2] <= 12 && +x[1] <= 31 ? (x[3].length === 2 ? '20' + x[3] : x[3]) + '-' + x[2].padStart(2, '0') + '-' + x[1].padStart(2, '0') : ''; };

/** Reporte del sistema (una fila por documento). null si el archivo no es ese reporte. */
function leerSistema(filas) {
  const e = (filas[0] || []).map(v => T(v).toLowerCase()), i = k => e.indexOf(k);
  if (['razsoc', 'diretg', 'numsun', 'nomvnd'].some(k => i(k) < 0)) return null;
  const g = (f, k) => i(k) < 0 ? '' : T(f[i(k)]);
  // "LI" = ya liquidado: no se vuelve a despachar.
  return filas.slice(1).filter(f => g(f, 'razsoc') && g(f, 'diretg') && g(f, 'estdsp') !== 'LI')
    .map(f => ({ cliente: g(f, 'razsoc'), dir: g(f, 'diretg'), vend: g(f, 'nomvnd'), docs: g(f, 'numsun'), pde: g(f, 'nrodsp').replace(/^0+/, ''), status: '', imp: parseFloat(g(f, 'pretot').replace(/,/g, '')) || 0, contado: /^CONTADO/i.test(g(f, 'dester')) }));
}

// ---- Cuadro "RUTA AB - MULTIMARCA DESPACHO" (lunes a sábado) ----
const D = s => s.split(',');
const NEGRO = [D('LOS OLIVOS,SAN JUAN DE LURIGANCHO,SAN MARTIN DE PORRES,INDEPENDENCIA,COMAS'), D('LA MOLINA,SANTA ANITA,ATE'), D('SAN BORJA,SAN LUIS,LA VICTORIA,VILLA EL SALVADOR'),
  D('SANTIAGO DE SURCO,CHORRILLOS,BARRANCO,SAN JUAN DE MIRAFLORES,VILLA MARIA DEL TRIUNFO'), D('MIRAFLORES,SURQUILLO,SAN ISIDRO,LINCE,JESUS MARIA'), D('SAN MIGUEL,PUEBLO LIBRE,MAGDALENA DEL MAR,LIMA,CALLAO,BRENA')];
const ROJO = [D('INDEPENDENCIA,VENTANILLA,COMAS,CARABAYLLO,PUENTE PIEDRA'), D('SANTA ANITA,ATE,LURIGANCHO,PACHACAMAC'), D('VILLA EL SALVADOR,VILLA MARIA DEL TRIUNFO'),
  D('SAN JUAN DE MIRAFLORES,LIMA,RIMAC,CHORRILLOS,BARRANCO'), D('SAN JUAN DE LURIGANCHO,LA VICTORIA,EL AGUSTINO,LINCE,MAGDALENA DEL MAR'), D('CALLAO,LOS OLIVOS,SAN MARTIN DE PORRES,LURIN,MALA')];
const VEND_ROJO = /EGOAVIL|ALMEYDA|ITURRIZAGA|^OSCAR .*PAREDES/;
// Se acomoda a cualquier ruta: le valen los días de los dos cuadros.
const VEND_AMBOS = /^RAFAEL .*RAMIREZ/;
const ALIAS = { 'CERCADO DE LIMA': 'LIMA', 'LURIGANCHO CHOSICA': 'LURIGANCHO', CHOSICA: 'LURIGANCHO', SURCO: 'SANTIAGO DE SURCO', MAGDALENA: 'MAGDALENA DEL MAR' };
// Distritos que no figuran en el cuadro: van con el vecino.
const VECINO = { BELLAVISTA: 'CALLAO', 'LA PERLA': 'CALLAO', 'LA PUNTA': 'CALLAO', 'CARMEN DE LA LEGUA REYNOSO': 'CALLAO', 'MI PERU': 'VENTANILLA', 'SANTA ROSA': 'VENTANILLA', ANCON: 'VENTANILLA', 'PUNTA HERMOSA': 'LURIN', 'PUNTA NEGRA': 'LURIN', 'SAN BARTOLO': 'LURIN', CIENEGUILLA: 'PACHACAMAC', CHACLACAYO: 'LURIGANCHO' };
// Departamento de Lima, pero se despachan por agencia como las provincias.
const agencia = dist => ['HUACHO', 'HUALMAY', 'BARRANCA', 'SAN VICENTE DE CANETE'].includes(N(dist));
// Playas del sur de La Esquina de la Planicie: viernes, en un carro aparte de los camiones. Solo informa; Armar rutas no lo usa.
const carroAparte = (cliente, dir) => /ESQUINA DE LA PLANICIE/.test(N(cliente)) && /(ASIA CANETE|SAN ANTONIO CANETE|SANTA MARIA DEL MAR LIMA) LIMA$/.test(N(dir));
const DIAS = ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const distrito = dir => { const x = N(dir.split(/ ?- /).pop().split(',')[0]); return ALIAS[x] || x; };
/** Días (0 = lunes) en que toca ese distrito para ese vendedor; el otro color solo si el suyo no lo tiene. */
function diasDe(dist, vend) {
  const d = VECINO[dist] || dist, en = q => q.map((l, i) => l.includes(d) ? i : -1).filter(i => i >= 0), r = VEND_ROJO.test(N(vend)), a = en(r ? ROJO : NEGRO);
  if (VEND_AMBOS.test(N(vend))) return [...new Set([...a, ...en(ROJO)])].sort();
  return a.length ? a : en(r ? NEGRO : ROJO);
}
const diaSemana = f => { const [a, b, c] = f.split('-').map(Number); return (new Date(Date.UTC(a, b - 1, c)).getUTCDay() + 6) % 7; };

// ---- Ubicación y distancias ----
const ALMACEN = [-12.0626754, -76.9764759], AGENCIAS = [-12.066, -77.021];
// Centro aproximado, solo para distritos sin ningún cliente ubicado.
const CENTRO = { CARABAYLLO: [-11.89, -77.03], LIMA: [-12.05, -77.04], LURIN: [-12.27, -76.87], 'PUNTA HERMOSA': [-12.33, -76.82], BELLAVISTA: [-12.062, -77.1], 'LA PERLA': [-12.067, -77.108], 'SANTA ROSA': [-11.8, -77.17], VENTANILLA: [-11.875, -77.125], RIMAC: [-12.03, -77.03], 'PUENTE PIEDRA': [-11.866, -77.077], PACHACAMAC: [-12.23, -76.86], ANCON: [-11.77, -77.17], CIENEGUILLA: [-12.12, -76.81], CHACLACAYO: [-11.98, -76.77], LURIGANCHO: [-11.94, -76.7], 'EL AGUSTINO': [-12.04, -77], 'VILLA EL SALVADOR': [-12.213, -76.937], 'VILLA MARIA DEL TRIUNFO': [-12.16, -76.93], MALA: [-12.658, -76.63], 'CARMEN DE LA LEGUA REYNOSO': [-12.043, -77.096], 'LA PUNTA': [-12.072, -77.163], 'MI PERU': [-11.855, -77.125] };
const rad = Math.PI / 180;
/** Línea recta + 35 %: estimación, no recorrido por calles. */
function dist(a, b) {
  const h = Math.sin((b[0] - a[0]) * rad / 2) ** 2 + Math.cos(a[0] * rad) * Math.cos(b[0] * rad) * Math.sin((b[1] - a[1]) * rad / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h)) * 1.35;
}
const km = R => { if (!R.length) return 0; let s = dist(ALMACEN, R[0].p) + dist(R[R.length - 1].p, ALMACEN); for (let i = 1; i < R.length; i++) s += dist(R[i - 1].p, R[i].p); return s; };

/** Junta documentos en paradas: misma dirección, mismo punto exacto o provincia (agencias). */
function agrupar(docs, ubic, zonas, fecha) {
  const w = diaSemana(fecha), m = new Map(), vistos = new Set();
  docs.forEach((d, i) => {
    const k = N(d.docs) + '|' + N(d.cliente) + '|' + N(d.dir); if (d.docs && vistos.has(k)) return; vistos.add(k);
    const u = ubic[i] || {}, prov = esProv(d.dir), z = distrito(d.dir), con = !prov && u.lat !== '' && u.lat != null, exacta = con && !u.ap;
    const p = prov ? AGENCIAS : con ? [+u.lat, +u.lng] : zonas[z] || CENTRO[z] || CENTRO[VECINO[z]] || null;
    const id = prov ? 'AGENCIAS' : exacta ? p.map(v => v.toFixed(4)).join() : N(d.dir);
    if (!m.has(id)) m.set(id, { id, p: p || ALMACEN, tipo: prov ? 'provincia' : exacta ? 'exacta' : p ? 'zona' : 'nada', distrito: prov ? 'AGENCIAS (PROVINCIA)' : z, docs: [], toca: [] });
    const s = m.get(id), dias = prov ? [] : diasDe(z, d.vend);
    s.docs.push(d); if (d.arrastre) s.arrastre = true;
    s.toca.push(...dias.filter(x => !s.toca.includes(x))); if (dias.includes(w)) s.enDia = true;
  });
  // Provincia no tiene día en el cuadro y los arrastrados ya esperaron: no se marcan fuera de día.
  return [...m.values()].map(s => ({ ...s, fuera: !s.enDia && !s.arrastre && s.tipo !== 'provincia' }));
}

/** Mejor orden de una ruta: invertir tramos y mover paradas hasta que no mejore. */
function ordenar(R) {
  R = R.slice(); const n = R.length, p = i => i < 0 || i >= R.length ? ALMACEN : R[i].p; let m = n > 1;
  while (m) {
    m = false;
    for (let i = 0; i < n - 1; i++) for (let j = i + 1; j < n; j++)
      if (dist(p(i - 1), p(j)) + dist(p(i), p(j + 1)) < dist(p(i - 1), p(i)) + dist(p(j), p(j + 1)) - 1e-6) { R = R.slice(0, i).concat(R.slice(i, j + 1).reverse(), R.slice(j + 1)); m = true; }
    for (let i = 0; i < n; i++) { const x = R[i], g = quitar(R, i), B = R.filter((_, k) => k !== i), q = lugar(B, x); if (q.c < g - 1e-6) { B.splice(q.j, 0, x); R = B; m = true; } }
  }
  return R;
}
/** km que se ahorran al sacar la parada i. */
function quitar(R, i) { const a = i ? R[i - 1].p : ALMACEN, b = i < R.length - 1 ? R[i + 1].p : ALMACEN; return dist(a, R[i].p) + dist(R[i].p, b) - dist(a, b); }
/** Mejor posición para x: { j, c } con los km que agrega. */
function lugar(R, x) {
  let j = 0, c = 1e9;
  for (let k = 0; k <= R.length; k++) { const a = k ? R[k - 1].p : ALMACEN, b = k < R.length ? R[k].p : ALMACEN, d = dist(a, x.p) + dist(x.p, b) - dist(a, b); if (d < c) { c = d; j = k; } }
  return { j, c };
}
const insertar = (R, x) => { const B = R.slice(); B.splice(lugar(R, x).j, 0, x); return B; };

/** Reparte paradas entre camiones (topes = máximo de paradas de cada uno) con los menos km posibles. */
function armar(paradas, topes) {
  const cupo = topes.reduce((a, b) => a + b, 0); let S = paradas, fuera = [];
  if (S.length > cupo) {
    // Si no entran todas: primero las del día y las arrastradas; luego las que quedan más cerca de ellas.
    const base = S.filter(s => !s.fuera), ref = base.length ? base : [{ p: ALMACEN }], cerca = s => Math.min(...ref.map(b => dist(s.p, b.p)));
    const o = S.map(s => ({ s, r: s.arrastre ? -2 : s.fuera ? cerca(s) : -1 })).sort((a, b) => a.r - b.r).map(x => x.s);
    S = o.slice(0, cupo); fuera = o.slice(cupo);
  }
  const K = topes.length, tot = cupo || 1; let mejor = null;
  for (let t = 0; t < 16; t++) {
    const a0 = t * Math.PI / 8, ang = s => { const a = Math.atan2(s.p[0] - ALMACEN[0], s.p[1] - ALMACEN[1]) - a0; return (a % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI); };
    const o = S.map(s => [ang(s), s]).sort((a, b) => a[0] - b[0]).map(x => x[1]), R = []; let i = 0, ac = 0;
    for (let k = 0; k < K; k++) { ac += topes[k]; const f = k === K - 1 ? o.length : Math.min(i + topes[k], Math.round(o.length * ac / tot)); R.push(o.slice(i, f)); i = f; }
    for (let k = K - 1; k > 0; k--) while (R[k].length > topes[k]) R[k - 1].push(R[k].shift());
    for (let k = 0; k < K; k++) R[k] = ordenar(R[k]);
    let m = true, v = 0;
    while (m && v++ < 60) {
      m = false;
      for (let a = 0; a < K; a++) for (const x of R[a].slice()) for (let b = 0; b < K; b++) {
        if (a === b || !R[a].includes(x)) continue;
        const A = R[a].filter(y => y !== x), g = quitar(R[a], R[a].indexOf(x));
        if (R[b].length < topes[b] && lugar(R[b], x).c < g - 1e-6) { R[b] = ordenar(insertar(R[b], x)); R[a] = ordenar(A); m = true; continue; }
        for (let i = 0; i < R[b].length; i++) {
          const y = R[b][i], B = R[b].filter(z => z !== y);
          if (lugar(A, y).c + lugar(B, x).c < g + quitar(R[b], i) - 1e-6) { R[a] = ordenar(insertar(A, y)); R[b] = ordenar(insertar(B, x)); m = true; break; }
        }
      }
    }
    const c = R.reduce((q, r) => q + km(r), 0); if (!mejor || c < mejor.c - 1e-6) mejor = { c, R };
  }
  return { rutas: mejor ? mejor.R : topes.map(() => []), fuera, km: mejor ? mejor.c : 0 };
}
const desvio = (R, s) => km(R) - km(R.filter(x => x !== s));

const api = { T, N, esProv, leerHoja, fechaHoja, leerSistema, distrito, diasDe, agencia, carroAparte, diaSemana, DIAS, ALMACEN, agrupar, ordenar, insertar, armar, desvio, km, dist };
if (typeof module !== 'undefined') module.exports = api; else G.Rutas = api;
})(this);
