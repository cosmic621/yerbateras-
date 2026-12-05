import { useEffect, useState } from 'react';

// true cuando la pantalla es de celular (menos de `ancho` px). Se actualiza solo si se gira el teléfono.
export default function useEsMovil(ancho = 768) {
  const consulta = `(max-width: ${ancho - 1}px)`;
  const [es, setEs] = useState(() => typeof window !== 'undefined' && window.matchMedia(consulta).matches);
  useEffect(() => {
    const m = window.matchMedia(consulta);
    const f = () => setEs(m.matches);
    f();
    m.addEventListener('change', f);
    return () => m.removeEventListener('change', f);
  }, [consulta]);
  return es;
}
