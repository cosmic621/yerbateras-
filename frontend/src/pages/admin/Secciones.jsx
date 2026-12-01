import { useEffect, useState } from 'react';
import { Plus, Trash2, Sparkles, Pencil } from 'lucide-react';
import AdminSidebar from '../../components/admin/AdminSidebar';
import api from '../../services/api';
import Swal from 'sweetalert2';

const Switch = ({ on, onChange }) => (
  <button onClick={onChange} role="switch" aria-checked={on}
    style={{ width: 46, height: 26, borderRadius: 13, border: 'none', cursor: 'pointer', position: 'relative', background: on ? '#2f6549' : '#c9c5b6', transition: 'background .2s', flexShrink: 0 }}>
    <span style={{ position: 'absolute', top: 3, left: on ? 23 : 3, width: 20, height: 20, borderRadius: '50%', background: 'white', transition: 'left .2s' }} />
  </button>
);

const Fila = ({ s, onToggle, onDelete, onEdit }) => (
  <div style={{ display: 'flex', alignItems: 'center', gap: 14, padding: '14px 16px', background: 'white', border: '1px solid #ebe7dc', marginBottom: 8 }}>
    <Switch on={s.activa} onChange={() => onToggle(s)} />
    <div style={{ flex: 1, minWidth: 0 }}>
      <p style={{ margin: 0, fontFamily: 'var(--font-marca)', fontWeight: 'bold', color: '#0f3c27' }}>{s.nombre}</p>
      <p style={{ margin: '2px 0 0', fontFamily: 'var(--font-marca)', fontSize: '0.78rem', color: '#6c9d83' }}>
        {s.descripcion || ''}{s.tipo === 'temporada' ? ` · ${s.total_productos} producto(s) activos con esta temporada` : ''}
      </p>
    </div>
    <span style={{ fontFamily: 'var(--font-marca)', fontSize: '0.72rem', fontWeight: 'bold', color: s.activa ? '#2f6549' : '#99631f' }}>{s.activa ? 'VISIBLE' : 'OCULTA'}</span>
    <button onClick={() => onEdit(s)} title="Editar" aria-label={`Editar ${s.nombre}`} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#1d4ed8' }}><Pencil size={16} /></button>
    {!s.es_sistema && <button onClick={() => onDelete(s)} title="Eliminar" style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#b91c1c' }}><Trash2 size={16} /></button>}
  </div>
);

export default function AdminSecciones() {
  const [secciones, setSecciones] = useState([]);
  const [cargando, setCargando] = useState(true);

  const cargar = () => api.get('/admin/secciones').then(r => setSecciones(r.data.secciones || [])).finally(() => setCargando(false));
  useEffect(() => { cargar(); }, []);

  const toggle = async (s) => {
    try { await api.patch(`/admin/secciones/${s.clave}`, { activa: !s.activa }); cargar(); }
    catch (err) { Swal.fire({ icon: 'error', title: 'Error', text: err.response?.data?.mensaje || 'No se pudo actualizar', confirmButtonColor: '#0f3c27' }); }
  };

  const nueva = async () => {
    const { value: v } = await Swal.fire({
      title: 'Nueva temporada', html: '<input id="n" class="swal2-input" placeholder="Nombre (ej. Día de la Madre)"><input id="d" class="swal2-input" placeholder="Texto corto (opcional)">',
      showCancelButton: true, confirmButtonText: 'Crear', confirmButtonColor: '#0f3c27',
      preConfirm: () => ({ nombre: document.getElementById('n').value, descripcion: document.getElementById('d').value }),
    });
    if (!v?.nombre?.trim()) return;
    try { await api.post('/admin/secciones', v); cargar(); }
    catch (err) { Swal.fire({ icon: 'error', title: 'Error', text: err.response?.data?.mensaje || 'No se pudo crear', confirmButtonColor: '#0f3c27' }); }
  };

  // Editar nombre, texto corto y orden (la clave interna no cambia, así no se pierde nada de lo enlazado)
  const editar = async (s) => {
    const esc = (t) => String(t ?? '').replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
    const { value: v } = await Swal.fire({
      title: s.tipo === 'temporada' ? 'Editar temporada' : 'Editar sección',
      html: `<div style="text-align:left">
        <label style="font-size:.85rem">Nombre</label><input id="e-n" class="swal2-input" style="margin:4px 0 10px;width:100%" maxlength="100" value="${esc(s.nombre)}">
        <label style="font-size:.85rem">Texto corto (opcional)</label><input id="e-d" class="swal2-input" style="margin:4px 0 10px;width:100%" maxlength="255" value="${esc(s.descripcion)}">
        <label style="font-size:.85rem">Orden en el menú (1 sale primero)</label><input id="e-o" type="number" min="0" max="999" class="swal2-input" style="margin:4px 0 0;width:100%" value="${esc(s.orden ?? 0)}">
      </div>`,
      showCancelButton: true, confirmButtonText: 'Guardar', cancelButtonText: 'Cancelar', confirmButtonColor: '#0f3c27',
      focusConfirm: false,
      preConfirm: () => {
        const nombre = document.getElementById('e-n').value.trim();
        const orden = document.getElementById('e-o').value;
        if (nombre.length < 2) { Swal.showValidationMessage('Escribe un nombre (mínimo 2 letras)'); return false; }
        if (orden === '' || !Number.isInteger(Number(orden)) || Number(orden) < 0 || Number(orden) > 999) { Swal.showValidationMessage('El orden debe ser un número entre 0 y 999'); return false; }
        return { nombre, descripcion: document.getElementById('e-d').value.trim(), orden: Number(orden) };
      },
    });
    if (!v) return;
    try {
      await api.patch(`/admin/secciones/${s.clave}`, v);
      Swal.fire({ icon: 'success', title: 'Guardado', timer: 1200, showConfirmButton: false, toast: true, position: 'top-end' });
      cargar();
    } catch (err) {
      Swal.fire({ icon: 'error', title: 'Error', text: err.response?.data?.mensaje || 'No se pudo guardar', confirmButtonColor: '#0f3c27' });
    }
  };

  const eliminar = async (s) => {
    const r = await Swal.fire({ icon: 'warning', title: `Eliminar "${s.nombre}"`, text: 'Sus productos quedarán sin temporada.', showCancelButton: true, confirmButtonText: 'Eliminar', confirmButtonColor: '#b91c1c' });
    if (r.isConfirmed) { await api.delete(`/admin/secciones/${s.clave}`); cargar(); }
  };

  const modulos = secciones.filter(s => s.tipo === 'modulo');
  const temporadas = secciones.filter(s => s.tipo === 'temporada');
  const h2 = { fontFamily: 'var(--font-marca)', fontSize: '1rem', fontWeight: 'bold', color: '#0f3c27', margin: '24px 0 10px' };

  return (
    <AdminSidebar>
      <div style={{ maxWidth: 760 }}>
        <h1 style={{ fontFamily: 'var(--font-marca)', fontSize: '1.4rem', fontWeight: 'bold', color: '#0f3c27', margin: 0 }}>Secciones y temporadas</h1>
        <p style={{ fontFamily: 'var(--font-marca)', fontSize: '0.84rem', color: '#2f6549', marginTop: 6 }}>
          Prende o apaga partes del sitio. Al apagar una temporada, también se ocultan los productos y kits que tengan esa temporada.
        </p>
        {cargando ? <p>Cargando...</p> : (
          <>
            <h2 style={h2}>Servicios y secciones del sitio</h2>
            {modulos.map(s => <Fila key={s.clave} s={s} onToggle={toggle} onDelete={eliminar} onEdit={editar} />)}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <h2 style={h2}><Sparkles size={15} style={{ verticalAlign: -2 }} /> Temporadas</h2>
              <button onClick={nueva} className="btn-primary !py-2"><Plus size={14} /> Nueva temporada</button>
            </div>
            {temporadas.map(s => <Fila key={s.clave} s={s} onToggle={toggle} onDelete={eliminar} onEdit={editar} />)}
            {temporadas.length === 0 && <p style={{ fontFamily: 'var(--font-marca)', fontSize: '0.85rem', color: '#6c9d83' }}>Aún no hay temporadas. Crea una con “Nueva temporada”.</p>}
            <p style={{ fontFamily: 'var(--font-marca)', fontSize: '0.78rem', color: '#6c9d83', marginTop: 14 }}>
              Con el lápiz puedes cambiar el nombre, el texto y el orden. Para asignar un producto o kit a una temporada, edítalo en <b>Productos</b> y elige la temporada. Los masajes se activan/desactivan uno a uno en <b>Citas</b>.
            </p>
          </>
        )}
      </div>
    </AdminSidebar>
  );
}
