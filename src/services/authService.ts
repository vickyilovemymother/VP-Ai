import {
  signInWithPopup,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signOut,
  sendPasswordResetEmail,
  sendEmailVerification,
  updateProfile,
  onAuthStateChanged,
  User as FirebaseUser,
  NextOrObserver
} from 'firebase/auth';
import {
  doc,
  getDoc,
  setDoc,
  updateDoc,
  serverTimestamp
} from 'firebase/firestore';
import { auth, db, googleProvider, appleProvider } from '../lib/firebase';
import { UserProfile } from '../types';

/**
 * Password complexity check: >= 8 chars with uppercase, lowercase, and number
 */
export function validatePasswordStrength(password: string): string | null {
  if (!password || password.length < 8) {
    return 'Password must be at least 8 characters long.';
  }
  if (!/[A-Z]/.test(password)) {
    return 'Password must include at least one uppercase letter.';
  }
  if (!/[a-z]/.test(password)) {
    return 'Password must include at least one lowercase letter.';
  }
  if (!/[0-9]/.test(password)) {
    return 'Password must include at least one number.';
  }
  return null;
}

/**
 * Returns fresh Firebase ID token for authenticated backend API calls
 */
export async function getAuthToken(forceRefresh = false): Promise<string | null> {
  if (!auth) return null;
  const current = auth.currentUser;
  if (!current) return null;
  try {
    return await current.getIdToken(forceRefresh);
  } catch {
    return null;
  }
}

/**
 * Transforms Firebase Auth error codes into clean, human-readable user messages
 */
export function formatAuthError(error: any): string {
  const code = error?.code || '';
  const message = error?.message || String(error);
  const currentHost = typeof window !== 'undefined' ? window.location.hostname : 'this domain';

  switch (code) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Incorrect email or password. Please verify your credentials and try again.';
    case 'auth/email-already-in-use':
      return 'An account already exists with this email address. Please sign in instead.';
    case 'auth/weak-password':
      return 'Password is too weak. Use at least 8 characters with uppercase, lowercase, and numbers.';
    case 'auth/invalid-email':
      return 'Please enter a valid email address.';
    case 'auth/user-disabled':
      return 'This user account has been disabled. Please contact system support.';
    case 'auth/popup-closed-by-user':
      return 'Sign-in cancelled. The authentication popup was closed before completion.';
    case 'auth/popup-blocked':
      return 'The sign-in popup was blocked by your browser. Please allow popups for this site.';
    case 'auth/network-request-failed':
      return 'Network error: Unable to reach authentication server. Please check your internet connection.';
    case 'auth/too-many-requests':
      return 'Too many failed login attempts. Please wait a few moments before trying again.';
    case 'auth/requires-recent-login':
      return 'This sensitive operation requires a recent login. Please sign in again.';
    case 'auth/operation-not-allowed':
      return 'This sign-in provider is not enabled in Firebase Console. Please verify Authentication providers.';
    case 'auth/unauthorized-domain':
      return `Domain not authorized: "${currentHost}" is not in Firebase Console > Authentication > Settings > Authorized domains.`;
    default:
      return message || 'An unexpected authentication error occurred. Please try again.';
  }
}

/**
 * Calls server-side /api/auth/bootstrap so Admin SDK synchronizes verified roles & invitations
 */
async function syncServerClaims(fbUser: FirebaseUser): Promise<'admin' | 'user' | null> {
  try {
    const token = await fbUser.getIdToken();
    const res = await fetch('/api/auth/bootstrap', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
    });
    if (res.ok) {
      const data = await res.json();
      await fbUser.getIdToken(true); // refresh claims if updated
      return data.role === 'admin' ? 'admin' : 'user';
    }
  } catch {
    // Non-fatal if running offline
  }
  return null;
}

/**
 * Creates or synchronizes the user profile in Firestore (never assigns privileged roles/plans client-side)
 */
