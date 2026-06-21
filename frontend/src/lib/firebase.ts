'use client';

// Firebase client initialization. Reads NEXT_PUBLIC_FIREBASE_* env (inlined at
// build). When unconfigured, `firebaseEnabled` is false and the app falls back
// to the dev-token flow (src/api/devAuth.ts) so local dev still works without a
// Firebase project.

import { initializeApp, getApps, getApp, type FirebaseApp } from 'firebase/app';
import { getAuth, type Auth } from 'firebase/auth';

const config = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
};

/** True when the minimum Firebase config is present. */
export const firebaseEnabled = Boolean(config.apiKey && config.projectId);

let app: FirebaseApp | null = null;
let authInstance: Auth | null = null;

/** The Firebase Auth instance, or null when Firebase isn't configured. */
export function getFirebaseAuth(): Auth | null {
  if (!firebaseEnabled || typeof window === 'undefined') return null;
  if (!authInstance) {
    app = getApps().length ? getApp() : initializeApp(config as Record<string, string>);
    authInstance = getAuth(app);
  }
  return authInstance;
}
