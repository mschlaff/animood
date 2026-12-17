import { useState } from 'react';
import { Download, LogIn, LogOut, RefreshCw } from 'lucide-react';
import { PageHeader } from '../components/ui.jsx';
import Avatar, { AVATAR_COLORS, displayName } from '../components/Avatar.jsx';
import ConnectMal from '../components/ConnectMal.jsx';
import { AuthDialog } from '../components/Account.jsx';
import { useFeedback, useMoodLog, useProfile, useWatchlist } from '../lib/storage.js';
import { changePassword, cloudEnabled, deleteAccount, signOut, syncNow, useCloud } from '../lib/sync.js';
import { SYNC_KEYS } from '../lib/sync.js';
import { readKey } from '../lib/storage.js';
import { DEFAULT_THEME, THEMES, themeDots } from '../lib/theme.js';
import { GENRES } from '../lib/genres.js';
import { Link } from 'react-router-dom';
import { GenreChips } from '../components/ui.jsx';

const SYNC_TEXT = { idle: 'Ready', syncing: 'Saving…', saved: 'Saved to your account', error: 'Not saved' };

function Section({ title, children }) {
  return (
    <section className="card profile-section">
      <h2 className="display section-title">{title}</h2>
      {children}
    </section>
  );
}

function PasswordForm() {
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState('');
  const [msg, setMsg] = useState(null);

  async function submit(e) {
    e.preventDefault();
    const res = await changePassword(value);
    setMsg(res.ok ? { ok: true, text: 'Password updated.' } : { ok: false, text: res.error });
    if (res.ok) {
      setValue('');
      setOpen(false);
    }
  }

  if (!open) {
    return (
      <div className="row">
        <button type="button" className="btn btn-soft btn-xs" onClick={() => { setOpen(true); setMsg(null); }}>Change password</button>
        {msg?.ok && <span className="meta" role="status">{msg.text}</span>}
      </div>
    );
  }
  return (
    <form className="auth-form" onSubmit={submit}>
      <label>
        New password
        <input type="password" autoComplete="new-password" minLength={6} required value={value} onChange={(e) => setValue(e.target.value)} />
      </label>
      {msg && !msg.ok && <p className="mal-error" role="alert">{msg.text}</p>}
      <div className="row">
        <button type="submit" className="btn btn-primary btn-xs">Save password</button>
        <button type="button" className="btn btn-ghost btn-xs" onClick={() => setOpen(false)}>Cancel</button>
      </div>
    </form>
  );
}

function DeleteAccount() {
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    const res = await deleteAccount();
    setBusy(false);
    if (!res.ok) setError(res.error);
  }

  if (!open) {
    return (
      <div>
        <button type="button" className="btn btn-ghost btn-xs danger" onClick={() => setOpen(true)}>Delete account</button>
      </div>
    );
  }
  return (
    <form className="auth-form danger-box" onSubmit={submit}>
      <p className="meta">
        This permanently deletes your account and the copy of your data saved with it. Anything on this device stays here. Type <strong>delete</strong> to confirm.
      </p>
      <input aria-label="Type delete to confirm" value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" />
      {error && <p className="mal-error" role="alert">{error}</p>}
      <div className="row">
        <button type="submit" className="btn btn-primary btn-xs danger-btn" disabled={busy || typed.trim().toLowerCase() !== 'delete'}>
          {busy ? 'Deleting…' : 'Delete my account'}
        </button>
        <button type="button" className="btn btn-ghost btn-xs" onClick={() => { setOpen(false); setTyped(''); setError(''); }}>Cancel</button>
      </div>
    </form>
  );
}

