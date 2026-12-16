import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import { LogIn, LogOut, UserRound, X } from 'lucide-react';
import Avatar, { displayName } from './Avatar.jsx';
import { useProfile } from '../lib/storage.js';
import { cloudEnabled, signIn, signOut, signUp, useCloud } from '../lib/sync.js';

export function AuthDialog({ onClose }) {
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

/** Header avatar: opens a small menu with Profile and Log in / Sign out. */
export default function Account() {
  const cloud = useCloud();
  const { profile } = useProfile();
  const [menu, setMenu] = useState(false);
  const [dialog, setDialog] = useState(false);
  const ref = useRef(null);
  const nav = useNavigate();

  useEffect(() => {
    if (!menu) return undefined;
    const close = (e) => (e.type === 'keydown' ? e.key === 'Escape' && setMenu(false) : !ref.current?.contains(e.target) && setMenu(false));
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', close);
    return () => {
      document.removeEventListener('mousedown', close);
      document.removeEventListener('keydown', close);
    };
  }, [menu]);

  if (cloudEnabled && cloud.status === 'loading') return null;
  const signedIn = cloud.status === 'in';
  const email = cloud.user?.email;
  const name = displayName(profile, email);

  return (
    <div className="account" ref={ref}>
      <button type="button" className="avatar-btn" onClick={() => setMenu((v) => !v)} aria-expanded={menu} aria-haspopup="menu" aria-label="Account menu">
        <Avatar name={name} color={profile.color} size={36} />
      </button>
      {menu && (
        <div className="account-menu card" role="menu">
          <div className="account-who">
            <strong>{name || 'Guest'}</strong>
            <span className="meta">{signedIn ? email : 'Saved on this device only'}</span>
          </div>
          <button type="button" role="menuitem" className="menu-item" onClick={() => { setMenu(false); nav('/profile'); }}>
            <UserRound size={15} /> Profile
          </button>
          {signedIn ? (
            <button type="button" role="menuitem" className="menu-item" onClick={() => { setMenu(false); signOut(); }}>
              <LogOut size={15} /> Sign out
            </button>
          ) : (
            cloudEnabled && (
              <button type="button" role="menuitem" className="menu-item" onClick={() => { setMenu(false); setDialog(true); }}>
                <LogIn size={15} /> Log in or sign up
              </button>
            )
          )}
        </div>
      )}
      {dialog && <AuthDialog onClose={() => setDialog(false)} />}
    </div>
  );
}
