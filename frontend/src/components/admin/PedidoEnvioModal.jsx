import { useEffect, useState } from 'react';
import { X, AlertTriangle, Mail } from 'lucide-react';
import api from '../../services/api';
import Swal from 'sweetalert2';
import { TRANSPORTADORAS, ESTADOS, NOMBRE_ESTADO } from '../../utils/transportadoras';

const inp = { width:'100%', padding:'9px 12px', border:'1px solid #dcd8c9', fontFamily:'var(--font-marca)', fontSize:'0.95rem', color:'#0f3c27', background:'#fbfaf6', outline:'none', boxSizing:'border-box' };
const lbl = { display:'block', fontFamily:'var(--font-marca)', fontSize:'0.85rem', color:'#16422e', margin:'14px 0 4px' };
const ayuda = { margin:'4px 0 0', fontFamily:'var(--font-marca)', fontSize:'0.75rem', color:'#6c9d83' };

// Cambia el estado de un pedido y registra transportadora + numero de guia.
// El cliente recibe un correo cuando el pedido pasa a "enviado" (con la guia) o a "entregado".
export default function PedidoEnvioModal({ pedido, onClose, onSaved }) {
  const OTRA = '__otra__';
  const inicial = pedido.transportadora || '';
  const [estado, setEstado] = useState(pedido.estado);
  const [transp, setTransp] = useState(!inicial ? '' : TRANSPORTADORAS.includes(inicial) ? inicial : OTRA);
  const [transpOtra, setTranspOtra] = useState(inicial && !TRANSPORTADORAS.includes(inicial) ? inicial : '');
  const [guia, setGuia] = useState(pedido.numero_guia || '');
  const [url, setUrl] = useState(pedido.url_rastreo || '');
  const [notas, setNotas] = useState(pedido.notas_admin || '');
  const [avisar, setAvisar] = useState(false);
  const [guardando, setGuardando] = useState(false);

  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  // Por defecto se avisa al cliente al pasar a enviado / entregado; si el pedido ya estaba enviado, avisar de nuevo es opcional
  const cambiaAEnviadoOEntregado = estado !== pedido.estado && ['enviado', 'entregado'].includes(estado);
  useEffect(() => { setAvisar(cambiaAEnviadoOEntregado); }, [cambiaAEnviadoOEntregado]);

  const muestraGuia = ['preparando', 'enviado', 'entregado'].includes(estado);
  const transportadoraFinal = transp === OTRA ? transpOtra.trim() : transp;
  const guiaCambio = guia.trim() !== (pedido.numero_guia || '');
  const puedeAvisar = cambiaAEnviadoOEntregado || (estado === 'enviado' && pedido.estado === 'enviado' && guiaCambio);
  const sinGuia = estado === 'enviado' && !guia.trim();

  const guardar = async () => {
    if (url.trim() && !/^https?:\/\//i.test(url.trim())) {
      return Swal.fire({ icon: 'warning', title: 'El enlace de rastreo debe empezar por https://', confirmButtonColor: '#0f3c27' });
    }
    if (transp === OTRA && !transpOtra.trim() && guia.trim()) {
      return Swal.fire({ icon: 'warning', title: 'Escribe el nombre de la transportadora', confirmButtonColor: '#0f3c27' });
    }
    const cuerpo = { estado, notas_admin: notas, avisar: puedeAvisar ? avisar : false };
    if (muestraGuia) Object.assign(cuerpo, { transportadora: transportadoraFinal, numero_guia: guia, url_rastreo: url });
    setGuardando(true);
    try {
      const { data } = await api.patch(`/admin/pedidos/${pedido.id}/estado`, cuerpo);
      onSaved(data);
    } catch (err) {
      Swal.fire({ icon: 'error', title: 'Error', text: err.response?.data?.mensaje || 'No se pudo guardar', confirmButtonColor: '#0f3c27' });
    } finally { setGuardando(false); }
  };

  return (
    <div style={{ position:'fixed', inset:0, background:'rgba(0,0,0,.5)', zIndex:100, display:'flex', justifyContent:'center', padding:'2rem 1rem', overflowY:'auto' }}>
      <div role="dialog" aria-modal="true" aria-label={`Actualizar pedido ${pedido.numero_pedido}`} style={{ background:'white', width:'100%', maxWidth:520, height:'fit-content' }}>
        <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', padding:'16px 20px', background:'#0f3c27' }}>
          <div>
            <p style={{ margin:0, fontFamily:'var(--font-marca)', fontSize:'1.1rem', color:'#f6f3eb' }}>Actualizar pedido</p>
            <p style={{ margin:0, fontFamily:'monospace', fontSize:'0.8rem', color:'#9dbfa9' }}>{pedido.numero_pedido} · {pedido.cliente}</p>
          </div>
          <button onClick={onClose} aria-label="Cerrar" style={{ background:'none', border:'none', cursor:'pointer', color:'#9dbfa9' }}><X size={18} /></button>
        </div>

        <div style={{ padding:'4px 20px 20px' }}>
          <label style={lbl} htmlFor="pe-estado">Estado del pedido</label>
          <select id="pe-estado" style={inp} value={estado} onChange={e => setEstado(e.target.value)}>
            {ESTADOS.map(e => <option key={e} value={e}>{NOMBRE_ESTADO[e]}</option>)}
          </select>

          {muestraGuia && (
            <>
              <label style={lbl} htmlFor="pe-transp">Transportadora</label>
              <select id="pe-transp" style={inp} value={transp} onChange={e => setTransp(e.target.value)}>
                <option value="">— Sin transportadora —</option>
                {TRANSPORTADORAS.map(t => <option key={t} value={t}>{t}</option>)}
                <option value={OTRA}>Otra…</option>
              </select>
              {transp === OTRA && <input aria-label="Nombre de la transportadora" style={{ ...inp, marginTop:8 }} placeholder="Nombre de la transportadora" value={transpOtra} onChange={e => setTranspOtra(e.target.value)} />}

              <label style={lbl} htmlFor="pe-guia">Número de guía</label>
              <input id="pe-guia" style={{ ...inp, fontFamily:'monospace', letterSpacing:'0.03em' }} value={guia} onChange={e => setGuia(e.target.value)} placeholder="Ej: 700123456789" maxLength={80} autoComplete="off" />
              <p style={ayuda}>El cliente podrá ver el estado de su envío escribiendo este número en la página “Seguir mi pedido”.</p>
              {sinGuia && (
                <p style={{ margin:'8px 0 0', display:'flex', gap:6, alignItems:'flex-start', fontFamily:'var(--font-marca)', fontSize:'0.8rem', color:'#99631f' }}>
                  <AlertTriangle size={14} style={{ flexShrink:0, marginTop:2 }} /> Sin número de guía el cliente solo verá que su pedido fue enviado. Puedes agregarla después.
                </p>
              )}

              <label style={lbl} htmlFor="pe-url">Enlace de rastreo de la transportadora (opcional)</label>
              <input id="pe-url" style={inp} value={url} onChange={e => setUrl(e.target.value)} placeholder="https://..." maxLength={500} />
            </>
          )}

          <label style={lbl} htmlFor="pe-notas">Nota interna (el cliente no la ve)</label>
          <textarea id="pe-notas" style={{ ...inp, minHeight:64, resize:'vertical' }} value={notas} onChange={e => setNotas(e.target.value)} maxLength={2000} />

          {puedeAvisar && (
            <label style={{ display:'flex', gap:10, alignItems:'flex-start', marginTop:16, padding:'10px 12px', background:'#f1f6f2', border:'1px solid #cfe0d4', fontFamily:'var(--font-marca)', fontSize:'0.9rem', color:'#214f39', cursor:'pointer' }}>
              <input type="checkbox" checked={avisar} onChange={e => setAvisar(e.target.checked)} style={{ marginTop:3 }} />
              <span>
                <Mail size={14} style={{ verticalAlign:'-2px', marginRight:4 }} />
                {cambiaAEnviadoOEntregado
                  ? <>Avisar al cliente por correo ({pedido.email || 'sin correo'}){estado === 'enviado' && <> con {guia.trim() ? 'la guía' : 'el aviso de envío'}</>}</>
                  : <>Volver a avisar al cliente con la guía corregida ({pedido.email || 'sin correo'})</>}
              </span>
            </label>
          )}

          <button onClick={guardar} disabled={guardando} className="btn-primary w-full" style={{ marginTop:18 }}>{guardando ? 'Guardando...' : 'Guardar'}</button>
        </div>
      </div>
    </div>
  );
}
