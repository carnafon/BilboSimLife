import crypto from 'node:crypto';
import { createInitialGameState } from '../src/data/initialWorld';
import { AuthoritativeWorldSim } from '../src/engine/simulationCore';
import { BaskiCustomProfile, FloatingPopup } from '../src/types/game';
import {
  ChatMessage,
  ClientAction,
  OnlinePlayer,
  PersistentServerMeta,
  RoomJoinedPayload,
  ServerSummary,
  WorldSyncPayload,
} from '../src/types/multiplayer';
import { PersistenceBackend, StoredServerRecord } from './persistence';

interface LiveRoom {
  meta: PersistentServerMeta;
  passwordHash: string | null;
  engine: AuthoritativeWorldSim;
  players: Map<string, OnlinePlayer>; // keyed by socketId
  chat: ChatMessage[];
  pendingPopups: FloatingPopup[];
  dirty: boolean;
  lastSavedAt: number;
}

function hashPassword(pwd: string): string {
  return crypto.createHash('sha256').update(`bilbosim:${pwd}`).digest('hex');
}

function makeServerId(name: string): string {
  const slug = name
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 22);
  const rand = crypto.randomBytes(3).toString('hex');
  return `${slug || 'bilbo'}-${rand}`;
}

export class PersistentWorldManager {
  private rooms = new Map<string, LiveRoom>();
  private socketToRoom = new Map<string, string>();
  private backend: PersistenceBackend;

  constructor(backend: PersistenceBackend) {
    this.backend = backend;
  }

  public async bootstrap(): Promise<void> {
    const existing = await this.backend.loadAll();
    for (const rec of existing) {
      this.rooms.set(rec.meta.id, {
        meta: rec.meta,
        passwordHash: rec.passwordHash,
        engine: new AuthoritativeWorldSim(rec.state),
        players: new Map(),
        chat: rec.chat ?? [],
        pendingPopups: [],
        dirty: false,
        lastSavedAt: Date.now(),
      });
    }

    // Pre-seed two flagship persistent servers on first boot
    if (this.rooms.size === 0) {
      await this.createServer({
        name: 'BilboSim Central (24/7)',
        description:
          'Servidor público persistente principal junto a La Ría: vida Sim, tiendas y polígono industrial compartidos.',
        creatorName: 'Ayuntamiento BilboSim',
        alwaysRunning: true,
      });
      await this.createServer({
        name: 'Ría Industrial Co-Op',
        description:
          'Mundo persistente cooperativo centrado en construir cadenas de suministro, fábricas y barrios con amigos.',
        creatorName: 'Consorcio Nervión',
        alwaysRunning: false,
      });
    }
    console.log(`[WorldManager] Loaded ${this.rooms.size} persistent server(s).`);
  }

  public getStorageKind(): 'postgres' | 'filesystem' {
    return this.backend.kind;
  }

  public listSummaries(): ServerSummary[] {
    const list: ServerSummary[] = [];
    for (const room of this.rooms.values()) {
      const st = room.engine.state;
      list.push({
        ...room.meta,
        onlineCount: room.players.size,
        onlinePlayers: Array.from(room.players.values()).map((p) => ({
          name: p.name,
          color: p.color,
        })),
        day: st.day,
        timeOfDay: st.timeOfDay,
        treasury: Math.round(st.treasury),
        population: st.sims.length,
        buildingCount: st.buildings.length,
        weather: st.weather,
      });
    }
    return list.sort((a, b) => b.onlineCount - a.onlineCount || b.updatedAt.localeCompare(a.updatedAt));
  }

