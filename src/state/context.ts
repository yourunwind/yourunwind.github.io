import { createContext, useContext, type Dispatch } from 'react';
import type { Action } from './reducer';
import type { Activity, AppState } from '../lib/types';

export interface AppCtx {
  state: AppState;
  dispatch: Dispatch<Action>;
  today: string;
}

export const AppContext = createContext<AppCtx | null>(null);

export function useApp(): AppCtx {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside <AppProvider>');
  return ctx;
}

export type Route =
  | '/'
  | '/history'
  | '/nutrition'
  | '/hydration'
  | '/study'
  | '/timer'
  | '/balance'
  | '/milestones'
  | '/profile';

export const ROUTES: Route[] = [
  '/',
  '/history',
  '/nutrition',
  '/hydration',
  '/study',
  '/timer',
  '/balance',
  '/milestones',
  '/profile',
];

export type ToastTone = 'success' | 'danger' | 'info' | 'warning';

export interface ToastInput {
  message: string;
  tone?: ToastTone;
  actionLabel?: string;
  onAction?: () => void;
  duration?: number;
}

export interface ActivityPrefill {
  date?: string;
  activity?: string;
  minutes?: number;
  notes?: string;
  source?: Activity['source'];
  /** Called after a prefilled entry is saved (e.g. to reset the timer). */
  onSaved?: (a: Activity) => void;
}

export type ModalKind = 'goal' | 'reminders' | 'import' | 'sync' | null;

export interface UICtx {
  route: Route;
  query: URLSearchParams;
  navigate: (route: Route, query?: Record<string, string>) => void;
  openLog: (prefill?: ActivityPrefill) => void;
  openEdit: (a: Activity) => void;
  toast: (t: ToastInput) => void;
  openModal: (kind: Exclude<ModalKind, null>) => void;
  closeModal: () => void;
}

export const UIContext = createContext<UICtx | null>(null);

export function useUI(): UICtx {
  const ctx = useContext(UIContext);
  if (!ctx) throw new Error('useUI must be used inside <UIProvider>');
  return ctx;
}
