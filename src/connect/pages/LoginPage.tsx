import React, { useState } from 'react';
import styles from '../connect.module.css';
import { useConnectAuth } from '../AuthContext';
import { useConnectTheme } from '../theme';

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

  const [theme, toggleTheme] = useConnectTheme();
  const [mode, setMode] = useState<AuthMode>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [obscure, setObscure] = useState(true);
  const [linkPassword, setLinkPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setInfo('');
    if (!email.trim()) {
      setError('Please enter your work email address.');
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
        setInfo('If this email is registered with Aranea Den Connect, a recovery link has been sent. Please check Spam/Promotions too.');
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
        setInfo('An account already exists for this email. Confirm your password once to link Google Sign-In.');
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
    <div className={styles.authShell} data-theme={theme}>
      <button
        type="button"
        className={`${styles.adHeaderBtn} ${styles.authThemeCorner}`}
        onClick={toggleTheme}
        aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
        title={theme === 'dark' ? 'Light theme' : 'Dark theme'}
      >
        {theme === 'dark' ? (
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="12" cy="12" r="4" />
            <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41" />
          </svg>
        ) : (
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
          </svg>
        )}
      </button>

      <div className={styles.authCardClean}>
        <img src="/ad-connect-logo.png" alt="Aranea Den" className={styles.authBrandLogo} />
        <div className={styles.authConnectRow}>
          <span className={styles.authConnectLineLeft} />
          <span className={styles.authConnectText}>CONNECT</span>
          <span className={styles.authConnectLineRight} />
        </div>

        {!isConfigured && (
          <div className={`${styles.alert} ${styles.alertWarning}`} style={{ marginBottom: 16 }}>
            Firebase environment variables are missing. Please check Vercel config.
          </div>
        )}

        {pendingLink ? (
          <form onSubmit={handleLinkSubmit} className={styles.formStack}>
            <div>
              <h1 className={styles.authHeading} style={{ color: 'var(--c-text)' }}>Link account</h1>
              <p className={styles.authSub}>
                <strong>{pendingLink.email}</strong> already uses email & password. Verify your password once to link Google Sign-In.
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
            <button type="submit" className={`${styles.btnPrimary} ${styles.btnFull}`} style={{ minHeight: 52 }} disabled={busy}>
              {busy ? 'Linking...' : 'Verify & Link Google'}
            </button>
            <button type="button" className={`${styles.authGoogleBtn}`} onClick={cancelAccountLink}>
              Cancel
            </button>
          </form>
        ) : (
          <>
            <h1 className={styles.authHeading} style={{ color: 'var(--c-text)', fontSize: 28, fontWeight: 700, letterSpacing: '-0.02em' }}>
              {mode === 'login' && 'Welcome back'}
              {mode === 'register' && 'Join Aranea Den'}
              {mode === 'reset' && 'Reset password'}
            </h1>
            <p className={styles.authSub} style={{ marginBottom: 22 }}>
              {mode === 'login' && 'Access your workspace'}
              {mode === 'register' && 'Create your employee workspace account.'}
              {mode === 'reset' && 'We will send a recovery link to your email.'}
            </p>

            {error && <div className={`${styles.alert} ${styles.alertError}`} style={{ marginBottom: 14 }}>{error}</div>}
            {info && <div className={`${styles.alert} ${styles.alertSuccess}`} style={{ marginBottom: 14 }}>{info}</div>}

            <form onSubmit={handleSubmit} className={styles.formStack}>
              <div className={styles.field}>
                <label className={styles.label}>Work email</label>
                <input
                  type="email"
                  className={styles.input}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@araneaden.com"
                  autoComplete="email"
                  style={{ minHeight: 50 }}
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
                        style={{ padding: '2px 4px', fontSize: 12.5, color: '#df2531', fontWeight: 600 }}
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
                  <div className={styles.authInputWrap}>
                    <input
                      type={obscure ? 'password' : 'text'}
                      className={styles.input}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Password"
                      autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                      style={{ minHeight: 50, paddingRight: 44 }}
                      required
                    />
                    <button
                      type="button"
                      className={styles.authEyeBtn}
                      onClick={() => setObscure((v) => !v)}
                      aria-label={obscure ? 'Show password' : 'Hide password'}
                    >
                      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        {obscure ? (
                          <>
                            <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
                            <circle cx="12" cy="12" r="3" />
                          </>
                        ) : (
                          <>
                            <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94" />
                            <path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19" />
                            <line x1="1" y1="1" x2="23" y2="23" />
                          </>
                        )}
                      </svg>
                    </button>
                  </div>
                </div>
              )}

              <button
                type="submit"
                className={`${styles.btnPrimary} ${styles.btnFull}`}
                style={{ minHeight: 52, fontSize: 15 }}
                disabled={busy || !isConfigured}
              >
                {busy
                  ? 'Please wait...'
                  : mode === 'login'
                    ? 'Sign In →'
                    : mode === 'register'
                      ? 'Create Account →'
                      : 'Send Reset Link →'}
              </button>
            </form>

            {mode !== 'reset' && (
              <>
                <div className={styles.divider} style={{ color: 'var(--c-text-muted)', margin: '18px 0' }}>or</div>
                <button
                  type="button"
                  className={styles.authGoogleBtn}
                  disabled={busy || !isConfigured}
                  onClick={handleGoogle}
                >
                  <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
                    <path fill="#4285F4" d="M23.52 12.27c0-.85-.08-1.68-.22-2.48H12v4.69h6.46a5.52 5.52 0 0 1-2.4 3.62v3h3.88c2.27-2.09 3.58-5.17 3.58-8.83z" />
                    <path fill="#34A853" d="M12 24c3.24 0 5.95-1.07 7.94-2.9l-3.88-3c-1.07.72-2.45 1.15-4.06 1.15-3.12 0-5.77-2.11-6.71-4.95H1.28v3.11A12 12 0 0 0 12 24z" />
                    <path fill="#FBBC05" d="M5.29 14.3a7.2 7.2 0 0 1 0-4.6V6.59H1.28a12 12 0 0 0 0 10.82l4.01-3.11z" />
                    <path fill="#EA4335" d="M12 4.75c1.76 0 3.34.61 4.58 1.8l3.44-3.44A11.97 11.97 0 0 0 12 0 12 12 0 0 0 1.28 6.59l4.01 3.11c.94-2.84 3.59-4.95 6.71-4.95z" />
                  </svg>
                  Continue with Google
                </button>
              </>
            )}

            <div style={{ marginTop: 22, textAlign: 'center', fontSize: 13.5, color: 'var(--c-text-muted)' }}>
              {mode === 'login' ? (
                <>
                  New employee?{' '}
                  <button
                    type="button"
                    className={styles.btnGhost}
                    style={{ color: '#df2531', fontWeight: 700, padding: '2px 4px' }}
                    onClick={() => {
                      setMode('register');
                      setError('');
                      setInfo('');
                    }}
                  >
                    Create account
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  className={styles.btnGhost}
                  style={{ color: 'var(--c-text)', fontWeight: 700, padding: '2px 4px' }}
                  onClick={() => {
                    setMode('login');
                    setError('');
                    setInfo('');
                  }}
                >
                  ← Back to Sign In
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
  if (code === 'auth/invalid-credential' || code === 'auth/wrong-password' || code === 'auth/user-not-found') {
    return 'Incorrect email or password.';
  }
  if (code === 'auth/email-already-in-use') return 'An account with this email already exists.';
  if (code === 'auth/weak-password') return 'Password must be at least 6 characters.';
  if (code === 'auth/popup-closed-by-user') return 'Google sign-in was cancelled.';
  return err?.message || 'Authentication failed. Please try again.';
}
