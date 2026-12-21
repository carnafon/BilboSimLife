import React, { useState } from 'react';
import {
  Building2,
  Factory,
  Home,
  Play,
  RotateCw,
  ShoppingBag,
  Sofa,
  Trash2,
  Trees,
  Users,
  X,
  Zap,
} from 'lucide-react';
import { BUILDING_CATALOG, BUILDING_LIST, FURNITURE_CATALOG, FURNITURE_LIST, GOOD_META } from '../data/catalog';
import { useGameStore } from '../store/useGameStore';
import { BuildingCategory, FurnitureCategory } from '../types/game';

const TABS: Array<{ id: BuildingCategory; label: string; icon: React.ReactNode }> = [
  { id: 'residential', label: 'Viviendas', icon: <Home className="w-3.5 h-3.5" /> },
  { id: 'shop', label: 'Tiendas', icon: <ShoppingBag className="w-3.5 h-3.5" /> },
  { id: 'industry', label: 'Industria y Energía', icon: <Factory className="w-3.5 h-3.5" /> },
  { id: 'civic', label: 'Plazas y Calles', icon: <Trees className="w-3.5 h-3.5" /> },
];

export const BuildMenu: React.FC = () => {
  const mode = useGameStore((s) => s.mode);
  const treasury = useGameStore((s) => s.treasury);
  const buildToolType = useGameStore((s) => s.buildToolType);
  const buildRotation = useGameStore((s) => s.buildRotation);
  const interiorBuildingId = useGameStore((s) => s.interiorBuildingId);
  const furnitureToolType = useGameStore((s) => s.furnitureToolType);
  const buildings = useGameStore((s) => s.buildings);
  const sims = useGameStore((s) => s.sims);
  const selectedSimId = useGameStore((s) => s.selectedSimId);

  const setBuildTool = useGameStore((s) => s.setBuildTool);
  const rotateBuildTool = useGameStore((s) => s.rotateBuildTool);
  const setMode = useGameStore((s) => s.setMode);
  const setFurnitureTool = useGameStore((s) => s.setFurnitureTool);
  const buyFurniture = useGameStore((s) => s.buyFurniture);
  const removeFurniture = useGameStore((s) => s.removeFurniture);
  const useFurniture = useGameStore((s) => s.useFurniture);
  const commandSimAtBuilding = useGameStore((s) => s.commandSimAtBuilding);

  const [tab, setTab] = useState<BuildingCategory>('residential');
  const [furnTab, setFurnTab] = useState<'all' | FurnitureCategory>('all');

  // INTERIOR MODE BAR (RESIDENTIAL 16-OBJECT STORE & INTERACTION OR SHOP/FACTORY LIVE INTERIOR)
  if (mode === 'interior' && interiorBuildingId) {
    const b = buildings.find((item) => item.id === interiorBuildingId);
    if (!b) return null;
    const def = BUILDING_CATALOG[b.typeId];
    const activeSim = sims.find((s) => s.id === selectedSimId);

    // Shop or Factory cutaway live viewer bar
    if (def.category !== 'residential') {
      const insideSims = sims.filter((s) => s.currentBuildingId === b.id);
      return (
        <section className="pointer-events-none fixed bottom-3 left-3 right-3 z-20 flex justify-center">
          <div className="pointer-events-auto glass-panel rounded-2xl p-3 w-full max-w-4xl flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              {def.category === 'shop' ? (
                <ShoppingBag className="w-5 h-5 text-amber-400" />
              ) : (
                <Factory className="w-5 h-5 text-sky-400" />
              )}
              <div>
                <div className="font-display font-bold text-sm text-white">
                  Interior 3D en vivo · {b.name}
                </div>
                <div className="text-[11px] text-slate-300 flex items-center gap-1.5">
                  <Users className="w-3.5 h-3.5 text-emerald-400" />
                  {insideSims.length > 0
                    ? `Baskis dentro ahora: ${insideSims.map((s) => `${s.name.split(' ')[0]} (${s.activityLabel})`).join(' · ')}`
                    : 'Ningún Baski dentro en este momento. Envía al tuyo para verlo trabajar o comprar en 3D.'}
                </div>
              </div>
            </div>

            {activeSim && (
              <div className="flex items-center gap-2">
                <button
                  onClick={() =>
                    commandSimAtBuilding(activeSim.id, b.id, def.category === 'shop' ? 'shop' : 'work')
                  }
                  className="px-3.5 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 text-xs font-extrabold cursor-pointer transition"
                >
                  Enviar a {activeSim.name.split(' ')[0]} ({def.category === 'shop' ? 'Comprar' : 'Trabajar'})
                </button>
              </div>
            )}
          </div>
        </section>
      );
    }

    const totalComfort = b.furniture.reduce(
      (sum, f) => sum + FURNITURE_CATALOG[f.type].comfortBonus,
      0,
    );
    const visibleFurniture =
      furnTab === 'all' ? FURNITURE_LIST : FURNITURE_LIST.filter((f) => f.category === furnTab);

    return (
      <section className="pointer-events-none fixed bottom-3 left-3 right-3 z-20 flex justify-center">
        <div className="pointer-events-auto glass-panel rounded-2xl p-3 w-full max-w-5xl flex flex-col gap-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <Sofa className="w-4 h-4 text-amber-400" />
              <span className="font-display font-bold text-sm text-white">
                Interior 3D: {b.name}
              </span>
              <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-500/20 text-emerald-300 border border-emerald-400/30">
                Confort +{totalComfort}
              </span>
              <span className="text-[11px] text-sky-300 hidden xl:inline">
                Haz clic sobre cualquier objeto 3D de la casa para que tu Baski lo use, o compra más objetos abajo.
              </span>
            </div>

            <div className="flex items-center gap-1 bg-slate-900/70 p-0.5 rounded-xl border border-slate-800 text-[11px]">
              {(
                [
                  { id: 'all', label: 'Todos (16)' },
                  { id: 'descanso', label: 'Descanso' },
                  { id: 'cocina_bano', label: 'Cocina/Baño' },
                  { id: 'ocio', label: 'Ocio' },
                  { id: 'lujo', label: 'Lujo/Fit' },
                ] as const
              ).map((c) => (
                <button
                  key={c.id}
                  onClick={() => setFurnTab(c.id)}
                  className={`px-2 py-0.5 rounded-lg font-semibold cursor-pointer ${
                    furnTab === c.id ? 'bg-amber-400 text-slate-950' : 'text-slate-300 hover:text-white'
                  }`}
                >
                  {c.label}
                </button>
              ))}
            </div>
          </div>

          <div className="flex gap-2 overflow-x-auto pb-1">
            {visibleFurniture.map((item) => {
              const active = furnitureToolType === item.type;
              return (
                <div
                  key={item.type}
                  className={`shrink-0 w-44 rounded-xl p-2 border transition flex flex-col justify-between gap-1.5 ${
                    active
                      ? 'bg-amber-500/20 border-amber-400 shadow-lg shadow-amber-500/15'
                      : 'bg-slate-900/75 border-slate-700/60 hover:border-slate-500'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-1">
                      <span className="font-semibold text-xs text-white truncate">{item.name}</span>
                      <span className="text-[11px] font-bold text-emerald-400">€{item.cost}</span>
                    </div>
                    <p className="text-[10px] text-slate-400 mt-0.5 line-clamp-2">{item.description}</p>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      onClick={() => setFurnitureTool(active ? null : item.type)}
                      className={`flex-1 py-1 rounded-lg text-[10px] font-bold transition cursor-pointer ${
                        active
                          ? 'bg-amber-400 text-slate-950'
                          : 'bg-slate-800 hover:bg-slate-700 text-slate-200'
                      }`}
                    >
                      {active ? 'Clic en suelo...' : 'Elegir sitio'}
                    </button>
                    <button
                      onClick={() => buyFurniture(b.id, item.type)}
                      title="Comprar y colocar automáticamente"
                      className="px-2 py-1 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/35 text-emerald-300 text-[10px] font-bold transition cursor-pointer"
                    >
                      + Auto
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {b.furniture.length > 0 && (
            <div className="flex items-center gap-1.5 overflow-x-auto pt-1 border-t border-slate-800">
              <span className="text-[10px] uppercase tracking-wider text-slate-400 shrink-0 mr-1">
                Usar objetos ({b.furniture.length}):
              </span>
              {b.furniture.map((f) => {
                const cat = FURNITURE_CATALOG[f.type];
                return (
                  <span
                    key={f.id}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-slate-800/90 border border-slate-700/60 text-[11px] text-slate-200 shrink-0"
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
                      onClick={() => removeFurniture(b.id, f.id)}
                      title="Vender objeto (50% reembolso)"
                      className="text-slate-500 hover:text-rose-400 cursor-pointer ml-0.5"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </span>
                );
              })}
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

  return (
    <section className="pointer-events-none fixed bottom-3 left-3 right-3 z-20 flex justify-center">
      <div className="pointer-events-auto glass-panel rounded-2xl p-3 w-full max-w-5xl flex flex-col gap-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1 bg-slate-900/70 p-1 rounded-xl border border-slate-700/50">
            {TABS.map((t) => (
              <button
                key={t.id}
                onClick={() => setTab(t.id)}
                className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-semibold transition cursor-pointer ${
                  tab === t.id
                    ? 'bg-amber-400 text-slate-950'
                    : 'text-slate-300 hover:text-white hover:bg-slate-800'
                }`}
              >
                {t.icon}
                {t.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <span className="text-[11px] text-slate-300 hidden md:inline">
              Clic izquierdo en parcela verde para construir · Clic derecho o <kbd className="px-1 py-0.5 rounded bg-slate-800 text-amber-300">R</kbd> para girar
            </span>
            <button
              onClick={rotateBuildTool}
              className="flex items-center gap-1 px-2.5 py-1 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-amber-300 transition cursor-pointer"
            >
              <RotateCw className="w-3.5 h-3.5" />
              {buildRotation * 90}°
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

        <div className="flex gap-2.5 overflow-x-auto pb-1">
          {filtered.map((def) => {
            const active = buildToolType === def.typeId;
            const affordable = treasury >= def.cost;
            return (
              <button
                key={def.typeId}
                onClick={() => setBuildTool(def.typeId)}
                className={`shrink-0 w-56 text-left rounded-xl p-2.5 border transition cursor-pointer flex flex-col justify-between gap-2 ${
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
                      className={`text-xs font-extrabold ${
                        affordable ? 'text-emerald-400' : 'text-rose-400'
                      }`}
                    >
                      €{def.cost.toLocaleString('es-ES')}
                    </span>
                  </div>
                  <p className="text-[10px] text-slate-400 mt-1 line-clamp-2">{def.shortDesc}</p>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-semibold">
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
                      {def.residentCapacity} Baskis
                    </span>
                  )}
                  {def.produces && def.produces !== 'energy' && (
                    <span className="px-1.5 py-0.5 rounded bg-indigo-500/20 text-indigo-300">
                      Produce: {GOOD_META[def.produces].label.split(' ')[0]}
                    </span>
                  )}
                  {def.sells && (
                    <span className="px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300">
                      Vende: {def.sells.map((g) => GOOD_META[g].label.split(' ')[0]).join(', ')}
                    </span>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
};
