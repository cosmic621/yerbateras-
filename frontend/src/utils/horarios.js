// Utilidades para mostrar horarios de masajes (0 = domingo ... 6 = sábado; la semana se muestra de lunes a domingo)
export const DIAS_CORTOS = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
export const DIAS_LARGOS = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
export const ORDEN_SEMANA = [1, 2, 3, 4, 5, 6, 0];

// [{dia_semana, hora_inicio:'09:00', hora_fin:'13:00'}, ...] → ['Lun–Vie 09:00–13:00', 'Sáb 09:00–12:00']
// Une los días seguidos que tienen exactamente las mismas franjas.
export const resumenHorario = (franjas = []) => {
  const porDia = ORDEN_SEMANA.map(d => ({
    dia: d,
    clave: franjas.filter(f => f.dia_semana === d)
      .sort((a, b) => a.hora_inicio.localeCompare(b.hora_inicio))
      .map(f => `${f.hora_inicio.slice(0, 5)}–${f.hora_fin.slice(0, 5)}`).join(', '),
  }));
  const grupos = [];
  for (const x of porDia) {
    if (!x.clave) continue;
    const ult = grupos[grupos.length - 1];
    if (ult && ult.clave === x.clave && ORDEN_SEMANA.indexOf(ult.fin) === ORDEN_SEMANA.indexOf(x.dia) - 1) ult.fin = x.dia;
    else grupos.push({ inicio: x.dia, fin: x.dia, clave: x.clave });
  }
  return grupos.map(g => `${g.inicio === g.fin ? DIAS_CORTOS[g.inicio] : `${DIAS_CORTOS[g.inicio]}–${DIAS_CORTOS[g.fin]}`} ${g.clave}`);
};

// Mensaje cuando no hay horas libres, según el motivo que explica el servidor
export const MENSAJE_SIN_HORARIOS = {
  cerrado: 'Este masaje no se atiende ese día. Prueba con otra fecha.',
  semana_llena: 'Ya no quedan cupos para este masaje esa semana. Prueba con otra semana.',
  dia_lleno: 'Ya no quedan cupos para este masaje ese día. Prueba con otro día.',
  pasado: 'Esa fecha ya pasó, elige otra.',
  lleno: 'Ese día ya no tiene horas libres, prueba otra fecha.',
};
