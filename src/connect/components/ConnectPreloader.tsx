import React, { useEffect, useState } from 'react';
import styles from './ConnectPreloader.module.css';

interface ConnectPreloaderProps {
  ready: boolean;
}

/**
 * Dark-luxury startup preloader matching the native Aranea Den Connect Android app:
 * - Deep near-black canvas (#080808) with subtle breathing Akira Red glow
 * - Official Aranea Den logo + spaced CONNECT wordmark
 * - Crimson sweeping progress bar
 * - Respects prefers-reduced-motion
 */
export const ConnectPreloader: React.FC<ConnectPreloaderProps> = ({ ready }) => {
  const [minElapsed, setMinElapsed] = useState(false);
  const [hidden, setHidden] = useState(false);

  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const minMs = prefersReduced ? 150 : 950;
    const t = window.setTimeout(() => setMinElapsed(true), minMs);
    return () => window.clearTimeout(t);
  }, []);

  const exiting = ready && minElapsed;

  useEffect(() => {
    if (!exiting) return;
    const t = window.setTimeout(() => setHidden(true), 420);
    return () => window.clearTimeout(t);
  }, [exiting]);

  if (hidden) return null;

  return (
    <div
      className={`${styles.overlay} ${exiting ? styles.exiting : ''}`}
      role="status"
      aria-live="polite"
      aria-label="Loading Aranea Den Connect"
    >
      <div className={styles.glow} aria-hidden="true" />
      <div className={styles.brandStack}>
        <img
          src="/ad-connect-logo.png"
          alt="Aranea Den"
          className={styles.logoImg}
        />
        <div className={styles.taglineRow}>
          <span className={styles.taglineLineLeft} />
          <span className={styles.wordmark}>CONNECT</span>
          <span className={styles.taglineLineRight} />
        </div>
        <div className={styles.progressTrack}>
          <div className={styles.progressBar} />
        </div>
      </div>
    </div>
  );
};
