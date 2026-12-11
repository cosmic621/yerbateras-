import { useEffect, useState } from 'react';
import { X, Printer, Truck, Archive, ArchiveRestore, Copy, ExternalLink } from 'lucide-react';
import api from '../../services/api';
import Swal from 'sweetalert2';
import { BADGE, NOMBRE_ESTADO, PAGADOS } from '../../utils/transportadoras';
import { descargarEtiquetas } from '../../utils/etiquetas';

const cop = (n) => `$${Number(n || 0).toLocaleString('es-CO')}`;
const fecha = (d) => (d ? new Date(d).toLocaleString('es-CO', { dateStyle: 'medium', timeStyle: 'short' }) : '—');

const Seccion = ({ titulo, children }) => (
  <section style={{ marginTop:18 }}>
    <h3 style={{ margin:'0 0 6px', fontFamily:'var(--font-marca)', fontSize:'0.78rem', fontWeight:'bold', color:'#2f6549', letterSpacing:'0.06em', textTransform:'uppercase' }}>{titulo}</h3>
    {children}
  </section>
);
const Fila = ({ k, v }) => (
  <div style={{ display:'flex', gap:12, padding:'3px 0', fontFamily:'var(--font-marca)', fontSize:'0.9rem', color:'#0f3c27' }}>
    <span style={{ width:130, flexShrink:0, color:'#6c9d83' }}>{k}</span><span style={{ flex:1, wordBreak:'break-word' }}>{v || '—'}</span>
  </div>
);
const btn = { display:'inline-flex', alignItems:'center', gap:6, padding:'8px 14px', border:'1px solid #c6a15b', background:'white', color:'#8a6a2a', fontFamily:'var(--font-marca)', fontSize:'0.85rem', fontWeight:'bold', cursor:'pointer' };

