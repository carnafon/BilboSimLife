import React, { useState } from 'react';
import {
  ArrowLeft,
  ArrowUpCircle,
  Bot,
  BrickWall,
  Building2,
  Check,
  ChevronDown,
  ChevronUp,
  Crown,
  Factory,
  GraduationCap,
  Home,
  Key,
  Layers,
  Lock,
  Move,
  Paintbrush,
  Play,
  RotateCw,
  ShoppingBag,
  Sofa,
  Trash2,
  Trees,
  Users,
  Wallet,
  X,
  Zap,
} from 'lucide-react';
import {
  ARCH_CATALOG,
  ARCH_LIST,
  BUILDING_CATALOG,
  BUILDING_LIST,
  FLOOR_MATERIAL_LIST,
  FURNITURE_CATALOG,
  FURNITURE_LIST,
  GOOD_META,
  SKILL_META,
  WALL_PAINT_LIST,
  createDefaultTownEconomy,
  getHouseDailyRent,
  getHouseInteriorSize,
  getHouseNextExpansion,
  getHousePurchasePrice,
  getSecondFloorCost,
} from '../data/catalog';
import { useGameStore } from '../store/useGameStore';
import { BuildingCategory, FurnitureCategory } from '../types/game';
import { HorizontalScroller } from './HorizontalScroller';

const TABS: Array<{ id: BuildingCategory; label: string; shortLabel: string; icon: React.ReactNode }> = [
  { id: 'residential', label: 'Viviendas', shortLabel: 'Casas', icon: <Home className="w-3.5 h-3.5" /> },
  { id: 'shop', label: 'Tiendas', shortLabel: 'Tiendas', icon: <ShoppingBag className="w-3.5 h-3.5" /> },
  { id: 'industry', label: 'Industria y Energía', shortLabel: 'Industria', icon: <Factory className="w-3.5 h-3.5" /> },
  { id: 'civic', label: 'Escuela, Plazas y Calles', shortLabel: 'Cívico', icon: <Trees className="w-3.5 h-3.5" /> },
];

