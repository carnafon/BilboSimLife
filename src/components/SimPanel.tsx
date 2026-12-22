import React, { useState } from 'react';
import {
  AlertTriangle,
  Award,
  Bed,
  Briefcase,
  Cake,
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
  PawPrint,
  ShoppingBag,
  Smile,
  Sofa,
  Sparkles,
  Trophy,
  UserPlus,
  Users,
  Utensils,
  Zap,
} from 'lucide-react';
import { useGameStore } from '../store/useGameStore';
import { BUILDING_CATALOG, SKILL_KEYS, SKILL_META, getSimSkillValue } from '../data/catalog';
import { countClaimableMilestones } from '../data/aspirations';
import { BuildingVisionMode, DeathCause, LifeStage, SimNeeds } from '../types/game';
import { HorizontalScroller } from './HorizontalScroller';

const DEATH_CAUSE_PHRASE: Record<DeathCause, string> = {
  vejez: 'descansó en paz por vejez',
  inanicion: 'falleció por hambre extrema',
  agotamiento: 'falleció por agotamiento extremo',
  colapso_vital: 'falleció por abandono de necesidades críticas',
  rayo: 'fue fulminado/a por un rayo en plena tormenta',
  meteorito: 'falleció por el impacto de un meteorito',
  electrocucion: 'falleció por una descarga eléctrica doméstica',
  incendio: 'falleció en un incendio doméstico',
  accidente: 'falleció en un accidente laboral',
};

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

const STAGE_BADGE: Record<LifeStage, string> = {
  child: 'Niño/a',
  teen: 'Joven',
  adult: 'Adulto/a',
  elder: 'Mayor',
};

function barColor(val: number): string {
  if (val >= 65) return 'bg-emerald-400';
  if (val >= 35) return 'bg-amber-400';
  return 'bg-rose-500';
}

