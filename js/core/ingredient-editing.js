// @ts-check
// Rules for ingredients: checking, building the stored record, creating ingredients from
// the inventory page, unit conversion of recipes, merging with the ingredients saved in
// this browser, and grouping. Pure functions, no DOM.
import {
  comparableName,
  compareNullableText,
  compareText,
  isPlainObject,
  slugify,
} from "./utils.js";

/** @typedef {import("./types.js").Ingredient} Ingredient */
/** @typedef {import("./types.js").Recipe} Recipe */

/**
 * An ingredient as it is edited in the form. Empty optional values are empty strings or undefined.
 * @typedef {Object} IngredientDraft
 * @property {string} id
 * @property {string} name
 * @property {string} unit
 * @property {string} category
 * @property {number | undefined} packageSize
 * @property {number | undefined} packagePrice
 * @property {string} whereToBuy
 */

/**
 * A row of the "new ingredient" form on the inventory page, as typed by the user.
 * @typedef {Object} NewIngredientDraft
 * @property {string} name
 * @property {string} unit
 * @property {string} amount Text of the amount field. Empty means no amount.
 */

/** Title of the group for ingredients without category. It is always shown last. */
export const UNCATEGORIZED_TITLE = "Uncategorized";

const ID_PATTERN = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const COMPARED_FIELDS = ["name", "unit", "category", "packageSize", "packagePrice", "whereToBuy"];

/**
 * Rounds away floating point noise, e.g. 0.30000000000000004 becomes 0.3.
 * @param {number} value
 * @returns {number}
 */
export function roundAmount(value) {
  return Number(value.toPrecision(12));
}

/**
 * Checks a draft. takenIds is only given for new ingredients. existing lists the ingredients
 * that exist now. A name that matches another ingredient (see comparableName) is refused.
 * The ingredient itself is not a match, because it has the same id. Without existing, the
 * name is not compared with anything.
 * @param {IngredientDraft} draft
 * @param {Set<string> | null} takenIds
 * @param {Ingredient[]} [existing]
 * @returns {string[]} Messages for the user, empty if the draft is valid.
 */
export function validateIngredientDraft(draft, takenIds, existing = []) {
  /** @type {string[]} */
  const errors = [];

  if (!ID_PATTERN.test(draft.id)) {
    errors.push("The ingredient id must use lowercase letters, digits and dashes.");
  } else if (takenIds?.has(draft.id)) {
    errors.push(`An ingredient with the id "${draft.id}" already exists.`);
  }
  if (draft.name.trim() === "") {
    errors.push("The ingredient needs a name.");
  }
  if (draft.unit.trim() === "") {
    errors.push("The ingredient needs a unit, for example g, piece or clove.");
  }

  const nameTaken = existing.some(
    (item) => item.id !== draft.id && comparableName(item.name) === comparableName(draft.name),
  );
  if (nameTaken) {
    errors.push(`An ingredient named "${draft.name.trim()}" already exists.`);
  }

  const hasSize = draft.packageSize !== undefined;
  const hasPrice = draft.packagePrice !== undefined;
  if (hasSize !== hasPrice) {
    errors.push("Package size and package price must be given together.");
  }
  if (hasSize && !(/** @type {number} */ (draft.packageSize) > 0)) {
    errors.push("The package size must be greater than 0.");
  }
  if (hasPrice && !(/** @type {number} */ (draft.packagePrice) >= 0)) {
    errors.push("The package price cannot be negative.");
  }
  return [...new Set(errors)];
}

/**
 * The stored form of a checked draft. Empty optional fields are left out.
 * @param {IngredientDraft} draft
 * @returns {Ingredient}
 */
export function buildIngredientRecord(draft) {
  /** @type {Record<string, unknown>} */
  const record = { id: draft.id, name: draft.name.trim(), unit: draft.unit.trim() };
  if (draft.category.trim() !== "") {
    record.category = draft.category.trim();
  }
  if (draft.packageSize !== undefined && draft.packagePrice !== undefined) {
    record.packageSize = draft.packageSize;
    record.packagePrice = draft.packagePrice;
  }
  if (draft.whereToBuy.trim() !== "") {
    record.whereToBuy = draft.whereToBuy.trim();
  }
  return /** @type {Ingredient} */ (record);
}

/**
 * Creates an id from a name. If the id is taken, -2, -3, ... is added.
 * @param {string} name
 * @param {Set<string>} takenIds
 * @returns {string}
 */
