/* Botón de pantalla completa para un mapa Leaflet. Si el navegador no lo permite (iPhone), lo agranda dentro de la página. */
function pantallaCompleta(mp, zona) { // zona: lo que se agranda (por defecto, solo el mapa)
  'use strict';
  const c = zona || mp.getContainer(), K = L.Control.extend({ options: { position: 'topright' }, onAdd() {
    const b = L.DomUtil.create('button', ''); b.type = 'button';
    b.style.cssText = 'font:600 14px system-ui,sans-serif;min-height:40px;padding:8px 12px;border:1px solid #c5ccd5;border-radius:10px;background:#fff;color:#1c2430;cursor:pointer;box-shadow:0 1px 4px rgba(0,0,0,.25)';
    const nativa = () => document.fullscreenElement === c, lleno = () => nativa() || c.classList.contains('lleno');
    const pinta = () => { b.textContent = lleno() ? 'Salir de pantalla completa' : 'Pantalla completa'; setTimeout(() => mp.invalidateSize(), 80); };
    const css = si => { c.classList.toggle('lleno', si); c.style.cssText = si ? 'position:fixed;inset:0;width:100%;height:100%;max-width:none;max-height:none;margin:0;background:#f4f5f7;border-radius:0;z-index:9999' : ''; pinta(); };
    L.DomEvent.disableClickPropagation(b);
    b.onclick = async () => {
      if (nativa()) return document.exitFullscreen();
      if (lleno()) return css(false);
      try { await c.requestFullscreen(); } catch (e) { css(true); }
    };
    document.addEventListener('fullscreenchange', pinta);
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && c.classList.contains('lleno')) css(false); });
    pinta(); return b;
  } });
  mp.addControl(new K());
}
