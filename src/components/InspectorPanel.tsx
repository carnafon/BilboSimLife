import React from 'react';
import {
  ArrowUpCircle,
  Bot,
  Briefcase,
  Bus,
  Crown,
  DoorOpen,
  GraduationCap,
  Home,
  Key,
  Lock,
  Minus,
  Package,
  Plus,
  Power,
  ShoppingBag,
  Sofa,
  Trash2,
  Truck,
  UserPlus,
  Users,
  X,
  Zap,
} from 'lucide-react';
import {
  BUILDING_CATALOG,
  FURNITURE_CATALOG,
  GOOD_META,
  createDefaultTownEconomy,
  getBusinessPurchasePrice,
  getHouseDailyRent,
  getHouseInteriorSize,
  getHouseNextExpansion,
  getHousePurchasePrice,
} from '../data/catalog';
import { useGameStore } from '../store/useGameStore';
import { GoodType } from '../types/game';

export const InspectorPanel: React.FC = () => {
  const selectedBuildingId = useGameStore((s) => s.selectedBuildingId);
  const authUser = useGameStore((s) => s.authUser);
  const mpProfile = useGameStore((s) => s.mpProfile);
  const buildings = useGameStore((s) => s.buildings);
  const sims = useGameStore((s) => s.sims);
  const deliveries = useGameStore((s) => s.deliveries);
  const schoolBus = useGameStore((s) => s.schoolBus);
  const treasury = useGameStore((s) => s.treasury);
  const economy = useGameStore((s) => s.economy) ?? createDefaultTownEconomy();
  const mode = useGameStore((s) => s.mode);
  const townControlMode = useGameStore((s) => s.townControlMode ?? 'ai');
  const setTownControlMode = useGameStore((s) => s.setTownControlMode);

  const selectBuilding = useGameStore((s) => s.selectBuilding);
  const requestCameraFocus = useGameStore((s) => s.requestCameraFocus);
  const enterInterior = useGameStore((s) => s.enterInterior);
  const upgradeBuilding = useGameStore((s) => s.upgradeBuilding);
  const expandHouse = useGameStore((s) => s.expandHouse);
  const buyHouse = useGameStore((s) => s.buyHouse);
  const demolishBuilding = useGameStore((s) => s.demolishBuilding);
  const setShopPriceMultiplier = useGameStore((s) => s.setShopPriceMultiplier);
  const adjustNpcWorkers = useGameStore((s) => s.adjustNpcWorkers);
  const toggleBuildingOpen = useGameStore((s) => s.toggleBuildingOpen);
  const openBaskiCreator = useGameStore((s) => s.openBaskiCreator);
  const commandSimAtBuilding = useGameStore((s) => s.commandSimAtBuilding);
  const assignSimHome = useGameStore((s) => s.assignSimHome);
  const assignSimJob = useGameStore((s) => s.assignSimJob);
  const buyBusiness = useGameStore((s) => s.buyBusiness);
  const hireBusinessBaski = useGameStore((s) => s.hireBusinessBaski);
  const useMetro = useGameStore((s) => s.useMetro);
  const visitHospital = useGameStore((s) => s.visitHospital);

  if (!selectedBuildingId || mode === 'interior') return null;

  const building = buildings.find((b) => b.id === selectedBuildingId);
  if (!building) return null;

  const def = BUILDING_CATALOG[building.typeId];
  const myPlayerId = authUser?.id ?? mpProfile.playerId;
  const activeSim = sims.find((s) => s.ownerPlayerId === myPlayerId) ?? null;
  const isOwnHome = Boolean(activeSim && activeSim.homeBuildingId === building.id);
  const residents = sims.filter((s) => s.homeBuildingId === building.id);
  const workers = sims.filter((s) => s.workBuildingId === building.id);
  const activeDeliveries = deliveries.filter(
    (d) => d.fromBuildingId === building.id || d.toBuildingId === building.id,
  );
  const upgradeCost = Math.round(def.cost * (0.65 * building.level));
  const maxStaff = def.workerSlots > 0 ? def.workerSlots + (building.level - 1) : 0;
  const totalStaff = workers.length + building.hiredNpcWorkers;
  const worksHere = Boolean(activeSim && activeSim.workBuildingId === building.id);
  const baskiSlotsFull = maxStaff > 0 && workers.length >= maxStaff && !worksHere;
  const npcSlotsFull = maxStaff > 0 && totalStaff >= maxStaff;
  const houseSize = getHouseInteriorSize(building);
  const nextExpansion = getHouseNextExpansion(building);
  const maxResidents = def.residentCapacity + (building.level - 1) + houseSize.extraResidents;
  const payerPool: typeof sims = [];
  if (activeSim) payerPool.push(activeSim);
  for (const r of residents) {
    if (!payerPool.some((p) => p.id === r.id)) payerPool.push(r);
  }
  const householdBudget =
    payerPool.length > 0 ? payerPool.reduce((sum, s) => sum + Math.max(0, s.wallet), 0) : treasury;
  const buyerLiquidFunds =
    payerPool.length > 0
      ? payerPool.reduce((sum, s) => sum + Math.max(0, s.wallet) + Math.max(0, s.bankSavings ?? 0), 0)
      : 0;
  const payerName = payerPool.length > 0 ? payerPool[0].name.split(' ')[0] : 'Tesorería';
  const houseDailyRent =
    def.category === 'residential' ? getHouseDailyRent(building, economy.costOfLivingMult) : 0;
  const houseBuyPrice =
    def.category === 'residential' ? getHousePurchasePrice(building, economy.costOfLivingMult) : 0;
  const businessBuyPrice =
    def.category === 'shop' || def.category === 'industry'
      ? getBusinessPurchasePrice(building, economy.costOfLivingMult)
      : 0;
  const isBusinessOwner = Boolean(activeSim && building.ownerSimId === activeSim.id);
  const isRentedMunicipal = def.category === 'residential' && !building.ownerSimId;
  const isTownMode = mode === 'town' || mode === 'build';

  const comfortScore = building.furniture.reduce(
    (sum, f) => sum + FURNITURE_CATALOG[f.type].comfortBonus,
    0,
  );

  return (
    <aside className="pointer-events-auto fixed inset-x-2 bottom-2 md:inset-x-auto md:top-20 md:right-3 md:bottom-auto z-30 md:z-20 md:w-80 max-h-[62dvh] md:max-h-[calc(100dvh-16.5rem)] overflow-y-auto glass-panel rounded-2xl p-3.5 safe-bottom md:pb-3.5 flex flex-col gap-3 shadow-2xl">
      {/* Mobile Bottom-Sheet Visual Drag Handle */}
      <div className="md:hidden w-10 h-1 rounded-full bg-slate-600/70 mx-auto -mt-1 mb-0.5 shrink-0" />

      {/* Header */}
      <div className="flex items-start justify-between gap-2 border-b border-slate-700/60 pb-2.5">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5">
            <span
              className="w-2.5 h-2.5 rounded-full shrink-0"
              style={{ backgroundColor: def.accentColor }}
            />
            <h2 className="font-display font-bold text-sm text-white truncate">{building.name}</h2>
          </div>
          <div className="flex items-center gap-2 mt-1 text-[11px] text-slate-400">
            <span>Nivel {building.level}/3</span>
            <span>•</span>
            <span className="flex items-center gap-0.5">
              <Zap className="w-3 h-3 text-amber-300" />
              {def.powerDelta > 0 ? `+${def.powerDelta}` : def.powerDelta} kW
            </span>
            <span>•</span>
            <span>Mto. €{def.upkeepPerDay}/d</span>
          </div>
        </div>
        <button
          onClick={() => selectBuilding(null)}
          className="p-1.5 rounded-xl bg-slate-800/80 md:bg-transparent hover:bg-slate-800 text-slate-300 hover:text-white cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Quick Sim Interaction with this Building */}
      {activeSim && def.typeId !== 'road_tile' && (
        <div className="bg-emerald-500/10 border border-emerald-500/25 rounded-xl p-2.5 flex flex-col gap-1.5">
          <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-300">
            Acción directa · {activeSim.name.split(' ')[0]}
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            {def.category === 'residential' && (
              <>
                <button
                  onClick={() => commandSimAtBuilding(activeSim.id, building.id, 'relax')}
                  className="col-span-2 flex items-center justify-center gap-1 px-2 py-1.5 rounded-lg bg-emerald-500/25 hover:bg-emerald-500/35 border border-emerald-400/40 text-[11px] font-bold text-emerald-200 cursor-pointer"
                >
                  <DoorOpen className="w-3.5 h-3.5" />
                  Entrar en {building.name.split(' ')[0]} (ver interior)
                </button>
                <button
                  onClick={() => commandSimAtBuilding(activeSim.id, building.id, 'sleep')}
                  className="px-2 py-1.5 rounded-lg bg-slate-900/80 hover:bg-slate-800 text-[11px] font-semibold text-white cursor-pointer"
                >
                  Dormir aquí
                </button>
                <button
                  onClick={() => commandSimAtBuilding(activeSim.id, building.id, 'eat')}
                  className="px-2 py-1.5 rounded-lg bg-slate-900/80 hover:bg-slate-800 text-[11px] font-semibold text-white cursor-pointer"
                >
                  Cocinar / Comer
                </button>
                <button
                  onClick={() => commandSimAtBuilding(activeSim.id, building.id, 'shower')}
                  className="px-2 py-1.5 rounded-lg bg-slate-900/80 hover:bg-slate-800 text-[11px] font-semibold text-white cursor-pointer"
                >
                  Ducharse
                </button>
                {activeSim.homeBuildingId !== building.id && (
                  <button
                    onClick={() => assignSimHome(activeSim.id, building.id)}
                    className="px-2 py-1.5 rounded-lg bg-sky-500/25 hover:bg-sky-500/35 text-[11px] font-semibold text-sky-200 cursor-pointer"
                  >
                    Mudarse aquí
                  </button>
                )}
              </>
            )}

            {def.category === 'shop' && (
              <>
                <button
                  onClick={() => commandSimAtBuilding(activeSim.id, building.id, 'shop')}
                  className="flex items-center justify-center gap-1 px-2 py-1.5 rounded-lg bg-amber-500/25 hover:bg-amber-500/35 text-[11px] font-semibold text-amber-200 cursor-pointer"
                >
                  <ShoppingBag className="w-3 h-3" />
                  Ir a Comprar
                </button>
                <button
                  onClick={() => assignSimJob(activeSim.id, building.id)}
                  disabled={worksHere || baskiSlotsFull || activeSim.age < 18}
                  title={
                    worksHere
                      ? 'Tu Baski ya trabaja aquí'
                      : baskiSlotsFull
                        ? `Plantilla llena (${workers.length}/${maxStaff} Baskis). Mejora el local para ampliar puestos.`
                        : npcSlotsFull
                          ? 'Sustituirá a 1 operario externo para entrar en plantilla'
                          : 'Asignar empleo aquí'
                  }
                  className="flex items-center justify-center gap-1 px-2 py-1.5 rounded-lg bg-sky-500/25 hover:bg-sky-500/35 disabled:opacity-45 disabled:cursor-not-allowed text-[11px] font-semibold text-sky-200 cursor-pointer"
                >
                  <Briefcase className="w-3 h-3" />
                  {worksHere ? 'Tu empleo' : baskiSlotsFull ? 'Plantilla llena' : 'Asignar Empleo'}
                </button>
                {def.hasInterior && (
                  <button
                    onClick={() => enterInterior(building.id)}
                    className="col-span-2 flex items-center justify-center gap-1 px-2 py-1.5 rounded-lg bg-amber-500/25 hover:bg-amber-500/35 border border-amber-400/35 text-[11px] font-bold text-amber-200 cursor-pointer"
                  >
                    <Sofa className="w-3 h-3" />
                    Ver Interior 3D (Baskis dentro)
                  </button>
                )}
              </>
            )}

            {def.category === 'industry' && (
              <>
                <button
                  onClick={() => commandSimAtBuilding(activeSim.id, building.id, 'work')}
                  className="flex items-center justify-center gap-1 px-2 py-1.5 rounded-lg bg-sky-500/25 hover:bg-sky-500/35 text-[11px] font-semibold text-sky-200 cursor-pointer"
                >
                  <Briefcase className="w-3 h-3" />
                  Hacer Turno
                </button>
                <button
                  onClick={() => assignSimJob(activeSim.id, building.id)}
                  disabled={worksHere || baskiSlotsFull || activeSim.age < 18}
                  title={
                    worksHere
                      ? 'Tu Baski ya trabaja aquí'
                      : baskiSlotsFull
                        ? `Plantilla llena (${workers.length}/${maxStaff} Baskis). Mejora la nave para ampliar puestos.`
                        : npcSlotsFull
                          ? 'Sustituirá a 1 operario externo para entrar en plantilla'
                          : 'Asignar empleo industrial aquí'
                  }
                  className="flex items-center justify-center gap-1 px-2 py-1.5 rounded-lg bg-indigo-500/25 hover:bg-indigo-500/35 disabled:opacity-45 disabled:cursor-not-allowed text-[11px] font-semibold text-indigo-200 cursor-pointer"
                >
                  {worksHere ? 'Tu empleo' : baskiSlotsFull ? 'Plantilla llena' : 'Contratar Baski'}
                </button>
                {def.hasInterior && (
                  <button
                    onClick={() => enterInterior(building.id)}
                    className="col-span-2 flex items-center justify-center gap-1 px-2 py-1.5 rounded-lg bg-amber-500/25 hover:bg-amber-500/35 border border-amber-400/35 text-[11px] font-bold text-amber-200 cursor-pointer"
                  >
                    <Sofa className="w-3 h-3" />
                    Ver Interior Nave 3D (Baskis dentro)
                  </button>
                )}
              </>
            )}

            {def.category === 'civic' && def.typeId === 'school' && (
              <>
                <button
                  onClick={() => enterInterior(building.id)}
                  className="col-span-2 flex items-center justify-center gap-1 px-2 py-1.5 rounded-lg bg-amber-500/25 hover:bg-amber-500/35 border border-amber-400/40 text-[11px] font-bold text-amber-200 cursor-pointer"
                >
                  <GraduationCap className="w-3.5 h-3.5" />
                  Ver Aulas 3D en vivo (9:00–16:00)
                </button>
                <button
                  onClick={() => commandSimAtBuilding(activeSim.id, building.id, 'work')}
                  className="flex items-center justify-center gap-1 px-2 py-1.5 rounded-lg bg-sky-500/25 hover:bg-sky-500/35 text-[11px] font-semibold text-sky-200 cursor-pointer"
                >
                  <Briefcase className="w-3 h-3" />
                  Dar Clase
                </button>
                <button
                  onClick={() => assignSimJob(activeSim.id, building.id)}
                  disabled={worksHere || baskiSlotsFull || activeSim.age < 18}
                  title={
                    worksHere
                      ? 'Tu Baski ya da clase aquí'
                      : baskiSlotsFull
                        ? `Plantilla docente completa (${workers.length}/${maxStaff}).`
                        : 'Asignar puesto de docente'
                  }
                  className="flex items-center justify-center gap-1 px-2 py-1.5 rounded-lg bg-indigo-500/25 hover:bg-indigo-500/35 disabled:opacity-45 disabled:cursor-not-allowed text-[11px] font-semibold text-indigo-200 cursor-pointer"
                >
                  {worksHere ? 'Ya enseñas' : baskiSlotsFull ? 'Plazas llenas' : 'Ser Profesor/a'}
                </button>
              </>
            )}

            {def.category === 'civic' && def.typeId === 'metro_station' && (
              <button
                onClick={() => useMetro(activeSim.id, building.id)}
                className="col-span-2 px-2 py-1.5 rounded-lg bg-rose-500/25 hover:bg-rose-500/35 border border-rose-400/45 text-[11px] font-bold text-rose-100 cursor-pointer"
              >
                🚇 Viajar en Metro Bilbao aquí (€2)
              </button>
            )}

            {def.category === 'civic' && def.typeId === 'hospital' && (
              <button
                onClick={() => visitHospital(activeSim.id, building.id)}
                className="col-span-2 px-2 py-1.5 rounded-lg bg-rose-500/25 hover:bg-rose-500/35 border border-rose-400/45 text-[11px] font-bold text-rose-100 cursor-pointer"
              >
                🏥 Curar / Chequeo Médico (€45)
              </button>
            )}

            {def.category === 'civic' && def.typeId !== 'school' && def.typeId !== 'metro_station' && def.typeId !== 'hospital' && (
              <button
                onClick={() => commandSimAtBuilding(activeSim.id, building.id, 'socialize')}
                className="col-span-2 px-2 py-1.5 rounded-lg bg-emerald-500/25 hover:bg-emerald-500/35 text-[11px] font-semibold text-emerald-200 cursor-pointer"
              >
                Visitar {building.name}
              </button>
            )}
          </div>
        </div>
      )}

      {/* RESIDENTIAL MANAGEMENT, EXPANSION & INTERIOR 3D */}
      {def.category === 'residential' && (
        <div className="bg-slate-900/65 rounded-xl p-2.5 border border-slate-800 flex flex-col gap-2">
          <div className="flex items-center justify-between text-xs">
            <span className="text-slate-300 font-semibold flex items-center gap-1.5">
              <Home className="w-3.5 h-3.5 text-amber-400" />
              Residentes ({residents.length}/{maxResidents})
            </span>
            <span className="text-emerald-300 font-semibold">
              {houseSize.areaSqm} m² · +{comfortScore}
            </span>
          </div>

          <div className="flex flex-wrap gap-1">
            {residents.length === 0 ? (
              <span className="text-[11px] text-slate-500">Vivienda libre</span>
            ) : (
              residents.map((r) => (
                <span
                  key={r.id}
                  className="px-2 py-0.5 rounded-md bg-slate-800 text-[11px] text-slate-200"
                >
                  {r.name}
                </span>
              ))
            )}
          </div>

          {/* Tenure & Municipal Rent / Ownership Banner */}
          {isRentedMunicipal ? (
            <div className="rounded-lg bg-amber-500/10 border border-amber-400/30 p-2 flex flex-col gap-1.5">
              <div className="flex items-center justify-between text-[11px]">
                <span className="font-bold text-amber-200">🏛️ Alquiler Alcaldía</span>
                <span className="font-mono font-bold text-amber-300">€{houseDailyRent}/día</span>
              </div>
              <div className="text-[10px] text-slate-300 leading-snug">
                Alquiler según tamaño ({houseSize.areaSqm} m²). Cómprala para dejar de pagar alquiler y desbloquear ampliaciones.
              </div>
              {activeSim && (isOwnHome || residents.length === 0) && (
                <button
                  type="button"
                  onClick={() => buyHouse(building.id)}
                  disabled={activeSim.age < 18 || buyerLiquidFunds < houseBuyPrice}
                  title={`Usa cartera + ahorros (€${Math.round(buyerLiquidFunds).toLocaleString('es-ES')} disponibles)`}
                  className="w-full flex items-center justify-center gap-1.5 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 disabled:opacity-45 text-slate-950 text-[11px] font-extrabold transition cursor-pointer"
                >
                  <Key className="w-3.5 h-3.5" />
                  Comprar Casa (€{houseBuyPrice.toLocaleString('es-ES')})
                </button>
              )}
            </div>
          ) : (
            <div className="rounded-lg bg-emerald-500/10 border border-emerald-400/30 px-2.5 py-1.5 flex items-center justify-between text-[11px]">
              <span className="font-bold text-emerald-200 flex items-center gap-1 truncate">
                <Key className="w-3 h-3 text-emerald-400 shrink-0" />
                <span className="truncate">Propiedad de {building.ownerName ?? 'Residente'}</span>
              </span>
              <span className="font-bold text-emerald-300 shrink-0">€0 alq.</span>
            </div>
          )}

          <div className="grid grid-cols-2 gap-1.5 pt-1">
            {(isOwnHome || (isTownMode && residents.length === 0)) && (
              <button
                onClick={() => enterInterior(building.id)}
                className="flex items-center justify-center gap-1 py-1.5 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold transition cursor-pointer"
              >
                <Sofa className="w-3.5 h-3.5" />
                {isOwnHome ? 'Amueblar Casa' : 'Interior 3D'}
              </button>
            )}
            {isTownMode && (
              <button
                onClick={() => openBaskiCreator({ mode: 'spawn', homeBuildingId: building.id })}
                disabled={residents.length >= maxResidents}
                className="flex items-center justify-center gap-1 py-1.5 rounded-lg bg-sky-500/20 hover:bg-sky-500/30 disabled:opacity-40 border border-sky-400/30 text-sky-200 text-xs font-semibold transition cursor-pointer"
              >
                <UserPlus className="w-3.5 h-3.5" />
                Vecino IA
              </button>
            )}
            {nextExpansion && (isOwnHome || (isTownMode && residents.length === 0)) && (
              isRentedMunicipal && residents.length > 0 ? (
                <button
                  type="button"
                  disabled
                  title={`Esta casa pertenece a la Alcaldía. Cómprala por €${houseBuyPrice.toLocaleString('es-ES')} para poder ampliarla.`}
                  className="col-span-2 flex items-center justify-center gap-1.5 py-2 rounded-lg bg-slate-800/85 border border-slate-700 text-slate-400 text-[11px] font-bold cursor-not-allowed"
                >
                  <Lock className="w-3.5 h-3.5 text-amber-400" />
                  Compra la casa para ampliar a {nextExpansion.newAreaSqm} m²
                </button>
              ) : (
                <button
                  onClick={() => expandHouse(building.id)}
                  disabled={householdBudget < nextExpansion.cost}
                  title={`Paga desde la cartera personal de ${payerName} (€${Math.round(householdBudget).toLocaleString('es-ES')})`}
                  className="col-span-2 flex items-center justify-center gap-1.5 py-2 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 disabled:opacity-45 border border-emerald-400/40 text-emerald-200 text-xs font-bold transition cursor-pointer"
                >
                  <ArrowUpCircle className="w-3.5 h-3.5 text-emerald-400" />
                  Ampliar a {nextExpansion.newAreaSqm} m² ({payerName}: €{nextExpansion.cost.toLocaleString('es-ES')})
                </button>
              )
            )}
          </div>
        </div>
      )}

      {/* PLAYER BUSINESS OWNERSHIP & HIRING (SHOPS & FACTORIES) */}
      {(def.category === 'shop' || def.category === 'industry') && (
        <div className="bg-indigo-500/10 rounded-xl p-2.5 border border-indigo-400/35 flex flex-col gap-2">
          <div className="flex items-center justify-between text-xs">
            <span className="font-bold text-indigo-200 flex items-center gap-1">
              <Briefcase className="w-3.5 h-3.5 text-amber-400" />
              {building.ownerSimId ? `Negocio de ${building.ownerName}` : 'Propiedad Municipal'}
            </span>
            {isBusinessOwner && (
              <span className="px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 text-[10px] font-bold">
                Tu empresa
              </span>
            )}
          </div>
          {!building.ownerSimId && activeSim && (
            <button
              type="button"
              onClick={() => buyBusiness(building.id)}
              disabled={activeSim.age < 18 || activeSim.wallet + (activeSim.bankSavings ?? 0) < businessBuyPrice}
              className="w-full py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 disabled:opacity-45 text-slate-950 text-[11px] font-extrabold cursor-pointer transition"
            >
              💼 Comprar Negocio (€{businessBuyPrice.toLocaleString('es-ES')})
            </button>
          )}
          {(isBusinessOwner || townControlMode === 'admin') && maxStaff > 0 && (
            <div className="flex flex-col gap-1 pt-1 border-t border-indigo-400/20">
              <div className="text-[10px] text-slate-300 font-semibold">
                Contratar / Despedir Baskis ({workers.length}/{maxStaff} plazas):
              </div>
              <div className="flex flex-wrap gap-1 max-h-20 overflow-y-auto">
                {sims
                  .filter((s) => s.age >= 18)
                  .slice(0, 8)
                  .map((cand) => {
                    const employedHere = cand.workBuildingId === building.id;
                    return (
                      <button
                        key={cand.id}
                        type="button"
                        disabled={!employedHere && workers.length >= maxStaff}
                        onClick={() => hireBusinessBaski(building.id, cand.id, employedHere)}
                        className={`px-2 py-0.5 rounded-md text-[10px] font-bold border cursor-pointer disabled:opacity-40 ${
                          employedHere
                            ? 'bg-emerald-500/25 border-emerald-400/50 text-emerald-200 hover:bg-rose-500/25 hover:border-rose-400 hover:text-rose-200'
                            : 'bg-slate-800 border-slate-700 text-slate-200 hover:border-sky-400'
                        }`}
                      >
                        {employedHere ? `✓ ${cand.name.split(' ')[0]} (×)` : `+ ${cand.name.split(' ')[0]}`}
                      </button>
                    );
                  })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* SHOP PRICING & INVENTORY */}
      {def.category === 'shop' && (
        <div className="bg-slate-900/65 rounded-xl p-2.5 border border-slate-800 flex flex-col gap-2.5">
          <div className="flex items-center justify-between text-xs">
            <span className="text-slate-300 font-semibold">Caja hoy</span>
            <span className="font-bold text-emerald-400">
              €{Math.round(building.revenueToday)} ({building.salesToday} ventas)
            </span>
          </div>

          <div>
            <div className="flex items-center justify-between text-[11px] mb-1">
              <span className="text-slate-400">Margen de precios</span>
              <span className="font-bold text-amber-300">
                {Math.round(building.priceMultiplier * 100)}% (€
                {Math.round((def.basePrice ?? 25) * building.priceMultiplier)}/ud)
              </span>
            </div>
            <input
              type="range"
              min={0.7}
              max={1.5}
              step={0.05}
              value={building.priceMultiplier}
              onChange={(e) => setShopPriceMultiplier(building.id, parseFloat(e.target.value))}
              className="w-full accent-amber-400 cursor-pointer"
            />
            <div className="flex justify-between text-[10px] text-slate-500">
              <span>Oferta (+clientes)</span>
              <span>Premium (+margen)</span>
            </div>
          </div>

          {def.sells && (
            <div className="flex flex-col gap-1.5">
              <div className="text-[10px] uppercase tracking-wider text-slate-400 flex items-center gap-1">
                <Package className="w-3 h-3" />
                Inventario en tienda
              </div>
              {def.sells.map((g: GoodType) => {
                const amt = Math.round(building.stock[g] ?? 0);
                const max = def.maxStock * building.level;
                const pct = Math.min(100, Math.round((amt / max) * 100));
                return (
                  <div key={g}>
                    <div className="flex justify-between text-[11px] mb-0.5">
                      <span className="text-slate-200">{GOOD_META[g].label}</span>
                      <span className="font-mono text-slate-400">
                        {amt}/{max}
                      </span>
                    </div>
                    <div className="h-1.5 rounded-full bg-slate-800 overflow-hidden">
                      <div
                        className="h-full rounded-full"
                        style={{ width: `${pct}%`, backgroundColor: GOOD_META[g].color }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* INDUSTRIAL PRODUCTION & LOGISTICS */}
      {def.category === 'industry' && (
        <div className="bg-slate-900/65 rounded-xl p-2.5 border border-slate-800 flex flex-col gap-2">
          {def.produces && def.produces !== 'energy' && (
            <>
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-300 font-semibold">Producción</span>
                <span className="text-sky-300 font-bold">
                  {GOOD_META[def.produces].label.split(' ')[0]} · {(def.productionRatePerHour ?? 0) * building.level}/h
                </span>
              </div>
              <div>
                <div className="flex justify-between text-[11px] mb-0.5">
                  <span className="text-slate-400">Almacén de salida</span>
                  <span className="font-mono text-slate-200">
                    {Math.round(building.stock[def.produces])}/{def.maxStock * building.level}
                  </span>
                </div>
                <div className="h-1.5 rounded-full bg-slate-800 overflow-hidden">
                  <div
                    className="h-full rounded-full"
                    style={{
                      width: `${Math.min(100, (building.stock[def.produces] / (def.maxStock * building.level)) * 100)}%`,
                      backgroundColor: GOOD_META[def.produces].color,
                    }}
                  />
                </div>
              </div>
            </>
          )}

          <div className="flex items-center justify-between text-xs">
            <span className="text-slate-400">Exportaciones hoy</span>
            <span className="font-bold text-emerald-400">€{Math.round(building.revenueToday)}</span>
          </div>

          {activeDeliveries.length > 0 && (
            <div className="flex items-center gap-1.5 text-[11px] text-amber-300 bg-amber-500/10 px-2 py-1 rounded-lg">
              <Truck className="w-3.5 h-3.5" />
              {activeDeliveries.length} camión(es) en reparto por el puente
            </div>
          )}
        </div>
      )}

      {/* SCHOOL STUDENTS & LIVE SCHOOL BUS STATUS */}
      {def.typeId === 'school' && (() => {
        const enrolled = sims.filter((s) => s.age >= 4 && s.age < 18);
        const inClass = enrolled.filter((s) => s.currentBuildingId === building.id && s.activity === 'at_school');
        const busLabel =
          !schoolBus || schoolBus.phase === 'parked'
            ? 'Aparcado frente a la escuela'
            : schoolBus.phase === 'pickup_wait'
              ? `Recogiendo en ${schoolBus.currentStopName ?? 'casa'}`
              : schoolBus.phase === 'pickup_drive'
                ? `Hacia ${schoolBus.currentStopName ?? 'casa'} (recogida)`
                : schoolBus.phase === 'to_school'
                  ? 'Llevando alumnos al colegio'
                  : schoolBus.phase === 'dropoff_wait'
                    ? `Bajando alumnos en ${schoolBus.currentStopName ?? 'casa'}`
                    : schoolBus.phase === 'dropoff_drive'
                      ? `Llevando alumnos a ${schoolBus.currentStopName ?? 'casa'}`
                      : 'Regresando al colegio';
        return (
          <div className="bg-amber-500/10 rounded-xl p-2.5 border border-amber-400/30 flex flex-col gap-2">
            <div className="flex items-center justify-between text-xs">
              <span className="text-amber-200 font-bold flex items-center gap-1.5">
                <GraduationCap className="w-3.5 h-3.5 text-amber-400" />
                Alumnos ({inClass.length}/{enrolled.length} en aula)
              </span>
              <span className="text-[10px] font-mono text-amber-300">09:00–16:00</span>
            </div>
            <div className="flex flex-wrap gap-1">
              {enrolled.length === 0 ? (
                <span className="text-[11px] text-slate-400">Sin niños en edad escolar (4–17 años)</span>
              ) : (
                enrolled.map((kid) => (
                  <span
                    key={kid.id}
                    className={`px-2 py-0.5 rounded-md text-[10px] font-semibold ${
                      kid.activity === 'at_school'
                        ? 'bg-emerald-500/20 text-emerald-200 border border-emerald-400/30'
                        : kid.ridingSchoolBus
                          ? 'bg-amber-400/25 text-amber-200 border border-amber-400/40'
                          : 'bg-slate-800 text-slate-300'
                    }`}
                  >
                    {kid.name.split(' ')[0]} ({kid.age}a)
                  </span>
                ))
              )}
            </div>
            {schoolBus && schoolBus.active && (
              <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-amber-400/20">
                <div className="text-[11px] text-amber-100 min-w-0">
                  <div className="font-bold flex items-center gap-1">
                    <Bus className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                    Bus Escolar ({schoolBus.passengerIds.length} a bordo)
                  </div>
                  <div className="text-[10px] text-amber-200/80 truncate">{busLabel}</div>
                </div>
                <button
                  type="button"
                  onClick={() => requestCameraFocus(schoolBus.x, schoolBus.z, 26, 0.85)}
                  className="px-2 py-1 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 text-[10px] font-extrabold shrink-0 cursor-pointer"
                >
                  Ver Bus
                </button>
              </div>
            )}
          </div>
        );
      })()}

      {/* STAFFING (SHOPS & INDUSTRY) */}
      {def.workerSlots > 0 && (
        <div className="bg-slate-900/65 rounded-xl p-2.5 border border-slate-800 flex flex-col gap-2">
          <div className="flex items-center justify-between text-xs">
            <span className="text-slate-300 font-semibold flex items-center gap-1.5">
              <Users className="w-3.5 h-3.5 text-sky-400" />
              Plantilla ({workers.length + building.hiredNpcWorkers}/{maxStaff})
            </span>
            <div className="flex items-center gap-1">
              <button
                onClick={() => adjustNpcWorkers(building.id, -1)}
                disabled={building.hiredNpcWorkers <= 0}
                className="p-1 rounded bg-slate-800 hover:bg-slate-700 disabled:opacity-35 disabled:cursor-not-allowed text-slate-300 cursor-pointer"
                title="Reducir operarios externos"
              >
                <Minus className="w-3 h-3" />
              </button>
              <span className="px-1.5 font-mono text-xs text-white">{building.hiredNpcWorkers}</span>
              <button
                onClick={() => adjustNpcWorkers(building.id, 1)}
                disabled={npcSlotsFull}
                className="p-1 rounded bg-slate-800 hover:bg-slate-700 disabled:opacity-35 disabled:cursor-not-allowed text-slate-300 cursor-pointer"
                title={
                  npcSlotsFull
                    ? `Plantilla al máximo (${totalStaff}/${maxStaff}). Mejora el edificio para abrir más puestos.`
                    : 'Contratar operario local (€38/día)'
                }
              >
                <Plus className="w-3 h-3" />
              </button>
            </div>
          </div>
          {workers.length > 0 && (
            <div className="text-[11px] text-slate-400">
              Baskis asignados: <span className="text-slate-200">{workers.map((w) => w.name).join(', ')}</span>
            </div>
          )}
        </div>
      )}

      {/* BUILDING CONTROLS: MUNICIPAL MANAGEMENT (Poblado Mode / Admin) */}
      {isTownMode ? (
        <div className="flex flex-col gap-1.5 pt-1 border-t border-slate-800">
          {townControlMode === 'ai' && (
            <button
              type="button"
              onClick={() => setTownControlMode('admin')}
              className="w-full flex items-center justify-center gap-1.5 py-1.5 rounded-xl bg-amber-400/20 hover:bg-amber-400/30 border border-amber-400/40 text-amber-200 text-[11px] font-bold cursor-pointer"
            >
              <Crown className="w-3.5 h-3.5" />
              IA Alcaldesa activa · Tomar Control Admin
            </button>
          )}
          <div className="flex items-center gap-1.5">
            {def.typeId !== 'road_tile' && (
              <button
                onClick={() => toggleBuildingOpen(building.id)}
                className={`px-2.5 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1 cursor-pointer transition ${
                  building.isOpen
                    ? 'bg-emerald-500/20 text-emerald-300 hover:bg-emerald-500/30'
                    : 'bg-rose-500/20 text-rose-300 hover:bg-rose-500/30'
                }`}
              >
                <Power className="w-3.5 h-3.5" />
                {building.isOpen ? 'Abierto' : 'Cerrado'}
              </button>
            )}

            {building.level < 3 && def.typeId !== 'road_tile' && def.category !== 'civic' && (
              <button
                onClick={() => upgradeBuilding(building.id)}
                className="flex-1 px-2.5 py-1.5 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 text-xs font-bold flex items-center justify-center gap-1 cursor-pointer transition"
              >
                <ArrowUpCircle className="w-3.5 h-3.5" />
                Niv.{building.level + 1} (€{upgradeCost})
              </button>
            )}

            <button
              onClick={() => demolishBuilding(building.id)}
              title="Demoler edificio (reembolso 50%)"
              className="p-1.5 rounded-xl bg-rose-500/15 hover:bg-rose-500/30 text-rose-400 cursor-pointer transition"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          </div>
        </div>
      ) : (
        <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-slate-800 text-[10px] text-slate-400">
          <span className="flex items-center gap-1">
            <Bot className="w-3 h-3 text-sky-400" />
            Mejoras y obras municipales en Modo Poblado
          </span>
        </div>
      )}
    </aside>
  );
};
