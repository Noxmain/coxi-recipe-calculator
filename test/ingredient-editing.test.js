import { test } from "node:test";
import assert from "node:assert/strict";
import {
  buildIngredientRecord,
  convertRecipeAmounts,
  createIngredientId,
  createIngredientsFromDrafts,
  groupByCategory,
  hasIngredientName,
  isSameIngredient,
  mergeIngredients,
  readIngredientFile,
  roundAmount,
  usingRecipes,
  validateIngredientDraft,
} from "../js/core/ingredient-editing.js";

const garlic = {
  id: "garlic",
  name: "Garlic",
  unit: "clove",
  category: "Vegetables",
  packageSize: 10,
  packagePrice: 0.45,
  whereToBuy: "Weekly market",
};

test("a complete ingredient is valid", () => {
  assert.deepEqual(validateIngredientDraft(garlic, null), []);
});

test("package size and package price must be given together", () => {
  const errors = validateIngredientDraft({ ...garlic, packagePrice: undefined }, null);
  assert.match(errors.join(" "), /together/);
});

test("an id that already exists is rejected for a new ingredient", () => {
  const errors = validateIngredientDraft(garlic, new Set(["garlic"]));
  assert.match(errors.join(" "), /already exists/);
});

test("an empty unit is rejected", () => {
  const errors = validateIngredientDraft({ ...garlic, unit: " " }, null);
  assert.match(errors.join(" "), /needs a unit/);
});

test("empty optional fields are left out of the record", () => {
  const record = buildIngredientRecord({
    id: "water",
    name: "Water",
    unit: "ml",
    category: "",
    packageSize: undefined,
    packagePrice: undefined,
    whereToBuy: "",
  });
  assert.deepEqual(record, { id: "water", name: "Water", unit: "ml" });
});

test("ids are made from the name and numbered when taken", () => {
  assert.equal(createIngredientId("Red Onion", new Set()), "red-onion");
  assert.equal(createIngredientId("Äpfel", new Set()), "apfel");
  assert.equal(createIngredientId("Salt", new Set(["salt"])), "salt-2");
  assert.equal(createIngredientId("Salt", new Set(["salt", "salt-2"])), "salt-3");
  assert.equal(createIngredientId("  !!  ", new Set()), "ingredient");
});

test("an existing name is found regardless of case and spaces", () => {
  assert.equal(hasIngredientName([garlic], "  garlic "), true);
  assert.equal(hasIngredientName([garlic], "Onion"), false);
});

test("complete new rows become ingredients, empty rows are dropped silently", () => {
  const result = createIngredientsFromDrafts(
    [
      { name: "Fresh basil", unit: "g", amount: "20" },
      { name: "", unit: "", amount: "" },
      { name: "Sea salt", unit: "g", amount: "" },
    ],
    [garlic],
  );
  assert.deepEqual(result.warnings, []);
  assert.deepEqual(result.remaining, []);
  assert.deepEqual(
    result.created.map((ingredient) => ({ id: ingredient.id, unit: ingredient.unit })),
    [
      { id: "fresh-basil", unit: "g" },
      { id: "sea-salt", unit: "g" },
    ],
  );
  assert.deepEqual(result.amounts, { "fresh-basil": 20 });
  assert.equal(result.created[0].category, undefined);
});

test("a row without name or unit stays with a warning", () => {
  const draft = { name: "Basil", unit: "", amount: "5" };
  const result = createIngredientsFromDrafts([draft], [garlic]);
  assert.equal(result.created.length, 0);
  assert.deepEqual(result.remaining, [draft]);
  assert.equal(result.warnings.length, 1);
});

test("a new row with the name of an existing ingredient adds its amount when the unit is the same", () => {
  const result = createIngredientsFromDrafts([{ name: " garlic ", unit: "clove", amount: "2" }], [garlic]);
  assert.deepEqual(result.created, []);
  assert.deepEqual(result.amounts, { garlic: 2 });
  assert.deepEqual(result.remaining, []);
  assert.deepEqual(result.warnings, []);
});

test("a new row with the name of an existing ingredient and another unit stays with a warning", () => {
  const draft = { name: "garlic", unit: "g", amount: "2" };
  const result = createIngredientsFromDrafts([draft], [garlic]);
  assert.deepEqual(result.amounts, {});
  assert.deepEqual(result.remaining, [draft]);
  assert.match(result.warnings[0], /already exists in the unit "clove"/);
});

