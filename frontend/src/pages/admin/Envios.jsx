import { useEffect, useState } from 'react';
import { Truck, Save } from 'lucide-react';
import AdminSidebar from '../../components/admin/AdminSidebar';
import api from '../../services/api';
import Swal from 'sweetalert2';

const cop = (n) => `$${Number(n || 0).toLocaleString('es-CO')}`;
const inp = { width:'100%', padding:'9px 12px', border:'1px solid #dcd8c9', fontFamily:'var(--font-marca)', fontSize:'1rem', color:'#0f3c27', background:'#fbfaf6', outline:'none', boxSizing:'border-box' };
const lbl = { display:'block', fontFamily:'var(--font-marca)', fontSize:'0.9rem', color:'#16422e', margin:'16px 0 4px' };
const ayuda = { margin:'4px 0 0', fontFamily:'var(--font-marca)', fontSize:'0.78rem', color:'#6c9d83' };

const Switch = ({ on, onChange, etiqueta }) => (
  <button type="button" onClick={onChange} role="switch" aria-checked={on} aria-label={etiqueta}
    style={{ width:46, height:26, borderRadius:13, border:'none', cursor:'pointer', position:'relative', background: on ? '#2f6549' : '#c9c5b6', transition:'background .2s', flexShrink:0 }}>
    <span style={{ position:'absolute', top:3, left: on ? 23 : 3, width:20, height:20, borderRadius:'50%', background:'white', transition:'left .2s' }} />
  </button>
);

// Datos del remitente: salen en el recuadro "REMITENTE" de cada etiqueta de envío
function Remitente() {
  const [f, setF] = useState(null);
  const [guardando, setGuardando] = useState(false);
  useEffect(() => { api.get('/admin/remitente').then(r => setF(r.data.remitente)).catch(() => setF({ nombre: '', direccion: '', ciudad: '', telefono: '' })); }, []);
  if (!f) return null;
  const set = (k, v) => setF(x => ({ ...x, [k]: v }));
  const guardar = async () => {
    setGuardando(true);
    try {
      await api.put('/admin/remitente', f);
      Swal.fire({ icon: 'success', title: 'Remitente guardado', timer: 1400, showConfirmButton: false, toast: true, position: 'top-end' });
    } catch (err) {
      Swal.fire({ icon: 'error', title: 'Error', text: err.response?.data?.mensaje || 'No se pudo guardar', confirmButtonColor: '#0f3c27' });
    } finally { setGuardando(false); }
  };
  return (
    <div style={{ background:'white', border:'1px solid #ebe7dc', padding:'18px 20px', marginTop:28 }}>
      <p style={{ margin:0, fontFamily:'var(--font-marca)', fontWeight:'bold', color:'#0f3c27' }}>Remitente de las etiquetas</p>
      <p style={{ ...ayuda, margin:'2px 0 0' }}>Estos datos salen como “REMITENTE” en la etiqueta de envío de cada pedido (Admin → Pedidos → Etiqueta).</p>
      <label style={lbl} htmlFor="rem-nombre">Nombre</label>
      <input id="rem-nombre" style={inp} value={f.nombre} onChange={e => set('nombre', e.target.value)} maxLength={120} />
      <label style={lbl} htmlFor="rem-dir">Dirección</label>
      <input id="rem-dir" style={inp} value={f.direccion} onChange={e => set('direccion', e.target.value)} maxLength={200} placeholder="Calle 10 # 5-20, Local 3" />
      <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:12 }}>
        <div><label style={lbl} htmlFor="rem-ciu">Ciudad y departamento</label><input id="rem-ciu" style={inp} value={f.ciudad} onChange={e => set('ciudad', e.target.value)} maxLength={120} placeholder="Bogotá, Cundinamarca" /></div>
        <div><label style={lbl} htmlFor="rem-tel">Teléfono</label><input id="rem-tel" style={inp} value={f.telefono} onChange={e => set('telefono', e.target.value)} maxLength={40} /></div>
      </div>
      <button onClick={guardar} disabled={guardando} className="btn-primary" style={{ marginTop:16 }}><Save size={15} /> {guardando ? 'Guardando...' : 'Guardar remitente'}</button>
    </div>
  );
}

