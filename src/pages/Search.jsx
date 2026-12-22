import { useEffect, useRef, useState } from 'react';
import { useNavigationType, useSearchParams } from 'react-router-dom';
import { Search as SearchIcon, X } from 'lucide-react';
import { SEARCH_SIZE, searchAnime } from '../lib/api.js';
import { useWatchlist } from '../lib/storage.js';
import { AnimeCard, CloudBubble, ErrorBubble, PageHeader, SkeletonCards } from '../components/ui.jsx';

let leftAt = null; // { q, y }: where you were when you opened a result, so Back returns there

/**
 * Look a show up by name. Every season, movie and special is listed, and hidden genres are not applied: you asked for it by name.
 * The query and how many pages are open live in the URL, so Back, refresh and shared links all work.
 */
export default function Search() {
  const [params, setParams] = useSearchParams();
  const q = params.get('q') ?? '';
  const pages = Math.min(20, Math.max(1, Number.parseInt(params.get('pages'), 10) || 1));
  const [text, setText] = useState(q);
  const [reload, setReload] = useState(0);
  const [result, setResult] = useState({ q: '', status: 'idle', items: [], more: false });
  const { items: watchlist } = useWatchlist();
  const pushed = useRef(q);
  const returning = useNavigationType() === 'POP';
  const restoreTo = useRef(returning && leftAt?.q === q ? leftAt.y : 0);

  function go(next) {
    const value = next.trim();
    if (value === q) return;
    pushed.current = value;
    setParams(value ? { q: value } : {}, { replace: true });
  }

  // Search as you type, once you pause.
  useEffect(() => {
    const t = setTimeout(() => go(text), 450);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text]);

  // The URL changed from outside the box (a link, Back): show that query instead.
  useEffect(() => {
    if (pushed.current !== q) {
      pushed.current = q;
      setText(q);
    }
  }, [q]);

  useEffect(() => {
    if (!q) {
      setResult({ q, status: 'idle', items: [], more: false });
      return undefined;
    }
    const controller = new AbortController();
    setResult((r) => (r.q === q ? { ...r, status: 'loading' } : { q, status: 'loading', items: [], more: false }));
    Promise.all(Array.from({ length: pages }, (_, i) => searchAnime(q, i + 1, controller.signal)))
      .then((lists) => {
        if (controller.signal.aborted) return;
        const seen = new Set();
        const items = lists.flat().filter((a) => !seen.has(a.id) && seen.add(a.id));
        setResult({ q, status: 'done', items, more: lists.at(-1).length >= SEARCH_SIZE && pages < 20 });
      })
      .catch((err) => {
        if (err.name === 'AbortError' || controller.signal.aborted) return;
        setResult((r) => ({ ...r, status: 'error', message: err.message }));
      });
    return () => controller.abort();
  }, [q, pages, reload]);

  useEffect(() => {
    if (result.status !== 'done' || !restoreTo.current) return;
    window.scrollTo(0, restoreTo.current);
    restoreTo.current = 0;
  }, [result.status]);

  const { status, items } = result;
  return (
    <div>
      <PageHeader title="Search" subtitle="find a show by its name" />

      <form
        className="cloud cloud-input search-box"
        role="search"
        onSubmit={(e) => {
          e.preventDefault();
          go(text);
        }}
      >
        <SearchIcon size={18} aria-hidden="true" />
        <input
          type="text"
          enterKeyHint="search"
          aria-label="Anime title"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="English or Japanese title..."
          maxLength={100}
          autoComplete="off"
          autoFocus={!q}
        />
        {text && (
          <button type="button" className="icon-btn" onClick={() => setText('')} aria-label="Clear search">
            <X size={16} />
          </button>
        )}
      </form>

      <p className="sr-only" role="status">
        {status === 'done' ? `${items.length} results for ${q}` : ''}
      </p>

      {status === 'loading' && items.length === 0 && <SkeletonCards />}
      {status === 'done' && items.length === 0 && (
        <div className="state">
          <CloudBubble>No shows called “{q}”. Check the spelling, or try its Japanese or English title.</CloudBubble>
        </div>
      )}
      {items.length > 0 && (
        <div className="grid" onClickCapture={() => (leftAt = { q, y: window.scrollY })}>
          {items.map((a) => (
            <AnimeCard key={a.id} anime={a} inWatchlist={Boolean(watchlist[a.id])} />
          ))}
        </div>
      )}
      {status === 'error' && <ErrorBubble message={result.message} onRetry={() => setReload((n) => n + 1)} />}
      {items.length > 0 && status !== 'error' && (result.more || status === 'loading') && (
        <div className="search-more">
          <button type="button" className="btn btn-soft" disabled={status === 'loading'} onClick={() => setParams({ q, pages: String(pages + 1) }, { replace: true })}>
            {status === 'loading' ? 'Loading more...' : 'Show more results'}
          </button>
        </div>
      )}
    </div>
  );
}
