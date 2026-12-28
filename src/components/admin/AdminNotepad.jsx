import { useCallback, useEffect, useRef, useState } from 'react';
import { FileText, Save, RefreshCw, Trash2 } from 'lucide-react';
import { supabase } from '../../lib/supabaseClient';

const MAX = 20000;

export default function AdminNotepad({ userEmail }) {
  const [texto, setTexto] = useState('');
  const [guardando, setGuardando] = useState(false);
  const [estado, setEstado] = useState('cargando');
  const [marca, setMarca] = useState('');
  const timer = useRef(null);

  const cargar = useCallback(async () => {
    setEstado('cargando');
    const { data, error } = await supabase
      .from('store_settings')
      .select('admin_notepad, admin_notepad_updated_at')
      .eq('id', 1)
      .maybeSingle();

    if (error) {
      setEstado('error');
      return;
    }
    setTexto(data?.admin_notepad || '');
    setMarca(data?.admin_notepad_updated_at || '');
    setEstado('ok');
  }, []);

  useEffect(() => {
    cargar();
  }, [cargar]);

  const guardar = useCallback(async (valor) => {
    setGuardando(true);
    const ahora = new Date().toISOString();
    const { error } = await supabase
      .from('store_settings')
      .upsert(
        { id: 1, admin_notepad: valor, admin_notepad_updated_at: ahora },
        { onConflict: 'id' }
      );
    setGuardando(false);
    if (!error) {
      setMarca(ahora);
      setEstado('ok');
    } else {
      setEstado('error');
    }
  }, []);

  const cambiar = (valor) => {
    const recortado = valor.slice(0, MAX);
    setTexto(recortado);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => guardar(recortado), 1200);
  };

  useEffect(() => () => timer.current && clearTimeout(timer.current), []);

  const limpiar = () => {
    setTexto('');
    guardar('');
  };

  return (
    <section className="bg-white border-2 border-[#123B5D]/20 rounded-3xl p-5 space-y-3 shadow-sm">
      <header className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-black text-[#123B5D] flex items-center gap-2">
          <FileText className="w-5 h-5" /> Bloc de notas privado
        </h2>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={cargar}
            className="inline-flex items-center gap-1.5 text-xs font-bold bg-white border border-slate-300 px-3 py-1.5 rounded-xl hover:bg-slate-50"
          >
            <RefreshCw className="w-3.5 h-3.5" /> Recargar
          </button>
          <button
            type="button"
            onClick={() => guardar(texto)}
            disabled={guardando}
            className="inline-flex items-center gap-1.5 text-xs font-extrabold bg-[#123B5D] text-white px-3.5 py-1.5 rounded-xl disabled:opacity-50"
          >
            <Save className="w-3.5 h-3.5" /> {guardando ? 'Guardando…' : 'Guardar'}
          </button>
          <button
            type="button"
            onClick={limpiar}
            className="inline-flex items-center gap-1.5 text-xs font-bold text-[#D94F4F] border border-red-200 bg-red-50 px-3 py-1.5 rounded-xl hover:bg-red-100"
          >
            <Trash2 className="w-3.5 h-3.5" /> Vaciar
          </button>
        </div>
      </header>

      <p className="text-[11px] text-slate-600">
        Solo visible en el panel. Se guarda automáticamente un segundo después de dejar de escribir.
        {userEmail ? ` Sesión: ${userEmail}.` : ''}
      </p>

      {estado === 'error' && (
        <p className="text-xs font-bold text-red-800 bg-red-50 border border-red-300 rounded-xl px-3 py-2">
          No se pudo leer o guardar el bloc. Revisa permisos de `store_settings`.
        </p>
      )}

      <textarea
        value={texto}
        onChange={(e) => cambiar(e.target.value)}
        rows={16}
        spellCheck
        placeholder="Pendientes, códigos de guía, recordatorios de despacho, notas de proveedores…"
        className="w-full rounded-2xl border border-slate-300 p-3 text-sm text-slate-900 font-mono leading-relaxed resize-y"
      />

      <footer className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
        <span>{texto.length} / {MAX} caracteres</span>
        <span>
          {guardando
            ? 'Guardando…'
            : marca
            ? `Última edición: ${new Date(marca).toLocaleString('es-CO')}`
            : 'Sin guardados todavía'}
        </span>
      </footer>
    </section>
  );
}