  public async createServer(opts: {
    name: string;
    description?: string;
    creatorName?: string;
    password?: string;
    alwaysRunning?: boolean;
  }): Promise<ServerSummary> {
    const cleanName = opts.name.trim().slice(0, 42) || 'Nuevo Poblado Bilbo';
    const id = makeServerId(cleanName);
    const nowIso = new Date().toISOString();

    const state = createInitialGameState();
    state.townName = cleanName;

    const meta: PersistentServerMeta = {
      id,
      name: cleanName,
      description: (opts.description?.trim() || 'Servidor persistente multijugador de BilboSimLife 3D.').slice(
        0,
        160,
      ),
      creatorName: (opts.creatorName?.trim() || 'Alcalde').slice(0, 28),
      hasPassword: Boolean(opts.password && opts.password.trim().length > 0),
      alwaysRunning: Boolean(opts.alwaysRunning),
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    const passwordHash = meta.hasPassword ? hashPassword(opts.password!.trim()) : null;
    const room: LiveRoom = {
      meta,
      passwordHash,
      engine: new AuthoritativeWorldSim(state),
      players: new Map(),
      chat: [
        {
          id: `sys_${Date.now()}`,
          senderName: 'Sistema',
          senderColor: '#38bdf8',
          text: `Servidor persistente "${cleanName}" inaugurado. ¡Bienvenidos!`,
          timestamp: Date.now(),
          isSystem: true,
        },
      ],
      pendingPopups: [],
      dirty: true,
      lastSavedAt: Date.now(),
    };

    this.rooms.set(id, room);
    await this.persistRoom(room);
    return this.listSummaries().find((s) => s.id === id)!;
  }

  public async deleteServer(serverId: string): Promise<boolean> {
    const room = this.rooms.get(serverId);
    if (!room) return false;
    if (room.players.size > 0) return false; // don't delete active occupied room
    this.rooms.delete(serverId);
    await this.backend.deleteOne(serverId);
    return true;
  }

  /**
   * Resets a live persistent server back to a clean Day 1 starter town.
   * Requires the requester to be in Admin Manual mode (or the server's creator).
   */
  public async resetRoom(socketId: string): Promise<{
    serverId: string;
    ok: boolean;
    error?: string;
    sysMsg?: ChatMessage;
    syncPayload?: WorldSyncPayload;
    players?: OnlinePlayer[];
  } | null> {
    const ctx = this.getRoomForSocket(socketId);
    if (!ctx) return null;
    const { room, player } = ctx;

    const isAdminMode = (room.engine.state.townControlMode ?? 'ai') === 'admin';
    const isCreator = room.meta.creatorName === player.name;
    if (!isAdminMode && !isCreator) {
      return {
        serverId: room.meta.id,
        ok: false,
        error: 'Solo un Admin puede resetear el servidor. Activa "Admin Manual" en Modo Poblado primero.',
      };
    }

    const nextRev = room.engine.worldRevision + 1;
    const fresh = createInitialGameState();
    fresh.townName = room.meta.name;
    fresh.townControlMode = 'admin';
    fresh.townAdminName = player.name;

    const nextEngine = new AuthoritativeWorldSim(fresh);
    nextEngine.worldRevision = nextRev;

    // Re-spawn fresh Level-0 Baskis for all currently connected players
    for (const p of room.players.values()) {
      const sim = nextEngine.ensurePlayerSim(p.playerId, p.name, p.color);
      p.ownedSimId = sim.id;
    }

    room.engine = nextEngine;
    room.pendingPopups = [];
    room.meta.updatedAt = new Date().toISOString();
    const sysMsg: ChatMessage = {
      id: `sys_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      senderName: 'Servidor',
      senderColor: '#f59e0b',
      text: `🔄 ${player.name} (Admin) ha reseteado el servidor "${room.meta.name}" al Día 1.`,
      timestamp: Date.now(),
      isSystem: true,
    };
    room.chat = [sysMsg];
    room.dirty = true;
    await this.persistRoom(room);

    return {
      serverId: room.meta.id,
      ok: true,
      sysMsg,
      syncPayload: this.buildSyncPayload(room),
      players: Array.from(room.players.values()),
    };
  }

  public joinRoom(
    socketId: string,
    opts: {
      serverId: string;
      playerId: string;
      playerName: string;
      playerColor: string;
      password?: string;
      baski?: BaskiCustomProfile;
    },
  ): { ok: true; payload: RoomJoinedPayload; sysMsg: ChatMessage } | { ok: false; error: string } {
    const room = this.rooms.get(opts.serverId);
    if (!room) return { ok: false, error: 'El servidor solicitado no existe.' };

    if (room.passwordHash) {
      const provided = (opts.password ?? '').trim();
      if (!provided || hashPassword(provided) !== room.passwordHash) {
        return { ok: false, error: 'Contraseña incorrecta para este servidor privado.' };
      }
    }

    // Leave previous room if connected
    this.leaveRoom(socketId);

    const safeName = opts.baski?.name?.trim().slice(0, 24) || opts.playerName.trim().slice(0, 22) || 'Baski';
    const safeColor = /^#[0-9a-fA-F]{6}$/.test(opts.playerColor) ? opts.playerColor : '#38bdf8';

    const personalSim = room.engine.ensurePlayerSim(opts.playerId, safeName, safeColor, opts.baski);

    const player: OnlinePlayer = {
      playerId: opts.playerId,
      socketId,
      name: safeName,
      color: safeColor,
      ownedSimId: personalSim.id,
      joinedAt: Date.now(),
    };

    room.players.set(socketId, player);
    this.socketToRoom.set(socketId, room.meta.id);
    room.dirty = true;
    room.meta.updatedAt = new Date().toISOString();

    const sysMsg: ChatMessage = {
      id: `sys_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      senderName: 'Servidor',
      senderColor: safeColor,
      text: `${safeName} se ha unido a ${room.meta.name}.`,
      timestamp: Date.now(),
      isSystem: true,
    };
    room.chat.push(sysMsg);
    if (room.chat.length > 45) room.chat.shift();

    return {
      ok: true,
      sysMsg,
      payload: {
        server: room.meta,
        state: room.engine.state,
        simSpeed: room.engine.simSpeed,
        worldRevision: room.engine.worldRevision,
        players: Array.from(room.players.values()),
        chat: room.chat,
        yourPlayerId: opts.playerId,
        yourSimId: personalSim.id,
      },
    };
  }

  public leaveRoom(socketId: string): { serverId: string; sysMsg?: ChatMessage; players: OnlinePlayer[] } | null {
    const serverId = this.socketToRoom.get(socketId);
    if (!serverId) return null;
    this.socketToRoom.delete(socketId);

    const room = this.rooms.get(serverId);
    if (!room) return null;

    const player = room.players.get(socketId);
    room.players.delete(socketId);

    let sysMsg: ChatMessage | undefined;
    if (player) {
      sysMsg = {
        id: `sys_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        senderName: 'Servidor',
        senderColor: '#94a3b8',
        text: `${player.name} ha salido del servidor.`,
        timestamp: Date.now(),
        isSystem: true,
      };
      room.chat.push(sysMsg);
      if (room.chat.length > 45) room.chat.shift();
      room.dirty = true;
      void this.persistRoom(room);
    }

    return { serverId, sysMsg, players: Array.from(room.players.values()) };
  }

  public getRoomForSocket(socketId: string): { room: LiveRoom; player: OnlinePlayer } | null {
    const serverId = this.socketToRoom.get(socketId);
    if (!serverId) return null;
    const room = this.rooms.get(serverId);
    if (!room) return null;
    const player = room.players.get(socketId);
    if (!player) return null;
    return { room, player };
  }

  public dispatchAction(
    socketId: string,
    action: ClientAction,
  ): {
    serverId: string;
    ok: boolean;
    error?: string;
    sysMsg?: ChatMessage;
    syncPayload?: WorldSyncPayload;
  } | null {
    const ctx = this.getRoomForSocket(socketId);
    if (!ctx) return null;
    const { room, player } = ctx;

    const res = room.engine.applyAction(action, {
      playerId: player.playerId,
      name: player.name,
      color: player.color,
    });

    if (!res.ok) {
      return { serverId: room.meta.id, ok: false, error: res.error };
    }

    // Keep player.ownedSimId synced (e.g. after creating a replacement Baski)
    for (const p of room.players.values()) {
      p.ownedSimId = room.engine.state.sims.find((s) => s.ownerPlayerId === p.playerId)?.id ?? null;
    }

    room.dirty = true;
    room.meta.updatedAt = new Date().toISOString();
    if (res.popups) {
      room.pendingPopups.push(...res.popups);
    }

    let sysMsg: ChatMessage | undefined;
    if (res.announcement) {
      sysMsg = {
        id: `evt_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        senderName: player.name,
        senderColor: player.color,
        text: res.announcement,
        timestamp: Date.now(),
        isSystem: true,
      };
      room.chat.push(sysMsg);
      if (room.chat.length > 45) room.chat.shift();
    }

    // Immediately save on structural world edits (building/furniture/sim)
    if (res.meshChanged) {
      void this.persistRoom(room);
    }

    return {
      serverId: room.meta.id,
      ok: true,
      sysMsg,
      syncPayload: this.buildSyncPayload(room),
    };
  }

  public addChatMessage(socketId: string, rawText: string): { serverId: string; msg: ChatMessage } | null {
    const ctx = this.getRoomForSocket(socketId);
    if (!ctx) return null;
    const text = rawText.trim().slice(0, 260);
    if (!text) return null;

    const msg: ChatMessage = {
      id: `chat_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      senderName: ctx.player.name,
      senderColor: ctx.player.color,
      text,
      timestamp: Date.now(),
    };
    ctx.room.chat.push(msg);
    if (ctx.room.chat.length > 45) ctx.room.chat.shift();
    ctx.room.dirty = true;
    return { serverId: ctx.room.meta.id, msg };
  }

  public updatePlayerCursor(socketId: string, x: number, z: number): { serverId: string; players: OnlinePlayer[] } | null {
    const ctx = this.getRoomForSocket(socketId);
    if (!ctx) return null;
    ctx.player.cursorX = Math.round(x * 10) / 10;
    ctx.player.cursorZ = Math.round(z * 10) / 10;
    return { serverId: ctx.room.meta.id, players: Array.from(ctx.room.players.values()) };
  }

  /**
   * Advances simulation for all active rooms (plus gentle background simulation
   * for persistent 24/7 rooms even when empty!) and returns rooms that need broadcast.
   */
  public tickAllRooms(dtSeconds: number): Array<{
    serverId: string;
    payload: WorldSyncPayload;
    announcements: Array<{ title: string; message: string; tone: 'info' | 'success' | 'warning' | 'economy' }>;
  }> {
    const updates: Array<{
      serverId: string;
      payload: WorldSyncPayload;
      announcements: Array<{ title: string; message: string; tone: 'info' | 'success' | 'warning' | 'economy' }>;
    }> = [];
    const now = Date.now();

    for (const room of this.rooms.values()) {
      const hasPlayers = room.players.size > 0;
      if (!hasPlayers && !room.meta.alwaysRunning) continue;

      // Empty 24/7 servers run smoothly at 0.35x speed so the town keeps living gently without draining finances too fast
      const effectiveDt = hasPlayers ? dtSeconds : dtSeconds * 0.35;
      const tickRes = room.engine.tick(effectiveDt);

      // Sync ownedSimId in case a player's Baski passed away of old age or passed legacy to an heir!
      for (const p of room.players.values()) {
        p.ownedSimId = room.engine.state.sims.find((s) => s.ownerPlayerId === p.playerId)?.id ?? null;
      }

      if (tickRes.popups.length > 0) {
        room.pendingPopups.push(...tickRes.popups);
      }

      if (hasPlayers || tickRes.dayRolled) {
        room.dirty = true;
        room.meta.updatedAt = new Date().toISOString();
      }

      if (hasPlayers) {
        updates.push({
          serverId: room.meta.id,
          payload: this.buildSyncPayload(room),
          announcements: tickRes.announcements,
        });
      }

      // Auto-persist every 12 seconds when dirty, or immediately on day rollover
      if (room.dirty && (tickRes.dayRolled || now - room.lastSavedAt > 12_000)) {
        void this.persistRoom(room);
      }
    }

    return updates;
  }

  private buildSyncPayload(room: LiveRoom): WorldSyncPayload {
    const popups = room.pendingPopups.splice(0, room.pendingPopups.length);
    return {
      state: room.engine.state,
      simSpeed: room.engine.simSpeed,
      worldRevision: room.engine.worldRevision,
      players: Array.from(room.players.values()),
      popups,
    };
  }

  public async persistRoom(room: LiveRoom): Promise<void> {
    room.dirty = false;
    room.lastSavedAt = Date.now();
    const record: StoredServerRecord = {
      meta: room.meta,
      passwordHash: room.passwordHash,
      state: room.engine.state,
      chat: room.chat,
    };
    try {
      await this.backend.saveOne(record);
    } catch (err) {
      console.error(`[WorldManager] Failed saving server ${room.meta.id}:`, err);
      room.dirty = true;
    }
  }

  public async flushAll(): Promise<void> {
    const saves: Promise<void>[] = [];
    for (const room of this.rooms.values()) {
      if (room.dirty) saves.push(this.persistRoom(room));
    }
    await Promise.all(saves);
    await this.backend.close();
  }
}
