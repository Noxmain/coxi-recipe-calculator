import { test } from "node:test";
import assert from "node:assert/strict";
import {
  LABEL_LAYOUT,
  buildInventoryPdf,
  buildLabelsPdf,
  buildRecipesPdf,
  buildShoppingPdf,
  buildSortingPdf,
} from "../js/pdf/documents.js";
import { indexById } from "../js/core/utils.js";

const ingredientsById = indexById([
  { id: "potato", name: "Potatoes", unit: "g" },
  { id: "onion", name: "Onion", unit: "piece" },
]);

/** @type {import("../js/core/types.js").Recipe} */
const soup = {
  id: "soup",
  name: "Soup",
  type: "main",
  servings: 4,
  portionWeight: 400,
  ingredients: [
    { ingredientId: "potato", amount: 600 },
    { ingredientId: "onion", amount: 1 },
  ],
  steps: "Cook.",
};

/** Counts the table nodes of a definition, one per page of labels. */
function countTables(definition) {
  return definition.content.filter((node) => node.table !== undefined).length;
}

test("recipes are scaled to the portions of the entry", () => {
  const definition = buildRecipesPdf([{ recipe: soup, portions: 6, date: null }], ingredientsById);
  assert.ok(JSON.stringify(definition).includes('"900 g"'));
});

test("the date of an entry is shown in the recipe", () => {
  const definition = buildRecipesPdf([{ recipe: soup, portions: 4, date: "2025-06-14" }], ingredientsById);
  assert.ok(JSON.stringify(definition).includes("Saturday, 14 June 2025"));
});

test("labels fill one page per grid and contain no amounts", () => {
  const perPage = LABEL_LAYOUT.columns * LABEL_LAYOUT.rows;
  const entries = Array.from({ length: perPage + 1 }, () => ({ recipe: soup, portions: 4, date: null }));
  const definition = buildLabelsPdf(entries, ingredientsById);

  assert.equal(countTables(definition), 2);
  const text = JSON.stringify(definition);
  // The names are separated by spaces, so only their order is checked.
  assert.match(text, /Onion\s+Potatoes/);
  assert.ok(!text.includes("900 g"));
});

test("the shopping list shows the price estimate and a lower-bound note when prices are missing", () => {
  const definition = buildShoppingPdf({
    eventName: "Nebu 2027",
    groups: [],
    summary: {
      absoluteTotal: 8.085,
      absolutePerPerson: 1.3475,
      purchaseTotal: 22.92,
      purchasePerPerson: 3.82,
      pricedCount: 9,
      itemCount: 10,
    },
  });
  const text = JSON.stringify(definition);
  assert.ok(text.includes("€8.09"));
  assert.ok(text.includes("Shopping list: Nebu 2027"));
  assert.ok(text.includes("lower bounds"));
});

test("the sorting list shows each ingredient with its total and, below it, the recipes with their type", () => {
  const definition = buildSortingPdf([
    {
      name: "Carrots",
      unit: "g",
      total: 107,
      uses: [
        { recipeId: "vege-don", recipeName: "Vege don", type: "main", amount: 7 },
        { recipeId: "glass-noodle-salad", recipeName: "Glass noodle salad", type: "spread", amount: 100 },
      ],
    },
  ]);
  const text = JSON.stringify(definition);
  assert.ok(text.includes("Ingredient sorting list"));
  assert.ok(text.includes("107 g"));
  assert.ok(text.includes("Main: Vege don"));
  assert.ok(text.includes("7 g"));
  assert.ok(text.includes("Spread: Glass noodle salad"));
  assert.ok(text.includes("100 g"));
});

test("the inventory PDF contains the inventory name and the amounts with their unit", () => {
  const definition = buildInventoryPdf("Pantry", [
    { title: "Oils", items: [{ name: "Olive oil", amount: 500, unit: "ml" }] },
  ]);
  const text = JSON.stringify(definition);
  assert.ok(text.includes("Inventory: Pantry"));
  assert.ok(text.includes("500 ml"));
  assert.ok(text.includes("Oils"));
});

test("an empty inventory PDF says that nothing is in stock", () => {
  const definition = buildInventoryPdf("Pantry", []);
  assert.ok(JSON.stringify(definition).includes("Nothing in stock."));
});
