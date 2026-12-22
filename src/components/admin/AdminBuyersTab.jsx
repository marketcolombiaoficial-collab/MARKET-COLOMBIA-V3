import React from 'react';
import {
  ExternalLink,
  Monitor,
  Globe,
  Ban,
  Unlock,
  KeyRound,
  MapPin,
  CreditCard,
  Heart,
  Package,
} from 'lucide-react';
import { formatCOP } from '../../utils/formatCOP';
import { normalizeEmail } from '../../utils/adminHelpers';
import { OrderProductThumb, ClientPasswordCell } from './AdminSharedWidgets';

export default function AdminBuyersTab({
  uniqueEmails = [],
  buyerProfiles = [],
  blockedUsersFallback = {},
  selectedBuyerEmail = '',
  setSelectedBuyerEmail,
  activeBuyerFilter = '',
  activeBuyerProfile = null,
  isActiveBuyerBlocked = false,
  activeBlockedReason = '',
  activeBlockedAt = '',
  blockReasonInput = '',
  setBlockReasonInput,
  savingUserBlock = false,
  generatingSupportLink = false,
  lastSupportLink = '',
  adminPin = '2580',
  buyerFilteredOrders = [],
  buyerFilteredAddresses = [],
  buyerFilteredPayments = [],
  buyerFilteredFavorites = [],
  products = [],
  onGenerateSupportLink,
  onToggleUserBlock,
  onPreviewImage,
}) {
  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      <div className="lg:col-span-4 mc-holo-panel rounded-3xl p-5 space-y-3 h-fit">
        <h2 className="text-base font-extrabold text-[#F2C14E]">
          Compradores registrados ({uniqueEmails.length})
        </h2>
        {uniqueEmails.length === 0 ? (
          <p className="text-xs text-slate-400">
            Aún no hay actividad de compradores en pedidos, direcciones o favoritos.
          </p>
        ) : (
          <div className="space-y-1.5">
            {uniqueEmails.map((em) => {
              const prof = buyerProfiles.find(
                (pr) => normalizeEmail(pr.email) === em
              );
              const fb = blockedUsersFallback[em];
              const blockedRow = Boolean(prof?.is_blocked ?? fb?.is_blocked);
              return (
                <button
                  key={em}
                  type="button"
                  onClick={() => setSelectedBuyerEmail(em)}
                  className={`w-full text-left px-3.5 py-2.5 rounded-xl text-xs font-bold transition flex items-center justify-between gap-2 ${
                    activeBuyerFilter === em
                      ? 'bg-slate-800 border border-[#F2C14E]/80 text-white'
                      : 'bg-slate-900/70 text-slate-200 border border-slate-800 hover:border-slate-600'
                  }`}
                >
                  <span className="truncate">{em}</span>
                  {blockedRow && (
                    <span className="text-[10px] px-2 py-0.5 rounded-full shrink-0 font-extrabold bg-rose-500 text-white">
                      Bloqueado
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        )}
      </div>

      <div className="lg:col-span-8 space-y-5">
        {!activeBuyerFilter ? (
          <div className="mc-holo-panel rounded-3xl p-8 text-center text-sm text-slate-300">
            Selecciona un comprador para ver toda su información.
          </div>
        ) : (
          <>
            <div className="mc-holo-panel mc-holo-3d-card rounded-3xl p-5 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <span className="text-[11px] font-bold uppercase text-slate-400">
                    Perfil inspeccionado
                  </span>
                  <h3 className="text-lg font-extrabold text-white break-all">
                    {activeBuyerFilter}
                  </h3>
                  {activeBuyerProfile?.full_name && (
                    <p className="text-xs font-semibold text-slate-200 mt-0.5">
                      Nombre: {activeBuyerProfile.full_name}
                    </p>
                  )}
                  <p className="text-xs text-slate-400 mt-1">
                    {buyerFilteredOrders.length} pedidos · {buyerFilteredAddresses.length}{' '}
                    direcciones · {buyerFilteredPayments.length} preferencias de pago ·{' '}
                    {buyerFilteredFavorites.length} favoritos
                  </p>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-2.5 text-[11px]">
                    <div className="bg-slate-900 px-3 py-2 rounded-xl border border-slate-800">
                      <span className="font-bold text-slate-400 uppercase block">
                        Cuenta creada
                      </span>
                      <span className="font-semibold text-white">
                        {activeBuyerProfile?.created_at
                          ? new Date(activeBuyerProfile.created_at).toLocaleString('es-CO')
                          : 'Sin registro'}
                      </span>
                    </div>
                    <div className="bg-slate-900 px-3 py-2 rounded-xl border border-slate-800">
                      <span className="font-bold text-slate-400 uppercase block">
                        Último inicio de sesión
                      </span>
                      <span className="font-semibold text-white">
                        {activeBuyerProfile?.last_login_at
                          ? new Date(activeBuyerProfile.last_login_at).toLocaleString('es-CO')
                          : 'Sin registro'}
                      </span>
                    </div>
                    <div className="bg-slate-900 px-3 py-2 rounded-xl border border-slate-800">
                      <span className="font-bold text-slate-400 uppercase block">
                        Última conexión
                      </span>
                      <span className="font-semibold text-white">
                        {activeBuyerProfile?.last_seen_at
                          ? new Date(activeBuyerProfile.last_seen_at).toLocaleString('es-CO')
                          : 'Sin registro'}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={generatingSupportLink}
                    onClick={onGenerateSupportLink}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-600 disabled:opacity-50 text-white text-xs font-extrabold"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    {generatingSupportLink
                      ? 'Generando enlace...'
                      : 'Abrir cuenta (enlace temporal)'}
                  </button>

                  <span
                    className={`inline-flex items-center gap-1.5 text-xs font-extrabold px-3 py-1 rounded-full border ${
                      isActiveBuyerBlocked
                        ? 'bg-rose-500/15 text-rose-200 border-rose-400/35'
                        : 'bg-emerald-500/15 text-emerald-200 border-emerald-400/35'
                    }`}
                  >
                    {isActiveBuyerBlocked ? 'Cuenta bloqueada' : 'Cuenta activa'}
                  </span>
                </div>
              </div>

              {lastSupportLink && (
                <div className="p-3 rounded-2xl bg-slate-900 border border-slate-700 flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="text-slate-200 font-semibold">
                    Enlace de un solo uso listo:
                  </span>
                  <button
                    type="button"
                    onClick={() => navigator.clipboard?.writeText(lastSupportLink)}
                    className="px-3 py-1 rounded-lg bg-[#F2C14E] font-extrabold text-slate-950"
                  >
                    Copiar enlace
                  </button>
                </div>
              )}

              <div className="p-4 rounded-2xl bg-slate-900/90 border border-slate-800 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h4 className="font-extrabold text-xs uppercase text-slate-200 flex items-center gap-1.5">
                    <Monitor className="w-4 h-4 text-[#F2C14E]" /> Telemetría y dispositivo
                  </h4>
                  <span className="text-[11px] text-slate-400">
                    {activeBuyerProfile?.telemetry_updated_at
                      ? `Actualizado: ${new Date(
                          activeBuyerProfile.telemetry_updated_at
                        ).toLocaleString('es-CO')}`
                      : 'Sin telemetría registrada aún'}
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
                  <div className="bg-slate-950 px-3 py-2 rounded-xl border border-slate-800">
                    <span className="text-[10px] font-bold uppercase text-slate-400 block">
                      Dispositivo / Navegador
                    </span>
                    <span className="font-bold text-white">
                      {activeBuyerProfile?.last_device_summary || 'No registrado'}
                    </span>
                  </div>
                  <div className="bg-slate-950 px-3 py-2 rounded-xl border border-slate-800">
                    <span className="text-[10px] font-bold uppercase text-slate-400 flex items-center gap-1">
                      <Globe className="w-3 h-3" /> Ubicación aproximada
                    </span>
                    <span className="font-bold text-white">
                      {activeBuyerProfile?.last_country_city || 'No registrada'}
                    </span>
                  </div>
                  <div className="bg-slate-950 px-3 py-2 rounded-xl border border-slate-800">
                    <span className="text-[10px] font-bold uppercase text-slate-400 block">
                      IP de red
                    </span>
                    <span className="font-mono font-bold text-[#F2C14E]">
                      {activeBuyerProfile?.last_ip || 'No registrada'}
                    </span>
                  </div>
                </div>

                {activeBuyerProfile?.last_user_agent && (
                  <p className="text-[11px] text-slate-300 bg-slate-950 px-3 py-1.5 rounded-xl border border-slate-800 break-all">
                    <strong>User-Agent:</strong> {activeBuyerProfile.last_user_agent}
                  </p>
                )}
              </div>

              <div className="p-4 rounded-2xl bg-rose-950/30 border border-rose-500/30 space-y-3">
                <h4 className="font-extrabold text-xs uppercase text-rose-200 flex items-center gap-1.5">
                  <Ban className="w-4 h-4" /> Bloqueo por infracción (motivo y fecha)
                </h4>

                {isActiveBuyerBlocked && (
                  <div className="bg-slate-950 p-3 rounded-xl border border-rose-400/30 text-xs space-y-1">
                    <p className="font-extrabold text-rose-300">
                      Bloqueado desde:{' '}
                      {activeBlockedAt
                        ? new Date(activeBlockedAt).toLocaleString('es-CO')
                        : 'Fecha registrada'}
                    </p>
                    <p className="text-slate-200">
                      <strong>Motivo:</strong>{' '}
                      {activeBlockedReason || 'Infracción registrada'}
                    </p>
                  </div>
                )}

                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    placeholder="Motivo de infracción o fraude (obligatorio para bloquear)..."
                    value={blockReasonInput}
                    onChange={(e) => setBlockReasonInput(e.target.value)}
                    className="flex-1 rounded-xl border border-rose-400/30 px-3 py-2 text-xs bg-slate-950 text-white"
                  />
                  {!isActiveBuyerBlocked ? (
                    <button
                      type="button"
                      disabled={savingUserBlock}
                      onClick={() => onToggleUserBlock(true)}
                      className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-rose-500 hover:bg-rose-400 disabled:opacity-50 text-white text-xs font-extrabold shrink-0"
                    >
                      <Ban className="w-3.5 h-3.5" />
                      {savingUserBlock ? 'Bloqueando...' : 'Bloquear usuario'}
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={savingUserBlock}
                      onClick={() => onToggleUserBlock(false)}
                      className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-slate-950 text-xs font-extrabold shrink-0"
                    >
                      <Unlock className="w-3.5 h-3.5" />
                      {savingUserBlock ? 'Desbloqueando...' : 'Desbloquear usuario'}
                    </button>
                  )}
                </div>
              </div>

              <div className="pt-3 border-t border-slate-800">
                <h4 className="font-extrabold text-xs uppercase text-slate-200 mb-2 flex items-center gap-1.5">
                  <KeyRound className="w-4 h-4 text-[#F2C14E]" /> Clave de acceso del cliente
                </h4>
                <ClientPasswordCell
                  passwordValue={activeBuyerProfile?.client_access_key}
                  updatedAt={activeBuyerProfile?.password_updated_at}
                  activePin={adminPin}
                />
              </div>
            </div>

            <div className="mc-holo-panel rounded-3xl p-5 space-y-3">
              <h4 className="font-extrabold text-sm text-white flex items-center gap-2">
                <MapPin className="w-4 h-4 text-[#F2C14E]" /> Direcciones guardadas
              </h4>
              {buyerFilteredAddresses.length === 0 ? (
                <p className="text-xs text-slate-400">Sin direcciones guardadas.</p>
              ) : (
                buyerFilteredAddresses.map((a) => (
                  <div
                    key={a.id}
                    className="bg-slate-900 border border-slate-800 p-3 rounded-2xl text-xs"
                  >
                    <p className="font-bold text-white">
                      {a.label} {a.is_default ? '(Predeterminada)' : ''} — {a.address_line}
                    </p>
                    {a.city_department && (
                      <p className="text-slate-300">{a.city_department}</p>
                    )}
                    {a.phone && <p className="text-slate-400">Tel: {a.phone}</p>}
                  </div>
                ))
              )}
            </div>

            <div className="mc-holo-panel rounded-3xl p-5 space-y-3">
              <h4 className="font-extrabold text-sm text-white flex items-center gap-2">
                <CreditCard className="w-4 h-4 text-[#F2C14E]" /> Preferencias de pago
              </h4>
              {buyerFilteredPayments.length === 0 ? (
                <p className="text-xs text-slate-400">Sin preferencias de pago guardadas.</p>
              ) : (
                buyerFilteredPayments.map((pm) => (
                  <div
                    key={pm.id}
                    className="bg-slate-900 border border-slate-800 p-3 rounded-2xl text-xs"
                  >
                    <p className="font-bold text-white">
                      {pm.method_type} · {pm.alias}
                    </p>
                    {pm.reference_hint && (
                      <p className="text-slate-300">{pm.reference_hint}</p>
                    )}
                  </div>
                ))
              )}
            </div>

            <div className="mc-holo-panel rounded-3xl p-5 space-y-3">
              <h4 className="font-extrabold text-sm text-white flex items-center gap-2">
                <Heart className="w-4 h-4 text-rose-400" /> Favoritos guardados
              </h4>
              {buyerFilteredFavorites.length === 0 ? (
                <p className="text-xs text-slate-400">Sin productos favoritos.</p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {buyerFilteredFavorites.map((f) => (
                    <span
                      key={f.id}
                      className="inline-flex items-center gap-2 text-xs font-bold bg-rose-500/15 text-white border border-rose-400/30 px-3 py-1.5 rounded-xl"
                    >
                      {f.product?.images?.[0] && (
                        <button
                          type="button"
                          onClick={() => onPreviewImage?.(f.product.images[0])}
                          className="w-6 h-6 rounded-md overflow-hidden border border-rose-300/35 shrink-0"
                        >
                          <img
                            src={f.product.images[0]}
                            alt=""
                            className="w-full h-full object-cover"
                          />
                        </button>
                      )}
                      <span>{f.product?.title || f.product_id}</span>
                    </span>
                  ))}
                </div>
              )}
            </div>

            <div className="mc-holo-panel rounded-3xl p-5 space-y-3">
              <h4 className="font-extrabold text-sm text-white flex items-center gap-2">
                <Package className="w-4 h-4 text-[#F2C14E]" /> Historial de pedidos
              </h4>
              {buyerFilteredOrders.length === 0 ? (
                <p className="text-xs text-slate-400">Sin pedidos registrados.</p>
              ) : (
                buyerFilteredOrders.map((o) => (
                  <div
                    key={o.id}
                    className="bg-slate-900 border border-slate-800 p-3.5 rounded-2xl text-xs flex flex-wrap items-center gap-3"
                  >
                    <OrderProductThumb
                      ord={o}
                      products={products}
                      onPreview={onPreviewImage}
                      size="sm"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="font-extrabold text-white">
                        {o.order_code} · {o.product_name} ({formatCOP(o.product_price)})
                      </p>
                      <p className="text-slate-300">
                        Estado: <strong>{o.status}</strong> · Entrega: {o.delivery_address}
                      </p>
                      {o.return_status && (
                        <p className="text-amber-300 font-semibold mt-0.5">
                          Devolución/Reembolso: {o.return_status}
                        </p>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
