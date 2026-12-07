// @ts-check
// Rules for creating, importing and editing recipes. Pure functions, no DOM.
// A recipe file has the same shape as recipes/<id>.json (see schemas/recipe.schema.json).
import { createNewIngredient } from "./ingredient-editing.js";
import { comparableName, isPlainObject, slugify } from "./utils.js";
import { isWholeNumberAtLeastOne } from "./planner.js";

// comparableName and slugify live in utils.js. They are re-exported here, so the recipe
// editor and the tests can keep importing them from this file.
export { comparableName, slugify };

/** @typedef {import("./types.js").Recipe} Recipe */
/** @typedef {import("./types.js").Ingredient} Ingredient */

/**
 * A row of the recipe form. A known ingredient has its id. An ingredient that does not
 * exist yet has an empty ingredientId and the typed name and unit in newIngredient.
 * Its id is given by resolveNewIngredients when the recipe is saved or downloaded.
 * @typedef {Object} DraftIngredient
 * @property {string} ingredientId
 * @property {number} amount
 * @property {{ name: string, unit: string }} [newIngredient]
 */

/**
 * A recipe as it is edited in the form. Empty optional numbers are undefined.
 * @typedef {Object} RecipeDraft
 * @property {string} id
 * @property {string} name
 * @property {"main" | "spread" | "other"} type
 * @property {number} [servings]
 * @property {number} [portionWeight]
 * @property {DraftIngredient[]} ingredients
 * @property {string} steps The working steps as one text.
 */

const ID_PATTERN = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const RECIPE_TYPES = ["main", "spread", "other"];

/**
 * Creates an id from a name that is not in takenIds yet.
 * "recipe" is used when the name gives no usable id.
 * @param {string} name
 * @param {Set<string>} takenIds
 * @returns {string}
 */
export function createUniqueId(name, takenIds) {
  const base = slugify(name) || "recipe";
  let id = base;
  for (let counter = 2; takenIds.has(id); counter++) {
    id = `${base}-${counter}`;
  }
  return id;
}

/**
 * The ingredient with this name, compared with comparableName.
 * @param {Ingredient[]} ingredients
 * @param {string} name
 * @returns {Ingredient | undefined}
 */
export function findIngredientByName(ingredients, name) {
  const wanted = comparableName(name);
  if (wanted === "") return undefined;
  return ingredients.find((ingredient) => comparableName(ingredient.name) === wanted);
}

/**
 * Checks a draft against the recipe rules. Returns messages for the user, an
 * empty list if the draft is valid. takenIds is only given for new recipes, so
 * their id must not exist yet. New ingredients need a name and a unit.
 * @param {RecipeDraft} draft
 * @param {Map<string, Ingredient>} ingredientsById
 * @param {Set<string> | null} takenIds
 * @returns {string[]}
 */
export function validateRecipeDraft(draft, ingredientsById, takenIds) {
  /** @type {string[]} */
  const errors = [];

  if (!ID_PATTERN.test(draft.id)) {
    errors.push("The recipe id must use lowercase letters, digits and dashes.");
  } else if (takenIds?.has(draft.id)) {
    errors.push(`A recipe with the id "${draft.id}" already exists.`);
  }
  if (draft.name.trim() === "") {
    errors.push("The recipe needs a name.");
  }
  if (!RECIPE_TYPES.includes(draft.type)) {
    errors.push("Choose a type: main, spread or other.");
  }
  if (draft.servings !== undefined && !isWholeNumberAtLeastOne(draft.servings)) {
    errors.push("Servings must be a whole number of at least 1.");
  }
  if (draft.portionWeight !== undefined && !(draft.portionWeight > 0)) {
    errors.push("Portion weight must be greater than 0.");
  }

  if (draft.ingredients.length === 0) {
    errors.push("Add at least one ingredient.");
  }

  /** @type {Map<string, string>} Unit of each new ingredient, by its comparable name. */
  const newUnits = new Map();
  for (const { ingredientId, amount, newIngredient } of draft.ingredients) {
    if (newIngredient) {
      const name = newIngredient.name.trim();
      const unit = newIngredient.unit.trim();
      const key = comparableName(name);
      if (unit === "") {
        errors.push(`The new ingredient "${name}" needs a unit.`);
      } else if (newUnits.has(key) && newUnits.get(key) !== unit) {
        errors.push(`The new ingredient "${name}" is used with two different units.`);
      } else {
        newUnits.set(key, unit);
      }
    } else if (ingredientId === "") {
      errors.push("Every ingredient row needs an ingredient name.");
    } else if (!ingredientsById.has(ingredientId)) {
      errors.push(`Unknown ingredient "${ingredientId}".`);
    }
    if (!(amount > 0)) {
      errors.push("Every ingredient needs an amount greater than 0.");
    }
  }

  if (draft.steps.trim() === "") {
    errors.push("Add the working steps.");
  }
  return [...new Set(errors)];
}