export function createIngredientId(name, takenIds) {
  const base = slugify(name) || "ingredient";
  let id = base;
  for (let counter = 2; takenIds.has(id); counter += 1) {
    id = `${base}-${counter}`;
  }
  return id;
}

/**
 * True if an ingredient with this name exists. The comparison uses comparableName.
 * @param {Ingredient[]} ingredients
 * @param {string} name
 * @returns {boolean}
 */
export function hasIngredientName(ingredients, name) {
  const wanted = comparableName(name);
  return ingredients.some((ingredient) => comparableName(ingredient.name) === wanted);
}

/**
 * A new ingredient with only id, name and unit. No category, package or shop.
 * @param {string} name
 * @param {string} unit
 * @param {Set<string>} takenIds
 * @returns {Ingredient}
 */
export function createNewIngredient(name, unit, takenIds) {
  const cleanName = name.trim();
  return buildIngredientRecord({
    id: createIngredientId(cleanName, takenIds),
    name: cleanName,
    unit,
    category: "",
    packageSize: undefined,
    packagePrice: undefined,
    whereToBuy: "",
  });
}

/**
 * Turns the new-ingredient rows of the inventory page into ingredients and amounts.
 * Completely empty rows are dropped without a message. A name that already exists, or that
 * appears in several rows, is not created again: the amounts are added, as long as the units
 * are the same. A different unit leaves the row in `remaining` with a warning, because
 * amounts in different units cannot be added. Rows with a missing name or unit, or with an
 * invalid amount, also stay in `remaining`.
 * @param {NewIngredientDraft[]} drafts
 * @param {Ingredient[]} ingredients The ingredients that exist now.
 * @returns {{
 *   created: Ingredient[],
 *   amounts: Record<string, number>,
 *   remaining: NewIngredientDraft[],
 *   warnings: string[]
 * }} `amounts` holds the amount to add to the inventory for each ingredient id, both for
 *   new and for existing ingredients. Ingredients without an amount are not listed.
 */
export function createIngredientsFromDrafts(drafts, ingredients) {
  const known = [...ingredients];
  const takenIds = new Set(known.map((ingredient) => ingredient.id));
  /** @type {Ingredient[]} */
  const created = [];
  /** @type {Record<string, number>} */
  const amounts = {};
  /** @type {NewIngredientDraft[]} */
  const remaining = [];
  /** @type {string[]} */
  const warnings = [];

  for (const draft of drafts) {
    const name = draft.name.trim();
    const unit = draft.unit.trim();
    const amountText = draft.amount.trim();

    if (name === "" && unit === "" && amountText === "") continue;

    if (name === "" || unit === "") {
      warnings.push("A new ingredient needs a name and a unit. Fill in both or discard the changes.");
      remaining.push(draft);
      continue;
    }

    const amount = amountText === "" ? null : Number(amountText);
    if (amount !== null && (!Number.isFinite(amount) || amount < 0)) {
      warnings.push(`The amount of "${name}" is not a valid number.`);
      remaining.push(draft);
      continue;
    }

    const match = known.find(
      (ingredient) => comparableName(ingredient.name) === comparableName(name),
    );
    /** @type {string} */
    let id;
    if (match) {
      if (match.unit !== unit) {
        warnings.push(
          `"${name}" already exists in the unit "${match.unit}". Amounts can only be added when the units are the same.`,
        );
        remaining.push(draft);
        continue;
      }
      id = match.id;
    } else {
      const ingredient = createNewIngredient(name, unit, takenIds);
      takenIds.add(ingredient.id);
      known.push(ingredient);
      created.push(ingredient);
      id = ingredient.id;
    }

    if (amount !== null) {
      amounts[id] = (amounts[id] ?? 0) + amount;
    }
  }

  return { created, amounts, remaining, warnings: [...new Set(warnings)] };
}

/**
 * Reads an ingredient list imported by the user. Throws with a message if it is not valid.
 * Names are checked only within the file, not against the ingredients already saved.
 * Categories and shops are stored as they are in the file.
 * @param {unknown} data Parsed JSON content of the file.
 * @returns {Ingredient[]}
 */
