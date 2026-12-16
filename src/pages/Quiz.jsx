import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Check, Download, RefreshCw, Share2 } from 'lucide-react';
import { MOOD_BY_ID, rankByMood } from '../lib/moods.js';
import { recommendForMoods } from '../lib/api.js';
import { seriesKey } from '../lib/taste.js';
import { MIN_PICKS, RESULTS, canvasBlob, drawCard, firstEntries, scorePicks } from '../lib/quiz.js';
import { CloudBubble, Cover, ErrorBubble, PageHeader } from '../components/ui.jsx';

const PAGE_SHOWS = 9;

function shuffle(list) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// Each page leans toward a different feeling. The pages are not named, so people just pick what they know.
const CATEGORIES = [['energetic'], ['cozy'], ['melancholy'], ['intense'], ['dreamy']];

async function loadPages(signal) {
  const runs = await Promise.allSettled(CATEGORIES.map((ids) => recommendForMoods(ids, 1, signal, 'popular', 12)));
  if (runs.every((r) => r.status === 'rejected')) throw runs[0].reason;
  const taken = new Set();
  const pages = [];
  runs.forEach((r) => {
    if (r.status !== 'fulfilled') return;
    const list = firstEntries(r.value)
      .filter((a) => !taken.has(seriesKey(a.title)))
      .slice(0, PAGE_SHOWS);
    list.forEach((a) => taken.add(seriesKey(a.title)));
    if (list.length) pages.push(list);
  });
  if (!pages.length) throw new Error('empty');
  return pages.map(shuffle);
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
    drawCard(canvasRef.current, { top, second, suggestions: suggestions.slice(0, 3).map((s) => ({ title: s.title, image: s.image })) }).then(() =>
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
  const [pool, setPool] = useState({ status: 'loading', pages: [] });
  const [step, setStep] = useState(0);
  const [picked, setPicked] = useState(() => new Set());
  const [outcome, setOutcome] = useState(null);
  const [reload, setReload] = useState(0);

  useEffect(() => {
    const ctl = new AbortController();
    setPool({ status: 'loading', pages: [] });
    loadPages(ctl.signal)
      .then((pages) => setPool({ status: 'ready', pages }))
      .catch((err) => !ctl.signal.aborted && setPool({ status: 'error', pages: [], message: err.message }));
    return () => ctl.abort();
  }, [reload]);

  const all = useMemo(() => pool.pages.flat(), [pool.pages]);
  const picks = useMemo(() => all.filter((a) => picked.has(a.id)), [all, picked]);
  const toggle = (id) =>
    setPicked((s) => {
      const n = new Set(s);
      n.has(id) ? n.delete(id) : n.add(id);
      return n;
    });
  const go = (n) => {
    setStep(n);
    window.scrollTo(0, 0);
  };

  if (outcome)
    return (
      <>
        <PageHeader title="Your anime mood" />
        <Result picks={picks} outcome={outcome} onRetake={() => { setOutcome(null); setPicked(new Set()); setStep(0); setReload((n) => n + 1); }} />
      </>
    );

  const last = step === pool.pages.length - 1;
  return (
    <>
      <PageHeader title="Discover your anime mood" subtitle="Tap the shows you love or have watched. Skip any page you like. Pick at least three in total." />
      {pool.status === 'error' && <ErrorBubble message={pool.message} onRetry={() => setReload((n) => n + 1)} />}
      {pool.status === 'loading' && <p className="subtitle" aria-busy="true">Gathering shows...</p>}
      {pool.status === 'ready' && (
        <>
          <p className="quiz-step" role="status">Page {step + 1} of {pool.pages.length}</p>
          <ul className="quiz-grid">
            {pool.pages[step].map((a) => (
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
            <button type="button" className="btn btn-soft" onClick={() => go(step - 1)} disabled={step === 0} aria-label="Previous page">
              <ArrowLeft size={16} aria-hidden="true" />
            </button>
            <span>{picked.size} picked</span>
            {last ? (
              <button type="button" className="btn btn-primary" disabled={picked.size < MIN_PICKS} onClick={() => setOutcome(scorePicks(picks))}>
                {picked.size < MIN_PICKS ? `Pick ${MIN_PICKS - picked.size} more` : 'Show my mood'}
              </button>
            ) : (
              <button type="button" className="btn btn-primary" onClick={() => go(step + 1)}>
                Next <ArrowRight size={16} aria-hidden="true" />
              </button>
            )}
          </div>
        </>
      )}
    </>
  );
}
