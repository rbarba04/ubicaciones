/* Fondo del mapa con colores parecidos a Google Maps (OpenFreeMap, sin clave).
   Si el equipo no puede dibujarlo, o tarda o falla, usa el mapa de siempre. */
function fondoMapa(mp) {
  'use strict';
  let g, listo = false, cambiado = false;
  const simple = () => {
    if (listo || cambiado) return; cambiado = true;
    try { if (g) mp.removeLayer(g); } catch (e) { /* no llegó a dibujarse */ }
    mp.fondoSimple = true; mp.fire('fondosimple');
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { attribution: '© OpenStreetMap', maxZoom: 19 }).addTo(mp);
  };
  mp.on('unload', () => { cambiado = true; });
  mp.setMaxZoom(19);
  try {
    g = L.maplibreGL({ style: 'estilo.json?v=1', attributionControl: false }).addTo(mp);
    mp.attributionControl.addAttribution('OpenFreeMap © OpenMapTiles © OpenStreetMap');
    g.getMaplibreMap().once('load', () => { listo = true; if (cambiado) return; mp.fondoGL = g.getMaplibreMap(); mp.fire('fondogl'); });
    setTimeout(simple, 15000);
  } catch (e) { simple(); }
}
