import {
  createUserWithEmailAndPassword,
  GoogleAuthProvider,
  sendPasswordResetEmail,
  signInWithCredential,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  User,
} from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { Capacitor } from '@capacitor/core';
import { getFirebaseServices } from '@/src/config/firebase';
import { Language, Shop, ShopMember, ShopSettings, UserProfile } from '@/src/types';
import {
  DEFAULT_LOW_STOCK_THRESHOLD,
  DEFAULT_WARNING_DAYS,
  SHOP_TIMEZONE,
} from '@/src/utils/date';
import { handleFirestoreError, OperationType } from './firestoreErrors';

const DEFAULT_CATEGORIES = [
  'Dairy & Eggs',
  'Bakery',
  'Beverages',
  'Snacks & Biscuits',
  'Grains & Staples',
  'Fruits & Vegetables',
  'Packaged Food',
  'Personal Care',
];

const DEFAULT_UNITS = ['pcs', 'kg', 'g', 'L', 'ml', 'pack', 'box', 'bottle'];

export function createDefaultShopSettings(): ShopSettings {
  return {
    timezone: SHOP_TIMEZONE,
    warningPeriodDays: DEFAULT_WARNING_DAYS,
    reminderIntervals: [5, 3, 1, 0],
    dailyReminderTime: '08:00',
    lowStockThreshold: DEFAULT_LOW_STOCK_THRESHOLD,
    currency: 'INR',
    enableInAppNotifications: true,
    enablePushNotifications: false,
    categories: DEFAULT_CATEGORIES,
    units: DEFAULT_UNITS,
  };
}

function timestampToIso(value: unknown): string {
  if (value instanceof Timestamp) {
    return value.toDate().toISOString();
  }
  if (typeof value === 'string') {
    return value;
  }
  return new Date().toISOString();
}

function requireServices() {
  const services = getFirebaseServices();
  if (!services) {
    throw new Error('Firebase is not configured.');
  }
  return services;
}

export function sanitizeDisplayName(raw: string, fallbackEmail: string): string {
  const trimmed = raw.trim().slice(0, 100);
  if (trimmed.length > 0) return trimmed;
  const localPart = fallbackEmail.split('@')[0]?.trim() || 'Shopkeeper';
  return localPart.slice(0, 100);
}

const inFlightProfileEnsures = new Map<string, Promise<UserProfile>>();

export async function ensureUserProfileDoc(
  user: User,
  preferredLanguage: Language,
  displayNameOverride?: string
): Promise<UserProfile> {
  const existingPromise = inFlightProfileEnsures.get(user.uid);
  if (existingPromise) {
    return existingPromise;
  }

  const task: Promise<UserProfile> = (async (): Promise<UserProfile> => {
    const { db } = requireServices();
    const path = `users/${user.uid}`;
    const ref = doc(db, 'users', user.uid);

    try {
      const snap = await getDoc(ref);
      if (snap.exists()) {
        const data = snap.data();
        const lang: Language = data.preferredLanguage === 'kn' ? 'kn' : 'en';
        return {
          uid: String(data.uid),
          email: String(data.email),
          displayName: String(data.displayName),
          preferredLanguage: lang,
          activeShopId: typeof data.activeShopId === 'string' ? data.activeShopId : undefined,
          createdAt: timestampToIso(data.createdAt),
          updatedAt: timestampToIso(data.updatedAt),
        };
      }

      const email = (user.email ?? '').trim().slice(0, 254);
      const displayName = sanitizeDisplayName(
        displayNameOverride ?? user.displayName ?? '',
        email
      );

      const payload = {
        uid: user.uid,
        email,
        displayName,
        preferredLanguage,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };

      await setDoc(ref, payload);
      const createdSnap = await getDoc(ref);
      const createdData = createdSnap.data();

      return {
        uid: user.uid,
        email,
        displayName,
        preferredLanguage,
        createdAt: timestampToIso(createdData?.createdAt),
        updatedAt: timestampToIso(createdData?.updatedAt),
      };
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
    }
  })().finally(() => {
    inFlightProfileEnsures.delete(user.uid);
  });

  inFlightProfileEnsures.set(user.uid, task);
  return task;
}

