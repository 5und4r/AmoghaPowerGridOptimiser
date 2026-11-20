import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { useGSAP } from '@gsap/react';
import gsap from 'gsap';
import {
  Activity,
  ArrowRight,
  ArrowUpRight,
  BatteryCharging,
  Check,
  Cpu,
  Gauge,
  Network,
  ShieldCheck,
  TrendingUp,
  Zap,
} from 'lucide-react';
import DeferredVideo from '../components/DeferredVideo.jsx';
import ThemeToggle from '../components/ThemeToggle.jsx';
import heroFilm from '../../../assets/RealPowergridHero.mp4';
import transitionFilm from '../../../assets/lightning.mp4';
import batteryFilm from '../../../assets/BESSoverlay.mp4';
import gridPhoto from '../assets/landing/standardpowergrid-2200.jpg';
import batteryPhoto from '../../../assets/Bess1.jpg';
import batteryPoster from '../../../assets/Bess2.jpg';
import citylights from '../assets/landing/citylights-2200.jpg';

const FLOW_COPY = {
  charge: {
    title: 'Charge from available supply',
    body: 'When energy is abundant, a battery can absorb it and hold it for a later moment.',
    aria: 'Illustrative charge flow from available energy supply into the battery. This is not live telemetry.',
  },
  hold: {
    title: 'Hold energy for later',
    body: 'Storage separates the moment energy is available from the moment it is needed.',
    aria: 'Illustrative hold state. Energy remains stored in the battery. This is not live telemetry.',
  },
  discharge: {
    title: 'Return energy when needed',
    body: 'The battery can discharge into the grid as demand rises, subject to its operating limits.',
    aria: 'Illustrative discharge flow from the battery toward grid demand. This is not live telemetry.',
  },
};

const CAPABILITIES = [
  {
    icon: TrendingUp,
    index: '01',
    title: 'Forecast uncertainty',
    body: 'Quantile forecasts show lower, median, and upper price estimates, so an operator can see a range instead of a single point.',
    tag: 'P10 / P50 / P90',
  },
  {
    icon: Cpu,
    index: '02',
    title: 'Optimize dispatch',
    body: 'A Soft Actor-Critic policy selects continuous power and reserve actions for the configured simulation scenario.',
    tag: 'SAC policy',
  },
  {
    icon: ShieldCheck,
    index: '03',
    title: 'Model battery wear',
    body: 'The digital twin accounts for state of charge, temperature, conversion efficiency, and cycle-related degradation cost.',
    tag: 'Physics-aware',
  },
  {
    icon: Gauge,
    index: '04',
    title: 'Compare and inspect',
    body: 'Benchmark runs, scenario stress tests, and step-level explanations help make policy behavior easier to examine.',
    tag: 'Evaluation tools',
  },
];

function BatteryLoader({ onDone }) {
  const loaderRef = useRef(null);
  const cells = [0, 1, 2, 3, 4];

  useGSAP(() => {
    const root = loaderRef.current;
    if (!root) return undefined;

    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const timeline = gsap.timeline({
      defaults: { ease: 'power3.out' },
      onComplete: onDone,
    });

    gsap.set(root.querySelectorAll('.loading-cell'), { scaleX: 0.18, opacity: 0.38, transformOrigin: 'left center' });
    gsap.set(root.querySelector('.loading-meter__fill'), { scaleX: 0, transformOrigin: 'left center' });

    if (reduced) {
      timeline
        .to(root.querySelectorAll('.loading-cell'), { scaleX: 1, opacity: 1, duration: 0.1, stagger: 0.02 })
        .to(root.querySelector('.loading-meter__fill'), { scaleX: 1, duration: 0.1 }, '<')
        .to(root, { autoAlpha: 0, duration: 0.12, delay: 0.16 });
      return () => timeline.kill();
    }

    timeline
      .fromTo(root.querySelector('.battery-loader__mark'), { y: 8, autoAlpha: 0 }, { y: 0, autoAlpha: 1, duration: 0.45 }, 0)
      .fromTo(root.querySelector('.battery-loader__title'), { y: 12, autoAlpha: 0 }, { y: 0, autoAlpha: 1, duration: 0.48 }, 0.08)
      .to(root.querySelectorAll('.loading-cell'), { scaleX: 1, opacity: 1, duration: 0.22, stagger: 0.12 }, 0.34)
      .to(root.querySelector('.loading-meter__fill'), { scaleX: 1, duration: 0.74 }, 0.42)
      .to(root.querySelector('.battery-loader__content'), { y: -10, autoAlpha: 0, duration: 0.34 }, 1.42)
      .to(root, { autoAlpha: 0, duration: 0.38 }, 1.48);

    return () => timeline.kill();
  }, { scope: loaderRef, dependencies: [onDone], revertOnUpdate: true });

  return (
    <div className="battery-loader" ref={loaderRef} role="status" aria-live="polite" aria-label="Loading the Batteries">
      <div className="battery-loader__content">
        <div className="battery-loader__mark" aria-hidden="true">
          <span className="battery-loader__outline">
            {cells.map((cell) => <span className="loading-cell" key={cell} />)}
          </span>
          <span className="battery-loader__cap" />
        </div>
        <p className="battery-loader__eyebrow">AMOGHA / GRID SYSTEMS</p>
        <p className="battery-loader__title">Loading the Batteries</p>
        <div className="loading-meter" aria-hidden="true"><span className="loading-meter__fill" /></div>
      </div>
    </div>
  );
}

