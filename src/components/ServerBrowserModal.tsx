import React, { useState } from 'react';
import {
  Clock,
  Coins,
  Database,
  Globe,
  Lock,
  LogOut,
  Plus,
  RefreshCw,
  RotateCcw,
  Server,
  Shield,
  Sparkles,
  User,
  Users,
  X,
} from 'lucide-react';
import { useGameStore } from '../store/useGameStore';

const PLAYER_COLORS = ['#38bdf8', '#10b981', '#f59e0b', '#e11d48', '#a855f7', '#ec4899', '#14b8a6'];

export const ServerBrowserModal: React.FC = () => {
  const show = useGameStore((s) => s.showServerModal);
  const setShow = useGameStore((s) => s.setShowServerModal);
  const mpSocketOnline = useGameStore((s) => s.mpSocketOnline);
  const mpStorageKind = useGameStore((s) => s.mpStorageKind);
  const mpServerList = useGameStore((s) => s.mpServerList);
  const mpConnectedServer = useGameStore((s) => s.mpConnectedServer);
  const mpProfile = useGameStore((s) => s.mpProfile);
  const mpPingMs = useGameStore((s) => s.mpPingMs);
  const authUser = useGameStore((s) => s.authUser);
  const townControlMode = useGameStore((s) => s.townControlMode ?? 'ai');

  const updatePlayerProfile = useGameStore((s) => s.updatePlayerProfile);
  const setShowAuthModal = useGameStore((s) => s.setShowAuthModal);
  const openBaskiCreator = useGameStore((s) => s.openBaskiCreator);
  const refreshServers = useGameStore((s) => s.refreshServers);
  const joinMultiplayerServer = useGameStore((s) => s.joinMultiplayerServer);
  const createAndJoinServer = useGameStore((s) => s.createAndJoinServer);
  const leaveMultiplayerServer = useGameStore((s) => s.leaveMultiplayerServer);
  const resetActiveServer = useGameStore((s) => s.resetActiveServer);

  const [tab, setTab] = useState<'list' | 'create'>('list');
  const [confirmResetSrv, setConfirmResetSrv] = useState(false);
  const [newName, setNewName] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [alwaysRunning, setAlwaysRunning] = useState(true);
  const [passwordPrompts, setPasswordPrompts] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (!show) return null;

  const handleJoin = async (serverId: string) => {
    setBusy(true);
    setErrorMsg(null);
    const res = await joinMultiplayerServer(serverId, passwordPrompts[serverId]);
    setBusy(false);
    if (!res.ok) setErrorMsg(res.error ?? 'Error de conexión');
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newName.trim().length < 2) {
      setErrorMsg('Escribe un nombre de al menos 2 caracteres.');
      return;
    }
    setBusy(true);
    setErrorMsg(null);
    const res = await createAndJoinServer({
      name: newName.trim(),
      description: newDesc.trim() || 'Poblado persistente multijugador en La Ría.',
      password: newPassword.trim() || undefined,
      alwaysRunning,
    });
    setBusy(false);
    if (!res.ok) {
      setErrorMsg(res.error ?? 'No se pudo crear el servidor');
    } else {
      setNewName('');
      setNewDesc('');
      setNewPassword('');
      setTab('list');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 backdrop-blur-sm p-2.5 sm:p-4">
      <div className="glass-panel rounded-2xl sm:rounded-3xl w-full max-w-3xl max-h-[92dvh] flex flex-col overflow-hidden border border-slate-700/70">
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 sm:px-6 sm:py-4 border-b border-slate-700/60 gap-2">
          <div className="min-w-0">
            <h2 className="font-display font-extrabold text-base sm:text-xl text-white flex items-center gap-2">
              <Globe className="w-5 h-5 text-emerald-400 shrink-0" />
              <span className="truncate">Servidores Multijugador</span>
            </h2>
            <div className="flex flex-wrap items-center gap-2 mt-1 text-[11px] text-slate-400">
              <span className="flex items-center gap-1">
                <span
                  className={`w-2 h-2 rounded-full ${
                    mpSocketOnline ? 'bg-emerald-400 animate-pulse' : 'bg-rose-500'
                  }`}
                />
                {mpSocketOnline ? `Red online${mpPingMs ? ` (${mpPingMs} ms)` : ''}` : 'Conectando...'}
              </span>
              <span>•</span>
              <span className="flex items-center gap-1 text-sky-300">
                <Database className="w-3 h-3" />
                {mpStorageKind === 'postgres' ? 'PostgreSQL Cloud' : 'Disco Persistente'}
              </span>
            </div>
          </div>
          <button
            onClick={() => setShow(false)}
            className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Player Identity & Baski Bar */}
        <div className="px-4 py-2.5 sm:px-6 sm:py-3 bg-slate-900/65 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5 flex-1 min-w-[160px]">
            <span
              className="w-8 h-8 rounded-full shrink-0 border-2 border-white/30 shadow"
              style={{ backgroundColor: mpProfile.color }}
            />
            <div className="flex flex-col min-w-0 flex-1">
              <span className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold truncate">
                {authUser ? `Cuenta: ${authUser.email}` : 'Tu nombre de Baski'}
              </span>
              <input
                type="text"
                value={mpProfile.name}
                maxLength={22}
                onChange={(e) => updatePlayerProfile({ name: e.target.value })}
                className="bg-transparent text-sm font-bold text-white focus:outline-none border-b border-slate-700 focus:border-sky-400 pb-0.5 w-full max-w-[180px]"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1.5 mr-1">
              {PLAYER_COLORS.map((c) => (
                <button
                  key={c}
                  onClick={() => updatePlayerProfile({ color: c })}
                  className={`w-5 h-5 sm:w-4 sm:h-4 rounded-full cursor-pointer transition ${
                    mpProfile.color === c ? 'ring-2 ring-white scale-110' : 'opacity-70 hover:opacity-100'
                  }`}
                  style={{ backgroundColor: c }}
                  title="Elegir color de emblema"
                />
              ))}
            </div>
            <button
              onClick={() => openBaskiCreator({ mode: 'account' })}
              className="px-2.5 py-1.5 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/40 text-amber-200 text-xs font-bold flex items-center gap-1 cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5" />
              Mi Baski 3D
            </button>
            <button
              onClick={() => setShowAuthModal(true)}
              className="px-2.5 py-1.5 rounded-xl bg-sky-500/20 hover:bg-sky-500/30 border border-sky-400/40 text-sky-200 text-xs font-bold flex items-center gap-1 cursor-pointer"
            >
              <User className="w-3.5 h-3.5" />
              {authUser ? 'Cuenta' : 'Entrar'}
            </button>
          </div>
        </div>

        {/* Tabs */}
        <div className="px-4 sm:px-6 pt-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1 bg-slate-900/75 p-1 rounded-xl border border-slate-800">
            <button
              onClick={() => {
                setTab('list');
                setErrorMsg(null);
              }}
              className={`px-2.5 sm:px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer transition ${
                tab === 'list' ? 'bg-sky-500 text-slate-950' : 'text-slate-300 hover:text-white'
              }`}
            >
              <Server className="w-3.5 h-3.5" />
              Activos ({mpServerList.length})
            </button>
            <button
              onClick={() => {
                setTab('create');
                setErrorMsg(null);
              }}
              className={`px-2.5 sm:px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 cursor-pointer transition ${
                tab === 'create' ? 'bg-emerald-500 text-slate-950' : 'text-slate-300 hover:text-white'
              }`}
            >
              <Plus className="w-3.5 h-3.5" />
              Crear Servidor
            </button>
          </div>

          {tab === 'list' && (
            <button
              onClick={() => void refreshServers()}
              className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs text-slate-200 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Actualizar
            </button>
          )}
        </div>

        {/* Body */}
        <div className="p-4 sm:p-6 pt-3 sm:pt-4 overflow-y-auto flex-1 flex flex-col gap-3">
          {errorMsg && (
            <div className="px-3.5 py-2 rounded-xl bg-rose-500/20 border border-rose-400/40 text-xs text-rose-200">
              {errorMsg}
            </div>
          )}

          {tab === 'list' ? (
            mpServerList.length === 0 ? (
              <div className="text-center py-10 text-slate-400 text-sm">
                {mpSocketOnline
                  ? 'Aún no hay servidores creados. ¡Crea el primero!'
                  : 'No se pudo contactar con el backend multijugador. Puedes seguir jugando en Modo Solitario.'}
              </div>
            ) : (
              mpServerList.map((srv) => {
                const isCurrent = mpConnectedServer?.id === srv.id;
                return (
                  <div
                    key={srv.id}
                    className={`rounded-2xl p-4 border transition flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                      isCurrent
                        ? 'bg-emerald-500/15 border-emerald-400/50'
                        : 'bg-slate-900/75 border-slate-800 hover:border-slate-600'
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-display font-bold text-base text-white truncate">{srv.name}</h3>
                        {srv.alwaysRunning && (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-indigo-500/20 text-indigo-300 border border-indigo-400/30">
                            24/7 Persistente
                          </span>
                        )}
                        {srv.hasPassword && (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/20 text-amber-300 flex items-center gap-0.5">
                            <Lock className="w-2.5 h-2.5" /> Privado
                          </span>
                        )}
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/20 text-emerald-300 flex items-center gap-1">
                          <Users className="w-3 h-3" /> {srv.onlineCount} online
                        </span>
                      </div>

                      <p className="text-xs text-slate-400 mt-1">{srv.description}</p>

                      <div className="flex flex-wrap items-center gap-3 mt-2 text-[11px] text-slate-300">
                        <span className="flex items-center gap-1">
                          <Clock className="w-3 h-3 text-sky-400" /> Día {srv.day}
                        </span>
                        <span className="flex items-center gap-1 text-emerald-400 font-semibold">
                          <Coins className="w-3 h-3" /> €{srv.treasury.toLocaleString('es-ES')}
                        </span>
                        <span>{srv.population} Baskis · {srv.buildingCount} edificios</span>
                        {srv.onlinePlayers.length > 0 && (
                          <span className="flex items-center gap-1">
                            {srv.onlinePlayers.slice(0, 4).map((p, idx) => (
                              <span
                                key={idx}
                                className="px-1.5 py-0.5 rounded-md bg-slate-800 text-[10px] font-semibold"
                                style={{ color: p.color }}
                              >
                                {p.name}
                              </span>
                            ))}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {srv.hasPassword && !isCurrent && (
                        <input
                          type="password"
                          placeholder="Clave..."
                          value={passwordPrompts[srv.id] ?? ''}
                          onChange={(e) =>
                            setPasswordPrompts((prev) => ({ ...prev, [srv.id]: e.target.value }))
                          }
                          className="w-24 px-2.5 py-1.5 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white"
                        />
                      )}
                      {isCurrent ? (
                        <div className="flex flex-wrap items-center gap-1.5">
                          {townControlMode === 'admin' &&
                            (confirmResetSrv ? (
                              <div className="flex items-center gap-1 px-2 py-1 rounded-xl bg-rose-500/20 border border-rose-400/60">
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={async () => {
                                    setBusy(true);
                                    const res = await resetActiveServer();
                                    setBusy(false);
                                    setConfirmResetSrv(false);
                                    if (!res.ok) setErrorMsg(res.error ?? 'No se pudo resetear');
                                  }}
                                  className="px-2 py-1 rounded-lg bg-rose-500 hover:bg-rose-400 text-white text-[11px] font-extrabold cursor-pointer"
                                >
                                  Confirmar
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmResetSrv(false)}
                                  className="px-2 py-1 rounded-lg bg-slate-800 text-slate-200 text-[11px] font-bold cursor-pointer"
                                >
                                  No
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => setConfirmResetSrv(true)}
                                title="Resetear este servidor al Día 1 (solo Admin)"
                                className="px-2.5 py-2 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/45 text-amber-200 text-xs font-bold flex items-center gap-1 cursor-pointer"
                              >
                                <RotateCcw className="w-3.5 h-3.5" />
                                Resetear
                              </button>
                            ))}
                          <button
                            onClick={leaveMultiplayerServer}
                            className="px-3.5 py-2 rounded-xl bg-rose-500/20 hover:bg-rose-500/30 border border-rose-400/40 text-rose-200 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                          >
                            <LogOut className="w-3.5 h-3.5" />
                            Salir
                          </button>
                        </div>
                      ) : (
                        <button
                          disabled={busy || !mpSocketOnline}
                          onClick={() => void handleJoin(srv.id)}
                          className="px-4 py-2 rounded-xl bg-gradient-to-r from-emerald-500 to-sky-500 hover:from-emerald-400 hover:to-sky-400 disabled:opacity-40 text-slate-950 text-xs font-extrabold cursor-pointer transition"
                        >
                          Unirse
                        </button>
                      )}
                    </div>
                  </div>
                );
              })
            )
          ) : (
            <form onSubmit={(e) => void handleCreate(e)} className="flex flex-col gap-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  Nombre del poblado / servidor persistente
                </label>
                <input
                  type="text"
                  required
                  maxLength={42}
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="Ej: Bilbao Metro 2026, Pueblo de Amigos..."
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-sm text-white focus:outline-none focus:border-emerald-400"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">
                  Descripción
                </label>
                <input
                  type="text"
                  maxLength={140}
                  value={newDesc}
                  onChange={(e) => setNewDesc(e.target.value)}
                  placeholder="Cooperativo de comercio, industria y vida Sim junto a La Ría"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-900 border border-slate-700 text-sm text-white focus:outline-none focus:border-emerald-400"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1 flex items-center gap-1">
                    <Shield className="w-3.5 h-3.5 text-amber-400" />
                    Contraseña (opcional, dejar vacío si público)
                  </label>
                  <input
                    type="password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Servidor abierto"
                    className="w-full px-3.5 py-2 rounded-xl bg-slate-900 border border-slate-700 text-sm text-white focus:outline-none focus:border-amber-400"
                  />
                </div>

                <label className="flex items-center gap-2.5 p-3 rounded-xl bg-slate-900/75 border border-slate-800 cursor-pointer self-end">
                  <input
                    type="checkbox"
                    checked={alwaysRunning}
                    onChange={(e) => setAlwaysRunning(e.target.checked)}
                    className="accent-emerald-400 w-4 h-4"
                  />
                  <div className="leading-tight">
                    <div className="text-xs font-bold text-white">Simulación persistente 24/7</div>
                    <div className="text-[10px] text-slate-400">
                      La economía y los Sims siguen vivos aunque no haya jugadores conectados.
                    </div>
                  </div>
                </label>
              </div>

              <div className="flex justify-end pt-2">
                <button
                  type="submit"
                  disabled={busy || !mpSocketOnline}
                  className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-emerald-500 to-sky-500 hover:from-emerald-400 hover:to-sky-400 disabled:opacity-40 text-slate-950 text-xs font-extrabold cursor-pointer transition"
                >
                  {busy ? 'Creando...' : 'Crear Servidor Persistente y Entrar'}
                </button>
              </div>
            </form>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-3 bg-slate-900/60 border-t border-slate-800 flex items-center justify-between text-xs text-slate-400">
          <span>Los cambios en servidores persistentes se guardan automáticamente en el servidor.</span>
          <button
            onClick={() => setShow(false)}
            className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold cursor-pointer"
          >
            {mpConnectedServer ? 'Volver al juego' : 'Seguir en Solitario'}
          </button>
        </div>
      </div>
    </div>
  );
};
