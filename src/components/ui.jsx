import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Send, Star, Bookmark, Heart, CloudOff } from 'lucide-react';
import { MOODS, moodLabel } from '../lib/moods.js';

/** App-side chat bubble drawn as a little cloud. */
export function CloudBubble({ children, className = '' }) {
  return <div className={`cloud ${className}`}>{children}</div>;
}

/** User-side chat bubble. */
export function UserBubble({ children }) {
  return <div className="user-bubble">{children}</div>;
}

/** Cloud-shaped text field for describing a mood in your own words. */
export function CloudInput({ value, onChange, onSubmit, placeholder, disabled }) {
  return (
    <form
      className="cloud cloud-input"
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit();
      }}
    >
      <label className="sr-only" htmlFor="mood-input">
        Describe how you feel
      </label>
      <input
        id="mood-input"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        maxLength={120}
        autoComplete="off"
      />
      <button type="submit" className="send-btn" aria-label="Send" disabled={disabled || !value.trim()}>
        <Send size={15} />
      </button>
    </form>
  );
}

/** Row of selectable mood chips. `selected` is a mood id (or array of ids). */
export function MoodChips({ selected, onSelect, moods = MOODS }) {
  const selectedIds = Array.isArray(selected) ? selected : selected ? [selected] : [];
  return (
    <div className="chips" role="group" aria-label="Moods">
      {moods.map((m) => {
        const active = selectedIds.includes(m.id);
        return (
          <button
            key={m.id}
            type="button"
            className={`chip ${active ? 'active' : ''}`}
            aria-pressed={active}
            onClick={() => onSelect(m)}
          >
            {m.label}
          </button>
        );
      })}
    </div>
  );
}

export function MoodTag({ mood }) {
  if (!mood) return null;
  return <span className="tag">{moodLabel(mood)}</span>;
}

/** Cover art with a soft gradient + monogram fallback. */
export function Cover({ src, title, className = '' }) {
  const [failed, setFailed] = useState(false);
  if (!src || failed) {
    return (
      <div className={`cover cover-fallback ${className}`} aria-hidden="true">
        <span>{(title || '?').charAt(0).toUpperCase()}</span>
      </div>
    );
  }
  return (
    <img
      className={`cover ${className}`}
      src={src}
      alt=""
      loading="lazy"
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
    />
  );
}

export function Score({ value }) {
  if (value == null) return null;
  return (
    <span className="score" title="Score">
      <Star size={12} fill="currentColor" /> {value.toFixed(2)}
    </span>
  );
}

