import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import {
  User,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signInWithPopup,
  signOut,
  sendPasswordResetEmail,
  fetchSignInMethodsForEmail,
  linkWithCredential,
  OAuthCredential,
  GoogleAuthProvider,
  updateProfile,
} from 'firebase/auth';
import { doc, getDoc, setDoc, serverTimestamp } from 'firebase/firestore';
import { connectAuth, connectDb, googleProvider, isConnectFirebaseConfigured } from './firebase';
import { EmployeeProfile, UserAccountDoc, UserRole } from './types';

interface PendingLinkState {
  email: string;
  pendingCredential: OAuthCredential;
}

interface ConnectAuthContextValue {
  firebaseUser: User | null;
  account: UserAccountDoc | null;
  employee: EmployeeProfile | null;
  role: UserRole | null;
  loading: boolean;
  isConfigured: boolean;
  needsOnboarding: boolean;
  isPending: boolean;
  isRejected: boolean;
  isDeactivated: boolean;
  pendingLink: PendingLinkState | null;
  loginWithEmail: (email: string, password: string) => Promise<void>;
  registerEmployeeWithEmail: (email: string, password: string) => Promise<void>;
  loginWithGoogle: () => Promise<void>;
  completeAccountLink: (password: string) => Promise<void>;
  cancelAccountLink: () => void;
  sendResetEmail: (email: string) => Promise<void>;
  logout: () => Promise<void>;
  refreshProfile: () => Promise<void>;
}

const ConnectAuthContext = createContext<ConnectAuthContextValue | null>(null);

const CEO_EMAIL_ALLOWLIST = new Set(['araneaden.india@gmail.com']);

