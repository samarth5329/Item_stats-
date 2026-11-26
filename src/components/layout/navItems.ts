import {
  BarChart3,
  Bell,
  CalendarClock,
  History,
  LayoutDashboard,
  Package,
  Settings,
  LucideIcon,
} from 'lucide-react';
import { TranslationDictionary } from '@/src/i18n/types';

export interface NavItemConfig {
  id: keyof TranslationDictionary['nav'];
  path: string;
  icon: LucideIcon;
}

export const NAV_ITEMS: NavItemConfig[] = [
  { id: 'dashboard', path: '/', icon: LayoutDashboard },
  { id: 'inventory', path: '/inventory', icon: Package },
  { id: 'expiryMonitor', path: '/expiry-monitor', icon: CalendarClock },
  { id: 'stockHistory', path: '/stock-history', icon: History },
  { id: 'notifications', path: '/notifications', icon: Bell },
  { id: 'insights', path: '/insights', icon: BarChart3 },
  { id: 'settings', path: '/settings', icon: Settings },
];
