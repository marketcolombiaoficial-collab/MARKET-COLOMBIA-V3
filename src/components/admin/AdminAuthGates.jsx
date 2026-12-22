import React from 'react';
import { ShieldCheck } from 'lucide-react';
import { MarketBox3D } from './AdminSharedWidgets';

export function AdminLoginGate({
  loginEmail,
  setLoginEmail,
  loginPassword,
  setLoginPassword,
  loginError,
  onSubmit,
}) {
  return (
    <div className="max-w-md mx-auto px-4 py-16">
      <div className="bg-slate-950 text-white rounded-3xl border border-slate-700/80 shadow-2xl p-8">
        <h1 className="text-2xl font-extrabold text-[#F2C14E]">
          Panel Privado · Market Colombia
        </h1>
        <p className="text-xs text-slate-300 mt-1">
          Acceso exclusivo para la cuenta líder y administradores autorizados.
        </p>

        <form onSubmit={onSubmit} className="mt-6 space-y-4">
          <div>
            <label className="block text-xs font-bold text-slate-200 mb-1">
              Correo administrador
            </label>
            <input
              type="email"
              required
              value={loginEmail}
              onChange={(e) => setLoginEmail(e.target.value)}
              className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-[#F2C14E]"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-200 mb-1">Contraseña</label>
            <input
              type="password"
              required
              value={loginPassword}
              onChange={(e) => setLoginPassword(e.target.value)}
              className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3.5 py-2.5 text-sm text-white focus:outline-none focus:border-[#F2C14E]"
            />
          </div>

          {loginError && (
            <p className="text-xs font-semibold text-rose-200 bg-rose-950/80 border border-rose-500/40 p-2.5 rounded-xl">
              {loginError}
            </p>
          )}

          <button
            type="submit"
            className="w-full py-3 rounded-xl bg-[#F2C14E] hover:bg-amber-300 text-slate-950 font-extrabold text-sm transition"
          >
            Entrar al panel
          </button>
        </form>
      </div>
    </div>
  );
}

export function AdminTwoFactorGate({
  userEmail,
  pinInput,
  setPinInput,
  pinError,
  onSubmit,
  onLogout,
}) {
  return (
    <div className="max-w-md mx-auto px-4 py-12">
      <div className="relative overflow-hidden bg-slate-950 text-white rounded-3xl border border-slate-700/80 shadow-2xl p-8 space-y-4">
        <MarketBox3D />

        <div className="flex items-center justify-center gap-2 text-[#F2C14E]">
          <ShieldCheck className="w-5 h-5" />
          <h1 className="text-xl font-extrabold">Verificación en dos pasos</h1>
        </div>
        <p className="text-xs text-slate-300 text-center">
          Sesión iniciada como <strong>{userEmail}</strong>. Ingresa tu PIN de
          seguridad para abrir el panel.
        </p>

        <form onSubmit={onSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-bold text-slate-200 mb-1">
              PIN de acceso (4 a 6 dígitos)
            </label>
            <input
              type="password"
              inputMode="numeric"
              required
              value={pinInput}
              onChange={(e) => setPinInput(e.target.value)}
              placeholder="Ingresa tu PIN"
              className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3.5 py-2.5 text-sm text-white text-center tracking-widest focus:outline-none focus:border-[#F2C14E]"
              autoFocus
            />
          </div>

          {pinError && (
            <p className="text-xs font-semibold text-rose-200 bg-rose-950/80 border border-rose-500/40 p-2.5 rounded-xl text-center">
              {pinError}
            </p>
          )}

          <div className="flex items-center gap-2">
            <button
              type="submit"
              className="flex-1 py-3 rounded-xl bg-[#F2C14E] hover:bg-amber-300 text-slate-950 font-extrabold text-sm transition"
            >
              Verificar y entrar
            </button>
            <button
              type="button"
              onClick={onLogout}
              className="py-3 px-4 rounded-xl bg-slate-800 hover:bg-slate-700 text-white font-bold text-xs transition"
            >
              Salir
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
