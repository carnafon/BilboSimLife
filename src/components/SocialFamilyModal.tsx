import React from 'react';
import {
  Baby,
  Cake,
  Heart,
  MapPin,
  MessageCircle,
  Smile,
  Sparkles,
  Users,
  X,
} from 'lucide-react';
import { useGameStore } from '../store/useGameStore';
import { DeathCause, LifeStage, RelationshipStatus } from '../types/game';

const DEATH_CAUSE_LABEL: Record<DeathCause, string> = {
  vejez: 'Vejez natural',
  inanicion: 'Hambre extrema (inanición)',
  agotamiento: 'Agotamiento extremo',
  colapso_vital: 'Colapso por necesidades críticas',
  rayo: 'Fulminado/a por un rayo',
  meteorito: 'Impacto de meteorito',
  electrocucion: 'Descarga eléctrica doméstica',
  incendio: 'Incendio doméstico',
  accidente: 'Accidente laboral',
};

function deathCauseIcon(cause: DeathCause): string {
  if (cause === 'vejez') return '🕊️';
  if (cause === 'rayo' || cause === 'electrocucion') return '⚡';
  if (cause === 'meteorito') return '☄️';
  if (cause === 'incendio') return '🔥';
  if (cause === 'accidente') return '🏗️';
  return '💔';
}

const STAGE_LABEL: Record<LifeStage, string> = {
  child: 'Niño/a Baski',
  teen: 'Joven Baski',
  adult: 'Adulto/a',
  elder: 'Mayor',
};

const STATUS_BADGE: Record<RelationshipStatus, { label: string; cls: string }> = {
  casado: { label: '💍 Casados', cls: 'bg-amber-500/25 text-amber-200 border-amber-400/40' },
  pareja: { label: '❤️ Pareja', cls: 'bg-rose-500/25 text-rose-200 border-rose-400/40' },
  familia: { label: '👨‍👩‍👧 Familia', cls: 'bg-emerald-500/25 text-emerald-200 border-emerald-400/40' },
  mejor_amigo: { label: '⭐ Mejor Amigo', cls: 'bg-sky-500/25 text-sky-200 border-sky-400/40' },
  amigo: { label: '🤝 Amigo', cls: 'bg-indigo-500/20 text-indigo-200 border-indigo-400/30' },
  conocido: { label: 'Conocido', cls: 'bg-slate-800 text-slate-400 border-slate-700' },
};

