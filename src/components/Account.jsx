import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Cloud, LogOut, RefreshCw, UserRound, X } from 'lucide-react';
import { cloudEnabled, signIn, signOut, signUp, syncNow, useCloud } from '../lib/sync.js';

const SYNC_TEXT = { idle: 'Ready', syncing: 'Saving…', saved: 'Saved to your account', error: 'Not saved' };

function AuthDialog({ onClose }) {
  const [mode, setMode] = useState('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const first = useRef(null);

  useEffect(() => {
    first.current?.focus();
    const onKey = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  async function submit(e) {
    e.preventDefault();
    setError('');
    setNotice('');
    setBusy(true);
    const res = mode === 'login' ? await signIn(email.trim(), password) : await signUp(email.trim(), password);
    setBusy(false);
    if (!res.ok) return setError(res.error);
    if (res.needsConfirm) return setNotice('Almost there. We sent a confirmation link to your email. Open it, then log in here.');
    onClose();
  }

  // Rendered on <body>: the sticky, blurred header would otherwise trap a fixed-position dialog inside itself.
  return createPortal(
    <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal card" role="dialog" aria-modal="true" aria-labelledby="auth-title">
        <button type="button" className="modal-close btn btn-ghost btn-xs" onClick={onClose} aria-label="Close">
          <X size={16} />
        </button>
        <h2 id="auth-title" className="display section-title">{mode === 'login' ? 'Welcome back' : 'Create your account'}</h2>
        <p className="meta">Save your watchlist, journal, ratings and MyAnimeList link so they follow you to any device.</p>
        <form className="auth-form" onSubmit={submit}>
          <label>
            Email
            <input ref={first} type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
          </label>
          <label>
            Password
            <input
              type="password"
              autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </label>
          {error && <p className="mal-error" role="alert">{error}</p>}
          {notice && <p className="auth-notice" role="status">{notice}</p>}
          <button type="submit" className="btn btn-primary" disabled={busy}>
            {busy ? 'One moment…' : mode === 'login' ? 'Log in' : 'Sign up'}
          </button>
        </form>
        <button
          type="button"
          className="btn btn-ghost btn-xs"
          onClick={() => {
            setMode(mode === 'login' ? 'signup' : 'login');
            setError('');
            setNotice('');
          }}
        >
          {mode === 'login' ? 'New here? Create an account' : 'Have an account? Log in'}
        </button>
        <p className="meta">Everything already on this device is merged into your account when you log in.</p>
      </div>
    </div>,
    document.body,
  );
}

export default function Account() {
  const cloud = useCloud();
  const [dialog, setDialog] = useState(false);
  const [menu, setMenu] = useState(false);

  if (!cloudEnabled || cloud.status === 'loading') return null;

  if (cloud.status !== 'in') {
    return (
      <>
        <button type="button" className="btn btn-soft account-btn" onClick={() => setDialog(true)}>
          <UserRound size={15} /> Log in
        </button>
        {dialog && <AuthDialog onClose={() => setDialog(false)} />}
      </>
    );
  }

  return (
    <div className="account">
      <button type="button" className="btn btn-soft account-btn" onClick={() => setMenu((v) => !v)} aria-expanded={menu} aria-label="Account">
        <Cloud size={15} /> <span className="account-email">{cloud.user.email}</span>
      </button>
      {menu && (
        <div className="account-menu card" role="menu">
          <p className="meta" role="status">{cloud.error || SYNC_TEXT[cloud.sync]}</p>
          <button type="button" className="btn btn-ghost btn-xs" onClick={syncNow} disabled={cloud.sync === 'syncing'}>
            <RefreshCw size={13} /> Sync now
          </button>
          <button type="button" className="btn btn-ghost btn-xs" onClick={() => { setMenu(false); signOut(); }}>
            <LogOut size={13} /> Log out
          </button>
        </div>
      )}
    </div>
  );
}