/**
 * Gives every row of a checked draft its ingredient id. Ingredients that do not exist yet
 * are created from their name and unit. Rows that name the same new ingredient, compared
 * with comparableName, become one row: they share the ingredient and their amounts are
 * added. Call this only after validateRecipeDraft has passed.
 * @param {RecipeDraft} draft
 * @param {Ingredient[]} ingredients All ingredients that exist now.
 * @returns {{ created: Ingredient[], draft: RecipeDraft }} The new ingredients, and the
 *   draft with an id in every row.
 */
export function resolveNewIngredients(draft, ingredients) {
  const takenIds = new Set(ingredients.map((ingredient) => ingredient.id));
  /** @type {Map<string, { ingredientId: string, amount: number }>} Row of each new ingredient, by its comparable name. */
  const rowByName = new Map();
  /** @type {{ ingredientId: string, amount: number }[]} */
  const rows = [];
  /** @type {Ingredient[]} */
  const created = [];

  for (const { ingredientId, amount, newIngredient } of draft.ingredients) {
    if (!newIngredient) {
      rows.push({ ingredientId, amount });
      continue;
    }
    const key = comparableName(newIngredient.name);
    let row = rowByName.get(key);
    if (!row) {
      const ingredient = createNewIngredient(newIngredient.name, newIngredient.unit, takenIds);
      takenIds.add(ingredient.id);
      created.push(ingredient);
      row = { ingredientId: ingredient.id, amount: 0 };
      rowByName.set(key, row);
      rows.push(row);
    }
    row.amount += amount;
  }

  return { created, draft: { ...draft, ingredients: rows } };
}

/**
 * The content of a recipe file for a checked draft. Empty optional fields are
 * left out. The steps are trimmed at both ends, line breaks inside them are kept.
 * Every row must already have an ingredient id (see resolveNewIngredients).
 * @param {RecipeDraft} draft
 * @returns {Recipe}
 */
export function buildRecipeFile(draft) {
  /** @type {Record<string, unknown>} */
  const file = {
    schemaVersion: 1,
    id: draft.id,
    name: draft.name.trim(),
    type: draft.type,
    servings: draft.servings ?? 1,
  };
  if (draft.portionWeight !== undefined) {
    file.portionWeight = draft.portionWeight;
  }
  file.ingredients = draft.ingredients.map(({ ingredientId, amount }) => ({ ingredientId, amount }));
  file.steps = draft.steps.trim();
  return /** @type {any} */ (file);
}

/**
 * Reads a recipe file imported by the user. Throws with a message if the file is not a valid recipe.
 * @param {unknown} data Parsed JSON content of the file.
 * @param {Map<string, Ingredient>} ingredientsById
 * @returns {Recipe}
 */
export function readRecipeFile(data, ingredientsById) {
  if (
    !isPlainObject(data) ||
    data.schemaVersion !== 1 ||
    typeof data.id !== "string" ||
    typeof data.name !== "string" ||
    typeof data.type !== "string" ||
    !Array.isArray(data.ingredients) ||
    typeof data.steps !== "string"
  ) {
    throw new Error("This file is not a valid recipe.");
  }

  const ingredients = data.ingredients.map((entry) => {
    if (!isPlainObject(entry) || typeof entry.ingredientId !== "string" || typeof entry.amount !== "number") {
      throw new Error("This file is not a valid recipe: an ingredient entry is malformed.");
    }
    return { ingredientId: entry.ingredientId, amount: entry.amount };
  });

  /** @type {RecipeDraft} */
  const draft = {
    id: data.id,
    name: data.name,
    type: /** @type {RecipeDraft["type"]} */ (data.type),
    servings: data.servings ?? 1,
    portionWeight: data.portionWeight,
    ingredients,
    steps: data.steps,
  };

  const errors = validateRecipeDraft(draft, ingredientsById, null);
  if (errors.length > 0) {
    throw new Error(errors.join(" "));
  }
  return buildRecipeFile(draft);
}

/**
 * Factor for the ingredient amounts when the servings or the portion weight change.
 * The amounts follow the total food, which is servings × portion weight. Without a
 * portion weight only the servings count.
 * @param {{ servings: number, portionWeight?: number }} from The values the amounts belong to.
 * @param {{ servings: number, portionWeight?: number }} to The values to scale to.
 * @returns {number}
 */
export function scaleFactorForChange(from, to) {
  let factor = to.servings / from.servings;
  if (from.portionWeight !== undefined && to.portionWeight !== undefined) {
    factor *= to.portionWeight / from.portionWeight;
  }
  return factor;
}
