import React, { useState } from 'react';
import {
  ArrowLeft,
  Bot,
  Building2,
  Camera,
  Cloud,
  CloudRain,
  Coins,
  Crown,
  Eye,
  FastForward,
  Gamepad2,
  Globe,
  Hammer,
  Heart,
  Home,
  Map,
  Menu,
  Moon,
  Music,
  Newspaper,
  Pause,
  Play,
  Save,
  Sliders,
  Sun,
  Sunset,
  TrendingUp,
  User,
  Users,
  Volume2,
  VolumeX,
  Wallet,
  X,
  Zap,
} from 'lucide-react';
import { useGameStore, computePowerSummary } from '../store/useGameStore';
import { BuildingVisionMode, GraphicsQuality, SeasonType, WeatherType } from '../types/game';
import {
  MAP_SECTORS,
  SEASON_META,
  createDefaultTownEconomy,
  getSeasonForDay,
  isAsteNagusiaActive,
  normalizeUnlockedSectors,
} from '../data/catalog';

function formatClock(hours: number): string {
  const h = Math.floor(hours) % 24;
  const m = Math.floor((hours - Math.floor(hours)) * 60);
  return `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}`;
}

export const TopBar: React.FC = () => {
  const mode = useGameStore((s) => s.mode);
  const buildingVision = useGameStore((s) => s.buildingVision);
  const day = useGameStore((s) => s.day);
  const timeOfDay = useGameStore((s) => s.timeOfDay);
  const simSpeed = useGameStore((s) => s.simSpeed);
  const treasury = useGameStore((s) => s.treasury);
  const weather = useGameStore((s) => s.weather);
  const buildings = useGameStore((s) => s.buildings);
  const economy = useGameStore((s) => s.economy) ?? createDefaultTownEconomy();
  const sims = useGameStore((s) => s.sims);
  const selectedSimId = useGameStore((s) => s.selectedSimId);
  const townControlMode = useGameStore((s) => s.townControlMode ?? 'ai');
  const unlockedSectors = useGameStore((s) => s.unlockedSectors);
  const graphicsQuality = useGameStore((s) => s.graphicsQuality);
  const soundEnabled = useGameStore((s) => s.soundEnabled);
  const ambienceEnabled = useGameStore((s) => s.ambienceEnabled);
  const seasonOverride = useGameStore((s) => s.seasonOverride);
  const touchControlsVisible = useGameStore((s) => s.touchControlsVisible);

  const setMode = useGameStore((s) => s.setMode);
  const setBuildingVision = useGameStore((s) => s.setBuildingVision);
  const exitInterior = useGameStore((s) => s.exitInterior);
  const setSimSpeed = useGameStore((s) => s.setSimSpeed);
  const setWeather = useGameStore((s) => s.setWeather);
  const setSeasonOverride = useGameStore((s) => s.setSeasonOverride);
  const setTimeOfDay = useGameStore((s) => s.setTimeOfDay);
  const setGraphicsQuality = useGameStore((s) => s.setGraphicsQuality);
  const toggleSound = useGameStore((s) => s.toggleSound);
  const toggleAmbience = useGameStore((s) => s.toggleAmbience);
  const setTouchControlsVisible = useGameStore((s) => s.setTouchControlsVisible);
  const setShowEconomyModal = useGameStore((s) => s.setShowEconomyModal);
  const setShowMapModal = useGameStore((s) => s.setShowMapModal);
  const setShowSaveModal = useGameStore((s) => s.setShowSaveModal);
  const setShowServerModal = useGameStore((s) => s.setShowServerModal);
  const setShowAuthModal = useGameStore((s) => s.setShowAuthModal);
  const setShowChronicleModal = useGameStore((s) => s.setShowChronicleModal);
  const setPhotoMode = useGameStore((s) => s.setPhotoMode);
  const authUser = useGameStore((s) => s.authUser);
  const mpConnectedServer = useGameStore((s) => s.mpConnectedServer);
  const mpPlayers = useGameStore((s) => s.mpPlayers);
  const mpSocketOnline = useGameStore((s) => s.mpSocketOnline);

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const power = computePowerSummary(buildings, economy.policies.greenEnergyBonus);
  const myPlayerId = authUser?.id ?? useGameStore.getState().mpProfile.playerId;
  const activeSim =
    sims.find((s) => s.id === selectedSimId && s.ownerPlayerId === myPlayerId) ??
    sims.find((s) => s.ownerPlayerId === myPlayerId) ??
    null;
  const sectorsCount = normalizeUnlockedSectors(unlockedSectors).length;
  const avgMood =
    sims.length > 0 ? Math.round(sims.reduce((sum, sim) => sum + sim.mood, 0) / sims.length) : 80;

  const cycleBuildingVision = () => {
    const order: BuildingVisionMode[] = ['auto', 'cutaway', 'exterior'];
    setBuildingVision(order[(order.indexOf(buildingVision) + 1) % order.length]);
  };
  const visionLabel =
    buildingVision === 'auto' ? 'Auto' : buildingVision === 'cutaway' ? 'Interiores' : 'Tejados';

  const cycleWeather = () => {
    const order: WeatherType[] = ['sunny', 'cloudy', 'rain'];
    setWeather(order[(order.indexOf(weather) + 1) % order.length]);
  };

  const activeSeason = getSeasonForDay(day, seasonOverride);
  const seasonMeta = SEASON_META[activeSeason];
  const asteNagusia = isAsteNagusiaActive(day, timeOfDay, seasonOverride);
  const cycleSeason = () => {
    const order: SeasonType[] = ['spring', 'summer', 'autumn', 'winter'];
    setSeasonOverride(order[(order.indexOf(activeSeason) + 1) % order.length]);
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
    <header className="pointer-events-none fixed top-0 left-0 right-0 z-30 safe-top px-2 sm:px-2.5 flex flex-col gap-1.5">
      {/* Main Top Row */}
      <div className="flex items-center justify-between gap-1.5 sm:gap-2">
        {/* Left: Brand & Mode Switcher */}
        <div className="pointer-events-auto glass-panel rounded-2xl px-1.5 sm:px-2.5 py-1 sm:py-1.5 flex items-center gap-1.5 sm:gap-2 shrink-0 min-w-0">
          <div className="hidden sm:flex items-center gap-2 pr-2 border-r border-slate-700/60">
            <div className="w-6 h-6 sm:w-7 sm:h-7 rounded-xl bg-gradient-to-br from-emerald-400 via-sky-500 to-indigo-600 flex items-center justify-center shadow-lg shadow-sky-500/20 font-display font-extrabold text-[11px] sm:text-xs text-white">
              BS
            </div>
            <div className="leading-tight hidden 2xl:block">
              <div className="font-display font-bold text-sm tracking-tight text-white">
                BilboSimLife <span className="text-sky-400">3D</span>
              </div>
              <div className="text-[10px] text-slate-400">Vida · Poblado · Industria</div>
            </div>
          </div>

          <div className="flex items-center gap-0.5 bg-slate-900/70 p-0.5 rounded-xl border border-slate-700/50">
            <button
              onClick={() => setMode('life')}
              title="Vivir con tu Baski"
              className={`flex items-center gap-1 px-1.5 sm:px-2.5 py-1 rounded-lg text-[11px] sm:text-xs font-semibold transition cursor-pointer whitespace-nowrap ${
                mode === 'life'
                  ? 'bg-emerald-500 text-slate-950 shadow-md shadow-emerald-500/30'
                  : 'text-slate-300 hover:text-white hover:bg-slate-800/70'
              }`}
            >
              <Home className="w-3.5 h-3.5 shrink-0" />
              <span>Vida</span>
            </button>
            <button
              onClick={() => setMode('town')}
              title="Gestionar Poblado, Tiendas e Industria"
              className={`flex items-center gap-1 px-1.5 sm:px-2.5 py-1 rounded-lg text-[11px] sm:text-xs font-semibold transition cursor-pointer whitespace-nowrap ${
                mode === 'town'
                  ? 'bg-sky-500 text-slate-950 shadow-md shadow-sky-500/30'
                  : 'text-slate-300 hover:text-white hover:bg-slate-800/70'
              }`}
            >
              <Building2 className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden sm:inline">Poblado</span>
              <span className="sm:hidden">Industria</span>
            </button>
            <button
              onClick={() => setMode('build')}
              title="Construir edificios y carreteras"
              className={`flex items-center gap-1 px-1.5 sm:px-2.5 py-1 rounded-lg text-[11px] sm:text-xs font-semibold transition cursor-pointer whitespace-nowrap ${
                mode === 'build'
                  ? 'bg-amber-400 text-slate-950 shadow-md shadow-amber-400/30'
                  : 'text-slate-300 hover:text-white hover:bg-slate-800/70'
              }`}
            >
              <Hammer className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden sm:inline">Construir</span>
              <span className="sm:hidden">Obra</span>
            </button>
          </div>

          {mode === 'interior' ? (
            <button
              onClick={exitInterior}
              title="Salir de la Vista Interior"
              className="hidden sm:flex items-center gap-1 px-2 py-1 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/40 text-amber-200 text-xs font-semibold transition cursor-pointer whitespace-nowrap"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span className="hidden xl:inline">Salir Interior</span>
              <span className="xl:hidden">Salir</span>
            </button>
          ) : (
            <button
              onClick={cycleBuildingVision}
              title="Cambiar visión de edificios: Auto (abre al entrar tu Baski) · Interiores · Tejados"
              className={`hidden xl:flex items-center gap-1 px-2 py-1 rounded-xl text-[11px] font-bold border transition cursor-pointer whitespace-nowrap ${
                buildingVision === 'cutaway'
                  ? 'bg-sky-500/25 border-sky-400/50 text-sky-200'
                  : buildingVision === 'auto'
                    ? 'bg-emerald-500/15 border-emerald-400/35 text-emerald-200'
                    : 'bg-slate-800/80 border-slate-700/60 text-slate-300'
              }`}
            >
              <Eye className="w-3.5 h-3.5 shrink-0" />
              <span>{visionLabel}</span>
            </button>
          )}
        </div>

        {/* Center (Desktop lg+): Time, Day, Speed & Weather */}
        <div className="pointer-events-auto hidden lg:flex glass-panel rounded-2xl px-2.5 py-1.5 items-center gap-2 shrink-0">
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
            title={`Clima: ${weatherLabel} (Clic para cambiar)`}
            className="flex items-center gap-1 px-1.5 py-1 rounded-xl bg-slate-800/60 hover:bg-slate-700/70 text-xs font-medium text-slate-200 transition cursor-pointer whitespace-nowrap"
          >
            {weatherIcon}
            <span className="hidden xl:inline">{weatherLabel}</span>
          </button>

          <button
            onClick={cycleSeason}
            title={`${seasonMeta.label}: ${seasonMeta.desc} (Clic para cambiar estación)`}
            className="flex items-center gap-1 px-1.5 py-1 rounded-xl bg-slate-800/60 hover:bg-slate-700/70 text-xs font-bold text-slate-100 transition cursor-pointer whitespace-nowrap"
          >
            <span>{seasonMeta.icon}</span>
            <span className="hidden 2xl:inline">{seasonMeta.label.slice(0, 4)}</span>
            {asteNagusia && <span className="text-[10px] text-amber-300">🎆</span>}
          </button>
        </div>

        {/* Right: Treasury, Online, Account & Tools */}
        <div className="pointer-events-auto glass-panel rounded-2xl px-1.5 sm:px-2.5 py-1 sm:py-1.5 flex items-center gap-1 sm:gap-1.5 shrink-0">
          <button
            onClick={() => setShowServerModal(true)}
            title={
              mpConnectedServer
                ? `Servidor persistente: ${mpConnectedServer.name} (${mpPlayers.length} online)`
                : 'Abrir Navegador de Servidores Persistentes Multijugador'
            }
            className={`flex items-center gap-1 px-2 py-1 sm:py-1.5 rounded-xl text-[11px] sm:text-xs font-bold transition cursor-pointer whitespace-nowrap border ${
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
                <span className="hidden sm:inline">Online</span>
              </span>
            )}
          </button>

          <button
            onClick={() => setShowAuthModal(true)}
            title={authUser ? `Cuenta: ${authUser.email}` : 'Iniciar sesión o crear cuenta con Gmail'}
            className={`hidden sm:flex items-center gap-1.5 px-2 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer whitespace-nowrap border ${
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

          {mode === 'life' && activeSim ? (
            <div
              title={`Cartera personal de ${activeSim.name} (paga sus muebles, ampliaciones e impuestos)`}
              className="hidden sm:flex items-center gap-1 px-2 py-1 rounded-xl bg-amber-500/15 border border-amber-400/35 text-amber-200 font-bold text-[11px] sm:text-xs whitespace-nowrap"
            >
              <Wallet className="w-3.5 h-3.5 text-amber-400" />
              €{Math.round(activeSim.wallet).toLocaleString('es-ES')}
            </div>
          ) : (
            <button
              onClick={() => setShowMapModal(true)}
              title="Ampliar Mapa por Cuadrículas"
              className="hidden sm:flex items-center gap-1 px-2 py-1 rounded-xl bg-sky-500/15 hover:bg-sky-500/25 border border-sky-400/35 text-sky-200 font-bold text-[11px] sm:text-xs transition cursor-pointer whitespace-nowrap"
            >
              <Map className="w-3.5 h-3.5 text-sky-400" />
              {sectorsCount}/{MAP_SECTORS.length}
            </button>
          )}

          <button
            onClick={() => setShowEconomyModal(true)}
            title={
              townControlMode === 'ai'
                ? 'Tesorería Municipal (dirigida por IA Alcaldesa)'
                : 'Tesorería Municipal (Control Admin Manual)'
            }
            className="flex items-center gap-1 px-2 py-1 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-400/30 text-emerald-300 font-bold text-[11px] sm:text-xs transition cursor-pointer whitespace-nowrap"
          >
            {townControlMode === 'ai' ? (
              <Bot className="w-3.5 h-3.5 text-sky-400 hidden sm:inline" />
            ) : (
              <Crown className="w-3.5 h-3.5 text-amber-400 hidden sm:inline" />
            )}
            <Coins className="w-3.5 h-3.5 text-emerald-400" />€{Math.round(treasury).toLocaleString('es-ES')}
          </button>

          <div
            title={`Energía generada: ${power.generated} kW / Consumo: ${power.consumed} kW`}
            className={`hidden 2xl:flex items-center gap-1 px-2 py-1 rounded-xl text-xs font-semibold border whitespace-nowrap ${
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
            className="hidden 2xl:flex items-center gap-1 px-2 py-1.5 rounded-xl bg-slate-800/70 hover:bg-slate-700 text-xs font-medium text-slate-200 transition cursor-pointer whitespace-nowrap"
          >
            <TrendingUp className="w-3.5 h-3.5 text-sky-400" />
            <span>Economía</span>
          </button>

          <button
            onClick={() => setShowSaveModal(true)}
            title="Guardar / Cargar / Exportar JSON"
            className="hidden 2xl:flex p-1.5 rounded-xl bg-slate-800/70 hover:bg-slate-700 text-slate-200 transition cursor-pointer"
          >
            <Save className="w-3.5 h-3.5" />
          </button>

          <button
            onClick={cycleQuality}
            title={`Calidad de gráficos: ${qualityLabel}`}
            className="hidden 2xl:flex items-center gap-1 px-2 py-1.5 rounded-xl bg-slate-800/70 hover:bg-slate-700 text-[11px] font-medium text-slate-300 transition cursor-pointer whitespace-nowrap"
          >
            <Sliders className="w-3.5 h-3.5 text-amber-300" />
            <span>{qualityLabel}</span>
          </button>

          <button
            onClick={() => setTouchControlsVisible(!touchControlsVisible)}
            title={touchControlsVisible ? 'Ocultar controles táctiles' : 'Mostrar controles táctiles'}
            className={`hidden 2xl:flex p-1.5 rounded-xl transition cursor-pointer border ${
              touchControlsVisible
                ? 'bg-emerald-500/20 border-emerald-400/40 text-emerald-300'
                : 'bg-slate-800/70 border-transparent hover:bg-slate-700 text-slate-400'
            }`}
          >
            <Gamepad2 className="w-3.5 h-3.5" />
          </button>

          <button
            onClick={toggleAmbience}
            title={ambienceEnabled ? 'Pausar música y ambiente 3D' : 'Activar música relajante y ambiente 3D'}
            className="hidden 2xl:flex p-1.5 rounded-xl bg-slate-800/70 hover:bg-slate-700 text-slate-200 transition cursor-pointer"
          >
            <Music className={`w-3.5 h-3.5 ${ambienceEnabled && soundEnabled ? 'text-amber-300' : 'text-slate-500'}`} />
          </button>

          <button
            onClick={toggleSound}
            title={soundEnabled ? 'Silenciar efectos' : 'Activar efectos'}
            className="hidden 2xl:flex p-1.5 rounded-xl bg-slate-800/70 hover:bg-slate-700 text-slate-200 transition cursor-pointer"
          >
            {soundEnabled ? <Volume2 className="w-3.5 h-3.5 text-emerald-400" /> : <VolumeX className="w-3.5 h-3.5 text-slate-500" />}
          </button>

          {/* Compact Overflow Menu Toggle (< 2xl) so TopBar NEVER clips horizontally at 1280–1440px! */}
          <button
            onClick={() => setMobileMenuOpen((v) => !v)}
            aria-label="Más opciones"
            title="Más opciones (Energía, Crónica, Guardar, Calidad, Sonido, Foto)"
            className={`2xl:hidden p-1.5 rounded-xl transition cursor-pointer border ${
              mobileMenuOpen
                ? 'bg-sky-500 text-slate-950 border-sky-400'
                : 'bg-slate-800/80 border-slate-700/50 text-slate-200'
            }`}
          >
            {mobileMenuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {/* Mobile / Tablet Compact Sub-Bar (< lg): Time, Speed, Weather & Quick Toggles */}
      <div className="flex lg:hidden items-center justify-between gap-1.5">
        <div className="pointer-events-auto glass-panel rounded-xl px-2 py-1 flex items-center gap-1.5 shrink-0">
          <button
            onClick={cycleTimePreset}
            title="Cambiar hora del día"
            className="flex items-center gap-1 px-1 py-0.5 rounded-lg hover:bg-slate-800/70 transition cursor-pointer whitespace-nowrap"
          >
            {timeIcon}
            <span className="font-mono font-bold text-[11px] text-white">{formatClock(timeOfDay)}</span>
            <span className="text-[10px] font-medium text-slate-400">D{day}</span>
          </button>

          <div className="flex items-center gap-0.5 bg-slate-900/75 p-0.5 rounded-lg border border-slate-700/50">
            {([0, 1, 2, 4] as const).map((sp) => (
              <button
                key={sp}
                onClick={() => setSimSpeed(sp)}
                className={`px-1.5 py-0.5 rounded-md text-[10px] font-bold transition cursor-pointer flex items-center gap-0.5 ${
                  simSpeed === sp
                    ? 'bg-sky-500 text-slate-950'
                    : 'text-slate-400 hover:text-white'
                }`}
              >
                {sp === 0 ? (
                  <Pause className="w-2.5 h-2.5" />
                ) : sp === 1 ? (
                  <Play className="w-2.5 h-2.5" />
                ) : (
                  <>{sp}x</>
                )}
              </button>
            ))}
          </div>

          <button
            onClick={cycleWeather}
            title={`Clima: ${weatherLabel}`}
            className="p-1 rounded-lg bg-slate-800/70 text-slate-200 cursor-pointer"
          >
            {weatherIcon}
          </button>
        </div>

        <div className="pointer-events-auto glass-panel rounded-xl px-1.5 py-1 flex items-center gap-1 shrink-0">
          <span
            className={`flex items-center gap-0.5 px-1.5 py-0.5 rounded-lg text-[10px] font-bold ${
              power.net >= 0 ? 'text-emerald-300' : 'bg-rose-500/20 text-rose-300 animate-pulse'
            }`}
          >
            <Zap className="w-3 h-3" />
            {power.net >= 0 ? `+${power.net}` : power.net}
          </span>

          <button
            onClick={() => setTouchControlsVisible(!touchControlsVisible)}
            title={touchControlsVisible ? 'Ocultar controles táctiles' : 'Mostrar controles táctiles'}
            className={`p-1 rounded-lg transition cursor-pointer ${
              touchControlsVisible
                ? 'bg-emerald-500/25 text-emerald-300'
                : 'bg-slate-800/70 text-slate-400'
            }`}
          >
            <Gamepad2 className="w-3.5 h-3.5" />
          </button>

          <button
            onClick={toggleAmbience}
            title={ambienceEnabled ? 'Pausar música y ambiente 3D' : 'Activar música relajante y ambiente 3D'}
            className="hidden 2xl:flex p-1.5 rounded-xl bg-slate-800/70 hover:bg-slate-700 text-slate-200 transition cursor-pointer"
          >
            <Music className={`w-3.5 h-3.5 ${ambienceEnabled && soundEnabled ? 'text-amber-300' : 'text-slate-500'}`} />
          </button>

          <button
            onClick={toggleSound}
            title={soundEnabled ? 'Silenciar' : 'Activar sonido'}
            className="p-1 rounded-lg bg-slate-800/70 text-slate-200 cursor-pointer"
          >
            {soundEnabled ? <Volume2 className="w-3.5 h-3.5 text-emerald-400" /> : <VolumeX className="w-3.5 h-3.5 text-slate-500" />}
          </button>
        </div>
      </div>

      {/* Compact Overflow Dropdown Drawer (< 2xl) */}
      {mobileMenuOpen && (
        <div className="pointer-events-auto 2xl:hidden self-end glass-panel rounded-2xl p-2.5 w-64 border border-slate-700/70 flex flex-col gap-2 shadow-2xl">
          <div className="flex items-center justify-between px-1 pb-1.5 border-b border-slate-800 text-[11px] text-slate-300">
            <span className="flex items-center gap-1">
              <Users className="w-3.5 h-3.5 text-sky-400" /> {sims.length} Baskis
            </span>
            <span className="flex items-center gap-1">
              <Heart className="w-3.5 h-3.5 text-rose-400" /> {avgMood}% ánimo
            </span>
            <span className={power.net >= 0 ? 'text-emerald-300 font-bold' : 'text-rose-300 font-bold'}>
              {power.net >= 0 ? `+${power.net}` : power.net} kW
            </span>
          </div>

          <div className="grid grid-cols-2 gap-1.5 text-xs">
            <button
              onClick={() => {
                setMobileMenuOpen(false);
                setShowAuthModal(true);
              }}
              className="flex items-center gap-1.5 px-2.5 py-2 rounded-xl bg-slate-800/80 hover:bg-slate-700 text-slate-100 font-semibold cursor-pointer"
            >
              <User className="w-3.5 h-3.5 text-sky-400 shrink-0" />
              <span className="truncate">{authUser ? authUser.displayName : 'Cuenta'}</span>
            </button>

            <button
              onClick={() => {
                setMobileMenuOpen(false);
                setShowEconomyModal(true);
              }}
              className="flex items-center gap-1.5 px-2.5 py-2 rounded-xl bg-slate-800/80 hover:bg-slate-700 text-slate-100 font-semibold cursor-pointer"
            >
              <TrendingUp className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              Economía
            </button>

            <button
              onClick={() => {
                setMobileMenuOpen(false);
                setShowSaveModal(true);
              }}
              className="flex items-center gap-1.5 px-2.5 py-2 rounded-xl bg-slate-800/80 hover:bg-slate-700 text-slate-100 font-semibold cursor-pointer"
            >
              <Save className="w-3.5 h-3.5 text-amber-300 shrink-0" />
              Guardar
            </button>

            <button
              onClick={cycleQuality}
              className="flex items-center gap-1.5 px-2.5 py-2 rounded-xl bg-slate-800/80 hover:bg-slate-700 text-slate-100 font-semibold cursor-pointer"
            >
              <Sliders className="w-3.5 h-3.5 text-amber-300 shrink-0" />
              {qualityLabel}
            </button>

            <button
              onClick={cycleWeather}
              className="flex items-center gap-1.5 px-2.5 py-2 rounded-xl bg-slate-800/80 hover:bg-slate-700 text-slate-100 font-semibold cursor-pointer"
            >
              {weatherIcon}
              {weatherLabel}
            </button>

            <button
              onClick={() => {
                setMobileMenuOpen(false);
                setShowChronicleModal(true);
              }}
              className="flex items-center gap-1.5 px-2.5 py-2 rounded-xl bg-slate-800/80 hover:bg-slate-700 text-slate-100 font-semibold cursor-pointer"
            >
              <Newspaper className="w-3.5 h-3.5 text-sky-400 shrink-0" />
              Crónica
            </button>

            <button
              onClick={() => {
                setMobileMenuOpen(false);
                setPhotoMode(true);
              }}
              className="flex items-center gap-1.5 px-2.5 py-2 rounded-xl bg-slate-800/80 hover:bg-slate-700 text-slate-100 font-semibold cursor-pointer"
            >
              <Camera className="w-3.5 h-3.5 text-amber-300 shrink-0" />
              Modo Foto
            </button>

            <button
              onClick={toggleAmbience}
              className="flex items-center gap-1.5 px-2.5 py-2 rounded-xl bg-slate-800/80 hover:bg-slate-700 text-slate-100 font-semibold cursor-pointer"
            >
              <Music className={`w-3.5 h-3.5 shrink-0 ${ambienceEnabled ? 'text-amber-300' : 'text-slate-500'}`} />
              Música: {ambienceEnabled ? 'ON' : 'OFF'}
            </button>

            <button
              onClick={cycleSeason}
              className="flex items-center gap-1.5 px-2.5 py-2 rounded-xl bg-slate-800/80 hover:bg-slate-700 text-slate-100 font-semibold cursor-pointer"
            >
              <span>{seasonMeta.icon}</span>
              {seasonMeta.label}
            </button>

            <button
              onClick={toggleSound}
              className="flex items-center gap-1.5 px-2.5 py-2 rounded-xl bg-slate-800/80 hover:bg-slate-700 text-slate-100 font-semibold cursor-pointer"
            >
              {soundEnabled ? <Volume2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" /> : <VolumeX className="w-3.5 h-3.5 text-slate-500 shrink-0" />}
              Sonido: {soundEnabled ? 'ON' : 'OFF'}
            </button>

            <button
              onClick={() => setTouchControlsVisible(!touchControlsVisible)}
              className={`flex items-center gap-1.5 px-2.5 py-2 rounded-xl font-semibold cursor-pointer ${
                touchControlsVisible
                  ? 'bg-emerald-500/20 border border-emerald-400/40 text-emerald-200'
                  : 'bg-slate-800/80 text-slate-300'
              }`}
            >
              <Gamepad2 className="w-3.5 h-3.5 shrink-0" />
              Táctil: {touchControlsVisible ? 'ON' : 'OFF'}
            </button>
          </div>
        </div>
      )}
    </header>
  );
};
