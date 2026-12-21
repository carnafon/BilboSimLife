import React from 'react';
import { Factory, Home, Waves } from 'lucide-react';
import { useGameStore } from '../store/useGameStore';

export const ZoneShortcuts: React.FC = () => {
  const mode = useGameStore((s) => s.mode);
  const requestCameraFocus = useGameStore((s) => s.requestCameraFocus);

  if (mode === 'interior') return null;

  return (
    <div className="pointer-events-auto fixed left-3 top-1/2 -translate-y-1/2 z-20 glass-panel rounded-2xl p-1.5 flex flex-col gap-1">
      <button
        onClick={() => requestCameraFocus(-2, -16, 44, 0.85)}
        title="Ir al Casco Urbano (Viviendas y Tiendas)"
        className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl hover:bg-slate-800/80 text-[11px] font-semibold text-slate-200 transition cursor-pointer"
      >
        <Home className="w-3.5 h-3.5 text-emerald-400" />
        <span className="hidden sm:inline">Casco Urbano</span>
      </button>
      <button
        onClick={() => requestCameraFocus(4, 6, 46, 0.88)}
        title="Ver La Ría y el Puente Zubi-Artxanda"
        className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl hover:bg-slate-800/80 text-[11px] font-semibold text-slate-200 transition cursor-pointer"
      >
        <Waves className="w-3.5 h-3.5 text-sky-400" />
        <span className="hidden sm:inline">La Ría y Puente</span>
      </button>
      <button
        onClick={() => requestCameraFocus(2, 26, 46, 0.85)}
        title="Ir al Polígono Industrial y Planta Solar"
        className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl hover:bg-slate-800/80 text-[11px] font-semibold text-slate-200 transition cursor-pointer"
      >
        <Factory className="w-3.5 h-3.5 text-indigo-400" />
        <span className="hidden sm:inline">Polígono Sur</span>
      </button>
    </div>
  );
};