// Admin → Envíos: envío gratis (activar/desactivar, monto mínimo, fecha límite) y costo de envío.
export default function AdminEnvios() {
  const [f, setF] = useState(null);
  const [modo, setModo] = useState('monto');   // 'todas' (gratis siempre) | 'monto' (desde un monto)
  const [guardando, setGuardando] = useState(false);

  useEffect(() => {
    api.get('/admin/envio').then(r => {
      const e = r.data.envio;
      setF({ activo: e.activo, desde: e.desde, costo: e.costo, hasta: e.hasta || '' });
      setModo(e.desde === 0 ? 'todas' : 'monto');
    }).catch(() => Swal.fire({ icon: 'error', title: 'No se pudo cargar la configuración', confirmButtonColor: '#0f3c27' }));
  }, []);

  if (!f) return <AdminSidebar><p style={{ fontFamily:'var(--font-marca)' }}>Cargando...</p></AdminSidebar>;
  const set = (k, v) => setF(x => ({ ...x, [k]: v }));
  const desdeEfectivo = modo === 'todas' ? 0 : Number(f.desde) || 0;
  const vencido = f.hasta && f.hasta < new Date().toLocaleDateString('en-CA', { timeZone: 'America/Bogota' });

  const guardar = async () => {
    if (modo === 'monto' && !(Number(f.desde) > 0)) return Swal.fire({ icon: 'warning', title: 'Escribe el monto mínimo', text: 'Para dar envío gratis a todas las compras elige la otra opción.', confirmButtonColor: '#0f3c27' });
    if (f.costo === '' || Number(f.costo) < 0) return Swal.fire({ icon: 'warning', title: 'Escribe el costo del envío', confirmButtonColor: '#0f3c27' });
    setGuardando(true);
    try {
      await api.put('/admin/envio', { activo: f.activo, desde: desdeEfectivo, costo: Number(f.costo), hasta: f.hasta || '' });
      Swal.fire({ icon: 'success', title: 'Envíos guardados', timer: 1400, showConfirmButton: false, toast: true, position: 'top-end' });
    } catch (err) {
      Swal.fire({ icon: 'error', title: 'Error', text: err.response?.data?.mensaje || 'No se pudo guardar', confirmButtonColor: '#0f3c27' });
    } finally { setGuardando(false); }
  };

  const resumen = !f.activo ? `Todos los pedidos pagan envío (${cop(f.costo)}).`
    : vencido ? `El envío gratis terminó el ${f.hasta}: ahora todos los pedidos pagan ${cop(f.costo)}.`
    : modo === 'todas' ? `Todos los pedidos tienen envío gratis${f.hasta ? ` hasta el ${f.hasta}` : ''}.`
    : `Envío gratis en compras desde ${cop(desdeEfectivo)}${f.hasta ? ` hasta el ${f.hasta}` : ''}. Las demás pagan ${cop(f.costo)}.`;

  const radio = (valor, texto) => (
    <label style={{ display:'flex', gap:8, alignItems:'center', fontFamily:'var(--font-marca)', fontSize:'0.95rem', color:'#16422e', cursor:'pointer', marginTop:8 }}>
      <input type="radio" name="modo" checked={modo === valor} onChange={() => setModo(valor)} /> {texto}
    </label>
  );

  return (
    <AdminSidebar>
      <div style={{ maxWidth: 620 }}>
        <h1 style={{ fontFamily:'var(--font-marca)', fontSize:'1.4rem', fontWeight:'bold', color:'#0f3c27', margin:0, display:'flex', alignItems:'center', gap:10 }}>
          <Truck size={24} style={{ color:'#c6a15b' }} /> Envíos
        </h1>
        <p style={{ fontFamily:'var(--font-marca)', fontSize:'0.88rem', color:'#2f6549', marginTop:6 }}>
          Aquí defines el costo del envío y cuándo es gratis. El cambio se aplica al instante en el carrito y al pagar.
        </p>

        <div style={{ background:'white', border:'1px solid #ebe7dc', padding:'18px 20px', marginTop:16 }}>
          <div style={{ display:'flex', alignItems:'center', gap:14 }}>
            <Switch on={f.activo} onChange={() => set('activo', !f.activo)} etiqueta="Envío gratis" />
            <div>
              <p style={{ margin:0, fontFamily:'var(--font-marca)', fontWeight:'bold', color:'#0f3c27' }}>Envío gratis</p>
              <p style={{ ...ayuda, margin:0 }}>{f.activo ? 'Activado' : 'Desactivado: todos los pedidos pagan envío'}</p>
            </div>
          </div>

          {f.activo && (
            <div style={{ marginTop:8, paddingTop:8, borderTop:'1px solid #f1eee4' }}>
              {radio('todas', 'En todas las compras')}
              {radio('monto', 'En compras desde un monto')}
              {modo === 'monto' && (
                <div style={{ marginLeft:24 }}>
                  <label style={lbl} htmlFor="env-desde">Monto mínimo de compra (COP)</label>
                  <input id="env-desde" type="number" min="1" step="1000" style={inp} value={f.desde} onChange={e => set('desde', e.target.value)} />
                  <p style={ayuda}>Se compara con el subtotal de los productos, antes de cupones de descuento.</p>
                </div>
              )}
              <label style={lbl} htmlFor="env-hasta">Válido hasta (opcional)</label>
              <input id="env-hasta" type="date" style={{ ...inp, width:200 }} value={f.hasta} onChange={e => set('hasta', e.target.value)} />
              <p style={ayuda}>Úsalo para una campaña con fecha de cierre. Ese día todavía cuenta; al siguiente se vuelve a cobrar el envío. Vacío = sin fecha límite.</p>
            </div>
          )}

          <label style={lbl} htmlFor="env-costo">Costo del envío cuando no es gratis (COP)</label>
          <input id="env-costo" type="number" min="0" step="500" style={{ ...inp, width:200 }} value={f.costo} onChange={e => set('costo', e.target.value)} />
        </div>

        <div style={{ marginTop:14, padding:'12px 16px', background:'#f1f6f2', border:'1px solid #cfe0d4', fontFamily:'var(--font-marca)', fontSize:'0.92rem', color:'#214f39' }}>
          <b>Así queda:</b> {resumen}
        </div>

        <button onClick={guardar} disabled={guardando} className="btn-primary" style={{ marginTop:16 }}>
          <Save size={15} /> {guardando ? 'Guardando...' : 'Guardar envíos'}
        </button>

        <Remitente />
      </div>
    </AdminSidebar>
  );
}
