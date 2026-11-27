import { FirebaseApp, getApps, initializeApp } from 'firebase/app';
import { initializeAppCheck, ReCaptchaV3Provider } from 'firebase/app-check';
import { Auth, getAuth } from 'firebase/auth';
import { doc, Firestore, getDocFromServer, getFirestore } from 'firebase/firestore';
import appletConfig from '../../firebase-applet-config.json';

export interface FirebaseResolvedConfig {
  apiKey: string;
  authDomain: string;
  projectId: string;
  storageBucket: string;
  messagingSenderId: string;
  appId: string;
  firestoreDatabaseId?: string;
}

export type FirebaseConfigSource = 'env' | 'applet-config' | 'unconfigured';
export type FirestoreConnectionState = 'checking' | 'connected' | 'offline' | 'unconfigured';

function getViteEnv(): Record<string, string | undefined> | undefined {
  if (typeof import.meta !== 'undefined' && import.meta.env) {
    return import.meta.env as unknown as Record<string, string | undefined>;
  }
  return undefined;
}

function hasCompleteEnvConfig(): boolean {
  const env = getViteEnv();
  return Boolean(
    env?.VITE_FIREBASE_API_KEY &&
      env?.VITE_FIREBASE_AUTH_DOMAIN &&
      env?.VITE_FIREBASE_PROJECT_ID &&
      env?.VITE_FIREBASE_APP_ID
  );
}

function resolveFirebaseConfig(): {
  config: FirebaseResolvedConfig;
  source: FirebaseConfigSource;
} {
  const env = getViteEnv();
  if (hasCompleteEnvConfig() && env) {
    return {
      source: 'env',
      config: {
        apiKey: env.VITE_FIREBASE_API_KEY ?? '',
        authDomain: env.VITE_FIREBASE_AUTH_DOMAIN ?? '',
        projectId: env.VITE_FIREBASE_PROJECT_ID ?? '',
        storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET ?? '',
        messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID ?? '',
        appId: env.VITE_FIREBASE_APP_ID ?? '',
        firestoreDatabaseId: env.VITE_FIREBASE_DATABASE_ID || undefined,
      },
    };
  }

  if (
    appletConfig &&
    appletConfig.apiKey &&
    appletConfig.authDomain &&
    appletConfig.projectId &&
    appletConfig.appId &&
    appletConfig.projectId !== 'remixed-project-id'
  ) {
    return {
      source: 'applet-config',
      config: {
        apiKey: appletConfig.apiKey,
        authDomain: appletConfig.authDomain,
        projectId: appletConfig.projectId,
        storageBucket: appletConfig.storageBucket ?? '',
        messagingSenderId: appletConfig.messagingSenderId ?? '',
        appId: appletConfig.appId,
        firestoreDatabaseId: appletConfig.firestoreDatabaseId || undefined,
      },
    };
  }

  return {
    source: 'unconfigured',
    config: {
      apiKey: '',
      authDomain: '',
      projectId: '',
      storageBucket: '',
      messagingSenderId: '',
      appId: '',
    },
  };
}

const resolved = resolveFirebaseConfig();

export const firebaseConfigSource: FirebaseConfigSource = resolved.source;
export const firebaseProjectId = resolved.config.projectId;
export const firebaseDatabaseId = resolved.config.firestoreDatabaseId ?? '(default)';

const REQUIRED_FIELDS: Array<keyof FirebaseResolvedConfig> = [
  'apiKey',
  'authDomain',
  'projectId',
  'appId',
];

export const firebaseMissingConfigKeys = REQUIRED_FIELDS.filter(
  (key) => !resolved.config[key]
);

export const isFirebaseConfigured = firebaseMissingConfigKeys.length === 0;

export interface FirebaseServices {
  app: FirebaseApp;
  auth: Auth;
  db: Firestore;
}

let cachedServices: FirebaseServices | null = null;
let appCheckInitialized = false;

function getConfiguredAppCheckSiteKey(): string {
  const env = getViteEnv();
  const fromEnv = env?.VITE_FIREBASE_APP_CHECK_SITE_KEY?.trim();
  if (fromEnv) return fromEnv;
  const fromApplet =
    typeof appletConfig?.recaptchaSiteKey === 'string'
      ? appletConfig.recaptchaSiteKey.trim()
      : '';
  return fromApplet;
}

export function getFirebaseServices(): FirebaseServices | null {
  if (!isFirebaseConfigured) {
    return null;
  }

  if (!cachedServices) {
    const app = getApps().length > 0 ? getApps()[0] : initializeApp(resolved.config);
    const auth = getAuth(app);
    const db = resolved.config.firestoreDatabaseId
      ? getFirestore(app, resolved.config.firestoreDatabaseId)
      : getFirestore(app);

    if (!appCheckInitialized && typeof window !== 'undefined') {
      const siteKey = getConfiguredAppCheckSiteKey();
      if (siteKey) {
        try {
          initializeAppCheck(app, {
            provider: new ReCaptchaV3Provider(siteKey),
            isTokenAutoRefreshEnabled: true,
          });
        } catch {
          // Keep initialization resilient if App Check was already registered
        }
      }
      appCheckInitialized = true;
    }

    cachedServices = { app, auth, db };
  }

  return cachedServices;
}

/**
 * Verifies live Cloud Firestore connectivity on startup using getDocFromServer.
 * Note: Receiving permission-denied from the Firestore server confirms live connectivity;
 * only an offline/client-offline error indicates unreachable configuration.
 */
export async function testFirestoreConnection(): Promise<FirestoreConnectionState> {
  const services = getFirebaseServices();
  if (!services) {
    return 'unconfigured';
  }

  try {
    await getDocFromServer(doc(services.db, 'test', 'connection'));
    return 'connected';
  } catch (error) {
    const message = error instanceof Error ? error.message.toLowerCase() : String(error).toLowerCase();
    if (message.includes('the client is offline') || message.includes('network')) {
      console.error('Please check your Firebase configuration.', error);
      return 'offline';
    }
    // Permission-denied or not-found from the server means Firestore responded online
    return 'connected';
  }
}
