/* Rutas de Despacho: tablero del almacén. Datos en la planilla privada (src/Rutas.gs); aquí no hay clientes. */
'use strict';
const API = window.API_PRUEBA || 'https://script.google.com/macros/s/AKfycbwcphG07qnBIFIuvES3VGcXPW4nyHuDOaitNLOAlwoyinUoyqwvTzSHHAfAakCRWzup/exec';
const R = Rutas, V = new URLSearchParams(location.hash.slice(1)).get('v') || '', $ = i => document.getElementById(i), m = $('m');
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const COL = ['#1f63c4', '#c65f00', '#1f7d4b', '#c23b2f', '#7b3fb5', '#007a8f', '#c2307f', '#6b5a00', '#5b6673', '#1c2430'];
const COPIA = window.PRUEBA ? 'rd-pedidos-prueba' : 'rd-pedidos';
const PRUEBA = !!window.PRUEBA; // almacen-prueba.html: ver ensayo.js
const api = o => PRUEBA ? Ensayo.atender(o, servicio) : servicio(o);
async function servicio(o) {
  const ct = new AbortController(), t = setTimeout(() => ct.abort(), 90000);
  try { const r = await fetch(API, { method: 'POST', body: JSON.stringify({ ...o, v: V }), signal: ct.signal }); if (!r.ok) throw new Error('red'); return await r.json(); }
  catch (e) { return { ok: false, red: true, error: 'No hubo respuesta. Revisa tu internet y vuelve a intentar.' }; }
  finally { clearTimeout(t); }
}
const mk = f => { const [a, b, c] = f.split('-').map(Number); return new Date(a, b - 1, c); };
const larga = f => mk(f).toLocaleDateString('es-PE', { weekday: 'long', day: 'numeric', month: 'long' }), ddmm = f => f.split('-').reverse().join('/');
const mesTxt = k => { const t = mk(k + '-01').toLocaleDateString('es-PE', { month: 'long', year: 'numeric' }); return t[0].toUpperCase() + t.slice(1); };
const horaYa = () => new Date().toLocaleTimeString('en-GB', { timeZone: 'America/Lima' }).slice(0, 5), hoyL = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/Lima' });
const pct = (a, b) => b ? Math.round(a / b * 100) + '%' : '–', soles = n => 'S/ ' + n.toLocaleString('es-PE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const nn = (n, a, b) => n + ' ' + (n === 1 ? a : b);
const aviso = (t, k) => { $('msj').innerHTML = t ? `<div class="aviso ${k || ''}">${esc(t)}</div>` : ''; if (t && k === 'mal') scrollTo({ top: 0, behavior: 'smooth' }); };
const lib = () => window.XLSX ? Promise.resolve() : new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'xlsx.full.min.js'; s.onload = ok; s.onerror = no; document.head.append(s); });
const filasDe = w => XLSX.utils.sheet_to_json(w, { header: 1, raw: false, defval: '' });

let I = null, vista = 'dia', F = '', D = null, prev = [], cams = [], pen = [], paso = 1, tipo = 'avance', guardando = false, sucio = false, espera = 0, carga = 0, mapaL = null, solo = false, fr = { ch: '', vd: '' }, abierto = null, alt = null, mira = -1, turnoG = Promise.resolve();
const geo = new Map(); let zonas = {};

const SEC = [['dia', 'Despacho del día'], ['hist', 'Histórico'], ['ind', 'Indicadores'], ['eq', 'Choferes y camiones'], ['hor', 'Horarios de clientes'], ['guia', 'Paso a paso']];
function nav() {
  $('nav').innerHTML = SEC.map(([k, t]) => `<button data-s="${k}" ${k === vista ? 'aria-current="page"' : ''}>${t}</button>`).join('');
  $('nav').querySelectorAll('button').forEach(b => b.onclick = () => ir(b.dataset.s));
}
async function ir(v) { await terminar(); vista = v; aviso(''); nav(); $('acc').innerHTML = ''; quitarMapa(); ({ dia: verDia, hist: verHist, ind: verInd, eq: verEq, hor: verHor, guia: verGuia })[v](); scrollTo(0, 0); }
function quitarMapa() { if (mapaL) { mapaL.remove(); mapaL = null; } }
const titulo = t => { $('tit').textContent = t; };

// ================= Día =================
const edita = () => I.edita && (!D || D.e !== 'cerrado'), enCam = () => cams.flatMap(c => c.d), todosP = () => [...enCam(), ...pen];
const diaAct = () => ({ cam: cams.filter(c => c.d.length), pen });
const marcados = () => enCam().some(d => d.s !== 'U');

function tomar(dia) { // el día que devuelve el servidor manda
  D = dia; const ant = new Map(cams.map(c => [c.ch, c]));
  if (!dia) return;
  const act = dia.cam.map(c => { const y = ant.get(c.ch) || {}; ant.delete(c.ch); return { va: true, ch: c.ch, cel: c.cel, pl: c.pl, aux: c.aux, d: c.d }; });
  cams = [...act, ...[...ant.values()].map(c => ({ ...c, d: [] }))]; pen = dia.pen;
  indice(dia);
}
function indice(dia) {
  const i = I.dias.find(x => x.f === dia.f), r = resumen(dia); if (i) Object.assign(i, { e: dia.e, act: dia.act, r }); else { I.dias.push({ f: dia.f, e: dia.e, act: dia.act, r }); I.dias.sort((a, b) => a.f < b.f ? -1 : 1); }
}
function resumen(d) { const L = d.cam.flatMap(c => c.d), t = Dia.cuenta(L), mot = {}; L.forEach(x => { if (/[GR]/.test(x.s)) { const k = x.s + '|' + (x.m || 'Sin motivo'); mot[k] = (mot[k] || 0) + 1; } }); const q = t => ({ ent: t.E, rep: t.G + t.P, rec: t.R, rut: t.U + t.M, anu: t.X }); return { doc: L.length, ...q(t), pen: d.pen.length, mot, cam: d.cam.map(c => ({ ch: c.ch, pl: c.pl, doc: c.d.length, ...q(Dia.cuenta(c.d)) })) }; }

async function abrirDia(f, p) {
  await terminar(); F = f; alt = null; mira = -1; const yo = ++carga; quitarMapa(); cabDia(); m.innerHTML = '<p class="sub">Cargando el día…</p>';
  const [a, b] = await Promise.all([api({ a: 'rutaDia', fecha: f }), api({ a: 'rutaPrevios', fecha: f })]); if (yo !== carga || vista !== 'dia') return;
  if (!a.ok || !b.ok) { aviso((a.ok ? b : a).error, 'mal'); m.innerHTML = '<button class="btn" id="re">Reintentar</button>'; $('re').onclick = () => { aviso(''); abrirDia(f, p); }; return; }
  prev = b.dias; fr = { ch: '', vd: '' }; const ult = prev.length ? prev[prev.length - 1] : null;
  cams = ult ? ult.cam.map(c => ({ va: true, ch: c.ch, cel: celDe('CHOFER', c.ch) || c.cel, pl: c.pl, aux: auxTxt(auxDe(c.aux)), d: [] })) : []; pen = Dia.arrastre(prev).filter(d => !d.viejo);
  D = null; if (a.dia) { cams = []; tomar(a.dia); }
  else { try { const g = JSON.parse(sessionStorage.getItem(COPIA) || 'null'); if (g && g.f === f) pen = Dia.juntar(pen, g.pen); } catch (e) { /* sin copia */ } }
  paso = p || (!D ? 1 : D.e === 'borrador' ? 3 : 5); if (!I.edita && paso < 5) paso = D ? 3 : 1;
  tipo = D && D.e === 'cerrado' ? 'final' : 'avance'; pinta();
}
function cabDia() {
  titulo(F ? larga(F)[0].toUpperCase() + larga(F).slice(1) : 'Despacho del día');
  const E = { borrador: ['En preparación', 'sP'], publicado: ['Publicado', 'sU'], cerrado: ['Cerrado', 'sE'] }[D && D.e] || ['Sin armar', 'sX'];
  $('acc').innerHTML = `<span id="gu" class="chico" aria-live="polite">${D ? 'Guardado ' + esc(D.act.slice(11)) : ''}</span><span class="st ${E[1]}">${E[0]}</span><input type="date" id="fe" aria-label="Día de despacho" style="width:auto" value="${F}">`;
  $('fe').onchange = e => { if (e.target.value) { aviso(''); abrirDia(e.target.value); } };
}
function verDia() {
  if (F) return abrirDia(F);
  // Lo más útil al entrar: el despacho de hoy si existe; si no, el que sigue abierto o el próximo día.
  const h = I.hoy, k = x => I.dias.find(q => q.f === x), d = new Date(h + 'T12:00:00Z'); do d.setUTCDate(d.getUTCDate() + 1); while (d.getUTCDay() === 0);
  const sig = d.toISOString().slice(0, 10), abiertos = I.dias.filter(x => x.e === 'publicado' && x.f <= h).pop();
  abrirDia(k(h) && k(h).e !== 'cerrado' ? h : abiertos ? abiertos.f : k(sig) || mk(h).getDay() === 0 || k(h) || +horaYa().slice(0, 2) >= 14 ? sig : h);
}
function pinta() {
  quitarMapa(); cabDia(); const n = todosP().length, r = enCam().length;
  const P = [['Pedidos', nn(n, 'documento', 'documentos'), n > 0, true], ['Camiones', nn(cams.filter(c => c.va).length, 'camión', 'camiones'), r > 0, n > 0], ['Rutas', r ? nn(r, 'documento en ruta', 'documentos en ruta') : 'Sin armar', r > 0 && !!D, r > 0], ['Enviar', D && D.e !== 'borrador' ? 'Publicado' : 'Programación del día', !!D && D.e !== 'borrador', !!D && r > 0], ['Avance y cierre', D && D.e === 'cerrado' ? 'Cerrado' : D && r ? pct(enCam().filter(d => d.s === 'E').length, r) + ' entregado' : 'Estados', !!D && D.e === 'cerrado', !!D && r > 0]];
  m.innerHTML = `<ol class="pasos">${P.map((p, i) => `<li style="flex:1;display:flex"><button data-p="${i + 1}" class="${p[2] ? 'ok' : ''}" ${paso === i + 1 ? 'aria-current="step"' : ''} ${p[3] ? '' : 'disabled'}><i>${i + 1}</i><span><b>${p[0]}</b><span>${p[1]}</span></span></button></li>`).join('')}</ol><div id="z" style="display:flex;flex-direction:column;gap:14px;min-width:0"></div>`;
  m.querySelectorAll('[data-p]').forEach(b => b.onclick = () => irPaso(+b.dataset.p));
  [0, paso1, paso2, paso3, paso4, paso5][paso]();
}
async function irPaso(p) { aviso(''); await terminar(); paso = p; abierto = null; mira = -1; pinta(); scrollTo(0, 0); }

// ---- Guardado ----
function cambio() { // guarda solo, un momento después del último cambio
  sucio = true; const g = $('gu'); if (g) g.textContent = 'Guardando…'; clearTimeout(espera); espera = setTimeout(() => guardar(), 900);
}
async function terminar() { if (sucio) await guardar(); else await turnoG; }
function guardar(estado) { clearTimeout(espera); return turnoG = turnoG.then(() => guardar1(estado)); }
async function guardar1(estado) {
  if (!I.edita || !sucio && !estado) return true; sucio = false; const f = F, foto = JSON.stringify(diaAct());
  const r = await api({ a: 'rutaGuardar', fecha: f, base: D ? D.ver : 0, estado, dia: JSON.parse(foto) }); if (f !== F) return r.ok;
  if (r.ok) { // Los objetos en pantalla se conservan (los botones apuntan a ellos): solo reciben su número.
    const a = diaAct(); if (JSON.stringify(a) === foto) { const n = Dia.todos(r.dia); Dia.todos(a).forEach((d, i) => { d.u = n[i].u; }); } D = { f, e: r.dia.e, ver: r.dia.ver, act: r.dia.act }; indice(r.dia); sessionStorage.removeItem(COPIA); if ($('gu')) $('gu').textContent = 'Guardado ' + r.dia.act.slice(11); return true; }
  if (r.conflicto) { tomar(r.dia); pinta(); aviso(r.error, 'mal'); return false; }
  sucio = true; if ($('gu')) $('gu').textContent = 'Sin guardar'; aviso(r.error + ' Los cambios siguen en pantalla.', 'mal'); return false;
}
addEventListener('beforeunload', e => { if (sucio) e.preventDefault(); });

