import { useCallback, useEffect, useRef, useState } from 'react';
import { Search, Printer, Archive, ArchiveRestore, Eye, Truck, Sparkles, ChevronLeft, ChevronRight, X } from 'lucide-react';
import AdminSidebar from '../../components/admin/AdminSidebar';
import PedidoDetalle from '../../components/admin/PedidoDetalle';
import PedidoEnvioModal from '../../components/admin/PedidoEnvioModal';
import api from '../../services/api';
import Swal from 'sweetalert2';
import { BADGE, NOMBRE_ESTADO, PAGADOS } from '../../utils/transportadoras';
import { descargarEtiquetas } from '../../utils/etiquetas';
import useEsMovil from '../../hooks/useEsMovil';

const S = {
  h1:    { fontFamily:'var(--font-marca)', fontSize:'1.4rem', fontWeight:'bold', color:'#0f3c27', margin:0 },
  th:    { fontFamily:'var(--font-marca)', fontSize:'0.72rem', fontWeight:'bold', color:'#2f6549', letterSpacing:'0.06em', textTransform:'uppercase', padding:'10px 12px', textAlign:'left', background:'#fbfaf6', borderBottom:'1px solid #ebe7dc', whiteSpace:'nowrap' },
  td:    { fontFamily:'var(--font-marca)', fontSize:'0.84rem', color:'#0f3c27', padding:'10px 12px', borderBottom:'1px solid #f6f3eb', verticalAlign:'top' },
  campo: { fontFamily:'var(--font-marca)', fontSize:'0.88rem', border:'1px solid #dcd8c9', padding:'8px 12px', color:'#0f3c27', background:'#fbfaf6', borderRadius:4, outline:'none' },
  mini:  { fontFamily:'var(--font-marca)', fontSize:'0.76rem', fontWeight:'bold', padding:'4px 9px', border:'1px solid #c6a15b', color:'#8a6a2a', background:'white', cursor:'pointer', borderRadius:4, display:'inline-flex', alignItems:'center', gap:4, whiteSpace:'nowrap' },
  prim:  { fontFamily:'var(--font-marca)', fontSize:'0.82rem', fontWeight:'bold', padding:'7px 13px', border:'none', color:'white', background:'#0f3c27', cursor:'pointer', borderRadius:4, display:'inline-flex', alignItems:'center', gap:6 },
};

const FILTROS = {
  activos:   [['', 'Todos'], ['por_despachar', 'Por despachar', 'por_despachar'], ['enviado', 'En camino', 'en_camino'], ['pendiente', 'Sin pagar', 'sin_pagar'], ['entregado', 'Entregados'], ['cancelado', 'Cancelados']],
  historial: [['', 'Todos'], ['entregado', 'Entregados'], ['cancelado', 'Cancelados'], ['pendiente', 'Sin pagar']],
};

const fechaCorta = (d) => new Date(d).toLocaleDateString('es-CO', { day: 'numeric', month: 'short', year: '2-digit' });

