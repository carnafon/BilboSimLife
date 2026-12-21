import React from 'react';
import { Factory, Home, Waves } from 'lucide-react';
import { useGameStore } from '../store/useGameStore';

export const ZoneShortcuts: React.FC = () => {
  const mode = useGameStore((s) => s.mode);
  const requestCameraFocus = useGameStore((s) => s.requestCameraFocus);

  if (mode === 'interior') return null;

  return (
    <div className="pointer-events-auto fixed left-2 sm:left-3 top-[6.6rem] lg:top-1/2 lg:-translate-y-1/2 z-20 glass-panel rounded-2xl p-1 sm:p-1.5 flex flex-col gap-1">
      <button
        onClick={() => requestCameraFocus(-2, -16, 44, 0.85)}
        title="Ir al Casco Urbano (Viviendas y Tiendas)"
        className="flex items-center justify-center sm:justify-start gap-1.5 p-2 sm:px-2.5 sm:py-1.5 rounded-xl hover:bg-slate-800/80 active:bg-slate-700 text-[11px] font-semibold text-slate-200 transition cursor-pointer"
      >
        <Home className="w-4 h-4 sm:w-3.5 sm:h-3.5 text-emerald-400" />
        <span className="hidden md:inline">Casco Urbano</span>
      </button>
      <button
        onClick={() => requestCameraFocus(4, 6, 46, 0.88)}
        title="Ver La Ría y el Puente Zubi-Artxanda"
        className="flex items-center justify-center sm:justify-start gap-1.5 p-2 sm:px-2.5 sm:py-1.5 rounded-xl hover:bg-slate-800/80 active:bg-slate-700 text-[11px] font-semibold text-slate-200 transition cursor-pointer"
      >
        <Waves className="w-4 h-4 sm:w-3.5 sm:h-3.5 text-sky-400" />
        <span className="hidden md:inline">La Ría y Puente</span>
      </button>
      <button
        onClick={() => requestCameraFocus(2, 26, 46, 0.85)}
        title="Ir al Polígono Industrial y Planta Solar"
        className="flex items-center justify-center sm:justify-start gap-1.5 p-2 sm:px-2.5 sm:py-1.5 rounded-xl hover:bg-slate-800/80 active:bg-slate-700 text-[11px] font-semibold text-slate-200 transition cursor-pointer"
      >
        <Factory className="w-4 h-4 sm:w-3.5 sm:h-3.5 text-indigo-400" />
        <span className="hidden md:inline">Polígono Sur</span>
      </button>
    </div>
  );
};
