import React, { useState } from 'react';
import {
  Bed,
  Briefcase,
  ChevronDown,
  ChevronUp,
  Coffee,
  Crosshair,
  Droplets,
  Heart,
  Home,
  MessageCircle,
  ShoppingBag,
  Smile,
  Sofa,
  Sparkles,
  Utensils,
  Zap,
} from 'lucide-react';
import { useGameStore } from '../store/useGameStore';
import { BUILDING_CATALOG } from '../data/catalog';
import { SimNeeds } from '../types/game';

const NEED_CONFIG: Array<{ key: keyof SimNeeds; label: string; icon: React.ReactNode }> = [
  { key: 'energy', label: 'Energía', icon: <Zap className="w-3 h-3" /> },
  { key: 'hunger', label: 'Hambre', icon: <Utensils className="w-3 h-3" /> },
  { key: 'hygiene', label: 'Higiene', icon: <Droplets className="w-3 h-3" /> },
  { key: 'fun', label: 'Diversión', icon: <Sparkles className="w-3 h-3" /> },
  { key: 'social', label: 'Social', icon: <MessageCircle className="w-3 h-3" /> },
  { key: 'comfort', label: 'Confort', icon: <Sofa className="w-3 h-3" /> },
];

function barColor(val: number): string {
  if (val >= 65) return 'bg-emerald-400';
  if (val >= 35) return 'bg-amber-400';
  return 'bg-rose-500';
}

