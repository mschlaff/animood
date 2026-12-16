import { useRef, useState } from 'react';
import { ExternalLink, Link2, Upload } from 'lucide-react';
import { useMal, useWatchlist } from '../lib/storage.js';
import { EXPORT_URL, MalError, buildSeeds, buildWatchlistEntries, compactEntries, readExportFile, summarize } from '../lib/mal.js';

/** Import your MyAnimeList list from its export file (browsers can't read a profile directly). */
export default function ConnectMal() {
  const { data, connect, setHideSeen, disconnect } = useMal();
  const { addMissing } = useWatchlist();
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [importMsg, setImportMsg] = useState('');
  const [confirmOff, setConfirmOff] = useState(false);
  const fileRef = useRef(null);

  async function onFile(e) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError('');
    setImportMsg('');
    setBusy('Reading your export…');
    try {
      const result = await readExportFile(file);
      setBusy('Learning from your scores…');
      const seeds = await buildSeeds(result.entries);
      connect({
        username: result.username ?? data?.username ?? null,
        source: 'file',
        importedAt: new Date().toISOString(),
        entries: compactEntries(result.entries),
        seeds,
        hideSeen: data?.hideSeen ?? true,
      });
    } catch (err) {
      setError(err instanceof MalError ? err.message : "Couldn't read that file.");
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

  const picker = (
    <input ref={fileRef} type="file" accept=".xml,.gz,.xml.gz,application/gzip,text/xml" hidden onChange={onFile} aria-label="MyAnimeList export file" />
  );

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
          <button type="button" className="btn btn-ghost btn-xs" onClick={() => fileRef.current?.click()} disabled={Boolean(busy)}>
            {busy && !busy.startsWith('Fetching') ? busy : 'Update from a new export'}
          </button>
          <button type="button" className="btn btn-ghost btn-xs" onClick={() => (confirmOff ? (disconnect(), setConfirmOff(false)) : setConfirmOff(true))} onBlur={() => setConfirmOff(false)}>
            {confirmOff ? 'Tap again to disconnect' : 'Disconnect'}
          </button>
          {picker}
        </div>
        {importMsg && <p className="meta" role="status">{importMsg}</p>}
        {error && <p className="mal-error" role="alert">{error}</p>}
      </div>
    );
  }

  return (
    <div className="mal-panel">
      <p className="meta">Bring in your list so animood can skip shows you've seen and learn from your scores.</p>
      <ol className="mal-steps">
        <li>
          Open MyAnimeList's{' '}
          <a href={EXPORT_URL} target="_blank" rel="noreferrer">export page <ExternalLink size={12} aria-hidden="true" /></a> and choose <strong>Export My List</strong>.
        </li>
        <li>Download the anime list file (it ends in <code>.xml.gz</code>).</li>
        <li>Choose that file here.</li>
      </ol>
      <div className="mal-line">
        <button type="button" className="btn btn-primary" onClick={() => fileRef.current?.click()} disabled={Boolean(busy)}>
          <Upload size={15} /> {busy || 'Connect MyAnimeList'}
        </button>
        <span className="meta">Read on your device only.</span>
        {picker}
      </div>
      {error && <p className="mal-error" role="alert">{error}</p>}
    </div>
  );
}
