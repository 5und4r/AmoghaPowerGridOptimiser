import { AlertTriangle, LoaderCircle, RotateCw } from 'lucide-react';

export default function BackendState({ loading, error, onRetry, label = 'live AMOGHA data' }) {
  if (loading) {
    return (
      <div className="backend-state backend-state--loading" role="status" aria-live="polite">
        <LoaderCircle size={18} className="backend-state__spinner" aria-hidden="true" />
        <div><strong>Loading {label}</strong><span>Waiting for the FastAPI service to respond.</span></div>
      </div>
    );
  }

  if (!error) return null;

  return (
    <section className="backend-state backend-state--error" role="alert">
      <AlertTriangle size={19} aria-hidden="true" />
      <div className="backend-state__content">
        <strong>AMOGHA data could not be loaded</strong>
        <span>{error}</span>
        <p>Run the backend from the project root: <code>py -m uvicorn server.main:app --reload --host 127.0.0.1 --port 8000</code></p>
      </div>
      {onRetry ? (
        <button type="button" onClick={onRetry} className="backend-state__retry">
          <RotateCw size={14} aria-hidden="true" /> Retry
        </button>
      ) : null}
    </section>
  );
}
