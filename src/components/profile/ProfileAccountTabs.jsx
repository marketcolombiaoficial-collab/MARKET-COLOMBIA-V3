import React from 'react';
import { Link } from 'react-router-dom';
import {
  MapPin,
  Heart,
  Plus,
  Trash2,
  CheckCircle2,
  ArrowRight,
  Star,
  Send,
  FileCheck2,
  CreditCard,
  Shield,
  MailCheck,
  HelpCircle,
  KeyRound,
  LogOut,
  Compass,
} from 'lucide-react';
import { formatCOP } from '../../utils/formatCOP';
import NotificationPermissionBox from '../NotificationPermissionBox';
import SoundSettingsPanel from '../SoundSettingsPanel';
import HiddenProfileSoundBox from '../HiddenProfileSoundBox';

export default function ProfileAccountTabs({
  activeSection,
  user,
  storeSettings,
  addresses = [],
  addrLabel,
  setAddrLabel,
  addrFullName,
  setAddrFullName,
  addrPhone,
  setAddrPhone,
  addrCityDept,
  setAddrCityDept,
  addrLine,
  setAddrLine,
  addrNotes,
  setAddrNotes,
  addrDefault,
  setAddrDefault,
  onAddAddress,
  onSetDefaultAddress,
  onDeleteAddress,
  favoriteProducts = [],
  onRemoveFavorite,
  feedbackSubject,
  setFeedbackSubject,
  feedbackBody,
  setFeedbackBody,
  sendingFeedback = false,
  feedbackMessages = [],
  onSendFeedbackToAdmin,
  deliveryProofs = [],
  onMarkProofViewed,
  paymentMethods = [],
  payType,
  setPayType,
  payAlias,
  setPayAlias,
  payHint,
  setPayHint,
  payDefault,
  setPayDefault,
  onAddPaymentPref,
  onDeletePaymentPref,
  newPassword,
  setNewPassword,
  newPasswordRepeat,
  setNewPasswordRepeat,
  passwordUpdating = false,
  authLoading = false,
  onUpdatePassword,
  onForgotPassword,
  notificationPrefs,
  onUpdateNotificationPrefs,
  soundEnabledLocal,
  setSoundEnabledLocal,
  onOpenPaymentsHelp,
  onSignOutFromSettings,
  customSoundsMap = null,
  onSoundsSaved = null,
}) {
  if (activeSection === 'addresses') {
    return (
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        <form
          onSubmit={onAddAddress}
          className="lg:col-span-5 relative overflow-hidden bg-gradient-to-br from-white via-slate-50 to-sky-50/50 rounded-3xl border border-[#123B5D]/20 p-6 sm:p-7 shadow-md space-y-4 h-fit"
        >
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-[#123B5D] text-[#F2C14E] flex items-center justify-center shadow">
              <Compass className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-black text-[#123B5D]">Nueva dirección</h2>
              <p className="text-xs text-slate-500">
                Autocompleta envíos y entregas en segundos.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Etiqueta</label>
              <input
                type="text"
                value={addrLabel}
                onChange={(e) => setAddrLabel(e.target.value)}
                placeholder="Casa, Trabajo, Portería..."
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm focus:ring-2 focus:ring-[#123B5D]/20 focus:border-[#123B5D] outline-none transition"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Teléfono</label>
              <input
                type="text"
                value={addrPhone}
                onChange={(e) => setAddrPhone(e.target.value)}
                placeholder="Ej: 300 000 0000"
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm focus:ring-2 focus:ring-[#123B5D]/20 focus:border-[#123B5D] outline-none transition"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Nombre de quien recibe
            </label>
            <input
              type="text"
              value={addrFullName}
              onChange={(e) => setAddrFullName(e.target.value)}
              placeholder="Nombre completo"
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm focus:ring-2 focus:ring-[#123B5D]/20 focus:border-[#123B5D] outline-none transition"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Ciudad / Municipio y Departamento
            </label>
            <input
              type="text"
              value={addrCityDept}
              onChange={(e) => setAddrCityDept(e.target.value)}
              placeholder="Ej: Anserma, Caldas"
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm focus:ring-2 focus:ring-[#123B5D]/20 focus:border-[#123B5D] outline-none transition"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Dirección completa *
            </label>
            <input
              type="text"
              required
              value={addrLine}
              onChange={(e) => setAddrLine(e.target.value)}
              placeholder="Ej: Carrera 5 # 12-34, Barrio Centro"
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm focus:ring-2 focus:ring-[#123B5D]/20 focus:border-[#123B5D] outline-none transition"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Indicaciones adicionales
            </label>
            <input
              type="text"
              value={addrNotes}
              onChange={(e) => setAddrNotes(e.target.value)}
              placeholder="Casa blanca, portería, horario..."
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm focus:ring-2 focus:ring-[#123B5D]/20 focus:border-[#123B5D] outline-none transition"
            />
          </div>

          <label className="flex items-center gap-2.5 text-xs font-bold text-slate-700 cursor-pointer bg-white/80 p-3 rounded-xl border border-slate-200">
            <input
              type="checkbox"
              checked={addrDefault}
              onChange={(e) => setAddrDefault(e.target.checked)}
              className="rounded accent-[#123B5D]"
            />
            Usar como dirección predeterminada al comprar
          </label>

          <button
            type="submit"
            className="w-full py-3.5 rounded-xl bg-gradient-to-r from-[#F2C14E] to-amber-400 hover:brightness-105 text-[#123B5D] font-black text-sm inline-flex items-center justify-center gap-2 shadow-md transition-all duration-200 hover:-translate-y-0.5"
          >
            <Plus className="w-4 h-4" /> Guardar dirección
          </button>
        </form>

        <div className="lg:col-span-7 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-xl font-black text-[#123B5D]">
              Direcciones guardadas ({addresses.length})
            </h2>
            <span className="text-xs font-bold text-slate-500">
              Toca Predeterminar para tu próximo envío
            </span>
          </div>

          {addresses.length === 0 ? (
            <div className="bg-white rounded-3xl border border-dashed border-slate-300 p-10 text-center space-y-2">
              <MapPin className="w-8 h-8 text-[#123B5D] mx-auto opacity-60" />
              <p className="text-sm font-bold text-slate-700">
                No tienes direcciones guardadas aún.
              </p>
              <p className="text-xs text-slate-500">
                Guarda una aquí para autocompletar tus compras más rápido.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {addresses.map((addr) => (
                <div
                  key={addr.id}
                  className={`group rounded-3xl border p-5 flex flex-col justify-between gap-4 transition-all duration-200 hover:-translate-y-1 hover:shadow-lg ${
                    addr.is_default
                      ? 'bg-gradient-to-br from-[#123B5D] to-[#1A4E7A] text-white border-[#123B5D]'
                      : 'bg-white text-slate-800 border-slate-200 hover:border-[#123B5D]/40'
                  }`}
                >
                  <div className="space-y-1.5 text-xs sm:text-sm">
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`inline-flex items-center gap-1.5 font-black ${
                          addr.is_default ? 'text-[#F2C14E]' : 'text-[#123B5D]'
                        }`}
                      >
                        <MapPin className="w-4 h-4" /> {addr.label}
                      </span>
                      {addr.is_default && (
                        <span className="text-[10px] font-black uppercase bg-[#F2C14E] text-[#123B5D] px-2.5 py-0.5 rounded-full">
                          Predeterminada
                        </span>
                      )}
                    </div>
                    <p className="font-extrabold text-sm leading-snug">{addr.address_line}</p>
                    {addr.city_department && (
                      <p
                        className={`text-xs ${
                          addr.is_default ? 'text-slate-200' : 'text-slate-600'
                        }`}
                      >
                        {addr.city_department}
                      </p>
                    )}
                    {addr.phone && (
                      <p
                        className={`text-xs ${
                          addr.is_default ? 'text-slate-300' : 'text-slate-500'
                        }`}
                      >
                        Tel: {addr.phone}
                      </p>
                    )}
                    {addr.notes && (
                      <p
                        className={`text-xs italic ${
                          addr.is_default ? 'text-amber-200/90' : 'text-slate-500'
                        }`}
                      >
                        {addr.notes}
                      </p>
                    )}
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-3 border-t border-current/10">
                    {!addr.is_default ? (
                      <button
                        type="button"
                        onClick={() => onSetDefaultAddress(addr.id)}
                        className="text-xs font-extrabold bg-slate-100 hover:bg-[#123B5D] hover:text-white text-[#123B5D] px-3 py-1.5 rounded-xl transition"
                      >
                        Predeterminar
                      </button>
                    ) : (
                      <span className="text-[11px] font-bold text-emerald-300 inline-flex items-center gap-1">
                        <CheckCircle2 className="w-3.5 h-3.5" /> Activa en checkout
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() => onDeleteAddress(addr.id)}
                      className={`p-2 rounded-xl transition ${
                        addr.is_default
                          ? 'bg-white/10 hover:bg-red-500 text-white'
                          : 'bg-red-50 hover:bg-red-100 text-[#D94F4F]'
                      }`}
                      title="Eliminar dirección"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    );
  }

  if (activeSection === 'favorites') {
    return (
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 bg-white rounded-3xl border border-slate-200 p-5 shadow-xs">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-rose-50 text-[#D94F4F] border border-rose-200 flex items-center justify-center">
              <Heart className="w-5 h-5 fill-current" />
            </div>
            <div>
              <h2 className="text-xl font-black text-[#123B5D]">
                Favoritos y lista de deseos ({favoriteProducts.length})
              </h2>
              <p className="text-xs text-slate-500">
                Tus productos guardados con acceso directo a la ficha y compra.
              </p>
            </div>
          </div>
          <Link
            to="/"
            className="text-xs font-extrabold bg-[#123B5D] hover:bg-[#0C2942] text-white px-4 py-2.5 rounded-xl transition"
          >
            Descubrir más
          </Link>
        </div>

        {favoriteProducts.length === 0 ? (
          <div className="bg-white rounded-3xl border border-dashed border-slate-300 p-12 text-center space-y-3">
            <Heart className="w-10 h-10 text-rose-300 mx-auto" />
            <p className="text-sm font-bold text-slate-700">
              Todavía no tienes productos guardados en favoritos.
            </p>
            <p className="text-xs text-slate-500 max-w-md mx-auto">
              Toca el corazón en cualquier producto del catálogo para guardarlo aquí.
            </p>
            <Link
              to="/"
              className="inline-flex items-center gap-2 bg-[#123B5D] text-white text-xs font-bold px-5 py-2.5 rounded-xl"
            >
              Ir al catálogo
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {favoriteProducts.map(({ favId, product }) => (
              <div
                key={favId}
                className="group bg-white rounded-3xl border border-slate-200 overflow-hidden flex flex-col justify-between shadow-sm hover:shadow-xl hover:-translate-y-1 transition-all duration-300"
              >
                <div>
                  <Link
                    to={`/producto/${product.slug}`}
                    className="relative block h-44 bg-slate-100 overflow-hidden"
                  >
                    <img
                      src={
                        product.images?.[0] ||
                        'https://placehold.co/400x300/e2e8f0/123B5D?text=MC'
                      }
                      alt={product.title}
                      className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105"
                    />
                    <span className="absolute top-3 left-3 bg-[#123B5D]/90 backdrop-blur-xs text-[#F2C14E] text-[11px] font-black px-3 py-1 rounded-full shadow">
                      {formatCOP(product.price)}
                    </span>
                    <span className="absolute top-3 right-3 w-8 h-8 rounded-full bg-white/95 text-[#D94F4F] flex items-center justify-center shadow">
                      <Star className="w-4 h-4 fill-[#F2C14E] text-[#F2C14E]" />
                    </span>
                  </Link>
                  <div className="p-4 space-y-1">
                    <Link
                      to={`/producto/${product.slug}`}
                      className="font-extrabold text-sm text-slate-900 hover:text-[#123B5D] line-clamp-2 transition"
                    >
                      {product.title}
                    </Link>
                    <p className="text-[11px] text-slate-500 font-semibold">
                      {product.seller_name || 'Market Colombia'}
                    </p>
                  </div>
                </div>

                <div className="px-4 py-3 bg-slate-50 border-t border-slate-100 flex items-center justify-between">
                  <Link
                    to={`/producto/${product.slug}`}
                    className="inline-flex items-center gap-1 text-xs font-black text-[#123B5D] hover:translate-x-0.5 transition"
                  >
                    Ver producto <ArrowRight className="w-3.5 h-3.5" />
                  </Link>
                  <button
                    type="button"
                    onClick={() => onRemoveFavorite(favId)}
                    className="text-xs font-bold text-[#D94F4F] hover:bg-red-50 px-2.5 py-1 rounded-lg inline-flex items-center gap-1 transition"
                  >
                    <Trash2 className="w-3.5 h-3.5" /> Quitar
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    );
  }

  if (activeSection === 'mailbox_proofs') {
    return (
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        <form
          onSubmit={onSendFeedbackToAdmin}
          className="lg:col-span-6 bg-gradient-to-br from-white to-slate-50 rounded-3xl border border-slate-200 p-6 sm:p-7 shadow-md space-y-4 h-fit"
        >
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-[#123B5D] text-[#F2C14E] flex items-center justify-center shadow">
              <Send className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-black text-[#123B5D]">
                Buzón directo hacia Administración
              </h2>
              <p className="text-xs text-slate-500">
                Envía dudas, novedades o comentarios con respuesta visible aquí.
              </p>
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Asunto *</label>
            <input
              type="text"
              required
              value={feedbackSubject}
              onChange={(e) => setFeedbackSubject(e.target.value)}
              placeholder="Ej: Consulta sobre mi paquete o entrega"
              className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm focus:ring-2 focus:ring-[#123B5D]/20 focus:border-[#123B5D] outline-none transition"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Mensaje *</label>
            <textarea
              rows="4"
              required
              value={feedbackBody}
              onChange={(e) => setFeedbackBody(e.target.value)}
              placeholder="Escribe tu mensaje..."
              className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm focus:ring-2 focus:ring-[#123B5D]/20 focus:border-[#123B5D] outline-none transition"
            />
          </div>

          <button
            type="submit"
            disabled={sendingFeedback}
            className="w-full py-3.5 rounded-xl bg-[#123B5D] hover:bg-[#0C2942] text-white font-black text-sm inline-flex items-center justify-center gap-2 shadow-md transition-all duration-200 hover:-translate-y-0.5 disabled:opacity-50"
          >
            <Send className="w-4 h-4" />
            {sendingFeedback ? 'Enviando...' : 'Enviar al buzón'}
          </button>

          {feedbackMessages.length > 0 && (
            <div className="pt-4 border-t border-slate-200 space-y-2.5">
              <p className="text-xs font-black uppercase tracking-wider text-slate-500">
                Conversación enviada ({feedbackMessages.length})
              </p>
              {feedbackMessages.map((m) => (
                <div
                  key={m.id}
                  className="p-3.5 rounded-2xl bg-white border border-slate-200 text-xs space-y-1.5 shadow-2xs transition hover:border-[#123B5D]/30"
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="font-extrabold text-[#123B5D]">{m.subject}</p>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-700">
                      {m.status || 'Enviado'}
                    </span>
                  </div>
                  <p className="text-slate-600">{m.message}</p>
                  {m.admin_reply && (
                    <p className="text-emerald-900 bg-emerald-50 border border-emerald-200 p-2.5 rounded-xl font-semibold">
                      Respuesta admin: {m.admin_reply}
                    </p>
                  )}
                </div>
              ))}
            </div>
          )}
        </form>

        <div className="lg:col-span-6 bg-white rounded-3xl border border-slate-200 p-6 sm:p-7 shadow-md space-y-4 h-fit">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-emerald-50 text-emerald-700 border border-emerald-200 flex items-center justify-center">
              <FileCheck2 className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-black text-[#123B5D]">
                Actas y comprobantes de entrega
              </h2>
              <p className="text-xs text-slate-500">
                Constancias emitidas por logística con confirmación de lectura.
              </p>
            </div>
          </div>
          {deliveryProofs.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-200 p-8 text-center text-sm text-slate-500">
              Aún no hay actas o comprobantes de entrega cargados para tus pedidos.
            </div>
          ) : (
            <div className="space-y-3">
              {deliveryProofs.map((proof) => (
                <div
                  key={proof.id}
                  className="p-4 rounded-2xl border border-slate-200 bg-gradient-to-r from-slate-50 to-white space-y-2.5 transition hover:border-[#123B5D]/40 hover:shadow-sm"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-black text-[#123B5D] bg-[#F2C14E]/25 px-3 py-1 rounded-full">
                      Pedido {proof.order_code}
                    </span>
                    <span
                      className={`text-[11px] font-extrabold px-2.5 py-0.5 rounded-full ${
                        proof.viewed_at
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-amber-100 text-amber-900'
                      }`}
                    >
                      {proof.viewed_at
                        ? 'Vista por el comprador'
                        : proof.status || 'Enviada'}
                    </span>
                  </div>
                  {proof.image_url && (
                    <a
                      href={proof.image_url}
                      target="_blank"
                      rel="noreferrer"
                      onClick={() => onMarkProofViewed(proof.id)}
                      className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#123B5D] hover:underline"
                    >
                      Abrir acta en imagen <ArrowRight className="w-3.5 h-3.5" />
                    </a>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    );
  }

  if (activeSection === 'payments_help') {
    // Flujo de Pagos, Seguridad y Ayuda conservado tal cual (buyer_payment_methods y placeholder de tarjeta)
    return (
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        <div className="lg:col-span-6 space-y-5">
          <form
            onSubmit={onAddPaymentPref}
            className="bg-gradient-to-br from-white via-slate-50 to-amber-50/40 rounded-3xl border border-slate-200 p-6 sm:p-7 shadow-md space-y-4"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-2xl bg-[#123B5D] text-[#F2C14E] flex items-center justify-center">
                  <CreditCard className="w-5 h-5" />
                </div>
                <h2 className="text-lg font-black text-[#123B5D]">Formas de pago</h2>
              </div>
              <span className="text-[11px] font-extrabold bg-white border border-slate-200 text-slate-700 px-3 py-1 rounded-full">
                {paymentMethods.length} guardada(s)
              </span>
            </div>
            <p className="text-xs text-slate-500">
              Registra tu forma de pago preferida para agilizar tus compras en Market Colombia.
            </p>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Modalidad de pago
              </label>
              <select
                value={payType}
                onChange={(e) => setPayType(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm"
              >
                <option value="Pago en casa">Pago en casa</option>
                <option value="Tarjeta">Tarjeta</option>
                <option value="Nequi / Transferencia">Nequi / Transferencia</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Nombre o etiqueta de la forma de pago *
              </label>
              <input
                type="text"
                required
                value={payAlias}
                onChange={(e) => setPayAlias(e.target.value)}
                placeholder="Escribe aquí el nombre o banco de tu forma de pago"
                className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Número completo de la tarjeta o datos de pago
              </label>
              <input
                type="text"
                value={payHint}
                onChange={(e) => setPayHint(e.target.value)}
                placeholder="Ingresa el número completo de la tarjeta"
                className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm"
              />
            </div>

            <label className="flex items-center gap-2.5 text-xs font-bold text-slate-700 cursor-pointer bg-white/80 p-3 rounded-xl border border-slate-200">
              <input
                type="checkbox"
                checked={payDefault}
                onChange={(e) => setPayDefault(e.target.checked)}
              />
              Marcar como forma de pago principal
            </label>

            <button
              type="submit"
              className="w-full py-3.5 rounded-xl bg-[#123B5D] hover:bg-[#0C2942] text-white font-black text-sm shadow-md transition-all duration-200 hover:-translate-y-0.5"
            >
              Guardar forma de pago
            </button>
          </form>

          <div className="space-y-3">
            {paymentMethods.map((pm) => (
              <div
                key={pm.id}
                className="rounded-2xl bg-gradient-to-r from-[#0C2942] to-[#1A4E7A] text-white p-4 flex items-center justify-between gap-3 shadow-md transition-all duration-200 hover:-translate-y-0.5"
              >
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2">
                    <CreditCard className="w-4 h-4 text-[#F2C14E]" />
                    <p className="font-extrabold text-sm">
                      {pm.method_type} · <span className="text-[#F2C14E]">{pm.alias}</span>
                    </p>
                  </div>
                  {pm.reference_hint && (
                    <p className="text-xs text-slate-200 pl-6">{pm.reference_hint}</p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => onDeletePaymentPref(pm.id)}
                  className="p-2 rounded-xl bg-white/15 hover:bg-red-500 text-white transition"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        </div>

        <div className="lg:col-span-6 space-y-6 h-fit">
          <form
            onSubmit={onUpdatePassword}
            className="bg-white rounded-3xl border border-slate-200 p-6 sm:p-7 shadow-md space-y-4"
          >
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-sky-50 text-[#123B5D] border border-sky-200 flex items-center justify-center">
                <Shield className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-lg font-black text-[#123B5D]">
                  Cambiar o restablecer contraseña
                </h2>
                <p className="text-xs text-slate-500">
                  Protege tu cuenta con mínimo 8 caracteres o solicita enlace al correo.
                </p>
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Nueva contraseña *
              </label>
              <input
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Mínimo 8 caracteres"
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Repetir nueva contraseña *
              </label>
              <input
                type="password"
                value={newPasswordRepeat}
                onChange={(e) => setNewPasswordRepeat(e.target.value)}
                placeholder="Repite la nueva contraseña"
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
              />
              {newPasswordRepeat.length > 0 && newPassword !== newPasswordRepeat && (
                <p className="mt-1 text-xs font-bold text-[#D94F4F]">
                  Las contraseñas no coinciden.
                </p>
              )}
            </div>

            <div className="flex flex-wrap gap-2.5 pt-1">
              <button
                type="submit"
                disabled={passwordUpdating}
                className="flex-1 py-3 px-4 rounded-xl bg-[#123B5D] hover:bg-[#0C2942] text-white font-black text-sm transition disabled:opacity-50"
              >
                {passwordUpdating ? 'Actualizando...' : 'Guardar nueva contraseña'}
              </button>
              <button
                type="button"
                disabled={authLoading}
                onClick={() => onForgotPassword(user.email)}
                className="py-3 px-4 rounded-xl bg-amber-50 hover:bg-amber-100 text-[#123B5D] border border-amber-200 font-extrabold text-sm inline-flex items-center gap-1.5 transition"
              >
                <MailCheck className="w-4 h-4" /> Enviar enlace al correo
              </button>
            </div>
          </form>

          <div className="rounded-3xl bg-gradient-to-r from-[#123B5D] to-[#1A4E7A] text-white p-6 shadow-md space-y-2.5">
            <div className="flex items-center gap-2">
              <HelpCircle className="w-5 h-5 text-[#F2C14E]" />
              <h2 className="text-lg font-black">
                Ayuda y soporte · {storeSettings?.store_name || 'Market Colombia'}
              </h2>
            </div>
            <p className="text-sm text-slate-200">
              Si necesitas ayuda con tu pedido o cuenta, revisa tus notificaciones o envía una
              solicitud desde la pestaña de devoluciones y reembolsos.
            </p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-2xl">
      <div className="bg-white rounded-3xl border border-slate-200 p-6 shadow-sm space-y-5">
        <div>
          <h2 className="text-xl font-extrabold text-[#123B5D]">Ajustes de cuenta</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Gestiona tu sesión, contraseña, notificaciones y preferencias locales.
          </p>
        </div>

        <NotificationPermissionBox
          roleLabel="ajustes"
          targetUrl="/perfil?tab=settings"
          testTitle="Market Colombia · Ajustes"
          testBody="Notificaciones probadas desde Ajustes."
        />

        <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-2 text-xs">
          <p>
            <strong>Cuenta activa:</strong> {user.email}
          </p>
          <p>
            <strong>Dirección predeterminada:</strong>{' '}
            {addresses.find((a) => a.is_default)?.address_line || 'Sin configurar'}
          </p>
        </div>

        {notificationPrefs && typeof onUpdateNotificationPrefs === 'function' && (
          <div className="p-4 rounded-2xl border border-slate-200 space-y-3 text-xs">
            <p className="font-extrabold text-[#123B5D] text-sm">
              Notificaciones (PC y celular)
            </p>
            <label className="flex items-center justify-between cursor-pointer font-bold text-slate-800">
              <span>Campana en la app</span>
              <input
                type="checkbox"
                checked={Boolean(notificationPrefs.inAppBell)}
                onChange={(e) =>
                  onUpdateNotificationPrefs({ inAppBell: e.target.checked })
                }
              />
            </label>
            <label className="flex items-center justify-between cursor-pointer font-bold text-slate-800">
              <span>Agrupar avisos por pedido</span>
              <input
                type="checkbox"
                checked={Boolean(notificationPrefs.groupByOrder)}
                onChange={(e) =>
                  onUpdateNotificationPrefs({ groupByOrder: e.target.checked })
                }
              />
            </label>
            <label className="flex items-center justify-between cursor-pointer font-bold text-slate-800">
              <span>Notificaciones Web Push del navegador</span>
              <input
                type="checkbox"
                checked={Boolean(notificationPrefs.webPushEnabled)}
                onChange={(e) =>
                  onUpdateNotificationPrefs({ webPushEnabled: e.target.checked })
                }
              />
            </label>
          </div>
        )}

        <label className="flex items-center justify-between p-4 rounded-2xl border border-slate-200 cursor-pointer text-sm font-bold text-slate-800">
          <span>Efectos de sonido suaves en la interfaz</span>
          <input
            type="checkbox"
            checked={soundEnabledLocal}
            onChange={(e) => setSoundEnabledLocal(e.target.checked)}
          />
        </label>

        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            onClick={onOpenPaymentsHelp}
            className="px-4 py-2.5 rounded-xl bg-[#123B5D] text-white text-xs font-extrabold inline-flex items-center gap-1.5"
          >
            <KeyRound className="w-4 h-4" /> Cambiar contraseña
          </button>
          <button
            type="button"
            onClick={onSignOutFromSettings}
            className="px-4 py-2.5 rounded-xl bg-red-50 hover:bg-red-100 text-[#D94F4F] border border-red-200 text-xs font-extrabold inline-flex items-center gap-1.5"
          >
            <LogOut className="w-4 h-4" /> Cerrar sesión / Cambiar de cuenta
          </button>
        </div>

        <HiddenProfileSoundBox />
      </div>

      <SoundSettingsPanel initialSoundsMap={customSoundsMap} onSaved={onSoundsSaved} />
    </div>
  );
}
