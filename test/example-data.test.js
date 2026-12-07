import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { calculateNeededAmounts } from "../js/core/recipes.js";
import { buildShoppingItems, summarizePrices } from "../js/core/shopping.js";
import { indexById } from "../js/core/utils.js";
import { validateDataset } from "../js/core/validation.js";

/**
 * Reads a file from the project root, for example readJson("recipes", "index.json").
 * @param {...string} parts
 */
function readJson(...parts) {
  return JSON.parse(readFileSync(new URL(`../${parts.join("/")}`, import.meta.url), "utf8"));
}

/**
 * @param {number} actual
 * @param {number} expected
 */
function assertClose(actual, expected) {
  assert.ok(Math.abs(actual - expected) < 1e-9, `expected ${expected}, got ${actual}`);
}

test("the example data is consistent", () => {
  const recipeIndex = readJson("recipes", "index.json").recipes;
  const recipeFiles = recipeIndex.map((id) => ({
    fileName: `${id}.json`,
    recipe: readJson("recipes", `${id}.json`),
  }));
  const errors = validateDataset({
    ingredients: readJson("ingredients", "ingredients.json").ingredients,
    recipeFiles,
    recipeIndex,
  });
  assert.deepEqual(errors, []);
});

test("category names contain no commas, so they never list three or more things", () => {
  const { ingredients } = readJson("ingredients", "ingredients.json");
  for (const ingredient of ingredients) {
    if (ingredient.category !== undefined) {
      assert.ok(!ingredient.category.includes(","), `"${ingredient.category}" contains a comma`);
    }
  }
});

test("apple crumble for 10 people matches the control example", () => {
  const ingredientsById = indexById(readJson("ingredients", "ingredients.json").ingredients);
  const crumble = readJson("recipes", "apple-crumble.json");

  const needed = calculateNeededAmounts([{ recipe: crumble, portions: 10 }]);
  const items = buildShoppingItems(needed, {}, ingredientsById);
  const summary = summarizePrices(items, 10);

  // Factor 10 / 320 servings. Only margarine and vanilla sugar have price data.
  assertClose(summary.absoluteTotal, 25 / 24); // 1.0417 €
  assertClose(summary.absolutePerPerson, 5 / 48);
  assertClose(summary.purchaseTotal, 2);
  assertClose(summary.purchasePerPerson, 0.2);
  assert.equal(summary.pricedCount, 2);
  assert.equal(summary.itemCount, 6);
});
