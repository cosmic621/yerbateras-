import { Component } from 'react';
import { Link } from 'react-router-dom';

// Si algo falla al dibujar una página, se muestra este aviso en vez de dejar la pantalla en blanco.
// Se vuelve a intentar solo al cambiar de página (se usa con key={pathname}).
export default class ErrorBoundary extends Component {
  state = { fallo: false };

  static getDerivedStateFromError() { return { fallo: true }; }

  componentDidCatch(error, info) {
    console.error('Error al mostrar la página:', error, info?.componentStack);
  }

  render() {
    if (!this.state.fallo) return this.props.children;
    return (
      <div style={{ minHeight: '50vh', display: 'flex', alignItems: 'center', justifyContent: 'center', textAlign: 'center', padding: '3rem 1.5rem' }}>
        <div style={{ maxWidth: 420, fontFamily: 'var(--font-marca)', color: '#0f3c27' }}>
          <p style={{ fontSize: '1.5rem', margin: '0 0 8px' }}>Algo no salió como esperábamos</p>
          <p style={{ fontSize: '1.05rem', color: '#2f6549', margin: '0 0 20px' }}>
            No pudimos mostrar esta página. Intenta recargarla o vuelve a la tienda.
          </p>
          <div style={{ display: 'flex', gap: 10, justifyContent: 'center', flexWrap: 'wrap' }}>
            <button onClick={() => window.location.reload()} className="btn-primary">Recargar</button>
            <Link to="/tienda" onClick={() => this.setState({ fallo: false })} className="btn-outline">Ir a la tienda</Link>
          </div>
        </div>
      </div>
    );
  }
}
