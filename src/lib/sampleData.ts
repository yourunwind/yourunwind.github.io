/**
 * Deterministic, fictional sample data for a made-up student ("Kiran").
 * Generated relative to `today` so the dashboard always looks alive,
 * and identical every time for the same date. No real personal details.
 */
import { addDays, parseISODate } from './dates';
import { emptyState } from './defaults';
import { dishById } from './foodCatalog';
import { scaleDish } from './nutrition';
import type { Activity, AppState, DayBalance, Energy, FoodLog, MealSlot, StudySession, WaterLog } from './types';

type ActRow = [daysAgo: number, activity: string, minutes: number, energy: Energy, notes: string, hour: number];

const ACTIVITIES: ActRow[] = [
  [0, 'Walking', 20, 4, 'Walked to tuition with friends', 7],
  [1, 'Cycling', 35, 5, 'Evening ride around the lake', 18],
  [2, 'Yoga', 20, 4, 'Post-study stretch flow', 21],
  [4, 'Sports', 50, 5, 'Inter-house football practice', 16],
  [4, 'Stretching', 10, 3, 'Cool-down after football', 17],
  [5, 'Running', 25, 3, 'Track laps after school', 17],
  [6, 'Walking', 30, 3, 'Campus walk between classes', 12],
  [7, 'Running', 30, 4, 'Morning jog before school', 6],
  [8, 'Dance', 40, 5, 'Dance club rehearsal', 17],
  [10, 'Walking', 25, 3, 'Walked the dog', 19],
  [11, 'Cycling', 45, 4, 'Cycled to the library', 15],
  [13, 'Swimming', 30, 5, 'Pool session with cousins', 10],
  [15, 'Walking', 20, 3, '', 18],
  [16, 'Strength', 30, 4, 'Bodyweight circuit at home', 19],
  [18, 'Sports', 60, 5, 'Badminton doubles', 16],
  [20, 'Yoga', 15, 3, 'Morning sun salutations', 7],
  [22, 'Walking', 30, 3, 'Evening walk', 19],
  [24, 'Cycling', 20, 3, '', 17],
  [26, 'Dance', 30, 4, 'Freestyle practice', 18],
];

// [sleep, study, recovery] for today (index 0) back to 6 days ago
const BALANCE: [number, number, number][] = [
  [7.5, 3, 15],
  [6.5, 4.5, 20],
  [8, 2, 30],
  [7, 5, 10],
  [6, 3.5, 25],
  [7.5, 4, 20],
  [8, 2.5, 15],
];

const WATER: number[][] = [
  [250, 500, 250, 250],
  [500, 250, 500, 500, 250],
  [250, 250, 500, 750],
  [500, 500, 250],
  [750, 500, 500, 500],
  [250, 500, 500, 250, 250],
  [500, 750, 500],
];

const FOOD: [daysAgo: number, slot: MealSlot, dishId: string, servings: number][] = [
  [0, 'Breakfast', 'in-poha', 1],
  [0, 'Breakfast', 'in-masala-chai', 1],
  [0, 'Lunch', 'in-rajma-chawal', 1],
  [0, 'Snack', 'in-sprouts-chaat', 1],
  [1, 'Breakfast', 'in-moong-dal-chilla', 1],
  [1, 'Lunch', 'md-chickpea-and-feta-quinoa-bowl', 1],
  [1, 'Snack', 'am-greek-yogurt-parfait', 1],
  [1, 'Dinner', 'in-palak-paneer', 1],
  [1, 'Dinner', 'in-mixed-veg-sabzi-with-roti', 1],
];

const STUDY: [daysAgo: number, subject: string, minutes: number, mode: StudySession['mode']][] = [
  [0, 'Math', 50, 'deep'],
  [0, 'Physics', 25, 'pomodoro'],
  [1, 'Chemistry', 45, 'exam'],
  [1, 'English', 50, 'deep'],
  [1, 'Math', 25, 'pomodoro'],
  [2, 'Biology', 50, 'deep'],
  [3, 'Physics', 45, 'exam'],
  [3, 'Math', 50, 'deep'],
  [4, 'History', 25, 'pomodoro'],
  [5, 'Computer Science', 50, 'deep'],
  [6, 'Chemistry', 25, 'pomodoro'],
];

/** Stable timestamp for a local date + hour, independent of the machine clock. */
function stamp(date: string, hour: number, minute = 0): number {
  const p = parseISODate(date)!;
  return Date.UTC(p.y, p.m - 1, p.d, hour, minute);
}

export function buildSampleState(today: string, theme: AppState['settings']['theme'] = 'light'): AppState {
  const state = emptyState(theme);
  state.settings = {
    ...state.settings,
    name: 'Kiran',
    weeklyGoal: 300,
    sleepTarget: 8,
    studyTarget: 4,
    recoveryTarget: 20,
    weightKg: 55,
    calorieGoal: 2000,
    climate: 'warm',
    theme,
  };

  state.activities = ACTIVITIES.map(([ago, activity, minutes, energy, notes, hour], i): Activity => {
    const date = addDays(today, -ago);
    return {
      id: `act_sample${String(i).padStart(3, '0')}`,
      date,
      activity,
      minutes,
      energy,
      notes,
      createdAt: stamp(date, hour, i),
      source: 'sample',
    };
  });

  const balance: Record<string, DayBalance> = {};
  BALANCE.forEach(([sleepHours, studyHours, recoveryMin], ago) => {
    const date = addDays(today, -ago);
    balance[date] = { date, sleepHours, studyHours, recoveryMin };
  });
  state.balance = balance;

  const water: WaterLog[] = [];
  WATER.forEach((cups, ago) => {
    const date = addDays(today, -ago);
    cups.forEach((ml, j) => water.push({ id: `wat_sample${ago}${j}`, date, ml, createdAt: stamp(date, 8 + j * 2) }));
  });
  state.water = water;

  const food: FoodLog[] = [];
  FOOD.forEach(([ago, slot, dishId, servings], i) => {
    const dish = dishById(dishId);
    if (!dish) return;
    const date = addDays(today, -ago);
    food.push({
      id: `food_sample${String(i).padStart(3, '0')}`,
      date,
      slot,
      dishId: dish.id,
      name: dish.name,
      cuisine: dish.cuisine,
      servings,
      ...scaleDish(dish, servings),
      veg: dish.veg,
      createdAt: stamp(date, 8 + i),
    });
  });
  state.food = food;

  state.study = STUDY.map(([ago, subject, minutes, mode], i) => {
    const date = addDays(today, -ago);
    return { id: `study_sample${String(i).padStart(3, '0')}`, date, subject, minutes, mode, createdAt: stamp(date, 15 + (i % 5)) };
  });

  state.tasks = [
    { id: 'task_sample1', text: 'Finish physics worksheet (ch. 4)', done: true, createdAt: stamp(today, 9) },
    { id: 'task_sample2', text: 'Revise trigonometric identities', done: false, createdAt: stamp(today, 10) },
    { id: 'task_sample3', text: 'Read English chapter 5 + notes', done: false, createdAt: stamp(today, 11) },
  ];
  state.studyTimer = { ...state.studyTimer, subject: 'Math' };
  state.breaksCompleted = 4;
  return state;
}