// ---- Paso 1: pedidos ----
const dist = d => R.distrito(d.r), prov = d => R.esProv(d.r);
function toca(d) { if (prov(d)) return '<span class="et i">Provincia: agencia</span>'; const q = R.diasDe(dist(d), d.v); return !q.length ? '' : q.includes(R.diaSemana(F)) ? '<span class="et" style="background:var(--okb);color:var(--ok)">En su día</span>' : `<span class="et a">Le toca ${q.map(i => R.DIAS[i]).join(' o ')}</span>`; }
function paso1() {
  const L = todosP(), ed = edita(), imp = L.reduce((a, d) => a + (d.i || 0), 0), sueltos = Dia.arrastre(prev).filter(d => !L.some(x => Dia.clave(x) === Dia.clave(d))), falta = sueltos.filter(d => !d.viejo), viejos = sueltos.filter(d => d.viejo), sf = L.filter(d => d.sf).length;
  $('z').innerHTML = `${ed ? `<section class="caja"><h2>Sube los pedidos del sistema</h2><p class="sub">Los reportes de despacho tal como salen del sistema, todos juntos. Los que quedaron pendientes de los días anteriores ya están en la lista.</p>
  <div class="suelta" id="su"><p style="margin-bottom:10px">Arrastra aquí los Excel o elígelos de tu carpeta</p><label class="btn pri">Elegir archivos<input type="file" id="fi" multiple accept=".xlsx,.xls,.xlsm" hidden></label></div><div id="lee" aria-live="polite"></div>
  <details style="margin-top:12px"><summary>Agregar un pedido a mano</summary><form class="campos" id="man"><label class="c">Cliente<input type="text" name="c" required maxlength="120"></label><label class="c">Dirección<input type="text" name="r" required maxlength="200"></label><label class="c">Distrito<input type="text" name="z" required maxlength="40"></label><label class="c">Vendedor<input type="text" name="v" list="vs" maxlength="80"></label><label class="c">N.º de documento<input type="text" name="n" required maxlength="24"></label><button class="btn">Agregar</button></form><datalist id="vs">${[...new Set(L.concat(prev.flatMap(Dia.todos)).map(d => d.v))].filter(Boolean).sort().map(v => `<option value="${esc(v)}">`).join('')}</datalist></details></section>` : ''}
  ${falta.length && ed ? `<div class="aviso">${nn(falta.length, 'pedido quedó pendiente', 'pedidos quedaron pendientes')} el último día y no ${falta.length === 1 ? 'está' : 'están'} en este despacho. <button class="btn mini" id="af">Agregar</button></div>` : ''}
  ${sf ? `<div class="aviso">${nn(sf, 'pedido salió', 'pedidos salieron')} el último día y nadie marcó cómo ${sf === 1 ? 'terminó' : 'terminaron'}. Quita ${sf === 1 ? 'el que ya se entregó' : 'los que ya se entregaron'}.</div>` : ''}
  <section class="caja"><div class="titc"><div><h2>Pedidos por despachar</h2><p class="chico">${nn(L.length, 'documento', 'documentos')}${imp ? ' · ' + soles(imp) + ' en los pedidos con importe' : ''}</p></div>${ed && L.length ? '<button class="btn pri" id="sg">Siguiente: camiones</button>' : ''}</div>
  ${L.length ? `<div class="tw"><table><thead><tr><th>Cliente y dirección</th><th>Vendedor</th><th>Documento</th><th>Origen</th><th>Día</th>${ed ? '<th></th>' : ''}</tr></thead><tbody>${L.map((d, i) => `<tr><td><b>${esc(d.c)}</b><div class="dir">${esc(Dia.corta(d.r))}</div></td><td>${esc(d.v)}</td><td>${esc(d.n)}${d.i ? `<div class="chico">${soles(d.i)}${d.k ? ', contado' : ''}</div>` : ''}</td><td>${d.sf ? '<span class="et r">Salió el ' + esc(ddmm(d.de).slice(0, 5)) + ', sin estado final</span>' : d.s === 'M' ? '<span class="et i">Embalado</span>' : d.de ? '<span class="et a">Quedó del ' + esc(ddmm(d.de).slice(0, 5)) + '</span>' : d.a ? '<span class="et a">Reprogramado</span>' : 'Nuevo'}</td><td>${toca(d)}</td>${ed ? `<td><button class="btn mini" data-q="${i}" aria-label="Quitar ${esc(d.c)}">Quitar</button></td>` : ''}</tr>`).join('')}</tbody></table></div>` : '<p class="sub">Todavía no hay pedidos. Sube los reportes del sistema para empezar.</p>'}</section>
  ${ed && viejos.length ? `<details class="caja"><summary>${nn(viejos.length, 'pedido anterior', 'pedidos anteriores')} sin resultado final</summary><p class="sub">Quedaron reprogramados o pendientes y no figuran en el último día. Agrega solo los que todavía faltan entregar.</p><div class="tw"><table><tbody>${viejos.map((d, i) => `<tr><td><b>${esc(d.c)}</b><div class="dir">${esc(Dia.corta(d.r))}</div></td><td>${esc(d.n)}</td><td>${esc(ddmm(d.de).slice(0, 5))}</td><td><button class="btn mini" data-j="${i}">Agregar</button></td></tr>`).join('')}</tbody></table></div></details>` : ''}`;
  if (!ed) return;
  $('fi').onchange = e => leer(e.target.files); const s = $('su');
  s.ondragover = e => { e.preventDefault(); s.classList.add('on'); }; s.ondragleave = () => s.classList.remove('on'); s.ondrop = e => { e.preventDefault(); s.classList.remove('on'); leer(e.dataTransfer.files); };
  if ($('af')) $('af').onclick = () => sumar(falta);
  if ($('sg')) $('sg').onclick = () => irPaso(2);
  $('man').onsubmit = e => { e.preventDefault(); const q = Object.fromEntries(new FormData(e.target)); sumar([{ c: q.c.trim().toUpperCase(), r: `${q.r.trim()} - ${q.z.trim()},${/^(callao|ventanilla|bellavista|la perla|la punta|mi per[uú]|carmen de la legua.*)$/i.test(q.z.trim()) ? 'PROV. CONST. DEL CALLAO,CALLAO' : 'LIMA,LIMA'}`.toUpperCase(), v: q.v.trim().toUpperCase(), n: q.n.trim(), p: '', s: 'P', w: 1 }]); };
  $('z').querySelectorAll('[data-j]').forEach(b => b.onclick = () => sumar([viejos[b.dataset.j]]));
  $('z').querySelectorAll('[data-q]').forEach(b => b.onclick = () => { const d = L[b.dataset.q]; cams.forEach(c => { c.d = c.d.filter(x => x !== d); }); pen = pen.filter(x => x !== d); tocado(); });
}
function tocado() { if (D) cambio(); else try { sessionStorage.setItem(COPIA, JSON.stringify({ f: F, pen: pen.filter(d => !d.de) })); } catch (e) { /* sin copia */ } pinta(); }
function sumar(N) { const L = todosP(), k = new Set(L.map(Dia.clave)), n = N.filter(d => !d.n || !k.has(Dia.clave(d))); Dia.juntar(L, N).forEach((x, i) => { if (i < L.length) { if (x.i) L[i].i = x.i; if (x.k) L[i].k = 1; } }); pen = pen.concat(n); tocado(); return n.length; }
async function leer(fs) {
  const l = $('lee'), txt = []; l.innerHTML = '<p class="sub">Leyendo…</p>'; const ya = new Set(prev.flatMap(Dia.todos).filter(d => d.s === 'E' && d.n).map(Dia.clave)); let nue = [];
  try { await lib(); } catch (e) { l.innerHTML = '<div class="aviso mal">No se pudo cargar el lector de Excel. Recarga la página.</div>'; return; }
  for (const f of fs) {
    try {
      const w = XLSX.read(await f.arrayBuffer()), s = R.leerSistema(filasDe(w.Sheets[w.SheetNames[0]]));
      if (!s) { txt.push(['mal', w.SheetNames.some(R.fechaHoja) ? `${f.name} es el Excel de rutas del almacén. Para archivar esos días, impórtalo en Histórico.` : `${f.name} no es un reporte de despacho del sistema.`]); continue; }
      const L = s.map(Dia.docSistema), n = L.filter(d => !ya.has(Dia.clave(d))); nue = nue.concat(n); txt.push(['bien', `${f.name}: ${nn(L.length, 'documento', 'documentos')}${n.length < L.length ? `, ${L.length - n.length} ya entregados que no se agregan` : ''}`]);
    } catch (e) { txt.push(['mal', `No pude leer ${f.name}. Ciérralo en Excel y vuelve a subirlo.`]); }
  }
  const n = sumar(nue), rep = nue.length - n; if (rep) txt.push(['', `${rep} ya estaban en la lista y no se repiten.`]);
  $('lee').innerHTML = txt.map(([k, t]) => `<div class="aviso ${k}" style="margin-top:8px">${esc(t)}</div>`).join('');
}

