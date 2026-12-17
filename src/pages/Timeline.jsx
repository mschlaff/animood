import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Trash2 } from 'lucide-react';
import { MOODS, moodColor, moodLabel } from '../lib/moods.js';
import { useFeedback, useMoodLog } from '../lib/storage.js';
import Insights from '../components/Insights.jsx';
import { Mascot, MoodChips, PageHeader } from '../components/ui.jsx';

const dayKey = (d) => {
  const date = new Date(d);
  return `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;
};

function lastSevenDays() {
  const days = [];
  for (let i = 6; i >= 0; i -= 1) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    days.push(d);
  }
  return days;
}

export default function Timeline() {
  const { entries, add, remove } = useMoodLog();
  const { items: feedback } = useFeedback();
  const [mood, setMood] = useState(null);
  const [note, setNote] = useState('');

  const loggedDays = useMemo(() => new Set(entries.map((e) => dayKey(e.at))), [entries]);
  const week = useMemo(lastSevenDays, []);

  function checkIn() {
    if (!mood) return;
    add({ mood, note: note.trim() });
    setMood(null);
    setNote('');
  }

  return (
    <div>
      <PageHeader title="Mood Timeline" subtitle="your feelings over time" />

      <section className="week" aria-label="This week">
        {week.map((d) => {
          const filled = loggedDays.has(dayKey(d));
          return (
            <div className="week-day" key={d.toISOString()}>
              <div className={`week-dot ${filled ? 'filled' : ''}`} title={filled ? 'Logged' : 'No entry'} />
              <span className="meta">{d.toLocaleDateString(undefined, { weekday: 'narrow' })}</span>
            </div>
          );
        })}
      </section>

      <Insights log={entries} feedback={feedback} />

      <section className="card log-panel" aria-label="Check in">
        <h2 className="display section-title">How are you feeling right now?</h2>
        <MoodChips selected={mood} onSelect={(m) => setMood(m.id)} moods={MOODS} />
        <label className="sr-only" htmlFor="checkin-note">
          Note
        </label>
        <textarea
          id="checkin-note"
          rows={2}
          maxLength={300}
          placeholder="Anything you want to remember about today? (optional)"
          value={note}
          onChange={(e) => setNote(e.target.value)}
        />
        <div className="row">
          <button type="button" className="btn btn-primary" onClick={checkIn} disabled={!mood}>
            Add to timeline
          </button>
        </div>
      </section>

      {entries.length === 0 ? (
        <div className="state">
          <Mascot className="mascot-state" />
          <div className="cloud">Your timeline is empty. Check in above, or log a feeling from any anime's page.</div>
        </div>
      ) : (
        <ol className="timeline">
          {entries.map((entry) => {
            const when = new Date(entry.at);
            return (
              <li className="tl-item" key={entry.id}>
                <span className="tl-dot" style={{ background: moodColor(entry.mood) }} aria-hidden="true" />
                <div className="tl-top">
                  <div>
                    <p className="meta">
                      {when.toLocaleDateString(undefined, { month: 'short', day: 'numeric' })} ·{' '}
                      {when.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}
                    </p>
                    <p className="display tl-mood">{moodLabel(entry.mood)}</p>
                  </div>
                  <button type="button" className="icon-btn" onClick={() => remove(entry.id)} aria-label="Delete entry">
                    <Trash2 size={15} />
                  </button>
                </div>
                {entry.animeTitle && (
                  <p className="tl-watched">
                    Watched <Link to={`/anime/${entry.animeId}`}>{entry.animeTitle}</Link>
                  </p>
                )}
                {entry.note && <p className="tl-note">{entry.note}</p>}
              </li>
            );
          })}
        </ol>
      )}
    </div>
  );
}