function FlowDiagram({ stage }) {
  return (
    <div className={`flow-diagram flow-diagram--${stage}`} role="img" aria-label={FLOW_COPY[stage].aria}>
      <div className="flow-node flow-node--source">
        <span className="flow-node__icon"><Network size={20} strokeWidth={1.6} /></span>
        <span className="flow-node__label">Available<br />supply</span>
      </div>
      <div className={`flow-link flow-link--left ${stage === 'charge' ? 'is-active' : ''}`} aria-hidden="true">
        <span className="flow-link__line" /><ArrowRight size={17} />
      </div>
      <div className="flow-node flow-node--battery">
        <span className="flow-node__icon"><BatteryCharging size={25} strokeWidth={1.5} /></span>
        <span className="flow-node__label">Grid-scale<br />battery</span>
        <span className="flow-node__state">{stage === 'hold' ? 'ENERGY HELD' : stage === 'charge' ? 'ABSORBING' : 'DISPATCHING'}</span>
      </div>
      <div className={`flow-link flow-link--right ${stage === 'discharge' ? 'is-active' : ''}`} aria-hidden="true">
        <span className="flow-link__line" /><ArrowRight size={17} />
      </div>
      <div className="flow-node flow-node--demand">
        <span className="flow-node__icon"><Activity size={20} strokeWidth={1.6} /></span>
        <span className="flow-node__label">Grid<br />demand</span>
      </div>
    </div>
  );
}