// ---- Paso 2: camiones ----
function paso2() {
  const ed = edita(), bl = marcados(), dup = (L, t) => [...new Set(L.filter((x, i) => x && L.indexOf(x) !== i))].map(x => `${t} ${x} está en más de un camión.`);
  // Lista desplegable: los activos, más el valor actual aunque ya no esté en la base.
  const lista = (t, v, k, et) => { const N = equipo(t); return `<select data-f="${k}" aria-label="${et}" ${ed ? '' : 'disabled'}><option value="">${et === 'Auxiliar' ? 'Sin auxiliar' : 'Elegir'}</option>${v && !N.includes(v) ? `<option selected>${esc(v)}</option>` : ''}${N.map(n => `<option ${n === v ? 'selected' : ''}>${esc(n)}</option>`).join('')}${ed ? '<option value="+">Agregar a la lista…</option>' : ''}</select>`; };
  const tel = c => `<span class="tel">${c ? esc(c.replace(/(\d{3})(?=\d)/g, '$1 ')) : 'Sin celular'}</span>`;
  $('z').innerHTML = `<section class="caja"><h2>¿Qué camiones salen?</h2><p class="sub">Elige chofer, camión y auxiliares. El celular aparece solo. Las listas se cambian en "Choferes y camiones".</p>
  ${cams.map((c, i) => { const A = auxDe(c.aux), n = ed ? Math.min(4, Math.max(3, A.length + 1)) : A.length; return `<div class="cam" data-i="${i}"><b class="nc">${i + 1}</b><label class="c">Chofer${lista('CHOFER', c.ch, 'ch', 'Chofer')}${c.ch ? tel(c.cel) : ''}</label><label class="c">Camión${lista('CAMION', c.pl, 'pl', 'Camión')}</label>${Array.from({ length: n }, (_, q) => `<label class="c">Auxiliar ${q + 1}${lista('AUXILIAR', (A[q] || {}).n || '', 'a' + q, 'Auxiliar')}${A[q] ? tel(A[q].c) : ''}</label>`).join('')}<div class="npar"><span>Paradas</span><b data-np="${i}" ${c.d.length ? '' : 'style="font-size:13px;color:var(--mut)"'}>${c.d.length ? '…' : 'Sin rutas'}</b></div>${ed ? `<button class="btn mini" data-qc="${i}" aria-label="El camión ${i + 1} no sale" title="Saca este camión del día; sus pedidos pasan a pendientes">No sale</button>` : ''}</div>`; }).join('')}
  ${[...dup(cams.map(c => c.ch), 'Chofer'), ...dup(cams.map(c => c.pl), 'Camión'), ...dup(cams.flatMap(c => auxDe(c.aux).map(a => a.n)), 'Auxiliar')].map(t => `<div class="aviso" style="margin-top:8px">${esc(t)}</div>`).join('')}
  ${bl ? '<div class="aviso" style="margin-top:12px">Ya hay entregas marcadas: las rutas no se pueden volver a proponer. Mueve los pedidos a mano en Rutas.</div>' : enCam().length ? '<div class="aviso" style="margin-top:12px">Este día ya tiene rutas. Cambiar chofer, camión o auxiliar no las modifica. Si las propones otra vez, se reemplazan.</div>' : ''}
  ${ed ? `<div class="botones"><button class="btn" id="mas">Agregar camión</button><button class="btn pri" id="pr" ${bl ? 'disabled' : ''}>${enCam().length ? 'Volver a proponer rutas' : 'Proponer rutas'}</button>${enCam().length ? '<button class="btn" id="sg">Ir a Rutas</button>' : ''}</div><div id="ep" aria-live="polite"></div>` : ''}</section>`;
  // Mismo cálculo que en Rutas, por eso espera las ubicaciones.
  if (enCam().length) ubicar(enCam()).then(ok => { if (paso === 2 && vista === 'dia') $('z').querySelectorAll('[data-np]').forEach(b => { const c = cams[b.dataset.np]; if (c && c.d.length) b.textContent = ok ? paradas(c.d).length : '–'; }); });
  const y0 = () => { const y = scrollY; pinta(); scrollTo(0, y); };
  $('z').querySelectorAll('[data-f]').forEach(x => x.onchange = async () => {
    const c = cams[x.closest('.cam').dataset.i], k = x.dataset.f, t = k === 'ch' ? 'CHOFER' : k === 'pl' ? 'CAMION' : 'AUXILIAR'; let v = x.value;
    if (v === '+') { v = await nuevoEq(t); if (!v) return y0(); }
    if (k === 'ch') { c.ch = v; c.cel = celDe('CHOFER', v); } else if (k === 'pl') c.pl = v;
    else { const A = auxDe(c.aux), q = +k.slice(1); if (v) A[q] = { n: v, c: celDe('AUXILIAR', v) }; else A.splice(q, 1); c.aux = auxTxt(A.filter(Boolean)); }
    if (D && c.d.length) cambio(); y0();
  });
  $('z').querySelectorAll('[data-qc]').forEach(b => b.onclick = () => {
    const i = +b.dataset.qc, c = cams[i]; if (c.d.some(d => d.s !== 'U')) return aviso('Ese camión ya tiene entregas marcadas.', 'mal');
    if (c.d.length && !confirm(`¿El camión de ${c.ch || 'este chofer'} no sale? Sus pedidos pasan a pendientes.`)) return;
    c.d.forEach(d => { d.s = 'P'; }); pen = pen.concat(c.d); const h = c.d.length; cams.splice(i, 1); if (h) { aviso('Los pedidos de ese camión pasaron a pendientes.'); cambio(); } y0();
  });
  if ($('mas')) $('mas').onclick = () => { cams.push({ va: true, ch: '', cel: '', pl: '', aux: '', d: [] }); pinta(); const q = $('z').querySelectorAll('[data-f=ch]'); q[q.length - 1].focus(); };
  if ($('pr')) $('pr').onclick = proponer; if ($('sg')) $('sg').onclick = () => irPaso(3);
}
// ---- Base de choferes, camiones y auxiliares ----
const equipo = t => I.equipo.filter(x => x.t === t && x.a).map(x => x.n).sort((a, b) => a.localeCompare(b, 'es'));
const celDe = (t, n) => (I.equipo.find(x => x.t === t && x.n === n) || {}).c || '';
/** "ALBERT - 935143101 / SANTIAGO" <-> [{ n, c }] */
const auxDe = t => String(t || '').split('/').map(x => ({ n: x.replace(/[\d\-–:]+/g, ' ').replace(/\s+/g, ' ').trim().toUpperCase(), c: ((x.match(/\d/g) || []).join('').match(/9\d{8}/) || [''])[0] })).filter(x => x.n).map(x => ({ n: x.n, c: x.c || celDe('AUXILIAR', x.n) }));
const auxTxt = A => A.map(a => a.n + (a.c ? ' - ' + a.c : '')).join(' / ');
async function nuevoEq(t) {
  const n = (prompt({ CHOFER: 'Nombre del chofer:', CAMION: 'Placa del camión, por ejemplo CBP 712:', AUXILIAR: 'Nombre del auxiliar:' }[t]) || '').replace(/\//g, ' ').trim().toUpperCase(); if (!n) return '';
  const c = t === 'CAMION' ? '' : (prompt('Celular de ' + n + ' (9 dígitos; puede quedar vacío):') || '').replace(/\D/g, '');
  if (c && !/^9\d{8}$/.test(c)) { aviso('El celular debe tener 9 dígitos y empezar con 9. No se agregó.', 'mal'); return ''; }
  const r = await api({ a: 'equipoGuardar', uno: { t, n, c, a: true } }); if (!r.ok) { aviso(r.error, 'mal'); return ''; } I.equipo = r.equipo;
  return t === 'CAMION' ? n.replace(/^([A-Z0-9]{3})[ -]?(\d{3})$/, '$1 $2') : n;
}
/** Busca las coordenadas que falten. */
async function ubicar(L) {
  const f = [...new Map(L.filter(d => !geo.has(Dia.claveR(d))).map(d => [Dia.claveR(d), d])).values()]; if (!f.length && Object.keys(zonas).length) return true;
  const r = await api({ a: 'ubicar', items: f.map(d => ({ cliente: d.c, dir: d.r })) }); if (!r.ok) { aviso(r.error, 'mal'); return false; }
  zonas = r.zonas; f.forEach((d, i) => geo.set(Dia.claveR(d), r.items[i])); return true;
}
/** Documentos -> paradas, en el orden en que vienen. Cada documento lleva su original en _. */
function paradas(L) {
  const Q = L.map((d, i) => ({ cliente: d.c, dir: d.r, vend: d.v, docs: d.n + ' ' + i, arrastre: d.a, _: d }));
  return Dia.conHorario(R.agrupar(Q, L.map(d => geo.get(Dia.claveR(d)) || {}), zonas, F), I.hor, F);
}
const suelta = S => S.flatMap(s => s.docs.map(q => q._));
async function proponer() {
  const K = cams.filter(c => c.va), n = K.map(c => c.ch), e = $('ep'), mal = t => { e.innerHTML = `<div class="aviso mal" style="margin-top:12px">${t}</div>`; };
  if (!K.length) return mal('Marca al menos un camión.'); if (n.some(x => !x) || new Set(n).size !== n.length) return mal('Cada camión marcado necesita un chofer distinto.');
  $('pr').disabled = true; e.innerHTML = '<p class="sub" style="margin-top:12px">Buscando las ubicaciones y armando las rutas…</p>';
  if (!await ubicar(todosP())) { $('pr').disabled = false; e.innerHTML = ''; return; } await new Promise(r => setTimeout(r, 30));
  const L = todosP().filter(d => d.s !== 'M' && d.s !== 'X' && d.s !== 'E'), re = todosP().filter(d => !L.includes(d)), S = paradas(L); if (!S.length) { $('pr').disabled = false; return mal('No hay pedidos para repartir.'); }
  const tp = topesDe(S, K), y = await Dia.alternativas(S, tp), x = { rutas: y.ops[0], fuera: y.fuera }; cams.forEach(c => { c.d = []; }); K.forEach((c, i) => { c.d = suelta(x.rutas[i]); c.d.forEach(d => { d.s = 'U'; }); }); pen = [...suelta(x.fuera), ...re]; pen.forEach(d => { if (d.s === 'U') d.s = 'P'; });
  alt = { ch: n.join(), docs: new Set(enCam()), ops: y.ops.map(o => o.map(suelta)) }; mira = -1;
  sucio = true; if (await guardar()) { paso = 3; aviso(''); pinta(); scrollTo(0, 0); } else pinta();
}

// ---- Otras formas de repartir ----
const topesDe = (S, K) => K.map(() => Math.ceil(S.length / K.length) + 3);
const conCarga = () => cams.filter(c => c.d.length);
/** Las opciones guardadas valen solo si siguen siendo los mismos pedidos y choferes. */
const altVale = () => { const L = enCam(); return !!alt && alt.ch === conCarga().map(c => c.ch).join() && alt.docs.size === L.length && L.every(d => alt.docs.has(d)); };
const nomZ = t => t.toLowerCase().replace(/(^|\s)\S/g, x => x.toUpperCase()).replace(/ (De|Del|La|Las|Los|El) /g, x => x.toLowerCase());
let turnoA = 0;
async function buscarAlt() {
  const yo = ++turnoA, f = F, K = conCarga(), S = paradas(enCam()), docs = new Set(enCam()), ch = K.map(c => c.ch).join(), sigue = () => yo === turnoA && f === F && vista === 'dia' && paso === 3;
  const y = await Dia.alternativas(S, topesDe(S, K), 3, sigue); if (!y || !sigue()) return;
  // Opción 1 con cada zona en el camión que ya la lleva; las demás, parecidas a la 1.
  const m = new Map(S.flatMap(s => s.docs.map(d => [d._, s]))), hoy = K.map(c => [...new Set(c.d.map(d => m.get(d)))]), o1 = Dia.alinear(y.ops[0], hoy);
  alt = { ch, docs, ops: [o1, ...y.ops.slice(1).map(o => Dia.alinear(o, o1))].map(o => o.map(suelta)) }; if (altVale()) pintaAlt();
}
const color = c => COL[cams.filter(x => x.va || x.d.length).indexOf(c) % COL.length];
const mismas = (o, K) => o.every((L, k) => L.length === K[k].d.length && L.every(d => K[k].d.includes(d)));
function pintaAlt() {
  const z = $('alt'); if (!z) return; const K = conCarga();
  if (!altVale()) { z.innerHTML = '<h2>Otras formas de repartir</h2><p class="sub" style="margin:0">Buscando opciones…</p>'; return; }
  const O = alt.ops.map(o => { const r = o.map(paradas), x = r.map(Dia.simular); return { r, x, km: Math.round(r.reduce((a, q) => a + R.km(q), 0)), fin: Math.max(...x.map(q => q.fin)), tarde: x.reduce((a, q) => a + q.eta.filter(e => e.tarde).length, 0), sep: Dia.separadas(r) }; }), usa = alt.ops.findIndex(o => mismas(o, K));
  if (O.length < 2) { z.innerHTML = '<h2>Otras formas de repartir</h2><p class="sub" style="margin:0">Con estos pedidos y camiones no hay otra opción que valga la pena.</p>'; return; }
  const dif = (a, b, u) => a === b ? 'igual' : (a > b ? '+' : '−') + Math.abs(a - b) + u;
  // Qué cambia frente a la opción 1: distritos que pasan a otro camión.
  const pasa = o => { const de = new Map(), c = new Map(); alt.ops[0].forEach((L, k) => L.forEach(d => de.set(d, k))); o.r.forEach((r, k) => r.forEach(s => { if (de.get(s.docs[0]._) !== k) { const q = c.get(k) || new Map(); q.set(s.distrito, (q.get(s.distrito) || 0) + 1); c.set(k, q); } })); return [...c].map(([k, q]) => `<li>Pasan a <b>${esc(K[k].ch || 'Sin nombre')}</b>: ${[...q].map(([t, n]) => esc(nomZ(t)) + (n > 1 ? ' (' + n + ')' : '')).join(', ')}</li>`).join(''); };
  z.innerHTML = `<h2>Otras formas de repartir</h2><p class="sub">Los mismos pedidos y criterios, agrupados de otra manera. Toca una para verla en el mapa.</p>${usa < 0 && mira < 0 ? '<div class="aviso" style="margin-bottom:10px">Las rutas de abajo tienen cambios hechos a mano. Si usas una opción, los reemplaza.</div>' : ''}
  <div class="ops">${O.map((o, i) => { const v = mira < 0 ? i === usa : i === mira, h = Math.round((o.fin - O[0].fin) * 60); return `<article class="op ${v ? 'on' : ''}"><button class="ver" data-v="${i}" aria-pressed="${v}"><span class="opt"><b>Opción ${i + 1}</b>${i ? '' : '<span class="et i">Recomendada</span>'}${i === usa ? '<span class="et">En uso</span>' : ''}</span>
  <span class="opk"><span><b>${o.km}</b> km</span><span>Vuelve <b>${Dia.hhmm(o.fin)}</b></span></span>${i ? `<span class="chico">Frente a la 1: ${o.km === O[0].km ? 'mismos km' : dif(o.km, O[0].km, ' km')}, ${h ? Math.abs(h) + ' min más ' + (h > 0 ? 'tarde' : 'temprano') : 'misma hora'}</span>` : '<span class="chico">Mejor equilibrio entre km, hora de regreso y zonas juntas</span>'}</button>
  <ul>${o.r.map((r, k) => `<li><i class="pt" style="background:${color(K[k])}"></i>${esc(K[k].ch || 'Sin nombre')}: ${nn(r.length, 'parada', 'paradas')}, ${nn(alt.ops[i][k].length, 'pedido', 'pedidos')}, ${Dia.hhmm(o.x[k].fin)}</li>`).join('')}</ul>${i ? `<ul class="chico">${pasa(o)}</ul>` : ''}
  ${o.sep.map(q => `<span class="et a">Separa ${q.map(nomZ).join(' de ')}</span>`).join('')}${o.tarde ? `<span class="et r">${nn(o.tarde, 'parada', 'paradas')} fuera de horario</span>` : ''}
  ${i === usa ? '' : `<button class="btn mini ${i === mira ? 'pri' : ''}" data-us="${i}">Usar la opción ${i + 1}</button>`}</article>`; }).join('')}</div>`;
  const on = z.querySelector('.op.on'), fila = z.querySelector('.ops'); if (on) fila.scrollLeft = on.offsetLeft - fila.offsetLeft; // en celular, la elegida queda a la vista
  z.querySelectorAll('[data-v]').forEach(b => b.onclick = () => { const i = +b.dataset.v; mira = i === usa ? -1 : i; refiltra(); });
  z.querySelectorAll('[data-us]').forEach(b => b.onclick = () => { alt.ops[b.dataset.us].forEach((L, k) => { K[k].d = L.slice(); }); mira = -1; cambio(); const y = scrollY; pinta(); setTimeout(() => scrollTo(0, y), 60); });
}

// ---- Paso 3: rutas ----
async function paso3() {
  $('z').innerHTML = '<p class="sub">Preparando el mapa…</p>'; const yo = carga; if (!await ubicar(todosP())) { $('z').innerHTML = ''; return; } if (yo !== carga || paso !== 3 || vista !== 'dia') return;
  const alts = edita() && !marcados() && conCarga().length > 1; if (!alts || mira >= 0 && !altVale()) mira = -1; const vp = mira >= 0; // vista previa de una opción: no se edita
  const ed = edita() && !vp, CC = conCarga(), K = cams.filter(c => c.va || c.d.length).map(c => vp ? { ...c, d: alt.ops[mira][CC.indexOf(c)] || [] } : c), A = K.map(c => paradas(c.d)), X = A.map(Dia.simular), Pn = paradas(pen), E = A.flat();
  const ap = E.filter(s => s.tipo === 'zona' || s.tipo === 'nada').length, tarde = X.reduce((a, x) => a + x.eta.filter(q => q.tarde).length, 0), dn = E.filter(s => s.diaNo).length;
  const eti = (s, q) => [s.docs.length > 1 && `<span class="et i">${s.docs.length} pedidos</span>`, s.arrastre && '<span class="et">Reprogramado</span>', s.fuera && `<span class="et a">Fuera de día${s.toca.length ? ': le toca ' + s.toca.map(i => R.DIAS[i]).join(' o ') : ''}</span>`, s.tipo === 'zona' && '<span class="et a">Ubicación aproximada</span>', s.tipo === 'nada' && '<span class="et r">Distrito no reconocido</span>', s.diaNo && '<span class="et r">No recibe este día</span>', (s.desde != null || s.hasta != null) && `<span class="et ${q && q.tarde ? 'r' : 'i'}">Recibe ${s.desde != null ? 'desde ' + Dia.hhmm(s.desde) : ''}${s.hasta != null ? ' hasta ' + Dia.hhmm(s.hasta) : ''}</span>`].filter(Boolean).join('');
  if (fr.ch && !K.some(c => c.ch === fr.ch)) fr.ch = ''; const VD = [...new Set([...enCam(), ...pen].map(d => d.v))].filter(Boolean).sort(); if (fr.vd && !VD.includes(fr.vd)) fr.vd = '';
  const veC = k => !fr.ch || K[k].ch === fr.ch, veS = s => !fr.vd || s.docs.some(d => d.vend === fr.vd), ver = A.map((r, k) => veC(k) ? r.filter(veS) : []), nv = ver.flat().length, KV = K.filter((c, k) => c.d.length && veC(k)), EV = A.filter((r, k) => veC(k)).flat();
  const par = (s, i, k, q, n) => !veS(s) ? '' : `<div class="par">${k < 0 ? '<span></span>' : `<span class="n" style="background:${COL[k % COL.length]}">${i + 1}</span>`}<div>${[...new Set(s.docs.map(d => d.cliente))].map(c => `<b>${esc(c)}</b>`).join('<br>')}<div class="dir">${esc(s.tipo === 'provincia' ? 'Agencia de transporte. Destino: ' + [...new Set(s.docs.map(d => d.dir))].join(' · ') : Dia.corta(s.docs[0].dir))}</div><div class="chico">${q ? 'Llega ' + Dia.hhmm(q.llega) + ' aprox. · ' : ''}Doc. ${s.docs.map(d => esc(d._.n || 's/n')).join(', ')}<br>Vendedor: ${esc([...new Set(s.docs.map(d => d.vend))].filter(Boolean).join(', ') || 'sin dato')}</div>${eti(s, q)}${s.nota ? `<div class="chico">${esc(s.nota)}</div>` : ''}
  ${ed ? `<div class="ctl"><select data-k="${k}" data-i="${i}" aria-label="Camión de ${esc(s.docs[0].cliente)}"><option value="-1" ${k < 0 ? 'selected' : ''}>Dejar pendiente</option>${K.map((c, j) => `<option value="${j}" ${j === k ? 'selected' : ''}>${esc(c.ch || 'Sin nombre')}</option>`).join('')}</select>${k < 0 || fr.vd ? '' : `<button class="btn mini ic" data-m="${k},${i},-1" ${i ? '' : 'disabled'} aria-label="Subir">↑</button><button class="btn mini ic" data-m="${k},${i},1" ${i < n - 1 ? '' : 'disabled'} aria-label="Bajar">↓</button>`}</div>` : ''}</div></div>`;
  $('z').innerHTML = `<div class="kpis">${[[KV.reduce((a, c) => a + c.d.length, 0), 'documentos en ruta'], [EV.length, EV.length === 1 ? 'parada' : 'paradas'], [KV.length, KV.length === 1 ? 'camión' : 'camiones'], [Math.round(A.reduce((a, r, k) => a + (veC(k) ? R.km(r) : 0), 0)), 'km estimados'], [Dia.hhmm(Math.max(...X.map((x, k) => veC(k) ? x.fin : 0), 0)), KV.length === 1 ? 'regreso estimado' : 'regreso del último'], [pct(EV.filter(s => s.tipo !== 'provincia' && s.enDia).length, EV.filter(s => s.tipo !== 'provincia').length), 'en su día de despacho']].map(([a, b]) => `<div class="kpi"><b>${a}</b><span>${b}</span></div>`).join('')}</div>
  ${tarde ? `<div class="aviso mal">${nn(tarde, 'parada llegaría', 'paradas llegarían')} fuera de su horario de recepción. ${tarde === 1 ? 'Está marcada' : 'Están marcadas'} en rojo: súbela en el orden o pásala a otro camión.</div>` : ''}${dn ? `<div class="aviso mal">${nn(dn, 'cliente no recibe', 'clientes no reciben')} este día de la semana.</div>` : ''}${ap ? `<div class="aviso">${ap} de ${E.length} paradas usan una ubicación aproximada. Revisa su orden y que el chofer se guíe por la dirección.</div>` : ''}
  <section class="caja"><div class="campos"><label class="c">Camión y chofer<select id="fch"><option value="">Todos los camiones</option>${K.filter(c => c.ch).map(c => `<option value="${esc(c.ch)}" ${c.ch === fr.ch ? 'selected' : ''}>${esc(c.ch)} · ${esc(c.pl || 'sin placa')}</option>`).join('')}</select></label><label class="c">Vendedor<select id="fvd"><option value="">Todos los vendedores</option>${VD.map(v => `<option ${v === fr.vd ? 'selected' : ''}>${esc(v)}</option>`).join('')}</select></label>${fr.ch || fr.vd ? `<div><p class="chico" style="margin-bottom:4px">Se ven ${nv} de ${E.length} paradas</p><button class="btn" id="fno">Quitar filtros</button></div>` : ''}</div></section>
  ${alts ? '<section class="caja" id="alt" aria-live="polite"></section>' : ''}${vp ? `<div class="aviso inf">Estás viendo la opción ${mira + 1}. Todavía no reemplaza a la que está en uso. <button class="btn mini" id="vno">Volver a la que está en uso</button></div>` : ''}<div id="mapa"></div><div class="rutas">${K.map((c, k) => !veC(k) || fr.vd && !ver[k].length ? '' : `<section class="caja"><div class="titc" style="margin:0"><h3><i class="pt" style="background:${COL[k % COL.length]}"></i>${esc(c.ch || 'Sin nombre')} · ${esc(c.pl || 'sin placa')}</h3>${ed && A[k].length > 2 ? `<button class="btn mini" data-o="${k}">Mejor orden</button>` : ''}</div><p class="chico">${nn(A[k].length, 'parada', 'paradas')} · ${nn(c.d.length, 'pedido', 'pedidos')} · ${Math.round(R.km(A[k]))} km · ${A[k].length ? 'regresa ' + Dia.hhmm(X[k].fin) + ' aprox.' : 'sin pedidos'}</p>${A[k].map((s, i) => par(s, i, k, X[k].eta[i], A[k].length)).join('')}</section>`).join('')}
  ${Pn.some(veS) && !fr.ch ? `<section class="caja"><h3>Quedan pendientes</h3><p class="chico">${nn(pen.length, 'documento', 'documentos')}. Pasan solos al siguiente despacho.</p>${Pn.map((s, i) => par(s, i, -1)).join('')}</section>` : ''}</div>
  <div class="botones"><button class="btn pri" id="sg">Siguiente: enviar</button><span class="chico">Horas y km estimados: salida 7:30, media hora por entrega. No considera el peso de la carga.</span></div>`;
  const y0 = () => { const y = scrollY; cambio(); pinta(); setTimeout(() => scrollTo(0, y), 60); };
  $('z').querySelectorAll('select[data-k]').forEach(x => x.onchange = () => {
    const k = +x.dataset.k, i = +x.dataset.i, a = +x.value, s = k < 0 ? Pn[i] : A[k][i], q = s.docs.map(d => d._); if (k < 0) pen = pen.filter(d => !q.includes(d)); else K[k].d = K[k].d.filter(d => !q.includes(d));
    if (a < 0) { q.forEach(d => { if (d.s === 'U') d.s = 'P'; }); pen = pen.concat(q); } else { q.forEach(d => { if (/[PM]/.test(d.s)) d.s = 'U'; }); const S = paradas(K[a].d.concat(q)); K[a].d = suelta(Dia.ordenar(S)); K[a].va = true; } y0();
  });
  $('z').querySelectorAll('[data-m]').forEach(b => b.onclick = () => { const [k, i, d] = b.dataset.m.split(',').map(Number), S = A[k].slice(); [S[i], S[i + d]] = [S[i + d], S[i]]; K[k].d = suelta(S); y0(); });
  $('z').querySelectorAll('[data-o]').forEach(b => b.onclick = () => { K[b.dataset.o].d = suelta(Dia.ordenar(A[b.dataset.o])); y0(); });
  $('fch').onchange = e => { fr.ch = e.target.value; refiltra(); }; $('fvd').onchange = e => { fr.vd = e.target.value; refiltra(); }; if ($('fno')) $('fno').onclick = () => { fr = { ch: '', vd: '' }; refiltra(); };
  $('sg').onclick = () => irPaso(4); $('sg').disabled = vp; if (vp) $('vno').onclick = () => { mira = -1; refiltra(); };
  if (alts) { pintaAlt(); if (!altVale()) buscarAlt(); } mapa(A, K, X, veC, veS);
}
const corto = v => { const t = v.split(' '), n = t.length > 3 ? [t[0], t[2]] : t.slice(0, 2); return n.map(x => x[0] + x.slice(1).toLowerCase()).join(' '); };
function refiltra() { const y = scrollY, z = $('z'); z.style.minHeight = z.offsetHeight + 'px'; paso3().then(() => { z.style.minHeight = ''; scrollTo(0, y); }); }
function mapa(A, K, X, veC, veS) {
  quitarMapa(); const mp = mapaL = L.map('mapa', { zoomSnap: .5 }).setView(R.ALMACEN, 11); mp.attributionControl.setPrefix(false); negociosMapa(mp, '#5b6673', true); fondoMapa(mp); pantallaCompleta(mp); distritosMapa(mp, n => n.toLowerCase().replace(/(^|\s)\S/g, x => x.toUpperCase()));
  const T = [R.ALMACEN]; L.marker(R.ALMACEN, { icon: L.divIcon({ className: 'num', iconSize: [22, 22], html: '<span style="background:#000">A</span>' }), zIndexOffset: 900 }).bindPopup('Almacén').addTo(mp);
  A.forEach((r, k) => { if (!veC(k) || !r.some(veS)) return; const c = COL[k % COL.length]; L.polyline([R.ALMACEN, ...r.map(s => s.p), R.ALMACEN], { color: c, weight: 4, opacity: fr.vd ? .25 : .8 }).addTo(mp);
    r.forEach((s, i) => { if (!veS(s)) return; T.push(s.p); L.marker(s.p, { icon: L.divIcon({ className: 'num', iconSize: [22, 22], html: `<span style="background:${c}">${i + 1}</span>` }) }).bindPopup(`<b>${i + 1}. ${esc(s.docs[0].cliente)}</b><br>${esc(Dia.corta(s.docs[0].dir))}<br>${esc(K[k].ch)}, llega ${Dia.hhmm(X[k].eta[i].llega)} aprox.`).addTo(mp); }); });
  // Recuadro con lo que lleva cada camión a la vista; está dentro del mapa para verse también en pantalla completa.
  const V = A.map((r, k) => ({ r, k, n: r.filter(veS).length })).filter(v => v.r.length && veC(v.k) && v.n), cu = L.control({ position: 'bottomleft' });
  cu.onAdd = () => {
    const e = L.DomUtil.create('div', 'resu'), docs = r => r.reduce((a, s) => a + s.docs.length, 0), par = (n, t) => fr.vd ? `<b>${n}</b> de ${t} paradas` : `<b>${t}</b> ${t === 1 ? 'parada' : 'paradas'}`; L.DomEvent.disableClickPropagation(e); L.DomEvent.disableScrollPropagation(e);
    // Pedidos (documentos) de cada vendedor en la ruta, de mayor a menor.
    const vend = r => { const c = {}; r.forEach(s => s.docs.forEach(d => { const v = d.vend || 'Sin vendedor'; c[v] = (c[v] || 0) + 1; })); return Object.entries(c).filter(x => !fr.vd || x[0] === fr.vd).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'es')).map(([v, n]) => `<li><span title="${esc(v)}">${esc(corto(v))}</span><b>${n}</b></li>`).join(''); };
    e.innerHTML = `<details ${innerWidth > 700 ? 'open' : ''}><summary>Pedidos por ruta y vendedor</summary>` + V.map(({ r, k, n }) => `<div><p><i class="pt" style="background:${COL[k % COL.length]}"></i><strong>${esc(K[k].ch || 'Sin nombre')} · ${esc(K[k].pl || 'sin placa')}</strong></p><p>${par(n, r.length)}, ${nn(docs(r), 'pedido', 'pedidos')}</p><p class="chico">${Math.round(R.km(r))} km, regresa ${Dia.hhmm(X[k].fin)} aprox.</p><ul>${vend(r)}</ul></div>`).join('') + (V.length > 1 ? `<div><p>Total: ${par(V.reduce((a, v) => a + v.n, 0), V.reduce((a, v) => a + v.r.length, 0))}</p></div>` : V.length ? '' : '<div>Sin paradas con ese filtro</div>') + '</details>';
    return e;
  };
  cu.addTo(mp); mp.fitBounds(T, { paddingTopLeft: [innerWidth > 700 ? 230 : 28, 28], paddingBottomRight: [28, 28], animate: false });
}

