import { createContext, useContext, useEffect, useState } from 'react';
import api from '../services/api';
import { ENVIO_POR_DEFECTO } from '../utils/envio';

const SiteContext = createContext(null);

// Estado global del sitio: qué secciones están encendidas (admin → "Secciones y temporadas"),
// categorías/líneas para el menú, y la ventana emergente de "Arma tu kit".
export const SiteProvider = ({ children }) => {
  const [secciones, setSecciones]   = useState({});
  const [temporadas, setTemporadas] = useState([]);
  const [categorias, setCategorias] = useState([]);
  const [lineas, setLineas]         = useState([]);
  const [envio, setEnvio]         = useState(ENVIO_POR_DEFECTO);
  const [descuentoCompra, setDescuentoCompra] = useState({ activo: false, porcentaje: 0, minimo: 0 });
  const [kitAbierto, setKitAbiertoRaw] = useState(false);
  const [cargado, setCargado]       = useState(false);

  useEffect(() => {
    Promise.allSettled([
      api.get('/tienda/secciones'),
      api.get('/productos/categorias'),
      api.get('/productos/lineas-cuidado'),
      api.get('/tienda/envio'),
      api.get('/tienda/descuento-compra'),
    ]).then(([s, c, l, e, d]) => {
      if (s.status === 'fulfilled') { setSecciones(s.value.data.secciones || {}); setTemporadas(s.value.data.temporadas || []); }
      if (c.status === 'fulfilled') setCategorias(c.value.data.categorias || []);
      if (l.status === 'fulfilled') setLineas(l.value.data.lineas || []);
      if (e.status === 'fulfilled' && e.value.data.envio) setEnvio(e.value.data.envio);
      if (d.status === 'fulfilled' && d.value.data.descuento) setDescuentoCompra(d.value.data.descuento);
      setCargado(true);
    });
  }, []);

  // Una sección que el admin no ha apagado se considera activa (incluso si el API no responde).
  const activa = (clave) => secciones[clave] !== false;

  // "Arma tu kit" solo se abre si el admin lo tiene habilitado (así no se queda el fondo bloqueado con la ventana oculta)
  const setKitAbierto = (abrir) => setKitAbiertoRaw(Boolean(abrir) && secciones.arma_tu_kit !== false);

  return (
    <SiteContext.Provider value={{ secciones, temporadas, categorias, lineas, envio, descuentoCompra, activa, cargado, kitAbierto, setKitAbierto }}>
      {children}
    </SiteContext.Provider>
  );
};

export const useSite = () => useContext(SiteContext);
