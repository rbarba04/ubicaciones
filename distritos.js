/* Contorno de los distritos de Lima y Callao (distritos.json, ver pruebas/distritos.py).
   Cada distrito lleva su color por dentro de su límite, así dos vecinos nunca se tapan.
   nombre(n): cómo mostrar el distrito. Devuelve resaltar(distrito o lista) para destacar uno o varios; vacío los muestra todos. */
function distritosMapa(mp, nombre) {
  'use strict';
  const nz = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().replace(/^CERCADO DE LIMA$/, 'LIMA').trim();
  const datos = fetch('distritos.json?v=2').then(r => r.json()).then(j => { j.features.forEach(f => { f.properties.k = nz(f.properties.n); f.properties.t = nombre(f.properties.n); }); return j; });
  let gl = null, capa = null, van = window.verDistritos !== false, sel = [];
  const uno = (si, no, base) => sel.length ? ['case', ['in', ['get', 'k'], ['literal', sel]], si, no] : base;
  const aplicar = () => {
    if (gl) {
      ['dis-f', 'dis-l', 'dis-t'].forEach(i => gl.setLayoutProperty(i, 'visibility', van ? 'visible' : 'none'));
      if (gl.getLayer('label_other')) gl.setLayoutProperty('label_other', 'visibility', van ? 'none' : 'visible');
      gl.setPaintProperty('dis-f', 'fill-opacity', uno(.2, .04, .12)); gl.setPaintProperty('dis-l', 'line-opacity', uno(1, .4, .95)); gl.setPaintProperty('dis-t', 'text-opacity', uno(1, .5, 1));
    } else if (capa) {
      if (van) capa.addTo(mp); else mp.removeLayer(capa);
      capa.setStyle(f => { const s = !sel.length || sel.includes(f.properties.k); return { color: f.properties.c, weight: s ? 2.5 : 1, opacity: s ? .95 : .4, fillOpacity: sel.length ? (s ? .2 : .04) : .12 }; });
    }
  };
  // Con el fondo nuevo: van debajo de los nombres de calles. Con el fondo simple: capa normal bajo los puntos.
  const enGL = async () => {
    const j = await datos, m = mp.fondoGL, a = (m.getStyle().layers.find(l => l.type === 'symbol') || {}).id;
    m.addSource('dis', { type: 'geojson', data: j, tolerance: .2 });
    const ancho = k => ['interpolate', ['linear'], ['zoom'], 8, k, 11, 2.5 * k, 14, 4 * k];
    m.addLayer({ id: 'dis-f', type: 'fill', source: 'dis', filter: ['!=', ['geometry-type'], 'Point'], paint: { 'fill-color': ['get', 'c'], 'fill-antialias': false } }, a);
    m.addLayer({ id: 'dis-l', type: 'line', source: 'dis', filter: ['!=', ['geometry-type'], 'Point'], layout: { 'line-join': 'round' }, paint: { 'line-color': ['get', 'c'], 'line-width': ancho(1), 'line-offset': ancho(.5) } }, a);
    m.addLayer({ id: 'dis-t', type: 'symbol', source: 'dis', minzoom: 9.5, filter: ['==', ['geometry-type'], 'Point'], layout: { 'text-field': ['get', 't'], 'text-font': ['Noto Sans Bold'], 'text-size': ['interpolate', ['linear'], ['zoom'], 10, 10, 13, 15], 'text-max-width': 7, 'text-padding': 1 }, paint: { 'text-color': ['get', 'c'], 'text-halo-color': '#ffffff', 'text-halo-width': 2 } });
    gl = m; aplicar();
  };
  const simple = async () => {
    const j = await datos; if (capa) return; mp.createPane('distritos').style.zIndex = 350; mp.getPane('distritos').style.pointerEvents = 'none';
    capa = L.geoJSON({ type: 'FeatureCollection', features: j.features.filter(f => f.geometry.type !== 'Point') }, { pane: 'distritos', renderer: L.canvas({ pane: 'distritos' }), interactive: false }); aplicar();
  };
  const err = e => console.warn('Distritos:', e);
  if (mp.fondoGL) enGL().catch(err); else if (mp.fondoSimple) simple().catch(err);
  else { mp.once('fondogl', () => enGL().catch(err)); mp.once('fondosimple', () => simple().catch(err)); }
  const K = L.Control.extend({ options: { position: 'topright' }, onAdd() {
    const b = L.DomUtil.create('button', ''); b.type = 'button';
    b.style.cssText = 'font:600 14px system-ui,sans-serif;min-height:40px;padding:8px 12px;border:1px solid #c5ccd5;border-radius:10px;background:#fff;color:#1c2430;cursor:pointer;box-shadow:0 1px 4px rgba(0,0,0,.25)';
    const p = () => { b.textContent = van ? 'Ocultar distritos' : 'Ver distritos'; }; p();
    L.DomEvent.disableClickPropagation(b); b.onclick = () => { window.verDistritos = van = !van; p(); aplicar(); }; return b;
  } });
  mp.addControl(new K());
  const resaltar = z => { sel = [].concat(z || []).map(nz).filter(Boolean); aplicar(); };
  // revisar(puntos): marca en p.f los que caen fuera del distrito inscrito (p.z): { en: distrito real, m: metros hasta el inscrito }.
  resaltar.revisar = async L0 => {
    const D = {}; (await datos).features.forEach(f => { if (f.geometry.type !== 'Point') D[f.properties.k] = { k: f.properties.k, t: f.properties.t, r: f.geometry.coordinates.flat() }; });
    const dentro = (x, y, R) => { let k = false; R.forEach(r => { for (let i = 1; i < r.length; i++) { const a = r[i - 1], b = r[i]; if ((a[1] > y) !== (b[1] > y) && x < (b[0] - a[0]) * (y - a[1]) / (b[1] - a[1]) + a[0]) k = !k; } }); return k; };
    const metros = (x, y, R) => { const K = 111320, C = K * Math.cos(y * Math.PI / 180); let m = Infinity; R.forEach(r => { for (let i = 1; i < r.length; i++) { const a = (r[i - 1][0] - x) * C, b = (r[i - 1][1] - y) * K, u = (r[i][0] - x) * C - a, v = (r[i][1] - y) * K - b, l = u * u + v * v, t = l ? Math.max(0, Math.min(1, -(a * u + b * v) / l)) : 0; m = Math.min(m, Math.hypot(a + t * u, b + t * v)); } }); return Math.round(m); };
    L0.forEach(p => {
      if (p.lat === '' || p.lat == null || !p.z) return;
      const x = +p.lng, y = +p.lat, s = D[nz(p.z)]; if (s && dentro(x, y, s.r)) return;
      const e = Object.values(D).find(d => d !== s && dentro(x, y, d.r)); if (s || e) p.f = { en: e ? e.t : '', k: e ? e.k : '', m: s ? metros(x, y, s.r) : null };
    });
  };
  resaltar.clave = nz;
  return resaltar;
}
