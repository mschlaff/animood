import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { MOODS } from '../lib/moods.js';
import { GENRES } from '../lib/genres.js';
import { useProfile } from '../lib/storage.js';
import { GenreChips, MoodChips, PageHeader } from '../components/ui.jsx';

const toggle = (list, x) => (list.includes(x) ? list.filter((y) => y !== x) : [...list, x]);

/** Pick what you love and what you can't stand. Saved in the profile, so it follows your account. */
export default function Taste() {
  const { profile, update } = useProfile();
  const nav = useNavigate();
  const [moods, setMoods] = useState(profile.taste?.moods ?? []);
  const [likes, setLikes] = useState(profile.taste?.likes ?? []);
  const [dislikes, setDislikes] = useState(profile.avoidGenres ?? []);

  // A genre can't be both loved and hated: the last tap wins.
  const like = (g) => {
    setLikes((l) => toggle(l, g));
    setDislikes((d) => d.filter((x) => x !== g));
  };
  const dislike = (g) => {
    setDislikes((d) => toggle(d, g));
    setLikes((l) => l.filter((x) => x !== g));
  };

  function save() {
    update({ taste: { moods, likes }, avoidGenres: dislikes, tasteSkipped: false });
    nav('/?browse=1'); // straight to picks that use it
  }

  return (
    <div className="taste-page">
      <PageHeader title="Your taste" subtitle="Tell animood what you love and what you can't stand, and your picks will lean your way. Change it any time." />

      <section className="card profile-section">
        <h2 className="display section-title">Moods you love</h2>
        <MoodChips selected={moods} onSelect={(m) => setMoods((l) => toggle(l, m.id))} moods={MOODS} />
      </section>

      <section className="card profile-section">
        <h2 className="display section-title">Genres you love</h2>
        <GenreChips genres={GENRES} selected={likes} onToggle={like} label="Genres you love" />
      </section>

      <section className="card profile-section">
        <h2 className="display section-title">Genres you can't stand</h2>
        <p className="meta">These are hidden from your picks completely.</p>
        <GenreChips genres={GENRES} selected={dislikes} onToggle={dislike} label="Genres you can't stand" />
      </section>

      <div className="row taste-actions">
        <button type="button" className="btn btn-primary" onClick={save}>
          Save my taste
        </button>
        <button type="button" className="btn btn-ghost" onClick={() => nav(-1)}>
          Cancel
        </button>
      </div>
    </div>
  );
}