export const BuildMenu: React.FC = () => {
  const mode = useGameStore((s) => s.mode);
  const treasury = useGameStore((s) => s.treasury);
  const economy = useGameStore((s) => s.economy) ?? createDefaultTownEconomy();
  const townControlMode = useGameStore((s) => s.townControlMode ?? 'ai');
  const buildToolType = useGameStore((s) => s.buildToolType);
  const buildRotation = useGameStore((s) => s.buildRotation);
  const pendingBuildPlacement = useGameStore((s) => s.pendingBuildPlacement);
  const interiorBuildingId = useGameStore((s) => s.interiorBuildingId);
  const activeInteriorFloor = useGameStore((s) => s.activeInteriorFloor);
  const furnitureToolType = useGameStore((s) => s.furnitureToolType);
  const archToolKind = useGameStore((s) => s.archToolKind);
  const furnitureRotation = useGameStore((s) => s.furnitureRotation);
  const furnitureMoveMode = useGameStore((s) => s.furnitureMoveMode);
  const movingFurnitureId = useGameStore((s) => s.movingFurnitureId);
  const pendingFurniturePlacement = useGameStore((s) => s.pendingFurniturePlacement);
  const buildings = useGameStore((s) => s.buildings);
  const sims = useGameStore((s) => s.sims);
  const selectedSimId = useGameStore((s) => s.selectedSimId);

  const setBuildTool = useGameStore((s) => s.setBuildTool);
  const rotateBuildTool = useGameStore((s) => s.rotateBuildTool);
  const setPendingBuildPlacement = useGameStore((s) => s.setPendingBuildPlacement);
  const confirmPendingBuildPlacement = useGameStore((s) => s.confirmPendingBuildPlacement);
  const setMode = useGameStore((s) => s.setMode);
  const setTownControlMode = useGameStore((s) => s.setTownControlMode);
  const exitInterior = useGameStore((s) => s.exitInterior);
  const setActiveInteriorFloor = useGameStore((s) => s.setActiveInteriorFloor);
  const requestCameraFocus = useGameStore((s) => s.requestCameraFocus);
  const setFurnitureTool = useGameStore((s) => s.setFurnitureTool);
  const setArchTool = useGameStore((s) => s.setArchTool);
  const removeArchElement = useGameStore((s) => s.removeArchElement);
  const customizeHouse = useGameStore((s) => s.customizeHouse);
  const buildSecondFloor = useGameStore((s) => s.buildSecondFloor);
  const setFurnitureMoveMode = useGameStore((s) => s.setFurnitureMoveMode);
  const startMovingFurniture = useGameStore((s) => s.startMovingFurniture);
  const cancelMovingFurniture = useGameStore((s) => s.cancelMovingFurniture);
  const rotateFurnitureTool = useGameStore((s) => s.rotateFurnitureTool);
  const setPendingFurniturePlacement = useGameStore((s) => s.setPendingFurniturePlacement);
  const confirmPendingFurniturePlacement = useGameStore((s) => s.confirmPendingFurniturePlacement);
  const buyFurniture = useGameStore((s) => s.buyFurniture);
  const removeFurniture = useGameStore((s) => s.removeFurniture);
  const expandHouse = useGameStore((s) => s.expandHouse);
  const buyHouse = useGameStore((s) => s.buyHouse);
  const useFurniture = useGameStore((s) => s.useFurniture);
  const commandSimAtBuilding = useGameStore((s) => s.commandSimAtBuilding);

  const [tab, setTab] = useState<BuildingCategory>('residential');
  const [furnTab, setFurnTab] = useState<'all' | FurnitureCategory | 'arch' | 'finish'>('all');
  const [drawerCollapsed, setDrawerCollapsed] = useState(false);

  const jumpToIndustry = () => {
    setMode('town');
    requestCameraFocus(2, 26, 46, 0.85);
  };

  // INTERIOR MODE BAR (RESIDENTIAL 16-OBJECT STORE, EXPANSION & INTERACTION OR SHOP/FACTORY LIVE INTERIOR)
  if (mode === 'interior' && interiorBuildingId) {
    const b = buildings.find((item) => item.id === interiorBuildingId);
    if (!b) return null;
    const def = BUILDING_CATALOG[b.typeId];
    const activeSim = sims.find((s) => s.id === selectedSimId);

    // Shop or Factory cutaway live viewer bar
    if (def.category !== 'residential') {
      const insideSims = sims.filter((s) => s.currentBuildingId === b.id);
      return (
        <section className="pointer-events-none fixed bottom-0 left-0 right-0 z-20 px-2 sm:px-3 safe-bottom flex justify-center">
          <div className="pointer-events-auto glass-panel rounded-2xl p-2.5 sm:p-3 w-full max-w-4xl flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            <div className="flex items-center gap-2.5 min-w-0">
              {def.typeId === 'school' ? (
                <GraduationCap className="w-5 h-5 text-amber-400 shrink-0" />
              ) : def.category === 'shop' ? (
                <ShoppingBag className="w-5 h-5 text-amber-400 shrink-0" />
              ) : (
                <Factory className="w-5 h-5 text-sky-400 shrink-0" />
              )}
              <div className="min-w-0">
                <div className="font-display font-bold text-xs sm:text-sm text-white truncate">
                  {def.typeId === 'school' ? 'Aulas 3D en vivo (09:00–16:00)' : 'Interior 3D en vivo'} · {b.name}
                </div>
                <div className="text-[11px] text-slate-300 flex items-center gap-1.5">
                  <Users className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                  <span className="truncate">
                    {insideSims.length > 0
                      ? `Dentro: ${insideSims.map((s) => `${s.name.split(' ')[0]} (${s.activityLabel})`).join(' · ')}`
                      : 'Envía a tu Baski para verlo en 3D.'}
                  </span>
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 shrink-0">
              {activeSim && (
                <button
                  onClick={() =>
                    commandSimAtBuilding(activeSim.id, b.id, def.category === 'shop' ? 'shop' : 'work')
                  }
                  className="px-3 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-extrabold cursor-pointer transition"
                >
                  Enviar a {activeSim.name.split(' ')[0]} ({def.category === 'shop' ? 'Comprar' : 'Trabajar'})
                </button>
              )}
              <button
                type="button"
                onClick={exitInterior}
                className="px-2.5 py-2 rounded-xl bg-amber-500/20 border border-amber-400/40 text-amber-200 text-xs font-bold flex items-center gap-1 cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                Salir
              </button>
            </div>
          </div>
        </section>
      );
    }

    const totalComfort = b.furniture.reduce(
      (sum, f) => sum + FURNITURE_CATALOG[f.type].comfortBonus,
      0,
    );
    const houseSize = getHouseInteriorSize(b);
    const nextExpansion = getHouseNextExpansion(b);
    const residents = sims.filter((s) => s.homeBuildingId === b.id);
    const payerPool: typeof sims = [];
    if (activeSim) payerPool.push(activeSim);
    for (const r of residents) {
      if (!payerPool.some((p) => p.id === r.id)) payerPool.push(r);
    }
    const householdBudget =
      payerPool.length > 0
        ? payerPool.reduce((sum, s) => sum + Math.max(0, s.wallet), 0)
        : treasury;
    const buyerLiquidFunds =
      payerPool.length > 0
        ? payerPool.reduce((sum, s) => sum + Math.max(0, s.wallet) + Math.max(0, s.bankSavings ?? 0), 0)
        : 0;
    const payerName = payerPool.length > 0 ? payerPool[0].name.split(' ')[0] : 'Tesorería';
    const isRentedMunicipal = !b.ownerSimId;
    const houseDailyRent = getHouseDailyRent(b, economy.costOfLivingMult);
    const houseBuyPrice = getHousePurchasePrice(b, economy.costOfLivingMult);
    const visibleFurniture =
      furnTab === 'all'
        ? FURNITURE_LIST
        : furnTab === 'arch' || furnTab === 'finish'
          ? []
          : FURNITURE_LIST.filter((f) => f.category === furnTab);
    const secondFloorCost = getSecondFloorCost(b);
    const activeArchMeta = archToolKind ? ARCH_CATALOG[archToolKind] : null;
    const archList = b.archElements ?? [];
    const pendingFurnMeta = pendingFurniturePlacement
      ? FURNITURE_CATALOG[pendingFurniturePlacement.type]
      : null;
    const movingFurnItem = movingFurnitureId ? b.furniture.find((f) => f.id === movingFurnitureId) : null;
    const movingFurnMeta = movingFurnItem ? FURNITURE_CATALOG[movingFurnItem.type] : null;

    return (
      <section className="pointer-events-none fixed bottom-0 left-0 right-0 z-20 px-2 sm:px-3 safe-bottom flex flex-col items-center gap-2">
        {/* Interior Architecture Builder Active Banner */}
        {activeArchMeta && !furnitureMoveMode && !pendingFurniturePlacement && (
          <div className="pointer-events-auto glass-panel rounded-2xl px-3.5 py-2 border border-amber-400/60 shadow-xl flex flex-wrap items-center justify-center gap-2 max-w-2xl">
            <div className="flex items-center gap-1.5 text-xs text-amber-100">
              <BrickWall className="w-4 h-4 text-amber-400 shrink-0" />
              <span>
                Construyendo <b className="text-white">{activeArchMeta.name}</b> (€{activeArchMeta.cost}) · Haz clic en el suelo de la casa para colocarlo (<kbd className="px-1 py-0.5 rounded bg-slate-800 text-amber-300">R</kbd> o clic der. girar 90°)
              </span>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={rotateFurnitureTool}
                className="px-2.5 py-1 rounded-xl bg-slate-800 hover:bg-slate-700 text-amber-300 text-xs font-bold flex items-center gap-1 cursor-pointer"
              >
                <RotateCw className="w-3.5 h-3.5" />
                {furnitureRotation * 90}°
              </button>
              <button
                type="button"
                onClick={() => setArchTool(null)}
                className="px-2.5 py-1 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/45 text-amber-200 text-xs font-bold cursor-pointer"
              >
                Listo
              </button>
            </div>
          </div>
        )}

        {/* Move Existing Furniture Active Banner */}
        {(furnitureMoveMode || movingFurnMeta) && !pendingFurniturePlacement && (
          <div className="pointer-events-auto glass-panel rounded-2xl px-3.5 py-2 border border-sky-400/55 shadow-xl flex flex-wrap items-center justify-center gap-2 max-w-2xl">
            <div className="flex items-center gap-1.5 text-xs text-sky-100">
              <Move className="w-4 h-4 text-sky-400 shrink-0" />
              {movingFurnMeta ? (
                <span>
                  Moviendo <b className="text-white">{movingFurnMeta.name}</b> · Haz clic en un sitio libre para soltarlo (<kbd className="px-1 py-0.5 rounded bg-slate-800 text-amber-300">R</kbd> o clic der. girar)
                </span>
              ) : (
                <span>
                  <b>Modo Mover muebles:</b> Haz clic en cualquier objeto 3D de tu casa (o pulsa el icono <Move className="w-3 h-3 inline text-sky-300" /> en la lista) para moverlo gratis.
                </span>
              )}
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              {movingFurnMeta && (
                <>
                  <button
                    type="button"
                    onClick={rotateFurnitureTool}
                    className="px-2.5 py-1 rounded-xl bg-slate-800 hover:bg-slate-700 text-amber-300 text-xs font-bold flex items-center gap-1 cursor-pointer"
                  >
                    <RotateCw className="w-3.5 h-3.5" />
                    {furnitureRotation * 90}°
                  </button>
                  <button
                    type="button"
                    onClick={cancelMovingFurniture}
                    className="px-2.5 py-1 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold cursor-pointer"
                  >
                    Soltar selección
                  </button>
                </>
              )}
              <button
                type="button"
                onClick={() => setFurnitureMoveMode(false)}
                className="px-2.5 py-1 rounded-xl bg-sky-500/20 hover:bg-sky-500/30 border border-sky-400/40 text-sky-200 text-xs font-bold cursor-pointer"
              >
                Listo
              </button>
            </div>
          </div>
        )}

        {/* Touch / Manual Furniture Placement or Move Confirmation Pill */}
        {pendingFurniturePlacement && pendingFurnMeta && (
          <div className="pointer-events-auto glass-panel rounded-2xl px-3 py-2 border border-amber-400/50 shadow-xl flex flex-wrap items-center justify-center gap-2 max-w-xl">
            <div className="text-xs text-center sm:text-left">
              <span className="font-display font-bold text-white">
                {pendingFurniturePlacement.movingFurnitureId ? `Mover: ${pendingFurnMeta.name}` : pendingFurnMeta.name}
              </span>
              {!pendingFurniturePlacement.ok && pendingFurniturePlacement.reason && (
                <span className="ml-2 text-[11px] text-rose-300 font-semibold">
                  · {pendingFurniturePlacement.reason}
                </span>
              )}
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={rotateFurnitureTool}
                className="px-2.5 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-amber-300 text-xs font-bold flex items-center gap-1 cursor-pointer"
              >
                <RotateCw className="w-3.5 h-3.5" />
                {furnitureRotation * 90}°
              </button>
              <button
                type="button"
                disabled={!pendingFurniturePlacement.ok}
                onClick={() => confirmPendingFurniturePlacement()}
                className="px-3.5 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-40 text-slate-950 text-xs font-extrabold flex items-center gap-1 cursor-pointer transition"
              >
                <Check className="w-4 h-4" />
                {pendingFurniturePlacement.movingFurnitureId ? 'Mover aquí (Gratis)' : `Colocar (€${pendingFurnMeta.cost})`}
              </button>
              <button
                type="button"
                onClick={() => setPendingFurniturePlacement(null)}
                className="p-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer"
                title="Cancelar selección"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        <div className="pointer-events-auto glass-panel rounded-2xl p-2.5 sm:p-3 w-full max-w-5xl flex flex-col gap-2">
          {/* Header Row: House Info, Ampliar Casa & Always-Visible Mode Exit Shortcuts */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 min-w-0">
              <Sofa className="w-4 h-4 text-amber-400 shrink-0" />
              <span className="font-display font-bold text-xs sm:text-sm text-white truncate">
                {b.name}
              </span>
              <span className="px-2 py-0.5 rounded-full text-[10px] sm:text-[11px] font-semibold bg-sky-500/20 text-sky-200 border border-sky-400/30 shrink-0">
                {houseSize.areaSqm} m²
              </span>
              <span className="px-2 py-0.5 rounded-full text-[10px] sm:text-[11px] font-semibold bg-emerald-500/20 text-emerald-300 border border-emerald-400/30 shrink-0">
                Confort +{totalComfort}
              </span>
              <span
                title="Los objetos y ampliaciones de la casa se pagan desde la cartera personal del Baski (o del hogar)"
                className="flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] sm:text-[11px] font-extrabold bg-amber-500/20 text-amber-200 border border-amber-400/40 shrink-0"
              >
                <Wallet className="w-3 h-3 text-amber-300" />
                {payerName}: €{Math.round(householdBudget).toLocaleString('es-ES')}
              </span>

              {isRentedMunicipal ? (
                <>
                  <span
                    title="Vivienda propiedad de la Alcaldía. Pagas alquiler diario proporcional a los m² hasta comprarla."
                    className="px-2 py-0.5 rounded-full text-[10px] sm:text-[11px] font-bold bg-amber-500/15 text-amber-200 border border-amber-400/35 shrink-0"
                  >
                    Alquiler €{houseDailyRent}/d
                  </span>
                  <button
                    type="button"
                    onClick={() => buyHouse(b.id)}
                    disabled={!activeSim || activeSim.age < 18 || buyerLiquidFunds < houseBuyPrice}
                    title={`Compra esta vivienda a la Alcaldía (usa cartera + ahorros: €${Math.round(buyerLiquidFunds).toLocaleString('es-ES')} disp.)`}
                    className="flex items-center gap-1 px-2.5 py-1 rounded-xl bg-amber-400 hover:bg-amber-300 disabled:opacity-45 text-slate-950 text-[11px] font-extrabold transition cursor-pointer shrink-0"
                  >
                    <Key className="w-3.5 h-3.5" />
                    Comprar (€{houseBuyPrice.toLocaleString('es-ES')})
                  </button>
                </>
              ) : (
                <span
                  title={`Propiedad de ${b.ownerName ?? 'Residente'} (€0 alquiler diario)`}
                  className="flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] sm:text-[11px] font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-400/35 shrink-0"
                >
                  <Key className="w-3 h-3" />
                  Propia (€0 alq.)
                </span>
              )}

              {nextExpansion ? (
                isRentedMunicipal && residents.length > 0 ? (
                  <button
                    type="button"
                    disabled
                    title={`Compra primero esta vivienda a la Alcaldía (€${houseBuyPrice.toLocaleString('es-ES')}) para poder ampliarla.`}
                    className="flex items-center gap-1 px-2.5 py-1 rounded-xl bg-slate-800/80 border border-slate-700 text-slate-400 text-[11px] font-bold cursor-not-allowed shrink-0"
                  >
                    <Lock className="w-3 h-3 text-amber-400" />
                    Compra para ampliar
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => expandHouse(b.id)}
                    disabled={householdBudget < nextExpansion.cost}
                    title={`${nextExpansion.label}: amplía a ${nextExpansion.newAreaSqm} m² y +1 residente (paga ${payerName})`}
                    className="flex items-center gap-1 px-2.5 py-1 rounded-xl bg-emerald-500/25 hover:bg-emerald-500/35 disabled:opacity-45 border border-emerald-400/50 text-emerald-200 text-[11px] font-extrabold transition cursor-pointer shrink-0"
                  >
                    <ArrowUpCircle className="w-3.5 h-3.5 text-emerald-300" />
                    Ampliar (€{nextExpansion.cost.toLocaleString('es-ES')})
                  </button>
                )
              ) : (
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/20 text-amber-300 border border-amber-400/30 shrink-0">
                    Palacio Máx.
                  </span>
                )}

                {b.hasSecondFloor ? (
                  <div className="flex items-center gap-0.5 bg-slate-900/80 p-0.5 rounded-xl border border-indigo-400/40 shrink-0">
                    <button
                      type="button"
                      onClick={() => setActiveInteriorFloor(0)}
                      className={`px-2 py-0.5 rounded-lg text-[10px] font-extrabold cursor-pointer transition ${
                        activeInteriorFloor === 0 ? 'bg-indigo-400 text-slate-950' : 'text-slate-300 hover:text-white'
                      }`}
                    >
                      Planta Baja
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveInteriorFloor(1)}
                      className={`px-2 py-0.5 rounded-lg text-[10px] font-extrabold cursor-pointer transition ${
                        activeInteriorFloor === 1 ? 'bg-indigo-400 text-slate-950' : 'text-slate-300 hover:text-white'
                      }`}
                    >
                      2ª Planta
                    </button>
                  </div>
                ) : (
                  !isRentedMunicipal && (
                    <button
                      type="button"
                      onClick={() => buildSecondFloor(b.id)}
                      disabled={householdBudget < secondFloorCost}
                      title="Construir 2ª Planta con escalera de roble para dormitorios y despacho arriba"
                      className="flex items-center gap-1 px-2.5 py-1 rounded-xl bg-indigo-500/25 hover:bg-indigo-500/35 disabled:opacity-45 border border-indigo-400/50 text-indigo-200 text-[11px] font-extrabold transition cursor-pointer shrink-0"
                    >
                      <Layers className="w-3.5 h-3.5 text-indigo-300" />
                      + 2ª Planta (€{secondFloorCost.toLocaleString('es-ES')})
                    </button>
                  )
                )}
              </div>

            {/* Quick Navigation Out of House + Move Existing Furniture Mode Toggle */}
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => setFurnitureMoveMode(!furnitureMoveMode)}
                title="Activar modo para mover y girar objetos que ya tienes en casa (gratis)"
                className={`flex items-center gap-1 px-2.5 py-1 rounded-xl border text-[11px] font-extrabold transition cursor-pointer ${
                  furnitureMoveMode
                    ? 'bg-sky-500 border-sky-300 text-slate-950 shadow-md shadow-sky-500/30'
                    : 'bg-sky-500/20 hover:bg-sky-500/30 border-sky-400/45 text-sky-200'
                }`}
              >
                <Move className="w-3.5 h-3.5" />
                <span>{furnitureMoveMode ? 'Moviendo...' : 'Mover muebles'}</span>
              </button>
              <button
                type="button"
                onClick={exitInterior}
                title="Salir de la casa y volver a vivir con tu Baski"
                className="flex items-center gap-1 px-2.5 py-1 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/40 text-emerald-200 text-[11px] font-bold cursor-pointer"
              >
                <ArrowLeft className="w-3 h-3" />
                <span>Vida</span>
              </button>
              <button
                type="button"
                onClick={jumpToIndustry}
                title="Salir a gestionar el Poblado y la Industria"
                className="flex items-center gap-1 px-2.5 py-1 rounded-xl bg-slate-800/80 hover:bg-slate-700 border border-slate-700/60 text-slate-200 text-[11px] font-bold cursor-pointer"
              >
                <Factory className="w-3 h-3 text-sky-400" />
                <span>Poblado</span>
              </button>
              {(furnitureToolType || archToolKind || movingFurnitureId) && (
                <button
                  type="button"
                  onClick={rotateFurnitureTool}
                  title="Girar 90° (tecla R)"
                  className="flex items-center gap-1 px-2 py-1 rounded-xl bg-slate-800 hover:bg-slate-700 text-amber-300 text-[11px] font-bold cursor-pointer"
                >
                  <RotateCw className="w-3 h-3" />
                  {furnitureRotation * 90}°
                </button>
              )}
              <button
                type="button"
                onClick={() => setDrawerCollapsed((v) => !v)}
                title={drawerCollapsed ? 'Mostrar catálogo de muebles' : 'Plegar catálogo para ver la casa'}
                className="sm:hidden p-1.5 rounded-xl bg-slate-800 text-slate-200 cursor-pointer shrink-0"
              >
                {drawerCollapsed ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {!drawerCollapsed && (
            <div className={pendingFurniturePlacement ? 'hidden sm:flex sm:flex-col gap-2' : 'flex flex-col gap-2'}>
              {/* Category Filter Pills + Hint */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1 bg-slate-900/70 p-0.5 rounded-xl border border-slate-800 text-[11px] overflow-x-auto no-scrollbar">
                  {(
                    [
                      { id: 'all', label: `Todos (${FURNITURE_LIST.length})` },
                      { id: 'descanso', label: 'Descanso' },
                      { id: 'cocina_bano', label: 'Cocina/Baño' },
                      { id: 'ocio', label: 'Ocio/Skills' },
                      { id: 'lujo', label: 'Lujo/Fit' },
                      { id: 'arch', label: `Paredes/Puertas (${ARCH_LIST.length})` },
                      { id: 'finish', label: 'Pintura y Suelos' },
                    ] as const
                  ).map((c) => (
                    <button
                      key={c.id}
                      onClick={() => {
                        setFurnTab(c.id);
                        if (c.id === 'arch' || c.id === 'finish') {
                          if (furnitureToolType) setFurnitureTool(null);
                        }
                        if (c.id !== 'arch' && archToolKind) {
                          setArchTool(null);
                        }
                      }}
                      className={`px-2 py-1 sm:py-0.5 rounded-lg font-semibold cursor-pointer shrink-0 flex items-center gap-1 ${
                        furnTab === c.id
                          ? 'bg-amber-400 text-slate-950'
                          : c.id === 'arch' || c.id === 'finish'
                            ? 'text-amber-200 hover:text-white hover:bg-amber-500/15'
                            : 'text-slate-300 hover:text-white'
                      }`}
                    >
                      {c.id === 'arch' && <BrickWall className="w-3 h-3" />}
                      {c.id === 'finish' && <Paintbrush className="w-3 h-3" />}
                      {c.label}
                    </button>
                  ))}
                </div>
                <span className="text-[10px] sm:text-[11px] text-sky-300/90 hidden md:inline">
                  {furnTab === 'arch'
                    ? 'Se enganchan automáticamente a muros exteriores o a otras paredes existentes · R girar 90°.'
                    : furnTab === 'finish'
                      ? 'Personaliza el suelo (parquet, baldosa hidráulica, mármol) y pintura de paredes al instante.'
                      : b.furniture.length === 0
                        ? 'Casa vacía lista para amueblar: compra muebles, lámparas o levanta tus propias paredes.'
                        : 'Sin solapamientos · Toca un objeto 3D para usarlo o el suelo para caminar sin atravesar muebles.'}
                </span>
              </div>

              {furnTab === 'finish' ? (
                <div className="flex flex-col gap-2">
                  <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
                    <span className="text-[10px] uppercase tracking-wider text-slate-400 font-bold shrink-0">
                      Suelo:
                    </span>
                    {FLOOR_MATERIAL_LIST.map((fm) => {
                      const active = (b.floorMaterial ?? 'parquet') === fm.id;
                      return (
                        <button
                          key={fm.id}
                          type="button"
                          onClick={() => customizeHouse(b.id, { floorMaterial: fm.id })}
                          title={fm.desc}
                          className={`shrink-0 flex items-center gap-2 px-2.5 py-1.5 rounded-xl border text-left transition cursor-pointer ${
                            active
                              ? 'bg-amber-500/25 border-amber-400 text-white'
                              : 'bg-slate-900/80 border-slate-700/70 hover:border-slate-500 text-slate-200'
                          }`}
                        >
                          <span
                            className="w-4 h-4 rounded-md border border-white/30 shrink-0"
                            style={{ backgroundColor: fm.swatch }}
                          />
                          <div>
                            <div className="text-[11px] font-bold leading-tight">{fm.name}</div>
                            <div className="text-[9px] text-emerald-400 font-semibold">
                              {active ? 'Activo' : fm.cost === 0 ? 'Gratis' : `€${fm.cost}`}
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                  <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
                    <span className="text-[10px] uppercase tracking-wider text-slate-400 font-bold shrink-0">
                      Paredes:
                    </span>
                    {WALL_PAINT_LIST.map((wp) => {
                      const active = (b.wallPaint ?? 'crema') === wp.id;
                      return (
                        <button
                          key={wp.id}
                          type="button"
                          onClick={() => customizeHouse(b.id, { wallPaint: wp.id })}
                          title={wp.desc}
                          className={`shrink-0 flex items-center gap-2 px-2.5 py-1.5 rounded-xl border text-left transition cursor-pointer ${
                            active
                              ? 'bg-amber-500/25 border-amber-400 text-white'
                              : 'bg-slate-900/80 border-slate-700/70 hover:border-slate-500 text-slate-200'
                          }`}
                        >
                          <span
                            className="w-4 h-4 rounded-full border border-white/30 shrink-0"
                            style={{ backgroundColor: wp.swatch }}
                          />
                          <div>
                            <div className="text-[11px] font-bold leading-tight">{wp.name}</div>
                            <div className="text-[9px] text-emerald-400 font-semibold">
                              {active ? 'Activo' : wp.cost === 0 ? 'Gratis' : `€${wp.cost}`}
                            </div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ) : furnTab === 'arch' ? (
                <>
                  <HorizontalScroller
                    depsKey={`arch_${ARCH_LIST.length}`}
                    scrollStep={320}
                    contentClassName="flex gap-2 pb-1.5"
                    ariaLabel="Paredes, puertas y ventanas"
                  >
                    {ARCH_LIST.map((item) => {
                      const active = archToolKind === item.kind;
                      const canAfford = householdBudget >= item.cost;
                      return (
                        <div
                          key={item.kind}
                          className={`shrink-0 w-48 sm:w-52 rounded-xl p-2 border transition flex flex-col justify-between gap-1.5 ${
                            active
                              ? 'bg-amber-500/20 border-amber-400 shadow-lg shadow-amber-500/15'
                              : 'bg-slate-900/75 border-slate-700/60 hover:border-slate-500'
                          }`}
                        >
                          <div>
                            <div className="flex items-center justify-between gap-1">
                              <span className="font-semibold text-xs text-white truncate">{item.name}</span>
                              <span
                                className={`text-[11px] font-bold shrink-0 ${
                                  canAfford ? 'text-emerald-400' : 'text-rose-400'
                                }`}
                              >
                                €{item.cost}
                              </span>
                            </div>
                            <p className="text-[10px] text-slate-400 mt-0.5 line-clamp-2">{item.description}</p>
                            <div className="flex items-center gap-1 mt-1">
                              <span className="px-1.5 py-0.5 rounded text-[9px] font-bold bg-slate-800 text-slate-300">
                                {item.width.toFixed(1)}m
                              </span>
                              <span
                                className={`px-1.5 py-0.5 rounded text-[9px] font-bold border ${
                                  !item.passable
                                    ? 'bg-sky-500/15 text-sky-300 border-sky-400/35'
                                    : 'bg-emerald-500/15 text-emerald-300 border-emerald-400/35'
                                }`}
                              >
                                {!item.passable ? 'Tabique sólido' : 'Paso libre'}
                              </span>
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              setArchTool(active ? null : item.kind);
                              if (!active && window.innerWidth < 640) setDrawerCollapsed(true);
                            }}
                            className={`w-full py-1.5 sm:py-1 rounded-lg text-[10px] font-bold transition cursor-pointer ${
                              active
                                ? 'bg-amber-400 text-slate-950'
                                : 'bg-slate-800 hover:bg-slate-700 text-slate-200'
                            }`}
                          >
                            {active ? 'Clic en suelo (colocando)...' : 'Construir en casa'}
                          </button>
                        </div>
                      );
                    })}
                  </HorizontalScroller>

                  {archList.length > 0 && (
                    <div className="pt-1 border-t border-slate-800">
                      <HorizontalScroller
                        depsKey={archList.length}
                        compact
                        scrollStep={240}
                        contentClassName="flex items-center gap-1.5 pb-1"
                        ariaLabel="Paredes y puertas instaladas"
                      >
                        <span className="text-[10px] uppercase tracking-wider text-slate-400 shrink-0 mr-1">
                          Instalados ({archList.length}):
                        </span>
                        {archList.map((el) => {
                          const meta = ARCH_CATALOG[el.kind];
                          return (
                            <span
                              key={el.id}
                              className="inline-flex items-center gap-1.5 px-2 py-1 sm:py-0.5 rounded-lg border bg-slate-800/90 border-slate-700/60 text-slate-200 text-[11px] shrink-0"
                            >
                              <span className="font-semibold text-amber-200">{meta.name}</span>
                              <button
                                type="button"
                                onClick={() => removeArchElement(b.id, el.id)}
                                title={`Demoler ${meta.name} (50% reembolso: €${Math.round(meta.cost * 0.5)})`}
                                className="text-slate-400 hover:text-rose-400 cursor-pointer"
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            </span>
                          );
                        })}
                      </HorizontalScroller>
                    </div>
                  )}
                </>
              ) : (
                <>
              <HorizontalScroller
                depsKey={`${furnTab}_${visibleFurniture.length}`}
                scrollStep={320}
                contentClassName="flex gap-2 pb-1.5"
                ariaLabel="Catálogo de muebles"
              >
                {visibleFurniture.map((item) => {
                  const active = furnitureToolType === item.type;
                  const canAfford = householdBudget >= item.cost;
                  const skillBadge = item.trainsSkill ? SKILL_META[item.trainsSkill] : null;
                  return (
                    <div
                      key={item.type}
                      className={`shrink-0 w-44 sm:w-48 rounded-xl p-2 border transition flex flex-col justify-between gap-1.5 ${
                        active
                          ? 'bg-amber-500/20 border-amber-400 shadow-lg shadow-amber-500/15'
                          : 'bg-slate-900/75 border-slate-700/60 hover:border-slate-500'
                      }`}
                    >
                      <div>
                        <div className="flex items-center justify-between gap-1">
                          <span className="font-semibold text-xs text-white truncate">{item.name}</span>
                          <span className={`text-[11px] font-bold shrink-0 ${canAfford ? 'text-emerald-400' : 'text-rose-400'}`}>
                            €{item.cost}
                          </span>
                        </div>
                        <p className="text-[10px] text-slate-400 mt-0.5 line-clamp-2">{item.description}</p>
                        {skillBadge && (
                          <span
                            className="inline-flex items-center gap-1 mt-1 px-1.5 py-0.5 rounded-md text-[9px] font-bold border"
                            style={{
                              color: skillBadge.color,
                              borderColor: `${skillBadge.color}45`,
                              backgroundColor: `${skillBadge.color}15`,
                            }}
                          >
                            {skillBadge.icon} Entrena {skillBadge.label}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-1">
                        <button
                          onClick={() => {
                            setFurnitureTool(active ? null : item.type);
                            if (!active && window.innerWidth < 640) setDrawerCollapsed(true);
                          }}
                          className={`flex-1 py-1.5 sm:py-1 rounded-lg text-[10px] font-bold transition cursor-pointer ${
                            active
                              ? 'bg-amber-400 text-slate-950'
                              : 'bg-slate-800 hover:bg-slate-700 text-slate-200'
                          }`}
                        >
                          {active ? 'Toca suelo...' : 'Elegir sitio'}
                        </button>
                        <button
                          onClick={() => buyFurniture(b.id, item.type, undefined, undefined, (furnitureRotation * Math.PI) / 2)}
                          title="Comprar y colocar en un espacio libre automáticamente"
                          className="px-2 py-1.5 sm:py-1 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/35 text-emerald-300 text-[10px] font-bold transition cursor-pointer"
                        >
                          + Auto
                        </button>
                      </div>
                    </div>
                  );
                })}
              </HorizontalScroller>

              {b.furniture.length > 0 && (
                <div className="pt-1 border-t border-slate-800">
                  <HorizontalScroller
                    depsKey={b.furniture.length}
                    compact
                    scrollStep={240}
                    contentClassName="flex items-center gap-1.5 pb-1"
                    ariaLabel="Muebles en casa"
                  >
                    <span className="text-[10px] uppercase tracking-wider text-slate-400 shrink-0 mr-1">
                      Usar ({b.furniture.length}):
                    </span>
                    {b.furniture.map((f) => {
                      const cat = FURNITURE_CATALOG[f.type];
                      const isMovingThis = movingFurnitureId === f.id;
                      return (
                        <span
                          key={f.id}
                          className={`inline-flex items-center gap-1 px-2 py-1 sm:py-0.5 rounded-lg border text-[11px] shrink-0 transition ${
                            isMovingThis
                              ? 'bg-sky-500/25 border-sky-400 text-sky-100'
                              : 'bg-slate-800/90 border-slate-700/60 text-slate-200'
                          }`}
                        >
                          {activeSim && (
                            <button
                              onClick={() => useFurniture(activeSim.id, b.id, f.id)}
                              title={`${activeSim.name.split(' ')[0]}: ${cat.actionLabel}`}
                              className="inline-flex items-center gap-1 text-emerald-300 hover:text-emerald-200 font-semibold cursor-pointer"
                            >
                              <Play className="w-2.5 h-2.5 fill-current" />
                              {cat.actionLabel.split(' ')[0]}
                            </button>
                          )}
                          <span className="text-slate-400">· {cat.name.split(' ')[0]}</span>
                          <button
                            type="button"
                            onClick={() => {
                              if (isMovingThis) cancelMovingFurniture();
                              else {
                                startMovingFurniture(b.id, f.id);
                                if (window.innerWidth < 640) setDrawerCollapsed(true);
                              }
                            }}
                            title={`Mover o girar ${cat.name} (gratis)`}
                            className={`cursor-pointer ml-0.5 transition ${
                              isMovingThis ? 'text-sky-300' : 'text-slate-400 hover:text-sky-300'
                            }`}
                          >
                            <Move className="w-3 h-3" />
                          </button>
                          <button
                            onClick={() => removeFurniture(b.id, f.id)}
                            title="Vender objeto (50% reembolso)"
                            className="text-slate-500 hover:text-rose-400 cursor-pointer ml-0.5"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </span>
                      );
                    })}
                  </HorizontalScroller>
                </div>
              )}
                </>
              )}
            </div>
          )}
        </div>
      </section>
    );
  }

  // TOWN CONSTRUCTION DRAWER
  if (mode !== 'build') return null;

  const filtered = BUILDING_LIST.filter((b) =>
    tab === 'civic' ? b.category === 'civic' || b.category === 'infrastructure' : b.category === tab,
  );
  const pendingDef = pendingBuildPlacement ? BUILDING_CATALOG[pendingBuildPlacement.typeId] : null;

  return (
    <section className="pointer-events-none fixed bottom-0 left-0 right-0 z-20 px-2 sm:px-3 safe-bottom flex flex-col items-center gap-2">
      {/* Touch Placement Confirmation Pill */}
      {pendingBuildPlacement && pendingDef && (
        <div className="pointer-events-auto glass-panel rounded-2xl px-3 py-2 border border-amber-400/50 shadow-xl flex flex-wrap items-center justify-center gap-2 max-w-xl">
          <div className="text-xs">
            <span className="font-display font-bold text-white">{pendingDef.name}</span>
            {!pendingBuildPlacement.ok && pendingBuildPlacement.reason && (
              <span className="ml-2 text-[11px] text-rose-300 font-semibold">
                · {pendingBuildPlacement.reason}
              </span>
            )}
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={rotateBuildTool}
              className="px-2.5 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-amber-300 text-xs font-bold flex items-center gap-1 cursor-pointer"
            >
              <RotateCw className="w-3.5 h-3.5" />
              {buildRotation * 90}°
            </button>
            <button
              type="button"
              disabled={!pendingBuildPlacement.ok}
              onClick={() => confirmPendingBuildPlacement()}
              className="px-3.5 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-40 text-slate-950 text-xs font-extrabold flex items-center gap-1 cursor-pointer transition"
            >
              <Check className="w-4 h-4" />
              Construir (€{pendingDef.cost.toLocaleString('es-ES')})
            </button>
            <button
              type="button"
              onClick={() => setPendingBuildPlacement(null)}
              className="p-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer"
              title="Cancelar selección"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      <div className="pointer-events-auto glass-panel rounded-2xl p-2.5 sm:p-3 w-full max-w-5xl flex flex-col gap-2">
        {townControlMode === 'ai' && (
          <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-1.5 rounded-xl bg-sky-500/15 border border-sky-400/35 text-xs">
            <span className="flex items-center gap-1.5 text-sky-200">
              <Bot className="w-4 h-4 text-emerald-400 shrink-0" />
              La <b>IA Alcaldesa</b> construye la ciudad automáticamente. Activa <b>Admin Manual</b> para colocar edificios tú mismo.
            </span>
            <button
              type="button"
              onClick={() => setTownControlMode('admin')}
              className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 text-[11px] font-extrabold cursor-pointer shrink-0"
            >
              <Crown className="w-3.5 h-3.5" />
              Tomar Control Admin
            </button>
          </div>
        )}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1 bg-slate-900/70 p-1 rounded-xl border border-slate-700/50 overflow-x-auto no-scrollbar">
            {TABS.map((t) => (
              <button
                key={t.id}
                onClick={() => {
                  setTab(t.id);
                  setDrawerCollapsed(false);
                }}
                className={`flex items-center gap-1 sm:gap-1.5 px-2 sm:px-2.5 py-1 rounded-lg text-[11px] sm:text-xs font-semibold transition cursor-pointer shrink-0 ${
                  tab === t.id
                    ? 'bg-amber-400 text-slate-950'
                    : 'text-slate-300 hover:text-white hover:bg-slate-800'
                }`}
              >
                {t.icon}
                <span className="sm:hidden">{t.shortLabel}</span>
                <span className="hidden sm:inline">{t.label}</span>
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <span className="text-[11px] text-slate-300 hidden lg:inline">
              Clic en parcela verde · Clic der. o <kbd className="px-1 py-0.5 rounded bg-slate-800 text-amber-300">R</kbd> girar
            </span>
            <button
              onClick={rotateBuildTool}
              className="flex items-center gap-1 px-2 py-1.5 sm:px-2.5 sm:py-1 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-amber-300 transition cursor-pointer"
              title="Girar edificio 90°"
            >
              <RotateCw className="w-3.5 h-3.5" />
              {buildRotation * 90}°
            </button>
            <button
              type="button"
              onClick={() => setDrawerCollapsed((v) => !v)}
              className="sm:hidden p-1.5 rounded-xl bg-slate-800 text-slate-200 cursor-pointer"
              title={drawerCollapsed ? 'Abrir catálogo' : 'Plegar catálogo'}
            >
              {drawerCollapsed ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            </button>
            <button
              onClick={() => setMode('town')}
              className="p-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer"
              title="Cerrar menú de construcción (Esc)"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {!drawerCollapsed && (
          <div className={pendingBuildPlacement ? 'hidden sm:block' : 'block'}>
            <div className="text-[10px] text-sky-300/90 sm:hidden mb-1.5">
              Toca el mapa para previsualizar la parcela verde y pulsa <b>Construir</b> (o toca de nuevo).
            </div>

            <HorizontalScroller
              depsKey={`${tab}_${filtered.length}`}
              scrollStep={340}
              contentClassName="flex gap-2 sm:gap-2.5 pb-1.5"
              ariaLabel="Catálogo de construcción"
            >
              {filtered.map((def) => {
                const active = buildToolType === def.typeId;
                const affordable = treasury >= def.cost;
                return (
                  <button
                    key={def.typeId}
                    onClick={() => setBuildTool(def.typeId)}
                    className={`shrink-0 w-44 sm:w-56 text-left rounded-xl p-2 sm:p-2.5 border transition cursor-pointer flex flex-col justify-between gap-1.5 sm:gap-2 ${
                      active
                        ? 'bg-amber-500/20 border-amber-400 shadow-lg shadow-amber-500/15'
                        : 'bg-slate-900/75 border-slate-700/60 hover:border-slate-500'
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-1">
                        <span className="font-display font-bold text-xs text-white truncate flex items-center gap-1.5">
                          <span
                            className="w-2.5 h-2.5 rounded-full shrink-0"
                            style={{ backgroundColor: def.accentColor }}
                          />
                          {def.name}
                        </span>
                        <span
                          className={`text-xs font-extrabold shrink-0 ${
                            affordable ? 'text-emerald-400' : 'text-rose-400'
                          }`}
                        >
                          €{def.cost.toLocaleString('es-ES')}
                        </span>
                      </div>
                      <p className="text-[10px] text-slate-400 mt-1 line-clamp-2">{def.shortDesc}</p>
                    </div>

                    <div className="flex flex-wrap items-center gap-1 text-[10px] font-semibold">
                      <span className="px-1.5 py-0.5 rounded bg-slate-800 text-slate-300">
                        {def.widthCells}×{def.depthCells}
                      </span>
                      {def.powerDelta !== 0 && (
                        <span
                          className={`px-1.5 py-0.5 rounded flex items-center gap-0.5 ${
                            def.powerDelta > 0
                              ? 'bg-emerald-500/20 text-emerald-300'
                              : 'bg-slate-800 text-amber-300'
                          }`}
                        >
                          <Zap className="w-2.5 h-2.5" />
                          {def.powerDelta > 0 ? `+${def.powerDelta}` : def.powerDelta} kW
                        </span>
                      )}
                      {def.residentCapacity > 0 && (
                        <span className="px-1.5 py-0.5 rounded bg-sky-500/20 text-sky-300 flex items-center gap-0.5">
                          <Building2 className="w-2.5 h-2.5" />
                          {def.residentCapacity}
                        </span>
                      )}
                      {def.produces && def.produces !== 'energy' && (
                        <span className="px-1.5 py-0.5 rounded bg-indigo-500/20 text-indigo-300">
                          {GOOD_META[def.produces].label.split(' ')[0]}
                        </span>
                      )}
                      {def.sells && (
                        <span className="px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 truncate max-w-full">
                          {def.sells.map((g) => GOOD_META[g].label.split(' ')[0]).join(', ')}
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </HorizontalScroller>
          </div>
        )}
      </div>
    </section>
  );
};
