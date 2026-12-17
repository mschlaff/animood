import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { HashRouter } from 'react-router-dom';
import App from './App.jsx';
import './index.css';
import { applyTheme } from './lib/theme.js';

try {
  applyTheme(JSON.parse(localStorage.getItem('animood:profile') ?? '{}')?.theme); // before the first paint, so there is no blue flash
} catch {
  /* default theme */
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <HashRouter>
      <App />
    </HashRouter>
  </StrictMode>,
);