// ---- Partes para el grupo ----
/** Cuadros e texto listos para WhatsApp. */
function parte(caja, dia, f, t, cerrado) {
  const hr = t === 'avance' ? horaYa() : '', sello = ddmm(f) + (hr ? ' ' + hr : ''), B = dia.cam.filter(c => c.d.length).map(c => t === 'inicio' ? { ...c, d: c.d.map(d => ({ ...d, s: 'U' })) } : c), P = dia.pen.length ? [{ pen: 1, d: dia.pen }] : [];
  const TX0 = Dia.texto(t === 'inicio' ? { cam: B, pen: dia.pen } : dia, t, larga(f), hr), todo = Dia.lienzo([...B, ...(t === 'avance' ? [] : P)], sello), nom = { inicio: 'Programacion', avance: 'Avance', final: 'Cierre' }[t] + ' ' + ddmm(f).replace(/\//g, '-');
  // Lo elegido en "Qué enviar": manda en la vista previa y en todos los botones.
  let im = todo, nm = nom, TX = TX0, cual = 'todos los cuadros';
  const blob = c => new Promise(r => c.toBlob(r, 'image/png')), di = t => { caja.querySelector('.di').textContent = t; };
  const baja = async (c, n) => { const a = document.createElement('a'); a.href = URL.createObjectURL(await blob(c)); a.download = n + '.png'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); };
  const copia = async (c, n) => { const q = cual; try { await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob(c) })]); di(`Imagen copiada (${q}). Pégala en el grupo con Ctrl + V.`); } catch (e) { await baja(c, n); di('Este navegador no deja copiar imágenes: se descargó.'); } };
  caja.innerHTML = `<div class="botones" style="margin-top:0"><button class="btn pri" data-x="img">Copiar imagen</button><button class="btn" data-x="txt">Copiar texto</button><button class="btn" data-x="baja">Descargar imagen</button><button class="btn wa" data-x="comp" hidden>Compartir por WhatsApp</button><span class="di chico" aria-live="polite"></span></div>
  <div class="botones" style="margin-top:12px" role="group" aria-label="Qué enviar"><span class="chico">Qué enviar:</span>${[{ todo: 1 }, ...B, ...P].map((b, i) => `<button class="btn mini eli" data-c="${i - 1}" aria-pressed="${!i}">${esc(b.todo ? 'Todos' : b.pen ? 'Pendientes' : b.ch)}</button>`).join('')}</div><pre>${esc(TX)}</pre><div class="tw"></div>`;
  caja.querySelector('.tw').append(todo); const q = k => caja.querySelector(`[data-x=${k}]`);
  q('img').onclick = () => copia(im, nm); q('baja').onclick = () => baja(im, nm); q('txt').onclick = async () => { try { await navigator.clipboard.writeText(TX); di('Texto copiado.'); } catch (e) { prompt('Copia el texto:', TX); } };
  caja.querySelectorAll('[data-c]').forEach(b => b.onclick = () => {
    const x = [...B, ...P][b.dataset.c]; caja.querySelectorAll('[data-c]').forEach(y => y.setAttribute('aria-pressed', y === b));
    cual = x ? x.pen ? 'pendientes' : x.ch : 'todos los cuadros'; im = x ? Dia.lienzo([x], sello) : todo; nm = nom + (x ? ' ' + cual : '');
    TX = !x ? TX0 : x.pen ? [`*Pendientes por despachar, ${larga(f)}:* ${x.d.length}`, ...x.d.map(d => `• ${d.c} (doc. ${d.n || 's/n'})${d.s === 'M' ? ': embalado' : ''}`)].join('\n') : Dia.texto({ cam: [x], pen: [] }, t, larga(f), hr);
    caja.querySelector('pre').textContent = TX; caja.querySelector('.tw').replaceChildren(im); di('');
  });
  if (matchMedia('(pointer:coarse)').matches && navigator.canShare && navigator.canShare({ files: [new File(['x'], 'x.png', { type: 'image/png' })] })) { q('comp').hidden = false; q('comp').onclick = async () => { try { await navigator.share({ files: [new File([await blob(im)], nm + '.png', { type: 'image/png' })], text: TX }); } catch (e) { /* canceló */ } }; }
}
/** Hoja con el formato del Excel del almacén. */
async function excel(dia, f) {
  await lib(); const A = [], cab = ['CLIENTES', 'RUTA', 'VENDEDOR', 'STATUS', 'PDE', '# DOC', 'VUELTAS'], fl = (d, v) => [d.c, d.r, d.v, Dia.etiqueta(d), d.p, d.n, v], g = f.split('-').reverse().join('-');
  dia.cam.forEach(c => { if (!c.d.length) return; const x = String(c.aux || '').split(' / ').filter(Boolean); A.push([g, 'DESPACHO SAGA CORP / SAGA DIS', 'CHOFER: ' + c.ch + (c.cel ? ' - ' + c.cel : ''), 'AUXILIAR: ' + (x[0] || ''), '', '', c.pl]); x.slice(1).forEach(y => A.push(['', '', '', 'AUXILIAR: ' + y])); A.push(cab); c.d.forEach(d => A.push(fl(d, Dia.VUELTAS[d.w || 1]))); A.push([], []); });
  A.push(['PENDIENTES ' + ddmm(f)], cab); dia.pen.forEach(d => A.push(fl(d, '')));
  const w = XLSX.utils.aoa_to_sheet(A), b = XLSX.utils.book_new(); w['!cols'] = [42, 70, 38, 28, 10, 12, 12].map(wch => ({ wch })); XLSX.utils.book_append_sheet(b, w, g); XLSX.writeFile(b, 'Rutas ' + g + '.xlsx');
}
async function imprimir() {
  if (!await ubicar(enCam())) return;
  $('imp').innerHTML = cams.filter(c => c.d.length).map(c => { const S = paradas(c.d), X = Dia.simular(S), co = c.d.reduce((a, d) => a + (d.k ? d.i || 0 : 0), 0); return `<section><h2>${esc(c.ch)} · ${esc(c.pl)}</h2><p>${esc(larga(F))} · ${nn(S.length, 'parada', 'paradas')} · unos ${Math.round(R.km(S))} km · regresa ${Dia.hhmm(X.fin)} aprox.${c.aux ? ' · Auxiliar: ' + esc(c.aux) : ''}</p><table><thead><tr><th>#</th><th>Llega</th><th>Cliente y dirección</th><th>Documento</th><th>Importe S/</th><th>Cobrar S/</th><th style="width:22%">Entregado / motivo</th></tr></thead><tbody>${S.map((s, i) => { const q = s.docs.map(d => d._), im = q.reduce((a, d) => a + (d.i || 0), 0), k = q.reduce((a, d) => a + (d.k ? d.i || 0 : 0), 0); return `<tr><td>${i + 1}</td><td>${Dia.hhmm(X.eta[i].llega)}</td><td>${[...new Map(q.map(d => [Dia.claveR({ ...d, n: '' }), d])).values()].map(d => `<b>${esc(d.c)}</b><br>${esc(Dia.corta(d.r))}`).join('<br>')}${s.tipo === 'zona' ? '<br>Ubicación aproximada: guiarse por la dirección.' : ''}${s.desde != null || s.hasta != null ? `<br>Recibe ${s.desde != null ? 'desde ' + Dia.hhmm(s.desde) : ''}${s.hasta != null ? ' hasta ' + Dia.hhmm(s.hasta) : ''}.` : ''}${s.nota ? '<br>' + esc(s.nota) : ''}</td><td>${q.map(d => esc(d.n)).join('<br>')}</td><td class="r">${im ? im.toFixed(2) : ''}</td><td class="r">${k ? k.toFixed(2) : ''}</td><td></td></tr>`; }).join('')}</tbody></table>${co ? `<p><b>Total por cobrar al contado: ${soles(co)}</b></p>` : ''}</section>`; }).join('');
  window.print();
}

