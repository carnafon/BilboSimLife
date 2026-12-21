import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { Pool } from 'pg';
import { BaskiCustomProfile } from '../src/types/game';
import { PublicUserAccount } from '../src/types/multiplayer';

interface StoredUser {
  id: string;
  email: string;
  displayName: string;
  provider: 'email' | 'google';
  passwordHash: string | null;
  googleSub: string | null;
  avatarColor: string;
  avatarPicture: string | null;
  baski: BaskiCustomProfile;
  createdAt: string;
  lastLoginAt: string;
}

const DEFAULT_COLORS = ['#38bdf8', '#10b981', '#f59e0b', '#e11d48', '#a855f7', '#0ea5e9', '#14b8a6'];

export function createDefaultBaski(name: string, shirtColor?: string): BaskiCustomProfile {
  const color = shirtColor || DEFAULT_COLORS[Math.floor(Math.random() * DEFAULT_COLORS.length)];
  return {
    name: name.trim().slice(0, 24) || 'Baski Bilbaíno',
    age: 27,
    roleTitle: 'Emprendedor de la Ría',
    trait: 'emprendedor',
    appearance: {
      skinColor: '#e8be9e',
      hairColor: '#3b2314',
      shirtColor: color,
      pantsColor: '#1e293b',
      accentColor: '#fbbf24',
      heightScale: 1.0,
      buildScale: 1.0,
      hairStyle: 'short',
      eyeColor: '#3d2b1f',
      facialHair: 'none',
      hat: 'txapela',
      hatColor: '#111827',
      glasses: 'none',
      topStyle: 'jacket',
      shoeColor: '#1e1b18',
    },
  };
}

function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPassword(password: string, storedHash: string | null): boolean {
  if (!storedHash || !storedHash.includes(':')) return false;
  const [salt, keyHex] = storedHash.split(':');
  const derived = crypto.scryptSync(password, salt, 64);
  const storedBuf = Buffer.from(keyHex, 'hex');
  if (derived.length !== storedBuf.length) return false;
  return crypto.timingSafeEqual(derived, storedBuf);
}

function toPublicUser(u: StoredUser): PublicUserAccount {
  return {
    id: u.id,
    email: u.email,
    displayName: u.displayName,
    provider: u.provider,
    avatarColor: u.avatarColor,
    avatarPicture: u.avatarPicture,
    baski: u.baski,
    createdAt: u.createdAt,
  };
}

export class AuthService {
  private pool: Pool | null = null;
  private usersFile: string;
  private users = new Map<string, StoredUser>(); // by id
  private secret: string;
  public readonly googleClientId: string | null;

  constructor() {
    this.googleClientId = process.env.GOOGLE_CLIENT_ID?.trim() || null;
    this.secret =
      process.env.AUTH_SECRET?.trim() ||
      crypto.createHash('sha256').update(`bilbosim-secret:${process.env.DATABASE_URL || process.cwd()}`).digest('hex');
    const dataDir = process.env.DATA_DIR?.trim() || path.resolve(process.cwd(), 'data');
    this.usersFile = path.join(dataDir, 'users.json');
  }

  public async init(): Promise<void> {
    const dbUrl = process.env.DATABASE_URL?.trim();
    if (dbUrl) {
      try {
        const isLocal = dbUrl.includes('localhost') || dbUrl.includes('127.0.0.1');
        this.pool = new Pool({
          connectionString: dbUrl,
          ssl: isLocal ? false : { rejectUnauthorized: false },
          max: 2,
          connectionTimeoutMillis: 8000,
          idleTimeoutMillis: 15000,
        });
        await this.pool.query(`
          CREATE TABLE IF NOT EXISTS user_accounts (
            id TEXT PRIMARY KEY,
            email TEXT UNIQUE NOT NULL,
            display_name TEXT NOT NULL,
            provider TEXT NOT NULL DEFAULT 'email',
            password_hash TEXT,
            google_sub TEXT,
            avatar_color TEXT NOT NULL DEFAULT '#38bdf8',
            avatar_picture TEXT,
            baski JSONB NOT NULL,
            created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
            last_login_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
          );
        `);
        const res = await this.pool.query('SELECT * FROM user_accounts');
        for (const r of res.rows) {
          this.users.set(r.id, {
            id: r.id,
            email: r.email,
            displayName: r.display_name,
            provider: r.provider,
            passwordHash: r.password_hash,
            googleSub: r.google_sub,
            avatarColor: r.avatar_color,
            avatarPicture: r.avatar_picture,
            baski: r.baski as BaskiCustomProfile,
            createdAt: new Date(r.created_at).toISOString(),
            lastLoginAt: new Date(r.last_login_at).toISOString(),
          });
        }
        console.log(`[Auth] Loaded ${this.users.size} account(s) from PostgreSQL`);
        return;
      } catch (err) {
        console.error('[Auth] PostgreSQL init failed, falling back to local file:', err);
        this.pool = null;
      }
    }

    // Local filesystem fallback
    try {
      await fs.mkdir(path.dirname(this.usersFile), { recursive: true });
      const raw = await fs.readFile(this.usersFile, 'utf-8');
      const arr = JSON.parse(raw) as StoredUser[];
      if (Array.isArray(arr)) {
        for (const u of arr) this.users.set(u.id, u);
      }
    } catch {
      // no users file yet
    }
    console.log(`[Auth] Loaded ${this.users.size} account(s) from local storage`);
  }

