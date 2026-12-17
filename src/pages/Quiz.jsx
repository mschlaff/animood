import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Cloud, Download, Heart, Moon, RefreshCw, Share2, Sparkles, Star } from 'lucide-react';
import { MOOD_BY_ID, rankByMood } from '../lib/moods.js';
import { getBasicsForMalIds, getGenresForMalIds, getRelationsForMalIds, getShowsByTitles, getTopAnime, recommendForMoods } from '../lib/api.js';
import { useMal, useWatchlist } from '../lib/storage.js';
import { seenIds } from '../lib/mal.js';
import { useCloud } from '../lib/sync.js';
import { CURATED, PINNED } from '../lib/curated.js';
import { seriesKey } from '../lib/taste.js';
import { MIN_PICKS, auraFor, canvasBlob, decodeResult, drawCard, encodeResult, matchLine, matchPct, firstEntries, firstOfFranchise, isBlocked, isTaken, scorePicks } from '../lib/quiz.js';
import { Cover, ErrorBubble } from '../components/ui.jsx';

const PAGE_SHOWS = 15; // 5 rows of 3 on a phone, 3 rows of 5 on a desktop

function shuffle(list) {
  const a = [...list];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// Fallback only: generic mood lists, used when the hand-picked titles can't be looked up. [moods, tier, page].
const SOURCES = [
  [['energetic'], 'popular', 1], [['cozy'], 'popular', 1], [['melancholy'], 'popular', 1], [['intense'], 'popular', 1],
  [['dreamy'], 'popular', 1], [['hopeful'], 'popular', 1], [['nostalgic'], 'popular', 1], [['calm'], 'popular', 1],
  [['energetic', 'intense'], 'popular', 1], [['cozy', 'dreamy'], 'popular', 1], [['melancholy', 'hopeful'], 'popular', 1],
  [['energetic'], 'popular', 2], [['intense'], 'popular', 2], [['dreamy'], 'gem', 1], [['melancholy'], 'gem', 1],
];
const MAX_PAGES = 10;
const MINE = 50; // how many of your own best-rated shows to look up (one AniList batch)
const PROMPTS = ['Tap anything you love or have watched', 'Ooh, lovely taste so far', 'Keep tapping, no rush', 'Good picks, keep going', 'Halfway there', 'Still going strong', 'Plenty more to see', 'Nearly done', 'Almost at the reveal', 'Last page, then the big reveal'];

/** Shows from the viewer's imported MyAnimeList (best rated first), so the quiz has some they actually know. */
async function loadMine(entries, signal) {
  const ids = Object.entries(entries ?? {})
    .filter(([, [status]]) => status === 'completed' || status === 'watching')
    .sort((x, y) => y[1][1] - x[1][1])
    .slice(0, MINE)
    .map(([id]) => Number(id));
  if (!ids.length) return [];
  try {
    const [basics, genres] = await Promise.all([getBasicsForMalIds(ids, signal), getGenresForMalIds(ids, signal)]);
    return firstEntries(
      ids.filter((id) => basics.has(id)).map((id) => ({ id, title: basics.get(id).title, image: basics.get(id).image, genres: genres.get(id) ?? [], tags: [], synopsis: '', type: 'TV' })),
    );
  } catch (err) {
    if (signal?.aborted) throw err;
    return []; // AniList down: the quiz still works with the regular shows
  }
}

// Shows already looked up are remembered on this device for a week, so repeat visits skip most of the waiting.
const TITLE_CACHE = 'animood:quiz-titles:v1';
const TITLE_TTL = 7 * 24 * 60 * 60 * 1000;
function readTitleCache() {
  try {
    const c = JSON.parse(localStorage.getItem(TITLE_CACHE));
    if (c && Date.now() - c.at < TITLE_TTL) return c;
  } catch {
    /* no cache yet */
  }
  return { at: Date.now(), items: {} };
}

async function lookupTitles(titles, cache, signal) {
  const need = titles.filter((t) => !(t in cache.items));
  if (need.length) {
    (await getShowsByTitles(need, signal)).forEach(([t, a]) => {
      cache.items[t] = a && { ...a, synopsis: (a.synopsis ?? '').slice(0, 400) };
    });
    try {
      localStorage.setItem(TITLE_CACHE, JSON.stringify(cache));
    } catch {
      /* storage full: it still works, just uncached */
    }
  }
  return titles.map((t) => cache.items[t]).filter(Boolean);
}

/** AniList's prequel links drop sequels that the title check can't recognise. */
async function onlyFirsts(list, signal) {
  const ids = list.map((a) => a.id).filter((id) => Number.isInteger(id));
  return firstOfFranchise(list, ids.length ? await getRelationsForMalIds(ids, signal) : new Map());
}

/**
 * Builds the quiz pages and hands them over as they become ready, so the first page shows quickly and the rest keep loading
 * behind it. Pages that were already shown never change; new ones are only added at the end.
 * emit({ pages, extra, done }): extra = unused shows (used for suggestions).
 */
async function streamPages(signal, entries, emit) {
  const cache = readTitleCache();
  const room = MAX_PAGES * PAGE_SHOWS;
  const taken = [];
  const ids = new Set();
  const accept = (list) =>
    firstEntries(list).filter((a) => {
      if (ids.has(a.id) || isTaken(taken, a)) return false;
      ids.add(a.id);
      taken.push(seriesKey(a.title));
      return true;
    });
  const q = { mine: [], curated: [], top: [] };
  const pages = [];
  let n = 0;
  const pending = () => q.mine.length + q.curated.length + q.top.length;
  const next = () => {
    n += 1; // every third show is one you know, one in four is a popular one, the rest are hand-picked
    if (n % 3 === 1 && q.mine.length) return q.mine.shift();
    if (n % 4 === 0 && q.top.length) return q.top.shift();
    return q.curated.shift() ?? q.top.shift() ?? q.mine.shift();
  };
  let mineReady = !entries || !Object.keys(entries).length; // with an imported list, wait for it so your shows are mixed in from page 1
  const flush = (done) => {
    if (!mineReady && !done) return;
    while (pages.length < MAX_PAGES && pending() >= PAGE_SHOWS) pages.push(shuffle(Array.from({ length: PAGE_SHOWS }, next)));
    if (done && !pages.length && pending()) pages.push(shuffle(Array.from({ length: pending() }, next))); // too few shows to fill a page
    if (!signal.aborted) emit({ pages: [...pages], extra: [...q.mine, ...q.curated, ...q.top], done });
  };
  const enough = () => pages.length * PAGE_SHOWS + pending() >= room + 40;

  const tops = (async () => {
    for (const page of [1, 2, 3]) {
      if (enough()) return;
      const list = await getTopAnime(page, signal, 'popular', 24);
      q.top.push(...(await onlyFirsts(accept(list), signal)));
      flush(false);
    }
  })();
  const mine = loadMine(entries, signal)
    .then(async (list) => q.mine.push(...(await onlyFirsts(accept(list), signal))))
    .finally(() => {
      mineReady = true;
      flush(false);
    });
  let acceptedUpTo = 0;
  const curated = (async () => {
    // Three lookups at a time, in order; each one's shows are added as soon as it lands.
    const order = [...PINNED, ...shuffle(CURATED)];
    const batches = Array.from({ length: Math.ceil(order.length / 16) }, (_, i) => order.slice(i * 16, i * 16 + 16));
    const arrived = [];
    let nextBatch = 0;
    await Promise.all(
      Array.from({ length: 3 }, async () => {
        while (nextBatch < batches.length && !enough()) {
          const i = nextBatch++;
          arrived[i] = await lookupTitles(batches[i], cache, signal);
          // keep the batches in order so the pinned shows come first, even if a later batch lands earlier
          while (arrived[acceptedUpTo]) q.curated.push(...accept(arrived[acceptedUpTo++]));
          flush(false);
        }
      }),
    );
  })();
  await Promise.allSettled([tops, mine, curated]);
  if (signal.aborted) return;
  if (pages.length * PAGE_SHOWS + pending() < room) {
    // Not enough hand-picked shows (AniList trouble?): fill with the generic mood lists.
    const runs = await Promise.allSettled(SOURCES.map(([moods, tier, page]) => recommendForMoods(moods, page, signal, tier, 20)));
    runs.filter((r) => r.status === 'fulfilled').forEach((r) => q.curated.push(...accept(r.value)));
  }
  if (!pages.length && !pending()) throw new Error('empty');
  flush(true);
}

// [left %, top %, size px, delay s, color]
const STARS = [[12, 14, 18, 0, '#fff'], [82, 10, 24, 0.7, '#ffd966'], [90, 42, 14, 1.4, '#fff'], [8, 52, 22, 0.3, '#ff9fc2'], [72, 72, 16, 1.1, '#fff'], [26, 80, 20, 1.8, '#ffd966'], [50, 8, 12, 0.9, '#fff'], [94, 84, 18, 0.5, '#b7a2ff']];
const CONFETTI = Array.from({ length: 22 }, (_, i) => [(i * 47) % 100, (i % 7) * 0.22, ['#ff9fc2', '#b7a2ff', '#ffd966', '#fff', '#8fd3f4'][i % 5], i % 3 ? 10 : 16]);

function Wave({ text }) {
  let n = 0;
  return (
    <span aria-label={text}>
      {text.split(' ').map((word, w) => (
        <span className="qz-word" key={w} aria-hidden="true">
          {[...word].map((ch, i) => (
            <span className="qz-ch" key={i} style={{ '--i': n++ }}>
              {ch}
            </span>
          ))}
        </span>
      ))}
    </span>
  );
}

function Intro({ onStart, friend }) {
  const [leaving, setLeaving] = useState(false);
  const go = () => {
    setLeaving(true);
    setTimeout(onStart, 480);
  };
  return (
    <section className={`qz-hero ${leaving ? 'leaving' : ''}`} aria-labelledby="qz-title">
      <div className="qz-deco" aria-hidden="true">
        <span className="qz-cloud a" />
        <span className="qz-cloud b" />
        <span className="qz-cloud c" />
        {STARS.map(([l, t, s, d, c], i) => (
          <span key={i} className="qz-star" style={{ left: `${l}%`, top: `${t}%`, '--s': `${s}px`, '--d': `${d}s`, '--c': c }} />
        ))}
        <Heart className="qz-float h1" size={34} fill="currentColor" />
        <Star className="qz-float h2" size={28} fill="currentColor" />
        <Moon className="qz-float h3" size={36} fill="currentColor" />
        <Cloud className="qz-float h4" size={40} fill="currentColor" />
      </div>
      <p className="qz-eyebrow">a tiny quiz for big feelings</p>
      <h1 id="qz-title" className="qz-title display">
        <Wave text="Discover your" />
        <br />
        <span className="qz-grad"><Wave text="anime mood" /></span>
      </h1>
      {friend && (
        <p className="qz-friend" role="note">
          A friend got <strong>{auraFor(friend[0].id, friend[1]?.id).name}</strong>. Take the quiz to see how well you match.
        </p>
      )}
      <p className="qz-lead">Tap the shows that make your heart go doki-doki, and we'll tell you which little cloud of feelings is secretly you.</p>
      <button type="button" className="qz-go" onClick={go}>
        <Sparkles size={20} aria-hidden="true" /> Begin the quiz
      </button>
      <p className="qz-fine">About a minute. No sign-up. Ends with a card made for your story.</p>
    </section>
  );
}

function Reading({ text = 'Finding your mood' }) {
  return (
    <div className="qz-reading" role="status">
      <div className="qz-orbit" aria-hidden="true">
        <span className="qz-bigcloud" />
        <span className="qz-spark s1" />
        <span className="qz-spark s2" />
        <span className="qz-spark s3" />
      </div>
      <p className="display">{text}<span className="qz-dots" /></p>
    </div>
  );
}

function Result({ picks, pool, outcome, onRetake, friend }) {
  const [img, setImg] = useState('');
  const [note, setNote] = useState('');
  const [waited, setWaited] = useState(false);
  const canvasRef = useRef(null);
  const { top, second, meters } = outcome;
  const aura = auraFor(top, second);
  const cloud = useCloud();
  const { items: watchlist } = useWatchlist();
  const { data: mal } = useMal();
  const signedIn = Boolean(cloud.user);

  useEffect(() => {
    const t = setTimeout(() => setWaited(true), 1900); // a beat of suspense
    return () => clearTimeout(t);
  }, []);

  // Suggestions come from the same hand-picked pool as the quiz (so they are shows people know), minus what you picked,
  // and, when you are signed in, minus everything on your watchlist or already watched on MyAnimeList.
  const suggestions = useMemo(() => {
    const skipIds = new Set(signedIn ? [...Object.keys(watchlist ?? {}), ...seenIds(mal?.entries)] : []);
    const skipKeys = [...picks, ...(signedIn ? Object.values(watchlist ?? {}) : [])].map((p) => seriesKey(p.title));
    const out = [];
    rankByMood(
      pool.filter((a) => !isBlocked(a) && !skipIds.has(String(a.id)) && !isTaken(skipKeys, a)),
      second ? [top, second] : [top],
    ).forEach((a) => !isTaken(out.map((o) => seriesKey(o.title)), a) && out.push(a)); // no two suggestions from one series
    return out.slice(0, 6); // 6 fills two even rows of 3
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pool, picks, top, second, signedIn]);

  useEffect(() => {
    if (!suggestions || !canvasRef.current) return;
    const three = suggestions.slice(0, 8).map((s) => ({ title: s.title, image: s.image }));
    drawCard(canvasRef.current, { top, second, meters, suggestions: three }).then(() => setImg(canvasRef.current.toDataURL('image/png')));
  }, [suggestions, top, second, meters]);

  // Every share link is also a challenge: it carries this result so the friend sees how well they match.
  const shareUrl = `${window.location.origin}${window.location.pathname}#/quiz?with=${encodeResult(meters)}`;
  const match = friend ? matchPct(meters, friend) : null;
  const friendAura = friend ? auraFor(friend[0].id, friend[1]?.id) : null;
  const tweet = `https://twitter.com/intent/tweet?text=${encodeURIComponent(`My anime mood is ${aura.name}. Think you can match it?`)}&url=${encodeURIComponent(shareUrl)}`;

  async function share() {
    const blob = await canvasBlob(canvasRef.current);
    const file = new File([blob], `my-anime-mood-${top}.png`, { type: 'image/png' });
    try {
      if (navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], title: `My anime mood is ${aura.name}`, text: `My anime mood is ${aura.name}. Think you can match it?`, url: shareUrl });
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
    setNote('Saved to your downloads. Add it to your story!');
  }

  const ready = img && waited;
  return (
    <div className="qz-result">
      <canvas ref={canvasRef} hidden />
      {!ready && <Reading />}
      {ready && (
        <div className="qz-layout">
          <div className="qz-confetti" aria-hidden="true">
            {CONFETTI.map(([x, d, c, s], i) => (
              <span key={i} style={{ left: `${x}%`, '--d': `${d}s`, '--c': c, '--s': `${s}px` }} />
            ))}
          </div>
          <div className="qz-title-block">
            <p className="qz-eyebrow">your anime mood is</p>
            <h1 className="qz-aura-name display">{aura.name}</h1>
            <p className="qz-combo">{aura.combo}</p>
          </div>

          <div className="qz-card-block">
          <img className="quiz-card" src={img} alt={`Share card: my anime mood is ${aura.name}`} />
          <div className="qz-actions">
            <button type="button" className="qz-go small" onClick={share}>
              {navigator.canShare ? <Share2 size={18} aria-hidden="true" /> : <Download size={18} aria-hidden="true" />}
              {navigator.canShare ? 'Share or save card' : 'Download card'}
            </button>
            <a className="qz-x" href={tweet} target="_blank" rel="noreferrer">Share on X</a>
            <button type="button" className="qz-again" onClick={onRetake}>
              <RefreshCw size={16} aria-hidden="true" /> Retake
            </button>
          </div>
          <p className="qz-fine" role="status">{note || 'For Instagram: save the card, then add it to your story.'}</p>
          </div>

          <div className="qz-panel">
            {friend && (
              <div className="qz-match" role="group" aria-label="Match with your friend">
                <strong className="display">{match}% match</strong>
                <span>
                  You are {aura.name}. Your friend is {friendAura.name}.
                </span>
                <em>{matchLine(match)}</em>
              </div>
            )}
            <p className="qz-blurb">{aura.blurb}</p>
            <ul className="qz-meters" aria-label="Your mood mix">
              {meters.map((m) => (
                <li key={m.id}>
                  <span>{m.label}</span>
                  <i><b style={{ width: `${m.pct}%`, background: MOOD_BY_ID[m.id].color }} /></i>
                  <em>{m.pct}%</em>
                </li>
              ))}
            </ul>
            <div className="qz-stickers">
              <div><small>anime weather</small>{aura.weather}</div>
              <div><small>comfort snack</small>{aura.snack}</div>
            </div>
            <p className="qz-friend">Best friends with: <strong>{aura.friend}</strong>. Send them the quiz!</p>
          </div>

          <div className="qz-sugg-block">
          <h2 className="display qz-h">Try these next</h2>
          {suggestions.length === 0 && <p className="subtitle">Nothing new to suggest right now, but your card is ready.</p>}
          {suggestions.length > 0 && (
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
          </div>
        </div>
      )}
    </div>
  );
}

export default function Quiz() {
  const [params] = useSearchParams();
  const friend = useMemo(() => decodeResult(params.get('with')), [params]);
  const [stage, setStage] = useState('intro');
  const [pool, setPool] = useState({ status: 'loading', pages: [], extra: [], done: false });
  const [step, setStep] = useState(0);
  const [picked, setPicked] = useState(() => new Set());
  const [outcome, setOutcome] = useState(null);
  const [reload, setReload] = useState(0);
  const { data: mal } = useMal();
  const entries = useRef(mal?.entries); // read once per load, so importing a list mid-quiz doesn't reshuffle the pages

  useEffect(() => {
    const ctl = new AbortController();
    setPool({ status: 'loading', pages: [], extra: [], done: false });
    streamPages(ctl.signal, entries.current, (u) => u.pages.length && setPool({ status: 'ready', ...u })).catch(
      (err) => !ctl.signal.aborted && setPool((p) => (p.status === 'ready' ? p : { status: 'error', pages: [], extra: [], done: true, message: err.message })),
    );
    return () => ctl.abort();
  }, [reload]); // starts on the intro screen, so the shows are ready by the time someone taps Begin

  const all = useMemo(() => pool.pages.flat(), [pool.pages]);
  const everything = useMemo(() => [...all, ...pool.extra], [all, pool.extra]);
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
  const retake = () => {
    setOutcome(null);
    setPicked(new Set());
    setStep(0);
    setStage('intro');
    setReload((n) => n + 1);
  };

  if (stage === 'intro') return <Intro onStart={() => setStage('pick')} friend={friend} />;
  if (outcome) return <Result picks={picks} pool={everything} outcome={outcome} onRetake={retake} friend={friend} />;

  const last = step === pool.pages.length - 1;
  return (
    <section className="qz-pick">
      {pool.status === 'error' && <ErrorBubble message={pool.message} onRetry={() => setReload((n) => n + 1)} />}
      {pool.status === 'loading' && <Reading text="Loading shows" />}
      {pool.status === 'ready' && (
        <>
          <header className="qz-head">
            <ol className="qz-progress" aria-hidden="true">
              {pool.pages.map((_, i) => (
                <li key={i} className={i === step ? 'now' : i < step ? 'done' : ''} />
              ))}
            </ol>
            <p className="quiz-step" role="status">Page {step + 1} of {pool.pages.length}{pool.done ? '' : '+'}</p>
            <h1 className="display qz-prompt">{PROMPTS[Math.min(step, PROMPTS.length - 1)]}</h1>
          </header>
          <ul className="quiz-grid" key={step}>
            {pool.pages[step].map((a, i) => (
              <li key={a.id} style={{ '--i': i }}>
                <button type="button" className={`quiz-tile ${picked.has(a.id) ? 'on' : ''}`} aria-pressed={picked.has(a.id)} onClick={() => toggle(a.id)}>
                  <Cover src={a.image} title={a.title} className="quiz-cover" />
                  <span className="quiz-name">{a.title}</span>
                  <Heart className="quiz-heart" size={16} fill="currentColor" aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
          <div className="quiz-bar">
            <button type="button" className="qz-round" onClick={() => go(step - 1)} disabled={step === 0} aria-label="Previous page">
              <ArrowLeft size={18} aria-hidden="true" />
            </button>
            <span className="qz-count"><Heart size={14} fill="currentColor" aria-hidden="true" /> {picked.size} picked</span>
            {last && !pool.done ? (
              <button type="button" className="qz-go small" disabled>
                Loading more...
              </button>
            ) : last ? (
              <button type="button" className="qz-go small" disabled={picked.size < MIN_PICKS} onClick={() => setOutcome(scorePicks(picks, everything))}>
                {picked.size < MIN_PICKS ? `Pick ${MIN_PICKS - picked.size} more` : <><Sparkles size={16} aria-hidden="true" /> Reveal my mood</>}
              </button>
            ) : (
              <button type="button" className="qz-go small" onClick={() => go(step + 1)}>
                Next <ArrowRight size={16} aria-hidden="true" />
              </button>
            )}
          </div>
        </>
      )}
    </section>
  );
}
