import { useEffect, useState, useCallback } from 'react';
import { Calendar, Clock3, Phone, Mail, CheckCircle2, XCircle, RefreshCw, Settings2, Save, Plus, Pencil, Trash2, X, Sparkles, ChevronLeft, ChevronRight, AlertTriangle } from 'lucide-react';
import AdminSidebar from '../../components/admin/AdminSidebar';
import api from '../../services/api';
import Swal from 'sweetalert2';
import { DIAS_CORTOS, DIAS_LARGOS, ORDEN_SEMANA, resumenHorario } from '../../utils/horarios';

const hoyISO = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/Bogota' });   // AAAA-MM-DD en hora de Colombia
const DIAS = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];

const ESTADOS = {
  confirmada: { label: 'Confirmada', color: '#214f39', bg: '#f1f6f2' },
  completada: { label: 'Completada', color: '#2f6549', bg: '#eef4e6' },
  no_asistio: { label: 'No asistió', color: '#b91c1c', bg: '#fef2f2' },
};

const TABS = [
  { id: 'agenda',    label: 'Agenda del día' },
  { id: 'servicios', label: 'Servicios de masaje' },
  { id: 'resumen',   label: 'Resumen semanal' },
  { id: 'horario',   label: 'Horario de atención' },
];

// ─────────────────────────────────────────────────────────
// AGENDA DEL DÍA
// ─────────────────────────────────────────────────────────
function TarjetaCita({ cita, onActualizar }) {
  const est = ESTADOS[cita.estado] || ESTADOS.confirmada;
  const [actualizando, setActualizando] = useState(false);

  const cambiar = async (estado) => {
    setActualizando(true);
    try {
      await api.patch(`/admin/citas/${cita.id}/estado`, { estado });
      onActualizar();
    } finally { setActualizando(false); }
  };

  const waLink = `https://wa.me/${cita.telefono_cliente.replace(/[^0-9]/g, '')}`;

  return (
    <div className="bg-white border border-gray-100 p-4 flex gap-4" style={{ opacity: actualizando ? 0.6 : 1 }}>
      <div className="w-20 shrink-0 text-center border-r border-gray-100 pr-4">
        <p className="font-display font-bold text-verde-900 text-lg leading-none">{cita.hora_inicio.slice(0, 5)}</p>
        <p className="text-xs font-body text-gray-400 mt-1">{cita.hora_fin.slice(0, 5)}</p>
      </div>
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 mb-1 flex-wrap">
          <span className="text-xs font-body font-bold px-2 py-0.5 rounded" style={{ background: est.bg, color: est.color }}>{est.label}</span>
          <p className="font-body text-sm text-gray-500">💆 {cita.servicio_nombre}</p>
        </div>
        <p className="font-display font-bold text-verde-900">{cita.nombre_cliente}</p>
        <div className="flex flex-wrap gap-3 mt-1">
          <span className="text-xs font-body text-gray-400 flex items-center gap-1"><Phone size={11} /> {cita.telefono_cliente}</span>
          <span className="text-xs font-body text-gray-400 flex items-center gap-1"><Mail size={11} /> {cita.email_cliente}</span>
        </div>
        {cita.notas && <p className="text-xs font-body text-gray-500 italic mt-1">"{cita.notas}"</p>}

        <div className="flex flex-wrap gap-2 mt-3">
          <a href={waLink} target="_blank" rel="noreferrer" className="text-xs font-body px-3 py-1.5 text-white" style={{ background: '#25D366' }}>WhatsApp</a>
          {cita.estado === 'confirmada' && (
            <>
              <button onClick={() => cambiar('completada')} className="text-xs font-body px-3 py-1.5 text-white flex items-center gap-1" style={{ background: '#2f6549' }}>
                <CheckCircle2 size={12} /> Completada
              </button>
              <button onClick={() => cambiar('no_asistio')} className="text-xs font-body px-3 py-1.5 text-white flex items-center gap-1" style={{ background: '#b91c1c' }}>
                <XCircle size={12} /> No asistió
              </button>
              <button onClick={() => cambiar('cancelada')} className="text-xs font-body px-3 py-1.5 border border-gray-200 text-gray-500">
                Cancelar
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

function AgendaDelDia() {
  const [fecha, setFecha] = useState(hoyISO());
  const [citas, setCitas] = useState([]);
  const [cargando, setCargando] = useState(true);

  const cargar = useCallback(() => {
    setCargando(true);
    api.get(`/admin/citas?fecha=${fecha}`).then(r => setCitas(r.data.citas || [])).finally(() => setCargando(false));
  }, [fecha]);

  useEffect(() => { cargar(); }, [cargar]);

  return (
    <>
      <div className="flex items-center gap-3 mb-5">
        <input type="date" value={fecha} onChange={e => setFecha(e.target.value)} className="border border-crema-300 px-3 py-2 bg-white font-body text-sm" />
        <button onClick={cargar} className="p-2 border border-crema-300 bg-white"><RefreshCw size={15} className="text-verde-700" /></button>
        <span className="text-sm font-body text-gray-500">{citas.length} cita{citas.length !== 1 ? 's' : ''} este día</span>
      </div>

      {cargando ? (
        <p className="text-sm font-body text-gray-400">Cargando...</p>
      ) : citas.length === 0 ? (
        <div className="bg-white border border-dashed border-gray-200 p-10 text-center">
          <Clock3 size={32} className="text-gray-200 mx-auto mb-3" />
          <p className="font-body text-gray-400">No hay citas para este día</p>
        </div>
      ) : (
        <div className="space-y-3">
          {citas.map(c => <TarjetaCita key={c.id} cita={c} onActualizar={cargar} />)}
        </div>
      )}
    </>
  );
}

// ─────────────────────────────────────────────────────────
// SERVICIOS DE MASAJE (habilitar, horario propio y cupos)
// ─────────────────────────────────────────────────────────
const inputStyle = { width:'100%', padding:'9px 12px', border:'1px solid #dcd8c9', fontFamily:'var(--font-marca)', fontSize:'0.85rem', color:'#0f3c27', background:'#fbfaf6', outline:'none', boxSizing:'border-box' };
const labelStyle = { display:'block', fontFamily:'var(--font-marca)', fontSize:'0.8rem', fontWeight:'bold', color:'#16422e', marginBottom:5, marginTop:12 };
const ayudaStyle = { margin:'4px 0 0', fontFamily:'var(--font-marca)', fontSize:'0.74rem', color:'#6c9d83' };

const Interruptor = ({ on, onChange, etiqueta, disabled }) => (
  <button type="button" onClick={onChange} disabled={disabled} role="switch" aria-checked={on} aria-label={etiqueta}
    style={{ width:46, height:26, borderRadius:13, border:'none', cursor: disabled ? 'wait' : 'pointer', position:'relative', background: on ? '#2f6549' : '#c9c5b6', transition:'background .2s', flexShrink:0 }}>
    <span style={{ position:'absolute', top:3, left: on ? 23 : 3, width:20, height:20, borderRadius:'50%', background:'white', transition:'left .2s' }} />
  </button>
);

const aMin = (h) => { const [a, b] = h.split(':').map(Number); return a * 60 + b; };

function ModalServicio({ servicio, onClose, onSave }) {
  const esEdicion = !!servicio?.id;
  const [form, setForm] = useState({
    nombre: servicio?.nombre || '',
    descripcion: servicio?.descripcion || '',
    duracion_minutos: servicio?.duracion_minutos || 60,
    precio: servicio?.precio || '',
    activo: servicio?.activo ?? true,
    cupos_semana: servicio?.cupos_semana ?? '',
    cupos_dia: servicio?.cupos_dia ?? '',
    horario_propio: servicio?.horario_propio ?? false,
  });
  // franjas por día: { 1: [{ inicio:'09:00', fin:'12:00' }], 3: [...] }  (el día sin franjas = no se atiende)
  const [franjas, setFranjas] = useState(() => {
    const o = {};
    (servicio?.horarios || []).forEach(h => { (o[h.dia_semana] ||= []).push({ inicio: h.hora_inicio.slice(0, 5), fin: h.hora_fin.slice(0, 5) }); });
    return o;
  });
  const [general, setGeneral] = useState([]);   // horario general, para sugerir al activar el horario propio
  const [cargando, setCargando] = useState(false);
  const set = (k, v) => setForm(f => ({ ...f, [k]: v }));

  useEffect(() => { api.get('/admin/citas/horario').then(r => setGeneral(r.data.horario || [])).catch(() => {}); }, []);

  const usarPropio = (propio) => {
    set('horario_propio', propio);
    // Primera vez: se parte del horario general para no empezar en blanco
    if (propio && Object.keys(franjas).length === 0 && general.length) {
      const o = {};
      general.filter(g => g.activo).forEach(g => { o[g.dia_semana] = [{ inicio: g.hora_apertura.slice(0, 5), fin: g.hora_cierre.slice(0, 5) }]; });
      setFranjas(o);
    }
  };

  const hayDia = (d) => (franjas[d] || []).length > 0;
  const alternarDia = (d) => setFranjas(o => ({ ...o, [d]: hayDia(d) ? [] : [{ inicio: '09:00', fin: '17:00' }] }));
  const cambiar = (d, i, campo, valor) => setFranjas(o => ({ ...o, [d]: o[d].map((f, k) => (k === i ? { ...f, [campo]: valor } : f)) }));
  const agregar = (d) => setFranjas(o => {
    const ult = (o[d] || []).at(-1);
    const ini = ult ? ult.fin : '09:00';
    const fin = `${String(Math.min(23, Number(ini.slice(0, 2)) + 2)).padStart(2, '0')}:${ini.slice(3)}`;
    return { ...o, [d]: [...(o[d] || []), { inicio: ini, fin: fin > ini ? fin : '23:59' }] };
  });
  const quitar = (d, i) => setFranjas(o => ({ ...o, [d]: o[d].filter((_, k) => k !== i) }));

  const totalFranjas = Object.values(franjas).reduce((t, a) => t + a.length, 0);

  const guardar = async () => {
    if (!form.nombre.trim() || !form.duracion_minutos || form.precio === '') {
      Swal.fire({ icon:'warning', title:'Completa nombre, duración y precio', confirmButtonColor:'#0f3c27' }); return;
    }
    const payload = {
      ...form,
      cupos_semana: form.cupos_semana === '' ? null : Number(form.cupos_semana),
      cupos_dia: form.cupos_dia === '' ? null : Number(form.cupos_dia),
    };
    if (form.horario_propio) {
      const lista = [];
      for (const d of ORDEN_SEMANA) {
        const dia = [...(franjas[d] || [])].sort((a, b) => aMin(a.inicio) - aMin(b.inicio));
        for (let i = 0; i < dia.length; i++) {
          if (!dia[i].inicio || !dia[i].fin || aMin(dia[i].fin) <= aMin(dia[i].inicio)) {
            Swal.fire({ icon:'warning', title:`Revisa las horas del ${DIAS_LARGOS[d].toLowerCase()}`, text:'La hora final debe ser después de la inicial.', confirmButtonColor:'#0f3c27' }); return;
          }
          if (i > 0 && aMin(dia[i].inicio) < aMin(dia[i - 1].fin)) {
            Swal.fire({ icon:'warning', title:`Hay franjas que se cruzan el ${DIAS_LARGOS[d].toLowerCase()}`, confirmButtonColor:'#0f3c27' }); return;
          }
          lista.push({ dia_semana: d, hora_inicio: dia[i].inicio, hora_fin: dia[i].fin });
        }
      }
      if (!lista.length) {
        const r = await Swal.fire({ icon:'warning', title:'No hay ningún día habilitado', text:'Con horario propio y sin días, este masaje no se podrá agendar en ningún momento. ¿Guardar así?', showCancelButton:true, confirmButtonText:'Sí, guardar', cancelButtonText:'Volver', confirmButtonColor:'#0f3c27' });
        if (!r.isConfirmed) return;
      }
      payload.horarios = lista;   // sin horario propio no se envía: se conserva lo guardado por si se vuelve a usar
    }
    setCargando(true);
    try {
      if (esEdicion) await api.put(`/admin/citas/servicios/${servicio.id}`, payload);
      else await api.post('/admin/citas/servicios', payload);
      onSave();
    } catch (err) {
      Swal.fire({ icon:'error', title:'Error', text: err.response?.data?.mensaje || 'Error al guardar', confirmButtonColor:'#0f3c27' });
    } finally { setCargando(false); }
  };

  return (
    <div style={{ position:'fixed', inset:0, background:'rgba(0,0,0,0.5)', zIndex:100, display:'flex', alignItems:'flex-start', justifyContent:'center', padding:'2rem 1rem', overflowY:'auto' }}>
      <div style={{ background:'white', width:'100%', maxWidth:560, boxShadow:'0 20px 60px rgba(0,0,0,0.2)' }}>
        <div style={{ display:'flex', alignItems:'center', justifyContent:'space-between', padding:'16px 20px', background:'#0f3c27' }}>
          <p style={{ fontFamily:'var(--font-marca)', fontWeight:'bold', color:'#f6f3eb', margin:0 }}>{esEdicion ? 'Editar masaje' : 'Nuevo servicio de masaje'}</p>
          <button onClick={onClose} aria-label="Cerrar" style={{ background:'none', border:'none', cursor:'pointer', color:'#9dbfa9' }}><X size={18} /></button>
        </div>
        <div style={{ padding:'20px' }}>
          <label style={{ ...labelStyle, marginTop:0 }}>Nombre *</label>
          <input value={form.nombre} onChange={e => set('nombre', e.target.value)} style={inputStyle} placeholder="Ej: Masaje relajante clásico" />

          <label style={labelStyle}>Descripción</label>
          <textarea value={form.descripcion} onChange={e => set('descripcion', e.target.value)} style={{ ...inputStyle, minHeight:60, resize:'vertical' }} />

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label style={labelStyle}>Duración (min) *</label>
              <input type="number" min="15" step="5" value={form.duracion_minutos} onChange={e => set('duracion_minutos', Number(e.target.value))} style={inputStyle} />
            </div>
            <div>
              <label style={labelStyle}>Precio (COP) *</label>
              <input type="number" min="0" step="1000" value={form.precio} onChange={e => set('precio', e.target.value)} style={inputStyle} />
            </div>
          </div>

          {/* ── Disponibilidad de ESTE masaje ── */}
          <div style={{ marginTop:20, padding:14, background:'#f6f3eb', border:'1px solid #ebe7dc' }}>
            <p style={{ margin:0, fontFamily:'var(--font-marca)', fontWeight:'bold', color:'#0f3c27' }}>Disponibilidad de este masaje</p>

            <div style={{ display:'flex', alignItems:'center', gap:12, marginTop:12 }}>
              <Interruptor on={form.activo} onChange={() => set('activo', !form.activo)} etiqueta="Masaje habilitado" />
              <div>
                <p style={{ margin:0, fontFamily:'var(--font-marca)', fontSize:'0.88rem', color:'#16422e', fontWeight:'bold' }}>{form.activo ? 'Habilitado' : 'Deshabilitado'}</p>
                <p style={{ ...ayudaStyle, margin:0 }}>{form.activo ? 'Los clientes pueden agendarlo.' : 'No aparece en la página de citas.'}</p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label style={labelStyle} htmlFor="cupos-semana">Cupos por semana</label>
                <input id="cupos-semana" type="number" min="0" max="1000" value={form.cupos_semana} onChange={e => set('cupos_semana', e.target.value)} style={inputStyle} placeholder="Sin límite" />
              </div>
              <div>
                <label style={labelStyle} htmlFor="cupos-dia">Cupos por día</label>
                <input id="cupos-dia" type="number" min="0" max="100" value={form.cupos_dia} onChange={e => set('cupos_dia', e.target.value)} style={inputStyle} placeholder="Sin límite" />
              </div>
            </div>
            <p style={ayudaStyle}>Cuántos masajes de este tipo se pueden agendar (semana de lunes a domingo). Al llenarse, ya no se ofrecen más horas. Déjalo vacío para no limitar.</p>

            <p style={{ ...labelStyle, marginTop:16 }}>Horario</p>
            <label style={{ display:'flex', gap:8, alignItems:'center', fontFamily:'var(--font-marca)', fontSize:'0.85rem', color:'#16422e', cursor:'pointer' }}>
              <input type="radio" name="horario" checked={!form.horario_propio} onChange={() => usarPropio(false)} /> Usar el horario general de atención
            </label>
            <label style={{ display:'flex', gap:8, alignItems:'center', fontFamily:'var(--font-marca)', fontSize:'0.85rem', color:'#16422e', cursor:'pointer', marginTop:6 }}>
              <input type="radio" name="horario" checked={form.horario_propio} onChange={() => usarPropio(true)} /> Horario propio para este masaje
            </label>

            {form.horario_propio && (
              <div style={{ marginTop:10, background:'white', border:'1px solid #ebe7dc', padding:'6px 12px' }}>
                {ORDEN_SEMANA.map(d => (
                  <div key={d} style={{ padding:'8px 0', borderBottom:'1px solid #f6f3eb' }}>
                    <div style={{ display:'flex', alignItems:'center', gap:10, flexWrap:'wrap' }}>
                      <label style={{ display:'flex', alignItems:'center', gap:8, width:110, fontFamily:'var(--font-marca)', fontSize:'0.85rem', color:'#16422e' }}>
                        <input type="checkbox" checked={hayDia(d)} onChange={() => alternarDia(d)} className="w-4 h-4 accent-verde-900" /> {DIAS_LARGOS[d]}
                      </label>
                      {!hayDia(d) && <span style={{ fontFamily:'var(--font-marca)', fontSize:'0.78rem', color:'#9dbfa9' }}>No se atiende</span>}
                    </div>
                    {(franjas[d] || []).map((f, i) => (
                      <div key={i} style={{ display:'flex', alignItems:'center', gap:6, margin:'6px 0 0 24px', flexWrap:'wrap' }}>
                        <input type="time" aria-label={`Hora inicial ${DIAS_LARGOS[d]}`} value={f.inicio} onChange={e => cambiar(d, i, 'inicio', e.target.value)} className="border border-crema-300 px-2 py-1 text-sm font-body" />
                        <span style={{ color:'#9dbfa9' }}>a</span>
                        <input type="time" aria-label={`Hora final ${DIAS_LARGOS[d]}`} value={f.fin} onChange={e => cambiar(d, i, 'fin', e.target.value)} className="border border-crema-300 px-2 py-1 text-sm font-body" />
                        <button type="button" onClick={() => quitar(d, i)} aria-label="Quitar franja" style={{ background:'none', border:'none', cursor:'pointer', color:'#b91c1c' }}><X size={14} /></button>
                      </div>
                    ))}
                    {hayDia(d) && (franjas[d] || []).length < 4 && (
                      <button type="button" onClick={() => agregar(d)} style={{ margin:'6px 0 0 24px', background:'none', border:'none', cursor:'pointer', color:'#1d4ed8', fontFamily:'var(--font-marca)', fontSize:'0.78rem' }}>+ Agregar otra franja</button>
                    )}
                  </div>
                ))}
                {totalFranjas === 0 && (
                  <p style={{ margin:'8px 0', display:'flex', gap:6, alignItems:'center', fontFamily:'var(--font-marca)', fontSize:'0.78rem', color:'#99631f' }}>
                    <AlertTriangle size={13} /> Marca al menos un día para que se pueda agendar.
                  </p>
                )}
                <p style={{ ...ayudaStyle, margin:'8px 0 4px' }}>Las horas se ofrecen dentro de cada franja, una tras otra según la duración del masaje.</p>
              </div>
            )}
          </div>

          <button onClick={guardar} disabled={cargando} className="btn-primary w-full mt-5">
            {cargando ? 'Guardando...' : 'Guardar masaje'}
          </button>
        </div>
      </div>
    </div>
  );
}

function ServiciosMasaje() {
  const [servicios, setServicios] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [modal, setModal] = useState(null);
  const [cambiando, setCambiando] = useState(null);

  const cargar = () => {
    setCargando(true);
    api.get('/admin/citas/servicios').then(r => setServicios(r.data.servicios || [])).finally(() => setCargando(false));
  };
  useEffect(() => { cargar(); }, []);

  // Habilitar / deshabilitar un masaje con un clic (no toca sus cupos ni su horario)
  const alternar = async (s) => {
    if (s.activo && Number(s.proximas) > 0) {
      const r = await Swal.fire({
        icon: 'warning', title: `¿Deshabilitar "${s.nombre}"?`,
        text: `Tiene ${s.proximas} cita${s.proximas === 1 ? '' : 's'} próxima${s.proximas === 1 ? '' : 's'} confirmada${s.proximas === 1 ? '' : 's'}: se mantienen, pero ya nadie podrá agendar este masaje.`,
        showCancelButton: true, confirmButtonText: 'Sí, deshabilitar', cancelButtonText: 'Cancelar', confirmButtonColor: '#0f3c27',
      });
      if (!r.isConfirmed) return;
    }
    setCambiando(s.id);
    try {
      await api.put(`/admin/citas/servicios/${s.id}`, { activo: !s.activo });
      cargar();
    } catch (err) {
      Swal.fire({ icon: 'error', title: 'Error', text: err.response?.data?.mensaje || 'No se pudo cambiar', confirmButtonColor: '#0f3c27' });
    } finally { setCambiando(null); }
  };

  const eliminar = async (s) => {
    const confirm = await Swal.fire({
      icon: 'warning', title: `¿Quitar "${s.nombre}"?`,
      text: Number(s.total_citas) > 0
        ? 'Tiene citas en su historial: se desactivará (deja de poder agendarse) en vez de borrarse.'
        : 'Esta acción no se puede deshacer.',
      showCancelButton: true, confirmButtonText: 'Sí, continuar', confirmButtonColor: '#b91c1c', cancelButtonText: 'Cancelar',
    });
    if (!confirm.isConfirmed) return;
    try {
      const res = await api.delete(`/admin/citas/servicios/${s.id}`);
      Swal.fire({ icon: 'success', title: res.data.mensaje, timer: 2000, showConfirmButton: false, toast: true, position: 'top-end' });
      cargar();
    } catch (err) {
      Swal.fire({ icon: 'error', title: 'Error', text: err.response?.data?.mensaje || 'No se pudo eliminar', confirmButtonColor: '#0f3c27' });
    }
  };

  return (
    <>
      <div className="flex justify-end mb-4">
        <button onClick={() => setModal({})} className="btn-primary flex items-center gap-2 text-sm">
          <Plus size={16} /> Nuevo servicio
        </button>
      </div>

      {cargando ? (
        <p className="text-sm font-body text-gray-400">Cargando...</p>
      ) : (
        <div className="space-y-2">
          {servicios.map(s => {
            const lineas = s.horario_propio ? resumenHorario(s.horarios) : [];
            return (
              <div key={s.id} className="bg-white border border-gray-100 p-4 flex items-start justify-between gap-4 flex-wrap" style={{ opacity: s.activo ? 1 : 0.7 }}>
                <div className="flex items-start gap-3 min-w-0">
                  <Interruptor on={s.activo} onChange={() => alternar(s)} disabled={cambiando === s.id} etiqueta={`${s.activo ? 'Deshabilitar' : 'Habilitar'} ${s.nombre}`} />
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <p className="font-display font-bold text-verde-900">{s.nombre}</p>
                      <span className="text-[11px] font-body font-bold px-2 py-0.5 rounded" style={{ background: s.activo ? '#f1f6f2' : '#f6f3eb', color: s.activo ? '#214f39' : '#9dbfa9' }}>
                        {s.activo ? 'Habilitado' : 'Deshabilitado'}
                      </span>
                    </div>
                    <p className="text-xs font-body text-gray-400 mt-0.5">
                      {s.duracion_minutos} min · ${Number(s.precio).toLocaleString('es-CO')} · {s.total_citas} cita{s.total_citas === 1 ? '' : 's'} en historial
                      {s.proximas > 0 && ` · ${s.proximas} próxima${s.proximas === 1 ? '' : 's'}`}
                    </p>
                    {s.descripcion && <p className="text-xs font-body text-gray-500 mt-0.5">{s.descripcion}</p>}
                    <p className="text-xs font-body text-verde-700 mt-1.5">
                      🕘 {s.horario_propio
                        ? (lineas.length ? lineas.join(' · ') : <span style={{ color:'#b91c1c' }}>Horario propio sin días: no se puede agendar</span>)
                        : 'Horario general de atención'}
                    </p>
                    <p className="text-xs font-body mt-0.5" style={{ color: s.cupos_semana != null && s.usadas_semana >= s.cupos_semana ? '#b91c1c' : '#99631f' }}>
                      {s.cupos_semana != null
                        ? `Esta semana: ${s.usadas_semana} de ${s.cupos_semana} cupos usados`
                        : `Esta semana: ${s.usadas_semana} agendado${s.usadas_semana === 1 ? '' : 's'} · sin límite semanal`}
                      {s.cupos_dia != null && ` · máx. ${s.cupos_dia} por día`}
                    </p>
                  </div>
                </div>
                <div className="flex gap-3">
                  <button onClick={() => setModal(s)} aria-label={`Editar ${s.nombre}`} title="Horario y cupos" className="text-verde-700 flex items-center gap-1 text-xs font-body"><Pencil size={16} /> Editar</button>
                  <button onClick={() => eliminar(s)} aria-label={`Quitar ${s.nombre}`} className="text-red-600"><Trash2 size={16} /></button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {modal && <ModalServicio servicio={modal.id ? modal : null} onClose={() => setModal(null)} onSave={() => { setModal(null); cargar(); }} />}
    </>
  );
}

// ─────────────────────────────────────────────────────────
// RESUMEN SEMANAL: cruza cada masaje con su horario, espacios y citas de la semana
// ─────────────────────────────────────────────────────────
const sumarDias = (iso, n) => { const d = new Date(`${iso}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const fechaCorta = (iso) => new Date(`${iso}T00:00:00Z`).toLocaleDateString('es-CO', { day: 'numeric', month: 'short', timeZone: 'UTC' });

function ResumenSemanal() {
  const [fecha, setFecha] = useState(hoyISO());
  const [datos, setDatos] = useState(null);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState(false);

  const cargar = useCallback(() => {
    setCargando(true); setError(false);
    api.get(`/admin/citas/resumen-semanal?fecha=${fecha}`)
      .then(r => setDatos(r.data))
      .catch(() => setError(true))
      .finally(() => setCargando(false));
  }, [fecha]);
  useEffect(() => { cargar(); }, [cargar]);

  const boton = { padding:'6px 10px', border:'1px solid #dcd8c9', background:'white', cursor:'pointer', fontFamily:'var(--font-marca)', fontSize:'0.85rem', color:'#0f3c27', display:'inline-flex', alignItems:'center', gap:4 };

  return (
    <>
      <div className="flex items-center gap-2 mb-4 flex-wrap">
        <button style={boton} onClick={() => setFecha(f => sumarDias(f, -7))} aria-label="Semana anterior"><ChevronLeft size={15} /></button>
        <button style={boton} onClick={() => setFecha(hoyISO())}>Esta semana</button>
        <button style={boton} onClick={() => setFecha(f => sumarDias(f, 7))} aria-label="Semana siguiente"><ChevronRight size={15} /></button>
        {datos && <span className="font-display font-bold text-verde-900 ml-2">{fechaCorta(datos.semana.inicio)} – {fechaCorta(datos.semana.fin)}</span>}
        <button style={{ ...boton, marginLeft:'auto' }} onClick={cargar} aria-label="Actualizar"><RefreshCw size={14} /></button>
      </div>

      {cargando && !datos ? <p className="text-sm font-body text-gray-400">Cargando...</p>
        : error ? <p className="text-sm font-body" style={{ color:'#b91c1c' }}>No se pudo cargar el resumen.</p>
        : datos && (
        <div className="space-y-4">
          {datos.servicios.length === 0 && <p className="text-sm font-body text-gray-400">Aún no hay masajes creados.</p>}
          {datos.servicios.map(sv => {
            const llena = sv.cupos_semana != null && sv.usadas_semana >= sv.cupos_semana;
            const pct = sv.cupos_semana ? Math.min(100, Math.round((sv.usadas_semana / sv.cupos_semana) * 100)) : 0;
            return (
              <div key={sv.id} className="bg-white border border-gray-100" style={{ opacity: sv.activo ? 1 : 0.65 }}>
                <div className="flex items-center justify-between gap-3 flex-wrap px-4 py-3 border-b border-gray-100">
                  <div>
                    <p className="font-display font-bold text-verde-900">
                      {sv.nombre} {!sv.activo && <span className="text-[11px] font-body font-bold px-2 py-0.5 rounded ml-1" style={{ background:'#f6f3eb', color:'#9dbfa9' }}>Deshabilitado</span>}
                    </p>
                    <p className="text-xs font-body text-gray-400">{sv.duracion_minutos} min · {sv.horario_propio ? 'horario propio' : 'horario general'}{sv.cupos_dia != null && ` · máx. ${sv.cupos_dia} por día`}</p>
                  </div>
                  <div style={{ minWidth:170 }}>
                    <p className="text-xs font-body font-bold" style={{ color: llena ? '#b91c1c' : '#214f39', margin:0 }}>
                      {sv.cupos_semana != null ? `${sv.usadas_semana} de ${sv.cupos_semana} cupos${llena ? ' · lleno' : ''}` : `${sv.usadas_semana} agendado${sv.usadas_semana === 1 ? '' : 's'} · sin límite`}
                    </p>
                    {sv.cupos_semana != null && (
                      <div style={{ height:6, background:'#f1eee4', marginTop:4 }} role="progressbar" aria-valuenow={sv.usadas_semana} aria-valuemin={0} aria-valuemax={sv.cupos_semana}>
                        <div style={{ width:`${pct}%`, height:'100%', background: llena ? '#b91c1c' : '#2f6549' }} />
                      </div>
                    )}
                  </div>
                </div>
                <div className="overflow-x-auto">
                  <div style={{ display:'grid', gridTemplateColumns:'repeat(7, minmax(92px, 1fr))', minWidth:660 }}>
                    {sv.dias.slice().sort((a, b) => ORDEN_SEMANA.indexOf(a.dia_semana) - ORDEN_SEMANA.indexOf(b.dia_semana)).map(d => {
                      const hoy = d.fecha === datos.hoy;
                      const diaLleno = sv.cupos_dia != null && d.citas >= sv.cupos_dia && d.espacios > 0;
                      return (
                        <div key={d.fecha} style={{ padding:'8px 8px 10px', borderRight:'1px solid #f6f3eb', background: hoy ? '#fbf7ee' : undefined }}>
                          <p style={{ margin:0, fontFamily:'var(--font-marca)', fontSize:'0.8rem', color:'#16422e', fontWeight: hoy ? 'bold' : 'normal' }}>
                            {DIAS_CORTOS[d.dia_semana]} {Number(d.fecha.slice(8))}
                          </p>
                          {d.franjas.length === 0 ? (
                            <p style={{ margin:'6px 0 0', fontFamily:'var(--font-marca)', fontSize:'0.75rem', color:'#c9c5b6' }}>Cerrado</p>
                          ) : (
                            <>
                              {d.franjas.map((f, i) => <p key={i} style={{ margin:'4px 0 0', fontFamily:'var(--font-marca)', fontSize:'0.74rem', color:'#2f6549' }}>{f.hora_inicio}–{f.hora_fin}</p>)}
                              <p style={{ margin:'6px 0 0', fontFamily:'var(--font-marca)', fontSize:'0.78rem', fontWeight:'bold', color: diaLleno ? '#b91c1c' : '#0f3c27' }}>
                                {d.citas} cita{d.citas === 1 ? '' : 's'} <span style={{ fontWeight:'normal', color:'#9dbfa9' }}>/ {d.espacios} espacios</span>
                              </p>
                            </>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            );
          })}
          <p className="text-xs font-body text-gray-400">Los “espacios” son las horas posibles según el horario y la duración del masaje. Las citas cuentan desde que se reservan (incluye las que esperan el pago).</p>
        </div>
      )}
    </>
  );
}

// ─────────────────────────────────────────────────────────
// HORARIO DE ATENCIÓN
// ─────────────────────────────────────────────────────────
function HorarioAtencion() {
  const [dias, setDias] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [guardando, setGuardando] = useState(false);

  useEffect(() => {
    api.get('/admin/citas/horario').then(r => setDias(r.data.horario)).finally(() => setCargando(false));
  }, []);

  const actualizar = (dia_semana, campo, valor) => {
    setDias(prev => prev.map(d => d.dia_semana === dia_semana ? { ...d, [campo]: valor } : d));
  };

  const guardar = async () => {
    setGuardando(true);
    try {
      await api.put('/admin/citas/horario', { dias });
      Swal.fire({ icon: 'success', title: 'Horario actualizado', timer: 1400, showConfirmButton: false, toast: true, position: 'top-end' });
    } catch (err) {
      Swal.fire({ icon: 'error', title: 'Error', text: err.response?.data?.mensaje || 'No se pudo guardar', confirmButtonColor: '#0f3c27' });
    } finally { setGuardando(false); }
  };

  if (cargando) return <p className="text-sm font-body text-gray-400">Cargando horario...</p>;

  return (
    <div className="bg-white border border-gray-100 p-5">
      <div className="space-y-2">
        {dias.map(d => (
          <div key={d.dia_semana} className="flex items-center gap-3 py-2 border-b border-gray-50 last:border-0 flex-wrap">
            <label className="flex items-center gap-2 w-28 shrink-0">
              <input type="checkbox" checked={d.activo} onChange={e => actualizar(d.dia_semana, 'activo', e.target.checked)} className="w-4 h-4 accent-verde-900" />
              <span className="text-sm font-body text-verde-800">{DIAS[d.dia_semana]}</span>
            </label>
            <input type="time" value={d.hora_apertura?.slice(0,5)} disabled={!d.activo}
              onChange={e => actualizar(d.dia_semana, 'hora_apertura', e.target.value + ':00')}
              className="border border-crema-300 px-2 py-1 text-sm font-body disabled:opacity-40" />
            <span className="text-gray-400 text-sm">a</span>
            <input type="time" value={d.hora_cierre?.slice(0,5)} disabled={!d.activo}
              onChange={e => actualizar(d.dia_semana, 'hora_cierre', e.target.value + ':00')}
              className="border border-crema-300 px-2 py-1 text-sm font-body disabled:opacity-40" />
          </div>
        ))}
      </div>
      <button onClick={guardar} disabled={guardando} className="btn-primary mt-4 flex items-center gap-2">
        <Save size={15} /> {guardando ? 'Guardando...' : 'Guardar horario'}
      </button>
    </div>
  );
}

// ─────────────────────────────────────────────────────────
export default function AdminCitas() {
  const [tab, setTab] = useState('agenda');

  return (
    <AdminSidebar>
      <h1 className="font-display text-2xl font-bold text-verde-900 flex items-center gap-3 mb-5">
        <Calendar size={26} className="text-dorado-500" /> Citas y masajes
      </h1>

      <div role="tablist" className="flex gap-1 mb-6 border-b border-gray-200">
        {TABS.map(t => (
          <button key={t.id} role="tab" aria-selected={tab === t.id} onClick={() => setTab(t.id)}
            className={`font-body text-sm px-4 py-2.5 border-b-2 transition-colors ${tab === t.id ? 'border-dorado-500 text-verde-900 font-semibold' : 'border-transparent text-gray-400'}`}>
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'agenda' && <AgendaDelDia />}
      {tab === 'servicios' && <ServiciosMasaje />}
      {tab === 'resumen' && <ResumenSemanal />}
      {tab === 'horario' && <HorarioAtencion />}
    </AdminSidebar>
  );
}
