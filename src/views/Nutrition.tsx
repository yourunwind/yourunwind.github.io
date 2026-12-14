import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { BookOpen, ChefHat, Drumstick, Leaf, Plus, Scale, Search, Sparkles, Trash2, Utensils, X, Zap } from 'lucide-react';
import { useApp, useUI } from '../state/context';
import { FOOD_CATALOG } from '../lib/foodCatalog';
import type { Recipe } from '../lib/recipes';
import { formatLong, lastNDays } from '../lib/dates';
import {
  dayNutrition,
  formatServings,
  proteinTargetG,
  recoveryPicks,
  rescaleLog,
  scaleAmount,
  scaledQty,
  scaleDish,
  searchDishes,
  SERVING_MAX,
  SERVING_MIN,
  SERVING_STEP,
} from '../lib/nutrition';
import { CUISINES, MEAL_SLOTS, type Cuisine, type Diet, type Dish, type FoodLog, type MealSlot } from '../lib/types';
import { uid } from '../lib/ids';
import { validateCustomDish, type CustomDishInput, type DishField, type FieldErrors } from '../lib/validation';
import { DayStrip } from '../components/DayStrip';
import { Button } from '../components/ui/Button';
import { Modal } from '../components/ui/Modal';
import { EmptyState, Field, PageHeader, ProgressBar, Segmented, SectionTitle, Stepper } from '../components/ui/primitives';
import { describedBy } from '../components/ui/aria';

const PAGE = 24;

type CuisineFilter = Cuisine | 'All' | 'Homemade';

type RecipeBook = ReadonlyMap<string, Recipe>;

/** The recipe text is a separate chunk: fetch it when the Food Planner opens. */
function useRecipes(): RecipeBook | null {
  const [book, setBook] = useState<RecipeBook | null>(null);
  useEffect(() => {
    let alive = true;
    import('../lib/recipes')
      .then((m) => {
        if (alive) setBook(m.RECIPES);
      })
      .catch(() => {
        /* offline and not cached: cards simply show no recipe */
      });
    return () => {
      alive = false;
    };
  }, []);
  return book;
}

const servingsLabel = (n: number) => `${formatServings(n)} serving${n === 1 ? '' : 's'}`;

