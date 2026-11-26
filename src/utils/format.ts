import { Language } from '@/src/types';

export function formatINR(amount: number, language: Language = 'en'): string {
  const locale = language === 'kn' ? 'kn-IN' : 'en-IN';
  return new Intl.NumberFormat(locale, {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: amount % 1 === 0 ? 0 : 2,
  }).format(amount);
}

export function formatNumber(value: number, language: Language = 'en'): string {
  const locale = language === 'kn' ? 'kn-IN' : 'en-IN';
  return new Intl.NumberFormat(locale).format(value);
}

export function normalizeProductName(name: string): string {
  return name.trim().toLowerCase().replace(/\s+/g, ' ');
}
