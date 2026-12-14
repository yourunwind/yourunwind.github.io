/**
 * Recipe book for every built-in dish, keyed by dish id (same prefix + slug the catalog uses).
 * Loaded on demand from the Food Planner so the recipe text stays out of the first page load.
 */
import { slugify } from '../foodCatalog';
import { AFRICAN_RECIPES } from './african';
import { AMERICAN_RECIPES } from './american';
import { ASIAN_RECIPES } from './asian';
import { EUROPEAN_RECIPES } from './european';
import { INDIAN_RECIPES } from './indian';
import { LATIN_AMERICAN_RECIPES } from './latinAmerican';
import { MEDITERRANEAN_RECIPES } from './mediterranean';
import { MIDDLE_EASTERN_RECIPES } from './middleEastern';
import type { Recipe, RecipeRow } from './types';

export type { Ingredient, Recipe } from './types';

const SOURCES: [prefix: string, rows: RecipeRow[]][] = [
  ['in', INDIAN_RECIPES],
  ['as', ASIAN_RECIPES],
  ['eu', EUROPEAN_RECIPES],
  ['am', AMERICAN_RECIPES],
  ['me', MIDDLE_EASTERN_RECIPES],
  ['la', LATIN_AMERICAN_RECIPES],
  ['af', AFRICAN_RECIPES],
  ['md', MEDITERRANEAN_RECIPES],
];

export function parseRecipe([, qty, ingredients, steps]: RecipeRow): Recipe {
  return {
    qty,
    ingredients: ingredients.split('|').map((part) => {
      const i = part.indexOf(':');
      return i < 0 ? { item: part.trim(), amount: '' } : { item: part.slice(0, i).trim(), amount: part.slice(i + 1).trim() };
    }),
    steps: steps.split('|').map((s) => s.trim()).filter(Boolean),
  };
}

export const RECIPES: ReadonlyMap<string, Recipe> = new Map(
  SOURCES.flatMap(([prefix, rows]) => rows.map((row) => [`${prefix}-${slugify(row[0])}`, parseRecipe(row)] as const)),
);
