import http from 'node:http';
import path from 'node:path';
import fs from 'node:fs';
import express from 'express';
import cors from 'cors';
import { Server as SocketIOServer } from 'socket.io';
import { BaskiCustomProfile } from '../src/types/game';
import { ClientAction } from '../src/types/multiplayer';
import { createPersistenceBackend } from './persistence';
import { PersistentWorldManager } from './worldManager';
import { AuthService } from './auth';

const PORT = Number(process.env.PORT || 3001);
const DIST_DIR = path.resolve(process.cwd(), 'dist');

async function main() {
  console.log(`[Boot] Starting BilboSimLife server on port ${PORT} (Google OAuth: ${Boolean(process.env.GOOGLE_CLIENT_ID?.trim())})`);
  const persistence = await createPersistenceBackend();
  const worlds = new PersistentWorldManager(persistence);
  await worlds.bootstrap();

  const auth = new AuthService();
  await auth.init();

  const app = express();
  app.use(cors());
  app.use(express.json({ limit: '1mb' }));

  const extractBearer = (req: express.Request): string | null => {
    const h = req.headers.authorization;
    if (!h || !h.startsWith('Bearer ')) return null;
    return h.slice(7).trim();
  };

  // =========================================================================
  // REST API: AUTHENTICATION (EMAIL/PASSWORD + GOOGLE / GMAIL + BASKI PROFILE)
  // =========================================================================
  app.get('/api/auth/config', (_req, res) => {
    res.json({ googleClientId: auth.googleClientId });
  });

  app.post('/api/auth/register', async (req, res) => {
    const { email, password, displayName, baski } = req.body ?? {};
    const result = await auth.registerWithEmail({ email, password, displayName, baski });
    if (!result.ok) {
      res.status(400).json({ error: result.error });
      return;
    }
    res.status(201).json({ token: result.token, user: result.user });
  });

  app.post('/api/auth/login', async (req, res) => {
    const { email, password } = req.body ?? {};
    const result = await auth.loginWithEmail({ email, password });
    if (!result.ok) {
      res.status(401).json({ error: result.error });
      return;
    }
    res.json({ token: result.token, user: result.user });
  });

  app.post('/api/auth/google', async (req, res) => {
    const { credential } = req.body ?? {};
    const result = await auth.loginWithGoogleIdToken(credential);
    if (!result.ok) {
      res.status(401).json({ error: result.error });
      return;
    }
    res.json({ token: result.token, user: result.user, isNew: result.isNew });
  });

  app.get('/api/auth/me', (req, res) => {
    const user = auth.verifyToken(extractBearer(req));
    if (!user) {
      res.status(401).json({ error: 'Sesión no iniciada o expirada.' });
      return;
    }
    res.json({ user });
  });

  app.put('/api/auth/baski', async (req, res) => {
    const user = auth.verifyToken(extractBearer(req));
    if (!user) {
      res.status(401).json({ error: 'Inicia sesión para guardar tu Baski en tu cuenta.' });
      return;
    }
    const { baski, avatarColor } = req.body ?? {};
    if (!baski || !baski.appearance) {
      res.status(400).json({ error: 'Datos de Baski inválidos.' });
      return;
    }
    const updated = await auth.updateUserBaski(user.id, baski as BaskiCustomProfile, avatarColor);
    if (!updated) {
      res.status(404).json({ error: 'Cuenta no encontrada.' });
      return;
    }
    res.json({ user: updated });
  });

  // =========================================================================
  // REST API: HEALTH & PERSISTENT SERVER BROWSER
  // =========================================================================
  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      service: 'bilbosimlife-multiplayer',
      storage: worlds.getStorageKind(),
      servers: worlds.listSummaries().length,
      uptimeSec: Math.round(process.uptime()),
    });
  });

  app.get('/api/servers', (_req, res) => {
    res.json({
      storage: worlds.getStorageKind(),
      servers: worlds.listSummaries(),
    });
  });

  app.post('/api/servers', async (req, res) => {
    try {
      const { name, description, creatorName, password, alwaysRunning } = req.body ?? {};
      if (!name || typeof name !== 'string' || name.trim().length < 2) {
        res.status(400).json({ error: 'El nombre del servidor debe tener al menos 2 caracteres.' });
        return;
      }
      const created = await worlds.createServer({
        name,
        description,
        creatorName,
        password,
        alwaysRunning: Boolean(alwaysRunning),
      });
      io.emit('servers:updated', worlds.listSummaries());
      res.status(201).json({ server: created });
    } catch (err) {
      console.error('[API] Error creating server:', err);
      res.status(500).json({ error: 'No se pudo crear el servidor persistente.' });
    }
  });

  app.delete('/api/servers/:id', async (req, res) => {
    const ok = await worlds.deleteServer(req.params.id);
    if (!ok) {
      res.status(400).json({ error: 'No se puede eliminar un servidor con jugadores conectados o inexistente.' });
      return;
    }
    io.emit('servers:updated', worlds.listSummaries());
    res.json({ ok: true });
  });

  // =========================================================================
  // HTTP + SOCKET.IO REAL-TIME MULTIPLAYER SERVER
  // =========================================================================
  const httpServer = http.createServer(app);
  const io = new SocketIOServer(httpServer, {
    cors: { origin: '*', methods: ['GET', 'POST'] },
    pingInterval: 15000,
    pingTimeout: 25000,
  });

  io.on('connection', (socket) => {
    socket.on(
      'room:join',
      (
        opts: {
          serverId: string;
          playerId: string;
          playerName: string;
          playerColor: string;
          password?: string;
          baski?: BaskiCustomProfile;
          authToken?: string;
        },
        ack?: (res: { ok: boolean; error?: string; payload?: unknown }) => void,
      ) => {
        const verifiedUser = opts.authToken ? auth.verifyToken(opts.authToken) : null;
        const result = worlds.joinRoom(socket.id, {
          serverId: opts.serverId,
          playerId: verifiedUser ? verifiedUser.id : opts.playerId,
          playerName: verifiedUser ? verifiedUser.baski.name : opts.playerName,
          playerColor: verifiedUser ? verifiedUser.avatarColor : opts.playerColor,
          password: opts.password,
          baski: verifiedUser ? verifiedUser.baski : opts.baski,
        });
        if (!result.ok) {
          ack?.({ ok: false, error: result.error });
          return;
        }
        socket.join(opts.serverId);
        ack?.({ ok: true, payload: result.payload });

        socket.to(opts.serverId).emit('chat:message', result.sysMsg);
        socket.to(opts.serverId).emit('room:players', result.payload.players);
        io.emit('servers:updated', worlds.listSummaries());
      },
    );

    socket.on('room:leave', () => {
      const left = worlds.leaveRoom(socket.id);
      if (left) {
        socket.leave(left.serverId);
        if (left.sysMsg) io.to(left.serverId).emit('chat:message', left.sysMsg);
        io.to(left.serverId).emit('room:players', left.players);
        io.emit('servers:updated', worlds.listSummaries());
      }
    });

    socket.on('room:reset', async (ack?: (res: { ok: boolean; error?: string }) => void) => {
      const res = await worlds.resetRoom(socket.id);
      if (!res) {
        ack?.({ ok: false, error: 'No estás conectado a ningún servidor.' });
        return;
      }
      if (!res.ok) {
        ack?.({ ok: false, error: res.error });
        return;
      }
      ack?.({ ok: true });
      if (res.sysMsg) io.to(res.serverId).emit('chat:message', res.sysMsg);
      if (res.players) io.to(res.serverId).emit('room:players', res.players);
      if (res.syncPayload) io.to(res.serverId).emit('world:sync', res.syncPayload);
      io.to(res.serverId).emit('world:announcement', {
        title: '🔄 Servidor reseteado',
        message: 'El Admin ha reiniciado el poblado al Día 1 con viviendas más amplias y tesorería nueva.',
        tone: 'warning',
      });
      io.emit('servers:updated', worlds.listSummaries());
    });

    socket.on(
      'action:dispatch',
      (action: ClientAction, ack?: (res: { ok: boolean; error?: string }) => void) => {
        const res = worlds.dispatchAction(socket.id, action);
        if (!res) {
          ack?.({ ok: false, error: 'No estás conectado a ningún servidor.' });
          return;
        }
        if (!res.ok) {
          ack?.({ ok: false, error: res.error });
          return;
        }
        ack?.({ ok: true });
        if (res.sysMsg) io.to(res.serverId).emit('chat:message', res.sysMsg);
        if (res.syncPayload) io.to(res.serverId).emit('world:sync', res.syncPayload);
      },
    );

    socket.on('chat:send', (text: string) => {
      const added = worlds.addChatMessage(socket.id, text);
      if (added) {
        io.to(added.serverId).emit('chat:message', added.msg);
      }
    });

    socket.on('presence:cursor', (pos: { x: number; z: number }) => {
      if (typeof pos?.x !== 'number' || typeof pos?.z !== 'number') return;
      const upd = worlds.updatePlayerCursor(socket.id, pos.x, pos.z);
      if (upd) {
        socket.to(upd.serverId).emit('room:players', upd.players);
      }
    });

    socket.on('ping:measure', (ts: number, ack?: (t: number) => void) => {
      ack?.(ts);
    });

    socket.on('disconnect', () => {
      const left = worlds.leaveRoom(socket.id);
      if (left) {
        if (left.sysMsg) io.to(left.serverId).emit('chat:message', left.sysMsg);
        io.to(left.serverId).emit('room:players', left.players);
        io.emit('servers:updated', worlds.listSummaries());
      }
    });
  });

  // Authoritative simulation tick loop (250ms = 4 Hz network sync, interpolated smoothly at 60 FPS on clients)
  let lastTick = Date.now();
  const tickInterval = setInterval(() => {
    const now = Date.now();
    const dtSec = Math.min(0.5, (now - lastTick) / 1000);
    lastTick = now;

    const updates = worlds.tickAllRooms(dtSec);
    for (const u of updates) {
      io.to(u.serverId).emit('world:sync', u.payload);
      for (const ann of u.announcements) {
        io.to(u.serverId).emit('world:announcement', ann);
      }
    }
  }, 250);

  // =========================================================================
  // PRODUCTION STATIC FRONTEND (built into dist/)
  // =========================================================================
  if (fs.existsSync(DIST_DIR)) {
    app.use(express.static(DIST_DIR));
    app.get('/{*splat}', (_req, res) => {
      res.sendFile(path.join(DIST_DIR, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`[BilboSimLife Server] Listening on http://0.0.0.0:${PORT}`);
  });

  // Graceful shutdown for Render deploys / restarts — flush all persistent worlds!
  const shutdown = async () => {
    console.log('[BilboSimLife Server] Shutting down, flushing all persistent servers...');
    clearInterval(tickInterval);
    await worlds.flushAll();
    await auth.close();
    httpServer.close(() => process.exit(0));
  };
  process.on('SIGTERM', () => void shutdown());
  process.on('SIGINT', () => void shutdown());
}

main().catch((err) => {
  console.error('[BilboSimLife Server] Fatal startup error:', err);
  process.exit(1);
});
