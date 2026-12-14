import type { AppState, MoveTimerState, ReminderSettings, Settings, StudyTimerState } from './types';

export const DEFAULT_SETTINGS: Settings = {
  name: 'Student',
  weeklyGoal: 300,
  sleepTarget: 8,
  studyTarget: 4,
  recoveryTarget: 20,
  weightKg: 55,
  calorieGoal: 2000,
  climate: 'temperate',
  theme: 'light',
  soundOn: true,
  ringtone: 'chime',
};

export const DEFAULT_STUDY_TIMER: StudyTimerState = {
  mode: 'pomodoro',
  phase: 'focus',
  running: false,
  startedAt: null,
  accumulatedMs: 0,
  subject: 'Math',
  cycles: 0,
  customFocusMin: 30,
  customBreakMin: 5,
};

/** Limits for the custom study timer and custom movement target. */
export const CUSTOM_FOCUS = { min: 1, max: 240 } as const;
export const CUSTOM_BREAK = { min: 0, max: 60 } as const;
export const CUSTOM_MOVE = { min: 1, max: 240 } as const;

export const DEFAULT_MOVE_TIMER: MoveTimerState = {
  running: false,
  startedAt: null,
  accumulatedMs: 0,
  label: 'Free movement',
  activity: 'Walking',
  targetMin: null,
  isBreak: false,
};

export const DEFAULT_REMINDERS: ReminderSettings = {
  hydration: false,
  movement: false,
  posture: false,
  sleep: false,
  hydrationEveryMin: 60,
  movementEveryMin: 45,
  postureEveryMin: 30,
  sleepAt: '22:30',
};

export function emptyState(theme: Settings['theme'] = 'light'): AppState {
  return {
    version: 1,
    activities: [],
    settings: { ...DEFAULT_SETTINGS, theme },
    balance: {},
    water: [],
    food: [],
    customDishes: [],
    study: [],
    tasks: [],
    studyTimer: { ...DEFAULT_STUDY_TIMER },
    moveTimer: { ...DEFAULT_MOVE_TIMER },
    breaksCompleted: 0,
    reminders: { ...DEFAULT_REMINDERS },
  };
}

export interface MovePreset {
  id: string;
  label: string;
  activity: string;
  minutes: number;
  isBreak: boolean;
  blurb: string;
}

/** A running Movement Timer for a preset, started at `now`. */
export function movePresetTimer(p: MovePreset, now: number): MoveTimerState {
  return { running: true, startedAt: now, accumulatedMs: 0, label: p.label, activity: p.activity, targetMin: p.minutes, isBreak: p.isBreak };
}

export const MOVE_PRESETS: MovePreset[] = [
  { id: 'stretch5', label: 'Desk Stretch', activity: 'Stretching', minutes: 5, isBreak: true, blurb: 'Neck, shoulders, wrists & hips' },
  { id: 'stairs10', label: 'Stair Climb', activity: 'Walking', minutes: 10, isBreak: true, blurb: 'Up & down a few flights' },
  { id: 'walk15', label: 'Campus Walk', activity: 'Walking', minutes: 15, isBreak: true, blurb: 'Loop the block or the corridor' },
  { id: 'yoga20', label: 'Yoga Flow', activity: 'Yoga', minutes: 20, isBreak: false, blurb: 'Sun salutations & breathing' },
  { id: 'hiit20', label: 'Bodyweight Circuit', activity: 'Strength', minutes: 20, isBreak: false, blurb: 'Squats, push-ups, planks' },
  { id: 'dance10', label: 'Dance Break', activity: 'Dance', minutes: 10, isBreak: true, blurb: 'Three favourite songs' },
];
