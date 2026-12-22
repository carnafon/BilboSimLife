import React from 'react';
import { Award, Sparkles, X } from 'lucide-react';
import { SKILL_KEYS, SKILL_META, getSimSkillValue } from '../data/catalog';
import { useGameStore } from '../store/useGameStore';
import { SkillKey } from '../types/game';

function getSkillBonusSummary(key: SkillKey, level: number): string {
  switch (key) {
    case 'logic':
      return `+${Math.round(level * 3.5)}% velocidad aprendizaje y bonus docencia`;
    case 'fitness':
      return `-${Math.min(35, Math.round(level * 3.5))}% pérdida diaria de energía`;
    case 'mechanics':
      return `+${Math.round(level * 7)}% salario industrial · Inventos €${42 + Math.round(level * 9)}`;
    case 'culinary':
      return `+${Math.round(level * 6)}% saciedad en comidas caseras`;
    case 'charisma':
      return `+${Math.round(level * 12)}% avance en amistades y romances`;
    case 'commerce':
      return `+${Math.round(level * 7)}% salario en comercios y logística`;
    case 'creativity':
      return `Cuadros €${50 + Math.round(level * 14)} · +${Math.round(level * 7)}% salario creativo`;
    case 'music':
      return `Propinas tocando €${32 + Math.round(level * 11)} · +Diversión y ocio`;
    case 'gardening':
      return `Cosecha casera €${26 + Math.round(level * 8)} · -${Math.min(25, Math.round(level * 2.5))}% hambre`;
    case 'technology':
      return `Proyectos freelance €${44 + Math.round(level * 12)} · +${Math.round(level * 7)}% salario tech`;
  }
}

export const SkillsModal: React.FC = () => {
  const show = useGameStore((s) => s.showSkillsModal);
  const setShow = useGameStore((s) => s.setShowSkillsModal);
  const sims = useGameStore((s) => s.sims);
  const authUser = useGameStore((s) => s.authUser);
  const mpProfile = useGameStore((s) => s.mpProfile);

  if (!show) return null;

  const myPlayerId = authUser?.id ?? mpProfile.playerId;
  const activeSim = sims.find((s) => s.ownerPlayerId === myPlayerId) ?? null;
  if (!activeSim) return null;

  const totalLevels = SKILL_KEYS.reduce(
    (sum, k) => sum + Math.floor(getSimSkillValue(activeSim.skills, k)),
    0,
  );

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 backdrop-blur-sm p-2.5 sm:p-4">
      <div className="glass-panel rounded-2xl sm:rounded-3xl w-full max-w-2xl max-h-[90dvh] flex flex-col overflow-hidden border border-slate-700/70 shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 sm:px-6 sm:py-4 border-b border-slate-700/60 gap-2">
          <div className="min-w-0">
            <h2 className="font-display font-extrabold text-base sm:text-lg text-white flex items-center gap-2">
              <Award className="w-5 h-5 text-amber-400 shrink-0" />
              <span className="truncate">Habilidades de {activeSim.name}</span>
            </h2>
            <p className="text-[11px] sm:text-xs text-slate-400 mt-0.5">
              Nivel total: <b className="text-sky-300">{totalLevels}/{SKILL_KEYS.length * 10}</b> · Entrena tus 10 habilidades usando objetos en casa o trabajando para ascender y ganar más euros.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShow(false)}
            className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-4 sm:p-5 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-3">
          {SKILL_KEYS.map((key) => {
            const meta = SKILL_META[key];
            const rawVal = getSimSkillValue(activeSim.skills, key);
            const lvl = Math.floor(rawVal);
            const pct = Math.min(100, Math.round((rawVal / 10) * 100));
            const nextPct = lvl >= 10 ? 100 : Math.round((rawVal - lvl) * 100);

            return (
              <div
                key={key}
                className="bg-slate-900/75 rounded-2xl p-3.5 border border-slate-800 flex flex-col gap-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="text-xl leading-none">{meta.icon}</span>
                    <div className="min-w-0">
                      <div className="font-display font-bold text-sm text-white truncate">{meta.label}</div>
                      <div className="text-[10px] text-slate-400">
                        {lvl >= 10 ? 'Nivel Máximo' : `Progreso a Nv.${lvl + 1}: ${nextPct}%`}
                      </div>
                    </div>
                  </div>
                  <span
                    className="px-2 py-0.5 rounded-lg font-mono font-extrabold text-xs border shrink-0"
                    style={{
                      color: meta.color,
                      borderColor: `${meta.color}55`,
                      backgroundColor: `${meta.color}18`,
                    }}
                  >
                    Nv.{lvl}/10
                  </span>
                </div>

                <div className="h-2 rounded-full bg-slate-800 overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all duration-300"
                    style={{ width: `${pct}%`, backgroundColor: meta.color }}
                  />
                </div>

                <p className="text-[11px] text-slate-300 leading-snug">{meta.description}</p>

                <div className="mt-auto pt-1.5 border-t border-slate-800/90 flex flex-col gap-1">
                  <div className="text-[10px] font-semibold text-emerald-300 flex items-center gap-1">
                    <Sparkles className="w-3 h-3 shrink-0" />
                    <span>{getSkillBonusSummary(key, rawVal)}</span>
                  </div>
                  <div className="text-[10px] text-slate-400">
                    <span className="text-slate-500">Entrena con:</span> {meta.trainedBy}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
