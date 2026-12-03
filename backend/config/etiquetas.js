const PDFDocument = require('pdfkit');
const QRCode = require('qrcode');

// Etiqueta de envio hecha con los datos del pedido (destinatario, direccion, telefono, contenido).
// Formatos:
//   '10x15' → una etiqueta por pagina de 10 x 15 cm (impresoras de etiquetas termicas)
//   'carta' → 4 etiquetas por hoja carta, con guias para recortar (impresora normal)

// Medidas base de la etiqueta (10 x 15 cm en puntos). Todo se dibuja en estas medidas y se escala si hace falta.
const W = 283.46;
const H = 425.2;
const M = 16;

const VERDE = '#0f3c27';
const VERDE_CLARO = '#6c9d83';
const GRIS = '#444444';

// Fuente estandar del PDF (Latin-1): conserva tildes y la ñ; se quita lo que no existe en ella (emojis, comillas tipograficas)
const limpiar = (t) => String(t ?? '')
  .replace(/[\u2018\u2019]/g, "'").replace(/[\u201C\u201D]/g, '"')
  .replace(/[\u2013\u2014]/g, '-').replace(/\u2026/g, '...')
  .replace(/[^\x20-\x7E\xA0-\xFF]/g, ' ')
  .replace(/\s+/g, ' ').trim();

const FORMATOS = { '10x15': true, carta: true };

// Dibuja UNA etiqueta con origen en (0,0) y medidas W x H
const dibujarEtiqueta = (doc, p, qr) => {
  const ancho = W - 2 * M;

  // Encabezado
  doc.rect(0, 0, W, 46).fill(VERDE);
  doc.fillColor('#ffffff').font('Helvetica-Bold').fontSize(15).text('YERBATERAS', M, 16, { characterSpacing: 2, lineBreak: false });
  doc.fillColor('#9dbfa9').font('Helvetica').fontSize(6.5).text('PEDIDO', W - M - 110, 10, { width: 110, align: 'right', lineBreak: false });
  doc.fillColor('#ffffff').font('Helvetica-Bold').fontSize(11).text(limpiar(p.numero_pedido), W - M - 130, 21, { width: 130, align: 'right', lineBreak: false });

  // Destinatario (lo mas grande: es lo que lee quien reparte)
  let y = 58;
  doc.fillColor(VERDE_CLARO).font('Helvetica-Bold').fontSize(7).text('DESTINATARIO', M, y, { characterSpacing: 1, lineBreak: false });
  y += 12;
  doc.fillColor('#000000').font('Helvetica-Bold').fontSize(18).text(limpiar(p.nombre_cliente) || 'SIN NOMBRE', M, y, { width: ancho, height: 46, ellipsis: true });
  y = doc.y + 4;
  doc.fillColor('#000000').font('Helvetica').fontSize(12.5).text(limpiar(p.direccion_envio) || 'SIN DIRECCION', M, y, { width: ancho, height: 54, ellipsis: true });
  y = doc.y + 4;
  const lugar = [limpiar(p.ciudad_envio), limpiar(p.departamento_envio)].filter(Boolean).join(' - ');
  doc.font('Helvetica-Bold').fontSize(14).text(lugar.toUpperCase(), M, y, { width: ancho, height: 36, ellipsis: true });
  y = doc.y + 4;
  doc.font('Helvetica-Bold').fontSize(14).text(`Tel: ${limpiar(p.telefono_cliente) || '-'}`, M, y, { width: ancho, lineBreak: false });
  y = doc.y + 6;

  if (p.notas_cliente) {
    const nota = `Nota: ${limpiar(p.notas_cliente)}`;
    const alto = Math.min(doc.font('Helvetica').fontSize(8.5).heightOfString(nota, { width: ancho - 10 }), 34) + 8;
    doc.rect(M, y, ancho, alto).lineWidth(0.6).strokeColor('#c6a15b').stroke();
    doc.fillColor('#99631f').font('Helvetica').fontSize(8.5).text(nota, M + 5, y + 4, { width: ancho - 10, height: 34, ellipsis: true });
    y += alto + 6;
  }

  // Zona inferior fija: remitente + QR
  const zonaY = H - M - 78;
  doc.moveTo(M, zonaY - 8).lineTo(W - M, zonaY - 8).lineWidth(0.6).dash(3, { space: 3 }).strokeColor('#bbbbbb').stroke().undash();

  // Contenido (entre el destinatario y la zona inferior)
  const hueco = zonaY - 14 - y;
  if (hueco > 26) {
    const items = p.items || [];
    const unidades = items.reduce((t, i) => t + Number(i.cantidad || 0), 0);
    doc.fillColor(VERDE_CLARO).font('Helvetica-Bold').fontSize(7)
      .text(`CONTENIDO (${unidades} ${unidades === 1 ? 'UNIDAD' : 'UNIDADES'})`, M, y, { characterSpacing: 1, lineBreak: false });
    const lineas = items.map(i => `${i.cantidad} x ${limpiar(i.nombre_producto)}`);
    doc.fillColor(GRIS).font('Helvetica').fontSize(8.5)
      .text(lineas.join('\n') || '-', M, y + 11, { width: ancho, height: hueco - 12, ellipsis: true });
  }

  // Remitente + referencia (izquierda) y QR del numero de pedido (derecha)
  const anchoTexto = ancho - 76;
  let ry = zonaY;
  doc.fillColor(VERDE_CLARO).font('Helvetica-Bold').fontSize(7).text('REMITENTE', M, ry, { characterSpacing: 1, lineBreak: false });
  ry += 11;
  const remitente = [p.remitente?.nombre, p.remitente?.direccion, p.remitente?.ciudad, p.remitente?.telefono ? `Tel: ${p.remitente.telefono}` : '']
    .map(limpiar).filter(Boolean).join('\n');
  doc.fillColor(GRIS).font('Helvetica').fontSize(8).text(remitente || 'Yerbateras', M, ry, { width: anchoTexto, height: 40, ellipsis: true });

  const fecha = new Date(p.creado_en).toLocaleDateString('es-CO', { timeZone: 'America/Bogota' });
  const guia = p.numero_guia ? `Guia: ${[limpiar(p.transportadora), limpiar(p.numero_guia)].filter(Boolean).join(' ')}` : null;
  doc.fillColor('#000000').font('Helvetica-Bold').fontSize(8).text(guia || `Pedido del ${fecha}`, M, H - M - 12, { width: anchoTexto, lineBreak: false, ellipsis: true });

  doc.image(qr, W - M - 66, zonaY, { width: 66, height: 66 });
  doc.fillColor('#000000').font('Helvetica-Bold').fontSize(6.5).text('PAGADO', W - M - 66, zonaY + 69, { width: 66, align: 'center', lineBreak: false });
};

