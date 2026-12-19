import React from 'react';
import styles from './connect.module.css';
import { ConnectAuthProvider, useConnectAuth } from './AuthContext';
import { LoginPage } from './pages/LoginPage';
import { OnboardingPage } from './pages/OnboardingPage';
import { EmployeeDashboard } from './pages/EmployeeDashboard';
import { CeoDashboard } from './pages/CeoDashboard';
import { ConnectPreloader } from './components/ConnectPreloader';

const ConnectGate: React.FC = () => {
  const { firebaseUser, role, loading, needsOnboarding, isDeactivated, logout } = useConnectAuth();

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
          Your Aranea Connect account is currently inactive. Please reach out to the CEO if you believe this is a mistake.
        </p>
        <button type="button" className={`${styles.btnDark} ${styles.btnFull}`} onClick={logout}>
          Sign out
        </button>
      </div>
    </div>
  ) : needsOnboarding ? (
    <OnboardingPage />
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
