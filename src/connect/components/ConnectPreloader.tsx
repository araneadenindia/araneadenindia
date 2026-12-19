import React, { useEffect, useState } from 'react';
import styles from './ConnectPreloader.module.css';

interface ConnectPreloaderProps {
  ready: boolean;
}

/**
 * Lightweight cinematic startup preloader for Aranea Connect.
 * - Minimal white surface, Aranea Den monogram & subtle red SVG web motif
 * - Respects prefers-reduced-motion
 * - Automatically fades out smoothly as soon as auth/app state is ready
 */
export const ConnectPreloader: React.FC<ConnectPreloaderProps> = ({ ready }) => {
  const [minElapsed, setMinElapsed] = useState(false);
  const [hidden, setHidden] = useState(false);

  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const minMs = prefersReduced ? 120 : 850;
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
      aria-label="Loading Aranea Connect"
    >
      {/* Subtle geometric web SVG */}
      <svg
        className={styles.webSvg}
        viewBox="0 0 260 260"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
      >
        <g stroke="#E5E7EB" strokeWidth="1" className={styles.webRings}>
          <circle cx="130" cy="130" r="46" />
          <circle cx="130" cy="130" r="78" />
          <circle cx="130" cy="130" r="110" />
        </g>
        <g stroke="#E5E7EB" strokeWidth="0.9" className={styles.webSpokes}>
          <line x1="130" y1="14" x2="130" y2="246" />
          <line x1="14" y1="130" x2="246" y2="130" />
          <line x1="48" y1="48" x2="212" y2="212" />
          <line x1="212" y1="48" x2="48" y2="212" />
        </g>
        {/* Subtle red accent silk thread */}
        <path
          d="M130 18 L130 78"
          stroke="#C81E24"
          strokeWidth="1.5"
          strokeLinecap="round"
          className={styles.silkThread}
        />
        {/* Minimalist refined spider motif */}
        <g className={styles.spiderMotif} transform="translate(130, 82)">
          <ellipse cx="0" cy="5" rx="4.5" ry="6" fill="#0B0B0C" />
          <circle cx="0" cy="-2" r="2.8" fill="#C81E24" />
          <g stroke="#0B0B0C" strokeWidth="1.1" strokeLinecap="round" fill="none">
            <path d="M-3 -1 L-9 -5 L-13 -2" />
            <path d="M-4 2 L-11 0 L-14 4" />
            <path d="M-4 5 L-11 6 L-13 11" />
            <path d="M-3 8 L-8 11 L-9 16" />
            <path d="M3 -1 L9 -5 L13 -2" />
            <path d="M4 2 L11 0 L14 4" />
            <path d="M4 5 L11 6 L13 11" />
            <path d="M3 8 L8 11 L9 16" />
          </g>
        </g>
      </svg>

      <div className={styles.brandStack}>
        <div className={styles.logoMark}>
          A<span className={styles.logoRed}>D</span>
        </div>
        <div className={styles.wordmark}>ARANEA CONNECT</div>
        <div className={styles.progressTrack}>
          <div className={styles.progressBar} />
        </div>
      </div>
    </div>
  );
};
