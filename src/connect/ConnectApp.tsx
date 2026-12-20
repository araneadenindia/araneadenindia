import React, { useEffect } from 'react';
import styles from './connect.module.css';
import { ConnectAuthProvider, useConnectAuth } from './AuthContext';
import { LoginPage } from './pages/LoginPage';
import { OnboardingPage } from './pages/OnboardingPage';
import { EmployeeDashboard } from './pages/EmployeeDashboard';
import { CeoDashboard } from './pages/CeoDashboard';
import { ConnectPreloader } from './components/ConnectPreloader';
import { useConnectTheme } from './theme';

const ConnectGate: React.FC = () => {
  const [theme] = useConnectTheme();
  const {
    firebaseUser,
    role,
    loading,
    needsOnboarding,
    isPending,
    isRejected,
    isDeactivated,
    logout,
  } = useConnectAuth();

  // Register lightweight service worker strictly under /connect for iPhone/Android PWA installability
  useEffect(() => {
    if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return;
    navigator.serviceWorker
      .register('/connect-sw.js', { scope: '/connect' })
      .catch(() => {});
  }, []);

  if (loading) {
    return <ConnectPreloader ready={false} />;
  }

  const content = !firebaseUser ? (
    <LoginPage />
  ) : isDeactivated ? (
    <div className={styles.authShell} data-theme={theme}>
      <div className={styles.authCardClean} style={{ textAlign: 'center' }}>
        <img
          src="/ad-connect-logo.png"
          alt="Aranea Den"
          className={styles.authBrandLogo}
          style={{ width: 170, marginBottom: 18 }}
        />
        <h1 className={styles.authHeading} style={{ color: 'var(--c-text)' }}>Account Deactivated</h1>
        <p className={styles.authSub}>
          Your AD Connect account is currently inactive. Please reach out to the CEO if you believe this is a mistake.
        </p>
        <button type="button" className={`${styles.btnPrimary} ${styles.btnFull}`} style={{ minHeight: 50, marginTop: 18 }} onClick={logout}>
          Sign out
        </button>
      </div>
    </div>
  ) : isRejected ? (
    <div className={styles.authShell} data-theme={theme}>
      <div className={styles.authCardClean} style={{ textAlign: 'center' }}>
        <img
          src="/ad-connect-logo.png"
          alt="Aranea Den"
          className={styles.authBrandLogo}
          style={{ width: 170, marginBottom: 18 }}
        />
        <h1 className={styles.authHeading} style={{ color: 'var(--c-text)' }}>Verification Declined</h1>
        <p className={styles.authSub}>
          Your AD Connect account request was not approved. Please contact Aranea Den administration.
        </p>
        <button type="button" className={`${styles.btnPrimary} ${styles.btnFull}`} style={{ minHeight: 50, marginTop: 18 }} onClick={logout}>
          Sign out
        </button>
      </div>
    </div>
  ) : needsOnboarding ? (
    <OnboardingPage />
  ) : isPending ? (
    <div className={styles.authShell} data-theme={theme}>
      <div className={styles.authCardClean} style={{ textAlign: 'center' }}>
        <img
          src="/ad-connect-logo.png"
          alt="Aranea Den"
          className={styles.authBrandLogo}
          style={{ width: 170, marginBottom: 18 }}
        />
        <h1 className={styles.authHeading} style={{ color: 'var(--c-text)' }}>Awaiting Verification</h1>
        <p className={styles.authSub}>
          Your AD Connect account details have been submitted. The Aranea Den administration team will verify and activate your account shortly.
        </p>
        <button type="button" className={`${styles.btnPrimary} ${styles.btnFull}`} style={{ minHeight: 50, marginTop: 18 }} onClick={logout}>
          Sign out
        </button>
      </div>
    </div>
  ) : role === 'ceo' ? (
    <CeoDashboard />
  ) : (
    <EmployeeDashboard />
  );

  return (
    <>
      <ConnectPreloader ready={true} />
      {content}
    </>
  );
};

export const ConnectApp: React.FC = () => {
  return (
    <ConnectAuthProvider>
      <ConnectGate />
    </ConnectAuthProvider>
  );
};

export default ConnectApp;
