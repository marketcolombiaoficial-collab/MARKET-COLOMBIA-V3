import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import './index.css';
import { registerMarketServiceWorker } from './utils/registerServiceWorker';

class AppErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { error: null, info: null };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, info) {
    this.setState({ error, info });
  }

  render() {
    if (this.state.error) {
      return (
        <div className="min-h-screen bg-slate-50 px-4 py-12 font-sans">
          <div className="max-w-2xl mx-auto bg-white border border-red-200 rounded-3xl p-6 shadow-sm space-y-4">
            <h1 className="text-xl font-black text-[#D94F4F]">
              Error al cargar Market Colombia
            </h1>
            <p className="text-xs text-slate-600">
              Se capturó un fallo en pantalla para evitar la hoja en blanco. Copia este mensaje si necesitas soporte:
            </p>
            <pre className="bg-red-50 border border-red-200 text-red-950 p-4 rounded-2xl text-xs whitespace-pre-wrap break-all">
              {String(this.state.error?.message || this.state.error)}
            </pre>
            {this.state.info?.componentStack && (
              <pre className="bg-slate-100 border border-slate-200 text-slate-800 p-3 rounded-2xl text-[11px] whitespace-pre-wrap overflow-x-auto">
                {this.state.info.componentStack}
              </pre>
            )}
            <div className="flex flex-wrap gap-2 pt-1">
              <button
                type="button"
                onClick={() => window.location.reload()}
                className="px-4 py-2 rounded-xl bg-[#123B5D] text-white text-xs font-extrabold"
              >
                Recargar página
              </button>
              <button
                type="button"
                onClick={() => this.setState({ error: null, info: null })}
                className="px-4 py-2 rounded-xl bg-slate-100 text-slate-800 text-xs font-bold"
              >
                Reintentar vista
              </button>
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

registerMarketServiceWorker();

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <AppErrorBoundary>
      <App />
    </AppErrorBoundary>
  </React.StrictMode>
);
