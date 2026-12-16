/** Shared domain types for FitStreak. Pure data — no runtime code. */

export const PRESET_ACTIVITIES = [
  'Walking',
  'Running',
  'Cycling',
  'Sports',
  'Yoga',
  'Strength',
  'Stretching',
  'Dance',
  'Swimming',
] as const;

export type PresetActivity = (typeof PRESET_ACTIVITIES)[number];

export type Energy = 1 | 2 | 3 | 4 | 5;

export const ENERGY_LABELS: Record<Energy, string> = {
  1: 'Drained',
  2: 'Low',
  3: 'Steady',
  4: 'Energized',
  5: 'Charged',
};

export type EntrySource = 'manual' | 'timer' | 'import' | 'sample';

export interface Activity {
  id: string;
  /** Local calendar date, YYYY-MM-DD */
  date: string;
  /** Preset name or custom activity text (<= 40 chars) */
  activity: string;
  /** Whole minutes, 1..1440 */
  minutes: number;
  energy: Energy;
  notes: string;
  /** Epoch ms when the entry was created — tie-breaker for sorting */
  createdAt: number;
  source?: EntrySource;
}

export type ActivityDraft = Omit<Activity, 'id' | 'createdAt'>;

export type Climate = 'temperate' | 'warm' | 'hot';
export type Theme = 'light' | 'dark';

export const RINGTONE_IDS = ['chime', 'alarm', 'marimba'] as const;
export type Ringtone = (typeof RINGTONE_IDS)[number];

export interface Settings {
  name: string;
  weeklyGoal: number;
  sleepTarget: number;
  studyTarget: number;
  recoveryTarget: number;
  weightKg: number;
  calorieGoal: number;
  climate: Climate;
  theme: Theme;
  soundOn: boolean;
  /** Sound played when a timer ends or a reminder fires. */
  ringtone: Ringtone;
}

export interface DayBalance {
  date: string;
  sleepHours: number;
  studyHours: number;
  recoveryMin: number;
}

export interface WaterLog {
  id: string;
  date: string;
  ml: number;
  createdAt: number;
}

export type MealSlot = 'Breakfast' | 'Lunch' | 'Dinner' | 'Snack';
export const MEAL_SLOTS: MealSlot[] = ['Breakfast', 'Lunch', 'Dinner', 'Snack'];

export type Cuisine =
  | 'Indian'
  | 'Asian'
  | 'European'
  | 'American'
  | 'Middle Eastern'
  | 'Latin American'
  | 'African'
  | 'Mediterranean';

export const CUISINES: Cuisine[] = [
  'Indian',
  'Asian',
  'European',
  'American',
  'Middle Eastern',
  'Latin American',
  'African',
  'Mediterranean',
];

export interface Dish {
  id: string;
  name: string;
  cuisine: Cuisine | 'Homemade';
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  serving: string;
  veg: boolean;
}

export interface FoodLog {
  id: string;
  date: string;
  slot: MealSlot;
  dishId: string | null;
  name: string;
  cuisine: string;
  servings: number;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  veg: boolean;
  createdAt: number;
}

export type StudyMode = 'pomodoro' | 'exam' | 'deep' | 'custom' | 'stopwatch';

/** Diet filter for the dish catalog. */
export type Diet = 'all' | 'veg' | 'nonveg';

export interface StudySession {
  id: string;
  date: string;
  subject: string;
  minutes: number;
  mode: StudyMode | 'manual';
  createdAt: number;
}

export interface StudyTask {
  id: string;
  text: string;
  done: boolean;
  createdAt: number;
}

export interface StudyTimerState {
  mode: StudyMode;
  phase: 'focus' | 'break';
  running: boolean;
  startedAt: number | null;
  accumulatedMs: number;
  subject: string;
  cycles: number;
  /** Focus length for the Custom mode, 1–240 min. */
  customFocusMin: number;
  /** Break length for the Custom mode, 0–60 min (0 = no break). */
  customBreakMin: number;
}

export interface MoveTimerState {
  running: boolean;
  startedAt: number | null;
  accumulatedMs: number;
  /** Preset label, e.g. "Desk Stretch" */
  label: string;
  activity: string;
  targetMin: number | null;
  isBreak: boolean;
}

export interface ReminderSettings {
  hydration: boolean;
  movement: boolean;
  posture: boolean;
  sleep: boolean;
  hydrationEveryMin: number;
  movementEveryMin: number;
  postureEveryMin: number;
  sleepAt: string; // HH:MM
}

export interface AppState {
  version: 1;
  activities: Activity[];
  settings: Settings;
  balance: Record<string, DayBalance>;
  water: WaterLog[];
  food: FoodLog[];
  customDishes: Dish[];
  study: StudySession[];
  tasks: StudyTask[];
  studyTimer: StudyTimerState;
  moveTimer: MoveTimerState;
  breaksCompleted: number;
  reminders: ReminderSettings;
}
