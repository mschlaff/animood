import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { CalendarPlus, Check, RefreshCw, Sparkles } from 'lucide-react';
import { rankByMood, MOOD_BY_ID, matchMoodsFromText } from '../lib/moods.js';
import { TIERS, getRelationsForMalIds, getTopAnime, recommendForMoods } from '../lib/api.js';
import { firstEntries, firstOfFranchise } from '../lib/quiz.js';
import { useFeedback, useMal, useMoodLog, useProfile, useWatchlist } from '../lib/storage.js';
import { GENRES, applyGenres } from '../lib/genres.js';
import { surveySeeds } from '../lib/survey.js';
import { seedsAsFeedback, seenIds } from '../lib/mal.js';
import { Link, useSearchParams } from 'react-router-dom';
import { blockedSeries, isRejected, isTuned, personalize, ratingCount, tasteSummary } from '../lib/taste.js';
import {
  AnimeCard,
  CloudBubble,
  CloudInput,
  ErrorBubble,
  GenreChips,
  MoodChips,
  SkeletonCards,
  TierToggle,
  UserBubble,
  Mascot,
} from '../components/ui.jsx';

const MAX_PAGE = 3;
const MAX_ROUNDS = 5; // how many further lists to read when too few shows survive the filters
const PAGE_SIZE = 12;
const HIDE_POOL = 36; // bigger pool when hiding seen shows, so there is still a full page after filtering
const TUNED_POOL = 24; // once tuned, fetch extra candidates so re-ranking has room to work
const TIER_KEY = 'animood:tier';
// Each time the site is opened the lists start a few pages in, so the front page isn't the same top 12 every visit.
// Automated browsers (tests) get a fixed order so results are repeatable; sessionStorage 'animood:random' = '1' turns it back on.
const RANDOM = !navigator.webdriver || sessionStorage.getItem('animood:random') === '1';
const SHIFT = RANDOM ? Math.floor(Math.random() * 6) : 0;
const shuffled = (list) => (!RANDOM ? list : list.map((a) => [Math.random(), a]).sort((x, y) => x[0] - y[0]).map(([, a]) => a));

function savedTier() {
  try {
    const t = localStorage.getItem(TIER_KEY);
    return TIERS.some((x) => x.id === t) ? t : 'popular';
  } catch {
    return 'popular';
  }
}

// The mood lives in the URL (?mood=cozy, ?feel=your+words, ?browse=1), so Back goes from the picks to the plain check-in screen.
// The rest of what you were looking at (page, genre, the exact list, how far down you were) is kept here, for coming back from a show.
const VIEW_KEY = 'animood:home-view';
const viewCache = new Map();
function savedView() {
  try {
    return JSON.parse(sessionStorage.getItem(VIEW_KEY) ?? '{}') ?? {};
  } catch {
    return {};
  }
}

// Only first seasons and first movies: one entry per series by title, then drop anything the data says has a prequel.
async function firstOnly(items, signal) {
  const list = firstEntries(items, { keepBlocked: true });
  try {
    return firstOfFranchise(list, await getRelationsForMalIds(list.map((a) => a.id), signal));
  } catch {
    return list; // relations are a bonus: if they can't be loaded the title check still ran
  }
}