export default function LandingPage({ theme, onToggleTheme }) {
  const [flowStage, setFlowStage] = useState('charge');
  const [showLoader, setShowLoader] = useState(() => {
    try {
      return window.sessionStorage.getItem('amogha-loader-seen') !== '1';
    } catch {
      return true;
    }
  });
  const [heroVideoFailed, setHeroVideoFailed] = useState(false);
  const [motionAllowed, setMotionAllowed] = useState(() =>
    typeof window === 'undefined' || !window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  );

  useEffect(() => {
    const preference = window.matchMedia('(prefers-reduced-motion: reduce)');
    const updatePreference = () => setMotionAllowed(!preference.matches);
    updatePreference();
    preference.addEventListener?.('change', updatePreference);
    return () => preference.removeEventListener?.('change', updatePreference);
  }, []);

  const finishLoader = () => {
    try {
      window.sessionStorage.setItem('amogha-loader-seen', '1');
    } catch {
      // The loader still completes when storage is unavailable.
    }
    setShowLoader(false);
  };

  return (
    <div className="story-page" id="top">
      {showLoader ? <BatteryLoader onDone={finishLoader} /> : null}

      <header className="public-header">
        <a className="public-wordmark" href="#top" aria-label="AMOGHA home">AMOGHA<span>ENERGY SYSTEMS</span></a>
        <nav className="public-nav" aria-label="Main navigation">
          <a href="#grid">The grid</a>
          <a href="#system">The system</a>
          <Link className="public-nav__action" to="/mission-control">Explore Mission Control <ArrowUpRight size={15} /></Link>
          <ThemeToggle theme={theme} onToggle={onToggleTheme} />
        </nav>
      </header>

      <main className="story-main">
        <section className="story-hero" data-sc-act="flow" aria-labelledby="hero-title">
          <div className="story-hero__media" aria-hidden="true" data-sc-parallax="-0.035">
            <img className="story-hero__poster" src={gridPhoto} alt="" />
            {!heroVideoFailed && motionAllowed ? (
              <video
                className="story-hero__video"
                autoPlay={motionAllowed}
                muted
                loop
                playsInline
                preload={motionAllowed ? 'metadata' : 'none'}
                poster={gridPhoto}
                onError={() => setHeroVideoFailed(true)}
              >
                {motionAllowed ? <source src={heroFilm} type="video/mp4" /> : null}
              </video>
              ) : null}
          </div>
          <div className="story-hero__copy-scrim" aria-hidden="true" />
          <div className="story-hero__copy">
            <p className="story-eyebrow"><span className="story-eyebrow__mark" /> GRID-SCALE ENERGY, RECONSIDERED</p>
            <h1 id="hero-title">Welcome to the era of <span>efficient electricity</span></h1>
            <p className="story-hero__lede">A clearer way to explore how battery storage can shift energy from a surplus hour to a moment of need.</p>
            <div className="story-hero__actions">
              <Link className="button button--amber" to="/mission-control">Explore Mission Control <ArrowRight size={17} /></Link>
              <a className="text-link" href="#grid">See why storage matters</a>
            </div>
            <p className="story-hero__note">A research prototype for grid-scale battery dispatch</p>
          </div>
          <div className="story-hero__media-label"><span /> ILLUSTRATIVE GRID FOOTAGE</div>
        </section>

        <section className="story-section story-grid" id="grid" data-sc-act="flow" aria-labelledby="grid-title">
          <div className="story-grid__copy" data-sc-in data-sc-stagger="80">
            <p className="story-eyebrow story-eyebrow--dark">THE TIMING CHALLENGE</p>
            <h2 className="story-heading" id="grid-title">The grid must balance supply and demand, moment by moment.</h2>
            <p className="story-lede">That gets more complex when generation changes with daylight and weather, while demand and network capacity keep shifting too.</p>
            <ul className="constraint-list">
              <li><span className="constraint-list__rule" /><span><strong>Demand keeps moving</strong><small>Electricity is needed at different places and times throughout the day.</small></span></li>
              <li><span className="constraint-list__rule" /><span><strong>Renewable supply varies</strong><small>Solar and wind output depend on weather and the available resource.</small></span></li>
              <li><span className="constraint-list__rule" /><span><strong>Networks have limits</strong><small>Transmission constraints affect where power can move.</small></span></li>
            </ul>
            <p className="story-footnote">Storage can help shift energy through time. It does not replace generation or transmission.</p>
          </div>
          <figure className="story-grid__figure" data-sc-reveal="right" data-sc-reveal-at="0.08 0.82">
            <img src={gridPhoto} alt="High-voltage substation equipment and transmission infrastructure" loading="lazy" decoding="async" />
            <figcaption><span>01 / INFRASTRUCTURE</span><span>Illustrative image</span></figcaption>
          </figure>
        </section>

        <section className="story-turn" data-sc-act="flow" aria-labelledby="turn-title">
          <div className="story-turn__media" aria-hidden="true">
            <DeferredVideo src={transitionFilm} poster={gridPhoto} className="story-turn__video" objectPosition="center 52%" />
            <div className="story-turn__scrim" />
          </div>
          <div className="story-turn__copy" data-sc-in>
            <p className="story-eyebrow">A DIFFERENT WAY TO RESPOND</p>
            <h2 id="turn-title">Meet AMOGHA.<br /><span>Efficiently Precise.</span></h2>
            <p>Model the decisions around a grid-scale battery, from market signals to physical operating limits.</p>
            <span className="story-turn__caption">Illustrative footage, not a live grid feed</span>
          </div>
        </section>

        <section className="story-section story-bess" id="system" data-sc-act="flow" aria-labelledby="bess-title">
          <div className="story-bess__visual" data-sc-reveal="left" data-sc-reveal-at="0.12 0.8">
            <img src={batteryPhoto} alt="Utility-scale battery energy storage equipment" loading="lazy" decoding="async" />
            <div className="story-bess__image-label"><span>BATTERY ENERGY STORAGE</span><span>Illustrative image</span></div>
          </div>
          <div className="story-bess__content">
            <div className="story-bess__intro" data-sc-in>
              <p className="story-eyebrow story-eyebrow--dark">THE STORAGE RESPONSE</p>
              <h2 className="story-heading" id="bess-title">Move energy through time.</h2>
              <p className="story-lede">A battery can absorb energy when it is available, hold it, then discharge when the system needs it.</p>
            </div>

            <div className="flow-explainer" data-sc-in aria-label="Illustrative battery energy flow">
              <div className="flow-explainer__topline">
                <span className="flow-explainer__label">AN ILLUSTRATIVE CYCLE</span>
                <span className="flow-explainer__note">Not live telemetry</span>
              </div>
              <div className="flow-tabs" role="group" aria-label="Choose a battery operating state">
                {[
                  ['charge', 'Charge'],
                  ['hold', 'Hold'],
                  ['discharge', 'Discharge'],
                ].map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    className={`flow-tab ${flowStage === key ? 'is-selected' : ''}`}
                    aria-pressed={flowStage === key}
                    onClick={() => setFlowStage(key)}
                  >
                    {flowStage === key ? <Check size={14} /> : null}{label}
                  </button>
                ))}
              </div>
              <FlowDiagram stage={flowStage} />
              <div className="flow-explainer__copy" aria-live="polite" aria-atomic="true">
                <h3>{FLOW_COPY[flowStage].title}</h3>
                <p>{FLOW_COPY[flowStage].body}</p>
              </div>
            </div>

            <div className="story-bess__facts">
              <div><span className="fact-mark"><Zap size={15} /></span><p>Charge when energy is available</p></div>
              <div><span className="fact-mark"><BatteryCharging size={15} /></span><p>Hold energy within operating limits</p></div>
              <div><span className="fact-mark"><Activity size={15} /></span><p>Discharge as demand changes</p></div>
            </div>
          </div>
        </section>

        <section className="story-capabilities" aria-labelledby="capabilities-title">
          <div className="story-capabilities__head" data-sc-in>
            <div>
              <p className="story-eyebrow story-eyebrow--dark">WHAT THE MODEL CONSIDERS</p>
              <h2 className="story-heading" id="capabilities-title">Designed to examine the whole dispatch decision.</h2>
            </div>
            <p className="story-lede">Forecast uncertainty, policy actions, and battery physics come together inside one simulation workflow.</p>
          </div>

          <div className="story-capabilities__body">
            <div className="capability-list" data-sc-in data-sc-stagger="70">
              {CAPABILITIES.map(({ icon: Icon, index, title, body, tag }) => (
                <article className="capability-row" key={title}>
                  <span className="capability-row__icon"><Icon size={19} strokeWidth={1.6} /></span>
                  <div className="capability-row__copy">
                    <div className="capability-row__meta"><span>{index}</span><span>{tag}</span></div>
                    <h3>{title}</h3>
                    <p>{body}</p>
                  </div>
                </article>
              ))}
            </div>

            <div className="capability-media" data-sc-reveal="right" data-sc-reveal-at="0.12 0.82">
              <DeferredVideo src={batteryFilm} poster={batteryPoster} className="capability-media__video" objectPosition="center" />
              <div className="capability-media__overlay" />
              <div className="capability-media__caption"><span>PHYSICAL SYSTEM CONTEXT</span><span>Illustrative footage</span></div>
              <div className="capability-media__quote">Forecast.<br />Decide.<br /><span>Account for wear.</span></div>
            </div>
          </div>

          <div className="system-specs" aria-label="Configured battery system specifications">
            <div className="system-specs__heading"><span>CONFIGURED BATTERY SYSTEM</span><span>Model parameters, not a performance claim</span></div>
            <div className="system-specs__items">
              <div className="system-spec"><strong data-sc-count="0 10" data-sc-count-ms="900">10</strong><span>MWh</span><p>Energy capacity</p></div>
              <div className="system-spec"><strong data-sc-count="0 2.5" data-sc-count-ms="900">2.5</strong><span>MW</span><p>Nominal power</p></div>
              <div className="system-spec"><strong data-sc-count="0 88" data-sc-count-ms="900">88</strong><span>%</span><p>Round-trip efficiency</p></div>
            </div>
          </div>
          <p className="research-note"><span className="research-note__dot" /> Research prototype. The default local dataset is synthetic and CAISO-aligned, not live CAISO market telemetry.</p>
        </section>

        <section className="story-close" aria-labelledby="close-title">
          <img className="story-close__image" src={citylights} alt="" loading="lazy" decoding="async" />
          <div className="story-close__scrim" aria-hidden="true" />
          <div className="story-close__content" data-sc-in>
            <p className="story-eyebrow">FROM THE GRID TO THE CONTROL ROOM</p>
            <h2 id="close-title">See the system<br />in operation.</h2>
            <p>Explore the simulation, forecasts, comparisons, and stress scenarios behind AMOGHA.</p>
            <Link className="button button--amber" to="/mission-control">Explore Mission Control <ArrowRight size={17} /></Link>
          </div>
          <div className="story-close__foot"><a href="#top" className="public-wordmark public-wordmark--footer">AMOGHA<span>ENERGY SYSTEMS</span></a><span>Illustrative city-night image</span></div>
        </section>
      </main>

      <footer className="story-footer">
        <span>AMOGHA · Grid-scale battery dispatch research prototype</span>
        <nav aria-label="Application routes">
          <Link to="/mission-control">Mission Control</Link>
          <Link to="/arena">Arena</Link>
          <Link to="/forecast">Forecast</Link>
          <Link to="/benchmarks">Benchmarks</Link>
          <Link to="/chaos">Stress Lab</Link>
        </nav>
      </footer>
    </div>
  );
}