export default function Profile() {
  const cloud = useCloud();
  const { profile, update } = useProfile();
  const { items: watchlist } = useWatchlist();
  const { items: feedback } = useFeedback();
  const { entries: moodLog } = useMoodLog();
  const [dialog, setDialog] = useState(false);

  const signedIn = cloud.status === 'in';
  const name = displayName(profile, cloud.user?.email);
  const color = profile.color ?? AVATAR_COLORS[0];

  function exportData() {
    const data = Object.fromEntries(SYNC_KEYS.map((k) => [k, readKey(k, null)]));
    const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
    Object.assign(document.createElement('a'), { href: url, download: 'animood-data.json' }).click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="profile">
      <PageHeader title="Profile" subtitle="make animood yours" />

      <Section title="You">
        <div className="profile-id">
          <Avatar name={name} color={color} size={64} />
          <div>
            <strong className="profile-name">{name || 'Guest'}</strong>
            <p className="meta">{signedIn ? cloud.user.email : 'Not signed in. Everything is saved on this device only.'}</p>
          </div>
        </div>
        <label className="field">
          Display name
          <input
            value={profile.name ?? ''}
            maxLength={30}
            placeholder={cloud.user?.email?.split('@')[0] ?? 'What should we call you?'}
            onChange={(e) => update({ name: e.target.value })}
          />
        </label>
        <div className="field">
          <span id="color-label">Avatar colour</span>
          <div className="swatches" role="radiogroup" aria-labelledby="color-label">
            {AVATAR_COLORS.map((c) => (
              <button
                key={c}
                type="button"
                role="radio"
                aria-checked={c === color}
                aria-label={`Colour ${c}`}
                className={`swatch ${c === color ? 'on' : ''}`}
                style={{ background: c }}
                onClick={() => update({ color: c })}
              />
            ))}
          </div>
        </div>
      </Section>

      <Section title="Theme">
        <div className="theme-grid" role="radiogroup" aria-label="Colour theme">
          {THEMES.map((t) => {
            const on = (profile.theme ?? DEFAULT_THEME) === t.id;
            return (
              <button key={t.id} type="button" role="radio" aria-checked={on} className={`theme-opt ${on ? 'on' : ''}`} onClick={() => update({ theme: t.id })}>
                <span className="theme-dots" aria-hidden="true">{themeDots(t.id).map((c) => <i key={c} style={{ background: c }} />)}</span>
                {t.label}
              </button>
            );
          })}
        </div>
        {signedIn && <p className="meta">Saved to your account.</p>}
      </Section>

      <Section title="Taste survey">
        <p className="meta">
          {profile.taste ? `You love ${[...(profile.taste.moods ?? []), ...(profile.taste.likes ?? [])].length} moods and genres.` : 'Tell animood what you love and what you can\'t stand.'}
        </p>
        <div className="row">
          <Link to="/taste" className="btn btn-soft btn-xs">{profile.taste ? 'Edit your taste' : 'Take the survey'}</Link>
          {profile.taste && (
            <button type="button" className="btn btn-ghost btn-xs" onClick={() => update({ taste: null, tasteSkipped: false })}>Clear my likes</button>
          )}
        </div>
      </Section>

      <Section title="Genres you never want to see">
        <GenreChips
          genres={GENRES}
          selected={profile.avoidGenres ?? []}
          label="Genres to never show"
          onToggle={(g) => update({ avoidGenres: (profile.avoidGenres ?? []).includes(g) ? profile.avoidGenres.filter((x) => x !== g) : [...(profile.avoidGenres ?? []), g] })}
        />
        <div className="row">
          <button type="button" className="btn btn-soft btn-xs" disabled={!(profile.avoidGenres ?? []).length} onClick={() => update({ avoidGenres: [] })}>
            Reset hidden genres
          </button>
          <span className="meta">{(profile.avoidGenres ?? []).length ? `Hiding ${profile.avoidGenres.length}` : 'Nothing hidden'}</span>
        </div>
      </Section>

      <Section title="Account">
        {signedIn ? (
          <>
            <p className="meta" role="status">
              <RefreshCw size={13} aria-hidden="true" /> {cloud.error || SYNC_TEXT[cloud.sync]}
            </p>
            <div className="row">
              <button type="button" className="btn btn-soft btn-xs" onClick={syncNow} disabled={cloud.sync === 'syncing'}>Sync now</button>
              <button type="button" className="btn btn-soft btn-xs" onClick={signOut}><LogOut size={13} /> Sign out</button>
            </div>
            <PasswordForm />
            <DeleteAccount />
          </>
        ) : cloudEnabled ? (
          <>
            <p className="meta">Log in to keep your watchlist, journal, ratings and profile on every device.</p>
            <div><button type="button" className="btn btn-primary" onClick={() => setDialog(true)}><LogIn size={15} /> Log in or sign up</button></div>
          </>
        ) : (
          <p className="meta">Accounts aren't switched on for this site, so your data stays in this browser.</p>
        )}
      </Section>

      <Section title="MyAnimeList">
        <ConnectMal />
      </Section>

      <Section title="Your data">
        <p className="meta">
          {Object.keys(watchlist).length} in watchlist · {Object.keys(feedback).length} ratings · {moodLog.length} journal entries
        </p>
        <div><button type="button" className="btn btn-soft btn-xs" onClick={exportData}><Download size={13} /> Download my data</button></div>
      </Section>

      {dialog && <AuthDialog onClose={() => setDialog(false)} />}
    </div>
  );
}
