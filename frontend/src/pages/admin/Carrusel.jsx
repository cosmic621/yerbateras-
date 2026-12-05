import { useEffect, useRef, useState } from 'react';
import { Plus, Pencil, Trash2, X, Eye, EyeOff, Monitor, Smartphone, Move, RotateCcw, AlertTriangle } from 'lucide-react';
import AdminSidebar from '../../components/admin/AdminSidebar';
import ImagenEncuadrada from '../../components/ui/ImagenEncuadrada';
import api from '../../services/api';
import Swal from 'sweetalert2';

const inp = { width:'100%', padding:'9px 12px', border:'1px solid #dcd8c9', fontFamily:'var(--font-marca)', fontSize:'0.95rem', color:'#0f3c27', background:'#fbfaf6', outline:'none', boxSizing:'border-box' };
const lbl = { display:'block', fontFamily:'var(--font-marca)', fontSize:'0.85rem', color:'#16422e', margin:'12px 0 4px' };
const limitar = (n) => Math.min(100, Math.max(0, n));

// Marco de vista previa. Muestra la imagen como se verá en la portada y se puede arrastrar
// para elegir qué parte queda visible. Usa los mismos cálculos que ImagenEncuadrada.
function MarcoEncuadre({ src, f, nat, onMover, titulo, subtitulo, boton, aspecto, Icono, etiqueta }) {
  const ref = useRef(null);
  const arrastre = useRef(null);
  const completa = f.ajuste === 'completa';

  const bajar = (e) => {
    if (completa) return;
    e.currentTarget.setPointerCapture?.(e.pointerId);
    arrastre.current = { x: e.clientX, y: e.clientY, px: f.pos_x, py: f.pos_y };
  };
  const mover = (e) => {
    const a = arrastre.current;
    if (!a || !nat || !ref.current) return;
    const { width: W, height: H } = ref.current.getBoundingClientRect();
    const base = Math.max(W / nat.w, H / nat.h);                 // escala para "llenar" el marco
    const sobraX = nat.w * base * f.zoom - W;                    // píxeles de imagen que se salen del marco
    const sobraY = nat.h * base * f.zoom - H;
    onMover(
      sobraX > 0.5 ? limitar(a.px - ((e.clientX - a.x) / sobraX) * 100) : f.pos_x,
      sobraY > 0.5 ? limitar(a.py - ((e.clientY - a.y) / sobraY) * 100) : f.pos_y,
    );
  };
  const soltar = () => { arrastre.current = null; };

  return (
    <div style={{ containerType:'inline-size' }}>
      <p style={{ margin:'0 0 4px', fontFamily:'var(--font-marca)', fontSize:'0.8rem', color:'#2f6549', display:'flex', alignItems:'center', gap:5 }}>
        <Icono size={13} /> {etiqueta}
      </p>
      <div ref={ref} onPointerDown={bajar} onPointerMove={mover} onPointerUp={soltar} onPointerCancel={soltar}
        style={{ position:'relative', overflow:'hidden', width:'100%', aspectRatio: aspecto, background:'#0f3c27',
                 cursor: completa ? 'default' : 'grab', touchAction:'none', outline:'2px solid #c6a15b', outlineOffset:1 }}>
        <ImagenEncuadrada src={src} x={f.pos_x} y={f.pos_y} zoom={f.zoom} ajuste={f.ajuste} />
        <div style={{ position:'absolute', inset:0, background:'linear-gradient(to top, rgba(15,60,39,.7), rgba(15,60,39,.2) 50%, transparent)', pointerEvents:'none' }} />
        {(titulo || subtitulo || boton) && (
          <div style={{ position:'absolute', left:0, right:0, bottom:0, padding:'0 8px 10px', textAlign:'center', color:'white', pointerEvents:'none', fontFamily:'var(--font-marca)' }}>
            {titulo && <div style={{ fontSize:'clamp(.8rem, 5cqw, 1.5rem)', lineHeight:1.1, textShadow:'0 1px 3px rgba(0,0,0,.5)' }}>{titulo}</div>}
            {subtitulo && <div style={{ fontSize:'.7rem', marginTop:2, textShadow:'0 1px 3px rgba(0,0,0,.5)' }}>{subtitulo}</div>}
            {boton && <span style={{ display:'inline-block', marginTop:5, padding:'2px 10px', background:'rgba(255,255,255,.9)', color:'#0f3c27', fontSize:'.7rem' }}>{boton}</span>}
          </div>
        )}
      </div>
    </div>
  );
}

