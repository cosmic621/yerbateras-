// Opciones para el despacho de pedidos (Admin → Pedidos)
export const TRANSPORTADORAS = [
  'Servientrega', 'Interrapidísimo', 'Coordinadora', 'Envía', 'Deprisa', 'TCC', '472', 'Domicilio / mensajero propio',
];

export const ESTADOS = ['pendiente', 'pagado', 'preparando', 'enviado', 'entregado', 'cancelado'];
// Como se le llama a cada estado en el panel
export const NOMBRE_ESTADO = {
  pendiente: 'Sin pagar', pagado: 'Pagado', preparando: 'Preparando', enviado: 'Enviado', entregado: 'Entregado', cancelado: 'Cancelado',
};
export const BADGE = {
  pendiente:  { bg: '#fbf7ee', color: '#856a38' },
  pagado:     { bg: '#eff6ff', color: '#1d4ed8' },
  preparando: { bg: '#f0dcec', color: '#6e3163' },
  enviado:    { bg: '#fff7ed', color: '#c2410c' },
  entregado:  { bg: '#f1f6f2', color: '#2f6549' },
  cancelado:  { bg: '#fef2f2', color: '#b91c1c' },
};
export const PAGADOS = ['pagado', 'preparando', 'enviado', 'entregado'];   // ya tienen el dinero: pueden llevar etiqueta
