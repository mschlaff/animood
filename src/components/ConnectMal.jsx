import { useRef, useState } from 'react';
import { ExternalLink, Link2, Upload } from 'lucide-react';
import { CloudBubble } from './ui.jsx';
import { useMal, useWatchlist } from '../lib/storage.js';
import { EXPORT_URL, MalError, buildSeeds, buildWatchlistEntries, compactEntries, parseMalUsername, readExportFile, readPublicList, summarize } from '../lib/mal.js';

/** Connect a MyAnimeList list by profile name/link, or by export file as a fallback. */
export default function ConnectMal() {
  const { data, connect, setHideSeen, disconnect } = useMal();
  const { addMissing } = useWatchlist();
  const [importMsg, setImportMsg] = useState('');
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState('');
  const [error, setError] = useState(null); // { kind, message }
  const [confirmOff, setConfirmOff] = useState(false);
  const fileRef = useRef(null);

  async function finish(result, source) {
    setBusy('Learning from your scores…');
    const seeds = await buildSeeds(result.entries);
    connect({
      username: result.username,
      source,
      importedAt: new Date().toISOString(),
      entries: compactEntries(result.entries),
      seeds,
    });
    setOpen(false);
    setInput('');
    setError(null);
  }

  async function lookup(name) {
    setError(null);
    setBusy('Finding the public profile…');
    try {
      const result = await readPublicList(name, undefined, (n) => setBusy(`Reading list… ${n} shows`));
      await finish(result, 'profile');
    } catch (err) {
      setError(err instanceof MalError ? { kind: err.kind, message: err.message } : { kind: 'unreachable', message: "Couldn't read that profile." });
    } finally {
      setBusy('');
    }
  }

  function submit(e) {
    e.preventDefault();
    const name = parseMalUsername(input);
    if (!name) {
      setError({ kind: 'invalid', message: 'Enter a MyAnimeList username or a profile link like myanimelist.net/profile/name.' });
      return;
    }
    lookup(name);
  }

  async function onFile(e) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError(null);
    setBusy('Reading your export…');
    try {
      const result = await readExportFile(file);
      await finish(result, 'file');
    } catch (err) {
      setError({ kind: 'bad_file', message: err instanceof MalError ? err.message : "Couldn't read that file." });
    } finally {
      setBusy('');
    }
  }

  async function importToWatchlist() {
    setImportMsg('');
    setBusy('Fetching titles…');
    try {
      const { entries, skippedDropped, unresolved } = await buildWatchlistEntries(data.entries, undefined, (done, total) =>
        setBusy(`Fetching titles… ${done}/${total}`),
      );
      const added = addMissing(entries);
      const already = entries.length - added;
      setImportMsg(
        `Added ${added} show${added === 1 ? '' : 's'} to your watchlist` +
          (already ? `, ${already} already there` : '') +
          (skippedDropped ? `. Left out ${skippedDropped} dropped` : '') +
          (unresolved ? `. ${unresolved} couldn't be looked up and show as “MyAnimeList #id”` : '') +
          '.',
      );
    } catch {
      setImportMsg("Couldn't fetch show details right now. Try again in a moment.");
    } finally {
      setBusy('');
    }
  }

  if (data) {
    const counts = summarize(data.entries);
    const profile = data.username ? `https://myanimelist.net/profile/${encodeURIComponent(data.username)}` : null;
    return (
      <div className="mal-panel mal-connected">
        <div className="mal-line">
          <span className="tag tag-taste">
            <Link2 size={13} aria-hidden="true" />
            {data.username ? `MyAnimeList · ${data.username}` : 'MyAnimeList list'}
          </span>
          <span className="meta">
            {counts.seen} seen · {counts.plan} planned · {data.seeds?.length ?? 0} used to learn your taste
          </span>
          {profile && (
            <a className="meta mal-link" href={profile} target="_blank" rel="noreferrer">
              Profile <ExternalLink size={12} aria-hidden="true" />
            </a>
          )}
        </div>
        <div className="mal-line">
          <label className="mal-switch">
            <input type="checkbox" checked={data.hideSeen !== false} onChange={(e) => setHideSeen(e.target.checked)} />
            Hide shows I've seen
          </label>
          <button type="button" className="btn btn-soft btn-xs" onClick={importToWatchlist} disabled={Boolean(busy)}>
            {busy.startsWith('Fetching') ? busy : 'Add my list to Watchlist'}
          </button>
          <button type="button" className="btn btn-ghost btn-xs" onClick={() => (data.source === 'profile' && data.username ? lookup(data.username) : fileRef.current?.click())} disabled={Boolean(busy)}>
            {busy && !busy.startsWith('Fetching') ? busy : 'Refresh'}
          </button>
          <button type="button" className="btn btn-ghost btn-xs" onClick={() => (confirmOff ? (disconnect(), setConfirmOff(false)) : setConfirmOff(true))} onBlur={() => setConfirmOff(false)}>
            {confirmOff ? 'Tap again to disconnect' : 'Disconnect'}
          </button>
          <input ref={fileRef} type="file" accept=".xml,.gz,.xml.gz,application/gzip,text/xml" hidden onChange={onFile} />
        </div>
        {importMsg && <p className="meta" role="status">{importMsg}</p>}
        {error && <p className="mal-error" role="alert">{error.message}</p>}
      </div>
    );
  }

  return (
    <div className="mal-panel">
      {!open ? (
        <button type="button" className="btn btn-soft" onClick={() => setOpen(true)}>
          <Link2 size={15} /> Connect MyAnimeList
        </button>
      ) : (
        <>
          <CloudBubble>Type your MyAnimeList username or paste your profile link. Your list must be public.</CloudBubble>
          <form className="mal-form" onSubmit={submit}>
            <input
              className="mal-input"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="username or myanimelist.net/profile/…"
              aria-label="MyAnimeList username or profile link"
              autoCapitalize="off"
              autoCorrect="off"
              spellCheck="false"
              disabled={Boolean(busy)}
            />
            <button type="submit" className="btn btn-primary" disabled={Boolean(busy) || !input.trim()}>
              {busy || 'Find profile'}
            </button>
            <button type="button" className="btn btn-ghost" onClick={() => { setOpen(false); setError(null); }} disabled={Boolean(busy)}>
              Cancel
            </button>
          </form>
          {error && (
            <div className="mal-error" role="alert">
              <p>{error.message}</p>
              {(error.kind === 'unreachable' || error.kind === 'private') && (
                <p className="meta">
                  {error.kind === 'private' ? 'Set your anime list to public in MyAnimeList privacy settings, or ' : 'Browsers can block this lookup. '}
                  upload your list export instead: <a href={EXPORT_URL} target="_blank" rel="noreferrer">export it here</a>, then choose the file.
                </p>
              )}
            </div>
          )}
          <div className="mal-line">
            <button type="button" className="btn btn-soft btn-xs" onClick={() => fileRef.current?.click()} disabled={Boolean(busy)}>
              <Upload size={13} /> Upload export file instead
            </button>
            <span className="meta">.xml or .xml.gz · read on your device only</span>
            <input ref={fileRef} type="file" accept=".xml,.gz,.xml.gz,application/gzip,text/xml" hidden onChange={onFile} />
          </div>
        </>
      )}
    </div>
  );
}