function Modal({ banner, onClose, onSave }) {
  const edit = !!banner?.id;
  const [f, setF] = useState({
    titulo: banner?.titulo || '', subtitulo: banner?.subtitulo || '', boton_texto: banner?.boton_texto || '', boton_url: banner?.boton_url || '',
    orden: banner?.orden ?? 0, activo: banner?.activo ?? true,
    pos_x: banner?.pos_x ?? 50, pos_y: banner?.pos_y ?? 50, zoom: Number(banner?.zoom ?? 1), ajuste: banner?.ajuste || 'cubrir',
  });
  const [img, setImg] = useState(null);                 // archivo nuevo elegido
  const [vista, setVista] = useState(banner?.imagen_url || '');   // lo que se ve en los marcos (archivo nuevo o la actual)
  const [nat, setNat] = useState(null);                 // tamaño real de la imagen
  const [cargando, setCargando] = useState(false);
  const set = (k, v) => setF(x => ({ ...x, [k]: v }));

  // Vista previa del archivo ANTES de subirlo
  useEffect(() => {
    if (!img) return;
    const url = URL.createObjectURL(img);
    setVista(url);
    return () => URL.revokeObjectURL(url);
  }, [img]);

  useEffect(() => {
    setNat(null);
    if (!vista) return;
    const im = new Image();
    im.onload = () => setNat({ w: im.naturalWidth, h: im.naturalHeight });
    im.src = vista;
  }, [vista]);

  const elegirArchivo = (e) => {
    const archivo = e.target.files[0];
    if (!archivo) return;
    setImg(archivo);
    setF(x => ({ ...x, pos_x: 50, pos_y: 50, zoom: 1, ajuste: 'cubrir' }));   // imagen nueva: se empieza centrada
  };

  const guardar = async () => {
    if (!edit && !img) return Swal.fire({ icon: 'warning', title: 'Elige una imagen', confirmButtonColor: '#0f3c27' });
    setCargando(true);
    try {
      const fd = new FormData();
      Object.entries(f).forEach(([k, v]) => fd.append(k, v));
      if (img) fd.append('imagen', img);
      const cfg = { headers: { 'Content-Type': 'multipart/form-data' } };
      if (edit) await api.put(`/admin/banners/${banner.id}`, fd, cfg); else await api.post('/admin/banners', fd, cfg);
      onSave();
    } catch (err) {
      Swal.fire({ icon: 'error', title: 'Error', text: err.response?.data?.mensaje || err.message, confirmButtonColor: '#0f3c27' });
    } finally { setCargando(false); }
  };

  const mover = (x, y) => setF(v => ({ ...v, pos_x: Math.round(x), pos_y: Math.round(y) }));
  const centrar = () => setF(v => ({ ...v, pos_x: 50, pos_y: 50, zoom: 1 }));
  const pequena = nat && nat.w < 1600;
  const completa = f.ajuste === 'completa';

  return (
    <div style={{ position:'fixed', inset:0, background:'rgba(0,0,0,.5)', zIndex:100, display:'flex', justifyContent:'center', padding:'2rem 1rem', overflowY:'auto' }}>
      <div style={{ background:'white', width:'100%', maxWidth:640, height:'fit-content' }}>
        <div style={{ display:'flex', justifyContent:'space-between', padding:'16px 20px', background:'#0f3c27' }}>
          <p style={{ margin:0, fontFamily:'var(--font-marca)', fontSize:'1.1rem', color:'#f6f3eb' }}>{edit ? 'Editar imagen' : 'Nueva imagen del carrusel'}</p>
          <button onClick={onClose} aria-label="Cerrar" style={{ background:'none', border:'none', cursor:'pointer', color:'#9dbfa9' }}><X size={18} /></button>
        </div>
        <div style={{ padding:'4px 20px 20px' }}>
          <label style={lbl}>Imagen * (horizontal, mínimo 1600 px de ancho){edit && ' — sube otra solo si quieres cambiarla'}</label>
          <input type="file" accept="image/png,image/jpeg,image/webp" onChange={elegirArchivo} style={{ ...inp, padding:6 }} />

          {/* ── Encuadre: se ve ANTES de subir ── */}
          {vista && (
            <div style={{ marginTop:16, padding:14, background:'#f6f3eb', border:'1px solid #ebe7dc' }}>
              <p style={{ margin:'0 0 2px', fontFamily:'var(--font-marca)', fontSize:'1rem', color:'#0f3c27', display:'flex', alignItems:'center', gap:6 }}>
                <Move size={15} /> Encuadre de la imagen
              </p>
              <p style={{ margin:'0 0 10px', fontFamily:'var(--font-marca)', fontSize:'0.8rem', color:'#2f6549' }}>
                {completa
                  ? 'Se mostrará la imagen completa, sin recortar (con un fondo suave a los lados).'
                  : 'Arrastra la imagen dentro de cada marco para elegir qué parte se ve. Lo que queda fuera del marco se recorta.'}
              </p>

              {pequena && (
                <p style={{ margin:'0 0 10px', padding:'6px 10px', background:'#fff7e6', border:'1px solid #f0d9a8', color:'#99631f', fontFamily:'var(--font-marca)', fontSize:'0.8rem', display:'flex', gap:6, alignItems:'center' }}>
                  <AlertTriangle size={14} /> Esta imagen mide {nat.w} px de ancho; en pantallas grandes puede verse borrosa.
                </p>
              )}

              <div style={{ display:'grid', gridTemplateColumns:'minmax(0,1fr) minmax(0,.42fr)', gap:12, alignItems:'end' }}>
                <MarcoEncuadre src={vista} f={f} nat={nat} onMover={mover} titulo={f.titulo} subtitulo={f.subtitulo} boton={f.boton_texto}
                  aspecto="3 / 1" Icono={Monitor} etiqueta="En computador" />
                <MarcoEncuadre src={vista} f={f} nat={nat} onMover={mover} titulo={f.titulo} subtitulo={f.subtitulo} boton={f.boton_texto}
                  aspecto="4 / 5" Icono={Smartphone} etiqueta="En celular" />
              </div>

              <label style={{ display:'flex', gap:8, alignItems:'center', marginTop:12, fontFamily:'var(--font-marca)', fontSize:'0.9rem', color:'#16422e', cursor:'pointer' }}>
                <input type="checkbox" checked={completa} onChange={e => set('ajuste', e.target.checked ? 'completa' : 'cubrir')} />
                Mostrar la imagen completa, sin recortar
              </label>

              {!completa && (
                <div style={{ display:'flex', alignItems:'center', gap:10, marginTop:10, flexWrap:'wrap' }}>
                  <label htmlFor="zoom-banner" style={{ fontFamily:'var(--font-marca)', fontSize:'0.85rem', color:'#16422e' }}>Acercar</label>
                  <input id="zoom-banner" type="range" min="1" max="3" step="0.05" value={f.zoom} onChange={e => set('zoom', Number(e.target.value))} style={{ flex:1, minWidth:120, accentColor:'#0f3c27' }} />
                  <span style={{ fontFamily:'var(--font-marca)', fontSize:'0.85rem', color:'#2f6549', width:34 }}>{f.zoom.toFixed(1)}×</span>
                  <button type="button" onClick={centrar} style={{ display:'inline-flex', alignItems:'center', gap:4, padding:'5px 10px', background:'white', border:'1px solid #dcd8c9', cursor:'pointer', fontFamily:'var(--font-marca)', fontSize:'0.8rem', color:'#0f3c27' }}>
                    <RotateCcw size={12} /> Centrar
                  </button>
                </div>
              )}
              <p style={{ margin:'8px 0 0', fontFamily:'var(--font-marca)', fontSize:'0.75rem', color:'#6c9d83' }}>
                Tip: si la imagen tiene texto, usa “Mostrar la imagen completa” para que no se corte. La franja inferior se oscurece un poco para que se lea el título.
              </p>
            </div>
          )}

          <label style={lbl}>Título (opcional)</label><input style={inp} value={f.titulo} onChange={e => set('titulo', e.target.value)} />
          <label style={lbl}>Texto corto (opcional)</label><input style={inp} value={f.subtitulo} onChange={e => set('subtitulo', e.target.value)} />
          <div style={{ display:'grid', gridTemplateColumns:'1fr 1fr', gap:10 }}>
            <div><label style={lbl}>Texto del botón</label><input style={inp} value={f.boton_texto} onChange={e => set('boton_texto', e.target.value)} placeholder="Ver regalos" /></div>
            <div><label style={lbl}>Enlace del botón</label><input style={inp} value={f.boton_url} onChange={e => set('boton_url', e.target.value)} placeholder="/tienda" /></div>
          </div>
          <label style={lbl}>Orden (1 sale primero)</label><input type="number" style={{ ...inp, width:100 }} value={f.orden} onChange={e => set('orden', e.target.value)} />
          <label style={{ display:'flex', gap:8, alignItems:'center', marginTop:14, fontFamily:'var(--font-marca)' }}>
            <input type="checkbox" checked={f.activo} onChange={e => set('activo', e.target.checked)} /> Visible en la portada
          </label>
          <button onClick={guardar} disabled={cargando} className="btn-primary w-full" style={{ marginTop:18 }}>{cargando ? 'Guardando...' : 'Guardar'}</button>
        </div>
      </div>
    </div>
  );
}