export const SimPanel: React.FC = () => {
  const mode = useGameStore((s) => s.mode);
  const sims = useGameStore((s) => s.sims);
  const buildings = useGameStore((s) => s.buildings);
  const memorials = useGameStore((s) => s.memorials ?? []);
  const authUser = useGameStore((s) => s.authUser);
  const mpProfile = useGameStore((s) => s.mpProfile);
  const selectedBuildingId = useGameStore((s) => s.selectedBuildingId);
  const followSelectedSim = useGameStore((s) => s.followSelectedSim);
  const buildingVision = useGameStore((s) => s.buildingVision);

  const selectSim = useGameStore((s) => s.selectSim);
  const requestCameraFocus = useGameStore((s) => s.requestCameraFocus);
  const setFollowSelectedSim = useGameStore((s) => s.setFollowSelectedSim);
  const setBuildingVision = useGameStore((s) => s.setBuildingVision);
  const commandSimAtBuilding = useGameStore((s) => s.commandSimAtBuilding);
  const enterInterior = useGameStore((s) => s.enterInterior);
  const toggleSimAutonomous = useGameStore((s) => s.toggleSimAutonomous);
  const openBaskiCreator = useGameStore((s) => s.openBaskiCreator);
  const setShowSocialModal = useGameStore((s) => s.setShowSocialModal);
  const setShowSkillsModal = useGameStore((s) => s.setShowSkillsModal);
  const setShowAspirationsModal = useGameStore((s) => s.setShowAspirationsModal);
  const setShowLifestyleModal = useGameStore((s) => s.setShowLifestyleModal);
  const visitHospital = useGameStore((s) => s.visitHospital);

  const [mobileExpanded, setMobileExpanded] = useState(false);
  const [statTab, setStatTab] = useState<'needs' | 'skills'>('needs');

  // SimPanel is exclusively for Modo Vida (Modo Poblado renders dedicated MayorBar!)
  if (mode !== 'life') return null;

  const myPlayerId = authUser?.id ?? mpProfile.playerId;
  // Strict single-Baski control: only YOUR owned Baski is controllable!
  const activeSim = sims.find((s) => s.ownerPlayerId === myPlayerId) ?? null;

  // If the player's Baski passed away of old age without a living heir -> show respectful Memorial + New Baski button!
  if (!activeSim) {
    const lastOwnedMemorial = memorials.find((m) => m.ownerPlayerId === myPlayerId) ?? memorials[0];
    return (
      <section className="pointer-events-none fixed bottom-0 left-0 right-0 z-20 px-2 sm:px-3 safe-bottom flex justify-center">
        <div className="pointer-events-auto glass-panel rounded-2xl p-4 w-full max-w-2xl border border-slate-600/60 shadow-2xl flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="text-center sm:text-left">
            <div className="font-display font-extrabold text-sm sm:text-base text-white">
              {lastOwnedMemorial?.cause && lastOwnedMemorial.cause !== 'vejez' ? '💔' : '🕊️'}{' '}
              {lastOwnedMemorial
                ? `${lastOwnedMemorial.name} ${DEATH_CAUSE_PHRASE[lastOwnedMemorial.cause] ?? 'falleció'} (${lastOwnedMemorial.ageAtDeath} años)`
                : 'Aún no tienes un Baski activo'}
            </div>
            <p className="text-xs text-slate-300 mt-0.5">
              Crea un nuevo Baski personalizado en 3D para comenzar una nueva vida desde <b>Nivel 0</b> en todas las habilidades.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {memorials.length > 0 && (
              <button
                type="button"
                onClick={() => setShowSocialModal(true)}
                className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-xs font-bold text-slate-200 cursor-pointer"
              >
                Memorial ({memorials.length})
              </button>
            )}
            <button
              type="button"
              onClick={() => openBaskiCreator({ mode: 'account' })}
              className="flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-amber-400 to-emerald-400 hover:from-amber-300 hover:to-emerald-300 text-slate-950 text-xs font-extrabold cursor-pointer shadow-lg"
            >
              <UserPlus className="w-4 h-4" />
              Crear Nuevo Baski
            </button>
          </div>
        </div>
      </section>
    );
  }

  const neighbors = sims.filter((s) => s.id !== activeSim.id);
  const home = buildings.find((b) => b.id === activeSim.homeBuildingId);
  const work = buildings.find((b) => b.id === activeSim.workBuildingId);
  const nearestFoodShop = buildings.find(
    (b) => b.isOpen && (b.typeId === 'bakery_cafe' || b.typeId === 'pintxos_bar' || b.typeId === 'supermarket'),
  );
  const plaza = buildings.find((b) => BUILDING_CATALOG[b.typeId].category === 'civic');

  const activeStage: LifeStage =
    activeSim.lifeStage ??
    (activeSim.age < 12 ? 'child' : activeSim.age < 18 ? 'teen' : activeSim.age >= 63 ? 'elder' : 'adult');
  const activeMoodDot =
    activeSim.mood >= 65 ? 'bg-emerald-400' : activeSim.mood >= 38 ? 'bg-amber-400' : 'bg-rose-500';
  const birthdayPct = Math.min(100, Math.round((activeSim.ageProgress ?? 0) * 100));
  const claimableCount = countClaimableMilestones(activeSim, { buildings, sims });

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
            onClick={() => selectSim(activeSim.id, true)}
            title="Centrar cámara en tu Baski"
            className="relative shrink-0 cursor-pointer"
          >
            <div
              className="w-10 h-10 rounded-full flex items-center justify-center font-display font-bold text-xs text-white shadow-inner border-2 border-emerald-400/70"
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
              <span className="text-[10px] font-semibold text-sky-300 shrink-0">{activeSim.age}a</span>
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
              onClick={() => setShowAspirationsModal(true)}
              title="Metas de vida y recompensas (€)"
              className={`relative p-2 rounded-xl border cursor-pointer ${
                claimableCount > 0
                  ? 'bg-amber-400/25 border-amber-400 text-amber-200 animate-pulse'
                  : 'bg-amber-500/20 border-amber-400/40 text-amber-200'
              }`}
            >
              <Trophy className="w-4 h-4" />
              {claimableCount > 0 && (
                <span className="absolute -top-1 -right-1 px-1 min-w-[16px] h-4 rounded-full bg-amber-400 text-slate-950 text-[9px] font-black flex items-center justify-center">
                  {claimableCount}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => setShowSkillsModal(true)}
              title="Habilidades de tu Baski"
              className="p-2 rounded-xl bg-amber-500/20 border border-amber-400/40 text-amber-200 cursor-pointer"
            >
              <Award className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setShowLifestyleModal(true)}
              title="Mascotas, Vehículos, Metro Bilbao, Fiestas y Salud"
              className="p-2 rounded-xl bg-fuchsia-500/20 border border-fuchsia-400/40 text-fuchsia-200 cursor-pointer"
            >
              <PawPrint className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setShowSocialModal(true)}
              title="Relaciones, familia y memorial"
              className="p-2 rounded-xl bg-rose-500/20 border border-rose-400/40 text-rose-200 cursor-pointer"
            >
              <Heart className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setMobileExpanded(true)}
              title="Expandir panel de tu Baski"
              className="p-2 rounded-xl bg-slate-800/90 border border-slate-700/70 text-slate-200 cursor-pointer"
            >
              <ChevronUp className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* FULL PC & EXPANDED PANEL — Strict Single-Baski Control + Read-Only Neighbors Strip */}
      <div
        className={`pointer-events-auto glass-panel rounded-2xl p-2.5 sm:p-3 w-full max-w-5xl border border-emerald-500/25 flex-col gap-2.5 ${
          mobileExpanded ? 'flex max-h-[68dvh] overflow-y-auto' : 'hidden lg:flex'
        }`}
      >
        {/* Mobile Drawer Collapse Header */}
        <div className="flex lg:hidden items-center justify-between pb-1 border-b border-slate-800">
          <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-300">
            Modo Vida · Tu Baski ({activeSim.name})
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

        {/* TIER 1: Your Controlled Baski Badge + Scrollable Neighbors Camera Peek + Building Vision */}
        <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-700/60 min-w-0">
          {/* Your Personal Baski (Locked Control) */}
          <button
            type="button"
            onClick={() => selectSim(activeSim.id, true)}
            title={`Tu Baski: ${activeSim.name} (${activeSim.age}a) — Clic para centrar cámara`}
            className="flex items-center gap-1.5 pl-1.5 pr-2.5 py-1 rounded-xl bg-emerald-500/20 border border-emerald-400/65 shadow-md shadow-emerald-500/10 cursor-pointer shrink-0"
          >
            <div
              className="w-6 h-6 rounded-full flex items-center justify-center font-display font-bold text-[10px] text-white shadow-inner border border-white/30 shrink-0"
              style={{ background: activeSim.appearance.shirtColor }}
            >
              {activeSim.name
                .split(' ')
                .map((n) => n[0])
                .join('')
                .slice(0, 2)}
            </div>
            <span className="text-[11px] font-extrabold text-emerald-200 whitespace-nowrap">
              Tu Baski: {activeSim.name.split(' ')[0]}
            </span>
            <span className={`w-2 h-2 rounded-full shrink-0 ${activeMoodDot}`} />
          </button>

          <span className="h-5 w-px bg-slate-700/70 shrink-0" />

          {/* Neighbors (Scrollable on PC with arrows + wheel + thin scrollbar) */}
          <HorizontalScroller
            className="flex-1 min-w-0"
            compact
            scrollStep={240}
            depsKey={neighbors.length}
            contentClassName="flex items-center gap-1.5 py-0.5"
            ariaLabel="Lista de vecinos"
          >
            <span className="text-[10px] font-semibold text-slate-400 flex items-center gap-1 shrink-0">
              <Users className="w-3 h-3 text-slate-400" />
              Vecinos ({neighbors.length}):
            </span>
            {neighbors.map((sim) => (
              <button
                key={sim.id}
                type="button"
                onClick={() => requestCameraFocus(sim.x, sim.z, 22, 0.9)}
                title={`${sim.name} (${sim.age}a · ${sim.roleTitle}) — Vecino autónomo (clic para mirar dónde está)`}
                className="flex items-center gap-1.5 pl-1 pr-2 py-0.5 rounded-xl bg-slate-900/60 hover:bg-slate-800/80 border border-slate-700/45 transition cursor-pointer shrink-0 opacity-85 hover:opacity-100"
              >
                <div
                  className="w-5 h-5 rounded-full flex items-center justify-center font-display font-bold text-[9px] text-white border border-white/20 shrink-0"
                  style={{ background: sim.appearance.shirtColor }}
                >
                  {sim.name
                    .split(' ')
                    .map((n) => n[0])
                    .join('')
                    .slice(0, 2)}
                </div>
                <span className="text-[10px] font-medium text-slate-300 max-w-[64px] truncate">
                  {sim.name.split(' ')[0]}
                </span>
                <span className="text-[9px] text-slate-500 font-mono">{sim.age}a</span>
              </button>
            ))}
          </HorizontalScroller>

          {/* Building Vision Cutaway Selector */}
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

        {/* TIER 2: Active Baski Stats/Needs/Skills + Quick Life Commands */}
        <div className="flex flex-col lg:flex-row items-stretch lg:items-center gap-2.5 min-w-0">
          <div className="flex-1 min-w-0 flex flex-col gap-1.5">
            <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1.5">
              <div className="min-w-[230px] flex-1">
                <div className="flex items-center gap-1.5 flex-wrap">
                  <h3 className="font-display font-extrabold text-sm text-white whitespace-nowrap">
                    {activeSim.name}
                  </h3>
                  <span
                    title={`Etapa: ${STAGE_BADGE[activeStage]} · Progreso al próximo cumpleaños: ${birthdayPct}%`}
                    className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-full text-[10px] font-semibold bg-slate-800 text-sky-300 border border-slate-700/70 whitespace-nowrap"
                  >
                    <Cake className="w-2.5 h-2.5 text-amber-300" />
                    {activeSim.age}a ({STAGE_BADGE[activeStage]}{activeSim.age < 18 ? ' · x3' : ''}){activeSim.spouseId ? ' · 💍' : ''}
                  </span>
                  <span className="hidden 2xl:inline text-[11px] text-slate-400 truncate max-w-[150px]">
                    {activeSim.roleTitle}
                  </span>
                  <span
                    title="Economía personal de tu Baski (paga muebles, ampliaciones e impuestos)"
                    className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-emerald-500/15 border border-emerald-400/35 text-emerald-300 whitespace-nowrap"
                  >
                    €{Math.round(activeSim.wallet).toLocaleString('es-ES')}
                  </span>
                </div>
                <p className="text-[11px] text-slate-300 truncate mt-0.5">
                  <span className="text-sky-300 font-medium">{activeSim.activityLabel}</span>
                  <span className="text-slate-500 mx-1.5">•</span>
                  <span className="italic text-slate-400">&ldquo;{activeSim.thought}&rdquo;</span>
                </p>
              </div>

              <div className="flex items-center gap-1 flex-wrap shrink-0">
                <div className="flex items-center bg-slate-900/80 p-0.5 rounded-lg border border-slate-700/60">
                  <button
                    type="button"
                    onClick={() => setStatTab('needs')}
                    className={`px-1.5 py-0.5 rounded-md text-[10px] font-bold cursor-pointer transition ${
                      statTab === 'needs' ? 'bg-emerald-500 text-slate-950' : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    Necesidades
                  </button>
                  <button
                    type="button"
                    onClick={() => setStatTab('skills')}
                    className={`px-1.5 py-0.5 rounded-md text-[10px] font-bold cursor-pointer transition ${
                      statTab === 'skills' ? 'bg-amber-400 text-slate-950' : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    Habilidades
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => setShowAspirationsModal(true)}
                  title="Metas de vida, ascensos profesionales y recompensas en €"
                  className={`relative flex items-center gap-1 px-1.5 py-1 rounded-lg border text-[10px] font-bold transition cursor-pointer whitespace-nowrap ${
                    claimableCount > 0
                      ? 'bg-amber-400 hover:bg-amber-300 border-amber-300 text-slate-950 shadow-md shadow-amber-500/25'
                      : 'bg-amber-500/20 hover:bg-amber-500/30 border-amber-400/40 text-amber-200'
                  }`}
                >
                  <Trophy className="w-3 h-3" />
                  <span>Metas</span>
                  {claimableCount > 0 && (
                    <span className="px-1 rounded-full bg-slate-950 text-amber-300 text-[9px] font-extrabold">
                      +{claimableCount}
                    </span>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => setShowSkillsModal(true)}
                  title="Ver detalles y bonificaciones de tus 10 habilidades"
                  className="flex items-center gap-1 px-1.5 py-1 rounded-lg bg-indigo-500/20 hover:bg-indigo-500/30 border border-indigo-400/40 text-indigo-200 text-[10px] font-bold transition cursor-pointer whitespace-nowrap"
                >
                  <Award className="w-3 h-3" />
                  <span className="hidden 2xl:inline">Progreso</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowLifestyleModal(true)}
                  title="Mascotas 3D, Bicicleta/Moto/EV, Metro Bilbao, Fiestas en casa y Hospital"
                  className="flex items-center gap-1 px-1.5 py-1 rounded-lg bg-fuchsia-500/20 hover:bg-fuchsia-500/30 border border-fuchsia-400/45 text-fuchsia-200 text-[10px] font-bold transition cursor-pointer whitespace-nowrap"
                >
                  <PawPrint className="w-3 h-3" />
                  <span>Vida+</span>
                </button>
                <button
                  type="button"
                  onClick={() => setShowSocialModal(true)}
                  title="Amistades, amores, bodas, hijos y Memorial"
                  className="flex items-center gap-1 px-1.5 py-1 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 border border-rose-400/40 text-rose-200 text-[10px] font-bold transition cursor-pointer whitespace-nowrap"
                >
                  <Heart className="w-3 h-3" />
                  <span>Social</span>
                </button>
                <button
                  type="button"
                  onClick={() => openBaskiCreator({ mode: 'edit_sim', simId: activeSim.id })}
                  title="Personalizar apariencia, ropa y Txapela de tu Baski en 3D"
                  className="flex items-center gap-1 px-1.5 py-1 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/40 text-amber-200 text-[10px] font-bold transition cursor-pointer whitespace-nowrap"
                >
                  <Sparkles className="w-3 h-3" />
                  <span>Editar</span>
                </button>
                <button
                  type="button"
                  onClick={() => setFollowSelectedSim(!followSelectedSim)}
                  title="Seguir cámara a tu Baski"
                  className={`flex items-center gap-1 px-1.5 py-1 rounded-lg text-[10px] font-semibold transition cursor-pointer whitespace-nowrap ${
                    followSelectedSim
                      ? 'bg-sky-500 text-slate-950'
                      : 'bg-slate-800/80 text-slate-300 hover:bg-slate-700'
                  }`}
                >
                  <Crosshair className="w-3 h-3" />
                  <span className="hidden xl:inline">Seguir</span>
                </button>
                <button
                  type="button"
                  onClick={() => toggleSimAutonomous(activeSim.id)}
                  title="Activar o pausar la libre voluntad de tu Baski"
                  className={`px-1.5 py-1 rounded-lg text-[10px] font-semibold transition cursor-pointer whitespace-nowrap ${
                    activeSim.autonomous
                      ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/30'
                      : 'bg-slate-800 text-slate-400 border border-slate-700'
                  }`}
                >
                  IA:{activeSim.autonomous ? 'ON' : 'Man'}
                </button>
                <div className="flex items-center gap-1 px-1.5 py-1 rounded-lg bg-slate-900/70 border border-slate-700/50 text-[10px] font-bold text-white whitespace-nowrap">
                  <Smile className="w-3 h-3 text-emerald-400" />
                  {activeSim.mood}%
                </div>
              </div>
            </div>

            {activeSim.illness && (
              <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl bg-rose-500/20 border border-rose-400/50 text-rose-100 text-[11px] font-bold">
                <span className="truncate">🤒 {activeSim.illness.name} — Drena energía hasta curarse</span>
                <button
                  type="button"
                  onClick={() => visitHospital(activeSim.id)}
                  className="px-2.5 py-0.5 rounded-lg bg-rose-500 hover:bg-rose-400 text-white text-[10px] font-extrabold cursor-pointer shrink-0"
                >
                  🏥 Hospital (€45)
                </button>
              </div>
            )}

            {activeSim.vitalDanger && (
              <div className="flex items-center gap-2 px-2.5 py-1.5 rounded-xl bg-rose-500/20 border border-rose-500/60 text-rose-200 text-[11px] font-bold animate-pulse">
                <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0" />
                <span className="truncate">
                  {activeSim.vitalDanger === 'hunger'
                    ? '¡PELIGRO VITAL! Hambre crítica: come en casa o en una tienda antes de morir de inanición.'
                    : activeSim.vitalDanger === 'energy'
                      ? '¡PELIGRO VITAL! Agotamiento extremo: envía a tu Baski a dormir cuanto antes.'
                      : '¡PELIGRO VITAL! Varias necesidades están en nivel crítico: atiende a tu Baski ya.'}
                </span>
              </div>
            )}

            {statTab === 'needs' ? (
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-1.5">
                {NEED_CONFIG.map(({ key, label, icon }) => {
                  const val = Math.round(activeSim.needs[key]);
                  const isCrit = val <= 12;
                  return (
                    <div
                      key={key}
                      className={`bg-slate-900/65 rounded-lg px-2 py-1 border min-w-0 ${
                        isCrit ? 'border-rose-500/80 ring-1 ring-rose-500/50 animate-pulse' : 'border-slate-800'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1 text-[10px] text-slate-300 mb-1">
                        <span className={`flex items-center gap-1 font-medium truncate ${isCrit ? 'text-rose-300 font-bold' : ''}`}>
                          {icon}
                          {label}
                        </span>
                        <span className={`font-mono tabular-nums text-[10px] shrink-0 ${isCrit ? 'text-rose-400 font-bold' : 'text-slate-400'}`}>
                          {val}%
                        </span>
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
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-1">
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
