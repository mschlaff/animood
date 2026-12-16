import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, Download, RefreshCw, Share2 } from 'lucide-react';
import { MOOD_BY_ID, rankByMood } from '../lib/moods.js';
import { getTopAnime, recommendForMoods } from '../lib/api.js';
import { seriesKey } from '../lib/taste.js';
import { MIN_PICKS, RESULTS, canvasBlob, drawCard, scorePicks } from '../lib/quiz.js';
import { CloudBubble, Cover, ErrorBubble, PageHeader } from '../components/ui.jsx';

const POOL = 36;

function shuffle(list) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// A mix of crowd favorites and lesser-known shows, one per series, so the picks say something about you.
async function loadPool(signal) {
  const runs = await Promise.allSettled([
    getTopAnime(1, signal, 'popular', 24),
    getTopAnime(2, signal, 'popular', 24),
    getTopAnime(1, signal, 'gem', 24),
  ]);
  const lists = runs.filter((r) => r.status === 'fulfilled').map((r) => r.value);
  if (!lists.length) throw runs[0].reason;
  const seen = new Set();
  const out = [];
  lists.flat().forEach((a) => {
    const k = seriesKey(a.title);
    if (seen.has(k)) return;
    seen.add(k);
    out.push(a);
  });
  if (!out.length) throw new Error('empty');
  return shuffle(out).slice(0, POOL);
}

function Result({ picks, outcome, onRetake }) {
  const [suggestions, setSuggestions] = useState(null);
  const canvasRef = useRef(null);
  const [img, setImg] = useState('');
  const [note, setNote] = useState('');
  const { top, second } = outcome;
  const mood = MOOD_BY_ID[top];
  const [title, blurb] = RESULTS[top];

  useEffect(() => {
    const ctl = new AbortController();
    const have = new Set(picks.map((p) => seriesKey(p.title)));
    recommendForMoods(second ? [top, second] : [top], 1, ctl.signal, 'popular', 24)
      .then((r) => {
        const list = r.filter((a) => !have.has(seriesKey(a.title)));
        setSuggestions(rankByMood(list, [top]).slice(0, 4));
      })
      .catch(() => !ctl.signal.aborted && setSuggestions([]));
    return () => ctl.abort();
  }, [picks, top, second]);

  useEffect(() => {
    if (!suggestions || !canvasRef.current) return;
    drawCard(canvasRef.current, { top, second, suggestions: suggestions.slice(0, 3).map((s) => s.title) }).then(() =>
      setImg(canvasRef.current.toDataURL('image/png')),
    );
  }, [suggestions, top, second]);

  async function share() {
    const blob = await canvasBlob(canvasRef.current);
    const file = new File([blob], `my-anime-mood-${top}.png`, { type: 'image/png' });
    try {
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], title: `My anime mood is ${mood.label}`, text: 'Find your anime mood on animood' });
        return;
      }
    } catch (err) {
      if (err.name === 'AbortError') return; // they closed the share sheet
    }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = file.name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    setNote('Saved to your downloads.');
  }

  return (
    <div className="quiz-result">
      <CloudBubble>
        <p className="quiz-kicker">Your anime mood is</p>
        <h2 className="display quiz-mood" style={{ color: 'var(--navy)' }}>{mood.label}</h2>
        <p className="quiz-title display">{title}{second && <span> with a hint of {MOOD_BY_ID[second].label.toLowerCase()}</span>}</p>
        <p>{blurb}</p>
      </CloudBubble>

      <h2 className="display quiz-h">Try these next</h2>
      {suggestions === null && <p className="subtitle">Finding shows for you...</p>}
      {suggestions?.length === 0 && <p className="subtitle">I couldn't reach the anime database for suggestions. You can still share your card.</p>}
      {suggestions?.length > 0 && (
        <ul className="quiz-suggest">
          {suggestions.map((s) => (
            <li key={s.id}>
              <Link to={`/anime/${s.id}`} className="quiz-pick-link">
                <Cover src={s.image} title={s.title} className="quiz-cover" />
                <span>{s.title}</span>
                {s.why && <small>{s.why}</small>}
              </Link>
            </li>
          ))}
        </ul>
      )}

      <h2 className="display quiz-h">Your share card</h2>
      <canvas ref={canvasRef} hidden />
      {img ? <img className="quiz-card" src={img} alt={`Share card: my anime mood is ${mood.label}`} /> : <div className="quiz-card quiz-card-wait" />}
      <p className="subtitle">Made for Instagram stories. On a phone you can also press and hold the picture to save it.</p>
      <div className="quiz-actions">
        <button type="button" className="btn btn-primary" onClick={share} disabled={!img}>
          {navigator.canShare ? <Share2 size={16} aria-hidden="true" /> : <Download size={16} aria-hidden="true" />}
          {navigator.canShare ? 'Share or save card' : 'Download card'}
        </button>
        <button type="button" className="btn btn-soft" onClick={onRetake}>
          <RefreshCw size={16} aria-hidden="true" /> Retake quiz
        </button>
      </div>
      {note && <p className="subtitle" role="status">{note}</p>}
    </div>
  );
}

export default function Quiz() {
  const [pool, setPool] = useState({ status: 'loading', items: [] });
  const [picked, setPicked] = useState(() => new Set());
  const [outcome, setOutcome] = useState(null);
  const [reload, setReload] = useState(0);

  useEffect(() => {
    const ctl = new AbortController();
    setPool({ status: 'loading', items: [] });
    loadPool(ctl.signal)
      .then((items) => setPool({ status: 'ready', items }))
      .catch((err) => !ctl.signal.aborted && setPool({ status: 'error', items: [], message: err.message }));
    return () => ctl.abort();
  }, [reload]);

  const picks = useMemo(() => pool.items.filter((a) => picked.has(a.id)), [pool.items, picked]);
  const toggle = (id) =>
    setPicked((s) => {
      const n = new Set(s);
      n.has(id) ? n.delete(id) : n.add(id);
      return n;
    });

  if (outcome)
    return (
      <>
        <PageHeader title="Your anime mood" />
        <Result picks={picks} outcome={outcome} onRetake={() => { setOutcome(null); setPicked(new Set()); setReload((n) => n + 1); }} />
      </>
    );

  return (
    <>
      <PageHeader title="Discover your anime mood" subtitle="Tap the shows you love or have watched. Pick at least three, then see your mood." />
      {pool.status === 'error' && <ErrorBubble message={pool.message} onRetry={() => setReload((n) => n + 1)} />}
      {pool.status === 'loading' && <p className="subtitle" aria-busy="true">Gathering shows...</p>}
      {pool.status === 'ready' && (
        <>
          <ul className="quiz-grid">
            {pool.items.map((a) => (
              <li key={a.id}>
                <button type="button" className={`quiz-tile ${picked.has(a.id) ? 'on' : ''}`} aria-pressed={picked.has(a.id)} onClick={() => toggle(a.id)}>
                  <Cover src={a.image} title={a.title} className="quiz-cover" />
                  <span className="quiz-name">{a.title}</span>
                  {picked.has(a.id) && <Check className="quiz-check" size={18} aria-hidden="true" />}
                </button>
              </li>
            ))}
          </ul>
          <div className="quiz-bar">
            <span>{picked.size} picked</span>
            <button type="button" className="btn btn-primary" disabled={picked.size < MIN_PICKS} onClick={() => setOutcome(scorePicks(picks))}>
              {picked.size < MIN_PICKS ? `Pick ${MIN_PICKS - picked.size} more` : 'Show my mood'}
            </button>
          </div>
        </>
      )}
    </>
  );
}
