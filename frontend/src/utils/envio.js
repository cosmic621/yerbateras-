// Reglas de envío que el administrador configura en Admin → Envíos.
// El servidor es quien manda al cobrar; esto solo sirve para mostrar el costo antes de pagar.
export const ENVIO_POR_DEFECTO = { gratis_vigente: true, desde: 150000, costo: 10000, hasta: null };

export const calcularEnvio = (reglas, subtotal) => {
  const r = reglas || ENVIO_POR_DEFECTO;
  const gratis = r.gratis_vigente && subtotal >= r.desde;
  return {
    costo: gratis ? 0 : r.costo,
    gratis,
    falta: r.gratis_vigente && !gratis ? Math.max(r.desde - subtotal, 0) : 0,
  };
};

// Texto corto para avisos (carrito, ficha del producto)
export const textoEnvioGratis = (reglas, cop) => {
  const r = reglas || ENVIO_POR_DEFECTO;
  if (!r.gratis_vigente) return null;
  return r.desde > 0 ? `Envío gratis desde ${cop(r.desde)}` : 'Envío gratis en todas tus compras';
};
