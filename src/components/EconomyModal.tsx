import React from 'react';
import {
  ArrowRight,
  Building2,
  Coins,
  Crown,
  Factory,
  Heart,
  Map,
  MapPin,
  ShoppingBag,
  Truck,
  Users,
  Wallet,
  X,
  Zap,
} from 'lucide-react';
import {
  BUILDING_CATALOG,
  GOOD_META,
  MAP_SECTORS,
  getBuildingWorldCenter,
  getExtraSectorsDailyTax,
  normalizeUnlockedSectors,
} from '../data/catalog';
import { computePowerSummary, useGameStore } from '../store/useGameStore';

export const EconomyModal: React.FC = () => {
  const show = useGameStore((s) => s.showEconomyModal);
  const setShow = useGameStore((s) => s.setShowEconomyModal);
  const treasury = useGameStore((s) => s.treasury);
  const taxRate = useGameStore((s) => s.taxRate);
  const setTaxRate = useGameStore((s) => s.setTaxRate);
  const buildings = useGameStore((s) => s.buildings);
  const sims = useGameStore((s) => s.sims);
  const deliveries = useGameStore((s) => s.deliveries);
  const dailyStats = useGameStore((s) => s.dailyStats);
  const economyHistory = useGameStore((s) => s.economyHistory);
  const townControlMode = useGameStore((s) => s.townControlMode ?? 'ai');
  const unlockedSectors = useGameStore((s) => s.unlockedSectors);
  const selectBuilding = useGameStore((s) => s.selectBuilding);
  const requestCameraFocus = useGameStore((s) => s.requestCameraFocus);
  const setTownControlMode = useGameStore((s) => s.setTownControlMode);
  const setShowMapModal = useGameStore((s) => s.setShowMapModal);

  if (!show) return null;

  const power = computePowerSummary(buildings);
  const sectors = normalizeUnlockedSectors(unlockedSectors);
  const extraSectors = Math.max(0, sectors.length - 1);
  const sectorDailyTax = getExtraSectorsDailyTax(extraSectors);
  const totalBaskiWealth = Math.round(sims.reduce((sum, s) => sum + Math.max(0, s.wallet), 0));
  const shops = buildings.filter((b) => BUILDING_CATALOG[b.typeId].category === 'shop');
  const factories = buildings.filter(
    (b) => BUILDING_CATALOG[b.typeId].category === 'industry' && b.typeId !== 'solar_plant',
  );
  const avgMood =
    sims.length > 0 ? Math.round(sims.reduce((sum, s) => sum + s.mood, 0) / sims.length) : 80;

  const jumpToBuilding = (bId: string) => {
    const b = buildings.find((item) => item.id === bId);
    if (!b) return;
    const def = BUILDING_CATALOG[b.typeId];
    const c = getBuildingWorldCenter(b.gx, b.gz, def.widthCells, def.depthCells);
    selectBuilding(b.id, false);
    requestCameraFocus(c.x, c.z, 26, 0.85);
    setShow(false);
  };

  const recentHistory = economyHistory.slice(-8);
  const maxBar = Math.max(
    500,
    ...recentHistory.map((h) => Math.max(h.dailyShopRevenue + h.dailyIndustryRevenue + h.dailyTaxIncome, h.dailyUpkeep)),
  );

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-sm p-2.5 sm:p-4">
      <div className="glass-panel rounded-2xl sm:rounded-3xl w-full max-w-5xl max-h-[92dvh] flex flex-col overflow-hidden border border-slate-700/70">
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 sm:px-6 sm:py-4 border-b border-slate-700/60 gap-2">
          <div className="min-w-0">
            <h2 className="font-display font-extrabold text-base sm:text-xl text-white flex items-center gap-2">
              <Building2 className="w-5 h-5 text-sky-400 shrink-0" />
              <span className="truncate">Economía, Tiendas e Industria</span>
            </h2>
            <p className="text-[11px] sm:text-xs text-slate-400 mt-0.5 hidden sm:block">
              Las fábricas del Polígono Sur suministran por puente a las tiendas del Casco Urbano, donde compran tus Sims.
            </p>
          </div>
          <button
            onClick={() => setShow(false)}
            className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-3.5 sm:p-6 overflow-y-auto flex flex-col gap-4 sm:gap-5">
          {/* KPI Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-2.5 sm:gap-3">
            <div className="bg-slate-900/75 rounded-2xl p-3.5 border border-slate-800">
              <div className="text-[11px] text-slate-400 flex items-center gap-1">
                <Coins className="w-3.5 h-3.5 text-emerald-400" /> Tesorería
              </div>
              <div className="font-display font-extrabold text-xl text-emerald-400 mt-1">
                €{Math.round(treasury).toLocaleString('es-ES')}
              </div>
            </div>
            <div className="bg-slate-900/75 rounded-2xl p-3.5 border border-slate-800">
              <div className="text-[11px] text-slate-400 flex items-center gap-1">
                <ShoppingBag className="w-3.5 h-3.5 text-amber-400" /> Ventas Tiendas Hoy
              </div>
              <div className="font-display font-extrabold text-xl text-amber-300 mt-1">
                €{Math.round(dailyStats.shopRevenue).toLocaleString('es-ES')}
              </div>
              <div className="text-[10px] text-slate-500">{dailyStats.itemsSold} compras</div>
            </div>
            <div className="bg-slate-900/75 rounded-2xl p-3.5 border border-slate-800">
              <div className="text-[11px] text-slate-400 flex items-center gap-1">
                <Factory className="w-3.5 h-3.5 text-indigo-400" /> Export. Industria
              </div>
              <div className="font-display font-extrabold text-xl text-indigo-300 mt-1">
                €{Math.round(dailyStats.industryExportRevenue).toLocaleString('es-ES')}
              </div>
              <div className="text-[10px] text-slate-500">
                {Math.round(dailyStats.goodsProduced)} ud producidas
              </div>
            </div>
            <div className="bg-slate-900/75 rounded-2xl p-3.5 border border-slate-800">
              <div className="text-[11px] text-slate-400 flex items-center gap-1">
                <Zap className="w-3.5 h-3.5 text-emerald-400" /> Red Eléctrica
              </div>
              <div
                className={`font-display font-extrabold text-xl mt-1 ${
                  power.net >= 0 ? 'text-emerald-300' : 'text-rose-400'
                }`}
              >
                {power.generated}/{power.consumed} kW
              </div>
              <div className="text-[10px] text-slate-500">
                Eficiencia {Math.round(power.efficiency * 100)}%
              </div>
            </div>
            <div className="bg-slate-900/75 rounded-2xl p-3.5 border border-slate-800">
              <div className="text-[11px] text-slate-400 flex items-center gap-1">
                <Users className="w-3.5 h-3.5 text-sky-400" /> Población / Ánimo
              </div>
              <div className="font-display font-extrabold text-xl text-white mt-1 flex items-center gap-2">
                {sims.length}
                <span className="text-sm text-rose-400 flex items-center gap-0.5">
                  <Heart className="w-3.5 h-3.5" /> {avgMood}%
                </span>
              </div>
            </div>
          </div>

          {/* Live Supply Chain Columns */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            {/* Industry Column */}
            <div className="bg-slate-900/65 rounded-2xl p-4 border border-slate-800 flex flex-col gap-2.5">
              <div className="flex items-center justify-between">
                <h3 className="font-display font-bold text-sm text-white flex items-center gap-1.5">
                  <Factory className="w-4 h-4 text-indigo-400" />
                  1. Industria (Polígono Sur)
                </h3>
                <span className="text-[11px] text-slate-400">{factories.length} plantas</span>
              </div>
              <div className="flex flex-col gap-2">
                {factories.map((f) => {
                  const def = BUILDING_CATALOG[f.typeId];
                  const prod = def.produces && def.produces !== 'energy' ? def.produces : null;
                  return (
                    <button
                      key={f.id}
                      onClick={() => jumpToBuilding(f.id)}
                      className="text-left p-2.5 rounded-xl bg-slate-800/60 hover:bg-slate-800 border border-slate-700/50 transition cursor-pointer flex items-center justify-between"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-white flex items-center gap-1">
                          <MapPin className="w-3 h-3 text-sky-400 shrink-0" />
                          <span className="truncate">{f.name}</span>
                        </div>
                        <div className="text-[11px] text-slate-400 mt-0.5">
                          {prod ? `${GOOD_META[prod].label}: ${Math.round(f.stock[prod])} ud` : 'Almacén Logístico'}
                        </div>
                      </div>
                      <span className="text-xs font-bold text-emerald-400 shrink-0">
                        €{Math.round(f.revenueToday)}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Logistics & Taxes Column */}
            <div className="bg-slate-900/65 rounded-2xl p-4 border border-slate-800 flex flex-col justify-between gap-3">
              <div>
                <h3 className="font-display font-bold text-sm text-white flex items-center gap-1.5 mb-2.5">
                  <Truck className="w-4 h-4 text-amber-400" />
                  2. Reparto en Puente ({deliveries.length} activos)
                </h3>
                {deliveries.length === 0 ? (
                  <div className="text-xs text-slate-400 bg-slate-800/50 rounded-xl p-3">
                    Las tiendas tienen stock suficiente. Cuando bajen del 65%, los camiones saldrán automáticamente desde las fábricas.
                  </div>
                ) : (
                  <div className="flex flex-col gap-2">
                    {deliveries.map((d) => {
                      const from = buildings.find((b) => b.id === d.fromBuildingId);
                      const to = buildings.find((b) => b.id === d.toBuildingId);
                      return (
                        <div
                          key={d.id}
                          className="p-2.5 rounded-xl bg-slate-800/70 border border-slate-700/50 text-xs"
                        >
                          <div className="flex items-center justify-between font-semibold text-white">
                            <span className="truncate max-w-[105px]">{from?.name}</span>
                            <ArrowRight className="w-3 h-3 text-amber-400 shrink-0" />
                            <span className="truncate max-w-[105px]">{to?.name}</span>
                          </div>
                          <div className="flex items-center justify-between text-[11px] text-slate-400 mt-1">
                            <span>
                              +{d.amount} {GOOD_META[d.good].label.split(' ')[0]}
                            </span>
                            <span>{Math.round(d.progress * 100)}%</span>
                          </div>
                          <div className="h-1 rounded-full bg-slate-700 mt-1 overflow-hidden">
                            <div
                              className="h-full rounded-full"
                              style={{ width: `${d.progress * 100}%`, backgroundColor: d.color }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Tax Policy & Territorial Upkeep */}
              <div className="p-3 rounded-xl bg-slate-800/60 border border-slate-700/50 flex flex-col gap-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-200">Tasa Fiscal (Baskis y Empresas)</span>
                  <span className="font-bold text-sky-300">{Math.round(taxRate * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={0.05}
                  max={0.25}
                  step={0.01}
                  disabled={townControlMode === 'ai'}
                  value={taxRate}
                  onChange={(e) => setTaxRate(parseFloat(e.target.value))}
                  className="w-full accent-sky-400 cursor-pointer disabled:opacity-45"
                />
                <div className="flex justify-between text-[10px] text-slate-400">
                  <span>5% (Fomento)</span>
                  <span>25% (Recaudación)</span>
                </div>
                {townControlMode === 'ai' && (
                  <button
                    type="button"
                    onClick={() => setTownControlMode('admin')}
                    className="mt-0.5 flex items-center justify-center gap-1 py-1 rounded-lg bg-amber-400/20 hover:bg-amber-400/30 border border-amber-400/40 text-amber-200 text-[10px] font-bold cursor-pointer"
                  >
                    <Crown className="w-3 h-3" />
                    Activar Admin para ajustar impuestos
                  </button>
                )}

                <div className="pt-2 mt-1 border-t border-slate-700/60 flex flex-col gap-1 text-[11px]">
                  <div className="flex items-center justify-between">
                    <span className="text-slate-400 flex items-center gap-1">
                      <Wallet className="w-3 h-3 text-amber-400" /> Ahorro total Baskis
                    </span>
                    <span className="font-bold text-amber-300">€{totalBaskiWealth.toLocaleString('es-ES')}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-slate-400 flex items-center gap-1">
                      <Map className="w-3 h-3 text-sky-400" /> Imp. Mapa ({sectors.length}/{MAP_SECTORS.length})
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setShow(false);
                        setShowMapModal(true);
                      }}
                      className="font-bold text-rose-300 hover:underline cursor-pointer"
                    >
                      {sectorDailyTax > 0 ? `-€${sectorDailyTax}/día` : '€0/día · Ampliar'}
                    </button>
                  </div>
                </div>
              </div>
            </div>

            {/* Shops Column */}
            <div className="bg-slate-900/65 rounded-2xl p-4 border border-slate-800 flex flex-col gap-2.5">
              <div className="flex items-center justify-between">
                <h3 className="font-display font-bold text-sm text-white flex items-center gap-1.5">
                  <ShoppingBag className="w-4 h-4 text-emerald-400" />
                  3. Tiendas (Casco Urbano)
                </h3>
                <span className="text-[11px] text-slate-400">{shops.length} comercios</span>
              </div>
              <div className="flex flex-col gap-2">
                {shops.map((sh) => {
                  const def = BUILDING_CATALOG[sh.typeId];
                  const stockSum = (def.sells ?? []).reduce((a, g) => a + Math.round(sh.stock[g] ?? 0), 0);
                  return (
                    <button
                      key={sh.id}
                      onClick={() => jumpToBuilding(sh.id)}
                      className="text-left p-2.5 rounded-xl bg-slate-800/60 hover:bg-slate-800 border border-slate-700/50 transition cursor-pointer flex items-center justify-between"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-white flex items-center gap-1">
                          <MapPin className="w-3 h-3 text-emerald-400 shrink-0" />
                          <span className="truncate">{sh.name}</span>
                        </div>
                        <div className="text-[11px] text-slate-400 mt-0.5">
                          Stock: {stockSum} ud · Precio {Math.round(sh.priceMultiplier * 100)}%
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="text-xs font-bold text-emerald-400">€{Math.round(sh.revenueToday)}</div>
                        <div className="text-[10px] text-slate-500">{sh.salesToday} vts</div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Historical Chart */}
          <div className="bg-slate-900/65 rounded-2xl p-3.5 sm:p-4 border border-slate-800">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <h3 className="font-display font-bold text-xs sm:text-sm text-white">
                Balance Diario Histórico (Ingresos vs Mantenimiento)
              </h3>
              <div className="flex items-center gap-3 text-[11px]">
                <span className="flex items-center gap-1 text-emerald-300">
                  <span className="w-2.5 h-2.5 rounded-sm bg-emerald-400 inline-block" /> Ingresos
                </span>
                <span className="flex items-center gap-1 text-rose-300">
                  <span className="w-2.5 h-2.5 rounded-sm bg-rose-400 inline-block" /> Gastos
                </span>
              </div>
            </div>
            <div className="overflow-x-auto no-scrollbar">
              <div className="grid grid-cols-8 gap-2 h-28 items-end min-w-[320px]">
                {recentHistory.map((h) => {
                  const income = h.dailyShopRevenue + h.dailyIndustryRevenue + h.dailyTaxIncome;
                  const incH = Math.max(8, Math.round((income / maxBar) * 100));
                  const expH = Math.max(8, Math.round((h.dailyUpkeep / maxBar) * 100));
                  return (
                    <div key={h.day} className="flex flex-col items-center gap-1 h-full justify-end">
                      <div className="flex items-end gap-1 h-20 w-full justify-center">
                        <div
                          title={`Ingresos Día ${h.day}: €${income}`}
                          className="w-3 sm:w-4 rounded-t-md bg-emerald-400/85"
                          style={{ height: `${incH}%` }}
                        />
                        <div
                          title={`Gastos Día ${h.day}: €${h.dailyUpkeep}`}
                          className="w-3 sm:w-4 rounded-t-md bg-rose-400/80"
                          style={{ height: `${expH}%` }}
                        />
                      </div>
                      <span className="text-[10px] text-slate-400">D{h.day}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