// ---- Paso 4: enviar ----
function paso4() {
  const pub = D.e !== 'borrador', ed = edita(), cel = c => (I.choferes.find(x => x.chofer === c.ch) || {}).h;
  const url = h => location.href.split('#')[0].replace(/[^\/]*$/, '') + 'chofer.html#h=' + h;
  $('z').innerHTML = `<div class="dosc"><section class="caja"><h2>1. Publica las rutas</h2><p class="sub">${pub ? 'Publicadas. Si cambias algo en Rutas, vuelve a publicar para que los choferes lo vean.' : 'Los choferes ven sus paradas en su enlace, con el mapa. Desde ese momento se puede marcar el avance.'}</p>${ed ? `<button class="btn pri" id="pu">${pub ? 'Volver a publicar' : 'Publicar para los choferes'}</button>` : ''}<div id="rp" aria-live="polite"></div>
  ${pub && I.edita ? `<h3 style="margin-top:16px">Enlace de cada chofer</h3>${cams.filter(c => c.d.length).map(c => { const h = cel(c); return `<div class="botones" style="margin-top:8px"><b style="min-width:110px">${esc(c.ch)}</b>${h ? `<a class="btn mini wa" target="_blank" rel="noopener" href="https://wa.me/${/^9\d{8}$/.test(c.cel) ? '51' + c.cel : ''}?text=${encodeURIComponent('Hola. Aquí ves tus entregas del ' + larga(F) + ': ' + url(h))}">WhatsApp</a><button class="btn mini" data-u="${esc(url(h))}">Copiar enlace</button>` : `<span class="chico">${PRUEBA ? 'En la prueba no se muestra.' : 'Se crea al publicar.'}</span>`}</div>`; }).join('')}` : ''}</section>
  <section class="caja"><h2>2. Hojas para la carga</h2><p class="sub">Una hoja por camión, con el orden de paradas, documentos y lo que se cobra.</p><div class="botones"><button class="btn" id="im">Imprimir hojas</button><button class="btn" id="xl">Descargar Excel</button></div></section></div>
  <section class="caja parte"><h2>3. Envía la programación al grupo</h2><p class="sub">Elige qué enviar, copia la imagen y el texto, y pégalos en el grupo de WhatsApp.</p><div id="pt"></div></section>${pub ? '<div class="botones"><button class="btn pri" id="sg">Siguiente: avance</button></div>' : ''}`;
  parte($('pt'), diaAct(), F, 'inicio'); $('im').onclick = imprimir; $('xl').onclick = () => excel(diaAct(), F); if ($('sg')) $('sg').onclick = () => irPaso(5);
  $('z').querySelectorAll('[data-u]').forEach(b => b.onclick = async () => { try { await navigator.clipboard.writeText(b.dataset.u); b.textContent = 'Copiado'; } catch (e) { prompt('Copia el enlace:', b.dataset.u); } });
  if ($('pu')) $('pu').onclick = async e => {
    if (cams.some(c => c.d.length && !c.ch)) { $('rp').innerHTML = '<div class="aviso mal" style="margin-top:10px">Hay un camión sin chofer. Complétalo en Camiones.</div>'; return; }
    e.target.disabled = true; e.target.textContent = 'Publicando…'; if (!await guardar('publicado')) { pinta(); return; }
    const cam = cams.filter(c => c.d.length).map(c => { const o = new Map(); c.d.forEach(d => { const k = Dia.claveR({ ...d, n: '' }) + d.w, y = o.get(k); if (y) y.docs += ', ' + d.n; else o.set(k, { cliente: d.c, dir: d.r, vend: d.v, docs: d.n, vuelta: Dia.VUELTAS[d.w || 1], status: d.a ? 'EN RUTA / REPROG' : 'EN RUTA' }); }); return { chofer: c.ch, celular: c.cel, placa: c.pl, auxiliar: c.aux, paradas: [...o.values()] }; });
    const r = await api({ a: 'despacho', fecha: F, camiones: cam }); if (r.ok) I.choferes = r.choferes; pinta();
    if (r.ok) aviso(PRUEBA ? 'Publicado solo en la prueba: a los choferes no les llegó nada.' : 'Publicado. Cada chofer ya puede ver sus paradas en su enlace.', 'bien'); else aviso('Las rutas se guardaron, pero los choferes todavía no las ven: ' + r.error, 'mal');
  };
}