  private async persistUser(user: StoredUser): Promise<void> {
    this.users.set(user.id, user);
    if (this.pool) {
      await this.pool.query(
        `
        INSERT INTO user_accounts (id, email, display_name, provider, password_hash, google_sub, avatar_color, avatar_picture, baski, created_at, last_login_at)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb, $10, $11)
        ON CONFLICT (id) DO UPDATE SET
          display_name = EXCLUDED.display_name,
          google_sub = COALESCE(EXCLUDED.google_sub, user_accounts.google_sub),
          avatar_color = EXCLUDED.avatar_color,
          avatar_picture = COALESCE(EXCLUDED.avatar_picture, user_accounts.avatar_picture),
          baski = EXCLUDED.baski,
          last_login_at = EXCLUDED.last_login_at;
        `,
        [
          user.id,
          user.email,
          user.displayName,
          user.provider,
          user.passwordHash,
          user.googleSub,
          user.avatarColor,
          user.avatarPicture,
          JSON.stringify(user.baski),
          user.createdAt,
          user.lastLoginAt,
        ],
      );
      return;
    }

    await fs.mkdir(path.dirname(this.usersFile), { recursive: true });
    const tmp = `${this.usersFile}.tmp`;
    await fs.writeFile(tmp, JSON.stringify(Array.from(this.users.values()), null, 2), 'utf-8');
    await fs.rename(tmp, this.usersFile);
  }

  private findByEmail(email: string): StoredUser | undefined {
    const norm = email.trim().toLowerCase();
    for (const u of this.users.values()) {
      if (u.email === norm) return u;
    }
    return undefined;
  }

  public signToken(userId: string): string {
    const payload = Buffer.from(
      JSON.stringify({ uid: userId, exp: Date.now() + 30 * 24 * 60 * 60 * 1000 }),
    ).toString('base64url');
    const sig = crypto.createHmac('sha256', this.secret).update(payload).digest('base64url');
    return `${payload}.${sig}`;
  }