// pedidos: [{ numero_pedido, nombre_cliente, direccion_envio, ciudad_envio, departamento_envio, telefono_cliente,
//             notas_cliente, numero_guia, transportadora, creado_en, items:[{cantidad,nombre_producto}], remitente:{...} }]
// Devuelve un Buffer con el PDF.
const generarEtiquetasPDF = async (pedidos, formato = '10x15') => {
  if (!FORMATOS[formato]) formato = '10x15';
  const qrs = await Promise.all(pedidos.map(p => QRCode.toBuffer(String(p.numero_pedido), { margin: 0, width: 240, errorCorrectionLevel: 'M' })));

  const doc = new PDFDocument({ autoFirstPage: false, margin: 0, info: { Title: `Etiquetas de envio (${pedidos.length})`, Author: 'Yerbateras' } });
  const trozos = [];
  doc.on('data', (t) => trozos.push(t));
  const terminado = new Promise((ok, mal) => { doc.on('end', () => ok(Buffer.concat(trozos))); doc.on('error', mal); });

  if (formato === '10x15') {
    pedidos.forEach((p, i) => {
      doc.addPage({ size: [W, H], margin: 0 });
      dibujarEtiqueta(doc, p, qrs[i]);
    });
  } else {
    // Carta: 2 x 2 etiquetas por hoja
    const PW = 612, PH = 792, cw = PW / 2, ch = PH / 2;
    const k = Math.min(cw / W, ch / H) * 0.97;
    pedidos.forEach((p, i) => {
      const pos = i % 4;
      if (pos === 0) {
        doc.addPage({ size: 'LETTER', margin: 0 });
        // lineas para recortar
        doc.save().lineWidth(0.4).dash(4, { space: 4 }).strokeColor('#cccccc')
          .moveTo(cw, 0).lineTo(cw, PH).stroke().moveTo(0, ch).lineTo(PW, ch).stroke().undash().restore();
      }
      const x = (pos % 2) * cw + (cw - W * k) / 2;
      const y = Math.floor(pos / 2) * ch + (ch - H * k) / 2;
      doc.save();
      doc.translate(x, y).scale(k);
      doc.rect(0, 0, W, H).clip();
      dibujarEtiqueta(doc, p, qrs[i]);
      doc.restore();
    });
  }

  if (!pedidos.length) doc.addPage({ size: [W, H], margin: 0 });
  doc.end();
  return terminado;
};

module.exports = { generarEtiquetasPDF, FORMATOS };
