import React from 'react';
import {
  AlertTriangle,
  Bot,
  CheckCircle2,
  Coins,
  Crown,
  Lock,
  Map,
  Navigation,
  Waves,
  X,
} from 'lucide-react';
import {
  MAP_SECTORS,
  SECTOR_D_CELLS,
  SECTOR_W_CELLS,
  SECTOR_WORLD_D,
  SECTOR_WORLD_W,
  getExtraSectorsDailyTax,
  getSectorPurchaseCost,
  isSectorAdjacentToUnlocked,
  normalizeUnlockedSectors,
} from '../data/catalog';
import { useGameStore } from '../store/useGameStore';

export const MapExpansionModal: React.FC = () => {
  const show = useGameStore((s) => s.showMapModal);
  const setShow = useGameStore((s) => s.setShowMapModal);
  const treasury = useGameStore((s) => s.treasury);
  const unlockedSectors = useGameStore((s) => s.unlockedSectors);
  const townControlMode = useGameStore((s) => s.townControlMode ?? 'ai');

  const unlockMapSector = useGameStore((s) => s.unlockMapSector);
  const setTownControlMode = useGameStore((s) => s.setTownControlMode);
  const requestCameraFocus = useGameStore((s) => s.requestCameraFocus);

  if (!show) return null;

  const unlocked = normalizeUnlockedSectors(unlockedSectors);
  const unlockedSet = new Set(unlocked);
  const extraCount = Math.max(0, unlocked.length - 1);
  const currentDailyTax = getExtraSectorsDailyTax(extraCount);
  const nextPurchaseCost = getSectorPurchaseCost(extraCount);
  const nextDailyTax = getExtraSectorsDailyTax(extraCount + 1);
  const deltaTax = nextDailyTax - currentDailyTax;
  const isAi = townControlMode === 'ai';

  const handleSectorClick = (sx: number, sz: number, key: string) => {
    if (unlockedSet.has(key)) {
      requestCameraFocus(sx * SECTOR_WORLD_W, sz * SECTOR_WORLD_D, 64, 0.78);
      setShow(false);
      return;
    }
    if (isAi) {
      setTownControlMode('admin');
    }
    const ok = unlockMapSector(sx, sz);
    if (ok) {
      requestCameraFocus(sx * SECTOR_WORLD_W, sz * SECTOR_WORLD_D, 68, 0.76);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 backdrop-blur-sm p-2.5 sm:p-4">
      <div className="glass-panel rounded-2xl sm:rounded-3xl w-full max-w-3xl max-h-[92dvh] flex flex-col overflow-hidden border border-slate-700/70 shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 sm:px-6 sm:py-4 border-b border-slate-700/60 gap-2">
          <div className="min-w-0">
            <h2 className="font-display font-extrabold text-base sm:text-xl text-white flex items-center gap-2">
              <Map className="w-5 h-5 text-sky-400 shrink-0" />
              <span className="truncate">Ampliación del Mapa · Cuadrículas del Valle</span>
            </h2>
            <p className="text-[11px] sm:text-xs text-slate-400 mt-0.5">
              Cada cuadrícula añade el mismo tamaño completo del mapa actual ({SECTOR_W_CELLS}×{SECTOR_D_CELLS} parcelas con avenidas y puentes).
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
          {/* Progressive Territorial Tax Summary */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <div className="bg-slate-900/75 rounded-2xl p-3 border border-slate-800">
              <div className="text-[11px] text-slate-400 flex items-center gap-1">
                <Coins className="w-3.5 h-3.5 text-emerald-400" /> Tesorería Municipal
              </div>
              <div className="font-display font-extrabold text-lg text-emerald-400 mt-0.5">
                €{Math.round(treasury).toLocaleString('es-ES')}
              </div>
              <div className="text-[10px] text-slate-500">
                Próxima cuadrícula: €{nextPurchaseCost.toLocaleString('es-ES')}
              </div>
            </div>

            <div className="bg-slate-900/75 rounded-2xl p-3 border border-slate-800">
              <div className="text-[11px] text-slate-400">Territorio Desbloqueado</div>
              <div className="font-display font-extrabold text-lg text-sky-300 mt-0.5">
                {unlocked.length} / {MAP_SECTORS.length} cuadrículas
              </div>
              <div className="text-[10px] text-slate-500">
                {extraCount === 0 ? 'Mapa base sin recargo' : `${extraCount} cuadrícula(s) extra`}
              </div>
            </div>

            <div className="bg-amber-500/10 rounded-2xl p-3 border border-amber-400/35">
              <div className="text-[11px] text-amber-200 font-semibold flex items-center gap-1">
                <AlertTriangle className="w-3.5 h-3.5 text-amber-400" /> Impuesto Territorial Diario
              </div>
              <div className="font-display font-extrabold text-lg text-amber-300 mt-0.5">
                {currentDailyTax > 0 ? `-€${currentDailyTax.toLocaleString('es-ES')}/día` : '€0/día'}
              </div>
              <div className="text-[10px] text-amber-200/80">
                {unlocked.length < MAP_SECTORS.length
                  ? `Al ampliar subirá a -€${nextDailyTax.toLocaleString('es-ES')}/día (+€${deltaTax}/día)`
                  : 'Valle completo desbloqueado'}
              </div>
            </div>
          </div>

          {/* AI Mayor Notice */}
          {isAi && (
            <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 rounded-2xl bg-sky-500/10 border border-sky-400/30 text-xs">
              <div className="flex items-center gap-2 text-sky-200">
                <Bot className="w-4 h-4 text-emerald-400 shrink-0" />
                <span>
                  La <b>IA Alcaldesa</b> gestiona el poblado. Si compras una cuadrícula ahora, pasarás a modo <b>Admin Manual</b>.
                </span>
              </div>
              <button
                type="button"
                onClick={() => setTownControlMode('admin')}
                className="flex items-center gap-1 px-2.5 py-1 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-[11px] font-extrabold cursor-pointer shrink-0"
              >
                <Crown className="w-3.5 h-3.5" />
                Activar Admin
              </button>
            </div>
          )}

          {/* Interactive 3x3 Valley Grid */}
          <div className="grid grid-cols-3 gap-2.5">
            {MAP_SECTORS.map((sector) => {
              const isOwned = unlockedSet.has(sector.key);
              const isAdj = !isOwned && isSectorAdjacentToUnlocked(sector.sx, sector.sz, unlocked);
              const canAfford = treasury >= nextPurchaseCost;

              return (
                <button
                  key={sector.key}
                  type="button"
                  disabled={!isOwned && (!isAdj || !canAfford)}
                  onClick={() => handleSectorClick(sector.sx, sector.sz, sector.key)}
                  className={`relative text-left rounded-2xl p-3 border transition flex flex-col justify-between gap-2 min-h-[118px] ${
                    isOwned
                      ? 'bg-emerald-500/15 border-emerald-400/50 hover:bg-emerald-500/25 cursor-pointer'
                      : isAdj && canAfford
                        ? 'bg-sky-500/15 border-sky-400/55 hover:bg-sky-500/25 cursor-pointer shadow-lg shadow-sky-900/25'
                        : isAdj
                          ? 'bg-slate-900/75 border-amber-500/35 opacity-80 cursor-not-allowed'
                          : 'bg-slate-950/70 border-slate-800 opacity-50 cursor-not-allowed'
                  }`}
                >
                  <div className="flex items-start justify-between gap-1">
                    <div className="min-w-0">
                      <div className="font-display font-bold text-xs sm:text-sm text-white leading-tight truncate">
                        {sector.name}
                      </div>
                      <div className="text-[10px] text-slate-400 mt-0.5 line-clamp-2">{sector.subtitle}</div>
                    </div>
                    {sector.hasRiver && (
                      <span title="Incluye tramo navegable de La Ría y puente" className="text-sky-400 shrink-0">
                        <Waves className="w-4 h-4" />
                      </span>
                    )}
                  </div>

                  <div className="flex items-center justify-between gap-1 pt-1.5 border-t border-white/10 text-[11px]">
                    {isOwned ? (
                      <span className="inline-flex items-center gap-1 font-bold text-emerald-300">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Ir a zona
                      </span>
                    ) : isAdj ? (
                      <span className={`font-extrabold ${canAfford ? 'text-sky-200' : 'text-rose-300'}`}>
                        Comprar €{nextPurchaseCost.toLocaleString('es-ES')}
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-slate-500 font-semibold">
                        <Lock className="w-3 h-3" />
                        No adyacente
                      </span>
                    )}
                    {isOwned ? (
                      <Navigation className="w-3.5 h-3.5 text-emerald-300" />
                    ) : isAdj ? (
                      <span className="text-[10px] text-amber-300 font-semibold">+€{deltaTax}/d</span>
                    ) : null}
                  </div>
                </button>
              );
            })}
          </div>

          <p className="text-[11px] text-slate-400 text-center">
            El impuesto territorial progresivo evita crecimientos desmesurados: asegúrate de que tus comercios, industrias e impuestos de Baskis generen ingresos diarios antes de comprar nuevas cuadrículas.
          </p>
        </div>
      </div>
    </div>
  );
};