  public verifyToken(token?: string | null): PublicUserAccount | null {
    if (!token || !token.includes('.')) return null;
    const [payload, sig] = token.split('.');
    const expected = crypto.createHmac('sha256', this.secret).update(payload).digest('base64url');
    const sigBuf = Buffer.from(sig);
    const expBuf = Buffer.from(expected);
    if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) return null;
    try {
      const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf-8')) as {
        uid: string;
        exp: number;
      };
      if (!parsed.uid || Date.now() > parsed.exp) return null;
      const user = this.users.get(parsed.uid);
      return user ? toPublicUser(user) : null;
    } catch {
      return null;
    }
  }

  public async registerWithEmail(opts: {
    email: string;
    password: string;
    displayName: string;
    baski?: BaskiCustomProfile;
  }): Promise<{ ok: true; token: string; user: PublicUserAccount } | { ok: false; error: string }> {
    const email = (opts.email ?? '').trim().toLowerCase();
    const displayName = (opts.displayName ?? '').trim().slice(0, 24);
    const password = opts.password ?? '';

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return { ok: false, error: 'Introduce un correo electrónico válido (ej. tunombre@gmail.com).' };
    }
    if (password.length < 6) {
      return { ok: false, error: 'La contraseña debe tener al menos 6 caracteres.' };
    }
    if (displayName.length < 2) {
      return { ok: false, error: 'El nombre debe tener al menos 2 caracteres.' };
    }
    if (this.findByEmail(email)) {
      return { ok: false, error: 'Ya existe una cuenta registrada con ese correo.' };
    }

    const color =
      opts.baski?.appearance?.shirtColor ||
      DEFAULT_COLORS[Math.floor(Math.random() * DEFAULT_COLORS.length)];
    const now = new Date().toISOString();
    const user: StoredUser = {
      id: `usr_${crypto.randomBytes(8).toString('hex')}`,
      email,
      displayName,
      provider: 'email',
      passwordHash: hashPassword(password),
      googleSub: null,
      avatarColor: color,
      avatarPicture: null,
      baski: opts.baski ?? createDefaultBaski(displayName, color),
      createdAt: now,
      lastLoginAt: now,
    };

    await this.persistUser(user);
    return { ok: true, token: this.signToken(user.id), user: toPublicUser(user) };
  }

  public async loginWithEmail(opts: {
    email: string;
    password: string;
  }): Promise<{ ok: true; token: string; user: PublicUserAccount } | { ok: false; error: string }> {
    const email = (opts.email ?? '').trim().toLowerCase();
    const user = this.findByEmail(email);
    if (!user) {
      return { ok: false, error: 'No existe ninguna cuenta con ese correo.' };
    }
    if (!user.passwordHash) {
      return {
        ok: false,
        error: 'Esta cuenta se creó con Google / Gmail. Pulsa "Continuar con Google" para entrar.',
      };
    }
    if (!verifyPassword(opts.password ?? '', user.passwordHash)) {
      return { ok: false, error: 'Contraseña incorrecta.' };
    }
    user.lastLoginAt = new Date().toISOString();
    await this.persistUser(user);
    return { ok: true, token: this.signToken(user.id), user: toPublicUser(user) };
  }

  /**
   * Verifies an official Google Identity Services ID token (JWT) against Google's tokeninfo API
   * and signs in / registers the Gmail account automatically.
   */
  public async loginWithGoogleIdToken(
    credential: string,
  ): Promise<{ ok: true; token: string; user: PublicUserAccount; isNew: boolean } | { ok: false; error: string }> {
    if (!this.googleClientId) {
      return {
        ok: false,
        error: 'Google OAuth aún no está activado en el servidor (falta GOOGLE_CLIENT_ID en Render).',
      };
    }
    if (!credential) return { ok: false, error: 'Falta la credencial de Google.' };

    try {
      const resp = await fetch(
        `https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(credential)}`,
      );
      if (!resp.ok) {
        return { ok: false, error: 'No se pudo verificar el inicio de sesión con Google.' };
      }
      const info = (await resp.json()) as {
        aud?: string;
        sub?: string;
        email?: string;
        email_verified?: string | boolean;
        name?: string;
        picture?: string;
      };

      if (info.aud !== this.googleClientId) {
        return { ok: false, error: 'Token de Google no corresponde a esta aplicación.' };
      }
      if (!info.email || (info.email_verified !== 'true' && info.email_verified !== true)) {
        return { ok: false, error: 'La cuenta de Gmail no está verificada.' };
      }

      const email = info.email.toLowerCase();
      const existing = this.findByEmail(email);
      const now = new Date().toISOString();

      if (existing) {
        existing.googleSub = info.sub ?? existing.googleSub;
        existing.avatarPicture = info.picture ?? existing.avatarPicture;
        existing.lastLoginAt = now;
        await this.persistUser(existing);
        return {
          ok: true,
          token: this.signToken(existing.id),
          user: toPublicUser(existing),
          isNew: false,
        };
      }

      const displayName = (info.name || email.split('@')[0]).slice(0, 24);
      const color = DEFAULT_COLORS[Math.floor(Math.random() * DEFAULT_COLORS.length)];
      const newUser: StoredUser = {
        id: `usr_${crypto.randomBytes(8).toString('hex')}`,
        email,
        displayName,
        provider: 'google',
        passwordHash: null,
        googleSub: info.sub ?? null,
        avatarColor: color,
        avatarPicture: info.picture ?? null,
        baski: createDefaultBaski(displayName, color),
        createdAt: now,
        lastLoginAt: now,
      };
      await this.persistUser(newUser);
      return {
        ok: true,
        token: this.signToken(newUser.id),
        user: toPublicUser(newUser),
        isNew: true,
      };
    } catch (err) {
      console.error('[Auth] Google token verification error:', err);
      return { ok: false, error: 'Error conectando con Google para verificar tu Gmail.' };
    }
  }

  public async updateUserBaski(
    userId: string,
    baski: BaskiCustomProfile,
    avatarColor?: string,
  ): Promise<PublicUserAccount | null> {
    const user = this.users.get(userId);
    if (!user) return null;
    user.baski = {
      ...baski,
      name: baski.name.trim().slice(0, 24) || user.displayName,
    };
    user.displayName = user.baski.name;
    if (avatarColor && /^#[0-9a-fA-F]{6}$/.test(avatarColor)) {
      user.avatarColor = avatarColor;
    } else if (baski.appearance?.shirtColor) {
      user.avatarColor = baski.appearance.shirtColor;
    }
    await this.persistUser(user);
    return toPublicUser(user);
  }

  public async close(): Promise<void> {
    if (this.pool) await this.pool.end();
  }
}
