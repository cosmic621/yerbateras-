// Descuento automático por compra (se configura en Admin → Cupones → "Descuento por compra").
// Es un porcentaje sobre el total de los PRODUCTOS del carrito: el envío no cuenta.
// El servidor es quien manda al cobrar; esto solo sirve para mostrarlo antes de pagar (mismo cálculo).
//   regla: { activo, porcentaje, minimo }  →  { porcentaje, monto, falta }
//   falta = lo que le falta al carrito para llegar a la compra mínima (0 si ya la alcanzó o no hay mínimo)
export const calcularDescuentoCompra = (regla, subtotal) => {
  if (!regla?.activo || !(regla.porcentaje > 0) || !(subtotal > 0)) return { porcentaje: 0, monto: 0, falta: 0 };
  const minimo = regla.minimo || 0;
  if (subtotal < minimo) return { porcentaje: regla.porcentaje, monto: 0, falta: minimo - subtotal };
  return { porcentaje: regla.porcentaje, monto: Math.min(Math.round(subtotal * regla.porcentaje / 100), subtotal), falta: 0 };
};
