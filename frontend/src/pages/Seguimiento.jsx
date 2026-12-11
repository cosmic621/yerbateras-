import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Truck, Copy, ExternalLink } from 'lucide-react';
import api from '../services/api';
import { cop } from '../utils/wompi';
import BandaTitulo from '../components/ui/BandaTitulo';

const PASOS = [['pagado', 'Pago recibido'], ['preparando', 'Preparando'], ['enviado', 'Enviado'], ['entregado', 'Entregado']];
const inp = 'w-full px-4 py-3 border border-crema-300 bg-white text-lg text-verde-900 outline-none focus:border-dorado-500';
const ES_NUMERO_PEDIDO = /^YRB-\d{4}-\d+$/i;
const fechaCorta = (d) => (d ? new Date(d).toLocaleDateString('es-CO', { day: 'numeric', month: 'short' }) : null);

const MENSAJE_ESTADO = {
  pendiente: 'Estamos esperando la confirmación del pago.',
  pagado: 'Recibimos tu pago. Muy pronto empezamos a preparar tu pedido.',
  preparando: 'Estamos preparando tu pedido con cariño.',
  enviado: 'Tu pedido va en camino.',
  entregado: 'Tu pedido fue entregado. ¡Esperamos que lo disfrutes!',
};

export default function Seguimiento() {
  const [params] = useSearchParams();
  const inicial = params.get('numero') || params.get('guia') || '';
  const [numero, setNumero] = useState(inicial);
  const [email, setEmail] = useState(params.get('email') || '');
  const [pedido, setPedido] = useState(null);
  const [error, setError] = useState('');
  const [cargando, setCargando] = useState(false);
  const [copiado, setCopiado] = useState(false);

  const requiereCorreo = ES_NUMERO_PEDIDO.test(numero.trim());

  const buscar = async (e) => {
    e?.preventDefault();
    setCargando(true); setError(''); setPedido(null);
    try {
      const { data } = await api.get('/pedidos/seguimiento', { params: { numero: numero.trim(), email: email.trim() } });
      setPedido(data.pedido);
    } catch (err) {
      setError(err.response?.data?.mensaje || 'No pudimos consultar tu pedido');
    } finally { setCargando(false); }
  };

  // Si llegan desde el correo (o desde la pantalla de pago exitoso) la consulta se hace sola
  useEffect(() => { if (inicial && (params.get('email') || !ES_NUMERO_PEDIDO.test(inicial))) buscar(); // eslint-disable-next-line
  }, []);

  const idx = pedido ? PASOS.findIndex(p => p[0] === pedido.estado) : -1;
  const completo = pedido?.acceso === 'completo';
  const fechas = Object.fromEntries((pedido?.linea_tiempo || []).map(t => [t.estado, t.fecha]));

  const copiarGuia = async () => {
    try { await navigator.clipboard.writeText(pedido.numero_guia); setCopiado(true); setTimeout(() => setCopiado(false), 1800); } catch { /* sin portapapeles */ }
  };

  return (
    <>
      <BandaTitulo>Seguir mi pedido</BandaTitulo>
      <div className="max-w-xl mx-auto px-6 py-12">
        <p className="text-lg text-verde-700 mb-6">Escribe tu número de guía para ver cómo va tu envío, o tu número de pedido y el correo con el que compraste.</p>
        <form onSubmit={buscar} className="space-y-4">
          <label className="block"><span className="block text-lg text-verde-800 mb-1">Número de guía o de pedido</span>
            <input className={inp} value={numero} onChange={e => setNumero(e.target.value)} placeholder="Ej: 700123456789 o YRB-2026-000001" autoComplete="off" /></label>
          <label className="block"><span className="block text-lg text-verde-800 mb-1">Correo con el que compraste {!requiereCorreo && <span className="text-verde-500">(opcional con la guía)</span>}</span>
            <input type="email" className={inp} value={email} onChange={e => setEmail(e.target.value)} />
            {!requiereCorreo && <span className="block text-base text-verde-500 mt-1">Con la guía solo ves el estado del envío. Agrega tu correo para ver también el detalle de tu pedido.</span>}
          </label>
          <button className="btn-primary w-full" disabled={cargando || !numero.trim() || (requiereCorreo && !email.trim())}>{cargando ? 'Buscando…' : 'Consultar'}</button>
        </form>
        <div aria-live="polite">{error && <p className="text-lg text-red-600 mt-5">{error}</p>}</div>

        {pedido && (
          <div className="mt-10 border border-crema-300 bg-white p-6">
            <p className="text-2xl text-verde-900">{completo ? `Pedido ${pedido.numero_pedido}` : 'Estado de tu envío'}</p>
            <p className="text-lg text-verde-700 mt-1">{MENSAJE_ESTADO[pedido.estado] || ''}</p>

            {pedido.estado === 'cancelado' ? (
              <p className="text-lg text-red-600 mt-3">Este pedido fue cancelado.</p>
            ) : pedido.estado !== 'pendiente' && (
              <ol className="flex justify-between mt-6 mb-2">
                {PASOS.map(([k, l], i) => (
                  <li key={k} className="flex-1 text-center">
                    <span className={`block mx-auto w-4 h-4 rounded-full ${i <= idx ? 'bg-verde-600' : 'bg-crema-300'}`} />
                    <span className={`block text-base mt-1 ${i <= idx ? 'text-verde-800' : 'text-verde-400'}`}>{l}</span>
                    <span className="block text-sm text-verde-500 h-5">{i <= idx ? fechaCorta(fechas[k]) : ''}</span>
                  </li>
                ))}
              </ol>
            )}

            {(pedido.numero_guia || pedido.transportadora) && (
              <div className="mt-5 p-4 bg-crema-100 border border-crema-300">
                <p className="flex items-center gap-2 text-base text-verde-600"><Truck size={16} /> Envío{pedido.transportadora ? ` con ${pedido.transportadora}` : ''}</p>
                {pedido.numero_guia && (
                  <p className="flex items-center gap-3 mt-1 flex-wrap">
                    <span className="text-2xl text-verde-900 tracking-wide break-all">{pedido.numero_guia}</span>
                    <button type="button" onClick={copiarGuia} className="inline-flex items-center gap-1 text-base text-dorado-700 underline underline-offset-4"><Copy size={14} /> {copiado ? '¡Copiada!' : 'Copiar guía'}</button>
                  </p>
                )}
                {pedido.url_rastreo && (
                  <a href={pedido.url_rastreo} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 mt-2 text-lg text-dorado-700 underline underline-offset-4">
                    Rastrear en la transportadora <ExternalLink size={14} />
                  </a>
                )}
              </div>
            )}

            {completo ? (
              <>
                <ul className="mt-6 divide-y divide-crema-200">
                  {pedido.items.map((it, i) => (
                    <li key={i} className="flex justify-between py-2 text-lg text-verde-800"><span>{it.nombre} <span className="text-verde-500">× {it.cantidad}</span></span><span>{cop(it.subtotal)}</span></li>
                  ))}
                </ul>
                {Number(pedido.descuento) > 0 && (
                  <div className="flex justify-between text-lg text-verde-600 mt-3"><span>{pedido.descuento_auto_pct ? `Descuento por tu compra (${Number(pedido.descuento_auto_pct)}%)` : 'Descuento (cupón)'}</span><span>− {cop(pedido.descuento)}</span></div>
                )}
                <div className="flex justify-between text-2xl text-verde-900 mt-4"><span>Total</span><span>{cop(pedido.total)}</span></div>
                <p className="text-base text-verde-600 mt-4">Envío a: {pedido.direccion_envio}, {pedido.ciudad_envio}, {pedido.departamento_envio}</p>
              </>
            ) : (
              <p className="text-base text-verde-500 mt-5">¿Quieres ver los productos y la dirección de este pedido? Escribe arriba el correo con el que compraste y vuelve a consultar.</p>
            )}
          </div>
        )}
      </div>
    </>
  );
}