// ---- Paso 5: avance y cierre ----
function fila(d, ed) {
  const op = abierto && abierto.u === d.u ? abierto.s : '';
  return `<tr data-u="${d.u}"><td><b>${esc(d.c)}</b><div class="dir">${esc(Dia.corta(d.r))}</div></td><td>${esc(d.n)}${d.w > 1 ? `<div class="chico">${Dia.VUELTAS[d.w].toLowerCase()} vuelta</div>` : ''}</td><td><span class="st s${d.s}">${Dia.EST[d.s]}</span>${d.a ? ' <span class="et">Reprog.</span>' : ''}${d.m || d.h ? `<div class="chico">${esc([d.m, d.h].filter(Boolean).join(' · '))}</div>` : ''}</td>
  ${ed ? `<td><div class="marcas">${/[EGRX]/.test(d.s) ? `<button class="btn mini" data-e="${d.cam ? 'U' : 'P'}">Deshacer</button>` : `<button class="btn mini mE" data-e="E">Entregado</button><button class="btn mini mG" data-e="G" aria-pressed="${op === 'G'}">Reprogramar</button><button class="btn mini mR" data-e="R" aria-pressed="${op === 'R'}">Rechazo</button><button class="btn mini" data-e="X">Anulado</button>`}</div>${op ? `<div class="mot"><p>${op === 'G' ? '¿Por qué se reprograma?' : '¿Por qué lo rechazó?'}</p>${Dia.MOTIVOS[op].map(t => `<button class="btn mini" data-t="${esc(t)}">${esc(t)}</button>`).join('')}<button class="btn mini" data-t="*">Otro…</button></div>` : ''}</td>` : ''}</tr>`;
}
function paso5() {
  const ed = edita() && D.e === 'publicado', L = enCam(), t = Dia.cuenta(L), K = cams.filter(c => c.d.length), bar = q => `<div class="barra" role="img" aria-label="${q.E} entregados, ${q.G} reprogramados, ${q.R} rechazos, ${q.U} en ruta">${['E', 'G', 'R', 'U'].map(k => `<i class="b${k}" style="width:${q.t ? q[k] / q.t * 100 : 0}%"></i>`).join('')}</div>`;
  const tab = (l, c) => { const q = solo ? l.filter(d => /[UPM]/.test(d.s)) : l; return q.length ? `<div class="tw"><table class="av"><thead><tr><th>Cliente y dirección</th><th>Documento</th><th>Estado</th>${ed ? '<th>Marcar</th>' : ''}</tr></thead><tbody>${q.map(d => fila({ ...d, cam: c }, ed)).join('')}</tbody></table></div>` : '<p class="sub">Nada por marcar.</p>'; };
  $('z').innerHTML = `${D.e === 'borrador' ? '<div class="aviso">Publica las rutas en el paso Enviar para poder marcar el avance.</div>' : ''}
  <div class="kpis">${[[t.E + ' de ' + t.t, 'entregados'], [t.U, 'en ruta'], [t.G, 'reprogramados'], [t.R, 'rechazos'], [pen.length, 'pendientes por despachar']].map(([a, b]) => `<div class="kpi"><b>${a}</b><span>${b}</span></div>`).join('')}</div>${bar(t)}
  ${ed ? `<label style="display:flex;gap:8px;align-items:center"><input type="checkbox" id="so" ${solo ? 'checked' : ''} style="width:20px;height:20px"> Ver solo lo que falta marcar</label>` : ''}
  ${K.map((c, i) => { const q = Dia.cuenta(c.d); return `<section class="caja"><div class="titc"><div><h2>${esc(c.ch)} · ${esc(c.pl || 'sin placa')}</h2><p class="chico">${q.E} de ${q.t} entregados${q.U ? ', ' + q.U + ' en ruta' : ''}</p></div>${ed && q.U ? `<button class="btn mini mE" data-todo="${i}">Marcar los ${q.U} en ruta como entregados</button>` : ''}</div>${tab(c.d, 1)}</section>`; }).join('')}
  ${pen.length ? `<section class="caja"><h2>Pendientes por despachar</h2><p class="sub">No salieron hoy. Márcalos solo si se resolvieron, por ejemplo, si el cliente recogió en el almacén.</p>${tab(pen, 0)}</section>` : ''}
  <section class="caja parte"><div class="titc"><div><h2>Parte para el grupo</h2><p class="chico">Se arma con los estados de este momento.</p></div><div class="seg">${[['avance', 'Avance'], ['final', 'Cierre']].map(([k, x]) => `<button data-tp="${k}" aria-pressed="${tipo === k}">${x}</button>`).join('')}</div></div><div id="pt"></div></section>
  ${I.edita && D.e !== 'borrador' ? `<section class="caja"><h2>${D.e === 'cerrado' ? 'Día archivado' : 'Cerrar el día'}</h2><p class="sub">${D.e === 'cerrado' ? 'Quedó en el Histórico. Lo reprogramado y lo pendiente ya aparece en el siguiente despacho.' : t.U ? `Falta marcar ${nn(t.U, 'documento', 'documentos')} en ruta.` : 'Todo está marcado. Al cerrar queda en el Histórico, y lo reprogramado y pendiente pasa al siguiente despacho.'}</p><button class="btn ${D.e === 'cerrado' ? '' : 'pri'}" id="ce" ${D.e !== 'cerrado' && t.U ? 'disabled' : ''}>${D.e === 'cerrado' ? 'Reabrir para corregir' : 'Cerrar y archivar'}</button></section>` : ''}`;
  if (D.e !== 'cerrado') m.querySelector('[data-p="5"] span span').textContent = pct(t.E, t.t) + ' entregado';
  parte($('pt'), diaAct(), F, tipo); if ($('so')) $('so').onchange = e => { solo = e.target.checked; paso5(); };
  $('z').querySelectorAll('[data-tp]').forEach(b => b.onclick = () => { tipo = b.dataset.tp; const y = scrollY; paso5(); scrollTo(0, y); });
  $('z').querySelectorAll('tr[data-u]').forEach(r => { const u = +r.dataset.u;
    r.querySelectorAll('[data-e]').forEach(b => b.onclick = () => { const s = b.dataset.e; if (s === 'G' || s === 'R') { abierto = abierto && abierto.u === u && abierto.s === s ? null : { u, s }; const y = scrollY; paso5(); scrollTo(0, y); return; } if (s === 'X' && !confirm('¿Marcar este documento como anulado?')) return; marcar([{ u, s }]); });
    r.querySelectorAll('[data-t]').forEach(b => b.onclick = () => { let t = b.dataset.t; if (t === '*') { t = (prompt('Escribe el motivo:') || '').trim(); if (!t) return; } marcar([{ u, s: abierto.s, m: t }]); }); });
  $('z').querySelectorAll('[data-todo]').forEach(b => b.onclick = () => { const c = K[b.dataset.todo], q = c.d.filter(d => d.s === 'U'); if (confirm(`¿Marcar ${nn(q.length, 'documento', 'documentos')} de ${c.ch} como entregados?`)) marcar(q.map(d => ({ u: d.u, s: 'E' }))); });
  if ($('ce')) $('ce').onclick = async e => { e.target.disabled = true; await turnoG; const r = await api({ a: 'rutaCerrar', fecha: F, abrir: D.e === 'cerrado' }); if (r.dia) tomar(r.dia); tipo = D.e === 'cerrado' ? 'final' : 'avance'; pinta(); aviso(r.ok ? D.e === 'cerrado' ? 'Día cerrado y archivado.' : 'Día abierto para corregir.' : r.error, r.ok ? 'bien' : 'mal'); };
}
function marcar(C) { // se ve al instante y se guarda en orden
  const f = F; abierto = null; const q = new Map(C.map(c => [c.u, c])); todosP().forEach(d => { const c = q.get(d.u); if (c) { d.s = c.s; d.m = c.m; d.h = c.s === 'U' ? '' : horaYa(); } }); const y = scrollY; paso5(); scrollTo(0, y); guardando = true; $('gu').textContent = 'Guardando…';
  const mio = turnoG = turnoG.then(async () => {
    const r = await api({ a: 'rutaEstado', fecha: f, cambios: C }); if (f !== F) return;
    if (r.ok) { if (mio === turnoG) { guardando = false; tomar(r.dia); if ($('gu')) $('gu').textContent = 'Guardado ' + r.dia.act.slice(11); if (vista === 'dia' && paso === 5) { const y = scrollY; paso5(); scrollTo(0, y); } } else D.ver = r.dia.ver; return; }
    guardando = false; const z = r.dia ? r : await api({ a: 'rutaDia', fecha: f }); if (z.dia) { tomar(z.dia); if (vista === 'dia') pinta(); } else if ($('gu')) $('gu').textContent = 'Sin guardar'; aviso('No se guardó el último cambio. ' + r.error, 'mal');
  });
}
// Trae lo que marcaron otras personas.
setInterval(async () => { if (document.hidden || vista !== 'dia' || paso !== 5 || !D || sucio || guardando || abierto || D.e === 'cerrado') return; const f = F, v = D.ver, r = await api({ a: 'rutaDia', fecha: f }); if (r.ok && r.dia && f === F && paso === 5 && vista === 'dia' && !sucio && !guardando && !abierto && D.ver === v && r.dia.ver > v) { tomar(r.dia); const y = scrollY; pinta(); scrollTo(0, y); } }, 60000);

