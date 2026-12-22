import React from 'react';
import { Bus, Camera, Compass, Factory, GraduationCap, Home, Newspaper, Waves } from 'lucide-react';
import { useGameStore } from '../store/useGameStore';
import { BUILDING_CATALOG, getBuildingWorldCenter } from '../data/catalog';

export const ZoneShortcuts: React.FC = () => {
  const mode = useGameStore((s) => s.mode);
  const buildings = useGameStore((s) => s.buildings);
  const schoolBus = useGameStore((s) => s.schoolBus);
  const showMiniMap = useGameStore((s) => s.showMiniMap);
  const chronicleCount = useGameStore((s) => (s.chronicle ?? []).length);
  const requestCameraFocus = useGameStore((s) => s.requestCameraFocus);
  const setShowMiniMap = useGameStore((s) => s.setShowMiniMap);
  const setShowChronicleModal = useGameStore((s) => s.setShowChronicleModal);
  const setPhotoMode = useGameStore((s) => s.setPhotoMode);

  if (mode === 'interior') return null;

  const school = buildings.find((b) => b.typeId === 'school');
  const focusSchool = () => {
    if (!school) return;
    const def = BUILDING_CATALOG[school.typeId];
    const c = getBuildingWorldCenter(school.gx, school.gz, def.widthCells, def.depthCells, school.rotation);
    requestCameraFocus(c.x, c.z, 30, 0.85);
  };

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
      {school && (
        <button
          onClick={focusSchool}
          title="Ver la Escuela Bilbo (clases de 9:00 a 16:00)"
          className="flex items-center justify-center sm:justify-start gap-1.5 p-2 sm:px-2.5 sm:py-1.5 rounded-xl hover:bg-slate-800/80 active:bg-slate-700 text-[11px] font-semibold text-slate-200 transition cursor-pointer"
        >
          <GraduationCap className="w-4 h-4 sm:w-3.5 sm:h-3.5 text-amber-400" />
          <span className="hidden md:inline">Escuela</span>
        </button>
      )}
      {schoolBus && schoolBus.active && (
        <button
          onClick={() => requestCameraFocus(schoolBus.x, schoolBus.z, 25, 0.82)}
          title={
            schoolBus.phase === 'parked'
              ? 'Ver Autobús Escolar (aparcado en la escuela)'
              : `Seguir Autobús Escolar (${schoolBus.passengerIds.length} alumnos a bordo)`
          }
          className={`flex items-center justify-center sm:justify-start gap-1.5 p-2 sm:px-2.5 sm:py-1.5 rounded-xl text-[11px] font-bold transition cursor-pointer ${
            schoolBus.phase !== 'parked'
              ? 'bg-amber-400/20 border border-amber-400/50 text-amber-200 hover:bg-amber-400/30 animate-pulse'
              : 'hover:bg-slate-800/80 text-slate-200'
          }`}
        >
          <Bus className="w-4 h-4 sm:w-3.5 sm:h-3.5 text-amber-300" />
          <span className="hidden md:inline">
            {schoolBus.phase !== 'parked' ? `Bus (${schoolBus.passengerIds.length})` : 'Bus Escolar'}
          </span>
        </button>
      )}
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

      <div className="my-0.5 h-px bg-slate-700/60" />

      <button
        onClick={() => setShowMiniMap(!showMiniMap)}
        title="Abrir/cerrar Mapa Radar Interactivo (tecla M)"
        className={`flex items-center justify-center sm:justify-start gap-1.5 p-2 sm:px-2.5 sm:py-1.5 rounded-xl text-[11px] font-bold transition cursor-pointer ${
          showMiniMap
            ? 'bg-sky-500/25 border border-sky-400/50 text-sky-200'
            : 'hover:bg-slate-800/80 active:bg-slate-700 text-slate-200'
        }`}
      >
        <Compass className="w-4 h-4 sm:w-3.5 sm:h-3.5 text-sky-400" />
        <span className="hidden md:inline">Radar (M)</span>
      </button>
      <button
        onClick={() => setShowChronicleModal(true)}
        title="Leer la Crónica histórica del poblado"
        className="flex items-center justify-center sm:justify-start gap-1.5 p-2 sm:px-2.5 sm:py-1.5 rounded-xl hover:bg-slate-800/80 active:bg-slate-700 text-[11px] font-semibold text-slate-200 transition cursor-pointer"
      >
        <Newspaper className="w-4 h-4 sm:w-3.5 sm:h-3.5 text-amber-300" />
        <span className="hidden md:inline">
          Crónica{chronicleCount > 0 ? ` (${chronicleCount})` : ''}
        </span>
      </button>
      <button
        onClick={() => setPhotoMode(true)}
        title="Ocultar interfaz para admirar o fotografiar tu poblado 3D (tecla H)"
        className="flex items-center justify-center sm:justify-start gap-1.5 p-2 sm:px-2.5 sm:py-1.5 rounded-xl hover:bg-slate-800/80 active:bg-slate-700 text-[11px] font-semibold text-slate-200 transition cursor-pointer"
      >
        <Camera className="w-4 h-4 sm:w-3.5 sm:h-3.5 text-emerald-300" />
        <span className="hidden md:inline">Modo Foto</span>
      </button>
    </div>
  );
};
