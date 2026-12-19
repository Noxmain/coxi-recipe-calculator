// @ts-check
import { compareText, requireIngredient } from "./utils.js";

/** @typedef {import("./types.js").Recipe} Recipe */
/** @typedef {import("./types.js").Ingredient} Ingredient */
/** @typedef {import("./planner.js").PlanEntry} PlanEntry */

/**
 * One planned meal that uses an ingredient, with the amount it needs.
 * @typedef {Object} RecipeUse
 * @property {string} recipeId
 * @property {string} recipeName
 * @property {Recipe["type"]} type
 * @property {number} amount Amount for this planned meal, not rounded.
 */

/**
 * One ingredient of the plan with its total amount and the planned meals that use it.
 * @typedef {Object} IngredientUsage
 * @property {string} name
 * @property {string} unit
 * @property {number} total Sum of all planned meals, not rounded.
 * @property {RecipeUse[]} uses One entry per planned meal. Sorted by recipe type (main, spread, other), then by name.
 */

/** Order of the recipe types in lists. */
const TYPE_ORDER = /** @type {const} */ (["main", "spread", "other"]);

/**
 * Number of people the ingredient amounts of a recipe are written for.
 * @param {Recipe} recipe
 * @returns {number}
 */
export function getServings(recipe) {
  return recipe.servings ?? 1;
}

/**
 * Factor by which all base amounts of a recipe are multiplied for a number of people.
 * @param {Recipe} recipe
 * @param {number} people
 * @returns {number}
 */
export function getScaleFactor(recipe, people) {
  return people / getServings(recipe);
}

/**
 * Adds up the amounts of all planned entries. Each entry is scaled by its own
 * number of portions. The result is not rounded.
 * @param {{ recipe: Recipe, portions: number }[]} entries
 * @returns {Map<string, number>} Ingredient id to needed amount.
 */
export function calculateNeededAmounts(entries) {
  /** @type {Map<string, number>} */
  const needed = new Map();
  for (const { recipe, portions } of entries) {
    const factor = getScaleFactor(recipe, portions);
    for (const { ingredientId, amount } of recipe.ingredients) {
      needed.set(ingredientId, (needed.get(ingredientId) ?? 0) + amount * factor);
    }
  }
  return needed;
}

/**
 * Returns a copy of the recipe with a new portion weight.
 * If scaleIngredients is true, all ingredient amounts are multiplied by
 * newPortionWeight / oldPortionWeight. The input recipe is not modified.
 * @param {Recipe} recipe
 * @param {number} newPortionWeight Weight in g.
 * @param {boolean} scaleIngredients
 * @returns {Recipe}
 */
export function changePortionWeight(recipe, newPortionWeight, scaleIngredients) {
  if (!(newPortionWeight > 0)) {
    throw new Error("Portion weight must be greater than 0.");
  }
  if (!scaleIngredients) {
    return { ...recipe, portionWeight: newPortionWeight };
  }
  if (recipe.portionWeight === undefined) {
    throw new Error("Cannot scale the ingredients: the recipe has no portion weight.");
  }

  const factor = newPortionWeight / recipe.portionWeight;
  return {
    ...recipe,
    portionWeight: newPortionWeight,
    ingredients: recipe.ingredients.map((entry) => ({
      ...entry,
      amount: entry.amount * factor,
    })),
  };
}

/**
 * Lists the names of all ingredients used in the selected recipes, grouped by
 * recipe type. Names are sorted alphabetically. An ingredient used in several
 * types appears in each of them. No amounts are included.
 * @param {Recipe[]} recipes
 * @param {Map<string, Ingredient>} ingredientsById
 * @returns {Record<Recipe["type"], string[]>}
 */
export function groupIngredientNamesByType(recipes, ingredientsById) {
  /** @type {Record<Recipe["type"], Set<string>>} */
  const namesByType = { main: new Set(), spread: new Set(), other: new Set() };

  for (const recipe of recipes) {
    for (const { ingredientId } of recipe.ingredients) {
      const ingredient = requireIngredient(ingredientsById, ingredientId);
      namesByType[recipe.type].add(ingredient.name);
    }
  }

  return {
    main: sortedNames(namesByType.main),
    spread: sortedNames(namesByType.spread),
    other: sortedNames(namesByType.other),
  };
}

/**
 * @param {Set<string>} names
 * @returns {string[]}
 */
function sortedNames(names) {
  return [...names].sort(compareText);
}

/**
 * For the sorting list: every ingredient of the planned entries with its total amount,
 * and every planned meal that uses it with the amount of that meal. A recipe planned
 * several times appears once per planned meal, so the meals are not added up. Ingredients
 * are sorted by name. The uses of an ingredient are sorted by type (main, spread, other),
 * then by recipe name. Meals of the same recipe keep the order of the plan.
 * @param {PlanEntry[]} entries
 * @param {Map<string, Ingredient>} ingredientsById
 * @returns {IngredientUsage[]}
 */
export function sumAmountsByIngredient(entries, ingredientsById) {
  /** @type {Map<string, { total: number, uses: RecipeUse[] }>} */
  const byIngredient = new Map();

  for (const { recipe, portions } of entries) {
    const factor = getScaleFactor(recipe, portions);
    for (const { ingredientId, amount } of recipe.ingredients) {
      const scaled = amount * factor;
      const entry = byIngredient.get(ingredientId) ?? { total: 0, uses: [] };
      entry.total += scaled;
      entry.uses.push({
        recipeId: recipe.id,
        recipeName: recipe.name,
        type: recipe.type,
        amount: scaled,
      });
      byIngredient.set(ingredientId, entry);
    }
  }

  return [...byIngredient]
    .map(([id, entry]) => {
      const ingredient = requireIngredient(ingredientsById, id);
      return {
        name: ingredient.name,
        unit: ingredient.unit,
        total: entry.total,
        uses: [...entry.uses].sort(compareUse),
      };
    })
    .sort((a, b) => compareText(a.name, b.name));
}

/**
 * Sorts recipe uses by type (main, spread, other), then by recipe name.
 * The sort is stable, so meals of the same recipe keep the order of the plan.
 * @param {RecipeUse} a
 * @param {RecipeUse} b
 * @returns {number}
 */
function compareUse(a, b) {
  return TYPE_ORDER.indexOf(a.type) - TYPE_ORDER.indexOf(b.type) || compareText(a.recipeName, b.recipeName);
}

/**
 * Combines the recipes of the repository with the recipes saved in this browser.
 * A saved recipe replaces the repository recipe with the same id. Saved recipes
 * without a repository counterpart are added at the end.
 * @param {Recipe[]} repoRecipes
 * @param {Record<string, Recipe>} localRecipes
 * @returns {Recipe[]}
 */
export function mergeRecipes(repoRecipes, localRecipes) {
  const repoIds = new Set(repoRecipes.map((recipe) => recipe.id));
  const replaced = repoRecipes.map((recipe) =>
    Object.hasOwn(localRecipes, recipe.id) ? localRecipes[recipe.id] : recipe,
  );
  const added = Object.values(localRecipes).filter((recipe) => !repoIds.has(recipe.id));
  return [...replaced, ...added];
}
