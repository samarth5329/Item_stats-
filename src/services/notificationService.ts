import {
  collection,
  doc,
  getDocs,
  onSnapshot,
  query,
  updateDoc,
  where,
  writeBatch,
  setDoc,
  serverTimestamp,
} from 'firebase/firestore';
import { getFirebaseServices } from '@/src/config/firebase';
import { Batch, NotificationItem, NotificationType, Product, ShopSettings } from '@/src/types';
import { classifyBatchExpiry, getShopLocalDateString, SHOP_TIMEZONE } from '@/src/utils/date';
import { roundQuantity } from '@/src/utils/inventory';
import { handleFirestoreError, OperationType } from './firestoreErrors';

function requireDbAndUser() {
  const services = getFirebaseServices();
  if (!services) {
    throw new Error('Firebase is not configured.');
  }
  const uid = services.auth.currentUser?.uid;
  if (!uid) {
    throw new Error('Authentication required.');
  }
  return { db: services.db, uid };
}

function requireDb() {
  const services = getFirebaseServices();
  if (!services) {
    throw new Error('Firebase is not configured.');
  }
  return services.db;
}

function timestampToIso(value: unknown): string {
  if (value && typeof value === 'object' && 'toDate' in value && typeof (value as { toDate: () => Date }).toDate === 'function') {
    return (value as { toDate: () => Date }).toDate().toISOString();
  }
  if (typeof value === 'string') {
    return value;
  }
  return new Date().toISOString();
}

function mapNotificationDoc(id: string, data: Record<string, unknown>): NotificationItem {
  return {
    id,
    shopId: String(data.shopId ?? ''),
    productId: typeof data.productId === 'string' ? data.productId : undefined,
    batchId: typeof data.batchId === 'string' ? data.batchId : undefined,
    batchNumber: typeof data.batchNumber === 'string' ? data.batchNumber : undefined,
    type: (String(data.type ?? 'system') as NotificationType),
    dedupeKey: String(data.dedupeKey ?? id),
    title: String(data.title ?? ''),
    message: String(data.message ?? ''),
    expiryDate: typeof data.expiryDate === 'string' ? data.expiryDate : undefined,
    remainingQuantity: typeof data.remainingQuantity === 'number' ? data.remainingQuantity : undefined,
    unit: typeof data.unit === 'string' ? data.unit : undefined,
    estimatedLoss: typeof data.estimatedLoss === 'number' ? data.estimatedLoss : undefined,
    isRead: Boolean(data.isRead),
    isDismissed: Boolean(data.isDismissed),
    createdAt: timestampToIso(data.createdAt),
  };
}

/**
 * Fetches all notifications for a shop once.
 */
export async function fetchNotifications(shopId: string): Promise<NotificationItem[]> {
  const db = requireDb();
  const path = `shops/${shopId}/notifications`;
  try {
    const q = query(collection(db, path), where('shopId', '==', shopId));
    const snapshot = await getDocs(q);
    return snapshot.docs
      .map((docSnap) => mapNotificationDoc(docSnap.id, docSnap.data() as Record<string, unknown>))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
    return [];
  }
}

/**
 * Subscribes in real-time to shop notifications.
 */
export function streamNotifications(
  shopId: string,
  onData: (notifications: NotificationItem[]) => void,
  onError?: (error: Error) => void
): () => void {
  const db = requireDb();
  const path = `shops/${shopId}/notifications`;
  const q = query(collection(db, path), where('shopId', '==', shopId));

  return onSnapshot(
    q,
    (snapshot) => {
      const items = snapshot.docs
        .map((docSnap) => mapNotificationDoc(docSnap.id, docSnap.data() as Record<string, unknown>))
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      onData(items);
    },
    (error) => {
      if (onError) {
        onError(error);
      }
    }
  );
}

/**
 * Marks an individual notification as read.
 */
export async function markNotificationAsRead(shopId: string, notificationId: string): Promise<void> {
  const db = requireDb();
  const notifRef = doc(db, 'shops', shopId, 'notifications', notificationId);
  try {
    await updateDoc(notifRef, { isRead: true });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `shops/${shopId}/notifications/${notificationId}`);
  }
}

