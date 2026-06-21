'use client';

// Auth context: wraps the Firebase Auth SDK and exposes the session + the auth
// actions the UI needs (register, login, Google, logout, password reset, email
// verification). Errors are normalized to German, user-facing messages.

import { createContext, useContext, useEffect, useMemo, useState } from 'react';
import {
  GoogleAuthProvider,
  createUserWithEmailAndPassword,
  onIdTokenChanged,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  type User,
} from 'firebase/auth';
import { firebaseEnabled, getFirebaseAuth } from '@/lib/firebase';

interface AuthContextValue {
  user: User | null;
  loading: boolean;
  enabled: boolean;
  register: (name: string, email: string, password: string) => Promise<void>;
  login: (email: string, password: string) => Promise<void>;
  loginWithGoogle: () => Promise<void>;
  logout: () => Promise<void>;
  sendReset: (email: string) => Promise<void>;
  resendVerification: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const auth = getFirebaseAuth();
    if (!auth) {
      setLoading(false);
      return;
    }
    // onIdTokenChanged fires on sign-in/out AND token refresh — keeps the
    // bearer token used by the API client fresh.
    return onIdTokenChanged(auth, (u) => {
      setUser(u);
      setLoading(false);
    });
  }, []);

  const value = useMemo<AuthContextValue>(() => {
    const auth = () => {
      const a = getFirebaseAuth();
      if (!a) throw new AuthError('Anmeldung ist derzeit nicht verfügbar.');
      return a;
    };
    return {
      user,
      loading,
      enabled: firebaseEnabled,
      register: async (name, email, password) => {
        try {
          const cred = await createUserWithEmailAndPassword(auth(), email, password);
          if (name) await updateProfile(cred.user, { displayName: name });
          await sendEmailVerification(cred.user);
        } catch (e) {
          throw mapError(e);
        }
      },
      login: async (email, password) => {
        try {
          await signInWithEmailAndPassword(auth(), email, password);
        } catch (e) {
          throw mapError(e);
        }
      },
      loginWithGoogle: async () => {
        try {
          await signInWithPopup(auth(), new GoogleAuthProvider());
        } catch (e) {
          throw mapError(e);
        }
      },
      logout: async () => {
        await signOut(auth());
      },
      sendReset: async (email) => {
        try {
          await sendPasswordResetEmail(auth(), email);
        } catch (e) {
          throw mapError(e);
        }
      },
      resendVerification: async () => {
        const a = getFirebaseAuth();
        if (a?.currentUser) await sendEmailVerification(a.currentUser);
      },
    };
  }, [user, loading]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within <AuthProvider>');
  return ctx;
}

export class AuthError extends Error {}

// Map Firebase error codes to short German messages for the UI.
function mapError(e: unknown): AuthError {
  const code = (e as { code?: string })?.code ?? '';
  const messages: Record<string, string> = {
    'auth/invalid-email': 'Ungültige E-Mail-Adresse.',
    'auth/user-disabled': 'Dieses Konto wurde deaktiviert.',
    'auth/user-not-found': 'E-Mail oder Passwort ist falsch.',
    'auth/wrong-password': 'E-Mail oder Passwort ist falsch.',
    'auth/invalid-credential': 'E-Mail oder Passwort ist falsch.',
    'auth/email-already-in-use': 'Diese E-Mail-Adresse wird bereits verwendet.',
    'auth/weak-password': 'Das Passwort muss mindestens 6 Zeichen lang sein.',
    'auth/popup-closed-by-user': 'Anmeldefenster wurde geschlossen.',
    'auth/too-many-requests': 'Zu viele Versuche. Bitte später erneut versuchen.',
    'auth/network-request-failed': 'Netzwerkfehler. Bitte Verbindung prüfen.',
  };
  return new AuthError(messages[code] ?? 'Etwas ist schiefgelaufen. Bitte erneut versuchen.');
}
