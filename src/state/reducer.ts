/** Pure state reducer — every mutation of AppState goes through here. */
import { studyMinutesForDate, syncStudyHours } from '../lib/study';
import type {
  Activity,
  AppState,
  DayBalance,
  Dish,
  FoodLog,
  MoveTimerState,
  ReminderSettings,
  Settings,
  StudySession,
  StudyTask,
  StudyTimerState,
  WaterLog,
} from '../lib/types';

export type Action =
  | { type: 'activity/add'; activity: Activity }
  | { type: 'activity/update'; activity: Activity }
  | { type: 'activity/delete'; id: string }
  | { type: 'activity/restore'; activity: Activity }
  | { type: 'activity/importMany'; activities: Activity[] }
  | { type: 'settings/update'; patch: Partial<Settings> }
  | { type: 'balance/set'; entry: DayBalance }
  | { type: 'water/add'; log: WaterLog }
  | { type: 'water/remove'; id: string }
  | { type: 'food/add'; log: FoodLog }
  | { type: 'food/remove'; id: string }
  | { type: 'food/update'; log: FoodLog }
  | { type: 'dish/add'; dish: Dish }
  | { type: 'study/add'; session: StudySession }
  | { type: 'study/remove'; id: string }
  | { type: 'task/add'; task: StudyTask }
  | { type: 'task/toggle'; id: string }
  | { type: 'task/remove'; id: string }
  | { type: 'studyTimer/set'; timer: StudyTimerState }
  | { type: 'moveTimer/set'; timer: MoveTimerState }
  | { type: 'breaks/increment' }
  | { type: 'reminders/set'; reminders: ReminderSettings }
  | { type: 'state/replace'; state: AppState };

export function reducer(state: AppState, action: Action): AppState {
  switch (action.type) {
    case 'activity/add':
      return { ...state, activities: [...state.activities, action.activity] };
    case 'activity/update':
      return {
        ...state,
        activities: state.activities.map((a) => (a.id === action.activity.id ? action.activity : a)),
      };
    case 'activity/delete':
      return { ...state, activities: state.activities.filter((a) => a.id !== action.id) };
    case 'activity/restore':
      if (state.activities.some((a) => a.id === action.activity.id)) return state;
      return { ...state, activities: [...state.activities, action.activity] };
    case 'activity/importMany':
      return { ...state, activities: [...state.activities, ...action.activities] };
    case 'settings/update':
      return { ...state, settings: { ...state.settings, ...action.patch } };
    case 'balance/set':
      return { ...state, balance: { ...state.balance, [action.entry.date]: action.entry } };
    case 'water/add':
      return { ...state, water: [...state.water, action.log] };
    case 'water/remove':
      return { ...state, water: state.water.filter((w) => w.id !== action.id) };
    case 'food/add':
      return { ...state, food: [...state.food, action.log] };
    case 'food/remove':
      return { ...state, food: state.food.filter((f) => f.id !== action.id) };
    case 'food/update':
      return { ...state, food: state.food.map((f) => (f.id === action.log.id ? action.log : f)) };
    case 'dish/add':
      return { ...state, customDishes: [...state.customDishes, action.dish] };
    case 'study/add': {
      const study = [...state.study, action.session];
      const date = action.session.date;
      const entry = syncStudyHours(state.balance[date], date, studyMinutesForDate(study, date));
      return { ...state, study, balance: { ...state.balance, [date]: entry } };
    }
    case 'study/remove':
      return { ...state, study: state.study.filter((s) => s.id !== action.id) };
    case 'task/add':
      return { ...state, tasks: [...state.tasks, action.task] };
    case 'task/toggle':
      return { ...state, tasks: state.tasks.map((t) => (t.id === action.id ? { ...t, done: !t.done } : t)) };
    case 'task/remove':
      return { ...state, tasks: state.tasks.filter((t) => t.id !== action.id) };
    case 'studyTimer/set':
      return { ...state, studyTimer: action.timer };
    case 'moveTimer/set':
      return { ...state, moveTimer: action.timer };
    case 'breaks/increment':
      return { ...state, breaksCompleted: state.breaksCompleted + 1 };
    case 'reminders/set':
      return { ...state, reminders: action.reminders };
    case 'state/replace':
      return action.state;
    default:
      return state;
  }
}
