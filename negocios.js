/** Negocios de Overture Maps por cuadros de 0.02 grados: solo se bajan los que se ven. */
const NEG = {};
function negociosCerca(mp, g, color) {
  let vivo = true; mp.on('unload', () => { vivo = false; });
  g.addSource('neg', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
  g.addLayer({ id: 'neg-p', type: 'circle', source: 'neg', minzoom: 16, paint: { 'circle-radius': 3, 'circle-color': color, 'circle-stroke-color': '#fff', 'circle-stroke-width': 1 } }, 'highway-name-path');
  g.addLayer({ id: 'neg-t', type: 'symbol', source: 'neg', minzoom: 16, layout: { 'text-field': ['get', 'n'], 'text-font': ['Noto Sans Regular'], 'text-size': 11, 'text-variable-anchor': ['top', 'bottom', 'left', 'right'], 'text-radial-offset': .45, 'text-justify': 'auto', 'text-max-width': 8, 'text-padding': 4, 'symbol-sort-key': ['get', 'o'] }, paint: { 'text-color': color, 'text-halo-color': '#fff', 'text-halo-width': 1.2 } }, 'highway-name-path'); // debajo de las calles: sus nombres tienen prioridad
  mp.attributionControl.addAttribution('Overture Maps');
  let hay = '';
  const ver = async () => {
    if (mp.getZoom() < 17) return;
    const b = mp.getBounds(), c = x => Math.floor(x / .02), ks = [];
    for (let x = c(b.getWest()); x <= c(b.getEast()); x++) for (let y = c(b.getSouth()); y <= c(b.getNorth()); y++) ks.push(x + '_' + y);
    if (ks.join() === hay || ks.length > 12) return; hay = ks.join();
    const L0 = await Promise.all(ks.map(k => NEG[k] || (NEG[k] = fetch('negocios/' + k + '.json').then(q => q.ok ? q.json() : []).catch(() => { delete NEG[k]; hay = ''; return []; }))));
    if (vivo && (hay === ks.join() || !hay)) g.getSource('neg').setData({ type: 'FeatureCollection', features: L0.flat().map((n, i) => ({ type: 'Feature', properties: { n: n[0], o: i }, geometry: { type: 'Point', coordinates: [n[1], n[2]] } })) });
  };
  mp.on('moveend', ver); ver();
}
/** De cerca se ven los edificios y los negocios con nombre: ayudan a reconocer el lugar. */
function negociosMapa(mp, color, tocar) {
  mp.once('fondogl', () => {
    const g = mp.fondoGL;
    try {
      g.setLayerZoomRange('building', 13, 24); g.setPaintProperty('building', 'fill-color', '#e2ddd6'); g.setPaintProperty('building', 'fill-outline-color', '#b9b1a6');
      g.setFilter('poi_r1', ['all', ['==', ['geometry-type'], 'Point'], ['has', 'name']]); g.setLayoutProperty('poi_r1', 'text-font', ['Noto Sans Regular']); g.setPaintProperty('poi_r1', 'text-color', color);
      negociosCerca(mp, g, color);
      // Tocar un punto muestra su nombre (varios si están juntos). Los clientes tienen su propio aviso.
      if (tocar) mp.on('click', e => {
        if (e.sourceTarget !== mp) return;
        const q = g.project([e.latlng.lng, e.latlng.lat]), F = g.queryRenderedFeatures([[q.x - 7, q.y - 7], [q.x + 7, q.y + 7]], { layers: ['neg-p'] }), t = [...new Set(F.map(x => x.properties.n))].slice(0, 8);
        if (!t.length) return;
        const d = document.createElement('div'); t.forEach(n => { const p = document.createElement('div'); p.textContent = n; d.append(p); });
        L.popup().setLatLng(e.latlng).setContent(d).openOn(mp);
      });
    } catch (e) { console.warn('Detalle del mapa:', e); }
  });
}
