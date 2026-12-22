import React, { useState } from 'react';
import { Award, Briefcase, CheckCircle2, Coins, Sparkles, Trophy, X } from 'lucide-react';
import {
  CAREER_RANKS,
  LIFE_MILESTONES,
  LifeMilestoneDef,
  evaluateMilestone,
  getJobSkillForBuilding,
} from '../data/aspirations';
import { BUILDING_CATALOG, SKILL_META, getSimSkillValue } from '../data/catalog';
import { useGameStore } from '../store/useGameStore';

export const AspirationsModal: React.FC = () => {
  const show = useGameStore((s) => s.showAspirationsModal);
  const setShow = useGameStore((s) => s.setShowAspirationsModal);
  const sims = useGameStore((s) => s.sims);
  const buildings = useGameStore((s) => s.buildings);
  const authUser = useGameStore((s) => s.authUser);
  const mpProfile = useGameStore((s) => s.mpProfile);
  const claimMilestone = useGameStore((s) => s.claimMilestone);

  const [filter, setFilter] = useState<'all' | LifeMilestoneDef['category']>('all');

  if (!show) return null;

  const myPlayerId = authUser?.id ?? mpProfile.playerId;
  const activeSim = sims.find((s) => s.ownerPlayerId === myPlayerId) ?? null;

  const workBuilding = activeSim?.workBuildingId
    ? buildings.find((b) => b.id === activeSim.workBuildingId)
    : null;
  const jobSkillKey = workBuilding ? getJobSkillForBuilding(workBuilding.typeId) : 'commerce';
  const jobSkillMeta = SKILL_META[jobSkillKey];
  const currentSkillLvl = activeSim ? Math.floor(getSimSkillValue(activeSim.skills, jobSkillKey)) : 0;
  const currentRankIdx = Math.min(CAREER_RANKS.length - 1, activeSim?.careerRank ?? 0);
  const currentRank = CAREER_RANKS[currentRankIdx];
  const nextRank = CAREER_RANKS[currentRankIdx + 1] ?? null;

  const claimedSet = new Set(activeSim?.claimedMilestones ?? []);
  const claimedCount = LIFE_MILESTONES.filter((m) => claimedSet.has(m.id)).length;
  const visible =
    filter === 'all' ? LIFE_MILESTONES : LIFE_MILESTONES.filter((m) => m.category === filter);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 backdrop-blur-sm p-2.5 sm:p-4">
      <div className="glass-panel rounded-2xl sm:rounded-3xl w-full max-w-3xl max-h-[90dvh] flex flex-col overflow-hidden border border-amber-400/35">
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3.5 sm:px-6 border-b border-slate-700/60">
          <div className="min-w-0">
            <h2 className="font-display font-extrabold text-base sm:text-xl text-white flex items-center gap-2">
              <Trophy className="w-5 h-5 text-amber-400 shrink-0" />
              <span>Metas de Vida y Carrera Profesional</span>
            </h2>
            <p className="text-[11px] sm:text-xs text-slate-400 mt-0.5">
              Completa hitos personales para cobrar recompensas en € y asciende en tu empleo entrenando habilidades.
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

        <div className="p-4 sm:p-5 overflow-y-auto flex flex-col gap-4">
          {!activeSim ? (
            <div className="p-5 rounded-2xl bg-slate-900/75 border border-slate-800 text-xs text-slate-300">
              Crea tu Baski en 3D para desbloquear metas de vida y carrera profesional.
            </div>
          ) : (
            <>
              {/* Career Ladder Summary Card */}
              <div className="rounded-2xl bg-gradient-to-br from-slate-900/90 to-indigo-950/45 border border-indigo-400/30 p-4 flex flex-col gap-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <div className="w-9 h-9 rounded-xl bg-indigo-500/20 border border-indigo-400/40 flex items-center justify-center text-indigo-300">
                      <Briefcase className="w-4 h-4" />
                    </div>
                    <div>
                      <div className="text-xs font-extrabold text-white flex items-center gap-2">
                        <span>{activeSim.roleTitle}</span>
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-400/20 text-amber-200 border border-amber-400/40">
                          Rango {currentRankIdx + 1}/{CAREER_RANKS.length} · {currentRank.title}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-300 mt-0.5">
                        {workBuilding
                          ? `Centro: ${workBuilding.name} (${BUILDING_CATALOG[workBuilding.typeId].category === 'industry' ? 'Industria' : workBuilding.typeId === 'school' ? 'Educación' : 'Comercio'})`
                          : activeSim.age < 18
                            ? 'Estudiante escolar (podrá trabajar al cumplir 18 años)'
                            : 'Sin empleo asignado · Haz clic en una tienda o fábrica para trabajar'}
                      </div>
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-[10px] text-slate-400">Sueldo actual</div>
                    <div className="font-display font-extrabold text-base text-emerald-400">
                      €{activeSim.salaryPerShift}/turno
                    </div>
                  </div>
                </div>

                {workBuilding && (
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-700/50 text-[11px]">
                    <span className="text-slate-300 flex items-center gap-1.5">
                      <Award className="w-3.5 h-3.5 text-amber-300" />
                      Habilidad clave del puesto:{' '}
                      <b style={{ color: jobSkillMeta.color }}>
                        {jobSkillMeta.icon} {jobSkillMeta.label} (Nv.{currentSkillLvl})
                      </b>
                    </span>
                    {nextRank ? (
                      <span className="text-sky-300 font-semibold">
                        Próximo ascenso: <b>{nextRank.title}</b> al llegar a Nv.{nextRank.minSkill} (+€
                        {100 * nextRank.rank} bono)
                      </span>
                    ) : (
                      <span className="text-emerald-300 font-bold flex items-center gap-1">
                        <Sparkles className="w-3.5 h-3.5" /> ¡Cima profesional alcanzada!
                      </span>
                    )}
                  </div>
                )}
              </div>

              {/* Filter Tabs + Progress Summary */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1 bg-slate-900/80 p-1 rounded-xl border border-slate-700/60">
                  {(
                    [
                      { id: 'all', label: 'Todas' },
                      { id: 'economia', label: 'Economía' },
                      { id: 'hogar', label: 'Hogar' },
                      { id: 'vida', label: 'Vida' },
                      { id: 'ciudad', label: 'Ciudad' },
                    ] as const
                  ).map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setFilter(t.id)}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition cursor-pointer ${
                        filter === t.id
                          ? 'bg-amber-400 text-slate-950'
                          : 'text-slate-300 hover:text-white hover:bg-slate-800'
                      }`}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>
                <div className="text-xs font-bold text-amber-300">
                  {claimedCount}/{LIFE_MILESTONES.length} metas cobradas
                </div>
              </div>

              {/* Milestones Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {visible.map((m) => {
                  const ev = evaluateMilestone(m.id, activeSim, { buildings, sims });
                  const isClaimed = claimedSet.has(m.id);
                  const canClaim = ev.completed && !isClaimed;
                  const pct = Math.min(100, Math.round((ev.progress / Math.max(1, ev.target)) * 100));

                  return (
                    <div
                      key={m.id}
                      className={`rounded-2xl p-3.5 border flex flex-col justify-between gap-2.5 transition ${
                        canClaim
                          ? 'bg-amber-500/15 border-amber-400/60 shadow-lg shadow-amber-500/10'
                          : isClaimed
                            ? 'bg-emerald-500/10 border-emerald-500/35 opacity-85'
                            : 'bg-slate-900/75 border-slate-800'
                      }`}
                    >
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span className="text-xl leading-none">{m.icon}</span>
                            <h3 className="font-display font-bold text-sm text-white">{m.title}</h3>
                          </div>
                          <span className="px-2 py-0.5 rounded-full text-[11px] font-extrabold bg-emerald-500/20 text-emerald-300 border border-emerald-400/35 shrink-0 flex items-center gap-1">
                            <Coins className="w-3 h-3" />+€{m.reward}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-300 mt-1.5 leading-snug">{m.description}</p>
                      </div>

                      <div className="flex flex-col gap-1.5">
                        <div className="flex items-center justify-between text-[10px]">
                          <span className="text-slate-400">{ev.progressLabel}</span>
                          <span className="font-mono font-bold text-slate-300">{pct}%</span>
                        </div>
                        <div className="h-1.5 rounded-full bg-slate-800 overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all ${
                              isClaimed || ev.completed ? 'bg-emerald-400' : 'bg-sky-400'
                            }`}
                            style={{ width: `${isClaimed ? 100 : pct}%` }}
                          />
                        </div>

                        {isClaimed ? (
                          <div className="flex items-center justify-center gap-1 py-1.5 rounded-xl bg-emerald-500/15 text-emerald-300 text-[11px] font-bold mt-1">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Recompensa cobrada
                          </div>
                        ) : canClaim ? (
                          <button
                            type="button"
                            onClick={() => claimMilestone(activeSim.id, m.id)}
                            className="w-full py-1.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-extrabold cursor-pointer transition mt-1 shadow-md shadow-amber-500/20"
                          >
                            Cobrar +€{m.reward} ahora
                          </button>
                        ) : null}
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
