import React, { useEffect } from 'react';
import styles from './connect.module.css';
import { ConnectAuthProvider, useConnectAuth } from './AuthContext';
import { LoginPage } from './pages/LoginPage';
import { OnboardingPage } from './pages/OnboardingPage';
import { EmployeeDashboard } from './pages/EmployeeDashboard';
import { CeoDashboard } from './pages/CeoDashboard';
import { ConnectPreloader } from './components/ConnectPreloader';

const ConnectGate: React.FC = () => {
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
    <div className={styles.authShell}>
      <div className={styles.authCard} style={{ textAlign: 'center' }}>
        <h1 className={styles.authHeading}>Account Deactivated</h1>
        <p className={styles.authSub}>
          Your AD Connect account is currently inactive. Please reach out to the CEO if you believe this is a mistake.
        </p>
        <button type="button" className={`${styles.btnDark} ${styles.btnFull}`} onClick={logout}>
          Sign out
        </button>
      </div>
    </div>
  ) : isRejected ? (
    <div className={styles.authShell}>
      <div className={styles.authCard} style={{ textAlign: 'center' }}>
        <h1 className={styles.authHeading}>Verification Declined</h1>
        <p className={styles.authSub}>
          Your AD Connect account request was not approved. Please contact Aranea Den administration.
        </p>
        <button type="button" className={`${styles.btnDark} ${styles.btnFull}`} onClick={logout}>
          Sign out
        </button>
      </div>
    </div>
  ) : needsOnboarding ? (
    <OnboardingPage />
  ) : isPending ? (
    <div className={styles.authShell}>
      <div className={styles.authCard} style={{ textAlign: 'center' }}>
        <img
          src="/ad-connect-logo.png"
          alt="Aranea Den"
          style={{ width: 170, height: 'auto', margin: '0 auto 14px', display: 'block' }}
        />
        <h1 className={styles.authHeading}>Awaiting Verification</h1>
        <p className={styles.authSub}>
          Your AD Connect account details have been submitted. The Aranea Den administration team will verify and activate your account shortly.
        </p>
        <button type="button" className={`${styles.btnDark} ${styles.btnFull}`} onClick={logout}>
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