export default function Home() {
  const [params, setParams] = useSearchParams();
  const chipMood = MOOD_BY_ID[params.get('mood')] ? params.get('mood') : null; // a mood id picked from the chips
  const typed = chipMood ? null : (params.get('feel') ?? '').trim().slice(0, 120) || null; // submitted free text
  const open = Boolean(chipMood || typed || params.has('browse')); // false: just the check-in, no picks yet
  const viewId = params.toString();
  const [initial] = useState(() => {
    const view = savedView();
    return view.id === viewId ? view : {};
  });
  const [draft, setDraft] = useState('');
  const [page, setPage] = useState(initial.page ?? 1);
  const [genre, setGenre] = useState(initial.genre ?? null); // show only this genre
  const { profile, update: updateProfile } = useProfile();
  const avoid = useMemo(() => profile.avoidGenres ?? [], [profile.avoidGenres]);
  const [showAvoid, setShowAvoid] = useState(false);
  const [reload, setReload] = useState(0);
  const [saved, setSaved] = useState(false);
  const [result, setResult] = useState({ status: 'loading', items: [] });
  const [tier, setTier] = useState(savedTier);

  const { items: watchlist } = useWatchlist();
  const { add: addToLog } = useMoodLog();
  const { items: feedback, rate, reset } = useFeedback();
  const { data: mal } = useMal();
  const [lastHidden, setLastHidden] = useState(null);
  const [confirmReset, setConfirmReset] = useState(false);

  // Rankings use the ratings you had when the list loaded, so cards don't shuffle under your finger.
  const feedbackRef = useRef(feedback);
  feedbackRef.current = feedback;

  // Your MyAnimeList scores count as ratings for taste; your own taps win over them.
  const malSeeds = useMemo(() => seedsAsFeedback(mal?.seeds), [mal]);
  const surveySeedsMemo = useMemo(() => surveySeeds(profile.taste), [profile.taste]);
  const taught = useMemo(() => ({ ...malSeeds, ...surveySeedsMemo, ...feedback }), [malSeeds, surveySeedsMemo, feedback]);
  const taughtRef = useRef(taught);
  taughtRef.current = taught;

  // Shows you've seen: on your MAL list, or marked watching / completed here.
  const hideSeen = Boolean(mal) && mal.hideSeen !== false;
  const seenSet = useMemo(() => {
    const set = hideSeen ? seenIds(mal.entries) : new Set();
    Object.values(watchlist).forEach((w) => {
      if (w.status === 'completed' || w.status === 'watching') set.add(String(w.id));
    });
    return set;
  }, [hideSeen, mal, watchlist]);
  const seenRef = useRef(seenSet);
  seenRef.current = seenSet;
  const filtering = hideSeen;

  // Which moods drive the recommendations right now?
  const moodIds = useMemo(() => {
    if (chipMood) return [chipMood];
    if (typed) return matchMoodsFromText(typed).slice(0, 2).map((m) => m.id);
    return [];
  }, [chipMood, typed]);

  const selectionKey = moodIds.join(',');
  const typedUnreadable = Boolean(typed) && !chipMood && moodIds.length === 0;
  const hasSelection = Boolean(chipMood || typed);

  const avoidKey = avoid.join(',');
  function rememberView(scroll) {
    try {
      sessionStorage.setItem(VIEW_KEY, JSON.stringify({ id: viewId, page, genre, scroll }));
    } catch {
      /* ignore */
    }
  }
  useEffect(() => {
    rememberView(0);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [viewId, page, genre]);

  // The check-in floats from the middle of the screen up to its place above the picks.
  const chatRef = useRef(null);
  const floatFrom = useRef(null);
  useLayoutEffect(() => {
    const from = floatFrom.current;
    floatFrom.current = null;
    if (!open || !from || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    window.scrollTo(0, 0);
    const to = chatRef.current.getBoundingClientRect();
    chatRef.current.animate([{ transform: `translate(${from.left - to.left}px, ${from.top - to.top}px)` }, { transform: 'none' }], {
      duration: 650,
      easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
    });
  }, [open]);

  function show(next) {
    if (!open) floatFrom.current = chatRef.current.getBoundingClientRect();
    setParams(next, { replace: open }); // the first pick adds a Back step, changing your mind doesn't
    setPage(1);
    setSaved(false);
  }

  const restoreScroll = useRef(initial.scroll ?? 0);
  useEffect(() => {
    if (result.status === 'done' && restoreScroll.current) {
      const y = restoreScroll.current;
      restoreScroll.current = 0;
      requestAnimationFrame(() => window.scrollTo(0, y));
    }
  }, [result.status]);

  useEffect(() => {
    if (!open) return undefined;
    const controller = new AbortController();
    const cacheKey = [selectionKey, page, tier, genre, avoidKey, filtering, mal?.importedAt, reload].join('|');
    const cached = viewCache.get(cacheKey);
    if (cached) {
      setResult(cached);
      return undefined;
    }
    setResult({ status: 'loading', items: [] });
    setLastHidden(null);
    (async () => {
      try {
        const known = taughtRef.current;
        const ids = selectionKey ? selectionKey.split(',') : [];
        const size = filtering ? HIDE_POOL : isTuned(known) || ids.length ? TUNED_POOL : PAGE_SIZE;
        // A genre is matched on the shows we get back, so look through a few pages' worth to have enough of it.
        const wide = genre ? 3 : 1;
        const fetchPages = (from) =>
          Promise.all(
            Array.from({ length: wide }, (_, i) => from + i).map((p) =>
              ids.length ? recommendForMoods(ids, p, controller.signal, tier, size).catch(() => []) : getTopAnime(p, controller.signal, tier, size).catch(() => []),
            ),
          ).then((b) => b.flat());
        // First seasons only, hidden genres and seen shows all thin a page out, so keep reading further lists until a page is full.
        const have = new Set();
        let pool = [];
        let unseenCount = 0;
        for (let round = 0; round < MAX_ROUNDS && unseenCount < PAGE_SIZE; round++) {
          const from = (page - 1) * wide + 1 + round * MAX_PAGE * wide;
          let got = await fetchPages(from + SHIFT);
          if (!got.length && SHIFT) got = await fetchPages(from); // nothing that far in (a narrow mood or tier): use the start of the list
          if (!got.length) {
            if (round === 0) await (ids.length ? recommendForMoods(ids, page, controller.signal, tier, size) : getTopAnime(page, controller.signal, tier, size)); // all failed: surface the error
            break;
          }
          const newOnes = got.filter((a) => !have.has(a.id) && have.add(a.id));
          if (!newOnes.length) break; // the source is repeating itself
          const fresh = await firstOnly(newOnes, controller.signal);
          pool = firstEntries([...pool, ...shuffled(fresh)], { keepBlocked: true });
          const kept = applyGenres(pool, genre, avoid);
          unseenCount = filtering ? kept.filter((a) => !seenRef.current.has(String(a.id))).length : kept.length;
        }
        const raw = applyGenres(pool, genre, avoid);
        const unseen = filtering ? raw.filter((a) => !seenRef.current.has(String(a.id))) : raw;
        const hidden = raw.length - unseen.length;
        const items = personalize(rankByMood(unseen, ids), known, ids, PAGE_SIZE);
        if (!controller.signal.aborted) {
          const done = { status: 'done', items, hidden };
          viewCache.set(cacheKey, done);
          setResult(done);
        }
      } catch (err) {
        if (err.name === 'AbortError' || controller.signal.aborted) return;
        setResult({ status: 'error', items: [], message: err.message });
      }
    })();
    return () => controller.abort();
  }, [open, selectionKey, page, reload, tier, filtering, mal?.importedAt, genre, avoidKey]);

  function pickChip(mood) {
    show({ mood: mood.id });
  }

  function submitDraft() {
    const text = draft.trim();
    if (!text) return;
    show({ feel: text });
    setDraft('');
  }

  function rateAnime(anime, v) {
    rate(anime, v, moodIds[0] ?? null);
    if (v === -1) setLastHidden(anime);
  }

  function undoHide() {
    if (lastHidden) rate(lastHidden, -1, null); // same rating again removes it
    setLastHidden(null);
  }

  function resetTaste() {
    if (!confirmReset) {
      setConfirmReset(true);
      return;
    }
    reset();
    setConfirmReset(false);
    setLastHidden(null);
  }

  function pickTier(id) {
    setTier(id);
    setPage(1);
    try {
      localStorage.setItem(TIER_KEY, id);
    } catch {
      /* ignore */
    }
  }

  function pickGenre(g) {
    setGenre((cur) => (cur === g ? null : g));
    setPage(1);
  }

  function toggleAvoid(g) {
    updateProfile({ avoidGenres: avoid.includes(g) ? avoid.filter((x) => x !== g) : [...avoid, g] });
    if (genre === g) setGenre(null);
    setPage(1);
  }

  function shuffle() {
    setPage((p) => (p >= MAX_PAGE ? 1 : p + 1));
  }

  function saveMood() {
    const label = chipMood ? MOOD_BY_ID[chipMood].label : typed;
    addToLog({ mood: chipMood ?? typed, note: chipMood ? '' : `"${label}"` });
    setSaved(true);
  }

  // A "Not for me" tap hides the card right away; ranking changes wait for the next load.
  const blocked = blockedSeries(feedback);
  const shown = result.items.filter((a) => !isRejected(a, feedback, blocked));
  const count = ratingCount(feedback);
  const malCount = mal?.seeds?.length ?? 0;
  const surveyCount = Object.keys(surveySeedsMemo).length;
  const tuned = isTuned(taught);
  const taste = tasteSummary(taught, moodIds);

  const userText = chipMood ? `feeling ${MOOD_BY_ID[chipMood].label.toLowerCase()}` : typed;
  const tierWord = { popular: 'picks', gem: 'hidden gems', niche: 'niche finds' }[tier];
  const sectionTitle = chipMood
    ? `${MOOD_BY_ID[chipMood].label} ${tierWord}`
    : moodIds.length
      ? `${moodIds.map((id) => MOOD_BY_ID[id].label).join(' + ')} ${tierWord}`
      : tier === 'popular'
        ? "Today's picks"
        : `Today's ${tierWord}`;

  return (
    <div className={`home ${open ? '' : 'is-landing'}`}>
      <Mascot className="mascot-home" />
      <section className="chat" aria-label="Mood check-in" ref={chatRef}>
        <CloudBubble>How's your heart {!open && <br />}feeling today?</CloudBubble>
        <MoodChips selected={chipMood ?? moodIds} onSelect={pickChip} />
        <CloudInput value={draft} onChange={setDraft} onSubmit={submitDraft} placeholder="or describe how you feel..." />
        {!open && (
          <button type="button" className="btn btn-ghost btn-xs just-browse" onClick={() => show({ browse: '1' })}>
            Not sure? Just show me something
          </button>
        )}

        {hasSelection && <UserBubble>{userText}</UserBubble>}
        {hasSelection && (
          <CloudBubble>
            {typedUnreadable
              ? "I couldn't quite read a mood in that — tap one of the moods above, or try words like “tired”, “restless” or “wistful”. Here are some well-loved picks meanwhile."
              : "Here's what matches that feeling"}
            {typedUnreadable && (
              <>
                {' '}
                <Link to={`/search?q=${encodeURIComponent(typed)}`}>Looking for a show called “{typed}”?</Link>
              </>
            )}
          </CloudBubble>
        )}
      </section>

      {open && !profile.taste && !profile.tasteSkipped && (
        <section className="taste-invite" aria-label="Taste survey">
          <div>
            <h2 className="display taste-title">Make your picks yours</h2>
            <p className="meta">A 30-second survey: pick the moods and genres you love, and the ones you can't stand.</p>
          </div>
          <div className="row">
            <Link to="/taste" className="btn btn-primary btn-xs">Take the survey</Link>
            <button type="button" className="btn btn-ghost btn-xs" onClick={() => updateProfile({ tasteSkipped: true })}>Not now</button>
          </div>
        </section>
      )}

      {open && (
      <section aria-live="polite">
        <div className="section-bar">
          <h2 className="display section-title">{sectionTitle}</h2>
          <div className="section-actions">
            {hasSelection && !typedUnreadable && (
              <button type="button" className="btn btn-soft" onClick={saveMood} disabled={saved}>
                {saved ? <Check size={15} /> : <CalendarPlus size={15} />}
                {saved ? 'Saved to timeline' : 'Save to timeline'}
              </button>
            )}
            <button type="button" className="btn btn-soft" onClick={shuffle} disabled={result.status === 'loading'} aria-label="Show different ones"> 
              <RefreshCw size={15} /> <span className="btn-label">Show different ones</span>
            </button>
          </div>
        </div>

        <TierToggle tiers={TIERS} value={tier} onChange={pickTier} disabled={result.status === 'loading'} />

        <div className="genre-filter">
          <GenreChips genres={GENRES} selected={genre ? [genre] : []} onToggle={pickGenre} label="Filter by genre" />
          <button type="button" className="btn btn-ghost btn-xs" aria-expanded={showAvoid} onClick={() => setShowAvoid((v) => !v)}>
            {avoid.length ? `Never show: ${avoid.length}` : 'Never show…'}
          </button>
          {showAvoid && (
            <div className="avoid-panel">
              <p className="meta">Tap the genres you never want to see. Saved to your profile, where you can reset it.</p>
              <GenreChips genres={GENRES} selected={avoid} onToggle={toggleAvoid} label="Genres to never show" />
            </div>
          )}
        </div>

        <div className="taste-row">
          {count === 0 && malCount === 0 && surveyCount === 0 && (
            <span className="meta">
              Tap “Fits me” or “Not for me” to teach animood your taste.{' '}
              {!mal && <Link to="/profile">Connect MyAnimeList</Link>}
            </span>
          )}
          {(count > 0 || malCount > 0 || surveyCount > 0) && (
            <>
              <span className="tag tag-taste" title={taste.likes.length ? `You lean toward: ${taste.likes.join(', ')}` : undefined}>
                <Sparkles size={13} aria-hidden="true" />
                {tuned ? 'Tuned to you' : 'Learning your taste'} · {count} rating{count === 1 ? '' : 's'}{malCount > 0 ? ` + ${malCount} from MyAnimeList` : ''}{surveyCount > 0 ? ' + your taste survey' : ''}
              </span>
              {tuned && taste.likes.length > 0 && <span className="meta">Leaning toward {taste.likes.join(', ')}</span>}
              {!tuned && <span className="meta">Rate one more to start tuning picks</span>}
              {count > 0 && (
              <button type="button" className="btn btn-ghost btn-xs" onClick={resetTaste} onBlur={() => setConfirmReset(false)}>
                {confirmReset ? 'Tap again to reset' : 'Reset taste'}
              </button>
              )}
            </>
          )}
        </div>

        {filtering && result.status === 'done' && result.hidden > 0 && (
          <p className="meta seen-note" role="status">
            Hid {result.hidden} show{result.hidden === 1 ? '' : 's'} you've already seen. <Link to="/profile">Manage</Link>
          </p>
        )}

        {lastHidden && (
          <p className="undo-note" role="status">
            <span>Hidden “{lastHidden.title}” and any other seasons or movies of that series. You'll see fewer like it.</span>
            <button type="button" className="btn btn-soft btn-xs" onClick={undoHide}>
              Undo
            </button>
          </p>
        )}

        {result.status === 'loading' && <SkeletonCards />}
        {result.status === 'error' && <ErrorBubble message={result.message} onRetry={() => setReload((n) => n + 1)} />}
        {result.status === 'done' && shown.length === 0 && (
          <div className="state">
            <CloudBubble>Nothing matched that one yet. Try another discovery setting, “Show different ones”, or another mood.</CloudBubble>
          </div>
        )}
        {result.status === 'done' && shown.length > 0 && (
          <div className="grid" onClickCapture={() => rememberView(window.scrollY)}>
            {shown.map((anime) => (
              <AnimeCard
                key={anime.id}
                anime={anime}
                inWatchlist={Boolean(watchlist[anime.id])}
                rating={feedback[anime.id]?.v}
                onRate={rateAnime}
              />
            ))}
          </div>
        )}
      </section>
      )}
    </div>
  );
}
