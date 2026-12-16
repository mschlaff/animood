// Optional accounts and cloud save (Supabase). When the site is built without
// VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY, none of this shows up and animood
// stays a local-only app. The anon key is public by design; row level security
// (supabase/schema.sql) is what keeps each person's rows private.

import { useSyncExternalStore } from 'react';
import { createClient } from '@supabase/supabase-js';
import { onWrite, readKey, writeKeySilently } from './storage.js';

const URL = import.meta.env.VITE_SUPABASE_URL;
const ANON = import.meta.env.VITE_SUPABASE_ANON_KEY;
export const cloudEnabled = Boolean(URL && ANON);

export const SYNC_KEYS = ['animood:watchlist', 'animood:moodlog', 'animood:feedback', 'animood:mal', 'animood:profile'];

const supabase = cloudEnabled
  ? createClient(URL, ANON, { auth: { flowType: 'pkce', persistSession: true, autoRefreshToken: true } })
  : null;

// ---------------------------------------------------------------- merging
const stamp = (e) => e?.updatedAt || e?.at || e?.addedAt || '';

function mergeById(local = {}, remote = {}) {
  const out = { ...remote };
  Object.entries(local).forEach(([id, e]) => {
    if (!out[id] || stamp(e) >= stamp(out[id])) out[id] = e;
  });
  return out;
}

export const MERGE = {
  'animood:watchlist': mergeById,
  'animood:feedback': mergeById,
  'animood:moodlog': (local = [], remote = []) => {
    const byId = new Map();
    [...remote, ...local].forEach((e) => byId.set(e.id, e));
    return [...byId.values()].sort((a, b) => (a.at < b.at ? 1 : -1));
  },
  'animood:profile': (local, remote) => {
    if (!local) return remote ?? null;
    if (!remote) return local;
    return (local.updatedAt ?? '') >= (remote.updatedAt ?? '') ? local : remote;
  },
  'animood:mal': (local, remote) => {
    if (!local) return remote ?? null;
    if (!remote) return local;
    return (local.importedAt ?? '') >= (remote.importedAt ?? '') ? local : remote;
  },
};

// ------------------------------------------------------------------ state
let state = { status: cloudEnabled ? 'loading' : 'off', user: null, sync: 'idle', lastSync: null, error: null, recovery: false };
const listeners = new Set();
function set(patch) {
  state = { ...state, ...patch };
  listeners.forEach((l) => l());
}
const subscribe = (l) => (listeners.add(l), () => listeners.delete(l));
export const useCloud = () => useSyncExternalStore(subscribe, () => state, () => state);

// ------------------------------------------------------------------- sync
let userId = null;
let timer = null;
const dirty = new Set();

async function push(keys) {
  if (!supabase || !userId || !keys.length) return;
  set({ sync: 'syncing', error: null });
  const rows = keys.map((key) => ({ user_id: userId, key, value: readKey(key, null), updated_at: new Date().toISOString() }));
  const { error } = await supabase.from('user_data').upsert(rows, { onConflict: 'user_id,key' });
  if (error) set({ sync: 'error', error: 'Could not save to your account. Your data is still on this device.' });
  else set({ sync: 'saved', lastSync: new Date().toISOString() });
}

/** Pull, merge with what's on this device, apply locally, then push the merged result. */
export async function syncNow() {
  if (!supabase || !userId) return;
  set({ sync: 'syncing', error: null });
  const { data, error } = await supabase.from('user_data').select('key,value').in('key', SYNC_KEYS);
  if (error) {
    set({ sync: 'error', error: 'Could not reach your account. Your data is still on this device.' });
    return;
  }
  const remote = Object.fromEntries((data ?? []).map((r) => [r.key, r.value]));
  SYNC_KEYS.forEach((key) => {
    const merged = MERGE[key](readKey(key, null) ?? undefined, remote[key] ?? undefined);
    if (merged != null) writeKeySilently(key, merged);
  });
  await push(SYNC_KEYS.filter((k) => readKey(k, null) != null || remote[k] != null));
}

