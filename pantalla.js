/* Botón de pantalla completa para un mapa Leaflet. zona: lo que se agranda (por defecto, solo el mapa).
   Primero llena la página con la zona y luego pide pantalla completa para la página entera;
   si el navegador no lo permite (iPhone), queda llenando la página. */
function pantallaCompleta(mp, zona) {
  'use strict';
  const c = zona || mp.getContainer(), raiz = document.documentElement; let desde = 0, antes = '';
  const K = L.Control.extend({ options: { position: 'topright' }, onAdd() {
    const b = L.DomUtil.create('button', ''); b.type = 'button';
    b.style.cssText = 'font:600 14px system-ui,sans-serif;min-height:40px;padding:8px 12px;border:1px solid #c5ccd5;border-radius:10px;background:#fff;color:#1c2430;cursor:pointer;box-shadow:0 1px 4px rgba(0,0,0,.25)';
    const lleno = () => c.classList.contains('lleno');
    const pinta = () => { b.textContent = lleno() ? 'Salir de pantalla completa' : 'Pantalla completa'; setTimeout(() => { if (mp._mapPane) mp.invalidateSize(); }, 80); };
    const poner = si => {
      if (si === lleno()) return pinta();
      // Se guarda el estilo previo: Leaflet pone ahí la posición del mapa y sin ella se sale de su recuadro.
      if (si) antes = c.style.cssText;
      c.classList.toggle('lleno', si);
      c.style.cssText = si ? 'position:fixed;inset:0;width:100%;height:100%;max-width:none;max-height:none;margin:0;background:#f4f5f7;border-radius:0;z-index:9999' : antes;
      pinta();
    };
    const salir = () => { poner(false); if (document.fullscreenElement) document.exitFullscreen(); };
    L.DomEvent.disableClickPropagation(b);
    b.onclick = () => {
      if (lleno()) return salir();
      poner(true); desde = Date.now();
      try { const p = raiz.requestFullscreen && raiz.requestFullscreen(); if (p) p.catch(() => {}); } catch (e) { /* queda llenando la página */ }
    };
    // Al salir con Esc vuelve a su sitio; si el navegador la rechaza al instante, sigue llenando la página.
    document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement && lleno() && Date.now() - desde > 1000) poner(false); else pinta(); });
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && lleno()) salir(); });
    pinta(); return b;
  } });
  mp.addControl(new K());
}
