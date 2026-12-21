import React from 'react';
import { Building2, Compass, Globe, Home, MousePointerClick, Play, Sofa, Sparkles, User } from 'lucide-react';
import { useGameStore } from '../store/useGameStore';

export const WelcomeOverlay: React.FC = () => {
  const show = useGameStore((s) => s.showWelcome);
  const dismiss = useGameStore((s) => s.dismissWelcome);
  const setMode = useGameStore((s) => s.setMode);
  const setShowServerModal = useGameStore((s) => s.setShowServerModal);
  const setShowAuthModal = useGameStore((s) => s.setShowAuthModal);
  const openBaskiCreator = useGameStore((s) => s.openBaskiCreator);
  const authUser = useGameStore((s) => s.authUser);
  const mpServerList = useGameStore((s) => s.mpServerList);

  if (!show) return null;

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/60 backdrop-blur-xs p-2.5 sm:p-4">
      <div className="glass-panel rounded-2xl sm:rounded-3xl max-w-2xl w-full max-h-[92dvh] overflow-y-auto p-4 sm:p-6 border border-slate-600/50 shadow-2xl">
        <div className="flex flex-wrap items-center justify-between gap-2.5 sm:gap-3 mb-3">
          <div className="flex items-center gap-2.5 sm:gap-3">
            <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-2xl bg-gradient-to-br from-emerald-400 via-sky-500 to-indigo-600 flex items-center justify-center font-display font-extrabold text-base sm:text-lg text-white shadow-lg shadow-sky-500/30 shrink-0">
              BS
            </div>
            <div>
              <h1 className="font-display font-extrabold text-xl sm:text-2xl text-white">
                BilboSimLife <span className="text-sky-400">3D</span>
              </h1>
              <p className="text-[11px] sm:text-xs text-slate-300">
                Crea tu Baski 3D · Vida diaria · Poblado, tiendas e industria multijugador
              </p>
            </div>
          </div>

          <button
            onClick={() => {
              dismiss();
              setShowAuthModal(true);
            }}
            className="px-3 py-2 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-xs font-bold text-white flex items-center gap-1.5 cursor-pointer transition"
          >
            <User className="w-3.5 h-3.5 text-sky-400" />
            {authUser ? authUser.displayName : 'Cuenta / Gmail'}
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 sm:gap-2.5 my-3 sm:my-4">
          <div className="bg-slate-900/75 rounded-2xl p-3 border border-slate-800">
            <Home className="w-4 h-4 text-emerald-400 mb-1" />
            <div className="font-display font-bold text-xs text-white">Vida de Baskis</div>
            <p className="text-[11px] text-slate-400 mt-1">
              Diseña tu propio Baski en 3D con peinado, ropa, gafas y Txapela vasca. Toca el suelo o edificios para jugar.
            </p>
          </div>
          <div className="bg-slate-900/75 rounded-2xl p-3 border border-slate-800">
            <Sofa className="w-4 h-4 text-amber-400 mb-1" />
            <div className="font-display font-bold text-xs text-white">Interiores 3D</div>
            <p className="text-[11px] text-slate-400 mt-1">
              Pulsa &ldquo;Ver Interior y Muebles&rdquo; en cualquier casa para abrir el tejado y amueblar habitaciones en 3D.
            </p>
          </div>
          <div className="bg-slate-900/75 rounded-2xl p-3 border border-slate-800">
            <Building2 className="w-4 h-4 text-sky-400 mb-1" />
            <div className="font-display font-bold text-xs text-white">Poblado e Industria</div>
            <p className="text-[11px] text-slate-400 mt-1">
              Construye casas, comercios y fábricas junto a La Ría en servidores persistentes multijugador 24/7.
            </p>
          </div>
        </div>

        <div className="bg-slate-900/60 rounded-xl px-3 py-2.5 border border-slate-800 flex flex-col gap-1.5 text-[11px] text-slate-300 mb-4 sm:mb-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="flex items-center gap-1.5">
              <Compass className="w-3.5 h-3.5 text-sky-400 shrink-0" />
              <span><b>PC:</b> Arrastrar izq. / WASD mover · Der. / Q-E rotar · Rueda zoom</span>
            </span>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 text-emerald-200/90">
            <span className="flex items-center gap-1.5">
              <MousePointerClick className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              <span><b>Táctil:</b> 1 dedo mover · 2 dedos pellizco zoom y giro 3D · Joystick y botones en pantalla</span>
            </span>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <button
            onClick={() => {
              dismiss();
              openBaskiCreator({ mode: 'account' });
            }}
            className="w-full sm:w-auto justify-center px-4 py-2.5 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/50 text-amber-200 text-xs font-extrabold flex items-center gap-1.5 cursor-pointer transition"
          >
            <Sparkles className="w-3.5 h-3.5" />
            Creador de Baskis 3D
          </button>

          <div className="grid grid-cols-2 sm:flex items-center gap-2">
            <button
              onClick={() => {
                dismiss();
                setShowServerModal(true);
              }}
              className="justify-center px-3 sm:px-4 py-2.5 rounded-xl bg-indigo-500/25 hover:bg-indigo-500/35 border border-indigo-400/50 text-indigo-100 text-xs font-extrabold flex items-center gap-1.5 cursor-pointer transition"
            >
              <Globe className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              Servidores ({mpServerList.length})
            </button>
            <button
              onClick={() => {
                setMode('life');
                dismiss();
              }}
              className="justify-center px-4 sm:px-5 py-2.5 rounded-xl bg-gradient-to-r from-emerald-500 to-sky-500 hover:from-emerald-400 hover:to-sky-400 text-slate-950 text-xs font-extrabold flex items-center gap-1.5 shadow-lg shadow-emerald-500/25 cursor-pointer transition"
            >
              <Play className="w-3.5 h-3.5 fill-current shrink-0" />
              Jugar Ahora
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
