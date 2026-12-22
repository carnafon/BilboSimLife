import React, { useState } from 'react';
import {
  Award,
  Bed,
  Briefcase,
  ChevronDown,
  ChevronUp,
  Coffee,
  Crosshair,
  Droplets,
  Eye,
  Heart,
  Home,
  Layers,
  MessageCircle,
  ShoppingBag,
  Smile,
  Sofa,
  Sparkles,
  Utensils,
  Zap,
} from 'lucide-react';
import { useGameStore } from '../store/useGameStore';
import { BUILDING_CATALOG, SKILL_KEYS, SKILL_META, getSimSkillValue } from '../data/catalog';
import { BuildingVisionMode, SimNeeds } from '../types/game';

const NEED_CONFIG: Array<{ key: keyof SimNeeds; label: string; icon: React.ReactNode }> = [
  { key: 'energy', label: 'Energía', icon: <Zap className="w-3 h-3" /> },
  { key: 'hunger', label: 'Hambre', icon: <Utensils className="w-3 h-3" /> },
  { key: 'hygiene', label: 'Higiene', icon: <Droplets className="w-3 h-3" /> },
  { key: 'fun', label: 'Diversión', icon: <Sparkles className="w-3 h-3" /> },
  { key: 'social', label: 'Social', icon: <MessageCircle className="w-3 h-3" /> },
  { key: 'comfort', label: 'Confort', icon: <Sofa className="w-3 h-3" /> },
];