if (cloudEnabled) {
  onWrite((key, _value, { silent }) => {
    if (silent || !userId || !SYNC_KEYS.includes(key)) return;
    dirty.add(key);
    clearTimeout(timer);
    timer = setTimeout(() => {
      const keys = [...dirty];
      dirty.clear();
      push(keys);
    }, 1200);
  });

  supabase.auth.onAuthStateChange((event, session) => {
    if (event === 'PASSWORD_RECOVERY') set({ recovery: true });
    const user = session?.user ?? null;
    const changed = (user?.id ?? null) !== userId;
    userId = user?.id ?? null;
    set({ status: user ? 'in' : 'out', user: user ? { id: user.id, email: user.email } : null });
    if (user && changed) setTimeout(syncNow, 0); // never await supabase calls inside this callback
  });
}

// ------------------------------------------------------------------- auth
const here = () => `${window.location.origin}${window.location.pathname}`;

function friendly(error) {
  const m = error?.message ?? '';
  if (/invalid login/i.test(m)) return 'That email and password do not match.';
  if (/already registered|already been registered/i.test(m)) return 'That email already has an account. Try logging in.';
  if (/password/i.test(m) && /(least|short|weak)/i.test(m)) return 'Choose a longer password (at least 6 characters).';
  if (/email not confirmed/i.test(m)) return 'Confirm your email first. Check your inbox for the link.';
  if (/rate limit|too many/i.test(m)) return 'Too many tries. Wait a minute and try again.';
  if (/fetch|network/i.test(m)) return "Couldn't reach the account service. Check your connection.";
  return m || 'Something went wrong. Try again.';
}

/** Returns { ok, needsConfirm?, error? } */
export async function signUp(email, password) {
  const { data, error } = await supabase.auth.signUp({ email, password, options: { emailRedirectTo: here() } });
  if (error) return { ok: false, error: friendly(error) };
  // With email confirmation on, there's a user but no session yet. A repeat signup returns no identities.
  if (data.user && data.user.identities?.length === 0) return { ok: false, error: friendly({ message: 'already registered' }) };
  return { ok: true, needsConfirm: !data.session };
}

export async function signIn(email, password) {
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  return error ? { ok: false, error: friendly(error) } : { ok: true };
}

export async function changePassword(password) {
  const { error } = await supabase.auth.updateUser({ password });
  if (!error) set({ recovery: false });
  return error ? { ok: false, error: friendly(error) } : { ok: true };
}

/** Emails a reset link. Always reports success so the form can't be used to find out who has an account. */
export async function sendPasswordReset(email) {
  const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: here() });
  if (error && /rate limit|too many|fetch|network/i.test(error.message)) return { ok: false, error: friendly(error) };
  return { ok: true };
}

export const dismissRecovery = () => set({ recovery: false });

/** Deletes the account and its cloud copy (needs delete_my_account() from supabase/schema.sql). Data on this device stays. */
export async function deleteAccount() {
  const { error } = await supabase.rpc('delete_my_account');
  if (error) {
    const missing = /could not find the function|not exist|404/i.test(error.message ?? '');
    return { ok: false, error: missing ? 'Account deletion is not set up on this site yet.' : friendly(error) };
  }
  clearTimeout(timer);
  dirty.clear();
  await signOut();
  return { ok: true };
}

export async function signOut() {
  await supabase.auth.signOut();
  userId = null;
}

/** Plain-text status for troubleshooting (shown at the bottom of the page with ?cloud-check). */
export function cloudDiagnostic() {
  if (cloudEnabled) {
    let host = '';
    try {
      host = new globalThis.URL(URL).host;
    } catch {
      host = 'invalid URL';
    }
    return `Cloud save is configured (${host}).`;
  }
  const missing = [!URL && 'VITE_SUPABASE_URL', !ANON && 'VITE_SUPABASE_ANON_KEY'].filter(Boolean).join(' and ');
  return `Cloud save is off: this build has no ${missing}.`;
}
