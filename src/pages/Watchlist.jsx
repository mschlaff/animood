import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Minus, Plus, Trash2 } from 'lucide-react';
import { MOODS } from '../lib/moods.js';
import { useWatchlist } from '../lib/storage.js';
import { Cover, Mascot, PageHeader } from '../components/ui.jsx';

const TABS = [
  { id: 'watching', label: 'Watching' },
  { id: 'completed', label: 'Completed' },
  { id: 'plan', label: 'Plan to watch' },
];

function WatchlistCard({ entry, onUpdate, onRemove }) {
  const total = entry.episodes;
  const pct = total ? Math.min(100, Math.round((entry.progress / total) * 100)) : entry.status === 'completed' ? 100 : 0;

  function setProgress(next) {
    const clamped = Math.max(0, total ? Math.min(total, next) : next);
    let status = entry.status;
    if (total && clamped >= total) status = 'completed';
    else if (clamped > 0 && status === 'plan') status = 'watching';
    else if (clamped > 0 && status === 'completed') status = 'watching';
    onUpdate(entry.id, { progress: clamped, status });
  }

  function setStatus(status) {
    const patch = { status };
    if (status === 'completed' && total) patch.progress = total;
    if (status === 'plan') patch.progress = 0;
    onUpdate(entry.id, patch);
  }

  return (
    <article className="card wl-card">
      <Link to={`/anime/${entry.id}`} className="wl-cover" aria-label={`Open ${entry.title}`}>
        <Cover src={entry.image} title={entry.title} className="card-cover" />
      </Link>
      <div className="wl-body">
        <div className="wl-top">
          <Link to={`/anime/${entry.id}`} className="card-title" title={entry.title}>
            {entry.title}
          </Link>
          <button type="button" className="icon-btn" onClick={() => onRemove(entry.id)} aria-label={`Remove ${entry.title}`}>
            <Trash2 size={16} />
          </button>
        </div>

        <div className="progress" role="progressbar" aria-valuemin={0} aria-valuemax={total ?? 100} aria-valuenow={entry.progress}>
          <div className="progress-fill" style={{ width: `${pct}%` }} />
        </div>
        <div className="wl-progress-row">
          <span className="meta">
            {entry.progress}
            {total ? ` / ${total}` : ''} episodes
          </span>
          <div className="stepper">
            <button type="button" className="icon-btn" onClick={() => setProgress(entry.progress - 1)} aria-label="One episode back">
              <Minus size={15} />
            </button>
            <button type="button" className="icon-btn" onClick={() => setProgress(entry.progress + 1)} aria-label="One episode forward">
              <Plus size={15} />
            </button>
          </div>
        </div>

        <div className="wl-selects">
          <label>
            <span className="sr-only">Status</span>
            <select value={entry.status} onChange={(e) => setStatus(e.target.value)}>
              {TABS.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.label}
                </option>
              ))}
            </select>
          </label>
          <label>
            <span className="sr-only">How it made you feel</span>
            <select value={entry.mood ?? ''} onChange={(e) => onUpdate(entry.id, { mood: e.target.value || null })}>
              <option value="">Felt: —</option>
              {MOODS.map((m) => (
                <option key={m.id} value={m.id}>
                  Felt: {m.label}
                </option>
              ))}
            </select>
          </label>
        </div>

        <label className="sr-only" htmlFor={`note-${entry.id}`}>
          Journal note for {entry.title}
        </label>
        <textarea
          key={entry.note}
          id={`note-${entry.id}`}
          rows={2}
          maxLength={300}
          placeholder="Journal a thought..."
          defaultValue={entry.note}
          onBlur={(e) => e.target.value !== entry.note && onUpdate(entry.id, { note: e.target.value })}
        />
      </div>
    </article>
  );
}

export default function Watchlist() {
  const [tab, setTab] = useState('watching');
  const { items, update, remove } = useWatchlist();
  const all = Object.values(items);
  const counts = Object.fromEntries(TABS.map((t) => [t.id, all.filter((e) => e.status === t.id).length]));
  const shown = all.filter((e) => e.status === tab).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));

  return (
    <div>
      <PageHeader title="My Watchlist" subtitle="your anime, your feelings">
        <Link to="/" className="btn btn-primary">
          <Plus size={16} /> Find something
        </Link>
      </PageHeader>

      <div className="chips" role="tablist" aria-label="Watchlist status">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={tab === t.id}
            className={`chip ${tab === t.id ? 'active' : ''}`}
            onClick={() => setTab(t.id)}
          >
            {t.label} · {counts[t.id]}
          </button>
        ))}
      </div>

      {shown.length === 0 ? (
        <div className="state">
          <Mascot className="mascot-state" />
          <div className="cloud">
            {all.length === 0
              ? 'Nothing saved yet. Tell me how you feel and add what catches your eye.'
              : 'Nothing in this list yet.'}
          </div>
          {all.length === 0 && (
            <Link to="/" className="btn btn-soft">
              Check in with a mood
            </Link>
          )}
        </div>
      ) : (
        <div className="stack">
          {shown.map((entry) => (
            <WatchlistCard key={entry.id} entry={entry} onUpdate={update} onRemove={remove} />
          ))}
        </div>
      )}
    </div>
  );
}
