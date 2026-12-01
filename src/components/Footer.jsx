import React from 'react';
import { Mail, ShieldCheck, Truck, Globe } from 'lucide-react';

export default function Footer({ storeSettings }) {
  const email = storeSettings?.contact_email || 'marketcolombia.oficial@gmail.com';

  return (
    <footer className="bg-[#0C2942] text-slate-300 mt-16 border-t border-white/10">
      <div className="max-w-7xl mx-auto px-4 py-10 grid grid-cols-1 md:grid-cols-3 gap-8">
        <div>
          <h3 className="text-white font-extrabold text-lg">
            {storeSettings?.store_name || 'Market Colombia'}
          </h3>
          <p className="text-[#F2C14E] text-sm font-medium mt-1">
            {storeSettings?.slogan || 'De Colombia para todo el mundo.'}
          </p>
          <p className="text-xs text-slate-300 mt-2 leading-relaxed">
            {storeSettings?.sub_slogan || 'Buenos precios, productos reales.'} Plataforma de
            comercio electrónico transparente con precios fijos en pesos colombianos (COP) y
            envíos gratuitos.
          </p>
        </div>

        <div>
          <h4 className="text-white font-bold text-sm uppercase tracking-wider mb-3">
            Modalidades y Garantía
          </h4>
          <ul className="space-y-2 text-xs">
            <li className="flex items-center gap-2">
              <Truck className="w-4 h-4 text-emerald-400 shrink-0" />
              <span>Envío Col: entrega nacional rápida sin costo adicional.</span>
            </li>
            <li className="flex items-center gap-2">
              <Globe className="w-4 h-4 text-sky-400 shrink-0" />
              <span>Envío International: cobertura internacional gratuita.</span>
            </li>
            <li className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-[#F2C14E] shrink-0" />
              <span>Compra protegida con confirmación inmediata de orden.</span>
            </li>
          </ul>
        </div>

        <div>
          <h4 className="text-white font-bold text-sm uppercase tracking-wider mb-3">
            Contacto Oficial
          </h4>
          <a
            href={`mailto:${email}`}
            className="inline-flex items-center gap-2 text-sm text-[#F2C14E] hover:underline break-all"
          >
            <Mail className="w-4 h-4 shrink-0" />
            <span>{email}</span>
          </a>
          <p className="text-xs text-slate-400 mt-3">
            Atención a compradores, soporte de pedidos y gestión de vendedores verificados.
          </p>
        </div>
      </div>

      <div className="border-t border-white/10 py-4 px-4 text-center text-xs text-slate-400">
        © {new Date().getFullYear()} {storeSettings?.store_name || 'Market Colombia'} — Todos los
        derechos reservados.
      </div>
    </footer>
  );
}