export const SocialFamilyModal: React.FC = () => {
  const show = useGameStore((s) => s.showSocialModal);
  const setShow = useGameStore((s) => s.setShowSocialModal);
  const sims = useGameStore((s) => s.sims);
  const memorials = useGameStore((s) => s.memorials ?? []);
  const authUser = useGameStore((s) => s.authUser);
  const mpProfile = useGameStore((s) => s.mpProfile);
  const socialInteract = useGameStore((s) => s.socialInteract);
  const requestCameraFocus = useGameStore((s) => s.requestCameraFocus);

  if (!show) return null;

  const myPlayerId = authUser?.id ?? mpProfile.playerId;
  const active = sims.find((s) => s.ownerPlayerId === myPlayerId) ?? null;

  if (!active) {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 backdrop-blur-sm p-2.5 sm:p-4">
        <div className="glass-panel rounded-2xl sm:rounded-3xl w-full max-w-2xl max-h-[85dvh] flex flex-col overflow-hidden border border-slate-700/70">
          <div className="flex items-center justify-between px-4 py-3 sm:px-6 sm:py-4 border-b border-slate-700/60">
            <h2 className="font-display font-extrabold text-base sm:text-xl text-white">
              🕊️ Memorial del Poblado
            </h2>
            <button
              onClick={() => setShow(false)}
              className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
          <div className="p-4 sm:p-5 overflow-y-auto flex flex-col gap-2">
            {memorials.length === 0 ? (
              <p className="text-xs text-slate-400">Aún no ha fallecido ningún Baski en el poblado.</p>
            ) : (
              memorials.map((m) => (
                <div
                  key={m.id}
                  className="p-3 rounded-xl bg-slate-900/75 border border-slate-800 flex items-center justify-between text-xs"
                >
                  <div>
                    <div className="font-bold text-white">
                      {deathCauseIcon(m.cause)} {m.name}
                    </div>
                    <div className="text-[11px] text-slate-400">
                      {m.roleTitle} · {DEATH_CAUSE_LABEL[m.cause] ?? 'Vejez natural'}
                    </div>
                  </div>
                  <div className="text-right text-[11px] text-slate-300">
                    <div className="font-bold">{m.ageAtDeath} años</div>
                    <div className="text-slate-500">Día {m.diedOnDay}</div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    );
  }

  const activeStage: LifeStage =
    active.lifeStage ?? (active.age < 12 ? 'child' : active.age < 18 ? 'teen' : active.age >= 63 ? 'elder' : 'adult');
  const spouse = active.spouseId ? sims.find((s) => s.id === active.spouseId) : null;
  const children = sims.filter((s) => active.childrenIds?.includes(s.id) || s.parentIds?.includes(active.id));
  const parents = sims.filter((s) => active.parentIds?.includes(s.id));

  const others = sims
    .filter((s) => s.id !== active.id)
    .sort((x, y) => {
      const lx = active.socialLinks?.[x.id];
      const ly = active.socialLinks?.[y.id];
      const scoreX = (lx?.romance ?? 0) * 1.5 + (lx?.friendship ?? active.relationships[x.id] ?? 0);
      const scoreY = (ly?.romance ?? 0) * 1.5 + (ly?.friendship ?? active.relationships[y.id] ?? 0);
      return scoreY - scoreX;
    });

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 backdrop-blur-sm p-2.5 sm:p-4">
      <div className="glass-panel rounded-2xl sm:rounded-3xl w-full max-w-4xl max-h-[92dvh] flex flex-col overflow-hidden border border-slate-700/70">
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 sm:px-6 sm:py-4 border-b border-slate-700/60 gap-2">
          <div className="min-w-0">
            <h2 className="font-display font-extrabold text-base sm:text-xl text-white flex items-center gap-2">
              <Heart className="w-5 h-5 text-rose-400 shrink-0" />
              <span className="truncate">Relaciones y Familia · {active.name}</span>
            </h2>
            <p className="text-[11px] sm:text-xs text-slate-400 mt-0.5 hidden sm:block">
              Los niños crecen x3 hasta los 18 años y van en bus escolar a la escuela (9:00–16:00). Los vecinos IA también se enamoran, se casan y tienen hijos; cuida tus necesidades para evitar colapsos vitales.
            </p>
          </div>
          <button
            onClick={() => setShow(false)}
            className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Active Baski Life Stage & Family Summary */}
        <div className="px-4 py-3 sm:px-6 bg-slate-900/70 border-b border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div
              className="w-10 h-10 sm:w-11 sm:h-11 rounded-full flex items-center justify-center font-display font-extrabold text-sm text-white border-2 border-white/25 shrink-0"
              style={{ backgroundColor: active.appearance.shirtColor }}
            >
              {active.name.slice(0, 2).toUpperCase()}
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
                <span className="font-display font-bold text-sm sm:text-base text-white truncate">{active.name}</span>
                <span className="px-2 py-0.5 rounded-full text-[10px] sm:text-[11px] font-bold bg-sky-500/20 text-sky-300 flex items-center gap-1">
                  <Cake className="w-3 h-3" /> {active.age}a · {STAGE_LABEL[activeStage]}
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 mt-1 text-[11px] text-slate-300">
                <span>
                  Cónyuge:{' '}
                  <b className="text-amber-300">{spouse ? `💍 ${spouse.name}` : 'Soltero/a'}</b>
                </span>
                <span>•</span>
                <span>
                  Hijos:{' '}
                  <b className="text-pink-300">
                    {children.length > 0 ? children.map((c) => `${c.name.split(' ')[0]} (${c.age}a)`).join(', ') : 'Ninguno'}
                  </b>
                </span>
                {parents.length > 0 && (
                  <>
                    <span>•</span>
                    <span>
                      Padres: <b className="text-emerald-300">{parents.map((p) => p.name.split(' ')[0]).join(' y ')}</b>
                    </span>
                  </>
                )}
              </div>
            </div>
          </div>

          <div className="w-full sm:w-40">
            <div className="flex justify-between text-[10px] text-slate-400 mb-1">
              <span>Próximo cumpleaños</span>
              <span>{Math.round((active.ageProgress ?? 0) * 100)}%</span>
            </div>
            <div className="h-1.5 rounded-full bg-slate-800 overflow-hidden">
              <div
                className="h-full bg-amber-400 rounded-full"
                style={{ width: `${Math.round((active.ageProgress ?? 0) * 100)}%` }}
              />
            </div>
          </div>
        </div>

        {/* Relationship Cards */}
        <div className="p-3.5 sm:p-5 overflow-y-auto flex-1 grid grid-cols-1 md:grid-cols-2 gap-3">
          {others.map((other) => {
            const link = active.socialLinks?.[other.id] ?? {
              friendship: active.relationships[other.id] ?? 20,
              romance: 0,
              status: (active.relationships[other.id] ?? 0) >= 45 ? 'amigo' : 'conocido',
            };
            const oStage: LifeStage =
              other.lifeStage ?? (other.age < 12 ? 'child' : other.age < 18 ? 'teen' : other.age >= 63 ? 'elder' : 'adult');
            const otherSpouse = other.spouseId ? sims.find((s) => s.id === other.spouseId) : null;
            const otherKidsCount = sims.filter(
              (s) => other.childrenIds?.includes(s.id) || s.parentIds?.includes(other.id),
            ).length;
            const badge = STATUS_BADGE[link.status] ?? STATUS_BADGE.conocido;
            const areAdults =
              (activeStage === 'adult' || activeStage === 'elder') &&
              (oStage === 'adult' || oStage === 'elder');
            const isFamily = link.status === 'familia';
            const canRomance = areAdults && !isFamily;
            const canDate = canRomance && link.romance >= 45 && link.status !== 'pareja' && link.status !== 'casado';
            const canMarry =
              canRomance &&
              link.romance >= 72 &&
              link.status !== 'casado' &&
              !active.spouseId &&
              !other.spouseId;
            const canBaby = canRomance && (link.status === 'casado' || link.romance >= 75);

            return (
              <div
                key={other.id}
                className="rounded-2xl p-3.5 bg-slate-900/75 border border-slate-800 flex flex-col justify-between gap-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <button
                      onClick={() => {
                        requestCameraFocus(other.x, other.z, 22, 0.9);
                        setShow(false);
                      }}
                      title="Centrar cámara en este vecino (no cambia tu Baski)"
                      className="w-10 h-10 rounded-full flex items-center justify-center font-display font-bold text-xs text-white shrink-0 border-2 border-white/20 cursor-pointer hover:scale-105 transition"
                      style={{ backgroundColor: other.appearance.shirtColor }}
                    >
                      {other.name.slice(0, 2).toUpperCase()}
                    </button>
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="font-display font-bold text-sm text-white truncate">{other.name}</span>
                        <span className="text-[10px] text-slate-400 shrink-0">
                          {other.age}a{other.age < 18 ? ' (x3)' : ''}
                        </span>
                        {otherSpouse && otherSpouse.id !== active.id && (
                          <span className="px-1.5 py-0.2 rounded-full bg-amber-500/15 border border-amber-400/30 text-[9px] text-amber-200">
                            💍 {otherSpouse.name.split(' ')[0]}
                          </span>
                        )}
                        {otherKidsCount > 0 && (
                          <span className="px-1.5 py-0.2 rounded-full bg-pink-500/15 border border-pink-400/30 text-[9px] text-pink-200">
                            👶 {otherKidsCount}
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-slate-400 truncate flex items-center gap-1">
                        <MapPin className="w-3 h-3 text-sky-400 shrink-0" />
                        {other.activityLabel}
                      </div>
                    </div>
                  </div>

                  <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border shrink-0 ${badge.cls}`}>
                    {badge.label}
                  </span>
                </div>

                {/* Friendship + Romance Bars */}
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <div className="flex justify-between text-[10px] text-slate-300 mb-0.5">
                      <span className="flex items-center gap-1">
                        <Users className="w-3 h-3 text-sky-400" /> Amistad
                      </span>
                      <span className="font-mono">{Math.round(link.friendship)}%</span>
                    </div>
                    <div className="h-1.5 rounded-full bg-slate-800 overflow-hidden">
                      <div
                        className="h-full bg-sky-400 rounded-full transition-all"
                        style={{ width: `${Math.min(100, link.friendship)}%` }}
                      />
                    </div>
                  </div>

                  <div>
                    <div className="flex justify-between text-[10px] text-slate-300 mb-0.5">
                      <span className="flex items-center gap-1">
                        <Heart className="w-3 h-3 text-rose-400" /> Romance
                      </span>
                      <span className="font-mono">{Math.round(link.romance)}%</span>
                    </div>
                    <div className="h-1.5 rounded-full bg-slate-800 overflow-hidden">
                      <div
                        className="h-full bg-rose-400 rounded-full transition-all"
                        style={{ width: `${Math.min(100, link.romance)}%` }}
                      />
                    </div>
                  </div>
                </div>

                {/* Social Action Buttons */}
                <div className="flex flex-wrap gap-1.5">
                  <button
                    onClick={() => socialInteract(active.id, other.id, 'chat')}
                    className="px-2.5 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-[11px] font-semibold text-slate-200 flex items-center gap-1 cursor-pointer"
                  >
                    <MessageCircle className="w-3 h-3 text-sky-400" />
                    Charlar
                  </button>
                  <button
                    onClick={() => socialInteract(active.id, other.id, 'joke')}
                    className="px-2.5 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-[11px] font-semibold text-slate-200 flex items-center gap-1 cursor-pointer"
                  >
                    <Smile className="w-3 h-3 text-emerald-400" />
                    Broma
                  </button>

                  {canRomance && (
                    <button
                      onClick={() => socialInteract(active.id, other.id, 'flirt')}
                      className="px-2.5 py-1.5 rounded-xl bg-rose-500/20 hover:bg-rose-500/30 border border-rose-400/35 text-[11px] font-bold text-rose-200 flex items-center gap-1 cursor-pointer"
                    >
                      <Heart className="w-3 h-3" />
                      Coquetear
                    </button>
                  )}

                  {canDate && (
                    <button
                      onClick={() => socialInteract(active.id, other.id, 'date')}
                      className="px-2.5 py-1.5 rounded-xl bg-pink-500 hover:bg-pink-400 text-[11px] font-extrabold text-slate-950 flex items-center gap-1 cursor-pointer"
                    >
                      <Sparkles className="w-3 h-3" />
                      Pedir Pareja
                    </button>
                  )}

                  {canMarry && (
                    <button
                      onClick={() => socialInteract(active.id, other.id, 'marry')}
                      className="px-2.5 py-1.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-[11px] font-extrabold text-slate-950 flex items-center gap-1 cursor-pointer"
                    >
                      💍 Casarse
                    </button>
                  )}

                  {canBaby && (
                    <button
                      onClick={() => socialInteract(active.id, other.id, 'have_baby')}
                      className="px-2.5 py-1.5 rounded-xl bg-gradient-to-r from-pink-400 to-amber-300 hover:from-pink-300 hover:to-amber-200 text-[11px] font-extrabold text-slate-950 flex items-center gap-1 cursor-pointer"
                    >
                      <Baby className="w-3.5 h-3.5" />
                      Tener Hijo Baski
                    </button>
                  )}
                </div>
              </div>
            );
          })}

          {memorials.length > 0 && (
            <div className="md:col-span-2 mt-2 pt-3 border-t border-slate-800 flex flex-col gap-2">
              <div className="text-xs font-display font-bold text-slate-300 flex items-center gap-1.5">
                <span>🕊️ Memorial del Poblado ({memorials.length})</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {memorials.slice(0, 8).map((m) => (
                  <div
                    key={m.id}
                    className="px-3 py-2 rounded-xl bg-slate-900/60 border border-slate-800/90 flex items-center justify-between text-xs"
                  >
                    <div className="min-w-0">
                      <div className="font-bold text-slate-200 truncate">
                        {deathCauseIcon(m.cause)} {m.name}
                      </div>
                      <div className="text-[10px] text-slate-500 truncate">
                        {m.roleTitle} · {DEATH_CAUSE_LABEL[m.cause] ?? 'Vejez natural'}
                      </div>
                    </div>
                    <span className="text-[10px] font-mono text-slate-400 shrink-0">
                      {m.ageAtDeath}a · D{m.diedOnDay}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
