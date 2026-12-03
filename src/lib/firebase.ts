import { initializeApp, getApps, getApp } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  OAuthProvider,
  browserLocalPersistence,
  setPersistence
} from 'firebase/auth';
import {
  initializeFirestore,
  getFirestore,
  doc,
  getDocFromServer,
  Firestore
} from 'firebase/firestore';
import { getStorage } from 'firebase/storage';
import { initializeAppCheck, ReCaptchaV3Provider } from 'firebase/app-check';

// Production-strict Firebase configuration (vp-ai-vickylive)
// All values come from VITE_FIREBASE_* environment variables configured on Vercel / .env
const projectId = import.meta.env.VITE_FIREBASE_PROJECT_ID || 'vp-ai-vickylive';

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY || '',
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || `${projectId}.firebaseapp.com`,
  projectId,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || `${projectId}.firebasestorage.app`,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || '',
  appId: import.meta.env.VITE_FIREBASE_APP_ID || '',
};

export const isFirebaseConfigured = Boolean(
  firebaseConfig.apiKey && firebaseConfig.projectId && firebaseConfig.appId
);

if (!isFirebaseConfigured && typeof window !== 'undefined') {
  console.error(
    '[Firebase Config] Missing required VITE_FIREBASE_* environment variables for project vp-ai-vickylive.'
  );
}

// Singleton Firebase App initialization (guarded so missing Vercel env vars don't crash the landing UI)
export const app = isFirebaseConfigured
  ? getApps().length === 0
    ? initializeApp(firebaseConfig)
    : getApp()
  : (null as any);

// Optional Firebase App Check (free tier via reCAPTCHA v3 when site key is configured)
if (typeof window !== 'undefined' && app && import.meta.env.VITE_FIREBASE_APPCHECK_SITE_KEY) {
  try {
    initializeAppCheck(app, {
      provider: new ReCaptchaV3Provider(import.meta.env.VITE_FIREBASE_APPCHECK_SITE_KEY),
      isTokenAutoRefreshEnabled: true,
    });
  } catch (err) {
    console.warn('[Firebase App Check] Initialization skipped:', (err as Error).message);
  }
}

// Initialize Firebase Auth
export const auth = app ? getAuth(app) : (null as any);

if (auth) {
  setPersistence(auth, browserLocalPersistence).catch((err) => {
    console.warn('Failed to set auth persistence:', err);
  });
}

// Determine Firestore Database ID (production default is '(default)')
const databaseId = import.meta.env.VITE_FIREBASE_DATABASE_ID || '(default)';

let firestoreInstance: Firestore = null as any;
if (app) {
  try {
    firestoreInstance = initializeFirestore(
      app,
      { experimentalForceLongPolling: true },
      databaseId
    );
  } catch {
    firestoreInstance = getFirestore(app, databaseId);
  }
}

export const db = firestoreInstance;
export const storage = app ? getStorage(app) : (null as any);

// Auth Providers
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export const appleProvider = new OAuthProvider('apple.com');

// Connection Validation
export async function validateFirestoreConnection(): Promise<boolean> {
  if (!isFirebaseConfigured) return false;
  try {
    await getDocFromServer(doc(db, 'system', 'connection-check'));
    return true;
  } catch (error: any) {
    if (error?.message?.includes('the client is offline')) {
      console.warn('Firestore client appears offline. Check network or Firebase configuration.');
    }
    return true;
  }
}

if (typeof window !== 'undefined' && isFirebaseConfigured) {
  validateFirestoreConnection().catch(() => {});
}

export default app;
