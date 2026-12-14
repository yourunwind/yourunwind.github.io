import { useCallback, useEffect, useMemo, useReducer, useRef, useState, type ComponentType } from 'react';
import { reducer } from './state/reducer';
import { loadState, saveState, STORAGE_KEY } from './state/storage';
import { AppContext, ROUTES, UIContext, type ActivityPrefill, type ModalKind, type Route, type ToastInput, type UICtx } from './state/context';
import { useToday } from './hooks/useClock';
import { useMoveAlarmEngine, useReminderEngine, useStudyEngine } from './hooks/useEngines';
import { sanitizeState } from './lib/backup';
import { unlockAudio } from './lib/sound';
import type { Activity } from './lib/types';
import { Shell } from './components/layout/Shell';
import { ToastViewport, type ToastItem } from './components/ui/Toasts';
import { ActivityFormModal } from './components/ActivityForm';
import { GoalModal, HealthImportModal, RemindersModal, SyncModal } from './components/modals/AppModals';
import { Dashboard } from './views/Dashboard';
import { History } from './views/History';
import { Nutrition } from './views/Nutrition';
import { Hydration } from './views/Hydration';
import { Study } from './views/Study';
import { MoveTimer } from './views/MoveTimer';
import { Balance } from './views/Balance';
import { Milestones } from './views/Milestones';
import { Profile } from './views/Profile';

interface HashLocation {
  route: Route;
  search: string;
}

/** Parse `#/history?type=Cycling`. Returns null for non-route hashes like `#main` (skip link). */
function parseHash(hash: string): HashLocation | null {
  if (hash === '' || hash === '#') return { route: '/', search: '' };
  if (!hash.startsWith('#/')) return null;
  const [path, search = ''] = hash.slice(1).split('?');
  const route = (ROUTES as string[]).includes(path) ? (path as Route) : '/';
  return { route, search };
}

const VIEWS: Record<Route, ComponentType> = {
  '/': Dashboard,
  '/history': History,
  '/nutrition': Nutrition,
  '/hydration': Hydration,
  '/study': Study,
  '/timer': MoveTimer,
  '/balance': Balance,
  '/milestones': Milestones,
  '/profile': Profile,
};

