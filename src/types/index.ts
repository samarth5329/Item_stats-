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

export type TimeFilter = '7d' | '30d' | '90d' | 'this_month' | 'this_year' | 'all';

export interface AnalyticsSummaryMetrics {
  totalProducts: number;
  totalInventoryQuantity: number;
  activeBatchCount: number;
  expiredStockUnits: number;
  expiringSoonUnits: number;
  totalRecordedWastageUnits: number;
  totalEstimatedLossInr: number;
  wastagePercentage: number;
}

export interface WastageReasonItem {
  reasonKey: 'expired' | 'damaged' | 'adjustment_loss' | 'return_loss';
  label: string;
  quantity: number;
  estimatedLoss: number;
  percentageOfWastage: number;
}

export interface ProductLossItem {
  productId: string;
  productName: string;
  category: string;
  unit: string;
  quantityWasted: number;
  expiredOnShelfUnits?: number;
  estimatedLoss: number;
  eventCount: number;
  primaryReason: string;
}

export interface CategoryLossItem {
  category: string;
  quantityWasted: number;
  estimatedLoss: number;
  percentageOfLoss: number;
}

export interface TimelineBucket {
  periodKey: string;
  label: string;
  wastedUnits: number;
  estimatedLoss: number;
  movementCount: number;
}

export interface MovementTypeSummary {
  movementType: MovementType | 'initial_received';
  label: string;
  quantity: number;
  count: number;
}

export type InsightType = 'high_loss' | 'high_waste' | 'expiry_risk' | 'category_loss' | 'positive';

export interface ProductInsight {
  id: string;
  type: InsightType;
  title: string;
  message: string;
  productId?: string;
  targetRoute?: string;
  severity: 'high' | 'medium' | 'info' | 'positive';
}

export type RecommendationCategory =
  | 'restock_suggested'
  | 'purchase_cautiously'
  | 'overstocked'
  | 'at_risk'
  | 'insufficient_data';

export type RecommendationConfidence =
  | 'high'
  | 'moderate'
  | 'limited'
  | 'insufficient';

export interface SmartPurchaseRecommendation {
  id: string;
  productId: string;
  productName: string;
  category: string;
  unit: string;
  imageUrl?: string;
  supplier?: string;
  recommendationCategory: RecommendationCategory;
  confidence: RecommendationConfidence;
  currentStock: number;
  sellableStock: number;
  expiredUnits: number;
  expiringSoonUnits: number;
  earliestExpiryDate: string | null;
  earliestDaysRemaining: number | null;
  totalBatchesCount: number;
  completedBatchesCount: number;
  batchesWithWastageCount: number;
  batchesWithExpiryWastageCount: number;
  totalReceivedUnits: number;
  totalWastedUnits: number;
  wastageRatePercent: number;
  estimatedFinancialLossInr: number;
  suggestedPurchaseQty: number | null;
  actionTitle: string;
  explanation: string;
  quantityNote: string;
}

export interface RecommendationEngineResult {
  recommendations: SmartPurchaseRecommendation[];
  excludedDemoCount: number;
  countsByCategory: Record<RecommendationCategory | 'all', number>;
}
