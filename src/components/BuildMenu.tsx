import React, { useState } from 'react';
import {
  Building2,
  Factory,
  Home,
  RotateCw,
  ShoppingBag,
  Sofa,
  Trash2,
  Trees,
  X,
  Zap,
} from 'lucide-react';
import { BUILDING_LIST, FURNITURE_CATALOG, FURNITURE_LIST, GOOD_META } from '../data/catalog';
import { useGameStore } from '../store/useGameStore';
import { BuildingCategory } from '../types/game';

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

  const setBuildTool = useGameStore((s) => s.setBuildTool);
  const rotateBuildTool = useGameStore((s) => s.rotateBuildTool);
  const setMode = useGameStore((s) => s.setMode);
  const setFurnitureTool = useGameStore((s) => s.setFurnitureTool);
  const buyFurniture = useGameStore((s) => s.buyFurniture);
  const removeFurniture = useGameStore((s) => s.removeFurniture);

  const [tab, setTab] = useState<BuildingCategory>('residential');

  // INTERIOR FURNITURE DECORATOR BAR
  if (mode === 'interior' && interiorBuildingId) {
    const home = buildings.find((b) => b.id === interiorBuildingId);
    if (!home) return null;
    const totalComfort = home.furniture.reduce(
      (sum, f) => sum + FURNITURE_CATALOG[f.type].comfortBonus,
      0,
    );

    return (
      <section className="pointer-events-none fixed bottom-3 left-3 right-3 z-20 flex justify-center">
        <div className="pointer-events-auto glass-panel rounded-2xl p-3 w-full max-w-5xl flex flex-col gap-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Sofa className="w-4 h-4 text-amber-400" />
              <span className="font-display font-bold text-sm text-white">
                Interior 3D: {home.name}
              </span>
              <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-500/20 text-emerald-300 border border-emerald-400/30">
                Confort +{totalComfort}
              </span>
              <span className="text-xs text-slate-400 hidden md:inline">
                Pulsa un mueble y haz clic en el suelo de la casa para colocarlo, o usa &ldquo;+ Auto&rdquo;.
              </span>
            </div>
            <div className="flex items-center gap-2 text-xs text-slate-300">
              <span>{home.furniture.length} muebles instalados</span>
            </div>
          </div>

          <div className="flex gap-2 overflow-x-auto pb-1">
            {FURNITURE_LIST.map((item) => {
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
                      onClick={() => buyFurniture(home.id, item.type)}
                      title="Colocar automáticamente en un hueco libre"
                      className="px-2 py-1 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/35 text-emerald-300 text-[10px] font-bold transition cursor-pointer"
                    >
                      + Auto
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {home.furniture.length > 0 && (
            <div className="flex items-center gap-1.5 overflow-x-auto pt-1 border-t border-slate-800">
              <span className="text-[10px] uppercase tracking-wider text-slate-400 shrink-0 mr-1">
                En esta casa:
              </span>
              {home.furniture.map((f) => (
                <span
                  key={f.id}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-slate-800/80 text-[11px] text-slate-200 shrink-0"
                >
                  {FURNITURE_CATALOG[f.type].name.split(' ')[0]}
                  <button
                    onClick={() => removeFurniture(home.id, f.id)}
                    title="Vender mueble (50% reembolso)"
                    className="text-slate-400 hover:text-rose-400 cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </span>
              ))}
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