export const SimPanel: React.FC = () => {
  const mode = useGameStore((s) => s.mode);
  const sims = useGameStore((s) => s.sims);
  const buildings = useGameStore((s) => s.buildings);
  const selectedSimId = useGameStore((s) => s.selectedSimId);
  const selectedBuildingId = useGameStore((s) => s.selectedBuildingId);
  const followSelectedSim = useGameStore((s) => s.followSelectedSim);

  const selectSim = useGameStore((s) => s.selectSim);
  const setFollowSelectedSim = useGameStore((s) => s.setFollowSelectedSim);
  const commandSimAtBuilding = useGameStore((s) => s.commandSimAtBuilding);
  const enterInterior = useGameStore((s) => s.enterInterior);
  const toggleSimAutonomous = useGameStore((s) => s.toggleSimAutonomous);
  const openBaskiCreator = useGameStore((s) => s.openBaskiCreator);
  const setShowSocialModal = useGameStore((s) => s.setShowSocialModal);

  const [mobileExpanded, setMobileExpanded] = useState(false);

  if (mode === 'build' || mode === 'interior') return null;

  const activeSim = sims.find((s) => s.id === selectedSimId) ?? sims[0];
  if (!activeSim) return null;

  const home = buildings.find((b) => b.id === activeSim.homeBuildingId);
  const work = buildings.find((b) => b.id === activeSim.workBuildingId);
  const nearestFoodShop = buildings.find(
    (b) => b.isOpen && (b.typeId === 'bakery_cafe' || b.typeId === 'pintxos_bar' || b.typeId === 'supermarket'),
  );
  const plaza = buildings.find((b) => BUILDING_CATALOG[b.typeId].category === 'civic');

  const activeMoodDot =
    activeSim.mood >= 65 ? 'bg-emerald-400' : activeSim.mood >= 38 ? 'bg-amber-400' : 'bg-rose-500';

  const cycleNextSim = () => {
    if (sims.length <= 1) return;
    const idx = sims.findIndex((s) => s.id === activeSim.id);
    const next = sims[(idx + 1) % sims.length];
    if (next) selectSim(next.id, true);
  };

  return (
    <section
      className={`pointer-events-none fixed bottom-0 left-0 right-0 z-20 px-2 sm:px-3 safe-bottom flex justify-center ${
        selectedBuildingId ? 'max-md:hidden' : ''
      }`}
    >
      {/* MOBILE / TABLET COLLAPSED COMPACT BAR (< lg) */}
      {!mobileExpanded && (
        <div className="pointer-events-auto lg:hidden glass-panel rounded-2xl px-2.5 py-2 w-full max-w-2xl flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={cycleNextSim}
            title="Cambiar al siguiente Baski"
            className="relative shrink-0 cursor-pointer"
          >
            <div
              className="w-10 h-10 rounded-full flex items-center justify-center font-display font-bold text-xs text-white shadow-inner border-2 border-white/25"
              style={{ background: activeSim.appearance.shirtColor }}
            >
              {activeSim.name
                .split(' ')
                .map((n) => n[0])
                .join('')
                .slice(0, 2)}
            </div>
            <span className={`absolute -top-0.5 -right-0.5 w-3 h-3 rounded-full ring-2 ring-slate-950 ${activeMoodDot}`} />
          </button>

          <button
            type="button"
            onClick={() => setMobileExpanded(true)}
            className="flex-1 min-w-0 text-left cursor-pointer"
          >
            <div className="flex items-center gap-1.5">
              <span className="font-display font-bold text-xs sm:text-sm text-white truncate">
                {activeSim.name}
              </span>
              <span className="text-[10px] font-bold text-emerald-400 shrink-0">
                €{Math.round(activeSim.wallet).toLocaleString('es-ES')}
              </span>
              <span className="text-[10px] font-bold text-slate-300 shrink-0 flex items-center gap-0.5">
                <Smile className="w-3 h-3 text-emerald-400" />
                {activeSim.mood}%
              </span>
            </div>
            <div className="text-[10px] text-sky-300 truncate">{activeSim.activityLabel}</div>
            {/* Mini 6-needs strip */}
            <div className="grid grid-cols-6 gap-1 mt-1">
              {NEED_CONFIG.map(({ key }) => {
                const val = Math.round(activeSim.needs[key]);
                return (
                  <div key={key} className="h-1 rounded-full bg-slate-800 overflow-hidden">
                    <div className={`h-full rounded-full ${barColor(val)}`} style={{ width: `${val}%` }} />
                  </div>
                );
              })}
            </div>
          </button>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => setShowSocialModal(true)}
              title="Relaciones y familia"
              className="p-2 rounded-xl bg-rose-500/20 border border-rose-400/40 text-rose-200 cursor-pointer"
            >
              <Heart className="w-4 h-4" />
            </button>
            {home && (
              <button
                type="button"
                onClick={() => enterInterior(home.id)}
                title="Ver Interior 3D"
                className="p-2 rounded-xl bg-amber-500/20 border border-amber-400/40 text-amber-200 cursor-pointer"
              >
                <Home className="w-4 h-4" />
              </button>
            )}
            <button
              type="button"
              onClick={() => setMobileExpanded(true)}
              title="Expandir panel del Baski"
              className="p-2 rounded-xl bg-slate-800/90 border border-slate-700/70 text-slate-200 cursor-pointer"
            >
              <ChevronUp className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* FULL PANEL (Always shown on lg+, or expanded drawer on < lg) */}
      <div
        className={`pointer-events-auto glass-panel rounded-2xl p-3 w-full max-w-5xl flex-col lg:flex-row items-stretch lg:items-center gap-2.5 lg:gap-3 ${
          mobileExpanded ? 'flex max-h-[62dvh] overflow-y-auto' : 'hidden lg:flex'
        }`}
      >
        {/* Mobile Drawer Collapse Header */}
        <div className="flex lg:hidden items-center justify-between pb-1 border-b border-slate-800">
          <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
            Control de Baskis ({sims.length})
          </span>
          <button
            type="button"
            onClick={() => setMobileExpanded(false)}
            className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-800 text-xs font-semibold text-slate-200 cursor-pointer"
          >
            Minimizar
            <ChevronDown className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Left: Sim Switcher Avatars */}
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1 lg:pb-0 lg:border-r lg:border-slate-700/60 lg:pr-3">
          {sims.map((sim) => {
            const selected = sim.id === activeSim.id;
            const moodDot =
              sim.mood >= 65 ? 'bg-emerald-400' : sim.mood >= 38 ? 'bg-amber-400' : 'bg-rose-500';
            return (
              <button
                key={sim.id}
                onClick={() => selectSim(sim.id, true)}
                title={`${sim.name} (${sim.roleTitle}) — Ánimo ${sim.mood}%`}
                className={`relative flex flex-col items-center gap-1 px-2 py-1.5 rounded-xl transition cursor-pointer shrink-0 ${
                  selected
                    ? 'bg-emerald-500/20 border border-emerald-400/60 shadow-md shadow-emerald-500/10'
                    : 'bg-slate-900/60 border border-slate-700/40 hover:bg-slate-800/80'
                }`}
              >
                <div
                  className="w-9 h-9 rounded-full flex items-center justify-center font-display font-bold text-xs text-white shadow-inner border-2 border-white/20"
                  style={{ background: sim.appearance.shirtColor }}
                >
                  {sim.name
                    .split(' ')
                    .map((n) => n[0])
                    .join('')
                    .slice(0, 2)}
                </div>
                <span className={`absolute top-1.5 right-1.5 w-2.5 h-2.5 rounded-full ring-2 ring-slate-950 ${moodDot}`} />
                <span className="text-[10px] font-semibold text-slate-200 max-w-[54px] truncate">
                  {sim.name.split(' ')[0]}
                </span>
              </button>
            );
          })}
        </div>

        {/* Middle: Active Sim Info + 6 Needs */}
        <div className="flex-1 min-w-0 flex flex-col gap-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 flex-wrap">
                <h3 className="font-display font-bold text-sm text-white truncate">{activeSim.name}</h3>
                <span className="px-1.5 py-0.5 rounded-full text-[10px] font-semibold bg-slate-800 text-sky-300 border border-slate-700/70">
                  {activeSim.age}a{activeSim.spouseId ? ' · 💍' : ''} · {activeSim.roleTitle}
                </span>
                <span className="text-xs font-bold text-emerald-400">
                  €{Math.round(activeSim.wallet).toLocaleString('es-ES')}
                </span>
              </div>
              <p className="text-[11px] text-slate-300 truncate mt-0.5">
                <span className="text-sky-300 font-medium">{activeSim.activityLabel}</span>
                <span className="text-slate-500 mx-1.5">•</span>
                <span className="italic text-slate-400">&ldquo;{activeSim.thought}&rdquo;</span>
              </p>
            </div>

            <div className="flex items-center gap-1.5 flex-wrap">
              <button
                onClick={() => setShowSocialModal(true)}
                title="Amistades, amores, bodas e hijos Baskis"
                className="flex items-center gap-1 px-2.5 py-1.5 lg:px-2 lg:py-1 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 border border-rose-400/40 text-rose-200 text-[11px] font-bold transition cursor-pointer"
              >
                <Heart className="w-3 h-3" />
                Relaciones
              </button>
              <button
                onClick={() => openBaskiCreator({ mode: 'edit_sim', simId: activeSim.id })}
                title="Personalizar apariencia, ropa y Txapela de este Baski en 3D"
                className="flex items-center gap-1 px-2.5 py-1.5 lg:px-2 lg:py-1 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/40 text-amber-200 text-[11px] font-bold transition cursor-pointer"
              >
                <Sparkles className="w-3 h-3" />
                Editar Baski
              </button>
              <button
                onClick={() => setFollowSelectedSim(!followSelectedSim)}
                title="Seguir cámara a este Baski"
                className={`flex items-center gap-1 px-2.5 py-1.5 lg:px-2 lg:py-1 rounded-lg text-[11px] font-semibold transition cursor-pointer ${
                  followSelectedSim
                    ? 'bg-sky-500 text-slate-950'
                    : 'bg-slate-800/80 text-slate-300 hover:bg-slate-700'
                }`}
              >
                <Crosshair className="w-3 h-3" />
                Seguir
              </button>
              <button
                onClick={() => toggleSimAutonomous(activeSim.id)}
                title="Activar o pausar la libre voluntad de este Baski"
                className={`px-2.5 py-1.5 lg:px-2 lg:py-1 rounded-lg text-[11px] font-semibold transition cursor-pointer ${
                  activeSim.autonomous
                    ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                    : 'bg-slate-800 text-slate-400 border border-slate-700'
                }`}
              >
                IA: {activeSim.autonomous ? 'ON' : 'Manual'}
              </button>
              <div className="flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-900/70 border border-slate-700/50 text-[11px] font-bold text-white">
                <Smile className="w-3.5 h-3.5 text-emerald-400" />
                {activeSim.mood}%
              </div>
            </div>
          </div>

          {/* 6 Needs Grid */}
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
            {NEED_CONFIG.map(({ key, label, icon }) => {
              const val = Math.round(activeSim.needs[key]);
              return (
                <div key={key} className="bg-slate-900/65 rounded-lg px-2 py-1 border border-slate-800 min-w-0">
                  <div className="flex items-center justify-between gap-1 text-[10px] text-slate-300 mb-1">
                    <span className="flex items-center gap-1 font-medium truncate">
                      {icon}
                      {label}
                    </span>
                    <span className="font-mono tabular-nums text-[10px] text-slate-400 shrink-0">{val}%</span>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-slate-800 overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${barColor(val)}`}
                      style={{ width: `${val}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Right: Quick Direct Life Commands */}
        <div className="grid grid-cols-2 gap-1.5 lg:w-56 shrink-0 lg:border-l lg:border-slate-700/60 lg:pl-3">
          {home && (
            <button
              onClick={() => {
                commandSimAtBuilding(activeSim.id, home.id, 'sleep');
                setMobileExpanded(false);
              }}
              className="flex items-center justify-center gap-1 px-2 py-2 lg:py-1.5 rounded-xl bg-slate-800/80 hover:bg-slate-700 text-[11px] font-semibold text-slate-200 transition cursor-pointer"
            >
              <Bed className="w-3.5 h-3.5 text-indigo-400" />
              Descansar
            </button>
          )}
          {work && (
            <button
              onClick={() => {
                commandSimAtBuilding(activeSim.id, work.id, 'work');
                setMobileExpanded(false);
              }}
              className="flex items-center justify-center gap-1 px-2 py-2 lg:py-1.5 rounded-xl bg-slate-800/80 hover:bg-slate-700 text-[11px] font-semibold text-slate-200 transition cursor-pointer"
            >
              <Briefcase className="w-3.5 h-3.5 text-sky-400" />
              Trabajar
            </button>
          )}
          {nearestFoodShop && (
            <button
              onClick={() => {
                commandSimAtBuilding(activeSim.id, nearestFoodShop.id, 'shop');
                setMobileExpanded(false);
              }}
              className="flex items-center justify-center gap-1 px-2 py-2 lg:py-1.5 rounded-xl bg-slate-800/80 hover:bg-slate-700 text-[11px] font-semibold text-slate-200 transition cursor-pointer"
            >
              <ShoppingBag className="w-3.5 h-3.5 text-amber-400" />
              Comprar
            </button>
          )}
          {plaza && (
            <button
              onClick={() => {
                commandSimAtBuilding(activeSim.id, plaza.id, 'socialize');
                setMobileExpanded(false);
              }}
              className="flex items-center justify-center gap-1 px-2 py-2 lg:py-1.5 rounded-xl bg-slate-800/80 hover:bg-slate-700 text-[11px] font-semibold text-slate-200 transition cursor-pointer"
            >
              <Coffee className="w-3.5 h-3.5 text-emerald-400" />
              Plaza
            </button>
          )}
          {home && (
            <button
              onClick={() => {
                setMobileExpanded(false);
                enterInterior(home.id);
              }}
              className="col-span-2 flex items-center justify-center gap-1.5 px-2.5 py-2 lg:py-1.5 rounded-xl bg-gradient-to-r from-amber-500/25 to-orange-500/25 hover:from-amber-500/35 hover:to-orange-500/35 border border-amber-400/40 text-[11px] font-bold text-amber-200 transition cursor-pointer"
            >
              <Home className="w-3.5 h-3.5" />
              Ver Interior y Muebles
            </button>
          )}
        </div>
      </div>
    </section>
  );
};
