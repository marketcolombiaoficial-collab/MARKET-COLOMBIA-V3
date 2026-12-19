import React from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import {
  Search,
  ShoppingBag,
  ShoppingCart,
  Truck,
  Globe,
  UserCheck,
  LogOut,
  Bell,
  User,
} from 'lucide-react';

export default function Navbar({
  searchQuery,
  setSearchQuery,
  user,
  onSignOut,
  storeSettings,
  unreadNotifications = 0,
  cartCount = 0,
}) {
  const navigate = useNavigate();
  const location = useLocation();

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    if (location.pathname !== '/') {
      navigate('/');
    }
  };

  return (
    <header className="sticky top-0 z-40 shadow-md">
      <div className="h-1.5 w-full flex">
        <div className="w-1/2 bg-[#F2C14E]" />
        <div className="w-1/4 bg-[#123B5D]" />
        <div className="w-1/4 bg-[#D94F4F]" />
      </div>

      <div className="bg-[#123B5D] text-white">
        <div className="max-w-7xl mx-auto px-4 py-3 flex flex-col md:flex-row md:items-center gap-3">
          <div className="flex items-center justify-between gap-2">
            <Link to="/" className="flex items-center gap-2.5 group">
              <div className="w-10 h-10 rounded-xl bg-[#F2C14E] text-[#123B5D] flex items-center justify-center font-black text-xl shadow">
                <ShoppingBag className="w-6 h-6" />
              </div>
              <div>
                <span className="text-xl font-extrabold tracking-tight block leading-none">
                  {storeSettings?.store_name || 'Market Colombia'}
                </span>
                <span className="text-[11px] text-[#F2C14E] font-medium">
                  {storeSettings?.slogan || 'De Colombia para todo el mundo.'}
                </span>
              </div>
            </Link>

            {/* Acceso rápido en móvil */}
            <div className="flex md:hidden items-center gap-1.5">
              <Link
                to="/perfil?tab=cart"
                title="Mi carrito"
                className="relative p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white"
              >
                <ShoppingCart className="w-4 h-4 text-[#F2C14E]" />
                {cartCount > 0 && (
                  <span className="absolute -top-1 -right-1 bg-[#F2C14E] text-[#123B5D] text-[10px] font-black w-4 h-4 rounded-full flex items-center justify-center">
                    {cartCount > 9 ? '9+' : cartCount}
                  </span>
                )}
              </Link>

              <Link
                to="/perfil"
                title="Mi perfil"
                className="relative p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white"
              >
                <User className="w-4 h-4 text-[#F2C14E]" />
                {user && unreadNotifications > 0 && (
                  <span className="absolute -top-1 -right-1 bg-[#D94F4F] text-white text-[10px] font-black w-4 h-4 rounded-full flex items-center justify-center">
                    {unreadNotifications > 9 ? '9+' : unreadNotifications}
                  </span>
                )}
              </Link>

              {user && (
                <button
                  type="button"
                  onClick={onSignOut}
                  title="Cerrar sesión"
                  className="p-2 rounded-xl bg-white/10 text-red-300 hover:text-white"
                >
                  <LogOut className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>

          <form
            onSubmit={handleSearchSubmit}
            className="flex-1 flex items-center bg-white rounded-xl overflow-hidden shadow-inner border-2 border-transparent focus-within:border-[#F2C14E]"
          >
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Buscar productos, marcas, vendedores o categorías..."
              className="w-full px-4 py-2.5 text-sm text-slate-900 placeholder-slate-400 focus:outline-none"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="px-2 text-xs text-slate-400 hover:text-slate-700"
              >
                Limpiar
              </button>
            )}
            <button
              type="submit"
              className="bg-[#F2C14E] hover:bg-amber-400 text-[#123B5D] font-bold px-4 py-2.5 flex items-center gap-1.5 text-sm transition"
            >
              <Search className="w-4 h-4" />
              <span className="hidden sm:inline">Buscar</span>
            </button>
          </form>

          {/* Acceso en escritorio */}
          <div className="hidden md:flex items-center gap-2.5">
            <Link
              to="/perfil?tab=cart"
              className="relative inline-flex items-center gap-2 bg-[#F2C14E] hover:bg-amber-400 text-[#123B5D] px-3 py-2 rounded-xl text-xs font-extrabold transition shadow-sm"
            >
              <ShoppingCart className="w-4 h-4" />
              <span>Carrito</span>
              {cartCount > 0 && (
                <span className="bg-[#123B5D] text-[#F2C14E] text-[10px] font-black px-1.5 py-0.5 rounded-full">
                  {cartCount > 99 ? '99+' : cartCount}
                </span>
              )}
            </Link>

            <Link
              to="/perfil"
              className="relative inline-flex items-center gap-2 bg-white/10 hover:bg-white/20 px-3 py-2 rounded-xl text-xs font-bold transition"
            >
              <User className="w-4 h-4 text-[#F2C14E]" />
              <span>Mi Perfil</span>
              <Bell className="w-3.5 h-3.5 text-slate-200" />
              {user && unreadNotifications > 0 && (
                <span className="bg-[#D94F4F] text-white text-[10px] font-black px-1.5 py-0.5 rounded-full">
                  {unreadNotifications > 9 ? '9+' : unreadNotifications}
                </span>
              )}
            </Link>

            {user ? (
              <div className="flex items-center gap-2 bg-white/10 px-3 py-1.5 rounded-xl text-xs">
                <UserCheck className="w-4 h-4 text-[#F2C14E]" />
                <div className="text-left">
                  <p className="text-[10px] text-slate-300">Cuenta activa</p>
                  <p className="font-semibold truncate max-w-[145px]">{user.email}</p>
                </div>
                <button
                  type="button"
                  onClick={onSignOut}
                  className="ml-1 p-1.5 rounded-lg hover:bg-white/10 text-slate-200 hover:text-white"
                  title="Cerrar sesión"
                >
                  <LogOut className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <span className="text-xs text-slate-200 bg-white/10 px-3 py-2 rounded-xl">
                Precios fijos reales en COP
              </span>
            )}
          </div>
        </div>

        <div className="bg-[#0C2942] border-t border-white/10">
          <div className="max-w-7xl mx-auto px-4 py-2 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-200">
            <div className="flex items-center gap-4">
              <Link to="/" className="hover:text-[#F2C14E] font-medium transition">
                Inicio y Catálogo
              </Link>
              <Link to="/perfil?tab=cart" className="hover:text-[#F2C14E] font-bold transition text-[#F2C14E]">
                Carrito{cartCount > 0 ? ` (${cartCount})` : ''}
              </Link>
              <Link to="/perfil" className="hover:text-[#F2C14E] font-medium transition">
                Mi Perfil y Pedidos
              </Link>
              <span className="inline-flex items-center gap-1 text-emerald-300 font-medium">
                <Truck className="w-3.5 h-3.5" /> Envío Col Gratis
              </span>
              <span className="inline-flex items-center gap-1 text-sky-300 font-medium">
                <Globe className="w-3.5 h-3.5" /> Envío International Gratis
              </span>
            </div>
            <span className="text-[#F2C14E] font-semibold hidden sm:inline">
              {storeSettings?.sub_slogan || 'Buenos precios, productos reales.'}
            </span>
          </div>
        </div>
      </div>
    </header>
  );
}