export function App() {
  const today = useToday();
  const [boot] = useState(() => loadState(today));
  const [state, dispatch] = useReducer(reducer, boot.state);
  const lastSaved = useRef<string | null>(null);
  const warnedStorage = useRef(false);

  /* ---------- toasts ---------- */
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const nextToast = useRef(1);
  const dismissToast = useCallback((id: number) => setToasts((list) => list.filter((t) => t.id !== id)), []);
  const toast = useCallback((t: ToastInput) => {
    const id = nextToast.current++;
    setToasts((list) => [...list.slice(-2), { id, message: t.message, tone: t.tone ?? 'success', actionLabel: t.actionLabel, onAction: t.onAction, duration: t.duration ?? (t.onAction ? 6000 : 3800) }]);
  }, []);

  /* ---------- persistence & cross-tab sync ---------- */
  useEffect(() => {
    const json = JSON.stringify(state);
    if (json === lastSaved.current) return;
    lastSaved.current = json;
    if (!saveState(state) && !warnedStorage.current) {
      warnedStorage.current = true;
      toast({ message: "Couldn't save to this browser's storage (full or blocked). Export a backup to keep your data.", tone: 'warning', duration: 9000 });
    }
  }, [state, toast]);

  useEffect(() => {
    const onStorage = (e: StorageEvent) => {
      if (e.key !== STORAGE_KEY || e.newValue === null || e.newValue === lastSaved.current) return;
      try {
        const next = sanitizeState(JSON.parse(e.newValue), today).state;
        lastSaved.current = JSON.stringify(next);
        dispatch({ type: 'state/replace', state: next });
      } catch {
        /* ignore malformed writes from other tabs */
      }
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, [today]);

  /* ---------- theme ---------- */
  const theme = state.settings.theme;
  useEffect(() => {
    const root = document.documentElement;
    root.classList.add('theme-transition');
    root.classList.toggle('dark', theme === 'dark');
    root.style.colorScheme = theme;
    document.querySelectorAll('meta[name="theme-color"]').forEach((m) => m.setAttribute('content', theme === 'dark' ? '#0a0d0b' : '#f5f6f2'));
    const id = window.setTimeout(() => root.classList.remove('theme-transition'), 350);
    return () => window.clearTimeout(id);
  }, [theme]);

  /* ---------- router ---------- */
  const [loc, setLoc] = useState<HashLocation>(() => parseHash(window.location.hash) ?? { route: '/', search: '' });
  useEffect(() => {
    const onHash = () => {
      const next = parseHash(window.location.hash);
      if (!next) return; // e.g. "#main" from the skip link — keep the current view
      setLoc((prev) => (prev.route === next.route && prev.search === next.search ? prev : next));
    };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);
  const firstRender = useRef(true);
  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
    document.getElementById('main')?.focus({ preventScroll: true });
  }, [loc]);

  const navigate = useCallback((route: Route, query?: Record<string, string>) => {
    const search = query ? new URLSearchParams(query).toString() : '';
    const hash = `#${route}${search ? `?${search}` : ''}`;
    if (window.location.hash === hash) return;
    window.location.hash = hash;
  }, []);

  /* ---------- activity modal ---------- */
  const [logOpen, setLogOpen] = useState(false);
  const [editing, setEditing] = useState<Activity | null>(null);
  const [prefill, setPrefill] = useState<ActivityPrefill | undefined>(undefined);
  const [formKey, setFormKey] = useState(0);
  const openLog = useCallback((p?: ActivityPrefill) => {
    setEditing(null);
    setPrefill(p);
    setFormKey((k) => k + 1);
    setLogOpen(true);
  }, []);
  const openEdit = useCallback((a: Activity) => {
    setEditing(a);
    setPrefill(undefined);
    setFormKey((k) => k + 1);
    setLogOpen(true);
  }, []);

  /* ---------- other modals ---------- */
  const [modal, setModal] = useState<ModalKind>(null);
  const [modalNonce, setModalNonce] = useState(0);
  const openModal = useCallback((kind: Exclude<ModalKind, null>) => {
    setModalNonce((n) => n + 1);
    setModal(kind);
  }, []);
  const closeModal = useCallback(() => setModal(null), []);

  /* ---------- engines ---------- */
  useStudyEngine(state, dispatch, toast);
  useMoveAlarmEngine(state, toast);
  useReminderEngine(state.reminders, state.settings, toast);

  /* ---------- audio unlock: browsers only allow sound after a tap or key press ---------- */
  useEffect(() => {
    const unlock = () => unlockAudio();
    window.addEventListener('pointerdown', unlock, { capture: true, passive: true });
    window.addEventListener('keydown', unlock, { capture: true, passive: true });
    return () => {
      window.removeEventListener('pointerdown', unlock, { capture: true });
      window.removeEventListener('keydown', unlock, { capture: true });
    };
  }, []);

  /* ---------- welcome ---------- */
  useEffect(() => {
    if (boot.firstRun) {
      const id = window.setTimeout(
        () => toast({ message: 'Welcome! Sample data for a fictional student is loaded — clear it any time in Personal Data.', tone: 'info', duration: 7000 }),
        900,
      );
      return () => window.clearTimeout(id);
    }
  }, [boot.firstRun, toast]);

  const query = useMemo(() => new URLSearchParams(loc.search), [loc.search]);
  const appCtx = useMemo(() => ({ state, dispatch, today }), [state, today]);
  const uiCtx = useMemo<UICtx>(
    () => ({ route: loc.route, query, navigate, openLog, openEdit, toast, openModal, closeModal }),
    [loc.route, query, navigate, openLog, openEdit, toast, openModal, closeModal],
  );

  const View = VIEWS[loc.route];

  return (
    <AppContext.Provider value={appCtx}>
      <UIContext.Provider value={uiCtx}>
        <Shell route={loc.route}>
          <View key={`${loc.route}?${loc.search}`} />
        </Shell>
        <ActivityFormModal open={logOpen} onClose={() => setLogOpen(false)} editing={editing} prefill={prefill} formKey={formKey} />
        <GoalModal key={`goal-${modalNonce}`} open={modal === 'goal'} onClose={closeModal} />
        <RemindersModal key={`rem-${modalNonce}`} open={modal === 'reminders'} onClose={closeModal} />
        <HealthImportModal key={`imp-${modalNonce}`} open={modal === 'import'} onClose={closeModal} />
        <SyncModal key={`sync-${modalNonce}`} open={modal === 'sync'} onClose={closeModal} />
        <ToastViewport toasts={toasts} onDismiss={dismissToast} />
      </UIContext.Provider>
    </AppContext.Provider>
  );
}
