/* Genera un .xlsx sin librerías, con el mismo formato que los Excel del dashboard de ventas (Cartera).
   hojas = [{ n: nombre, an: [anchos], A: [[celdas]] }]; la primera fila es el encabezado.
   Celda: texto, número, null, { v, s: 2 } fecha (número de serie), { v, s: 3 } importe, { v, url } enlace. */
function libroExcel(hojas) {
  'use strict';
  const X = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>', M = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main', O = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships', P = 'http://schemas.openxmlformats.org/package/2006/';
  const esc = s => String(s).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  const col = i => { let s = ''; for (i++; i > 0; i = (i - 1 - (i - 1) % 26) / 26) s = String.fromCharCode(65 + (i - 1) % 26) + s; return s; };
  const F = [], pon = (n, t) => F.push([n, new TextEncoder().encode(t)]), rel = (id, tipo, t, x) => `<Relationship Id="${id}" Type="${O}/${tipo}" Target="${esc(t)}"${x ? ' TargetMode="External"' : ''}/>`;
  const ov = (p, t) => `<Override PartName="${p}" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.${t}+xml"/>`;
  pon('[Content_Types].xml', `${X}<Types xmlns="${P}content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>${ov('/xl/workbook.xml', 'sheet.main')}${hojas.map((h, i) => ov(`/xl/worksheets/sheet${i + 1}.xml`, 'worksheet')).join('')}${ov('/xl/styles.xml', 'styles')}</Types>`);
  pon('_rels/.rels', `${X}<Relationships xmlns="${P}relationships">${rel('rId1', 'officeDocument', 'xl/workbook.xml')}</Relationships>`);
  // La ventana va con posición y tamaño: sin eso, algún Excel abre el archivo y no dibuja la hoja.
  pon('xl/workbook.xml', `${X}<workbook xmlns="${M}" xmlns:r="${O}"><bookViews><workbookView xWindow="0" yWindow="0" windowWidth="24000" windowHeight="12000" activeTab="0"/></bookViews><sheets>${hojas.map((h, i) => `<sheet name="${esc(h.n)}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets></workbook>`);
  pon('xl/_rels/workbook.xml.rels', `${X}<Relationships xmlns="${P}relationships">${hojas.map((h, i) => rel('rId' + (i + 1), 'worksheet', `worksheets/sheet${i + 1}.xml`)).join('')}${rel('rId' + (hojas.length + 1), 'styles', 'styles.xml')}</Relationships>`);
  const fu = x => `<font>${x}<name val="Calibri"/></font>`, xf = (n, f, r) => `<xf numFmtId="${n}" fontId="${f}" fillId="${r}" borderId="0" xfId="0"${n ? ' applyNumberFormat="1"' : ''}${f ? ' applyFont="1"' : ''}${r ? ' applyFill="1" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf>' : '/>'}`;
  pon('xl/styles.xml', `${X}<styleSheet xmlns="${M}"><numFmts count="1"><numFmt numFmtId="164" formatCode="dd/mm/yyyy"/></numFmts><fonts count="3">${fu('<sz val="11"/>')}${fu('<b/><sz val="11"/><color rgb="FFFFFFFF"/>')}${fu('<u/><sz val="11"/><color rgb="FF1F63C4"/>')}</fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF1F3A5F"/></patternFill></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="5">${xf(0, 0, 0)}${xf(0, 1, 2)}${xf(164, 0, 0)}${xf(4, 0, 0)}${xf(0, 2, 0)}</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`);
  hojas.forEach((h, i) => {
    const L = [], fin = col(h.A[0].length - 1) + h.A.length;
    const filas = h.A.map((f, r) => `<row r="${r + 1}"${r ? '' : ' ht="32" customHeight="1"'}>${f.map((c, k) => {
      if (c == null || c === '') return '';
      const ref = col(k) + (r + 1), o = typeof c === 'object' ? c : { v: c }; if (o.url) L.push([ref, o.url]);
      const s = !r ? 1 : o.url ? 4 : o.s || 0, a = s ? ` s="${s}"` : '';
      return typeof o.v === 'number' && isFinite(o.v) ? `<c r="${ref}"${a}><v>${o.v}</v></c>` : `<c r="${ref}"${a} t="inlineStr"><is><t xml:space="preserve">${esc(o.v)}</t></is></c>`;
    }).join('')}</row>`).join('');
    pon(`xl/worksheets/sheet${i + 1}.xml`, `${X}<worksheet xmlns="${M}" xmlns:r="${O}"><dimension ref="A1:${fin}"/><sheetViews><sheetView${i ? '' : ' tabSelected="1"'} workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/><selection pane="bottomLeft" activeCell="A2" sqref="A2"/></sheetView></sheetViews><cols>${h.an.map((w, k) => `<col min="${k + 1}" max="${k + 1}" width="${w}" customWidth="1"/>`).join('')}</cols><sheetData>${filas}</sheetData><autoFilter ref="A1:${fin}"/>${L.length ? `<hyperlinks>${L.map((x, k) => `<hyperlink ref="${x[0]}" r:id="rId${k + 1}"/>`).join('')}</hyperlinks>` : ''}</worksheet>`);
    if (L.length) pon(`xl/worksheets/_rels/sheet${i + 1}.xml.rels`, `${X}<Relationships xmlns="${P}relationships">${L.map((x, k) => rel('rId' + (k + 1), 'hyperlink', x[1], true)).join('')}</Relationships>`);
  });
  // ZIP sin comprimir.
  const T = Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xEDB88320 ^ n >>> 1 : n >>> 1; return n >>> 0; });
  const crc = b => { let c = -1; for (let i = 0; i < b.length; i++) c = T[(c ^ b[i]) & 255] ^ c >>> 8; return ~c >>> 0; }, u2 = n => [n & 255, n >> 8 & 255], u4 = n => [...u2(n), ...u2(n >>> 16)];
  const partes = [], cen = []; let pos = 0, tc = 0;
  F.forEach(([n, d]) => {
    const nm = new TextEncoder().encode(n), com = [20, 0, 0, 0, 0, 0, 0, 0, 0x21, 0x58, ...u4(crc(d)), ...u4(d.length), ...u4(d.length), ...u2(nm.length), 0, 0];
    const l = new Uint8Array([0x50, 0x4b, 3, 4, ...com, ...nm]), c = new Uint8Array([0x50, 0x4b, 1, 2, 20, 0, ...com, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, ...u4(pos), ...nm]);
    partes.push(l, d); cen.push(c); pos += l.length + d.length; tc += c.length;
  });
  return new Blob([...partes, ...cen, new Uint8Array([0x50, 0x4b, 5, 6, 0, 0, 0, 0, ...u2(F.length), ...u2(F.length), ...u4(tc), ...u4(pos), 0, 0])], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
}
