export type Language = 'en' | 'kn';

export type MemberRole = 'owner' | 'manager' | 'staff';

export type ExpiryStatus = 'fresh' | 'expiring_soon' | 'expiring_today' | 'expired';

export type StockStatus = 'in_stock' | 'low_stock' | 'out_of_stock';

export type MovementType =
  | 'sale'
  | 'damaged'
  | 'expired_removal'
  | 'supplier_return'
  | 'customer_return'
  | 'adjustment';

export type ReturnDisposition = 'restock' | 'damaged_unsellable' | 'quarantine';

export type AdjustmentDirection = 'increase' | 'decrease';

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  preferredLanguage: Language;
  activeShopId?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ShopSettings {
  timezone: string;
  warningPeriodDays: number;
  reminderIntervals: number[];
  dailyReminderTime: string;
  lowStockThreshold: number;
  currency: 'INR';
  enableInAppNotifications: boolean;
  enablePushNotifications: boolean;
  categories: string[];
  units: string[];
}

export interface Shop {
  id: string;
  name: string;
  ownerUid: string;
  ownerName: string;
  email: string;
  phone?: string;
  address?: string;
  settings: ShopSettings;
  createdAt: string;
  updatedAt: string;
}

export interface ShopMember {
  uid: string;
  role: MemberRole;
  active: boolean;
  displayName: string;
  email: string;
  joinedAt: string;
}

export interface Product {
  id: string;
  shopId: string;
  name: string;
  normalizedName: string;
  barcode?: string;
  brand?: string;
  category: string;
  unit: string;
  packageSize?: string;
  imageUrl?: string;
  defaultPurchasePrice?: number;
  defaultSellingPrice?: number;
  minStockThreshold?: number;
  supplier?: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface Batch {
  id: string;
  shopId: string;
  productId: string;
  batchNumber?: string;
  quantityReceived: number;
  quantityRemaining: number;
  quantitySold: number;
  quantityExpired: number;
  quantityDamagedOrRemoved: number;
  purchaseDate: string; // YYYY-MM-DD in shop-local calendar date
  expiryDate: string;   // YYYY-MM-DD in shop-local calendar date
  purchasePrice?: number;
  sellingPrice?: number;
  supplier?: string;
  storageLocation?: string;
  notes?: string;
  lastMovementId?: string;
  reviewedAt?: string;
  discountNote?: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface StockMovement {
  id: string;
  shopId: string;
  productId: string;
  productName: string;
  batchId?: string;
  batchNumber?: string;
  movementType: MovementType;
  adjustmentType?: AdjustmentDirection;
  quantity: number;
  quantityBefore: number;
  quantityAfter: number;
  unit: string;
  date: string; // YYYY-MM-DD in shop-local calendar date
  reason?: string;
  notes?: string;
  supplier?: string;
  sellingPricePerUnit?: number;
  returnCondition?: string;
  returnDisposition?: ReturnDisposition;
  expiredOverrideAuthorized?: boolean;
  createdBy: string;
  createdByName?: string;
  createdAt: string;
  idempotencyKey: string;
}

export type NotificationType =
  | 'expiry_5_days'
  | 'expiry_3_days'
  | 'expiry_1_day'
  | 'expiry_today'
  | 'expired'
  | 'expired_stock'
  | 'low_stock'
  | 'system';

export interface NotificationItem {
  id: string;
  shopId: string;
  productId?: string;
  batchId?: string;
  batchNumber?: string;
  type: NotificationType;
  dedupeKey: string;
  title: string;
  message: string;
  expiryDate?: string;
  remainingQuantity?: number;
  unit?: string;
  estimatedLoss?: number;
  isRead: boolean;
  isDismissed: boolean;
  createdAt: string;
}

export type RecommendationStatus = 'active' | 'accepted' | 'reviewed' | 'dismissed';

export interface RecommendationItem {
  id: string;
  shopId: string;
  productId: string;
  productName: string;
  analysisPeriodDays: number;
  completedBatchesCount: number;
  wastedBatchesCount: number;
  totalReceived: number;
  totalSold?: number;
  totalWasted: number;
  wastePercentage: number;
  suggestedAction: string;
  explanation: string;
  dataLimitations: string;
  status: RecommendationStatus;
  createdAt: string;
  updatedAt: string;
}

export interface DashboardSummary {
  uniqueProductCount: number;
  totalActiveStock: number;
  freshBatchCount: number;
  expiringBatchCount: number;
  expiredBatchCount: number;
  freshStockUnits: number;
  expiringStockUnits: number;
  expiredStockUnits: number;
  estimatedLossInr: number | null;
  hasValidCostData: boolean;
}
