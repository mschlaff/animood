import { useEffect, useMemo, useState } from 'react';
import { CalendarPlus, Check, RefreshCw } from 'lucide-react';
import { MOOD_BY_ID, matchMoodsFromText } from '../lib/moods.js';
import { TIERS, getTopAnime, recommendForMoods } from '../lib/api.js';
import { useMoodLog, useWatchlist } from '../lib/storage.js';
import {
  AnimeCard,
  CloudBubble,
  CloudInput,
  ErrorBubble,
  MoodChips,
  SkeletonCards,
  TierToggle,
  UserBubble,
} from '../components/ui.jsx';

const MAX_PAGE = 3;
const TIER_KEY = 'animood:tier';

function savedTier() {
  try {
    const t = localStorage.getItem(TIER_KEY);
    return TIERS.some((x) => x.id === t) ? t : 'popular';
  } catch {
    return 'popular';
  }
}

export default function Home() {
  const [chipMood, setChipMood] = useState(null); // a mood id picked from the chips
  const [typed, setTyped] = useState(null); // submitted free text
  const [draft, setDraft] = useState('');
  const [page, setPage] = useState(1);
  const [reload, setReload] = useState(0);
  const [saved, setSaved] = useState(false);
  const [result, setResult] = useState({ status: 'loading', items: [] });
  const [tier, setTier] = useState(savedTier);

  const { items: watchlist } = useWatchlist();
  const { add: addToLog } = useMoodLog();

  // Which moods drive the recommendations right now?
  const moodIds = useMemo(() => {
    if (chipMood) return [chipMood];
    if (typed) return matchMoodsFromText(typed).slice(0, 2).map((m) => m.id);
    return [];
  }, [chipMood, typed]);

  const selectionKey = moodIds.join(',');
  const typedUnreadable = Boolean(typed) && !chipMood && moodIds.length === 0;
  const hasSelection = Boolean(chipMood || typed);

  useEffect(() => {
    const controller = new AbortController();
    setResult({ status: 'loading', items: [] });
    (async () => {
      try {
        const items = selectionKey
          ? await recommendForMoods(selectionKey.split(','), page, controller.signal, tier)
          : await getTopAnime(page, controller.signal, tier);
        if (!controller.signal.aborted) setResult({ status: 'done', items });
      } catch (err) {
        if (err.name === 'AbortError' || controller.signal.aborted) return;
        setResult({ status: 'error', items: [], message: err.message });
      }
    })();
    return () => controller.abort();
  }, [selectionKey, page, reload, tier]);

  function pickChip(mood) {
    setChipMood(mood.id);
    setTyped(null);
    setPage(1);
    setSaved(false);
  }

  function submitDraft() {
    const text = draft.trim();
    if (!text) return;
    setTyped(text);
    setChipMood(null);
    setDraft('');
    setPage(1);
    setSaved(false);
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

  function shuffle() {
    setPage((p) => (p >= MAX_PAGE ? 1 : p + 1));
  }

  function saveMood() {
    const label = chipMood ? MOOD_BY_ID[chipMood].label : typed;
    addToLog({ mood: chipMood ?? typed, note: chipMood ? '' : `"${label}"` });
    setSaved(true);
  }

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
    <div className="home">
      <section className="chat" aria-label="Mood check-in">
        <CloudBubble>How's your heart feeling today?</CloudBubble>
        <MoodChips selected={chipMood ?? moodIds} onSelect={pickChip} />
        <CloudInput value={draft} onChange={setDraft} onSubmit={submitDraft} placeholder="or describe how you feel..." />

        {hasSelection && <UserBubble>{userText}</UserBubble>}
        {hasSelection && (
          <CloudBubble>
            {typedUnreadable
              ? "I couldn't quite read a mood in that — tap one of the moods above, or try words like “tired”, “restless” or “wistful”. Here are some well-loved picks meanwhile."
              : "Here's what matches that feeling"}
          </CloudBubble>
        )}
      </section>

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
            <button type="button" className="btn btn-soft" onClick={shuffle} disabled={result.status === 'loading'}>
              <RefreshCw size={15} /> Show different ones
            </button>
          </div>
        </div>

        <TierToggle tiers={TIERS} value={tier} onChange={pickTier} disabled={result.status === 'loading'} />

        {result.status === 'loading' && <SkeletonCards />}
        {result.status === 'error' && <ErrorBubble message={result.message} onRetry={() => setReload((n) => n + 1)} />}
        {result.status === 'done' && result.items.length === 0 && (
          <div className="state">
            <CloudBubble>Nothing matched that one yet. Try another discovery setting, “Show different ones”, or another mood.</CloudBubble>
          </div>
        )}
        {result.status === 'done' && result.items.length > 0 && (
          <div className="grid">
            {result.items.map((anime) => (
              <AnimeCard key={anime.id} anime={anime} inWatchlist={Boolean(watchlist[anime.id])} />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
