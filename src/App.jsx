import { useEffect } from 'react';
import { cloudDiagnostic } from './lib/sync.js';
import Account from './components/Account.jsx';
import { Navigate, NavLink, Route, Routes, useLocation } from 'react-router-dom';
import { Bookmark, Clock, Home as HomeIcon, Moon, Search as SearchIcon, Sparkles } from 'lucide-react';
import Home from './pages/Home.jsx';
import Details from './pages/Details.jsx';
import Watchlist from './pages/Watchlist.jsx';
import Timeline from './pages/Timeline.jsx';
import Profile from './pages/Profile.jsx';
import Quiz from './pages/Quiz.jsx';
import Taste from './pages/Taste.jsx';
import Search from './pages/Search.jsx';
import { applyTheme } from './lib/theme.js';
import { useProfile } from './lib/storage.js';

const NAV = [
  { to: '/', label: 'Home', Icon: HomeIcon, end: true },
  { to: '/quiz', label: 'Quiz', Icon: Sparkles },
  { to: '/watchlist', label: 'Watchlist', Icon: Bookmark },
  { to: '/timeline', label: 'Timeline', Icon: Clock },
];

// top %, left %, size px, delay s, tone
const SPARKLES = [
  [9, 12, 14, 0, ''], [14, 84, 20, 0.8, 'butter'], [27, 6, 10, 1.6, 'blush'], [33, 93, 12, 0.4, ''],
  [47, 3, 16, 2.1, 'lilac'], [55, 88, 10, 1.2, ''], [68, 10, 12, 0.6, 'butter'], [74, 79, 18, 1.9, 'blush'],
  [86, 45, 10, 0.3, ''], [91, 92, 14, 1.4, 'lilac'], [20, 48, 8, 2.4, ''], [62, 55, 8, 0.9, 'butter'],
];

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return null;
}

function NavItems() {
  return NAV.map(({ to, label, Icon, end }) => (
    <NavLink key={to} to={to} end={end} className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}>
      <Icon size={20} aria-hidden="true" />
      <span>{label}</span>
    </NavLink>
  ));
}

export default function App() {
  const { profile } = useProfile();
  useEffect(() => applyTheme(profile.theme), [profile.theme]);
  return (
    <div className="app">
      <div className="sky" aria-hidden="true">
        <span className="sky-cloud c1" />
        <span className="sky-cloud c2" />
        <span className="sky-cloud c3" />
        {SPARKLES.map(([top, left, size, delay, tone], i) => (
          <span key={i} className={`sparkle ${tone}`} style={{ top: `${top}%`, left: `${left}%`, width: size, height: size, animationDelay: `${delay}s` }} />
        ))}
      </div>

      <header className="topbar">
        <NavLink to="/" className="logo" aria-label="animood home">
          <Moon size={22} fill="currentColor" aria-hidden="true" />
          <span className="display">animood</span>
        </NavLink>
        <nav className="nav nav-top" aria-label="Primary">
          <NavItems />
        </nav>
        <div className="top-actions">
          <NavLink to="/search" className={({ isActive }) => `search-link ${isActive ? 'active' : ''}`} aria-label="Search by title">
            <SearchIcon size={19} aria-hidden="true" />
          </NavLink>
          <Account />
        </div>
      </header>

      <main className="main">
        <ScrollToTop />
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/anime/:id" element={<Details />} />
          <Route path="/watchlist" element={<Watchlist />} />
          <Route path="/timeline" element={<Timeline />} />
          <Route path="/quiz" element={<Quiz />} />
          <Route path="/search" element={<Search />} />
          <Route path="/taste" element={<Taste />} />
          <Route path="/profile" element={<Profile />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>

      <footer className="footer">
        {window.location.search.includes('cloud-check') && <p><strong>{cloudDiagnostic()}</strong></p>}
        Anime data from{' '}
        <a href="https://myanimelist.net" target="_blank" rel="noreferrer">
          MyAnimeList
        </a>{' '}
        via{' '}
        <a href="https://tenrai.org" target="_blank" rel="noreferrer">
          Tenrai
        </a>{' '}
        and{' '}
        <a href="https://anilist.co" target="_blank" rel="noreferrer">
          AniList
        </a>
        .
      </footer>

      <nav className="nav nav-bottom" aria-label="Primary">
        <NavItems />
      </nav>
    </div>
  );
}
