import React from 'react';
import { Link } from 'react-router-dom';
import { ShieldAlert, Mail, Lock, User, Phone } from 'lucide-react';

export function BlockedAccountScreen({ accessState, onLogout }) {
  return (
    <div className="min-h-screen bg-[#F5F7FA] flex items-center justify-center p-4">
      <div className="max-w-lg w-full bg-white rounded-3xl border border-rose-200 shadow-lg p-7 space-y-4">
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 rounded-2xl bg-rose-100 text-rose-700 flex items-center justify-center shrink-0">
            <ShieldAlert className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-xl font-black text-slate-900">Cuenta bloqueada</h1>
            <p className="text-xs text-slate-500">
              {accessState?.email || 'Acceso restringido'}
            </p>
          </div>
        </div>

        <p className="text-sm text-slate-700 leading-relaxed">
          {accessState?.reason ||
            'Tu cuenta fue bloqueada por seguridad. No puedes ver pedidos, mensajes ni realizar compras.'}
        </p>

        <div className="flex flex-wrap gap-2 pt-2">
          <button
            type="button"
            onClick={onLogout}
            className="px-4 py-2.5 rounded-xl bg-slate-900 text-white text-xs font-extrabold hover:bg-slate-800"
          >
            Cerrar sesión
          </button>
          <Link
            to="/"
            className="px-4 py-2.5 rounded-xl border border-slate-300 text-slate-700 text-xs font-extrabold hover:bg-slate-50"
          >
            Volver al inicio
          </Link>
        </div>
      </div>
    </div>
  );
}

export default function ProfileAuthGate({
  authMode = 'login',
  setAuthMode,
  authName = '',
  setAuthName,
  authEmail = '',
  setAuthEmail,
  authPhone = '',
  setAuthPhone,
  authPassword = '',
  setAuthPassword,
  authBusy = false,
  authError = '',
  authInfo = '',
  onSubmitAuth,
}) {
  return (
    <div className="min-h-screen bg-[#F5F7FA] py-12 px-4">
      <div className="max-w-md mx-auto bg-white rounded-3xl border border-slate-200 shadow-sm p-7 space-y-5">
        <div className="text-center space-y-1">
          <span className="inline-block bg-[#123B5D] text-[#F2C14E] text-[11px] font-black px-3 py-1 rounded-full">
            Market Colombia
          </span>
          <h1 className="text-2xl font-black text-slate-900 pt-1">
            {authMode === 'login'
              ? 'Iniciar sesión'
              : authMode === 'register'
              ? 'Crear cuenta de comprador'
              : 'Recuperar contraseña'}
          </h1>
          <p className="text-xs text-slate-500">
            Accede a tus pedidos, carrito, devoluciones, direcciones y notificaciones.
          </p>
        </div>

        <div className="grid grid-cols-3 gap-1.5 bg-slate-100 p-1 rounded-2xl text-xs font-extrabold">
          <button
            type="button"
            onClick={() => setAuthMode('login')}
            className={`py-2 rounded-xl transition ${
              authMode === 'login'
                ? 'bg-[#123B5D] text-white shadow'
                : 'text-slate-600 hover:bg-white/70'
            }`}
          >
            Entrar
          </button>
          <button
            type="button"
            onClick={() => setAuthMode('register')}
            className={`py-2 rounded-xl transition ${
              authMode === 'register'
                ? 'bg-[#123B5D] text-white shadow'
                : 'text-slate-600 hover:bg-white/70'
            }`}
          >
            Registro
          </button>
          <button
            type="button"
            onClick={() => setAuthMode('forgot')}
            className={`py-2 rounded-xl transition ${
              authMode === 'forgot'
                ? 'bg-[#123B5D] text-white shadow'
                : 'text-slate-600 hover:bg-white/70'
            }`}
          >
            Recuperar
          </button>
        </div>

        {authError && (
          <div className="bg-rose-50 border border-rose-200 text-rose-800 rounded-2xl px-4 py-3 text-xs font-bold">
            {authError}
          </div>
        )}

        {authInfo && (
          <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-2xl px-4 py-3 text-xs font-bold">
            {authInfo}
          </div>
        )}

        <form onSubmit={onSubmitAuth} className="space-y-3.5">
          {authMode === 'register' && (
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Nombre completo *
              </label>
              <div className="relative">
                <User className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  required
                  value={authName}
                  onChange={(e) => setAuthName(e.target.value)}
                  placeholder="Tu nombre"
                  className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-slate-300 text-sm"
                />
              </div>
            </div>
          )}

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Correo electrónico *
            </label>
            <div className="relative">
              <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="email"
                required
                value={authEmail}
                onChange={(e) => setAuthEmail(e.target.value)}
                placeholder="correo@ejemplo.com"
                className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-slate-300 text-sm"
              />
            </div>
          </div>

          {authMode === 'register' && (
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Teléfono / WhatsApp (opcional)
              </label>
              <div className="relative">
                <Phone className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="tel"
                  value={authPhone}
                  onChange={(e) => setAuthPhone(e.target.value)}
                  placeholder="300 000 0000"
                  className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-slate-300 text-sm"
                />
              </div>
            </div>
          )}

          {authMode !== 'forgot' && (
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Contraseña *
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="password"
                  required
                  value={authPassword}
                  onChange={(e) => setAuthPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-slate-300 text-sm"
                />
              </div>
            </div>
          )}

          <button
            type="submit"
            disabled={authBusy}
            className="w-full py-3 rounded-xl bg-[#123B5D] hover:bg-[#0C2942] text-white font-extrabold text-sm disabled:opacity-50"
          >
            {authBusy
              ? 'Procesando...'
              : authMode === 'login'
              ? 'Entrar a mi cuenta'
              : authMode === 'register'
              ? 'Crear cuenta'
              : 'Enviar enlace de recuperación'}
          </button>
        </form>

        <div className="text-center pt-1">
          <Link to="/" className="text-xs font-bold text-slate-500 hover:text-[#123B5D]">
            ← Volver a la tienda
          </Link>
        </div>
      </div>
    </div>
  );
}
