import React, { useState, useRef } from 'react';
import styles from '../connect.module.css';
import { useConnectAuth } from '../AuthContext';
import { useConnectTheme } from '../theme';
import { completeEmployeeOnboarding } from '../dataService';
import { uploadAttachment } from '../uploads';
import { IconUpload } from '../components/Icons';

export const OnboardingPage: React.FC = () => {
  const { firebaseUser, employee, refreshProfile, logout } = useConnectAuth();
  const isGoogleUser = Boolean(firebaseUser?.providerData.some((p) => p.providerId === 'google.com'));

  const [step, setStep] = useState<1 | 2>(1);
  const [fullName, setFullName] = useState(employee?.fullName || firebaseUser?.displayName || '');
  const [age, setAge] = useState(employee?.age ? String(employee.age) : '');
  const [gender, setGender] = useState(employee?.gender || '');
  const [mobile, setMobile] = useState(employee?.mobile || '');
  const [photoURL, setPhotoURL] = useState(employee?.photoURL || (isGoogleUser ? firebaseUser?.photoURL || '' : ''));
  const [uploadProgress, setUploadProgress] = useState<number | null>(null);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const fileRef = useRef<HTMLInputElement | null>(null);

  const handleStep1Next = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const numAge = Number(age);
    if (!fullName.trim()) {
      setError('Please enter your full name.');
      return;
    }
    if (!Number.isInteger(numAge) || numAge < 16 || numAge > 100) {
      setError('Please enter a valid age (16–100).');
      return;
    }
    if (!gender) {
      setError('Please select your gender.');
      return;
    }
    const cleanDigits = mobile.replace(/\D/g, '');
    if (cleanDigits.length < 10) {
      setError('Please enter a valid mobile number (at least 10 digits) for salary/UPI records.');
      return;
    }
    setStep(2);
  };

  const handlePhotoSelect = async (file: File | undefined) => {
    if (!file || !firebaseUser) return;
    if (!file.type.startsWith('image/')) {
      setError('Please choose an image file (JPG, PNG, or WebP).');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setError('Profile picture must be under 5 MB.');
      return;
    }
    setError('');
    setUploading(true);
    setUploadProgress(0);
    try {
      const uploaded = await uploadAttachment({
        file,
        folder: `aranea-connect/avatars/${firebaseUser.uid}`,
        storagePath: `connect/avatars/${firebaseUser.uid}`,
        onProgress: (pct) => setUploadProgress(pct),
      });
      setPhotoURL(uploaded.url);
    } catch (err: any) {
      setError(err?.message || 'Failed to upload profile image.');
    } finally {
      setUploading(false);
    }
  };

  const handleFinish = async () => {
    if (!firebaseUser) return;
    setError('');
    setSaving(true);
    try {
      await completeEmployeeOnboarding({
        uid: firebaseUser.uid,
        email: firebaseUser.email || '',
        fullName,
        age: Number(age),
        gender,
        mobile,
        photoURL,
        existingEmployeeId: employee?.employeeId,
      });
      await refreshProfile();
    } catch (err: any) {
      setError(err?.message || 'Could not complete onboarding. Please try again.');
    } finally {
      setSaving(false);
    }
  };

  const initials = (fullName || firebaseUser?.email || 'U')
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join('');

  const [theme] = useConnectTheme();
  return (
    <div className={styles.authShell} data-theme={theme}>
      <div className={`${styles.authCardClean} ${styles.onboardingCard}`} style={{ background: 'var(--c-surface)', border: '1px solid var(--c-border)', borderRadius: 20, padding: 24 }}>
        <div className={styles.authLogoRow} style={{ justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
            <img src="/ad-connect-logo.png" alt="Aranea Den" style={{ height: 24, width: 'auto', objectFit: 'contain' }} />
            <div className={styles.adBrandTopSub}>First-Time Setup · Step {step} of 2</div>
          </div>
          <button type="button" className={styles.btnGhost} onClick={logout}>
            Sign out
          </button>
        </div>

        <div className={styles.stepBar}>
          <div className={`${styles.stepSegment} ${styles.stepSegmentActive}`} />
          <div className={`${styles.stepSegment} ${step === 2 ? styles.stepSegmentActive : ''}`} />
        </div>

        {error && <div className={`${styles.alert} ${styles.alertError}`} style={{ marginBottom: 16 }}>{error}</div>}

        {step === 1 ? (
          <form onSubmit={handleStep1Next} className={styles.formStack}>
            <div>
              <h1 className={styles.authHeading}>Complete your profile</h1>
              <p className={styles.authSub}>We only need four quick details to generate your Employee ID and set up your workspace.</p>
            </div>

            <div className={styles.field}>
              <label className={styles.label}>
                Full name <span className={styles.requiredMark}>*</span>
              </label>
              <input
                className={styles.input}
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="e.g. Karthik Sundaram"
                required
              />
            </div>

            <div className={styles.formGrid2}>
              <div className={styles.field}>
                <label className={styles.label}>
                  Age <span className={styles.requiredMark}>*</span>
                </label>
                <input
                  type="number"
                  min={16}
                  max={100}
                  className={styles.input}
                  value={age}
                  onChange={(e) => setAge(e.target.value)}
                  placeholder="24"
                  required
                />
              </div>

              <div className={styles.field}>
                <label className={styles.label}>
                  Gender <span className={styles.requiredMark}>*</span>
                </label>
                <select className={styles.select} value={gender} onChange={(e) => setGender(e.target.value)} required>
                  <option value="">Select gender</option>
                  <option value="Male">Male</option>
                  <option value="Female">Female</option>
                  <option value="Non-binary">Non-binary</option>
                  <option value="Prefer not to say">Prefer not to say</option>
                </select>
              </div>
            </div>

            <div className={styles.field}>
              <label className={styles.label}>
                Mobile number <span className={styles.requiredMark}>*</span>
              </label>
              <input
                type="tel"
                className={styles.input}
                value={mobile}
                onChange={(e) => setMobile(e.target.value)}
                placeholder="+91 98765 43210"
                required
              />
              <span className={styles.helperText}>Stored securely for future salary and UPI operations.</span>
            </div>

            <button type="submit" className={`${styles.btnPrimary} ${styles.btnFull}`} style={{ marginTop: 6 }}>
              Continue to profile picture
            </button>
          </form>
        ) : (
          <div className={styles.formStack}>
            <div>
              <h1 className={styles.authHeading}>Add a profile picture</h1>
              <p className={styles.authSub}>
                {isGoogleUser && firebaseUser?.photoURL
                  ? 'We imported your Google profile photo. You can keep it or upload a new one anytime.'
                  : 'Upload a clear headshot so your team can recognize you. You can change it later from your profile.'}
              </p>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 16, padding: '16px 0' }}>
              {photoURL ? (
                <img
                  src={photoURL}
                  alt={fullName}
                  className={`${styles.avatar} ${styles.avatarLg}`}
                  style={{ width: 96, height: 96 }}
                />
              ) : (
                <div className={`${styles.avatar} ${styles.avatarLg}`} style={{ width: 96, height: 96, fontSize: 28 }}>
                  {initials}
                </div>
              )}

              <input
                ref={fileRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                style={{ display: 'none' }}
                onChange={(e) => handlePhotoSelect(e.target.files?.[0])}
              />

              <button
                type="button"
                className={styles.btnSecondary}
                disabled={uploading}
                onClick={() => fileRef.current?.click()}
              >
                <IconUpload size={15} /> {uploading ? `Uploading ${uploadProgress ?? 0}%...` : photoURL ? 'Change picture' : 'Upload picture'}
              </button>

              {uploading && uploadProgress !== null && (
                <div style={{ width: '100%', maxWidth: 260 }}>
                  <div className={styles.progressTrack}>
                    <div className={styles.progressFill} style={{ width: `${uploadProgress}%` }} />
                  </div>
                </div>
              )}
            </div>

            <div className={styles.formGrid2}>
              <button type="button" className={styles.btnSecondary} onClick={() => setStep(1)} disabled={saving || uploading}>
                Back
              </button>
              <button type="button" className={styles.btnPrimary} onClick={handleFinish} disabled={saving || uploading}>
                {saving ? 'Setting up workspace...' : 'Finish & Enter Connect'}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
