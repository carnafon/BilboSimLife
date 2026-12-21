import React from 'react';
import {
  Building2,
  Cloud,
  CloudRain,
  Coins,
  FastForward,
  Globe,
  Hammer,
  Heart,
  Home,
  Pause,
  Play,
  Save,
  Sliders,
  Sun,
  Sunset,
  Moon,
  TrendingUp,
  User,
  Users,
  Volume2,
  VolumeX,
  Zap,
  ArrowLeft,
} from 'lucide-react';
import { useGameStore, computePowerSummary } from '../store/useGameStore';
import { GraphicsQuality, WeatherType } from '../types/game';

function formatClock(hours: number): string {
  const h = Math.floor(hours) % 24;
  const m = Math.floor((hours - Math.floor(hours)) * 60);
  return `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}`;
}

export const TopBar: React.FC = () => {
  const mode = useGameStore((s) => s.mode);
  const day = useGameStore((s) => s.day);
  const timeOfDay = useGameStore((s) => s.timeOfDay);
  const simSpeed = useGameStore((s) => s.simSpeed);
  const treasury = useGameStore((s) => s.treasury);
  const weather = useGameStore((s) => s.weather);
  const buildings = useGameStore((s) => s.buildings);
  const sims = useGameStore((s) => s.sims);
  const graphicsQuality = useGameStore((s) => s.graphicsQuality);
  const soundEnabled = useGameStore((s) => s.soundEnabled);

  const setMode = useGameStore((s) => s.setMode);
  const exitInterior = useGameStore((s) => s.exitInterior);
  const setSimSpeed = useGameStore((s) => s.setSimSpeed);
  const setWeather = useGameStore((s) => s.setWeather);
  const setTimeOfDay = useGameStore((s) => s.setTimeOfDay);
  const setGraphicsQuality = useGameStore((s) => s.setGraphicsQuality);
  const toggleSound = useGameStore((s) => s.toggleSound);
  const setShowEconomyModal = useGameStore((s) => s.setShowEconomyModal);
  const setShowSaveModal = useGameStore((s) => s.setShowSaveModal);
  const setShowServerModal = useGameStore((s) => s.setShowServerModal);
  const setShowAuthModal = useGameStore((s) => s.setShowAuthModal);
  const authUser = useGameStore((s) => s.authUser);
  const mpConnectedServer = useGameStore((s) => s.mpConnectedServer);
  const mpPlayers = useGameStore((s) => s.mpPlayers);
  const mpSocketOnline = useGameStore((s) => s.mpSocketOnline);

  const power = computePowerSummary(buildings);
  const avgMood =
    sims.length > 0 ? Math.round(sims.reduce((sum, sim) => sum + sim.mood, 0) / sims.length) : 80;

  const cycleWeather = () => {
    const order: WeatherType[] = ['sunny', 'cloudy', 'rain'];
    setWeather(order[(order.indexOf(weather) + 1) % order.length]);
  };

  const cycleTimePreset = () => {
    if (timeOfDay < 11) setTimeOfDay(14.5);
    else if (timeOfDay < 17.5) setTimeOfDay(19.2);
    else if (timeOfDay < 21.5) setTimeOfDay(23.0);
    else setTimeOfDay(9.0);
  };

  const cycleQuality = () => {
    const order: GraphicsQuality[] = ['high', 'medium', 'low'];
    setGraphicsQuality(order[(order.indexOf(graphicsQuality) + 1) % order.length]);
  };

  const timeIcon =
    timeOfDay >= 6.5 && timeOfDay < 17.5 ? (
      <Sun className="w-3.5 h-3.5 text-amber-300" />
    ) : timeOfDay >= 17.5 && timeOfDay < 21 ? (
      <Sunset className="w-3.5 h-3.5 text-orange-400" />
    ) : (
      <Moon className="w-3.5 h-3.5 text-indigo-300" />
    );

  const weatherIcon =
    weather === 'sunny' ? (
      <Sun className="w-3.5 h-3.5 text-amber-300" />
    ) : weather === 'cloudy' ? (
      <Cloud className="w-3.5 h-3.5 text-slate-300" />
    ) : (
      <CloudRain className="w-3.5 h-3.5 text-sky-400" />
    );

  const weatherLabel = weather === 'sunny' ? 'Sol' : weather === 'cloudy' ? 'Nublado' : 'Lluvia';
  const qualityLabel =
    graphicsQuality === 'high' ? '3D Alta' : graphicsQuality === 'medium' ? '3D Media' : '3D Ligera';

  return (
    <header className="pointer-events-none fixed top-2.5 left-2.5 right-2.5 z-30 flex items-center justify-between gap-2">
      {/* Left: Brand & Mode Switcher */}
      <div className="pointer-events-auto glass-panel rounded-2xl px-2.5 py-1.5 flex items-center gap-2 shrink-0">
        <div className="flex items-center gap-2 pr-2 border-r border-slate-700/60">
          <div className="w-7 h-7 rounded-xl bg-gradient-to-br from-emerald-400 via-sky-500 to-indigo-600 flex items-center justify-center shadow-lg shadow-sky-500/20 font-display font-extrabold text-xs text-white">
            BS
          </div>
          <div className="leading-tight hidden xl:block">
            <div className="font-display font-bold text-sm tracking-tight text-white">
              BilboSimLife <span className="text-sky-400">3D</span>
            </div>
            <div className="text-[10px] text-slate-400">Vida · Poblado · Industria</div>
          </div>
        </div>

        {mode === 'interior' ? (
          <button
            onClick={exitInterior}
            className="flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/40 text-amber-200 text-xs font-semibold transition cursor-pointer whitespace-nowrap"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Salir de Vista Interior
          </button>
        ) : (
          <div className="flex items-center gap-0.5 bg-slate-900/70 p-0.5 rounded-xl border border-slate-700/50">
            <button
              onClick={() => setMode('life')}
              className={`flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold transition cursor-pointer whitespace-nowrap ${
                mode === 'life'
                  ? 'bg-emerald-500 text-slate-950 shadow-md shadow-emerald-500/30'
                  : 'text-slate-300 hover:text-white hover:bg-slate-800/70'
              }`}
            >
              <Home className="w-3.5 h-3.5" />
              Vida
            </button>
            <button
              onClick={() => setMode('town')}
              className={`flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold transition cursor-pointer whitespace-nowrap ${
                mode === 'town'
                  ? 'bg-sky-500 text-slate-950 shadow-md shadow-sky-500/30'
                  : 'text-slate-300 hover:text-white hover:bg-slate-800/70'
              }`}
            >
              <Building2 className="w-3.5 h-3.5" />
              Poblado
            </button>
            <button
              onClick={() => setMode('build')}
              className={`flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-semibold transition cursor-pointer whitespace-nowrap ${
                mode === 'build'
                  ? 'bg-amber-400 text-slate-950 shadow-md shadow-amber-400/30'
                  : 'text-slate-300 hover:text-white hover:bg-slate-800/70'
              }`}
            >
              <Hammer className="w-3.5 h-3.5" />
              Construir
            </button>
          </div>
        )}
      </div>

      {/* Center: Time, Day, Speed & Weather */}
      <div className="pointer-events-auto glass-panel rounded-2xl px-2.5 py-1.5 flex items-center gap-2 shrink-0">
        <button
          onClick={cycleTimePreset}
          title="Cambiar hora del día (mañana / tarde / atardecer / noche)"
          className="flex items-center gap-1.5 px-1.5 py-0.5 rounded-xl hover:bg-slate-800/70 transition cursor-pointer whitespace-nowrap"
        >
          {timeIcon}
          <span className="font-mono font-bold text-xs text-white">{formatClock(timeOfDay)}</span>
          <span className="text-[11px] font-medium text-slate-400">D{day}</span>
        </button>

        <div className="flex items-center gap-0.5 bg-slate-900/70 p-0.5 rounded-xl border border-slate-700/50">
          {([0, 1, 2, 4] as const).map((sp) => (
            <button
              key={sp}
              onClick={() => setSimSpeed(sp)}
              title={sp === 0 ? 'Pausa (Espacio)' : `Velocidad ${sp}x`}
              className={`px-1.5 py-1 rounded-lg text-[11px] font-bold transition cursor-pointer flex items-center gap-0.5 ${
                simSpeed === sp
                  ? 'bg-sky-500 text-slate-950'
                  : 'text-slate-400 hover:text-white hover:bg-slate-800'
              }`}
            >
              {sp === 0 ? (
                <Pause className="w-3 h-3" />
              ) : sp === 1 ? (
                <Play className="w-3 h-3" />
              ) : (
                <>
                  <FastForward className="w-3 h-3" />
                  {sp}x
                </>
              )}
            </button>
          ))}
        </div>

        <button
          onClick={cycleWeather}
          title="Cambiar clima de Bilbao"
          className="flex items-center gap-1 px-2 py-1 rounded-xl bg-slate-800/60 hover:bg-slate-700/70 text-xs font-medium text-slate-200 transition cursor-pointer whitespace-nowrap"
        >
          {weatherIcon}
          <span className="hidden lg:inline">{weatherLabel}</span>
        </button>
      </div>

      {/* Right: Treasury, KPIs, Economy, Save, Quality, Sound */}
      <div className="pointer-events-auto glass-panel rounded-2xl px-2.5 py-1.5 flex items-center gap-1.5 shrink-0">
        <button
          onClick={() => setShowServerModal(true)}
          title={
            mpConnectedServer
              ? `Servidor persistente: ${mpConnectedServer.name} (${mpPlayers.length} online)`
              : 'Abrir Navegador de Servidores Persistentes Multijugador'
          }
          className={`flex items-center gap-1 px-2 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer whitespace-nowrap border ${
            mpConnectedServer
              ? 'bg-emerald-500/20 border-emerald-400/40 text-emerald-300 hover:bg-emerald-500/30'
              : 'bg-indigo-500/20 border-indigo-400/35 text-indigo-200 hover:bg-indigo-500/30'
          }`}
        >
          <Globe className="w-3.5 h-3.5" />
          {mpConnectedServer ? (
            <>
              <span className="max-w-[78px] truncate hidden xl:inline">{mpConnectedServer.name}</span>
              <span>{mpPlayers.length}</span>
            </>
          ) : (
            <span className="flex items-center gap-1">
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  mpSocketOnline ? 'bg-emerald-400' : 'bg-slate-400'
                }`}
              />
              Online
            </span>
          )}
        </button>

        <button
          onClick={() => setShowAuthModal(true)}
          title={authUser ? `Cuenta: ${authUser.email}` : 'Iniciar sesión o crear cuenta con Gmail'}
          className={`flex items-center gap-1.5 px-2 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer whitespace-nowrap border ${
            authUser
              ? 'bg-sky-500/15 border-sky-400/35 text-sky-200 hover:bg-sky-500/25'
              : 'bg-slate-800/80 border-slate-700/60 text-slate-200 hover:bg-slate-700'
          }`}
        >
          {authUser ? (
            <>
              <span
                className="w-2.5 h-2.5 rounded-full shrink-0 border border-white/40"
                style={{ backgroundColor: authUser.avatarColor }}
              />
              <span className="max-w-[68px] truncate hidden xl:inline">{authUser.displayName}</span>
            </>
          ) : (
            <>
              <User className="w-3.5 h-3.5 text-sky-400" />
              <span className="hidden xl:inline">Cuenta</span>
            </>
          )}
        </button>

        <button
          onClick={() => setShowEconomyModal(true)}
          title="Abrir Panel de Economía, Tiendas e Industria"
          className="flex items-center gap-1 px-2 py-1 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-400/30 text-emerald-300 font-bold text-xs transition cursor-pointer whitespace-nowrap"
        >
          <Coins className="w-3.5 h-3.5 text-emerald-400" />€{Math.round(treasury).toLocaleString('es-ES')}
        </button>

        <div
          title={`Energía generada: ${power.generated} kW / Consumo: ${power.consumed} kW`}
          className={`hidden lg:flex items-center gap-1 px-2 py-1 rounded-xl text-xs font-semibold border whitespace-nowrap ${
            power.net >= 0
              ? 'bg-slate-800/60 border-slate-700/50 text-emerald-300'
              : 'bg-rose-500/20 border-rose-400/40 text-rose-300 animate-pulse'
          }`}
        >
          <Zap className="w-3.5 h-3.5" />
          {power.net >= 0 ? `+${power.net}` : power.net} kW
        </div>

        <div className="hidden 2xl:flex items-center gap-2 px-2 text-xs text-slate-300 border-r border-slate-700/60 pr-2">
          <span className="flex items-center gap-1" title="Población del poblado">
            <Users className="w-3.5 h-3.5 text-sky-400" />
            {sims.length}
          </span>
          <span className="flex items-center gap-1" title="Felicidad vecinal media">
            <Heart className="w-3.5 h-3.5 text-rose-400" />
            {avgMood}%
          </span>
        </div>

        <button
          onClick={() => setShowEconomyModal(true)}
          title="Economía e Industria"
          className="flex items-center gap-1 px-2 py-1.5 rounded-xl bg-slate-800/70 hover:bg-slate-700 text-xs font-medium text-slate-200 transition cursor-pointer whitespace-nowrap"
        >
          <TrendingUp className="w-3.5 h-3.5 text-sky-400" />
          <span className="hidden xl:inline">Economía</span>
        </button>

        <button
          onClick={() => setShowSaveModal(true)}
          title="Guardar / Cargar / Exportar JSON"
          className="p-1.5 rounded-xl bg-slate-800/70 hover:bg-slate-700 text-slate-200 transition cursor-pointer"
        >
          <Save className="w-3.5 h-3.5" />
        </button>

        <button
          onClick={cycleQuality}
          title={`Calidad de gráficos: ${qualityLabel}`}
          className="hidden sm:flex items-center gap-1 px-2 py-1.5 rounded-xl bg-slate-800/70 hover:bg-slate-700 text-[11px] font-medium text-slate-300 transition cursor-pointer whitespace-nowrap"
        >
          <Sliders className="w-3.5 h-3.5 text-amber-300" />
          <span className="hidden xl:inline">{qualityLabel}</span>
        </button>

        <button
          onClick={toggleSound}
          title={soundEnabled ? 'Silenciar efectos' : 'Activar efectos'}
          className="p-1.5 rounded-xl bg-slate-800/70 hover:bg-slate-700 text-slate-200 transition cursor-pointer"
        >
          {soundEnabled ? <Volume2 className="w-3.5 h-3.5 text-emerald-400" /> : <VolumeX className="w-3.5 h-3.5 text-slate-500" />}
        </button>
      </div>
    </header>
  );
};
