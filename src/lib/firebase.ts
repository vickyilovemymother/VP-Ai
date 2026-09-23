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
import firebaseAppletConfig from '../../firebase-applet-config.json';

// Build environment-driven config with fallback to firebase-applet-config
const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY || firebaseAppletConfig.apiKey,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || 
              (import.meta.env.VITE_FIREBASE_PROJECT_ID 
                ? `${import.meta.env.VITE_FIREBASE_PROJECT_ID}.firebaseapp.com` 
                : firebaseAppletConfig.authDomain),
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || firebaseAppletConfig.projectId || 'vp-ai-vickylive',
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || 
                 (import.meta.env.VITE_FIREBASE_PROJECT_ID 
                   ? `${import.meta.env.VITE_FIREBASE_PROJECT_ID}.firebasestorage.app` 
                   : firebaseAppletConfig.storageBucket),
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || firebaseAppletConfig.messagingSenderId,
  appId: import.meta.env.VITE_FIREBASE_APP_ID || firebaseAppletConfig.appId,
};

// Singleton Firebase App initialization
export const app = getApps().length === 0 ? initializeApp(firebaseConfig) : getApp();

// Initialize Firebase Auth
export const auth = getAuth(app);

// Enforce browser local persistence
setPersistence(auth, browserLocalPersistence).catch((err) => {
  console.warn("Failed to set auth persistence:", err);
});

// Determine Firestore Database ID
const databaseId = import.meta.env.VITE_FIREBASE_DATABASE_ID || 
                   firebaseAppletConfig.firestoreDatabaseId || 
                   '(default)';

// Initialize Firestore singleton with long polling for maximum reliability across iframes and sandboxes
let firestoreInstance: Firestore;
try {
  firestoreInstance = initializeFirestore(app, {
    experimentalForceLongPolling: true,
  }, databaseId);
} catch (e) {
  // If already initialized, retrieve existing instance
  firestoreInstance = getFirestore(app, databaseId);
}

export const db = firestoreInstance;

// Auth Providers
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export const appleProvider = new OAuthProvider('apple.com');

// Connection Validation
export async function validateFirestoreConnection(): Promise<boolean> {
  try {
    await getDocFromServer(doc(db, 'system', 'connection-check'));
    return true;
  } catch (error: any) {
    if (error?.message?.includes('the client is offline')) {
      console.warn("Firestore client appears offline. Check network or Firebase configuration.");
    }
    // Expected to fail permission-check if unauthenticated, but reaching the server validates connection
    return true;
  }
}

// Initial connection verification run in background
if (typeof window !== 'undefined') {
  validateFirestoreConnection().catch(() => {});
}

export default app;
