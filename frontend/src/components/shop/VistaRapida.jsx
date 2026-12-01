import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';
import { X, Leaf, ShoppingCart, Package, AlertCircle } from 'lucide-react';
import Swal from 'sweetalert2';
import api from '../../services/api';
import { useCart } from '../../context/CartContext';
import { cop } from '../../utils/wompi';

// Vista previa del producto en una ventana emergente: se ve sin salir de la tienda.
// Muestra de inmediato lo que ya se sabe de la tarjeta y completa con el detalle del servidor.
export default function VistaRapida({ producto: base, onClose }) {
  const { agregar } = useCart();
  const [p, setP] = useState(base);
  const [cargando, setCargando] = useState(true);
  const [fallo, setFallo] = useState(false);
  const [activa, setActiva] = useState(0);
  const [cantidad, setCantidad] = useState(1);
  const [agregando, setAgregando] = useState(false);
  const cerrarRef = useRef(null);

  useEffect(() => {
    let vivo = true;
    api.get(`/productos/${base.id}`)
      .then(r => { if (vivo) setP(x => ({ ...x, ...r.data.producto })); })
      .catch(() => { if (vivo) setFallo(true); })
      .finally(() => { if (vivo) setCargando(false); });
    return () => { vivo = false; };
  }, [base.id]);

  // Esc cierra, el fondo no se desplaza y el foco entra a la ventana (una sola vez al abrir)
  const alCerrar = useRef(onClose);
  alCerrar.current = onClose;
  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && alCerrar.current();
    window.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    cerrarRef.current?.focus();
    return () => { window.removeEventListener('keydown', onKey); document.body.style.overflow = prev; };
  }, []);

  const galeria = [p.imagen_principal, ...(Array.isArray(p.imagenes) ? p.imagenes : [])].filter(Boolean);
  const agotado = Number(p.stock) === 0;
  const precio = Number(p.precio_descuento || p.precio);
  const descuento = p.precio_descuento ? Math.round((1 - p.precio_descuento / p.precio) * 100) : 0;
  const texto = p.descripcion || p.descripcion_corta;

  const agregarAlCarrito = async () => {
    setAgregando(true);
    try {
      await agregar(p, cantidad);
      onClose();   // el carrito se abre solo al agregar
    } catch (err) {
      Swal.fire({ icon: 'error', title: 'Error', text: err.response?.data?.mensaje || 'No se pudo agregar', confirmButtonColor: '#0f3c27' });
    } finally { setAgregando(false); }
  };

  return createPortal(
    <div onClick={onClose} className="fixed inset-0 z-[80] bg-verde-900/50 flex items-center justify-center p-4 overflow-y-auto">
      <div role="dialog" aria-modal="true" aria-label={`Vista previa de ${p.nombre}`} onClick={e => e.stopPropagation()}
        className="relative bg-white w-full max-w-3xl my-auto grid md:grid-cols-2 shadow-2xl">
        <button ref={cerrarRef} onClick={onClose} aria-label="Cerrar" className="absolute top-3 right-3 z-10 w-9 h-9 bg-white/90 hover:bg-white text-verde-800 flex items-center justify-center"><X size={20} /></button>

        {/* Imágenes */}
        <div className="bg-crema-100">
          <div className="relative aspect-square overflow-hidden flex items-center justify-center">
            {descuento > 0 && <span className="badge-sale absolute top-3 left-3 z-[1]">-{descuento}%</span>}
            {galeria[activa]
              ? <img src={galeria[activa]} alt={p.nombre} className="w-full h-full object-cover" />
              : <Leaf size={56} className="text-verde-200" />}
          </div>
          {galeria.length > 1 && (
            <div className="flex gap-2 p-2 overflow-x-auto">
              {galeria.map((img, i) => (
                <button key={i} onClick={() => setActiva(i)} aria-label={`Ver imagen ${i + 1}`}
                  className={`w-14 h-14 shrink-0 overflow-hidden border-2 ${i === activa ? 'border-dorado-500' : 'border-transparent'}`}>
                  <img src={img} alt="" className="w-full h-full object-cover" />
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Datos */}
        <div className="p-6 flex flex-col">
          <div className="flex flex-wrap items-center gap-2 mb-2">
            {p.categoria && <span className="text-sm text-dorado-600 uppercase tracking-wide">{p.categoria}</span>}
            {p.es_kit && <span className="badge-new">Kit</span>}
          </div>
          <h2 className="text-3xl text-verde-900 leading-tight pr-8">{p.nombre}</h2>
          {p.presentacion && <p className="text-verde-600 mt-1">Presentación: {p.presentacion}</p>}

          <div className="flex items-end gap-3 mt-4 pb-4 border-b border-crema-300">
            <span className="text-3xl text-verde-900">{cop(precio)}</span>
            {p.precio_descuento && <span className="text-verde-400 line-through text-lg mb-0.5">{cop(p.precio)}</span>}
          </div>

          <div className="mt-4 flex-1 text-lg text-verde-800 leading-snug">
            {texto
              ? <p className="line-clamp-6">{texto}</p>
              : cargando ? <div className="space-y-2" aria-hidden="true"><div className="h-4 bg-crema-200 w-full" /><div className="h-4 bg-crema-200 w-5/6" /><div className="h-4 bg-crema-200 w-2/3" /></div>
              : <p className="text-verde-500">Este producto aún no tiene descripción.</p>}
            {fallo && <p className="text-sm text-verde-500 mt-2">No pudimos cargar todos los detalles. Puedes ver la página completa.</p>}
          </div>

          <div className={`flex items-center gap-2 mt-4 text-base ${agotado ? 'text-red-600' : Number(p.stock) <= 5 ? 'text-dorado-600' : 'text-verde-700'}`}>
            {agotado ? <AlertCircle size={16} /> : <Package size={16} />}
            {agotado ? 'Producto agotado' : Number(p.stock) <= 5 ? `¡Solo quedan ${p.stock} unidades!` : 'Disponible'}
          </div>

          {!agotado && (
            <div className="flex items-center gap-3 mt-4">
              <div className="flex items-center border border-crema-300">
                <button onClick={() => setCantidad(q => Math.max(1, q - 1))} aria-label="Menos" className="w-10 h-11 text-xl text-verde-900 hover:bg-crema-100">−</button>
                <span className="w-10 text-center text-lg text-verde-900" aria-live="polite">{cantidad}</span>
                <button onClick={() => setCantidad(q => Math.min(Number(p.stock) || 1, q + 1))} aria-label="Más" className="w-10 h-11 text-xl text-verde-900 hover:bg-crema-100">+</button>
              </div>
              <button onClick={agregarAlCarrito} disabled={agregando} className="btn-primary flex-1 disabled:opacity-60">
                <ShoppingCart size={16} /> {agregando ? 'Agregando…' : 'Agregar al carrito'}
              </button>
            </div>
          )}

          <Link to={`/tienda/${p.id}`} onClick={onClose} className="mt-4 text-center text-lg text-dorado-700 underline underline-offset-4 hover:text-dorado-600">
            Ver todos los detalles
          </Link>
        </div>
      </div>
    </div>,
    document.body
  );
}
