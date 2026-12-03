import api from '../services/api';

// Descarga el PDF de las etiquetas de envio de uno o varios pedidos.
// ids: ["uuid", ...]  ·  formato: '10x15' (impresora de etiquetas) | 'carta' (4 por hoja)  ·  nombre: nombre del archivo si es uno solo
export async function descargarEtiquetas(ids, formato = '10x15', nombre = 'etiqueta') {
  try {
    const uno = ids.length === 1;
    const { data } = await api.get(uno ? `/admin/pedidos/${ids[0]}/etiqueta` : '/admin/pedidos/etiquetas', {
      params: uno ? { formato } : { ids: ids.join(','), formato },
      responseType: 'blob',
    });
    const url = URL.createObjectURL(new Blob([data], { type: 'application/pdf' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `${uno ? nombre : `etiquetas-${ids.length}`}.pdf`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 15000);
  } catch (err) {
    // Con responseType "blob" el mensaje de error del servidor llega dentro de un Blob
    let mensaje = 'No se pudo generar la etiqueta';
    try { mensaje = JSON.parse(await err.response.data.text()).mensaje || mensaje; } catch { /* sin detalle */ }
    throw new Error(mensaje);
  }
}
