import React, { useState, useRef, useEffect } from 'react';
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
  CheckCircle2,
  XCircle,
  ExternalLink,
} from 'lucide-react';
import { formatCOP } from '../utils/formatCOP';

export default function Navbar({
  searchQuery,
  setSearchQuery,
  user,
  onSignOut,
  storeSettings,
  unreadNotifications = 0,
  notifications = [],
  groupedNotifications = [],
  onMarkNotificationsRead,
  onConfirmOrderFromBell,
  onRejectOrderFromBell,
  onNotifyEvent,
  cartCount = 0,
}) {
  const navigate = useNavigate();
  const location = useLocation();
  const [bellOpen, setBellOpen] = useState(false);
  const bellRef = useRef(null);

  useEffect(() => {
    const handleOutside = (e) => {
      if (bellRef.current && !bellRef.current.contains(e.target)) {
        setBellOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    if (location.pathname !== '/') {
      navigate('/');
    }
  };

  const bellItems =
    Array.isArray(groupedNotifications) && groupedNotifications.length > 0
      ? groupedNotifications.map((grp) => {
          const first = (grp.items && grp.items[0]) || {};
          return {
            key: grp.groupKey || first.id || first.orderCode,
            orderId: first.orderId || grp.orderId || null,
            orderCode: first.orderCode || grp.orderCode || '',
            title: first.productName || grp.title || 'Actualización de pedido',
            summary: first.body || first.title || '',
            thumbnail: first.thumbnail || '',
            amount: first.amount ?? grp.amount ?? null,
            needsConfirm: Boolean(first.needsConfirm || grp.needsConfirm),
            unreadCount: grp.unreadCount || 0,
            count: grp.count || 1,
          };
        })
      : (Array.isArray(notifications) ? notifications : []).map((n) => ({
          key: n.id || n.groupKey,
          orderId: n.orderId || null,
          orderCode: n.orderCode || '',
          title: n.productName || n.title || 'Actualización de pedido',
          summary: n.body || '',
          thumbnail: n.thumbnail || '',
          amount: n.amount ?? null,
          needsConfirm: Boolean(n.needsConfirm),
          unreadCount: n.read ? 0 : 1,
          count: 1,
        }));

  const goToOrder = (orderId, orderCode, markKey) => {
    setBellOpen(false);
    if (markKey && typeof onMarkNotificationsRead === 'function') {
      onMarkNotificationsRead(markKey);
    }
    const params = new URLSearchParams({ tab: 'orders' });
    if (orderCode) params.set('code', String(orderCode));
    if (orderId) params.set('order', String(orderId));
    navigate(`/perfil?${params.toString()}`);
  };

  const handleMarkAllFromBell = () => {
    if (typeof onMarkNotificationsRead === 'function') {
      onMarkNotificationsRead(null);
    }
    if (typeof onNotifyEvent === 'function') {
      onNotifyEvent({
        dedupId: `bell_mark_all_${Date.now()}`,
        category: 'notifications',
        groupKey: 'bell_read_all',
        title: 'Notificaciones marcadas como leídas',
        body: 'Se limpiaron los avisos pendientes desde la campana.',
      });
    }
  };

  const handleBellAction = (handler, item) => {
    setBellOpen(false);
    if (typeof handler !== 'function') return;
    if (handler.length >= 2) {
      handler(item.orderId, item.orderCode);
    } else {
      handler({ orderId: item.orderId, orderCode: item.orderCode });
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
                to="/perfil?tab=notifications"
                title="Notificaciones y perfil"
                className="relative p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white"
              >
                <Bell className="w-4 h-4 text-[#F2C14E]" />
                {user && unreadNotifications > 0 && (
                  <span className="absolute -top-1 -right-1 bg-[#D94F4F] text-white text-[10px] font-black w-4 h-4 rounded-full flex items-center justify-center">
                    {unreadNotifications > 9 ? '9+' : unreadNotifications}
                  </span>
                )}
              </Link>

              <Link
                to="/perfil"
                title="Mi perfil"
                className="relative p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white"
              >
                <User className="w-4 h-4 text-white" />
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

            <div className="relative" ref={bellRef}>
              <div className="inline-flex items-center bg-white/10 rounded-xl overflow-hidden">
                <Link
                  to="/perfil"
                  className="relative inline-flex items-center gap-2 hover:bg-white/20 px-3 py-2 text-xs font-bold transition"
                >
                  <User className="w-4 h-4 text-[#F2C14E]" />
                  <span>Mi Perfil</span>
                </Link>
                <button
                  type="button"
                  onClick={() => setBellOpen((prev) => !prev)}
                  title="Ver notificaciones"
                  className="relative inline-flex items-center gap-1 hover:bg-white/20 px-2.5 py-2 text-xs font-bold border-l border-white/15 transition"
                >
                  <Bell className="w-4 h-4 text-slate-100" />
                  {user && unreadNotifications > 0 && (
                    <span className="bg-[#D94F4F] text-white text-[10px] font-black px-1.5 py-0.5 rounded-full">
                      {unreadNotifications > 9 ? '9+' : unreadNotifications}
                    </span>
                  )}
                </button>
              </div>

              {bellOpen && (
                <div className="absolute right-0 mt-2 w-[390px] max-w-[92vw] bg-white text-slate-900 rounded-2xl shadow-2xl border border-slate-200 z-50 overflow-hidden">
                  <div className="px-4 py-3 bg-[#123B5D] text-white flex items-center justify-between gap-2">
                    <div>
                      <p className="text-xs font-extrabold">Notificaciones de pedidos</p>
                      <p className="text-[11px] text-slate-300">
                        {unreadNotifications > 0
                          ? `${unreadNotifications} sin leer`
                          : 'Todo al día'}
                      </p>
                    </div>
                    {typeof onMarkNotificationsRead === 'function' && unreadNotifications > 0 && (
                      <button
                        type="button"
                        onClick={handleMarkAllFromBell}
                        className="text-[11px] font-bold text-[#F2C14E] hover:underline"
                      >
                        Marcar leídas
                      </button>
                    )}
                  </div>

                  <div className="max-h-[400px] overflow-y-auto divide-y divide-slate-100">
                    {bellItems.length === 0 ? (
                      <div className="p-5 text-xs text-slate-500 text-center space-y-2">
                        <p>No hay notificaciones recientes.</p>
                        <button
                          type="button"
                          onClick={() => goToOrder(null, null, null)}
                          className="text-[#123B5D] font-bold underline"
                        >
                          Abrir centro de notificaciones
                        </button>
                      </div>
                    ) : (
                      bellItems.slice(0, 8).map((item) => (
                        <div
                          key={item.key}
                          className={`p-3.5 space-y-2 ${
                            item.needsConfirm
                              ? 'bg-amber-50/70'
                              : item.unreadCount > 0
                              ? 'bg-sky-50/50'
                              : 'bg-white'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => goToOrder(item.orderId, item.orderCode, item.key)}
                            className="w-full flex items-start gap-3 text-left"
                          >
                            {item.thumbnail && (
                              <img
                                src={item.thumbnail}
                                alt={item.title}
                                className="w-12 h-12 rounded-xl object-cover border border-slate-200 shrink-0 bg-slate-50"
                              />
                            )}
                            <div className="min-w-0 flex-1 space-y-0.5">
                              <div className="flex flex-wrap items-center gap-1.5">
                                {item.orderCode && (
                                  <span className="text-[10px] font-black text-[#123B5D] bg-slate-100 px-2 py-0.5 rounded-full">
                                    #{item.orderCode}
                                  </span>
                                )}
                                {item.unreadCount > 0 && !item.needsConfirm && (
                                  <span className="text-[10px] font-black text-white bg-[#123B5D] px-2 py-0.5 rounded-full">
                                    Sin leer
                                  </span>
                                )}
                                {item.needsConfirm && (
                                  <span className="text-[10px] font-black text-white bg-[#D94F4F] px-2 py-0.5 rounded-full">
                                    Confirmar &gt;= 500k
                                  </span>
                                )}
                                {item.count > 1 && (
                                  <span className="text-[10px] font-bold text-slate-600">
                                    ({item.count} avisos)
                                  </span>
                                )}
                              </div>
                              <p className="text-xs font-extrabold text-slate-900 break-words">
                                {item.title}
                              </p>
                              {item.amount !== null && item.amount !== undefined && (
                                <p className="text-[11px] font-bold text-[#123B5D]">
                                  {formatCOP(item.amount)}
                                </p>
                              )}
                              {item.summary && (
                                <p className="text-[11px] text-slate-600 break-words">
                                  {item.summary}
                                </p>
                              )}
                            </div>
                          </button>

                          <div className="flex flex-wrap items-center gap-1.5 pt-1">
                            {item.needsConfirm && (item.orderId || item.orderCode) && (
                              <>
                                {typeof onConfirmOrderFromBell === 'function' && (
                                  <button
                                    type="button"
                                    onClick={() => handleBellAction(onConfirmOrderFromBell, item)}
                                    className="inline-flex items-center gap-1 text-[11px] font-extrabold bg-emerald-600 hover:bg-emerald-700 text-white px-2.5 py-1 rounded-lg"
                                  >
                                    <CheckCircle2 className="w-3 h-3" /> Confirmar
                                  </button>
                                )}
                                {typeof onRejectOrderFromBell === 'function' && (
                                  <button
                                    type="button"
                                    onClick={() => handleBellAction(onRejectOrderFromBell, item)}
                                    className="inline-flex items-center gap-1 text-[11px] font-extrabold bg-red-600 hover:bg-red-700 text-white px-2.5 py-1 rounded-lg"
                                  >
                                    <XCircle className="w-3 h-3" /> Rechazar
                                  </button>
                                )}
                              </>
                            )}
                            <button
                              type="button"
                              onClick={() => goToOrder(item.orderId, item.orderCode, item.key)}
                              className="inline-flex items-center gap-1 text-[11px] font-bold bg-slate-100 hover:bg-slate-200 text-slate-800 px-2.5 py-1 rounded-lg ml-auto"
                            >
                              Ver pedido <ExternalLink className="w-3 h-3" />
                            </button>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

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
              <Link
                to="/perfil?tab=cart"
                className="hover:text-[#F2C14E] font-bold transition text-[#F2C14E]"
              >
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