export function formatFans(n) {
  if (n == null) return null;
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(n >= 10_000_000 ? 0 : 1)}M fans`;
  if (n >= 1_000) return `${Math.round(n / 1_000)}K fans`;
  return `${n} fans`;
}

/** Segmented control for Popular / Hidden gem / Truly niche. */
export function TierToggle({ tiers, value, onChange, disabled }) {
  const active = tiers.find((t) => t.id === value);
  return (
    <div className="tier-row">
      <div className="tier-toggle" role="radiogroup" aria-label="Discovery">
        {tiers.map((t) => (
          <button
            key={t.id}
            type="button"
            role="radio"
            aria-checked={value === t.id}
            className={`tier-option ${value === t.id ? 'active' : ''}`}
            onClick={() => value !== t.id && onChange(t.id)}
            disabled={disabled && value !== t.id}
          >
            {t.label}
          </button>
        ))}
      </div>
      {active?.hint && <span className="meta tier-hint">{active.hint}</span>}
    </div>
  );
}

/** "Fits me" / "Not for me" — teaches animood your taste. `value` is 1, -1 or undefined. */
export function FeedbackButtons({ value, onRate }) {
  return (
    <div className="feedback" role="group" aria-label="Does this fit your taste?">
      <button
        type="button"
        className={`fb fb-yes ${value === 1 ? 'on' : ''}`}
        aria-pressed={value === 1}
        onClick={() => onRate(1)}
      >
        <Heart size={14} /> Fits me
      </button>
      <button
        type="button"
        className={`fb fb-no ${value === -1 ? 'on' : ''}`}
        aria-pressed={value === -1}
        onClick={() => onRate(-1)}
      >
        <CloudOff size={14} /> Not for me
      </button>
    </div>
  );
}

export function AnimeCard({ anime, inWatchlist, rating, onRate }) {
  const meta = [anime.type, anime.episodes ? `${anime.episodes} eps` : null, anime.year].filter(Boolean).join(' · ');
  const fans = formatFans(anime.fans);
  return (
    <article className={`card anime-tile ${rating === 1 ? 'is-loved' : ''}`}>
      <Link to={`/anime/${anime.id}`} className="card-link">
        <Cover src={anime.image} title={anime.title} className="card-cover" />
        <div className="card-body">
          <div className="card-head">
            <h3 className="card-title" title={anime.title}>
              {anime.title}
            </h3>
            {inWatchlist && <Bookmark size={16} fill="currentColor" className="saved-icon" aria-label="In your watchlist" />}
          </div>
          <div className="tags">
            {anime.genres.slice(0, 3).map((g) => (
              <span className="tag" key={g}>
                {g}
              </span>
            ))}
          </div>
          {anime.reason && <span className="tag tag-reason">{anime.reason}</span>}
          {anime.why && !anime.reason && <span className="tag tag-why">{anime.why}</span>}
          <p className="card-blurb">{anime.synopsis || 'No synopsis yet.'}</p>
          <div className="card-foot">
            <Score value={anime.score} />
            <span className="meta">{meta}</span>
            {fans && <span className="meta fans">{fans}</span>}
          </div>
        </div>
      </Link>
      {onRate && <FeedbackButtons value={rating} onRate={(v) => onRate(anime, v)} />}
    </article>
  );
}

export function SkeletonCards({ count = 6 }) {
  return (
    <div className="grid" aria-busy="true" aria-label="Loading recommendations">
      {Array.from({ length: count }, (_, i) => (
        <div className="card anime-card skeleton" key={i}>
          <div className="cover card-cover" />
          <div className="card-body">
            <div className="sk-line w60" />
            <div className="sk-line w40" />
            <div className="sk-line" />
            <div className="sk-line w80" />
          </div>
        </div>
      ))}
    </div>
  );
}

import mascotUrl from '../assets/mascot.webp';
import mascotCloudsUrl from '../assets/mascot-clouds.webp';

/** The animood mascot. `clouds` is the version with clouds and stars behind her. Decorative, so it is hidden from screen readers. */
export function Mascot({ clouds = false, className = '' }) {
  return <img className={`mascot ${className}`} src={clouds ? mascotCloudsUrl : mascotUrl} alt="" aria-hidden="true" draggable="false" />;
}

/** Genre chips. `selected` is an array of names; onToggle(name) is called on tap. */
export function GenreChips({ genres, selected, onToggle, label }) {
  return (
    <div className="genre-chips" role="group" aria-label={label}>
      {genres.map((g) => (
        <button key={g} type="button" className={`genre-chip ${selected.includes(g) ? 'on' : ''}`} aria-pressed={selected.includes(g)} onClick={() => onToggle(g)}>
          {g}
        </button>
      ))}
    </div>
  );
}

export function ErrorBubble({ message, onRetry }) {
  return (
    <div className="state">
      <CloudBubble>
        The sky got a bit cloudy and I couldn't reach the anime database{message ? ` (${message})` : ''}. Give it a moment and
        try again.
      </CloudBubble>
      {onRetry && (
        <button type="button" className="btn btn-soft" onClick={onRetry}>
          Try again
        </button>
      )}
    </div>
  );
}

export function PageHeader({ title, subtitle, children }) {
  return (
    <header className="page-header">
      <div>
        <h1 className="display">{title}</h1>
        {subtitle && <p className="subtitle">{subtitle}</p>}
      </div>
      {children}
    </header>
  );
}
