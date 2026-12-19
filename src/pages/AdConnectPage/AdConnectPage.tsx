import React from 'react';
import { Link } from 'react-router-dom';
import styles from './AdConnectPage.module.css';

// Hosted on GitHub Releases to keep the repository and Vercel bundle lightweight.
const APK_DOWNLOAD_URL =
  'https://github.com/araneadenindia/araneadenindia/releases/download/ad-connect-v1.0.0/Aranea-Den-Connect-v1.0.0.apk';

const APK_VERSION = 'v1.0.0';
const APK_SIZE = '103.6 MB';

export const AdConnectPage: React.FC = () => {
  return (
    <div className={styles.page}>
      <div className={styles.glowTop} aria-hidden="true" />
      <div className={styles.glowBottom} aria-hidden="true" />

      <main className={styles.card}>
        <img
          src="/ad-connect-icon.png?v=2"
          alt="Aranea Den Connect app icon"
          className={styles.appIcon}
          width={96}
          height={96}
        />

        <div className={styles.brand}>
          <img
            src="/ad-connect-logo.png"
            alt="Aranea Den"
            className={styles.logo}
          />
          <div className={styles.taglineRow}>
            <span className={styles.taglineLine} />
            <span className={styles.tagline}>CONNECT</span>
            <span className={styles.taglineLine} />
          </div>
        </div>

        <p className={styles.subtitle}>
          Internal Android app for the Aranea Den team.
        </p>

        <a
          href={APK_DOWNLOAD_URL}
          className={styles.downloadButton}
          download="Aranea-Den-Connect-v1.0.0.apk"
          rel="noopener noreferrer"
        >
          <svg
            width="20"
            height="20"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
            <polyline points="7 10 12 15 17 10" />
            <line x1="12" y1="15" x2="12" y2="3" />
          </svg>
          <span>Download APK</span>
        </a>

        <div className={styles.meta}>
          <span>{APK_VERSION}</span>
          <span className={styles.dot}>·</span>
          <span>Android 7.0+</span>
          <span className={styles.dot}>·</span>
          <span>{APK_SIZE}</span>
        </div>

        <p className={styles.note}>
          If prompted by Android, allow installing unknown apps to finish setup.
        </p>

        <Link to="/" className={styles.backLink}>
          ← Back to araneaden.com
        </Link>
      </main>
    </div>
  );
};

export default AdConnectPage;