const VISION_OPTIONS: Array<{ id: BuildingVisionMode; label: string; title: string }> = [
  { id: 'exterior', label: 'Tejados', title: 'Mostrar tejados cerrados' },
  { id: 'auto', label: 'Auto', title: 'Abre automáticamente el interior de cualquier edificio cuando entra tu Baski' },
  { id: 'cutaway', label: 'Interiores', title: 'Ver el interior de todos los edificios del poblado' },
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
  const buildingVision = useGameStore((s) => s.buildingVision);

  const selectSim = useGameStore((s) => s.selectSim);
  const setFollowSelectedSim = useGameStore((s) => s.setFollowSelectedSim);
  const setBuildingVision = useGameStore((s) => s.setBuildingVision);
  const commandSimAtBuilding = useGameStore((s) => s.commandSimAtBuilding);
  const enterInterior = useGameStore((s) => s.enterInterior);
  const toggleSimAutonomous = useGameStore((s) => s.toggleSimAutonomous);
  const openBaskiCreator = useGameStore((s) => s.openBaskiCreator);
  const setShowSocialModal = useGameStore((s) => s.setShowSocialModal);
  const setShowSkillsModal = useGameStore((s) => s.setShowSkillsModal);

  const [mobileExpanded, setMobileExpanded] = useState(false);
  const [statTab, setStatTab] = useState<'needs' | 'skills'>('needs');

  // SimPanel is exclusively for Modo Vida (Modo Poblado renders dedicated MayorBar!)
  if (mode !== 'life') return null;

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

  const cycleVision = () => {
    const order: BuildingVisionMode[] = ['auto', 'cutaway', 'exterior'];
    setBuildingVision(order[(order.indexOf(buildingVision) + 1) % order.length]);
  };

  return (
    <section
      className={`pointer-events-none fixed bottom-0 left-0 right-0 z-20 px-2 sm:px-3 safe-bottom flex justify-center ${
        selectedBuildingId ? 'max-md:hidden' : ''
      }`}
    >
      {/* MOBILE / TABLET COLLAPSED COMPACT BAR (< lg) */}
      {!mobileExpanded && (
        <div className="pointer-events-auto lg:hidden glass-panel rounded-2xl px-2.5 py-2 w-full max-w-2xl flex items-center justify-between gap-2 border border-emerald-500/25">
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
              onClick={cycleVision}
              title={`Visión edificios: ${buildingVision}`}
              className="p-2 rounded-xl bg-sky-500/20 border border-sky-400/40 text-sky-200 cursor-pointer"
            >
              <Eye className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setShowSkillsModal(true)}
              title="Habilidades del Baski"
              className="p-2 rounded-xl bg-amber-500/20 border border-amber-400/40 text-amber-200 cursor-pointer"
            >
              <Award className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setShowSocialModal(true)}
              title="Relaciones y familia"
              className="p-2 rounded-xl bg-rose-500/20 border border-rose-400/40 text-rose-200 cursor-pointer"
            >
              <Heart className="w-4 h-4" />
            </button>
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

      {/* FULL PC & EXPANDED PANEL — Two-tier layout so ANY number of Baskis NEVER squishes stats! */}
      <div
        className={`pointer-events-auto glass-panel rounded-2xl p-2.5 sm:p-3 w-full max-w-5xl border border-emerald-500/25 flex-col gap-2.5 ${
          mobileExpanded ? 'flex max-h-[68dvh] overflow-y-auto' : 'hidden lg:flex'
        }`}
      >
        {/* Mobile Drawer Collapse Header */}
        <div className="flex lg:hidden items-center justify-between pb-1 border-b border-slate-800">
          <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-300">
            Modo Vida · Baskis ({sims.length})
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

        {/* TIER 1: Scrollable Baski Roster Ribbon + Building Vision 3-Way Toggle */}
        <div className="flex items-center justify-between gap-2.5 pb-2 border-b border-slate-700/60 min-w-0">
          <div className="flex-1 min-w-0 flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5">
            {sims.map((sim) => {
              const selected = sim.id === activeSim.id;
              const moodDot =
                sim.mood >= 65 ? 'bg-emerald-400' : sim.mood >= 38 ? 'bg-amber-400' : 'bg-rose-500';
              return (
                <button
                  key={sim.id}
                  type="button"
                  onClick={() => selectSim(sim.id, true)}
                  title={`${sim.name} (${sim.roleTitle}) — Cartera €${Math.round(sim.wallet)} · Ánimo ${sim.mood}%`}
                  className={`relative flex items-center gap-1.5 pl-1.5 pr-2.5 py-1 rounded-xl transition cursor-pointer shrink-0 border ${
                    selected
                      ? 'bg-emerald-500/20 border-emerald-400/65 shadow-md shadow-emerald-500/10'
                      : 'bg-slate-900/65 border-slate-700/45 hover:bg-slate-800/80'
                  }`}
                >
                  <div
                    className="w-6 h-6 rounded-full flex items-center justify-center font-display font-bold text-[10px] text-white shadow-inner border border-white/25 shrink-0"
                    style={{ background: sim.appearance.shirtColor }}
                  >
                    {sim.name
                      .split(' ')
                      .map((n) => n[0])
                      .join('')
                      .slice(0, 2)}
                  </div>
                  <span className="text-[11px] font-semibold text-slate-100 max-w-[74px] truncate">
                    {sim.name.split(' ')[0]}
                  </span>
                  <span className={`w-2 h-2 rounded-full shrink-0 ${moodDot}`} />
                </button>
              );
            })}
          </div>

          {/* Building Vision Cutaway Selector (always reachable while living!) */}
          <div className="flex items-center gap-1 bg-slate-900/85 p-0.5 rounded-xl border border-slate-700/60 shrink-0">
            <span className="hidden xl:flex items-center gap-1 text-[10px] font-semibold text-slate-400 px-1.5">
              <Layers className="w-3 h-3 text-sky-400" />
              Edificios:
            </span>
            {VISION_OPTIONS.map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setBuildingVision(opt.id)}
                title={opt.title}
                className={`px-2 py-1 rounded-lg text-[10px] font-bold transition cursor-pointer whitespace-nowrap ${
                  buildingVision === opt.id
                    ? 'bg-sky-500 text-slate-950 shadow'
                    : 'text-slate-300 hover:text-white hover:bg-slate-800'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {/* TIER 2: Active Baski Stats/Needs/Skills (flex-1) + Quick Life Commands (fixed right col) */}
        <div className="flex flex-col lg:flex-row items-stretch lg:items-center gap-3 min-w-0">
          {/* Left/Center: Full roomy Baski info + 6 Needs / 6 Skills toggle */}
          <div className="flex-1 min-w-0 flex flex-col gap-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <h3 className="font-display font-extrabold text-sm text-white truncate">
                    {activeSim.name}
                  </h3>
                  <span className="px-1.5 py-0.5 rounded-full text-[10px] font-semibold bg-slate-800 text-sky-300 border border-slate-700/70">
                    {activeSim.age}a{activeSim.spouseId ? ' · 💍' : ''} · {activeSim.roleTitle}
                  </span>
                  <span
                    title="Economía personal del Baski (paga sus muebles, ampliaciones e impuestos)"
                    className="px-2 py-0.5 rounded-full text-[11px] font-extrabold bg-emerald-500/15 border border-emerald-400/35 text-emerald-300"
                  >
                    Cartera €{Math.round(activeSim.wallet).toLocaleString('es-ES')}
                  </span>
                </div>
                <p className="text-[11px] text-slate-300 truncate mt-0.5">
                  <span className="text-sky-300 font-medium">{activeSim.activityLabel}</span>
                  <span className="text-slate-500 mx-1.5">•</span>
                  <span className="italic text-slate-400">&ldquo;{activeSim.thought}&rdquo;</span>
                </p>
              </div>

              <div className="flex items-center gap-1 flex-wrap shrink-0">
                {/* Inline Needs vs Skills pill */}
                <div className="flex items-center bg-slate-900/80 p-0.5 rounded-lg border border-slate-700/60 mr-0.5">
                  <button
                    type="button"
                    onClick={() => setStatTab('needs')}
                    className={`px-2 py-1 rounded-md text-[10px] font-bold cursor-pointer transition ${
                      statTab === 'needs' ? 'bg-emerald-500 text-slate-950' : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    Necesidades
                  </button>
                  <button
                    type="button"
                    onClick={() => setStatTab('skills')}
                    className={`px-2 py-1 rounded-md text-[10px] font-bold cursor-pointer transition ${
                      statTab === 'skills' ? 'bg-amber-400 text-slate-950' : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    Habilidades
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => setShowSkillsModal(true)}
                  title="Ver detalles y bonificaciones de las 6 habilidades"
                  className="flex items-center gap-1 px-2 py-1 rounded-lg bg-indigo-500/20 hover:bg-indigo-500/30 border border-indigo-400/40 text-indigo-200 text-[11px] font-bold transition cursor-pointer"
                >
                  <Award className="w-3 h-3" />
                  <span className="hidden xl:inline">Progreso</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowSocialModal(true)}
                  title="Amistades, amores, bodas e hijos Baskis"
                  className="flex items-center gap-1 px-2 py-1 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 border border-rose-400/40 text-rose-200 text-[11px] font-bold transition cursor-pointer"
                >
                  <Heart className="w-3 h-3" />
                  Relaciones
                </button>
                <button
                  type="button"
                  onClick={() => openBaskiCreator({ mode: 'edit_sim', simId: activeSim.id })}
                  title="Personalizar apariencia, ropa y Txapela en 3D"
                  className="flex items-center gap-1 px-2 py-1 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/40 text-amber-200 text-[11px] font-bold transition cursor-pointer"
                >
                  <Sparkles className="w-3 h-3" />
                  Editar
                </button>
                <button
                  type="button"
                  onClick={() => setFollowSelectedSim(!followSelectedSim)}
                  title="Seguir cámara a este Baski"
                  className={`flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-semibold transition cursor-pointer ${
                    followSelectedSim
                      ? 'bg-sky-500 text-slate-950'
                      : 'bg-slate-800/80 text-slate-300 hover:bg-slate-700'
                  }`}
                >
                  <Crosshair className="w-3 h-3" />
                  Seguir
                </button>
                <button
                  type="button"
                  onClick={() => toggleSimAutonomous(activeSim.id)}
                  title="Activar o pausar la libre voluntad de este Baski"
                  className={`px-2 py-1 rounded-lg text-[11px] font-semibold transition cursor-pointer ${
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

            {/* 6 Needs OR 6 Skills Grid */}
            {statTab === 'needs' ? (
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-1.5">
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
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-1.5">
                {SKILL_KEYS.map((key) => {
                  const meta = SKILL_META[key];
                  const val = getSimSkillValue(activeSim.skills, key);
                  const lvl = Math.floor(val);
                  const pct = Math.min(100, Math.round((val / 10) * 100));
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setShowSkillsModal(true)}
                      title={`${meta.label} Nv.${lvl}/10 — Entrena con: ${meta.trainedBy}`}
                      className="text-left bg-slate-900/75 hover:bg-slate-800/80 rounded-lg px-2 py-1 border border-slate-800 min-w-0 cursor-pointer transition"
                    >
                      <div className="flex items-center justify-between gap-1 text-[10px] text-slate-200 mb-1">
                        <span className="truncate font-semibold">
                          {meta.icon} {meta.label}
                        </span>
                        <span className="font-mono font-bold text-[10px] shrink-0" style={{ color: meta.color }}>
                          Nv.{lvl}
                        </span>
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-slate-800 overflow-hidden">
                        <div
                          className="h-full rounded-full transition-all duration-300"
                          style={{ width: `${pct}%`, backgroundColor: meta.color }}
                        />
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Right: Quick Direct Life Commands */}
          <div className="grid grid-cols-2 gap-1.5 lg:w-56 shrink-0 lg:border-l lg:border-slate-700/60 lg:pl-3">
            {home && (
              <button
                type="button"
                onClick={() => {
                  commandSimAtBuilding(activeSim.id, home.id, 'sleep');
                  setMobileExpanded(false);
                }}
                className="flex items-center justify-center gap-1 px-2 py-1.5 rounded-xl bg-slate-800/80 hover:bg-slate-700 text-[11px] font-semibold text-slate-200 transition cursor-pointer"
              >
                <Bed className="w-3.5 h-3.5 text-indigo-400" />
                Descansar
              </button>
            )}
            {work && (
              <button
                type="button"
                onClick={() => {
                  commandSimAtBuilding(activeSim.id, work.id, 'work');
                  setMobileExpanded(false);
                }}
                className="flex items-center justify-center gap-1 px-2 py-1.5 rounded-xl bg-slate-800/80 hover:bg-slate-700 text-[11px] font-semibold text-slate-200 transition cursor-pointer"
              >
                <Briefcase className="w-3.5 h-3.5 text-sky-400" />
                Trabajar
              </button>
            )}
            {nearestFoodShop && (
              <button
                type="button"
                onClick={() => {
                  commandSimAtBuilding(activeSim.id, nearestFoodShop.id, 'shop');
                  setMobileExpanded(false);
                }}
                className="flex items-center justify-center gap-1 px-2 py-1.5 rounded-xl bg-slate-800/80 hover:bg-slate-700 text-[11px] font-semibold text-slate-200 transition cursor-pointer"
              >
                <ShoppingBag className="w-3.5 h-3.5 text-amber-400" />
                Comprar
              </button>
            )}
            {plaza && (
              <button
                type="button"
                onClick={() => {
                  commandSimAtBuilding(activeSim.id, plaza.id, 'socialize');
                  setMobileExpanded(false);
                }}
                className="flex items-center justify-center gap-1 px-2 py-1.5 rounded-xl bg-slate-800/80 hover:bg-slate-700 text-[11px] font-semibold text-slate-200 transition cursor-pointer"
              >
                <Coffee className="w-3.5 h-3.5 text-emerald-400" />
                Plaza
              </button>
            )}
            {home && (
              <button
                type="button"
                onClick={() => {
                  setMobileExpanded(false);
                  enterInterior(home.id);
                }}
                className="col-span-2 flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-gradient-to-r from-amber-500/25 to-orange-500/25 hover:from-amber-500/35 hover:to-orange-500/35 border border-amber-400/40 text-[11px] font-bold text-amber-200 transition cursor-pointer"
              >
                <Home className="w-3.5 h-3.5" />
                Amueblar y Ampliar Casa
              </button>
            )}
          </div>
        </div>
      </div>
    </section>
  );
};