export async function getUserProfileDoc(uid: string): Promise<UserProfile | null> {
  const { db } = requireServices();
  const path = `users/${uid}`;
  try {
    const snap = await getDoc(doc(db, 'users', uid));
    if (!snap.exists()) return null;
    const data = snap.data();
    return {
      uid: data.uid,
      email: data.email,
      displayName: data.displayName,
      preferredLanguage: data.preferredLanguage === 'kn' ? 'kn' : 'en',
      activeShopId: typeof data.activeShopId === 'string' ? data.activeShopId : undefined,
      createdAt: timestampToIso(data.createdAt),
      updatedAt: timestampToIso(data.updatedAt),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function updateUserLanguagePref(uid: string, language: Language): Promise<void> {
  const { db } = requireServices();
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      preferredLanguage: language,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function registerUserWithEmail(params: {
  email: string;
  password: string;
  displayName: string;
  preferredLanguage: Language;
}): Promise<{ user: User; profile: UserProfile }> {
  const { auth } = requireServices();
  const cleanEmail = params.email.trim();
  const cleanName = sanitizeDisplayName(params.displayName, cleanEmail);

  const credential = await createUserWithEmailAndPassword(auth, cleanEmail, params.password);
  await updateProfile(credential.user, { displayName: cleanName });
  const profile = await ensureUserProfileDoc(
    credential.user,
    params.preferredLanguage,
    cleanName
  );
  return { user: credential.user, profile };
}

export async function loginUserWithEmail(email: string, password: string): Promise<User> {
  const { auth } = requireServices();
  const credential = await signInWithEmailAndPassword(auth, email.trim(), password);
  return credential.user;
}

export async function loginUserWithGoogle(preferredLanguage: Language): Promise<{
  user: User;
  profile: UserProfile;
}> {
  const { auth } = requireServices();

  if (Capacitor.isNativePlatform()) {
    try {
      const { FirebaseAuthentication } = await import('@capacitor-firebase/authentication');
      const result = await FirebaseAuthentication.signInWithGoogle();
      const idToken = result.credential?.idToken;
      if (!idToken) {
        throw new Error('Google sign-in did not return a valid ID token.');
      }
      const googleProvider = GoogleAuthProvider.credential(idToken);
      const firebaseCredential = await signInWithCredential(auth, googleProvider);
      const profile = await ensureUserProfileDoc(firebaseCredential.user, preferredLanguage);
      return { user: firebaseCredential.user, profile };
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.includes('Canceled') || msg.includes('cancelled') || msg.includes('sign_in_canceled')) {
        const cancelErr = new Error('Google sign-in was cancelled.');
        (cancelErr as { code?: string }).code = 'auth/popup-closed-by-user';
        throw cancelErr;
      }
      throw err;
    }
  }

  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  const credential = await signInWithPopup(auth, provider);
  const profile = await ensureUserProfileDoc(credential.user, preferredLanguage);
  return { user: credential.user, profile };
}

export async function requestPasswordReset(email: string): Promise<void> {
  const { auth } = requireServices();
  await sendPasswordResetEmail(auth, email.trim());
}

export async function logoutCurrentUser(): Promise<void> {
  const { auth } = requireServices();
  await signOut(auth);
}

export interface CreateShopInput {
  uid: string;
  shopName: string;
  ownerName: string;
  email: string;
  phone?: string;
  address?: string;
}

function mapShopSnapshot(id: string, data: Record<string, unknown>): Shop {
  return {
    id,
    name: String(data.name ?? ''),
    ownerUid: String(data.ownerUid ?? ''),
    ownerName: String(data.ownerName ?? ''),
    email: String(data.email ?? ''),
    phone: typeof data.phone === 'string' && data.phone.length > 0 ? data.phone : undefined,
    address: typeof data.address === 'string' && data.address.length > 0 ? data.address : undefined,
    settings: (data.settings as ShopSettings) ?? createDefaultShopSettings(),
    createdAt: timestampToIso(data.createdAt),
    updatedAt: timestampToIso(data.updatedAt),
  };
}

export async function createShopAndOwnerMembership(
  input: CreateShopInput
): Promise<{ shop: Shop; member: ShopMember }> {
  const { db } = requireServices();

  const cleanShopName = input.shopName.trim().slice(0, 120);
  const cleanOwnerName = input.ownerName.trim().slice(0, 100);
  const cleanEmail = input.email.trim().slice(0, 254);
  const cleanPhone = input.phone?.trim().slice(0, 20) ?? '';
  const cleanAddress = input.address?.trim().slice(0, 300) ?? '';

  if (!cleanShopName || !cleanOwnerName || !cleanEmail) {
    throw new Error('Shop name, owner name, and email are required.');
  }

  const shopId = `shop_${input.uid.slice(0, 10)}_${Date.now().toString(36)}`;
  const settings = createDefaultShopSettings();

  const shopRef = doc(db, 'shops', shopId);
  const memberRef = doc(db, 'shops', shopId, 'members', input.uid);
  const userRef = doc(db, 'users', input.uid);

  const shopPayload: Record<string, unknown> = {
    id: shopId,
    name: cleanShopName,
    ownerUid: input.uid,
    ownerName: cleanOwnerName,
    email: cleanEmail,
    settings,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };

  if (cleanPhone.length > 0) {
    shopPayload.phone = cleanPhone;
  }
  if (cleanAddress.length > 0) {
    shopPayload.address = cleanAddress;
  }

  const memberPayload = {
    uid: input.uid,
    role: 'owner' as const,
    active: true,
    displayName: cleanOwnerName,
    email: cleanEmail,
    joinedAt: serverTimestamp(),
  };

  const batch = writeBatch(db);
  batch.set(shopRef, shopPayload);
  batch.set(memberRef, memberPayload);
  batch.update(userRef, {
    activeShopId: shopId,
    displayName: cleanOwnerName,
    updatedAt: serverTimestamp(),
  });

  try {
    await batch.commit();
    const [shopSnap, memberSnap] = await Promise.all([getDoc(shopRef), getDoc(memberRef)]);
    const shop = mapShopSnapshot(shopId, (shopSnap.data() ?? {}) as Record<string, unknown>);
    const mData = memberSnap.data() ?? {};
    const member: ShopMember = {
      uid: input.uid,
      role: (mData.role as ShopMember['role']) ?? 'owner',
      active: Boolean(mData.active ?? true),
      displayName: String(mData.displayName ?? cleanOwnerName),
      email: String(mData.email ?? cleanEmail),
      joinedAt: timestampToIso(mData.joinedAt),
    };
    return { shop, member };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `shops/${shopId}`);
  }
}

export async function loadActiveShopAndMember(
  uid: string,
  activeShopId?: string
): Promise<{ shop: Shop; member: ShopMember } | null> {
  const { db } = requireServices();

  if (activeShopId) {
    const shopPath = `shops/${activeShopId}`;
    try {
      const [shopSnap, memberSnap] = await Promise.all([
        getDoc(doc(db, 'shops', activeShopId)),
        getDoc(doc(db, 'shops', activeShopId, 'members', uid)),
      ]);

      if (shopSnap.exists() && memberSnap.exists() && memberSnap.data().active === true) {
        const shop = mapShopSnapshot(
          shopSnap.id,
          shopSnap.data() as Record<string, unknown>
        );
        const mData = memberSnap.data();
        const member: ShopMember = {
          uid,
          role: mData.role,
          active: mData.active,
          displayName: mData.displayName,
          email: mData.email,
          joinedAt: timestampToIso(mData.joinedAt),
        };
        return { shop, member };
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, shopPath);
    }
  }

  // Fallback query: look up shops owned by this authenticated user (enforced by Firestore rule)
  try {
    const q = query(collection(db, 'shops'), where('ownerUid', '==', uid));
    const snapshot = await getDocs(q);
    if (snapshot.empty) {
      return null;
    }

    const firstDoc = snapshot.docs[0];
    const shop = mapShopSnapshot(firstDoc.id, firstDoc.data() as Record<string, unknown>);
    const memberSnap = await getDoc(doc(db, 'shops', firstDoc.id, 'members', uid));

    if (!memberSnap.exists() || memberSnap.data().active !== true) {
      return null;
    }

    const mData = memberSnap.data();
    const member: ShopMember = {
      uid,
      role: mData.role,
      active: mData.active,
      displayName: mData.displayName,
      email: mData.email,
      joinedAt: timestampToIso(mData.joinedAt),
    };

    // Keep activeShopId synchronized on user profile
    await updateDoc(doc(db, 'users', uid), {
      activeShopId: shop.id,
      updatedAt: serverTimestamp(),
    });

    return { shop, member };
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, 'shops');
  }
}

export interface UpdateShopProfileInput {
  shopId: string;
  name: string;
  ownerName: string;
  email: string;
  phone?: string;
  address?: string;
}

export async function updateShopSettingsDoc(
  shopId: string,
  settings: Partial<ShopSettings>
): Promise<Shop> {
  const { db } = requireServices();
  const path = `shops/${shopId}`;
  const shopRef = doc(db, 'shops', shopId);
  try {
    const snap = await getDoc(shopRef);
    if (!snap.exists()) {
      throw new Error('Shop does not exist.');
    }
    const currentSettings = (snap.data().settings ?? createDefaultShopSettings()) as ShopSettings;
    const newSettings: ShopSettings = {
      ...currentSettings,
      ...settings,
    };

    await updateDoc(shopRef, {
      settings: newSettings,
      updatedAt: serverTimestamp(),
    });

    const updatedSnap = await getDoc(shopRef);
    return mapShopSnapshot(
      updatedSnap.id,
      (updatedSnap.data() ?? {}) as Record<string, unknown>
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateShopProfileDoc(input: UpdateShopProfileInput): Promise<Shop> {
  const { db } = requireServices();
  const path = `shops/${input.shopId}`;
  const cleanName = input.name.trim().slice(0, 120);
  const cleanOwnerName = input.ownerName.trim().slice(0, 100);
  const cleanEmail = input.email.trim().slice(0, 254);
  const cleanPhone = (input.phone ?? '').trim().slice(0, 20);
  const cleanAddress = (input.address ?? '').trim().slice(0, 300);

  if (!cleanName || !cleanOwnerName || !cleanEmail) {
    throw new Error('Shop name, owner name, and email are required.');
  }

  const shopRef = doc(db, 'shops', input.shopId);

  try {
    await updateDoc(shopRef, {
      name: cleanName,
      ownerName: cleanOwnerName,
      email: cleanEmail,
      phone: cleanPhone,
      address: cleanAddress,
      updatedAt: serverTimestamp(),
    });
    const updatedSnap = await getDoc(shopRef);
    return mapShopSnapshot(
      updatedSnap.id,
      (updatedSnap.data() ?? {}) as Record<string, unknown>
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