export default function AdminCarrusel() {
  const [banners, setBanners] = useState([]);
  const [modal, setModal] = useState(null);
  const cargar = () => api.get('/admin/banners').then(r => setBanners(r.data.banners || []));
  useEffect(() => { cargar(); }, []);

  const alternar = async (b) => {
    const fd = new FormData();
    ['titulo','subtitulo','boton_texto','boton_url'].forEach(k => fd.append(k, b[k] || ''));
    fd.append('orden', b.orden); fd.append('activo', !b.activo);     // el encuadre no se envía: el servidor conserva el que tenía
    await api.put(`/admin/banners/${b.id}`, fd, { headers: { 'Content-Type': 'multipart/form-data' } });
    cargar();
  };
  const eliminar = async (b) => {
    const r = await Swal.fire({ icon: 'warning', title: 'Quitar esta imagen del carrusel', showCancelButton: true, confirmButtonText: 'Quitar', confirmButtonColor: '#b91c1c' });
    if (r.isConfirmed) { await api.delete(`/admin/banners/${b.id}`); cargar(); }
  };

  return (
    <AdminSidebar>
      {modal !== null && <Modal banner={modal} onClose={() => setModal(null)} onSave={() => { setModal(null); cargar(); }} />}
      <div style={{ maxWidth: 900 }}>
        <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:8 }}>
          <h1 style={{ fontFamily:'var(--font-marca)', fontSize:'1.4rem', color:'#0f3c27', margin:0 }}>Carrusel de la portada</h1>
          <button onClick={() => setModal({})} className="btn-primary !py-2"><Plus size={15} /> Nueva imagen</button>
        </div>
        <p style={{ fontFamily:'var(--font-marca)', color:'#2f6549', marginTop:0, marginBottom:20 }}>
          Estas imágenes se muestran en la portada, una tras otra. Al subir una, podrás elegir el encuadre y ver cómo queda en computador y en celular. Si no hay ninguna, se ve una portada sencilla.
        </p>
        <div style={{ display:'grid', gap:12 }}>
          {banners.map(b => (
            <div key={b.id} style={{ display:'flex', gap:14, alignItems:'center', flexWrap:'wrap', background:'white', border:'1px solid #ebe7dc', padding:10, opacity: b.activo ? 1 : 0.55 }}>
              <div style={{ position:'relative', overflow:'hidden', width:150, height:70, maxWidth:'100%', background:'#0f3c27', flexShrink:0 }}>
                <ImagenEncuadrada src={b.imagen_url} x={b.pos_x} y={b.pos_y} zoom={b.zoom} ajuste={b.ajuste} />
              </div>
              <div style={{ flex:'1 1 140px', minWidth:0, fontFamily:'var(--font-marca)', color:'#0f3c27' }}>
                <p style={{ margin:0, fontSize:'1.05rem' }}>{b.titulo || <i style={{ color:'#9dbfa9' }}>Sin título</i>}</p>
                <p style={{ margin:0, fontSize:'0.85rem', color:'#6c9d83' }}>
                  Orden {b.orden}{b.boton_url ? ` · botón → ${b.boton_url}` : ''} · {b.ajuste === 'completa' ? 'imagen completa' : 'encuadre personalizado'}
                </p>
              </div>
              <button onClick={() => alternar(b)} title={b.activo ? 'Ocultar' : 'Mostrar'} style={{ background:'none', border:'none', cursor:'pointer', color: b.activo ? '#2f6549' : '#99631f' }}>{b.activo ? <Eye size={17} /> : <EyeOff size={17} />}</button>
              <button onClick={() => setModal(b)} title="Editar y encuadrar" style={{ background:'none', border:'none', cursor:'pointer', color:'#1d4ed8' }}><Pencil size={16} /></button>
              <button onClick={() => eliminar(b)} title="Quitar" style={{ background:'none', border:'none', cursor:'pointer', color:'#b91c1c' }}><Trash2 size={16} /></button>
            </div>
          ))}
          {banners.length === 0 && <p style={{ fontFamily:'var(--font-marca)', color:'#6c9d83', textAlign:'center', padding:'2rem' }}>Aún no hay imágenes en el carrusel</p>}
        </div>
      </div>
    </AdminSidebar>
  );
}
