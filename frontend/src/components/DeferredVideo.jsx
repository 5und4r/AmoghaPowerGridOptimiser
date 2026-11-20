import { useEffect, useRef, useState } from 'react';

/**
 * Decorative footage that is fetched only when it nears view. A real supplied
 * poster remains visible when motion is reduced, autoplay is denied, or decoding fails.
 */
export default function DeferredVideo({ src, poster, className = '', objectPosition = 'center' }) {
  const videoRef = useRef(null);
  const [nearViewport, setNearViewport] = useState(() =>
    typeof window !== 'undefined' && !('IntersectionObserver' in window),
  );
  const [motionAllowed, setMotionAllowed] = useState(() =>
    typeof window === 'undefined' || !window.matchMedia('(prefers-reduced-motion: reduce)').matches,
  );
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const preference = window.matchMedia('(prefers-reduced-motion: reduce)');
    const updatePreference = () => setMotionAllowed(!preference.matches);
    updatePreference();
    preference.addEventListener?.('change', updatePreference);
    return () => preference.removeEventListener?.('change', updatePreference);
  }, []);

  useEffect(() => {
    const node = videoRef.current;
    if (!node || !motionAllowed || failed || !('IntersectionObserver' in window)) return undefined;

    const observer = new IntersectionObserver(([entry]) => {
      setNearViewport(entry.isIntersecting);
    }, { rootMargin: '220px 0px', threshold: 0.01 });
    observer.observe(node);
    return () => observer.disconnect();
  }, [motionAllowed, failed]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return undefined;

    if (!nearViewport || !motionAllowed || failed) {
      video.pause();
      return undefined;
    }

    const playback = video.play();
    playback?.catch(() => {
      // The real poster and surrounding text remain complete if autoplay is denied.
    });
    return () => video.pause();
  }, [nearViewport, motionAllowed, failed]);

  return (
    <>
      <img
        className="deferred-video__poster"
        src={poster}
        alt=""
        aria-hidden="true"
        loading="lazy"
        decoding="async"
        style={{ objectPosition }}
      />
      <video
        ref={videoRef}
        className={`deferred-video ${className}`.trim()}
        poster={poster}
        muted
        loop
        playsInline
        preload="none"
        aria-hidden="true"
        tabIndex={-1}
        style={{ objectPosition }}
        onError={() => setFailed(true)}
      >
        {nearViewport && motionAllowed && !failed ? <source src={src} type="video/mp4" /> : null}
      </video>
    </>
  );
}
