import { initializeApp, getApps, getApp, FirebaseApp } from 'firebase/app';
import {
  getAuth,
  Auth,
  GoogleAuthProvider,
  EmailAuthProvider,
  setPersistence,
  browserLocalPersistence,
} from 'firebase/auth';
import { getFirestore, Firestore } from 'firebase/firestore';
import { getStorage, FirebaseStorage } from 'firebase/storage';
import { getFunctions, Functions } from 'firebase/functions';

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY || '',
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || '',
  databaseURL: import.meta.env.VITE_FIREBASE_DATABASE_URL || '',
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || '',
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || '',
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || '',
  appId: import.meta.env.VITE_FIREBASE_APP_ID || '',
  measurementId: import.meta.env.VITE_FIREBASE_MEASUREMENT_ID || '',
};

export const isConnectFirebaseConfigured = (): boolean => {
  return Boolean(firebaseConfig.apiKey && firebaseConfig.projectId && firebaseConfig.appId);
};

let connectApp: FirebaseApp | null = null;
let connectAuth: Auth | null = null;
let connectDb: Firestore | null = null;
let connectStorage: FirebaseStorage | null = null;
let connectFunctions: Functions | null = null;

if (isConnectFirebaseConfigured()) {
  try {
    connectApp = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
    connectAuth = getAuth(connectApp);
    // IMPORTANT: Aranea Den uses the named Firestore database `default` (NOT `(default)`).
    connectDb = getFirestore(connectApp, 'default');
    connectStorage = getStorage(connectApp);
    connectFunctions = getFunctions(connectApp, 'asia-south1');

    if (typeof window !== 'undefined' && connectAuth) {
      setPersistence(connectAuth, browserLocalPersistence).catch((err) => {
        console.warn('[Aranea Connect] Auth persistence warning:', err);
      });
    }
  } catch (err) {
    console.error('[Aranea Connect] Firebase initialization error:', err);
  }
}

export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export {
  connectApp,
  connectAuth,
  connectDb,
  connectStorage,
  connectFunctions,
  EmailAuthProvider,
};
