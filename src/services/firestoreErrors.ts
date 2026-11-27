import { getFirebaseServices } from '@/src/config/firebase';

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: Array<{
      providerId?: string | null;
      email?: string | null;
    }>;
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const services = getFirebaseServices();
  const currentUser = services?.auth.currentUser;

  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: currentUser?.uid ?? null,
      email: currentUser?.email ?? null,
      emailVerified: currentUser?.emailVerified ?? null,
      isAnonymous: currentUser?.isAnonymous ?? null,
      tenantId: currentUser?.tenantId ?? null,
      providerInfo:
        currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) ?? [],
    },
    operationType,
    path,
  };

  console.error('Firestore Error: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export type FriendlyErrorKey =
  | 'invalidCredentials'
  | 'emailInUse'
  | 'weakPassword'
  | 'invalidEmail'
  | 'emailAuthNotEnabled'
  | 'tooManyRequests'
  | 'popupClosed'
  | 'googleWebViewUnavailable'
  | 'networkError'
  | 'permissionDenied'
  | 'genericError';

export function mapFirebaseErrorToKey(error: unknown): FriendlyErrorKey {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code?: unknown }).code)
      : '';
  const message = error instanceof Error ? error.message : String(error);

  if (
    code === 'auth/invalid-credential' ||
    code === 'auth/wrong-password' ||
    code === 'auth/user-not-found'
  ) {
    return 'invalidCredentials';
  }
  if (code === 'auth/email-already-in-use') {
    return 'emailInUse';
  }
  if (code === 'auth/weak-password') {
    return 'weakPassword';
  }
  if (code === 'auth/invalid-email') {
    return 'invalidEmail';
  }
  if (code === 'auth/operation-not-allowed') {
    return 'emailAuthNotEnabled';
  }
  if (code === 'auth/too-many-requests') {
    return 'tooManyRequests';
  }
  if (
    code === 'auth/android-webview-google-unsupported' ||
    code === 'auth/popup-blocked' ||
    code === 'auth/web-storage-unsupported' ||
    message.toLowerCase().includes('disallowed_useragent')
  ) {
    return 'googleWebViewUnavailable';
  }
  if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
    return 'popupClosed';
  }
  if (code === 'auth/network-request-failed' || message.toLowerCase().includes('offline')) {
    return 'networkError';
  }
  if (code === 'permission-denied' || message.toLowerCase().includes('permission')) {
    return 'permissionDenied';
  }
  return 'genericError';
}
