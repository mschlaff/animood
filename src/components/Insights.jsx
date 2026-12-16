import { Flame } from 'lucide-react';
import { MOOD_BY_ID, moodColor } from '../lib/moods.js';
import { likesByMood, moodCounts, streak, weekRecap } from '../lib/insights.js';

const label = (id) => MOOD_BY_ID[id].label;

function recapLine(name, w) {
  if (!w.entries) return `${name}: no check-ins.`;
  const top = w.top ? `, mostly ${label(w.top.id)}` : '';
  return `${name}: ${w.entries} check-in${w.entries === 1 ? '' : 's'} on ${w.days} day${w.days === 1 ? '' : 's'}${top}.`;
}

/** Mood recap, 30-day mood mix, and which genres you like under each mood. */
export default function Insights({ log, feedback }) {
  if (!log.length) return null;
  const { thisWeek, lastWeek } = weekRecap(log);
  const mix = moodCounts(log, 30);
  const max = mix[0]?.count ?? 1;
  const run = streak(log);
  const likes = likesByMood(feedback);

  return (
    <section className="card insights" aria-label="Mood insights">
      <div className="insights-head">
        <h2 className="display section-title">Your mood insights</h2>
        {run >= 2 && (
          <span className="tag tag-streak">
            <Flame size={13} aria-hidden="true" /> {run}-day streak
          </span>
        )}
      </div>

      <div>
        <p className="insight-line">{recapLine('This week', thisWeek)}</p>
        <p className="meta">{recapLine('Last week', lastWeek)}</p>
      </div>

      {mix.length > 0 && (
        <div>
          <h3 className="insight-sub">Last 30 days</h3>
          <ul className="mood-bars">
            {mix.map(({ id, count }) => (
              <li key={id}>
                <span className="bar-label">{label(id)}</span>
                <span className="bar-track" aria-hidden="true">
                  <span className="bar-fill" style={{ width: `${Math.max(8, (count / max) * 100)}%`, background: moodColor(id) }} />
                </span>
                <span className="bar-count">{count}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {likes.length > 0 ? (
        <div>
          <h3 className="insight-sub">What fits you</h3>
          <ul className="likes-by-mood">
            {likes.map((l) => (
              <li key={l.id}>
                When you feel <strong>{label(l.id)}</strong> you like {l.genres.join(', ')}.
              </li>
            ))}
          </ul>
        </div>
      ) : (
        <p className="meta">Tap “Fits me” on picks while a mood is selected, and animood will learn what fits each feeling.</p>
      )}
    </section>
  );
}