// Resumen completo de un pedido: cliente, envio, guia, productos, totales, pago y linea de tiempo.
export default function PedidoDetalle({ id, onClose, onEditar, onArchivar, onCambio }) {
  const [d, setD] = useState(null);
  const [error, setError] = useState(false);
  const [formato, setFormato] = useState('10x15');
  const [generando, setGenerando] = useState(false);

  useEffect(() => {
    let vivo = true;
    setD(null); setError(false);
    api.get(`/admin/pedidos/${id}`).then(r => { if (vivo) setD(r.data); }).catch(() => { if (vivo) setError(true); });
    return () => { vivo = false; };
  }, [id]);

  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const p = d?.pedido;
  const puedeEtiqueta = p && PAGADOS.includes(p.estado);

  const etiqueta = async () => {
    setGenerando(true);
    try { await descargarEtiquetas([p.id], formato, `etiqueta-${p.numero_pedido}`); onCambio(); }
    catch (err) { Swal.fire({ icon: 'error', title: 'No se pudo generar', text: err.message, confirmButtonColor: '#0f3c27' }); }
    finally { setGenerando(false); }
  };

  const copiarSeguimiento = async () => {
    const enlace = `${window.location.origin}/pedido?numero=${encodeURIComponent(p.numero_pedido)}&email=${encodeURIComponent(p.email_cliente || '')}`;
    try { await navigator.clipboard.writeText(enlace); Swal.fire({ icon: 'success', title: 'Enlace copiado', timer: 1200, showConfirmButton: false, toast: true, position: 'top-end' }); }
    catch { Swal.fire({ title: 'Enlace de seguimiento', text: enlace, confirmButtonColor: '#0f3c27' }); }
  };

  const b = p ? (BADGE[p.estado] || BADGE.pendiente) : null;

  return (
    <div onClick={onClose} style={{ position:'fixed', inset:0, background:'rgba(0,0,0,.5)', zIndex:90, display:'flex', justifyContent:'center', padding:'2rem 1rem', overflowY:'auto' }}>
      <div role="dialog" aria-modal="true" aria-label="Detalle del pedido" onClick={e => e.stopPropagation()} style={{ background:'white', width:'100%', maxWidth:720, height:'fit-content' }}>
        <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', padding:'16px 20px', background:'#0f3c27' }}>
          <div>
            <p style={{ margin:0, fontFamily:'monospace', fontSize:'1.1rem', fontWeight:'bold', color:'#f6f3eb' }}>{p ? p.numero_pedido : 'Pedido'}</p>
            {p && <p style={{ margin:0, fontFamily:'var(--font-marca)', fontSize:'0.8rem', color:'#9dbfa9' }}>Hecho el {fecha(p.creado_en)}{p.archivado ? ' · En el historial' : ''}</p>}
          </div>
          <div style={{ display:'flex', alignItems:'center', gap:12 }}>
            {p && <span style={{ background:b.bg, color:b.color, fontFamily:'var(--font-marca)', fontSize:'0.78rem', fontWeight:'bold', padding:'4px 10px', borderRadius:3 }}>{NOMBRE_ESTADO[p.estado]}</span>}
            <button onClick={onClose} aria-label="Cerrar" style={{ background:'none', border:'none', cursor:'pointer', color:'#9dbfa9' }}><X size={18} /></button>
          </div>
        </div>

        <div style={{ padding:'6px 20px 22px' }}>
          {error && <p style={{ fontFamily:'var(--font-marca)', color:'#b91c1c', padding:'1rem 0' }}>No se pudo cargar el pedido.</p>}
          {!d && !error && <p style={{ fontFamily:'var(--font-marca)', color:'#6c9d83', padding:'1rem 0' }}>Cargando...</p>}

          {p && (
            <>
              <div style={{ display:'flex', gap:8, flexWrap:'wrap', marginTop:14, alignItems:'center' }}>
                {puedeEtiqueta && (
                  <span style={{ display:'inline-flex', gap:0 }}>
                    <button onClick={etiqueta} disabled={generando} style={btn}><Printer size={15} /> {generando ? 'Generando…' : 'Descargar etiqueta'}</button>
                    <select aria-label="Formato de la etiqueta" value={formato} onChange={e => setFormato(e.target.value)}
                      style={{ border:'1px solid #c6a15b', borderLeft:'none', background:'white', color:'#8a6a2a', fontFamily:'var(--font-marca)', fontSize:'0.8rem', padding:'0 6px' }}>
                      <option value="10x15">10×15 cm</option>
                      <option value="carta">Carta (4 por hoja)</option>
                    </select>
                  </span>
                )}
                <button onClick={() => onEditar(p)} style={btn}><Truck size={15} /> Actualizar envío</button>
                {['entregado', 'cancelado', 'pendiente'].includes(p.estado) && (
                  <button onClick={() => onArchivar(p, !p.archivado)} style={btn}>
                    {p.archivado ? <><ArchiveRestore size={15} /> Restaurar</> : <><Archive size={15} /> Archivar</>}
                  </button>
                )}
                {p.email_cliente && <button onClick={copiarSeguimiento} style={btn}><Copy size={15} /> Copiar enlace de seguimiento</button>}
              </div>

              <Seccion titulo="Cliente">
                <Fila k="Nombre" v={p.cliente} /><Fila k="Correo" v={p.email} /><Fila k="Teléfono" v={p.telefono} />
              </Seccion>

              <Seccion titulo="Envío">
                <Fila k="Dirección" v={p.direccion_envio} />
                <Fila k="Ciudad" v={[p.ciudad_envio, p.departamento_envio].filter(Boolean).join(', ')} />
                {p.notas_cliente && <Fila k="Nota del cliente" v={p.notas_cliente} />}
                <Fila k="Transportadora" v={p.transportadora} />
                <Fila k="Número de guía" v={p.numero_guia && <b style={{ fontFamily:'monospace', letterSpacing:'0.03em' }}>{p.numero_guia}</b>} />
                {p.url_rastreo && <Fila k="Rastreo" v={<a href={p.url_rastreo} target="_blank" rel="noopener noreferrer" style={{ color:'#1d4ed8' }}>Abrir en la transportadora <ExternalLink size={12} style={{ verticalAlign:'-1px' }} /></a>} />}
                <Fila k="Enviado el" v={p.enviado_en ? fecha(p.enviado_en) : null} />
                <Fila k="Entregado el" v={p.entregado_en ? fecha(p.entregado_en) : null} />
                <Fila k="Etiqueta" v={p.etiqueta_generada_en ? `Descargada el ${fecha(p.etiqueta_generada_en)}` : 'Aún no descargada'} />
              </Seccion>

              <Seccion titulo="Productos">
                <table style={{ width:'100%', borderCollapse:'collapse', fontFamily:'var(--font-marca)', fontSize:'0.9rem', color:'#0f3c27' }}>
                  <tbody>
                    {d.items.map((i, k) => (
                      <tr key={k} style={{ borderBottom:'1px solid #f6f3eb' }}>
                        <td style={{ padding:'6px 0' }}>{i.nombre_producto}</td>
                        <td style={{ padding:'6px 8px', textAlign:'center', color:'#6c9d83' }}>× {i.cantidad}</td>
                        <td style={{ padding:'6px 0', textAlign:'right' }}>{cop(i.subtotal)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <div style={{ marginTop:8, fontFamily:'var(--font-marca)', fontSize:'0.9rem', color:'#0f3c27' }}>
                  <div style={{ display:'flex', justifyContent:'space-between' }}><span>Subtotal</span><span>{cop(p.subtotal)}</span></div>
                  {Number(p.descuento) > 0 && <div style={{ display:'flex', justifyContent:'space-between', color:'#2f6549' }}><span>{p.descuento_auto_pct ? `Descuento por compra (${Number(p.descuento_auto_pct)}%)` : `Descuento${p.cupon_codigo ? ` (cupón ${p.cupon_codigo})` : ''}`}</span><span>−{cop(p.descuento)}</span></div>}
                  <div style={{ display:'flex', justifyContent:'space-between' }}><span>Envío</span><span>{Number(p.costo_envio) > 0 ? cop(p.costo_envio) : 'Gratis'}</span></div>
                  <div style={{ display:'flex', justifyContent:'space-between', fontWeight:'bold', fontSize:'1.05rem', marginTop:4, paddingTop:6, borderTop:'1px solid #ebe7dc' }}><span>Total</span><span>{cop(p.total)}</span></div>
                </div>
              </Seccion>

              <Seccion titulo="Pago">
                <Fila k="Método" v={p.metodo_pago} />
                <Fila k="Referencia Wompi" v={p.wompi_reference && <code style={{ fontSize:'0.8rem' }}>{p.wompi_reference}</code>} />
                <Fila k="Transacción" v={p.wompi_transaction_id && <code style={{ fontSize:'0.8rem' }}>{p.wompi_transaction_id}</code>} />
              </Seccion>

              {p.notas_admin && <Seccion titulo="Nota interna"><p style={{ margin:0, fontFamily:'var(--font-marca)', fontSize:'0.9rem', color:'#0f3c27', whiteSpace:'pre-wrap' }}>{p.notas_admin}</p></Seccion>}

              <Seccion titulo="Historial del pedido">
                <ol style={{ listStyle:'none', margin:0, padding:0 }}>
                  {d.historial.map((h, k) => (
                    <li key={k} style={{ display:'flex', gap:10, alignItems:'baseline', padding:'3px 0', fontFamily:'var(--font-marca)', fontSize:'0.9rem', color:'#0f3c27' }}>
                      <span aria-hidden="true" style={{ width:8, height:8, borderRadius:'50%', background:(BADGE[h.estado] || BADGE.pendiente).color, flexShrink:0 }} />
                      <b style={{ width:100 }}>{NOMBRE_ESTADO[h.estado] || h.estado}</b><span style={{ color:'#6c9d83' }}>{fecha(h.creado_en)}</span>
                    </li>
                  ))}
                </ol>
              </Seccion>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