function VegMark({ veg }: { veg: boolean }) {
  return (
    <span
      className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-md px-1.5 py-0.5 text-[10.5px] font-bold uppercase ${
        veg ? 'bg-success-soft text-success-text' : 'bg-danger-soft text-danger-text'
      }`}
    >
      <span
        className={`grid h-2.5 w-2.5 place-items-center rounded-[3px] border ${veg ? 'border-success-text' : 'border-danger-text'}`}
        aria-hidden="true"
      >
        <span className={`h-1 w-1 rounded-full ${veg ? 'bg-success-text' : 'bg-danger-text'}`} />
      </span>
      {veg ? 'Veg' : 'Non-veg'}
    </span>
  );
}

function MacroStat({ label, value, unit, sub }: { label: string; value: number; unit: string; sub?: string }) {
  return (
    <div className="min-w-0 rounded-2xl bg-surface-2 px-3 py-2.5">
      <p className="text-[11px] font-semibold tracking-wide text-ink-3 uppercase">{label}</p>
      <p className="tnum mt-0.5 text-lg font-extrabold text-ink">
        {value}
        <span className="ml-0.5 text-xs font-semibold text-ink-3">{unit}</span>
      </p>
      {sub && <p className="tnum truncate text-[11px] text-ink-3">{sub}</p>}
    </div>
  );
}

interface DishCardProps {
  dish: Dish;
  servings: number;
  onAdd: (d: Dish) => void;
  onRecipe: (d: Dish) => void;
  recipe: Recipe | undefined;
  /** Recipes still loading (built-in dishes only). */
  pending: boolean;
  slot: MealSlot;
  highlight?: boolean;
}

function DishCard({ dish, servings, onAdd, onRecipe, recipe, pending, slot, highlight }: DishCardProps) {
  const s = scaleDish(dish, servings);
  const portion = servings === 1 ? dish.serving : `${formatServings(servings)} × ${dish.serving}`;
  return (
    <div
      className={`group flex min-w-0 flex-col gap-2 rounded-2xl border p-3 transition-all hover:-translate-y-0.5 hover:shadow-[var(--shadow-card)] ${
        highlight ? 'border-accent/40 bg-accent-soft/40' : 'border-line bg-surface hover:border-line-strong'
      }`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="truncate font-semibold text-ink" title={dish.name}>
            {dish.name}
          </p>
          <p className="truncate text-xs text-ink-3">{dish.cuisine}</p>
        </div>
        <VegMark veg={dish.veg} />
      </div>
      <p className="flex min-h-5 min-w-0 items-center gap-1.5 text-[12.5px] text-ink-2">
        <Scale size={13} className="shrink-0 text-ink-3" aria-hidden="true" />
        <span className="sr-only">Quantity:</span>
        <span className="truncate">
          {recipe ? <b className="tnum font-semibold text-ink">{scaledQty(recipe.qty, servings)}</b> : pending ? <span className="text-ink-3">…</span> : null}
          {recipe ? ' · ' : ''}
          {portion}
        </span>
      </p>
      <div className="tnum flex flex-wrap gap-x-3 gap-y-0.5 text-[12.5px] text-ink-2">
        <span>
          <b className="font-bold text-ink">{s.calories}</b> kcal
        </span>
        <span>
          <b className="font-bold text-ink">{s.protein}</b>g P
        </span>
        <span>{s.carbs}g C</span>
        <span>{s.fat}g F</span>
      </div>
      <div className="mt-auto flex flex-wrap gap-1.5">
        <Button variant="soft" size="sm" icon={<Plus size={15} strokeWidth={2.6} />} onClick={() => onAdd(dish)} aria-label={`Add ${formatServings(servings)}× to ${slot}: ${dish.name}`}>
          Add to {slot}
        </Button>
        {recipe && (
          <Button variant="ghost" size="sm" icon={<BookOpen size={15} />} onClick={() => onRecipe(dish)} aria-label={`Recipe for ${dish.name}`}>
            Recipe
          </Button>
        )}
      </div>
    </div>
  );
}

interface RecipeViewProps {
  dish: Dish;
  recipe: Recipe;
  servings: number;
  onServings: (n: number) => void;
}

function RecipeView({ dish, recipe, servings, onServings }: RecipeViewProps) {
  const s = scaleDish(dish, servings);
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-2 text-[13px] text-ink-3">
        <VegMark veg={dish.veg} />
        <span>{dish.cuisine}</span>
        <span aria-hidden="true">·</span>
        <span className="tnum">
          {s.calories} kcal · {s.protein}g protein · {s.carbs}g carbs · {s.fat}g fat
        </span>
      </div>

      <div className="grid gap-3 rounded-2xl bg-surface-2 p-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
        <div className="min-w-0">
          <p className="eyebrow">Quantity</p>
          <p className="tnum mt-0.5 text-2xl font-extrabold tracking-tight text-ink">{scaledQty(recipe.qty, servings)}</p>
          <p className="text-[13px] text-ink-3">
            {servingsLabel(servings)} · one serving is {dish.serving} (about {recipe.qty})
          </p>
        </div>
        <div className="flex items-center gap-2">
          <span className="text-xs font-semibold text-ink-3">Servings</span>
          <Stepper value={servings} onChange={onServings} min={SERVING_MIN} max={SERVING_MAX} step={SERVING_STEP} label="Servings" unit="×" format={formatServings} className="bg-surface" />
        </div>
      </div>

      <section aria-labelledby="recipe-ing">
        <h3 id="recipe-ing" className="mb-2 text-sm font-bold text-ink">
          Ingredients <span className="font-medium text-ink-3">for {servingsLabel(servings)}</span>
        </h3>
        <ul className="divide-y divide-line rounded-2xl border border-line">
          {recipe.ingredients.map((ing, i) => (
            <li key={i} className="flex items-baseline justify-between gap-3 px-3 py-2 text-sm">
              <span className="min-w-0 text-ink-2">{ing.item}</span>
              <span className="tnum shrink-0 text-right font-semibold text-ink">{scaleAmount(ing.amount, servings)}</span>
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="recipe-steps">
        <h3 id="recipe-steps" className="mb-2 text-sm font-bold text-ink">
          Method
        </h3>
        <ol className="space-y-2.5">
          {recipe.steps.map((step, i) => (
            <li key={i} className="flex gap-3 text-sm leading-relaxed text-ink-2">
              <span className="tnum grid h-6 w-6 shrink-0 place-items-center rounded-full bg-accent-soft text-xs font-bold text-accent-text" aria-hidden="true">
                {i + 1}
              </span>
              <span className="min-w-0">{step}</span>
            </li>
          ))}
        </ol>
      </section>

      <p className="text-xs text-ink-3">Simple home-style method. Quantities are estimates and scale with servings; cooking times are per pan, so allow a little longer for bigger batches.</p>
    </div>
  );
}

const EMPTY_DISH: CustomDishInput = {
  name: '',
  serving: '1 bowl',
  calories: '',
  protein: '',
  carbs: '',
  fat: '',
  veg: null,
  slot: 'Lunch',
};

const DISH_ORDER: DishField[] = ['name', 'serving', 'calories', 'protein', 'carbs', 'fat', 'veg', 'slot'];

function CustomDishForm({ onSave, defaultSlot }: { onSave: (dish: Dish, slot: MealSlot, logNow: boolean) => void; defaultSlot: MealSlot }) {
  const [input, setInput] = useState<CustomDishInput>({ ...EMPTY_DISH, slot: defaultSlot });
  const [errors, setErrors] = useState<FieldErrors<DishField>>({});
  const [submitted, setSubmitted] = useState(false);
  const [logNow, setLogNow] = useState(true);

  const update = (patch: Partial<CustomDishInput>) => {
    const next = { ...input, ...patch };
    setInput(next);
    if (submitted) {
      const r = validateCustomDish(next);
      setErrors(r.ok ? {} : r.errors);
    }
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setSubmitted(true);
    const r = validateCustomDish(input);
    if (!r.ok) {
      setErrors(r.errors);
      const first = DISH_ORDER.find((f) => r.errors[f]);
      window.requestAnimationFrame(() => document.getElementById(`dish-${first}`)?.focus());
      return;
    }
    const v = r.value;
    onSave(
      {
        id: uid('dish'),
        name: v.name,
        cuisine: 'Homemade',
        serving: v.serving,
        calories: v.calories,
        protein: v.protein,
        carbs: v.carbs,
        fat: v.fat,
        veg: v.veg,
      },
      v.slot,
      logNow,
    );
  };

  const num = (key: 'calories' | 'protein' | 'carbs' | 'fat', label: string, unit: string, hint: string) => (
    <Field id={`dish-${key}`} label={label} error={errors[key]} hint={hint}>
      <div className="relative">
        <input
          id={`dish-${key}`}
          type="text"
          inputMode="decimal"
          autoComplete="off"
          value={input[key]}
          onChange={(e) => {
            const patch: Partial<CustomDishInput> = {};
            patch[key] = e.target.value;
            update(patch);
          }}
          aria-invalid={errors[key] ? true : undefined}
          aria-describedby={describedBy(`dish-${key}`, errors[key], true)}
          className="input tnum pr-12"
        />
        <span className="pointer-events-none absolute top-1/2 right-3.5 -translate-y-1/2 text-sm text-ink-3">{unit}</span>
      </div>
    </Field>
  );

  const errCount = Object.keys(errors).length;

  return (
    <form id="dish-form" onSubmit={submit} noValidate className="space-y-4">
      {errCount > 0 && (
        <div role="alert" className="rounded-2xl border border-danger/30 bg-danger-soft px-4 py-3 text-sm font-medium text-danger-text">
          Please fix {errCount} field{errCount === 1 ? '' : 's'} — the dish hasn't been saved.
        </div>
      )}
      <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_160px]">
        <Field id="dish-name" label="Dish name" error={errors.name} counter={`${input.name.trim().length}/40`}>
          <input
            id="dish-name"
            type="text"
            maxLength={60}
            value={input.name}
            placeholder="e.g. Mum's dal khichdi"
            onChange={(e) => update({ name: e.target.value })}
            aria-invalid={errors.name ? true : undefined}
            aria-describedby={describedBy('dish-name', errors.name)}
            className="input"
          />
        </Field>
        <Field id="dish-serving" label="Serving" error={errors.serving}>
          <input
            id="dish-serving"
            type="text"
            maxLength={40}
            value={input.serving}
            onChange={(e) => update({ serving: e.target.value })}
            aria-invalid={errors.serving ? true : undefined}
            aria-describedby={describedBy('dish-serving', errors.serving)}
            className="input"
          />
        </Field>
      </div>
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        {num('calories', 'Calories', 'kcal', '1–3000, whole')}
        {num('protein', 'Protein', 'g', '0–300')}
        {num('carbs', 'Carbs', 'g', '0–500')}
        {num('fat', 'Fat', 'g', '0–300')}
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field id="dish-veg" label="Type" error={errors.veg} as="fieldset">
          <div
            id="dish-veg"
            role="radiogroup"
            aria-labelledby="dish-veg-label"
            aria-describedby={describedBy('dish-veg', errors.veg)}
            tabIndex={-1}
            className="flex gap-2 outline-none"
          >
            {[
              { v: true, label: 'Vegetarian', icon: <Leaf size={15} /> },
              { v: false, label: 'Non-veg', icon: <Utensils size={15} /> },
            ].map((o) => (
              <button key={o.label} type="button" role="radio" aria-checked={input.veg === o.v} onClick={() => update({ veg: o.v })} className="chip flex-1 justify-center">
                {o.icon}
                {o.label}
              </button>
            ))}
          </div>
        </Field>
        <Field id="dish-slot" label="Meal slot" error={errors.slot}>
          <select id="dish-slot" value={input.slot} onChange={(e) => update({ slot: e.target.value })} className="input">
            {MEAL_SLOTS.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </Field>
      </div>
      <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm font-medium text-ink-2">
        <input type="checkbox" checked={logNow} onChange={(e) => setLogNow(e.target.checked)} className="h-5 w-5 accent-[var(--accent)]" />
        Also log one serving to the selected day
      </label>
    </form>
  );
}

export function Nutrition() {
  const { state, dispatch, today } = useApp();
  const { query, toast } = useUI();
  const days = lastNDays(today, 7);
  const qDate = query.get('date');
  const [date, setDate] = useState(qDate && days.includes(qDate) ? qDate : today);
  const [q, setQ] = useState('');
  const [cuisine, setCuisine] = useState<CuisineFilter>('All');
  const [diet, setDiet] = useState<Diet>('all');
  const [slot, setSlot] = useState<MealSlot>('Lunch');
  const [servings, setServings] = useState<number>(1);
  const [limit, setLimit] = useState(PAGE);
  const [dishOpen, setDishOpen] = useState(false);
  const [dishKey, setDishKey] = useState(0);
  const [recipeDish, setRecipeDish] = useState<Dish | null>(null);
  const [recipeOpen, setRecipeOpen] = useState(false);
  const [recipeServ, setRecipeServ] = useState(1);
  const recipes = useRecipes();

  const s = state.settings;
  const catalog = useMemo(() => [...state.customDishes, ...FOOD_CATALOG], [state.customDishes]);
  const results = useMemo(() => searchDishes(catalog, { query: q, cuisine, diet }), [catalog, q, cuisine, diet]);
  const visible = results.slice(0, limit);
  const recipeOf = (d: Dish) => recipes?.get(d.id);
  const isBuiltIn = (d: Dish) => d.cuisine !== 'Homemade';
  const activeRecipe = recipeDish ? recipeOf(recipeDish) : undefined;

  const totals = dayNutrition(state.food, date);
  const activeMin = state.activities.filter((a) => a.date === date).reduce((sum, a) => sum + a.minutes, 0);
  const proteinTarget = proteinTargetG(s.weightKg, activeMin);
  const plan = recoveryPicks(catalog, { activeMinutes: activeMin, proteinRemaining: proteinTarget - totals.protein, diet, limit: 6 });
  const logs = state.food.filter((f) => f.date === date).sort((a, b) => a.createdAt - b.createdAt);
  const foodDates = useMemo(() => new Set(state.food.map((f) => f.date)), [state.food]);
  const kcalLeft = s.calorieGoal - totals.calories;
  const macroKcal = totals.protein * 4 + totals.carbs * 4 + totals.fat * 9;
  const split = macroKcal > 0
    ? [
        { key: 'Protein', pct: (totals.protein * 4) / macroKcal, color: 'var(--recovery)' },
        { key: 'Carbs', pct: (totals.carbs * 4) / macroKcal, color: 'var(--sleep)' },
        { key: 'Fat', pct: (totals.fat * 9) / macroKcal, color: 'var(--effort)' },
      ]
    : [];

  const addDish = (d: Dish, toSlot: MealSlot = slot, serv: number = servings) => {
    const scaled = scaleDish(d, serv);
    const log: FoodLog = {
      id: uid('food'),
      date,
      slot: toSlot,
      dishId: d.id,
      name: d.name,
      cuisine: d.cuisine,
      servings: serv,
      ...scaled,
      veg: d.veg,
      createdAt: Date.now(),
    };
    dispatch({ type: 'food/add', log });
    toast({
      message: `Added ${serv === 1 ? '' : `${formatServings(serv)}× `}${d.name} to ${toSlot} · ${scaled.calories} kcal`,
      tone: 'success',
      actionLabel: 'Undo',
      onAction: () => dispatch({ type: 'food/remove', id: log.id }),
    });
  };

  /** Change the servings of a logged item; macros come from the dish when we still have it. */
  const setLogServings = (log: FoodLog, serv: number) => {
    const dish = log.dishId ? catalog.find((d) => d.id === log.dishId) : undefined;
    const next = dish ? { ...log, servings: serv, ...scaleDish(dish, serv) } : rescaleLog(log, serv);
    dispatch({ type: 'food/update', log: next });
  };

  const openRecipe = (d: Dish, serv: number) => {
    setRecipeDish(d);
    setRecipeServ(serv);
    setRecipeOpen(true);
  };

  const removeLog = (log: FoodLog) => {
    dispatch({ type: 'food/remove', id: log.id });
    toast({
      message: `Removed ${log.name}`,
      tone: 'info',
      actionLabel: 'Undo',
      duration: 6000,
      onAction: () => dispatch({ type: 'food/add', log }),
    });
  };

  const cuisineOptions: CuisineFilter[] = ['All', ...CUISINES, ...(state.customDishes.length ? (['Homemade'] as const) : [])];

  return (
    <div className="animate-fade-up">
      <PageHeader
        title="Food Planner"
        subtitle={`${FOOD_CATALOG.length} dishes across ${CUISINES.length} cuisines · quantities, simple recipes and workout-aware picks`}
        actions={
          <Button
            variant="secondary"
            icon={<ChefHat size={17} />}
            onClick={() => {
              setDishKey((k) => k + 1);
              setDishOpen(true);
            }}
          >
            Custom dish
          </Button>
        }
      />

      <section className="card card-pad" aria-labelledby="nut-day">
        <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="nut-day" className="text-lg font-bold tracking-tight text-ink">
            {formatLong(date)}
          </h2>
          <p className="text-[13px] text-ink-3">
            {activeMin > 0 ? `${activeMin} active min → protein target ${proteinTarget} g` : `Rest day → protein target ${proteinTarget} g`}
          </p>
        </div>
        <DayStrip
          today={today}
          value={date}
          onChange={setDate}
          marked={foodDates}
          progress={(d) => dayNutrition(state.food, d).calories / s.calorieGoal}
          label="Choose a day to plan"
        />

        <div className="mt-5 grid gap-5 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
          <div>
            <div className="flex items-end justify-between gap-2">
              <p className="tnum text-[32px] leading-none font-extrabold tracking-tight text-ink">
                {totals.calories.toLocaleString()}
                <span className="ml-1 text-base font-semibold text-ink-3">/ {s.calorieGoal.toLocaleString()} kcal</span>
              </p>
              <p className={`tnum text-sm font-semibold ${kcalLeft >= 0 ? 'text-ink-2' : 'text-warning-text'}`}>
                {kcalLeft >= 0 ? `${kcalLeft} left` : `${-kcalLeft} over`}
              </p>
            </div>
            <ProgressBar value={(totals.calories / s.calorieGoal) * 100} color="var(--effort)" label="Calories eaten vs goal" className="mt-3" />
            <div className="mt-3 flex items-center justify-between gap-2 text-[13px]">
              <span className="font-semibold text-ink-2">Protein</span>
              <span className="tnum text-ink-2">
                <b className="text-ink">{totals.protein}</b> / {proteinTarget} g
              </span>
            </div>
            <ProgressBar value={(totals.protein / Math.max(1, proteinTarget)) * 100} color="var(--recovery)" height={8} label="Protein vs target" className="mt-1.5" />
          </div>
          <div className="grid grid-cols-3 gap-2">
            <MacroStat label="Protein" value={totals.protein} unit="g" sub={split[0] ? `${Math.round(split[0].pct * 100)}% kcal` : undefined} />
            <MacroStat label="Carbs" value={totals.carbs} unit="g" sub={split[1] ? `${Math.round(split[1].pct * 100)}% kcal` : undefined} />
            <MacroStat label="Fat" value={totals.fat} unit="g" sub={split[2] ? `${Math.round(split[2].pct * 100)}% kcal` : undefined} />
            {split.length > 0 && (
              <div className="col-span-3">
                <div className="flex h-2.5 w-full gap-0.5 overflow-hidden rounded-full" role="img" aria-label={`Macro split: ${split.map((m) => `${m.key} ${Math.round(m.pct * 100)}%`).join(', ')}`}>
                  {split.map((m) => (
                    <span key={m.key} className="h-full first:rounded-l-full last:rounded-r-full" style={{ width: `${m.pct * 100}%`, background: m.color }} />
                  ))}
                </div>
                <div className="mt-1.5 flex flex-wrap gap-3 text-[11px] text-ink-3">
                  {split.map((m) => (
                    <span key={m.key} className="inline-flex items-center gap-1">
                      <span className="h-2 w-2 rounded-full" style={{ background: m.color }} aria-hidden="true" />
                      {m.key}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </section>

      <div className="mt-5 grid gap-5 xl:grid-cols-[minmax(0,1fr)_380px]">
        <section className="card card-pad min-w-0" aria-labelledby="recovery-title">
          <div className="mb-3 flex items-start gap-3">
            <span className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-accent-soft text-accent-text">
              <Zap size={19} />
            </span>
            <div className="min-w-0">
              <h2 id="recovery-title" className="text-base font-bold tracking-tight text-ink sm:text-lg">
                {plan.headline}
              </h2>
              <p className="text-[13px] text-ink-3">{plan.reason}</p>
            </div>
          </div>
          {plan.picks.length === 0 ? (
            <p className="text-sm text-ink-3">No matching picks — try the “All” diet filter.</p>
          ) : (
            <div className="stagger grid gap-2.5 sm:grid-cols-2 2xl:grid-cols-3">
              {plan.picks.map((d) => (
                <DishCard
                  key={d.id}
                  dish={d}
                  servings={1}
                  slot={slot}
                  recipe={recipeOf(d)}
                  pending={!recipes && isBuiltIn(d)}
                  onAdd={(x) => addDish(x, slot, 1)}
                  onRecipe={(x) => openRecipe(x, 1)}
                  highlight
                />
              ))}
            </div>
          )}
        </section>

        <section className="card card-pad min-w-0" aria-labelledby="logged-title">
          <SectionTitle id="logged-title" title="Logged today" subtitle={`${logs.length} item${logs.length === 1 ? '' : 's'} · ${totals.calories} kcal`} />
          {logs.length === 0 ? (
            <EmptyState icon={<Utensils size={22} />} title="Nothing logged" body="Add dishes from the catalog or recovery picks." />
          ) : (
            <div className="space-y-3">
              {MEAL_SLOTS.map((sl) => {
                const items = logs.filter((l) => l.slot === sl);
                if (!items.length) return null;
                return (
                  <div key={sl}>
                    <p className="eyebrow mb-1">
                      {sl} · <span className="tnum">{items.reduce((a, l) => a + l.calories, 0)} kcal</span>
                    </p>
                    <ul className="divide-y divide-line">
                      {items.map((l) => (
                        <li key={l.id} className="flex flex-wrap items-center gap-x-2 gap-y-1 py-1.5">
                          <div className="min-w-[120px] flex-1">
                            <p className="truncate text-sm font-semibold text-ink">{l.name}</p>
                            <p className="tnum text-xs text-ink-3">
                              {l.calories} kcal · {l.protein}g protein
                            </p>
                          </div>
                          <Stepper
                            value={l.servings}
                            onChange={(v) => setLogServings(l, v)}
                            min={SERVING_MIN}
                            max={SERVING_MAX}
                            step={SERVING_STEP}
                            unit="×"
                            format={formatServings}
                            label={`Servings of ${l.name}`}
                          />
                          <button
                            type="button"
                            onClick={() => removeLog(l)}
                            aria-label={`Remove ${l.name} from ${sl}`}
                            className="grid h-11 w-11 shrink-0 place-items-center rounded-xl text-ink-3 transition hover:bg-danger-soft hover:text-danger-text sm:h-9 sm:w-9"
                          >
                            <Trash2 size={16} />
                          </button>
                        </li>
                      ))}
                    </ul>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </div>

      <section className="card card-pad mt-5" aria-labelledby="catalog-title">
        <SectionTitle id="catalog-title" title="Dish catalog" subtitle={`${results.length} of ${catalog.length} dishes`} />
        <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_auto]">
          <div className="relative">
            <label htmlFor="dish-search" className="sr-only">
              Search dishes
            </label>
            <Search size={18} className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-ink-3" aria-hidden="true" />
            <input
              id="dish-search"
              type="search"
              value={q}
              onChange={(e) => {
                setQ(e.target.value);
                setLimit(PAGE);
              }}
              placeholder={`Search ${FOOD_CATALOG.length} dishes… (paneer, hummus, tacos)`}
              className="input pr-11 pl-10"
              autoComplete="off"
            />
            {q && (
              <button type="button" onClick={() => setQ('')} aria-label="Clear dish search" className="absolute top-0 right-0 grid h-11 w-11 place-items-center text-ink-3 hover:text-ink">
                <X size={16} />
              </button>
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            <Segmented<Diet>
              label="Diet filter"
              value={diet}
              onChange={(v) => {
                setDiet(v);
                setLimit(PAGE);
              }}
              options={[
                { value: 'all', label: 'All' },
                { value: 'veg', label: <span className="inline-flex items-center gap-1"><Leaf size={14} aria-hidden="true" />Veg only</span> },
                { value: 'nonveg', label: <span className="inline-flex items-center gap-1"><Drumstick size={14} aria-hidden="true" />Non-veg only</span> },
              ]}
            />
          </div>
        </div>

        <div className="-mx-4 mt-3 flex gap-1.5 overflow-x-auto px-4 pb-1 scrollbar-none sm:mx-0 sm:flex-wrap sm:px-0" role="group" aria-label="Cuisine">
          {cuisineOptions.map((c) => (
            <button
              key={c}
              type="button"
              className="chip shrink-0"
              aria-pressed={cuisine === c}
              onClick={() => {
                setCuisine(c);
                setLimit(PAGE);
              }}
            >
              {c}
            </button>
          ))}
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-2xl bg-surface-2 p-2">
          <div className="flex min-w-0 items-center gap-2">
            <span className="pl-1 text-xs font-semibold text-ink-3">Add to</span>
            <Segmented size="sm" label="Meal slot" value={slot} onChange={setSlot} options={MEAL_SLOTS.map((m) => ({ value: m, label: m }))} className="bg-surface" />
          </div>
          <div className="flex min-w-0 items-center gap-2">
            <span className="pl-1 text-xs font-semibold text-ink-3">Servings</span>
            <Stepper
              value={servings}
              onChange={setServings}
              min={SERVING_MIN}
              max={SERVING_MAX}
              step={SERVING_STEP}
              unit="×"
              format={formatServings}
              label="Servings to add"
              className="bg-surface"
            />
          </div>
        </div>

        {visible.length === 0 ? (
          <div className="mt-4">
            <EmptyState icon={<Search size={22} />} title="No dishes found" body="Try another word, another cuisine, or the “All” diet filter. You can also add a custom dish." />
          </div>
        ) : (
          <div className="mt-4 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
            {visible.map((d) => (
              <DishCard
                key={d.id}
                dish={d}
                servings={servings}
                slot={slot}
                recipe={recipeOf(d)}
                pending={!recipes && isBuiltIn(d)}
                onAdd={(x) => addDish(x)}
                onRecipe={(x) => openRecipe(x, servings)}
              />
            ))}
          </div>
        )}
        {results.length > visible.length && (
          <div className="mt-4 flex justify-center">
            <Button variant="secondary" icon={<Sparkles size={16} />} onClick={() => setLimit((l) => l + PAGE)}>
              Show more ({results.length - visible.length} left)
            </Button>
          </div>
        )}
      </section>

      <Modal
        open={recipeOpen}
        onClose={() => setRecipeOpen(false)}
        title={recipeDish?.name ?? 'Recipe'}
        description="Quantity, ingredients and a simple method"
        icon={<BookOpen size={19} />}
        size="lg"
        footer={
          recipeDish ? (
            <>
              <Button variant="ghost" onClick={() => setRecipeOpen(false)}>
                Close
              </Button>
              <Button
                variant="primary"
                icon={<Plus size={16} strokeWidth={2.6} />}
                onClick={() => {
                  addDish(recipeDish, slot, recipeServ);
                  setRecipeOpen(false);
                }}
              >
                Add {formatServings(recipeServ)}× to {slot}
              </Button>
            </>
          ) : undefined
        }
      >
        {recipeDish && activeRecipe ? (
          <RecipeView dish={recipeDish} recipe={activeRecipe} servings={recipeServ} onServings={setRecipeServ} />
        ) : (
          <p className="text-sm text-ink-3">This dish has no recipe yet.</p>
        )}
      </Modal>

      <Modal
        open={dishOpen}
        onClose={() => setDishOpen(false)}
        title="Add a custom dish"
        description="Saved to your catalog under “Homemade”. Values are per serving."
        icon={<ChefHat size={19} />}
        size="lg"
        footer={
          <>
            <Button variant="ghost" onClick={() => setDishOpen(false)}>
              Cancel
            </Button>
            <Button variant="primary" type="submit" form="dish-form">
              Save dish
            </Button>
          </>
        }
      >
        <CustomDishForm
          key={dishKey}
          defaultSlot={slot}
          onSave={(dish, toSlot, logNow) => {
            dispatch({ type: 'dish/add', dish });
            if (logNow) addDish(dish, toSlot, 1);
            else toast({ message: `Saved ${dish.name} to your catalog`, tone: 'success' });
            setDishOpen(false);
          }}
        />
      </Modal>
    </div>
  );
}