// ================= Histórico =================
let hf = { mes: '', ch: '', q: '' };
const meses = () => [...new Set(I.dias.map(d => d.f.slice(0, 7)))].sort().reverse(), listos = () => I.dias.filter(d => d.e !== 'borrador');
function verHist() {
  titulo('Histórico'); if (!hf.mes) hf.mes = meses()[0] || ''; const chs = [...new Set(listos().flatMap(d => d.r.cam.map(c => c.ch)))].filter(Boolean).sort();
  m.innerHTML = `<section class="caja"><form class="campos" id="bu"><label class="c">Mes<select id="hm"><option value="*">Todos</option>${meses().map(k => `<option value="${k}" ${k === hf.mes ? 'selected' : ''}>${mesTxt(k)}</option>`).join('')}</select></label><label class="c">Chofer<select id="hc"><option value="">Todos</option>${chs.map(c => `<option ${c === hf.ch ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select></label><label class="c">Buscar en todos los días<input type="search" id="hq" placeholder="Cliente, documento, dirección o placa" value="${esc(hf.q)}"></label><button class="btn pri">Buscar</button></form></section><div id="hr"></div>
  ${I.edita ? `<section class="caja"><h2>Traer días del Excel del almacén</h2><p class="sub">Agrega los días que todavía no están aquí. Los que ya existen no se tocan.</p><label class="btn">Elegir Excel de rutas<input type="file" id="hx" accept=".xlsx,.xlsm" hidden></label><div id="hi" aria-live="polite"></div></section>` : ''}`;
  $('hm').onchange = e => { hf.mes = e.target.value; hf.q = ''; $('hq').value = ''; lista(); }; $('hc').onchange = e => { hf.ch = e.target.value; hf.q = ''; $('hq').value = ''; lista(); };
  $('bu').onsubmit = e => { e.preventDefault(); hf.q = $('hq').value.trim(); hf.q ? busca() : lista(); }; if ($('hx')) $('hx').onchange = e => importar(e.target.files[0]); hf.q ? busca() : lista();
}
function lista() {
  const L = listos().filter(d => (hf.mes === '*' || d.f.startsWith(hf.mes)) && (!hf.ch || d.r.cam.some(c => c.ch === hf.ch))).reverse(), q = d => hf.ch ? d.r.cam.filter(c => c.ch === hf.ch).reduce((a, c) => ({ doc: a.doc + c.doc, ent: a.ent + c.ent, rep: a.rep + c.rep, rec: a.rec + c.rec, rut: a.rut + c.rut, n: a.n + 1 }), { doc: 0, ent: 0, rep: 0, rec: 0, rut: 0, n: 0 }) : { ...d.r, n: d.r.cam.length };
  $('hr').innerHTML = L.length ? `<div class="tw"><table><thead><tr><th>Día</th><th>Estado</th><th class="r">Camiones</th><th class="r">Documentos</th><th class="r">Entregados</th><th class="r">Reprog.</th><th class="r">Rechazos</th><th class="r">Sin estado final</th><th></th></tr></thead><tbody>${L.map(d => { const r = q(d); return `<tr><td><b>${ddmm(d.f)}</b> <span class="chico">${esc(larga(d.f).split(',')[0])}</span></td><td>${d.e === 'cerrado' ? 'Archivado' : '<span class="st sU">Abierto</span>'}</td><td class="r">${r.n}</td><td class="r">${r.doc}</td><td class="r">${r.ent} (${pct(r.ent, r.doc)})</td><td class="r">${r.rep}</td><td class="r">${r.rec}</td><td class="r">${r.rut || ''}</td><td><button class="btn mini" data-v="${d.f}">Ver</button></td></tr>`; }).join('')}</tbody></table></div>` : '<p class="sub">No hay días con esos filtros.</p>';
  $('hr').querySelectorAll('[data-v]').forEach(b => b.onclick = () => verArch(b.dataset.v));
}
async function busca() {
  const q = hf.q; $('hr').innerHTML = '<p class="sub">Buscando…</p>'; const r = await api({ a: 'rutaBuscar', q }); if (vista !== 'hist' || q !== hf.q || !$('hr')) return; if (!r.ok) { $('hr').innerHTML = `<div class="aviso mal">${esc(r.error)}</div>`; return; }
  $('hr').innerHTML = `<p class="sub">${nn(r.tot, 'resultado', 'resultados')} para "${esc(q)}"${r.tot > r.L.length ? `. Se muestran los ${r.L.length} más recientes` : ''}.</p>${r.L.length ? `<div class="tw"><table><thead><tr><th>Día</th><th>Cliente y dirección</th><th>Documento</th><th>Chofer</th><th>Estado</th><th></th></tr></thead><tbody>${r.L.map(x => `<tr><td>${ddmm(x.f)}</td><td><b>${esc(x.d.c)}</b><div class="dir">${esc(Dia.corta(x.d.r))}</div></td><td>${esc(x.d.n)}</td><td>${esc(x.ch || 'No salió')}${x.pl ? `<div class="chico">${esc(x.pl)}</div>` : ''}</td><td><span class="st s${x.d.s}">${Dia.EST[x.d.s]}</span>${x.d.m ? `<div class="chico">${esc(x.d.m)}</div>` : ''}</td><td><button class="btn mini" data-v="${x.f}">Ver día</button></td></tr>`).join('')}</tbody></table></div>` : ''}`;
  $('hr').querySelectorAll('[data-v]').forEach(b => b.onclick = () => verArch(b.dataset.v));
}
async function verArch(f) {
  $('hr').innerHTML = '<p class="sub">Abriendo el día…</p>'; const r = await api({ a: 'rutaDia', fecha: f }); if (vista !== 'hist' || !$('hr')) return; if (!r.ok || !r.dia) { $('hr').innerHTML = `<div class="aviso mal">${esc(r.error || 'Ese día no existe.')}</div>`; return; }
  const d = r.dia, tab = l => `<div class="tw"><table class="av"><thead><tr><th>Cliente y dirección</th><th>Vendedor</th><th>Documento</th><th>Estado</th></tr></thead><tbody>${l.map(x => `<tr><td><b>${esc(x.c)}</b><div class="dir">${esc(Dia.corta(x.r))}</div></td><td>${esc(x.v)}</td><td>${esc(x.n)}</td><td><span class="st s${x.s}">${Dia.EST[x.s]}</span>${x.a ? ' <span class="et">Reprog.</span>' : ''}${x.m ? `<div class="chico">${esc(x.m)}</div>` : ''}</td></tr>`).join('')}</tbody></table></div>`;
  $('hr').innerHTML = `<div style="display:flex;flex-direction:column;gap:14px"><div class="titc" style="margin:0"><button class="btn" id="vo">‹ Volver a la lista</button><h2>${esc(larga(f))}</h2><div class="botones" style="margin:0"><button class="btn" id="hxl">Descargar Excel</button><button class="btn" id="had">Abrir en Despacho del día</button></div></div>${d.cam.map(c => { const q = Dia.cuenta(c.d); return `<section class="caja"><h2>${esc(c.ch)} · ${esc(c.pl || 'sin placa')}</h2><p class="chico" style="margin-bottom:10px">${q.E} de ${q.t} entregados${c.aux ? ' · Auxiliar: ' + esc(c.aux) : ''}</p>${tab(c.d)}</section>`; }).join('')}${d.pen.length ? `<section class="caja"><h2>Pendientes de ese día</h2><div style="height:8px"></div>${tab(d.pen)}</section>` : ''}<section class="caja parte"><h2>Parte de cierre</h2><div style="height:8px"></div><div id="pt"></div></section></div>`;
  parte($('pt'), d, f, 'final'); $('vo').onclick = () => hf.q ? busca() : lista(); $('hxl').onclick = () => excel(d, f); $('had').onclick = () => { F = f; ir('dia'); }; scrollTo(0, 0);
}
async function importar(f) {
  const z = $('hi'), di = (t, k) => { z.innerHTML = `<div class="aviso ${k || 'inf'}" style="margin-top:10px">${esc(t)}</div>`; }; if (!f) return; di('Leyendo el Excel…');
  try {
    await lib(); const b = await f.arrayBuffer(), hay = new Set(I.dias.map(d => d.f)), hs = XLSX.read(b, { bookSheets: true }).SheetNames, nu = hs.filter(n => { const x = R.fechaHoja(n); return x && x <= hoyL() && x >= '2026-01-01' && !hay.has(x); });
    if (!hs.some(R.fechaHoja)) return di('Ese archivo no es el Excel de rutas: no tiene hojas con fecha.', 'mal'); if (!nu.length) return di('Todos los días de ese Excel ya están en el Histórico.', 'bien');
    const w = XLSX.read(b, { sheets: nu }).Sheets, L = nu.map(n => Dia.diaDeHoja(R.fechaHoja(n), R.leerHoja(filasDe(w[n])))).filter(d => d.cam.length); let ok = 0;
    for (let i = 0; i < L.length; i += 20) { di(`Guardando ${Math.min(i + 20, L.length)} de ${L.length} días…`); const r = await api({ a: 'rutasCargar', dias: L.slice(i, i + 20) }); if (!r.ok) throw r; ok += r.nuevos; }
    const r = await api({ a: 'rutasInicio' }); if (r.ok) I = r; if (vista === 'hist') { hf.mes = ''; verHist(); if ($('hi')) $('hi').innerHTML = `<div class="aviso bien" style="margin-top:10px">${nn(ok, 'día agregado', 'días agregados')} al Histórico.</div>`; }
  } catch (e) { di(e.error || 'No pude leer ese archivo. Ciérralo en Excel y vuelve a intentar.', 'mal'); }
}

// ================= Indicadores =================
let im = '';
function verInd() {
  titulo('Indicadores'); const M = meses(); if (!im) im = M[0] || '*'; const L = listos().filter(d => im === '*' || d.f.startsWith(im)), S = (l, k) => l.reduce((a, d) => a + (d.r[k] || 0), 0), t = {}; ['doc', 'ent', 'rep', 'rec', 'rut', 'anu'].forEach(k => { t[k] = S(L, k); });
  const ch = {}, mo = {}; L.forEach(d => { d.r.cam.forEach(c => { const y = ch[c.ch] = ch[c.ch] || { dias: 0, doc: 0, ent: 0, rep: 0, rec: 0, rut: 0 }; y.dias++; ['doc', 'ent', 'rep', 'rec', 'rut'].forEach(k => { y[k] += c[k]; }); }); Object.entries(d.r.mot || {}).forEach(([k, n]) => { mo[k] = (mo[k] || 0) + n; }); });
  const via = L.reduce((a, d) => a + d.r.cam.length, 0), MO = Object.entries(mo).sort((a, b) => b[1] - a[1]), mx = MO.length ? MO[0][1] : 1;
  m.innerHTML = `<section class="caja"><div class="campos"><label class="c">Periodo<select id="ip"><option value="*">Todo el histórico</option>${M.map(k => `<option value="${k}" ${k === im ? 'selected' : ''}>${mesTxt(k)}</option>`).join('')}</select></label></div></section>
  <div class="kpis">${[[L.length, 'días de despacho'], [t.doc.toLocaleString('es-PE'), 'documentos en ruta'], [pct(t.ent, t.doc), 'entregados'], [pct(t.rep, t.doc), 'reprogramados'], [pct(t.rec, t.doc), 'rechazados'], [via ? (t.doc / via).toFixed(1) : '–', 'documentos por camión']].map(([a, b]) => `<div class="kpi"><b>${a}</b><span>${b}</span></div>`).join('')}</div>
  ${t.rut ? `<div class="aviso">${t.rut.toLocaleString('es-PE')} documentos (${pct(t.rut, t.doc)}) quedaron "en ruta": nadie anotó cómo terminaron. Por eso el porcentaje de entregados real es algo mayor.</div>` : ''}
  <div class="dosc"><section class="caja"><h2>Cómo termina cada mes</h2><p class="chico" style="margin-bottom:8px"><i class="pt bE"></i>Entregado &nbsp; <i class="pt bG"></i>Reprogramado &nbsp; <i class="pt bR"></i>Rechazo &nbsp; <i class="pt bU"></i>Sin estado final</p>${M.slice().reverse().map(k => { const l = listos().filter(d => d.f.startsWith(k)), n = S(l, 'doc'); return n ? `<div class="mes"><span>${esc(mk(k + '-01').toLocaleDateString('es-PE', { month: 'short', year: '2-digit' }))}</span><div class="barra" style="height:18px">${[['ent', 'E'], ['rep', 'G'], ['rec', 'R'], ['rut', 'U']].map(([q, c]) => `<i class="b${c}" title="${S(l, q)} documentos, ${pct(S(l, q), n)}" style="width:${S(l, q) / n * 100}%"></i>`).join('')}</div><b class="r">${pct(S(l, 'ent'), n)}</b></div>` : ''; }).join('')}</section>
  <section class="caja"><h2>Motivos de lo no entregado</h2><p class="chico" style="margin-bottom:8px">Solo cuenta lo que se anotó.</p>${MO.slice(0, 12).map(([k, n]) => `<div class="mes" style="grid-template-columns:190px 1fr 46px"><span>${esc(k.slice(2))} <span class="chico">${k[0] === 'G' ? 'reprog.' : 'rechazo'}</span></span><div class="barra" style="height:14px"><i class="b${k[0]}" style="width:${n / mx * 100}%"></i></div><b class="r">${n}</b></div>`).join('') || '<p class="sub">Sin datos.</p>'}</section></div>
  <section class="caja"><h2>Por chofer</h2><div class="tw" style="margin-top:10px"><table><thead><tr><th>Chofer</th><th class="r">Salidas</th><th class="r">Documentos</th><th class="r">Por salida</th><th class="r">Entregado</th><th class="r">Reprog.</th><th class="r">Rechazo</th><th class="r">Sin estado</th></tr></thead><tbody>${Object.entries(ch).sort((a, b) => b[1].doc - a[1].doc).map(([k, c]) => `<tr><td><b>${esc(k || 'Sin nombre')}</b></td><td class="r">${c.dias}</td><td class="r">${c.doc}</td><td class="r">${(c.doc / c.dias).toFixed(1)}</td><td class="r">${pct(c.ent, c.doc)}</td><td class="r">${pct(c.rep, c.doc)}</td><td class="r">${pct(c.rec, c.doc)}</td><td class="r">${pct(c.rut, c.doc)}</td></tr>`).join('')}</tbody></table></div></section>`;
  $('ip').onchange = e => { im = e.target.value; verInd(); };
}

// ================= Choferes y camiones =================
const EQ = [['CHOFER', 'Choferes', 'Nombre'], ['CAMION', 'Camiones', 'Placa'], ['AUXILIAR', 'Auxiliares', 'Nombre']];
function verEq() {
  titulo('Choferes y camiones'); const ed = I.edita, dis = ed ? '' : 'disabled', ord = t => I.equipo.filter(x => x.t === t).sort((a, b) => b.a - a.a || a.n.localeCompare(b.n, 'es'));
  const fl = (x, t, h) => `<tr><td><input type="text" data-k="n" aria-label="${h}" value="${esc(x.n)}" ${dis} maxlength="40"></td>${t === 'CAMION' ? '' : `<td><input type="tel" data-k="c" aria-label="Celular" value="${esc(x.c)}" ${dis} maxlength="12"></td>`}<td style="text-align:center"><input type="checkbox" data-k="a" aria-label="Activo" ${x.a ? 'checked' : ''} ${dis} style="width:20px;height:20px"></td>${ed ? '<td><button class="btn mini" data-b>Quitar</button></td>' : ''}</tr>`;
  m.innerHTML = `<div class="aviso inf">Solo los activos aparecen en las listas de Despacho del día. Si alguien deja de trabajar, desmárcalo: sus rutas anteriores no cambian.</div>${ed ? '<div class="botones" style="margin:0"><button class="btn pri" id="eg">Guardar cambios</button><span id="es" class="chico" aria-live="polite"></span></div>' : ''}<div class="dosc eqs">${EQ.map(([t, n, h]) => `<section class="caja"><div class="titc"><h2>${n}</h2>${ed ? `<button class="btn mini" data-mas="${t}">Agregar</button>` : ''}</div><div class="tw"><table><thead><tr><th>${h}</th>${t === 'CAMION' ? '' : '<th>Celular</th>'}<th>Activo</th>${ed ? '<th></th>' : ''}</tr></thead><tbody data-t="${t}">${ord(t).map(x => fl(x, t, h)).join('')}</tbody></table></div></section>`).join('')}</div>`;
  if (!ed) return; const falta = () => { $('es').textContent = 'Hay cambios sin guardar.'; }; m.oninput = e => { if (vista === 'eq' && e.target.closest('.eqs')) falta(); };
  m.querySelectorAll('[data-mas]').forEach(b => b.onclick = () => { const t = b.dataset.mas, q = m.querySelector(`[data-t=${t}]`); q.insertAdjacentHTML('afterbegin', fl({ n: '', c: '', a: true }, t, 'Nombre')); q.querySelector('input').focus(); });
  m.querySelectorAll('tbody').forEach(q => q.onclick = e => { if (e.target.closest('[data-b]')) { e.target.closest('tr').remove(); falta(); } });
  $('eg').onclick = async e => {
    const L = [...m.querySelectorAll('[data-t]')].flatMap(q => [...q.rows].map(r => ({ t: q.dataset.t, n: r.querySelector('[data-k=n]').value.trim().toUpperCase(), c: (r.querySelector('[data-k=c]') || { value: '' }).value.replace(/\D/g, ''), a: r.querySelector('[data-k=a]').checked }))).filter(x => x.n);
    const mal = L.find(x => x.c && !/^9\d{8}$/.test(x.c)), rep = L.find((x, i) => L.findIndex(y => y.t === x.t && y.n === x.n) !== i); if (mal || rep) { $('es').textContent = mal ? `Revisa el celular de ${mal.n}: son 9 dígitos y empieza con 9.` : `${rep.n} está repetido.`; return; }
    e.target.disabled = true; $('es').textContent = 'Guardando…'; const r = await api({ a: 'equipoGuardar', filas: L }); if (r.ok) I.equipo = r.equipo; if (vista !== 'eq') return; if (r.ok) verEq(); else e.target.disabled = false; $('es').textContent = r.ok ? 'Guardado.' : r.error;
  };
}

// ================= Horarios =================
const HC = [['cliente', 'Cliente'], ['direccion', 'Local (palabras de la dirección)'], ['dias', 'Días que recibe'], ['desde', 'Desde'], ['hasta', 'Hasta'], ['corte_desde', 'No atiende desde'], ['corte_hasta', 'No atiende hasta'], ['espera', 'Espera (min)'], ['nota', 'Nota para el chofer']];
function verHor() {
  titulo('Horarios de clientes'); const ed = I.edita, H = I.hor;
  m.innerHTML = `<div class="aviso inf">Estos horarios ordenan las paradas y avisan cuando un camión llegaría tarde. Vale para todo cliente cuyo nombre contenga lo escrito; con el local vacío, para todos sus locales.</div>
  ${ed ? `<section class="caja"><h2>Subir desde Excel</h2><p class="sub">Usa el formato "Horarios de clientes". Se suman a los que ya están; si el cliente y el local se repiten, vale lo del Excel.</p><label class="btn">Subir Excel de horarios<input type="file" id="hf" accept=".xlsx,.xlsm" hidden></label><div id="hr" aria-live="polite"></div></section>` : ''}
  <section class="caja"><div class="tw"><table style="min-width:1150px"><thead><tr>${HC.map(h => `<th>${h[1]}</th>`).join('')}${ed ? '<th></th>' : ''}</tr></thead><tbody id="hb"></tbody></table></div>${ed ? '<div class="botones"><button class="btn" id="hn">Agregar horario</button><button class="btn pri" id="hg">Guardar horarios</button><span id="hs" class="chico" aria-live="polite"></span></div>' : ''}</section>`;
  const fl = h => `<tr>${HC.map(([k, t]) => ed ? `<td style="padding:5px"><input type="text" data-k="${k}" aria-label="${t}" value="${esc(h[k])}" style="min-width:${{ cliente: 170, direccion: 170, dias: 130, nota: 240 }[k] || 72}px"></td>` : `<td>${esc(h[k])}</td>`).join('')}${ed ? '<td style="padding:5px"><button class="btn mini" data-b>Quitar</button></td>' : ''}</tr>`;
  $('hb').innerHTML = H.map(fl).join(''); if (!ed) return; $('hb').onclick = e => { if (e.target.closest('[data-b]')) e.target.closest('tr').remove(); };
  $('hn').onclick = () => { $('hb').insertAdjacentHTML('afterbegin', fl({})); $('hb').querySelector('input').focus(); };
  const leer = () => [...$('hb').rows].map(r => Object.fromEntries([...r.querySelectorAll('input')].map(i => [i.dataset.k, i.value.trim()]))).filter(h => h.cliente);
  $('hf').onchange = async e => {
    const f = e.target.files[0]; if (!f) return; const di = (t, c = '') => { $('hr').innerHTML = `<div class="aviso ${c}" style="margin-top:12px">${t}</div>`; }; di('Leyendo…');
    try {
      await lib(); const w = XLSX.read(await f.arrayBuffer()), H = w.SheetNames.map(n => Dia.horariosDeHoja(XLSX.utils.sheet_to_json(w.Sheets[n], { header: 1, raw: true, defval: '', blankrows: true }))).filter(Boolean);
      if (!H.length) return di('Este archivo no tiene el formato de horarios.', 'mal');
      const B = H.flatMap(h => h.L), M = H.flatMap(h => h.mal), r = Dia.juntarHorarios(leer(), B); if (r.L.length > 500) return di('Son demasiados horarios: el máximo es 500.', 'mal');
      $('hb').innerHTML = r.L.map(fl).join(''); $('hs').textContent = r.nuevos + r.cambian ? 'Falta guardar.' : '';
      di(`${B.length ? `<b>${nn(r.nuevos, 'horario nuevo', 'horarios nuevos')}, ${nn(r.cambian, 'cambia', 'cambian')} y ${nn(r.iguales, 'sigue igual', 'siguen iguales')}.</b>${r.nuevos + r.cambian ? ' Revisa la tabla y toca "Guardar horarios".' : ''}` : 'No hay ninguna fila con horario para agregar.'}${M.length ? `<br><b>${nn(M.length, 'fila no se agregó', 'filas no se agregaron')}:</b><br>${M.slice(0, 15).map(x => `Fila ${x.fila}, ${esc(x.c)}: ${esc(x.t)}.`).join('<br>')}${M.length > 15 ? '<br>…' : ''}` : ''}`, M.length ? 'mal' : 'inf');
    } catch (x) { di('No se pudo leer el archivo. Ciérralo en Excel y vuelve a intentarlo.', 'mal'); } finally { e.target.value = ''; }
  };
  $('hg').onclick = async e => {
    const L = leer(), mal = L.find(h => ['desde', 'hasta', 'corte_desde', 'corte_hasta'].some(k => h[k] && (!/^\d{1,2}(:[0-5]\d)?$/.test(h[k]) || Dia.hora(h[k]) >= 24)) || h.espera && !/^\d{1,3}$/.test(h.espera));
    if (mal) { $('hs').textContent = `Revisa ${mal.cliente}: las horas van como 8:00 o 14:30.`; return; } e.target.disabled = true; $('hs').textContent = 'Guardando…'; const r = await api({ a: 'horariosGuardar', filas: L }); e.target.disabled = false; if (r.ok) I.hor = L; $('hs').textContent = r.ok ? 'Guardado.' : r.error;
  };
}

// ================= Guía =================
function verGuia() {
  titulo('Paso a paso');
  m.innerHTML = `<section class="caja"><h2>La tarde anterior</h2><ol class="guia"><li><b>Pedidos.</b> Exporta del sistema los reportes de despacho y súbelos juntos, sin modificarlos. Lo que quedó pendiente o reprogramado ya aparece solo.</li><li><b>Camiones.</b> Elige en las listas el chofer, el camión y los auxiliares de cada unidad que sale. Luego toca "Proponer rutas".</li><li><b>Rutas.</b> Compara hasta 3 formas de repartir: toca una para verla en el mapa y, si te conviene, "Usar la opción". Revisa los avisos. Puedes filtrar por chofer o vendedor, pasar una parada a otro camión, cambiar el orden o dejarla pendiente. Se guarda solo.</li><li><b>Enviar.</b> Publica para los choferes e imprime las hojas para la carga de la noche.</li></ol></section>
  <section class="caja"><h2>El día del despacho</h2><ol class="guia"><li><b>En la mañana,</b> en Enviar, copia la imagen y el texto de la programación y pégalos en el grupo.</li><li><b>Durante el día,</b> en Avance y cierre, marca cada documento según avisen los choferes. En lo que no se entregó, elige el motivo.</li><li><b>Para el avance,</b> copia la imagen y el texto del parte. Llevan la hora y los estados de ese momento.</li><li><b>Al terminar,</b> cambia el parte a "Cierre", envíalo al grupo y toca "Cerrar y archivar".</li></ol></section>
  <section class="caja"><h2>Para tener en cuenta</h2><ol class="guia"><li>Varias personas pueden marcar el avance a la vez. Si dos cambian las rutas al mismo tiempo, la página avisa y muestra la última versión.</li><li>Un día cerrado se puede reabrir para corregirlo.</li><li>El enlace de esta página es la llave de acceso: no lo compartas en el grupo.</li></ol></section>`;
}

(async () => {
  if (PRUEBA) { document.title = 'PRUEBA: Rutas de Despacho'; $('cab').insertAdjacentHTML('beforebegin', '<div class="aviso inf" style="margin-top:12px"><b>Entorno de prueba.</b> Usa los pedidos reales, pero nada llega a la página normal, a los choferes ni al histórico. Tus ensayos quedan en esta pestaña hasta que la cierres. <button class="btn mini" id="cero">Empezar de nuevo</button></div>'); $('cero').onclick = () => { if (confirm('¿Borrar tus ensayos y volver a los datos reales?')) { sucio = false; Ensayo.borrar(); location.reload(); } }; }
  if (!V) { titulo('Rutas de Despacho'); $('pie').textContent = ''; aviso('Abre esta página con el enlace de despacho.', 'mal'); return; }
  if (PRUEBA && !window.Ensayo) { titulo('Rutas de Despacho'); $('pie').textContent = ''; aviso('No cargó el entorno de prueba. Recarga la página.', 'mal'); return; } // nunca seguir hacia los datos reales
  const r = await api({ a: 'rutasInicio' }); if (!r.ok) { titulo('Rutas de Despacho'); $('pie').textContent = ''; aviso(r.error, 'mal'); return; }
  I = r; if (PRUEBA) Ensayo.dias().forEach(indice); const a = listos().filter(d => d.e === 'cerrado'); $('pie').textContent = a.length ? `${a.length} días archivados. Último: ${ddmm(a[a.length - 1].f)}.` : 'Aún no hay días archivados.'; if (!I.edita) $('pie').textContent += ' Solo consulta.'; nav(); verDia();
})();
