// Imagen con el encuadre que eligió el equipo en Admin → Carrusel.
//  - x / y   : punto de la imagen que debe quedar visible (0-100, 50 = centro)
//  - zoom    : 1 = sin acercar, hasta 3
//  - ajuste  : 'cubrir'   → llena el espacio (recorta lo que sobra, respetando x / y)
//              'completa' → se ve TODA la imagen, con un fondo suave a los lados
// Se usa igual en la portada y en el editor del admin, así lo que se ve al encuadrar es lo que se publica.
// Ocupa todo el contenedor (position: absolute), que debe ser "relative" y con overflow oculto.
export default function ImagenEncuadrada({ src, x = 50, y = 50, zoom = 1, ajuste = 'cubrir', alt = '', eager = false }) {
  if (ajuste === 'completa') {
    return (
      <div className="absolute inset-0 overflow-hidden bg-verde-900">
        <img src={src} alt="" aria-hidden="true" draggable={false} className="absolute inset-0 w-full h-full object-cover scale-110 blur-2xl opacity-60" />
        <img src={src} alt={alt} draggable={false} loading={eager ? 'eager' : 'lazy'} className="absolute inset-0 w-full h-full object-contain" />
      </div>
    );
  }
  const z = Number(zoom) || 1;
  return (
    <img
      src={src} alt={alt} draggable={false} loading={eager ? 'eager' : 'lazy'}
      className="absolute inset-0 w-full h-full object-cover select-none"
      style={{ objectPosition: `${x}% ${y}%`, transform: z > 1 ? `scale(${z})` : undefined, transformOrigin: `${x}% ${y}%` }}
    />
  );
}