export async function syncUserProfile(
  fbUser: FirebaseUser,
  additionalData?: { displayName?: string; provider?: string }
): Promise<UserProfile> {
  const userRef = doc(db, 'users', fbUser.uid);
  const userSnap = await getDoc(userRef);

  const fallbackEmail =
    fbUser.email ||
    (fbUser.phoneNumber ? `${fbUser.phoneNumber.replace(/[^0-9]/g, '')}@phone.virtustudio.ai` : null);
  const resolvedDisplayName =
    additionalData?.displayName ||
    fbUser.displayName ||
    (fbUser.email ? fbUser.email.split('@')[0] : 'Studio Creator');
  const provider = additionalData?.provider || fbUser.providerData[0]?.providerId || 'email';

  if (!userSnap.exists()) {
    const newProfile: UserProfile = {
      uid: fbUser.uid,
      email: fallbackEmail,
      phoneNumber: fbUser.phoneNumber || null,
      displayName: resolvedDisplayName,
      photoURL: fbUser.photoURL || null,
      provider,
      role: 'user',
      plan: 'free',
      status: 'active',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
      lastLogin: serverTimestamp(),
      lastLoginAt: serverTimestamp(),
    };

    await setDoc(userRef, newProfile);
    const serverRole = await syncServerClaims(fbUser);
    if (serverRole === 'admin') {
      newProfile.role = 'admin';
    }
    return newProfile;
  } else {
    const existing = userSnap.data() as UserProfile;
    const updates: Partial<UserProfile> = {
      lastLogin: serverTimestamp(),
      lastLoginAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    if (fbUser.photoURL && !existing.photoURL) {
      updates.photoURL = fbUser.photoURL;
      existing.photoURL = fbUser.photoURL;
    }

    if (resolvedDisplayName && !existing.displayName) {
      updates.displayName = resolvedDisplayName;
      existing.displayName = resolvedDisplayName;
    }

    if (fbUser.phoneNumber && !existing.phoneNumber) {
      updates.phoneNumber = fbUser.phoneNumber;
      existing.phoneNumber = fbUser.phoneNumber;
    }

    await updateDoc(userRef, updates);
    const serverRole = await syncServerClaims(fbUser);
    if (serverRole) {
      existing.role = serverRole;
    }
    return { ...existing, ...updates };
  }
}

export async function getUserProfile(uid: string): Promise<UserProfile | null> {
  try {
    const userRef = doc(db, 'users', uid);
    const snap = await getDoc(userRef);
    if (snap.exists()) {
      return snap.data() as UserProfile;
    }
    return null;
  } catch (err) {
    console.warn('Could not retrieve user profile:', err);
    return null;
  }
}

function assertFirebaseReady() {
  if (!auth || !db) {
    throw new Error('Authentication service is not configured yet. Configure VITE_FIREBASE_* environment variables on your host.');
  }
}

export async function signInWithGoogle(): Promise<{ user: FirebaseUser; profile: UserProfile }> {
  assertFirebaseReady();
  try {
    const cred = await signInWithPopup(auth, googleProvider);
    const profile = await syncUserProfile(cred.user, { provider: 'google.com' });
    return { user: cred.user, profile };
  } catch (error: any) {
    throw new Error(formatAuthError(error));
  }
}

export async function signInWithApple(): Promise<{ user: FirebaseUser; profile: UserProfile }> {
  assertFirebaseReady();
  try {
    const cred = await signInWithPopup(auth, appleProvider);
    const profile = await syncUserProfile(cred.user, { provider: 'apple.com' });
    return { user: cred.user, profile };
  } catch (error: any) {
    throw new Error(formatAuthError(error));
  }
}

export async function signUpWithEmail(
  name: string,
  email: string,
  pass: string
): Promise<{ user: FirebaseUser; profile: UserProfile }> {
  assertFirebaseReady();
  const pwErr = validatePasswordStrength(pass);
  if (pwErr) {
    throw new Error(pwErr);
  }
  try {
    const cred = await createUserWithEmailAndPassword(auth, email.trim(), pass);
    if (name.trim()) {
      await updateProfile(cred.user, { displayName: name.trim() });
    }
    // Send verification email immediately on registration
    await sendEmailVerification(cred.user).catch(() => {});
    const profile = await syncUserProfile(cred.user, {
      displayName: name.trim(),
      provider: 'password',
    });
    return { user: cred.user, profile };
  } catch (error: any) {
    throw new Error(formatAuthError(error));
  }
}

export async function signInWithEmail(
  email: string,
  pass: string
): Promise<{ user: FirebaseUser; profile: UserProfile }> {
  assertFirebaseReady();
  try {
    const cred = await signInWithEmailAndPassword(auth, email.trim(), pass);
    const profile = await syncUserProfile(cred.user, { provider: 'password' });
    return { user: cred.user, profile };
  } catch (error: any) {
    throw new Error(formatAuthError(error));
  }
}

export async function resendVerificationEmail(): Promise<void> {
  if (!auth?.currentUser) throw new Error('Not signed in');
  try {
    await sendEmailVerification(auth.currentUser);
  } catch (error: any) {
    throw new Error(formatAuthError(error));
  }
}

export async function sendPasswordReset(email: string): Promise<void> {
  assertFirebaseReady();
  try {
    await sendPasswordResetEmail(auth, email.trim());
  } catch (error: any) {
    throw new Error(formatAuthError(error));
  }
}

export async function signOutUser(): Promise<void> {
  if (!auth) return;
  try {
    await signOut(auth);
  } catch (error: any) {
    throw new Error(formatAuthError(error));
  }
}

export function getCurrentUser(): FirebaseUser | null {
  return auth?.currentUser ?? null;
}

export function onAuthChange(callback: NextOrObserver<FirebaseUser | null>) {
  if (!auth) {
    if (typeof callback === 'function') {
      callback(null);
    }
    return () => {};
  }
  return onAuthStateChanged(auth, callback);
}
