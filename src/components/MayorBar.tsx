import React, { useState } from 'react';
import {
  AlertTriangle,
  Bot,
  Building2,
  Coins,
  Crown,
  Factory,
  Hammer,
  Home,
  Map,
  RotateCcw,
  ShoppingBag,
  TrendingUp,
  Zap,
} from 'lucide-react';
import {
  BUILDING_CATALOG,
  MAP_SECTORS,
  createDefaultTownEconomy,
  getExtraSectorsDailyTax,
  normalizeUnlockedSectors,
} from '../data/catalog';
import { computePowerSummary, useGameStore } from '../store/useGameStore';

export const MayorBar: React.FC = () => {
  const mode = useGameStore((s) => s.mode);
  const treasury = useGameStore((s) => s.treasury);
  const taxRate = useGameStore((s) => s.taxRate);
  const buildings = useGameStore((s) => s.buildings);
  const sims = useGameStore((s) => s.sims);
  const economy = useGameStore((s) => s.economy) ?? createDefaultTownEconomy();
  const townControlMode = useGameStore((s) => s.townControlMode ?? 'ai');
  const townAdminName = useGameStore((s) => s.townAdminName);
  const unlockedSectors = useGameStore((s) => s.unlockedSectors);
  const selectedBuildingId = useGameStore((s) => s.selectedBuildingId);

  const setMode = useGameStore((s) => s.setMode);
  const setTownControlMode = useGameStore((s) => s.setTownControlMode);
  const setShowMapModal = useGameStore((s) => s.setShowMapModal);
  const setShowEconomyModal = useGameStore((s) => s.setShowEconomyModal);
  const resetActiveServer = useGameStore((s) => s.resetActiveServer);
  const mpConnectedServer = useGameStore((s) => s.mpConnectedServer);

  const [confirmReset, setConfirmReset] = useState(false);
  const [resetting, setResetting] = useState(false);

  if (mode !== 'town') return null;

  const handleConfirmReset = async () => {
    setResetting(true);
    await resetActiveServer();
    setResetting(false);
    setConfirmReset(false);
  };

  const isAi = townControlMode === 'ai';
  const sectors = normalizeUnlockedSectors(unlockedSectors);
  const extraSectors = Math.max(0, sectors.length - 1);
  const sectorDailyTax = getExtraSectorsDailyTax(extraSectors);
  const power = computePowerSummary(buildings, economy.policies.greenEnergyBonus);

  const houseCount = buildings.filter((b) => BUILDING_CATALOG[b.typeId].category === 'residential').length;
  const shopCount = buildings.filter((b) => BUILDING_CATALOG[b.typeId].category === 'shop').length;
  const factoryCount = buildings.filter(
    (b) =>
      BUILDING_CATALOG[b.typeId].category === 'industry' &&
      b.typeId !== 'solar_plant' &&
      b.typeId !== 'wind_turbine_park',
  ).length;

  const handleOpenBuild = () => {
    if (isAi) {
      setTownControlMode('admin');
    }
    setMode('build');
  };

  return (
    <section
      className={`pointer-events-none fixed bottom-0 left-0 right-0 z-20 px-2 sm:px-3 safe-bottom flex justify-center ${
        selectedBuildingId ? 'max-md:hidden' : ''
      }`}
    >
      <div className="pointer-events-auto glass-panel rounded-2xl p-2.5 sm:p-3 w-full max-w-5xl border border-sky-400/35 shadow-2xl shadow-sky-950/50 flex flex-col gap-2">
        {/* Top Row: Alcaldía Mode Identity + AI Mayor vs Admin Toggle */}
        <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-700/60">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-sky-400 to-indigo-600 flex items-center justify-center text-slate-950 shadow-md shrink-0">
              <Building2 className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="font-display font-extrabold text-xs sm:text-sm text-white">
                  Modo Poblado · Alcaldía y Urbanismo
                </span>
                <span
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold border ${
                    isAi
                      ? 'bg-emerald-500/15 border-emerald-400/40 text-emerald-300'
                      : 'bg-amber-500/20 border-amber-400/45 text-amber-200'
                  }`}
                >
                  {isAi ? <Bot className="w-3 h-3" /> : <Crown className="w-3 h-3" />}
                  {isAi ? 'IA Alcaldesa Activa' : `Admin: ${townAdminName ?? 'Manual'}`}
                </span>
              </div>
              <p className="text-[11px] text-slate-400 truncate">
                {isAi
                  ? 'La IA amplía automáticamente viviendas, comercios, fábricas, calles y cuadrículas según la tesorería.'
                  : 'Tienes control total del municipio: construye edificios, ajusta tasas fiscales y amplía el mapa.'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1 bg-slate-900/80 p-1 rounded-xl border border-slate-700/60 shrink-0">
            <button
              type="button"
              onClick={() => setTownControlMode('ai')}
              className={`flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                isAi
                  ? 'bg-emerald-500 text-slate-950 shadow'
                  : 'text-slate-300 hover:text-white hover:bg-slate-800'
              }`}
            >
              <Bot className="w-3.5 h-3.5" />
              IA Alcaldesa
            </button>
            <button
              type="button"
              onClick={() => setTownControlMode('admin')}
              className={`flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                !isAi
                  ? 'bg-amber-400 text-slate-950 shadow'
                  : 'text-slate-300 hover:text-white hover:bg-slate-800'
              }`}
            >
              <Crown className="w-3.5 h-3.5" />
              Admin Manual
            </button>
          </div>
        </div>

        {/* Bottom Row: Municipal KPIs + Direct Mayor Actions */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 flex-1 min-w-0">
            <div className="bg-slate-900/75 rounded-xl px-2.5 py-1.5 border border-slate-800">
              <div className="text-[10px] text-slate-400 flex items-center gap-1">
                <Coins className="w-3 h-3 text-emerald-400" /> Tesorería Municipal
              </div>
              <div className="font-display font-extrabold text-sm text-emerald-400">
                €{Math.round(treasury).toLocaleString('es-ES')}
              </div>
              <div className="text-[10px] text-slate-500">Tasa {Math.round(taxRate * 100)}% · {sims.length} Baskis</div>
            </div>

            <div className="bg-slate-900/75 rounded-xl px-2.5 py-1.5 border border-slate-800">
              <div className="text-[10px] text-slate-400 flex items-center gap-1">
                <Map className="w-3 h-3 text-sky-400" /> Cuadrículas Mapa
              </div>
              <div className="font-display font-extrabold text-sm text-sky-300">
                {sectors.length} / {MAP_SECTORS.length}
              </div>
              <div className="text-[10px] text-amber-300/90">
                Imp. suelo: {sectorDailyTax > 0 ? `-€${sectorDailyTax}/día` : '€0/día'}
              </div>
            </div>

            <div className="bg-slate-900/75 rounded-xl px-2.5 py-1.5 border border-slate-800">
              <div className="text-[10px] text-slate-400 flex items-center gap-1">
                <Home className="w-3 h-3 text-amber-300" /> Tejido Urbano
              </div>
              <div className="font-display font-bold text-xs text-white mt-0.5 flex items-center gap-2">
                <span title="Viviendas">{houseCount} Casas</span>
                <span className="text-slate-600">·</span>
                <span title="Comercios" className="text-amber-300 flex items-center gap-0.5">
                  <ShoppingBag className="w-3 h-3" /> {shopCount}
                </span>
                <span className="text-slate-600">·</span>
                <span title="Fábricas" className="text-indigo-300 flex items-center gap-0.5">
                  <Factory className="w-3 h-3" /> {factoryCount}
                </span>
              </div>
              <div className="text-[10px] text-slate-500">{buildings.length} parcelas totales</div>
            </div>

            <div className="bg-slate-900/75 rounded-xl px-2.5 py-1.5 border border-slate-800">
              <div className="text-[10px] text-slate-400 flex items-center gap-1">
                <Zap className="w-3 h-3 text-emerald-400" /> Red Eléctrica
              </div>
              <div
                className={`font-display font-extrabold text-sm ${
                  power.net >= 0 ? 'text-emerald-300' : 'text-rose-400'
                }`}
              >
                {power.net >= 0 ? `+${power.net}` : power.net} kW
              </div>
              <div className="text-[10px] text-slate-500">
                {power.generated}/{power.consumed} kW
              </div>
            </div>
          </div>

          <div className="flex flex-wrap sm:flex-nowrap items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={handleOpenBuild}
              className="flex-1 sm:flex-none flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-extrabold transition cursor-pointer whitespace-nowrap"
            >
              <Hammer className="w-3.5 h-3.5" />
              Construir
            </button>
            <button
              type="button"
              onClick={() => setShowMapModal(true)}
              className="flex-1 sm:flex-none flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-sky-500/20 hover:bg-sky-500/30 border border-sky-400/45 text-sky-200 text-xs font-bold transition cursor-pointer whitespace-nowrap"
            >
              <Map className="w-3.5 h-3.5" />
              Ampliar Mapa ({sectors.length}/{MAP_SECTORS.length})
            </button>
            <button
              type="button"
              onClick={() => setShowEconomyModal(true)}
              className="flex-1 sm:flex-none flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-100 text-xs font-bold transition cursor-pointer whitespace-nowrap"
            >
              <TrendingUp className="w-3.5 h-3.5 text-emerald-400" />
              Economía
            </button>
            {!isAi &&
              (confirmReset ? (
                <div className="flex items-center gap-1 px-2 py-1 rounded-xl bg-rose-500/20 border border-rose-400/60 shrink-0">
                  <AlertTriangle className="w-3.5 h-3.5 text-rose-300 shrink-0" />
                  <button
                    type="button"
                    disabled={resetting}
                    onClick={() => void handleConfirmReset()}
                    className="px-2 py-1 rounded-lg bg-rose-500 hover:bg-rose-400 disabled:opacity-50 text-white text-[11px] font-extrabold cursor-pointer whitespace-nowrap"
                  >
                    {resetting ? 'Reseteando...' : 'Confirmar Reset'}
                  </button>
                  <button
                    type="button"
                    disabled={resetting}
                    onClick={() => setConfirmReset(false)}
                    className="px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-[11px] font-bold cursor-pointer"
                  >
                    No
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmReset(true)}
                  title={
                    mpConnectedServer
                      ? `Reiniciar el servidor "${mpConnectedServer.name}" al Día 1 con las parcelas nuevas`
                      : 'Reiniciar el poblado al Día 1 con las casas grandes nuevas'
                  }
                  className="flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-400/40 text-rose-200 text-xs font-bold transition cursor-pointer whitespace-nowrap"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Resetear
                </button>
              ))}
          </div>
        </div>
      </div>
    </section>
  );
};
