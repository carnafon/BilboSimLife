import fs from 'node:fs/promises';
import path from 'node:path';
import { Pool } from 'pg';
import { GameStateData } from '../src/types/game';
import { ChatMessage, PersistentServerMeta } from '../src/types/multiplayer';

export interface StoredServerRecord {
  meta: PersistentServerMeta;
  passwordHash: string | null;
  state: GameStateData;
  chat: ChatMessage[];
}

export interface PersistenceBackend {
  kind: 'postgres' | 'filesystem';
  init(): Promise<void>;
  loadAll(): Promise<StoredServerRecord[]>;
  saveOne(record: StoredServerRecord): Promise<void>;
  deleteOne(serverId: string): Promise<void>;
  close(): Promise<void>;
}

/**
 * PostgreSQL persistence backend — automatically active on Render when
 * DATABASE_URL is attached, surviving all redeploys and free-tier sleep cycles.
 */
class PostgresPersistence implements PersistenceBackend {
  public kind = 'postgres' as const;
  private pool: Pool;

  constructor(databaseUrl: string) {
    const isLocal = databaseUrl.includes('localhost') || databaseUrl.includes('127.0.0.1');
    this.pool = new Pool({
      connectionString: databaseUrl,
      ssl: isLocal ? false : { rejectUnauthorized: false },
      max: 3,
      connectionTimeoutMillis: 8000,
      idleTimeoutMillis: 15000,
    });
  }

  public async init(): Promise<void> {
    await this.pool.query(`
      CREATE TABLE IF NOT EXISTS persistent_servers (
        id TEXT PRIMARY KEY,
        meta JSONB NOT NULL,
        password_hash TEXT,
        state JSONB NOT NULL,
        chat JSONB NOT NULL DEFAULT '[]'::jsonb,
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
    `);
  }

  public async loadAll(): Promise<StoredServerRecord[]> {
    const res = await this.pool.query(
      'SELECT meta, password_hash, state, chat FROM persistent_servers ORDER BY updated_at DESC',
    );
    return res.rows.map((r) => ({
      meta: r.meta as PersistentServerMeta,
      passwordHash: (r.password_hash as string | null) ?? null,
      state: r.state as GameStateData,
      chat: Array.isArray(r.chat) ? (r.chat as ChatMessage[]) : [],
    }));
  }

  public async saveOne(record: StoredServerRecord): Promise<void> {
    await this.pool.query(
      `
      INSERT INTO persistent_servers (id, meta, password_hash, state, chat, updated_at)
      VALUES ($1, $2::jsonb, $3, $4::jsonb, $5::jsonb, NOW())
      ON CONFLICT (id) DO UPDATE SET
        meta = EXCLUDED.meta,
        password_hash = EXCLUDED.password_hash,
        state = EXCLUDED.state,
        chat = EXCLUDED.chat,
        updated_at = NOW();
      `,
      [
        record.meta.id,
        JSON.stringify(record.meta),
        record.passwordHash,
        JSON.stringify(record.state),
        JSON.stringify(record.chat.slice(-45)),
      ],
    );
  }

  public async deleteOne(serverId: string): Promise<void> {
    await this.pool.query('DELETE FROM persistent_servers WHERE id = $1', [serverId]);
  }

  public async close(): Promise<void> {
    await this.pool.end();
  }
}

/**
 * Local JSON atomic-file persistence backend — active automatically in local dev
 * or when using a Render Persistent Disk (via DATA_DIR).
 */
class FilesystemPersistence implements PersistenceBackend {
  public kind = 'filesystem' as const;
  private dir: string;

  constructor(dir: string) {
    this.dir = dir;
  }

  public async init(): Promise<void> {
    await fs.mkdir(this.dir, { recursive: true });
  }

  private fileFor(id: string): string {
    const safe = id.replace(/[^a-zA-Z0-9_-]/g, '');
    return path.join(this.dir, `${safe}.json`);
  }

  public async loadAll(): Promise<StoredServerRecord[]> {
    await fs.mkdir(this.dir, { recursive: true });
    const entries = await fs.readdir(this.dir);
    const records: StoredServerRecord[] = [];
    for (const file of entries) {
      if (!file.endsWith('.json')) continue;
      try {
        const raw = await fs.readFile(path.join(this.dir, file), 'utf-8');
        const parsed = JSON.parse(raw) as StoredServerRecord;
        if (parsed?.meta?.id && parsed?.state) {
          records.push(parsed);
        }
      } catch {
        // skip unreadable file
      }
    }
    return records;
  }

  public async saveOne(record: StoredServerRecord): Promise<void> {
    const target = this.fileFor(record.meta.id);
    const tmp = `${target}.tmp`;
    const payload: StoredServerRecord = {
      ...record,
      chat: record.chat.slice(-45),
    };
    await fs.writeFile(tmp, JSON.stringify(payload), 'utf-8');
    await fs.rename(tmp, target);
  }

  public async deleteOne(serverId: string): Promise<void> {
    try {
      await fs.unlink(this.fileFor(serverId));
    } catch {
      // ignore missing
    }
  }

  public async close(): Promise<void> {
    // no-op
  }
}

export async function createPersistenceBackend(): Promise<PersistenceBackend> {
  const dbUrl = process.env.DATABASE_URL?.trim();
  if (dbUrl) {
    try {
      const pgBackend = new PostgresPersistence(dbUrl);
      await pgBackend.init();
      console.log('[Persistence] Connected to PostgreSQL (DATABASE_URL)');
      return pgBackend;
    } catch (err) {
      console.error('[Persistence] PostgreSQL failed, falling back to local filesystem:', err);
    }
  }

  const dataDir = process.env.DATA_DIR?.trim() || path.resolve(process.cwd(), 'data', 'servers');
  const fsBackend = new FilesystemPersistence(dataDir);
  await fsBackend.init();
  console.log(`[Persistence] Using local persistent storage at ${dataDir}`);
  return fsBackend;
}
