import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import styles from './AdConnectPage.module.css';

// Primary Android APK (arm64-v8a, all modern Android 7–16 phones) served directly from araneaden.com.
const APK_DOWNLOAD_URL = '/downloads/Aranea-Den-Connect-v1.0.2.apk';
const APK_LEGACY_URL =
  'https://github.com/araneadenindia/araneadenindia/releases/download/ad-connect-v1.0.2/Aranea-Den-Connect-v1.0.2-armeabi-v7a.apk';
const APK_VERSION = 'v1.0.2';
const APK_SIZE = '38.2 MB';

// iOS Ad Hoc OTA — flip to `true` ONLY after:
// 1. Signed IPA is hosted over HTTPS
// 2. public/ios/manifest.plist points to that signed IPA
// 3. Employee iPhone UDIDs are registered in the Ad Hoc provisioning profile
const IOS_RELEASE_READY = false;
const IOS_MANIFEST_URL = 'https://www.araneaden.com/ios/manifest.plist';
const IOS_VERSION = 'v1.0.0';
const IOS_SIZE = 'Pending signed IPA';

type PlatformTab = 'android' | 'ios';

export const AdConnectPage: React.FC = () => {
  const [platform, setPlatform] = useState<PlatformTab>(() => {
    if (typeof navigator !== 'undefined' && /iPhone|iPad|iPod/i.test(navigator.userAgent)) {
      return 'ios';
    }
    return 'android';
  });

  const iosInstallHref = `itms-services://?action=download-manifest&url=${encodeURIComponent(
    IOS_MANIFEST_URL
  )}`;

  return (
    <div className={styles.page}>
      <div className={styles.glowTop} aria-hidden="true" />
      <div className={styles.glowBottom} aria-hidden="true" />

      <main className={styles.card}>
        <img
          src="/ad-connect-icon.png?v=2"
          alt="Aranea Den Connect app icon"
          className={styles.appIcon}
          width={88}
          height={88}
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
          Official internal employee application.
        </p>

        {/* Platform Switcher */}
        <div className={styles.tabs} role="tablist" aria-label="Select platform">
          <button
            type="button"
            role="tab"
            aria-selected={platform === 'android'}
            className={`${styles.tab} ${platform === 'android' ? styles.tabActive : ''}`}
            onClick={() => setPlatform('android')}
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
              <path d="M17.523 15.3414c-.5511 0-.9993-.4486-.9993-.9997s.4482-.9993.9993-.9993c.551 0 .9993.4482.9993.9993s-.4483.9997-.9993.9997m-11.046 0c-.5511 0-.9993-.4486-.9993-.9997s.4482-.9993.9993-.9993c.551 0 .9993.4482.9993.9993s-.4483.9997-.9993.9997m11.4045-6.02 1.9973-3.4592a.416.416 0 0 0-.1521-.5676.416.416 0 0 0-.5676.1521l-2.0223 3.503C15.5902 8.2439 13.8533 7.8508 12 7.8508s-3.5902.3931-5.1367 1.0989L4.841 5.4467a.4161.4161 0 0 0-.5677-.1521.4157.4157 0 0 0-.1521.5676l1.9973 3.4592C2.6889 11.1867.3432 14.6589 0 18.761h24c-.3432-4.1021-2.6889-7.5743-6.1185-9.4396" />
            </svg>
            <span>Android</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={platform === 'ios'}
            className={`${styles.tab} ${platform === 'ios' ? styles.tabActive : ''}`}
            onClick={() => setPlatform('ios')}
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
              <path d="M18.71 19.5c-.83 1.24-1.71 2.45-3.05 2.47-1.34.03-1.77-.79-3.29-.79-1.53 0-2 .77-3.27.82-1.31.05-2.3-1.32-3.14-2.53C4.25 17 2.94 12.45 4.7 9.39c.87-1.52 2.43-2.48 4.12-2.51 1.28-.02 2.5.87 3.29.87.78 0 2.26-1.07 3.8-.91.65.03 2.47.26 3.64 1.98-.09.06-2.17 1.28-2.15 3.81.03 3.02 2.65 4.03 2.68 4.04-.03.07-.42 1.44-1.38 2.83M15.96 6.32c.68-.83 1.14-1.98 1.01-3.12-.98.04-2.17.65-2.87 1.48-.63.73-1.18 1.9-1.03 3.02 1.09.08 2.21-.55 2.89-1.38" />
            </svg>
            <span>iOS</span>
          </button>
        </div>

        {platform === 'android' ? (
          <div className={styles.panel} role="tabpanel">
            <a
              href={APK_DOWNLOAD_URL}
              className={styles.downloadButton}
              download="Aranea-Den-Connect-v1.0.2.apk"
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

            <a
              href={APK_LEGACY_URL}
              className={styles.backLink}
              download="Aranea-Den-Connect-v1.0.2-armeabi-v7a.apk"
              rel="noopener noreferrer"
            >
              Older 32-bit Android phone? Download 32-bit APK (32.0 MB)
            </a>

            <ol className={styles.steps}>
              <li>Tap <strong>Download APK</strong> above to save the installer.</li>
              <li>Open the downloaded file and allow <strong>Install unknown apps</strong> if prompted.</li>
              <li>Sign in with your Aranea Den account or Google Sign-In.</li>
              <li>If updating over an older test build fails, uninstall the previous app first.</li>
            </ol>
          </div>
        ) : (
          <div className={styles.panel} role="tabpanel">
            {IOS_RELEASE_READY ? (
              <a
                href={iosInstallHref}
                className={styles.downloadButton}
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
                <span>Install for iPhone</span>
              </a>
            ) : (
              <button
                type="button"
                className={styles.disabledButton}
                disabled
                aria-disabled="true"
              >
                <span className={styles.statusDot} aria-hidden="true" />
                <span>iOS Release Awaiting Signing</span>
              </button>
            )}

            <div className={styles.meta}>
              <span>{IOS_VERSION}</span>
              <span className={styles.dot}>·</span>
              <span>iOS 15.0+</span>
              <span className={styles.dot}>·</span>
              <span>{IOS_SIZE}</span>
            </div>

            <div className={styles.iosNotice}>
              Ad Hoc internal installation requires an Apple Developer signed IPA and
              pre-registered employee iPhone UDIDs.
            </div>

            <ol className={styles.steps}>
              <li>Share your iPhone <strong>UDID</strong> with Aranea Den administration to register your device.</li>
              <li>Once signed and activated here, open this page in <strong>Safari</strong> on your iPhone.</li>
              <li>Tap <strong>Install for iPhone</strong> and confirm the installation prompt.</li>
            </ol>
          </div>
        )}

        <Link to="/" className={styles.backLink}>
          ← Back to araneaden.com
        </Link>
      </main>
    </div>
  );
};

export default AdConnectPage;
