/**
 * Recipe rows, one per catalog dish, for ONE serving.
 *
 * [dish name, weight of one serving, ingredients, steps]
 * - weight: "200 g" or "300 ml" (approximate cooked weight / volume)
 * - ingredients: "Item:amount|Item:amount" — numbers in the amount scale with servings
 * - steps: "Step one.|Step two.|Step three."
 */
export type RecipeRow = readonly [name: string, qty: string, ingredients: string, steps: string];

export interface Ingredient {
  item: string;
  amount: string;
}

export interface Recipe {
  qty: string;
  ingredients: Ingredient[];
  steps: string[];
}
