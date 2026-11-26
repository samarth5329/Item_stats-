import { ExpiryStatus, StockStatus } from '@/src/types';

export const SHOP_TIMEZONE = 'Asia/Kolkata';
export const DEFAULT_WARNING_DAYS = 5;
export const DEFAULT_LOW_STOCK_THRESHOLD = 5;

const ISO_DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Validates whether a string is a real YYYY-MM-DD calendar date.
 */
export function isValidDateString(value: string): boolean {
  if (!ISO_DATE_REGEX.test(value)) {
    return false;
  }
  const [yearStr, monthStr, dayStr] = value.split('-');
  const year = Number(yearStr);
  const month = Number(monthStr);
  const day = Number(dayStr);

  if (month < 1 || month > 12 || day < 1 || day > 31) {
    return false;
  }

  const check = new Date(Date.UTC(year, month - 1, day));
  return (
    check.getUTCFullYear() === year &&
    check.getUTCMonth() === month - 1 &&
    check.getUTCDate() === day
  );
}

/**
 * Parses a YYYY-MM-DD calendar date into UTC midnight milliseconds.
 * Using UTC midnight strictly for calendar-date arithmetic ensures
 * browser local timezone shifts never alter expiry day boundaries.
 */
function parseCalendarDateUtcMs(dateStr: string): number {
  if (!isValidDateString(dateStr)) {
    throw new Error(`Invalid calendar date string: "${dateStr}". Expected YYYY-MM-DD.`);
  }
  const [year, month, day] = dateStr.split('-').map(Number);
  return Date.UTC(year, month - 1, day);
}

/**
 * Returns the current calendar date (YYYY-MM-DD) in the shop's timezone (default Asia/Kolkata).
 */
export function getShopLocalDateString(
  date: Date = new Date(),
  timeZone: string = SHOP_TIMEZONE
): string {
  const formatter = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  return formatter.format(date);
}

/**
 * Returns the current hour (0-23) in the shop's timezone.
 */
export function getShopLocalHour(
  date: Date = new Date(),
  timeZone: string = SHOP_TIMEZONE
): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hour: 'numeric',
    hour12: false,
  }).formatToParts(date);
  const hourPart = parts.find((p) => p.type === 'hour')?.value ?? '9';
  return Number(hourPart) % 24;
}

/**
 * Determines greeting period based on shop-local time in Asia/Kolkata.
 */
export function getShopGreetingPeriod(
  date: Date = new Date(),
  timeZone: string = SHOP_TIMEZONE
): 'morning' | 'afternoon' | 'evening' {
  const hour = getShopLocalHour(date, timeZone);
  if (hour < 12) return 'morning';
  if (hour < 17) return 'afternoon';
  return 'evening';
}

/**
 * Formats a Date or YYYY-MM-DD string for display in the shop's calendar context.
 */
export function formatShopDisplayDate(
  input: Date | string = new Date(),
  locale: 'en' | 'kn' = 'en',
  timeZone: string = SHOP_TIMEZONE
): string {
  const intlLocale = locale === 'kn' ? 'kn-IN' : 'en-IN';
  if (typeof input === 'string') {
    if (!isValidDateString(input)) return input;
    const utcMs = parseCalendarDateUtcMs(input);
    return new Intl.DateTimeFormat(intlLocale, {
      timeZone: 'UTC',
      weekday: 'short',
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    }).format(new Date(utcMs));
  }

  return new Intl.DateTimeFormat(intlLocale, {
    timeZone,
    weekday: 'short',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(input);
}

/**
 * Formats a Date or ISO timestamp for display with shop-local time in Asia/Kolkata.
 */
export function formatShopDisplayDateTime(
  input: Date | string,
  locale: 'en' | 'kn' = 'en',
  timeZone: string = SHOP_TIMEZONE
): string {
  const intlLocale = locale === 'kn' ? 'kn-IN' : 'en-IN';
  const parsed = typeof input === 'string' ? new Date(input) : input;
  if (Number.isNaN(parsed.getTime())) {
    return typeof input === 'string' ? input : '';
  }
  return new Intl.DateTimeFormat(intlLocale, {
    timeZone,
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  }).format(parsed);
}

/**
 * Calculates whole calendar days between two YYYY-MM-DD dates (toDateStr - fromDateStr).
 */
export function diffCalendarDays(fromDateStr: string, toDateStr: string): number {
  const fromMs = parseCalendarDateUtcMs(fromDateStr);
  const toMs = parseCalendarDateUtcMs(toDateStr);
  return Math.round((toMs - fromMs) / 86_400_000);
}

/**
 * Dynamically derives expiry status and remaining days from a batch's expiry date.
 * Never depends on browser timezone or stored mutable status flags.
 */
export function classifyBatchExpiry(
  expiryDateStr: string,
  warningPeriodDays: number = DEFAULT_WARNING_DAYS,
  todayStr: string = getShopLocalDateString()
): { status: ExpiryStatus; daysRemaining: number } {
  const safeWarningDays = Math.max(1, Math.floor(warningPeriodDays));
  const daysRemaining = diffCalendarDays(todayStr, expiryDateStr);

  if (daysRemaining < 0) {
    return { status: 'expired', daysRemaining };
  }
  if (daysRemaining === 0) {
    return { status: 'expiring_today', daysRemaining };
  }
  if (daysRemaining <= safeWarningDays) {
    return { status: 'expiring_soon', daysRemaining };
  }
  return { status: 'fresh', daysRemaining };
}

/**
 * Derives stock availability status independently from expiry status.
 */
export function classifyStockStatus(
  quantityRemaining: number,
  lowStockThreshold: number = DEFAULT_LOW_STOCK_THRESHOLD
): StockStatus {
  if (quantityRemaining <= 0) {
    return 'out_of_stock';
  }
  if (quantityRemaining <= lowStockThreshold) {
    return 'low_stock';
  }
  return 'in_stock';
}
