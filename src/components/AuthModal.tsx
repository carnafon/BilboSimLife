import React, { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  Eye,
  EyeOff,
  LogIn,
  LogOut,
  Mail,
  Sparkles,
  User,
  UserPlus,
  X,
} from 'lucide-react';
import { useGameStore } from '../store/useGameStore';

declare global {
  interface Window {
    google?: {
      accounts?: {
        id?: {
          initialize: (cfg: {
            client_id: string;
            callback: (resp: { credential?: string }) => void;
          }) => void;
          renderButton: (
            el: HTMLElement,
            opts: { theme?: string; size?: string; width?: number; text?: string; shape?: string },
          ) => void;
        };
      };
    };
  }
}

export const AuthModal: React.FC = () => {
  const show = useGameStore((s) => s.showAuthModal);
  const setShow = useGameStore((s) => s.setShowAuthModal);
  const authUser = useGameStore((s) => s.authUser);
  const googleClientId = useGameStore((s) => s.googleClientId);
  const customBaski = useGameStore((s) => s.customBaski);

  const registerAccount = useGameStore((s) => s.registerAccount);
  const loginAccount = useGameStore((s) => s.loginAccount);
  const loginWithGoogle = useGameStore((s) => s.loginWithGoogle);
  const logoutAccount = useGameStore((s) => s.logoutAccount);
  const openBaskiCreator = useGameStore((s) => s.openBaskiCreator);

  const [tab, setTab] = useState<'login' | 'register'>('register');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [displayName, setDisplayName] = useState(customBaski.name || '');
  const [showPwd, setShowPwd] = useState(false);
  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [gmailHint, setGmailHint] = useState(false);

  const googleBtnRef = useRef<HTMLDivElement>(null);

  // Load official Google Identity Services button automatically if GOOGLE_CLIENT_ID is configured on Render
  useEffect(() => {
    if (!show || authUser || !googleClientId) return;

    const renderGoogleButton = () => {
      if (!window.google?.accounts?.id || !googleBtnRef.current) return;
      googleBtnRef.current.innerHTML = '';
      window.google.accounts.id.initialize({
        client_id: googleClientId,
        callback: async (resp) => {
          if (!resp.credential) return;
          setBusy(true);
          setErrorMsg(null);
          const r = await loginWithGoogle(resp.credential);
          setBusy(false);
          if (!r.ok) {
            setErrorMsg(r.error ?? 'Error con Google.');
          } else {
            setShow(false);
            if (r.isNew) openBaskiCreator({ mode: 'account' });
          }
        },
      });
      const btnWidth = Math.min(340, Math.max(240, (googleBtnRef.current.clientWidth || 300) - 8));
      window.google.accounts.id.renderButton(googleBtnRef.current, {
        theme: 'filled_black',
        size: 'large',
        width: btnWidth,
        text: 'continue_with',
        shape: 'pill',
      });
    };

    if (window.google?.accounts?.id) {
      renderGoogleButton();
      return;
    }

    const existing = document.getElementById('google-gsi-script');
    if (existing) {
      existing.addEventListener('load', renderGoogleButton);
      return () => existing.removeEventListener('load', renderGoogleButton);
    }

    const script = document.createElement('script');
    script.id = 'google-gsi-script';
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.defer = true;
    script.onload = renderGoogleButton;
    document.head.appendChild(script);
  }, [show, authUser, googleClientId, loginWithGoogle, openBaskiCreator, setShow]);

  if (!show) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (tab === 'register') {
      if (password !== confirmPassword) {
        setErrorMsg('Las contraseñas no coinciden.');
        return;
      }
      setBusy(true);
      const res = await registerAccount({
        email: email.trim(),
        password,
        displayName: displayName.trim() || email.split('@')[0],
      });
      setBusy(false);
      if (!res.ok) {
        setErrorMsg(res.error ?? 'Error al registrarse.');
      } else {
        setShow(false);
        openBaskiCreator({ mode: 'account' });
      }
    } else {
      setBusy(true);
      const res = await loginAccount({ email: email.trim(), password });
      setBusy(false);
      if (!res.ok) {
        setErrorMsg(res.error ?? 'Error al iniciar sesión.');
      } else {
        setShow(false);
      }
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 backdrop-blur-sm p-2.5 sm:p-4">
      <div className="glass-panel rounded-2xl sm:rounded-3xl w-full max-w-md max-h-[92dvh] overflow-y-auto border border-slate-700/70">
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3.5 sm:px-5 sm:py-4 border-b border-slate-700/60 sticky top-0 bg-slate-950/85 backdrop-blur-md z-10">
          <h2 className="font-display font-extrabold text-base sm:text-lg text-white flex items-center gap-2">
            <User className="w-5 h-5 text-sky-400" />
            {authUser ? 'Mi Cuenta BilboSimLife' : 'Cuenta y Acceso'}
          </h2>
          <button
            onClick={() => setShow(false)}
            className="p-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {authUser ? (
          /* LOGGED-IN ACCOUNT VIEW */
          <div className="p-5 flex flex-col gap-4">
            <div className="flex items-center gap-3 p-3.5 rounded-2xl bg-slate-900/80 border border-slate-800">
              {authUser.avatarPicture ? (
                <img
                  src={authUser.avatarPicture}
                  alt={authUser.displayName}
                  className="w-12 h-12 rounded-full border-2 border-emerald-400/60"
                />
              ) : (
                <div
                  className="w-12 h-12 rounded-full flex items-center justify-center font-display font-extrabold text-base text-white border-2 border-white/25"
                  style={{ backgroundColor: authUser.avatarColor }}
                >
                  {authUser.displayName.slice(0, 2).toUpperCase()}
                </div>
              )}
              <div className="min-w-0 flex-1">
                <div className="font-display font-bold text-base text-white truncate flex items-center gap-1.5">
                  {authUser.displayName}
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                </div>
                <div className="text-xs text-slate-400 truncate">{authUser.email}</div>
                <span className="inline-block mt-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-sky-500/20 text-sky-300">
                  {authUser.provider === 'google' ? 'Vinculada con Google / Gmail' : 'Cuenta Email'}
                </span>
              </div>
            </div>

            <div className="p-3.5 rounded-2xl bg-slate-900/60 border border-slate-800 flex items-center justify-between">
              <div>
                <div className="text-xs font-bold text-white">Tu Baski guardado en la nube</div>
                <div className="text-[11px] text-slate-400 mt-0.5">
                  {authUser.baski.name} · {authUser.baski.roleTitle}
                </div>
              </div>
              <button
                onClick={() => {
                  setShow(false);
                  openBaskiCreator({ mode: 'account' });
                }}
                className="px-3 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 text-xs font-extrabold flex items-center gap-1.5 cursor-pointer transition"
              >
                <Sparkles className="w-3.5 h-3.5" />
                Editar Baski
              </button>
            </div>

            <button
              onClick={() => {
                logoutAccount();
                setShow(false);
              }}
              className="w-full py-2.5 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/30 text-rose-300 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition"
            >
              <LogOut className="w-4 h-4" />
              Cerrar Sesión
            </button>
          </div>
        ) : (
          /* LOGIN / REGISTER / GMAIL VIEW */
          <div className="p-5 flex flex-col gap-4">
            {/* Tabs */}
            <div className="grid grid-cols-2 gap-1 bg-slate-900/80 p-1 rounded-xl border border-slate-800">
              <button
                onClick={() => {
                  setTab('register');
                  setErrorMsg(null);
                }}
                className={`py-2 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition ${
                  tab === 'register' ? 'bg-emerald-500 text-slate-950' : 'text-slate-300 hover:text-white'
                }`}
              >
                <UserPlus className="w-3.5 h-3.5" />
                Crear Cuenta
              </button>
              <button
                onClick={() => {
                  setTab('login');
                  setErrorMsg(null);
                }}
                className={`py-2 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition ${
                  tab === 'login' ? 'bg-sky-500 text-slate-950' : 'text-slate-300 hover:text-white'
                }`}
              >
                <LogIn className="w-3.5 h-3.5" />
                Iniciar Sesión
              </button>
            </div>

            {/* Google / Gmail OAuth Button */}
            {googleClientId ? (
              <div className="flex flex-col items-center">
                <div ref={googleBtnRef} className="w-full flex justify-center" />
              </div>
            ) : (
              <div className="flex flex-col gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setTab('register');
                    setGmailHint(true);
                    if (!email.includes('@')) setEmail('@gmail.com');
                  }}
                  className="w-full py-2.5 px-4 rounded-xl bg-white hover:bg-slate-100 text-slate-900 text-xs font-bold flex items-center justify-center gap-2.5 shadow cursor-pointer transition"
                >
                  <svg className="w-4 h-4" viewBox="0 0 24 24">
                    <path
                      fill="#EA4335"
                      d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                    />
                    <path
                      fill="#4285F4"
                      d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                    />
                    <path
                      fill="#34A853"
                      d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.86-3c-.98.66-2.23 1.06-3.42 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                    />
                  </svg>
                  Continuar con Google / Gmail
                </button>
                {gmailHint && (
                  <p className="text-[11px] text-amber-200/90 bg-amber-500/15 border border-amber-400/30 rounded-xl px-3 py-2 leading-snug">
                    Puedes registrarte ahora mismo con tu correo <b>@gmail.com</b> aquí abajo. Para activar el acceso automático con 1 clic de Google OAuth, añade la variable <code className="text-amber-300">GOOGLE_CLIENT_ID</code> en Render.
                  </p>
                )}
              </div>
            )}

            <div className="flex items-center gap-2 text-[10px] uppercase tracking-wider text-slate-500">
              <div className="h-px flex-1 bg-slate-800" />
              o con tu correo electrónico
              <div className="h-px flex-1 bg-slate-800" />
            </div>

            {errorMsg && (
              <div className="px-3 py-2 rounded-xl bg-rose-500/20 border border-rose-400/40 text-xs text-rose-200">
                {errorMsg}
              </div>
            )}

            <form onSubmit={(e) => void handleSubmit(e)} className="flex flex-col gap-3">
              {tab === 'register' && (
                <div>
                  <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                    Nombre de usuario / Baski
                  </label>
                  <input
                    type="text"
                    required
                    minLength={2}
                    maxLength={24}
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="Ej: Ander, Maite, BilboGamer..."
                    className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-sm text-white focus:outline-none focus:border-emerald-400"
                  />
                </div>
              )}

              <div>
                <label className="block text-[11px] font-semibold text-slate-300 mb-1 flex items-center gap-1">
                  <Mail className="w-3 h-3 text-sky-400" />
                  Correo electrónico (Gmail u otro)
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="tunombre@gmail.com"
                  className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-sm text-white focus:outline-none focus:border-sky-400"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                  Contraseña {tab === 'register' && <span className="text-slate-500">(mín. 6 caracteres)</span>}
                </label>
                <div className="relative">
                  <input
                    type={showPwd ? 'text' : 'password'}
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full px-3 py-2 pr-10 rounded-xl bg-slate-900 border border-slate-700 text-sm text-white focus:outline-none focus:border-sky-400"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPwd(!showPwd)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white cursor-pointer"
                  >
                    {showPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              {tab === 'register' && (
                <div>
                  <label className="block text-[11px] font-semibold text-slate-300 mb-1">
                    Repetir contraseña
                  </label>
                  <input
                    type={showPwd ? 'text' : 'password'}
                    required
                    minLength={6}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-sm text-white focus:outline-none focus:border-emerald-400"
                  />
                </div>
              )}

              <button
                type="submit"
                disabled={busy}
                className="mt-1 w-full py-2.5 rounded-xl bg-gradient-to-r from-emerald-500 to-sky-500 hover:from-emerald-400 hover:to-sky-400 disabled:opacity-50 text-slate-950 text-xs font-extrabold cursor-pointer transition"
              >
                {busy
                  ? 'Procesando...'
                  : tab === 'register'
                    ? 'Crear Cuenta y Personalizar mi Baski 3D'
                    : 'Entrar a mi Cuenta'}
              </button>
            </form>

            <p className="text-[11px] text-center text-slate-400">
              Tu cuenta guarda tu <b>Baski personalizado</b> en la nube para todos los servidores persistentes.
            </p>
          </div>
        )}
      </div>
    </div>
  );
};
