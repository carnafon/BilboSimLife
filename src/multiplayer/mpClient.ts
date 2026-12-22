import { io, Socket } from 'socket.io-client';
import { BaskiCustomProfile } from '../types/game';
import {
  ChatMessage,
  ClientAction,
  OnlinePlayer,
  RoomJoinedPayload,
  ServerSummary,
  WorldSyncPayload,
} from '../types/multiplayer';

const PROFILE_KEY = 'bilbosimlife_mp_profile_v1';

export interface PlayerProfile {
  playerId: string;
  name: string;
  color: string;
}

const DEFAULT_COLORS = ['#38bdf8', '#10b981', '#f59e0b', '#e11d48', '#a855f7', '#ec4899', '#14b8a6'];

export function loadOrCreatePlayerProfile(): PlayerProfile {
  try {
    const raw = localStorage.getItem(PROFILE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as PlayerProfile;
      if (parsed?.playerId && parsed?.name) return parsed;
    }
  } catch {
    // ignore storage restriction
  }
  const randomId = `p_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
  const color = DEFAULT_COLORS[Math.floor(Math.random() * DEFAULT_COLORS.length)];
  const profile: PlayerProfile = {
    playerId: randomId,
    name: `Vecino_${randomId.slice(-4).toUpperCase()}`,
    color,
  };
  savePlayerProfile(profile);
  return profile;
}

export function savePlayerProfile(profile: PlayerProfile) {
  try {
    localStorage.setItem(PROFILE_KEY, JSON.stringify(profile));
  } catch {
    // ignore
  }
}

export interface MultiplayerCallbacks {
  onServersUpdated: (servers: ServerSummary[]) => void;
  onWorldSync: (payload: WorldSyncPayload) => void;
  onPlayersUpdated: (players: OnlinePlayer[]) => void;
  onChatMessage: (msg: ChatMessage) => void;
  onAnnouncement: (ann: { title: string; message: string; tone: 'info' | 'success' | 'warning' | 'economy' }) => void;
  onConnectionStatus: (connected: boolean) => void;
  onPingMs: (ms: number) => void;
}

class MultiplayerClient {
  private socket: Socket | null = null;
  private callbacks: MultiplayerCallbacks | null = null;
  private pingTimer: number | null = null;
  private lastCursorSent = 0;

  public connect(callbacks: MultiplayerCallbacks) {
    this.callbacks = callbacks;
    if (this.socket) return;

    this.socket = io(window.location.origin, {
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionDelay: 1200,
    });

    this.socket.on('connect', () => {
      this.callbacks?.onConnectionStatus(true);
    });

    this.socket.on('disconnect', () => {
      this.callbacks?.onConnectionStatus(false);
    });

    this.socket.on('servers:updated', (servers: ServerSummary[]) => {
      this.callbacks?.onServersUpdated(servers);
    });

    this.socket.on('world:sync', (payload: WorldSyncPayload) => {
      this.callbacks?.onWorldSync(payload);
    });

    this.socket.on('room:players', (players: OnlinePlayer[]) => {
      this.callbacks?.onPlayersUpdated(players);
    });

    this.socket.on('chat:message', (msg: ChatMessage) => {
      this.callbacks?.onChatMessage(msg);
    });

    this.socket.on(
      'world:announcement',
      (ann: { title: string; message: string; tone: 'info' | 'success' | 'warning' | 'economy' }) => {
        this.callbacks?.onAnnouncement(ann);
      },
    );

    if (this.pingTimer) window.clearInterval(this.pingTimer);
    this.pingTimer = window.setInterval(() => {
      if (!this.socket?.connected) return;
      const start = performance.now();
      this.socket.emit('ping:measure', start, () => {
        this.callbacks?.onPingMs(Math.max(1, Math.round(performance.now() - start)));
      });
    }, 5000);
  }

  public async fetchServerList(): Promise<{ storage: string; servers: ServerSummary[] } | null> {
    try {
      const res = await fetch('/api/servers');
      if (!res.ok) return null;
      return (await res.json()) as { storage: string; servers: ServerSummary[] };
    } catch {
      return null;
    }
  }

  public async createPersistentServer(opts: {
    name: string;
    description: string;
    creatorName: string;
    password?: string;
    alwaysRunning: boolean;
  }): Promise<{ ok: boolean; server?: ServerSummary; error?: string }> {
    try {
      const res = await fetch('/api/servers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(opts),
      });
      const data = (await res.json()) as { server?: ServerSummary; error?: string };
      if (!res.ok) return { ok: false, error: data.error ?? 'Error al crear servidor' };
      return { ok: true, server: data.server };
    } catch {
      return { ok: false, error: 'Servidor multijugador no disponible.' };
    }
  }

  public joinServer(opts: {
    serverId: string;
    profile: PlayerProfile;
    password?: string;
    baski?: BaskiCustomProfile;
    authToken?: string | null;
  }): Promise<{ ok: boolean; payload?: RoomJoinedPayload; error?: string }> {
    return new Promise((resolve) => {
      if (!this.socket) {
        resolve({ ok: false, error: 'Sin conexión WebSocket.' });
        return;
      }
      this.socket.emit(
        'room:join',
        {
          serverId: opts.serverId,
          playerId: opts.profile.playerId,
          playerName: opts.profile.name,
          playerColor: opts.profile.color,
          password: opts.password,
          baski: opts.baski,
          authToken: opts.authToken ?? undefined,
        },
        (res: { ok: boolean; payload?: RoomJoinedPayload; error?: string }) => {
          resolve(res ?? { ok: false, error: 'Sin respuesta del servidor' });
        },
      );
    });
  }

  public leaveServer() {
    this.socket?.emit('room:leave');
  }

  public resetCurrentServer(): Promise<{ ok: boolean; error?: string }> {
    return new Promise((resolve) => {
      if (!this.socket?.connected) {
        resolve({ ok: false, error: 'Sin conexión WebSocket al servidor.' });
        return;
      }
      this.socket.emit('room:reset', (res?: { ok: boolean; error?: string }) => {
        resolve(res ?? { ok: false, error: 'Sin respuesta del servidor' });
      });
    });
  }

  public dispatchAction(action: ClientAction, onError?: (err: string) => void) {
    if (!this.socket?.connected) return;
    this.socket.emit('action:dispatch', action, (res?: { ok: boolean; error?: string }) => {
      if (res && !res.ok && res.error && onError) {
        onError(res.error);
      }
    });
  }

  public sendChat(text: string) {
    if (!this.socket?.connected || !text.trim()) return;
    this.socket.emit('chat:send', text);
  }

  public sendCursor(x: number, z: number) {
    if (!this.socket?.connected) return;
    const now = performance.now();
    if (now - this.lastCursorSent < 320) return;
    this.lastCursorSent = now;
    this.socket.emit('presence:cursor', { x, z });
  }
}

export const mpClient = new MultiplayerClient();
