import { FirebaseApp, getApps, initializeApp } from 'firebase/app';
import { Auth, getAuth } from 'firebase/auth';
import { Firestore, getFirestore } from 'firebase/firestore';

export interface FirebaseEnvConfig {
  apiKey: string;
  authDomain: string;
  projectId: string;
  storageBucket: string;
  messagingSenderId: string;
  appId: string;
  firestoreDatabaseId?: string;
}

function readEnvConfig(): FirebaseEnvConfig {
  return {
    apiKey: import.meta.env.VITE_FIREBASE_API_KEY ?? '',
    authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN ?? '',
    projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID ?? '',
    storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET ?? '',
    messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID ?? '',
    appId: import.meta.env.VITE_FIREBASE_APP_ID ?? '',
    firestoreDatabaseId: import.meta.env.VITE_FIREBASE_DATABASE_ID || undefined,
  };
}

const REQUIRED_FIELDS: Array<keyof FirebaseEnvConfig> = [
  'apiKey',
  'authDomain',
  'projectId',
  'appId',
];

const envConfig = readEnvConfig();

export const firebaseMissingConfigKeys = REQUIRED_FIELDS.filter(
  (key) => !envConfig[key] || envConfig[key] === ''
);

export const isFirebaseConfigured = firebaseMissingConfigKeys.length === 0;

export interface FirebaseServices {
  app: FirebaseApp;
  auth: Auth;
  db: Firestore;
}

let cachedServices: FirebaseServices | null = null;

/**
 * Safely initializes Firebase services only when configuration is present.
 * In Phase 1, before Firebase provisioning is completed, this returns null
 * so the application shell renders cleanly without crashing.
 */
export function getFirebaseServices(): FirebaseServices | null {
  if (!isFirebaseConfigured) {
    return null;
  }

  if (cachedServices) {
    return cachedServices;
  }

  const app = getApps().length > 0 ? getApps()[0] : initializeApp(envConfig);
  const auth = getAuth(app);
  const db = envConfig.firestoreDatabaseId
    ? getFirestore(app, envConfig.firestoreDatabaseId)
    : getFirestore(app);

  cachedServices = { app, auth, db };
  return cachedServices;
}
