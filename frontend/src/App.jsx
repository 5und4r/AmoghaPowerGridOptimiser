import { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import AMOGHAChat from './components/AMOGHAChat.jsx';
import Navbar from './components/Navbar.jsx';

import LandingPage from './pages/LandingPage.jsx';
const MissionControlPage = lazy(() => import('./pages/MissionControlPage.jsx'));
const ArenaPage = lazy(() => import('./pages/ArenaPage.jsx'));
const ForecastPage = lazy(() => import('./pages/ForecastPage.jsx'));
const BenchmarksPage = lazy(() => import('./pages/BenchmarksPage.jsx'));
const ChaosPage = lazy(() => import('./pages/ChaosPage.jsx'));

function RoutedApp({ theme, onToggleTheme }) {
  const location = useLocation();
  const isLanding = location.pathname === '/';
  const [globalTelemetry, setGlobalTelemetry] = useState(null);
  const updateTelemetry = useCallback((telemetry) => {
    if (telemetry && typeof telemetry === 'object') {
      setGlobalTelemetry((previous) => ({ ...(previous || {}), ...telemetry }));
    }
  }, []);

  useEffect(() => {
    const runtime = window.ScrollCraft;
    if (!runtime?.mount) return undefined;
    const instance = runtime.mount(document.body);
    return () => instance?.destroy?.();
  }, [location.pathname]);

  return (
    <div className={`app-shell ${isLanding ? 'app-shell--story' : 'app-shell--console'}`}>
      {!isLanding ? <Navbar theme={theme} onToggleTheme={onToggleTheme} /> : null}
      <main id="main-content" className={isLanding ? 'app-main app-main--story' : 'app-main app-main--console'}>
        <Suspense fallback={<div className="app-route-loading" role="status">Loading AMOGHA workspace…</div>}>
          <Routes>
            <Route path="/" element={<LandingPage theme={theme} onToggleTheme={onToggleTheme} />} />
            <Route
              path="/mission-control"
              element={(
              <MissionControlPage
                  onTelemetryUpdate={updateTelemetry}
                />
              )}
            />
            <Route path="/arena" element={<ArenaPage />} />
            <Route path="/forecast" element={<ForecastPage />} />
            <Route path="/benchmarks" element={<BenchmarksPage />} />
            <Route path="/chaos" element={<ChaosPage />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Suspense>
      </main>
      <AMOGHAChat telemetry={globalTelemetry} />
    </div>
  );
}

export default function App() {
  const [theme, setTheme] = useState(() => {
    try {
      const saved = window.localStorage.getItem('amogha-theme');
      return saved === 'light' || saved === 'dark' ? saved : 'dark';
    } catch {
      return 'dark';
    }
  });

  const toggleTheme = useCallback(() => {
    setTheme((current) => (current === 'dark' ? 'light' : 'dark'));
  }, []);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.documentElement.classList.toggle('dark', theme === 'dark');
    document.documentElement.style.colorScheme = theme;
    try {
      window.localStorage.setItem('amogha-theme', theme);
    } catch {
      // Theme remains usable even when browser storage is disabled.
    }
  }, [theme]);

  return (
    <BrowserRouter>
      <RoutedApp theme={theme} onToggleTheme={toggleTheme} />
    </BrowserRouter>
  );
}
