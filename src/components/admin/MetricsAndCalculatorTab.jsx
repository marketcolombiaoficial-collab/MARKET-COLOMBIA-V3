import React, { useState, useMemo } from 'react';
import { BarChart3, TrendingUp, PieChart, Calculator } from 'lucide-react';
import { formatCOP } from '../../utils/formatCOP';
import { calculateMarketShippingCOP } from '../../utils/shippingCalculator';
import { getOrderTotalCop } from '../../utils/adminHelpers';
import { ProductReviewHoloPicker } from './AdminSharedWidgets';

export default function MetricsAndCalculatorTab({
  orders = [],
  products = [],
  sellers = [],
  reviewsCountByProduct = {},
  onPreviewImage,
}) {
  const [range, setRange] = useState('30d');
  const [selectedSeller, setSelectedSeller] = useState('ALL');

  const [calcProductId, setCalcProductId] = useState('');
  const [salePrice, setSalePrice] = useState('85000');
  const [supplierCost, setSupplierCost] = useState('42000');
  const [shippingAssumed, setShippingAssumed] = useState('0');
  const [feePercent, setFeePercent] = useState('8');
  const [adsOrPack, setAdsOrPack] = useState('5000');
  const [fixedMonthlyCost, setFixedMonthlyCost] = useState('0');
  const [unitsToCalc, setUnitsToCalc] = useState('10');

  // Cubicaje / peso volumétrico
  const [lengthCm, setLengthCm] = useState('30');
  const [widthCm, setWidthCm] = useState('20');
  const [heightCm, setHeightCm] = useState('15');
  const [realWeightKg, setRealWeightKg] = useState('1.2');
  const [volFactor, setVolFactor] = useState('5000');

  const rangeDaysMap = { '7d': 7, '15d': 15, '30d': 30, '6m': 180, '1y': 365 };
  const rangeLabelMap = {
    '7d': '7 días',
    '15d': '15 días',
    '30d': '30 días',
    '6m': '6 meses',
    '1y': '1 año',
  };

  const filteredOrders = useMemo(() => {
    const days = rangeDaysMap[range] || 30;
    const cutoff = Date.now() - days * 24 * 60 * 60 * 1000;
    return orders.filter((o) => {
      const ts = new Date(o?.created_at || 0).getTime();
      if (!Number.isNaN(ts) && ts < cutoff) return false;
      if (selectedSeller !== 'ALL') {
        const sName = String(o?.seller_name || 'Market Colombia Oficial').trim();
        if (sName !== selectedSeller) return false;
      }
      return true;
    });
  }, [orders, range, selectedSeller]);

  const sellerNames = useMemo(() => {
    const set = new Set();
    sellers.forEach((s) => s?.name && set.add(String(s.name).trim()));
    orders.forEach((o) => set.add(String(o?.seller_name || 'Market Colombia Oficial').trim()));
    return Array.from(set);
  }, [sellers, orders]);

  const salesBySeller = useMemo(() => {
    const map = {};
    const days = rangeDaysMap[range] || 30;
    const cutoff = Date.now() - days * 24 * 60 * 60 * 1000;
    orders.forEach((o) => {
      const ts = new Date(o?.created_at || 0).getTime();
      if (!Number.isNaN(ts) && ts < cutoff) return;
      const sName = String(o?.seller_name || 'Market Colombia Oficial').trim();
      const total = getOrderTotalCop(o);
      if (!map[sName]) map[sName] = { name: sName, total: 0, count: 0 };
      map[sName].total += total;
      map[sName].count += 1;
    });
    return Object.values(map).sort((a, b) => b.total - a.total);
  }, [orders, range]);

  const totals = useMemo(() => {
    const gross = filteredOrders.reduce((acc, o) => acc + getOrderTotalCop(o), 0);
    const shippingCalcList = filteredOrders.map((o) =>
      calculateMarketShippingCOP(
        getOrderTotalCop(o),
        o?.shipping_type,
        o?.shipping_tier || 'Estándar',
        o
      )
    );
    const shippingCollected = shippingCalcList.reduce((acc, s) => acc + s.cost, 0);
    const freeBucketCount = shippingCalcList.filter((s) => s.isFree).length;
    const colCount = filteredOrders.filter(
      (o) => !String(o?.shipping_type || '').toLowerCase().includes('international')
    ).length;
    const intCount = filteredOrders.length - colCount;
    return {
      gross,
      shippingCollected,
      avgTicket: filteredOrders.length > 0 ? gross / filteredOrders.length : 0,
      freeBucketCount,
      colCount,
      intCount,
    };
  }, [filteredOrders]);

  const maxSellerSales = Math.max(1, ...salesBySeller.map((s) => s.total));
  const totalAllSellers = Math.max(
    1,
    salesBySeller.reduce((acc, s) => acc + s.total, 0)
  );
  const donutColors = ['#F2C14E', '#38BDF8', '#34D399', '#A78BFA', '#FB7185', '#60A5FA'];

  const donutGradient = useMemo(() => {
    if (salesBySeller.length === 0) return 'conic-gradient(#1e293b 0% 100%)';
    let acc = 0;
    const stops = salesBySeller.map((s, idx) => {
      const pct = (s.total / totalAllSellers) * 100;
      const start = acc;
      acc += pct;
      const color = donutColors[idx % donutColors.length];
      return `${color} ${start.toFixed(1)}% ${acc.toFixed(1)}%`;
    });
    return `conic-gradient(${stops.join(', ')})`;
  }, [salesBySeller, totalAllSellers]);

  const handleLoadProductIntoCalc = (id) => {
    setCalcProductId(id);
    if (!id) return;
    const p = products.find((item) => item.id === id);
    if (!p) return;
    const price = Number(p.price) || 0;
    setSalePrice(String(price));
    setSupplierCost(String(Math.round(price * 0.55)));
    const ship = calculateMarketShippingCOP(
      price,
      p.shipping_type,
      p.shipping_tier || 'Estándar',
      p
    );
    setShippingAssumed(ship.isFree ? '16000' : '0');
    setUnitsToCalc(String(Math.max(1, Number(p.stock_quantity) || 1)));
  };

  const priceNum = Number(salePrice) || 0;
  const costNum = Number(supplierCost) || 0;
  const shipNum = Number(shippingAssumed) || 0;
  const feeNum = Number(feePercent) || 0;
  const adsNum = Number(adsOrPack) || 0;
  const fixedNum = Number(fixedMonthlyCost) || 0;
  const unitsNum = Math.max(1, Number(unitsToCalc) || 1);

  const feeValue = priceNum * (feeNum / 100);
  const totalCostPerUnit = costNum + shipNum + feeValue + adsNum;
  const profitPerUnit = priceNum - totalCostPerUnit;
  const marginPercent = priceNum > 0 ? (profitPerUnit / priceNum) * 100 : 0;
  const roiPercent = totalCostPerUnit > 0 ? (profitPerUnit / totalCostPerUnit) * 100 : 0;
  const breakEvenUnits =
    fixedNum > 0 && profitPerUnit > 0 ? Math.ceil(fixedNum / profitPerUnit) : null;

  const l = Number(lengthCm) || 0;
  const w = Number(widthCm) || 0;
  const h = Number(heightCm) || 0;
  const factor = Math.max(1, Number(volFactor) || 5000);
  const realKg = Number(realWeightKg) || 0;
  const volumeM3 = (l * w * h) / 1_000_000;
  const volumetricKg = (l * w * h) / factor;
  const billableKg = Math.max(realKg, volumetricKg);

  return (
    <div className="space-y-6">
      <div className="mc-holo-panel rounded-3xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-extrabold text-white flex items-center gap-2">
            <BarChart3 className="w-5 h-5 text-[#F2C14E]" />
            Métricas, Fórmulas y Cubicaje
          </h2>
          <p className="text-xs text-slate-300 mt-0.5">
            Analiza la tienda completa, proyecta márgenes reales sin cero bloqueado y calcula peso volumétrico.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {Object.keys(rangeDaysMap).map((key) => (
            <button
              key={key}
              type="button"
              onClick={() => setRange(key)}
              className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition ${
                range === key
                  ? 'bg-[#F2C14E] text-slate-950 border-[#F2C14E]'
                  : 'bg-slate-900 text-slate-200 border-slate-700 hover:border-slate-500'
              }`}
            >
              {rangeLabelMap[key]}
            </button>
          ))}

          <select
            value={selectedSeller}
            onChange={(e) => setSelectedSeller(e.target.value)}
            className="rounded-xl border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-bold text-white"
          >
            <option value="ALL">Toda la tienda</option>
            {sellerNames.map((name) => (
              <option key={name} value={name}>
                {name}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="mc-holo-panel mc-holo-3d-card rounded-2xl p-4">
          <span className="text-[11px] font-bold uppercase text-slate-400">
            Ventas ({rangeLabelMap[range]})
          </span>
          <p className="text-xl font-black text-[#F2C14E] mt-1">{formatCOP(totals.gross)}</p>
          <p className="text-[11px] text-slate-400">{filteredOrders.length} pedidos</p>
        </div>
        <div className="mc-holo-panel mc-holo-3d-card rounded-2xl p-4">
          <span className="text-[11px] font-bold uppercase text-slate-400">Ticket promedio</span>
          <p className="text-xl font-black text-white mt-1">{formatCOP(totals.avgTicket)}</p>
          <p className="text-[11px] text-slate-400">Por pedido en el periodo</p>
        </div>
        <div className="mc-holo-panel mc-holo-3d-card rounded-2xl p-4">
          <span className="text-[11px] font-bold uppercase text-emerald-400">
            Apartado Gratis
          </span>
          <p className="text-xl font-black text-white mt-1">{totals.freeBucketCount}</p>
          <p className="text-[11px] text-slate-400">No cobrados al encargado</p>
        </div>
        <div className="mc-holo-panel mc-holo-3d-card rounded-2xl p-4">
          <span className="text-[11px] font-bold uppercase text-sky-400">
            Envío estimado cobrado
          </span>
          <p className="text-xl font-black text-white mt-1">
            {formatCOP(totals.shippingCollected)}
          </p>
          <p className="text-[11px] text-slate-400">
            {totals.colCount} Col · {totals.intCount} Int
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 mc-holo-panel rounded-3xl p-5 space-y-4">
          <h3 className="text-sm font-extrabold uppercase text-[#F2C14E] flex items-center gap-2">
            <TrendingUp className="w-4 h-4" /> Diagrama de Barras — Ventas por Vendedor
          </h3>
          {salesBySeller.length === 0 ? (
            <p className="text-xs text-slate-400 py-8 text-center">
              Sin pedidos registrados en este periodo.
            </p>
          ) : (
            <div className="space-y-3">
              {salesBySeller.map((s, idx) => {
                const widthPct = Math.max(4, Math.round((s.total / maxSellerSales) * 100));
                const sharePct = ((s.total / totalAllSellers) * 100).toFixed(1);
                return (
                  <div key={s.name} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-bold text-white truncate max-w-[60%]">{s.name}</span>
                      <span className="font-extrabold text-[#F2C14E]">
                        {formatCOP(s.total)} ({sharePct}%)
                      </span>
                    </div>
                    <div className="w-full h-3 rounded-full bg-slate-900 border border-slate-800 overflow-hidden">
                      <div
                        className="h-full rounded-full transition-all duration-500"
                        style={{
                          width: `${widthPct}%`,
                          backgroundColor: donutColors[idx % donutColors.length],
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="lg:col-span-5 mc-holo-panel rounded-3xl p-5 space-y-4">
          <h3 className="text-sm font-extrabold uppercase text-[#F2C14E] flex items-center gap-2">
            <PieChart className="w-4 h-4" /> Diagrama Circular — Participación %
          </h3>
          <div className="flex flex-col sm:flex-row lg:flex-col items-center gap-5">
            <div
              className="w-44 h-44 rounded-full relative flex items-center justify-center shrink-0 border border-slate-700 shadow-lg"
              style={{ background: donutGradient }}
            >
              <div className="w-24 h-24 rounded-full bg-slate-950 flex flex-col items-center justify-center text-center p-2">
                <span className="text-[10px] font-bold text-slate-400 uppercase">Total</span>
                <span className="text-xs font-black text-[#F2C14E]">
                  {formatCOP(
                    totalAllSellers === 1 && salesBySeller.length === 0 ? 0 : totalAllSellers
                  )}
                </span>
              </div>
            </div>
            <div className="w-full space-y-1.5 text-xs">
              {salesBySeller.map((s, idx) => (
                <div key={s.name} className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-2 truncate text-slate-200">
                    <span
                      className="w-3 h-3 rounded-sm shrink-0"
                      style={{ backgroundColor: donutColors[idx % donutColors.length] }}
                    />
                    <span className="truncate">{s.name}</span>
                  </span>
                  <span className="font-bold text-white shrink-0">
                    {((s.total / totalAllSellers) * 100).toFixed(1)}%
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      <div className="mc-holo-panel rounded-3xl p-6 space-y-5">
        <div className="border-b border-slate-800 pb-4 space-y-4">
          <h3 className="text-lg font-extrabold text-[#F2C14E] flex items-center gap-2">
            <Calculator className="w-5 h-5" /> Calculadora de Ganancia y Fórmulas
          </h3>

          <ProductReviewHoloPicker
            products={products}
            selectedId={calcProductId}
            onSelect={handleLoadProductIntoCalc}
            reviewsCountByProduct={reviewsCountByProduct}
            onPreviewImage={onPreviewImage}
            label="Cargar datos desde un producto (selector visual)"
            showEmptyOption
            emptyLabel="Cálculo manual (selecciona un producto si deseas precargar)"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          {[
            ['Precio de venta (COP)', salePrice, setSalePrice],
            ['Costo del producto (COP)', supplierCost, setSupplierCost],
            ['Envío asumido (COP)', shippingAssumed, setShippingAssumed],
            ['Comisión plataforma (%)', feePercent, setFeePercent],
            ['Empaque / pauta (COP)', adsOrPack, setAdsOrPack],
            ['Costos fijos mes (COP)', fixedMonthlyCost, setFixedMonthlyCost],
            ['Unidades a proyectar', unitsToCalc, setUnitsToCalc],
          ].map(([label, val, setter]) => (
            <div key={label}>
              <label className="block font-bold text-slate-300 mb-1">{label}</label>
              <input
                type="text"
                inputMode="decimal"
                value={val}
                onChange={(e) => setter(e.target.value)}
                placeholder="0"
                className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-white focus:outline-none focus:border-[#F2C14E]"
              />
            </div>
          ))}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 pt-1">
          <div className="bg-slate-900/90 border border-slate-700/80 rounded-2xl p-4">
            <span className="text-[11px] font-bold text-slate-400 uppercase">
              Ganancia neta / unidad
            </span>
            <p
              className={`text-2xl font-black mt-1 ${
                profitPerUnit >= 0 ? 'text-emerald-400' : 'text-rose-400'
              }`}
            >
              {formatCOP(profitPerUnit)}
            </p>
          </div>
          <div className="bg-slate-900/90 border border-slate-700/80 rounded-2xl p-4">
            <span className="text-[11px] font-bold text-slate-400 uppercase">
              Margen / ROI
            </span>
            <p className="text-xl font-black text-[#F2C14E] mt-1">
              {marginPercent.toFixed(1)}% · ROI {roiPercent.toFixed(1)}%
            </p>
          </div>
          <div className="bg-slate-900/90 border border-slate-700/80 rounded-2xl p-4">
            <span className="text-[11px] font-bold text-slate-400 uppercase">
              Ganancia ({unitsNum} ud.)
            </span>
            <p
              className={`text-2xl font-black mt-1 ${
                profitPerUnit >= 0 ? 'text-sky-300' : 'text-rose-400'
              }`}
            >
              {formatCOP(profitPerUnit * unitsNum)}
            </p>
          </div>
          <div className="bg-slate-900/90 border border-slate-700/80 rounded-2xl p-4">
            <span className="text-[11px] font-bold text-slate-400 uppercase">
              Punto de equilibrio
            </span>
            <p className="text-xl font-black text-white mt-1">
              {breakEvenUnits ? `${breakEvenUnits} ud.` : '—'}
            </p>
          </div>
        </div>
      </div>

      <div className="mc-holo-panel rounded-3xl p-6 space-y-4">
        <h3 className="text-lg font-extrabold text-[#F2C14E] flex items-center gap-2">
          <Calculator className="w-5 h-5" /> Calculadora de Cubicaje y Peso Volumétrico
        </h3>
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 text-xs">
          {[
            ['Largo (cm)', lengthCm, setLengthCm],
            ['Ancho (cm)', widthCm, setWidthCm],
            ['Alto (cm)', heightCm, setHeightCm],
            ['Peso real (kg)', realWeightKg, setRealWeightKg],
          ].map(([label, val, setter]) => (
            <div key={label}>
              <label className="block font-bold text-slate-300 mb-1">{label}</label>
              <input
                type="text"
                inputMode="decimal"
                value={val}
                onChange={(e) => setter(e.target.value)}
                placeholder="0"
                className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-white focus:outline-none focus:border-[#F2C14E]"
              />
            </div>
          ))}
          <div>
            <label className="block font-bold text-slate-300 mb-1">Factor divisor</label>
            <select
              value={volFactor}
              onChange={(e) => setVolFactor(e.target.value)}
              className="w-full rounded-xl border border-slate-700 bg-slate-900 px-3 py-2 text-white focus:outline-none focus:border-[#F2C14E]"
            >
              <option value="5000">5000 (Aéreo / Courier)</option>
              <option value="6000">6000 (Estándar)</option>
              <option value="400">400 (Carga especial)</option>
            </select>
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          <div className="bg-slate-900/90 border border-slate-700/80 rounded-2xl p-3.5">
            <span className="text-slate-400 uppercase font-bold block">Volumen</span>
            <span className="text-lg font-black text-white">{volumeM3.toFixed(4)} m³</span>
          </div>
          <div className="bg-slate-900/90 border border-slate-700/80 rounded-2xl p-3.5">
            <span className="text-slate-400 uppercase font-bold block">Peso volumétrico</span>
            <span className="text-lg font-black text-[#F2C14E]">
              {volumetricKg.toFixed(2)} kg
            </span>
          </div>
          <div className="bg-slate-900/90 border border-slate-700/80 rounded-2xl p-3.5">
            <span className="text-slate-400 uppercase font-bold block">Peso facturable</span>
            <span className="text-lg font-black text-emerald-400">
              {billableKg.toFixed(2)} kg
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