export function readIngredientFile(data) {
  if (!isPlainObject(data) || data.schemaVersion !== 1 || !Array.isArray(data.ingredients)) {
    throw new Error("This file is not a valid ingredient list.");
  }

  const ids = new Set();
  return data.ingredients.map((entry) => {
    if (
      !isPlainObject(entry) ||
      typeof entry.id !== "string" ||
      typeof entry.name !== "string" ||
      typeof entry.unit !== "string"
    ) {
      throw new Error("This file is not a valid ingredient list: an entry is malformed.");
    }

    /** @type {IngredientDraft} */
    const draft = {
      id: entry.id,
      name: entry.name,
      unit: entry.unit,
      category: typeof entry.category === "string" ? entry.category : "",
      packageSize: typeof entry.packageSize === "number" ? entry.packageSize : undefined,
      packagePrice: typeof entry.packagePrice === "number" ? entry.packagePrice : undefined,
      whereToBuy: typeof entry.whereToBuy === "string" ? entry.whereToBuy : "",
    };
    const errors = validateIngredientDraft(draft, null);
    if (errors.length > 0) {
      throw new Error(`Ingredient "${entry.id}": ${errors.join(" ")}`);
    }
    if (ids.has(entry.id)) {
      throw new Error(`Ingredient "${entry.id}" is listed twice.`);
    }
    ids.add(entry.id);
    return buildIngredientRecord(draft);
  });
}

/**
 * The content of an ingredients.json file.
 * @param {Ingredient[]} ingredients
 * @returns {{ schemaVersion: 1, ingredients: Ingredient[] }}
 */
export function buildIngredientsFile(ingredients) {
  return { schemaVersion: 1, ingredients };
}

/**
 * Combines the repository ingredients with the saved ones. A saved ingredient replaces
 * the repository ingredient with the same id. Saved ingredients without a counterpart are added.
 * @param {Ingredient[]} repoIngredients
 * @param {Record<string, Ingredient>} localIngredients
 * @returns {Ingredient[]}
 */
export function mergeIngredients(repoIngredients, localIngredients) {
  const repoIds = new Set(repoIngredients.map((ingredient) => ingredient.id));
  const replaced = repoIngredients.map((ingredient) =>
    Object.hasOwn(localIngredients, ingredient.id) ? localIngredients[ingredient.id] : ingredient,
  );
  const added = Object.values(localIngredients).filter((ingredient) => !repoIds.has(ingredient.id));
  return [...replaced, ...added];
}

/**
 * True if both ingredients have the same content, regardless of key order.
 * @param {Ingredient} a
 * @param {Ingredient} b
 * @returns {boolean}
 */
export function isSameIngredient(a, b) {
  const left = /** @type {Record<string, unknown>} */ (a);
  const right = /** @type {Record<string, unknown>} */ (b);
  return COMPARED_FIELDS.every((field) => left[field] === right[field]);
}

/**
 * Recipes that use the ingredient.
 * @param {Recipe[]} recipes
 * @param {string} ingredientId
 * @returns {Recipe[]}
 */
export function usingRecipes(recipes, ingredientId) {
  return recipes.filter((recipe) =>
    recipe.ingredients.some((entry) => entry.ingredientId === ingredientId),
  );
}

/**
 * Copy of a recipe with the amounts of one ingredient multiplied by the factor.
 * Used when the unit of the ingredient changes, e.g. 1 clove = 3 g.
 * @param {Recipe} recipe
 * @param {string} ingredientId
 * @param {number} factor
 * @returns {Recipe}
 */
export function convertRecipeAmounts(recipe, ingredientId, factor) {
  return {
    ...recipe,
    ingredients: recipe.ingredients.map((entry) =>
      entry.ingredientId === ingredientId
        ? { ...entry, amount: roundAmount(entry.amount * factor) }
        : entry,
    ),
  };
}

/**
 * Groups ingredients by category. Categories that differ only in capital letters or spaces
 * form one group (see comparableName). The title of a group is its alphabetically first
 * spelling. Groups are sorted by title, the group without category (UNCATEGORIZED_TITLE)
 * always comes last. Ingredients are sorted by name.
 * @param {Ingredient[]} ingredients
 * @returns {{ title: string, ingredients: Ingredient[] }[]}
 */
export function groupByCategory(ingredients) {
  /** @type {Map<string | null, { title: string | null, ingredients: Ingredient[] }>} */
  const groups = new Map();
  for (const ingredient of ingredients) {
    const category = ingredient.category ?? null;
    const key = category === null ? null : comparableName(category);
    const group = groups.get(key) ?? { title: category, ingredients: [] };
    if (category !== null && group.title !== null && compareText(category, group.title) < 0) {
      group.title = category;
    }
    group.ingredients.push(ingredient);
    groups.set(key, group);
  }

  return [...groups.values()]
    .sort((a, b) => compareNullableText(a.title, b.title))
    .map((group) => ({
      title: group.title ?? UNCATEGORIZED_TITLE,
      ingredients: [...group.ingredients].sort((a, b) => compareText(a.name, b.name)),
    }));
}
