import React, { useState } from 'react';
import styles from '../connect.module.css';
import { useConnectAuth } from '../AuthContext';

type AuthMode = 'login' | 'register' | 'reset';

export const LoginPage: React.FC = () => {
  const {
    loginWithEmail,
    registerEmployeeWithEmail,
    loginWithGoogle,
    completeAccountLink,
    cancelAccountLink,
    sendResetEmail,
    pendingLink,
    isConfigured,
  } = useConnectAuth();

  const [mode, setMode] = useState<AuthMode>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [linkPassword, setLinkPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setInfo('');
    if (!email.trim()) {
      setError('Please enter your email address.');
      return;
    }

    setBusy(true);
    try {
      if (mode === 'login') {
        await loginWithEmail(email, password);
      } else if (mode === 'register') {
        if (password.length < 6) {
          throw new Error('Password must be at least 6 characters.');
        }
        await registerEmployeeWithEmail(email, password);
      } else {
        await sendResetEmail(email);
        setInfo('Password reset link sent. Please check your email inbox.');
      }
    } catch (err: any) {
      setError(formatAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleGoogle = async () => {
    setError('');
    setInfo('');
    setBusy(true);
    try {
      await loginWithGoogle();
    } catch (err: any) {
      if (err?.message === 'ACCOUNT_LINK_REQUIRED') {
        setInfo('An account with this email already exists. Enter your password to securely link Google Sign-In.');
      } else {
        setError(formatAuthError(err));
      }
    } finally {
      setBusy(false);
    }
  };

  const handleLinkSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      await completeAccountLink(linkPassword);
      setLinkPassword('');
    } catch (err: any) {
      setError(formatAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={styles.authShell}>
      <div className={styles.authCard}>
        <div className={styles.authLogoRow}>
          <span className={styles.brandMark}>
            A<span className={styles.brandMarkAccent}>D</span>
          </span>
          <div>
            <div className={styles.brandTitle}>Aranea Connect</div>
            <div className={styles.brandSub}>Unified Team Portal</div>
          </div>
        </div>

        {!isConfigured && (
          <div className={`${styles.alert} ${styles.alertWarning}`} style={{ marginBottom: 18 }}>
            Firebase environment variables are missing. Please check <code>VITE_FIREBASE_*</code> in <code>.env.local</code>.
          </div>
        )}

        {pendingLink ? (
          <form onSubmit={handleLinkSubmit} className={styles.formStack}>
            <div>
              <h1 className={styles.authHeading}>Link your account</h1>
              <p className={styles.authSub}>
                <strong>{pendingLink.email}</strong> already uses email & password sign-in. Confirm your password once to link Google Sign-In to the same profile.
              </p>
            </div>
            {error && <div className={`${styles.alert} ${styles.alertError}`}>{error}</div>}
            <div className={styles.field}>
              <label className={styles.label}>Existing Password</label>
              <input
                type="password"
                className={styles.input}
                value={linkPassword}
                onChange={(e) => setLinkPassword(e.target.value)}
                placeholder="Enter your password"
                required
                autoFocus
              />
            </div>
            <button type="submit" className={`${styles.btnPrimary} ${styles.btnFull}`} disabled={busy}>
              {busy ? 'Linking...' : 'Verify & Link Google'}
            </button>
            <button type="button" className={`${styles.btnSecondary} ${styles.btnFull}`} onClick={cancelAccountLink}>
              Cancel
            </button>
          </form>
        ) : (
          <>
            <h1 className={styles.authHeading}>
              {mode === 'login' && 'Sign in to Connect'}
              {mode === 'register' && 'Create employee account'}
              {mode === 'reset' && 'Reset your password'}
            </h1>
            <p className={styles.authSub}>
              {mode === 'login' && 'One workspace for leadership and team members. Your role is detected automatically.'}
              {mode === 'register' && 'New accounts are created as Employees. CEO access is provisioned securely.'}
              {mode === 'reset' && 'Enter your work email and we will send you a password reset link.'}
            </p>

            {error && <div className={`${styles.alert} ${styles.alertError}`} style={{ marginBottom: 14 }}>{error}</div>}
            {info && <div className={`${styles.alert} ${styles.alertSuccess}`} style={{ marginBottom: 14 }}>{info}</div>}

            <form onSubmit={handleSubmit} className={styles.formStack}>
              <div className={styles.field}>
                <label className={styles.label}>Email address</label>
                <input
                  type="email"
                  className={styles.input}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@araneaden.com"
                  autoComplete="email"
                  required
                />
              </div>

              {mode !== 'reset' && (
                <div className={styles.field}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <label className={styles.label}>Password</label>
                    {mode === 'login' && (
                      <button
                        type="button"
                        className={styles.btnGhost}
                        style={{ padding: '2px 4px', fontSize: 12 }}
                        onClick={() => {
                          setMode('reset');
                          setError('');
                          setInfo('');
                        }}
                      >
                        Forgot password?
                      </button>
                    )}
                  </div>
                  <input
                    type="password"
                    className={styles.input}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter your password"
                    autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                    required
                  />
                </div>
              )}

              <button type="submit" className={`${styles.btnPrimary} ${styles.btnFull}`} disabled={busy || !isConfigured}>
                {busy
                  ? 'Please wait...'
                  : mode === 'login'
                    ? 'Sign in'
                    : mode === 'register'
                      ? 'Create account'
                      : 'Send reset link'}
              </button>
            </form>

            {mode !== 'reset' && (
              <>
                <div className={styles.divider}>or continue with</div>
                <button
                  type="button"
                  className={`${styles.btnSecondary} ${styles.btnFull}`}
                  disabled={busy || !isConfigured}
                  onClick={handleGoogle}
                >
                  <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true">
                    <path fill="#4285F4" d="M23.52 12.27c0-.85-.08-1.68-.22-2.48H12v4.69h6.46a5.52 5.52 0 0 1-2.4 3.62v3h3.88c2.27-2.09 3.58-5.17 3.58-8.83z" />
                    <path fill="#34A853" d="M12 24c3.24 0 5.95-1.07 7.94-2.9l-3.88-3c-1.07.72-2.45 1.15-4.06 1.15-3.12 0-5.77-2.11-6.71-4.95H1.28v3.11A12 12 0 0 0 12 24z" />
                    <path fill="#FBBC05" d="M5.29 14.3a7.2 7.2 0 0 1 0-4.6V6.59H1.28a12 12 0 0 0 0 10.82l4.01-3.11z" />
                    <path fill="#EA4335" d="M12 4.75c1.76 0 3.34.61 4.58 1.8l3.44-3.44A11.97 11.97 0 0 0 12 0 12 12 0 0 0 1.28 6.59l4.01 3.11c.94-2.84 3.59-4.95 6.71-4.95z" />
                  </svg>
                  Continue with Google
                </button>
              </>
            )}

            <div style={{ marginTop: 22, textAlign: 'center', fontSize: 13, color: '#52525b' }}>
              {mode === 'login' && (
                <>
                  First time here?{' '}
                  <button
                    type="button"
                    className={styles.btnGhost}
                    style={{ color: '#c81e24', fontWeight: 600, padding: '2px 4px' }}
                    onClick={() => {
                      setMode('register');
                      setError('');
                      setInfo('');
                    }}
                  >
                    Create employee account
                  </button>
                </>
              )}
              {(mode === 'register' || mode === 'reset') && (
                <button
                  type="button"
                  className={styles.btnGhost}
                  style={{ color: '#0b0b0c', fontWeight: 600, padding: '2px 4px' }}
                  onClick={() => {
                    setMode('login');
                    setError('');
                    setInfo('');
                  }}
                >
                  Back to sign in
                </button>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
};

function formatAuthError(err: any): string {
  const code = err?.code || '';
  switch (code) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Invalid email or password. Please try again.';
    case 'auth/email-already-in-use':
      return 'An account with this email already exists. Please sign in instead.';
    case 'auth/weak-password':
      return 'Password should be at least 6 characters long.';
    case 'auth/too-many-requests':
      return 'Too many attempts. Please wait a few minutes and try again.';
    case 'auth/popup-closed-by-user':
      return 'Google Sign-In popup was closed before completing.';
    case 'auth/user-disabled':
      return 'This account has been deactivated. Please contact the CEO.';
    default:
      return err?.message || 'Authentication failed. Please try again.';
  }
}
