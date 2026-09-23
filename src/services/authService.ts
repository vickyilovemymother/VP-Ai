import {
  signInWithPopup,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signOut,
  sendPasswordResetEmail,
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

export const ADMIN_EMAILS = [
  'vicky.vignesh1020@gmail.com',
  'vigneshwaranp@avataar.ai'
];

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
      return 'Password is too weak. Please use at least 6 characters with a combination of letters and numbers.';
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
      return 'This sensitive operation requires a recent login. Please log in again.';
    case 'auth/operation-not-allowed':
      return 'This sign-in provider is not enabled in Firebase Console. Please verify Authentication providers.';
    case 'auth/unauthorized-domain':
      return `Domain not authorized: "${currentHost}" is not in Firebase Console > Authentication > Settings > Authorized domains.`;
    default:
      return message || 'An unexpected authentication error occurred. Please try again.';
  }
}

/**
 * Creates or synchronizes the user profile in Firestore
 */
export async function syncUserProfile(
  fbUser: FirebaseUser, 
  additionalData?: { displayName?: string; provider?: string }
): Promise<UserProfile> {
  const userRef = doc(db, 'users', fbUser.uid);
  const userSnap = await getDoc(userRef);

  const isAdminUser = fbUser.email ? ADMIN_EMAILS.includes(fbUser.email.toLowerCase()) : false;
  const fallbackEmail = fbUser.email || (fbUser.phoneNumber ? `${fbUser.phoneNumber.replace(/[^0-9]/g, '')}@phone.vp-ai.com` : null);
  const resolvedDisplayName = additionalData?.displayName || fbUser.displayName || (fbUser.email ? fbUser.email.split('@')[0] : 'VP-Ai Creator');
  const provider = additionalData?.provider || fbUser.providerData[0]?.providerId || 'email';

  if (!userSnap.exists()) {
    const newProfile: UserProfile = {
      uid: fbUser.uid,
      email: fallbackEmail,
      phoneNumber: fbUser.phoneNumber || null,
      displayName: resolvedDisplayName,
      photoURL: fbUser.photoURL || null,
      provider: provider,
      role: isAdminUser ? 'admin' : 'user',
      plan: 'free',
      status: 'active',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
      lastLogin: serverTimestamp(),
      lastLoginAt: serverTimestamp()
    };

    await setDoc(userRef, newProfile);
    return newProfile;
  } else {
    const existing = userSnap.data() as UserProfile;
    const updates: Partial<UserProfile> = {
      lastLogin: serverTimestamp(),
      lastLoginAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    };

    // Promote designated super-admins automatically
    if (isAdminUser && existing.role !== 'admin') {
      updates.role = 'admin';
      existing.role = 'admin';
    }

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
    return { ...existing, ...updates };
  }
}

/**
 * Fetch user profile from Firestore by UID
 */
export async function getUserProfile(uid: string): Promise<UserProfile | null> {
  try {
    const userRef = doc(db, 'users', uid);
    const snap = await getDoc(userRef);
    if (snap.exists()) {
      return snap.data() as UserProfile;
    }
    return null;
  } catch (err) {
    console.warn("Could not retrieve user profile:", err);
    return null;
  }
}

/**
 * Google Sign-In with popup
 */
export async function signInWithGoogle(): Promise<{ user: FirebaseUser; profile: UserProfile }> {
  try {
    const cred = await signInWithPopup(auth, googleProvider);
    const profile = await syncUserProfile(cred.user, { provider: 'google.com' });
    return { user: cred.user, profile };
  } catch (error: any) {
    throw new Error(formatAuthError(error));
  }
}

/**
 * Apple Sign-In with popup
 */
export async function signInWithApple(): Promise<{ user: FirebaseUser; profile: UserProfile }> {
  try {
    const cred = await signInWithPopup(auth, appleProvider);
    const profile = await syncUserProfile(cred.user, { provider: 'apple.com' });
    return { user: cred.user, profile };
  } catch (error: any) {
    throw new Error(formatAuthError(error));
  }
}

/**
 * Email + Password Registration
 */
export async function signUpWithEmail(
  name: string,
  email: string,
  pass: string
): Promise<{ user: FirebaseUser; profile: UserProfile }> {
  try {
    const cred = await createUserWithEmailAndPassword(auth, email.trim(), pass);
    if (name.trim()) {
      await updateProfile(cred.user, { displayName: name.trim() });
    }
    const profile = await syncUserProfile(cred.user, { 
      displayName: name.trim(),
      provider: 'password' 
    });
    return { user: cred.user, profile };
  } catch (error: any) {
    throw new Error(formatAuthError(error));
  }
}

/**
 * Email + Password Sign-In
 */
export async function signInWithEmail(
  email: string, 
  pass: string
): Promise<{ user: FirebaseUser; profile: UserProfile }> {
  try {
    const cred = await signInWithEmailAndPassword(auth, email.trim(), pass);
    const profile = await syncUserProfile(cred.user, { provider: 'password' });
    return { user: cred.user, profile };
  } catch (error: any) {
    throw new Error(formatAuthError(error));
  }
}

/**
 * Send password reset email
 */
export async function sendPasswordReset(email: string): Promise<void> {
  try {
    await sendPasswordResetEmail(auth, email.trim());
  } catch (error: any) {
    throw new Error(formatAuthError(error));
  }
}

/**
 * Sign out current user
 */
export async function signOutUser(): Promise<void> {
  try {
    await signOut(auth);
  } catch (error: any) {
    throw new Error(formatAuthError(error));
  }
}

/**
 * Get current authenticated Firebase user
 */
export function getCurrentUser(): FirebaseUser | null {
  return auth.currentUser;
}

/**
 * Listen to auth state transitions
 */
export function onAuthChange(callback: NextOrObserver<FirebaseUser | null>) {
  return onAuthStateChanged(auth, callback);
}