test("rows with the same name in one batch are created once and their amounts are added", () => {
  const result = createIngredientsFromDrafts(
    [
      { name: "Basil", unit: "g", amount: "20" },
      { name: "basil", unit: "g", amount: "5" },
      { name: "Basil", unit: "g", amount: "" },
    ],
    [garlic],
  );
  assert.deepEqual(result.created.map((ingredient) => ingredient.id), ["basil"]);
  assert.deepEqual(result.amounts, { basil: 25 });
  assert.deepEqual(result.remaining, []);
  assert.deepEqual(result.warnings, []);
});

test("a row with the same name as a batch ingredient but another unit stays with a warning", () => {
  const draft = { name: "basil", unit: "bunch", amount: "1" };
  const result = createIngredientsFromDrafts(
    [{ name: "Basil", unit: "g", amount: "20" }, draft],
    [garlic],
  );
  assert.deepEqual(result.amounts, { basil: 20 });
  assert.deepEqual(result.remaining, [draft]);
  assert.equal(result.warnings.length, 1);
});

test("an invalid amount keeps the row with a warning", () => {
  const result = createIngredientsFromDrafts([{ name: "Basil", unit: "g", amount: "-3" }], []);
  assert.equal(result.created.length, 0);
  assert.equal(result.remaining.length, 1);
  assert.match(result.warnings[0], /not a valid number/);
});

test("converting a recipe multiplies only the amounts of that ingredient", () => {
  const recipe = {
    id: "chili",
    name: "Chili",
    type: "main",
    ingredients: [
      { ingredientId: "garlic", amount: 2 },
      { ingredientId: "onion", amount: 1 },
    ],
    steps: "Cook.",
  };
  const converted = convertRecipeAmounts(recipe, "garlic", 3);
  assert.deepEqual(converted.ingredients, [
    { ingredientId: "garlic", amount: 6 },
    { ingredientId: "onion", amount: 1 },
  ]);
  assert.equal(recipe.ingredients[0].amount, 2, "the input must not change");
});

test("recipes that use an ingredient are found", () => {
  const recipes = [
    { id: "a", name: "A", ingredients: [{ ingredientId: "garlic", amount: 1 }] },
    { id: "b", name: "B", ingredients: [{ ingredientId: "onion", amount: 1 }] },
  ];
  assert.deepEqual(
    usingRecipes(/** @type {any} */ (recipes), "garlic").map((recipe) => recipe.name),
    ["A"],
  );
});

test("a saved ingredient replaces the repository ingredient and new ones are added", () => {
  const repo = [
    { id: "a", name: "A" },
    { id: "b", name: "B" },
  ];
  const local = {
    b: { id: "b", name: "B changed" },
    c: { id: "c", name: "C" },
  };
  const merged = mergeIngredients(/** @type {any} */ (repo), /** @type {any} */ (local));
  assert.deepEqual(
    merged.map((item) => item.name),
    ["A", "B changed", "C"],
  );
});

test("an ingredient file is read", () => {
  const list = readIngredientFile({
    schemaVersion: 1,
    ingredients: [{ id: "garlic", name: "Garlic", unit: "clove", packageSize: 10, packagePrice: 0.45 }],
  });
  assert.equal(list.length, 1);
  assert.equal(list[0].unit, "clove");
});

test("an ingredient file with a duplicate id is rejected", () => {
  assert.throws(
    () =>
      readIngredientFile({
        schemaVersion: 1,
        ingredients: [
          { id: "garlic", name: "Garlic", unit: "clove" },
          { id: "garlic", name: "Garlic", unit: "g" },
        ],
      }),
    /listed twice/,
  );
});

test("a malformed ingredient file is rejected", () => {
  assert.throws(() => readIngredientFile({ schemaVersion: 1, ingredients: [{ id: 5 }] }), /malformed/);
  assert.throws(() => readIngredientFile({ schemaVersion: 2, ingredients: [] }), /not a valid/);
});

test("two ingredients with the same content are the same", () => {
  assert.equal(isSameIngredient(garlic, { ...garlic }), true);
  assert.equal(isSameIngredient(garlic, { ...garlic, packagePrice: 0.5 }), false);
});

test("ingredients are grouped by category, without category always last", () => {
  const groups = groupByCategory(
    /** @type {any} */ ([
      { id: "water", name: "Water", unit: "ml" },
      { id: "lemon", name: "Lemon", unit: "piece", category: "Fruit" },
      { id: "zest", name: "Zest", unit: "g", category: "Zucchini" },
      garlic,
    ]),
  );
  assert.deepEqual(
    groups.map((group) => group.title),
    ["Fruit", "Vegetables", "Zucchini", "Uncategorized"],
  );
});

test("rounding removes floating point noise", () => {
  assert.equal(roundAmount(0.1 * 3), 0.3);
});
