import {
  Award,
  BedDouble,
  Droplets,
  GraduationCap,
  History,
  LayoutDashboard,
  Timer,
  UserRound,
  UtensilsCrossed,
  type LucideIcon,
} from 'lucide-react';
import type { Route } from '../../state/context';

export interface NavItem {
  route: Route;
  label: string;
  short: string;
  icon: LucideIcon;
  description: string;
}

export const NAV_ITEMS: NavItem[] = [
  { route: '/', label: 'Dashboard', short: 'Home', icon: LayoutDashboard, description: 'Weekly progress, alerts & coach' },
  { route: '/history', label: 'Activity History', short: 'History', icon: History, description: 'Search, filter, edit & export' },
  { route: '/timer', label: 'Movement Timer', short: 'Timer', icon: Timer, description: 'Stopwatch & study-break presets' },
  { route: '/study', label: 'Study Zone', short: 'Study', icon: GraduationCap, description: 'Focus timer, tasks & sessions' },
  { route: '/nutrition', label: 'Food & Recovery', short: 'Food', icon: UtensilsCrossed, description: '380+ dishes & protein picks' },
  { route: '/hydration', label: 'Hydration', short: 'Water', icon: Droplets, description: 'Personal water goal & logger' },
  { route: '/balance', label: 'Sleep & Balance', short: 'Balance', icon: BedDouble, description: 'Sleep, study & recovery' },
  { route: '/milestones', label: 'Milestones', short: 'Badges', icon: Award, description: 'Tiers, credits & badges' },
  { route: '/profile', label: 'Personal Data', short: 'Profile', icon: UserRound, description: 'Targets, backup & import' },
];

/** The 4 primary tabs on mobile; everything else lives in the "More" sheet. */
export const MOBILE_PRIMARY: Route[] = ['/', '/history', '/timer', '/study'];

export function navItem(route: Route): NavItem {
  return NAV_ITEMS.find((n) => n.route === route) ?? NAV_ITEMS[0];
}