export default function AdminPedidos() {
  const movil = useEsMovil();
  const [vista, setVista] = useState('activos');
  const [estado, setEstado] = useState('');
  const [q, setQ] = useState('');
  const [busqueda, setBusqueda] = useState('');          // q con retraso: no se consulta en cada tecla
  const [desde, setDesde] = useState('');
  const [hasta, setHasta] = useState('');
  const [page, setPage] = useState(1);
  const [datos, setDatos] = useState({ pedidos: [], total: 0, paginas: 1, contadores: {}, autoarchivo_dias: 7 });
  const [cargando, setCargando] = useState(true);
  const [sel, setSel] = useState([]);
  const [formato, setFormato] = useState('10x15');
  const [detalleId, setDetalleId] = useState(null);
  const [editando, setEditando] = useState(null);
  const [menuLimpiar, setMenuLimpiar] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const pedido = useRef(0);

  useEffect(() => { const t = setTimeout(() => { setBusqueda(q.trim()); setPage(1); }, 350); return () => clearTimeout(t); }, [q]);

  const cargar = useCallback(() => {
    const n = ++pedido.current;
    setCargando(true);
    const params = { vista, page, limit: 25 };
    if (estado) params.estado = estado;
    if (busqueda) params.q = busqueda;
    if (desde) params.desde = desde;
    if (hasta) params.hasta = hasta;
    return api.get('/admin/pedidos', { params })
      .then(r => { if (n === pedido.current) setDatos(r.data); })
      .catch(() => { if (n === pedido.current) Swal.fire({ icon: 'error', title: 'No se pudieron cargar los pedidos', confirmButtonColor: '#0f3c27' }); })
      .finally(() => { if (n === pedido.current) setCargando(false); });
  }, [vista, estado, busqueda, desde, hasta, page]);

  useEffect(() => { cargar(); }, [cargar]);
  useEffect(() => { setSel([]); }, [vista, estado, busqueda, desde, hasta, page]);

  const cambiarVista = (v) => { setVista(v); setEstado(''); setPage(1); };
  const filtrar = (fn) => (e) => { fn(e.target.value); setPage(1); };
  const toast = (title, icon = 'success') => Swal.fire({ icon, title, timer: 2200, showConfirmButton: false, toast: true, position: 'top-end' });

  const { pedidos, contadores: c } = datos;
  const idsPagina = pedidos.map(p => p.id);
  const todosMarcados = idsPagina.length > 0 && idsPagina.every(i => sel.includes(i));
  const alternar = (id) => setSel(s => (s.includes(id) ? s.filter(x => x !== id) : [...s, id]));
  const seleccionados = pedidos.filter(p => sel.includes(p.id));
  const conEtiqueta = seleccionados.filter(p => PAGADOS.includes(p.estado));

  const etiquetas = async (ids, nombre) => {
    setOcupado(true);
    try { await descargarEtiquetas(ids, formato, nombre); cargar(); }
    catch (err) { Swal.fire({ icon: 'error', title: 'No se pudo generar', text: err.message, confirmButtonColor: '#0f3c27' }); }
    finally { setOcupado(false); }
  };

  const archivar = async (ids, archivarSi = true) => {
    try {
      const { data } = await api.post('/admin/pedidos/archivar', { ids, archivar: archivarSi });
      toast(`${data.afectados} pedido${data.afectados === 1 ? '' : 's'} ${archivarSi ? 'archivado' : 'restaurado'}${data.afectados === 1 ? '' : 's'}`);
      if (data.omitidos) Swal.fire({ icon: 'info', title: `${data.omitidos} no se archivó`, text: 'Solo se archivan pedidos entregados, cancelados o sin pagar. Los que están en proceso siguen en “Por atender”.', confirmButtonColor: '#0f3c27' });
      setSel([]); setDetalleId(null); cargar();
    } catch (err) { Swal.fire({ icon: 'error', title: 'Error', text: err.response?.data?.mensaje || 'No se pudo completar', confirmButtonColor: '#0f3c27' }); }
  };

  const limpiar = async (modo) => {
    setMenuLimpiar(false);
    const texto = modo === 'entregados'
      ? 'Se moverán al historial todos los pedidos entregados.'
      : 'Se moverán al historial los pedidos cancelados y los que llevan más de 3 días sin pagarse.';
    const r = await Swal.fire({ icon: 'question', title: '¿Limpiar la lista?', text: `${texto} No se borra nada: podrás buscarlos y verlos en el Historial.`, showCancelButton: true, confirmButtonText: 'Sí, mover al historial', cancelButtonText: 'Cancelar', confirmButtonColor: '#0f3c27' });
    if (!r.isConfirmed) return;
    try {
      const { data } = await api.post('/admin/pedidos/archivar', { modo });
      toast(data.afectados ? `${data.afectados} pedido${data.afectados === 1 ? '' : 's'} al historial` : 'No había pedidos para mover', data.afectados ? 'success' : 'info');
      cargar();
    } catch (err) { Swal.fire({ icon: 'error', title: 'Error', text: err.response?.data?.mensaje || 'No se pudo completar', confirmButtonColor: '#0f3c27' }); }
  };

  const configurarAuto = async () => {
    setMenuLimpiar(false);
    const { value } = await Swal.fire({
      title: 'Archivo automático', input: 'number', inputValue: datos.autoarchivo_dias, inputAttributes: { min: 0, max: 365, step: 1 },
      html: 'Los pedidos <b>entregados</b> o <b>cancelados</b> pasan solos al Historial después de estos días. Escribe <b>0</b> para archivarlos solo a mano.',
      showCancelButton: true, confirmButtonText: 'Guardar', cancelButtonText: 'Cancelar', confirmButtonColor: '#0f3c27',
      inputValidator: (v) => (v === '' || !Number.isInteger(Number(v)) || Number(v) < 0 || Number(v) > 365 ? 'Escribe un número entre 0 y 365' : undefined),
    });
    if (value === undefined) return;
    try { await api.put('/admin/pedidos/config', { autoarchivar_dias: Number(value) }); toast('Guardado'); cargar(); }
    catch (err) { Swal.fire({ icon: 'error', title: 'Error', text: err.response?.data?.mensaje || 'No se pudo guardar', confirmButtonColor: '#0f3c27' }); }
  };

  const alGuardarEnvio = (data) => {
    setEditando(null);
    const msg = { enviado: `Pedido actualizado · correo enviado al cliente`, sin_email: 'Pedido actualizado · el cliente no tiene correo registrado' }[data.correo] || 'Pedido actualizado';
    toast(msg, data.correo === 'sin_email' ? 'info' : 'success');
    cargar();
  };

  const filtros = FILTROS[vista];
  const hayFiltros = !!(estado || busqueda || desde || hasta);
  const chip = (activo) => ({ fontFamily:'var(--font-marca)', fontSize:'0.82rem', padding:'6px 12px', border:`1px solid ${activo ? '#0f3c27' : '#dcd8c9'}`, background: activo ? '#0f3c27' : 'white', color: activo ? 'white' : '#0f3c27', cursor:'pointer', borderRadius:16 });
  const tab = (activo) => ({ fontFamily:'var(--font-marca)', fontSize:'1rem', padding:'10px 18px', border:'none', borderBottom:`3px solid ${activo ? '#c6a15b' : 'transparent'}`, background:'none', color: activo ? '#0f3c27' : '#6c9d83', fontWeight: activo ? 'bold' : 'normal', cursor:'pointer' });

  return (
    <AdminSidebar>
      <div style={{ maxWidth: 1280 }}>
        <div style={{ display:'flex', alignItems:'center', justifyContent:'space-between', flexWrap:'wrap', gap:12, marginBottom:8 }}>
          <h1 style={S.h1}>Pedidos</h1>
          <div style={{ position:'relative' }}>
            <button onClick={() => setMenuLimpiar(m => !m)} style={S.mini} aria-haspopup="menu" aria-expanded={menuLimpiar}><Sparkles size={14} /> Limpiar y archivar</button>
            {menuLimpiar && (
              <div role="menu" style={{ position:'absolute', right:0, top:'110%', zIndex:20, background:'white', border:'1px solid #ebe7dc', boxShadow:'0 8px 24px rgba(0,0,0,.12)', minWidth:290 }}>
                {[['Archivar los pedidos entregados', () => limpiar('entregados')], ['Archivar cancelados y sin pagar (+3 días)', () => limpiar('sin_pagar')], [`Archivo automático: ${datos.autoarchivo_dias ? `a los ${datos.autoarchivo_dias} días` : 'apagado'}…`, configurarAuto]].map(([t, fn]) => (
                  <button key={t} role="menuitem" onClick={fn} style={{ display:'block', width:'100%', textAlign:'left', padding:'10px 14px', border:'none', borderBottom:'1px solid #f6f3eb', background:'white', cursor:'pointer', fontFamily:'var(--font-marca)', fontSize:'0.88rem', color:'#0f3c27' }}>{t}</button>
                ))}
              </div>
            )}
          </div>
        </div>
        <p style={{ margin:'0 0 14px', fontFamily:'var(--font-marca)', fontSize:'0.85rem', color:'#6c9d83' }}>
          Los pedidos terminados pasan al Historial (no se borran): ahí los puedes buscar por número de pedido, guía, nombre o correo y ver todo el resumen.
        </p>

        <div role="tablist" style={{ display:'flex', borderBottom:'1px solid #ebe7dc', marginBottom:14 }}>
          <button role="tab" aria-selected={vista === 'activos'} onClick={() => cambiarVista('activos')} style={tab(vista === 'activos')}>Por atender {c.activos != null && <span style={{ color:'#9dbfa9' }}>({c.activos})</span>}</button>
          <button role="tab" aria-selected={vista === 'historial'} onClick={() => cambiarVista('historial')} style={tab(vista === 'historial')}>Historial {c.historial != null && <span style={{ color:'#9dbfa9' }}>({c.historial})</span>}</button>
        </div>

        {/* Búsqueda y filtros */}
        <div style={{ display:'flex', gap:10, flexWrap:'wrap', alignItems:'center', marginBottom:10 }}>
          <div style={{ position:'relative', flex:'1 1 320px', maxWidth:480 }}>
            <Search size={15} style={{ position:'absolute', left:11, top:11, color:'#9dbfa9' }} />
            <input type="search" value={q} onChange={e => setQ(e.target.value)} aria-label="Buscar pedidos" placeholder="Buscar por N° de pedido, guía, nombre, correo, teléfono o ciudad"
              style={{ ...S.campo, width:'100%', paddingLeft:34, boxSizing:'border-box' }} />
          </div>
          <label style={{ fontFamily:'var(--font-marca)', fontSize:'0.8rem', color:'#6c9d83', display:'flex', alignItems:'center', gap:6, flex: movil ? '1 1 140px' : undefined }}>Desde <input type="date" value={desde} onChange={filtrar(setDesde)} style={{ ...S.campo, flex:1, minWidth:0 }} /></label>
          <label style={{ fontFamily:'var(--font-marca)', fontSize:'0.8rem', color:'#6c9d83', display:'flex', alignItems:'center', gap:6, flex: movil ? '1 1 140px' : undefined }}>Hasta <input type="date" value={hasta} onChange={filtrar(setHasta)} style={{ ...S.campo, flex:1, minWidth:0 }} /></label>
          {hayFiltros && <button onClick={() => { setQ(''); setBusqueda(''); setEstado(''); setDesde(''); setHasta(''); setPage(1); }} style={{ ...S.mini, borderColor:'#dcd8c9', color:'#6c9d83' }}><X size={12} /> Quitar filtros</button>}
        </div>
        <div style={{ display:'flex', gap:8, flexWrap:'wrap', marginBottom:14 }}>
          {filtros.map(([valor, nombre, cont]) => (
            <button key={valor || 'todos'} onClick={() => { setEstado(valor); setPage(1); }} style={chip(estado === valor)} aria-pressed={estado === valor}>
              {nombre}{cont && c[cont] != null ? ` (${c[cont]})` : ''}
            </button>
          ))}
        </div>

        {/* Acciones sobre lo seleccionado */}
        {sel.length > 0 && (
          <div role="region" aria-label="Acciones para los pedidos seleccionados" style={{ display:'flex', gap:10, flexWrap:'wrap', alignItems:'center', padding:'10px 14px', background:'#f1f6f2', border:'1px solid #cfe0d4', marginBottom:12, ...(movil ? { position:'sticky', bottom:8, zIndex:15, boxShadow:'0 4px 18px rgba(0,0,0,.18)' } : {}) }}>
            <b style={{ fontFamily:'var(--font-marca)', fontSize:'0.9rem', color:'#214f39' }}>{sel.length} seleccionado{sel.length === 1 ? '' : 's'}</b>
            <button disabled={ocupado || !conEtiqueta.length} onClick={() => etiquetas(conEtiqueta.map(p => p.id), `etiqueta-${conEtiqueta[0]?.numero_pedido}`)} style={{ ...S.prim, opacity: conEtiqueta.length ? 1 : .5 }}>
              <Printer size={14} /> {ocupado ? 'Generando…' : `Descargar etiquetas (${conEtiqueta.length})`}
            </button>
            <select aria-label="Formato de las etiquetas" value={formato} onChange={e => setFormato(e.target.value)} style={S.campo}>
              <option value="10x15">Etiqueta 10×15 cm</option><option value="carta">Hoja carta (4 por hoja)</option>
            </select>
            {vista === 'activos'
              ? <button onClick={() => archivar(sel, true)} style={S.mini}><Archive size={13} /> Archivar</button>
              : <button onClick={() => archivar(sel, false)} style={S.mini}><ArchiveRestore size={13} /> Restaurar</button>}
            {conEtiqueta.length < sel.length && <span style={{ fontFamily:'var(--font-marca)', fontSize:'0.78rem', color:'#99631f' }}>{sel.length - conEtiqueta.length} sin pagar: no llevan etiqueta</span>}
            <button onClick={() => setSel([])} style={{ ...S.mini, borderColor:'transparent', color:'#6c9d83' }}>Quitar selección</button>
          </div>
        )}

        {movil ? (
          /* Celular: una tarjeta por pedido, con los botones grandes */
          <div aria-busy={cargando} style={{ opacity: cargando ? .6 : 1, transition:'opacity .15s' }}>
            {pedidos.map((p) => {
              const b = BADGE[p.estado] || BADGE.pendiente;
              const marcado = sel.includes(p.id);
              const pagado = PAGADOS.includes(p.estado);
              const boton = { ...S.mini, padding:'9px 13px', fontSize:'0.85rem', flex:'1 1 auto', justifyContent:'center' };
              return (
                <article key={p.id} style={{ background: marcado ? '#f1f6f2' : 'white', border:'1px solid #ebe7dc', padding:'12px 14px', marginBottom:12 }}>
                  <div style={{ display:'flex', alignItems:'center', gap:10 }}>
                    <input type="checkbox" aria-label={`Seleccionar ${p.numero_pedido}`} checked={marcado} onChange={() => alternar(p.id)} />
                    <button onClick={() => setDetalleId(p.id)} style={{ background:'none', border:'none', padding:0, cursor:'pointer', fontFamily:'monospace', fontWeight:'bold', color:'#2f6549', fontSize:'0.95rem', textDecoration:'underline', minHeight:0 }}>{p.numero_pedido}</button>
                    <span style={{ marginLeft:'auto', background:b.bg, color:b.color, fontSize:'0.76rem', fontWeight:'bold', padding:'4px 9px', borderRadius:3 }}>{NOMBRE_ESTADO[p.estado] || p.estado}</span>
                  </div>
                  <div style={{ display:'flex', justifyContent:'space-between', alignItems:'baseline', margin:'8px 0 2px', fontFamily:'var(--font-marca)', color:'#0f3c27' }}>
                    <span style={{ fontSize:'1.02rem' }}>{p.cliente || '—'}</span>
                    <b style={{ fontSize:'1.05rem' }}>${Number(p.total).toLocaleString('es-CO')}</b>
                  </div>
                  <div style={{ fontFamily:'var(--font-marca)', fontSize:'0.82rem', color:'#6c9d83' }}>
                    {fechaCorta(p.creado_en)}{p.telefono && <> · <a href={`tel:${p.telefono}`} style={{ color:'#2f6549' }}>{p.telefono}</a></>}
                  </div>
                  {p.direccion_envio && <div style={{ fontFamily:'var(--font-marca)', fontSize:'0.85rem', color:'#0f3c27', marginTop:6 }}>{p.direccion_envio}<span style={{ color:'#6c9d83' }}> · {[p.ciudad_envio, p.departamento_envio].filter(Boolean).join(', ')}</span></div>}
                  {p.notas_cliente && <div style={{ fontFamily:'var(--font-marca)', fontSize:'0.8rem', color:'#99631f', marginTop:3 }}>Nota: {p.notas_cliente}</div>}
                  {p.resumen_items && <div style={{ fontFamily:'var(--font-marca)', fontSize:'0.82rem', color:'#2f6549', marginTop:6 }}>{p.resumen_items}</div>}
                  {p.numero_guia && <div style={{ marginTop:6, fontFamily:'var(--font-marca)', fontSize:'0.82rem', color:'#c2410c' }}>🚚 {p.transportadora ? `${p.transportadora} · ` : ''}<b style={{ fontFamily:'monospace' }}>{p.numero_guia}</b></div>}
                  {p.etiqueta_generada_en && <div style={{ color:'#2f6549', fontSize:'0.75rem', marginTop:4, fontFamily:'var(--font-marca)' }}>✓ etiqueta descargada</div>}
                  <div style={{ display:'flex', gap:8, flexWrap:'wrap', marginTop:12 }}>
                    <button onClick={() => setDetalleId(p.id)} style={boton} aria-label={`Ver ${p.numero_pedido}`}><Eye size={14} /> Ver</button>
                    {pagado && <button onClick={() => etiquetas([p.id], `etiqueta-${p.numero_pedido}`)} disabled={ocupado} style={boton} aria-label={`Etiqueta de ${p.numero_pedido}`}><Printer size={14} /> Etiqueta</button>}
                    <button onClick={() => setEditando(p)} style={{ ...boton, ...(['pagado', 'preparando'].includes(p.estado) ? { background:'#0f3c27', color:'white', borderColor:'#0f3c27' } : {}) }}
                      aria-label={`${['pagado', 'preparando'].includes(p.estado) ? 'Despachar' : 'Cambiar estado de'} ${p.numero_pedido}`}><Truck size={14} /> {['pagado', 'preparando'].includes(p.estado) ? 'Despachar' : 'Estado'}</button>
                    {['entregado', 'cancelado', 'pendiente'].includes(p.estado) && (
                      <button onClick={() => archivar([p.id], vista === 'activos')} style={{ ...boton, borderColor:'#dcd8c9', color:'#6c9d83' }} aria-label={`${vista === 'activos' ? 'Archivar' : 'Restaurar'} ${p.numero_pedido}`}>
                        {vista === 'activos' ? <><Archive size={14} /> Archivar</> : <><ArchiveRestore size={14} /> Restaurar</>}
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
            {!cargando && pedidos.length === 0 && (
              <p style={{ fontFamily:'var(--font-marca)', textAlign:'center', color:'#9dbfa9', padding:'2.5rem 1rem' }}>
                {hayFiltros ? 'No encontramos pedidos con esa búsqueda o filtro.' : vista === 'activos' ? 'No hay pedidos por atender. 🌿' : 'Aún no hay pedidos en el historial.'}
              </p>
            )}
          </div>
        ) : (
        <div style={{ overflowX:'auto', border:'1px solid #ebe7dc', background:'white', opacity: cargando ? .6 : 1, transition:'opacity .15s' }} aria-busy={cargando}>
          <table style={{ width:'100%', minWidth:1020, borderCollapse:'collapse' }}>
            <thead>
              <tr>
                <th style={{ ...S.th, width:34 }}><input type="checkbox" aria-label="Seleccionar todos los de esta página" checked={todosMarcados} onChange={() => setSel(todosMarcados ? [] : idsPagina)} /></th>
                {['Pedido', 'Cliente', 'Enviar a', 'Productos', 'Total', 'Estado', 'Acciones'].map(h => <th key={h} style={S.th}>{h}</th>)}
              </tr>
            </thead>
            <tbody>
              {pedidos.map((p) => {
                const b = BADGE[p.estado] || BADGE.pendiente;
                const marcado = sel.includes(p.id);
                const pagado = PAGADOS.includes(p.estado);
                return (
                  <tr key={p.id} style={{ background: marcado ? '#f1f6f2' : 'white' }}>
                    <td style={S.td}><input type="checkbox" aria-label={`Seleccionar ${p.numero_pedido}`} checked={marcado} onChange={() => alternar(p.id)} /></td>
                    <td style={S.td}>
                      <button onClick={() => setDetalleId(p.id)} style={{ background:'none', border:'none', padding:0, cursor:'pointer', fontFamily:'monospace', fontWeight:'bold', color:'#2f6549', fontSize:'0.84rem', textDecoration:'underline' }}>{p.numero_pedido}</button>
                      <div style={{ color:'#9dbfa9', fontSize:'0.75rem' }}>{fechaCorta(p.creado_en)}</div>
                      {p.numero_guia && <div style={{ marginTop:3, fontSize:'0.74rem', color:'#c2410c' }}>🚚 {p.transportadora ? `${p.transportadora} · ` : ''}<b style={{ fontFamily:'monospace' }}>{p.numero_guia}</b></div>}
                    </td>
                    <td style={S.td}>{p.cliente || '—'}<div style={{ color:'#2f6549', fontSize:'0.76rem' }}>{p.email || ''}</div><div style={{ color:'#6c9d83', fontSize:'0.76rem' }}>{p.telefono || ''}</div></td>
                    <td style={{ ...S.td, fontSize:'0.78rem', maxWidth:200 }}>
                      {p.direccion_envio ? <>{p.direccion_envio}<div style={{ color:'#6c9d83' }}>{[p.ciudad_envio, p.departamento_envio].filter(Boolean).join(', ')}</div></> : '—'}
                      {p.notas_cliente ? <div style={{ color:'#99631f', marginTop:2 }}>Nota: {p.notas_cliente}</div> : null}
                    </td>
                    <td style={{ ...S.td, fontSize:'0.78rem', maxWidth:180, color:'#2f6549' }} title={p.resumen_items || ''}>
                      <div style={{ display:'-webkit-box', WebkitLineClamp:2, WebkitBoxOrient:'vertical', overflow:'hidden' }}>{p.resumen_items || '—'}</div>
                    </td>
                    <td style={S.td}><b>${Number(p.total).toLocaleString('es-CO')}</b></td>
                    <td style={S.td}>
                      <span style={{ display:'inline-block', background:b.bg, color:b.color, fontSize:'0.72rem', fontWeight:'bold', padding:'3px 8px', borderRadius:3 }}>{NOMBRE_ESTADO[p.estado] || p.estado}</span>
                      {p.etiqueta_generada_en && <div style={{ color:'#2f6549', fontSize:'0.7rem', marginTop:3 }}>✓ etiqueta descargada</div>}
                    </td>
                    <td style={S.td}>
                      <div style={{ display:'flex', gap:5, flexWrap:'wrap', maxWidth:230 }}>
                        <button onClick={() => setDetalleId(p.id)} style={S.mini} aria-label={`Ver ${p.numero_pedido}`}><Eye size={12} /> Ver</button>
                        {pagado && <button onClick={() => etiquetas([p.id], `etiqueta-${p.numero_pedido}`)} disabled={ocupado} style={S.mini} aria-label={`Etiqueta de ${p.numero_pedido}`}><Printer size={12} /> Etiqueta</button>}
                        <button onClick={() => setEditando(p)} style={S.mini} aria-label={`${['pagado', 'preparando'].includes(p.estado) ? 'Despachar' : 'Cambiar estado de'} ${p.numero_pedido}`}><Truck size={12} /> {['pagado', 'preparando'].includes(p.estado) ? 'Despachar' : 'Estado'}</button>
                        {['entregado', 'cancelado', 'pendiente'].includes(p.estado) && (
                          <button onClick={() => archivar([p.id], vista === 'activos')} style={{ ...S.mini, borderColor:'#dcd8c9', color:'#6c9d83' }} aria-label={`${vista === 'activos' ? 'Archivar' : 'Restaurar'} ${p.numero_pedido}`}>
                            {vista === 'activos' ? <><Archive size={12} /> Archivar</> : <><ArchiveRestore size={12} /> Restaurar</>}
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
              {!cargando && pedidos.length === 0 && (
                <tr><td colSpan={8} style={{ ...S.td, textAlign:'center', color:'#9dbfa9', padding:'2.5rem' }}>
                  {hayFiltros ? 'No encontramos pedidos con esa búsqueda o filtro.' : vista === 'activos' ? 'No hay pedidos por atender. 🌿' : 'Aún no hay pedidos en el historial.'}
                </td></tr>
              )}
            </tbody>
          </table>
        </div>
        )}

        <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginTop:12, flexWrap:'wrap', gap:8 }}>
          <span style={{ fontFamily:'var(--font-marca)', fontSize:'0.82rem', color:'#6c9d83' }}>{datos.total} pedido{datos.total === 1 ? '' : 's'}</span>
          {datos.paginas > 1 && (
            <div style={{ display:'flex', alignItems:'center', gap:8 }}>
              <button disabled={page <= 1} onClick={() => setPage(p => p - 1)} style={{ ...S.mini, opacity: page <= 1 ? .4 : 1 }} aria-label="Página anterior"><ChevronLeft size={13} /></button>
              <span style={{ fontFamily:'var(--font-marca)', fontSize:'0.85rem', color:'#0f3c27' }}>Página {page} de {datos.paginas}</span>
              <button disabled={page >= datos.paginas} onClick={() => setPage(p => p + 1)} style={{ ...S.mini, opacity: page >= datos.paginas ? .4 : 1 }} aria-label="Página siguiente"><ChevronRight size={13} /></button>
            </div>
          )}
        </div>
      </div>

      {detalleId && (
        <PedidoDetalle id={detalleId} onClose={() => setDetalleId(null)} onCambio={cargar}
          onEditar={(p) => { setDetalleId(null); setEditando(p); }}
          onArchivar={(p, archivarSi) => archivar([p.id], archivarSi)} />
      )}
      {editando && <PedidoEnvioModal pedido={editando} onClose={() => setEditando(null)} onSaved={alGuardarEnvio} />}
    </AdminSidebar>
  );
}
