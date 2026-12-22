import React, { useState } from 'react';
import {
  ArrowRight,
  Building2,
  Coins,
  Crown,
  Factory,
  Heart,
  Home,
  Key,
  Landmark,
  Map,
  MapPin,
  PiggyBank,
  ShoppingBag,
  TrendingDown,
  TrendingUp,
  Truck,
  Users,
  Wallet,
  X,
  Zap,
} from 'lucide-react';
import {
  BUILDING_CATALOG,
  ECONOMIC_CYCLE_META,
  GOOD_META,
  MAP_SECTORS,
  MUNICIPAL_POLICY_META,
  createDefaultTownEconomy,
  getBuildingWorldCenter,
  getExtraSectorsDailyTax,
  getHouseDailyRent,
  getHouseInteriorSize,
  getHousePurchasePrice,
  normalizeUnlockedSectors,
} from '../data/catalog';
import { computePowerSummary, useGameStore } from '../store/useGameStore';
import { GoodType, MunicipalPolicies } from '../types/game';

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
  const economy = useGameStore((s) => s.economy) ?? createDefaultTownEconomy();
  const townControlMode = useGameStore((s) => s.townControlMode ?? 'ai');
  const unlockedSectors = useGameStore((s) => s.unlockedSectors);
  const authUser = useGameStore((s) => s.authUser);
  const mpProfile = useGameStore((s) => s.mpProfile);

  const selectBuilding = useGameStore((s) => s.selectBuilding);
  const requestCameraFocus = useGameStore((s) => s.requestCameraFocus);
  const setTownControlMode = useGameStore((s) => s.setTownControlMode);
  const setShowMapModal = useGameStore((s) => s.setShowMapModal);
  const togglePolicy = useGameStore((s) => s.togglePolicy);
  const municipalLoan = useGameStore((s) => s.municipalLoan);
  const baskiFinance = useGameStore((s) => s.baskiFinance);
  const buyHouse = useGameStore((s) => s.buyHouse);

  const [tab, setTab] = useState<'macro' | 'supply' | 'personal'>('macro');

  if (!show) return null;

  const power = computePowerSummary(buildings, economy.policies.greenEnergyBonus);
  const sectors = normalizeUnlockedSectors(unlockedSectors);
  const extraSectors = Math.max(0, sectors.length - 1);
  const sectorDailyTax = getExtraSectorsDailyTax(extraSectors);
  const totalBaskiWealth = Math.round(
    sims.reduce(
      (sum, s) =>
        sum +
        Math.max(0, s.wallet) +
        Math.max(0, s.bankSavings ?? 0) +
        (s.stockShares ?? 0) * economy.bilboIndexPrice,
      0,
    ),
  );
  const shops = buildings.filter((b) => BUILDING_CATALOG[b.typeId].category === 'shop');
  const factories = buildings.filter(
    (b) =>
      BUILDING_CATALOG[b.typeId].category === 'industry' &&
      b.typeId !== 'solar_plant' &&
      b.typeId !== 'wind_turbine_park',
  );
  const avgMood =
    sims.length > 0 ? Math.round(sims.reduce((sum, s) => sum + s.mood, 0) / sims.length) : 80;

  const myPlayerId = authUser?.id ?? mpProfile.playerId;
  const mySim = sims.find((s) => s.ownerPlayerId === myPlayerId) ?? null;

  const cycleMeta = ECONOMIC_CYCLE_META[economy.cycle];
  const policyDailyTotal = (Object.keys(MUNICIPAL_POLICY_META) as Array<keyof MunicipalPolicies>).reduce(
    (sum, k) => sum + (economy.policies[k] ? MUNICIPAL_POLICY_META[k].dailyCost : 0),
    0,
  );
  const dailyLoanInterest = Math.round(economy.loanBalance * economy.loanInterestRate);

  const jumpToBuilding = (bId: string) => {
    const b = buildings.find((item) => item.id === bId);
    if (!b) return;
    const def = BUILDING_CATALOG[b.typeId];
    const c = getBuildingWorldCenter(b.gx, b.gz, def.widthCells, def.depthCells, b.rotation);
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
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 backdrop-blur-sm p-2.5 sm:p-4">
      <div className="glass-panel rounded-2xl sm:rounded-3xl w-full max-w-5xl max-h-[92dvh] flex flex-col overflow-hidden border border-slate-700/70">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between px-4 py-3 sm:px-6 sm:py-4 border-b border-slate-700/60 gap-2">
          <div className="min-w-0">
            <h2 className="font-display font-extrabold text-base sm:text-xl text-white flex items-center gap-2">
              <Building2 className="w-5 h-5 text-sky-400 shrink-0" />
              <span className="truncate">Economía Profunda · Mercados y Finanzas</span>
            </h2>
            <p className="text-[11px] sm:text-xs text-slate-400 mt-0.5 hidden sm:block">
              Ciclos macroeconómicos, precios por oferta/demanda, políticas públicas, préstamos municipales, ahorro (+4%) y Bolsa local.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <div className="flex items-center gap-1 bg-slate-900/80 p-1 rounded-xl border border-slate-700/60">
              {(
                [
                  { id: 'macro', label: 'Macro y Políticas' },
                  { id: 'supply', label: 'Cadena y Tiendas' },
                  { id: 'personal', label: 'Tu Baski (€)' },
                ] as const
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTab(t.id)}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                    tab === t.id ? 'bg-sky-500 text-slate-950' : 'text-slate-300 hover:text-white hover:bg-slate-800'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
            <button
              onClick={() => setShow(false)}
              className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer shrink-0"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="p-3.5 sm:p-5 overflow-y-auto flex flex-col gap-4">
          {/* Shared KPI Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-2.5">
            <div className="bg-slate-900/75 rounded-2xl p-3 border border-slate-800">
              <div className="text-[10px] text-slate-400 flex items-center gap-1">
                <Coins className="w-3.5 h-3.5 text-emerald-400" /> Tesorería
              </div>
              <div className="font-display font-extrabold text-lg text-emerald-400 mt-0.5">
                €{Math.round(treasury).toLocaleString('es-ES')}
              </div>
              <div className="text-[10px] text-slate-500">
                {economy.loanBalance > 0
                  ? `Deuda: €${economy.loanBalance.toLocaleString('es-ES')}`
                  : (dailyStats.rentIncome ?? 0) > 0
                    ? `Alquileres hoy: +€${Math.round(dailyStats.rentIncome ?? 0)}`
                    : 'Sin deuda municipal'}
              </div>
            </div>

            <div className="bg-slate-900/75 rounded-2xl p-3 border border-slate-800">
              <div className="text-[10px] text-slate-400 flex items-center gap-1">
                <TrendingUp className="w-3.5 h-3.5 text-sky-400" /> Índice BilboSim
              </div>
              <div className="font-display font-extrabold text-lg text-white mt-0.5 flex items-center gap-1.5">
                €{economy.bilboIndexPrice}
                <span
                  className={`text-[11px] font-bold ${
                    economy.bilboIndexChangePct >= 0 ? 'text-emerald-400' : 'text-rose-400'
                  }`}
                >
                  {economy.bilboIndexChangePct >= 0 ? '+' : ''}
                  {economy.bilboIndexChangePct}%
                </span>
              </div>
              <div className="text-[10px] text-slate-500">Bolsa local por acción</div>
            </div>

            <div className="bg-slate-900/75 rounded-2xl p-3 border border-slate-800">
              <div className="text-[10px] text-slate-400 flex items-center gap-1">
                <ShoppingBag className="w-3.5 h-3.5 text-amber-400" /> Ventas / Export.
              </div>
              <div className="font-display font-extrabold text-lg text-amber-300 mt-0.5">
                €{Math.round(dailyStats.shopRevenue + dailyStats.industryExportRevenue).toLocaleString('es-ES')}
              </div>
              <div className="text-[10px] text-slate-500">
                {dailyStats.itemsSold} vts · {Math.round(dailyStats.goodsProduced)} ud prod.
              </div>
            </div>

            <div className="bg-slate-900/75 rounded-2xl p-3 border border-slate-800">
              <div className="text-[10px] text-slate-400 flex items-center gap-1">
                <Zap className="w-3.5 h-3.5 text-emerald-400" /> Red Eléctrica
              </div>
              <div
                className={`font-display font-extrabold text-lg mt-0.5 ${
                  power.net >= 0 ? 'text-emerald-300' : 'text-rose-400'
                }`}
              >
                {power.generated}/{power.consumed} kW
              </div>
              <div className="text-[10px] text-slate-500">
                Eficiencia {Math.round(power.efficiency * 100)}%
              </div>
            </div>

            <div className="bg-slate-900/75 rounded-2xl p-3 border border-slate-800">
              <div className="text-[10px] text-slate-400 flex items-center gap-1">
                <Users className="w-3.5 h-3.5 text-sky-400" /> Población / Riqueza
              </div>
              <div className="font-display font-extrabold text-lg text-white mt-0.5 flex items-center gap-2">
                {sims.length}
                <span className="text-xs text-rose-400 flex items-center gap-0.5">
                  <Heart className="w-3 h-3" /> {avgMood}%
                </span>
              </div>
              <div className="text-[10px] text-amber-300/90">
                Patrimonio €{totalBaskiWealth.toLocaleString('es-ES')}
              </div>
            </div>
          </div>

          {/* ================================================================= */}
          {/* TAB 1: MACROECONOMICS, COMMODITY MARKETS, POLICIES & BANK LOANS   */}
          {/* ================================================================= */}
          {tab === 'macro' && (
            <>
              {/* Economic Cycle + Commodity Market Prices */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5">
                <div className="lg:col-span-5 bg-slate-900/70 rounded-2xl p-4 border border-slate-800 flex flex-col justify-between gap-3">
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className="px-2.5 py-1 rounded-full text-xs font-extrabold border"
                        style={{
                          color: cycleMeta.color,
                          borderColor: `${cycleMeta.color}55`,
                          backgroundColor: `${cycleMeta.color}18`,
                        }}
                      >
                        {cycleMeta.emoji} {cycleMeta.label}
                      </span>
                      <span className="text-[11px] text-slate-400">
                        Cambia en ~{economy.cycleDaysLeft} día(s)
                      </span>
                    </div>
                    <p className="text-xs text-slate-300 mt-2">{cycleMeta.desc}</p>
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <div className="p-2.5 rounded-xl bg-slate-800/70 border border-slate-700/60">
                      <div className="text-[10px] text-slate-400">Inflación anualizada</div>
                      <div className="font-display font-extrabold text-sm text-amber-300 mt-0.5">
                        {(economy.inflationRate * 100).toFixed(1)}%
                      </div>
                    </div>
                    <div className="p-2.5 rounded-xl bg-slate-800/70 border border-slate-700/60">
                      <div className="text-[10px] text-slate-400">Coste de vida</div>
                      <div className="font-display font-extrabold text-sm text-sky-300 mt-0.5">
                        {Math.round(economy.costOfLivingMult * 100)}%
                      </div>
                    </div>
                  </div>
                </div>

                {/* Dynamic Supply & Demand Commodity Market */}
                <div className="lg:col-span-7 bg-slate-900/70 rounded-2xl p-4 border border-slate-800 flex flex-col gap-2.5">
                  <div className="flex items-center justify-between">
                    <h3 className="font-display font-bold text-sm text-white">
                      Precios de Mercado en Tiempo Real (Oferta / Demanda)
                    </h3>
                    <span className="text-[10px] text-slate-400">Afectan tiendas y exportaciones</span>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {(['food', 'goods', 'tech', 'energy'] as GoodType[]).map((g) => {
                      const meta = GOOD_META[g];
                      const mult = economy.marketPrices[g] ?? 1.0;
                      const livePrice = Math.round(meta.baseValue * mult);
                      const isHigh = mult >= 1.08;
                      const isLow = mult <= 0.92;
                      return (
                        <div
                          key={g}
                          className="p-2.5 rounded-xl bg-slate-800/65 border border-slate-700/50 flex flex-col gap-1"
                        >
                          <div className="text-[10px] font-semibold text-slate-300 truncate">
                            {meta.label.split(' ')[0]}
                          </div>
                          <div className="font-display font-extrabold text-base text-white flex items-center justify-between">
                            <span>€{livePrice}</span>
                            <span
                              className={`text-[10px] font-bold flex items-center gap-0.5 ${
                                isHigh ? 'text-amber-300' : isLow ? 'text-emerald-300' : 'text-slate-400'
                              }`}
                            >
                              {isHigh ? <TrendingUp className="w-3 h-3" /> : isLow ? <TrendingDown className="w-3 h-3" /> : null}
                              {Math.round(mult * 100)}%
                            </span>
                          </div>
                          <div className="h-1 rounded-full bg-slate-700 overflow-hidden">
                            <div
                              className="h-full rounded-full"
                              style={{
                                width: `${Math.min(100, Math.round((mult / 1.65) * 100))}%`,
                                backgroundColor: meta.color,
                              }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Municipal Policies + Tax Slider + Bank Loans */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5">
                {/* 4 Municipal Policy Toggles */}
                <div className="lg:col-span-7 bg-slate-900/70 rounded-2xl p-4 border border-slate-800 flex flex-col gap-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-display font-bold text-sm text-white">
                      Políticas e Incentivos Municipales (-€{policyDailyTotal}/día)
                    </h3>
                    {townControlMode === 'ai' && (
                      <button
                        type="button"
                        onClick={() => setTownControlMode('admin')}
                        className="flex items-center gap-1 px-2 py-1 rounded-lg bg-amber-400/20 hover:bg-amber-400/30 border border-amber-400/40 text-amber-200 text-[10px] font-bold cursor-pointer"
                      >
                        <Crown className="w-3 h-3" />
                        Activar Admin
                      </button>
                    )}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {(Object.keys(MUNICIPAL_POLICY_META) as Array<keyof MunicipalPolicies>).map((pk) => {
                      const pm = MUNICIPAL_POLICY_META[pk];
                      const active = economy.policies[pk];
                      return (
                        <button
                          key={pk}
                          type="button"
                          onClick={() => togglePolicy(pk)}
                          className={`text-left p-2.5 rounded-xl border transition cursor-pointer flex flex-col gap-1 ${
                            active
                              ? 'bg-emerald-500/15 border-emerald-400/55 text-white'
                              : 'bg-slate-800/55 border-slate-700/60 text-slate-300 hover:border-slate-500'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-1">
                            <span className="text-xs font-bold truncate">
                              {pm.icon} {pm.label}
                            </span>
                            <span
                              className={`px-1.5 py-0.5 rounded text-[9px] font-extrabold shrink-0 ${
                                active ? 'bg-emerald-400 text-slate-950' : 'bg-slate-700 text-slate-300'
                              }`}
                            >
                              {active ? 'ACTIVA' : `-€${pm.dailyCost}/d`}
                            </span>
                          </div>
                          <p className="text-[10px] text-slate-400 leading-snug">{pm.desc}</p>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Tax Policy + Municipal Bank Loan */}
                <div className="lg:col-span-5 bg-slate-900/70 rounded-2xl p-4 border border-slate-800 flex flex-col justify-between gap-3">
                  <div className="flex flex-col gap-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-bold text-slate-200">Tasa Fiscal (Baskis y Empresas)</span>
                      <span className="font-extrabold text-sky-300">{Math.round(taxRate * 100)}%</span>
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
                    <div className="flex items-center justify-between text-[10px] text-slate-400">
                      <span>5% (Estímulo)</span>
                      <button
                        type="button"
                        onClick={() => {
                          setShow(false);
                          setShowMapModal(true);
                        }}
                        className="text-sky-300 hover:underline flex items-center gap-1 cursor-pointer"
                      >
                        <Map className="w-3 h-3" />
                        Mapa ({sectors.length}/{MAP_SECTORS.length}): -€{sectorDailyTax}/d
                      </button>
                      <span>25% (Alto)</span>
                    </div>
                  </div>

                  {/* Municipal Bank Loans */}
                  <div className="pt-2.5 border-t border-slate-700/60 flex flex-col gap-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-bold text-white flex items-center gap-1.5">
                        <Landmark className="w-3.5 h-3.5 text-amber-400" />
                        Crédito Bancario Municipal
                      </span>
                      <span className="font-mono font-bold text-amber-300">
                        €{economy.loanBalance.toLocaleString('es-ES')} / €25.000
                      </span>
                    </div>
                    <div className="text-[10px] text-slate-400">
                      Interés diario: {Math.round(economy.loanInterestRate * 100)}% ({dailyLoanInterest > 0 ? `-€${dailyLoanInterest}/día` : '€0/día'})
                    </div>
                    <div className="grid grid-cols-2 gap-1.5">
                      <button
                        type="button"
                        onClick={() => municipalLoan('borrow', 5000)}
                        disabled={economy.loanBalance >= 25000}
                        className="py-1.5 px-2 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 disabled:opacity-40 border border-amber-400/40 text-amber-200 text-[11px] font-bold cursor-pointer"
                      >
                        Pedir +€5.000
                      </button>
                      <button
                        type="button"
                        onClick={() => municipalLoan('repay', 2500)}
                        disabled={economy.loanBalance <= 0}
                        className="py-1.5 px-2 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 disabled:opacity-40 border border-emerald-400/40 text-emerald-200 text-[11px] font-bold cursor-pointer"
                      >
                        Amortizar €2.500
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              {/* Historical Chart */}
              <div className="bg-slate-900/65 rounded-2xl p-3.5 sm:p-4 border border-slate-800">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                  <h3 className="font-display font-bold text-xs sm:text-sm text-white">
                    Balance Diario Histórico (Ingresos vs Gastos Municipales)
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
                  <div className="grid grid-cols-8 gap-2 h-24 items-end min-w-[320px]">
                    {recentHistory.map((h) => {
                      const income = h.dailyShopRevenue + h.dailyIndustryRevenue + h.dailyTaxIncome;
                      const incH = Math.max(8, Math.round((income / maxBar) * 100));
                      const expH = Math.max(8, Math.round((h.dailyUpkeep / maxBar) * 100));
                      return (
                        <div key={h.day} className="flex flex-col items-center gap-1 h-full justify-end">
                          <div className="flex items-end gap-1 h-16 w-full justify-center">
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
            </>
          )}

          {/* ================================================================= */}
          {/* TAB 2: LIVE SUPPLY CHAIN (INDUSTRY -> BRIDGE -> SHOPS)            */}
          {/* ================================================================= */}
          {tab === 'supply' && (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
              {/* Industry Column */}
              <div className="bg-slate-900/65 rounded-2xl p-4 border border-slate-800 flex flex-col gap-2.5">
                <div className="flex items-center justify-between">
                  <h3 className="font-display font-bold text-sm text-white flex items-center gap-1.5">
                    <Factory className="w-4 h-4 text-indigo-400" />
                    1. Industria ({factories.length})
                  </h3>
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
                            {prod
                              ? `${GOOD_META[prod].label.split(' ')[0]}: ${Math.round(f.stock[prod])} ud (${Math.round((economy.marketPrices[prod] ?? 1) * 100)}%)`
                              : 'Almacén Logístico'}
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

              {/* Logistics Column */}
              <div className="bg-slate-900/65 rounded-2xl p-4 border border-slate-800 flex flex-col gap-2.5">
                <h3 className="font-display font-bold text-sm text-white flex items-center gap-1.5">
                  <Truck className="w-4 h-4 text-amber-400" />
                  2. Reparto en Puente ({deliveries.length})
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

              {/* Shops Column */}
              <div className="bg-slate-900/65 rounded-2xl p-4 border border-slate-800 flex flex-col gap-2.5">
                <h3 className="font-display font-bold text-sm text-white flex items-center gap-1.5">
                  <ShoppingBag className="w-4 h-4 text-emerald-400" />
                  3. Tiendas ({shops.length})
                </h3>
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
                            Stock: {stockSum} ud · Margen {Math.round(sh.priceMultiplier * 100)}%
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
          )}

          {/* ================================================================= */}
          {/* TAB 3: PERSONAL BASKI FINANCES (SAVINGS + LOCAL STOCK MARKET)     */}
          {/* ================================================================= */}
          {tab === 'personal' && (
            <div className="flex flex-col gap-4">
              {!mySim ? (
                <div className="p-5 rounded-2xl bg-slate-900/75 border border-slate-800 text-xs text-slate-300">
                  No tienes un Baski activo en este momento. Crea un Baski en el Creador 3D para gestionar ahorros e inversiones.
                </div>
              ) : (
                <>
                  {/* Net Worth Summary */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="p-4 rounded-2xl bg-slate-900/75 border border-emerald-500/30">
                      <div className="text-[11px] text-slate-400 flex items-center gap-1">
                        <Wallet className="w-3.5 h-3.5 text-emerald-400" /> Cartera disponible ({mySim.name.split(' ')[0]})
                      </div>
                      <div className="font-display font-extrabold text-2xl text-emerald-400 mt-1">
                        €{Math.round(mySim.wallet).toLocaleString('es-ES')}
                      </div>
                      <div className="text-[10px] text-slate-400 mt-0.5">
                        Sueldo turno: €{mySim.salaryPerShift} · Gastos vida ~€{Math.round(24 * economy.costOfLivingMult)}/d
                      </div>
                    </div>

                    <div className="p-4 rounded-2xl bg-slate-900/75 border border-sky-500/30">
                      <div className="text-[11px] text-slate-400 flex items-center gap-1">
                        <PiggyBank className="w-3.5 h-3.5 text-sky-400" /> Caja de Ahorros (+4%/día)
                      </div>
                      <div className="font-display font-extrabold text-2xl text-sky-300 mt-1">
                        €{Math.round(mySim.bankSavings ?? 0).toLocaleString('es-ES')}
                      </div>
                      <div className="text-[10px] text-emerald-300 mt-0.5">
                        Interés diario estimado: +€{Math.round((mySim.bankSavings ?? 0) * 0.04)}/día
                      </div>
                    </div>

                    <div className="p-4 rounded-2xl bg-slate-900/75 border border-amber-500/30">
                      <div className="text-[11px] text-slate-400 flex items-center gap-1">
                        <TrendingUp className="w-3.5 h-3.5 text-amber-400" /> Acciones Índice BilboSim
                      </div>
                      <div className="font-display font-extrabold text-2xl text-amber-300 mt-1">
                        {mySim.stockShares ?? 0} acc. (€{Math.round((mySim.stockShares ?? 0) * economy.bilboIndexPrice).toLocaleString('es-ES')})
                      </div>
                      <div className="text-[10px] text-slate-400 mt-0.5">
                        Cotización actual: €{economy.bilboIndexPrice}/acc. + dividendos diarios
                      </div>
                    </div>
                  </div>

                  {/* Personal Housing Tenure Banner */}
                  {(() => {
                    const myHome = mySim.homeBuildingId
                      ? buildings.find((b) => b.id === mySim.homeBuildingId)
                      : null;
                    if (!myHome) return null;
                    const homeSize = getHouseInteriorSize(myHome);
                    const rent = getHouseDailyRent(myHome, economy.costOfLivingMult);
                    const buyPrice = getHousePurchasePrice(myHome, economy.costOfLivingMult);
                    const adultResidents = sims.filter(
                      (s) => s.homeBuildingId === myHome.id && s.age >= 18,
                    );
                    const liquid = adultResidents.reduce(
                      (sum, s) => sum + Math.max(0, s.wallet) + Math.max(0, s.bankSavings ?? 0),
                      0,
                    );
                    return myHome.ownerSimId ? (
                      <div className="p-3.5 rounded-2xl bg-emerald-500/10 border border-emerald-400/35 flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2 text-xs text-emerald-100">
                          <Key className="w-4 h-4 text-emerald-400 shrink-0" />
                          <span>
                            Vivienda en propiedad: <b className="text-white">{myHome.name}</b> ({homeSize.areaSqm} m²) · Propietario: <b>{myHome.ownerName ?? mySim.name}</b> · <b className="text-emerald-300">€0/día alquiler</b> (ampliaciones desbloqueadas).
                          </span>
                        </div>
                      </div>
                    ) : (
                      <div className="p-3.5 rounded-2xl bg-amber-500/10 border border-amber-400/35 flex flex-wrap items-center justify-between gap-3">
                        <div className="flex items-center gap-2 text-xs text-amber-100 min-w-0">
                          <Home className="w-4 h-4 text-amber-400 shrink-0" />
                          <span>
                            Vivienda en alquiler municipal: <b className="text-white">{myHome.name}</b> ({homeSize.areaSqm} m²) · Alquiler: <b className="text-amber-300">€{rent}/día</b>. Cómprala a la Alcaldía para dejar de pagar alquiler y poder ampliarla.
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() => buyHouse(myHome.id)}
                          disabled={mySim.age < 18 || liquid < buyPrice}
                          title={`Fondos disponibles (cartera + ahorros): €${Math.round(liquid).toLocaleString('es-ES')}`}
                          className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-400 hover:bg-amber-300 disabled:opacity-45 text-slate-950 text-xs font-extrabold cursor-pointer shrink-0 transition"
                        >
                          <Key className="w-3.5 h-3.5" />
                          Comprar Casa (€{buyPrice.toLocaleString('es-ES')})
                        </button>
                      </div>
                    );
                  })()}

                  {/* Interactive Bank & Stock Actions */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div className="p-4 rounded-2xl bg-slate-900/70 border border-slate-800 flex flex-col gap-3">
                      <div>
                        <h3 className="font-display font-bold text-sm text-white flex items-center gap-1.5">
                          <PiggyBank className="w-4 h-4 text-sky-400" />
                          Caja de Ahorros Bilbo (Interés compuesto 4%/día)
                        </h3>
                        <p className="text-[11px] text-slate-400 mt-0.5">
                          Guarda tus ahorros en el banco para protegerlos de la inflación y generar ingresos pasivos cada día.
                        </p>
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => baskiFinance(mySim.id, 'deposit_savings', 250)}
                          disabled={mySim.wallet < 250}
                          className="py-2 px-3 rounded-xl bg-sky-500/20 hover:bg-sky-500/30 disabled:opacity-40 border border-sky-400/40 text-sky-200 text-xs font-bold cursor-pointer"
                        >
                          Ingresar €250
                        </button>
                        <button
                          type="button"
                          onClick={() => baskiFinance(mySim.id, 'deposit_savings', 500)}
                          disabled={mySim.wallet < 500}
                          className="py-2 px-3 rounded-xl bg-sky-500 hover:bg-sky-400 disabled:opacity-40 text-slate-950 text-xs font-extrabold cursor-pointer"
                        >
                          Ingresar €500
                        </button>
                        <button
                          type="button"
                          onClick={() => baskiFinance(mySim.id, 'withdraw_savings', 250)}
                          disabled={(mySim.bankSavings ?? 0) < 1}
                          className="py-2 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-40 border border-slate-700 text-slate-200 text-xs font-bold cursor-pointer"
                        >
                          Retirar €250
                        </button>
                        <button
                          type="button"
                          onClick={() => baskiFinance(mySim.id, 'withdraw_savings', Math.floor(mySim.bankSavings ?? 0))}
                          disabled={(mySim.bankSavings ?? 0) < 1}
                          className="py-2 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-40 border border-slate-700 text-slate-200 text-xs font-bold cursor-pointer"
                        >
                          Retirar Todo
                        </button>
                      </div>
                    </div>

                    <div className="p-4 rounded-2xl bg-slate-900/70 border border-slate-800 flex flex-col gap-3">
                      <div>
                        <h3 className="font-display font-bold text-sm text-white flex items-center gap-1.5">
                          <TrendingUp className="w-4 h-4 text-amber-400" />
                          Bolsa Local · Índice BilboSim (€{economy.bilboIndexPrice}/acción)
                        </h3>
                        <p className="text-[11px] text-slate-400 mt-0.5">
                          Compra barato en recesión y vende caro en auge. Tus acciones además reparten dividendos diarios según las ventas del pueblo.
                        </p>
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() => baskiFinance(mySim.id, 'buy_stock', 1)}
                          disabled={mySim.wallet < economy.bilboIndexPrice}
                          className="py-2 px-3 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 disabled:opacity-40 border border-amber-400/40 text-amber-200 text-xs font-bold cursor-pointer"
                        >
                          Comprar 1 (€{economy.bilboIndexPrice})
                        </button>
                        <button
                          type="button"
                          onClick={() => baskiFinance(mySim.id, 'buy_stock', 5)}
                          disabled={mySim.wallet < economy.bilboIndexPrice * 5}
                          className="py-2 px-3 rounded-xl bg-amber-400 hover:bg-amber-300 disabled:opacity-40 text-slate-950 text-xs font-extrabold cursor-pointer"
                        >
                          Comprar 5 (€{economy.bilboIndexPrice * 5})
                        </button>
                        <button
                          type="button"
                          onClick={() => baskiFinance(mySim.id, 'sell_stock', 1)}
                          disabled={(mySim.stockShares ?? 0) < 1}
                          className="py-2 px-3 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 disabled:opacity-40 border border-emerald-400/40 text-emerald-200 text-xs font-bold cursor-pointer"
                        >
                          Vender 1 (+€{economy.bilboIndexPrice})
                        </button>
                        <button
                          type="button"
                          onClick={() => baskiFinance(mySim.id, 'sell_stock', mySim.stockShares ?? 0)}
                          disabled={(mySim.stockShares ?? 0) < 1}
                          className="py-2 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-40 border border-slate-700 text-slate-200 text-xs font-bold cursor-pointer"
                        >
                          Vender Todas ({mySim.stockShares ?? 0})
                        </button>
                      </div>
                    </div>
                  </div>
                </>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
