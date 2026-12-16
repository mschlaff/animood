import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Bookmark, BookmarkCheck, ChevronLeft, ExternalLink, Heart, Play } from 'lucide-react';
import { getAnime, getStreamingLinks } from '../lib/api.js';
import { MOODS, moodsForAnime } from '../lib/moods.js';
import { useFeedback, useMal, useMoodLog, useWatchlist } from '../lib/storage.js';
import { STATUS_LABEL } from '../lib/mal.js';
import { Cover, ErrorBubble, FeedbackButtons, MoodChips, Score } from '../components/ui.jsx';

export default function Details() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [state, setState] = useState({ status: 'loading', anime: null });
  const [reload, setReload] = useState(0);
  const [expanded, setExpanded] = useState(false);
  const [logging, setLogging] = useState(false);
  const [logMood, setLogMood] = useState(null);
  const [logNote, setLogNote] = useState('');
  const [logged, setLogged] = useState(false);
  const [watch, setWatch] = useState({ status: 'idle', links: [] });

  const { items: watchlist, add, remove } = useWatchlist();
  const { data: mal } = useMal();
  const { add: addToLog } = useMoodLog();
  const { items: feedback, rate } = useFeedback();

  useEffect(() => {
    const controller = new AbortController();
    setState({ status: 'loading', anime: null });
    setExpanded(false);
    setLogging(false);
    setLogged(false);
    getAnime(id, controller.signal)
      .then((anime) => {
        if (controller.signal.aborted) return;
        setState({ status: 'done', anime });
        // Where to watch: use what the show came with, otherwise ask AniList.
        if (anime.streaming?.length) return setWatch({ status: 'done', links: anime.streaming });
        setWatch({ status: 'loading', links: [] });
        getStreamingLinks(anime.id, controller.signal)
          .then((links) => !controller.signal.aborted && setWatch({ status: 'done', links }))
          .catch(() => !controller.signal.aborted && setWatch({ status: 'done', links: [] }));
      })
      .catch((err) => {
        if (err.name === 'AbortError' || controller.signal.aborted) return;
        setState({ status: 'error', anime: null, message: err.status === 404 ? 'not found' : err.message });
      });
    return () => controller.abort();
  }, [id, reload]);

  function goBack() {
    if (window.history.length > 1) navigate(-1);
    else navigate('/');
  }

  const { anime } = state;
  const inList = anime ? watchlist[anime.id] : null;
  const feelsLike = anime ? moodsForAnime(anime) : [];

  function toggleWatchlist() {
    if (!anime) return;
    if (inList) remove(anime.id);
    else add(anime);
  }

  function openLogging() {
    setLogging(true);
    setLogMood(feelsLike[0]?.id ?? null);
  }

  function saveFeeling() {
    if (!anime || !logMood) return;
    addToLog({ mood: logMood, note: logNote.trim(), animeId: anime.id, animeTitle: anime.title });
    if (inList) {
      // keep the watchlist journal in step with the feeling just logged
      add(anime, { mood: logMood, ...(logNote.trim() ? { note: logNote.trim() } : {}) });
    }
    setLogged(true);
    setLogging(false);
    setLogNote('');
  }

  return (
    <div className="details">
      <button type="button" className="btn btn-ghost back" onClick={goBack}>
        <ChevronLeft size={18} /> Back
      </button>

      {state.status === 'loading' && (
        <div className="details-hero skeleton" aria-busy="true" aria-label="Loading anime">
          <div className="cover details-cover" />
          <div className="details-info">
            <div className="sk-line w60" />
            <div className="sk-line w40" />
            <div className="sk-line" />
          </div>
        </div>
      )}

      {state.status === 'error' && <ErrorBubble message={state.message} onRetry={() => setReload((n) => n + 1)} />}

      {anime && (
        <>
          <section className="details-hero">
            <Cover src={anime.image} title={anime.title} className="details-cover" />
            <div className="details-info">
              <h1 className="display details-title">{anime.title}</h1>
              {anime.japaneseTitle && <p className="subtitle">{anime.japaneseTitle}</p>}
              <p className="meta">
                {[anime.type, anime.studios[0], anime.year, anime.episodes ? `${anime.episodes} episodes` : null, anime.status]
                  .filter(Boolean)
                  .join(' · ')}
              </p>
              <div className="details-score">
                <Score value={anime.score} />
              </div>
              <div className="tags">
                {anime.genres.map((g) => (
                  <span className="tag" key={g}>
                    {g}
                  </span>
                ))}
              </div>
              {feelsLike.length > 0 && (
                <div className="feels">
                  <span className="meta">Feels like</span>
                  {feelsLike.map((m) => (
                    <span className="tag tag-mood" key={m.id} style={{ background: m.color }}>
                      {m.label}
                    </span>
                  ))}
                </div>
              )}
            </div>
          </section>

          <section className="card details-synopsis">
            <h2 className="display section-title">Synopsis</h2>
            <p className={expanded ? 'synopsis' : 'synopsis clamp'}>{anime.synopsis || 'No synopsis available yet.'}</p>
            {anime.synopsis.length > 280 && (
              <button type="button" className="btn btn-ghost" onClick={() => setExpanded((v) => !v)}>
                {expanded ? 'Show less' : 'Read more'}
              </button>
            )}
          </section>

          <section className="card watch-panel" aria-label="Where to watch">
            <h2 className="display section-title">Where to watch</h2>
            {watch.status === 'loading' && <p className="meta">Looking for streaming links…</p>}
            {watch.status === 'done' && watch.links.length > 0 && (
              <div className="watch-links">
                {watch.links.map((l) => (
                  <a key={l.name} className="btn btn-soft" href={l.url} target="_blank" rel="noreferrer">
                    <Play size={14} aria-hidden="true" /> {l.name}
                  </a>
                ))}
              </div>
            )}
            {watch.status === 'done' && watch.links.length === 0 && (
              <p className="meta">No streaming links are listed for this show yet.</p>
            )}
            <p className="meta">Availability depends on your country.</p>
          </section>

          {mal?.entries?.[anime.id] && (
            <p className="meta mal-seen">
              On your MyAnimeList: {STATUS_LABEL[mal.entries[anime.id][0]] ?? mal.entries[anime.id][0]}
              {mal.entries[anime.id][1] ? ` · you scored it ${mal.entries[anime.id][1]}/10` : ''}
            </p>
          )}

          <section className="rate-row">
            <span className="meta">Does this fit your taste?</span>
            <FeedbackButtons value={feedback[anime.id]?.v} onRate={(v) => rate(anime, v, null)} />
          </section>

          <section className="actions">
            <button type="button" className="btn btn-primary" onClick={toggleWatchlist}>
              {inList ? <BookmarkCheck size={17} /> : <Bookmark size={17} />}
              {inList ? 'In your watchlist' : 'Add to watchlist'}
            </button>
            <button type="button" className="btn btn-soft" onClick={openLogging} disabled={logging}>
              <Heart size={17} /> {logged ? 'Log another feeling' : 'Log this feeling'}
            </button>
            {inList && (
              <Link to="/watchlist" className="btn btn-ghost">
                Open watchlist
              </Link>
            )}
            {anime.url && (
              <a className="btn btn-ghost" href={anime.url} target="_blank" rel="noreferrer">
                <ExternalLink size={16} /> MyAnimeList
              </a>
            )}
          </section>

          {logged && !logging && (
            <p className="notice" role="status">
              Saved to your <Link to="/timeline">mood timeline</Link>.
            </p>
          )}

          {logging && (
            <section className="card log-panel">
              <h2 className="display section-title">How did it make you feel?</h2>
              <MoodChips selected={logMood} onSelect={(m) => setLogMood(m.id)} moods={MOODS} />
              <label className="sr-only" htmlFor="log-note">
                Journal note
              </label>
              <textarea
                id="log-note"
                rows={3}
                maxLength={300}
                placeholder="A line or two for your journal (optional)"
                value={logNote}
                onChange={(e) => setLogNote(e.target.value)}
              />
              <div className="row">
                <button type="button" className="btn btn-primary" onClick={saveFeeling} disabled={!logMood}>
                  Save to timeline
                </button>
                <button type="button" className="btn btn-ghost" onClick={() => setLogging(false)}>
                  Cancel
                </button>
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
}