/**
 * Marks all active notifications as read in a batch.
 */
export async function markAllNotificationsAsRead(shopId: string, notificationIds: string[]): Promise<void> {
  if (notificationIds.length === 0) return;
  const db = requireDb();
  const batch = writeBatch(db);
  for (const id of notificationIds) {
    const ref = doc(db, 'shops', shopId, 'notifications', id);
    batch.update(ref, { isRead: true });
  }
  try {
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `shops/${shopId}/notifications`);
  }
}

const inFlightSyncs = new Map<string, Promise<number>>();
const lastSyncTimestamps = new Map<string, number>();
const SYNC_COOLDOWN_MS = 15_000;

/**
 * Generates and syncs idempotent expiry notifications based on actual shop batches and reminder settings.
 * Deduplicates concurrent callers per shop to avoid redundant Firestore queries/writes.
 */
export async function generateExpiryNotificationsForShop(
  shopId: string,
  settings: ShopSettings,
  products: Product[],
  batches: Batch[]
): Promise<number> {
  // Respect user preference if explicitly disabled; default to enabled if undefined
  if (settings?.enableInAppNotifications === false) {
    return 0;
  }

  const existingPromise = inFlightSyncs.get(shopId);
  if (existingPromise) {
    return existingPromise;
  }

  const lastRunAt = lastSyncTimestamps.get(shopId) ?? 0;
  if (Date.now() - lastRunAt < SYNC_COOLDOWN_MS) {
    return 0;
  }

  const task = (async () => {
    const db = requireDb();
    const todayStr = getShopLocalDateString(new Date(), settings?.timezone || SHOP_TIMEZONE);
    const warningDays = settings?.warningPeriodDays || 5;
    const productMap = new Map(products.map((p) => [p.id, p]));

  const generatedItems: Array<{
    id: string;
    dedupeKey: string;
    type: NotificationType;
    title: string;
    message: string;
    batchId: string;
    batchNumber?: string;
    productId: string;
    expiryDate: string;
    remainingQuantity: number;
    unit: string;
    estimatedLoss?: number;
  }> = [];

  for (const batch of batches) {
    if (!batch.isActive || batch.quantityRemaining <= 0 || !batch.expiryDate) {
      continue;
    }
    const product = productMap.get(batch.productId);
    const productName = product?.name ?? 'Product';
    const unit = product?.unit ?? 'pcs';
    const batchNumber = batch.batchNumber?.trim() || undefined;
    const batchTag = batchNumber ? ` (Batch: ${batchNumber})` : '';

    const { status, daysRemaining } = classifyBatchExpiry(batch.expiryDate, warningDays, todayStr);

    const costPerUnit = batch.purchasePrice ?? product?.defaultPurchasePrice ?? 0;
    const estimatedLoss =
      status === 'expired' && costPerUnit > 0
        ? roundQuantity(batch.quantityRemaining * costPerUnit)
        : undefined;

    let notifType: NotificationType | null = null;
    let title = '';
    let message = '';

    if (status === 'expired') {
      notifType = 'expired';
      const daysAgo = Math.abs(daysRemaining);
      const agoText = daysAgo === 1 ? 'yesterday' : `${daysAgo} days ago`;
      const lossText = estimatedLoss ? ` · Estimated Loss: ₹${estimatedLoss}` : '';
      title = `Expired Stock: ${productName}`;
      message = `${productName}${batchTag} — ${batch.quantityRemaining} ${unit} remaining — expired ${agoText} (${batch.expiryDate})${lossText}. Please review and remove stock.`;
    } else if (status === 'expiring_today') {
      notifType = 'expiry_today';
      title = `Expires Today: ${productName}`;
      message = `${productName}${batchTag} — ${batch.quantityRemaining} ${unit} remaining — expires today (${batch.expiryDate}).`;
    } else if (daysRemaining === 1) {
      notifType = 'expiry_1_day';
      title = `Expires Tomorrow: ${productName}`;
      message = `${productName}${batchTag} — ${batch.quantityRemaining} ${unit} remaining — expires tomorrow (${batch.expiryDate}).`;
    } else if (daysRemaining === 3 && (settings?.reminderIntervals?.includes(3) || warningDays >= 3)) {
      notifType = 'expiry_3_days';
      title = `Expiring Soon (3 Days): ${productName}`;
      message = `${productName}${batchTag} — ${batch.quantityRemaining} ${unit} remaining — expires in 3 days (${batch.expiryDate}).`;
    } else if (daysRemaining === warningDays || (daysRemaining <= warningDays && daysRemaining > 0 && daysRemaining === 5)) {
      notifType = 'expiry_5_days';
      title = `Expiring Soon (${daysRemaining} Days): ${productName}`;
      message = `${productName}${batchTag} — ${batch.quantityRemaining} ${unit} remaining — expires in ${daysRemaining} days (${batch.expiryDate}).`;
    }

    if (notifType) {
      const dedupeKey = `${shopId}_${batch.id}_${notifType}_${batch.expiryDate}`;
      const notificationId = `notif_${batch.id}_${notifType}`;
      generatedItems.push({
        id: notificationId,
        dedupeKey,
        type: notifType,
        title,
        message,
        batchId: batch.id,
        batchNumber,
        productId: batch.productId,
        expiryDate: batch.expiryDate,
        remainingQuantity: batch.quantityRemaining,
        unit,
        estimatedLoss,
      });
    }
  }

    if (generatedItems.length === 0) {
      lastSyncTimestamps.set(shopId, Date.now());
      return 0;
    }

    // Check existing notifications to ensure idempotency and prevent duplicate writes
    const existingNotifs = await fetchNotifications(shopId);
    const existingKeys = new Set(existingNotifs.map((n) => n.dedupeKey));
    const itemsToCreate = generatedItems.filter((item) => !existingKeys.has(item.dedupeKey));

    let createdCount = 0;
    const CHUNK_SIZE = 400;

    for (let i = 0; i < itemsToCreate.length; i += CHUNK_SIZE) {
      const chunk = itemsToCreate.slice(i, i + CHUNK_SIZE);
      const batchW = writeBatch(db);

      for (const item of chunk) {
        const notifRef = doc(db, 'shops', shopId, 'notifications', item.id);
        const docData: Record<string, unknown> = {
          id: item.id,
          shopId,
          productId: item.productId,
          batchId: item.batchId,
          type: item.type,
          dedupeKey: item.dedupeKey,
          title: item.title,
          message: item.message,
          expiryDate: item.expiryDate,
          remainingQuantity: item.remainingQuantity,
          unit: item.unit,
          isRead: false,
          isDismissed: false,
          createdAt: serverTimestamp(),
        };
        if (item.batchNumber) {
          docData.batchNumber = item.batchNumber;
        }
        if (item.estimatedLoss !== undefined) {
          docData.estimatedLoss = item.estimatedLoss;
        }
        batchW.set(notifRef, docData);
        createdCount += 1;
      }

      try {
        await batchW.commit();
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, `shops/${shopId}/notifications`);
      }
    }

    lastSyncTimestamps.set(shopId, Date.now());
    return createdCount;
  })();

  inFlightSyncs.set(shopId, task);
  try {
    return await task;
  } finally {
    inFlightSyncs.delete(shopId);
  }
}

/**
 * Registers an FCM push token securely.
 */
export async function registerFcmToken(shopId: string, token: string): Promise<void> {
  const { db, uid } = requireDbAndUser();
  const cleanToken = token.trim();
  if (!cleanToken) return;
  const safeTokenSegment = cleanToken.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 32) || 'device';
  const tokenId = `fcm_${uid}_${safeTokenSegment}`.slice(0, 128);
  const tokenRef = doc(db, 'shops', shopId, 'fcmTokens', tokenId);
  try {
    await setDoc(
      tokenRef,
      {
        id: tokenId,
        shopId,
        uid,
        token: cleanToken.slice(0, 512),
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `shops/${shopId}/fcmTokens/${tokenId}`);
  }
}
