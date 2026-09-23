import React, { createContext, useContext, useEffect, useState, ReactNode } from 'react';
import { User as FirebaseUser } from 'firebase/auth';
import {
  signInWithGoogle as authSignInGoogle,
  signInWithApple as authSignInApple,
  signInWithEmail as authSignInEmail,
  signUpWithEmail as authSignUpEmail,
  signOutUser as authSignOut,
  sendPasswordReset as authSendPasswordReset,
  onAuthChange,
  syncUserProfile,
  getUserProfile,
  formatAuthError
} from '../services/authService';
import { UserProfile } from '../types';

interface AuthContextType {
  user: FirebaseUser | null;
  userProfile: UserProfile | null;
  setUserProfile: React.Dispatch<React.SetStateAction<UserProfile | null>>;
  loading: boolean;
  isAuthenticated: boolean;
  error: string | null;
  clearError: () => void;
  signInWithGoogle: () => Promise<void>;
  signInWithApple: () => Promise<void>;
  signInWithEmail: (email: string, pass: string) => Promise<void>;
  signUpWithEmail: (name: string, email: string, pass: string) => Promise<void>;
  sendPasswordReset: (email: string) => Promise<void>;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<FirebaseUser | null>(null);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const clearError = () => setError(null);

  const refreshProfile = async () => {
    if (user) {
      try {
        const profile = await getUserProfile(user.uid);
        if (profile) setUserProfile(profile);
      } catch (e) {
        console.warn("Could not refresh profile:", e);
      }
    }
  };

  useEffect(() => {
    const unsubscribe = onAuthChange(async (fbUser) => {
      setUser(fbUser);
      if (fbUser) {
        try {
          const profile = await syncUserProfile(fbUser);
          setUserProfile(profile);
        } catch (err: any) {
          console.warn("Initial user profile sync deferred:", err);
        }
      } else {
        setUserProfile(null);
      }
      setLoading(false);
    });

    return () => unsubscribe();
  }, []);

  const signInWithGoogle = async () => {
    try {
      setError(null);
      const { user: u, profile } = await authSignInGoogle();
      setUser(u);
      setUserProfile(profile);
    } catch (err: any) {
      setError(err.message || 'Google sign-in failed');
      throw err;
    }
  };

  const signInWithApple = async () => {
    try {
      setError(null);
      const { user: u, profile } = await authSignInApple();
      setUser(u);
      setUserProfile(profile);
    } catch (err: any) {
      setError(err.message || 'Apple sign-in failed');
      throw err;
    }
  };

  const signInWithEmail = async (email: string, pass: string) => {
    try {
      setError(null);
      const { user: u, profile } = await authSignInEmail(email, pass);
      setUser(u);
      setUserProfile(profile);
    } catch (err: any) {
      setError(err.message || 'Email sign-in failed');
      throw err;
    }
  };

  const signUpWithEmail = async (name: string, email: string, pass: string) => {
    try {
      setError(null);
      const { user: u, profile } = await authSignUpEmail(name, email, pass);
      setUser(u);
      setUserProfile(profile);
    } catch (err: any) {
      setError(err.message || 'Sign-up failed');
      throw err;
    }
  };

  const sendPasswordReset = async (email: string) => {
    try {
      setError(null);
      await authSendPasswordReset(email);
    } catch (err: any) {
      setError(err.message || 'Failed to send password reset email');
      throw err;
    }
  };

  const signOut = async () => {
    try {
      setError(null);
      await authSignOut();
      setUser(null);
      setUserProfile(null);
    } catch (err: any) {
      setError(err.message || 'Sign-out failed');
      throw err;
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        userProfile,
        setUserProfile,
        loading,
        isAuthenticated: !!user,
        error,
        clearError,
        signInWithGoogle,
        signInWithApple,
        signInWithEmail,
        signUpWithEmail,
        sendPasswordReset,
        signOut,
        refreshProfile
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