export const ConnectAuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [account, setAccount] = useState<UserAccountDoc | null>(null);
  const [employee, setEmployee] = useState<EmployeeProfile | null>(null);
  const [role, setRole] = useState<UserRole | null>(null);
  const [loading, setLoading] = useState(true);
  const [pendingLink, setPendingLink] = useState<PendingLinkState | null>(null);

  const isConfigured = isConnectFirebaseConfigured();

  const loadUserProfile = useCallback(async (user: User) => {
    if (!connectDb) {
      setLoading(false);
      return;
    }

    // 1. Inspect trusted Firebase Auth custom claims (+ CEO allowlist matching firestore.rules isCEO())
    const tokenResult = await user.getIdTokenResult(true);
    const claimRole = tokenResult.claims?.role;
    const normalizedEmail = (user.email || '').toLowerCase();
    const isClaimCeo = claimRole === 'ceo' || CEO_EMAIL_ALLOWLIST.has(normalizedEmail);
    const providers = user.providerData.map((p) => p.providerId);

    const userRef = doc(connectDb, 'users', user.uid);
    let userSnap = await getDoc(userRef);

    if (!userSnap.exists()) {
      // NEVER allow client-side self-assignment to CEO; new employees strictly start as `pending`.
      const initialRole: UserRole = isClaimCeo ? 'ceo' : 'employee';
      const newAccount: UserAccountDoc = {
        uid: user.uid,
        email: normalizedEmail,
        role: initialRole,
        fullName: user.displayName || '',
        photoURL: user.photoURL || '',
        status: isClaimCeo ? 'active' : 'pending',
        isDeleted: false,
        onboardingCompleted: isClaimCeo,
        authProviders: providers,
      };
      await setDoc(userRef, {
        ...newAccount,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
        lastLoginAt: serverTimestamp(),
      });
      userSnap = await getDoc(userRef);
    } else {
      await setDoc(
        userRef,
        {
          authProviders: providers,
          lastLoginAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      );
    }

    const userData = { uid: user.uid, ...(userSnap.data() as Omit<UserAccountDoc, 'uid'>) };
    // Authoritative role: custom claim 'ceo' takes precedence; otherwise strictly 'employee'
    const resolvedRole: UserRole = isClaimCeo ? 'ceo' : 'employee';

    setAccount({ ...userData, role: resolvedRole });
    setRole(resolvedRole);

    // 2. Load employee profile (if exists)
    const empSnap = await getDoc(doc(connectDb, 'employees', user.uid));
    if (empSnap.exists()) {
      setEmployee({ uid: user.uid, ...(empSnap.data() as Omit<EmployeeProfile, 'uid'>) });
    } else {
      setEmployee(null);
    }
  }, []);

  useEffect(() => {
    if (!isConfigured || !connectAuth) {
      setLoading(false);
      return;
    }

    const unsub = onAuthStateChanged(connectAuth, async (user) => {
      setFirebaseUser(user);
      if (!user) {
        setAccount(null);
        setEmployee(null);
        setRole(null);
        setLoading(false);
        return;
      }

      try {
        await loadUserProfile(user);
      } catch (err) {
        console.error('[Aranea Connect] Error loading user profile:', err);
      } finally {
        setLoading(false);
      }
    });

    return () => unsub();
  }, [isConfigured, loadUserProfile]);

  const refreshProfile = useCallback(async () => {
    if (connectAuth?.currentUser) {
      await loadUserProfile(connectAuth.currentUser);
    }
  }, [loadUserProfile]);

  const loginWithEmail = useCallback(async (email: string, password: string) => {
    if (!connectAuth) throw new Error('Firebase Auth is not configured.');
    await signInWithEmailAndPassword(connectAuth, email.trim().toLowerCase(), password);
  }, []);

  const registerEmployeeWithEmail = useCallback(async (email: string, password: string) => {
    if (!connectAuth) throw new Error('Firebase Auth is not configured.');
    const normalized = email.trim().toLowerCase();
    const methods = await fetchSignInMethodsForEmail(connectAuth, normalized).catch(() => [] as string[]);
    if (methods.includes('google.com') && !methods.includes('password')) {
      throw new Error(
        'This email is already registered with Google Sign-In. Please sign in with Google to avoid creating a duplicate account.'
      );
    }
    const cred = await createUserWithEmailAndPassword(connectAuth, normalized, password);
    if (cred.user && !cred.user.displayName) {
      await updateProfile(cred.user, { displayName: normalized.split('@')[0] }).catch(() => {});
    }
  }, []);

  const loginWithGoogle = useCallback(async () => {
    if (!connectAuth) throw new Error('Firebase Auth is not configured.');
    try {
      await signInWithPopup(connectAuth, googleProvider);
    } catch (err: any) {
      // Handle secure account linking when the email already exists with Email/Password
      if (err?.code === 'auth/account-exists-with-different-credential') {
        const email = err?.customData?.email;
        const pendingCredential = GoogleAuthProvider.credentialFromError(err);
        if (email && pendingCredential) {
          setPendingLink({ email, pendingCredential });
          throw new Error('ACCOUNT_LINK_REQUIRED');
        }
      }
      throw err;
    }
  }, []);

  const completeAccountLink = useCallback(
    async (password: string) => {
      if (!connectAuth || !pendingLink) return;
      const result = await signInWithEmailAndPassword(connectAuth, pendingLink.email, password);
      await linkWithCredential(result.user, pendingLink.pendingCredential);
      setPendingLink(null);
      await loadUserProfile(result.user);
    },
    [pendingLink, loadUserProfile]
  );

  const cancelAccountLink = useCallback(() => {
    setPendingLink(null);
  }, []);

  const sendResetEmail = useCallback(async (email: string) => {
    if (!connectAuth) throw new Error('Firebase Auth is not configured.');
    await sendPasswordResetEmail(connectAuth, email.trim().toLowerCase());
  }, []);

  const logout = useCallback(async () => {
    if (!connectAuth) return;
    await signOut(connectAuth);
    setAccount(null);
    setEmployee(null);
    setRole(null);
  }, []);

  const isDeactivated = Boolean(account && (account.status === 'inactive' || account.status === 'suspended' || account.status === 'deleted' || account.isDeleted));
  const isRejected = Boolean(account && account.status === 'rejected');
  const isPending = Boolean(
    account &&
      !isDeactivated &&
      !isRejected &&
      role === 'employee' &&
      account.status === 'pending'
  );
  const needsOnboarding = Boolean(
    firebaseUser &&
      account &&
      !isDeactivated &&
      !isRejected &&
      role === 'employee' &&
      !(employee?.onboardingCompleted || account.onboardingCompleted)
  );

  return (
    <ConnectAuthContext.Provider
      value={{
        firebaseUser,
        account,
        employee,
        role,
        loading,
        isConfigured,
        needsOnboarding,
        isPending,
        isRejected,
        isDeactivated,
        pendingLink,
        loginWithEmail,
        registerEmployeeWithEmail,
        loginWithGoogle,
        completeAccountLink,
        cancelAccountLink,
        sendResetEmail,
        logout,
        refreshProfile,
      }}
    >
      {children}
    </ConnectAuthContext.Provider>
  );
};

export function useConnectAuth(): ConnectAuthContextValue {
  const ctx = useContext(ConnectAuthContext);
  if (!ctx) throw new Error('useConnectAuth must be used inside ConnectAuthProvider.');
  return ctx;
}
