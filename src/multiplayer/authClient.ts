import { BaskiCustomProfile } from '../types/game';
import { PublicUserAccount } from '../types/multiplayer';

const AUTH_TOKEN_KEY = 'bilbosimlife_auth_token_v1';
const LOCAL_BASKI_KEY = 'bilbosimlife_custom_baski_v1';

export function createStarterBaski(name = 'Mi Baski'): BaskiCustomProfile {
  return {
    name,
    age: 28,
    roleTitle: 'Emprendedor de la Ría',
    trait: 'emprendedor',
    appearance: {
      skinColor: '#e8be9e',
      hairColor: '#3b2314',
      shirtColor: '#2563eb',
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

export function loadStoredToken(): string | null {
  try {
    return localStorage.getItem(AUTH_TOKEN_KEY);
  } catch {
    return null;
  }
}

export function saveStoredToken(token: string | null) {
  try {
    if (token) localStorage.setItem(AUTH_TOKEN_KEY, token);
    else localStorage.removeItem(AUTH_TOKEN_KEY);
  } catch {
    // ignore storage errors
  }
}

export function loadLocalBaski(fallbackName = 'Mi Baski'): BaskiCustomProfile {
  try {
    const raw = localStorage.getItem(LOCAL_BASKI_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as BaskiCustomProfile;
      if (parsed?.name && parsed?.appearance) return parsed;
    }
  } catch {
    // ignore
  }
  return createStarterBaski(fallbackName);
}

export function saveLocalBaski(baski: BaskiCustomProfile) {
  try {
    localStorage.setItem(LOCAL_BASKI_KEY, JSON.stringify(baski));
  } catch {
    // ignore
  }
}

export async function fetchAuthConfig(): Promise<{ googleClientId: string | null }> {
  try {
    const res = await fetch('/api/auth/config');
    if (!res.ok) return { googleClientId: null };
    return (await res.json()) as { googleClientId: string | null };
  } catch {
    return { googleClientId: null };
  }
}

export async function fetchCurrentUser(token: string): Promise<PublicUserAccount | null> {
  try {
    const res = await fetch('/api/auth/me', {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { user?: PublicUserAccount };
    return data.user ?? null;
  } catch {
    return null;
  }
}

export async function apiRegister(opts: {
  email: string;
  password: string;
  displayName: string;
  baski: BaskiCustomProfile;
}): Promise<{ ok: true; token: string; user: PublicUserAccount } | { ok: false; error: string }> {
  try {
    const res = await fetch('/api/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(opts),
    });
    const data = (await res.json()) as { token?: string; user?: PublicUserAccount; error?: string };
    if (!res.ok || !data.token || !data.user) {
      return { ok: false, error: data.error ?? 'No se pudo crear la cuenta.' };
    }
    return { ok: true, token: data.token, user: data.user };
  } catch {
    return { ok: false, error: 'Servidor de cuentas no disponible.' };
  }
}

export async function apiLogin(opts: {
  email: string;
  password: string;
}): Promise<{ ok: true; token: string; user: PublicUserAccount } | { ok: false; error: string }> {
  try {
    const res = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(opts),
    });
    const data = (await res.json()) as { token?: string; user?: PublicUserAccount; error?: string };
    if (!res.ok || !data.token || !data.user) {
      return { ok: false, error: data.error ?? 'Credenciales incorrectas.' };
    }
    return { ok: true, token: data.token, user: data.user };
  } catch {
    return { ok: false, error: 'Servidor de cuentas no disponible.' };
  }
}

export async function apiLoginWithGoogle(
  credential: string,
): Promise<{ ok: true; token: string; user: PublicUserAccount; isNew: boolean } | { ok: false; error: string }> {
  try {
    const res = await fetch('/api/auth/google', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ credential }),
    });
    const data = (await res.json()) as {
      token?: string;
      user?: PublicUserAccount;
      isNew?: boolean;
      error?: string;
    };
    if (!res.ok || !data.token || !data.user) {
      return { ok: false, error: data.error ?? 'Error al iniciar sesión con Google.' };
    }
    return { ok: true, token: data.token, user: data.user, isNew: Boolean(data.isNew) };
  } catch {
    return { ok: false, error: 'Servidor de cuentas no disponible.' };
  }
}

export async function apiSaveAccountBaski(
  token: string,
  baski: BaskiCustomProfile,
): Promise<{ ok: true; user: PublicUserAccount } | { ok: false; error: string }> {
  try {
    const res = await fetch('/api/auth/baski', {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ baski, avatarColor: baski.appearance.shirtColor }),
    });
    const data = (await res.json()) as { user?: PublicUserAccount; error?: string };
    if (!res.ok || !data.user) {
      return { ok: false, error: data.error ?? 'No se pudo guardar tu Baski en la cuenta.' };
    }
    return { ok: true, user: data.user };
  } catch {
    return { ok: false, error: 'Sin conexión con el servidor de cuentas.' };
  }
}
