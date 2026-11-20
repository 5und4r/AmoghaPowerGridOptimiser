import { useEffect, useState } from 'react';
import { Link, NavLink } from 'react-router-dom';
import {
  Activity,
  BarChart3,
  FlaskConical,
  Gauge,
  Info,
  LineChart,
  Menu,
  Network,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import { fetchSystemStatus } from '../lib/api.js';
import ThemeToggle from './ThemeToggle.jsx';

const NAV_ITEMS = [
  { to: '/mission-control', label: 'Mission Control', icon: Activity },
  { to: '/arena', label: 'Arena', icon: Gauge },
  { to: '/forecast', label: 'Forecast', icon: LineChart },
  { to: '/benchmarks', label: 'Benchmarks', icon: BarChart3 },
  { to: '/chaos', label: 'Stress Lab', icon: FlaskConical },
];

export default function Navbar({ theme, onToggleTheme }) {
  const [health, setHealth] = useState('checking');
  const [systemInfo, setSystemInfo] = useState(null);
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    let active = true;
    const checkStatus = async () => {
      try {
        const response = await fetchSystemStatus();
        if (active) {
          setSystemInfo(response);
          setHealth(response.status === 'online' ? 'online' : 'offline');
        }
      } catch {
        if (active) setHealth('offline');
      }
    };

    checkStatus();
    const intervalId = window.setInterval(checkStatus, 15000);
    return () => {
      active = false;
      window.clearInterval(intervalId);
    };
  }, []);

  useEffect(() => {
    if (!menuOpen) return undefined;
    const onKeyDown = (event) => {
      if (event.key === 'Escape') setMenuOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [menuOpen]);

  const HealthIcon = health === 'online' ? Wifi : health === 'offline' ? WifiOff : Network;
  const healthLabel = health === 'online' ? 'API online' : health === 'offline' ? 'API unavailable' : 'Checking API';
  const modelLabel = systemInfo?.models_loaded?.sac_policy
    ? 'SAC checkpoint loaded'
    : systemInfo ? 'SAC checkpoint not loaded' : '10 MWh · 2.5 MW system';

  return (
    <header className="console-nav">
      <div className="console-nav__inner">
        <Link className="console-brand" to="/" aria-label="AMOGHA home">
          <span className="console-brand__name">AMOGHA</span>
          <span className="console-brand__sub">GRID OPTIMIZATION</span>
        </Link>

        <nav className="console-nav__links" aria-label="Application navigation">
          {NAV_ITEMS.map(({ to, label, icon: Icon }) => (
          <NavLink key={to} to={to} onClick={() => setMenuOpen(false)} className={({ isActive }) => `console-nav__link ${isActive ? 'is-active' : ''}`}>
              <Icon size={15} strokeWidth={1.8} aria-hidden="true" />
              <span>{label}</span>
            </NavLink>
          ))}
        </nav>

        <div className="console-nav__tools">
          <span className={`console-model-note ${systemInfo && !systemInfo.models_loaded?.sac_policy ? 'console-model-note--warn' : ''}`} title={modelLabel}>
            <span className="console-model-note__dot" />{modelLabel}
          </span>
          <span className={`console-health console-health--${health}`} role="status" aria-live="polite" title={systemInfo?.dataset_loaded === false ? 'API is responding, but the market dataset is not ready.' : healthLabel}>
            <HealthIcon size={14} strokeWidth={1.8} aria-hidden="true" />
            <span>{healthLabel}</span>
          </span>
          <ThemeToggle theme={theme} onToggle={onToggleTheme} />
          <details className="console-credit">
            <summary aria-label="Project attribution" title="Project attribution"><Info size={16} strokeWidth={1.7} /></summary>
            <div className="console-credit__panel">
              <strong>Project notes</strong>
              <span>Built by Sundara Raaman KS</span>
              <span>Register 2648546</span>
            </div>
          </details>
          <button
            type="button"
            className="console-nav__menu-button"
            aria-label={menuOpen ? 'Close application navigation' : 'Open application navigation'}
            aria-expanded={menuOpen}
            aria-controls="console-mobile-menu"
            onClick={() => setMenuOpen((open) => !open)}
          >
            {menuOpen ? <X size={20} /> : <Menu size={20} />}
          </button>
        </div>
      </div>

      {health === 'offline' || (health === 'online' && systemInfo?.dataset_loaded === false) ? (
        <div className={`console-status-note ${health === 'offline' ? 'console-status-note--error' : ''}`} role="status">
          <strong>{health === 'offline' ? 'Backend not reachable' : 'Market dataset not ready'}</strong>
          <span>{health === 'offline' ? 'Start the API in a separate terminal from the project root:' : 'FastAPI is running, but it could not load the cached/generated market dataset. Check the backend log.'}</span>
          {health === 'offline' ? <code>py -m uvicorn server.main:app --reload --host 127.0.0.1 --port 8000</code> : null}
        </div>
      ) : null}

      <nav id="console-mobile-menu" className={`console-mobile-menu ${menuOpen ? 'is-open' : ''}`} aria-label="Application navigation" hidden={!menuOpen}>
        {NAV_ITEMS.map(({ to, label, icon: Icon }) => (
          <NavLink key={to} to={to} onClick={() => setMenuOpen(false)} className={({ isActive }) => `console-mobile-menu__link ${isActive ? 'is-active' : ''}`}>
            <Icon size={17} strokeWidth={1.8} aria-hidden="true" />
            <span>{label}</span>
          </NavLink>
        ))}
      </nav>
    </header>
  );
}
