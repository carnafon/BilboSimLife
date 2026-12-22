import React, { useState } from 'react';
import { Newspaper, X } from 'lucide-react';
import { ChronicleEvent } from '../types/game';
import { useGameStore } from '../store/useGameStore';

function formatHour(h: number): string {
  const hh = Math.floor(h) % 24;
  const mm = Math.floor((h - Math.floor(h)) * 60);
  return `${hh.toString().padStart(2, '0')}:${mm.toString().padStart(2, '0')}`;
}

const TONE_BADGE: Record<ChronicleEvent['tone'], { label: string; cls: string }> = {
  life: { label: 'Vida', cls: 'bg-rose-500/15 border-rose-400/35 text-rose-200' },
  economy: { label: 'Economía', cls: 'bg-emerald-500/15 border-emerald-400/35 text-emerald-200' },
  career: { label: 'Carrera', cls: 'bg-amber-500/15 border-amber-400/35 text-amber-200' },
  town: { label: 'Urbanismo', cls: 'bg-sky-500/15 border-sky-400/35 text-sky-200' },
  hazard: { label: 'Sucesos', cls: 'bg-purple-500/20 border-purple-400/40 text-purple-200' },
};

export const TownChronicleModal: React.FC = () => {
  const show = useGameStore((s) => s.showChronicleModal);
  const setShow = useGameStore((s) => s.setShowChronicleModal);
  const townName = useGameStore((s) => s.townName);
  const day = useGameStore((s) => s.day);
  const chronicle = useGameStore((s) => s.chronicle ?? []);

  const [toneFilter, setToneFilter] = useState<'all' | ChronicleEvent['tone']>('all');

  if (!show) return null;

  const items =
    toneFilter === 'all' ? chronicle : chronicle.filter((c) => c.tone === toneFilter);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 backdrop-blur-sm p-2.5 sm:p-4">
      <div className="glass-panel rounded-2xl sm:rounded-3xl w-full max-w-2xl max-h-[88dvh] flex flex-col overflow-hidden border border-sky-400/35">
        <div className="flex items-center justify-between px-4 py-3.5 sm:px-6 border-b border-slate-700/60">
          <div className="min-w-0">
            <h2 className="font-display font-extrabold text-base sm:text-xl text-white flex items-center gap-2">
              <Newspaper className="w-5 h-5 text-sky-400 shrink-0" />
              <span>Crónica de {townName} · Día {day}</span>
            </h2>
            <p className="text-[11px] sm:text-xs text-slate-400 mt-0.5">
              Hemeroteca persistente del poblado: bodas, nacimientos, ascensos, compras de casas, ciclos y sucesos.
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

        <div className="px-4 pt-3 sm:px-6 flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: 'all', label: `Todo (${chronicle.length})` },
              { id: 'life', label: 'Vida y Familia' },
              { id: 'career', label: 'Carrera y Metas' },
              { id: 'economy', label: 'Economía y Vivienda' },
              { id: 'town', label: 'Urbanismo' },
              { id: 'hazard', label: 'Sucesos' },
            ] as const
          ).map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setToneFilter(f.id)}
              className={`px-2.5 py-1 rounded-xl text-[11px] font-bold transition cursor-pointer ${
                toneFilter === f.id
                  ? 'bg-sky-500 text-slate-950'
                  : 'bg-slate-900/75 text-slate-300 hover:bg-slate-800 hover:text-white border border-slate-800'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>

        <div className="p-4 sm:p-6 overflow-y-auto flex flex-col gap-2.5">
          {items.length === 0 ? (
            <div className="p-6 rounded-2xl bg-slate-900/70 border border-slate-800 text-center text-xs text-slate-400">
              Aún no hay noticias registradas en esta sección. ¡Juega, asciende en tu trabajo, compra una vivienda o haz vida en el poblado para escribir la historia de {townName}!
            </div>
          ) : (
            items.map((ev) => {
              const badge = TONE_BADGE[ev.tone];
              return (
                <div
                  key={ev.id}
                  className="p-3 rounded-2xl bg-slate-900/75 border border-slate-800 flex items-start gap-3"
                >
                  <div className="w-9 h-9 rounded-xl bg-slate-800/90 border border-slate-700/70 flex items-center justify-center text-lg shrink-0">
                    {ev.icon}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                      <span className="font-display font-bold text-xs sm:text-sm text-white">
                        {ev.title}
                      </span>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <span className={`px-2 py-0.5 rounded-full text-[9px] font-bold border ${badge.cls}`}>
                          {badge.label}
                        </span>
                        <span className="text-[10px] font-mono text-slate-400">
                          D{ev.day} · {formatHour(ev.timeOfDay)}
                        </span>
                      </div>
                    </div>
                    <p className="text-[11px] text-slate-300 mt-1 leading-relaxed">{ev.message}</p>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
