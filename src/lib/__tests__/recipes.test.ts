import { describe, expect, it } from 'vitest';
import { FOOD_CATALOG } from '../foodCatalog';
import { RECIPES } from '../recipes';
import { formatServings, matchesDiet, parseQty, rescaleLog, scaleAmount, scaledQty, searchDishes } from '../nutrition';
import type { FoodLog } from '../types';

describe('recipe book', () => {
  it('has a recipe for every built-in dish and none for dishes that do not exist', () => {
    const missing = FOOD_CATALOG.filter((d) => !RECIPES.has(d.id)).map((d) => d.id);
    expect(missing).toEqual([]);
    const ids = new Set(FOOD_CATALOG.map((d) => d.id));
    const orphans = [...RECIPES.keys()].filter((id) => !ids.has(id));
    expect(orphans).toEqual([]);
    expect(RECIPES.size).toBe(FOOD_CATALOG.length);
  });

  it('every recipe has a weight, ingredients with amounts and 3–5 short steps', () => {
    for (const [id, r] of RECIPES) {
      expect(parseQty(r.qty), `${id} qty "${r.qty}"`).not.toBeNull();
      expect(r.ingredients.length, id).toBeGreaterThanOrEqual(2);
      for (const ing of r.ingredients) {
        expect(ing.item.length, `${id} item`).toBeGreaterThan(0);
        expect(ing.amount.length, `${id} amount for ${ing.item}`).toBeGreaterThan(0);
      }
      expect(r.steps.length, id).toBeGreaterThanOrEqual(3);
      expect(r.steps.length, id).toBeLessThanOrEqual(5);
    }
  });
});

describe('serving and amount scaling', () => {
  it('formats servings with fractions', () => {
    expect(formatServings(0.5)).toBe('½');
    expect(formatServings(1)).toBe('1');
    expect(formatServings(2.5)).toBe('2½');
    expect(formatServings(4)).toBe('4');
  });

  it('scales the weight of a portion', () => {
    expect(scaledQty('200 g', 1)).toBe('≈ 200 g');
    expect(scaledQty('200 g', 1.5)).toBe('≈ 300 g');
    expect(scaledQty('300 ml', 0.5)).toBe('≈ 150 ml');
    expect(scaledQty('45 g', 0.5)).toBe('≈ 23 g');
    expect(scaledQty('1 bowl', 2)).toBe('1 bowl');
  });

  it('scales numbers and fractions inside ingredient amounts', () => {
    expect(scaleAmount('60 g', 1)).toBe('60 g');
    expect(scaleAmount('60 g', 1.5)).toBe('90 g');
    expect(scaleAmount('½ tsp', 2)).toBe('1 tsp');
    expect(scaleAmount('1½ tbsp', 2)).toBe('3 tbsp');
    expect(scaleAmount('2', 0.5)).toBe('1');
    expect(scaleAmount('1', 0.5)).toBe('½');
    expect(scaleAmount('1 tsp each', 3)).toBe('3 tsp each');
    expect(scaleAmount('1 small (100 g)', 2)).toBe('2 small (200 g)');
    expect(scaleAmount('to taste', 3)).toBe('to taste');
    expect(scaleAmount('for frying', 2)).toBe('for frying');
  });

  it('re-scales a logged item and keeps macros proportional', () => {
    const log: FoodLog = { id: 'f', date: '2026-12-15', slot: 'Lunch', dishId: null, name: 'X', cuisine: 'X', servings: 1, calories: 400, protein: 20, carbs: 50, fat: 10, veg: true, createdAt: 1 };
    const two = rescaleLog(log, 2);
    expect(two).toMatchObject({ servings: 2, calories: 800, protein: 40, carbs: 100, fat: 20 });
    expect(rescaleLog(two, 0.5)).toMatchObject({ servings: 0.5, calories: 200, protein: 10 });
  });
});

describe('diet filter', () => {
  it('matches all / veg / non-veg', () => {
    expect(matchesDiet({ veg: true }, 'all')).toBe(true);
    expect(matchesDiet({ veg: true }, 'veg')).toBe(true);
    expect(matchesDiet({ veg: true }, 'nonveg')).toBe(false);
    expect(matchesDiet({ veg: false }, 'nonveg')).toBe(true);
    expect(matchesDiet({ veg: false }, 'veg')).toBe(false);
  });

  it('non-veg search returns only non-veg dishes', () => {
    const nv = searchDishes(FOOD_CATALOG, { query: '', cuisine: 'All', diet: 'nonveg' });
    expect(nv.length).toBeGreaterThan(100);
    expect(nv.every((d) => !d.veg)).toBe(true);
    const chicken = searchDishes(FOOD_CATALOG, { query: 'chicken', cuisine: 'Indian', diet: 'nonveg' });
    expect(chicken.map((d) => d.name)).toContain('Butter Chicken');
  });
});
